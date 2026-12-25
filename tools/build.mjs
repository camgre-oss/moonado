// Builds one folder + zip per destination into dist/.  Usage: npm install && npm run build
//   crazygames-basic  no ads (their Basic Launch forbids them)
//   crazygames        ads through CrazyGames SDK v3 (Full Launch)
//   poki              ads through Poki SDK v2
//   web               GitHub Pages or your own domain. No ads unless ADSENSE is set.
// Environment: LINK=https://your-site/  (public address, used when sharing)   ADSENSE=ca-pub-xxxx
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), at = (...p) => path.join(root, ...p);
const ads = (process.env.ADSENSE || '').trim(), link = (process.env.LINK || '').trim().replace(/\/*$/, m => process.env.LINK?.trim() ? '/' : m);
if (ads && !/^ca-pub-\d+$/.test(ads)) throw new Error('ADSENSE must look like ca-pub-1234567890'); if (link && !/^https?:\/\/[^\s"'<>]+$/.test(link)) throw new Error('LINK must be a full http(s) address');
const TARGETS = { 'crazygames-basic': { platform: 'none' }, crazygames: { platform: 'crazygames' }, poki: { platform: 'poki' }, web: { platform: ads ? 'adsense' : 'none', ...(ads && { adsenseClient: ads }), link: link || true } };
const TEXT = 'Start with a chicken. Finish with the Moon. Free tornado game, no download.';

const js = (await build({ entryPoints: [at('js/main.js')], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], legalComments: 'none', write: false })).outputFiles[0].text;
const css = (await build({ entryPoints: [at('css/style.css')], minify: true, target: ['safari15', 'chrome90'], write: false })).outputFiles[0].text.replaceAll('../fonts/', 'fonts/');
const tag = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 8), JS = `game.${tag(js)}.js`, CSS = `style.${tag(css)}.css`;
// The markers must exist, or a target would silently ship the demo.
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('index.html: expected exactly one ' + a); return s.replace(a, () => b); };

fs.rmSync(dist, { recursive: true, force: true });
for (const [name, cfg] of Object.entries(TARGETS)) {
  const d = path.join(dist, name), web = name === 'web'; fs.mkdirSync(path.join(d, 'fonts'), { recursive: true });
  for (const f of fs.readdirSync(at('fonts'))) if (f.endsWith('.woff2')) fs.copyFileSync(at('fonts', f), path.join(d, 'fonts', f));
  let head = `<link rel="preload" href="${JS}" as="script">`;
  if (web) {
    for (const f of ['icon-32.png', 'icon-180.png', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(at('icons', f), path.join(d, f)); fs.copyFileSync(at('media/cover.jpg'), path.join(d, 'cover.jpg'));
    fs.writeFileSync(path.join(d, 'manifest.webmanifest'), JSON.stringify({ name: 'Moonado', short_name: 'Moonado', description: TEXT, start_url: './', scope: './', display: 'fullscreen', background_color: '#2f8f96', theme_color: '#2f8f96', categories: ['games'], icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })) }));
    head += `\n<link rel="icon" href="icon-32.png" sizes="32x32"><link rel="icon" href="icon-192.png" sizes="192x192"><link rel="apple-touch-icon" href="icon-180.png"><link rel="manifest" href="manifest.webmanifest">\n<meta property="og:type" content="website"><meta property="og:title" content="MOONADO"><meta property="og:description" content="${TEXT}"><meta property="og:image" content="${link}cover.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="675"><meta name="twitter:card" content="summary_large_image">`;
    if (link) head += `<meta property="og:url" content="${link}"><link rel="canonical" href="${link}">`;
    if (ads) fs.writeFileSync(path.join(d, 'ads.txt'), `google.com, ${ads.slice(3)}, DIRECT, f08c47fec0942fa0\n`);
    fs.writeFileSync(path.join(d, '.nojekyll'), '');
  }
  let html = fs.readFileSync(at('index.html'), 'utf8').replaceAll('\r\n', '\n').replace(/<meta name="claude:search"[^>]*>\n/, '');
  html = swap(html, '<!--HEAD-->', head); html = swap(html, "window.MOONADO = window.MOONADO || { platform: 'demo' };", `window.MOONADO=${JSON.stringify(cfg)};`);
  html = swap(html, 'css/style.css', CSS); html = swap(html, '<script type="module" src="js/main.js"></script>', `<script src="${JS}"></script>`);
  fs.writeFileSync(path.join(d, 'index.html'), html); fs.writeFileSync(path.join(d, JS), js); fs.writeFileSync(path.join(d, CSS), css);
  fs.writeFileSync(path.join(d, 'LICENSES.txt'), `three.js (MIT)\n${fs.readFileSync(at('js/vendor/LICENSE-three.txt'), 'utf8')}\n\nBarlow Condensed (SIL Open Font License)\n${fs.readFileSync(at('fonts/LICENSE-Barlow.txt'), 'utf8')}`);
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
