/* Großkunden: Schulen, Hotels und andere schließen Lieferverträge ab. Wer zu spät kommt, zahlt Strafe. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Clients = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KINDS = {
    schule: { name: 'Schule', icon: 'graduation-cap', color: '#2f75b8', names: ['Goetheschule', 'Schule am Park', 'Waldschule', 'Seeschule'], goods: ['milch', 'lebensmittel', 'wasser'], says: 'Die Kinder brauchen jeden Tag etwas zu essen.' },
    hotel: { name: 'Hotel', icon: 'hotel', color: '#8a5cc2', names: ['Hotel Adler', 'Grand Hotel', 'Hotel Seeblick', 'Parkhotel'], goods: ['lebensmittel', 'wasser', 'eis'], says: 'Unsere Gäste erwarten ein volles Buffet.' },
    klinik: { name: 'Krankenhaus', icon: 'stethoscope', color: '#c23b4e', names: ['Klinik Nord', 'Stadtkrankenhaus', 'Klinikum am Ring', 'Kinderklinik'], goods: ['wasser', 'lebensmittel', 'stoff'], says: 'Bei uns darf nie etwas fehlen.', fine: 1.4 },
    bau: { name: 'Baufirma', icon: 'hammer', color: '#b86a10', names: ['Bau Krüger', 'Brückenbau Ost', 'Stein und Söhne', 'Hochbau Meier'], goods: ['holz', 'stahl', 'stoff'], says: 'Ohne Material steht die Baustelle still.' },
    sport: { name: 'Sportverein', icon: 'goal', color: '#1f8a5b', names: ['SV Blitz', 'Turnverein 1890', 'FC Morgenrot', 'Laufclub Mitte'], goods: ['sneaker', 'wasser', 'stoff'], says: 'Neue Saison, neue Ausrüstung.' },
    buero: { name: 'Bürohaus', icon: 'building-2', color: '#3b6f86', names: ['Agentur Funke', 'Versicherung Anker', 'Studio Sieben', 'Kanzlei Berg'], goods: ['moebel', 'wasser', 'lebensmittel'], says: 'Wir wachsen und richten neue Räume ein.' },
    fuhr: { name: 'Verkehrsbetrieb', icon: 'fuel', color: '#7a6a2c', names: ['Stadtbus', 'Taxizentrale', 'Fahrschule Blinker', 'Müllers Reisen'], goods: ['kraftstoff', 'autos', 'stahl'], says: 'Unsere Wagen müssen rollen.' },
  };
  const RANK = 2, MIN = 60000, REACH = 400;
  return function (K) {
    const { TYPES, GOODS, clamp, distKm, owned, id, fail, note, eur, has, capacity, handles, city, V } = K, any = (w, l) => l[Math.floor(w.rnd() * l.length)];
    const most = (p) => 1 + Math.floor((p.rank || 0) / 2), live = (p) => (p.clients || []).filter((c) => c.on), neat = (n) => { const k = n >= 1000 ? 100 : n >= 200 ? 20 : n >= 40 ? 5 : 1; return Math.max(1, Math.round(n / k) * k); };
    const worth = (load) => { let s = 0; for (const g in load) s += load[g] * GOODS[g].price; return s; };
    /** Was eine pünktliche Lieferung bringt, und was es kostet, wenn alles fehlt. */
    const pays = (c) => worth(c.goods) * c.pay, fine = (c) => worth(c.goods) * 0.4 * (KINDS[c.k].fine || 1);
    const lacks = (c) => { const o = {}; for (const g in c.goods) { const n = Math.ceil(c.goods[g] - (c.have[g] || 0) - (c.way[g] || 0) - 1e-6); if (n > 0) o[g] = n; } return o; };
    /** Ein neuer Kunde meldet sich. Er fragt nur nach Waren, mit denen man schon zu tun hat. */
    function invent(w, p) {
      const l = owned(w, p.id), cap = {}; for (const b of l) for (const g in GOODS) if (g !== 'strom' && handles(b, g)) cap[g] = (cap[g] || 0) + capacity(b, g); const have = new Set(p.clients.map((c) => c.name));
      const list = Object.keys(KINDS).filter((k) => KINDS[k].goods.some((g) => cap[g])); if (!list.length) return null; const k = any(w, list), T = KINDS[k], free = T.names.filter((n) => !have.has(n)); if (!free.length) return null;
      const gs = T.goods.filter((g) => cap[g]).slice(0, 2), goods = {}, home = any(w, l.filter((b) => gs.some((g) => handles(b, g)))); for (const g of gs) goods[g] = neat(Math.min(cap[g], (300 + 250 * p.rank) * 25 / GOODS[g].price) * (0.2 + w.rnd() * 0.25) / gs.length);
      const a = w.rnd() * 6.283, r = 0.35 + w.rnd() * 0.9, pos = [+(home.pos[0] + Math.cos(a) * r / (111.3 * Math.cos(home.pos[1] * Math.PI / 180))).toFixed(6), +(home.pos[1] + Math.sin(a) * r / 110.6).toFixed(6)];
      const c = { id: id(w, 'k'), k, name: any(w, free), city: home.city || '', pos, goods, every: 6 + Math.floor(w.rnd() * 5), rounds: 4 + Math.floor(w.rnd() * 4), pay: +(1.2 + w.rnd() * 0.3).toFixed(2), have: {}, way: {}, log: [], until: w.now + 8 * MIN }; p.clients.push(c); return c;
    }
    /** Schickt Ware zum Kunden. Der eigene Betrieb mit dem größten passenden Vorrat liefert, am liebsten mit eigenem Fahrzeug. */
    function send(w, p, c, alone) {
      const need = lacks(c); if (!Object.keys(need).length) return null; let best = null, top = 0, load = null;
      for (const b of owned(w, p.id)) {
        if (alone && !K.runs(b)) continue; const km = distKm(b.pos, c.pos); if (km > REACH) continue; const l = {}; for (const g in need) { const q = Math.floor(Math.min(need[g], (b.stock[g] || 0) * (alone && TYPES[b.type].sell ? 0.6 : 1))); if (q >= 1) l[g] = q; }
        const v = worth(l) * (TYPES[b.type].sell ? 0.7 : 1) / (1 + km / 60); if (v > top) { top = v; best = b; load = l; }
      }
      if (!best || (alone && worth(load) < worth(need) * 0.25)) return null; const km = distKm(best.pos, c.pos), car = V.pick(p, load, w.now); if (car) load = V.fit(load, car); const cost = car ? (1 + km * 2) * V.fuel(car, V.yards(owned(w, p.id)).length > 0) : 8 + km * 6; if (p.cash < cost) { if (alone) return null; fail('Für die Fahrt fehlen dir ' + eur(Math.ceil(cost - p.cash)) + '.'); }
      p.cash -= cost; K.spend(p, best, cost, 'ware'); for (const g in load) { best.stock[g] -= load[g]; c.way[g] = (c.way[g] || 0) + load[g]; } const [g0, n0] = Object.entries(load)[0], s = K.ship(w, p.id, g0, n0, best.pos, { id: c.id, pos: c.pos }, c.name); s.load = load; s.client = c.id; if (car) { s.t1 = s.t0 + Math.round((s.t1 - s.t0) / V.speed(car)); s.own = car.id; s.car = car.k || 'lkw'; V.trip(car, km); car.until = s.t1 + (s.t1 - s.t0); } return s;
    }
    function arrive(w, s) {
      const p = w.players[s.owner], c = p && (p.clients || []).find((x) => x.id === s.client && x.on), load = s.load || { [s.good]: s.qty }; if (!p) return; if (!c) { const v = worth(load) * 0.5; p.cash += v; K.earn(p, null, v, 'gross'); return; }
      for (const g in load) { c.have[g] = (c.have[g] || 0) + load[g]; c.way[g] = Math.max(0, (c.way[g] || 0) - load[g]); if (c.way[g] < 1e-6) delete c.way[g]; } if (!c.got && ready(c)) settle(w, p, c);
    }
    const ready = (c) => Object.keys(c.goods).every((g) => (c.have[g] || 0) >= c.goods[g] - 1e-6);
    /** Rechnet eine Lieferung ab: alles da heißt Geld, sonst Strafe für das, was fehlt. */
    function settle(w, p, c) {
      if (ready(c)) { const v = pays(c); p.cash += v; p.earned += v; K.earn(p, null, v, 'gross'); c.got = 1; c.log.push(1); p.fame = clamp((p.fame || 0) + 0.8, 0, 100); note(w, p.id, c.name + ' ist zufrieden und zahlt ' + eur(Math.round(v)) + '.', 'geld'); if (c.log.length >= c.rounds) finish(w, p, c); return; }
      let part = 0, all = 0; for (const g in c.goods) { const v = c.goods[g] * GOODS[g].price; all += v; part += Math.min(c.have[g] || 0, c.goods[g]) * GOODS[g].price; } part /= all; const v = pays(c) * part, f = Math.min(p.cash + v, fine(c) * (1 - part)); p.cash += v - f; p.earned += v; if (v) K.earn(p, null, v, 'gross'); K.spend(p, null, f, 'strafe'); c.log.push(0); p.fame = clamp((p.fame || 0) - 2, 0, 100);
      note(w, p.id, c.name + ' hat zu wenig bekommen. Das kostet dich ' + eur(Math.round(f)) + ' Strafe.', 'fehler'); if (c.log.slice(-2).join('') === '00') { p.clients = p.clients.filter((x) => x !== c); w.rev++; note(w, p.id, c.name + ' hat den Vertrag gekündigt.', 'fehler'); } else if (c.log.length >= c.rounds) finish(w, p, c);
    }
    function finish(w, p, c) {
      const good = c.log.filter(Boolean).length / c.log.length, bonus = good === 1 ? Math.round(pays(c) * 1.5) : 0; if (bonus) { p.cash += bonus; p.earned += bonus; K.earn(p, null, bonus, 'gross'); } p.contracts = (p.contracts || 0) + 1; c.on = 0; c.until = w.now + 6 * MIN; c.again = (c.again || 0) + (good === 1 ? 1 : 0); c.pay = +Math.min(1.9, c.pay + (good === 1 ? 0.07 : 0)).toFixed(2); c.have = {}; c.way = {}; c.log = []; delete c.got; w.rev++;
      note(w, p.id, 'Vertrag mit ' + c.name + ' erfüllt' + (bonus ? '! Dafür gibt es ' + eur(bonus) + ' Bonus' : '') + '. Du kannst ihn verlängern.', 'ziel');
    }
    let beat = 0;
    function step(w, m) {
      beat += m; if (beat < 0.04) return; beat = 0;
      for (const pid in w.players) {
        const p = w.players[pid]; p.clients = p.clients || []; if ((p.rank || 0) < RANK || p.starter) continue;
        for (const c of p.clients.slice()) {
          if (!c.on) { if (c.until <= w.now) p.clients = p.clients.filter((x) => x !== c); continue; }
          if (c.next <= w.now) { if (!c.got) settle(w, p, c); if (!c.on || !p.clients.includes(c)) continue; for (const g in c.goods) c.have[g] = Math.max(0, (c.have[g] || 0) - c.goods[g]); delete c.got; c.next += c.every * MIN; }
          if (!c.got && !c.hand && (c.tryAt || 0) <= w.now) { c.tryAt = w.now + 15000; send(w, p, c, true); }
        }
        if (w.now >= (p.clientAt || 0)) { const first = !p.clientAt; p.clientAt = w.now + (2.5 + w.rnd() * 3) * MIN; if (p.clients.filter((c) => !c.on).length < 3) { const c = invent(w, p); if (c && first) note(w, pid, 'Der erste Großkunde fragt an: ' + c.name + '. Schau unter Aufträge nach.', 'ziel'); } }
      }
    }
    const find = (p, a) => (p.clients || []).find((c) => c.id === a.id) || fail('Diesen Kunden gibt es nicht mehr.');
    const COMMANDS = {
      signClient(w, p, a) { const c = find(p, a); if (c.on) fail('Der Vertrag läuft schon.'); if (live(p).length >= most(p)) fail('Mehr als ' + most(p) + ' Verträge gleichzeitig schaffst du mit deinem Rang nicht.'); c.on = 1; c.log = []; c.have = {}; c.way = {}; c.next = w.now + (c.every + 2) * MIN; w.rev++; },
      dropClient(w, p, a) { const c = find(p, a), f = c.on ? Math.min(p.cash, fine(c)) : 0; if (f) { p.cash -= f; K.spend(p, null, f, 'strafe'); p.fame = clamp((p.fame || 0) - 2, 0, 100); } p.clients = p.clients.filter((x) => x !== c); w.rev++; return { fine: f }; },
      sendClient(w, p, a) { const c = find(p, a); if (!c.on) fail('Unterschreib zuerst den Vertrag.'); if (c.got) fail('Für diese Runde ist schon alles da.'); if (!Object.keys(lacks(c)).length) fail('Alles Nötige ist schon unterwegs.'); const s = send(w, p, c); if (!s) fail('Du hast davon gerade nichts auf Lager.'); return { ship: s.id, load: s.load }; },
      handClient(w, p, a) { const c = find(p, a); if (a.hand) c.hand = 1; else delete c.hand; },
      /** Die Karte sucht dem Kunden ein echtes Haus in der Nähe. */
      clientSpot(w, p, a) { const c = find(p, a), q = K.place(a.pos); if (c.set) fail('Der Kunde hat schon ein Haus.'); if (distKm(q, c.pos) > 1.5) fail('Das ist zu weit weg.'); c.pos = q; c.set = 1; w.rev++; },
    };
    /** Vorräte in Reichweite, damit man vor dem Unterschreiben weiß, ob es reicht. */
    const stock = (w, p) => { const o = {}; for (const c of p.clients || []) { const s = o[c.id] = {}; for (const g in c.goods) s[g] = Math.floor(owned(w, p.id).reduce((n, b) => n + (distKm(b.pos, c.pos) <= REACH ? b.stock[g] || 0 : 0), 0)); } return o; };
    return { KINDS, RANK, most, pays, fine, lacks, live, invent, step, arrive, stock, COMMANDS };
  };
});
