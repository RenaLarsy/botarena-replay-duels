# BotArena Dispatch Duel

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/RenaLarsy/botarena-replay-duels/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/RenaLarsy/botarena-replay-duels/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A replayable sealed-bid duel arena for autonomous dispatch bots. Static
browser app, no build step, no network requests, no sign-in.

**Open the app:** serve this repo's `game/` folder with any static server
(e.g. `python3 -m http.server -d game 8080`, then open
http://localhost:8080) — or simply open `game/index.html` in a desktop
browser; it uses plain scripts, so double-click works too.

## The duel

- Exactly **30 delivery orders** per duel: size 1–5, ceiling 8–28.
- Each bot starts each playing with **24 capacity**; cost is **3 per unit**.
- Both bots submit a **sealed integer bid** (or pass). A bid is valid only
  when `cost < bid <= ceiling` and the order fits the bot's capacity.
- **Lowest valid bid wins**; equal bids go to **Seat 1** (fixed seat
  priority, shown on screen). No valid bid: the order goes to nobody.
- Winner profit = `bid - cost`, and spends `size` capacity.
- The **same 30 orders are played twice with seats swapped**; the higher
  combined profit wins the duel. Same seed + bots = same log and hash.

## Screens

1. **Arena** — pick Bot A / Bot B / seed; order-by-order sealed bids,
   winner + win-reason badge, capacity bars, running score, play / pause /
   step forward / step back, 30×2 order strip.
2. **Replay** — replays any duel from its seed, step by step, with why each
   order was won and the seed + log hash in large type.
3. **League** — round-robin leaderboard: 7 bots, 21 duels (each in both
   seat orders = 42 playings), W/D/L, league points (win 3, draw 1),
   average score, orders won.
4. **Compare** — bot v1 vs v2 against the same 3 opponents on the same
   seeds: score delta, W/D/L per version, and the changed-orders list.
5. **Developer** — bot interface, full duel-log JSON export/download, and
   import that recomputes the hash and re-runs the duel, refusing tampered
   logs.

## Built-in bots (7)

Volume Vera (volume-low), Margin Max (margin), Adaptive Ada (capacity /
orders-left pacing), Dice Dodi (seeded random), Sniper Sari (endgame),
Contrarian Koko (rival-streak reader), Density Dina (profit per capacity).

## Bot interface — add your own bot

A bot is one object with `bid(ctx)` returning an integer sealed bid, or
`null` to pass:

```js
var myBot = {
  id: "my-bot", name: "My Bot", tag: "CUSTOM", color: "#333", ink: "#fff",
  blurb: "What this bot does.",
  bid: function (ctx) {
    // ctx.order {index, size, ceiling, cost}
    // ctx.capacityLeft, ctx.rivalCapacityLeft, ctx.ordersLeft
    // ctx.scoreDiff, ctx.seat, ctx.playing, ctx.history, ctx.random (seeded)
    if (ctx.order.size > ctx.capacityLeft) return null;
    return ctx.order.cost + 2;
  }
};
```

Add it to `BUILTIN_BOTS` in `game/src/bot-interface-and-builtin-bots.js`
and it appears in every picker, the league, and the compare screen.

## Layout

- `game/` — the app (`index.html` + plain scripts in `game/src/`:
  bot interface, duel engine, log export/import, league, version compare, UI)
- `screenshots/` — 4 real captures (arena cover, replay, league, compare)
- `main.ts` — Node 22 entry program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` (locally:
  `MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged

MIT licensed; see `LICENSE`.
