// Playback, queue and sound shaping.
import { S, emit, save, putTrack, uid, EQ_FREQS, on, artUrl } from './store.js';
import { kind, trackSrc, remote } from './platform.js';
import { resolveStream, countClick } from './online.js';

const q = { items: [], i: -1, plain: null };       // plain = order before shuffle
let ctx, nodes, el, token = 0, wantPlay = false, fails = 0, sleep = null, counted = false, lastSaved = 0;
export const live = { analyser: null };

const mk = () => {
  const a = new Audio(); a.preload = 'auto';
  a.addEventListener('timeupdate', () => a === el && tick());
  a.addEventListener('durationchange', () => { if (a !== el) return; emit('time'); const c = current(), t = c?.kind === 'track' && S.tracks.get(c.id); if (t && !t.dur && isFinite(a.duration) && a.duration > 0) putTrack({ ...t, dur: a.duration }); });
  a.addEventListener('ended', () => a === el && ended());
  for (const e of ['play', 'pause', 'playing', 'waiting']) a.addEventListener(e, () => { if (a !== el) return; if (e === 'playing') fails = 0; if (e === 'pause' && !a.ended) persist(); emit('state', e); sync(); });
  a.addEventListener('error', () => { if (a === el && a.getAttribute('src')) failed(); });
  return a;
};
const direct = mk(); let shaped = null; el = direct;

function buildGraph() {
  if (shaped) return;
  shaped = mk(); shaped.crossOrigin = 'anonymous';
  ctx = new AudioContext({ latencyHint: 'playback' });
  const pre = ctx.createGain(), pan = ctx.createStereoPanner(), an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.78;
  const bands = EQ_FREQS.map((f, i) => { const b = ctx.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; });
  [ctx.createMediaElementSource(shaped), pre, ...bands, pan, an, ctx.destination].reduce((a, b) => (a.connect(b), b));
  nodes = { pre, pan, bands }; live.analyser = an; applySound();
}
// Sound shaping needs Web Audio. iPhone pauses Web Audio in the background more eagerly, so there it is used only while the EQ is on.
// Away from the desktop app, streams from other sites can't be shaped at all, so they play directly.
const canShape = (it) => kind === 'desktop' || (it.kind === 'track' && (kind !== 'ios' || S.settings.eqOn));
export const eqReaches = () => { const c = current(); return !c || kind === 'desktop' || c.kind === 'track'; };

export function applySound() {
  const s = S.settings;
  direct.volume = s.muted ? 0 : s.volume ** 2; if (shaped) shaped.volume = direct.volume;
  if (!nodes) return;
  const t = ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.02), onn = s.eqOn;
  s.bands.forEach((g, i) => set(nodes.bands[i].gain, onn ? g : 0));
  const room = Math.max(0, ...s.bands); // make space for boosts so loud songs don't distort
  set(nodes.pre.gain, onn ? 10 ** ((s.pre - room) / 20) : 1);
  set(nodes.pan.pan, onn ? s.balance : 0);
}
export function setSound(patch) {
  const was = S.settings.eqOn; Object.assign(S.settings, patch); save('settings'); applySound(); emit('sound');
  if (kind === 'ios' && was !== S.settings.eqOn && current()?.kind === 'track') load(time().pos, wantPlay);
}

export const current = () => q.items[q.i] || null;
export const queue = () => q;
export const playing = () => wantPlay;
export const time = () => ({ pos: el.currentTime || pendingPos || 0, dur: isFinite(el.duration) ? el.duration : current()?.dur || 0 });
let pendingPos = 0;

export const fromTrack = (t) => ({ kind: 'track', id: t.id, title: t.title, sub: t.artist, art: t.art, dur: t.dur });
export const fromStation = (s) => ({ kind: 'radio', id: s.id, uuid: s.uuid, title: s.name, sub: s.info || 'Internet radio', pic: s.icon, url: s.url });
export const fromEpisode = (e, p) => ({ kind: 'episode', id: e.id, title: e.title, sub: p.title, pic: p.art, url: e.url, dur: e.dur, feed: p.id });

const shuffleArr = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const tag = (it) => ({ ...it, qid: uid() });

