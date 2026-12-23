/* Modelle für den Fuhrpark: Transporter, Kühlwagen, Sattelzug und der Betriebshof. Fahrzeuge zeigen nach +y, der Hof nach -y. */
'use strict';
const Rigs = (() => {
  const { Mesh, hex, loft, car, lorry, leafTree } = Models, { round, put, gable, pane, strut } = Buildings, dark = '#23262b';
  const wheels = (m, ys, w, r, low) => { for (const y of ys) for (const s of [-1, 1]) { m.cyl('x', s > 0 ? w - 0.33 : -w, y, r, r, r, 0.33, dark, low ? 8 : 18); if (!low) m.cyl('x', s > 0 ? w : -w - 0.05, y, r, r * 0.55, r * 0.5, 0.05, '#dfe3e6', 12); } };
  /** Kühlwagen: der Koffer trägt ein Kühlgerät, eine blaue Welle und Schneeflocken. */
  function reefer(low) {
    const m = new Mesh(); put(m, lorry(low), 0, 0, 0, 0); const ice = '#5bb8e8';
    round(m, 0, 1.72, 2.62, 1.9, 0.75, 0.95, 0.16, '#eef3f5', 0.08); for (let i = 0; i < 4; i++) m.box(0, 2.11, 2.76 + i * 0.17, 1.5, 0.03, 0.07, '#8b979e'); loft(m, [[-3.7, 1.268, 2.55, 3.0, 0.05], [1.4, 1.268, 2.86, 3.22, 0.05]], ice); round(m, 0, -1.6, 3.34, 1.9, 2.6, 0.1, 0.2, '#e3eef4', 0.03);
    for (const s of [-1, 1]) { const x = s * 1.28; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI, y = -2.85, z = 2.25, r = 0.34; strut(m, [x, y - Math.cos(a) * r, z - Math.sin(a) * r], [x, y + Math.cos(a) * r, z + Math.sin(a) * r], 0.035, ice, 4); } } return m;
  }
  /** Sattelzug, 14 m lang: hohe Zugmaschine mit Windabweiser, langer Auflieger mit drei Achsen. */
  function semi(low) {
    const m = new Mesh(), F = 7;
    m.box(0, -1.6, 0.72, 1.0, 11, 0.24, '#3a3f46'); loft(m, [[-F, 1.2, 1.08, 3.82, 0.08], [-F + 0.12, 1.27, 1.02, 3.9, 0.1], [3.4, 1.27, 1.02, 3.9, 0.1], [3.52, 1.2, 1.08, 3.82, 0.08]], '#f7f8f6'); loft(m, [[-F + 0.3, 1.282, 1.32, 1.8, 0.04], [3.2, 1.282, 1.32, 1.8, 0.04]], 'T');
    for (const s of [-1, 1]) { m.box(s * 1.18, -1.2, 0.62, 0.06, 5, 0.42, '#c8ced1'); if (!low) for (let i = 0; i < 7; i++) m.box(s * 1.285, -F + 1 + i * 1.5, 1.85, 0.02, 0.05, 1.95, '#dde1e0'); }
    m.box(0, -F - 0.02, 1.12, 2.3, 0.04, 2.6, '#e6e9e8').box(0, -F - 0.05, 1.12, 0.04, 0.03, 2.6, '#9aa3a6'); for (const s of [-1, 1]) m.box(s * 0.95, -F - 0.05, 0.85, 0.3, 0.05, 0.2, '#d3271f').box(s * 0.55, -F - 0.07, 1.2, 0.05, 0.03, 2.4, '#b9c0c2');
    loft(m, [[4.0, 1.18, 0.55, 3.0, 0.14], [4.2, 1.24, 0.5, 3.16, 0.2], [5.9, 1.24, 0.46, 3.16, 0.2], [6.55, 1.23, 0.46, 2.4, 0.22], [6.95, 1.16, 0.5, 1.5, 0.2]], 'T'); loft(m, [[3.95, 1.08, 3.05, 3.78, 0.14], [4.5, 1.06, 3.05, 3.8, 0.16], [5.75, 0.9, 3.05, 3.2, 0.05]], 'T');
    m.lean(6.32, 2.2, 0.36, (q) => q.box(0, 6.4, 1.72, 2.06, 0.05, 1.12, 'G')); for (const s of [-1, 1]) { m.box(s * 1.236, 5.4, 1.72, 0.03, 0.9, 0.86, 'G').box(s * 1.236, 4.6, 0.7, 0.03, 0.5, 0.9, '#c8ced1').box(s * 0.86, 6.93, 0.82, 0.42, 0.1, 0.24, '#fdf8e0').box(s * 1.42, 6.05, 1.75, 0.14, 0.12, 0.6, dark); m.cyl('z', s * 1.1, 3.82, 0.9, 0.09, 0.08, 2.9, '#d5dbde', 10); }
    m.box(0, 6.96, 0.56, 1.3, 0.05, 0.2, dark); for (let i = 0; i < 4; i++) m.box(0, 6.98 - i * 0.02, 1.02 + i * 0.12, 1.5, 0.04, 0.05, '#e9edee'); for (let i = 0; i < 5; i++) m.ball(-0.7 + i * 0.35, 6.02, 3.2, 0.06, '#ffd27a', 5); wheels(m, [-5.7, -4.5, -3.3, 2.9, 4.0, 6.0].filter((y) => y !== 4.0), 1.24, 0.5, low); return m;
  }
  /** Paketwagen: hoher Aufbau mit Rolltür, Schiebetür und einem gemalten Paket mit Schleife. */
  function parcelVan(low) {
    const m = new Mesh(), F = 3.05;
    loft(m, [[-F, 0.96, 0.5, 2.72, 0.12], [-F + 0.1, 1.04, 0.44, 2.84, 0.16], [1.25, 1.04, 0.44, 2.84, 0.16], [1.75, 1.0, 0.44, 2.62, 0.18]], '#fbf7ec'); loft(m, [[1.7, 1.0, 0.44, 2.4, 0.18], [2.2, 0.98, 0.44, 1.6, 0.2], [F - 0.12, 0.94, 0.46, 1.32, 0.2], [F, 0.84, 0.52, 1.12, 0.16]], 'T'); loft(m, [[-F + 0.06, 1.056, 0.5, 0.98, 0.1], [1.74, 1.05, 0.5, 0.98, 0.1]], 'T'); round(m, 0, -0.9, 2.84, 1.7, 3.6, 0.08, 0.2, '#e8e3d4', 0.03);
    m.lean(1.98, 1.52, 0.5, (q) => q.box(0, 2.06, 1.44, 1.72, 0.05, 0.96, 'G')); m.box(0, -F - 0.02, 0.62, 1.6, 0.05, 1.95, '#d9d5c8'); if (!low) for (let i = 0; i < 6; i++) m.box(0, -F - 0.05, 0.8 + i * 0.32, 1.56, 0.03, 0.04, '#b3afa3');
    for (const s of [-1, 1]) {
      m.box(s * 1.035, 1.35, 1.42, 0.04, 0.72, 0.78, 'G').box(s * 1.2, 1.95, 1.45, 0.22, 0.12, 0.36, dark).box(s * 0.68, F - 0.02, 0.82, 0.34, 0.06, 0.2, '#fdf8e0').box(s * 0.86, -F - 0.03, 0.62, 0.16, 0.05, 0.36, '#d3271f'); m.box(s * 1.046, -1.95, 1.22, 0.03, 0.95, 0.95, '#c8945a').box(s * 1.054, -1.95, 1.22, 0.03, 0.16, 0.95, 'T').box(s * 1.054, -1.95, 1.62, 0.03, 0.95, 0.14, 'T'); if (!low) { for (const e of [-1, 1]) m.ball(s * 1.06, -1.95 + e * 0.17, 2.28, 0.14, 'T', 8); m.box(s * 1.05, 0.62, 0.55, 0.02, 0.03, 2.05, '#d5d0c2'); }
    }
    m.box(0, F + 0.01, 0.56, 1.2, 0.05, 0.16, dark); wheels(m, [-1.9, 1.95], 1.02, 0.4, low); return m;
  }
  const once = (f) => { let v; return () => v || (v = f()); };
  /** Betriebshof: Werkhalle mit vier Toren, Tankstelle, Waschplatz und Büro. Davor stehen die eigenen Fahrzeuge. */
  function yard() {
    const m = new Mesh(); round(m, 0, 0, 0, 62, 46, 0.16, 1.6, '#b9bdbd', 0.03); for (let i = 0; i < 9; i++) m.box(-28 + i * 5, -10, 0.17, 0.14, 15, 0.02, '#ffffff'); m.box(-8, -2.5, 0.17, 40.2, 0.14, 0.02, '#ffffff');
    round(m, -8, 13, 0.16, 42, 15, 7, 0.6, '#eef0ec', 0.08); round(m, -8, 13, 0.16, 42.3, 15.3, 1.1, 0.6, '#8b969c', 0.05); round(m, -8, 13, 6.2, 42.4, 15.4, 0.9, 0.7, 'T', 0.05); for (let i = 0; i < 7; i++) { const x = -26 + i * 6; m.quad([x - 3, 5.6, 7], [x - 3, 20.4, 7], [x + 3, 20.4, 9], [x + 3, 5.6, 9], [-0.32, 0, 0.95], hex('#a9b4ba')); m.quad([x + 3, 5.6, 7], [x + 3, 20.4, 7], [x + 3, 20.4, 9], [x + 3, 5.6, 9], [1, 0, 0], hex('G')); for (const [y, n] of [[5.6, -1], [20.4, 1]]) m.tri([x - 3, y, 7], [x + 3, y, 7], [x + 3, y, 9], [[0, n, 0], [0, n, 0], [0, n, 0]], hex('#dfe3e1')); }
    for (let i = 0; i < 4; i++) { const x = -24.5 + i * 9; m.box(x, 5.42, 0.16, 6.2, 0.16, 5.2, dark); if (i !== 1) { m.box(x, 5.34, 0.2, 5.6, 0.1, 4.9, i === 2 ? '#ffffff' : '#dfe4e4'); for (let k = 1; k < 5; k++) m.box(x, 5.28, 0.2 + k * 0.95, 5.6, 0.04, 0.07, '#aab4b8'); m.box(x, 5.27, 3, 4.6, 0.05, 0.6, 'G'); } else { m.box(x, 7, 0.17, 5.4, 3, 0.05, '#555e64'); put(m, lorry(true), x, 5.2, 0.6, Math.PI, 'T'); for (const s of [-1, 1]) m.box(x + s * 2.2, 4.6, 0.16, 0.4, 0.4, 3, '#f2b21c'); } m.box(x, 5.2, 5.4, 6.6, 0.1, 0.12, 'T'); }
    round(m, 22, 14, 0.16, 13, 12, 7.2, 1.2, '#fbf8f0', 0.15); round(m, 22, 14, 7.2, 13.6, 12.6, 0.5, 1.4, 'T', 0.08); for (let f = 0; f < 2; f++) for (let i = 0; i < 3; i++) if (f || i !== 1) pane(m, 0, 18.2 + i * 3.8, 8, 1 + f * 3.4, 2.7, 2, '#ffffff'); pane(m, 0, 22, 8, 0.2, 2.4, 2.9, '#ffffff', '#3b6f86'); round(m, 22, 6.8, 3.2, 4, 2.6, 0.25, 0.4, 'T', 0.05);
    // Tankstelle und Waschplatz
    for (const x of [18.4, 26.6]) m.cyl('z', x, -4.5, 0.16, 0.28, 0.25, 5, '#ffffff', 12); round(m, 22.5, -4.5, 5, 13, 7.4, 0.9, 0.9, 'T', 0.15); round(m, 22.5, -4.5, 4.92, 12.4, 6.8, 0.12, 0.8, '#ffffff', 0.02); round(m, 22.5, -4.5, 0.16, 10, 1.6, 0.25, 0.7, '#e2e2da', 0.05); for (const x of [20.4, 24.6]) { round(m, x, -4.5, 0.4, 1.1, 0.7, 1.9, 0.16, '#ffffff', 0.06); m.box(x, -4.88, 1.5, 0.8, 0.05, 0.5, 'G').box(x, -4.88, 1.05, 0.8, 0.05, 0.25, 'T').cyl('z', x + 0.68, -4.5, 0.6, 0.06, 0.06, 1.1, dark, 6); }
    for (const s of [-1, 1]) { m.cyl('z', 22.5 + s * 3.2, -16, 0.16, 0.55, 0.55, 4.2, ['#3f9fd8', '#ffffff'], 14); m.box(22.5 + s * 4.1, -16, 0.16, 0.4, 0.7, 4.8, '#e2e6e6'); } m.box(22.5, -16, 4.8, 8.6, 0.8, 0.6, 'T'); m.cyl('x', 19.6, -16, 4.3, 0.42, 0.42, 5.8, ['#3f9fd8', '#ffffff'], 12); round(m, 22.5, -16, 0.16, 9, 10, 0.03, 0.4, '#a7c6d4', 0.01); for (let i = 0; i < 6; i++) m.ball(20.4 + i * 0.85, -14 - (i % 3), 0.3, 0.3 - (i % 2) * 0.08, '#ffffff', 7);
    for (let i = 0; i < 3; i++) m.cyl('z', -29 + i * 1.3, 3.6, 0.16, 0.42, 0.42, 1.1, ['#d3572f', '#3b7fc4', '#2f8f63'][i], 14); for (let i = 0; i < 5; i++) m.cyl('z', -29, 1.2, 0.16 + i * 0.32, 0.55, 0.55, 0.3, dark, 14); leafTree(m, -28.8, -21, 1.1); leafTree(m, 29, -21.5, 1); leafTree(m, 29, 3, 0.9); return m;
  }
  /** Paketzentrum: helle Halle mit runder Glasfront, Förderbändern, Rampen für die Lieferwagen und einem riesigen Paket auf dem Dach. */
  function centre() {
    const m = new Mesh(), box = '#c8945a'; round(m, 0, 0, 0, 64, 48, 0.16, 1.6, '#c3c7c5', 0.03);
    round(m, -5, 9, 0.16, 48, 24, 8.4, 1.2, '#f7f5ee', 0.12); round(m, -5, 9, 0.16, 48.3, 24.3, 1.0, 1.2, '#87929a', 0.05); round(m, -5, 9, 7.1, 48.5, 24.5, 1.5, 1.3, 'T', 0.1); round(m, -5, 9, 8.56, 46, 22, 0.18, 1, '#dfe3df', 0.03);
    for (let i = 0; i < 6; i++) { const x = -25.5 + i * 6.2; m.box(x, -3.12, 0.9, 4, 0.2, 4.2, dark); m.box(x, -3.24, 0.95, 3.6, 0.1, i % 3 === 1 ? 1.2 : 3.9, '#e8ebe8'); if (i % 3 === 1) for (let k = 0; k < 4; k++) m.box(x - 1.1 + (k % 2) * 1.4 + (k > 1 ? 0.4 : 0), -2.98, 1 + Math.floor(k / 2) * 0.95, 1.1, 0.3, 0.85, [box, '#d9a86c', '#b88249'][k % 3]); else for (let k = 1; k < 4; k++) m.box(x, -3.3, 0.95 + k * 0.95, 3.6, 0.04, 0.06, '#b7bfbf'); round(m, x, -3.6, 5.5, 4.6, 1.5, 0.22, 0.3, 'T', 0.05); for (const s of [-1, 1]) m.box(x + s * 2.15, -3.4, 0.16, 0.3, 0.5, 1.5, '#f2b21c'); m.box(x, -3.3, 6.1, 0.9, 0.05, 0.7, '#ffffff'); }
    for (let i = 0; i < 7; i++) m.box(-28.6 + i * 6.2, -9, 0.17, 0.14, 9, 0.02, '#ffffff');
    // Eingang mit runder Glasfront
    m.cyl('z', 23.5, 4, 0.16, 7.2, 7.2, 9.8, '#ffffff', 32); m.cyl('z', 23.5, 4, 0.9, 7.35, 7.35, 3.1, 'G', 32).cyl('z', 23.5, 4, 5, 7.35, 7.35, 3.4, 'G', 32); m.cyl('z', 23.5, 4, 9.2, 7.7, 7.7, 0.9, 'T', 32).cyl('z', 23.5, 4, 10.1, 7.3, 7.3, 0.1, '#dfe3df', 32); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; m.cyl('z', 23.5 + Math.cos(a) * 7.36, 4 + Math.sin(a) * 7.36, 0.5, 0.09, 0.09, 8.7, '#ffffff', 6); } round(m, 23.5, -4.4, 3.5, 6, 3.6, 0.28, 0.5, 'T', 0.06); m.box(23.5, -3.42, 0.2, 2.8, 0.12, 2.9, '#3b6f86');
    // das große Paket auf dem Dach
    round(m, -6, 8, 8.7, 9, 9, 7, 0.35, box, 0.2); round(m, -6, 8, 8.72, 9.14, 1.5, 7.08, 0.1, 'T', 0.05); round(m, -6, 8, 8.72, 1.5, 9.14, 7.08, 0.1, 'T', 0.05); for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI, r = 1.7; if (i) { const p = (j) => { const b = j / 8 * Math.PI; return [-6 + x * (1.7 - Math.cos(b) * r), 8 + y * (1.7 - Math.cos(b) * r), 15.75 + Math.sin(b) * 1.5]; }; strut(m, p(i - 1), p(i), 0.42, 'T', 8); } } } m.ball(-6, 8, 16, 0.75, 'T', 14);
    // Förderband an der Seite und Dachtechnik
    for (let i = 0; i < 2; i++) { const y = 3 + i * 9; round(m, 24, 14 + i * 5, 1.1, 10, 1.5, 0.3, 0.3, '#3f464c', 0.04); for (let k = 0; k < 4; k++) { m.box(20.4 + k * 2.4, 14 + i * 5, 0.16, 0.18, 1.2, 0.95, '#98a3a8'); round(m, 20.6 + k * 2.3, 14 + i * 5, 1.4, 1.1, 0.95, 0.7 + (k % 2) * 0.3, 0.06, [box, '#d9a86c', '#b88249', '#ddb27a'][(k + i) % 4], 0.03); } }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) m.lean(14 + 0, 8.8, 0, (q) => q.box(6 + i * 4, 3 + k * 9, 8.8, 3.4, 6, 0.14, '#27455f').box(6 + i * 4, 3 + k * 9, 8.95, 0.06, 6, 0.02, '#b9d3e6').box(6 + i * 4, 3 + k * 9, 8.95, 3.4, 0.06, 0.02, '#b9d3e6')); for (let i = 0; i < 3; i++) { round(m, -24 + i * 4.4, 14, 8.7, 2.8, 2.8, 1.3, 0.3, '#cfd6d6', 0.08); m.cyl('z', -24 + i * 4.4, 14, 10, 1, 1, 0.12, '#59646a', 16); }
    round(m, 23.5, -13, 0.16, 13, 9, 0.12, 2, '#7fb069', 0.03); leafTree(m, 19.6, -14, 1); leafTree(m, 27, -13, 1.15); for (let i = 0; i < 3; i++) m.ball(21.5 + i * 1.7, -10.6, 0.6, 0.75, ['#5f9a55', '#6aa75e', '#558f4e'][i], 10, 0.8); leafTree(m, -30, 21.5, 0.8); leafTree(m, 29.5, 21.8, 0.9); return m;
  }
  Buildings.LIST.betriebshof = once(yard); Buildings.LIST.paketzentrum = once(centre);
  /** Freie Stellplätze vor der Halle, in Metern vom Mittelpunkt. */
  const SPOTS = Array.from({ length: 8 }, (_, i) => [-25.5 + i * 5, -10]);
  const MAKE = { transporter: (low) => car('transporter', low), lkw: lorry, kuehl: reefer, sattel: semi, paket: parcelVan };
  const SIZE = { transporter: { L: 5.4, W: 1.05 }, lkw: { L: 8.3, W: 1.3 }, kuehl: { L: 8.3, W: 1.3 }, sattel: { L: 14.2, W: 1.32 }, paket: { L: 6.1, W: 1.05 } };
  for (const k in MAKE) Buildings.LIST['wagen:' + k] = once(() => MAKE[k]());
  // Stelle für das Logo an der Seite: [halbe Breite, nach vorn, Höhe, Größe]
  const LOGO = { transporter: [1.0, -0.9, 1.5, 0.42], lkw: [1.29, -1.15, 2.52, 0.7], kuehl: [1.29, -0.9, 2.3, 0.55], sattel: [1.3, -1.8, 2.85, 0.85], paket: [1.06, -0.35, 1.85, 0.5] };
  return { MAKE, SIZE, SPOTS, LOGO };
})();
