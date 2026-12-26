// Arena UI: five working screens driven by the real duel engine —
// live duel, seed replay, round-robin leaderboard, version comparison,
// and the developer page (bot interface + log export/import verify).
(function () {
  "use strict";
  var BA = window.BotArena;
  var params = new URLSearchParams(location.search);
  var state = {
    screen: params.get("shot") || "arena",
    seed: params.get("seed") || "2607",
    botA: params.get("a") || "volume-vera",
    botB: params.get("b") || "adaptive-ada",
    step: parseInt(params.get("step") || "34", 10),
    playing: false, timer: null,
    leagueSeed: params.get("leagueSeed") || "2607",
    compareBot: params.get("compare") || "adaptive-ada",
    importResult: "", importOk: null
  };
  if (["arena", "replay", "league", "compare", "developer"].indexOf(state.screen) < 0) state.screen = "arena";
  var app = document.getElementById("app"), nav = document.getElementById("nav");
  var SCREENS = [["arena", "⚔ Arena"], ["replay", "↺ Replay"], ["league", "🏆 League"], ["compare", "⇄ Compare"], ["developer", "{ } Developer"]];
  var REASONS = {
    "lowest-bid": "✓ LOWEST SEALED BID", "tie-seat-priority": "= TIE → SEAT 1 PRIORITY",
    "rival-pass": "✓ RIVAL PASSED", "rival-invalid": "✓ RIVAL BID INVALID", "no-valid-bid": "✕ NO VALID BID — NOBODY"
  };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function initials(name) { return name.split(" ").map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase(); }
  function duel() { return BA.runDuelSeatSwap(state.seed, BA.botById(state.botA), BA.botById(state.botB)); }
  function flatSteps(log) { return log.playings[0].steps.concat(log.playings[1].steps); }
  // Running totals for botA/botB after `step` revealed orders (both playings).
  function running(log, step) {
    var r = { scoreA: 0, scoreB: 0, wonA: 0, wonB: 0, capA: 24, capB: 24 };
    flatSteps(log).slice(0, step).forEach(function (s) {
      var aIsSeat1 = s.playing === 1;
      if (s.winnerSeat > 0) {
        var aWon = (s.winnerSeat === 1) === aIsSeat1;
        if (aWon) { r.scoreA += s.profit; r.wonA++; } else { r.scoreB += s.profit; r.wonB++; }
      }
      r.capA = aIsSeat1 ? s.capacitySeat1 : s.capacitySeat2;
      r.capB = aIsSeat1 ? s.capacitySeat2 : s.capacitySeat1;
    });
    return r;
  }
  function botOptions(selected) {
    return BA.BUILTIN_BOTS.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === selected ? " selected" : "") + ">" + esc(b.name) + "</option>";
    }).join("");
  }
  function botCard(bot, seat, bid, isWinner, score, cap, won) {
    var avg = won ? Math.round((score / won) * 10) / 10 : 0;
    return '<section class="botcard' + (isWinner ? " winner" : "") + '">' +
      '<div class="bothead"><div class="avatar" style="background:' + bot.color + ";color:" + bot.ink + '">' + initials(bot.name) + "</div>" +
      '<div><div class="botname">' + esc(bot.name) + '</div><span class="bottag">' + esc(bot.tag) + '</span></div>' +
      '<div class="seat">SEAT ' + seat + (seat === 1 ? "<br>★ tie priority" : "") + "</div></div>" +
      '<div class="bidlabel">SEALED BID</div>' +
      (bid == null ? '<div class="bidnum pass">PASS</div>' : '<div class="bidnum" style="color:' + bot.color + '">' + bid + "</div>") +
      '<div class="score">Score ' + score + '</div><div class="meta">Orders won ' + won + " · avg profit/order " + avg + "</div>" +
      '<div class="meta">Capacity left ' + cap + " / 24</div>" +
      '<div class="capbar"><div class="capfill" style="width:' + (cap / 24 * 100) + "%;background:" + bot.color + '"></div></div></section>';
  }
  function orderStrip(log, step) {
    var html = '<div class="strip"><h3>ORDER STRIP — same 30 orders twice, seats swapped in playing 2 (cell colour = winner)</h3>';
    log.playings.forEach(function (p, pi) {
      html += '<div class="cells">' + p.steps.map(function (s, i) {
        var idx = pi * 30 + i, revealed = idx < step;
        var aWon = s.winnerSeat > 0 && ((s.winnerSeat === 1) === (pi === 0));
        var bg = !revealed ? "#e8e8e8" : s.winnerSeat === 0 ? "#9e9e9e" : aWon ? BA.botById(state.botA).color : BA.botById(state.botB).color;
        return '<div class="cell' + (idx === step - 1 ? " cur" : "") + '" style="background:' + bg + ';color:#fff">' + s.order + "</div>";
      }).join("") + "</div>";
    });
    return html + "</div>";
  }
  function proofBar(log) {
    return '<div class="proof"><div><div class="k">SEED</div><div class="v">' + esc(log.seed) + '</div></div>' +
      '<div><div class="k">LOG HASH</div><div class="v">#' + log.hash + '</div></div>' +
      '<div class="rules">30 orders ×2 seat-swap · capacity 24 · cost 3/unit · valid bid: cost &lt; bid ≤ ceiling · lowest wins · tie → Seat 1</div></div>';
  }
  function duelControls(extra) {
    return '<div class="controls"><label>Bot A <select id="botA">' + botOptions(state.botA) + '</select></label>' +
      '<label>Bot B <select id="botB">' + botOptions(state.botB) + '</select></label>' +
      '<label>Seed <input type="text" id="seed" value="' + esc(state.seed) + '" size="8"></label>' +
      '<button class="act" data-action="run">▶ Run duel</button>' + (extra || "") + "</div>";
  }
  function stepControls(step) {
    return '<button class="act alt" data-action="back"' + (step <= 1 ? " disabled" : "") + '>◀ Step back</button>' +
      '<button class="act" data-action="playpause">' + (state.playing ? "⏸ Pause" : "▶ Play") + "</button>" +
      '<button class="act alt" data-action="fwd"' + (step >= 60 ? " disabled" : "") + '>Step forward ▶</button>' +
      '<span class="meta">Order ' + step + " / 60 (30 orders × 2 playings)</span>";
  }
  function currentOrderCard(log, step) {
    var s = flatSteps(log)[Math.max(0, step - 1)];
    var seat1 = BA.botById(log.playings[s.playing - 1].seat1), seat2 = BA.botById(log.playings[s.playing - 1].seat2);
    var winnerName = s.winnerSeat === 0 ? "nobody" : (s.winnerSeat === 1 ? seat1 : seat2).name;
    return { step: s, html: '<section class="ordercard"><div class="meta">PLAYING ' + s.playing + " OF 2" + (s.playing === 2 ? " · SEATS SWAPPED" : "") + "</div>" +
      '<div class="big">Order #' + s.order + '</div><div class="row">📦 size ' + s.size + " · ceiling " + s.ceiling + "</div>" +
      '<div class="row">cost ' + s.cost + " (3/unit) · profit = bid − cost</div>" +
      '<div><span class="badge' + (s.winnerSeat === 0 ? " none" : "") + '">' + REASONS[s.reason] + "</span></div>" +
      '<div class="row">' + esc(winnerName) + (s.winnerSeat ? " +" + s.profit + " profit" : "") + "</div></section>" };
  }

  function renderArena() {
    var log = duel(), step = Math.min(60, Math.max(1, state.step)), r = running(log, step), cur = currentOrderCard(log, step), s = cur.step;
    var aSeat = s.playing === 1 ? 1 : 2, bidA = aSeat === 1 ? s.bidSeat1 : s.bidSeat2, bidB = aSeat === 1 ? s.bidSeat2 : s.bidSeat1;
    var aWon = s.winnerSeat === aSeat, bWon = s.winnerSeat > 0 && !aWon;
    app.innerHTML = "<h1>Live duel — sealed bids, seat-swap rematch</h1>" + duelControls(stepControls(step)) +
      '<div class="duelgrid">' +
      botCard(BA.botById(state.botA), aSeat, bidA, aWon, r.scoreA, r.capA, r.wonA) + cur.html +
      botCard(BA.botById(state.botB), 3 - aSeat, bidB, bWon, r.scoreB, r.capB, r.wonB) + "</div>" +
      orderStrip(log, step) + proofBar(log) +
      (step >= 60 ? '<p class="why">Final: ' + esc(BA.botById(state.botA).name) + " " + log.totals.botA + " — " + log.totals.botB + " " + esc(BA.botById(state.botB).name) +
        (log.winner === "draw" ? " · DRAW" : " · 🏆 " + esc(BA.botById(log.winner).name) + " wins the duel") + "</p>" : "");
  }
  function renderReplay() {
    var log = duel(), step = Math.min(60, Math.max(1, state.step)), cur = currentOrderCard(log, step), s = cur.step;
    var seat1 = BA.botById(log.playings[s.playing - 1].seat1), seat2 = BA.botById(log.playings[s.playing - 1].seat2);
    var rows = flatSteps(log).slice(Math.max(0, step - 4), step + 4).map(function (x, i) {
      var idx = Math.max(0, step - 4) + i;
      var shortWhy = { "lowest-bid": "✓ LOWEST BID", "tie-seat-priority": "= TIE → SEAT 1", "rival-pass": "✓ RIVAL PASS", "rival-invalid": "✓ RIVAL INVALID", "no-valid-bid": "✕ NO VALID BID" }[x.reason];
      return "<tr" + (idx === step - 1 ? ' class="top"' : "") + "><td>P" + x.playing + " #" + x.order + "</td><td>" + x.size +
        "</td><td>" + x.ceiling + "</td><td>" + (x.bidSeat1 == null ? "PASS" : x.bidSeat1) + " vs " + (x.bidSeat2 == null ? "PASS" : x.bidSeat2) +
        "</td><td>" + shortWhy + "</td></tr>";
    }).join("");
    app.innerHTML = "<h1>Replay from seed — every order, why it was won</h1>" + duelControls(stepControls(step)) +
      '<div class="grid2"><section class="panel hugeproof"><div class="k">SEED</div><div class="v">' + esc(log.seed) + '</div>' +
      '<div class="k">LOG HASH — SAME SEED + BOTS = SAME HASH, ALWAYS</div><div class="v">#' + log.hash + "</div>" +
      '<p class="why">Playing ' + s.playing + ", order #" + s.order + ": " + esc(BA.explainStepWhyWon(s, seat1.name, seat2.name)) + "</p>" +
      '<p class="meta">Running score (this playing): Seat 1 ' + esc(seat1.name) + " " + s.scoreSeat1 + " · Seat 2 " + esc(seat2.name) + " " + s.scoreSeat2 +
      "<br>Capacity left: " + s.capacitySeat1 + " vs " + s.capacitySeat2 + " / 24 · Final totals " + log.totals.botA + " — " + log.totals.botB + "</p>" +
      '<p class="why">' + (log.winner === "draw" ? "Duel drawn." : "🏆 " + esc(BA.botById(log.winner).name) + " wins the duel " + Math.max(log.totals.botA, log.totals.botB) + "–" + Math.min(log.totals.botA, log.totals.botB) + ".") + "</p></section>" +
      '<section class="panel"><h2>Order log around step ' + step + " / 60</h2><table><tr><th>ORDER</th><th>SIZE</th><th>CEILING</th><th>SEALED BIDS S1 vs S2</th><th>WHY</th></tr>" + rows + "</table></section></div>" +
      orderStrip(log, step);
  }
  function renderLeague() {
    var league = BA.runRoundRobinLeague(state.leagueSeed, BA.BUILTIN_BOTS);
    var rows = league.rows.map(function (r, i) {
      return "<tr" + (i === 0 ? ' class="top"' : "") + "><td>" + (i + 1) + '. <span class="avatar" style="display:inline-flex;width:34px;height:34px;font-size:15px;background:' + r.bot.color + ";color:" + r.bot.ink + '">' + initials(r.bot.name) + "</span> <b>" + esc(r.bot.name) + "</b> <span class='small'>" + esc(r.bot.tag) + "</span></td>" +
        "<td>" + r.played + "</td><td>" + r.won + "W " + r.drawn + "D " + r.lost + 'L</td><td class="pts">' + r.points + "</td><td>" + r.avgScore + "</td><td>" + r.ordersWon + "</td></tr>";
    }).join("");
    app.innerHTML = "<h1>Leaderboard — 21-duel round-robin league</h1>" +
      '<p class="sub">Every pair duels on the same 30 orders in <b>both seat orders</b> (42 playings) · win 3 pts, draw 1 · league seed ' + esc(state.leagueSeed) + "</p>" +
      '<div class="controls"><label>League seed <input type="text" id="leagueSeed" value="' + esc(state.leagueSeed) + '" size="8"></label><button class="act" data-action="league">▶ Run league</button></div>' +
      '<section class="panel"><table><tr><th>BOT</th><th>DUELS</th><th>W / D / L</th><th>LEAGUE POINTS</th><th>AVG SCORE</th><th>ORDERS WON</th></tr>' + rows + "</table>" +
      '<p class="why">🏆 Top: ' + esc(league.rows[0].bot.name) + " — " + league.rows[0].points + " pts, avg score " + league.rows[0].avgScore + " per duel.</p></section>";
  }
  function compareData() {
    var base = BA.botById(state.compareBot);
    var opponents = ["volume-vera", "margin-max", "sniper-sari"].filter(function (id) { return id !== base.id; })
      .concat(["density-dina"]).slice(0, 3).map(BA.botById);
    return BA.compareBotVersions(base, opponents, [state.seed, state.seed + "-b", state.seed + "-c"]);
  }
  function renderCompare() {
    var c = compareData(), log = duel();
    var changed = c.changedOrders.slice(0, 3).map(function (x) {
      return "<tr><td>vs " + esc(x.opponent) + "</td><td>seed " + esc(x.seed) + " P" + x.playing + " #" + x.order + "</td><td>size " + x.size + " ceil " + x.ceiling +
        "</td><td>v1 bid " + (x.bidV1 == null ? "PASS" : x.bidV1) + " → v2 bid " + (x.bidV2 == null ? "PASS" : x.bidV2) + "</td><td>" + x.winnerV1 + " → " + x.winnerV2 + "</td></tr>";
    }).join("");
    function versionCard(v, label) {
      return '<section class="panel"><h2>' + label + ": " + esc(v.bot.name) + '</h2><p class="small">' + esc(v.bot.blurb) + "</p>" +
        '<div class="delta">' + v.totalScore + '</div><p class="meta">total score · ' + v.won + "W " + v.drawn + "D " + v.lost + "L over 9 duels</p></section>";
    }
    app.innerHTML = "<h1>Version comparison — X vs Y, same opponents, same seeds</h1>" +
      '<div class="controls"><label>Bot <select id="compareBot">' + botOptions(state.compareBot) + '</select></label>' +
      '<label>Seed <input type="text" id="seed" value="' + esc(state.seed) + '" size="8"></label><button class="act" data-action="compare">▶ Compare v1 vs v2</button>' +
      '<span class="small">Same 3 opponents (' + c.opponents.map(function (o) { return esc(o.name); }).join(", ") + ") · same seeds " + c.seeds.join(", ") + "</span></div>" +
      '<div class="grid2">' + versionCard(c.v1, "X") + versionCard(c.v2, "Y") + "</div>" +
      '<p class="why">Δ v2 − v1 = ' + (c.delta >= 0 ? "+" : "") + c.delta + " score · " + c.changedOrders.length + " orders changed bid or winner</p>" +
      '<section class="panel"><h2>Changed orders (first ' + Math.min(3, c.changedOrders.length) + " of " + c.changedOrders.length + ")</h2>" +
      "<table><tr><th>OPPONENT</th><th>WHERE</th><th>ORDER</th><th>BID CHANGE</th><th>WINNER CHANGE</th></tr>" + changed + "</table></section>" +
      '<div class="devstrip"><section class="panel"><h2>{ } Developer: bot interface</h2><pre>bid(ctx) -&gt; integer | null  // null = pass\nctx = { order:{size,ceiling,cost},\n  capacityLeft, ordersLeft, scoreDiff,\n  seat, history, random }  // seeded</pre></section>' +
      '<section class="panel"><h2>Log export / import verify</h2><p class="meta">Full duel JSON export; import recomputes hash #' + log.hash +
      " and re-runs seed " + esc(log.seed) + " — tampered logs are refused.</p>" +
      '<button class="act" data-action="goto-dev">Open developer page</button></section></div>';
  }
  function renderDeveloper() {
    var log = duel();
    app.innerHTML = "<h1>Developer — bot interface, log export &amp; import</h1>" + duelControls("") +
      '<div class="grid2"><section class="panel"><h2>Add a bot in one object</h2><pre>var myBot = {\n  id: "my-bot", name: "My Bot",\n  bid: function (ctx) {\n    // ctx.order {index,size,ceiling,cost}\n    // ctx.capacityLeft / rivalCapacityLeft\n    // ctx.ordersLeft, scoreDiff, seat,\n    // ctx.history, ctx.random (seeded)\n    if (ctx.order.size &gt; ctx.capacityLeft)\n      return null;          // pass\n    return ctx.order.cost + 2; // sealed bid\n  }\n};\n// valid only if cost &lt; bid &lt;= ceiling\n// lowest valid bid wins; tie -&gt; Seat 1</pre>' +
      '<p class="meta">7 built-ins: ' + BA.BUILTIN_BOTS.map(function (b) { return esc(b.name); }).join(" · ") + "</p></section>" +
      '<section class="panel"><h2>Export full duel log (JSON)</h2><textarea id="exportText" readonly>' + esc(BA.exportDuelLogJSON(log)) + "</textarea>" +
      '<div class="controls"><button class="act" data-action="download">⬇ Download log JSON</button>' +
      '<span class="meta">seed ' + esc(log.seed) + " · hash #" + log.hash + "</span></div>" +
      "<h2>Import &amp; verify (tamper = refused)</h2>" +
      '<textarea id="importText" placeholder="Paste a duel log JSON here…"></textarea>' +
      '<div class="controls"><button class="act" data-action="import">✓ Verify import</button>' +
      '<button class="act alt" data-action="tamper">Try a tampered log</button></div>' +
      (state.importResult ? '<p class="' + (state.importOk ? "okmsg" : "errmsg") + '">' + esc(state.importResult) + "</p>" : "") +
      "</section></div>";
  }
  function render() {
    nav.innerHTML = SCREENS.map(function (s) {
      return '<button data-screen="' + s[0] + '"' + (state.screen === s[0] ? ' class="on"' : "") + ">" + s[1] + "</button>";
    }).join("");
    ({ arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, developer: renderDeveloper })[state.screen]();
  }
  function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
  function readDuelControls() {
    var a = document.getElementById("botA"), b = document.getElementById("botB"), s = document.getElementById("seed");
    if (a) state.botA = a.value; if (b) state.botB = b.value; if (s && s.value) state.seed = s.value;
  }
  nav.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-screen]"); if (!btn) return;
    stopPlay(); state.screen = btn.getAttribute("data-screen"); render();
  });
  app.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]"); if (!btn) return;
    var action = btn.getAttribute("data-action");
    if (action === "run") { readDuelControls(); state.step = 60; }
    else if (action === "fwd") state.step = Math.min(60, state.step + 1);
    else if (action === "back") state.step = Math.max(1, state.step - 1);
    else if (action === "playpause") {
      if (state.playing) stopPlay();
      else {
        if (state.step >= 60) state.step = 1;
        state.playing = true;
        state.timer = setInterval(function () {
          state.step++;
          if (state.step >= 60) { state.step = 60; stopPlay(); }
          render();
        }, 650);
      }
    }
    else if (action === "league") { var ls = document.getElementById("leagueSeed"); if (ls && ls.value) state.leagueSeed = ls.value; }
    else if (action === "compare") { var cb = document.getElementById("compareBot"); if (cb) state.compareBot = cb.value; readDuelControls(); }
    else if (action === "goto-dev") state.screen = "developer";
    else if (action === "download") { BA.downloadDuelLog(duel()); return; }
    else if (action === "import" || action === "tamper") {
      var text = document.getElementById("importText").value;
      if (action === "tamper") {
        var fake = JSON.parse(BA.exportDuelLogJSON(duel()));
        fake.totals.botA += 50; // tamper with the score, keep the old hash
        text = JSON.stringify(fake);
      }
      var result = BA.importAndVerifyDuelLog(text);
      state.importOk = result.ok; state.importResult = result.ok ? result.message : result.error;
    }
    render();
  });
  render();
})();
