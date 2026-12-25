import {play} from './bot.mjs';
const T = [['hunter', 'forensics'], ['hunter', 'forensics', 'admin'], ['hunter', 'forensics', 'admin', 'commander'], ['admin', 'commander']];
for (const diff of ['easy', 'normal', 'hard']) for (const roles of T) {
  let w = 0, days = 0; const why = {}, N = 600;
  for (let i = 0; i < N; i++) { const s = play({roles, diff, seed: i * 7919 + 13}); if (s.over?.win) w++; else { const k = (s.over?.why || 'stuck').slice(0, 14); why[k] = (why[k] || 0) + 1; } days += s.day; }
  console.log(diff.padEnd(7), String(roles.length), roles.map(r => r[0]).join('').padEnd(5), (w / N * 100).toFixed(0).padStart(3) + '%', 'days', (days / N).toFixed(1), JSON.stringify(why));
}
