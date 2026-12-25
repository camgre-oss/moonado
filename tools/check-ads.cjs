// Runs the packages of dist/ against stand-ins of each ad SDK: ads that work, ads that fail, and SDKs that never answer.   npm run build && node tools/check-ads.cjs
const assert = require('assert'), fs = require('fs'), path = require('path'), B = require('./browser.cjs');
const LOG = 'window.__log=[];const L=n=>(...a)=>{__log.push(n)};window.__mode=window.__mode||"ok";';
const SDK = {
  crazygames: `${LOG}let muted=false,ls=[];window.__mute=v=>{muted=v;ls.forEach(f=>f())};window.CrazyGames={SDK:{environment:'crazygames',init:async()=>L('init')(),game:{get settings(){return{muteAudio:muted}},addSettingsChangeListener:f=>ls.push(f),loadingStart:L('load'),loadingStop:L('loaded'),gameplayStart:L('start'),gameplayStop:L('stop'),happytime:L('happy'),inviteLink:q=>'https://www.crazygames.com/game/moonado?'+new URLSearchParams(q),getInviteParam:()=>null},ad:{hasAdblock:async()=>false,requestAd(t,c){L('ad:'+t)();if(__mode==='silent')return;if(__mode==='fail')return setTimeout(()=>c.adError({code:'unfilled'}),30);c.adStarted();setTimeout(c.adFinished,60)}},data:{getItem:k=>localStorage.getItem('cg-'+k),setItem:(k,v)=>localStorage.setItem('cg-'+k,v)}}};`,
  poki: `${LOG}window.PokiSDK={init:async()=>L('init')(),gameLoadingFinished:L('loaded'),gameplayStart:L('start'),gameplayStop:L('stop'),shareableURL:async q=>'https://poki.com/en/g/moonado?'+new URLSearchParams(q),getURLParam:()=>'',commercialBreak:async f=>{L('ad:midgame')();if(__mode==='silent')return new Promise(()=>{});f&&f()},rewardedBreak:async f=>{L('ad:rewarded')();if(__mode==='silent')return new Promise(()=>{});if(__mode==='fail')return false;f&&f();return true}};`,
  web: `${LOG}const h=o=>{if(!o.type){L('config:'+(o.sound||''))();if(o.onReady&&__mode!=='silent')setTimeout(o.onReady,5);return}if(o.type==='reward'){if(__mode==='fail')return o.adBreakDone();return o.beforeReward(()=>{L('ad:rewarded')();o.beforeAd();setTimeout(()=>{o.adViewed();o.afterAd();o.adBreakDone()},60)})}L('ad:midgame')();o.beforeAd();setTimeout(o.adBreakDone,60)};const q=window.adsbygoogle;window.adsbygoogle={push:h};q.forEach(h);`,
};
(async () => {
  const b = await B.launch(); let bad = 0;
  async function visit(name, pkg, mode, run, save = { runs: 3, loops: 2 }) { // the very first run has no ink offer
    const c = await b.newContext({ viewport: { width: 420, height: 300 }, locale: 'en-US' }), p = await c.newPage(), errs = [], T = Date.now(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(([m, s]) => { window.__mode = m; if (s && !localStorage.getItem('moonado1')) localStorage.setItem('moonado1', s); }, [mode, save && JSON.stringify(save)]);
    await p.route('**/*', r => {
      const u = new URL(r.request().url()); if (u.host !== 'moonado.test') { if (!SDK[pkg]) errs.push('external request: ' + u); return r.fulfill({ contentType: 'text/javascript', body: SDK[pkg] || '' }); }
      const f = path.join(B.ROOT, 'dist', pkg, u.pathname === '/' ? 'index.html' : u.pathname); if (!fs.existsSync(f)) { errs.push('missing ' + u.pathname); return r.fulfill({ status: 404 }); }
      let body = fs.readFileSync(f); if (pkg === 'web' && f.endsWith('index.html')) body = String(body).replace('{"platform":"none",', '{"platform":"adsense","adsenseClient":"ca-pub-1",'); r.fulfill({ contentType: { '.html': 'text/html', '.woff2': 'font/woff2' }[path.extname(f)] || 'application/octet-stream', body });
    });
    const js = (f, a) => p.evaluate(f, a), st = (s, ms = 20000) => p.waitForFunction(s => __game.state === s, s, { timeout: ms }), log = () => js(() => window.__log || []), tap = async id => { await p.waitForTimeout(450); await js(i => document.getElementById(i).click(), id); };
    const play = async (money = 500, far = .8) => { await p.keyboard.down('ArrowUp'); await st('run'); await p.keyboard.up('ArrowUp'); await js(([m, far]) => { const s = __game.sim; s.count = 20; s.money = Math.max(s.money, m); s.r = s.st.r0 + (s.needOf(1) - s.st.r0) * far; s.time = .01; }, [money, far]); };
    try { await p.goto('https://moonado.test/'); await B.ready(p); await js(() => { window.__seen = new Set(); (function f() { __seen.add(__game.state); requestAnimationFrame(f); })(); }); await run({ p, js, st, log, tap, play, seen: s => js(s => __seen.has(s), s) }); assert(!errs.length, errs.join(' | ')); console.log('ok  ', name, ((Date.now() - T) / 1000).toFixed(0) + ' s'); } catch (e) { bad++; console.error('FAIL', name, '\n    ', e.message.split('\n').slice(0, 5).join(' '), errs.slice(0, 3)); } await c.close();
  }
  // ink ad → double → restart with an ad in between
  const whole = async ({ js, st, log, tap, play }) => {
    await play(); await st('offer'); await tap('extYes'); await st('ready'); assert(await js(() => __game.sim.time >= 15)); await play(900); await st('news'); const k = await js(() => __game.S.bank); await tap('x2'); await js(() => new Promise(r => setTimeout(r, 200))); await st('news'); assert.equal(await js(() => __game.S.bank), k + 900, 'doubled');
    await js(() => { __game.S.runs = 6; const n = Date.now; Date.now = () => n() + 4e5; }); await tap('again'); await st('ready'); const l = await log(); assert.equal(l.filter(x => x === 'ad:rewarded').length, 2); assert(l.includes('ad:midgame'), 'an ad between runs'); return l;
  };
  const jobs = [
    ['CrazyGames: everything works', 'crazygames', 'ok', async g => {
      assert.equal(await g.js(() => __game.S.bank), 4321, 'the save of the launch without ads is found'); const l = await whole(g); assert(['init', 'load', 'loaded', 'start', 'stop'].every(x => l.includes(x))); assert(l.indexOf('stop') < l.indexOf('ad:rewarded'));
      await g.play(); await g.st('news'); assert.equal((await g.log()).filter(x => x === 'ad:rewarded').length, 2, 'more ink only once per session');
    }, { bank: 4321, runs: 3, loops: 2 }],
    ['CrazyGames: no ink offer on a hopeless run, no reward without an ad', 'crazygames', 'fail', async ({ js, st, tap, play }) => { await play(500, .3); await st('news'); const k = await js(() => __game.S.bank); await tap('x2'); await js(() => new Promise(r => setTimeout(r, 200))); await st('news'); assert.equal(await js(() => __game.S.bank), k); assert(await js(() => document.getElementById('x2box').hidden), 'the coupon goes away'); }],
    ['CrazyGames: an SDK that never answers does not freeze the game', 'crazygames', 'silent', async ({ js, st, tap, play }) => { await play(); await st('offer'); await tap('extYes'); await st('news', 20000); assert(await js(() => __game.S.bank) >= 500); }],
    ['Poki: everything works', 'poki', 'ok', async g => { const l = await whole(g); assert(l.includes('loaded') && l.includes('start')); }],
    ['Poki: no reward without an ad', 'poki', 'fail', async ({ js, st, tap, play }) => { await play(); await st('offer'); await tap('extYes'); await st('news'); assert(await js(() => !__game.run.extended && __game.S.bank < 1000)); }],
    ['own site with Google ads: everything works', 'web', 'ok', async g => { const l = await whole(g); assert(l.includes('config:on')); await g.js(() => document.getElementById('bSound').click()); assert((await g.log()).includes('config:off'), 'Google knows about the mute'); assert(!await g.js(() => document.getElementById('priv').hidden), 'privacy link on the cover'); }],
    ['own site with an ad blocker: no offers, no waiting', 'web', 'silent', async ({ js, st, tap, play, seen }) => { await play(); await st('news'); assert(!await seen('offer') && !await seen('wait'), 'never made to wait'); assert(await js(() => document.getElementById('x2box').hidden)); await js(() => { __game.S.runs = 9; const n = Date.now; Date.now = () => n() + 4e5; }); await tap('again'); await st('ready'); assert(!await seen('wait'), 'never made to wait'); }],
    ['no-ads package: no offers, no outside requests', 'crazygames-basic', 'ok', async ({ js, st, play, seen }) => { await play(); await st('news'); assert(!await seen('offer') && !await seen('wait'), 'never made to wait'); assert(await js(() => document.getElementById('x2box').hidden)); }],
  ];
  const only = process.argv[2]; if (only) jobs.splice(0, 99, ...jobs.filter((_, i) => only.includes(i))); // digits pick visits
  const lane = async () => { for (let j; (j = jobs.shift());) await visit(...j); }; await Promise.all([lane(), lane(), lane(), lane()]); await b.close(); process.exit(bad ? 1 : 0);
})();
