/* Töne und Musik. Alles wird im Browser erzeugt, es gibt keine Tondateien.
   Startet erst nach dem ersten Klick, weil Browser vorher keinen Ton erlauben. */
'use strict';
const Sound = (() => {
  let ctx = null, out, fx, air, tune, echo, cars, rain, scene = null, timer = 0, chirp = 0, beat = 0, next = 0, on = true, music = true, volume = 0.6; const last = {};
  const rnd = (a, b) => a + Math.random() * (b - a), any = (l) => l[Math.floor(Math.random() * l.length)], hz = (n) => 440 * 2 ** ((n - 69) / 12);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  /** Ein Ton mit weichem Anfang und Ausklang. */
  function tone(f, t, len, vol, type, to, glide) {
    const o = ctx.createOscillator(), g = gain(0, to || fx); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); o.start(t); o.stop(t + len + 0.05);
  }
  /** Weicher, langer Klang für die Musik. */
  function pad(f, t, len, vol) { const o = ctx.createOscillator(), p = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = gain(0, tune); o.type = 'triangle'; p.type = 'sine'; o.frequency.value = f; p.frequency.value = f * 1.004; l.type = 'lowpass'; l.frequency.value = 900; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.35); g.gain.linearRampToValueAtTime(0, t + len * 1.15); for (const x of [o, p]) { x.connect(l); x.start(t); x.stop(t + len * 1.2); } l.connect(g); }
  let grain; const noise = () => { if (grain) return grain; grain = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = grain.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + 0.04 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 4; } const k = 4000; for (let i = 0; i < k; i++) d[d.length - k + i] = d[d.length - k + i] * (1 - i / k) + d[i] * (i / k); return grain; };
  function hiss(t, len, vol, f, q) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = gain(0, fx); s.buffer = noise(); s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q || 1; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); s.start(t, Math.random() * 3); s.stop(t + len); }
  const loop = (type, f, to) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = gain(0, to); s.buffer = noise(); s.loop = true; b.type = type; b.frequency.value = f; s.connect(b); b.connect(g); s.start(); return g; };

  let touched = false;
  const FX = {
    kasse(t, v) { hiss(t, 0.05, 0.9 * v, 2600, 2); for (const [n, d] of [[88, 0.06], [93, 0.12]]) { tone(hz(n), t + d, 0.5, 0.16 * v, 'triangle'); tone(hz(n + 12), t + d, 0.28, 0.05 * v); } },
    bau(t, v) { for (let i = 0; i < 3; i++) { hiss(t + i * 0.13, 0.09, 1.1 * v, 900 + i * 200, 1.5); tone(170 + i * 25, t + i * 0.13, 0.14, 0.22 * v, 'triangle', fx, 90); } [72, 76, 79].forEach((n, i) => tone(hz(n), t + 0.42 + i * 0.07, 0.5, 0.1 * v, 'triangle')); },
    ziel(t, v) { [76, 81, 84].forEach((n, i) => tone(hz(n), t + i * 0.09, 0.6, 0.11 * v, 'triangle')); },
    rang(t, v) { [[67, 0], [72, 0.15], [76, 0.3], [79, 0.45], [84, 0.68]].forEach(([n, d], i) => { const l = i === 4 ? 1.6 : 0.4; tone(hz(n), t + d, l, 0.13 * v, 'sawtooth', echo); tone(hz(n - 12), t + d, l, 0.12 * v, 'triangle'); }); [72, 76, 79].forEach((n) => tone(hz(n), t + 0.68, 1.8, 0.07 * v, 'triangle')); },
    fehler(t, v) { tone(196, t, 0.16, 0.13 * v, 'triangle'); tone(147, t + 0.12, 0.24, 0.13 * v, 'triangle'); },
    hinweis(t, v) { tone(hz(79), t, 0.3, 0.1 * v, 'triangle'); tone(hz(74), t + 0.13, 0.4, 0.1 * v, 'triangle'); },
    klick(t, v) { tone(720, t, 0.05, 0.05 * v, 'triangle', fx, 520); },
    horn(t, v) { for (const f of [98, 123.5]) { const o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = gain(0, air); o.type = 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 420; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * v, t + 0.25); g.gain.setValueAtTime(0.12 * v, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 2.2); o.connect(l); l.connect(g); o.start(t); o.stop(t + 2.3); } },
  };
  /** Spielt einen Ton. Gleiche Töne kommen nicht dicht hintereinander. */
  function play(k, vol, gap) { if (!ctx || !on || document.hidden || ctx.state !== 'running') return; const t = ctx.currentTime; if (t - (last[k] === undefined ? -99 : last[k]) < (gap === undefined ? 0.25 : gap)) return; last[k] = t; FX[k](t + 0.01, vol || 1); }

  // ---------- Musik: ruhige Akkorde mit einer Melodie, die immer neu entsteht ----------
  const CHORDS = [[48, 55, 64, 67], [45, 52, 60, 64], [41, 53, 57, 60], [43, 50, 59, 62], [48, 52, 59, 67], [40, 52, 55, 59], [41, 48, 57, 64], [43, 55, 60, 62]], SCALE = [72, 74, 76, 79, 81, 84, 86, 88], STEP = 60 / 74 / 2; let note = 3, rest = 0;
  function compose() {
    if (!music || ctx.state !== 'running') { next = 0; return; } if (next < ctx.currentTime) next = ctx.currentTime + 0.1;
    while (next < ctx.currentTime + 0.7) {
      const s = beat % 8, bar = Math.floor(beat / 8), c = CHORDS[bar % 8]; if (!s) { for (const n of c.slice(1)) pad(hz(n), next, STEP * 8, 0.035); if (Math.floor(bar / 8) % 4 === 3) rest = 8; }
      if (s === 0 || s === 5) tone(hz(c[0]), next, 0.9, 0.11, 'triangle', tune); if (s % 2 === 1 || s === 4) tone(hz(c[1 + (beat * 5) % 3] + 12), next, 0.5, 0.028, 'triangle', tune);
      if (rest > 0) rest--; else if (Math.random() < (s % 2 ? 0.28 : 0.55)) { note = Math.max(0, Math.min(7, note + any([-2, -1, -1, 1, 1, 2]))); const n = SCALE[note], near = c.some((x) => (x - n) % 12 === 0) || s % 2 ? n : 12 * Math.floor(n / 12) + any(c.slice(1)) % 12; tone(hz(near), next, 1.1, 0.055, 'sine', echo); if (Math.random() < 0.12) rest = 4; }
      next += STEP; beat++;
    }
  }

  // ---------- Umgebung ----------
  function around() {
    const s = scene ? scene() : { near: 0 }, t = ctx.currentTime, close = on ? s.near : 0; cars.gain.setTargetAtTime(close * 0.5 * (s.busy || 0), t, 0.8); rain.gain.setTargetAtTime(close * 0.5 * (s.rain || 0), t, 1.2);
    if (close > 0.3 && s.day && !s.rain && t > chirp && !document.hidden) { chirp = t + rnd(2.5, 9); const f = rnd(2300, 3800), n = Math.floor(rnd(2, 6)); for (let i = 0; i < n; i++) tone(f * rnd(0.92, 1.12), t + 0.05 + i * rnd(0.09, 0.16), 0.09, 0.02 * close, 'sine', air, f * rnd(1.05, 1.35)); }
    if (close > 0.3 && s.port) play('horn', close, 55);
  }
  function begin() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C || (!on && !music)) return;
    try { ctx = new C(); } catch (e) { return; } const soft = ctx.createDynamicsCompressor(); soft.connect(ctx.destination); out = gain(volume, soft); fx = gain(0.8, out); air = gain(0.7, out); tune = gain(0.75, out);
    const d = ctx.createDelay(1), f = gain(0.32, d); d.delayTime.value = STEP * 1.5; echo = gain(1, tune); echo.connect(d); d.connect(f); d.connect(tune); cars = loop('lowpass', 260, air); rain = loop('highpass', 1800, air);
    timer = setInterval(() => { if (document.hidden) return; compose(); around(); }, 250);
  }
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = true; begin(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  return { play, get ready() { return !!ctx && ctx.state === 'running'; }, get on() { return on; }, set on(v) { on = v; if (touched) begin(); }, get music() { return music; }, set music(v) { music = v; if (touched) begin(); }, get volume() { return volume; }, set volume(v) { volume = v; if (ctx) out.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }, set scene(f) { scene = f; }, get out() { return out; }, get ctx() { return ctx; } };
})();