export function playList(items, start = 0, { shuffle } = {}) {
  if (!items.length) return;
  if (shuffle && !S.settings.shuffle) { S.settings.shuffle = true; save('settings'); }
  const all = items.map(tag); if (shuffle) start = Math.floor(Math.random() * all.length);
  if (S.settings.shuffle && all.length > 1) { const first = all[start]; q.plain = all; q.items = [first, ...shuffleArr(all.filter((x) => x !== first))]; q.i = 0; }
  else { q.plain = null; q.items = all; q.i = start; }
  fails = 0; changed(); load(null, true);
}
export function enqueue(items, next) {
  if (!current()) return playList(items);
  const n = items.map(tag); q.items.splice(next ? q.i + 1 : q.items.length, 0, ...n);
  if (q.plain) q.plain.splice(next ? q.plain.indexOf(current()) + 1 : q.plain.length, 0, ...n);
  changed(); emit('toast', next ? 'Playing next.' : 'Added to the queue.');
}
let lastOpen = 0;
export function openFiles(items) { // selecting several files opens them one by one, so those that arrive together form one queue
  if (!items.length) return;
  const more = Date.now() - lastOpen < 2500 && current(); lastOpen = Date.now();
  if (!more) return playList(items);
  const n = items.map(tag); q.items.push(...n); q.plain?.push(...n); changed();
}
export function jump(qid) { const i = q.items.findIndex((x) => x.qid === qid); if (i >= 0) { q.i = i; fails = 0; changed(); load(null, true); } }
export function unqueue(qid) { const i = q.items.findIndex((x) => x.qid === qid); if (i < 0 || i === q.i) return; q.items.splice(i, 1); if (i < q.i) q.i--; if (q.plain) q.plain = q.plain.filter((x) => x.qid !== qid); changed(); }
export function moveQueued(qid, by) { const i = q.items.findIndex((x) => x.qid === qid), j = i + by; if (i <= q.i || j <= q.i || j >= q.items.length) return; [q.items[i], q.items[j]] = [q.items[j], q.items[i]]; changed(); }
export function clearUpcoming() { q.items.splice(q.i + 1); if (q.plain) { const k = new Set(q.items); q.plain = q.plain.filter((x) => k.has(x)); } changed(); }
export function dropMissing(ids) {
  const gone = new Set(ids), cur = current(), keep = (x) => !gone.has(x.id), lost = cur && gone.has(cur.id), was = wantPlay;
  const follow = lost ? q.items.slice(q.i + 1).find(keep) : cur; // if the current song goes, carry on with the one after it
  const items = q.items.filter(keep), plain = q.plain?.filter(keep) || null;
  if (lost) stop();
  q.items = follow ? items : []; q.plain = follow ? plain : null; q.i = follow ? items.indexOf(follow) : -1; changed();
  if (lost) { if (follow) load(null, was); else { emit('track'); emit('state'); } }
}
function stop() { token++; wantPlay = false; el.pause(); el.removeAttribute('src'); el.load(); q.i = -1; q.items = []; q.plain = null; pendingPos = 0; }
function changed() { S.queue = { items: q.items, i: q.i, plain: q.plain, pos: 0 }; save('queue'); emit('queue'); }

export function toggleShuffle() {
  const s = S.settings; s.shuffle = !s.shuffle; save('settings');
  const c = current();
  if (c && s.shuffle) { q.plain = [...q.items]; q.items = [...q.items.slice(0, q.i + 1), ...shuffleArr(q.items.slice(q.i + 1))]; }
  else if (c && q.plain) { q.items = q.plain; q.plain = null; q.i = q.items.indexOf(c); }
  changed(); emit('state');
}
export function cycleRepeat() { const r = ['off', 'all', 'one']; S.settings.repeat = r[(r.indexOf(S.settings.repeat) + 1) % 3]; save('settings'); emit('state'); }

async function load(pos, play) {
  const it = current(), my = ++token; if (!it) return;
  const use = canShape(it) ? (buildGraph(), shaped) : direct;
  if (use !== el) { el.pause(); el.removeAttribute('src'); el.load(); el = use; } else el.pause();
  wantPlay = play; counted = false; lastSaved = 0;
  if (pos == null) { const p = it.kind === 'episode' && S.progress[it.id]; pos = p && !p.done ? p.pos : 0; }
  pendingPos = pos; emit('track'); emit('state');
  try {
    let src;
    if (it.kind === 'track') { const t = S.tracks.get(it.id); if (!t) throw new Error('gone'); src = await trackSrc(t, it.convert); }
    else if (it.kind === 'file') src = await trackSrc({ path: it.id }, it.convert);
    else src = remote(it.kind === 'radio' ? await resolveStream(it.url) : it.url);
    if (my !== token) return;
    el.src = src; el.playbackRate = el.defaultPlaybackRate = it.kind === 'episode' ? S.settings.rate : 1;
    if (pos > 0) el.addEventListener('loadedmetadata', () => { if (my === token) { el.currentTime = pos; pendingPos = 0; } }, { once: true }); else pendingPos = 0;
    if (wantPlay) await start();
    if (it.kind === 'radio' && play) countClick(it);
  } catch (e) { if (my === token && e.name !== 'AbortError' && !el.error) failed(e); }
}
async function start() { if (el === shaped && ctx.state !== 'running') ctx.resume(); await el.play(); }
function failed(e) {
  const it = current(); if (!it) return;
  // A familiar file name can hide an unusual codec (Apple Lossless in .m4a, for one): have the desktop app convert it, then try once more.
  if (kind === 'desktop' && (it.kind === 'track' || it.kind === 'file') && !it.convert && el.error?.code >= 3) { it.convert = true; load(time().pos, wantPlay); return; }
  if (e?.name === 'NotAllowedError') { wantPlay = false; emit('state'); return; }
  emit('toast', it.kind === 'radio' ? `${it.title} isn't answering. Try another station.` : it.kind === 'episode' ? "That episode couldn't be loaded. Check your connection." : `Couldn't play "${it.title}". The file may have moved or be damaged.`);
  if ((it.kind === 'track' || it.kind === 'file') && wantPlay && ++fails < 5 && q.i < q.items.length - 1) { token++; setTimeout(() => step(1), 600); }
  else { token++; wantPlay = false; emit('state'); }
}

