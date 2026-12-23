/* Kundentypen: Schüler, Familien und Reiche wohnen nicht überall gleich verteilt und kaufen verschieden ein. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Folk = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // care = wie stark sie auf den Preis achten, likes = wie gern sie etwas kaufen (1 = normal)
  const GROUPS = {
    schueler: { name: 'Schüler', icon: 'graduation-cap', color: '#257de0', care: 3, text: 'achten sehr auf den Preis', likes: { eis: 1.7, sneaker: 1.7, wasser: 1.2, lebensmittel: 0.9, milch: 0.6, stoff: 0.8, moebel: 0.4, holz: 0.5, stahl: 0.6, kraftstoff: 0.5, autos: 0.3, laden: 0.4, web: 1.2, film: 1.6, essen: 0.8, zimmer: 0.4, park: 1.5, sport: 1.3, fest: 1.2 } },
    familien: { name: 'Familien', icon: 'users', color: '#f47230', care: 2.2, text: 'kaufen viel auf einmal ein', likes: { eis: 1.1, sneaker: 0.8, wasser: 1, lebensmittel: 1.3, milch: 1.5, stoff: 1.1, moebel: 1.1, holz: 1.3, stahl: 1.2, kraftstoff: 1.2, autos: 0.9, laden: 1, web: 1, film: 1, essen: 1, zimmer: 0.9, park: 1.3, sport: 1, fest: 1.2 } },
    reiche: { name: 'Reiche', icon: 'gem', color: '#6a4ce2', care: 1.2, text: 'zahlen auch hohe Preise', likes: { eis: 0.6, sneaker: 0.9, wasser: 0.8, lebensmittel: 0.8, milch: 0.8, stoff: 1.1, moebel: 1.7, holz: 1, stahl: 1, kraftstoff: 1.3, autos: 2.1, laden: 1.8, web: 0.9, film: 0.7, essen: 1.4, zimmer: 1.9, park: 0.5, sport: 0.9, fest: 0.7 } },
  };
  const KEYS = Object.keys(GROUPS), REACH = 1.2;
  // Was in der Nachbarschaft wen anzieht: [Schüler, Familien, Reiche]
  const DRAW = { schule: [1.1, 0.5, 0], spielplatz: [0.2, 0.5, 0], park: [0, 0.5, 0.2], haltestelle: [0.25, 0, 0], wohnturm: [0.1, 0.7, 0.1], bueroturm: [0, 0, 1.1], hotel: [0, 0, 0.6], opernhaus: [0, 0, 1.2], kino: [0.4, 0, 0], stadion: [0.5, 0.2, 0], freizeitpark: [0.4, 0.7, 0], zentrale: [0, 0, 0.5] };
  return function (K) {
    const { TYPES, clamp, hash, distKm } = K, ease = (v) => v * v * (3 - 2 * v);
    /** Weiches Muster über der Stadt: ein Viertel ist etwa einen Kilometer groß. */
    function noise(pos, k) { const x = pos[0] * 70 * Math.cos(Math.round(pos[1]) * Math.PI / 180), y = pos[1] * 70, X = Math.floor(x), Y = Math.floor(y), a = ease(x - X), b = ease(y - Y), h = (i, j) => hash(k + (X + i) + ':' + (Y + j)); return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b; }
    /** Anteile der Kundentypen an einem Ort, zusammen 1. */
    function mix(list, pos) {
      const v = KEYS.map((k, i) => 0.12 + Math.pow(noise(pos, k), 1.6) * (i === 1 ? 1.5 : 1.35));
      for (const b of list) { const d = DRAW[b.type] || (b.type === 'mietshaus' && b.reno ? [0, 0.1 * (3 - b.reno), 0.18 * b.reno] : null); if (!d || Math.abs(b.pos[1] - pos[1]) > 0.012) continue; const km = distKm(b.pos, pos); if (km < REACH) for (let i = 0; i < 3; i++) v[i] += d[i] * (1 - km / REACH) * (b.work ? 0.2 : 1); }
      const s = v[0] + v[1] + v[2]; return v.map((x) => x / s);
    }
    const saved = new Map(); let of = null, spots = [], beat = -1;
    /** Wie oben, aber gemerkt: neu gerechnet wird höchstens alle 20 Sekunden. */
    function at(w, b) {
      const t = Math.floor(w.now / 20000); if (of !== w || beat !== t) { of = w; beat = t; saved.clear(); spots = Object.values(w.buildings).filter((x) => DRAW[x.type] || x.reno); }
      let m = saved.get(b.id); if (!m) saved.set(b.id, m = mix(spots, b.pos)); return m;
    }
    /** Wie gern die Leute hier diese Ware zu diesem Preis kaufen. Der übliche Preis-Einfluss (hoch −2,2) ist schon woanders drin. */
    function taste(m, g, price) { let s = 0; for (let i = 0; i < 3; i++) { const G = GROUPS[KEYS[i]], l = G.likes[g]; if (l === undefined) return 1; s += m[i] * l * Math.pow(price, 2.2 - G.care); } return clamp(s, 0.3, 2.5); }
    const like = (w, b, g) => taste(at(w, b), g, b.price);
    /** Alles, was eine Firma verkauft, als Schlüssel für die Vorlieben. */
    const wares = (t) => (t.charge ? ['laden'] : t.guests ? [t.guests.kind] : Object.keys(t.sell || {}));
    /** Wie gut ein Ort zu einer Firma passt, im Schnitt über ihr Angebot. */
    function fit(m, type) { const t = TYPES[type], l = wares(t).filter((g) => GROUPS.schueler.likes[g]); if (!l.length) return 0; let s = 0, n = 0; for (const g of l) { const v = K.worth(t, g); s += taste(m, g, 1) * v; n += v; } return s / n; }
    return { GROUPS, KEYS, DRAW, mix, at, taste, like, fit, wares };
  };
});
