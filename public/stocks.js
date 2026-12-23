/* Börse: Anteile an den Rivalen. Der Kurs folgt dem, was ihre Filialen wert sind, schwankt dabei und reagiert auf große Käufe.
   Ab der Hälfte der Anteile bestimmst du mit: Der Rivale unterbietet dich nicht mehr. Mit allen Anteilen gehört er dir. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Stocks = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function (K) {
    const { income, RIVALS, RANKS, clamp, owned, value, note, eur, fail, pay, int, swallow } = K, BEAT = 15000, KEEP = 60, FEE = 0.01, RANK = 2, DIV = 0.0022, HALF = 50;
    const keys = Object.keys(RIVALS), live = (w, r) => !w.rivals[r], real = (w, r) => owned(w, r).reduce((s, b) => s + value(b), 0) * 1.5 + 45000 * RIVALS[r].from;
    /** Neue Filialen zeigen sich erst nach und nach im Kurs. */
    const base = (w, r) => w.stocks[r].b || real(w, r);
    /** Preis für ein Prozent der Firma. */
    const price = (w, r) => base(w, r) * w.stocks[r].f / 100;
    const held = (p, r) => (p.shares && p.shares[r]) || 0, sold = (w, r) => Object.values(w.players).reduce((s, p) => s + held(p, r), 0);
    /** Jeder Kauf treibt den Kurs, jeder Verkauf drückt ihn. */
    const push = (f, n) => f * Math.exp(n * 0.006), deal = (w, r, n) => { let s = 0, f = w.stocks[r].f; const one = base(w, r) / 100, k = Math.sign(n); for (let i = 0; i < Math.abs(n); i++) { const g = push(f, k); s += one * (f + g) / 2; f = g; } return { sum: s, f }; };
    const worth = (w, p) => { let s = 0; if (w.stocks) for (const r in p.shares || {}) if (live(w, r) && w.stocks[r]) s += price(w, r) * p.shares[r]; return s; };
    const leads = (w, r) => Object.values(w.players).find((p) => held(p, r) >= HALF);
    function step(w, m) {
      for (const pid in w.players) { const p = w.players[pid]; for (const r in p.shares || {}) if (live(w, r) && p.shares[r]) { const d = price(w, r) * p.shares[r] * DIV * m; p.cash += d; p.divs = (p.divs || 0) + d; income(p, d); } }
      if (w.now < (w.stockAt || 0)) return; w.stockAt = w.now + BEAT;
      for (const r of keys) {
        const s = w.stocks[r]; if (!live(w, r)) continue; s.b = Math.round(base(w, r) + (real(w, r) - base(w, r)) * 0.03); const g = () => (w.rnd() + w.rnd() + w.rnd() - 1.5) / 0.5; s.v = s.v * 0.9 + g() * 0.004; let jump = 0;
        if (w.rnd() < 0.008) { jump = (w.rnd() < 0.55 ? 1 : -1) * (0.08 + w.rnd() * 0.12); for (const pid in w.players) if (held(w.players[pid], r)) note(w, pid, RIVALS[r].name + (jump > 0 ? ' meldet Rekordzahlen, der Kurs springt.' : ' enttäuscht die Anleger, der Kurs fällt.'), jump > 0 ? 'geld' : 'fehler'); }
        s.f = +clamp(s.f * Math.exp(s.v + jump + g() * 0.008 - Math.log(s.f) * 0.02), 0.35, 3).toFixed(4); s.h.push(Math.round(price(w, r) * 100) / 100); if (s.h.length > KEEP) s.h.shift();
      }
    }
    const check = (p, r) => { if (!Object.prototype.hasOwnProperty.call(RIVALS, r)) fail('Diese Firma gibt es nicht.'); if ((p.rank || 0) < RANK) fail('Die Börse öffnet für dich ab dem Rang ' + RANKS[RANK].name + '.'); };
    const COMMANDS = {
      buyShares(w, p, a) {
        check(p, a.id); if (!live(w, a.id)) fail('Diese Firma ist nicht mehr an der Börse.'); const n = Math.min(int(a.n, 1, 100, 'Anteile'), 100 - sold(w, a.id)); if (n < 1) fail('Alle Anteile sind schon vergeben.');
        const d = deal(w, a.id, n), sum = d.sum * (1 + FEE), had = held(p, a.id); pay(p, sum); w.stocks[a.id].f = d.f; p.shares = p.shares || {}; p.paid = p.paid || {}; p.shares[a.id] = had + n; p.paid[a.id] = (p.paid[a.id] || 0) + sum;
        if (had < HALF && had + n >= HALF) note(w, p.id, 'Du bestimmst jetzt bei ' + RIVALS[a.id].name + ' mit. Preiskämpfe gegen dich sind vorbei.', 'ziel');
        if (had + n === 100) { const c = swallow(w, p, a.id); delete p.shares[a.id]; delete p.paid[a.id]; return { n, sum, all: true, shops: c }; } return { n, sum };
      },
      sellShares(w, p, a) {
        check(p, a.id); const had = held(p, a.id), n = Math.min(int(a.n, 1, 100, 'Anteile'), had); if (n < 1) fail('Davon hast du keine Anteile.');
        const d = deal(w, a.id, -n), sum = d.sum * (1 - FEE); w.stocks[a.id].f = d.f; p.cash += sum; p.paid[a.id] *= 1 - n / had; p.shares[a.id] = had - n; if (!p.shares[a.id]) { delete p.shares[a.id]; delete p.paid[a.id]; } return { n, sum };
      },
    };
    /** Firma ist übernommen: Wer noch Anteile hat, wird ausgezahlt. */
    function closed(w, r, by) { for (const p of Object.values(w.players)) if (held(p, r)) { if (p !== by) { const s = price(w, r) * p.shares[r]; p.cash += s; note(w, p.id, 'Deine Anteile an ' + RIVALS[r].name + ' wurden für ' + eur(s) + ' ausgezahlt.', 'geld'); } delete p.shares[r]; delete p.paid[r]; } }
    const view = (w, p) => keys.map((r) => ({ id: r, live: live(w, r), one: price(w, r), h: w.stocks[r].h, have: held(p, r), paid: (p.paid && p.paid[r]) || 0, free: 100 - sold(w, r), buy: live(w, r) ? [1, 5, 10, 25].filter((n) => n <= 100 - sold(w, r)).map((n) => [n, deal(w, r, n).sum * (1 + FEE)]) : [] }));
    function attach(w) { w.stocks = w.stocks || {}; for (const r of keys) if (!w.stocks[r]) { const s = w.stocks[r] = { f: 0.85 + w.rnd() * 0.3, v: 0, h: [], b: Math.round(real(w, r)) }; for (let i = 0, f = s.f; i < 24; i++) { f *= 1 + (w.rnd() - 0.5) * 0.03; s.h.unshift(Math.round(base(w, r) * f) / 100); } } }
    return { RANK, HALF, FEE, DIV, price, held, worth, leads, step, view, attach, closed, COMMANDS };
  };
});
