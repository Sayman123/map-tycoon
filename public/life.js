/* Leben auf der Karte: zeichnet Modelle, Autos und Menschen in die Karte und verbindet sie mit den Firmen.
   Modelle stehen in models.js, das Verhalten im Verkehr in traffic.js.
   Rechnet in Metern um einen Ankerpunkt: x = Osten, y = Norden, z = oben. */
'use strict';
const Life = (() => {
  const E = Engine, { hex } = Models, MINZ = 14, CARZ = 14.9, WINZ = 15.3, PEOPLEZ = 15.6, TAU = Math.PI * 2, STRIDE = 12;
  const rnd = (a, b) => a + Math.random() * (b - a), any = (l) => l[Math.floor(Math.random() * l.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Zeichnen ----------
  const VS = `#version 300 es
  in vec3 p; in vec3 n; in vec3 c; in float part; in vec4 a; in vec2 b; in vec3 t; in vec3 u; uniform mat4 m; uniform float pivot, spin, night, glow; uniform vec3 tint, year; out vec4 col;
  void turn(inout vec3 q, inout vec3 k, float w, float h){ float s=sin(w),o=cos(w); q=vec3(q.x,q.y*o-(q.z-h)*s,h+q.y*s+(q.z-h)*o); k=vec3(k.x,k.y*o-k.z*s,k.y*s+k.z*o); }
  void main(){ vec3 q=p, k=n; float g=b.y;
    if(part>5.5){ float f=part<6.5?g:g+3.1416; turn(q,k,-(.12+.75*max(0.,sin(f+1.9)))*step(.001,abs(g)),.45); turn(q,k,sin(f)*.52,.88); }
    else if(part>3.5) turn(q,k,sin(g)*.42*(part<4.5?1.:-1.),1.4);
    else if(part>2.5){ float s=sin(spin+g),o=cos(spin+g); q=vec3(q.x*o-(q.z-pivot)*s,q.y,pivot+q.x*s+(q.z-pivot)*o); k=vec3(k.x*o-k.z*s,k.y,k.x*s+k.z*o); }
    else if(part>.5) turn(q,k,sin(part<1.5?g:g+3.1416)*.52,.88);
    if(abs(g)>.001&&part!=3.) q.z+=abs(cos(g))*.03;
    float s=sin(a.w),o=cos(a.w); q=vec3(q.x*o-q.y*s,q.x*s+q.y*o,q.z)*b.x+a.xyz; k=normalize(vec3(k.x*o-k.y*s,k.x*s+k.y*o,k.z));
    float d=max(0.,dot(k,vec3(-.42,-.6,.68))), l=.60+.14*k.z+.36*d;
    if(c.x<-7.5) col=vec4(mix(t,vec3(1.),.75),1.);
    else if(c.x<-6.5) col=vec4(t*c.y,c.y*.55);
    else if(c.x<-5.5) col=vec4(vec3(1.,.76,.42)*c.y*night,0.);
    else if(c.x<-4.5) col=vec4(mix(vec3(.93,.95,.93)*l*tint,vec3(1.,.88,.6),night),1.);
    else if(c.x<-3.5) col=vec4(mix(mix(vec3(.10,.15,.20),vec3(.62,.76,.84),clamp(k.z*.75+d*.35,0.,1.))*tint,vec3(1.,.80,.46),night*glow),1.);
    else if(c.x<-2.5) col=vec4(vec3(.05,.09,.13)*c.y,c.y);
    else { vec3 z=c.x<-1.5?u:c.x<-.5?t:c;
      // year: x = Schnee, y = Herbstlaub, z = Blüte
      if(c.x>=0.&&c.g>c.r*1.06&&c.g>c.b*1.2){ float h=.5+.5*sin(q.x*.33+q.y*.27+q.z*.2), tree=1.-smoothstep(.70,.77,c.g); vec3 f=mix(vec3(.80,.33,.13),vec3(.95,.70,.20),h); z=mix(z,mix(mix(z,vec3(.80,.72,.42),.55),f*(.75+c.g*.5),tree),year.y); z=mix(z,vec3(1.,.74,.84),year.z*tree*step(.62,h)*.85); }
      z=mix(z,vec3(1.,1.02,1.06),year.x*smoothstep(.35,.8,k.z)*.88); col=vec4(min(vec3(1.),z*l+(c.x<-.5&&c.x>-1.5?pow(d,14.)*.22:0.))*tint,1.); }
    gl_Position=m*vec4(q,1.); }`;
  const FS = `#version 300 es
  precision mediump float; in vec4 col; out vec4 o; void main(){ o=col; }`;
  let map, gl, prog, loc, meshes = {}, anchor = null, unit = 1, world = null, my = null, on = true, colors = {}, logos = {}, last = 0, spin = 0;
  let sim = new Traffic.Sim(), marks = null, zoom = 0;

  /** Sammelt pro Modell alle Standorte in einem Feld, das wiederverwendet wird. */
  class Batch {
    constructor() { this.d = new Float32Array(STRIDE * 16); this.n = 0; this.size = 0; this.dirty = true; }
    add(x, y, z, yaw, scale, phase, t, u) { let i = this.n * STRIDE; if (i + STRIDE > this.d.length) { const e = new Float32Array(this.d.length * 2); e.set(this.d); this.d = e; } const d = this.d; d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = yaw; d[i++] = scale; d[i++] = phase; d[i++] = t[0]; d[i++] = t[1]; d[i++] = t[2]; const q = u || t; d[i++] = q[0]; d[i++] = q[1]; d[i] = q[2]; this.n++; this.dirty = true; }
  }
  const statics = {}, moving = {}, lamps = new Batch(), lights = new Batch(), doorLights = new Batch(), stops = new Batch(), blue = new Batch(); let rail = null;
  const put = (set, k) => set[k] || (set[k] = new Batch());

  function mesh(v, pivot, speed) {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), S = 40; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, S, o); }); gl.bindVertexArray(null);
    const pos = new Float32Array(v.length / 10 * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0, k = 0; i < v.length; i += 10) for (let a = 0; a < 3; a++) { const x = v[i + a]; pos[k++] = x; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
    return { vao, vb, pos, lo, hi, count: v.length / 10, pivot: pivot || 0, speed: speed || 1 };
  }
  function draw(h, batch) {
    if (!batch.n) return; gl.bindVertexArray(h.vao); if (!batch.ib) { batch.ib = gl.createBuffer(); }
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.ib);
    if (batch.dirty) { const len = batch.n * STRIDE; if (batch.size < batch.d.length) { gl.bufferData(gl.ARRAY_BUFFER, batch.d, gl.DYNAMIC_DRAW); batch.size = batch.d.length; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.d, 0, len); batch.dirty = false; }
    if (h.bound !== batch.ib) { [[4, 4, 0], [5, 2, 16], [6, 3, 24], [7, 3, 36]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, o); gl.vertexAttribDivisor(i, 1); }); h.bound = batch.ib; }
    gl.uniform1f(loc.pivot, h.pivot); if (h.pivot) gl.uniform1f(loc.spin, spin * h.speed % TAU); gl.drawArraysInstanced(gl.TRIANGLES, 0, h.count, batch.n);
  }

  // ---------- Flüssigkeit: passt Menge und Schärfe an den Rechner an ----------
  const LEVELS = [{ cars: 40, people: 70, dpr: 0.75, km: 0.4 }, { cars: 70, people: 130, dpr: 1, km: 0.55 }, { cars: 110, people: 220, dpr: 1.25, km: 0.75 }, { cars: 180, people: 360, dpr: 1.5, km: 0.75 }, { cars: 240, people: 480, dpr: 2, km: 0.75 }];
  const keep = (v) => { try { if (v === undefined) { const n = parseInt(localStorage.getItem('mt.stufe'), 10); return n >= 0 && n < LEVELS.length ? n : 2; } localStorage.setItem('mt.stufe', v); } catch (e) { /* privat */ } return 2; };
  let level = keep(), frame = 16, calm = 0, top = 4, topAt = 0, fixed = false, drawn = 0, asked = 0;
  /** Unter 48 Bildern pro Sekunde geht es eine Stufe runter. Hoch geht es erst nach 15 ruhigen Sekunden, und nicht gleich wieder auf eine Stufe, die zu viel war. */
  function pace(ms) {
    if (ms > 400 || !document.hasFocus()) return; frame += (ms - frame) * 0.04; calm += ms; if (calm < 2500 || fixed) return; const now = performance.now();
    if (frame > 21 && level > 0) { top = level - 1; topAt = now; change(top); } else if (frame < 18.6 && level < LEVELS.length - 1 && calm > 15000) { if (level >= top && now - topAt < 180000) return; top = Math.max(top, level + 1); change(level + 1); }
  }
  function change(v) { level = v; calm = 0; frame = 17; keep(v); sharp(); }
  /** Nächstes Bild anfordern: höchstens etwa 60 pro Sekunde, auch an schnelleren Bildschirmen, und nur 15, wenn das Fenster im Hintergrund liegt. */
  function later() {
    if (asked) return; asked = requestAnimationFrame(function wait() { if (performance.now() - drawn < (document.hasFocus() ? 12.4 : 62)) { asked = requestAnimationFrame(wait); return; } asked = 0; map.triggerRepaint(); });
  }
  function sharp() { const r = Math.min(devicePixelRatio || 1, LEVELS[level].dpr); if (Math.abs(map.getPixelRatio() - r) > 0.01) map.setPixelRatio(r); }

  const WIND = Object.keys(E.UNITS).filter((k) => E.UNITS[k].kind === 'wind');
  const active = () => anchor && Cargo.busy() ||
    anchor && map.getZoom() >= MINZ && ((on && map.getZoom() >= CARZ) || WIND.some((k) => statics[k] && statics[k].n));
  /** Große Gebäude werden erst gebaut, wenn das erste davon auf der Karte steht. */
  const ready = (k, m) => meshes[k] || (m = m || Buildings.LIST[k](), meshes[k] = mesh(m.v, m.pivot, m.speed));
  const layer = {
    id: 'life', type: 'custom', renderingMode: '3d',
    onAdd(m, g) {
      map = m; gl = g; prog = gl.createProgram();
      for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Shader:', gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
      ['p', 'n', 'c', 'part', 'a', 'b', 't', 'u'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog);
      loc = { m: gl.getUniformLocation(prog, 'm'), pivot: gl.getUniformLocation(prog, 'pivot'), spin: gl.getUniformLocation(prog, 'spin'), night: gl.getUniformLocation(prog, 'night'), glow: gl.getUniformLocation(prog, 'glow'), tint: gl.getUniformLocation(prog, 'tint'), year: gl.getUniformLocation(prog, 'year') }; Facade.init(gl); Decals.init(gl); Aim.init(gl);
      const M = Models, make = { eiswagen: M.iceTruck(), stromspeicher: M.storage(), brunnen: M.well(), front: M.front(), sign: M.sign(), crate: M.crate(), mast: M.mast(), spark: M.spark() };
      make.depot = M.depot(); for (const k in Rigs.MAKE) { make['rig:' + k] = Rigs.MAKE[k](); make['rigf:' + k] = Rigs.MAKE[k](true); } make.sattelShadow = M.shadow(new M.Mesh(), 1.4, 7.1, 0.42);
      for (const k in M.UNITS) make[k] = M.UNITS[k]();
      M.CARS.forEach((k) => { make['c' + k] = M.car(k); make['d' + k] = M.car(k, true); }); M.PEOPLE.forEach((o, i) => { make['p' + i] = M.person(o); make['q' + i] = M.person(o, true); });
      make.roof1 = M.roof1(); make.roof2 = M.roof2(); make.lamp = M.lamp(); make.lampLight = M.light(6.5); make.puff = new M.Mesh().ball(0, 0, 0, 1, 'T', 9, 0.85); make.beamLight = M.beam();
      Object.assign(make, { cbus: City.bus(), dbus: City.bus(true), cpolizei: City.police(), dpolizei: City.police(true), crtw: City.ambulance(), drtw: City.ambulance(true), cfeuerwehr: City.fire(), dfeuerwehr: City.fire(true), halte: City.stop(), zugkopf: City.wagon(true), zugwagen: City.wagon(false) });
      for (let i = 0; i < 3; i++) make['hund' + i] = City.dog(i); BIKERS.forEach((o, i) => { make['rad' + i] = City.cyclist(o); make['radf' + i] = City.cyclist(o, true); }); make.busShadow = M.shadow(new M.Mesh(), 1.4, 5.9, 0.42); make.zugShadow = M.shadow(new M.Mesh(), 1.8, 9.4, 0.4);
      make.carShadow = M.shadow(new M.Mesh(), 1.02, 2.4, 0.42); make.lkwShadow = M.shadow(new M.Mesh(), 1.35, 4.1, 0.42); make.manShadow = M.shadow(new M.Mesh(), 0.3, 0.3, 0.34);
      for (const k in make) ready(k, make[k]);
    },
    render(g, args) {
      drawn = performance.now(); zoom = map.getZoom(); if (!anchor || zoom < MINZ) return;
      const now = performance.now(), ms = now - last, dt = Math.min(0.1, ms / 1000); last = now; spin = (spin + dt * 1.3) % (TAU * 10);
      const live = on && zoom >= CARZ; Cargo.step(dt, live); if (live) { pace(ms); try { step(dt); } catch (e) { console.warn('Verkehr neu gestartet:', e); sim = new Traffic.Sim(); sig = ''; full = false; } collect(); }
      if (now - turned > 1000) { grow(); follow(); }
      const M = args.defaultProjectionData.mainMatrix, [ax, ay] = anchor.m, m = new Float32Array(16);
      for (let r = 0; r < 4; r++) { m[r] = M[r] * unit; m[4 + r] = -M[4 + r] * unit; m[8 + r] = M[8 + r] * unit; m[12 + r] = M[r] * ax + M[4 + r] * ay + M[12 + r]; }
      const sky = Sky.state; g.useProgram(prog); g.uniformMatrix4fv(loc.m, false, m); g.uniform3fv(loc.tint, Sky.on ? sky.tint : [1, 1, 1]); g.uniform1f(loc.night, sky.night); g.uniform3fv(loc.year, year); g.uniform1f(loc.glow, 1); g.disable(g.CULL_FACE);
      if (live && zoom > 15.4) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false); if (marks && marks.count) draw(marks, marks.one); for (const k of ['carShadow', 'lkwShadow', 'manShadow', 'busShadow', 'zugShadow', 'sattelShadow']) if (moving[k]) draw(meshes[k], moving[k]); if (sky.night > 0.05) { if (lights.n) draw(meshes.lampLight, lights); if (doorLights.n) draw(meshes.lampLight, doorLights); if (moving.beamLight) draw(meshes.beamLight, moving.beamLight); } g.depthMask(true); }
      if (zoom > WINZ && Facade.count) { Facade.draw(m, sky.tint, sky.night, clock); g.useProgram(prog); }
      g.disable(g.BLEND); for (const k in statics) if (statics[k].n) draw(ready(k), statics[k]); if (plans) drawPlan(g, m, Sky.on ? sky.tint : [1, 1, 1]);
      if (live && zoom > 15.4) { if (lamps.n) draw(meshes.lamp, lamps); if (stops.n) draw(meshes.halte, stops); } if (rail && rail.count && zoom > 14.8) draw(rail, rail.one); g.uniform1f(loc.glow, 0); g.uniform3f(loc.year, 0, 0, 0);
      if (live) for (const k in moving) if (!/Shadow$|Light$/.test(k)) draw(ready(k), moving[k]);
      if (zoom > 14.8) { Decals.draw(m, Sky.on ? sky.tint : [1, 1, 1], sky.night, live ? ['fest', 'tuer', 'lkw'] : ['fest', 'tuer']); g.useProgram(prog); }
      if (wires && wires.count && zoom > 14.6) draw(wires, wires.one); g.enable(g.BLEND);
      if (live && zoom > 15) { sparks.n = 0; sparks.dirty = true; Power.flow(clock + now - clockAt, dt, local(map.getCenter()), 500 * 2 ** Math.max(0, 16.5 - zoom), (x, y, z, s, c) => sparks.add(x, y, z, 0, s * clamp(1.5 + (17.5 - zoom) * 0.7, 1, 3.6), 0, c), (k) => meshes[k].pivot || 10); if (sparks.n) { g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false); draw(meshes.spark, sparks); g.depthMask(true); } }
      if (live && blue.n) { g.blendFunc(g.ONE, g.ONE); g.depthMask(false); draw(meshes.spark, blue); g.depthMask(true); }
      if (live && party === 'silvester' && zoom > 13.5) { boom.n = 0; boom.dirty = true; Festive.sparks(now / 1000, local(map.getCenter()), (x, y, z, s, c) => boom.add(x, y, z, 0, s * clamp(1 + (17 - zoom) * 0.35, 0.8, 2.2), 0, c)); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.depthMask(false); draw(meshes.spark, boom); g.depthMask(true); }
      eye = m; if (aims.length) {
        for (const t of aims) t.alpha = Math.min(1, (now - t.at) / 140 + 0.15); g.useProgram(prog);
        Aim.draw(m, aims, map.getPixelRatio(), (list) => { g.useProgram(prog); g.uniformMatrix4fv(loc.m, false, m); for (const p of list) { single.n = 0; single.add(p.x, p.y, p.z, p.yaw, p.scale, p.phase, [1, 1, 1]); draw(p.mesh, single); } }); if (aims.some((t) => t.alpha < 1)) later();
      }
      g.bindVertexArray(null); if (active()) later();
    },
  };

  // ---------- Zeigen: was steht unter der Maus? ----------
  let eye = null, aims = [], spots = null; const groups = { hover: null, pick: null };
  /** Alle Modelle, die man antippen kann: Firma oder Großlager mit den Teilen, aus denen sie bestehen. */
  function targets() {
    if (spots) return spots; spots = []; if (!world || !anchor) return spots; const all = []; for (const k in statics) if (!/^(sign|roof|deko:|bau:)/.test(k)) { const d = statics[k].d; for (let i = 0; i < statics[k].n; i++) { const o = i * STRIDE; all.push({ x: d[o], y: d[o + 1], z: d[o + 2], yaw: d[o + 3], scale: d[o + 4], phase: d[o + 5], mesh: ready(k) }); } }
    const at = (p) => { const q = local(p); return all.filter((s) => Math.abs(s.x - q[0]) < 0.02 && Math.abs(s.y - q[1]) < 0.02); }, add = (o, p) => { const l = at(p); if (l.length) spots.push(Object.assign(o, { pieces: l })); };
    for (const b of world.buildings) { if (!b.house) add({ firm: b.id }, b.pos); for (const u of b.units || []) add({ firm: b.id, unit: true }, [u[1], u[2]]); }
    for (const d of world.depots || []) if (d.set) add({ depot: d.id }, d.pos); return spots;
  }
  const hull = (rings, top, pos) => { const z = lift(pos); return { rings: rings.map((r) => r.map(local)), z, top: z + top }; };
  /** Umriss einer eigenen oder fremden Firma, für die Auswahl. */
  function shape(id) { const b = world && anchor && world.buildings.find((x) => x.id === id); if (!b) return null; if (b.house) return { firm: id, hulls: [hull([b.house.ring], b.house.height + 0.8, b.pos)] }; return targets().find((t) => t.firm === id && !t.unit) || null; }
  /** Nächste Firma oder nächstes Großlager auf dem Strahl durch den Bildpunkt. house = echtes Haus, das dort zu sehen ist. */
  function pick(point, house) {
    if (!eye || !world || zoom < 15) return null; const c = map.getCanvas(), r = Aim.ray(eye, point.x / c.clientWidth * 2 - 1, 1 - point.y / c.clientHeight * 2); if (!r) return null; let best = null, far = Infinity;
    for (const t of targets()) for (const p of t.pieces) { const d = Aim.hitPiece(r, p); if (d < far) { far = d; best = t; } }
    for (const b of world.buildings) if (b.house) { const q = local(b.pos); if (Math.hypot(...q) > 4000) continue; const u = hull([b.house.ring], b.house.height + 0.8, b.pos), d = Aim.hitHouse(r, u.rings[0], u.z, u.top); if (d < far) { far = d; best = { firm: b.id, hulls: [u] }; } }
    if (house) { const u = (house.hulls || [[house.ring]]).map((k) => hull(k, house.height + 0.5, house.pos)); if (!best || Math.min(...u.map((k) => Aim.hitHouse(r, k.rings[0], k.z, k.top))) < far - 1) return { house, hulls: u }; }
    return best;
  }
  /** Vorderstes echtes Haus aus der Liste. Die Umrisse in Metern werden gemerkt, bis der Ankerpunkt wandert. */
  let flatRings = new WeakMap(), flatFor = null;
  function house(point, list) {
    const c = map.getCanvas(), r = eye && zoom >= MINZ && Aim.ray(eye, point.x / c.clientWidth * 2 - 1, 1 - point.y / c.clientHeight * 2); if (!r) return null; if (flatFor !== anchor) { flatFor = anchor; flatRings = new WeakMap(); }
    const cells = hilly(); let best = null, far = Infinity; for (const h of list) {
      let q = flatRings.get(h); if (!q) { const ring = h.ring.map(local), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); flatRings.set(h, q = { ring, lo: [Math.min(...xs), Math.min(...ys)], hi: [Math.max(...xs), Math.max(...ys)] }); }
      const z = cells ? lift(h.pos || h.ring[0]) : 0; if (Aim.box(r.o, r.d, [...q.lo, z + h.base], [...q.hi, z + h.height + 0.5]) >= far) continue; const d = Aim.hitHouse(r, q.ring, z + h.base, z + h.height + 0.5); if (d < far) { far = d; best = h; }
    }
    return best;
  }
  /** Zieht die Linie. what = hover (unter der Maus) oder pick (Fenster ist offen). */
  function mark(what, t, color) {
    const old = groups[what]; if (!t && !old) return; groups[what] = t && { pieces: t.pieces, hulls: t.hulls, color: hex(color), at: old && old.key === t.key ? old.at : performance.now(), key: t.key, alpha: 1 };
    const { hover, pick: p } = groups; aims = [p, hover && !(p && p.key === hover.key) && hover].filter(Boolean); if (map) map.triggerRepaint();
  }

  // ---------- Ort und Welt ----------
  const local = (p) => { const q = maplibregl.MercatorCoordinate.fromLngLat(p); return [(q.x - anchor.m[0]) / unit, -(q.y - anchor.m[1]) / unit]; };
  function setAnchor(c) {
    const q = maplibregl.MercatorCoordinate.fromLngLat(c), old = anchor && { m: anchor.m, unit, sim }; anchor = { c, m: [q.x, q.y] }; unit = q.meterInMercatorCoordinateUnits(); sim = new Traffic.Sim(); sig = ''; full = false;
    if (old) {                       // Autos und Leute von eben behalten ihren Platz auf der Erde
      const k = old.unit / unit, mx = (old.m[0] - anchor.m[0]) / unit, my = -(old.m[1] - anchor.m[1]) / unit, past = old.sim.past, go = (o) => { for (const [a, b] of [['x', 'y'], ['fx', 'fy'], ['rx', 'ry']]) if (o[a] !== undefined) { o[a] = o[a] * k + mx; o[b] = o[b] * k + my; } return Math.hypot(o.x, o.y) < 9000; };
      sim.past = { cars: past.cars.concat(old.sim.cars.filter((c) => !c.job)).filter(go), walkers: past.walkers.concat(old.sim.walkers.filter((w) => !w.hidden && !w.free)).filter(go) };
    }
    Cargo.moved(); place();
  }
  const hilly = () => map.getTerrain && map.getTerrain(), lift = (p) => (hilly() ? map.queryTerrainElevation(p) || 0 : 0);
  const height = (x, y) => map.queryTerrainElevation(new maplibregl.MercatorCoordinate(anchor.m[0] + x * unit, anchor.m[1] - y * unit).toLngLat()) || 0;
  /** Plätze für Solarmodule auf einem Dach: Raster entlang der längsten Hauswand, mit Abstand zum Rand. */
  function roofSpots(b) {
    const p = b.house.ring.map(local), n = p.length - 1; let L = 0, yaw = 0; for (let i = 0; i < n; i++) { const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dy); if (l > L) { L = l; yaw = Math.atan2(dy, dx); } }
    if (Math.cos(yaw) < 0) yaw += Math.PI; const s = Math.sin(yaw), c = Math.cos(yaw), q = p.map(([x, y]) => [x * c + y * s, y * c - x * s]), x0 = Math.min(...q.map((v) => v[0])), x1 = Math.max(...q.map((v) => v[0])), y0 = Math.min(...q.map((v) => v[1])), y1 = Math.max(...q.map((v) => v[1])), all = [];
    const free = (x, y) => [[-1.6, -1.5], [1.6, -1.5], [1.6, 1.5], [-1.6, 1.5]].every(([a, d]) => Kinds.inside([x + a, y + d], q));
    for (let y = y0 + 1.8; y < y1 - 1.4; y += 2.7) for (let x = x0 + 1.9; x < x1 - 1.5; x += 2.75) if (free(x, y)) all.push([x * c - y * s, x * s + y * c, yaw]);
    const max = E.roofPanels(b), k = Math.max(1, all.length / max); return all.filter((_, i) => Math.floor(i / k) !== Math.floor((i - 1) / k));
  }
  let shops = [], plans = null, wires = null, clockAt = 0; const sparks = new Batch(), boom = new Batch();
  // Jahreszeit am Ort: [Schnee, Herbstlaub, Blüte], dazu das laufende Fest. Ändert sich das Bild, wird neu geschmückt.
  let year = [0, 0, 0], party = '', dress0 = '';
  /** Rauch und Dampf aus Schornsteinen. Mit Filter kommt nur noch wenig heraus. */
  /** Eigene Fahrzeuge stehen auf dem Betriebshof, bis sie gebraucht werden. Mit Fahrer sind sie zwischendurch unterwegs. */
  let yards = [], posts = [], ranks = [], sites = [];
  const HR = Highrise, time = () => clock + performance.now() - clockAt, crane = (s) => { const b = s.b, S = E.estate.storeys(b, time()); return HR.FOOT + S.up * HR.H + 9; };
  /** Hochhaus aus Etagen. Beim Bauen stehen unten fertige Etagen, darüber der Rohbau, daneben der Kran. */
  function tower(b, x, y, z, c) {
    const k = b.type, S = E.estate.storeys(b, time()), F = HR.FOOT, H = HR.H, site = b.work && b.work.k !== 'reno', first = site && b.work.k === 'bau', add = (n, h, yaw) => put(statics, n).add(x, y, z + h, yaw || 0, 1, 0, c);
    if (!first || S.glass > 0) add('turm:fuss:' + k, 0.02); else if (S.up) for (let i = 0; i < 2; i++) add('turm:roh:' + k, 0.15 + i * F / 2.05);
    for (let i = 0; i < S.up; i++) add(i < S.glass ? 'turm:etage' + i % 2 + ':' + k : 'turm:roh:' + k, F + i * H); if (!site) add('turm:dach:' + k, F + S.all * H);
    if (site) { if (first) put(statics, 'bau:platz').add(x, y, z, 0, 1, 0, c); const top = F + S.up * H + 9, [cx, cy] = spot(k); for (let h = 0; h < top; h += 3) put(statics, 'bau:mast').add(x + cx, y + cy, z + h, 0, 1, 0, c); }
  }
  const spot = (k) => [-HR.SIZE[k][0] / 2 - 2.6, 4];
  /** Gerüst rund um ein echtes Haus: Felder an jeder Wand, höchstens 400. */
  function scaffolds(b, z, c) {
    const r = b.house.ring.map(local), n = r.length - 1, cx = r.slice(1).reduce((s, p) => s + p[0], 0) / n, cy = r.slice(1).reduce((s, p) => s + p[1], 0) / n; let area = 0, count = 0; for (let i = 0; i < n; i++) area += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; const sign = area > 0 ? 1 : -1, floors = Math.max(1, Math.round(b.house.height / 3) + (b.work.k === 'stock' ? 1 : 0)), walls = []; let long = null;
    for (let i = 0; i < n; i++) { const a = r[i], d = r[i + 1], x = d[0] - a[0], y = d[1] - a[1], l = Math.hypot(x, y); if (l < 3) continue; const w = { a, x: x / l, y: y / l, ox: y / l * sign, oy: -x / l * sign, l }; walls.push(w); if (!long || l > long.l) long = w; }
    for (const w of walls.sort((p, q) => q.l - p.l)) { const m = Math.floor(w.l / 2.6), rest = (w.l - m * 2.6) / 2, yaw = Math.atan2(-w.ox, w.oy) + Math.PI; if (count + m * floors > 400) continue; for (let k = 0; k < m; k++) for (let f = 0; f < floors; f++, count++) { const u = rest + 1.3 + k * 2.6; put(statics, 'bau:geruest' + ((k * 7 + f * 3 + (b.work.k === 'reno' ? 1 : 0)) % 5 < 2 ? 1 : 0)).add(w.a[0] + w.x * u + w.ox * 0.75, w.a[1] + w.y * u + w.oy * 0.75, z + f * 3, yaw, 1, 0, c); } }
    const s = sites[sites.length - 1]; s.wall = long; s.floors = floors; s.cx = cx; s.cy = cy; if (b.work.k === 'stock' && long) { s.crane = [long.a[0] + long.x * long.l / 2 + long.ox * 4, long.a[1] + long.y * long.l / 2 + long.oy * 4]; s.top = b.house.height + 13; for (let h = 0; h < s.top; h += 3) put(statics, 'bau:mast').add(s.crane[0], s.crane[1], z + h, 0, 1, 0, c); }
  }
  /** Leben auf der Baustelle: der Kran dreht sich, Leute laufen herum, Schweißfunken blitzen. */
  function building(near) {
    const T = performance.now() / 1000; for (const s of sites) {
      const b = s.b, k = b.type, tw = !b.house; let at = null, top = 0; if (tw && b.work.k !== 'reno') { const o = spot(k); at = [s.x + o[0], s.y + o[1]]; top = Math.ceil(crane(s) / 3) * 3; } else if (s.crane) { at = s.crane; top = Math.ceil(s.top / 3) * 3; }
      if (at) { const yaw = (tw ? -1.7 : Math.atan2(-(s.cx - at[0]), s.cy - at[1])) + Math.sin(T * 0.13 + s.x) * 1.15, drop = 2.2 + Math.sin(T * 0.21) * 1.6; put(moving, 'bau:arm').add(at[0], at[1], s.z + top, yaw, 1, 0, s.c); put(moving, 'bau:haken').add(at[0] - Math.sin(yaw) * 17, at[1] + Math.cos(yaw) * 17, s.z + top - 5.2 - drop, yaw + 0.4, 1, 0, s.c); }
      if (!near) continue; const man = (i, x, y, z, yaw, go) => put(moving, 'bau:mann' + i % 2).add(x, y, z, yaw, 1.15, go ? T * 6 % TAU + 0.01 : 0, i % 3 ? [0.98, 0.5, 0.12] : [0.95, 0.8, 0.1], [0.2, 0.28, 0.4]);
      if (tw) { const S = E.estate.storeys(b, time()), [w, d] = HR.SIZE[k], up = S.up ? HR.FOOT + S.up * HR.H + 0.02 : 0.16, walk = (i, r, cx, cy, z) => { const p = T * 0.16 + i * 1.7, x = Math.sin(p) * r, dir = Math.cos(p) > 0 ? 1 : -1; man(i, s.x + cx + x, s.y + cy, s.z + z, -dir * Math.PI / 2, true); };
        for (let i = 0; i < 4; i++) walk(i, w * 0.36, 0, (i - 1.5) * d * 0.21, up); for (let i = 4; i < 7; i++) walk(i, 6, 3, -13 - (i - 4) * 1.6, 0.16); if (Math.sin(T * 9) > 0.2 && Math.sin(T * 0.7) > 0) blue.add(s.x + w * 0.3, s.y - d * 0.42, s.z + up + 0.4, 0, 1.5 + Math.sin(T * 40), 0, [1, 0.75, 0.35]); }
      else if (s.wall) { const w = s.wall; for (let i = 0; i < Math.min(5, s.floors); i++) { const p = T * 0.14 + i * 2.1, u = w.l / 2 + Math.sin(p) * w.l * 0.38, dir = Math.cos(p) > 0 ? 1 : -1; man(i, w.a[0] + w.x * u + w.ox * 1.25, w.a[1] + w.y * u + w.oy * 1.25, s.z + (i + 1) * 3 - 0.02, Math.atan2(-w.x * dir, w.y * dir), true); } }
    }
  }
  /** Zeichnet neu, sobald eine Etage dazukommt. */
  let grown = ''; const grow = () => { if (!sites.length) return; const k = sites.map((s) => (s.b.house ? '' : Object.values(E.estate.storeys(s.b, time())).join())).join('|'); if (k !== grown) { const first = !grown; grown = k; if (!first) place(); } };
  function parked(L) {
    for (const y of ranks) { const l = Works.SPOTS[y.b.type], kind = E.TYPES[y.b.type].svc, n = Math.min(l.length, E.services.cars(y.b) - Rides.out(y.b.id)); for (let k = 0; k < n; k++) { const x = y.x + l[k][0] * y.big, q = y.y + l[k][1] * y.big, yaw = l[k][2] ? -Math.PI / 2 : kind === 'muell' ? Math.PI : 0; put(moving, 'rigf:' + kind).add(x, q, y.z + 0.17 * y.big, yaw, y.big, 0, y.c); } }
    for (const y of posts) { const out = [...Courier.tours.values()].filter((t) => t.b.id === y.b.id && t.x !== undefined).length, n = Engine.webshop.vans(y.b) - out; for (let k = 0; k < Math.min(6, n); k++) { const x = y.x + (-25.5 + k * 6.2) * y.big, z = y.y - 8 * y.big; put(moving, 'rigf:paket').add(x, z, y.z + 0.17 * y.big, 0, y.big, 0, y.c); put(moving, 'carShadow').add(x, z, y.z + 0.17 * y.big, 0, y.big, 0, [0, 0, 0]); } }
    const list = Life.trucks || [], now = clock + performance.now() - clockAt; let i = 0; for (const y of yards) { if (y.b.owner !== my) continue; const n = Rigs.SPOTS.length; for (let k = 0; k < n && i < list.length; i++) { const t = list[i]; if (t.until > now || (t.driver && !t.stop && (now / 60000 + i * 0.37) % 1 < 0.6)) continue; const s = Rigs.SPOTS[k++], big = y.big, kind = t.k || 'lkw', x = y.x + s[0] * big, v = y.y + (s[1] - (kind === 'sattel' ? 3 : 0)) * big; put(moving, 'rig:' + kind).add(x, v, y.z + 0.17, Math.PI, 1, 0, y.c); } }
  }
  let stacks = []; const tops = {}, topsOf = (k) => tops[k] || (tops[k] = (Buildings.LIST[k] && Buildings.LIST[k]().tops) || []);
  function smoke() {
    const t0 = performance.now() / 1000, c = local(map.getCenter()), R = 700 * 2 ** Math.max(0, 16.5 - zoom), w = E.weather([anchor.c.lng, anchor.c.lat], clock).wind, d = 1 - Sky.state.night * 0.62;
    for (const s of stacks) {
      if (Math.abs(s.x - c[0]) > R || Math.abs(s.y - c[1]) > R) continue; const run = s.b.my ? (s.b.my.on ? s.b.my.run || 0 : 0) : 0.6; if (run < 0.05) continue; const n = s.steam ? 7 : s.b.filter ? 4 : 9, g = s.steam || s.b.filter ? 0.96 : 0.56, col = s.steam || s.b.filter ? [g * d, g * d, g * d] : [g * d, 0.53 * d, 0.5 * d];
      for (let i = 0; i < n; i++) { const t = (t0 / (s.steam ? 9 : 7) + i / n + s.x * 0.01) % 1, k = t * t, h = Math.sin(i * 2.4 + t * 3) * s.r * t; put(moving, 'puff').add(s.x + k * 16 * w + h, s.y + k * 6 * w + h * 0.5, s.z + t * (s.steam ? 13 : 17), i, s.r * (0.75 + t * (s.steam ? 1 : 1.7)) * Math.min(1, (1 - t) * 3.5, 0.3 + t * 6) * (0.5 + run * 0.5), 0, col); }
    }
  }
  function calendar() {
    if (!map) return; const c = map.getCenter(), pos = [c.lng, c.lat], now = clock + performance.now() - clockAt, C = E.calendar, l = C.leaves(pos, now); year = Sky.on ? [C.snow(pos, now), l.fall, l.bloom] : [0, 0, 0]; party = C.festival(now); const k = party + C.season(pos, now); if (k !== dress0) { dress0 = k; if (world) place(); } GameMap.paintYear(year);
  }
  /** Kabel und Masten aller Stromspeicher in der Umgebung. */
  function cables() {
    const v = Power.place(world.buildings.filter((b) => b.units && ((b.units.length) || (b.poles || []).length) && local(b.pos).every((x) => Math.abs(x) < 5000)), local, lift, (x, y, z, yaw, b) => put(statics, 'mast').add(x, y, z, yaw, 1, 0, hex(b.owner === E.NPC ? GameMap.KIND.gewerbe : colors[b.owner] || '#d93a26')));
    if (wires) { gl.deleteVertexArray(wires.vao); gl.deleteBuffer(wires.vb); gl.deleteBuffer(wires.one.ib); } wires = mesh(v); wires.one = new Batch(); wires.one.add(0, 0, 0, 0, 1, 0, [1, 1, 1]);
  }
  let cozy = []; const has = (t) => !!meshes[t] || !!Buildings.LIST[t];
  /** Vorschau beim Bauen: Felder am Boden und getönte Modelle. o = null räumt sie weg. */
  let flat = null; const single = new Batch();
  function plan(o) {
    plans = o && anchor ? { tiles: new Float32Array(o.tiles), fresh: true, first: o.first, models: o.models.filter((x) => has(x.type)).map((x) => { const p = local(x.pos), van = x.type === 'eiswagen'; return { k: x.type, tint: x.tint, at: [p[0], p[1], lift(x.pos), van ? Math.PI / 2 : x.yaw !== undefined ? x.yaw : x.pos[1] < 0 && E.UNITS[x.type] && E.UNITS[x.type].kind === 'solar' ? Math.PI : 0, van ? 1.25 : 1, 0, hex(x.color)] }; }) } : null;
    if (map) map.triggerRepaint();
  }
  function drawPlan(g, m, sky) {
    if (!flat) {
      const p = g.createProgram(); for (const [k, src] of [[g.VERTEX_SHADER, '#version 300 es\nin vec3 p; in vec4 k; uniform mat4 m; out vec4 c; void main(){ c=k; gl_Position=m*vec4(p,1.); }'], [g.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; in vec4 c; out vec4 o; void main(){ o=c; }']]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); }
      g.bindAttribLocation(p, 0, 'p'); g.bindAttribLocation(p, 1, 'k'); g.linkProgram(p); flat = { p, m: g.getUniformLocation(p, 'm'), vao: g.createVertexArray(), vb: g.createBuffer() };
      g.bindVertexArray(flat.vao); g.bindBuffer(g.ARRAY_BUFFER, flat.vb); [[0, 3, 0], [1, 4, 12]].forEach(([i, n, off]) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 28, off); });
    }
    g.bindVertexArray(flat.vao); if (plans.fresh) { g.bindBuffer(g.ARRAY_BUFFER, flat.vb); g.bufferData(g.ARRAY_BUFFER, plans.tiles, g.DYNAMIC_DRAW); plans.fresh = false; }
    g.useProgram(flat.p); g.uniformMatrix4fv(flat.m, false, m); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.drawArrays(g.TRIANGLES, 0, plans.tiles.length / 7); g.enable(g.DEPTH_TEST);   // auch durch Häuser hindurch sichtbar
    g.disable(g.BLEND); g.useProgram(prog); for (const x of plans.models) { single.n = 0; single.add(...x.at); g.uniform3fv(loc.tint, x.tint); draw(ready(x.k), single); }
    g.bindVertexArray(flat.vao); g.useProgram(flat.p); g.enable(g.BLEND); g.depthMask(false); g.drawArrays(g.TRIANGLES, plans.first, plans.tiles.length / 7 - plans.first); g.depthMask(true); g.disable(g.BLEND); g.useProgram(prog); g.uniform3fv(loc.tint, sky);   // noch einmal über den Boden des Modells
  }
  const plates = [], HOMES = ['#c9764f', '#8a9a5b', '#5f7f95', '#b5533c', '#a98a5a', '#6f8f86']; let fields = [];
  /** Schild auf einem Mast, von beiden Seiten lesbar. */
  function post(x, y, z, c, logo, k) { put(statics, 'sign').add(x, y, z, 0, k, 0, c); for (const e of [-1, 1]) plates.push([x, y + e * 0.09 * k, z + 3.55 * k, 0, e, 0.7 * k, c, logo, 1]); }
  function place() {
    plates.length = 0; cozy = []; spots = null;
    for (const k in statics) { statics[k].n = 0; statics[k].dirty = true; } const old = new Map(shops.map((s) => [s.b.id, s])); shops = []; if (!world || !anchor) return;
    stacks = []; yards = []; posts = []; ranks = []; sites = [];
    for (const b of world.buildings) {
      const p = local(b.pos); if (Math.abs(p[0]) > 4000 || Math.abs(p[1]) > 4000) continue;
      const c = hex(b.owner === E.NPC ? GameMap.KIND.gewerbe : colors[b.owner] || '#d93a26'), z = lift(b.pos), big = 1 + (b.level - 1) * 0.08, t = E.TYPES[b.type], was = old.get(b.id), base = { b, z, color: c, slots: was ? was.slots : [], pull: was && was.b.pos[0] === b.pos[0] && was.b.pos[1] === b.pos[1] ? was.pull : E.siteInfo(b.pos).demand * Math.sqrt(b.level) };
      if (b.type === 'eiswagen') { put(statics, 'eiswagen').add(p[0], p[1], z, Math.PI / 2, 1.25 * big, 0, c); shops.push(Object.assign(base, { door: [p[0], p[1] - 2.9 * big], open: true, out: [0, -1] })); if (logos[b.owner]) post(p[0] + 4 * big, p[1] - 2 * big, z, c, logos[b.owner], 1); }
      else {
        if (b.work) sites.push({ b, x: p[0], y: p[1], z, c }); if (b.work && b.house) scaffolds(b, z, c); if (!b.house && has(b.type)) { if (t.tower) tower(b, p[0], p[1], z, c); else put(statics, Tower.model(b, clock)).add(p[0], p[1], z, 0, big, 0, c); if (b.type === 'betriebshof') yards.push({ b, x: p[0], y: p[1], z, big, c }); if (t.svc) ranks.push({ b, x: p[0], y: p[1], z, big, c }); if (b.type === 'paketzentrum') posts.push({ b, x: p[0], y: p[1], z, big, c }); if (b.on !== false) for (const s of topsOf(b.type)) stacks.push({ b, x: p[0] + s[0] * big, y: p[1] + s[1] * big, z: z + s[2] * big, r: s[3] * big, steam: s[4] }); if (logos[b.owner]) { const [hw, hd] = E.spaceOf(b.type, b.level); const k = hw > 20 ? 2 : hw > 8 ? 1.4 : 1; post(p[0] - hw + 1.2 * k, p[1] - hd + k, z, c, logos[b.owner], k); } }
        if ((t.sell || t.guests) && b.owner !== E.NPC) shops.push(Object.assign(base, t.mobile || !b.house && !E.needsHouse(t) ? { door: [p[0], p[1] - (t.mobile ? 3.4 : E.SPACE[b.type][1] * 0.9) * big], open: true, out: [0, -1] } : { door: null, open: false, at: p }));
      }
      if (b.roof && b.house) for (const q of roofSpots(b)) put(statics, 'roof' + b.roof).add(q[0], q[1], z + b.house.height + 0.8, q[2], 1, 0, c);
      for (const x of b.deko || []) { const q = local([x[1], x[2]]), zz = lift([x[1], x[2]]); put(statics, 'deko:' + x[0]).add(q[0], q[1], zz, x[3], 1, 0, c); if (x[0] === 'schild' && logos[b.owner]) for (const e of [-1, 1]) plates.push([q[0] - Math.sin(x[3]) * e * 0.17, q[1] + Math.cos(x[3]) * e * 0.17, zz + 2.35, -Math.sin(x[3]) * e, Math.cos(x[3]) * e, 0.62, c, logos[b.owner], 1]); if (x[0] === 'laterne') cozy.push([q[0], q[1], zz]); }
      for (const s of b.stops || []) { const q = local(s); put(statics, 'haltepunkt').add(q[0], q[1], lift(s), 0, 1.15, 0, c); }
      for (const u of b.units || []) { const q = local([u[1], u[2]]), zz = lift([u[1], u[2]]); put(statics, u[0]).add(q[0], q[1], zz, E.UNITS[u[0]].kind === 'solar' && b.pos[1] < 0 ? Math.PI : 0, 1, u[1] * 5e4 % 6, c); }
    }
    for (const d of world.depots || []) if (d.set) { const p = local(d.pos); if (Math.abs(p[0]) < 4000 && Math.abs(p[1]) < 4000) put(statics, 'depot').add(p[0], p[1], lift(d.pos), d.yaw, d.k, 0, hex(E.DEPOTS[d.n].color)); }
    for (const h of world.homes || []) { const p = local(h.pos), n = Math.abs(Math.round(h.pos[0] * 1e5 + h.pos[1] * 1e5)); if (Math.abs(p[0]) < 4000 && Math.abs(p[1]) < 4000) put(statics, 'mietshaus').add(p[0], p[1], lift(h.pos), h.yaw, 1, 0, hex(HOMES[n % HOMES.length])); }
    fields = world.buildings.filter((b) => b.fleet && E.TYPES[b.type].line === 'luft').map((b) => ({ b, p: local(b.pos), z: lift(b.pos), k: 1 + (b.level - 1) * 0.08, c: hex(colors[b.owner] || '#d93a26') })).filter((f) => Math.abs(f.p[0]) < 4000 && Math.abs(f.p[1]) < 4000);
    Decals.set('fest', plates); if (gl) cables(); follow(); if (sim.foot) doors(); if (map) map.triggerRepaint();
  }
  /** Sonnenfolger zeigen von Osten nach Westen immer zur Sonne, nachts nach vorn. */
  let clock = Date.now(), turned = 0;
  function follow() {
    const s = statics.solar3; turned = performance.now(); if (!s || !s.n) return;
    const lng = anchor.c.lng, lat = anchor.c.lat, h = (((clock % E.DAY_MS) / E.DAY_MS * 24 + lng / 15 + 24) % 24 - 12) / 12 * Math.PI, a = E.sunAt([lng, lat], clock) > 0 ? Math.max(-1.3, Math.min(1.3, h)) : 0, yaw = lat < 0 ? Math.PI + a : -a;
    for (let i = 0; i < s.n; i++) s.d[i * STRIDE + 3] = yaw; s.dirty = true;
  }
  function setWorld(w, id) { world = w; my = id; colors = {}; logos = {}; w.players.forEach((p) => { colors[p.id] = p.color; logos[p.id] = p.logo; }); place(); }

  // ---------- Straßennetz aus den Kartendaten ----------
  let sig = '', full = false;
  /** Kartenteile überlappen am Rand. Hier wird genau an der Kante geschnitten, damit nichts doppelt ist. */
  function clip(pts, x0, y0, x1, y1) {
    const out = []; let cur = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true;
      for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r; } }
      if (!ok || t0 >= t1) { cur = null; continue; }
      if (!cur || t0 > 0) { cur = [[a[0] + dx * t0, a[1] + dy * t0]]; out.push(cur); } cur.push([a[0] + dx * t1, a[1] + dy * t1]); if (t1 < 1) cur = null;
    }
    return out;
  }
  function roads() {
    const mid = local(map.getCenter()), c = map.getContainer(), R = clamp(Math.hypot(c.clientWidth, c.clientHeight) * 0.55 * 78271.5 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** map.getZoom(), 420, 850);
    const o = map.getCenter(), lines = Cargo.roads([o.lng, o.lat], R); if (!lines) { sig = ''; return; }
    if (Math.hypot(mid[0] - sim.mid[0], mid[1] - sim.mid[1]) > R * 0.6) full = false; if (!sim.setRoads(lines, mid, R, Cargo.edge)) full = false; paintMarks(); plantLamps(); busStops(); layRails(mid, R); doors(); windows();
  }
  /** Haltestellen am Straßenrand, mit Wartenden davor. */
  function busStops() {
    stops.n = 0; stops.dirty = true; sim.halts = new Map(); const q = [0, 0, 0, 0]; for (const L of sim.lanes) if (L.stop) {
      if (L.idx) continue; Traffic.at(L, L.stop - 3, q); const l = L.link, lane = l.oneway ? (l.half >= 3.4 ? 1.65 : 0) : Math.max(1.65, l.half / 2 - 0.1), far = l.half - lane + Traffic.WALKWAY / 2 + 0.9, x = q[0] + q[3] * far, y = q[1] - q[2] * far; if (sim.asphalt([x, y])) continue;
      stops.add(x, y, hilly() ? height(x, y) : 0, Math.atan2(q[3], q[2]), 1, 0, [1, 1, 1]); sim.halts.set(L.key, { x, y, dx: q[2], dy: q[3], ox: -q[3], oy: q[2] });
    }
    sim.onStop = (c, L) => { const h = sim.halts.get(L.key); if (!h || zoom < PEOPLEZ) return;                 // Wer wartet, steigt ein, andere steigen aus
      for (const w of sim.walkers) if (w.halt === L.key && w.wait > 0) { w.halt = null; w.wait = 0.1; w.after = (o) => { o.calm = true; o.path = [[h.x + h.ox * 2.6 + h.dx * rnd(-2, 2), h.y + h.oy * 2.6 + h.dy * rnd(-2, 2)]]; o.then = () => { o.dead = true; }; }; }
      const n = 1 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) { const p = dress({ x: h.x + h.ox * 2.4 + h.dx * rnd(-3, 3), y: h.y + h.oy * 2.4 + h.dy * rnd(-3, 3), hidden: true, wait: 1 + i * 0.8, calm: true }); p.after = () => { p.hidden = false; p.path = [[h.x + h.ox * 0.9 + rnd(-1, 1), h.y + h.oy * 0.9 + rnd(-1, 1)]]; }; sim.walkers.push(p); } };
  }
  /** Ab und zu stellt sich jemand an die Haltestelle. */
  function queue() {
    const l = sim.halts && [...sim.halts]; if (!l || !l.length) return; const [key, h] = l[Math.floor(Math.random() * l.length)]; if (sim.walkers.filter((w) => w.halt === key).length > 3) return;
    const w = sim.walkers.find((o) => !o.bike && !o.path && !o.wait && !o.free && !o.halt && o.l && Math.hypot(o.x - h.x, o.y - h.y) < 22); if (!w) return; const spot = [h.x + h.ox * 0.8 + h.dx * rnd(-1.8, 1.8), h.y + h.oy * 0.8 + h.dy * rnd(-1.8, 1.8)]; w.halt = key; w.calm = true; w.path = [spot]; w.then = () => { w.l = null; w.wait = 60; w.yaw = Math.atan2(-h.ox, h.oy); w.after = () => { w.halt = null; w.calm = false; }; };
  }
  /** Gleise, Brücken und Bahnübergänge für dieses Kartenstück. */
  function layRails(mid, R) {
    const o = map.getCenter(), T = City.lay(Cargo.rails([o.lng, o.lat], R), mid, R * 1.1), v = City.ballast(T, (x, y) => (hilly() ? height(x, y) : 0), (x, y) => !sim.asphalt([x, y])); City.crossings(sim.lanes);
    if (rail) { gl.deleteVertexArray(rail.vao); gl.deleteBuffer(rail.vb); gl.deleteBuffer(rail.one.ib); } rail = v.length ? mesh(v) : null; if (rail) { rail.one = new Batch(); rail.one.add(0, 0, 0, 0, 1, 0, [1, 1, 1]); }
  }

  /** Laternen abwechselnd links und rechts an den Straßen. */
  function plantLamps() {
    lamps.n = lights.n = 0; lamps.dirty = lights.dirty = true; const white = [1, 1, 1];
    for (const l of sim.foot.links) { if (!l.drive || l.len < 24) continue; const n = Math.max(1, Math.round(l.len / 34)); for (let i = 0; i < n && lamps.n < 500; i++) { const s = (i + 0.5) / n * l.len, side = i % 2 ? 1 : -1, w = { l, off: -0.9 }, p = sim.curb(l, s, side, sim.lat(w)), q = sim.curb(l, s, side, 0), z = hilly() ? height(p[0], p[1]) : 0; lamps.add(p[0], p[1], z, Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2, 1, 0, white); lights.add(p[0] + (q[0] - p[0]) * 0.35, p[1] + (q[1] - p[1]) * 0.35, z, 0, 1, 0, white); } }
  }
  /** Fenster für die Häuser rund um die Kartenmitte. */
  let seenWindows = '';
  function windows(force) {
    if (!anchor || map.getZoom() < WINZ - 0.2) return; const c = map.getCenter(), key = [Math.round(c.lng * 400), Math.round(c.lat * 600), anchor.m[0], GameMap.houseRev, LEVELS[level].km].join(); if (key === seenWindows && !force) return; seenWindows = key;
    Facade.build(GameMap.housesNear([c.lng, c.lat], LEVELS[level].km).map((h) => ({ pts: h.ring.map(local), base: h.base, height: h.height, z: lift(h.pos), seed: h.seed, lit: h.lit, shop: h.shop, skip: h.skip }))); map.triggerRepaint();
  }
  function paintMarks() {
    const v = [], c = hex('#ffffff'); for (const [x, y, dx, dy, half] of Traffic.zebras(sim.foot)) for (let o = -half + 0.45; o < half - 0.2; o += 0.95) { const p = (a, b) => [x + dx * a + dy * (o + b), y + dy * a - dx * (o + b), 0.012]; for (const q of [p(-1.3, -0.24), p(1.3, -0.24), p(1.3, 0.24), p(-1.3, -0.24), p(1.3, 0.24), p(-1.3, 0.24)]) v.push(...q, 0, 0, 1, ...c, 0); }
    if (marks) { gl.deleteVertexArray(marks.vao); gl.deleteBuffer(marks.vb); gl.deleteBuffer(marks.one.ib); } marks = mesh(v); marks.one = new Batch(); marks.one.add(0, 0, 0, 0, 1, 0, c);
  }
  function wall(ring, to) {
    let best = null, d = 1e9; const pts = ring.map(local), n = pts.length, cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n;
    for (let i = 0; i < n - 1; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 3) continue; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], e = Math.hypot(m[0] - to[0], m[1] - to[1]) - Math.min(8, len) * 0.7; if (e < d) { d = e; let o = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]; if (o[0] * (m[0] - cx) + o[1] * (m[1] - cy) < 0) o = [-o[0], -o[1]]; best = { m, o, len }; } }
    return best;
  }
  function doors() {
    const F = put(statics, 'front'), P = []; F.n = doorLights.n = 0; F.dirty = doorLights.dirty = true;
    for (const s of shops) {
      s.road = sim.nearest(s.at || s.door); if (!s.road) continue;
      if (s.b.house) { const w = wall(s.b.house.ring, s.road.p); if (!w) continue; const k = clamp(w.len / 7, 0.7, 1.5); s.out = w.o; s.door = [w.m[0] + w.o[0] * 0.5, w.m[1] + w.o[1] * 0.5]; F.add(w.m[0] + w.o[0] * 0.45, w.m[1] + w.o[1] * 0.45, s.z, Math.atan2(-w.o[0], w.o[1]), k, 0, s.color); s.open = true; const logo = logos[s.b.owner]; if (logo) P.push([w.m[0] + w.o[0] * 0.95, w.m[1] + w.o[1] * 0.95, s.z + 5.2 * k, w.o[0], w.o[1], 1.2 * k, s.color, logo, 1]); }
      else if (!s.door) { s.door = [s.at[0], s.at[1] - 5]; s.out = [0, -1]; s.open = true; }
      s.road = sim.nearest(s.door) || s.road; if ((s.b.my ? s.b.my.on : true) && E.hours.open(s.b, clock)) doorLights.add(s.door[0] + s.out[0] * 2, s.door[1] + s.out[1] * 2, s.z, 0, 1.25, 0, s.color);
    }
    for (const q of cozy) doorLights.add(q[0], q[1], q[2], 0, 0.9, 0, [1, 1, 1]);
    for (const s of shops) if (s.out && s.b.deal && s.b.deal.t1 > clock) put(statics, 'deko_aktion').add(s.door[0] + s.out[0] * 1.6, s.door[1] + s.out[1] * 1.6, s.z, Math.atan2(s.out[0], -s.out[1]), s.b.house ? 1 : 1.15, 0, s.color);
    if (party) for (const s of shops) if (s.road && s.out && s.b.owner !== E.NPC) { const o = s.out, far = s.b.house ? 1.5 : 0.6, w = s.b.house ? 2.9 : 3.4, yaw = Math.atan2(o[0], -o[1]); for (const q of [-1, 1]) put(statics, 'deko_' + party).add(s.door[0] + o[0] * far - o[1] * w * q, s.door[1] + o[1] * far + o[0] * w * q, s.z, yaw, 1.1, 0, s.color); }
    Decals.set('tuer', P);
  }

  // ---------- Menschen und Autos ----------
  const TOPS = ['#e2574c', '#f0a840', '#3f8fc4', '#5aa06a', '#8b77c9', '#e9e4da', '#c05a8b', '#40606e', '#d6c34a', '#7e4f3a', '#2f3e55', '#f2f2ee', '#9db7a5'].map(hex), LEGS = ['#34435a', '#2a2d35', '#6b7f99', '#8a7a63', '#4a4f57', '#51624a'].map(hex);
  const PAINT = ['#f1f2f0', '#c3c9cd', '#8d959b', '#3a4148', '#23272c', '#b3312a', '#2b5c9e', '#7fa6c9', '#3f6b52', '#d8c9a5', '#e08a2e'].map(hex), SCALE = 1.06, LONG = { bus: 11.6, polizei: 4.75, rtw: 5.13, feuerwehr: 8, limousine: 4.75, kompakt: 4.24, suv: 4.66, transporter: 5.13, taxi: 4.75 };
  /** Leute auf den Wegen: manche fahren Rad, manche haben einen Hund dabei. */
  const passer = () => { const r = Math.random(); return dress(r < 0.13 ? { bike: 1 + Math.floor(Math.random() * 4), speed: rnd(3.6, 4.9), off: -0.7 } : r < 0.24 ? { dog: 1 + Math.floor(Math.random() * 3), speed: rnd(1.2, 1.5) } : {}); };
  const dress = (o) => Object.assign({ yaw: Math.random() * 6, phase: Math.random() * 6, speed: rnd(1.25, 1.95), kind: Math.floor(Math.random() * Models.PEOPLE.length), top: any(TOPS), legs: any(LEGS), z: 0, off: rnd(-0.6, 0.6), path: null, l: null }, o);
  const BIKERS = [Models.PEOPLE[3], Object.assign({}, Models.PEOPLE[1], { bag: null, cap: '#e0a13a' }), Object.assign({}, Models.PEOPLE[4], { cap: '#3f8fc4' }), Object.assign({}, Models.PEOPLE[6], { bag: null, cap: '#c9476f' })], BIG = { bus: 1.3, feuerwehr: 1.28 }, BLUE = { polizei: [-0.3, 1.62, 0.34], rtw: [0.45, 2.32, 0.38], feuerwehr: [2.55, 3.08, 0.48] };
  /** Bus und Einsatzwagen. Im Einsatz fahren sie schneller und mit Blaulicht. */
  const service = (kind) => ({ kind, L: LONG[kind] * SCALE, W: BIG[kind] || 0.98, big: !!BIG[kind], bus: kind === 'bus', paint: PAINT[0], z: 0, call: BLUE[kind] && Math.random() < 0.6 });
  const vehicle = () => { const r = Math.random(), kind = r < 0.32 ? 'limousine' : r < 0.62 ? 'kompakt' : r < 0.82 ? 'suv' : r < 0.94 ? 'transporter' : 'taxi'; return { kind, L: LONG[kind] * SCALE, paint: kind === 'transporter' && Math.random() < 0.6 ? PAINT[0] : any(PAINT), z: 0 }; };
  function collect() {
    const L = []; for (const k in moving) moving[k].n = 0; blue.n = 0; blue.dirty = true; const near = zoom > 17.2, mx = sim.mid[0], my = sim.mid[1], c = local(map.getCenter()), kc = SCALE * clamp(1 + (16.4 - zoom) * 0.5, 1, 1.7), kp = clamp(1.05 + (18.3 - zoom) * 0.28, 1.05, 1.75), dark = [0, 0, 0], white = [1, 1, 1];
    Cargo.draw((x, y, z, yaw, color, logo, kind) => { const LG = Rigs.LOGO[kind]; if (logo) { const s = Math.sin(yaw), o = Math.cos(yaw); for (const e of [-1, 1]) { const a = e * LG[0], b = LG[1]; L.push([x + (a * o - b * s) * kc, y + (a * s + b * o) * kc, z + LG[2] * kc, o * e, s * e, LG[3] * kc, color, logo, 0]); } } const close = near && (x - c[0]) ** 2 + (y - c[1]) ** 2 < 20000; put(moving, (close ? 'rig:' : 'rigf:') + kind).add(x, y, z, yaw, kc, 0, color); put(moving, kind === 'sattel' ? 'sattelShadow' : kind === 'bus' ? 'busShadow' : kind === 'transporter' || kind === 'paket' || kind === 'taxi' ? 'carShadow' : 'lkwShadow').add(x, y, z, yaw, kc, 0, dark); if (Sky.state.night > 0.05) put(moving, 'beamLight').add(x, y, z, yaw, kc * 1.25, 0, dark); }, (x, y, z, yaw, phase, color, i) => { put(moving, 'p' + (i ? 3 : 0)).add(x, y, z, yaw, kp * 1.05, phase % TAU, color, LEGS[0]); put(moving, 'manShadow').add(x, y, z, 0, kp, 0, dark); }, (x, y, z, yaw) => put(moving, 'crate').add(x, y, z, yaw, 1, 0, white), (k, x, y, z, yaw) => put(moving, k).add(x, y, z, yaw, kp, 0, white)); Decals.set('lkw', L);
    for (const o of sim.cars) { if (o.job) continue; const close = near && (o.x - c[0]) ** 2 + (o.y - c[1]) ** 2 < 12000; put(moving, (close ? 'c' : 'd') + o.kind).add(o.x, o.y, o.z, o.yaw, kc, 0, o.paint); put(moving, o.bus ? 'busShadow' : o.big ? 'lkwShadow' : 'carShadow').add(o.x, o.y, o.z, o.yaw, kc, 0, dark); if (o.call) { const [by, bz, bx] = BLUE[o.kind], e = Math.floor(performance.now() / 130 + o.L) % 4, s = Math.sin(o.yaw), q = Math.cos(o.yaw), x = e < 2 ? -bx : bx; if (e % 2 === 0) blue.add(o.x + (x * q - by * s) * kc, o.y + (x * s + by * q) * kc, o.z + bz * kc, 0, 2.6 * clamp(1 + (17 - zoom) * 0.4, 1, 2.6), 0, [0.25, 0.5, 1]); } if (Sky.state.night > 0.05) put(moving, 'beamLight').add(o.x, o.y, o.z, o.yaw, kc, 0, dark); }
    if (yards.length + posts.length + ranks.length && zoom > 14.8) parked(L);
    if (stacks.length && zoom > 14.6) smoke(); if (sites.length && zoom > 14.6) building(zoom > 16);
    City.draw((head, x, y, z, yaw) => { const g = hilly() ? height(x, y) : 0; put(moving, head ? 'zugkopf' : 'zugwagen').add(x, y, z + g, yaw, 1, 0, white); if (z < 1) put(moving, 'zugShadow').add(x, y, g + 0.25, yaw, 1, 0, dark); });
    for (const f of fields) for (const t0 of f.b.fleet) {          // Flugzeuge rollen, starten und landen am Flughafen
      const q = Fleet.pose(f.b, t0, clock + performance.now() - clockAt); if (!q) continue; if (!meshes.plane) ready('plane', Fleet.plane()); const x = f.p[0] + q[0] * f.k, y = f.p[1] + q[1] * f.k; put(moving, 'plane').add(x, y, f.z + q[2] * f.k, q[3], f.k, 0, f.c); if (q[2] < 60) put(moving, 'lkwShadow').add(x, y, f.z + 0.2, q[3], 4 * f.k, 0, dark);
    }
    if (zoom >= PEOPLEZ) for (const w of sim.walkers) if (!w.hidden) { const close = near && (w.x - c[0]) ** 2 + (w.y - c[1]) ** 2 < 5000, k = w.kind; if (w.bike) { put(moving, (close ? 'rad' : 'radf') + w.bike % BIKERS.length).add(w.x, w.y, w.z, w.yaw, kp, w.moving ? w.phase + 0.01 : 0, w.top, w.legs); put(moving, 'manShadow').add(w.x, w.y, w.z, w.yaw, kp * 1.5, 0, dark); continue; } if (w.dog) { const s = Math.sin(w.yaw), q = Math.cos(w.yaw), x = w.x + (0.55 * q - 0.75 * s) * kp, y = w.y + (0.55 * s + 0.75 * q) * kp; put(moving, 'hund' + w.dog % 3).add(x, y, w.z, w.yaw, 0.36 * kp, w.moving ? w.phase * 2 % TAU + 0.01 : 0, white); put(moving, 'manShadow').add(x, y, w.z, 0, kp * 0.9, 0, dark); } put(moving, (close ? 'p' : 'q') + k).add(w.x, w.y, w.z, w.yaw, kp, w.moving ? w.phase + 0.01 : 0, w.top, w.legs); put(moving, 'manShadow').add(w.x, w.y, w.z, 0, kp, 0, dark); }
  }
  /** Schickt jemanden vom Gehweg in den Laden oder an den Eiswagen. */
  function customer(s) {
    const r = s.road, slot = s.slots; if (!r || !sim.foot.links.includes(r.l)) return; const mobile = E.TYPES[s.b.type].mobile; let n = 0; while (slot[n]) n++; if (n > 5) return;
    let w = null, d = 80; for (const x of sim.walkers) if (x.l === r.l && x.side === r.side && !x.path && !x.wait && !x.free && !x.bike) { const e = Math.abs(x.s - r.s) + ((r.s - x.s) * x.dir < 0 ? 25 : 0); if (e > 5 && e < d) { d = e; w = x; } }
    if (!w) { const l = r.l, from = [r.s + rnd(25, 60), r.s - rnd(25, 60)].map((v) => clamp(v, 0, l.len)).sort((a, b) => Math.abs(b - r.s) - Math.abs(a - r.s))[0]; if (Math.abs(from - r.s) < 10) return; w = dress({ l, s: from, side: r.side, dir: 1 }); [w.x, w.y] = sim.curb(l, from, r.side, sim.lat(w)); sim.walkers.push(w); }
    const path = [], lat = sim.lat(w), k = Math.sign(r.s - w.s); for (let v = w.s + k * 4; (r.s - v) * k > 0; v += k * 4) path.push(sim.curb(r.l, v, r.side, lat)); path.push(sim.curb(r.l, r.s, r.side, lat));
    const front = [s.door[0] + s.out[0] * 2.6, s.door[1] + s.out[1] * 2.6], goal = mobile ? [s.door[0] - 1 + n * 1.1, s.door[1] - (n % 2) * 0.6] : [s.door[0] + s.out[0] * 0.3, s.door[1] + s.out[1] * 0.3];
    slot[n] = true; w.free = () => { slot[n] = false; }; w.calm = true; if (!mobile) path.push(front); w.path = path.concat([goal]);
    w.then = () => { if (s.b.owner === my && Life.onSale) Life.onSale(); w.wait = rnd(4, 9); w.l = null; if (mobile) w.yaw = Math.atan2(s.out[0], -s.out[1]); else w.hidden = true; w.after = () => { w.free(); w.free = null; w.hidden = false; w.path = [front]; }; };
  }
  /** Bewohner ziehen aus: Sie kommen nacheinander aus dem Haus. */
  function leave(house, n) {
    if (!anchor || !sim.foot) return; const r = sim.nearest(local(house.pos)), w = r && wall(house.ring, r.p); if (!w) return;
    for (let i = 0; i < Math.min(14, n * 2); i++) { const p = dress({ x: w.m[0], y: w.m[1], hidden: true, wait: 0.1 + i * 0.7, calm: true }); p.after = () => { p.hidden = false; p.path = [[w.m[0] + w.o[0] * 2 + rnd(-1, 1), w.m[1] + w.o[1] * 2]]; }; sim.walkers.push(p); }
  }
  /** Blickrichtung (Grad), aus der man die Ladenfront eines Hauses sieht. */
  function facing(house) {
    if (!anchor || !map.getSource('osm')) return undefined; let r = sim.foot && sim.nearest(local(house.pos)); if (!r) { roads(); r = sim.foot && sim.nearest(local(house.pos)); } const w = r && wall(house.ring, r.p); return w ? Math.atan2(-w.o[0], -w.o[1]) * 180 / Math.PI : undefined;
  }
  let beat = 0, turnZ = 0, goal = { cars: 0, people: 0 };
  function populate() {
    const c = map.getCenter(), site = E.siteInfo([c.lng, c.lat]), day = E.sunAt([c.lng, c.lat], clock) > 0.02 ? 1 : 0.65, crowd = Life.crowd([c.lng, c.lat]), busy = clamp(site.demand, 0.3, 1.7) * crowd, Q = LEVELS[level];
    goal = { cars: Math.round(Math.min(Q.cars, sim.total / (115 / busy)) * day), people: zoom < PEOPLEZ ? sim.walkers.length : Math.round(Math.min(Q.people, sim.paveTotal / (60 / busy)) * day) };
    const far = full ? sim.R * 0.5 : 0; let k = full ? 14 : 1e3;
    if (sim.total > 600) { const has = {}; for (const c of sim.cars) has[c.kind] = (has[c.kind] || 0) + 1; for (const [kind, n] of [['bus', Math.min(5, Math.ceil((sim.halts ? sim.halts.size : 0) / 4))], ['polizei', busy > 0.5 ? 2 : 1], ['rtw', 1], ['feuerwehr', busy > 0.7 ? 1 : 0]]) if ((has[kind] || 0) < n && Math.random() < (full ? 0.3 : 0.95)) { const c = sim.addCar(service(kind), far); if (c && c.call) c.want = 1.45; } }
    while (sim.cars.length < goal.cars && k-- > 0 && sim.addCar(vehicle(), far)); k = full ? 25 : 1e3; while (sim.walkers.length < goal.people && k-- > 0 && sim.addWalker(passer(), far));
    if (sim.lanes.length) full = true;
    for (const [l, max] of [[sim.cars, goal.cars * 1.1 + 5], [sim.walkers, goal.people * 1.1 + 30]]) { let over = l.length - max; for (const o of l) if (over > 0 && !o.free && !o.wait && Math.hypot(o.x - sim.mid[0], o.y - sim.mid[1]) > sim.R * 0.45) { o.dead = true; over--; } }
  }
  function step(dt) {
    if (!sim.road) return; beat -= dt;
    if (beat < 0) {
      beat = 0.7; populate(); if (zoom >= PEOPLEZ) queue();
      if (zoom >= PEOPLEZ) for (const s of shops) if (s.open && s.road && s.door && s.b.owner !== E.NPC && Math.hypot(s.door[0] - sim.mid[0], s.door[1] - sim.mid[1]) < sim.R) { if (s.b.my && (!s.b.my.on || s.b.my.rev < 1) || !E.hours.open(s.b, clock)) continue; if (Math.random() < 0.22 + 0.2 * s.pull + (s.b.deal && s.b.deal.t1 > clock ? 0.5 : 0)) customer(s); }
    }
    sim.shut = City.step(dt, sim.mid); const n = Math.ceil(dt / 0.034); for (let i = 0; i < n; i++) sim.step(dt / n); for (const w of sim.walkers) if (w.moving) w.phase = (w.phase + dt * w.moving * (w.bike ? 1.5 : 4.3)) % (TAU * 2);
    if (hilly()) { const all = sim.cars.length + sim.walkers.length; for (let i = 0; i < 12 && all; i++) { turnZ = (turnZ + 1) % all; const o = turnZ < sim.cars.length ? sim.cars[turnZ] : sim.walkers[turnZ - sim.cars.length]; if (o) o.z = height(o.x, o.y); } }
  }

  function look() {
    if (!map || map.getZoom() < MINZ) return;
    const c = map.getCenter(), far = !anchor || E.distKm([c.lng, c.lat], [anchor.c.lng, anchor.c.lat]) > 2.5; if (far) setAnchor(c);
    if (map.getZoom() < CARZ || !map.getSource('osm') || map.isMoving()) return;
    windows(); const m = local(c), wide = map.getZoom() < 15.8 ? 1 : 0, S = wide ? 260 : 170, key = Math.round(m[0] / S) + ',' + Math.round(m[1] / S) + ',' + wide + Cargo.near([c.lng, c.lat], wide ? 850 : 600); if (sim.road && sim.lanes.length && key === sig) return; sig = key; roads(); map.triggerRepaint();
  }
  function start(m) { Cargo.start(m); Sky.start(m, 'routes'); m.addLayer(layer, 'routes'); m.addLayer(Sky.drops, 'routes'); sharp(); m.on('moveend', look); setInterval(() => { look(); calendar(); }, 700); }
  return {
    crowd: () => 1, set now(v) { clock = v; clockAt = performance.now(); Sky.now = v; }, get now() { return clock; }, local, merc: (x, y) => [(x - anchor.m[0]) / unit, -(y - anchor.m[1]) / unit], get anchor() { return anchor; }, get zoom() { return zoom; }, height: (x, y) => (hilly() ? height(x, y) : 0), door: (id) => { const s = shops.find((q) => q.b.id === id); return s && s.door; }, out: (id) => { const s = shops.find((q) => q.b.id === id); return s && s.out; }, clip, windows, start, setWorld, leave, facing, plan, later, pick, house, shape, mark, outline: (h) => ({ house: h, hulls: (h.hulls || [[h.ring]]).map((k) => hull(k, h.height + 0.5, h.pos)) }), get ready() { return !!anchor; }, get anchorKey() { return anchor ? anchor.m[0] : 0; }, get fps() { return Math.round(1000 / Math.max(frame, 1)); }, get level() { return level; }, get on() { return on; }, set on(v) { on = v; if (map) map.triggerRepaint(); },
    get sim() { return sim; }, lngLat: (x, y) => new maplibregl.MercatorCoordinate(anchor.m[0] + x * unit, anchor.m[1] - y * unit).toLngLat().toArray(), set level(v) { level = v; fixed = true; sharp(); }, get stats() { return { cars: sim.cars.length, people: sim.walkers.length, goal, level, ms: +frame.toFixed(1), inside: sim.walkers.filter((p) => p.hidden).length, lanes: sim.lanes.length, foot: sim.foot ? sim.foot.links.length : 0, shops: shops.filter((s) => s.open).length, customers: sim.walkers.filter((p) => p.free).length }; },
  };
})();
