import '@fontsource/inter/latin-400.css'; import '@fontsource/inter/latin-600.css'; import '@fontsource/courier-prime/latin-400.css'; import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/barlow-condensed/latin-500.css'; import '@fontsource/barlow-condensed/latin-700.css'; import '@fontsource/orbitron/latin-400.css'; import '@fontsource/orbitron/latin-700.css';
import '@fontsource/libre-baskerville/latin-400.css'; import '@fontsource/libre-baskerville/latin-700.css'; import '@fontsource/ibm-plex-mono/latin-400.css'; import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/space-grotesk/latin-400.css'; import '@fontsource/space-grotesk/latin-700.css';
import './style.css';
import { h, icon, btn, clock, long, count } from './dom.js';
import { defs, knob, fader } from './controls.js';
import { S, bus, EQ_FREQS, on, emit, save, loadStore, artUrl, allTracks, sortTracks, albums, artists, albumKey, uid, deleteTracks } from './store.js';
import * as plat from './platform.js';
import * as eng from './engine.js';
import { findStations, findPodcasts, loadFeed } from './online.js';

const SKINS = [['graphite', 'Graphite'], ['vintage', 'Vintage'], ['rack-steel', 'Rack Steel'], ['synthwave', 'Synthwave'], ['studio-light', 'Studio Light'], ['walnut-tube', 'Walnut Tube'], ['console-green', 'Console Green'], ['frosted-glass', 'Frosted Glass']];
const phone = matchMedia('(max-width:760px)');
const $app = document.getElementById('app');
const $ = {};
const T = eng.fromTrack;

/* ---------- small pieces ---------- */
function art(src, key, ic = 'music') {
  const box = h('div', { class: 'art' }, icon(ic));
  const put = (u) => { if (u) box.append(h('img', { src: u, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() })); };
  if (src) put(plat.remote(src)); else if (key) artUrl(key).then(put);
  return box;
}
const itemArt = (c) => art(c?.pic, c?.art, c?.kind === 'radio' ? 'radio' : c?.kind === 'episode' ? 'mic' : 'music');
let toastT; on('toast', (m) => { $.toast?.remove(); $.toast = h('div', { class: 'toast', role: 'status' }, m); document.body.append($.toast); clearTimeout(toastT); toastT = setTimeout(() => $.toast.remove(), 4200); });

