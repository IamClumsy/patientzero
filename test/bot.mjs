// A simple computer team, used to keep the difficulty levels honest.
import {ADJ, NODES} from '../src/map.js';
import * as E from '../src/engine.js';
export function play(opts, check) {
  const s = E.newGame(opts); let guard = 0;
  while (!s.over && guard++ < 400) {
    while (s.acts > 0 && !s.over) { const a = think(s); if (!a) break; E.act(s, a); check && check(s); }
    if (s.over) break;
    E.endTurn(s); check && check(s);
    if (s.crisisDue) { const t = E.crisisTargets(s); E.crisisEnd(s, t.filter((_, i) => i > t.length - 2 && (s.rs & 3) === 0)); check && check(s); }
  }
  return s;
}
function think(s) {
  const p = E.active(s), o = E.options(s), nd = E.need(s, p), mine = NODES[p.node].zone;
  if (o.erad.length) return {t: 'erad', k: o.erad[0]};
  const ready = [0, 1, 2, 3].find(k => !s.cured[k] && p.ev[k] >= nd);
  for (const x of o.share) for (const k of [0, 1, 2, 3]) if (!s.cured[k]) {
    if (x.take.includes(k) && p.ev[k] < nd && p.ev[k] + s.players[x.i].ev[k] >= nd) return {t: 'take', i: x.i, k};
  }
  const tot = E.total(s, p.node), useful = o.collect.filter(k => p.ev[k] < nd);
  if (useful.length) return {t: 'collect', k: useful.sort((a, b) => p.ev[b] - p.ev[a])[0]};
  if (tot >= 2 || (tot && s.cured[o.clean[0]])) return {t: 'clean', k: o.clean.sort((a, b) => s.inf[p.node][b] - s.inf[p.node][a])[0]};
  if (o.check.length) return {t: 'check', n: o.check[0]};
  let best = null, bs = 0;
  for (let n = 0; n < 40; n++) {
    const c = E.moveCost(s, s.turn, n); if (!c) continue;
    let v = 0; const t = E.total(s, n), z = NODES[n].zone;
    if (ready !== undefined && z === ready) v += 30;
    if (t === 3) v += 14; else if (t === 2) v += 7; else if (t) v += 2;
    if (t && !s.sampled[n]) v += s.inf[n].reduce((a, x, k) => a + (x && !s.cured[k] && p.ev[k] < nd ? 4 + 2 * p.ev[k] : 0), 0);
    if (s.alerts.some(a => a.n === n || ADJ[n].includes(a.n))) v += 3;
    v /= c + 1; if (v > bs) { bs = v; best = n; }
  }
  if (best !== null) return {t: 'move', n: best};
  return tot ? {t: 'clean', k: o.clean[0]} : null; void mine;
}
