/* Tagesgeschäft: Aufträge, Bank und Ereignisse. Gehört zu den Spielregeln in engine.js und läuft im Server wie im Browser. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Affairs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function (K) {
    const { GOODS, TYPES, clamp, distKm, owned, value, netWorth, note, eur, id, fail, pay, num, has, mine, siteGround } = K, MIN = 60000;
    const any = (w, l) => l[Math.floor(w.rnd() * l.length)], nf = (n) => Math.round(n).toLocaleString('de-DE');
    const fame = (p, n) => { p.fame = clamp((p.fame || 0) + n, 0, 100); };

    // ---------- Ereignisse ----------
    // boost = Nachfrage je Ware, km = Umkreis, min = Dauer, rank = ab diesem Rang, sky = Wetter vor Ort
    const EVENTS = {
      hitze:  { name: 'Hitzewelle', icon: 'thermometer-sun', color: '#e87a1d', boost: { eis: 2.2, wasser: 1.8 }, km: 400, min: 8, rank: 0, sky: 'klar', text: 'Alle wollen Eis und Wasser.' },
      fest:   { name: 'Stadtfest', icon: 'party-popper', color: '#c02f78', boost: { eis: 1.7, lebensmittel: 1.7, wasser: 1.6, milch: 1.3 }, km: 12, min: 7, rank: 0, crowd: 1.6, text: 'Die Straßen sind voll, alle haben Hunger und Durst.' },
      bau:    { name: 'Bauboom', icon: 'hammer', color: '#b86a10', boost: { holz: 1.8, stahl: 2, stoff: 1.4 }, km: 500, min: 10, rank: 0, text: 'Überall wird gebaut. Holz und Stahl sind gefragt.' },
      trend:  { name: 'Sneaker-Trend', icon: 'footprints', color: '#1d1f26', boost: { sneaker: 2 }, km: 0, min: 8, rank: 2, text: 'Ein Star trägt sie, jetzt will sie jeder.' },
      umzug:  { name: 'Umzugswelle', icon: 'sofa', color: '#0c8073', boost: { moebel: 1.9, holz: 1.2 }, km: 300, min: 9, rank: 3, text: 'Viele ziehen um und brauchen neue Möbel.' },
      ferien: { name: 'Ferienverkehr', icon: 'car', color: '#2f75b8', boost: { kraftstoff: 2, wasser: 1.3, autos: 1.4 }, km: 500, min: 9, rank: 1, text: 'Alle fahren in den Urlaub und müssen tanken.' },
      knapp:  { name: 'Stromknappheit', icon: 'zap', color: '#a8821a', boost: { strom: 1.6 }, km: 600, min: 8, rank: 1, text: 'Haushalte zahlen 60 % mehr für deinen Strom.' },
      sturm:  { name: 'Sturm', icon: 'cloud-lightning', color: '#3b4a6b', boost: {}, km: 250, min: 5, rank: 1, sky: 'sturm', text: 'Er kann Stromleitungen beschädigen.' },
    };
    const here = (e, pos) => !EVENTS[e.k].km || distKm(e.pos, pos) <= EVENTS[e.k].km;
    /** So viel mehr verkauft diese Firma gerade von dieser Ware. */
    function boost(w, b, g) { let f = 1; for (const e of w.news) { const v = EVENTS[e.k].boost[g]; if (v && here(e, b.pos)) f *= v; } return f; }
    /** Wetterlagen, die ein Ereignis mitbringt. */
    const fronts = (news, now) => news.filter((e) => EVENTS[e.k].sky).map((e) => ({ pos: e.pos, km: EVENTS[e.k].km, kind: EVENTS[e.k].sky, f: clamp(Math.min(now - e.t0, e.t1 - now) / 40000, 0, 1) }));
    function start(w, k, b) {
      const E = EVENTS[k], e = { id: id(w, 'e'), k, pos: b.pos, city: b.city || '', t0: w.now, t1: w.now + E.min * MIN }; w.news.push(e);
      for (const pid in w.players) { const l = owned(w, pid); if (!l.some((o) => here(e, o.pos))) continue; note(w, pid, E.name + (E.km && e.city ? ' bei ' + e.city : '') + '! ' + E.text, 'ereignis'); if (k === 'sturm') e.hit = w.now + 45000; }
      return e;
    }
    function strike(w, e) {
      delete e.hit; for (const pid in w.players) {
        const l = owned(w, pid).filter((b) => TYPES[b.type].power === 'hub' && !b.broken && (b.units || []).length && here(e, b.pos)); if (!l.length) continue;
        const b = any(w, l); b.broken = w.now + 12 * MIN; w.rev++; note(w, pid, 'Der Sturm hat die Leitungen von ' + b.name + ' beschädigt. Schick einen Reparaturtrupp.', 'fehler');
      }
    }
    const repairCost = (b) => Math.max(60, Math.round(value(b) * 0.05));
    function happen(w) {
      w.newsAt = w.now + (4 + w.rnd() * 4) * MIN; if (w.news.length > 1) return; const p = any(w, Object.values(w.players).filter((q) => owned(w, q.id).length)); if (!p) return;
      const l = owned(w, p.id), sells = new Set(l.flatMap((b) => Object.keys(TYPES[b.type].sell || {}))), hubs = l.filter((b) => TYPES[b.type].power === 'hub' && (b.units || []).length), pick = [];
      for (const k in EVENTS) { const E = EVENTS[k]; if (E.rank > (p.rank || 0) || w.news.some((e) => e.k === k) || w.lastNews === k) continue; if (k === 'sturm' || k === 'knapp' ? hubs.length : Object.keys(E.boost).some((g) => sells.has(g))) pick.push(k); }
      if (!pick.length) return; const k = any(w, pick), goods = Object.keys(EVENTS[k].boost), at = k === 'sturm' || k === 'knapp' ? hubs : l.filter((b) => goods.some((g) => TYPES[b.type].sell && TYPES[b.type].sell[g])); w.lastNews = k; start(w, k, any(w, at));
    }

    // ---------- Aufträge ----------
    const GIVERS = {
      eis: ['Stadtfest', 'Freibad am See', 'Zirkus Morelli', 'Schulfest'], milch: ['Molkerei Sonnental', 'Schulkantine', 'Café Milchmond'], getreide: ['Bäckerei Krume', 'Mühle Walter', 'Brauerei Hopfen'], wasser: ['Marathon', 'Krankenhaus', 'Sommerfestival'],
      lebensmittel: ['Hotel Adler', 'Krankenhaus', 'Filmteam', 'Schulkantine'], holz: ['Baustelle Hafenstraße', 'Tischlerei Span', 'Spielplatzbau'], baumwolle: ['Modehaus Faden', 'Näherei Flink'], kautschuk: ['Reifenwerk', 'Turnhalle Nord'], erz: ['Gießerei Glut', 'Schienenbau'],
      altstoff: ['Schrottplatz Krause', 'Papierfabrik Weiß', 'Abbruchfirma Bagger'], stoff: ['Theater am Markt', 'Modehaus Faden', 'Segelclub'], kraftstoff: ['Taxizentrale', 'Fahrschule Blinker', 'Stadtwerke'], autos: ['Autovermietung', 'Taxizentrale', 'Polizei'], stahl: ['Brückenbau', 'Baustelle Hafenstraße', 'Werft'], sneaker: ['Marathon', 'Fußballverein', 'Filmteam'], moebel: ['Hotel Adler', 'Neues Rathaus', 'Studentenwohnheim'], strom: ['Freizeitpark', 'Krankenhaus', 'Musikfestival'],
    };
    const MAX_OPEN = 3, MAX_ON = 3;
    /** Verkäufe einer Ware pro Minute, geschätzt aus allen offenen Läden. */
    const pace = (l, g) => l.reduce((s, b) => s + (b.on && TYPES[b.type].sell && TYPES[b.type].sell[g] ? TYPES[b.type].sell[g] * b.demand * K.power(b) * K.staffFactor(b) : 0), 0);
    const neat = (n) => { const k = n >= 1000 ? 100 : n >= 200 ? 20 : n >= 40 ? 5 : 1; return Math.max(1, Math.round(n / k) * k); };
    const stockOf = (l, g) => l.reduce((s, b) => s + (b.stock[g] || 0), 0);
    function invent(w, p) {
      const l = owned(w, p.id), sells = [], sends = []; if (!l.length) return;
      for (const g in GOODS) { const v = pace(l, g); if (v > 0.5) sells.push([g, v]); if (l.some((b) => K.handles(b, g))) sends.push([g, l.reduce((s, b) => s + (K.handles(b, g) ? K.capacity(b, g) : 0), 0)]); }
      const busy = new Set(p.jobs.map((j) => j.good + j.kind)), kind = sells.length && w.rnd() < 0.5 ? 'verkauf' : 'liefern', list = (kind === 'verkauf' ? sells : sends).filter(([g]) => !busy.has(g + kind)); if (!list.length) return;
      const [g, v] = any(w, list), min = kind === 'verkauf' ? 5 + Math.floor(w.rnd() * 6) : 6 + Math.floor(w.rnd() * 7), qty = neat(kind === 'verkauf' ? v * min * (0.55 + w.rnd() * 0.35) : Math.min(v, 400 + 200 * p.rank) * (0.35 + w.rnd() * 0.5)), worth = qty * GOODS[g].price;
      p.jobs.push({ id: id(w, 'j'), kind, good: g, qty, have: 0, giver: any(w, GIVERS[g]), min, until: w.now + (4 + w.rnd() * 4) * MIN, reward: Math.max(40 + 60 * (p.rank || 0), Math.round(worth * (kind === 'verkauf' ? 0.3 : 1.15 + w.rnd() * 0.3) / 10) * 10), fame: +(1.5 + w.rnd() * 2.5).toFixed(1) });
    }
    function done(w, p, j) { p.cash += j.reward; p.earned += j.reward; K.book.earn(p, null, j.reward, 'auftrag'); fame(p, j.fame); p.done = (p.done || 0) + 1; p.jobs = p.jobs.filter((x) => x !== j); note(w, p.id, 'Auftrag erfüllt: ' + j.giver + ' zahlt ' + eur(j.reward) + '.', 'ziel'); }
    /** Meldet jeden Verkauf im Laden, damit Aufträge mitzählen. */
    function sold(p, g, q) { if (p.jobs) for (const j of p.jobs) if (j.end && j.kind === 'verkauf' && j.good === g) j.have = Math.min(j.qty, j.have + q); }

    // ---------- Bank ----------
    /** Zinsen je Spieltag (10 Minuten). Wer weiter oben steht, zahlt weniger. */
    const rate = (p) => 0.018 - (p.rank || 0) * 0.001;
    const limit = (w, p) => Math.max(1000, Math.floor(Math.max(0, netWorth(w, p.id)) * (0.5 + (p.rank || 0) * 0.05) / 100) * 100);

    function step(w, m) {
      for (const e of w.news) if (e.hit && e.hit <= w.now) strike(w, e);
      if (w.news.some((e) => e.t1 <= w.now)) w.news = w.news.filter((e) => e.t1 > w.now); if (!w.newsAt) w.newsAt = w.now + 3 * MIN; else if (w.now >= w.newsAt) happen(w);
      for (const pid in w.players) {
        const p = w.players[pid];
        if (p.debt > 0) { const z = p.debt * rate(p) * m / 10, c = Math.min(p.cash, z); p.cash -= c; K.book.spend(p, null, c, 'zins'); p.debt += z - c; p.interest = (p.interest || 0) + z; }
        for (const j of p.jobs.slice()) {
          if (j.end && j.have >= j.qty - 1e-6) done(w, p, j);
          else if (j.end && j.end <= w.now) { p.jobs = p.jobs.filter((x) => x !== j); fame(p, -3); note(w, pid, 'Auftrag verpasst: ' + j.giver + ' ist enttäuscht. Deine Bekanntheit sinkt.', 'fehler'); }
          else if (!j.end && j.until <= w.now) p.jobs = p.jobs.filter((x) => x !== j);
        }
        if (!p.starter && w.now >= (p.jobAt || 0)) { p.jobAt = w.now + (0.7 + w.rnd()) * MIN; if (p.jobs.filter((j) => !j.end).length < MAX_OPEN) invent(w, p); }
        for (const b of owned(w, pid)) if (b.broken && b.broken <= w.now) { delete b.broken; w.rev++; note(w, pid, 'Die Stadtwerke haben die Leitungen von ' + b.name + ' repariert.'); }
      }
    }

    const job = (p, a) => p.jobs.find((j) => j.id === a.id) || fail('Diesen Auftrag gibt es nicht mehr.');
    const COMMANDS = {
      takeJob(w, p, a) { const j = job(p, a); if (j.end) fail('Den Auftrag hast du schon.'); if (p.jobs.filter((x) => x.end).length >= MAX_ON) fail('Mehr als ' + MAX_ON + ' Aufträge gleichzeitig gehen nicht.'); j.end = w.now + j.min * MIN; },
      dropJob(w, p, a) { const j = job(p, a); p.jobs = p.jobs.filter((x) => x !== j); if (j.end) fame(p, -2); },
      /** Bringt so viel Ware wie möglich aus den eigenen Lagern zum Auftraggeber. */
      deliver(w, p, a) {
        const j = job(p, a); if (!j.end || j.kind !== 'liefern') fail('Nimm den Auftrag zuerst an.'); let need = j.qty - j.have; const l = owned(w, p.id).filter((b) => (b.stock[j.good] || 0) > 0).sort((x, y) => !!TYPES[x.type].sell - !!TYPES[y.type].sell || y.stock[j.good] - x.stock[j.good]);
        if (stockOf(l, j.good) < 1 && need >= 1) fail('Du hast gerade nichts davon auf Lager.'); let q = 0; for (const b of l) { const n = Math.min(need, b.stock[j.good]); b.stock[j.good] -= n; need -= n; q += n; if (need <= 1e-9) break; }
        j.have = Math.min(j.qty, j.have + q); if (j.have >= j.qty - 1e-6) done(w, p, j); return { q };
      },
      repair(w, p, a) { const b = mine(w, p, a.id); if (!b.broken) fail('Hier ist alles in Ordnung.'); pay(p, repairCost(b)); delete b.broken; w.rev++; },
      loan(w, p, a) { if (p.starter) fail('Stell zuerst dein Startgeschäft auf.'); const n = Math.floor(num(a.sum, 100, 1e12, 'Betrag')), free = limit(w, p) - (p.debt || 0); if (n > free) fail(free < 100 ? 'Mehr leiht dir die Bank gerade nicht.' : 'Die Bank leiht dir gerade höchstens ' + eur(free) + '.'); p.debt = (p.debt || 0) + n; p.cash += n; },
      repay(w, p, a) { if (!(p.debt > 0)) fail('Du hast keine Schulden.'); const n = Math.min(p.debt, a.sum === 'alles' ? p.debt : num(a.sum, 1, 1e12, 'Betrag')); pay(p, n); p.debt -= n; if (p.debt < 0.01) p.debt = 0; return { n }; },
    };
    function view(w, p) {
      const l = owned(w, p.id); return { news: w.news, stock: Object.fromEntries(p.jobs.filter((j) => j.kind === 'liefern').map((j) => [j.good, Math.floor(stockOf(l, j.good))])), limit: limit(w, p), rate: rate(p) };
    }
    function attach(w) { w.news = w.news || []; for (const p of Object.values(w.players)) prepare(p); }
    function prepare(p) { p.jobs = p.jobs || []; p.debt = p.debt || 0; }
    return { EVENTS, here, boost, fronts, sold, step, view, attach, prepare, repairCost, start, COMMANDS };
  };
});
