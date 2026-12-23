'use strict';
const test = require('node:test'), assert = require('node:assert'), T = require('../public/traffic.js'), K = require('../public/kinds.js'), E = require('../public/engine.js');
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Schachbrett-Stadt mit Hauptstraße, Einbahnstraße, Sackgasse, Fußweg und winzigen Straßenstücken. */
function town() {
  const lines = []; for (let i = -3; i <= 3; i++) { lines.push({ pts: [[i * 90, -300], [i * 90, 300]], cls: i ? 'minor' : 'secondary', oneway: i === 2 ? 1 : 0, level: '0' }); lines.push({ pts: [[-300, i * 80], [300, i * 80]], cls: i ? 'minor' : 'tertiary', oneway: 0, level: '0' }); }
  lines.push({ pts: [[45, 0], [45, 50]], cls: 'minor', oneway: 0, level: '0' }, { pts: [[-60, 0], [-40, 80]], cls: 'path', oneway: 0, level: '0' }, { pts: [[20, 40], [20.4, 40.2]], cls: 'path', oneway: 0, level: '0' }, { pts: [[90, 80], [90.5, 80.4]], cls: 'minor', oneway: 0, level: '0' });
  return lines;
}
const fill = (S, c, w) => { while (S.cars.length < c && S.addCar({ L: 4.9 })); while (S.walkers.length < w && S.addWalker({ speed: 1.3 + rnd() * 0.6, yaw: 0 })); };
const hit = (a, b) => { for (const [x, y] of [[a.dx, a.dy], [a.dy, -a.dx], [b.dx, b.dy], [b.dy, -b.dx]]) { const e = (c) => (c.L - 0.3) / 2 * Math.abs(c.dx * x + c.dy * y) + 0.9 * Math.abs(c.dy * x - c.dx * y); if (Math.abs((a.x - b.x) * x + (a.y - b.y) * y) > e(a) + e(b)) return false; } return true; };

