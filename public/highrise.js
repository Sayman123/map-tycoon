/* Hochhäuser und Baustellen: Türme aus einzelnen Etagen, Rohbau, Kran, Gerüst und Bauarbeiter. */
'use strict';
const Highrise = (() => {
  const { Mesh, leafTree, bush, car, person } = Models, { round, put, strut } = Buildings, H = 3.3, FOOT = 5.2, dark = '#23262b', steel = '#f2b21c';
  const SIZE = { wohnturm: [22, 18], bueroturm: [25, 21] };
  /** Eine Etage. Zwei Arten im Wechsel, damit die Fassade lebt. */
  function floor(kind, n) {
    const m = new Mesh(), [w, d] = SIZE[kind];
    if (kind === 'wohnturm') {
      round(m, 0, 0, 0, w, d, H, 1.8, '#f6f1e6', 0.01); round(m, 0, 0, 0.75, w + 0.12, d + 0.12, 1.85, 1.85, 'G', 0.01); for (const s of [-1, 1]) { for (let i = -2; i <= 2; i++) m.box(i * 4.2 + 2.1 * (n ? 1 : -1) * 0.4, s * (d / 2 + 0.05), 0.7, 0.9, 0.16, 1.95, '#f6f1e6'); for (let i = -1; i <= 1; i++) m.box(s * (w / 2 + 0.05), i * 5.4, 0.7, 0.16, 1.2, 1.95, '#e9dfcb'); }
      for (const s of [-1, 1]) for (const i of n ? [-1, 1] : [0]) { const x = i * 6.6, bw = n ? 6 : 8; round(m, x, s * (d / 2 + 0.7), -0.06, bw, 2.2, 0.26, 0.9, '#ffffff', 0.03); round(m, x, s * (d / 2 + 0.75), 0.2, bw - 0.1, 2.15, 0.82, 0.9, '#b9dbe6', 0.02); m.box(x, s * (d / 2 + 1.84), 1.0, bw - 1.6, 0.07, 0.08, '#ffffff'); if (!n) m.ball(x + 2.8, s * (d / 2 + 1.1), 1.2, 0.42, '#6aa75e', 7, 0.9); }
    } else {
      round(m, 0, 0, 0, w, d, H, 2.6, 'G', 0.01); round(m, 0, 0, H - 0.62, w + 0.3, d + 0.3, 0.62, 2.7, '#e8edef', 0.02); for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) m.box(i * 2.5, s * (d / 2 + 0.1), 0, n && i % 2 ? 0.7 : 0.2, 0.3, H, n && i % 2 ? '#cfe0e8' : '#f4f6f6'); for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) m.box(s * (w / 2 + 0.1), i * 2.6, 0, 0.3, 0.2, H, '#f4f6f6'); for (const s of [-1, 1]) m.box(s * (w / 2 - 2.6), -d / 2 - 0.2, 0, 1.1, 0.24, H, 'T');
    } return m;
  }
  /** Erdgeschoss mit Vorplatz, Bäumen und Eingang. */
  function foot(kind) {
    const m = new Mesh(), [w, d] = SIZE[kind], home = kind === 'wohnturm'; round(m, 0, 0, 0, 40, 38, 0.16, 2.4, '#d6d4cb', 0.03); round(m, 0, -15, 0.12, 11, 7, 0.1, 1, '#c3beb0', 0.01);
    round(m, 0, 0, 0.16, w + 1.6, d + 1.6, 4.4, 2, 'G', 0.03); round(m, 0, 0, 4.4, w + 2.6, d + 2.6, 0.8, 2.4, home ? '#ffffff' : '#e8edef', 0.08); for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) m.cyl('z', i * 4.8, s * (d / 2 + 0.95), 0.16, 0.24, 0.24, 4.3, '#ffffff', 10);
    round(m, 0, -d / 2 - 2.4, 3.3, 8, 4.4, 0.4, 1, 'T', 0.08); for (const s of [-1, 1]) m.cyl('z', s * 3.4, -d / 2 - 4, 0.16, 0.14, 0.14, 3.2, '#ffffff', 8); m.box(0, -d / 2 - 0.86, 0.2, 3.4, 0.14, 2.9, '#3b6f86'); for (const s of [-1, 1]) { round(m, s * 12.5, -15, 0.16, 9, 4.6, 0.4, 1.6, '#7fb069', 0.1); leafTree(m, s * 11, -15, 1.05); leafTree(m, s * 15, -14.6, 0.85); for (let i = 0; i < 4; i++) bush(m, s * 17.6, -6 + i * 4.4, 0.8); }
    if (home) { round(m, 0, 15.2, 0.16, 15, 5, 0.12, 1.6, '#e4cf9a', 0.02); m.box(-3, 15.2, 0.28, 0.2, 0.2, 2.4, '#d9482f').box(3, 15.2, 0.28, 0.2, 0.2, 2.4, '#d9482f').box(0, 15.2, 2.6, 6.2, 0.2, 0.2, '#d9482f'); for (const x of [-1.2, 1.2]) m.box(x, 15.2, 0.8, 0.8, 0.3, 0.08, '#2f75b8').box(x, 15.2, 0.85, 0.05, 0.05, 1.8, '#c8ced1'); } else { for (const [x, k] of [[-10, 'limousine'], [-5, 'suv'], [6, 'kompakt']]) put(m, car(k, true), x, 15.4, 0.17, 0, '#40505c'); }
    return m;
  }
  /** Oben: Dachgarten mit Pool beim Wohnturm, Krone mit Antenne beim Büroturm. */
  function roof(kind) {
    const m = new Mesh(), [w, d] = SIZE[kind]; round(m, 0, 0, 0, w + 0.5, d + 0.5, 0.5, 2, '#ffffff', 0.06);
    if (kind === 'wohnturm') { round(m, 0, 0, 0.45, w - 1, d - 1, 0.1, 1.5, '#d9b98c', 0.01); round(m, -4.5, -2, 0.5, 9, 5, 0.35, 1.4, '#ffffff', 0.05); round(m, -4.5, -2, 0.62, 8.2, 4.2, 0.26, 1.2, '#4fb4d8', 0.02); round(m, 5.5, 3, 0.5, 8, 7, 3, 0.9, 'T', 0.1); round(m, 5.5, 3, 3.5, 8.8, 7.8, 0.3, 1.1, '#ffffff', 0.05); m.box(5.5, -0.56, 0.6, 5, 0.1, 2.2, 'G'); for (let i = 0; i < 4; i++) { m.box(-8 + i * 2.2, 2.4, 0.6, 0.8, 1.9, 0.3, '#ffffff'); if (i % 2) m.cyl('z', -7 + i * 2.2, 3.2, 0.55, 0.05, 0.05, 2.2, '#8a7a60', 6).cyl('z', -7 + i * 2.2, 3.2, 2.7, 1.2, 0.05, 0.5, i > 1 ? 'T' : '#f5d9a0', 10); } for (let i = 0; i < 6; i++) bush(m, -9 + i * 2.1, 7, 0.75); leafTree(m, 8.6, -6, 0.6); }
    else { round(m, 0, 0, 0.5, w * 0.78, d * 0.78, 3.2, 2, '#e8edef', 0.08); round(m, 0, 0, 1.2, w * 0.79, d * 0.79, 1.7, 2, 'T', 0.03); round(m, 0, 0, 3.7, w * 0.5, d * 0.5, 2.2, 1.6, '#f4f6f6', 0.08); m.cyl('z', 0, 0, 5.8, 0.42, 0.1, 13, '#dfe5e8', 10).ball(0, 0, 18.9, 0.4, '#ff5a45', 8); for (const s of [-1, 1]) { m.box(s * 7.5, 4, 3.7, 2.6, 2.2, 1.2, '#cfd6d9').cyl('z', s * 7.5, 4, 4.9, 0.8, 0.8, 0.12, '#59646a', 14); } round(m, -6.5, -5.5, 3.7, 0.3, 0.3, 0.1, 0.1, '#ffffff', 0.01); }
    return m;
  }
  /** Rohbau: Betonplatte auf Stützen, oben ein orangefarbenes Netz. */
  function bare(kind) {
    const m = new Mesh(), [w, d] = SIZE[kind]; round(m, 0, 0, 0, w, d, 0.34, 1.4, '#c9c5bb', 0.03); for (let i = -2; i <= 2; i++) for (const y of [-1, 0, 1]) m.box(i * (w / 2 - 1.2) / 2, y * (d / 2 - 1.2), 0.34, 0.55, 0.55, H - 0.34, '#b7b2a6'); m.box(0, 0, 0.34, 5, 4, H - 0.34, '#a9a498');
    for (const s of [-1, 1]) { m.box(0, s * (d / 2 + 0.06), 0.4, w - 2, 0.06, 1.05, '#f08a35').box(s * (w / 2 + 0.06), 0, 0.4, 0.06, d - 2, 1.05, '#f08a35'); } for (let i = 0; i < 4; i++) m.cyl('z', -6 + i * 3.6, 3 - (i % 2) * 6, 0.34, 0.07, 0.07, H - 0.34, '#d9482f', 5); return m;
  }
  /** Baustelle am Boden: Zaun, Container, Sandhaufen, Betonmischer und Paletten. */
  function yard() {
    const m = new Mesh(); round(m, 0, 0, 0, 42, 40, 0.14, 1.4, '#c2a57c', 0.02); for (let i = 0; i < 8; i++) round(m, -14 + i * 4, -16 + (i % 3) * 1.4, 0.13, 3.4, 1, 0.03, 0.4, '#ad8f68', 0.01);
    const fence = (x, y, yaw) => { const s = Math.sin(yaw), c = Math.cos(yaw); const at = (u) => [x + u * c, y + u * s]; for (const u of [-2, 2]) m.cyl('z', ...at(u), 0.1, 0.05, 0.05, 2, '#9aa5aa', 5); strut(m, [...at(-2), 1.95], [...at(2), 1.95], 0.04, '#9aa5aa', 4); strut(m, [...at(-2), 0.35], [...at(2), 0.35], 0.04, '#9aa5aa', 4); const q = at(0); if (Math.abs(s) > 0.5) m.box(q[0], q[1], 0.4, 0.03, 3.8, 1.5, '#d7e3e6'); else m.box(q[0], q[1], 0.4, 3.8, 0.03, 1.5, '#d7e3e6'); };
    for (let i = 0; i < 10; i++) { fence(-18.5 + i * 4.1, 19.4, 0); if (i < 3 || i > 5) fence(-18.5 + i * 4.1, -19.4, 0); if (i < 9) { fence(-20.4, -17 + i * 4.2, Math.PI / 2); fence(20.4, -17 + i * 4.2, Math.PI / 2); } }
    for (let i = 0; i < 2; i++) { round(m, 15.8, 13 - i * 0.2, 0.2 + i * 2.7, 6, 2.6, 2.6, 0.12, i ? '#ffffff' : 'T', 0.04); m.box(15.8, 11.6 - i * 0.2, 0.9 + i * 2.7, 1.6, 0.1, 1.1, 'G').box(13.7, 11.6 - i * 0.2, 0.3 + i * 2.7, 0.9, 0.1, 2, '#5b6b75'); } m.cyl('z', -16.5, -13.5, 0.1, 2.6, 0.25, 1.8, '#e3c88e', 18); m.cyl('z', -13.6, -15.4, 0.1, 1.5, 0.2, 1, '#9b9a94', 14);
    for (let i = 0; i < 3; i++) { m.box(-16.6, 8 + i * 3, 0.14, 2, 2.2, 0.2, '#a87c4c'); for (let k = 0; k < 3 - i; k++) round(m, -16.6, 8 + i * 3, 0.34 + k * 0.5, 1.8, 2, 0.46, 0.06, i ? '#c9614a' : '#d9d4c8', 0.02); } round(m, 17.4, -14.5, 0.14, 1.3, 1.3, 2.3, 0.15, '#3f8fc4', 0.08); m.cyl('z', 12.6, -15.6, 0.5, 0.75, 0.55, 1.4, '#e8842a', 14); for (const s of [-1, 1]) m.box(12.6 + s * 0.6, -15.6, 0.1, 0.12, 0.9, 0.7, dark); return m;
  }
  /** Turmdrehkran in Teilen: Sockel, Gitterstück und drehbarer Ausleger. */
  function mast() { const m = new Mesh(), a = 0.75; for (const x of [-1, 1]) for (const y of [-1, 1]) strut(m, [x * a, y * a, 0], [x * a, y * a, 3], 0.1, steel, 5); for (const s of [-1, 1]) { strut(m, [-a, s * a, 0], [a, s * a, 1.5], 0.055, steel, 4); strut(m, [a, s * a, 1.5], [-a, s * a, 3], 0.055, steel, 4); strut(m, [s * a, -a, 0], [s * a, a, 1.5], 0.055, steel, 4); strut(m, [s * a, a, 1.5], [s * a, -a, 3], 0.055, steel, 4); } return m; }
  function arm() {
    const m = new Mesh(), L = 27; m.cyl('z', 0, 0, 0, 1.15, 1.15, 0.5, dark, 14); round(m, 1.4, 0.8, 0.5, 1.6, 1.8, 2, 0.25, '#ffffff', 0.08); m.box(1.4, 1.72, 1.1, 1.3, 0.06, 1.1, 'G').box(2.22, 0.8, 1.1, 0.06, 1.4, 1.1, 'G'); strut(m, [0, 0, 0.5], [0, 0, 6.5], 0.22, steel, 6);
    for (const s of [-1, 1]) { strut(m, [s * 0.6, -9, 2.2], [s * 0.6, L, 2.2], 0.09, steel, 5); } strut(m, [0, -1, 3.4], [0, L, 3.4], 0.09, steel, 5); for (let i = 0; i < 14; i++) { const y = i * 1.93; strut(m, [-0.6, y, 2.2], [0, y + 0.96, 3.4], 0.05, steel, 4); strut(m, [0.6, y, 2.2], [0, y + 0.96, 3.4], 0.05, steel, 4); strut(m, [-0.6, y, 2.2], [0.6, y + 1, 2.2], 0.045, steel, 4); } strut(m, [0, 0, 6.4], [0, L * 0.7, 3.4], 0.05, dark, 4); strut(m, [0, 0, 6.4], [0, -8, 2.3], 0.05, dark, 4); round(m, 0, -8, 0.6, 1.9, 2, 1.8, 0.1, '#8d9498', 0.05); m.ball(0, L, 3.4, 0.22, '#ff5a45', 7);
    m.box(0, 17, 1.8, 1, 1.4, 0.4, dark); return m;
  }
  /** Haken mit Last, hängt am Ausleger. */
  function hook() { const m = new Mesh(); m.box(0, 0, 0, 0.05, 0.05, 7, dark); round(m, 0, 0, -0.6, 0.5, 0.4, 0.7, 0.1, steel, 0.05); for (const s of [-1, 1]) strut(m, [0, 0, -0.5], [s * 1.5, 0, -2], 0.03, dark, 4); for (let i = 0; i < 4; i++) m.box(0, -0.45 + i * 0.3, -2.3, 3.8, 0.22, 0.3, i % 2 ? '#b98a52' : '#c79a62'); return m; }
  /** Gerüstfeld, 2,6 m breit und 3 m hoch, für Arbeiten an echten Häusern. Steht 1 m vor der Wand, außen ist −y. */
  function scaffold(net) { const m = new Mesh(), tube = '#a9b4ba'; for (const x of [-1.3, 1.3]) for (const y of [0, -1]) strut(m, [x, y, 0], [x, y, 3], 0.045, tube, 5); m.box(0, -0.5, 2.9, 2.6, 0.95, 0.08, '#c79a62'); strut(m, [-1.3, -1, 1], [1.3, -1, 1], 0.03, tube, 4); strut(m, [-1.3, -1, 0], [1.3, -1, 2.9], 0.03, tube, 4); if (net) m.box(0, -1.07, 0.1, 2.5, 0.03, 2.8, '#7fc3a0'); else m.box(0, -1.04, 0, 2.5, 0.04, 0.2, '#c79a62'); return m; }
  const worker = (o) => { const m = person(o); m.ball(0, 0, 1.7, 0.132, '#ffd21f', 10, 0.8).cyl('z', 0, 0.02, 1.68, 0.165, 0.165, 0.025, '#ffd21f', 12); m.box(0, 0.118, 1.12, 0.3, 0.03, 0.07, '#f3f7d8').box(0, -0.13, 1.12, 0.3, 0.03, 0.07, '#f3f7d8'); return m; };
  const once = (f) => { let v; return () => v || (v = f()); }, LIST = Buildings.LIST;
  for (const k in SIZE) {
    LIST['turm:fuss:' + k] = once(() => foot(k)); LIST['turm:dach:' + k] = once(() => roof(k)); LIST['turm:roh:' + k] = once(() => bare(k)); for (const n of [0, 1]) LIST['turm:etage' + n + ':' + k] = once(() => floor(k, n));
    LIST[k] = once(() => { const m = new Mesh(), n = 11; put(m, foot(k), 0, 0, 0, 0); for (let i = 0; i < n; i++) put(m, floor(k, i % 2), 0, 0, FOOT + i * H, 0); put(m, roof(k), 0, 0, FOOT + n * H, 0); return m; });
  }
  Object.assign(LIST, { 'bau:platz': once(yard), 'bau:mast': once(mast), 'bau:arm': once(arm), 'bau:haken': once(hook), 'bau:geruest0': once(() => scaffold(false)), 'bau:geruest1': once(() => scaffold(true)), 'bau:mann0': once(() => worker({ skin: '#e8b793', hair: '#3a2a22', sleeve: 1 })), 'bau:mann1': once(() => worker({ skin: '#8d5a3c', hair: '#1d1b20', female: 1 })),
    'bau:stelle': once(() => { const m = new Mesh(); put(m, yard(), 0, 0, 0, 0); for (let i = 0; i < 4; i++) put(m, bare('wohnturm'), 0, 0, 0.2 + i * H, 0); for (let i = 0; i < 9; i++) put(m, mast(), -14.5, 3, i * 3, 0); put(m, arm(), -14.5, 3, 27, -1.1); return m; }) });
  return { H, FOOT, SIZE };
})();
