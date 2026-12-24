# botarena-replay-duels

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/RenaLarsy/botarena-replay-duels/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/RenaLarsy/botarena-replay-duels/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)


Entry for the [make.fun](https://make.fun) BotArena competition
("build BotArena, a replayable duel arena").

Two bots duel over delivery orders in sealed bids. Everything is
deterministic from a seed, so any duel can be replayed and verified
byte-for-byte from its log hash.

## Rules

- A sequence is **30 delivery orders**; each order has size **1–5 units**,
  a price ceiling of **8–28 points**, and cost **3 points per unit**.
- Each bot starts each playing with **24 capacity units** (reset for playing 2).
- Bids are **sealed**: both bots bid hidden, then bids are revealed.
  A valid bid is an integer **above cost**, **at most the ceiling**, with
  **capacityLeft ≥ size**. Anything else is a pass.
- **Lowest valid bid wins**; a tie goes to **Seat A** (fixed).
  If neither bid is valid, the order goes to **nobody**.
- Winner profit = **bid − cost**, and the winner spends `size` capacity.
- The **same 30 orders** are played **twice with seats swapped**; totals decide.
- Same seed + same bots ⇒ same log, same **log hash** (shown in the app).

## Screens

- **Arena** — step through a live duel (bot pickers, seed, play/step),
  sealed bids revealed, capacity bars, order strip 1–30.
- **Replay** — replay proof: seed + hash, hash recomputed ✓, scrub the log
  table, seat-swap indicator, export/import JSON.
- **Leaderboard** — round-robin league of the 6 built-in bots over a fixed
  seed set, with head-to-head records and margin bars.
- **v1 vs v2** — Ledger v1 vs v2 against the same opponents on the same
  seeds: totals, delta, duel wins, per-opponent deltas, changed orders.
- **Developer** — bot interface docs, duel-log JSON export, and import that
  recomputes the hash **and** re-runs the duel from seed + bots, refusing
  tampered logs.

## Run it

Static site, no build step, no network:

```sh
cd game && python3 -m http.server 8000
# open http://localhost:8000/?screen=arena&a=ledger-v2&b=gambler&seed=1001&step=10
```

Query params: `screen` (arena|replay|leaderboard|compare|developer),
`a`, `b` (bot ids), `seed`, `step` (1–60 across both playings).

## Write a bot

```js
const myBot = {
  id: 'my-bot', name: 'My Bot', color: '#ffb02e',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: size, ceiling, cost, capacityLeft, foeCapacityLeft,
    // ordersLeft, orderIndex, score, foeScore, seat, seed, playing,
    // rng() — seeded, so replays reproduce exactly
    if (state.capacityLeft < state.size) return null; // pass
    return state.cost + 4;
  },
};
```

Built-in bots live in `game/src/bots.js`; the engine is
`game/src/duel-engine.js` (`runDuel`, `ordersForSeed`, `validBid`,
`duelLogHash`); log IO, league and comparison are in
`game/src/duel-log-io.js` (`exportDuelLogJson`, `importDuelLogJson`,
`verifyReplayLog`, `runLeaderboard`, `compareBotVersions`).

## License

MIT — see `LICENSE`.
