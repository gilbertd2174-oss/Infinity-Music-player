// Starts a built app the way a double-click does and checks that sound files really play.
// node tools/smoke.mjs <path to the app> <path to ffmpeg> [extra app arguments]
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const [exe, ffmpeg, ...extra] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'infinity-')), lib = path.join(dir, 'My Music'), data = path.join(dir, 'data');
fs.mkdirSync(lib); fs.mkdirSync(data);
const make = (file, codec) => { const f = path.join(file); execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=440:d=30', ...codec, f]); return f; };
make(path.join(lib, 'in library.mp3'), ['-c:a', 'libmp3lame']); make(path.join(lib, 'in library.flac'), []);
const files = { 'one & two.mp3': ['-c:a', 'libmp3lame'], 'wave.wav': [], 'windows media.wma': ['-c:a', 'wmav2'], 'lossless.m4a': ['-c:a', 'alac'], 'mac.aiff': [] };
fs.writeFileSync(path.join(data, 'sources.json'), JSON.stringify({ folders: [lib], files: [] }));
const env = { ...process.env, VOG_USER_DATA: data }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (...a) => spawn(exe, [...extra, ...a], { env, stdio: 'ignore' });
const fail = (m) => { console.error('FAILED:', m); app?.kill(); process.exit(1); };
let app, id = 0; const wait = new Map();
const names = Object.keys(files), full = names.map((n) => make(path.join(dir, n), files[n]));
app = run('--remote-debugging-port=9555', full[0]);
let page; for (let i = 0; i < 60 && !page; i++) { await sleep(1000); page = await fetch('http://127.0.0.1:9555/json').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null); }
if (!page) fail('the window never opened');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
ws.onmessage = (m) => { const d = JSON.parse(m.data); wait.get(d.id)?.(d.result); };
const ask = (expression) => new Promise((r) => { wait.set(++id, (x) => r(x.result?.value)); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
const now = () => ask(`JSON.stringify([document.querySelector('.bar .now .t')?.innerText.split('\\n')[0], document.querySelector('.bar .seek span')?.innerText, document.querySelector('.bar .pp')?.getAttribute('aria-label')])`).then((x) => JSON.parse(x || '[]'));
for (const [i, n] of names.entries()) {
  if (i) { await sleep(3000); run(full[i]); }
  const title = n.replace(/\.[^.]+$/, ''); let s = [];
  for (let k = 0; k < 40; k++) { await sleep(500); s = await now(); if (s[0] === title && s[2] === 'Pause' && s[1] >= '0:02') break; }
  if (!(s[0] === title && s[2] === 'Pause' && s[1] >= '0:02')) fail(`${n} did not play: ${s}`);
  console.log('played', n);
}
await ask(`[...document.querySelectorAll('.nav')].find((b) => b.innerText === 'Songs').click()`); await sleep(800);
const songs = await ask(`document.querySelector('.title p')?.innerText`);
if (!songs?.startsWith('2 songs')) fail(`automatic folder scan found: ${songs}`);
console.log('folder scan found', songs); ws.close(); app.kill(); console.log('ALL GOOD'); process.exit(0);
