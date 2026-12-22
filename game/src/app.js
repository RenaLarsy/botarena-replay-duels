// BotArena UI: Arena, Replay, Leaderboard, Version compare, Developer.
import { runDuel } from './duel-engine.js';
import { BOTS, botById } from './bots.js';
import { exportDuelLogJson, importDuelLogJson, runLeaderboard, compareBotVersions } from './duel-log-io.js';

const app = document.getElementById('app');
const q = new URLSearchParams(location.search);
const state = {
  screen: q.get('screen') || 'arena',
  botA: q.get('a') || 'marge',
  botB: q.get('b') || 'taktik-v2',
  seed: q.get('seed') || 'cargo-5',
  step: Math.min(59, Math.max(0, parseInt(q.get('step') || '11', 10) || 0)),
  playing: false, timer: null, imported: null,
};

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function botOptions(sel) {
  return BOTS.map((b) => `<option value="${b.id}"${b.id === sel ? ' selected' : ''}>${b.name}</option>`).join('');
}
function currentLog() {
  if (state.imported && state.screen === 'replay') return state.imported;
  return runDuel(botById(state.botA), botById(state.botB), state.seed);
}
function flatRows(log) {
  return log.playings.flatMap((p) => p.rows.map((r) => ({ ...r, seatA: p.seatA, seatB: p.seatB })));
}

function seedHashBanner(log) {
  return `<div class="seedhash">
    <div><div class="k">SEED</div><div class="v">${esc(log.seed)}</div></div>
    <div><div class="k">DUEL-LOG HASH</div><div class="v">#${log.hash}</div></div>
    <div><div class="k">TOTAL (BOTH PLAYINGS)</div><div class="v">${botById(log.botX).name} ${log.totalX} – ${log.totalY} ${botById(log.botY).name}</div></div>
  </div>`;
}

function botCard(bot, seat, bid, valid, cap, score, isWinner) {
  const bidHtml = bid === null ? '<span class="pass">PASS</span>'
    : bid + ' <small>pts' + (valid ? '' : ' · invalid') + '</small>';
  return `<section class="botcard${isWinner ? ' win' : ''}" style="border-top-color:${bot.color}">
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · WINS TIES' : ''}</div>
    <h2 style="color:${bot.color}">${bot.name}</h2>
    <div class="blurb">${bot.blurb}</div>
    <div class="bid">${bidHtml}</div>
    <div class="stats"><span>Score ${score}</span><span>Capacity ${cap}/24</span></div>
    <div class="bar"><i style="width:${(cap / 24) * 100}%"></i></div>
  </section>`;
}

function duelView(log, step, mode) {
  const rows = flatRows(log);
  const r = rows[step];
  const botA = botById(r.seatA), botB = botById(r.seatB);
  const strip = rows.slice((r.playing - 1) * 30, r.playing * 30).map((x, i) => {
    const cls = x.winner === 'A' ? 'wa' : x.winner === 'B' ? 'wb' : 'none';
    const cur = (r.playing - 1) * 30 + i === step ? ' cur' : '';
    return `<span class="${cls}${cur}" title="Order ${x.order}">${x.order}</span>`;
  }).join('');
  return `${seedHashBanner(log)}
  <div class="controls">
    <label>Bot A <select id="selA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="selB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seedIn" value="${esc(state.seed)}"></label>
    <button class="act" id="apply">Run duel</button>
    <button class="act" id="back">◀ Step back</button>
    <button class="act" id="play">${state.playing ? '❚❚ Pause' : '▶ Play'}</button>
    <button class="act" id="fwd">Step forward ▶</button>
    <strong>${mode === 'replay' ? 'Replay' : 'Live duel'} · Playing ${r.playing} of 2 (seats ${r.playing === 1 ? 'as chosen' : 'swapped'}) · Order ${r.order} of 30</strong>
  </div>
  <div class="duelgrid">
    ${botCard(botA, 'A', r.bidA, r.validA, r.capA, r.scoreA, r.winner === 'A')}
    <section class="ordercard">
      <div class="no">DELIVERY ORDER ${r.order} / 30</div>
      <div class="big">${r.size} unit${r.size > 1 ? 's' : ''}</div>
      <p>Price ceiling <strong>${r.ceiling} pts</strong><br>
      Cost <strong>${r.cost} pts</strong> (3 per unit)<br>
      Valid bid: above ${r.cost}, at most ${r.ceiling},<br>with ${r.size} capacity free.<br>
      Lowest valid bid wins; tie → Seat A.</p>
    </section>
    ${botCard(botB, 'B', r.bidB, r.validB, r.capB, r.scoreB, r.winner === 'B')}
  </div>
  <div class="why">${r.winner ? '🏆 ' + (r.winner === 'A' ? botA.name : botB.name) + ' wins +' + r.profit + ' pts. ' : '— Nobody wins. '}${esc(r.why)}</div>
  <div class="strip">${strip}</div>
  <p class="sub">Order strip for playing ${r.playing}: amber = Seat A took it, teal = Seat B, purple = no valid bid. Step through all 60 orders (30 orders × 2 playings, capacity reset to 24 each playing).</p>`;
}

