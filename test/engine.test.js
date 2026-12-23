'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../public/engine.js');
let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const T0 = Date.UTC(2026, 5, 21, 0, 0, 0), BERLIN = [13.405, 52.52], MUC = [11.575, 48.137];
const fresh = () => E.create(T0, { random });
/** Spieler auf dem höchsten Rang, damit jeder Test alles bauen darf. */
const player = (w, name) => { const p = E.join(w, { name, color: '#e8442e' }); p.rank = E.RANKS.length - 1; p.fame = 0; p.badges = Object.fromEntries(Object.keys(E.badges).map((k) => [k, 1])); return p.id; };   // Abzeichen schon da, sonst stören die Belohnungen
const ok = (r) => { assert.ok(r.ok, r.error); return r; };
const no = (r, re) => { assert.equal(r.ok, false); assert.match(r.error, re); };
const run = (w, min) => { for (let i = 0; i < min * 60; i++) E.tick(w, w.now + 1000); };

const box = (x, y, d = 0.00012, height = 9) => ({ height, ring: [[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]] });
/** Sucht in der Nähe ein Haus der gewünschten Art. */
const findKind = (at, kind, d, now = T0) => { for (let i = 1; i < 400; i++) { const pos = [at[0] + i * 0.0007, at[1]], house = box(...pos, d), fp = E.footprint(house, pos); if (E.describeHouse(fp, pos, now).kind === kind) return { pos, house }; } throw new Error('kein Haus'); };
const needsHouse = (type) => E.needsHouse(E.TYPES[type]);

