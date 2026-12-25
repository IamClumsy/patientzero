import {ADJ, ATTACKS, LINKS, NODES, ZONES} from './map.js';
import * as E from './engine.js';
import * as dev from './device.js';
import * as snd from './sound.js';

const $ = q => document.querySelector(q), svg = $('#table'), ui = $('#ui');
const INK = '#f6f5ff', MUTE = '#aab0d6', BG = '#080812', RED = '#ff3355';
const wait = ms => new Promise(r => setTimeout(r, FAST ? 5 : ms)), clone = o => JSON.parse(JSON.stringify(o));
const FAST = /[?&]fast/.test(location.search);      // tests only
// seats run clockwise from the bottom left; seats 2 and 3 sit across the table, so theirs is drawn upside down
const PW = 720, PH = 122, SEATS = [[176, 944], [1024, 944], [1024, 14], [176, 14]], top = seat => seat > 1;
const ORDER = Object.keys(E.ROLES);

let phase = 'title', s = null, view = null, seats = [], glyphs = [null, null, null, null];      // glyphs are per seat
let join = [null, null, null, null], opt = {diff: 'normal', crisis: true};
let undo = [], mode = null, choice = null, ticker = '', cr = null, saved = null, epoch = 0;
let pieces = [], hold = [], dwell = [], drag = new Map(), frozen = false;

/* ---------- drawing ---------- */
const layer = id => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = id; svg.appendChild(g); return g; };
const Lz = layer('zones'), Ll = layer('links'), Ln = layer('nodes'), Lx = layer('fx'), Lt = layer('tokens'), Lc = layer('core'), Lp = layer('panels');
const shape = (k, x, y, r, c = ATTACKS[k].color) => { const f = `fill="${c}"`; return {
  square: `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" ${f}/>`, circle: `<circle cx="${x}" cy="${y}" r="${r * 1.1}" ${f}/>`,
  triangle: `<path d="M${x} ${y - r * 1.3}L${x + r * 1.25} ${y + r}H${x - r * 1.25}Z" ${f}/>`, diamond: `<path d="M${x} ${y - r * 1.4}L${x + r * 1.4} ${y}L${x} ${y + r * 1.4}L${x - r * 1.4} ${y}Z" ${f}/>`}[ATTACKS[k].shape]; };
const text = (x, y, t, size, color = INK, cls = 'b', anchor = 'middle', more = '') => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}" font-size="${size}" fill="${color}" ${more}>${t}</text>`;
const flip = () => !!s && phase !== 'crisis' && top(seats[s.turn]);
/* a color belongs to the robot, not the role: each seat picks the one that matches, and the game remembers it for that robot */
const HUES = ['#b14dff', '#ff8a1f', '#fff03a', '#ff4fc3'];
let hues = [null, null, null, null], known = {};
try { known = JSON.parse(localStorage.getItem('patientzero.robots')) || {}; } catch (e) { /* no storage: ask again next time */ }
const learn = seat => { if (glyphs[seat]) { known[glyphs[seat]] = hues[seat]; try { localStorage.setItem('patientzero.robots', JSON.stringify(known)); } catch (e) { /* fine */ } } };
function wear(seat, c) { const o = hues.findIndex((h, i) => h === c && i !== seat); if (o >= 0) hues[o] = hues[seat] || HUES.find(h => h !== c && !hues.includes(h)); hues[seat] = c; }
const lookOf = (role, seat) => ({...E.ROLES[role], color: hues[seat] || E.ROLES[role].color});
const color = i => lookOf(s.players[i].role, seats[i]).color;
/* neon without blur filters, which would be slow on the Board: a wide faint stroke under a thin bright one */
const glow = (el, c, w) => el(`stroke="${c}" stroke-width="${w * 4}" stroke-opacity=".12"`) + el(`stroke="${c}" stroke-width="${w * 2.2}" stroke-opacity=".28"`) + el(`stroke="${c}" stroke-width="${w}"`);

Lz.innerHTML = [[24, 156], [1096, 156], [24, 546], [1096, 546]].map(([x, y], z) => `<rect x="${x}" y="${y}" width="800" height="378" rx="26" fill="${ZONES[z].color}" opacity=".06"/><rect x="${x}" y="${y}" width="800" height="378" rx="26" fill="none" stroke="${ZONES[z].color}" stroke-width="2" stroke-opacity=".45"/>`).join('') + '<g id="znames"></g>';

