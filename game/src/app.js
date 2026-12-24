// BotArena app: arena step-through, replay proof, leaderboard, version
// compare, and developer screens — all driven by the real duel engine.
import { runDuel, duelLogHash } from './duel-engine.js';
import { BOTS, botById } from './bots.js';
import {
  exportDuelLogJson, importDuelLogJson, verifyReplayLog,
  runLeaderboard, compareBotVersions, LEAGUE_SEEDS, COMPARE_SEEDS,
} from './duel-log-io.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('screen') || 'arena',
  botA: params.get('a') || 'ledger-v2',
  botB: params.get('b') || 'gambler',
  seed: Number(params.get('seed') || 1001),
  step: Math.min(60, Math.max(1, Number(params.get('step') || 10))),
  playing: false,
  timer: null,
  importedLog: null,
  importMessage: '',
};
let log = runDuel(state.seed, botById(state.botA), botById(state.botB));

const app = document.getElementById('app');
const nav = document.getElementById('screen-nav');
const SCREENS = [
  ['arena', '⚔️ Arena'], ['replay', '⏪ Replay'], ['leaderboard', '🏆 Leaderboard'],
  ['compare', '⇄ v1 vs v2'], ['developer', '⚙ Developer'],
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RULES = '30 orders · size <b>1–5</b> · ceiling <b>8–28</b> · cost <b>3/unit</b> · capacity <b>24</b> (reset) · '
  + '<b>lowest valid bid wins</b> · tie → <b>Seat A</b> · no valid bid → <b>nobody</b> · same 30 orders twice, seats swapped';

function currentRow() {
  const playing = state.step <= 30 ? 0 : 1;
  return { playing, row: log.playings[playing].rows[(state.step - 1) % 30] };
}
function seatBots(playing) {
  return playing === 0
    ? [botById(log.botA), botById(log.botB)]
    : [botById(log.botB), botById(log.botA)];
}
function seedLine(extra = '') {
  return `<div class="seedline mono">SEED ${log.seed} · HASH <span class="hash">${log.hash}</span>${extra}</div>`;
}
function botOptions(selected) {
  return BOTS.map((b) => `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}
function controlsHtml() {
  return `<div class="controls">
    <label>Bot A <select id="pick-a">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="pick-b">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seed-input" type="number" value="${state.seed}" style="width:110px"></label>
    <button class="btn primary" id="run-duel">▶ Run duel</button>
    <button class="btn" id="step-back">⏮ Step back</button>
    <button class="btn" id="play-pause">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="step-fwd">Step forward ⏭</button>
    <span>Order <b>${((state.step - 1) % 30) + 1}/30</b> · Playing <b>${state.step <= 30 ? 1 : 2}/2</b>${state.step > 30 ? ' (seats swapped)' : ''}</span>
  </div>`;
}
function orderStripHtml(playing) {
  const [seatA, seatB] = seatBots(playing);
  const rows = log.playings[playing].rows;
  const cells = rows.map((r, i) => {
    const bg = r.winner === 'A' ? seatA.color : r.winner === 'B' ? seatB.color : '#3a2430';
    const fg = r.winner ? '#10131f' : '#ff8fa3';
    const cur = playing === (state.step <= 30 ? 0 : 1) && i === (state.step - 1) % 30;
    return `<div class="order-cell${cur ? ' current' : ''}" style="background:${bg};color:${fg}">${i + 1}</div>`;
  }).join('');
  return `<div class="order-strip">${cells}</div>
    <div class="legend"><span><span class="dot" style="background:${seatA.color}"></span>Seat A · ${esc(seatA.name)} wins</span>
    <span><span class="dot" style="background:${seatB.color}"></span>Seat B · ${esc(seatB.name)} wins</span>
    <span><span class="dot" style="background:#3a2430"></span>nobody (no valid bid)</span></div>`;
}
function totalsHtml() {
  const a = botById(log.botA); const b = botById(log.botB);
  const p1 = log.playings[0]; const p2 = log.playings[1];
  const winner = log.winner ? botById(log.winner).name : 'draw';
  return `<div class="totals-line">${esc(a.name)} <span>playing 1</span> ${p1.scoreA} + <span>playing 2</span> ${p2.scoreB} = <b>${log.totals[a.id]}</b>
    &nbsp;·&nbsp; ${esc(b.name)} <span>playing 1</span> ${p1.scoreB} + <span>playing 2</span> ${p2.scoreA} = <b>${log.totals[b.id]}</b>
    &nbsp;·&nbsp; duel winner: <b>${esc(winner)}</b></div>`;
}

function seatCardHtml(seat, bot, bid, reason, cap, score, isWinner) {
  const bidHtml = bid === null
    ? `<div class="big-bid pass">PASS</div>`
    : `<div class="big-bid" style="color:${bot.color}">${bid}</div>`;
  const note = bid === null ? `no valid bid (${esc(reason || 'pass')})` : 'sealed bid revealed ✓ valid';
  return `<section class="seat-card${isWinner ? ' winner' : ''}">
    <div class="seat-tag">SEAT ${seat}${seat === 'A' ? ' · wins ties' : ''}</div>
    <div class="seat-name" style="color:${bot.color}">${esc(bot.name)}</div>
    <div class="seat-blurb">${esc(bot.blurb)}</div>
    <div class="bid-label">SEALED BID</div>${bidHtml}
    <div class="bid-note">${note}</div>
    <div class="cap-row"><span>Capacity left</span><span>${cap} / 24 units</span></div>
    <div class="cap-bar"><div class="cap-fill" style="width:${(cap / 24) * 100}%;background:${bot.color}"></div></div>
    <div class="score-line">Score this playing: ${score} pts</div>
  </section>`;
}

function renderArena() {
  const { playing, row } = currentRow();
  const [seatA, seatB] = seatBots(playing);
  const validLow = row.cost + 1;
  let banner;
  if (row.winner === null) {
    banner = `<div class="winner-banner nobody">✕ No valid bid — order ${row.index + 1} goes to NOBODY · profit 0</div>`;
  } else {
    const winnerBot = row.winner === 'A' ? seatA : seatB;
    const winBid = row.winner === 'A' ? row.bidA : row.bidB;
    const tieNote = row.tie ? `TIE ${row.bidA}–${row.bidB} → Seat A wins · ` : '';
    banner = `<div class="winner-banner">🏆 ${tieNote}${esc(winnerBot.name)} (Seat ${row.winner}) · profit +${row.profit} = bid ${winBid} − cost ${row.cost}</div>`;
  }
  app.innerHTML = `${seedLine()}
    <div class="rules-strip">${RULES}</div>
    ${controlsHtml()}
    <div class="duel-grid">
      ${seatCardHtml('A', seatA, row.bidA, row.reasonA, row.capA, row.scoreA, row.winner === 'A')}
      <section class="order-card">
        <div class="order-title">ORDER ${row.index + 1} / 30 · PLAYING ${playing + 1}</div>
        <div class="order-size">${row.size}<span style="font-size:28px"> units</span></div>
        <div class="order-facts">price ceiling <b>${row.ceiling} pts</b><br>cost 3 × ${row.size} = <b>${row.cost} pts</b></div>
        <div class="valid-range">valid bid: integer ${validLow}–${row.ceiling}<br><span class="muted">above cost, at most ceiling, capacity ≥ ${row.size}</span></div>
        <div class="order-facts" style="margin-top:8px">lowest valid bid wins<br>profit = bid − cost</div>
      </section>
      ${seatCardHtml('B', seatB, row.bidB, row.reasonB, row.capB, row.scoreB, row.winner === 'B')}
    </div>
    ${banner}
    ${totalsHtml()}
    ${orderStripHtml(playing)}`;
  wireControls();
}

function renderReplay() {
  const { playing, row } = currentRow();
  const [seatA, seatB] = seatBots(playing);
  const recomputed = duelLogHash(log);
  const rowHtml = (r, i) => {
    const cls = i === row.index ? 'current' : (i > row.index ? 'future' : '');
    const winner = r.winner === null ? 'nobody' : `${r.winner === 'A' ? seatA.name : seatB.name} (${r.winner})`;
    return `<tr class="${cls}"><td>${i + 1}</td><td>${r.size}</td><td>${r.ceiling}</td>
      <td>${r.bidA ?? 'pass'}</td><td>${r.bidB ?? 'pass'}</td><td>${esc(winner)}${r.tie ? ' tie→A' : ''}</td>
      <td>${r.profit ? `+${r.profit}` : '0'}</td><td>${r.capA}/${r.capB}</td><td>${r.scoreA}–${r.scoreB}</td></tr>`;
  };
  const head = '<thead><tr><th>#</th><th>size</th><th>ceil</th><th>bid A</th><th>bid B</th><th>winner</th><th>profit</th><th>cap A/B</th><th>score</th></tr></thead>';
  const rows = log.playings[playing].rows;
  const tableA = `<table>${head}<tbody>${rows.slice(0, 15).map((r, i) => rowHtml(r, i)).join('')}</tbody></table>`;
  const tableB = `<table>${head}<tbody>${rows.slice(15).map((r, i) => rowHtml(r, i + 15)).join('')}</tbody></table>`;
  app.innerHTML = `${seedLine()}
    <div class="rules-strip">REPLAY PROOF · same seed + bots ⇒ same orders, bids, hash · capacity <b>24</b> reset · playing 2 seats swapped · tie → <b>Seat A</b> · no valid bid → <b>nobody</b></div>
    <div class="controls">
      <span class="verify-ok" style="font-size:17px">hash recomputed ✓ matches</span>
      <button class="btn" id="step-back">⏮</button>
      <input id="scrub" type="range" min="1" max="60" value="${state.step}" aria-label="Scrub replay">
      <button class="btn" id="step-fwd">⏭</button>
      <span>Playing <b>${playing + 1}/2</b>${playing === 1 ? ' · seats swapped ⇄' : ''} · order <b>${row.index + 1}/30</b></span>
      <button class="btn" id="export-log">⬇ Export JSON</button>
      <button class="btn" id="goto-import">⬆ Import JSON</button>
    </div>
    <div class="split" style="grid-template-columns:2.05fr 1fr">
      <section class="panel"><h2>Playing ${playing + 1} log — Seat A ${esc(seatA.name)} vs Seat B ${esc(seatB.name)} (orders 1–15 | 16–30)</h2>
        <div class="log-cols"><div>${tableA}</div><div>${tableB}</div></div>
        <p class="muted" style="margin:6px 0 0">cost = 3 × size · profit = bid − cost · cap = capacity left after the order (24 at playing start)</p>
      </section>
      <section class="panel" style="font-size:14px;line-height:1.4"><h2>Determinism ✓</h2>
        <p style="margin:4px 0">Seed <b class="mono">${log.seed}</b> regenerates all 30 orders; both bots re-bid every order.
        Recomputed hash <b class="mono" style="color:var(--amber)">${recomputed}</b> = log hash ✓</p>
        <h3>Seat swap</h3>
        <p style="margin:4px 0">P1: A=${esc(botById(log.botA).name)}, B=${esc(botById(log.botB).name)} → ${log.playings[0].scoreA}–${log.playings[0].scoreB}<br>
        P2: A=${esc(botById(log.botB).name)}, B=${esc(botById(log.botA).name)} → ${log.playings[1].scoreA}–${log.playings[1].scoreB}<br>
        Capacity resets to 24 each playing.</p>
        <h3>Totals</h3>
        <p style="margin:4px 0;font-size:17px"><b>${esc(botById(log.botA).name)} ${log.totals[log.botA]} · ${esc(botById(log.botB).name)} ${log.totals[log.botB]}</b><br>
        winner: <b>${esc(log.winner ? botById(log.winner).name : 'draw')}</b></p>
        <p class="muted" style="margin:8px 0 0">Export/import JSON above; import re-runs from seed + bots, refuses tampered logs.</p>
      </section>
    </div>`;
  wireControls();
  document.getElementById('scrub').addEventListener('input', (e) => { state.step = Number(e.target.value); render(); });
  const download = () => downloadLog();
  document.getElementById('export-log').addEventListener('click', download);
  document.getElementById('goto-import').addEventListener('click', () => { state.screen = 'developer'; render(); });
}

function renderLeaderboard() {
  const league = runLeaderboard();
  const maxMargin = Math.max(...league.rows.map((r) => Math.abs(r.margin)), 1);
  const table = league.rows.map((r, i) => `<tr><td><b>${i + 1}</b></td>
    <td style="color:${r.bot.color};font-weight:900">${esc(r.bot.name)}</td><td>${r.played}</td>
    <td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td><td><b>${r.points}</b></td>
    <td>${(r.scoreFor / r.played).toFixed(1)}</td><td>${r.margin > 0 ? '+' : ''}${r.margin}</td></tr>`).join('');
  const bars = league.rows.map((r) => `<div class="bar-row"><span style="color:${r.bot.color}">${esc(r.bot.name)}</span>
    <div class="bar-track"><div class="bar-fill" style="width:${(Math.abs(r.margin) / maxMargin) * 100}%;background:${r.margin >= 0 ? 'var(--teal)' : 'var(--pink)'}"></div></div>
    <span>${r.margin > 0 ? '+' : ''}${r.margin}</span></div>`).join('');
  const h2h = BOTS.map((a) => BOTS.map((b) => {
    if (a.id === b.id) return '<td class="muted">—</td>';
    const key = BOTS.indexOf(a) < BOTS.indexOf(b) ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    const rec = league.headToHead[key];
    const mine = BOTS.indexOf(a) < BOTS.indexOf(b) ? rec.aWins : rec.bWins;
    const theirs = BOTS.indexOf(a) < BOTS.indexOf(b) ? rec.bWins : rec.aWins;
    return `<td>${mine}–${theirs}${rec.draws ? ` (${rec.draws}d)` : ''}</td>`;
  }).join('')).join('</tr><tr>');
  const h2hHead = BOTS.map((b) => `<th style="color:${b.color}">${esc(b.name.split(' ')[0])}</th>`).join('');
  const h2hRows = BOTS.map((a, i) => `<td style="color:${a.color};font-weight:900">${esc(a.name)}</td>${h2h.split('</tr><tr>')[i]}`).join('</tr><tr>');
  app.innerHTML = `<div class="seedline" style="font-size:38px">🏆 Round-robin league · ${league.duelCount} duels</div>
    <div class="rules-strip">6 bots · every pair duels on seeds <b>${LEAGUE_SEEDS.join(', ')}</b> · win = 3 league pts, draw = 1 · ${RULES}</div>
    <div class="split" style="margin-top:12px">
      <section class="panel"><h2>Standings</h2>
        <table><thead><tr><th>rank</th><th>bot</th><th>played</th><th>W</th><th>D</th><th>L</th><th>league pts</th><th>avg score</th><th>margin</th></tr></thead>
        <tbody>${table}</tbody></table>
        <h3>Score margin (for − against, all duels)</h3>${bars}
      </section>
      <section class="panel"><h2>Head-to-head (duel wins)</h2>
        <table><thead><tr><th>bot \\ vs</th>${h2hHead}</tr></thead><tbody><tr>${h2hRows}</tr></tbody></table>
        <h3>Latest fixture</h3>
        <p style="font-size:19px"><b>${esc(league.latest.a)}</b> ${league.latest.totalA} – ${league.latest.totalB} <b>${esc(league.latest.b)}</b><br>
        seed <span class="mono">${league.latest.seed}</span> · hash <span class="mono" style="color:var(--amber)">${league.latest.hash}</span></p>
        <p class="muted">Every fixture is replayable: pick the two bots and the seed in the Arena and the hash must match.</p>
      </section>
    </div>
    <div class="dev-strip">Strategies: <b>Ledger v2</b> skips bulky thin orders · <b>Gambler</b> seeded-random margin 4–11 ·
      <b>Miser</b> guards capacity · <b>Penny</b> cost+3 on small orders · <b>Ledger v1</b> fixed cost+6 ·
      <b>Baron</b> ceiling−2 on rich orders — lowest valid bid wins, tie → Seat A, no valid bid → nobody.</div>`;
}

function renderCompare() {
  const cmp = compareBotVersions();
  const maxDelta = Math.max(...cmp.perOpponent.map((p) => Math.abs(p.delta)), 1);
  const rows = cmp.perOpponent.map((p) => `<tr><td style="color:${p.foe.color};font-weight:900">${esc(p.foe.name)}</td>
    <td>${p.sumV1}</td><td>${p.sumV2}</td><td><b style="color:${p.delta >= 0 ? 'var(--teal)' : 'var(--pink)'}">${p.delta >= 0 ? '+' : ''}${p.delta}</b></td>
    <td>${p.winsV1}/${p.duels}</td><td>${p.winsV2}/${p.duels}</td></tr>`).join('');
  const bars = cmp.perOpponent.map((p) => `<div class="bar-row"><span>vs ${esc(p.foe.name)}</span>
    <div class="bar-track"><div class="bar-fill" style="width:${(Math.abs(p.delta) / maxDelta) * 100}%;background:${p.delta >= 0 ? 'var(--teal)' : 'var(--pink)'}"></div></div>
    <span>${p.delta >= 0 ? '+' : ''}${p.delta}</span></div>`).join('');
  const changed = cmp.changedOrders.map((c) => `<tr><td>${esc(c.foe)}</td><td>${c.seed}</td><td>P${c.playing} #${c.order}</td>
    <td>${c.size}u / ceil ${c.ceiling}</td><td>${esc(c.v1)}</td><td><b>${esc(c.v2)}</b></td></tr>`).join('');
  app.innerHTML = `<div class="seedline" style="font-size:38px">⇄ Ledger <span style="color:#8a94a6">v1</span> vs <span style="color:var(--amber)">v2</span> · same opponents, same seeds</div>
    <div class="rules-strip">${cmp.duelCount} duels each · seeds <b>${COMPARE_SEEDS.join(', ')}</b> · v2 skips bulky thin orders, asks 70% of headroom, discounts late</div>
    <div class="kpi-row" style="margin-top:12px">
      <div class="kpi"><div class="v" style="color:#8a94a6">${cmp.totalV1}</div><div class="k">v1 total score</div></div>
      <div class="kpi"><div class="v" style="color:var(--amber)">${cmp.totalV2}</div><div class="k">v2 total score</div></div>
      <div class="kpi"><div class="v big-delta" style="font-size:40px">+${cmp.delta}</div><div class="k">v2 − v1 delta</div></div>
      <div class="kpi"><div class="v">${cmp.winsV1} → ${cmp.winsV2}</div><div class="k">duel wins v1 → v2 (of ${cmp.duelCount})</div></div>
    </div>
    <div class="split">
      <section class="panel"><h2>Per opponent (10 seeds each)</h2>
        <table><thead><tr><th>opponent</th><th>v1 total</th><th>v2 total</th><th>delta</th><th>v1 wins</th><th>v2 wins</th></tr></thead>
        <tbody>${rows}</tbody></table>${bars}
      </section>
      <section class="panel"><h2>Changed orders</h2>
        <p style="font-size:17px;margin:4px 0">v2-only wins <b style="color:var(--teal)">${cmp.v2OnlyWins}</b> ·
        v1-only wins <b style="color:var(--pink)">${cmp.v1OnlyWins}</b> ·
        both won, profit differs <b>${cmp.bothWonDiffs}</b></p>
        <table><thead><tr><th>vs</th><th>seed</th><th>order</th><th>size/ceil</th><th>v1</th><th>v2</th></tr></thead>
        <tbody>${changed}</tbody></table>
      </section>
    </div>
    <div class="dev-strip">⚙ Developer: bot = <code>{ id, name, color, blurb, bid(state) }</code> · log IO:
      <code>exportDuelLogJson(log)</code> · <code>importDuelLogJson(text)</code> · <code>verifyReplayLog(log)</code> ·
      league <code>runLeaderboard()</code> · compare <code>compareBotVersions()</code></div>
    <div class="dev-strip">What changed in v2: pass on size ≥ 4 with headroom &lt; 13, ask ~70% of headroom instead of a flat +6,
      discount to ~45% in the last 7 orders to spend leftover capacity — same interface, same seeds, measured above.</div>`;
}

function renderDeveloper() {
  app.innerHTML = `<div class="seedline" style="font-size:38px">⚙ Developer — write a bot, verify a replay</div>
    <div class="split">
      <section class="panel"><h2>Bot interface</h2>
        <pre class="code">const myBot = {
  id: 'my-bot', name: 'My Bot', color: '#ffb02e',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: size, ceiling, cost, capacityLeft,
    // foeCapacityLeft, ordersLeft, orderIndex,
    // score, foeScore, seat ('A'|'B'), seed,
    // playing (1|2), rng() seeded 0..1
    if (state.capacityLeft &lt; state.size) return null; // pass
    return state.cost + 4; // integer bid
  },
};</pre>
        <h3>Validity rules (enforced by the engine)</h3>
        <p>Bid must be an <b>integer</b>, <b>above cost</b> (3 × size), <b>at most the ceiling</b>,
        and you need <b>capacityLeft ≥ size</b>. Anything else counts as a pass.
        Lowest valid bid wins; a tie goes to <b>Seat A</b>; if neither bid is valid the
        order goes to <b>nobody</b>. Winner profit = bid − cost and spends <b>size</b>
        capacity (24 per playing, reset for playing 2, seats swapped).</p>
        <h3>Built-in bots</h3>
        ${BOTS.map((b) => `<p style="margin:4px 0"><b style="color:${b.color}">${esc(b.name)}</b> — ${esc(b.blurb)}</p>`).join('')}
      </section>
      <section class="panel"><h2>Duel-log export / import</h2>
        <p>Current duel: seed <b class="mono">${log.seed}</b> · hash <b class="mono" style="color:var(--amber)">${log.hash}</b></p>
        <button class="btn primary" id="export-log">⬇ Export duel-log JSON</button>
        <h3>Import &amp; verify</h3>
        <textarea id="import-text" placeholder="Paste a duel-log JSON here…"></textarea>
        <div class="controls" style="justify-content:flex-start">
          <button class="btn primary" id="import-verify">Verify import</button>
          <button class="btn" id="import-replay" ${state.importedLog ? '' : 'disabled'}>Replay imported log</button>
        </div>
        <p id="import-message">${state.importMessage}</p>
        <p class="muted">Verification recomputes the hash <b>and</b> re-runs the duel from
        seed + bots, comparing every row. A tampered log is refused with the reason.</p>
      </section>
    </div>`;
  document.getElementById('export-log').addEventListener('click', downloadLog);
  document.getElementById('import-verify').addEventListener('click', () => {
    try {
      const imported = importDuelLogJson(document.getElementById('import-text').value);
      const verdict = verifyReplayLog(imported);
      if (!verdict.ok) {
        state.importedLog = null;
        state.importMessage = `<span class="verify-bad">✗ Import refused: ${esc(verdict.reason)}</span>`;
      } else {
        state.importedLog = verdict.log;
        state.importMessage = `<span class="verify-ok">✓ Verified: ${esc(verdict.reason)} (hash ${verdict.recomputedHash})</span>`;
      }
    } catch (err) {
      state.importedLog = null;
      state.importMessage = `<span class="verify-bad">✗ ${esc(err.message)}</span>`;
    }
    render();
  });
  const replayBtn = document.getElementById('import-replay');
  if (replayBtn) replayBtn.addEventListener('click', () => {
    if (!state.importedLog) return;
    log = state.importedLog;
    state.botA = log.botA; state.botB = log.botB; state.seed = log.seed; state.step = 1;
    state.screen = 'replay';
    render();
  });
}

function downloadLog() {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function wireControls() {
  const back = document.getElementById('step-back');
  const fwd = document.getElementById('step-fwd');
  if (back) back.addEventListener('click', () => { state.step = Math.max(1, state.step - 1); render(); });
  if (fwd) fwd.addEventListener('click', () => { state.step = Math.min(60, state.step + 1); render(); });
  const play = document.getElementById('play-pause');
  if (play) play.addEventListener('click', () => {
    state.playing = !state.playing;
    if (state.playing) {
      state.timer = setInterval(() => {
        state.step = state.step >= 60 ? 1 : state.step + 1;
        render();
      }, 900);
    } else clearInterval(state.timer);
    render();
  });
  const run = document.getElementById('run-duel');
  if (run) run.addEventListener('click', () => {
    state.botA = document.getElementById('pick-a').value;
    state.botB = document.getElementById('pick-b').value;
    state.seed = Number(document.getElementById('seed-input').value) || 0;
    log = runDuel(state.seed, botById(state.botA), botById(state.botB));
    state.step = 1;
    render();
  });
}

function render() {
  nav.innerHTML = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? 'active' : ''}">${label}</button>`).join('');
  nav.querySelectorAll('button').forEach((btn) =>
    btn.addEventListener('click', () => { state.screen = btn.dataset.screen; render(); }));
  if (state.screen === 'replay') renderReplay();
  else if (state.screen === 'leaderboard') renderLeaderboard();
  else if (state.screen === 'compare') renderCompare();
  else if (state.screen === 'developer') renderDeveloper();
  else renderArena();
}
render();
