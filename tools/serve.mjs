// Tiny static server for local play: npm start, then open http://localhost:8123  (on Windows, play.cmd does both)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.argv[2] || '.'), port = +process.env.PORT || 8123, here = `http://localhost:${port}`;
const open = () => process.env.OPEN && spawn('cmd', ['/c', 'start', '', here], { stdio: 'ignore' }).on('error', () => {});
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
http.createServer((req, res) => {
  let file; try { file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (err, data) => err ? res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found') : res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data));
}).on('error', e => { if (e.code !== 'EADDRINUSE') throw e; console.log(`${here} is already in use. If Moonado is open in another window, that is the one: just go there.`); open(); }).listen(port, 'localhost', () => { console.log(`Moonado: ${here}`); open(); });
