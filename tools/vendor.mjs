// Rebuilds js/vendor/three.js: only the parts of three.js the game imports, in one file.  Usage: npm run vendor
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), names = new Set();
for (const f of fs.readdirSync(path.join(root, 'js'))) if (f.endsWith('.js')) { const s = fs.readFileSync(path.join(root, 'js', f), 'utf8'); if (s.includes("from './vendor/three.js'")) for (const m of s.matchAll(/\bT\.([A-Z]\w+)/g)) names.add(m[1]); }
const list = [...names].sort(); await build({ stdin: { contents: `export {${list.join(',')}} from 'three';`, resolveDir: root }, bundle: true, format: 'esm', minify: true, legalComments: 'none', banner: { js: '/* three.js (MIT), trimmed by tools/vendor.mjs. See LICENSE-three.txt */' }, outfile: path.join(root, 'js/vendor/three.js') });
fs.copyFileSync(path.join(root, 'node_modules/three/LICENSE'), path.join(root, 'js/vendor/LICENSE-three.txt')); console.log(list.length, 'exports,', (fs.statSync(path.join(root, 'js/vendor/three.js')).size / 1024).toFixed(0), 'KB');
