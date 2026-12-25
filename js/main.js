import * as T from './vendor/three.js';
import { CATS, SKINS, TYPES, TYPE_IDS, UPGRADE_IDS, DAILY_LEVELS, costOf, maxLevel, statsOf } from './data.js';
import { Sim } from './sim.js';
import { World } from './world.js';
import { Tornado, funnelH } from './tornado.js';
import { Ads } from './ads.js';
import { SFX, initAudio, setSound, holdSound, setWind, setHeat } from './audio.js';
import { LANGS, setLang, lang, detect, t, nameOf, money } from './i18n.js';

const $ = id => document.getElementById(id), show = (id, v = true) => { $(id).hidden = !v; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const EMO = { chicken: '🐔', pumpkin: '🎃', hay: '🌾', bush: '🌿', fence: '🚧', scarecrow: '👒', mailbox: '📬', hydrant: '🧯', sheep: '🐑', pig: '🐷', cow: '🐄', tree: '🌳', lamp: '💡', tractor: '🚜', car: '🚗', bus: '🚌', billboard: '🪧', house: '🏠', silo: '🛢️', windmill: '🌬️', barn: '🏚️', shop: '🏪', church: '⛪', watertower: '🗼', apartment: '🏢', ferris: '🎡', ufo: '🛸', skyscraper: '🏙️', rocket: '🚀' };

// ---------- save ----------
const KEY = 'moonado1';
const S = { lv: {}, bank: 0, moons: 0, runs: 0, storms: 0, best: 0, coll: {}, skin: 'dust', lang: null, sound: true, daily: { day: 0, best: 0, streak: 0 } };
const save = () => Ads.store.set(KEY, JSON.stringify(S));
const now = new Date(), DAY = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
const DAYN = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 23)) / 864e5);
const q = new URLSearchParams(location.search), challenge = +q.get('d') === DAYN ? Math.max(0, +q.get('c') || 0) : 0;

// ---------- scene ----------
const renderer = new T.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(); scene.fog = new T.Fog('#f3dc98', 60, 500);
const cam = new T.PerspectiveCamera(55, 1, .5, 4200), world = new World(scene, touch ? 1024 : 2048), tor = new Tornado(scene);
let W = 1, H = 1, quality = touch ? 1 : 0; const ratio = () => Math.min(devicePixelRatio || 1, [2, 1.6, 1.1, .8][quality]);
function resize() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(ratio()); renderer.setSize(W, H, false); cam.aspect = W / H; cam.fov = W < H ? 66 : 54; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);

const icons = {};
function makeIcons() {
  const s = new T.Scene(), c = new T.PerspectiveCamera(30, 1, .1, 500), l = new T.DirectionalLight('#fff', 2.6), m = new T.MeshLambertMaterial({ vertexColors: true }); l.position.set(3, 5, 4); s.add(l, new T.HemisphereLight('#fff', '#b99f6a', 2));
  renderer.setPixelRatio(1); renderer.setSize(128, 128, false); renderer.setClearColor(0, 0);
  for (const id of TYPE_IDS) { const g = world.geo[id]; g.computeBoundingSphere(); const b = g.boundingSphere, k = new T.Mesh(g, m); s.add(k); c.position.set(b.center.x + b.radius * 2.2, b.center.y + b.radius * 1.3, b.center.z + b.radius * 3.2); c.lookAt(b.center); renderer.render(s, c); icons[id] = renderer.domElement.toDataURL(); s.remove(k); }
}
const MOONICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="#fffbe8"/><g fill="#d9d2b8"><circle cx="17" cy="42" r="6"/><circle cx="44" cy="15" r="5"/><circle cx="47" cy="46" r="4"/></g><circle cx="24" cy="28" r="3.5" fill="#3a3440"/><circle cx="41" cy="28" r="3.5" fill="#3a3440"/><ellipse cx="32.500" cy="38" rx="4" ry="5" fill="#3a3440"/></svg>');

