/* Firmenzentrale: wächst in zwölf Größen vom kleinen Büro bis zum Wolkenkratzer. */
'use strict';
const Tower = (() => {
  const { Mesh, leafTree, bush } = Models, { round, put } = Buildings, H = 3.7;
  /** Ein Baukörper aus Glas mit hellen Geschossbändern und senkrechten Streben. */
  function block(m, x, y, z, w, d, floors, o) {
    const h = floors * H; round(m, x, y, z, w, d, h, 1.6, 'G', 0.05); for (let i = 0; i <= floors; i++) round(m, x, y, z + i * H - (i ? 0.45 : 0), w + 0.5, d + 0.5, i === floors ? 1 : 0.62, 1.8, o.band, 0.03);
    const nx = Math.round(w / 3.2), ny = Math.round(d / 3.2); if (o.fins) { for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) m.box(x - (w - 3.2) / 2 + i * (w - 3.2) / nx, y + s * (d / 2 + 0.12), z, 0.34, 0.5, h, o.band); for (let i = 0; i <= ny; i++) for (const s of [-1, 1]) m.box(x + s * (w / 2 + 0.12), y - (d - 3.2) / 2 + i * (d - 3.2) / ny, z, 0.5, 0.34, h, o.band); }
    if (o.stripe) for (const s of [-1, 1]) m.box(x + s * (w / 2 - 3), y - d / 2 - 0.32, z, 1.5, 0.3, h + 0.6, 'T'); return z + h;
  }
  function build(n) {
    const m = new Mesh(), white = { band: '#f2f4f3', fins: n > 3, stripe: 1 }, plain = { band: '#e3e8ea', fins: n > 6 }; round(m, 0, 0, 0, 58, 58, 0.18, 3, '#d9dcd6', 0.03); round(m, 0, -20, 0.1, 30, 12, 0.14, 2, '#c5cbcb', 0.02);
    const w = 18 + n * 1.15, floors = [2, 4, 6, 9, 13, 18, 24, 31, 39, 48, 58, 70][n - 1]; let z = 0.2;
    if (n > 2) { block(m, 0, 4, 0.2, 46, 34, n > 7 ? 3 : 2, plain); z = 0.2 + (n > 7 ? 3 : 2) * H; round(m, 0, 4, z + 0.4, 43, 31, 0.4, 1.4, '#9fc07a', 0.02); for (let i = 0; i < 9; i++) bush(m, -19 + i * 4.75, -10.6, z + 0.7); }
    const parts = n < 6 ? [[1, floors]] : n < 9 ? [[1, Math.round(floors * 0.62)], [0.82, Math.round(floors * 0.38)]] : [[1, Math.round(floors * 0.45)], [0.84, Math.round(floors * 0.32)], [0.64, Math.round(floors * 0.23)]]; let k = 1; for (const [s, f] of parts) { z = block(m, 0, 3, z, w * s, w * s * 0.92, f, white); k = s; }
    round(m, 0, 3, z + 0.5, w * k * 0.72, w * k * 0.66, 3, 1, 'T', 0.1); z += 3.5; if (n > 4) { round(m, 0, 3, z, w * k * 0.4, w * k * 0.36, 2.2 + n * 0.25, 0.8, '#f2f4f3', 0.1); z += 2.2 + n * 0.25; m.cyl('z', 0, 3, z, 0.5, 0.12, 3 + n * 1.9, '#dfe5e8', 10).ball(0, 3, z + 3 + n * 1.9, 0.55, '#ff5a45', 8); }
    if (n > 7) { m.cyl('z', w * k * 0.22, 3 + w * k * 0.2, z - 1.5, 0.12, 0.12, 5, '#dfe5e8', 6); } else if (n < 5) for (const s of [-1, 1]) m.box(s * w * 0.3, 7, z - 3.2, 2.6, 2, 1.3, '#cfd6d9');
    // Eingang mit Vordach, Fahnen und Brunnen
    const f = n > 2 ? -13 : 3 - w * 0.46; round(m, 0, f - 2.4, 4, 12, 5, 0.5, 0.8, 'T', 0.1); for (const s of [-1, 1]) m.cyl('z', s * 5, f - 4.2, 0.2, 0.22, 0.22, 3.9, '#f2f4f3', 10); m.box(0, f - 0.25, 0.2, 7, 0.4, 3.6, 'G');
    if (n > 3) { m.cyl('z', 0, -22.5, 0.2, 4, 4, 0.7, '#eef0ec', 24).cyl('z', 0, -22.5, 0.9, 3.5, 3.5, 0.06, '#5fb7d6', 24).cyl('z', 0, -22.5, 0.9, 0.5, 0.35, 1.4, '#eef0ec', 12).ball(0, -22.5, 2.6, 0.7, '#c9ecf6', 10); } for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const x = s * (13 + i * 4); m.cyl('z', x, -23, 0.2, 0.1, 0.08, 8.5, '#dfe5e8', 8).box(x + 1.1, -23, 7, 2.1, 0.06, 1.4, i ? '#ffffff' : 'T'); }
    for (const [x, y] of [[-25, -25], [25, -25], [-25, 0], [25, 0], [-25, 24], [25, 24], [0, 25]]) leafTree(m, x, y, 1.15); if (n > 2) { put(m, Models.car('limousine', true), -22.5, -13, 0.2, 0, '#23272c'); put(m, Models.car('suv', true), 22.5, -13, 0.2, 0, undefined); } return m;
  }
  for (let n = 1; n <= 12; n++) { let v; Buildings.LIST['zentrale' + n] = () => v || (v = build(n)); } Buildings.LIST.zentrale = Buildings.LIST.zentrale5;
  /** Welches Modell eine Firma gerade hat. */
  const model = (b, now) => (b.type === 'zentrale' ? 'zentrale' + (b.stage || 1) : b.type === 'festplatz' && now ? Festive.model(b.pos, now) : b.type);
  return { model };
})();
