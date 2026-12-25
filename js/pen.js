// Pen lines in the world. Every line is a list of straight bits kept in a ring buffer on the GPU; the shader gives
// them a width in pixels, draws them on at the right moment, dries them and makes them tremble. Written once, never updated.
import * as T from './vendor/three.js';
import { shader } from './print.js';

export const DRY = 0, WET = 1, FLASH = 2; // stays thin · trail of the storm: thick while the ink is wet · drawn and gone
const vert = `attribute vec4 aA,aB;attribute vec3 aS;varying float vI;
float h(float t){return fract(sin(t*127.1+uBoil*3.7)*43758.5)-.5;}
void main(){
  vec4 A=projectionMatrix*viewMatrix*vec4(aA.xyz,1.),B=projectionMatrix*viewMatrix*vec4(aB.xyz,1.);float e=position.x,t0=aA.w,t1=aB.w,k=aS.z;vI=1.;
  if(uTime<t0||A.w<.6||B.w<.6||aS.x<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
  float grow=clamp((uTime-t0)/max(t1-t0,1e-4),0.,1.),age=uTime-t1,w=aS.x;
  if(k>.5&&k<1.5){float wet=t0<uDryInk?0.:1.-smoothstep(aS.y*.55,aS.y,age);w=mix(1.5,w,wet);vI=wet;}
  if(k>1.5)w*=1.-smoothstep(aS.y,aS.y+.35,age);
  vec2 a=A.xy/A.w*uRes*.5,b=B.xy/B.w*uRes*.5;float shake=k<.5?.0:1.6*uPx;a+=vec2(h(t0),h(t0+7.))*shake;b+=vec2(h(t1),h(t1+7.))*shake;
  b=mix(a,b,grow);vec2 d=b-a;float L=length(d);d=L>.01?d/L:vec2(1.,0.);w*=uPx*.5;
  vec2 p=mix(a,b,e)+vec2(-d.y,d.x)*position.y*w+d*(e*2.-1.)*w*.7;float W=mix(A.w,B.w,e*grow),z=mix(A.z,B.z,e*grow);
  gl_Position=vec4(p*2./uRes*W,z-.0006*W,W);
}`;
export class PenLines {
  constructor(scene, cap, order = 3) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
    const at = n => { const a = new T.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(T.DynamicDrawUsage); return a; };
    this.cap = cap; this.i = 0; this.at = { aA: at(4), aB: at(4), aS: at(3) }; for (const k in this.at) g.setAttribute(k, this.at[k]); g.instanceCount = 0; this.g = g;
    this.mesh = new T.Mesh(g, shader(vert, 'varying float vI;void main(){gl_FragColor=vec4(uPen,1.);}', {}, { side: T.DoubleSide, depthWrite: false, transparent: true })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  clear() { this.i = 0; this.g.instanceCount = 0; }
  bit(x0, y0, z0, t0, x1, y1, z1, t1, w, life = 1e9, kind = DRY) {
    const i = this.i++ % this.cap, { aA, aB, aS } = this.at; aA.array.set([x0, y0, z0, t0], i * 4); aB.array.set([x1, y1, z1, t1], i * 4); aS.array.set([w, life, kind], i * 3);
    for (const a of [aA, aB, aS]) { a.addUpdateRange(i * a.itemSize, a.itemSize); a.needsUpdate = true; } this.g.instanceCount = Math.min(this.i, this.cap);
  }
  // Draws a polyline [[x, z], …] over `dur` seconds starting at `t`.
  line(pts, y, t, dur, w, life, kind = FLASH) {
    let L = 0; const D = [0]; for (let i = 1; i < pts.length; i++) D.push(L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); if (!L) return;
    for (let i = 1; i < pts.length; i++) this.bit(pts[i - 1][0], y, pts[i - 1][1], t + dur * D[i - 1] / L, pts[i][0], y, pts[i][1], t + dur * D[i] / L, w, life, kind);
  }
}
// Fills a polygon the way anybody does with a pen: one zigzag from side to side.
export function zigzag(poly, rows = 13, ang = -.6) {
  const c = Math.cos(ang), s = Math.sin(ang), P = poly.map(([x, z]) => [x * c + z * s, z * c - x * s]); let lo = 1e9, hi = -1e9; for (const [, v] of P) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = [], step = (hi - lo) / rows; let flip = false;
  for (let v = lo + step * .5; v < hi; v += step) {
    const xs = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > v !== P[j][1] > v) xs.push(P[i][0] + (v - P[i][1]) / (P[j][1] - P[i][1]) * (P[j][0] - P[i][0]));
    if (xs.length < 2) continue; const a = Math.min(...xs), b = Math.max(...xs), row = flip ? [[b, v], [a, v + step * .5]] : [[a, v], [b, v + step * .5]]; flip = !flip; for (const [x, w] of row) out.push([x * c - w * s, w * c + x * s]);
  }
  return out;
}
