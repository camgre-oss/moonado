// Builds one folder + zip per destination into dist/.  Usage: npm install && npm run build
//   crazygames-basic  no ads (their Basic Launch forbids them)
//   crazygames        ads through CrazyGames SDK v3 (Full Launch)
//   poki              ads through Poki SDK v2
//   web               GitHub Pages or your own domain. No ads unless ADSENSE is set.
// Environment: LINK=https://your-site/  (public address, used when sharing)   ADSENSE=ca-pub-xxxx   COUNT=https://NAME.goatcounter.com/count (visits and minutes, without cookies)   CONTACT=address or link for the privacy page
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { privacy } from './privacy.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, process.argv[2] === 'test' ? 'dist-test' : 'dist'), at = (...p) => path.join(root, ...p), env = k => (process.env[k] || '').trim();
const ads = env('ADSENSE'), tally = env('COUNT'), link = env('LINK') && env('LINK').replace(/\/*$/, '/');
if (tally && !/^https:\/\/[\w.-]+\/count$/.test(tally)) throw new Error('COUNT must look like https://NAME.goatcounter.com/count'); if (ads && !/^ca-pub-\d+$/.test(ads)) throw new Error('ADSENSE must look like ca-pub-1234567890'); if (link && !/^https?:\/\/[^\s"'<>]+$/.test(link)) throw new Error('LINK must be a full http(s) address');
const TARGETS = { 'crazygames-basic': { platform: 'none' }, crazygames: { platform: 'crazygames' }, poki: { platform: 'poki' }, web: { platform: ads ? 'adsense' : 'none', ...(ads && { adsenseClient: ads }), link: link || true, ...(tally && { count: tally }), pages: ['es', 'pt'], privacy: 'privacy.html' } };
const PAPER = '#f5b3bb', PAGES = { // title and text of the page, and of the preview when somebody shares it
  en: ['Moonado: lasso the Moon', 'You are a scribble on the local paper. Lasso the hens, then the houses, then the Moon. Free, no download.'],
  es: ['Moonado: échale el lazo a la Luna', 'Eres un garabato en el periódico del pueblo. Échales el lazo a las gallinas, luego a las casas y al final a la Luna. Gratis y sin descargar nada.'],
  pt: ['Moonado: lace a Lua', 'Você é um rabisco no jornal da cidade. Lace as galinhas, depois as casas e, no fim, a Lua. Grátis, sem baixar nada.'],
}, TEXT = PAGES.en[1];

const bundle = async (file, o) => (await build({ entryPoints: [at(file)], bundle: true, minify: true, legalComments: 'none', write: false, external: ['*.woff2'], ...o })).outputFiles[0].text;
// Each package only carries the ad code of its own destination.
const NAMES = { CG: 'crazygames', POKI: 'poki', GOOGLE: 'adsense', DEMO: 'demo' }, own = platform => ({ name: 'own-ads', setup(b) { b.onLoad({ filter: /[\\/]js[\\/]ads\.js$/ }, a => ({ contents: fs.readFileSync(a.path, 'utf8').replace(/\b(CG|POKI|GOOGLE|DEMO)\b(?! =)/g, k => NAMES[k] === platform) })); } });
const code = async platform => (await bundle('js/main.js', { format: 'iife', target: ['es2020', 'safari15'], define: { 'window.MOONADO.platform': JSON.stringify(platform) }, plugins: [own(platform)] })).replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--'), css = (await bundle('css/style.css', { target: ['safari15', 'chrome90'] })).replaceAll('../fonts/', 'fonts/');
// The markers must exist, or a target would silently ship the demo.
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('index.html: expected exactly one ' + a); return s.replace(a, () => b); };
const LIC = { 'three.js (MIT)': 'js/vendor/LICENSE-three.txt', 'Holtwood One SC (SIL Open Font License)': 'fonts/LICENSE-holtwood-one-sc.txt', 'League Gothic (SIL Open Font License)': 'fonts/LICENSE-league-gothic.txt', 'Old Standard TT (SIL Open Font License)': 'fonts/LICENSE-old-standard-tt.txt', 'Covered By Your Grace (SIL Open Font License)': 'fonts/LICENSE-covered-by-your-grace.txt' };

fs.rmSync(dist, { recursive: true, force: true });
for (const [name, cfg] of Object.entries(TARGETS)) {
  if (process.argv[2] === 'test' && name !== 'web') continue; // (check-ads.cjs wants the web version with Google ads, apart)
  const d = path.join(dist, name), web = name === 'web'; fs.mkdirSync(path.join(d, 'fonts'), { recursive: true });
  for (const f of fs.readdirSync(at('fonts'))) if (f.endsWith('.woff2')) fs.copyFileSync(at('fonts', f), path.join(d, 'fonts', f));
  let head = ['masthead', 'pen'].map(f => `<link rel="preload" href="fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('');
  if (web) {
    for (const f of ['icon-32.png', 'icon-180.png', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(at('icons', f), path.join(d, f)); fs.copyFileSync(at('media/cover.jpg'), path.join(d, 'cover.jpg'));
    fs.writeFileSync(path.join(d, 'manifest.webmanifest'), JSON.stringify({ name: 'Moonado', short_name: 'Moonado', description: TEXT, start_url: './', scope: './', display: 'fullscreen', background_color: PAPER, theme_color: PAPER, categories: ['games'], icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })) }));
    // No og:url: it would strip a friend's challenge from links shared on Facebook.
    head += `\n<link rel="icon" href="icon-32.png" sizes="32x32"><link rel="icon" href="icon-192.png" sizes="192x192"><link rel="apple-touch-icon" href="icon-180.png"><link rel="manifest" href="manifest.webmanifest">\n<meta property="og:type" content="website"><meta property="og:title" content="${PAGES.en[0]}"><meta property="og:description" content="${TEXT}"><meta property="og:image" content="${link}cover.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`;
    if (ads) fs.writeFileSync(path.join(d, 'ads.txt'), `google.com, ${ads.slice(3)}, DIRECT, f08c47fec0942fa0\n`);
    fs.writeFileSync(path.join(d, 'privacy.html'), privacy({ ads, tally, paper: PAPER, contact: env('CONTACT') })); fs.writeFileSync(path.join(d, '.nojekyll'), '');
  }
  let html = fs.readFileSync(at('index.html'), 'utf8').replaceAll('\r\n', '\n').replace(/<meta name="claude:search"[^>]*>\n/, '');
  html = swap(html, '<!--HEAD-->', head); html = swap(html, "window.MOONADO = window.MOONADO || { platform: 'demo' };", `window.MOONADO=${JSON.stringify(cfg)};`);
  // Everything in one page: after an update nobody is left with a page that asks for yesterday's files.
  html = swap(html, '<link rel="stylesheet" href="css/style.css">', `<style>${css}</style>`); html = swap(html, '<script type="module" src="js/main.js"></script>', `<script>${await code(cfg.platform)}</script>`);
  if (web) {
    html = swap(html, '<title>Moonado</title>', `<title>${PAGES.en[0]}</title>` + (link && ['', 'es/', 'pt/'].map(l => `<link rel="alternate" hreflang="${l.slice(0, 2) || 'x-default'}" href="${link + l}">`).join('')));
    // The same game under /es/ and /pt/, so that links shared there show their own title and text.
    for (const l of cfg.pages) {
      let h = html; for (const i of [0, 1]) h = h.replaceAll(PAGES.en[i], PAGES[l][i]); h = swap(h, '<html lang="en">', `<html lang="${l}">`); h = swap(h, `window.MOONADO=${JSON.stringify(cfg)};`, `window.MOONADO=${JSON.stringify({ ...cfg, lang: l, privacy: '../privacy.html' })};`);
      h = h.replaceAll('href="icon-', 'href="../icon-').replaceAll('fonts/', '../fonts/').replace('href="manifest', 'href="../manifest'); if (!link) h = h.replace('content="cover.jpg"', 'content="../cover.jpg"'); fs.mkdirSync(path.join(d, l)); fs.writeFileSync(path.join(d, l, 'index.html'), h);
    }
  }
  fs.writeFileSync(path.join(d, 'index.html'), html); fs.writeFileSync(path.join(d, 'LICENSES.txt'), Object.entries(LIC).map(([n, f]) => `${n}\n${fs.readFileSync(at(f), 'utf8').trim()}\n`).join('\n\n'));
  fs.writeFileSync(d + '.zip', zip(d)); console.log(name.padEnd(18), (fs.statSync(d + '.zip').size / 1024).toFixed(0) + ' KB zip');
}

// Minimal zip writer, so building needs nothing but Node.
function zip(dir) {
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile() && !e.name.startsWith('.')).map(e => path.join(e.parentPath ?? e.path, e.name)).sort(), body = [], central = []; let off = 0;
  for (const f of files) {
    const name = Buffer.from(path.relative(dir, f).split(path.sep).join('/')), raw = fs.readFileSync(f), z = zlib.deflateRawSync(raw, { level: 9 }), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5c21, 8); h.writeUInt32LE(crc(raw), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(name.length, 22);
    body.push(Buffer.from('PK\x03\x04', 'latin1'), h, name, z); const tail = Buffer.alloc(14); tail.writeUInt32LE((0o644 << 16) >>> 0, 6); tail.writeUInt32LE(off, 10);
    central.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, tail, name])); off += 30 + name.length + z.length;
  }
  const c = Buffer.concat(central), e = Buffer.alloc(22); e.write('PK\x05\x06', 'latin1'); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat([...body, c, e]);
}
function crc(b) { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; }
