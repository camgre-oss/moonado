// The county as a printed page: ground, objects, sky and Moon.
import * as T from './vendor/three.js';
import { TYPES, TYPE_IDS, MAP } from './data.js';
import { buildGeometry, TINTS } from './models.js';
import { rng } from './sim.js';
import { funnelR } from './tornado.js';
import { inkMat, shadeMat, shader, setEdition, U } from './print.js';
import { Moon } from './moon.js';

const F = n => `(${n.toFixed(2)})`; // a number as GLSL wants it
const MAXORB = 170, ROTSCALE = [0, 1, 2, 4, 5, 6, 8, 9, 10], PXM = 2.5, GZ = 20, GL = MAP.len + 40; // the ground spans z from +20 down

export class World {
  constructor(scene) {
    this.scene = scene; this.meshes = {}; this.shades = {}; this.o = new T.Object3D(); this.tmp = {}; this.shadeM = shadeMat();
    this.geo = Object.fromEntries(TYPE_IDS.map(t => { const g = buildGeometry(t); g.computeBoundingSphere(); g.computeBoundingBox(); return [t, g]; }));
    this.orbiters = []; this.wob = new Map(); this.minPx = 5; this.shadows = true; this.fr = new T.Frustum(); this.vp = new T.Matrix4(); this.ball = new T.Sphere(); this.farList = []; this.cat = 0; this.wave = null;

    // Ground: three soft masks (paper-white roads, yellow fields, ploughed soil) that the shader cuts with a hard edge.
    this.cv = document.createElement('canvas'); this.cv.width = MAP.w * PXM; this.cv.height = GL * PXM; this.tex = new T.CanvasTexture(this.cv); this.tex.anisotropy = 4;
    const tile = new T.CanvasTexture(patterns()); tile.wrapS = tile.wrapT = T.RepeatWrapping; tile.anisotropy = 4;
    const g = new T.PlaneGeometry(2400, 2400); g.rotateX(-Math.PI / 2);
    this.ground = new T.Mesh(g, shader(`varying vec2 vW;varying float vD;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xz;vec4 v=viewMatrix*w;vD=-v.z;gl_Position=projectionMatrix*v;}`,
      `varying vec2 vW;varying float vD;uniform sampler2D uMap,uTile,uText;
      float edge(float v,float w){float g=fwidth(v);return g<2e-3?0.:(1.-smoothstep(w-.5*uPx,w+.5*uPx,abs(v-.5)/g))*(1.-smoothstep(.22,.6,g));}
      void main(){
        vec2 uv=vec2(vW.x/${F(MAP.w)}+.5,(vW.y+${F(GL - GZ)})/${F(GL)});uv.y=1.-uv.y;vec3 c=uPaper;float k=0.;
        vec4 m=texture2D(uMap,uv),t=texture2D(uTile,vW/24.);
        vec2 b=abs(vec2(vW.x,vW.y-${F(GZ - GL / 2)}))-vec2(${F(MAP.w / 2)},${F(GL / 2)});float o=max(b.x,b.y);
        if(o<0.){
          float r=cut(m.r),y=cut(m.g)*(1.-r),s=cut(m.b)*(1.-r),tr=cut(t.r),tg=cut(t.g),tb=cut(t.b);
          c=mix(c,uYel,y);k=max(tr*(1.-y)*(1.-s)*(1.-r),max(tg*y,tb*s));c=mix(c,uRoad,r);
          k=max(k,max(edge(m.r,1.*uPx),max(edge(m.g,.6*uPx),edge(m.b,.6*uPx))*(1.-r)));
          if(vW.y<${F(MAP.farm + 5)}&&r>.5){vec2 q=vec2(mod(vW.x+60.,60.)-30.,mod(${F(MAP.farm + MAP.rowH / 2)}-vW.y,${F(MAP.rowH)})-${F(MAP.rowH / 2)});float w=.17+fwidth(vW.x)*.5;vec2 d=step(vec2(.5),fract(vW/7.));
            k=max(k,(1.-smoothstep(w,w*1.8,abs(q.y)))*d.x*step(5.5,abs(q.x)));k=max(k,(1.-smoothstep(w,w*1.8,abs(q.x)))*d.y*step(5.5,abs(q.y)));}
        }else{ // off the picture: its frame, the margin and the columns of the page
          c=uWhite;float a=fwidth(o);k=max(1.-smoothstep(.9,.9+a,o),smoothstep(1.6-a,1.6,o)*(1.-smoothstep(1.9,1.9+a,o)));
          vec2 p=vW-vec2(${F(MAP.w / 2)},0.);vec4 z=texture2D(uText,vec2(vW.x-6.,-vW.y)/64.);if(o>5.)k=max(k,cut(z.r));
        }
        gl_FragColor=vec4(mix(mix(c,uInk,k),uFar,haze(vD)),1.);}`, { uMap: { value: this.tex }, uTile: { value: tile }, uText: this.uText = { value: tile } }));
    this.ground.frustumCulled = false; this.ground.renderOrder = 2; this.ground.material.depthWrite = false; scene.add(this.ground);

    // Sky: bare paper that gets darker upwards, in coarse dots.
    this.sky = new T.Mesh(new T.SphereGeometry(1900, 24, 9, 0, Math.PI * 2, 0, Math.PI * .5625), shader('varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      `varying vec3 p;void main(){float h=normalize(p).y;vec2 q=mat2(.7071,.7071,-.7071,.7071)*gl_FragCoord.xy/(uDot*1.7),f=fract(q)-.5;float t=smoothstep(.03,.62,h)*.62,r=sqrt(t)*.564,a=.4/uDot;
      gl_FragColor=vec4(mix(uFar,uPaper,1.-smoothstep(r-a,r+a,length(f))),1.);}`, {}, { side: T.BackSide, depthWrite: false })); this.sky.frustumCulled = false; this.sky.renderOrder = 1; scene.add(this.sky);
    this.moon = new Moon(scene);

    // The name of the town, printed on the ground as on a map: where you start and at the way in.
    this.sign = document.createElement('canvas'); this.sign.width = 1024; this.sign.height = 256; this.signTex = new T.CanvasTexture(this.sign); this.signTex.anisotropy = 4; const sg = new T.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
    const sm = shader('varying vec2 vU;varying float vD;void main(){vU=uv;vec4 v=modelViewMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}', 'varying vec2 vU;varying float vD;uniform sampler2D uMap;void main(){vec4 m=texture2D(uMap,vU);float w=cut(m.r),a=max(w,cut(m.g));if(a<.02)discard;gl_FragColor=vec4(mix(mix(uInk,uWhite,w),uFar,haze(vD)),a);}', { uMap: { value: this.signTex } }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -.5 });
    this.signs = [[7, -12, 22], [-2, MAP.farm + 14, 40]].map(([x, z, w]) => { const m = new T.Mesh(sg, sm); m.position.set(x, .02, z); m.userData.w = w; m.renderOrder = -1; scene.add(m); return m; });

    // Drops of ink: the pen drinks them.
    const dg = new T.LatheGeometry([[0, -1], [.45, -.88], [.78, -.5], [.84, -.1], [.66, .35], [.34, .85], [.1, 1.35], [0, 1.6]].map(([a, b]) => new T.Vector2(a, b)), 14), sh = shader('varying vec3 vN;varying float vD;void main(){vN=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal);vec4 v=viewMatrix*instanceMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}', 'varying vec3 vN;varying float vD;void main(){float l=dot(vN,normalize(vec3(-.45,.5,.75)));gl_FragColor=vec4(mix(l>.9?uWhite:uPen,uFar,haze(vD)*.6),1.);}');
    this.drops = new T.InstancedMesh(dg, sh, 16); this.drops.frustumCulled = false; scene.add(this.drops);
    const bg = new T.CircleGeometry(1, 40); { const P = bg.attributes.position; for (let i = 1; i < P.count; i++) { const a = (i - 1) / 40 * 6.283, k = 1 + .16 * Math.sin(a * 3) + .13 * Math.sin(a * 7 + 1); P.setXY(i, P.getX(i) * k, P.getY(i) * k); } } bg.rotateX(-Math.PI / 2);
    this.blots = new T.InstancedMesh(bg, shader('varying float vD;void main(){vec4 v=viewMatrix*instanceMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}', 'varying float vD;void main(){gl_FragColor=vec4(mix(uPen,uFar,haze(vD)),1.);}', {}, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 16); this.blots.frustumCulled = false; scene.add(this.blots);

    // Bits of paper flying about.
    this.bitN = 160; this.bits = new T.InstancedMesh(new T.PlaneGeometry(1, 1), shader('varying vec3 vC;void main(){vC=instanceColor;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', 'varying vec3 vC;void main(){float k=vC.r;gl_FragColor=vec4(k<.5?uInk:k<1.5?uWhite:k<2.5?uRed:k<3.5?uYel:uPen,1.);}', {}, { side: T.DoubleSide }), this.bitN); this.bits.frustumCulled = false; scene.add(this.bits);
    this.bit = [...Array(this.bitN)].map(() => ({ life: 0 })); this.bi = 0; this.bits.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.bitN * 3), 3);
  }

  // Writes the name of the town on the ground.
  label(name) {
    const g = this.sign.getContext('2d'), W = 1024, H = 256; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.font = '100px Mast, serif'; g.letterSpacing = '6px';
    const em = g.measureText(name.toUpperCase()).width / 100, size = Math.min(190, (W - 40) / em); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = `${size}px Mast, serif`; g.strokeStyle = '#0f0'; g.lineWidth = 4 + size * .05; g.strokeText(name.toUpperCase(), W / 2, H / 2 + 6); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#f00'; g.fillText(name.toUpperCase(), W / 2, H / 2 + 6); this.signTex.needsUpdate = true;
    for (const m of this.signs) { const k = Math.min(1, em * size / (W - 40)); m.scale.set(m.userData.w / Math.max(k, .6), 1, m.userData.w / Math.max(k, .6) / 4 * (1.5 + Math.min(1.1, 190 / size * .35))); }
  }

  palette(i) { return this.ed = setEdition(i); }
  // What the rest of the page says: columns of small news on the ground outside the map. news: [[headline, text], …]
  columns(news, head, body) {
    const S = 1024, k = S / 64, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = S; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = '#f00'; g.textBaseline = 'top'; let n = 0;
    const wrap = (text, font, size, lead, x, y, w) => { g.font = `${size}px ${font}`; let l = ''; for (const q of (text + ' \n').split(' ')) { if (q === '\n' || g.measureText(l + q).width > w) { if (y + size > S) return S; g.fillText(l.trim(), x, y); y += lead; l = ''; } l += q + ' '; } return y; };
    for (let i = 0; i < 4; i++) { const x = i * 16 * k + 10, w = 16 * k - 26; let y = 14 - (i % 2) * 60; g.fillRect(x + w + 11, 0, 2, S); while (y < S - 60 && news.length) { const [a, b] = news[n++ % news.length]; y = wrap(a, head, 46, 44, x, y, w) + 6; y = wrap(b, body, 21, 24, x, y, w) + 12; if (y < S - 30) g.fillRect(x + w * .3, y, w * .4, 2); y += 16; } }
    this.uText.value.dispose?.(); const t = this.uText.value = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  }

  paint(sim) {
    const g = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height, X = x => (x + MAP.w / 2) * PXM, Z = z => (z + GL - GZ) * PXM;
    const rect = (c, x0, x1, z0, z1) => { g.fillStyle = c; g.fillRect(X(Math.min(x0, x1)), Z(Math.min(z0, z1)), Math.abs(x1 - x0) * PXM, Math.abs(z1 - z0) * PXM); };
    g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.filter = 'blur(1px)';
    for (const f of sim.fields) { const c = { wheat: '#0f0', pumpkins: '#00f' }[f.kind]; if (c) rect(c, f.x0 + 1, f.x1 - 1, f.z0 + 1, f.z1 - 1); }
    const end = -MAP.len + 50, w = MAP.roadW / 2; g.fillStyle = '#f00'; rect('#f00', 26.5, 33.5, 30, MAP.farm);
    g.beginPath(); for (let z = MAP.farm; z > end; z -= MAP.rowH) g.rect(X(-130), Z(z - w), 260 * PXM, w * 2 * PXM); for (const x of MAP.roadsX) g.rect(X(x - w), Z(end), w * 2 * PXM, (MAP.farm + w - end) * PXM); g.fill('nonzero');
    g.filter = 'none'; this.tex.needsUpdate = true;
  }

  load(sim, repaint) {
    if (repaint) this.paint(sim); this.sim = sim; this.orbiters.length = 0; this.mayorAt = null; this.wob.clear(); this.tall = sim.objs.filter(o => (o.top = this.geo[o.t].boundingBox.max.y) > 5.5);
    const by = Object.fromEntries(TYPE_IDS.map(t => [t, []])); this.ufo = null; for (const o of sim.objs) { by[o.t].push(o); if (o.t === 'ufo') this.ufo = o; }
    for (const t of TYPE_IDS) {
      const list = by[t]; let m = this.meshes[t]; if (!m || m.cap < list.length) m = this.addMesh(t, Math.max(4, Math.ceil(list.length * 1.25)));
      m.list = list; const tint = TINTS[t]; list.forEach((o, n) => { o.n = n; o.i = -1; o.gone = o.orbit = false; this.place(o); m.hue[n * 3] = tint ? tint[Math.floor(o.tint * tint.length)] : 1; m.hue[n * 3 + 1] = o.gold ? 1 : 0; });
    }
    this.sortT = 0; this.wave = null; U.uWave.value.z = 1e6; this.colour(sim.cat);
  }
  // How a type is printed for a storm of category c: full colour, half colour (lasso only) or just the lines.
  state(t, c) { const d = TYPES[t].tier - c; return d <= 0 ? 1 : d === 1 ? .5 : 0; }
  colour(c) { this.cat = c; for (const t of TYPE_IDS) { const u = this.meshes[t].material.uniforms; u.uLo.value = u.uHi.value = this.state(t, c); } }
  // The storm grew: the new colours spread over the page from where it stands.
  grown(c, x, z) { this.colour(this.cat); for (const t of TYPE_IDS) this.meshes[t].material.uniforms.uHi.value = this.state(t, c); this.cat = c; this.wave = 0; U.uWave.value.set(x, z, 0); }

  // One InstancedMesh per type, plus one for its shadows that shares the matrices. `base` and `hue` hold every object;
  // `arrange` copies the visible ones to the GPU buffer, those near the storm first, because only those cast a shadow.
  addMesh(t, cap) {
    for (const k of ['meshes', 'shades']) { const old = this[k][t]; if (old) { this.scene.remove(old); old.dispose(); } }
    const g = this.geo[t], m = this.meshes[t] = new T.InstancedMesh(g, this.meshes[t]?.material || inkMat(g.boundingSphere.radius * 2), cap), s = this.shades[t] = new T.InstancedMesh(g.shade, this.shadeM, 1);
    Object.assign(m, { cap, base: new Float32Array(cap * 16), hue: new Float32Array(cap * 3), size: g.boundingSphere.radius, midY: g.boundingSphere.center.y, near: 0, count: 0, d0: cap, d1: -1, frustumCulled: false });
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); s.instanceMatrix = m.instanceMatrix; s.frustumCulled = false; s.renderOrder = -1; this.scene.add(m, s); return m;
  }
  arrange(cam, x, z, r, pxPerM, speed) {
    this.fr.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const { x: cx, y: cy, z: cz } = cam.position, reach = (45 + r * 7) * 1.25, slack = 6 + speed * .3, B = this.ball, F = this.farList;
    for (const t of TYPE_IDS) {
      const m = this.meshes[t], s = this.shades[t], far = m.size * 2 * pxPerM / this.minPx, shade = this.shadows && far > Math.hypot(cx - x, cy, cz - z) * 1.5; let n = 0; F.length = 0;
      for (const o of m.list) {
        o.i = -1; if (o.gone) continue; const near = shade && !o.orbit && Math.hypot(o.x - x, o.z - z) < reach + m.size;
        if (!o.orbit) { const d = Math.hypot(o.x - cx, o.z - cz); if (d > far) continue; B.center.set(o.x, m.midY, o.z); B.radius = m.size * (near ? 2 : 1.3) + slack; if (!this.fr.intersectsSphere(B)) continue; o.fade = Math.min(1, (far - d) / (far * .12)); } else o.fade = 1;
        near ? this.slot(m, o, n++) : F.push(o);
      }
      m.near = n; for (const o of F) this.slot(m, o, n++); s.count = m.near; s.visible = m.near > 0;
      m.count = n; m.visible = n > 0; m.d0 = m.cap; m.d1 = -1;
      if (n) { m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; }
    }
  }
  slot(m, o, i) {
    o.i = i; const A = m.instanceMatrix.array, C = m.instanceColor.array, a = i * 16, b = o.n * 16; for (let k = 0; k < 16; k++) A[a + k] = m.base[b + k];
    if (o.fade < 1) for (const k of ROTSCALE) A[a + k] *= o.fade; for (let k = 0; k < 3; k++) C[i * 3 + k] = m.hue[o.n * 3 + k];
  }
  write(o, matrix) { const m = this.meshes[o.t]; if (o.i < 0) return; matrix.toArray(m.instanceMatrix.array, o.i * 16); if (o.i < m.d0) m.d0 = o.i; if (o.i > m.d1) m.d1 = o.i; }
  flush() { for (const t of TYPE_IDS) { const m = this.meshes[t]; if (m.d1 < 0) continue; m.instanceMatrix.addUpdateRange(m.d0 * 16, (m.d1 - m.d0 + 1) * 16); m.instanceMatrix.needsUpdate = true; m.d0 = m.cap; m.d1 = -1; } }
  place(o, lean = 0, hop = 0) {
    const q = this.o; q.position.set(o.x, hop, o.z); q.rotation.set(lean, o.rot, lean * .6); q.scale.setScalar(o.s * (o.gold ? 1.5 : 1)); q.scale.y *= o.sq ?? 1; q.updateMatrix(); q.matrix.toArray(this.meshes[o.t].base, o.n * 16); this.write(o, q.matrix);
  }
  // ink: 0 black, 1 white, 2 red, 3 yellow, 4 pen
  burst(x, y, z, n, size, ink, up = 1) {
    this.live = 1.3; for (let i = 0; i < n; i++) { const k = this.bi = (this.bi + 1) % this.bitN, b = this.bit[k], a = Math.random() * 6.28, v = (2 + Math.random() * 5) * Math.sqrt(size); Object.assign(b, { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (4 + Math.random() * 7) * Math.sqrt(size) * up, s: size * (.2 + Math.random() * .34), life: 1, r: a, off: false }); this.bits.instanceColor.array[k * 3] = Array.isArray(ink) ? ink[i % ink.length] : ink; }
    this.bits.instanceColor.needsUpdate = true;
  }
  eat(o, wait = 0) {
    if (this.orbiters.length > MAXORB) for (let i = 0; i < this.orbiters.length - MAXORB; i++) this.orbiters[i].fast = 4;
    o.orbit = true; this.orbiters.push({ o, t: 0, a: 0, init: false, wait, spin: Math.random() * 6, sp: 3.6 + Math.random() * 2.2, dur: 1.7 + Math.random() * 1.6, off: .85 + Math.random() * .75, k: 1, fast: 1, stay: o.t === 'mayor' });
  }
  wobble(o) { this.wob.set(o, .35); }

  update(dt, tor, time, cam, x, z, r, pxPerM, speed) {
    const q = this.o, ax = this.tmp; if ((this.sortT -= dt) <= 0) { this.sortT = .2; this.arrange(cam, x, z, r, pxPerM, speed); }
    if (this.wave !== null) { this.wave += dt * (40 + r * 16) * (1 + this.wave * .02); U.uWave.value.z = this.wave; if (this.wave > 900) { this.wave = null; this.colour(this.cat); U.uWave.value.z = 1e6; } }
    for (const [o, t] of this.wob) { const n = t - dt; if (!o.alive || n <= 0) { this.wob.delete(o); if (o.alive) this.place(o); } else { this.wob.set(o, n); this.place(o, Math.sin(time * 34 + o.id) * .05 * Math.min(1, n * 6)); } }
    let w = 0;
    for (const b of this.orbiters) {
      const o = b.o, T0 = TYPES[o.t]; if (b.wait > 0) { b.wait -= dt; this.orbiters[w++] = b; continue; }
      if (!b.init) { b.init = true; b.a = Math.atan2(o.z - z, o.x - x); b.d = Math.hypot(o.x - x, o.z - z); b.end = Math.min(1, r * .27 / T0.rad); }
      b.t += dt / b.dur * b.fast; if (b.stay) b.t = Math.min(b.t, .74);
      if (b.t >= 1) { o.gone = true; q.scale.setScalar(0); q.position.set(0, -99, 0); q.updateMatrix(); this.write(o, q.matrix); continue; }
      this.orbiters[w++] = b;
      const t = b.t, h = .92 * t ** .85; b.a += dt * b.sp * (1.25 - t * .5); tor.axis(tor.R, tor.h, h, ax);
      const want = funnelR(tor.R, h) * b.off + T0.rad * .2, d = b.d + (want - b.d) * Math.min(1, t * 5);
      q.position.set(x + ax.x + Math.cos(b.a) * d, h * tor.h, z + ax.z + Math.sin(b.a) * d);
      b.spin += dt * 5; q.rotation.set(b.spin * .7, b.spin, b.spin * .4); q.scale.setScalar(o.s * (o.gold ? 1.5 : 1) * (1 + (b.end - 1) * Math.min(1, t * 4)) * (t > .8 ? (1 - t) * 5 : 1));
      if (b.stay) { q.rotation.set(Math.sin(time * 1.7) * .35, Math.sin(time * .9) * .7, Math.sin(time * 2.3) * .5); q.scale.setScalar(1 + r * .16); const m = this.mayorAt ||= new T.Vector3(); m.copy(q.position); m.y += 4.6 * q.scale.y; } // the mayor stays up there till the end, asking for calm
      q.updateMatrix(); this.write(o, q.matrix);
    }
    this.orbiters.length = w;
    this.sim.orbs.forEach((b, i) => {
      const s = b.alive ? .55 + r * .11 : 0, p = b.alive ? Math.sin(time * 3 + i) : 0; q.rotation.set(0, 0, 0); q.position.set(b.x, s * (2 + p * .35), b.z); q.scale.set(s * (1 - p * .05), s * (1 + p * .08), s * (1 - p * .05)); q.updateMatrix(); this.drops.setMatrixAt(i, q.matrix);
      q.position.y = .04; q.rotation.y = i * 2; q.scale.setScalar(s * (1.5 - p * .12)); q.updateMatrix(); this.blots.setMatrixAt(i, q.matrix);
    }); this.drops.instanceMatrix.needsUpdate = this.blots.instanceMatrix.needsUpdate = true;
    this.bits.visible = this.live > 0; if (this.live > 0) { this.live -= dt; this.bit.forEach((b, i) => { if (b.life > 0) { b.life -= dt * 1.1; b.vy -= 13 * dt; b.x += b.vx * dt; b.y = Math.max(.1, b.y + b.vy * dt); b.z += b.vz * dt; } else if (b.off) return; b.off = b.life <= 0; q.position.set(b.x || 0, b.y || 0, b.z || 0); q.rotation.set(b.r + time * 6, time * 5, 0); q.scale.setScalar(b.off ? 0 : b.s * Math.min(1, b.life * 3)); q.updateMatrix(); this.bits.setMatrixAt(i, q.matrix); }); this.bits.instanceMatrix.needsUpdate = true; }
    const u = this.ufo; if (u?.alive) { u.rot = time * 1.5; u.x += Math.sin(time * .7) * dt * 5; this.sim.grid.move(u); this.place(u, 0, Math.sin(time * 2)); }
    // Tall buildings standing between the camera and the storm duck out of the way.
    for (const o of this.tall) {
      if (!o.alive) continue; const H = o.top, cz = cam.position.z, k = (o.z - z) / (cz - z); let want = 1;
      if (k > .04 && k < 1.25 && Math.abs(o.x - x) < r * 3 + TYPES[o.t].rad + k * 10) want = Math.min(1, Math.max(.06, cam.position.y * Math.max(0, k - .1) * .62 / H));
      const s0 = o.sq ?? 1; if (Math.abs(want - s0) < .004) continue; o.sq = s0 + (want - s0) * Math.min(1, dt * 7); this.place(o);
    }
    this.flush(); this.sky.position.copy(cam.position); this.ground.position.set(0, 0, -400);
  }
}

// Hand-made marks, 24 x 24 m, one kind per colour channel: red grass, green stubble, blue furrows.
function patterns() {
  const S = 512, c = document.createElement('canvas'), g = c.getContext('2d'), R = rng(3), k = S / 24; c.width = c.height = S; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  const wrap = (x, y, r, f) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -r && x + a < S + r && y + b > -r && y + b < S + r) { g.save(); g.translate(x + a, y + b); f(); g.restore(); } };
  const used = [], spot = () => { for (;;) { const x = R() * S, y = R() * S; if (used.every(([a, b]) => { const u = Math.abs(a - x), v = Math.abs(b - y); return Math.hypot(Math.min(u, S - u), Math.min(v, S - v)) > 78; })) { used.push([x, y]); return [x, y]; } } };
  g.strokeStyle = '#f00'; for (let i = 0; i < 16; i++) { const [x, y] = spot(), s = (.4 + R() * .32) * k, a = i % 3 ? 1 : 0, b = R() * .3; g.lineWidth = 3; wrap(x, y, 40, () => { g.beginPath(); if (a) { g.moveTo(-s * .3, 0); g.quadraticCurveTo(-s * .4, -s * .5, -s * (.85 + b), -s * .8); g.moveTo(0, 0); g.lineTo(s * b * .4, -s * 1.25); g.moveTo(s * .3, 0); g.quadraticCurveTo(s * .4, -s * .5, s * (.9 - b), -s * .85); } else { g.moveTo(-s * 1.2, 0); g.lineTo(s * 1.1, 0); g.moveTo(-s * .3, s * .42); g.lineTo(s * 1.5, s * .42); } g.stroke(); }); }
  g.strokeStyle = '#0f0'; for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { const X = (x + (y % 2) * .5 + R() * .3) * S / 16, Y = (y + R() * .25) * S / 8, a = (R() - .5) * .5; g.lineWidth = 3.4; wrap(X, Y, 40, () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(a * k, -1.15 * k); g.stroke(); }); }
  g.strokeStyle = '#00f'; for (let y = 0; y < 8; y++) { const Y = (y + .5) * S / 8; g.lineWidth = 9; g.beginPath(); for (let x = -8; x <= S + 8; x += 8) g.lineTo(x, Y + Math.sin(x / S * 6.283 * 2 + y * 2) * 4 + Math.sin(x / S * 6.283 * 5 + y) * 2); g.stroke(); }
  return c;
}