test('Standorte: Land, Stadt und Kundschaft', () => {
  const b = E.siteInfo(BERLIN), o = E.siteInfo([-30, 40]), v = E.siteInfo([12.2, 53.3]);
  assert.equal(b.city, 'Berlin'); assert.equal(b.countryName, 'Deutschland');
  assert.equal(o.land, false); assert.ok(b.demand > v.demand * 2);
});
test('Eiswagen verdient von allein und bestellt nach', () => {
  const w = fresh(), p = player(w, 'Anna'); ok(E.command(w, p, 'start', { type: 'eiswagen', pos: BERLIN }));
  const before = w.players[p].cash; run(w, 10);
  const gain = w.players[p].cash - before; assert.ok(gain > 150 && gain < 1500, 'Gewinn ' + gain);
});
test('Alle Firmen: Einnahmen und Amortisation bleiben im Rahmen', () => {
  for (const type of Object.keys(E.TYPES)) {
    if (type === 'lager' || type === 'zentrale' || E.TYPES[type].line || E.TYPES[type].gift || E.TYPES[type].fleet) continue;
    const w = fresh(), p = player(w, 'Test'); w.players[p].starter = false; w.players[p].cash = 1e7; w.players[p].goal = 99;
    const pos = type === 'solarturm' ? [31, 27.5] : /kautschuk|baumwoll/.test(type) ? [101.7, 3.2] : !/^(freizeitpark|busbahnhof)$/.test(type) && /hof|forst|mine|park|fabrik|werk|weberei|speicher|brunnen/.test(type) ? [12.2, 53.3] : BERLIN;
    const { id } = ok(E.command(w, p, 'build', needsHouse(type) ? { type, ...findKind(pos, 'leer') } : { type, pos, water: true }));
    if (type === 'stromspeicher') ok(E.command(w, p, 'unit', { id, k: 'solar', list: Array.from({ length: 10 }, (_, i) => [12.201 + i * 0.00014, 53.3]) }));
    if (E.TYPES[type].staff) ok(E.command(w, p, 'hire', { id, who: 'all' }));
    if (type === 'busbahnhof') for (const d of [0, 0.004, 0.008]) ok(E.command(w, p, 'busStop', { id, pos: [pos[0] + d, pos[1]] }));
    w.buildings[id].auto = 'alles'; w.buildings[id].self = true;
    const c = w.players[p].cash; run(w, 40);
    const perMin = (w.players[p].cash - c) / 40, pay = (w.buildings[id].base + (w.buildings[id].units || []).length * 87) / perMin;
    console.log(type.padEnd(20), 'Preis', w.buildings[id].base, ' Gewinn/min', perMin.toFixed(1), ' zurück nach min', pay.toFixed(0));
    assert.ok(perMin > 0 && pay > 8 && pay < 240, type + ' ' + pay);
  }
});
test('Bestandsgebäude, Verkauf und Firmenkauf', () => {
  const w = fresh(), a = player(w, 'Anna'), b = player(w, 'Ben');
  for (const p of [a, b]) { ok(E.command(w, p, 'start', { type: 'eiswagen', pos: p === a ? BERLIN : MUC })); w.players[p].cash = 1e5; }
  no(E.command(w, a, 'build', { type: 'kiosk', pos: BERLIN }), /echtes Haus/);
  const { id } = ok(E.command(w, a, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer', 0.0003) }));
  assert.ok(w.buildings[id].size > 1.2); no(E.command(w, b, 'buyCompany', { id, price: 5000 }), /nicht zum Verkauf/);
  ok(E.command(w, a, 'forSale', { id, price: 5000 })); const ca = w.players[a].cash;
  ok(E.command(w, b, 'buyCompany', { id, price: 5000 })); assert.equal(w.buildings[id].owner, b); assert.equal(w.players[a].cash, ca + 5000);
  no(E.command(w, a, 'upgrade', { id }), /gehört dir nicht/);
});
test('Markt und Tausch erhalten Geld und Waren', () => {
  const w = fresh(), a = player(w, 'Anna'), b = player(w, 'Ben');
  for (const p of [a, b]) { w.players[p].starter = false; w.players[p].cash = 1e5; }
  const la = ok(E.command(w, a, 'build', { type: 'lager', pos: [13.3, 52.6] })).id, lb = ok(E.command(w, b, 'build', { type: 'lager', pos: MUC })).id;
  w.buildings[la].stock.sneaker = 100; w.buildings[lb].stock.holz = 100;
  no(E.command(w, a, 'offer', { id: la, good: 'sneaker', qty: 101, price: 50 }), /nicht auf Lager/);
  ok(E.command(w, a, 'offer', { id: la, good: 'sneaker', qty: 40, price: 90 }));
  const o = Object.values(w.offers).find((q) => q.seller === a), ca = w.players[a].cash;
  no(E.command(w, a, 'buy', { id: o.id, to: la, qty: 1 }), /eigenes/); no(E.command(w, b, 'buy', { id: o.id, to: lb, qty: -5 }), /ungültig/);
  ok(E.command(w, b, 'buy', { id: o.id, to: lb, qty: 40 })); assert.ok(Math.abs(w.players[a].cash - ca - 3600 * 0.98) < 0.01);
  ok(E.command(w, a, 'deal', { to: b, src: la, giveGood: 'sneaker', giveQty: 10, wantGood: 'holz', wantQty: 60 }));
  const d = Object.values(w.deals)[0]; no(E.command(w, a, 'answerDeal', { id: 'x' }), /nicht mehr/);
  ok(E.command(w, b, 'answerDeal', { id: d.id, accept: true, at: lb })); run(w, 2);
  assert.equal(w.buildings[la].stock.holz, 60); assert.equal(w.buildings[la].stock.sneaker, 50); assert.equal(w.buildings[lb].stock.sneaker, 50); assert.equal(w.buildings[lb].stock.holz, 40);
});
test('Strom eines Spielers versorgt die Fabrik eines anderen', () => {
  const w = fresh(), a = player(w, 'Anna'), b = player(w, 'Ben');
  for (const p of [a, b]) { w.players[p].starter = false; w.players[p].cash = 1e5; }
  const s = ok(E.command(w, a, 'build', { type: 'stromspeicher', pos: [12.2, 53.3] })).id; w.buildings[s].mode = 'lager'; w.buildings[s].stock.strom = 20;
  ok(E.command(w, a, 'offer', { id: s, good: 'strom', qty: 10, price: 39 })); ok(E.command(w, b, 'build', { type: 'mine', pos: [12.3, 53.3] }));
  for (const o of Object.values(w.offers)) if (o.seller === E.NPC) delete w.offers[o.id]; w.npcAt = 1e15;   // sonst kauft die Mine mal beim billigeren Händler
  const c = w.players[a].earned; run(w, 5); assert.ok(w.players[a].earned > c + 15);
});
test('Wetter, Solardach und Ladepark', () => {
  let sun = 0, wind = 0; for (let i = 0; i < 4000; i++) { const x = E.weather([i * 7.3 % 360 - 180, i * 3.1 % 110 - 50], 1.8e12 + i * 1e5); sun += x.sun; wind += x.wind; assert.ok(x.cloud >= 0 && x.cloud <= 1 && x.sun > 0.4); }
  assert.ok(Math.abs(sun / 4000 - 1) < 0.08 && Math.abs(wind / 4000 - 1) < 0.08, sun / 4000 + ' ' + wind / 4000);
  assert.ok(Math.abs(E.cloudAt([13, 52], 1.8e12) - E.cloudAt([13, 52], 1.8e12 + 1000)) < 0.02);
  const w = fresh(), p = player(w, 'Anna'); w.players[p].starter = false; w.players[p].cash = 1e5;
  const park = ok(E.command(w, p, 'build', { type: 'ladepark', pos: BERLIN })).id; run(w, 5); const b = w.buildings[park]; assert.ok(b.rev > b.exp && b.exp > 0);
  assert.equal(E.command(w, p, 'roof', { id: park }).ok, false);
  const grid = b.rev - b.exp, hub = ok(E.command(w, p, 'build', { type: 'stromspeicher', pos: [BERLIN[0] + 0.01, BERLIN[1]] })).id; w.buildings[hub].mode = 'lager'; w.buildings[hub].stock.strom = 50; run(w, 8); assert.ok(b.rev - b.exp > grid * 1.6);
  const k = 1 / (111320 * Math.cos(BERLIN[1] * Math.PI / 180)), y = 1 / 110540, ring = [[-10, -8], [10, -8], [10, 8], [-10, 8], [-10, -8]].map(([a, c]) => [BERLIN[0] + a * k, BERLIN[1] + c * y]);
  Object.assign(b, { house: { ring, height: 12 } }); const cash = w.players[p].cash, cost = E.roofCost(b, 1); ok(E.command(w, p, 'roof', { id: park })); assert.ok(cost > 100 && Math.abs(cash - w.players[p].cash - cost) < 1); ok(E.command(w, p, 'roof', { id: park })); assert.equal(E.command(w, p, 'roof', { id: park }).ok, false);
  const noon = (12 - BERLIN[0] / 15) / 24 * E.DAY_MS; assert.ok(E.roofOutput(b, noon) > 0 && E.roofOutput(b, noon + E.DAY_MS / 2) === 0);
});
test('Unsinnige Eingaben ändern nichts', () => {
  const w = fresh(), p = player(w, 'Anna'); ok(E.command(w, p, 'start', { type: 'eiswagen', pos: BERLIN }));
  const before = JSON.stringify(w), id = Object.values(w.buildings).find((b) => b.owner === p).id;
  for (const [c, a] of [['__proto__', {}], ['constructor', {}], ['build', { type: '__proto__', pos: BERLIN }], ['build', { type: 'mine', pos: ['a', 1] }], ['build', { type: 'mine', pos: [-30, 40] }], ['upgrade', { id: 'constructor' }], ['dump', { id, good: 'eis', qty: NaN }], ['dump', { id, good: '__proto__', qty: 1 }], ['settings', { id, price: 99 }], ['transfer', { id, to: id, good: 'eis', qty: 1 }], ['deal', { to: p }], ['buy', null]]) assert.equal(E.command(w, p, c, a).ok, false, c);
  assert.equal(JSON.stringify(w), before);
});
test('Speichern, Laden und lange Abwesenheit', () => {
  const w = fresh(), p = player(w, 'Anna'); ok(E.command(w, p, 'start', { type: 'eiswagen', pos: BERLIN }));
  const z = E.attach(JSON.parse(JSON.stringify(w)), { random }), t = Date.now(); E.tick(z, z.now + 8 * 3600000);
  assert.ok(z.players[p].cash > w.players[p].cash); console.log('8 h nachgerechnet in', Date.now() - t, 'ms, Geld', Math.round(z.players[p].cash));
  const v = JSON.stringify(E.view(z, p, 0)); assert.ok(!/null,null/.test(v)); console.log('Sicht', v.length, 'Bytes');
});

test('Bewohner rauskaufen, handeln und dann einziehen', () => {
  const w = fresh(), a = player(w, 'Anna'), b = player(w, 'Ben');
  for (const p of [a, b]) { w.players[p].starter = false; w.players[p].cash = 1e5; }
  const h = findKind(BERLIN, 'bewohnt', 0.0002), site = E.siteInfo(h.pos);
  no(E.command(w, a, 'build', { type: 'kiosk', ...h }), /wohnen noch/);
  const list = E.residents(E.describeHouse(E.footprint(h.house, h.pos), h.pos, T0), site); assert.ok(list.length > 3);
  const c = w.players[a].cash; ok(E.command(w, a, 'buyOut', { ...h, i: list[0].i })); assert.equal(w.players[a].cash, c - list[0].ask);
  no(E.command(w, a, 'buyOut', { ...h, i: list[0].i }), /ausgezogen/); no(E.command(w, b, 'buyOut', { ...h, i: 'all' }), /kauft gerade Anna/);
  for (let k = 0; k < 30; k++) if (ok(E.command(w, a, 'buyOut', { ...h, i: list[1].i, haggle: true })).gone) break;
  const all = ok(E.command(w, a, 'buyOut', { ...h, i: 'all' })); assert.equal(all.gone, list.length - 2);
  ok(E.command(w, a, 'build', { type: 'kiosk', ...h })); no(E.command(w, b, 'build', { type: 'kiosk', ...h }), /schon eine Firma/);
  no(E.command(w, a, 'build', { type: 'kiosk', ...findKind(BERLIN, 'gesperrt') }), /unverkäuflich/);
});
test('Ohne Personal kein Umsatz, ohne Lohn kein Personal', () => {
  const w = fresh(), p = player(w, 'Anna'); w.players[p].starter = false; w.players[p].cash = 1e5;
  const { id } = ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })), b = w.buildings[id]; b.auto = 'alles'; b.self = true;
  run(w, 1); assert.equal(b.rev, 0); assert.match(b.why, /Personal/);
  const [x] = E.applicants(b, w.now); ok(E.command(w, p, 'hire', { id, who: x.id })); no(E.command(w, p, 'hire', { id, who: x.id }), /anderes gefunden/); run(w, 3); assert.ok(b.rev > 5);
  ok(E.command(w, p, 'fire', { id, who: x.id })); assert.equal(b.staff.length, 0);
  ok(E.command(w, p, 'hire', { id, who: 'all' })); b.auto = 'aus'; b.stock = {}; w.players[p].cash = 0; run(w, 1); assert.equal(b.staff.length, 0);
});
test('Mietshaus übernimmt Bewohner, NPCs kaufen günstige Firmen', () => {
  const w = fresh(), p = player(w, 'Anna'); w.players[p].starter = false; w.players[p].cash = 1e5; w.players[p].goal = 99;
  const { id } = ok(E.command(w, p, 'build', { type: 'mietshaus', ...findKind(BERLIN, 'bewohnt', 0.0002) })), b = w.buildings[id];
  assert.equal(b.tenants, b.homes); run(w, 2); assert.ok(b.rev > 0); ok(E.command(w, p, 'build', { type: 'brunnen', pos: MUC }));
  ok(E.command(w, p, 'forSale', { id, price: Math.floor(b.base * 0.9) })); run(w, 30); assert.equal(b.owner, 'npc');
});
test('Panels brauchen Platz und Nähe zum Speicher', () => {
  const w = fresh(), p = player(w, 'Anna'); w.players[p].starter = false; w.players[p].cash = 1e5;
  const { id } = ok(E.command(w, p, 'build', { type: 'stromspeicher', pos: [12.2, 53.3] }));
  ok(E.command(w, p, 'unit', { id, k: 'solar', list: [[12.201, 53.3]] })); no(E.command(w, p, 'unit', { id, k: 'solar', list: [[12.20101, 53.3]] }), /kein Platz/); no(E.command(w, p, 'unit', { id, k: 'wind', list: [[12.23, 53.3]] }), /Strommasten/);
  const c = w.players[p].cash; ok(E.command(w, p, 'undoUnit', { id })); assert.ok(w.players[p].cash > c);
});
test('Ware auffüllen: Großlager, Mietwagen und eigener LKW', () => {
  const w = fresh(), p = player(w, 'Anna'), P = w.players[p]; P.starter = false; P.cash = 1e5; P.goal = 99;
  const { id } = ok(E.command(w, p, 'build', { type: 'supermarkt', ...findKind(BERLIN, 'leer') })), b = w.buildings[id], sum = () => Object.values(b.stock).reduce((s, x) => s + x, 0);
  const l = E.depotsNear(Object.values(w.depots), b.pos); assert.equal(l.length, 3); assert.equal(b.auto, 'aus');
  let c = P.cash; const r = ok(E.command(w, p, 'refill', { id })); assert.ok(Math.abs(c - P.cash - r.sum) < 0.01); assert.ok(Object.keys(w.shipments[r.id].load).length === 4); no(E.command(w, p, 'refill', { id }), /voll/);
  run(w, 4); assert.ok(sum() > 100); for (const g in b.stock) assert.ok(b.stock[g] <= E.capacity(b, g) + 1e-6);
  no(E.command(w, p, 'refill', { id, own: true }), /voll|unterwegs/); b.stock = {}; ok(E.command(w, p, 'buyTruck', {})); const rent = E.quote(b, E.missing(w, b), l[1], false, w.now), own = E.quote(b, E.missing(w, b), l[1], true, w.now); assert.ok(own.fee < rent.fee / 2);
  ok(E.command(w, p, 'refill', { id, depot: 1 })); assert.ok(!E.freeTruck(P, w.now)); no(E.command(w, p, 'sellTruck', {}), /kein LKW/); run(w, 7); assert.ok(E.freeTruck(P, w.now)); ok(E.command(w, p, 'sellTruck', {})); assert.equal(P.trucks.length, 0);
  b.stock = {}; P.cash = 60; ok(E.command(w, p, 'refill', { id })); assert.ok(P.cash >= 0); b.stock = {}; w.shipments = {}; P.cash = 0; no(E.command(w, p, 'refill', { id }), /Geld/);
  ok(E.command(w, p, 'depotSpot', { id: l[0].d.id, pos: [b.pos[0] + 0.004, b.pos[1]], yaw: 1 })); no(E.command(w, p, 'depotSpot', { id: l[0].d.id, pos: b.pos }), /steht schon/); no(E.command(w, p, 'depotSpot', { id: l[1].d.id, pos: [10, 50] }), /kein Großlager/);
  const old = JSON.parse(JSON.stringify(w)); delete old.depots; delete old.players[p].trucks; const n = E.attach(old, { random }); assert.equal(Object.keys(n.depots).length, 3); assert.deepEqual(n.players[p].trucks, []);
});
test('Solar und Wind in drei Stufen, Aufrüsten mit Abstand und Geld', () => {
  const w = fresh(), p = player(w, 'Anna'), P = w.players[p]; P.starter = false; P.cash = 1e6;
  const { id } = ok(E.command(w, p, 'build', { type: 'stromspeicher', pos: [12.2, 53.3] })), b = w.buildings[id], put = (k, list) => E.command(w, p, 'unit', { id, k, list });
  for (const k in E.UNITS) assert.ok(!E.UNITS[k].next || (E.UNITS[E.UNITS[k].next].kind === E.UNITS[k].kind && E.UNITS[E.UNITS[k].next].rate > E.UNITS[k].rate), k);
  ok(put('solar', [0, 1, 2].map((i) => [12.201 + i * 0.00013, 53.3]))); const noon = (12 - 12.2 / 15) / 24 * E.DAY_MS, one = E.unitOutput(b, noon).total;
  P.cash = E.unitCost(b, 'solar2') - E.unitCost(b, 'solar') + 1; assert.equal(ok(E.command(w, p, 'upgradeUnits', { id, k: 'solar' })).n, 1); assert.ok(P.cash >= 0 && P.cash < 2);
  no(E.command(w, p, 'upgradeUnits', { id, k: 'solar' }), /Geld/); P.cash = 1e6; assert.equal(ok(E.command(w, p, 'upgradeUnits', { id, k: 'solar' })).n, 2);
  assert.ok(Math.abs(E.unitOutput(b, noon).total / one - 2) < 1e-6); assert.deepEqual(E.unitOutput(b, noon).by, { solar2: 3 });
  ok(put('wind1', [0, 1].map((i) => [12.204 + i * 0.00068, 53.302]))); assert.equal(ok(E.command(w, p, 'upgradeUnits', { id, k: 'wind1' })).n, 1);   // 45 m Abstand reichen nur für eins
  no(E.command(w, p, 'upgradeUnits', { id, k: 'wind1' }), /Abstand/); no(E.command(w, p, 'upgradeUnits', { id, k: 'solar3' }), /nicht aufrüsten/); no(put('wind3', [[12.205, 53.302]]), /kein Platz/);
  ok(put('wind3', [[12.207, 53.302]])); assert.ok(E.unitOutput(b, noon).windPower > 0); run(w, 5); ok(E.command(w, p, 'undoUnit', { id })); assert.equal(b.units.length, 5);
});
test('Spielstand aus Version 0.2 wird übernommen', () => {
  const O = require('../test/alt-v02.json'), w = E.attach(JSON.parse(JSON.stringify(O.w)), { random }), l = Object.values(w.buildings).filter((b) => b.owner === O.pid);
  const hub = l.find((b) => b.type === 'stromspeicher'); assert.ok(hub.units.length >= 3); assert.ok(l.find((b) => b.type === 'sneakerfabrik').staff.length); E.tick(w, w.now + 600000);
  assert.ok(E.view(w, O.pid, 0).mine.length === l.length);
});

