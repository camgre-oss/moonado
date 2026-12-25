// Plays the real game in Chromium, with simulated ads, and checks what must never break. Three visits at once.   node tools/check-flow.cjs
const assert = require('assert'), B = require('./browser.cjs');
const N = Math.round((Date.UTC(...(d => [d.getFullYear(), d.getMonth(), d.getDate()])(new Date())) - Date.UTC(2026, 11, 23)) / 864e5);
let browser, server; const errs = [];
async function visit(name, path, save, run) {
  const c = await browser.newContext({ viewport: { width: 420, height: 520 }, locale: 'en-US' }), p = await c.newPage(), T = Date.now(); B.watch(p, errs);
  await p.addInitScript(s => { window.MOONADO = { platform: 'demo', link: true }; if (s !== null && !localStorage.getItem('moonado1')) localStorage.setItem('moonado1', s); }, save === null || typeof save === 'string' ? save : JSON.stringify(save));
  const g = {
    p, c, st: (s, ms = 20000) => p.waitForFunction(s => __game.state === s, s, { timeout: ms }), js: (f, a) => p.evaluate(f, a), wait: ms => p.waitForTimeout(ms), text: id => p.evaluate(id => document.getElementById(id).textContent, id),
    async tap(id) { await p.waitForTimeout(480); await p.click('#' + id); }, async go() { await p.keyboard.down('ArrowUp'); await g.st('run'); await p.waitForTimeout(250); await p.keyboard.up('ArrowUp'); },
    end: money => p.evaluate(m => { const s = __game.sim; s.count = Math.max(s.count, 20); s.money = Math.max(s.money, m); s.time = .02; }, money),
    save: () => p.evaluate(() => JSON.parse(localStorage.getItem('moonado1'))),
    loop: () => p.evaluate(() => { const s = __game.sim, P = []; for (let i = 0; i < 24; i++) P.push([s.x + 60 + Math.cos(i / 24 * 6.28) * 60, s.z + Math.sin(i / 24 * 6.28) * 60]); const d = s.draw; s.draw = () => { s.draw = d; s.close(P); }; }) };
  await p.goto(server.url + path); await B.ready(p); await run(g); await c.close(); console.log('ok  ', name, ((Date.now() - T) / 1000).toFixed(0) + ' s');
}
const parts = [
  ['a run, the ink ad, the shop, sharing, coming back', '', null, async g => {
    const { p, js } = g; await p.click('#play'); await g.st('run'); await g.wait(500); assert(await js(() => __game.sim.z < 1.7), 'the button sets the storm off on its own'); await g.end(700); await g.st('news'); assert.equal((await g.save()).bank, 1050, 'pocket money plus damages, and no ad offer before the first page');
    await g.tap('again'); await g.st('ready'); await p.mouse.move(210, 300); await p.mouse.down(); await p.mouse.move(210, 240, { steps: 4 }); await g.st('run'); await g.wait(700); assert(await js(() => __game.sim.z < 1.5), 'dragging moves the storm'); await p.mouse.up();
    await g.end(700); await g.st('offer'); assert.equal((await g.save()).bank, 1750, 'the money is safe while the offer is open'); await g.tap('extYes'); await g.st('ready'); assert(await js(() => __game.sim.time >= 15), '15 more seconds'); await g.wait(600); assert(await js(() => __game.sim.time >= 15), 'they do not run before you move');
    await g.go(); await g.end(900); await g.st('news'); assert(await js(() => { const c = document.getElementById('photo'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4004) k += d[i] === 255; return k > 500; }), 'there is a photo');
    assert.equal((await g.save()).bank, 1950); await g.tap('x2'); await g.st('news'); assert.equal((await g.save()).bank, 2850, 'doubled'); assert(await js(() => document.getElementById('x2').hidden), 'only once');
    await p.click('[data-u=time]'); assert.equal((await g.save()).lv.time, 1); assert.equal((await g.save()).bank, 2550);
    await g.tap('bShare'); await g.wait(200); assert(await js(() => document.getElementById('shareImg').src.length > 5e4), 'a clipping'); await p.click('#shareBox .close'); await g.tap('again'); await g.st('ready'); assert.equal(await js(() => __game.sim.st.time), 33, 'the refill counts');
    await g.go(); await g.end(50); await g.st('offer'); await g.tap('extNo'); await g.st('news'); await p.reload(); await B.ready(p); const s = await g.save(); assert.equal(s.runs, 3); assert.equal(s.lv.time, 1, 'progress survives a reload');
    await g.tap('bAlbum'); await g.wait(500); assert.equal(await js(() => document.querySelectorAll('#cards article').length), 31); const code = await js(() => document.getElementById('code').value); assert.equal(JSON.parse(Buffer.from(code, 'base64').toString()).lv.time, 1, 'the moving code holds the save');
  }],
  ['the Moon and the next edition', '', { bank: 5000, runs: 7, loops: 3, lv: { time: 4, gust: 1 }, best: 20 }, async g => {
    const { p, js } = g; await g.go(); await p.keyboard.press('Space'); await g.wait(200); assert(await js(() => __game.sim.gustCd > 0), 'tantrum'); await js(() => { const s = __game.sim; s.r = 22.6; s.x = 0; s.z = -500; s.time = 30; s.eat(s.objs.find(o => o.alive && o.t === 'skyscraper'), { g: 1, val: 1, tier: 5 }); });
    await g.wait(500); assert(await js(() => __game.sim.call && __game.state === 'run'), 'being big enough is not enough'); await g.loop(); await g.st('cine'); let s = await g.save(); assert.equal(s.moons, 1, 'the Moon is saved at once, even if the tab is closed now'); assert.deepEqual(s.lv, {}); assert(s.bank > 24000);
    await g.st('poster', 40000); await g.tap('moonBtn'); await g.st('news'); assert.match(await js(() => document.querySelector('[data-u=time] u').textContent), /3,000/, 'prices follow inflation'); await g.tap('again'); await g.st('ready'); assert.equal(await js(() => __game.sim.st.money), 10); assert.equal(await js(() => document.documentElement.dataset.ed), '1'); s = await g.save(); assert.equal(s.moons, 1);
  }],
  ['a friend’s dare, the daily puzzle and the streak', `?d=${N}&c=1234`, { bank: 10, runs: 4, loops: 3, daily: { day: 0, best: 0, streak: 2 } }, async g => {
    const { p, js } = g; assert.match(await g.text('tag'), /1,234/); await js(n => { const d = new Date(Date.UTC(2026, 11, 23) + (n - 1) * 864e5); __game.S.daily.day = d.getUTCFullYear() * 1e4 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }, N);
    await g.go(); assert(await js(() => __game.run.daily), 'dragging on the cover takes the dare'); await g.end(2000); await g.st('offer'); await g.tap('extNo'); await g.st('news'); let s = await g.save(); assert.equal(s.daily.streak, 3); assert.equal(s.daily.best, 2000); assert.match(await g.text('deck'), /Dare met/);
    await g.tap('again'); await g.st('ready'); assert(await js(() => __game.run.daily), 'again means the same puzzle'); await g.go(); await g.end(10); await g.st('offer'); await g.tap('extNo'); await g.st('news'); assert.equal((await g.save()).daily.streak, 3); await g.tap('bHome'); await g.st('ready'); assert.match(await g.text('tag'), /Lasso the Moon/); assert.match(await g.text('dailySub'), /2,000/);
    await js(() => { const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + 864e5); } }; }); await g.tap('bDaily'); await g.st('ready'); assert.equal(await js(() => __game.run.day.n), N + 1, 'a tab left open gets the new puzzle');
  }],
  ['broken saves and two tabs', '', '{"lv":7,"bank":"x","daily":null,"coll":[1],"skin":"no","lang":"xx","moons":-3}', async g => {
    const { js, c } = g; assert.equal(await js(() => __game.S.bank), 0); assert.equal(await js(() => __game.S.moons), 0); const q = await c.newPage(); await q.goto(server.url); await B.ready(q); await q.evaluate(() => { const o = JSON.parse(localStorage.getItem('moonado1')); localStorage.setItem('moonado1', JSON.stringify({ ...o, bank: 777 })); }); await g.wait(400); assert.equal(await js(() => __game.S.bank), 777, 'the old tab learns what the new one did');
  }],
];
(async () => {
  [browser, server] = await Promise.all([B.launch(), B.serve('.')]); const only = process.argv[2], todo = parts.filter((_, i) => !only || only.includes(i)); let bad = 0;
  const lane = async () => { for (let x; (x = todo.shift());) try { await visit(...x); } catch (e) { bad++; console.error('FAIL', x[0], '\n    ', e.message.split('\n').slice(0, 6).join('\n     ')); } }; await Promise.all([lane(), lane(), lane()]);
  if (errs.length) { bad++; console.error('console errors:', errs.slice(0, 8)); } await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