// ---------- state ----------
let state = 'boot', sim, daily = false, time = 0, power = 0, shake = 0, paused = false, extended = false, extT = 0, cine = 0, camD = 40, slow = 0, last = null, painted = '', shot = 0, hint = 0, doubled = false;
const input = { x: 0, z: 0, id: null, ox: 0, oy: 0, keys: new Set() };

function newRun(isDaily = false, fromTitle = false) {
  daily = isDaily; extended = false; doubled = false; shot = 0;
  const town = daily ? DAY : S.moons + 1, moons = daily ? 0 : S.moons;
  sim = new Sim({ town, run: daily ? DAY : S.runs + 1, stats: statsOf(daily ? DAILY_LEVELS : S.lv, moons), moons });
  world.palette(daily ? DAY % 4 : S.moons); const key = town + '/' + (daily ? DAY % 4 : S.moons % 4);
  world.load(sim, painted !== key); painted = key; tor.skin(SKINS[S.skin].colors);
  state = 'ready'; cine = 0; setHeat(0); show('news', false); show('extend', false); show('moonWin', false);
  show('title', fromTitle); show('corner', fromTitle); show('hud', !fromTitle); show('gust', false); input.x = input.z = 0;
  const goal = daily && Math.max(challenge, 0); show('target', !!goal); if (goal) $('target').textContent = t('beat', { n: money(goal) });
  if (!fromTitle) shout(daily ? t('daily') : t("again"), t(touch ? 'start' : 'startK'));
  if (fromTitle) { $('startTxt').textContent = t(touch ? 'start' : 'startK'); $('dailySub').textContent = S.daily.day === DAY ? `${t('best')} ${money(S.daily.best)}` : t('dailySub'); $('albumSub').textContent = `${Object.keys(S.coll).length}/${TYPE_IDS.length}`; $('upSub').textContent = money(S.bank); show('bUp', S.runs > 0); }
  hud(true); tickNow = 0;
}
function begin() { state = 'run'; show('title', false); show('corner', false); show('hud'); show('gust', sim.st.gust > 0); $('shout').className = ''; Ads.gameplay(true); initAudio(); }

// ---------- feedback ----------
function pop(text, cls = '', x = sim.x, y = null, z = sim.z) {
  const v = new T.Vector3(x + (Math.random() - .5) * sim.r * 2, y ?? tor.h * .5, z).project(cam); if (v.z > 1) return;
  const e = document.createElement('span'); e.textContent = text; e.className = cls; e.style.left = Math.max(50, Math.min(W - 50, (v.x + 1) / 2 * W)) + 'px'; e.style.top = Math.max(150, (1 - v.y) / 2 * H) + 'px';
  const p = $('pops'); if (p.childElementCount > 12) p.firstChild.remove(); p.append(e); e.onanimationend = () => e.remove();
}
function shout(a, b = '') { const e = $('shout'); e.className = ''; e.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; e.append(s); } void e.offsetWidth; e.className = 'on'; }
let tickNow = 0; function tick(msg) { const e = $('tick'); e.className = ''; e.textContent = msg; void e.offsetWidth; e.className = 'go'; tickNow = 6; }
const REP = ['chicken', 'cow', 'car', 'house', 'apartment', 'skyscraper'];
let hudCat = -1;
function hud(force) {
  const c = sim.cat; $('cash').textContent = money(sim.money); const s = Math.ceil(sim.time), k = $('clock'); if (k.textContent !== String(s)) { k.textContent = s; $('clockBox').classList.toggle('low', s <= 5 && state === 'run'); if (state === 'run' && s <= 5 && s > 0) SFX.tick(); }
  $('bar').style.transform = `scaleX(${sim.progress})`; $('gust').style.setProperty('--k', 1 - sim.gustCd / sim.gustMax);
  const on = sim.combo >= 5; $('combo').className = on ? 'on' : ''; if (on) $('comboN').textContent = 'x' + sim.combo;
  if (force || c !== hudCat) { hudCat = c; $('f0').textContent = 'F' + c; $('f1').textContent = c < 5 ? 'F' + (c + 1) : 'F6'; $('nextTxt').textContent = c < 5 ? `${t('next')}: ${nameOf(REP[c + 1], 2)}` : t('moonNext'); $('nextImg').src = c < 5 ? icons[REP[c + 1]] : MOONICON; }
}
const photo = $('photo').getContext('2d');
function snap() { const c = renderer.domElement, a = 1080 / 800; let w = c.width, h = w / a; if (h > c.height * .86) { h = c.height * .86; w = h * a; } photo.drawImage(c, (c.width - w) / 2, Math.max(0, (c.height - h) * .55), w, h, 0, 0, 1080, 800); }

