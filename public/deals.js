/* Rabattaktionen und Treuekarten: kurz viel Andrang, auf Dauer treue Stammkunden. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Deals = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MIN = 60000;
  // want = mehr Verkäufe, price = Preis im Vergleich, ms = Dauer, cost = Werbekosten (Anteil am Grundpreis), join = so viel schneller kommen Stammkunden dazu
  const KINDS = {
    zettel: { name: 'Handzettel', icon: 'megaphone', want: 1.4, price: 1, ms: 4 * MIN, cost: 0.02, join: 1.5, text: 'Kostet etwas Werbung, dafür bleiben deine Preise gleich.' },
    rabatt: { name: '20 % auf alles', icon: 'tag', want: 1.8, price: 0.8, ms: 3 * MIN, cost: 0.004, join: 2, text: 'Viele Kunden, etwas weniger pro Stück. Gut bei vollem Lager.' },
    drei: { name: '3 für 2', icon: 'gift', want: 2.4, price: 0.67, ms: 2 * MIN, cost: 0.004, join: 3, text: 'Riesiger Andrang. Räumt das Lager leer und bringt die meisten Stammkunden.' },
  };
  const CARDS = [
    { name: 'Keine Karte', reach: 0, back: 0 },
    { name: 'Stempelkarte', icon: 'ticket', cost: 1500, rank: 1, reach: 1, back: 0.02, text: 'Der zehnte Einkauf ist billiger. Ein guter Anfang.' },
    { name: 'Kundenkarte', icon: 'credit-card', cost: 12000, rank: 2, reach: 1.6, back: 0.025, text: 'Eine richtige Karte in deiner Farbe. Mehr Leute machen mit.' },
    { name: 'Karte im Handy', icon: 'phone', cost: 90000, rank: 3, reach: 2.4, back: 0.03, text: 'Immer dabei. Fast das ganze Viertel wird treu.' },
  ];
  const REST = 6 * MIN, TOP = 0.3;                // so lange bis eine Aktion wieder voll wirkt, höchstens +30 % durch Stammkunden
  return function (K) {
    const { TYPES, clamp, fail, mine, pay, note, spend, RANKS, folk } = K;
    const has = (b) => { const t = TYPES[b.type]; return !!(t.sell || (t.guests && !t.once)); }, card = (p) => CARDS[(p && p.card) || 0];
    const on = (b, now) => (b.deal && b.deal.t1 > now ? KINDS[b.deal.k] : null), cost = (b, k) => Math.max(5, Math.round(b.base * b.level * KINDS[k].cost));
    /** 0 = ausgeruht, 1 = die Leute haben genug von Aktionen. */
    const tired = (b, now) => (b.bored ? clamp((b.bored - now) / (2 * REST), 0, 1) : 0);
    /** Schüler rennen für einen Rabatt, Reiche lässt er eher kalt. */
    const taste = (w, b, k) => { if (KINDS[k].price === 1) return 1; const m = folk.at(w, b); return m[0] * 1.35 + m[1] + m[2] * 0.45; };
    const boost = (w, b, k, now) => 1 + (KINDS[k].want - 1) * taste(w, b, k) * (1 - 0.8 * tired(b, now));
    const want = (b, now) => (on(b, now) ? b.deal.x : 1) * loyal(b), price = (b, now, p) => (on(b, now) ? KINDS[b.deal.k].price : 1) * (1 - card(p).back * Math.min(1, loyal(b) - 1) / TOP);
    /** Höchstens so viele Stammkunden passen zu diesem Laden. */
    const room = (p, b) => Math.round(120 * card(p).reach * Math.sqrt(b.level) * clamp(b.demand || 1, 0.3, 2) * (b.stars ? clamp((b.stars.reduce((s, x) => s + x, 0) / b.stars.length - 1) / 2.5, 0.15, 1.5) : 1));
    const loyal = (b) => 1 + TOP * (1 - Math.exp(-(b.fans || 0) / 180));
    /** Stammkunden kommen mit jedem Verkauf dazu und gehen wieder, wenn der Laden nachlässt. */
    function step(w, p, b, m, now) {
      if (b.deal && b.deal.t1 <= now) { const d = b.deal; delete b.deal; w.rev++; note(w, p.id, 'Aktion vorbei: ' + KINDS[d.k].name + ' in ' + b.name + '. In der Zeit hast du ' + K.eur(Math.round(d.sum || 0)) + ' eingenommen.', 'ok'); }
      if (b.deal) b.deal.sum = (b.deal.sum || 0) + (b.revNow || 0);
      if (!p.card || !has(b)) return; const top = room(p, b), f = b.fans || 0, d = on(b, now), sells = (b.revNow || 0) > 0;
      const go = f > top ? (top - f) * 0.1 : sells ? (top - f) * 0.05 * (d ? d.join : 1) : -f * 0.02; b.fans = +Math.max(0, f + go * m).toFixed(2);
    }
    const COMMANDS = {
      promo(w, p, a) {
        const now = w.now;
        const b = mine(w, p, a.id); if (!has(b)) fail('Hier kommen keine Kunden herein.'); if (typeof a.k !== 'string' || !Object.prototype.hasOwnProperty.call(KINDS, a.k)) fail('Diese Aktion gibt es nicht.'); if (on(b, now)) fail('Hier läuft schon eine Aktion.');
        const c = cost(b, a.k), x = +boost(w, b, a.k, now).toFixed(3); pay(p, c); spend(p, b, c, 'haus'); b.deal = { k: a.k, t0: now, t1: now + KINDS[a.k].ms, x, sum: 0 }; b.bored = Math.min(now + 2 * REST, Math.max(b.bored || 0, now) + REST) + KINDS[a.k].ms; w.rev++; return { x };
      },
      stopPromo(w, p, a) { const b = mine(w, p, a.id); if (!b.deal) fail('Hier läuft keine Aktion.'); delete b.deal; w.rev++; },
      loyalty(w, p) {
        const n = CARDS[(p.card || 0) + 1]; if (!n) fail('Du hast schon die beste Karte.'); if ((p.rank || 0) < n.rank) fail(n.name + ' gibt es ab dem Rang ' + RANKS[n.rank].name + '.'); pay(p, n.cost); p.card = (p.card || 0) + 1; w.rev++; return { name: n.name };
      },
    };
    return { KINDS, CARDS, TOP, has, on, cost, card, tired, boost, want, price, room, loyal, step, COMMANDS };
  };
});
