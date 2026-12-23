// The one file that knows which device the app is on.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { S, emit, save, putTrack, saveArt, albumKey, dbGet, dbPut, dbDel, deleteTracks } from './store.js';

const AUDIO_RE = /\.(mp3|m4a|m4b|aac|flac|wav|ogg|oga|opus|weba)$/i;
export const kind = window.vog ? 'desktop' : Capacitor.isNativePlatform() ? 'ios' : 'web';
const Q = encodeURIComponent;

/* ---- finding files ---- */
const pickInBrowser = () => new Promise((res) => {
  const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'audio/*,.mp3,.m4a,.aac,.flac,.wav,.ogg,.opus';
  i.onchange = () => res([...i.files]); i.oncancel = () => res([]); i.click();
});
const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const DIR = 'Music';
async function storeFile(file) {
  const id = `${file.name}|${file.size}`;
  if (S.tracks.has(id)) return null;
  if (kind === 'ios') {
    const path = `${DIR}/${file.name.replace(/[/\\:]/g, '_')}`, step = 3 * 1024 * 1024; // multiple of 3 keeps the base64 pieces joinable
    for (let o = 0; o === 0 || o < file.size; o += step) {
      const opt = { path, directory: Directory.Documents, data: await b64(file.slice(o, o + step)), recursive: true };
      await (o ? Filesystem.appendFile(opt) : Filesystem.writeFile(opt));
    }
    return { id, path, name: file.name, size: file.size, file };
  }
  await dbPut('files', id, file);
  return { id, name: file.name, size: file.size, file };
}
async function iosFiles() {
  const out = [];
  const list = async (dir) => {
    const r = await Filesystem.readdir({ path: dir, directory: Directory.Documents }).catch(() => ({ files: [] }));
    for (const f of r.files) { const p = dir ? `${dir}/${f.name}` : f.name; if (f.type === 'directory') await list(p); else if (AUDIO_RE.test(f.name)) out.push({ id: `${f.name}|${f.size}`, path: p, name: f.name, size: f.size }); }
  };
  await list(''); return out;
}
async function readTags(d) {
  if (kind === 'desktop') return window.vog.readTags(d.path);
  const { parseBlob } = await import('music-metadata');
  const blob = d.file || await (await fetch(await fileSrc(d.path))).blob();
  const m = await parseBlob(blob, { duration: true });
  return { common: m.common, duration: m.format.duration, picture: m.common.picture?.[0] };
}

