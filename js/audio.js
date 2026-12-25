// Everything you hear is synthesised: no audio files to download. The world is paper, you are a pen, and there is a banjo.
let ac, master, music, sfx, noise, on = true, held = false, site = false, pen = null;
const now = () => ac.currentTime, live = () => ac?.state === 'running', MUSIC = .17; // until the browser lets us play, nothing is queued
export function initAudio() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { ac = new AC(); } catch { return; }
  master = ac.createGain(); master.gain.value = 0; const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
  music = ac.createGain(); music.gain.value = MUSIC; music.connect(master); sfx = ac.createGain(); sfx.gain.value = .85; sfx.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // The pen: noise through two resonances of paper, opened and closed by the strokes (an LFO as fast as the scribble turns).
  const src = ac.createBufferSource(), hi = ac.createBiquadFilter(), lo = ac.createBiquadFilter(), stroke = ac.createGain(), vol = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
  src.buffer = noise; src.loop = true; hi.type = 'bandpass'; hi.Q.value = 1.5; hi.frequency.value = 2600; lo.type = 'bandpass'; lo.Q.value = 1.1; lo.frequency.value = 240; const loG = ac.createGain(); loG.gain.value = .5;
  src.connect(hi).connect(stroke); src.connect(lo).connect(loG).connect(stroke); stroke.gain.value = .55; lfo.frequency.value = 6; depth.gain.value = .45; lfo.connect(depth).connect(stroke.gain); vol.gain.value = 0; stroke.connect(vol).connect(master); src.start(); lfo.start(); pen = { hi, lo, loG, vol, lfo };
  apply(); next = now() + .1; setInterval(sched, 60);
}
const apply = () => { if (ac) master.gain.setTargetAtTime(on && !held && !site ? .8 : 0, now(), .05); };
export const setSound = v => { on = v; apply(); };
export const holdSound = v => { held = v; apply(); };
export const siteMute = v => { site = v; apply(); }; // the mute button of the portal
// Phones do not count a finger going down as permission to play, only lifting it.
for (const e of ['pointerup', 'touchend', 'click']) addEventListener(e, () => ac && initAudio(), true);
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume().catch(() => {}); });

