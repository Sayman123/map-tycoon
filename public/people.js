/* Menschen und Zentrale: Mitarbeiter mit Talenten, Filialleiter, Firmenzentrale und Forschung. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.People = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function (K) {
    const { TYPES, GOODS, clamp, hash, owned, netWorth, note, eur, fail, pay, has, mine, clean, person, applicants, jobs, fillJobs, needsGoods } = K, MIN = 60000;

    // ---------- Talente und Erfahrung ----------
    const TALENTS = {
      verkauf: { name: 'Verkaufstalent', icon: 'megaphone', text: 'Überredet jeden Zweiten, noch etwas mitzunehmen.', skill: 0.12, at: 'laden' },
      tueftler: { name: 'Tüftler', icon: 'wrench', text: 'Hält alle Maschinen am Laufen.', skill: 0.14, at: 'fabrik' },
      fleissig: { name: 'Arbeitstier', icon: 'zap', text: 'Schafft überall etwas mehr als andere.', skill: 0.07 },
      sonne: { name: 'Sonnenschein', icon: 'sun', text: 'Gute Laune steckt an. Das ganze Team arbeitet besser.', team: 0.03 },
      sparfuchs: { name: 'Sparfuchs', icon: 'piggy-bank', text: 'Arbeitet für ein Fünftel weniger Lohn.', wage: 0.8 },
      schnell: { name: 'Blitzmerker', icon: 'rocket', text: 'Lernt doppelt so schnell.', learn: 2 },
      chef: { name: 'Führungskraft', icon: 'crown', text: 'Ausbildung in der halben Zeit, danach eine besonders starke Leitung.', lead: 0.06 },
    };
    const KEYS = Object.keys(TALENTS), LEVELS = [0, 8, 25, 60, 120], TITLES = ['Neu', 'Eingearbeitet', 'Erfahren', 'Profi', 'Legende'];
    const talent = (x) => KEYS[Math.floor(hash('talent' + x.id) * KEYS.length)];
    /** Erfahrungsstufe 0 bis 4 und der Weg zur nächsten. */
    function grade(x) { const xp = x.xp || 0; let n = 0; while (n < 4 && xp >= LEVELS[n + 1]) n++; return { n, title: TITLES[n], part: n === 4 ? 1 : (xp - LEVELS[n]) / (LEVELS[n + 1] - LEVELS[n]) }; }
    /** Was jemand in dieser Firma wirklich leistet. */
    function skill(b, x) { const t = TALENTS[talent(x)], here = !t.at || (t.at === 'laden' ? !!(TYPES[b.type].sell || TYPES[b.type].guests) : !!TYPES[b.type].in); return x.skill + grade(x).n * 0.05 + (here && t.skill || 0); }
    function team(b) { let s = 0, cheer = 0; for (const x of b.staff || []) { s += skill(b, x); cheer += TALENTS[talent(x)].team || 0; } return s * (1 + Math.min(0.12, cheer)); }
    const wage = (x) => x.wage * (TALENTS[talent(x)].wage || 1);

    // ---------- Filialleiter ----------
    // Nur mit Leitung bestellt eine Firma selbst nach, stellt fehlende Leute ein und nutzt deine LKW
    const BOSS = { train: 60, ms: 8 * MIN, hire: 300, wage: 1.6 };
    const canLead = (b) => !!(TYPES[b.type].staff || needsGoods(TYPES[b.type]));
    const runs = (b) => !!(b.boss || b.self);
    const trainCost = (x) => Math.round(wage(x) * BOSS.train / 10) * 10, trainMs = (x) => BOSS.ms * (talent(x) === 'chef' ? 0.5 : 1) / (talent(x) === 'schnell' ? 1.5 : 1);
    const drive = (b) => (b.boss ? 1.06 + (TALENTS[talent(b.boss)].lead || 0) + grade(b.boss).n * 0.01 : 1);
    /** Fertige Leitungen, die sich gerade bewerben. Teurer als selbst ausbilden, dafür sofort da. */
    function leaders(b, now, back) { if (!canLead(b)) return []; const t = Math.floor(now / 180000) - (back || 0); return [0, 1].map((i) => { const x = person(b, b.id + '.L' + t + '.' + i); x.skill = +(x.skill + 0.1).toFixed(2); x.wage = +(x.wage * BOSS.wage).toFixed(2); x.xp = 25; return x; }); }
    const leaderCost = (x) => Math.round(x.wage / BOSS.wage * BOSS.hire / 50) * 50;
    function promote(w, p, b, x, quiet) { b.staff = (b.staff || []).filter((y) => y !== x); delete x.train; x.wage = +(x.wage * BOSS.wage).toFixed(2); x.xp = Math.max(x.xp || 0, 25); b.boss = x; b.auto = 'alles'; if (!quiet) note(w, p.id, x.name + ' leitet jetzt ' + b.name + '. Nachbestellen läuft ab sofort von allein.', 'ziel'); }

    // ---------- Firmenzentrale ----------
    const STAGES = 12, stageOf = (worth) => clamp(1 + Math.floor(Math.log2(Math.max(1, worth) / 15000)), 1, STAGES);
    const home = (w, p) => owned(w, p.id).find((b) => b.type === 'zentrale');

    // ---------- Forschung ----------
    // cost und min gelten für die erste Stufe, jede weitere kostet mehr. good = eigenes Produkt
    const TOPICS = {
      kasse: { name: 'Schnelle Kassen', icon: 'store', max: 5, cost: 2500, min: 3, key: 'sell', add: 0.05, unit: 'mehr Verkäufe', text: 'Weniger Schlange, mehr Kunden in allen Läden.' },
      regal: { name: 'Kluge Regale', icon: 'warehouse', max: 5, cost: 2000, min: 3, key: 'cap', add: 0.12, unit: 'mehr Lagerplatz', text: 'In jede Firma passt mehr Ware.' },
      sonne: { name: 'Bessere Solarzellen', icon: 'sun', max: 5, cost: 3500, min: 4, key: 'sun', add: 0.1, unit: 'mehr Sonnenstrom', text: 'Gilt für Felder und Dächer.' },
      wind: { name: 'Leise Rotoren', icon: 'wind', max: 5, cost: 3500, min: 4, key: 'wind', add: 0.1, unit: 'mehr Windstrom', text: 'Alle Windräder holen mehr heraus.' },
      motor: { name: 'Schnellere LKW', icon: 'truck', max: 4, cost: 4000, min: 4, key: 'fast', add: 0.1, unit: 'kürzere Lieferzeit', text: 'Deine Ware ist früher im Laden.' },
      roboter: { name: 'Roboterarme', icon: 'factory', max: 5, cost: 8000, min: 5, key: 'make', add: 0.08, unit: 'mehr Produktion', text: 'Alle Fabriken schaffen mehr.' },
      sparen: { name: 'Sparsame Maschinen', icon: 'zap', max: 4, cost: 5000, min: 4, key: 'save', add: 0.12, unit: 'weniger Strom', text: 'Fabriken brauchen weniger Strom.' },
      p_eis: { name: 'Eigene Eissorte', icon: 'ice-cream-cone', max: 4, cost: 3000, min: 4, good: 'eis', hint: 'Mango Mia' },
      p_lebensmittel: { name: 'Eigener Snack', icon: 'cookie', max: 4, cost: 6000, min: 5, good: 'lebensmittel', hint: 'Knusperix' },
      p_sneaker: { name: 'Eigener Sneaker', icon: 'footprints', max: 4, cost: 12000, min: 6, good: 'sneaker', hint: 'Air Sayso' },
      p_moebel: { name: 'Eigene Möbelserie', icon: 'sofa', max: 4, cost: 15000, min: 6, good: 'moebel', hint: 'Nordlicht' },
    };
    const PRICE = 0.12, WANT = 0.08;               // je Stufe zahlen Kunden so viel mehr und kaufen so viel öfter
    const topicCost = (k, n) => Math.round(TOPICS[k].cost * Math.pow(2.1, n) / 100) * 100, topicMs = (k, n, stage) => Math.round(TOPICS[k].min * MIN * Math.pow(1.45, n) / (1 + (stage || 0) * 0.06));
    const NONE = { sell: 1, cap: 1, sun: 1, wind: 1, fast: 1, make: 1, save: 1 };
    /** Rechnet alle Forschungsstufen und die Zentrale in Faktoren um. */
    function factors(p, stage) {
      const m = Object.assign({}, NONE); for (const k in p.know || {}) { const t = TOPICS[k]; if (t && t.key) m[t.key] = +(t.key === 'fast' || t.key === 'save' ? 1 - t.add * p.know[k] : 1 + t.add * p.know[k]).toFixed(3); }
      if (stage) m.sell = +(m.sell * (1 + stage * 0.01)).toFixed(3); return m;
    }
    const level = (p, g) => (p.know && p.know['p_' + g]) || 0, premium = (p, g) => 1 + PRICE * level(p, g), wanted = (p, g) => 1 + WANT * level(p, g);
    const mod = (b, k) => (b.mod ? b.mod[k] : 1);

    let beat = 0;
    function step(w, m) {
      beat += m; if (beat < 0.09) return; const d = beat; beat = 0;
      for (const pid in w.players) {
        const p = w.players[pid], hq = home(w, p); if (hq) { const s = Math.max(hq.stage || 1, stageOf(netWorth(w, pid))); if (s !== hq.stage) { if (hq.stage) note(w, pid, 'Deine Firmenzentrale wächst! Sie hat jetzt Größe ' + s + ' von ' + STAGES + '.', 'ziel'); hq.stage = s; w.rev++; } }
        if (p.lab && w.now >= p.lab.until) { const t = TOPICS[p.lab.k]; p.know = p.know || {}; p.know[p.lab.k] = (p.know[p.lab.k] || 0) + 1; note(w, pid, 'Forschung fertig: ' + t.name + (t.max > 1 ? ', Stufe ' + p.know[p.lab.k] : '') + '.', 'ziel'); delete p.lab; }
        const f = factors(p, hq ? hq.stage : 0);
        for (const b of owned(w, pid)) {
          b.mod = f; for (const x of (b.staff || []).concat(b.boss || [])) if (b.on) x.xp = +((x.xp || 0) + d * (TALENTS[talent(x)].learn || 1)).toFixed(3);
          const ready = (b.staff || []).find((x) => x.train && w.now >= x.train); if (ready) { if (b.boss) delete ready.train; else promote(w, p, b, ready); }
          if (b.boss && b.on && (b.staff || []).length < jobs(b)) fillJobs(w, b, p);
        }
      }
    }
    const COMMANDS = {
      train(w, p, a) {
        const b = mine(w, p, a.id), x = (b.staff || []).find((y) => y.id === a.who); if (!x) fail('Diese Person arbeitet hier nicht.'); if (b.boss) fail('Hier gibt es schon eine Leitung.'); if (b.staff.some((y) => y.train)) fail('Es ist schon jemand in Ausbildung.');
        pay(p, trainCost(x)); x.train = w.now + trainMs(x); return { ms: trainMs(x) };
      },
      hireBoss(w, p, a) { const b = mine(w, p, a.id); if (b.boss) fail('Hier gibt es schon eine Leitung.'); const x = leaders(b, w.now).concat(leaders(b, w.now, 1)).find((y) => y.id === a.who); if (!x) fail('Diese Person hat schon etwas anderes gefunden.'); pay(p, leaderCost(x)); b.boss = x; b.auto = 'alles'; for (const y of b.staff || []) delete y.train; },
      fireBoss(w, p, a) { const b = mine(w, p, a.id); if (!b.boss) fail('Hier gibt es keine Leitung.'); delete b.boss; },
      research(w, p, a) {
        if (!has(TOPICS, a.k)) fail('Das kennt niemand.'); const hq = home(w, p), n = (p.know && p.know[a.k]) || 0; if (!hq) fail('Forschen kannst du nur in einer Firmenzentrale.'); if (p.lab) fail('Dein Labor ist schon beschäftigt.'); if (n >= TOPICS[a.k].max) fail('Hier gibt es nichts mehr zu erforschen.');
        pay(p, topicCost(a.k, n)); const ms = topicMs(a.k, n, hq.stage); p.lab = { k: a.k, from: w.now, until: w.now + ms }; if (TOPICS[a.k].good) { p.products = p.products || {}; const name = clean(a.name, 20); if (name) p.products[TOPICS[a.k].good] = name; else if (!p.products[TOPICS[a.k].good]) p.products[TOPICS[a.k].good] = TOPICS[a.k].hint; } return { ms };
      },
      product(w, p, a) { if (!has(GOODS, a.good) || !level(p, a.good)) fail('Dieses Produkt gibt es noch nicht.'); const n = clean(a.name, 20); if (!n) fail('Gib einen Namen ein.'); p.products[a.good] = n; },
    };
    function check(w, p, type) { if (type === 'zentrale' && home(w, p)) fail('Du hast schon eine Firmenzentrale. Sie wächst von allein mit.'); }
    /** Alte Spielstände: Wer bisher automatisch bestellt hat, bekommt die Leitung geschenkt, damit kein Laden plötzlich leer steht. */
    function attach(w) {
      if (w.crew) return; w.crew = 1;
      for (const pid in w.players) for (const b of owned(w, pid)) { if (b.auto === 'aus' || !needsGoods(TYPES[b.type])) continue; if (TYPES[b.type].staff && (b.staff || []).length) { const x = person(b, b.id + '.start'); x.xp = 25; b.boss = x; } else b.self = true; }
    }
    return { TALENTS, TOPICS, STAGES, talent, grade, skill, team, wage, canLead, runs, drive, trainCost, trainMs, leaders, leaderCost, topicCost, topicMs, stageOf, home, level, premium, wanted, mod, step, check, attach, COMMANDS };
  };
});
