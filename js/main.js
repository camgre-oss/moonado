import * as T from './vendor/three.js';
import { SKINS, TYPES, TYPE_IDS, UPGRADE_IDS, DAILY_LEVELS, EDITION, START, costOf, maxLevel, prize, statsOf } from './data.js';
import { Sim } from './sim.js';
import { World } from './world.js';
import { Tornado, funnelH } from './tornado.js';
import { PenLines, zigzag, WET, FLASH } from './pen.js';
import { U, rgb, printOff, develop } from './print.js';
import { engraver } from './icons.js';
import { doodle, ring } from './doodle.js';
import { Ads } from './ads.js';
import { count } from './count.js';
import { SFX, initAudio, setSound, holdSound, siteMute, scratch, setHeat } from './audio.js';
import { LANGS, setLang, setTown, theTown, lang, detect, t, nameOf, cap, money, num } from './i18n.js';

const $ = id => document.getElementById(id), show = (id, v = true) => { $(id).hidden = !v; };
// Writes to the page only when something really changed.
const put = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v; } };
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, TOUCH = matchMedia('(pointer: coarse)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), pick = l => l[Math.floor(Math.random() * l.length)], buzz = ms => { try { if (TOUCH && S.sound) navigator.vibrate?.(ms); } catch {} };

// ---------- save ----------
const KEY = 'moonado1';
const S = { lv: {}, bank: START, moons: 0, runs: 0, storms: 0, best: 0, coll: {}, skin: 'dust', lang: null, sound: true, daily: { day: 0, best: 0, streak: 0, top: 0 }, loops: 0, town: '', wish: null, wished: '', born: 0 };
let onPage = -1, runsHere = 0; // seconds since the first run of this visit, and runs
const int = v => Math.min(1e60, Math.max(0, Math.floor(+v) || 0)), ints = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k, int(v)]));
// A damaged save never keeps the game from starting. Nothing is written before it has been read: an ad SDK takes its time, and a key pressed meanwhile would wipe it.
let loaded = false; const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function load(raw) {
  let s; try { s = JSON.parse(raw || '{}') || {}; } catch { s = {}; } for (const k of ['bank', 'moons', 'runs', 'storms', 'best', 'loops']) S[k] = int(s[k]); if (!raw) S.bank = START;
  S.lv = ints(s.lv); S.coll = ints(s.coll); S.daily = { day: 0, best: 0, streak: 0, top: 0, ...ints(s.daily) }; S.daily.top = Math.max(S.daily.top, S.daily.streak); if (S.daily.day > dayAt(today().n + 2).id) S.daily.day = 0; /* the clock was wrong */ S.skin = has(SKINS, s.skin) ? s.skin : 'dust'; S.town = clean(s.town); S.born = int(s.born); S.wished = has(TYPES, s.wished) ? s.wished : ''; S.wish = has(TYPES, s.wish?.t) && int(s.wish.n) ? { t: s.wish.t, n: int(s.wish.n), m: int(s.wish.m) } : null; S.lang = has(LANGS, s.lang) ? s.lang : null; S.sound = s.sound !== false; S.drew = int(s.drew); loaded = true;
}
const save = () => { if (loaded) Ads.store.set(KEY, JSON.stringify(S)); };
// Asked every time, not once: people leave the tab open overnight. id: 20261225 · n: number of the puzzle
const EPOCH = Date.UTC(2026, 11, 23), dayAt = n => { const d = new Date(EPOCH + n * 864e5); return { n, id: d.getUTCFullYear() * 1e4 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate() }; };
const today = () => { const d = new Date(); return dayAt(Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5)); };
// Days in a row if this puzzle is played.
const inRow = day => S.daily.day === dayAt(day.n - 1).id ? S.daily.streak + 1 : 1;
// The town can have the name of the player's own. A friend's link brings theirs along.
let guest = ''; const clean = s => String(s ?? '').replace(/[^\p{L}\p{M}\p{N}' .’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18);
const name = () => setTown(S.town || guest), rename = v => { S.town = clean(v); if (S.town) count('town'); name(); save(); texts(); };
let dare = null; // { n: puzzle, money } from the link a friend sent
async function readDare() { const n = +await Ads.param('d'), c = int(await Ads.param('c')); guest = clean(await Ads.param('t')); name(); if (Number.isInteger(n) && n > 0 && n <= today().n + 1 && c) dare = { n, money: Math.min(c, 1e7) }; }

// ---------- scene ----------
let renderer; const scene = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, .5, 4200);
try { renderer = new T.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); renderer.outputColorSpace = 'srgb-linear'; /* the inks are final colours; and one program per material instead of two */ renderer.debug.checkShaderErrors = location.hostname === 'localhost'; } catch (e) { setLang(detect()); $('boot').innerHTML = '<p class="sorry"></p>'; $('boot').firstChild.textContent = t('nogl'); throw e; }
const world = new World(scene), tor = new Tornado(scene), ink = new PenLines(scene, 4096, 3), rope = new PenLines(scene, 96, 7), engr = engraver(renderer, world);
let W = 1, H = 1, quality = TOUCH ? 1 : 0; const ratio = () => Math.min(devicePixelRatio || 1, [2, 1.6, 1.1, .8][quality]);
function resize() {
  W = innerWidth; H = innerHeight; needSize = false; const k = ratio(); renderer.setPixelRatio(k); renderer.setSize(W, H, false); cam.aspect = W / H; cam.fov = W < H ? 66 : 54; cam.updateProjectionMatrix();
  U.uPx.value = k; U.uDot.value = 5 * k; U.uRes.value.set(W * k, H * k); U.uFocal.value = H / (2 * Math.tan(cam.fov * Math.PI / 360)); still = 0;
}
addEventListener('resize', resize); $('gl').addEventListener('webglcontextrestored', () => { if (fresh) wantSnap = true; }); // the undeveloped photo is lost too: take another

// ---------- state ----------
// ready (waiting for the first drag) · run · offer (more ink?) · wait · cine (the Moon) · poster · out · news
let state = 'boot', sim, run, last, town = null, edition = -1, front = false;
let time = 0, power = 0, shake = 0, slow = 0, paused = false, still = 0, offerT = 0, shotT = 0, wantSnap = false, trail = [0, 0, 0], guide = null, hintT = 0, sayT = 0, newT = 0, camD = 40, noteT = 0, since = 0, spaceAt = 0, tk = 1, ready = true;
// A sheet over the page: whatever lies under it is out of reach, and closing it goes back to where you were.
let from = null; const SHEETS = ['album', 'shareBox', 'townBox'], under = v => ['title', 'corner', 'news'].forEach(k => { $(k).inert = v; });
function lay(id, first) { const a = document.activeElement; from = a?.matches(':focus-visible') ? a : null; show(id); under(true); (first || $(id).querySelector('.close')).focus({ preventScroll: true }); }
function away() { if (SHEETS.every(k => $(k).hidden)) return; SHEETS.forEach(k => show(k, false)); under(false); from ? from.focus({ preventScroll: true }) : document.activeElement?.blur(); from = null; }
const input = { x: 0, z: 0, id: null, next: null, ox: 0, oy: 0, jx: 0, jz: 0, keys: new Set(), auto: false }; // auto: started with a tap, drifts on until steered

function pens() {
  const p = SKINS[S.skin], night = edition === 3, ink4 = night ? p.fourN : p.four; U.uPen.value.copy(rgb(p.pen[night ? 1 : 0])); U.uPen2.value.copy(U.uPen.value); U.uFour.value = ink4 ? 1 : 0;
  if (ink4) ['uPenB', 'uPenC', 'uPenD'].forEach((u, i) => U[u].value.copy(rgb(ink4[i]))); document.documentElement.style.setProperty('--pen', p.pen[night ? 1 : 0]);
}
function dress(i) { if (edition === i) return; edition = i; const e = world.palette(i), st = document.documentElement.style; for (const k in e) st.setProperty('--' + k, e[k]); st.setProperty('--on', i === 3 ? '#120e1a' : e.white); st.setProperty('--unseen', `brightness(0)${i === 3 ? ' invert(.93)' : ''}`); document.documentElement.dataset.ed = i; document.querySelector('meta[name=theme-color]').content = e.paper; pens(); engr.clear(); }

