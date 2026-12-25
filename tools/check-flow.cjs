// Moon ending, seasons, ads, shop, daily, collection and share: node tools/shot2.cjs <outdir> [w] [h] [lang] [tag] [touch]
const { chromium } = require('playwright'); const assert = require('assert'); const [,, out, w = 1280, h = 720, lang = 'en', tag = 'e', touch] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, locale: lang, hasTouch: !!touch, isMobile: !!touch })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && errs.push(m.text()));
  const st = (s, ms = 12000) => p.waitForFunction(s => __game.state === s, s, { timeout: ms }), snap = n => p.screenshot({ path: `${out}/${tag}${n}.png` });
  await p.goto(process.env.URL || 'http://localhost:8123/'); await p.waitForFunction(() => window.__game?.state === 'ready', null, { timeout: 20000 });
  // Run 1 with a real drag, then the extra-time ad
  await p.mouse.move(w / 2, h / 2); await p.mouse.down(); await p.mouse.move(w / 2, h / 2 - 60, { steps: 4 }); await st('run'); await p.waitForTimeout(800); assert(await p.evaluate(() => __game.sim.z < 1), 'drag moves the storm');
  await p.evaluate(() => { __game.sim.count = 20; __game.sim.time = .05; }); await st('offer'); await p.mouse.up(); await p.evaluate(() => document.getElementById('extYes').click()); await p.waitForTimeout(400); await snap('6-ad'); await st('run'); assert(await p.evaluate(() => __game.sim.time > 10), 'ad gave 15 s');
  // Moon
  await p.evaluate(() => { const s = __game.sim; s.r = 22.9; s.x = 0; s.z = -560; }); await p.keyboard.down('ArrowUp'); await st('cine'); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(1900); await snap('7-cine'); await st('moonwin', 20000); await p.waitForTimeout(500); await snap('8-moon');
  await p.evaluate(() => document.getElementById('moonBtn').click()); await st('news'); await p.waitForTimeout(400); await snap('9-news');
  const bank = await p.evaluate(() => __game.S.bank); await p.evaluate(() => document.getElementById('x2').click()); await p.waitForTimeout(3800); assert(await p.evaluate(() => __game.S.bank) > bank * 1.9, 'doubled');
  await p.evaluate(() => document.querySelector('[data-u=gust]').click()); assert.equal(await p.evaluate(() => __game.S.lv.gust), 1);
  await p.evaluate(() => document.getElementById('bShare').click()); await p.waitForTimeout(500); await snap('A-share'); await p.evaluate(() => document.querySelector('#shareBox .close').click());
  await p.evaluate(() => document.getElementById('again').click()); await st('ready'); assert.equal(await p.evaluate(() => __game.S.moons), 1); await p.keyboard.down('ArrowUp'); await st('run'); await p.keyboard.press('Space'); await p.waitForTimeout(1500); await p.keyboard.up('ArrowUp'); assert(await p.evaluate(() => __game.sim.gustCd > 0), 'gust'); await snap('B-season2');
  // Reload keeps progress; daily; collection
  await p.reload(); await p.waitForFunction(() => window.__game?.state === 'ready', null, { timeout: 20000 }); assert.equal(await p.evaluate(() => __game.S.moons), 1); await p.evaluate(() => document.getElementById('bAlbum').click()); await p.waitForTimeout(300); await snap('C-album'); await p.evaluate(() => { document.querySelector('#album .close').click(); document.getElementById('bDaily').click(); }); await p.waitForTimeout(700); await snap('D-daily');
  console.log(tag, 'flow OK, errors:', errs.length ? errs : 'none'); await b.close();
})().catch(e => { console.error(tag, 'FAIL', e.message); process.exit(1); });
