// Opens the published pages in a real browser and plays for a moment.   node tools/check-live.cjs https://camgre-oss.github.io/moonado/
const assert = require('assert'), B = require('./browser.cjs'), site = (process.argv[2] || '').replace(/\/?$/, '/');
(async () => {
  if (!/^https?:/.test(site)) throw new Error('Which address?   node tools/check-live.cjs https://…/'); const browser = await B.launch(); let bad = 0;
  const visit = async (name, path, test) => {
    const c = await browser.newContext({ viewport: { width: 420, height: 640 }, locale: 'en-US' }), p = await c.newPage(), errs = [], T = Date.now(), text = id => p.textContent('#' + id); B.watch(p, errs); p.setDefaultTimeout(15000);
    p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); else if (!r.url().startsWith(site) && !/^(data|blob):/.test(r.url())) errs.push('asks another site: ' + r.url()); }); p.on('requestfailed', r => errs.push('failed: ' + r.url()));
    try { await p.goto(site + path); await B.ready(p); await test(p, text); assert.deepEqual(errs, []); console.log('ok  ', name, ((Date.now() - T) / 1000).toFixed(0) + ' s'); } catch (e) { bad++; console.log('FAIL', name, e.message, errs); }
    await c.close();
  };
  const lang = p => p.evaluate(() => document.documentElement.lang);
  await Promise.all([
    visit('front page: a run from start to the front page of the paper', '', async (p, text) => {
      assert.equal(await lang(p), 'en'); await p.click('#play'); await p.waitForFunction(() => __game.state === 'run'); await p.keyboard.down('ArrowUp'); await p.waitForFunction(() => __game.sim.count > 0, null, { timeout: 60000 }); await p.keyboard.up('ArrowUp');
      await p.evaluate(() => { __game.sim.time = .02; }); await p.waitForFunction(() => __game.state === 'news', null, { timeout: 40000 }); assert((await text('headline')).length > 5, 'a headline');
      const cover = await p.getAttribute('meta[property="og:image"]', 'content'), here = /127\.0\.0\.1|localhost/.test(site); assert(here || cover.startsWith(site), cover); const img = await p.request.get(here ? site + cover.split('/').pop() : cover); assert(img.ok() && /image/.test(img.headers()['content-type']), 'the picture for shared links'); assert((await p.request.get(site + 'privacy.html')).ok(), 'the privacy page');
    }),
    visit('Spanish page with a town in the link', 'es/?t=Teruel', async (p, text) => { assert.equal(await lang(p), 'es'); assert.match(await text('townNow'), /Teruel/); }),
    visit('Portuguese page', 'pt/', async p => { assert.equal(await lang(p), 'pt'); }),
  ]);
  await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