function newRun(daily = false, cover = false) {
  if (cover && dare) daily = true; const now = today(), day = daily && dare ? dayAt(dare.n) : now, moons = daily ? 0 : S.moons, seed = daily ? day.id : S.moons + 1; run = { daily, day, ranked: day.id === now.id && day.id >= S.daily.day, paid: 0, extended: false, shot: 0 }; clockN = -1; front = cover; since = performance.now();
  sim = new Sim({ town: seed, run: daily ? day.id : S.runs + 1, stats: statsOf(daily ? DAILY_LEVELS : S.lv, moons), moons });
  dress((daily ? day.id : S.moons) % 4); world.load(sim, town !== seed); town = seed; ink.clear(); rope.clear(); U.uDryInk.value = 0; trail = [sim.x, sim.z, time]; tor.out = 0; guide = null; note(); $('pops').textContent = '';
  state = 'ready'; still = 0; cine = null; input.jx = input.jz = 0; input.auto = false; setHeat(0); for (const id of ['news', 'extend', 'poster', 'gust', 'target']) show(id, false); show('title', cover); show('corner', cover); show('hud', !cover); if (cover) tk = 1; horn(cover ? HOME : $('mute'));
  const goal = daily && dare, D = S.daily; const w = !daily && S.wish; show('target', !!(goal || w)); if (goal || w) put($('target'), goal ? t('beat', { n: money(dare.money) }) : t('wishGoal', { n: w.n, t: nameOf(w.t, w.n), m: money(w.m) })); list(); hud();
  if (cover) { put($('startTxt'), t(TOUCH ? 'start' : 'startK')); put($('tag'), goal ? t('dare', { n: money(dare.money) }) : t('tagline')); put($('dailySub'), D.day === now.id ? `${t('best')}: ${money(D.best)}` : S.runs && now.id > D.day ? t('prize', { m: money(prize(inRow(now), S.best)) }) : t('dailySub')); put($('albumSub'), `${Object.keys(S.coll).length} / ${TYPE_IDS.length}`); put($('upSub'), `${t('purse')}: ${money(S.bank)}`); put($('townNow'), theTown()); show('bUp', S.runs > 0); show('bAlbum', S.runs > 0); show('bTown', !S.runs); }
  else { if (daily) shout(t('daily')); note(t(TOUCH ? 'start' : 'startK')); }
}
// The mute button is always at hand: beside the ink while playing, at the top of the page afterwards.
const horn = to => { if ($('bSound').parentElement !== to) to === HOME ? to.prepend($('bSound')) : to.append($('bSound')); }, HOME = $('corner'), MAST = document.querySelector('#page .mast');
function begin() {
  state = 'run'; front = false; show('title', false); show('corner', false); show('hud'); horn($('mute')); show('gust', sim.st.gust > 0); shout(''); note(input.auto ? t(TOUCH ? 'start' : 'startK') : ''); Ads.gameplay(true); initAudio(); count('start'); onPage = Math.max(onPage, 0);
  // First time: a dashed loop around the nearest hens shows what the pen is for.
  if (sim.call) return moonGuide(); if (S.loops < 3) guide = { L: sim.objs.filter(o => o.alive && o.t === 'chicken' && Math.hypot(o.x - 12, o.z + 29) < 9), t: 0 };
}

// ---------- pen notes, printed noises, headlines on screen ----------
const vec = new T.Vector3(); const project = (x, y, z) => { vec.set(x, y, z).project(cam); return vec.z > 1 ? null : [(vec.x + 1) / 2 * W, (1 - vec.y) / 2 * H]; };
const pops = [];
function pop(text, cls, x, y, z) {
  const p = project(x, y, z); if (!p) return; const e = document.createElement('span'), now = performance.now(); let [px, py] = p; if (cls === 'new') px += px < W / 2 ? -90 : 90; px = clamp(px, cls === 'new' ? 90 : 60, W - (cls === 'new' ? 90 : 60)); py = clamp(py, H * .2, H - 60);
  for (const q of pops) if (now - q.t < 700 && Math.abs(q.x - px) < 110 && Math.abs(q.y - py) < 44) py = q.y - 46; // never one on top of the other
  pops.push({ x: px, y: py, t: now }); if (pops.length > 6) { pops.shift(); $('pops').firstChild?.remove(); }
  e.textContent = text; e.className = cls; e.style.cssText = `left:${px}px;top:${py}px;--a:${(Math.random() - .5) * 14}deg`; e.onanimationend = () => e.remove(); $('pops').append(e);
}
function shout(a, b = '') { const e = $('shout'); e.className = ''; e.textContent = ''; if (!a) return; for (const [tag, s] of [['b', a], ['small', b]]) if (s) { const q = document.createElement(tag); q.textContent = s; e.append(q); } void e.offsetWidth; e.className = 'on'; }
function note(s = '', secs = 1e9) { const e = $('note'); noteT = secs; if (s) put(e, s); e.hidden = !s; }

const REP = ['chicken', 'cow', 'car', 'house', 'apartment', 'skyscraper'], nextUp = () => sim.cat < 5 ? nameOf(REP[sim.cat + 1], 2) : t('theMoon');
let items = [];
// What you can already swallow is printed in colour; a pen ring closes around the next thing as you grow.
function list() {
  const el = $('list'); el.textContent = ''; items = [...REP, 'moon'].map((id, i) => {
    const li = document.createElement('li'), im = new Image(), on = i <= sim.cat; im.alt = ''; im.src = id === 'moon' ? engr.moon(on ? 1 : 0, 34, 102) : engr.icon(id, on ? 1 : 0, 34, 102); li.append(im); li.className = on ? 'on' : i === sim.cat + 1 ? 'next' : '';
    if (i === sim.cat + 1) { li.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 34 34" aria-hidden="true"><path pathLength="100" d="${ring(34, 34, 1.06, 2, 2)}"/></svg>`); li.ring = li.lastChild.firstChild; }
    el.append(li); return li;
  });
}
let clockN = -1, prog = -1, inkMax = 30, hudAt = 0;
function hud() {
  put($('cash'), money(sim.money)); const s = Math.ceil(sim.time); inkMax = Math.max(sim.st.time, sim.time, clockN < 0 ? 0 : inkMax * Math.exp(.03 * (hudAt - time))); hudAt = time;
  if (s !== clockN) { clockN = s; put($('clock'), String(s)); $('hud').classList.toggle('low', s <= 5 && state === 'run'); if (state === 'run' && s <= 5 && s > 0) SFX.tick(); $('ink').style.transform = `scaleX(${clamp(sim.time / inkMax).toFixed(3)})`; }
  const p = Math.round(sim.progress * 100); if (p !== prog) { prog = p; const r = items[sim.cat + 1]?.ring; if (r) r.style.strokeDashoffset = 100 - p; }
  if (sim.st.gust) { $('gust').style.setProperty('--k', (sim.gustCd / sim.gustMax).toFixed(2)); const g = !sim.gustCd; if (g && !ready && state === 'run') { SFX.ready(); $('gust').animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], 240); } ready = g; }
}
const plus = n => { const e = $('clock'); e.classList.remove('plus'); void e.offsetWidth; e.classList.add('plus'); if (n) { const q = document.createElement('i'); q.textContent = t('secs', { n: Math.round(n) }); q.onanimationend = () => q.remove(); $('tube').append(q); } };

// The picture for the front page and the clipping: the press photographer has a camera of their own, so storm and Moon are always in the frame.
let fresh = false; const photo = $('photo').getContext('2d'), press = new T.PerspectiveCamera(46, 1.5, .5, 4200);
function snap() {
  const dry = tor.u.uOut.value; tor.u.uOut.value = 0; // the picture was taken moments before: the pen still had ink
  const r = sim.r, D = 19 + r * 7.2, m = world.moon.mesh, was = [m.position.clone(), m.scale.x, m.quaternion.clone()], fog = U.uFog.value.clone(); press.position.set(sim.x * .97 + D * .16, D * .36, sim.z + D * .93); look.set(press.position.x, press.position.y - 9, press.position.z - 100); press.lookAt(look); press.updateMatrixWorld();
  // The picture of the Moon is taken from where the player stands, with her and the storm in the frame.
  if (cine) { goal.set(sim.x, tor.h * .72, sim.z).sub(cam.position).normalize(); at.copy(m.position).sub(cam.position).normalize(); look.copy(goal).add(at).normalize().multiplyScalar(100).add(cam.position); press.position.copy(cam.position); press.lookAt(look); press.updateMatrixWorld(); }
  else { dir.set(.6, .5, .5).unproject(press).sub(press.position).normalize(); m.position.copy(press.position).addScaledVector(dir, 1500); m.scale.setScalar(1500 * (.1 + sim.cat * .008)); } m.quaternion.copy(press.quaternion); U.uFog.value.set(D * 1.7, D * 2 + 560);
  world.arrange(press, sim.x, sim.z, r, 220 / (2 * Math.tan(23 * Math.PI / 180)), 0); printOff(renderer, scene, press, 960, 640, 2.9, 4.4, 46, false, true); fresh = true; world.sortT = 0; tor.u.uOut.value = dry; m.position.copy(was[0]); m.scale.setScalar(was[1]); m.quaternion.copy(was[2]); U.uFog.value.copy(fog); run.photo = true;
}

