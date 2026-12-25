// Plays the built game in Chrome at Board's size, with fingers and with simulated robots.
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
const SHOTS = process.env.SHOTS, srv = spawn(process.execPath, ['build.mjs', '--serve'], {stdio: ['ignore', 'pipe', 'inherit']});
await new Promise(r => srv.stdout.on('data', d => String(d).includes('Preview') && r()));
const br = await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']});
let fails = 0; const errs = [], ok = (n, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const disk = new Map(); let seq = 0;
const ctx = await br.newContext({viewport: {width: 1920, height: 1080}, hasTouch: true});
await ctx.exposeFunction('__svc', (m, a) => { const meta = s => ({id: s.id, description: s.d, updatedAt: 1, players: []});
  if (m === 'listSaves') return [...disk.values()].map(meta); if (m === 'createSave') { const s = {id: 'b' + ++seq, d: a[0], b: a[1]}; disk.set(s.id, s); return meta(s); }
  if (m === 'updateSave') { Object.assign(disk.get(a[0]), {d: a[1], b: a[2]}); return {}; } if (m === 'loadSave') return {data: disk.get(a[0]).b}; if (m === 'removePlayersFromSave') { disk.delete(a[0]); return {}; } throw new Error(m); });
const DEVICE = `(()=>{let id=0;const yes=()=>true,no=()=>{};const B={isReady:yes,areServicesReady:yes,getActiveProfile:()=>JSON.stringify({playerId:'m',sessionId:1,name:'P',type:'profile',avatarId:'1'}),setPauseContext:no,updatePauseContext:no,showProfileSwitcher:no,hideProfileSwitcher:no,quit:()=>{window.__quit=1}};
 for(const m of ['listSaves','createSave','updateSave','loadSave','removePlayersFromSave'])B[m]=(...a)=>{const n=++id;window.__svc(m,a).then(r=>window.__board.resolve(n,JSON.stringify(r)),e=>window.__board.reject(n,String(e)));return n;};
 window.BoardSDK=B;window.boardTouch={postMessage(){}};window.__on={};
 window.__put=(i,g,x,y)=>{const had=i in __on;if(x===null){const o=__on[i];delete __on[i];boardTouch.onmessage({data:JSON.stringify({c:[{id:i,x:o.x,y:o.y,o:0,p:3,g:o.g,touched:0}]})});return;}__on[i]={g,x,y};boardTouch.onmessage({data:JSON.stringify({c:Object.entries(__on).map(([k,o])=>({id:+k,x:o.x,y:o.y,o:0,p:k==i&&!had?1:2,g:o.g,touched:1}))})});};})()`;
const open = async (dev, q = '') => { const p = await ctx.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); if (dev) await p.addInitScript(DEVICE); await p.goto('http://localhost:8792/' + q); return p; };
const shot = (p, n) => SHOTS && p.screenshot({path: `${SHOTS}/${n}.png`}), btn = (p, w, v) => p.locator(`[data-do="${w}"]${v !== undefined ? `[data-v="${v}"]` : ''}`).last(), nodeXY = (p, n) => p.evaluate(n => [PZ.NODES[n].x, PZ.NODES[n].y], n);
const idle = p => p.waitForFunction(() => PZ.phase === 'turn' || PZ.phase === 'over' || document.querySelector('[data-do="crisisgo"]'), null, {timeout: 40000});
try {
  // fingers
  let p = await open(false); await shot(p, '1-title'); await btn(p, 'setup').tap(); await p.touchscreen.tap(536, 1005); await p.touchscreen.tap(1384, 75); await p.touchscreen.tap(1384, 1005); await p.waitForTimeout(150); await shot(p, '2-setup');
  ok('three seats taken', await p.locator('[data-do="leave"]').count() === 3); await btn(p, 'start').tap(); await p.waitForTimeout(300); await shot(p, '3-first-turn');
  const at = i => p.evaluate(i => PZ.s.players[i].node, i), acts = () => p.evaluate(() => PZ.s.acts);
  await p.touchscreen.tap(...await nodeXY(p, 6)); ok('tap moves', await at(0) === 6 && await acts() === 3);
  await btn(p, 'act', 'undo').tap(); ok('undo', await at(0) === 7 && await acts() === 4);
  const [ax, ay] = await nodeXY(p, 7), [bx, by] = await nodeXY(p, 6); await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move((ax + bx) / 2, by, {steps: 4}); await p.mouse.move(bx, by, {steps: 4}); await p.mouse.up(); ok('drag moves', await at(0) === 6);
  await p.evaluate(() => { PZ.s.inf[6] = [1, 0, 1, 0]; PZ.s.sampled[6] = false; PZ.command('cancel', ''); }); await btn(p, 'act', 'collect').tap(); await p.waitForTimeout(60); await shot(p, '4-choice'); await btn(p, 'pick', '1').tap(); ok('collect with a choice', await p.evaluate(() => PZ.s.players[0].ev[2]) === 1);
  await btn(p, 'act', 'iso').tap(); await p.waitForTimeout(60); await shot(p, '5-isolate'); await p.touchscreen.tap(...await nodeXY(p, 7)); ok('isolate', await p.evaluate(() => PZ.s.iso.includes(7)));
  await btn(p, 'act', 'end').tap(); await p.waitForTimeout(500); await shot(p, '6-attack'); await idle(p); await p.waitForTimeout(100); ok('next player is up', await p.evaluate(() => PZ.s.turn) === 1); await btn(p, 'act', 'end').tap(); await idle(p); await shot(p, '7-top-player'); ok('top player gets an upside-down table', await p.locator('[data-node="0"][transform]').count() === 1);
  const day = await p.evaluate(() => PZ.s.day); await p.reload(); await p.waitForSelector('[data-do="continue"]'); await btn(p, 'continue').tap(); ok('continue brings the game back', await p.evaluate(() => PZ.s.day) === day); await p.close();
  // robots, two of them identical
  p = await open(true); await btn(p, 'setup').tap(); await p.evaluate(() => __put(1, 14, 500, 1000)); await p.waitForTimeout(250); await p.evaluate(() => __put(2, 14, 1400, 1000)); await p.waitForTimeout(250); await shot(p, '8-robots');
  const hue = () => p.evaluate(() => PZ.hues.slice(0, 2).join()); const h0 = await hue(); await btn(p, 'hue', '0').tap(); ok('Color swaps so no two seats match', await hue() !== h0 && new Set((await hue()).split(',')).size === 2);
  ok('setting a robot down takes the seat', await p.locator('[data-do="leave"]').count() === 2); await btn(p, 'start').tap(); await p.waitForTimeout(400); await shot(p, '9-place');
  ok('nothing moves until the robots do', await p.evaluate(() => PZ.s.acts) === 4 && await p.evaluate(() => PZ.s.players[0].node) === 7);
  const put = (i, n) => p.evaluate(([i, n]) => __put(i, 14, PZ.NODES[n].x + 9, PZ.NODES[n].y - 7), [i, n]), a2 = () => p.evaluate(() => PZ.s.players.map(q => q.node).join()), A = () => p.evaluate(() => PZ.s.acts);
  await put(1, 7); await put(2, 37); await p.waitForTimeout(500); ok('robots placed on their start', await a2() === '7,37' && await A() === 4);
  await put(1, 6); await p.waitForTimeout(500); ok('sliding a robot moves', await a2() === '6,37' && await A() === 3);
  await put(2, 36); await p.waitForTimeout(500); ok('out of turn is refused', await a2() === '6,37'); await put(2, 37); await p.waitForTimeout(200);
  await btn(p, 'act', 'undo').tap(); await p.waitForTimeout(600); ok('undo is not redone by the robot still sitting there', await a2() === '7,37' && await A() === 4); await shot(p, '10-ghost');
  await put(1, 7); await p.waitForTimeout(300); await put(1, 6); await p.waitForTimeout(500); ok('and it can move again', await a2() === '6,37');
  await p.evaluate(() => __put(1, 14, null)); await p.waitForTimeout(500); ok('lifting it changes nothing', await a2() === '6,37'); await put(1, 6); await p.waitForTimeout(200);
  await p.touchscreen.tap(...(await nodeXY(p, 6))); ok('robot base is not a finger', await a2() === '6,37');
  // crisis
  await p.evaluate(() => { PZ.s.day = 5; PZ.s.forecast = [0, 10, 20, 30, 4, 14]; PZ.s.alerts = []; }); await btn(p, 'act', 'end').tap(); await p.waitForSelector('[data-do="crisisgo"]', {timeout: 20000}); await p.waitForTimeout(100); await shot(p, '11-crisis-intro'); await btn(p, 'crisisgo').tap(); await p.waitForTimeout(300);
  const T = await p.evaluate(() => PZ.cr.targets.map(t => [t.n, t.pair])); ok('crisis starts with a linked pair', T.filter(t => t[1]).length === 2);
  await put(1, T[0][0]); await p.waitForTimeout(5200); ok('one half of the pair is not enough', await p.evaluate(() => PZ.cr.targets[0].p) === 0); await put(2, T[1][0]); await p.waitForTimeout(1500); await shot(p, '12-crisis');
  const L0 = await p.evaluate(() => PZ.cr.left); await p.evaluate(() => __board.onAppVisibility(false)); await p.waitForTimeout(900); await p.evaluate(() => __board.onAppVisibility(true)); await p.waitForTimeout(80); ok('Board menu stops the clock', L0 - await p.evaluate(() => PZ.cr ? PZ.cr.left : 0) < 600);
  await p.waitForFunction(() => PZ.cr && PZ.cr.targets[1].done, null, {timeout: 12000}); ok('both together secures the pair', true);
  for (const [n] of T.slice(2)) { await put(1, n); await p.waitForFunction(n => !PZ.cr || PZ.cr.targets.find(t => t.n === n).done, n, {timeout: 12000}); } await idle(p); ok('crisis won, reward paid', await p.evaluate(() => PZ.s.stats.crises) === 1); ok('game is in Board saves', disk.size === 1);
  await p.waitForTimeout(600); ok('robots left where they ended do not act on their own', await A() === 4);
  await p.evaluate(() => __board.onPauseResult(JSON.stringify({action: 'EXIT_GAME_SAVED'}))); await p.waitForTimeout(400); ok('Save & Quit quits', await p.evaluate(() => window.__quit) === 1); await p.close();
  // whole games through the screen
  p = await open(false, '?fast'); let wins = 0;
  for (let g = 0; g < 6; g++) {
    if (await btn(p, 'setup').count()) await btn(p, 'setup').click(); await p.evaluate(g => { for (const q of [0, 1, 2, 3].slice(0, 2 + g % 3)) if (!document.querySelector(`[data-do="leave"][data-v="${q}"]`)) PZ.command('join', '', q); PZ.command('diff', g % 2 ? 'normal' : 'easy'); PZ.command('crisis', ''); PZ.command('start'); }, g);
    const r = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); let n = 0; while (PZ.phase !== 'over' && n++ < 3000) { if (PZ.phase !== 'turn') { await w(4); continue; } const o = PZ.options(), k = ['erad', 'collect', 'clean', 'check', 'share'].find(k => o[k].length); if (PZ.s.acts && k) { PZ.command('act', k); if (document.querySelector('[data-do="pick"]')) PZ.command('pick', '0'); if (PZ.s.acts && k === 'check' && document.querySelector('.pulse')) PZ.command('cancel'); if (k === 'share') PZ.command('act', 'end'); } else PZ.command('act', 'end'); await w(0); } return [PZ.phase, PZ.s.over && PZ.s.over.why]; }); if (r[0] !== 'over') ok('game ' + g + ' finishes', false, JSON.stringify(r)); await p.waitForSelector('[data-do="again"]'); if (g === 5) await shot(p, '13-over'); await btn(p, 'title').click(); }
  ok('six whole games reach an ending', true); void wins; await btn(p, 'help').click(); await p.waitForTimeout(80); await shot(p, '14-help'); ok('help fits the screen', await p.evaluate(() => { const r = document.querySelector('.box').getBoundingClientRect(); return r.top >= 0 && r.bottom <= 1080; }));
} catch (e) { ok('no exception', false, e.message.slice(0, 500)); }
ok('no script errors', !errs.length, [...new Set(errs)].slice(0, 5).join(' | ')); await br.close(); srv.kill(); process.exit(fails ? 1 : 0);
