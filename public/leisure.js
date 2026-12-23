/* Freizeit und Wahrzeichen: Firmen, die von Gästen leben. Wahrzeichen gibt es auf der ganzen Welt nur einmal, sie locken Touristen an. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Leisure = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function (K) {
    const { TYPES, GOODS, clamp, hash, distKm, owned, note, fail, drawPower, mod } = K, DAY = 600000, MATCH = 300000, PLAY = 120000, NEAR = 40;
    const wonders = Object.keys(TYPES).filter((t) => TYPES[t].once);
    /** Wie voll es gerade ist. Kinos füllen sich abends, im Stadion zählt nur das Spiel. Im Schnitt immer 1. */
    function rhythm(b, now) {
      const when = TYPES[b.type].guests.when;
      if (when === 'abend') { const h = ((now % DAY) / DAY * 24 + b.pos[0] / 15 + 24) % 24; return { f: 0.6 + 1.257 * Math.max(0, Math.cos((h - 21) / 12 * Math.PI)), text: h > 17 || h < 2 ? 'Abendvorstellung, jetzt ist es voll' : 'Abends kommen die meisten Gäste' }; }
      if (when === 'spiel') { const t = (now + hash('spiel' + b.id) * MATCH) % MATCH, on = t < PLAY; return { f: on ? MATCH / PLAY : 0, on, ms: on ? PLAY - t : MATCH - t }; }
      if (when === 'fest') { const f = K.festival(now), s = K.season(b.pos, now); return { f: 1, text: f ? f + ', heute ist es voll' : { winter: 'Gerade ein Wintermarkt', fruehling: 'Gerade ein Frühlingsmarkt', sommer: 'Gerade ein Sommermarkt', herbst: 'Gerade ein Herbstmarkt', tropen: 'Gerade ein Straßenmarkt' }[s], busy: !!f }; }
      return { f: 1 };
    }
    /** Wahrzeichen in der Nähe, egal von wem. */
    const sights = (list, pos) => list.filter((b) => TYPES[b.type].once && distKm(b.pos, pos) < NEAR);
    let seen = [], rev = -1, of = null;
    function look(w) { if (of !== w || rev !== w.rev) { of = w; rev = w.rev; seen = Object.values(w.buildings).filter((b) => TYPES[b.type].once); } return seen; }
    /** So viel mehr Kunden bringen Touristen: Läden 10 %, Freizeitbetriebe 25 % je Wahrzeichen. */
    const tour = (w, b) => { const l = look(w); if (!l.length) return 1; return 1 + Math.min(4, sights(l, b.pos).filter((o) => o !== b).length) * (TYPES[b.type].guests ? 0.25 : 0.1); };
    /** Bedient die Gäste einer Firma. pull = alles, was Kunden anlockt, Leistung und Konkurrenz schon eingerechnet. */
    function serve(w, p, b, m, pw, pull, share) {
      const t = TYPES[b.type], g = t.guests, beat = rhythm(b, w.now).f, want = g.n * (t.once ? 0.7 + 0.3 * b.demand : b.demand * share) * pull * pw * beat * Math.pow(b.price, t.once ? -1.5 : -2.2), busy = Math.min(1.8, want / (g.n * pw)); let f = 1;
      if (want > 0) for (const k in t.in || {}) if (k !== 'strom') { const can = (b.stock[k] || 0) / (t.in[k] * pw * busy * m); if (can < f) { f = can; if (can < 0.05) b.why = GOODS[k].name + ' fehlt.'; } }
      if (t.in && t.in.strom && f > 0) { const need = t.in.strom * mod(b, 'save') * pw * m, miss = drawPower(w, p, b, need); if (miss > need * 0.01) { f *= 1 - miss / need; b.why = 'Kein Geld für Strom.'; } }
      for (const k in t.in || {}) if (k !== 'strom') b.stock[k] = Math.max(0, (b.stock[k] || 0) - t.in[k] * pw * busy * m * f);
      b.crowd = +(want * f).toFixed(1); b.revNow += want * f * m * g.price * Math.sqrt(b.wealth) * b.price;
    }
    /** Ein Wahrzeichen darf nur einmal auf der Welt stehen. */
    function check(w, type) { if (!TYPES[type].once) return; const b = Object.values(w.buildings).find((x) => x.type === type); if (b) fail(TYPES[type].name + ' gibt es nur einmal auf der Welt und steht schon' + (b.city ? ' in ' + b.city : '') + '.'); }
    function built(w, p, b) { if (!TYPES[b.type].once) return; p.fame = clamp((p.fame || 0) + 12, 0, 100); for (const id in w.players) note(w, id, (id === p.id ? 'Dein Wahrzeichen steht: ' : p.name + ' hat ein Wahrzeichen gebaut: ') + b.name + '. Touristen kommen aus aller Welt.', 'ziel'); }
    return { wonders, rhythm, sights, tour, serve, check, built, NEAR };
  };
});
