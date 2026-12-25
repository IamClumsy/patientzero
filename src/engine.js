// The rules. No screen code here: every function works on a plain, saveable state object.
import {ADJ, ATTACKS, NODES, STARTS} from './map.js';

export const ROLES = {
  hunter: {name: 'Threat Hunter', letter: 'H', color: '#b14dff', text: 'Everyone sees where the next attacks will land'},
  forensics: {name: 'Forensics', letter: 'F', color: '#ff4fc3', text: 'Needs one less evidence to eradicate'},
  admin: {name: 'Network Admin', letter: 'N', color: '#fff03a', text: 'Isolates and reconnects for free'},
  commander: {name: 'Commander', letter: 'C', color: '#ff8a1f', text: 'Can move teammates with own actions'},
};
export const LEVELS = {
  easy: {name: 'Drill', need: 4, start: 5, money: 8, rate: [2, 2, 3, 3], step: 7, days: 34, maxBreach: 9},
  normal: {name: 'Incident', need: 4, start: 7, money: 6, rate: [2, 3, 3, 4], step: 6, days: 28, maxBreach: 8},
  hard: {name: 'Zero Day', need: 5, start: 8, money: 5, rate: [3, 3, 4, 4], step: 6, days: 26, maxBreach: 7},
};
export const ACTIONS = 4, HAND = 8, COST = {iso: 0.1, breach: 0.5}, CRISIS_EVERY = 6;
const cents = x => Math.round(x * 100) / 100;

