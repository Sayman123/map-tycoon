/* Himmel: Tag, Nacht und Wetter liegen als durchsichtige Schicht über der Karte.
   Weit weg ist sie eine Hülle um die ganze Erde mit Nachtseite und Wolken, nah dran ein Farbschleier mit Regen oder Schnee. */
'use strict';
const Sky = (() => {
  const E = Engine, NEAR = 8.5, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let map, gl, near, wet, far = {}, quad, shell, tex, texAt = 0, on = true, now = Date.now(), W = 128, H = 64;
  const state = { night: 0, tint: [1, 1, 1], cloud: 0, rain: 0, snow: false, kind: 'klar' };

  const FLAT = `#version 300 es
  in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
  const VEIL = `#version 300 es
  precision mediump float; uniform vec3 tint; out vec4 o; void main(){ o=vec4(tint,1.); }`;
  const RAIN = `#version 300 es
  precision highp float; uniform vec2 size; uniform float t, amount, snow, light; out vec4 o;
  float r(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  void main(){ vec2 q=gl_FragCoord.xy/size.y; float a=0.;
    for(int i=0;i<3;i++){ float k=float(i)+1.;
      if(snow>.5){ vec2 g=q*(9.+k*5.)+vec2(sin(t*.4+k*2.)*.5+k*3.7,t*(1.5-k*.22)); vec2 c=floor(g), f=fract(g)-.5; float h=r(c+k*17.); vec2 d=f-vec2(h-.5,r(c.yx+k)-.5)*.6; a+=smoothstep(.13,.03,length(d))*step(h,amount*.75)*(1.1-k*.22); }
      else { vec2 g=vec2(q.x+q.y*.12,q.y)*vec2(46.+k*26.,2.3+k*.7); g.y+=t*(5.2+k*.9)+r(vec2(floor(g.x),k))*9.; vec2 c=floor(g), f=fract(g); float h=r(c+k*11.); a+=smoothstep(.5,.1,abs(f.x-.5))*smoothstep(0.,.12,f.y)*smoothstep(.75,.2,f.y)*step(h,amount*.42)*(.42-k*.08); } }
    a=min(a,snow>.5?.9:.5); o=vec4(vec3(.86,.92,1.)*light*a,a); }`;
  const SHELL = `#version 300 es
  precision highp float; in vec2 geo; uniform sampler2D clouds; uniform float decl, hour, fade, dark; out vec4 o;
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 v=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.55); return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y); }
  void main(){ float lat=geo.y, s=sin(lat)*sin(decl)+cos(lat)*cos(decl)*cos(hour+geo.x), night=smoothstep(.1,-.2,s)*dark;
    float c=texture(clouds,vec2(geo.x/6.2831853+.5,geo.y/3.1415927+.5)).r; vec2 p=geo*vec2(16.,22.); float f=n(p)*.55+n(p*2.3+7.)*.3+n(p*5.1)*.15, puff=smoothstep(.45,.95,c*.8+f*.42)*fade*(1.-smoothstep(1.1,1.3,abs(lat)));
    vec3 veil=mix(vec3(1.),vec3(.40,.47,.74),night); float a=puff*.5; vec3 white=mix(vec3(1.),vec3(.52,.58,.78),night);
    // Schleier als Deckung ausgedrückt: dunkelt ab und legt die Wolken darüber
    float d=1.-min(veil.r,veil.g); vec3 ink=vec3(.02,.05,.15); o=vec4(ink*d*(1.-a)+white*a,d*.82*(1.-a)+a); }`;
  function program(vs, fs, names) {
    const p = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Himmel:', gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); const u = {}; for (const n of names) u[n] = gl.getUniformLocation(p, n); return { p, u };
  }
  function buffer(list) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); return { vao, n: list.length / 2 }; }
  /** Bewölkung der ganzen Welt als kleines Bild. */
  function paintClouds() {
    if (tex && performance.now() - texAt < 2500) return; texAt = performance.now(); const d = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = E.cloudAt([(x + 0.5) / W * 360 - 180, (y + 0.5) / H * 180 - 90], now) * 255;
    if (!tex) { tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); } else gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, W, H, 0, gl.RED, gl.UNSIGNED_BYTE, d);
  }
  /** Licht und Wetter in der Kartenmitte. Modelle und Häuser fragen hier nach ihrer Farbe. */
  function look() {
    const c = map.getCenter(), pos = [c.lng, c.lat], w = E.weather(pos, now), h = E.sunHeight(pos, now), night = on ? step(0.08, -0.2, h) : 0, dusk = on ? Math.max(0, 1 - Math.abs(h - 0.02) / 0.14) : 0, grey = on ? w.cloud * 0.13 : 0;
    const day = [1 - grey, 1 - grey * 0.85, 1 - grey * 0.6], warm = [1, 1 - 0.13 * dusk, 1 - 0.24 * dusk], dark = [0.42, 0.49, 0.7];
    state.night = night; state.tint = day.map((v, i) => v * warm[i] * (1 + (dark[i] - 1) * night)); state.cloud = w.cloud; state.rain = on ? w.rain : 0; state.snow = w.snow; state.kind = w.kind; state.sun = h;
  }
  const layer = {
    id: 'sky', type: 'custom', renderingMode: '2d',
    onAdd(m, g) {
      map = m; gl = g; near = program(FLAT, VEIL, ['tint']); wet = program(FLAT, RAIN, ['size', 't', 'amount', 'snow', 'light']); quad = buffer([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
      const v = [], X = 72, Y = 40; for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = i / X, b = (i + 1) / X, c = j / Y, d = (j + 1) / Y; v.push(a, c, b, c, b, d, a, c, b, d, a, d); } shell = buffer(v);
    },
    render(g, args) {
      look(); if (!on) return; const z = map.getZoom(); g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE); g.enable(g.BLEND);
      if (z >= NEAR) {
        g.blendFunc(g.DST_COLOR, g.ZERO); g.useProgram(near.p); g.uniform3fv(near.u.tint, state.tint); g.bindVertexArray(quad.vao); g.drawArrays(g.TRIANGLES, 0, quad.n);
      } else {
        const s = args.shaderData, P = args.defaultProjectionData, q = far[s.variantName] || (far[s.variantName] = program(`#version 300 es
          ${s.vertexShaderPrelude}
          ${s.define}
          in vec2 a; out vec2 geo; void main(){ geo=vec2((a.x-.5)*6.2831853,2.*atan(exp((.5-a.y)*6.2831853))-1.5707963); gl_Position=projectTile(a); }`, SHELL, ['u_projection_matrix', 'u_projection_fallback_matrix', 'u_projection_tile_mercator_coords', 'u_projection_clipping_plane', 'u_projection_transition', 'clouds', 'decl', 'hour', 'fade', 'dark']));
        g.activeTexture(g.TEXTURE0); paintClouds(); g.bindTexture(g.TEXTURE_2D, tex); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.useProgram(q.p); const u = q.u;
        g.uniformMatrix4fv(u.u_projection_matrix, false, P.mainMatrix); g.uniformMatrix4fv(u.u_projection_fallback_matrix, false, P.fallbackMatrix); g.uniform4f(u.u_projection_tile_mercator_coords, ...P.tileMercatorCoords); g.uniform4f(u.u_projection_clipping_plane, ...P.clippingPlane); g.uniform1f(u.u_projection_transition, P.projectionTransition);
        const yd = (now / 86400000 + 10) % 365.25; g.uniform1f(u.decl, -23.44 * Math.PI / 180 * Math.cos(yd / 365.25 * 2 * Math.PI)); g.uniform1f(u.hour, ((now % E.DAY_MS) / E.DAY_MS * 24 - 12) * Math.PI / 12); g.uniform1f(u.fade, clamp((NEAR - z) / 2, 0, 1)); g.uniform1f(u.dark, 0.85 + 0.15 * step(6, NEAR, z)); g.uniform1i(u.clouds, 0);
        g.bindVertexArray(shell.vao); g.drawArrays(g.TRIANGLES, 0, shell.n);
      }
      g.bindVertexArray(null);
    },
  };
  /** Regen oder Schnee über allem, was in der Nähe steht. */
  const drops = {
    id: 'rain', type: 'custom', renderingMode: '2d', onAdd() {},
    render(g) {
      const z = map.getZoom(); if (!on || !state.rain || z < 13.5 || !Life.on) return; g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.useProgram(wet.p); const u = wet.u;
      g.uniform2f(u.size, g.drawingBufferWidth, g.drawingBufferHeight); g.uniform1f(u.t, performance.now() / 1000 % 600); g.uniform1f(u.amount, state.rain * clamp((z - 13.5) * 2, 0, 1)); g.uniform1f(u.snow, state.snow ? 1 : 0); g.uniform1f(u.light, 1 - state.night * 0.35); g.bindVertexArray(quad.vao); g.drawArrays(g.TRIANGLES, 0, 6); g.bindVertexArray(null); map.triggerRepaint();
    },
  };
  function start(m, before) { m.addLayer(layer, before); setInterval(() => { if (on && !document.hidden && !m.isMoving()) m.triggerRepaint(); }, 1000); }
  return { start, drops, state, set now(v) { now = v; }, get on() { return on; }, set on(v) { on = v; if (map) map.triggerRepaint(); } };
})();
