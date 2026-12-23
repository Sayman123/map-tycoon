/* Immobilien: renovieren, aufstocken und Hochhäuser bauen. Alles braucht Bauzeit. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Estate = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MIN = 60000, STEP = 3;                    // eine Etage im echten Haus ist 3 m hoch
  // rent = Miete im Vergleich zum unrenovierten Haus
  const RENO = [
    { name: 'Unrenoviert', rent: 1 }, { name: 'Neuer Anstrich', icon: 'paintbrush', rent: 1.2, cost: 0.22, ms: 1.5 * MIN, text: 'Frische Farbe außen und innen. Familien zahlen 20 % mehr.' },
    { name: 'Neue Bäder und Küchen', icon: 'wrench', rent: 1.5, cost: 0.45, ms: 2.5 * MIN, text: 'Alles neu verlegt. Zusammen 50 % mehr Miete.' }, { name: 'Luxuswohnungen', icon: 'sparkles', rent: 2, cost: 0.9, ms: 4 * MIN, text: 'Parkett, Kamin und Balkon. Zusammen die doppelte Miete.' },
  ];
  const FLOORS = [12, 20, 30, 42, 56], MOST_UP = 6;
  return function (K) {
    const { TYPES, clamp, fail, pay, mine, note } = K, tower = (b) => TYPES[b.type].tower;
    const goal = (b) => FLOORS[b.level - 1], flats = (b, level) => Math.round(FLOORS[(level || b.level) - 1] * tower(b));
    /** Miete je Wohnung im Vergleich: Renovierung, Ausblick im Hochhaus und frühere Ausbaustufen. */
    const rent = (b) => RENO[b.reno || 0].rent * (tower(b) ? 1 + 0.12 * (b.level - 1) : 1 + 0.25 * ((b.level || 1) - 1));
    /** Während der Arbeiten kommt weniger Miete herein. */
    const calm = (b) => (!b.work ? 1 : b.work.k === 'bau' ? 0 : b.work.k === 'reno' ? 0.6 : 0.85);
    const part = (b, now) => (b.work ? clamp((now - b.work.t0) / (b.work.t1 - b.work.t0), 0, 1) : 1);
    /** Wie viele Etagen eines Hochhauses schon stehen. */
    function storeys(b, now) { const all = goal(b); if (!b.work || b.work.k === 'reno') return { all, up: all, raw: 0, glass: all }; const from = b.work.k === 'bau' ? 0 : FLOORS[b.level - 2], up = Math.floor(from + (all - from) * Math.min(1, part(b, now) * 1.08)), raw = Math.min(up - from, 4); return { all, up, raw, glass: up >= all && part(b, now) > 0.96 ? all : up - raw }; }
    const old = (b) => Math.max(1, Math.round(b.house.height / STEP) - (b.up || 0)), perFloor = (b) => Math.max(1, Math.round((b.homes || 1) / (old(b) + (b.up || 0))));
    const renoCost = (b) => Math.round(b.base * RENO[(b.reno || 0) + 1].cost), upCost = (b) => Math.round(b.base * 2 * 1.15 / old(b)), canUp = (b) => !!b.house && (b.up || 0) + 2 <= MOST_UP && b.house.height < 90;
    const spent = (b) => { let v = 0; for (let i = 1; i <= (b.reno || 0); i++) v += b.base * RENO[i].cost * 0.8; if (b.up && b.house) v += b.base * b.up * 1.15 / old(b) * 0.8; return v; };
    function finish(b) {
      const o = b.work; delete b.work; if (!o) return; if (o.k === 'reno') b.reno = (b.reno || 0) + 1; else if (o.k === 'stock') { const n = perFloor(b) * 2; b.up = (b.up || 0) + 2; b.house.height += 2 * STEP; b.homes += n; } else b.homes = flats(b);
    }
    function begin(w, b, k, ms) { b.work = { k, t0: w.now, t1: w.now + ms }; w.rev++; }
    function start(w, b) { b.homes = 0; b.tenants = 0; begin(w, b, 'bau', 4 * MIN); }
    function step(w, b) {
      if (!b.work || b.work.t1 > w.now) return; const k = b.work.k; finish(b); w.rev++;
      note(w, b.owner, k === 'reno' ? b.name + ' ist fertig renoviert: ' + RENO[b.reno].name + '.' : k === 'bau' ? 'Richtfest! ' + b.name + ' steht und hat ' + b.homes + (b.type === 'bueroturm' ? ' Büros.' : ' Wohnungen.') : b.name + ' ist jetzt höher und hat ' + b.homes + (b.type === 'bueroturm' ? ' Büros.' : ' Wohnungen.'), 'ziel');
    }
    const site = (w, p, a) => { const b = mine(w, p, a.id); if (!TYPES[b.type].rent) fail('Das geht nur bei Häusern mit Mietern.'); if (b.work) fail('Hier wird schon gebaut.'); return b; };
    const COMMANDS = {
      renovate(w, p, a) { const b = site(w, p, a), R = RENO[(b.reno || 0) + 1]; if (!R) fail('Schöner geht es nicht mehr.'); pay(p, renoCost(b)); begin(w, b, 'reno', R.ms); },
      raise(w, p, a) { const b = site(w, p, a); if (tower(b)) fail('Ein Hochhaus baust du über die nächste Stufe aus.'); if (!canUp(b)) fail('Höher darf dieses Haus nicht werden.'); pay(p, upCost(b)); begin(w, b, 'stock', 2.5 * MIN); },
    };
    /** Neue Stufe eines Hochhauses: die Etagen wachsen von oben weiter. */
    function grow(w, b) { if (b.work) fail('Hier wird schon gebaut.'); b.level++; begin(w, b, 'hoch', (2 + b.level * 0.7) * MIN); }
    return { RENO, FLOORS, tower, flats, rent, calm, part, storeys, old, perFloor, renoCost, upCost, canUp, spent, finish, start, step, grow, COMMANDS };
  };
});
