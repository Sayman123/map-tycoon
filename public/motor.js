/* Fuhrpark: eigene Fahrzeuge mit Fahrern und Betriebshof. Holt Ware ab und fährt in freien Zeiten Aufträge für andere. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Motor = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // cap = Ladung in Stück, speed = Tempo, fuel = Sprit im Vergleich zum LKW, hire = Verdienst pro Minute mit Aufträgen für andere
  const CARS = {
    transporter: { name: 'Transporter', many: 'Transporter', icon: 'truck', cost: 1400, cap: 130, speed: 1.35, fuel: 0.6, hire: 9, rank: 0, text: 'Klein und flink. Ideal für Kioske.' },
    lkw: { name: 'LKW', many: 'LKW', icon: 'truck', cost: 2500, cap: 450, speed: 1, fuel: 1, hire: 16, rank: 0, text: 'Bringt auch große Läden mit einer Fahrt voll.' },
    kuehl: { name: 'Kühlwagen', many: 'Kühlwagen', icon: 'snowflake', cost: 5600, cap: 380, speed: 1.05, fuel: 1.3, hire: 34, rank: 2, cold: true, text: 'Eis, Milch und Lebensmittel kommen ganz frisch an. Kunden zahlen dafür 12 % mehr.' },
    sattel: { name: 'Sattelzug', many: 'Sattelzüge', icon: 'container', cost: 14000, cap: 2200, speed: 0.9, fuel: 1.6, hire: 78, rank: 4, yard: true, text: 'Riesige Ladung für Fabriken und Supermärkte. Braucht einen Betriebshof.' },
  };
  const COLD = ['eis', 'milch', 'lebensmittel'], FREE = 5, FRESH = 12 * 60000;
  const TALENTS = {
    flink: { name: 'Bleifuß', icon: 'rocket', text: 'Kennt jede Abkürzung und ist 15 % schneller.', speed: 1.15 },
    sparsam: { name: 'Sanfter Fuß', icon: 'leaf', text: 'Braucht ein Drittel weniger Sprit.', fuel: 0.67 },
    schrauber: { name: 'Schrauber', icon: 'wrench', text: 'Das Fahrzeug nutzt sich nur halb so schnell ab.', wear: 0.5 },
    beliebt: { name: 'Gute Seele', icon: 'smile', text: 'Bekommt bei Aufträgen für andere ein Viertel mehr Trinkgeld.', hire: 1.25 },
  };
  const KEYS = Object.keys(TALENTS), STEPS = [0, 6, 20, 50, 120], TITLES = ['Neu am Steuer', 'Gut eingefahren', 'Sehr erfahren', 'Langstreckenprofi', 'Legende der Straße'];
  return function (K) {
    const { clamp, hash, owned, fail, pay, id, note, eur, personName, RANKS } = K;
    const kind = (t) => CARS[t.k || 'lkw'], talent = (x) => TALENTS[KEYS[Math.floor(hash('fahrer' + x.id) * KEYS.length)]];
    const grade = (x) => { const n = x.trips || 0; let g = 0; while (g < 4 && n >= STEPS[g + 1]) g++; return { n: g, title: TITLES[g], part: g === 4 ? 1 : (n - STEPS[g]) / (STEPS[g + 1] - STEPS[g]) }; };
    const yards = (l) => l.filter((b) => b.type === 'betriebshof'), slots = (l) => FREE + yards(l).reduce((s, b) => s + 4 + b.level * 6, 0);
    const worn = (t) => 1 - 0.35 * clamp(((t.wear || 0) - 0.6) / 0.4, 0, 1);
    const speed = (t) => kind(t).speed * worn(t) * (t.driver ? (talent(t.driver).speed || 1) * (1.05 + grade(t.driver).n * 0.04) : 1);
    const fuel = (t, home) => kind(t).fuel * (t.driver && talent(t.driver).fuel || 1) * (home ? 0.75 : 1);
    const free = (p, now) => (p.trucks || []).filter((t) => t.until <= now), size = (load) => { let n = 0; for (const g in load) n += load[g]; return n; };
    /** Das Fahrzeug, das am besten passt: groß genug, für Kühlware mit Kühlung, sonst das kleinste. */
    function pick(p, load, now) {
      const n = size(load || {}), cool = Object.keys(load || {}).some((g) => COLD.includes(g)); let best = null, top = -1e9;
      for (const t of free(p, now)) { const c = kind(t), s = Math.min(1, c.cap / Math.max(1, n)) * 100 + (cool && c.cold ? 30 : 0) - (c.cold && !cool ? 10 : 0) - c.cap / 200 + (t.driver ? 5 : 0) - (t.wear || 0) * 8; if (s > top) { top = s; best = t; } }
      return best;
    }
    /** Kürzt die Ladung auf das, was hineinpasst. */
    function fit(load, t) { const n = size(load), cap = kind(t).cap; if (n <= cap) return load; const out = {}; for (const g in load) { const q = Math.floor(load[g] * cap / n); if (q >= 1) out[g] = q; } return Object.keys(out).length ? out : { [Object.keys(load)[0]]: 1 }; }
    const fix = (t) => Math.round(kind(t).cost * 0.15 * (t.wear || 0)), worth = (t) => Math.round(kind(t).cost * 0.5 * (1 - 0.4 * (t.wear || 0)));
    const wear = (t, n) => { t.wear = +Math.min(1, (t.wear || 0) + n * (t.driver && talent(t.driver).wear || 1)).toFixed(4); };
    function trip(t, km) { wear(t, 0.012 + km * 0.012); if (t.driver) t.driver.trips = (t.driver.trips || 0) + 1; }
    const earns = (t) => (t.driver && !t.stop ? kind(t).hire * (1 + grade(t.driver).n * 0.08) * (talent(t.driver).hire || 1) * worn(t) : 0);
    /** Wer sich gerade als Fahrer bewirbt. Wechselt alle zwei Minuten. */
    function drivers(p, now, back) { const t = Math.floor(now / 120000) - (back || 0), have = new Set((p.trucks || []).map((x) => x.driver && x.driver.id)); return [0, 1, 2].map((i) => { const k = p.id + '.F' + t + '.' + i; return { id: k, name: personName(k), wage: +(3 + hash('fl' + k) * 2).toFixed(2), trips: hash('ft' + k) < 0.3 ? 20 : 0 }; }).filter((x) => !have.has(x.id)); }
    const hireCost = (x) => Math.round(x.wage * (x.trips ? 60 : 25) / 10) * 10;
    let beat = 0;
    function step(w, m) {
      beat += m; if (beat < 0.05) return; const dt = beat; beat = 0;
      for (const pid in w.players) {
        const p = w.players[pid], l = p.trucks || []; if (!l.length) continue; const yard = yards(owned(w, pid)).filter((b) => b.on)[0]; let pays = 0, gets = 0, shop = 0;
        for (const t of l) {
          if (t.driver) { const c = t.driver.wage * dt; if (p.cash < c) { note(w, pid, t.driver.name + ' hat gekündigt, weil kein Lohn mehr kam.', 'fehler'); delete t.driver; continue; } p.cash -= c; pays += c; t.driver.trips = (t.driver.trips || 0) + dt * 0.05; }
          if (yard && t.until <= w.now) { const g = earns(t) * dt; if (g) { gets += g; wear(t, 0.004 * dt); } }
          if (yard && (t.wear || 0) > 0.5) { const c = fix(t); if (p.cash > c * 4) { p.cash -= c; shop += c; t.wear = 0; } }
        }
        K.spend(p, null, pays, 'lohn'); K.spend(p, yard, shop, 'haus'); if (yard) { const k = 1 - Math.exp(-dt / 1.2), g = yard.gain || [0, 0]; yard.gain = [+(g[0] + (gets / dt - g[0]) * k).toFixed(2), +(g[1] + ((pays + shop) / dt - g[1]) * k).toFixed(2)]; } if (gets) { p.cash += gets; p.earned += gets; K.earn(p, yard, gets, 'fuhr'); }
      }
    }
    const find = (p, tid) => { const t = (p.trucks || []).find((x) => x.id === tid); if (!t) fail('Dieses Fahrzeug gibt es nicht mehr.'); return t; };
    const COMMANDS = {
      buyTruck(w, p, a) {
        const k = a.k === undefined ? 'lkw' : a.k; if (typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(CARS, k)) fail('Dieses Fahrzeug gibt es nicht.'); const C = CARS[k], l = owned(w, p.id), max = slots(l); p.trucks = p.trucks || [];
        if ((p.rank || 0) < C.rank) fail(C.name + ' gibt es erst ab dem Rang ' + RANKS[C.rank].name + '.'); if (C.yard && !yards(l).length) fail('Für einen Sattelzug brauchst du einen Betriebshof.'); if (p.trucks.length >= max) fail('Du hast nur ' + max + ' Stellplätze. ' + (yards(l).length ? 'Bau deinen Betriebshof aus.' : 'Bau einen Betriebshof, dann passen mehr hin.')); pay(p, C.cost); p.trucks.push({ id: id(w, 'l'), until: 0, k, wear: 0 }); return {};
      },
      sellTruck(w, p, a) { const t = a.id ? find(p, a.id) : free(p, w.now)[0]; if (!t || t.until > w.now) fail('Gerade steht kein LKW bei dir.'); p.trucks.splice(p.trucks.indexOf(t), 1); const sum = worth(t); p.cash += sum; return { sum }; },
      hireDriver(w, p, a) { const t = find(p, a.id); if (t.driver) fail('Hier sitzt schon jemand am Steuer.'); const x = drivers(p, w.now).concat(drivers(p, w.now, 1)).find((y) => y.id === a.who); if (!x) fail('Diese Person hat schon etwas anderes gefunden.'); pay(p, hireCost(x)); t.driver = x; return { name: x.name }; },
      fireDriver(w, p, a) { const t = find(p, a.id); if (!t.driver) fail('Hier sitzt niemand am Steuer.'); delete t.driver; },
      fixTruck(w, p, a) { const t = find(p, a.id); if ((t.wear || 0) < 0.05) fail('Das Fahrzeug ist in Ordnung.'); pay(p, fix(t)); t.wear = 0; },
      jobsOff(w, p, a) { const t = find(p, a.id); if (a.off) t.stop = 1; else delete t.stop; },
    };
    return { CARS, COLD, FRESH, FREE, kind, talent, grade, yards, slots, speed, fuel, free, pick, fit, fix, worth, trip, earns, drivers, hireCost, step, COMMANDS };
  };
});
