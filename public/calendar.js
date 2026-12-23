/* Kalender: Ein Spieljahr dauert 16 Spieltage, also 160 Minuten. Daraus folgen Jahreszeiten, Schnee, Laub und Feste.
   Alles lässt sich an jedem Ort aus der Uhrzeit berechnen, gespeichert wird nichts. */
(function (root, factory) { if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else root.Calendar = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const YEAR = 16 * 600000, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Teil des Jahres von 0 (1. Januar) bis 1. */
  const at = (now) => ((now / YEAR + 0.47) % 1 + 1) % 1;
  // boost gilt für Waren und für Gäste: essen, film, zimmer, park, sport, fest
  const SEASONS = {
    fruehling: { name: 'Frühling', icon: 'flower-2', color: '#c0538a', boost: { holz: 1.35, stahl: 1.2, stoff: 1.15, park: 1.1 }, text: 'Alle bauen und renovieren. Holz und Stahl gehen besonders gut.' },
    sommer: { name: 'Sommer', icon: 'sun', color: '#b8790a', boost: { eis: 1.7, wasser: 1.3, zimmer: 1.25, park: 1.3, kraftstoff: 1.15, film: 0.85, moebel: 0.9 }, text: 'Eis und Wasser sind gefragt, viele machen Urlaub.' },
    herbst: { name: 'Herbst', icon: 'leaf', color: '#b45f12', boost: { sneaker: 1.25, stoff: 1.2, lebensmittel: 1.1, film: 1.15, eis: 0.85 }, text: 'Neue Schuhe, volle Kinos und viel Hunger.' },
    winter: { name: 'Winter', icon: 'snowflake', color: '#2f75b8', boost: { moebel: 1.2, lebensmittel: 1.15, strom: 1.3, film: 1.3, eis: 0.55, park: 0.7, holz: 0.8 }, text: 'Kaum jemand kauft Eis. Dafür brauchen alle Strom und gehen ins Kino.' },
    tropen: { name: 'Immer warm', icon: 'sun', color: '#b8790a', boost: { eis: 1.15, wasser: 1.1 }, text: 'Hier gibt es keine Jahreszeiten.' },
  };
  const FESTE = {
    ostern: { name: 'Frühlingsfest', icon: 'flower-2', color: '#c0538a', from: 0.27, to: 0.315, boost: { eis: 1.3, lebensmittel: 1.4, milch: 1.4, park: 1.4, essen: 1.3, fest: 2.6 }, text: 'Bunte Eier und Blumen vor allen Läden.' },
    sommerfest: { name: 'Sommerfest', icon: 'party-popper', color: '#c25a08', from: 0.54, to: 0.585, boost: { eis: 1.6, wasser: 1.5, essen: 1.3, park: 1.4, zimmer: 1.3, fest: 2.6 }, text: 'Lampions in den Straßen, alle sind draußen.' },
    halloween: { name: 'Halloween', icon: 'ghost', color: '#8a4a10', from: 0.81, to: 0.85, boost: { lebensmittel: 1.5, stoff: 1.5, film: 1.6, park: 1.4, fest: 2.6 }, text: 'Kürbisse vor jeder Tür, im Kino läuft Gruseliges.' },
    advent: { name: 'Weihnachtszeit', icon: 'gift', color: '#a92716', from: 0.915, to: 0.985, boost: { sneaker: 1.6, moebel: 1.4, lebensmittel: 1.5, milch: 1.3, stoff: 1.3, autos: 1.3, essen: 1.3, fest: 3 }, text: 'Alle kaufen Geschenke. Festplätze werden zu Weihnachtsmärkten.' },
    silvester: { name: 'Silvester', icon: 'sparkles', color: '#5b3fa0', from: 0.985, to: 1.006, boost: { lebensmittel: 1.6, wasser: 1.3, essen: 1.7, zimmer: 1.5, fest: 2.6 }, text: 'Feuerwerk über der ganzen Stadt.' },
  };
  const warm = (pos) => Math.abs(pos[1]) < 23, turn = (pos, now) => (at(now) + (pos[1] < 0 ? 0.5 : 0)) % 1;
  function season(pos, now) { if (warm(pos)) return 'tropen'; const y = turn(pos, now); return y < 0.17 || y >= 0.92 ? 'winter' : y < 0.42 ? 'fruehling' : y < 0.67 ? 'sommer' : 'herbst'; }
  const festival = (now) => { const y = at(now); for (const k in FESTE) { const f = FESTE[k]; if (y >= f.from && y < f.to || y + 1 < f.to) return k; } return ''; };
  /** Millisekunden, bis das laufende Fest endet. */
  const left = (k, now) => { const y = at(now), f = FESTE[k]; return ((f.to - (y + 1 < f.to ? y + 1 : y)) * YEAR); };
  /** Die nächsten Feste mit der Zeit bis zum Beginn. */
  const coming = (now) => Object.keys(FESTE).map((k) => ({ k, ms: ((FESTE[k].from - at(now) + 1) % 1) * YEAR })).sort((a, b) => a.ms - b.ms);
  /** +1 = tiefster Winter, -1 = Hochsommer. Berücksichtigt die Südhalbkugel. */
  const cold = (pos, now) => Math.cos((turn(pos, now) + 0.027) * TAU);
  const snow = (pos, now) => clamp((Math.abs(pos[1]) + cold(pos, now) * 16 - 61) / 5, 0, 1);
  /** Wie bunt das Laub ist und wie viel gerade blüht, jeweils 0 bis 1. */
  function leaves(pos, now) { if (Math.abs(pos[1]) < 28) return { fall: 0, bloom: 0 }; const y = turn(pos, now); return { fall: clamp((y - 0.68) / 0.08, 0, 1) * clamp((0.98 - y) / 0.07, 0.35, 1) + (y < 0.2 ? clamp((0.2 - y) / 0.05, 0, 0.35) : 0), bloom: clamp((y - 0.23) / 0.05, 0, 1) * clamp((0.42 - y) / 0.05, 0, 1) }; }
  const made = {};
  /** Wie viel mehr oder weniger jetzt verkauft wird. Immer dasselbe Objekt je Jahreszeit und Fest. */
  function boost(pos, now) {
    const s = season(pos, now), f = festival(now), k = s + f; if (made[k]) return made[k]; const o = Object.assign({}, SEASONS[s].boost); if (f) for (const g in FESTE[f].boost) o[g] = +((o[g] || 1) * FESTE[f].boost[g]).toFixed(2); return made[k] = o;
  }
  /** Neigung der Sonne im Bogenmaß. */
  const tilt = (now) => -23.44 * Math.PI / 180 * Math.cos((at(now) + 0.027) * TAU);
  return { YEAR, SEASONS, FESTE, at, season, festival, left, coming, cold, snow, leaves, boost, tilt };
});