function wireDuel() {
  const go = () => {
    state.botA = document.getElementById('selA').value;
    state.botB = document.getElementById('selB').value;
    state.seed = document.getElementById('seedIn').value.trim() || 'harbour-7';
    state.imported = null; state.step = 0; render();
  };
  document.getElementById('apply').onclick = go;
  document.getElementById('back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('fwd').onclick = () => { state.step = Math.min(59, state.step + 1); render(); };
  document.getElementById('play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) {
      state.timer = setInterval(() => {
        if (state.step >= 59) { state.playing = false; clearInterval(state.timer); }
        else state.step++;
        render();
      }, 900);
    }
    render();
  };
}

function leagueView() {
  const seeds = ['harbour-7', 'dock-12', 'ledger-3', 'tide-9', 'cargo-5', 'berth-21'];
  const { rows, fixtures } = runLeaderboard(seeds);
  const body = rows.map((r, i) => `<tr class="${i === 0 ? 'top' : ''}">
    <td>${i + 1}</td><td style="color:${r.color};font-weight:900">${r.name}</td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><strong>${r.points}</strong></td><td>${r.avg.toFixed(1)}</td></tr>`).join('');
  return `<h1>Leaderboard — round-robin league</h1>
  <p class="sub">Every pair of built-in bots, ${seeds.length} seeds (${seeds.join(', ')}); each duel plays the 30 orders twice with seats swapped. League points: 3 per win, 1 per draw. ${fixtures.length} duels, all deterministic — re-running gives this exact table.</p>
  <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr>${body}</table>
  <p class="sub">Latest fixture: ${esc(fixtures[fixtures.length - 1].x)} vs ${esc(fixtures[fixtures.length - 1].y)} on seed ${esc(fixtures[fixtures.length - 1].seed)} ended ${fixtures[fixtures.length - 1].totalX}–${fixtures[fixtures.length - 1].totalY}, log #${fixtures[fixtures.length - 1].hash}.</p>`;
}

function compareView() {
  const seeds = ['harbour-7', 'dock-12', 'ledger-3', 'tide-9'];
  const opponents = ['sprint', 'marge', 'zufall-fix'];
  const c = compareBotVersions('taktik-v1', 'taktik-v2', opponents, seeds);
  const delta = c.totalY - c.totalX;
  const legs = c.legs.map((l) => `<tr><td>${l.opponent}</td><td>${l.seed}</td>
    <td>${l.xScore}–${l.xFoe}</td><td>${l.yScore}–${l.yFoe}</td>
    <td class="${l.yScore - l.xScore >= 0 ? 'good' : 'bad'}">${l.yScore - l.xScore >= 0 ? '+' : ''}${l.yScore - l.xScore}</td></tr>`).join('');
  const changed = c.changed.slice(0, 14).map((x) => `<tr><td>${x.opponent}</td><td>${x.seed}</td>
    <td>P${x.playing} #${x.order}</td><td>${x.size}u · ceil ${x.ceiling}</td>
    <td>${x.bidX ?? 'pass'} → ${x.bidY ?? 'pass'}</td><td>${esc(x.note)}</td></tr>`).join('');
  return `<h1>Version comparison — Taktik v1 vs v2</h1>
  <p class="sub">Both versions face the same three opponents (Sprint, Marge, Zufall-fix) on the same ${seeds.length} seeds (${seeds.join(', ')}), identical order sequences, seats swapped in every duel.</p>
  <p class="delta">v1 total ${c.totalX} (${c.winsX} duel wins) · v2 total ${c.totalY} (${c.winsY} duel wins) ·
  <span class="${delta >= 0 ? 'good' : 'bad'}">Δ ${delta >= 0 ? '+' : ''}${delta} for v2</span></p>
  <div class="cols"><div><h2>Per opponent &amp; seed</h2>
  <table><tr><th>Opponent</th><th>Seed</th><th>v1</th><th>v2</th><th>Δ</th></tr>${legs}</table></div>
  <div><h2>Orders where the result changed (${c.changed.length}, first 14 shown)</h2>
  <div class="scroll"><table><tr><th>Vs</th><th>Seed</th><th>Order</th><th>Task</th><th>Bid v1→v2</th><th>What changed</th></tr>${changed}</table></div></div></div>`;
}