// ---------- what happens in the simulation ----------
const BITS = { hay: 3, pumpkin: [2, 0], tree: [0, 1], bush: 0, house: [2, 1], barn: 2, car: [2, 1, 0], bus: [3, 0], tractor: [2, 0], shop: [1, 2], apartment: [1, 0], skyscraper: [1, 0], silo: [1, 3], church: [1, 0], billboard: [1, 2], windmill: [1, 0], chicken: 1, sheep: 1, cow: [1, 0], pig: 2 };
function onEvents(ev) {
  for (const e of ev) {
    if (e.e === 'eat') {
      const { o, T: K, v } = e, big = K.tier >= sim.cat; world.eat(o); SFX.pop(sim.combo, K.tier); SFX.voice(o.t); world.burst(o.x, .6 + K.rad * .4, o.z, 3 + K.tier * 3, .5 + K.rad * .5, BITS[o.t] ?? 1); if (big && K.tier >= 2) shake = Math.max(shake, .3 + K.tier * .08); if (K.tier >= 5) slow = .07;
      const word = t('say.' + o.t); if (word && time > sayT && (big || K.flee) && !o.gold) { sayT = time + .45; pop(word, 'snd', o.x, 2 + K.rad, o.z); }
      if (o.gold) { shout(t('gold'), '+' + money(v)); world.burst(o.x, 2, o.z, 18, 2, 3); SFX.cat(4); plus(3); buzz(40); }
      else if (!S.coll[o.t] && sim.count > 1 && time > newT) { newT = time + 1.1; pop(`${t('fresh')}: ${nameOf(o.t)}`, 'new', o.x, 4 + K.rad, o.z); } S.coll[o.t] = (S.coll[o.t] || 0) + 1;
    } else if (e.e === 'move') world.place(e.o, 0, Math.abs(Math.sin(time * 16 + e.o.id)) * .35);
    else if (e.e === 'block') { world.wobble(e.o); if (time > hintT) { hintT = time + 2.6; pop(t(e.tier === sim.cat + 1 ? 'lassoIt' : 'notYet'), 'pen', e.o.x, 5, e.o.z); } }
    else if (e.e === 'orb') { SFX.drop(); plus(2); world.burst(e.b.x, 1.5, e.b.z, 9, 1, 4); }
    else if (e.e === 'lasso') lasso(e);
    else if (e.e === 'cat') { world.grown(e.c, sim.x, sim.z); list(); shout(t('now', { n: nameOf(REP[e.c], 2) })); SFX.cat(e.c); setHeat(e.c); shake = 1; slow = .3; plus(4); buzz(60); if (!run.shot) shotT = .7; if (e.c >= 4) Ads.happy(); }
    else if (e.e === 'call') { shout(t('call')); moonGuide(); SFX.cat(5); buzz([60, 40, 60]); plus(12); }
    else if (e.e === 'moon') { state = 'cine'; cine = { t: 0, poly: e.poly }; settle(); SFX.moon(); shake = 1; buzz([80, 60, 200]); Ads.happy(); Ads.gameplay(false); note(); guide = null; for (const id of ['hud', 'gust', 'stick']) show(id, false); shout(''); }
    else if (e.e === 'end') ending();
  }
}
function moonGuide() { note(t('callSub')); guide = { t: 0 }; sim.coach = null; }
function lasso({ poly, n, back, x, z, R, got }) {
  U.uDryInk.value = time; if (!n && !sim.call) return void pop(t('miss'), 'pen', x, 2, z);
  const w = 6 + Math.min(5, n * .2); ink.line([...poly, poly[0]], .12, time, .16, w + 2, .55, FLASH); ink.line(zigzag(poly, clamp(Math.round(R * 1.1), 7, 22)), .1, time + .06, .42, w, .3, FLASH);
  SFX.lasso(n || 9); buzz(20 + n * 2); if (n && n < 3) pop(`×${n}`, 'pen', x, 3 + R * .3, z); if (n > 2) { pop(`×${n}`, 'pen big', x, 3 + R * .3, z); if (back) plus(back); slow = Math.max(slow, .05); shake = Math.min(1, shake + .2 + n * .02); if (n > 6) slip = 1; } if (n >= 9 && !sim.call) shout(pick(t('lasso')));
  if (n > run.shot && n > 4) { run.shot = n; shotT = .32; }
  if (n > 2) { newT = Math.max(newT, time + 1); S.loops++; if (guide && !sim.call) { sim.coach = null; if (!guide.said && S.loops > 1) note(); else note(t('guideOk'), 1.6); guide = S.loops < 3 ? { L: [], t: 1.2 } : null; } }
  if (S.wish && !run.daily && got.filter(o => o.t === S.wish.t).length >= S.wish.n) { const { m, t: k } = S.wish; S.bank += run.wished = m; S.wished = k; S.wish = null; show('target', false); shout(t('wishWon'), '+' + money(m)); save(); }
}
// The mayor, once he is up there.
let calmT = 0, calmN = 0;
function balloon(dt) {
  const at = world.mayorAt, e = $('balloon'); if (!at || !['run', 'cine'].includes(state)) { e.hidden = true; calmT = .3; return; }
  if ((calmT -= dt) <= 0) { if (e.hidden) { const l = t('calm'); put(e.firstChild, l[calmN++ % l.length]); e.hidden = false; calmT = 2.6; } else { e.hidden = true; calmT = 4 + Math.random() * 5; } }
  const p = !e.hidden && project(at.x, at.y, at.z); if (p) e.style.transform = `translate(${clamp(p[0], 96, W - 96).toFixed(1)}px,${clamp(p[1], H * .2, H - 90).toFixed(1)}px)`;
}
// A dashed loop on the ground, drawn again and again, that asks to be traced.
function guiding(dt) {
  if (!guide || state !== 'run' || (guide.t -= dt) > 0) return; let x, z, R; guide.t = 1.6;
  if (guide.L) {
    // It comes along: when the group is gone or left behind, the next one ahead gets its loop.
    let L, d; const look = l => { L = l.filter(o => o.alive && !o.due); x = L.reduce((a, o) => a + o.x, 0) / L.length; z = L.reduce((a, o) => a + o.z, 0) / L.length; d = L.length > 2 ? Math.hypot(sim.x - x, sim.z - z) : 1e9; }; look(guide.L); if (d > 42) look(sim.group() || []);
    guide.L = sim.coach = L; const near = d < 26 && !S.loops; if (near || guide.said) note(near ? t('guide') : ''); guide.said = near; if (d > 1e8) { guide.t = .5; return; } R = clamp(Math.max(...L.map(o => Math.hypot(o.x - x, o.z - z))) + 2.5, 5, 9);
  }
  else { R = sim.r * 1.7; const a = Math.atan2(sim.vz, sim.vx) || 0; x = clamp(sim.x + Math.cos(a) * R, -110 + R, 110 - R); z = clamp(sim.z + Math.sin(a) * R, -720 + R, 5 - R); }
  const n = 20, a0 = Math.atan2(sim.z - z, sim.x - x); for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, b = a + .19, k = time + i / n * .8; ink.bit(x + Math.cos(a) * R, .1, z + Math.sin(a) * R, k, x + Math.cos(b) * R, .1, z + Math.sin(b) * R, k + .04, 4.5, .7, FLASH); }
}

// The picture can be drawn on, and the clipping keeps the drawing.
{
  const c = $('photo'); let q = null; const spot = e => { const b = c.getBoundingClientRect(), k = Math.max(b.width / 960, b.height / 640); return [(e.clientX - b.left - b.width / 2) / k + 480, (e.clientY - b.top - b.height / 2) / k + 320]; };
  const line = e => { const n = spot(e); photo.strokeStyle = SKINS[S.skin].pen[edition === 3 ? 1 : 0]; photo.lineWidth = 11; photo.lineCap = photo.lineJoin = 'round'; photo.beginPath(); photo.moveTo(...q); photo.lineTo(...n); photo.stroke(); q = n; };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); q = spot(e); line(e); if (!S.drew) { S.drew = 1; save(); } show('drawIt', false); }; c.onpointermove = e => q && (e.getCoalescedEvents?.() ?? [e]).forEach(line); c.onpointerup = c.onpointercancel = () => { q = null; };
}

