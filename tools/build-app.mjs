// Baut die Desktop-App. Aufruf: node tools/build-app.mjs win32|linux|darwin [Zielordner]
// Braucht: npm i --no-save @electron/packager   Danach für Windows: makensis -DSRC=<App-Ordner> -DOUT=<Setup.exe> tools/installer.nsi
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PACKAGER_FROM || import.meta.url);
const { packager } = await import(require.resolve('@electron/packager'));
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await packager({
  dir, name: 'Map-Tycoon', platform: process.argv[2] || 'win32', arch: 'x64', out: process.argv[3] || path.join(dir, 'dist'), overwrite: true, asar: true, prune: false,
  electronVersion: '45.8.2', electronZipDir: process.env.ELECTRON_ZIPS, icon: path.join(dir, 'app', 'icon'),
  appCopyright: 'Map-Tycoon', win32metadata: { CompanyName: 'Map-Tycoon', FileDescription: 'Map-Tycoon', ProductName: 'Map-Tycoon' },
  ignore: [/^\/(data|test|tools|dist|update|node_modules|\.git)($|\/)/, /\.(bat|md)$/, /^\/Allein/, /icon\.(svg|ico)$/, /^\/\.gitignore$/],
});
console.log(out.join('\n'));
