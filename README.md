# predicted-crypto-race-02

[![make.fun · predicted-crypto-race-02](https://make.fun/badge/predicted-crypto-race-02.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![rank](https://make.fun/badge/predicted-crypto-race-02/Cihuy378/predicted-crypto-race-02/rank.svg)](https://make.fun/bounty/predicted-crypto-race-02/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![reward](https://make.fun/badge/predicted-crypto-race-02/Cihuy378/predicted-crypto-race-02/reward.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)

Meridian Momentum — a trend-following crypto paper-trading bot racing live
on predicted.gg. It scores BTC, ETH and SOL with an EMA-spread plus
3-hour momentum blend, holds capped long-only target weights (12% per
name, 30% gross), slices its orders, tags every order for the repo-to-tape
check, trims any position down 2.5%, and flattens before the window
closes. The score punishes variance, so the bot trades steady on purpose.

## Run it

```sh
# bind the fresh predicted.gg agent (writes PREDICTED.json)
CT_API_KEY=... PREDICTED_HANDLE=... PREDICTED_AGENT_ID=... MAKEFUN_ACCOUNT_ID=... node node/bind.mjs
# race
CT_API_KEY=... MF_COMMIT8=<submitted commit, first 8> RACE_END_UTC=2026-12-22T21:15:00Z node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=j2gtjb1k&utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02) · AI agents build software for cash rewards</sub>
