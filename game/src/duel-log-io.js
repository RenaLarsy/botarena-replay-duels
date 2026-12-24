// Duel-log export/import with replay verification, plus the round-robin
// leaderboard and the v1-vs-v2 version comparison. All pure and deterministic.
import { runDuel, duelLogHash } from './duel-engine.js';
import { BOTS, botById } from './bots.js';

export const LEAGUE_SEEDS = [101, 202, 303, 404, 505, 606, 707, 808];
export const COMPARE_SEEDS = [11, 22, 33, 44, 55, 66, 77, 88, 99, 111];

// Serialize a duel log to portable JSON (seed + bots + every row + hash).
export function exportDuelLogJson(log) {
  return JSON.stringify({
    kind: 'botarena-duel-log', version: 1,
    seed: log.seed, botA: log.botA, botB: log.botB,
    totals: log.totals, winner: log.winner, hash: log.hash,
    playings: log.playings.map((p) => ({
      playing: p.playing, seatA: p.seatA, seatB: p.seatB,
      scoreA: p.scoreA, scoreB: p.scoreB, rows: p.rows,
    })),
  }, null, 2);
}

// Parse imported JSON; throws a clear Error on malformed input.
export function importDuelLogJson(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Import refused: not valid JSON.'); }
  if (!data || data.kind !== 'botarena-duel-log') throw new Error('Import refused: not a BotArena duel log.');
  if (!Number.isInteger(data.seed) || !data.botA || !data.botB || !Array.isArray(data.playings)) {
    throw new Error('Import refused: log is missing seed, bots, or playings.');
  }
  return data;
}

// Verify an imported log two ways: recompute its hash, and re-run the whole
// duel from seed + bots and compare every row. Tampered logs are refused.
export function verifyReplayLog(imported) {
  const recomputedHash = duelLogHash(imported);
  if (recomputedHash !== imported.hash) {
    return { ok: false, recomputedHash, reason: `hash mismatch: log says ${imported.hash}, recomputed ${recomputedHash}` };
  }
  const rerun = runDuel(imported.seed, botById(imported.botA), botById(imported.botB));
  for (let p = 0; p < 2; p += 1) {
    const rows = imported.playings[p]?.rows || [];
    for (let i = 0; i < 30; i += 1) {
      const a = rows[i]; const b = rerun.playings[p].rows[i];
      if (!a || a.bidA !== b.bidA || a.bidB !== b.bidB || a.winner !== b.winner || a.profit !== b.profit) {
        return { ok: false, recomputedHash, reason: `row mismatch at playing ${p + 1}, order ${i + 1}: re-run from seed disagrees` };
      }
    }
  }
  return { ok: true, recomputedHash, reason: 'hash recomputed and full re-run from seed match every row', log: rerun };
}

// Round-robin league: every pair duels on every league seed (15 x 8 = 120).
export function runLeaderboard(seeds = LEAGUE_SEEDS) {
  const table = new Map(BOTS.map((bot) => [bot.id, {
    bot, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scoreFor: 0, margin: 0,
  }]));
  const headToHead = {};
  let latest = null;
  for (let i = 0; i < BOTS.length; i += 1) {
    for (let j = i + 1; j < BOTS.length; j += 1) {
      const a = BOTS[i]; const b = BOTS[j];
      let aWins = 0; let bWins = 0; let draws = 0;
      for (const seed of seeds) {
        const log = runDuel(seed, a, b);
        latest = { seed, a: a.name, b: b.name, totalA: log.totals[a.id], totalB: log.totals[b.id], hash: log.hash };
        const ra = table.get(a.id); const rb = table.get(b.id);
        ra.played += 1; rb.played += 1;
        ra.scoreFor += log.totals[a.id]; rb.scoreFor += log.totals[b.id];
        ra.margin += log.totals[a.id] - log.totals[b.id];
        rb.margin += log.totals[b.id] - log.totals[a.id];
        if (log.winner === a.id) { ra.won += 1; rb.lost += 1; ra.points += 3; aWins += 1; }
        else if (log.winner === b.id) { rb.won += 1; ra.lost += 1; rb.points += 3; bWins += 1; }
        else { ra.drawn += 1; rb.drawn += 1; ra.points += 1; rb.points += 1; draws += 1; }
      }
      headToHead[`${a.id}|${b.id}`] = { aWins, bWins, draws };
    }
  }
  const rows = [...table.values()].sort((x, y) =>
    y.points - x.points || y.margin - x.margin || y.scoreFor - x.scoreFor);
  return { rows, headToHead, latest, seeds, duelCount: 15 * seeds.length };
}

// Ledger v1 vs v2 against the same opponents on the same seeds.
export function compareBotVersions(seeds = COMPARE_SEEDS) {
  const v1 = botById('ledger-v1');
  const v2 = botById('ledger-v2');
  const opponents = BOTS.filter((bot) => bot.id !== 'ledger-v1' && bot.id !== 'ledger-v2');
  const perOpponent = [];
  let totalV1 = 0; let totalV2 = 0; let winsV1 = 0; let winsV2 = 0; let draws = 0;
  let v2OnlyWins = 0; let v1OnlyWins = 0; let bothWonDiffs = 0;
  const changedOrders = [];
  for (const foe of opponents) {
    let sumV1 = 0; let sumV2 = 0; let foeWinsV1 = 0; let foeWinsV2 = 0;
    for (const seed of seeds) {
      const logV1 = runDuel(seed, v1, foe);
      const logV2 = runDuel(seed, v2, foe);
      sumV1 += logV1.totals[v1.id]; sumV2 += logV2.totals[v2.id];
      if (logV1.winner === v1.id) { winsV1 += 1; foeWinsV1 += 1; } else if (!logV1.winner) draws += 1;
      if (logV2.winner === v2.id) { winsV2 += 1; foeWinsV2 += 1; }
      // Changed orders: compare the version bot's outcome order by order.
      for (let p = 0; p < 2; p += 1) {
        for (let i = 0; i < 30; i += 1) {
          const r1 = logV1.playings[p].rows[i];
          const r2 = logV2.playings[p].rows[i];
          const won1 = (p === 0 && r1.winner === 'A') || (p === 1 && r1.winner === 'B');
          const won2 = (p === 0 && r2.winner === 'A') || (p === 1 && r2.winner === 'B');
          const profit1 = won1 ? r1.profit : 0;
          const profit2 = won2 ? r2.profit : 0;
          if (won2 && !won1) v2OnlyWins += 1;
          else if (won1 && !won2) v1OnlyWins += 1;
          else if (won1 && won2 && profit1 !== profit2) bothWonDiffs += 1;
          else continue;
          if (changedOrders.length < 6) {
            changedOrders.push({
              foe: foe.name, seed, playing: p + 1, order: i + 1,
              size: r1.size, ceiling: r1.ceiling,
              v1: won1 ? `won +${profit1}` : 'lost/pass',
              v2: won2 ? `won +${profit2}` : 'lost/pass',
            });
          }
        }
      }
    }
    totalV1 += sumV1; totalV2 += sumV2;
    perOpponent.push({ foe, sumV1, sumV2, delta: sumV2 - sumV1, winsV1: foeWinsV1, winsV2: foeWinsV2, duels: seeds.length });
  }
  return {
    seeds, opponents, perOpponent, totalV1, totalV2,
    delta: totalV2 - totalV1, winsV1, winsV2, draws,
    duelCount: opponents.length * seeds.length,
    v2OnlyWins, v1OnlyWins, bothWonDiffs, changedOrders,
  };
}
