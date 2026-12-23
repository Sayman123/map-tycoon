/* Karten-Ansichten: legt ein Netz aus Sechsecken über die Karte und färbt es nach Kunden, Leuten, Strom, Rivalen oder Luft. */
'use strict';
const Lens = (() => {
  const E = Engine, NONE = { type: 'FeatureCollection', features: [] }, SQ = Math.sqrt(3); let map = null, on = '', world = null, me = null, towns = new Map(), late = 0, changed = () => {}, stamp = '', busy = false;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  /** Verlauf aus mehreren Farben, v von 0 bis 1. */
  const ramp = (l) => { const c = l.map(rgb); return (v) => { const x = Math.max(0, Math.min(1, v)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)); return 'rgb(' + mix(c[i], c[i + 1], x - i).join() + ')'; }; };
  const BLUE = ['#dbe9fb', '#86b6f0', '#257de0', '#123f7d'], SUN = ['#fdf0c4', '#f7c948', '#d97c0b', '#8a4204'], AIR = ['#2f9e5a', '#e9ecdf', '#a56a3a', '#5a3118'];
  const VIEWS = {
    kunden: { name: 'Kunden', icon: 'users', text: 'Wo am meisten Leute einkaufen', from: 'wenig', to: 'viel', colors: BLUE, get(p, s) { const t = towns.get(E.townKey(p)); return { v: Math.sqrt(s.demand * (1 + (t || 0)) / 2.6), a: 0.62 }; } },
    leute: { name: 'Leute', icon: 'users-round', text: 'Wer wo wohnt', near: 11.5, keys: () => Object.values(E.folk.GROUPS).map((g) => [g.color, g.name]), get(p) { const m = E.folk.mix(world.buildings, p), i = m.indexOf(Math.max(...m)); return { c: Object.values(E.folk.GROUPS)[i].color, a: 0.2 + Math.max(0, m[i] - 0.33) * 1.5 }; } },
    strom: { name: 'Strom', icon: 'zap', text: 'Wind und Sonne, dazu dein Netz', from: 'schwach', to: 'stark', colors: SUN, keys: () => [['#6a4ce2', 'Dein Netz']], get(p, s) { for (const [q, r] of nets) if (Math.abs(q[1] - p[1]) < 0.02 && E.distKm(q, p) < r) return { c: '#6a4ce2', a: 0.5 }; const sun = Math.cos(p[1] * Math.PI / 180); return { v: (s.wind * 0.6 + sun * 0.4 - 0.3) / 0.6, a: 0.55 }; } },
    rivalen: { name: 'Rivalen', icon: 'swords', text: 'Wem welches Viertel gehört', near: 9.5, keys: () => rule.map((x) => [x.color, x.name]), get(p) { const o = {}; for (const [q, w, id] of power) { if (Math.abs(q[1] - p[1]) > 0.02) continue; const d = E.distKm(q, p); if (d < 1.8) o[id] = (o[id] || 0) + w * (1 - d / 1.8); } let best = null, sum = 0; for (const k in o) { sum += o[k]; if (!best || o[k] > o[best]) best = k; } if (!best) return null; const x = rule.find((r) => r.id === best); return x && { c: x.color, a: Math.min(0.52, 0.16 + o[best] * 0.2) * (0.55 + 0.45 * o[best] / sum) }; } },
    luft: { name: 'Luft', icon: 'leaf', text: 'Saubere und schmutzige Ecken', near: 10.5, from: 'sauber', to: 'schmutzig', colors: AIR, get(p) { let s = 0; for (const [q, n] of dirt) { if (Math.abs(q[1] - p[1]) > 0.016) continue; const d = E.distKm(q, p); if (d < 1.6) s += n * (1 - d / 1.6); } if (Math.abs(s) < 0.15) return { c: '#e9ecdf', a: 0.3 }; return { v: s < 0 ? Math.max(0, 0.33 + s / 24) : 0.33 + Math.sqrt(Math.min(1, s / 30)) * 0.67, a: 0.6 }; } },
  };
  for (const k in VIEWS) if (VIEWS[k].colors) VIEWS[k].paint = ramp(VIEWS[k].colors);
  let nets = [], power = [], rule = [], dirt = [];
  /** Sammelt einmal, was die Ansicht aus der Welt braucht, statt für jedes Sechseck neu zu suchen. */
  function gather() {
    const N = E.nature, own = world.buildings.filter((b) => b.owner === me); nets = []; if (on === 'strom') for (const b of own) if (E.TYPES[b.type].power === 'hub') { nets.push([b.pos, E.HUB_KM]); for (const q of b.poles || []) nets.push([q, E.MAST.km]); }
    if (on === 'rivalen') { power = world.buildings.filter((b) => b.owner !== E.NPC && !E.TYPES[b.type].gift).map((b) => [b.pos, 0.8 + b.level * 0.2, b.owner]); const seen = new Set(power.map((x) => x[2])); rule = world.players.filter((p) => seen.has(p.id)).map((p) => ({ id: p.id, name: p.id === me ? 'Du' : p.name, color: p.color })); }
    if (on === 'luft') dirt = world.buildings.map((b) => [b.pos, (b.owner === E.NPC ? 0.5 : b.on === false ? 0 : 1) * N.dirty(b) - (N.GREEN[b.type] || 0)]).filter((x) => x[1]);
  }
  function draw() {
    late = 0; if (!map || !map.getSource('lens')) return; const V = VIEWS[on]; if (!V || !world || (V.near && map.getZoom() < V.near)) { map.getSource('lens').setData(NONE); stamp = ''; changed(); return; }
    const B = map.getBounds(), z = Math.min(16.2, map.getZoom()), size = 46 * 360 / (512 * Math.pow(2, z)), c = map.getCenter(), lat = Math.max(-75, Math.min(75, c.lat)), ky = Math.cos(lat * Math.PI / 180), W = Math.min(size * 34, Math.max(B.getEast() - c.lng, c.lng - B.getWest())), H = Math.min(size * ky * 34, Math.max(B.getNorth() - c.lat, c.lat - B.getSouth()));
    // Raster an festen Stellen der Welt, damit beim Schieben nichts springt
    const step = Math.pow(2, Math.round(Math.log2(size) * 2) / 2), k0 = Math.cos(Math.round(lat / 4) * 4 * Math.PI / 180), dx = step * SQ, dy = step * 1.5 * k0, out = []; let lo = 9, hi = -9; gather();
    for (let j = Math.floor((c.lat - H) / dy); j <= (c.lat + H) / dy && out.length < 2600; j++) for (let i = Math.floor((c.lng - W) / dx); i <= (c.lng + W) / dx; i++) {
      const x = (i + (j & 1) / 2) * dx, y = j * dy; if (Math.abs(y) > 82) continue; const p = [((x + 540) % 360 + 360) % 360 - 180, y], s = E.siteInfo(p); if (!s.land) continue; const r = V.get(p, s); if (!r) continue; const ring = []; for (let k = 0; k <= 6; k++) { const a = k / 3 * Math.PI + Math.PI / 6; ring.push([+(x + Math.cos(a) * step * 0.955).toFixed(6), +(y + Math.sin(a) * step * 0.955 * k0).toFixed(6)]); }
      if (!r.c) { lo = Math.min(lo, r.v); hi = Math.max(hi, r.v); } out.push({ type: 'Feature', properties: { c: r.c, v: r.v, a: +Math.min(0.75, r.a).toFixed(3) }, geometry: { type: 'Polygon', coordinates: [ring] } });
    }
    // Unterschiede in der Nähe sichtbar machen: der Verlauf spannt sich über das, was man gerade sieht
    const span = on === 'luft' ? 1 : Math.max(0.3, hi - lo), from = on === 'luft' ? 0 : Math.min(lo, Math.max(0, 1 - span)); for (const f of out) if (!f.properties.c) f.properties.c = V.paint((f.properties.v - from) / span);
    map.getSource('lens').setData({ type: 'FeatureCollection', features: out }); changed();
  }
  const soon = (ms) => { if (on && !late) late = setTimeout(draw, ms === undefined ? 60 : ms); };
  function start(m, f) {
    map = m; changed = f; map.addSource('lens', { type: 'geojson', data: NONE }); map.addLayer({ id: 'lens', type: 'fill', source: 'lens', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': ['get', 'a'], 'fill-antialias': false } }, 'streets'); map.on('moveend', () => soon());
  }
  function set(k) { on = k === on ? '' : k; clearTimeout(late); late = 0; if (map) draw(); }
  function setWorld(w, id, list) { world = w; me = id; towns = new Map((list || []).map((t) => [t.k, t.g])); if (!on) return; const s = w.buildings.length + ':' + (w.rev || 0); if (s !== stamp) { stamp = s; soon(1500); } }
  /** Zeile unter der Karte: Verlauf oder Farben der Ansicht. */
  function key() { const V = VIEWS[on]; if (!V) return null; return { name: V.name, text: V.text, far: !!(V.near && map.getZoom() < V.near), scale: V.colors && { css: 'linear-gradient(90deg,' + V.colors.join() + ')', from: V.from, to: V.to }, keys: V.keys ? V.keys() : [] }; }
  return { VIEWS, start, set, setWorld, key, draw, get on() { return on; } };
})();