// ---------- end of a run ----------
function ending() {
  Ads.gameplay(false); note(); guide = null; if (!run.shot) wantSnap = true; SFX.dry(); settle();
  if (!run.extended && S.runs > 1 && sim.count > 8 && Ads.revive(S.runs, sim.progress)) { state = 'offer'; offerT = 8; since = performance.now(); $('extGoal').textContent = t('extGoal', { p: Math.round(sim.progress * 100), n: nextUp() }); show('extend'); $('extYes').focus({ preventScroll: true }); } else finish();
}
// The new ink does not start running until the player moves.
async function extend() {
  if (state !== 'offer') return; state = 'wait'; show('extend', false);
  if (await Ads.rewarded()) { run.extended = true; sim.addTime(15); input.auto = false; state = 'ready'; hud(); plus(15); shout(t('secs', { n: 15 })); note(t('go')); } else { run.noad = true; finish(); }
}
// Counts the run and banks the money so far. Safe to call again and again: closing the tab on the offer, during an ad or under the Moon loses nothing.
function settle() {
  if (!run || !sim.count) return; const { daily, day, ranked } = run, d = S.daily;
  if (!run.counted) {
    run.counted = true; S.runs++; if ([2, 5].includes(++runsHere)) count('run-' + runsHere); if (!daily) S.storms++; else if (ranked && day.id > d.day) { d.streak = inRow(day); S.bank += run.prize = prize(d.streak, S.best); d.top = Math.max(d.top, d.streak); d.day = day.id; d.best = 0; }
    run.old = !daily ? S.best : ranked ? d.best : 0;
  }
  S.bank += sim.money - run.paid; run.paid = sim.money; if (!daily) S.best = Math.max(S.best, sim.money); else if (ranked) d.best = Math.max(d.best, sim.money);
  if (sim.moon && !daily && !run.mooned) { run.mooned = true; S.moons++; count('moon'); S.lv = {}; } save();
}
addEventListener('pagehide', settle); document.addEventListener('visibilitychange', () => { if (document.hidden) { settle(); rest(); } });
// Looking away stops the ink: it runs again when the player moves.
function rest() { if (state !== 'run') return; state = 'ready'; input.id = input.next = null; input.keys.clear(); input.jx = input.jz = 0; input.auto = false; stick.hidden = true; Ads.gameplay(false); note(t('go')); }
// A headline is [list, line, number]: its words are looked up again when the town changes its name.
const words = ([k, i, n]) => t('h.' + k)[i].replace('{n}', n), any = l => Math.floor(Math.random() * l.length);
function headline() {
  const one = (k, n) => [k, any(t('h.' + k)), n]; if (sim.moon) return one('moon'); if (sim.count < 12) return ['few', S.runs % 2]; if (!(S.runs % (S.town || guest ? 2 : 5))) return one('town'); if (sim.bestLasso > 14 && S.runs % 3 === 1) return one('lasso', sim.bestLasso);
  let best = 'chicken', bs = 0; for (const k in sim.eaten) { const s = t('h.' + k) ? (TYPES[k].tier + 1) ** 1.6 * Math.min(30, sim.eaten[k]) * (['ufo', 'rocket', 'ferris', 'church', 'mayor'].includes(k) ? 9 : 1) * (k === last?.top ? .4 : 1) : 0; if (s > bs) { bs = s; best = k; } }
  const n = sim.eaten[best] || 0, l = [...t('h.' + best).keys()].filter(i => n > 1 || !t('h.' + best)[i].includes('{n}')); run.top = best; return l.length ? [best, l[S.runs % l.length], num(n)] : one('town');
}
// A reader pays to see something go up in one loop: a reason for another run. [fewest, most] that a town surely has together
const WISHES = { chicken: [4, 8], pumpkin: [4, 6], sheep: [5, 9], cow: [4, 7], pig: [4, 6], tree: [4, 5], car: [2, 3], house: [2, 3], shop: [2, 2], apartment: [2, 3], skyscraper: [2, 3] };
function wish() {
  if (S.wish) return; const L = Object.keys(WISHES).filter(k => k !== S.wished && TYPES[k].tier <= last.cat + 1 && TYPES[k].tier >= Math.min(4, last.cat) - 1), k = S.wished ? pick(L) : 'cow', [a, b] = WISHES[k], m = Math.max(250 * EDITION.inflation ** S.moons, last.money * .5), p = 10 ** Math.max(1, Math.floor(Math.log10(m)) - 1);
  S.wish = { t: k, n: S.wished ? a + Math.floor(Math.random() * (b - a + 1)) : 4, m: Math.round(m / p) * p }; save();
}
function finish() {
  state = 'out'; show('extend', false); show('gust', false); show('stick', false); setHeat(0); settle(); const { daily, day } = run, head = headline(), rec = run.old > 0 && sim.money > run.old;
  last = { money: sim.money, cat: sim.moon ? 6 : sim.cat, prog: Math.min(99, Math.round(sim.progress * 100)), eaten: { ...sim.eaten }, count: sim.count, lasso: sim.bestLasso, path: sim.path, daily, day, rec, head, line: words(head), top: run.top, deck: run.wished ? t('wishPaid', { m: money(run.wished) }) : daily && dare && sim.money > dare.money ? t('beaten') : run.prize ? t('prizeWon', { m: money(run.prize), n: S.daily.streak }) : '', brief: any(t('brief')) }; last.joke = !last.deck; last.deck ||= pick(t('deck'));
  wish(); setTimeout(results, sim.moon ? 0 : 1000);
}
function results(only = false) {
  state = 'news'; still = 0; since = performance.now(); show('hud', false); show('title', false); show('corner', false); shout(''); note(); horn(MAST); const p = $('page'); p.classList.toggle('only', only); show('news'); p.scrollTop = 0; p.classList.remove('spin'); void p.offsetWidth; p.classList.add('spin'); SFX.page();
  if (fresh) { fresh = false; photo.putImageData(develop(renderer, 960, 640), 0, 0); }
  if (!only) { put($('headline'), last.line); put($('deck'), last.deck); show('deck', !(W < H && S.wish && last.joke)); /* on a phone the reader's letter takes its place */ put($('brief'), t('brief')[last.brief]); map($('map'), last.path); stats(); } show('bShare', !only); show('fixed', !only && !!last.daily); wishing(); shop(); if (!only && run.noad) toast(t('noad'));
}
function wishing() { const w = S.wish; show('wish', !!w); if (!w) return; $('wish').firstElementChild.src = engr.icon(w.t, 1, 44, 132); put($('wish').lastElementChild, t('wish', { n: w.n, t: nameOf(w.t, w.n), m: money(w.m) })); }
function map(c, P, w = 5) {
  const g = c.getContext('2d'), K = c.width; g.clearRect(0, 0, K, K); let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const [x, z] of P) { a = Math.min(a, x); b = Math.max(b, x); d = Math.min(d, z); e = Math.max(e, z); }
  const k = K * .84 / Math.max(b - a, e - d, 30); g.strokeStyle = SKINS[S.skin].pen[edition === 3 ? 1 : 0]; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); P.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](K / 2 + (x - (a + b) / 2) * k, K / 2 + (z - (d + e) / 2) * k)); g.stroke();
}
function stats() {
  show('drawIt', !S.drew && S.runs > 1);
  const rows = [[last.daily ? t('dailyDone', { n: last.day.n }) : t('damages'), money(last.money * (last.doubled ? 2 : 1))], [t('things'), num(last.count)], [t('bigLasso'), last.lasso ? '×' + last.lasso : '–'], last.daily ? [t('streak'), S.daily.streak] : last.rec ? [t('record'), money(S.best)] : [t('best'), money(S.best)]], el = $('stats'); el.textContent = '';
  road($('road'));
  rows.forEach(([a, b], i) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; if (i === 3 && last.rec) d.className = 'rec'; d.append(x, y); el.append(d); });
  show('x2box', last.money > 0 && (last.doubled || Ads.rewardedReady)); show('x2', !last.doubled); put($('x2sub'), t(last.doubled ? 'x2done' : 'x2Sub')); $('x2t').innerHTML = `<b>+${money(last.money)}</b><small>${t('x2')}</small>`; $('x2box').classList.toggle('used', !!last.doubled);
}
// From the hen to the Moon: how far this run got, and how close the next thing was.
function road(el) {
  el.textContent = ''; [...REP, 'moon'].forEach((id, i) => { const li = document.createElement('li'), im = new Image(), on = i <= last.cat, q = i === last.cat + 1; im.alt = on ? cap(nameOf(id === 'moon' ? 'chicken' : id, 1)) : ''; if (id === 'moon') im.alt = on ? t('moon') : ''; im.src = id === 'moon' ? engr.moon(on ? 1 : 0, 40, 120) : engr.icon(id, on ? 1 : 0, 40, 120); li.append(im); if (on) li.className = 'on'; if (q) { li.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 40 40" aria-hidden="true"><path pathLength="100" style="stroke-dashoffset:${100 - last.prog}" d="${ring(40, 40, 1.06, 2, 2)}"/></svg>`); } el.append(li); });
  const p = document.createElement('li'); p.className = 'pc'; if (last.cat < 6) { p.innerHTML = `${last.prog}<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M7 4c-5-1-6 9-1 9s6-8 1-9M22 2C17 9 10 17 4 24M20 14c-5-1-6 9-1 9s6-8 1-9"/></svg>`; p.setAttribute('aria-label', last.prog + '%'); } el.append(p); // the pen has no % of its own
}
const tally = n => { let d = ''; const J = a => (Math.random() - .5) * a, g = Math.ceil(n / 5); for (let i = 0; i < n; i++) { const x = 4 + Math.floor(i / 5) * 32 + (i % 5) * 6; d += i % 5 === 4 ? `M${x - 27} ${15 + J(3)}L${x - 1} ${6 + J(3)}` : `M${x + J(2)} ${3 + J(2)}L${x + J(3)} ${19 + J(2)}`; } return n ? `<svg class="tally" viewBox="0 0 ${g * 32} 22" width="${g * 32}" height="22" aria-hidden="true"><path d="${d}"/></svg>` : ''; };
function shop() {
  put($('bank'), money(S.bank)); const el = $('ups'); el.textContent = '';
  for (const u of UPGRADE_IDS) {
    const l = S.lv[u] || 0, mx = maxLevel(u), full = l >= mx, c = costOf(u, l, S.moons), can = !full && S.bank >= c, b = document.createElement('button'), [n, d, f] = t('up.' + u); b.className = 'cl' + (can ? ' can' : '') + (full ? ' full' : ''); b.dataset.u = u; b.setAttribute('aria-label', `${n}. ${f}. ${l}/${mx}. ${full ? t('max') : money(c)}`);
    b.innerHTML = `<b>${n}</b><span>${d}</span><em>${f}</em><i>${tally(l)}</i><u ${can ? 'data-pen="ring"' : ''}>${full ? t('max') : money(c)}</u>`; b.onclick = () => { if (!can) { SFX.no(); if (!full) $('bank').animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 90, iterations: 3 }); return; } S.bank -= c; S.lv[u] = l + 1; SFX.buy(); buzz(15); save(); shop(); $('ups').querySelector(`[data-u=${u}]`).focus({ preventScroll: true }); }; el.append(b);
  } doodle(el);
}
async function next() { if (state !== 'news') return; state = 'wait'; await Ads.interstitial(S.runs); newRun(run.daily); }
const toast = s => note(s, 2.4);

// ---------- the clipping ----------
let clip = {}; // text and picture are ready before the button is pressed: phones only open their share sheet straight from a tap
function share(again) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), css = k => getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim(), X = 66, Y = 70, w = 1080 - X * 2, h = 1350 - Y * 2; c.width = 1080; c.height = 1350; const P = css('pen'), K = css('key'), J = a => (Math.random() - .5) * a;
  // A pink cutting on a page of pen scribble.
  g.fillStyle = css('white'); g.fillRect(0, 0, 1080, 1350); g.strokeStyle = P; g.lineWidth = 9; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 150; i++) g.lineTo(i * 17 - 640 + (i % 2 ? 0 : 640) + J(26), i % 2 ? 1380 + J(20) : -30 + J(20)); g.stroke();
  g.translate(540, 675); g.rotate(-.018); g.translate(-540, -675); const edge = [[X, Y], [X + w * .5, Y + 9], [X + w, Y - 6], [X + w - 7, Y + h * .4], [X + w + 6, Y + h], [X + w * .45, Y + h - 10], [X - 4, Y + h + 5], [X + 8, Y + h * .55]], shape = (x, y) => { g.beginPath(); edge.forEach(([a, b]) => g.lineTo(a + x, b + y)); g.closePath(); g.fill(); };
  g.fillStyle = K; shape(13, 15); g.fillStyle = css('paper'); shape(0, 0); g.fillStyle = K; const L = X + 44, R = X + w - 44, I = R - L; g.textBaseline = 'alphabetic';
  g.font = '100px Mast'; g.textAlign = 'center'; g.font = `${Math.min(74, 100 * I / g.measureText(t('paper')).width)}px Mast`; g.fillText(t('paper'), 540, Y + 96); g.fillRect(L, Y + 116, I, 5); g.fillRect(L, Y + 125, I, 2);
  g.font = '400 27px Txt'; g.textAlign = 'left'; g.fillText(cap(dateLine(last.day)), L, Y + 158); g.textAlign = 'right'; g.fillText(last.daily ? t('dailyDone', { n: last.day.n }) : t('price'), R, Y + 158); g.textAlign = 'left'; g.fillRect(L, Y + 172, I, 2);
  let size = 128, lines; do { g.font = `${size}px Head`; lines = []; let l = ''; for (const q of last.line.split(' ')) { if (g.measureText(l + q).width > I) { lines.push(l); l = ''; } l += q + ' '; } lines.push(l); size -= 4; } while (lines.length > 3); size += 4; let y = Y + 178; for (const l of lines) g.fillText(l.trim(), L, y += size * .95);
  y += 34; const ph = Math.min(I / 1.5, Y + h - 330 - y); g.drawImage($('photo'), 0, (640 - 960 * ph / I) * .2, 960, 960 * ph / I, L, y, I, ph); g.strokeStyle = K; g.lineWidth = 3; g.strokeRect(L, y, I, ph); y += ph + 36; g.font = 'italic 27px Txt'; g.fillText(t('caption'), L, y); y += 28; g.fillRect(L, y, I, 2);
  g.save(); [...$('road').querySelectorAll('img')].forEach((im, i) => { g.globalAlpha = i <= last.cat ? 1 : .38; g.drawImage(im, L + I - 214 - (7 - i) * 52, y + 84, 48, 48); }); g.restore();
  const m = document.createElement('canvas'); m.width = m.height = 400; map(m, last.path, 11); g.drawImage(m, R - 190, y + 14, 190, 190);
  g.font = '30px Txt'; g.fillText(t('damages'), L, y + 50); g.font = '112px Head'; g.fillText(money(last.money), L, y + 146); g.save(); g.translate(L, y + 218); g.font = '46px Mast'; g.fillText('MOO', 0, 0); const mw = g.measureText('MOO').width; g.fillStyle = P; g.rotate(-.1); g.font = '88px Pen'; g.fillText('nado', mw - 20, 22); g.restore();
  g.font = 'italic 32px Txt'; g.fillStyle = K; g.fillText(t('tagline'), L + mw + 160, y + (Ads.home ? 190 : 218)); if (Ads.home) { g.font = '700 28px Txt'; g.fillText(Ads.home, L + mw + 160, y + 228); } clip = { text: '' }; const mine = clip; shareText().then(s => { mine.text = s; }); if (TOUCH && navigator.canShare) c.toBlob(b => { const f = new File([b], 'moonado.jpg', { type: 'image/jpeg' }); if (navigator.canShare({ files: [f] })) mine.file = f; }, 'image/jpeg', .92);
  $('shareImg').src = c.toDataURL('image/jpeg', .92); put($('shareNote'), t('save')); put($('copy').querySelector('span'), t(TOUCH && navigator.canShare ? 'share' : 'copy')); if (again === true) return; $('townToo').value = S.town; lay('shareBox'); SFX.snip();
}
// Writing your town's name puts it in the headline. Erasing it brings back the headline there was.
let typing; $('townToo').oninput = e => { clearTimeout(typing); typing = setTimeout(() => { rename(e.target.value); if (last.cat < 6) { last.mine ??= last.head[0] === 'town' ? last.head : ['town', S.runs % t('h.town').length]; put($('headline'), last.line = words(S.town ? last.mine : last.head)); } put($('brief'), t('brief')[last.brief]); share(true); }, 300); };
$('townToo').onchange = e => e.target.blur(); $('bTown').onclick = $('bWas').onclick = () => { initAudio(); SFX.page(); $('townIn').value = S.town; lay('townBox', $('townIn')); };
$('townBox').firstElementChild.onsubmit = e => { e.preventDefault(); away(); rename($('townIn').value); SFX.snip(); newRun(false, true); };
const ROAD = ['🐔', '🐮', '🚗', '🏠', '🏢', '🏙️', '🌙'];
const dateLine = (day, year = true) => new Date(day.id / 1e4 | 0, (day.id / 100 | 0) % 100 - 1, day.id % 100).toLocaleDateString(lang(), { weekday: 'long', day: 'numeric', month: 'long', ...(year && { year: 'numeric' }) });
async function shareText() {
  const url = await Ads.link({ ...(last.daily && { d: last.day.n, c: last.money }), t: S.town }, lang()).catch(() => '');
  return [`«${last.line}»`, `Moonado${last.daily ? ', ' + t('dailyDone', { n: last.day.n }).toLowerCase() : ''}. ${t('damages')}: ${money(last.money)}.`, ROAD.map((c, i) => i <= last.cat ? c : '▫️').join('') + (last.lasso > 2 ? ` ➰×${last.lasso}` : ''), url].filter(Boolean).join('\n');
}
async function copy() {
  const { file } = clip, text = clip.text || await shareText(); /* (a portal can take a while to give the link) */ try { if (file) { await navigator.share({ files: [file], text }); return count('share'); } } catch (e) { if (e.name === 'AbortError') return; }
  let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0;user-select:text;-webkit-user-select:text'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch {} a.remove(); }
  put($('shareNote'), ok ? t('copied') : text); if (ok) count('share');
}