let closeMenu = () => {};
function menu(at, items) {
  closeMenu(); const back = document.activeElement;
  const m = h('div', { class: 'menu', role: 'menu' }, items.filter(Boolean).map((i) => i === '-' ? h('hr') : i.label ? h('div', { class: 'lab' }, i.label) : h('button', { role: 'menuitem', onclick: () => { closeMenu(); i.go(); } }, i.text)));
  document.body.append(m);
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y }, w = m.offsetWidth, ht = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, r.bottom + ht + 8 > innerHeight ? r.top - ht - 4 : r.bottom + 4) + 'px';
  const out = (e) => { if (!m.contains(e.target)) closeMenu(); };
  const key = (e) => { const b = [...m.querySelectorAll('button')], i = b.indexOf(document.activeElement); if (e.key === 'Escape') closeMenu(); else if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus(); else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length].focus(); else return; e.preventDefault(); e.stopPropagation(); };
  closeMenu = () => { m.remove(); removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); closeMenu = () => {}; if (back?.isConnected) back.focus({ preventScroll: true }); };
  addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); m.querySelector('button')?.focus({ preventScroll: true });
}
function ask({ title, text, value, ok, place, danger }) {
  return new Promise((res) => {
    const inp = value !== undefined && h('input', { value, placeholder: place || '', 'aria-label': title, maxlength: 500 });
    const d = h('dialog', {}, h('form', { method: 'dialog' }, h('h2', {}, title), text && h('p', { class: 'muted' }, text), inp && h('div', { class: 'field' }, inp),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Cancel'), h('button', { class: 'btn pri', value: 'ok' }, ok))));
    d.addEventListener('close', () => { d.remove(); res(d.returnValue === 'ok' ? (inp ? inp.value.trim() : true) : null); });
    document.body.append(d); d.showModal(); inp ? inp.select() : danger && d.querySelector('.btn').focus();
  });
}

/* ---------- navigation ---------- */
let view = { name: 'home' }; const past = [];
const cleanups = [];
function go(name, param) { if (view.name === name && view.param === param) return; past.push({ ...view, y: $.main.scrollTop }); view = { name, param }; closeSheet(); render(); $.main.scrollTop = 0; }
function back() { const v = past.pop(); if (v) { view = v; render(); $.main.scrollTop = v.y || 0; } }
const VIEWS = {};
let search = '', term = '';
function render() {
  cleanups.splice(0).forEach((f) => f());
  const area = ['radio', 'podcasts', 'podcast', 'sound', 'folders'].includes(view.name);
  const libSearch = !area && h('label', { class: 'field' }, icon('search'), h('input', { type: 'search', placeholder: 'Search your music', 'aria-label': 'Search your music', value: search, oninput: (e) => { search = e.target.value; body.replaceChildren(content()); } }));
  const content = () => { cleanups.splice(0).forEach((f) => f()); return !area && search.trim() ? searchView(search.trim()) : (VIEWS[view.name] || VIEWS.home)(view.param); };
  const body = h('div', {}, content());
  $.main.replaceChildren(h('div', { class: 'top' }, past.length ? btn('back', 'Back', back) : null, libSearch, h('span', { style: { flex: 1 } }), !area && addButton()), body);
  marks(); nav();
}
on('library', () => { if ($.main && !document.activeElement?.closest?.('.field') && view.name !== 'radio') { const y = $.main.scrollTop; render(); $.main.scrollTop = y; } else nav(); });
const addButton = () => h('button', { class: 'btn addb', 'aria-label': 'Add music', onclick: (e) => plat.hasFolders ? menu(e.currentTarget, [{ text: 'Add a folder…', go: plat.addFolder }, { text: 'Add files…', go: plat.addMusic }, { text: 'Scan folders now', go: scanNow }, { text: 'Music folders', go: () => { search = ''; go('folders'); } }]) : plat.addMusic() }, icon('plus'), 'Add music');
const NAV = [['home', 'Home', 'home'], ['songs', 'Songs', 'music'], ['albums', 'Albums', 'disc'], ['artists', 'Artists', 'person'], ['liked', 'Liked songs', 'heart'], ['radio', 'Radio', 'radio'], ['podcasts', 'Podcasts', 'mic'], ...(plat.hasFolders ? [['folders', 'Music folders', 'folder']] : []), ['sound', 'Sound and skins', 'sliders']];
const section = () => ({ album: 'albums', artist: 'artists', podcast: 'podcasts' }[view.name] || view.name);
function nav() {
  const s = section();
  $.side.replaceChildren(h('div', { class: 'brand' }, h('span', {}, 'INFINITY'), ' PLAYER'), ...NAV.map(([n, t, i]) => h('button', { class: 'nav' + (s === n ? ' on' : ''), 'aria-current': s === n && 'page', onclick: () => { search = ''; go(n); } }, icon(i), t)),
    h('div', { class: 'hd' }, 'Playlists', btn('plus', 'New playlist', () => newPlaylist())),
    h('div', { class: 'pls' }, S.playlists.length ? S.playlists.map((p) => h('button', { class: 'nav' + (s === 'playlist' && view.param === p.id ? ' on' : ''), onclick: () => { search = ''; go('playlist', p.id); }, oncontextmenu: (e) => { e.preventDefault(); playlistMenu({ x: e.clientX, y: e.clientY }, p); } }, icon('list'), h('span', { class: 'cut' }, p.name))) : h('p', { class: 'muted sm', style: { padding: '4px 10px' } }, 'Playlists you make show up here.')),
    h('label', { class: 'skinpick' }, 'Skin', h('select', { onchange: (e) => setSkin(e.target.value) }, SKINS.map(([k, n]) => h('option', { value: k, selected: S.settings.skin === k }, n)))));
  const lib = ['songs', 'albums', 'artists', 'liked', 'playlists', 'playlist'];
  $.tabs.replaceChildren(...[['home', 'Home', 'home'], ['songs', 'Library', 'music'], ['radio', 'Radio', 'radio'], ['podcasts', 'Podcasts', 'mic'], ['sound', 'Sound', 'sliders']].map(([n, t, i]) => { const o = s === n || (n === 'songs' && lib.includes(s)); return h('button', { class: o ? 'on' : '', 'aria-current': o && 'page', onclick: () => { search = ''; go(n); } }, icon(i), t); }));
}
function setSkin(k) { S.settings.skin = k; save('settings'); document.documentElement.dataset.skin = k; paint(); nav(); emit('skin'); }

/* ---------- songs ---------- */
const liked = (id) => S.liked.includes(id);
function like(id) { S.liked = liked(id) ? S.liked.filter((x) => x !== id) : [id, ...S.liked]; save('liked'); emit('liked'); if (view.name === 'liked') render(); }
async function newPlaylist(ids = []) {
  const name = await ask({ title: 'New playlist', value: `Playlist ${S.playlists.length + 1}`, ok: 'Create playlist' }); if (!name) return;
  const p = { id: uid(), name, items: [...ids] }; S.playlists.push(p); save('playlists'); search = ''; go('playlist', p.id); nav();
}
function addTo(p, ids) { const n = ids.filter((i) => !p.items.includes(i)); p.items.push(...n); save('playlists'); emit('toast', n.length ? `Added to ${p.name}.` : `Already in ${p.name}.`); if (view.param === p.id) render(); }
const pickPlaylist = (at, ids) => menu(at, [{ text: 'New playlist…', go: () => newPlaylist(ids) }, S.playlists.length && '-', ...S.playlists.map((p) => ({ text: p.name, go: () => addTo(p, ids) }))]);
function trackMenu(at, t, pl) {
  const items = [T(t)]; const i = pl ? pl.items.indexOf(t.id) : -1;
  const move = (d) => { [pl.items[i], pl.items[i + d]] = [pl.items[i + d], pl.items[i]]; save('playlists'); render(); };
  menu(at, [{ text: 'Play next', go: () => eng.enqueue(items, true) }, { text: 'Add to queue', go: () => eng.enqueue(items) }, { text: 'Add to playlist…', go: () => pickPlaylist(at, [t.id]) }, { text: liked(t.id) ? 'Remove from Liked songs' : 'Like', go: () => like(t.id) }, '-',
    { text: 'Go to album', go: () => { search = ''; go('album', albumKey(t)); } }, { text: 'Go to artist', go: () => { search = ''; go('artist', t.artist.toLowerCase()); } }, plat.showFile && { text: 'Show the file', go: () => plat.showFile(t) }, '-',
    pl && i > 0 && { text: 'Move up', go: () => move(-1) }, pl && i < pl.items.length - 1 && { text: 'Move down', go: () => move(1) }, pl && { text: 'Remove from this playlist', go: () => { pl.items.splice(i, 1); save('playlists'); render(); } },
    { text: 'Remove from library…', go: async () => { if (await ask({ title: `Remove "${t.title}"?`, text: plat.kind === 'desktop' ? 'It leaves your library and playlists. The file stays on your computer.' : 'This deletes the copy inside Infinity Player. Your original file is not touched.', ok: 'Remove song', danger: true })) { eng.dropMissing([t.id]); await plat.removeTrack(t); } } }]);
}
function songRow(t, i, list, o) {
  const open = (at) => trackMenu(at, t, o.playlist);
  const row = h('div', { class: 'tr' + (t.missing ? ' off' : ''), 'data-id': t.id, onclick: (e) => { if (!e.target.closest('.ib')) eng.playList(list.map(T), i); }, oncontextmenu: (e) => { e.preventDefault(); open({ x: e.clientX, y: e.clientY }); } },
    o.numbers ? h('div', { class: 'no' }, t.no || i + 1) : art(null, t.art), h('div', { class: 't' }, h('button', { class: 'cut' }, t.title), h('span', { class: 'cut muted sm' }, t.missing ? 'File not found' : t.artist)),
    h('span', { class: 'al cut muted' }, t.album), h('span', { class: 'len' }, clock(t.dur)), h('button', { class: 'ib hk', 'data-like': t.id, 'aria-label': 'Like', onclick: () => like(t.id) }), h('button', { class: 'ib', 'aria-label': `More options for ${t.title}`, onclick: (e) => open(e.currentTarget) }, icon('more')));
  paintLike(row.querySelector('.hk')); if (eng.current()?.id === t.id) row.classList.add('cur'); return row;
}
const paintLike = (b) => { const o = liked(b.dataset.like); b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); b.replaceChildren(icon('heart', o)); };
function songList(list, o = {}) { // only rows near the screen exist, so a library of tens of thousands stays fast
  const H = 58, box = h('div', { class: 'vl', style: { height: list.length * H + 'px' } }), live = new Map();
  const draw = () => { if (!box.isConnected) return; const y = $.main.getBoundingClientRect().top - box.getBoundingClientRect().top, a = Math.max(0, Math.floor(y / H) - 8), b = Math.min(list.length, Math.ceil((y + $.main.clientHeight) / H) + 8);
    for (const [i, r] of live) if (i < a || i >= b) { if (!r.contains(document.activeElement)) { r.remove(); live.delete(i); } }
    for (let i = a; i < b; i++) if (!live.has(i)) { const r = songRow(list[i], i, list, o); r.style.top = i * H + 'px'; live.set(i, r); box.append(r); } };
  $.main.addEventListener('scroll', draw, { passive: true }); addEventListener('resize', draw); cleanups.push(() => { $.main.removeEventListener('scroll', draw); removeEventListener('resize', draw); });
  requestAnimationFrame(draw); return box;
}
const playBtns = (items) => h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => { if (S.settings.shuffle) { S.settings.shuffle = false; save('settings'); } eng.playList(items()); } }, icon('play'), 'Play'), h('button', { class: 'btn', onclick: () => eng.playList(items(), 0, { shuffle: true }) }, icon('shuffle'), 'Shuffle'));
const total = (l) => `${count(l.length, 'song')}, ${long(l.reduce((a, t) => a + t.dur, 0))}`;
const albumCard = (a) => h('button', { class: 'card', onclick: () => { search = ''; go('album', a.key); } }, art(null, a.art, 'disc'), h('b', { class: 'cut' }, a.title), h('span', { class: 'muted sm cut' }, a.artist));
const artistCard = (a) => h('button', { class: 'card round', onclick: () => { search = ''; go('artist', a.key); } }, art(null, a.art, 'person'), h('b', { class: 'cut' }, a.name), h('span', { class: 'muted sm' }, count(a.tracks.length, 'song')));
const empty = (title, text, ...b) => h('div', { class: 'empty' }, h('h1', {}, title), h('p', { class: 'muted' }, text), h('div', { class: 'row' }, b));
const noMusic = () => empty('Add your music', plat.hasFolders ? 'Choose the folder where you keep your songs, or drop files anywhere in this window. Your files stay where they are.' : 'Pick songs from your device. They are copied into Infinity Player so they play offline.',
  plat.hasFolders ? h('button', { class: 'btn pri', onclick: plat.addFolder }, icon('folder'), 'Choose a folder') : null, h('button', { class: 'btn' + (plat.hasFolders ? '' : ' pri'), onclick: plat.addMusic }, icon('plus'), 'Choose files'), h('button', { class: 'btn', onclick: () => go('radio') }, icon('radio'), 'Listen to radio'));