const COLORS = { pumpkin: '#f0821e', hay: '#edc248', tree: '#57992f', bush: '#5c9a34', house: '#b9432f', barn: '#c9302a', car: '#3a83c9', apartment: '#d99a7c', skyscraper: '#8fb4c2', bus: '#f6b51c' };
let gain = 0, gainT = 0;
function onEvents(ev) {
  for (const e of ev) {
    if (e.e === 'eat') {
      const { o, T: K, v } = e; world.eat(o, sim.r); gain += v; SFX.pop(sim.combo, K.tier); SFX.voice(o.t);
      if (K.tier >= 2) { world.burst(o.x, 1 + K.rad * .4, o.z, K.tier * 2, K.rad * .55, COLORS[o.t] || '#fff6df'); shake = Math.min(1, shake + K.tier * .035 * (K.tier >= sim.cat ? 1.5 : .5)); }
      if (K.tier >= 5) slow = .07;
      if (!S.coll[o.t]) { pop(t('new') + ' ' + nameOf(o.t), 'c'); if (sim.count > 1) tick(`${t('new')} ${nameOf(o.t)}`); } S.coll[o.t] = (S.coll[o.t] || 0) + 1;
      if (o.gold) { shout('+' + money(v), t('golden')); world.burst(o.x, 2, o.z, 18, 2, '#ffc81e'); SFX.cat(4); }
    } else if (e.e === 'move') world.place(e.o, 0, Math.abs(Math.sin(time * 16 + e.o.id)) * .35);
    else if (e.e === 'block') { world.wobble(e.o); if (time > hint) { hint = time + 2.4; pop(t('needs', { c: 'F' + e.tier }), 'r', e.o.x, 6, e.o.z); } }
    else if (e.e === 'orb') { SFX.orb(); pop(t('secs', { n: 3 }), 'c'); plus(); }
    else if (e.e === 'cat') { shout('F' + e.c, t('secs', { n: 4 })); SFX.cat(e.c); setHeat(e.c); if (!calm) world.skyM.uniforms.flash.value = 1; shake = 1; plus(); shot = .55; if (e.c >= 4) Ads.happy(); }
    else if (e.e === 'moon') { state = 'cine'; cine = 0; SFX.moon(); shake = 1; Ads.happy(); Ads.gameplay(false); show('hud', false); show('gust', false); }
    else if (e.e === 'end') ending();
  }
}
const plus = () => { const c = $('clockBox'); c.classList.add('plus'); setTimeout(() => c.classList.remove('plus'), 400); };

