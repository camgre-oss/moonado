// Shared by the browser checks. Needs Playwright once: npm install --no-save playwright@1.63.0 && npx playwright install chromium
const fs = require('fs'), path = require('path'), http = require('http');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.svg': 'image/svg+xml' };
const ROOT = path.resolve(__dirname, '..');
exports.ROOT = ROOT;
exports.launch = () => require('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// Serves a folder of the project on a free port. URL=… uses an address that is already running instead.
exports.serve = dir => process.env.URL ? Promise.resolve({ url: process.env.URL, close() {} }) : new Promise(ok => {
  const root = path.join(ROOT, dir || '.'), s = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(d)); });
  s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => { s.closeAllConnections?.(); s.close(); } }));
});
exports.watch = (page, errs) => { page.on('pageerror', e => errs.push(e.message)); page.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|Automatic fallback to software/.test(m.text()) && errs.push(m.text())); };
exports.ready = page => page.waitForFunction(() => window.__game?.state === 'ready', null, { timeout: 40000 });