function drawMap() {
  const f = flip(), iso = view.iso, off = E.hasRole(s, 'hunter') && phase === 'turn' ? s.forecast.slice(0, E.rate(s)) : [];
  $('#znames').innerHTML = [[585, 470], [1335, 470], [585, 628], [1335, 628]].map(([x, y], z) => text(x, y, ZONES[z].name, 25, ZONES[z].color, 'h', 'middle', `letter-spacing="5" ${f ? `transform="rotate(180 ${x} ${y - 9})"` : ''}`)
    + (view.cured[z] ? `<g ${f ? `transform="rotate(180 ${x} ${y - 9})"` : ''}>${text(x, y + (f ? 30 : 30), ATTACKS[z].name + ' eradicated', 19, ATTACKS[z].color)}</g>` : '')).join('');
  Ll.innerHTML = LINKS.map(([a, b]) => { const p = NODES[a], q = NODES[b], cut = iso.includes(a) || iso.includes(b); return `<path d="M${p.x} ${p.y}L${q.x} ${q.y}" stroke="${cut ? '#454b80' : '#4d5494'}" stroke-width="4" ${cut ? 'stroke-dasharray="3 13" stroke-linecap="round"' : ''}/>`; }).join('');
  Ln.innerHTML = NODES.map((n, i) => {
    const {x, y} = n, v = view.inf[i].flatMap((c, k) => Array(c).fill(k)), closed = iso.includes(i), al = view.alerts.find(a => a.n === i), held = s.players.some(p => p.node === i), pickable = mode && mode.nodes.includes(i);
    let g = `<circle cx="${x}" cy="${y}" r="66" fill="transparent"/>`;
    if (v.length === 3) g += `<circle cx="${x}" cy="${y}" r="${held ? 84 : 70}" fill="${RED}" opacity=".17"/>`;
    if (off.includes(i)) g += `<circle cx="${x}" cy="${y}" r="${held ? 84 : 61}" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="10 9"/>`;
    if (pickable) g += `<circle class="pulse" cx="${x}" cy="${y}" r="${held ? 78 : 58}" fill="${color(s.turn)}" fill-opacity=".25" stroke="${color(s.turn)}" stroke-width="6"/>`;
    g += closed ? `<path d="${[0, 1, 2, 3, 4, 5].map((k, j) => { const a = k * Math.PI / 3 + Math.PI / 6; return `${j ? 'L' : 'M'}${(x + 50 * Math.cos(a)).toFixed(1)} ${(y + 50 * Math.sin(a)).toFixed(1)}`; }).join('')}Z" fill="#12122a" stroke="${INK}" stroke-width="5"/>`
      : v.length ? glow(q => `<circle cx="${x}" cy="${y}" r="42" fill="${q.includes('opacity') ? 'none' : '#12122a'}" ${q}/>`, ATTACKS[v[0]].color, 5) : `<circle cx="${x}" cy="${y}" r="42" fill="#12122a" stroke="#6a72b8" stroke-width="4"/>`;
    if (closed && !held) g += `<path d="M${x - 13} ${y - 3}h26v20h-26zM${x - 8} ${y - 3}v-7a8 8 0 0 1 16 0v7" fill="none" stroke="${INK}" stroke-width="4"/>`;
    else if (!held && s.sampled[i] && v.length) g += text(x, y + 7, 'sampled', 17, MUTE);
    // infections ride outside the rim, clear of any piece standing here
    const R = held ? 72 : 50, dots = v.map(k => q => shape(k, q[0], q[1], 9.5));
    if (al) dots.push(q => `<circle class="pulse" cx="${q[0]}" cy="${q[1]}" r="16" fill="${INK}"/>${text(q[0], q[1] + 9, '?', 26, BG, 'h')}`);
    dots.forEach((d, j) => { const a = (-90 + (j - (dots.length - 1) / 2) * (held ? 30 : 42)) * Math.PI / 180, q = [x + R * Math.cos(a), y + R * Math.sin(a)]; g += `<circle cx="${q[0]}" cy="${q[1]}" r="17" fill="${BG}"/>` + d(q); });
    g += text(x, y + (held ? 88 : 68), n.name, 20, INK, 'b', 'middle', `stroke="${BG}" stroke-width="5" paint-order="stroke"`);
    return `<g data-node="${i}" ${f ? `transform="rotate(180 ${x} ${y})"` : ''}>${g}</g>`;
  }).join('');
}
const pieceOf = i => pieces.find(p => p.seat === seats[i]);
const nearNode = (x, y, r = 64) => { let b = -1, d = r; NODES.forEach((n, i) => { const e = Math.hypot(n.x - x, n.y - y); if (e < d) { d = e; b = i; } }); return b; };
function spot(i) {      // where the role is drawn: on its machine, under a dragging finger, or travelling in a crisis
  for (const d of drag.values()) if (d.i === i && d.moved) return [d.x, d.y];
  const run = cr && cr.runs[i];
  if (run) { const t = Math.min(run.path.length - 1e-6, (now() - run.t0) / STEP), k = Math.floor(t), a = NODES[k ? run.path[k - 1] : run.from], b = NODES[run.path[k]], u = t - k; return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u]; }
  const n = NODES[s.players[i].node]; return [n.x, n.y];
}
function drawTokens() {
  if (!s) { Lt.innerHTML = ''; return; }
  Lt.innerHTML = s.players.map((p, i) => {
    const r = lookOf(p.role, seats[i]), [x, y] = spot(i), pc = pieceOf(i), here = pc && Math.hypot(pc.x - x, pc.y - y) < 70, act = phase === 'turn' && i === s.turn, up = top(seats[i]);
    const halo = `<g ${act ? 'class="pulse"' : ''}>${glow(q => `<circle cx="${x}" cy="${y}" r="60" fill="none" ${q}/>`, r.color, act ? 8 : 4)}</g>`;
    if (here) return halo;
    if (pc) return `<circle class="pulse" cx="${x}" cy="${y}" r="60" fill="${r.color}" fill-opacity=".18" stroke="${r.color}" stroke-width="5" stroke-dasharray="14 10"/><path d="M${pc.x} ${pc.y}L${x} ${y}" stroke="${r.color}" stroke-width="5" stroke-dasharray="4 14" stroke-linecap="round"/>${letter(x, y, r, up)}`;
    return `<g data-tok="${i}">${halo}<circle cx="${x + 3}" cy="${y + 6}" r="45" opacity=".4"/><circle cx="${x}" cy="${y}" r="44" fill="${r.color}"/><circle cx="${x}" cy="${y}" r="35" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3"/>${letter(x, y, r, up, BG)}</g>`;
  }).join('');
}
const letter = (x, y, r, up, c = r.color) => text(x, y + 13, r.letter, 38, c, 'h', 'middle', up ? `transform="rotate(180 ${x} ${y})"` : '');
function drawCore() {
  const L = E.level(s), arc = 360 / L.maxBreach, P = (r, d) => { const a = (d - 90) * Math.PI / 180; return `${960 + r * Math.cos(a)} ${540 + r * Math.sin(a)}`; };
  let g = `<circle cx="960" cy="540" r="126" fill="${BG}" stroke="#3a3f75" stroke-width="3"/>`;
  if (phase === 'crisis' && cr) {
    const left = Math.max(0, cr.left), f = left / cr.len, c = left < 15000 ? RED : '#f6f5ff', n = Math.ceil(left / 1000);
    g += `<circle cx="960" cy="540" r="112" fill="none" stroke="#2a2d55" stroke-width="13"/><circle cx="960" cy="540" r="112" fill="none" stroke="${c}" stroke-width="13" stroke-dasharray="${(703.7 * f).toFixed(1)} 704" transform="rotate(-90 960 540)"/>`;
    for (const t of ['', 'transform="rotate(180 960 540)"']) g += text(960, 606, n, 66, c, 'h', 'middle', t);
    g += `<path d="M880 540H1040" stroke="#3a3f75" stroke-width="2"/>`;
  } else {
    for (let i = 0; i < L.maxBreach; i++) g += `<path d="M${P(112, i * arc + 3)}A112 112 0 0 1 ${P(112, (i + 1) * arc - 3)}" fill="none" stroke="${i < view.breaches ? RED : '#2a2d55'}" stroke-width="13"/>`;
    for (const t of ['', 'transform="rotate(180 960 540)"']) g += text(960, 593, `$${view.money.toFixed(1)}M`, 32, view.money < 1.5 ? RED : INK, 'h', 'middle', t) + text(960, 617, `DAY ${Math.min(s.day, L.days)} / ${L.days}`, 18, s.day > L.days - 5 ? RED : MUTE, 'b', 'middle', t);
    ATTACKS.forEach((a, k) => { const x = 894 + k * 44; g += view.cured[k] ? `<circle cx="${x}" cy="540" r="17" fill="${a.color}"/><path d="M${x - 8} 540l6 6l10 -12" stroke="${BG}" stroke-width="4" fill="none"/>` : `<circle cx="${x}" cy="540" r="17" fill="none" stroke="#454b80" stroke-width="3"/>` + shape(k, x, 540, 6.5); });
  }
  if (ticker) for (const t of ['', 'transform="rotate(180 960 540)"']) { const ls = wrap(ticker, 25); g += `<g ${t}><rect x="834" y="676" width="252" height="${ls.length * 25 + 16}" rx="10" fill="${BG}" opacity=".92"/>${ls.map((l, i) => text(960, 702 + i * 25, l, 21, INK)).join('')}</g>`; }
  Lc.innerHTML = g;
}
const wrap = (t, n) => t.split(' ').reduce((a, w) => { if ((a[a.length - 1] + ' ' + w).trim().length > n) a.push(w); else a[a.length - 1] = (a[a.length - 1] + ' ' + w).trim(); return a; }, ['']);

