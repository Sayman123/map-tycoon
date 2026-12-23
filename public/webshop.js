/* Onlineshop: Kunden bestellen im Internet, Lieferwagen bringen die Pakete vom Paketzentrum nach Hause. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Webshop = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // want = so viele bestellen, fee = Versandkosten je Paket (minus: zahlst du), pace = so viele Pakete schafft ein Wagen
  const SHIP = {
    gratis: { name: 'Gratis', icon: 'gift', want: 1.3, fee: -1.5, pace: 1, text: 'Der Versand ist umsonst. Viel mehr Leute bestellen, dafür zahlst du 1,50 € je Paket.' },
    normal: { name: 'Normal', icon: 'package', want: 1, fee: 2.5, pace: 1, text: 'Kunden zahlen 2,50 € Versand. Das Paket kommt am nächsten Tag.' },
    express: { name: 'Express', icon: 'rocket', want: 0.9, fee: 9, pace: 0.55, text: 'Kunden zahlen 9 € und bekommen alles sofort. Deine Wagen schaffen aber nur halb so viele Pakete.' },
  };
  const VAN = { cost: 1900, pay: 6, pace: 13 }, PACK = { lebensmittel: 6, stoff: 2, sneaker: 1, moebel: 1 };
  return function (K) {
    const { TYPES, clamp, staffFactor, fail, pay, mine } = K;
    const vans = (b) => b.vans || 1, most = (b) => 2 + b.level * 2, ship = (b) => SHIP[b.ship] || SHIP.normal;
    const pace = (b) => vans(b) * VAN.pace * ship(b).pace * Math.min(1.2, staffFactor(b));
    /** Wie viel mehr oder weniger bestellt wird, weil Pakete zu spät kommen. */
    const trust = (b) => { const o = b.web; return o && o.all > 0.1 ? clamp(0.55 + 0.45 * o.sent / o.all, 0.55, 1) : 1; };
    /** Welcher Teil der Bestellungen heute noch ausgeliefert wird. want = Stück je Ware in dieser Zeit. */
    function serve(p, b, want, m) {
      let n = 0; for (const g in want) n += want[g] / (PACK[g] || 1); const part = n > 0 ? Math.min(1, pace(b) * m / n) : 1, sent = n * part, o = b.web || (b.web = { all: n / m, sent: sent / m, sum: 0 }), k = 1 - Math.exp(-m / 1.5);
      o.all = +(o.all + (n / m - o.all) * k).toFixed(3); o.sent = +(o.sent + (sent / m - o.sent) * k).toFixed(3); o.sum = +(o.sum + sent).toFixed(2); p.parcels = +((p.parcels || 0) + sent).toFixed(2);
      return { part, fees: sent * ship(b).fee, wages: (vans(b) - 1) * VAN.pay * m };
    }
    const centre = (w, p, a) => { const b = mine(w, p, a.id); if (!TYPES[b.type].web) fail('Das geht nur in einem Paketzentrum.'); return b; };
    const COMMANDS = {
      buyVan(w, p, a) { const b = centre(w, p, a); if (vans(b) >= most(b)) fail(b.level < 5 ? 'Hier ist kein Platz mehr. Bau das Paketzentrum aus.' : 'Mehr Lieferwagen passen hier nicht hin.'); pay(p, VAN.cost); b.vans = vans(b) + 1; w.rev++; },
      sellVan(w, p, a) { const b = centre(w, p, a); if (vans(b) < 2) fail('Einen Lieferwagen brauchst du mindestens.'); b.vans--; const sum = VAN.cost / 2; p.cash += sum; w.rev++; return { sum }; },
      shipping(w, p, a) { const b = centre(w, p, a); if (typeof a.v !== 'string' || !Object.prototype.hasOwnProperty.call(SHIP, a.v)) fail('Diesen Versand gibt es nicht.'); b.ship = a.v; },
    };
    return { SHIP, VAN, vans, most, ship, pace, trust, serve, COMMANDS };
  };
});