// ---------- end of a run ----------
function ending() {
  Ads.gameplay(false); snap();
  if (!extended && Ads.rewardedReady && sim.count > 8) { state = 'offer'; extT = 6; $('extGoal').textContent = t('extGoal', { p: Math.round(sim.progress * 100), n: sim.cat < 5 ? 'F' + (sim.cat + 1) : t('moonNext') }); show('extend'); }
  else finish();
}
async function extend() {
  if (state !== 'offer') return; state = 'wait'; show('extend', false); const ok = await Ads.rewarded('extra-time');
  if (ok) { extended = true; sim.addTime(15); state = 'run'; Ads.gameplay(true); pop(t('secs', { n: 15 }), 'c'); plus(); } else { tick(t('noad')); finish(); }
}
function headline() {
  if (sim.moon) return t('h.moon')[0]; if (sim.count < 12) return t('h.few')[S.runs % 2];
  let best = 'chicken', bs = 0; for (const k in sim.eaten) { const s = t('h.' + k) ? (TYPES[k].tier + 1) ** 1.6 * Math.min(30, sim.eaten[k]) * (['ufo', 'rocket', 'ferris', 'church'].includes(k) ? 9 : 1) : 0; if (s > bs) { bs = s; best = k; } }
  const n = sim.eaten[best] || 0, l = t('h.' + best).filter(x => n > 1 || !x.includes('{n}')); return (l.length ? l[S.runs % l.length] : t('h.few')[0]).replace('{n}', n);
}
function finish() {
  state = 'out'; show('extend', false); show('gust', false); SFX.end(); setHeat(0); S.runs++;
  last = { money: sim.money, cat: sim.moon ? 6 : sim.cat, eaten: { ...sim.eaten }, path: sim.path, daily, rec: false, line: headline() };
  if (daily) {
    const d = S.daily; if (d.day !== DAY) { const p = new Date(now); p.setDate(p.getDate() - 1); const y = p.getFullYear() * 10000 + (p.getMonth() + 1) * 100 + p.getDate(); d.streak = d.day === y ? d.streak + 1 : 1; d.day = DAY; d.best = 0; }
    last.rec = sim.money > d.best; d.best = Math.max(d.best, sim.money);
  } else { S.storms++; last.rec = S.best > 0 && sim.money > S.best; S.best = Math.max(S.best, sim.money); }
  S.bank += sim.money; save(); setTimeout(results, sim.moon ? 0 : 900);
}
function results() {
  state = 'news'; show('hud', false); show('news'); $('shout').className = ''; $('strap').textContent = last.daily ? t('dailyDone', { n: DAYN }) : t('breaking'); $('headline').textContent = last.line;
  $('news').firstElementChild.scrollTop = 0; stats(); shop(); tick(last.daily && challenge && last.money > challenge ? t('beaten') : t('ticker')[S.runs % t('ticker').length]);
}
function stats() {
  const n = Object.values(last.eaten).reduce((a, b) => a + b, 0); const best = last.daily ? [`${t('streak')}: ${S.daily.streak}`, money(S.daily.best)] : [t('best'), money(S.best)];
  $('stats').innerHTML = `<div class="${last.rec ? 'rec' : ''}"><span>${last.rec ? t('record') : t('damages')}</span><b>${money(last.money * (doubled ? 2 : 1))}</b></div><div><span>${t('cata')}</span><b>F${last.cat}</b></div><div><span>${t('eaten')}</span><b>${n}</b></div><div><span>${best[0]}</span><b>${best[1]}</b></div>`;
  show('x2', doubled || Ads.rewardedReady); $('x2').disabled = doubled; $('x2t').textContent = doubled ? t('x2done') : `${t('x2')} +${money(last.money)}`; $('x2').style.opacity = doubled ? .55 : 1;
}
function shop() {
  $('bank').textContent = money(S.bank); const el = $('ups'); el.textContent = '';
  for (const u of UPGRADE_IDS) {
    const l = S.lv[u] || 0, mx = maxLevel(u, S.moons), full = l >= mx, c = costOf(u, l), can = !full && S.bank >= c, b = document.createElement('button'), [n, d] = t('up.' + u);
    b.className = can ? 'can' : ''; b.dataset.u = u; b.innerHTML = `<span><b>${n}</b><small>${d}</small></span><em>${l}/${mx}</em><u>${full ? t('max') : money(c)}</u>`;
    b.onclick = () => { if (!can) return SFX.no(); S.bank -= c; S.lv[u] = l + 1; SFX.buy(); save(); shop(); }; el.append(b);
  }
}
async function next() { if (state !== 'news') return; state = 'wait'; await Ads.interstitial(S.runs); newRun(false); }

