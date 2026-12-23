// Internet radio (Radio Browser, a free community directory) and podcasts (Apple's public search + RSS feeds).
import { fetchText, kind } from './platform.js';
const HOSTS = ['de1.api.radio-browser.info', 'de2.api.radio-browser.info', 'all.api.radio-browser.info'];
async function radioApi(path) {
  let err;
  for (const h of HOSTS) { try { return JSON.parse(await fetchText(`https://${h}${path}`)); } catch (e) { err = e; } }
  throw err;
}
export async function findStations({ name = '', tag = '' }) {
  const q = new URLSearchParams({ limit: '60', hidebroken: 'true', order: 'clickcount', reverse: 'true' });
  if (name) q.set('name', name); if (tag) q.set('tag', tag);
  const seen = new Set();
  return (await radioApi(`/json/stations/search?${q}`)).filter((s) => (kind === 'ios' || !s.hls) && (s.url_resolved || s.url) && !seen.has(s.url_resolved) && seen.add(s.url_resolved))
    .map((s) => ({ id: s.stationuuid, uuid: s.stationuuid, name: s.name.trim(), url: s.url_resolved || s.url, icon: s.favicon || null, info: [s.country, s.codec, s.bitrate ? `${s.bitrate} kbps` : ''].filter(Boolean).join(' · ') }));
}
export const countClick = (s) => s.uuid && radioApi(`/json/url/${s.uuid}`).catch(() => {});
export async function resolveStream(url) { // .pls and .m3u files only point at the real stream
  if (!/\.(pls|m3u)(\?|$)/i.test(url)) return url;
  const m = /^(?:File\d+=)?(https?:\/\/\S+)/im.exec(await fetchText(url));
  if (!m) throw new Error('That playlist file has no stream in it'); return m[1];
}
export async function findPodcasts(term) {
  const r = JSON.parse(await fetchText(`https://itunes.apple.com/search?media=podcast&limit=30&term=${encodeURIComponent(term)}`));
  return r.results.filter((x) => x.feedUrl).map((x) => ({ url: x.feedUrl, title: x.collectionName, author: x.artistName, art: x.artworkUrl600 || x.artworkUrl100 }));
}
const secs = (s) => { if (!s) return 0; const p = s.trim().split(':').map(Number); return p.some(isNaN) ? 0 : p.reduce((a, b) => a * 60 + b, 0); };
const plain = (html) => (new DOMParser().parseFromString(html || '', 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
export async function loadFeed(url) {
  const doc = new DOMParser().parseFromString((await fetchText(url)).trim(), 'text/xml');
  const ch = doc.querySelector('channel');
  if (!ch || doc.querySelector('parsererror')) throw new Error("That address isn't a podcast feed");
  const kid = (el, name) => [...el.children].find((c) => c.nodeName.toLowerCase() === name);
  const text = (el, name) => kid(el, name)?.textContent.trim() || '';
  const art = kid(ch, 'itunes:image')?.getAttribute('href') || (kid(ch, 'image') && text(kid(ch, 'image'), 'url')) || null;
  const episodes = [...ch.children].filter((c) => c.nodeName === 'item').map((it) => {
    const src = kid(it, 'enclosure')?.getAttribute('url'); if (!src) return null;
    const date = Date.parse(text(it, 'pubdate'));
    return { id: `${url}#${text(it, 'guid') || src}`, title: text(it, 'title') || 'Untitled episode', url: src, date: isNaN(date) ? 0 : date, dur: secs(text(it, 'itunes:duration')), about: plain(text(it, 'description') || text(it, 'itunes:summary')).slice(0, 400) };
  }).filter(Boolean).slice(0, 500);
  if (!episodes.length) throw new Error('That feed has no audio episodes');
  return { id: url, url, title: text(ch, 'title') || url, author: text(ch, 'itunes:author'), about: plain(text(ch, 'description')).slice(0, 500), art, episodes, checked: Date.now() };
}
