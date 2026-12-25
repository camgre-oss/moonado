// Covers and trailers, frame by frame, from the real game. tools/trailers.mjs turns the frames into videos.
//   node tools/capture.cjs cover <out.png> <w> <h>
//   node tools/capture.cjs clip <dir> <w> <h> <scene> [dpr] [from] [to]     frames of one scene as numbered pictures; CAP=en|es|pt adds the cuttings, HUD=0 hides the counters
//   node tools/capture.cjs end <dir> <w> <h> 0 [dpr]                        frames of the closing card; LINK=… adds an address, TOWN=… makes it that town's front page
//   node tools/capture.cjs sound <out.wav> <w> <h>                          the sound of all scenes in a row, in time with the pictures
//   node tools/capture.cjs times - <w> <h>                                  when each loop closes, to choose where scenes start
const fs = require('fs'), B = require('./browser.cjs'); const [,, mode, out, w, h, sc = 0, dpr = 1, from = 0, to = 1e9] = process.argv, FPS = 30;
// Where each scene starts, how big the storm is, how long it lasts, and what the pen does.
const SC = process.env.SC ? JSON.parse(process.env.SC) : [
  { x: 12, z: 2, r: 1.75, pre: 1.5, sec: 2.9, loops: ['chicken', 'hay'], cap: { en: 'Hens missing.', es: 'Faltan gallinas.', pt: 'Sumiram galinhas.' } },
  { x: 0, z: -100, r: 3.6, pre: 1.7, sec: 2.8, loops: ['cow', 'sheep', 'pig'], cap: { en: 'Cows too.', es: 'Y vacas.', pt: 'E vacas.' } },
  { x: -40, z: -230, r: 9, pre: 2, sec: 2.8, loops: ['house', 'car', 'tree', 'bus'], cap: { en: 'Also, the town.', es: 'También el pueblo.', pt: 'A cidade também.' } },
  { x: 30, z: -450, r: 16, pre: 3.1, sec: 3, loops: ['apartment', 'skyscraper', 'car', 'bus'], cap: { en: 'Downtown: gone.', es: 'El centro ya no está.', pt: 'O centro já era.' } },
  { x: 0, z: -560, r: 23, sec: 7.4, moon: true, cap: { en: 'Surely not the Moon.', es: 'La Luna no será, ¿no?', pt: 'A Lua não, né?' } },
];
const { CAP, HUD, LINK = '', TOWN = '' } = process.env, TAG = { en: 'Lasso the Moon.', es: 'Échale el lazo a la Luna.', pt: 'Lace a Lua.' };
if (TOWN && !process.env.SC) SC[2].cap = { en: `Also, ${TOWN}.`, es: `También ${TOWN}.`, pt: `${TOWN} também.` };
// The page is driven by hand: every step is one thirtieth of a second, and chance is always the same.
const hands = () => {
  let cb, ms = 1000, seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; window.__seed = n => { seed = n; }; window.requestAnimationFrame = f => (cb = f, 1); const every = []; const SI = window.setInterval; window.setInterval = (f, t) => t === 60 ? every.push(f) : SI(f, t);
  window.__clock = 0; window.__step = (n = 1) => { for (let i = 0; i < n; i++) { ms += 1000 / 30; window.__clock += 1 / 30; every.forEach(f => f()); const f = cb; f(ms); } document.getAnimations().forEach(a => { try { a.pause(); a.currentTime = (a.currentTime || 0) + 1000 / 30 * n; if (a.currentTime >= a.effect.getComputedTiming().endTime) a.finish(); } catch {} }); };
};
const deaf = secs => { const o = new OfflineAudioContext(2, 48000 * secs, 48000); window.__audio = o; window.AudioContext = function () { return new Proxy(o, { get(t, k) { if (k === 'currentTime') return window.__clock; if (k === 'state') return window.__quiet ? 'suspended' : 'running'; if (k === 'resume' || k === 'suspend') return async () => {}; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } }); }; };
// Draws loops around the best group in sight, or eats its way forward.
const pilot = () => {
  let ring = null; window.__pilotReset = () => { ring = null; };
  window.__pilot = c => {
    const g = __game, s = g.sim; if (g.state === 'cine' || g.state === 'poster') return; let tx, tz;
    if (c.moon) { const R = s.r * 1.3; ring ||= { x: s.x + R, z: s.z, R, a: Math.PI }; }
    else if (!ring || s.lassos > ring.n || s.elapsed > ring.t) {
      const T = __types, all = s.grid.near(s.x, s.z, 26 + s.r * 5, []).filter(o => c.loops.includes(o.t) && !o.due), R = Math.min(s.speed * s.wet * .8 / 6.283, 6.5 + s.r * 2.1); let top = 0; ring = null;
      for (const o of all) { const dz = o.z - s.z, dx = o.x - s.x, d = Math.hypot(dx, dz); if (dz > 4 || Math.abs(dx) > d * .8 + 3) continue; let n = 0; for (const q of all) if (Math.hypot(q.x - o.x, q.z - o.z) < R * .82) n += .3 + T[q.t].g; const v = n / (Math.abs(d - R) + 6.283 * R); if (v > top) { top = v; ring = { x: o.x, z: o.z, R, n: s.lassos, t: s.elapsed + (d + 8 * R) / s.speed }; } }
    }
    if (ring) { const a = Math.atan2(s.z - ring.z, s.x - ring.x), off = Math.hypot(s.x - ring.x, s.z - ring.z) - ring.R, b = a + (Math.abs(off) < ring.R * .35 ? .5 : .25); tx = ring.x + Math.cos(b) * ring.R; tz = ring.z + Math.sin(b) * ring.R; } else { tx = s.x * .8; tz = s.z - 30; }
    const d = Math.hypot(tx - s.x, tz - s.z) || 1, k = .45; g.input.jx += ((tx - s.x) / d - g.input.jx) * k; g.input.jz += ((tz - s.z) / d - g.input.jz) * k;
  };
};
const setup = (p, i) => p.evaluate(([c, i]) => {
  __seed(11 + i); __pilotReset(); const g = __game; for (const k in __types) g.S.coll[k] ||= 1; g.S.loops = 9; g.newRun(false); const s = g.sim, u = s.st; Object.assign(s, { x: c.x, z: c.z, r: c.r, time: 60 }); s.cat = s.startCat = s.catOf(c.r); u.money = 12; u.wet = 7; u.speed = c.speed || 2; g.world.colour(s.cat); if (c.moon) { s.call = true; } g.input.jx = 0; g.input.jz = -1; __step(2); g.cut(); for (let k = 0; k < (c.pre || 0) * 30; k++) { __pilot(c); __step(1); }
}, [SC[i], i]);
(async () => {
  const { url: URL, close } = await B.serve(), b = await B.launch(), p = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, locale: 'en' })).newPage(); p.on('pageerror', e => console.error('ERR', e.message)); await p.addInitScript(hands); await p.addInitScript(pilot); const total = SC.reduce((a, c) => a + c.sec, 0); if (mode === 'sound') await p.addInitScript(deaf, total + 4);
  await p.goto(URL + (TOWN ? '?t=' + encodeURIComponent(TOWN) : '')); await p.waitForFunction(() => window.__game?.state === 'ready'); await p.evaluate(async () => { document.getElementById('boot').remove(); window.__types = (await import(new URL('js/data.js', location.href).href)).TYPES; });
  if (mode === 'times' || mode === 'sound') await p.evaluate(() => { __game.renderer.render = () => {}; }); // nobody looks
  await p.addStyleTag({ content: '#note,#stick,#gust,#mute,.cash small,#moonBtn,#moonNew{display:none!important}*{transition:none!important}' });
  // A cutting from the paper, slapped on the picture.
  const paste = (text, css, id = 'cutting') => p.evaluate(async ([text, css, id]) => { document.getElementById(id)?.remove(); if (!text) return; const e = document.createElement('div'); e.id = id; e.dataset.cut = ''; e.textContent = text; e.style.cssText = `position:fixed;z-index:9;font-family:Head;line-height:1;text-wrap:balance;color:var(--key);animation:drop .3s cubic-bezier(.2,1.3,.4,1) both;${css}`; document.body.append(e); const q = document.createRange(), turn = e.style.rotate; q.selectNodeContents(e); e.style.rotate = 'none'; e.style.animationName = 'none'; const css2 = getComputedStyle(e); e.style.width = Math.ceil(q.getBoundingClientRect().width + parseFloat(css2.paddingLeft) + parseFloat(css2.paddingRight)) + 1 + 'px'; e.style.rotate = turn; e.style.animationName = 'drop'; /* as wide as its words */ (await import(new URL('js/doodle.js', location.href).href)).doodle(); }, [text, css, id]);
  const tall = +h > +w; if (HUD === '0') await p.addStyleTag({ content: '#hud{display:none!important}' }); const lang = CAP || 'en'; if (lang !== 'en') await p.evaluate(l => { const s = document.getElementById('lang'); s.value = l; s.dispatchEvent(new Event('change')); }, lang);
  if (mode === 'cover' || mode === 'end') {
    let front = ''; if (TOWN && mode === 'end') { // play a short run, open the clipping, keep the picture
      await p.evaluate(() => { __seed(3); const g = __game; g.S.runs = 3; g.S.loops = 9; g.newRun(false); const s = g.sim; g.input.jz = -1; __step(20); Object.assign(s, { r: 7, x: 0, z: -170, count: 212, bestLasso: 13, money: 18400 }); s.cat = 3; __step(40); s.time = .02; }); for (let i = 0; i < 400 && await p.evaluate(() => { if (__game.state === 'offer') document.getElementById('extNo').click(); __step(4); return __game.state !== 'news'; }); i++);
      await p.evaluate(() => { __step(30); document.getElementById('bShare').click(); }); await p.fill('#townToo', TOWN); await p.waitForTimeout(900); front = await p.evaluate(() => document.getElementById('shareImg').src); await p.evaluate(() => { for (const e of document.querySelectorAll('.over')) e.hidden = true; for (const e of document.querySelectorAll('[inert]')) e.inert = false; });
    }
    const P = +h > +w, Q = +h === +w, cov = process.env.COV ? JSON.parse(process.env.COV) : P ? [.4, .1, .215, 84, 15, -.16, .2] : Q ? [.42, .05, .25, 70, 17, -.2, .2] : [.5, .27, .38, 62, 20, -.17, .2], cow = P ? [-.56, .46, .16] : Q ? [.6, -.62, .2] : [-.79, .66, .125];
    await p.addStyleTag({ content: `#hud,#pops,#shout,#balloon,#title,#corner,#poster{display:none!important}#coverLogo{position:fixed;z-index:9;left:${P ? 5 : Q ? 5 : 3}vw;top:${P ? 3.2 : Q ? 3.5 : +w / +h > 1.85 ? 57 : 62}vh;font-size:${P ? 24.5 : Q ? 19 : 14.5}vw}#coverLogo .moo{-webkit-text-stroke:1.5vw #fff8f2;paint-order:stroke fill}#coverLogo .nado{-webkit-text-stroke:1.3vw #fff8f2;paint-order:stroke fill}` });
    await p.evaluate(async ([cov, few, cow]) => {
      const l = document.querySelector('#title .logo, #title h1').cloneNode(true); l.id = 'coverLogo'; l.querySelector('.was')?.remove(); document.body.append(l); const g = __game; __seed(5); for (const k in __types) g.S.coll[k] ||= 1; g.newRun(false); const s = g.sim, r = 9; Object.assign(s, { r, x: 0, z: -98, time: 90, call: true }); s.cat = 3; g.world.colour(5); window.__cover = cov; g.input.jz = -.4; __step(3); g.input.jz = 0;
      const want = ['cow', 'house', 'pig', 'car', 'cow', 'chicken', 'tractor', 'cow', 'bus', 'sheep', 'house', 'cow', 'pumpkin', 'car', 'chicken', 'cow', 'pig', 'hay', 'cow', 'car']; let i = 0;
      const feed = () => { const t = want[i % want.length], o = s.objs.find(o => o.t === t && o.alive && Math.hypot(o.x - s.x, o.z - s.z) > r * 2.4); if (o) { s.grid.del(o); o.alive = false; const a = i * 2.4; o.x = s.x + Math.cos(a) * r * 1.2; o.z = s.z + Math.sin(a) * r * 1.2; g.world.eat(o); const q = g.world.orbiters.at(-1); q.dur = 3; q.off = 1.15; } i++; };
      const every = few ? 9 : 3; if (few) for (const o of s.objs) if (['billboard', 'hay', 'scarecrow'].includes(o.t) && o.alive) { s.grid.del(o); o.alive = false; o.gone = true; } g.tor.u.uBold.value = 1.55;
      for (let k = 0; k < 70; k++) { if (k % every === 0) feed(); __step(1); }
      const P = []; for (let i = 0; i < 30; i++) P.push([s.x + r * 1.2 + Math.cos(i / 30 * 6.283 + 3.1) * r * 1.4, s.z + Math.sin(i / 30 * 6.283 + 3.1) * r * 1.4]); const d = s.draw; s.draw = () => { s.draw = d; s.close(P); }; for (let k = 0; k < 44; k++) { if (k % every === 0) feed(); __step(1); }
      // One cow big enough to be a cow at the size of a stamp.
      const T = await import(new URL('js/vendor/three.js', location.href).href), cam = g.cam, m = new T.InstancedMesh(g.world.geo.cow, g.world.meshes.cow.material, 1), v = new T.Vector3(cow[0], cow[1], .5).unproject(cam).sub(cam.position).normalize().multiplyScalar(30).add(cam.position), q = new T.Object3D();
      q.position.copy(v); q.up.set(0, 1, 0).applyQuaternion(cam.quaternion); q.lookAt(cam.position); q.rotateZ(.38); q.rotateY(-.62); q.rotateX(.2); q.scale.setScalar(30 * Math.tan(cam.fov * Math.PI / 360) * 2 * (few ? cam.aspect : 1) * cow[2] / (g.world.geo.cow.boundingSphere.radius * 1.7)); q.translateY(-1.5 * q.scale.x); q.updateMatrix(); m.setMatrixAt(0, q.matrix); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array([2, 0, 0]), 3); m.frustumCulled = false; g.scene.add(m); __step(1);
    }, [cov, !P, cow]);
    if (mode === 'cover') await p.screenshot({ path: out, timeout: 90000 });
    else {
      fs.mkdirSync(out, { recursive: true }); if (front) await p.evaluate(async src => { const c = document.createElement('canvas'), W = c.width = innerWidth * 2, H = c.height = innerHeight * 2, g = c.getContext('2d'), J = a => (Math.random() - .5) * a; g.fillStyle = '#fff8f2'; g.fillRect(0, 0, W, H); g.strokeStyle = '#1a3bd0'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 260; i++) g.lineTo(i * 17 - H * .5 + (i % 2 ? 0 : H * .5) + J(26), i % 2 ? H + 30 : -30); g.stroke(); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:8'; const i = new Image(); i.src = src; await i.decode(); i.style.cssText = `position:fixed;z-index:9;clip-path:inset(5.4% 6% 4.8%);animation:drop .35s cubic-bezier(.2,1.3,.4,1) both;${innerHeight > innerWidth ? 'width:104vw;left:-2vw;top:2.5vh' : 'height:104vh;top:-2vh;left:calc(50vw - 41vh)'}`; document.body.append(c, i); document.getElementById('coverLogo').remove(); }, front); else await paste(TAG[lang], tall ? 'left:7vw;bottom:30vh;font-size:12.5vw;padding:.28em .4em .24em;white-space:nowrap' : 'left:4vw;bottom:9vh;font-size:9vh;padding:.28em .4em .24em');
      if (LINK) await paste(LINK, 'font-family:Pen;color:var(--pen);padding:.3em .5em .2em;white-space:nowrap;' + (tall ? `right:5vw;bottom:${front ? 18.5 : 23.5}vh;font-size:${Math.min(8.4, 230 / LINK.length)}vw` : 'left:4vw;bottom:2vh;font-size:5vh'), 'address');
      for (let i = 0; i < 2.2 * FPS; i++) { await p.evaluate(() => { __game.cine.t = 1.45; __step(1); }); await p.screenshot({ path: `${out}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92, timeout: 180000 }); }
    }
  } else if (mode === 'clip') {
    fs.mkdirSync(out, { recursive: true }); const c = SC[sc]; await setup(p, +sc); await p.evaluate(async i => { const a = (await import(new URL('js/i18n.js', location.href).href)).t('lasso'); a.fill(a[(i + 1) % a.length]); }, +sc); // another shout in every scene
    const N = Math.round(c.sec * FPS); if (CAP) await paste(c.cap[lang], tall ? 'left:6vw;top:8.5vh;max-width:52vw;font-size:12.5vw;line-height:.96;padding:.28em .4em .24em;rotate:-2deg' : 'left:4vw;bottom:8vh;font-size:10vh;padding:.28em .4em .24em;rotate:-2deg');
    for (let i = 0; i < N && i < +to; i++) { if (c.moon && i === 60) await paste(''); await p.evaluate(c => { __pilot(c); __step(1); }, c); if (i >= +from) await p.screenshot({ path: `${out}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92, timeout: 180000 }); }
    console.log(await p.evaluate(() => [__game.state, 'loops', __game.sim.lassos, 'best', __game.sim.bestLasso, 'r', __game.sim.r.toFixed(1)].join(' ')));
  } else if (mode === 'times') {
    for (let i = 0; i < SC.length; i++) if (!SC[i].moon) { SC[i].pre = 0; await setup(p, i); console.log(i, (await p.evaluate(c => { const l = []; let n = 0; for (let k = 0; k < 300; k++) { __pilot(c); __step(1); const s = __game.sim; if (s.lassos > n) { n = s.lassos; l.push((k / 30).toFixed(1) + 's ×' + s.bestLasso + ' r' + s.r.toFixed(1)); } } return l; }, SC[i])).join(' | ')); }
  } else {
    await p.evaluate(() => { dispatchEvent(new Event('pointerup')); }); await p.mouse.click(5, 5); const marks = [], slap = () => p.evaluate(async () => { (await import(new URL('js/audio.js', location.href).href)).SFX.buy(); });
    for (let i = 0; i < SC.length; i++) { await p.evaluate(() => { window.__clock0 = __clock; window.__quiet = true; }); await setup(p, i); await p.evaluate(() => { window.__clock = __clock0; window.__quiet = false; }); if (CAP) await slap(); const N = Math.round(SC[i].sec * FPS); marks.push(await p.evaluate(([c, N]) => { const t = __clock; for (let k = 0; k < N; k++) { __pilot(c); __step(1); } return [t.toFixed(2), __game.sim.lassos]; }, [SC[i], N])); }
    if (CAP) { await slap(); await p.evaluate(() => __step(90)); }
    const wav = await p.evaluate(async () => { const a = await __audio.startRendering(), n = a.length, L = a.getChannelData(0), R = a.getChannelData(1), d = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, 48000, true); d.setUint32(28, 192000, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); } let t = ''; const u = new Uint8Array(d.buffer); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); });
    fs.writeFileSync(out, Buffer.from(wav, 'base64')); console.log('scenes start at', marks.join(' | '));
  }
  await b.close(); close(); console.log('ok', out);
})().catch(e => { console.error(e.message); process.exit(1); });
