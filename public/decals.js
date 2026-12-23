/* Firmenlogos in der Karte: runde Schilder an Läden, Firmen und LKW.
   Alle Logos liegen in einer einzigen Bilddatei, die beim Start gemalt wird. So kosten die Schilder fast nichts. */
'use strict';
const Decals = (() => {
  const E = Engine, NAMES = [...new Set([...E.LOGOS, ...Object.values(E.RIVALS).map((r) => r.logo), 'warehouse'])], COLS = 8, CELL = 128, F = 11;
  const VS = `#version 300 es
  in vec3 p; in vec2 uv; in vec3 c; in vec3 n; uniform mat4 m; out vec2 q; out vec3 k; flat out vec2 cell; flat out float lit; void main(){ q=uv; k=c; cell=n.xy; lit=n.z; gl_Position=m*vec4(p,1.); }`;
  const FS = `#version 300 es
  precision mediump float; in vec2 q; in vec3 k; flat in vec2 cell; flat in float lit; uniform sampler2D t; uniform vec3 tint; uniform float night; out vec4 o;
  void main(){ float d=length(q), w=fwidth(d); if(d>1.+w) discard; float ring=smoothstep(.86-w,.86+w,d), a=1.-smoothstep(1.-w,1.+w,d);
    vec2 s=(clamp(q*1.02,-.98,.98)*.5+.5+cell)/vec2(8.,8.); float mark=texture(t,s).a; vec3 light=mix(tint*(.86+.14*lit),vec3(1.),night*.85*lit);
    o=vec4(mix(mix(k,vec3(1.),mark),vec3(1.),ring)*light*a,a); }`;
  let gl, prog, u, tex, sheet, sets = {};
  function init(g) {
    gl = g; prog = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Logos:', gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    ['p', 'uv', 'c', 'n'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); u = {}; for (const n of ['m', 't', 'tint', 'night']) u[n] = gl.getUniformLocation(prog, n);
    tex = gl.createTexture(); sheet = document.createElement('canvas'); sheet.width = sheet.height = COLS * CELL; paint();
  }
  async function paint() {
    const c = sheet.getContext('2d'), pad = 27;
    await Promise.all(NAMES.map((n, i) => new Promise((done) => {
      const img = new Image(); img.onload = () => { c.drawImage(img, i % COLS * CELL + pad, Math.floor(i / COLS) * CELL + pad, CELL - 2 * pad, CELL - 2 * pad); done(); }; img.onerror = done;
      img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + ICONS[n] + '</svg>');
    })));
    const old = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, old); sheet = null; Decals.ready = true;
  }
  /** list: [x, y, z, Blickrichtung x, Blickrichtung y, Radius, Farbe, Logo, leuchtet nachts]. Jedes Schild ist von der Vorderseite zu sehen. */
  function set(key, list) {
    if (!gl) return; const S = sets[key] || (sets[key] = { vao: gl.createVertexArray(), vb: gl.createBuffer(), n: 0, d: new Float32Array(0) }), len = list.length * 6 * F; S.n = list.length * 6; if (!S.n) return;
    if (S.d.length < len) S.d = new Float32Array(len * 2); let i = 0; const d = S.d;
    for (const [x, y, z, nx, ny, r, c, logo, lit] of list) { const at = Math.max(0, NAMES.indexOf(logo)), cx = at % COLS, cy = Math.floor(at / COLS); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { d[i++] = x - ny * a * r; d[i++] = y + nx * a * r; d[i++] = z + b * r; d[i++] = a; d[i++] = -b; d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i++] = cx; d[i++] = cy; d[i++] = lit; } }
    gl.bindVertexArray(S.vao); gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, len), gl.DYNAMIC_DRAW);
    if (!S.on) { S.on = true; [[0, 3, 0], [1, 2, 12], [2, 3, 20], [3, 3, 32]].forEach(([k, n, off]) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, F * 4, off); }); } gl.bindVertexArray(null);
  }
  function draw(m, tint, night, keys) {
    if (!Decals.ready || !keys.some((k) => sets[k] && sets[k].n)) return; gl.useProgram(prog); gl.uniformMatrix4fv(u.m, false, m); gl.uniform3fv(u.tint, tint); gl.uniform1f(u.night, night); gl.uniform1i(u.t, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    for (const k of keys) if (sets[k] && sets[k].n) { gl.bindVertexArray(sets[k].vao); gl.drawArrays(gl.TRIANGLES, 0, sets[k].n); }
    gl.disable(gl.CULL_FACE); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null);
  }
  return { init, set, draw, ready: false };
})();
