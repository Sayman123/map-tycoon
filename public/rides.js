/* Dienste unterwegs: Taxis holen Leute ab, der Linienbus hält an den eigenen Haltestellen und der Müllwagen leert die Tonnen. Fährt mit cargo.js, Häuser kommen aus courier.js. */
'use strict';
const Rides = (() => {
  const MOST = { taxi: 5, bus: 3, muell: 3 }, tours = new Map(), S = Engine.services, at = (l, s) => Traffic.at(l, s, [0, 0, 0, 0]); let world = null, me = null, next = 0;
  const start = (b) => Life.door(b.id) || Life.local(b.pos), any = (l) => l[Math.floor(Math.random() * l.length)], open = (b) => (b.my ? b.my.on && b.my.svc && b.my.svc.done > 0.05 : b.on !== false);
  function go(t, to, most) { const from = t.end || start(t.b), here = Life.lngLat(from[0], from[1]), lanes = Cargo.net(here, to), way = lanes && Traffic.route(lanes, from, Life.local(to)); if (!way || way.len < 25 || way.len > most) return null; const e = at(way, way.len); t.way = way; t.end = [e[0], e[1]]; t.s = 0; t.car = null; t.hold = 0; t.ship = { from: here, to, dest: null, owner: t.b.owner }; return e; }
  /** Sucht das nächste Ziel: ein Fahrgast, die nächste Haltestelle oder das nächste Haus. */
  function further(t) {
    t.stop = null; t.home = false;
    if (t.job === 'bus') { const l = S.stops(t.b); if (l.length < 2) return false; if (!t.end) { t.i = t.first % l.length; t.end = Life.local(l[t.i]); } for (let k = 0; k < l.length; k++) { t.i = (t.i + 1) % l.length; if (go(t, l[t.i], 5000)) { t.p = Life.local(l[t.i]); return true; } } return false; }
    const l = Courier.homes(t.b), muell = t.job === 'muell', here = t.end ? Life.lngLat(t.end[0], t.end[1]) : t.b.pos;
    if (l.length && t.n < (muell ? 9 : 6)) for (let i = 0; i < 4; i++) {
      let h = null; if (muell) for (let k = 0; k < 22; k++) { const x = any(l), d = Engine.distKm(x.pos, here); if (d > 0.03 && !t.seen.has(x) && (!h || d < h.d)) h = { x, d }; } else { const x = any(l); if (Engine.distKm(x.pos, here) > 0.12) h = { x }; }
      if (!h) continue; const e = go(t, h.x.pos, 1800); if (!e) continue; const w = Courier.wall(h.x.ring, [e[0], e[1]]); if (!w || w.d > 32) continue; t.seen.add(h.x); t.p = w.p; return true;
    }
    if (!t.end || !go(t, t.b.pos, 5000)) return false; t.home = true; t.ship.dest = t.b.id; return true;
  }
  function plan() {
    if (performance.now() < next || !world || !Life.anchor) return; next = performance.now() + 1200; const c = [Life.anchor.c.lng, Life.anchor.c.lat], all = world.buildings.filter((b) => Engine.TYPES[b.type] && Engine.TYPES[b.type].svc && Engine.distKm(b.pos, c) < 1.4);
    for (const [k, t] of tours) { const b = all.find((x) => x.id === t.b.id); if (!b) { Cargo.drop(t); tours.delete(k); } else t.b = b; }
    for (const b of all) { const job = Engine.TYPES[b.type].svc; for (let i = 0; i < Math.min(MOST[job], S.cars(b)); i++) { const k = b.id + ':' + i; if (tours.has(k) || !open(b)) continue; const t = { id: k, b, job, first: i * 2, n: 0, seen: new Set(), kind: job, hgv: Cargo.CAR(job), color: Cargo.color(b.owner), logo: job === 'taxi' ? null : Cargo.logo(b.owner), z: 0, s: 0, hold: 0, car: null, mode: 'heim', full: false }; if (further(t)) { tours.set(k, t); next = performance.now() + 2500; return; } } }
  }
  /** Weg zwischen Fahrzeug und Haustür. */
  function walk(t, back) { const side = t.job === 'muell' ? 0 : 1.5, tail = t.job === 'muell' ? -5.1 : 0, q = [t.x + t.dy * side + t.dx * tail, t.y - t.dx * side + t.dy * tail], x = t.p[0] - q[0], y = t.p[1] - q[1], n = Math.hypot(x, y) || 1; return { q, dx: x / n, dy: y / n, len: Math.max(0.6, n - 0.8), age: 0, back }; }
  /** Was an einem Halt passiert. Ist es vorbei, kommt true zurück. */
  function halt(t, dt) {
    if (t.job === 'bus') { t.stop = t.stop || { age: 0 }; t.stop.age += dt; return t.stop.age > 5; }
    const a = t.stop = t.stop || walk(t, t.job === 'taxi' && !t.full), T = a.len / (t.job === 'muell' ? 2.4 : 1.8); a.age += dt; if (t.job === 'taxi') { if (a.age < T + 0.7) return false; t.full = !t.full; if (!t.full && t.b.owner === me) GameMap.pop(Life.lngLat(t.x, t.y), 'Danke für die Fahrt'); return true; } return a.age > 4 * T + 2;
  }
  function step(dt, live) {
    plan(); if (!Life.anchor) return;
    for (const [k, t] of tours) {
      if (!live) { if (t.car) Cargo.drop(t); if (!t.halts) continue; }
      if (t.halts) { if (!halt(t, dt)) continue; Cargo.drop(t); t.halts = false; t.n++; if (!open(t.b) || !further(t)) tours.delete(k); continue; }
      if (t.rest) { t.rest -= dt; if (t.rest <= 0) { t.rest = 0; t.n = 0; t.seen.clear(); if (!open(t.b) || !further(t)) tours.delete(k); } continue; }
      if (Cargo.drive(t, dt, live, t.job === 'taxi' ? 10 : 8)) { Cargo.park(t); if (t.home) { Cargo.drop(t); t.rest = 5; t.full = false; t.x = undefined; } else t.halts = true; }
    }
  }
  function draw(add, man, box, prop) {
    const bus = new Map();
    for (const t of tours.values()) {
      if (t.x === undefined) continue; t.z += (Life.height(t.x, t.y) - t.z) * 0.2; add(t.x, t.y, t.z, t.yaw, t.color, t.logo, t.kind); const a = t.stop; if (!t.halts || !a) continue; if (t.job === 'bus') { bus.set(t.b.id + ':' + t.i, t); continue; }
      const put = (u, f) => [a.q[0] + a.dx * a.len * u, a.q[1] + a.dy * a.len * u, Math.atan2(-a.dx * f, a.dy * f)];
      if (t.job === 'taxi') { const T = a.len / 1.8, u = a.age / T; if (u < 1) { const [x, y, yaw] = put(a.back ? 1 - u : u, a.back ? -1 : 1); man(x, y, t.z, yaw, a.age * 6.5 + 0.01, t.color, Math.floor(t.seen.size) % 2); } continue; }
      // Müllwerker holt die Tonne, leert sie am Wagen und bringt sie zurück
      const T = a.len / 2.4, s = a.age, F = s < T ? [s / T, 1, 0] : s < 2 * T ? [2 - s / T, -1, 1] : s < 2 * T + 1.4 ? [0, -1, 2] : s < 3 * T + 1.4 ? [(s - 2 * T - 1.4) / T, 1, 1] : [Math.max(0, 1 - (s - 3 * T - 1.4) / T), -1, 0], [x, y, yaw] = put(F[0], F[1]), go = F[2] !== 2;
      man(x, y, t.z, yaw, go ? s * 7 + 0.01 : 0, [0.95, 0.5, 0.12], 1); if (F[2] === 0) { const [bx, by] = put(1, 1); prop('tonne', bx, by, t.z, yaw); } else if (F[2] === 1) prop('tonne', x + a.dx * F[1] * 0.65, y + a.dy * F[1] * 0.65, t.z, yaw); else prop('tonne', a.q[0] - a.dx * 0.3, a.q[1] - a.dy * 0.3, t.z + Math.sin(Math.min(1, (s - 2 * T) / 1.4) * Math.PI) * 1.25, yaw);
    }
    // Wartende an den Haltestellen steigen ein, wenn der Bus da ist
    if (Life.zoom > 16.4 && world) for (const b of world.buildings) if (b.stops) b.stops.forEach((q, i) => { const p = Life.local(q); if (Math.abs(p[0]) > 900 || Math.abs(p[1]) > 900) return; const t = bus.get(b.id + ':' + i), age = t ? t.stop.age : 0, z = Life.height(p[0], p[1]), seed = Math.floor(Math.abs(q[0] * 1e5)) % 3 + 1; for (let k = 0; k < seed; k++) { const x0 = p[0] + 0.9 + k * 0.75, y0 = p[1] - 0.55 - (k % 2) * 0.3; if (!t) { man(x0, y0, z, 0.4 * k, 0, [[0.36, 0.56, 0.75], [0.85, 0.42, 0.35], [0.5, 0.68, 0.45]][k], k % 2); continue; } const X = t.x + t.dy * 1.7, Y = t.y - t.dx * 1.7, u = Math.min(1, Math.max(0, age - 0.4 - k * 0.6) / 2); if (u < 1) man(x0 + (X - x0) * u, y0 + (Y - y0) * u, z, u ? Math.atan2(-(X - x0), Y - y0) : 0.4 * k, u ? age * 6.5 : 0, [[0.36, 0.56, 0.75], [0.85, 0.42, 0.35], [0.5, 0.68, 0.45]][k], k % 2); } });
  }
  function moved() { for (const t of tours.values()) Cargo.drop(t); tours.clear(); next = performance.now() + 1500; }
  /** Rückt eine Haltestelle an den Rand der nächsten Straße. Ohne Straße in der Nähe kommt null zurück. */
  function kerb(pos) {
    const p = Life.local(pos), l = Cargo.roads(pos, 60); if (!l) return pos; let best = null, d = 45;
    for (const r of l) { if (/^(path|pedestrian|motorway|track|rail)/.test(r.cls) || /^tunnel/.test(r.level)) continue; const half = Traffic.width(r) / 2 + 3.4; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], x = r.pts[i][0] - a[0], y = r.pts[i][1] - a[1], n = x * x + y * y; if (n < 1) continue; const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / n)), q = [a[0] + x * k, a[1] + y * k], e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < d) { d = e; const L = Math.sqrt(n), s = (p[0] - q[0]) * -y + (p[1] - q[1]) * x < 0 ? -1 : 1; best = [q[0] - y / L * s * half, q[1] + x / L * s * half]; } } }
    return best && Life.lngLat(best[0], best[1]);
  }
  const where = (id) => { for (const t of tours.values()) if (t.b.id === id && t.x !== undefined) return Life.lngLat(t.x, t.y); return null; }, out = (id) => { let n = 0; for (const t of tours.values()) if (t.b.id === id && t.x !== undefined) n++; return n; };
  return { setWorld: (w, id) => { world = w; me = id; }, step, draw, moved, kerb, where, out, get tours() { return tours; } };
})();
