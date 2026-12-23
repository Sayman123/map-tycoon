/* Stromnetz: verbindet Panels, Windräder und Strommasten sichtbar mit ihrem Speicher.
   Solange eine Anlage Strom macht, laufen Lichtpunkte durch die Leitungen zum Speicher. */
'use strict';
const Power = (() => {
  const E = Engine, GAP = 15, RISE = 7.7, SUN = [1, 0.8, 0.2], WIND = [0.45, 0.92, 1];
  let nets = [], far = 0;

  /** Kabel als dünnes, vierkantiges Rohr entlang der Punkte. */
  function cable(v, pts, r, c) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1e-6, h = Math.hypot(d[0], d[1]) || 1e-6, s = h > 0.01 ? [d[1] / h, -d[0] / h, 0] : [1, 0, 0], u = [s[1] * d[2] / l, -s[0] * d[2] / l, (s[0] * d[1] - s[1] * d[0]) / -l];
      const R = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => [s[0] * x + u[0] * y, s[1] * x + u[1] * y, s[2] * x + u[2] * y]), P = (p, k) => [p[0] + R[k][0] * r, p[1] + R[k][1] * r, p[2] + R[k][2] * r];
      for (let k = 0; k < 4; k++) { const e = (k + 1) % 4, A = [P(a, k), R[k]], B = [P(a, e), R[e]], C = [P(b, e), R[e]], D = [P(b, k), R[k]]; for (const [p, n] of [A, B, C, A, C, D]) v.push(...p, ...n, ...c, 0); }
    }
  }
  /** Leitung zwischen zwei Masten, hängt in der Mitte leicht durch. */
  function sag(a, b, off) {
    const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1, n = Math.max(3, Math.min(9, Math.round(l / 12))), deep = Math.min(2.6, l * 0.022), out = []; for (let i = 0; i <= n; i++) { const t = i / n; out.push([a[0] + x * t + y / l * off, a[1] + y * t - x / l * off, a[2] + (b[2] - a[2]) * t - deep * 4 * t * (1 - t)]); } return out;
  }
  /** Baut das Netz eines Speichers: jeder Mast und jede Anlage hängt am nächsten Punkt, der schon verbunden ist. */
  function build(b, local, lift) {
    const N = [{ p: local(b.pos), z: lift(b.pos), hub: true }]; for (const q of b.poles || []) N.push({ p: local(q), z: lift(q), pole: true }); const poles = N.length; for (const [k, x, y] of b.units || []) N.push({ p: local([x, y]), z: lift([x, y]), unit: k, kind: E.UNITS[k].kind, h: Math.random() });
    const best = new Array(N.length).fill(1e9), from = new Array(N.length).fill(0), order = [0], done = new Array(N.length).fill(false);
    const touch = (i) => { done[i] = true; for (let j = 1; j < N.length; j++) if (!done[j] && !(N[i].unit && j < poles)) { const d = Math.hypot(N[i].p[0] - N[j].p[0], N[i].p[1] - N[j].p[1]) * (N[i].pole ? 0.85 : 1); if (d < best[j]) { best[j] = d; from[j] = i; } } }; touch(0);
    for (const [lo, hi] of [[1, poles], [poles, N.length]]) for (let n = lo; n < hi; n++) { let k = -1; for (let j = lo; j < hi; j++) if (!done[j] && (k < 0 || best[j] < best[k])) k = j; touch(k); order.push(k); }
    const v = [], wire = [0.17, 0.2, 0.23]; N[0].D = 0; N.forEach((n) => { n.sun = n.wind = 0; });
    for (const i of order.slice(1)) {
      const a = N[i], q = N[from[i]]; a.up = q; const air = a.pole;
      if (air) { const A = [...a.p, a.z + RISE], B = [...q.p, q.z + (q.hub ? 4.9 : RISE)]; a.way = sag(A, B, 0); for (const o of [-0.95, 0.95]) cable(v, sag([A[0], A[1], A[2] - 0.55], [B[0], B[1], B[2] - (q.hub ? 0 : 0.55)], o), 0.045, wire); cable(v, a.way, 0.045, wire); a.yaw = Math.atan2(q.p[0] - a.p[0], -(q.p[1] - a.p[1])); }
      else { const n = Math.max(1, Math.min(6, Math.round(Math.hypot(a.p[0] - q.p[0], a.p[1] - q.p[1]) / 25))); a.way = []; for (let k = 0; k <= n; k++) a.way.push([0, 1].map((c) => a.p[c] + (q.p[c] - a.p[c]) * k / n).concat(a.z + (q.z - a.z) * k / n + 0.12)); if (q.pole) a.way.push([...q.p, q.z + RISE]); cable(v, a.way.slice(0, n + 1), 0.09, wire); if (q.pole) cable(v, a.way.slice(n).map((p) => [p[0] + 0.24, p[1], p[2]]), 0.06, wire); }
      a.cum = [0]; for (let k = 1; k < a.way.length; k++) a.cum.push(a.cum[k - 1] + Math.hypot(...a.way[k].map((c, o) => c - a.way[k - 1][o]))); a.D = q.D + a.cum[a.cum.length - 1];
    }
    for (const i of order.slice().reverse()) { const a = N[i]; if (a.unit) a[a.kind === 'solar' ? 'sun' : 'wind']++; if (a.up) { a.up.sun += a.sun; a.up.wind += a.wind; } }
    return { b, N, v, wind: E.siteInfo(b.pos).wind, run: 0 };
  }
  /** Alle Netze neu bauen. add(mast) stellt die Masten auf. Ergebnis: die Dreiecke aller Kabel. */
  function place(list, local, lift, mast) {
    const old = new Map(nets.map((n) => [n.b.id, n.run])); nets = list.map((b) => build(b, local, lift)); const v = [];
    for (const n of nets) { n.run = old.get(n.b.id) || 0; for (const a of n.N) if (a.pole) mast(a.p[0], a.p[1], a.z, a.yaw || 0, n.b); for (let i = 0; i < n.v.length; i += 6000) v.push(...n.v.slice(i, i + 6000)); } return v;
  }
  /** Lichtpunkte für dieses Bild. add(x, y, z, größe, farbe). height(k) = Nabenhöhe eines Windrads. */
  function flow(now, dt, mid, R, add, height) {
    far = 0; for (const n of nets) {
      const root = n.N[0], out = R + 900; if (n.N.length < 2 || Math.abs(root.p[0] - mid[0]) > out + 1500 || Math.abs(root.p[1] - mid[1]) > out + 1500) continue;
      if (!(n.next > now)) { const w = E.weather(n.b.pos, now); n.sun = n.b.broken ? 0 : E.sunAt(n.b.pos, now) * w.sun; n.blow = n.b.broken ? 0 : n.wind * w.wind; n.next = now + 700; }
      const sun = n.sun > 0.04 ? Math.min(1, 0.35 + n.sun) : 0, wind = n.blow > 0.04 ? Math.min(1, 0.35 + n.blow) : 0, force = Math.max(root.sun ? sun : 0, root.wind ? wind : 0); if (!force) continue; n.run += dt * (5 + 9 * force);
      const close = (p, r) => Math.abs(p[0] - mid[0]) < r && Math.abs(p[1] - mid[1]) < r;
      for (const a of n.N) {
        if (!a.up || !close(a.p, R)) continue; const s = a.sun ? sun : 0, w = a.wind ? wind : 0; if (!s && !w) continue; const size = Math.min(1.5, 0.75 + Math.sqrt(a.sun + a.wind) * 0.09);
        for (let k = Math.ceil((a.up.D + n.run) / GAP), r = k * GAP - n.run; r <= a.D && far < 420; k++, r += GAP) { const d = a.D - r; let i = 0; while (i < a.cum.length - 2 && a.cum[i + 1] < d) i++; const t = Math.min(1, Math.max(0, (d - a.cum[i]) / (a.cum[i + 1] - a.cum[i] || 1))), p = a.way[i], q = a.way[i + 1]; far++; add(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + 0.06, size, s && (!w || k % 2) ? SUN : WIND); }
        if (a.unit && far < 420) {                 // Funken: über den Panels steigen sie auf, am Windrad laufen sie den Turm hinunter
          const t = (now / 2600 + a.h) % 1; far++; if (a.kind === 'solar') { const u = (a.h * 7.3 + Math.floor(now / 2600 + a.h) * 0.37) % 1 - 0.5; add(a.p[0] + u * 5, a.p[1] - 0.3, a.z + 1.6 + t * 2.4, Math.sin(t * Math.PI) * 1.1, SUN); } else add(a.p[0], a.p[1] - 0.3, a.z + height(a.unit) * (1 - t), 0.6 + height(a.unit) * 0.016, WIND);
        }
      }
      if (close(root.p, R)) add(root.p[0], root.p[1], root.z + 5.4, 2.4 + Math.sin(now / 260) * 0.5, root.sun && sun ? SUN : WIND);
    }
  }
  return { place, flow, get nets() { return nets; } };
})();