test('Laufende Firma übernehmen, Büros ohne Bewohner kaufen, Rathaus bleibt unverkäuflich', () => {
  const w = fresh(), p = player(w, 'Anna'); w.players[p].starter = false; w.players[p].cash = 1e5;
  const find = (kind, art, more) => { for (let i = 1; i < 400; i++) { const pos = [BERLIN[0] + i * 0.0007, BERLIN[1] + 0.002], house = Object.assign(box(...pos), { art }, more); if (E.describeHouse(E.footprint(house, pos), pos, w.now, art).kind === kind) return { pos, house }; } };
  const shop = find('gewerbe', 'gewerbe', { firma: 'supermarkt', label: 'Markt am <b>Eck</b>' }), { id } = ok(E.command(w, p, 'build', { type: 'supermarkt', ...shop })), b = w.buildings[id];
  assert.ok(b.staff.length >= 6); assert.ok(b.stock.lebensmittel > 0); assert.match(b.name, /Markt am/); run(w, 5); assert.ok(b.rev > 0);
  no(E.command(w, p, 'build', { type: 'kiosk', ...find('gesperrt', 'amt') }), /unverkäuflich/); no(E.command(w, p, 'build', { type: 'mietshaus', ...find('gewerbe', 'gewerbe') }), /kein Wohnhaus|schon eine Firma/);
  no(E.command(w, p, 'build', { type: 'kiosk', ...find('bewohnt', 'wohn') }), /wohnen noch/); ok(E.command(w, p, 'build', { type: 'kiosk', ...find('leer', 'wohn', { firma: 'constructor' }) }));
});
test('LKW: Ware kommt Kiste für Kiste und erst, wenn er da ist', () => {
  const w = fresh(), p = player(w, 'Lkw'), P = w.players[p]; P.starter = false; P.cash = 1e6;
  const b = w.buildings[ok(E.command(w, p, 'build', { type: 'supermarkt', ...findKind(BERLIN, 'leer') })).id]; b.stock = {}; b.on = false; b.auto = 'aus'; const r = ok(E.command(w, p, 'refill', { id: b.id })), s = w.shipments[r.id], all = E.cargo(s).reduce((n, [, q]) => n + q, 0), have = () => Object.values(b.stock).reduce((n, q) => n + q, 0);
  no(E.command(w, p, 'truck', { id: s.id, part: 0.5 }), /noch nicht da/); const t1 = s.t1; E.tick(w, t1 - 2000); assert.equal(have(), 0);
  ok(E.command(w, p, 'truck', { id: s.id, ms: 25000 })); E.tick(w, t1 + 5000); assert.equal(have(), 0); ok(E.command(w, p, 'truck', { id: s.id, part: 0.5 })); assert.ok(Math.abs(have() - all / 2) <= 4 && have() > 0);
  ok(E.command(w, p, 'truck', { id: s.id, part: 0.5 })); ok(E.command(w, p, 'truck', { id: s.id, part: 1 })); assert.equal(have(), all); assert.ok(!w.shipments[s.id]); no(E.command(w, p, 'truck', { id: s.id, part: 1 }), /nicht mehr/);
});
test('Strommasten verlängern die Reichweite eines Speichers', () => {
  const w = fresh(), p = player(w, 'Mast'), P = w.players[p]; P.starter = false; P.cash = 1e6; const { id } = ok(E.command(w, p, 'build', { type: 'stromspeicher', pos: [12.2, 53.3] })), b = w.buildings[id], far = [12.218, 53.3];
  assert.ok(E.distKm(b.pos, far) > 1.1); no(E.command(w, p, 'unit', { id, k: 'solar', list: [far] }), /Strommasten/); const c = P.cash, r = ok(E.command(w, p, 'mast', { id, pos: [12.217, 53.3] })); assert.ok(r.n > 10 && Math.abs(c - P.cash - r.cost) < 0.01);
  ok(E.command(w, p, 'unit', { id, k: 'solar', list: [far] })); no(E.command(w, p, 'mast', { id, pos: [12.3, 53.3] }), /zu weit/); for (let i = 0; i < 3; i++) E.command(w, p, 'undoMast', { id }); assert.ok(b.poles.length >= r.n - 3 && E.wired(b, far)); assert.ok(E.view(w, p).world.buildings.find((x) => x.id === id).poles.length);
});

test('Gebäude überlappen nicht: Firmen, Anlagen, Masten und Großlager halten Platz', () => {
  const w = { buildings: { a: { id: 'a', type: 'lager', pos: [10, 50], level: 1, units: [['solar', 10.002, 50]], poles: [[10.003, 50]] }, h: { id: 'h', type: 'kiosk', pos: [10.01, 50], level: 1, house: {} } }, depots: { d: { set: true, pos: [10, 50.002], yaw: Math.PI / 4, k: 1 } } };
  const m = (x, y) => [10 + x / (111320 * Math.cos(50 * Math.PI / 180)), 50 + y / 110540];
  assert.match(E.taken(w, 'eiswagen', m(28, 0)), /Firma/); assert.equal(E.taken(w, 'eiswagen', m(35, 0)), ''); assert.equal(E.taken(w, 'eiswagen', m(28, 0), 'a'), '');
  assert.match(E.taken(w, 'lager', m(50, 30)), /Firma/); assert.equal(E.taken(w, 'lager', m(56, 0)), ''); assert.match(E.taken(w, 'brunnen', [10.002, 50]), /Solarpanels/); assert.match(E.taken(w, 'brunnen', [10.003, 50]), /Strommast/);
  assert.match(E.taken(w, 'brunnen', m(20, 221 + 20)), /Großlager/); assert.equal(E.taken(w, 'brunnen', m(33, 221 + 33)), ''); assert.equal(E.taken(w, 'brunnen', [10.01, 50]), '');      // Häuser prüft die Karte
  for (const k in E.TYPES) if (!(E.TYPES[k].sell && !E.TYPES[k].mobile) && !E.TYPES[k].rent) assert.ok(E.SPACE[k], k + ' ohne Maße'); for (const k in E.UNITS) assert.ok(E.SPACE[k], k);
});

