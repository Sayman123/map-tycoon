/* Diagramme als SVG: Linien, Säulen und Balken. Beim Drüberfahren zeigt ein Fähnchen die genauen Werte. */
'use strict';
const Charts = (() => {
  const W = 340, H = 132, L = 46, R = 8, T = 10, B = 20, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** Kurz geschrieben, damit die Achse schmal bleibt. */
  const brief = (n) => { const a = Math.abs(n), f = (x, u) => x.toLocaleString('de-DE', { maximumFractionDigits: x < 100 && x % 1 ? 1 : 0 }) + u; return (n < 0 ? '−' : '') + (a >= 1e9 ? f(a / 1e9, ' Mrd') : a >= 1e6 ? f(a / 1e6, ' Mio') : a >= 1e4 ? f(a / 1e3, ' Tsd') : f(a, '')); };
  /** Drei bis fünf runde Werte für die Achse. */
  function ticks(lo, hi) {
    if (hi - lo < 1) hi = lo + 1; const raw = (hi - lo) / 3, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw), l = [];
    for (let v = Math.floor(lo / s) * s; v < hi + s * 0.999; v += s) l.push(+v.toPrecision(12)); return l;
  }
  const frame = (tk, Y, labels) => tk.map((v) => '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="' + (v === 0 ? 'zero' : 'grid') + '"/><text x="' + (L - 7) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + brief(v) + '</text>').join('') + labels.map(([x, t, a]) => '<text x="' + x.toFixed(1) + '" y="' + (H - 4) + '" text-anchor="' + a + '">' + esc(t) + '</text>').join('');
  const legend = (s) => (s.length > 1 ? '<p class="keys">' + s.map((x) => '<span><i style="background:' + x.color + '"></i>' + esc(x.name) + '</span>').join('') + '</p>' : '');
  const box = (svg, s, names, xs, unit, label) => legend(s) + '<div class="plot" tabindex="0" data-p="' + esc(JSON.stringify({ n: s.map((x) => [x.name, x.color, x.v]), l: names, x: xs.map((x) => +(x / W * 100).toFixed(2)), u: unit })) + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">' + svg + '</svg></div>';
  /** s: [{ name, color, v: [Zahlen] }], names: Beschriftung je Punkt, ends: Text links und rechts unter der Achse. */
  function line(s, names, ends, o) {
    const all = s.flatMap((x) => x.v), n = names.length, lo = o && o.zero ? Math.min(0, ...all) : Math.min(...all), hi = Math.max(...all), tk = ticks(lo, hi), a = tk[0], b = tk[tk.length - 1], X = (i) => L + (n > 1 ? i / (n - 1) : 1) * (W - L - R - 5), Y = (v) => T + (1 - (v - a) / (b - a)) * (H - T - B);
    const body = s.map((x) => { const p = x.v.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('L'); return (s.length === 1 ? '<path d="M' + p + 'L' + X(n - 1).toFixed(1) + ',' + Y(a) + 'L' + X(0) + ',' + Y(a) + 'Z" fill="' + x.color + '" opacity=".1"/>' : '') + '<path d="M' + p + '" fill="none" stroke="' + x.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(x.v[n - 1]).toFixed(1) + '" r="4" fill="' + x.color + '" stroke="#fff" stroke-width="2"/>'; }).join('');
    return box(frame(tk, Y, [[L, ends[0], 'start'], [W - R, ends[1], 'end']]) + body, s, names, names.map((_, i) => X(i)), (o && o.unit) || '', (o && o.label) || '');
  }
  const cap = (x, y, w, h) => { const r = Math.min(4, w / 2, h); return 'M' + x.toFixed(1) + ',' + (y + h).toFixed(1) + 'V' + (y + r).toFixed(1) + 'q0,-' + r + ' ' + r + ',-' + r + 'h' + (w - 2 * r).toFixed(1) + 'q' + r + ',0 ' + r + ',' + r + 'V' + (y + h).toFixed(1) + 'Z'; };
  /** Säulen nebeneinander, je Spieltag eine Gruppe. */
  function columns(s, names, o) {
    const n = names.length, tk = ticks(0, Math.max(...s.flatMap((x) => x.v))), b = tk[tk.length - 1], Y = (v) => T + (1 - v / b) * (H - T - B), step = (W - L - R) / n, w = Math.min(18, (step - 6 - 2 * (s.length - 1)) / s.length), X = (i) => L + step * (i + 0.5), all = w * s.length + 2 * (s.length - 1);
    const body = s.map((x, k) => x.v.map((v, i) => (v > 0 ? '<path d="' + cap(X(i) - all / 2 + k * (w + 2), Y(v), w, Y(0) - Y(v)) + '" fill="' + x.color + '"/>' : '')).join('')).join(''), every = Math.ceil(n / 5);
    return box(frame(tk, Y, names.map((t, i) => [X(i), t, 'middle']).filter((_, i) => (n - 1 - i) % every === 0)) + body, s, names, names.map((_, i) => X(i)), (o && o.unit) || '', (o && o.label) || '');
  }
  /** Balken mit Namen darüber. rows: [{ name, v, text, color, attr }]. Verluste zeigen nach links. */
  function bars(rows) {
    const lo = Math.min(0, ...rows.map((r) => r.v)), hi = Math.max(0, ...rows.map((r) => r.v)), span = hi - lo || 1, z = -lo / span * 100;
    return '<div class="bars">' + rows.map((r) => { const w = Math.abs(r.v) / span * 100, tag = r.attr ? 'button type="button" ' + r.attr : 'div'; return '<' + tag + ' class="bar"><span>' + (r.icon || '') + esc(r.name) + '</span><b class="num">' + esc(r.text) + '</b><i class="lane">' + (lo < 0 ? '<s style="left:' + z.toFixed(1) + '%"></s>' : '') + '<u class="' + (r.v < 0 ? 'neg' : '') + '" style="left:' + (r.v < 0 ? z - w : z).toFixed(1) + '%;width:' + Math.max(0.6, w).toFixed(1) + '%;background:' + r.color + '"></u></i></' + tag.split(' ')[0] + '>'; }).join('') + '</div>';
  }

  // ---------- Fähnchen ----------
  // Es liegt außerhalb des Diagramms, damit es beim Aktualisieren der Zahlen stehen bleibt.
  let tip, rule, at = null;
  function show(el, k) {
    const p = JSON.parse(el.dataset.p), q = el.getBoundingClientRect(); let i = 0; for (let j = 1; j < p.x.length; j++) if (Math.abs(p.x[j] - k) < Math.abs(p.x[i] - k)) i = j;
    if (!tip) { tip = document.createElement('div'); tip.id = 'plotTip'; tip.setAttribute('role', 'status'); rule = document.createElement('i'); rule.id = 'plotRule'; document.body.append(rule, tip); }
    tip.innerHTML = '<small>' + esc(p.l[i]) + '</small>' + p.n.map(([n, c, v]) => '<span><i style="background:' + c + '"></i>' + esc(n) + '<b>' + v[i].toLocaleString('de-DE', { maximumFractionDigits: 0 }) + esc(p.u) + '</b></span>').join('');
    tip.hidden = rule.hidden = false; const x = q.left + q.width * p.x[i] / 100, w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 12 + w > innerWidth - 8 ? x - w - 12 : x + 12)) + 'px'; tip.style.top = Math.max(8, q.top - 6) + 'px';
    rule.style.cssText = 'left:' + x + 'px;top:' + (q.top + q.height * T / H) + 'px;height:' + q.height * (H - T - B) / H + 'px'; at = { el, i };
  }
  const hide = () => { if (at) { at = null; tip.hidden = rule.hidden = true; } };
  addEventListener('pointermove', (e) => { const el = e.target.closest && e.target.closest('.plot'); if (!el) return hide(); const q = el.getBoundingClientRect(); show(el, (e.clientX - q.left) / q.width * 100); });
  addEventListener('scroll', hide, true); addEventListener('click', (e) => { if (!e.target.closest('.plot')) hide(); }); addEventListener('focusout', hide);
  addEventListener('keydown', (e) => { const el = document.activeElement, d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d || !el || !el.classList.contains('plot')) return; e.preventDefault(); const x = JSON.parse(el.dataset.p).x; show(el, x[Math.max(0, Math.min(x.length - 1, at && at.el === el ? at.i + d : x.length - 1))]); });
  return { line, columns, bars, brief };
})();
