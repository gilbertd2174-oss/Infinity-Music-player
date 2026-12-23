// Ribbed skirt knob and colour channel cap fader, drawn from design/hardware in infinity-hybrid.
import { h, svg } from './dom.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const P = (r, a) => { a = (a * Math.PI) / 180; return [60 + r * Math.sin(a), 60 - r * Math.cos(a)]; };
const ln = (r1, r2, a, o) => { const [x1, y1] = P(r1, a), [x2, y2] = P(r2, a); return svg('line', { x1, y1, x2, y2, ...o }); };
export function defs() {
  const st = (o, c, op) => svg('stop', { offset: o, 'stop-color': c, ...(op != null && { 'stop-opacity': op }) });
  return svg('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }, svg('defs', {},
    svg('radialGradient', { id: 'gBlack', cx: '40%', cy: '35%' }, st(0, '#3a3e45'), st(1, '#0c0d10')),
    svg('radialGradient', { id: 'gTop', cx: '40%', cy: '35%' }, st(0, '#4a4f57'), st(1, '#17191d')),
    svg('radialGradient', { id: 'gShine', cx: '35%', cy: '25%' }, st(0, '#fff', 0.45), st(0.6, '#fff', 0))));
}
function wire(el, o, drag) {
  let v = o.value; const { min, max, step, def } = o;
  const set = (n, quiet) => { n = clamp(Math.round(n / step) * step, min, max); v = +n.toFixed(4); el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', o.format(v)); o.draw((v - min) / (max - min), v); if (!quiet) o.onchange(v); };
  Object.entries({ role: 'slider', tabindex: 0, 'aria-label': o.label, 'aria-valuemin': min, 'aria-valuemax': max }).forEach(([k, x]) => el.setAttribute(k, x));
  el.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (d) set(v + d * o.key); else if (e.key === 'Home') set(min); else if (e.key === 'End') set(max); else return; e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener('wheel', (e) => { e.preventDefault(); set(v - Math.sign(e.deltaY) * o.key); }, { passive: false });
  el.addEventListener('dblclick', () => set(def));
  el.addEventListener('pointerdown', (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); let y0 = e.clientY; const v0 = v; let acc = v0;
    const mv = (m) => { acc = clamp(acc + ((y0 - m.clientY) / drag(el)) * (max - min) * (m.shiftKey ? 0.25 : 1), min, max); y0 = m.clientY; set(acc); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
  set(v, true); return { set: (n) => set(n, true) };
}
export function knob(o) {
  const ticks = [], ribs = []; for (let i = 0; i <= 10; i++) ticks.push(ln(46, 52, -135 + i * 27, { class: 'tick', 'stroke-width': 2 }));
  for (let i = 0; i < 48; i++) ribs.push(ln(37, 40, i * 7.5, { stroke: '#000', 'stroke-width': 1.5 }));
  const turn = svg('g', {}, ribs, ln(6, 40, 0, { stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  const face = svg('svg', { viewBox: '0 0 120 120', class: 'knob' }, ticks, svg('circle', { cx: 60, cy: 60, r: 40, fill: 'url(#gBlack)' }), svg('circle', { cx: 60, cy: 60, r: 26, fill: 'url(#gTop)' }), turn);
  const out = h('output', { class: 'val' });
  const root = h('div', { class: 'kn ' + (o.cls || '') }, face, h('span', { class: 'cap-label' }, o.label), out);
  const c = wire(face, { ...o, draw: (f, v) => { turn.setAttribute('transform', `rotate(${-135 + f * 270} 60 60)`); out.textContent = o.format(v); } }, () => 160);
  root.set = c.set; return root;
}
export function fader(o) {
  const cap = svg('g', {}, svg('rect', { x: 40, y: 0, width: 40, height: 28, rx: 4, fill: o.color }), svg('rect', { x: 40, y: 0, width: 40, height: 28, rx: 4, fill: 'url(#gShine)' }), svg('rect', { x: 40, y: 13, width: 40, height: 2, fill: '#fff' }));
  const marks = [0, 0.25, 0.5, 0.75, 1].map((f) => svg('line', { x1: f === 0.5 ? 24 : 28, x2: 34, y1: 34 + f * 172, y2: 34 + f * 172, class: 'tick', 'stroke-width': f === 0.5 ? 2.5 : 1.5 }));
  const face = svg('svg', { viewBox: '16 16 72 208', class: 'fader' }, svg('rect', { x: 56, y: 20, width: 8, height: 200, rx: 4, fill: '#07090b' }), marks, cap);
  const out = h('output', { class: 'val' });
  const root = h('div', { class: 'fd' }, out, face, h('span', { class: 'cap-label' }, o.short));
  const c = wire(face, { ...o, draw: (f, v) => { cap.setAttribute('transform', `translate(0 ${20 + (1 - f) * 172})`); out.textContent = o.format(v); } }, (e) => (e.getBoundingClientRect().height * 172) / 208);
  root.set = c.set; return root;
}
