/* Häfen, Schiffe, Flughäfen und Flugzeuge: Modelle, Starts und Landungen aus der Nähe und die Fahrzeuge auf der Weltkarte.
   Fahrzeuge schauen nach +y, Gebäude haben die Vorderseite bei -y (Süden). */
'use strict';
const Fleet = (() => {
  const E = Engine, { Mesh, loft, hex, leafTree, lorry } = Models, { put, round, pane } = Buildings, BOX = ['#d8574a', '#3f7fc4', '#f0b43c', '#5aa06a', '#e9ecea', '#7d5ba6', '#e0843a', '#2f9c95'];

  // ---------- Schiff ----------
  function ship() {
    const m = new Mesh(), W = 6.4;
    loft(m, [[-36, 4.9, -1, 0.9, 0.5], [-33, 5.9, -1.2, 0.9, 0.6], [22, W, -1.2, 0.9, 0.6], [29, 4.6, -1.1, 0.9, 0.6], [34, 1.6, -0.8, 0.9, 0.4], [36, 0.3, 0, 0.9, 0.1]], '#9b3b32');
    loft(m, [[-37, 5.1, 0.9, 6.2, 0.5], [-33, 6.1, 0.9, 5.8, 0.5], [22, W + 0.15, 0.9, 5.8, 0.4], [30, 5, 0.9, 6.9, 0.4], [36, 2, 0.9, 8, 0.4], [39.5, 0.25, 1.6, 8.5, 0.1]], 'T'); loft(m, [[-32.5, 6.17, 5.1, 5.45, 0.02], [21.5, W + 0.22, 5.1, 5.45, 0.02]], '#ffffff');
    m.box(0, -5, 5.8, 11.8, 52, 0.12, '#8a949a'); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const top = 2 + ((i * 5 + j * 3) % 3) - (i === 5 ? 1 : 0); for (let k = 0; k < top; k++) box(m, -4.35 + j * 2.9, -13.5 + i * 6.6, 5.95 + k * 2.55, BOX[(i * 3 + j * 5 + k * 7) % 8], true); }
    round(m, 0, -26, 5.8, 11, 8, 9.5, 0.8, '#ffffff', 0.12); round(m, 0, -25.6, 15.2, 13.4, 5.4, 2.7, 0.7, '#ffffff', 0.12); m.box(0, -22.86, 16.1, 12.4, 0.1, 1.15, 'G').box(0, -25.6, 16.1, 13.5, 4.6, 1.1, 'G'); for (let f = 0; f < 3; f++) for (let i = 0; i < 5; i++) pane(m, 2, -4 + i * 2, -22, 7 + f * 2.7, 1, 1.1);
    round(m, 0, -31.6, 5.8, 4.6, 3.6, 10.6, 0.9, 'T', 0.2); m.box(0, -31.6, 13.4, 4.75, 3.75, 1.1, '#ffffff'); m.cyl('z', -0.9, -31.6, 16.2, 0.42, 0.42, 1.5, '#2f353b', 10).cyl('z', 0.9, -31.6, 16.2, 0.42, 0.42, 1.5, '#2f353b', 10);
    m.cyl('z', 0, -25.6, 17.9, 0.18, 0.1, 4.6, '#dfe5e8', 8).box(0, -25.6, 20.4, 3, 0.14, 0.14, '#dfe5e8'); m.cyl('z', 0, 33.5, 7.6, 0.2, 0.12, 6, '#dfe5e8', 8); for (const s of [-1, 1]) m.ball(s * 5.9, -28, 9, 1.1, '#e87a1d', 12, 0.7).ball(s * 5.9, -26.4, 9, 1.1, '#e87a1d', 12, 0.7); return m;
  }
  /** Container, längs (quer zur Fahrt = false) mit Rillen. */
  function box(m, x, y, z, color, along) { const [w, d] = along ? [2.55, 6.1] : [6.1, 2.55]; m.box(x, y, z, w, d, 2.5, color); for (let i = 0; i < 7; i++) { const t = -2.6 + i * 0.87; if (along) for (const s of [-1, 1]) m.box(x + s * 1.29, y + t, z + 0.2, 0.05, 0.16, 2.1, shade(color)); else for (const s of [-1, 1]) m.box(x + t, y + s * 1.29, z + 0.2, 0.16, 0.05, 2.1, shade(color)); } }
  const shade = (c) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.78).toString(16).padStart(2, '0')).join('');

  // ---------- Flugzeug ----------
  function plate(m, pts, z, t, color) { const c = hex(color), n = pts.length, P = (i, k) => [pts[i % n][0], pts[i % n][1], (pts[i % n][2] || 0) + z + k]; for (let i = 1; i < n - 1; i++) { m.tri(P(0, t), P(i, t), P(i + 1, t), [[0, 0, 1], [0, 0, 1], [0, 0, 1]], c); m.tri(P(0, 0), P(i, 0), P(i + 1, 0), [[0, 0, -1], [0, 0, -1], [0, 0, -1]], c); } for (let i = 0; i < n; i++) { const a = P(i, 0), b = P(i + 1, 0), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; m.quad(a, b, P(i + 1, t), P(i, t), [(b[1] - a[1]) / l, (a[0] - b[0]) / l, 0], c); } }
  function plane() {
    const m = new Mesh(), Z = 3.1, R = (y, r, up = 0) => [y, r, Z - r + up, Z + r + up, r * 0.96];
    loft(m, [R(-17, 0.35, 1.2), R(-14.5, 0.9, 0.85), R(-10, 1.6, 0.3), R(-5, 1.95), R(9.5, 1.95), R(12.8, 1.75, -0.08), R(15, 1.25, -0.25), R(16.4, 0.6, -0.4), R(16.9, 0.12, -0.45)], '#fbfbf8'); loft(m, [[-13, 1.2, 2.86, 3.24, 0.05], [-8, 1.82, 2.6, 3, 0.05], [-4, 1.975, 2.42, 2.8, 0.05], [10, 1.975, 2.42, 2.8, 0.05], [13.4, 1.68, 2.4, 2.76, 0.05]], 'T');
    for (const s of [-1, 1]) {
      const W = [[s * 1.5, 4.4, 0], [s * 15.4, -3.6, 1.1], [s * 15.6, -5.6, 1.12], [s * 6, -3.2, 0.36], [s * 1.5, -3, 0]]; plate(m, s > 0 ? W.slice().reverse() : W, 2, 0.3, '#e3e8ea'); const tip = [[s * 15.4, -3.7, 3.2], [s * 16, -5.7, 5.2], [s * 16, -6.5, 5.2], [s * 15.5, -5.6, 3.2]]; m.quad(...tip, [s, 0, 0], hex('T')); m.quad(...tip, [-s, 0, 0], hex('T'));
      const T = [[s * 0.8, -12.4, 0], [s * 6, -15.8, 0.5], [s * 6, -17.2, 0.5], [s * 0.6, -15.9, 0]]; plate(m, s > 0 ? T.slice().reverse() : T, 4, 0.2, '#e3e8ea'); m.cyl('y', s * 5.6, -0.4, 1.35, 0.95, 1.05, 4.2, '#ffffff', 18).cyl('y', s * 5.6, 3.75, 1.35, 1.07, 0.98, 0.35, 'T', 18).cyl('y', s * 5.6, 4.02, 1.35, 0.8, 0.8, 0.1, '#2f353b', 18).cyl('y', s * 5.6, -1.6, 1.35, 0.5, 0.75, 1.2, '#6d777e', 14).box(s * 5.6, 0.7, 2.1, 0.3, 2.6, 0.7, '#e3e8ea');
      for (let i = 0; i < 17; i++) m.box(s * 1.93, -6.4 + i * 1.0, 3.32, 0.06, 0.48, 0.62, 'G'); m.cyl('x', s * 1.7 - 0.25, -1.6, 0.5, 0.5, 0.5, 0.5, '#23262b', 14).cyl('z', s * 1.7, -1.6, 0.5, 0.14, 0.14, 1.3, '#9aa3a6', 8); m.box(s * 1.86, 11.4, 2.3, 0.12, 0.95, 1.9, '#c7ced2');
    }
    const F = [[0, -11.2, 4.7], [0, -14.7, 9.4], [0, -17.2, 9.4], [0, -16.4, 4.5]]; for (const s of [-1, 1]) m.quad(...F.map(([x, y, z]) => [s * 0.16, y, z]), [s, 0, 0], hex('T')); m.quad([-0.16, -11.2, 4.7], [0.16, -11.2, 4.7], [0.16, -14.7, 9.4], [-0.16, -14.7, 9.4], [0, 0.8, 0.6], hex('T')); m.quad([-0.16, -14.7, 9.4], [0.16, -14.7, 9.4], [0.16, -17.2, 9.4], [-0.16, -17.2, 9.4], [0, 0, 1], hex('T'));
    m.lean(13.6, 3.7, -0.5, (q) => q.box(0, 13.6, 3.55, 2.3, 1.7, 0.12, 'G')); m.cyl('x', -0.2, 11.6, 0.4, 0.4, 0.4, 0.4, '#23262b', 12).cyl('z', 0, 11.6, 0.4, 0.12, 0.12, 1, '#9aa3a6', 8); return m;
  }

  // ---------- Hafen ----------
  function crane(m, x, y) {
    const c = 'T', leg = (a, b) => { m.box(x + a, y + b, 0.2, 0.9, 0.9, 19, c); }; for (const a of [-5, 5]) for (const b of [-4.5, 4.5]) leg(a, b); for (const b of [-4.5, 4.5]) m.box(x, y + b, 11, 10.9, 0.7, 0.9, c).box(x, y + b, 18.4, 10.9, 0.8, 1.1, c); for (const a of [-5, 5]) m.box(x + a, y, 18.4, 0.8, 9.9, 1.1, c).box(x + a, y, 7, 0.6, 9.4, 0.6, c);
    for (const a of [-1.3, 1.3]) m.box(x + a, y - 9, 20, 0.6, 46, 0.9, '#f4f6f6'); for (let i = 0; i < 9; i++) m.box(x, y - 30 + i * 5.2, 20.2, 2.8, 0.3, 0.4, '#f4f6f6'); m.box(x, y + 3, 19.4, 0.8, 0.8, 8.4, c); for (const [e, z] of [[-30, 0], [13, 0]]) m.lean(y + 3, 27.4, Math.atan2(6.6, Math.abs(e - 3)) * (e < 0 ? 1 : -1), (q) => q.box(x, y + 3 + (e < 0 ? -1 : 1) * Math.hypot(e - 3, 6.6) / 2, 27.3, 0.22, Math.hypot(e - 3, 6.6), 0.22, '#dfe5e8'));
    round(m, x, y - 20, 17.6, 3, 2.8, 2.3, 0.5, '#ffffff', 0.1); m.box(x, y - 21.45, 18.2, 2.4, 0.08, 1.2, 'G'); for (const a of [-1, 1]) m.box(x + a, y - 22.5, 12.6, 0.08, 0.08, 7.4, '#3b444c'); m.box(x, y - 22.5, 12.3, 5.8, 2.2, 0.35, '#f0b43c'); for (const a of [-5, 5]) for (const b of [-4.5, 4.5]) m.cyl('y', x + a, y + b - 0.8, 0.5, 0.45, 0.45, 1.6, '#23262b', 10);
  }
  function harbour() {
    const m = new Mesh(); round(m, 0, 20, 0, 124, 52, 1.4, 2, '#b9bfc1', 0.1); m.box(0, -26, 0.05, 124, 40, 0.1, '#3f9cc4').box(0, -26, 0.16, 121, 37, 0.02, '#4fabcb'); for (let i = 0; i < 26; i++) m.box(-56 + (i * 37) % 113, -43 + (i * 23) % 34, 0.19, 5 + i % 3 * 2, 0.35, 0.01, '#8accdf');
    for (const [x, y, w, d] of [[0, -45, 124, 2], [-61, -26, 2, 38], [61, -26, 2, 38]]) m.box(x, y, 0, w, d, 1.2, '#d9d6cd'); for (let i = 0; i < 12; i++) m.cyl('z', -55 + i * 10, -4.8, 1.3, 0.35, 0.45, 0.7, '#3b444c', 10); for (let i = 0; i < 13; i++) m.cyl('x', -57 + i * 9.2, -6.3, 0.9, 0.6, 0.6, 2.4, '#23262b', 10); m.box(0, 0.6, 1.41, 122, 0.25, 0.05, '#7b858b').box(0, -4 + 13, 1.41, 122, 0.25, 0.05, '#7b858b').box(0, -5.6, 1.41, 122, 0.5, 0.04, '#f0b43c');
    const s = ship(); put(m, s, -8, -17, 0.35, Math.PI / 2, undefined); for (const x of [-22, 8]) { const c = new Mesh(); crane(c, 0, 0); put(m, c, x, 4.5, 1.2, 0); }
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const top = 1 + ((i * 5 + j * 7) % 4); for (let k = 0; k < top; k++) box(m, -52 + i * 7.2, 18.5 + j * 3.4, 1.42 + k * 2.55, BOX[(i * 3 + j + k * 5) % 8]); }
    round(m, 32, 31, 1.4, 44, 20, 7.6, 0.6, '#f3f1ea', 0.05); Models.vault(m, 32, 31, 9, 45, 21, 3.4, 'T', 18); for (let i = 0; i < 4; i++) { m.box(16 + i * 9.6, 20.9, 1.5, 5.6, 0.2, 5, '#3b444c').box(16 + i * 9.6, 20.75, 1.6, 5, 0.1, 4.6, i % 2 ? '#f4f5f3' : '#d5dbdd'); } const L = lorry(true); put(m, L, 16, 13.5, 1.4, 0); put(m, L, 35, 13.5, 1.4, 0);
    m.cyl('z', 55, 6, 1.4, 3.2, 2, 17, ['#ffffff'], 24); for (const z of [5, 11]) m.cyl('z', 55, 6, z, 2.95 - (z - 1.4) * 0.07, 2.75 - (z - 1.4) * 0.07, 3, 'T', 24); m.cyl('z', 55, 6, 18.4, 2.9, 2.9, 0.4, '#3b444c', 20).cyl('z', 55, 6, 18.8, 1.6, 1.6, 2.4, 'G', 16).cyl('z', 55, 6, 21.2, 2.1, 0.2, 1.7, 'T', 18); leafTree(m, -58, 41, 1.2); leafTree(m, 58, 42, 1.3); return m;
  }

  // ---------- Flughafen ----------
  const RUN = 40, TAXI = 14;
  function airport() {
    const m = new Mesh(); round(m, 0, 0, 0, 300, 124, 0.1, 4, '#a9cf86', 0.02); m.box(0, RUN, 0.1, 288, 22, 0.08, '#5b646b').box(0, TAXI, 0.1, 270, 9, 0.07, '#7d878d'); for (const x of [-130, 130]) m.box(x, 27, 0.1, 10, 26, 0.07, '#7d878d'); m.box(5, -14, 0.1, 210, 48, 0.07, '#a7adb0'); m.box(0, TAXI, 0.18, 262, 0.3, 0.02, '#f0c33c');
    for (let i = 0; i < 15; i++) m.box(-112 + i * 16, RUN, 0.19, 8, 0.6, 0.02, '#ffffff'); for (const s of [-1, 1]) { m.box(0, RUN + s * 10, 0.19, 284, 0.4, 0.02, '#ffffff'); for (let i = 0; i < 6; i++) m.box(s * 134, RUN - 7.5 + i * 3, 0.19, 12, 1.3, 0.02, '#ffffff'); } for (let i = 0; i < 30; i++) for (const s of [-1, 1]) m.ball(-140 + i * 9.6, RUN + s * 12, 0.25, 0.28, '#ffe9a0', 6);
    round(m, 0, -44, 0.1, 118, 20, 7.5, 3, '#f4f6f6', 0.1); for (const y of [-33.9, -54.1]) { m.box(0, y, 1, 112, 0.14, 5.4, 'G'); for (let i = 0; i < 19; i++) m.box(-54 + i * 6, y + (y > -40 ? 0.1 : -0.1), 0.8, 0.3, 0.14, 5.8, '#ffffff'); } Models.vault(m, 0, -44, 7.4, 122, 24, 5, '#ffffff', 22); Models.vault(m, 0, -44, 7.5, 40, 25, 5.4, 'T', 22); m.box(0, -57.2, 4.6, 26, 5, 0.4, 'T');
    for (const x of [-42, -14, 14, 42]) { m.box(x + 5, -26.5, 3.6, 2.6, 15, 2.6, '#e9ecec').box(x + 5, -26.5, 4.2, 2.72, 14, 1.2, 'G').cyl('z', x + 5, -20.5, 0.1, 0.5, 0.5, 3.6, '#9aa3a6', 12); }
    m.cyl('z', 78, -40, 0.1, 3.4, 2.4, 22, '#f4f6f6', 24).cyl('z', 78, -40, 21, 2.6, 5, 2.4, '#dfe5e8', 24).cyl('z', 78, -40, 23.4, 4.8, 5.4, 3.2, 'G', 20).cyl('z', 78, -40, 26.6, 5.8, 5.4, 0.9, 'T', 24).cyl('z', 78, -40, 27.4, 0.18, 0.08, 6, '#dfe5e8', 8);
    round(m, 112, -32, 0.1, 38, 30, 9, 0.6, '#e3e8ea', 0.05); Models.vault(m, 112, -32, 9, 39, 31, 6, 'T', 20); m.box(112, -16.8, 0.2, 26, 0.2, 8, '#8d989e'); for (let i = 0; i < 6; i++) m.box(101.5 + i * 4.2, -16.65, 0.2, 0.2, 0.1, 8, '#6d777e');
    const p = plane(); put(m, p, -28, -13, 0.15, Math.PI, '#3f7fc4'); put(m, p, 28, -13, 0.15, Math.PI, undefined); put(m, p, -70, -12, 0.15, Math.PI * 0.8, '#e0843a'); round(m, -98, -42, 0.1, 62, 26, 0.12, 1.5, '#8f999e', 0.02); ['kompakt', 'suv', 'limousine', 'taxi', 'transporter'].forEach((k, i) => { for (let j = 0; j < 2; j++) put(m, Models.car(k, true), -122 + i * 5 + j * 27, -48 + (i * 3 + j) % 2 * 11, 0.22, 0, ['#e8ebed', '#b3312a', '#3a4148', '#f2c230', '#2b5c9e'][(i + j) % 5]); }); for (const x of [-140, -132, 140]) leafTree(m, x, -54, 1.4);
    return m;
  }
  const once = (f) => { let v; return () => v || (v = f()); };
  Object.assign(Buildings.LIST, { hafen: once(harbour), flughafen: once(airport) });

  // ---------- Starts und Landungen ----------
  const ROLL = 9, AIR = 9, smooth = (t) => t * t * (3 - 2 * t);
  /** Platz eines Flugzeugs am eigenen Flughafen in Metern: [x, y, z, Richtung, Neigung] oder null, wenn es weg ist. */
  function pose(b, t0, now) {
    const [k, f] = E.routePhase(b, t0, now), M = b.route.ms / 1000; if (k === 'hin') { const t = f * M; if (t < ROLL) return [-125 + 175 * (t / ROLL) ** 2, RUN, 0.2, -Math.PI / 2]; if (t < ROLL + AIR) { const u = t - ROLL; return [50 + u * 40, RUN, 0.2 + 3 * u * u * 0.9, -Math.PI / 2]; } return null; }
    if (k === 'heim') { const t = (1 - f) * M; if (t < ROLL) return [115 - 200 * (t / ROLL) ** 2, RUN, 0.2, -Math.PI / 2]; if (t < ROLL + AIR) { const u = t - ROLL; return [-85 - u * 44, RUN, 0.2 + 2.2 * u * u * 0.9, -Math.PI / 2]; } return null; }
    if (k !== 'laden') return null; const way = [[115, RUN], [130, 33], [130, 20], [122, TAXI], [-122, TAXI], [-130, 20], [-130, 33], [-125, RUN]], len = [0]; for (let i = 1; i < way.length; i++) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1])); const s = smooth(f) * len[len.length - 1]; let i = 1; while (i < way.length - 1 && len[i] < s) i++;
    const a = way[i - 1], c = way[i], u = (s - len[i - 1]) / (len[i] - len[i - 1]); return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, 0.2, Math.atan2(-(c[0] - a[0]), c[1] - a[1])];
  }

  // ---------- Weltkarte ----------
  const wrap = (d) => ((d + 540) % 360) - 180, R = Math.PI / 180, ways = new Map();
  /** Weg einer Route als Punkte mit Längen, Flugrouten als Großkreis. */
  function way(b) {
    const k = b.id + b.route.to + b.pos; if (ways.has(k)) return ways.get(k); let pts; if (E.TYPES[b.type].line === 'see') { const r = Travel.seaway(b.pos, b.route.pos); pts = r ? r.pts : [b.pos, b.route.pos]; }
    else { const v = (p) => [Math.cos(p[1] * R) * Math.cos(p[0] * R), Math.cos(p[1] * R) * Math.sin(p[0] * R), Math.sin(p[1] * R)], A = v(b.pos), B = v(b.route.pos), o = Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])); pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, p = Math.sin((1 - t) * o) / Math.sin(o), q = Math.sin(t * o) / Math.sin(o), x = p * A[0] + q * B[0], y = p * A[1] + q * B[1], z = p * A[2] + q * B[2], l = [Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R]; if (i) l[0] = pts[i - 1][0] + wrap(l[0] - pts[i - 1][0]); pts.push(l); } }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Travel.km(pts[i - 1], pts[i])); const w = { pts, cum, len: cum[cum.length - 1] }; if (ways.size > 200) ways.clear(); ways.set(k, w); return w;
  }
  /** Ort und Richtung (Grad, 0 = Norden) eines Fahrzeugs auf der Welt. */
  function where(b, t0, now) {
    const [k, f] = E.routePhase(b, t0, now), w = way(b), t = k === 'laden' ? 0 : k === 'hin' ? f : k === 'dort' ? 1 : 1 - f, s = t * w.len; let i = 1; while (i < w.pts.length - 1 && w.cum[i] < s) i++; const a = w.pts[i - 1], c = w.pts[i], u = (s - w.cum[i - 1]) / (w.cum[i] - w.cum[i - 1] || 1), back = k === 'heim' || k === 'dort' ? 180 : 0;
    const my = (v) => Math.log(Math.tan(Math.PI / 4 + v * R / 2)) / R; return { pos: [wrap(a[0] + (c[0] - a[0]) * u), a[1] + (c[1] - a[1]) * u], turn: Math.atan2(c[0] - a[0], my(c[1]) - my(a[1])) / R + back, k, f };
  }
  /** Kleines Bild von oben: Schiff oder Flugzeug in Firmenfarbe, Spitze nach oben. */
  function icon(kind, color, g, S) {
    g.save(); g.scale(S / 48, S / 48); g.lineJoin = 'round'; g.shadowColor = 'rgba(8,30,48,.45)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.strokeStyle = '#fff'; g.lineWidth = 2;
    if (kind === 'schiff') { g.fillStyle = color; g.beginPath(); g.moveTo(24, 2); g.bezierCurveTo(30, 9, 31.5, 13, 31.5, 19); g.lineTo(31.5, 43); g.quadraticCurveTo(24, 47, 16.5, 43); g.lineTo(16.5, 19); g.bezierCurveTo(16.5, 13, 18, 9, 24, 2); g.fill(); g.shadowColor = 'transparent'; g.stroke(); [['#f0b43c', 15], ['#ffffff', 20.5], ['#7fc4e0', 26], ['#f4f4f0', 31.5]].forEach(([c, y], i) => { g.fillStyle = c; g.fillRect(19, y, 4.6, 4.6); g.fillStyle = ['#ffffff', '#e0843a', '#ffffff', '#8cc26a'][i]; g.fillRect(24.4, y, 4.6, 4.6); }); g.fillStyle = '#fff'; g.fillRect(18.5, 38, 11, 4); }
    else { g.fillStyle = '#fff'; g.beginPath(); const P = [[24, 2], [27, 7], [27.4, 17], [45, 29], [45, 33], [27.4, 28], [26.6, 38], [32, 42.5], [32, 45.5], [24, 43.5]]; g.moveTo(...P[0]); for (const p of P.slice(1)) g.lineTo(...p); for (const p of P.slice(1, -1).reverse()) g.lineTo(48 - p[0], p[1]); g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 1.6; g.strokeStyle = color; g.stroke(); g.fillStyle = color; g.beginPath(); g.moveTo(24, 34); g.lineTo(32, 42.5); g.lineTo(32, 45.5); g.lineTo(24, 43.5); g.lineTo(16, 45.5); g.lineTo(16, 42.5); g.fill(); g.fillRect(22.6, 8, 2.8, 24); }
    g.restore();
  }
  return { ship, plane, pose, way, where, icon };
})();
