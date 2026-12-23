/* Map-Tycoon: die Spielregeln.
   Dieselbe Datei läuft im Server (Mehrspieler) und im Browser (Solo).
   Alle Mengen gelten pro echter Minute. Ein Spieltag dauert 10 Minuten. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./geodata.js'), require('./concern.js'), require('./affairs.js'), require('./travel.js'), require('./people.js'), require('./leisure.js'), require('./calendar.js'), require('./stocks.js'), require('./ledger.js'), require('./decor.js'), require('./nature.js'), require('./badges.js'), require('./motor.js'), require('./webshop.js'), require('./clients.js'), require('./estate.js'), require('./folk.js'), require('./hours.js'), require('./deals.js'), require('./services.js'), require('./phone.js'));
  else root.Engine = factory(root.GEO, root.Concern, root.Affairs, root.Travel, root.People, root.Leisure, root.Calendar, root.Stocks, root.Ledger, root.Decor, root.Nature, root.Badges, root.Motor, root.Webshop, root.Clients, root.Estate, root.Folk, root.Hours, root.Deals, root.Services, root.Phone);
})(typeof self !== 'undefined' ? self : this, function (GEO, Concern, Affairs, Travel, People, Leisure, Calendar, Stocks, Ledger, Decor, Nature, Badges, Motor, Webshop, Clients, Estate, Folk, Hours, Deals, Services, Phone) {
  'use strict';

  const DAY_MS = 10 * 60 * 1000;
  const MAX_LEVEL = 5;
  const START_CASH = 1500;
  const BUY = 0.62, SELL = 0.5;          // Großhandel: Einkauf und Verkauf, gemessen am Ladenpreis
  const FEE = 0.02;                      // Marktgebühr
  const NPC = 'npc';

  const GOODS = {
    eis:         { name: 'Eis',          unit: 'Portion', price: 3,   icon: 'ice-cream-cone' },
    milch:       { name: 'Milch',        unit: 'l',         price: 4,   icon: 'milk' },
    getreide:    { name: 'Getreide',     unit: 'Sack',      price: 6,   icon: 'wheat' },
    wasser:      { name: 'Trinkwasser',  unit: 'm³',        price: 1.5, icon: 'droplets' },
    lebensmittel:{ name: 'Lebensmittel', unit: 'Kiste',    price: 14,  icon: 'shopping-basket' },
    holz:        { name: 'Holz',         unit: 'Brett',   price: 12,  icon: 'trees' },
    baumwolle:   { name: 'Baumwolle',    unit: 'Ballen',    price: 9,   icon: 'cloud' },
    kautschuk:   { name: 'Kautschuk',    unit: 'Fass',    price: 10,  icon: 'circle-dot' },
    erz:         { name: 'Eisenerz',     unit: 't',         price: 8,   icon: 'mountain' },
    stoff:       { name: 'Stoff',        unit: 'Rolle',    price: 26,  icon: 'shirt' },
    stahl:       { name: 'Stahl',        unit: 'Träger',    price: 30,  icon: 'cylinder' },
    sneaker:     { name: 'Sneaker',      unit: 'Paar',      price: 95,  icon: 'footprints' },
    moebel:      { name: 'Möbel',        unit: 'Stück',     price: 180, icon: 'sofa' },
    kraftstoff:  { name: 'Kraftstoff',   unit: 'Fass',      price: 38,  icon: 'fuel' },
    altstoff:    { name: 'Altstoffe',    unit: 't',         price: 4,   icon: 'recycle' },
    autos:       { name: 'Autos',        unit: 'Auto',      price: 9000, icon: 'car' },
    strom:       { name: 'Strom',        unit: 'MWh',       price: 80,  icon: 'zap' },
  };

  // sell = Laden; out/in = Produktion; climate = passende Breitengrade
  const TYPES = {
    eiswagen:   { name: 'Eiswagen',          group: 'Lebensmittel', cost: 900,   icon: 'ice-cream-cone', sell: { eis: 14 }, mobile: true, text: 'Klein, günstig und jederzeit umstellbar.' },
    materialstand:{ name: 'Materialstand',   group: 'Geschäfte', cost: 1000,  icon: 'package',        sell: { holz: 1.5, stoff: 0.5, stahl: 0.4 }, mobile: true, text: 'Handel mit Material, jederzeit umstellbar.' },
    kiosk:      { name: 'Kiosk',             group: 'Lebensmittel', staff: [2, 4], cost: 2800,  icon: 'store',          sell: { eis: 8, lebensmittel: 4, wasser: 10 }, text: 'Snacks, Eis und Wasser für die Nachbarschaft.' },
    baumarkt:   { name: 'Baumarkt',          group: 'Geschäfte', staff: [5, 7], cost: 6500,  icon: 'hammer',         sell: { holz: 9, stahl: 4, stoff: 3 }, text: 'Baumaterial in großen Mengen.' },
    sneakerladen:{ name: 'Sneakerladen',     group: 'Geschäfte', staff: [3, 8], cost: 7200,  icon: 'footprints',     sell: { sneaker: 3 }, text: 'Wenig Stückzahl, viel Marge.' },
    supermarkt: { name: 'Supermarkt',        group: 'Lebensmittel', staff: [6, 7], cost: 9600, icon: 'shopping-cart',  sell: { lebensmittel: 18, milch: 14, wasser: 25, eis: 12 }, text: 'Viele Waren, viele Kunden, viel Nachschub.' },
    moebelhaus: { name: 'Möbelhaus',         group: 'Geschäfte', staff: [4, 10], cost: 12800, icon: 'sofa',           sell: { moebel: 2.4 }, text: 'Teure Ware für Großstädte.' },

    tankstelle: { name: 'Tankstelle',        group: 'Freizeit', staff: [2, 5], cost: 8500, icon: 'fuel', sell: { kraftstoff: 7, lebensmittel: 3 }, free: true, text: 'Kraftstoff und Snacks für alle, die unterwegs sind.' },
    restaurant: { name: 'Restaurant',        group: 'Freizeit', staff: [4, 6], cost: 9000, icon: 'utensils', guests: { n: 12, price: 15, kind: 'essen' }, in: { lebensmittel: 5, wasser: 5 }, text: 'Kocht aus deinen Lebensmitteln Essen für viele Gäste.' },
    kino:       { name: 'Kino',              group: 'Freizeit', staff: [3, 6], cost: 15000, icon: 'clapperboard', guests: { n: 20, price: 13, kind: 'film', when: 'abend' }, in: { lebensmittel: 2, strom: 0.1 }, text: 'Filme und Popcorn. Abends ist es am vollsten.' },
    hotel:      { name: 'Hotel',             group: 'Freizeit', staff: [5, 7], cost: 24000, icon: 'hotel', guests: { n: 6, price: 62, kind: 'zimmer' }, in: { lebensmittel: 2, wasser: 8, strom: 0.15 }, text: 'Zimmer mit Pool. Lohnt sich besonders neben einem Wahrzeichen.' },
    autohaus:   { name: 'Autohaus',          group: 'Freizeit', staff: [4, 12], cost: 42000, icon: 'car', sell: { autos: 0.16 }, free: true, text: 'Wenige Kunden, aber jeder Verkauf bringt Tausende.' },
    freizeitpark:{ name: 'Freizeitpark',     group: 'Freizeit', staff: [10, 8], cost: 150000, icon: 'roller-coaster', guests: { n: 95, price: 26, kind: 'park' }, in: { lebensmittel: 12, wasser: 15, strom: 1 }, text: 'Achterbahn, Karussell und Schloss. Braucht viel Platz.' },
    stadion:    { name: 'Stadion',           group: 'Freizeit', staff: [12, 9], cost: 340000, icon: 'goal', guests: { n: 170, price: 30, kind: 'sport', when: 'spiel' }, in: { lebensmittel: 18, wasser: 24, strom: 1.5 }, text: 'Bei jedem Spiel strömen Tausende herein, dazwischen ist es leer.' },

    riesenrad:  { name: 'Das Große Rad',     group: 'Wahrzeichen', once: true, cost: 130000, icon: 'ferris-wheel', guests: { n: 45, price: 22, kind: 'welt1' }, text: 'Dreht sich 90 Meter hoch über der Stadt.' },
    opernhaus:  { name: 'Muscheloper',       group: 'Wahrzeichen', once: true, cost: 380000, icon: 'music', guests: { n: 56, price: 50, kind: 'welt2' }, text: 'Weiße Dächer wie Muscheln, mitten in einem Wasserbecken.' },
    statue:     { name: 'Hüterin der Welt',  group: 'Wahrzeichen', once: true, cost: 750000, icon: 'landmark', guests: { n: 125, price: 45, kind: 'welt3' }, text: 'Eine riesige Statue, die die Weltkugel in die Höhe hält.' },
    himmelsturm:{ name: 'Himmelsturm',       group: 'Wahrzeichen', once: true, cost: 1.7e6, icon: 'tower-control', guests: { n: 225, price: 55, kind: 'welt4' }, text: 'Ein Turm aus Stahl, 200 Meter hoch, nachts weithin zu sehen.' },
    glaspyramide:{ name: 'Kristallpyramide', group: 'Wahrzeichen', once: true, cost: 4.5e6, icon: 'gem', guests: { n: 420, price: 75, kind: 'welt5' }, text: 'Glas, Wasser und Licht. Das teuerste Museum der Welt.' },

    bauernhof:  { name: 'Bauernhof',         group: 'Rohstoffe', cost: 1800, icon: 'wheat',   out: { getreide: 12 }, climate: [15, 60], text: 'Baut Getreide an.' },
    milchhof:   { name: 'Milchhof',          group: 'Rohstoffe', cost: 1800, icon: 'milk',    out: { milch: 18 }, climate: [20, 65], text: 'Liefert Milch für Läden, Eis und Lebensmittel.' },
    forst:      { name: 'Forstbetrieb',      group: 'Rohstoffe', cost: 2200, icon: 'trees',   out: { holz: 7 }, climate: [0, 68], text: 'Holz für Baumärkte und Möbel.' },
    baumwollfeld:{ name: 'Baumwollplantage', group: 'Rohstoffe', cost: 2600, icon: 'cloud',   out: { baumwolle: 10 }, climate: [0, 40], text: 'Braucht ein warmes Klima.' },
    kautschukplantage:{ name: 'Kautschukplantage', group: 'Rohstoffe', cost: 2800, icon: 'sprout', out: { kautschuk: 10 }, climate: [0, 24], text: 'Wächst nur in den Tropen gut.' },
    mine:       { name: 'Eisenmine',         group: 'Rohstoffe', cost: 3200, icon: 'pickaxe', out: { erz: 14 }, in: { strom: 0.1 }, text: 'Fördert Eisenerz für das Stahlwerk.' },

    mietshaus:  { name: 'Mietshaus',         group: 'Wohnen', cost: 1500, icon: 'building-2', rent: 4.5, text: 'Kaufe ein Wohnhaus und vermiete es. Wer schon drin wohnt, kann bleiben.' },
    wohnturm:   { name: 'Wohnhochhaus',      group: 'Wohnen', cost: 70000, icon: 'building-2', rent: 17, tower: 4, free: true, text: 'Wächst mit Kran und Bauarbeitern Etage für Etage in die Höhe. Oben gibt es einen Pool.' },
    bueroturm:  { name: 'Bürohochhaus',      group: 'Wohnen', cost: 210000, icon: 'building-2', rent: 60, tower: 3, free: true, text: 'Firmen mieten hier ganze Büros und zahlen viel. Lohnt sich vor allem in reichen Städten.' },

    stromspeicher:{ name: 'Stromspeicher',   group: 'Strom', cost: 900, icon: 'battery-charging', out: { strom: 1 }, power: 'hub', text: 'Sammelt den Strom deiner Solarpanels und Windräder. Die stellst du danach selbst auf Felder, bis 800 m weit oder mit Strommasten noch weiter.' },
    ladepark:   { name: 'Ladepark',          group: 'Strom', cost: 1600, icon: 'plug-zap', charge: 0.62, text: 'Vier Ladesäulen für Elektroautos. Mit eigenem Strom aus deinem Speicher verdienst du am meisten.' },
    wasserkraft:{ name: 'Wasserkraftwerk',   group: 'Strom', cost: 16000, icon: 'waves', out: { strom: 13 }, river: true, text: 'Läuft Tag und Nacht ganz sauber. Braucht einen Fluss, See oder das Meer direkt daneben.' },
    biogas:     { name: 'Biogasanlage',      group: 'Strom', cost: 7000, icon: 'leaf', out: { strom: 7 }, in: { getreide: 6 }, text: 'Macht aus Getreide Strom, auch bei Nacht und Flaute. Lohnt sich mit eigenem Bauernhof.' },
    gaskraft:   { name: 'Gaskraftwerk',      group: 'Strom', staff: [6, 7], cost: 95000, icon: 'flame', out: { strom: 90 }, in: { kraftstoff: 24 }, text: 'Liefert riesige Mengen Strom, macht aber viel Dreck. Ein Filter hilft.' },
    solarturm:  { name: 'Solarturm',         group: 'Strom', cost: 170000, icon: 'sun', out: { strom: 170 }, sunny: true, text: 'Hunderte Spiegel lenken die Sonne auf die Turmspitze. Ganz sauber, am besten in sonnigen Ländern.' },
    brunnen:    { name: 'Brunnen',           group: 'Wasser', cost: 700, icon: 'droplets', out: { wasser: 9 }, text: 'Kleiner Anfang mit Trinkwasser, ganz ohne Strom.' },
    wasserwerk: { name: 'Wasseraufbereitung', group: 'Wasser', cost: 2500, icon: 'droplets', out: { wasser: 60 }, in: { strom: 0.15 }, text: 'Trinkwasser für Haushalte, Läden und Fabriken.' },

    eisfabrik:  { name: 'Eisfabrik',         group: 'Fabriken', staff: [2, 2], cost: 4500,  icon: 'ice-cream-cone', out: { eis: 64 }, in: { milch: 10, wasser: 6, strom: 0.1 }, text: 'Macht aus Milch und Wasser Eis.' },
    weberei:    { name: 'Weberei',           group: 'Fabriken', staff: [2, 3], cost: 7000,  icon: 'shirt',      out: { stoff: 13 }, in: { baumwolle: 12, strom: 0.2 }, text: 'Webt Baumwolle zu Stoff.' },
    lebensmittelfabrik:{ name: 'Lebensmittelfabrik', group: 'Fabriken', staff: [3, 2], cost: 8000, icon: 'cookie', out: { lebensmittel: 30 }, in: { getreide: 12, milch: 6, wasser: 10, strom: 0.15 }, text: 'Beliefert Kioske und Supermärkte.' },
    stahlwerk:  { name: 'Stahlwerk',         group: 'Fabriken', staff: [3, 3], cost: 9500,  icon: 'factory',    out: { stahl: 18 }, in: { erz: 16, strom: 0.4 }, text: 'Schmilzt Erz zu Stahl und braucht viel Strom.' },
    sneakerfabrik:{ name: 'Sneakerfabrik',   group: 'Fabriken', staff: [4, 6], cost: 18000, icon: 'footprints', out: { sneaker: 9 }, in: { stoff: 6, kautschuk: 6, strom: 0.3 }, text: 'Näht Sneaker aus Stoff und Kautschuk.' },
    moebelfabrik:{ name: 'Möbelfabrik',      group: 'Fabriken', staff: [4, 6], cost: 22000, icon: 'sofa',       out: { moebel: 6 }, in: { holz: 16, stahl: 4, strom: 0.3 }, text: 'Baut Möbel aus Holz und Stahl.' },

    autofabrik: { name: 'Autofabrik',        group: 'Fabriken', staff: [8, 7], cost: 60000, icon: 'car', out: { autos: 0.34 }, in: { stahl: 26, kautschuk: 16, stoff: 6, strom: 1 }, text: 'Baut aus Stahl und Kautschuk Autos für dein Autohaus und die ganze Welt.' },

    haltestelle:{ name: 'Haltestelle',       group: 'Stadt', cost: 1500, icon: 'bus', gift: 0.02, honor: 1, text: 'Ein schönes Glasdach für alle, die auf den Bus warten.' },
    spielplatz: { name: 'Spielplatz',        group: 'Stadt', cost: 4000, icon: 'blocks', gift: 0.04, honor: 2, text: 'Rutsche, Schaukel und Klettergerüst. Familien ziehen gern hierher.' },
    park:       { name: 'Stadtpark',         group: 'Stadt', cost: 12000, icon: 'trees', gift: 0.07, honor: 4, text: 'Teich, Pavillon und viele Bäume. Macht außerdem die Luft im Viertel sauber.' },
    schule:     { name: 'Schule',            group: 'Stadt', cost: 45000, icon: 'graduation-cap', gift: 0.12, honor: 8, text: 'Mit Schulhof und eigenem Bus. Das bringt die meisten neuen Einwohner.' },

    taxizentrale:{ name: 'Taxizentrale',     group: 'Dienste', staff: [2, 5], cost: 7500, icon: 'car-taxi-front', svc: 'taxi', free: true, text: 'Leute rufen an, deine Taxis holen sie ab. Nachts und bei Regen klingelt das Telefon am meisten.' },
    busbahnhof: { name: 'Busbahnhof',        group: 'Dienste', staff: [3, 6], cost: 19000, icon: 'bus-front', svc: 'bus', free: true, text: 'Du legst deine eigene Buslinie an. Läden an deinen Haltestellen bekommen mehr Kunden.' },
    muellabfuhr:{ name: 'Müllabfuhr',        group: 'Dienste', staff: [3, 5], cost: 14000, icon: 'trash-2', svc: 'muell', free: true, gets: 'altstoff', text: 'Die Stadt bezahlt dich für jede geleerte Tonne. Das Viertel wird sauberer und du sammelst Altstoffe.' },
    recyclinghof:{ name: 'Recyclinghof',     group: 'Dienste', staff: [3, 4], cost: 18000, icon: 'recycle', out: { stahl: 15 }, in: { altstoff: 16, strom: 0.15 }, text: 'Macht aus Altstoffen neuen Stahl. Die holst du von deiner Müllabfuhr oder kaufst sie dazu. Gut für die Luft.' },

    lager:      { name: 'Lagerhaus',         group: 'Logistik', cost: 2000,  icon: 'warehouse',  store: 1000, text: 'Lagert alle Waren. Gut zum Handeln zwischen Ländern.' },
    betriebshof:{ name: 'Betriebshof',       group: 'Logistik', cost: 15000, icon: 'warehouse', fleet: true, text: 'Zehn Stellplätze mehr, billiger Sprit und eine eigene Werkstatt. Freie Fahrzeuge mit Fahrer verdienen hier Geld mit Aufträgen für andere.' },
    paketzentrum:{ name: 'Paketzentrum',     group: 'Logistik', staff: [4, 6], cost: 24000, icon: 'package-open', web: true, free: true, sell: { sneaker: 3.6, moebel: 1.2, stoff: 5, lebensmittel: 15 }, text: 'Dein eigener Onlineshop. Die Leute bestellen im Internet, deine Lieferwagen bringen ihnen die Pakete nach Hause.' },
    hafen:      { name: 'Hafen',             group: 'Logistik', cost: 30000, icon: 'ship', store: 2000, line: 'see', text: 'Deine Schiffe fahren um die Welt, bringen Fracht und verkaufen deine Waren in Übersee. Braucht das Meer in der Nähe.' },
    flughafen:  { name: 'Flughafen',         group: 'Logistik', cost: 90000, icon: 'plane', store: 800, line: 'luft', text: 'Flugzeuge sind schneller als Schiffe und verdienen mehr, laden aber weniger.' },
    festplatz:  { name: 'Festplatz',         group: 'Freizeit', staff: [2, 5], cost: 6500, icon: 'tent', guests: { n: 15, price: 10, kind: 'fest', when: 'fest' }, in: { lebensmittel: 3 }, text: 'Verwandelt sich mit der Jahreszeit, im Winter in einen Weihnachtsmarkt. Bei Festen ist hier am meisten los.' },
    zentrale:   { name: 'Firmenzentrale',    group: 'Zentrale', cost: 6000, icon: 'building-2', text: 'Dein eigenes Hochhaus. Es wächst mit deinem Vermögen, bringt allen Läden mehr Kunden und hat ein Labor.' },
  };

  // Solarpanels und Windräder: gehören zu einem Stromspeicher. rate = MWh pro Minute bei voller Leistung,
  // gap = Mindestabstand in Metern, step = Abstand in einer Reihe, even < 1 = gleichmäßiger bei wenig Sonne oder Wind
  const UNITS = {
    solar:  { kind: 'solar', stage: 1, next: 'solar2', name: 'Solarpanel', many: 'Solarpanels', cost: 150, rate: 0.25, even: 1, gap: 7, step: 8.6, icon: 'sun', text: 'Günstiger Einstieg.' },
    solar2: { kind: 'solar', stage: 2, next: 'solar3', name: 'Hochleistungspanel', many: 'Hochleistungspanels', cost: 420, rate: 0.5, even: 1, gap: 7, step: 8.6, icon: 'sun', text: 'Doppelter Strom auf gleichem Platz.' },
    solar3: { kind: 'solar', stage: 3, name: 'Sonnenfolger', many: 'Sonnenfolger', cost: 1100, rate: 0.85, even: 0.6, gap: 7, step: 8.6, icon: 'sun', text: 'Dreht sich mit der Sonne und liefert auch morgens und abends viel.' },
    wind1:  { kind: 'wind', stage: 1, next: 'wind', name: 'Kleinwindrad', many: 'Kleinwindräder', cost: 350, rate: 0.16, even: 1, gap: 14, step: 18, icon: 'fan', text: 'Passt fast überall hin, läuft auch nachts.' },
    wind:   { kind: 'wind', stage: 2, next: 'wind3', name: 'Windrad', many: 'Windräder', cost: 1300, rate: 0.7, even: 1, gap: 60, step: 75, icon: 'fan', text: 'Braucht 60 m Abstand zum nächsten.' },
    wind3:  { kind: 'wind', stage: 3, name: 'Großwindrad', many: 'Großwindräder', cost: 3800, rate: 1.9, even: 0.7, gap: 110, step: 125, icon: 'fan', text: 'Ragt in den stetigen Wind weit oben. Braucht 110 m Abstand.' },
  };
  const HUB_KM = 0.8, CHARGE = 1.65;  // CHARGE = Aufschlag an der Ladesäule
  const MAST = { cost: 40, km: 0.3, step: 0.09, max: 80, far: 1.5 };  // Strommast: km = so weit dürfen Anlagen weg stehen, step = Abstand der Masten, far = längste neue Leitung
  /** Hängt dieser Ort am Speicher? Entweder nah genug am Speicher selbst oder an einem Strommast. */
  const wired = (b, q, poles) => distKm(q, b.pos) <= HUB_KM || (poles || b.poles || []).some((p) => distKm(q, p) <= MAST.km);
  const mastCost = (b) => Math.round(MAST.cost * siteGround(b));
  const maxUnits = (b) => 40 + 40 * b.level;

  const GOALS = [
    { id: 'verkauf', text: 'Nimm 100 € mit Verkäufen ein',           reward: 200,  done: (p) => p.earned >= 100 },
    { id: 'zwei',    text: 'Besitze zwei Firmen',                    reward: 400,  done: (p, w) => owned(w, p.id).length >= 2 },
    { id: 'strom',   text: 'Verkaufe eigenen Strom oder eigenes Wasser an Haushalte', reward: 600, done: (p) => p.utility > 0 },
    { id: 'handel',  text: 'Schließe einen Handel auf dem Markt ab', reward: 600,  done: (p) => p.trades > 0 },
    { id: 'ausbau',  text: 'Baue eine Firma auf Stufe 3 aus',        reward: 1000, done: (p, w) => owned(w, p.id).some((b) => b.level >= 3) },
    { id: 'personal', text: 'Stelle jemanden in einem deiner Läden ein', reward: 500,  done: (p, w) => owned(w, p.id).some((b) => b.staff && b.staff.length) },
    { id: 'fabrik',  text: 'Betreibe eine Fabrik',                   reward: 1500, done: (p, w) => owned(w, p.id).some((b) => TYPES[b.type].group === 'Fabriken') },
    { id: 'global',  text: 'Besitze Firmen in drei Ländern',         reward: 3000, done: (p, w) => new Set(owned(w, p.id).map((b) => b.country)).size >= 3 },
    { id: 'reich',   text: 'Erreiche ein Vermögen von 100.000 €',    reward: 10000, done: (p, w) => netWorth(w, p.id) >= 100000 },
  ];

  // ---------- Geografie ----------
  const rad = Math.PI / 180;
  function distKm(a, b) {
    const s = Math.sin((b[1] - a[1]) * rad / 2), t = Math.sin((b[0] - a[0]) * rad / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(s * s + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * t * t)));
  }
  const cityGrid = new Map();
  GEO.cities.forEach((c) => {
    const k = Math.floor(c[1] / 2) + ',' + Math.floor(c[2] / 2);
    if (!cityGrid.has(k)) cityGrid.set(k, []);
    cityGrid.get(k).push(c);
  });
  function citiesNear(pos) {
    const out = [], gy = Math.floor(pos[1] / 2);
    const dx = Math.min(12, Math.ceil(1 / Math.max(0.1, Math.cos(pos[1] * rad)))), gx = Math.floor(pos[0] / 2);
    for (let y = gy - 1; y <= gy + 1; y++) for (let x = gx - dx; x <= gx + dx; x++) {
      const cell = cityGrid.get(((x + 90 + 360) % 180 - 90) + ',' + y);
      if (cell) out.push(...cell);
    }
    return out;
  }
  const boxes = GEO.land.map((mp) => mp.map((poly) => {
    const b = [180, 90, -180, -90];
    for (const [x, y] of poly[0]) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    return b;
  }));
  function inRing(p, r) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  }
  function countryAt(p) {
    for (let i = 0; i < GEO.land.length; i++) for (let k = 0; k < GEO.land[i].length; k++) {
      const b = boxes[i][k];
      if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) continue;
      const poly = GEO.land[i][k];
      if (inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h))) return i;
    }
    return -1;
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** Alles, was ein Standort ausmacht: Stadt, Land, Kundschaft, Preise, Wind. */
  function siteInfo(pos) {
    let people = 1500, near = null, nearD = 1e9;
    for (const c of citiesNear(pos)) {
      const d = distKm(pos, [c[1], c[2]]), r = 4 + 0.006 * Math.sqrt(c[3]);
      people += c[3] * Math.exp(-(d / r) * (d / r));
      if (d < nearD) { nearD = d; near = c; }
    }
    let country = countryAt(pos);
    if (country < 0 && near && nearD < 15) country = near[4];
    const wealth = country >= 0 ? GEO.countries[country][1] : 1;
    const demand = clamp(Math.pow(people / 500000, 0.3), 0.15, 2.5);
    const cell = Math.round(pos[0] * 2) + ',' + Math.round(pos[1] * 2);
    return {
      land: country >= 0, country, countryName: country >= 0 ? GEO.countries[country][0] : 'Meer',
      city: near && nearD < 40 ? near[0] : null, people: Math.round(people), demand, wealth,
      ground: 0.5 + demand * wealth * 0.35,
      wind: clamp(0.35 + hash('wind' + cell) * 0.6 + Math.abs(pos[1]) / 160, 0.35, 1.3),
    };
  }
  function goodFactor(good, country, now) {
    const place = 0.86 + 0.28 * hash(good + ':' + country);
    const wave = 1 + 0.12 * Math.sin(now / 540000 + hash(good) * 6.28) + 0.06 * Math.sin(now / 170000 + hash('x' + good) * 6.28);
    return place * wave;
  }
  /** Ladenpreis einer Ware an einem Standort. */
  const localPrice = (good, site, now) => GOODS[good].price * goodFactor(good, site.country, now) * Math.sqrt(site.wealth);
  const worldPrice = (good, site, now) => GOODS[good].price * goodFactor(good, site.country, now);

  /** Höhe der Sonne: 1 = senkrecht oben, 0 = Horizont, negativ = Nacht. */
  function sunHeight(pos, now) {
    const h = ((now % DAY_MS) / DAY_MS * 24 + pos[0] / 15 - 12) * 15 * rad;
    const decl = Calendar.tilt(now);
    return Math.sin(pos[1] * rad) * Math.sin(decl) + Math.cos(pos[1] * rad) * Math.cos(decl) * Math.cos(h);
  }
  const sunAt = (pos, now) => Math.max(0, sunHeight(pos, now));

  // Wetter: weiches Rauschen über Ort und Zeit. Überall gleich berechenbar, deshalb muss nichts gespeichert werden.
  const grain = (x, y, t, k) => { let h = Math.imul(((x % 720) + 720) % 720, 374761393) ^ Math.imul(y + 999, 668265263) ^ Math.imul(t, 1274126177) ^ Math.imul(k, 1597334677); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 15, 2246822519); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function smooth(x, y, t, k) {
    const X = Math.floor(x), Y = Math.floor(y), T = Math.floor(t), e = (v) => v * v * (3 - 2 * v), a = e(x - X), b = e(y - Y), c = e(t - T); let s = 0;
    for (let i = 0; i < 8; i++) s += grain(X + (i & 1), Y + (i >> 1 & 1), T + (i >> 2), k) * (i & 1 ? a : 1 - a) * (i & 2 ? b : 1 - b) * (i & 4 ? c : 1 - c);
    return s;
  }
  /** Bewölkung von 0 bis 1. Gebiete sind einige hundert Kilometer groß und ändern sich etwa alle fünf Minuten. */
  const cloudAt = (pos, now) => { const t = now / DAY_MS, c = clamp((smooth(pos[0] / 6, pos[1] / 4, t * 1.7, 1) * 0.68 + smooth(pos[0] / 2, pos[1] / 1.4, t * 2.6, 2) * 0.32 - 0.24) * 1.75, 0, 1); if (!fronts.length) return c; const f = front(pos); return f ? c + ((f.kind === 'sturm' ? 0.97 : 0.06) - c) * f.n : c; };
  // Wetterlagen aus Ereignissen: Sturm oder Hitzewelle, am Rand weich auslaufend
  let fronts = []; const setFronts = (l) => { fronts = l; };
  const front = (pos) => { let best = null; for (const f of fronts) { const n = clamp((1.15 - distKm(f.pos, pos) / f.km) / 0.3, 0, 1) * f.f; if (n > 0 && (!best || n > best.n)) best = { kind: f.kind, n }; } return best; };
  /** Wetter an einem Ort. sun und wind sind die Faktoren für Solar und Windkraft, im langen Mittel etwa 1. */
  function weather(pos, now) {
    const cloud = cloudAt(pos, now), far = fronts.length ? front(pos) : null, gust = Math.max(smooth(pos[0] / 7, pos[1] / 5, now / DAY_MS * 2.1, 3), far && far.kind === 'sturm' ? far.n : 0), cold = Math.abs(pos[1]) + Calendar.cold(pos, now) * 14 > 60;
    const rain = clamp((cloud - 0.7) / 0.25, 0, 1), wind = 0.45 + gust * 0.9 + cloud * 0.25, storm = rain > 0.3 && wind > 1.22, kind = storm ? 'sturm' : rain > 0 ? (cold ? 'schnee' : 'regen') : cloud > 0.52 ? 'wolken' : cloud > 0.22 ? 'heiter' : 'klar';
    return { kind, name: far && far.kind === 'klar' && far.n > 0.5 ? 'Hitzewelle' : storm && cold ? 'Schneesturm' : { sturm: 'Sturm', schnee: 'Schnee', regen: 'Regen', wolken: 'Bewölkt', heiter: 'Leicht bewölkt', klar: 'Klar' }[kind], cloud, rain, snow: rain > 0 && cold, storm, wind, sun: 1.45 - 0.95 * cloud };
  }
  function efficiency(b, now) {
    const t = TYPES[b.type];
    if (t.power === 'hub') return b.broken ? 0 : unitOutput(b, now).total / power(b);
    if (t.sunny) return b.broken ? 0 : sunAt(b.pos, now) * weather(b.pos, now).sun * N.mod(b, 'sun'); if (t.river) { const s = weather(b.pos, now); return 0.9 + s.rain * 0.4; }
    return climateFit(b.type, b.pos);
  }
  const windAt = (b, now) => b.wind * weather(b.pos, now).wind;
  /** Aktuelle Leistung aller Panels und Windräder eines Speichers in MWh pro Minute. */
  function unitOutput(b, now) {
    const by = {}, sum = { solar: 0, wind: 0 }, count = { solar: 0, wind: 0 }, sky = weather(b.pos, now), sun = sunAt(b.pos, now) * sky.sun, wind = b.wind * sky.wind;
    for (const u of b.units || []) by[u[0]] = (by[u[0]] || 0) + 1;
    for (const k in by) { const u = UNITS[k]; count[u.kind] += by[k]; sum[u.kind] += by[k] * u.rate * Math.pow(u.kind === 'solar' ? sun : wind, u.even) * N.mod(b, u.kind === 'solar' ? 'sun' : 'wind'); }
    return { by, solar: count.solar, wind: count.wind, total: sum.solar + sum.wind, sunPower: sum.solar, windPower: sum.wind };
  }
  /** Mindestabstand zweier Anlagen: große Windräder halten auch von kleineren mehr Abstand. */
  const unitGap = (a, b) => (UNITS[a].kind === 'wind' && UNITS[b].kind === 'wind' ? (UNITS[a].gap + UNITS[b].gap) / 2 : Math.min(UNITS[a].gap, UNITS[b].gap));
  const unitsNear = (buildings, b) => buildings.filter((o) => o.units && Math.abs(o.pos[1] - b.pos[1]) < 0.05).flatMap((o) => o.units);
  /** Halbe Breite und Tiefe in Metern auf dem Boden. Gebäude in echten Häusern brauchen keinen eigenen Platz. */
  const SPACE = { taxizentrale: [20, 14], busbahnhof: [31, 22], muellabfuhr: [27, 20], recyclinghof: [30, 22], wohnturm: [21, 20], bueroturm: [21, 20], paketzentrum: [32, 24], betriebshof: [31, 23], wasserkraft: [24, 16], biogas: [21, 15], gaskraft: [37, 26], solarturm: [52, 44], park: [26, 21], spielplatz: [15, 12], schule: [30, 22], haltestelle: [8.6, 3.5], eiswagen: [5, 3], materialstand: [8.6, 4], bauernhof: [34, 29.1], milchhof: [34, 29.1], forst: [33.6, 28], baumwollfeld: [34, 29.1], kautschukplantage: [31, 28], mine: [33, 25], tankstelle: [19, 13.5], restaurant: [16, 13], festplatz: [22, 17], kino: [19, 16], hotel: [25, 20], autohaus: [24, 18], freizeitpark: [62, 46], stadion: [72, 60], riesenrad: [48, 24], opernhaus: [46, 36], statue: [26, 26], himmelsturm: [44, 44], glaspyramide: [52, 52], autofabrik: [33.9, 22], stromspeicher: [13, 8.5], ladepark: [10.8, 7.5], brunnen: [3.1, 3.1], wasserwerk: [33, 23], lager: [26.6, 20], hafen: [62, 46], flughafen: [150, 62], zentrale: [30, 30], solar: [3, 1.6], solar2: [4, 1.9], solar3: [4, 2.2], wind1: [2, 2], wind: [4, 4], wind3: [5, 5], mast: [1.2, 1.2], eisfabrik: [33.9, 22], weberei: [33.9, 22], lebensmittelfabrik: [33.9, 22], stahlwerk: [33.9, 22], sneakerfabrik: [33.9, 22], moebelfabrik: [33.9, 22] }, GAP = 2;
  const spaceOf = (type, level) => (SPACE[type] || [3, 3]).map((v) => v * (SPACE[type] && !UNITS[type] && type !== 'mast' ? 1 + ((level || 1) - 1) * 0.08 : 1));
  const metresTo = (a, b) => [(b[0] - a[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (b[1] - a[1]) * 110540];
  /** Alles vom Spiel Gebaute rund um einen Ort: [x, y, halbe Breite, halbe Tiefe, Drehung, Art] in Metern. skip = Firma, die nicht zählt. */
  function plots(world, pos, reach, skip) {
    const out = [], add = (p, [w, d], yaw, kind) => { if (Math.abs(p[1] - pos[1]) > 0.01) return; const [x, y] = metresTo(pos, p); if (Math.abs(x) < reach + w && Math.abs(y) < reach + d) out.push([x, y, w, d, yaw, kind]); };
    for (const t of world.towns ? Object.values(world.towns) : world.homes || []) for (const h of t.homes || [t]) add(h.pos, [13, 10], h.yaw, 'haus');
    for (const b of Object.values(world.buildings)) {
      if (b.id !== skip && !b.house) add(b.pos, spaceOf(b.type, b.level), 0, 'firma');
      for (const u of b.units || []) add([u[1], u[2]], spaceOf(u[0]), 0, 'anlage'); for (const p of b.poles || []) add(p, spaceOf('mast'), 0, 'mast'); for (const x of b.deko || []) add([x[1], x[2]], G.ITEMS[x[0]].size, x[3], 'deko');
    }
    for (const d of Object.values(world.depots || {})) if (d.set) add(d.pos, [29.4 * d.k, 21 * d.k], d.yaw, 'lager');
    return out;
  }
  /** Überschneidet ein gerades Rechteck (x, y, halbe Breite, halbe Tiefe) diesen Bauplatz? */
  function covers(q, x, y, w, d, gap) {
    const s = Math.sin(q[4]), c = Math.cos(q[4]), dx = q[0] - x, dy = q[1] - y, as = Math.abs(s), ac = Math.abs(c), g = gap || 0;
    return Math.abs(dx) < w + q[2] * ac + q[3] * as + g && Math.abs(dy) < d + q[2] * as + q[3] * ac + g && Math.abs(dx * c + dy * s) < q[2] + w * ac + d * as + g && Math.abs(dy * c - dx * s) < q[3] + w * as + d * ac + g;
  }
  const TAKEN = { firma: 'Hier steht schon eine Firma.', anlage: 'Hier stehen schon Solarpanels oder Windräder.', mast: 'Hier steht ein Strommast.', lager: 'Hier steht ein Großlager.', haus: 'Hier steht ein neues Wohnhaus.', deko: 'Hier steht etwas aus „Gestalten“.' };
  /** Warum hier kein Platz ist, oder leer. */
  function taken(world, type, pos, skip, level) { const [w, d] = spaceOf(type, level), q = plots(world, pos, Math.max(w, d) + GAP, skip).find((p) => covers(p, 0, 0, w, d, GAP)); return q ? TAKEN[q[5]] : ''; }
  /** Warum diese Anlage hier nicht stehen kann, oder leer. fresh = Anlagen derselben Reihe. */
  function unitWhy(world, b, k, q, fresh) {
    if (!wired(b, q)) return 'Hier kommt der Strom nicht zum Speicher. Zieh zuerst mit Strommasten eine Leitung hierher.';
    if (!siteInfo(q).land) return 'Hier ist Wasser. Such dir einen Platz an Land.';
    if (unitsNear(Object.values(world.buildings), b).concat(fresh || []).some((x) => distKm([x[1], x[2]], q) * 1000 < unitGap(k, x[0]))) return 'Hier ist kein Platz mehr. ' + (UNITS[k].kind === 'wind' ? 'Windräder brauchen Abstand zueinander.' : 'Geh ein Stück weiter.');
    const [w, d] = spaceOf(k), p = plots(world, q, w + d, null).find((o) => o[5] !== 'anlage' && covers(o, 0, 0, w, d, 0)); return p ? TAKEN[p[5]] : '';
  }
  /** Welche Anlagen der Art k sich mit diesem Geld auf die nächste Stufe bringen lassen. tight = zu wenig Abstand. */
  function upgradePlan(buildings, b, k, cash) {
    const to = UNITS[k].next, each = unitCost(b, to) - unitCost(b, k), all = unitsNear(buildings, b), grown = new Set(), plan = { to, each, list: [], tight: 0, count: 0 };
    b.units.forEach((u, i) => {
      if (u[0] !== k) return; plan.count++;
      if (all.some((x) => (x[1] !== u[1] || x[2] !== u[2]) && distKm([x[1], x[2]], [u[1], u[2]]) * 1000 < unitGap(grown.has(x[1] + ',' + x[2]) ? to : x[0], to))) { plan.tight++; return; }
      if ((plan.list.length + 1) * each > cash) return;
      plan.list.push(i); grown.add(u[1] + ',' + u[2]);
    });
    plan.cost = plan.list.length * each; return plan;
  }
  /** Welche Masten eine Leitung bis q braucht und was sie kostet. */
  function mastLine(b, q) {
    let from = b.pos, km = distKm(b.pos, q); for (const p of b.poles || []) { const d = distKm(p, q); if (d < km) { km = d; from = p; } } const n = Math.max(1, Math.ceil(km / MAST.step)), list = []; for (let i = 1; i <= n; i++) list.push([0, 1].map((k) => +(from[k] + (q[k] - from[k]) * i / n).toFixed(6)));
    return { km, list, from, cost: n * mastCost(b) };
  }
  function climateFit(type, pos) {
    const c = TYPES[type].climate, lat = Math.abs(pos[1]);
    return !c || (lat >= c[0] && lat <= c[1]) ? 1 : 0.3;
  }

  // ---------- Welt ----------
  function owned(w, pid) { return w.byOwner.get(pid) || []; }
  function buildCost(type, site, sizeBonus) { return Math.round(TYPES[type].cost * site.ground * (sizeBonus || 1)); }
  const unitCost = (b, k) => Math.round(UNITS[k].cost * siteGround(b));
  // Solardach auf einem eigenen echten Haus. Stufe 1 und 2 nehmen dieselben Module wie auf dem Feld, nur flach verlegt.
  const ROOF = ['', 'solar', 'solar2'];
  const roofPanels = (b) => { const f = b.house && footprint(b.house, b.pos); return f ? clamp(Math.floor(f.area / 14), 4, 60) : 0; };
  function roofCost(b, stage) { return Math.round(roofPanels(b) * (UNITS[ROOF[stage]].cost - (b.roof ? UNITS[ROOF[b.roof]].cost : 0)) * siteGround(b) * 0.8); }
  /** Strom vom Dach in MWh pro Minute. */
  const roofOutput = (b, now, stage) => { const s = stage || b.roof; return s ? roofPanels(b) * UNITS[ROOF[s]].rate * 0.9 * sunAt(b.pos, now) * weather(b.pos, now).sun * N.mod(b, 'sun') : 0; };
  const siteGround = (b) => 0.5 + b.demand * b.wealth * 0.35;
  function upgradeCost(b) { return Math.round(b.base * b.level * 0.8); }
  function value(b) { let v = b.base; for (let l = 1; l < b.level; l++) v += b.base * l * 0.8; for (const u of b.units || []) v += unitCost(b, u[0]); if (b.poles) v += b.poles.length * mastCost(b); v += G.worth(b); if (b.reno || b.up) v += S.spent(b); if (b.filter) v += U.filterCost(b) * 0.5; if (TYPES[b.type].svc) v += (W.cars(b) - 1) * W.kind(b).cost * 0.5 + W.stops(b).length * W.LINE.cost * 0.5; if (b.roof) v += roofPanels(b) * UNITS[ROOF[b.roof]].cost * siteGround(b) * 0.8; return Math.round(v); }
  function netWorth(w, pid) { return Math.round(w.players[pid].cash - (w.players[pid].debt || 0) + (w.players[pid].trucks || []).reduce((s, t) => s + V.worth(t), 0) + owned(w, pid).reduce((s, b) => s + value(b), 0) + M.worth(w, w.players[pid])); }
  function power(b) { return (1 + (b.level - 1) * 0.75) * (b.size || 1); }
  function capacity(b, good) {
    const t = TYPES[b.type], p = power(b);
    if (t.power === 'hub') return Math.round(60 * p);
    const c = N.mod(b, 'cap'); if (t.store) return good === 'strom' ? Math.round(50 * p) : Math.round(t.store * p * c);
    const r = Math.max(t.sell && t.sell[good] ? t.sell[good] * b.demand : 0, t.in && t.in[good] || 0, (t.out && t.out[good] || 0) * 1.5, t.gets === good ? 14 : 0);
    return Math.max(1, Math.ceil(r * (t.web ? 15 : 10) * p * c));   // das Paketzentrum hat ein großes Regallager
  }
  function handles(b, good) {
    const t = TYPES[b.type];
    return !!(t.store || (t.sell && t.sell[good]) || (t.in && t.in[good] && good !== 'strom') || (t.out && t.out[good]) || t.gets === good);
  }

  function create(now, opts) {
    const w = { v: 2, now, nextId: 1, players: {}, buildings: {}, shipments: {}, offers: {}, deals: {}, houses: {}, depots: {}, rivals: {}, towns: {}, news: [], chat: [], npcAt: 0 };
    return attach(w, opts);
  }
  /** Ergänzt nach dem Laden alles, was nicht gespeichert wird. */
  function attach(w, opts) {
    const def = (k, v) => Object.defineProperty(w, k, { value: v, enumerable: false, writable: true, configurable: true });
    w.rivals = w.rivals || {};
    def('byOwner', new Map()); def('rev', 1); def('rnd', (opts && opts.random) || Math.random); def('events', []);
    if (w.v < 2) upgradeWorld(w);
    for (const b of Object.values(w.buildings)) index(w, b);
    if (!w.depots) w.depots = {}; for (const pid in w.players) if (!w.players[pid].trucks) w.players[pid].trucks = [];
    for (const b of Object.values(w.buildings)) if (b.owner !== NPC) placeDepots(w, b);
    for (const p of Object.values(w.players)) if (p.rank === undefined) X.settleIn(w, p);
    Y.attach(w); Z.attach(w); N.attach(w); M.attach(w); A.attach(w);
    if (!w.seeded) { w.seeded = true; seedCompanies(w); for (let i = 0; i < 9; i++) traders(w); }
    return w;
  }
  /** Spielstände aus Version 0.2: Parks werden Speicher mit Panels und Windrädern, Läden bekommen Personal. */
  function upgradeWorld(w) {
    w.houses = {}; w.v = 2;
    for (const b of Object.values(w.buildings)) {
      if (b.type === 'solarpark' || b.type === 'windpark') {
        const solar = b.type === 'solarpark', n = (solar ? 8 : 3) + (b.level - 1) * (solar ? 6 : 2), kx = 1 / (111.32 * Math.cos(b.pos[1] * rad)), ky = 1 / 110.54;
        b.units = Array.from({ length: n }, (_, i) => solar ? ['solar', b.pos[0] + (-14 + (i % 4) * 9.5) / 1000 * kx, b.pos[1] + (16 + Math.floor(i / 4) * 8) / 1000 * ky] : ['wind', b.pos[0] + (i - 1) * 0.075 * kx, b.pos[1] + 0.05 * ky]);
        b.type = 'stromspeicher'; b.name = b.name.replace(/Solarpark|Windpark/, 'Stromspeicher');
      }
      if (b.owner !== NPC) fillJobs(w, b);
      if (b.house) {
        const pos = b.pos, fp = footprint({ ring: b.house.ring, height: b.house.height }, pos);
        if (fp) { const h = Object.assign({ id: id(w, 'h'), pos, ring: fp.ring, height: fp.height, size: fp.size, left: [] }, describeHouse(fp, pos, w.now)); h.kind = 'leer'; h.used = b.id; w.houses[h.id] = h; b.houseId = h.id; }
      }
    }
  }
  function index(w, b) { if (!w.byOwner.has(b.owner)) w.byOwner.set(b.owner, []); w.byOwner.get(b.owner).push(b); }
  /** Leitung und Forschung gehören zum Besitzer, nicht zum Haus. */
  const strip = (b) => { if (b.work) S.finish(b); delete b.web; delete b.ship; delete b.fans; delete b.bored; delete b.deal; delete b.hours; delete b.extra; delete b.gain; delete b.fresh; delete b.stars; delete b.votes; delete b.boss; delete b.self; delete b.mod; delete b.stage; };
  function unindex(w, b) { w.byOwner.set(b.owner, owned(w, b.owner).filter((x) => x !== b)); }
  const id = (w, p) => p + (w.nextId++).toString(36);
  const note = (w, pid, text, kind) => { if (pid === NPC) return; w.events.push({ to: pid, text, kind: kind || 'info' }); P.log(w, pid, text, kind); };
  const eur = (n) => Math.round(n).toLocaleString('de-DE') + ' €';

  function addBuilding(w, owner, type, pos, site, extra) {
    const b = Object.assign({
      id: id(w, 'b'), owner, type, pos: [+pos[0].toFixed(6), +pos[1].toFixed(6)], level: 1, base: buildCost(type, site, extra && extra.size),
      name: TYPES[type].name + (site.city ? ' ' + site.city : ''), city: site.city, country: site.country,
      demand: site.demand, wealth: site.wealth, wind: site.wind, stock: {}, price: 1, auto: 'alles',
      mode: type === 'stromspeicher' || type === 'brunnen' || type === 'wasserwerk' ? 'haushalte' : 'markt', rev: 0, exp: 0, on: true,
    }, extra);
    w.buildings[b.id] = b; index(w, b); w.rev++; placeDepots(w, b);
    return b;
  }

  // ---------- Personal ----------
  const FIRST = 'Lena,Mehmet,Sofia,Jonas,Aylin,Paul,Mia,Emre,Clara,Noah,Zeynep,Ben,Nora,Ali,Ida,Luca,Fatma,Tom,Hanna,Can,Julia,Omar,Lea,Karim,Eva,Milan,Amira,Felix,Rosa,Ivan'.split(',');
  const LAST = 'Yilmaz,Schmidt,Rossi,Weber,Kaya,Novak,Fischer,Demir,Costa,Wagner,Ahmed,Becker,Silva,Koch,Celik,Richter,Kim,Wolf,Lopez,Klein,Arslan,Berg,Haddad,Vogel,Santos'.split(',');
  const pick = (list, seed) => list[Math.floor(hash(seed) * list.length)];
  const personName = (seed) => pick(FIRST, 'v' + seed) + ' ' + pick(LAST, 'n' + seed);
  const jobs = (b) => { const s = TYPES[b.type].staff; return s ? s[0] + (b.level - 1) * Math.ceil(s[0] / 2) : 0; };
  /** 0 = niemand da, 1 = alle Stellen gut besetzt, bis 1,35 mit erfahrenen Spitzenleuten. */
  function staffFactor(b) { const n = jobs(b); return n ? Math.min(1.35, N.team(b) / n) : 1; }
  const wages = (b) => (b.staff || []).concat(b.boss || []).reduce((s, x) => s + N.wage(x), 0) * T.pay(b);
  function person(b, key) {
    const skill = +(0.75 + 0.45 * hash('k' + key)).toFixed(2);
    return { id: key, name: personName(key), skill, wage: +((TYPES[b.type].staff || [0, 2.5])[1] * Math.sqrt(b.wealth) * (0.35 + 0.65 * skill) * (0.9 + 0.2 * hash('w' + key))).toFixed(2) };
  }
  const HIRE_MS = 90000;
  /** Bewerber wechseln alle 90 Sekunden. */
  function applicants(b, now, back) {
    if (!TYPES[b.type].staff) return [];
    const t = Math.floor(now / HIRE_MS) - (back || 0);
    return [0, 1, 2].map((i) => person(b, b.id + '.' + t + '.' + i)).filter((x) => !(b.staff || []).some((s) => s.id === x.id));
  }
  function fillJobs(w, b, fee) {
    b.staff = b.staff || [];
    while (b.staff.length < jobs(b)) { const x = person(b, b.id + '.x' + id(w, '')); if (fee) { if (fee.cash < x.wage * 5) return; fee.cash -= x.wage * 5; } b.staff.push(x); }
  }
  function payStaff(w, p, b, m) {
    if (!(b.staff && b.staff.length) && !b.boss) return;
    const sum = wages(b) * m;
    if (p.cash >= sum) { p.cash -= sum; b.expNow += sum; D.spend(p, b, sum, 'lohn'); return; }
    const gone = (b.staff && b.staff.pop()) || b.boss; if (gone === b.boss) delete b.boss;
    note(w, p.id, gone.name + ' hat gekündigt, weil kein Lohn mehr kam (' + b.name + ').', 'fehler');
  }

  // ---------- Häuser und ihre Bewohner ----------
  const HOUSE_MS = 30 * 60000;
  const houseKey = (pos) => Math.round(pos[0] * 20000) + ',' + Math.round(pos[1] * 20000);
  /** Beschreibt ein echtes Haus: leer, bewohnt oder unverkäuflich. Gleiches Haus, gleiches Ergebnis. */
  const ARTS = ['wohn', 'gewerbe', 'amt', 'klein'];
  function describeHouse(fp, pos, now, art) {
    const k = houseKey(pos), h = hash('haus' + k), units = clamp(Math.round(fp.area * Math.max(1, Math.round(fp.height / 3.2)) / 140), 1, 40);
    const moved = hash('leer' + k + Math.floor(now / HOUSE_MS + h));      // NPCs ziehen mit der Zeit ein und aus
    // Kennt die Karte die Art des Hauses, zählt sie: nur Wohnhäuser haben Bewohner, ein Teil der Firmen ist zu verkaufen
    if (art === 'wohn') return { seed: k, units, art, kind: moved < 0.24 ? 'leer' : 'bewohnt' };
    if (art === 'gewerbe') return { seed: k, units, art, kind: hash('firma' + k + Math.floor(now / HOUSE_MS / 2 + h)) < 0.62 ? 'gewerbe' : 'gesperrt' };
    if (art) return { seed: k, units, art, kind: 'gesperrt' };
    return { seed: k, units, kind: h < 0.06 || fp.height > 100 ? 'gesperrt' : fp.area < 45 || moved < 0.16 ? 'leer' : 'bewohnt' };
  }
  function findHouse(w, pos) {
    let best = null, d = 0.004;
    for (const h of Object.values(w.houses)) if (Math.abs(h.pos[1] - pos[1]) < 0.0001) { const x = distKm(h.pos, pos); if (x < d) { d = x; best = h; } }
    return best;
  }
  function askPrice(h, i, site) { return Math.round((90 + 160 * hash('preis' + h.seed + ':' + i + ':' + (h.gen || 0))) * site.ground * (h.up && h.up[i] || 1)); }
  const residentName = (h, i) => 'Familie ' + pick(LAST, h.seed + ':' + i + ':' + (h.gen || 0));
  function residents(h, site) {
    const out = [];
    if (h.kind === 'bewohnt') for (let i = 0; i < h.units; i++) if (!(h.left || []).includes(i)) out.push({ i, name: residentName(h, i), ask: askPrice(h, i, site) });
    return out;
  }
  function getHouse(w, raw, pos) {
    const fp = footprint(raw, pos);
    if (!fp) fail('Dieses Haus lässt sich nicht kaufen.');
    const old = findHouse(w, pos);
    if (old) return old;
    const h = Object.assign({ id: id(w, 'h'), pos: [+pos[0].toFixed(6), +pos[1].toFixed(6)], ring: fp.ring, height: fp.height, size: fp.size, left: [] }, describeHouse(fp, pos, w.now, ARTS.includes(raw.art) ? raw.art : undefined));
    if (h.art === 'gewerbe' && has(TYPES, raw.firma) && needsHouse(TYPES[raw.firma]) && !TYPES[raw.firma].rent) { h.firma = raw.firma; h.label = clean(raw.label, 32); }
    return h;
  }
  const keep = (w, h) => { if (!w.houses[h.id]) w.houses[h.id] = h; w.rev++; };
  function releaseHouse(w, b) {
    const h = w.houses[b.houseId]; if (!h) return;
    delete h.used; delete h.buyer; delete h.up; h.left = []; h.kind = h.art === 'gewerbe' ? 'gewerbe' : 'bewohnt'; h.gen = (h.gen || 0) + 1;
  }
  function rentStep(b, p, m, air) {
    const want = b.homes * air * clamp(1.5 - 0.5 * b.price, 0.2, 1) * (b.work && b.work.k === 'reno' ? 0.8 : 1), go = Math.max(2, b.homes / 9) * m;
    b.tenants = b.tenants < want ? Math.min(want, b.tenants + go) : Math.max(want, b.tenants - go);
    b.revNow += Math.floor(b.tenants + 1e-6) * rentOf(b) * S.calm(b) * m;
    if (b.work) b.why = ''; else if (b.tenants < 1) b.why = 'Noch wohnt hier niemand. Mieter ziehen nach und nach ein.';
  }
  const rentOf = (b) => TYPES[b.type].rent * Math.sqrt(b.demand) * Math.sqrt(b.wealth) * b.price * S.rent(b);

  function seedCompanies(w) {
    const kinds = ['kiosk', 'supermarkt', 'sneakerladen', 'baumarkt', 'moebelhaus', 'kiosk', 'wasserwerk', 'eisfabrik'];
    GEO.cities.slice(0, 90).forEach((c, i) => {
      const a = w.rnd() * 6.28, pos = [c[1] + Math.cos(a) * 0.012, c[2] + Math.sin(a) * 0.008], site = siteInfo(pos);
      if (!site.land) return;
      const b = addBuilding(w, NPC, kinds[i % kinds.length], pos, site, { level: 1 + Math.floor(w.rnd() * 3) });
      b.sale = Math.round(value(b) * (0.8 + w.rnd() * 0.35));
    });
  }

  class Oops extends Error {}
  const fail = (m) => { throw new Oops(m); };
  const num = (v, a, b, what) => { v = Number(v); if (!Number.isFinite(v) || v < a || v > b) fail((what || 'Wert') + ' ist ungültig.'); return v; };
  const int = (v, a, b, what) => Math.floor(num(v, a, b, what));
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const mine = (w, p, bid) => { const b = has(w.buildings, bid) && w.buildings[bid]; if (!b || b.owner !== p.id) fail('Diese Firma gehört dir nicht.'); return b; };
  const pay = (p, n) => { if (p.cash < n) fail('Dafür fehlen dir ' + eur(Math.ceil(n - p.cash)) + '.'); p.cash -= n; };
  const place = (v) => { if (!Array.isArray(v) || v.length !== 2) fail('Ungültiger Ort.'); return [num(v[0], -180, 180, 'Ort'), num(v[1], -84, 84, 'Ort')]; };
  const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

  function landSite(pos) { const s = siteInfo(pos); if (!s.land) fail('Hier ist Wasser. Such dir einen Platz an Land.'); return s; }

  /** Prüft den Grundriss eines echten Gebäudes und berechnet daraus den Größenbonus. */
  function footprint(raw, pos) {
    if (!raw) return null;
    const ring = raw.ring;
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > 80) return null;
    const pts = ring.map((p) => [+num(p && p[0], -180, 180).toFixed(6), +num(p && p[1], -84, 84).toFixed(6)]);
    if (pts.some((p) => distKm(p, pos) > 0.6)) return null;
    const kx = 111320 * Math.cos(pos[1] * rad), ky = 110540;
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] - pts[i][0]) * kx * (pts[j][1] + pts[i][1] - 2 * pos[1]) * ky;
    const area = Math.abs(a / 2), height = num(raw.height || 6, 0, 900);
    return { ring: pts, area: Math.round(area), height: clamp(height, 3, 900), size: +clamp(0.8 + Math.log10(Math.max(50, area * Math.max(1, height / 4)) / 50) * 0.3, 0.8, 1.7).toFixed(2) };
  }

  // ---------- Transport ----------
  const freight = (good, qty, km) => 3 + qty * GOODS[good].price * 0.03 * Math.min(3, km / 1500);
  /** Lieferung mit dem LKW über echte Straßen: Beladen, dann etwa 27 km/h mit Ampeln und Umwegen. */
  /** Fracht für einen Spieler. Ein eigener Hafen macht weite Wege viel billiger. */
  const haul = (w, p, good, qty, a, b) => { const km = distKm(a, b); return freight(good, qty, km) * (km > 300 && Z.helps(w, p, 'hafen', a, b) ? 0.4 : 1); };
  const ROAD_KM = 5, truckMs = (km) => 1000 * (10 + km * 1000 * 1.45 / 7.5);
  const travelMs = (km) => 1000 * Math.min(180, 6 + km * 0.045);
  function ship(w, owner, good, qty, from, to, label) {
    const km = distKm(from, to.pos), s = { id: id(w, 's'), owner, good, qty, from, to: to.pos, dest: to.id, t0: w.now, t1: w.now + Math.round((km < ROAD_KM ? truckMs(km) : travelMs(km)) * N.mod(to, 'fast')), label: label || '' };
    if (km < ROAD_KM) s.road = 1; else if (km > 300 && w.players[owner] && Z.helps(w, w.players[owner], 'flughafen', from, to.pos)) { s.air = 1; s.t1 = s.t0 + (s.t1 - s.t0) * 0.4; }
    w.shipments[s.id] = s;
    return s;
  }
  /** Ladung einer Lieferung als [Ware, Menge]. */
  const cargo = (s) => (s.load ? Object.entries(s.load) : [[s.good, s.qty]]);

  // ---------- Großlager und LKW ----------
  // Rund um jede Firma, die Ware braucht, liegen drei Großlager. pf = Preis, near = gewünschte Entfernung in km
  const DEPOTS = [
    { name: 'Express-Lager', color: '#17907f', pf: 1.06, near: 0.3 },
    { name: 'Großmarkt', color: '#e0801f', pf: 1, near: 0.6 },
    { name: 'Preiswert-Lager', color: '#7a4fb3', pf: 0.94, near: 1.0 },
  ];
  /** Läden und Mietshäuser ziehen in echte Häuser ein, alles andere baut man auf freie Fläche. */
  const needsHouse = (t) => !!(((t.sell && !t.mobile) || t.rent) && !t.free);
  const needsGoods = (t) => !!(t.sell || (t.in && Object.keys(t.in).some((g) => g !== 'strom')));
  function depotsNear(list, pos) { return list.filter((d) => Math.abs(d.pos[1] - pos[1]) < 0.03).map((d) => ({ d, km: distKm(d.pos, pos) })).filter((x) => x.km < 2.6).sort((a, b) => a.d.n - b.d.n || a.km - b.km).filter((x, i, l) => !i || l[i - 1].d.n !== x.d.n); }
  /** Legt fehlende Großlager an. Den genauen Platz an der Straße sucht später die Karte (Befehl depotSpot). */
  function placeDepots(w, b) {
    if (!w.players[b.owner] || !needsGoods(TYPES[b.type])) return;
    const have = new Set(depotsNear(Object.values(w.depots), b.pos).map((x) => x.d.n));
    DEPOTS.forEach((D, n) => {
      if (have.has(n)) return; const a = hash('d' + n + b.pos.join()) * 2 * Math.PI, pos = [+(b.pos[0] + Math.cos(a) * D.near / (111.32 * Math.cos(b.pos[1] * rad))).toFixed(6), +(b.pos[1] + Math.sin(a) * D.near / 110.54).toFixed(6)], d = { id: id(w, 'g'), n, pos, set: false };
      w.depots[d.id] = d; w.rev++;
    });
  }
  const freeTruck = (p, now, load) => V.pick(p, load, now), homeYard = (w, p) => V.yards(owned(w, p.id)).length > 0;
  /** Was fehlt im Lager? only = nur diese Ware. */
  function missing(w, b, only, fill) {
    const load = {}, inc = incoming(w, b.id); let n = 0;
    for (const g of Object.keys(TYPES[b.type].sell || TYPES[b.type].in || {})) { if (g === 'strom' || (only && g !== only)) continue; const q = Math.floor(capacity(b, g) * (fill || 1) - (b.stock[g] || 0) - (inc[g] || 0)); if (q >= 1) { load[g] = q; n += q; } }
    return n ? load : null;
  }
  /** Preis für eine Ladung von einem Großlager. own = eigener LKW, dann nur Sprit. */
  /** own = das eigene Fahrzeug (oder true für einen LKW), home = es gibt einen Betriebshof mit billigem Sprit. */
  function quote(b, load, x, own, now, home) {
    const car = own && (own === true ? { k: 'lkw' } : own); if (car) load = V.fit(load, car); let goods = 0; for (const g in load) goods += load[g] * buyPrice(b, g, now) * DEPOTS[x.d.n].pf;
    const rent = Math.round((8 + x.km * 9 + goods * 0.04) * 100) / 100, fee = own ? Math.round((1 + x.km * 2) * V.fuel(car, home) * 100) / 100 : rent;
    return { goods, fee, sum: goods + fee, load, ms: Math.round((truckMs(x.km) - 10000) * N.mod(b, 'fast') / (car ? V.speed(car) : 1)) + 10000 };
  }
  /** Bestellt beim Großlager. Reicht das Geld nicht, kommt entsprechend weniger. */
  function refill(w, p, b, load, which, wantOwn) {
    const l = depotsNear(Object.values(w.depots), b.pos), x = l.find((y) => y.d.n === which) || l.find((y) => y.d.n === 1) || l[0]; if (!x || !load) return null;
    const truck = wantOwn === false ? null : freeTruck(p, w.now, load), home = truck && homeYard(w, p); if (truck) load = V.fit(load, truck); let q = quote(b, load, x, truck, w.now, home);
    if (p.cash < q.sum) {
      const fix = truck ? (1 + x.km * 2) * V.fuel(truck, home) : 8 + x.km * 9, k = (p.cash - fix - 0.02) / (q.goods * (truck ? 1 : 1.04)); if (!(k > 0)) return null; const less = {}; for (const g in load) { const n = Math.floor(load[g] * k); if (n >= 1) less[g] = n; }
      if (!Object.keys(less).length) return null; load = less; q = quote(b, load, x, truck, w.now, home); if (p.cash < q.sum) return null;
    }
    p.cash -= q.sum; D.spend(p, b, q.sum, 'ware'); const [g0, n0] = Object.entries(load)[0], s = ship(w, p.id, g0, n0, x.d.pos, b, DEPOTS[x.d.n].name); s.load = load; s.depot = x.d.id;
    s.t1 = s.t0 + q.ms; if (truck) { s.own = truck.id; s.car = truck.k || 'lkw'; V.trip(truck, x.km); truck.until = s.t1 + (s.t1 - s.t0); }      // der eigene LKW muss auch wieder zurück
    return { s, sum: q.sum };
  }
  function incoming(w, bid) {
    const r = {};
    for (const s of Object.values(w.shipments)) if (s.dest === bid) for (const [g, q] of cargo(s)) r[g] = (r[g] || 0) + q;
    return r;
  }
  function room(w, b, good) { return Math.max(0, Math.floor(capacity(b, good) - (b.stock[good] || 0) - (incoming(w, b.id)[good] || 0))); }
  const buyPrice = (b, good, now) => worldPrice(good, b, now) * BUY;
  const sellPrice = (b, good, now) => worldPrice(good, b, now) * SELL;

  /** Strom: zuerst eigene Speicher, dann der günstigste Anbieter am Markt, zuletzt das Netz. */
  function drawPower(w, p, b, need) {
    for (const o of owned(w, p.id)) {
      const h = o.stock.strom || 0;
      if (need <= 1e-9) return 0;
      if (h > 0 && o.mode !== 'haushalte') { const t = Math.min(h, need); o.stock.strom -= t; need -= t; U.juice(p, t, o.type === 'gaskraft' ? 'schmutzig' : 'sauber'); }
    }
    if (need <= 1e-9) return 0;
    const grid = GOODS.strom.price * 1.1;
    for (const o of w.powerOffers) {
      if (o.seller === p.id || o.qty <= 0 || o.price >= grid || !has(w.offers, o.id)) continue;
      const t = Math.min(o.qty, need, p.cash / o.price);
      if (t <= 0) break;
      p.cash -= t * o.price; b.expNow += t * o.price; D.spend(p, b, t * o.price, 'energie'); o.qty -= t; need -= t;
      settle(w, o.seller, t * o.price);
      if (o.qty < 1e-6) { delete w.offers[o.id]; note(w, o.seller, 'Dein Stromangebot ist ausverkauft.', 'geld'); }
      if (need <= 1e-9) return 0;
    }
    const t = Math.min(need, p.cash / grid);
    U.juice(p, t, 'netz'); p.cash -= t * grid; b.expNow += t * grid; D.spend(p, b, t * grid, 'energie');
    return need - t;
  }
  function settle(w, seller, sum) {
    if (seller === NPC) return;
    const s = w.players[seller]; s.cash += sum * (1 - FEE); s.earned += sum * (1 - FEE); D.earn(s, null, sum * (1 - FEE), 'werk'); s.trades++;
  }

  // ---------- Zeitschritt ----------
  /** Das Spiel war zu: Fristen von Aufträgen und Verträgen laufen in dieser Zeit nicht weiter. */
  function away(w, ms) { for (const p of Object.values(w.players)) { for (const j of p.jobs || []) { j.until += ms; if (j.end) j.end += ms; } for (const c of p.clients || []) { c.until += ms; if (c.next) c.next += ms; } } P.later(w, ms); }
  function tick(w, now) {
    let left = Math.min(now - w.now, 8 * 3600 * 1000);
    if (left <= 0) return;
    w.now = now - left;
    while (left > 0) { const dt = Math.min(left, left > 60000 ? 5000 : 1000); w.now += dt; step(w, dt); left -= dt; }
  }

  /** Kühlware aus dem Kühlwagen bleibt eine Weile besonders frisch. */
  const chill = (b, g, now) => { if (V.COLD.includes(g)) b.fresh = now + V.FRESH; };
  function step(w, dt) {
    const m = dt / 60000, now = w.now; if (w.news.length || fronts.length) setFronts(Y.fronts(w.news, now));
    for (const s of Object.values(w.shipments)) if (s.t1 <= now) {
      if (s.client) { C.arrive(w, s); delete w.shipments[s.id]; continue; }
      const b = w.buildings[s.dest], p = w.players[s.owner];
      for (const [g, q] of cargo(s)) {
        if (b && b.owner === s.owner) { b.stock[g] = (b.stock[g] || 0) + q; if (s.car === 'kuehl') chill(b, g, now); }
        else if (p) { p.cash += q * GOODS[g].price * SELL; note(w, s.owner, q + ' ' + GOODS[g].name + ': Zielfirma gibt es nicht mehr, Ware wurde verkauft.'); }
      }
      delete w.shipments[s.id];
    }
    Object.defineProperty(w, 'powerOffers', { value: Object.values(w.offers).filter((o) => o.good === 'strom').sort((a, b) => a.price - b.price), enumerable: false, configurable: true });

    // Konkurrenz: gleiche Ware im Umkreis teilt sich die Kundschaft
    const rivals = new Map(), key = (b, g, dx, dy) => g + (Math.floor(b.pos[0] * 20) + dx) + ',' + (Math.floor(b.pos[1] * 20) + dy);
    const active = [];
    for (const pid in w.players) for (const b of owned(w, pid)) {
      active.push(b); b.revNow = 0; b.expNow = 0;
      const t = TYPES[b.type];
      for (const g of t.charge ? ['laden'] : t.web ? ['web'] : t.svc ? [t.svc] : t.guests ? [t.guests.kind] : Object.keys(t.sell || (b.mode === 'haushalte' && t.out) || {})) { const k = key(b, g, 0, 0); rivals.set(k, (rivals.get(k) || 0) + 1); }
    }
    const F = X.field(w), share = (b, g) => {
      let n = X.pressure(F, w, w.players[b.owner], b, g);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) n += rivals.get(key(b, g, x, y)) || 0;
      return 1 / Math.pow(Math.max(1, n), 0.6);
    };
    /** Jahreszeit, Fest und Ereignisse zusammen. */
    const surge = (b, year) => { const o = Object.assign({}, year); for (const e of w.news) for (const g in Y.EVENTS[e.k].boost) o[g] = (year[g] || 1) * Y.boost(w, b, g); return o; };
    let inc = null;
    const coming = (b, g) => {
      if (!inc) { inc = {}; for (const s of Object.values(w.shipments)) for (const [h, q] of cargo(s)) { const k = s.dest + h; inc[k] = (inc[k] || 0) + q; } }
      return inc[b.id + g] || 0;
    };

    for (const b of active) {
      const t = TYPES[b.type], p = w.players[b.owner], pw = power(b) * staffFactor(b) * N.drive(b) * (t.staff && t.out ? N.mod(b, 'make') : 1), pull = X.pull(w, p, b) * N.mod(b, 'sell') * (1 + Z.grown(w, b.pos)) * L.tour(w, b) * (1 + G.charm(b, now)) * U.pull(w, p, b) * W.lift(w, b), year = Calendar.boost(b.pos, now), boost = w.news.length ? surge(b, year) : year;
      b.why = '';
      if (t.staff || b.boss) payStaff(w, p, b, m);
      if (b.work) S.step(w, b);
      if (b.on && t.rent) rentStep(b, p, m, U.local(w, b));
      if (t.line) Z.run(w, p, b, m);
      if (b.on) {
        if (t.out && pw > 0) {
          const eff = efficiency(b, now), good = Object.keys(t.out)[0], cap = capacity(b, good);
          let f = Math.min(1, Math.max(0, cap - (b.stock[good] || 0)) / Math.max(1e-9, t.out[good] * pw * eff * m));
          if (eff <= 0.001) b.why = b.broken ? 'Der Sturm hat die Leitungen beschädigt.' : (b.units || []).length || t.sunny ? 'Nachts scheint keine Sonne.' : 'Stell noch Solarpanels oder Windräder auf.';
          else if (f < 0.01) b.why = 'Das Lager ist voll.';
          for (const g in t.in || {}) if (g !== 'strom') {
            const can = (b.stock[g] || 0) / (t.in[g] * pw * m);
            if (can < f) { f = can; if (can < 0.05) b.why = GOODS[g].name + ' fehlt.'; }
          }
          b.run = +((b.run || 0) + (clamp(f, 0, 1) - (b.run || 0)) * Math.min(1, m * 2)).toFixed(3);
          if (f > 0 && eff > 0) {
            if (t.in && t.in.strom) {
              const need = t.in.strom * N.mod(b, 'save') * pw * m * f, miss = drawPower(w, p, b, need);
              if (miss > need * 0.01) { f *= 1 - miss / need; b.why = 'Kein Geld für Strom.'; }
            }
            for (const g in t.in || {}) if (g !== 'strom') b.stock[g] = Math.max(0, b.stock[g] - t.in[g] * pw * m * f);
            b.stock[good] = (b.stock[good] || 0) + t.out[good] * pw * eff * m * f;
          }
          if (b.mode === 'haushalte') {
            const want = (good === 'strom' ? 6 : 90) * (boost[good] || 1) * b.demand * Math.pow(b.price, -2.2) * share(b, good) * m;
            const q = Math.min(b.stock[good] || 0, want), sum = q * localPrice(good, b, now) * 0.9 * b.price * (good === 'strom' ? boost.strom || 1 : 1);
            b.stock[good] -= q; b.revNow += sum; p.utility += sum;
          } else if (b.mode === 'markt' && (b.stock[good] || 0) > cap * 0.6) {
            const q = Math.min(b.stock[good] - cap * 0.6, t.out[good] * pw * 2 * Math.max(1, eff) * m);
            b.stock[good] -= q; b.revNow += q * sellPrice(b, good, now);
          }
        }
        if (t.sell && pw > 0) {
          let empty = 0, n = 0, post = null;
          const wish = (g) => t.sell[g] * b.demand * pull * N.wanted(p, g) * (boost[g] || 1) * pw * Math.pow(b.price, -2.2) * share(b, t.web ? 'web' : g) * m * (t.web ? O.ship(b).want * O.trust(b) : 1) * Q.like(w, b, g) * T.now(b, now) * H.want(b, now);
          if (t.web) { const want = {}; for (const g in t.sell) want[g] = Math.min(b.stock[g] || 0, wish(g)); post = O.serve(p, b, want, m); }
          for (const g in t.sell) {
            n++;
            const q = Math.min(b.stock[g] || 0, wish(g)) * (post ? post.part : 1);
            if (q <= 0) { empty++; continue; }
            b.stock[g] -= q; b.revNow += q * localPrice(g, b, now) * b.price * N.premium(p, g) * (b.fresh > now && V.COLD.includes(g) ? 1.12 : 1) * T.price(b, now) * H.price(b, now, p); Y.sold(p, g, q);
          }
          if (post) { b.revNow += Math.max(0, post.fees); const c = Math.min(p.cash, post.wages + Math.max(0, -post.fees)); p.cash -= c; b.expNow += c; D.spend(p, b, c, 'lohn'); if (b.web.all > b.web.sent * 1.12) b.why = 'Es kommen mehr Bestellungen, als deine Lieferwagen schaffen.'; }
          if (empty) b.why = empty === n ? 'Ausverkauft.' : 'Einige Waren sind ausverkauft.';
        }
        if (b.roof) { const sum = roofOutput(b, now) * m * sellPrice(b, 'strom', now); b.revNow += sum; p.utility += sum; }
        if (t.charge) {
          const want = t.charge * b.demand * pull * pw * Math.pow(b.price, -2.2) * share(b, 'laden') * Q.like(w, b, 'laden') * m, q = want - drawPower(w, p, b, want);
          b.revNow += q * localPrice('strom', b, now) * CHARGE * b.price; p.utility += q; if (q < want * 0.5) b.why = 'Kein Geld für Strom.';
        }
        if (t.guests) { if (pw > 0) L.serve(w, p, b, m, pw, pull * (boost[t.guests.kind] || 1) * Q.like(w, b, t.guests.kind) * T.now(b, now) * T.price(b, now) * H.want(b, now) * H.price(b, now, p), t.once ? 1 : share(b, t.guests.kind)); else b.crowd = 0; }
        if (pw <= 0) b.why = 'Ohne Personal steht hier alles still. Stell jemanden ein.';
        if (t.svc && pw > 0) { const c = Math.min(p.cash, W.serve(w, p, b, m, pw, pull, share(b, t.svc), now)); p.cash -= c; b.expNow += c; D.spend(p, b, c, 'lohn'); }
        if (b.deal || p.card) H.step(w, p, b, m, now);
        p.cash += b.revNow; p.earned += b.revNow; D.earn(p, b, b.revNow);
        const upkeep = Math.min(p.cash, (b.base * b.level * 0.0015 + T.lamp(b)) * m);
        p.cash -= upkeep; b.expNow += upkeep; D.spend(p, b, upkeep, 'haus');

        // Nachschub
        if (b.auto !== 'aus' && N.runs(b) && pw > 0) for (const g of Object.keys(t.sell || t.in || {})) {
          if (g === 'strom') continue;
          const cap = capacity(b, g), have = (b.stock[g] || 0) + coming(b, g);
          if (have > cap * 0.45) continue;
          let need = Math.floor(cap * 0.95 - have);
          if (need < 1) continue;
          const src = owned(w, p.id).filter((o) => o !== b && !(TYPES[o.type].sell && TYPES[o.type].sell[g]) && !(TYPES[o.type].in && TYPES[o.type].in[g]) && (o.stock[g] || 0) >= Math.max(1, need * 0.15))
            .sort((x, y) => distKm(x.pos, b.pos) - distKm(y.pos, b.pos))[0];
          if (src) {
            const q = Math.min(need, Math.floor(src.stock[g])), c = haul(w, p, g, q, src.pos, b.pos);
            if (p.cash >= c) { p.cash -= c; b.expNow += c; D.spend(p, b, c, 'ware'); src.stock[g] -= q; ship(w, p.id, g, q, src.pos, b); inc = null; }
          } else if (b.auto === 'alles') {        // eine Fahrt bringt gleich alles, was fehlt
            const r = refill(w, p, b, missing(w, b, null, 0.95), b.depot); if (r) { b.expNow += r.sum; inc = null; } break;
          }
        }
      } else b.why = 'Geschlossen.';
      const k = 1 - Math.exp(-dt / 90000);
      b.rev += (b.revNow / m - b.rev) * k; b.exp += (b.expNow / m - b.exp) * k;
      if (t.fleet && b.gain) { b.rev = b.gain[0]; b.exp = b.gain[1] + b.base * b.level * 0.0015; }
      delete b.revNow; delete b.expNow;
    }

    X.step(w, m); Y.step(w, m); Z.step(w, m); N.step(w, m); M.step(w, m); D.step(w); V.step(w, m); C.step(w, m); U.step(w, m); A.step(w, m); P.step(w);
    for (const pid in w.players) {
      const p = w.players[pid], g = GOALS[p.goal];
      if (g && g.done(p, w)) { p.goal++; p.cash += g.reward; D.earn(p, null, g.reward, 'auftrag'); note(w, pid, 'Ziel erreicht: ' + g.text + '. Belohnung: ' + eur(g.reward), 'ziel'); }
    }
    for (const d of Object.values(w.deals)) if (now - d.t > 15 * 60000) closeDeal(w, d, 'Ein Tauschangebot ist abgelaufen.');
    if (now >= w.npcAt) { w.npcAt = now + 15000; traders(w); }
  }

  /** Computer-Händler halten den Markt in Bewegung, auch wenn nur ein Mensch spielt. */
  function traders(w) {
    const all = Object.values(w.offers), goods = Object.keys(GOODS);
    const npc = all.filter((o) => o.seller === NPC);
    if (npc.length > 9 || (npc.length && w.rnd() < 0.2)) delete w.offers[npc[Math.floor(w.rnd() * npc.length)].id];
    if (npc.length < 10) {
      const good = goods[Math.floor(w.rnd() * goods.length)], c = GEO.cities[Math.floor(w.rnd() * 300)], pos = [c[1], c[2]], s = siteInfo(pos);
      const price = +(worldPrice(good, s, w.now) * (0.5 + w.rnd() * 0.22)).toFixed(2);
      const o = { id: id(w, 'o'), seller: NPC, good, qty: Math.max(1, Math.round((300 + w.rnd() * 2500) / price)), price, pos, city: c[0] };
      w.offers[o.id] = o;
    }
    // NPCs kaufen auch Häuser und Läden, wenn der Preis stimmt
    for (const pid in w.players) for (const b of owned(w, pid)) if (b.sale && b.sale <= value(b) * 0.95 && owned(w, pid).length > 1 && w.rnd() < 0.06) {
      const p = w.players[pid], buyer = personName(b.id + w.now);
      p.cash += b.sale; note(w, pid, buyer + ' hat ' + b.name + ' für ' + eur(b.sale) + ' gekauft.', 'geld');
      for (const d of Object.values(w.deals)) if (d.src === b.id) closeDeal(w, d);
      unindex(w, b); strip(b); b.owner = NPC; b.staff = []; b.sale = Math.round(value(b) * 1.1); index(w, b); w.rev++;
    }
    const human = all.filter((o) => o.seller !== NPC && o.good !== 'strom');
    for (const o of human) {
      const fair = GOODS[o.good].price * 0.54 * (0.9 + w.rnd() * 0.2);
      if (o.price > fair || w.rnd() < 0.5) continue;
      const q = Math.min(o.qty, Math.max(1, Math.ceil(o.qty * (0.2 + w.rnd() * 0.5))));
      o.qty -= q; settle(w, o.seller, q * o.price);
      note(w, o.seller, q + ' ' + GOODS[o.good].name + ' für ' + eur(q * o.price) + ' verkauft.', 'geld');
      if (o.qty <= 0) delete w.offers[o.id];
    }
  }
  function closeDeal(w, d, text) {
    const p = w.players[d.from], b = w.buildings[d.src];
    p.cash += d.giveCash;
    if (d.giveQty) {
      if (b && b.owner === d.from) b.stock[d.giveGood] = (b.stock[d.giveGood] || 0) + d.giveQty;
      else p.cash += d.giveQty * GOODS[d.giveGood].price * SELL;
    }
    delete w.deals[d.id];
    if (text) note(w, d.from, text);
  }

  // ---------- Befehle ----------
  function join(w, a) {
    const name = clean(a.name, 20);
    if (name.length < 2) fail('Dein Firmenname braucht mindestens 2 Zeichen.');
    if (Object.values(w.players).some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('Diesen Namen gibt es schon.');
    if (!/^#[0-9a-f]{6}$/i.test(a.color)) fail('Bitte wähle eine Farbe.');
    const p = { id: id(w, 'p'), name, color: a.color, cash: START_CASH, trucks: [], earned: 0, utility: 0, trades: 0, goal: 0, starter: true, joined: w.now, rank: 0, fame: 0, logo: X.LOGOS.includes(a.logo) ? a.logo : 'store', ads: [], jobs: [], debt: 0 };
    w.players[p.id] = p; w.rev++;
    return p;
  }

  /** Kaufpreis eines Hauses mit neuem Zweck. Beim Mietshaus zahlt man bewohnte Wohnungen mit. */
  function houseCost(type, h, site) {
    if (h.art === 'gewerbe') return Math.round(buildCost(type, site, h.size) * (type === h.firma ? 1.6 : 1.35));   // niemand muss rausgekauft werden
    return buildCost(type, site, h.size) + (TYPES[type].rent ? Math.round(residents(h, site).reduce((s, x) => s + x.ask, 0) * 0.8 + h.units * 60 * site.ground) : 0);
  }

  /** Eine Firma wechselt den Besitzer, zum Beispiel durch Kauf. */
  function take(w, p, b) {
    for (const d of Object.values(w.deals)) if (d.src === b.id) closeDeal(w, d, 'Ein Tauschangebot wurde zurückgezogen, weil die Firma verkauft ist.');
    unindex(w, b); strip(b); b.owner = p.id; delete b.sale; delete b.broken; delete b.book; b.rev = b.exp = 0; index(w, b); fillJobs(w, b); placeDepots(w, b); w.rev++;
  }
  function remove(w, b) { releaseHouse(w, b); unindex(w, b); delete w.buildings[b.id]; w.rev++; }
  const X = Concern({ TYPES, UNITS, NPC, clamp, hash, distKm, owned, value, netWorth, note, eur, id, fail, pay, clean, mine, place, landSite, getHouse, keep, addBuilding, take, remove, leads: (...a) => M.leads(...a), closed: (...a) => M.closed(...a) });
  const G = Decor({ TYPES, clamp, distKm, fail, pay, num, has, mine, siteGround, RANKS: X.RANKS, plots, covers, siteInfo, season: Calendar.season, spaceOf });
  const U = Nature({ TYPES, NPC, clamp, hash, distKm, owned, fail, pay, mine, unitOutput, personName, staffFactor, handles, charm: G.charm });
  const V = Motor({ clamp, hash, owned, fail, pay, id, note, eur, personName, RANKS: X.RANKS, earn: (...a) => D.earn(...a), spend: (...a) => D.spend(...a) });
  const O = Webshop({ TYPES, clamp, staffFactor, fail, pay, mine });
  const C = Clients({ TYPES, GOODS, clamp, distKm, owned, id, fail, note, eur, has, capacity, handles, place, ship, V, runs: (b) => N.runs(b), earn: (...a) => D.earn(...a), spend: (...a) => D.spend(...a) });
  const Q = Folk({ TYPES, clamp, hash, distKm, worth: (t, g) => (t.sell && GOODS[g] ? t.sell[g] * GOODS[g].price : 1) });
  const T = Hours({ TYPES, DAY_MS, fail, mine });
  const H = Deals({ TYPES, clamp, fail, mine, pay, note, eur, RANKS: X.RANKS, folk: Q, spend: (...a) => D.spend(...a) });
  const W = Services({ TYPES, clamp, fail, pay, mine, place, distKm, siteInfo, weather, hour: T.hour, capacity: (...a) => capacity(...a), sellPrice: (...a) => sellPrice(...a) });
  const P = Phone({ TYPES, GOODS, clamp, owned, netWorth, capacity, handles, eur, fail, pay, personName, id, deals: H, season: (w) => Calendar.SEASONS[Calendar.season([13, 50], w.now)], earn: (...a) => D.earn(...a), spend: (...a) => D.spend(...a) });
  const S = Estate({ TYPES, clamp, fail, pay, mine, note });
  const D = Ledger({ TYPES, DAY_MS, owned, netWorth });
  const M = Stocks({ income: (p, sum) => D.earn(p, null, sum, 'boerse'), RIVALS: X.RIVALS, RANKS: X.RANKS, clamp, owned, value, note, eur, fail, pay, int, swallow: X.swallow });

  const COMMANDS = {
    buyOut(w, p, a) {
      if (p.starter) fail('Stell zuerst dein Startgeschäft auf.');
      const pos = place(a.pos), site = landSite(pos), h = getHouse(w, a.house, pos);
      if (h.kind === 'gesperrt') fail('Dieses Gebäude ist unverkäuflich.');
      if (h.used) fail('In diesem Haus ist schon eine Firma.');
      if (h.buyer && h.buyer !== p.id) fail('Hier kauft gerade ' + w.players[h.buyer].name + ' die Bewohner raus.');
      if (!h.buyer && Object.values(w.houses).filter((x) => x.buyer === p.id).length >= 5) fail('Du kaufst schon fünf Häuser gleichzeitig frei. Mach erst eins fertig.');
      const list = residents(h, site), who = a.i === 'all' ? list : list.filter((x) => x.i === a.i);
      if (!who.length) fail('Diese Familie ist schon ausgezogen.');
      let cost = who.reduce((s, x) => s + x.ask, 0);
      if (a.haggle) {
        if (who.length !== 1) fail('Handeln geht nur mit einer Familie.');
        cost = Math.round(cost * 0.7);
        if (p.cash < cost) pay(p, cost);
        if (w.rnd() > 0.45) { h.up = h.up || {}; h.up[who[0].i] = +((h.up[who[0].i] || 1) * 1.15).toFixed(3); h.buyer = p.id; keep(w, h); return { gone: 0, refused: who[0].name, id: h.id }; }
      }
      pay(p, cost); h.buyer = p.id; h.left.push(...who.map((x) => x.i)); keep(w, h);
      return { gone: who.length, cost, id: h.id };
    },
    giveUp(w, p, a) {
      const h = has(w.houses, a.id) && w.houses[a.id];
      if (!h || h.buyer !== p.id || h.used) fail('Dieses Haus gehört nicht dir.');
      delete h.buyer; h.left = []; h.gen = (h.gen || 0) + 1; w.rev++;
    },
    unit(w, p, a) {
      const b = mine(w, p, a.id), u = has(UNITS, a.k) && UNITS[a.k];
      if (TYPES[b.type].power !== 'hub' || !u) fail('Das geht nur an einem Stromspeicher.'); X.need(p, a.k);
      if (!Array.isArray(a.list) || !a.list.length || a.list.length > 10) fail('Ungültiger Ort.');
      const list = a.list.map(place);
      if (b.units.length + list.length > maxUnits(b)) fail('Mehr als ' + maxUnits(b) + ' passen nicht an diesen Speicher. Bau ihn aus.');
      const fresh = [];
      for (const q of list) { const why = unitWhy(w, b, a.k, q, fresh); if (why) fail(why); fresh.push([a.k, +q[0].toFixed(6), +q[1].toFixed(6)]); }
      pay(p, unitCost(b, a.k) * list.length); b.units.push(...fresh); w.rev++;
      return { n: fresh.length };
    },
    /** Leitung vom nächsten Mast oder vom Speicher bis zu diesem Punkt, mit so vielen Masten wie nötig. */
    mast(w, p, a) {
      const b = mine(w, p, a.id); if (TYPES[b.type].power !== 'hub') fail('Das geht nur an einem Stromspeicher.'); const q = place(a.pos), line = mastLine(b, q);
      if (line.km < 0.015) fail('Hier steht schon etwas. Geh ein Stück weiter.'); if (line.km > MAST.far) fail('Das ist zu weit auf einmal. Höchstens 1,5 km, dann von dort weiter.'); if (!siteInfo(q).land) fail('Hier ist Wasser. Such dir einen Platz an Land.');
      if ((b.poles || []).length + line.list.length > MAST.max) fail('Mehr als ' + MAST.max + ' Masten gehen nicht an einen Speicher.'); pay(p, line.cost); (b.poles = b.poles || []).push(...line.list); w.rev++; return { n: line.list.length, cost: line.cost };
    },
    undoMast(w, p, a) {
      const b = mine(w, p, a.id); if (!b.poles || !b.poles.length) fail('Hier steht noch kein Mast.'); const rest = b.poles.slice(0, -1);
      if (b.units.some((u) => !wired(b, [u[1], u[2]], rest))) fail('An diesem Mast hängen noch Anlagen.'); b.poles = rest; p.cash += mastCost(b) * 0.5; w.rev++;
    },
    /** Ein LKW ist noch unterwegs (ms = so lange noch) oder lädt gerade aus (part = Anteil, der schon im Laden ist). */
    truck(w, p, a) {
      const s = has(w.shipments, a.id) && w.shipments[a.id]; if (!s || s.owner !== p.id || !s.road) fail('Diese Lieferung gibt es nicht mehr.');
      const b = w.buildings[s.dest], all = s.plan || (s.plan = s.t1 - s.t0);
      if (a.part === undefined) {                       // höchstens fünf Minuten länger als geplant
        const t1 = clamp(w.now + num(a.ms, 0, 60000), s.t1, s.t0 + all + 300000), own = s.own && (p.trucks || []).find((t) => t.id === s.own); if (own) own.until += t1 - s.t1; s.t1 = t1; return {};
      }
      if (s.client && w.now >= s.t0 + all * 0.4) { if (num(a.part, 0, 1) >= 1) { C.arrive(w, s); delete w.shipments[s.id]; } return {}; }
      if (!b || b.owner !== p.id || w.now < s.t0 + all * 0.4) fail('Der LKW ist noch nicht da.');
      if (!s.full) s.full = Object.fromEntries(cargo(s)); const part = num(a.part, 0, 1), left = {};
      for (const g in s.full) { const rest = Math.floor(s.full[g] * (1 - part) + 1e-6), have = (s.load || s.full)[g] || 0, q = Math.max(0, have - rest); b.stock[g] = (b.stock[g] || 0) + q; if (q && s.car === 'kuehl') chill(b, g, w.now); if (have - q > 0) left[g] = have - q; }
      s.load = left; if (!Object.keys(left).length) delete w.shipments[s.id]; return {};
    },
    upgradeUnits(w, p, a) {
      const b = mine(w, p, a.id);
      if (!b.units || !has(UNITS, a.k) || !UNITS[a.k].next) fail('Das lässt sich nicht aufrüsten.'); X.need(p, UNITS[a.k].next);
      const plan = upgradePlan(Object.values(w.buildings), b, a.k, p.cash);
      if (!plan.count) fail('Davon steht hier nichts.');
      if (!plan.list.length) fail(plan.tight === plan.count ? 'Die nächste Stufe braucht mehr Abstand. Bau dafür einige ab oder stell sie woanders auf.' : 'Dafür reicht dein Geld nicht.');
      pay(p, plan.cost); for (const i of plan.list) b.units[i] = [plan.to, b.units[i][1], b.units[i][2]]; w.rev++;
      return { n: plan.list.length };
    },
    roof(w, p, a) {
      const b = mine(w, p, a.id), s = (b.roof || 0) + 1;
      if (!b.house) fail('Solardächer gehen nur auf echten Häusern.');
      if (!ROOF[s]) fail('Auf dem Dach liegt schon die beste Stufe.');
      pay(p, roofCost(b, s)); b.roof = s; w.rev++;
    },
    undoUnit(w, p, a) {
      const b = mine(w, p, a.id);
      if (!b.units || !b.units.length) fail('Hier steht noch nichts.');
      p.cash += unitCost(b, b.units.pop()[0]) * 0.5; w.rev++;
    },
    hire(w, p, a) {
      const b = mine(w, p, a.id);
      if (!TYPES[b.type].staff) fail('Hier brauchst du kein Personal.');
      b.staff = b.staff || [];
      if (b.staff.length >= jobs(b)) fail('Alle Stellen sind besetzt.');
      if (a.who === 'all') { const n = b.staff.length; fillJobs(w, b, p); if (b.staff.length === n) fail('Dafür reicht dein Geld nicht.'); return { n: b.staff.length - n }; }
      const x = applicants(b, w.now).concat(applicants(b, w.now, 1)).find((y) => y.id === a.who);
      if (!x) fail('Diese Person hat schon etwas anderes gefunden.');
      pay(p, x.wage * 5); b.staff.push(x);
      return { n: 1 };
    },
    fire(w, p, a) {
      const b = mine(w, p, a.id), n = (b.staff || []).length;
      b.staff = (b.staff || []).filter((x) => x.id !== a.who);
      if (b.staff.length === n) fail('Diese Person arbeitet hier nicht.');
    },
    start(w, p, a) {
      if (!p.starter) fail('Du hast dein Startgeschäft schon.');
      if (a.type !== 'eiswagen' && a.type !== 'materialstand') fail('Wähle Eiswagen oder Materialstand.');
      const pos = place(a.pos), site = landSite(pos), why = taken(w, a.type, pos); if (why) fail(why + ' Geh ein Stück weiter.'); const b = addBuilding(w, p.id, a.type, pos, site);
      p.starter = false; b.self = true;            // im ersten Geschäft stehst du selbst
      for (const g in TYPES[a.type].sell) b.stock[g] = Math.floor(capacity(b, g) * 0.8);
      return { id: b.id };
    },
    build(w, p, a) {
      if (!has(TYPES, a.type)) fail('Das kann man nicht bauen.');
      if (p.starter) fail('Stell zuerst dein Startgeschäft auf.');
      X.need(p, a.type);
      if (owned(w, p.id).length >= 150) fail('Mehr als 150 Firmen gehen nicht.');
      const pos = place(a.pos), site = landSite(pos), t = TYPES[a.type]; Z.check(a.type, pos); if (t.river && !a.water) fail('Ein Wasserkraftwerk braucht Wasser direkt daneben. Such dir einen Fluss, einen See oder die Küste.'); N.check(w, p, a.type); L.check(w, a.type);
      if (needsHouse(t)) {
        if (!a.house) fail('Dafür brauchst du ein echtes Haus. Zoome nah ran und tippe eins an.');
        const h = getHouse(w, a.house, pos), cost = houseCost(a.type, h, site);
        if (h.kind === 'gesperrt') fail('Dieses Gebäude ist unverkäuflich.');
        if (h.used) fail('In diesem Haus ist schon eine Firma.');
        if (h.buyer && h.buyer !== p.id) fail('Hier kauft gerade ' + w.players[h.buyer].name + ' die Bewohner raus.');
        if (h.art === 'gewerbe' && t.rent) fail('Das ist kein Wohnhaus.');
        const living = residents(h, site).length;
        if (living && !t.rent) fail('Hier wohnen noch ' + living + ' Familien. Kaufe sie zuerst raus.');
        pay(p, cost);
        const b = addBuilding(w, p.id, a.type, h.pos, site, { size: h.size, house: { ring: h.ring, height: h.height }, base: h.art === 'gewerbe' ? buildCost(a.type, site, h.size) : cost, houseId: h.id });
        if (t.sell) b.auto = 'aus';        // Ware füllt man selbst auf, bis man es auf automatisch stellt
        if (t.rent) { b.homes = h.units; b.tenants = living; }
        if (h.firma === a.type) {         // laufende Firma: Personal bleibt, das Lager ist halb voll
          if (h.label) b.name = h.label; fillJobs(w, b); for (const g in t.sell) b.stock[g] = Math.floor(capacity(b, g) * 0.5);
        }
        delete h.buyer; h.used = b.id; keep(w, h);
        return { id: b.id };
      }
      const why = taken(w, a.type, pos); if (why) fail(why + ' Geh ein Stück weiter.');
      pay(p, buildCost(a.type, site));
      const b = addBuilding(w, p.id, a.type, pos, site);
      if (t.power === 'hub') b.units = []; L.built(w, p, b); if (t.gift) { p.fame = Math.min(100, (p.fame || 0) + t.honor); }
      if (t.tower) S.start(w, b);
      return { id: b.id };
    },
    upgrade(w, p, a) {
      const b = mine(w, p, a.id);
      if (b.type === 'zentrale') fail('Deine Zentrale wächst von allein mit deinem Vermögen.'); if (b.level >= MAX_LEVEL) fail('Höchste Stufe erreicht.');
      if (TYPES[b.type].rent && b.house) fail('Ein Mietshaus renovierst du oder stockst es auf.'); if (b.work) fail('Hier wird schon gebaut.');
      pay(p, upgradeCost(b)); if (TYPES[b.type].tower) S.grow(w, b); else b.level++; w.rev++;
    },
    move(w, p, a) {
      const b = mine(w, p, a.id);
      if (!TYPES[b.type].mobile) fail('Nur Wagen und Stände lassen sich umstellen.');
      const pos = place(a.pos), s = landSite(pos), km = distKm(b.pos, pos), why = taken(w, b.type, pos, b.id, b.level); if (why) fail(why + ' Geh ein Stück weiter.');
      pay(p, 20 + km * 0.3); if (b.deko) { p.cash += G.worth(b) * 0.5; delete b.deko; }
      Object.assign(b, { pos: [+pos[0].toFixed(6), +pos[1].toFixed(6)], city: s.city, country: s.country, demand: s.demand, wealth: s.wealth, wind: s.wind, name: TYPES[b.type].name + (s.city ? ' ' + s.city : '') });
      placeDepots(w, b); w.rev++;
    },
    settings(w, p, a) {
      const b = mine(w, p, a.id);
      if (a.price !== undefined) b.price = num(a.price, 0.5, 2, 'Preis');
      if (a.depot !== undefined) b.depot = int(a.depot, 0, DEPOTS.length - 1, 'Großlager');
      if (a.auto !== undefined) { if (!['alles', 'eigene', 'aus'].includes(a.auto)) fail('Ungültiger Nachschub.'); b.auto = a.auto; }
      if (a.mode !== undefined) {
        const good = Object.keys(TYPES[b.type].out || {})[0];
        if (!['markt', 'lager', 'haushalte'].includes(a.mode) || (a.mode === 'haushalte' && good !== 'strom' && good !== 'wasser')) fail('Das geht hier nicht.');
        b.mode = a.mode;
      }
      if (a.on !== undefined) b.on = !!a.on;
      if (a.name !== undefined) { const n = clean(a.name, 32); if (n) { b.name = n; w.rev++; } }
    },
    forSale(w, p, a) {
      const b = mine(w, p, a.id);
      if (a.price === null) delete b.sale; else b.sale = int(a.price, 1, 1e9, 'Preis');
      w.rev++;
    },
    buyCompany(w, p, a) {
      const b = has(w.buildings, a.id) && w.buildings[a.id];
      if (!b || !b.sale) fail('Diese Firma steht nicht zum Verkauf.');
      if (b.owner === p.id) fail('Diese Firma gehört dir schon.');
      if (p.starter) fail('Stell zuerst dein Startgeschäft auf.');
      if (b.sale !== a.price) fail('Der Preis hat sich gerade geändert.');
      X.need(p, b.type);
      if (owned(w, p.id).length >= 150) fail('Mehr als 150 Firmen gehen nicht.');
      pay(p, b.sale);
      if (b.owner !== NPC) { w.players[b.owner].cash += b.sale; note(w, b.owner, p.name + ' hat ' + b.name + ' für ' + eur(b.sale) + ' gekauft.', 'geld'); }
      take(w, p, b);
    },
    demolish(w, p, a) {
      const b = mine(w, p, a.id);
      if (owned(w, p.id).length < 2) fail('Deine letzte Firma kannst du nicht abgeben.');
      for (const d of Object.values(w.deals)) if (d.src === b.id) closeDeal(w, d);
      p.cash += value(b) * 0.5; remove(w, b);
    },
    order(w, p, a) {
      const b = mine(w, p, a.id);
      if (!has(GOODS, a.good) || a.good === 'strom' || !handles(b, a.good)) fail('Diese Ware passt nicht in diese Firma.');
      const q = int(a.qty, 1, 1e6, 'Menge');
      if (q > room(w, b, a.good)) fail('So viel passt nicht ins Lager. Frei: ' + room(w, b, a.good) + '.');
      const r = refill(w, p, b, { [a.good]: q }, b.depot); if (!r) fail('Dafür reicht dein Geld nicht.');
    },
    /** Ein Knopf: alles auffüllen, was fehlt. */
    refill(w, p, a) {
      const b = mine(w, p, a.id); if (!needsGoods(TYPES[b.type])) fail('Hier wird keine Ware gebraucht.');
      if (a.depot !== undefined) b.depot = int(a.depot, 0, DEPOTS.length - 1, 'Großlager');
      const load = missing(w, b); if (!load) fail('Dein Lager ist voll oder die Ware ist schon unterwegs.');
      const own = a.own !== false; if (a.own === true && !freeTruck(p, w.now)) fail('Deine LKW sind gerade alle unterwegs.');
      const r = refill(w, p, b, load, b.depot, own); if (!r) fail('Dafür reicht dein Geld nicht.');
      b.exp += r.sum / 3; return { id: r.s.id, sum: r.sum, ms: r.s.t1 - r.s.t0 };
    },
    /** Die Karte hat für ein Großlager einen freien Platz an einer Straße gefunden. */
    depotSpot(w, p, a) {
      const d = has(w.depots, a.id) && w.depots[a.id]; if (!d || d.set) fail('Dieses Großlager steht schon.');
      const pos = place(a.pos); if (!siteInfo(pos).land || !owned(w, p.id).some((b) => distKm(b.pos, pos) < 2.4)) fail('Hier kann kein Großlager stehen.');
      d.pos = pos.map((v) => +v.toFixed(6)); d.yaw = num(a.yaw || 0, -7, 7); d.k = num(a.k || 1, 0.3, 1.2); d.set = true; w.rev++;
      for (const s of Object.values(w.shipments)) if (s.depot === d.id) s.from = d.pos;
    },
    dump(w, p, a) {
      const b = mine(w, p, a.id), q = num(a.qty, 0.01, 1e6, 'Menge');
      if (!has(GOODS, a.good) || (b.stock[a.good] || 0) < q) fail('So viel hast du nicht auf Lager.');
      const sum = q * sellPrice(b, a.good, w.now);
      b.stock[a.good] -= q; p.cash += sum; p.earned += sum; D.earn(p, b, sum);
      return { sum };
    },
    transfer(w, p, a) {
      const b = mine(w, p, a.id), to = mine(w, p, a.to), q = int(a.qty, 1, 1e6, 'Menge');
      if (b === to) fail('Wähle eine andere Firma als Ziel.');
      if (!has(GOODS, a.good) || a.good === 'strom' || !handles(to, a.good)) fail('Diese Ware passt nicht in die Zielfirma.');
      if ((b.stock[a.good] || 0) < q) fail('So viel hast du nicht auf Lager.');
      if (q > room(w, to, a.good)) fail('So viel passt nicht ins Ziellager. Frei: ' + room(w, to, a.good) + '.');
      pay(p, haul(w, p, a.good, q, b.pos, to.pos));
      b.stock[a.good] -= q; ship(w, p.id, a.good, q, b.pos, to);
    },
    offer(w, p, a) {
      const b = mine(w, p, a.id), q = int(a.qty, 1, 1e6, 'Menge'), price = +num(a.price, 0.01, 1e6, 'Preis').toFixed(2);
      if (!has(GOODS, a.good) || (b.stock[a.good] || 0) < q) fail('So viel hast du nicht auf Lager.');
      if (Object.values(w.offers).filter((o) => o.seller === p.id).length >= 20) fail('Du hast schon 20 Angebote offen.');
      b.stock[a.good] -= q;
      const o = { id: id(w, 'o'), seller: p.id, good: a.good, qty: q, price, pos: b.pos, city: b.city, src: b.id };
      w.offers[o.id] = o;
    },
    cancelOffer(w, p, a) {
      const o = has(w.offers, a.id) && w.offers[a.id];
      if (!o || o.seller !== p.id) fail('Das Angebot gibt es nicht mehr.');
      const b = w.buildings[o.src];
      if (b && b.owner === p.id) b.stock[o.good] = (b.stock[o.good] || 0) + o.qty; else p.cash += o.qty * GOODS[o.good].price * SELL;
      delete w.offers[o.id];
    },
    buy(w, p, a) {
      const o = has(w.offers, a.id) && w.offers[a.id];
      if (!o) fail('Das Angebot ist schon weg.');
      if (o.seller === p.id) fail('Das ist dein eigenes Angebot.');
      const b = mine(w, p, a.to), q = int(a.qty, 1, 1e6, 'Menge');
      if (q > o.qty) fail('So viel wird nicht angeboten.');
      if (!handles(b, o.good)) fail('Diese Ware passt nicht in diese Firma. Ein Lagerhaus nimmt alles.');
      if (q > room(w, b, o.good)) fail('So viel passt nicht ins Lager. Frei: ' + room(w, b, o.good) + '.');
      const sum = q * o.price, fr = o.good === 'strom' ? 0 : haul(w, p, o.good, q, o.pos, b.pos);
      pay(p, sum + fr); D.spend(p, b, sum + fr, 'ware'); p.trades++; settle(w, o.seller, sum);
      note(w, o.seller, p.name + ' kauft ' + q + ' ' + GOODS[o.good].name + ' für ' + eur(sum) + '.', 'geld');
      if (o.good === 'strom') b.stock.strom = (b.stock.strom || 0) + q; else ship(w, p.id, o.good, q, o.pos, b);
      o.qty -= q; if (o.qty < 1e-6) delete w.offers[o.id];
    },
    deal(w, p, a) {
      if (!has(w.players, a.to) || a.to === p.id) fail('Wähle einen anderen Spieler.');
      if (Object.values(w.deals).filter((d) => d.from === p.id).length >= 10) fail('Du hast schon 10 Tauschangebote offen.');
      const d = { id: id(w, 'd'), from: p.id, to: a.to, t: w.now, giveCash: int(a.giveCash || 0, 0, 1e9, 'Betrag'), wantCash: int(a.wantCash || 0, 0, 1e9, 'Betrag'), giveQty: int(a.giveQty || 0, 0, 1e6, 'Menge'), wantQty: int(a.wantQty || 0, 0, 1e6, 'Menge') };
      if (!(d.giveCash || d.giveQty) || !(d.wantCash || d.wantQty)) fail('Beide Seiten müssen etwas geben.');
      const b = mine(w, p, a.src); d.src = b.id;
      if (d.giveQty) { if (!has(GOODS, a.giveGood) || a.giveGood === 'strom' || (b.stock[a.giveGood] || 0) < d.giveQty) fail('So viel hast du in dieser Firma nicht auf Lager.'); d.giveGood = a.giveGood; }
      if (d.wantQty) { if (!has(GOODS, a.wantGood) || a.wantGood === 'strom') fail('Wähle eine Ware.'); if (!handles(b, a.wantGood)) fail('Die gewünschte Ware passt nicht in deine Firma. Ein Lagerhaus nimmt alles.'); d.wantGood = a.wantGood; }
      pay(p, d.giveCash); if (d.giveQty) b.stock[d.giveGood] -= d.giveQty;
      w.deals[d.id] = d;
      note(w, d.to, p.name + ' schlägt dir einen Tausch vor.', 'handel');
    },
    answerDeal(w, p, a) {
      const d = has(w.deals, a.id) && w.deals[a.id];
      if (!d || (d.to !== p.id && d.from !== p.id)) fail('Das Tauschangebot gibt es nicht mehr.');
      if (!a.accept || d.from === p.id) return void closeDeal(w, d, d.from === p.id ? '' : p.name + ' hat deinen Tausch abgelehnt.');
      const b = mine(w, p, a.at), other = w.players[d.from], src = w.buildings[d.src];
      if (d.wantQty && (b.stock[d.wantGood] || 0) < d.wantQty) fail('In dieser Firma liegt nicht genug ' + GOODS[d.wantGood].name + '.');
      if (d.giveQty && !handles(b, d.giveGood)) fail('Die Ware passt nicht in diese Firma. Ein Lagerhaus nimmt alles.');
      pay(p, d.wantCash);
      p.cash += d.giveCash; other.cash += d.wantCash; p.trades++; other.trades++;
      if (d.wantQty) { b.stock[d.wantGood] -= d.wantQty; ship(w, d.from, d.wantGood, d.wantQty, b.pos, src); }
      if (d.giveQty) ship(w, p.id, d.giveGood, d.giveQty, src.pos, b);
      delete w.deals[d.id];
      note(w, d.from, p.name + ' hat deinen Tausch angenommen.', 'handel');
    },
    chat(w, p, a) {
      const text = clean(a.text, 200);
      if (!text) fail('Schreib zuerst etwas.');
      w.chat.push({ id: id(w, 'c'), from: p.id, text, t: w.now });
      if (w.chat.length > 60) w.chat.splice(0, w.chat.length - 60);
    },
  };

  const Y = Affairs({ GOODS, TYPES, clamp, distKm, owned, value, netWorth, note, eur, id, fail, pay, num, has, mine, book: D, siteGround, power, staffFactor, handles, capacity });
  const Z = Travel({ TYPES, GOODS, GEO, clamp, distKm, owned, note, eur, fail, num, has, mine, siteInfo, worldPrice, handles, capacity, place, taken: (...a) => taken(...a) });
  const N = People({ TYPES, GOODS, clamp, hash, owned, netWorth, note, eur, fail, pay, has, mine, clean, person, applicants, jobs, fillJobs, needsGoods });
  const A = Badges({ TYPES, owned, netWorth, note, eur, mean: U.mean, floors: (b) => S.FLOORS[b.level - 1], grown: (w, pos) => Z.grown(w, pos), earn: (p, sum) => D.earn(p, null, sum, 'auftrag') });
  const L = Leisure({ TYPES, GOODS, clamp, hash, distKm, owned, note, fail, drawPower: (...a) => drawPower(...a), mod: (...a) => N.mod(...a), season: Calendar.season, festival: (now) => { const f = Calendar.festival(now); return f && Calendar.FESTE[f].name; } });
  Object.assign(COMMANDS, X.COMMANDS, Y.COMMANDS, Z.COMMANDS, N.COMMANDS, M.COMMANDS, G.COMMANDS, U.COMMANDS, V.COMMANDS, O.COMMANDS, C.COMMANDS, S.COMMANDS, T.COMMANDS, H.COMMANDS, W.COMMANDS, P.COMMANDS);
  function command(w, pid, cmd, args) {
    const p = has(w.players, pid) && w.players[pid];
    if (!p || !has(COMMANDS, cmd)) return { ok: false, error: 'Unbekannter Befehl.' };
    try { return Object.assign({ ok: true }, COMMANDS[cmd](w, p, args && typeof args === 'object' ? args : {})); }
    catch (e) { if (e instanceof Oops) return { ok: false, error: e.message }; throw e; }
  }

  /** Was ein Spieler sehen darf. Lagerbestände und Einnahmen anderer bleiben geheim. */
  function view(w, pid, sinceRev) {
    const p = w.players[pid], mineList = owned(w, pid);
    const v = {
      now: w.now, rev: w.rev, paper: w.paper || [], concern: X.view(w, p), stocks: M.view(w, p), affairs: Y.view(w, p), towns: Z.view(w, p), nature: U.view(w, p), clients: C.stock(w, p), badges: A.view(w, p),
      me: Object.assign({}, p, { goal: GOALS[p.goal] ? { text: GOALS[p.goal].text, reward: GOALS[p.goal].reward, nr: p.goal + 1, of: GOALS.length } : null, worth: netWorth(w, pid) }),
      mine: mineList.map((b) => ({ id: b.id, stock: b.stock, price: b.price, auto: b.auto, depot: b.depot, mode: b.mode, on: b.on, why: b.why || '', rev: b.rev, exp: b.exp, base: b.base, demand: b.demand, wealth: b.wealth, wind: b.wind, staff: b.staff, boss: b.boss, self: b.self, mod: b.mod, collect: b.collect, last: b.last, load: b.fleet && b.fleet.map((v) => v.load), homes: b.homes, tenants: b.tenants, crowd: b.crowd, book: b.book, fresh: b.fresh, web: b.web, svc: b.svc, ship: b.ship, fans: b.fans, bored: b.bored, stars: b.stars, votes: b.votes, dirt: U.dirtAt(w, b.pos, b.id), run: b.run })),
      shipments: Object.values(w.shipments).map((s) => ({ id: s.id, owner: s.owner, good: s.good, qty: s.qty, from: s.from, to: s.to, dest: s.dest, t0: s.t0, t1: s.t1, label: s.label, load: s.load, road: s.road, client: s.client, air: s.air, own: s.own, car: s.car, depot: s.depot })),
      offers: Object.values(w.offers), deals: Object.values(w.deals).filter((d) => d.from === pid || d.to === pid), chat: w.chat,
    };
    if (sinceRev !== w.rev) v.world = {
      clients: (p.clients || []).filter((c) => c.on).map((c) => ({ id: c.id, k: c.k, name: c.name, pos: c.pos, set: c.set })), depots: Object.values(w.depots), homes: Object.values(w.towns).flatMap((t) => t.homes),
      players: Object.values(w.players).map((q) => ({ id: q.id, name: q.name, color: q.color, logo: q.logo })).concat(X.cast(w)),
      buildings: Object.values(w.buildings).map((b) => ({ id: b.id, owner: b.owner, type: b.type, pos: b.pos, level: b.level, name: b.name, city: b.city, country: b.country, sale: b.sale, size: b.size, house: b.house, houseId: b.houseId, buyout: X.isRival(b.owner) ? X.branchPrice(b) : undefined, units: b.units, broken: b.broken, stage: b.stage, route: b.route, fleet: b.route && b.fleet ? b.fleet.map((v) => v.t0) : undefined, poles: b.poles, roof: b.roof, deko: b.deko, filter: b.filter, vans: b.vans, hours: b.hours, extra: b.extra, deal: b.deal, cars: b.cars, stops: b.stops, work: b.work, reno: b.reno, up: b.up, worth: value(b) })),
      houses: Object.values(w.houses).filter((h) => h.used || h.buyer || h.gen).map((h) => ({ id: h.id, pos: h.pos, units: h.units, kind: h.kind, seed: h.seed, gen: h.gen, left: h.left, up: h.up, buyer: h.buyer, used: h.used, art: h.art, firma: h.firma, label: h.label, size: h.size, ring: h.ring, height: h.height })),
    };
    v.rank = Object.values(w.players).map((q) => [q.id, netWorth(w, q.id), owned(w, q.id).length]).sort((a, b) => b[1] - a[1]).slice(0, 50);
    return v;
  }

  return { phone: P, services: W, deals: H, hours: T, folk: Q, estate: S, away, clients: C, webshop: O, motor: V, nature: U, badges: A.LIST, decor: G, ledger: D, crew: N, leisure: L, calendar: Calendar, stocks: M, needsHouse, RANKS: X.RANKS, LOGOS: X.LOGOS, ADS: X.ADS, RIVALS: X.RIVALS, rankFor: X.rankFor, allowed: X.allowed, isRival: X.isRival, EVENTS: Y.EVENTS, eventHere: Y.here, repairCost: Y.repairCost, startEvent: Y.start, LINES: Z.LINES, targets: Z.targets, routePlan: Z.plan, routePhase: Z.phase, townKey: Z.key, NEEDS: Z.NEEDS, checkSite: Z.check, setFronts, eventFronts: Y.fronts, SPACE, spaceOf, plots, covers, taken, unitWhy, metresTo, sunHeight, weather, cloudAt, ROOF, roofPanels, roofCost, roofOutput, CHARGE, DEPOTS, depotsNear, needsGoods, missing, quote, freeTruck, cargo, UNITS, maxUnits, unitCost, upgradePlan, unitOutput, HUB_KM, MAST, mastCost, mastLine, wired, jobs, staffFactor, wages, applicants, HIRE_MS, describeHouse, residents, houseCost, rentOf, GOODS, TYPES, GOALS, MAX_LEVEL, DAY_MS, NPC, GEO, create, attach, tick, join, command, view, siteInfo, localPrice, buyPrice, sellPrice, buildCost, upgradeCost, footprint, capacity, handles, power, efficiency, climateFit, sunAt, distKm, freight, travelMs, Oops };
});