const BTN = [['clean', 'Clean'], ['collect', 'Collect'], ['iso', 'Isolate'], ['share', 'Share'], ['check', 'Check'], ['erad', 'Eradicate'], ['undo', 'Undo'], ['end', 'End turn']];
function drawPanels() {
  if (phase === 'title') { Lp.innerHTML = ''; return; }
  Lp.innerHTML = SEATS.map(([x, y], seat) => {
    const i = phase === 'setup' ? -1 : seats.indexOf(seat), role = phase === 'setup' ? join[seat] : i >= 0 ? s.players[i].role : null; let g = '';
    if (phase !== 'setup' && !role) return '';
    const r = role && lookOf(role, seat), on = phase === 'turn' && i === s.turn;
    g += `<rect x="${x}" y="${y}" width="${PW}" height="${PH}" rx="16" fill="#141428" stroke="${r ? r.color : '#454b80'}" stroke-width="${on ? 5 : 2}" stroke-opacity="${on || phase === 'setup' ? 1 : .35}" ${role ? '' : `stroke-dasharray="12 10" data-do="join" data-seat="${seat}"`}/>`;
    if (!role) g += text(x + PW / 2, y + 54, 'Tap to take this seat', 30, INK, 'h') + text(x + PW / 2, y + 88, 'or set your robot here', 22, MUTE);
    else g += `<circle cx="${x + 44}" cy="${y + 36}" r="23" fill="${r.color}"/>` + text(x + 44, y + 45, r.letter, 26, BG, 'h') + text(x + 78, y + 45, r.name, 26, INK, 'h', 'start');
    if (role && phase === 'setup') {
      g += text(x + 22, y + 82, r.text, 20, MUTE, 'b', 'start') + text(x + 22, y + 108, glyphs[seat] ? 'Robot linked. Use Color to match it.' : 'Set your robot on this panel, or play by finger', 19, glyphs[seat] ? r.color : MUTE, 'b', 'start');
      g += btn(x + PW - 356, y + 14, 88, 46, 'Color', 'hue', seat, true, r.color);
      g += btn(x + PW - 262, y + 14, 146, 46, 'Change role', 'role', seat) + btn(x + PW - 106, y + 14, 92, 46, 'Leave', 'leave', seat);
    } else if (role) {
      const p = s.players[i], chips = p.ev.flatMap((c, k) => Array(c).fill(k)), nd = E.need(s, p);
      chips.forEach((k, j) => { const cx = x + PW - 32 - (chips.length - 1 - j) * 42, full = p.ev[k] >= nd && !s.cured[k]; g += `<rect x="${cx - 18}" y="${y + 13}" width="36" height="46" rx="7" fill="${full ? '#3a3f7a' : '#22254a'}" ${full ? `stroke="${INK}" stroke-width="2"` : ''} opacity="${s.cured[k] ? .35 : 1}"/>` + shape(k, cx, y + 36, 10); });
      if (on) {
        for (let j = 0; j < E.ACTIONS; j++) g += `<circle cx="${x + 270 + j * 19}" cy="${y + 36}" r="7" fill="${j < s.acts ? r.color : 'none'}" stroke="${r.color}" stroke-width="2"/>`;
        if (choice) { const w = Math.min(230, (PW - 16) / (choice.length + 1)); choice.forEach((c, j) => { g += btn(x + 10 + j * w, y + 66, w - 6, 48, c.label, 'pick', j, true, r.color, c.k); }); g += btn(x + 10 + choice.length * w, y + 66, Math.min(w, 130) - 6, 48, 'Cancel', 'cancel'); }
        else if (mode) g += text(x + 22, y + 99, mode.text, 22, INK, 'b', 'start') + btn(x + PW - 130, y + 66, 116, 48, 'Cancel', 'cancel');
        else { const o = E.options(s), w = (PW - 16) / 8; BTN.forEach(([k, t], j) => { const ok = k === 'end' || (k === 'undo' ? undo.length > 0 : o[k].length > 0); g += btn(x + 10 + j * w, y + 66, w - 5, 48, t, 'act', k, ok, (k === 'end' && s.acts === 0) || k === 'erad' ? r.color : null); }); }
      } else g += text(x + 22, y + 97, r.text, 20, MUTE, 'b', 'start') + text(x + PW - 14, y + 97, chips.length ? `${nd} of a kind to eradicate` : 'No evidence yet', 19, MUTE, 'b', 'end');
    }
    return `<g ${top(seat) ? `transform="rotate(180 ${x + PW / 2} ${y + PH / 2})"` : ''}>${g}</g>`;
  }).join('');
}
const btn = (x, y, w, h, t, what, v = '', ok = true, fill = null, k = null) => `<g ${ok ? `data-do="${what}" data-v="${v}"` : 'opacity=".3"'}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${ok && fill ? fill : '#2b2f5e'}"/>${text(x + w / 2 - (k === null ? 0 : 13), y + h / 2 + 7, t, 19, ok && fill ? BG : INK)}${k === null ? '' : `<circle cx="${x + w - 24}" cy="${y + h / 2}" r="16" fill="${BG}"/>` + shape(k, x + w - 24, y + h / 2, 8)}</g>`;
function draw() {
  const ghost = phase === 'title' || phase === 'setup'; for (const l of [Lz, Ll, Ln]) l.setAttribute('opacity', ghost ? .28 : 1);
  if (ghost) { const keep = [s, view]; if (!s) { s = E.newGame({roles: [], seed: 5}); s.inf.forEach(a => a.fill(0)); s.forecast = []; view = clone(s); } drawMap(); [s, view] = keep; Lc.innerHTML = ''; Lt.innerHTML = ''; Lx.innerHTML = ''; }
  else { drawMap(); drawTokens(); drawCore(); }
  drawPanels();
}

