/* Firmen-Handy: Nachrichten, Anrufe mit Angeboten und die Schlagzeilen der Welt. Gehört zu den Spielregeln in engine.js. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Phone = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MIN = 60000, KEEP = 40, PAPER = 24, RING = 3 * MIN;
  // Schlagzeilen über eigene Firmen: {n} = Firmenname, {f} = Name des Konzerns, {c} = Stadt
  const STORIES = {
    eiswagen: ['Lange Schlange vor {n}', 'Das beste Eis von {c}? Viele sagen: {n}'], kiosk: ['{n} ist der neue Treffpunkt im Viertel'], supermarkt: ['{f} macht das Einkaufen in {c} leichter', 'Volle Regale: {n} überzeugt die Kunden'], sneakerladen: ['Sneaker-Fans zelten vor {n}'], moebelhaus: ['Ganz {c} richtet sich neu ein'], restaurant: ['Geheimtipp: So schmeckt es bei {n}'], kino: ['Ausverkaufter Abend: {n} feiert Premiere'], hotel: ['Gäste schwärmen von {n}'],
    stadion: ['Tausende Fans feiern in {n}'], freizeitpark: ['Achterbahn-Rekord in {n}'], tankstelle: ['Autofahrer in {c} tanken gern bei {f}'], schule: ['{f} schenkt {c} eine Schule'], park: ['Familien lieben den neuen Park in {c}'], spielplatz: ['Endlich rutschen: Kinder danken {f}'], muellabfuhr: ['So sauber war {c} noch nie'], recyclinghof: ['Aus Alt wird Neu: {n} macht Müll zu Stahl'], busbahnhof: ['Neue Buslinie bringt {c} in Schwung'], taxizentrale: ['Nachtschwärmer loben die Taxis von {f}'],
    paketzentrum: ['Pakete noch am selben Tag: {f} macht es vor'], wohnturm: ['Wohnen über den Wolken: {n}'], bueroturm: ['Firmen reißen sich um Büros in {n}'], flughafen: ['{c} rückt näher an die Welt'], hafen: ['Volle Schiffe: {n} brummt'], solarturm: ['Strom aus der Sonne: {n} staunt die Welt an'], wasserkraft: ['Sauberer Strom vom Fluss: {n}'], stahlwerk: ['{n} läuft auf Hochtouren'], autofabrik: ['Neue Autos rollen aus {n}'], zentrale: ['Blick auf den Glasturm von {f}'],
  };
  // cost und gain rechnen aus der Größe des Konzerns. Antworten sind immer freiwillig.
  const CALLS = {
    posten: { icon: 'package-open', who: ['Restposten und mehr', 'Lagerverkauf', 'Großhandel Südring'], yes: 'Kaufen', no: 'Kein Bedarf' },
    kaeufer: { icon: 'coins', who: ['Einkauf Nordmarkt', 'Exporthandel', 'Marktleitung'], yes: 'Verkaufen', no: 'Behalten' },
    verein: { icon: 'trophy', who: ['Sportverein', 'Jugendclub', 'FC Morgenrot'], yes: 'Unterstützen', no: 'Diesmal nicht' },
    blogger: { icon: 'camera', who: ['Stadtblog', 'Reisekanal', 'Magazin Lecker und Schön'], yes: 'Einladen', no: 'Lieber nicht' },
    presse: { icon: 'mic', who: ['Radio Morgenrot', 'Stadtanzeiger', 'Wirtschaftsblatt'], yes: 'Interview geben', no: 'Keine Zeit' },
  };
  return function (K) {
    const { TYPES, GOODS, clamp, owned, netWorth, capacity, handles, eur, fail, pay, personName, id, deals } = K;
    const pick = (w, l) => l[Math.floor(w.rnd() * l.length)];
    /** Jede Nachricht des Spiels landet auch im Handy. */
    function log(w, pid, text, kind) { const p = w.players[pid]; if (!p || p.rival) return; (p.inbox = p.inbox || []).push({ t: w.now, text, kind: kind || 'info' }); if (p.inbox.length > KEEP) p.inbox.splice(0, p.inbox.length - KEEP); if (kind === 'rivale' || kind === 'ereignis') print(w, text, kind === 'rivale' ? 'swords' : 'megaphone'); }
    function print(w, head, icon) { const l = w.paper = w.paper || []; if (l.some((x) => x.head === head)) return false; l.push({ t: w.now, head, icon }); if (l.length > PAPER) l.shift(); return true; }
    /** Schreibt ab und zu eine Schlagzeile, am liebsten über das, was wirklich passiert. */
    function write(w) {
      const people = Object.values(w.players), all = people.flatMap((p) => owned(w, p.id).filter((b) => STORIES[b.type] && b.on !== false && (b.rev > 5 || TYPES[b.type].gift)).map((b) => [p, b]));
      const rich = people.map((p) => [netWorth(w, p.id), p]).sort((a, b) => b[0] - a[0])[0]; if (rich && rich[0] > 5e4) { const step = [1e8, 5e7, 2e7, 1e7, 5e6, 2e6, 1e6, 5e5, 2e5, 1e5, 5e4].find((x) => rich[0] >= x); if (w.rnd() < 0.3 && print(w, rich[1].name + ' ist jetzt mehr als ' + eur(step) + ' wert', 'coins')) return; }
      const S = K.season(w); if (S && w.rnd() < 0.25 && print(w, S.name + ' in Europa: ' + S.text.split('.')[0], S.icon)) return;
      for (let i = 0; i < 4 && all.length; i++) { const [p, b] = pick(w, all), city = b.city || 'der Stadt'; if (print(w, pick(w, STORIES[b.type]).replace('{n}', b.name).replace('{f}', p.name).replace('{c}', city), TYPES[b.type].icon)) return; }
    }
    /** Denkt sich einen Anruf aus, der zu den Firmen passt. Findet sich nichts, bleibt das Handy still. */
    function invent(w, p) {
      const l = owned(w, p.id), worth = netWorth(w, p.id), k = pick(w, Object.keys(CALLS)), c = { id: id(w, 'h'), k, seed: 'h' + Math.floor(w.rnd() * 1e6), role: pick(w, CALLS[k].who), until: w.now + RING }; if (!l.length) return null;
      if (k === 'posten') {
        const o = l.flatMap((b) => Object.keys(Object.assign({}, TYPES[b.type].sell, TYPES[b.type].in)).filter((g) => g !== 'strom' && GOODS[g]).map((g) => [b, g, Math.floor((capacity(b, g) - (b.stock[g] || 0)) * 0.8)])).filter((x) => x[2] >= 5); if (!o.length) return null; const [b, g, q] = pick(w, o);
        Object.assign(c, { b: b.id, g, q, sum: Math.max(1, Math.round(q * GOODS[g].price * 0.55)) }); if (c.sum > Math.max(500, p.cash * 0.6)) return null; c.text = 'Ich muss mein Lager räumen. ' + q + ' × ' + GOODS[g].name + ' für ' + b.name + ', fast zum halben Preis: ' + eur(c.sum) + '. Sofort geliefert.';
      } else if (k === 'kaeufer') {
        const o = l.flatMap((b) => Object.keys(b.stock || {}).filter((g) => g !== 'strom' && GOODS[g] && b.stock[g] >= 12 && !(TYPES[b.type].in && TYPES[b.type].in[g])).map((g) => [b, g, Math.floor(b.stock[g] * 0.6)])); if (!o.length) return null; const [b, g, q] = pick(w, o);
        Object.assign(c, { b: b.id, g, q, sum: Math.round(q * GOODS[g].price * 1.3) }); c.text = 'Ich brauche dringend ' + q + ' × ' + GOODS[g].name + ' und zahle dir ' + eur(c.sum) + ', viel mehr als der Markt. Hast du noch etwas in ' + b.name + '?';
      } else if (k === 'verein') { c.sum = Math.round(clamp(worth * 0.004, 150, 60000) / 10) * 10; c.text = 'Unsere Kinder brauchen neue Trikots. Für ' + eur(c.sum) + ' steht dein Logo vorne drauf und alle kennen dich.'; }
      else if (k === 'blogger') { const o = l.filter((b) => deals.has(b) && !b.deal && b.on !== false); if (!o.length) return null; const b = pick(w, o); c.b = b.id; c.sum = Math.max(40, Math.round(b.base * b.level * 0.015)); c.text = 'Ich würde gern über ' + b.name + ' berichten. Übernimmst du meine Reise für ' + eur(c.sum) + '? Danach kommen sicher viele neue Kunden.'; }
      else c.text = 'Wir möchten wissen, wie du ' + p.name + ' aufgebaut hast. Hast du zwei Minuten für unsere Hörer und Leser?';
      return c;
    }
    function step(w) {
      if (!w.paperAt) w.paperAt = w.now + MIN; else if (w.now >= w.paperAt) { w.paperAt = w.now + (80 + w.rnd() * 80) * 1000; write(w); }
      for (const pid in w.players) { const p = w.players[pid]; if (p.rival || p.starter) continue; if (p.call && p.call.until <= w.now) { delete p.call; } if (!p.callAt) p.callAt = w.now + 4 * MIN; else if (!p.call && w.now >= p.callAt) { p.callAt = w.now + (4 + w.rnd() * 3) * MIN; for (let i = 0; i < 4 && !p.call; i++) { const c = invent(w, p); if (c) p.call = c; } } }
    }
    function later(w, ms) { for (const p of Object.values(w.players)) { if (p.call) p.call.until += ms; if (p.callAt) p.callAt += ms; } }
    const COMMANDS = {
      answer(w, p, a) {
        const c = p.call; if (!c || c.id !== a.id || c.until <= w.now) fail('Der Anruf ist schon vorbei.'); if (a.yes !== true) { delete p.call; return { text: 'Aufgelegt.' }; } const b = c.b && w.buildings[c.b]; if (c.b && (!b || b.owner !== p.id)) { delete p.call; fail('Diese Firma gehört dir nicht mehr.'); }
        let text = ''; if (c.k === 'posten') { if (!handles(b, c.g)) fail('Das passt hier nicht mehr.'); const q = Math.min(c.q, Math.floor(capacity(b, c.g) - (b.stock[c.g] || 0))); if (q < 1) fail('Das Lager ist inzwischen voll.'); const sum = Math.round(c.sum * q / c.q); pay(p, sum); K.spend(p, b, sum, 'ware'); b.stock[c.g] = (b.stock[c.g] || 0) + q; text = q + ' × ' + GOODS[c.g].name + ' liegen jetzt in ' + b.name + '.'; }
        else if (c.k === 'kaeufer') { const q = Math.min(c.q, Math.floor(b.stock[c.g] || 0)); if (q < 1) fail('Davon ist nichts mehr da.'); const sum = Math.round(c.sum * q / c.q); b.stock[c.g] -= q; p.cash += sum; p.earned = (p.earned || 0) + sum; K.earn(p, b, sum, 'auftrag'); text = 'Verkauft! ' + eur(sum) + ' sind auf deinem Konto.'; }
        else if (c.k === 'verein') { pay(p, c.sum); p.fame = clamp((p.fame || 0) + 4, 0, 100); print(w, p.name + ' schenkt dem Sportverein neue Trikots', 'trophy'); text = 'Danke! Dein Logo ist jetzt auf jedem Trikot. Bekanntheit +4.'; }
        else if (c.k === 'blogger') { if (b.deal) fail('Dort läuft gerade schon eine Aktion.'); pay(p, c.sum); K.spend(p, b, c.sum, 'haus'); b.deal = { k: 'zettel', t0: w.now, t1: w.now + 4 * MIN, x: 1.6, sum: 0 }; print(w, 'Alle reden über ' + b.name, 'camera'); text = 'Der Bericht ist online. Vier Minuten lang kommen 60 % mehr Kunden zu ' + b.name + '.'; }
        else { p.fame = clamp((p.fame || 0) + 2, 0, 100); print(w, 'Im Gespräch: So wurde ' + p.name + ' groß', 'mic'); text = 'Ein schönes Gespräch. Bekanntheit +2.'; }
        delete p.call; w.rev++; return { text };
      },
    };
    return { CALLS, RING, log, print, write, invent, step, later, name: (c) => personName(c.seed), COMMANDS };
  };
});
