// Plays the whole progression with a greedy bot and prints how long it takes to reach the Moon.
//   node tools/balance.mjs [skill 0..1] [runs]
import { Sim } from '../js/sim.js';
import { TYPES, UPGRADE_IDS, costOf, statsOf, maxLevel, DAILY_LEVELS } from '../js/data.js';
const skill = +(process.argv[2] ?? .75), RUNS = +(process.argv[3] ?? 45);
export function play(sim, skill, seed = 1) {
  let tx = 0, tz = -20, t = 0, rnd = Math.sin(seed) * 1e4; const R = () => (rnd = (rnd * 16807 + 11) % 2147483647, Math.abs(rnd) / 2147483647);
  while (!sim.over && !sim.moon) {
    if ((t -= 1 / 30) <= 0) {
      t = .35 + (1 - skill) * .9; let best = 0; // reaction time
      const look = 30 + sim.r * 5;
      for (const o of sim.grid.near(sim.x, sim.z, look, [])) {
        const T = TYPES[o.t]; if (sim.r < sim.needOf(T.tier)) continue;
        const d = Math.hypot(o.x - sim.x, o.z - sim.z), s = (T.g + .05) / (d + 4) ** 1.2 * (1 - R() * (1 - skill));
        if (s > best) { best = s; tx = o.x; tz = o.z; }
      }
      if (!best) { tz = sim.z - 40; tx = sim.x * .8; }
      if (R() < skill) sim.gust();
    }
    const dx = tx - sim.x, dz = tz - sim.z, d = Math.hypot(dx, dz) || 1; if (d < 1) t = 0;
    sim.step(1 / 30, dx / d, dz / d);
  }
  return sim;
}
if (process.argv[1].endsWith('balance.mjs')) {
  const lv = {}; let bank = 0, moons = 0, total = 0;
  for (let i = 1; i <= RUNS; i++) {
    const s = play(new Sim({ town: moons + 1, run: i, stats: statsOf(lv, moons), moons }), skill, i);
    bank += s.money; total += s.elapsed + 12; let bought = [];
    for (;;) { const o = UPGRADE_IDS.filter(u => (lv[u] || 0) < maxLevel(u, moons)).map(u => [costOf(u, lv[u] || 0), u]).sort((a, b) => a[0] - b[0])[0]; if (!o || o[0] > bank) break; bank -= o[0]; lv[o[1]] = (lv[o[1]] || 0) + 1; bought.push(o[1]); }
    console.log(`${String(i).padStart(2)} F${s.startCat}->F${s.cat} r=${s.r.toFixed(1).padStart(4)} ${s.elapsed.toFixed(0)}s $${s.money} n=${s.count} combo=${s.bestCombo} +${bought.length} upg | ${(total / 60).toFixed(1)} min${s.moon ? '  *** MOON ***' : ''}`);
    if (s.moon && ++moons >= 4) break;
  }
  const d = play(new Sim({ town: 20261224, run: 20261224, stats: statsOf(DAILY_LEVELS) }), skill); console.log('daily:', d.money, 'F' + d.cat, d.elapsed.toFixed(0) + 's', 'objs', d.objs.length);
}
