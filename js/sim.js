// Pure game logic. No DOM and no Three.js here, so it also runs in Node (tools/).
import { TYPES, CATS, MOON_R, MAP, LASSO, EDITION } from './data.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CELL = 12;
class Grid {
  constructor() { this.m = new Map(); }
  key(x, z) { return (Math.floor(x / CELL) + 500) * 4096 + Math.floor(z / CELL) + 2048; }
  add(o) { const k = this.key(o.x, o.z); o.k = k; let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(o); }
  del(o) { const a = this.m.get(o.k); const i = a ? a.indexOf(o) : -1; if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } }
  move(o) { if (this.key(o.x, o.z) !== o.k) { this.del(o); this.add(o); } }
  near(x, z, r, out) {
    out.length = 0;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const a = this.m.get((i + 500) * 4096 + j + 2048);
        if (a) for (const o of a) out.push(o);
      }
    return out;
  }
}

export function buildTown(seed) {
  const R = rng(seed), objs = [], grid = new Grid(), tmp = [], fields = [];
  const rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
  const HW = MAP.w / 2 - 4;
  const put = (t, x, z, rot = R() * 6.283, force = false) => {
    const T = TYPES[t];
    if (Math.abs(x) > HW || z > 12 || z < -MAP.len + 6) return null;
    if (!force) for (const o of grid.near(x, z, T.rad + 11, tmp))
      if (Math.hypot(o.x - x, o.z - z) < (TYPES[o.t].rad + T.rad) * .92) return null;
    const o = { id: objs.length, t, x, z, rot, s: rr(.92, 1.1), tint: R(), alive: true, gold: false };
    objs.push(o); grid.add(o); return o;
  };
  const onRoad = (x, z) => {
    if (MAP.roadsX.some(q => Math.abs(x - q) < 6) && z < MAP.farm + 6) return true;
    if (Math.abs(x - 30) < 5) return true;
    if (z < MAP.farm + 6) { const m = ((MAP.farm - z) % MAP.rowH + MAP.rowH) % MAP.rowH; if (m < 6 || m > MAP.rowH - 6) return true; }
    return false;
  };
  const scatter = (t, n, z0, z1) => { for (let i = 0, k = 0; i < n && k < n * 5; k++) { const x = rr(-HW, HW), z = rr(z0, z1); if (!onRoad(x, z) && put(t, x, z)) i++; } };

  // Farm: a 4 x 3 patchwork, every patch with its own job.
  const kinds = ['wheat', 'cows', 'pumpkins', 'sheep', 'farmhouse', 'pigs', 'orchard', 'wheat', 'cows', 'farmhouse', 'pumpkins', 'sheep'];
  const cols = [[-116, -62], [-58, -4], [0, 24], [36, 76], [80, 116]], rows = [[8, -44], [-48, -96], [-100, -144]];
  let n = 0;
  for (const [z1, z0] of rows) for (const [x0, x1] of cols) {
    const start = z1 === 8 && x0 === 0;
    const kind = start ? 'yard' : kinds[(n++ * 5 + seed) % kinds.length], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    fields.push({ x0, x1, z0, z1, kind });
    const inside = (t, c, m = 4) => { for (let i = 0; i < c; i++) put(t, rr(x0 + m, x1 - m), rr(z0 + m, z1 - m)); };
    if (kind === 'farmhouse') { put('barn', cx - 9, cz, pick([0, 1.57])); put('silo', cx + 1, cz - 8); put('house', cx + 11, cz + 6, 0); put('windmill', cx + 10, cz - 13, .4); inside('tractor', 2); inside('chicken', 14); inside('hay', 6); }
    if (kind === 'yard') { inside('chicken', 6); for (let i = 0; i < 9; i++) put('chicken', cx + rr(-5, 5), z0 + 15 + rr(-5, 5)); inside('hay', 8); inside('pumpkin', 8); inside('scarecrow', 1); }
    if (kind === 'wheat') { for (let x = x0 + 5; x < x1 - 3; x += 8) for (let z = z0 + 5; z < z1 - 3; z += 8) if (R() < .75) put('hay', x + rr(-1, 1), z + rr(-1, 1)); inside('scarecrow', 2); inside('chicken', 4); inside('tractor', 1); }
    if (kind === 'pumpkins') { for (let x = x0 + 4; x < x1 - 3; x += 5) for (let z = z0 + 5; z < z1 - 3; z += 6) if (R() < .7) put('pumpkin', x + rr(-.8, .8), z + rr(-.8, .8)); inside('scarecrow', 2); }
    // Animals stand in herds, close enough together for one loop of the lasso.
    const herd = (t, c, r) => { const hx = rr(x0 + r + 3, x1 - r - 3), hz = rr(z0 + r + 3, z1 - r - 3); for (let i = 0; i < c; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r; put(t, hx + Math.cos(a) * d, hz + Math.sin(a) * d); } };
    if (kind === 'cows') { herd('cow', 10, 8); herd('cow', 7, 6); inside('hay', 7); inside('bush', 5); }
    if (kind === 'sheep') { herd('sheep', 12, 7.5); herd('sheep', 8, 6); inside('bush', 7); inside('chicken', 4); }
    if (kind === 'pigs') { herd('pig', 11, 7.5); herd('pig', 7, 6); inside('pumpkin', 9); inside('hay', 4); }
    if (kind === 'orchard') { for (let x = x0 + 5; x < x1 - 3; x += 8) for (let z = z0 + 6; z < z1 - 3; z += 8) put('tree', x + rr(-1, 1), z + rr(-1, 1)); inside('chicken', 10); }
    if (['cows', 'sheep', 'pigs'].includes(kind)) {
      for (let x = x0 + 2; x < x1; x += 2.9) { put('fence', x, z0 + 1, 0); put('fence', x, z1 - 1, 0); }
      for (let z = z0 + 3; z < z1; z += 2.9) { put('fence', x0 + 1, z, 1.571); put('fence', x1 - 1, z, 1.571); }
    }
  }
  scatter('tree', 40, MAP.farm, 8); scatter('bush', 40, MAP.farm, 8);
  put('watertower', 14, -146, 0, true);
  for (const z of [-30, -80, -125]) put('billboard', 39, z, -.5, true);

  // Town, city and downtown share a street grid.
  const xs = [[-120, -90], [-90, -30], [-30, 30], [30, 90], [90, 120]];
  let row = 0;
  for (let z = MAP.farm; z > -MAP.len + 60; z -= MAP.rowH, row++) {
    const zone = z > MAP.town + 5 ? 'town' : z > MAP.city + 5 ? 'city' : 'down';
    for (const [a, b] of xs) {
      const edge = b - a < 40, x0 = a + (a === -120 ? 4 : 7), x1 = b - (b === 120 ? 4 : 7), cz = z - MAP.rowH / 2;
      if (edge) { for (let i = 0; i < 7; i++) put('tree', rr(x0, x1), cz + rr(-15, 15)); for (let i = 0; i < 5; i++) put('bush', rr(x0, x1), cz + rr(-15, 15)); if (zone !== 'town') put('watertower', (x0 + x1) / 2, cz); continue; }
      const cx = (a + b) / 2;
      if (zone === 'town') {
        if (row === 1 && a === -30) { put('church', cx, cz, 0); for (let i = 0; i < 12; i++) put('tree', rr(x0, x1), cz + rr(-14, 14)); }
        else for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
          const hx = x0 + 5.5 + i * 12, hz = cz + s * 9;
          if (R() < .9) put('house', hx, hz, s > 0 ? 0 : Math.PI);
          put('mailbox', hx + 4, cz + s * 16, 0); if (R() < .7) put('tree', hx + 6, hz + rr(-3, 3)); if (R() < .6) put('bush', hx - 3, cz + s * 15.5);
        }
      } else if (zone === 'city') {
        if (row === 6 && a === -90) { put('ferris', cx, cz, .3); for (let i = 0; i < 10; i++) put('tree', rr(x0, x1), cz + rr(-14, 14)); }
        else for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
          const hx = x0 + 7.5 + i * 15.5, hz = cz + s * 8.6;
          put(R() < .4 + (row - 4) * .1 ? 'apartment' : 'shop', hx, hz, s > 0 ? 0 : Math.PI);
          put('hydrant', hx + 7, cz + s * 16.5, 0);
        }
      } else for (let i = 0; i < 2; i++) for (const s of [-1, 1]) {
        put(R() < .8 ? 'skyscraper' : 'apartment', x0 + 11 + i * 24, cz + s * 9.4 , 0);
      }
      for (let i = 0; i < 4; i++) { put('lamp', x0 + 2 + i * 14, z - 5, 0); }
    }
    const cars = zone === 'town' ? 12 : 17;
    for (let i = 0; i < cars; i++) {
      const v = R() < .5, t = zone !== 'town' && R() < .22 ? 'bus' : 'car', lane = R() < .5 ? 1.9 : -1.9;
      if (v) put(t, pick(MAP.roadsX) + lane, z - rr(6, MAP.rowH - 6), lane > 0 ? Math.PI / 2 : -Math.PI / 2);
      else put(t, rr(-110, 110), z + lane, lane > 0 ? 0 : Math.PI);
    }
    scatter('bush', 5, z - MAP.rowH, z);
  }
  put('rocket', 0, -MAP.len + 26, 0, true);
  return { objs, grid, fields, seed };
}