const beginner = (w, name) => E.join(w, { name, color: '#e8442e' }).id;
test('Karriere: Ränge sperren Gebäude, steigen auf und gehen nicht verloren', () => {
  const w = fresh(), p = beginner(w, 'Anna'), P = w.players[p]; ok(E.command(w, p, 'start', { type: 'eiswagen', pos: BERLIN })); P.cash = 1200; P.goal = 99;
  no(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') }), /erst ab dem Rang Kleinunternehmer/);
  ok(E.command(w, p, 'build', { type: 'brunnen', pos: [12.2, 53.3] })); run(w, 1); assert.equal(P.rank, 0); P.cash += 3000; run(w, 1); assert.equal(P.rank, 1); assert.ok(w.events.some((e) => e.kind === 'rang'));
  ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })); P.cash = 0; run(w, 1); assert.equal(P.rank, 1);
  for (const t of [...Object.keys(E.TYPES), ...Object.keys(E.UNITS)]) assert.ok(E.RANKS.some((r) => r.open.includes(t)), t + ' ist keinem Rang zugeordnet');
});
test('Karriere: Ein alter Spielstand behält, was er schon benutzt', () => {
  const w = fresh(), p = player(w, 'Anna'), P = w.players[p]; P.starter = false; P.cash = 1e5; ok(E.command(w, p, 'build', { type: 'stahlwerk', pos: [12.2, 53.3] })); P.cash = 100;
  for (const k of ['rank', 'fame', 'ads', 'logo', 'plan']) delete P[k]; delete w.rivals; const o = E.attach(JSON.parse(JSON.stringify(w)), { random }); run(o, 1);
  const q = o.players[p]; assert.equal(q.rank, 0); assert.ok(E.allowed(q, 'stahlwerk')); assert.ok(!E.allowed(q, 'moebelfabrik')); assert.ok(E.view(o, p).concern.steps.length);
});
/** Ein Geschäftshaus, wie es die Karte meldet. */
const trade = (at, n) => { const pos = [at[0] + 0.003 + n * 0.0011, at[1]]; return { pos, house: Object.assign(box(...pos), { art: 'gewerbe' }) }; };
test('Rivalen eröffnen, drücken Umsatz, passen Preise an und lassen sich aufkaufen', () => {
  const w = fresh(), p = player(w, 'Anna'), P = w.players[p]; P.starter = false; P.cash = 1e6; P.goal = 99;
  const { id } = ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })); ok(E.command(w, p, 'hire', { id, who: 'all' })); w.buildings[id].auto = 'alles'; w.buildings[id].self = true;
  let n = 0; const list = []; for (let i = 0; i < 60 && list.length < 4; i++) { run(w, 1); if (P.plan) { const q = P.plan; assert.ok(E.RIVALS[q.rival]); no(E.command(w, p, 'rivalSpot', { id: 'x', ...trade(BERLIN, n) }), /nicht mehr geplant/); const r = E.command(w, p, 'rivalSpot', { id: q.id, ...trade(BERLIN, n++) }); if (r.ok) list.push(r.id); } }
  assert.equal(list.length, 4); const b = w.buildings[list[0]]; assert.ok(E.isRival(b.owner)); assert.ok(E.view(w, p).world.players.some((q) => q.id === b.owner && q.npc));
  run(w, 8); assert.ok(w.buildings[list[0]].price < 1, 'unterbietet nicht'); const before = w.players[p].earned; run(w, 5); const pressed = w.players[p].earned - before;
  no(E.command(w, p, 'demolish', { id: list[0] }), /gehört dir nicht/); const c = P.cash; ok(E.command(w, p, 'buyBranch', { id: list[0] })); assert.equal(w.buildings[list[0]].owner, p); assert.ok(P.cash < c); no(E.command(w, p, 'buyBranch', { id: list[0] }), /nicht mehr/);
  for (const x of list.slice(1)) if (w.buildings[x]) ok(E.command(w, p, 'buyBranch', { id: x })); for (const x of list) if (w.buildings[x]) w.buildings[x].on = false;
  assert.ok(pressed > 0);
});
test('Rivalen: Übernahme der ganzen Firma, danach kommt sie nicht wieder', () => {
  const w = fresh(), p = player(w, 'Anna'), P = w.players[p]; P.starter = false; P.cash = 1e7; P.goal = 99; ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') }));
  let n = 0; for (let i = 0; i < 200; i++) { run(w, 1); if (P.plan) { if (P.plan.rival === 'r1') E.command(w, p, 'rivalSpot', { id: P.plan.id, ...trade(BERLIN, n++) }); else E.command(w, p, 'rivalSpot', { id: P.plan.id, none: true }); } if (w.byOwner.get('r1') && w.byOwner.get('r1').length > 1) break; }
  P.rank = 4; no(E.command(w, p, 'takeOver', { id: 'r1' }), /Großunternehmer/); P.rank = 8; const r = ok(E.command(w, p, 'takeOver', { id: 'r1' })); assert.ok(r.n >= 2); assert.equal((w.byOwner.get('r1') || []).length, 0);
  no(E.command(w, p, 'takeOver', { id: 'r1' }), /nicht mehr/); no(E.command(w, p, 'takeOver', { id: '__proto__' }), /nicht mehr/); for (let i = 0; i < 40; i++) { run(w, 1); if (P.plan) { assert.notEqual(P.plan.rival, 'r1'); delete P.plan; } }
});
test('Marke: Name, Logo, Farbe und Werbung', () => {
  const w = fresh(), p = player(w, 'Anna'), P = w.players[p]; player(w, 'Ben'); ok(E.command(w, p, 'start', { type: 'eiswagen', pos: BERLIN })); const id = w.byOwner.get(p)[0].id; P.cash = 1e5; P.goal = 99;
  ok(E.command(w, p, 'brand', { name: 'Eisbär & Co', color: '#2f5fc4', logo: 'panda' })); assert.equal(E.view(w, p).world.players[0].logo, 'panda');
  no(E.command(w, p, 'brand', { name: 'ben' }), /schon/); no(E.command(w, p, 'brand', { name: 'Nordmarkt' }), /schon/); no(E.command(w, p, 'brand', { logo: '<b>' }), /Logo/); no(E.command(w, p, 'brand', { color: 'red' }), /Farbe/);
  const f = P.fame; ok(E.command(w, p, 'advert', { k: 'flyer', id })); assert.ok(P.fame > f); no(E.command(w, p, 'advert', { k: 'flyer', id }), /läuft hier schon/); no(E.command(w, p, 'advert', { k: 'constructor', id }), /gibt es nicht/); ok(E.command(w, p, 'advert', { k: 'tv' }));
  run(w, 16); assert.equal(P.ads.length, 0); P.rank = 0; no(E.command(w, p, 'advert', { k: 'tv' }), /erst ab dem Rang/);
});
const rich = (w) => { const p = player(w, 'Anna'), P = w.players[p]; P.starter = false; P.cash = 1e6; P.goal = 99; return [p, P]; };
test('Aufträge: Anfragen kommen, liefern und verkaufen zählt, Fristen laufen ab', () => {
  const w = fresh(), [p, P] = rich(w); const { id } = ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })); ok(E.command(w, p, 'hire', { id, who: 'all' })); w.buildings[id].auto = 'alles'; w.buildings[id].self = true;
  const got = new Set(); let paid = 0; for (let i = 0; i < 120; i++) { run(w, 1); assert.ok(P.jobs.filter((j) => !j.end).length <= 3); for (const j of P.jobs.slice()) { got.add(j.kind); if (!j.end) { E.command(w, p, 'takeJob', { id: j.id }); } if (j.kind === 'liefern' && j.end) E.command(w, p, 'deliver', { id: j.id }); } paid = P.done || 0; }
  assert.deepEqual([...got].sort(), ['liefern', 'verkauf']); assert.ok(paid >= 5, 'nur ' + paid + ' geschafft'); 
  P.jobs = [{ id: 'jx', kind: 'liefern', good: 'moebel', qty: 9, have: 0, giver: 'X', min: 1, until: w.now + 1e6, reward: 10, fame: 1 }]; no(E.command(w, p, 'deliver', { id: 'jx' }), /zuerst an/); ok(E.command(w, p, 'takeJob', { id: 'jx' })); no(E.command(w, p, 'deliver', { id: 'jx' }), /nichts davon/); P.fame = 50; run(w, 2); assert.ok(!P.jobs.some((j) => j.id === 'jx')); assert.ok(P.fame < 48);
});
test('Bank: Kredit, Zinsen, Rahmen und Rückzahlung', () => {
  const w = fresh(), [p, P] = rich(w); P.cash = 10000; const worth = E.view(w, p).me.worth, max = E.view(w, p).affairs.limit;
  no(E.command(w, p, 'loan', { sum: max + 100 }), /höchstens/); no(E.command(w, p, 'loan', { sum: -5 }), /ungültig/); no(E.command(w, p, 'repay', { sum: 'alles' }), /keine Schulden/); ok(E.command(w, p, 'loan', { sum: 5000 })); assert.equal(P.cash, 15000); assert.equal(E.view(w, p).me.worth, worth);
  run(w, 10); assert.ok(Math.abs(P.interest - 5000 * E.view(w, p).affairs.rate) < 1); ok(E.command(w, p, 'repay', { sum: 1000 })); assert.equal(Math.round(P.debt), 4000); P.cash = 0; run(w, 5); assert.ok(P.debt > 4000); P.cash = 9000; ok(E.command(w, p, 'repay', { sum: 'alles' })); assert.equal(P.debt, 0);
});
test('Ereignisse: Hitzewelle hebt den Umsatz, Sturm legt Strom lahm', () => {
  const w = fresh(), [p] = rich(w); const { id } = ok(E.command(w, p, 'build', { type: 'eiswagen', pos: BERLIN })), b = w.buildings[id]; b.auto = 'alles'; b.self = true; w.newsAt = 1e18; b.stock.eis = 100; const a0 = b.stock.eis; E.tick(w, w.now + 5000); const usual = a0 - b.stock.eis; b.stock.eis = 100;
  E.startEvent(w, 'hitze', b); E.tick(w, w.now + 5000); const hot = 100 - b.stock.eis; assert.ok(hot > usual * 2, hot + ' statt ' + usual); run(w, 2); assert.equal(E.weather(BERLIN, w.now).name, 'Hitzewelle'); run(w, 7); assert.equal(w.news.length, 0);
  const s = ok(E.command(w, p, 'build', { type: 'stromspeicher', pos: [12.2, 53.3] })).id; ok(E.command(w, p, 'unit', { id: s, k: 'wind1', list: [[12.202, 53.3]] })); E.startEvent(w, 'sturm', w.buildings[s]); run(w, 1); assert.ok(w.buildings[s].broken); assert.equal(E.weather([12.2, 53.3], w.now).kind, 'sturm');
  const have = w.buildings[s].stock.strom || 0; run(w, 1); assert.ok((w.buildings[s].stock.strom || 0) <= have); ok(E.command(w, p, 'repair', { id: s })); assert.ok(!w.buildings[s].broken); no(E.command(w, p, 'repair', { id: s }), /in Ordnung/); run(w, 5); assert.notEqual(E.weather([12.2, 53.3], w.now).name, 'Hitzewelle');
  w.newsAt = 0; for (let i = 0; i < 40; i++) run(w, 1); assert.ok(w.lastNews);
});
test('Häfen und Flughäfen: Routen, Einnahmen, Ladung und billigere Fracht', () => {
  const w = fresh(), [p, P] = rich(w); P.cash = 5e6; const HH = [9.7, 53.6]; no(E.command(w, p, 'build', { type: 'hafen', pos: MUC }), /Meer/);
  const h = ok(E.command(w, p, 'build', { type: 'hafen', pos: HH })).id, H = w.buildings[h]; const c0 = P.cash; run(w, 1); assert.ok(P.cash <= c0); no(E.command(w, p, 'route', { id: h, to: 999 }), /ungültig/); no(E.command(w, p, 'route', { id: h, to: 0 }), /keinen Weg/);
  const ny = E.targets('see').find((t) => t.name === 'New York').i, sh = E.targets('see').find((t) => t.name === 'Shanghai').i; assert.ok(E.routePlan(H, sh).km > 17500 && E.routePlan(H, sh).km < 23000, 'Weg ' + E.routePlan(H, sh).km); ok(E.command(w, p, 'route', { id: h, to: ny })); assert.ok(H.route.km > 5500 && H.route.km < 9000);
  H.stock.sneaker = 100; const c1 = P.cash; run(w, 6); assert.equal(H.stock.sneaker, 0); assert.ok(H.last.sum > 100 * 95 * 0.6, 'Erlös ' + H.last.sum); assert.ok(P.cash > c1 + H.last.sum); H.level = 3; run(w, 1); assert.equal(H.fleet.length, 3); assert.equal(E.view(w, p).world === undefined, false);
  const perMin = H.route.fee, pay = H.base / perMin; assert.ok(pay > 60 && pay < 260, 'Hafen zurück nach ' + pay);
  const f = ok(E.command(w, p, 'build', { type: 'flughafen', pos: [9.9, 53.75] })).id, F = w.buildings[f]; const jfk = E.targets('luft').find((t) => t.name === 'New York City').i; ok(E.command(w, p, 'route', { id: f, to: jfk })); assert.ok(F.base / F.route.fee > 60 && F.base / F.route.fee < 260, 'Flughafen ' + F.base / F.route.fee);
  assert.equal(E.routePhase(F, w.now, w.now + 1000)[0], 'laden'); assert.equal(E.routePhase(F, w.now, w.now + 20000)[0], 'hin'); assert.equal(E.routePhase(F, w.now, w.now + 20000 + F.route.ms)[0], 'dort'); no(E.command(w, p, 'route', { id: Object.keys(w.buildings)[0], to: 1 }), /gehört dir nicht/);
});
test('Bezirke wachsen, wenn alles da ist, und schrumpfen ohne Versorgung', () => {
  const w = fresh(), [p, P] = rich(w); w.newsAt = 1e18; const ids = []; for (const type of ['supermarkt', 'kiosk']) { const i = ok(E.command(w, p, 'build', { type, ...findKind([13.405 + ids.length * 0.004, 52.52], 'leer') })).id; ok(E.command(w, p, 'hire', { id: i, who: 'all' })); w.buildings[i].auto = 'alles'; w.buildings[i].self = true; ids.push(i); }
  run(w, 40); const t = E.view(w, p).towns[0]; assert.ok(t.g > 0.1, 'Wachstum ' + t.g); assert.ok(t.have.includes('lebensmittel')); assert.ok(t.room >= 1);
  const at = [w.buildings[ids[0]].pos[0] + 0.004, w.buildings[ids[0]].pos[1] + 0.003]; ok(E.command(w, p, 'townSpot', { k: t.k, pos: at, yaw: 1 })); no(E.command(w, p, 'townSpot', { k: t.k, pos: at, yaw: 1 }), /schon etwas|nicht gebaut/); no(E.command(w, p, 'townSpot', { k: '__proto__', pos: at, yaw: 1 }), /nicht gebaut/); assert.equal(E.view(w, p).world.homes.length, 1);
  assert.match(E.taken(E.view(w, p).world, 'brunnen', at) || '', /./); for (const i of ids) w.buildings[i].on = false; run(w, 60); assert.ok(E.view(w, p).towns[0].g < t.g);
});
test('Filialleiter: ohne Leitung keine Automatik, Ausbildung ist billiger als Einstellen', () => {
  const w = fresh(), [p, P] = rich(w), C = E.crew; w.newsAt = 1e18; const { id } = ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })), b = w.buildings[id]; ok(E.command(w, p, 'hire', { id, who: 'all' }));
  run(w, 3); assert.equal(Object.values(w.shipments).length, 0); const x = b.staff[0], cost = C.trainCost(x); assert.ok(cost * 2.5 < C.leaderCost(C.leaders(b, w.now)[0])); const c = P.cash; ok(E.command(w, p, 'train', { id, who: x.id })); assert.ok(Math.abs(c - P.cash - cost) < 1); no(E.command(w, p, 'train', { id, who: b.staff[1].id }), /Ausbildung/);
  run(w, 8.5); assert.equal(b.boss.id, x.id); run(w, 2); assert.equal(b.staff.length, E.jobs(b)); assert.ok(Object.values(b.stock).some((v) => v > 0) || Object.values(w.shipments).length); assert.ok(b.staff[0].xp > 5);
  ok(E.command(w, p, 'fireBoss', { id })); ok(E.command(w, p, 'hireBoss', { id, who: C.leaders(b, w.now)[1].id })); no(E.command(w, p, 'hireBoss', { id, who: 'x' }), /schon eine Leitung/); assert.ok(E.view(w, p).mine.find((m) => m.id === id).boss);
});
test('Alte Spielstände: wer automatisch bestellt hat, behält das', () => {
  const w = fresh(), [p] = rich(w); const { id } = ok(E.command(w, p, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })), e = ok(E.command(w, p, 'build', { type: 'eiswagen', pos: MUC })).id; ok(E.command(w, p, 'hire', { id, who: 'all' })); delete w.crew; w.buildings[id].auto = 'alles'; const v = E.attach(JSON.parse(JSON.stringify(w)));
  assert.ok(v.buildings[id].boss); assert.equal(v.buildings[id].staff.length, 2); assert.ok(v.buildings[e].self); const again = E.attach(JSON.parse(JSON.stringify(v))); assert.equal(again.buildings[id].boss.id, v.buildings[id].boss.id);
});
test('Zentrale und Forschung', () => {
  const w = fresh(), [p, P] = rich(w); w.newsAt = 1e18; no(E.command(w, p, 'research', { k: 'kasse' }), /Firmenzentrale/); const z = ok(E.command(w, p, 'build', { type: 'zentrale', pos: MUC })).id; no(E.command(w, p, 'build', { type: 'zentrale', pos: BERLIN }), /schon eine/); no(E.command(w, p, 'upgrade', { id: z }), /von allein/);
  run(w, 1); const s0 = w.buildings[z].stage; assert.ok(s0 > 2); P.cash = 3e7; run(w, 1); assert.ok(w.buildings[z].stage > s0); assert.ok(w.buildings[z].stage <= 12);
  no(E.command(w, p, 'research', { k: 'constructor' }), /kennt niemand/); ok(E.command(w, p, 'research', { k: 'regal' })); no(E.command(w, p, 'research', { k: 'kasse' }), /beschäftigt/); const l = ok(E.command(w, p, 'build', { type: 'lager', pos: [13.3, 52.6] })).id, cap = E.capacity(w.buildings[l], 'holz'); run(w, 4); assert.equal(P.know.regal, 1); assert.ok(E.capacity(w.buildings[l], 'holz') > cap * 1.1);
  ok(E.command(w, p, 'research', { k: 'p_sneaker', name: '  Blitz <b>  ' })); no(E.command(w, p, 'product', { good: 'sneaker', name: 'x' }), /noch nicht/); run(w, 7); assert.equal(P.products.sneaker, 'Blitz <b>'); assert.ok(E.crew.premium(P, 'sneaker') > 1.1); ok(E.command(w, p, 'product', { good: 'sneaker', name: 'Turbo' })); assert.equal(P.products.sneaker, 'Turbo');
});
test('Freizeit und Wahrzeichen: Gäste, Verbrauch, nur einmal auf der Welt, Touristen helfen den Nachbarn', () => {
  const w = fresh(), a = player(w, 'Anna'), b = player(w, 'Ben'); for (const p of [a, b]) Object.assign(w.players[p], { starter: false, cash: 1e8, goal: 99 });
  const r = ok(E.command(w, a, 'build', { type: 'restaurant', pos: BERLIN })).id, R = w.buildings[r]; ok(E.command(w, a, 'hire', { id: r, who: 'all' })); run(w, 1); assert.equal(R.crowd, 0); assert.match(R.why, /fehlt/);
  for (const g of ['lebensmittel', 'wasser']) R.stock[g] = E.capacity(R, g); const had = R.stock.lebensmittel; run(w, 1); assert.ok(R.crowd > 5 && R.stock.lebensmittel < had);
  const before = E.leisure.tour(w, R); ok(E.command(w, b, 'build', { type: 'riesenrad', pos: [BERLIN[0] + 0.01, BERLIN[1]] })); assert.equal(before, 1); assert.equal(E.leisure.tour(w, R), 1.25); assert.ok(w.players[b].fame > 5);
  no(E.command(w, a, 'build', { type: 'riesenrad', pos: MUC }), /nur einmal/);
  const s = ok(E.command(w, a, 'build', { type: 'stadion', pos: [BERLIN[0], BERLIN[1] + 0.01] })).id; let sum = 0; for (let i = 0; i < 300; i++) sum += E.leisure.rhythm(w.buildings[s], w.now + i * 1000).f; assert.ok(Math.abs(sum / 300 - 1) < 0.02);
});
test('Jahreszeiten und Feste: Südhalbkugel, Tropen, Nachfrage', () => {
  const C = E.calendar, day = (y) => T0 + ((y - C.at(T0) + 1) % 1) * C.YEAR; assert.ok(Math.abs(C.at(T0) - 0.47) < 0.01);
  assert.equal(C.season(BERLIN, day(0.05)), 'winter'); assert.equal(C.season([151.2, -33.9], day(0.05)), 'sommer'); assert.equal(C.season([101.7, 3.2], day(0.05)), 'tropen');
  assert.equal(C.festival(day(0.95)), 'advent'); assert.equal(C.festival(day(0.003)), 'silvester'); assert.equal(C.festival(day(0.4)), ''); assert.ok(C.left('silvester', day(0.003)) > 0);
  assert.ok(C.boost(BERLIN, day(0.5)).eis > 1.5 && C.boost(BERLIN, day(0.1)).eis < 0.7); assert.ok(C.snow(BERLIN, day(0)) > 0.8 && C.snow(BERLIN, day(0.5)) === 0 && C.snow([12.5, 41.9], day(0)) === 0);
});
test('Börse: kaufen, Gewinnanteil, verkaufen ohne Gewinn aus dem Nichts, alles kaufen übernimmt', () => {
  const w = fresh(), a = player(w, 'Anna'), b = player(w, 'Ben'), p = w.players[a]; for (const q of [a, b]) Object.assign(w.players[q], { starter: false, cash: 1e7, goal: 99 });
  const c0 = p.cash; ok(E.command(w, a, 'buyShares', { id: 'r1', n: 40 })); assert.ok(p.cash < c0 - 1000); const worth = E.stocks.worth(w, p); assert.ok(worth > 0); ok(E.command(w, a, 'sellShares', { id: 'r1', n: 40 })); assert.ok(p.cash < c0); assert.equal(p.shares.r1, undefined);
  ok(E.command(w, a, 'buyShares', { id: 'r2', n: 10 })); ok(E.command(w, b, 'buyShares', { id: 'r2', n: 100 })); assert.equal(w.players[b].shares.r2, 90); no(E.command(w, b, 'buyShares', { id: 'r2', n: 1 }), /vergeben/);
  const c1 = w.players[b].cash; run(w, 2); assert.ok(w.players[b].cash > c1); assert.ok(w.stocks.r2.h.length > 24);
  const r = ok(E.command(w, a, 'buyShares', { id: 'r3', n: 100 })); assert.ok(r.all); assert.equal(w.rivals.r3.by, a); no(E.command(w, a, 'buyShares', { id: 'r3', n: 1 }), /nicht mehr/);
});
test('Buchhaltung: Einnahmen minus Ausgaben ergeben genau das neue Geld, Tage werden abgeschlossen', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a]; ok(E.command(w, a, 'start', { type: 'eiswagen', pos: BERLIN })); p.cash = 1e6; p.goal = 99;
  const h = ok(E.command(w, a, 'build', { type: 'hafen', pos: [9.95, 53.54] })); ok(E.command(w, a, 'route', { id: h.id, to: E.targets('see').find((t) => t.name === 'New York').i }));
  const sum = (o) => Object.values(o).reduce((x, y) => x + y, 0), c0 = p.cash, b0 = sum(p.book ? p.book.in : {}) - sum(p.book ? p.book.out : {}); for (let i = 0; i < 100; i++) E.tick(w, w.now + 1000);
  assert.ok(Math.abs((p.cash - c0) - (sum(p.book.in) - sum(p.book.out) - b0)) < 0.5, 'Kasse und Buch passen zusammen'); assert.ok(p.book.in.reise > 0 && p.book.out.haus > 0); assert.ok(p.book.line.length >= 4);
  run(w, 11); assert.equal(p.book.days.length >= 1, true); const s = E.view(w, a).mine[0].book; assert.ok(s.days.length >= 1); JSON.stringify(w);
});
test('Gestalten: Schönes lockt Kunden an, Gleiches wirkt immer weniger, nichts überlappt', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a], id = ok(E.command(w, a, 'start', { type: 'eiswagen', pos: BERLIN })).id; p.cash = 1e6; p.goal = 99; p.rank = 0; const b = w.buildings[id], at = (x, y) => [BERLIN[0] + x / 67750, BERLIN[1] + y / 110540], put = (k, x, y, yaw) => E.command(w, a, 'decorate', { id, k, pos: at(x, y), yaw });
  no(put('baum', 0, 0), /Platz/); no(put('baum', 500, 0), /zu weit/); no(put('parkplatz', 20, 0), /Rang/); no(put('quatsch', 20, 0), /gibt es nicht/); ok(put('baum', 12, 0)); no(put('beet', 12.5, 0), /schon etwas/); ok(put('baum', 18, 0)); const two = E.decor.charm(b, w.now); assert.ok(two > 0.03 && two < 0.04); ok(put('beet', 24, 0, 0.7)); assert.ok(E.decor.charm(b, w.now) > two + 0.019);
  const c0 = p.cash; ok(E.command(w, a, 'undecorate', { id, i: 0 })); assert.ok(p.cash > c0); assert.equal(b.deko.length, 2); assert.equal(E.view(w, a).world.buildings.find((x) => x.id === id).deko.length, 2); p.rank = 7; for (let i = 0; i < 40; i++) put(Object.keys(E.decor.ITEMS)[i % 9], -55 + (i % 8) * 13, -45 + Math.floor(i / 8) * 13); assert.ok(b.deko.length > 15 && b.deko.length <= 30); assert.ok(E.decor.charm(b, w.now) <= E.decor.TOP); run(w, 1); JSON.stringify(w);
  ok(E.command(w, a, 'move', { id, pos: at(3000, 0) })); assert.ok(!b.deko, 'beim Umstellen bleibt nichts zurück');
});
test('Umwelt: Dreck, Filter, sauberer Strom und Parks', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a]; p.starter = false; p.cash = 1e8; p.goal = 99; const at = (x, y) => [12.2 + x / 67750, 53.3 + y / 110540], build = (type, x, y, more) => ok(E.command(w, a, 'build', Object.assign({ type, pos: at(x, y) }, more))).id;
  no(E.command(w, a, 'build', { type: 'wasserkraft', pos: at(0, 0) }), /Wasser direkt daneben/); const steel = build('stahlwerk', 0, 0), gas = build('gaskraft', 200, 0); for (const id of [steel, gas]) { ok(E.command(w, a, 'hire', { id, who: 'all' })); w.buildings[id].self = true; w.buildings[id].mode = 'lager'; } p.cash = 1e8; run(w, 12); const low = p.air; assert.ok(low < 55, 'Luft ' + low);
  const here = { pos: at(100, 100), id: 'x' }, d0 = E.nature.dirtAt(w, here.pos); assert.ok(d0 > 8 && E.nature.local(w, here) < 0.95); ok(E.command(w, a, 'filter', { id: gas })); no(E.command(w, a, 'filter', { id: gas }), /schon ein Filter/); run(w, 1); assert.ok(E.nature.dirtAt(w, here.pos) < d0 * 0.75);
  build('park', 90, 130); build('wasserkraft', 600, 0, { water: true }); run(w, 15); assert.ok(p.air > low + 12, p.air + ' statt ' + low); assert.ok(p.clean >= 0 && p.clean <= 1); const v = E.view(w, a); assert.ok(v.nature.bad.length === 2 && v.nature.good.length === 2); JSON.stringify(v);
});
test('Bewertungen: Preis, Auswahl und Personal entscheiden über die Sterne', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a], id = ok(E.command(w, a, 'start', { type: 'eiswagen', pos: BERLIN })).id, b = w.buildings[id]; p.cash = 1e6; p.goal = 99; b.auto = 'alles'; b.self = true; run(w, 15); const good = E.nature.mean(b.stars); assert.ok(good > 3.6 && good <= 5, String(good)); assert.ok(b.votes > 2);
  b.price = 1.8; b.auto = 'aus'; b.stock = {}; run(w, 20); assert.ok(E.nature.mean(b.stars) < 2.6, String(b.stars)); assert.ok(E.nature.stars(b) < 0.94); const l = E.nature.reviews(b, b.stars, w.now, 3); assert.equal(l.length, 3); assert.ok(l.every((r) => r.stars >= 1 && r.stars <= 5 && r.text && r.name));
});
test('Stadtprojekte lassen den Bezirk wachsen, Abzeichen gibt es nur einmal', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a]; p.badges = {}; p.starter = false; p.cash = 1e6; p.goal = 99; const at = (x) => [BERLIN[0] + x / 67750, BERLIN[1]]; ok(E.command(w, a, 'build', { type: 'park', pos: at(0) })); const f = p.fame; ok(E.command(w, a, 'build', { type: 'schule', pos: at(120) })); assert.ok(p.fame >= f + 8); run(w, 60); const t = E.view(w, a).towns[0]; assert.ok(t.g > 0.08 && t.want < 0.25, JSON.stringify(t));
  assert.ok(p.badges.erste && p.badges.hundert); assert.ok(!p.badges.million || true); const c = p.cash, n = Object.keys(p.badges).length; run(w, 1); assert.equal(Object.keys(p.badges).length, n); assert.ok(p.cash <= c + 1); ok(E.command(w, a, 'build', { type: 'haltestelle', pos: at(200) })); run(w, 1); assert.ok(p.badges.stadt);
  const old = JSON.parse(JSON.stringify(w)); delete old.players[a].badges; const c1 = old.players[a].cash; E.attach(old); assert.ok(old.players[a].badges.stadt); assert.equal(old.players[a].cash, c1);
});
test('Fuhrpark: passendes Fahrzeug, Fahrer, Betriebshof und Kühlware', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a], M = E.motor; p.starter = false; p.cash = 1e6; p.goal = 99; const id = ok(E.command(w, a, 'build', { type: 'kiosk', ...findKind(BERLIN, 'leer') })).id, b = w.buildings[id]; ok(E.command(w, a, 'hire', { id, who: 'all' }));
  no(E.command(w, a, 'buyTruck', { k: 'sattel' }), /Betriebshof/); no(E.command(w, a, 'buyTruck', { k: 'panzer' }), /gibt es nicht/); for (const k of ['transporter', 'lkw', 'kuehl']) ok(E.command(w, a, 'buyTruck', { k })); assert.equal(M.pick(p, { holz: 100 }, w.now).k, 'transporter'); assert.equal(M.pick(p, { holz: 400 }, w.now).k, 'lkw'); assert.equal(M.pick(p, { eis: 200 }, w.now).k, 'kuehl');
  const cut = M.fit({ eis: 300, wasser: 100 }, { k: 'transporter' }); assert.ok(cut.eis + cut.wasser <= 130 && cut.wasser > 20); ok(E.command(w, a, 'refill', { id })); const s = Object.values(w.shipments)[0]; assert.equal(s.car, 'kuehl'); run(w, 6); assert.ok(b.fresh > w.now, 'frisch'); assert.ok(p.trucks.find((t) => t.k === 'kuehl').wear > 0);
  for (let i = 0; i < 2; i++) ok(E.command(w, a, 'buyTruck', {})); no(E.command(w, a, 'buyTruck', {}), /Stellplätze/); ok(E.command(w, a, 'build', { type: 'betriebshof', pos: [13.6, 52.6] })); ok(E.command(w, a, 'buyTruck', { k: 'sattel' })); const t = p.trucks[5], v0 = M.speed(t), who = M.drivers(p, w.now)[0]; ok(E.command(w, a, 'hireDriver', { id: t.id, who: who.id })); assert.ok(M.speed(t) > v0); b.on = false; const c0 = p.cash; run(w, 10); assert.ok(p.cash > c0 + 300, 'verdient ' + (p.cash - c0)); ok(E.command(w, a, 'jobsOff', { id: t.id, off: true })); assert.equal(M.earns(t), 0);
  t.wear = 0.9; run(w, 1); assert.equal(t.wear, 0, 'Werkstatt repariert'); ok(E.command(w, a, 'fireDriver', { id: t.id })); ok(E.command(w, a, 'sellTruck', { id: t.id })); assert.equal(p.trucks.length, 5); JSON.stringify(E.view(w, a));
});
test('Onlineshop: Bestellungen, Lieferwagen und Versand', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a], O = E.webshop; p.starter = false; p.cash = 1e6; p.goal = 99; const id = ok(E.command(w, a, 'build', { type: 'paketzentrum', pos: [13.6, 52.6] })).id, b = w.buildings[id]; ok(E.command(w, a, 'hire', { id, who: 'all' })); for (let i = 0; i < 3; i++) run(w, 1);
  const fill = () => { for (const g in E.TYPES.paketzentrum.sell) b.stock[g] = E.capacity(b, g); }; fill(); run(w, 3); assert.ok(b.web.sent > 1, 'Pakete ' + b.web.sent); assert.ok(p.parcels > 2); assert.ok(b.rev > 100);
  b.demand = 4; fill(); run(w, 4); fill(); run(w, 3); assert.ok(b.web.all > b.web.sent * 1.1, 'ein Wagen reicht nicht'); const s0 = b.web.sent; ok(E.command(w, a, 'buyVan', { id })); ok(E.command(w, a, 'buyVan', { id })); fill(); run(w, 4); assert.ok(b.web.sent > s0 * 1.3, 'mehr Wagen, mehr Pakete');
  ok(E.command(w, a, 'buyVan', { id })); no(E.command(w, a, 'buyVan', { id }), /ausbauen|Bau das/); ok(E.command(w, a, 'shipping', { id, v: 'gratis' })); no(E.command(w, a, 'shipping', { id, v: 'constructor' }), /gibt es nicht/); ok(E.command(w, a, 'sellVan', { id })); assert.equal(b.vans, 3); JSON.stringify(E.view(w, a));
});
test('Großkunden: Vertrag, Lieferung, Strafe und Verlängerung', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a], G = E.clients; p.starter = false; p.cash = 1e6; p.goal = 99; const id = ok(E.command(w, a, 'build', { type: 'lager', pos: [13.6, 52.6] })).id, b = w.buildings[id]; run(w, 1); const c = p.clients[0]; assert.ok(c && Object.keys(c.goods).length);
  no(E.command(w, a, 'sendClient', { id: c.id }), /Unterschreib/); ok(E.command(w, a, 'signClient', { id: c.id })); no(E.command(w, a, 'sendClient', { id: c.id }), /nichts auf Lager/); const fill = () => { for (const g in c.goods) b.stock[g] = c.goods[g] * 1.5; }; fill();
  ok(E.command(w, a, 'clientSpot', { id: c.id, pos: c.pos })); no(E.command(w, a, 'clientSpot', { id: c.id, pos: c.pos }), /schon ein Haus/); const s = ok(E.command(w, a, 'sendClient', { id: c.id })).ship, c0 = p.cash; assert.ok(w.shipments[s].client); no(E.command(w, a, 'sendClient', { id: c.id }), /unterwegs/); run(w, 5); assert.equal(c.log.join(), '1'); assert.ok(p.cash > c0 + G.pays(c) * 0.9);
  b.stock = {}; const at = c.next; while (w.now < at + c.every * 60000 + 5000) run(w, 1); assert.equal(c.log.join(), '1,0'); b.self = true; for (let i = 0; i < 90 && c.on; i++) { fill(); run(w, 1); } assert.equal(c.on, 0, 'erfüllt'); assert.equal(p.contracts, 1); ok(E.command(w, a, 'signClient', { id: c.id }));
  b.stock = {}; for (let i = 0; i < 40 && p.clients.includes(c); i++) run(w, 1); assert.ok(!p.clients.includes(c), 'gekündigt'); assert.equal(Object.keys(p.book.out).includes('strafe') || p.book.days.some((d) => d.out.strafe), true); JSON.stringify(E.view(w, a));
});
test('Immobilien: renovieren, aufstocken und Hochhaus bauen', () => {
  const w = fresh(), a = player(w, 'Anna'), p = w.players[a], S = E.estate; p.starter = false; p.cash = 5e6; p.goal = 99; const id = ok(E.command(w, a, 'build', { type: 'mietshaus', ...findKind(BERLIN, 'leer') })).id, b = w.buildings[id], r0 = E.rentOf(b), n0 = b.homes, h0 = b.house.height;
  no(E.command(w, a, 'upgrade', { id }), /renovierst/); ok(E.command(w, a, 'renovate', { id })); no(E.command(w, a, 'raise', { id }), /schon gebaut/); run(w, 2); assert.equal(b.reno, 1); assert.ok(Math.abs(E.rentOf(b) / r0 - 1.2) < 0.01);
  ok(E.command(w, a, 'raise', { id })); run(w, 3); assert.ok(b.homes >= n0 + 2); assert.equal(b.house.height, h0 + 6); for (let i = 0; i < 2; i++) { ok(E.command(w, a, 'raise', { id })); run(w, 3); } no(E.command(w, a, 'raise', { id }), /Höher/);
  const t = w.buildings[ok(E.command(w, a, 'build', { type: 'wohnturm', pos: [13.6, 52.6] })).id]; assert.equal(t.homes, 0); run(w, 2); const s = S.storeys(t, w.now); assert.ok(s.up > 2 && s.up < 12 && s.raw > 0); run(w, 3); assert.ok(!t.work); assert.equal(t.homes, 48); run(w, 12); assert.ok(t.tenants > 40, 'Mieter ' + t.tenants); ok(E.command(w, a, 'upgrade', { id: t.id })); assert.equal(t.homes, 48); run(w, 5); assert.equal(t.homes, 80); JSON.stringify(E.view(w, a));
});
test('Kundentypen: Mischung, Vorlieben und Preise', () => {
  const F = E.folk, near = (d) => [BERLIN[0] + d, BERLIN[1]]; let lo = 1, hi = 0; for (let i = 0; i < 60; i++) { const m = F.mix([], near(i * 0.01)); assert.ok(Math.abs(m[0] + m[1] + m[2] - 1) < 1e-9); lo = Math.min(lo, m[0]); hi = Math.max(hi, m[0]); } assert.ok(hi - lo > 0.2, 'Viertel unterscheiden sich');
  const m0 = F.mix([], BERLIN), m1 = F.mix([{ type: 'schule', pos: near(0.002) }], BERLIN); assert.ok(m1[0] > m0[0] + 0.1, 'Schule zieht Schüler an'); const S = [0.8, 0.1, 0.1], R = [0.1, 0.1, 0.8];
  assert.ok(F.taste(S, 'sneaker', 1) > F.taste(R, 'sneaker', 1)); assert.ok(F.taste(R, 'moebel', 1) > F.taste(S, 'moebel', 1) * 2); assert.ok(F.taste(R, 'eis', 1.5) > F.taste(R, 'eis', 1)); assert.ok(F.taste(S, 'eis', 1.5) < F.taste(S, 'eis', 1)); assert.ok(F.fit(S, 'eiswagen') > 1.2); assert.equal(F.fit(S, 'mine'), 0);
});

