/* Gebäudearten: leitet aus den Kartendaten ab, was ein Haus ist.
   Die Karte kennt nur Umrisse. Wohnhaus, Firma oder öffentliches Gebäude ergibt sich aus den
   eingetragenen Orten im Haus (Läden, Büros, Schulen …) und der Flächennutzung darunter. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Kinds = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const set = (s) => new Set(s.split(' '));
  const PUBLIC = set('school college hospital place_of_worship town_hall police fire_station theatre museum castle stadium railway monument attraction embassy courthouse prison cemetery ferry_terminal aerialway zoo'), PUBLIC_SUB = set('library public_building courthouse kindergarten university embassy government community_centre fire_station');
  const TRADE = set('shop clothing_store grocery restaurant fast_food cafe bar beer bakery butcher alcohol_shop ice_cream hairdresser lodging office bank pharmacy laundry car fuel music dentist doctors veterinary cinema furniture hardware books library art_gallery sports post escape_game');
  const AREA_PUBLIC = set('school university college hospital military stadium railway cemetery kindergarten library bus_station'), AREA_TRADE = set('commercial industrial retail');
  const RUNS = { supermarkt: set('supermarket grocery'), sneakerladen: set('clothes shoes sports fashion boutique bag'), moebelhaus: set('furniture interior_decoration kitchen bed antiques'), baumarkt: set('doityourself hardware paint garden_centre trade building_materials tiles'), kiosk: set('kiosk convenience newsagent tobacco beverages bakery fast_food ice_cream cafe deli confectionery') };
  const firm = (p) => { for (const t in RUNS) if (RUNS[t].has(p.subclass) || (RUNS[t].has(p.class) && p.class !== 'clothing_store')) return t; return p.class === 'clothing_store' ? 'sneakerladen' : undefined; };
  const wanted = (p) => PUBLIC.has(p.class) || PUBLIC_SUB.has(p.subclass) || TRADE.has(p.class);
  function inside(p, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }
  const inPoly = (p, poly) => inside(p, poly[0]) && !poly.slice(1).some((h) => inside(p, h));
  const bounds = (r) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
  const SKIP = set('atm artwork parcel_locker post_box charging_station bicycle_parking');

  /** houses: [{ring, height}], spots: [{p: Eigenschaften, at: [lng, lat]}], areas: [{c: Klasse, poly}]. Ergänzt art, firma, label, pos, area. */
  function classify(houses, spots, areas) {
    const G = 0.0006, grid = new Map(), key = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
    for (const s of spots) { const k = key(...s.at); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
    const land = areas.filter((a) => a.c === 'residential' || AREA_PUBLIC.has(a.c) || AREA_TRADE.has(a.c)).map((a) => ({ c: a.c, poly: a.poly, b: bounds(a.poly[0]) }));
    for (const h of houses) {
      const b = bounds(h.ring), pos = h.pos = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], kx = 111320 * Math.cos(pos[1] * Math.PI / 180), ky = 110540; let a = 0; const r = h.ring;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * kx * (r[j][1] + r[i][1] - 2 * pos[1]) * ky; h.area = Math.abs(a / 2);
      if (h.area < 45 || h.height < 3.5) { h.art = 'klein'; continue; }
      const found = []; for (let x = Math.floor(b[0] / G); x <= Math.floor(b[2] / G); x++) for (let y = Math.floor(b[1] / G); y <= Math.floor(b[3] / G); y++) for (const s of grid.get(x + ',' + y) || []) if (!SKIP.has(s.p.subclass) && inside(s.at, r)) found.push(s.p);
      const at = inside(pos, r) ? pos : [(r[0][0] * 0.98 + pos[0] * 0.02), (r[0][1] * 0.98 + pos[1] * 0.02)], under = new Set(land.filter((l) => at[0] > l.b[0] && at[0] < l.b[2] && at[1] > l.b[1] && at[1] < l.b[3] && inPoly(at, l.poly)).map((l) => l.c));
      const pub = found.some((p) => PUBLIC.has(p.class) || PUBLIC_SUB.has(p.subclass)), run = found.filter((p) => firm(p)).sort((p, q) => (p.name ? 0 : 1) - (q.name ? 0 : 1) || (p.rank || 99) - (q.rank || 99))[0], trade = found.some((p) => TRADE.has(p.class));
      const homes = under.has('residential') || !under.size;
      if (pub || [...under].some((c) => AREA_PUBLIC.has(c))) h.art = 'amt';
      else if (run) { h.art = 'gewerbe'; h.firma = firm(run); h.label = run['name:de'] || run.name || ''; }
      else if (trade || [...under].some((c) => AREA_TRADE.has(c))) h.art = 'gewerbe';
      else h.art = homes && h.area < 4500 && h.height < 90 ? 'wohn' : 'gewerbe';
    }
    // Manche Häuser sind doppelt eingetragen: als Ganzes und in Teilen. Teile gleicher Höhe fallen weg.
    const big = new Map(), order = houses.filter((h) => h.art !== 'klein').sort((p, q) => q.area - p.area);
    for (const h of order) {
      const b = bounds(h.ring), mid = inside(h.pos, h.ring) ? h.pos : null, over = mid && (big.get(key(...mid)) || []).find((o) => Math.abs(o.height - h.height) < 1.5 && inside(mid, o.ring));
      if (over) { if (over.art === 'wohn' && h.art !== 'wohn' || (h.firma && !over.firma && over.art !== 'amt')) Object.assign(over, { art: h.art, firma: h.firma, label: h.label }); h.art = 'teil'; continue; }
      for (let x = Math.floor(b[0] / G); x <= Math.floor(b[2] / G); x++) for (let y = Math.floor(b[1] / G); y <= Math.floor(b[3] / G); y++) { const k = x + ',' + y; if (!big.has(k)) big.set(k, []); big.get(k).push(h); }
    }
    return houses;
  }
  return { classify, wanted, inside, firm };
});
