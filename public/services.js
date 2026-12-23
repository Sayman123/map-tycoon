/* Dienste für die Stadt: Taxis, eigene Buslinie und Müllabfuhr. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Services = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // cost = ein weiterer Wagen, pay = sein Fahrer pro Minute, does = so viel schafft ein Wagen pro Minute, fare = Geld je Fahrt, Fahrgast oder Tonne
  const KINDS = {
    taxi: { car: 'taxi', one: 'Taxi', many: 'Taxis', what: 'Fahrten', cost: 2600, pay: 9, does: 6, fare: 17, busy: 'Zu viele Anrufe, Leute warten', calm: 'Es könnten mehr Leute anrufen' },
    bus: { car: 'bus', one: 'Bus', many: 'Busse', what: 'Fahrgäste', cost: 8500, pay: 14, does: 62, fare: 2.9, busy: 'Die Busse sind überfüllt', calm: 'Viele Plätze sind noch frei' },
    muell: { car: 'muell', one: 'Müllwagen', many: 'Müllwagen', what: 'Tonnen', cost: 6500, pay: 12, does: 26, fare: 4, busy: 'Es bleibt Müll liegen', calm: 'Alle Tonnen werden geleert' },
  };
  const LINE = { first: 3, per: 2, near: 0.12, far: 1.2, reach: 0.3, cost: 350, pull: 0.12 };
  const NIGHT = [1.5, 1.4, 1.3, 1, 0.8, 0.7, 0.8, 1, 1.1, 0.9, 0.8, 0.8, 0.9, 0.9, 0.8, 0.9, 1, 1.1, 1.1, 1.1, 1.2, 1.3, 1.5, 1.6], DAY = [0.3, 0.2, 0.2, 0.2, 0.4, 0.8, 1.4, 1.8, 1.6, 1.1, 0.9, 1, 1.1, 1.1, 1.1, 1.2, 1.5, 1.7, 1.5, 1.2, 0.9, 0.8, 0.6, 0.5];
  return function (K) {
    const { TYPES, clamp, fail, pay, mine, place, distKm, siteInfo, weather, hour } = K;
    const kind = (b) => KINDS[TYPES[b.type].svc], cars = (b) => b.cars || 1, most = (b) => 1 + b.level * 2, stops = (b) => b.stops || [], room = (b) => LINE.first + b.level * LINE.per;
    const length = (b) => { const l = stops(b); let s = 0; for (let i = 1; i < l.length; i++) s += distKm(l[i - 1], l[i]); return s; };
    /** So viele Leute steigen pro Minute an einer Haltestelle ein. */
    const riders = (pos) => 11.5 * siteInfo(pos).demand;
    /** Wie viele Leute gerade anrufen, einsteigen oder volle Tonnen haben, pro Minute. */
    function wish(w, b, now) {
      const t = TYPES[b.type], h = Math.floor(hour(b.pos, now)); if (t.svc === 'muell') return 24 * clamp(b.demand, 0.2, 2.5);
      if (t.svc === 'taxi') { const s = weather(b.pos, now); return 7.5 * b.demand * NIGHT[h] * (1 + 0.5 * (s && s.rain || 0)); }
      const l = stops(b); return l.length < 2 ? 0 : l.reduce((s, q) => s + riders(q), 0) * DAY[h];
    }
    /** Auf einer langen Linie braucht jeder Bus länger. */
    const pace = (b) => kind(b).does * cars(b) * (TYPES[b.type].svc === 'bus' ? 1 / (0.7 + length(b) / 3) : 1);
    /** Rechnet ein Stück Zeit ab. pw = Personal, pull = Ruf und Lage, share = Anteil neben der Konkurrenz. */
    function serve(w, p, b, m, pw, pull, share, now) {
      const S = kind(b), city = S === KINDS.muell, all = wish(w, b, now) * share * (city ? 1 : pull * Math.pow(b.price, -2)), done = Math.min(all, pace(b) * pw), o = b.svc || (b.svc = { all, done, sum: 0 }), k = 1 - Math.exp(-m / 1.2);
      o.all = +(o.all + (all - o.all) * k).toFixed(3); o.done = +(o.done + (done - o.done) * k).toFixed(3); o.sum = +(o.sum + done * m).toFixed(1);
      b.revNow += done * m * S.fare * (city ? 1 : b.price * Math.sqrt(b.wealth || 1)); if (S === KINDS.bus && stops(b).length < 2) b.why = 'Die Linie fehlt noch. Stell mindestens zwei Haltestellen auf.'; else if (o.all > o.done * 1.25 && o.all - o.done > 0.5) b.why = S.busy + '. Kauf noch einen Wagen.';
      if (city) { const cap = K.capacity(b, 'altstoff'); b.stock.altstoff = Math.min(cap, (b.stock.altstoff || 0) + done * m * 0.5); if (b.mode === 'markt' && b.stock.altstoff > cap * 0.6) { const q = Math.min(b.stock.altstoff - cap * 0.6, done * m); b.stock.altstoff -= q; b.revNow += q * K.sellPrice(b, 'altstoff', now); } }
      return (cars(b) - 1) * S.pay * m;
    }
    /** Läden an einer eigenen Haltestelle bekommen mehr Kunden. */
    let of = null, at = -1, spots = [];
    function lift(w, b) {
      if (of !== w || at !== w.rev) { of = w; at = w.rev; spots = []; for (const x of Object.values(w.buildings)) if (x.stops && x.stops.length > 1 && x.on !== false) for (const q of x.stops) spots.push([x.owner, q]); }
      for (const [o, q] of spots) if (o === b.owner && Math.abs(q[1] - b.pos[1]) < 0.004 && distKm(q, b.pos) < LINE.reach) return 1 + LINE.pull; return 1;
    }
    const service = (w, p, a) => { const b = mine(w, p, a.id); if (!kind(b)) fail('Das geht nur bei Taxis, Bussen und der Müllabfuhr.'); return b; }, bus = (w, p, a) => { const b = service(w, p, a); if (TYPES[b.type].svc !== 'bus') fail('Haltestellen gehören zu einem Busbahnhof.'); return b; };
    function why(b, pos) {
      const l = stops(b); if (l.length >= room(b)) return b.level < 5 ? 'Mehr Haltestellen gehen erst nach dem Ausbau.' : 'Mehr Haltestellen gehen nicht.'; if (!siteInfo(pos).land) return 'Hier ist Wasser.';
      const from = l.length ? l[l.length - 1] : b.pos, d = distKm(from, pos); if (d > LINE.far * (l.length ? 1 : 2)) return 'Das ist zu weit von der letzten Haltestelle.'; if (l.some((q) => distKm(q, pos) < LINE.near)) return 'Zu nah an einer anderen Haltestelle.'; return '';
    }
    const COMMANDS = {
      buyCar(w, p, a) { const b = service(w, p, a); if (cars(b) >= most(b)) fail(b.level < 5 ? 'Hier ist kein Platz mehr. Bau zuerst aus.' : 'Mehr Wagen passen hier nicht hin.'); pay(p, kind(b).cost); b.cars = cars(b) + 1; w.rev++; },
      sellCar(w, p, a) { const b = service(w, p, a); if (cars(b) < 2) fail('Einen Wagen brauchst du mindestens.'); b.cars--; const sum = kind(b).cost / 2; p.cash += sum; w.rev++; return { sum }; },
      busStop(w, p, a) { const b = bus(w, p, a), pos = place(a.pos), no = why(b, pos); if (no) fail(no); pay(p, LINE.cost); (b.stops = b.stops || []).push([+pos[0].toFixed(6), +pos[1].toFixed(6)]); w.rev++; return { n: b.stops.length }; },
      dropStop(w, p, a) { const b = bus(w, p, a); if (!stops(b).length) fail('Hier gibt es noch keine Haltestelle.'); if (a.all === true) delete b.stops; else { b.stops.pop(); if (!b.stops.length) delete b.stops; } w.rev++; },
    };
    return { KINDS, LINE, kind, cars, most, stops, room, length, riders, wish, pace, serve, lift, why, COMMANDS };
  };
});
