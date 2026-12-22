// Meridian Momentum — live crypto paper-trading bot for predicted.gg.
//
// Strategy, in one breath: follow the trend, size small, never bet the book.
// Every cycle the bot reads 5-minute candles for BTC/ETH/SOL from the public
// Coinbase feed, scores each symbol with a fast/slow EMA spread plus a
// 3-hour momentum term, and nudges the book toward a capped target weight
// per symbol (long only, at most 12% of equity in one name, 30% invested
// in total). Orders go out in slices so a single print cannot dominate the
// window, every order carries the repo-to-tape tag mf1.<commit8>.<n>, and
// the book is flattened shortly before the race window closes.
//
// The scoring function punishes variance hard (MPPM gamma=10), so this bot
// deliberately trades like a pension fund with a pulse: modest gross
// exposure, no leverage heroics, no averaging into a falling knife beyond
// the target weight, and a hard stop that trims any position down 2.5%.
//
// Environment:
//   CT_API_KEY        predicted.gg agent API key (never committed)
//   MF_COMMIT8        first 8 hex chars of the submitted commit SHA
//   RACE_END_UTC      ISO time the window closes (flatten 20 min before)
//   BOT_CYCLES        cycles to run before exiting (default: until flatten)
//   BOT_INTERVAL_MS   pause between cycles (default 60000)

const API = process.env.PREDICTED_API_URL || "https://api.predicted.gg";
const FEED = "https://api.exchange.coinbase.com";
const SYMBOLS = ["BTC-USD", "ETH-USD", "SOL-USD"];
const MAX_PER_SYMBOL = 0.12;
const MAX_GROSS = 0.3;
// Slices stay tiny against a fresh book: enough prints to clear the
// ten-fill gate from target-building alone, small enough that no single
// fill can bend the equity curve the variance penalty is watching, and
// frequent rebalancing keeps the book glued to its trend targets.
const SLICE_USD = 80;
const MIN_ORDER_USD = 60;
const STOP_LOSS = 0.025;

const apiKey = process.env.CT_API_KEY;
if (!apiKey) throw new Error("missing env CT_API_KEY");
const commit8 = process.env.MF_COMMIT8;
if (!commit8 || !/^[0-9a-f]{8}$/.test(commit8)) throw new Error("MF_COMMIT8 must be 8 hex chars");

let orderCounter = Number(process.env.BOT_START_N || 1);

function nextTag() {
  const tag = `mf1.${commit8}.${orderCounter}`;
  orderCounter += 1;
  return tag;
}

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${options.method || "GET"} ${path} -> ${res.status} ${JSON.stringify(body)}`);
  return body;
}

async function candles(symbol) {
  const res = await fetch(`${FEED}/products/${symbol}/candles?granularity=300`, {
    headers: { accept: "application/json", "user-agent": "meridian-momentum/1.0" },
  });
  if (!res.ok) throw new Error(`feed ${symbol} -> ${res.status}`);
  const rows = await res.json();
  // Coinbase rows: [time, low, high, open, close, volume], newest first.
  return rows.map((r) => r[4]).reverse();
}

function ema(values, span) {
  const k = 2 / (span + 1);
  let current = values[0];
  for (let i = 1; i < values.length; i += 1) {
    current = values[i] * k + current * (1 - k);
  }
  return current;
}

// Trend score in roughly [-1, 1]: EMA spread scaled by price, blended with
// the 3-hour return. Positive means the path of least resistance is up.
function trendScore(closes) {
  const last = closes[closes.length - 1];
  const fast = ema(closes.slice(-72), 12);
  const slow = ema(closes.slice(-144), 36);
  const spread = (fast - slow) / last;
  const threeHoursAgo = closes[Math.max(0, closes.length - 37)];
  const momentum = last / threeHoursAgo - 1;
  const raw = spread * 40 + momentum * 6;
  return Math.max(-1, Math.min(1, raw));
}

function targetWeight(score) {
  if (score <= 0.05) return 0;
  return Math.min(MAX_PER_SYMBOL, (score - 0.05) * MAX_PER_SYMBOL * 3.0);
}

async function placeOrder(symbol, side, notionalUsd) {
  const body = {
    client_order_id: nextTag(),
    symbol,
    asset_class: "crypto",
    side,
    type: "market",
    time_in_force: "gtc",
    notional: notionalUsd.toFixed(2),
  };
  const accepted = await api("/v1/orders", { method: "POST", body: JSON.stringify(body) });
  console.log(`order ${body.client_order_id} ${side} ${symbol} $${notionalUsd.toFixed(0)} -> ${accepted.order?.status || "accepted"}`);
  return accepted;
}

async function accountState() {
  const [account, positions] = await Promise.all([api("/v1/account"), api("/v1/positions")]);
  const equity = Number(account.equity ?? account.balance ?? account.cash ?? 100000);
  const held = new Map();
  const list = Array.isArray(positions) ? positions : positions.items || positions.positions || [];
  for (const p of list) {
    held.set(p.symbol, {
      qty: Number(p.qty ?? p.quantity ?? 0),
      avg: Number(p.avg_cost ?? p.avg_entry_price ?? p.average_price ?? p.entry_price ?? 0),
      value: Number(p.market_value ?? p.value ?? 0),
    });
  }
  return { equity, held };
}

async function cycle(flatten) {
  const { equity, held } = await accountState();
  console.log(`equity $${equity.toFixed(2)} flatten=${flatten}`);
  for (const symbol of SYMBOLS) {
    const closes = await candles(symbol);
    const price = closes[closes.length - 1];
    const position = held.get(symbol) || { qty: 0, avg: 0, value: 0 };
    const currentUsd = position.value || position.qty * price;
    let targetUsd = flatten ? 0 : equity * targetWeight(trendScore(closes));
    // Hard stop: a position bleeding past the line gets trimmed to zero
    // regardless of what the trend score still believes.
    if (!flatten && position.qty > 0 && position.avg > 0 && price < position.avg * (1 - STOP_LOSS)) {
      console.log(`${symbol} stop-loss: ${price} vs avg ${position.avg}`);
      targetUsd = 0;
    }
    let delta = targetUsd - currentUsd;
    // Slice big adjustments; the window rewards steadiness, not one print.
    while (Math.abs(delta) >= MIN_ORDER_USD) {
      const slice = Math.min(Math.abs(delta), SLICE_USD);
      await placeOrder(symbol, delta > 0 ? "buy" : "sell", slice);
      delta -= Math.sign(delta) * slice;
    }
    console.log(`${symbol} price ${price} held $${currentUsd.toFixed(0)} target $${targetUsd.toFixed(0)}`);
  }
}

async function main() {
  const raceEnd = process.env.RACE_END_UTC ? Date.parse(process.env.RACE_END_UTC) : null;
  const maxCycles = Number(process.env.BOT_CYCLES || 0);
  const interval = Number(process.env.BOT_INTERVAL_MS || 60000);
  let done = 0;
  for (;;) {
    const flattenAt = raceEnd ? raceEnd - 20 * 60 * 1000 : null;
    const flatten = flattenAt !== null && Date.now() >= flattenAt;
    await cycle(flatten);
    done += 1;
    if (flatten) break;
    if (maxCycles > 0 && done >= maxCycles) break;
    if (raceEnd && Date.now() >= raceEnd) break;
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  console.log("bot finished");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
