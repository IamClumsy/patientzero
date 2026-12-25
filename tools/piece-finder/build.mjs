// npm run pieces  ->  piece-finder.webapp.zip   (needs model.tflite in the repo folder)
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as esbuild from 'esbuild';
process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
const SRC = 'tools/piece-finder', OUT = 'dist/piece-finder';
if (!fs.existsSync('model.tflite')) { console.error('Put a Piece Set Model from https://dev.board.fun here as model.tflite first.'); process.exit(1); }
fs.rmSync(OUT, {recursive: true, force: true}); fs.mkdirSync(OUT, {recursive: true});
fs.copyFileSync(`${SRC}/index.html`, `${OUT}/index.html`); fs.copyFileSync('model.tflite', `${OUT}/model.tflite`);
await esbuild.build({entryPoints: [`${SRC}/main.js`], bundle: true, format: 'iife', target: 'es2020', outfile: `${OUT}/main.js`, logLevel: 'warning'});
execFileSync(process.execPath, ['node_modules/@board.fun/web-pack/pack.mjs', OUT, '--package-id', 'com.iamclumsy.piecefinder', '--app-id', '7c1f0b52-3f0e-4c0b-9a53-2d6b1c8e4f10', '--name', 'Piece Finder', '-o', 'piece-finder.webapp.zip'], {stdio: 'inherit'});