// ---------- share ----------
async function share() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d'); g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 1080, 1350); g.drawImage($('photo'), 0, 0, 1080, 800);
  g.fillStyle = '#d8291f'; g.fillRect(0, 740, 1080, 74); g.fillStyle = '#fff'; g.font = '800 46px BC'; g.textBaseline = 'middle'; g.fillText(last.daily ? t('dailyDone', { n: DAYN }) : t('breaking'), 40, 780);
  g.fillStyle = '#152c33'; let size = 82, lines; do { g.font = `italic 900 ${size}px BC`; lines = []; let l = ''; for (const w of last.line.split(' ')) { if (g.measureText(l + w).width > 1000) { lines.push(l); l = ''; } l += w + ' '; } lines.push(l); size -= 4; } while (lines.length > 3); lines.forEach((l, i) => g.fillText(l, 40, 874 + i * (size + 2)));
  // The scar: this run's path through the county.
  g.save(); g.translate(860, 1112); g.fillStyle = '#86b93f'; g.fillRect(0, 0, 180, 200); g.beginPath(); g.rect(0, 0, 180, 200); g.clip(); g.strokeStyle = '#8b4c2c'; g.lineJoin = g.lineCap = 'round'; const P = last.path; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const k = Math.min(140 / (x1 - x0 + 1), 160 / (z1 - z0 + 1)); g.lineWidth = 9; g.beginPath(); P.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](90 + (x - (x0 + x1) / 2) * k, 100 + (z - (z0 + z1) / 2) * k)); g.stroke(); g.restore();
  [[t('damages'), money(last.money)], [t('cata'), 'F' + last.cat]].forEach(([a, b], i) => { g.font = '600 38px BC'; g.fillStyle = '#4a6066'; g.fillText(a, 40 + i * 400, 1138); g.font = 'italic 900 110px BC'; g.fillStyle = '#d8291f'; g.fillText(b, 40 + i * 400, 1212); }); g.font = 'italic 900 56px BC'; g.fillStyle = '#152c33'; g.fillText('MOONADO', 40, 1308);
  $('shareImg').src = c.toDataURL('image/jpeg', .9); show('shareBox'); sharePic = c;
}
let sharePic;
function shareText() {
  const top = Object.entries(last.eaten).sort((a, b) => TYPES[b[0]].val * b[1] - TYPES[a[0]].val * a[1]).slice(0, 5).map(([k, n]) => `${EMO[k]}x${n}`).join(' '), CFG = window.MOONADO, url = CFG.link ? `${CFG.link === true ? location.origin + location.pathname : CFG.link}${last.daily ? `?d=${DAYN}&c=${last.money}` : ''}` : '';
  return `MOONADO 🌪️${last.daily ? ' #' + DAYN : ''}\nF${last.cat} · ${money(last.money)}\n${top}\n${last.line}${url ? '\n' + url : ''}`;
}
$('copy').onclick = async () => {
  const text = shareText(); try { if (touch && navigator.canShare) { const b = await new Promise(r => sharePic.toBlob(r, 'image/jpeg', .9)), f = new File([b], 'moonado.jpg', { type: 'image/jpeg' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; } } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); $('shareNote').textContent = t('copied'); } catch { $('shareNote').textContent = text; }
};

