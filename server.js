'use strict';
/* Map-Tycoon Mehrspieler-Server. Braucht nur Node.js, keine weiteren Pakete.
   Start: node server.js   (Port ändern: PORT=8080 node server.js) */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os'), zlib = require('zlib');
const Engine = require('./public/engine.js');

/** Startet eine Welt. Wird von der Kommandozeile und von der Desktop-App benutzt. */
function start({ port, data }) {
const SAVE = path.join(data, 'welt.json');
const PUBLIC = path.join(__dirname, 'public');
const MAX_PLAYERS = 500;

fs.mkdirSync(data, { recursive: true });
let world, logins = {};              // logins: Hash des Spielcodes -> Spieler-ID
if (fs.existsSync(SAVE)) {
  const s = JSON.parse(fs.readFileSync(SAVE, 'utf8'));
  world = Engine.attach(s.world); logins = s.logins;
  console.log('Spielstand geladen:', Object.keys(world.players).length, 'Spieler');
} else world = Engine.create(Date.now());

function save() {
  fs.writeFileSync(SAVE + '.neu', JSON.stringify({ world, logins }));
  fs.renameSync(SAVE + '.neu', SAVE);
}
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const who = (code) => { const h = sha(code); return Object.prototype.hasOwnProperty.call(logins, h) ? logins[h] : null; };

const streams = new Set();
function push(c) {
  c.res.write('data: ' + JSON.stringify(Engine.view(world, c.pid, c.rev)) + '\n\n');
  c.rev = world.rev;
}
setInterval(() => {
  Engine.tick(world, Date.now());
  for (const e of world.events.splice(0)) for (const c of streams) if (c.pid === e.to) c.res.write('event: note\ndata: ' + JSON.stringify(e) + '\n\n');
  for (const c of streams) if (c.res.writableLength < 1e6) push(c);
}, 1000);
setInterval(save, 15000);

const budget = new Map();
setInterval(() => budget.clear(), 10000);
function tooMany(key, max) { const n = (budget.get(key) || 0) + 1; budget.set(key, n); return n > max; }

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function body(req, cb) {
  let s = '', dead = false;
  req.setEncoding('utf8');
  req.on('data', (d) => { s += d; if (s.length > 20000 && !dead) { dead = true; req.destroy(); } });
  req.on('end', () => { if (dead) return; let j = null; try { j = JSON.parse(s); } catch (e) { /* unten behandelt */ } cb(j && typeof j === 'object' ? j : null); });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
const zipped = new Map();
function file(req, res, url) {
  let rel; try { rel = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  const full = path.join(PUBLIC, rel === '/' ? 'index.html' : rel), type = TYPES[path.extname(full)];
  if (!full.startsWith(PUBLIC + path.sep) || !type) { res.writeHead(404); return res.end('Nicht gefunden'); }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Nicht gefunden'); }
    const tag = '"' + st.size + '-' + Math.floor(st.mtimeMs) + '"', head = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: tag, 'X-Content-Type-Options': 'nosniff' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
    if (/\.(js|css|html)$/.test(full) && /gzip/.test(req.headers['accept-encoding'] || '')) {
      if (!zipped.has(full + tag)) zipped.set(full + tag, zlib.gzipSync(fs.readFileSync(full)));
      res.writeHead(200, { ...head, 'Content-Encoding': 'gzip' }); return res.end(zipped.get(full + tag));
    }
    res.writeHead(200, head); fs.createReadStream(full).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), ip = req.socket.remoteAddress;
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { ok: false, error: 'Falsches Format.' });
    return body(req, (j) => {
      if (!j) return send(res, 400, { ok: false, error: 'Falsches Format.' });
      if (url.pathname === '/api/join') {
        if (tooMany('join' + ip, 10)) return send(res, 429, { ok: false, error: 'Zu viele Versuche. Warte kurz.' });
        if (Object.keys(world.players).length >= MAX_PLAYERS) return send(res, 200, { ok: false, error: 'Diese Welt ist voll.' });
        try {
          const p = Engine.join(world, j), code = crypto.randomBytes(18).toString('base64url');
          logins[sha(code)] = p.id; save();
          return send(res, 200, { ok: true, code });
        } catch (e) { if (e instanceof Engine.Oops) return send(res, 200, { ok: false, error: e.message }); throw e; }
      }
      if (url.pathname === '/api/cmd') {
        const pid = who(j.code);
        if (!pid) return send(res, 401, { ok: false, error: 'Unbekannter Spielcode.' });
        if (tooMany(pid, 100) || (j.cmd === 'chat' && tooMany('chat' + pid, 6))) return send(res, 429, { ok: false, error: 'Etwas langsamer, bitte.' });
        Engine.tick(world, Date.now());
        const r = Engine.command(world, pid, j.cmd, j.args);
        send(res, 200, r);
        if (r.ok) for (const c of streams) if (c.pid === pid) push(c);
        return;
      }
      send(res, 404, { ok: false });
    });
  }
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  if (url.pathname === '/api/hello') return send(res, 200, { game: 'map-tycoon', players: Object.keys(world.players).length, invite: /^(::1|(::ffff:)?127\.)/.test(ip) ? lanAddresses(port) : undefined });
  if (url.pathname === '/api/live') {
    const pid = who(url.searchParams.get('code') || '');
    if (!pid) return send(res, 401, { ok: false });
    if ([...streams].filter((c) => c.pid === pid).length >= 5) return send(res, 429, { ok: false });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const c = { res, pid, rev: 0 }; streams.add(c); push(c);
    return req.on('close', () => streams.delete(c));
  }
  file(req, res, url);
});
return new Promise((ok, no) => {
  server.once('error', no);
  server.listen(port, () => ok({ port, save, addresses: lanAddresses(port) }));
});
}

function lanAddresses(port) {
  return Object.values(os.networkInterfaces()).flat().filter((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')).map((n) => 'http://' + n.address + ':' + port);
}

module.exports = { start };

if (require.main === module) {
  start({ port: Number(process.env.PORT) || 3000, data: process.env.DATA_DIR || path.join(__dirname, 'data') }).then((s) => {
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { s.save(); process.exit(0); });
    console.log('\n  Map-Tycoon läuft.\n\n  Auf diesem PC:      http://localhost:' + s.port);
    for (const a of s.addresses) console.log('  Im gleichen WLAN:   ' + a);
    console.log('\n  Dieses Fenster offen lassen, solange gespielt wird.\n');
  }, (e) => { console.error(e.code === 'EADDRINUSE' ? 'Map-Tycoon läuft schon auf diesem PC.' : e); process.exit(1); });
}