/* ---- adding to the library ---- */
let busy = false;
async function importAll(list) {
  const todo = list.filter((d) => { const t = S.tracks.get(d.id); return !S.ignored.includes(d.id) && (!t || t.missing || (d.mtime && t.mtime !== d.mtime)); });
  let done = 0, bad = 0, next = 0, fresh = 0;
  const one = async () => {
    while (next < todo.length) {
      const d = todo[next++];
      let m = { common: {} };
      try { m = await readTags(d); } catch { bad++; }
      const c = m.common, bare = d.name.replace(/\.[^.]+$/, ''), old = S.tracks.get(d.id);
      const t = { id: d.id, path: d.path, size: d.size, mtime: d.mtime, title: c.title || bare, artist: c.artist || 'Unknown artist', album: c.album || 'Unknown album', albumArtist: c.albumartist || '',
        year: c.year || null, genre: c.genre?.[0] || '', no: c.track?.no || 0, disc: c.disk?.no || 1, dur: m.duration || 0, added: old?.added || Date.now(), plays: old?.plays || 0, art: null };
      if (!old) fresh++;
      const key = m.picture ? (c.album ? albumKey(t) : t.id) : null;
      if (key && await saveArt(key, m.picture)) t.art = key;
      await putTrack(t); done++;
      if (done % 10 === 0 || done === todo.length) emit('import', { done, total: todo.length });
      if (done % 100 === 0) emit('library');
    }
  };
  await Promise.all([one(), one(), one(), one()]);
  return { added: fresh, bad };
}
async function run(getList, full) {
  if (busy) { emit('toast', 'Still adding the last batch. Try again when it finishes.'); return; }
  busy = true; emit('scan');
  try {
    const list = await getList(); if (!list) return;
    const r = await importAll(list);
    if (full) {
      const here = new Set(list.map((d) => d.id)); r.gone = 0;
      for (const t of [...S.tracks.values()]) if (!here.has(t.id) && !t.missing) { r.gone++; await putTrack({ ...t, missing: true }); }
      S.settings.lastScan = { at: Date.now(), added: r.added, gone: r.gone }; save('settings');
    }
    emit('library');
    if (r.added) emit('toast', `${r.added} ${r.added === 1 ? 'song' : 'songs'} added.${r.bad ? ` ${r.bad} had no readable tags, so they use the file name.` : ''}`);
    return r;
  } catch (e) { emit('toast', `Couldn't add that music: ${e.message}`); }
  finally { busy = false; emit('import', null); emit('scan'); }
}
export const scanning = () => busy;
export const inFolder = (t, f) => t.id.startsWith(f) && (/[/\\]$/.test(f) || /[/\\]/.test(t.id[f.length] || ''));
export const hasFolders = kind === 'desktop';
export const rescan = () => kind === 'desktop' ? run(() => window.vog.scan(), true) : kind === 'ios' ? run(iosFiles, true) : Promise.resolve();
async function storeAll(files) {
  const out = []; let n = 0;
  for (const f of files) { if (!AUDIO_RE.test(f.name) && !f.type.startsWith('audio/')) continue; emit('import', { done: n++, total: files.length }); const d = await storeFile(f); if (d) out.push(d); }
  return out;
}
const allow = (ids) => { S.ignored = S.ignored.filter((x) => !ids.has(x)); save('ignored'); };
export async function addMusic() {
  if (kind === 'desktop') { if (await window.vog.pickFiles()) { S.ignored = []; save('ignored'); await rescan(); } return; }
  const files = await pickInBrowser(); if (!files.length) return;
  allow(new Set(files.map((f) => `${f.name}|${f.size}`))); await run(() => storeAll(files));
}
export async function addFolder() { if (await window.vog.pickFolder()) await rescan(); }
export async function addDropped(files) { if (kind === 'desktop') { await window.vog.addFiles(files); await rescan(); } else await run(() => storeAll(files)); }
export const folders = () => window.vog.folders();
export async function removeFolder(f) {
  await window.vog.removeFolder(f);
  const left = new Set((await window.vog.scan()).map((d) => d.id));
  S.ignored = S.ignored.filter((id) => !inFolder({ id }, f)); save('ignored');
  const ids = [...S.tracks.values()].filter((t) => inFolder(t, f) && !left.has(t.id)).map((t) => t.id);
  await deleteTracks(ids); return ids;
}
export async function removeTrack(t) {
  if (kind === 'desktop') { S.ignored.push(t.id); save('ignored'); }
  else if (kind === 'ios') await Filesystem.deleteFile({ path: t.path, directory: Directory.Documents }).catch(() => {});
  else await dbDel('files', t.id);
  await deleteTracks([t.id]);
}
// Files opened by double-click play straight away without joining the library.
export async function takeOpened() {
  const out = [];
  for (const path of await window.vog.takeOpened()) {
    const t = S.tracks.get(path);
    if (t && !t.missing) { out.push({ kind: 'track', id: t.id, title: t.title, sub: t.artist, art: t.art, dur: t.dur }); continue; }
    let m = { common: {} }; try { m = await window.vog.readTags(path); } catch { /* play it by name */ }
    out.push({ kind: 'file', id: path, title: m.common.title || path.split(/[/\\]/).pop().replace(/\.[^.]+$/, ''), sub: m.common.artist || 'Opened file', dur: m.duration || 0,
      pic: m.picture ? URL.createObjectURL(new Blob([m.picture.data], { type: m.picture.format })) : null });
  }
  return out;
}
export const showFile = kind === 'desktop' ? (t) => window.vog.show(t.path) : null;

/* ---- playable addresses ---- */
const fileSrc = async (path) => Capacitor.convertFileSrc((await Filesystem.getUri({ path, directory: Directory.Documents })).uri);
let lastBlob;
export async function trackSrc(t, convert) {
  if (kind === 'desktop') return `vog://media/?p=${Q(t.path)}${convert ? '&convert=1' : ''}`;
  if (kind === 'ios') return fileSrc(t.path);
  const f = await dbGet('files', t.id); if (!f) throw new Error('File missing');
  if (lastBlob) URL.revokeObjectURL(lastBlob);
  return lastBlob = URL.createObjectURL(f);
}
export const remote = (u) => kind === 'desktop' && u && !u.startsWith('blob:') ? `vog://stream/?u=${Q(u)}` : u;
export async function fetchText(u) {
  if (kind === 'ios') { const r = await CapacitorHttp.get({ url: u, responseType: 'text', connectTimeout: 15000, readTimeout: 20000 }); if (r.status >= 400) throw new Error(`The server answered ${r.status}`); return typeof r.data === 'string' ? r.data : JSON.stringify(r.data); }
  const r = await fetch(remote(u), { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(r.status === 502 ? 'No connection to that address' : `The server answered ${r.status}`);
  return r.text();
}
