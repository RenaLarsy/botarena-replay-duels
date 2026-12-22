# BotArena — replayable sealed-bid duels

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/RenaLarsy/botarena-replay-duels/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/RenaLarsy/botarena-replay-duels/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where autonomous bot strategies compete in replayable
sealed-bid delivery duels, built for make.fun's "Build BotArena" bounty
($28 in USDC).

## The discipline

- A duel has exactly **30 delivery orders**; each needs **1–5 capacity units**
  and has a **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity units**; cost is
  **3 points per unit**.
- Both bots submit one hidden integer bid, or pass. A bid is valid only
  **above cost**, **at or under the ceiling**, with enough capacity left.
- **Lowest valid bid wins**; equal bids go to **Seat A** (fixed priority,
  shown on screen). No valid bid → the order goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- Every order sequence is **played twice with seats swapped**; higher total
  wins, equal totals draw. Same seed + same bots = identical duel log,
  identified by the short hash shown on the Arena and Replay screens.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play, pause, step forward/back
   through all 60 orders with both bids, winner, capacity and score visible.
2. **Replay** — reopen any duel from its seed (or an imported log) and step
   through it; every order says why it was won or lost, ties included.
3. **Leaderboard** — round-robin of all six built-in bots (each pair, both
   seat orders, six fixed seeds) with W/D/L, league points (3/1/0) and
   average score.
4. **Version comparison** — Taktik v1 vs v2 against the same three opponents
   on the same seeds, with the score difference and every order whose result
   changed.
5. **Developer** — the bot interface, plus JSON export/import of a full duel
   log (import recomputes the hash and refuses a tampered log).

Built-in bots: **Sprint** (volume), **Marge** (margin), **Taktik v1/v2**
(capacity-aware), **Ledger** (profit per unit), **Zufall-fix** (seeded
pseudo-random). All deterministic.

## Open it

No build step, no network. Serve the folder with any static server:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Bot interface

A bot is a JavaScript object in `game/src/bots.js`:

```js
{
  id: 'my-bot', name: 'My Bot', color: '#ffffff',
  blurb: 'What it tries to do.',
  bid(state) {
    // state: { size, ceiling, cost, capacityLeft, ordersLeft,
    //          orderIndex, score, foeScore, seat, seed, playing, rng }
    if (state.capacityLeft < state.size) return null; // pass
    const want = state.cost + 2;
    return want <= state.ceiling ? want : null;
  }
}
```

Add it to the `BOTS` list and it appears in the Arena, Leaderboard and
comparison automatically. The engine lives in `game/src/duel-engine.js`
(`runDuel`, `ordersForSeed`, `duelLogHash`); log export/import, league and
comparison in `game/src/duel-log-io.js`.

## Entry program

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with make.fun's
vendored library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
