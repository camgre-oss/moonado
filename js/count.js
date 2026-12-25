// Counting for your own site, without cookies or names: visits, first runs, minutes played, returns.
// It sends nothing unless the build was given COUNT, the address of a GoatCounter account. Portals do their own counting.
const TO = window.MOONADO.count, sent = new Set();
export function count(what, page) {
  if (!TO || sent.has(what) || navigator.webdriver) return; sent.add(what);
  const q = new URLSearchParams({ p: what, ...(page ? { r: document.referrer, q: '?' + new URLSearchParams([...new URLSearchParams(location.search)].filter(([k]) => k.startsWith('utm_'))) } : { e: 'true' }), s: screen.width, rnd: Math.random().toString(36).slice(2, 7) });
  try { if (!navigator.sendBeacon(TO + '?' + q)) new Image().src = TO + '?' + q; } catch {}
}
