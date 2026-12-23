import { app, BrowserWindow, dialog, ipcMain, net, protocol, session, shell } from 'electron';
import { promises as fs, createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { parseFile } from 'music-metadata';
import { convert, clearConverted } from './convert.js';
import { NATIVE, CONVERT } from './formats.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, '..', 'dist');
const AUDIO = new Set([...NATIVE, ...CONVERT].map((x) => '.' + x));
const MUST_CONVERT = new Set(CONVERT.map((x) => '.' + x));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.mpga': 'audio/mpeg', '.m4r': 'audio/mp4', '.m4a': 'audio/mp4', '.m4b': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.weba': 'audio/webm' };

protocol.registerSchemesAsPrivileged([{ scheme: 'vog', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
if (process.env.VOG_USER_DATA) app.setPath('userData', process.env.VOG_USER_DATA);
if (!app.requestSingleInstanceLock()) app.quit();

/* ---- where the music lives: folders and single files the user has added ---- */
const sourcesFile = () => path.join(app.getPath('userData'), 'sources.json');
let sources = { folders: [], files: [] };
async function loadSources() { try { sources = { folders: [], files: [], ...JSON.parse(await fs.readFile(sourcesFile(), 'utf8')) }; } catch { /* first run */ } }
async function saveSources() {
  const tmp = sourcesFile() + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(sources));
  await fs.rename(tmp, sourcesFile());
}
const isAudio = (p) => AUDIO.has(path.extname(p).toLowerCase());
const inside = (root, p) => { const r = path.relative(root, p); return r !== '' && !r.startsWith('..' + path.sep) && r !== '..' && !path.isAbsolute(r); };
const opened = new Set(); // files opened from outside the library, for this session only
const allowed = (p) => isAudio(p) && (opened.has(p) || sources.files.includes(p) || sources.folders.some((f) => inside(f, p)));

async function addPaths(paths) {
  for (const p of paths) {
    const st = await fs.stat(p).catch(() => null);
    if (!st) continue;
    if (st.isDirectory()) { if (!sources.folders.includes(p)) sources.folders.push(p); }
    else if (isAudio(p) && !sources.files.includes(p) && !sources.folders.some((f) => inside(f, p))) sources.files.push(p);
  }
  await saveSources();
}
async function walk(dir, out) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => null);
  if (!entries) return false;
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out); // symlinks are not followed, so no loops
    else if (e.isFile() && isAudio(p)) out.add(p);
  }
  return true;
}

function handle(name, fn) {
  ipcMain.handle(name, (event, ...args) => {
    if (!event.senderFrame?.url.startsWith('vog://app/')) throw new Error('Blocked');
    return fn(...args);
  });
}
handle('pick-files', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: [...AUDIO].map((x) => x.slice(1)) }] });
  if (r.canceled) return false;
  await addPaths(r.filePaths); return true;
});
handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'multiSelections'] });
  if (r.canceled) return false;
  await addPaths(r.filePaths); return true;
});
handle('add-paths', addPaths);
handle('folders', () => Promise.all(sources.folders.map(async (f) => ({ path: f, found: !!(await fs.stat(f).catch(() => null)) }))));
handle('remove-folder', async (f) => { sources.folders = sources.folders.filter((x) => x !== f); await saveSources(); });
handle('scan', async () => {
  const found = new Set(sources.files);
  for (const f of sources.folders) await walk(f, found);
  const out = [];
  for (const p of found) { const st = await fs.stat(p).catch(() => null); if (st) out.push({ id: p, path: p, name: path.basename(p), size: st.size, mtime: st.mtimeMs }); }
  return out;
});
handle('read-tags', async (p) => {
  if (!allowed(p)) throw new Error('Not in the library');
  const m = await parseFile(p, { duration: true });
  const pic = m.common.picture?.[0];
  return { common: { title: m.common.title, artist: m.common.artist, album: m.common.album, albumartist: m.common.albumartist, year: m.common.year, genre: m.common.genre, track: m.common.track, disk: m.common.disk }, duration: m.format.duration, picture: pic ? { data: pic.data, format: pic.format } : null };
});
/* ---- "Open with" and double-clicked files ---- */
let pending = [];
async function openArgs(args, cwd) {
  for (const a of args) {
    if (!a || a.startsWith('-')) continue;
    let p; try { p = a.startsWith('file://') ? fileURLToPath(a) : path.resolve(cwd, a); } catch { continue; }
    const st = isAudio(p) && await fs.stat(p).catch(() => null);
    if (st && st.isFile()) { opened.add(p); pending.push(p); }
  }
  if (pending.length) BrowserWindow.getAllWindows()[0]?.webContents.send('opened');
}
handle('take-opened', () => pending.splice(0));
handle('show', (p) => { if (allowed(p)) shell.showItemInFolder(p); });

