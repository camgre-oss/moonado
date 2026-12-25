// Deterministic frame-by-frame capture for covers and trailers.
//   node tools/capture.cjs cover <out.png> <w> <h>
//   node tools/capture.cjs clip <dir> <w> <h> <scene 0-3> [dpr]
const { chromium } = require('playwright'), fs = require('fs'); const [,, mode, out, w, h, sc = 0, dpr = 1] = process.argv;
const FPS = 30, SC = [ // start, size, boosted growth, seconds
  { x: 12, z: 2, r: 1.8, grow: 2, sec: 4.6 }, { x: -20, z: -165, r: 7.4, grow: 1.5, sec: 4.2 }, { x: 0, z: -440, r: 14, grow: 1.6, sec: 4.6 }, { x: 0, z: -600, r: 22.4, grow: 9, sec: 5.6, ahead: true } ];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, locale: 'en' })).newPage(); p.on('pageerror', e => console.error(e.message));
  await p.addInitScript(() => { let cb; window.requestAnimationFrame = f => (cb = f, 1); let ms = 1000; window.__step = (n = 1) => { for (let i = 0; i < n; i++) { ms += 1000 / 30; const f = cb; f(ms); } document.getAnimations().forEach(a => { a.pause(); a.currentTime = (a.currentTime || 0) + 1000 / 30 * n; if (a.currentTime > a.effect.getComputedTiming().endTime) a.finish(); }); }; });
  await p.goto(process.env.URL || 'http://localhost:8123/'); await p.waitForFunction(() => window.__game?.state === 'ready');
  await p.evaluate(() => { document.getElementById('boot').remove(); window.__auto = () => { const g = __game, s = g.sim; let best = 0, tx = s.x, tz = s.z - 30; for (const o of s.grid.near(s.x, s.z, 24 + s.r * 4, [])) { const T = __types[o.t]; if (s.r < s.needOf(T.tier)) continue; const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz), v = (T.g + .05) / (d + 5) * (dz < 2 ? 1 : .25); if (v > best) { best = v; tx = o.x; tz = o.z; } } const d = Math.hypot(tx - s.x, tz - s.z) || 1; g.input.jx = (g.input.jx || 0) * .75 + (tx - s.x) / d * .25; g.input.jz = (g.input.jz || 0) * .75 + (tz - s.z) / d * .25; }; });
  await p.evaluate(async () => { window.__types = (await import(new URL('js/data.js', location.href).href)).TYPES; });
  const setup = c => p.evaluate(c => { const g = __game; g.newRun(false); const s = g.sim; Object.assign(s, { x: c.x, z: c.z, r: c.r, time: 60, cat: s.catOf(c.r) }); s.st = { ...s.st, grow: c.grow, money: 40 }; if (c.ahead) for (const o of s.objs) if (o.z > c.z + 16) { s.grid.del(o); o.alive = false; o.z = 900; } for (const k in __types) if (!c.first) g.S.coll[k] = g.S.coll[k] || 1; g.input.jz = -1; __step(1); }, c);
  if (mode === 'cover') {
    const P = +h > +w, Q = +h === +w;
    await p.addStyleTag({ content: `#hud,#pops,#shout,#ticker,#gust,#stick,#title p,#drag,#title nav,#corner{display:none!important}#title{padding-top:${P ? 6 : 4}vh!important}h1{font-size:${P || Q ? 26.5 : 18.5}vw!important}` });
    await p.evaluate(m => {
      const g = __game; g.newRun(false, true); const s = g.sim; s.r = 3.4; s.x = -2; s.z = -98; s.cat = 2; window.__cover = m;
      const want = ['cow', 'house', 'pig', 'car', 'cow', 'chicken', 'cow', 'tractor', 'sheep', 'bus', 'cow', 'pumpkin', 'car', 'chicken', 'cow', 'pig', 'house', 'hay', 'cow', 'chicken', 'car', 'cow'];
      __step(20); let i = 0; for (const t of want) { const o = s.objs.find(o => o.t === t && o.alive && Math.hypot(o.x - s.x, o.z - s.z) > 30); if (o) { s.grid.del(o); o.alive = false; o.x = s.x + Math.cos(i * 2.4) * 7; o.z = s.z + Math.sin(i * 2.4) * 7; g.world.eat(o, 7); g.world.orbiters.at(-1).dur = 2.9; } __step(3); i++; }
    }, P ? [.36, .22, .2, 44, 6.5, .02] : Q ? [.46, .12, .2, 40, 6, -.02] : [.44, .06, .23, 34, 6, -.05]);
    await p.screenshot({ path: out, timeout: 90000 });
  } else {
    fs.mkdirSync(out, { recursive: true }); const c = SC[sc]; await setup({ ...c, first: sc == 0 }); await p.addStyleTag({ content: '#shout{z-index:4}#moonWin .btn,#moonWin p{display:none!important}' }); await p.evaluate(n => { for (let i = 0; i < n; i++) { __auto(); __step(1); } }, 8);
    for (let i = 0; i < c.sec * FPS; i++) { await p.evaluate(() => { __auto(); __step(1); }); await p.screenshot({ path: `${out}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  }
  await b.close(); console.log('ok', out);
})().catch(e => { console.error(e); process.exit(1); });
