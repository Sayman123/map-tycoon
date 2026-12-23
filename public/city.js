/* Stadtleben: Bus, Einsatzwagen, Fahrräder, Hunde, Haltestellen und Züge mit Gleisen und Brücken. */
'use strict';
const City = (() => {
  const { hex, Mesh, loft } = Models, TAU = Math.PI * 2, DARK = '#23262b', hyp = Math.hypot;

  // ---------- Modelle ----------
  /** Räder mit Felge an beiden Seiten. */
  function wheels(m, W, ys, r, low) { for (const y of ys) for (const s of [-1, 1]) { m.cyl('x', s > 0 ? W - 0.32 : -W - 0.02, y, r, r, r, 0.34, '#17181b', low ? 8 : 18); if (!low) m.cyl('x', s > 0 ? W + 0.02 : -W - 0.05, y, r, r * 0.6, r * 0.56, 0.03, '#c9ced3', 14).cyl('x', s > 0 ? W + 0.05 : -W - 0.07, y, r, r * 0.2, r * 0.18, 0.02, '#6f767d', 8); } return m; }
  /** Stadtbus, 11,6 m lang, fährt Richtung +y. Türen rechts. */
  function bus(low) {
    const m = new Mesh(), W = 1.27, c = '#f0b323';
    loft(m, [[-5.8, W * 0.94, 0.42, 2.95, 0.14], [-5.68, W, 0.34, 3.06, 0.2], [5.3, W, 0.34, 3.06, 0.2], [5.66, W * 0.97, 0.38, 2.98, 0.24], [5.8, W * 0.9, 0.46, 2.6, 0.3]], c);
    loft(m, [[-5.72, W + 0.012, 0.3, 0.62, 0.04], [5.5, W + 0.012, 0.3, 0.62, 0.04]], '#33393f');
    for (const s of [-1, 1]) { m.box(s * (W + 0.005), -0.1, 1.35, 0.03, 10.7, 1.08, 'G'); if (!low) for (let y = -4.6; y < 5; y += 1.55) m.box(s * (W + 0.018), y, 1.33, 0.03, 0.09, 1.12, DARK); }
    m.box(0, 5.79, 1.25, 2.12, 0.08, 1.25, 'G').box(0, 5.8, 2.56, 1.7, 0.08, 0.3, '#17181b').box(-0.1, 5.85, 2.62, 1.2, 0.02, 0.17, '#ffd23c').box(0, -5.8, 1.5, 1.9, 0.08, 1.05, 'G');
    for (const y of [4.55, 0.2, -3.3]) { m.box(W + 0.022, y, 0.42, 0.03, 1.28, 2.1, '#2b3036').box(W + 0.036, y - 0.31, 0.56, 0.03, 0.54, 1.84, 'G').box(W + 0.036, y + 0.31, 0.56, 0.03, 0.54, 1.84, 'G'); }
    if (!low) { loft(m, [[-4.4, 0.85, 3.0, 3.3, 0.1], [-1.8, 0.85, 3.0, 3.3, 0.1]], '#f4f5f3'); loft(m, [[0.8, 0.8, 3.0, 3.24, 0.1], [2.6, 0.8, 3.0, 3.24, 0.1]], '#f4f5f3'); for (const s of [-1, 1]) m.box(s * 1.42, 5.6, 1.9, 0.14, 0.1, 0.5, DARK).box(s * 0.85, 5.72, 0.66, 0.42, 0.14, 0.18, '#fdf8e0'); m.box(0, 5.8, 0.44, 0.5, 0.05, 0.11, '#f4f4f0'); }
    for (const s of [-1, 1]) m.box(s * 1.02, -5.82, 0.8, 0.24, 0.05, 0.5, '#d3271f');
    return wheels(m, W, [3.35, -3.1], 0.49, low);
  }
  /** Blaulichtbalken. Das Blinken kommt aus dem Spiel dazu. */
  const siren = (m, y, z, w) => { m.box(0, y, z, w, 0.3, 0.05, '#3a4148'); for (const s of [-1, 1]) loft(m, [[y - 0.13, w * 0.21, z + 0.05, z + 0.17, 0.04], [y + 0.13, w * 0.21, z + 0.05, z + 0.17, 0.04]], '#2f7bff', s * w * 0.27); return m.box(0, y, z + 0.05, 0.2, 0.2, 0.09, '#f4f5f3'); };
  const tinted = (o, paint) => { const m = new Mesh(), q = hex(paint); for (let i = 0; i < o.v.length; i++) m.v[i] = o.v[i]; for (let i = 6; i < m.v.length; i += 10) if (m.v[i] === -1) { m.v[i] = q[0]; m.v[i + 1] = q[1]; m.v[i + 2] = q[2]; } return m; };
  function police(low) {
    const m = tinted(Models.car('limousine', low), '#eef1f3'), b = '#1f5fb8'; for (const s of [-1, 1]) m.box(s * 0.905, -0.1, 0.55, 0.025, 3.5, 0.3, b).box(s * 0.91, -0.1, 0.52, 0.025, 3.5, 0.03, '#ffd23c'); loft(m, [[1.15, 0.66, 0.84, 0.905, 0.02], [2.0, 0.6, 0.74, 0.8, 0.02]], b); return siren(m, -0.3, 1.47, 1.15);
  }
  function ambulance(low) {
    const m = tinted(Models.car('transporter', low), '#f6f7f5'), r = '#d9261c'; for (const s of [-1, 1]) { m.box(s * 0.985, -0.4, 0.86, 0.02, 3.7, 0.26, r).box(s * 0.985, -0.4, 0.78, 0.02, 3.7, 0.05, '#ffd23c').box(s * 0.99, -1.1, 1.36, 0.02, 0.56, 0.17, r).box(s * 0.99, -1.1, 1.17, 0.02, 0.17, 0.56, r); } siren(m, 0.45, 2.17, 1.3); return m;
  }
  /** Löschfahrzeug, 8 m lang, mit Leiter auf dem Dach. */
  function fire(low) {
    const m = new Mesh(), r = '#cf2118', w = '#f4f5f3', W = 1.25; m.box(0, 0, 0.5, 1.1, 7.6, 0.25, '#33393f');
    loft(m, [[-3.95, W * 0.97, 0.7, 2.95, 0.1], [-3.85, W, 0.66, 3.02, 0.12], [1.05, W, 0.66, 3.02, 0.12], [1.15, W * 0.97, 0.7, 2.96, 0.1]], r);
    loft(m, [[1.25, W * 0.97, 0.52, 2.85, 0.14], [1.4, W, 0.46, 2.92, 0.18], [3.5, W, 0.46, 2.9, 0.2], [3.85, W * 0.95, 0.48, 2.5, 0.3], [4.0, W * 0.9, 0.55, 1.5, 0.2]], r);
    m.lean(3.9, 1.6, 0.17, (q) => q.box(0, 3.95, 1.55, 2.05, 0.06, 0.98, 'G')); for (const s of [-1, 1]) { m.box(s * W, 2.1, 1.65, 0.03, 0.85, 0.8, 'G').box(s * W, 3.05, 1.65, 0.03, 0.75, 0.8, 'G').box(s * (W + 0.008), -0.05, 1.02, 0.03, 7.4, 0.16, w); for (let i = 0; i < 3; i++) { m.box(s * W, -3 + i * 1.55, 1.28, 0.03, 1.36, 1.44, '#c3c9cd'); if (!low) for (let k = 1; k < 8; k++) m.box(s * (W + 0.02), -3 + i * 1.55, 1.28 + k * 0.18, 0.02, 1.36, 0.025, '#8d959b'); } m.box(s * 0.86, 4.0, 0.72, 0.4, 0.06, 0.2, '#fdf8e0').box(s * 1.02, -3.97, 0.8, 0.22, 0.05, 0.34, '#d3271f'); if (!low) m.box(s * 1.4, 3.7, 1.75, 0.14, 0.1, 0.5, DARK); }
    m.box(0, 4.0, 0.46, 2.1, 0.08, 0.22, w).box(0, -3.97, 1.2, 2.1, 0.04, 1.55, '#c3c9cd'); for (const s of [-1, 1]) m.box(s * 0.33, -0.9, 3.22, 0.07, 5.6, 0.12, '#dfe3e6'); for (let i = 0; i < (low ? 6 : 15); i++) m.box(0, -3.6 + i * (low ? 0.95 : 0.385), 3.25, 0.62, 0.06, 0.06, '#dfe3e6'); for (const y of [-3, 1]) m.box(0, y, 3.0, 0.9, 0.12, 0.22, '#5b656d');
    siren(m, 2.55, 2.92, 1.7); return wheels(m, W, [2.75, -2.45], 0.52, low);
  }
  /** Reifen als dünner Ring. */
  function tyre(m, y, r, low) { const n = low ? 10 : 22, c = hex('#1b1c1f'), a = 0.022; for (let i = 0; i < n; i++) { const p = (k, q, x) => { const t = k / n * TAU; return [x, y + Math.cos(t) * q, r + Math.sin(t) * q]; }, N = (k, s) => { const t = k / n * TAU; return [0, Math.cos(t) * s, Math.sin(t) * s]; }; m.quad(p(i, r, -a), p(i + 1, r, -a), p(i + 1, r, a), p(i, r, a), [N(i, 1), N(i + 1, 1), N(i + 1, 1), N(i, 1)], c); for (const s of [-1, 1]) m.quad(p(i, r, s * a), p(i + 1, r, s * a), p(i + 1, r - 0.045, s * a), p(i, r - 0.045, s * a), [s, 0, 0], c); if (!low && i % 2) { const q = p(i, r - 0.04, 0), o = [0, y, r]; m.quad([-0.004, o[1], o[2]], [0.004, o[1], o[2]], [0.004, q[1], q[2]], [-0.004, q[1], q[2]], [1, 0, 0], hex('#b9c0c5')); } } m.cyl('x', -0.05, y, r, 0.03, 0.03, 0.1, '#8d959b', 8); }
  const rod = (m, a, b, r, c) => { const d = hyp(b[0] - a[0], b[1] - a[1]); m.lean(a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]), (q) => q.cyl('y', 0, a[0], a[1], r, r, d, c, 6)); };
  function bike(f, low) {
    const m = new Mesh(); tyre(m, -0.52, 0.34, low); tyre(m, 0.56, 0.34, low);
    rod(m, [-0.52, 0.34], [-0.05, 0.3], 0.018, f); rod(m, [-0.52, 0.34], [-0.17, 0.78], 0.016, f); rod(m, [-0.05, 0.3], [-0.2, 0.86], 0.022, f); rod(m, [-0.05, 0.3], [0.42, 0.8], 0.026, f); rod(m, [-0.17, 0.78], [0.42, 0.84], 0.022, f); rod(m, [0.56, 0.34], [0.4, 1.0], 0.02, '#c3c9cd');
    m.box(0, -0.2, 0.84, 0.16, 0.27, 0.06, '#2b2b30').cyl('x', -0.27, 0.36, 1.02, 0.018, 0.018, 0.54, '#2b2b30', 6).cyl('x', -0.1, -0.05, 0.3, 0.05, 0.05, 0.2, '#8d959b', 8).box(0, 0.47, 0.86, 0.09, 0.05, 0.09, '#fdf8e0').box(0, -0.55, 0.72, 0.14, 0.4, 0.02, '#4a545c'); return m;
  }
  /** Radfahrer: Fahrrad in Zweitfarbe, die Beine treten beim Fahren mit. */
  function cyclist(o, low) {
    const m = bike('#2d6f8e', low), who = Models.person(o, low);
    const s = Math.sin(0.95), c = Math.cos(0.95); for (let i = 0; i < who.v.length; i += 10) { const v = who.v.slice(i, i + 10); if (v[9] === 4 || v[9] === 5) { const y = v[1], z = v[2] - 1.4, ny = v[4], nz = v[5]; v[1] = y * c - z * s; v[2] = 1.4 + y * s * 0 + z * c + Math.abs(y) * 0; v[4] = ny * c - nz * s; v[5] = ny * s + nz * c; v[9] = 0; } if (v[9] === 0) { v[1] += (v[2] - 0.9) * 0.16 - 0.03; } m.v.push(...v); }
    return m.ball(0, 0.085, 1.72, 0.125, o.cap || '#e8edf0', low ? 6 : 12, 0.8);
  }
  /** Hund, 2,8-fach gebaut: So schwingen seine Beine um dieselbe Höhe wie die der Menschen. */
  function dog(kind) {
    const m = new Mesh(), [c, c2, ear] = [['#c58a4a', '#f3e6d0', '#8a5526'], ['#2c2a2b', '#b98a55', '#1a191a'], ['#f2ede4', '#d8b48a', '#a8703c']][kind];
    for (const [x, y, p] of [[-0.21, 0.55, 1], [0.21, 0.55, 2], [0.21, -0.6, 1], [-0.21, -0.6, 2]]) m.as(p, (q) => q.cyl('z', x, y, 0.08, 0.085, 0.13, 0.86, c, 8).ball(x, y + 0.05, 0.09, 0.12, c2, 8, 0.7));
    const S = [[-0.95, 0.08], [-0.88, 0.22], [-0.72, 0.33], [-0.45, 0.37], [-0.05, 0.345], [0.35, 0.4], [0.62, 0.4], [0.82, 0.29], [0.92, 0.1]]; for (let i = 0; i < S.length - 1; i++) m.cyl('y', 0, S[i][0], 1.12, S[i][1], S[i + 1][1], S[i + 1][0] - S[i][0], c, 14); m.ball(0, 0.74, 1.0, 0.25, c2, 10); m.lean(0.65, 1.25, 0.9, (q) => q.cyl('y', 0, 0.65, 1.25, 0.27, 0.22, 0.5, c, 12)); m.ball(0, 1.03, 1.72, 0.31, c, 14, 0.92).ball(0, 1.3, 1.63, 0.17, c2, 10, 0.85).ball(0, 1.45, 1.69, 0.065, '#1b1c1f', 8);
    for (const s of [-1, 1]) { m.ball(s * 0.14, 1.27, 1.83, 0.043, '#1b1c1f', 6); if (kind === 1) m.cyl('z', s * 0.19, 0.96, 1.9, 0.11, 0.015, 0.3, ear, 6); else m.ball(s * 0.3, 0.97, 1.64, 0.13, ear, 8, 1.75); } m.cyl('z', 0, 0.83, 1.42, 0.27, 0.27, 0.09, '#d93a26', 12); m.lean(-0.8, 1.3, 2.1, (q) => q.cyl('y', 0, -0.8, 1.3, 0.09, 0.03, 0.6, c, 8)); return m;
  }
  /** Bushaltestelle: Glashäuschen mit Bank und Schild. Die Straße liegt bei +y. */
  function stop() {
    const m = new Mesh(), g = '#46545e'; Buildings.round(m, 0, -0.9, 2.42, 4.4, 1.9, 0.14, 0.3, '#e9eef0', 0.05); for (const x of [-2, 2]) for (const y of [-1.6, -0.25]) m.box(x, y, 0, 0.09, 0.09, 2.45, g); m.box(0, -1.62, 0.35, 3.9, 0.04, 1.9, 'G'); for (const x of [-0.66, 0.66]) m.box(x, -1.62, 0.3, 0.06, 0.07, 2.05, g); m.box(-2, -0.92, 0.35, 0.04, 1.25, 1.9, 'G').box(2, -0.92, 0.35, 0.07, 1.2, 1.9, '#d93a26').box(2.045, -0.92, 0.75, 0.03, 0.9, 1.2, '#ffd23c');
    m.box(-0.4, -1.25, 0.46, 2.4, 0.42, 0.07, '#b5763f').box(-1.3, -1.25, 0, 0.08, 0.36, 0.46, g).box(0.5, -1.25, 0, 0.08, 0.36, 0.46, g); m.cyl('z', 2.9, 0.1, 0, 0.05, 0.05, 2.9, g, 8).cyl('y', 2.9, 0.06, 2.75, 0.34, 0.34, 0.08, '#1f9a55', 18).cyl('y', 2.9, 0.05, 2.75, 0.25, 0.25, 0.1, '#ffd23c', 18).box(2.9, 0.1, 1.35, 0.42, 0.06, 0.6, '#ffffff'); return m;
  }
  const HALF = 9.2;
  /** Wagen eines Zuges, 18,4 m lang. head = Kopf mit Fahrerstand bei +y. */
  function wagon(head) {
    const m = new Mesh(), W = 1.45, body = '#f3f4f2', secs = head ? [[-HALF, W * 0.95, 0.95, 3.78, 0.3], [-HALF + 0.15, W, 0.9, 3.86, 0.42], [6.2, W, 0.9, 3.86, 0.42], [7.7, W * 0.97, 0.88, 3.6, 0.45], [8.7, W * 0.86, 0.86, 2.75, 0.42], [HALF, W * 0.66, 0.9, 1.75, 0.3]] : [[-HALF, W * 0.95, 0.95, 3.78, 0.3], [-HALF + 0.15, W, 0.9, 3.86, 0.42], [HALF - 0.15, W, 0.9, 3.86, 0.42], [HALF, W * 0.95, 0.95, 3.78, 0.3]];
    loft(m, secs, body); const e = head ? 6 : HALF - 0.4; for (const s of [-1, 1]) { m.box(s * (W + 0.005), (e - HALF + 0.4) / 2, 1.98, 0.03, e + HALF - 0.4, 0.96, 'G').box(s * (W + 0.008), (e - HALF + 0.3) / 2, 1.42, 0.03, e + HALF - 0.3, 0.24, '#d3271f'); for (const y of [-5.6, 3.6]) m.box(s * (W + 0.02), y, 1.0, 0.03, 1.4, 2.25, '#d3271f').box(s * (W + 0.035), y, 1.9, 0.03, 1.0, 1.1, 'G').box(s * (W + 0.04), y, 1.02, 0.03, 0.05, 2.2, '#8b1a14'); for (let y = -7.6; y < e; y += 1.95) m.box(s * (W + 0.018), y, 1.96, 0.03, 0.12, 1.0, body); }
    if (head) { loft(m, [[6.9, W * 0.8, 2.5, 3.66, 0.25], [7.75, W * 0.84, 2.3, 3.63, 0.4], [8.66, W * 0.76, 2.0, 2.79, 0.35]], 'G'); for (const s of [-1, 1]) m.box(s * 0.68, 9.0, 1.42, 0.4, 0.22, 0.16, '#fdf8e0'); loft(m, [[8.2, W * 0.9, 0.5, 1.0, 0.1], [9.1, W * 0.68, 0.5, 0.95, 0.1]], '#33393f'); }
    m.box(0, -0.4, 0.55, 2.2, 9.5, 0.4, '#3a3f46'); for (const y of [-6.4, 6.2]) { m.box(0, y, 0.45, 2.1, 3.1, 0.34, '#2b3036'); for (const q of [-1, 1]) for (const s of [-1, 1]) m.cyl('x', s > 0 ? 0.7 : -0.84, y + q * 1.1, 0.46, 0.44, 0.44, 0.14, '#5b656d', 14); } loft(m, [[-5.5, 0.8, 3.82, 4.12, 0.12], [-2.2, 0.8, 3.82, 4.12, 0.12]], '#c3c9cd'); loft(m, [[1, 0.8, 3.82, 4.1, 0.12], [4.2, 0.8, 3.82, 4.1, 0.12]], '#c3c9cd'); return m;
  }

  // ---------- Gleise ----------
  const HIGH = 6.2, SLOPE = 0.045, EDGE = 1.9;
  const measure = (pts) => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return cum; };
  /** Fügt Gleisstücke zu langen Strecken zusammen, die ohne Knick weiterlaufen. */
  function chains(lines) {
    const left = lines.map((l) => ({ pts: l.pts, up: /^bridge/.test(l.level) })).filter((l) => l.pts.length > 1), out = [], dir = (p, e) => { const a = e ? p[p.length - 1] : p[0], b = e ? p[p.length - 2] : p[1], d = hyp(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / d, (a[1] - b[1]) / d]; };
    const ends = new Map(), key = (p) => Math.round(p[0] / 2) + ',' + Math.round(p[1] / 2), reg = (l) => { for (const e of [0, 1]) { const k = key(e ? l.pts[l.pts.length - 1] : l.pts[0]); if (!ends.has(k)) ends.set(k, []); ends.get(k).push([l, e]); } }; left.forEach(reg);
    const next = (p, d) => { let best = null, v = 0.93; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const [l, e] of ends.get((Math.round(p[0] / 2) + x) + ',' + (Math.round(p[1] / 2) + y)) || []) { if (l.used) continue; const q = e ? l.pts[l.pts.length - 1] : l.pts[0]; if (hyp(q[0] - p[0], q[1] - p[1]) > 2) continue; const o = dir(l.pts, e), k = -(o[0] * d[0] + o[1] * d[1]); if (k > v) { v = k; best = [l, e]; } } return best; };
    for (const l of left) {
      if (l.used) continue; l.used = true; let pts = l.pts.map((p) => [p[0], p[1], l.up]);
      for (const back of [0, 1]) { if (back) pts.reverse(); for (let i = 0; i < 60; i++) { const n = next(pts[pts.length - 1], dir(pts, 1)); if (!n) break; n[0].used = true; const more = n[0].pts.map((p) => [p[0], p[1], n[0].up]); if (n[1]) more.reverse(); more[0][2] = more[0][2] || pts[pts.length - 1][2]; pts.pop(); pts.push(...more); } }
      const cum = measure(pts); if (cum[cum.length - 1] > 60) out.push({ pts, cum, len: cum[cum.length - 1] });
    }
    return out.sort((a, b) => b.len - a.len);
  }
  /** Alle 6 m ein Punkt, mit Höhe: Brücken liegen oben, davor und danach geht es sanft hinauf und hinunter. */
  function smooth(c) {
    const n = Math.max(2, Math.round(c.len / 6)), P = []; let j = 0;
    for (let i = 0; i <= n; i++) { const s = c.len * i / n; while (j < c.cum.length - 2 && c.cum[j + 1] < s) j++; const a = c.pts[j], b = c.pts[j + 1], k = Math.min(1, (s - c.cum[j]) / (c.cum[j + 1] - c.cum[j] || 1)); P.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] && b[2] ? HIGH : 0]); }
    const f = c.len / n * SLOPE; for (let i = 1; i <= n; i++) P[i][2] = Math.max(P[i][2], P[i - 1][2] - f); for (let i = n - 1; i >= 0; i--) P[i][2] = Math.max(P[i][2], P[i + 1][2] - f);
    for (let r = 0; r < 2; r++) for (let i = 1; i < n; i++) { P[i][0] = (P[i - 1][0] + 2 * P[i][0] + P[i + 1][0]) / 4; P[i][1] = (P[i - 1][1] + 2 * P[i][1] + P[i + 1][1]) / 4; }
    return { p: P, step: c.len / n, len: c.len };
  }
  const point = (t, s, o) => { const k = Math.max(0, Math.min(t.p.length - 1.001, s / t.step)), i = Math.floor(k), a = t.p[i], b = t.p[i + 1], f = k - i; o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * f; o[2] = a[2] + (b[2] - a[2]) * f; return o; };
  /** Schotter, Schwellen, Schienen und bei Brücken die Fahrbahn mit Pfeilern, alles in einem Netz. */
  function ballast(tracks, ground, free) {
    const m = new Mesh(), stone = hex('#a59c90'), side = hex('#948b80'), iron = hex('#7b8389'), wood = hex('#6e5a48'), wall = hex('#d2c7b6'), low = hex('#b7ab99');
    for (const t of tracks) {
      const P = t.p, N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]; }), G = P.map((p) => ground(p[0], p[1])), q = (i, x, z) => [P[i][0] + N[i][0] * x, P[i][1] + N[i][1] * x, G[i] + P[i][2] + z];
      for (let i = 0; i < P.length - 1; i++) {
        const j = i + 1, strip = (x0, x1, z, c) => m.quad(q(i, x0, z), q(i, x1, z), q(j, x1, z), q(j, x0, z), [0, 0, 1], c), up = P[i][2] > 1.2 || P[j][2] > 1.2; strip(-1.55, 1.55, 0.22, stone);
        for (const s of [-1, 1]) { const n = [N[i][0] * s, N[i][1] * s, 0.5]; m.quad(q(i, s * 1.55, 0.22), q(j, s * 1.55, 0.22), q(j, s * EDGE, 0.02), q(i, s * EDGE, 0.02), n, side); strip(s * 0.75 - 0.05, s * 0.75 + 0.05, 0.38, iron); m.quad(q(i, s * 0.75 + 0.05 * s, 0.22), q(j, s * 0.75 + 0.05 * s, 0.22), q(j, s * 0.75 + 0.05 * s, 0.38), q(i, s * 0.75 + 0.05 * s, 0.38), [N[i][0] * s, N[i][1] * s, 0], iron); }
        for (let k = 0; k < 4; k++) { const f = (k + 0.5) / 4, mid = (x, d) => { const a = q(i, x, 0.27), b = q(j, x, 0.27), g = f + d / t.step; return a.map((v, e) => v + (b[e] - v) * g); }; m.quad(mid(-1.3, -0.13), mid(1.3, -0.13), mid(1.3, 0.13), mid(-1.3, 0.13), [0, 0, 1], wood); }
        if (!up) continue; for (const s of [-1, 1]) { const n = [N[i][0] * s, N[i][1] * s, 0]; m.quad(q(i, s * 2.35, -1.1), q(j, s * 2.35, -1.1), q(j, s * 2.35, 0.85), q(i, s * 2.35, 0.85), n, wall); m.quad(q(i, s * 2.12, 0), q(j, s * 2.12, 0), q(j, s * 2.12, 0.85), q(i, s * 2.12, 0.85), n.map((v) => -v), low); m.quad(q(i, s * 2.12, 0.85), q(j, s * 2.12, 0.85), q(j, s * 2.35, 0.85), q(i, s * 2.35, 0.85), [0, 0, 1], wall); } strip(-2.12, 2.12, 0.01, low);
        if (P[i][2] > 2.4 && i % 3 === 0) { const [x, y] = P[i], h = P[i][2] - 1.1; if (free(x, y)) { const c = Math.atan2(N[i][1], N[i][0]), s = Math.sin(c), o = Math.cos(c), old = m.tf; m.tf = (p) => [p[0] * o - p[1] * s + x, p[0] * s + p[1] * o + y, p[2] + G[i]]; m.box(0, 0, 0, 3.3, 0.9, h - 0.4, '#c4b8a5').box(0, 0, h - 0.45, 4.3, 1.2, 0.5, '#d2c7b6'); m.tf = old; } }
        else if (P[i][2] <= 2.4) for (const s of [-1, 1]) m.quad(q(i, s * 2.35, -P[i][2]), q(j, s * 2.35, -P[j][2]), q(j, s * 2.35, 0), q(i, s * 2.35, 0), [N[i][0] * s, N[i][1] * s, 0], wall);
      }
    }
    return m.v;
  }

  // ---------- Züge ----------
  const SPEED = 17; let tracks = [], trains = [], cross = [];
  /** Neues Kartenstück: Gleise neu bauen, fahrende Züge behalten ihren Platz. */
  function lay(lines, mid, R) {
    const old = trains, o = [0, 0, 0], e = [0, 0, 0]; let total = 0; tracks = []; trains = [];
    for (const c of chains(lines)) { if (total > 9000) break; const all = smooth(c), run = []; let cur = null; for (const p of all.p) { if (hyp(p[0] - mid[0], p[1] - mid[1]) < R * 1.15) { if (!cur) run.push(cur = []); cur.push(p); } else cur = null; } const p = run.sort((a, b) => b.length - a.length)[0]; if (!p || p.length < 10) continue; tracks.push({ p, step: all.step, len: (p.length - 1) * all.step }); total += (p.length - 1) * all.step; }
    for (const z of old) { point(z.t, z.s, o); let best = null, d = 6; for (const t of tracks) for (let i = 0; i < t.p.length; i++) { const f = hyp(t.p[i][0] - o[0], t.p[i][1] - o[1]); if (f < d) { d = f; best = [t, i * t.step]; } } if (best) { point(z.t, z.s + 12 * z.dir, e); const g = [0, 0, 0]; point(best[0], best[1] + 12, g); trains.push(Object.assign(z, { t: best[0], s: best[1], dir: (g[0] - o[0]) * (e[0] - o[0]) + (g[1] - o[1]) * (e[1] - o[1]) >= 0 ? 1 : -1 })); } }
    return tracks;
  }
  /** Bahnübergänge: überall, wo ein ebenes Gleis eine Fahrspur kreuzt. */
  function crossings(lanes) {
    cross = []; for (const t of tracks) for (let i = 0; i < t.p.length - 1; i++) { const a = t.p[i], b = t.p[i + 1]; if (a[2] > 0.5) continue; const x = b[0] - a[0], y = b[1] - a[1];
      for (const L of lanes) for (let k = 0; k < L.pts.length - 1; k++) { const p = L.pts[k], q = L.pts[k + 1]; if (Math.max(p[0], q[0]) < Math.min(a[0], b[0]) || Math.min(p[0], q[0]) > Math.max(a[0], b[0]) || Math.max(p[1], q[1]) < Math.min(a[1], b[1]) || Math.min(p[1], q[1]) > Math.max(a[1], b[1])) continue; const u = q[0] - p[0], v = q[1] - p[1], det = x * v - y * u; if (Math.abs(det) < 1) continue; const cx = p[0] - a[0], cy = p[1] - a[1], f = (cx * v - cy * u) / det, g = (cx * y - cy * x) / det; if (f < 0 || f > 1 || g < 0 || g > 1 || L.link.level && !/^0?$/.test(L.link.level)) continue;
        const s = (i + f) * t.step; let z = cross.find((c) => c.t === t && Math.abs(c.s - s) < 25); if (!z) cross.push(z = { t, s, z: { a, b, n: 0, hits: 1 } }); (L.z || (L.z = [])).push({ z: z.z, s: L.cum[k] + g * (L.cum[k + 1] - L.cum[k]) }); } }
  }
  const long = (z) => z.cars * (2 * HALF + 0.5);
  /** Bewegt die Züge und liefert die geschlossenen Übergänge. */
  function step(dt, mid) {
    for (const z of trains) { z.s += z.dir * SPEED * dt; if (z.dir > 0 ? z.s - long(z) > z.t.len : z.s + long(z) < 0) z.gone = true; } trains = trains.filter((z) => !z.gone); wait -= dt;
    if (wait < 0 && tracks.length && trains.length < 3) { wait = 9 + Math.random() * 14; const l = tracks.filter((t) => t.len > 260 && !trains.some((z) => z.t === t)); const t = l[Math.floor(Math.random() * Math.min(l.length, 6))]; if (t) { const dir = Math.random() < 0.5 ? 1 : -1; trains.push({ t, dir, s: dir > 0 ? 0 : t.len, cars: 3 + Math.floor(Math.random() * 3) }); } }
    const shut = []; for (const c of cross) for (const z of trains) if (z.t === c.t) { const d = (c.s - z.s) * z.dir; if (d < 75 && d > -long(z) - 8) { shut.push(c.z); break; } } return shut;
  }
  let wait = 2;
  /** Zeichnet jeden Wagen zwischen seinen beiden Drehgestellen. add(kopf, x, y, z, drehung) */
  function draw(add) {
    const a = [0, 0, 0], b = [0, 0, 0]; for (const z of trains) for (let i = 0; i < z.cars; i++) {
      const mid = z.s - z.dir * (i * (2 * HALF + 0.5) + HALF), f = mid + z.dir * 6.3, r = mid - z.dir * 6.3; if (Math.min(f, r) < -3 || Math.max(f, r) > z.t.len + 3) continue; point(z.t, f, a); point(z.t, r, b); const last = i === z.cars - 1, yaw = Math.atan2(-(a[0] - b[0]), a[1] - b[1]);
      add(i === 0 || last, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.36, last && i ? yaw + Math.PI : yaw);
    }
  }
  return { bike, chains, smooth, ballast, lay, crossings, step, draw, get trains() { return trains; }, get tracks() { return tracks; }, bus, police, ambulance, fire, cyclist, dog, stop, wagon, HALF };
})();
