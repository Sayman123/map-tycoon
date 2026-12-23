/* Das Firmen-Handy zum Anfassen: Knopf mit Zähler, Anruf, Nachrichten und Schlagzeilen. Die Regeln dazu stehen in phone.js. */
'use strict';
const Handy = (() => {
  const P = Engine.phone, APPS = [['post', 'message-circle', 'Nachrichten'], ['anruf', 'phone', 'Anrufe'], ['news', 'newspaper', 'Schlagzeilen']];
  const LOOK = { fehler: ['triangle-alert', '#c4362c', 'Achtung'], geld: ['coins', '#17744d', 'Bank'], ziel: ['trophy', '#b8790a', 'Erfolg'], rang: ['award', '#b8790a', 'Karriere'], rivale: ['swords', '#5a3aa0', 'Rivalen'], ereignis: ['megaphone', '#c02f78', 'Stadt'], handel: ['handshake', '#2f75b8', 'Tausch'], ok: ['check', '#17907f', 'Firma'], info: ['message-circle', '#2f75b8', 'Firma'] };
  let open = false, app = 'post', seen = 0, rang = '', C = null, last = 0, answer = '';
  const look = (k) => LOOK[/^abz/.test(k) ? 'ziel' : k] || LOOK.info, ago = (t) => { const m = Math.floor((C.S.now - t) / 60000); return m < 1 ? 'jetzt' : m < 60 ? 'vor ' + m + ' min' : 'vor ' + Math.floor(m / 60) + ' h'; };
  /** Kleine Meldungen landen nur im Handy, damit die Karte frei bleibt. */
  const quiet = (kind) => !kind || kind === 'info' || kind === 'ok' || kind === 'geld';
  function screen() {
    const { S, esc, eur, icon, time } = C, c = S.me.call, box = (S.me.inbox || []).slice().reverse(), empty = (i, t) => '<div class="none">' + icon(i) + '<p>' + t + '</p></div>';
    if (app === 'anruf') { if (!c) return answer ? '<div class="none done">' + icon('check') + '<p>' + esc(answer) + '</p></div>' : empty('phone', 'Gerade ruft niemand an. Alle paar Minuten meldet sich jemand mit einem Angebot.'); const K = P.CALLS[c.k], left = Math.max(0, c.until - S.now), poor = c.sum && c.k !== 'kaeufer' && S.me.cash < c.sum; return '<div class="call"><div class="who">' + Faces.svg(c.seed, '') + '</div><b>' + esc(P.name(c)) + '</b><small>' + esc(c.role) + '</small><p>' + esc(c.text) + '</p><i class="drive"><u style="width:' + (left / P.RING * 100).toFixed(0) + '%"></u></i><small>Legt in ' + time(left) + ' auf</small>' + (poor ? '<small class="bad">Dafür fehlen dir ' + eur(Math.ceil(c.sum - S.me.cash)) + '.</small>' : '') + '<div class="two"><button type="button" class="no" data-do="handyAnswer" data-id="' + c.id + '">' + icon('phone-off') + K.no + '</button><button type="button" class="yes" data-do="handyAnswer" data-id="' + c.id + '" data-yes="1"' + (poor ? ' disabled' : '') + '>' + icon('phone') + K.yes + '</button></div></div>'; }
    if (app === 'news') { const l = (S.paper || []).slice().reverse(); return l.length ? '<div class="paper"><header><b>Morgenrot</b><small>Neues aus aller Welt</small></header>' + l.map((x, i) => '<article class="' + (i ? '' : 'top') + '">' + icon(x.icon) + '<span><b>' + esc(x.head) + '</b><small>' + ago(x.t) + '</small></span></article>').join('') + '</div>' : empty('newspaper', 'Die erste Ausgabe erscheint gleich.'); }
    return box.length ? box.map((m) => { const [i, col, from] = look(m.kind); return '<article class="msg' + (m.t > last ? ' new' : '') + '"><i style="background:' + col + '">' + icon(i) + '</i><span><small>' + from + '<em>' + ago(m.t) + '</em></small>' + esc(m.text) + '</span></article>'; }).join('') : empty('message-circle', 'Noch keine Nachrichten.');
  }
  function render(ctx) {
    C = ctx; const { S, paint, icon, $ } = C, fab = $('phoneBtn'), el = $('phone'), hide = !S || !!S.me.starter; fab.hidden = hide; if (hide) { el.hidden = true; return; }
    const c = S.me.call, box = S.me.inbox || [], top = box.length ? box[box.length - 1].t : 0; if (!seen) seen = +C.store.get('handy') || 0; if (seen > S.now) seen = 0; if (open && app === 'post' && top > seen) { seen = top; C.store.set('handy', seen); }
    const n = box.filter((m) => m.t > seen).length; if (c && rang !== c.id) { rang = c.id; answer = ''; if (!open) Sound.play('hinweis', 0.6); }
    fab.className = (open ? 'on' : '') + (c && !open ? ' ring' : ''); paint(fab, icon(c ? 'phone' : 'smartphone') + (c || n ? '<em>' + (c ? '!' : n > 9 ? '9+' : n) + '</em>' : '') + (c && !open ? '<span><b>' + C.esc(P.name(c)) + '</b><small>' + C.esc(c.role) + ' ruft an</small></span>' : ''), 'fab');
    fab.setAttribute('aria-label', c ? 'Firmen-Handy, jemand ruft an' : 'Firmen-Handy' + (n ? ', ' + n + ' neue Nachrichten' : '')); el.hidden = !open; document.body.classList.toggle('talk', open); if (!open) return; el.style.setProperty('--c', S.me.color);
    paint(el, '<div class="glass"><div class="status"><b>' + C.clock() + '</b><i></i><span>' + icon('wifi') + icon('battery-full') + '</span></div><h2>' + APPS.find((a) => a[0] === app)[2] + '<button type="button" data-do="handy" aria-label="Handy weglegen">' + icon('x') + '</button></h2><div class="feed">' + screen() + '</div><nav>' + APPS.map(([k, i, t]) => '<button type="button" data-do="handyApp" data-v="' + k + '" aria-pressed="' + (k === app) + '">' + icon(i) + '<small>' + t + '</small>' + (k === 'anruf' && c ? '<em>1</em>' : k === 'post' && n ? '<em>' + n + '</em>' : '') + '</button>').join('') + '</nav></div>', 'handy' + app);
  }
  function toggle(v) { open = v === undefined ? !open : v; if (open) { app = C.S.me.call ? 'anruf' : 'post'; last = seen; } answer = ''; render(C); }
  function show(k) { app = k; answer = ''; if (k === 'post') last = seen; render(C); }
  async function reply(d) { const r = await C.act('answer', { id: d.id, yes: d.yes === '1' }); if (r.ok) { answer = r.text; if (d.yes === '1') Sound.play('kasse', 0.7); render(C); } }
  return { render, toggle, show, reply, quiet, get open() { return open; } };
})();
