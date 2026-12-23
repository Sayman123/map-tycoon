/* Bewegung in der Oberfläche: rollender Kontostand, gleitende Auswahl, Kippen und Glanz unter der Maus. Alles nur Optik. */
'use strict';
const Fx = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)'), $ = (id) => document.getElementById(id);
  let on = true, shown = null, goal = 0, from = 0, t0 = 0, raf = 0;
  const live = () => on && !still.matches && !document.hidden;
  function set(v) { on = v; document.body.classList.toggle('calm', !v); }

  /** Der Kontostand rollt in einer halben Sekunde zum neuen Wert. */
  function money(el, value, text) {
    if (shown === null || !live()) { shown = goal = value; cancelAnimationFrame(raf); raf = 0; el.textContent = text(value); return; }
    if (value === goal) return;
    from = shown; goal = value; t0 = performance.now(); if (raf) return;
    const step = (now) => { const k = Math.min(1, Math.max(0, now - t0) / 500), e = 1 - (1 - k) ** 3; shown = k < 1 ? Math.round(from + (goal - from) * e) : goal; el.textContent = text(shown); raf = k < 1 ? requestAnimationFrame(step) : 0; };
    raf = requestAnimationFrame(step);
  }
  /** Kleiner Zettel unter dem Kontostand: Was hat das gerade gekostet oder gebracht? */
  function paid(n, text) {
    if (Math.abs(n) < 1 || !live()) return; const box = $('cash').parentNode, d = document.createElement('em'); d.className = 'paid ' + (n > 0 ? 'plus' : 'minus'); d.textContent = text;
    box.querySelectorAll('.paid').forEach((x) => x.remove()); box.append(d); setTimeout(() => d.remove(), 1700);
    if (n > 0) { box.classList.remove('glad'); void box.offsetWidth; box.classList.add('glad'); }
  }
  /** Neuer Inhalt fährt gestaffelt hinein. Beim Wechsel eines Reiters bewegt sich nur, was darunter liegt. */
  const timers = new Map();
  function enter(el, whole) {
    if (!live()) return; el.classList.remove('enter', 'swap'); void el.offsetWidth; el.classList.add(whole ? 'enter' : 'swap');
    clearTimeout(timers.get(el)); timers.set(el, setTimeout(() => el.classList.remove('enter', 'swap'), 800));
  }
  /** Die Markierung gleitet vom alten zum neuen Knopf. */
  function glide(b) {
    const group = b.closest('.seg, .tabs, #bar, #phone nav'); if (!group) return; const old = group.querySelector('[aria-pressed=true], [aria-selected=true]'), root = b.closest('#bar, #panel, #phone'); if (!root) return;
    for (const id of ['bar', 'panel', 'phone']) $(id).style.removeProperty('--dx'), $(id).style.removeProperty('--dy'), $(id).style.removeProperty('--sw');
    if (!old || old === b) return; const a = old.getBoundingClientRect(), c = b.getBoundingClientRect(); if (!c.width) return;
    root.style.setProperty('--dx', (a.left - c.left).toFixed(1) + 'px'); root.style.setProperty('--dy', (a.top - c.top).toFixed(1) + 'px'); root.style.setProperty('--sw', (a.width / c.width).toFixed(3));
    setTimeout(() => { for (const k of ['--dx', '--dy', '--sw']) root.style.removeProperty(k); }, 450);
  }
  function ripple(b, x, y) {
    const r = b.getBoundingClientRect(), s = document.createElement('span'), d = Math.hypot(r.width, r.height) * 2; s.className = 'ripple';
    s.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + getComputedStyle(b).borderRadius + ';--x:' + (x - r.left) + 'px;--y:' + (y - r.top) + 'px;--d:' + d + 'px';
    s.append(document.createElement('i')); document.body.append(s); setTimeout(() => s.remove(), 520);
  }
  document.addEventListener('pointerdown', (e) => { const b = live() && e.button === 0 && e.target.closest('button'); if (b && !b.disabled && b.matches('.go, #bar button, .choice button, .decor button, #phone .two button')) ripple(b, e.clientX, e.clientY); });
  document.addEventListener('click', (e) => { const b = live() && e.target.closest('button'); if (b) glide(b); }, true);

  /** Kacheln neigen sich zur Maus und spiegeln dabei etwas Licht. Es bewegt sich immer nur eine. */
  let tile = null, ask = 0, px = 0, py = 0;
  const drop = () => { if (tile) { tile.classList.remove('tilt'); for (const k of ['--rx', '--ry', '--mx', '--my']) tile.style.removeProperty(k); tile = null; } };
  function tilt() {
    ask = 0; if (!tile || !tile.isConnected) return drop(); const r = tile.getBoundingClientRect(), x = (px - r.left) / r.width, y = (py - r.top) / r.height;
    tile.style.setProperty('--ry', ((x - 0.5) * 14).toFixed(1) + 'deg'); tile.style.setProperty('--rx', ((0.5 - y) * 14).toFixed(1) + 'deg'); tile.style.setProperty('--mx', (x * 100).toFixed(0) + '%'); tile.style.setProperty('--my', (y * 100).toFixed(0) + '%'); tile.classList.add('tilt');
  }
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !live()) return; const t = e.target.closest && e.target.closest('.decor button, .choice button, .decor.cars > div'); if (t !== tile) { drop(); tile = t; }
    if (!t) return; px = e.clientX; py = e.clientY; if (!ask) ask = requestAnimationFrame(tilt);
  }, { passive: true });
  document.addEventListener('pointerleave', drop);
  return { get on() { return on; }, get tile() { return tile; }, set, money, paid, enter };
})();
