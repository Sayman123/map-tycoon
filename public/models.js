/* 3D-Modelle des Spiels, alle aus einfachen Formen gebaut. Einheit Meter: x = rechts, y = vorne, z = oben. */
'use strict';
const Models = (() => {
  const TAU = Math.PI * 2;
  // ---------- Modellbaukasten ----------
  /** T = Firmen- oder Lackfarbe, U = zweite Farbe (Hose), G = Glas */
  const hex = (c) => (c === 'T' ? [-1, 0, 0] : c === 'U' ? [-2, 0, 0] : c === 'G' ? [-4, 0, 0] : c === 'L' ? [-5, 0, 0] : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
  class Mesh {
    constructor(pivot) { this.v = []; this.pivot = pivot || 0; this.part = 0; this.tf = null; }
    tri(a, b, c, n, col) {
      for (const [p, q] of [[a, n[0]], [b, n[1]], [c, n[2]]]) { const P = this.tf ? this.tf(p) : p, O = this.tf ? this.tf([0, 0, 0]) : [0, 0, 0], N = this.tf ? this.tf(q).map((x, i) => x - O[i]) : q; this.v.push(...P, ...N, ...col, this.part); }
    }
    quad(a, b, c, d, n, col) { const m = Array.isArray(n[0]) ? n : [n, n, n, n]; this.tri(a, b, c, [m[0], m[1], m[2]], col); this.tri(a, c, d, [m[0], m[2], m[3]], col); return this; }
    box(x, y, z, w, d, h, color) {
      const c = hex(color), X = [x - w / 2, x + w / 2], Y = [y - d / 2, y + d / 2], Z = [z, z + h], p = (i, j, k) => [X[i], Y[j], Z[k]];
      this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), [0, -1, 0], c); this.quad(p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), [0, 1, 0], c);
      this.quad(p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), [-1, 0, 0], c); this.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), [1, 0, 0], c);
      this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), [0, 0, 1], c); return this;
    }
    /** Rundkörper entlang einer Achse. colors: eine Farbe oder abwechselnd mehrere. */
    cyl(axis, x, y, z, r1, r2, len, colors, n = 16) {
      const list = [].concat(colors).map(hex), at = (a, r, h) => { const u = Math.cos(a) * r, v = Math.sin(a) * r; return axis === 'x' ? [x + h, y + u, z + v] : axis === 'y' ? [x + u, y + h, z + v] : [x + u, y + v, z + h]; };
      const o = at(0, 0, 0), dir = (a) => at(a, 1, (r1 - r2) / len).map((q, i) => q - o[i]), up = at(0, 0, 1).map((q, i) => q - o[i]);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, b = (i + 1) / n * TAU, c = list[i % list.length];
        this.quad(at(a, r1, 0), at(b, r1, 0), at(b, r2, len), at(a, r2, len), [dir(a), dir(b), dir(b), dir(a)], c);
        if (r2 > 0.01) this.tri(at(0, 0, len), at(a, r2, len), at(b, r2, len), [up, up, up], c);
        if (r1 > 0.01) this.tri(at(0, 0, 0), at(a, r1, 0), at(b, r1, 0), [up, up, up].map((q) => q.map((w) => -w)), c);
      }
      return this;
    }
    ball(x, y, z, r, color, n = 12, flat = 1) {
      const c = hex(color), p = (i, j) => { const a = i / n * TAU, b = (j / (n / 2) - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]; }, s = (q) => [x + q[0] * r, y + q[1] * r, z + q[2] * r * flat];
      for (let i = 0; i < n; i++) for (let j = 0; j < n / 2; j++) { const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]; this.quad(...q.map(s), q, c); }
      return this;
    }
    tilt(px, pz, angle, f) { const s = Math.sin(angle), c = Math.cos(angle), old = this.tf; this.tf = (p) => [px + (p[0] - px) * c - (p[2] - pz) * s, p[1], pz + (p[0] - px) * s + (p[2] - pz) * c]; f(this); this.tf = old; return this; }
    lean(py, pz, angle, f) { const s = Math.sin(angle), c = Math.cos(angle), old = this.tf; this.tf = (p) => [p[0], py + (p[1] - py) * c - (p[2] - pz) * s, pz + (p[1] - py) * s + (p[2] - pz) * c]; f(this); this.tf = old; return this; }
    as(part, f) { this.part = part; f(this); this.part = 0; return this; }
  }

  function iceTruck() {            // fährt Richtung +y, Verkaufsfenster auf der Seite -x
    const m = new Mesh(), cream = '#fff4e2', pink = '#ff9eb5';
    m.box(0, 0, 0.42, 1.9, 5.3, 0.28, '#4d4249').box(0, 2.78, 0.5, 2.1, 0.16, 0.3, '#dfe5e8').box(0, -2.7, 0.5, 2.1, 0.14, 0.3, '#dfe5e8');
    m.box(0, -0.65, 0.7, 2.2, 3.9, 1.9, cream).box(0, -0.65, 0.7, 2.26, 3.96, 0.55, 'T').box(0, -0.65, 1.25, 2.28, 3.98, 0.09, '#ffffff');
    m.box(0, -0.65, 2.6, 2.4, 4.1, 0.14, pink).box(0, -0.65, 2.74, 2.05, 3.7, 0.12, '#ffffff');
    for (let i = 0; i < 9; i++) m.ball(-1.2, -2.5 + i * 0.46, 2.6, 0.17, i % 2 ? '#ffffff' : pink, 8).ball(1.2, -2.5 + i * 0.46, 2.6, 0.17, i % 2 ? '#ffffff' : pink, 8);
    m.box(0, 1.78, 0.7, 2.12, 1.0, 0.95, 'T').box(0, 2.46, 0.7, 2.0, 0.5, 0.72, 'T').cyl('x', -1, 2.46, 1.38, 0.25, 0.25, 2, 'T', 12);
    m.lean(2.2, 1.6, 0.35, (q) => q.box(0, 2.18, 1.6, 1.9, 0.08, 0.95, '#a9dcec')); m.box(0, 1.55, 1.65, 1.95, 0.7, 0.9, '#a9dcec').box(0, 1.6, 2.52, 2.1, 1.0, 0.12, cream);
    for (const s of [-1, 1]) {
      m.ball(s * 0.72, 2.72, 1.05, 0.19, '#fff3b0', 10).box(s * 1.16, 1.95, 1.6, 0.18, 0.1, 0.26, '#4d4249').ball(s * 0.8, -2.62, 0.95, 0.1, '#e23b2e', 8);
      for (const y of [-1.75, 1.75]) m.cyl('x', s * 0.98 - 0.15, y, 0.43, 0.43, 0.43, 0.3, '#2c2a30', 18).cyl('x', s * 1.0 - (s > 0 ? -0.14 : 0.16), y, 0.43, 0.24, 0.24, 0.04, '#ffffff', 14);
    }
    m.box(-1.12, -0.75, 1.4, 0.05, 2.3, 0.95, '#6b4a3e').box(-1.36, -0.75, 1.3, 0.55, 2.5, 0.09, '#ffffff').box(-1.13, 0.75, 1.35, 0.05, 0.5, 0.95, '#2b3a42').box(-1.16, 0.75, 1.95, 0.03, 0.36, 0.06, pink).box(-1.16, 0.75, 1.75, 0.03, 0.36, 0.06, '#ffffff').box(-1.16, 0.75, 1.55, 0.03, 0.36, 0.06, '#8ad0b8');
    for (let i = 0; i < 3; i++) m.cyl('z', -1.42, -1.5 + i * 0.28, 1.39, 0.05, 0.1, 0.2, '#e0a458', 8).ball(-1.42, -1.5 + i * 0.28, 1.65, 0.11, ['#ff9eb5', '#ffffff', '#8ad0b8'][i], 8);
    m.box(-0.98, -0.5, 1.4, 0.2, 0.46, 0.5, '#ffffff').ball(-0.98, -0.5, 2.05, 0.19, '#d9a27c', 10).cyl('z', -0.98, -0.5, 2.15, 0.19, 0.21, 0.16, '#ffffff', 10);
    m.tilt(-1.12, 2.5, 0.38, (q) => { for (let i = 0; i < 8; i++) q.box(-1.7, -1.93 + i * 0.34, 2.46, 1.2, 0.34, 0.05, i % 2 ? '#ffffff' : 'T'); });
    m.cyl('z', 0, -0.65, 2.86, 0.08, 0.6, 1.35, ['#e0a458', '#d2914a'], 16).cyl('z', 0, -0.65, 4.15, 0.66, 0.66, 0.12, '#c98540', 16);
    m.ball(0, -0.65, 4.55, 0.66, '#ff9eb5', 16).ball(0.05, -0.62, 5.3, 0.55, '#fff3d6', 16).ball(-0.03, -0.66, 5.92, 0.43, '#8ad0b8', 14).ball(0, -0.65, 6.42, 0.15, '#d93a26', 10);
    m.cyl('z', -3.4, 1.5, 0, 0.05, 0.05, 2.4, '#ffffff', 8).cyl('z', -3.4, 1.5, 2.1, 1.35, 0.05, 0.6, ['T', '#ffffff'], 12).cyl('z', -3.4, 1.5, 0.72, 0.5, 0.5, 0.06, '#ffffff', 14);
    for (const [x, y] of [[-3.4, 0.55], [-3.4, 2.45], [-4.3, 1.5]]) m.cyl('z', x, y, 0, 0.2, 0.2, 0.45, pink, 10);
    return m;
  }
  /** Körper aus Querschnitten entlang der Fahrtrichtung: [y, halbe Breite, unten, oben, Rundung]. */
  function loft(m, secs, color, cx) {
    const c = hex(color), X = cx || 0, ring = secs.map(([y, w, a, b, r]) => { const h = b - a; return [[-w * 0.94, a], [-w, a + h * 0.3], [-w * 0.985, b - r], [-w + r * 1.1, b - r * 0.18], [-w * 0.45, b], [w * 0.45, b], [w - r * 1.1, b - r * 0.18], [w * 0.985, b - r], [w, a + h * 0.3], [w * 0.94, a]].map(([x, z]) => [X + x, y, z]); });
    const K = ring[0].length, sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], nn = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const face = (i, k) => nn(cr(sub(ring[i][(k + 1) % K], ring[i][k]), sub(ring[i + 1][k], ring[i][k])));
    const F = []; for (let i = 0; i < ring.length - 1; i++) { F.push([]); for (let k = 0; k < K; k++) F[i].push(face(i, k)); }
    const N = (i, k) => { const s = [0, 0, 0]; for (const a of [i - 1, i]) if (F[a]) for (const q of [k, (k + K - 1) % K]) { const f = F[a][q]; s[0] += f[0]; s[1] += f[1]; s[2] += f[2]; } return nn(s); };
    for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < K - 1; k++) { const e = k + 1; m.quad(ring[i][k], ring[i][e], ring[i + 1][e], ring[i + 1][k], [N(i, k), N(i, e), N(i + 1, e), N(i + 1, k)], c); }
    for (const [i, d] of [[0, -1], [ring.length - 1, 1]]) for (let k = 1; k < K - 1; k++) m.tri(ring[i][0], ring[i][k], ring[i][k + 1], [[0, d, 0], [0, d, 0], [0, d, 0]], c);
    return m;
  }
  const shadow = (m, w, d, a) => { const n = 12, c = [-3, a, 0], z = [-3, 0, 0], p = (i, r) => { const t = i / n * TAU, e = 0.55; return [Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** e * w * r, Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** e * d * r, 0.03]; }; for (let i = 0; i < n; i++) { const N = [0, 0, 1], q = (v, col) => m.v.push(...v, ...N, ...col, 0); q([0, 0, 0.03], c); q(p(i, 0.75), c); q(p(i + 1, 0.75), c); q(p(i, 0.75), c); q(p(i, 1.12), z); q(p(i + 1, 1.12), z); q(p(i, 0.75), c); q(p(i + 1, 1.12), z); q(p(i + 1, 0.75), c); } return m; };

  /** Mensch, 1,75 m groß. Teile: 1/2 Oberschenkel, 6/7 Unterschenkel, 4/5 Arme. low = weniger Dreiecke für die Ferne. */
  function person(o, low) {
    const m = new Mesh(), n = low ? 5 : 10, e = low ? 6 : 12, { skin, hair } = o, shoe = o.shoe || '#2b2b30', leg = o.skirt ? skin : 'U', b = o.kid ? 0.72 : 1;
    if (b !== 1) m.tf = (p) => p.map((x) => x * b);
    for (const [s, up, down] of [[-1, 1, 6], [1, 2, 7]]) {
      m.as(up, (q) => q.cyl('z', s * 0.095, 0, 0.45, 0.068, 0.095, 0.45, leg, n));
      m.as(down, (q) => { q.cyl('z', s * 0.095, 0, 0.07, 0.05, 0.068, 0.39, leg, n); if (low) q.box(s * 0.095, 0.05, 0, 0.1, 0.26, 0.09, shoe); else q.ball(s * 0.095, 0.075, 0.055, 0.068, shoe, 8, 0.8).ball(s * 0.095, -0.02, 0.06, 0.066, shoe, 8, 0.9).box(s * 0.095, 0.03, 0, 0.11, 0.24, 0.03, '#e9e6df'); });
      m.as(s < 0 ? 5 : 4, (q) => { q.ball(s * 0.215, 0, 1.4, 0.072, 'T', low ? 4 : 8); q.cyl('z', s * 0.235, 0, 1.12, 0.047, 0.06, 0.29, 'T', n); q.lean(0, 1.13, -0.5, (r) => r.cyl('z', s * 0.24, 0, 0.88, 0.036, 0.047, 0.25, o.sleeve ? 'T' : skin, n).ball(s * 0.24, 0, 0.85, 0.046, skin, low ? 4 : 8)); });
    }
    const f = o.female, body = (z, w, d) => [z, w, d], rows = f ? [body(0.84, 0.165, 0.115), body(0.94, 0.175, 0.12), body(1.08, 0.135, 0.095), body(1.25, 0.17, 0.12), body(1.38, 0.185, 0.1), body(1.47, 0.09, 0.07)] : [body(0.84, 0.155, 0.11), body(0.95, 0.16, 0.115), body(1.1, 0.165, 0.11), body(1.28, 0.2, 0.125), body(1.4, 0.205, 0.105), body(1.49, 0.09, 0.07)];
    const tube = (list, col) => { const c = hex(col); for (let i = 0; i < list.length - 1; i++) for (let k = 0; k < e; k++) { const p = (r, j) => { const a = j / e * TAU; return [Math.cos(a) * r[1], Math.sin(a) * r[2], r[0]]; }, N = (j) => { const a = j / e * TAU; return [Math.cos(a), Math.sin(a), (list[i][1] - list[i + 1][1]) / (list[i + 1][0] - list[i][0]) * 0.8]; }; m.quad(p(list[i], k), p(list[i], k + 1), p(list[i + 1], k + 1), p(list[i + 1], k), [N(k), N(k + 1), N(k + 1), N(k)], c); } };
    if (o.skirt) tube([[0.52, 0.27, 0.22], [0.98, 0.16, 0.12]], 'U'); else tube([rows[0], [0.96, rows[1][1] + 0.004, rows[1][2] + 0.004]], 'U'); tube([[0.93, rows[1][1] + 0.012, rows[1][2] + 0.012], ...rows.slice(2)], 'T');
    m.cyl('z', 0, 0, 1.45, 0.052, 0.05, 0.1, skin, n).ball(0, 0.012, 1.63, 0.105, skin, low ? 6 : 12, 1.2);
    if (o.cap) { m.ball(0, 0, 1.68, 0.113, o.cap, low ? 6 : 10, 0.85).box(0, 0.13, 1.69, 0.15, 0.13, 0.018, o.cap); } else { m.ball(0, -0.022, 1.672, 0.113, hair, low ? 6 : 12, 1.0); if (o.long) { m.ball(0, -0.065, 1.53, 0.1, hair, low ? 4 : 10, 1.5); } else if (o.bun) m.ball(0, -0.1, 1.76, 0.055, hair, 6); }
    if (!low) { m.ball(0, 0.118, 1.62, 0.018, skin, 6); for (const s of [-1, 1]) m.ball(s * 0.038, 0.1, 1.645, 0.0115, '#26231f', 4); }
    if (o.pack) m.box(0, -0.17, 1.02, 0.27, 0.15, 0.4, o.pack).box(0, -0.255, 1.06, 0.2, 0.04, 0.2, '#2f3742'); if (o.bag) m.box(0.3, 0.02, 0.55, 0.07, 0.25, 0.26, o.bag).box(0.3, 0.02, 0.8, 0.015, 0.14, 0.14, o.bag);
    m.tf = null; return m;
  }
  const PEOPLE = [
    { skin: '#e8b793', hair: '#3a2a22', sleeve: 1 }, { skin: '#8d5a3c', hair: '#1d1b20', female: 1, long: 1, bag: '#b5493b' }, { skin: '#f3cdb0', hair: '#c98540', female: 1, long: 1, skirt: 1 }, { skin: '#c98f68', hair: '#26211f', pack: '#3f6f8f' },
    { skin: '#f0c6a4', hair: '#7b5a3a', cap: '#2f4d6b' }, { skin: '#6b432d', hair: '#17151a', sleeve: 1, shoe: '#f1efe9' }, { skin: '#e9bd9a', hair: '#8f8f94', female: 1, bun: 1, sleeve: 1, bag: '#5b6b52' }, { skin: '#dda57c', hair: '#33251e', kid: 1, pack: '#e0a13a' },
  ];

  /** Autos in echter Größe (Meter), fahren Richtung +y. */
  function car(kind, low) {
    const m = new Mesh(), dark = '#23262b', V = { limousine: 0, kompakt: 1, suv: 2, transporter: 3, taxi: 0 }[kind], paint = kind === 'taxi' ? '#f0dfa6' : 'T';
    const L = [2.24, 2.0, 2.2, 2.42][V], up = [0, 0, 0.13, 0.1][V], W = [0.9, 0.87, 0.94, 0.97][V], glass = 'G';
    const belt = [0.92, 0.94, 1.08, 1.12][V], hood = [0.86, 0.88, 1.06, 1.12][V], top = [1.44, 1.48, 1.7, 2.18][V];
    if (V === 3) loft(m, [[-L, W * 0.93, 0.34, top - 0.1, 0.06], [-L + 0.1, W, 0.28, top, 0.12], [0.62, W, 0.26, top, 0.14], [1.02, W, 0.26, top - 0.2, 0.16], [1.62, W, 0.26, 1.24, 0.12], [2.2, W * 0.95, 0.3, 1.04, 0.14], [L, W * 0.84, 0.4, 0.82, 0.1]], paint);
    else loft(m, [[-L, W * 0.84, 0.44 + up, belt - 0.14, 0.07], [-L + 0.12, W * 0.95, 0.3 + up, belt + 0.02, 0.1], [-L * 0.6, W, 0.24 + up, belt + 0.03, 0.1], [0, W, 0.23 + up, belt, 0.08], [L * 0.45, W, 0.24 + up, hood + 0.03, 0.1], [L * 0.8, W * 0.96, 0.27 + up, hood - 0.06, 0.14], [L - 0.06, W * 0.85, 0.34 + up, hood - 0.18, 0.12], [L, W * 0.74, 0.42 + up, hood - 0.28, 0.08]], paint);
    const r0 = [-1.72, -1.93, -2.08][V], r1 = [-1.02, -1.55, -1.75][V], f0 = [0.42, 0.42, 0.45][V], f1 = [1.16, 1.12, 1.14, 1.5][V], g = W - 0.1;
    if (V < 3) {                   // Glaskuppel, Dach und Säulen
      loft(m, [[r0, g * 0.93, belt - 0.05, belt + 0.02, 0.02], [r1, g * 0.86, belt - 0.05, top - 0.05, 0.13], [-0.3, g * 0.87, belt - 0.05, top - 0.01, 0.13], [f0 - 0.1, g * 0.86, belt - 0.05, top - 0.05, 0.13], [f1, g * 0.95, belt - 0.08, belt - 0.01, 0.02]], glass);
      loft(m, [[r1 - 0.06, g * 0.7, top - 0.1, top - 0.05, 0.02], [r1 + 0.15, g * 0.78, top - 0.1, top, 0.03], [-0.3, g * 0.79, top - 0.08, top + 0.03, 0.03], [f0 - 0.2, g * 0.76, top - 0.1, top, 0.03], [f0 + 0.02, g * 0.7, top - 0.13, top - 0.06, 0.02]], paint);
      if (!low) for (const s of [-1, 1]) { m.box(s * (g * 0.9), -0.32, belt - 0.02, 0.05, 0.09, top - belt - 0.1, paint); if (V) m.box(s * g * 0.89, r1 + 0.12, belt - 0.02, 0.06, 0.2, top - belt - 0.12, paint); }
    } else { for (const s of [-1, 1]) m.box(s * W * 0.985, 0.62, 1.2, 0.05, 0.75, 0.62, glass); m.lean(1.3, 1.6, 0.55, (q) => q.box(0, 1.345, 1.24, W * 1.72, 0.04, 0.86, glass)); if (!low) m.box(0, -L - 0.005, 1.2, W * 1.4, 0.03, 0.55, glass).box(0, -L - 0.01, 0.5, 0.03, 0.03, 1.5, dark); }
    const wy = [1.36, 1.24, 1.36, 1.5][V], wr = [0.33, 0.32, 0.38, 0.35][V], n = low ? 7 : 16;
    for (const s of [-1, 1]) for (const y of [-wy, wy]) { m.cyl('x', s > 0 ? W - 0.3 : -W - 0.012, y, wr + 0.01, wr + 0.065, wr + 0.065, 0.312, dark, n).cyl('x', s > 0 ? W - 0.2 : -W - 0.03, y, wr, wr, wr, 0.23, '#17181b', n); if (!low) { m.cyl('x', s > 0 ? W + 0.028 : -W - 0.036, y, wr, wr * 0.66, wr * 0.66, 0.008, '#c9ced3', 12).cyl('x', s > 0 ? W + 0.034 : -W - 0.042, y, wr, wr * 0.2, wr * 0.2, 0.008, '#6f767d', 8); } }
    const lz = V === 3 ? 0.8 : hood - 0.26; for (const s of [-1, 1]) { m.box(s * W * 0.62, L - 0.035, lz, 0.36, 0.09, 0.13, '#fdf8e0').box(s * W * 0.7, -L + 0.03, belt - 0.2, 0.3, 0.09, 0.14, '#d3271f'); if (!low) m.box(s * (W + 0.1), f1 - 0.28, belt - 0.02, 0.17, 0.1, 0.13, paint); }
    if (!low) { m.box(0, L - 0.01, lz - 0.14, W * 0.8, 0.05, 0.12, dark).box(0, L + 0.005, lz - 0.24, 0.46, 0.03, 0.1, '#f4f4f0').box(0, -L - 0.005, belt - 0.34, 0.46, 0.03, 0.1, '#f4f4f0').box(0, 0, 0.2 + up * 0.8, W * 1.9, wy * 1.45, 0.09, dark); }
    if (kind === 'taxi') m.box(0, -0.25, top + 0.02, 0.5, 0.16, 0.14, '#ffd23c');
    return m;
  }
  /** Lieferwagen mit Kofferaufbau, 7,8 m lang, fährt Richtung +y. */
  function lorry(low) {
    const m = new Mesh(), dark = '#23262b', n = low ? 8 : 18;
    m.box(0, -0.2, 0.55, 1.0, 7.2, 0.22, '#3a3f46');
    loft(m, [[-3.9, 1.2, 0.95, 3.3, 0.1], [-3.8, 1.25, 0.9, 3.36, 0.12], [1.5, 1.25, 0.9, 3.36, 0.12], [1.62, 1.2, 0.95, 3.3, 0.1]], '#fbfbf8'); loft(m, [[-3.6, 1.262, 1.25, 1.75, 0.05], [1.3, 1.262, 1.25, 1.75, 0.05]], 'T');
    loft(m, [[1.72, 1.08, 0.5, 2.5, 0.16], [2.5, 1.12, 0.46, 2.56, 0.2], [2.95, 1.12, 0.45, 2.42, 0.22], [3.5, 1.1, 0.45, 1.62, 0.18], [3.85, 1.04, 0.5, 1.4, 0.14]], 'T');
    m.lean(3.25, 2, 0.6, (q) => q.box(0, 3.27, 1.52, 1.92, 0.05, 0.98, 'G')); for (const s of [-1, 1]) m.box(s * 1.115, 2.62, 1.45, 0.03, 0.75, 0.72, 'G').box(s * 0.78, 3.86, 0.78, 0.36, 0.08, 0.2, '#fdf8e0').box(s * 0.95, -3.93, 0.98, 0.18, 0.05, 0.28, '#d3271f').box(s * 1.32, 2.95, 1.5, 0.12, 0.1, 0.42, dark);
    m.box(0, 3.88, 0.6, 1.1, 0.05, 0.16, dark).box(0, -3.92, 1.0, 2.2, 0.04, 2.15, '#dfe3e2').box(0, -3.95, 1.0, 0.04, 0.03, 2.15, '#9aa3a6'); loft(m, [[1.7, 0.95, 2.45, 2.7, 0.1], [2.2, 0.95, 2.45, 3.25, 0.2], [2.35, 0.9, 2.45, 2.6, 0.05]], '#fbfbf8');
    for (const y of [-2.5, 2.75]) for (const s of [-1, 1]) { m.cyl('x', s > 0 ? 0.82 : -1.16, y, 0.48, 0.48, 0.48, 0.34, dark, n); if (!low) m.cyl('x', s > 0 ? 1.12 : -1.19, y, 0.48, 0.26, 0.24, 0.06, '#dfe3e6', 14).cyl('x', s > 0 ? 1.17 : -1.23, y, 0.48, 0.1, 0.09, 0.05, 'T', 10); }
    return m;
  }
  /** Tonnendach aus vielen schmalen Streifen, Achse entlang x. */
  function vault(m, x, y, z, w, d, rise, color, n = 14) {
    const c = hex(color), R = (d * d / 4 + rise * rise) / (2 * rise), a0 = Math.asin(d / 2 / R), p = (i) => { const a = -a0 + 2 * a0 * i / n; return [y + Math.sin(a) * R, z + Math.cos(a) * R - R + rise, Math.sin(a), Math.cos(a)]; };
    for (let i = 0; i < n; i++) { const a = p(i), b = p(i + 1); m.quad([x - w / 2, a[0], a[1]], [x + w / 2, a[0], a[1]], [x + w / 2, b[0], b[1]], [x - w / 2, b[0], b[1]], [[0, a[2], a[3]], [0, a[2], a[3]], [0, b[2], b[3]], [0, b[2], b[3]]], c); for (const s of [-1, 1]) m.tri([x + s * w / 2, y, z], [x + s * w / 2, a[0], a[1]], [x + s * w / 2, b[0], b[1]], [[s, 0, 0], [s, 0, 0], [s, 0, 0]], c); }
    return m;
  }
  const bush = (m, x, y, s) => m.ball(x, y, 0.55 * s, 0.8 * s, '#5c9a4e', 10, 0.85).ball(x + 0.55 * s, y + 0.2 * s, 0.45 * s, 0.6 * s, '#6fae5a', 9, 0.85);
  const leafTree = (m, x, y, s, c) => { m.cyl('z', x, y, 0, 0.22 * s, 0.13 * s, 2.6 * s, '#7a5a3c', 8).ball(x, y, 3.7 * s, 1.75 * s, c || '#5c9a4e', 12, 0.95).ball(x + 0.95 * s, y + 0.4 * s, 3.2 * s, 1.15 * s, '#6fae5a', 10).ball(x - 0.85 * s, y - 0.5 * s, 3.3 * s, 1.2 * s, '#4f8c46', 10).ball(x + 0.1 * s, y - 0.2 * s, 4.7 * s, 1.15 * s, '#79b863', 10); return m; };

  /** Großlager: Halle mit Rolltoren, Büro mit Glasfront, Hof mit parkenden LKW. Die Straße liegt bei +y. */
  function depot() {
    const m = new Mesh(); m.box(0, 0, 0, 58, 42, 0.14, '#b9bcbd').box(0, 10.6, 0.14, 57, 20, 0.03, '#94999d');
    m.box(0, -10, 0.14, 54, 20, 10.4, '#eef0ee').box(0, -10, 0.14, 54.1, 20.1, 1.1, '#aab2b7').box(0, -10, 8.5, 54.16, 20.16, 1.5, 'T').box(0, -10, 10.5, 54.6, 20.6, 0.35, '#d5dadb');
    for (let i = 0; i < 27; i++) m.box(-26 + i * 2, 0.06, 1.3, 0.09, 0.12, 7.1, '#dbe0df');
    for (let i = 0; i < 4; i++) vault(m, -18.5 + i * 12.4, -10, 10.8, 5, 14, 1.3, '#bfe0ec'); for (let i = 0; i < 3; i++) m.box(-12.3 + i * 12.4, -14, 10.85, 3, 3, 1.3, '#c9cfd1').cyl('z', -12.3 + i * 12.4, -14, 12.1, 1.05, 1.05, 0.25, '#7f8c94', 16);
    for (let i = 0; i < 7; i++) { const x = -22.5 + i * 5; m.box(x, 0.25, 1.1, 3.6, 0.3, 4.2, '#52616b').box(x, 0.45, 1.2, 3, 0.1, 3.8, i % 3 ? '#f4f5f3' : '#cdd4d6'); for (let k = 1; k < 5; k++) m.box(x, 0.52, 1.2 + k * 0.75, 3, 0.03, 0.05, '#b5bdc0'); m.box(x, 0.8, 0.2, 3.2, 1.2, 0.95, '#3a4148').box(x, 0.6, 5.2, 4, 1.3, 0.16, 'T').cyl('z', x - 2.2, 1.7, 0.14, 0.13, 0.13, 1, '#ffc93c', 8).cyl('z', x + 2.2, 1.7, 0.14, 0.13, 0.13, 1, '#ffc93c', 8); }
    loft(m, [[-7.5, 5.6, 0.1, 7.4, 0.3], [2.6, 5.6, 0.1, 7.4, 0.3]].map(([y, w, a, b, r]) => [y, w, a, b, r]), '#fbfaf5', 21); for (const z of [1.1, 4.4]) m.box(21, 2.62, z, 10.2, 0.08, 2.3, 'G').box(26.62, -2, z, 0.08, 8, 2.3, 'G'); m.box(21, 3.4, 3.5, 5, 1.9, 0.18, 'T').box(21, -2.4, 7.4, 11.4, 10.4, 0.3, 'T');
    m.box(-12, 0.2, 6.4, 12, 0.3, 1.8, '#ffffff'); for (let i = 0; i < 4; i++) m.box(-16 + i * 2.7, 0.4, 6.8, 1.7, 0.1, 1, 'T');
    const lkw = (x, y) => { const t = lorry(true); for (let i = 0; i < t.v.length; i += 10) m.v.push(t.v[i] + x, t.v[i + 1] + y, t.v[i + 2] + 0.16, ...t.v.slice(i + 3, i + 10)); }; for (const x of [-22.5, -12.5, 7.5]) lkw(x, 5.6);
    for (let i = 0; i < 8; i++) m.box(-25 + i * 5, 6, 0.18, 0.14, 8.5, 0.01, '#f4f4f0'); for (const [x, y] of [[-27, 19], [27, 19], [27, 12], [-27, 13]]) leafTree(m, x, y, 1.15); for (let i = 0; i < 6; i++) bush(m, 12 + i * 2.3, 19.6, 0.9);
    m.cyl('z', -9.5, 20, 0.14, 0.18, 0.18, 7, '#7f8c94', 10).box(-9.5, 20, 5.8, 5, 0.4, 2.4, 'T').box(-9.5, 20.24, 6.3, 3.6, 0.06, 0.5, '#ffffff').box(-9.5, 20.24, 7.1, 2.4, 0.06, 0.4, '#ffffff');
    for (const [x, y, c] of [[14, 9, '#c58d4c'], [15.6, 9.2, '#d8a566'], [14.7, 10.8, '#c58d4c']]) for (let k = 0; k < 2; k++) m.box(x, y, 0.16 + k * 1.1, 1.3, 1.1, 1.0, c); return m;
  }
  const CARS = ['limousine', 'kompakt', 'suv', 'transporter', 'taxi'];

  // ---------- Stromanlagen: je drei Stufen Solar und Wind. Panels schauen nach Süden (-y). ----------
  function panel() {               // Stufe 1: vier blaue Module auf einem einfachen Gestell
    const m = new Mesh(), rail = '#9aa8b0';
    for (const x of [-2.2, 0, 2.2]) m.box(x, 0.75, 0, 0.1, 0.1, 1.62, rail).box(x, -0.75, 0, 0.1, 0.1, 0.74, rail).box(x, 0, 0, 0.3, 1.9, 0.12, '#b9bdb8');
    return m.lean(0, 1.15, 0.52, (q) => {
      q.box(0, -0.6, 1.08, 5.6, 0.08, 0.08, rail).box(0, 0.6, 1.08, 5.6, 0.08, 0.08, rail);
      for (let i = 0; i < 4; i++) { const x = -2.16 + i * 1.44; q.box(x, 0, 1.16, 1.38, 2.3, 0.06, '#e4eaee'); for (let k = 0; k < 6; k++) q.box(x - 0.32 + (k % 2) * 0.64, -0.74 + (k >> 1) * 0.74, 1.22, 0.6, 0.69, 0.015, (i + k) % 2 ? '#2a5fae' : '#2f69bd'); }
    });
  }
  function panel2() {              // Stufe 2: großer Tisch mit schwarzen Modulen und Wechselrichter
    const m = new Mesh(), rail = '#7f8c94';
    for (const x of [-3, 0, 3]) m.box(x, 1.15, 0, 0.16, 0.16, 2.3, rail).box(x, -1.15, 0, 0.16, 0.16, 0.98, rail).box(x, 0, 0, 0.45, 3, 0.14, '#b9bdb8');
    m.box(3.3, 1.5, 0.35, 0.7, 0.3, 1, '#f4f7f8').box(3.3, 1.5, 1.35, 0.74, 0.34, 0.14, 'T').box(3.3, 1.34, 0.85, 0.3, 0.03, 0.2, '#59d18b');
    return m.lean(0, 1.6, 0.52, (q) => {
      q.box(0, 0, 1.52, 8, 3.9, 0.08, '#1b1e24').box(0, -1.99, 1.5, 8.04, 0.09, 0.14, 'T').box(0, 1.99, 1.5, 8.04, 0.09, 0.14, 'T');
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const x = -3.3 + i * 1.32, y = -0.96 + j * 1.92; q.box(x, y, 1.6, 1.25, 1.84, 0.03, (i + j) % 2 ? '#141a2b' : '#19213a'); for (let k = -1; k < 2; k++) q.box(x + k * 0.33, y, 1.63, 0.02, 1.84, 0.008, '#56617e'); q.box(x, y, 1.63, 1.25, 0.03, 0.008, '#56617e'); }
    });
  }
  function tracker() {             // Stufe 3: dreht sich auf einem Mast mit der Sonne
    const m = new Mesh();
    m.cyl('z', 0, 0, 0, 1.25, 1.15, 0.35, '#c5c9c4', 18).cyl('z', 0, 0, 0.35, 0.34, 0.27, 3, '#eef2f4', 14).cyl('z', 0, 0, 2.95, 0.46, 0.46, 0.4, 'T', 14).cyl('x', -1.5, 0, 3.6, 0.17, 0.17, 3, '#7f8c94', 10).box(0, 0.5, 0.35, 0.7, 0.45, 1.1, '#f4f7f8').box(0, 0.74, 0.9, 0.35, 0.03, 0.22, '#59d18b');
    return m.lean(0, 3.6, 0.72, (q) => {
      for (const x of [-2.4, -0.8, 0.8, 2.4]) q.box(x, 0, 3.68, 0.1, 4.2, 0.12, '#9aa8b0');
      q.box(0, 0, 3.8, 7, 4.4, 0.07, '#e4eaee');
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = -2.76 + i * 1.38, y = -1.44 + j * 1.44; q.box(x, y, 3.87, 1.3, 1.36, 0.03, (i + j) % 2 ? '#243a8f' : '#2c2f86'); q.box(x, y, 3.9, 1.3, 0.025, 0.008, '#8f9be0').box(x, y, 3.9, 0.025, 1.36, 0.008, '#8f9be0'); }
      q.box(0, 2.24, 3.76, 7.04, 0.08, 0.16, 'T').box(0, -2.24, 3.76, 7.04, 0.08, 0.16, 'T');
    });
  }
  /** Ein Rotorblatt aus Querschnitten [Höhe über der Nabe, Tiefe, Dicke, Verdrehung], dreimal um die Nabe. */
  function rotor(m, H, y, secs, tip) {
    const point = ([z, w, t, turn], k) => { const a = k / 6 * TAU, x = Math.cos(a) * w / 2 - w * 0.18, d = Math.sin(a) * t / 2; return [x * Math.cos(turn) - d * Math.sin(turn), y + x * Math.sin(turn) + d * Math.cos(turn), H + z]; };
    return m.as(3, (q) => { for (let b = 0; b < 3; b++) {
      const s = Math.sin(b * TAU / 3), c = Math.cos(b * TAU / 3); q.tf = (p) => [p[0] * c - (p[2] - H) * s, p[1], H + p[0] * s + (p[2] - H) * c];
      for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < 6; k++) {
        const P = [point(secs[i], k), point(secs[i], k + 1), point(secs[i + 1], k + 1), point(secs[i + 1], k)], u = (k + 0.5) / 6 * TAU + secs[i][3], col = hex(tip && (tip.includes(i)) ? '#d93a26' : '#fbfcfc');
        q.quad(...P, [Math.cos(u), Math.sin(u), 0], col);
      }
      q.tf = null;
    } });
  }
  function smallTurbine() {        // Stufe 1: schlanker Mast mit Windfahne
    const H = 17, m = new Mesh(H); m.speed = 2.6;
    m.box(0, 0, 0, 1.5, 1.5, 0.3, '#c5c9c4').cyl('z', 0, 0, 0.3, 0.24, 0.13, H - 0.6, '#dfe5e8', 10);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5, n = 8; for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; m.box(Math.cos(a) * 4 * f, Math.sin(a) * 4 * f, 11 * (1 - f) - 0.7, 0.05, 0.05, 1.45, '#8c9aa3'); } m.box(Math.cos(a) * 4, Math.sin(a) * 4, 0, 0.5, 0.5, 0.22, '#c5c9c4'); }
    m.cyl('y', 0, -0.9, H, 0.36, 0.26, 1.9, '#ffffff', 12).cyl('y', 0, 1, H, 0.06, 0.06, 2.2, '#8c9aa3', 6).box(0, 3.2, H - 0.75, 0.08, 1.5, 1.7, 'T').box(0, 3.2, H - 0.1, 0.1, 1.52, 0.3, '#ffffff').ball(0, -1, H, 0.38, 'T', 10);
    return rotor(m, H, -1.0, [[0.2, 0.3, 0.22, 0.5], [1.1, 0.62, 0.16, 0.4], [3, 0.42, 0.09, 0.2], [4.6, 0.2, 0.04, 0.1]]);
  }
  function turbine() {
    const H = 62, m = new Mesh(H);
    m.cyl('z', 0, 0, 0, 3.4, 3.4, 0.8, '#cfd6d9', 16).cyl('z', 0, 0, 0.8, 1.9, 1.05, H - 1.5, '#f6f8f9', 16).box(0, 1.4, H - 1.4, 2.4, 6, 2.8, '#ffffff').box(0, 4.0, H - 1.4, 2.44, 0.9, 2.84, 'T');
    return m.as(3, (q) => { q.ball(0, -1.9, H, 1.5, '#ffffff', 12); const old = q.tf; for (let k = 0; k < 3; k++) { const a = k * TAU / 3, s = Math.sin(a), c = Math.cos(a); q.tf = (p) => [p[0] * c - (p[2] - H) * s, p[1], H + p[0] * s + (p[2] - H) * c]; q.box(0.2, -2.1, H + 1, 2.2, 0.35, 12, '#ffffff').box(0.05, -2.1, H + 13, 1.7, 0.28, 10, '#ffffff').box(-0.05, -2.1, H + 23, 1.1, 0.2, 6, '#f7faf9').box(-0.05, -2.1, H + 29, 1.0, 0.22, 2.4, '#d93a26'); } q.tf = old; });
  }
  function bigTurbine() {          // Stufe 3: hohes Windrad mit roten Blattspitzen, Trafo und Warnlicht
    const H = 105, m = new Mesh(H); m.speed = 0.6;
    m.cyl('z', 0, 0, 0, 6.5, 6, 0.7, '#c5c9c4', 24).cyl('z', 0, 0, 0.7, 2.9, 2.5, 34, '#eef2f4', 24).cyl('z', 0, 0, 34.7, 2.5, 2.1, 34, '#f6f8f9', 24).cyl('z', 0, 0, 68.7, 2.1, 1.6, H - 71, '#fbfcfc', 24).cyl('z', 0, 0, 40, 2.47, 2.42, 3, '#d93a26', 24);
    m.box(0, -2.85, 1.6, 1.3, 0.25, 2.5, '#52697a').box(0, -3.7, 0.7, 1.5, 1.6, 0.85, '#9aa8b0').box(8.5, 1.5, 0, 4, 3, 2.8, '#e6e2d6').box(8.5, 1.5, 2.8, 4.4, 3.4, 0.3, 'T').box(8.5, -0.02, 0.2, 1.4, 0.08, 2.1, '#52697a');
    loft(m, [[-2.6, 1.7, H - 1.7, H + 1.7, 0.5], [-1.4, 2.2, H - 2.2, H + 2.1, 0.6], [6, 2.2, H - 2.2, H + 2.2, 0.6], [9.6, 1.6, H - 1.5, H + 2.0, 0.5]], '#ffffff'); loft(m, [[4.2, 2.24, H - 2.24, H + 2.24, 0.6], [6, 2.24, H - 2.24, H + 2.24, 0.6]], 'T');
    m.box(0, 8, H + 2, 2.6, 2.6, 0.2, '#9aa8b0').ball(0, 5.2, H + 2.7, 0.55, '#e23b2e', 8);
    m.as(3, (q) => q.ball(0, -3.6, H, 2.3, '#ffffff', 16));
    return rotor(m, H, -3.7, [[1.4, 2.2, 2.0, 0.35], [6, 2.9, 1.5, 0.3], [12, 3.8, 1.0, 0.24], [26, 2.6, 0.6, 0.12], [38, 1.9, 0.4, 0.06], [43, 1.5, 0.3, 0.04], [48, 1.1, 0.2, 0.02], [51, 0.4, 0.1, 0]], [4, 6]);
  }
  function storage() {
    const m = new Mesh(); m.box(0, 0, 0, 26, 17, 0.25, '#cfd3cd');
    for (let i = 0; i < 3; i++) { const x = -3 + i * 6; m.box(x, -2, 0.25, 4.6, 10, 3.2, '#f7f9f8').box(x, -2, 2.6, 4.66, 10.06, 0.45, 'T').box(x, -7.05, 0.9, 1.6, 0.1, 1.2, '#2f8f5b'); for (let k = 0; k < 4; k++) m.box(x, -5.4 + k * 2.3, 3.45, 2.6, 1.4, 0.4, '#9aa7af'); }
    m.box(-9.6, -1, 0.25, 5.2, 7, 4, '#fff4e2').box(-9.6, -1, 4.25, 5.8, 7.6, 0.5, 'T').box(-9.6, -4.55, 0.25, 1.4, 0.1, 2.4, '#2b3a42').box(-9.6, 0, 5.2, 0.9, 0.3, 1.1, '#ffc93c');
    m.lean(0, 0, 0, (q) => q.box(-9.3, -1, 4.75, 0.8, 0.4, 1.4, '#ffc93c').box(-9.8, -1, 5.7, 0.8, 0.4, 1.4, '#ffc93c').box(-9.55, -1, 5.6, 1.4, 0.4, 0.45, '#ffc93c'));
    for (const y of [-8.3, 8.3]) for (let i = 0; i < 14; i++) m.box(-12.7 + i * 1.95, y, 0.25, 0.1, 0.1, 1.5, '#7f8c94'); m.box(0, 8.3, 1.5, 25.5, 0.06, 0.08, '#7f8c94').box(-7.5, -8.3, 1.5, 10, 0.06, 0.08, '#7f8c94').box(7.5, -8.3, 1.5, 10, 0.06, 0.08, '#7f8c94');
    return m;
  }
  /** Karton mit Klebeband, 60 cm breit. */
  function crate() { const m = new Mesh(), c = '#c99a62'; m.box(0, 0, 0.02, 0.62, 0.46, 0.4, c).box(0, 0, 0, 0.58, 0.42, 0.44, '#d8ac74').box(0, 0, 0.42, 0.1, 0.43, 0.026, '#efe0bd').box(0, 0, 0.3, 0.1, 0.47, 0.13, '#efe0bd').box(0.16, 0.232, 0.1, 0.16, 0.01, 0.12, 'T'); return m; }
  /** Brunnen: runde Mauer aus einzelnen Steinen, Holzgestell mit Kurbel und Eimer, Ziegeldach in Firmenfarbe. */
  function well() {
    const m = new Mesh(), stone = ['#b9b4a7', '#a8a397', '#c6c1b4', '#aeb0ab', '#bdb29c'], wood = '#8a5f3c', dark = '#6d482c', turn = (a, f) => { const s = Math.sin(a), c = Math.cos(a), old = m.tf; m.tf = (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; f(m); m.tf = old; };
    m.cyl('z', 0, 0, 0, 3.1, 3, 0.1, ['#cfc8b8', '#c4bdad', '#d6cfc0'], 30).cyl('z', 0, 0, 0.1, 1.62, 1.62, 0.95, '#5d5b55', 24).cyl('z', 0, 0, 1.05, 1.5, 1.5, 0.02, '#2f86b5', 24).cyl('z', 0.2, -0.15, 1.07, 0.75, 0.75, 0.01, '#5fb2d6', 20);
    const block = (r, z, w, d, h, c) => loft(m, [[-w / 2, d / 2 * 0.86, z + 0.03, z + h - 0.03, 0.05], [-w / 2 + 0.07, d / 2, z, z + h, 0.07], [w / 2 - 0.07, d / 2, z, z + h, 0.07], [w / 2, d / 2 * 0.86, z + 0.03, z + h - 0.03, 0.05]], c, r);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) turn((i + row / 2) / 14 * TAU, () => block(1.86, 0.1 + row * 0.36, 0.86, 0.52, 0.35, stone[(i * 3 + row * 2) % 5]));
    for (let i = 0; i < 18; i++) turn((i + 0.5) / 18 * TAU, () => block(1.87, 1.18, 0.7, 0.72, 0.17, i % 3 ? '#d9d3c5' : '#cec7b7'));
    for (const s of [-1, 1]) { m.cyl('z', s * 1.86, 0, 1.3, 0.15, 0.13, 2.5, wood, 12).cyl('z', s * 1.86, 0, 1.33, 0.21, 0.19, 0.16, dark, 12).cyl('y', s * 1.86, -1.45, 3.72, 0.1, 0.1, 2.9, dark, 8); for (const e of [-1, 1]) m.lean(0, 3, e * 0.72, (q) => q.cyl('z', s * 1.86, 0, 2.98, 0.07, 0.07, 1.0, dark, 8)); }
    m.cyl('x', -1.86, 0, 2.75, 0.13, 0.13, 3.9, wood, 12).cyl('x', -0.42, 0, 2.75, 0.21, 0.21, 0.84, ['#e6d3a3', '#d3bd88'], 14).cyl('x', 2.04, 0, 2.75, 0.04, 0.04, 0.24, '#4d565c', 8).cyl('z', 2.26, 0, 2.38, 0.04, 0.04, 0.4, '#4d565c', 8).cyl('x', 2.26, 0, 2.38, 0.06, 0.06, 0.34, wood, 8);
    m.cyl('z', 0, 0.2, 2.02, 0.025, 0.025, 0.72, '#e6d3a3', 6).cyl('z', 0, 0.2, 1.42, 0.22, 0.3, 0.46, [wood, '#9b6d47'], 16).cyl('z', 0, 0.2, 1.5, 0.245, 0.255, 0.05, '#4d565c', 16).cyl('z', 0, 0.2, 1.75, 0.295, 0.305, 0.05, '#4d565c', 16).cyl('z', 0, 0.2, 1.87, 0.25, 0.25, 0.02, '#5fb2d6', 14);
    const w = 5.1, top = 5.0, low = 3.62, deep = 1.85, rows = 7;                          // Dach: gewölbte Ziegelreihen auf beiden Seiten
    for (const s of [-1, 1]) {
      const a = [-w / 2, 0, top - 0.08], b = [w / 2, 0, top - 0.08], c = [w / 2, s * deep, low - 0.08], d = [-w / 2, s * deep, low - 0.08], k = Math.hypot(top - low, deep), n = [0, s * (top - low) / k, deep / k]; m.quad(a, b, c, d, n, hex('#7a5335')); m.quad(d, c, b, a, n.map((v) => -v), hex(dark));
      const N = 12; for (let i = 0; i < N; i++) for (let r = 0; r < rows; r++) { const y = (t) => s * deep * t, z = (t) => top - (top - low) * t, t0 = r / rows, t1 = (r + 1.12) / rows, x = -w / 2 + (i + 0.5) / N * w, e = w / N / 2, A = 5; for (let q = 0; q < A; q++) { const u = q / A * Math.PI, v = (q + 1) / A * Math.PI, P = (g, t, up) => [x - Math.cos(g) * e, y(t), z(t) + Math.sin(g) * 0.13 + up], M = (g) => { const v = [-Math.cos(g) * 0.75, n[1], n[2]], l = Math.hypot(...v); return v.map((f) => f / l); }; m.quad(P(u, t0, 0), P(v, t0, 0), P(v, t1, 0.05), P(u, t1, 0.05), [M(u), M(v), M(v), M(u)], hex('T')); } }
    }
    m.cyl('x', -w / 2 - 0.05, 0, top + 0.02, 0.2, 0.2, w + 0.1, 'T', 14); for (const s of [-1, 1]) m.ball(s * (w / 2 + 0.05), 0, top + 0.02, 0.24, 'T', 12);
    for (const [x, y, r] of [[2.5, 1.3, 0.34], [2.75, 0.85, 0.24], [-2.6, -1.1, 0.32], [-2.3, -1.6, 0.22]]) m.ball(x, y, r * 0.6, r, '#6fa65a', 10, 0.8); m.cyl('z', -2.45, 1.35, 0.1, 0.2, 0.27, 0.42, [wood, '#9b6d47'], 14).cyl('z', -2.45, 1.35, 0.46, 0.23, 0.23, 0.02, '#5fb2d6', 12);
    return m;
  }
  /** Strommast aus Holz mit Querträger und Isolatoren, 8 m hoch. Der Träger liegt quer zu x. */
  function mast() {
    const m = new Mesh(), wood = '#86603f', iron = '#5b666d'; m.cyl('z', 0, 0, 0, 0.42, 0.36, 0.28, '#c5c9c4', 14).cyl('z', 0, 0, 0.2, 0.19, 0.12, 7.35, wood, 12).cyl('x', -1.2, 0, 6.85, 0.09, 0.09, 2.4, wood, 10).cyl('z', 0, 0, 1.6, 0.185, 0.18, 0.5, '#ffc93c', 12);
    for (const s of [-1, 1]) m.tilt(s * 0.1, 6.2, s * -0.86, (q) => q.cyl('z', s * 0.1, 0, 6.2, 0.04, 0.04, 0.95, iron, 8)); for (const [x, z] of [[-0.95, 6.92], [0.95, 6.92], [0, 7.5]]) m.cyl('z', x, 0, z, 0.04, 0.04, 0.12, iron, 8).cyl('z', x, 0, z + 0.08, 0.12, 0.09, 0.09, '#dfe9ec', 12).cyl('z', x, 0, z + 0.15, 0.09, 0.05, 0.1, '#f6fafb', 12);
    return m.box(0, 0.24, 3.4, 0.34, 0.22, 0.5, '#eef2f4').box(0, 0.36, 3.55, 0.2, 0.02, 0.2, 'T');
  }
  /** Leuchtpunkt für fließenden Strom: heller Kern, weicher Schein. */
  function spark() {
    const m = new Mesh(), n = 14, R = [[0, 0.75], [0.25, 0.42], [0.6, 0.12], [1, 0]]; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) for (const [ux, uy, uz] of [[1, 1, 0], [1, 0.35, 0.9]]) { const p = (k, t) => { const c = Math.cos(t / n * TAU) * R[k][0], s = Math.sin(t / n * TAU) * R[k][0]; return [c * ux, s * uy, s * uz, 0, 0, 1, -7, R[k][1], 0, 0]; }, a = p(j, i), b = p(j + 1, i), c = p(j + 1, i + 1), d = p(j, i + 1); m.v.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const c = new Mesh().ball(0, 0, 0, 0.13, '#ffffff', 8).v; for (let i = 0; i < c.length; i += 10) { c[i + 6] = -8; m.v.push(...c.slice(i, i + 10)); } return m;
  }
  /** Mast für das Firmenschild. Das runde Logo kommt aus decals.js auf 3,55 m Höhe. */
  function sign() { return new Mesh().cyl('z', 0, 0, 0, 0.3, 0.26, 0.14, '#8d989e', 14).cyl('z', 0, 0, 0.14, 0.08, 0.07, 2.7, '#dfe5e8', 12).cyl('y', 0, -0.07, 3.55, 0.78, 0.78, 0.14, '#ffffff', 28); }
  function front() {               // Ladenfront, schaut nach +y
    const m = new Mesh(); m.box(0, 0.08, 0, 5.4, 0.16, 3, '#fff8ec').box(-1.1, 0.18, 0.7, 2.6, 0.08, 1.8, '#a9dcec').box(1.5, 0.18, 0, 1.2, 0.08, 2.4, '#7a4a3a').box(0, 0.25, 3.1, 5.8, 0.3, 0.9, 'T').box(0, 0.42, 3.4, 3.6, 0.05, 0.3, '#ffffff');
    m.lean(0.2, 3, -0.42, (q) => { for (let i = 0; i < 10; i++) q.box(-2.61 + i * 0.58, 1.0, 2.95, 0.58, 1.7, 0.06, i % 2 ? '#ffffff' : 'T'); });
    for (const x of [-2.2, -1.2]) m.box(x, 0.8, 0, 0.8, 0.6, 0.55, '#c58d4c').ball(x - 0.18, 0.8, 0.62, 0.17, '#e23b2e', 7).ball(x + 0.18, 0.8, 0.62, 0.17, '#8cc26a', 7);
    return m;
  }


  const UNITS = { solar: panel, solar2: panel2, solar3: tracker, wind1: smallTurbine, wind: turbine, wind3: bigTurbine };
  /** Flaches Solarmodul fürs Dach, leicht nach vorn geneigt. */
  function roofPanel(cell, line) {
    const m = new Mesh(); for (const s of [-1, 1]) m.box(s * 0.9, 0.55, 0, 0.09, 0.09, 0.62, '#8d989e').box(s * 0.9, -0.75, 0, 0.09, 0.09, 0.2, '#8d989e');
    return m.lean(0, 0.36, 0.3, (q) => { q.box(0, 0, 0.32, 2.4, 1.9, 0.07, '#dfe5e8').box(0, 0, 0.39, 2.3, 1.8, 0.02, cell); for (let i = 1; i < 6; i++) q.box(-1.15 + i * 0.383, 0, 0.405, 0.03, 1.8, 0.01, line); for (let i = 1; i < 4; i++) q.box(0, -0.9 + i * 0.45, 0.405, 2.3, 0.03, 0.01, line); });
  }

  // ---------- Licht ----------
  /** Laterne, Arm zeigt nach +y zur Straße. */
  function lamp() {
    const m = new Mesh(), c = '#46545e'; m.cyl('z', 0, 0, 0, 0.16, 0.12, 0.5, c, 8).cyl('z', 0, 0, 0.5, 0.075, 0.055, 4.6, c, 8); for (let i = 0; i < 4; i++) { const a = i / 4 * 1.4, b = (i + 1) / 4 * 1.4, y = (t) => 0.9 * (1 - Math.cos(t)), z = (t) => 5.1 + 0.42 * Math.sin(t); m.lean(y(a), z(a), Math.atan2(z(b) - z(a), y(b) - y(a)), (q) => q.cyl('y', 0, y(a), z(a), 0.05, 0.05, Math.hypot(y(b) - y(a), z(b) - z(a)) + 0.03, c, 6)); }
    return m.box(0, 1.1, 5.44, 0.3, 0.75, 0.1, c).box(0, 1.1, 5.37, 0.24, 0.62, 0.07, 'L');
  }
  /** Lichtkreis am Boden, außen durchsichtig. */
  function light(r) { const m = new Mesh(), n = 24, R = [[0, 0.55], [0.3, 0.4], [0.62, 0.15], [1, 0]]; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const p = (k, t) => [Math.cos(t / n * TAU) * R[k][0] * r, Math.sin(t / n * TAU) * R[k][0] * r, 0.05, 0, 0, 1, -6, R[k][1], 0, 0], a = p(j, i), b = p(j + 1, i), c = p(j + 1, i + 1), d = p(j, i + 1); m.v.push(...a, ...b, ...c, ...a, ...c, ...d); } return m; }
  /** Scheinwerferkegel vor dem Auto. */
  function beam() { const m = new Mesh(), S = [[2.2, 0.75, 0.75], [5, 1.5, 0.5], [9, 2.5, 0.2], [14, 3.4, 0]]; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const p = (k, e) => [e ? s * S[k][1] : 0, S[k][0], 0.06, 0, 0, 1, -6, e ? 0 : S[k][2], 0, 0], a = p(i, 0), b = p(i, 1), c = p(i + 1, 1), d = p(i + 1, 0); m.v.push(...a, ...b, ...c, ...a, ...c, ...d); } return m; }

  const pictures = {};
  /** Kleines Bild eines Modells für die Oberfläche: schräg von vorne, hintere Flächen zuerst gemalt. */
  function picture(k, paint) {
    const id = k + paint; if (pictures[id]) return pictures[id];
    const m = (UNITS[k] || (typeof Buildings !== 'undefined' && Buildings.LIST[k]) || { lkw: lorry, depot, eiswagen: iceTruck, roof1: () => roofPanel('#24508f', '#8fb0d8'), roof2: () => roofPanel('#141c33', '#4c5b86'), brunnen: well, mast }[k] || storage)(), v = m.v, S = 432, cv = document.createElement('canvas'), g = cv.getContext('2d'), a = -0.55, sa = Math.sin(a), ca = Math.cos(a), up = 0.42, su = Math.sin(up), cu = Math.cos(up), T = hex(paint), faces = [];
    const cam = (x, y, z) => { const r = x * ca - y * sa, d = x * sa + y * ca; return [r, -(z * cu + d * su), d * cu - z * su]; };
    const low = m.pivot && !m.whole ? m.pivot * 0.42 : -1; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < v.length; i += 30) {
      const P = [0, 10, 20].map((o) => cam(v[i + o], v[i + o + 1], v[i + o + 2])), n = [v[i + 3], v[i + 4], v[i + 5]], c = v[i + 6] === -4 ? [0.56, 0.78, 0.87] : v[i + 6] === -5 ? [1, 0.93, 0.68] : v[i + 6] < 0 ? T : [v[i + 6], v[i + 7], v[i + 8]];
      const l = 0.6 + 0.14 * n[2] + 0.36 * Math.max(0, -0.42 * n[0] - 0.6 * n[1] + 0.68 * n[2]); faces.push([P, c.map((q) => Math.min(255, q * l * 255))]);
      for (let o = 0; o < 30; o += 10) if (v[i + o + 2] >= low) { const p = P[o / 10]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    }
    const s = (S - 16) / Math.max(x1 - x0, y1 - y0), ox = S / 2 - (x0 + x1) / 2 * s, oy = S / 2 - (y0 + y1) / 2 * s, img = g.createImageData(S, S), Z = new Float32Array(S * S).fill(1e9);
    for (const [P, c] of faces) {
      const q = P.map((p) => [p[0] * s + ox, p[1] * s + oy, p[2]]), [A, B, C] = q, D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(D) < 1e-9) continue;
      const lo = (i) => Math.max(0, Math.floor(Math.min(A[i], B[i], C[i]))), hi = (i) => Math.min(S - 1, Math.ceil(Math.max(A[i], B[i], C[i])));
      for (let y = lo(1); y <= hi(1); y++) for (let x = lo(0); x <= hi(0); x++) {
        const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / D, w = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / D, r = 1 - u - w; if (u < 0 || w < 0 || r < 0) continue;
        const z = u * A[2] + w * B[2] + r * C[2], i = y * S + x; if (z < Z[i]) { Z[i] = z; img.data.set([c[0], c[1], c[2], 255], i * 4); }
      }
    }
    cv.width = cv.height = S; g.putImageData(img, 0, 0); const out = document.createElement('canvas'), o = out.getContext('2d'); out.width = out.height = S / 3; o.imageSmoothingQuality = 'high'; o.drawImage(cv, 0, 0, S / 3, S / 3);
    return pictures[id] = out.toDataURL();
  }

  return { roof1: () => roofPanel('#24508f', '#8fb0d8'), roof2: () => roofPanel('#141c33', '#4c5b86'), lamp, light, beam, UNITS, picture, hex, shadow, Mesh, iceTruck, person, PEOPLE, car, CARS, lorry, crate, mast, spark, depot, vault, bush, leafTree, loft, storage, well, front, sign };
})();
