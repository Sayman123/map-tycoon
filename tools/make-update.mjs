// Packt das Spiel als Update. Aufruf: node tools/make-update.mjs "Neuerung 1" "Neuerung 2"
// Schreibt update/latest.json und update/game-<Version>.json.gz. Nach dem Push nach main bieten alle Apps das Update an.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = process.env.OUT || path.join(root, 'update');
const version = process.env.VERSION || JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, files = {};
const add = (rel) => { const f = path.join(root, rel); if (fs.statSync(f).isDirectory()) { for (const n of fs.readdirSync(f).sort()) add(rel + '/' + n); } else if (!/icon\.(svg|ico)$/.test(rel)) files[rel] = fs.readFileSync(f).toString('base64'); };
['app', 'public', 'server.js', 'package.json'].forEach(add);
const data = zlib.gzipSync(JSON.stringify(files), { level: 9 }), file = `game-${version}.json.gz`;
fs.mkdirSync(out, { recursive: true });
for (const n of fs.readdirSync(out)) if (n.startsWith('game-')) fs.rmSync(path.join(out, n));
fs.writeFileSync(path.join(out, file), data);
fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify({ version, file, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex'), notes: process.argv.slice(2) }, null, 2) + '\n');
console.log(file, data.length, 'Bytes');
