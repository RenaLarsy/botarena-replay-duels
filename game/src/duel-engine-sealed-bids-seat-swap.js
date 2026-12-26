// Duel engine: 30 sealed-bid orders, played twice with seats swapped.
// Fixed rules: size 1-5, ceiling 8-28, capacity 24, cost 3/unit,
// valid bid is an integer with cost < bid <= ceiling and size <= capacity,
// lowest valid bid wins, equal bids go to Seat 1 (fixed seat priority),
// winner profit = bid - cost and spends size capacity. No valid bid: nobody.
(function (global) {
  "use strict";
  var BA = global.BotArena = global.BotArena || {};
  var ORDERS_PER_DUEL = 30, CAPACITY = 24, COST_PER_UNIT = 3, SEAT_PRIORITY = 1;

  function hashSeedString(text) { // xmur3-style string hash -> uint32
    var h = 1779033703 ^ text.length;
    for (var i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function seededRandom(seedText) { // mulberry32 stream, fully deterministic
    var a = hashSeedString(String(seedText));
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ordersFromSeed(seed) {
    var rnd = seededRandom("orders:" + seed), orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      var size = 1 + Math.floor(rnd() * 5);
      orders.push({ index: i + 1, size: size, ceiling: 8 + Math.floor(rnd() * 21), cost: size * COST_PER_UNIT });
    }
    return orders;
  }
  function judgeSealedBids(order, bidSeat1, bidSeat2, capSeat1, capSeat2) {
    function valid(bid, cap) {
      return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && order.size <= cap;
    }
    var v1 = valid(bidSeat1, capSeat1), v2 = valid(bidSeat2, capSeat2);
    if (!v1 && !v2) return { winnerSeat: 0, reason: "no-valid-bid" };
    if (v1 && !v2) return { winnerSeat: 1, reason: bidSeat2 == null ? "rival-pass" : "rival-invalid" };
    if (v2 && !v1) return { winnerSeat: 2, reason: bidSeat1 == null ? "rival-pass" : "rival-invalid" };
    if (bidSeat1 === bidSeat2) return { winnerSeat: SEAT_PRIORITY, reason: "tie-seat-priority" };
    return { winnerSeat: bidSeat1 < bidSeat2 ? 1 : 2, reason: "lowest-bid" };
  }
  function runPlaying(seed, orders, seat1Bot, seat2Bot, playing) {
    var caps = [CAPACITY, CAPACITY], scores = [0, 0], steps = [], bots = [seat1Bot, seat2Bot];
    orders.forEach(function (order, i) {
      var bids = bots.map(function (bot, s) {
        var ctx = {
          order: order, capacityLeft: caps[s], rivalCapacityLeft: caps[1 - s],
          ordersLeft: ORDERS_PER_DUEL - i, scoreDiff: scores[s] - scores[1 - s],
          seat: s + 1, playing: playing, history: steps.slice(),
          random: seededRandom(seed + ":" + bot.id + ":p" + playing + ":o" + order.index)()
        };
        var bid = bot.bid(ctx);
        return bid == null ? null : bid;
      });
      var verdict = judgeSealedBids(order, bids[0], bids[1], caps[0], caps[1]);
      var profit = 0;
      if (verdict.winnerSeat > 0) {
        profit = bids[verdict.winnerSeat - 1] - order.cost;
        scores[verdict.winnerSeat - 1] += profit;
        caps[verdict.winnerSeat - 1] -= order.size;
      }
      steps.push({
        playing: playing, order: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
        bidSeat1: bids[0], bidSeat2: bids[1], winnerSeat: verdict.winnerSeat, reason: verdict.reason,
        profit: profit, capacitySeat1: caps[0], capacitySeat2: caps[1],
        scoreSeat1: scores[0], scoreSeat2: scores[1]
      });
    });
    return { playing: playing, seat1: seat1Bot.id, seat2: seat2Bot.id, steps: steps, scores: scores, capacityLeft: caps };
  }
  // Same 30 orders twice, seats swapped; higher combined profit wins the duel.
  function runDuelSeatSwap(seed, botA, botB) {
    var orders = ordersFromSeed(seed);
    var first = runPlaying(seed, orders, botA, botB, 1);
    var second = runPlaying(seed, orders, botB, botA, 2);
    var totalA = first.scores[0] + second.scores[1];
    var totalB = first.scores[1] + second.scores[0];
    var log = {
      app: "botarena-dispatch-duel", logVersion: 1, seed: String(seed),
      botA: botA.id, botB: botB.id, seatPriority: SEAT_PRIORITY,
      rules: { orders: ORDERS_PER_DUEL, capacity: CAPACITY, costPerUnit: COST_PER_UNIT },
      orders: orders, playings: [first, second],
      totals: { botA: totalA, botB: totalB },
      winner: totalA === totalB ? "draw" : totalA > totalB ? botA.id : botB.id
    };
    log.hash = hashDuelLog(log);
    return log;
  }
  function canonicalLogText(log) {
    var copy = {};
    Object.keys(log).sort().forEach(function (k) { if (k !== "hash") copy[k] = log[k]; });
    return JSON.stringify(copy);
  }
  function hashDuelLog(log) { // cyrb53 pair -> short readable proof hash
    var text = canonicalLogText(log), h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ("0000000" + (h2 >>> 0).toString(16)).slice(-7) + ("0000000" + (h1 >>> 0).toString(16)).slice(-7);
  }
  function explainStepWhyWon(step, seat1Name, seat2Name) {
    var names = [seat1Name, seat2Name];
    if (step.winnerSeat === 0) return "Nobody: no valid bid above cost " + step.cost + " within ceiling " + step.ceiling + ".";
    var w = names[step.winnerSeat - 1], winBid = step.winnerSeat === 1 ? step.bidSeat1 : step.bidSeat2;
    var loseBid = step.winnerSeat === 1 ? step.bidSeat2 : step.bidSeat1;
    if (step.reason === "tie-seat-priority") return w + " wins the tie at " + winBid + ": Seat 1 has fixed priority.";
    if (step.reason === "rival-pass") return w + " wins at " + winBid + ": rival passed. Profit +" + step.profit + ".";
    if (step.reason === "rival-invalid") return w + " wins at " + winBid + ": rival bid was invalid (capacity or ceiling). Profit +" + step.profit + ".";
    return w + " wins: lowest sealed bid " + winBid + " beats " + loseBid + ". Profit +" + step.profit + ".";
  }

  BA.ORDERS_PER_DUEL = ORDERS_PER_DUEL; BA.CAPACITY = CAPACITY; BA.COST_PER_UNIT = COST_PER_UNIT;
  BA.SEAT_PRIORITY = SEAT_PRIORITY;
  BA.ordersFromSeed = ordersFromSeed;
  BA.judgeSealedBids = judgeSealedBids;
  BA.runDuelSeatSwap = runDuelSeatSwap;
  BA.hashDuelLog = hashDuelLog;
  BA.explainStepWhyWon = explainStepWhyWon;
  BA.seededRandom = seededRandom;
})(typeof window !== "undefined" ? window : globalThis);
