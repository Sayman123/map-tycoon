'use strict';
/* Findet, prüft und entpackt Spielversionen, die per Update dazugekommen sind. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');

const VALID = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const readState = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')); } catch (e) { return {}; } };
const writeState = (dir, s) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(s)); };

/** Neueste brauchbare Version. Eine, die beim letzten Start nicht hochkam, wird übersprungen. */
function choose(dir, builtin) {
  const s = readState(dir); s.bad = s.bad || [];
  if (s.trying) { s.bad.push(s.trying); delete s.trying; writeState(dir, s); }
  let best = null;
  try { for (const v of fs.readdirSync(dir)) if (VALID.test(v) && !s.bad.includes(v) && newer(v, best || builtin) && fs.existsSync(path.join(dir, v, 'fertig'))) best = v; } catch (e) { /* noch keine Updates */ }
  if (best && s.good !== best) { s.trying = best; writeState(dir, s); }
  return best;
}
function confirm(dir, v) { const s = readState(dir); if (s.trying || s.good !== v) { if (s.trying && s.trying !== v) s.bad = (s.bad || []).concat(s.trying); delete s.trying; delete s.tries; s.good = v; writeState(dir, s); } }

/** Ein abgebrochener Start zählt nicht gleich als Defekt: Erst nach drei Fehlstarts wird eine Version übersprungen. */
function forgive(dir, v) { const s = readState(dir); if (s.trying !== v) return; const n = s.tries && s.tries.v === v ? s.tries.n + 1 : 1; s.tries = { v, n }; if (n < 3) delete s.trying; writeState(dir, s); }

/** Entpackt ein Paket ({Pfad: base64}) in einen neuen Ordner. */
function unpack(dir, info, data) {
  if (!VALID.test(info.version)) throw new Error('Ungültige Version');
  if (crypto.createHash('sha256').update(data).digest('hex') !== info.sha256) throw new Error('Prüfsumme stimmt nicht');
  const files = JSON.parse(zlib.gunzipSync(data, { maxOutputLength: 200e6 }).toString('utf8')), root = path.join(dir, info.version);
  fs.rmSync(root, { recursive: true, force: true });
  for (const [name, text] of Object.entries(files)) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.\-/]*$/.test(name) || name.split('/').includes('..')) throw new Error('Ungültiger Dateiname');
    const full = path.join(root, name); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, Buffer.from(text, 'base64'));
  }
  fs.writeFileSync(path.join(root, 'fertig'), '');
  const s = readState(dir); s.bad = (s.bad || []).filter((v) => v !== info.version); writeState(dir, s);
  for (const v of fs.readdirSync(dir)) if (VALID.test(v) && v !== info.version && v !== s.good) fs.rmSync(path.join(dir, v), { recursive: true, force: true });
}
module.exports = { VALID, newer, choose, confirm, forgive, unpack };
