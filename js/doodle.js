// Hand-drawn shapes for the interface. Put data-pen="ring|box|fill|under|strike" (pen) or data-cut (paper cut-out with
// a printed shadow) on an element and it gets its drawing, redrawn whenever its size changes.
const J = a => (Math.random() - .5) * a, NS = 'http://www.w3.org/2000/svg', f = n => n.toFixed(1);
export const smooth = P => { let d = `M${f(P[0][0])} ${f(P[0][1])}`; for (let i = 1; i < P.length - 1; i++) d += `Q${f(P[i][0])} ${f(P[i][1])} ${f((P[i][0] + P[i + 1][0]) / 2)} ${f((P[i][1] + P[i + 1][1]) / 2)}`; const e = P[P.length - 1]; return d + `L${f(e[0])} ${f(e[1])}`; };
export const ring = (w, h, turns = 1.12, pad = 5, wob = 4) => { const P = [], n = Math.round(16 * turns), a0 = -2 + J(.5), dx = J(wob), dy = J(wob); for (let i = 0; i <= n; i++) { const a = a0 + i / 16 * 6.283, k = 1 + J(.035) + i / n * .035; P.push([w / 2 + dx * i / n + Math.cos(a) * (w / 2 + pad) * k, h / 2 + dy * i / n + Math.sin(a) * (h / 2 + pad) * k]); } return smooth(P); };
const line = (x0, y0, x1, y1, wob = 2.4) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 60)), P = []; for (let i = 0; i <= n; i++) P.push([x0 + (x1 - x0) * i / n + J(wob), y0 + (y1 - y0) * i / n + J(wob)]); return smooth(P); };
const PEN = {
  ring: (w, h) => ring(w, h), under: (w, h) => line(-2, h + 1, w + 4, h - 1 + J(3)), strike: (w, h) => line(-6, h * .62, w + 6, h * .42),
  box: (w, h) => line(-5 + J(3), J(3), w + 5 + J(4), J(3)) + line(w + J(3), -5, w + J(3), h + 5) + line(w + 5 + J(3), h + J(3), -5, h + J(3)) + line(J(3), h + 5, J(3), -6),
  fill: (w, h) => { const P = [], s = 7; for (let x = -h * .22, i = 0; x < w + h * .22; x += s, i++) { const u = i % 2; P.push([Math.max(1, Math.min(w - 1, x + (u ? h * .2 : -h * .2))) + J(3), u ? 3 + J(5) : h - 3 + J(5)]); } return P.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join(''); },
};
const cut = (w, h) => { const P = [], side = (x0, y0, x1, y1) => { const n = 1 + Math.round(Math.hypot(x1 - x0, y1 - y0) / 130); for (let i = 0; i < n; i++) P.push([x0 + (x1 - x0) * i / n + J(i ? 4 : 5), y0 + (y1 - y0) * i / n + J(i ? 4 : 5)]); }; side(0, 0, w, 0); side(w, 0, w, h); side(w, h, 0, h); side(0, h, 0, 0); return 'M' + P.map(p => p.map(f).join(' ')).join('L') + 'Z'; };
let uid = 0;
function draw(el) {
  const w = el.offsetWidth, h = el.offsetHeight; if (!w || !h || el._w === w && el._h === h) return; el._w = w; el._h = h; el._svg?.remove();
  const s = el._svg = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', el.dataset.pen ? 'pen ' + el.dataset.pen : 'cut');
  if (el.dataset.pen) { const k = PEN[el.dataset.pen]; s.innerHTML = [0, 1, 2].map(() => `<path d="${k(w, h)}"/>`).join('') + (el.dataset.pen === 'fill' ? `<path class="core" d="M${f(h * .1 + 5)} ${f(8 + J(2))}L${f(w - 6)} ${f(6 + J(2))}L${f(w - h * .1 - 5)} ${f(h - 8 + J(2))}L6 ${f(h - 6 + J(2))}Z"/>` : ''); }
  else { const d = cut(w, h), id = 'h' + uid++; s.innerHTML = `<defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="5"/></pattern></defs><path class="sh" fill="url(#${id})" d="${d}" transform="translate(6 7)"/><path class="pa" d="${d}"/>`; }
  el.prepend(s);
}
const ro = new ResizeObserver(l => l.forEach(e => draw(e.target)));
export function doodle(root = document) { root.querySelectorAll('[data-pen],[data-cut]').forEach(el => { if (el._on) return; el._on = true; ro.observe(el); }); }
