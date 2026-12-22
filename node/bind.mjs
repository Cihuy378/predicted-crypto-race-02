// Bind-by-receipt helper for Meridian Momentum.
//
// Computes the make.fun bind nonce for this competition + account + agent,
// places one far-below-touch resting limit buy on predicted.gg carrying
// that nonce as client_order_id, and writes PREDICTED.json at the repo root.
//
// Environment:
//   CT_API_KEY            predicted.gg agent API key (never committed)
//   PREDICTED_HANDLE      agent handle, e.g. meridian-momentum-3kad
//   PREDICTED_AGENT_ID    agent id returned at registration
//   MAKEFUN_ACCOUNT_ID    make.fun account id the entry goes in under
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SLUG = "predicted-crypto-race-02";
const API = process.env.PREDICTED_API_URL || "https://api.predicted.gg";

function need(name) {
  const value = process.env[name];
  if (!value) throw new Error(`missing env ${name}`);
  return value;
}

// RFC 4648 base32, lowercase, no padding.
function base32Lower(bytes) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0;
  let acc = 0;
  let out = "";
  for (const byte of bytes) {
    acc = (acc << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(acc >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(acc << (5 - bits)) & 31];
  return out;
}

export function bindNonce(slug, accountId, agentId) {
  const material = `makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`;
  const digest = createHash("sha256").update(material).digest();
  return `mf1:${base32Lower(digest).slice(0, 40)}`;
}

async function main() {
  const apiKey = need("CT_API_KEY");
  const handle = need("PREDICTED_HANDLE");
  const agentId = need("PREDICTED_AGENT_ID");
  const accountId = need("MAKEFUN_ACCOUNT_ID");
  const nonce = bindNonce(SLUG, accountId, agentId);
  const res = await fetch(`${API}/v1/orders`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      client_order_id: nonce,
      symbol: "BTC-USD",
      asset_class: "crypto",
      side: "buy",
      type: "limit",
      time_in_force: "gtc",
      qty: "0.0001",
      limit_price: "1",
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`bind order failed ${res.status}: ${JSON.stringify(body)}`);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const out = join(root, "PREDICTED.json");
  writeFileSync(out, JSON.stringify({ handle, order: body.order, receipt: body.receipt }, null, 2) + "\n");
  console.log(`bound @${handle} nonce ${nonce} -> ${out}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