export class Sim {
  // town: seed of the map · run: seed of what changes every run (golden cows, energy, UFO)
  constructor({ town = 1, run = 1, stats, moons = 0 }) {
    Object.assign(this, buildTown(town));
    this.st = stats; this.moons = moons;
    const R = this.R = rng(run * 7919 + 13);
    this.x = 12; this.z = 2; this.vx = 0; this.vz = 0;
    this.r = stats.r0; this.time = stats.time; this.elapsed = 0; this.over = false; this.moon = false;
    this.money = 0; this.combo = 0; this.comboT = 0; this.bestCombo = 0; this.eaten = {}; this.count = 0;
    this.gustCd = 0; this.gustT = 0; this.path = [[this.x, this.z]]; this.pathT = 0;
    this.ink = [{ x: this.x, z: this.z, t: 0, s: 0 }]; this.queue = []; this.lassos = 0; this.bestLasso = 0; this.call = false;
    this.cat = this.catOf(this.r); this.startCat = this.cat;
    const cows = this.objs.filter(o => o.t === 'cow');
    for (let i = 0; i < 3 && cows.length; i++) cows[Math.floor(R() * cows.length)].gold = true;
    this.orbs = [];
    for (let i = 0; i < 16; i++) this.orbs.push({ x: (R() - .5) * (MAP.w - 40), z: -18 - i * 43 - R() * 20, alive: true });
    if (R() < .4) { const o = { id: this.objs.length, t: 'ufo', x: (R() - .5) * 160, z: -40 - R() * 380, rot: 0, s: 1, tint: 0, alive: true }; this.objs.push(o); this.grid.add(o); }
    { const o = { id: this.objs.length, t: 'mayor', x: 30, z: -26 - R() * 14, rot: 0, s: 1, tint: 0, alive: true }; this.objs.push(o); this.grid.add(o); } // came out to say there is no storm
    this.ev = []; this._n = []; this.left = this.objs.length;
  }
  needOf(tier) { return CATS[tier]; }
  catOf(r) { let c = 0; while (c < 5 && r >= CATS[c + 1]) c++; return c; }
  get moonR() { return MOON_R; }
  // 0..1 towards the next category (or towards the Moon at F5)
  get progress() {
    const a = this.cat > this.startCat ? this.needOf(this.cat) : this.st.r0, b = this.cat < 5 ? this.needOf(this.cat + 1) : this.moonR;
    return Math.max(0, Math.min(1, (this.r - a) / (b - a)));
  }
  get reach() { return (this.r * 1.05 + .5) * this.st.pull * (this.gustT > 0 ? 1.75 : 1); }
  get speed() { return 13.5 * this.st.speed * (this.r / 1.7) ** .3 * (this.gustT > 0 ? 1.35 : 1); }
  // Seconds the line stays wet. Longer for big storms, which need bigger loops.
  get wet() { return this.st.wet * (this.r / 1.7) ** .25; }
  get gustMax() { return Math.max(4, 11 - this.st.gust * 1.1); }
  get mult() { return 1 + Math.min(1, Math.floor(this.combo / 15) * .1); }

