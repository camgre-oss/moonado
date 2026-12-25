// Models assembled from simple shapes, one merged geometry per type, each part with its own ink.
import * as T from './vendor/three.js';
import { INK } from './print.js';

// Merges the parts of a model into one geometry with two halves. First the shape itself, `ink` says which ink
// each part is printed with; then the same shape turned inside out (ink 9), which the shader swells a little: the outline. Black parts are their own outline.
function merge(parts) {
  const gs = parts.map(([geo, ink, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...pos), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...scl))); g.computeVertexNormals();
    const P = g.attributes.position.array, F = g.attributes.normal.array, n = P.length / 3, at = new Map(), N = new Float32Array(n * 3), S = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`; (at.get(k) || at.set(k, []).get(k)).push(i); }
    for (const l of at.values()) for (const i of l) { for (const j of l) { const d = F[i * 3] * F[j * 3] + F[i * 3 + 1] * F[j * 3 + 1] + F[i * 3 + 2] * F[j * 3 + 2]; for (let k = 0; k < 3; k++) { S[i * 3 + k] += F[j * 3 + k]; if (d > .6) N[i * 3 + k] += F[j * 3 + k]; } } for (const A of [N, S]) { const m = Math.hypot(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) A[i * 3 + k] /= m; } }
    return { P, N, S, ink: INK[ink] };
  });
  const count = l => l.reduce((a, g) => a + g.P.length / 3, 0), rim = gs.filter(g => g.ink !== INK.k), n = count(gs), all = n + count(rim), P = new Float32Array(all * 3), N = new Float32Array(all * 3), C = new Float32Array(all).fill(9); let i = 0;
  for (const g of gs) { P.set(g.P, i * 3); N.set(g.N, i * 3); C.fill(g.ink, i, i += g.P.length / 3); }
  for (const g of rim) { for (let v = 0, m = g.P.length / 3; v < m; v++) { const w = (i + (v % 3 ? v - v % 3 + 3 - v % 3 : v)) * 3; for (let k = 0; k < 3; k++) { P[w + k] = g.P[v * 3 + k]; N[w + k] = g.S[v * 3 + k]; } } i += g.P.length / 3; }
  const g = new T.BufferGeometry(); for (const [k, a, d] of [['position', P, 3], ['normal', N, 3], ['ink', C, 1]]) g.setAttribute(k, new T.BufferAttribute(a, d)); g.fill = n; return weld(g, gs);
}
// Same triangles, but every corner is computed once. `shade` lists the triangles that cast a shadow: all but the window panes (12 corners), which lie flat on their wall.
function weld(g, parts) {
  const A = ['position', 'normal', 'ink'].map(k => g.attributes[k]), all = A[0].count, seen = new Map(), at = new Map(), ix = new Uint16Array(all), from = [], flat = new Uint16Array(g.fill), pts = [];
  for (let i = 0; i < all; i++) {
    const p = `${Math.round(A[0].getX(i) * 2000)},${Math.round(A[0].getY(i) * 2000)},${Math.round(A[0].getZ(i) * 2000)}`, k = `${p},${Math.round(A[1].getX(i) * 200)},${Math.round(A[1].getY(i) * 200)},${Math.round(A[1].getZ(i) * 200)},${A[2].getX(i)}`;
    let n = seen.get(k); if (n === undefined) { seen.set(k, n = from.length); from.push(i); } ix[i] = n;
    if (i < g.fill) { let q = at.get(p); if (q === undefined) { at.set(p, q = pts.length / 3); pts.push(A[0].getX(i), A[0].getY(i), A[0].getZ(i)); } flat[i] = q; }
  }
  const o = new T.BufferGeometry(); ['position', 'normal', 'ink'].forEach((k, j) => { const s = A[j].itemSize, a = new Float32Array(from.length * s); from.forEach((v, n) => { for (let c = 0; c < s; c++) a[n * s + c] = A[j].array[v * s + c]; }); o.setAttribute(k, new T.BufferAttribute(a, s)); });
  o.setIndex(new T.BufferAttribute(ix, 1)); o.fill = g.fill; const s = []; let i = 0; for (const p of parts) { const n = p.P.length / 3; if (n !== 12) for (let v = i; v < i + n; v++) s.push(flat[v]); i += n; }
  o.shade = new T.BufferGeometry(); o.shade.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); o.shade.setIndex(s); return o;
}
const B = (w, h, d) => new T.BoxGeometry(w, h, d);
const Y = (a, b, h, s = 8) => new T.CylinderGeometry(a, b, h, s);
const K = (r, h, s = 8) => new T.ConeGeometry(r, h, s);
const I = (r, d = 0) => new T.IcosahedronGeometry(r, d);
const S = (r, a = 8, b = 6) => new T.SphereGeometry(r, a, b);
// Flat ring, facing +z or -z.
const ring = (a, b, front) => { const g = new T.RingGeometry(b, a, 10, 1); if (!front) g.rotateY(Math.PI); return g; };
// Gable roof: a triangular prism along x.
const roof = (w, h, d) => {
  const g = new T.BufferGeometry(), x = w / 2, z = d / 2;
  const v = [[-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0], [x, 0, -z], [-x, 0, -z]];
  const f = [0, 1, 2, 0, 2, 3, 4, 5, 3, 4, 3, 2, 1, 4, 2, 5, 0, 3];
  g.setAttribute('position', new T.Float32BufferAttribute(f.flatMap(i => v[i]), 3)); return g;
};
// Two window panes, one on each side of a building: 4 triangles instead of the 12 of a box.
const panes = (w, h, d, turn) => {
  const g = new T.BufferGeometry(), x = w / 2, y = h / 2, z = d / 2, f = [[-x, -y, z], [x, -y, z], [x, y, z], [-x, -y, z], [x, y, z], [-x, y, z], [x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, -y, -z], [-x, y, -z], [x, y, -z]];
  g.setAttribute('position', new T.Float32BufferAttribute(f.flatMap(([a, b, c]) => turn ? [c, b, -a] : [a, b, c]), 3)); return g;
};
const legs = (c, x, z, h, w = .28) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [B(w, h, w), c, [a * x, h / 2, b * z]]);
const windows = (out, w, d, y0, y1, nx, ny, c, c2) => {
  for (let j = 0; j < ny; j++) { const y = y0 + (y1 - y0) * (ny > 1 ? j / (ny - 1) : .5);
    for (let i = 0; i < nx; i++) { const x = (i - (nx - 1) / 2) * (w / nx), z = (i - (nx - 1) / 2) * (d / nx), cc = (i * 7 + j * 5) % 4 ? c : c2;
      out.push([panes(w / nx * .56, (y1 - y0) / ny * .62, d + .16), cc, [x, y, 0]], [panes(d / nx * .56, (y1 - y0) / ny * .62, w + .16, true), cc, [0, y, z]]); } }
  return out;
};
// Inks: p paper, k black, w white, r red, y yellow, t one of the above, chosen per object (TINTS).
const eyes = (x, y, z, r = .1) => [[I(r), 'k', [x, y, z]], [I(r), 'k', [x, y, -z]]];
const wheel = (r, w, x, y, z) => [Y(r, r, w, 9), 'k', [x, y, z], [1.571, 0, 0]];

export const MODELS = {
  chicken: () => [[S(.52, 8, 5), 'w', [0, .66, 0], [0, 0, 0], [1.25, 1, .95]], [S(.33, 7, 5), 'w', [.5, 1.24, 0]], [B(.34, .3, .12), 'r', [.48, 1.62, 0], [0, 0, -.15]], [K(.15, .4, 4), 'y', [.93, 1.2, 0], [0, 0, -1.57]], [K(.36, .8, 4), 'w', [-.66, 1, 0], [0, 0, .7]], [B(.1, .34, .1), 'k', [0, .14, .18]], [B(.1, .34, .1), 'k', [0, .14, -.18]], ...eyes(.66, 1.32, .24, .075)],
  pumpkin: () => [[S(.66, 9, 5), 'y', [0, .52, 0], [0, 0, 0], [1.08, .82, 1.08]], [Y(.08, .14, .4, 5), 'k', [0, 1.14, 0], [.2, 0, .25]]],
  hay: () => [[Y(.85, .85, 1.35, 12), 'y', [0, .84, 0], [1.571, 0, 0]], ...[-.69, .69].flatMap((z, i) => [[ring(.5, .38, i), 'k', [0, .84, z]], [ring(.15, 0, i), 'k', [0, .84, z]]])],
  bush: () => [[S(.82, 8, 5), 'y', [0, .6, 0], [0, 0, 0], [1.05, .82, 1]], [S(.58, 7, 4), 'y', [.7, .44, .25]], [S(.54, 7, 4), 'y', [-.68, .42, -.15]]],
  fence: () => [[B(.24, 1.3, .2), 'w', [-.9, .65, 0]], [B(.24, 1.3, .2), 'w', [.9, .65, 0]], [B(2.7, .24, .12), 'w', [0, .86, 0]], [B(2.7, .24, .12), 'w', [0, .42, 0]]],
  scarecrow: () => [[B(.18, 2.6, .18), 'k', [0, 1.3, 0]], [B(2.3, .16, .16), 'k', [0, 1.9, 0]], [B(.95, 1.15, .5), 'r', [0, 1.6, 0]], [B(1.8, .42, .4), 'r', [0, 1.9, 0]], [I(.42, 1), 'w', [0, 2.5, 0]], [Y(.8, .8, .1, 10), 'y', [0, 2.78, 0], [.1, 0, .1]], [K(.42, .8, 8), 'y', [0, 3.15, 0], [.1, 0, .1]], ...eyes(.14, 2.52, .38, .07).map(([g, c]) => [g, c, [c ? .15 : 0, 2.52, .4]]).slice(0, 1), [I(.07), 'k', [-.15, 2.52, .4]]],
  mailbox: () => [[B(.18, 1, .18), 'k', [0, .5, 0]], [B(1, .42, .6), 'r', [0, 1.2, 0]], [Y(.3, .3, 1, 12), 'r', [0, 1.41, 0], [0, 0, 1.571]], [B(.05, .1, .4), 'k', [.51, 1.4, 0]], [B(.05, .26, .34), 'w', [.51, 1.16, 0]], [B(.1, .62, .1), 'k', [-.2, 1.72, .33]], [B(.34, .24, .08), 'y', [-.06, 1.94, .33]]],
  hydrant: () => [[Y(.46, .5, .16, 10), 'k', [0, .08, 0]], [Y(.27, .31, .95, 10), 'r', [0, .6, 0]], [Y(.39, .39, .1, 10), 'w', [0, 1.02, 0]], [S(.31, 10, 6), 'r', [0, 1.08, 0]], [Y(.1, .12, .22, 6), 'k', [0, 1.45, 0]], [Y(.17, .17, 1.14, 8), 'r', [0, .74, 0], [1.571, 0, 0]], [Y(.2, .2, .12, 8), 'k', [0, .74, .56], [1.571, 0, 0]], [Y(.2, .2, .12, 8), 'k', [0, .74, -.56], [1.571, 0, 0]], [Y(.2, .2, .3, 9), 'w', [.36, .66, 0], [0, 0, 1.571]]],
  sheep: () => [[I(.9, 1), 'w', [0, 1.2, 0], [0, 0, 0], [1.25, .98, 1]], [S(.45, 6, 4), 'w', [.72, 1.92, 0]], [S(.4, 6, 4), 'w', [-.85, 1.5, .3]], ...legs('k', .5, .34, .62, .24), [B(.62, .66, .56), 'k', [1.18, 1.5, 0]], [I(.12), 'w', [1.45, 1.66, .25]], [I(.12), 'w', [1.45, 1.66, -.25]]],
  pig: () => [[I(.86, 1), 'w', [0, 1.02, 0], [0, 0, 0], [1.3, .9, .95]], ...legs('k', .55, .3, .5, .26), [I(.55, 1), 'w', [.95, 1.35, 0]], [Y(.27, .3, .34, 9), 'r', [1.46, 1.28, 0], [0, 0, 1.571]], [K(.2, .42, 4), 'r', [.88, 1.95, .3], [.25, 0, 0]], [K(.2, .42, 4), 'r', [.88, 1.95, -.3], [-.25, 0, 0]], ...eyes(1.32, 1.56, .3, .075), [Y(.3, .3, .1, 8), 'k', [-.35, 1.5, .5], [1.1, 0, 0]]],
  cow: () => [[B(2.3, 1.2, 1.15), 'w', [0, 1.45, 0]], ...legs('w', .85, .38, .9, .32), ...legs('k', .85, .38, .2, .36), [B(.85, .85, 1.22), 'k', [-.5, 1.72, 0]], [B(.55, .6, 1.2), 'k', [.62, 1.3, 0]], [B(.95, .95, .86), 'w', [1.55, 2.05, 0]], [B(.42, .55, .92), 'p', [1.98, 1.84, 0]], [B(.44, .12, .5), 'k', [1.99, 1.94, 0]], [B(.24, .26, 1.5), 'k', [1.32, 2.36, 0]], [K(.13, .5, 5), 'y', [1.4, 2.72, .32], [.3, 0, 0]], [K(.13, .5, 5), 'y', [1.4, 2.72, -.32], [-.3, 0, 0]], [B(.13, .22, .9), 'k', [1.82, 2.28, 0]], [B(.12, .95, .12), 'k', [-1.24, 1.4, 0], [0, 0, -.3]], [I(.34), 'p', [-.42, .84, 0]]],
  mayor: () => [[B(.36, 1.1, .4), 'k', [-.26, .55, 0]], [B(.36, 1.1, .4), 'k', [.26, .55, 0]], [Y(.5, .7, 1.35, 9), 'k', [0, 1.7, 0]], [B(.56, 1.05, .2), 'w', [0, 1.8, .5]], [B(.24, 1.5, .16), 'r', [0, 1.78, .64], [0, 0, .62]], ...[-1, 1].flatMap(s => [[B(.28, 1.2, .3), 'k', [s * .82, 2.45, 0], [0, 0, s * -.62]], [I(.2), 'w', [s * 1.22, 3.02, 0]]]), [I(.5, 1), 'w', [0, 2.8, 0]], [S(.13, 6, 4), 'r', [0, 2.76, .52]], [B(.62, .14, .14), 'k', [0, 2.58, .46]], [I(.075), 'k', [-.19, 2.93, .46]], [I(.075), 'k', [.19, 2.93, .46]], [Y(.72, .72, .1, 12), 'k', [0, 3.16, 0]], [Y(.46, .44, .8, 12), 'k', [0, 3.6, 0]], [Y(.48, .48, .18, 12), 'r', [0, 3.3, 0]]],
  tree: () => [[Y(.24, .4, 2, 7), 'k', [0, 1, 0]], [S(1.6, 9, 6), 'y', [0, 3.1, 0]], [S(1.15, 7, 5), 'y', [.75, 4.2, .3]], [S(1.05, 7, 5), 'y', [-.9, 3.6, -.4]]],
  lamp: () => [[Y(.12, .18, 5.4, 6), 'k', [0, 2.7, 0]], [B(1.5, .18, .18), 'k', [.65, 5.38, 0]], [K(.5, .55, 8), 'y', [1.3, 5.1, 0]]],
  tractor: () => [[B(2.6, 1.15, 1.3), 'r', [.4, 1.55, 0]], [B(1.2, 1.4, 1.35), 'w', [-.85, 2.55, 0]], [B(1.55, .24, 1.7), 'r', [-.85, 3.35, 0]], ...[-1, 1].flatMap(z => [wheel(1.15, .55, -.9, 1.15, z), [Y(.5, .5, .6, 8), 'y', [-.9, 1.15, z], [1.571, 0, 0]], wheel(.62, .45, 1.3, .62, z)]), [Y(.12, .12, 1.2, 6), 'k', [1.1, 2.6, .3]], [B(.1, .8, .9), 'k', [1.72, 1.55, 0]]],
  car: () => [[B(4.4, .95, 2), 't', [0, .95, 0]], [B(2.4, .9, 1.7), 't', [-.2, 1.75, 0]], [B(2, .52, 1.78), 'k', [-.2, 1.75, 0]], [B(2.48, .52, 1.4), 'k', [-.2, 1.75, 0]], ...[[-1.4, .95], [1.4, .95], [-1.4, -.95], [1.4, -.95]].map(([x, z]) => wheel(.5, .34, x, .5, z)), [B(.14, .3, 1.7), 'w', [2.2, 1.05, 0]], [B(4.5, .16, 2.06), 'k', [0, .58, 0]]],
  bus: () => [[B(8, 2.7, 2.5), 'y', [0, 2, 0]], [B(7.2, .95, 2.58), 'k', [-.1, 2.6, 0]], [B(8.08, .95, 2.1), 'k', [0, 2.5, 0]], [B(8.08, .2, 2.58), 'k', [0, 1.4, 0]], ...[[-2.6, 1.1], [2.6, 1.1], [-2.6, -1.1], [2.6, -1.1]].map(([x, z]) => wheel(.65, .5, x, .65, z))],
  billboard: () => [[Y(.2, .2, 4, 6), 'k', [-1.6, 2, 0]], [Y(.2, .2, 4, 6), 'k', [1.6, 2, 0]], [B(5.6, 3, .3), 'w', [0, 4.7, 0]], [B(2.2, 2.2, .36), 'r', [-1.35, 4.7, 0]], [B(2.2, .5, .36), 'k', [1.3, 5.4, 0]], [B(2.2, .22, .36), 'k', [1.3, 4.7, 0]], [B(2.2, .22, .36), 'k', [1.3, 4.25, 0]], [B(1.5, .22, .36), 'k', [.95, 3.8, 0]]],
  house: () => [[B(7.4, 4, 6), 't', [0, 2, 0]], [roof(8.8, 3.2, 7.8), 'r', [0, 4, 0]], [B(1.4, 2.5, .24), 'k', [0, 1.25, 3.02]], ...[[-2.4, 3.02], [2.4, 3.02], [-2.4, -3.02], [2.4, -3.02]].flatMap(([x, z]) => [[B(1.6, 1.5, .22), 'k', [x, 2.2, z]], [B(1.2, .14, .3), 't', [x, 2.2, z]], [B(.14, 1.2, .3), 't', [x, 2.2, z]]]), [B(.22, 1.4, 1.6), 'k', [3.72, 2.2, 0]], [B(.22, 1.4, 1.6), 'k', [-3.72, 2.2, 0]], [B(1.05, 2.4, 1.05), 'w', [2.2, 6.4, -1.2]], [B(1.3, .4, 1.3), 'k', [2.2, 7.6, -1.2]]],
  silo: () => [[Y(2.1, 2.1, 10, 14), 'w', [0, 5, 0]], [S(2.14, 14, 7), 'r', [0, 10, 0], [0, 0, 0], [1, .85, 1]], ...[2.4, 4.9, 7.4].map(y => [Y(2.18, 2.18, .3, 14), 'k', [0, y, 0]]), [B(.6, 9.4, .24), 'k', [0, 4.8, 2.12]]],
  windmill: () => [[Y(1.5, 2.5, 9, 8), 'w', [0, 4.5, 0]], [K(2.1, 2.6, 8), 'r', [0, 10.2, 0]], [B(1.1, 2.1, .4), 'k', [0, 1.05, 2.25], [-.1, 0, 0]], [Y(.36, .36, 1.4, 6), 'k', [0, 8.4, 2], [1.571, 0, 0]], ...[0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + .5; return [B(1.15, 5.6, .2), i % 2 ? 'r' : 'w', [Math.sin(a) * -3.1, 8.4 + Math.cos(a) * 3.1, 2.6], [0, 0, a]]; })],
  barn: () => [[B(11, 5, 8), 'r', [0, 2.5, 0]], [roof(12.2, 4.2, 9.8), 'k', [0, 5, 0]], [B(3.8, 3.9, .24), 'w', [0, 1.95, 4.02]], [B(3.1, 3.3, .3), 'r', [0, 1.75, 4.03]], [B(.34, 4.4, .36), 'w', [0, 1.75, 4.03], [0, 0, .75]], [B(.34, 4.4, .36), 'w', [0, 1.75, 4.03], [0, 0, -.75]], [B(.3, 2, 2), 'w', [5.55, 4.4, 0]], [B(.36, 1.4, 1.4), 'k', [5.55, 4.4, 0]]],
  shop: () => windows([[B(11, 7, 7.6), 't', [0, 3.5, 0]], [B(11.8, .8, 8.4), 'k', [0, 7.3, 0]], [B(10, 2.1, .24), 'k', [0, 1.5, 3.84]], ...[...Array(7)].map((_, i) => [B(1.52, .3, 2.1), i % 2 ? 'w' : 'r', [(i - 3) * 1.52, 3.1, 4.7], [.35, 0, 0]])], 11, 7.6, 5, 5.7, 4, 1, 'k', 'y'),
  church: () => [[B(7, 6, 12), 'w', [0, 3, -1]], [roof(13.4, 4.4, 8.6), 'k', [0, 6, -1], [0, 1.571, 0]], [B(4, 11, 4), 'w', [0, 5.5, 6]], [K(3.4, 7.6, 4), 'r', [0, 14.8, 6], [0, .785, 0]], [B(.36, 2.4, .36), 'y', [0, 19.2, 6]], [B(1.5, .36, .36), 'y', [0, 19.4, 6]], [B(1.9, 3.2, .24), 'k', [0, 1.6, 8.05]], [B(1.5, 2.2, 4.2), 'k', [0, 8.6, 6]], ...[-4, -1, 2].map(z => [B(7.2, 2.8, 1.1), 'k', [0, 3.3, z - 1]])],
  watertower: () => [...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [Y(.26, .36, 10, 6), 'k', [a * 2, 5, b * 2]]), [B(4.6, .3, .3), 'k', [0, 5, 2]], [B(4.6, .3, .3), 'k', [0, 5, -2]], [B(.3, .3, 4.6), 'k', [2, 5, 0]], [B(.3, .3, 4.6), 'k', [-2, 5, 0]], [Y(3.7, 3.5, 4.8, 14), 'w', [0, 12, 0]], [Y(3.78, 3.78, 1.5, 14), 'r', [0, 12.4, 0]], [K(4.3, 2.6, 14), 'k', [0, 15.6, 0]]],
  apartment: () => windows([[B(13, 24, 12), 't', [0, 12, 0]], [B(13.9, 1.2, 12.9), 'k', [0, 24.3, 0]], [B(4, 2.6, 4), 'w', [2.5, 26, 1]], [B(3.4, 3.4, 12.4), 'k', [0, 1.7, 0]]], 13, 12, 5, 21.8, 4, 6, 'k', 'y'),
  ferris: () => [[new T.TorusGeometry(10, .5, 6, 26), 'r', [0, 13, 0]], ...[0, 1, 2, 3, 4, 5].map(i => [B(.3, 20, .3), 'k', [0, 13, 0], [0, 0, i * Math.PI / 6]]), ...[...Array(12)].map((_, i) => { const a = i * Math.PI / 6; return [B(2.4, 2.2, 2.4), ['r', 'y', 'w'][i % 3], [Math.cos(a) * 10, 12 + Math.sin(a) * 10, 0]]; }), ...[-1.6, 1.6].flatMap(z => [[B(.7, 14, .7), 'k', [-3, 6.5, z], [0, 0, -.44]], [B(.7, 14, .7), 'k', [3, 6.5, z], [0, 0, .44]]]), [Y(1.3, 1.3, 4, 10), 'y', [0, 13, 0], [1.571, 0, 0]], [B(12, .9, 7), 'w', [0, .45, 0]]],
  ufo: () => [[S(3.8, 16, 8), 'w', [0, 9, 0], [0, 0, 0], [1, .28, 1]], [S(1.8, 12, 8), 'y', [0, 9.7, 0], [0, 0, 0], [1, .95, 1]], ...[...Array(8)].map((_, i) => [S(.36, 6, 4), i % 2 ? 'r' : 'k', [Math.cos(i * .785) * 3.1, 8.6, Math.sin(i * .785) * 3.1]]), [Y(3.86, 3.86, .3, 16), 'k', [0, 9, 0]]],
  skyscraper: () => windows([[B(17, 54, 16), 't', [0, 27, 0]], [B(12.5, 14, 12), 't', [0, 60, 0]], [B(7, 6, 7), 'k', [0, 70, 0]], [Y(.3, .5, 12, 6), 'r', [0, 79, 0]], [B(17.5, 5, 16.5), 'k', [0, 2.5, 0]], [B(17.9, 1.2, 16.9), 'k', [0, 54, 0]]], 17, 16, 9, 50, 4, 9, 'k', 'y'),
  rocket: () => [[Y(3, 3, 26, 14), 'w', [0, 19, 0]], [K(3, 9, 14), 'r', [0, 36.5, 0]], [Y(3.08, 3.08, 3, 14), 'r', [0, 24, 0]], [Y(3.08, 3.08, 2, 14), 'k', [0, 12, 0]], [Y(1.5, 2.6, 4, 10), 'k', [0, 5, 0]], ...[0, 1, 2, 3].map(i => [B(.6, 9, 4.4), 'r', [Math.sin(i * 1.571) * 4, 7.5, Math.cos(i * 1.571) * 4], [0, i * 1.571, 0]]), [Y(1.3, 1.3, .5, 12), 'k', [0, 29, 2.9], [1.571, 0, 0]], [B(3, 34, 3), 'y', [-9, 17, 0]], [B(6, .9, 1.5), 'k', [-5.5, 27, 0]], [B(6, .9, 1.5), 'k', [-5.5, 15, 0]], [Y(11, 12, 1.6, 16), 'w', [-2, .8, 0]]],
};
export const buildGeometry = id => merge(MODELS[id]());

// Ink of the 't' parts, picked per object: 1 white, 2 red, 3 yellow, 4 black.
export const TINTS = { car: [2, 3, 1, 2, 3, 1], house: [1, 1, 3, 1], shop: [1, 3, 1], apartment: [1, 3, 2, 1], skyscraper: [1, 1, 3, 2] };