/* ---------- menus ---------- */
function sheet(html, {clear = false, both = false, turn = false} = {}) {
  const box = (t = '') => `<div class="box" ${t}>${html}</div>`;
  ui.innerHTML = html ? `<div class="sheet ${clear ? 'clear' : ''} ${turn ? 'turn' : ''}" ${both ? 'style="flex-direction:column;gap:26px"' : ''}>${both ? box('style="transform:rotate(180deg)"') : ''}${box()}</div>` : '';
}
const b = (what, t, cls = '', v = '') => `<button class="${cls}" data-do="${what}" data-v="${v}">${t}</button>`;
async function title() {
  epoch++; phase = 'title'; s = view = cr = null; mode = choice = null; undo = []; drag.clear(); draw(); dev.switcher(true);
  const show = () => sheet(`<h1>Patient Zero Day</h1><p>Four attacks are loose in the company network.<br>You are the response team. Win together or lose together.</p><div class="row">${saved ? b('continue', 'Continue', 'go') : ''}${b('setup', 'New game', saved ? '' : 'go')}${b('help', 'How to play')}</div>`);
  show(); const e = epoch; saved = await dev.fetchSave(); if (saved && (!saved.s || saved.s.v !== 1 || saved.s.over)) saved = null; if (e === epoch && phase === 'title' && !$('.help')) show();
}
function help() {
  const it = (h, t) => `<div><b>${h}</b><p>${t}</p></div>`;
  sheet(`<h2>How to play</h2><div class="help">${it('Goal', 'Eradicate all four attacks. You lose after too many breaches, if the money runs out, or if the days do.')}${it('Your turn: 4 actions', 'Slide your robot along a link to move (or tap a machine). Then use the buttons on your panel.')}${it('Collect, then clean', 'An infected machine gives one piece of evidence. Clean it first and the evidence is gone.')}${it('Eradicate', 'With enough evidence of one kind, go to that attack’s home zone and press Eradicate.')}${it('Breaches', 'A machine holds three infections. One more and it breaches, infecting everything linked to it.')}${it('Isolate', 'Cuts a machine off: nothing gets in, attack or teammate. Each one costs $0.1M a day until you reconnect it.')}${it('Share', 'Give or take evidence with a teammate one link away.')}${it('Alerts ( ? )', 'Might be real, might be nothing. Check it within a link, or risk two infections in two days.')}${it('Crisis', '60 seconds, everyone moves at once. Stand on each flashing machine until it is secure. The linked pair must be held together.')}${it('Attackers adapt', 'They return to machines they have hit and to zones you neglect.')}</div><div class="row">${b(s ? 'close' : 'title', 'Got it', 'go')}</div>`);
}
function setup() {
  phase = 'setup'; s = view = null; draw(); dev.switcher(false);
  const n = join.filter(Boolean).length, sw = (v, t, on, what) => b(what, t, on ? 'on' : '', v);
  sheet(`<h2>Who is on the team?</h2><p>Take a seat at the table edge. Two to four players. Playing solo? Take two seats and run both.</p>
    <div class="row"><span>Difficulty</span>${Object.entries(E.LEVELS).map(([k, l]) => sw(k, l.name, opt.diff === k, 'diff')).join('')}</div>
    <div class="row"><span>Crisis rounds (60-second scrambles)</span>${sw('1', 'On', opt.crisis, 'crisis')}${sw('', 'Off', !opt.crisis, 'crisis')}</div>
    <div class="row">${b('title', 'Back')}<button class="go" data-do="start" ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Need two seats' : 'Start'}</button></div>`, {clear: true});
}
function takeSeat(seat) { join[seat] = ORDER.find(r => !join.includes(r)); wear(seat, known[glyphs[seat]] || HUES.find(h => !hues.includes(h))); snd.play('collect'); setup(); }
function begin(state, seatList) {
  epoch++; s = state; view = clone(s); seats = seatList; phase = 'turn'; undo = []; mode = choice = null; cr = null; hold = []; dwell = []; ticker = ''; sheet(''); dev.switcher(false); hint(); settle(); draw();
}
const keep = () => { saved = {s: clone(s), seats: [...seats], glyphs: [...glyphs], hues: [...hues]}; return dev.store(saved, `day ${s.day}, ${E.level(s).name}`); };
function hint() { if (phase === 'turn') ticker = s.acts ? `${s.acts} action${s.acts > 1 ? 's' : ''} left` : 'No actions left. End the turn.'; }

