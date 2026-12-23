"""Erzeugt public/geodata.js aus den Natural-Earth-Dateien (gemeinfrei).
Aufruf: python3 tools/build-data.py ne_50m_admin_0_countries.geojson ne_10m_populated_places.geojson public/geodata.js"""
import json, sys
countries = json.load(open(sys.argv[1], encoding='utf-8'))['features']
places = json.load(open(sys.argv[2], encoding='utf-8'))['features']

def ring(r):
    out = []
    for x, y, *_ in r:
        p = [round(x, 2), round(y, 2)]
        if not out or out[-1] != p: out.append(p)
    if out[0] != out[-1]: out.append(out[0])
    return out if len(out) >= 4 else None

land, meta, index = [], [], {}
for i, f in enumerate(countries):
    p, g = f['properties'], f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    mp = []
    for poly in polys:
        rings = [q for q in map(ring, poly) if q]
        if rings: mp.append(rings)
    gdp = 1e6 * max(p['GDP_MD'], 1) / max(p['POP_EST'], 1)
    wealth = round(min(1.5, max(0.6, (gdp / 20000) ** 0.25)), 2)
    index[p['ADM0_A3']] = i
    meta.append([p['NAME_DE'] or p['NAME'], wealth])
    land.append(mp)
cities = []
for f in places:
    p, (x, y) = f['properties'], f['geometry']['coordinates'][:2]
    if p['POP_MAX'] < 1000: continue
    cities.append([p['NAME_DE'] or p['NAME'], round(x, 3), round(y, 3), int(p['POP_MAX']), index.get(p['ADM0_A3'], -1)])
cities.sort(key=lambda c: -c[3])
js = 'var GEO=' + json.dumps({'countries': meta, 'land': land, 'cities': cities}, ensure_ascii=False, separators=(',', ':')) + ';\nif(typeof module!=="undefined")module.exports=GEO;\n'
open(sys.argv[3], 'w', encoding='utf-8').write(js)
print(len(js), len(cities), [c[0] for c in cities[:5]])