function devView() {
  const log = runDuel(botById(state.botA), botById(state.botB), state.seed);
  return `<h1>Developer page — write your own bot</h1>
  <div class="cols"><div>
  <p class="sub">A bot is a JavaScript object with a <strong>bid(state)</strong> function. It sees the order and its own capacity — never the rival's hidden bid — and returns one integer bid or <strong>null</strong> to pass.</p>
  <pre>// game/src/bots.js — add yours to BOTS
{
  id: 'my-bot', name: 'My Bot', color: '#ffffff',
  blurb: 'What it tries to do.',
  bid(state) {
    // state: { size, ceiling, cost, capacityLeft,
    //   ordersLeft, orderIndex, score, foeScore,
    //   seat, seed, playing, rng }
    if (state.capacityLeft &lt; state.size) return null;
    const want = state.cost + 2;
    return want &lt;= state.ceiling ? want : null;
  }
}</pre>
  <p class="sub">Valid only if <strong>cost &lt; bid ≤ ceiling</strong> and capacity covers the order. Lowest valid bid wins, ties go to Seat A, winner earns bid − cost and spends the capacity. Then pick your bot in the Arena — leaderboard and comparison pick it up from the same BOTS list.</p>
  </div><div>
  <h2>Duel-log JSON export / import</h2>
  <p class="sub">Full log for ${botById(log.botX).name} vs ${botById(log.botY).name}, seed <strong>${esc(log.seed)}</strong>, hash <strong>#${log.hash}</strong>. Export it, paste any log back and import to replay it order by order; import recomputes the hash and refuses a tampered log.</p>
  <textarea id="logBox">${esc(exportDuelLogJson(log))}</textarea>
  <div class="controls" style="margin-top:10px">
    <button class="act" id="dl">Download JSON</button>
    <button class="act" id="imp">Import &amp; replay</button>
    <span id="impMsg"></span>
  </div></div></div>`;
}

function wireDev() {
  document.getElementById('dl').onclick = () => {
    const blob = new Blob([document.getElementById('logBox').value], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'botarena-duel.json'; a.click();
    URL.revokeObjectURL(a.href);
  };
  document.getElementById('imp').onclick = () => {
    const msg = document.getElementById('impMsg');
    try {
      state.imported = importDuelLogJson(document.getElementById('logBox').value);
      state.botA = state.imported.botX; state.botB = state.imported.botY;
      state.seed = state.imported.seed; state.step = 0; state.screen = 'replay';
      render();
    } catch (e) { msg.textContent = 'Import refused: ' + e.message; msg.className = 'bad'; }
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('on', b.dataset.screen === state.screen));
  if (state.screen === 'arena' || state.screen === 'replay') {
    app.innerHTML = duelView(currentLog(), state.step, state.screen);
    wireDuel();
  } else if (state.screen === 'league') app.innerHTML = leagueView();
  else if (state.screen === 'compare') app.innerHTML = compareView();
  else { app.innerHTML = devView(); wireDev(); }
}

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { state.screen = b.dataset.screen; state.playing = false; clearInterval(state.timer); render(); };
});
render();