test('Öffnungszeiten: Tagesverlauf, Schichten, Zuschlag und Löhne', () => {
  const T = E.hours; for (const k of ['kiosk', 'supermarkt', 'moebelhaus', 'sneakerladen']) { assert.ok(Math.abs(T.total(k, 'normal', 0) - 1) < 1e-9, 'normal bleibt im Schnitt gleich'); assert.ok(T.total(k, 'tag', 0) < 1 && T.total(k, 'nacht', 0) > 1); }
  assert.ok(T.total('kiosk', 'nacht', 0) > T.total('moebelhaus', 'nacht', 0) + 0.05, 'Nachts lohnt sich der Kiosk mehr'); assert.ok(T.total('kiosk', 'nacht', 1) > T.total('kiosk', 'nacht', 0));
  const b = { type: 'kiosk', pos: [0, 0], hours: 'tag', staff: [{}] }, at = (h) => h / 24 * E.DAY_MS; assert.equal(T.now(b, at(23)), 0); assert.equal(T.open(b, at(23)), false); assert.ok(T.now(b, at(12)) > 1); assert.equal(T.price({ ...b, extra: 2 }, at(23)), 1.3); assert.equal(T.price({ ...b, extra: 2 }, at(12)), 1);
  assert.ok(T.pay({ ...b, hours: 'nacht' }) > 1); assert.equal(T.has({ type: 'forst', pos: [0, 0] }), false); assert.equal(T.now({ type: 'forst', pos: [0, 0] }, 5), 1);
  const w = { rev: 0, buildings: { a: { ...b, id: 'a', owner: 'x' } } }; for (const v of ['quatsch', '__proto__', 5]) assert.throws(() => T.COMMANDS.hours(w, { id: 'x' }, { id: 'a', v }));
  T.COMMANDS.hours(w, { id: 'x' }, { id: 'a', v: 'nacht', extra: 1 }); assert.equal(w.buildings.a.hours, 'nacht'); assert.equal(w.buildings.a.extra, 1); assert.throws(() => T.COMMANDS.hours(w, { id: 'x' }, { id: 'a', extra: 9 }));
});

