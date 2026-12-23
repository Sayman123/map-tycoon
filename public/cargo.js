/* Lieferungen: sucht Plätze für Großlager, rechnet Wege über echte Straßen und lässt die LKW fahren.
   Wann Ware spätestens ankommt, bestimmt der Spielserver. Sieht man den eigenen LKW fahren, meldet das Spiel,
   dass er noch unterwegs ist, und bucht die Ware Kiste für Kiste, während sie ausgeladen wird. */
'use strict';
const Cargo = (() => {
  const E = Engine, { hex } = Models, CAR = (k) => Object.assign({ kind: 'lkw' }, Rigs.SIZE[k] || Rigs.SIZE.lkw), at = (l, s) => Traffic.at(l, s, [0, 0, 0, 0]);
  let map, act = null, world = null, me = null, ships = [], stamp = 0, colors = {}, logos = {};
  const tiles = new Map(), trucks = new Map(), asked = new Set(); let nets = [];

  // ---------- Kartenteile merken ----------
  const merc = (p) => { const s = Math.sin(p[1] * Math.PI / 180); return [p[0] / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
  const tileOf = (p) => { const m = merc(p); return Math.floor(m[0] * 16384) + '/' + Math.floor(m[1] * 16384); };
  /** Liest Straßen, Häuser und Flächen neuer Kartenteile ein (Koordinaten: Mercator 0 bis 1). */
  function read() {
    if (!map || map.getZoom() < 14 || !map.isSourceLoaded('osm')) return; const fresh = new Map();
    const each = (layer, f) => { for (const x of map.querySourceFeatures('osm', { sourceLayer: layer })) { if (x._z !== 14) continue; const k = x._x + '/' + x._y; if (tiles.has(k)) continue; if (!fresh.has(k)) fresh.set(k, { x: x._x, y: x._y, lines: [], rails: [], houses: [], areas: [], water: [] }); f(x, fresh.get(k)); } };
    const polys = (g) => (g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []).map((p) => p[0].map(merc)), strings = (g) => (g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : []).map((l) => l.map(merc));
    each('transportation', (f, t) => {
      const P = f.properties; let k = P.class; const rail = k === 'rail' || k === 'transit'; if (P.brunnel === 'tunnel' || /^(platform|steps|corridor|cycleway)$/.test(P.subclass)) return; if (k === 'path' && P.subclass === 'pedestrian') k = 'pedestrian'; if (!rail && !Traffic.ROADS[k]) return; const n = 16384;
      for (const l of strings(f.geometry)) for (const pts of Life.clip(l, t.x / n, t.y / n, (t.x + 1) / n, (t.y + 1) / n)) if (pts.length > 1) (rail ? t.rails : t.lines).push({ pts, cls: rail ? 'service' : k, train: rail && !P.service && /^(rail|light_rail)$/.test(P.subclass || 'rail'), oneway: P.oneway || 0, level: (P.brunnel || '') + (P.layer || 0) });
    });
    if (!fresh.size) return;
    each('building', (f, t) => t.houses.push(...polys(f.geometry))); each('water', (f, t) => t.water.push(...polys(f.geometry))); each('waterway', (f, t) => { for (const pts of strings(f.geometry)) t.rails.push({ pts, cls: 'service' }); });
    for (const l of ['landuse', 'landcover', 'park']) each(l, (f, t) => { for (const ring of polys(f.geometry)) t.areas.push({ c: l === 'park' ? 'park' : f.properties.class, ring }); });
    for (const [k, t] of fresh) tiles.set(k, t); while (tiles.size > 60) tiles.delete(tiles.keys().next().value); nets = []; asked.clear();
  }
  const localLines = (list) => list.map((l) => ({ pts: l.pts.map((p) => Life.merc(p[0], p[1])), cls: l.cls, oneway: l.oneway, level: l.level }));
  const around = (p, km) => { const s = new Set(); for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) s.add(tileOf([p[0] + x * km / (111.32 * Math.cos(p[1] * Math.PI / 180)), p[1] + y * km / 110.54])); return [...s].map((k) => tiles.get(k)).filter(Boolean); };

  /** Alle Straßen im Umkreis R um einen Punkt, für den Verkehr. null, solange die Karte dort noch lädt. */
  function roads(c, R) {
    read(); if (!tiles.has(tileOf(c))) return null; const m = Life.local(c), out = [];
    for (const t of around(c, R / 1000)) for (const l of t.lines) { const pts = l.pts.map((p) => Life.merc(p[0], p[1])); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } if (x0 < m[0] + R && x1 > m[0] - R && y0 < m[1] + R && y1 > m[1] - R) out.push({ pts, cls: l.cls, oneway: l.oneway, level: l.level }); }
    return out;
  }
  /** Gleise in der Umgebung, für die Züge. */
  const rails = (c, R) => localLines(around(c, R / 1000).flatMap((t) => t.rails.filter((l) => l.train)));
  const edge = (p) => [[4, 0], [-4, 0], [0, 4], [0, -4]].some((d) => !tiles.has(tileOf(Life.lngLat(p[0] + d[0], p[1] + d[1]))));
  const near = (c, R) => around(c, R / 1000).length;

  // ---------- Plätze für Großlager ----------
  const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const LIKE = { industrial: -350, commercial: -200, retail: -100, railway: -100, residential: 60, park: 500, cemetery: 2000, pitch: 900, stadium: 1500, school: 700, hospital: 900, wood: 250, playground: 1500, military: 900 };
  const HOME = { residential: -500, industrial: 400, commercial: 0, retail: 0, railway: 400 };
  /** o: want = Entfernung in m, min, max, ks = Größen, W und H = halbe Maße, like = beliebte Gegenden */
  function findSpot(o, shop, taken) {
    const list = around(shop, 1.2), here = Life.local(shop), want = o.want, LIKES = Object.assign({}, LIKE, o.like); if (!list.some((t) => t.lines.length)) return null;
    const box = (ring) => { const r = ring.map((p) => Life.merc(p[0], p[1])); let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const p of r) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); e = Math.max(e, p[1]); } return { r, a, b, c, e }; };
    const solid = list.flatMap((t) => t.houses.concat(t.water)).map(box), areas = list.flatMap((t) => t.areas.filter((x) => LIKES[x.c]).map((x) => Object.assign(box(x.ring), { v: LIKES[x.c] }))), lines = localLines(list.flatMap((t) => t.lines.filter((l) => l.cls !== 'path'))), onRoad = Traffic.strips(lines.concat(localLines(list.flatMap((t) => t.rails))), 1.2), C = [];
    const hit = (p, l) => l.filter((q) => p[0] > q.a && p[0] < q.c && p[1] > q.b && p[1] < q.e && inside(p, q.r));
    for (const l of lines) {
      if (!/^(minor|tertiary|secondary|primary|service)$/.test(l.cls)) continue; if (l.cls === 'service') continue; const t = { pts: l.pts, cum: Traffic.measure(l.pts) }, len = t.cum[t.cum.length - 1]; if (len < 30) continue;
      for (let s = 15; s < len - 14; s += 22) { const q = at(t, s), e = Math.hypot(q[0] - here[0], q[1] - here[1]); if (e < o.min || e > o.max) continue; for (const side of [1, -1]) C.push({ q, nx: q[3] * side, ny: -q[2] * side, half: Traffic.width(l) / 2, v: Math.abs(e - want) }); }
    }
    for (const c of C) { const p = [c.q[0] + c.nx * 25, c.q[1] + c.ny * 25]; for (const a of hit(p, areas)) c.v += a.v; } C.sort((a, b) => a.v - b.v);
    for (const k of o.ks) for (const c of C) {
      if (k < 1 && c.v > 900) break; const w = o.W * k, h = o.H * k, off = c.half + Traffic.WALKWAY + 0.6 + h, x = c.q[0] + c.nx * off, y = c.q[1] + c.ny * off; if (taken.some((p) => Math.hypot(p[0] - x, p[1] - y) < (o.gap || 45 * k + 45))) continue;
      let ok = true; const pts = []; for (let i = -4; i <= 4 && ok; i++) for (let j = -3; j <= 3; j++) { const u = i / 4 * w, v = j / 3 * h, p = [x + c.q[2] * u + c.nx * v, y + c.q[3] * u + c.ny * v]; if (onRoad(p) || hit(p, solid).length) { ok = false; break; } pts.push(p); }
      if (!ok) continue; const inBox = (p) => { const a = p[0] - x, b = p[1] - y; return Math.abs(a * c.q[2] + b * c.q[3]) < w && Math.abs(a * c.nx + b * c.ny) < h; };
      if (solid.some((q) => q.a < x + 40 && q.c > x - 40 && q.b < y + 40 && q.e > y - 40 && q.r.some(inBox))) continue; const pos = Life.lngLat(x, y); if (pts.some((p) => !tiles.has(tileOf(Life.lngLat(p[0], p[1]))))) continue;
      return { pos, yaw: Math.atan2(c.nx, -c.ny), k };
    }
    return null;
  }
  /** Häuser, Wasser, Straßen und Gleise rund um einen Ort, in Metern von diesem Ort aus. Für die Vorschau beim Bauen. */
  let plain = { key: '' };
  function ground(pos, R) {
    const m = merc(pos), k = 1 / (40075016.7 * Math.cos(pos[1] * Math.PI / 180)), S = 90 * k, key = [Math.floor(m[0] / S), Math.floor(m[1] / S), tiles.size, Math.ceil(R / 20)].join();
    if (plain.key !== key) {                 // Vorauswahl für ein Feld von 90 m, solange sich die Maus darin bewegt
      const reach = (R + 20) * k, x0 = Math.floor(m[0] / S) * S - reach, x1 = x0 + S + 2 * reach, y0 = Math.floor(m[1] / S) * S - reach, y1 = y0 + S + 2 * reach, near = around(pos, 0.25), box = (pts) => { let a = 9, b = 9, c = -9, e = -9; for (const p of pts) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > e) e = p[1]; } return a < x1 && c > x0 && b < y1 && e > y0; };
      plain = { key, solid: near.flatMap((t) => t.houses.filter(box).map((r) => ['haus', r]).concat(t.water.filter(box).map((r) => ['wasser', r]))), lines: near.flatMap((t) => t.lines.filter((l) => l.cls !== 'path' && l.cls !== 'pedestrian' && !/^tunnel/.test(l.level)).map((l) => ['strasse', l, Traffic.width(l) / 2]).concat(t.rails.map((l) => [l.train ? 'gleis' : 'bach', l, 1.8]))).filter((l) => box(l[1].pts)) };
    }
    const go = (list) => { const r = list.map((p) => [(p[0] - m[0]) / k, (m[1] - p[1]) / k]), o = { a: 1e9, b: 1e9, c: -1e9, e: -1e9 }; for (const p of r) { o.a = Math.min(o.a, p[0]); o.b = Math.min(o.b, p[1]); o.c = Math.max(o.c, p[0]); o.e = Math.max(o.e, p[1]); } return [r, o]; };
    return { solid: plain.solid.map(([kind, r]) => { const [q, o] = go(r); return Object.assign(o, { kind, r: q }); }), lines: plain.lines.map(([kind, l, half]) => { const [q, o] = go(l.pts); return Object.assign(o, { kind, pts: q, half }); }) };
  }
  let looking = false, towns = [];
  async function settle() {
    if (looking || !world || !Life.anchor || !act) return; const mineB = world.buildings.filter((b) => b.owner === me && E.needsGoods(E.TYPES[b.type]) && tiles.has(tileOf(b.pos)));
    for (const b of mineB) for (const { d } of E.depotsNear(world.depots || [], b.pos)) {
      if (d.set || asked.has(d.id) || E.distKm(b.pos, [Life.anchor.c.lng, Life.anchor.c.lat]) > 3) continue; asked.add(d.id);
      const taken = world.depots.filter((o) => o.set).concat(world.buildings).filter((o) => Math.abs(o.pos[1] - b.pos[1]) < 0.03).map((o) => Life.local(o.pos)), spot = findSpot({ want: E.DEPOTS[d.n].near * 1000, min: 110, max: 1700, ks: [1, 0.8, 0.62, 0.48], W: 29, H: 21 }, b.pos, taken);
      if (spot) { looking = true; try { await act('depotSpot', { id: d.id, pos: spot.pos, yaw: spot.yaw, k: spot.k }); } finally { looking = false; } return; }
    }
    for (const c of world.clients || []) {   // Großkunden ziehen in ein echtes Haus, am liebsten in ein öffentliches
      if (c.set || asked.has(c.id) || !tiles.has(tileOf(c.pos)) || E.distKm(c.pos, [Life.anchor.c.lng, Life.anchor.c.lat]) > 3) continue; const spot = office(c); if (!spot) continue; asked.add(c.id); looking = true; try { await act('clientSpot', { id: c.id, pos: spot }); } finally { looking = false; } return;
    }
    for (const t of towns) {                 // ein gut versorgter Bezirk bekommt neue Wohnhäuser
      if (t.room < 1 || asked.has(t.k) || !tiles.has(tileOf(t.pos)) || E.distKm(t.pos, [Life.anchor.c.lng, Life.anchor.c.lat]) > 3) continue; asked.add(t.k);
      const near = (o) => Math.abs(o.pos[1] - t.pos[1]) < 0.03 && Math.abs(o.pos[0] - t.pos[0]) < 0.06, all = world.buildings.filter((b) => !b.house), units = world.buildings.flatMap((b) => (b.units || []).map((u) => ({ pos: [u[1], u[2]] })).concat((b.poles || []).map((p) => ({ pos: p }))));
      const big = all.concat((world.depots || []).filter((o) => o.set)).filter(near).flatMap((o) => { const [w, d] = o.type ? E.spaceOf(o.type, o.level) : [29, 21], p = Life.local(o.pos), l = [p]; for (let x = -w; x <= w; x += 24) for (let y = -d; y <= d; y += 24) l.push([p[0] + x, p[1] + y]); return l; });
      const spot = findSpot({ want: 260, min: 45, max: 900, ks: [1], W: 14.5, H: 10.5, gap: 31, like: HOME }, t.pos, big.concat(units.concat(world.homes || []).filter(near).map((o) => Life.local(o.pos))));
      if (spot) { looking = true; try { const r = await act('townSpot', { k: t.k, pos: spot.pos, yaw: spot.yaw + Math.PI }); if (r && r.ok) { asked.delete(t.k); if (GameMap.map.getZoom() > 14) GameMap.pop(spot.pos, 'Neues Wohnhaus'); } } finally { looking = false; } return; }
    }
  }

  /** Eingang eines passenden Hauses: die Mitte der Wand, die der Straße am nächsten ist. */
  function office(c) {
    const me0 = Life.local(c.pos), size = (r) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(s / 2); }, lines = localLines(around(c.pos, 0.5).flatMap((t) => t.lines.filter((l) => l.cls !== 'path' && Traffic.DRIVE[l.cls]))); if (!lines.length) return null;
    const list = GameMap.housesNear(c.pos, 0.45).filter((h) => h.lit > 0 && h.lit < 0.4 && !h.base).map((h) => { const r = h.ring.map((p) => Life.local(p)), a = size(r); return { r, v: Math.hypot(r[0][0] - me0[0], r[0][1] - me0[1]) + (h.lit < 0.2 ? 0 : 150) + (a < 350 ? 600 : a > 6000 ? 400 : 0) }; }).sort((x, y) => x.v - y.v).slice(0, 5);
    for (const h of list) { let best = null, d = 45; for (let i = 0; i < h.r.length - 1; i++) { const m = [(h.r[i][0] + h.r[i + 1][0]) / 2, (h.r[i][1] + h.r[i + 1][1]) / 2]; if (Math.hypot(h.r[i][0] - h.r[i + 1][0], h.r[i][1] - h.r[i + 1][1]) < 4) continue; for (const l of lines) for (let k = 0; k < l.pts.length - 1; k++) { const a = l.pts[k], b = l.pts[k + 1], x = b[0] - a[0], y = b[1] - a[1], u = Math.max(0, Math.min(1, ((m[0] - a[0]) * x + (m[1] - a[1]) * y) / (x * x + y * y || 1))), px = a[0] + x * u, py = a[1] + y * u, e = Math.hypot(m[0] - px, m[1] - py); if (e < d) { d = e; const n = e || 1; best = [m[0] + (px - m[0]) / n * 0.6, m[1] + (py - m[1]) / n * 0.6]; } } } if (best) return Life.lngLat(best[0], best[1]); }
    return null;
  }

  /** Rivalen eröffnen nur in echten Geschäftshäusern. Der Spielserver plant, die Karte sucht das Haus. */
  let plan0 = null, tries = 0;
  async function rival(p) {
    if (!p || looking || !Life.anchor || !act || !tiles.has(tileOf(p.near)) || map.isMoving()) return; if (plan0 !== p.id) { plan0 = p.id; tries = 0; }
    const l = GameMap.freeShops(p.near, 1.1); if (l === null) return; let r = { none: true }; if (l.length) { const h = l[Math.min(l.length - 1, Math.floor(Math.random() * 6))]; r = { pos: h.pos, house: h.house }; } else if (tries++ < 4) return;
    looking = true; try { await act('rivalSpot', Object.assign({ id: p.id }, r)); } finally { looking = false; }
  }

  // ---------- Wege ----------
  /** Straßennetz rund um zwei Punkte, wird für weitere Lieferungen wiederverwendet. */
  function net(a, b) {
    const old = nets.find((n) => n.has(a) && n.has(b)); if (old) return old.lanes; const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R = E.distKm(a, b) / 2 + 0.5, list = around(mid, R), m = Life.local(mid), far = R * 1000;
    const lines = localLines(list.flatMap((t) => t.lines)).filter((l) => Traffic.DRIVE[l.cls] && l.pts.some((p) => Math.abs(p[0] - m[0]) < far && Math.abs(p[1] - m[1]) < far)); if (!lines.length) return null;
    const lanes = Traffic.lanes(Traffic.network(lines, 22)); nets.push({ lanes, has: (p) => { const q = Life.local(p); return Math.abs(q[0] - m[0]) < far * 0.8 && Math.abs(q[1] - m[1]) < far * 0.8; } }); if (nets.length > 4) nets.shift(); return lanes;
  }
  const depotAt = (pos) => (world.depots || []).find((d) => d.set && Math.abs(d.pos[1] - pos[1]) < 1e-5 && Math.abs(d.pos[0] - pos[0]) < 1e-5);
  /** Tor des Lagers und Fahrt über den Hof, sonst die Ladentür. */
  function gate(pos, dest) {
    const d = depotAt(pos), p = Life.local(pos); if (!d) return { at: (dest && Life.door(dest)) || p, yard: null }; const s = Math.sin(d.yaw), c = Math.cos(d.yaw), q = (x, y) => [p[0] + (x * c - y * s) * d.k, p[1] + (x * s + y * c) * d.k];
    return { at: q(2.5, 23), yard: [q(2.5, 5), q(2.5, 12), q(2.5, 17), q(3, 20.5)] };
  }
  function path(from, to, dest) {
    if (!Life.anchor || !tiles.has(tileOf(from)) || !tiles.has(tileOf(to))) return null; const l = net(from, to), goal = gate(to, dest), w = l && Traffic.route(l, gate(from).at, goal.at); if (!w || goal.yard) return w;
    const e = at(w, w.len), p = [goal.at[0] + e[2] * 13.5, goal.at[1] + e[3] * 13.5], far = Traffic.route(l, gate(from).at, p); return far && far.len > w.len + 2 && far.len < w.len + 19 ? far : w;   // ein Stück weiter halten: das Heck steht dann an der Tür
  }

  // ---------- LKW ----------
  const now = () => stamp + (performance.now() - read.at || 0);
  function setShips(list, time) {
    ships = list; stamp = time; read.at = performance.now(); const live = new Set();
    for (const s of list) { if (!s.road) continue; live.add(s.id); let t = trucks.get(s.id); if (!t) { const d = (world.depots || []).find((x) => x.id === s.depot); trucks.set(s.id, t = { id: s.id, mode: 'los', kind: s.car || 'lkw', hgv: CAR(s.car), s: -1, car: null, hold: 0, color: hex(s.own || !d ? colors[s.owner] || '#d93a26' : E.DEPOTS[d.n].color), logo: s.own || !d ? logos[s.owner] : 'warehouse', z: 0 }); } t.ship = s; }
    for (const t of trucks.values()) if (!live.has(t.id) && !t.done) { t.done = true; if (t.mode === 'los' || t.mode === 'hof') { drop(t); if (!t.way) trucks.delete(t.id); } }
  }
  function drop(t) { const S = Life.sim; if (t.car) { const c = t.car; t.car = null; if (!c.there) { c.dead = true; const i = S.cars.indexOf(c); if (i >= 0) { S.cars.splice(i, 1); S.drop(c); } } } const i = S.parked.indexOf(t.stand); if (i >= 0) S.parked.splice(i, 1); t.stand = null; }
  function moved() { nets = []; for (const t of trucks.values()) { t.car = null; t.stand = null; t.way = null; t.retry = 0; } Courier.moved(); Rides.moved(); }
  function plan(t, from, to, dest) { if (t.retry > performance.now()) return false; t.retry = performance.now() + 2500; t.way = path(from, to, dest); if (!t.way) return false; const q = at(t.way, 0), g = gate(from); t.yard = g.yard && line([...g.yard, [(g.yard[3][0] + q[0]) / 2 + q[2] * 1.5, (g.yard[3][1] + q[1]) / 2 + q[3] * 1.5], [q[0] + q[2] * 5, q[1] + q[3] * 5]]); if (GameMap.reroute) GameMap.reroute(); return true; }
  const line = (pts) => { const cum = Traffic.measure(pts); return { pts, cum, len: cum[cum.length - 1] }; };
  function progress(t) { t.s = Math.max(t.s, t.car.prog); }
  function set(t, q, dx, dy) { t.x = q[0]; t.y = q[1]; t.yaw = Math.atan2(-dx, dy); t.dx = dx; t.dy = dy; }
  function follow(t, l, s) { const f = at(l, Math.min(l.len, s)), b = at(l, Math.max(0, Math.min(l.len, s) - 6)), x = f[0] - b[0], y = f[1] - b[1], n = Math.hypot(x, y) || 1, dx = n > 1 ? x / n : f[2], dy = n > 1 ? y / n : f[3]; set(t, [f[0] - dx * t.hgv.L / 2, f[1] - dy * t.hgv.L / 2], dx, dy); }
  function drive(t, dt, live, v) {
    const S = Life.sim, w = t.way; t.hold -= dt;
    if (t.car) {
      const c = t.car; progress(t);
      if (c.there) { t.car = null; t.s = w.len; return true; } if (c.dead || !S.cars.includes(c)) { t.car = null; t.hold = 1.5; }
      else { const left = c.on.key === w.goal ? w.stop - c.s : 1e3, side = w.side * Math.max(0, Math.min(1, 1 - (left - 2) / 16)), out = w.side * Math.max(0, 1 - t.s / 14) * (t.yard ? 0 : 1), o = Math.max(side, out); set(t, [c.x + c.dy * o, c.y - c.dx * o], c.dx, c.dy);
        if (c.off > 22) { const to = t.mode === 'heim' ? t.ship.from : t.ship.to, l = net(t.ship.from, t.ship.to), way = l && Traffic.route(l, [c.fx + c.dy, c.fy - c.dx], gate(to, t.mode === 'heim' ? 0 : t.ship.dest).at); c.off = 0; if (way) { t.way = way; t.s = 0; c.job = way; c.prog = 0; c.next = c.go ? c.next : null; GameMap.reroute(); } }
        return false;
      }
    }
    if (t.s >= w.len - 0.5) { t.s = w.len; return true; }
    const q = at(w, t.s), near = live && S.lanes.length && Math.hypot(q[0] - S.mid[0], q[1] - S.mid[1]) < S.R * 0.86;
    if (near && t.hold <= 0) { const c = S.addTruck(Object.assign({}, t.hgv), [q[0], q[1]], [q[2], q[3]], w, t.s); if (c) { c.v = Math.min(6, v); t.car = c; t.wait = 0; follow(t, w, t.s); return false; } t.wait = (t.wait || 0) + dt; if (t.wait < 12) { follow(t, w, t.s); return false; } }
    t.s = Math.min(w.len, t.s + v * dt); follow(t, w, t.s); return false;
  }
  /** Meldet dem Spielserver, dass der eigene LKW noch braucht, sonst wäre die Ware vor ihm da. */
  function late(t, T) { if (t.done || t.ship.owner !== me || t.ship.t1 - T > 12000 || t.told > performance.now()) return; t.told = performance.now() + 4000; act('truck', { id: t.id, ms: 25000 }); }
  const CRATES = 6;
  /** Ausladen: Zwei Leute tragen Kisten vom Heck zur Ladentür. Mit jeder Kiste füllt sich das Lager. */
  function unload(t, dt) {
    if (!t.job) {
      const s = t.ship, p = Life.local(s.to), door = Life.door(s.dest) || p, rear = [t.x - t.dx * (t.hgv.L / 2 + 1), t.y - t.dy * (t.hgv.L / 2 + 1)], o = Life.out(s.dest) || [0, 0], pts = [rear, [door[0] + o[0] * 3.6, door[1] + o[1] * 3.6], [door[0], door[1]]], w = line(pts);
      t.job = { way: w, T: Math.max(1.8, Math.min(5.5, w.len / 2.1)), in: 0, age: -1.2 };
    }
    const j = t.job; j.age += dt; const n = Math.max(0, Math.min(CRATES, [0, 1].reduce((k, i) => k + Math.max(0, Math.floor((j.age - i * j.T - j.T) / (2 * j.T)) + 1), 0)));
    if (n > j.in) { j.in = n; if (t.ship.owner === me) { if (!t.done) act('truck', { id: t.id, part: n / CRATES }); GameMap.pop(Life.lngLat(...j.way.pts[2]), '+' + Math.round(t.sum / CRATES * n - Math.round(t.sum / CRATES * (n - 1))) + ' Ware'); } }
    return j.in >= CRATES && j.age > (CRATES + 1) * j.T + 1;
  }
  /** Zeichnet die Leute und ihre Kisten. man(x, y, richtung, schritt, farbe), box(x, y, z, richtung). */
  function crew(t, man, box) {
    const j = t.job; if (!j || t.mode !== 'da') return;
    for (const i of [0, 1]) {
      const a = j.age - i * j.T, k = Math.floor(a / (2 * j.T)), nr = k * 2 + i, on = a > 0 && nr < CRATES, u = on ? a / j.T - k * 2 : 0, out = u < 1, s = (on ? (out ? u : 2 - u) : 0) * j.way.len, q = at(j.way, s), f = out ? 1 : -1, yaw = Math.atan2(-q[2] * f, q[3] * f);
      const off = i ? 0.55 : -0.55, x = q[0] + q[3] * off, y = q[1] - q[2] * off; if (on && s > j.way.len - 0.5) continue; man(x, y, t.z, on ? yaw : t.yaw, on ? a * 6.5 + 0.01 : 0, t.color, i); if (on && out) box(x + q[2] * 0.42, y + q[3] * 0.42, t.z + 0.92, yaw);
    }
    const rest = CRATES - Math.max(0, Math.min(CRATES, Math.ceil(j.age / j.T))); for (let i = 0; i < Math.min(3, rest); i++) box(t.x - t.dx * (t.hgv.L / 2 + 0.75) + t.dy * (i - 1) * 0.72 - 0.4 * t.dy, t.y - t.dy * (t.hgv.L / 2 + 0.75) - t.dx * (i - 1) * 0.72 + 0.4 * t.dx, t.z, t.yaw + i * 0.2);
  }
  function park(t) { const w = t.way, q = at(w, w.len), o = w.side; set(t, [q[0] - q[2] * t.hgv.L / 2 + q[3] * o, q[1] - q[3] * t.hgv.L / 2 - q[2] * o], q[2], q[3]); const S = Life.sim; if (!t.stand || !S.parked.includes(t.stand)) { t.stand = { x: t.x, y: t.y, dx: t.dx, dy: t.dy, L: t.hgv.L, W: t.hgv.W }; S.parked.push(t.stand); } }
  const LOAD = 8, UNLOAD = 22;
  function step(dt, live) {
    if (!Life.anchor || !world) return; const T = now(); Courier.step(dt, live); Rides.step(dt, live);
    for (const t of trucks.values()) {
      const s = t.ship; if (!live && t.car) { progress(t); drop(t); }
      if (t.mode === 'los') {
        if (!t.way && !plan(t, s.from, s.to, s.dest)) { if (t.done) trucks.delete(t.id); continue; }
        const passed = (T - s.t0) / 1000, all = (s.t1 - s.t0) / 1000; if (t.s < 0) { t.age = passed; t.s = passed <= LOAD ? 0 : Math.min(0.97, (passed - LOAD) / (all - LOAD)) * t.way.len; }
        if (t.yard && t.s === 0 && t.age < LOAD && !t.done) { t.age += dt; follow(t, t.yard, 1 + Math.max(0, t.age - 3) / (LOAD - 3) * (t.yard.len - 1)); if (t.age >= LOAD) t.s = Math.min(5, t.way.len / 2); continue; }
        const left = (s.t1 - T) / 1000, v = t.done ? 16 : Math.max(6, Math.min(13, (t.way.len - t.s) / Math.max(1, left))); late(t, T); if (drive(t, dt, live, v)) { t.mode = 'da'; t.age = 0; t.sum = E.cargo(s).reduce((n, [, q]) => n + q, 0); }
      } else if (t.mode === 'da') {
        if (!t.way && !plan(t, s.from, s.to, s.dest)) { if (t.done) trucks.delete(t.id); continue; } park(t); late(t, T); if (unload(t, dt)) t.age += dt; if (t.done && t.age > 1.5) { drop(t); t.job = null; t.mode = 'heim'; t.way = null; t.retry = 0; t.s = 0; t.hold = 0; t.since = performance.now(); }
      } else {
        if (!t.way && !plan(t, s.to, s.from)) { trucks.delete(t.id); continue; }
        if (t.s === 0 && !t.car && live) { const c = { x: t.x, y: t.y }; if (drive(t, dt, live, 9) === false && !t.car) { t.x = c.x; t.y = c.y; } continue; }
        if (drive(t, dt, live, 9) || performance.now() - t.since > 400000) { drop(t); trucks.delete(t.id); }
      }
    }
  }
  function draw(add, man, box, prop) { for (const t of trucks.values()) if (t.x !== undefined && t.way) { t.z += (Life.height(t.x, t.y) - t.z) * 0.2; add(t.x, t.y, t.z, t.yaw, t.color, t.logo, t.kind); crew(t, man, box); } Courier.draw(add, man, box); Rides.draw(add, man, box, prop); }
  const where = (id) => { const t = trucks.get(id); return t && t.way && t.x !== undefined && Life.anchor ? Life.lngLat(t.x, t.y) : null; };
  /** Der Weg, der noch vor dem LKW liegt, vom Ziel zum LKW. [] = schon da, null = kein Straßenweg bekannt. */
  const trail = (id) => {
    const t = trucks.get(id); if (!t || !t.way || !Life.anchor) return null; if (t.mode !== 'los') return []; const w = t.way, s = Math.max(0, t.s), out = []; if (s > w.len - 1) return [];
    for (let i = w.pts.length - 1; i > 0 && w.cum[i] > s + 0.5; i--) out.push(w.pts[i]); out.push(at(w, s)); if (t.x !== undefined && s > 0) out.push([t.x + t.dx * t.hgv.L / 2, t.y + t.dy * t.hgv.L / 2]); return out.map((p) => Life.lngLat(p[0], p[1]));
  };
  /** Beim Ausladen schaut die Kamera die Straße entlang auf das Heck, so verdeckt kein Haus die Sicht. */
  const look = (id) => { const t = trucks.get(id); return t && t.job && t.mode === 'da' ? { pos: Life.lngLat(t.x - t.dx * 8, t.y - t.dy * 8), turn: Math.atan2(t.dx, t.dy) * 180 / Math.PI + 42 } : null; };
  /** Was der LKW gerade macht und wie viele Sekunden es noch dauert, bis alles im Laden ist. */
  function state(s) {
    const t = trucks.get(s.id), left = Math.max(1, (s.t1 - now()) / 1000); if (!t || !t.way) return { text: 'unterwegs', left, part: Math.min(1, Math.max(0, 1 - left * 1000 / (s.t1 - s.t0))) };
    if (t.mode === 'da') { const j = t.job; return { text: 'wird ausgeladen', left: j ? Math.max(1, (CRATES + 1) * j.T - j.age) : UNLOAD, part: 1, unload: j ? j.in / CRATES : 0 }; }
    const part = Math.max(0, t.s) / t.way.len; return { text: t.s <= 0 ? 'wird beladen' : 'unterwegs', left: (t.way.len - Math.max(0, t.s)) / 7 + UNLOAD + (t.s <= 0 ? LOAD - Math.min(LOAD, t.age || 0) : 0), part };
  }

  function setWorld(w, id) { world = w; me = id; colors = {}; w.players.forEach((p) => { colors[p.id] = p.color; logos[p.id] = p.logo; }); Courier.setWorld(w, id); Rides.setWorld(w, id); }
  function start(m) { map = m; let news = true; map.on('data', (e) => { if (e.sourceId === 'osm' && e.tile) news = true; }); map.on('moveend', () => { news = true; }); setInterval(() => { if (map.isMoving()) return; if (news && map.isSourceLoaded('osm')) { news = false; read(); } settle(); }, 700); }
  return { net, drive, park, drop, CAR, color: (id) => hex(colors[id] || '#d93a26'), logo: (id) => logos[id], ground, rival, roads, rails, edge, near, start, setWorld, setShips, step, draw, where, trail, look, state, moved, busy: () => { for (const t of trucks.values()) if (t.way) return true; return Courier.tours.size + Rides.tours.size > 0; }, set act(f) { act = f; }, set towns(l) { towns = l; }, get trucks() { return trucks; }, get tiles() { return tiles; } };
})();
