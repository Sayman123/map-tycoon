/* Verkehr: baut aus Straßenlinien ein Netz und lässt darauf Autos und Fußgänger laufen.
   Kennt weder Karte noch Grafik, nur Meter: x = Osten, y = Norden. Läuft auch in Node (Tests).
   Autos: Spuren mit Abstand (IDM), Kreuzungen mit Vorfahrt und Reservierung.
   Fußgänger: Gehwege links und rechts, an Ecken abbiegen oder die Straße überqueren. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Traffic = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Breite in Metern: beide Richtungen / Einbahn. rank = Vorfahrt, v = Tempo in m/s
  const ROADS = {
    motorway: { w: 11, one: 8, rank: 6, v: 20 },
    trunk: { w: 9, one: 7, rank: 5, v: 14 }, primary: { w: 9, one: 7, rank: 5, v: 13 }, secondary: { w: 8.4, one: 7, rank: 4, v: 12.5 }, tertiary: { w: 7.6, one: 5, rank: 3, v: 11 },
    minor: { w: 6.8, one: 4.6, rank: 2, v: 8 }, service: { w: 4, one: 3.6, rank: 1, v: 4 }, pedestrian: { w: 6, one: 6, rank: 0, v: 0 }, path: { w: 2, one: 2, rank: 0, v: 0 },
  };
  const DRIVE = { motorway: 1, trunk: 1, primary: 1, secondary: 1, tertiary: 1, minor: 1 }, WALKWAY = 2.4;
  const width = (l) => (l.oneway ? ROADS[l.cls].one : ROADS[l.cls].w);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot;

  // ---------- Linien ----------
  function measure(pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return cum; }
  function seg(t, s) { const c = t.cum; let a = 0, b = c.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (c[m] <= s) a = m; else b = m - 1; } return a; }
  function at(t, s, out) { const i = seg(t, s), a = t.pts[i], b = t.pts[i + 1], l = t.cum[i + 1] - t.cum[i] || 1e-6, k = clamp((s - t.cum[i]) / l, 0, 1); out[0] = a[0] + (b[0] - a[0]) * k; out[1] = a[1] + (b[1] - a[1]) * k; out[2] = (b[0] - a[0]) / l; out[3] = (b[1] - a[1]) / l; return out; }
  function cut(pts, a, b) {        // Teilstück von a bis b Metern
    const t = { pts, cum: measure(pts) }, q = [0, 0, 0, 0], out = []; at(t, a, q); out.push([q[0], q[1]]);
    for (let i = 0; i < pts.length; i++) if (t.cum[i] > a + 0.05 && t.cum[i] < b - 0.05) out.push(pts[i]);
    at(t, b, q); out.push([q[0], q[1]]); return out;
  }
  function shift(pts, d) {         // parallel nach rechts verschoben
    if (!d) return pts.map((p) => p.slice()); const n = pts.length, out = [];
    const nor = (i) => { const a = pts[i], b = pts[i + 1], l = hyp(b[0] - a[0], b[1] - a[1]) || 1e-6; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    for (let i = 0; i < n; i++) { const u = nor(Math.max(0, i - 1)), v = nor(Math.min(n - 2, i)); let x = u[0] + v[0], y = u[1] + v[1]; const l = hyp(x, y) || 1e-6; x /= l; y /= l; const k = Math.min(1.6, 1 / Math.max(0.3, x * v[0] + y * v[1])); out.push([pts[i][0] + x * d * k, pts[i][1] + y * d * k]); }
    return out;
  }

  // ---------- Netz ----------
  /** lines: [{pts, cls, oneway: 0|1|-1, level}]. Ergebnis: Strecken (links) zwischen Kreuzungen (joints). */
  function network(lines, close) {
    close = close || 13;
    const C = 30, grid = new Map(), segs = [];
    lines.forEach((l, li) => { for (let i = 0; i < l.pts.length - 1; i++) { const a = l.pts[i], b = l.pts[i + 1]; if (hyp(a[0] - b[0], a[1] - b[1]) < 0.02) continue; segs.push({ li, a, b, cuts: [] }); } });
    segs.forEach((s, i) => { const x0 = Math.floor((Math.min(s.a[0], s.b[0]) - 1) / C), x1 = Math.floor((Math.max(s.a[0], s.b[0]) + 1) / C), y0 = Math.floor((Math.min(s.a[1], s.b[1]) - 1) / C), y1 = Math.floor((Math.max(s.a[1], s.b[1]) + 1) / C); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 1e5 + y; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
    // Kreuzungspunkte: die Karte lässt Zwischenpunkte weg, deshalb hier selbst suchen
    const near = (s, p) => { const x = s.b[0] - s.a[0], y = s.b[1] - s.a[1], L = x * x + y * y, t = ((p[0] - s.a[0]) * x + (p[1] - s.a[1]) * y) / L; if (t < 0 || t > 1) return; const d = hyp(s.a[0] + x * t - p[0], s.a[1] + y * t - p[1]); if (d < 0.9 && t * Math.sqrt(L) > 0.9 && (1 - t) * Math.sqrt(L) > 0.9) s.cuts.push([t, p]); };
    const seen = new Set();
    for (const cell of grid.values()) for (let i = 0; i < cell.length; i++) for (let j = i + 1; j < cell.length; j++) {
      const s = segs[cell[i]], q = segs[cell[j]], k = cell[i] * segs.length + cell[j]; if (s.li === q.li && Math.abs(cell[i] - cell[j]) < 2) continue; if (seen.has(k)) continue; seen.add(k);
      const same = lines[s.li].level === lines[q.li].level;
      if (same) { near(s, q.a); near(s, q.b); near(q, s.a); near(q, s.b); }
      if (!same) continue;
      const ax = s.b[0] - s.a[0], ay = s.b[1] - s.a[1], bx = q.b[0] - q.a[0], by = q.b[1] - q.a[1], det = ax * by - ay * bx; if (Math.abs(det) < 1e-6) continue;
      const cx = q.a[0] - s.a[0], cy = q.a[1] - s.a[1], t = (cx * by - cy * bx) / det, u = (cx * ay - cy * ax) / det;
      if (t > 0 && t < 1 && u > 0 && u < 1) { const p = [s.a[0] + ax * t, s.a[1] + ay * t]; s.cuts.push([t, p]); q.cuts.push([u, p]); }
    }
    const nodes = [], ngrid = new Map(), N = 1.5;
    const node = (p) => { const x = Math.round(p[0] / N), y = Math.round(p[1] / N); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of ngrid.get((x + i) * 1e6 + y + j) || []) if (hyp(nodes[n].p[0] - p[0], nodes[n].p[1] - p[1]) < 1) return n; const k = x * 1e6 + y; if (!ngrid.has(k)) ngrid.set(k, []); ngrid.get(k).push(nodes.length); nodes.push({ p, e: [] }); return nodes.length - 1; };
    const edges = new Map();
    for (const s of segs) {
      const l = lines[s.li], pts = [s.a, ...s.cuts.sort((a, b) => a[0] - b[0]).map((c) => c[1]), s.b]; let prev = node(pts[0]);
      for (let i = 1; i < pts.length; i++) { const n = node(pts[i]); if (n === prev) continue; const k = Math.min(n, prev) * 1e6 + Math.max(n, prev), one = l.oneway < 0 ? -1 : l.oneway > 0 ? 1 : 0, old = edges.get(k); if (!old || ROADS[l.cls].rank > ROADS[old.cls].rank) edges.set(k, { a: prev, b: n, cls: l.cls, one }); prev = n; }
    }
    for (const e of edges.values()) { nodes[e.a].e.push(e); nodes[e.b].e.push(e); }
    // Ketten ohne Abzweigung zu einer Strecke zusammenfassen
    const plain = (n) => { const e = nodes[n].e; if (e.length !== 2 || e[0].cls !== e[1].cls) return false; const f = (x) => (x.b === n ? x.one : -x.one); return f(e[0]) === -f(e[1]); };
    const links = [], walk = (e, from) => {
      const ids = [from]; let cur = from, x = e; const one = e.a === from ? e.one : -e.one;
      for (;;) { x.done = true; cur = x.a === cur ? x.b : x.a; ids.push(cur); if (!plain(cur) || cur === from) break; const y = nodes[cur].e; x = y[0] === x ? y[1] : y[0]; if (x.done) break; }
      let pts = ids.map((i) => nodes[i].p), a = from, b = cur; if (one < 0) { pts = pts.reverse(); a = cur; b = from; }
      const cum = measure(pts), len = cum[cum.length - 1]; if (len < 0.5) return;
      const l = { pts, cum, len, a, b, cls: e.cls, oneway: one !== 0, drive: !!DRIVE[e.cls], rank: ROADS[e.cls].rank }; l.half = width(l) / 2;
      const m = at(l, len / 2, [0, 0, 0, 0]); l.key = [pts[0], pts[pts.length - 1], m].map((p) => Math.round(p[0] / 2) + ',' + Math.round(p[1] / 2)).join(';'); links.push(l);
    };
    nodes.forEach((n, i) => { if (!plain(i)) for (const e of n.e) if (!e.done) walk(e, i); });
    for (const e of edges.values()) if (!e.done) walk(e, e.a);
    // Sehr nahe Knoten (Mittelinseln, versetzte Einmündungen) sind zusammen eine Kreuzung
    const up = nodes.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const size = nodes.map((n) => [n.p[0], n.p[1], n.p[0], n.p[1]]);
    for (const l of links.slice().sort((a, b) => a.len - b.len)) {
      if (l.len >= close) break; const a = find(l.a), b = find(l.b); if (a === b || nodes[l.a].e.length < 2 || nodes[l.b].e.length < 2) continue;
      const A = size[a], B = size[b], u = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])]; if (hyp(u[2] - u[0], u[3] - u[1]) > close * 2.2) continue; up[a] = b; size[b] = u;
    }
    const joints = new Map(), joint = (i) => { const k = find(i); if (!joints.has(k)) joints.set(k, { arms: [], x: 0, y: 0, n: 0, res: [] }); return joints.get(k); };
    const out = links.filter((l) => !(find(l.a) === find(l.b) && l.len < close * 1.6));
    for (const l of out) { l.A = joint(l.a); l.B = joint(l.b); l.A.arms.push({ l, end: 0 }); l.B.arms.push({ l, end: 1 }); for (const [J, p] of [[l.A, l.pts[0]], [l.B, l.pts[l.pts.length - 1]]]) { J.x += p[0]; J.y += p[1]; J.n++; } }
    for (const J of joints.values()) {
      J.x /= J.n; J.y /= J.n; const wide = J.arms.reduce((m, a) => Math.max(m, a.l.drive ? a.l.half : a.l.half * 0.5), 0); J.real = J.arms.length > 2; J.roads = J.arms.filter((a) => a.l.drive).length;
      for (const a of J.arms) { a.gap = Math.min(J.real ? wide + 4.8 : 0.6, a.l.len * 0.3); a.l[a.end ? 'gapB' : 'gapA'] = a.gap; const q = at(a.l, a.end ? a.l.len - Math.min(a.l.len, 8) : Math.min(a.l.len, 8), [0, 0, 0, 0]), e = a.l.pts[a.end ? a.l.pts.length - 1 : 0]; a.ang = Math.atan2(q[1] - e[1] + (e[1] - J.y) * 0.5, q[0] - e[0] + (e[0] - J.x) * 0.5); }
      J.arms.sort((a, b) => a.ang - b.ang);
    }
    return { links: out, joints: [...joints.values()], byKey: new Map(out.map((l) => [l.key, l])) };
  }

  /** Gemeinsame Fahrbahnränder für Zebrastreifen: Mitte, Richtung, halbe Breite. */
  function zebras(net) { const out = []; for (const J of net.joints) { if (J.roads < 3) continue; for (const a of J.arms) if (a.l.drive && a.l.rank > 2 && a.l.len > 24) { const q = at(a.l, a.end ? a.l.len - a.gap : a.gap, [0, 0, 0, 0]); out.push([q[0], q[1], q[2], q[3], a.l.half]); } } return out; }
  /** Wege, die nur neben einer Straße herlaufen, sind schon durch deren Gehweg da. */
  function strips(drive, extra) {
    const C = 20, g = new Map(); for (const d of drive) { const w = width(d) / 2 + (extra === undefined ? WALKWAY + 1 : extra); for (let i = 0; i < d.pts.length - 1; i++) { const a = d.pts[i], b = d.pts[i + 1], q = { a, x: b[0] - a[0], y: b[1] - a[1], w, L: 0 }; q.L = q.x * q.x + q.y * q.y || 1; for (let x = Math.floor((Math.min(a[0], b[0]) - w) / C); x <= Math.floor((Math.max(a[0], b[0]) + w) / C); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - w) / C); y <= Math.floor((Math.max(a[1], b[1]) + w) / C); y++) { const k = x * 1e5 + y, l = g.get(k); if (l) l.push(q); else g.set(k, [q]); } } }
    return (p) => (g.get(Math.floor(p[0] / C) * 1e5 + Math.floor(p[1] / C)) || []).some((q) => { const u = clamp(((p[0] - q.a[0]) * q.x + (p[1] - q.a[1]) * q.y) / q.L, 0, 1); return hyp(q.a[0] + q.x * u - p[0], q.a[1] + q.y * u - p[1]) < q.w; });
  }
  function beside(l, onRoad) { const t = { pts: l.pts, cum: measure(l.pts) }, len = t.cum[t.cum.length - 1]; return [0.15, 0.5, 0.85].filter((k) => onRoad(at(t, len * k, [0, 0, 0, 0]))).length > 1; }

  // ---------- Fahrspuren ----------
  function lanes(net) {
    const list = [];
    for (const l of net.links) {
      if (!l.drive) continue; l.lanes = [];
      const mid = cut(l.pts, l.gapA, l.len - l.gapB), many = l.oneway && l.half >= 3.4 ? [-1.65, 1.65] : null;
      const add = (pts, d, dir, idx) => { const t = shift(dir > 0 ? pts : pts.slice().reverse(), d), cum = measure(t), L = { pts: t, cum, len: cum[cum.length - 1], link: l, dir, idx, key: l.key + '|' + dir + '|' + idx, from: dir > 0 ? l.A : l.B, to: dir > 0 ? l.B : l.A, cars: [], moves: null, v: ROADS[l.cls].v, last: null }; if (L.len > 1) { l.lanes.push(L); list.push(L); } };
      if (l.oneway) (many || [0]).forEach((d, i) => add(mid, d, 1, many ? 1 - i : 0)); else { const d = Math.max(1.65, l.half / 2 - 0.1); add(mid, d, 1, 0); add(mid, d, -1, 0); }
    }
    for (const J of net.joints) { J.ins = []; J.outs = []; }
    for (const L of list) { L.to.ins.push(L); L.from.outs.push(L); }
    return list;
  }
  /** Alle Wege über die Kreuzung ab dieser Spur. */
  function moves(L) {
    if (L.moves) return L.moves; const J = L.to, n = L.pts.length, p = L.pts[n - 1], q = L.pts[n - 2], l = hyp(p[0] - q[0], p[1] - q[1]) || 1, d = [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; L.moves = [];
    const others = J.outs.filter((o) => o.link !== L.link);
    for (const o of others.length ? others : J.arms.length === 1 && !J.cut ? J.outs : []) {
      const a = o.pts[0], b = o.pts[1], m = hyp(b[0] - a[0], b[1] - a[1]) || 1, e = [(b[0] - a[0]) / m, (b[1] - a[1]) / m], cross = d[0] * e[1] - d[1] * e[0], dot = d[0] * e[0] + d[1] * e[1], turn = Math.atan2(cross, dot);
      if (o.link !== L.link && Math.abs(turn) > 2.6) continue;
      const two = o.link.lanes.length > 1 && o.link.oneway; if (two) { const mine = L.link.oneway && L.link.lanes.length > 1; if (mine ? o.idx !== L.idx : (turn > 0.5 ? 1 : 0) !== o.idx) continue; }
      if (L.link.oneway && L.link.lanes.length > 1 && ((L.idx === 0 && turn > 0.6) || (L.idx === 1 && turn < -0.6)) && others.length > 2) continue;
      const D = hyp(a[0] - p[0], a[1] - p[1]), h = o.link === L.link ? 6 : D * (Math.abs(turn) > 0.5 ? 0.42 : 0.33), P = [p, [p[0] + d[0] * h, p[1] + d[1] * h], [a[0] - e[0] * h, a[1] - e[1] * h], a], pts = [], N = D < 1 ? 1 : 12;
      for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t; pts.push([0, 1].map((k) => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k])); }
      const cum = measure(pts); L.moves.push({ pts, cum, len: Math.max(0.05, cum[N]), in: L, out: o, J, turn, cars: [], v: Math.abs(turn) > 0.5 || o.link === L.link ? 4.2 : 99, conf: new Map(), last: null });
    }
    return L.moves;
  }
  /** Nächste Fahrspur zu einem Punkt. dir = gewünschte Richtung, side = der Punkt soll rechts der Spur liegen. */
  function nearLane(list, p, max, dir, side, dot) {
    let best = null, d = max; const q = [0, 0, 0, 0];
    for (const L of list) for (let i = 0; i < L.pts.length - 1; i++) {
      const a = L.pts[i], b = L.pts[i + 1], x = b[0] - a[0], y = b[1] - a[1], l = L.cum[i + 1] - L.cum[i] || 1e-6, t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (l * l), 0, 1); let e = hyp(a[0] + x * t - p[0], a[1] + y * t - p[1]);
      if (dir && (x * dir[0] + y * dir[1]) / l < (dot || 0.8)) continue; if (side && (p[0] - a[0]) * y - (p[1] - a[1]) * x < 0) e += 30; if (e < d) { d = e; best = { lane: L, s: L.cum[i] + l * t, d: e }; }
    }
    return best;
  }
  /** Kürzester Weg über das Spurnetz. Ergebnis: Linie zum Abfahren und Restweg je Spur (cost). */
  function route(list, from, to) {
    const A = nearLane(list, from, 90, null, true), back = new Map(); if (!A) return null;
    for (const L of list) for (const m of moves(L)) { if (!back.has(m.out)) back.set(m.out, []); back.get(m.out).push(m); }
    const goals = [nearLane(list, to, 90, null, true)]; if (goals[0]) { const other = nearLane(list.filter((l) => l !== goals[0].lane), to, 60); if (other) goals.push(other); }
    for (const B of goals) {
      if (!B) continue; const cost = new Map([[B.lane, 0]]), open = [[0, B.lane]], done = new Set();
      while (open.length) { let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i; const [c, L] = open.splice(k, 1)[0]; if (done.has(L)) continue; done.add(L); for (const m of back.get(L) || []) { const n = c + m.len + m.in.len + (Math.abs(m.turn) > 2.4 ? 60 : 0); if (!(cost.get(m.in) <= n)) { cost.set(m.in, n); open.push([n, m.in]); } } }
      const direct = A.lane === B.lane && B.s > A.s; if (!direct && !cost.has(A.lane)) continue;
      const pts = [], legs = [], add = (l) => { for (const p of l) { const q = pts[pts.length - 1]; if (!q || hyp(q[0] - p[0], q[1] - p[1]) > 0.05) pts.push(p); } }; let L = A.lane, s = A.s, first = !direct && A.lane === B.lane;
      for (let guard = 0; guard < 500; guard++) {
        if (L === B.lane && !first) { legs.push(L.key); add(cut(L.pts, s, Math.max(s + 0.2, B.s))); break; } first = false; legs.push(L.key); add(cut(L.pts, s, L.len));
        let best = null, c = Infinity; for (const m of moves(L)) { const v = cost.has(m.out) ? m.len + (m.out === B.lane ? 0 : cost.get(m.out)) + (Math.abs(m.turn) > 2.4 ? 60 : 0) : Infinity; if (v < c) { c = v; best = m; } } if (!best) return null; add(best.pts); L = best.out; s = 0;
      }
      if (pts.length < 2) continue; const cum = measure(pts); return { pts, cum, len: cum[cum.length - 1], keys: legs, cost: new Map([...cost].map(([l, c]) => [l.key, c])), goal: B.lane.key, stop: B.s, side: Math.max(0, B.lane.link.half + 0.75 - (B.lane.link.oneway ? 0 : Math.max(1.65, B.lane.link.half / 2 - 0.1))) };
    }
    return null;
  }
  function conflict(a, b) {
    if (a === b) return false; let r = a.conf.get(b); if (r !== undefined) return r; r = a.in === b.in || a.out === b.out;
    for (let i = 0; !r && i < a.pts.length; i++) for (let j = 0; j < b.pts.length; j++) if ((a.pts[i][0] - b.pts[j][0]) ** 2 + (a.pts[i][1] - b.pts[j][1]) ** 2 < 7.8) { r = true; break; }
    a.conf.set(b, r); b.conf.set(a, r); return r;
  }

  // ---------- Simulation ----------
  const GAP = 1.8, ACC = 2.2, BRK = 3.2;
  class Sim {
    constructor(random) { this.rnd = random || Math.random; this.cars = []; this.walkers = []; this.road = null; this.foot = null; this.lanes = []; this.time = 0; this.mid = [0, 0]; this.R = 500; this.hot = []; this.past = { cars: [], walkers: [] }; this.parked = []; this.grid = new Map(); }
    any(l) { return l[Math.floor(this.rnd() * l.length)]; }

    /** Neues Kartenstück. Autos und Leute bleiben, wo ihre Strecke noch existiert. */
    setRoads(lines, mid, R, open) {
      this.mid = mid; this.R = R; const old = this.lanes;
      const drive = lines.filter((l) => DRIVE[l.cls]), onRoad = strips(drive); this.asphalt = strips(drive, 0.4); this.road = network(drive, 22); this.foot = network(drive.filter((l) => l.cls !== 'motorway').concat(lines.filter((l) => !DRIVE[l.cls] && !beside(l, onRoad))), 9);
      for (const J of this.road.joints) { J.res = []; J.cut = hyp(J.x - mid[0], J.y - mid[1]) > R * 0.92 || (J.arms.length === 1 && !!open && open([J.x, J.y])); }
      this.lanes = lanes(this.road); this.byLane = new Map(this.lanes.map((l) => [l.key, l])); this.total = this.lanes.reduce((s, l) => s + l.len, 0);
      this.pave = this.foot.links.filter((l) => l.len > 6); this.paveTotal = this.pave.reduce((s, l) => s + l.len, 0);
      const cars = this.cars; this.cars = [];
      const lost = [];
      for (const c of cars) {
        lost.push(c); const t = c.on, home = this.byLane.get(t.in ? t.in.key : t.key); if (!home) continue;
        if (t.in) { const m = moves(home).find((q) => t.out.key === q.out.key); if (!m || Math.abs(m.len - t.len) > 1.5) continue; c.on = m; } else { if (Math.abs(home.len - t.len) > 2) continue; c.on = home; c.s = Math.min(c.s, home.len); }
        const next = c.next; c.next = null; c.go = false; c.holds = []; if (!c.on.in) { c.next = next && moves(home).find((q) => q.out.key === next.out.key) || null; }
        if (this.blocked(c.on, c.s, c.L, 0.3)) continue; this.enter(c, c.on); this.cars.push(c); if (c.on.in) this.grant(c, c.on); lost.pop();
      }
      for (const c of lost) if (!this.snap(c)) { if (c.job) c.dead = true; else this.keep(c); }
      this.past.cars = this.past.cars.filter((c) => hyp(c.x - mid[0], c.y - mid[1]) > R * 0.9 || !this.snap(c));
      const gone = (w) => { if (w.free) w.free(); else if (!w.hidden) this.keep(w, true); return false; };
      this.walkers = this.walkers.filter((w) => { if (hyp(w.x - mid[0], w.y - mid[1]) > R * 1.15) return gone(w); if (w.path || !w.l) { w.l = w.l && this.foot.byKey.get(w.l.key) || null; return true; } const l = this.foot.byKey.get(w.l.key); if (!l || Math.abs(l.len - w.l.len) > 2) return this.settle(w) || gone(w); w.l = l; return true; });
      this.past.walkers = this.past.walkers.filter((w) => { if (hyp(w.x - mid[0], w.y - mid[1]) > R * 0.9 || !this.settle(w)) return true; w.dead = false; this.walkers.push(w); return false; });
      return old.length > 0;
    }
    /** Merkt sich Autos und Leute außerhalb des Kartenstücks, damit sie später wieder genau dort sind. */
    keep(o, person) { const l = person ? this.past.walkers : this.past.cars; o.holds = []; l.push(o); if (l.length > 1500) l.splice(0, 300); }
    snap(c) {
      if (c.dx === undefined) return false; const n = nearLane(this.lanes, [c.fx, c.fy], 3.5, [c.dx, c.dy]) || nearLane(this.lanes, [c.fx, c.fy], 9, [c.dx, c.dy], false, 0.2); if (!n || n.lane.len < 2 || this.blocked(n.lane, n.s, c.L, 0.5)) return false;
      Object.assign(c, { s: n.s, next: null, go: false, holds: [], odo: 0, wait: 0, dead: false, v: Math.min(c.v || 0, n.lane.v) }); this.enter(c, n.lane); this.cars.push(c); return true;
    }
    settle(w) { const n = this.foot && this.nearest([w.x, w.y], 6); if (!n) return false; Object.assign(w, { l: n.l, s: n.s, side: n.side, path: null, then: null, wait: 0 }); return true; }
    blocked(t, s, L, gap) { return t.cars.some((o) => s - L - gap < o.s && s > o.s - o.L - gap); }
    enter(c, t) { c.on = t; let i = t.cars.length; while (i > 0 && t.cars[i - 1].s < c.s) i--; t.cars.splice(i, 0, c); }
    leave(c) { const l = c.on.cars, i = l.indexOf(c); if (i >= 0) l.splice(i, 1); }
    grant(c, m) { const h = { m, c, J: m.J, end: null }; m.J.res.push(h); c.holds.push(h); }
    free1(h) { const i = h.J.res.indexOf(h); if (i >= 0) h.J.res.splice(i, 1); }
    drop(c) { this.leave(c); for (const h of c.holds) this.free1(h); if (c.on.in && c.on.in.last === c) c.on.in.last = null; c.dead = true; }

    addCar(o, far) {
      for (let k = 0; k < 12; k++) {
        const L = this.any(this.lanes); if (!L || this.rnd() > (0.25 + L.link.rank * 0.16)) continue; const s = o.L + this.rnd() * (L.len - o.L - 2); if (L.len < o.L + 4) continue;
        const q = at(L, s, [0, 0, 0, 0]), d = hyp(q[0] - this.mid[0], q[1] - this.mid[1]); if (d > this.R * 0.95 || (far && d < far)) continue; if (this.blocked(L, s, o.L, 5)) continue;
        const c = Object.assign(o, { s, v: L.v * 0.6, want: 0.85 + this.rnd() * 0.3, next: null, go: false, holds: [], odo: 0, wait: 0, fx: q[0], fy: q[1], rx: q[0] - q[2] * o.L, ry: q[1] - q[3] * o.L, x: 0, y: 0, yaw: 0 }); this.enter(c, L); this.pose(c, true); this.cars.push(c); return c;
      }
      return null;
    }
    /** Lieferwagen auf seine Strecke setzen. job = Ergebnis von route(), p = Punkt, d = Richtung. */
    addTruck(o, p, d, job, prog) {
      const n = nearLane(this.lanes, p, 6, d); if (!n || this.blocked(n.lane, n.s, o.L, 2.5)) return null;
      const c = Object.assign(o, { s: n.s, v: 0, want: 1.15, next: null, go: false, holds: [], odo: 0, wait: 0, dead: false, there: false, off: 0, prog: prog || 0, job, rx: p[0] - d[0] * o.L, ry: p[1] - d[1] * o.L }); this.enter(c, n.lane); this.pose(c, true); this.cars.push(c); return c;
    }
    /** Wie weit ist ein Lieferwagen auf seinem Weg? off = Abstand von der geplanten Linie. */
    track(c) { const w = c.job, q = this.q3 || (this.q3 = [0, 0, 0, 0]); let best = c.prog, d = 1e9; for (let s = Math.max(0, c.prog - 6); s < Math.min(w.len + 1.5, c.prog + 45); s += 1.5) { at(w, Math.min(w.len, s), q); const e = (q[0] - c.fx) ** 2 + (q[1] - c.fy) ** 2; if (e < d) { d = e; best = Math.min(w.len, s); } } c.prog = Math.max(c.prog, best); c.off = Math.sqrt(d); }
    /** Weg über die Kreuzung: Lieferwagen folgen ihrer Strecke, alle anderen fahren irgendwohin. */
    choose(c, m) {
      if (!c.job) return this.any(m); let best = m[0], v = Infinity; const s0 = c.prog || 0;
      for (const x of m) {           // die Abzweigung, die am dichtesten an der geplanten Linie bleibt
        const p = at(x.out, Math.min(x.out.len, 16), [0, 0, 0, 0]); let d = 1e9; for (let s = Math.max(0, s0 - 5); s < Math.min(c.job.len, s0 + c.on.len - c.s + 60); s += 2.5) { const q = at(c.job, s, [0, 0, 0, 0]); if (q[2] * p[2] + q[3] * p[3] > 0.5) d = Math.min(d, hyp(q[0] - p[0], q[1] - p[1])); }
        if (x.out.key === c.job.goal) d = Math.min(d, 1); if (d < 5 && d < v) { v = d; best = x; }
      }
      if (v < 5) return best; if (m.every((x) => Math.abs(x.turn) > 2.4)) return null;      // Kartenrand: hier geht es ohne Verkehr weiter const e = c.job.pts[c.job.pts.length - 1];
      for (const x of m) { const p = x.out.pts[x.out.pts.length - 1], k = c.job.cost.has(x.out.key) ? (x.out.key === c.job.goal ? 0 : c.job.cost.get(x.out.key)) + (Math.abs(x.turn) > 2.4 ? 60 : 0) : 1e5 + hyp(p[0] - e[0], p[1] - e[1]); if (k < v) { v = k; best = x; } } return best;
    }
    pose(c, still) {
      const q = at(c.on, c.s, this.q || (this.q = [0, 0, 0, 0])); if (!still) { const dx = q[0] - c.rx, dy = q[1] - c.ry, d = hyp(dx, dy) || 1e-6; c.rx = q[0] - dx / d * c.L; c.ry = q[1] - dy / d * c.L; }
      c.fx = q[0]; c.fy = q[1]; c.x = (c.fx + c.rx) / 2; c.y = (c.fy + c.ry) / 2; c.dx = (c.fx - c.rx) / c.L; c.dy = (c.fy - c.ry) / c.L; c.yaw = Math.atan2(-c.dx, c.dy);
    }
    /** Abstand zum Vordermann, auch über die Kreuzung hinweg. */
    ahead(c) {
      const t = c.on, i = t.cars.indexOf(c); if (i > 0) { const o = t.cars[i - 1]; return [o.s - o.L - c.s, o.v]; }
      let base = t.len - c.s; const last = (r) => r.cars[r.cars.length - 1];
      if (t.in) { const o = last(t.out); return o ? [base + o.s - o.L, o.v] : [1e3, 20]; }
      let best = [1e3, 20]; if (t.last && t.last.on.in === t) best = [base + t.last.s - t.last.L, t.last.v];
      if (c.next && c.go) { let o = last(c.next); if (o) { const g = base + o.s - o.L; if (g < best[0]) best = [g, o.v]; } else { o = last(c.next.out); if (o) { const g = base + c.next.len + o.s - o.L; if (g < best[0]) best = [g, o.v]; } } }
      return best;
    }
    /** Darf das Auto in die Kreuzung? */
    may(c) {
      const m = c.next, J = m.J; for (const r of J.res) if (r.m !== m && conflict(r.m, m)) return false;
      let need = c.L + GAP + 0.7; for (const r of J.res) if (r.m.out === m.out && r.c.on !== m.out) need += r.c.L + GAP; const o = m.out.cars[m.out.cars.length - 1]; if (o && o.s - o.L < need && (o.v < 6 || o.s - o.L < 3)) return false;
      if (m.out.len < need && J.res.some((r) => r.m.out === m.out)) return false;
      if (J.arms.length > 2) for (const l of J.ins) {
        if (l === m.in) continue; const x = l.cars[0]; if (!x || !x.next || x.go || !conflict(x.next, m)) continue; const d = l.len - x.s;
        if (x.wait > c.wait + 2.5 && x.wait > 3 && x.open) return false;                                    // wer länger wartet, darf zuerst
        if (l.link.rank > m.in.link.rank && d < 6 + x.v * 2.2 && x.v > 1 && c.wait < 9) return false;     // Hauptstraße hat Vorfahrt
      }
      return true;
    }
    stepCar(c, dt) {
      const t = c.on; let v0 = Math.min(t.v, t.in ? Math.min(t.in.v, t.out.v) : 99) * c.want, [gap, vo] = this.ahead(c);
      if (!t.in) {
        const rest = t.len - c.s; if (!c.next) { const m = moves(t); c.next = m.length ? this.choose(c, m) : null; }
        if (c.next) {
          if (c.next.v < v0) v0 = Math.min(v0, Math.sqrt(c.next.v ** 2 + 2 * 2 * Math.max(0, rest)));
          if (!c.go && rest < 6 + c.v * c.v / 4) { c.open = !c.next.J.res.some((r) => r.m !== c.next && conflict(r.m, c.next)); if (t.cars[0] === c && this.may(c)) { c.go = true; this.grant(c, c.next); } }
          else if (c.go && c.wait > 1.5 && rest > 0.05 && gap < 4) { c.go = false; this.free1(c.holds.pop()); }   // Platz vor uns ist doch belegt: Kreuzung freigeben
          if (!c.go && rest + GAP - 0.4 < gap) { gap = rest + GAP - 0.4; vo = 0; }
        } else if (rest < 1) { c.dead = c.away = true; return; }
        if (c.job && t.key === c.job.goal && c.s <= c.job.stop + 2) {          // Lieferziel: rechts ranfahren und halten
          const left = c.job.stop - c.s; if (left < 0.7) { c.there = true; this.leave(c); for (const h of c.holds) this.free1(h); c.holds = []; c.v = 0; return; } if (left + GAP - 0.5 < gap) { gap = left + GAP - 0.5; vo = 0; } v0 = Math.min(v0, 1.2 + left * 0.45);
        }
      }
      // Menschen auf der Fahrbahn
      for (const w of this.hot) { const x = w.x - c.fx, y = w.y - c.fy; if (x > 25 || x < -25 || y > 25 || y < -25 || x * c.dx + y * c.dy < -0.5) continue;
        for (let d = 0; d < 7 + c.v * c.v / 5; d += 1.4) { const p = this.along(c, d); if ((p[0] - w.x) ** 2 + (p[1] - w.y) ** 2 < 3.4) { const g = Math.max(0.1, d - 1.3 + GAP * 0.4); if (g < gap) { gap = g; vo = 0; } break; } } }
      const want = GAP + Math.max(0, c.v * 1.1 + c.v * (c.v - vo) / (2 * Math.sqrt(ACC * BRK))), a = ACC * (1 - (c.v / v0) ** 4 - (want / Math.max(0.2, gap)) ** 2);
      c.v = clamp(c.v + Math.max(-9, a) * dt, 0, 30); let ds = c.v * dt; if (ds > gap - 0.35) { ds = Math.max(0, gap - 0.35); c.v = Math.min(c.v, ds / dt); }
      c.wait = c.v < 0.4 ? c.wait + dt : c.v > 2 ? 0 : c.wait; c.s += ds; c.odo += ds;
      if (c.wait > 50) { c.dead = true; return; }
      if (c.s > c.on.len) {
        if (!c.on.in) { if (!c.go) { c.s = c.on.len; c.v = 0; } else { const from = c.on, m = c.next; this.leave(c); c.s -= from.len; from.last = c; this.enter(c, m); } }
        else { const m = c.on; this.leave(c); c.s -= m.len; c.next = null; c.go = false; this.enter(c, m.out); for (const h of c.holds) if (h.m === m) h.end = c.odo + c.L + 0.4; }
      }
      if (c.holds.length && c.holds[0].end !== null && c.odo > c.holds[0].end) this.free1(c.holds.shift());
      if (ds > 0.0005) { this.pose(c); if (c.job) this.track(c); }
    }

    /** Wo ist die Autospitze in d Metern? Folgt Spur und geplantem Weg über die Kreuzung. */
    along(c, d) {
      const q = this.q2 || (this.q2 = [0, 0, 0, 0]); let t = c.on, s = c.s + d; if (s <= t.len) return at(t, s, q); s -= t.len; if (!t.in) { if (!c.next) return at(t, t.len, q); t = c.next; if (s <= t.len) return at(t, s, q); s -= t.len; }
      return at(t.out, Math.min(s, t.out.len), q);
    }
    /** Autos in Felder von 8 m einsortieren, damit Fußgänger schnell wissen, was neben ihnen steht. */
    sortCars() { const g = this.grid; g.clear(); const put = (c) => { for (const k of [-0.5, 0, 0.5]) { const x = Math.floor((c.x + c.dx * c.L * k) / 8), y = Math.floor((c.y + c.dy * c.L * k) / 8), i = x * 1e5 + y, l = g.get(i); if (!l) g.set(i, [c]); else if (l[l.length - 1] !== c) l.push(c); } }; this.cars.forEach(put); this.parked.forEach(put); }
    /** Steht an diesem Punkt ein Auto? */
    body(x, y) {
      const i = Math.floor(x / 8), j = Math.floor(y / 8);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const c of this.grid.get((i + a) * 1e5 + j + b) || []) { const u = x - c.x, v = y - c.y; const a1 = c.L / 2 + 0.45 - Math.abs(u * c.dx + v * c.dy), b1 = (c.W || 0.98) + 0.32 - Math.abs(u * c.dy - v * c.dx); if (a1 > 0 && b1 > 0) { this.deep = Math.min(a1, b1); return c; } }
      return null;
    }
    // ---------- Fußgänger ----------
    lat(w) { const l = w.l; return l.drive ? l.half + WALKWAY / 2 + w.off : l.rank ? l.half - 0.5 + w.off * 0.4 : l.half * 0.45 + w.off * 0.4; }
    /** Punkt auf dem Gehweg: side 1 = rechts in Zeichenrichtung der Strecke. */
    curb(l, s, side, lat) { const q = at(l, s, [0, 0, 0, 0]); return [q[0] + q[3] * side * lat, q[1] - q[2] * side * lat]; }
    addWalker(o, far) {
      for (let k = 0; k < 12; k++) { const l = this.any(this.pave); if (!l) return null; if (!l.drive && this.rnd() < 0.5) continue; const w = Object.assign(o, { l, s: this.rnd() * l.len, side: this.rnd() < 0.5 ? 1 : -1, dir: this.rnd() < 0.5 ? 1 : -1, off: 0, path: null, x: 0, y: 0 }); w.off = clamp(w.dir * w.side * 0.45 + (this.rnd() - 0.5) * 0.7, -0.8, 0.8); const p = this.curb(l, w.s, w.side, this.lat(w)), d = hyp(p[0] - this.mid[0], p[1] - this.mid[1]); if (d > this.R * 0.9 || (far && d < far) || w.s < l.gapA || w.s > l.len - l.gapB || this.asphalt(p)) continue; w.x = p[0]; w.y = p[1]; this.walkers.push(w); return w; }
      return null;
    }
    /** Am Ende der Strecke: um die Ecke gehen oder die nächste Straße überqueren. */
    corner(w) {
      const l = w.l, end = w.dir > 0 ? 1 : 0, J = end ? l.B : l.A, n = J.arms.length; let i = J.arms.findIndex((a) => a.l === l && a.end === end), rot = w.side * w.dir > 0 ? -1 : 1; // rechts laufend liegt die nächste Straße im Uhrzeigersinn... siehe Test
      const spot = (k, r) => { const a = J.arms[k], out = a.end ? -1 : 1, side = r * out, me = { l: a.l, off: w.off }; return [side, this.curb(a.l, a.end ? a.l.len - a.gap : a.gap, side, this.lat(me)), a, out]; };
      w.path = [];
      if (n === 1) { const lat = this.lat(w), s = end ? l.len : 0, over = this.curb(l, s, -w.side, lat); if (l.drive) over.cross = { a: [w.x, w.y], b: over }; w.path.push(over); w.side = -w.side; w.dir = -w.dir; w.off = -w.off; w.s = end ? l.len - 0.1 : 0.1; w.then = null; return; }
      rot = -rot; let k = (i + (rot > 0 ? n - 1 : 1)) % n, hops = 0;                        // rot > 0: rechte Straßenseite, nächste Straße rechts
      while (hops < n - 2 && this.rnd() < (J.arms[k].l.drive ? 0.42 : 0.6)) { const near = spot(k, rot), over = spot(k, -rot); w.path.push(near[1]); over[1].cross = J.arms[k].l.drive ? { a: near[1], b: over[1] } : null; w.path.push(over[1]); k = (k + (rot > 0 ? n - 1 : 1)) % n; hops++; }
      const [side, p, a, out] = spot(k, rot); w.path.push(p); w.l = a.l; w.side = side; w.dir = out; w.s = a.end ? a.l.len - a.gap : a.gap;
    }
    free(cr) {                       // kommt gerade ein Auto?
      const mx = (cr.a[0] + cr.b[0]) / 2, my = (cr.a[1] + cr.b[1]) / 2, h = hyp(cr.b[0] - cr.a[0], cr.b[1] - cr.a[1]) / 2;
      for (const c of this.cars) { const x = mx - c.fx, y = my - c.fy; if (x > 45 || x < -45 || y > 45 || y < -45) continue; const f = x * c.dx + y * c.dy, side = Math.abs(x * c.dy - y * c.dx); if (side < h + 1 && f > -c.L - 1.5 && f < 1) return false; if (c.there) continue;
        const ux = (cr.b[0] - cr.a[0]) / (h * 2 || 1), uy = (cr.b[1] - cr.a[1]) / (h * 2 || 1); for (let d = 0; d < 4 + Math.max(c.v, c.go ? 3 : 0) * (h * 2 / 1.5 * 0.7 + 1); d += 1.5) { const p = this.along(c, d), e = (p[0] - mx) * ux + (p[1] - my) * uy, o = Math.abs((p[0] - mx) * uy - (p[1] - my) * ux); if (Math.abs(e) < h && o < 1.9) return false; } }
      return true;
    }
    stepWalker(w, dt) {
      if (w.wait > 0) { w.wait -= dt; w.moving = 0; if (w.wait <= 0 && w.after) { const f = w.after; w.after = null; f(w); } return; }
      let left = w.speed * dt; w.road = false; const wx = w.x, wy = w.y;
      this.walk(w, left, dt);
      if (!w.hidden && (w.x !== wx || w.y !== wy)) {        // nie durch ein Auto laufen: stehen bleiben, bis es weg ist
        const c = this.body(w.x, w.y), deep = c && this.deep; if (c && !(this.body(wx, wy) === c && deep <= this.deep + 0.001)) { const back = w.path ? null : w.s - w.dir * left; w.x = wx; w.y = wy; if (back !== null && w.l && !w.path) w.s = clamp(back, 0, w.l.len); w.moving = 0; w.stuck = (w.stuck || 0) + dt; w.road = !!w.path; } else w.stuck = Math.max(0, (w.stuck || 0) - dt);
      }
      if (w.stuck > 1.5 && w.path && !w.calm && !(w.shy > 0)) { w.stuck = 0; w.shy = 6; w.path = null; w.then = null; this.rejoin(w); }   // zurück zum Gehweg, das Auto darf weiter
      if (w.shy > 0) { w.shy -= dt; if (w.stuck > 0.4) w.road = false; }
      if (w.road || w.moving) this.dodge(w, dt);
    }
    /** Kommt ein Auto beim Abbiegen zu nah, macht man einen Schritt zur Seite. */
    dodge(w, dt) {
      const c = w.hidden ? null : this.body(w.x, w.y); if (!c || this.deep < 0.2) return; const u = w.x - c.x, v = w.y - c.y, f = u * c.dx + v * c.dy, s = u * c.dy - v * c.dx, k = Math.min(this.deep - 0.15, dt * 3);
      if (c.L / 2 + 0.45 - Math.abs(f) < (c.W || 0.98) + 0.32 - Math.abs(s)) { const q = f < 0 ? -k : k; w.x += c.dx * q; w.y += c.dy * q; } else { const q = s < 0 ? -k : k; w.x += c.dy * q; w.y -= c.dx * q; }
    }
    walk(w, left, dt) {
      if (w.path) {
        while (left > 0 && w.path.length) {
          const q = w.path[0], x = q[0] - w.x, y = q[1] - w.y, d = hyp(x, y);
          if (q.cross && !q.cross.ok) { if (!this.free(q.cross)) { w.moving = 0; this.turn(w, x, y, dt); return; } q.cross.ok = true; }
          if (q.cross) left *= 1.15; w.road = !w.calm; if (d <= left) { w.x = q[0]; w.y = q[1]; left -= d; w.path.shift(); } else { w.x += x / d * left; w.y += y / d * left; left = 0; } w.moving = w.speed; this.turn(w, x, y, dt);
        }
        if (w.path.length) return; w.path = null; if (w.then) { const f = w.then; w.then = null; f(w); return; } if (!w.l) this.rejoin(w); return;
      }
      if (!w.l) { this.rejoin(w); return; }
      w.s += w.dir * left; const a = w.l.gapA, b = w.l.len - w.l.gapB;
      if (w.dir > 0 ? w.s >= b : w.s <= a) { w.s = clamp(w.s, 0, w.l.len); this.corner(w); return; }
      let p = this.curb(w.l, w.s, w.side, this.lat(w)); for (const c of this.parked) if (Math.abs(p[0] - c.x) < 9 && Math.abs(p[1] - c.y) < 9) { const u = (p[0] - c.x) * c.dx + (p[1] - c.y) * c.dy; if (Math.abs(u) < c.L / 2 + 2.5) p = this.curb(w.l, w.s, w.side, Math.max(this.lat(w), w.l.half + 2.7)); }
      const x = p[0] - w.x, y = p[1] - w.y, d = hyp(x, y), max = w.speed * dt * 1.6; w.x += d > max ? x / d * max : x; w.y += d > max ? y / d * max : y; w.moving = w.speed; if (d > 1e-4) this.turn(w, x, y, dt);
    }
    /** Zurück auf den nächsten Gehweg. */
    rejoin(w) { const n = this.nearest([w.x, w.y], 200); if (!n) { w.dead = true; return; } Object.assign(w, { l: n.l, s: n.s, side: n.side, dir: this.rnd() < 0.5 ? 1 : -1, calm: false }); w.path = [this.curb(n.l, n.s, n.side, this.lat(w))]; }
    turn(w, x, y, dt) { let d = Math.atan2(-x, y) - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw += d * Math.min(1, dt * 9); }
    /** Nächster Gehweg zu einem Punkt: Strecke, Meter, Seite. */
    nearest(p, max) {
      let best = null, d = max || 160; for (const l of this.foot.links) for (let i = 0; i < l.pts.length - 1; i++) { const a = l.pts[i], b = l.pts[i + 1], x = b[0] - a[0], y = b[1] - a[1], L = l.cum[i + 1] - l.cum[i] || 1e-6, t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (L * L), 0, 1), px = a[0] + x * t, py = a[1] + y * t, e = hyp(px - p[0], py - p[1]) + (l.drive ? 0 : 4); if (e < d) { d = e; best = { l, s: l.cum[i] + L * t, side: (p[0] - px) * y - (p[1] - py) * x > 0 ? 1 : -1, p: [px, py] }; } }
      return best;
    }
    step(dt) {
      if (!this.road) return; this.time += dt; this.hot = this.walkers.filter((w) => w.road && !w.hidden);
      for (const c of this.cars) if (!c.dead && !c.there) this.stepCar(c, dt); this.sortCars();
      for (const w of this.walkers) this.stepWalker(w, dt);
      if (this.cars.some((c) => c.dead)) { for (const c of this.cars) if (c.dead) { this.drop(c); if (!c.job && c.away) this.keep(c); } this.cars = this.cars.filter((c) => !c.dead); }
      if (this.cars.some((c) => c.there)) this.cars = this.cars.filter((c) => !c.there);
      if (this.walkers.some((w) => w.dead)) this.walkers = this.walkers.filter((w) => { if (w.dead && w.free) w.free(); return !w.dead; });
    }
  }
  return { Sim, route, cut, strips, zebras, network, lanes, moves, ROADS, DRIVE, WALKWAY, width, at, measure };
});
