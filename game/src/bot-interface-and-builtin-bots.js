// Bot interface: bid(ctx) -> integer sealed bid, or null to pass.
// ctx = {order:{index,size,ceiling,cost}, capacityLeft, rivalCapacityLeft,
//        ordersLeft, scoreDiff, seat, playing, history, random}
// A bid counts only when cost < bid <= ceiling and size <= capacityLeft.
(function (global) {
  "use strict";
  var BA = global.BotArena = global.BotArena || {};

  function clampBid(ctx, bid) {
    bid = Math.round(bid);
    if (bid <= ctx.order.cost) bid = ctx.order.cost + 1;
    if (bid > ctx.order.ceiling) bid = ctx.order.ceiling;
    return bid > ctx.order.cost ? bid : null;
  }
  function canTake(ctx) {
    return ctx.order.size <= ctx.capacityLeft && ctx.order.ceiling > ctx.order.cost;
  }
  // Profit per capacity unit the ceiling still allows.
  function headroomPerUnit(ctx) {
    return (ctx.order.ceiling - ctx.order.cost) / ctx.order.size;
  }

  var BUILTIN_BOTS = [
    {
      id: "volume-vera", name: "Volume Vera", tag: "VOLUME-LOW", color: "#ff7a00", ink: "#fff",
      blurb: "Bids cost+1 on everything she can carry. Wins orders, thin margin.",
      bid: function (ctx) { return canTake(ctx) ? ctx.order.cost + 1 : null; }
    },
    {
      id: "margin-max", name: "Margin Max", tag: "MARGIN", color: "#7c3aed", ink: "#fff",
      blurb: "Only fat orders: passes unless the ceiling leaves real profit.",
      bid: function (ctx) {
        if (!canTake(ctx) || headroomPerUnit(ctx) < 1.6) return null;
        return clampBid(ctx, ctx.order.cost + Math.ceil(ctx.order.size * 2.1));
      }
    },
    {
      id: "adaptive-ada", name: "Adaptive Ada", tag: "ADAPTIVE PACING", color: "#00897b", ink: "#fff",
      blurb: "Markup follows capacity vs orders left; spends hard near the end.",
      bid: function (ctx) { return adaptiveBid(ctx); }
    },
    {
      id: "dice-dodi", name: "Dice Dodi", tag: "SEEDED RANDOM", color: "#d81b60", ink: "#fff",
      blurb: "Seeded-random markup, sometimes passes. Same seed, same dice.",
      bid: function (ctx) {
        if (!canTake(ctx) || ctx.random < 0.14) return null;
        var span = ctx.order.ceiling - ctx.order.cost;
        return clampBid(ctx, ctx.order.cost + 1 + Math.floor(ctx.random * span * 0.85));
      }
    },
    {
      id: "sniper-sari", name: "Sniper Sari", tag: "ENDGAME SNIPER", color: "#1565c0", ink: "#fff",
      blurb: "Sleeps through thin early orders, strikes cost+1 in the last eight.",
      bid: function (ctx) {
        if (!canTake(ctx)) return null;
        if (ctx.ordersLeft <= 8) return ctx.order.cost + 1;
        if (headroomPerUnit(ctx) >= 2.6) return clampBid(ctx, ctx.order.cost + ctx.order.size);
        return null;
      }
    },
    {
      id: "contrarian-koko", name: "Contrarian Koko", tag: "CONTRARIAN", color: "#c62828", ink: "#fff",
      blurb: "Reads the rival's streak: undercuts when behind, milks when ahead.",
      bid: function (ctx) {
        if (!canTake(ctx)) return null;
        var recent = ctx.history.slice(-4);
        var rivalWins = recent.filter(function (s) { return s.winnerSeat !== 0 && s.winnerSeat !== ctx.seat; }).length;
        if (ctx.scoreDiff < 0 || rivalWins >= 3) return ctx.order.cost + 1;
        if (ctx.scoreDiff >= 12) return clampBid(ctx, ctx.order.ceiling - 1);
        return clampBid(ctx, ctx.order.cost + 1 + Math.ceil(ctx.order.size * 0.8));
      }
    },
    {
      id: "density-dina", name: "Density Dina", tag: "PROFIT / CAPACITY", color: "#2e7d32", ink: "#fff",
      blurb: "Prices profit per capacity unit; guards room for better orders.",
      bid: function (ctx) {
        if (!canTake(ctx)) return null;
        var reserve = ctx.ordersLeft > 10 ? 6 : 0;
        if (ctx.capacityLeft - ctx.order.size < reserve && headroomPerUnit(ctx) < 2.2) return null;
        var want = ctx.ordersLeft <= 6 ? 0.6 : 1.35;
        if (headroomPerUnit(ctx) < want) return null;
        return clampBid(ctx, ctx.order.cost + Math.max(1, Math.ceil(ctx.order.size * want)));
      }
    }
  ];

  // Ada's pacing rule: markup follows capacity left vs orders left.
  function adaptiveBid(ctx) {
    if (!canTake(ctx)) return null;
    var pace = ctx.capacityLeft / Math.max(1, ctx.ordersLeft); // units per order left
    var markup;
    if (ctx.ordersLeft <= 5) markup = 1;      // endgame: spend remaining capacity
    else if (pace > 1.5) markup = 1;          // capacity-rich: bid low, win volume
    else if (pace > 0.9) markup = 3;          // balanced pace
    else markup = 6;                          // capacity scarce: charge more
    return clampBid(ctx, ctx.order.cost + markup);
  }

  // Version X vs Y for the compare screen: same bot, one tuned rule.
  // v2 learned from v1's league losses: when capacity runs scarce
  // (<= 10 left), charge +3 more instead of giving orders away cheap.
  function makeBotVersion(bot, version) {
    if (version === 1) return Object.assign({}, bot, { version: 1, name: bot.name + " v1" });
    var tuned = Object.assign({}, bot, { version: 2, name: bot.name + " v2" });
    var base = bot.bid;
    tuned.bid = function (ctx) {
      var b = base(ctx);
      if (b === null) return null;
      return ctx.capacityLeft <= 10 ? clampBid(ctx, b + 3) : b;
    };
    tuned.blurb = "v2: same brain, +3 markup when capacity is scarce (<=10 left).";
    return tuned;
  }

  function botById(id) {
    for (var i = 0; i < BUILTIN_BOTS.length; i++) if (BUILTIN_BOTS[i].id === id) return BUILTIN_BOTS[i];
    return BUILTIN_BOTS[0];
  }
  // Developer contract check: a custom bot needs id, name and bid(ctx).
  function validateBotInterface(bot) {
    var problems = [];
    if (!bot || typeof bot !== "object") return ["bot is not an object"];
    if (!bot.id) problems.push("missing id");
    if (!bot.name) problems.push("missing name");
    if (typeof bot.bid !== "function") problems.push("missing bid(ctx) function");
    return problems;
  }

  BA.BUILTIN_BOTS = BUILTIN_BOTS;
  BA.botById = botById;
  BA.makeBotVersion = makeBotVersion;
  BA.validateBotInterface = validateBotInterface;
  BA.clampBid = clampBid;
})(typeof window !== "undefined" ? window : globalThis);