/* ---- vog:// serves the interface, local audio, and radio/podcast streams ---- */
const cors = { 'Access-Control-Allow-Origin': 'vog://app' };
async function serveApp(url) {
  const file = path.join(dist, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!inside(dist, file)) return new Response('', { status: 403 });
  try { return new Response(await fs.readFile(file), { headers: { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' } }); }
  catch { return new Response('', { status: 404 }); }
}
async function serveMedia(url, request) {
  let p = url.searchParams.get('p') || '';
  if (!allowed(p)) return new Response('', { status: 403, headers: cors });
  let st = await fs.stat(p).catch(() => null);
  if (!st) return new Response('', { status: 404, headers: cors });
  if (MUST_CONVERT.has(path.extname(p).toLowerCase()) || url.searchParams.has('convert')) {
    try { p = await convert(p, st); st = await fs.stat(p); } catch (e) { console.error('Convert failed:', e.message); return new Response('', { status: 415, headers: cors }); }
  }
  const base = { ...cors, 'Content-Type': MIME[path.extname(p).toLowerCase()], 'Accept-Ranges': 'bytes' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  let start = 0, end = st.size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end); } else start = Math.max(0, st.size - +m[2]);
    if (start > end) return new Response('', { status: 416, headers: { ...cors, 'Content-Range': `bytes */${st.size}` } });
    status = 206; base['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  }
  base['Content-Length'] = String(Math.max(0, end - start + 1));
  if (!st.size) return new Response('', { status: 200, headers: base });
  const stream = createReadStream(p, { start, end });
  stream.on('error', () => {});
  return new Response(Readable.toWeb(stream), { status, headers: base });
}
async function serveRemote(url, request) {
  const target = url.searchParams.get('u') || '';
  if (!/^https?:\/\//i.test(target)) return new Response('', { status: 400, headers: cors });
  const headers = { 'User-Agent': `InfinityPlayer/${app.getVersion()}`, 'Accept-Encoding': 'identity' };
  if (request.headers.get('range')) headers.Range = request.headers.get('range');
  try {
    const r = await net.fetch(target, { headers, signal: request.signal, credentials: 'omit' });
    const out = { ...cors };
    for (const h of ['content-type', 'content-range', 'accept-ranges']) if (r.headers.get(h)) out[h] = r.headers.get(h);
    if (r.headers.get('content-length') && !r.headers.get('content-encoding')) out['content-length'] = r.headers.get('content-length');
    return new Response(r.body, { status: r.status, headers: out });
  } catch { return new Response('', { status: 502, headers: cors }); }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600, backgroundColor: '#16181d', autoHideMenuBar: true, title: 'Infinity Player',
    icon: path.join(dist, 'icon.png'),
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('vog://app/')) e.preventDefault(); });
  win.loadURL('vog://app/index.html');
}
app.on('second-instance', (_e, argv, cwd) => { openArgs(argv.slice(1), cwd); const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.whenReady().then(async () => {
  await loadSources();
  clearConverted();
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  protocol.handle('vog', (request) => {
    const url = new URL(request.url);
    if (url.host === 'app') return serveApp(url);
    if (url.host === 'media') return serveMedia(url, request);
    if (url.host === 'stream') return serveRemote(url, request);
    return new Response('', { status: 404 });
  });
  await openArgs(process.argv.slice(app.isPackaged ? 1 : 2), process.cwd());
  createWindow();
});
app.on('window-all-closed', () => app.quit());