/* ---------- playing a turn ---------- */
function perform(a) {
  const before = JSON.stringify(s); let ev;
  try { ev = E.act(s, a); } catch (e) { console.error(e); snd.play('no'); return false; }
  if (a.t === 'check') undo = []; else undo.push(before);
  mode = choice = null; view = clone(s);
  snd.play({move: 'move', clean: 'clean', collect: 'collect', iso: 'iso', give: 'collect', take: 'collect', check: 'tap', erad: 'cured'}[a.t]);
  hint();
  for (const e of ev) { if (e.t === 'checked') ticker = e.real ? `Real attack stopped at ${NODES[e.n].name}` : 'False alarm. Nothing there.'; if (e.t === 'cured') { ticker = `${ATTACKS[e.k].name} eradicated!`; ring(e.n, ATTACKS[e.k].color); } }
  settle(); draw();
  if (s.over) gameOver();
  return true;
}
function press(k) {
  const o = E.options(s), p = E.active(s), n = p.node;
  const choose = (t, ks) => { if (ks.length === 1) perform({t, k: ks[0]}); else { choice = ks.map(k2 => ({label: t === 'clean' ? 'Clean' : t === 'erad' ? 'Eradicate' : 'Collect', k: k2, a: {t, k: k2}})); draw(); } };
  if (k === 'clean' || k === 'collect' || k === 'erad') choose(k, o[k]);
  else if (k === 'iso') { mode = {t: 'iso', nodes: o.iso, text: s.iso.some(i => o.iso.includes(i)) ? 'Tap a machine to isolate or reconnect' : 'Tap a machine to isolate it'}; draw(); }
  else if (k === 'check') { if (o.check.length === 1) perform({t: 'check', n: o.check[0]}); else { mode = {t: 'check', nodes: o.check, text: 'Tap the alert to check'}; draw(); } }
  else if (k === 'share') {
    const list = x => [...x.give.map(q => ({label: `Give ${E.ROLES[s.players[x.i].role].letter}`, k: q, a: {t: 'give', i: x.i, k: q}})), ...x.take.map(q => ({label: `Take ${E.ROLES[s.players[x.i].role].letter}`, k: q, a: {t: 'take', i: x.i, k: q}}))];
    const all = o.share.flatMap(list); choice = all.length <= 6 || o.share.length === 1 ? all : o.share.map(x => ({label: E.ROLES[s.players[x.i].role].name, k: null, next: list(x)})); draw();
  } else if (k === 'undo') { s = JSON.parse(undo.pop()); view = clone(s); mode = choice = null; snd.play('tap'); hint(); settle(); draw(); }
  else if (k === 'end') endTurn(); void n;
}
function tryMove(i, n) {
  const c = E.moveCost(s, i, n);
  if (c) return perform({t: 'move', i, n});
  snd.play('no');
  ticker = i !== s.turn && E.active(s).role !== 'commander' ? `It is ${E.ROLES[E.active(s).role].name}'s turn` : E.occupied(s, n) ? 'One robot per machine' : s.iso.includes(n) ? `${NODES[n].name} is isolated` : 'Too far for the actions left';
  drawTokens(); drawCore(); return false;
}
function ring(n, c) { const {x, y} = NODES[n], g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.innerHTML = `<circle class="fxring" cx="${x}" cy="${y}" r="70" fill="none" stroke="${c}" stroke-width="9"/>`; Lx.appendChild(g); setTimeout(() => g.remove(), 850); }
function packets(n, c) { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), a = NODES[n]; g.innerHTML = ADJ[n].filter(m => !s.iso.includes(m)).map(m => `<path class="packet" d="M${a.x} ${a.y}L${NODES[m].x} ${NODES[m].y}" stroke="${c}" stroke-width="9"/>`).join(''); Lx.appendChild(g); setTimeout(() => g.remove(), 900); }
async function playback(evs) {
  const e0 = epoch, kind = k => ATTACKS[k].name, at = n => NODES[n].name;
  for (const e of evs) {
    while (frozen) await wait(100);
    if (epoch !== e0) return false;
    view.breaches = e.breaches; view.money = e.money; view.alerts = e.alerts; for (const n in e.inf) view.inf[n] = e.inf[n];
    const c = e.k !== undefined ? ATTACKS[e.k].color : INK; let ms = 520, sound = null;
    if (e.t === 'hit') { ticker = e.via === null ? `${kind(e.k)} hits ${at(e.n)}` : `${kind(e.k)} spreads to ${at(e.n)}`; sound = 'hit'; ms = e.via === null ? 750 : 420; ring(e.n, c); }
    else if (e.t === 'breach') { ticker = `BREACH at ${at(e.n)}!`; sound = 'breach'; ms = 1300; ring(e.n, RED); packets(e.n, c); }
    else if (e.t === 'blocked') { ticker = e.why === 'iso' ? `Isolation protects ${at(e.n)}` : `${kind(e.k)} is gone: attack fails`; sound = 'blocked'; ring(e.n, INK); }
    else if (e.t === 'cost') { ticker = `Isolation costs $${e.amount.toFixed(1)}M`; }
    else if (e.t === 'alert') { ticker = `Alert at ${at(e.n)}. Real or not?`; sound = 'alert'; ms = 1000; ring(e.n, INK); }
    else if (e.t === 'alertReal') { ticker = `The alert at ${at(e.n)} was real!`; sound = 'alert'; ms = 900; }
    else if (e.t === 'alertFalse') ticker = `${at(e.n)}: false alarm`;
    else if (e.t === 'escalate') { ticker = `The attackers speed up: ${e.rate} hits a day`; sound = 'crisis'; ms = 1500; }
    else if (e.t === 'crisisWon') { ticker = 'Crisis contained! +$0.5M'; sound = 'win'; ms = 1500; }
    else ms = 0;
    if (sound) snd.play(sound);
    draw(); if (ms) await wait(ms);
  }
  return epoch === e0;
}
async function endTurn() {
  if (phase !== 'turn') return;
  const evs = E.endTurn(s); undo = []; mode = choice = null; view = {...view, iso: [...s.iso]};
  phase = 'busy'; keep();
  if (await playback(evs)) after();
}
function after() {
  view = clone(s);
  if (s.over) return gameOver();
  if (s.crisisDue) return crisisIntro();
  phase = 'turn'; hint(); settle(); draw(); snd.play('tap');
}
function gameOver() {
  phase = 'over'; draw(); snd.play(s.over.win ? 'win' : 'lose'); saved = null; dev.clearSave();
  const e = epoch, L = E.level(s); setTimeout(() => { if (e === epoch) sheet(`<h2 style="color:${s.over.win ? '#39ff4a' : RED}">${s.over.win ? 'Network secured' : 'The company is down'}</h2><p>${s.over.why}</p><p>${L.name} · day ${Math.min(s.day, L.days)} · ${s.breaches} breaches · ${s.cured.filter(Boolean).length} of 4 eradicated · ${s.stats.cleaned} infections cleaned</p><div class="row">${b('again', 'Play again', 'go')}${b('title', 'Main menu')}</div>`, {both: seats.some(top)}); }, FAST ? 0 : 1200);
}

