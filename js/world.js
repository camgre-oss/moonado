import * as T from './vendor/three.js';
import { TYPES, TYPE_IDS, MAP } from './data.js';
import { buildGeometry, TINTS } from './models.js';
import { rng } from './sim.js';
import { funnelR } from './tornado.js';

// One palette per Moon: the same county, another season.
export const PALETTES = [
  { sky: '#2f8f96', mid: '#9ad0b4', hor: '#ffe08a', fog: '#f3dc98', grass: '#86b93f', grass2: '#79ab37', wheat: '#e9c044', soil: '#a86a3c', road: '#5d6468', tree: '#ffffff', sun: '#fff0c8', out: '#7fb03b' },
  { sky: '#3b7fa6', mid: '#f0b98a', hor: '#ffd9a0', fog: '#f6c896', grass: '#b7a03c', grass2: '#a8923a', wheat: '#e39a35', soil: '#8b4c2c', road: '#5d5a5c', tree: '#ffab52', sun: '#ffe0b0', out: '#ad983a' },
  { sky: '#4f9cc4', mid: '#bfe3ee', hor: '#fdf6ee', fog: '#e8f3f5', grass: '#eef5f6', grass2: '#dfeaee', wheat: '#e5dcb8', soil: '#b9a89c', road: '#7d8a92', tree: '#d4eef2', sun: '#ffffff', out: '#e6f0f2' },
  { sky: '#c9573a', mid: '#f0925a', hor: '#ffd59a', fog: '#f0ae78', grass: '#d97f4a', grass2: '#cc7241', wheat: '#eda55c', soil: '#a84a2c', road: '#7b4a44', tree: '#ffb07a', sun: '#ffe2c0', out: '#d27745' },
];
const MAXORB = 170;

