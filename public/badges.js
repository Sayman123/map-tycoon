/* Erfolge: ein Album voller Abzeichen. Jedes hat ein Ziel, einen Fortschritt und eine kleine Belohnung. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Badges = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function (K) {
    const { TYPES, owned, netWorth, note, eur, G } = K, sum = (l, f) => l.reduce((s, x) => s + f(x), 0), of = (l, g) => l.filter((b) => TYPES[b.type].group === g).length, one = (v) => (v ? 1 : 0);
    // [Bild, Name, Text, Ziel, Belohnung, Stand (Spieler, Firmen, Welt)], metal: 1 Bronze, 2 Silber, 3 Gold
    const LIST = {
      erste: ['store', 'Der erste Schritt', 'Eröffne dein erstes Geschäft', 1, 100, (p, l) => l.length, 1],
      zehn: ['store', 'Kettenreaktion', 'Besitze zehn Firmen', 10, 3000, (p, l) => l.length, 2],
      dreissig: ['store', 'Überall du', 'Besitze dreißig Firmen', 30, 40000, (p, l) => l.length, 3],
      hundert: ['coins', 'Kleines Polster', 'Erreiche 100.000 € Vermögen', 1e5, 2000, (p, l, w) => netWorth(w, p.id), 1],
      million: ['coins', 'Millionär', 'Erreiche eine Million € Vermögen', 1e6, 20000, (p, l, w) => netWorth(w, p.id), 2],
      hundertmio: ['gem', 'Superreich', 'Erreiche 100 Millionen € Vermögen', 1e8, 1e6, (p, l, w) => netWorth(w, p.id), 3],
      umsatz: ['banknote', 'Kasse klingelt', 'Nimm insgesamt zehn Millionen € ein', 1e7, 60000, (p) => p.earned, 2],
      laender: ['globe', 'Weltenbummler', 'Besitze Firmen in fünf Ländern', 5, 8000, (p, l) => new Set(l.map((b) => b.country)).size, 2],
      welt: ['plane', 'Auf allen Karten', 'Besitze Firmen in zwölf Ländern', 12, 150000, (p, l) => new Set(l.map((b) => b.country)).size, 3],
      stufe: ['arrow-up', 'Voll ausgebaut', 'Bringe eine Firma auf Stufe 5', 5, 4000, (p, l) => Math.max(0, ...l.map((b) => b.level)), 1],
      strom: ['sun', 'Sonnenkönig', 'Stelle 50 Solarpanels auf', 50, 5000, (p, l) => sum(l, (b) => (b.units || []).filter((u) => u[0].startsWith('solar')).length), 2],
      wind: ['fan', 'Frischer Wind', 'Stelle zehn Windräder auf', 10, 5000, (p, l) => sum(l, (b) => (b.units || []).filter((u) => u[0].startsWith('wind')).length), 2],
      sauber: ['leaf', 'Saubere Sache', 'Bring deine Luft auf 90 von 100, mit mindestens fünf Firmen', 90, 10000, (p, l) => (l.length >= 5 ? Math.round(p.air || 0) : 0), 2],
      filter: ['factory', 'Durchatmen', 'Baue in drei Betriebe Filter ein', 3, 6000, (p, l) => l.filter((b) => b.filter).length, 1],
      stadt: ['house', 'Freund der Stadt', 'Schenke der Stadt drei Projekte', 3, 5000, (p, l) => of(l, 'Stadt'), 1],
      viertel: ['building-2', 'Es wächst und wächst', 'Lass einen Bezirk um 60 % wachsen', 60, 20000, (p, l, w) => Math.round(Math.max(0, ...l.map((b) => K.grown(w, b.pos))) * 100), 3],
      sterne: ['star', 'Fünf Sterne', 'Ein Laden mit mindestens 4,7 Sternen und 50 Bewertungen', 4.7, 5000, (p, l) => +Math.max(0, ...l.filter((b) => b.stars && b.votes >= 50).map((b) => K.mean(b.stars))).toFixed(1), 2],
      schoen: ['flower-2', 'Grüner Daumen', 'Stelle 20 Sachen aus „Gestalten“ auf', 20, 3000, (p, l) => sum(l, (b) => (b.deko || []).length), 1],
      team: ['users', 'Guter Chef', 'Beschäftige 40 Leute', 40, 8000, (p, l) => sum(l, (b) => (b.staff || []).length), 2],
      leitung: ['badge-check', 'Läuft von allein', 'Habe fünf Filialleiter', 5, 12000, (p, l) => l.filter((b) => b.boss).length, 2],
      auftrag: ['clipboard-list', 'Verlass dich drauf', 'Erledige zehn Aufträge', 10, 5000, (p) => p.done || 0, 1],
      auftrag50: ['clipboard-list', 'Auftragsprofi', 'Erledige 50 Aufträge', 50, 60000, (p) => p.done || 0, 3],
      handel: ['handshake', 'Gutes Geschäft', 'Schließe zehn Handel auf dem Markt ab', 10, 4000, (p) => p.trades, 1],
      lkw: ['truck', 'Eigene Flotte', 'Kaufe fünf LKW', 5, 3000, (p) => (p.trucks || []).length, 1],
      paket: ['package-open', 'Es hat geklingelt', 'Stelle 1.000 Pakete zu', 1000, 6000, (p) => Math.floor(p.parcels || 0), 2],
      vertrag: ['handshake', 'Stammkunde', 'Erfülle drei Verträge mit Großkunden', 3, 12000, (p) => p.contracts || 0, 2],
      hoch: ['building-2', 'Hoch hinaus', 'Baue ein Hochhaus mit 30 Etagen', 30, 40000, (p, l) => Math.max(0, ...l.filter((b) => TYPES[b.type].tower && !b.work).map((b) => K.floors(b))), 3],
      hafen: ['ship', 'Leinen los', 'Baue einen Hafen', 1, 8000, (p, l) => l.filter((b) => b.type === 'hafen').length, 2],
      luft: ['plane', 'Abgehoben', 'Baue einen Flughafen', 1, 20000, (p, l) => l.filter((b) => b.type === 'flughafen').length, 3],
      forscher: ['flask-conical', 'Schlaue Köpfe', 'Erforsche fünf Stufen im Labor', 5, 8000, (p) => sum(Object.values(p.know || {}), Number), 2],
      wunder: ['landmark', 'Weltwunder', 'Baue ein Wahrzeichen', 1, 50000, (p, l) => l.filter((b) => TYPES[b.type].once).length, 3],
      boerse: ['trending-up', 'Börsenfuchs', 'Bekomme 10.000 € Dividende', 10000, 5000, (p) => Math.floor(p.divs || 0), 2],
      rivale: ['award', 'Der Stärkere', 'Übernimm eine ganze Rivalenfirma', 1, 100000, (p, l, w) => Object.values(w.rivals).filter((r) => r.by === p.id).length, 3],
      miete: ['key-round', 'Vermieter', 'Besitze fünf Mietshäuser', 5, 4000, (p, l) => l.filter((b) => b.type === 'mietshaus').length, 1],
      berühmt: ['megaphone', 'Stadtgespräch', 'Erreiche 80 % Bekanntheit', 80, 30000, (p) => Math.floor(p.fame || 0), 3],
    };
    let beat = 0;
    const state = (w, p) => { const l = owned(w, p.id), o = {}; for (const k in LIST) o[k] = Math.min(LIST[k][3], LIST[k][5](p, l, w) || 0); return o; };
    function check(w, p, quiet) {
      const got = p.badges || (p.badges = {}), s = state(w, p);
      for (const k in LIST) if (!got[k] && s[k] >= LIST[k][3]) { got[k] = w.now; const B = LIST[k]; if (!quiet) { p.cash += B[4]; K.earn(p, B[4]); p.fame = Math.min(100, (p.fame || 0) + B[6]); note(w, p.id, 'Neues Abzeichen: ' + B[1] + '. Belohnung: ' + eur(B[4]), 'abzeichen:' + k); } }
    }
    function step(w, m) { beat += m; if (beat < 0.05) return; beat = 0; for (const id in w.players) if (!w.players[id].starter) check(w, w.players[id]); }
    /** Alte Spielstände: Was schon geschafft ist, liegt still im Album. */
    function attach(w) { for (const p of Object.values(w.players)) if (!p.badges && !p.starter) check(w, p, true); }
    return { LIST, step, attach, view: state };
  };
});
