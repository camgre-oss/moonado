// One interface, five back ends. The build sets window.MOONADO.platform:
//   'demo'       simulated ads, to see where the money comes from
//   'none'       no ads at all (CrazyGames Basic Launch forbids them)
//   'crazygames' CrazyGames SDK v3      'poki'  Poki SDK v2
//   'adsense'    Google H5 Games Ads (Ad Placement API) for your own domain
const CFG = window.MOONADO || {};
// Simulated ads never show on a public address by mistake: only on your computer, with ?ads=demo, or if the page says demo: 'yes'.
const HERE = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /[?&]ads=demo\b/.test(location.search) || CFG.demo === 'yes';
// The build turns these into true or false, and what the other places need drops out of the package.
const CG = window.MOONADO.platform === 'crazygames', POKI = window.MOONADO.platform === 'poki', GOOGLE = window.MOONADO.platform === 'adsense', DEMO = window.MOONADO.platform === 'demo' && HERE, NONE = !CG && !POKI && !GOOGLE && !DEMO;
// Ads between runs: never in the first 3, and 3 minutes apart where nobody else keeps count. The portals pace them themselves and ask games not to.
const MIN_GAP = 180e3, FREE_RUNS = 3, OWN = DEMO || GOOGLE;
const SITE = CFG.link === true ? location.origin + location.pathname.replace(/(es|pt)\/$/, '') : CFG.link || '';
let sdk = null, ready = false, blocker = false, busy = false, playing = false, lastAd = Date.now(), blockedUntil = 0, revived = 0, offer = null, hooks = { pause() {}, mute() {}, resume() {}, site() {}, late() {} };
const script = (src, attrs = {}) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; for (const k in attrs) s.setAttribute(k, attrs[k]); s.onload = ok; s.onerror = no; document.head.append(s); });
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