/* ---------- crisis: real time, everyone moves ---------- */
const STEP = 380, HOLD = 3000, CRISIS = 60000;
let clockStop = 0, stopAt = 0; const now = () => (stopAt || performance.now()) - clockStop;
function crisisIntro() {
  phase = 'busy'; draw(); snd.play('crisis');
  sheet(`<h2 style="color:#f6f5ff">Crisis round</h2><p>60 seconds. Everyone moves at once.<br>Stand on each flashing machine until its ring fills.<br>The two joined by a bright line must be held <b>at the same time</b>.</p><div class="row">${b('crisisgo', 'Ready', 'go')}</div>`, {both: seats.some(top)});
}
function crisisGo() {
  sheet(''); const t = E.crisisTargets(s); phase = 'crisis';
  cr = {targets: t.map((n, i) => ({n, p: 0, done: false, pair: i < 2 && t.length > 1})), runs: s.players.map(() => null), len: CRISIS, left: CRISIS, t0: now(), last: now(), sec: 60};
  ticker = 'Secure every flashing machine'; settle(); draw(); requestAnimationFrame(crisisTick);
}
const standing = n => s.players.some((p, i) => p.node === n && !cr.runs[i] && ![...drag.values()].some(d => d.i === i && d.moved));
function crisisRun(i, n) {
  if (cr.runs[i] || E.occupied(s, n) || cr.runs.some(r => r && r.path[r.path.length - 1] === n)) return false;
  const path = E.route(s, s.players[i].node, n); if (!path || !path.length) { snd.play('no'); return false; }
  cr.runs[i] = {from: s.players[i].node, path, t0: now()}; snd.play('move'); return true;
}
function crisisTick() {
  if (phase !== 'crisis') return;
  requestAnimationFrame(crisisTick); if (frozen) return;
  const t = now(), dt = Math.min(100, t - cr.last); cr.last = t; cr.left = cr.len - (t - cr.t0);
  cr.runs.forEach((r, i) => { if (r && t - r.t0 >= r.path.length * STEP) { s.players[i].node = r.path[r.path.length - 1]; cr.runs[i] = null; settle(i); drawMap(); } });
  const pair = cr.targets.filter(x => x.pair), pairOk = pair.every(x => standing(x.n));
  for (const x of cr.targets) if (!x.done && (x.pair ? pairOk : standing(x.n))) { x.p += dt / HOLD; if (x.p >= 1) { x.done = true; snd.play('secure'); ring(x.n, '#39ff4a'); } }
  const sec = Math.ceil(cr.left / 1000); if (sec !== cr.sec) { cr.sec = sec; if (sec <= 10) snd.play('tick'); drawCore(); }
  drawTokens(); drawTargets(pair);
  if (cr.left <= 0 || cr.targets.every(x => x.done)) crisisDone();
}
function drawTargets(pair) {
  let g = pair.length === 2 && !pair[0].done ? `<path d="M${NODES[pair[0].n].x} ${NODES[pair[0].n].y}L${NODES[pair[1].n].x} ${NODES[pair[1].n].y}" stroke="#f6f5ff" stroke-width="5" stroke-dasharray="18 10" opacity=".8"/>` : '';
  for (const x of cr.targets) { const {x: X, y: Y} = NODES[x.n]; g += `<circle cx="${X}" cy="${Y}" r="78" fill="none" stroke="${x.done ? '#39ff4a' : '#f6f5ff'}" stroke-opacity="${x.done ? 1 : .3 + .3 * Math.abs(Math.sin(now() / 260))}" stroke-width="13"/>`; if (!x.done && x.p > 0) g += `<circle cx="${X}" cy="${Y}" r="78" fill="none" stroke="#39ff4a" stroke-width="13" stroke-dasharray="${(490 * x.p).toFixed(0)} 491" transform="rotate(-90 ${X} ${Y})"/>`; }
  let h = Lx.querySelector('#tgt'); if (!h) { h = document.createElementNS('http://www.w3.org/2000/svg', 'g'); h.id = 'tgt'; Lx.appendChild(h); } h.innerHTML = g;
}
async function crisisDone() {
  const failed = cr.targets.filter(x => !x.done).map(x => x.n); cr = null; phase = 'busy'; drag.clear(); const h = Lx.querySelector('#tgt'); if (h) h.remove();
  const evs = E.crisisEnd(s, failed); if (failed.length) ticker = `${failed.length} machine${failed.length > 1 ? 's' : ''} lost`; keep();
  if (await playback(evs)) after();
}

