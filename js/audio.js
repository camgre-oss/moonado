// Everything you hear is synthesised: no audio files to download.
let ac, master, music, sfx, wind, windF, windG, noise, on = true, held = false;
const now = () => ac.currentTime;
export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { ac = new AC(); } catch { return; }
  master = ac.createGain(); const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
  music = ac.createGain(); music.gain.value = .3; music.connect(master); sfx = ac.createGain(); sfx.gain.value = .7; sfx.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  wind = ac.createBufferSource(); wind.buffer = noise; wind.loop = true; windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = .8; windF.frequency.value = 300; windG = ac.createGain(); windG.gain.value = 0; wind.connect(windF).connect(windG).connect(master); wind.start();
  apply(); next = now() + .1; setInterval(sched, 60);
}
const apply = () => { if (ac) master.gain.setTargetAtTime(on && !held ? .8 : 0, now(), .05); };
export const setSound = v => { on = v; apply(); };
export const holdSound = v => { held = v; apply(); };
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume().catch(() => {}); });

export function setWind(power, r, speed) {
  if (!ac) return; const t = now();
  windG.gain.setTargetAtTime(power * (.05 + Math.min(.16, r * .006)), t, .2); windF.frequency.setTargetAtTime(Math.max(120, 420 - r * 9 + speed * 5), t, .2);
}
function tone(f0, f1, dur, type = 'sine', g = .3, delay = 0) {
  if (!ac) return; const t = now() + delay, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(v).connect(sfx); o.start(t); o.stop(t + dur + .02);
}
function boom(freq, dur, g) {
  if (!ac) return; const t = now(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(50, t + dur);
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(v).connect(sfx); s.start(t, Math.random()); s.stop(t + dur);
}
const PENTA = [0, 2, 4, 7, 9]; let lastPop = 0, lastVoice = 0;
export const SFX = {
  pop(combo, tier) {
    if (!ac || now() - lastPop < .035) return; lastPop = now();
    const n = Math.min(24, combo >> 1), f = 330 * 2 ** ((PENTA[n % 5] + 12 * Math.floor(n / 5) * .6) / 12); tone(f, f * 1.5, .11, 'triangle', .2);
    if (tier >= 2) boom(500 + tier * 160, .16 + tier * .09, .1 + tier * .06);
  },
  voice(type) {
    if (!ac || now() - lastVoice < .22) return; lastVoice = now(); const p = .9 + Math.random() * .25;
    if (type === 'cow') { const t = now(), o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(120 * p, t); o.frequency.linearRampToValueAtTime(178 * p, t + .25); o.frequency.linearRampToValueAtTime(105 * p, t + .85); f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(280, t); f.frequency.linearRampToValueAtTime(760, t + .3); f.frequency.linearRampToValueAtTime(330, t + .85); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.5, t + .1); v.gain.linearRampToValueAtTime(0, t + .88); o.connect(f).connect(v).connect(sfx); o.start(t); o.stop(t + .9); }
    if (type === 'chicken') [0, .07, .15].forEach((d, i) => tone((700 + i * 180) * p, (480 + i * 260) * p, .06, 'square', .06, d));
    if (type === 'sheep') for (let i = 0; i < 5; i++) tone((390 - i * 12) * p, 350 * p, .07, 'sawtooth', .07, i * .06);
    if (type === 'pig') [0, .11].forEach(d => tone(190 * p, 320 * p, .09, 'sawtooth', .13, d));
    if (type === 'car' || type === 'bus') { tone(415, 405, .22, 'square', .05); tone(523, 510, .22, 'square', .05); }
    if (type === 'church') [523, 1046, 1318].forEach(f => tone(f, f * .995, 1.6, 'sine', .14));
    if (type === 'ufo') for (let i = 0; i < 6; i++) tone(500, 1400, .1, 'sine', .14, i * .09);
  },
  cat(c) { [0, 4, 7, 12, 16].forEach((n, i) => tone(262 * 2 ** ((n + c) / 12), 262 * 2 ** ((n + c) / 12), .3, 'triangle', .2, i * .07)); boom(900, 1.2, .45); },
  orb() { [880, 1175, 1568].forEach((f, i) => tone(f, f, .16, 'sine', .2, i * .05)); },
  gust() { boom(2400, .7, .4); tone(140, 420, .5, 'sawtooth', .07); },
  buy() { tone(660, 990, .1, 'square', .08); tone(990, 1320, .16, 'square', .08, .08); },
  no() { tone(180, 120, .14, 'square', .09); }, tick() { tone(1200, 1100, .05, 'square', .08); },
  end() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * .97, .35, 'triangle', .22, i * .15)); },
  moon() { boom(300, 4, .7); for (let i = 0; i < 16; i++) tone(262 * 2 ** (PENTA[i % 5] / 12 + (i / 5 | 0)), 262 * 2 ** (PENTA[i % 5] / 12 + (i / 5 | 0)), .8, 'triangle', .14, .6 + i * .13); },
  coin() { tone(1320, 1760, .07, 'square', .05); },
};

// Banjo by Karplus-Strong. Tempo rises with the storm.
const strings = new Map(); let next = 0, step = 0, heat = 0; export const setHeat = h => heat = h;
function pluck(m, t, g) {
  let b = strings.get(m); const sr = ac.sampleRate;
  if (!b) { const N = Math.round(sr / (440 * 2 ** ((m - 69) / 12))), len = sr * .9 | 0; b = ac.createBuffer(1, len, sr); const d = b.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; for (let i = N; i < len; i++) d[i] = .4965 * (d[i - N] + d[i - N + (i - N + 1 < len ? 1 : 0)]); strings.set(m, b); }
  const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = b; v.gain.value = g; s.connect(v).connect(music); s.start(t);
}
const CH = [[43, 55, 59, 62, 67], [43, 55, 59, 62, 67], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [40, 55, 59, 64, 67], [48, 55, 60, 64, 67], [50, 54, 57, 62, 66], [43, 55, 59, 62, 67]];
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
