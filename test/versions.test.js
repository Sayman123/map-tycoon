'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const V = require('../app/versions.js');
const pack = (version, files) => { const data = zlib.gzipSync(JSON.stringify(files)); return [{ version, sha256: crypto.createHash('sha256').update(data).digest('hex') }, data]; };
test('Updates: auswählen, bestätigen, defekte überspringen', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-')), f = { 'app/main.js': Buffer.from('1').toString('base64') };
  assert.equal(V.choose(d, '0.3.0'), null); V.unpack(d, ...pack('0.3.1', f)); assert.equal(V.choose(d, '0.3.0'), '0.3.1'); V.confirm(d, '0.3.1'); assert.equal(V.choose(d, '0.3.0'), '0.3.1');
  V.unpack(d, ...pack('0.10.0', f)); assert.equal(V.choose(d, '0.3.0'), '0.10.0'); assert.equal(V.choose(d, '0.3.0'), '0.3.1');   // nie bestätigt, also zurück
  V.unpack(d, ...pack('0.11.0', f)); assert.equal(V.choose(d, '0.3.0'), '0.11.0'); V.confirm(d, '0.3.0'); assert.notEqual(V.choose(d, '0.3.0'), '0.11.0');
  assert.equal(V.choose(d, '0.12.0'), null);
  assert.throws(() => V.unpack(d, ...pack('0.12.0', { '../boese.js': '' })), /Dateiname/); assert.throws(() => V.unpack(d, { ...pack('0.12.0', f)[0], sha256: 'x' }, pack('0.12.0', f)[1]), /Prüfsumme/);
  fs.rmSync(d, { recursive: true });
});
test('Ein abgebrochener Start wirft die neue Version nicht weg, drei Fehlstarts schon', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-')), f = { 'app/main.js': Buffer.from('1').toString('base64') }; V.unpack(d, ...pack('0.3.1', f));
  for (let i = 0; i < 3; i++) { assert.equal(V.choose(d, '0.3.0'), '0.3.1'); V.forgive(d, '0.3.1'); }
  assert.equal(V.choose(d, '0.3.0'), null);
  V.unpack(d, ...pack('0.3.1', f)); assert.equal(V.choose(d, '0.3.0'), '0.3.1'); V.forgive(d, '0.3.1'); V.confirm(d, '0.3.1'); assert.equal(V.choose(d, '0.3.0'), '0.3.1');
  fs.rmSync(d, { recursive: true });
});