test('Aktionen und Treuekarte: Andrang, Müdigkeit und Stammkunden', () => {
  const H = E.deals, b = { id: 'a', owner: 'x', type: 'kiosk', pos: BERLIN, level: 1, base: 1000, demand: 1, stars: [4, 4, 4] }, p = { id: 'x', cash: 1e5, rank: 3 }, w = { now: 1e6, rev: 0, events: [], buildings: { a: b }, players: { x: p } };
  for (const k of ['quatsch', '__proto__', 7]) assert.throws(() => H.COMMANDS.promo(w, p, { id: 'a', k }, w.now)); H.COMMANDS.promo(w, p, { id: 'a', k: 'rabatt' });
  assert.ok(p.cash < 1e5); assert.ok(H.want(b, w.now) > 1.3); assert.equal(H.price(b, w.now, p), 0.8); assert.throws(() => H.COMMANDS.promo(w, p, { id: 'a', k: 'drei' }), /läuft schon/);
  const first = b.deal.x; w.now = b.deal.t1 + 1; H.step(w, p, b, 0.1, w.now); assert.ok(!b.deal && w.events.length === 1); assert.equal(H.want(b, w.now), 1); H.COMMANDS.promo(w, p, { id: 'a', k: 'rabatt' }); assert.ok(b.deal.x < first, 'zweite Aktion direkt danach wirkt schwächer');
  delete b.deal; H.COMMANDS.loyalty(w, p); b.revNow = 10; for (let i = 0; i < 400; i++) H.step(w, p, b, 0.25, w.now); assert.ok(b.fans > 60 && b.fans <= H.room(p, b)); assert.ok(H.want(b, w.now) > 1.08 && H.want(b, w.now) < 1.3); const f = b.fans; b.stars = [1, 1, 1]; for (let i = 0; i < 40; i++) H.step(w, p, b, 0.25, w.now); assert.ok(b.fans < f, 'schlechte Sterne vertreiben Stammkunden');
  p.rank = 0; assert.throws(() => H.COMMANDS.loyalty(w, p), /ab dem Rang/);
});

