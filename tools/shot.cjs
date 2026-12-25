// Drives the real game in Chromium and takes screenshots: node tools/shot.cjs <outdir> [w] [h] [lang] [tag] [touch]
const { chromium } = require('playwright'); const [,, out, w = 1280, h = 720, lang = 'es', tag = 'd', touch] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, locale: lang, hasTouch: !!touch, isMobile: !!touch })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && errs.push(m.text()));
  await p.goto(process.env.URL || 'http://localhost:8123/'); await p.waitForFunction(() => window.__game?.state === 'ready', null, { timeout: 20000 }); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${tag}1-title.png` });
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(4500); await p.screenshot({ path: `${out}/${tag}2-run.png` }); await p.keyboard.up('ArrowUp');
  // jump to a big storm downtown
  await p.evaluate(() => { const s = __game.sim; s.r = 15; s.x = 0; s.z = -500; s.time = 60; }); await p.keyboard.down('ArrowUp'); await p.waitForTimeout(4500); await p.screenshot({ path: `${out}/${tag}3-city.png` }); await p.keyboard.up('ArrowUp');
  await p.evaluate(() => { __game.sim.time = .05; }); await p.waitForFunction(() => __game.state === 'offer', null, { timeout: 9000 }); await p.screenshot({ path: `${out}/${tag}4-offer.png` }); await p.evaluate(() => document.getElementById('extNo').click());
  await p.waitForFunction(() => __game.state === 'news', null, { timeout: 9000 }); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${tag}5-news.png` });
  console.log(tag, 'errors:', errs.length ? errs : 'none', 'quality', await p.evaluate(() => __game.q)); await b.close();
})().catch(e => { console.error(tag, e.message); process.exit(1); });
