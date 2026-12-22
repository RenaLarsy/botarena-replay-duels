// Developer tools: JSON export/import of a full duel log, league, comparison.
import { runDuel, duelLogHash } from './duel-engine.js';
import { BOTS, botById } from './bots.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel/1') throw new Error('Not a botarena-duel/1 log.');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('Log must hold 30 orders.');
  if (!Array.isArray(log.playings) || log.playings.length !== 2) throw new Error('Log must hold 2 playings.');
  const check = duelLogHash(log);
  if (log.hash && log.hash !== check) throw new Error('Hash mismatch: log says ' + log.hash + ', recomputed ' + check);
  log.hash = check;
  return log;
}

// Round-robin: every pair, both seat orders inside each duel, fixed seed set.
export function runLeaderboard(seeds) {
  const table = new Map(BOTS.map((b) => [b.id, {
    id: b.id, name: b.name, color: b.color, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreFor: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = i + 1; j < BOTS.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(BOTS[i], BOTS[j], seed);
        const a = table.get(BOTS[i].id), b = table.get(BOTS[j].id);
        a.played++; b.played++;
        a.scoreFor += log.totalX; b.scoreFor += log.totalY;
        if (log.winner === 'draw') { a.draws++; b.draws++; a.points++; b.points++; }
        else if (log.winner === a.id) { a.wins++; b.losses++; a.points += 3; }
        else { b.wins++; a.losses++; b.points += 3; }
        fixtures.push({ seed, x: a.id, y: b.id, totalX: log.totalX, totalY: log.totalY, hash: log.hash });
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avg: r.played ? r.scoreFor / r.played : 0 }))
    .sort((p, q) => q.points - p.points || q.avg - p.avg || p.name.localeCompare(q.name));
  return { rows, fixtures };
}

// Version X vs Y against the same three opponents on the same seeds.
export function compareBotVersions(idX, idY, opponentIds, seeds) {
  const X = botById(idX), Y = botById(idY);
  const legs = [];
  const changed = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const oppId of opponentIds) {
    const opp = botById(oppId);
    for (const seed of seeds) {
      const lx = runDuel(X, opp, seed);
      const ly = runDuel(Y, opp, seed);
      totalX += lx.totalX; totalY += ly.totalX;
      if (lx.winner === X.id) winsX++; else if (lx.winner === 'draw') draws++;
      if (ly.winner === Y.id) winsY++; else if (ly.winner === 'draw') draws++;
      legs.push({ opponent: opp.name, seed, xScore: lx.totalX, xFoe: lx.totalY, yScore: ly.totalX, yFoe: ly.totalY });
      for (let p = 0; p < 2; p++) {
        for (let r = 0; r < 30; r++) {
          const rx = lx.playings[p].rows[r], ry = ly.playings[p].rows[r];
          // In playing 1 the version bot sits in Seat A, in playing 2 in Seat B.
          const bidX = p === 0 ? rx.bidA : rx.bidB;
          const bidY = p === 0 ? ry.bidA : ry.bidB;
          const wonX = rx.winner === (p === 0 ? 'A' : 'B');
          const wonY = ry.winner === (p === 0 ? 'A' : 'B');
          if (wonX !== wonY || (wonX && rx.profit !== ry.profit)) {
            changed.push({
              opponent: opp.name, seed, playing: p + 1, order: r + 1,
              size: rx.size, ceiling: rx.ceiling, bidX, bidY,
              note: wonX && !wonY ? X.name + ' took it (+' + rx.profit + '), ' + Y.name + ' did not'
                : wonY && !wonX ? Y.name + ' took it (+' + ry.profit + '), ' + X.name + ' did not'
                : 'Both took it: +' + rx.profit + ' vs +' + ry.profit,
            });
          }
        }
      }
    }
  }
  return { X, Y, legs, changed, totalX, totalY, winsX, winsY, draws };
}