// ---------- lost and found, pens, moving house ----------
const unlocked = k => { const n = SKINS[k].need; return !n || (n[0] === 'moons' ? S.moons : n[0] === 'streak' ? S.daily.top : S.coll[n[0]] || 0) >= n[1]; };
function album() {
  const el = $('cards'); el.textContent = ''; lay('album');
  for (const k of [...TYPE_IDS, 'moon']) {
    const n = k === 'moon' ? S.moons : S.coll[k] || 0, a = document.createElement('article'); a.className = n ? '' : 'no'; const im = new Image(); im.alt = ''; im.width = im.height = 104; a.append(im); el.append(a);
    a.insertAdjacentHTML('beforeend', `<h3></h3>${n ? '<p></p>' : ''}`); a.children[1].textContent = !n ? '?' : k === 'moon' ? t('moon') : cap(nameOf(k, n === 1 ? 1 : 2)) + ` (${num(n)})`; if (n) a.children[2].textContent = k === 'moon' ? t('moonText') : t('lost.' + k); im.dataset.k = k; im.dataset.on = n ? 1 : 0; seen.observe(im);
  }
  penCase();
}
// Engravings are made only when somebody scrolls to them.
const seen = new IntersectionObserver(l => l.forEach(({ isIntersecting, target: e }) => { if (!isIntersecting) return; seen.unobserve(e); const on = +e.dataset.on; e.src = e.dataset.k === 'moon' ? engr.moon(on, 104, 260) : engr.icon(e.dataset.k, on, 104, 260); }), { rootMargin: '200px' });
function penCase() {
  const el = $('skins'); el.textContent = ''; for (const k in SKINS) {
    const ok = unlocked(k), b = document.createElement('button'), p = SKINS[k], n = edition === 3 ? 1 : 0, cs = [p.pen[n], ...((n ? p.fourN : p.four) || [])]; b.className = (ok ? '' : 'no ') + (S.skin === k ? 'on' : ''); b.setAttribute('aria-pressed', S.skin === k); b.setAttribute('aria-label', ok ? k : t('penNeed.' + p.need[0]));
    b.innerHTML = `<svg viewBox="0 0 96 50" aria-hidden="true">${cs.map((c, i) => `<path stroke="${ok ? c : 'currentColor'}" d="M${6 + i * 24} 42${[...Array(cs.length > 1 ? 5 : 15)].map((_, j) => `L${10 + i * 24 + j * 5.4} ${(j % 2 ? 40 : 8) + (Math.random() - .5) * 7}`).join('')}"/>`).join('')}</svg><span>${ok ? '' : t('penNeed.' + p.need[0])}</span>`;
    b.onclick = () => { if (!ok) return SFX.no(); S.skin = k; pens(); SFX.buy(); save(); penCase(); }; el.append(b);
  } show('move', ['adsense', 'none', 'demo'].includes(Ads.platform) && self === top); $('code').value = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
}
$('code').onfocus = e => e.target.select(); $('code').oninput = () => put($('moveNote'), '');
$('bPaste').onclick = async () => {
  let c = $('code').value.trim(); const mine = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); if (c === mine) try { c = (await navigator.clipboard.readText()).trim(); } catch {}
  if (c === mine) { put($('moveNote'), t('moveHand')); return SFX.no(); } // the browser keeps the clipboard to itself, or it holds this same code
  try { const o = JSON.parse(decodeURIComponent(escape(atob(c)))); if (typeof o.bank !== 'number' || typeof o.lv !== 'object') throw 0; load(JSON.stringify(o)); save(); run = null; put($('moveNote'), t('moveOk')); setTimeout(() => location.reload(), 700); } catch { put($('moveNote'), t('moveBad')); SFX.no(); }
};

