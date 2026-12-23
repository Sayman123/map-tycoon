/* Leben auf der Karte: eigene 3D-Modelle (Eiswagen, Windräder, Panels, Ladenfronten),
   Fußgänger auf echten Straßen, Kunden, die in Läden gehen, und ein paar Autos.
   Rechnet in Metern um einen Ankerpunkt: x = Osten, y = Norden, z = oben. */
'use strict';
const Life = (() => {
  const E = Engine, R = 450, MINZ = 14, PEOPLEZ = 15.3, TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a), any = (l) => l[Math.floor(Math.random() * l.length)];

  // ---------- Modellbaukasten ----------
  const hex = (c) => (c === 'T' ? [-1, -1, -1] : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
  class Mesh {
    constructor(pivot) { this.v = []; this.pivot = pivot || 0; this.part = 0; this.tf = null; }
    tri(a, b, c, n, col) {
      for (const [p, q] of [[a, n[0]], [b, n[1]], [c, n[2]]]) { const P = this.tf ? this.tf(p) : p, O = this.tf ? this.tf([0, 0, 0]) : [0, 0, 0], N = this.tf ? this.tf(q).map((x, i) => x - O[i]) : q; this.v.push(...P, ...N, ...col, this.part); }
    }
    quad(a, b, c, d, n, col) { const m = Array.isArray(n[0]) ? n : [n, n, n, n]; this.tri(a, b, c, [m[0], m[1], m[2]], col); this.tri(a, c, d, [m[0], m[2], m[3]], col); }
    box(x, y, z, w, d, h, color) {
      const c = hex(color), X = [x - w / 2, x + w / 2], Y = [y - d / 2, y + d / 2], Z = [z, z + h], p = (i, j, k) => [X[i], Y[j], Z[k]];
      this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), [0, -1, 0], c); this.quad(p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), [0, 1, 0], c);
      this.quad(p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), [-1, 0, 0], c); this.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), [1, 0, 0], c);
      this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), [0, 0, 1], c); return this;
    }
    /** Rundkörper entlang einer Achse. colors: eine Farbe oder abwechselnd mehrere. */
    cyl(axis, x, y, z, r1, r2, len, colors, n = 16) {
      const list = [].concat(colors).map(hex), at = (a, r, h) => { const u = Math.cos(a) * r, v = Math.sin(a) * r; return axis === 'x' ? [x + h, y + u, z + v] : axis === 'y' ? [x + u, y + h, z + v] : [x + u, y + v, z + h]; };
      const o = at(0, 0, 0), dir = (a) => at(a, 1, (r1 - r2) / len).map((q, i) => q - o[i]), up = at(0, 0, 1).map((q, i) => q - o[i]);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, b = (i + 1) / n * TAU, c = list[i % list.length];
        this.quad(at(a, r1, 0), at(b, r1, 0), at(b, r2, len), at(a, r2, len), [dir(a), dir(b), dir(b), dir(a)], c);
        if (r2 > 0.01) this.tri(at(0, 0, len), at(a, r2, len), at(b, r2, len), [up, up, up], c);
        if (r1 > 0.01) this.tri(at(0, 0, 0), at(a, r1, 0), at(b, r1, 0), [up, up, up].map((q) => q.map((w) => -w)), c);
      }
      return this;
    }
    ball(x, y, z, r, color, n = 12, flat = 1) {
      const c = hex(color), p = (i, j) => { const a = i / n * TAU, b = (j / (n / 2) - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]; }, s = (q) => [x + q[0] * r, y + q[1] * r, z + q[2] * r * flat];
      for (let i = 0; i < n; i++) for (let j = 0; j < n / 2; j++) { const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]; this.quad(...q.map(s), q, c); }
      return this;
    }
    tilt(px, pz, angle, f) { const s = Math.sin(angle), c = Math.cos(angle), old = this.tf; this.tf = (p) => [px + (p[0] - px) * c - (p[2] - pz) * s, p[1], pz + (p[0] - px) * s + (p[2] - pz) * c]; f(this); this.tf = old; return this; }
    lean(py, pz, angle, f) { const s = Math.sin(angle), c = Math.cos(angle), old = this.tf; this.tf = (p) => [p[0], py + (p[1] - py) * c - (p[2] - pz) * s, pz + (p[1] - py) * s + (p[2] - pz) * c]; f(this); this.tf = old; return this; }
    as(part, f) { this.part = part; f(this); this.part = 0; return this; }
  }

  function iceTruck() {            // fährt Richtung +y, Verkaufsfenster auf der Seite -x
    const m = new Mesh(), cream = '#fff4e2', pink = '#ff9eb5';
    m.box(0, 0, 0.42, 1.9, 5.3, 0.28, '#4d4249').box(0, 2.78, 0.5, 2.1, 0.16, 0.3, '#dfe5e8').box(0, -2.7, 0.5, 2.1, 0.14, 0.3, '#dfe5e8');
    m.box(0, -0.65, 0.7, 2.2, 3.9, 1.9, cream).box(0, -0.65, 0.7, 2.26, 3.96, 0.55, 'T').box(0, -0.65, 1.25, 2.28, 3.98, 0.09, '#ffffff');
    m.box(0, -0.65, 2.6, 2.4, 4.1, 0.14, pink).box(0, -0.65, 2.74, 2.05, 3.7, 0.12, '#ffffff');
    for (let i = 0; i < 9; i++) m.ball(-1.2, -2.5 + i * 0.46, 2.6, 0.17, i % 2 ? '#ffffff' : pink, 8).ball(1.2, -2.5 + i * 0.46, 2.6, 0.17, i % 2 ? '#ffffff' : pink, 8);
    m.box(0, 1.78, 0.7, 2.12, 1.0, 0.95, 'T').box(0, 2.46, 0.7, 2.0, 0.5, 0.72, 'T').cyl('x', -1, 2.46, 1.38, 0.25, 0.25, 2, 'T', 12);
    m.lean(2.2, 1.6, 0.35, (q) => q.box(0, 2.18, 1.6, 1.9, 0.08, 0.95, '#a9dcec')); m.box(0, 1.55, 1.65, 1.95, 0.7, 0.9, '#a9dcec').box(0, 1.6, 2.52, 2.1, 1.0, 0.12, cream);
    for (const s of [-1, 1]) {
      m.ball(s * 0.72, 2.72, 1.05, 0.19, '#fff3b0', 10).box(s * 1.16, 1.95, 1.6, 0.18, 0.1, 0.26, '#4d4249').ball(s * 0.8, -2.62, 0.95, 0.1, '#e23b2e', 8);
      for (const y of [-1.75, 1.75]) m.cyl('x', s * 0.98 - 0.15, y, 0.43, 0.43, 0.43, 0.3, '#2c2a30', 18).cyl('x', s * 1.0 - (s > 0 ? -0.14 : 0.16), y, 0.43, 0.24, 0.24, 0.04, '#ffffff', 14);
    }
    m.box(-1.12, -0.75, 1.4, 0.05, 2.3, 0.95, '#6b4a3e').box(-1.36, -0.75, 1.3, 0.55, 2.5, 0.09, '#ffffff').box(-1.13, 0.75, 1.35, 0.05, 0.5, 0.95, '#2b3a42').box(-1.16, 0.75, 1.95, 0.03, 0.36, 0.06, pink).box(-1.16, 0.75, 1.75, 0.03, 0.36, 0.06, '#fff').box(-1.16, 0.75, 1.55, 0.03, 0.36, 0.06, '#8ad0b8');
    for (let i = 0; i < 3; i++) m.cyl('z', -1.42, -1.5 + i * 0.28, 1.39, 0.05, 0.1, 0.2, '#e0a458', 8).ball(-1.42, -1.5 + i * 0.28, 1.65, 0.11, ['#ff9eb5', '#fff', '#8ad0b8'][i], 8);
    m.box(-0.98, -0.5, 1.4, 0.2, 0.46, 0.5, '#ffffff').ball(-0.98, -0.5, 2.05, 0.19, '#d9a27c', 10).cyl('z', -0.98, -0.5, 2.15, 0.19, 0.21, 0.16, '#ffffff', 10);
    m.tilt(-1.12, 2.5, 0.38, (q) => { for (let i = 0; i < 8; i++) q.box(-1.7, -1.93 + i * 0.34, 2.46, 1.2, 0.34, 0.05, i % 2 ? '#ffffff' : 'T'); });
    m.cyl('z', 0, -0.65, 2.86, 0.08, 0.6, 1.35, ['#e0a458', '#d2914a'], 16).cyl('z', 0, -0.65, 4.15, 0.66, 0.66, 0.12, '#c98540', 16);
    m.ball(0, -0.65, 4.55, 0.66, '#ff9eb5', 16).ball(0.05, -0.62, 5.3, 0.55, '#fff3d6', 16).ball(-0.03, -0.66, 5.92, 0.43, '#8ad0b8', 14).ball(0, -0.65, 6.42, 0.15, '#d93a26', 10);
    m.cyl('z', -3.4, 1.5, 0, 0.05, 0.05, 2.4, '#ffffff', 8).cyl('z', -3.4, 1.5, 2.1, 1.35, 0.05, 0.6, ['T', '#ffffff'], 12).cyl('z', -3.4, 1.5, 0.72, 0.5, 0.5, 0.06, '#ffffff', 14);
    for (const [x, y] of [[-3.4, 0.55], [-3.4, 2.45], [-4.3, 1.5]]) m.cyl('z', x, y, 0, 0.2, 0.2, 0.45, pink, 10);
    return m;
  }
  function person(hair, skin, female) {
    const m = new Mesh();
    m.as(1, (q) => q.box(-0.11, 0, 0.06, 0.17, 0.2, 0.8, '#34435a').box(-0.11, 0.05, 0, 0.18, 0.32, 0.1, '#2b2b30')).as(2, (q) => q.box(0.11, 0, 0.06, 0.17, 0.2, 0.8, '#34435a').box(0.11, 0.05, 0, 0.18, 0.32, 0.1, '#2b2b30'));
    m.cyl('z', 0, 0, 0.8, female ? 0.27 : 0.2, 0.25, 0.65, 'T', 8);
    m.as(5, (q) => q.box(-0.31, 0, 0.8, 0.12, 0.15, 0.62, 'T').ball(-0.31, 0, 0.78, 0.08, skin, 6)).as(4, (q) => q.box(0.31, 0, 0.8, 0.12, 0.15, 0.62, 'T').ball(0.31, 0, 0.78, 0.08, skin, 6));
    m.ball(0, 0.01, 1.65, 0.19, skin, 10).ball(0, -0.05, 1.7, 0.2, hair, 10); if (female) m.box(0, -0.16, 1.35, 0.3, 0.1, 0.35, hair);
    return m;
  }
  function car() {
    const m = new Mesh();
    m.box(0, 0, 0.35, 1.8, 4.2, 0.55, 'T').box(0, -0.25, 0.9, 1.55, 2.3, 0.5, '#a9cfdd').box(0, -0.25, 1.4, 1.5, 2.0, 0.07, 'T').box(0, 2.1, 0.5, 1.5, 0.05, 0.15, '#fff3b0').box(0, -2.1, 0.55, 1.5, 0.05, 0.15, '#e23b2e');
    for (const s of [-0.8, 0.8]) for (const y of [-1.3, 1.3]) m.cyl('x', s - 0.12, y, 0.34, 0.34, 0.34, 0.24, '#2c2a30', 12);
    return m;
  }
  function panel() {               // schaut nach Süden
    const m = new Mesh();
    for (const x of [-2.8, 2.8]) m.box(x, 1.0, 0, 0.14, 0.14, 2.1, '#8c9aa3').box(x, -1.0, 0, 0.14, 0.14, 0.9, '#8c9aa3');
    return m.lean(0, 1.5, 0.52, (q) => { q.box(0, 0, 1.45, 8, 3.4, 0.1, '#dfe7ec'); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) q.box(-3.27 + i * 1.31, -0.82 + j * 1.64, 1.55, 1.22, 1.55, 0.04, (i + j) % 2 ? '#1c4a86' : '#24569a'); });
  }
  function turbine() {
    const H = 62, m = new Mesh(H);
    m.cyl('z', 0, 0, 0, 3.4, 3.4, 0.8, '#cfd6d9', 16).cyl('z', 0, 0, 0.8, 1.9, 1.05, H - 1.5, '#f6f8f9', 16).box(0, 1.4, H - 1.4, 2.4, 6, 2.8, '#ffffff').box(0, 4.0, H - 1.4, 2.44, 0.9, 2.84, 'T');
    return m.as(3, (q) => { q.ball(0, -1.9, H, 1.5, '#ffffff', 12); const old = q.tf; for (let k = 0; k < 3; k++) { const a = k * TAU / 3, s = Math.sin(a), c = Math.cos(a); q.tf = (p) => [p[0] * c - (p[2] - H) * s, p[1], H + p[0] * s + (p[2] - H) * c]; q.box(0.2, -2.1, H + 1, 2.2, 0.35, 12, '#ffffff').box(0.05, -2.1, H + 13, 1.7, 0.28, 10, '#ffffff').box(-0.05, -2.1, H + 23, 1.1, 0.2, 6, '#f7faf9').box(-0.05, -2.1, H + 29, 1.0, 0.22, 2.4, '#d93a26'); } q.tf = old; });
  }
  function storage() {
    const m = new Mesh(); m.box(0, 0, 0, 26, 17, 0.25, '#cfd3cd');
    for (let i = 0; i < 3; i++) { const x = -3 + i * 6; m.box(x, -2, 0.25, 4.6, 10, 3.2, '#f7f9f8').box(x, -2, 2.6, 4.66, 10.06, 0.45, 'T').box(x, -7.05, 0.9, 1.6, 0.1, 1.2, '#2f8f5b'); for (let k = 0; k < 4; k++) m.box(x, -5.4 + k * 2.3, 3.45, 2.6, 1.4, 0.4, '#9aa7af'); }
    m.box(-9.6, -1, 0.25, 5.2, 7, 4, '#fff4e2').box(-9.6, -1, 4.25, 5.8, 7.6, 0.5, 'T').box(-9.6, -4.55, 0.25, 1.4, 0.1, 2.4, '#2b3a42').box(-9.6, 0, 5.2, 0.9, 0.3, 1.1, '#ffc93c');
    m.lean(0, 0, 0, (q) => q.box(-9.3, -1, 4.75, 0.8, 0.4, 1.4, '#ffc93c').box(-9.8, -1, 5.7, 0.8, 0.4, 1.4, '#ffc93c').box(-9.55, -1, 5.6, 1.4, 0.4, 0.45, '#ffc93c'));
    for (const y of [-8.3, 8.3]) for (let i = 0; i < 14; i++) m.box(-12.7 + i * 1.95, y, 0.25, 0.1, 0.1, 1.5, '#7f8c94'); m.box(0, 8.3, 1.5, 25.5, 0.06, 0.08, '#7f8c94').box(-7.5, -8.3, 1.5, 10, 0.06, 0.08, '#7f8c94').box(7.5, -8.3, 1.5, 10, 0.06, 0.08, '#7f8c94');
    return m;
  }
  function well() { const m = new Mesh(); m.cyl('z', 0, 0, 0, 2.1, 2.1, 1.3, ['#a9a79d', '#bdbab0'], 16).cyl('z', 0, 0, 1.31, 1.6, 1.6, 0.02, '#3fa7d0', 16); for (const x of [-1.8, 1.8]) m.box(x, 0, 0, 0.3, 0.3, 4, '#7a5335'); m.cyl('x', -1.8, 0, 3.2, 0.2, 0.2, 3.6, '#9a6b43', 10).cyl('z', 0, 0, 2.0, 0.35, 0.42, 0.6, '#5d6b74', 10).box(0, 0, 2.6, 0.06, 0.06, 0.6, '#eee'); return m.lean(0, 4.9, 0.7, (q) => q.box(0, 1.1, 4.8, 5, 2.5, 0.16, 'T')).lean(0, 4.9, -0.7, (q) => q.box(0, -1.1, 4.8, 5, 2.5, 0.16, 'T')); }
  function front() {               // Ladenfront, schaut nach +y
    const m = new Mesh(); m.box(0, 0.08, 0, 5.4, 0.16, 3, '#fff8ec').box(-1.1, 0.18, 0.7, 2.6, 0.08, 1.8, '#a9dcec').box(1.5, 0.18, 0, 1.2, 0.08, 2.4, '#7a4a3a').box(0, 0.25, 3.1, 5.8, 0.3, 0.9, 'T').box(0, 0.42, 3.4, 3.6, 0.05, 0.3, '#ffffff');
    m.lean(0.2, 3, -0.42, (q) => { for (let i = 0; i < 10; i++) q.box(-2.61 + i * 0.58, 1.0, 2.95, 0.58, 1.7, 0.06, i % 2 ? '#ffffff' : 'T'); });
    for (const x of [-2.2, -1.2]) m.box(x, 0.8, 0, 0.8, 0.6, 0.55, '#c58d4c').ball(x - 0.18, 0.8, 0.62, 0.17, '#e23b2e', 7).ball(x + 0.18, 0.8, 0.62, 0.17, '#8cc26a', 7);
    return m;
  }

  // ---------- Zeichnen ----------
  const VS = `#version 300 es
  in vec3 p; in vec3 n; in vec3 c; in float part; in vec4 a; in vec2 b; in vec3 t; uniform mat4 m; uniform float pivot; out vec3 col;
  void main(){ vec3 q=p, k=n; float w=0., h=0.;
    if(part>0.5&&part<2.5){w=sin(b.y)*.62*(part<1.5?1.:-1.);h=.86;} else if(part>3.5){w=sin(b.y)*.5*(part<4.5?1.:-1.);h=1.4;}
    if(w!=0.){float s=sin(w),o=cos(w); q=vec3(q.x,q.y*o-(q.z-h)*s,h+q.y*s+(q.z-h)*o); k=vec3(k.x,k.y*o-k.z*s,k.y*s+k.z*o);}
    if(part>2.5&&part<3.5){float s=sin(b.y),o=cos(b.y); q=vec3(q.x*o-(q.z-pivot)*s,q.y,pivot+q.x*s+(q.z-pivot)*o); k=vec3(k.x*o-k.z*s,k.y,k.x*s+k.z*o);}
    float s=sin(a.w),o=cos(a.w); q=vec3(q.x*o-q.y*s,q.x*s+q.y*o,q.z)*b.x+a.xyz; k=normalize(vec3(k.x*o-k.y*s,k.x*s+k.y*o,k.z));
    float l=.66+.40*max(0.,dot(k,normalize(vec3(-.45,-.65,.75)))); col=min(vec3(1.),(c.x<0.?t:c)*l); gl_Position=m*vec4(q,1.); }`;
  const FS = `#version 300 es
  precision mediump float; in vec3 col; out vec4 o; void main(){o=vec4(col,1.);}`;
  let map, gl, prog, loc, meshes = {}, anchor = null, unit = 1, statics = {}, world = null, my = null, on = true, colors = {}, last = 0, spin = 0;

  const layer = {
    id: 'life', type: 'custom', renderingMode: '3d',
    onAdd(m, g) {
      map = m; gl = g; prog = gl.createProgram();
      for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Shader:', gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
      ['p', 'n', 'c', 'part', 'a', 'b', 't'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog);
      loc = { m: gl.getUniformLocation(prog, 'm'), pivot: gl.getUniformLocation(prog, 'pivot') };
      const make = { eiswagen: iceTruck(), car: car(), panel: panel(), turbine: turbine(), stromspeicher: storage(), brunnen: well(), front: front() };
      [['#3a2a22', '#e8b793', 0], ['#1d1b20', '#8d5a3c', 1], ['#c98540', '#f3cdb0', 1], ['#6b6b70', '#c98f68', 0]].forEach((h, i) => { make['p' + i] = person(...h); });
      for (const k in make) {
        const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), S = 40; gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(make[k].v), gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, S, o); });
        gl.bindBuffer(gl.ARRAY_BUFFER, ib); [[4, 4, 0], [5, 2, 16], [6, 3, 24]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o); gl.vertexAttribDivisor(i, 1); });
        meshes[k] = { vao, ib, count: make[k].v.length / 10, pivot: make[k].pivot };
      }
      gl.bindVertexArray(null);
    },
    render(g, args) {
      if (!anchor || map.getZoom() < MINZ) return;
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; spin = (spin + dt * 1.3) % TAU;
      const draw = {}; for (const k in statics) draw[k] = statics[k].slice();
      if (draw.turbine) for (let i = 5; i < draw.turbine.length; i += 9) draw.turbine[i] = spin + i;
      if (on && map.getZoom() >= PEOPLEZ) { step(dt); people(draw); }
      const M = args.defaultProjectionData.mainMatrix, [ax, ay] = anchor.m, m = new Float32Array(16);
      for (let r = 0; r < 4; r++) { m[r] = M[r] * unit; m[4 + r] = -M[4 + r] * unit; m[8 + r] = M[8 + r] * unit; m[12 + r] = M[r] * ax + M[4 + r] * ay + M[12 + r]; }
      g.useProgram(prog); g.uniformMatrix4fv(loc.m, false, m); g.disable(g.CULL_FACE); g.disable(g.BLEND);
      for (const k in draw) { const h = meshes[k], n = draw[k].length / 9; if (!n) continue; g.uniform1f(loc.pivot, h.pivot); g.bindVertexArray(h.vao); g.bindBuffer(g.ARRAY_BUFFER, h.ib); g.bufferData(g.ARRAY_BUFFER, new Float32Array(draw[k]), g.DYNAMIC_DRAW); g.drawArraysInstanced(g.TRIANGLES, 0, h.count, n); }
      g.bindVertexArray(null); g.enable(g.BLEND);
    },
  };

  // ---------- Ort und Welt ----------
  const local = (p) => { const q = maplibregl.MercatorCoordinate.fromLngLat(p); return [(q.x - anchor.m[0]) / unit, -(q.y - anchor.m[1]) / unit]; };
  function setAnchor(c) { const q = maplibregl.MercatorCoordinate.fromLngLat(c); anchor = { c, m: [q.x, q.y] }; unit = q.meterInMercatorCoordinateUnits(); people.list = []; net = null; place(); }
  const lift = (p) => (map.getTerrain && map.getTerrain() ? map.queryTerrainElevation(p) || 0 : 0);
  const put = (k, x, y, z, yaw, scale, phase, color) => { (statics[k] = statics[k] || []).push(x, y, z, yaw, scale, phase, ...hex(color)); };
  let shops = [];
  function place() {
    statics = {}; shops = []; if (!world || !anchor) return;
    for (const b of world.buildings) {
      const p = local(b.pos); if (Math.abs(p[0]) > 4000 || Math.abs(p[1]) > 4000) continue;
      const c = b.owner === E.NPC ? '#6d7f8a' : colors[b.owner] || '#d93a26', z = lift(b.pos), big = 1 + (b.level - 1) * 0.08, t = E.TYPES[b.type];
      if (b.type === 'eiswagen') { put('eiswagen', p[0], p[1], z, Math.PI / 2, 1.5 * big, 0, c); shops.push({ b, door: [p[0], p[1] - 3.4], open: true, out: [0, -1] }); }
      else if (meshes[b.type]) put(b.type, p[0], p[1], z, 0, big, 0, c);
      else if (t.sell && b.owner !== E.NPC) shops.push({ b, door: null, open: !t.mobile ? false : true, z, color: c, at: p });
      for (const u of b.units || []) { const q = local([u[1], u[2]]), zz = lift([u[1], u[2]]); put(u[0] === 'solar' ? 'panel' : 'turbine', q[0], q[1], zz, 0, 1, 0, c); }
    }
    if (net) doors();
  }
  function setWorld(w, id) { world = w; my = id; colors = {}; w.players.forEach((p) => { colors[p.id] = p.color; }); place(); }

  // ---------- Straßennetz ----------
  let net = null, sig = '';
  const WALK = ['minor', 'service', 'path', 'secondary', 'tertiary', 'primary', 'pedestrian'], DRIVE = ['minor', 'secondary', 'tertiary', 'primary', 'trunk'];
  const cell = (p, x = 0, y = 0) => (Math.round(p[0] / 5) + x) + ',' + (Math.round(p[1] / 5) + y);
  function roads() {
    const lines = [], nodes = new Map(), c = map.getCenter(), mid = local(c);
    for (const f of map.querySourceFeatures('osm', { sourceLayer: 'transportation' })) {
      const k = f.properties.class; if (!WALK.includes(k) || f.properties.brunnel === 'tunnel') continue;
      const g = f.geometry; for (const l of g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : []) {
        const pts = l.map(local); if (pts.length < 2 || !pts.some((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) < R)) continue;
        const i = lines.length; lines.push({ pts, side: k === 'path' || k === 'pedestrian' ? 0.6 : k === 'service' ? 2 : k === 'minor' ? 4.2 : 6.5, drive: DRIVE.includes(k) });
        pts.forEach((p, v) => { const q = cell(p); if (!nodes.has(q)) nodes.set(q, []); nodes.get(q).push([i, v]); });
      }
    }
    net = { lines, nodes, mid }; doors();
    for (const p of people.list) if (!p.path) { const s = spot(p.car); if (Math.hypot(p.x - mid[0], p.y - mid[1]) > R || !s) p.dead = true; else snap(p); }
    people.list = people.list.filter((p) => !p.dead);
  }
  function snap(p) {
    let best = null, d = 1e9;
    net.lines.forEach((l, i) => { if (p.car && !l.drive) return; l.pts.forEach((q, v) => { const x = (q[0] - p.x) ** 2 + (q[1] - p.y) ** 2; if (x < d) { d = x; best = [i, v]; } }); });
    if (!best) { p.dead = true; return; }
    p.line = best[0]; p.v = Math.min(best[1], net.lines[p.line].pts.length - 2); p.dir = 1; p.t = 0;
  }
  function spot(drive) { const l = net.lines.filter((x) => !drive || x.drive); if (!l.length) return null; let w = null, d = 1e9, v = 0; for (let k = 0; k < (drive ? 2 : 5); k++) { const c = any(l), u = Math.floor(Math.random() * (c.pts.length - 1)), e = Math.hypot(c.pts[u][0] - net.mid[0], c.pts[u][1] - net.mid[1]); if (e < d) { d = e; w = c; v = u; } } return { line: net.lines.indexOf(w), v, dir: Math.random() < 0.5 ? 1 : -1, t: Math.random() }; }
  /** Sucht für jeden Laden den nächsten Straßenpunkt und die Hauswand mit der Tür. */
  function nearRoad(p) {
    let best = null, d = 1e9;
    net.lines.forEach((l, i) => { for (let v = 0; v < l.pts.length - 1; v++) { const a = l.pts[v], b = l.pts[v + 1], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))), q = [a[0] + x * t, a[1] + y * t], e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; best = { line: i, v, t, p: q }; } } });
    return d < 160 ? best : null;
  }
  function wall(ring, to) {
    let best = null, d = 1e9; const pts = ring.map(local), n = pts.length, cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n;
    for (let i = 0; i < n - 1; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 3) continue; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], e = Math.hypot(m[0] - to[0], m[1] - to[1]) - Math.min(8, len) * 0.7; if (e < d) { d = e; let o = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]; if (o[0] * (m[0] - cx) + o[1] * (m[1] - cy) < 0) o = [-o[0], -o[1]]; best = { m, o, len }; } }
    return best;
  }
  function doors() {
    statics.front = [];
    for (const s of shops) {
      s.road = nearRoad(s.door || s.at); if (!s.road) continue;
      if (s.b.house) { const w = wall(s.b.house.ring, s.road.p); if (!w) continue; const k = Math.min(1.5, Math.max(0.7, w.len / 7)); s.out = w.o; s.door = [w.m[0] + w.o[0] * 0.5, w.m[1] + w.o[1] * 0.5]; statics.front.push(w.m[0] + w.o[0] * 0.35, w.m[1] + w.o[1] * 0.35, s.z, Math.atan2(-w.o[0], w.o[1]), k, 0, ...hex(s.color)); s.open = true; }
      else if (!s.door) { s.door = [s.at[0], s.at[1] - 5]; s.out = [0, -1]; s.open = true; }
    }
  }

  // ---------- Menschen und Autos ----------
  const CLOTHES = ['#e2574c', '#f0a840', '#3f8fc4', '#5aa06a', '#8b77c9', '#e9e4da', '#c05a8b', '#40606e', '#d6c34a', '#7e4f3a'], PAINT = ['#d9dee1', '#3c4a54', '#b8372b', '#2f5fa8', '#f3f3ef', '#7d8a4d', '#e0b23a'];
  const add = (o) => { const p = Object.assign({ x: 0, y: 0, yaw: 0, phase: Math.random() * 6, speed: rnd(1.1, 1.9) * 1.25, mesh: 'p' + Math.floor(Math.random() * 4), color: any(CLOTHES), age: 0 }, o); people.list.push(p); return p; };
  function people(draw) {
    const z = map.getZoom(), k = z > 18.4 ? 1.15 : z > 17 ? 1.45 : 1.9;
    for (const p of people.list) if (!p.hidden) { const a = draw[p.mesh] = draw[p.mesh] || []; a.push(p.x, p.y, p.z || 0, p.yaw, p.car ? 1.25 : k, p.still || p.car ? 0 : p.phase, ...hex(p.color)); }
  }
  people.list = [];
  function target(p) {
    const l = net.lines[p.line], a = l.pts[p.v], b = l.pts[p.v + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.01, nx = (b[1] - a[1]) / len * p.dir, ny = -(b[0] - a[0]) / len * p.dir, s = p.car ? 1.7 : l.side * (p.other ? -1 : 1);
    return { x: a[0] + (b[0] - a[0]) * p.t + nx * s, y: a[1] + (b[1] - a[1]) * p.t + ny * s, len };
  }
  function walk(p, dt) {
    let l = net.lines[p.line]; if (!l) { p.dead = true; return; }
    const { len } = target(p); p.t += p.dir * p.speed * dt / len;
    if (p.t > 1 || p.t < 0) {
      const v = p.t > 1 ? p.v + 1 : p.v, at = l.pts[v], end = v === 0 || v === l.pts.length - 1; let opts = [];
      if (end || Math.random() < 0.45) for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const o of net.nodes.get(cell(at, x, y)) || []) if (o[0] !== p.line && (!p.car || net.lines[o[0]].drive)) opts.push(o);
      if (opts.length) { const o = any(opts), n = net.lines[o[0]].pts.length; p.line = o[0]; p.dir = o[1] === 0 ? 1 : o[1] === n - 1 ? -1 : Math.random() < 0.5 ? 1 : -1; p.v = p.dir > 0 ? o[1] : o[1] - 1; p.t = p.dir > 0 ? 0 : 1; }
      else if (end) { p.dir = -p.dir; p.t = Math.max(0, Math.min(1, p.t)); if (p.car) { p.dead = true; return; } }
      else { p.v += p.dir; p.t = p.dir > 0 ? 0 : 1; }
    }
    const q = target(p); glide(p, q.x, q.y, dt);
  }
  function glide(p, x, y, dt) {
    const k = Math.min(1, dt * (p.car ? 5 : 3.5)), dx = (x - p.x) * k, dy = (y - p.y) * k, v = Math.hypot(dx, dy) / Math.max(dt, 1e-3); p.x += dx; p.y += dy; p.phase += dt * Math.min(9, v * 3.4); p.still = v < 0.15;
    if (!p.still) { let d = Math.atan2(-dx, dy) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 8); }
  }
  /** Läuft eine feste Strecke ab und ruft danach p.then auf. */
  function follow(p, dt) {
    let left = p.speed * dt; p.px = p.px === undefined ? p.x : p.px; p.py = p.py === undefined ? p.y : p.py;
    while (left > 0 && p.path.length) { const q = p.path[0], d = Math.hypot(q[0] - p.px, q[1] - p.py); if (d <= left) { p.px = q[0]; p.py = q[1]; left -= d; p.path.shift(); } else { p.px += (q[0] - p.px) / d * left; p.py += (q[1] - p.py) / d * left; left = 0; } }
    glide(p, p.px, p.py, dt);
    if (!p.path.length && Math.hypot(p.px - p.x, p.py - p.y) < 0.6) { p.path = null; p.px = p.py = undefined; const f = p.then; p.then = null; if (f) f(p); }
  }
  const stroll = (p) => { snap(p); p.path = null; p.guest = true; };
  function customer(s) {
    const r = s.road, l = net.lines[r.line]; if (!l) return;
    const dir = Math.random() < 0.5 ? 1 : -1, path = [], want = rnd(25, 75); let got = 0, prev = r.p, v = dir > 0 ? r.v + 1 : r.v;
    while (got < want && v >= 0 && v < l.pts.length) { const q = l.pts[v], d = Math.hypot(q[0] - prev[0], q[1] - prev[1]); if (got + d > want) { const t = (want - got) / d; path.unshift([prev[0] + (q[0] - prev[0]) * t, prev[1] + (q[1] - prev[1]) * t]); got = want; } else { path.unshift(q); got += d; } prev = q; v += dir; }
    if (got < 8) return;
    const slot = s.slots = s.slots || [], mobile = E.TYPES[s.b.type].mobile; let n = 0; while (slot[n]) n++; if (n > 5) return;
    const off = rnd(-2, 2), side = path.map((q) => [q[0] + off, q[1] + off]), goal = mobile ? [s.door[0] - 1 + n * 1.3, s.door[1] - (n % 2) * 0.7] : [s.door[0] + s.out[0] * 0.4, s.door[1] + s.out[1] * 0.4];
    slot[n] = true; const free = () => { slot[n] = false; };
    const p = add({ x: side[0][0], y: side[0][1], path: side.slice(1).concat([r.p, [s.door[0] + s.out[0] * 3, s.door[1] + s.out[1] * 3], goal]), speed: rnd(1.9, 2.6), free });
    p.then = () => { p.wait = rnd(3, 7); if (mobile) p.face = Math.atan2(s.out[0], -s.out[1]); else p.hidden = true; p.after = () => { free(); p.free = null; p.hidden = false; p.face = undefined; p.path = [[s.door[0] + s.out[0] * 3.5, s.door[1] + s.out[1] * 3.5], r.p]; p.then = stroll; }; };
  }
  /** Bewohner ziehen aus: Sie kommen mit Gepäck aus dem Haus. */
  function leave(house, n) {
    if (!net || !anchor) return; const r = nearRoad(local(house.pos)); if (!r) return; const w = wall(house.ring, r.p); if (!w) return;
    for (let i = 0; i < Math.min(14, n * 2); i++) { const p = add({ x: w.m[0], y: w.m[1], hidden: true, wait: i * 0.7, speed: rnd(1.8, 2.4) }); p.after = () => { p.hidden = false; p.path = [[w.m[0] + w.o[0] * 3 + rnd(-1, 1), w.m[1] + w.o[1] * 3], r.p]; p.then = stroll; }; }
  }
  /** Blickrichtung (Grad), aus der man die Ladenfront eines Hauses sieht. */
  function facing(house) {
    if (!anchor || !net) return undefined; let r = nearRoad(local(house.pos)); if (!r) { roads(); r = nearRoad(local(house.pos)); } const w = r && wall(house.ring, r.p); return w ? Math.atan2(-w.o[0], -w.o[1]) * 180 / Math.PI : undefined;
  }
  let beat = 0;
  function step(dt) {
    if (!net) return;
    beat -= dt; if (beat < 0) {
      beat = 1; const c = map.getCenter(), site = E.siteInfo([c.lng, c.lat]), sun = E.sunAt([c.lng, c.lat], Date.now()), max = Math.round((14 + 34 * Math.min(1.6, site.demand)) * (sun > 0.02 ? 1 : 0.45)), cars = Math.round(4 + 9 * Math.min(1.5, site.demand));
      const l = people.list, w = l.filter((p) => !p.car).length, k = l.length - w;
      if (net.lines.length) { for (let i = w; i < max; i++) { const s = spot(); const p = add(s); p.other = Math.random() < 0.5; const q = target(p); p.x = q.x; p.y = q.y; } for (let i = k; i < cars; i++) { const s = spot(true); if (!s) break; const p = add(Object.assign(s, { car: true, mesh: 'car', speed: rnd(7, 11), color: any(PAINT) })); const q = target(p); p.x = q.x; p.y = q.y; } }
      if (w > max + 25) { const g = l.find((p) => !p.car && !p.path && !p.wait && p.age > 25); if (g) g.dead = true; }
      const lines = map.getTerrain && map.getTerrain(); if (lines) for (const p of l) { const q = new maplibregl.MercatorCoordinate(anchor.m[0] + p.x * unit, anchor.m[1] - p.y * unit).toLngLat(); p.z = map.queryTerrainElevation(q) || 0; } else for (const p of l) p.z = 0;
      for (const s of shops) if (s.open && s.road && s.door && s.b.owner !== E.NPC && Math.hypot(s.door[0] - net.mid[0], s.door[1] - net.mid[1]) < R) {
        if (s.b.my && (!s.b.my.on || s.b.my.rev < 1)) continue;
        const d = E.siteInfo(s.b.pos).demand * Math.sqrt(s.b.level); if (Math.random() < 0.3 + 0.25 * d) customer(s);
      }
    }
    for (const p of people.list) { p.age += dt; if (p.wait > 0) { p.wait -= dt; p.still = true; if (p.face !== undefined) p.yaw = p.face; if (p.wait <= 0 && p.after) { const f = p.after; p.after = null; f(); } } else if (p.path) follow(p, dt); else walk(p, dt); }
    if (people.list.some((p) => p.dead)) people.list = people.list.filter((p) => { if (p.dead && p.free) p.free(); return !p.dead; });
  }

  function look() {
    if (!map || map.getZoom() < MINZ) return;
    const c = map.getCenter(), far = !anchor || E.distKm([c.lng, c.lat], [anchor.c.lng, anchor.c.lat]) > 2.5; if (far) setAnchor(c);
    if (map.getZoom() < PEOPLEZ || !map.getSource('osm')) return;
    const m = local(c), key = Math.round(m[0] / 150) + ',' + Math.round(m[1] / 150) + (map.isSourceLoaded('osm') ? 'ok' : ''); if (net && net.lines.length && key === sig) return; sig = key; roads();
  }
  function start(m) {
    m.addLayer(layer, 'routes'); m.on('idle', look); m.on('moveend', look); setInterval(look, 1500);
    setInterval(() => { if (!document.hidden && anchor && map.getZoom() >= MINZ && ((on && map.getZoom() >= PEOPLEZ) || (statics.turbine || []).length)) map.triggerRepaint(); }, 33);
  }
  return { start, setWorld, leave, facing, has: (t) => t in { eiswagen: 1, stromspeicher: 1, brunnen: 1 }, get on() { return on; }, set on(v) { on = v; people.list = []; if (map) map.triggerRepaint(); }, get stats() { return { people: people.list.length, inside: people.list.filter((p) => p.hidden).length, lines: net ? net.lines.length : 0, shops: shops.filter((s) => s.open).length, customers: people.list.filter((p) => p.free).length }; } };
})();
