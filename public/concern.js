/* Konzern: Karriere mit Rängen, Rivalen und die eigene Marke. Gehört zu den Spielregeln in engine.js und läuft im Server wie im Browser. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Concern = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function (K) {
    const { TYPES, UNITS, NPC, clamp, distKm, owned, value, netWorth, note, eur, id, fail, pay, clean, hash } = K, MIN = 60000;

    // ---------- Karriere ----------
    // worth = Vermögen, firms = eigene Firmen, dazu weitere Bedingungen. open = was dieser Rang freischaltet
    const RANKS = [
      { name: 'Straßenverkäufer', worth: 0, firms: 0, open: ['eiswagen', 'materialstand', 'brunnen'] },
      { name: 'Kleinunternehmer', worth: 4000, firms: 2, reward: 300, open: ['kiosk', 'stromspeicher', 'solar', 'wind1', 'mietshaus', 'bauernhof', 'milchhof', 'tankstelle', 'haltestelle', 'spielplatz'] },
      { name: 'Ladenbesitzer', worth: 10000, firms: 3, reward: 800, open: ['sneakerladen', 'baumarkt', 'eisfabrik', 'wasserwerk', 'forst', 'lager', 'solar2', 'zentrale', 'restaurant', 'festplatz', 'biogas', 'park', 'betriebshof', 'taxizentrale'] },
      { name: 'Geschäftsführer', worth: 35000, firms: 5, reward: 2500, open: ['supermarkt', 'moebelhaus', 'lebensmittelfabrik', 'weberei', 'mine', 'baumwollfeld', 'kautschukplantage', 'ladepark', 'wind', 'kino', 'hotel', 'wasserkraft', 'schule', 'paketzentrum', 'muellabfuhr', 'busbahnhof', 'recyclinghof'] },
      { name: 'Fabrikant', worth: 120000, firms: 8, factories: 1, reward: 8000, open: ['stahlwerk', 'sneakerfabrik', 'moebelfabrik', 'solar3', 'wind3', 'hafen', 'autohaus', 'autofabrik', 'riesenrad', 'gaskraft', 'wohnturm'] },
      { name: 'Großunternehmer', worth: 400000, firms: 12, fame: 30, reward: 25000, open: ['flughafen', 'freizeitpark', 'opernhaus', 'solarturm', 'bueroturm'], text: 'Du kannst ganze Rivalen übernehmen.' },
      { name: 'Konzernchef', worth: 1.5e6, firms: 16, lands: 3, reward: 90000, open: ['stadion', 'statue'], text: 'Fernsehwerbung für deine Marke auf der ganzen Welt.' },
      { name: 'Marktführer', worth: 6e6, firms: 22, lands: 5, reward: 300000, open: ['himmelsturm'], text: 'Niemand in deinem Land kommt an dir vorbei.' },
      { name: 'Weltkonzern', worth: 2e7, firms: 30, lands: 8, bought: 1, reward: 1e6, open: ['glaspyramide'], text: 'Mehr geht nicht. Oder doch?' },
    ];
    const FROM = {}; RANKS.forEach((r, i) => r.open.forEach((k) => { FROM[k] = i; }));
    /** Ab welchem Rang es dieses Gebäude oder diese Anlage gibt. */
    const rankFor = (k) => FROM[k] || 0;
    /** Bedingungen des nächsten Rangs: [Text, erreicht, nötig, Geld?]. */
    function steps(w, p, rank) {
      const R = RANKS[rank]; if (!R) return []; const l = owned(w, p.id), out = [['Vermögen', netWorth(w, p.id), R.worth, 1], ['Firmen', l.length, R.firms]];
      if (R.factories) out.push(['Fabriken', l.filter((b) => TYPES[b.type].group === 'Fabriken').length, R.factories]);
      if (R.fame) out.push(['Bekanntheit in %', Math.floor(p.fame || 0), R.fame]);
      if (R.lands) out.push(['Länder', new Set(l.map((b) => b.country)).size, R.lands]);
      if (R.bought) out.push(['Übernommene Rivalen', Object.values(w.rivals).filter((r) => r.by === p.id).length, R.bought]);
      return out;
    }
    const reached = (w, p, rank) => RANKS[rank] && steps(w, p, rank).every(([, a, b]) => a >= b);
    /** Wer schon länger spielt, behält, was die eigenen Firmen brauchen, und startet auf dem passenden Rang. */
    function settleIn(w, p) {
      p.rank = 0; p.fame = 0; p.logo = p.logo || 'store'; p.ads = []; while (reached(w, p, p.rank + 1)) p.rank++;
      p.extra = [...new Set(owned(w, p.id).flatMap((b) => [b.type, ...(b.units || []).map((u) => u[0])]))].filter((k) => rankFor(k) > p.rank);
    }
    const allowed = (p, k) => rankFor(k) <= (p.rank || 0) || (p.extra || []).includes(k);
    function need(p, k) { if (!allowed(p, k)) fail((TYPES[k] || UNITS[k]).name + ' gibt es erst ab dem Rang ' + RANKS[rankFor(k)].name + '.'); }

    // ---------- Marke ----------
    const LOGOS = ['store', 'star', 'crown', 'rocket', 'heart', 'flame', 'leaf', 'gem', 'zap', 'sun', 'anchor', 'paw-print', 'cat', 'dog', 'panda', 'bird', 'fish', 'turtle', 'squirrel', 'apple', 'cherry', 'coffee', 'clover', 'feather', 'origami', 'ghost', 'shield', 'mountain', 'globe', 'orbit', 'hexagon', 'infinity'];
    // share = Preis als Anteil am Vermögen, pull = so viel mehr Kunden, fame = Bekanntheit, km = Umkreis
    const ADS = {
      flyer: { name: 'Flyer', icon: 'newspaper', rank: 0, cost: 120, share: 0.012, min: 6, pull: 0.15, fame: 3, km: 5, text: 'Verteilt in der Nachbarschaft.' },
      plakat: { name: 'Plakate', icon: 'megaphone', rank: 2, cost: 700, share: 0.02, min: 10, pull: 0.25, fame: 7, km: 30, text: 'In der ganzen Stadt zu sehen.' },
      radio: { name: 'Radio', icon: 'radio', rank: 4, cost: 4000, share: 0.025, min: 12, pull: 0.25, fame: 10, km: 400, text: 'Läuft im ganzen Land.' },
      tv: { name: 'Fernsehen', icon: 'tv', rank: 6, cost: 30000, share: 0.03, min: 15, pull: 0.35, fame: 18, km: 0, text: 'Auf allen Kontinenten.' },
    };
    const adCost = (w, p, k) => Math.round(Math.max(ADS[k].cost, netWorth(w, p.id) * ADS[k].share) / 10) * 10;
    const floorFame = (p) => (p.rank || 0) * 4;
    /** Bekannte Marken und laufende Werbung bringen mehr Kunden. */
    function pull(w, p, b) {
      let f = 1 + (p.fame || 0) * 0.004;
      for (const a of p.ads || []) if (a.until > w.now && (!a.km || distKm(a.pos, b.pos) <= a.km)) f += a.pull;
      return f;
    }

    // ---------- Rivalen ----------
    const RIVALS = {
      r1: { name: 'Frostkönig', color: '#2f7fd6', logo: 'snowflake', from: 1, types: ['kiosk'], bite: 1, text: 'Will der Einzige sein, der hier Eis verkauft, und ist dafür gern billiger als du.' },
      r2: { name: 'Nordmarkt', color: '#5b3fa0', logo: 'shopping-cart', from: 2, types: ['supermarkt', 'kiosk'], bite: 0.8, text: 'Eine Kette mit viel Geld. Baut lieber eine Filiale zu viel als eine zu wenig.' },
      r3: { name: 'Sprintwerk', color: '#1d1f26', logo: 'flame', from: 2, types: ['sneakerladen'], bite: 0.4, text: 'Setzt auf teure Sneaker und große Schaufenster.' },
      r4: { name: 'Holz und Hammer', color: '#b86a10', logo: 'hammer', from: 2, types: ['baumarkt'], bite: 0.7, text: 'Bodenständig, zäh und immer mit Rabatt.' },
      r5: { name: 'Wohnfabrik', color: '#0c8073', logo: 'sofa', from: 3, types: ['moebelhaus'], bite: 0.6, text: 'Möbel für alle, am liebsten direkt neben dir.' },
      r6: { name: 'Goldberg Gruppe', color: '#a8821a', logo: 'crown', from: 4, types: ['supermarkt', 'moebelhaus', 'sneakerladen', 'baumarkt'], bite: 1, text: 'Kauft, was glänzt. Dein gefährlichster Gegner.' },
    };
    const isRival = (owner) => Object.prototype.hasOwnProperty.call(RIVALS, owner);
    const branches = (w, rid) => owned(w, rid);
    const branchPrice = (b) => Math.round(value(b) * 1.5);
    const rivalPrice = (w, rid) => Math.round(branches(w, rid).reduce((s, b) => s + value(b), 0) * 1.7 + 60000 * RIVALS[rid].from);
    const goodsOf = (type) => Object.keys(TYPES[type].sell || {});
    const cell = (pos, dx, dy) => (Math.floor(pos[0] * 20) + dx) + ',' + (Math.floor(pos[1] * 20) + dy);
    /** Wie stark jede Filiale der Rivalen in ihrer Umgebung um Kunden wirbt. Wird in jedem Zeitschritt neu gelesen. */
    function field(w) {
      const m = new Map(); for (const rid in RIVALS) for (const b of branches(w, rid)) for (const g of goodsOf(b.type)) { const k = g + cell(b.pos, 0, 0); m.set(k, (m.get(k) || 0) + strength(b)); }
      return m;
    }
    const strength = (b) => (0.85 + b.level * 0.15) * Math.pow(b.price, -1.5);
    const mineStrength = (w, p, b) => pull(w, p, b) * Math.pow(b.price, -1.5);
    /** Druck der Rivalen auf diese Firma. 0 = keiner da. Wer billiger und bekannter ist, spürt weniger. */
    function pressure(F, w, p, b, g) { if (!F.size) return 0; let n = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) n += F.get(g + cell(b.pos, x, y)) || 0; return n ? n * 0.45 / mineStrength(w, p, b) : 0; }
    const shopsOf = (w, p) => owned(w, p.id).filter((b) => TYPES[b.type].sell);
    const close = (a, b) => Math.abs(a.pos[1] - b.pos[1]) < 0.05 && distKm(a.pos, b.pos) < 4;

    function plan(w, p) {
      const shops = shopsOf(w, p); if (!p.rank || !shops.length || p.plan) return;
      let n = 0; const all = Object.keys(RIVALS).flatMap((rid) => branches(w, rid)); for (const b of all) if (shops.some((s) => close(s, b))) n++;
      if (n >= Math.min(12, p.rank * 2) || all.length >= 60) return;
      const s = shops[Math.floor(w.rnd() * shops.length)], goods = goodsOf(s.type), l = [];
      for (const rid in RIVALS) { const R = RIVALS[rid]; if (R.from > p.rank || w.rivals[rid]) continue; for (const t of R.types) if (goodsOf(t).some((g) => goods.includes(g))) l.push([rid, t]); }
      if (!l.length) return; const [rival, type] = l[Math.floor(w.rnd() * l.length)]; p.plan = { id: id(w, 'z'), rival, type, near: s.pos, shop: s.id, t: w.now };
    }
    /** Jede Minute: Rivalen passen Preise an, bauen aus, geben auf oder planen eine neue Filiale. */
    function think(w) {
      const players = Object.values(w.players);
      for (const rid in RIVALS) for (const b of branches(w, rid).slice()) {
        const goods = goodsOf(b.type); let best = 0, sum = 0, n = 0, who = null, top = 0;
        for (const p of players) for (const s of shopsOf(w, p)) if (close(s, b) && goodsOf(s.type).some((g) => goods.includes(g))) { const k = mineStrength(w, p, s); sum += s.price; n++; if (k > best) { best = k; who = p; } top = Math.max(top, p.rank || 0); }
        if (!n) { b.price += (1 - b.price) * 0.3; b.weak = 0; continue; }
        const want = clamp(sum / n * (1 - 0.13 * RIVALS[rid].bite), 0.75, 1.3); b.price = +(b.price + (want - b.price) * 0.35).toFixed(3);
        if (K.leads(w, rid)) { b.price = +(b.price + (1.05 - b.price) * 0.5).toFixed(3); b.weak = 0; continue; } if (best > strength(b) * 1.5) b.weak = (b.weak || 0) + 1; else b.weak = Math.max(0, (b.weak || 0) - 1);
        if (b.weak >= 12) { note(w, who.id, RIVALS[rid].name + ' gibt auf und schließt ' + b.name + '. Die Kunden kommen jetzt zu dir.', 'ziel'); who.fame = Math.min(100, (who.fame || 0) + 2); K.remove(w, b); continue; }
        if (b.level < Math.min(5, 1 + Math.floor(top / 2)) && w.rnd() < 0.02) { b.level++; w.rev++; }
      }
      for (const p of players) { if (p.plan && w.now - p.plan.t > 20 * MIN) delete p.plan; if (w.rnd() < 0.4) plan(w, p); }
    }

    function step(w, m) {
      for (const pid in w.players) {
        const p = w.players[pid]; if (p.rank === undefined) settleIn(w, p);
        const low = floorFame(p); p.fame = p.fame > low ? Math.max(low, p.fame - 0.12 * m) : Math.min(low, p.fame + 0.5 * m);
        if (p.ads.length && p.ads.some((a) => a.until <= w.now)) p.ads = p.ads.filter((a) => a.until > w.now);
        if (reached(w, p, p.rank + 1)) { const R = RANKS[++p.rank]; p.cash += R.reward; note(w, pid, 'Aufstieg: Du bist jetzt ' + R.name + '. Bonus: ' + eur(R.reward), 'rang'); }
      }
      if (w.now >= (w.rivalAt || 0)) { w.rivalAt = w.now + MIN; think(w); }
    }

    const COMMANDS = {
      brand(w, p, a) {
        const name = a.name === undefined ? p.name : clean(a.name, 20); if (name.length < 2) fail('Dein Firmenname braucht mindestens 2 Zeichen.');
        if (Object.values(w.players).some((q) => q !== p && q.name.toLowerCase() === name.toLowerCase()) || Object.values(RIVALS).some((r) => r.name.toLowerCase() === name.toLowerCase())) fail('Diesen Namen gibt es schon.');
        if (a.color !== undefined && !/^#[0-9a-f]{6}$/i.test(a.color)) fail('Bitte wähle eine Farbe.'); if (a.logo !== undefined && !LOGOS.includes(a.logo)) fail('Bitte wähle ein Logo.');
        p.name = name; if (a.color) p.color = a.color; if (a.logo) p.logo = a.logo; w.rev++;
      },
      advert(w, p, a) {
        const A = Object.prototype.hasOwnProperty.call(ADS, a.k) && ADS[a.k]; if (!A) fail('Diese Werbung gibt es nicht.'); if (p.rank < A.rank) fail(A.name + ' gibt es erst ab dem Rang ' + RANKS[A.rank].name + '.');
        const b = A.km ? K.mine(w, p, a.id) : null; if (p.ads.some((x) => x.k === a.k && x.until > w.now && (!x.km || distKm(x.pos, b.pos) < x.km))) fail('Diese Werbung läuft hier schon.');
        pay(p, adCost(w, p, a.k)); p.ads.push({ k: a.k, until: w.now + A.min * MIN, pull: A.pull, km: A.km, pos: b ? b.pos : null, city: b ? b.city : '' }); p.fame = Math.min(100, p.fame + A.fame);
      },
      /** Die Karte hat für eine geplante Filiale ein echtes Geschäftshaus gefunden. */
      rivalSpot(w, p, a) {
        const q = p.plan; if (!q || q.id !== a.id) fail('Diese Filiale ist nicht mehr geplant.'); if (a.none) { delete p.plan; return {}; }
        const pos = K.place(a.pos), site = K.landSite(pos), h = K.getHouse(w, a.house, pos); if (distKm(pos, q.near) > 3) fail('Das ist zu weit weg.'); if (h.used || h.buyer || h.kind !== 'gewerbe') fail('Dieses Haus ist nicht frei.');
        const R = RIVALS[q.rival], b = K.addBuilding(w, q.rival, q.type, h.pos, site, { size: h.size, house: { ring: h.ring, height: h.height }, houseId: h.id, name: R.name + (site.city ? ' ' + site.city : '') }); b.level = Math.min(3, 1 + Math.floor(p.rank / 3)); b.price = 0.95;
        h.used = b.id; K.keep(w, h); delete p.plan; note(w, p.id, R.name + ' eröffnet in deiner Nähe: ' + TYPES[q.type].name + (site.city ? ' in ' + site.city : '') + '.', 'rivale'); return { id: b.id };
      },
      buyBranch(w, p, a) {
        const b = Object.prototype.hasOwnProperty.call(w.buildings, a.id) && w.buildings[a.id]; if (!b || !isRival(b.owner)) fail('Diese Filiale gibt es nicht mehr.');
        if (p.rank < 2) fail('Filialen aufkaufen kannst du ab dem Rang ' + RANKS[2].name + '.'); if (owned(w, p.id).length >= 150) fail('Mehr als 150 Firmen gehen nicht.');
        pay(p, branchPrice(b)); K.take(w, p, b); rename(b);
      },
      takeOver(w, p, a) {
        if (!isRival(a.id) || w.rivals[a.id]) fail('Diese Firma gibt es nicht mehr.'); if (p.rank < 5) fail('Ganze Firmen übernehmen kannst du ab dem Rang ' + RANKS[5].name + '.');
        const l = branches(w, a.id).slice(); if (l.length < 2) fail('Diese Firma ist hier noch zu klein für eine Übernahme.'); if (owned(w, p.id).length + l.length > 150) fail('Mehr als 150 Firmen gehen nicht.');
        pay(p, takePrice(w, p, a.id)); return { n: swallow(w, p, a.id) };
      },
    };
    /** Wer schon Anteile hat, zahlt bei der Übernahme nur noch den Rest. */
    const takePrice = (w, p, rid) => Math.round(rivalPrice(w, rid) * (1 - ((p.shares && p.shares[rid]) || 0) / 100));
    function swallow(w, p, rid) {
      const l = branches(w, rid).slice(); for (const b of l) { K.take(w, p, b); rename(b); } K.closed(w, rid, p); w.rivals[rid] = { by: p.id, t: w.now }; p.fame = Math.min(100, p.fame + 15); w.rev++;
      for (const q of Object.values(w.players)) { if (q.plan && q.plan.rival === rid) delete q.plan; note(w, q.id, p.name + ' hat ' + RIVALS[rid].name + ' übernommen!', 'ziel'); } return l.length;
    }
    const rename = (b) => { b.name = TYPES[b.type].name + (b.city ? ' ' + b.city : ''); b.price = 1; delete b.weak; };
    /** Rivalen als Mitspieler für Karte und Liste. */
    const cast = (w) => Object.entries(RIVALS).filter(([rid]) => branches(w, rid).length).map(([rid, r]) => ({ id: rid, name: r.name, color: r.color, logo: r.logo, npc: true }));
    function view(w, p) {
      return { steps: steps(w, p, (p.rank || 0) + 1), pull: +(1 + (p.fame || 0) * 0.004).toFixed(2), adCost: Object.fromEntries(Object.keys(ADS).map((k) => [k, adCost(w, p, k)])),
        rivals: Object.entries(RIVALS).map(([rid, r]) => { const l = branches(w, rid); return { id: rid, name: r.name, color: r.color, logo: r.logo, text: r.text, from: r.from, by: w.rivals[rid] && w.rivals[rid].by, cost: l.length > 1 ? takePrice(w, p, rid) : 0, list: l.map((b) => ({ id: b.id, price: +b.price.toFixed(2), weak: b.weak || 0 })) }; }) };
    }
    return { RANKS, LOGOS, ADS, RIVALS, rankFor, allowed, need, pull, field, pressure, step, view, cast, isRival, branchPrice, swallow, COMMANDS, settleIn };
  };
});