// ---------- texts and buttons ----------
const HORN = on => `<svg viewBox="0 0 30 24" aria-hidden="true"><path d="M3 9v7l5 .4 7 5.600V2.500L8 8.500z"/>${on ? '<path d="M19 8c2.500 2 2.500 6 0 8M23 4.500c5 4 5 11 0 15"/>' : '<path d="M20 8l7 8M27 8l-7 8"/>'}</svg>`;
function texts() {
  document.querySelectorAll('[data-t]').forEach(e => put(e, t(e.dataset.t))); document.querySelectorAll('.dateline').forEach(e => { e.textContent = cap(dateLine(today(), innerWidth > 480)); }); $('bWas').firstElementChild.style.fontSize = Math.min(1, 16 / t('paper').length) + 'em'; world.label(theTown()); $('bSound').innerHTML = HORN(S.sound); $('bSound').setAttribute('aria-label', t('sound')); $('bSound').setAttribute('aria-pressed', S.sound); $('lang').setAttribute('aria-label', t('lang'));
  const mix = []; const B = t('brief'), D = t('deck'), O = Object.values(t('lost')), Hs = Object.values(t('h')).flat().map(s => s.replace('{n}', () => 2 + Math.floor(Math.random() * 40))); Hs.forEach((h, i) => mix.push([h, `${D[i % D.length]} ${B[(i * 3) % B.length]} ${O[(i * 5) % O.length]} ${B[(i * 5 + 2) % B.length]} ${O[(i * 7 + 3) % O.length]}`])); world.columns(mix.sort(() => Math.random() - .5), 'Head', 'Txt');
}
$('lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''); $('lang').onchange = e => { S.lang = e.target.value; setLang(S.lang); save(); texts(); newRun(false, true); e.target.blur(); };
$('bSound').onclick = () => { S.sound = !S.sound; initAudio(); setSound(S.sound); Ads.sound(S.sound); save(); $('bSound').innerHTML = HORN(S.sound); $('bSound').setAttribute('aria-pressed', S.sound); $('bSound').blur(); };
$('bDaily').onclick = () => { initAudio(); SFX.page(); if (dare?.n !== today().n) dare = null; newRun(true); }; $('bAlbum').onclick = () => { initAudio(); SFX.page(); album(); }; $('bUp').onclick = () => { initAudio(); results(true); };
$('again').onclick = next; $('bHome').onclick = () => { if (state !== 'news') return; dare = null; SFX.page(); newRun(false, true); }; $('bShare').onclick = () => share(); $('copy').onclick = copy; $('extYes').onclick = extend; $('extNo').onclick = () => { if (state === 'offer') { SFX.end(); finish(); } };
$('x2').onclick = async () => { if (last.doubled || state !== 'news') return; state = 'wait'; const ok = await Ads.rewarded(); state = 'news'; if (ok) return double(); toast(t('noad')); stats(); shop(); };
// Also for an ad that came late, watched to the end after we had given up on it.
function double() { if (!last || last.doubled) return; last.doubled = true; S.bank += last.money; SFX.cat(3); save(); if (state === 'news') { stats(); shop(); } }
$('moonBtn').onclick = () => { if (state !== 'poster') return; show('poster', false); finish(); };
// A tap meant for the last screen does not press something on the new one.
addEventListener('click', e => { if (e.isTrusted && performance.now() - since < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
// The same game in two tabs: the newest save wins.
addEventListener('storage', e => { if (e.key !== KEY || !e.newValue) return; load(e.newValue); setLang(S.lang || detect(Ads.lang)); name(); $('lang').value = lang(); setSound(S.sound); Ads.sound(S.sound); pens(); texts(); if (front) newRun(false, true); else if (state === 'news') shop(); });
document.querySelectorAll('.close').forEach(b => { b.onclick = away; }); $('shareBox').onclick = e => { if (e.target.id === 'shareBox') away(); }; document.querySelectorAll('.pen-btn').forEach(b => { b.dataset.pen ||= 'under'; });

// ---------- input ----------
const steerable = () => (state === 'run' || state === 'ready') && $('album').hidden && $('townBox').hidden, stick = $('stick'), GL = $('gl');
const thumb = e => { initAudio(); if (!steerable()) return; if (input.id !== null) { input.next = { id: e.pointerId, x: e.clientX, y: e.clientY }; return doGust(); } input.id = e.pointerId; input.ox = e.clientX; input.oy = e.clientY; input.jx = input.jz = 0; try { GL.setPointerCapture(e.pointerId); } catch {} };
GL.addEventListener('pointerdown', thumb); $('play').addEventListener('pointerdown', thumb); // a thumb may go down on Play and drag at once
addEventListener('pointermove', e => {
  if (front) aim(e); if (e.pointerId === input.next?.id) { input.next.x = e.clientX; input.next.y = e.clientY; } if (e.pointerId !== input.id) return; const R = 58; let dx = e.clientX - input.ox, dy = e.clientY - input.oy; const d = Math.hypot(dx, dy); if (d > R) { input.ox += dx * (1 - R / d); input.oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; }
  if (d <= 6) { input.jx = input.jz = 0; stick.lastElementChild.style.transform = ''; } else { input.jx = dx / R * 1.25; input.jz = dy / R * 1.25; stick.hidden = false; stick.style.transform = `translate(${input.ox}px,${input.oy}px)`; stick.lastElementChild.style.transform = `translate(${dx}px,${dy}px)`; }
});
const lift = e => { const q = input.next; if (e.pointerId === q?.id) input.next = null; if (e.pointerId !== input.id) return; if (q) { input.id = q.id; input.ox = q.x; input.oy = q.y; input.jx = input.jz = 0; input.next = null; return; } /* the other thumb takes over */ if (e.type === 'pointerup' && !input.jx && !input.jz) drift(); input.id = null; input.jx = input.jz = 0; stick.hidden = true; }, drift = () => { if (state === 'ready' && steerable()) input.auto = true; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift); $('play').onclick = drift;
const doGust = () => { if (state !== 'run' || !sim.st.gust) return; if (sim.gust()) { SFX.gust(); buzz(30); shake = Math.max(shake, .5); } else SFX.no(); }; $('gust').addEventListener('pointerdown', e => { e.preventDefault(); doGust(); }); $('gust').onmousedown = e => e.preventDefault(); $('gust').onclick = e => { if (!e.detail) doGust(); }; // (never keeps the focus, or the space bar would press it)
const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener('keydown', e => {
  const el = e.target.tagName; if (paused || state === 'boot' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') return SHEETS.some(k => !$(k).hidden) ? away() : rest(); if (el === 'SELECT' || el === 'INPUT' || (el === 'A' && e.code === 'Enter')) return;
  if (e.code === 'KeyM' && !e.repeat) $('bSound').click(); if (DIR[e.code]) { if (steerable()) { input.keys.add(e.code); initAudio(); } if (input.keys.has(e.code)) e.preventDefault(); /* still held when the ink runs dry: the page does not scroll */ } if (e.code !== 'Space' && (e.code !== 'Enter' || el === 'BUTTON')) return; if (el === 'BUTTON' && !['offer', 'poster', 'wait'].includes(state)) return; e.preventDefault(); if (e.repeat) return;
  const idle = e.timeStamp - spaceAt > 700 && performance.now() - since > 700; spaceAt = e.timeStamp; if (state === 'ready') drift(); else if (state !== 'news') doGust(); else if (idle && $('shareBox').hidden && $('album').hidden) next();
});
addEventListener('keyup', e => input.keys.delete(e.code)); addEventListener('blur', () => input.keys.clear()); addEventListener('contextmenu', e => e.target.id !== 'shareImg' && e.target.tagName !== 'INPUT' && e.preventDefault());
const eye = new T.Vector2(); const aim = e => { eye.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); };
function steer() { let x = input.jx, z = input.jz; for (const k of input.keys) { x += DIR[k][0]; z += DIR[k][1]; } if (input.auto && (x || z)) { input.auto = false; if (!guide) note(); } input.x = x; input.z = input.auto ? -1 : z; }

// ---------- the Moon ----------
const dir = new T.Vector3(), at = new T.Vector3(), goal = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(); let moonK = .1, cine = null;
function moon(dt, r, cov, mix) {
  // She hangs at a fixed place in the sky, bigger and more worried as you grow, and never takes her eyes off you.
  const M = world.moon, m = M.mesh, c = sim.cat, tall = W < H, want = front ? (tall ? .118 : .17) : .075 + c * .013 + (c === 5 ? sim.progress * .045 : 0); moonK += (want - moonK) * Math.min(1, dt * 2.4);
  const sx = mix(tall ? -.5 : .72, tall ? .68 : .76), sy = mix(tall ? .25 : .3, (tall ? .62 : .6) - c * (tall ? .02 : .036)); dir.set(...(cov ? [cov[0], cov[1]] : [sx, sy]), .5).unproject(cam).sub(cam.position).normalize(); let D = 1500, size = 1500 * (cov ? cov[2] : moonK); at.copy(cam.position).addScaledVector(dir, D);
  const p = project(sim.x, tor.h * .5, sim.z) || [W / 2, H / 2], gx = front ? eye.x - sx : p[0] / W * 2 - 1 - sx, gy = front ? eye.y - sy : 1 - p[1] / H * 2 - sy, gl = Math.hypot(gx, gy) || 1; M.gaze.value.set(gx / gl * Math.min(1, gl * 1.6), gy / gl * Math.min(1, gl * 1.6)); M.blink.value = time % 4 < .13 ? 1 : 0;
  let spin = Math.sin(time * .6) * .05; m.visible = !(state === 'poster' || (sim.moon && state !== 'cine')); rope.clear();
  if (cine) {
    const C = cine; C.t += dt; const q = (a, b) => { const k = clamp((C.t - a) / (b - a)); return k * k * (3 - 2 * k); }, fly = q(0, 1), grip = q(.85, 1.25), pull = q(1.7, 3.9), gulp = q(3.75, 4.6), top = funnelH(r);
    goal.set(sim.x + Math.cos(C.t * 3) * r * .3 * pull, top * (1.22 - gulp * .8), sim.z + Math.sin(C.t * 3) * r * .3 * pull); at.lerp(goal, pull); const far = at.distanceTo(cam.position); size = (size * (1 - pull) + r * 1.45 * pull) * (1 - gulp); spin += Math.sin(C.t * 26) * .05 * grip + pull * C.t * .5; shake = Math.max(shake, .25 * grip + .45 * pull * (1 - gulp));
    // The loop leaves the ground, flies up, closes around her and hauls her down.
    right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); const N = 44, P = C.poly, R = Math.max(size, .01) * (1.9 - grip * .86), pt = i => { const a = i / N * 6.283 - 1.2, g = P[Math.floor(i % N / N * P.length)], x = Math.cos(a) * R * (1 - grip * .27), y = Math.sin(a) * R * (.34 - grip * .12) - size * (.12 + grip * .56); return [g[0] * (1 - fly) + (at.x + right.x * x + up.x * y) * fly, .1 * (1 - fly) + (at.y + right.y * x + up.y * y) * fly + Math.sin(fly * Math.PI) * top * .6, g[1] * (1 - fly) + (at.z + right.z * x + up.z * y) * fly, Math.sin(a) > 0]; };
    if (gulp < .98) { const bit = (a, b) => rope.bit(a[0], a[1], a[2], time - 2, b[0], b[1], b[2], time - 1, 7, 9, FLASH); for (let i = 0; i < N; i++) { const a = pt(i), b = pt(i + 1); if (!(a[3] && grip > .5 && Math.abs(i / N * 6.283 - 1.2 - 1.57) < 1.35)) bit(a, b); } const k0 = [sim.x, top * .96, sim.z], k1 = pt(N * .94 | 0); let b = k0; for (let i = 1; i <= 14; i++) { const u = i / 14, s = Math.sin(u * Math.PI) * (1 - grip * .8) * top * .3, a = [k0[0] + (k1[0] - k0[0]) * u, k0[1] + (k1[1] - k0[1]) * u + s * Math.sin(u * 9 + C.t * 7), k0[2] + (k1[2] - k0[2]) * u]; bit(b, a); b = a; } }
    if (C.t > 1.4 && !C.shot) { C.shot = true; run.shot = 99; wantSnap = true; } if (C.t > 4.7) { cine = null; state = 'poster'; still = 0; SFX.cat(5); world.burst(sim.x, top * .6, sim.z, 90, 7, [1, 0, 4], 2); $('face').src = engr.moon(1.6, 230, 460); put($('moonNew'), run.daily ? '' : t('moonNew')); show('poster'); { const h = document.querySelector('.poster h2'); h.style.fontSize = ''; const k = h.clientWidth / h.scrollWidth; if (k < 1) h.style.fontSize = Math.floor(parseFloat(getComputedStyle(h).fontSize) * k) + 'px'; } since = performance.now(); $('moonBtn').focus({ preventScroll: true }); rope.clear(); }
    void far;
  }
  M.draw(cov ? 1.25 : front ? 0 : cine ? 1.6 : c / 5); m.position.copy(at); m.scale.setScalar(Math.max(size, 1e-3)); m.quaternion.copy(cam.quaternion); m.rotateZ(spin);
}

// ---------- frame ----------
const look = new T.Vector3(); let prev = 0, needSize = false, slip = 0;
// Slow device: fewer pixels, then fewer things far away. If that does not help (screen locked to 30 Hz, battery saver) the sharp picture comes back;
// after a while of smooth running one step up is tried, and each failed try makes the next one wait three times longer.
const Q = { n: 0, t: 0, skip: 30, top: quality, was: 0, from: quality, good: 0, wait: 6, trial: false, stuck: false };
function ladder(raw) {
  if (Q.skip > 0) return void Q.skip--; if (raw >= .1) return; Q.t += raw; if (++Q.n < 80) return;
  const avg = Q.t / 80, go = q => { quality = q; needSize = true; Q.skip = 20; Q.good = 0; }; Q.n = Q.t = 0; // (the new size waits for the next frame: resizing clears the picture)
  if (avg > .027) {
    Q.good = 0; if (Q.stuck) return; if (Q.trial) { Q.trial = false; Q.wait *= 3; return go(quality + 1); }
    if (!Q.was) { Q.was = avg; Q.from = quality; } if (quality < 3) return go(quality + 1); if (avg > Q.was * .92) { Q.stuck = true; go(Q.from); } Q.was = 0;
  } else { Q.was = 0; Q.trial = false; if (avg < .02) { Q.stuck = false; if (quality > Q.top && ++Q.good >= Q.wait) { go(quality - 1); Q.trial = true; } } }
}
function frame(ms) {
  requestAnimationFrame(frame); const raw = Math.min(.1, (ms - prev) / 1000 || .016); prev = ms; if (paused || renderer.getContext().isContextLost()) return; if (needSize) resize(); slip = Math.max(0, slip - raw * 3); U.uSlip.value = CALM ? 0 : Math.ceil(slip * 4) * 1.7;
  let dt = raw; if (slow > 0) { slow -= raw; dt *= .25; } if (noteT < 1e8 && (noteT -= raw) <= 0) note();
  if (onPage >= 0) { const m = onPage; onPage += raw; for (const k of [1, 3, 5, 10]) if (m < k * 60 && onPage >= k * 60) count('min-' + k); }
  // Behind a full page nothing moves: no need to draw it sixty times a second.
  if (state === 'news' || state === 'poster') { if ((still += raw) > 2.5 && !wantSnap) return; } else still = 0;
  time += dt; steer(); if (state === 'ready' && $('album').hidden && Math.hypot(input.x, input.z) > .25) begin();
  if (state === 'run') { const n = Math.ceil(dt / .034); for (let i = 0; i < n && state === 'run'; i++) onEvents(sim.step(dt / n, input.x, input.z).slice()); hud(); if (shotT > 0 && (shotT -= dt) <= 0) wantSnap = true; guiding(dt); }
  else if (front) { const a = time * .9, k = Math.min(1, time * .5); sim.vx = Math.cos(a) * 6.5 * k; sim.vz = Math.cos(a * 2) * 6.5 * k; sim.x = 12 + Math.sin(a) * (W < H ? 3.2 : 4.5) * k; sim.z = 1 + Math.sin(a * 2) * 3.2 * k; } // on the cover it doodles on its own
  else { sim.vx *= .95; sim.vz *= .95; }
  if (state === 'offer') { offerT -= raw; $('extBar').style.transform = `scaleX(${clamp(offerT / 8)})`; if (offerT <= 0) { SFX.end(); finish(); } }

  const dying = state === 'out' || state === 'news'; power += ((dying ? 0 : 1) - power) * (1 - Math.exp(-dt * (dying ? 2.2 : 3))); tor.gust += ((sim.gustT > 0 ? 1 : 0) - tor.gust) * Math.min(1, dt * 8); tor.out = front || cine ? 0 : dying || state === 'offer' ? 1 : clamp(1 - sim.time / 5);
  tk += ((front ? 1 : 0) - tk) * (1 - Math.exp(-dt * 4.5)); const mix = (a, b) => b + (a - b) * tk, r = sim.r * mix(1.5, 1), d = Math.hypot(sim.x - trail[0], sim.z - trail[1]); U.uTime.value = time; if (!CALM) U.uBoil.value = Math.floor(time * 10) % 64;
  if ((state === 'run' || front) && d > Math.max(.4, r * .1)) { ink.bit(trail[0], .08, trail[1], trail[2], sim.x, .08, sim.z, time, 6, sim.wet, WET); trail = [sim.x, sim.z, time]; }
  tor.update(dt, sim.x, sim.z, r, sim.vx, sim.vz, power);

  balloon(dt); const cov = window.__cover, tall = W < H, D = (17 + r * 6.4) * mix(1, tall ? Math.min(1.42, Math.sqrt(H / W)) : 1); camD += (D * (cine ? 1.25 : 1) - camD) * (1 - Math.exp(-dt * 2.2)); if (cov) camD = cov[3]; const pit = cov?.[6] ?? mix(.34, tall ? .62 : .56); shake = Math.max(0, shake - dt * 1.8); const sh = CALM ? 0 : shake * shake * camD * .02, cx = mix(tall ? 9.8 : 5, sim.x), cz = mix(1, sim.z);
  cam.position.set(cx - Math.sign(cx) * Math.min(Math.abs(cx) * .07, camD * .15 * W / H) + (Math.random() - .5) * sh + (cov?.[4] || 0), Math.sin(pit) * camD + (Math.random() - .5) * sh, cz + Math.cos(pit) * camD); look.set(cam.position.x, cam.position.y - Math.tan(cov?.[5] ?? mix(.045, tall ? .3 : .27)) * 100, cam.position.z - 100); cam.lookAt(look); cam.updateMatrixWorld();
  U.uFog.value.set(camD * 1.7, camD * 2 + 560); world.minPx = [5, 6, 8, 10][quality]; world.shadows = quality < 3; world.update(dt, tor, time, cam, sim.x, sim.z, r, U.uFocal.value, Math.hypot(sim.vx, sim.vz)); moon(dt, r, cov, mix);
  scratch(power * (state === 'run' || front || cine ? 1 : .25), r, Math.hypot(sim.vx, sim.vz), tor.out); renderer.render(scene, cam); if (wantSnap) { wantSnap = false; snap(); }
  if ((state === 'run' || state === 'ready') && !document.hidden) ladder(raw);
}

// ---------- boot ----------
(async () => {
  await Ads.init({ pause() { paused = true; show('adWait'); }, mute() { holdSound(true); }, resume() { paused = false; show('adWait', false); holdSound(false); prev = performance.now(); window.focus(); }, site: siteMute, late: double });
  load(Ads.store.get(KEY)); setLang(S.lang || detect(Ads.lang)); $('lang').value = lang(); setSound(S.sound); Ads.sound(S.sound); await readDare().catch(() => {});
  try { await Promise.race([Promise.all(['20px Mast', '20px Head', '20px Txt', 'italic 20px Txt', 'bold 20px Txt', '20px Pen'].map(f => document.fonts.load(f, 'Moo'))), new Promise(r => setTimeout(r, 2500))]); } catch {}
  const pr = window.MOONADO?.privacy; if (pr) { $('priv').href = pr; show('priv'); if (Ads.platform !== 'adsense') $('move').after($('priv')); }
  resize(); texts(); newRun(false, true); since = 0; /* no screen before this one: the first tap counts */ doodle(); Ads.loaded(); requestAnimationFrame(frame); $('boot').className = 'off';
  { const n = today().n, d = S.born ? n - S.born : 0; count(location.pathname, true); if (d > 0) count(d === 1 || d === 7 ? 'day-' + d : 'day-later'); if (!S.born) { S.born = n; save(); } }
  window.__game = { S, input, newRun, renderer, scene, cam, world, ink, tor, get sim() { return sim; }, get state() { return state; }, get q() { return quality; }, get run() { return run; }, get cine() { return cine; }, cut() { tk = 0; camD = (17 + sim.r * 6.4) * (W < H ? Math.min(1.42, Math.sqrt(H / W)) : 1); }, set quality(v) { quality = v; resize(); } };
})();
