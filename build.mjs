// node build.mjs            -> dist/game (npm run preview also serves it on http://localhost:8792)
// node build.mjs --pack     -> patient-zero.webapp.zip (needs model.tflite here, from https://dev.board.fun)
import fs from 'node:fs';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as esbuild from 'esbuild';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const OUT = 'dist/game';
fs.rmSync(OUT, {recursive: true, force: true}); fs.mkdirSync(OUT, {recursive: true});
let css = '';
for (const [name, pkg, w] of [['Chakra Petch', 'chakra-petch', 700], ['IBM Plex Sans Condensed', 'ibm-plex-sans-condensed', 500], ['IBM Plex Sans Condensed', 'ibm-plex-sans-condensed', 600]]) {
  const f = `${pkg}-latin-${w}-normal.woff2`; fs.copyFileSync(`node_modules/@fontsource/${pkg}/files/${f}`, `${OUT}/${f}`);
  css += `@font-face{font-family:'${name}';font-weight:${w};src:url(${f}) format('woff2')}\n`;
}
fs.writeFileSync(`${OUT}/style.css`, css + fs.readFileSync('src/style.css', 'utf8'));
fs.copyFileSync('src/index.html', `${OUT}/index.html`);
await esbuild.build({entryPoints: ['src/main.js'], bundle: true, format: 'iife', target: 'es2020', outfile: `${OUT}/main.js`, logLevel: 'warning'});
if (process.argv.includes('--pack')) {
  if (!fs.existsSync('model.tflite')) { console.error('Put the Board Arcade Piece Set Model here as model.tflite first (https://dev.board.fun).'); process.exit(1); }
  fs.copyFileSync('model.tflite', `${OUT}/model.tflite`);
  execFileSync(process.execPath, ['node_modules/@board.fun/web-pack/pack.mjs', OUT, '--package-id', 'com.iamclumsy.patientzero', '--name', 'Patient Zero Day', '-o', 'patient-zero.webapp.zip'], {stdio: 'inherit'});
}
if (process.argv.includes('--serve')) {
  const T = {html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2'}, files = new Set(fs.readdirSync(OUT));
  http.createServer((q, r) => { const f = q.url.split('?')[0].slice(1) || 'index.html'; if (!files.has(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': T[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store'}); r.end(fs.readFileSync(`${OUT}/${f}`)); }).listen(8792, '127.0.0.1', () => console.log('Preview: http://localhost:8792'));
}
