/* Mia, die Assistentin: führt neue Spieler durch die ersten Schritte und sagt später Bescheid, wenn etwas Aufmerksamkeit braucht. */
'use strict';
const Guide = (() => {
  const QUIET = 100000, SNOOZE = 6 * 60000, FACE = 'mia16';
  let C, step = null, shown = null, last = 0, open = true, off = false; const slept = new Map();
  const key = () => 'mia.' + C.S.me.id, TY = () => C.E.TYPES, eur = (n) => C.eur(n), q = (b) => '„' + b.name + '“';
  const staffed = (b) => b.my.self || (b.my.staff || []).length || b.my.boss, worker = (b) => TY()[b.type].staff;
  /** Die ersten Schritte. done: erledigt von allein, next: Knopf zum Weiterklicken. */
  const STEPS = [
    { hint: '', text: () => 'Hallo, ich bin Mia und helfe dir am Anfang. Such dir auf der Karte einen Platz für dein erstes Geschäft. Mitten in großen Städten kaufen die meisten Leute.', done: () => !C.S.me.starter, go: ['Zeig mir eine große Stadt', () => { const at = C.center(), l = C.E.GEO.cities.slice(0, 120).sort((a, b) => C.E.distKm([a[1], a[2]], at) - C.E.distKm([b[1], b[2]], at))[0]; C.fly([l[1], l[2]], 16.6, 50); }] },
    { hint: '', text: () => 'Geschafft, dein Geschäft läuft! Rechts siehst du, was es verdient und wie viel Ware da ist. Neue Ware bestellt es selbst. Am Preis kannst du drehen: teurer bringt mehr pro Kunde, aber weniger Kunden.', next: 'Verstanden' },
    { hint: 'build', text: () => 'Eins ist gut, zwei sind besser. Öffne „Bauen“ und stell ein zweites Geschäft auf, zum Beispiel einen Materialstand. Halte etwas Abstand, sonst nehmt ihr euch gegenseitig die Kunden weg.', done: () => C.mine().length >= 2, go: ['Bauen öffnen', () => C.open('build')] },
    { hint: () => (C.locked('kiosk') ? 'concern' : 'firms'), text: () => { if (C.locked('kiosk')) return 'Ab dem Rang ' + C.locked('kiosk') + ' eröffnest du deinen ersten Kiosk in einem echten Haus. Was dir bis dahin fehlt, steht im „Konzern“.'; const b = C.mine().find((x) => worker(x) && !staffed(x)); return b ? 'In ' + q(b) + ' arbeitet noch niemand. Schau dir die Bewerber an und stell jemanden ein, sonst bleibt der Laden zu.' : 'Jetzt darfst du Kioske eröffnen. Such dir unter „Bauen“ einen aus und tippe ein gelbes Haus an, das steht leer. Danach stellst du jemanden ein.'; }, done: () => C.mine().some((b) => (b.my.staff || []).length), go: ['Zeig mir das', () => { if (C.locked('kiosk')) return C.open('concern'); const b = C.mine().find((x) => worker(x) && !staffed(x)); if (b) C.goto(b.id); else C.open('build'); }] },
    { hint: 'jobs', text: () => 'Unter „Aufträge“ warten Leute, die dringend etwas brauchen und dafür extra zahlen. Nimm einen an, den du schaffst.', done: () => C.S.me.done > 0 || C.S.me.jobs.some((j) => j.end), next: 'Später', go: ['Aufträge ansehen', () => C.open('jobs')] },
    { hint: 'concern', text: () => 'Im „Konzern“ steigst du im Rang auf und schaltest Neues frei. In der Statistik siehst du, welche Firma Gewinn macht.', done: () => C.ui.view === 'concern' && C.ui.part === 'zahlen', next: 'Weiter', go: ['Statistik zeigen', () => C.open('concern', { part: 'zahlen' })] },
    { hint: '', text: () => 'Mehr brauchst du nicht, der Rest der Welt gehört dir. Ich melde mich nur noch, wenn mir etwas auffällt.', next: 'Danke, Mia' },
  ];
  /** Hinweise im laufenden Spiel, das Wichtigste zuerst. */
  const TIPS = [
    () => { const b = C.mine().find((x) => worker(x) && x.my.on && !staffed(x)); return b && { k: 'leer' + b.id, text: 'In ' + q(b) + ' arbeitet niemand, der Laden steht still.', go: ['Leute einstellen', () => C.goto(b.id)] }; },
    () => { const j = C.S.me.jobs.find((x) => x.end && x.kind === 'liefern' && C.S.affairs.stock[x.good] >= x.qty - x.have); return j && { k: 'job' + j.id, text: 'Für einen Auftrag hast du genug ' + C.E.GOODS[j.good].name + ' da. Du kannst liefern und ' + eur(j.reward) + ' kassieren.', go: ['Zum Auftrag', () => C.open('jobs')] }; },
    () => { const b = C.mine().find((x) => x.my.on && x.my.why === 'Ausverkauft.' && !C.S.shipments.some((s) => s.dest === x.id)); return b && { k: 'aus' + b.id, text: q(b) + ' ist ausverkauft, und es ist keine Lieferung unterwegs.', go: ['Ware auffüllen', () => C.goto(b.id)] }; },
    () => { const d = C.S.me.debt || 0; return d > 0 && C.S.me.cash > d * 4 && { k: 'bank', text: 'Du zahlst noch Zinsen für ' + eur(Math.ceil(d)) + ' Kredit, hast aber genug Geld dafür.', go: ['Zur Bank', () => C.open('concern', { part: 'bank' })] }; },
    () => { const b = C.mine().find((x) => { const k = x.my.book; return k && TY()[x.type].sell && x.my.on && k.days.length > 1 && k.days.slice(-2).every((v) => v < -20); }); return b && { k: 'minus' + b.id, text: q(b) + ' macht seit zwei Tagen Verlust. Ein anderer Preis, Werbung oder ein Umzug könnten helfen.', go: ['Ansehen', () => C.goto(b.id)] }; },
    () => { const l = C.mine().filter((x) => TY()[x.type].sell && x.my.auto === 'aus' && !x.my.boss && !x.my.self); return l.length > 2 && { k: 'chef', text: l.length + ' Läden füllst du noch von Hand auf. Mit einer Filialleitung bestellen sie allein.', go: ['Zeig mir einen', () => C.goto(l[0].id)] }; },
    () => { const have = new Set(C.mine().map((b) => b.type)), k = Object.keys(TY()).filter((t) => !have.has(t) && !C.locked(t) && TY()[t].cost > 1500 && TY()[t].cost * 2 < C.S.me.cash && !TY()[t].once).sort((a, b) => TY()[b].cost - TY()[a].cost)[0]; return k && { k: 'neu' + k, rare: true, text: 'Dein Geld liegt nur herum. Wie wäre es mit etwas Neuem: ' + TY()[k].name + ' ab ' + eur(Math.round(TY()[k].cost * 0.52)) + '?', go: ['Bauen öffnen', () => C.open('build')] }; },
  ];
  function begin() {
    step = C.store.get(key()); if (step === null) step = !C.S.me.starter && (C.mine().length > 2 || C.S.me.goal && C.S.me.goal.nr > 2 || !C.S.me.goal) ? STEPS.length : 0; step = +step || 0;
  }
  const to = (n) => { step = n; open = true; C.store.set(key(), n); if (n >= STEPS.length) last = Date.now(); };
  /** Wird bei jeder Aktualisierung gerufen und liefert, was gerade in der Sprechblase steht. */
  function pick() {
    if (off) return null; if (step === null) begin();
    while (step < STEPS.length && STEPS[step].done && STEPS[step].done()) to(step + 1);
    if (step < STEPS.length) return C.placing && !C.S.me.starter ? null : Object.assign({ k: 'schritt' + step, nr: step }, STEPS[step], { text: STEPS[step].text(), hint: typeof STEPS[step].hint === 'function' ? STEPS[step].hint() : STEPS[step].hint });
    if (C.placing) return null; const now = Date.now(), l = TIPS.map((f) => f()).filter((t) => t && !((slept.get(t.k) || 0) > now));
    if (shown) { const t = l.find((x) => x.k === shown.k); if (t) return t; last = now; return null; }
    if (now - last < QUIET) return null; return l.find((t) => !t.rare || now - last > SNOOZE) || null;
  }
  function render(ctx) {
    C = ctx; const el = C.el, t = pick(); shown = t; el.hidden = !t; document.body.dataset.hint = (t && t.hint) || ''; document.body.classList.toggle('mia', !!t); if (!t) return;
    const teach = t.nr !== undefined; el.classList.toggle('small', !open);
    C.paint(el, '<button type="button" class="me" data-do="mia" data-v="face" aria-label="Mia ' + (open ? 'einklappen' : 'ausklappen') + '">' + C.face(FACE) + '</button>' + (open ? '<div class="say"><b>Mia' + (teach ? '<small>Schritt ' + (t.nr + 1) + ' von ' + STEPS.length + '</small>' : '<small>deine Assistentin</small>') + '</b><p>' + C.esc(t.text) + '</p><div class="wrap">' + (t.go ? '<button type="button" class="go" data-do="mia" data-v="go">' + t.go[0] + '</button>' : '') + (teach ? (t.next ? '<button type="button" class="' + (t.go ? 'quiet' : 'go') + '" data-do="mia" data-v="next">' + t.next + '</button>' : '') + (t.nr < STEPS.length - 1 ? '<button type="button" class="quiet" data-do="mia" data-v="skip">Kenne ich schon</button>' : '') : '<button type="button" class="quiet" data-do="mia" data-v="later">Später</button>') + '</div></div>' : ''), t.k + open);
  }
  function click(v) {
    if (v === 'face') { open = !open; return; } if (!shown) return; const t = shown;
    if (v === 'go') { if (t.nr === undefined) { slept.set(t.k, Date.now() + SNOOZE); last = Date.now(); shown = null; } t.go[1](); }
    if (v === 'next') to(step + 1); if (v === 'skip') to(STEPS.length); if (v === 'later') { slept.set(t.k, Date.now() + SNOOZE * 3); last = Date.now(); shown = null; }
  }
  return { render, click, FACE, get teaching() { return !off && step !== null && step < STEPS.length; }, get on() { return !off; }, set on(v) { off = !v; }, again() { to(0); } };
})();