const libChips = (cur) => phone.matches && h('div', { class: 'chips' }, [['songs', 'Songs'], ['albums', 'Albums'], ['artists', 'Artists'], ['playlists', 'Playlists'], ['liked', 'Liked']].map(([n, t]) => h('button', { class: 'chip' + (cur === n ? ' on' : ''), onclick: () => go(n) }, t)));
const frag = (...k) => h('div', {}, ...k);

VIEWS.home = () => {
  const resume = S.podcasts.flatMap((p) => p.episodes.map((e) => ({ e, p, r: S.progress[e.id] }))).filter((x) => x.r && !x.r.done).sort((a, b) => b.r.at - a.r.at).slice(0, 4);
  const al = albums(), recent = S.history.map((i) => S.tracks.get(i)).filter(Boolean), names = new Map(al.map((a) => [a.key, a]));
  const played = [...new Set(recent.map(albumKey))].map((k) => names.get(k)).filter(Boolean).slice(0, 6), top = allTracks().filter((t) => t.plays).sort((a, b) => b.plays - a.plays).slice(0, 5);
  const sec = (t, x) => h('section', { class: 'sec' }, h('h2', {}, t), x);
  return frag(!S.tracks.size && noMusic(), resume.length ? sec('Keep listening', frag(resume.map((x) => episodeRow(x.e, x.p)))) : null, played.length ? sec('Recently played', h('div', { class: 'grid' }, played.map(albumCard))) : null,
    al.length ? sec('Recently added', h('div', { class: 'grid' }, [...al].sort((a, b) => b.added - a.added).slice(0, 12).map(albumCard))) : null, top.length ? sec('Your most played', songList(top)) : null,
    S.stations.length ? sec('Your stations', h('div', { class: 'grid' }, S.stations.map(stationCard))) : null);
};
VIEWS.songs = () => { if (!S.tracks.size) return frag(libChips('songs'), noMusic()); const l = sortTracks(allTracks(), S.settings.sort);
  return frag(libChips('songs'), h('div', { class: 'title' }, h('div', {}, h('h1', {}, 'Songs'), h('p', { class: 'muted' }, total(l))), h('div', { class: 'row' }, h('select', { 'aria-label': 'Sort songs by', onchange: (e) => { S.settings.sort = e.target.value; save('settings'); render(); } }, [['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['added', 'Newest first'], ['length', 'Length']].map(([v, t]) => h('option', { value: v, selected: S.settings.sort === v }, t))), playBtns(() => l.map(T)))), songList(l)); };
VIEWS.albums = () => S.tracks.size ? frag(libChips('albums'), h('div', { class: 'title' }, h('h1', {}, 'Albums')), h('div', { class: 'grid' }, albums().map(albumCard))) : frag(libChips('albums'), noMusic());
VIEWS.artists = () => S.tracks.size ? frag(libChips('artists'), h('div', { class: 'title' }, h('h1', {}, 'Artists')), h('div', { class: 'grid' }, artists().map(artistCard))) : frag(libChips('artists'), noMusic());
VIEWS.album = (k) => { const a = albums().find((x) => x.key === k); if (!a) return empty('That album is gone', 'Its songs were removed from your library.');
  return frag(h('div', { class: 'head' }, art(null, a.art, 'disc'), h('div', { class: 'txt' }, h('h1', {}, a.title), h('p', { class: 'muted' }, [a.artist, a.year, total(a.tracks)].filter(Boolean).join(' · ')), playBtns(() => a.tracks.map(T)))), songList(a.tracks, { numbers: true })); };
VIEWS.artist = (k) => { const a = artists().find((x) => x.key === k); if (!a) return empty('That artist is gone', 'Their songs were removed from your library.'); const l = sortTracks(a.tracks, 'album'), al = albums().filter((x) => x.tracks.some((t) => t.artist.toLowerCase() === k));
  return frag(h('div', { class: 'title' }, h('div', {}, h('h1', {}, a.name), h('p', { class: 'muted' }, total(l))), playBtns(() => l.map(T))), h('section', { class: 'sec' }, h('h2', {}, 'Albums'), h('div', { class: 'grid' }, al.map(albumCard))), h('section', { class: 'sec' }, h('h2', {}, 'Songs'), songList(l))); };
VIEWS.liked = () => { const l = S.liked.map((i) => S.tracks.get(i)).filter(Boolean); return frag(libChips('liked'), l.length ? frag(h('div', { class: 'title' }, h('div', {}, h('h1', {}, 'Liked songs'), h('p', { class: 'muted' }, total(l))), playBtns(() => l.map(T))), songList(l)) : empty('No liked songs yet', 'Tap the heart next to a song and it will be kept here.')); };
VIEWS.playlists = () => frag(libChips('playlists'), h('div', { class: 'title' }, h('h1', {}, 'Playlists'), h('button', { class: 'btn', onclick: () => newPlaylist() }, icon('plus'), 'New playlist')), S.playlists.length ? h('div', { class: 'grid' }, S.playlists.map((p) => h('button', { class: 'card', onclick: () => go('playlist', p.id) }, art(null, p.items.map((i) => S.tracks.get(i)?.art).find(Boolean), 'list'), h('b', { class: 'cut' }, p.name), h('span', { class: 'muted sm' }, count(p.items.length, 'song'))))) : h('p', { class: 'muted' }, 'Playlists you make show up here.'));
const playlistMenu = (at, p) => menu(at, [{ text: 'Rename…', go: async () => { const n = await ask({ title: 'Rename playlist', value: p.name, ok: 'Save name' }); if (n) { p.name = n; save('playlists'); render(); } } },
  { text: 'Delete playlist…', go: async () => { if (await ask({ title: `Delete "${p.name}"?`, text: 'The songs stay in your library.', ok: 'Delete playlist', danger: true })) { S.playlists = S.playlists.filter((x) => x !== p); save('playlists'); if (view.param === p.id) { view = { name: phone.matches ? 'playlists' : 'home' }; } render(); } } }]);
VIEWS.playlist = (id) => { const p = S.playlists.find((x) => x.id === id); if (!p) return empty('That playlist is gone', 'It was deleted.'); const l = p.items.map((i) => S.tracks.get(i)).filter(Boolean);
  return frag(h('div', { class: 'title' }, h('div', {}, h('h1', {}, p.name), h('p', { class: 'muted' }, l.length ? total(l) : 'Nothing in here yet. Open the menu on any song and choose "Add to playlist".')), h('div', { class: 'row' }, l.length ? playBtns(() => l.map(T)) : null, h('button', { class: 'ib', 'aria-label': 'Playlist options', onclick: (e) => playlistMenu(e.currentTarget, p) }, icon('more')))), songList(l, { playlist: p })); };
function searchView(s) {
  const w = s.toLowerCase().split(/\s+/), hit = (...f) => { const x = f.join(' ').toLowerCase(); return w.every((y) => x.includes(y)); };
  const ar = artists().filter((a) => hit(a.name)).slice(0, 6), al = albums().filter((a) => hit(a.title, a.artist)).slice(0, 6), tr = sortTracks(allTracks().filter((t) => hit(t.title, t.artist, t.album)), 'title');
  if (!tr.length && !ar.length && !al.length) return empty(`Nothing matches "${s}"`, 'Try fewer letters, or search for the artist instead.');
  const sec = (t, x) => h('section', { class: 'sec' }, h('h2', {}, t), x);
  return frag(ar.length ? sec('Artists', h('div', { class: 'grid' }, ar.map(artistCard))) : null, al.length ? sec('Albums', h('div', { class: 'grid' }, al.map(albumCard))) : null, tr.length ? sec('Songs', songList(tr)) : null);
}

/* ---------- radio ---------- */
const saved = (s) => S.stations.some((x) => x.id === s.id);
function stationCard(s) {
  return h('button', { class: 'card', onclick: () => eng.playList([eng.fromStation(s)]), oncontextmenu: (e) => { e.preventDefault(); stationMenu({ x: e.clientX, y: e.clientY }, s); } }, art(s.icon, null, 'radio'), h('b', { class: 'cut' }, s.name), h('span', { class: 'muted sm cut' }, s.info || 'Your own address'));
}
const keep = (s) => { S.stations = saved(s) ? S.stations.filter((x) => x.id !== s.id) : [...S.stations, s]; save('stations'); };
const stationMenu = (at, s) => menu(at, [{ text: saved(s) ? 'Remove from your stations' : 'Save station', go: () => { keep(s); render(); } }]);
function stationRow(s) {
  const b = h('button', { class: 'ib', 'aria-label': `Save ${s.name}`, onclick: () => { keep(s); p(); } }); const p = () => { b.classList.toggle('on', saved(s)); b.setAttribute('aria-pressed', saved(s)); b.replaceChildren(icon('heart', saved(s))); }; p();
  return h('div', { class: 'tr', 'data-id': s.id, style: { 'grid-template-columns': '44px minmax(0,1fr) 40px' }, onclick: (e) => { if (!e.target.closest('.ib')) eng.playList([eng.fromStation(s)]); } }, art(s.icon, null, 'radio'), h('div', { class: 't' }, h('button', { class: 'cut' }, s.name), h('span', { class: 'cut muted sm' }, s.info)), b);
}
const TAGS = ['Hip hop', 'R&B', 'Gospel', 'Jazz', 'Rock', 'Pop', 'Electronic', 'Reggae', 'Classical', 'Country', 'News', 'Talk'];
let radioQ = null, radioRes = null;
VIEWS.radio = () => {
  const out = h('div', {}); let my = 0;
  const show = () => { out.replaceChildren(radioRes ? radioRes.length ? frag(radioRes.map(stationRow)) : h('p', { class: 'muted' }, 'No stations found. Try another word.') : ''); marks(); };
  const run = async (q) => { const id = ++my; radioQ = q; chips(); out.replaceChildren(h('p', { class: 'muted' }, 'Finding stations…')); try { const r = await findStations(q); if (id !== my) return; radioRes = r; show(); } catch { if (id === my) { radioRes = null; out.replaceChildren(h('p', { class: 'note' }, "The station directory can't be reached. Check your internet connection and try again.")); } } };
  const cbox = h('div', { class: 'chips' }), chips = () => cbox.replaceChildren(...TAGS.map((t) => h('button', { class: 'chip' + (radioQ?.tag === t.toLowerCase() ? ' on' : ''), onclick: () => { inp.value = ''; run({ tag: t.toLowerCase() }); } }, t))); 
  const inp = h('input', { type: 'search', placeholder: 'Station name', 'aria-label': 'Station name', value: radioQ?.name || '' }); chips(); if (radioRes) show();
  return frag(h('div', { class: 'title' }, h('h1', {}, 'Radio'), h('button', { class: 'btn', onclick: async () => { const u = await ask({ title: 'Add a station by address', text: 'Paste the stream address, for example one ending in .mp3, .pls or .m3u.', value: '', place: 'https://', ok: 'Add station' }); if (!u) return; if (!/^https?:\/\/\S+\.\S+/i.test(u)) return emit('toast', 'A stream address starts with http:// or https://'); const n = await ask({ title: 'Name this station', value: new URL(u).hostname, ok: 'Save station' }); if (n) { S.stations.push({ id: uid(), name: n, url: u, icon: null, info: '' }); save('stations'); render(); } } }, icon('plus'), 'Add by address')),
    S.stations.length ? h('section', { class: 'sec' }, h('h2', {}, 'Your stations'), h('div', { class: 'grid' }, S.stations.map(stationCard))) : null,
    h('section', { class: 'sec' }, h('h2', {}, 'Find a station'), h('form', { class: 'row', style: { 'padding-bottom': '14px' }, onsubmit: (e) => { e.preventDefault(); if (inp.value.trim()) run({ name: inp.value.trim() }); } }, h('label', { class: 'field' }, icon('search'), inp), h('button', { class: 'btn pri' }, 'Search')), cbox, out));
};

/* ---------- podcasts ---------- */
let podRes = null;
async function follow(url) {
  if (S.podcasts.some((p) => p.url === url)) return go('podcast', url);
  emit('toast', 'Getting the episodes…');
  try { const p = await loadFeed(url); S.podcasts.push(p); save('podcasts'); emit('toast', `Following ${p.title}.`); go('podcast', p.id); } catch (e) { emit('toast', `Couldn't add that podcast. ${e.message}.`); }
}
async function refresh(p, loud) { try { const n = await loadFeed(p.url), i = S.podcasts.findIndex((x) => x.id === p.id); if (i < 0) return; const had = new Set(p.episodes.map((e) => e.id)), fresh = n.episodes.filter((e) => !had.has(e.id)).length; S.podcasts[i] = n; save('podcasts'); if (loud) emit('toast', fresh ? `${count(fresh, 'new episode')}.` : 'No new episodes.'); if (view.param === p.id) render(); } catch { if (loud) emit('toast', "Couldn't check for new episodes. Check your connection."); } }
VIEWS.podcasts = () => {
  const out = h('div', {}), inp = h('input', { type: 'search', placeholder: 'Podcast name', 'aria-label': 'Podcast name', value: term });
  const show = () => out.replaceChildren(podRes ? podRes.length ? h('div', { class: 'grid' }, podRes.map((p) => h('button', { class: 'card', onclick: () => follow(p.url) }, art(p.art, null, 'mic'), h('b', { class: 'cut' }, p.title), h('span', { class: 'muted sm cut' }, p.author)))) : h('p', { class: 'muted' }, 'No podcasts found. Try another word.') : ''); show();
  return frag(h('div', { class: 'title' }, h('h1', {}, 'Podcasts'), h('button', { class: 'btn', onclick: async () => { const u = await ask({ title: 'Add a podcast by address', text: "Paste the podcast's RSS feed address.", value: '', place: 'https://', ok: 'Follow podcast' }); if (u) /^https?:\/\//i.test(u) ? follow(u) : emit('toast', 'A feed address starts with http:// or https://'); } }, icon('plus'), 'Add by address')),
    S.podcasts.length ? h('section', { class: 'sec' }, h('h2', {}, 'Following'), h('div', { class: 'grid' }, S.podcasts.map((p) => h('button', { class: 'card', onclick: () => go('podcast', p.id) }, art(p.art, null, 'mic'), h('b', { class: 'cut' }, p.title), h('span', { class: 'muted sm cut' }, p.author || count(p.episodes.length, 'episode')))))) : null,
    h('section', { class: 'sec' }, h('h2', {}, 'Find a podcast'), h('form', { class: 'row', style: { 'padding-bottom': '18px' }, onsubmit: async (e) => { e.preventDefault(); term = inp.value.trim(); if (!term) return; out.replaceChildren(h('p', { class: 'muted' }, 'Searching…')); try { podRes = await findPodcasts(term); show(); } catch { podRes = null; out.replaceChildren(h('p', { class: 'note' }, "Podcast search can't be reached. Check your internet connection and try again.")); } } }, h('label', { class: 'field' }, icon('search'), inp), h('button', { class: 'btn pri' }, 'Search')), out));
};
function episodeRow(e, p) {
  const r = S.progress[e.id], c = eng.current(), on = c?.id === e.id;
  const left = r?.done ? 'Played' : r ? `${long(Math.max(60, r.dur - r.pos))} left` : e.dur ? long(e.dur) : '';
  return h('div', { class: 'ep' + (on ? ' cur' : ''), 'data-id': e.id }, h('button', { class: 'pp quiet', 'data-pp': e.id, 'aria-label': `Play ${e.title}`, onclick: () => eng.current()?.id === e.id ? eng.toggle() : eng.playList([eng.fromEpisode(e, p)]) }, icon(on && eng.playing() ? 'pause' : 'play')),
    h('div', {}, h('b', {}, e.title), h('p', { class: 'muted sm' }, [view.name === 'podcast' ? null : p.title, e.date ? new Date(e.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null, left].filter(Boolean).join(' · ')), e.about ? h('p', { class: 'about sm' }, e.about) : null),
    h('button', { class: 'ib', 'aria-label': `More options for ${e.title}`, onclick: (ev) => menu(ev.currentTarget, [{ text: 'Play next', go: () => eng.enqueue([eng.fromEpisode(e, p)], true) }, { text: 'Add to queue', go: () => eng.enqueue([eng.fromEpisode(e, p)]) }, { text: r?.done ? 'Mark as not played' : 'Mark as played', go: () => { if (r?.done) delete S.progress[e.id]; else S.progress[e.id] = { pos: 0, dur: e.dur, done: true, at: Date.now() }; save('progress'); render(); } }]) }, icon('more')));
}
VIEWS.podcast = (id) => { const p = S.podcasts.find((x) => x.id === id); if (!p) return empty('Not following this podcast', 'Find it again under Podcasts.'); const list = h('div', {}); let n = 0;
  const more = h('button', { class: 'btn', style: { margin: '18px 0' }, onclick: () => add() }, 'Show older episodes'); const add = () => { list.append(...p.episodes.slice(n, n += 40).map((e) => episodeRow(e, p))); more.hidden = n >= p.episodes.length; more.style.display = more.hidden ? 'none' : ''; }; add();
  return frag(h('div', { class: 'head' }, art(p.art, null, 'mic'), h('div', { class: 'txt' }, h('h1', {}, p.title), h('p', { class: 'muted' }, p.author), h('p', { class: 'sm' }, p.about), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => refresh(p, true) }, icon('refresh'), 'Check for new episodes'), h('button', { class: 'btn', onclick: async () => { if (await ask({ title: `Stop following ${p.title}?`, text: 'You can follow it again at any time.', ok: 'Stop following', danger: true })) { S.podcasts = S.podcasts.filter((x) => x !== p); save('podcasts'); past.pop(); view = { name: 'podcasts' }; render(); } } }, 'Stop following')))), list, more); };

/* ---------- equaliser and skins ---------- */
const PRESETS = { Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Bass boost': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0], 'Vocal clarity': [-3, -2, -1, 0, 1, 2, 4, 3, 1, 0], Warm: [2, 3, 3, 2, 1, 0, -1, -2, -2, -3], Bright: [-1, -1, 0, 0, 0, 1, 2, 4, 5, 5], Loudness: [5, 4, 1, 0, -1, -1, 0, 2, 4, 5], 'Small speakers': [-6, -3, 3, 4, 2, 0, 1, 2, 2, 1] };
const CAPS = ['#c0392b', '#d35400', '#d68910', '#b7950b', '#5f9e2f', '#1e8449', '#148f77', '#2471a3', '#5b4fc4', '#a03a94'];
const db = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.0', '')} dB`;
const hz = (f) => f < 1000 ? `${f}` : `${f / 1000}k`;
let curve;
function drawEq(cv) {
  if (!curve) { const c = new OfflineAudioContext(1, 1, 44100), n = 240; curve = { f: Float32Array.from({ length: n }, (_, i) => 20 * 1000 ** (i / (n - 1))), m: new Float32Array(n), p: new Float32Array(n), b: EQ_FREQS.map((f, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; }) }; }
  const r = Math.min(2, devicePixelRatio), w = cv.width = cv.clientWidth * r, H = cv.height = cv.clientHeight * r, g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), ac = css.getPropertyValue('--accent');
  const an = eng.live.analyser;
  if (an && eng.playing()) { const d = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(d); g.fillStyle = '#ffffff30'; const N = 64; for (let i = 0; i < N; i++) { const a = 20 * 1000 ** (i / N), b = 20 * 1000 ** ((i + 1) / N), k = an.fftSize / an.context.sampleRate; let m = 0; for (let j = Math.floor(a * k); j <= Math.min(d.length - 1, Math.floor(b * k)); j++) m = Math.max(m, d[j]); const y = (m / 255) * H * 0.95; g.fillRect((i / N) * w + r, H - y, w / N - 2 * r, y); } }
  g.strokeStyle = '#ffffff33'; g.lineWidth = r; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(w, H / 2); g.stroke();
  const sum = new Float32Array(curve.f.length); curve.b.forEach((b, i) => { b.gain.value = S.settings.bands[i]; b.getFrequencyResponse(curve.f, curve.m, curve.p); curve.m.forEach((m, j) => { sum[j] += 20 * Math.log10(m); }); });
  g.strokeStyle = S.settings.eqOn ? ac : '#8a93a3'; g.lineWidth = 2.5 * r; g.beginPath(); sum.forEach((v, i) => { const x = (i / (sum.length - 1)) * w, y = H / 2 - (v / 18) * (H / 2 - 6 * r); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
}
VIEWS.sound = () => {
  const s = S.settings, cv = h('canvas', { role: 'img', 'aria-label': 'Equaliser curve over the live sound' });
  const faders = EQ_FREQS.map((f, i) => fader({ label: `${f} hertz`, short: hz(f), color: CAPS[i], min: -12, max: 12, step: 0.5, key: 0.5, def: 0, value: s.bands[i], format: (v) => (v > 0 ? '+' : '') + v, onchange: (v) => { const b = [...S.settings.bands]; b[i] = v; eng.setSound({ bands: b }); sel.value = match(); } }));
  const pre = knob({ label: 'Preamp', min: -12, max: 12, step: 0.5, key: 0.5, def: 0, value: s.pre, format: db, onchange: (v) => eng.setSound({ pre: v }) });
  const bal = knob({ label: 'Balance', min: -1, max: 1, step: 0.05, key: 0.05, def: 0, value: s.balance, format: (v) => !v ? 'Centre' : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? 'left' : 'right'}`, onchange: (v) => eng.setSound({ balance: v }) });
  const match = () => Object.keys(PRESETS).find((k) => PRESETS[k].every((v, i) => v === S.settings.bands[i])) || '';
  const sel = h('select', { 'aria-label': 'Preset', onchange: (e) => { const b = PRESETS[e.target.value]; if (!b) return; eng.setSound({ bands: [...b], eqOn: true }); b.forEach((v, i) => faders[i].set(v)); sync(); } }, h('option', { value: '' }, 'Custom'), Object.keys(PRESETS).map((k) => h('option', { value: k }, k))); sel.value = match();
  const sw = h('button', { class: 'sw', role: 'switch', onclick: () => { eng.setSound({ eqOn: !S.settings.eqOn }); sync(); } }, h('i'), 'Equaliser'), eq = h('div', { class: 'eq' }), sync = () => { sw.setAttribute('aria-checked', S.settings.eqOn); eq.classList.toggle('dim', !S.settings.eqOn); }; sync();
  eq.append(h('div', { class: 'eqh' }, sw, h('div', { class: 'row' }, sel, h('button', { class: 'btn', onclick: () => { eng.setSound({ bands: EQ_FREQS.map(() => 0), pre: 0, balance: 0, eqOn: false }); render(); } }, 'Reset'))), cv, h('div', { class: 'desk' }, h('div', { class: 'fds' }, faders), h('div', { class: 'kns' }, pre, bal)));
  let raf; const loop = () => { if (cv.isConnected && !document.hidden) drawEq(cv); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); cleanups.push(() => cancelAnimationFrame(raf));
  return frag(h('div', { class: 'title' }, h('h1', {}, 'Sound')), eq, plat.kind === 'ios' ? h('p', { class: 'muted sm', style: { 'padding-top': '10px' } }, 'On iPhone the equaliser works on your own songs, not on radio or podcasts.') : null, h('section', { class: 'sec', style: { 'padding-top': '28px' } }, h('h2', {}, 'Skin'), h('div', { class: 'skins' }, SKINS.map(([k, n]) => h('button', { class: 'skin', 'data-skin': k, 'aria-pressed': s.skin === k, onclick: (e) => { setSkin(k); document.querySelectorAll('.skin').forEach((x) => x.setAttribute('aria-pressed', x.dataset.skin === k)); } }, h('div'), h('span', {}, n))))));
};

/* ---------- music folders ---------- */
async function scanNow() { const r = await plat.rescan(); if (r && !r.added) emit('toast', r.gone ? `No new songs. ${count(r.gone, 'song')} can't be found any more.` : 'No new songs. Your library is up to date.'); }
const when = (t) => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return `${today ? 'today' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`; };
VIEWS.folders = () => {
  const list = h('div', {}), info = h('p', { class: 'muted' }), scan = h('button', { class: 'btn pri', onclick: scanNow }, icon('refresh'), h('span', {}, 'Scan now'));
  const auto = h('button', { class: 'sw', role: 'switch', 'aria-checked': String(S.settings.autoScan), onclick: () => { S.settings.autoScan = !S.settings.autoScan; save('settings'); auto.setAttribute('aria-checked', S.settings.autoScan); } }, h('i'), 'Scan automatically when Infinity Player opens');
  const draw = async () => {
    const fs = await plat.folders(), l = S.settings.lastScan, busy = plat.scanning(), all = allTracks();
    scan.disabled = busy || !fs.length; scan.lastChild.textContent = busy ? 'Scanning…' : 'Scan now';
    info.textContent = !fs.length ? 'Choose the folders where you keep your audio. Folders inside them are included.' : l ? `Last scanned ${when(l.at)}. ${count(l.added, 'new song')}${l.gone ? `, ${l.gone} not found` : ''}.` : 'Not scanned yet.';
    list.replaceChildren(...fs.map(({ path: f, found }) => h('div', { class: 'row folder' }, icon('folder'), h('div', { class: 't' }, h('b', { class: 'cut', title: f }, f), h('span', { class: 'muted sm' }, found ? count(all.filter((t) => !t.missing && plat.inFolder(t, f)).length, 'song') : 'Folder not found. Reconnect the drive, then scan again.')),
      h('button', { class: 'btn', 'aria-label': `Remove ${f}`, onclick: async () => { if (await ask({ title: 'Remove this folder?', text: `Songs in ${f} leave your library and playlists. The files stay on your computer.`, ok: 'Remove folder', danger: true })) { eng.dropMissing(await plat.removeFolder(f)); render(); } } }, 'Remove'))));
  };
  draw(); const upd = () => draw(); bus.addEventListener('scan', upd); cleanups.push(() => bus.removeEventListener('scan', upd));
  return frag(h('div', { class: 'title' }, h('div', {}, h('h1', {}, 'Music folders'), info), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: plat.addFolder }, icon('plus'), 'Add folder'), scan)), list, h('div', { style: { padding: '22px 0' } }, auto));
};

/* ---------- player bar, full-screen player, queue ---------- */
let dragging = false;
function transport(big) {
  const seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Position', oninput: (e) => { dragging = true; const v = e.target.value / 1000; e.target.style.setProperty('--f', v * 100 + '%'); a.textContent = clock(v * eng.time().dur); }, onchange: (e) => { dragging = false; eng.seek((e.target.value / 1000) * eng.time().dur); } }), a = h('span', {}, '0:00'), b = h('span', {}, '0:00');
  const sk = h('div', { class: 'seek' }, a, seek, b), sh = btn('shuffle', 'Shuffle', eng.toggleShuffle, 'x'), rp = btn('repeat', 'Repeat', eng.cycleRepeat, 'x'), pv = btn('prev', 'Previous', eng.prev, 'x'), nx = btn('next', 'Next', eng.next, big ? '' : 'x'), bk = btn('back15', 'Back 15 seconds', () => eng.nudge(-15), 'x'), fw = btn('fwd30', 'Forward 30 seconds', () => eng.nudge(30), 'x');
  const pp = h('button', { class: 'pp', onclick: eng.toggle }), bt = h('div', { class: 'bt' }, sh, bk, pv, pp, nx, fw, rp);
  const time = () => { const { pos, dur } = eng.time(), c = eng.current(); sk.classList.toggle('live', c?.kind === 'radio'); if (dragging) return; const f = dur && c?.kind !== 'radio' ? pos / dur : 0; seek.value = f * 1000; seek.style.setProperty('--f', f * 100 + '%'); seek.setAttribute('aria-valuetext', `${clock(pos)} of ${clock(dur)}`); a.textContent = clock(pos); b.textContent = c?.kind === 'radio' ? 'Live' : clock(dur); };
  const state = () => { const p = eng.playing(), c = eng.current(), ep = c?.kind === 'episode'; pp.replaceChildren(icon(p ? 'pause' : 'play')); pp.setAttribute('aria-label', p ? 'Pause' : 'Play'); pp.disabled = !c; sh.classList.toggle('on', S.settings.shuffle); sh.setAttribute('aria-pressed', S.settings.shuffle); const r = S.settings.repeat; rp.classList.toggle('on', r !== 'off'); const lab = { off: 'Repeat is off', all: 'Repeating the queue', one: 'Repeating this song' }[r]; rp.title = lab; rp.setAttribute('aria-label', lab); rp.replaceChildren(icon('repeat'), r === 'one' ? h('small', { style: { position: 'absolute', 'font-size': '9px', 'font-weight': 700 } }, '1') : '');
    sh.style.display = rp.style.display = ep ? 'none' : ''; bk.style.display = fw.style.display = ep ? '' : 'none'; time(); };
  on('time', time); on('state', state); on('track', state); return { seek: sk, bt, state };
}
const extras = () => [h('button', { class: 'ib', 'data-x': 'rate', 'aria-label': 'Podcast speed', onclick: (e) => menu(e.currentTarget, [{ label: 'Podcast speed' }, ...[0.8, 1, 1.25, 1.5, 1.75, 2].map((r) => ({ text: `${r}×${S.settings.rate === r ? '  (now)' : ''}`, go: () => eng.setRate(r) }))]) }), btn('moon', 'Sleep timer', (e) => { const s = eng.sleepState(); menu(e.currentTarget, [{ label: s ? (s.end ? 'Stops when this ends' : `Stops in ${long(Math.max(60, (s.at - Date.now()) / 1000))}`) : 'Stop playing after' }, ...[15, 30, 45, 60].map((m) => ({ text: `${m} minutes`, go: () => eng.setSleep(m) })), { text: 'When this ends', go: () => eng.setSleep('end') }, s && { text: 'Turn the timer off', go: () => eng.setSleep(null) }]); }, 'slp'), btn('queue', 'Queue', () => { $.qp.hidden = !$.qp.hidden; queueView(); })];
const barLike = () => h('button', { class: 'ib', 'aria-label': 'Like this song', 'data-nowlike': true, onclick: () => like(eng.current().id) });
function openSheet() { if (phone.matches && eng.current()) $.sheet.classList.add('open'); } function closeSheet() { $.sheet?.classList.remove('open'); if (phone.matches && $.qp) $.qp.hidden = true; }
function track() {
  const c = eng.current();
  const txt = () => c ? [h('b', { class: 'cut' }, c.title), h('span', { class: 'cut muted sm' }, c.sub)] : [h('span', { class: 'muted' }, 'Nothing playing')];
  $.now.replaceChildren(itemArt(c), h('div', { class: 't' }, txt()), barLike());
  $.big.replaceChildren(itemArt(c)); $.bigT.replaceChildren(h('div', { style: { flex: 1, 'min-width': 0, display: 'grid', 'font-size': '1.15rem' } }, txt()), barLike());
  document.title = c ? `${c.title} · ${c.sub}` : 'Infinity Player'; marks(); states();
}
function marks() { const id = eng.current()?.id; document.querySelectorAll('[data-id]').forEach((r) => r.classList.toggle('cur', r.dataset.id === id)); document.querySelectorAll('[data-pp]').forEach((b) => b.replaceChildren(icon(b.dataset.pp === id && eng.playing() ? 'pause' : 'play'))); document.querySelectorAll('.hk[data-like]').forEach(paintLike); document.querySelectorAll('[data-nowlike]').forEach((b) => { const c = eng.current(); b.style.visibility = c?.kind === 'track' ? '' : 'hidden'; if (c) { const o = liked(c.id); b.classList.toggle('on', o); b.replaceChildren(icon('heart', o)); } }); }
function states() { document.querySelectorAll('[data-x=rate]').forEach((b) => { b.style.display = eng.current()?.kind === 'episode' ? '' : 'none'; b.textContent = `${S.settings.rate}×`; }); document.querySelectorAll('.slp').forEach((b) => b.classList.toggle('on', !!eng.sleepState())); marks(); }
function queueView() {
  if ($.qp.hidden) return; const { items, i } = eng.queue(), up = items.slice(i + 1, i + 101);
  const row = (x, cur) => h('div', { class: 'qi' }, itemArt(x), h('button', { class: 't', onclick: () => cur ? eng.toggle() : eng.jump(x.qid) }, h('span', { class: 'cut' }, x.title), h('span', { class: 'cut muted sm' }, x.sub)), cur ? null : h('button', { class: 'ib', 'aria-label': `Queue options for ${x.title}`, onclick: (e) => menu(e.currentTarget, [{ text: 'Move up', go: () => eng.moveQueued(x.qid, -1) }, { text: 'Move down', go: () => eng.moveQueued(x.qid, 1) }, { text: 'Remove from queue', go: () => eng.unqueue(x.qid) }]) }, icon('more')));
  $.qp.replaceChildren(h('h2', {}, 'Queue', btn('close', 'Close queue', () => { $.qp.hidden = true; })), items[i] ? row(items[i], true) : h('p', { class: 'muted' }, 'Play something and what comes next is listed here.'),
    up.length ? h('div', { class: 'row', style: { 'justify-content': 'space-between', padding: '14px 4px 6px' } }, h('span', { class: 'muted' }, `Next up (${items.length - i - 1})`), h('button', { class: 'btn', onclick: eng.clearUpcoming }, 'Clear')) : '', ...up.map((x) => row(x)));
}

let paintMeter = () => {};
function paint() { paintMeter(true); }
function meter() { // same stepped meter as the plug-in windows: 11 bars, last two red
  const cv = h('canvas', { class: 'meter', width: 184, height: 80, 'aria-hidden': 'true' }), g = cv.getContext('2d'); let lv = 0, last = -1, buf;
  paintMeter = (force) => { const an = eng.live.analyser; let p = 0; if (an && eng.playing()) { buf ||= new Float32Array(an.fftSize); an.getFloatTimeDomainData(buf); for (const v of buf) p = Math.max(p, Math.abs(v)); } lv = Math.max(p, lv * 0.9); const n = lv < 0.001 ? 0 : Math.max(0, Math.min(11, Math.round(11 + (20 * Math.log10(lv)) / 4))); if (n === last && !force) return; last = n; const c = getComputedStyle(document.documentElement), on1 = c.getPropertyValue('--accent'), off = c.getPropertyValue('--line'); g.clearRect(0, 0, 184, 80); for (let i = 0; i < 11; i++) { const ht = 10 + i * 7; g.fillStyle = i < n ? (i > 8 ? '#ff4d4d' : on1) : off; g.beginPath(); g.roundRect(i * 17, 80 - ht, 12, ht, 3); g.fill(); } };
  const loop = () => { if (!document.hidden && cv.offsetParent) paintMeter(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); return cv;
}

/* ---------- start ---------- */
async function boot() {
  try { await loadStore(); } catch (e) { $app.append(h('p', { style: { padding: '40px' } }, 'Infinity Player could not open its storage. Close any other copy of the app and start it again.')); throw e; }
  document.documentElement.dataset.skin = S.settings.skin;
  const a = transport(), b = transport(true), s = S.settings;
  const vol = plat.kind === 'ios' ? null : knob({ cls: 'mini', label: 'Volume', min: 0, max: 1, step: 0.01, key: 0.04, def: 0.8, value: s.volume, format: (v) => `${Math.round(v * 100)}%`, onchange: (v) => { eng.setSound({ volume: v, muted: false }); vol.title = `Volume ${Math.round(v * 100)}%`; } });
  if (vol) vol.title = `Volume ${Math.round(s.volume * 100)}%`;
  $.setVol = (v) => { vol?.set(v); eng.setSound({ volume: Math.max(0, Math.min(1, v)), muted: false }); };
  $app.append($.side = h('nav', { class: 'side', 'aria-label': 'Main' }), $.main = h('main', { class: 'main' }), $.qp = h('aside', { class: 'qp', hidden: true, 'aria-label': 'Queue' }),
    h('footer', { class: 'bar' }, $.now = h('div', { class: 'now', onclick: openSheet }), h('div', { class: 'ctl' }, a.bt, a.seek), h('div', { class: 'right' }, meter(), extras(), vol)),
    $.tabs = h('nav', { class: 'tabs', 'aria-label': 'Main' }), $.sheet = h('div', { class: 'sheet' }, h('div', { class: 'row', style: { 'justify-content': 'space-between' } }, btn('down', 'Close player', closeSheet), h('div', { class: 'row', style: { gap: '2px' } }, extras())), $.big = h('div', { class: 'mid' }), h('div', { class: 'low' }, $.bigT = h('div', { class: 'row', style: { 'flex-wrap': 'nowrap' } }), b.seek, b.bt)));
  document.body.append(defs());
  a.state(); b.state(); on('track', track); on('state', states); on('queue', queueView); on('liked', marks); track(); render();
  let prog; on('import', (p) => { if (!p) { prog?.remove(); prog = null; return; } prog ||= h('div', { class: 'toast', role: 'status' }); prog.textContent = `Adding music: ${p.done} of ${p.total}`; if (!prog.isConnected) document.body.append(prog); });
  eng.restore();
  if (plat.kind === 'desktop') { let line = Promise.resolve(); const take = () => { line = line.then(async () => eng.openFiles(await plat.takeOpened())); }; window.vog.onOpened(take); take(); }
  phone.addEventListener('change', () => { closeSheet(); render(); });
  addEventListener('keydown', (e) => { if (e.target.closest('input:not([type=range]),select,dialog') || e.altKey) return; const c = e.ctrlKey || e.metaKey; if (e.key === ' ' && !e.target.closest('button')) eng.toggle(); else if (c && e.key === 'ArrowRight') eng.next(); else if (c && e.key === 'ArrowLeft') eng.prev(); else if (c && e.key === 'ArrowUp') $.setVol(S.settings.volume + 0.05); else if (c && e.key === 'ArrowDown') $.setVol(S.settings.volume - 0.05); else if (c && e.key === 'f') { const i = $.main.querySelector('.top input'); if (!i) return; i.focus(); } else return; e.preventDefault(); });
  let depth = 0, veil; const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (files(e) && !depth++) document.body.append(veil = h('div', { class: 'drop' }, 'Drop to add to your library')); }); addEventListener('dragleave', (e) => { if (files(e) && !--depth) veil?.remove(); }); addEventListener('dragover', (e) => files(e) && e.preventDefault());
  addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); depth = 0; veil?.remove(); plat.addDropped([...e.dataTransfer.files]); });
  if (plat.kind === 'web') navigator.storage?.persist?.();
  if (plat.kind !== 'desktop' || S.settings.autoScan) plat.rescan();
  for (const p of S.podcasts) if (Date.now() - p.checked > 3600e3) refresh(p);
}
boot();
