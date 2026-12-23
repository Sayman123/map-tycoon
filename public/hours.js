/* Öffnungszeiten: wann ein Laden auf hat, Nachtschicht und Nachtzuschlag. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Hours = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // from/to = volle Besetzung, night = Verkäufe außerhalb davon, pay = Löhne im Vergleich
  const MODES = {
    tag: { name: 'Nur am Tag', icon: 'sun', from: 7, to: 19, night: 0, pay: 0.75, text: 'Von 7 bis 19 Uhr. Du sparst ein Viertel der Löhne, aber abends stehen die Leute vor verschlossener Tür.' },
    normal: { name: 'Normal', icon: 'store', from: 6, to: 22, night: 0.4, pay: 1, text: 'Von 6 bis 22 Uhr voll besetzt. Nachts hält eine kleine Besetzung die Stellung.' },
    nacht: { name: 'Rund um die Uhr', icon: 'moon', from: 0, to: 24, night: 1, pay: 1.3, text: 'Eine Nachtschicht kommt dazu und kostet 30 % mehr Lohn. Nachts ist sonst kaum jemand offen, darum kommen die Leute zu dir.' },
  };
  const EXTRA = [0, 0.15, 0.3];                   // Nachtzuschlag auf den Preis
  // So viel ist zu jeder Stunde los, tagsüber Mittag und Feierabend am meisten
  const DAY = [0.95, 0.85, 0.75, 0.7, 0.7, 0.75, 0.7, 0.85, 0.95, 0.95, 1, 1.1, 1.25, 1.15, 1, 1, 1.1, 1.3, 1.4, 1.3, 1.15, 1.05, 1.0, 1.0];
  const NIGHT = { kiosk: 1.35, tankstelle: 1.4, supermarkt: 1.1, restaurant: 1.1, eiswagen: 0.8, moebelhaus: 0.6, baumarkt: 0.6, autohaus: 0.4, materialstand: 0.7, sneakerladen: 0.8 };
  return function (K) {
    const { TYPES, DAY_MS, fail, mine } = K, dark = (h) => h >= 22 || h < 6;
    /** Gilt nur für Läden mit Kundschaft an der Tür. */
    const has = (b) => { const t = TYPES[b.type]; return !!((t.sell && !t.web) || b.type === 'restaurant'); };
    const mode = (b) => MODES[b.hours] || MODES.normal, hour = (pos, now) => (((now % DAY_MS) / DAY_MS * 24 + pos[0] / 15) % 24 + 24) % 24;
    const curve = (type, h) => DAY[Math.floor(h)] * (dark(h) ? NIGHT[type] || 1 : 1), inside = (M, h) => h >= M.from && h < M.to;
    const mean = {}, base = (type) => { if (!mean[type]) { let s = 0; for (let h = 0; h < 24; h++) s += curve(type, h) * (inside(MODES.normal, h) ? 1 : MODES.normal.night); mean[type] = s / 24; } return mean[type]; };
    const flow = (type, M, h, extra) => curve(type, h) * (inside(M, h) ? 1 : M.night) / base(type) * (dark(h) && extra ? Math.pow(1 + extra, -0.7) : 1);
    /** So viel verkauft der Laden jetzt gerade im Vergleich zum Tagesschnitt. */
    const now = (b, t) => (has(b) ? flow(b.type, mode(b), hour(b.pos, t), EXTRA[b.extra || 0]) : 1);
    const price = (b, t) => (b.extra && has(b) && dark(hour(b.pos, t)) ? 1 + EXTRA[b.extra] : 1);
    const open = (b, t) => !has(b) || mode(b).night > 0 || inside(mode(b), hour(b.pos, t));
    const pay = (b) => (has(b) ? mode(b).pay : 1);
    /** Umsatz über einen ganzen Tag im Vergleich zu normalen Zeiten ohne Zuschlag. */
    function total(type, k, extra) { let s = 0; for (let h = 0; h < 24; h++) s += flow(type, MODES[k], h, EXTRA[extra || 0]) * (dark(h) ? 1 + EXTRA[extra || 0] : 1); return s / 24; }
    /** Ohne Personal kostet die Nacht trotzdem etwas, zum Beispiel Licht und Strom. */
    const lamp = (b) => (has(b) && b.hours === 'nacht' && !(b.staff || []).length ? b.base * 0.004 : 0);
    const COMMANDS = {
      hours(w, p, a) {
        const b = mine(w, p, a.id); if (!has(b)) fail('Diese Firma läuft immer.'); if (a.v !== undefined) { if (typeof a.v !== 'string' || !Object.prototype.hasOwnProperty.call(MODES, a.v)) fail('Diese Zeiten gibt es nicht.'); if (a.v === 'normal') delete b.hours; else b.hours = a.v; }
        if (a.extra !== undefined) { if (![0, 1, 2].includes(a.extra)) fail('Diesen Zuschlag gibt es nicht.'); if (a.extra) b.extra = a.extra; else delete b.extra; } w.rev++;
      },
    };
    return { MODES, EXTRA, has, mode, hour, flow, now, price, open, pay, total, lamp, dark, COMMANDS };
  };
});
