// Small DOM helpers. Text always goes in as text, never as HTML, because tags and feeds come from outside.
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false)); return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids.flat().filter(Boolean)); return e; }
const P = {
  play: ['f', 'M8 5.5v13l11-6.5z'], pause: ['f', 'M7 5h3.6v14H7zM13.4 5H17v14h-3.600z'], next: ['f', 'M6 6l9 6-9 6zM16 6h2.200v12H16z'], prev: ['f', 'M18 6l-9 6 9 6zM5.800 6H8v12H5.800z'],
  home: 'M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z', music: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z', disc: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM14.500 12a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.8-3.700 3.800-5.500 7.500-5.500s6.700 1.800 7.500 5.500', radio: 'M4 9h16v11H4zM7 9l10-5M9.500 14.500a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0M13 13h4M13 16h4',
  mic: 'M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4', heart: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z', list: 'M4 6h16M4 12h16M4 18h10',
  sliders: 'M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M4 12h4M10 8h4M16 15h4', plus: 'M12 5v14M5 12h14', search: 'M16 10.500a5.500 5.500 0 1 1-11 0 5.500 5.500 0 0 1 11 0zM15 15l5 5', more: ['f', 'M5 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM19 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z'],
  shuffle: 'M3 7h3.500c5 0 5.500 10 11 10H21M3 17h3.500c1.600 0 2.700-1 3.600-2.400M13.500 9.200C14.500 7.900 15.700 7 17.500 7H21M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500', repeat: 'M4 12V9.500A2.500 2.500 0 0 1 6.500 7H19M16.500 4.500L19 7l-2.500 2.500M20 12v2.500a2.500 2.500 0 0 1-2.500 2.500H5M7.500 14.500L5 17l2.500 2.500',
  queue: 'M4 6h16M4 11h16M4 16h8M16 14.500v5l4-2.500z', back: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7', moon: 'M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z', back15: 'M5 12a7 7 0 1 0 2.300-5.200M7.500 3v4h4', fwd30: 'M19 12a7 7 0 1 1-2.300-5.200M16.500 3v4h-4', close: 'M6 6l12 12M18 6L6 18', folder: 'M3.500 6h6l2 2.500h9V19h-17z', refresh: 'M19 12a7 7 0 1 1-2.300-5.200M17 3v4h-4', check: 'M5 12.500l4.500 4.500L19 7',
};
export function icon(name, fill) { const p = P[name], f = Array.isArray(p); return svg('svg', { viewBox: '0 0 24 24', class: 'ic' + (f || fill ? ' fill' : ''), 'aria-hidden': 'true' }, svg('path', { d: f ? p[1] : p })); }
export const btn = (ic, label, onclick, cls = '') => h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onclick }, icon(ic));
export const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return hh ? `${hh}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const long = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`; };
export const count = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
