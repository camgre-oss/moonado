// Takes a picture of every screen of the real game, for portals, the press or your own eyes.   node tools/screens.cjs <folder> [width] [height] [en|es|pt] [phone]
// TOWN=Teruel writes a town on the paper.
const B = require('./browser.cjs'), fs = require('fs'); const [,, out = 'screens', w = 1280, h = 720, lang = 'en', phone] = process.argv, { TOWN = '' } = process.env;
(async () => {
  const s = await B.serve(), b = await B.launch(), p = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, locale: lang, hasTouch: !!phone, isMobile: !!phone })).newPage(), errs = []; B.watch(p, errs); fs.mkdirSync(out, { recursive: true });
  let n = 0; const snap = async name => { await p.screenshot({ path: `${out}/${++n}-${name}.png` }); }, js = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), st = k => p.waitForFunction(k => k.includes(__game.state), k, { timeout: 30000 });
  // Puts the storm somewhere and draws a loop of radius R beside it.
  const at = (r, x, z) => js(([r, x, z]) => { const s = __game.sim; Object.assign(s, { r, x, z, time: 50 }); s.cat = s.catOf(r); __game.world.colour(s.cat); __game.cut(); }, [r, x, z]);
  const loop = R => js(R => { const s = __game.sim, P = []; for (let i = 0; i < 30; i++) P.push([s.x + R + Math.cos(i / 30 * 6.28 + 3.1) * R, s.z + Math.sin(i / 30 * 6.28 + 3.1) * R]); const d = s.draw; s.draw = function () { s.draw = d; s.close(P); }; }, R);
  await p.goto(s.url + (TOWN ? '?t=' + encodeURIComponent(TOWN) : '')); await B.ready(p); await js(() => { __game.S.loops = 9; }); await wait(2200); await snap('cover');
  await p.keyboard.down('ArrowUp'); await st(['run']); await at(2.2, 10, 0); await wait(900); await loop(11); await wait(350); await snap('hens');
  await at(9, -20, -215); await wait(900); await loop(26); await wait(350); await snap('houses'); await at(15, 0, -430); await wait(900); await loop(40); await wait(350); await snap('downtown');
  await js(() => { const s = __game.sim; Object.assign(s, { r: 23.5 * (s.hard || 1), x: 0, z: -520, time: 60, call: true }); __game.cut(); }); await wait(600); await p.keyboard.up('ArrowUp'); await loop(60); await st(['cine']); await wait(2300); await snap('moon'); await st(['poster']); await wait(700); await snap('wanted'); await js(() => document.getElementById('moonBtn').click());
  await st(['news']); await wait(1500); await snap('front-page'); await js(() => document.getElementById('bShare').click()); await wait(700); await snap('clipping'); console.log(n, 'pictures in', out, errs.length ? errs.slice(0, 5) : ''); await b.close(); s.close();
})().catch(e => { console.error(e.message); process.exit(1); });
