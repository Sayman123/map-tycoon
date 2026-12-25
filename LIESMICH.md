# Map-Tycoon

**Desktop-App (Windows):** `Map-Tycoon-Setup.exe` öffnen. Kann allein spielen, eine Mehrspieler-Welt öffnen und Welten beitreten, ohne Node.js. Spielstände liegen in `%APPDATA%\Map-Tycoon` und bleiben beim Deinstallieren erhalten.

**Allein spielen:** `Allein spielen.html` doppelklicken. Der Spielstand liegt im Browser.

**Mehrspieler:** `Mehrspieler starten.bat` doppelklicken (braucht das kostenlose [Node.js](https://nodejs.org)). Das Fenster zeigt die Adresse für andere im gleichen WLAN. Fragt Windows nach der Firewall, private Netzwerke erlauben. Die Welt wird in `data/welt.json` gespeichert.

Beides braucht Internet für die Straßenkarte.

## Updates
Die Desktop-App (ab 0.3.0) liest beim Start `update/latest.json` von der Adresse in `app/feed.json`. Gibt es dort eine neuere Version, zeigt sie „Jetzt aktualisieren“. Die neue Version wird geladen, per SHA-256 geprüft und sofort gestartet. Startet sie nicht richtig, nimmt die App wieder die letzte funktionierende.

Neue Version herausgeben: `version` in `package.json` erhöhen, `npm test`, dann `node tools/make-update.mjs "Neuerung 1" "Neuerung 2"` und den Ordner `update/` mit auf `main` pushen. Eine neue Installationsdatei braucht es nur, wenn sich `app/boot.js` oder Electron ändert.

## Aufbau
- `public/engine.js`: alle Spielregeln, Preise und Firmen. Läuft im Server und im Solo-Spiel.
- `public/map.js`: Weltkarte. `public/models.js`: 3D-Modelle von Fahrzeugen, Menschen und Anlagen. `public/buildings.js`: 3D-Modelle der Firmen. `public/sky.js`: Tag, Nacht und Wetter. `public/facade.js`: Fenster an Häusern. `public/cargo.js`: Großlager und LKW-Fahrten. `public/power.js`: Strommasten, Kabel und Lichtpunkte. `public/traffic.js`: Autos und Fußgänger (ohne Grafik, testbar). `public/kinds.js`: erkennt Wohnhäuser, Firmen und öffentliche Gebäude. `public/plan.js`: Vorschau beim Bauen (grüne und rote Felder). `public/life.js`: zeichnet alles in die Karte. `public/ui.js`: Oberfläche.
- `server.js`: Mehrspieler-Server ohne weitere Pakete. Rechnet alles selbst, der Browser schickt nur Befehle.
- `app/`: Desktop-App und Icon. Bauen mit `tools/build-app.mjs` und `tools/installer.nsi`.
- `test/`: Tests der Spielregeln, Start mit `npm test`.
- `public/concern.js`: Karriere (Ränge), Marke und Rivalen, hängt sich in `engine.js` ein. Rivalen plant der Spielserver, das passende Geschäftshaus sucht die Karte (`Cargo.rival`, Befehl `rivalSpot`).
- `public/affairs.js`: Aufträge, Bank und Ereignisse (auch Sturm und Hitzewelle im Wetter)
- `public/decals.js`: runde Firmenlogos an Läden, Schildern und LKW
- `public/travel.js`: Häfen, Flughäfen, Seewege und wachsende Bezirke. `public/seadata.js`: Weltmeer als Raster. Neue Wohnhäuser plant der Spielserver, den Platz sucht die Karte (Befehl `townSpot`).
- `public/fleet.js`: Modelle für Hafen, Schiff, Flughafen und Flugzeug, Starts und Landungen, Fahrzeuge auf der Weltkarte
- `public/sound.js`: Geräusche und Musik, alles im Browser erzeugt, ohne Tondateien
- `public/people.js`: Talente, Erfahrung, Filialleiter, Firmenzentrale und Forschung. `public/tower.js`: Modelle der Zentrale. `public/faces.js`: gezeichnete Gesichter
- `public/leisure.js`: Freizeitbetriebe und Wahrzeichen (Gäste, Spieltage, Touristen). `public/venues.js`: ihre Modelle
- `public/calendar.js`: Jahreszeiten und Feste (ein Spieljahr dauert 160 Minuten). `public/festive.js`: Festplatz, Schmuck, Feuerwerk. `public/stocks.js`: Börse
- `public/ledger.js`: Buchhaltung je Firma und Konzern. `public/charts.js`: Diagramme. `public/guide.js`: Assistentin Mia mit Einführung und Tipps
- `public/city.js`: Modelle und Gleise fürs Stadtleben (Busse, Züge, Fahrräder, Hunde, Polizei, Feuerwehr)
- `public/decor.js`, `public/garden.js`: Gestalten, also Regeln und Modelle für Bäume, Terrassen, Parkplätze und mehr
- `public/nature.js`, `public/badges.js`: Umwelt und Kundensterne, Album mit Abzeichen
- `public/civic.js`: Modelle für Kraftwerke und Stadtprojekte
- `public/motor.js`, `public/rigs.js`: Fuhrpark, also Regeln und Modelle für Transporter, LKW, Kühlwagen, Sattelzug und Betriebshof
- `public/webshop.js`, `public/courier.js`: Onlineshop, also Regeln für Bestellungen und Versand und die Paketboten auf der Karte
- `public/clients.js`: Großkunden, also Verträge, Lieferfristen und Strafen
- `public/estate.js`, `public/highrise.js`: Immobilien, also Regeln für Renovieren, Aufstocken und Hochhäuser und die Modelle für Türme, Kran, Gerüst und Bauarbeiter
- `public/folk.js`: Kundentypen, also wer wo wohnt und was Schüler, Familien und Reiche kaufen
- `public/hours.js`: Öffnungszeiten, Nachtschicht und Nachtzuschlag
- `public/deals.js`: Rabattaktionen, Stammkunden und Treuekarten
- `public/services.js`: Taxis, eigene Buslinie und Müllabfuhr
- `public/works.js`: Modelle für Taxi, Bus, Müllwagen und ihre Höfe
- `public/rides.js`: Taxis, Busse und Müllwagen unterwegs
- `public/lens.js`: Karten-Ansichten aus farbigen Sechsecken
- `public/phone.js`: Regeln für Nachrichten, Anrufe und Schlagzeilen
- `public/handy.js`: das Handy auf dem Bildschirm
- `public/fx.js`: Bewegung in der Oberfläche, rollender Kontostand, gleitende Auswahl
- `public/aim.js`: findet das Gebäude unter der Maus und zeichnet die Linie darum

## Quellen
Straßen und Gebäude: [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, Daten von OpenStreetMap. Länder und Städte: Natural Earth (gemeinfrei). Kartenprogramm: MapLibre GL JS. Symbole: Lucide. Schrift: Rubik.
