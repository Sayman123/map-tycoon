/* Buchhaltung: schreibt mit, womit Geld hereinkommt und wohin es geht, je Firma und für den ganzen Konzern.
   Gezählt wird nur das laufende Geschäft. Bauen und Kaufen sind keine Kosten, sie stecken weiter im Vermögen. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Ledger = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const INCOME = { laden: 'Läden', freizeit: 'Freizeit', strom: 'Strom und Wasser', werk: 'Fabriken und Rohstoffe', reise: 'Häfen und Flughäfen', miete: 'Mieten', fuhr: 'Fuhrpark', dienst: 'Dienste', boerse: 'Börse', gross: 'Großkunden', auftrag: 'Aufträge und Belohnungen' };
  const COSTS = { ware: 'Ware und Lieferung', lohn: 'Löhne', energie: 'Strom', haus: 'Unterhalt', zins: 'Zinsen', strafe: 'Vertragsstrafen' };
  return function (K) {
    const { TYPES, DAY_MS, owned, netWorth } = K, BEAT = 20000, KEEP = 90, DAYS = 14, WEEK = 7, day = (now) => Math.floor(now / DAY_MS);
    const kind = (b) => { const t = TYPES[b.type]; return t.fleet ? 'fuhr' : t.svc ? 'dienst' : t.line ? 'reise' : t.rent ? 'miete' : t.guests ? 'freizeit' : t.sell ? 'laden' : t.power || t.charge || (t.out && (t.out.strom || t.out.wasser)) ? 'strom' : 'werk'; };
    const add = (o, k, sum) => { o[k] = (o[k] || 0) + sum; };
    const book = (p) => p.book || (p.book = { in: {}, out: {}, line: [], days: [] }), page = (b) => b.book || (b.book = { in: 0, out: 0, days: [] });
    /** Einnahme verbuchen. Ohne eigene Art zählt sie zur Branche der Firma. */
    function earn(p, b, sum, k) { if (!(sum > 0)) return; const o = book(p); add(o.in, k || kind(b), sum); o.plus = (o.plus || 0) + sum; if (b) page(b).in += sum; }
    function spend(p, b, sum, k) { if (!(sum > 0)) return; const o = book(p); add(o.out, k, sum); o.minus = (o.minus || 0) + sum; if (b) page(b).out += sum; }
    const tidy = (o) => { const r = {}; for (const k in o) if (o[k] >= 0.5) r[k] = Math.round(o[k]); return r; };
    function step(w) {
      const d = day(w.now);
      for (const pid in w.players) {
        const p = w.players[pid], o = book(p); if (p.starter) continue; if (o.day === undefined) { o.day = d; o.at = w.now; }
        if (d !== o.day) {
          o.days.push({ d: o.day, in: tidy(o.in), out: tidy(o.out), worth: netWorth(w, pid) }); if (o.days.length > DAYS) o.days.shift(); o.in = {}; o.out = {}; o.day = d;
          for (const b of owned(w, pid)) { const s = page(b); s.days.push(Math.round(s.in - s.out)); if (s.days.length > WEEK) s.days.shift(); s.in = s.out = 0; }
        }
        const ms = w.now - o.at; if (ms < BEAT) continue;
        o.line.push([w.now, netWorth(w, pid), Math.round((o.plus || 0) / ms * 60000), Math.round((o.minus || 0) / ms * 60000)]); if (o.line.length > KEEP) o.line.shift(); o.plus = o.minus = 0; o.at = w.now;
      }
    }
    /** Gewinn einer Firma heute und in den letzten Spieltagen. */
    const profit = (s) => (s ? s.in - s.out + s.days.reduce((a, x) => a + x, 0) : 0);
    return { INCOME, COSTS, kind, earn, spend, step, profit };
  };
});
