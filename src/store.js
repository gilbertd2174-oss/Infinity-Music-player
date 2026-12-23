// Saved data: IndexedDB for tracks, artwork and (on iPhone/web) files; one "kv" store for everything else.
export const bus = new EventTarget();
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));
export const on = (name, fn) => bus.addEventListener(name, (e) => fn(e.detail));

let db;
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('infinity-player', 1);
  r.onupgradeneeded = () => { for (const s of ['tracks', 'art', 'files', 'kv']) r.result.createObjectStore(s); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const q = fn(t.objectStore(store));
  t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error);
});
export const dbGet = (s, k) => tx(s, 'readonly', (o) => o.get(k));
export const dbPut = (s, k, v) => tx(s, 'readwrite', (o) => o.put(v, k));
export const dbDel = (s, k) => tx(s, 'readwrite', (o) => o.delete(k));

export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const S = {
  tracks: new Map(), playlists: [], liked: [], stations: [], podcasts: [], progress: {}, history: [], ignored: [], queue: null,
  settings: { skin: 'graphite', volume: 0.8, muted: false, eqOn: false, bands: EQ_FREQS.map(() => 0), pre: 0, balance: 0, shuffle: false, repeat: 'off', rate: 1, sort: 'title', autoScan: true, lastScan: null },
};
const KV = ['playlists', 'liked', 'stations', 'podcasts', 'progress', 'history', 'ignored', 'queue', 'settings'];

export async function loadStore() {
  db = await open();
  const all = await tx('tracks', 'readonly', (o) => o.getAll());
  for (const t of all) S.tracks.set(t.id, t);
  for (const k of KV) { const v = await dbGet('kv', k); if (v !== undefined) S[k] = k === 'settings' ? { ...S.settings, ...v } : v; }
}
const timers = {};
export function save(key) { clearTimeout(timers[key]); timers[key] = setTimeout(() => flush(key), 250); }
function flush(key) { clearTimeout(timers[key]); delete timers[key]; return dbPut('kv', key, S[key]).catch(() => emit('toast', 'Storage is full, so the last change was not saved.')); }
export const flushAll = () => Promise.all(Object.keys(timers).map(flush));
addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => document.hidden && flushAll());

export async function putTrack(t) { S.tracks.set(t.id, t); await dbPut('tracks', t.id, t); }
export async function deleteTracks(ids) {
  for (const id of ids) { S.tracks.delete(id); await dbDel('tracks', id); }
  const gone = new Set(ids);
  S.liked = S.liked.filter((x) => !gone.has(x)); S.history = S.history.filter((x) => !gone.has(x));
  for (const p of S.playlists) p.items = p.items.filter((x) => !gone.has(x));
  save('liked'); save('history'); save('playlists'); emit('library');
}
export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/* artwork */
const urls = new Map();
export async function artUrl(key) {
  if (!key) return null;
  if (!urls.has(key)) { const b = await dbGet('art', key); urls.set(key, b ? URL.createObjectURL(b) : null); }
  return urls.get(key);
}
export async function saveArt(key, pic) {
  if (!key || !pic || await dbGet('art', key)) return !!pic;
  try {
    const bmp = await createImageBitmap(new Blob([pic.data], { type: pic.format }));
    const k = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, bmp.width * k); c.height = Math.max(1, bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    await dbPut('art', key, blob); urls.delete(key); return true;
  } catch { return false; }
}

/* library groupings */
export const albumKey = (t) => `${(t.album || '').toLowerCase()}|${(t.albumArtist || t.artist || '').toLowerCase()}`;
const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
export const allTracks = () => [...S.tracks.values()];
export function sortTracks(list, by) {
  const f = { title: (a, b) => byName(a.title, b.title), artist: (a, b) => byName(a.artist, b.artist) || byName(a.album, b.album) || a.no - b.no,
    album: (a, b) => byName(a.album, b.album) || a.disc - b.disc || a.no - b.no, added: (a, b) => b.added - a.added, length: (a, b) => a.dur - b.dur }[by];
  return [...list].sort(f || (() => 0));
}
export function albums() {
  const m = new Map();
  for (const t of S.tracks.values()) {
    const k = albumKey(t); let a = m.get(k);
    if (!a) m.set(k, a = { key: k, title: t.album, artist: t.albumArtist || t.artist, year: t.year, art: null, tracks: [], added: 0 });
    a.tracks.push(t); a.art ||= t.art; a.added = Math.max(a.added, t.added);
  }
  for (const a of m.values()) a.tracks.sort((x, y) => x.disc - y.disc || x.no - y.no || byName(x.title, y.title));
  return [...m.values()].sort((a, b) => byName(a.title, b.title));
}
export function artists() {
  const m = new Map();
  for (const t of S.tracks.values()) { const k = t.artist.toLowerCase(); if (!m.has(k)) m.set(k, { key: k, name: t.artist, tracks: [], art: null }); const a = m.get(k); a.tracks.push(t); a.art ||= t.art; }
  return [...m.values()].sort((a, b) => byName(a.name, b.name));
}