// Called every frame. power 0..1 · r size of the storm · speed m/s · dry 0..1 the ink is running out
let sT = 0; export function scratch(power, r, speed, dry = 0) {
  if (!live()) return; const t = now(); if (t - sT < .05) return; sT = t; const big = Math.min(1, r / 24), v = Math.min(1, speed / 24);
  pen.vol.gain.setTargetAtTime(power * (.06 + v * .13 + big * .09) * (1 - dry * .6), t, .08); pen.hi.frequency.setTargetAtTime(3100 - big * 1700 + v * 900 + dry * 1500, t, .1); pen.lo.frequency.setTargetAtTime(260 - big * 170, t, .2); pen.loG.gain.setTargetAtTime(.35 + big * 1.9, t, .2); pen.lfo.frequency.setTargetAtTime(9 - big * 5 + v * 5, t, .1);
}
function tone(f0, f1, dur, type = 'sine', g = .3, delay = 0) {
  if (!live()) return; const t = now() + delay, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(v).connect(sfx); o.start(t); o.stop(t + dur + .02);
}
// Filtered noise from frequency f0 to f1: thuds (lowpass), paper and scissors (bandpass).
function hiss(f0, f1, dur, g, type = 'lowpass', q = .7, delay = 0, attack = .002) {
  if (!live()) return; const t = now() + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + attack); v.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(v).connect(sfx); s.start(t, Math.random()); s.stop(t + dur + .02);
}
// Paper tearing: many tiny cracks, closer and closer together.
function tear(dur, g, delay = 0) { for (let i = 0, t = 0; t < dur; i++) { hiss(1500 + Math.random() * 3500, 900 + Math.random() * 1200, .03 + Math.random() * .04, g * (.4 + Math.random() * .6), 'bandpass', 1.2, delay + t); t += .006 + Math.random() * .02 * (1 - t / dur); } }
const strum = (chord, g = .8, gap = .028, delay = 0) => { if (live()) chord.forEach((m, i) => pluck(m, now() + delay + i * gap, g, sfx)); };
const PENTA = [0, 2, 4, 7, 9]; let lastPop = 0, lastVoice = 0, lastThud = 0;
export const SFX = {
  // Things leave the page: a snap of paper, plus a banjo string that climbs the scale and comes down again while you keep eating. Big things land in your stomach.
  pop(combo, tier) {
    if (!live() || now() - lastPop < .04) return; lastPop = now(); const n = 7 - Math.abs(7 - (combo >> 1) % 14); hiss(2600 + Math.random() * 900, 700, .05, .2, 'bandpass', 1.1); pluck(67 + PENTA[n % 5] + 12 * Math.floor(n / 5), now(), .42, sfx);
    if (tier < 2 || now() - lastThud < .09) return; lastThud = now(); tone(190 - tier * 18, 42, .16 + tier * .05, 'triangle', .12 + tier * .09); hiss(500 + tier * 260, 50, .16 + tier * .09, .12 + tier * .1); if (tier >= 3) tear(.05 + tier * .03, .1);
  },
  voice(type) {
    if (!live() || now() - lastVoice < .22) return; lastVoice = now(); const p = .9 + Math.random() * .25;
    if (type === 'cow') { const t = now(), o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(120 * p, t); o.frequency.linearRampToValueAtTime(178 * p, t + .25); o.frequency.linearRampToValueAtTime(105 * p, t + .85); f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(280, t); f.frequency.linearRampToValueAtTime(760, t + .3); f.frequency.linearRampToValueAtTime(330, t + .85); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.5, t + .1); v.gain.linearRampToValueAtTime(0, t + .88); o.connect(f).connect(v).connect(sfx); o.start(t); o.stop(t + .9); }
    if (type === 'chicken') [0, .07, .15].forEach((d, i) => tone((700 + i * 180) * p, (480 + i * 260) * p, .06, 'square', .05, d));
    if (type === 'sheep') for (let i = 0; i < 5; i++) tone((390 - i * 12) * p, 350 * p, .07, 'sawtooth', .07, i * .06);
    if (type === 'pig') [0, .11].forEach(d => tone(190 * p, 320 * p, .09, 'sawtooth', .13, d));
    if (type === 'car' || type === 'bus') { tone(415, 405, .22, 'square', .05); tone(523, 510, .22, 'square', .05); }
    if (type === 'church') [523, 1046, 1318].forEach(f => tone(f, f * .995, 1.6, 'sine', .14));
    if (type === 'ufo') for (let i = 0; i < 6; i++) tone(500, 1400, .1, 'sine', .14, i * .09);
  },
  // One long pen stroke, then a chord as big as the catch.
  lasso(n) { if (!live()) return; hiss(900, 5200, .2, .5, 'bandpass', 1.6, 0, .09); for (let i = 0; i < 4; i++) hiss(3800, 1800, .07, .22, 'bandpass', 1.4, .2 + i * .075, .02); strum([55, 59, 62, 67, 71, 74, 79].slice(0, 2 + Math.min(5, n >> 1)).map(m => m + (n > 14 ? 5 : 0)), .9, .035, .16); if (n > 5) hiss(420, 45, .5, Math.min(.6, .2 + n * .02), 'lowpass', .7, .16); },
  cat(c) { tear(.34, .3); strum([43, 55, 59, 62, 67, 71].map(m => m + c), 1, .05, .1); hiss(900, 50, 1.1, .4); },
  drop() { tone(520, 1500, .07, 'sine', .3); tone(900, 420, .12, 'sine', .22, .07); },
  gust() { hiss(700, 4200, .5, .5, 'bandpass', .9, 0, .2); for (let i = 0; i < 9; i++) hiss(3400, 1600, .05, .25, 'bandpass', 1.4, i * .05, .015); },
  buy() { hiss(4200, 2400, .06, .3, 'bandpass', 1.6, 0, .02); hiss(420, 60, .13, .7, 'lowpass', .7, .1); strum([67, 74], .5, .05, .1); },
  no() { hiss(260, 70, .12, .5); hiss(260, 70, .12, .4, 'lowpass', .7, .11); },
  ready() { strum([79, 83], .5, .04); },
  tick() { hiss(5200, 2600, .025, .5, 'bandpass', 2.4); hiss(700, 200, .05, .35); }, // a typewriter key
  dry() { for (let i = 0; i < 5; i++) hiss(4200 + i * 300, 3000, .06, .2, 'bandpass', 2.4, i * .13, .02); },
  end() { strum([62, 59, 55, 50, 43], .7, .11); },
  page() { hiss(500, 2600, .5, .22, 'bandpass', .8, 0, .3); hiss(300, 50, .22, .7, 'lowpass', .7, .62); tear(.05, .12, .62); },
  snip() { for (const d of [0, .17, .34]) { hiss(5600, 3000, .05, .4, 'bandpass', 3, d, .02); hiss(2400, 5200, .035, .3, 'bandpass', 3, d + .07); } },
  // The band stops. A rumble grows for as long as she is falling, breaks off when she goes down, and only then the chord.
  moon() {
    if (!live()) return; const t = now(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), T = 4.25; music.gain.setTargetAtTime(0, t, .12); music.gain.setTargetAtTime(MUSIC, t + T + 1.6, .5);
    s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(70, t); f.frequency.exponentialRampToValueAtTime(1500, t + T); v.gain.setValueAtTime(.05, t); v.gain.exponentialRampToValueAtTime(.75, t + T); v.gain.linearRampToValueAtTime(0, t + T + .03); s.connect(f).connect(v).connect(sfx); s.start(t); s.stop(t + T + .1);
    for (let i = 0; i < 26; i++) hiss(2600 + i * 90, 1500, .05, .06 + i * .008, 'bandpass', 1.6, T * (i / 26) ** .7, .02); tone(130, 36, .5, 'sine', .8, T + .1); hiss(1200, 60, .35, .7, 'lowpass', .7, T + .1); strum([43, 55, 59, 62, 67, 71, 74, 79], 1, .05, T + .55);
  },
};