// ---------- collection & skins ----------
const unlocked = k => { const n = SKINS[k].need; if (!n) return true; return (n[0] === 'moons' ? S.moons : n[0] === 'streak' ? S.daily.streak : S.coll[n[0]] || 0) >= n[1]; };
function album() {
  $('cards').innerHTML = TYPE_IDS.map(k => { const n = S.coll[k] || 0; return `<div class="${n ? '' : 'no'}"><img alt="" src="${icons[k]}"><b>${n ? n.toLocaleString(lang()) : '?'}</b>${n ? nameOf(k, n) : 'F' + TYPES[k].tier}</div>`; }).join('');
  const el = $('skins'); el.textContent = ''; for (const k in SKINS) { const ok = unlocked(k), b = document.createElement('button'), c = SKINS[k].colors; b.className = (ok ? '' : 'lock ') + (S.skin === k ? 'on' : ''); b.innerHTML = `<i style="background:linear-gradient(165deg,${c[1]} 12%,${c[0]} 12% 38%,${c[2]} 38% 50%,${c[0]} 50% 74%,${c[1]} 74% 84%,${c[0]} 84%)"></i>${ok ? '' : t('skinNeed.' + SKINS[k].need[0])}`; b.setAttribute('aria-label', k); b.onclick = () => { if (!ok) return SFX.no(); S.skin = k; tor.skin(c); SFX.buy(); save(); album(); }; el.append(b); }
  show('album');
}