export class World {
  constructor(scene, shadowSize = 2048) {
    this.scene = scene; this.meshes = {}; this.o = new T.Object3D(); this.c = new T.Color(); this.tmp = {};
    this.mat = new T.MeshLambertMaterial({ vertexColors: true });
    this.geo = Object.fromEntries(TYPE_IDS.map(t => [t, buildGeometry(t)]));
    this.orbiters = []; this.wob = new Map();

    this.hemi = new T.HemisphereLight('#ffffff', '#b99f6a', 1.7); scene.add(this.hemi);
    this.sun = new T.DirectionalLight('#fff0c8', 2.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadowSize, shadowSize); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .3;
    scene.add(this.sun, this.sun.target);

    this.cv = document.createElement('canvas'); this.cv.width = 768; this.cv.height = 2432;
    this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 8;
    this.gz = 20; this.gl = MAP.len + 40; // ground spans z from +20 down
    const plane = (w, l, y, m) => { const g = new T.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const q = new T.Mesh(g, m); q.position.set(0, y, this.gz - l / 2); q.receiveShadow = true; scene.add(q); return q; };
    this.outM = new T.MeshLambertMaterial(); this.out = plane(3000, 3000, -.12, this.outM); this.out.position.z = -600;
    this.ground = plane(MAP.w, this.gl, 0, new T.MeshLambertMaterial({ map: this.tex }));
    // The scar the tornado leaves behind.
    this.scar = document.createElement('canvas'); this.scar.width = 192; this.scar.height = 624;
    this.scarTex = new T.CanvasTexture(this.scar); this.scarTex.colorSpace = T.SRGBColorSpace;
    this.scarMesh = plane(MAP.w, this.gl, .05, new T.MeshLambertMaterial({ map: this.scarTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

    this.skyM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, c: { value: new T.Color() }, flash: { value: 0 } },
      vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;uniform vec3 a,b,c;uniform float flash;void main(){float h=normalize(p).y;vec3 k=mix(c,b,smoothstep(0.,.13,h));k=mix(k,a,smoothstep(.1,.42,h));gl_FragColor=vec4(k+flash*.5,1.);\n#include <colorspace_fragment>\n}' });
    this.sky = new T.Mesh(new T.SphereGeometry(1900, 24, 16), this.skyM); this.sky.frustumCulled = false; scene.add(this.sky);

    // The Moon, always watching.
    this.moon = new T.Group(); const mg = new T.IcosahedronGeometry(1, 4), mp = mg.attributes.position, mc = [], cr = [];
    const R = rng(5); for (let i = 0; i < 26; i++) { const v = new T.Vector3(R() - .5, R() - .5, R() - .5).normalize(); cr.push([v, .1 + R() * .25]); }
    const v = new T.Vector3(); for (let i = 0; i < mp.count; i += 3) { v.set(0, 0, 0); for (let j = 0; j < 3; j++) v.add(new T.Vector3().fromBufferAttribute(mp, i + j)); v.normalize(); let k = 1; for (const [q, s] of cr) if (v.distanceTo(q) < s) k = Math.min(k, .8); for (let j = 0; j < 3; j++) mc.push(k, k * .975, k * .9); }
    mg.setAttribute('color', new T.Float32BufferAttribute(mc, 3));
    this.moonM = new T.MeshBasicMaterial({ vertexColors: true, fog: false }); this.moonBall = new T.Mesh(mg, this.moonM);
    const face = new T.MeshBasicMaterial({ color: '#3a3440', fog: false }), blush = new T.MeshBasicMaterial({ color: '#f5a898', fog: false }), eye = new T.SphereGeometry(.1, 12, 10);
    this.eyes = [-.3, .3].map(x => { const e = new T.Mesh(eye, face); e.position.set(x, .12, .96); this.moon.add(e); return e; });
    [-.52, .52].forEach(x => { const e = new T.Mesh(eye, blush); e.scale.set(1.1, .6, .4); e.position.set(x, -.1, .86); this.moon.add(e); });
    this.mouth = new T.Mesh(eye, face); this.mouth.position.set(0, -.13, .98); this.mouth.scale.set(.6, .35, .4); this.moon.add(this.mouth);
    this.halo = new T.Mesh(new T.CircleGeometry(1.35, 40), new T.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: .28, depthWrite: false, fog: false })); this.halo.position.z = -.6;
    this.moon.add(this.moonBall, this.halo); scene.add(this.moon);

    // Energy orbs and generic bits flying around.
    this.orbM = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ color: '#7ff4ff' }), 16); this.orbM.frustumCulled = false; scene.add(this.orbM);
    this.bitN = 220; this.bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), this.bitN); this.bits.frustumCulled = false; scene.add(this.bits);
    this.bit = [...Array(this.bitN)].map(() => ({ life: 0 })); this.bi = 0;
    for (let i = 0; i < this.bitN; i++) this.bits.setColorAt(i, this.c.set('#fff'));
  }

  palette(i) {
    const p = this.pal = PALETTES[i % PALETTES.length];
    this.skyM.uniforms.a.value.set(p.sky); this.skyM.uniforms.b.value.set(p.mid); this.skyM.uniforms.c.value.set(p.hor);
    this.scene.fog.color.set(p.fog); this.outM.color.set(p.out); this.sun.color.set(p.sun);
  }

  paint(sim) {
    const g = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height, s = W / MAP.w, X = x => (x + MAP.w / 2) * s, p = this.pal, R = rng(sim.seed + 9);
    // The top of the canvas is the far end of the map.
    const FZ = z => H - (this.gz - z) / this.gl * H; const rect = (c, x0, x1, z0, z1) => { const a = FZ(Math.max(z0, z1)), b = FZ(Math.min(z0, z1)); g.fillStyle = c; g.fillRect(X(x0), Math.min(a, b), (x1 - x0) * s, Math.abs(a - b)); };
    g.fillStyle = p.grass; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { g.fillStyle = p.grass2; g.globalAlpha = .5; g.beginPath(); g.ellipse(R() * W, R() * H, 4 + R() * 26, 3 + R() * 14, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    for (const f of sim.fields) {
      const c = { wheat: p.wheat, pumpkins: p.soil, orchard: p.grass2, yard: p.grass2, farmhouse: p.soil }[f.kind] || p.grass; g.globalAlpha = f.kind === 'farmhouse' ? .35 : 1; rect(c, f.x0, f.x1, f.z0, f.z1); g.globalAlpha = 1;
      if (f.kind === 'wheat' || f.kind === 'pumpkins') for (let x = f.x0 + 1; x < f.x1; x += 2.4) rect(f.kind === 'wheat' ? 'rgba(160,100,10,.16)' : 'rgba(50,20,0,.2)', x, x + 1, f.z0, f.z1);
    }
    rect(p.soil, 26.5, 33.5, 20, MAP.farm); rect('rgba(255,240,200,.18)', 29.4, 30.6, 20, MAP.farm);
    rect('rgba(255,236,190,.35)', -120, 120, MAP.town, MAP.city); rect('rgba(200,205,205,.75)', -90, 90, MAP.city, -MAP.len + 45);
    const end = -MAP.len + 50, w = MAP.roadW / 2;
    const zs = []; for (let z = MAP.farm; z > end; z -= MAP.rowH) zs.push(z);
    for (const z of zs) rect('#e9e2cf', -120, 120, z - w - 1.4, z + w + 1.4); for (const x of MAP.roadsX) rect('#e9e2cf', x - w - 1.4, x + w + 1.4, MAP.farm + w, end);
    for (const z of zs) rect(p.road, -120, 120, z - w, z + w); for (const x of MAP.roadsX) rect(p.road, x - w, x + w, MAP.farm + w, end);
    for (const z of zs) for (let x = -118; x < 118; x += 7) if (!MAP.roadsX.some(q => Math.abs(q - x - 1.7) < 7)) rect('#fff4cf', x, x + 3.4, z - .25, z + .25);
    for (const x of MAP.roadsX) for (let z = MAP.farm - 8; z > end; z -= 7) if (!zs.some(q => Math.abs(q - z + 1.7) < 7)) rect('#fff4cf', x - .25, x + .25, z, z - 3.4);
    this.tex.needsUpdate = true;
  }

  load(sim, repaint) {
    if (repaint) this.paint(sim);
    this.sim = sim; this.orbiters.length = 0; this.wob.clear();
    this.scar.getContext('2d').clearRect(0, 0, 999, 999); this.scarTex.needsUpdate = true; this.lastScar = null;
    this.tall = sim.objs.filter(o => { const g = this.geo[o.t]; if (!g.boundingBox) g.computeBoundingBox(); o.top = g.boundingBox.max.y; return o.top > 9; });
    const by = Object.fromEntries(TYPE_IDS.map(t => [t, []])); for (const o of sim.objs) by[o.t].push(o);
    for (const t of TYPE_IDS) {
      const list = by[t]; let m = this.meshes[t];
      if (!m || m.cap < list.length) { if (m) { this.scene.remove(m); m.dispose(); } const cap = Math.max(4, Math.ceil(list.length * 1.25)); m = this.meshes[t] = new T.InstancedMesh(this.geo[t], this.mat, cap); m.cap = cap; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = TYPES[t].rad > 2; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.scene.add(m); }
      m.count = list.length; const tint = TINTS[t];
      list.forEach((o, i) => { o.i = i; this.place(o); this.c.set(o.gold ? '#ffc81e' : tint ? tint[Math.floor(o.tint * tint.length)] : '#ffffff'); if (t === 'tree' || t === 'bush') this.c.set(this.pal.tree).multiplyScalar(.86 + o.tint * .2); m.setColorAt(i, this.c); });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  place(o, lean = 0, hop = 0) {
    const q = this.o; q.position.set(o.x, hop, o.z); q.rotation.set(lean, o.rot, lean * .6); q.scale.setScalar(o.s * (o.gold ? 1.5 : 1)); q.scale.y *= o.sq ?? 1; q.updateMatrix(); this.meshes[o.t].setMatrixAt(o.i, q.matrix); this.meshes[o.t].instanceMatrix.needsUpdate = true;
  }
  scarAt(x, z, r) {
    const g = this.scar.getContext('2d'), s = this.scar.width / MAP.w, X = (x + MAP.w / 2) * s, Y = this.scar.height * (1 - (this.gz - z) / this.gl);
    const L = this.lastScar; this.lastScar = [X, Y]; if (!L) return;
    g.lineCap = 'round'; g.strokeStyle = 'rgba(120,74,42,.5)'; g.lineWidth = Math.max(2.4, r * 1.7 * s); g.beginPath(); g.moveTo(...L); g.lineTo(X, Y); g.stroke();
    g.strokeStyle = 'rgba(84,50,30,.55)'; g.lineWidth *= .5; g.stroke(); this.scarTex.needsUpdate = true;
  }
  burst(x, y, z, n, size, color, up = 1) {
    for (let i = 0; i < n; i++) { const k = this.bi = (this.bi + 1) % this.bitN, b = this.bit[k], a = Math.random() * 6.28, v = (2 + Math.random() * 5) * Math.sqrt(size); Object.assign(b, { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (4 + Math.random() * 7) * Math.sqrt(size) * up, s: size * (.16 + Math.random() * .24), life: 1, r: a }); this.bits.setColorAt(k, this.c.set(color)); }
    this.bits.instanceColor.needsUpdate = true;
  }
  eat(o, r) {
    if (this.orbiters.length > MAXORB) for (let i = 0; i < this.orbiters.length - MAXORB; i++) this.orbiters[i].fast = 4;
    this.orbiters.push({ o, t: 0, a: 0, init: false, spin: Math.random() * 6, sp: 3.6 + Math.random() * 2.2, dur: 1.7 + Math.random() * 1.6, off: .85 + Math.random() * .75, k: 1, fast: 1 });
  }
  wobble(o) { this.wob.set(o, .35); }

  update(dt, tor, time, cam, x, z, r) {
    const q = this.o, ax = this.tmp;
    for (const [o, t] of this.wob) { const n = t - dt; if (!o.alive || n <= 0) { this.wob.delete(o); if (o.alive) this.place(o); } else { this.wob.set(o, n); this.place(o, Math.sin(time * 34 + o.id) * .05 * Math.min(1, n * 6)); } }
    let w = 0;
    for (const b of this.orbiters) {
      const o = b.o, T0 = TYPES[o.t];
      if (!b.init) { b.init = true; b.a = Math.atan2(o.z - z, o.x - x); b.d = Math.hypot(o.x - x, o.z - z); b.end = Math.min(1, r * .44 / T0.rad); }
      b.t += dt / b.dur * b.fast; const m = this.meshes[o.t];
      if (b.t >= 1) { q.scale.setScalar(0); q.position.set(0, -99, 0); q.updateMatrix(); m.setMatrixAt(o.i, q.matrix); m.instanceMatrix.needsUpdate = true; continue; }
      this.orbiters[w++] = b;
      const t = b.t, h = .92 * t ** .85; b.a += dt * b.sp * (1.25 - t * .5); tor.axis(tor.R, tor.h, h, ax);
      const want = funnelR(tor.R, h) * b.off + T0.rad * .2, d = b.d + (want - b.d) * Math.min(1, t * 5);
      q.position.set(x + ax.x + Math.cos(b.a) * d, h * tor.h, z + ax.z + Math.sin(b.a) * d);
      b.spin += dt * 5; q.rotation.set(b.spin * .7, b.spin, b.spin * .4); q.scale.setScalar(o.s * (o.gold ? 1.5 : 1) * (1 + (b.end - 1) * Math.min(1, t * 4)) * (t > .8 ? (1 - t) * 5 : 1)); q.updateMatrix(); m.setMatrixAt(o.i, q.matrix); m.instanceMatrix.needsUpdate = true;
    }
    this.orbiters.length = w;
    this.sim.orbs.forEach((b, i) => { q.position.set(b.x, 2.2 + Math.sin(time * 3 + i) * .4, b.z); q.rotation.set(time, time * 2, 0); q.scale.setScalar(b.alive ? 1 + r * .06 : 0); q.updateMatrix(); this.orbM.setMatrixAt(i, q.matrix); }); this.orbM.instanceMatrix.needsUpdate = true;
    this.bit.forEach((b, i) => { if (b.life > 0) { b.life -= dt * 1.1; b.vy -= 18 * dt; b.x += b.vx * dt; b.y = Math.max(.1, b.y + b.vy * dt); b.z += b.vz * dt; } const s = b.life > 0 ? b.s * Math.min(1, b.life * 3) : 0; q.position.set(b.x || 0, b.y || 0, b.z || 0); q.rotation.set(b.r + time * 6, time * 5, 0); q.scale.setScalar(s); q.updateMatrix(); this.bits.setMatrixAt(i, q.matrix); }); this.bits.instanceMatrix.needsUpdate = true;
    for (const o of this.sim.objs) if (o.t === 'ufo' && o.alive) { o.rot = time * 1.5; o.x += Math.sin(time * .7) * dt * 5; this.sim.grid.move(o); this.place(o, 0, Math.sin(time * 2)); }
    // Tall buildings standing between the camera and the storm duck out of the way.
    for (const o of this.tall) {
      if (!o.alive) continue; const H = o.top, cz = cam.position.z, k = (o.z - z) / (cz - z); let want = 1;
      if (k > .04 && k < 1.25 && Math.abs(o.x - x) < r * 3 + TYPES[o.t].rad + k * 10) want = Math.min(1, Math.max(.06, cam.position.y * Math.max(0, k - .1) * .62 / H));
      const s0 = o.sq ?? 1; if (Math.abs(want - s0) < .004) continue; o.sq = s0 + (want - s0) * Math.min(1, dt * 7);
      q.position.set(o.x, 0, o.z); q.rotation.set(0, o.rot, 0); q.scale.set(o.s, o.s * o.sq, o.s); q.updateMatrix(); this.meshes[o.t].setMatrixAt(o.i, q.matrix); this.meshes[o.t].instanceMatrix.needsUpdate = true;
    }
    this.sky.position.copy(cam.position);
    const e = 45 + r * 7; this.sun.target.position.set(x, 0, z - e * .35); this.sun.position.set(x - e * .8, e * 1.5, z + e * .3); const c = this.sun.shadow.camera;
    if (Math.abs(c.right - e) > e * .04) { c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = e * 4; c.updateProjectionMatrix(); }
    if (this.skyM.uniforms.flash.value > 0) this.skyM.uniforms.flash.value = Math.max(0, this.skyM.uniforms.flash.value - dt * 2.5);
  }
}