/* ---------- robots on the table ---------- */
/* After the game itself relocates a role (undo, tap, new turn) a robot may be standing on the old machine: ignore it there until it is picked up or slid away. */
function settle(only) { if (!s) return; s.players.forEach((p, i) => { if (only !== undefined && only !== i) return; const pc = pieceOf(i), n = pc ? nearNode(pc.x, pc.y) : -1; hold[i] = n >= 0 && n !== p.node ? n : null; dwell[i] = null; }); }
dev.onPieces(list => {
  // same-looking robots share an ID: give each one to the nearest seat that uses it
  const pairs = [], used = new Set(); pieces = list.map(p => ({...p, seat: null}));
  if (s && phase !== 'setup' && phase !== 'title') {
    for (const p of pieces) seats.forEach((seat, i) => { if (glyphs[seat] === p.glyph) { const n = NODES[s.players[i].node], [x, y] = SEATS[seat]; pairs.push([Math.min(Math.hypot(p.x - n.x, p.y - n.y), Math.hypot(p.x - x - PW / 2, p.y - y - PH / 2) + 60), p, seat]); } });
    for (const [, p, seat] of pairs.sort((a, c) => a[0] - c[0])) if (p.seat === null && !used.has(seat)) { p.seat = seat; used.add(seat); }
  }
});
let look = '';
setInterval(() => {
  if (frozen) return; const t = performance.now();
  if (phase === 'setup') { for (const p of pieces) { const seat = SEATS.findIndex(([x, y]) => p.x > x - 20 && p.x < x + PW + 20 && p.y > y - 30 && p.y < y + PH + 30); if (seat >= 0 && (glyphs[seat] !== p.glyph || !join[seat])) { const was = join[seat]; glyphs[seat] = p.glyph; if (was) { if (known[p.glyph]) wear(seat, known[p.glyph]); snd.play('collect'); setup(); } else takeSeat(seat); } } return; }
  if (!s || !['turn', 'crisis', 'busy'].includes(phase)) return;
  if (phase !== 'busy') s.players.forEach((p, i) => {
    const pc = pieceOf(i), n = pc ? nearNode(pc.x, pc.y) : -1;
    if (n < 0 || n === p.node) { hold[i] = null; dwell[i] = null; return; }
    if (n === hold[i] || (cr && cr.runs[i])) return;
    if (!dwell[i] || dwell[i].n !== n) { dwell[i] = {n, t}; return; }
    if (t - dwell[i].t < 240) return;      // resting there, not just passing by
    dwell[i] = null; if (!(cr ? crisisRun(i, n) : phase === 'turn' && tryMove(i, n))) hold[i] = n;
  });
  const l = pieces.map(p => `${p.seat}:${p.x / 20 | 0},${p.y / 20 | 0}`).join(); if (l !== look) { look = l; if (!cr) drawTokens(); }
}, 60);

