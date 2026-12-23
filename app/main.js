'use strict';
/* Desktop-App: zeigt das Spiel in einem eigenen Fenster und kann selbst eine Mehrspieler-Welt öffnen. */
const { app, BrowserWindow, Menu, ipcMain, shell, session, net } = require('electron');
const path = require('path'), versions = require('./versions.js'), FEED = require('./feed.json').url;

const START = path.join(__dirname, '..', 'public', 'index.html');
const me = global.mapTycoon;
try { if (me.updated) versions.forgive(me.dir, me.version); } catch (e) { console.error(e); }
let win = null, hosted = null, found = null, busy = false;

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.commandLine.appendSwitch('force_high_performance_gpu');        // Laptops: die starke Grafikkarte nehmen
  app.setAppUserModelId('app.maptycoon.game');
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { if (hosted) hosted.save(); });
  app.whenReady().then(open);
}

function open() {
  Menu.setApplicationMenu(null);
  const allowed = new Set(['clipboard-sanitized-write', 'fullscreen']);
  session.defaultSession.setPermissionRequestHandler((wc, what, done) => done(allowed.has(what)));
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 420, minHeight: 560, title: 'Map-Tycoon lädt', backgroundColor: '#0d2c44', icon: path.join(__dirname, 'icon.png'),   // sofort sichtbar, auch wenn der PC gerade ausgelastet ist
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.on('closed', () => { win = null; });
  const outside = (url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
  // Neu laden ist erlaubt, jede andere Seite öffnet sich im normalen Browser.
  win.webContents.on('will-navigate', (e, url) => { if (url !== win.webContents.getURL()) { e.preventDefault(); outside(url); } });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.loadFile(START);
}

const fromMenu = (e) => e.senderFrame && e.senderFrame.url.startsWith('file:');

// ---------- Updates ----------
const secure = (u) => u.protocol === 'https:' || u.hostname === '127.0.0.1';
ipcMain.handle('ready', (e) => { if (fromMenu(e)) versions.confirm(me.dir, me.version); return me.version; });
ipcMain.handle('update-check', async (e) => {
  if (!fromMenu(e)) return null;
  try {
    const r = await net.fetch(FEED + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const i = await r.json();
    if (!versions.VALID.test(i.version) || !versions.newer(i.version, me.version) || !/^[0-9a-f]{64}$/.test(i.sha256)) return null;
    found = { version: i.version, sha256: i.sha256, url: new URL(i.file, FEED), size: Number(i.size) || 0 };
    if (!secure(found.url)) { found = null; return null; }
    return { version: i.version, size: found.size, notes: (Array.isArray(i.notes) ? i.notes : []).slice(0, 8).map((n) => String(n).slice(0, 200)) };
  } catch (err) { return null; }                       // offline: einfach ohne Update spielen
});
ipcMain.handle('update-install', async (e) => {
  if (!fromMenu(e) || !found || busy) return 'Gerade gibt es kein Update.';
  busy = true;
  try {
    const r = await net.fetch(found.url.href, { cache: 'no-store', signal: AbortSignal.timeout(300000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const parts = []; let got = 0;
    for await (const c of r.body) { parts.push(Buffer.from(c)); got += c.length; if (got > 80e6) throw new Error('Datei zu groß'); if (win) win.webContents.send('update-progress', found.size ? Math.min(1, got / found.size) : 0); }
    versions.unpack(me.dir, found, Buffer.concat(parts));
    if (hosted) hosted.save();
    app.relaunch(); app.exit(0);
    return '';
  } catch (err) { console.error(err); busy = false; return 'Das Update hat nicht geklappt. Du kannst normal weiterspielen und es später noch einmal versuchen.'; }
});

ipcMain.handle('menu', () => { win.loadFile(START); });

ipcMain.handle('host', async (e) => {
  if (!fromMenu(e)) return 'Nicht erlaubt.';
  try {
    if (!hosted) {
      const { start } = require('../server.js'), data = path.join(app.getPath('userData'), 'welt');
      for (let port = 3000; ; port++) {
        try { hosted = await start({ port, data }); break; } catch (err) { if (err.code !== 'EADDRINUSE' || port >= 3010) throw err; }
      }
    }
    win.loadURL('http://localhost:' + hosted.port + '/');
    return '';
  } catch (err) { console.error(err); return 'Die Welt ließ sich nicht öffnen: ' + err.message; }
});

ipcMain.handle('join', async (e, address) => {
  if (!fromMenu(e)) return 'Nicht erlaubt.';
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(address) ? address : 'http://' + address);
    if (url.protocol === 'http:' && !url.port && !/^http:\/\/[^/]+:80(\/|$)/i.test(address)) url.port = '3000';
  } catch (err) { return 'Diese Adresse ist ungültig. Beispiel: 192.168.1.20:3000'; }
  try {
    const r = await net.fetch(url.origin + '/api/hello', { signal: AbortSignal.timeout(6000) });
    if ((await r.json()).game !== 'map-tycoon') throw new Error('andere Seite');
  } catch (err) { return 'Unter dieser Adresse antwortet keine Map-Tycoon-Welt. Ist sie beim Gastgeber geöffnet, und seid ihr im gleichen WLAN?'; }
  win.loadURL(url.origin + '/');
  return '';
});