// ---------- texts & buttons ----------
const SND = on => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/>${on ? '<path d="M16 9a4 4 0 0 1 0 6M18.500 6a8 8 0 0 1 0 12"/>' : '<path d="M16 9l6 6M22 9l-6 6"/>'}</svg>`;
function texts() { document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t)); $('bSound').innerHTML = SND(S.sound); $('bSound').setAttribute('aria-label', t('sound')); hudCat = -1; }
$('lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('lang').onchange = e => { S.lang = e.target.value; setLang(S.lang); save(); texts(); newRun(false, true); e.target.blur(); };
$('bSound').onclick = () => { S.sound = !S.sound; initAudio(); setSound(S.sound); save(); texts(); };
$('bDaily').onclick = () => { initAudio(); newRun(true); }; $('bAlbum').onclick = () => { initAudio(); album(); };
$('bUp').onclick = () => { initAudio(); if (!last) last = { money: 0, cat: 0, eaten: {}, path: [[0, 0]], line: t('ticker')[0] }; doubled = true; if (last.money === 0) snap(); show('title', false); show('corner', false); results(); };
$('again').onclick = next; $('bHome').onclick = () => newRun(false, true); $('bShare').onclick = share;
$('extYes').onclick = extend; $('extNo').onclick = () => state === 'offer' && finish();
$('x2').onclick = async () => { if (doubled || state !== 'news') return; if (await Ads.rewarded('double')) { doubled = true; S.bank += last.money; SFX.cat(3); save(); } else tick(t('noad')); stats(); shop(); };
$('moonBtn').onclick = async () => { if (state !== 'moonwin') return; if (!daily) S.moons++; finish(); show('moonWin', false); };
document.querySelectorAll('.close').forEach(b => b.onclick = () => b.closest('.over').hidden = true);

// ---------- input ----------
const steerable = () => (state === 'run' || state === 'ready') && $('album').hidden;
$('gl').addEventListener('pointerdown', e => { initAudio(); if (!steerable()) return; if (input.id !== null) return doGust(); input.id = e.pointerId; input.ox = e.clientX; input.oy = e.clientY; input.jx = input.jz = 0; try { $('gl').setPointerCapture(e.pointerId); } catch {} });
addEventListener('pointermove', e => {
  if (e.pointerId !== input.id) return; let dx = e.clientX - input.ox, dy = e.clientY - input.oy; const d = Math.hypot(dx, dy), R = 58; if (d > R) { input.ox += dx * (1 - R / d); input.oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; }
  if (d > 6) { input.jx = dx / R * 1.25; input.jz = dy / R * 1.25; show('stick'); const s = $('stick'); s.style.left = input.ox + 'px'; s.style.top = input.oy + 'px'; s.firstChild.style.transform = `translate(${dx}px,${dy}px)`; }
});
const lift = e => { if (e.pointerId === input.id) { input.id = null; input.jx = input.jz = 0; show('stick', false); } }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
const doGust = () => { if (state === 'run' && sim.gust()) { SFX.gust(); tor.gust = 1; shake = Math.max(shake, .4); } }; $('gust').addEventListener('pointerdown', doGust);
const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener('keydown', e => { if (e.target.tagName === 'SELECT') return; if (DIR[e.code]) { input.keys.add(e.code); initAudio(); e.preventDefault(); } if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; if (state === 'news' && $('shareBox').hidden) next(); else doGust(); } });
addEventListener('keyup', e => input.keys.delete(e.code)); addEventListener('blur', () => input.keys.clear()); addEventListener('contextmenu', e => e.target.id !== 'shareImg' && e.preventDefault());
function steer() { let x = input.jx || 0, z = input.jz || 0; for (const k of input.keys) { x += DIR[k][0]; z += DIR[k][1]; } input.x = x; input.z = z; }

// ---------- frame ----------
const look = new T.Vector3(), mp = new T.Vector3(), dir = new T.Vector3(); let prev = 0, slowN = 0, fps = 0, scarT = 0, moonK = .1;
function frame(ms) {
  requestAnimationFrame(frame); const raw = Math.min(.1, (ms - prev) / 1000 || .016); prev = ms; if (paused) return;
  let dt = raw; if (slow > 0) { slow -= raw; dt *= .25; } time += dt; steer();
  if (state === 'ready' && $('album').hidden && Math.hypot(input.x, input.z) > .25) begin();
  if (state === 'run') { const n = Math.ceil(dt / .034); for (let i = 0; i < n && state === 'run'; i++) { sim.ev.length = 0; onEvents(sim.step(dt / n, input.x, input.z).slice()); } hud(); if (shot > 0 && (shot -= dt) <= 0) wantSnap = true; if ((scarT += dt) > .08) { scarT = 0; world.scarAt(sim.x, sim.z, sim.r); } }
  if (gain && (gainT -= dt) <= 0) { pop('+' + money(gain), gain > 400 * (1 + S.moons) ? 'y' : ''); gain = 0; gainT = .32; }
  if (state === 'offer') { extT -= raw; $('extBar').style.transform = `scaleX(${Math.max(0, extT / 6)})`; if (extT <= 0) finish(); }
  if (tickNow > 0 && (tickNow -= raw) <= 0 || !$('tick').textContent) tick(t('ticker')[Math.floor(Math.random() * t('ticker').length)]);

  const title = !$('title').hidden, dying = state === 'out' || state === 'news'; power += ((dying ? 0 : 1) - power) * (1 - Math.exp(-dt * (dying ? 2.2 : 3)));
  tor.gust += ((sim.gustT > 0 ? 1 : 0) - tor.gust) * Math.min(1, dt * 8);
  const r = sim.r * (title ? 1.5 : 1); if (state !== 'run') { sim.vx *= .95; sim.vz *= .95; }
  tor.update(dt, sim.x, sim.z, r, sim.vx, sim.vz, power);

  const D = 17 + r * 6.4; camD += (D * (cine ? 1.25 : 1) - camD) * (1 - Math.exp(-dt * 2.2)); const pit = title ? .3 : W < H ? .62 : .56, cov = window.__cover; if (cov) camD = cov[3];
  shake = Math.max(0, shake - dt * 1.8); const sh = calm ? 0 : shake * shake * camD * .02;
  cam.position.set(sim.x * .93 + (Math.random() - .5) * sh, Math.sin(pit) * camD + (Math.random() - .5) * sh, sim.z + Math.cos(pit) * camD);
  if (cov) cam.position.x += cov[4];
  look.set(cam.position.x, cam.position.y - Math.tan(cov ? cov[5] : title ? .1 : W < H ? .3 : .27) * 100, cam.position.z - 100); cam.lookAt(look); cam.updateMatrixWorld();
  scene.fog.near = camD * 1.7; scene.fog.far = camD * 2 + 560;
  world.update(dt, tor, time, cam, sim.x, sim.z, r);

  // The Moon hangs at a fixed place on screen, bigger and more worried as you grow.
  const c = sim.cat, wantK = title ? (W < H ? .13 : .15) : .075 + c * .014 + (c === 5 ? sim.progress * .05 : 0); moonK += (wantK - moonK) * Math.min(1, dt * 2); const M = world.moon;
  dir.set(title ? (W < H ? .5 : .6) : W < H ? .6 : .79, title ? (W < H ? .33 : .3) : W < H ? .57 : .67, .5).unproject(cam).sub(cam.position).normalize(); if (cov) { dir.set(cov[0], cov[1], .5).unproject(cam).sub(cam.position).normalize(); moonK = cov[2]; } mp.copy(cam.position).addScaledVector(dir, 1500); let ms2 = 1500 * moonK;
  if (cine >= 0 && state === 'cine') {
    cine += dt; const k = Math.min(1, Math.max(0, (cine - .5) / 3.2)), e = k * k * (3 - 2 * k); shake = Math.max(shake, .5 * k); const top = funnelH(r);
    const a = cine * 3, rr = (1 - e) * 0 + Math.sin(e * Math.PI) * r; look.set(sim.x + Math.cos(a) * rr, top * (1.25 - Math.max(0, (cine - 3.7) / 1.1) * .8), sim.z + Math.sin(a) * rr); mp.lerp(look, e); ms2 = ms2 * (1 - e) + r * 1.5 * e; if (cine > 3.7) ms2 *= Math.max(0, 1 - (cine - 3.7) / 1.1); M.rotation.z = e * cine * 1.4;
    if (cine > 3.1 && !cineShot) { cineShot = true; wantSnap = true; } if (cine > 4.8) { state = 'moonwin'; if (!calm) world.skyM.uniforms.flash.value = 2; SFX.cat(5); world.burst(sim.x, top * .6, sim.z, 90, 7, '#fff6d0', 2); $('moonS').textContent = t('moonS', { n: S.storms + 1, x: S.moons + 2 }); show('moonWin'); }
  } else { M.rotation.z = Math.sin(time * .6) * .05; cineShot = false; }
  M.visible = !(state === 'moonwin' || (dying && sim.moon)); M.position.copy(mp); M.scale.setScalar(ms2); const rz = M.rotation.z; M.lookAt(cam.position); M.rotateZ(rz); const fear = cov ? 1.25 : title ? 0 : state === 'cine' ? 1.6 : c / 5; world.mouth.scale.set(.6 + fear * .35, .35 + fear * 1.15, .4); const bl = time % 4 < .13 ? .1 : 1 + fear * .35; world.eyes.forEach(q => q.scale.set(1 + fear * .25, bl * 1.25, .4));

  setWind(power * (state === 'run' || title || state === 'cine' ? 1 : .4), r, Math.hypot(sim.vx, sim.vz)); renderer.render(scene, cam); if (wantSnap) { wantSnap = false; snap(); }
  if (state === 'run' && !document.hidden && ms > 0) { fps += raw; if (++slowN >= 80) { if (fps / 80 > .027 && quality < 3) { quality++; if (quality === 2) { world.sun.castShadow = false; } resize(); } slowN = fps = 0; } }
}
let wantSnap = false, cineShot = false;

// ---------- boot ----------
(async () => {
  await Ads.init({ pause() { paused = true; holdSound(true); }, resume() { paused = false; holdSound(false); prev = performance.now(); } });
  try { const s = JSON.parse(Ads.store.get(KEY) || '{}'); for (const k in S) if (k in s) S[k] = s[k]; S.daily = { day: 0, best: 0, streak: 0, ...S.daily }; if (!SKINS[S.skin]) S.skin = 'dust'; } catch {}
  setLang(S.lang || detect()); $('lang').value = lang(); setSound(S.sound); try { await Promise.race([Promise.all(['600 20px BC', '800 20px BC', 'italic 900 20px BC'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch {}
  makeIcons(); resize(); texts(); newRun(false, true); Ads.loaded(); requestAnimationFrame(frame); $('boot').className = 'off'; window.__game = { S, get sim() { return sim; }, get state() { return state; }, get q() { return quality; }, input, newRun, renderer, world };
})();