export function toggle() {
  if (!current()) return;
  if (wantPlay) { wantPlay = false; el.pause(); if (current().kind === 'radio') { el.removeAttribute('src'); el.load(); } emit('state'); return; }
  wantPlay = true; emit('state');
  if (!el.getAttribute('src') || el.error) load(pendingPos || null, true); else start().catch(failed);
}
function step(d) {
  const n = q.items.length; let i = q.i + d;
  if (i >= n) { if (S.settings.repeat === 'all') i = 0; else { wantPlay = false; el.pause(); emit('state'); return; } }
  if (i < 0) i = S.settings.repeat === 'all' ? n - 1 : 0;
  q.i = i; changed(); load(null, true);
}
export const next = () => { if (current()) { fails = 0; step(1); } };
export const prev = () => { if (!current()) return; if (el.currentTime > 4 && current().kind !== 'radio') seek(0); else { fails = 0; step(-1); } };
export function seek(t) { const d = time().dur; if (current()?.kind === 'radio' || !d) return; const v = Math.max(0, Math.min(t, d - 0.25)); if (el.getAttribute('src') && el.readyState) el.currentTime = v; else pendingPos = v; emit('time'); }
export const nudge = (d) => seek(time().pos + d);
export function setRate(r) { S.settings.rate = r; save('settings'); if (current()?.kind === 'episode') el.playbackRate = el.defaultPlaybackRate = r; emit('state'); }

function ended() {
  const it = current(); if (it?.kind === 'episode') { S.progress[it.id] = { pos: 0, dur: el.duration, done: true, at: Date.now() }; save('progress'); }
  if (sleep?.end) { setSleep(null); wantPlay = false; emit('state'); return; }
  if (it?.kind === 'radio') return failed();
  if (S.settings.repeat === 'one') { el.currentTime = 0; counted = false; start().catch(failed); return; }
  step(1);
}
function tick() {
  const it = current(); if (!it) return; emit('time');
  if (it.kind === 'track' && !counted && el.currentTime > Math.min(30, (el.duration || 60) / 2)) {
    counted = true; S.history = [it.id, ...S.history.filter((x) => x !== it.id)].slice(0, 200); save('history');
    const t = S.tracks.get(it.id); if (t) putTrack({ ...t, plays: (t.plays || 0) + 1 }); emit('history');
  }
  if (Math.abs(el.currentTime - lastSaved) > 5) persist();
}
function persist() {
  const it = current(); if (!it || !S.queue || pendingPos) return; lastSaved = el.currentTime; S.queue.pos = el.currentTime; save('queue');
  if (it.kind === 'episode' && el.currentTime > 2 && !el.ended) { S.progress[it.id] = { pos: el.currentTime, dur: time().dur, done: false, at: Date.now() }; save('progress'); }
}
export function restore() {
  applySound(); const s = S.queue; if (!s?.items?.length) return;
  const ok = (x) => x.kind !== 'file' && (x.kind !== 'track' || S.tracks.has(x.id)), cur = s.items[s.i];
  q.items = s.items.filter(ok); q.i = q.items.findIndex((x) => x.qid === cur?.qid);
  q.plain = s.plain ? s.plain.map((p) => q.items.find((x) => x.qid === p.qid)).filter(Boolean) : null;
  const pos = q.i < 0 ? 0 : s.pos; if (q.i < 0) q.i = q.items.length ? 0 : -1;
  if (q.i >= 0) { pendingPos = current().kind === 'radio' ? 0 : pos; emit('track'); emit('queue'); emit('state'); }
}

/* sleep timer */
export const sleepState = () => sleep;
export function setSleep(v) { clearTimeout(sleep?.timer); sleep = v === 'end' ? { end: true } : v ? { at: Date.now() + v * 60000, timer: setTimeout(() => { sleep = null; if (wantPlay) toggle(); emit('state'); }, v * 60000) } : null; emit('state'); }

/* lock screen, media keys */
function sync() { if ('mediaSession' in navigator) { navigator.mediaSession.playbackState = wantPlay ? 'playing' : 'paused'; const { pos, dur } = time(); try { if (dur && current()?.kind !== 'radio') navigator.mediaSession.setPositionState({ duration: dur, position: Math.min(pos, dur), playbackRate: el.playbackRate || 1 }); else navigator.mediaSession.setPositionState(); } catch { /* not ready */ } } }
if ('mediaSession' in navigator) {
  const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* unsupported */ } };
  set('play', () => !wantPlay && toggle()); set('pause', () => wantPlay && toggle()); set('nexttrack', next); set('previoustrack', prev);
  set('seekto', (d) => seek(d.seekTime));
  on('track', async () => {
    const c = current(); if (!c) return; const a = c.pic || await artUrl(c.art);
    navigator.mediaSession.metadata = new MediaMetadata({ title: c.title, artist: c.sub, artwork: a && /^(https|blob):/.test(a) ? [{ src: a, sizes: '480x480' }] : [] });
  });
}
