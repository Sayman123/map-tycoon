/* Karte: echte Welt aus OpenStreetMap (über OpenFreeMap, kostenlos und ohne Schlüssel)
   plus die Firmen, Transporte und 3D-Modelle des Spiels. */
'use strict';
const GameMap = (() => {
  const E = Engine, FONT = ['Rubik,Arial,sans-serif'], TILES = 'https://tiles.openfreemap.org/planet';
  // Farben der Häuser: bewohnt, leer, Firma zu kaufen, unverkäuflich
  const KIND = { bewohnt: '#7cc784', leer: '#f6cf4a', gewerbe: '#5a9fe0', gesperrt: '#b6bcc2' };
  const NPC_COLOR = '#6d7f8a', empty = { type: 'FeatureCollection', features: [] };
  const fc = (features) => ({ type: 'FeatureCollection', features });
  let map, world = { buildings: [], players: [] }, colors = {}, ships = [], me = null, offset = 0, onPick = () => {}, tilesOk = true;

  // ---------- Hintergrundkarte ----------
  const LAND = ['#dfe8b9', '#d3e2ae', '#e8e6b6', '#cfe0bd', '#e3dcae'];
  function landData() {
    return fc(E.GEO.land.map((c, i) => ({ type: 'Feature', properties: { c: LAND[i * 7 % LAND.length] }, geometry: { type: 'MultiPolygon', coordinates: c } })));
  }
  function labelData() {
    const f = E.GEO.cities.map((c) => ({ type: 'Feature', properties: { n: c[0], p: c[3], z: c[3] > 5e6 ? 2.5 : c[3] > 1.5e6 ? 3.6 : c[3] > 5e5 ? 4.8 : c[3] > 1e5 ? 6 : 7.5 }, geometry: { type: 'Point', coordinates: [c[1], c[2]] } }));
    E.GEO.land.forEach((mp, i) => {
      let best = null, big = 0;
      for (const poly of mp) {
        const r = poly[0]; let a = 0, x = 0, y = 0;
        for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const q = r[j][0] * r[k][1] - r[k][0] * r[j][1]; a += q; x += (r[j][0] + r[k][0]) * q; y += (r[j][1] + r[k][1]) * q; }
        if (Math.abs(a) > big) { big = Math.abs(a); best = [x / (3 * a), y / (3 * a)]; }
      }
      if (big > 0.6) f.push({ type: 'Feature', properties: { n: E.GEO.countries[i][0], country: 1, p: big, z: big > 250 ? 1.2 : big > 60 ? 2.4 : 3.8 }, geometry: { type: 'Point', coordinates: best } });
    });
    return fc(f);
  }
  // Ab Zoom 14 in echter Breite (Meter), damit Autos und Gehwege genau auf die Straße passen
  const metres = (m, lat) => { const k = 78271.5 * Math.cos(lat * Math.PI / 180), at = (z) => (Array.isArray(m) ? ['*', m, 2 ** z / k] : m * 2 ** z / k); return [14, at(14), 22, at(22)]; };
  const wide = (extra) => ['+', extra, ['match', ['get', 'class'], ...Object.entries(Traffic.ROADS).flatMap(([c, r]) => [c, ['case', ['has', 'oneway'], r.one, r.w]]), 4]];
  const REAL = { walkway: [wide(Traffic.WALKWAY * 2), 0], street: [wide(0), 0.6], main: [wide(0), 1], primary: [wide(0), 1.4], motorway: [wide(0), 1.6], path: [2, 0.4], lane: [0.16, 0] };
  const lineWidth = (id, lat) => ['interpolate', ['exponential', 2], ['zoom'], ...(id === 'walkway' || id === 'lane' ? [] : [6, REAL[id][1] * 0.4, 11, REAL[id][1]]), ...metres(REAL[id][0], lat)];
  const road = (id, cls, color, w, minzoom) => ({ id, type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom, filter: ['all', ['in', ['get', 'class'], ['literal', cls]], ['!=', ['get', 'brunnel'], 'tunnel'], ['!', ['in', ['get', 'subclass'], ['literal', ['platform', 'corridor', 'cycleway']]]]], layout: { 'line-cap': id === 'lane' ? 'butt' : 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': lineWidth(id, 50) } });
  // Farben des Bodens je nach Jahreszeit: [normal, Herbst, Winter]
  const GROUND = { ground: ['#e6ebc6', '#e8dfb8', '#f2f5f6'], wood: ['#b5d294', '#dcb673', '#d5e2da'], grass: ['#d2e4a8', '#e0d79c', '#eef4f3'], park: ['#bcdb98', '#dbc684', '#e2ece6'], living: ['#ece7d6', '#ece3cd', '#f3f4f4'], work: ['#e6dcd6', '#e6dcd0', '#edeef0'] }; let yearKey = '0,0';
  function paintYear([snow, fall]) {
    const q = map.getZoom() < 8 ? [0, 0] : [snow, fall].map((v) => Math.round(v * 5) / 5), k = q.join(); if (k === yearKey) return; yearKey = k; const H = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    for (const id in GROUND) { const [a, b, c] = GROUND[id].map(H); map.setPaintProperty(id, id === 'ground' ? 'background-color' : 'fill-color', 'rgb(' + mix(mix(a, b, q[1]), c, q[0]).map(Math.round).join() + ')'); }
  }
  let lat0 = 50;
  function fitRoads() { const l = map.getCenter().lat; if (map.getZoom() < 12.5 || Math.abs(Math.cos(l * Math.PI / 180) / Math.cos(lat0 * Math.PI / 180) - 1) < 0.02) return; lat0 = l; for (const id in REAL) map.setPaintProperty(id, 'line-width', lineWidth(id, l)); }
  const near = (far, close) => ['interpolate', ['linear'], ['zoom'], 14.6, far, 16, close];
  function dashes() { const l = road('lane', ['minor', 'secondary', 'tertiary', 'primary', 'trunk'], '#ffffff', 0, 16.3); l.filter.push(['!', ['has', 'oneway']]); l.paint['line-dasharray'] = [16, 22]; return l; }
  const area = (id, layer, cls, color, minzoom) => ({ id, type: 'fill', source: 'osm', 'source-layer': layer, minzoom, filter: ['in', ['get', 'class'], ['literal', cls]], paint: { 'fill-color': color } });

  function style() {
    return {
      version: 8, projection: { type: 'globe' },
      sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 5, 0.6, 8, 0] },
      light: { anchor: 'viewport', color: '#fff7e6', intensity: 0.35, position: [1.3, 200, 35] },
      sources: {
        land: { type: 'geojson', data: landData(), attribution: 'Natural Earth' },
        labels: { type: 'geojson', data: labelData() },
        osm: { type: 'vector', url: TILES, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Daten von <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
        firms: { type: 'geojson', data: empty }, models: { type: 'geojson', data: empty }, ghost: { type: 'geojson', data: empty },
        kinds: { type: 'geojson', data: empty, maxzoom: 14, tolerance: 0, buffer: 8 }, shops: { type: 'geojson', data: empty },
        depots: { type: 'geojson', data: empty }, range: { type: 'geojson', data: empty }, routes: { type: 'geojson', data: empty }, ships: { type: 'geojson', data: empty }, lanes: { type: 'geojson', data: empty }, fleet: { type: 'geojson', data: empty },
      },
      layers: [
        { id: 'sea', type: 'background', maxzoom: 6, paint: { 'background-color': '#4fabcb' } },
        { id: 'ground', type: 'background', minzoom: 6, paint: { 'background-color': '#e6ebc6' } },
        { id: 'land', type: 'fill', source: 'land', maxzoom: 6, paint: { 'fill-color': ['get', 'c'] } },
        area('wood', 'landcover', ['wood'], '#b5d294', 6), area('grass', 'landcover', ['grass', 'farmland'], '#d2e4a8', 7), area('ice', 'landcover', ['ice'], '#f4fafc', 6), area('sand', 'landcover', ['sand'], '#f3e3a9', 6),
        area('living', 'landuse', ['residential', 'suburb', 'neighbourhood'], '#ece7d6', 8), area('work', 'landuse', ['commercial', 'retail', 'industrial'], '#e6dcd6', 9),
        { id: 'park', type: 'fill', source: 'osm', 'source-layer': 'park', minzoom: 10, paint: { 'fill-color': '#bcdb98', 'fill-opacity': 0.6 } },
        { id: 'river', type: 'line', source: 'osm', 'source-layer': 'waterway', minzoom: 7, paint: { 'line-color': '#4fabcb', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 7, 0.6, 18, 10] } },
        { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', minzoom: 6, paint: { 'fill-color': '#4fabcb' } },
        road('path', ['path', 'track'], '#ddd6bb', 0.7, 14), road('walkway', ['minor', 'secondary', 'tertiary', 'primary'], '#f3efe4', 0, 14.6), road('street', ['minor', 'service'], near('#ffffff', '#c3c8cc'), 2, 12), road('main', ['secondary', 'tertiary'], near('#ffffff', '#b9bfc4'), 3.4, 9), road('primary', ['primary', 'trunk'], near('#ffe08a', '#b3babf'), 4.2, 7), road('motorway', ['motorway'], near('#f7ab4f', '#a9b1b7'), 5, 6), dashes(),
        { id: 'rail', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 11, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#8b98a0', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
        { id: 'borders', type: 'line', source: 'land', maxzoom: 6, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 1.6] } },
        { id: 'borders2', type: 'line', source: 'osm', 'source-layer': 'boundary', minzoom: 6, filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': '#8b6f8f', 'line-width': 1.6 } },
        { id: 'streets', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 15, layout: { 'symbol-placement': 'line', 'symbol-spacing': 480, 'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']], 'text-font': FONT, 'text-size': 12 }, paint: { 'text-color': '#52697a', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } },
        { id: 'houses', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 13.5, filter: ['!', ['has', 'hide_3d']], paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#fbf6ea', 40, '#efe3d0', 150, '#cfdbe4'], 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 1 } },
        { id: 'kinds', type: 'fill-extrusion', source: 'kinds', minzoom: 14.3, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-opacity': 1 } },
        { id: 'ghost', type: 'fill-extrusion', source: 'ghost', paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-opacity': 0.75 } },
        { id: 'models', type: 'fill-extrusion', source: 'models', minzoom: 13, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'] } },
        { id: 'range', type: 'line', source: 'range', paint: { 'line-color': '#d93a26', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } },
        { id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 4, 18, 6], 'line-dasharray': [0.6, 1.8], 'line-opacity': 0.9 } },
        { id: 'countryNames', type: 'symbol', source: 'labels', maxzoom: 6, filter: ['all', ['has', 'country'], ['>=', ['zoom'], ['get', 'z']]], layout: { 'text-field': ['get', 'n'], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 6, 19], 'symbol-sort-key': ['-', 0, ['get', 'p']], 'text-max-width': 7 }, paint: { 'text-color': '#4b6535', 'text-halo-color': 'rgba(255,255,255,.75)', 'text-halo-width': 1.4 } },
        { id: 'cityNames', type: 'symbol', source: 'labels', maxzoom: 13, filter: ['all', ['!', ['has', 'country']], ['>=', ['zoom'], ['get', 'z']]], layout: { 'text-field': ['get', 'n'], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 7, ['case', ['>', ['get', 'p'], 1e6], 17, 13], 12, ['case', ['>', ['get', 'p'], 1e6], 23, 17]], 'symbol-sort-key': ['-', 0, ['get', 'p']] }, paint: { 'text-color': '#12324a', 'text-halo-color': 'rgba(255,255,255,.9)', 'text-halo-width': 1.6 } },
        { id: 'places', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 10, maxzoom: 15.5, filter: ['in', ['get', 'class'], ['literal', ['village', 'suburb', 'quarter', 'neighbourhood', 'hamlet']]], layout: { 'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name:latin'], ['get', 'name']], 'text-font': FONT, 'text-size': 13, 'text-max-width': 8 }, paint: { 'text-color': '#52697a', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } },
        { id: 'shops', type: 'symbol', source: 'shops', minzoom: 15.8, layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-size': ['interpolate', ['linear'], ['zoom'], 15.8, 0.5, 18, 0.72], 'icon-offset': ['interpolate', ['linear'], ['zoom'], 16, ['literal', [0, -14]], 18, ['literal', [0, -70]], 20, ['literal', [0, -220]]], 'text-field': ['step', ['zoom'], '', 17.2, ['get', 'n']], 'text-font': FONT, 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.2], 'text-optional': true, 'text-max-width': 9 }, paint: { 'text-color': '#1d4f86', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
        { id: 'firms', type: 'symbol', source: 'firms', layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 1, ['get', 's0'], 7, ['get', 's1'], 15, 1, 18, 0.75], 'icon-offset': ['interpolate', ['linear'], ['zoom'], 15, ['literal', [0, 0]], 17, ['literal', [0, -34]], 19, ['literal', [0, -130]], 20, ['literal', [0, -215]]], 'symbol-sort-key': ['get', 'k'], 'text-field': ['step', ['zoom'], '', 11, ['get', 'n']], 'text-font': FONT, 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 0.2], 'text-optional': true, 'text-max-width': 9 }, paint: { 'text-color': '#12324a', 'text-halo-color': '#fff', 'text-halo-width': 2 } },
        { id: 'depots', type: 'symbol', source: 'depots', minzoom: 12.5, layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 12.5, 0.45, 16, 0.8], 'icon-offset': ['interpolate', ['linear'], ['zoom'], 15, ['literal', [0, 0]], 17, ['literal', [0, -40]], 19, ['literal', [0, -150]]], 'text-field': ['step', ['zoom'], '', 14.5, ['get', 'n']], 'text-font': FONT, 'text-size': 12.5, 'text-anchor': 'top', 'text-offset': [0, 0.2], 'text-optional': true }, paint: { 'text-color': '#12324a', 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
        { id: 'lanes', type: 'line', source: 'lanes', maxzoom: 14, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.4, 8, 3], 'line-dasharray': [0.5, 2.4], 'line-opacity': 0.75 } },
        { id: 'fleet', type: 'symbol', source: 'fleet', maxzoom: 14.6, layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotate': ['get', 'r'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-size': ['interpolate', ['linear'], ['zoom'], 1, ['*', 0.75, ['get', 's']], 5, ['get', 's'], 12, ['*', 1.5, ['get', 's']]] } },
        { id: 'ships', type: 'symbol', source: 'ships', layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-size': ['get', 's'] } },
      ],
    };
  }

  // ---------- Symbole ----------
  /** Kennung: art|symbol|farbe  (pin = Firma, sale = zu verkaufen, dot = Fahrzeug) */
  function drawIcon(id) {
    const [kind, icon, color] = id.split('|'), S = 2, w = kind === 'dot' ? 26 : 42, h = kind === 'dot' ? 26 : 50;
    if (map.hasImage(id)) return;
    if (kind === 'schiff' || kind === 'flugzeug') { const v = document.createElement('canvas'); v.width = v.height = 88; const g = v.getContext('2d', { willReadFrequently: true }); Fleet.icon(kind, color, g, 88); map.addImage(id, g.getImageData(0, 0, 88, 88), { pixelRatio: S }); return; }
    const cv = document.createElement('canvas'); cv.width = w * S; cv.height = h * S;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.scale(S, S);
    const sale = kind === 'sale', fg = sale ? color : '#fff';
    c.fillStyle = sale ? '#fff' : color; c.strokeStyle = sale ? color : '#fff'; c.lineWidth = 2.5;
    c.beginPath();
    if (kind === 'dot') c.arc(13, 13, 11, 0, 7); else { c.roundRect(3, 3, 36, 36, 11); c.fill(); c.stroke(); c.beginPath(); c.moveTo(14, 39); c.lineTo(21, 48); c.lineTo(28, 39); }
    c.fill(); c.stroke();
    if (kind !== 'dot') { c.fillStyle = sale ? '#fff' : color; c.fillRect(12, 35, 18, 5); }
    const img = new Image(), n = kind === 'dot' ? 14 : 23, o = kind === 'dot' ? 6 : 9.5;
    const pixels = () => c.getImageData(0, 0, cv.width, cv.height);
    map.addImage(id, pixels(), { pixelRatio: S });            // sofort der leere Pin, das Symbol folgt
    img.onload = () => { c.drawImage(img, o, o, n, n); map.updateImage(id, pixels()); };
    img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="' + fg + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[icon] + '</svg>');
  }

  function house(h, color) {
    const n = h.ring.length, cx = h.ring.reduce((s, p) => s + p[0], 0) / n, cy = h.ring.reduce((s, p) => s + p[1], 0) / n, g = h.ring.map((p) => [cx + (p[0] - cx) * 1.03, cy + (p[1] - cy) * 1.03]);
    return { type: 'Feature', properties: { b: 0, h: h.height + 0.8, c: color }, geometry: { type: 'Polygon', coordinates: [g] } };
  }

  // ---------- Spielobjekte ----------
  function setWorld(w, myId) {
    world = w; me = myId; colors = {}; w.players.forEach((p) => { colors[p.id] = p.color; });
    feed('firms', fc(w.buildings.map((b) => {
      const own = b.owner === me, npc = b.owner === E.NPC, foe = E.RIVALS[b.owner], c = npc ? KIND.gewerbe : colors[b.owner];
      return { type: 'Feature', properties: { id: b.id, n: b.name, k: own ? 3 : npc ? 1 : 2, s0: own ? 0.75 : npc || foe ? 0.32 : 0.5, s1: own ? 0.95 : npc ? 0.6 : 0.8, icon: (b.sale && !own ? 'sale|' : 'pin|') + (foe ? foe.logo : E.TYPES[b.type].icon) + '|' + c }, geometry: { type: 'Point', coordinates: b.pos } };
    })));
    feed('models', fc(w.buildings.flatMap((b) => { const c = b.owner === E.NPC ? KIND.gewerbe : colors[b.owner]; return b.house ? [house(b.house, c)] : []; })));
    feed('depots', fc((w.depots || []).filter((d) => d.set).map((d) => ({ type: 'Feature', properties: { id: d.id, n: E.DEPOTS[d.n].name, icon: 'pin|warehouse|' + E.DEPOTS[d.n].color }, geometry: { type: 'Point', coordinates: d.pos } })).concat((w.clients || []).map((c) => ({ type: 'Feature', properties: { id: 'kunde:' + c.id, n: c.name, icon: 'pin|' + E.clients.KINDS[c.k].icon + '|' + E.clients.KINDS[c.k].color }, geometry: { type: 'Point', coordinates: c.pos } })))));
    lanes(); Cargo.setWorld(w, myId); Life.setWorld(w, myId); if (kindsOn) paintKinds();
  }
  /** Gibt Daten nur weiter, wenn sich etwas geändert hat. Jede Weitergabe kostet spürbar Rechenzeit. */
  const fed = {}; function feed(id, data) { const k = JSON.stringify(data); if (fed[id] === k) return false; fed[id] = k; map.getSource(id).setData(data); return true; }
  const R = Math.PI / 180;
  function arc(a, b, t) {
    const v = (p) => [Math.cos(p[1] * R) * Math.cos(p[0] * R), Math.cos(p[1] * R) * Math.sin(p[0] * R), Math.sin(p[1] * R)], A = v(a), B = v(b);
    const o = Math.acos(Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
    if (o < 1e-6) return b;
    const p = Math.sin((1 - t) * o) / Math.sin(o), q = Math.sin(t * o) / Math.sin(o), x = p * A[0] + q * B[0], y = p * A[1] + q * B[1], z = p * A[2] + q * B[2];
    return [Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R];
  }
  function setShips(list, now) {
    offset = now - Date.now(); Cargo.setShips(list, now);
    ships = list; if (!list.length) routes(true);
  }
  /** Zeigt nur den Weg, der noch vor der Ware liegt. Die Linie beginnt am Ziel, damit die Striche ruhig liegen. */
  function routes(force) {
    const own = ships.filter((s) => s.owner === me), T = performance.now(); if (!force && ((!own.length && !routes.any) || T - (routes.at || 0) < (own.some((s) => s.road) && map.getZoom() > 13 ? 220 : 1000))) return; routes.at = T; routes.any = own.length > 0; const now = Date.now() + offset;
    {
      map.getSource('routes').setData(fc(own.map((s) => {
        const road = s.road && Cargo.trail(s.id); if (road) return road.length > 1 && { type: 'Feature', properties: { c: colors[me] || '#d93a26' }, geometry: { type: 'LineString', coordinates: road } };
        const n = Math.max(2, Math.min(48, Math.ceil(E.distKm(s.from, s.to) / 150))), line = [], k = Math.min(0.999, Math.max(0, (now - s.t0) / (s.t1 - s.t0)));
        for (let i = 0; i <= n; i++) { const p = arc(s.to, s.from, i / n * (1 - k)), l = line[i - 1]; if (l) { while (p[0] - l[0] > 180) p[0] -= 360; while (p[0] - l[0] < -180) p[0] += 360; } line.push(p); }
        return { type: 'Feature', properties: { c: colors[me] || '#d93a26' }, geometry: { type: 'LineString', coordinates: line } };
      }).filter(Boolean)));
    }
  }
  /** Kleiner Text, der über einem Ort aufsteigt, zum Beispiel wenn Ware ankommt. */
  function pop(pos, text) { const el = document.createElement('div'), b = document.createElement('b'); el.className = 'pop'; b.textContent = text; el.append(b); const m = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(pos).addTo(map); setTimeout(() => m.remove(), 1800); }
  const reroute = () => { routes.at = 0; };
  let hadShips = false, sailed = 0;
  /** Schiffe und Flugzeuge auf der Weltkarte: eigene Routen als Linie, alle Fahrzeuge mit der Spitze in Fahrtrichtung. */
  function lanes() {
    const f = []; for (const b of world.buildings) if (b.owner === me && b.route) f.push({ type: 'Feature', properties: { c: colors[me] || '#d93a26' }, geometry: { type: 'LineString', coordinates: Fleet.way(b).pts } }); feed('lanes', fc(f));
  }
  function sail() {
    const T = performance.now(), z = map.getZoom(); if (!world || z > 14.6 || T - sailed < (z > 9 ? 1000 : 110)) return; sailed = T; const now = Date.now() + offset, k = 2 ** z * 3, f = [];
    const add = (kind, owner, pos, r) => f.push({ type: 'Feature', properties: { icon: kind + '||' + (colors[owner] || NPC_COLOR), r: Math.round(r), s: owner === me ? 0.95 : 0.6 }, geometry: { type: 'Point', coordinates: pos.map((v) => Math.round(v * k) / k) } });
    for (const b of world.buildings) if (b.fleet && b.route) for (const t0 of b.fleet) { const w = Fleet.where(b, t0, now); if (w.k !== 'laden') add(E.TYPES[b.type].line === 'see' ? 'schiff' : 'flugzeug', b.owner, w.pos, w.turn); }
    for (const s of ships) if (s.t1 > now && flies(s)) { const t = Math.min(0.999, Math.max(0, (now - s.t0) / (s.t1 - s.t0))), a = arc(s.from, s.to, t), c = arc(s.from, s.to, Math.min(1, t + 0.01)), dx = ((c[0] - a[0] + 540) % 360) - 180; add('flugzeug', s.owner, a, Math.atan2(dx * Math.cos(a[1] * R), c[1] - a[1]) / R); }
    feed('fleet', fc(f));
  }
  const flies = (s) => !s.road && (s.air || E.distKm(s.from, s.to) > 1200);
  function moveShips() {
    routes(); sail();
    if (!ships.length && !hadShips) return;
    const now = Date.now() + offset, z = map.getZoom(); if (hadShips && z > 9 && now - moveShips.at < 1500) return; moveShips.at = now;   // nah dran sieht man sie kaum, kosten aber viel
    hadShips = ships.length > 0;
    feed('ships', fc(ships.filter((s) => s.t1 > now && !flies(s) && !(s.road && z > 16 && Life.on)).map((s) => ({ type: 'Feature', properties: { s: s.owner === me ? 1 : 0.7, icon: 'dot|truck|' + (colors[s.owner] || NPC_COLOR) }, geometry: { type: 'Point', coordinates: ((s.road && Cargo.where(s.id)) || arc(s.from, s.to, Math.min(1, Math.max(0, (now - s.t0) / (s.t1 - s.t0))))).map((v) => Math.round(v * 2 ** z * 3) / (2 ** z * 3)) } }))));
  }

  // ---------- Wohnhäuser, Firmen und öffentliche Gebäude ----------
  const parts = new Map(); let kindsOn = true, shown = [];
  /** Umriss leicht nach außen, damit Dach und Dachkante farbig über dem Haus liegen. */
  function grow(ring, d) {
    const n = ring.length - 1, ky = 110540, kx = 111320 * Math.cos(ring[0][1] * Math.PI / 180), p = ring.slice(0, n).map((q) => [(q[0] - ring[0][0]) * kx, (q[1] - ring[0][1]) * ky]), out = []; if (n < 3) return ring;
    const nor = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
    for (let i = 0; i < n; i++) { const u = nor(p[(i + n - 1) % n], p[i]), v = nor(p[i], p[(i + 1) % n]); let x = u[0] + v[0], y = u[1] + v[1]; const l = Math.hypot(x, y) || 1, k = d / Math.max(0.4, l / 2); x = x / l * k; y = y / l * k; out.push([ring[0][0] + (p[i][0] + x) / kx, ring[0][1] + (p[i][1] + y) / ky]); }
    out.push(out[0]); return out;
  }
  const turned = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a; };
  /** Liest neue Kartenteile ein und bestimmt für jedes Haus die Art. */
  function readKinds() {
    if (!kindsOn || map.getZoom() < 14.3 || map.isMoving() || !map.isSourceLoaded('osm')) return;
    const fresh = new Map(), get = (layer, f) => { for (const x of map.querySourceFeatures('osm', { sourceLayer: layer })) { if (x._z !== 14) continue; const k = x._x + '/' + x._y; if (parts.has(k)) continue; if (!fresh.has(k)) fresh.set(k, { houses: [], spots: [], areas: [] }); f(x, fresh.get(k)); } };
    const polys = (g) => (g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []), seen = new Set(map.querySourceFeatures('osm', { sourceLayer: 'building' }).map((x) => x._x + '/' + x._y));
    if ([...seen].some((k) => !parts.has(k))) {
      get('building', (x, t) => { if (x.properties.hide_3d) return; const h = Number(x.properties.render_height) || 6, b = Number(x.properties.render_min_height) || 0; for (const p of polys(x.geometry)) t.houses.push({ ring: p[0], holes: p.slice(1), height: h, base: b }); });
      get('landuse', (x, t) => { for (const poly of polys(x.geometry)) t.areas.push({ c: x.properties.class, poly }); });
      get('poi', (x, t) => { if (Kinds.wanted(x.properties)) t.spots.push({ p: x.properties, at: x.geometry.coordinates }); });
      for (const [k, t] of fresh) if (seen.has(k)) { Kinds.classify(t.houses, t.spots, t.areas); t.houses.forEach((h, i) => { h.id = k + '/' + i; const out = Math.sign(turned(h.ring)) || 1; h.hull = [grow(h.ring, 0.25 * out), ...h.holes.map((r) => grow(r, 0.25 * out))]; delete h.holes; }); parts.set(k, t.houses); }
      while (parts.size > 24) parts.delete(parts.keys().next().value);
    }
    const now = [...seen].filter((k) => parts.has(k)); if (now.join() !== shown.join()) { shown = now; twins(); paintKinds(true); }
  }
  /** Häuser auf der Grenze zweier Kartenteile kommen doppelt. Beide Hälften gelten als ein Haus. */
  function twins() {
    const edge = [], n = 2 ** 14; for (const k of shown) { const [x, y] = k.split('/').map(Number), a = x / n * 360 - 180, b = (x + 1) / n * 360 - 180, lat = (v) => Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) * 180 / Math.PI, t = lat(y), u = lat(y + 1), dx = (b - a) * 0.025, dy = (t - u) * 0.025;   // jeder Kartenteil ragt etwas in den nächsten hinein
      for (const h of parts.get(k)) { h.twin = null; if (h.pos && h.ring.some((p) => p[0] <= a + dx || p[0] >= b - dx || p[1] >= t - dy || p[1] <= u + dy)) edge.push([h, k]); } }
    const mine = new Set((world.houses || []).map((h) => Math.round(h.pos[0] * 2e4) + ',' + Math.round(h.pos[1] * 2e4))), own = ([h]) => +mine.has(Math.round(h.pos[0] * 2e4) + ',' + Math.round(h.pos[1] * 2e4)), dots = (r) => r.concat(r.slice(1).map((p, i) => [(p[0] + r[i][0]) / 2, (p[1] + r[i][1]) / 2]));   // auch Kantenmitten: Ecken liegen oft genau auf der Wand der anderen Hälfte
    edge.sort((p, q) => own(q) - own(p) || q[0].area - p[0].area); edge.forEach(([h, k], i) => { for (let j = 0; j < i; j++) { const [o, l] = edge[j]; if (l === k || o.twin || o.height !== h.height || Math.abs(o.pos[0] - h.pos[0]) > 0.004 || Math.abs(o.pos[1] - h.pos[1]) > 0.003) continue; if (dots(h.ring).some((p) => Kinds.inside(p, o.ring)) || dots(o.ring).some((p) => Kinds.inside(p, h.ring))) { h.twin = o; break; } } });
  }
  const tint = (c, k) => '#' + [1, 3, 5].map((i) => Math.round(Math.min(255, Math.max(0, parseInt(c.slice(i, i + 2), 16) + k))).toString(16).padStart(2, '0')).join('');
  const kindOf = (h, saved) => { const w = saved.get(Math.round(h.pos[0] * 2e4) + ',' + Math.round(h.pos[1] * 2e4)); return w ? (w.used ? 'mine' : w.buyer ? 'leer' : w.kind) : E.describeHouse(h, h.pos, Date.now() + offset, h.art).kind; };
  function paintKinds(force) {
    if (!kindsOn) return; const saved = new Map((world.houses || []).map((h) => [Math.round(h.pos[0] * 2e4) + ',' + Math.round(h.pos[1] * 2e4), h])), f = [], s = []; let sig = '';
    for (const k of shown) for (const h of parts.get(k) || []) {
      if (h.art === 'klein' || h.art === 'teil') continue; const one = h.twin || h, kind = kindOf(one, saved); sig += kind[2]; if (kind === 'mine') continue;
      f.push({ type: 'Feature', properties: { id: h.id, c: tint(KIND[kind], (Math.abs(one.pos[0] * 1e6 | 0) % 5 - 2) * 5), h: h.height + 0.45, b: Math.max(h.base, h.height - Math.min(2.2, h.height * 0.3)) }, geometry: { type: 'Polygon', coordinates: h.hull } });
      if (h.firma && !h.twin && kind === 'gewerbe') s.push({ type: 'Feature', properties: { id: h.id, n: h.label, icon: 'sale|' + E.TYPES[h.firma].icon + '|#2f75b8' }, geometry: { type: 'Point', coordinates: h.pos } });
    }
    if (!force && sig === paintKinds.sig) return; paintKinds.sig = sig; houseRev++; map.getSource('kinds').setData(fc(f)); map.getSource('shops').setData(fc(s));
  }
  /** Häuser im Umkreis (km) für die Fenster: Umriss, Höhe und wie viele Fenster nachts leuchten. */
  const LIT = { bewohnt: 0.52, leer: 0, gewerbe: 0.3, gesperrt: 0.16, mine: 0.6 };
  function housesNear(mid, km) {
    const saved = new Map((world.houses || []).map((h) => [Math.round(h.pos[0] * 2e4) + ',' + Math.round(h.pos[1] * 2e4), h])), out = [], n = 2 ** 14, lat = (v) => Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) * 180 / Math.PI;
    for (const k of shown) {
      const [x, y] = k.split('/').map(Number), a = x / n * 360 - 180 + 1e-7, b = (x + 1) / n * 360 - 180 - 1e-7, t = lat(y) - 1e-7, u = lat(y + 1) + 1e-7;
      for (const h of parts.get(k) || []) {
        if (h.art === 'klein' || !h.pos || E.distKm(h.pos, mid) > km) continue; const one = h.twin || h, kind = h.art === 'teil' ? 'gesperrt' : kindOf(one, saved); let ring = h.ring;
        if (kind === 'mine') { const m = ring.length - 1, cx = ring.slice(1).reduce((s, p) => s + p[0], 0) / m, cy = ring.slice(1).reduce((s, p) => s + p[1], 0) / m; ring = ring.map((p) => [cx + (p[0] - cx) * 1.032, cy + (p[1] - cy) * 1.032]); }
        const r = h.ring; out.push({ ring, pos: h.pos, base: h.base, height: h.height, seed: Math.abs(one.pos[0] * 7919 + one.pos[1] * 104729) % 1, lit: LIT[kind] === undefined ? 0.2 : LIT[kind], shop: kind === 'gewerbe' || !!h.firma, skip: (i) => { const p = r[i], q = r[i + 1]; return (p[0] <= a && q[0] <= a) || (p[0] >= b && q[0] >= b) || (p[1] >= t && q[1] >= t) || (p[1] <= u && q[1] <= u); } });
      }
    }
    return out;
  }
  let houseRev = 0;
  function kinds(on) { kindsOn = on; if (on) { shown = []; readKinds(); } else for (const k of ['kinds', 'shops']) map.getSource(k).setData(empty); }
  /** Haus unter dem Mauszeiger, samt Art, für die Spielregeln verpackt. */
  function knownHouse(point) {
    if (!kindsOn) return null; const f = map.queryRenderedFeatures(point, { layers: ['shops', 'kinds'] })[0]; if (!f) return null; const [x, y, i] = f.properties.id.split('/'); let h = (parts.get(x + '/' + y) || [])[i]; if (!h) return null; h = h.twin || h;
    return wrap(h);
  }
  function wrap(h) {
    let ring = h.ring; if (ring.length > 80) { const k = Math.ceil(ring.length / 78); ring = ring.filter((_, n) => n % k === 0); ring.push(ring[0]); }
    const raw = { ring, height: h.height, art: h.art, firma: h.firma, label: h.label };
    try { const fp = E.footprint(raw, h.pos); return fp && { pos: h.pos, house: raw, size: fp.size, area: fp.area, height: fp.height, ring: fp.ring, art: h.art, firma: h.firma, label: h.label, hulls: h.hull && [h.hull, ...shown.flatMap((k) => (parts.get(k) || []).filter((o) => o.twin === h && o.hull).map((o) => o.hull))] }; } catch (e) { return null; }
  }

  /** Freie Geschäftshäuser im Umkreis (km), das nächste zuerst, mit etwas Abstand. null, solange die Karte dort noch nicht gelesen ist. */
  function freeShops(pos, km) {
    if (!shown.length) return null; const saved = new Map((world.houses || []).map((h) => [Math.round(h.pos[0] * 2e4) + ',' + Math.round(h.pos[1] * 2e4), h]));
    return shown.flatMap((k) => parts.get(k) || []).filter((h) => h.pos && !h.twin && h.art === 'gewerbe' && h.area > 90 && h.area < 2500 && h.height < 40).map((h) => [E.distKm(h.pos, pos), h]).filter(([d, h]) => d > 0.07 && d < km && kindOf(h, saved) === 'gewerbe').sort((a, b) => a[0] - b[0]).slice(0, 12).map(([, h]) => wrap(h)).filter(Boolean);
  }

  /** Grundriss des angeklickten echten Gebäudes, vereinfacht auf höchstens 80 Punkte. */
  function houseAt(point, pos) {
    const f = map.queryRenderedFeatures(point, { layers: ['houses'] })[0];
    if (!f) return null;
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
    const mid = (r) => [(Math.min(...r.map((p) => p[0])) + Math.max(...r.map((p) => p[0]))) / 2, (Math.min(...r.map((p) => p[1])) + Math.max(...r.map((p) => p[1]))) / 2];
    let ring = polys.map((p) => p[0]).sort((a, b) => E.distKm(mid(a), pos) - E.distKm(mid(b), pos))[0];
    if (ring.length > 80) { const k = Math.ceil(ring.length / 78); ring = ring.filter((_, i) => i % k === 0); ring.push(ring[0]); }
    const raw = { ring, height: Number(f.properties.render_height) || 6 }, at = mid(ring);
    try { const fp = E.footprint(raw, at); return fp && { pos: at, house: raw, size: fp.size, area: fp.area, height: fp.height, ring: fp.ring }; } catch (e) { return null; }
  }
  /** Hebt ein echtes Haus farbig hervor. o = { house: { ring, height }, color } oder null. */
  function ghost(o) { feed('ghost', o ? fc([house(o.house, o.color)]) : empty); }

  /** Ein Tipp auf das Gebäude selbst zählt wie ein Tipp auf seinen Pin. */
  function touched(pos) {
    if (!world || map.getZoom() < 15) return null; const kx = 111320 * Math.cos(pos[1] * Math.PI / 180), on = (p, w, d) => Math.abs(pos[0] - p[0]) * kx < w && Math.abs(pos[1] - p[1]) * 110540 < d;
    const b = world.buildings.find((x) => (!x.house && on(x.pos, ...Buildings.half(x.type))) || (x.units || []).some((u) => on([u[1], u[2]], 4, 4))); if (b) return { layer: { id: 'firms' }, properties: { id: b.id } };
    const d = (world.depots || []).find((x) => x.set && on(x.pos, 22 * x.k, 22 * x.k)); return d ? { layer: { id: 'depots' }, properties: { id: d.id } } : null;
  }
  /** Reichweite eines Speichers und seiner Masten: nur der äußere Rand, damit es eine Fläche ergibt. */
  function reach(b) {
    const C = [[b.pos, E.HUB_KM], ...(b.poles || []).map((p) => [p, E.MAST.km])], ky = 1 / 110.54, kx = 1 / (111.32 * Math.cos(b.pos[1] * Math.PI / 180)), out = [];
    C.forEach(([c, r], i) => { let cur = null; for (let k = 0; k <= 72; k++) { const a = k / 36 * Math.PI, p = [c[0] + Math.cos(a) * r * kx, c[1] + Math.sin(a) * r * ky]; if (C.some(([q, s], j) => j !== i && Math.hypot((p[0] - q[0]) / kx, (p[1] - q[1]) / ky) < s - 0.001)) { cur = null; continue; } if (!cur) out.push(cur = []); cur.push(p); } });
    map.getSource('range').setData({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: out.filter((l) => l.length > 1) } });
  }
  /** Was liegt unter diesem Bildpunkt? Pins zuerst, dann das vorderste Gebäude: { firm, depot, house } und seine Form. */
  function seek(point, pos) {
    const near = map.getZoom() >= 13.5, pin = map.queryRenderedFeatures([[point.x - 6, point.y - 6], [point.x + 6, point.y + 6]], { layers: ['firms', 'depots'] }).sort((a, b) => (b.properties.k || 0) - (a.properties.k || 0))[0];
    if (pin) return { [pin.layer.id === 'firms' ? 'firm' : 'depot']: pin.properties.id, house: near ? under(point, pos) : null, pin: true };
    const house = near ? under(point, pos) : null, t = Life.pick(point, house); if (t) return { firm: t.firm, depot: t.depot, house: t.house || house, shape: t };
    const hit = !house && touched(pos); return hit ? { [hit.layer.id === 'firms' ? 'firm' : 'depot']: hit.properties.id, house } : { house };
  }
  /** Haus unter dem Bildpunkt. Ein Anbau zählt zum großen Haus, Garagen und Schuppen zählen nicht. */
  function under(point, pos) {
    if (map.getZoom() < 13.5) return null; if (!kindsOn || !shown.length || map.getZoom() < 14.4) return knownHouse(point) || houseAt(point, pos);
    const all = shown.flatMap((k) => parts.get(k) || []); let h = Life.house(point, all); if (h && h.art === 'teil') { const at = h.ring[0]; h = all.find((o) => o.art !== 'teil' && o.art !== 'klein' && Kinds.inside(at, o.ring)); }
    return h && h.art !== 'klein' ? wrap(h.twin || h) : null;
  }
  function range(pos, km) {
    const kx = km / (111.32 * Math.cos((pos ? pos[1] : 0) * Math.PI / 180)), ky = km / 110.54;
    map.getSource('range').setData(pos ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: Array.from({ length: 65 }, (_, i) => [pos[0] + Math.cos(i / 32 * Math.PI) * kx, pos[1] + Math.sin(i / 32 * Math.PI) * ky]) } } : empty);
  }

  async function init(opts) {
    onPick = opts.onPick;
    await Promise.all(['500', '700'].map((w) => document.fonts.load(w + ' 16px Rubik').catch(() => {})));
    map = new maplibregl.Map({ container: 'map', style: style(), center: [12, 30], zoom: innerWidth < 720 ? 1.1 : 2.1, minZoom: 0.8, maxZoom: 20, maxPitch: 75, attributionControl: { compact: true }, canvasContextAttributes: { antialias: devicePixelRatio < 1.75 && Life.level > 0, powerPreference: 'high-performance' }, fadeDuration: 150 });
    map.on('styleimagemissing', (e) => { if (e.id.includes('|')) drawIcon(e.id); });
    map.on('error', (e) => { if (e.sourceId === 'osm' || /openfreemap/.test(String(e.error && (e.error.url || e.error.message)))) { if (tilesOk) { tilesOk = false; opts.onTilesFail(); } } else console.warn('Karte:', e.error && e.error.message); });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('click', (e) => {
      const l = e.lngLat.wrap(), pos = [l.lng, l.lat]; onPick(Object.assign({ pos }, seek(e.point, pos)));
    });
    map.on('mousemove', (e) => { if (opts.onHover) opts.onHover(e.point, e.lngLat.wrap()); }); map.on('mouseout', () => { if (opts.onHover) opts.onHover(null); });
    map.on('movestart', () => { if (opts.onHover) opts.onHover(null, null, true); });
    await new Promise((r) => (map.isStyleLoaded() ? r() : map.once('style.load', r)));
    moveShips.at = 0; Life.start(map); setInterval(moveShips, 100); map.on('moveend', fitRoads); let news = true; map.on('data', (e) => { if (e.sourceId === 'osm' && e.tile) news = true; }); map.on('moveend', () => { news = true; }); setInterval(() => { if (news && !map.isMoving() && map.isSourceLoaded('osm')) { news = false; readKinds(); } }, 400); setInterval(() => { if (map.getZoom() > 14.3) paintKinds(); }, 20000);
    return map;
  }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fly(pos, zoom, pitch, bearing) { map.flyTo({ center: pos, zoom, bearing: bearing === undefined ? map.getBearing() : bearing, pitch: pitch === undefined ? (zoom > 12 ? 55 : 0) : pitch, duration: calm() ? 0 : 2600, essential: true }); }
  let spin = false;
  function idle(on) {
    spin = on;
    if (on && !calm()) (function turn() { if (!spin) return; const c = map.getCenter(); c.lng += 0.04; map.jumpTo({ center: c }); requestAnimationFrame(turn); })();
  }
  function terrain(on) {
    if (on && !map.getSource('dem')) map.addSource('dem', { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>' });
    map.setTerrain(on ? { source: 'dem', exaggeration: 1.2 } : null);
  }
  return { paintYear, housesNear, freeShops, get houseRev() { return houseRev; }, KIND, kinds, under, seek, reach, get kindsOn() { return kindsOn; }, init, range, setWorld, setShips, reroute, pop, ghost, fly, idle, terrain, get map() { return map; } };
})();
