// Leaderboard: round-robin league. Every pair duels once, and each duel
// already plays the same 30 orders in both seat orders (seat swap), so
// 7 bots = 21 duels = 42 playings. League points: win 3, draw 1, loss 0.
(function (global) {
  "use strict";
  var BA = global.BotArena = global.BotArena || {};

  function runRoundRobinLeague(baseSeed, bots) {
    var table = {};
    bots.forEach(function (b) {
      table[b.id] = { bot: b, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scoreFor: 0, ordersWon: 0 };
    });
    var duels = [];
    for (var i = 0; i < bots.length; i++) for (var j = i + 1; j < bots.length; j++) {
      var seed = baseSeed + "-" + bots[i].id + "-vs-" + bots[j].id;
      var log = BA.runDuelSeatSwap(seed, bots[i], bots[j]);
      duels.push(log);
      var a = table[bots[i].id], b = table[bots[j].id];
      a.played++; b.played++;
      a.scoreFor += log.totals.botA; b.scoreFor += log.totals.botB;
      log.playings.forEach(function (p) {
        p.steps.forEach(function (s) {
          if (s.winnerSeat === 0) return;
          var winnerId = s.winnerSeat === 1 ? p.seat1 : p.seat2;
          table[winnerId].ordersWon++;
        });
      });
      if (log.winner === "draw") { a.drawn++; b.drawn++; a.points += 1; b.points += 1; }
      else if (log.winner === bots[i].id) { a.won++; b.lost++; a.points += 3; }
      else { b.won++; a.lost++; b.points += 3; }
    }
    var rows = Object.keys(table).map(function (id) {
      var r = table[id];
      r.avgScore = r.played ? Math.round((r.scoreFor / r.played) * 10) / 10 : 0;
      return r;
    }).sort(function (x, y) {
      return y.points - x.points || y.avgScore - x.avgScore || y.ordersWon - x.ordersWon;
    });
    return { baseSeed: String(baseSeed), rows: rows, duels: duels };
  }

  BA.runRoundRobinLeague = runRoundRobinLeague;
})(typeof window !== "undefined" ? window : globalThis);
