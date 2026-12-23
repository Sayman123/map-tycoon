/* Gestalten: Bäume, Terrassen, Parkplätze und mehr rund um die eigenen Läden. Je schöner, desto mehr Kunden kommen. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Decor = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // size = halbe Breite und Tiefe in Metern, pull = mehr Kunden, rank = ab diesem Rang
  const ITEMS = {
    baum: { name: 'Baum', cost: 180, size: [1.1, 1.1], pull: 0.02, rank: 0, icon: 'tree-pine', text: 'Spendet Schatten und sieht gut aus.' },
    beet: { name: 'Blumenbeet', cost: 140, size: [1.7, 0.9], pull: 0.02, rank: 0, icon: 'flower-2', text: 'Bunte Blumen vor der Tür.' },
    bank: { name: 'Sitzbank', cost: 120, size: [1.1, 0.7], pull: 0.02, rank: 0, icon: 'armchair', text: 'Hier machen die Leute gern Pause.' },
    laterne: { name: 'Laterne', cost: 160, size: [0.5, 0.5], pull: 0.015, rank: 0, icon: 'lamp', text: 'Macht den Abend gemütlich.' },
    schild: { name: 'Werbeschild', cost: 420, size: [1.3, 0.5], pull: 0.04, rank: 1, icon: 'signpost', text: 'Leuchtet in deiner Farbe und trägt dein Logo.' },
    raeder: { name: 'Fahrradständer', cost: 260, size: [2.0, 1.2], pull: 0.03, rank: 1, icon: 'bike', text: 'Radfahrer halten öfter an.' },
    terrasse: { name: 'Terrasse', cost: 1300, size: [3.6, 2.8], pull: 0.08, rank: 1, icon: 'utensils', text: 'Tische und Sonnenschirme. Wirkt im Sommer doppelt, im Winter kaum.' },
    parkplatz: { name: 'Parkplatz', cost: 2400, size: [5.4, 2.9], pull: 0.1, rank: 2, icon: 'circle-parking', text: 'Platz für vier Autos, bringt Kunden von weiter weg.' },
    brunnen2: { name: 'Springbrunnen', cost: 4800, size: [3.4, 3.4], pull: 0.12, rank: 3, icon: 'droplets', text: 'Der schönste Treffpunkt im ganzen Viertel.' },
  };
  return function (K) {
    const { TYPES, clamp, distKm, fail, pay, num, has, mine, siteGround, RANKS, plots, covers, siteInfo, season, spaceOf } = K, MAX = 30, TOP = 0.5, FADE = 0.6;
    const suits = (b) => { const t = TYPES[b.type]; return !!(t.sell || t.guests || t.charge); }, reach = (b) => 70 + (b.house ? 0 : Math.max(...spaceOf(b.type, b.level)));
    const cost = (b, k) => Math.round(ITEMS[k].cost * siteGround(b)), worth = (b) => (b.deko || []).reduce((s, x) => s + cost(b, x[0]), 0);
    /** Mehr Kunden durch alles, was um die Firma steht. Das Gleiche noch einmal bringt jedes Mal weniger. */
    function charm(b, now, plus) {
      if (!plus && !(b.deko && b.deko.length)) return 0; const n = {}; let s = 0; for (const k of (b.deko || []).map((x) => x[0]).concat(plus || [])) { const i = n[k] || 0; n[k] = i + 1; let p = ITEMS[k].pull * Math.pow(FADE, i); if (k === 'terrasse') { const y = season(b.pos, now); p *= y === 'sommer' || y === 'tropen' ? 2 : y === 'winter' ? 0.25 : 1; } s += p; } return Math.min(TOP, s);
    }
    /** Warum das hier nicht stehen kann, oder leer. */
    function why(world, b, k, pos, yaw) {
      const [w, d] = ITEMS[k].size, s = Math.abs(Math.sin(yaw)), c = Math.abs(Math.cos(yaw)), W = w * c + d * s, D = w * s + d * c; if (distKm(b.pos, pos) * 1000 > reach(b)) return 'Das ist zu weit weg. Bleib in der roten Linie.'; if (!siteInfo(pos).land) return 'Hier ist Wasser.';
      for (const q of plots(world, pos, W + D)) if (covers([0, 0, w, d, yaw, ''], q[0], q[1], q[2] * Math.abs(Math.cos(q[4])) + q[3] * Math.abs(Math.sin(q[4])), q[2] * Math.abs(Math.sin(q[4])) + q[3] * Math.abs(Math.cos(q[4])), 0) && covers(q, 0, 0, W, D, 0)) return q[5] === 'deko' ? 'Hier steht schon etwas.' : 'Hier ist kein Platz mehr.'; return '';
    }
    const COMMANDS = {
      decorate(w, p, a) {
        const b = mine(w, p, a.id); if (!suits(b)) fail('Das lohnt sich nur an Läden und Freizeitbetrieben.'); if (!has(ITEMS, a.k)) fail('Das gibt es nicht.'); const t = ITEMS[a.k]; if ((p.rank || 0) < t.rank) fail(t.name + ' gibt es erst ab dem Rang ' + RANKS[t.rank].name + '.');
        if (!Array.isArray(a.pos)) fail('Such dir einen Platz.'); const pos = [+num(a.pos[0], -180, 180, 'Ort').toFixed(7), +num(a.pos[1], -85, 85, 'Ort').toFixed(7)], yaw = +num(a.yaw || 0, -7, 7, 'Drehung').toFixed(3); if ((b.deko || []).length >= MAX) fail('Mehr als ' + MAX + ' Sachen passen nicht an eine Firma.');
        const no = why(w, b, a.k, pos, yaw); if (no) fail(no); const sum = cost(b, a.k); pay(p, sum); (b.deko = b.deko || []).push([a.k, pos[0], pos[1], yaw]); w.rev++; return { cost: sum, n: b.deko.length };
      },
      undecorate(w, p, a) { const b = mine(w, p, a.id), l = b.deko || []; if (!l.length) fail('Hier steht nichts.'); const i = a.i === undefined ? l.length - 1 : Math.floor(num(a.i, 0, l.length - 1, 'Nummer')), [x] = l.splice(i, 1), sum = cost(b, x[0]) * 0.5; p.cash += sum; w.rev++; return { sum, k: x[0] }; },
    };
    return { ITEMS, MAX, TOP, suits, reach, cost, worth, charm, why, COMMANDS };
  };
});