function rnd(s) { let t = s.rs = (s.rs + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
export const total = (s, n) => s.inf[n].reduce((a, b) => a + b, 0);
export const level = s => LEVELS[s.diff];
export const rate = s => { const L = level(s); return L.rate[Math.min(L.rate.length - 1, Math.floor((s.day - 1) / L.step))]; };
export const need = (s, p) => level(s).need - (p.role === 'forensics' ? 1 : 0);
export const hand = p => p.ev.reduce((a, b) => a + b, 0);
export const hasRole = (s, r) => s.players.some(p => p.role === r);
export const active = s => s.players[s.turn];

export function newGame({roles, diff = 'normal', crisis = true, seed = Date.now()}) {
  const s = {v: 1, rs: seed | 0, diff, crisis, day: 1, turn: 0, acts: ACTIONS, money: LEVELS[diff].money, breaches: 0,
    inf: NODES.map(() => [0, 0, 0, 0]), sampled: NODES.map(() => false), heat: NODES.map(() => 0), iso: [], alerts: [], forecast: [],
    players: roles.map((role, i) => ({role, node: STARTS[i], ev: [0, 0, 0, 0]})), cured: [false, false, false, false], over: null, crisisDue: false, stats: {cleaned: 0, crises: 0}};
  const spots = NODES.map((_, n) => n).filter(n => !STARTS.includes(n));
  for (let i = 0; i < level(s).start; i++) { const n = spots.splice(Math.floor(rnd(s) * spots.length), 1)[0]; s.inf[n][NODES[n].zone] = i < 2 ? 2 : 1; s.heat[n] = 1; }
  plan(s);
  return s;
}

/* the attacker plans ahead: machines it has hit before, and zones you let fester, are likelier targets */
function plan(s) {
  const zone = [0, 0, 0, 0]; NODES.forEach((nd, n) => { zone[nd.zone] += total(s, n); });
  while (s.forecast.length < 6) {
    const w = NODES.map((nd, n) => s.forecast.includes(n) ? 0 : (1 + s.heat[n] * 0.7 + zone[nd.zone] * 0.12) * (s.cured[nd.zone] ? 0.6 : 1));
    let r = rnd(s) * w.reduce((a, b) => a + b, 0), n = 0;
    while (n < w.length - 1 && (r -= w[n]) > 0) n++;
    if (w[n]) s.forecast.push(n);
  }
}
const snap = (s, ns = []) => ({breaches: s.breaches, money: s.money, alerts: s.alerts.map(a => ({...a})), inf: Object.fromEntries(ns.map(n => [n, [...s.inf[n]]]))});

/* one infection lands on machine n; a full machine breaches into everything linked to it */
function infect(s, n, k, ev, seen = new Set(), via = null) {
  if (s.cured[k]) { if (via === null) ev.push({t: 'blocked', n, k, why: 'cured', ...snap(s)}); return; }
  if (s.iso.includes(n)) { ev.push({t: 'blocked', n, k, why: 'iso', via, ...snap(s)}); return; }
  if (total(s, n) < 3) {
    s.inf[n][k]++; s.sampled[n] = false; s.heat[n] += 1;
    ev.push({t: 'hit', n, k, via, ...snap(s, [n])}); return;
  }
  if (seen.has(n) || s.breaches >= level(s).maxBreach) return;
  seen.add(n); s.breaches++; s.money = cents(s.money - COST.breach);
  ev.push({t: 'breach', n, k, ...snap(s, [n])});
  for (const m of ADJ[n]) if (!seen.has(m)) infect(s, m, k, ev, seen, n);
}
function judge(s, ev) {
  if (s.over) return;
  if (s.cured.every(Boolean)) s.over = {win: true, why: 'All four attacks are eradicated.'};
  else if (s.breaches >= level(s).maxBreach) s.over = {win: false, why: 'Too many breaches. The network is lost.'};
  else if (s.money <= 0) s.over = {win: false, why: 'The company ran out of money.'};
  else if (s.day > level(s).days) s.over = {win: false, why: 'Time is up. The attackers got what they came for.'};
  if (s.over) ev.push({t: 'over', ...snap(s)});
}

/* shortest route that avoids isolated machines (you may walk past a teammate, but not stop on one) */
export function route(s, from, to) {
  if (from === to) return [];
  const prev = new Map([[from, null]]), q = [from];
  while (q.length) {
    const n = q.shift();
    for (const m of ADJ[n]) if (!prev.has(m) && !s.iso.includes(m)) {
      prev.set(m, n);
      if (m === to) { const path = [m]; let c = n; while (c !== from) { path.unshift(c); c = prev.get(c); } return path; }
      q.push(m);
    }
  }
  return null;
}
export const occupied = (s, n) => s.players.some(p => p.node === n);
/* can player i be moved to n right now, and what does it cost? */
export function moveCost(s, i, n) {
  if (s.over || (i !== s.turn && active(s).role !== 'commander') || occupied(s, n)) return null;
  const r = route(s, s.players[i].node, n);
  return r && r.length && r.length <= s.acts ? r.length : null;
}

/* what the active player can do where they stand */
export function options(s) {
  const p = active(s), n = p.node, near = [n, ...ADJ[n]], a = s.acts > 0 && !s.over, free = p.role === 'admin' && !s.over;
  const kinds = [0, 1, 2, 3].filter(k => s.inf[n][k] > 0);
  return {
    clean: a ? kinds : [],
    collect: a && !s.sampled[n] && hand(p) < HAND ? kinds.filter(k => !s.cured[k]) : [],
    iso: a || free ? near : [],
    share: a ? s.players.map((q, i) => ({i, q})).filter(({q}) => q !== p && ADJ[n].includes(q.node))
      .map(({i, q}) => ({i, give: hand(q) < HAND ? [0, 1, 2, 3].filter(k => p.ev[k]) : [], take: hand(p) < HAND ? [0, 1, 2, 3].filter(k => q.ev[k]) : []})).filter(o => o.give.length || o.take.length) : [],
    check: a ? s.alerts.map(x => x.n).filter(m => near.includes(m)) : [],
    erad: a ? [0, 1, 2, 3].filter(k => !s.cured[k] && NODES[n].zone === k && p.ev[k] >= need(s, p)) : [],
  };
}
const must = (ok, why) => { if (!ok) throw new Error('illegal: ' + why); };
export function act(s, a) {
  const p = active(s), o = options(s), ev = [];
  if (a.t === 'move') { const c = moveCost(s, a.i ?? s.turn, a.n); must(c, 'move'); s.players[a.i ?? s.turn].node = a.n; s.acts -= c; }
  else if (a.t === 'clean') { must(o.clean.includes(a.k), 'clean'); const c = s.cured[a.k] ? s.inf[p.node][a.k] : 1; s.inf[p.node][a.k] -= c; s.stats.cleaned += c; s.acts--; }
  else if (a.t === 'collect') { must(o.collect.includes(a.k), 'collect'); p.ev[a.k]++; s.sampled[p.node] = true; s.acts--; }
  else if (a.t === 'iso') { must(o.iso.includes(a.n), 'iso'); const i = s.iso.indexOf(a.n); if (i < 0) s.iso.push(a.n); else s.iso.splice(i, 1); if (p.role !== 'admin') s.acts--; }
  else if (a.t === 'give' || a.t === 'take') { const x = o.share.find(y => y.i === a.i); must(x && x[a.t].includes(a.k), a.t); const q = s.players[a.i], d = a.t === 'give' ? 1 : -1; p.ev[a.k] -= d; q.ev[a.k] += d; s.acts--; }
  else if (a.t === 'check') { must(o.check.includes(a.n), 'check'); const x = s.alerts.find(y => y.n === a.n); s.alerts = s.alerts.filter(y => y !== x); s.acts--; ev.push({t: 'checked', n: a.n, real: x.real, ...snap(s)}); }
  else if (a.t === 'erad') { must(o.erad.includes(a.k), 'erad'); p.ev[a.k] -= need(s, p); s.cured[a.k] = true; s.acts--; ev.push({t: 'cured', k: a.k, n: p.node, ...snap(s)}); judge(s, ev); }
  else must(false, a.t);
  return ev;
}

/* the attackers' half of the day. Returns what happened, in order, for the screen to play back. */
export function endTurn(s) {
  const ev = [], r = rate(s);
  if (s.iso.length) { s.money = cents(s.money - s.iso.length * COST.iso); ev.push({t: 'cost', amount: cents(s.iso.length * COST.iso), ...snap(s)}); }
  for (const a of s.alerts.filter(x => x.due <= s.day)) {
    s.alerts = s.alerts.filter(x => x !== a);
    ev.push({t: a.real ? 'alertReal' : 'alertFalse', n: a.n, ...snap(s)});
    if (a.real) for (let i = 0; i < 2; i++) infect(s, a.n, NODES[a.n].zone, ev);
  }
  for (const n of s.forecast.splice(0, r)) infect(s, n, NODES[n].zone, ev);
  if (s.day > 1 && s.alerts.length < 2 && rnd(s) < 0.45) {
    const n = pick(s, NODES.map((_, i) => i).filter(i => !s.iso.includes(i) && !s.cured[NODES[i].zone] && total(s, i) < 2 && !s.alerts.some(a => a.n === i)));
    if (n !== undefined) { s.alerts.push({n, real: rnd(s) < 0.6, due: s.day + 2}); ev.push({t: 'alert', n, ...snap(s)}); }
  }
  s.day++; s.turn = (s.turn + 1) % s.players.length; s.acts = ACTIONS;
  plan(s); judge(s, ev);
  if (!s.over) {
    if (rate(s) > r) ev.push({t: 'escalate', rate: rate(s), ...snap(s)});
    if (s.crisis && s.day % CRISIS_EVERY === 0) { s.crisisDue = true; ev.push({t: 'crisis', ...snap(s)}); }
  }
  return ev;
}

/* crisis: machines to secure against the clock. The first two are a linked pair: both must be held at once. */
export function crisisTargets(s) {
  const bad = new Set([...s.players.map(p => p.node), ...s.iso]), want = 2 + s.players.length + (s.day > 12 ? 1 : 0), out = [];
  const pool = NODES.map((_, n) => n).filter(n => !bad.has(n) && s.players.some(p => route(s, p.node, n)));
  while (out.length < want && pool.length) out.push(pool.splice(Math.floor(rnd(s) * pool.length), 1)[0]);
  return out;
}
export function crisisEnd(s, failed) {
  const ev = []; s.crisisDue = false;
  if (!failed.length) { s.stats.crises++; s.money = cents(s.money + 0.5); ev.push({t: 'crisisWon', ...snap(s)}); }
  for (const n of failed) infect(s, n, s.cured[NODES[n].zone] ? Math.max(0, s.cured.indexOf(false)) : NODES[n].zone, ev);
  judge(s, ev);
  return ev;
}
export const attackName = k => ATTACKS[k].name;
