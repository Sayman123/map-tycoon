/* Umwelt und Bewertungen: Fabriken und Kraftwerke machen Dreck, sauberer Strom und Parks machen die Luft gut. Kunden vergeben Sterne für Preis, Auswahl und Bedienung. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Nature = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Dreck bei voller Leistung auf Stufe 1
  const DIRT = { gaskraft: 26, autofabrik: 10, stahlwerk: 9, flughafen: 8, sneakerfabrik: 6, mine: 6, hafen: 5, weberei: 4, moebelfabrik: 4, lebensmittelfabrik: 3, eisfabrik: 2.5, tankstelle: 2, milchhof: 1, biogas: 1 };
  const GREEN = { park: 9, spielplatz: 2, haltestelle: 3, forst: 4, muellabfuhr: 8, recyclinghof: 5, busbahnhof: 4 }, FILTER = 0.35, REACH = 1.6;
  const PARTS = [['preis', 'Preise'], ['auswahl', 'Auswahl'], ['service', 'Bedienung']];
  const SAY = {
    preis: [['Viel zu teuer. Das kaufe ich woanders.', 'Für den Preis erwarte ich mehr.'], ['Preise sind in Ordnung.', 'Ganz normaler Preis.'], ['So günstig bekommt man das sonst nirgends!', 'Top Preis, ich komme wieder.']],
    auswahl: [['Regal leer, umsonst gekommen.', 'Schon wieder ausverkauft.'], ['Manches war gerade aus.', 'Fast alles da.'], ['Alles da, was ich gesucht habe.', 'Riesige Auswahl, toll!']],
    service: [['Ewig gewartet, kaum Personal.', 'Niemand war da, der hilft.'], ['Kurz angestanden, dann ging es.', 'Nettes Personal, aber viel zu tun.'], ['Sofort drangekommen, sehr freundlich!', 'Super nette Leute hier.']],
    schoen: ['Und draußen ist es richtig schön geworden.', 'Vor der Tür kann man toll sitzen.', 'Schon der Weg hierher ist hübsch.'],
  };
  return function (K) {
    const { TYPES, clamp, hash, distKm, owned, fail, pay, mine, unitOutput, personName, staffFactor, charm, handles } = K;
    const dirty = (b) => (DIRT[b.type] || 0) * (1 + (b.level - 1) * 0.6) * (b.filter ? FILTER : 1);
    const running = (b) => (!b.on ? 0 : TYPES[b.type].out ? clamp(0.25 + (b.run || 0) * 0.75, 0, 1) : 1);
    const filterCost = (b) => Math.round(b.base * (0.2 + 0.15 * b.level));
    /** Alle Quellen auf der Welt, einmal alle paar Sekunden gesammelt. */
    let spots = [], of = null, beat = 0;
    function collect(w) { of = w; spots = []; for (const b of Object.values(w.buildings)) { const n = (b.owner === K.NPC ? 0.5 : running(b)) * dirty(b) - (GREEN[b.type] || 0); if (n) spots.push([b.pos, n, b.id]); } }
    /** Dreck in der Luft an einem Ort, von 0 bis etwa 40. Parks ziehen etwas ab. */
    function dirtAt(w, pos, skip) { if (of !== w) collect(w); let s = 0; for (const [q, n, id] of spots) { if (id === skip || Math.abs(q[1] - pos[1]) > 0.016) continue; const d = distKm(q, pos); if (d < REACH) s += n * (1 - d / REACH); } return Math.max(0, s); }
    /** So viele Kunden kostet schmutzige Luft vor der Tür, höchstens 25 %. */
    const local = (w, b) => 1 - Math.min(0.25, dirtAt(w, b.pos, b.id) / 90);
    /** Saubere Firmen sind beliebter: von 10 % weniger bis 10 % mehr Kunden überall. */
    const pull = (w, p, b) => (1 + ((p.air === undefined ? 70 : p.air) - 50) / 500) * local(w, b) * stars(b);
    /** Merkt sich, woher der Strom kommt. kind = sauber, schmutzig oder netz. */
    function juice(p, n, kind) { const j = p.juice || (p.juice = { all: 0, clean: 0 }); j.all += n; if (kind === 'sauber') j.clean += n; else if (kind === 'netz') j.clean += n * 0.35; }
    /** Was gerade gut und schlecht für die Luft ist. */
    function balance(p, list, now) {
      const bad = [], good = [];
      for (const b of list) {
        const d = dirty(b) * running(b); if (d > 0) bad.push([b.id, +d.toFixed(1)]); let g = GREEN[b.type] || 0;
        if (b.units && b.units.length) g += Math.min(30, unitOutput(b, now).total * 0.8 + b.units.length * 0.12); if (b.type === 'wasserkraft') g += 9 * b.level; if (b.type === 'solarturm') g += 24 * b.level; if (b.type === 'biogas') g += 5 * b.level; if (b.roof) g += b.roof; for (const x of b.deko || []) if (x[0] === 'baum' || x[0] === 'beet') g += 0.15; if (g > 0) good.push([b.id, +g.toFixed(1)]);
      }
      return { bad, good };
    }
    function goal(p, list, now) { const { bad, good } = balance(p, list, now), sum = (l) => l.reduce((s, x) => s + x[1], 0), D = sum(bad), G = sum(good), c = p.clean === undefined ? 0.35 : p.clean; return clamp(100 * (G + 12) / (G + D + 12) * 0.8 + 20 * c, 0, 100); }

    // ---------- Sterne ----------
    const rated = (b) => { const t = TYPES[b.type]; return !!(t.sell || t.guests); }, mean = (r) => (r[0] + r[1] + r[2]) / 3;
    const stars = (b) => (b.stars ? 1 + (mean(b.stars) - 3.5) * 0.08 : 1);
    function aim(b) {
      const t = TYPES[b.type], goods = Object.keys(t.sell || t.in || {}).filter((g) => g !== 'strom'), full = goods.filter((g) => (b.stock[g] || 0) >= 1 || (b.stock[g] || 0) > 0.05 * (t.sell || t.in)[g]).length / Math.max(1, goods.length);
      if (b.web && b.web.all > 0.1) return [clamp(4.2 - (b.price - 1) * 5.5 + (b.ship === 'gratis' ? 0.5 : b.ship === 'express' ? -0.4 : 0), 1, 5), clamp(1 + 4 * full, 1, 5), clamp(1 + 3.7 * b.web.sent / b.web.all + (b.ship === 'express' ? 0.3 : 0), 1, 5)];
      return [clamp(4.2 - (b.price - 1) * 5.5, 1, 5), clamp(1 + 4 * full, 1, 5), clamp((t.staff ? 1 + 3.6 * Math.min(1, staffFactor(b)) + Math.max(0, staffFactor(b) - 1) * 1.6 : 4.3), 1, 5)];
    }
    function step(w, m) {
      beat += m; if (beat < 0.1) return; const dt = beat; beat = 0; collect(w);
      for (const pid in w.players) {
        const p = w.players[pid], l = owned(w, pid); if (p.juice && p.juice.all > 0.02) { const c = p.juice.clean / p.juice.all, k = 1 - Math.exp(-dt / 4); p.clean = p.clean === undefined ? c : p.clean + (c - p.clean) * k; p.juice = { all: 0, clean: 0 }; }
        const g = goal(p, l, w.now); p.air = p.air === undefined ? g : p.air + (g - p.air) * (1 - Math.exp(-dt / 5)); if (p.air > 80 && (p.fame || 0) < 100) p.fame = Math.min(100, (p.fame || 0) + 0.06 * dt);
        for (const b of l) if (rated(b) && b.on) { const a = aim(b), k = 1 - Math.exp(-dt / 6); b.stars = b.stars ? b.stars.map((v, i) => +(v + (a[i] - v) * k).toFixed(3)) : a.map((v) => +(3.5 + (v - 3.5) * 0.5).toFixed(3)); b.votes = +((b.votes || 0) + Math.min(6, 0.3 + (b.revNow || b.rev || 0) / 400) * dt).toFixed(2); }
      }
    }
    /** Die letzten Bewertungen einer Firma. Wechseln etwa jede Minute, gleicher Zeitpunkt, gleiches Ergebnis. */
    function reviews(b, stars, now, n) {
      const out = [], at = Math.floor(now / 70000); if (!stars) return out; const nice = charm(b, now) > 0.08;
      for (let i = 0; i < (n || 3); i++) { const s = 'r' + b.id + (at - i), k = Math.floor(hash(s) * 3), v = clamp(stars[k] + (hash(s + 'v') - 0.5) * 1.2, 1, 5), lvl = v < 2.6 ? 0 : v < 4 ? 1 : 2, l = SAY[PARTS[k][0]][lvl], extra = nice && lvl && hash(s + 'n') < 0.35 ? ' ' + SAY.schoen[Math.floor(hash(s + 'm') * 3)] : ''; out.push({ name: personName(s), stars: Math.round(v), text: l[Math.floor(hash(s + 't') * l.length)] + extra, ms: (now % 70000) + i * 70000 }); }
      return out;
    }
    const COMMANDS = {
      filter(w, p, a) { const b = mine(w, p, a.id); if (!DIRT[b.type]) fail('Hier ist kein Filter nötig.'); if (b.filter) fail('Hier ist schon ein Filter eingebaut.'); pay(p, filterCost(b)); b.filter = 1; w.rev++; return {}; },
    };
    const view = (w, p) => Object.assign({ goal: Math.round(goal(p, owned(w, p.id), w.now)), clean: p.clean === undefined ? 0.35 : p.clean }, balance(p, owned(w, p.id), w.now));
    return { DIRT, GREEN, PARTS, dirty, filterCost, dirtAt, local, pull, juice, step, stars, mean, rated, reviews, view, COMMANDS };
  };
});