/* ---------- fingers ---------- */
const xy = e => { const m = svg.getScreenCTM(); return [(e.clientX - m.e) / m.a, (e.clientY - m.f) / m.d]; };
const downs = new Map(), underPiece = (x, y) => pieces.some(p => Math.hypot(p.x - x, p.y - y) < 62);      // a robot's base is not a finger
addEventListener('pointerdown', e => {
  snd.wake(); const [x, y] = xy(e); if (underPiece(x, y)) return;
  const tok = e.target.closest('[data-tok]'); downs.set(e.pointerId, {x, y, el: e.target.closest('[data-do],[data-node],[data-tok]')});
  if (tok && (phase === 'turn' || phase === 'crisis')) drag.set(e.pointerId, {i: +tok.dataset.tok, x, y, x0: x, y0: y, moved: false});
});
addEventListener('pointermove', e => { const d = drag.get(e.pointerId); if (!d) return; [d.x, d.y] = xy(e); if (!d.moved && Math.hypot(d.x - d.x0, d.y - d.y0) > 22 && !(cr && cr.runs[d.i])) d.moved = true; if (d.moved && !cr) drawTokens(); });
addEventListener('pointercancel', e => { downs.delete(e.pointerId); if (drag.delete(e.pointerId) && s && !cr) drawTokens(); });
addEventListener('pointerup', e => {
  const a = downs.get(e.pointerId), d = drag.get(e.pointerId); downs.delete(e.pointerId); drag.delete(e.pointerId); if (!a) return;
  const [x, y] = xy(e);
  if (d && d.moved) { const n = nearNode(x, y, 90); if (n >= 0 && n !== s.players[d.i].node) { if (cr) crisisRun(d.i, n); else if (phase === 'turn') tryMove(d.i, n); } if (s && !cr) drawTokens(); return; }
  if (Math.hypot(x - a.x, y - a.y) > 40 || !a.el) return;
  if (a.el.dataset.do) { if (!a.el.disabled) command(a.el.dataset.do, a.el.dataset.v ?? '', a.el.dataset.seat); return; }
  tapNode(a.el.dataset.node !== undefined ? +a.el.dataset.node : s.players[+a.el.dataset.tok].node);
});
function tapNode(n) {
  if (phase === 'crisis') { const c = s.players.map((p, i) => ({i, r: cr.runs[i] || pieceOf(i) ? null : E.route(s, p.node, n)})).filter(o => o.r && o.r.length).sort((p, q) => p.r.length - q.r.length); if (c.length) crisisRun(c[0].i, n); return; }
  if (phase !== 'turn') return;
  if (mode) { if (mode.nodes.includes(n)) perform({t: mode.t, n}); else { mode = null; draw(); } return; }
  if (n !== E.active(s).node) tryMove(s.turn, n);
}
function command(what, v, seat) {
  const C = {
    title, setup, help, close: () => sheet(''), join: () => takeSeat(+seat),
    hue: () => { wear(+v, HUES[(HUES.indexOf(hues[v]) + 1) % 4]); learn(+v); setup(); },
    leave: () => { join[v] = null; glyphs[v] = null; hues[v] = null; setup(); },
    role: () => { const free = ORDER.filter(r => r === join[v] || !join.includes(r)), i = free.indexOf(join[v]); if (free.length > 1) join[v] = free[(i + 1) % free.length]; else { const o = join.findIndex((r, j) => r && j !== +v); [join[v], join[o]] = [join[o], join[v]]; } setup(); },
    diff: () => { opt.diff = v; setup(); }, crisis: () => { opt.crisis = !!v; setup(); },
    start: () => { const list = [0, 1, 2, 3].filter(i => join[i]); list.forEach(learn); begin(E.newGame({roles: list.map(i => join[i]), ...opt, seed: (Math.random() * 2 ** 31) | 0}), list); keep(); },
    again: () => command('start'),
    continue: () => { const g = saved; if (!g) return; glyphs = [...g.glyphs]; hues = [...(g.hues || [null, null, null, null])]; join = [null, null, null, null]; g.seats.forEach((q, i) => { join[q] = g.s.players[i].role; }); opt = {diff: g.s.diff, crisis: g.s.crisis}; begin(clone(g.s), [...g.seats]); if (s.crisisDue) crisisIntro(); },
    crisisgo: crisisGo, act: () => { if (phase === 'turn') press(v); }, cancel: () => { mode = choice = null; draw(); },
    pick: () => { const c = choice && choice[+v]; if (!c) return; if (c.next) { choice = c.next; draw(); } else perform(c.a); },
  };
  if (!['act', 'pick'].includes(what)) snd.play('tap');
  C[what]();
}

/* ---------- start ---------- */
const fit = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); ui.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`; };
addEventListener('resize', fit); fit(); document.addEventListener('contextmenu', e => e.preventDefault());
const freeze = on => { if (on === frozen) return; frozen = on; if (on) { stopAt = performance.now(); snd.sleep(); drag.clear(); downs.clear(); } else { clockStop += performance.now() - stopAt; stopAt = 0; snd.wake(); } };
dev.menu({volume: snd.volume(), onVolume: snd.setVolume, onPause: () => freeze(true), onResume: () => freeze(false), onQuit: () => { if (s && !s.over && phase === 'turn') keep(); }, onMenu: () => { freeze(false); if (s && !s.over && phase === 'turn') keep(); title(); }});
title();
window.PZ = {get s() { return s; }, get phase() { return phase; }, get cr() { return cr; }, get pieces() { return pieces; }, get hold() { return hold; }, get hues() { return hues; }, options: () => E.options(s), command, NODES};
