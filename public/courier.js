/* Paketboten: Lieferwagen vom Paketzentrum fahren von Haus zu Haus, jemand trägt das Paket zur Tür. Nutzt Straßen und Fahrweise aus cargo.js. */
'use strict';
const Courier = (() => {
  const MOST = 3, STOPS = 6, tours = new Map(), left = [], at = (l, s) => Traffic.at(l, s, [0, 0, 0, 0]); let world = null, me = null; const houses = new Map(); let stamp = '', next = 0;
  const near = (b) => Life.anchor && Engine.distKm(b.pos, [Life.anchor.c.lng, Life.anchor.c.lat]) < 1.4;
  function setWorld(w, id) { world = w; me = id; }
  /** Wohnhäuser rund um das Paketzentrum, die schon auf der Karte geladen sind. */
  function homes(b) {
    const key = b.id + GameMap.houseRev; if (stamp !== GameMap.houseRev) { stamp = GameMap.houseRev; houses.clear(); } if (!houses.has(key)) houses.set(key, GameMap.housesNear(b.pos, 0.55).filter((h) => !h.shop && h.lit > 0.2 && h.height < 45 && !h.base).map((h) => ({ pos: h.pos, ring: h.ring }))); return houses.get(key);
  }
  /** Der Punkt der Hauswand, der am nächsten an der Straße liegt. */
  function wall(ring, p) {
    let best = null, d = 1e9; const r = ring.map((q) => Life.local(q)); for (let i = 0; i < r.length - 1; i++) { const a = r[i], c = r[i + 1], x = c[0] - a[0], y = c[1] - a[1], n = x * x + y * y; if (n < 4) continue; const k = Math.max(0.15, Math.min(0.85, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / n)), q = [a[0] + x * k, a[1] + y * k], e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; best = q; } } return best && { p: best, d };
  }
  const start = (b) => Life.door(b.id) || Life.local(b.pos);
  /** Sucht das nächste Haus und den Weg dorthin. Nach sechs Paketen geht es zurück zum Paketzentrum. */
  function further(t) {
    const from = t.end || start(t.b), here = Life.lngLat(from[0], from[1]); t.at = null; t.s = 0; t.car = null; t.hold = 0;
    if (t.n < STOPS) for (let i = 0; i < 4; i++) {
      const l = homes(t.b); if (!l.length) break; let h = null; for (let k = 0; k < 16; k++) { const x = l[Math.floor(Math.random() * l.length)], d = Engine.distKm(x.pos, here); if (d > 0.04 && !t.seen.has(x) && (!h || d < h.d)) h = { x, d }; } if (!h || t.seen.has(h.x)) continue;
      const lanes = Cargo.net(here, h.x.pos), way = lanes && Traffic.route(lanes, from, Life.local(h.x.pos)); if (!way || way.len < 25 || way.len > 1500) continue; const e = at(way, way.len), w = wall(h.x.ring, [e[0], e[1]]); if (!w || w.d > 32) continue;
      t.seen.add(h.x); t.way = way; t.door = w.p; t.home = false; t.end = [e[0], e[1]]; t.ship = { from: here, to: h.x.pos, dest: null, owner: t.b.owner }; return true;
    }
    if (t.home || !t.end) return false; const goal = start(t.b), lanes = Cargo.net(here, t.b.pos), way = lanes && Traffic.route(lanes, from, goal); if (!way) return false; const e = at(way, way.len);
    t.way = way; t.home = true; t.end = [e[0], e[1]]; t.ship = { from: here, to: t.b.pos, dest: t.b.id, owner: t.b.owner }; return true;
  }
  const open = (b) => (b.my ? b.my.on && b.my.web && b.my.web.sent > 0.2 : b.on !== false);
  /** Hält je Paketzentrum einige Wagen auf Tour. */
  function plan() {
    if (performance.now() < next || !world || !Life.anchor) return; next = performance.now() + 1500; const all = world.buildings.filter((b) => Engine.TYPES[b.type] && Engine.TYPES[b.type].web && near(b)), live = new Set(all.map((b) => b.id));
    for (const [k, t] of tours) { const b = all.find((x) => x.id === t.b.id); if (!live.has(t.b.id)) { Cargo.drop(t); tours.delete(k); } else t.b = b; }
    for (const b of all) for (let i = 0; i < Math.min(MOST, Engine.webshop.vans(b)); i++) {
      const k = b.id + ':' + i; if (tours.has(k) || !open(b)) continue; const t = { id: k, b, n: 0, seen: new Set(), kind: 'paket', hgv: Cargo.CAR('paket'), color: Cargo.color(b.owner), logo: Cargo.logo(b.owner), z: 0, s: 0, hold: 0, car: null, mode: 'heim' };
      if (further(t)) { tours.set(k, t); next = performance.now() + 4000; return; }
    }
  }
  /** Ein Bote trägt das Paket zur Tür, stellt es ab und läuft zurück. */
  function carry(t, dt) {
    if (!t.at) { const q = [t.x + t.dy * 1.5, t.y - t.dx * 1.5], x = t.door[0] - q[0], y = t.door[1] - q[1], n = Math.hypot(x, y) || 1; t.at = { q, dx: x / n, dy: y / n, len: Math.max(0.5, n - 0.7), age: -1 }; }
    const a = t.at, T = a.len / 1.9; a.age += dt; if (a.age > T && !a.put) { a.put = true; left.push([a.q[0] + a.dx * (a.len + 0.15), a.q[1] + a.dy * (a.len + 0.15), Math.atan2(-a.dx, a.dy), performance.now()]); if (left.length > 24) left.shift(); if (t.b.owner === me) GameMap.pop(Life.lngLat(t.door[0], t.door[1]), 'Paket ist da'); }
    return a.age > 2 * T + 1.6;
  }
  function step(dt, live) {
    plan(); if (!Life.anchor) return;
    for (const [k, t] of tours) {
      if (!live) { if (t.car) Cargo.drop(t); if (!t.at) continue; }
      if (t.at || t.stopped) { if (!t.stopped) t.stopped = true; if (!carry(t, dt)) continue; Cargo.drop(t); t.stopped = false; t.n++; if (!further(t)) tours.delete(k); continue; }
      if (t.wait0) { t.wait0 -= dt; if (t.wait0 <= 0) { t.wait0 = 0; t.n = 0; t.seen.clear(); if (!open(t.b) || !further(t)) tours.delete(k); } continue; }
      if (Cargo.drive(t, dt, live, 8.5)) { Cargo.park(t); if (t.home) { Cargo.drop(t); t.wait0 = 6; t.x = undefined; } else t.stopped = true; }
    }
  }
  function draw(add, man, box) {
    for (const t of tours.values()) {
      if (t.x === undefined) continue; t.z += (Life.height(t.x, t.y) - t.z) * 0.2; add(t.x, t.y, t.z, t.yaw, t.color, t.logo, t.kind); const a = t.at; if (!a) continue;
      const T = a.len / 1.9, u = a.age < 0 ? 0 : a.age < T ? a.age / T : a.age < T + 0.6 ? 1 : Math.max(0, 1 - (a.age - T - 0.6) / T), out = a.age < T + 0.6, f = out ? 1 : -1, x = a.q[0] + a.dx * a.len * u, y = a.q[1] + a.dy * a.len * u, yaw = Math.atan2(-a.dx * f, a.dy * f); if (a.age > 2 * T + 0.6) continue;
      man(x, y, t.z, yaw, u > 0 && u < 1 ? a.age * 6.5 + 0.01 : 0, t.color, 0); if (!a.put) box(x + a.dx * 0.42, y + a.dy * 0.42, t.z + 0.92, yaw);
    }
    const now = performance.now(); while (left.length && now - left[0][3] > 90000) left.shift(); for (const l of left) box(l[0], l[1], Life.height(l[0], l[1]), l[2]);
  }
  function moved() { left.length = 0; stamp = ''; for (const t of tours.values()) Cargo.drop(t); tours.clear(); next = performance.now() + 1500; }
  /** Wo gerade ein Wagen dieses Paketzentrums unterwegs ist. */
  const where = (id) => { for (const t of tours.values()) if (t.b.id === id && t.x !== undefined) return Life.lngLat(t.x, t.y); return null; };
  return { homes, wall, setWorld, step, draw, moved, where, get tours() { return tours; } };
})();
