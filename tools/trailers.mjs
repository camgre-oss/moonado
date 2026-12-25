// Makes the videos in media/.  node tools/trailers.mjs es en pt wide tall     (vertical trailers in three languages, and the two for game portals)
// node tools/trailers.mjs es Getafe           the same about your town, in colours and words of its own.   es Getafe 120     another look for it, from 0 to 399
// LINK=moonado.com in the environment changes the address on the last frame; TOWN and LOOK can go there too.
// Every scene is drawn frame by frame in its own browser: a slow computer takes longer, but the video is just as smooth.
// Needs ffmpeg, and Playwright once: npm install --no-save playwright@1.63.0 && npx playwright install chromium
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), { LINK = 'camgre-oss.github.io/moonado', WORKERS } = process.env;
const V = { es: [540, 960, 'es'], en: [540, 960, 'en'], pt: [540, 960, 'pt'], wide: [960, 540, '', 'preview-landscape-1920x1080'], tall: [540, 810, '', 'preview-portrait-1080x1620'] };
const args = process.argv.slice(2), want = args.filter(k => V[k]), rest = args.filter(k => !V[k]), LOOK = rest.filter(k => /^\d+$/.test(k))[0] || process.env.LOOK || '', TOWN = rest.filter(k => !/^\d+$/.test(k)).join(' ') || process.env.TOWN || ''; if (!want.length) { console.log('Which ones? ' + Object.keys(V).join(' ')); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'moonado-')), run = (cmd, args, env) => new Promise((ok, no) => { const c = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env } }); let log = ''; c.stdout.on('data', d => log += d); c.stderr.on('data', d => log += d); c.on('error', no); c.on('close', n => n ? no(new Error(`${cmd} ${args.join(' ')}\n${log.slice(-1500)}`)) : ok(log)); });
await run('ffmpeg', ['-version']).catch(() => { console.log('ffmpeg is missing: https://ffmpeg.org/download.html (on Windows, winget install Gyan.FFmpeg and open a new window)'); fs.rmSync(tmp, { recursive: true }); process.exit(1); });
const jobs = [], left = {}, slug = TOWN.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const k of want) {
  const [w, h, cap] = V[k], d = path.join(tmp, k), env = { CAP: cap, TOWN: cap && TOWN, LOOK, LINK, HUD: cap ? '0' : '1' }, cut = (...a) => run('node', ['tools/capture.cjs', ...a.map(String)], env);
  const mine = [4, 3, 2, 1, 0].map(i => () => cut('clip', path.join(d, String(i)), w, h, i, 2)); if (cap) mine.push(() => cut('end', path.join(d, '5'), w, h, 0, 2)); mine.push(() => cut('sound', path.join(d, 'sound.wav'), 320, 180)); fs.mkdirSync(d, { recursive: true });
  left[k] = mine.length; for (const f of mine) jobs.push(async () => { await f(); if (!--left[k]) await join(k); });
}
async function join(k) {
  const [,, cap, name] = V[k], d = path.join(tmp, k), n = cap ? 6 : 5, out = path.join(root, 'media', (name || `trailer-${k}${slug && '-' + slug}${slug && LOOK && '-' + LOOK}`) + '.mp4'), secs = [...Array(n).keys()].reduce((a, i) => a + fs.readdirSync(path.join(d, String(i))).length, 0) / 30;
  await run('ffmpeg', ['-v', 'error', '-y', ...[...Array(n).keys()].flatMap(i => ['-framerate', '30', '-i', path.join(d, String(i), '%04d.jpg')]), '-i', path.join(d, 'sound.wav'), '-filter_complex', [...Array(n).keys()].map(i => `[${i}:v]`).join('') + `concat=n=${n}:v=1,scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv,format=yuv420p[v];[${n}:a]aresample=192000,acompressor=threshold=-12dB:ratio=3:attack=3:release=90:makeup=1.3,alimiter=limit=0.7:level=false:attack=2,aresample=48000,afade=t=out:st=${(secs - .5).toFixed(2)}:d=0.5[a]`,
    '-map', '[v]', '-map', '[a]', '-t', String(secs), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '15M', '-bufsize', '30M', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out]);
  fs.rmSync(d, { recursive: true }); console.log(path.relative(root, out), secs.toFixed(1) + ' s', (fs.statSync(out).size / 1e6).toFixed(1) + ' MB');
}
await Promise.all(Array.from({ length: +WORKERS || Math.max(1, Math.min(4, os.cpus().length - 1)) }, async () => { while (jobs.length) await jobs.shift()(); })); fs.rmSync(tmp, { recursive: true });