// Banjo by Karplus-Strong. Tempo rises with the storm.
const strings = new Map(); let next = 0, step = 0, heat = 0; export const setHeat = h => heat = h;
function pluck(m, t, g, out = music) {
  let b = strings.get(m); const sr = ac.sampleRate;
  if (!b) { const N = Math.round(sr / (440 * 2 ** ((m - 69) / 12))), len = sr * .9 | 0; b = ac.createBuffer(1, len, sr); const d = b.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; for (let i = N; i < len; i++) d[i] = .4965 * (d[i - N] + d[i - N + (i - N + 1 < len ? 1 : 0)]); strings.set(m, b); }
  const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = b; v.gain.value = g; s.connect(v).connect(out); s.start(t);
}
const CH = [[43, 55, 59, 62, 67], [43, 55, 59, 62, 67], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [40, 55, 59, 64, 67], [48, 55, 60, 64, 67], [50, 54, 57, 62, 66], [43, 55, 59, 62, 67],
  [40, 55, 59, 64, 67], [40, 55, 59, 64, 67], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [45, 57, 60, 64, 69], [48, 55, 60, 64, 67], [50, 54, 57, 62, 66], [50, 54, 57, 62, 66]];
const ROLL = [2, 3, 4, 1, 3, 4, 2, 4, 1, 3, 4, 2, 3, 4, 1, 4];
function sched() {
  if (!ac || ac.state !== 'running') return; if (next < now()) next = now() + .05;
  while (next < now() + .2) {
    const c = CH[(step >> 4) % CH.length], i = step % 16, sp = 60 / (104 + heat * 11) / 4;
    if (i % 2 === 0 || heat > 1) pluck(c[ROLL[i]] + (heat > 3 && i % 4 === 2 ? 12 : 0), next, i % 4 ? .42 : .7);
    if (i === 0 || i === 8) pluck(c[0] - (i === 8 ? 5 : 0), next, 1);
    if (heat > 0 && i % 4 === 2) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 5000; v.gain.setValueAtTime(.12, next); v.gain.exponentialRampToValueAtTime(.001, next + .06); s.connect(f).connect(v).connect(music); s.start(next, Math.random()); s.stop(next + .07); }
    if (heat > 1 && i % 8 === 0) { const o = ac.createOscillator(), v = ac.createGain(); o.frequency.setValueAtTime(120, next); o.frequency.exponentialRampToValueAtTime(42, next + .13); v.gain.setValueAtTime(.8, next); v.gain.exponentialRampToValueAtTime(.001, next + .17); o.connect(v).connect(music); o.start(next); o.stop(next + .18); }
    next += sp; step++;
  }
}
