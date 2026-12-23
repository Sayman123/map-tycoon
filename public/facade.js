/* Fenster und Türen an echten Häusern. Jede Wand ist ein einziges Rechteck, die Fenster malt die Grafikkarte darauf.
   So kosten auch tausend Häuser fast nichts. Nachts leuchten Fenster nur dort, wo jemand wohnt oder arbeitet. */
'use strict';
const Facade = (() => {
  const FLOOR = 3.1, CELL = 3;
  const VS = `#version 300 es
  in vec3 p; in vec2 uv; in vec4 k; uniform mat4 m; out vec2 c; flat out vec4 h; void main(){ c=uv; h=k; gl_Position=m*vec4(p,1.); }`;
  // k: Zufallszahl des Hauses, Anteil heller Fenster, 1 = Laden im Erdgeschoss, Helligkeit der Wand
  const FS = `#version 300 es
  precision highp float; in vec2 c; flat in vec4 h; uniform vec3 tint; uniform float night, tick; out vec4 o;
  float r(vec2 q){ q=fract(q*vec2(.1031,.1130)+h.x*.37); q+=dot(q,q.yx+33.33); return fract((q.x+q.y)*q.x); }
  float box(vec2 f, vec2 a, vec2 b, vec2 w){ vec2 q=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f)); return q.x*q.y; }
  void main(){ vec2 cell=floor(c), f=fract(c), w=max(fwidth(c)*.6,vec2(.004)); float ground=step(c.y,1.), shop=ground*h.z, door=ground*(1.-h.z)*step(r(vec2(cell.x,91.)),.2), blur=smoothstep(.28,.6,max(w.x,w.y));
    vec2 a=mix(mix(vec2(.25,.26),vec2(.07,.13),shop),vec2(.3,0.),door), b=mix(mix(vec2(.75,.78),vec2(.93,.8),shop),vec2(.7,.74),door);
    float frame=box(f,a-vec2(.055,.05),b+vec2(.055,.05),w), glass=box(f,a,b,w), bar=(1.-shop)*(1.-door)*(1.-smoothstep(.012,.012+w.x*2.,abs(f.x-.5)));
    float s=r(cell+floor(tick+r(cell.yx+5.)*6.)*3.1), lit=step(s,mix(h.y,max(h.y,.85)*step(.01,h.y),shop))*(1.-door);
    vec3 pane=mix(vec3(.24,.35,.44),vec3(.55,.69,.78),clamp(f.y*1.1-.25+r(cell)*.2,0.,1.)); pane=mix(pane,vec3(.43,.29,.2),door)*tint;
    vec3 warm=mix(vec3(1.,.74,.38),vec3(1.,.9,.68),r(cell+3.))*(.8+.2*f.y); pane=mix(pane,warm,lit*night); vec3 white=vec3(.97,.96,.93)*h.w*tint;
    vec3 col=mix(white,pane,glass*(1.-bar*.85)); float al=mix(frame,.0,blur); o=vec4(col*al,al); }`;
  let gl, prog, u, vao, vb, count = 0;
  function init(g) {
    gl = g; prog = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Fenster:', gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    ['p', 'uv', 'k'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); u = {}; for (const n of ['m', 'tint', 'night', 'tick']) u[n] = gl.getUniformLocation(prog, n);
    vao = gl.createVertexArray(); vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); [[0, 3, 0], [1, 2, 12], [2, 4, 20]].forEach(([i, n, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, off); }); gl.bindVertexArray(null);
  }
  /** list: { pts: Umriss in Metern, base, height, z, seed, lit, shop, skip(i) } */
  function build(list) {
    const v = [];
    for (const h of list) {
      const p = h.pts, n = p.length - 1; let area = 0; for (let i = 0; i < n; i++) area += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1]; const s = area > 0 ? 1 : -1;
      const top = h.height - Math.min(2.2, h.height * 0.3) - 0.15, low = Math.max(0, h.base), floors = Math.floor((top - low + 0.35) / FLOOR); if (floors < 1) continue; const rise = low + floors * FLOOR;
      for (let i = 0; i < n; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), cells = Math.floor((len - 0.5) / CELL); if (cells < 1 || (h.skip && h.skip(i))) continue;
        const nx = dy / len * s, ny = -dx / len * s, o = 0.1, k = [h.seed + i * 0.013, h.lit, h.shop && low < 1 ? 1 : 0, 0.8 + 0.2 * Math.max(0, -0.6 * ny - 0.42 * nx)], e = (len - cells * CELL) / 2 / len, A = [a[0] + dx * e + nx * o, a[1] + dy * e + ny * o], B = [b[0] - dx * e + nx * o, b[1] - dy * e + ny * o];
        const P = (q, z, x, y) => v.push(q[0], q[1], z + h.z, x, y, ...k), g = low < 1 ? 0 : 1; P(A, low, 0, g); P(B, low, cells, g); P(B, rise, cells, floors + g); P(A, low, 0, g); P(B, rise, cells, floors + g); P(A, rise, 0, floors + g);
      }
    }
    count = v.length / 9; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
  }
  function draw(m, tint, night, now) {
    if (!count) return; gl.useProgram(prog); gl.uniformMatrix4fv(u.m, false, m); gl.uniform3fv(u.tint, tint); gl.uniform1f(u.night, night); gl.uniform1f(u.tick, Math.floor(now / 7000) % 5000 / 6);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1.5, -4); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, count); gl.disable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, 0); gl.depthMask(true); gl.bindVertexArray(null);
  }
  return { init, build, draw, get count() { return count; }, clear() { count = 0; } };
})();
