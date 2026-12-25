// Plays the whole progression with a greedy bot and prints how long it takes to reach the Moon.
//   node tools/balance.mjs [skill 0..1] [runs] [nolasso]     prints every run
//   node tools/balance.mjs check                             fails if an edition becomes too short or too long
import { Sim } from '../js/sim.js';
import { TYPES, UPGRADE_IDS, costOf, statsOf, maxLevel, DAILY_LEVELS } from '../js/data.js';
const CHECK = process.argv[2] === 'check', skill = +(CHECK ? .5 : process.argv[2] ?? .75), RUNS = +(process.argv[3] ?? 60);
const LASSO = process.argv[4] !== 'nolasso';
export function play(sim, skill, seed = 1) {
  let tx = 0, tz = -20, t = 0, ring = null, rate = 0, rnd = Math.sin(seed) * 1e4; const R = () => (rnd = (rnd * 16807 + 11) % 2147483647, Math.abs(rnd) / 2147483647);
  const g = o => TYPES[o.t].g * .62 ** Math.max(0, sim.cat - TYPES[o.t].tier);
  while (!sim.over && !sim.moon) {
    if ((t -= 1 / 30) <= 0 && !ring) {
      t = .35 + (1 - skill) * .9; let best = 0; // reaction time
      const look = 30 + sim.r * 5, all = sim.grid.near(sim.x, sim.z, look, []);
      for (const o of all) {
        const T = TYPES[o.t]; if (sim.r < sim.needOf(T.tier)) continue;
        const d = Math.hypot(o.x - sim.x, o.z - sim.z), s = (T.g + .05) / (d + 4) ** 1.2 * (1 - R() * (1 - skill));
        if (s > best) { best = s; tx = o.x; tz = o.z; }
      }
      if (!best) { tz = sim.z - 40; tx = sim.x * .8; }
      // Lasso: is there a group nearby worth a detour around it?
      if (LASSO && (sim.call || R() < .25 + skill * .6)) {
        const rad = Math.min(sim.speed * sim.wet * .82 / 6.283, 9 + sim.r * 3.2), can = all.filter(o => sim.r >= sim.needOf(Math.max(0, TYPES[o.t].tier - 1))); let top = rate * (1.6 - skill * .5);
        if (sim.call) { const rad = sim.r * 1.35; ring = { x: sim.x - Math.sign(sim.x || 1) * rad, z: sim.z, rad, n: sim.lassos, t: sim.elapsed + 12 }; }
        else for (let k = 0; k < 14 && can.length; k++) {
          const c = can[Math.floor(R() * can.length)], d = Math.hypot(c.x - sim.x, c.z - sim.z); if (d > look) continue; let sum = 0;
          for (const o of can) if (Math.hypot(o.x - c.x, o.z - c.z) < rad * .85) sum += g(o) * 1.8;
          const v = sum / ((Math.abs(d - rad) + 6.283 * rad) / sim.speed); if (v > top) { top = v; ring = { x: c.x, z: c.z, rad, a: Math.atan2(sim.z - c.z, sim.x - c.x), n: sim.lassos, t: sim.elapsed + (Math.abs(d - rad) + 8 * rad) / sim.speed }; }
        }
      }
      if (R() < skill) sim.gust();
    }
    if (ring) { const a = Math.atan2(sim.z - ring.z, sim.x - ring.x), off = Math.hypot(sim.x - ring.x, sim.z - ring.z) - ring.rad, wob = (1 - skill) * .25 * Math.sin(sim.elapsed * 5), b = a + (Math.abs(off) < ring.rad * .3 ? .45 : .25); tx = ring.x + Math.cos(b) * ring.rad * (1 + wob); tz = ring.z + Math.sin(b) * ring.rad * (1 + wob); if (sim.lassos > ring.n || sim.elapsed > ring.t) { ring = null; t = 0; } }
    const dx = tx - sim.x, dz = tz - sim.z, d = Math.hypot(dx, dz) || 1, r0 = sim.r; if (d < 1 && !ring) t = 0;
    sim.step(1 / 30, dx / d, dz / d); if (!ring) rate += ((sim.r ** 2 - r0 ** 2) / sim.st.grow * 30 - rate) * .012;
  }
  return sim;
}
// Runs needed for each of the first Moons.
function campaign(skill, editions, print, seed = 0) {
  let lv = {}, bank = 0, moons = 0, total = 0, since = 0; const need = [];
  for (let i = 1; i <= RUNS && moons < editions; i++) {
    const s = play(new Sim({ town: moons + 1, run: i + seed, stats: statsOf(lv, moons), moons }), skill, i + seed), bought = []; bank += s.money; total += s.elapsed + 12; if (s.moon) { need.push(i - since); since = i; moons++; lv = {}; }
    for (;;) { const o = UPGRADE_IDS.filter(u => (lv[u] || 0) < maxLevel(u)).map(u => [costOf(u, lv[u] || 0, moons), u]).sort((a, b) => a[0] - b[0])[0]; if (!o || o[0] > bank) break; bank -= o[0]; lv[o[1]] = (lv[o[1]] || 0) + 1; bought.push(o[1]); }
    if (print) console.log(`${String(i).padStart(2)} F${s.startCat}->F${s.cat} r=${s.r.toFixed(1).padStart(4)} ${s.elapsed.toFixed(0)}s $${s.money} n=${s.count} loops=${s.lassos}(${s.bestLasso}) +${bought.length} upg | ${(total / 60).toFixed(1)} min${s.moon ? '  *** MOON ***' : ''}`);
  }
  return { need, min: total / 60 };
}
const daily = (seed, skill) => play(new Sim({ town: seed, run: seed, stats: statsOf(DAILY_LEVELS) }), skill);
if (process.argv[1].endsWith('balance.mjs')) {
  if (CHECK) {
    let bad = 0; const say = (ok, s) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', s); };
    for (const k of [.2, .5, .85]) { const { need, min } = campaign(k, 3); say(need.length === 3 && need[0] >= 4 && need[0] <= 16 && need.slice(1).every(n => n >= 3 && n <= 14), `skill ${k}: runs per Moon ${need.join(', ')} (${min.toFixed(0)} min)`); }
    const d = [20261225, 20261226, 20270101].map(s => daily(s, .5)); say(d.every(s => s.money > 500 && s.money < 15000), `daily: ${d.map(s => '$' + s.money).join(', ')}`); if (bad) process.exit(1);
  } else { campaign(skill, 4, true); const d = daily(20261224, skill); console.log('daily:', d.money, 'F' + d.cat, d.elapsed.toFixed(0) + 's', 'objs', d.objs.length); }
}
