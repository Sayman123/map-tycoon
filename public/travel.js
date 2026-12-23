/* Fernverkehr und Städte: Häfen, Flughäfen, Handelsrouten und wachsende Bezirke. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./seadata.js')); else root.Travel = factory(root.SEA);
})(typeof self !== 'undefined' ? self : this, function (SEA) {
  'use strict';
  const W = 720, H = 300, Y0 = -65, S = 0.5, rad = Math.PI / 180;
  let sea = null;
  function grid() { if (sea) return sea; sea = new Uint8Array(W * H); let i = 0, on = 0; for (const n of SEA.split(' ')) { const k = parseInt(n, 36); if (on) sea.fill(1, i, i + k); i += k; on ^= 1; }
    for (let y = Math.floor((66.5 - Y0) / S); y < H; y++) for (let x = 0; x < W; x++) { const lng = -180 + x * S; if (lng < -32 || lng > 45 || y >= (74 - Y0) / S) sea[y * W + x] = 0; }   // Packeis: keine Abkürzung durch die Arktis
    return sea; }
  const cellOf = (p) => { const x = Math.floor((((p[0] + 180) % 360 + 360) % 360) / S), y = Math.floor((p[1] - Y0) / S); return y < 0 || y >= H ? -1 : y * W + x; };
  const posOf = (c) => [-180 + (c % W + 0.5) * S, Y0 + (Math.floor(c / W) + 0.5) * S];
  function km(a, b) { const s = Math.sin((b[1] - a[1]) * rad / 2), t = Math.sin((b[0] - a[0]) * rad / 2); return 12742 * Math.asin(Math.min(1, Math.sqrt(s * s + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * t * t))); }
  /** Nächstes Meerfeld im Umkreis (km) oder -1. */
  function shore(pos, max) {
    const g = grid(), x0 = Math.floor((pos[0] + 180) / S), y0 = Math.floor((pos[1] - Y0) / S), ry = Math.ceil(max / 55) + 1, rx = Math.ceil(ry / Math.max(0.2, Math.cos(pos[1] * rad))); let best = -1, d = max;
    for (let y = Math.max(0, y0 - ry); y <= Math.min(H - 1, y0 + ry); y++) for (let x = x0 - rx; x <= x0 + rx; x++) { const c = y * W + ((x % W) + W) % W; if (!g[c]) continue; const e = km(pos, posOf(c)); if (e < d) { d = e; best = c; } } return best;
  }
  const cache = new Map();
  /** Seeweg zwischen zwei Orten um die Kontinente herum: Liste von Punkten, Länge in km. */
  function seaway(a, b) {
    const s = shore(a, 260), t = shore(b, 260); if (s < 0 || t < 0) return null; const key = s + ',' + t; if (cache.has(key)) return finish(cache.get(key), a, b);
    const g = grid(), cost = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), end = posOf(t), heap = [[0, s]]; cost[s] = 0;
    const push = (f, c) => { let i = heap.length; heap.push([f, c]); while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return r; };
    const lat = new Float32Array(H); for (let y = 0; y < H; y++) lat[y] = Math.max(0.05, Math.cos((Y0 + (y + 0.5) * S) * rad)) * 55.6;
    while (heap.length) {
      const [f, c] = pop(); if (c === t) break; const x = c % W, y = (c - x) / W; if (f > cost[c] + km(posOf(c), end) + 1) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = y + dy; if ((!dx && !dy) || v < 0 || v >= H) continue; const n = v * W + (x + dx + W) % W; if (!g[n]) continue; const e = cost[c] + Math.hypot(dx * lat[y], dy * 55.3); if (e < cost[n] - 0.01) { cost[n] = e; from[n] = c; push(e + km(posOf(n), end), n); } }
    }
    if (cost[t] > 1e8) { cache.set(key, null); return null; }
    const cells = []; for (let c = t; c >= 0; c = from[c]) cells.push(posOf(c)); cells.reverse(); for (let i = 1; i < cells.length; i++) { while (cells[i][0] - cells[i - 1][0] > 180) cells[i][0] -= 360; while (cells[i][0] - cells[i - 1][0] < -180) cells[i][0] += 360; }
    const clear = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2); for (let i = 1; i < n; i++) if (!g[cellOf([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n])]) return false; return true; };
    const out = [cells[0]]; let i = 0; while (i < cells.length - 1) { let k = Math.min(cells.length - 1, i + 60); while (k > i + 1 && !clear(cells[i], cells[k])) k--; out.push(cells[k]); i = k; }
    if (cache.size > 80) cache.delete(cache.keys().next().value); cache.set(key, out); return finish(out, a, b);
  }
  function finish(way, a, b) { if (!way) return null; const f = way[0], l = way[way.length - 1], near = (p, q) => { const r = p.slice(); while (r[0] - q[0] > 180) r[0] -= 360; while (r[0] - q[0] < -180) r[0] += 360; return r; }; const pts = [near(a, f), ...way, near(b, l)]; let len = 0; for (let i = 1; i < pts.length; i++) len += km(pts[i - 1], pts[i]); return { pts, km: len }; }

  const PORTS = [['Hamburg', 9.95, 53.53], ['Rotterdam', 4.1, 51.95], ['London', 0.6, 51.48], ['Le Havre', 0.1, 49.47], ['Lissabon', -9.15, 38.7], ['Barcelona', 2.17, 41.35], ['Marseille', 5.33, 43.32], ['Genua', 8.9, 44.4], ['Piräus', 23.62, 37.93], ['Istanbul', 28.95, 41], ['Kopenhagen', 12.62, 55.7], ['Oslo', 10.7, 59.5], ['Danzig', 18.7, 54.4], ['Reykjavik', -21.9, 64.15], ['New York', -74.05, 40.65], ['Miami', -80.15, 25.77], ['Houston', -94.8, 29.4], ['Los Angeles', -118.25, 33.73], ['Vancouver', -123.1, 49.29], ['Havanna', -82.35, 23.15], ['Panama', -79.55, 8.9], ['Rio de Janeiro', -43.18, -22.9], ['Santos', -46.3, -23.97], ['Buenos Aires', -58.37, -34.6], ['Valparaíso', -71.62, -33.03], ['Lima', -77.15, -12.05], ['Casablanca', -7.6, 33.6], ['Lagos', 3.38, 6.43], ['Kapstadt', 18.43, -33.9], ['Durban', 31.05, -29.87], ['Mombasa', 39.65, -4.05], ['Port Said', 32.3, 31.27], ['Dubai', 55.05, 25.02], ['Mumbai', 72.83, 18.93], ['Colombo', 79.85, 6.95], ['Singapur', 103.8, 1.26], ['Jakarta', 106.88, -6.1], ['Manila', 120.95, 14.6], ['Hongkong', 114.15, 22.3], ['Shanghai', 121.8, 31.2], ['Busan', 129.05, 35.1], ['Tokio', 139.8, 35.6], ['Sydney', 151.2, -33.86], ['Melbourne', 144.9, -37.85], ['Auckland', 174.78, -36.84], ['Honolulu', -157.87, 21.31]];

  const make = function (K) {
    const { TYPES, GOODS, GEO, clamp, distKm, owned, note, eur, fail, num, has, mine, siteInfo, worldPrice, handles, capacity, place } = K, MIN = 60000;

    // ---------- Routen ----------
    // speed = km pro Sekunde, hold = Ladung je Fahrt, rate = Frachteinnahmen pro Minute und Fahrzeug
    const LINES = {
      see: { name: 'Schiff', many: 'Schiffe', icon: 'ship', speed: 45, hold: 300, rate: 200, dwell: 20000, reach: 130 },
      luft: { name: 'Flugzeug', many: 'Flugzeuge', icon: 'plane', speed: 95, hold: 90, rate: 560, dwell: 16000, reach: 0 },
    };
    let fields = null;
    const airports = () => { if (!fields) { fields = []; for (const c of GEO.cities.slice().sort((a, b) => b[3] - a[3])) { if (fields.length >= 60) break; if (fields.every((f) => distKm([f[1], f[2]], [c[1], c[2]]) > 420)) fields.push([c[0], c[1], c[2]]); } } return fields; };
    const targets = (kind) => (kind === 'see' ? PORTS : airports()).map(([name, x, y], i) => ({ i, name, pos: [x, y] }));
    const lineOf = (b) => LINES[TYPES[b.type].line];
    const sites = {}, site = (kind, i) => sites[kind + i] || (sites[kind + i] = siteInfo(targets(kind)[i].pos));
    /** Was eine Route zum Ziel i bringt: Länge, Dauer und Einnahmen pro Minute. */
    function plan(b, i) {
      const kind = TYPES[b.type].line, L = LINES[kind], t = targets(kind)[i]; if (!t) return null; const way = kind === 'see' ? seaway(b.pos, t.pos) : { km: distKm(b.pos, t.pos) }; if (!way || distKm(b.pos, t.pos) < 150) return null;
      const s = site(kind, i), pull = 0.75 + 0.25 * Math.min(2.2, s.demand * Math.sqrt(s.wealth)) + Math.min(0.35, way.km / 40000); return { to: i, name: t.name, pos: t.pos, km: Math.round(way.km), ms: Math.round(Math.max(25, way.km / L.speed) * 1000), fee: Math.round(L.rate * pull) };
    }
    const loop = (b) => 2 * (b.route.ms + lineOf(b).dwell);
    /** Wo ein Fahrzeug gerade ist: [Abschnitt, Fortschritt 0 bis 1]. laden, hin, dort, heim */
    function phase(b, t0, now) { const D = lineOf(b).dwell, M = b.route.ms; let t = Math.max(0, now - t0) % loop(b); if (t < D) return ['laden', t / D]; if ((t -= D) < M) return ['hin', t / M]; if ((t -= M) < D) return ['dort', t / D]; return ['heim', Math.min(1, (t - D) / M)]; }
    /** Verkaufspreis am Ziel, meist deutlich mehr als im Großhandel zu Hause. */
    const abroad = (kind, i, g, now) => worldPrice(g, site(kind, i), now) * Math.sqrt(site(kind, i).wealth) * 0.8;
    function fill(w, p, b, v) {
      const kind = TYPES[b.type].line; let left = lineOf(b).hold; const load = {}, take = (o, g, max) => { const q = Math.floor(Math.min(left, max)); if (q < 1) return; o.stock[g] -= q; load[g] = (load[g] || 0) + q; left -= q; };
      const order = Object.keys(GOODS).filter((g) => g !== 'strom').sort((x, y) => GOODS[y].price - GOODS[x].price); for (const g of order) take(b, g, b.stock[g] || 0);
      if (b.collect !== false) for (const o of owned(w, p.id)) { const t = TYPES[o.type], g = t.out && Object.keys(t.out)[0]; if (left < 1) break; if (g && g !== 'strom' && o.mode === 'markt' && Math.abs(o.pos[1] - b.pos[1]) < 1 && distKm(o.pos, b.pos) < 80) take(o, g, (o.stock[g] || 0) - capacity(o, g) * 0.3); }
      v.load = load; v.sum = Object.entries(load).reduce((s, [g, q]) => s + q * abroad(kind, b.route.to, g, w.now), 0);
    }
    function run(w, p, b, m) {
      const L = lineOf(b); b.fleet = b.fleet || []; if (!b.on) { b.why = 'Geschlossen.'; return; } if (!b.route) { b.why = 'Wähle ein Ziel für deine Route.'; return; }
      while (b.fleet.length < b.level && ++w.rev) b.fleet.push({ t0: w.now + Math.round(loop(b) * b.fleet.length / b.level) - Math.round(loop(b)) * (b.fleet.length ? 1 : 0), step: 0 });
      const inc = b.route.fee * b.fleet.length * m; b.revNow += inc;
      for (const v of b.fleet) {
        let guard = 0; while (w.now - v.t0 >= loop(b) && guard++ < 50) { v.t0 += loop(b); v.step = 0; } const [k] = phase(b, v.t0, w.now);
        if (v.step === 0 && k !== 'laden') { v.step = 1; if (k === 'hin') fill(w, p, b, v); }
        if (v.step === 1 && (k === 'dort' || k === 'heim')) { v.step = 2; if (v.sum) { b.revNow += v.sum; b.last = { sum: Math.round(v.sum), load: v.load, t: w.now }; if (!w.quiet) note(w, p.id, L.name + ' in ' + b.route.name + ': Ladung für ' + eur(v.sum) + ' verkauft.', 'geld'); } v.load = null; v.sum = 0; }
      }
    }
    /** Eigener Hafen oder Flughafen in der Nähe eines der beiden Orte. */
    const helps = (w, p, type, a, b) => owned(w, p.id).some((o) => o.type === type && (distKm(o.pos, a) < 150 || distKm(o.pos, b) < 150));

    // ---------- Wachsende Bezirke ----------
    const NEEDS = { lebensmittel: 2, wasser: 1.6, strom: 2, milch: 1, eis: 0.6, moebel: 1.4, sneaker: 1, stoff: 0.5, holz: 0.6, stahl: 0.3 }, ALL = Object.values(NEEDS).reduce((a, b) => a + b, 0), MAX = 0.8, HOMES = 6;
    const key = (pos) => Math.floor(pos[0] / 0.06) + ',' + Math.floor(pos[1] / 0.04);
    const grown = (w, pos) => { const t = w.towns[key(pos)]; return t ? t.g : 0; };
    function served(w) {
      const m = new Map(); for (const pid in w.players) for (const b of owned(w, pid)) {
        const t = TYPES[b.type]; if (!b.on || !(t.sell || t.guests || b.mode === 'haushalte' || t.rent || t.gift)) continue; const k = key(b.pos); if (!m.has(k)) m.set(k, { have: new Set(), pos: b.pos, city: b.city, homes: 0, fun: 0, gift: {} }); const o = m.get(k);
        if (t.sell) for (const g in t.sell) if ((b.stock[g] || 0) > 0 && b.price <= 1.3) o.have.add(g); if (b.mode === 'haushalte' && t.out && b.rev > 0.5) o.have.add(Object.keys(t.out)[0]); if (b.roof) o.have.add('strom'); if (t.rent) o.homes++; if (t.guests && b.crowd > 0) o.fun++; if (t.gift) o.gift[b.type] = (o.gift[b.type] || 0) + 1;
      } return m;
    }
    /** Geschenke an die Stadt. Das zweite von einer Art bringt nur noch gut die Hälfte. */
    const gifts = (g) => { let s = 0; for (const k in g) for (let i = 0; i < g[k]; i++) s += TYPES[k].gift * Math.pow(0.6, i); return s; };
    function grow(w, m) {
      const S = served(w); for (const [k, o] of S) if (!w.towns[k]) w.towns[k] = { k, pos: o.pos, city: o.city || '', g: 0, homes: [] };
      for (const k in w.towns) {
        const t = w.towns[k], o = S.get(k), was = Math.floor(t.g * 10); t.want = o ? Math.min(MAX, [...o.have].reduce((s, g) => s + (NEEDS[g] || 0), 0) / ALL * MAX + Math.min(0.1, o.homes * 0.02) + Math.min(0.12, o.fun * 0.04)) + Math.min(0.4, gifts(o.gift)) : 0; t.have = o ? [...o.have] : [];
        t.g += (t.want - t.g) * (1 - Math.exp(-m / (t.want > t.g ? 50 : 240))); if (t.g < 0.004 && !o) { if (!t.homes.length) delete w.towns[k]; continue; }
        if (Math.floor(t.g * 10) > was && t.want > t.g) for (const pid in w.players) if (owned(w, pid).some((b) => key(b.pos) === k)) note(w, pid, 'Dein Bezirk ' + (t.city ? 'in ' + t.city + ' ' : '') + 'wächst: ' + Math.floor(t.g * 10) * 10 + ' % mehr Einwohner.', 'ziel');
      }
    }
    const room = (t) => Math.min(HOMES, Math.floor(t.g / 0.1)) - t.homes.length;

    let beat = 0;
    function step(w, m) { beat += m; if (beat < 0.1) return; grow(w, beat); beat = 0; }
    const COMMANDS = {
      route(w, p, a) {
        const b = mine(w, p, a.id); if (!TYPES[b.type].line) fail('Das geht nur an einem Hafen oder Flughafen.'); const r = plan(b, Math.floor(num(a.to, 0, 500, 'Ziel'))); if (!r) fail('Dorthin gibt es keinen Weg. Such dir ein anderes Ziel.');
        for (const v of b.fleet || []) for (const g in v.load || {}) b.stock[g] = (b.stock[g] || 0) + v.load[g]; b.route = r; b.fleet = []; w.rev++; return { ms: r.ms };
      },
      collect(w, p, a) { const b = mine(w, p, a.id); if (!TYPES[b.type].line) fail('Das geht hier nicht.'); b.collect = !!a.on; },
      /** Die Karte hat einen freien Platz für ein neues Wohnhaus gefunden. */
      townSpot(w, p, a) {
        const t = typeof a.k === 'string' && has(w.towns, a.k) && w.towns[a.k]; if (!t || room(t) < 1) fail('Hier wird gerade nicht gebaut.'); const pos = place(a.pos); if (distKm(pos, t.pos) > 3) fail('Das ist zu weit weg.'); if (!owned(w, p.id).some((b) => key(b.pos) === t.k)) fail('Hier hast du keine Firma.');
        if (K.taken(w, 'mast', pos)) fail('Hier steht schon etwas.'); t.homes.push({ pos: [+pos[0].toFixed(6), +pos[1].toFixed(6)], yaw: +num(a.yaw, -7, 7).toFixed(3) }); w.rev++;
      },
    };
    function check(type, pos) { if (TYPES[type].line === 'see' && shore(pos, LINES.see.reach) < 0) fail('Ein Hafen braucht das Meer in der Nähe, höchstens 130 km entfernt.'); }
    function view(w, p) { const seen = new Set(), out = []; for (const b of owned(w, p.id)) { const k = key(b.pos), t = w.towns[k]; if (!t || seen.has(k)) continue; seen.add(k); out.push({ k, pos: t.pos, city: t.city, g: +t.g.toFixed(3), want: +(t.want || 0).toFixed(3), have: t.have || [], room: room(t) }); } return out; }
    function attach(w) { w.towns = w.towns || {}; }
    return { LINES, targets, plan, phase, run, helps, grown, key, NEEDS, step, view, check, attach, COMMANDS };
  };
  return Object.assign(make, { seaway, shore, PORTS, km });
});