  gust() {
    if (!this.st.gust || this.gustCd > 0 || this.over) return false;
    this.gustT = 1 + this.st.gust * .1; this.gustCd = this.gustMax; return true;
  }
  addTime(s) { this.time += s; this.over = false; }

  step(dt, ix, iz) {
    const ev = this.ev; ev.length = 0;
    if (this.over || this.moon) return ev;
    this.elapsed += dt; this.time -= dt;
    this.gustCd = Math.max(0, this.gustCd - dt); this.gustT = Math.max(0, this.gustT - dt);
    const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
    const sp = this.speed, k = 1 - Math.exp(-dt * 7);
    this.vx += (ix * sp - this.vx) * k; this.vz += (iz * sp - this.vz) * k;
    const lim = MAP.w / 2 - 2;
    this.x = Math.max(-lim, Math.min(lim, this.x + this.vx * dt));
    this.z = Math.max(-MAP.len + 8, Math.min(14, this.z + this.vz * dt));
    if ((this.pathT += dt) > .15) { this.pathT = 0; this.path.push([this.x, this.z, this.r]); }
    this.draw(); if (this.queue.length) this.queue = this.queue.filter(o => o.alive && (this.elapsed < o.due && this.time > 0 || void this.eat(o, TYPES[o.t], LASSO.money)));
    if (this.combo && (this.comboT -= dt) <= 0) { this.combo = 0; ev.push({ e: 'combo0' }); }

    const reach = this.reach, scare = reach + 7;
    for (const o of this.grid.near(this.x, this.z, scare + 8, this._n)) {
      const T = TYPES[o.t], dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz) || .01;
      const ok = this.r >= this.needOf(T.tier);
      if (d < reach + T.rad * .35 && ok) { this.eat(o, T); continue; }
      if (!ok && !o.due && d < this.r + T.rad) ev.push({ e: 'block', o, tier: T.tier });
      if (T.flee && d < scare && !o.due && !this.coach?.includes(o)) {
        o.x += dx / d * T.flee * dt; o.z += dz / d * T.flee * dt; o.rot = Math.atan2(-dz, dx); o.run = this.elapsed;
        this.grid.move(o); ev.push({ e: 'move', o });
      }
    }
    for (const b of this.orbs) if (b.alive && Math.hypot(b.x - this.x, b.z - this.z) < reach + 1.5) { b.alive = false; this.time += 2; ev.push({ e: 'orb', b }); }

