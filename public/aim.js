/* Zeigen und Treffen: findet das Gebäude unter der Maus und zieht eine Linie um seinen Umriss.
   Rechnet in den Metern von life.js. Ein Ziel besteht aus Modellen (pieces) oder aus Hauswänden (hulls). */
'use strict';
const Aim = (() => {
  // ---------- Strahl ----------
  function invert(m) {
    const a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], ...[0, 1, 2, 3].map((c) => +(c === r))]);
    for (let i = 0; i < 4; i++) {
      let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; if (!a[p][i]) return null; [a[i], a[p]] = [a[p], a[i]];
      const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d; for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; }
    }
    return a.map((r) => r.slice(4));
  }
  /** Strahl vom Auge durch den Punkt x, y (jeweils -1 bis 1). */
  function ray(m, x, y) {
    const q = invert(m); if (!q) return null; const at = (z) => { const v = q.map((r) => r[0] * x + r[1] * y + r[2] * z + r[3]); return [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; };
    const o = at(-1), e = at(1), d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]], l = Math.hypot(...d); return { o, d: d.map((v) => v / l) };
  }
  /** Abstand bis zum Quader oder unendlich. */
  function box(o, d, lo, hi) {
    let a = 0, b = Infinity; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return Infinity; continue; } const s = (lo[i] - o[i]) / d[i], t = (hi[i] - o[i]) / d[i]; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); }
    return a <= b ? a : Infinity;
  }
  function triangles(o, d, p) {
    let best = Infinity; for (let i = 0; i < p.length; i += 9) {
      const ax = p[i], ay = p[i + 1], az = p[i + 2], ux = p[i + 3] - ax, uy = p[i + 4] - ay, uz = p[i + 5] - az, vx = p[i + 6] - ax, vy = p[i + 7] - ay, vz = p[i + 8] - az;
      const hx = d[1] * vz - d[2] * vy, hy = d[2] * vx - d[0] * vz, hz = d[0] * vy - d[1] * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-9) continue;
      const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0 && t < best) best = t;
    }
    return best;
  }
  /** Trifft der Strahl dieses Modell? Kleine Dinge wie Solarpanels zählen schon, wenn man knapp daneben zeigt. */
  function hitPiece(r, w) {
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), k = 1 / w.scale, x = (r.o[0] - w.x) * k, y = (r.o[1] - w.y) * k, o = [x * c + y * s, y * c - x * s, (r.o[2] - w.z) * k], d = [r.d[0] * c + r.d[1] * s, r.d[1] * c - r.d[0] * s, r.d[2]], g = w.mesh;
    const near = box(o, d, g.lo, g.hi); if (near === Infinity) return near; const t = triangles(o, d, g.pos); return (t === Infinity && g.hi[0] - g.lo[0] < 9 ? near : t) * w.scale;
  }
  const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  /** Haus als Umriss in Metern mit Boden z und Dachhöhe top. */
  function hitHouse(r, ring, z, top) {
    let best = Infinity; const { o, d } = r, t = (top - o[2]) / d[2]; if (t > 0 && inside(o[0] + d[0] * t, o[1] + d[1] * t, ring)) best = t;
    for (let i = 0; i < ring.length - 1; i++) { const a = ring[i], b = ring[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], n = d[0] * ey - d[1] * ex; if (Math.abs(n) < 1e-9) continue; const u = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / n, v = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / n, h = o[2] + d[2] * u; if (u > 0 && u < best && v >= 0 && v <= 1 && h >= z && h <= top) best = u; }
    return best;
  }

  // ---------- Umriss ----------
  let gl = null, flat, edge, vao, vb, tex, fbo, w = 0, h = 0;
  function program(vs, fs) { const p = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(k); gl.shaderSource(s, '#version 300 es\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Umriss:', gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); return p; }
  function init(g) {
    gl = g; w = h = 0; const at = (p, ...l) => Object.assign({ p }, ...l.map((n) => ({ [n]: gl.getUniformLocation(p, n) })));
    flat = at(program('in vec3 p; uniform mat4 m; void main(){ gl_Position=m*vec4(p,1.); }', 'precision mediump float; out vec4 o; void main(){ o=vec4(1.); }'), 'm');
    edge = at(program('in vec3 p; void main(){ gl_Position=vec4(p,1.); }', `precision highp float; uniform sampler2D s; uniform vec2 px; uniform vec3 color; uniform float r, on; out vec4 o;
      float a(vec2 q){ vec4 v=texture(s,q); return smoothstep(.55,.95,max(max(v.r,v.g),max(v.b,v.a))); }
      void main(){ vec2 q=gl_FragCoord.xy*px; float mid=a(q), line=0., soft=0.;
        for(int i=0;i<16;i++){ float w=float(i)*.3927; vec2 d=vec2(cos(w),sin(w))*px*r; line=max(line,a(q+d)); soft+=a(q+d*1.7)+a(q+d*2.6); }
        line*=1.-mid; soft=min(1.,soft/18.)*(1.-mid)*(1.-line); float fill=mid*.13;
        o=vec4(color*line+vec3(.07,.2,.29)*soft*.55+vec3(1.)*fill, line+soft*.55+fill)*on; }`), 's', 'px', 'color', 'r', 'on');
    vao = gl.createVertexArray(); vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null); tex = gl.createTexture(); fbo = gl.createFramebuffer();
  }
  const fill = (list) => { gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW); return list.length / 3; };
  /** Bereich auf dem Bildschirm, den das Ziel einnimmt, mit etwas Rand für die Linie. null = nicht zu sehen. */
  function frame(m, t, W, H, pad) {
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1; const see = (x, y, z) => { const k = m[3] * x + m[7] * y + m[11] * z + m[15]; if (k <= 0) { x0 = y0 = -1; x1 = y1 = 1; return; } const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / k, v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / k; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); };
    for (const p of t.pieces || []) { const g = p.mesh, s = Math.sin(p.yaw), c = Math.cos(p.yaw); for (let i = 0; i < 8; i++) { const x = (i & 1 ? g.lo : g.hi)[0] * p.scale, y = (i & 2 ? g.lo : g.hi)[1] * p.scale; see(x * c - y * s + p.x, x * s + y * c + p.y, (i & 4 ? g.lo : g.hi)[2] * p.scale + p.z); } }
    for (const u of t.hulls || []) for (const [x, y] of u.rings[0]) { see(x, y, u.z); see(x, y, u.top); }
    const a = Math.max(0, Math.floor((x0 + 1) / 2 * W - pad)), b = Math.max(0, Math.floor((y0 + 1) / 2 * H - pad)), c = Math.min(W, Math.ceil((x1 + 1) / 2 * W + pad)), d = Math.min(H, Math.ceil((y1 + 1) / 2 * H + pad)); return c > a && d > b ? [a, b, c - a, d - b] : null;
  }
  /** Zeichnet erst die Form in ein eigenes Bild und daraus die Linie. pieces(list) malt die Modelle. */
  function draw(m, targets, dpr, pieces) {
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, back = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT), unit = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0);
    if (w !== W || h !== H) { w = W; h = H; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, back); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST);
    for (const t of targets) {
      const f = frame(m, t, W, H, 22 * dpr), e = f && frame(m, t, W, H, 10 * dpr); if (!e) continue; gl.scissor(...f); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); if (t.pieces) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(false, false, false, true); pieces(t.pieces); }
      if (t.hulls) {
        gl.useProgram(flat.p); gl.uniformMatrix4fv(flat.m, false, m); t.hulls.slice(0, 3).forEach((u, i) => {
          gl.colorMask(i === 0, i === 1, i === 2, false); const roof = [], wall = [], o = u.rings[0][0];
          for (const r of u.rings) for (let k = 0; k < r.length - 1; k++) { const a = r[k], b = r[k + 1]; roof.push(...o, u.top, ...a, u.top, ...b, u.top); wall.push(...a, u.z, ...b, u.z, ...b, u.top, ...a, u.z, ...b, u.top, ...a, u.top); }
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ZERO); let n = fill(roof); gl.drawArrays(gl.TRIANGLES, 0, n);   // jedes zweite Dreieck hebt sich auf, so bleiben Winkel und Innenhöfe frei
          gl.disable(gl.BLEND); n = fill(wall); gl.drawArrays(gl.TRIANGLES, 0, n);
        });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, back); gl.viewport(...view); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.scissor(...e); gl.useProgram(edge.p); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(edge.s, 0); gl.uniform2f(edge.px, 1 / W, 1 / H); gl.uniform3fv(edge.color, t.color); gl.uniform1f(edge.r, 3.1 * dpr); gl.uniform1f(edge.on, t.alpha); fill([-1, -1, 0, 3, -1, 0, -1, 3, 0]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(unit); gl.enable(gl.DEPTH_TEST);
  }
  return { ray, box, hitPiece, hitHouse, init, draw };
})();
