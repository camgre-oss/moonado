// One interface, four back ends. The build sets window.MOONADO.platform:
//   'demo'       simulated ads, to see where the money comes from
//   'none'       no ads at all (CrazyGames Basic Launch forbids them)
//   'crazygames' CrazyGames SDK v3      'poki'  Poki SDK v2
//   'adsense'    Google H5 Games Ads (Ad Placement API) for your own domain
const CFG = window.MOONADO || {}; const P = CFG.platform || 'demo';
const MIN_GAP = 180e3, FREE_RUNS = 3; // interstitials: never in the first 3 runs, never within 3 min
let sdk = null, lastAd = Date.now(), blockedUntil = 0, hooks = { pause() {}, resume() {} }, playing = false;
const script = (src, attrs = {}) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; for (const k in attrs) s.setAttribute(k, attrs[k]); s.onload = ok; s.onerror = no; document.head.append(s); });
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

export const Ads = {
  platform: P,
  async init(h) {
    hooks = h;
    try {
      if (P === 'crazygames') { await limit(script('https://sdk.crazygames.com/crazygames-sdk-v3.js'), 6000); sdk = window.CrazyGames.SDK; await limit(sdk.init(), 6000); sdk.game.loadingStart(); }
      if (P === 'poki') { await limit(script('https://game-cdn.poki.com/scripts/v2/poki-sdk.js'), 6000); sdk = window.PokiSDK; await limit(sdk.init(), 6000).catch(() => {}); }
      if (P === 'adsense' && CFG.adsenseClient) { window.adsbygoogle = window.adsbygoogle || []; sdk = window.adBreak = window.adConfig = o => window.adsbygoogle.push(o); await limit(script('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CFG.adsenseClient, { crossorigin: 'anonymous', 'data-ad-frequency-hint': '180s' }), 6000); window.adConfig({ preloadAdBreaks: 'on', sound: 'on' }); }
    } catch (e) { console.warn('ads unavailable', e); sdk = null; }
  },
  loaded() { try { if (P === 'crazygames') sdk?.game.loadingStop(); if (P === 'poki') sdk?.gameLoadingFinished(); } catch {} },
  gameplay(on) { if (on === playing) return; playing = on; try { const g = P === 'poki' ? sdk : P === 'crazygames' ? sdk?.game : null; on ? g?.gameplayStart() : g?.gameplayStop(); } catch {} },
  happy() { try { if (P === 'crazygames') sdk?.game.happytime(); } catch {} },
  get rewardedReady() { return P === 'demo' || (P !== 'none' && !!sdk && Date.now() > blockedUntil); },

  // Between runs. Resolves when the game may go on, ad or no ad.
  async interstitial(runs) {
    if (P === 'none' || runs < FREE_RUNS || Date.now() - lastAd < MIN_GAP) return;
    await show('midgame'); lastAd = Date.now();
  },
  // Resolves true only if the player earned the reward.
  async rewarded(name) { const ok = await show('rewarded', name); if (ok) lastAd = Date.now(); else blockedUntil = Date.now() + 45e3; return ok; },

  store: {
    get(k) { try { if (P === 'crazygames' && sdk) return sdk.data.getItem(k); } catch {} try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { if (P === 'crazygames' && sdk) return sdk.data.setItem(k, v); } catch {} try { localStorage.setItem(k, v); } catch {} },
  },
};
async function show(type, name = 'break') {
  if (P === 'demo') { hooks.pause(); try { return await demo(type); } finally { hooks.resume(); } }
  if (!sdk) return false; hooks.pause();
  try {
    if (P === 'crazygames') return await new Promise(ok => sdk.ad.requestAd(type, { adStarted() {}, adFinished: () => ok(true), adError: () => ok(false) }));
    if (P === 'poki') { if (type === 'rewarded') return !!(await sdk.rewardedBreak()); await sdk.commercialBreak(); return true; }
    if (P === 'adsense') return await new Promise(ok => {
      let got = false;
      if (type === 'rewarded') window.adBreak({ type: 'reward', name, beforeReward: showAd => showAd(), adViewed() { got = true; }, adDismissed() {}, adBreakDone: () => ok(got) });
      else window.adBreak({ type: 'next', name, adBreakDone: () => ok(true) });
      setTimeout(() => ok(got), type === 'rewarded' ? 90e3 : 45e3);
    });
  } catch (e) { console.warn(e); return false; } finally { hooks.resume(); }
}
function demo(type) {
  return new Promise(ok => {
    const el = document.getElementById('ad'), n = document.getElementById('adN'); let t = 3; el.hidden = false; el.dataset.type = type; n.textContent = t;
    const i = setInterval(() => { n.textContent = --t; if (t <= 0) { clearInterval(i); el.hidden = true; ok(true); } }, 1000);
  });
}