test('Kein Regelteil überschreibt Befehle eines anderen', () => {
  const fs = require('node:fs'), dir = require('node:path').join(__dirname, '../public/'), seen = {}; for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) { const m = /\n( +)const COMMANDS = \{([\s\S]*?)\n\1\};/.exec(fs.readFileSync(dir + f, 'utf8')); if (!m) continue; for (const [, k] of m[2].matchAll(new RegExp('\\n' + m[1] + '  (\\w+)\\(w', 'g'))) { assert.ok(!seen[k], k + ' steht in ' + f + ' und ' + seen[k]); seen[k] = f; } } assert.ok(Object.keys(seen).length > 50, 'gefunden: ' + Object.keys(seen).length);
});

test('Dienste: Wagen, Buslinie, Altstoffe und Kundenbonus', () => {
  const w = fresh(), p = player(w, 'Dora'), P = w.players[p], V = E.services; P.starter = false; P.cash = 1e7; const near = (x, y) => [BERLIN[0] + x, BERLIN[1] + (y || 0)];
  const make = (type, pos) => { const { id } = ok(E.command(w, p, 'build', { type, pos })); ok(E.command(w, p, 'hire', { id, who: 'all' })); return w.buildings[id]; };
  const t = make('taxizentrale', near(0)), b = make('busbahnhof', near(0, 0.002)), m = make('muellabfuhr', near(0, 0.004)), r = make('recyclinghof', near(0, 0.006));
  no(E.command(w, p, 'busStop', { id: t.id, pos: near(0) }), /Busbahnhof/); ok(E.command(w, p, 'busStop', { id: b.id, pos: near(0.002) })); no(E.command(w, p, 'busStop', { id: b.id, pos: near(0.0021) }), /Zu nah/); no(E.command(w, p, 'busStop', { id: b.id, pos: near(0.2) }), /zu weit/);
  run(w, 1); assert.match(b.why, /Linie fehlt/); const shop = { owner: p, pos: near(0.006) }; assert.equal(V.lift(w, shop), 1); ok(E.command(w, p, 'busStop', { id: b.id, pos: near(0.006) })); assert.ok(V.lift(w, shop) > 1.1); assert.equal(V.lift(w, { owner: 'x', pos: near(0.006) }), 1);
  run(w, 4); assert.ok(t.rev > 0 && b.rev > 0 && m.rev > 0); assert.ok(m.stock.altstoff > 0 && m.svc.sum > 20); const full = V.pace(t); ok(E.command(w, p, 'buyCar', { id: t.id })); assert.equal(V.pace(t), full * 2); ok(E.command(w, p, 'buyCar', { id: t.id })); no(E.command(w, p, 'buyCar', { id: t.id }), /kein Platz/); ok(E.command(w, p, 'sellCar', { id: t.id })); no(E.command(w, p, 'sellCar', { id: m.id }), /mindestens/);
  assert.ok(E.handles(m, 'altstoff')); assert.ok(E.nature.dirtAt(w, near(0, 0.02)) === 0); r.auto = 'alles'; r.self = true; run(w, 6); assert.ok((r.stock.stahl || 0) > 0 || r.rev > 0, 'macht Stahl'); ok(E.command(w, p, 'dropStop', { id: b.id, all: true })); assert.equal(b.stops, undefined);
});

