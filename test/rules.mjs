import assert from 'node:assert/strict';
import {ADJ, LINKS, NODES} from '../src/map.js';
import * as E from '../src/engine.js';
import {play} from './bot.mjs';
const t = (n, f) => { f(); console.log('ok   ' + n); };
const quiet = o => { const s = E.newGame({roles: ['hunter', 'forensics'], seed: 1, ...o}); s.inf.forEach(a => a.fill(0)); s.alerts = []; return s; };
t('every machine is reachable, links go both ways', () => { const seen = new Set([0]), q = [0]; while (q.length) for (const m of ADJ[q.pop()]) if (!seen.has(m)) { seen.add(m); q.push(m); } assert.equal(seen.size, 40); LINKS.forEach(([a, b]) => assert(ADJ[a].includes(b) && ADJ[b].includes(a))); });
t('moving costs one action a link, and never onto a teammate', () => { const s = quiet(); assert.equal(E.moveCost(s, 0, 6), 1); assert.equal(E.moveCost(s, 0, 5), 2); s.players[1].node = 6; assert.equal(E.moveCost(s, 0, 6), null); E.act(s, {t: 'move', n: 5}); assert.equal(s.acts, 2); });
t('isolation blocks infection and movement, costs money', () => { const s = quiet(); s.iso = [6]; s.forecast = [6, 0, 1, 2, 3, 4]; assert.equal(E.moveCost(s, 0, 6), null); const m = s.money, ev = E.endTurn(s); assert.equal(E.total(s, 6), 0); assert(ev.some(e => e.t === 'blocked')); assert.equal(s.money, +(m - .1).toFixed(2)); });
t('a full machine breaches into its neighbours, isolation stops it', () => { const s = quiet(); s.inf[3] = [3, 0, 0, 0]; s.iso = [13]; s.forecast = [3, 20, 21, 22, 24, 25]; E.endTurn(s); assert.equal(s.breaches, 1); assert.equal(s.inf[2][0], 1); assert.equal(s.inf[7][0], 1); assert.equal(E.total(s, 13), 0); });
t('one sample per machine until it is hit again', () => { const s = quiet(); s.inf[7] = [2, 0, 0, 0]; E.act(s, {t: 'collect', k: 0}); assert.deepEqual(E.options(s).collect, []); assert.throws(() => E.act(s, {t: 'collect', k: 0})); });
t('eradicate needs the right zone, forensics needs one less', () => { const s = quiet(); s.players[0].ev = [4, 0, 4, 0]; assert.deepEqual(E.options(s).erad, [0]); E.act(s, {t: 'erad', k: 0}); assert(s.cured[0]); assert.equal(E.need(s, s.players[1]), 3); });
t('admin isolates for free', () => { const s = quiet({roles: ['admin', 'hunter']}); s.acts = 0; E.act(s, {t: 'iso', n: 7}); assert.deepEqual(s.iso, [7]); });
t('commander moves teammates, others cannot', () => { const s = quiet({roles: ['commander', 'hunter']}); assert.equal(E.moveCost(s, 1, 36), 1); s.turn = 1; assert.equal(E.moveCost(s, 0, 6), null); });
t('winning ends the game', () => { const s = quiet(); s.cured = [false, true, true, true]; s.players[0].ev = [4, 0, 0, 0]; E.act(s, {t: 'erad', k: 0}); assert(s.over.win); });
t('4,000 full games: always finish, never an impossible state', () => {
  const ok = s => { for (let n = 0; n < 40; n++) { assert(E.total(s, n) <= 3); assert(s.breaches <= E.level(s).maxBreach); assert(s.inf[n].every(x => x >= 0)); } assert(s.acts >= 0 && s.acts <= 4); assert.equal(new Set(s.players.map(p => p.node)).size, s.players.length); s.players.forEach(p => assert(E.hand(p) <= E.HAND && p.ev.every(x => x >= 0))); assert.equal(new Set(s.forecast).size, s.forecast.length); };
  const R = ['hunter', 'forensics', 'admin', 'commander'];
  for (let i = 0; i < 4000; i++) { const s = play({roles: R.slice(0, 2 + i % 3), diff: ['easy', 'normal', 'hard'][i % 3], seed: i}, i % 10 ? null : ok); assert(s.over, 'seed ' + i); ok(s); } });
