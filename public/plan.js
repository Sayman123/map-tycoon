/* Vorschau beim Bauen: Das Modell folgt der Maus, darunter liegen Felder. Grün = frei, Rot = hier steht etwas.
   Häuser, Straßen, Gleise und Wasser kommen aus den Kartendaten, alles Gebaute aus den Spielregeln. */
'use strict';
const Plan = (() => {
  const E = Engine, NEAR = 15, CELL = 4.4, GOOD = [0.16, 0.74, 0.38], BAD = [0.9, 0.18, 0.13], TINT = { true: [0.84, 1.12, 0.86], false: [1.2, 0.55, 0.5] }, PAINT = { true: '#2fbf62', false: '#e2362b' };
  const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  /** Schneidet die Strecke a-b das gerade Rechteck um (x, y)? */
  function cuts(a, b, x, y, w, d) {
    const dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, a[0] - x + w], [dx, x + w - a[0]], [-dy, a[1] - y + d], [dy, y + d - a[1]]]) { if (p === 0) { if (q < 0) return false; } else { const r = q / p; if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r; if (t0 > t1) return false; } }
    return true;
  }
  /** Was auf diesem Rechteck schon steht oder verläuft, oder leer. */
  function why(G, plots, x, y, w, d) {
    for (const q of plots) if (E.covers(q, x, y, w, d, 0)) return q[5];
    for (const s of G.solid) if (s.a < x + w && s.c > x - w && s.b < y + d && s.e > y - d && (inside(x, y, s.r) || s.r.some((p, i) => i && cuts(s.r[i - 1], p, x, y, w, d)))) return s.kind;
    for (const l of G.lines) if (l.a < x + w + l.half && l.c > x - w - l.half && l.b < y + d + l.half && l.e > y - d - l.half && l.pts.some((p, i) => i && cuts(l.pts[i - 1], p, x, y, w + l.half, d + l.half))) return l.kind;
    return '';
  }
  const TEXT = { haus: 'Hier steht ein Haus.', wasser: 'Hier ist Wasser.', strasse: 'Hier verläuft eine Straße.', gleis: 'Hier verläuft ein Gleis.', bach: 'Hier fließt ein Bach.', firma: 'Hier steht schon eine Firma.', anlage: 'Hier stehen schon Solarpanels oder Windräder.', mast: 'Hier steht ein Strommast.', lager: 'Hier steht ein Großlager.', deko: 'Hier steht schon etwas.' };
  const shift = (pos, x, y) => [pos[0] + x / (111320 * Math.cos(pos[1] * Math.PI / 180)), pos[1] + y / 110540];

  /** Prüft Gebäude vom selben Typ an mehreren Orten. rule(ort, frühere) nennt einen Grund aus den Spielregeln. */
  function check(world, type, spots, o) {
    const [w, d] = E.spaceOf(type, o && o.level), cell = w > 40 ? CELL * 2.2 : CELL, nx = Math.max(1, Math.round(2 * w / cell)), ny = Math.max(1, Math.round(2 * d / cell)), cw = w / nx, cd = d / ny, items = []; let text = '';
    for (const pos of spots) {
      const G = Cargo.ground(pos, Math.max(w, d) + 16), plots = E.plots(world, pos, Math.max(w, d) + 2, o && o.skip), cells = [], river = E.TYPES[type] && E.TYPES[type].river, dry = river && !G.solid.concat(G.lines).some((s) => (s.kind === 'wasser' && (inside(0, 0, s.r) || s.r.some((p, i) => i && cuts(s.r[i - 1], p, 0, 0, w + 12, d + 12)))) || (s.kind === 'bach' && s.pts.some((p, i) => i && cuts(s.pts[i - 1], p, 0, 0, w + 12, d + 12)))); if (river) G.lines = G.lines.filter((l) => l.kind !== 'bach'); if (type === 'hafen' || river) G.solid = G.solid.filter((s) => s.kind !== 'wasser');   // ein Hafen darf ins Wasser ragen
      let bad = (o && o.rule && o.rule(pos, items)) || (E.siteInfo(pos).land ? '' : TEXT.wasser) || (dry ? 'Hier ist kein Wasser. Geh näher an einen Fluss, einen See oder die Küste.' : ''); const all = !!bad;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = (2 * i + 1) * cw - w, y = (2 * j + 1) * cd - d, k = why(G, plots, x, y, cw, cd); if (k && !bad) bad = TEXT[k]; cells.push([x, y, cw, cd, !k && !all]); }
      if (!bad) bad = E.taken(world, type, pos, o && o.skip, o && o.level);        // etwas Abstand zu Nachbarn
      items.push({ pos, ok: !bad, cells }); text = text || bad;
    }
    return { type, items, ok: !text, why: text };
  }

  /** Prüft etwas aus „Gestalten“, das gedreht stehen kann. */
  function deco(world, b, k, pos, yaw) {
    const [w, d] = E.decor.ITEMS[k].size, nx = Math.max(1, Math.round(w / 0.9)), ny = Math.max(1, Math.round(d / 0.9)), cw = w / nx, cd = d / ny, s = Math.sin(yaw), c = Math.cos(yaw), r = Math.max(cw, cd) * 0.9, G = Cargo.ground(pos, Math.max(w, d) + 4), cells = []; let bad = E.decor.why(world, b, k, pos, yaw); const all = !!bad;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = (2 * i + 1) * cw - w, v = (2 * j + 1) * cd - d, x = u * c - v * s, y = u * s + v * c, q = why(G, [], x, y, r, r); if (q && !bad) bad = TEXT[q]; cells.push([x, y, cw, cd, !q && !all]); }
    return { type: 'deko:' + k, yaw, items: [{ pos, ok: !bad, cells }], ok: !bad, why: bad };
  }

  // ---------- Zeichnen ----------
  const tile = (v, p, w, d, yaw, color, alpha) => { const s = Math.sin(yaw), c = Math.cos(yaw), q = (x, y) => v.push(p[0] + x * c - y * s, p[1] + x * s + y * c, p[2] + 0.3, color[0] * alpha, color[1] * alpha, color[2] * alpha, alpha); q(-w, -d); q(w, -d); q(w, d); q(-w, -d); q(w, d); q(-w, d); };
  const at = (pos) => { const p = Life.local(pos); return [p[0], p[1], Life.height(p[0], p[1])]; };
  let around = [];
  /** Zeigt das Ergebnis von check auf der Karte. trail = Orte entlang einer neuen Leitung. */
  function show(r, trail) {
    if (!r) { Life.plan(null); around = []; return; } if (!Life.anchor) return; const v = around.slice();
    for (const it of r.items) { const p = at(it.pos), [W, D] = E.spaceOf(r.type); if (W < 6 && !r.yaw && r.yaw !== 0) tile(v, p, W + 1.3, D + 1.3, 0, it.ok ? GOOD : BAD, 0.6);       // Rand um kleine Sachen, sonst verdeckt das Modell seine Felder
      for (const [x, y, w, d, ok] of it.cells) tile(v, [p[0] + x, p[1] + y, p[2]], w - 0.1, d - 0.1, r.yaw || 0, ok ? GOOD : BAD, ok ? 0.7 : 0.74); }
    const dot = 0.6 * 2 ** Math.max(0, Math.min(2.6, 17 - Life.zoom)); if (r.type === 'mast') for (const it of r.items) tile(v, at(it.pos), dot * 2, dot * 2, Math.PI / 4, it.ok ? GOOD : BAD, 0.9);
    for (const q of trail || []) tile(v, at(q), dot, dot, 0, r.ok ? GOOD : BAD, 0.85);
    Life.plan({ tiles: v, first: around.length / 7, models: r.items.map((it) => ({ yaw: r.yaw, type: r.type, pos: it.pos, tint: TINT[it.ok], color: PAINT[it.ok] })) });
  }
  /** Rote Flächen um alles schon Gebaute, damit man freie Plätze sofort sieht. */
  function frame(world, pos, skip) {
    around = []; if (!Life.anchor) return; const c = Life.local(pos); for (const q of E.plots(world, pos, 500, skip)) { const x = c[0] + q[0], y = c[1] + q[1]; tile(around, [x, y, Life.height(x, y)], q[2] + 1, q[3] + 1, q[4], BAD, 0.3); }
  }
  /** Punkte alle paar Meter von a nach b. */
  function dots(a, b) { const n = Math.min(120, Math.max(1, Math.round(E.distKm(a, b) * 1000 / 7))); return Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); }
  return { NEAR, check, deco, show, frame, shift, dots };
})();