test('Netz: Kreuzungen entstehen auch ohne gemeinsamen Punkt, Brücken bleiben getrennt', () => {
  const x = (level) => T.network([{ pts: [[-50, 0], [50, 0]], cls: 'minor', oneway: 0, level: '0' }, { pts: [[0, -50], [0, 50]], cls: 'minor', oneway: 0, level }]);
  assert.equal(x('0').links.length, 4); assert.equal(x('bridge1').links.length, 2);
});
test('Autos fahren nicht ineinander und bleiben nicht hängen', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); fill(S, 90, 150); let hits = 0, n = 0, way = 0;
  for (let i = 0; i < 60 * 150; i++) { S.step(1 / 60); if (i % 60 === 0) { fill(S, 90, 150); n++; for (const a of S.cars) for (const b of S.cars) if (a !== b && Math.abs(a.x - b.x) < 5 && Math.abs(a.y - b.y) < 5 && hit(a, b)) hits += 0.5; way += S.cars.reduce((s, c) => s + c.v, 0) / S.cars.length; } }
  console.log('Berührungen je Moment', (hits / n).toFixed(3), ' Tempo', (way / n * 3.6).toFixed(0), 'km/h'); assert.ok(hits / n < 0.25, String(hits / n)); assert.ok(way / n > 2.5);
});
test('Fußgänger laufen auf Gehwegen, kommen voran und bilden keine Haufen', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); fill(S, 40, 200); const was = S.walkers.map((w) => [w, w.x, w.y]); let onRoad = 0, n = 0;
  for (let i = 0; i < 60 * 90; i++) { S.step(1 / 60); if (i % 120 === 0) for (const w of S.walkers) { n++; if (!w.road && !w.on && S.road.links.some((l) => { const [a, b] = [l.pts[0], l.pts[l.pts.length - 1]], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((w.x - a[0]) * x + (w.y - a[1]) * y) / (x * x + y * y))); return Math.hypot(a[0] + x * t - w.x, a[1] + y * t - w.y) < l.half - 0.3; })) onRoad++; } }
  assert.ok(onRoad / n < 0.02, 'auf der Fahrbahn ' + onRoad / n); const still = was.filter(([w, x, y]) => Math.hypot(w.x - x, w.y - y) < 3).length; assert.ok(still < 12, 'stehen geblieben ' + still);
  for (const w of S.walkers) assert.ok(S.walkers.filter((o) => Math.hypot(o.x - w.x, o.y - w.y) < 1.5).length < 8);
});
test('Fußgänger laufen nie durch Autos und starten nicht auf der Straße', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); let inside = 0, n = 0, born = 0; const seen = new Set();
  for (let i = 0; i < 60 * 150; i++) { fill(S, 90, 200); for (const w of S.walkers) if (!seen.has(w)) { seen.add(w); if (S.asphalt([w.x, w.y])) born++; } S.step(1 / 60); if (i % 30 === 0) for (const w of S.walkers) { n++; for (const c of S.cars) { const x = w.x - c.x, y = w.y - c.y; if (Math.abs(x * c.dx + y * c.dy) < c.L / 2 - 0.1 && Math.abs(x * c.dy - y * c.dx) < 0.9) inside++; } } }
  console.log('in Autos', inside, 'von', n, ' auf der Straße gestartet', born); assert.equal(born, 0); assert.ok(inside / n < 0.0005, String(inside / n));
});
test('Autos und Leute sind nach dem Weggehen und Zurückkommen noch dieselben', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); fill(S, 60, 100); for (let i = 0; i < 300; i++) S.step(1 / 60); const cars = new Set(S.cars), people = new Set(S.walkers);
  S.setRoads([], [900, 0], 320); assert.equal(S.cars.length, 0); S.setRoads(town(), [0, 0], 320); const a = S.cars.filter((c) => cars.has(c)).length / cars.size, b = S.walkers.filter((w) => people.has(w)).length / people.size;
  console.log('wieder da: Autos', a.toFixed(2), 'Leute', b.toFixed(2)); assert.ok(a > 0.8 && b > 0.85, a + ' ' + b); for (let i = 0; i < 600; i++) S.step(1 / 60);
});
test('LKW findet seinen Weg durch den Verkehr und hält am Ziel', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); fill(S, 50, 60); const r = T.route(S.lanes, [-262, 88], [188, -170]); assert.ok(r && r.len > 400 && r.len < 1100, r && r.len);
  const q = T.at(r, 0, [0, 0, 0, 0]); let c = null; for (let i = 0; i < 600 && !c; i++) { c = S.addTruck({ L: 8.2, W: 1.25 }, [q[0], q[1]], [q[2], q[3]], r); S.step(1 / 60); } assert.ok(c); let i = 0; while (!c.there && !c.dead && i++ < 60 * 240) S.step(1 / 60);
  assert.ok(c.there, 'nicht angekommen'); const e = r.pts[r.pts.length - 1]; assert.ok(Math.hypot(c.fx - e[0], c.fy - e[1]) < 3); console.log('LKW', r.len.toFixed(0), 'm in', (i / 60).toFixed(0), 's');
});
test('Neues Kartenstück: Wartende und Laufende überleben, nichts stürzt ab', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); fill(S, 60, 100); S.walkers[0].l = null; S.walkers[0].wait = 2; for (let i = 0; i < 600; i++) S.step(1 / 60);
  const c = S.cars.length; S.setRoads(town(), [40, 0], 320); assert.ok(S.cars.length > c * 0.9); for (let i = 0; i < 600; i++) S.step(1 / 60); S.setRoads([], [900, 0], 320); for (let i = 0; i < 60; i++) S.step(1 / 60);
});
test('Hausarten: Wohnhaus, Laden, Schule und Schuppen', () => {
  const h = (x, d = 0.0001, height = 12) => ({ height, ring: [[x - d, 52 - d], [x + d, 52 - d], [x + d, 52 + d], [x - d, 52 + d], [x - d, 52 - d]] }), l = [h(13), h(13.001), h(13.002), h(13.003, 0.00003), h(13.02)];
  const area = (a, b) => [[[a, 51], [b, 51], [b, 53], [a, 53], [a, 51]]];
  K.classify(l, [{ p: { class: 'grocery', subclass: 'supermarket', name: 'Markt' }, at: [13.001, 52] }, { p: { class: 'school', subclass: 'school' }, at: [13.002, 52] }], [{ c: 'residential', poly: area(12.9, 13.01) }, { c: 'commercial', poly: area(13.015, 13.03) }]);
  assert.deepEqual(l.map((x) => x.art), ['wohn', 'gewerbe', 'amt', 'klein', 'gewerbe']); assert.equal(l[1].firma, 'supermarkt'); assert.equal(l[1].label, 'Markt');
  const kinds = (art) => { const c = {}; for (let i = 0; i < 600; i++) { const k = E.describeHouse({ area: 300, height: 12 }, [13 + i * 0.001, 52], 1e12, art).kind; c[k] = (c[k] || 0) + 1; } return c; };
  const w = kinds('wohn'), g = kinds('gewerbe'); assert.ok(w.bewohnt > 380 && w.leer > 90 && !w.gesperrt); assert.ok(g.gewerbe > 280 && !g.bewohnt); assert.deepEqual(Object.keys(kinds('amt')), ['gesperrt']);
});
test('Busse halten an Haltestellen, bleiben auf großen Straßen und stauen nichts zu', () => {
  const S = new T.Sim(rnd); S.setRoads(town(), [0, 0], 320); let n = 0, side = 0, count = 0; S.onStop = () => n++; assert.ok(S.lanes.some((l) => l.stop)); const more = () => { while (S.cars.filter((c) => c.bus).length < 2 && S.addCar({ L: 12.3, W: 1.3, big: true, bus: true })); }; more(); assert.ok(S.cars.length);
  fill(S, 45, 60); let way = 0, k = 0; for (let i = 0; i < 60 * 150; i++) { S.step(1 / 60); if (i % 60 === 0) { more(); fill(S, 45, 60); for (const c of S.cars) { if (c.bus) { count++; if (!c.on.in && c.on.link.rank < 3) side++; } else { way += c.v; k++; } } } }
  console.log('Halte', n, 'Nebenstraße', (side / count).toFixed(2), 'Tempo', (way / k * 3.6).toFixed(0)); assert.ok(n > 2); assert.ok(side / count < 0.35); assert.ok(way / k > 2);
});
test('Geschlossener Bahnübergang hält die Autos auf', () => {
  const S = new T.Sim(rnd); S.setRoads([{ pts: [[-300, 0], [300, 0]], cls: 'secondary', oneway: 0, level: '0' }, { pts: [[-300, 200], [300, 200]], cls: 'minor', oneway: 0, level: '0' }], [0, 0], 320); const z = S.zebra([0, -20], [0, 20]); assert.ok(z.hits >= 2); fill(S, 10, 0); S.shut = [z]; let through = 0; const side = new Map();
  for (let i = 0; i < 60 * 30; i++) { S.step(1 / 60); if (i > 300) for (const c of S.cars) if (Math.abs(c.fy) < 10) { const s = Math.sign(c.fx); if (side.has(c) && side.get(c) !== s && Math.abs(c.fx) < 5) through++; side.set(c, s); } } assert.equal(through, 0); S.shut = []; let go = 0; for (let i = 0; i < 60 * 20; i++) { S.step(1 / 60); for (const c of S.cars) if (Math.abs(c.fx) < 1 && Math.abs(c.fy) < 10) go++; } assert.ok(go > 0);
});
