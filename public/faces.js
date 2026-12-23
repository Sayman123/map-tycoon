/* Gesichter: kleine gezeichnete Porträts für Mitarbeiter. Gleiche Kennung, gleiches Gesicht. */
'use strict';
const Faces = (() => {
  const SKIN = ['#f6d3b5', '#eebf98', '#d99e72', '#b97a50', '#8d5a3a', '#6b422b'], HAIR = ['#2a211d', '#4a2f20', '#7b4a27', '#b5793a', '#e0b566', '#9c3b22', '#8b8f94', '#1d2a4a'], TOP = ['#2f6fb3', '#d3572f', '#2f8f63', '#8a55b0', '#e2a52a', '#c9476f', '#28808c', '#566270'], BACK = ['#cfe6f2', '#fde3c8', '#d9ecd5', '#e6dcf3', '#fbe9b4', '#f8d6dd'];
  const num = (s, n) => { let h = 2166136261; for (const c of n + String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ h >>> 13) >>> 0; }, of = (l, s, n) => l[num(s, n) % l.length], dark = (c, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // Frisuren: hinter dem Kopf, vor dem Kopf
  const STYLES = [
    ['', 'M19 30c-2-13 5-19 13-19s15 6 13 19c-1-6-4-9-7-10-4 2-10 2-14 0-3 2-4 5-5 10z'],
    ['M17 27c0-11 6-17 15-17s15 6 15 17v14c0 4-4 5-6 4V30H23v15c-2 1-6 0-6-4z', 'M19 30c-1-11 5-18 13-18s14 7 13 18c-3-2-5-5-6-8-5 4-13 4-17 3-1 2-2 4-3 5z'],
    ['M16 27c-3-8 2-15 8-16 5-4 13-3 16 1 7 1 11 8 8 16 1 5-2 9-6 9H22c-4 0-7-5-6-10z', 'M20 27c0-9 5-13 12-13s12 4 12 13c-3-4-6-6-12-6s-9 2-12 6z'],
    ['', 'M19 28c-2-12 4-17 12-17 3-2 12 0 14 6 1 3 1 7 0 11-1-4-2-6-4-8-6 1-14 0-17-3-2 3-4 6-5 11z'],
    ['M39 10c5-3 10 1 9 6s-6 5-8 3z', 'M19 29c-2-12 4-18 13-18s15 6 13 18c-2-7-6-11-13-11s-11 4-13 11z'],
    ['M17 28c-1-12 6-18 15-18s16 6 15 18c0 7 3 10 1 15-3 3-8 2-9-1H25c-1 3-6 4-9 1-2-5 1-8 1-15z', 'M19 30c-1-11 3-17 10-18-1 6 6 11 16 13-1-9-6-13-13-14 8-1 15 6 13 19-9-1-17-5-19-11-3 3-5 6-7 11z'],
    ['', 'M20 25c0-8 5-12 12-12s12 4 12 12c-2-3-4-5-6-5H26c-2 0-4 2-6 5z'],
  ];
  const kept = new Map();
  function svg(id, color) {
    const key = id + (color || ''); if (kept.has(key)) return kept.get(key); const skin = of(SKIN, id, 'h'), hair = of(HAIR, id, 'f'), top = color || of(TOP, id, 't'), st = STYLES[num(id, 's') % STYLES.length], n = num(id, 'x'), shade = dark(skin, 0.86), beard = n % 9 === 0 && !st[0], brow = dark(hair, 0.85);
    const s = '<svg class="face" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="' + of(BACK, id, 'b') + '"/>' + (st[0] ? '<path d="' + st[0] + '" fill="' + dark(hair, 0.85) + '"/>' : '') +
      '<path d="M8 66c0-13 10-18 24-18s24 5 24 18z" fill="' + top + '"/><path d="M26 40h12v9c0 4-12 4-12 0z" fill="' + shade + '"/><path d="M25 48.500c3 4.5 11 4.5 14 0l3 1.200c-3 7-17 7-20 0z" fill="' + dark(top, 0.82) + '"/>' +
      '<ellipse cx="19.5" cy="31" rx="2.6" ry="3.4" fill="' + shade + '"/><ellipse cx="44.5" cy="31" rx="2.6" ry="3.4" fill="' + shade + '"/><path d="M20 27c0-9 5-14 12-14s12 5 12 14c0 9-5 16-12 16s-12-7-12-16z" fill="' + skin + '"/>' + (beard ? '<path d="M20.3 31c1 8 5 13.5 11.7 13.500S42.7 39 43.7 31c-2 4-4 4.5-6 4-3-1-8-1-11 0-2 .5-5-.5-6.4-4z" fill="' + hair + '"/>' : '') +
      '<circle cx="26.8" cy="30" r="1.7" fill="#22262b"/><circle cx="37.2" cy="30" r="1.7" fill="#22262b"/><circle cx="27.4" cy="29.4" r=".55" fill="#fff"/><circle cx="37.8" cy="29.4" r=".55" fill="#fff"/><path d="M24 26.200q2.8-1.7 5.3-.3M34.7 25.900q2.5-1.4 5.3.3" stroke="' + brow + '" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M31.6 31.500q-1.3 2.7.7 2.9" stroke="' + shade + '" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
      '<path d="M27.8 37.200q4.2 3.6 8.4 0" stroke="' + (beard ? '#fff' : '#a34b3d') + '" stroke-width="1.7" fill="none" stroke-linecap="round"/><circle cx="24" cy="34.5" r="2" fill="#e8755f" opacity=".22"/><circle cx="40" cy="34.5" r="2" fill="#e8755f" opacity=".22"/><path d="' + st[1] + '" fill="' + hair + '"/>' +
      (n % 5 === 1 ? '<g fill="none" stroke="#2b3138" stroke-width="1.3"><circle cx="26.8" cy="30" r="4"/><circle cx="37.2" cy="30" r="4"/><path d="M30.8 29.500q1.2-.8 2.4 0"/></g>' : '') + '</svg>'; if (kept.size > 400) kept.clear(); kept.set(key, s); return s;
  }
  return { svg };
})();
