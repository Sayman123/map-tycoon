/* Oberfläche und Verbindung: Solo rechnet im Browser, Mehrspieler über den Server. */
'use strict';
(() => {
  const E = Engine, { GOODS, TYPES, NPC } = E, $ = (id) => document.getElementById(id);
  const COLORS = ['#d93a26', '#e87a1d', '#17744d', '#0e8f9c', '#2f5fc4', '#7446b5', '#c02f78', '#5a4632'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const nf = (n, d) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: d || 0 });
  const eur = (n) => nf(n, Math.abs(n) < 10 && n % 1 ? 2 : 0) + '\u00a0€';
  const signed = (n) => ((n = Math.round(n)) > 0 ? '+' : n < 0 ? '−' : '') + nf(Math.abs(n)) + ' €';
  const icon = (n) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>';
  const badge = (n, c) => '<span class="badge" style="background:' + esc(c || '#52697a') + '">' + icon(n) + '</span>';
  const store = { get(k) { try { return localStorage.getItem('mt.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('mt.' + k, v); } catch (e) { /* privat */ } }, del(k) { try { localStorage.removeItem('mt.' + k); } catch (e) { /* privat */ } } };

  /** Solo-Spielstand in IndexedDB: übersteht schnelles Neuladen sicherer als localStorage. */
  const disk = (() => {
    const db = new Promise((ok, no) => { const q = indexedDB.open('map-tycoon', 1); q.onupgradeneeded = () => q.result.createObjectStore('save'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    db.catch(() => {});
    const run = async (mode, f) => { const t = (await db).transaction('save', mode), q = f(t.objectStore('save')); return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
    return { get: () => run('readonly', (o) => o.get('solo')), set: (v) => run('readwrite', (o) => o.put(v, 'solo')), del: () => run('readwrite', (o) => o.delete('solo')) };
  })();

  let game, S = null, world = { buildings: [], players: [] }, byId = new Map(), ui = { view: null }, placing = null, seenChat = 0, booted = false;

  const known = new Set();
  function toast(text, kind) {
    if (kind === 'rang' && booted && S) return;                 // dafür gibt es die große Feier
    Sound.play(/^abz/.test(kind) ? 'ziel' : { geld: 'kasse', fehler: 'fehler', ziel: 'ziel', rivale: 'hinweis', ereignis: 'hinweis' }[kind] || 'klick', 0.8, 0.6);
    for (const x of $('toasts').children) if (x.dataset.t === text) x.remove();
    const d = document.createElement('div'); d.dataset.t = text; d.textContent = text; if (/^abzeichen:/.test(kind)) { d.innerHTML = medal(kind.slice(10), 1) + '<span>' + esc(text) + '</span>'; kind = 'ziel abz'; } if (kind) d.className = kind;
    $('toasts').append(d); while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => d.remove(), /ziel|rivale|ereignis/.test(kind) ? 8000 : 4500);
  }

  const medal = (k, on) => '<span class="medal m' + E.badges[k][6] + (on ? ' on' : '') + '">' + icon(E.badges[k][0]) + '</span>';

  // ---------- Verbindung ----------
  const LIVE = /^https?:$/.test(location.protocol);
  function solo() {
    let w, pid;
    let warned = false;
    const load = async () => { try { const s = JSON.parse((await disk.get()) || 'null'); if (s) { w = E.attach(s.w); pid = s.pid; } } catch (e) { console.warn('Spielstand:', e); } };
    const save = () => { if (w && pid) return disk.set(JSON.stringify({ w, pid })).catch(() => { if (!warned) { warned = true; toast('Dein Browser kann den Spielstand nicht speichern.', 'fehler'); } }); };
    let rev = 0;
    const show = () => { onView(E.view(w, pid, rev)); rev = w.rev; };
    const loop = () => { if (!w) return; const gap = Date.now() - w.now; if (gap > 90000) E.away(w, gap); E.tick(w, Date.now()); w.events.splice(0).forEach((e) => { if (e.to === pid && !Handy.quiet(e.kind)) toast(e.text, e.kind); }); show(); };
    const run = () => { const before = w.players[pid].cash, away = Date.now() - w.now; loop(); if (away > 120000) toast('Während du weg warst: ' + signed(w.players[pid].cash - before), 'geld'); setInterval(loop, 1000); setInterval(save, 5000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', save); };
    return {
      solo: true,
      async resume() { await load(); if (!pid) return false; run(); return true; },
      async join(a) { w = E.create(Date.now()); try { pid = E.join(w, a).id; } catch (e) { return { ok: false, error: e.message }; } save(); run(); return { ok: true }; },
      async cmd(c, a) { const had = w.players[pid].cash, r = E.command(w, pid, c, a); if (r.ok) r.paid = w.players[pid].cash - had; if (r.ok) { loop(); await save(); } return r; },
      flush: () => save(),
      async reset() { w = pid = null; await disk.del().catch(() => {}); location.reload(); },
    };
  }
  function online() {
    let code = store.get('code');
    const post = async (path, data) => { try { const r = await fetch('api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); return await r.json(); } catch (e) { return { ok: false, error: 'Der Server antwortet nicht.' }; } };
    let lost = false;
    const listen = () => new Promise((done) => {
      const es = new EventSource('api/live?code=' + encodeURIComponent(code));
      es.onmessage = (m) => { if (lost) { lost = false; toast('Wieder verbunden.'); } onView(JSON.parse(m.data)); done(true); };
      es.addEventListener('note', (m) => { const e = JSON.parse(m.data); if (!Handy.quiet(e.kind)) toast(e.text, e.kind); });
      es.onerror = () => { if (es.readyState === 2) { es.close(); if (!S) return done(false); setTimeout(listen, 3000); } if (S && !lost) { lost = true; toast('Verbindung verloren. Ich versuche es weiter.', 'fehler'); } };
    });
    return {
      get code() { return code; },
      async resume(c) { if (c) code = c; if (!code) return false; const ok = await listen(); if (ok) store.set('code', code); return ok; },
      async join(a) { const r = await post('join', a); if (!r.ok) return r; code = r.code; store.set('code', code); await listen(); return r; },
      cmd: (c, a) => post('cmd', { code, cmd: c, args: a }),
      logout() { store.del('code'); location.reload(); },
    };
  }

  async function act(cmd, args, okText) {
    const r = await game.cmd(cmd, args || {});
    if (!r.ok) toast(r.error || 'Das hat nicht geklappt.', 'fehler'); else if (okText) toast(okText, 'geld');
    if (r.ok && r.paid) Fx.paid(r.paid, signed(r.paid));
    return r;
  }

  // ---------- Daten ----------
  function onView(v) {
    const first = !S, rank = S && S.me.rank; S = v; S.at = Date.now();
    if (v.world) { world = v.world; byId = new Map(world.buildings.map((b) => [b.id, b])); }
    for (const m of v.mine) { const b = byId.get(m.id); if (b) b.my = m; }
    Life.now = v.now; Life.trucks = v.me.trucks; if (booted) { if (v.world) GameMap.setWorld(world, v.me.id); Lens.setWorld(world, v.me.id, v.towns); GameMap.setShips(v.shipments, v.now); }
    E.setFronts(E.eventFronts(v.affairs.news, v.now)); Cargo.towns = v.towns; if (booted) Cargo.rival(v.me.plan); if (first) enter(); else if (v.me.rank > rank) party(v.me.rank);
    render();
  }
  const locked = (k) => (E.allowed(S.me, k) ? '' : E.RANKS[E.rankFor(k)].name);
  const player = (id) => world.players.find((p) => p.id === id) || { name: 'Unbekannt', color: '#52697a' };
  const mine = () => world.buildings.filter((b) => b.owner === S.me.id && b.my);
  const full = (b) => Object.assign({}, b, b.my);          // Form, die die Spielregeln erwarten
  const ownerColor = (b) => (b.owner === NPC ? '#6d7f8a' : player(b.owner).color);

  // ---------- Anzeige ----------
  const BAR = [['build', 'hammer', 'Bauen'], ['firms', 'store', 'Firmen'], ['style', 'flower-2', 'Gestalten'], ['jobs', 'clipboard-list', 'Aufträge'], ['market', 'coins', 'Markt'], ['concern', 'briefcase', 'Konzern'], ['rank', 'users', 'Mitspieler'], ['more', 'settings', 'Mehr']];
  /** Gleicht vorhandenes HTML an, statt es zu ersetzen. So bleiben Eingaben und Fokus erhalten. */
  function morph(a, b) {
    for (let i = 0; i < b.childNodes.length; i++) {
      const n = b.childNodes[i], o = a.childNodes[i];
      if (!o) { a.append(n.cloneNode(true)); continue; }
      if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.id || '') !== (n.id || '')) { o.replaceWith(n.cloneNode(true)); continue; }
      if (n.nodeType === 3) { if (o.data !== n.data) o.data = n.data; continue; }
      if (n.nodeType !== 1) continue;
      if (o !== Fx.tile) for (const at of [...o.attributes]) if (!n.hasAttribute(at.name) && !(at.name === 'open' && o.nodeName === 'DETAILS')) o.removeAttribute(at.name);
      if (o !== Fx.tile) for (const at of n.attributes) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
      morph(o, n);
    }
    while (a.childNodes.length > b.childNodes.length) a.lastChild.remove();
  }
  function paint(el, html, key) {
    if (el.dataset.key !== key) { const kin = el.id === 'panel' && ui.view + (ui.id || ''), part = kin && el.dataset.kin === kin && !!el.querySelector('.parts, .tabs'); el.dataset.key = key; el.innerHTML = html; el.scrollTop = 0; if (kin) { el.dataset.kin = kin; Fx.enter(el, !part); } return; }
    const t = document.createElement('template'); t.innerHTML = html; morph(el, t.content);
  }

  const CAL = E.calendar;
  const SKY = { sturm: 'cloud-lightning', schnee: 'cloud-snow', regen: 'cloud-rain', wolken: 'cloudy' };
  function render() {
    if (!S) return;
    const flow = mine().reduce((s, b) => s + b.my.rev - b.my.exp, 0);
    Fx.money($('cash'), Math.floor(S.me.cash), eur); $('flow').textContent = signed(flow) + ' pro Minute'; $('flow').className = flow < 0 ? 'neg' : '';
    paint($('flag'), icon(S.me.logo || 'store'), 'logo' + S.me.logo); $('flag').style.background = S.me.color; $('firm').textContent = S.me.name;
    const lng = booted ? GameMap.map.getCenter().lng : 0, h = (((S.now % E.DAY_MS) / E.DAY_MS * 24 + lng / 15) % 24 + 24) % 24;
    const at = booted ? GameMap.map.getCenter().toArray() : [0, 0], w = E.weather(at, S.now), dark = E.sunHeight(at, S.now) < -0.05;
    paint($('clock'), icon(SKY[w.kind] || (w.kind === 'klar' ? (dark ? 'moon' : 'sun') : dark ? 'cloud-moon' : 'cloud-sun')) + ' ' + String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor(h % 1 * 6) * 10).padStart(2, '0') + ' Uhr<b class="season" style="--c:' + CAL.SEASONS[CAL.season(at, S.now)].color + '">' + icon(CAL.SEASONS[CAL.season(at, S.now)].icon) + CAL.SEASONS[CAL.season(at, S.now)].name + '</b>', 'clock'); $('clock').title = w.name;
    const g = S.me.goal, R = E.RANKS[S.me.rank + 1], open = R && S.concern.steps.filter(([, a, b]) => a < b)[0]; $('goal').hidden = (!g && !open) || !!S.me.starter || Guide.teaching; $('goal').dataset.v = g ? 'build' : 'concern';
    if (g) $('goal').innerHTML = '<b>Ziel ' + g.nr + ' von ' + g.of + ', Belohnung ' + eur(g.reward) + '</b>' + esc(g.text); else if (open) $('goal').innerHTML = '<b>Nächster Rang: ' + R.name + '</b>' + esc(open[0]) + ': ' + (open[3] ? eur(open[1]) + ' von ' + eur(open[2]) : nf(open[1]) + ' von ' + nf(open[2]));
    if (ui.view === 'chat') seenChat = S.chat.length ? S.chat[S.chat.length - 1].t : 0;
    const news = { deals: S.deals.filter((d) => d.to === S.me.id).length, chat: S.chat.filter((c) => c.t > seenChat && c.from !== S.me.id).length };
    news.rank = news.deals + news.chat; if (ui.view === 'jobs') for (const j of S.me.jobs) known.add(j.id); news.jobs = S.me.jobs.filter((j) => (j.end ? j.kind === 'liefern' && S.affairs.stock[j.good] >= j.qty - j.have : !known.has(j.id))).length;
    const ev = S.affairs.news, fest = CAL.festival(S.now), F = CAL.FESTE[fest]; $('news').hidden = (!ev.length && !fest) || !!S.me.starter; if (ev.length || fest) paint($('news'), (fest ? '<button type="button" data-do="open" data-v="jobs"><i style="background:' + F.color + '">' + icon(F.icon) + '</i><span><b>' + F.name + '</b><small>noch ' + time(CAL.left(fest, S.now)) + '</small></span></button>' : '') + ev.map((e) => { const x = E.EVENTS[e.k]; return '<button type="button" data-do="open" data-v="jobs"><i style="background:' + x.color + '">' + icon(x.icon) + '</i><span><b>' + x.name + (x.km && e.city ? ' bei ' + esc(e.city) : '') + '</b><small>noch ' + time(e.t1 - S.now) + '</small></span></button>'; }).join(''), 'news');
    const now = TEAM.some(([v]) => v === ui.view) ? 'rank' : ui.view === 'firm' || ui.view === 'depot' ? 'firms' : ui.view === 'house' ? 'build' : ui.view, bar = BAR.filter(([v]) => v !== 'rank' || !game.solo).map(([v, i, n]) => '<button type="button" data-do="open" data-v="' + v + '" class="' + (v === 'build' ? 'main' : '') + '" aria-pressed="' + (now === v) + '">' + icon(i) + n + (news[v] ? '<em>' + news[v] + '</em>' : '') + '</button>').join('');
    paint($('bar'), bar, 'bar');
    const v = VIEWS[ui.view]; $('panel').hidden = !v || !!placing; document.body.classList.toggle('side', !$('panel').hidden);
    if (v && !placing) { const html = v(); if (html) paint($('panel'), html, ui.view + (ui.id || '') + (ui.row || '') + (ui.tab || '') + (ui.part || '')); else close(); }
    renderPlacer(); markOpen(); Guide.render(guideWorld()); Handy.render({ S, esc, eur, icon, time, store, act, paint, $, clock: () => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor(h % 1 * 6) * 10).padStart(2, '0') });
  }
  /** Was die Assistentin sehen und tun darf. */
  const guideWorld = () => ({ S, E, ui, store, placing, esc, eur, paint, locked, mine, open, el: $('guide'), face: (id) => Faces.svg(id, S.me.color), goto: (id) => DO.goto({ id }), center: () => (booted ? GameMap.map.getCenter().toArray() : [10, 50]), fly: (...a) => GameMap.fly(...a) });
  const TABS = {
    Lebensmittel: ['shopping-basket', 'Eis, Snacks und Supermärkte.'], 'Geschäfte': ['store', 'Sneaker, Möbel und Baumaterial.'], Wohnen: ['house', 'Häuser kaufen und an Familien vermieten.'],
    Strom: ['zap', 'Such dir eine Anlage aus und stell sie selbst auf freie Felder. Der Strom fließt in deinen Speicher und wird verkauft.'], Wasser: ['droplets', 'Trinkwasser für Häuser, Läden und Fabriken.'], Rohstoffe: ['wheat', 'Auf dem Land ist der Boden billig. Achte auf das Klima.'],
    Freizeit: ['clapperboard', 'Restaurant, Hotel, Kino und mehr. Leben von ihren Gästen.'], Wahrzeichen: ['landmark', 'Jedes gibt es nur einmal auf der Welt. Touristen zahlen Eintritt und kaufen in der Nähe ein.'],
    Fabriken: ['factory', 'Machen aus Rohstoffen teure Waren. Brauchen Personal und Strom.'], Stadt: ['school', 'Deine Geschenke an die Stadt. Sie bringen kein Geld, aber neue Einwohner und einen guten Ruf. Jede Art wirkt beim ersten Mal am stärksten.'], Dienste: ['car-taxi-front', 'Taxi, Bus, Müllabfuhr und Recycling. Du arbeitest für die Leute in der Stadt.'], Logistik: ['warehouse', 'Lager, Häfen und Flughäfen für den Handel mit der ganzen Welt.'],
  };
  const HUE = { Lebensmittel: '#c8452f', 'Geschäfte': '#b0408a', Wohnen: '#2d8455', Strom: '#b07a00', Wasser: '#1c7fb8', Rohstoffe: '#8d6a1f', Freizeit: '#7d4bbd', Wahrzeichen: '#a0662c', Fabriken: '#566b7a', Stadt: '#23837d', Dienste: '#c0651a', Logistik: '#3c5fc0' };
  const near = (a, b) => E.distKm(a, b) < 0.004;
  /** Was über ein Haus bekannt ist: gespeicherter Stand oder die Beschreibung aus den Spielregeln. */
  const houseState = (h) => (world.houses || []).find((x) => Math.abs(x.pos[1] - h.pos[1]) < 0.0001 && near(x.pos, h.pos)) || Object.assign(E.describeHouse(h, h.pos, S.now, h.art), { firma: h.firma, label: h.label });
  const hubs = () => mine().filter((b) => b.type === 'stromspeicher'), KINDS = { solar: 'Solarenergie', wind: 'Windenergie' };
  /** Der eigene Speicher, der der Kartenmitte am nächsten ist. */
  const nearHub = () => { const c = booted ? GameMap.map.getCenter().toArray() : [0, 0]; return hubs().sort((a, b) => E.distKm(a.pos, c) - E.distKm(b.pos, c))[0]; };
  /** Karten für alle Solar- und Windanlagen. f = Speicher, dessen Bodenpreis gilt. */
  const unitCards = (f, by) => Object.keys(KINDS).map((kind) => '<h3>' + KINDS[kind] + '</h3>' + Object.entries(E.UNITS).filter(([, u]) => u.kind === kind).map(([k, u]) => {
    const price = f ? E.unitCost(f, k) : Math.round(u.cost * 0.52), n = by && by[k] || 0, lock = locked(k); if (lock) return lockCard(k, u.name, lock);
    return '<button type="button" class="card unit ' + (S.me.cash < price ? 'poor' : '') + '" data-do="unitPick" data-k="' + k + '"><img src="' + Models.picture(k, S.me.color) + '" alt="" width="72" height="72"><b>' + u.name + '<small>Stufe ' + u.stage + (n ? ', ' + n + ' aufgestellt' : '') + '</small></b><span class="num">' + (f ? '' : 'ab ') + eur(price) + '</span><span class="sub">' + u.text + ' Bis zu ' + nf(u.rate, 2) + ' MWh pro Minute.</span></button>';
  }).join('')).join('');
  const upgrades = (b, f) => Object.entries(E.UNITS).filter(([k, u]) => u.next && b.units.some((x) => x[0] === k)).map(([k, u]) => {
    const p = E.upgradePlan(world.buildings, f, k, S.me.cash), to = E.UNITS[p.to], n = p.list.length;
    return '<button type="button" data-do="upgradeUnits" data-k="' + k + '"' + (n ? '' : ' disabled') + '>' + icon('arrow-up') + ' ' + (n || p.count) + ' ' + ((n || p.count) === 1 ? u.name : u.many) + ' zu Stufe ' + to.stage + (n ? ', ' + eur(p.cost) : p.tight === p.count ? ', zu wenig Abstand' : ', ' + eur(p.each) + ' pro Stück') + '</button>';
  }).join('');
  const hubList = () => { const l = mine().filter((b) => b.type === 'stromspeicher'); return l.length ? '<h3>An deinen Speichern aufstellen</h3>' + l.map((b) => firmCard(b, (b.units || []).length + ' Anlagen', 'Antippen, um Panels und Windräder aufzustellen')).join('') : ''; };
  const head = (t, ic, color, pic, sub, stars) => '<div class="head">' + (pic ? '<img src="' + Models.picture(pic, color) + '" alt="" width="56" height="56">' : ic ? badge(ic, color) : '') + '<h2>' + esc(t) + (sub ? '<small>' + (stars ? '<span class="star">' + icon('star') + nf(stars, 1) + '</span> ' : '') + esc(sub) + '</small>' : '') + '</h2><button type="button" class="x" data-do="close" aria-label="Schließen">' + icon('x') + '</button></div>';
  function open(view, more) { if (Handy.open && innerWidth < 1100) Handy.toggle(); stopPlacing(); ui = Object.assign({ view }, more); render(); }
  function close() { ui = { view: null }; $('panel').hidden = true; markOpen(); }
  const recipe = (t) => {
    const list = (o) => Object.entries(o).map(([g, n]) => nf(n, 1) + ' ' + GOODS[g].name).join(', ');
    if (t.gift) return 'Bringt bis zu ' + nf(t.gift * 100) + ' % mehr Einwohner in den Bezirk';
    if (t.group === 'Zentrale') return 'Wächst mit dem Vermögen';
    if (t.tower) return 'Miete aus ' + Math.round(EST.FLOORS[0] * t.tower) + (t.tower === 3 ? ' Büros' : ' Wohnungen'); if (t.rent) return 'Bringt Miete pro Familie';
    if (t.power === 'hub') return 'Speichert 60 MWh';
    if (t.charge) return 'Lädt Autos mit Strom aus deinem Speicher oder aus dem Netz';
    if (t.once) return 'Lockt Touristen aus aller Welt an';
    if (t.guests) return (t.in ? 'Braucht ' + list(t.in) + '. ' : '') + 'Lebt von zahlenden Gästen';
    if (t.sell) return 'Verkauft ' + Object.keys(t.sell).map((g) => GOODS[g].name).join(', ');
    if (t.out) return (t.in ? 'Braucht ' + list(t.in) + '. ' : '') + 'Liefert bis zu ' + list(t.out) + ' pro Minute';
    if (t.fleet) return 'Mehr Stellplätze, Werkstatt und billiger Sprit für deinen Fuhrpark';
    if (t.line) return 'Schickt ' + E.LINES[t.line].many + ' in die ganze Welt, verdient an Fracht und verkauft deine Ware am Ziel';
    return '1.000 Plätze pro Ware';
  };
  const sel = (id, items, cur) => '<select id="' + id + '">' + items.map(([v, n]) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  const field = (id, label, input) => '<div><label for="' + id + '">' + label + '</label>' + input + '</div>';
  const number = (id, v, max, step) => '<input id="' + id + '" type="number" inputmode="decimal" min="' + (step ? step : 1) + '" step="' + (step || 1) + '"' + (max ? ' max="' + max + '"' : '') + ' value="' + v + '">';
  const val = (id) => $(id) ? $(id).value : '';

  /** Rangliste, Tausch und Chat teilen sich ein Fenster. In einer Welt ohne andere Spieler braucht es keins davon. */
  const TEAM = [['rank', 'Rangliste'], ['deals', 'Tauschen'], ['chat', 'Chat']];
  const team = (cur) => head('Mitspieler') + '<div class="seg parts" role="tablist">' + TEAM.map(([v, n]) => '<button type="button" role="tab" data-do="open" data-v="' + v + '" aria-pressed="' + (v === cur) + '" aria-selected="' + (v === cur) + '">' + n + '</button>').join('') + '</div>';
  const VIEWS = {
    build() {
      const tab = ui.tab || 'Lebensmittel', real = E.needsHouse;
      return head('Bauen') + '<div class="tabs" role="tablist">' + Object.entries(TABS).map(([g, [ic]]) => '<button type="button" role="tab" data-do="tab" data-v="' + g + '" style="--c:' + HUE[g] + '" aria-selected="' + (g === tab) + '">' + icon(ic) + g + '</button>').join('') + '</div>' +
        '<p class="sub">' + TABS[tab][1] + '</p>' + (tab === 'Strom' ? unitCards(nearHub() && full(nearHub())) + '<h3>Speicher</h3>' : '') + Object.entries(TYPES).filter(([, t]) => t.group === tab).sort(([a], [b]) => !!locked(a) - !!locked(b)).map(([k, t]) => card(k, t, t.cost, 'pick', real(t) ? 'Braucht ein echtes Haus.' : '')).join('') +
        (tab === 'Strom' ? hubList() : '');
    },
    house() {
      const h = ui.house, k = houseState(h), site = E.siteInfo(h.pos), list = E.residents(k, site), sum = list.reduce((s, x) => s + x.ask, 0), size = '<p class="sub">' + esc(site.city || site.countryName) + ', etwa ' + nf(h.height) + ' m hoch' + (k.art && k.art !== 'wohn' ? '' : ', ' + k.units + (k.units === 1 ? ' Wohnung' : ' Wohnungen')) + '. Größe bringt <b>×' + nf(h.size, 2) + '</b> Leistung.</p>';
      if (k.used) { const b = byId.get(k.used); return head('Haus', 'house', '#52697a') + size + (b ? firmCard(b, 'Ansehen', 'Hier ist schon eine Firma') : ''); }
      if (k.kind === 'gesperrt' && k.art === 'gewerbe') return head(k.label || 'Geschäftsgebäude', 'building-2', '#52697a') + size + '<p style="margin-top:10px">Hier arbeitet eine Firma, die gerade nicht verkauft. Schau später noch einmal vorbei oder nimm ein blaues Gebäude.</p>';
      if (k.kind === 'gesperrt') return head('Unverkäuflich', 'building-2', '#52697a') + size + '<p style="margin-top:10px">Dieses Gebäude gehört der Stadt oder ist zu bekannt. Das bekommst du nicht. Such dir ein anderes.</p>';
      if (k.buyer && k.buyer !== S.me.id) return head('Wird gerade verkauft', 'house', player(k.buyer).color) + size + '<p style="margin-top:10px">' + esc(player(k.buyer).name) + ' kauft hier die Bewohner raus.</p>';
      const rent = Object.assign({}, k, { size: h.size }), rc = E.houseCost('mietshaus', rent, site), shops = Object.entries(TYPES).filter(([, t]) => E.needsHouse(t) && !t.rent).sort(([a], [b]) => (b === ui.want) - (a === ui.want) || !!locked(a) - !!locked(b));
      const crowd = FOLK.mix(world.buildings, h.pos), who = '<h3>Wer wohnt hier?</h3>' + folkBar(crowd), suits = (t) => { const f = FOLK.fit(crowd, t); return f ? (fitWord(f)[1] === 'bad' ? 'Passt nicht so gut zu den Leuten hier.' : fitWord(f)[1] ? 'Passt gut zu den Leuten hier.' : '') : ''; }; shops.sort(([a], [b]) => (b === ui.want) - (a === ui.want) || !!locked(a) - !!locked(b) || FOLK.fit(crowd, b) - FOLK.fit(crowd, a));
      if (k.kind === 'gewerbe') return head(k.label || 'Geschäftsgebäude', k.firma ? TYPES[k.firma].icon : 'building-2', GameMap.KIND.gewerbe) + size + '<p class="sub">Hier wohnt niemand, du kannst sofort kaufen.</p>' + who +
        (k.firma ? '<h3>Laufende Firma übernehmen</h3>' + card(k.firma, TYPES[k.firma], E.houseCost(k.firma, rent, site), 'houseType', 'Personal und Ware sind schon da.') : '') + '<h3>' + (k.firma ? 'Oder etwas anderes eröffnen' : 'Laden eröffnen') + '</h3>' + shops.filter(([t]) => t !== k.firma).map(([t, T]) => card(t, T, E.houseCost(t, rent, site), 'houseType', suits(t))).join('');
      return head(list.length ? 'Bewohntes Haus' : 'Leeres Haus', 'house', S.me.color) + size + who +
        (list.length ? '<h3>Hier wohnen ' + (list.length === 1 ? 'noch eine Familie' : list.length + ' Familien') + '</h3><p class="sub">Für einen Laden müssen alle ausziehen. Handeln kostet 30 % weniger, klappt aber nicht immer, und wer ablehnt, wird teurer.</p><button type="button" class="go" style="margin:10px 0" data-do="outAll"' + (S.me.cash < sum ? ' disabled' : '') + '>Alle rauskaufen, ' + eur(sum) + '</button>' +
          list.slice(0, 12).map((x) => '<div class="family">' + icon('users') + '<b>' + esc(x.name) + '</b><button type="button" data-do="out" data-i="' + x.i + '"' + (S.me.cash < x.ask ? ' disabled' : '') + '>' + eur(x.ask) + '</button><button type="button" data-do="haggle" data-i="' + x.i + '"' + (S.me.cash < x.ask * 0.7 ? ' disabled' : '') + '>Handeln</button></div>').join('') + (list.length > 12 ? '<p class="sub">und ' + (list.length - 12) + ' weitere</p>' : '') :
          '<h3>Laden eröffnen</h3>' + shops.map(([t, T]) => card(t, T, E.houseCost(t, rent, site), 'houseType', suits(t))).join('')) +
        '<h3>Oder vermieten</h3>' + card('mietshaus', TYPES.mietshaus, rc, 'houseType', list.length ? 'Die Familien bleiben und zahlen dir Miete.' : '') +
        (k.buyer ? '<div class="wrap"><button type="button" data-do="giveUp" data-id="' + k.id + '">Aufgeben, neue Familien ziehen ein</button></div>' : '');
    },
    firms() {
      const l = mine().sort((a, b) => (b.my.rev - b.my.exp) - (a.my.rev - a.my.exp));
      const sale = world.buildings.filter((b) => b.sale && b.owner !== S.me.id).sort((a, b) => a.sale - b.sale).slice(0, 25);
      const tr = S.me.trucks || [];
      const part = ui.part || 'mein', bad = l.filter((b) => b.my.why), good = l.filter((b) => !b.my.why), row = (b) => firmCard(b, signed(b.my.rev - b.my.exp) + '/min', b.my.why || (TYPES[b.type].name === b.name ? 'Läuft' : TYPES[b.type].name));
      const top = head('Firmen') + '<div class="seg parts" role="tablist">' + [['mein', 'Meine ' + l.length], ['kauf', 'Zu kaufen'], ['lkw', 'Fuhrpark ' + tr.length]].map(([k, n]) => '<button type="button" role="tab" data-do="part" data-v="' + k + '" aria-pressed="' + (k === part) + '" aria-selected="' + (k === part) + '">' + n + '</button>').join('') + '</div>';
      if (part === 'mein') return top + (bad.length ? '<h3>Braucht dich<span class="num">' + bad.length + '</span></h3>' + bad.slice(0, ui.all || bad.length < 7 ? 999 : 5).map(row).join('') + (ui.all || bad.length < 7 ? '' : '<button type="button" class="wide" data-do="allBars">' + (bad.length - 5) + ' weitere zeigen</button>') : '') + (good.length ? '<h3>Läuft gut<span class="num">' + good.length + '</span></h3>' + good.map(row).join('') : '') + (l.length ? '' : '<p class="sub">Du hast noch keine Firma. Unter „Bauen“ geht es los.</p>');
      if (part === 'kauf') return top + (sale.map((b) => firmCard(b, eur(b.sale), 'Stufe ' + b.level + ', ' + (b.owner === NPC ? 'steht leer' : 'von ' + player(b.owner).name))).join('') || '<p class="sub">Gerade ist nichts im Angebot.</p>');
      return top + motorPool();
    },
    depot() {
      const d = (world.depots || []).find((x) => x.id === ui.id); if (!d) return ''; const D = E.DEPOTS[d.n], l = mine().filter((b) => E.needsGoods(TYPES[b.type]) && E.depotsNear(world.depots, b.pos).some((x) => x.d === d));
      return head(D.name, 'warehouse', D.color) + '<p>' + ['Liegt am nächsten und liefert am schnellsten, kostet aber 6 % mehr.', 'Hat alle Waren zum normalen Preis.', 'Liegt weiter weg, dafür ist die Ware 6 % billiger.'][d.n] + '</p><h3>Beliefert von dir</h3>' + (l.map((b) => firmCard(b, '', 'Antippen, dann „Ware auffüllen“')).join('') || '<p class="sub">Noch keine deiner Firmen liegt in der Nähe.</p>');
    },
    firm() {
      const b = byId.get(ui.id); if (!b) return '';
      return b.my && b.owner === S.me.id ? ownFirm(b) : otherFirm(b);
    },
    market() {
      const goods = [['', 'Alle Waren'], ...Object.entries(GOODS).map(([k, g]) => [k, g.name])], f = ui.good || '';
      const mineO = S.offers.filter((o) => o.seller === S.me.id), l = S.offers.filter((o) => o.seller !== S.me.id && (!f || o.good === f)).sort((a, b) => a.price / GOODS[a.good].price - b.price / GOODS[b.good].price);
      const part = ui.part === 'boerse' ? 'boerse' : 'ware', top = head('Markt') + '<div class="seg parts" role="tablist">' + [['ware', 'Waren'], ['boerse', 'Börse']].map(([k, n]) => '<button type="button" role="tab" data-do="part" data-v="' + k + '" aria-pressed="' + (k === part) + '" aria-selected="' + (k === part) + '">' + n + '</button>').join('') + '</div>'; if (part === 'boerse') return top + exchange();
      return top + field('mGood', 'Ware', sel('mGood', goods, f)) +
        '<h3>Angebote</h3>' + (l.map((o) => offerRow(o)).join('') || '<p class="sub">Dafür gibt es gerade kein Angebot.</p>') +
        '<h3>Deine Angebote</h3>' + (mineO.map((o) => '<div class="offer">' + icon(GOODS[o.good].icon) + '<b>' + nf(o.qty, 1) + ' ' + GOODS[o.good].name + '</b><button type="button" data-do="cancelOffer" data-id="' + o.id + '">Zurückziehen</button><span class="sub">' + eur(o.price) + ' pro ' + GOODS[o.good].unit + '</span></div>').join('') || '<p class="sub">Nichts. Verkaufen geht in deiner Firma: Ware antippen, dann „Am Markt anbieten“.</p>');
    },
    deals() {
      const others = world.players.filter((p) => p.id !== S.me.id && !p.npc), l = mine(), goods = Object.entries(GOODS).filter(([k]) => k !== 'strom').map(([k, g]) => [k, g.name]);
      const side = (c, q, g) => [c ? eur(c) : '', q ? nf(q) + ' ' + GOODS[g].name : ''].filter(Boolean).join(' und ');
      const list = S.deals.map((d) => {
        const inb = d.to === S.me.id;
        return '<div class="box"><p><b>' + esc(player(inb ? d.from : d.to).name) + '</b> ' + (inb ? 'gibt dir ' : 'bekommt ') + side(d.giveCash, d.giveQty, d.giveGood) + (inb ? ' und will ' : ', du bekommst ') + side(d.wantCash, d.wantQty, d.wantGood) + '.</p>' +
          (inb ? field('at' + d.id, 'Über welche deiner Firmen?', sel('at' + d.id, l.map((b) => [b.id, b.name]))) + '<div class="line"><button type="button" class="go" data-do="yes" data-id="' + d.id + '">Annehmen</button><button type="button" data-do="no" data-id="' + d.id + '">Ablehnen</button></div>' : '<button type="button" data-do="no" data-id="' + d.id + '">Zurückziehen</button>') + '</div>';
      }).join('');
      return team('deals') + (list || '') + (game.solo ? '<p>Du spielst gerade allein. Direkt tauschen kannst du, sobald andere in deiner Welt sind. Auf dem Weltmarkt kaufen und verkaufen Computer-Händler schon jetzt.</p>' :
        !others.length ? '<p>Noch ist niemand sonst in dieser Welt. Lade jemanden ein.</p>' :
          '<h3>Neuer Vorschlag</h3><div class="box">' + field('dTo', 'Mit wem?', sel('dTo', others.map((p) => [p.id, p.name]))) + field('dSrc', 'Über welche deiner Firmen?', sel('dSrc', l.map((b) => [b.id, b.name]))) +
          '<b>Du gibst</b><div class="line">' + field('dGQ', 'Menge', number('dGQ', 0).replace('min="1"', 'min="0"')) + field('dGG', 'Ware', sel('dGG', goods)) + '</div>' + field('dGC', 'Geld in €', number('dGC', 0).replace('min="1"', 'min="0"')) +
          '<b>Du bekommst</b><div class="line">' + field('dWQ', 'Menge', number('dWQ', 0).replace('min="1"', 'min="0"')) + field('dWG', 'Ware', sel('dWG', goods)) + '</div>' + field('dWC', 'Geld in €', number('dWC', 0).replace('min="1"', 'min="0"')) + '<button type="button" class="go" data-do="deal">Tausch vorschlagen</button></div>');
    },
    rank() {
      return team('rank') + '<p class="sub">Vermögen aus Geld und Firmenwert.</p><ol class="rank">' + S.rank.map(([id, worth, n], i) => { const p = player(id); return '<li class="' + (id === S.me.id ? 'me' : '') + '"><span>' + (i + 1) + '.</span><i style="background:' + esc(p.color) + '"></i><span>' + esc(p.name) + '<span class="sub">' + n + (n === 1 ? ' Firma' : ' Firmen') + '</span></span><span class="num">' + eur(worth) + '</span></li>'; }).join('') + '</ol>';
    },
    chat() {
      return team('chat') + '<div id="msgs">' + (S.chat.map((c) => { const p = player(c.from); return '<p><b style="color:' + esc(p.color) + '">' + esc(p.name) + '</b>' + esc(c.text) + '</p>'; }).join('') || '<p class="sub">Noch keine Nachrichten.</p>') + '</div><div class="line"><input id="say" maxlength="200" aria-label="Nachricht" placeholder="Nachricht"><button type="button" class="go" data-do="say">Senden</button></div>';
    },
    concern: () => Konzern.view(),
    /** Eigener Bereich: alles, was Läden schöner macht und Kunden anlockt. */
    style() {
      const D = E.decor, l = mine().filter(D.suits), c = guideWorld().center(); if (!l.length) return head('Gestalten') + '<p>Hier machst du die Umgebung deiner Läden schöner. Das lockt mehr Kunden an. Du brauchst dafür zuerst ein eigenes Geschäft.</p>';
      if (!l.some((b) => b.id === ui.shop)) ui.shop = l.slice().sort((a, b) => E.distKm(a.pos, c) - E.distKm(b.pos, c))[0].id; const b = byId.get(ui.shop), have = b.deko || [], now = D.charm(b, S.now), n = {}; for (const x of have) n[x[0]] = (n[x[0]] || 0) + 1;
      return head('Gestalten') + field('shop', 'Welches Geschäft?', sel('shop', l.sort((x, y) => x.name.localeCompare(y.name)).map((x) => [x.id, x.name]), b.id)) + '<h3>Anziehung<span class="num">+' + nf(now * 100, 1) + ' % Kunden</span></h3><div class="meter good"><i style="width:' + (now / D.TOP * 100).toFixed(1) + '%"></i></div><p class="sub">' + (have.length ? have.length + ' von ' + D.MAX + ' Plätzen belegt. ' : '') + 'Mischen lohnt sich: Das Gleiche noch einmal bringt jedes Mal weniger.</p><div class="decor">' +
        Object.entries(D.ITEMS).map(([k, t]) => { const low = S.me.rank < t.rank, sum = D.cost(full(b), k), more = D.charm(b, S.now, k) - now; return '<button type="button" class="' + (low ? 'locked' : S.me.cash < sum ? 'poor' : '') + '" data-do="' + (low ? 'open' : 'deko') + '" data-v="concern" data-k="' + k + '" title="' + esc(t.text) + '"><img src="' + Models.picture('deko:' + k, low ? '#9aa9b3' : S.me.color) + '" alt="" width="96" height="96">' + (n[k] ? '<em>' + n[k] + '</em>' : '') + '<b>' + t.name + '</b><span>' + (low ? icon('lock') + ' ' + esc(E.RANKS[t.rank].name) : eur(sum)) + '</span><small>' + (low ? '' : '+' + nf(more * 100, 1) + ' % Kunden') + '</small></button>'; }).join('') + '</div>' +
        (have.length ? '<h3>Steht schon da</h3>' + Object.entries(n).map(([k, c]) => '<div class="offer">' + icon(D.ITEMS[k].icon) + '<b>' + (c > 1 ? c + ' × ' : '') + D.ITEMS[k].name + '</b><button type="button" data-do="undeko" data-k="' + k + '">Entfernen</button><span class="sub">Du bekommst ' + eur(Math.round(D.cost(full(b), k) * 0.5)) + ' zurück</span></div>').join('') : '');
    },
    jobs: () => jobsView(),
    more() {
      return head('Mehr') + (game.solo ? '<h3>Allein spielen</h3><p>Dein Spielstand liegt in diesem Browser. Wenn du wiederkommst, werden bis zu 8 Stunden nachgerechnet.</p>' + (ui.sure ? '<div class="box"><p>Wirklich alles löschen? Das lässt sich nicht rückgängig machen.</p><div class="line"><button type="button" class="go" data-do="reset">Löschen</button><button type="button" data-do="unsure">Behalten</button></div></div>' : '<div class="wrap"><button type="button" data-do="sure">Neu anfangen</button></div>') :
        '<h3>Dein Spielcode</h3><p>Mit diesem Code spielst du auf einem anderen Gerät weiter. Gib ihn niemandem, er ist dein Passwort.</p><div class="line"><input id="myCode" readonly value="' + esc(game.code) + '" aria-label="Spielcode"><button type="button" data-do="copy">Kopieren</button></div><h3>Freunde einladen</h3><p>' + (invite.length ? 'Sie geben diese Adresse in der App unter „Einer Welt beitreten“ ein oder öffnen sie im Browser: <b style="user-select:all">' + invite.map(esc).join('</b> oder <b style="user-select:all">') + '</b>. Das geht im gleichen WLAN, solange Map-Tycoon bei dir offen ist.' : 'Schick ihnen die Adresse dieser Welt.') + '</p><div class="wrap"><button type="button" data-do="logout">Abmelden</button></div>') +
        (desktop ? '<div class="wrap"><button type="button" data-do="menu">Zurück zum Startmenü</button></div>' : '') + '<h3>Hilfe</h3><button type="button" class="toggle" role="switch" data-do="helper" aria-checked="' + Guide.on + '"><span>Tipps von Mia</span><i></i></button><div class="wrap"><button type="button" data-do="again">Einführung noch einmal</button></div><h3>Ton</h3>' + [['tone', 'Geräusche', Sound.on], ['music', 'Musik', Sound.music]].map(([k, n, on]) => '<button type="button" class="toggle" role="switch" data-do="' + k + '" aria-checked="' + on + '"><span>' + n + '</span><i></i></button>').join('') + '<label class="loud" for="volume">' + icon('volume-2') + '<input id="volume" type="range" min="0" max="100" step="5" aria-label="Lautstärke" value="' + Math.round(Sound.volume * 100) + '"></label><h3>Karte</h3>' + [['sky', 'Tag, Nacht und Wetter', Sky.on], ['life', 'Verkehr und Leute', Life.on], ['kinds', 'Hausfarben', GameMap.kindsOn], ['terrain', 'Berge in 3D', terrainOn], ['motion', 'Bewegung in der Oberfläche', Fx.on]].map(([k, n, on]) => '<button type="button" class="toggle" role="switch" data-do="' + k + '" aria-checked="' + on + '"><span>' + n + '</span><i></i></button>').join('') + '<p class="sub" style="margin-top:8px">Neigen und drehen: rechte Maustaste ziehen, am Handy mit zwei Fingern.</p>' + speed();
    },
  };
  let terrainOn = false, invite = [];
  const desktop = window.desktop || null;

  /** Noch nicht freigeschaltet: zeigt, ab welchem Rang es das gibt. */
  const lockCard = (k, name, rank) => '<button type="button" class="card unit locked" data-do="open" data-v="concern"><img src="' + Models.picture(k, '#9aa9b3') + '" alt="" width="72" height="72"><b>' + esc(name) + '</b><span class="num">' + icon('lock') + '</span><span class="sub">Ab Rang ' + esc(rank) + '</span></button>';
  const card = (k, t, price, what, extra) => locked(k) ? lockCard(k, t.name, locked(k)) : '<button type="button" class="card unit ' + (S.me.cash < price ? 'poor' : '') + '" data-do="' + what + '" data-t="' + k + '"><img src="' + Models.picture(k, S.me.color) + '" alt="" width="72" height="72"><b>' + t.name + '</b><span class="num">' + (what === 'pick' ? 'ab ' + eur(Math.round(price * 0.52)) : eur(price)) + '</span><span class="sub">' + esc(t.text) + (extra ? ' ' + extra : '') + '</span>' + flow(t) + '</button>';
  /** Kurz und ohne Sätze: was eine Firma braucht, was sie bringt und wie viele Leute dort arbeiten. */
  const flow = (t) => {
    if (t.gift) return '<span class="flow"><i class="out">' + icon('users') + '+' + nf(t.gift * 100) + ' % Einwohner</i><i>' + icon('award') + '+' + t.honor + ' Bekanntheit</i></span>';
    const chip = (g, n) => '<i title="' + GOODS[g].name + '">' + icon(GOODS[g].icon) + (n ? nf(n, 1) : GOODS[g].name) + '</i>', inp = Object.entries(t.in || {}).map(([g, n]) => chip(g, n)).join(''), out = t.out && t.power !== 'hub' ? Object.entries(t.out).map(([g, n]) => '<i class="out">' + icon(GOODS[g].icon) + nf(n, 1) + ' ' + GOODS[g].name + '</i>').join('') : '', sells = t.sell ? Object.keys(t.sell).map((g) => chip(g)).join('') : '';
    return '<span class="flow">' + inp + (inp && out ? '<u>' + icon('arrow-up') + '</u>' : '') + out + sells + (t.staff ? '<i title="Personal">' + icon('users') + t.staff[0] + '</i>' : '') + '</span>';
  };
  const firmCard = (b, num, sub) => '<button type="button" class="card" data-do="goto" data-id="' + b.id + '">' + badge(TYPES[b.type].icon, ownerColor(b)) + '<b>' + esc(b.name) + '</b><span class="num">' + num + '</span><span class="sub">' + esc(sub) + '</span></button>';

  function offerRow(o) {
    const g = GOODS[o.good], fits = mine().filter((b) => E.handles(full(b), o.good)), on = ui.offer === o.id, who = o.seller === NPC ? 'Händler' : player(o.seller).name;
    let h = '<div class="offer" id="o' + o.id + '">' + icon(g.icon) + '<b>' + nf(o.qty, 1) + ' ' + g.name + '</b><button type="button" data-do="offer" data-id="' + o.id + '" aria-expanded="' + on + '">' + (on ? 'Zuklappen' : 'Kaufen') + '</button><span class="sub">' + eur(o.price) + ' pro ' + g.unit + ', ' + esc(who) + (o.city ? ' aus ' + esc(o.city) : '') + '</span>';
    if (on) h += '<div class="box">' + (fits.length ? '<div class="line">' + field('oQ', 'Menge', number('oQ', Math.max(1, Math.min(Math.floor(o.qty), Math.floor(S.me.cash / o.price / 1.1) || 1)), Math.floor(o.qty))) + field('oTo', 'Wohin?', sel('oTo', fits.map((b) => [b.id, b.name]))) + '</div><p class="sub">Dazu kommt der Transport, je nach Entfernung bis etwa 10 % vom Warenwert.</p><button type="button" class="go" data-do="buy" data-id="' + o.id + '">Kaufen und liefern lassen</button>' : '<p>Keine deiner Firmen kann ' + g.name + ' aufnehmen. Ein Lagerhaus nimmt alles.</p>') + '</div>';
    return h + '</div>';
  }

  function otherFirm(b) {
    if (E.isRival(b.owner)) return rivalFirm(b);
    const t = TYPES[b.type], p = b.owner === NPC ? null : player(b.owner);
    return head(b.name, t.icon, ownerColor(b)) + '<p class="sub">' + t.name + ', Stufe ' + b.level + (b.country >= 0 ? ', ' + esc(E.GEO.countries[b.country][0]) : '') + '</p><p style="margin:8px 0">' + recipe(t) + '.</p>' +
      '<div class="kpis"><div><b>' + eur(b.worth) + '</b><span>Wert</span></div><div><b>' + esc(p ? p.name : 'Niemand') + '</b><span>Besitzer</span></div></div>' +
      (b.sale ? '<button type="button" class="go" data-do="buyCompany" data-id="' + b.id + '" data-p="' + b.sale + '"' + (S.me.cash < b.sale || locked(b.type) ? ' disabled' : '') + '>Für ' + eur(b.sale) + ' kaufen</button>' + (locked(b.type) ? '<p class="sub" style="margin-top:8px">Diese Art von Firma gibt es ab dem Rang ' + locked(b.type) + '.</p>' : '') + (S.me.cash < b.sale ? '<p class="sub" style="margin-top:8px">Dir fehlen noch ' + eur(Math.ceil(b.sale - S.me.cash)) + '.</p>' : '') : '<p>Diese Firma steht nicht zum Verkauf.' + (p ? ' Frag ' + esc(p.name) + ' im Chat.' : '') + '</p>');
  }

  function ownFirm(b) {
    const t = TYPES[b.type], m = b.my, f = full(b), out = t.gets || t.out && Object.keys(t.out)[0], up = E.upgradeCost(f);
    const site = { country: b.country, wealth: m.wealth };
    let goods = t.store ? Object.keys(GOODS) : [...Object.keys(t.sell || {}), ...Object.keys(t.in || {}).filter((g) => g !== 'strom'), ...Object.keys(t.out || {}), ...(t.gets ? [t.gets] : [])];
    if (t.store) goods = goods.filter((g) => g !== 'strom').sort((x, y) => (m.stock[y] || 0) - (m.stock[x] || 0));
    const coming = {}; S.shipments.forEach((s) => { if (s.dest === b.id) for (const [g, q] of E.cargo(s)) coming[g] = (coming[g] || 0) + q; });
    const seg = (what, cur, opts) => '<div class="seg" role="group">' + opts.map(([v, n]) => '<button type="button" data-do="set" data-k="' + what + '" data-v="' + v + '" aria-pressed="' + (String(cur) === String(v)) + '">' + n + '</button>').join('') + '</div>';
    let h = head(b.name, t.icon, S.me.color, Tower.model(b, S.now), t.rent && b.house ? EST.RENO[b.reno || 0].name + ', ' + m.homes + ' Wohnungen' : t.tower ? EST.storeys(f, S.now).up + ' Etagen, Kundschaft ×' + nf(m.demand, 1) : b.type === 'zentrale' ? 'Größe ' + (b.stage || 1) + ' von ' + CREW.STAGES : t.gift ? 'Geschenk an die Stadt' : 'Stufe ' + b.level + ' von ' + E.MAX_LEVEL + ', Kundschaft ×' + nf(m.demand, 1), m.stars && E.nature.mean(m.stars)) +
      '<div class="kpis"><div><b>' + eur(Math.round(m.rev)) + '</b><span>Einnahmen/min</span></div><div><b>' + eur(Math.round(m.exp)) + '</b><span>Ausgaben/min</span></div><div class="' + (m.rev >= m.exp ? 'up' : 'down') + '"><b>' + signed(m.rev - m.exp) + '</b><span>Gewinn/min</span></div></div>' + (m.why ? '<p class="warn">' + icon('triangle-alert') + esc(m.why) + '</p>' : m.on && !E.hours.open(b, S.now) ? '<p class="note">' + icon('moon') + 'Geschlossen bis ' + E.hours.mode(b).from + ' Uhr.</p>' : '');
    if (E.climateFit(b.type, b.pos) < 1) h += '<p class="warn">Falsches Klima: nur 30 % Ertrag.</p>';
    const needs = E.needsGoods(t), parts = [['jetzt', 'Übersicht'], ...(goods.length || t.rent || t.charge || t.guests || t.svc ? [['ware', t.rent ? 'Miete' : t.charge || t.once || SVC.KINDS[t.svc] && t.svc !== 'muell' ? 'Preis' : t.gets ? 'Lager' : 'Preise']] : []), ...(m.stars || (b.house && t.rent) ? [['kunden', t.rent ? 'Bezirk' : 'Kunden']] : []), ...(CREW.canLead(b) ? [['leute', t.staff ? 'Personal' : 'Leitung']] : []), ['mehr', 'Mehr']], part = parts.some(([k]) => k === ui.part) ? ui.part : 'jetzt';
    h += '<div class="seg parts iconed" role="tablist">' + parts.map(([k, n]) => '<button type="button" role="tab" data-do="part" data-v="' + k + '" aria-pressed="' + (k === part) + '" aria-selected="' + (k === part) + '">' + icon({ jetzt: 'layout-dashboard', ware: 'tag', kunden: 'users', leute: 'id-card', mehr: 'ellipsis' }[k]) + n + '</button>').join('') + '</div>';
    if (part === 'jetzt') {
      if (b.type !== 'zentrale' && !t.gift && !t.rent && b.level < E.MAX_LEVEL) h += '<div class="lift">' + badge('arrow-up', '#17744d') + '<span><b>Stufe ' + (b.level + 1) + '</b><small>' + (t.sell || t.guests ? 'Mehr Kunden und mehr Platz' : 'Schafft mehr pro Minute') + '</small></span><button type="button" class="go" data-do="upgrade"' + (S.me.cash < up ? ' disabled' : '') + '>Ausbauen, ' + eur(up) + '</button></div>';
      for (const e of S.affairs.news) { const x = E.EVENTS[e.k], up = Object.keys(x.boost).filter((g) => t.sell && t.sell[g]); if (up.length && E.eventHere(e, b.pos)) h += '<p class="trip">' + icon(x.icon) + '<span><b>' + x.name + '</b><small>' + up.map((g) => GOODS[g].name + ' ×' + nf(x.boost[g], 1)).join(', ') + '</small></span></p>'; }
      h += yearLine(b, t);
      if (t.line) h += lineBox(b, f); if (t.fleet) h += '<h3>Fuhrpark<span class="num">' + (S.me.trucks || []).length + ' von ' + V.slots(mine()) + ' Plätzen</span></h3><p class="sub">Freie Fahrzeuge mit Fahrer übernehmen von hier Fahrten für andere Firmen. Die Werkstatt repariert alles von allein.</p><button type="button" class="go big" data-do="toPool">' + icon('truck') + ' Zum Fuhrpark</button>';
      if (b.type === 'zentrale') h += '<p style="margin-top:12px">Bringt allen deinen Läden <b>' + (b.stage || 1) + ' % mehr Verkäufe</b> und wächst von allein mit deinem Vermögen.</p>';
      if (t.guests) h += guestBox(b, f);
      if (t.web) h += webBox(b, f); if (t.svc) h += svcBox(b, f);
      if (needs) h += supplyBox(b, f);
      if (t.power === 'hub') h += hubBox(b, f);
      if (t.charge) h += chargeBox();
      if (t.staff && (m.staff || []).length < E.jobs(f)) h += '<p class="warn">' + icon('triangle-alert') + 'Es fehlt Personal: ' + (m.staff || []).length + ' von ' + E.jobs(f) + ' Stellen besetzt. <button type="button" data-do="hire" data-w="all">Alle einstellen</button></p>';
      if (t.rent) h += estateBox(b, f);
      if (!needs && !t.rent && !t.power && out) { const cap = E.capacity(f, out), have = m.stock[out] || 0; h += '<h3>' + GOODS[out].name + ' im Lager</h3>' + bar(have, cap) + '<p class="sub">' + nf(have) + ' von ' + nf(cap) + ' ' + GOODS[out].unit + '</p>'; }
      if (t.gift || m.mode === 'haushalte') h += townBox(b); h += airBox(b, f);
      if (b.house) h += roofBox(b, f);
      h += '<div class="wrap">' + (b.type === 'zentrale' ? '<button type="button" class="go" data-do="toLab">' + icon('flask-conical') + ' Zum Labor</button>' : '') + (E.decor.suits(b) ? '<button type="button" data-do="toStyle">' + icon('flower-2') + ' Gestalten' + (b.deko && b.deko.length ? ', +' + nf(E.decor.charm(b, S.now) * 100) + ' %' : '') + '</button>' : '') + (t.mobile ? '<button type="button" data-do="move">' + icon('move') + ' Umstellen</button>' : '') + '</div>';
    } else if (part === 'ware') {
      if (t.sell || t.rent || t.charge || t.guests || (t.svc && !t.gets) || m.mode === 'haushalte') h += '<h3><label for="price">' + (t.rent ? 'Miete' : t.svc ? 'Fahrpreis' : t.guests ? 'Eintritt und Preise' : 'Verkaufspreis') + ': <span id="priceOut">' + nf(m.price * 100) + '</span> % vom Ortspreis</label></h3><input id="price" type="range" min="50" max="200" step="5" value="' + Math.round(m.price * 100) + '"><p class="sub">' + (t.rent ? 'Zu teuer, und Familien ziehen aus.' : t.guests ? 'Etwa ' + eur(t.guests.price * Math.sqrt(m.wealth) * m.price) + ' pro Gast. Teurer bringt mehr pro Gast, aber es kommen weniger.' : 'Teurer bringt mehr pro Stück, aber weniger Kunden.') + '</p>';
      if (goods.length) h += '<h3>Waren</h3>' + goods.map((g) => stockRow(b, f, g, site, coming[g] || 0)).join('');
      if (out) h += '<h3>Was passiert mit ' + GOODS[out].name + '?</h3>' + seg('mode', m.mode, [...(out === 'strom' || out === 'wasser' ? [['haushalte', 'An Haushalte']] : []), ['markt', 'Überschuss verkaufen'], ['lager', 'Behalten']]) + '<p class="sub" style="margin-top:6px">' + ({ haushalte: 'Die Häuser in der Umgebung kaufen alles, was sie brauchen.', markt: 'Was über 60 % Lagerstand liegt, geht an den Großhandel.', lager: 'Bleibt für deine Firmen und den Markt liegen.' })[m.mode] + (out === 'strom' && m.mode !== 'haushalte' ? ' Deine Fabriken nehmen sich den Strom von selbst.' : '') + '</p>';
    } else if (part === 'leute') h += staffBox(b, f); else if (part === 'kunden') h += dealBox(b, f) + (FOLK.wares(t).length && !t.once ? folkBox(b, f) : '') + (m.stars ? starBox(b, m) : '') + (t.once ? '' : townBox(b));
    else h += '<div class="box">' + '<div class="line">' + field('newName', 'Name', '<input id="newName" maxlength="32" value="' + esc(b.name) + '">') + '<button type="button" data-do="rename">Ändern</button></div>' +
      (b.sale ? '<p>Steht für ' + eur(b.sale) + ' zum Verkauf.</p><button type="button" data-do="unsale">Nicht mehr verkaufen</button>' : '<div class="line">' + field('salePrice', 'An Spieler verkaufen für €', number('salePrice', b.worth)) + '<button type="button" data-do="sale">Anbieten</button></div>') +
      '<div class="wrap"><button type="button" data-do="set" data-k="on" data-v="' + (m.on ? '' : '1') + '">' + (m.on ? 'Vorübergehend schließen' : 'Wieder öffnen') + '</button>' + (ui.sure ? '<button type="button" class="go" data-do="demolish">Ja, für ' + eur(b.worth * 0.5) + ' abgeben</button>' : '<button type="button" data-do="sure">' + (b.house ? 'An eine NPC-Familie abgeben' : 'Abreißen') + '</button>') + '</div></div>';
    return h;
  }
  /** Was Jahreszeit und Fest für diese Firma bedeuten. */
  function yearLine(b, t) {
    const B = CAL.boost(b.pos, S.now), k = CAL.season(b.pos, S.now), fest = CAL.festival(S.now), x = fest ? CAL.FESTE[fest] : CAL.SEASONS[k], list = Object.keys(t.sell || {}).filter((g) => B[g] && Math.abs(B[g] - 1) > 0.04).map((g) => GOODS[g].name + ' ×' + nf(B[g], 1)); if (t.guests && B[t.guests.kind]) list.push('Gäste ×' + nf(B[t.guests.kind], 1));
    return list.length ? '<p class="trip">' + icon(x.icon) + '<span><b>' + x.name + '</b><small>' + list.join(', ') + '</small></span></p>' : '';
  }
  /** Jahreskarte: wo im Jahr wir stehen und welche Feste kommen. */
  function yearCard() {
    const at = GameMap.map.getCenter().toArray(), k = CAL.season(at, S.now), x = CAL.SEASONS[k], fest = CAL.festival(S.now), next = CAL.coming(S.now).filter((f) => f.k !== fest)[0], F = CAL.FESTE[next.k], B = Object.entries(CAL.boost(at, S.now)).filter(([g, f]) => GOODS[g] && Math.abs(f - 1) > 0.04).sort((a, b) => b[1] - a[1]), y = CAL.at(S.now) * 100;
    return '<div class="happen year" style="--c:' + (fest ? CAL.FESTE[fest].color : x.color) + '"><i>' + icon(fest ? CAL.FESTE[fest].icon : x.icon) + '</i><span><b>' + (fest ? CAL.FESTE[fest].name + ', ' : '') + x.name + '</b><small>' + (fest ? CAL.FESTE[fest].text : x.text) + '</small><span class="ring" role="img" aria-label="Das Jahr ist zu ' + nf(y) + ' % vorbei"><u style="left:' + y.toFixed(1) + '%"></u>' + Object.values(CAL.FESTE).map((f) => '<em title="' + f.name + '" style="left:' + (f.from * 100).toFixed(1) + '%;width:' + ((Math.min(1, f.to) - f.from) * 100).toFixed(1) + '%;background:' + f.color + '"></em>').join('') + '</span><small>Als Nächstes: ' + F.name + ' in ' + time(next.ms) + '</small><span class="flow">' + B.map(([g, f]) => '<em' + (f < 1 ? ' class="less"' : '') + '>' + icon(GOODS[g].icon) + GOODS[g].name + ' ×' + nf(f, 1) + '</em>').join('') + '</span></span></div>';
  }
  // ---------- Börse ----------
  /** Kursverlauf als Linie. Zeigt beim Drüberfahren den Kurs an dieser Stelle. */
  function curve(h, color, paid) {
    const W = 320, H = 64, lo = Math.min(...h) * 0.99, hi = Math.max(...h) * 1.01, X = (i) => i / (h.length - 1) * (W - 12) + 2, Y = (v) => H - 6 - (v - lo) / (hi - lo || 1) * (H - 12), pts = h.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1));
    return '<div class="curve" data-h="' + h.join() + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kurs der letzten Minuten, zuletzt ' + eur(h[h.length - 1]) + '"><path d="M' + pts.join('L') + 'L' + X(h.length - 1).toFixed(1) + ',' + H + 'L2,' + H + 'Z" fill="' + color + '" opacity=".1"/>' + (paid > lo && paid < hi ? '<path d="M2,' + Y(paid).toFixed(1) + 'H' + (W - 10) + '" stroke="#8b98a0" stroke-width="1" stroke-dasharray="3 3"/>' : '') + '<path d="M' + pts.join('L') + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + X(h.length - 1).toFixed(1) + '" cy="' + Y(h[h.length - 1]).toFixed(1) + '" r="4" fill="' + color + '" stroke="#fff" stroke-width="2"/></svg><i hidden></i><b hidden></b></div>';
  }
  function exchange() {
    if (S.me.rank < E.stocks.RANK) return '<div class="tower"><p>An der Börse kaufst du Anteile an deinen Rivalen. Sie öffnet für dich ab dem Rang ' + E.RANKS[E.stocks.RANK].name + '.</p></div>';
    const l = S.stocks, mineAll = l.reduce((s, x) => s + x.have * x.one, 0), paid = l.reduce((s, x) => s + x.paid, 0), per = l.reduce((s, x) => s + x.have * x.one * E.stocks.DIV, 0);
    return '<p class="sub">Kaufe Anteile an deinen Rivalen. Du bekommst laufend Geld aus ihrem Gewinn, und mit 100 % gehört dir die ganze Firma.</p><div class="kpis"><div><b>' + eur(Math.round(mineAll)) + '</b><span>Deine Anteile</span></div><div><b>' + (paid ? signed(Math.round(mineAll - paid)) : '–') + '</b><span>Seit dem Kauf</span></div><div><b>' + eur(Math.round(per)) + '</b><span>Gewinnanteil/min</span></div></div>' + l.map((x) => {
      const r = E.RIVALS[x.id], h = x.h, d = h.length > 1 ? (h[h.length - 1] / h[0] - 1) * 100 : 0, on = ui.stock === x.id; if (!x.live) return '<div class="foe off"><span class="plate" style="background:' + r.color + '">' + icon(r.logo) + '</span><span><b>' + r.name + '</b><small>Übernommen, nicht mehr an der Börse.</small></span></div>';
      return '<div class="stock"><div class="foe"><span class="plate" style="background:' + r.color + '">' + icon(r.logo) + '</span><span><b>' + r.name + '</b><small>' + (x.have ? 'Dir gehören ' + nf(x.have) + ' %' + (x.have >= E.stocks.HALF ? ', du bestimmst mit' : '') : 'Noch keine Anteile') + '</small></span><span class="rate"><b>' + eur(Math.round(x.one)) + '</b><small class="' + (d < 0 ? 'bad' : 'ok') + '">' + (d < 0 ? '▼ ' : '▲ ') + nf(Math.abs(d), 1) + ' %</small></span></div>' + curve(h, r.color, x.have ? x.paid / x.have : 0) +
        (x.have ? '<div class="meter own" title="Dein Anteil"><i style="width:' + x.have + '%;background:' + r.color + '"></i><u></u></div>' : '') + '<div class="wrap">' + (x.buy.length ? x.buy.map(([n, c]) => '<button type="button" data-do="shares" data-id="' + x.id + '" data-n="' + n + '"' + (S.me.cash < c ? ' disabled' : '') + ' title="' + eur(Math.ceil(c)) + '">+' + n + ' %<small>' + eur(Math.ceil(c)) + '</small></button>').join('') : '<span class="sub">Alle Anteile sind vergeben.</span>') + '</div>' + (x.have ? '<div class="wrap"><button type="button" class="quiet" data-do="unshare" data-id="' + x.id + '" data-n="' + Math.ceil(x.have / 2) + '">Hälfte verkaufen</button><button type="button" class="quiet" data-do="unshare" data-id="' + x.id + '" data-n="' + x.have + '">Alles verkaufen, ' + eur(Math.floor(x.one * x.have * 0.99 * Math.exp(-x.have * 0.003))) + '</button></div>' : '') + '</div>';
    }).join('') + '<p class="sub" style="margin-top:12px">Ein Prozent kostet den angezeigten Kurs, dazu kommt 1 % Gebühr. Große Käufe treiben den Kurs nach oben.</p>';
  }
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest && e.target.closest('.curve'); for (const o of document.querySelectorAll('.curve.on')) if (o !== c) { o.classList.remove('on'); o.children[1].hidden = o.children[2].hidden = true; } if (!c) return;
    const h = c.dataset.h.split(',').map(Number), q = c.getBoundingClientRect(), k = (e.clientX - q.left) / q.width, i = Math.max(0, Math.min(h.length - 1, Math.round((k * 320 - 2) / 308 * (h.length - 1)))), x = (i / (h.length - 1) * 308 + 2) / 320 * 100, ago = (h.length - 1 - i) * 15; c.classList.add('on'); const [, l, t] = c.children; l.hidden = t.hidden = false; l.style.left = x + '%'; t.style.left = Math.max(16, Math.min(84, x)) + '%'; t.textContent = eur(Math.round(h[i])) + (ago ? ', vor ' + (ago < 60 ? ago + ' s' : nf(ago / 60, 1) + ' min') : ', jetzt');
  });
  /** Wie viele Gäste da sind und was sie gerade anlockt. */
  function guestBox(b, f) {
    const t = TYPES[b.type], x = E.leisure.rhythm(b, S.now), near = E.leisure.sights(world.buildings, b.pos).filter((o) => o.id !== b.id), line = (ic, a, c) => '<p class="trip">' + icon(ic) + '<span><b>' + a + '</b><small>' + c + '</small></span></p>';
    let h = line('users', nf(b.my.crowd || 0) + (t.once ? ' Touristen' : ' Gäste') + ' pro Minute', 'Jeder zahlt etwa ' + eur(t.guests.price * Math.sqrt(b.my.wealth) * b.my.price));
    if (x.text) h += line('ticket', x.text, 'Es ist gerade ' + (x.f > 1.3 || x.busy ? 'voll' : x.f > 0.8 ? 'gut besucht' : 'ruhig')); if (x.ms) h += line('goal', x.on ? 'Das Spiel läuft' : 'Nächstes Spiel in ' + time(x.ms), x.on ? 'Noch ' + time(x.ms) + ', die Ränge sind voll' : 'Zwischen den Spielen kommt niemand');
    if (t.once) h += line('map-pinned', 'Einmalig auf der Welt', 'Läden bis ' + E.leisure.NEAR + ' km weit verkaufen 10 % mehr, Freizeitbetriebe 25 %'); else if (near.length) h += line('landmark', near.length === 1 ? esc(near[0].name) + ' ist in der Nähe' : near.length + ' Wahrzeichen in der Nähe', 'Touristen bringen ' + 25 * Math.min(4, near.length) + ' % mehr Gäste'); return h;
  }
  const bar = (have, cap, plus) => '<div class="bigfill" role="img" aria-label="Lager ' + nf(have / cap * 100) + ' % voll"><i style="width:' + Math.min(100, have / cap * 100).toFixed(1) + '%"' + (have / cap < 0.15 ? ' class="low"' : '') + '></i>' + (plus ? '<em style="width:' + Math.min(100 - have / cap * 100, plus / cap * 100).toFixed(1) + '%"></em>' : '') + '</div>';
  const time = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 90 ? s + ' s' : nf(s / 60, 1) + ' min'; };
  /** Lagerplatz, ein Knopf zum Auffüllen und die Wahl von Großlager und LKW. */
  function supplyBox(b, f) {
    const t = TYPES[b.type], goods = Object.keys(t.sell || t.in).filter((g) => g !== 'strom'), way = S.shipments.filter((s) => s.dest === b.id), on = way.reduce((n, s) => n + E.cargo(s).reduce((q, [g, v]) => q + (goods.includes(g) ? v : 0), 0), 0);
    const cap = goods.reduce((n, g) => n + E.capacity(f, g), 0), have = goods.reduce((n, g) => n + (b.my.stock[g] || 0), 0), all = (S.me.trucks || []).length;
    let load = null; for (const g of goods) { const inc = way.reduce((n, s) => n + E.cargo(s).reduce((q, [h, v]) => q + (h === g ? v : 0), 0), 0), q = Math.floor(E.capacity(f, g) - (b.my.stock[g] || 0) - inc); if (q >= 1) (load = load || {})[g] = q; }
    const own = E.freeTruck(S.me, S.now, load), useOwn = ui.rent !== true && own || false, home = V.yards(mine()).length > 0, l = E.depotsNear(world.depots || [], b.pos), cur = l.find((x) => x.d.n === (b.my.depot === undefined ? 1 : b.my.depot)) || l[0];
    let h = '<h3>Lagerplatz<span class="num">' + nf(have) + ' von ' + nf(cap) + '</span></h3>' + bar(have, cap, on);
    for (const s of way) { const st = Cargo.state(s); h += '<div class="trip">' + icon(s.road ? 'truck' : 'package') + '<span><b>' + (s.own ? 'Dein ' + V.CARS[s.car || 'lkw'].name + ' ' : s.road ? 'LKW ' : 'Lieferung ') + st.text + '</b><small>' + (st.unload === undefined ? 'Noch etwa ' + time(st.left * 1000) : 'Kiste für Kiste ins Lager') + '</small><i class="drive"><u style="width:' + (100 * (st.unload === undefined ? st.part : st.unload)).toFixed(0) + '%"></u></i></span>' + (s.road ? '<button type="button" data-do="watch" data-id="' + s.id + '">Ansehen</button>' : '') + '</div>'; }
    if (!cur) return h;
    const q = load && E.quote(f, load, cur, useOwn, S.now, home);
    h += '<button type="button" class="go big" data-do="refill"' + (q && S.me.cash > q.fee + 1 ? '' : ' disabled') + '>' + icon('truck') + (q ? ' Ware auffüllen, ' + eur(Math.ceil(Math.min(q.sum, Math.max(S.me.cash, q.fee)))) : on ? ' Ware ist unterwegs' : ' Lager ist voll') + '</button>' + (q && S.me.cash < q.sum ? '<p class="sub">Dein Geld reicht nicht für alles. Der LKW bringt so viel, wie geht.</p>' : '') + (useOwn && load && V.fit(load, own) !== load ? '<p class="sub">In deinen ' + V.kind(own).name + ' passen ' + nf(V.kind(own).cap) + ' Stück. Der Rest braucht eine zweite Fahrt.</p>' : '') + (b.my.fresh > S.now ? '<p class="trip">' + icon('snowflake') + '<span><b>Ganz frisch</b><small>12 % mehr Einnahmen bei Kühlware, noch ' + time(b.my.fresh - S.now) + '</small></span></p>' : '');
    const probe = load || { [goods[0]]: E.capacity(f, goods[0]) };
    h += '<details class="how"><summary>' + icon('settings') + '<span><b>Lieferung einstellen</b><small>' + E.DEPOTS[cur.d.n].name + ', ' + (useOwn ? 'dein ' + V.kind(own).name : 'gemieteter LKW') + (b.my.auto === 'alles' && CREW.runs(b.my) ? ', automatisch' : '') + '</small></span></summary><h3>Woher?</h3><div class="choice" role="group">' + l.map((x) => { const D = E.DEPOTS[x.d.n], p = E.quote(f, probe, x, useOwn, S.now, home); return '<button type="button" data-do="set" data-k="depot" data-v="' + x.d.n + '" aria-pressed="' + (x === cur) + '"><i style="background:' + D.color + '"></i><b>' + D.name + '</b><small>' + eur(Math.ceil(p.sum)) + '<br>' + time(p.ms) + '</small></button>'; }).join('') + '</div>';
    h += '<h3>Womit?</h3><div class="choice two" role="group"><button type="button" data-do="hireTruck" data-v="1" aria-pressed="' + !useOwn + '"><b>LKW mieten</b><small>' + eur(E.quote(f, probe, cur, false, S.now).fee) + ' im Preis drin</small></button>' +
      (all ? '<button type="button" data-do="hireTruck" data-v="" aria-pressed="' + !!useOwn + '"' + (own ? '' : ' disabled') + '><b>' + (own ? 'Dein ' + V.kind(own).name : 'Eigenes Fahrzeug') + '</b><small>' + (own ? eur(E.quote(f, probe, cur, own, S.now, home).fee) + ' Sprit, ' + S.me.trucks.filter((x) => x.until <= S.now).length + ' von ' + all + ' frei' : 'Alle ' + all + ' unterwegs') + '</small></button>' : '<button type="button" data-do="buyTruck"' + (S.me.cash < V.CARS.lkw.cost ? ' disabled' : '') + '><b>LKW kaufen, ' + eur(V.CARS.lkw.cost) + '</b><small>danach nur noch Sprit</small></button>') + '</div>';
    return h + '</details>' + (CREW.runs(b.my) ? '<label class="switch"><input type="checkbox" id="auto"' + (b.my.auto === 'alles' ? ' checked' : '') + '><span>' + (b.my.boss ? esc(b.my.boss.name) + ' bestellt von allein nach' : 'Du bestellst hier nebenbei selbst nach') + '</span></label>' : '<button type="button" class="hintline" data-do="part" data-v="leute">' + icon('graduation-cap') + '<span><b>Soll das von allein laufen?</b><small>Dafür braucht die Firma eine Leitung.</small></span></button>');
  }

  /** Hafen und Flughafen: Ziel wählen, Fahrzeuge verfolgen und sehen, was die Ladung gebracht hat. */
  const PHASE = { laden: 'wird beladen', hin: 'unterwegs nach ', dort: 'wird entladen in ', heim: 'auf dem Heimweg aus ' };
  function lineBox(b, f) {
    const t = TYPES[b.type], L = E.LINES[t.line], r = b.route, load = (o) => Object.entries(o || {}).map(([g, q]) => nf(q) + ' ' + GOODS[g].name).join(', '); let h = '';
    if (r) {
      h += '<h3>Route nach ' + esc(r.name) + '<span class="num">' + nf(r.km) + ' km</span></h3>' + (b.fleet || []).map((t0, i) => { const [k, p] = E.routePhase(b, t0, S.now), c = load((b.my.load || [])[i]); return '<div class="trip">' + icon(L.icon) + '<span><b>' + L.name + (b.fleet.length > 1 ? ' ' + (i + 1) : '') + ' ' + PHASE[k] + (k === 'laden' ? '' : esc(r.name)) + '</b><small>' + (c && k !== 'heim' ? esc(c) : 'Fracht für Kunden') + '</small><i class="drive"><u style="width:' + (100 * (k === 'heim' ? 1 - p : k === 'dort' ? 1 : p)).toFixed(0) + '%"></u></i></span><button type="button" data-do="seeShip" data-i="' + i + '">Ansehen</button></div>'; }).join('') +
        (b.my.last ? '<p class="sub" style="margin-top:9px">Zuletzt verkauft: ' + esc(load(b.my.last.load)) + ' für <b>' + eur(b.my.last.sum) + '</b>.</p>' : '') + (b.level < E.MAX_LEVEL ? '<p class="sub" style="margin-top:6px">Jede Stufe bringt ein ' + L.name + ' mehr.</p>' : '');
    }
    if (!r || ui.goals) {
      if (!goals || goals.id !== b.id) goals = { id: b.id, list: [], all: E.targets(t.line).slice().sort((x, y) => E.distKm(y.pos, b.pos) - E.distKm(x.pos, b.pos)) };
      const T = performance.now(); while (goals.all.length && performance.now() - T < 25) { const x = goals.all.pop(), p = E.routePlan(b, x.i); if (p) goals.list.push(p); }   // Seewege nach und nach, damit nichts hakt
      if (goals.all.length) setTimeout(() => { if (ui.id === b.id) render(); }, 60);
      h += '<h3>' + (r ? 'Neues Ziel' : 'Wohin soll es gehen?') + '</h3><p class="sub">Große, reiche und weit entfernte Städte zahlen am meisten.</p><div class="goals">' + goals.list.slice().sort((x, y) => y.fee - x.fee).map((p) => '<button type="button" data-do="route" data-i="' + p.to + '" aria-pressed="' + !!(r && r.to === p.to) + '"><b>' + esc(p.name) + '</b><span>' + eur(p.fee) + '/min</span><small>' + nf(p.km) + ' km, ' + time(p.ms) + '</small></button>').join('') + '</div>';
    } else h += '<div class="wrap"><button type="button" data-do="goals">' + icon(L.icon) + ' Anderes Ziel wählen</button></div>';
    const have = Object.values(b.my.stock).reduce((s, v) => s + v, 0);
    return h + '<h3>Deine Ware mitschicken</h3><p>' + (have >= 1 ? nf(have) + ' Stück liegen bereit und fahren beim nächsten Mal mit. ' : '') + 'Je Fahrt passen ' + nf(L.hold) + ' Stück an Bord. Am Ziel wird alles sofort verkauft, in reichen Städten zu hohen Preisen.</p><label class="switch"><input type="checkbox" id="collect"' + (b.my.collect !== false ? ' checked' : '') + '><span>Überschuss aus deinen Fabriken im Umkreis von 80 km abholen</span></label><p class="sub" style="margin-top:10px">' + (t.line === 'see' ? 'Weite Bestellungen in der Nähe deines Hafens kosten weniger Fracht.' : 'Weite Bestellungen in der Nähe deines Flughafens kommen viel schneller an.') + '</p>';
  }
  let goals = null;
  /** Wie sich der Bezirk rund um einen Laden entwickelt und was den Leuten fehlt. */
  function townBox(b) {
    const t = S.towns.find((x) => x.k === E.townKey(b.pos)); if (!t) return ''; const need = Object.entries(E.NEEDS).sort((p, q) => q[1] - p[1]).filter(([g]) => !t.have.includes(g)).slice(0, 3);
    return '<h3>Bezirk' + (t.city ? ' in ' + esc(t.city) : '') + '<span class="num">+' + nf(t.g * 100) + ' % Einwohner</span></h3><div class="meter"><i style="width:' + (t.g / 0.9 * 100).toFixed(1) + '%"></i></div><p class="sub">' + (t.g > t.want + 0.01 ? 'Leute ziehen weg, weil etwas fehlt. ' : t.g < t.want - 0.01 ? 'Wächst gerade. Mehr Einwohner sind mehr Kunden. ' : '') + (need.length ? 'Den Leuten fehlt noch: ' : 'Hier gibt es alles.') + '</p>' + (need.length ? '<span class="flow">' + need.map(([g]) => '<em>' + icon(GOODS[g].icon) + GOODS[g].name + '</em>').join('') + '</span>' : '');
  }

  const starRow = (v) => '<span class="stars" role="img" aria-label="' + nf(v, 1) + ' von 5 Sternen">' + [1, 2, 3, 4, 5].map((i) => '<i style="--f:' + Math.round(Math.max(0, Math.min(1, v - i + 1)) * 100) + '%"></i>').join('') + '</span>';
  /** Sterne und die letzten Bewertungen eines Ladens. */
  function starBox(b, m) {
    const N = E.nature, v = N.mean(m.stars), low = m.stars.indexOf(Math.min(...m.stars)), more = Math.round((N.stars(m) - 1) * 100), tip = m.stars[low] > 3.9 ? '' : ['Senk deine Preise ein wenig, dann steigen die Sterne.', 'Füll das Lager öfter auf, dann steigen die Sterne.', 'Stell mehr oder bessere Leute ein, dann steigen die Sterne.'][low];
    return '<div class="rating"><b>' + nf(v, 1) + '</b><span>' + starRow(v) + '<small>' + nf(Math.floor(m.votes || 0)) + ' Bewertungen, ' + (more >= 0 ? '+' : '−') + Math.abs(more) + ' % Kunden</small></span></div>' + N.PARTS.map(([, n], i) => '<div class="score"><span>' + n + '</span><div class="meter"><i style="width:' + ((m.stars[i] - 1) * 25).toFixed(0) + '%"></i></div><b class="num">' + nf(m.stars[i], 1) + '</b></div>').join('') + (tip ? '<p class="tip">' + icon('lightbulb') + tip + '</p>' : '') +
      '<h3>Das sagen deine Kunden</h3>' + N.reviews(full(b), m.stars, S.now, 4).map((r) => '<blockquote class="review">' + starRow(r.stars) + '<p>' + esc(r.text) + '</p><small>' + esc(r.name) + ', ' + (r.ms < 60000 ? 'gerade eben' : 'vor ' + Math.floor(r.ms / 60000) + ' min') + '</small></blockquote>').join('');
  }
  /** Was dieser Betrieb mit der Luft macht, und Dreck aus der Nachbarschaft. */
  function airBox(b, f) {
    const N = E.nature, d = N.DIRT[b.type], t = TYPES[b.type], near = (t.sell || t.guests || t.rent) && b.my.dirt > 4 ? Math.round(Math.min(25, b.my.dirt / 0.9)) : 0, cost = N.filterCost(f);
    return (near ? '<p class="warn">Schmutzige Luft in der Nähe kostet hier ' + near + ' % Kunden. Ein Filter in der Fabrik oder ein Stadtpark hilft.</p>' : '') + (d ? '<h3>Umwelt<span class="num">' + nf(N.dirty(f), 1) + ' Dreck</span></h3>' + (b.filter ? '<p class="sub">' + icon('leaf') + ' Der Filter hält zwei Drittel vom Dreck zurück.</p>' : '<button type="button" data-do="filter"' + (S.me.cash < cost ? ' disabled' : '') + '>' + icon('leaf') + ' Filter einbauen, ' + eur(cost) + '</button><p class="sub" style="margin-top:6px">Danach kommen zwei Drittel weniger Dreck aus dem Schornstein.</p>') : '');
  }

  const FOLK = E.folk, FG = Object.values(FOLK.GROUPS);
  /** Wer an einem Ort wohnt: ein Balken mit drei Teilen und was das für eine Firma heißt. */
  const folkBar = (m) => '<div class="folk" role="img" aria-label="' + FG.map((g, i) => g.name + ' ' + nf(m[i] * 100) + ' %').join(', ') + '"><div>' + FG.map((g, i) => '<i style="width:' + (m[i] * 100).toFixed(1) + '%;background:' + g.color + '" title="' + g.name + ': ' + nf(m[i] * 100) + ' %"></i>').join('') + '</div><span>' + FG.map((g, i) => '<em><u style="background:' + g.color + '"></u>' + g.name + ' <b>' + nf(m[i] * 100) + ' %</b></em>').join('') + '</span></div>';
  const fitWord = (f) => (f > 1.15 ? ['passt sehr gut hierher', 'ok'] : f > 1.02 ? ['passt gut hierher', 'ok'] : f > 0.92 ? ['passt ganz gut', ''] : ['passt nicht so gut hierher', 'bad']);
  function folkBox(b, f) {
    const m = FOLK.mix(world.buildings, b.pos), t = TYPES[b.type], top = m.indexOf(Math.max(...m)), G = FG[top], w = FOLK.wares(t), love = w.filter((g) => G.likes[g] > 1.05 && GOODS[g]).map((g) => GOODS[g].name), at = FOLK.fit(m, b.type);
    return '<h3>Wer wohnt hier?' + (at ? '<span class="num">' + (at >= 1 ? '+' : '−') + nf(Math.abs(at - 1) * 100) + ' % Verkäufe</span>' : '') + '</h3>' + folkBar(m) + '<p class="tip">' + icon(G.icon) + 'Hier leben viele ' + G.name + '. Sie ' + G.text + (love.length ? ' und mögen besonders ' + love.join(' und ') : '') + '. ' + (top === 0 ? (f.price > 1.02 ? 'Ein kleinerer Preis lohnt sich hier.' : 'Günstige Preise ziehen sie an.') : top === 2 ? (f.price < 1.1 ? 'Du kannst hier mehr verlangen.' : 'Deine höheren Preise stören sie kaum.') : 'Normale Preise passen hier am besten.') + '</p>';
  }
  const EST = E.estate;
  /** Mieter, laufende Baustelle und was man am Haus machen kann. */
  function estateBox(b, f) {
    const t = TYPES[b.type], m = b.my, office = b.type === 'bueroturm', one = office ? 'Büros' : 'Wohnungen', W = b.work, next = EST.RENO[(b.reno || 0) + 1], cash = S.me.cash, up = E.upgradeCost(f);
    const card = (ic, name, text, does, label, cost, off) => '<div class="project">' + badge(ic, S.me.color) + '<span><b>' + name + '</b><small>' + text + '</small></span><button type="button" data-do="' + does + '"' + (off || cash < cost ? ' disabled' : '') + '>' + (label || eur(cost)) + '</button></div>';
    let h = W && W.k === 'bau' ? '' : '<h3>Mieter<span class="num">' + Math.floor(m.tenants + 1e-6) + ' von ' + m.homes + ' ' + one + '</span></h3>' + bar(m.tenants, m.homes) + '<p class="sub">' + (office ? 'Jede Firma' : 'Jede Familie') + ' zahlt ' + eur(+E.rentOf(f).toFixed(2)) + ' pro Minute' + (W ? ', während der Arbeiten etwas weniger' : '') + '.</p>';
    if (W) { const s = t.tower && W.k !== 'reno' && EST.storeys(f, S.now); h += '<div class="siteline">' + icon('hard-hat') + '<span><b>' + ({ bau: 'Dein Hochhaus wächst', hoch: 'Es geht weiter in die Höhe', stock: 'Zwei neue Etagen entstehen', reno: EST.RENO[(b.reno || 0) + 1].name }[W.k]) + '</b><small>' + (s ? 'Etage ' + s.up + ' von ' + s.all + ', ' : '') + 'noch ' + time(W.t1 - S.now) + '</small><i class="drive"><u style="width:' + (EST.part(f, S.now) * 100).toFixed(0) + '%"></u></i></span><button type="button" data-do="seeSite">Zusehen</button></div>'; }
    h += '<h3>Ausbauen</h3>'; if (t.tower) h += b.level < E.MAX_LEVEL ? card('arrow-up', 'Bis Etage ' + EST.FLOORS[b.level], EST.flats(b, b.level + 1) - EST.flats(b) + ' neue ' + one + ', bessere Aussicht, 12 % mehr Miete', 'upgrade', '', up, W) : '<p class="sub">Mit ' + EST.FLOORS[4] + ' Etagen ist dein Hochhaus ganz oben angekommen.</p>';
    if (next) h += card(next.icon, next.name, next.text, 'renovate', '', EST.renoCost(f), W); if (b.house) h += EST.canUp(f) ? card('layers-2', 'Zwei Etagen aufstocken', EST.perFloor(f) * 2 + ' neue Wohnungen oben drauf', 'raise', '', EST.upCost(f), W) : '<p class="sub">Höher darf dieses Haus nicht werden.</p>';
    return h;
  }
  const V = E.motor, SHOP = E.webshop;
  /** Onlineshop: Pakete pro Minute, Lieferwagen und Versand. */
  const SVC = E.services;
  /** Dienste: Auslastung, Wagen und bei Bussen die eigene Linie. */
  function svcBox(b, f) {
    const K = SVC.kind(b), o = b.my.svc || { all: 0, done: 0, sum: 0 }, n = SVC.cars(b), max = SVC.most(b), pace = SVC.pace(f) * E.staffFactor(f), full = pace ? o.all / pace : 0, l = SVC.stops(b), line = K.car === 'bus' && l.length < 2;
    let h = ''; if (K.car === 'bus') h += '<h3>Deine Linie<span class="num">' + l.length + ' von ' + SVC.room(b) + ' Haltestellen</span></h3>' + (l.length > 1 ? '<div class="busline">' + l.map((q, i) => '<i title="Haltestelle ' + (i + 1) + ': etwa ' + nf(SVC.riders(q)) + ' Leute pro Minute" style="--s:' + Math.min(1, 0.45 + SVC.riders(q) / 40).toFixed(2) + '"><u></u></i>').join('') + '</div><p class="sub">' + nf(SVC.length(b), 1) + ' km lang. Je größer der Punkt, desto mehr Leute steigen dort ein. Deine Läden an der Strecke bekommen ' + nf(SVC.LINE.pull * 100) + ' % mehr Kunden.</p>' : '<p class="sub">Stell mindestens zwei Haltestellen auf, am besten dort, wo viel los ist und deine Läden stehen.</p>') + '<div class="wrap"><button type="button" class="' + (line ? 'go' : '') + '" data-do="halts"' + (l.length >= SVC.room(b) ? ' disabled' : '') + '>' + icon('map-pin-plus') + ' Haltestelle, ' + eur(SVC.LINE.cost) + '</button>' + (l.length ? '<button type="button" class="quiet" data-do="dropStop">Letzte entfernen</button>' : '') + '</div>';
    h += '<h3>' + K.what + '<span class="num">' + nf(o.done, 1) + ' pro Minute</span></h3><div class="vans"><img src="' + Models.picture('wagen:' + K.car, S.me.color) + '" alt="" width="84" height="84"><div><b>' + n + ' ' + (n === 1 ? K.one : K.many) + '</b><small>' + (line ? 'Warten auf ihre Linie' : full > 1.05 ? K.busy : full > 0.75 ? 'Gut ausgelastet' : K.calm) + '</small><div class="meter"><i' + (full > 1.05 ? ' class="low"' : '') + ' style="width:' + Math.min(100, full * 100).toFixed(0) + '%"></i></div></div></div><div class="wrap">' +
      (n < max ? '<button type="button" data-do="buyCar"' + (S.me.cash < K.cost ? ' disabled' : '') + '>' + icon('plus') + ' Noch ein ' + K.one + ', ' + eur(K.cost) + '</button>' : '<span class="sub">' + (b.level < E.MAX_LEVEL ? 'Mehr Wagen passen erst nach dem Ausbau hin.' : 'Alle Plätze sind belegt.') + '</span>') + '<button type="button" data-do="seeCar">Zusehen</button>' + (n > 1 ? '<button type="button" class="quiet" data-do="sellCar">Einen verkaufen</button>' : '') + '</div>';
    return h + (o.sum >= 1 ? '<p class="sub">Bisher ' + nf(Math.floor(o.sum)) + ' ' + K.what + (K.car === 'muell' ? ' eingesammelt. Die Hälfte davon sind Altstoffe für einen Recyclinghof' : ' insgesamt') + '.</p>' : '');
  }
  function placeHalts(b) { startPlacing('busbahnhof', 'halt', b.id); const l = SVC.stops(b); GameMap.fly(l.length ? l[l.length - 1] : b.pos, 16.4, 40); }
  async function putHalt(pos) { const r = await act('busStop', { id: placing.id, pos }); if (r.ok) { Sound.play('bau', 0.6); toast('Haltestelle ' + r.n + ' steht.', 'geld'); render(); follow(); } }
  function webBox(b, f) {
    const o = b.my.web || { all: 0, sent: 0, sum: 0 }, n = SHOP.vans(b), max = SHOP.most(b), pace = SHOP.pace(f), way = SHOP.ship(b.my), full = pace ? o.all / pace : 0;
    return '<h3>Pakete<span class="num">' + nf(o.sent, 1) + ' pro Minute</span></h3><div class="vans"><img src="' + Models.picture('wagen:paket', S.me.color) + '" alt="" width="84" height="84"><div><b>' + n + (n === 1 ? ' Lieferwagen' : ' Lieferwagen') + '</b><small>' + (full > 1.02 ? 'Zu viel zu tun, Kunden warten' : full > 0.7 ? 'Gut ausgelastet' : 'Noch Platz für mehr Bestellungen') + '</small><div class="meter"><i' + (full > 1.02 ? ' class="low"' : '') + ' style="width:' + Math.min(100, full * 100).toFixed(0) + '%"></i></div></div></div><div class="wrap">' +
      (n < max ? '<button type="button" data-do="buyVan"' + (S.me.cash < SHOP.VAN.cost ? ' disabled' : '') + '>' + icon('plus') + ' Noch ein Wagen, ' + eur(SHOP.VAN.cost) + '</button>' : '<span class="sub">' + (b.level < E.MAX_LEVEL ? 'Mehr Wagen passen erst nach dem Ausbau hin.' : 'Alle Plätze sind belegt.') + '</span>') + '<button type="button" data-do="seeVan">Zusehen</button>' + (n > 1 ? '<button type="button" class="quiet" data-do="sellVan">Einen verkaufen</button>' : '') + '</div>' +
      '<h3>Versand</h3><div class="choice" role="group">' + Object.entries(SHOP.SHIP).map(([k, x]) => '<button type="button" data-do="shipping" data-v="' + k + '" aria-pressed="' + (x === way) + '">' + icon(x.icon) + '<b>' + x.name + '</b><small>' + (x.fee < 0 ? 'kostet dich ' + eur(-x.fee) : '+' + eur(x.fee) + ' je Paket') + '</small></button>').join('') + '</div><p class="sub">' + way.text + '</p>' + (o.sum >= 1 ? '<p class="sub">Schon ' + nf(Math.floor(o.sum)) + ' Pakete zugestellt.</p>' : '');
  }
  /** Fuhrpark: eigene Fahrzeuge, ihre Fahrer und neue zum Kaufen. */
  function motorPool() {
    const l = S.me.trucks || [], max = V.slots(mine()), yard = V.yards(mine())[0], sum = yard ? l.reduce((s, t) => s + (t.until <= S.now ? V.earns(t) : 0), 0) : 0;
    const one = (t) => {
      const C = V.kind(t), out = t.until > S.now, x = t.driver, on = ui.car === t.id, w = t.wear || 0, g = x && V.grade(x), T = x && V.talent(x), gain = V.earns(t);
      return '<div class="car' + (on ? ' on' : '') + '"><button type="button" data-do="car" data-id="' + t.id + '" aria-expanded="' + on + '"><img src="' + Models.picture('wagen:' + (t.k || 'lkw'), S.me.color) + '" alt="" width="72" height="72"><span><b>' + C.name + '</b><small>' + (out ? 'Unterwegs für dich, noch ' + time(t.until - S.now) : x && yard && !t.stop ? 'Fährt für andere, +' + eur(+gain.toFixed(0)) + '/min' : 'Frei') + '</small><i class="wear" title="Zustand ' + nf((1 - w) * 100) + ' %"><u style="width:' + ((1 - w) * 100).toFixed(0) + '%"' + (w > 0.6 ? ' class="low"' : '') + '></u></i></span>' + (x ? Faces.svg(x.id, S.me.color) : '<em>' + icon('user-plus') + '</em>') + '</button>' +
        (on ? '<div class="inside">' + (x ? '<p><b>' + esc(x.name) + '</b>, ' + g.title + ', ' + eur(+x.wage.toFixed(1)) + '/min</p><p class="talent">' + icon(T.icon) + '<span><b>' + T.name + '</b> ' + T.text + '</span></p><div class="meter thin" title="Erfahrung"><i style="width:' + (g.part * 100).toFixed(0) + '%"></i></div>' + (yard ? '<div class="wrap"><button type="button" data-do="jobsOff" data-id="' + t.id + '" data-v="' + (t.stop ? '' : 1) + '">' + (t.stop ? 'Darf für andere fahren' : 'Nur für mich fahren') + '</button><button type="button" data-do="fireDriver" data-id="' + t.id + '">Entlassen</button></div>' : '<p class="sub">Mit einem Betriebshof verdient ' + esc(x.name.split(' ')[0]) + ' in freien Zeiten Geld mit Fahrten für andere.</p><div class="wrap"><button type="button" data-do="fireDriver" data-id="' + t.id + '">Entlassen</button></div>') :
          '<p class="sub">Mit Fahrer geht es schneller' + (yard ? ' und in freien Zeiten kommt Geld herein' : '') + '.</p>' + V.drivers(S.me, S.now).map((y) => { const q = V.talent(y), c = V.hireCost(y); return '<div class="cand">' + Faces.svg(y.id, '') + '<span><b>' + esc(y.name) + '</b><small>' + V.grade(y).title + ', ' + eur(+y.wage.toFixed(1)) + '/min<br>' + icon(q.icon) + ' ' + q.name + ': ' + q.text + '</small></span><button type="button" data-do="hireDriver" data-id="' + t.id + '" data-w="' + y.id + '"' + (S.me.cash < c ? ' disabled' : '') + '>' + eur(c) + '</button></div>'; }).join('')) +
          '<div class="wrap">' + (w > 0.05 ? '<button type="button" data-do="fixTruck" data-id="' + t.id + '"' + (S.me.cash < V.fix(t) ? ' disabled' : '') + '>' + icon('wrench') + ' Reparieren, ' + eur(V.fix(t)) + '</button>' : '') + (out ? '' : '<button type="button" data-do="sellTruck" data-id="' + t.id + '">Verkaufen für ' + eur(V.worth(t)) + '</button>') + '</div></div>' : '') + '</div>';
    };
    return '<div class="kpis"><div><b>' + l.length + ' von ' + max + '</b><span>Stellplätze</span></div><div><b>' + l.filter((t) => t.driver).length + '</b><span>Fahrer</span></div><div><b>+' + eur(Math.round(sum)) + '</b><span>Aufträge/min</span></div></div>' + (yard ? '' : '<div class="topic">' + badge('warehouse', S.me.color) + '<span><b>Betriebshof</b><small>' + TYPES.betriebshof.text + '</small></span><button type="button" data-do="' + (locked('betriebshof') ? 'open' : 'pick') + '" data-v="concern" data-t="betriebshof">' + (locked('betriebshof') ? icon('lock') + ' Ab Rang ' + locked('betriebshof') : 'Bauen, ab ' + eur(Math.round(TYPES.betriebshof.cost * 0.52))) + '</button></div>') +
      (l.length ? '<h3>Deine Fahrzeuge</h3>' + l.map(one).join('') : '') + '<h3>Neue Fahrzeuge</h3><div class="decor cars">' + Object.entries(V.CARS).map(([k, C]) => { const low = S.me.rank < C.rank, no = low || (C.yard && !yard) || l.length >= max || S.me.cash < C.cost; return '<div class="' + (low ? 'locked' : '') + '"><img src="' + Models.picture('wagen:' + k, low ? '#9aa9b3' : S.me.color) + '" alt="" width="96" height="96"><b>' + C.name + '</b><small>' + C.text + '</small><small class="num">' + nf(C.cap) + ' Stück, Tempo ' + nf(C.speed * 100) + ' %</small><button type="button" data-do="buyTruck" data-k="' + k + '"' + (no ? ' disabled' : '') + '>' + (low ? 'Ab Rang ' + E.RANKS[C.rank].name : eur(C.cost)) + '</button></div>'; }).join('') + '</div>';
  }

  const CREW = E.crew;
  /** Eine Person mit Gesicht, Talent und Erfahrung. */
  function personCard(b, x, action, lead) {
    const t = CREW.TALENTS[CREW.talent(x)], g = CREW.grade(x), s = Math.round(CREW.skill(b, x) * 5 / 1.2 * 2) / 2;
    return '<div class="person' + (lead ? ' lead' : '') + '">' + Faces.svg(x.id, lead ? S.me.color : '') + '<div><b>' + esc(x.name) + '</b><small>' + g.title + ', ' + eur(+CREW.wage(x).toFixed(1)) + '/min</small><span class="stars" role="img" aria-label="Können ' + nf(Math.min(5, s), 1) + ' von 5"><i style="width:' + Math.min(100, s * 20) + '%"></i></span></div>' +
      '<p class="talent">' + icon(t.icon) + '<span><b>' + t.name + '</b> ' + t.text + '</span></p>' + (x.xp && !x.train ? '<div class="meter thin" title="Erfahrung"><i style="width:' + (g.part * 100).toFixed(0) + '%"></i></div>' : '') + (x.train ? '<p class="talent">' + icon('graduation-cap') + '<span>In Ausbildung zur Filialleitung, noch ' + time(x.train - S.now) + '</span></p>' : '') + '<div class="wrap">' + action + '</div></div>';
  }
  /** Leitung einer Firma: ausbilden, fertig einstellen oder verabschieden. */
  function bossBox(b) {
    const m = b.my, x = m.boss; if (!CREW.canLead(b)) return ''; const lead = TYPES[b.type].sell ? 'Filialleitung' : 'Leitung';
    if (x) return '<h3>' + lead + '</h3>' + personCard(b, x, '<button type="button" data-do="fireBoss">Entlassen</button>', true) + '<p class="sub">Bestellt Ware nach, nimmt dafür deine LKW, besetzt freie Stellen und bringt ' + nf((CREW.drive(m) - 1) * 100) + ' % mehr Leistung.</p>';
    return '<h3>' + lead + '</h3><p class="sub">Mit einer Leitung läuft hier alles von allein: Ware wird nachbestellt und freie Stellen werden besetzt.' + (TYPES[b.type].staff ? ' Am günstigsten bildest du unten jemanden aus deinem Team aus.' : '') + ' Fertige Leute kosten mehr, fangen aber sofort an.</p>' +
      CREW.leaders(full(b), S.now).map((y) => { const c = CREW.leaderCost(y); return personCard(b, y, '<button type="button" data-do="hireBoss" data-w="' + y.id + '"' + (S.me.cash < c ? ' disabled' : '') + '>Als Leitung einstellen, ' + eur(c) + '</button>'); }).join('');
  }
  const DEAL = E.deals;
  /** Laufende Aktion, neue Aktionen und die Stammkunden dieses Ladens. */
  function dealBox(b, f) {
    if (!DEAL.has(b)) return ''; const on = DEAL.on(b, S.now), d = b.deal, tired = DEAL.tired(b.my, S.now), n = Math.round((DEAL.loyal(b.my) - 1) * 100), next = DEAL.CARDS[(S.me.card || 0) + 1];
    let h = '<h3>Aktionen</h3>'; if (on) h += '<div class="siteline">' + icon(on.icon) + '<span><b>' + on.name + ' läuft</b><small>' + nf((d.x - 1) * 100) + ' % mehr Kunden, noch ' + time(d.t1 - S.now) + '</small><i class="drive"><u style="width:' + ((S.now - d.t0) / (d.t1 - d.t0) * 100).toFixed(0) + '%"></u></i></span><button type="button" data-do="stopPromo">Beenden</button></div>';
    else h += Object.entries(DEAL.KINDS).map(([k, x]) => { const c = DEAL.cost(f, k); return '<div class="project">' + badge(x.icon, S.me.color) + '<span><b>' + x.name + '</b><small>' + x.text + '<br><strong>+' + nf((DEAL.boost(world, f, k, S.now) - 1) * 100) + ' % Kunden</strong>, ' + time(x.ms) + '</small></span><button type="button" data-do="promo" data-v="' + k + '"' + (S.me.cash < c ? ' disabled' : '') + '>' + eur(c) + '</button></div>'; }).join('') + (tired > 0.05 ? '<p class="sub">' + (tired > 0.6 ? 'Die Leute haben gerade genug von Aktionen.' : 'Die letzte Aktion ist noch nicht lange her.') + ' Warte ein paar Minuten, dann wirkt die nächste wieder voll.</p>' : '');
    return h + '<h3>Stammkunden' + (S.me.card ? '<span class="num">' + nf(b.my.fans || 0) + ' von etwa ' + nf(DEAL.room(S.me, f)) + '</span>' : '') + '</h3>' + (S.me.card ? bar(b.my.fans || 0, DEAL.room(S.me, f)) + '<p class="sub">Sie bringen dir ' + n + ' % mehr Verkäufe. Gute Sterne und Aktionen locken neue an.</p>' : '') + (next ? cardRow(next) : '');
  }
  const cardRow = (c) => { const low = (S.me.rank || 0) < c.rank; return '<div class="project">' + badge(low ? 'lock' : c.icon, low ? '#9aa9b3' : S.me.color) + '<span><b>' + c.name + '</b><small>' + (low ? 'Ab Rang ' + E.RANKS[c.rank].name + '. ' : '') + c.text + ' Gilt in allen deinen Läden.</small></span>' + (low ? '' : '<button type="button" data-do="buyCard"' + (S.me.cash < c.cost ? ' disabled' : '') + '>' + eur(c.cost) + '</button>') + '</div>'; };
  const HRS = E.hours;
  /** Öffnungszeiten: ein Tag als Streifen, dazu die Wahl der Schichten und der Nachtzuschlag. */
  function hoursBox(b, f) {
    if (!HRS.has(b)) return ''; const cur = b.hours || 'normal', M = HRS.MODES[cur], h = HRS.hour(b.pos, S.now), X = HRS.EXTRA, top = 1.9, pays = (b.my.staff || []).length > 0, up = (v) => (Math.abs(v - 1) < 0.005 ? 'wie üblich' : (v > 1 ? '+' : '−') + nf(Math.abs(v - 1) * 100) + ' % Umsatz');
    return '<h3>Öffnungszeiten<span class="num">' + (HRS.open(b, S.now) ? 'Jetzt offen' : 'Jetzt zu') + '</span></h3><div class="day" role="img" aria-label="Verkäufe über den Tag, gerade ist es ' + Math.floor(h) + ' Uhr">' + Array.from({ length: 24 }, (_, i) => { const v = HRS.flow(b.type, M, i, X[b.extra || 0]); return '<i class="' + (HRS.dark(i) ? 'n' : '') + (i === Math.floor(h) ? ' now' : '') + '" title="' + i + ' Uhr: ' + (v ? nf(v * 100) + ' % vom Schnitt' : 'geschlossen') + '"><u style="height:' + Math.min(100, v / top * 100).toFixed(0) + '%"></u></i>'; }).join('') + '</div><div class="hoursaxis"><span>0</span><span>6</span><span>12</span><span>18</span><span>24 Uhr</span></div>' +
      '<div class="choice" role="group">' + Object.entries(HRS.MODES).map(([k, x]) => '<button type="button" data-do="hours" data-v="' + k + '" aria-pressed="' + (k === cur) + '">' + icon(x.icon) + '<b>' + x.name + '</b><small>' + up(HRS.total(b.type, k, b.extra)) + (pays && x.pay !== 1 ? '<br>' + (x.pay > 1 ? '+' : '−') + nf(Math.abs(x.pay - 1) * 100) + ' % Lohn' : '') + '</small></button>').join('') + '</div><p class="sub">' + (pays || cur !== 'nacht' ? M.text : 'Du bist auch nachts für alle da. Licht und Strom kosten dich etwas mehr.') + '</p>' +
      (M.night ? '<h3>Nachtzuschlag</h3><div class="seg" role="group">' + X.map((v, i) => '<button type="button" data-do="extra" data-v="' + i + '" aria-pressed="' + (i === (b.extra || 0)) + '">' + (v ? '+' + nf(v * 100) + ' %' : 'Keiner') + '</button>').join('') + '</div><p class="sub" style="margin-top:6px">Zwischen 22 und 6 Uhr nimmst du mehr pro Stück. Ein paar Kunden kommen dann nicht.</p>' : '');
  }
  function staffBox(b, f) { return hoursBox(b, f) + teamBox(b, f); }
  function teamBox(b, f) {
    const l = b.my.staff || [], n = E.jobs(f), busy = l.some((x) => x.train), boss = bossBox(b); if (!n) return boss;
    const team = '<h3>Team<span class="num">' + l.length + ' von ' + n + ' Stellen</span></h3>' + (l.length ? '<p class="sub">Löhne zusammen ' + eur(+E.wages(f).toFixed(1)) + ' pro Minute. Tempo ' + nf(E.staffFactor(f) * 100) + ' %. Wer länger dabei ist, wird besser.</p>' : '') +
      l.map((x) => personCard(b, x, (b.my.boss || busy ? '' : '<button type="button" data-do="train" data-w="' + x.id + '"' + (S.me.cash < CREW.trainCost(x) ? ' disabled' : '') + '>Zur Leitung ausbilden, ' + eur(CREW.trainCost(x)) + ', ' + time(CREW.trainMs(x)) + '</button>') + '<button type="button" data-do="fire" data-w="' + x.id + '">Entlassen</button>')).join('') +
      (l.length < n ? '<h3>Bewerbungen</h3><button type="button" class="go wide" data-do="hire" data-w="all">Alle Stellen besetzen</button>' + E.applicants(f, S.now).map((x) => personCard(b, x, '<button type="button" data-do="hire" data-w="' + x.id + '">Einstellen, ' + eur(Math.ceil(x.wage * 5)) + '</button>')).join('') + '<p class="sub">Alle 90 Sekunden kommen neue Leute.</p>' : '');
    return b.my.boss || !l.length ? (l.length ? boss + team : team + boss) : team.replace('<h3>Bewerbungen</h3>', boss + '<h3>Bewerbungen</h3>') + (l.length < n ? '' : boss);
  }
  const mwh = (v) => nf(v, 2) + ' MWh/min';
  function chargeBox() {
    const own = mine().reduce((s, x) => s + (x.my.mode === 'haushalte' ? 0 : x.my.stock.strom || 0), 0), hubsHere = hubs().length;
    return '<h3>Strom für die Autos</h3><p>' + (own > 0.5 ? 'Kommt aus deinen Speichern, dort liegen ' + nf(own) + ' MWh. Das ist fast reiner Gewinn.' : 'Kommt gerade teuer aus dem Netz. ' + (hubsHere ? 'Stell bei deinem Speicher unter „Preise“ auf „Behalten“, dann laden die Autos deinen eigenen Strom.' : 'Mit eigenem Stromspeicher und Solarpanels verdienst du viel mehr.')) + '</p>';
  }
  /** Solardach: bauen, ausbauen und was es gerade bringt. */
  function roofBox(b, f) {
    const n = E.roofPanels(f), now = S.now, price = E.sellPrice(f, 'strom', now), next = (b.roof || 0) + 1, more = E.ROOF[next], full = Object.assign({}, f, { roof: b.roof });
    const mean = (s) => Array.from({ length: 96 }, (_, i) => E.roofOutput(f, now + (i % 24) * E.DAY_MS / 24 + Math.floor(i / 24) * 91.3 * 86400000, s)).reduce((x, y) => x + y) / 96 * price;
    return '<h3>Solardach' + (b.roof ? '<span class="num">Stufe ' + b.roof + ' von 2</span>' : '') + '</h3><div class="roof"><img src="' + Models.picture('roof' + (more ? next : b.roof), S.me.color) + '" alt="" width="72" height="72"><p>' + (b.roof ? '<b>Gerade ' + eur(+(E.roofOutput(full, now) * price).toFixed(1)) + '/min</b><br>' + n + ' Module, übers Jahr im Schnitt ' + eur(+mean(b.roof).toFixed(1)) + '/min. Im Sommer mehr, im Winter weniger.' + (more ? ' Mit besseren Modulen ' + eur(+mean(2).toFixed(1)) + '/min.' : '') : n + ' Module passen auf dein Dach. Sie bringen übers Jahr im Schnitt ' + eur(+mean(1).toFixed(1)) + '/min, ganz ohne Speicher.') + '</p></div>' +
      (more ? '<button type="button" class="wide" data-do="roof"' + (S.me.cash < E.roofCost(full, next) ? ' disabled' : '') + '>' + icon('sun') + (b.roof ? ' Bessere Module legen, ' : ' Solardach bauen, ') + eur(E.roofCost(full, next)) + '</button>' : '');
  }
  function hubBox(b, f) {
    const o = E.unitOutput(Object.assign({}, f, { units: b.units }), S.now), n = (b.units || []).length, w = E.weather(b.pos, S.now);
    const total = o.sunPower + o.windPower, out = (b.units || []).length + (b.poles || []).length, have = b.my.stock.strom || 0, cap = E.capacity(f, 'strom');
    return (b.broken ? '<div class="box"><p><b>Sturmschaden</b><br>Es kommt kein Strom mehr an. Die Stadtwerke reparieren es in ' + time(b.broken - S.now) + ' kostenlos, dein Trupp sofort.</p><button type="button" class="go" data-do="repair" data-id="' + b.id + '"' + (S.me.cash < E.repairCost(f) ? ' disabled' : '') + '>Sofort reparieren, ' + eur(E.repairCost(f)) + '</button></div>' : '') + '<h3>Gespeicherter Strom<span class="num">' + nf(have, 1) + ' von ' + nf(cap) + ' MWh</span></h3>' + bar(have, cap) + '<p class="trip">' + icon(SKY[w.kind] || 'cloud-sun') + '<span><b>' + w.name + '</b><small>Solar ×' + nf(w.sun, 1) + ', Wind ×' + nf(w.wind, 1) + '</small></span></p><div class="kpis"><div><b>' + nf(o.sunPower, 1) + '</b><span>Sonne, MWh/min</span></div><div><b>' + nf(o.windPower, 1) + '</b><span>Wind, MWh/min</span></div><div><b>' + n + ' / ' + E.maxUnits(b) + '</b><span>Anlagen</span></div></div>' +
      (n ? '<div class="wrap">' + upgrades(b, Object.assign({}, f, { units: b.units })) + '<button type="button" data-do="undoUnit">' + icon('undo-2') + ' Letztes abbauen</button></div>' : '') + unitCards(f, o.by) +
      '<h3>Leitungen</h3><button type="button" class="card unit" data-do="masts" data-id="' + b.id + '"><img src="' + Models.picture('mast', S.me.color) + '" alt="" width="72" height="72"><b>Strommasten</b><span class="num">' + eur(E.mastCost(f)) + '</span><span class="sub">Dieser Speicher sammelt nur von Anlagen im Umkreis von 800 m. Mit Masten holst du auch Strom von weiter weg.</span>' + ((b.poles || []).length ? '<span class="flow"><i class="out">' + icon('zap') + b.poles.length + ' stehen</i></span>' : '') + '</button>';
  }

  function stockRow(b, f, g, site, coming) {
    const G = GOODS[g], have = b.my.stock[g] || 0, cap = E.capacity(f, g), on = ui.row === g, sellP = E.sellPrice(f, g, S.now), buyP = E.buyPrice(f, g, S.now), t = TYPES[b.type];
    let h = '<div class="stock"><button type="button" data-do="row" data-g="' + g + '" aria-expanded="' + on + '">' + icon(G.icon) + '<b>' + G.name + '</b><span class="num">' + nf(have, have < 10 ? 1 : 0) + ' / ' + nf(cap) + (coming ? ' <span class="ok">+' + nf(coming) + '</span>' : '') + '</span><span class="fill"><i class="' + (have / cap < 0.15 && !t.store ? 'low' : '') + '" style="width:' + Math.min(100, have / cap * 100).toFixed(1) + '%"></i></span></button>';
    if (on) {
      const targets = mine().filter((o) => o.id !== b.id && E.handles(full(o), g)), n = Math.max(1, Math.floor(have / 2)), free = Math.max(1, Math.floor((cap - have - coming) / 2));
      h += '<div class="box"><p class="sub">Großhandel hier: Einkauf ' + eur(buyP) + ', Verkauf ' + eur(sellP) + (t.sell ? '. Ladenpreis ' + eur(E.localPrice(g, site, S.now) * b.my.price) : '') + '</p>';
      if (g !== 'strom') h += '<div class="line">' + field('qBuy', 'Einkaufen', number('qBuy', free)) + '<button type="button" data-do="order" data-g="' + g + '">Bestellen</button></div>';
      if (have >= 1) {
        h += field('qty', 'Menge zum Abgeben', number('qty', n, Math.floor(have))) + '<div class="wrap" style="margin:0"><button type="button" data-do="dump" data-g="' + g + '">An Großhandel verkaufen</button></div>' +
          '<div class="line">' + field('oPrice', 'Preis pro ' + G.unit + ' in €', number('oPrice', (G.price * 0.62).toFixed(2), 0, 0.01)) + '<button type="button" data-do="sell" data-g="' + g + '">Am Markt anbieten</button></div>' +
          (g !== 'strom' && targets.length ? '<div class="line">' + field('sendTo', 'An eigene Firma schicken', sel('sendTo', targets.map((o) => [o.id, o.name]))) + '<button type="button" data-do="send" data-g="' + g + '">Schicken</button></div>' : '');
      }
      h += '</div>';
    }
    return h + '</div>';
  }

  /** Zeile unter „Mehr“: wie flüssig es läuft und auf welcher Grafikkarte. */
  let card3d = '';
  function speed() {
    if (!card3d) try { const g = GameMap.map.painter.context.gl, x = g.getExtension('WEBGL_debug_renderer_info'); card3d = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unbekannt').replace(/^ANGLE \([^,]*, /, '').replace(/ (Direct3D|\(0x).*$/, '').slice(0, 60); } catch (e) { card3d = 'unbekannt'; }
    return '<h3>Leistung</h3><p>' + (Life.zoom < 15 || !Life.on ? 'Zoome in eine Stadt, dann siehst du hier die Bilder pro Sekunde.' : '<b>' + Life.fps + ' Bilder pro Sekunde</b>, Detailstufe ' + (Life.level + 1) + ' von 5.') + '</p><p class="sub">Grafikkarte: ' + esc(card3d) + '. Die Detailstufe passt sich von allein an.</p>';
  }

  // ---------- Platzieren ----------
  const needsHouse = E.needsHouse;
  /** Steht in dem Haus schon eine Firma, geht gleich ihr Fenster auf. */
  function openHouse(house, want) { const k = houseState(house); if (k.used && byId.has(k.used)) return open('firm', { id: k.used }); open('house', { house, want, id: house.pos.join() }); }
  const clearPlan = () => { unaim(); $('tip').hidden = true; mouse = null; if (booted) { GameMap.ghost(null); GameMap.range(null); Plan.show(null); } };
  function startPlacing(type, mode, id, more) { unaim(); clearPlan(); ui = { view: null }; placing = Object.assign({ type, mode, id }, more); document.body.classList.add('pick'); render(); }
  function stopPlacing() { placing = null; document.body.classList.remove('pick'); $('placer').hidden = true; clearPlan(); }
  function placeUnits(b, k) { startPlacing('stromspeicher', 'unit', b.id, { k, row: 1 }); GameMap.reach(b); GameMap.fly(b.pos, E.UNITS[k].gap < 20 ? 16.6 : 15.2, 45); }
  /** Etwas aus „Gestalten“ aufstellen, passend zur Hauswand gedreht. */
  function placeDeko(b, k) {
    const o = Life.out(b.id), yaw = o ? Math.atan2(-o[0], o[1]) : 0, near = GameMap.map.getZoom() > 18 && E.distKm(GameMap.map.getCenter().toArray(), b.pos) < 0.1; startPlacing('stromspeicher', 'deko', b.id, { k, yaw: +yaw.toFixed(3) }); GameMap.range(b.pos, E.decor.reach(full(b)) / 1000); if (!near) GameMap.fly(b.pos, 19, 50, b.house && Life.facing({ pos: b.pos, ring: b.house.ring }) || undefined);
  }
  async function putDeko(pos) { const r = await act('decorate', { id: placing.id, k: placing.k, pos, yaw: placing.yaw }); if (r.ok) { Sound.play('bau', 0.6); render(); follow(); } }
  function placeMasts(b) { startPlacing('stromspeicher', 'mast', b.id); GameMap.reach(b); GameMap.fly(b.pos, 15, 40); }
  // Vorschau: folgt der Maus, bis man einen freien Platz antippt
  let mouse = null, hovered = 0;
  const HOVER = matchMedia('(hover:hover)').matches, solid = () => placing.mode !== 'build' || !needsHouse(TYPES[placing.type]);
  /** Prüft den Ort für alles, was gerade platziert wird, und zeigt Felder und Modell. */
  function preview(pos) {
    const p = placing; Plan.frame(world, pos, p.mode === 'move' ? p.id : null);
    if (p.mode === 'unit') {
      const b = byId.get(p.id), list = Array.from({ length: p.row }, (_, i) => Plan.shift(pos, (i - (p.row - 1) / 2) * E.UNITS[p.k].step, 0));
      const r = Plan.check(world, p.k, list, { rule: (q, before) => E.unitWhy(world, b, p.k, q, before.map((x) => [p.k, x.pos[0], x.pos[1]])) }); Plan.show(r); return r;
    }
    if (p.mode === 'deko') { const r = Plan.deco(world, byId.get(p.id), p.k, pos, p.yaw); Plan.show(r); return r; }
    if (p.mode === 'halt') { const b = byId.get(p.id), at = Rides.kerb(pos) || pos, r = Plan.check(world, 'mast', [at], { rule: (q) => (at === pos && Cargo.roads(pos, 60) ? 'Hier ist keine Straße in der Nähe.' : SVC.why(b, q)) }), l = SVC.stops(b).concat([at]); r.cost = SVC.LINE.cost; Plan.show(r, l.slice(1).flatMap((q, i) => Plan.dots(l[i], q))); return r; }
    if (p.mode === 'mast') {
      const b = byId.get(p.id), line = E.mastLine(full(b), pos), r = Plan.check(world, 'mast', line.list); if (line.km > E.MAST.far) { r.ok = false; r.why = 'Das ist zu weit auf einmal, höchstens 1,5 km.'; } else if (line.km < 0.015) { r.ok = false; r.why = 'Zu nah am letzten Mast.'; }
      r.cost = line.cost; Plan.show(r, Plan.dots(line.from, pos)); return r;
    }
    const b = p.mode === 'move' && byId.get(p.id), rule = (q) => { try { E.checkSite(p.type, q); return ''; } catch (e) { return e.message; } }, r = Plan.check(world, p.type, [pos], b ? { skip: p.id, level: b.level, rule } : { rule }); Plan.show(r); return r;
  }
  function tip(point, text, kind) { const t = $('tip'); t.hidden = !text; if (!text) return; t.textContent = text; t.className = kind; t.style.transform = 'translate(' + Math.min(point.x + 18, innerWidth - t.offsetWidth - 10) + 'px,' + Math.max(8, point.y - 40) + 'px)'; }
  /** Was man mit diesem echten Haus tun kann: [Farbe, Text, Art]. */
  function houseHint(h) {
    const k = houseState(h); if (k.used) return ['#e2362b', 'Hier ist schon eine Firma', 'bad']; if (k.kind === 'gesperrt') return ['#e2362b', 'Unverkäuflich', 'bad']; if (k.buyer && k.buyer !== S.me.id) return ['#e2362b', 'Wird gerade verkauft', 'bad'];
    if (placing.type === 'mietshaus') return k.kind === 'gewerbe' ? ['#e2362b', 'Das ist kein Wohnhaus', 'bad'] : ['#2fbf62', 'Passt', 'ok'];
    const n = k.kind === 'gewerbe' ? 0 : E.residents(k, E.siteInfo(h.pos)).length; return n ? ['#ffc93c', n === 1 ? 'Hier wohnt noch eine Familie' : 'Hier wohnen noch ' + n + ' Familien', 'warn'] : ['#2fbf62', 'Passt', 'ok'];
  }
  function follow() {
    hovered = 0; if (!placing || !mouse || !S || GameMap.map.isMoving()) return; const { point, pos } = mouse, near = GameMap.map.getZoom() >= Plan.NEAR;
    if (!near) { Plan.show(null); GameMap.ghost(null); return tip(point, 'Klicke, um näher ranzugehen', ''); }
    if (!solid()) { const h = GameMap.under(point, pos), k = h && houseHint(h); GameMap.ghost(h ? { house: { ring: h.ring, height: h.height }, color: k[0] } : null); return tip(point, h ? k[1] : 'Zeig auf ein Haus', h ? k[2] : ''); }
    if (placing.pos) return; const r = preview(pos); tip(point, r.ok ? 'Passt' + (r.cost ? ', ' + eur(r.cost) : '') : r.why, r.ok ? 'ok' : 'bad');
  }
  // Zeigen ohne Bauen: das Gebäude unter der Maus bekommt eine Linie und ein Schild
  let aim = null, asked = 0;
  const unaim = () => { clearTimeout(asked); asked = 0; if (!aim) return; aim = null; Life.mark('hover', null); $('tip').hidden = true; GameMap.map.getCanvas().style.cursor = ''; };
  const keyOf = (t) => (t.firm ? 'f' + t.firm : t.depot ? 'd' + t.depot : t.house ? 'h' + t.house.pos.join() : '');
  /** Name und kurzer Hinweis für das Schild an der Maus. */
  function about(t) {
    if (t.firm) { const b = byId.get(t.firm); if (!b) return null; if (b.my && b.owner === S.me.id) return [b.name, b.my.why || signed(b.my.rev - b.my.exp) + ' pro Minute']; return [b.name, b.sale ? 'Zu kaufen für ' + eur(b.sale) : b.owner === NPC ? 'Steht leer' : 'Gehört ' + player(b.owner).name]; }
    if (t.depot) { if (t.depot.startsWith('kunde:')) return ['Großkunde', 'Verträge ansehen']; const d = (world.depots || []).find((x) => x.id === t.depot); return d ? [E.DEPOTS[d.n].name, 'Hier kaufen deine Läden ein'] : null; }
    const h = t.house, k = houseState(h); if (k.used) return byId.has(k.used) ? about({ firm: k.used }) : null; if (k.kind === 'gesperrt') return [k.label || (k.art === 'gewerbe' ? 'Geschäftsgebäude' : 'Öffentliches Gebäude'), 'Gerade nicht zu kaufen', true]; if (k.buyer && k.buyer !== S.me.id) return ['Haus', 'Wird gerade verkauft', true];
    if (k.kind === 'gewerbe') return [k.label || 'Geschäftsgebäude', 'Frei, sofort zu kaufen']; const n = E.residents(k, E.siteInfo(h.pos)).length; return n ? ['Bewohntes Haus', n === 1 ? 'Eine Familie wohnt hier' : n + ' Familien wohnen hier'] : ['Leeres Haus', 'Frei, sofort zu kaufen'];
  }
  function look() {
    asked = 0; if (!mouse || !S || placing || !booted || GameMap.map.isMoving()) return; const t = GameMap.seek(mouse.point, mouse.pos), a = keyOf(t) && about(t); if (!a) return unaim(); const u = t.house && !t.firm && !t.depot && houseState(t.house).used, key = u ? 'f' + u : keyOf(t);
    if (!aim || aim.key !== key) { const s = t.shape || (t.firm ? Life.shape(t.firm) : null); Life.mark('hover', s && Object.assign({}, s, { key }), a[2] ? '#cfd8de' : '#ffffff'); GameMap.map.getCanvas().style.cursor = 'pointer'; }
    aim = { key }; const box = $('tip'); box.hidden = false; box.className = 'name'; box.innerHTML = '<b>' + esc(a[0]) + '</b><small>' + esc(a[1]) + '</small>'; box.style.transform = 'translate(' + Math.min(mouse.point.x + 18, innerWidth - box.offsetWidth - 10) + 'px,' + Math.max(8, mouse.point.y - 58) + 'px)';
  }
  /** Goldene Linie um das Gebäude, dessen Fenster gerade offen ist. */
  function markOpen() {
    if (!booted || !Life.ready) return; const v = placing ? null : ui.view, key = v === 'firm' ? 'f' + ui.id : v === 'house' ? 'h' + ui.id : '', now = key && key + Life.anchorKey + (byId.get(ui.id) || {}).level; if (now === markOpen.now) return;
    const s = v === 'firm' ? Life.shape(ui.id) : v === 'house' ? Life.outline(ui.house) : null; markOpen.now = key && !s ? '' : now; Life.mark('pick', s && Object.assign({}, s, { key }), '#ffc93c');
  }
  function onHover(point, l, moving) { if (!HOVER) return; if (!placing) { if (!point) { if (!moving) mouse = null; return unaim(); } mouse = { point, pos: [l.lng, l.lat] }; if (!asked) asked = setTimeout(() => requestAnimationFrame(look), 30); return; } if (moving) return; if (!point) { mouse = null; $('tip').hidden = true; if (!placing.pos) Plan.show(null); return; } mouse = { point, pos: [l.lng, l.lat] }; if (!hovered) hovered = setTimeout(() => requestAnimationFrame(follow), 24); }
  async function putMast(pos) { const r = await act('mast', { id: placing.id, pos }); if (r.ok) { toast(r.n + (r.n === 1 ? ' Mast' : ' Masten') + ' gebaut, ' + eur(r.cost), 'geld'); if (placing) GameMap.reach(byId.get(placing.id)); render(); follow(); } }
  async function putUnits(list) { const r = await act('unit', { id: placing.id, k: placing.k, list }); if (r.ok) { render(); follow(); } }
  function setSpot(pos, house) {
    if (GameMap.map.getZoom() < Plan.NEAR) { if (!E.siteInfo(pos).land) return toast('Hier ist Wasser. Such dir einen Platz an Land.', 'fehler'); return GameMap.fly(pos, placing.type === 'flughafen' ? 15.8 : placing.type === 'hafen' ? 16.4 : 17, 45); }
    if (!solid()) { if (!house) return toast('Dafür brauchst du ein echtes Haus. Tippe eins an.', 'fehler'); return openHouse(house, placing.type); }
    const r = preview(pos); if (!r.ok && (HOVER || placing.mode === 'deko' || placing.mode === 'unit' || placing.mode === 'mast' || placing.mode === 'halt')) { placing.pos = placing.site = null; render(); return toast(r.why, 'fehler'); }
    if (placing.mode === 'deko') return putDeko(pos); if (placing.mode === 'unit') return putUnits(r.items.map((x) => x.pos)); if (placing.mode === 'mast') return putMast(pos); if (placing.mode === 'halt') return putHalt(r.items[0].pos);
    placing.pos = pos; placing.blocked = r.why; placing.site = E.siteInfo(pos); $('tip').hidden = true; render();
  }
  function renderPlacer() {
    $('placer').hidden = !placing; if (!placing) return;
    const p = placing, t = TYPES[p.type], s = p.site;
    if (p.mode === 'mast') {
      const b = byId.get(p.id), n = (b.poles || []).length;
      return paint($('placer'), '<div class="row"><img src="' + Models.picture('mast', S.me.color) + '" alt="" width="64" height="64"><div><b>Leitung ziehen</b><br><span class="sub">Tippe dorthin, wo du Strom brauchst. Die Masten dazwischen kommen von selbst, alle 90 m einer für ' + eur(E.mastCost(full(b))) + '. Rund um jeden Mast ist auf 300 m Platz für Anlagen.' + (n ? ' ' + n + (n === 1 ? ' steht' : ' stehen') + ' schon.' : '') + '</span></div></div><div class="wrap"><button type="button" data-do="undoMast"' + (n ? '' : ' disabled') + '>Letzten abbauen</button><button type="button" class="go" data-do="unitsDone">Fertig</button></div>', 'pm');
    }
    if (p.mode === 'halt') {
      const b = byId.get(p.id), n = SVC.stops(b).length;
      return paint($('placer'), '<div class="row"><img src="' + Models.picture('haltepunkt', S.me.color) + '" alt="" width="64" height="64"><div><b>Haltestelle ' + (n + 1) + ' von ' + SVC.room(b) + '</b><br><span class="sub">Tippe neben eine Straße. Der Bus fährt die Haltestellen der Reihe nach ab. Die nächste darf 120 m bis 1,2 km entfernt sein und kostet ' + eur(SVC.LINE.cost) + '.</span></div></div><div class="wrap"><button type="button" data-do="dropStop"' + (n ? '' : ' disabled') + '>Letzte entfernen</button><button type="button" class="go" data-do="openOwn" data-id="' + b.id + '">Fertig</button></div>');
    }
    if (p.mode === 'deko') {
      const b = byId.get(p.id), D = E.decor, t = D.ITEMS[p.k], n = (b.deko || []).filter((x) => x[0] === p.k).length, now = D.charm(b, S.now);
      return paint($('placer'), '<div class="row"><img src="' + Models.picture('deko:' + p.k, S.me.color) + '" alt="" width="64" height="64"><div><b>' + t.name + '</b><br><span class="sub">Tippe in der roten Linie um ' + esc(b.name) + ' auf einen freien Platz. ' + (n ? n + (n === 1 ? ' steht' : ' stehen') + ' schon. ' : '') + 'Das nächste kostet ' + eur(D.cost(full(b), p.k)) + ' und bringt ' + nf((D.charm(b, S.now, p.k) - now) * 100, 1) + ' % mehr Kunden.</span></div></div><div class="wrap"><button type="button" data-do="spin" data-n="1" title="Auch mit der Taste R">' + icon('undo-2') + ' Drehen</button><button type="button" data-do="undoDeko"' + ((b.deko || []).length ? '' : ' disabled') + '>Rückgängig</button><button type="button" class="go" data-do="dekoDone">Fertig</button></div>', 'pd' + p.k);
    }
    if (p.mode === 'unit') {
      const b = byId.get(p.id), u = E.UNITS[p.k], n = (b.units || []).filter((x) => x[0] === p.k).length;
      return paint($('placer'), '<div class="row"><img src="' + Models.picture(p.k, S.me.color) + '" alt="" width="64" height="64"><div><b>' + u.name + ' aufstellen</b><br><span class="sub">Tippe auf freie Felder in der roten Linie um ' + esc(b.name) + '. ' + n + (n === 1 ? ' steht' : ' stehen') + ' schon, eins kostet ' + eur(E.unitCost(full(b), p.k)) + '.</span></div></div><div class="wrap">' + [1, 5].slice(0, u.gap < 20 ? 2 : 1).map((r) => '<button type="button" data-do="unitRow" data-r="' + r + '" aria-pressed="' + (p.row === r) + '">' + (r === 1 ? 'Einzeln' : 'Reihe mit 5') + '</button>').join('') + '<button type="button" data-do="undoUnit"' + ((b.units || []).length ? '' : ' disabled') + '>Rückgängig</button><button type="button" class="go" data-do="unitsDone">Fertig</button></div>', 'pu');
    }
    let h = '<div class="row">' + badge(t.icon, S.me.color) + '<div><b>' + (p.mode === 'move' ? t.name + ' umstellen' : t.name) + '</b><br><span class="sub">' + (!s ? p.then ? 'Zuerst brauchst du einen Speicher. Such dir ein freies Feld, danach stellst du ringsum ' + E.UNITS[p.then].many + ' auf.' : needsHouse(t) ? 'Tippe auf ein echtes Haus. Zoome dafür nah ran.' : 'Such dir einen freien Platz. Grüne Felder passen, auf roten steht schon etwas.' : esc(s.land ? (s.city ? s.city + ', ' : '') + s.countryName : 'Hier ist Wasser. Such dir einen Platz an Land.')) + '</span></div><button type="button" class="x" data-do="stop" aria-label="Abbrechen">' + icon('x') + '</button></div>';
    if (s && s.land) {
      const cost = p.mode === 'build' ? E.buildCost(p.type, s) : p.mode === 'move' ? 20 + E.distKm(byId.get(p.id).pos, p.pos) * 0.3 : 0, f = [];
      if (t.sell || t.guests || p.type === 'stromspeicher' || p.type === 'brunnen' || p.type === 'wasserwerk') f.push(['Kundschaft', '×' + nf(s.demand, 2), s.demand > 1 ? 'ok' : s.demand < 0.5 ? 'bad' : '']);
      f.push(['Boden', '×' + nf(s.ground, 2), '']);
      if (t.power === 'hub') f.push(['Wind', nf(s.wind * 100) + ' %', s.wind > 0.8 ? 'ok' : '']);
      if (t.power === 'hub') { const a = Array.from({ length: 24 }, (_, i) => E.sunAt(p.pos, S.now + i * E.DAY_MS / 24)).reduce((x, y) => x + y) / 24; f.push(['Sonne im Tagesschnitt', nf(a * 100) + ' %', a > 0.22 ? 'ok' : a < 0.1 ? 'bad' : '']); }
      if (t.climate) { const good = E.climateFit(p.type, p.pos) === 1; f.push(['Klima', good ? 'passt' : 'schlecht, nur 30 % Ertrag', good ? 'ok' : 'bad']); }
      f.push(p.blocked ? ['Platz', p.blocked, 'bad'] : ['Platz', 'frei', 'ok']);
      const crowd = FOLK.wares(t).length && !t.once && FOLK.mix(world.buildings, p.pos); if (crowd) { const [x, c] = fitWord(FOLK.fit(crowd, p.type)); f.push(['Leute hier', x, c]); }
      h += (crowd ? folkBar(crowd) : '') + '<div class="facts">' + f.map(([a, b, c]) => '<span>' + a + ' <b class="' + c + '">' + b + '</b></span>').join('') + '</div><button type="button" class="go" data-do="confirm"' + (cost > S.me.cash || p.blocked ? ' disabled' : '') + '>' + (p.mode === 'start' ? 'Hier starten, kostenlos' : (p.mode === 'move' ? 'Hierhin umstellen, ' : 'Hier bauen, ') + eur(Math.ceil(cost))) + '</button>' + (cost > S.me.cash ? ' <span class="bad">Dir fehlen ' + eur(Math.ceil(cost - S.me.cash)) + '.</span>' : '');
    } else if (!s && p.mode === 'start') h += '<div class="wrap">' + ['eiswagen', 'materialstand'].map((k) => '<button type="button" class="' + (p.type === k ? 'go' : '') + '" data-do="starter" data-t="' + k + '">' + icon(TYPES[k].icon) + ' ' + TYPES[k].name + '</button>').join('') + '</div>';
    paint($('placer'), h, 'p' + p.mode);
  }

  let lensOpen = false;
  /** Knopf und Auswahl für die Karten-Ansichten. */
  function lensMenu() {
    const cur = Lens.VIEWS[Lens.on], el = $('lens'); el.hidden = !S; el.className = lensOpen ? 'open' : '';
    paint(el, (lensOpen ? '<div role="group" aria-label="Karten-Ansicht">' + [['', { name: 'Normal', icon: 'map', text: 'Ohne Farben' }], ...Object.entries(Lens.VIEWS)].map(([k, v]) => '<button type="button" data-do="lens" data-v="' + k + '" aria-pressed="' + (k === Lens.on) + '">' + icon(v.icon) + '<span><b>' + v.name + '</b><small>' + v.text + '</small></span></button>').join('') + '</div>' : '') + '<button type="button" class="eye' + (cur ? ' on' : '') + '" data-do="lensMenu" aria-expanded="' + lensOpen + '" title="Karten-Ansicht" aria-label="Karten-Ansicht wählen">' + icon(cur ? cur.icon : 'layers') + '</button>');
  }

  /** Erklärt die Hausfarben, sobald man nah genug für einzelne Häuser ist. */
  function legend() {
    const K = GameMap.KIND; $('legend').hidden = !S || !GameMap.kindsOn || GameMap.map.getZoom() < 14.3;
    const L = Lens.key(); if (L && S) { $('legend').hidden = false; $('legend').innerHTML = '<b>' + L.name + '</b>' + (L.far ? '<span>Zoom näher ran, dann siehst du die Farben.</span>' : L.keys.map(([c, t]) => '<span><i style="background:' + esc(c) + '"></i>' + esc(t) + '</span>').join('') + (L.scale ? '<span class="scale">' + L.scale.from + '<u style="background:' + L.scale.css + '"></u>' + L.scale.to + '</span>' : '')); return; }
    if (S) $('legend').innerHTML = [[K.bewohnt, 'Bewohnt'], [K.leer, 'Leer, zu kaufen'], [K.gewerbe, 'Firma, zu kaufen'], [K.gesperrt, 'Nicht zu kaufen'], [S.me.color, 'Deins']].map(([c, t]) => '<span><i style="background:' + esc(c) + '"></i>' + t + '</span>').join('');
  }

  // ---------- Konzern: Karriere, Marke, Rivalen ----------
  const Konzern = (() => {
    const PARTS = [['rang', 'Karriere', 'award'], ['zahlen', 'Statistik', 'chart-line'], ['zentrale', 'Zentrale', 'building-2'], ['marke', 'Marke', 'palette'], ['rivalen', 'Rivalen', 'swords'], ['bank', 'Bank', 'landmark'], ['umwelt', 'Umwelt', 'leaf'], ['erfolge', 'Album', 'trophy']], C = () => S.concern;
    const meter = (a, b) => '<div class="meter"><i style="width:' + Math.min(100, Math.max(0, a / b * 100)).toFixed(1) + '%"></i></div>';
    const things = (r) => r.open.map((k) => '<span class="thing"><img src="' + Models.picture(k, S.me.color) + '" alt="" width="56" height="56">' + (TYPES[k] || E.UNITS[k]).name + '</span>').join('');
    function career() {
      const n = S.me.rank, next = E.RANKS[n + 1];
      return '<div class="rankbox">' + badge('award', S.me.color) + '<span><small>Rang ' + (n + 1) + ' von ' + E.RANKS.length + '</small><b>' + E.RANKS[n].name + '</b></span></div>' +
        (next ? '<h3>Bis zum Rang ' + next.name + '</h3>' + C().steps.map(([t, a, b, money]) => '<div class="need' + (a >= b ? ' done' : '') + '"><span>' + (a >= b ? icon('check') : '') + t + '</span><b class="num">' + (money ? eur(Math.min(a, b)) + ' von ' + eur(b) : nf(Math.min(a, b)) + ' von ' + nf(b)) + '</b>' + meter(a, b) + '</div>').join('') +
          '<p class="sub">Belohnung: ' + eur(next.reward) + (next.text ? '. ' + next.text : '') + '</p>' + (next.open.length ? '<h3>Das schaltest du frei</h3><div class="things">' + things(next) + '</div>' : '') : '<p>Du hast den höchsten Rang erreicht.</p>') +
        '<h3>Alle Ränge</h3><ol class="ladder">' + E.RANKS.map((r, i) => '<li class="' + (i < n ? 'past' : i === n ? 'now' : '') + '"><i>' + (i < n ? icon('check') : i + 1) + '</i><b>' + r.name + '</b><span class="num">' + (i ? eur(r.worth) : '') + '</span></li>').join('') + '</ol>';
    }
    function brand() {
      const d = ui.draft || S.me, fame = S.me.fame || 0, shop = mine().filter((b) => TYPES[b.type].sell), at = (ui.adAt && byId.get(ui.adAt)) || shop[0], run = (S.me.ads || []).filter((a) => a.until > S.now), dirty = ui.draft && (d.logo !== S.me.logo || d.color !== S.me.color);
      return '<div class="brand"><span class="plate" style="background:' + esc(d.color) + '">' + icon(d.logo) + '</span><span><b>' + esc(S.me.name) + '</b><small>So sehen deine Schilder an Läden, Firmen und LKW aus.</small></span></div>' +
        '<div class="line">' + field('brandName', 'Name', '<input id="brandName" maxlength="20" value="' + esc(S.me.name) + '">') + '<button type="button" data-do="brandName">Ändern</button></div>' +
        '<h3>Farbe</h3><div class="swatches">' + COLORS.concat('#1d1f26', '#a8821a').map((c) => '<button type="button" data-do="draft" data-k="color" data-v="' + c + '" style="background:' + c + '" aria-label="Farbe ' + c + '" aria-pressed="' + (c === d.color) + '"></button>').join('') + '</div>' +
        '<h3>Logo</h3><div class="logos">' + E.LOGOS.map((l) => '<button type="button" data-do="draft" data-k="logo" data-v="' + l + '" aria-label="Logo ' + l + '" aria-pressed="' + (l === d.logo) + '">' + icon(l) + '</button>').join('') + '</div>' + (dirty ? '<button type="button" class="go wide" data-do="brandSave">Übernehmen</button>' : '') +
        '<h3>Bekanntheit<span class="num">' + nf(fame) + ' %</span></h3>' + meter(fame, 100) + '<p class="sub">Bringt dir ' + nf(fame * 0.4) + ' % mehr Kunden in allen Läden. Ohne Werbung sinkt sie langsam wieder.</p>' +
        '<h3>Werbung</h3>' + (shop.length ? (shop.length > 1 ? field('adAt', 'Rund um welchen Laden?', sel('adAt', shop.map((b) => [b.id, b.name]), at.id)) : '') + Object.entries(E.ADS).map(([k, a]) => {
          const on = run.find((x) => x.k === k && (!x.km || E.distKm(x.pos, at.pos) < x.km)), low = S.me.rank < a.rank, cost = C().adCost[k];
          return '<div class="ad">' + badge(low ? 'lock' : a.icon, low ? '#9aa9b3' : S.me.color) + '<span><b>' + a.name + '</b><small>' + (low ? 'Ab Rang ' + E.RANKS[a.rank].name : a.text + ' ' + nf(a.pull * 100) + ' % mehr Kunden für ' + a.min + ' Minuten.') + '</small></span>' + (low ? '' : on ? '<em>läuft noch ' + time(on.until - S.now) + '</em>' : '<button type="button" data-do="advert" data-k="' + k + '" data-id="' + at.id + '"' + (S.me.cash < cost ? ' disabled' : '') + '>' + eur(cost) + '</button>') + '</div>';
        }).join('') : '<p class="sub">Werbung lohnt sich, sobald du einen Laden hast.</p>') +
        '<h3>Treuekarte<span class="num">' + nf(mine().reduce((s, b) => s + (b.my.fans || 0), 0)) + ' Stammkunden</span></h3>' + (S.me.card ? '<p class="sub">Deine Kunden haben: ' + DEAL.CARDS[S.me.card].name + '. Dafür gibst du ihnen bis zu ' + nf(DEAL.CARDS[S.me.card].back * 100, 1) + ' % Nachlass.</p>' : '') + (DEAL.CARDS[(S.me.card || 0) + 1] ? cardRow(DEAL.CARDS[(S.me.card || 0) + 1]) : '');
    }
    function bank() {
      const A = S.affairs, debt = S.me.debt || 0, free = Math.max(0, Math.floor((A.limit - debt) / 100) * 100), day = debt * A.rate, steps = (max) => [...new Set([0.25, 0.5, 1].map((k) => (k === 1 ? max : Math.round(max * k / 100) * 100)))].filter((n) => n >= 100);
      return '<p class="sub">Mit einem Kredit wächst du schneller. Dafür zahlst du laufend Zinsen, bis alles zurückgezahlt ist.</p><div class="kpis"><div><b>' + eur(Math.ceil(debt)) + '</b><span>Schulden</span></div><div><b>' + eur(+(day / 10).toFixed(2)) + '</b><span>Zinsen/min</span></div><div><b>' + nf(A.rate * 100, 1) + ' %</b><span>Zins pro Spieltag</span></div></div>' + meter(debt, A.limit) + '<p class="sub">Dein Rahmen: ' + eur(A.limit) + '. Er wächst mit Vermögen und Rang.</p>' +
        '<h3>Geld leihen</h3>' + (free >= 100 ? '<div class="wrap">' + steps(free).map((n) => '<button type="button" data-do="loan" data-n="' + n + '">' + eur(n) + '</button>').join('') + '</div>' : '<p class="sub">Dein Rahmen ist ausgeschöpft.</p>') +
        (debt > 0 ? '<h3>Zurückzahlen</h3><div class="wrap">' + (debt > 400 ? [0.25, 0.5].map((k) => Math.round(debt * k / 100) * 100).filter((n) => n >= 100).map((n) => '<button type="button" data-do="repay" data-n="' + n + '"' + (S.me.cash < n ? ' disabled' : '') + '>' + eur(n) + '</button>').join('') : '') + '<button type="button" class="go" data-do="repay" data-n="alles"' + (S.me.cash < debt ? ' disabled' : '') + '>Alles, ' + eur(Math.ceil(debt)) + '</button></div>' : '') + (S.me.interest ? '<p class="sub" style="margin-top:12px">Bisher bezahlte Zinsen: ' + eur(Math.round(S.me.interest)) + '</p>' : '');
    }
    /** Statistik: wie das Vermögen wächst, was Gewinn macht und wohin das Geld geht. */
    function figures() {
      const o = S.me.book || { in: {}, out: {}, line: [], days: [] }, D = E.ledger, IN = '#257de0', OUT = '#f47230', long = ui.span === 'tage', sum = (x) => Object.values(x).reduce((a, v) => a + v, 0), today = E.DAY_MS && Math.floor(S.now / E.DAY_MS), name = (d) => (d === today ? 'Heute' : d === today - 1 ? 'Gestern' : 'Vor ' + (today - d) + ' Tagen');
      const short = (n, sign) => (sign && n > 0 ? '+' : '') + Charts.brief(n) + ' €', days = o.days.concat({ d: today, in: o.in, out: o.out, worth: S.me.worth }), last = o.days[o.days.length - 1], gain = sum(o.in) - sum(o.out), total = (k) => (long ? days : days.slice(-1)).reduce((a, x) => { for (const c in x[k]) a[c] = (a[c] || 0) + x[k][c]; return a; }, {});
      const split = (k, names, color) => { const t = total(k), l = Object.entries(t).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]); return l.length ? Charts.bars(l.map(([c, v]) => ({ name: names[c], v, text: eur(Math.round(v)), color }))) : '<p class="sub">Heute noch nichts.</p>'; };
      const shops = mine().filter((b) => b.my.book && (b.my.book.in || b.my.book.out || b.my.book.days.length)).map((b) => { const k = b.my.book, v = long ? D.profit(k) : k.in - k.out; return { name: b.name, icon: icon(TYPES[b.type].icon), v, text: signed(v), color: v < 0 ? '#b3261e' : '#17744d', attr: 'data-do="goto" data-id="' + b.id + '"' }; }).sort((a, b) => b.v - a.v), many = shops.length > 8 && !ui.all, some = many ? shops.slice(0, 5).concat(shops.slice(-3)) : shops;
      const L = o.line, ago = (t) => { const m = Math.round((S.now - t) / 60000); return m < 1 ? 'Jetzt' : 'Vor ' + m + ' min'; }, near = L.map((x) => ago(x[0])), ends = L.length ? [ago(L[0][0]), 'Jetzt'] : [], few = '<p class="sub">Hier siehst du gleich die ersten Zahlen.</p>';
      return '<div class="seg" role="group" aria-label="Zeitraum">' + [['', 'Heute'], ['tage', 'Letzte Spieltage']].map(([k, n]) => '<button type="button" data-do="span" data-v="' + k + '" aria-pressed="' + ((ui.span || '') === k) + '">' + n + '</button>').join('') + '</div>' +
        '<div class="kpis"><div><b>' + short(S.me.worth) + '</b><span>Vermögen</span></div><div><b>' + short(gain, 1) + '</b><span>Gewinn heute</span></div><div><b>' + (last ? short(sum(last.in) - sum(last.out), 1) : '–') + '</b><span>Gewinn gestern</span></div></div>' +
        '<h3>Vermögen</h3>' + (long ? (days.length > 1 ? Charts.line([{ name: 'Vermögen', color: '#6a4ce2', v: days.map((x) => x.worth) }], days.map((x) => name(x.d)), [name(days[0].d), 'Heute'], { unit: ' €', label: 'Vermögen der letzten Spieltage' }) : '<p class="sub">Ab morgen siehst du hier den Verlauf. Ein Spieltag dauert zehn Minuten.</p>') : L.length > 1 ? Charts.line([{ name: 'Vermögen', color: '#6a4ce2', v: L.map((x) => x[1]) }], near, ends, { unit: ' €', label: 'Vermögen der letzten halben Stunde' }) : few) +
        '<h3>Einnahmen und Ausgaben' + (long ? '' : '<small> pro Minute</small>') + '</h3>' + (long ? Charts.columns([{ name: 'Einnahmen', color: IN, v: days.map((x) => sum(x.in)) }, { name: 'Ausgaben', color: OUT, v: days.map((x) => sum(x.out)) }], days.map((x) => (x.d === today ? 'Heute' : '−' + (today - x.d))), { unit: ' €', label: 'Einnahmen und Ausgaben je Spieltag' }) : L.length > 1 ? Charts.line([{ name: 'Einnahmen', color: IN, v: L.map((x) => x[2]) }, { name: 'Ausgaben', color: OUT, v: L.map((x) => x[3]) }], near, ends, { zero: true, unit: ' €', label: 'Einnahmen und Ausgaben pro Minute' }) : few) +
        '<h3>Gewinn je Firma</h3>' + (some.length ? Charts.bars(some) + (many ? '<button type="button" class="quiet" data-do="allBars">Alle ' + shops.length + ' zeigen</button>' : '') : '<p class="sub">Noch keine Zahlen.</p>') +
        '<h3>Damit verdienst du</h3>' + split('in', D.INCOME, IN) + '<h3>Dafür gibst du Geld aus</h3>' + split('out', D.COSTS, OUT) + '<p class="sub" style="margin-top:12px">Bauen und Kaufen zählen hier nicht mit. Dieses Geld steckt weiter in deinem Vermögen.</p>';
    }
    /** Firmenzentrale und Labor. */
    function office() {
      const hq = mine().find((b) => b.type === 'zentrale'), T = CREW.TOPICS, know = S.me.know || {}, lab = S.me.lab;
      if (!hq) return '<div class="tower"><img src="' + Models.picture('zentrale8', S.me.color) + '" alt="" width="150" height="150"><p>Bau dein eigenes Hochhaus. Es wächst mit deinem Vermögen vom kleinen Büro bis zum Wolkenkratzer, bringt allen Läden mehr Kunden und hat ein Labor für neue Ideen.</p></div>' + card('zentrale', TYPES.zentrale, TYPES.zentrale.cost, 'pick');
      const n = hq.stage || 1, next = n < CREW.STAGES ? 15000 * 2 ** n : 0, topic = (k) => {
        const t = T[k], l = know[k] || 0, done = l >= t.max, cost = CREW.topicCost(k, l), on = lab && lab.k === k, name = t.good && S.me.products && S.me.products[t.good];
        return '<div class="topic' + (on ? ' on' : '') + '">' + badge(t.icon, done ? '#2f9e6b' : S.me.color) + '<span><b>' + (l && name ? esc(name) : t.name) + '</b><small>' + (t.good ? 'Nur du verkaufst das. Kunden zahlen ' + nf((l || 1) * 12) + ' % mehr und kaufen öfter.' : t.text + (l ? ' Bisher ' + nf(t.add * l * 100) + ' % ' + t.unit + '.' : '')) + '</small><span class="pips" role="img" aria-label="Stufe ' + l + ' von ' + t.max + '">' + Array.from({ length: t.max }, (_, i) => '<i class="' + (i < l ? 'full' : on && i === l ? 'work' : '') + '"></i>').join('') + '</span></span>' +
          (on ? '<div class="meter"><i style="width:' + ((S.now - lab.from) / (lab.until - lab.from) * 100).toFixed(1) + '%"></i></div><small class="left">Wird erforscht, noch ' + time(lab.until - S.now) + '</small>' : done ? '' : (t.good && !l ? '<input id="n_' + k + '" maxlength="20" placeholder="Name, zum Beispiel ' + t.hint + '" aria-label="Name für ' + t.name + '">' : '') + '<button type="button" data-do="research" data-k="' + k + '"' + (lab || S.me.cash < cost ? ' disabled' : '') + '>' + (l ? 'Verbessern, ' : 'Erforschen, ') + eur(cost) + ', ' + time(CREW.topicMs(k, l, n)) + '</button>') + '</div>'; };
      return '<div class="tower"><img src="' + Models.picture('zentrale' + n, S.me.color) + '" alt="" width="150" height="150"><p><b>Größe ' + n + ' von ' + CREW.STAGES + '</b><br>' + n + ' % mehr Verkäufe in allen Läden.<br>' + (next ? 'Wächst weiter ab ' + eur(next) + ' Vermögen.' : 'Höher geht es nicht.') + '<br><button type="button" data-do="goto" data-id="' + hq.id + '">Ansehen</button></p></div>' + (next ? meter(S.me.worth, next) : '') +
        '<h3>Labor</h3>' + Object.keys(T).filter((k) => !T[k].good).map(topic).join('') + '<h3>Eigene Produkte</h3>' + Object.keys(T).filter((k) => T[k].good).map(topic).join('');
    }
    /** Wie sauber der Konzern ist und wer den Dreck macht. */
    function air() {
      const N = S.nature, v = Math.round(S.me.air === undefined ? 70 : S.me.air), pull = (v - 50) / 5, word = v >= 85 ? 'Vorbildlich' : v >= 65 ? 'Gut' : v >= 45 ? 'Mittelmäßig' : v >= 25 ? 'Schmutzig' : 'Sehr schmutzig', color = v >= 65 ? '#2f9e6b' : v >= 45 ? '#d99a1c' : '#c8452f', go = N.goal > v + 2 ? 'Wird gerade besser.' : N.goal < v - 2 ? 'Wird gerade schlechter.' : 'Bleibt gerade gleich.';
      const rows = (l, c) => { const x = l.map(([id, n]) => ({ b: byId.get(id), n })).filter((y) => y.b).sort((p, q) => q.n - p.n), top = x.slice(0, 6); return Charts.bars(top.map(({ b, n }) => ({ name: b.name + (b.filter ? ', mit Filter' : ''), icon: icon(TYPES[b.type].icon), v: n, text: nf(n, 1), color: c, attr: 'data-do="goto" data-id="' + b.id + '"' }))) + (x.length > 6 ? '<p class="sub">Dazu ' + (x.length - 6) + ' weitere mit wenig Wirkung.</p>' : ''); };
      return '<div class="airbox" style="--c:' + color + ';--v:' + v + '"><span class="dial"><b>' + v + '</b><small>von 100</small></span><p><b>' + word + '</b><br>' + go + '<br>' + (pull >= 0 ? '+' : '−') + nf(Math.abs(pull), 1) + ' % Kunden in allen Läden' + (v > 80 ? '. Außerdem wächst deine Bekanntheit.' : '.') + '</p></div>' +
        '<h3>Sauberer Strom<span class="num">' + nf(N.clean * 100) + ' %</span></h3><div class="meter good"><i style="width:' + (N.clean * 100).toFixed(0) + '%"></i></div><p class="sub">So viel vom Strom deiner Firmen kommt aus Sonne, Wind, Wasser und Biogas. Strom aus dem Netz ist nur zu einem Drittel sauber.</p>' +
        (N.bad.length ? '<h3>Das macht Dreck</h3>' + rows(N.bad, '#a1674a') + '<p class="sub">Tippe eine Firma an, um einen Filter einzubauen.</p>' : '<h3>Das macht Dreck</h3><p class="sub">Nichts. Deine Firmen sind sauber.</p>') + '<h3>Das macht sauber</h3>' + (N.good.length ? rows(N.good, '#2f9e6b') : '<p class="sub">Noch nichts. Solarpanels, Windräder, Wasserkraft und Stadtparks helfen.</p>') + '<div class="wrap"><button type="button" data-do="tab" data-v="Strom">' + icon('zap') + ' Sauberer Strom</button><button type="button" data-do="tab" data-v="Stadt">' + icon('trees') + ' Stadtpark</button></div>';
    }
    /** Album mit allen Abzeichen. Was noch fehlt, zeigt den Fortschritt. */
    function album() {
      const B = E.badges, got = S.me.badges || {}, ids = Object.keys(B), n = ids.filter((k) => got[k]).length, far = (k) => (S.badges[k] || 0) / B[k][3], big = (v) => (v >= 10000 ? Charts.brief(v) : nf(v, 1));
      return '<h3>' + n + ' von ' + ids.length + ' Abzeichen</h3><div class="meter"><i style="width:' + (n / ids.length * 100).toFixed(0) + '%"></i></div><div class="album">' + ids.sort((a, b) => !!got[b] - !!got[a] || (got[a] ? got[b] - got[a] : far(b) - far(a))).map((k) => '<div class="' + (got[k] ? 'got m' + B[k][6] : '') + '">' + medal(k, got[k]) + '<b>' + B[k][1] + '</b><small>' + B[k][2] + '</small>' + (got[k] ? '' : '<div class="meter"><i style="width:' + (far(k) * 100).toFixed(0) + '%"></i></div><small class="num">' + big(S.badges[k]) + ' von ' + big(B[k][3]) + '</small>') + '</div>').join('') + '</div>';
    }
    function foes() {
      const l = C().rivals; if (!S.me.rank) return '<p>Noch nimmt dich niemand ernst. Ab dem Rang ' + E.RANKS[1].name + ' eröffnen andere Firmen in deiner Nähe und wollen deine Kunden.</p>';
      return '<p class="sub">Sie eröffnen in der Nähe deiner Läden und unterbieten deine Preise. Mit Werbung, Bekanntheit und guten Preisen drängst du sie raus, oder du kaufst sie einfach auf.</p>' + l.map((r) => {
        const here = r.list.map((x) => byId.get(x.id)).filter(Boolean), away = r.from > S.me.rank && !here.length;
        return '<div class="foe' + (away || r.by ? ' off' : '') + '"><span class="plate" style="background:' + r.color + '">' + icon(r.logo) + '</span><span><b>' + r.name + '</b><small>' + (r.by ? 'Übernommen von ' + esc(r.by === S.me.id ? 'dir' : player(r.by).name) + '.' : away ? 'Wird ab dem Rang ' + E.RANKS[r.from].name + ' auf dich aufmerksam.' : r.text) + '</small></span></div>' +
          here.map((b) => { const x = r.list.find((y) => y.id === b.id); return firmCard(b, nf(x.price * 100) + ' %', (x.weak > 5 ? 'Steht kurz vor dem Aus' : 'Preis im Vergleich zum Ortspreis')); }).join('') +
          (r.cost && !r.by ? '<button type="button" class="wide" data-do="takeOver" data-id="' + r.id + '"' + (S.me.rank < 5 || S.me.cash < r.cost ? ' disabled' : '') + '>' + (S.me.rank < 5 ? 'Übernahme ab Rang ' + E.RANKS[5].name : 'Ganze Firma übernehmen, ' + eur(r.cost)) + '</button>' : '');
      }).join('');
    }
    return {
      view() { const p = ui.part || 'rang'; return head('Konzern') + '<div class="seg parts six four iconed" role="tablist">' + PARTS.map(([k, n, i]) => '<button type="button" role="tab" data-do="part" data-v="' + k + '" aria-pressed="' + (k === p) + '" aria-selected="' + (k === p) + '">' + icon(i) + n + '</button>').join('') + '</div>' + (p === 'rang' ? career() : p === 'zahlen' ? figures() : p === 'marke' ? brand() : p === 'zentrale' ? office() : p === 'bank' ? bank() : p === 'umwelt' ? air() : p === 'erfolge' ? album() : foes()); },
      things,
      DO: {
        toLab: () => open('concern', { part: 'zentrale' }), async research(d) { const r = await act('research', { k: d.k, name: val('n_' + d.k) }); if (r.ok) toast('Dein Labor legt los. Fertig in ' + time(r.ms) + '.', 'ziel'); },
        draft: (d) => { ui.draft = Object.assign({ logo: S.me.logo, color: S.me.color }, ui.draft, { [d.k]: d.v }); render(); },
        async brandSave() { const r = await act('brand', ui.draft, 'Deine neue Marke ist überall zu sehen.'); if (r.ok) { ui.draft = null; render(); } }, brandName: () => act('brand', { name: val('brandName') }, 'Name geändert.'),
        advert: (d) => act('advert', { k: d.k, id: d.id }, 'Die Werbung läuft.'), buyBranch: (d) => act('buyBranch', { id: d.id }, 'Die Filiale gehört jetzt dir.'),
        async takeOver(d) { const r = await act('takeOver', { id: d.id }); if (r.ok) toast('Übernahme geschafft! ' + r.n + ' Filialen gehören jetzt dir.', 'ziel'); }, partyOff: () => { $('party').hidden = true; },
      },
    };
  })();
  /** Aufträge und was gerade in der Welt los ist. */
  function jobsView() {
    const on = S.me.jobs.filter((j) => j.end), free = S.me.jobs.filter((j) => !j.end), A = S.affairs, what = (j) => nf(j.qty) + ' ' + GOODS[j.good].name + (j.kind === 'verkauf' ? ' verkaufen' : ' liefern');
    const top = (j) => badge(GOODS[j.good].icon, S.me.color) + '<span><b>' + what(j) + '</b><small>für ' + esc(j.giver) + '</small></span><span class="pay"><b>' + eur(j.reward) + '</b><small>+' + nf(j.fame, 1) + ' Bekanntheit</small></span>';
    const G = E.clients, all = S.me.clients || [], tabs = '<div class="seg parts two" role="tablist">' + [['kurz', 'Kurzfristig'], ['gross', 'Großkunden' + (all.some((c) => c.on) ? ' ' + all.filter((c) => c.on).length : '')]].map(([k, n]) => '<button type="button" role="tab" data-do="part" data-v="' + k + '" aria-pressed="' + (k === (ui.part === 'gross' ? 'gross' : 'kurz')) + '" aria-selected="' + (k === (ui.part === 'gross' ? 'gross' : 'kurz')) + '">' + n + '</button>').join('') + '</div>';
    if (ui.part === 'gross') return head('Aufträge') + tabs + clientsView(G, all);
    return head('Aufträge') + tabs + yearCard() + (A.news.length ? A.news.map((e) => { const x = E.EVENTS[e.k], up = Object.entries(x.boost); return '<div class="happen" style="--c:' + x.color + '"><i>' + icon(x.icon) + '</i><span><b>' + x.name + (x.km && e.city ? ' bei ' + esc(e.city) : '') + '</b><small>' + x.text + ' Noch ' + time(e.t1 - S.now) + '.</small>' + (up.length ? '<span class="flow">' + up.map(([g, f]) => '<em>' + icon(GOODS[g].icon) + GOODS[g].name + ' ×' + nf(f, 1) + '</em>').join('') + '</span>' : '') + '</span></div>'; }).join('') : '') +
      (on.length ? '<h3>Läuft</h3>' + on.map((j) => { const need = Math.ceil(j.qty - j.have), have = A.stock[j.good] || 0; return '<div class="job">' + top(j) + '<div class="meter"><i style="width:' + (j.have / j.qty * 100).toFixed(1) + '%"></i></div><small class="left">' + nf(j.have) + ' von ' + nf(j.qty) + ', noch ' + time(j.end - S.now) + '</small>' + (j.kind === 'liefern' ? '<button type="button" class="go" data-do="deliver" data-id="' + j.id + '"' + (have < 1 ? ' disabled' : '') + '>' + (have >= need ? 'Alles liefern' : have >= 1 ? nf(have) + ' liefern' : 'Nichts auf Lager') + '</button>' : '<small class="hint">Zählt von allein</small>') + '<button type="button" class="quiet" data-do="dropJob" data-id="' + j.id + '">Aufgeben</button></div>'; }).join('') : '') +
      '<h3>Neue Anfragen</h3>' + (free.map((j) => '<div class="job">' + top(j) + '<small class="left">' + j.min + ' Minuten Zeit. Anfrage gilt noch ' + time(j.until - S.now) + '.' + (j.kind === 'liefern' ? ' Du hast ' + nf(A.stock[j.good] || 0) + ' auf Lager.' : '') + '</small><button type="button" class="go" data-do="takeJob" data-id="' + j.id + '"' + (on.length >= 3 ? ' disabled' : '') + '>Annehmen</button><button type="button" class="quiet" data-do="dropJob" data-id="' + j.id + '">Ablehnen</button></div>').join('') || '<p class="sub">Gerade fragt niemand an. Es kommt bald etwas Neues.</p>') +
      '<p class="sub" style="margin-top:14px">Erfüllte Aufträge bringen Geld und Bekanntheit' + (S.me.done ? ', bisher hast du ' + S.me.done + ' geschafft' : '') + '. Wer eine Frist verpasst, verliert Bekanntheit.</p>';
  }
  /** Großkunden: laufende Verträge mit Lieferstand und neue Angebote. */
  function clientsView(G, all) {
    if (S.me.rank < G.RANK) return '<div class="tower"><p>Schulen, Hotels und Krankenhäuser schließen Verträge nur mit bekannten Firmen. Das geht ab dem Rang ' + E.RANKS[G.RANK].name + '.</p></div>';
    const on = all.filter((c) => c.on), free = all.filter((c) => !c.on), stock = S.clients || {}, most = G.most(S.me);
    const top = (c) => { const T = G.KINDS[c.k]; return '<span class="plate" style="background:' + T.color + '">' + icon(T.icon) + '</span><span><b>' + esc(c.name) + '</b><small>' + (c.city ? esc(c.city) + ', ' : '') + 'alle ' + c.every + ' Minuten</small></span><span class="pay"><b>' + eur(Math.round(G.pays(c))) + '</b><small>je Lieferung</small></span>'; };
    const rounds = (c) => '<span class="rounds" role="img" aria-label="' + c.log.length + ' von ' + c.rounds + ' Lieferungen">' + Array.from({ length: c.rounds }, (_, i) => '<i class="' + (i < c.log.length ? (c.log[i] ? 'ok' : 'bad') : i === c.log.length && !c.got ? 'now' : '') + '"></i>').join('') + '</span>';
    const running = (c) => { const lack = G.lacks(c), way = Object.keys(c.way).length > 0, can = Object.keys(lack).some((g) => ((stock[c.id] || {})[g] || 0) >= 1), left = c.next - S.now;
      return '<div class="client' + (ui.client === c.id ? ' on' : '') + '"><div class="job">' + top(c) + '</div>' + rounds(c) + Object.entries(c.goods).map(([g, n]) => '<div class="score wide"><span>' + icon(GOODS[g].icon) + GOODS[g].name + '</span><div class="meter"><i style="width:' + Math.min(100, (c.got ? 1 : (c.have[g] || 0) / n) * 100).toFixed(0) + '%"></i>' + (c.way[g] ? '<em style="width:' + Math.min(100, c.way[g] / n * 100).toFixed(0) + '%"></em>' : '') + '</div><b class="num">' + nf(c.got ? n : Math.min(n, c.have[g] || 0)) + ' / ' + nf(n) + '</b></div>').join('') +
        '<p class="sub">' + (c.got ? 'Alles pünktlich geliefert. Die nächste Lieferung zählt in ' + time(left) + '.' : way ? 'Ein LKW ist unterwegs, noch ' + time(left) + ' Zeit.' : 'Noch ' + time(left) + ' Zeit, sonst zahlst du bis zu ' + eur(Math.round(G.fine(c))) + ' Strafe.') + '</p><div class="wrap">' + (c.got ? '' : '<button type="button" class="go" data-do="sendClient" data-id="' + c.id + '"' + (can ? '' : ' disabled') + '>' + icon('truck') + (can ? ' LKW losschicken' : Object.keys(lack).length ? ' Nichts auf Lager' : ' Ist unterwegs') + '</button>') + '<button type="button" data-do="seeClient" data-id="' + c.id + '">' + icon('map-pinned') + ' Zeigen</button><button type="button" class="quiet" data-do="dropClient" data-id="' + c.id + '">' + (ui.sure === c.id ? 'Wirklich? Kostet ' + eur(Math.round(G.fine(c))) : 'Kündigen') + '</button></div><label class="switch"><input type="checkbox" data-client="' + c.id + '"' + (c.hand ? '' : ' checked') + '><span>Betriebe mit Leitung liefern von allein</span></label></div>'; };
    return (on.length ? on.map(running).join('') : '<p class="sub" style="margin-top:10px">Mit einem Vertrag lieferst du regelmäßig und verdienst mehr als am Markt. Wer zu spät kommt, zahlt Strafe.</p>') +
      '<h3>Angebote<span class="num">' + on.length + ' von ' + most + ' Verträgen</span></h3>' + (free.map((c) => { const T = G.KINDS[c.k], s = stock[c.id] || {}; return '<div class="client"><div class="job">' + top(c) + '</div><p class="says">' + (c.again ? 'Mit euch hat alles geklappt. Machen wir weiter?' : T.says) + '</p><span class="flow">' + Object.entries(c.goods).map(([g, n]) => '<em' + ((s[g] || 0) < n ? ' class="less"' : '') + '>' + icon(GOODS[g].icon) + nf(n) + ' ' + GOODS[g].name + '</em>').join('') + '</span><p class="sub">' + c.rounds + ' Lieferungen, zusammen ' + eur(Math.round(G.pays(c) * c.rounds)) + '. Klappt jede, gibt es ' + eur(Math.round(G.pays(c) * 1.5)) + ' Bonus.</p><div class="wrap"><button type="button" class="go" data-do="signClient" data-id="' + c.id + '"' + (on.length >= most ? ' disabled' : '') + '>' + (c.again ? 'Verlängern' : 'Unterschreiben') + '</button><button type="button" class="quiet" data-do="dropClient" data-id="' + c.id + '">Ablehnen</button></div></div>'; }).join('') || '<p class="sub">Gerade sucht niemand einen Lieferanten. Bald meldet sich wieder jemand.</p>') + (on.length >= most ? '<p class="sub">Mit einem höheren Rang schaffst du mehr Verträge gleichzeitig.</p>' : '');
  }
  function rivalFirm(b) {
    const r = E.RIVALS[b.owner], x = (S.concern.rivals.find((q) => q.id === b.owner) || { list: [] }).list.find((q) => q.id === b.id) || { price: 1 }, t = TYPES[b.type], low = S.me.rank < 2;
    const own = mine().filter((o) => TYPES[o.type].sell && E.distKm(o.pos, b.pos) < 4 && Object.keys(TYPES[o.type].sell).some((g) => t.sell[g])).sort((p, q) => E.distKm(p.pos, b.pos) - E.distKm(q.pos, b.pos))[0];
    return head(b.name, r.logo, r.color, '', t.name + ', Stufe ' + b.level) + '<p style="margin:8px 0">' + r.text + '</p><div class="kpis"><div><b>' + nf(x.price * 100) + ' %</b><span>Preis dort</span></div><div><b>' + (own ? nf(own.my.price * 100) + ' %' : '–') + '</b><span>' + (own ? 'Preis bei dir' : 'Kein Laden von dir') + '</span></div><div><b>' + eur(b.worth) + '</b><span>Wert</span></div></div>' +
      (own ? '<p class="sub">' + (x.price < own.my.price - 0.02 ? 'Hier ist es billiger als bei dir. Das kostet dich Kunden.' : 'Du bist mindestens genauso günstig. Das hilft.') + '</p>' : '') + '<button type="button" class="go wide" data-do="buyBranch" data-id="' + b.id + '"' + (low || S.me.cash < b.buyout ? ' disabled' : '') + '>Filiale aufkaufen, ' + eur(b.buyout) + '</button>' + (low ? '<p class="sub" style="margin-top:8px">Ab dem Rang ' + E.RANKS[2].name + '.</p>' : '') + '<button type="button" class="wide" data-do="toFoes">Alle Rivalen ansehen</button>';
  }
  /** Feier beim Aufstieg. */
  function party(n) {
    Sound.play('rang'); const r = E.RANKS[n]; $('party').hidden = false;
    $('party').innerHTML = '<div><span class="medal">' + icon('award') + '</span><small>Du bist aufgestiegen</small><h2>' + r.name + '</h2><p>Bonus: <b>' + eur(r.reward) + '</b></p>' + (r.open.length ? '<h3>Neu für dich</h3><div class="things">' + Konzern.things(r) + '</div>' : r.text ? '<p>' + r.text + '</p>' : '') + '<button type="button" class="go wide" data-do="partyOff">Weiter</button></div>'; $('party').querySelector('button').focus({ preventScroll: true });
  }

  // ---------- Klicks ----------
  const wide = (type) => ({ flughafen: 16.1, hafen: 17, zentrale: 16.4 })[type];
  const DO = Object.assign({
    goals: () => { ui.goals = true; render(); }, async route(d) { const r = await act('route', { id: ui.id, to: +d.i }); if (r.ok) { ui.goals = false; toast('Die Route steht. Es geht los.', 'ziel'); render(); } },
    seeShip(d) { const b = byId.get(ui.id), w = Fleet.where(b, b.fleet[+d.i], S.now); GameMap.fly(w.k === 'laden' ? b.pos : w.pos, w.k === 'laden' ? wide(b.type) : 5, w.k === 'laden' ? 55 : 0); },
    tone: () => { Sound.on = !Sound.on; store.set('ton', Sound.on ? '' : 'aus'); render(); }, music: () => { Sound.music = !Sound.music; store.set('musik', Sound.music ? '' : 'aus'); render(); },
    open: (d) => (ui.view === d.v ? close() || render() : open(d.v)), close: () => { close(); render(); }, stop: () => { stopPlacing(); render(); if (S.me.starter) startPlacing('eiswagen', 'start'); },
    pick: (d) => startPlacing(d.t, 'build'), starter: (d) => { placing.type = d.t; if (placing.pos) setSpot(placing.pos); render(); },
    async houseType(d) { const h = ui.house, r = await act('build', { type: d.t, pos: h.pos, house: h.house }); if (!r.ok) return; GameMap.ghost(null); open('firm', { id: r.id }); GameMap.fly(h.pos, 18, 58, Life.facing(h)); const own = byId.get(r.id); toast(TYPES[d.t].staff && !(own && own.my && (own.my.staff || []).length) ? 'Das Haus gehört dir. Stell jetzt Personal ein.' : 'Das Haus gehört dir.', 'ziel'); },
    tab: (d) => { if (ui.view !== 'build') return open('build', { tab: d.v }); ui.tab = d.v; render(); },
    async outAll() { const h = ui.house, r = await act('buyOut', { pos: h.pos, house: h.house, i: 'all' }); if (r.ok) { Life.leave(h, r.gone); toast(r.gone + (r.gone === 1 ? ' Familie zieht' : ' Familien ziehen') + ' aus.', 'geld'); } },
    async out(d) { const h = ui.house, r = await act('buyOut', { pos: h.pos, house: h.house, i: +d.i }); if (r.ok) Life.leave(h, 1); },
    async haggle(d) { const h = ui.house, r = await act('buyOut', { pos: h.pos, house: h.house, i: +d.i, haggle: true }); if (!r.ok) return; if (r.gone) { Life.leave(h, 1); toast('Einverstanden, sie ziehen aus. Gespart!', 'geld'); } else toast(r.refused + ' lehnt ab und will jetzt mehr.', 'fehler'); },
    async giveUp(d) { if ((await act('giveUp', { id: d.id }, 'Du hast das Haus aufgegeben.')).ok) { GameMap.ghost(null); close(); render(); } },
    async train(d) { const r = await act('train', { id: ui.id, who: d.w }); if (r.ok) toast('Die Ausbildung läuft, fertig in ' + time(r.ms) + '.', 'ziel'); }, hireBoss: (d) => act('hireBoss', { id: ui.id, who: d.w }, 'Die neue Leitung fängt sofort an.'), fireBoss: () => act('fireBoss', { id: ui.id }), hire: (d) => act('hire', { id: ui.id, who: d.w }, 'Eingestellt.'), fire: (d) => act('fire', { id: ui.id, who: d.w }),
    unitPick(d) { const b = ui.view === 'firm' ? byId.get(ui.id) : nearHub(); if (b) return placeUnits(b, d.k); startPlacing('stromspeicher', 'build', null, { then: d.k }); },
    async upgradeUnits(d) { const r = await act('upgradeUnits', { id: ui.id, k: d.k }); if (r.ok) toast(r.n + (r.n === 1 ? ' Anlage' : ' Anlagen') + ' aufgerüstet.', 'ziel'); },
    unitRow: (d) => { placing.row = +d.r; render(); }, masts: (d) => placeMasts(byId.get(d.id)), undoMast: async () => { const i = placing.id; await act('undoMast', { id: i }); if (placing) GameMap.reach(byId.get(i)); render(); },
    undoUnit: () => act('undoUnit', { id: placing ? placing.id : ui.id }), unitsDone: () => { const i = placing.id; open('firm', { id: i }); },
    roof: () => act('roof', { id: ui.id }, 'Das Solardach ist fertig.'), sky: () => { Sky.on = !Sky.on; store.set('himmel', Sky.on ? '' : 'aus'); render(); },
    handy: () => { if (!Handy.open && innerWidth < 1100 && ui.view) close(); Handy.toggle(); }, handyApp: (d) => Handy.show(d.v), handyAnswer: (d) => Handy.reply(d),
    lensMenu: () => { lensOpen = !lensOpen; lensMenu(); }, lens: (d) => { lensOpen = false; if (d.v !== Lens.on) Lens.set(d.v || Lens.on); lensMenu(); legend(); },
    kinds: () => { GameMap.kinds(!GameMap.kindsOn); legend(); render(); },
    life: () => { Life.on = !Life.on; render(); },
    goto: (d) => { const b = byId.get(d.id); open('firm', { id: d.id }); GameMap.fly(b.pos, b.house ? 17.8 : wide(b.type) || 17.4, 55, b.house && Life.facing({ pos: b.pos, ring: b.house.ring }) || undefined); },
    async confirm() {
      const p = placing, cmd = p.mode, args = p.mode === 'move' ? { id: p.id, pos: p.pos } : { type: p.type, pos: p.pos, water: !!(TYPES[p.type] || {}).river };
      const r = await act(cmd, args); if (!r.ok) return;
      if (p.then) { placeUnits(byId.get(r.id), p.then); return toast('Der Speicher steht. Jetzt kommen die ' + E.UNITS[p.then].many + '.', 'ziel'); }
      open('firm', { id: r.id || p.id }); GameMap.fly(p.pos, wide(p.type) || Math.max(17.6, GameMap.map.getZoom())); if (cmd !== 'move') Sound.play('bau');
      if (cmd === 'start') toast('Dein Geschäft läuft. Es verkauft und bestellt von allein.', 'ziel');
    },
    row: (d) => { ui.row = ui.row === d.g ? null : d.g; const y = $('panel').scrollTop; render(); $('panel').scrollTop = y; },
    set: (d) => act('settings', { id: ui.id, [d.k]: d.k === 'on' ? !!d.v : d.k === 'depot' ? +d.v : d.v }),
    upgrade: () => act('upgrade', { id: ui.id }, 'Ausgebaut.'), move: () => { const b = byId.get(ui.id); startPlacing(b.type, 'move', b.id); },
    rename: () => act('settings', { id: ui.id, name: val('newName') }, 'Name geändert.'),
    sale: () => act('forSale', { id: ui.id, price: +val('salePrice') }, 'Die Firma steht jetzt zum Verkauf.'), unsale: () => act('forSale', { id: ui.id, price: null }),
    sure: () => { ui.sure = true; render(); }, unsure: () => { ui.sure = false; render(); }, async demolish() { if ((await act('demolish', { id: ui.id }, 'Firma abgegeben.')).ok) { close(); render(); } },
    takeJob: (d) => act('takeJob', { id: d.id }, 'Auftrag angenommen. Die Zeit läuft.'), dropJob: (d) => act('dropJob', { id: d.id }), async deliver(d) { const r = await act('deliver', { id: d.id }); if (r.ok) toast(nf(r.q) + ' geliefert.', 'geld'); },
    repair: (d) => act('repair', { id: d.id }, 'Der Reparaturtrupp hat alles wieder angeschlossen.'), loan: (d) => act('loan', { sum: +d.n }, 'Das Geld ist auf deinem Konto.'), repay: (d) => act('repay', { sum: d.n === 'alles' ? 'alles' : +d.n }, 'Zurückgezahlt.'),
    filter: () => act('filter', { id: ui.id }, 'Der Filter läuft.'), deko: (d) => placeDeko(byId.get(ui.shop), d.k), spin: (d) => { placing.yaw = +((placing.yaw + (d.n || 1) * Math.PI / 8) % (Math.PI * 2)).toFixed(3); follow(); }, undoDeko: () => act('undecorate', { id: placing.id }).then(() => { render(); follow(); }), dekoDone: () => { const s = placing.id; open('style', { shop: s }); }, toStyle: () => open('style', { shop: ui.id }),
    async undeko(d) { const l = byId.get(ui.shop).deko || [], i = l.map((x) => x[0]).lastIndexOf(d.k), r = await act('undecorate', { id: ui.shop, i }); if (r.ok) toast(E.decor.ITEMS[r.k].name + ' entfernt, ' + eur(Math.round(r.sum)) + ' zurück.', 'geld'); },
    motion: () => { Fx.set(!Fx.on); store.set('calm', Fx.on ? '' : '1'); render(); }, part: (d) => { ui.part = d.v; ui.all = false; render(); }, span: (d) => { ui.span = d.v; render(); }, allBars: () => { ui.all = true; render(); }, mia: (d) => { Guide.click(d.v); render(); }, helper: () => { Guide.on = !Guide.on; store.set('mia', Guide.on ? '' : 'aus'); render(); }, again: () => { Guide.on = true; store.set('mia', ''); Guide.again(); render(); }, toFoes: () => open('concern', { part: 'rivalen' }), hireTruck: (d) => { ui.rent = !!d.v; render(); },
    async shares(d) { const r = await act('buyShares', { id: d.id, n: +d.n }); if (r.ok) toast(r.all ? E.RIVALS[d.id].name + ' gehört jetzt komplett dir!' : r.n + ' % von ' + E.RIVALS[d.id].name + ' gekauft.', r.all ? 'ziel' : 'geld'); }, async unshare(d) { const r = await act('sellShares', { id: d.id, n: +d.n }); if (r.ok) toast('Anteile für ' + eur(Math.round(r.sum)) + ' verkauft.', 'geld'); },
    async refill() { const r = await act('refill', { id: ui.id, own: ui.rent ? false : undefined }); if (r.ok) toast('Der LKW ist unterwegs. Ankunft in etwa ' + time(r.ms) + '.', 'geld'); },
    buyTruck: (d) => act('buyTruck', { k: d.k || 'lkw' }, V.CARS[d.k || 'lkw'].name + ' gekauft.'), async sellTruck(d) { const r = await act('sellTruck', { id: d.id }); if (r.ok) { ui.car = null; toast('Verkauft für ' + eur(r.sum) + '.', 'geld'); render(); } }, car: (d) => { ui.car = ui.car === d.id ? null : d.id; render(); }, async hireDriver(d) { const r = await act('hireDriver', { id: d.id, who: d.w }); if (r.ok) toast(r.name + ' fährt jetzt für dich.', 'ziel'); }, fireDriver: (d) => act('fireDriver', { id: d.id }), fixTruck: (d) => act('fixTruck', { id: d.id }, 'Wieder wie neu.'), jobsOff: (d) => act('jobsOff', { id: d.id, off: !!d.v }), toPool: () => open('firms', { part: 'lkw' }),
    signClient: (d) => act('signClient', { id: d.id }, 'Vertrag unterschrieben. Die erste Lieferung kann los.'), async sendClient(d) { const r = await act('sendClient', { id: d.id }); if (r.ok) toast('Ein LKW ist unterwegs zum Kunden.', 'geld'); },
    dropClient: (d) => { const c = S.me.clients.find((x) => x.id === d.id); if (c && c.on && ui.sure !== d.id) { ui.sure = d.id; return render(); } ui.sure = null; act('dropClient', { id: d.id }); }, seeClient: (d) => { const c = S.me.clients.find((x) => x.id === d.id); if (c) GameMap.fly(c.pos, 17.4, 55); },
    renovate: () => act('renovate', { id: ui.id }, 'Die Handwerker legen los.'), raise: () => act('raise', { id: ui.id }, 'Der Kran wird aufgebaut.'), seeSite: () => { const b = mine().find((x) => x.id === ui.id); if (b) GameMap.fly(b.pos, b.house ? 18.3 : 17.3, 60); },
    buyCar: () => act('buyCar', { id: ui.id }, 'Ein neuer Wagen steht bereit.'), sellCar: () => act('sellCar', { id: ui.id }), halts: () => placeHalts(byId.get(ui.id)), dropStop: async () => { await act('dropStop', { id: placing ? placing.id : ui.id }); render(); }, openOwn: (d) => { stopPlacing(); DO.goto(d); },
    seeCar: () => { const p = Rides.where(ui.id), b = byId.get(ui.id); if (p) GameMap.fly(p, 18.4, 55); else { GameMap.fly(b.pos, 17, 55); toast('Gleich fährt der nächste Wagen los.'); } },
    promo: (d) => act('promo', { id: ui.id, k: d.v }, 'Die Aktion läuft.'), stopPromo: () => act('stopPromo', { id: ui.id }), buyCard: () => act('loyalty', {}, 'Ab jetzt sammelst du Stammkunden.'),
    hours: (d) => act('hours', { id: ui.id, v: d.v }), extra: (d) => act('hours', { id: ui.id, extra: +d.v }),
    buyVan: () => act('buyVan', { id: ui.id }, 'Ein neuer Lieferwagen ist da.'), sellVan: () => act('sellVan', { id: ui.id }), shipping: (d) => act('shipping', { id: ui.id, v: d.v }),
    seeVan: () => { const p = Courier.where(ui.id), b = mine().find((x) => x.id === ui.id); if (p) GameMap.fly(p, 18.6, 55); else if (b) { GameMap.fly(b.pos, 17, 55); toast('Gleich fährt der nächste Wagen los.'); } },
    watch: (d) => { const p = Cargo.where(d.id), s = S.shipments.find((x) => x.id === d.id); const v = Cargo.look(d.id); if (v) GameMap.fly(v.pos, 20, 52, v.turn); else if (s) GameMap.fly(p || s.from, 17.6, 55); },
    order: (d) => act('order', { id: ui.id, good: d.g, qty: +val('qBuy') }, 'Bestellt. Die Lieferung ist unterwegs.'),
    async dump(d) { const r = await act('dump', { id: ui.id, good: d.g, qty: +val('qty') }); if (r.ok) toast('Verkauft für ' + eur(Math.round(r.sum)), 'geld'); },
    sell: (d) => act('offer', { id: ui.id, good: d.g, qty: +val('qty'), price: +val('oPrice') }, 'Dein Angebot steht auf dem Weltmarkt.'),
    send: (d) => act('transfer', { id: ui.id, to: val('sendTo'), good: d.g, qty: +val('qty') }, 'Unterwegs.'),
    offer: (d) => { ui.offer = ui.offer === d.id ? null : d.id; render(); }, buy: (d) => act('buy', { id: d.id, to: val('oTo'), qty: +val('oQ') }, 'Gekauft.'), cancelOffer: (d) => act('cancelOffer', { id: d.id }),
    buyCompany: (d) => act('buyCompany', { id: d.id, price: +d.p }, 'Die Firma gehört jetzt dir.'),
    deal: () => act('deal', { to: val('dTo'), src: val('dSrc'), giveQty: +val('dGQ'), giveGood: val('dGG'), giveCash: +val('dGC'), wantQty: +val('dWQ'), wantGood: val('dWG'), wantCash: +val('dWC') }, 'Vorschlag geschickt.'),
    yes: (d) => act('answerDeal', { id: d.id, accept: true, at: val('at' + d.id) }, 'Tausch angenommen.'), no: (d) => act('answerDeal', { id: d.id, accept: false }),
    async say() { const t = val('say'); if (t.trim() && (await act('chat', { text: t })).ok && $('say')) { $('say').value = ''; $('panel').scrollTop = 1e6; } },
    copy: () => { $('myCode').select(); if (navigator.clipboard) navigator.clipboard.writeText(game.code).then(() => toast('Kopiert.'), () => {}); else { document.execCommand('copy'); toast('Kopiert.'); } },
    reset: () => game.reset(), async menu() { if (game.flush) await game.flush(); desktop.menu(); }, logout: () => game.logout(), terrain: () => { terrainOn = !terrainOn; GameMap.terrain(terrainOn); render(); },
  }, Konzern.DO);
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && S) { Sound.play('klick', 1, 0.05); DO[b.dataset.do](b.dataset); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'price') $('priceOut').textContent = e.target.value; if (e.target.id === 'volume') { Sound.volume = e.target.value / 100; store.set('laut', e.target.value); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'shop') { ui.shop = e.target.value; render(); } if (e.target.dataset.client) act('handClient', { id: e.target.dataset.client, hand: !e.target.checked }); if (e.target.id === 'collect') act('collect', { id: ui.id, on: e.target.checked }); if (e.target.id === 'auto') act('settings', { id: ui.id, auto: e.target.checked ? 'alles' : 'aus' }); if (e.target.id === 'price') act('settings', { id: ui.id, price: e.target.value / 100 }); if (e.target.id === 'adAt') { ui.adAt = e.target.value; render(); } if (e.target.id === 'mGood') { ui.good = e.target.value; render(); } });
  document.addEventListener('keydown', (e) => { if (/^r$/i.test(e.key) && S && placing && placing.mode === 'deko' && !/INPUT|SELECT/.test(e.target.tagName)) DO.spin({ n: e.shiftKey ? -1 : 1 }); if (e.key === 'Escape' && S) { if (placing && placing.mode !== 'start') stopPlacing(); else close(); render(); } if (e.key === 'Enter' && e.target.id === 'say') DO.say(); });
  $('goal').addEventListener('click', () => open($('goal').dataset.v)); $('firmBtn').addEventListener('click', () => open('concern'));

  function onPick({ pos, firm, house, depot }) {
    if (depot && depot.startsWith('kunde:')) return open('jobs', { part: 'gross', client: depot.slice(6) });
    if (!S) return;
    if (placing) return setSpot(pos, house);
    if (depot) return open('depot', { id: depot });
    if (firm) return open('firm', { id: firm });
    if (house) return openHouse(house);
    close(); render();
  }

  // ---------- Suche ----------
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let names;
  $('q').addEventListener('input', () => {
    names = names || E.GEO.cities.map((c) => plain(c[0]));
    const q = plain($('q').value.trim()), hits = [];
    if (q.length > 1) for (const test of [(n) => n.startsWith(q), (n) => !n.startsWith(q) && n.includes(q)]) for (let i = 0; i < names.length && hits.length < 6; i++) if (test(names[i])) hits.push(i);
    $('hits').innerHTML = hits.map((i) => { const c = E.GEO.cities[i]; return '<li><button type="button" data-city="' + i + '">' + esc(c[0]) + ' <small>' + esc(c[4] >= 0 ? E.GEO.countries[c[4]][0] : '') + '</small></button></li>'; }).join('');
  });
  const go = (i) => { const c = E.GEO.cities[i]; GameMap.fly([c[1], c[2]], 14.6, 55); $('hits').innerHTML = ''; $('q').value = ''; $('q').blur(); };
  $('hits').addEventListener('click', (e) => { const b = e.target.closest('[data-city]'); if (b) go(+b.dataset.city); });
  $('search').addEventListener('submit', (e) => { e.preventDefault(); const b = $('hits').querySelector('button'); if (b) go(+b.dataset.city); });

  // ---------- Start ----------
  function enter() {
    document.body.classList.remove('intro'); $('start').hidden = true; seenChat = S.chat.length ? S.chat[S.chat.length - 1].t : 0;
    if (!booted) return;
    GameMap.idle(false); GameMap.setWorld(world, S.me.id); Lens.setWorld(world, S.me.id, S.towns); lensMenu();
    if (S.me.starter) { startPlacing('eiswagen', 'start'); GameMap.fly([10.5, 50], 3.6, 0); }
    else if (mine()[0]) GameMap.fly(mine()[0].pos, 5, 0);
  }
  $('colors').innerHTML = COLORS.map((c, i) => '<label style="background:' + c + '"><input type="radio" name="color" value="' + c + '" aria-label="Farbe ' + (i + 1) + '"' + (i ? '' : ' checked') + '></label>').join('');
  $('logos').innerHTML = E.LOGOS.slice(0, 16).map((l, i) => '<label><input type="radio" name="logo" value="' + l + '" aria-label="Logo ' + (i + 1) + '"' + (i ? '' : ' checked') + '>' + icon(l) + '</label>').join('');
  $('join').addEventListener('submit', async (e) => {
    e.preventDefault(); $('joinBtn').disabled = true;
    const r = await game.join({ name: $('name').value, color: document.querySelector('[name=color]:checked').value, logo: document.querySelector('[name=logo]:checked').value });
    $('joinBtn').disabled = false; $('joinErr').textContent = r.ok ? '' : r.error;
  });
  $('codeBtn').addEventListener('click', async () => { if (!(await game.resume($('code').value.trim()))) $('joinErr').textContent = 'Diesen Spielcode kennt der Server nicht.'; });

  const loaded = () => { if ($('loading')) $('loading').remove(); };
  (async () => {
    let server = false;
    if (LIVE) try { const h = await (await fetch('api/hello')).json(); server = h.game === 'map-tycoon'; invite = h.invite || []; } catch (e) { /* kein Server */ }
    game = server ? online() : solo();
    $('codeBox').hidden = !server;
    $('hint').textContent = server ? 'Mehrspieler-Welt: Alle hier spielen auf derselben Karte.' : desktop ? '' : 'Du spielst allein in diesem Browser. Für Mehrspieler die Datei „Mehrspieler starten“ öffnen.';
    Life.crowd = (pos) => { if (!S) return 1; const t = S.towns.find((x) => x.k === E.townKey(pos)); return S.affairs.news.reduce((n, e) => n * (E.EVENTS[e.k].crowd && E.eventHere(e, pos) ? E.EVENTS[e.k].crowd : 1), 1 + (t ? t.g : 0)); };
    Life.onSale = () => Sound.play('kasse', 0.4, 2.5); Guide.on = store.get('mia') !== 'aus'; Fx.set(!store.get('calm')); Sound.on = store.get('ton') !== 'aus'; Sound.music = store.get('musik') !== 'aus'; if (store.get('laut')) Sound.volume = store.get('laut') / 100;
    Sound.scene = () => { if (!booted || !S) return { near: 0 }; const z = GameMap.map.getZoom(), c = GameMap.map.getCenter().toArray(), w = E.weather(c, S.now), n = Life.stats.cars; return { near: Math.max(0, Math.min(1, (z - 14.3) / 2.5)), busy: Math.min(1, 0.25 + n / 90), day: E.sunHeight(c, S.now) > 0, rain: w.kind === 'regen' ? 0.7 : w.kind === 'sturm' ? 1 : 0, port: world.buildings.some((b) => b.type === 'hafen' && Math.abs(b.pos[1] - c[1]) < 0.012 && Math.abs(b.pos[0] - c[0]) < 0.02) }; };
    Cargo.act = (c, a) => game.cmd ? game.cmd(c, a) : act(c, a);
    await GameMap.init({ onPick, onHover, onTilesFail: () => toast('Die Straßenkarte lädt gerade nicht. Die Weltkarte funktioniert trotzdem.', 'fehler') });
    booted = true; Sky.on = store.get('himmel') !== 'aus'; GameMap.idle(true); GameMap.map.on('zoomend', legend); GameMap.map.on('moveend', () => { if (mouse && !placing) onHover(mouse.point, GameMap.map.unproject(mouse.point).wrap()); }); Lens.start(GameMap.map, () => { if (Lens.on) legend(); });
    loaded();
    const play = async () => { if (await game.resume()) return; $('where').hidden = true; $('newFirm').hidden = false; $('name').focus({ preventScroll: true }); };
    if (!desktop || server) { if (desktop) { $('toMenu').hidden = false; $('toMenu').onclick = () => desktop.menu(); } return play(); }
    // Desktop-App: erst das Startmenü
    $('newFirm').hidden = true; $('where').hidden = false; $('addr').value = store.get('addr') || '';
    const go = (f) => async () => { $('menuErr').textContent = ''; $('where').querySelectorAll('button').forEach((b) => { b.disabled = true; }); const err = await f(); $('where').querySelectorAll('button').forEach((b) => { b.disabled = false; }); if (err) $('menuErr').textContent = err; };
    const joinWorld = go(() => { const a = $('addr').value.trim(); if (!a) return 'Gib zuerst die Adresse der Welt ein.'; store.set('addr', a); return desktop.join(a); });
    $('mSolo').onclick = go(async () => { await play(); }); $('mHost').onclick = go(() => desktop.host()); $('mJoinBtn').onclick = joinWorld;
    $('addr').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); joinWorld(); } });
    if (desktop.ready) {
      $('ver').textContent = 'Version ' + await desktop.ready();
      desktop.checkUpdate().then((u) => {
        if (!u) return;
        $('upTitle').textContent = 'Neue Version ' + u.version + ' ist da'; $('upNotes').innerHTML = u.notes.map((n) => '<li>' + esc(n) + '</li>').join(''); $('update').hidden = !!S;
        $('upLater').onclick = () => { $('update').hidden = true; };
        $('upGo').onclick = async () => { $('upGo').disabled = $('upLater').disabled = true; $('upGo').textContent = 'Wird geladen'; $('upErr').textContent = ''; $('upBar').hidden = false; const err = await desktop.installUpdate((p) => { $('upBar').value = p; }); if (err) { $('upErr').textContent = err; $('upGo').textContent = 'Noch einmal versuchen'; $('upGo').disabled = $('upLater').disabled = false; $('upBar').hidden = true; } };
      });
    }
    $('toMenu').hidden = false; $('toMenu').onclick = () => { $('newFirm').hidden = true; $('where').hidden = false; };
  })().catch((e) => { console.error(e); const p = document.querySelector('#loading p'); if (p) p.textContent = 'Die Karte konnte nicht starten. Schließe das Spiel und öffne es noch einmal.'; });
})();