export const Ads = {
  platform: DEMO ? 'demo' : NONE ? 'none' : window.MOONADO.platform,
  async init(h) {
    hooks = { ...hooks, ...h };
    try {
      if (CG) {
        await limit(script('https://sdk.crazygames.com/crazygames-sdk-v3.js'), 8000); sdk = window.CrazyGames.SDK; await limit(sdk.init(), 8000); if (sdk.environment === 'disabled') throw new Error('not on CrazyGames'); sdk.game.loadingStart();
        try { const m = () => hooks.site(!!sdk.game.settings?.muteAudio); m(); sdk.game.addSettingsChangeListener?.(m); sdk.ad.hasAdblock?.().then(v => { blocker = !!v; }, () => {}); } catch {} // the portal's own mute button wins
      }
      if (POKI) { await limit(script('https://game-cdn.poki.com/scripts/v2/poki-sdk.js'), 8000); sdk = window.PokiSDK; await limit(sdk.init(), 8000).catch(() => {}); }
      if (GOOGLE && CFG.adsenseClient) { // a queue: nobody has to wait for the script
        window.adsbygoogle = window.adsbygoogle || []; sdk = window.adBreak = window.adConfig = o => window.adsbygoogle.push(o); window.adConfig({ preloadAdBreaks: 'on', sound: 'on', onReady() { ready = true; arm(); } });
        script('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CFG.adsenseClient, { crossorigin: 'anonymous', 'data-ad-frequency-hint': '180s' }).catch(() => {});
      }
    } catch (e) { console.warn('ads unavailable', e); sdk = null; }
  },
  loaded() { try { if (CG) sdk?.game.loadingStop(); if (POKI) sdk?.gameLoadingFinished(); } catch {} },
  gameplay(on) { if (on === playing) return; playing = on; if (on) arm(); try { const g = POKI ? sdk : CG ? sdk?.game : null; on ? g?.gameplayStart() : g?.gameplayStop(); } catch {} },
  happy() { try { if (CG) sdk?.game.happytime(); } catch {} },
  sound(on) { if (GOOGLE && sdk) window.adConfig({ sound: on ? 'on' : 'off' }); },
  get rewardedReady() { if (GOOGLE) { arm(); return !!offer; } return DEMO || (!!sdk && !blocker && Date.now() > blockedUntil); },
  // May we offer more ink at the end of this run? CrazyGames allows it once per session, on a near miss, and never together with an ad between runs.
  revive(run, progress) { if (!this.rewardedReady || (CG && (revived || progress < .5))) return false; revived = run; return true; },

  // Between runs. Resolves when the game may go on, ad or no ad.
  async interstitial(runs) { if (NONE || (!POKI && runs < FREE_RUNS) || (OWN && Date.now() - lastAd < MIN_GAP) || (CG && revived === runs)) return; await show('midgame'); },
  // Resolves true only if the player earned the reward.
  async rewarded() { const ok = await show('rewarded'); if (!ok) blockedUntil = Date.now() + 45e3; return ok; },

  // The language to start in: the page's own (/es/), or the one CrazyGames gives. Otherwise the browser decides.
  get lang() { try { return CFG.lang || (CG && sdk?.user?.systemInfo?.locale) || ''; } catch { return ''; } },
  // The address as people type it, for the picture. Portals get none: theirs changes from country to country.
  get home() { return SITE.replace(/^https?:\/\/|\/$/g, ''); },
  // Address to share. Portals have their own way of leading friends back to the game.
  async link({ t, ...q }, lang) {
    if (OWN || NONE) q = { ...q, ...(t && { t }) }; // portals moderate what players write to each other: no town names there
    try { if (CG && sdk) return await sdk.game.inviteLink(q); if (POKI && sdk) return await sdk.shareableURL(q); } catch {}
    const s = String(new URLSearchParams(q)); return SITE && SITE + (CFG.pages?.includes(lang) ? lang + '/' : '') + (s && '?' + s);
  },
  async param(k) { if (k === 't' && !OWN && !NONE) return null; try { if (CG && sdk) return await sdk.game.getInviteParam(k); if (POKI && sdk) return await sdk.getURLParam(k); } catch {} return new URLSearchParams(location.search).get(k); },

  // CrazyGames keeps the save in its SDK, in the player's account if there is one. A visit in which the SDK does not load goes on from the copy kept here, and what is won in it ('-late') goes back to the SDK the next time.
  store: {
    get(k) {
      const here = q => { try { return localStorage.getItem(q); } catch { return null; } }, runs = s => { try { return JSON.parse(s).runs || 0; } catch { return -1; } }; if (!CG) return here(k);
      const late = here(k + '-late'); let v = null; if (sdk) try { v = sdk.data.getItem(k); } catch {} else v = here(k + '-copy');
      return (late && runs(late) >= runs(v) ? late : v) ?? here(k); // (the save from the launch without SDK is still found)
    },
    set(k, v) {
      let ok = !CG; try { if (CG && sdk) { sdk.data.setItem(k, v); ok = true; } } catch {}
      try { localStorage.setItem(!CG ? k : k + (ok ? '-copy' : '-late'), v); if (CG && ok) localStorage.removeItem(k + '-late'); } catch {}
    },
  },
};
// Google tells us that a rewarded ad exists before we show the button: ask when a run starts.
function arm() {
  if (!GOOGLE || !ready || offer || busy) return; const o = { got: false, start() {}, done() {} };
  window.adBreak({ type: 'reward', name: 'reward', beforeReward(go) { o.go = go; offer = o; }, beforeAd: () => o.start(), afterAd() {}, adViewed() { o.got = true; }, adDismissed() {}, adBreakDone: () => o.done(o.got) });
}
// One request at a time. Gives up after 12 s if no ad has started (20 s if the player asked for it) and after 3 minutes whatever happens, so a lost answer never freezes the game.
function show(type) {
  if (busy || (!DEMO && !sdk) || (GOOGLE && !ready)) return Promise.resolve(false); busy = true; hooks.pause();
  return new Promise(ok => {
    let seen = false, settled = false, late = false, w = 0; const wait = ms => { clearTimeout(w); w = setTimeout(() => { late = type === 'rewarded'; end(false); }, ms); };
    function end(v) { clearTimeout(w); if (seen || !settled) hooks.resume(); busy = false; if (!settled) { settled = true; ok(!!v); } else if (v && late) { late = false; hooks.late(); } }
    const started = () => { if (seen) return; seen = true; lastAd = Date.now(); if (settled) hooks.pause(); hooks.mute(); wait(180e3); }, no = e => { console.warn(e); end(false); }; wait(type === 'rewarded' ? 20e3 : 12e3);
    try {
      if (DEMO) { started(); demo(type).then(end); }
      if (CG) sdk.ad.requestAd(type, { adStarted: started, adFinished: () => end(true), adError: () => end(false) })?.catch?.(no);
      if (POKI) { started.onStart = started; (type === 'rewarded' ? sdk.rewardedBreak(started) : sdk.commercialBreak(started)).then(v => end(type !== 'rewarded' || v), no); } // (their SDK takes a function, or an object with onStart)
      if (GOOGLE) { const o = offer; offer = null; if (type === 'rewarded') { if (!o) return end(false); o.start = started; o.done = end; o.go(); } else window.adBreak({ type: 'next', name: 'next-run', beforeAd: started, afterAd() {}, adBreakDone: () => end(true) }); }
    } catch (e) { no(e); }
  });
}
function demo(type) {
  return new Promise(ok => {
    const el = document.getElementById('ad'), n = document.getElementById('adN'); let t = 3; el.hidden = false; el.dataset.type = type; n.textContent = t;
    const i = setInterval(() => { n.textContent = --t; if (t <= 0) { clearInterval(i); el.hidden = true; ok(true); } }, 1000);
  });
}