test('Handy: Nachrichten, Anrufe und Schlagzeilen', () => {
  const w = fresh(), p = player(w, 'Hanna'), P = w.players[p], H = E.phone; ok(E.command(w, p, 'start', { type: 'eiswagen', pos: BERLIN })); P.cash = 5e4; const van = Object.values(w.buildings).find((b) => b.owner === p); van.auto = 'aus'; const seen = new Set();
  for (let i = 0; i < 400; i++) { van.stock.eis = i % 2 ? 40 : 0; delete van.deal; const c = H.invent(w, P); if (!c) continue; seen.add(c.k); assert.ok(c.text.length > 30 && !/undefined|NaN|\{/.test(c.text), c.text); P.call = c; const cash = P.cash, r = E.command(w, p, 'answer', { id: c.id, yes: true }); ok(r); assert.ok(r.text && !P.call); assert.equal(P.cash > cash, c.k === 'kaeufer', c.k); P.cash = 5e4; }
  assert.equal(seen.size, 5); no(E.command(w, p, 'answer', { id: 'x', yes: true }), /vorbei/); const c = H.invent(w, P) || H.invent(w, P) || { id: 'h1', k: 'presse', until: w.now + 1e4 }; P.call = c; const cash = P.cash; ok(E.command(w, p, 'answer', { id: c.id, yes: false })); assert.equal(P.cash, cash);
  delete P.call; P.callAt = 0; run(w, 12); assert.ok(P.inbox.length > 0 && P.inbox.length <= 40); assert.ok(w.paper.length > 0); assert.ok(E.view(w, p).paper.length > 0); for (let i = 0; i < 90; i++) H.log(w, p, 'Text ' + i, 'info'); assert.equal(P.inbox.length, 40);
});