    const c = this.catOf(this.r);
    if (c > this.cat) { this.cat = c; this.time += 4; ev.push({ e: 'cat', c }); }
    if (!this.call && (this.r >= this.moonR || this.left <= this.objs.length * .01)) { // (nothing left to grow on: she comes down anyway)
      this.call = true; this.time += 12; ev.push({ e: 'call' }); }
    if (this.moon) return ev;
    if (this.time <= 0) { this.time = 0; this.over = true; ev.push({ e: 'end' }); }
    return ev;
  }
  // The storm draws a line behind it that stays wet for a while. Touch the wet line again and the loop closes:
  // everything inside goes up, even things one category too big to swallow by touching them.
  draw() {
    const K = this.ink, L = K[K.length - 1], { x, z, r } = this, d = Math.hypot(x - L.x, z - L.z);
    while (K.length > 1 && this.elapsed - K[0].t > this.wet) K.shift();
    if (d < Math.max(.5, r * .2)) return; const p = { x, z, t: this.elapsed, s: L.s + d }, min = 5 * r + 4, touch = r * .6 + .5; K.push(p);
    for (let i = 0; i + 1 < K.length && p.s - K[i + 1].s > min; i++) {
      const a = K[i], b = K[i + 1], ux = b.x - a.x, uz = b.z - a.z, q = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1)));
      if (Math.hypot(a.x + ux * q - x, a.z + uz * q - z) < touch && this.close(K.slice(i + 1).map(k => [k.x, k.z]))) { this.ink = [p]; return; }
    }
  }
  close(poly) {
    let A = 0, cx = 0, cz = 0, R = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { A += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; cx += poly[i][0] / poly.length; cz += poly[i][1] / poly.length; }
    A = Math.abs(A) / 2; if (A < 3 * this.r * this.r + 10) return false; for (const [x, z] of poly) R = Math.max(R, Math.hypot(x - cx, z - cz));
    const inside = o => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > o.z !== poly[j][1] > o.z && o.x < (poly[j][0] - poly[i][0]) * (o.z - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };
    let got = this.grid.near(cx, cz, R, []).filter(o => !o.due && this.r >= this.needOf(Math.max(0, TYPES[o.t].tier - 1)) && inside(o));
    // Whoever is still learning cannot miss: a loop drawn near the group counts as drawn around it.
    if (this.coach) { const L = this.coach.filter(o => o.alive && !o.due), n = L.length || 1; if (Math.hypot(L.reduce((a, o) => a + o.x, 0) / n - cx, L.reduce((a, o) => a + o.z, 0) / n - cz) < R + 7) got = [...new Set([...got, ...L])]; }
    const far = o => Math.hypot(o.x - this.x, o.z - this.z); got.sort((a, b) => far(a) - far(b));
    got.forEach((o, i) => { o.due = this.elapsed + .12 + .55 * i / got.length; this.queue.push(o); });
    const back = got.length < 3 ? got.length * .3 : Math.min(LASSO.max, 1 + got.length * LASSO.ink); this.time += back;
    this.lassos++; this.bestLasso = Math.max(this.bestLasso, got.length); this.ev.push({ e: 'lasso', poly, back, got, n: got.length, big: got.filter(o => TYPES[o.t].tier > this.cat).length, x: cx, z: cz, R });
    if (this.call) { this.moon = true; const m = Math.round(EDITION.moon * this.st.money); this.money += m; this.ev.push({ e: 'moon', m, poly }); }
    return true;
  }
  // The nearest group ahead that is worth a loop, for whoever is still learning.
  group(rad = 6) {
    const can = this.grid.near(this.x, this.z - 14, 46, []).filter(o => { const T = TYPES[o.t]; return !o.due && this.r >= this.needOf(Math.max(0, T.tier - 1)) && T.rad < 2.5 && o.t !== 'fence' && o.t !== 'bush' && o.z < 0 && Math.abs(o.x) < MAP.w / 2 - 12; }); let best = null, top = 0;
    for (const c of can) { const L = can.filter(o => Math.hypot(o.x - c.x, o.z - c.z) < rad), q = L.length / (12 + Math.hypot(c.x - this.x, c.z - this.z + 10)); if (L.length > 3 && q > top) { top = q; best = L; } } return best;
  }
  eat(o, T, times = 1) {
    o.alive = false; this.left--; this.grid.del(o);
    this.combo++; this.comboT = 1.3; if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    // Growth slows a little for things far below your size, so you always want to move on.
    this.r = Math.sqrt(this.r * this.r + T.g * .62 ** Math.max(0, this.cat - T.tier) * this.st.grow * (o.gold ? 4 : 1) * (times > 1 ? LASSO.grow : 1));
    const v = Math.max(1, Math.round(T.val * times * this.st.money * this.mult * (o.gold ? 25 : 1)));
    this.money += v; this.count++; this.eaten[o.t] = (this.eaten[o.t] || 0) + 1;
    if (o.gold) { this.time += 3; this.golds = (this.golds || 0) + 1; }
    this.ev.push({ e: 'eat', o, v, T });
  }
}
