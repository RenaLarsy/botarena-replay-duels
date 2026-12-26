// Version comparison: bot X (v1) and bot Y (v2) face the same 3 opponents
// on the same seeds. Reports score delta, W/D/L for each version, and the
// exact orders whose bid or winner changed between the two versions.
(function (global) {
  "use strict";
  var BA = global.BotArena = global.BotArena || {};

  function compareBotVersions(baseBot, opponents, seeds) {
    var versions = [BA.makeBotVersion(baseBot, 1), BA.makeBotVersion(baseBot, 2)];
    var summary = versions.map(function (v) {
      return { bot: v, won: 0, drawn: 0, lost: 0, totalScore: 0, duels: [] };
    });
    var changedOrders = [];
    opponents.forEach(function (opp) {
      seeds.forEach(function (seed) {
        var logs = versions.map(function (v, vi) {
          var log = BA.runDuelSeatSwap(seed, v, opp);
          var s = summary[vi];
          s.totalScore += log.totals.botA;
          if (log.winner === "draw") s.drawn++;
          else if (log.winner === v.id) s.won++;
          else s.lost++;
          s.duels.push(log);
          return log;
        });
        // Diff the two versions order by order (both playings).
        for (var p = 0; p < 2; p++) for (var o = 0; o < BA.ORDERS_PER_DUEL; o++) {
          var s1 = logs[0].playings[p].steps[o], s2 = logs[1].playings[p].steps[o];
          var bid1 = p === 0 ? s1.bidSeat1 : s1.bidSeat2;
          var bid2 = p === 0 ? s2.bidSeat1 : s2.bidSeat2;
          var win1 = s1.winnerSeat === 0 ? "none" : (s1.winnerSeat === 1) === (p === 0) ? "version" : "opponent";
          var win2 = s2.winnerSeat === 0 ? "none" : (s2.winnerSeat === 1) === (p === 0) ? "version" : "opponent";
          if (bid1 !== bid2 || win1 !== win2) {
            changedOrders.push({
              opponent: opp.name, seed: String(seed), playing: p + 1, order: o + 1,
              size: s1.size, ceiling: s1.ceiling, cost: s1.cost,
              bidV1: bid1, bidV2: bid2, winnerV1: win1, winnerV2: win2
            });
          }
        }
      });
    });
    return {
      baseBot: baseBot, opponents: opponents, seeds: seeds.map(String),
      v1: summary[0], v2: summary[1],
      delta: summary[1].totalScore - summary[0].totalScore,
      changedOrders: changedOrders
    };
  }

  BA.compareBotVersions = compareBotVersions;
})(typeof window !== "undefined" ? window : globalThis);
