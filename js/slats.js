// Full-page wave-of-slats background. Plain WebGL2, no dependencies, no network.
// Based on MicroSlats by React Bits (https://reactbits.dev), MIT + Commons Clause license.
// The React + ogl wrapper is rewritten here; shaders live in lib/slats-shaders.js.
import * as S from "./lib/slats-shaders.js";

const PRESETS = {
  swell: { scale: 1.5, speed: 0.6, direction: 250, chop: 0.55, stretch: 0, glint: 0.7, contrast: 1.25, perspective: 0.55, fog: 0.55 },
  tide: { scale: 1.3, speed: 0.5, direction: 262, chop: 0.2, stretch: 0.12, glint: 0.45, contrast: 1.1, perspective: 0.5, fog: 0.4 },
  storm: { scale: 0.55, speed: 1.6, direction: 236, chop: 1, stretch: 0.3, glint: 1.3, contrast: 1.8, perspective: 0.8, fog: 0.35 },
  signal: { scale: 0.85, speed: 1.2, direction: 180, chop: 0.6, stretch: 0.85, glint: 0.25, contrast: 1.2, perspective: 0, fog: 0 },
};
const FLUID_SIZE = 96, PRESSURE_STEPS = 16, SPLAT_FORCE = 6900, SPLASH_JETS = 3, PIXEL_BUDGET = 3e6;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export function mountSlats(container, opts = {}) {
  const s = {
    ...PRESETS[opts.preset] || PRESETS.swell,
    color: "#A855F7", glintColor: "#ffffff", background: [0, 0, 0, 1],
    slatWidth: 10, slatHeight: 25, gap: 3, roundness: 0.75,
    interactive: true, cursorStrength: 1, cursorSize: 40, swirl: 0, trail: 1.4, lean: 0, intro: true, introDuration: 1.5,
    ...opts,
  };
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return null;
  // Skip on software rendering (no GPU): it would slow the tools down.
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  if (/swiftshader|llvmpipe|software|basic render/i.test(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "")) { gl.getExtension("WEBGL_lose_context")?.loseContext(); return null; }
  container.appendChild(canvas);
  const floatOK = !!gl.getExtension("EXT_color_buffer_float");

  // ---- tiny WebGL helpers (replace ogl's Renderer/Program/Mesh/RenderTarget) ----
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, "position");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, u.name); }
    return { p, loc };
  };
  const target = (w, h, float) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const filter = float ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  };
  const drop = (t) => { if (t) { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); } };
  const blank = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blank);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  const draw = (prog, uniforms, out) => {
    gl.useProgram(prog.p);
    let unit = 0;
    for (const [k, v] of Object.entries(uniforms)) {
      const l = prog.loc[k];
      if (l == null) continue;
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
      else if (typeof v === "number") gl.uniform1f(l, v);
      else gl[`uniform${v.length}fv`](l, v);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const P = {
    field: program(S.passVertex, S.fieldFragment), slat: program(S.passVertex, S.slatFragment),
    splat: program(S.fluidVertex, S.splatFragment), curl: program(S.fluidVertex, S.curlFragment),
    vort: program(S.fluidVertex, S.vorticityFragment), div: program(S.fluidVertex, S.divergenceFragment),
    press: program(S.fluidVertex, S.pressureFragment), proj: program(S.fluidVertex, S.projectFragment),
    adv: program(S.fluidVertex, S.advectFragment), scale: program(S.fluidVertex, S.scaleFragment),
  };

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 1, height = 1, dpr = 1, raf = 0, last = performance.now(), time = 0, introClock = 0;
  let visible = true, alive = true, paused = false, fluid = null, fluidUntil = 0, fluidDirty = false, splashTurn = 0, resizePending = true;
  let field = null, texel = [1, 1];
  const splats = [], pointer = { x: 0, y: 0, tracked: false };

  const pair = (w, h) => ({ read: target(w, h, true), write: target(w, h, true), swap() { [this.read, this.write] = [this.write, this.read]; } });
  const disposeFluid = () => {
    if (!fluid) return;
    for (const q of [fluid.vel, fluid.ink, fluid.press]) { drop(q.read); drop(q.write); }
    drop(fluid.div); drop(fluid.curl); fluid = null;
  };
  const buildFluid = () => {
    if (!floatOK || !s.interactive || calm) return;
    const a = width / height;
    const w = Math.max(8, Math.round(a >= 1 ? FLUID_SIZE * a : FLUID_SIZE)), h = Math.max(8, Math.round(a >= 1 ? FLUID_SIZE : FLUID_SIZE / a));
    if (fluid && fluid.w === w && fluid.h === h) return;
    disposeFluid();
    fluid = { w, h, vel: pair(w, h), ink: pair(w, h), press: pair(w, h), div: target(w, h, true), curl: target(w, h, true) };
    texel = [1 / w, 1 / h];
  };
  const applyResize = () => {
    width = Math.max(1, container.clientWidth); height = Math.max(1, container.clientHeight);
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(PIXEL_BUDGET / (width * height)));
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    buildFluid();
  };
  const layout = () => {
    const sw = clamp(s.slatWidth, 1, 64), sh = clamp(s.slatHeight, 2, 240), g = clamp(s.gap, 0, 64);
    const px = sw + g, py = sh + g;
    const cols = Math.min(2048, Math.ceil((width + g) / px) + 1), rows = Math.min(2048, Math.ceil((height + g) / py) + 1);
    if (!field || field.w !== cols || field.h !== rows) { drop(field); field = target(cols, rows, false); }
    const tilt = Math.min(0.42, Math.asin(clamp((px * 1.5 - sw * 0.5) / (sh * 0.5), 0, 1)));
    return { sw, sh, tilt, grid: [cols, rows, px, py], origin: [(width - (cols * px - g)) / 2, (height - (rows * py - g)) / 2] };
  };

  const splat = (q, point, value, radius) => { draw(P.splat, { uTexel: texel, uTarget: q.read.tex, uAspect: width / height, uPoint: point, uValue: value, uRadius: radius }, q.write); q.swap(); };
  const stepFluid = (f, dt) => {
    if (s.swirl > 0) {
      draw(P.curl, { uTexel: texel, uVelocity: f.vel.read.tex }, f.curl);
      draw(P.vort, { uTexel: texel, uVelocity: f.vel.read.tex, uCurl: f.curl.tex, uSwirl: clamp(s.swirl, 0, 2) * 40, uDt: dt }, f.vel.write); f.vel.swap();
    }
    draw(P.div, { uTexel: texel, uVelocity: f.vel.read.tex }, f.div);
    draw(P.scale, { uTexel: texel, uSource: f.press.read.tex, uValue: 0.8 }, f.press.write); f.press.swap();
    for (let i = 0; i < PRESSURE_STEPS; i++) { draw(P.press, { uTexel: texel, uPressure: f.press.read.tex, uDivergence: f.div.tex }, f.press.write); f.press.swap(); }
    draw(P.proj, { uTexel: texel, uPressure: f.press.read.tex, uVelocity: f.vel.read.tex }, f.vel.write); f.vel.swap();
    const fade = 1 / clamp(s.trail, 0.1, 10);
    draw(P.adv, { uTexel: texel, uDt: dt, uVelocity: f.vel.read.tex, uSource: f.vel.read.tex, uFade: fade * 1.4 }, f.vel.write); f.vel.swap();
    draw(P.adv, { uTexel: texel, uDt: dt, uVelocity: f.vel.read.tex, uSource: f.ink.read.tex, uFade: fade }, f.ink.write); f.ink.swap();
  };
  const clearFluid = (f) => { for (const q of [f.vel, f.ink, f.press]) { draw(P.scale, { uTexel: texel, uSource: q.read.tex, uValue: 0 }, q.write); q.swap(); } };

  const frame = (now) => {
    raf = 0;
    if (!alive) return;
    if (resizePending) { resizePending = false; applyResize(); }
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!calm && !paused) time += dt * s.speed;
    introClock = s.intro && !calm ? introClock + dt / Math.max(0.2, s.introDuration) : 1;
    const t = Math.min(introClock, 1);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    if (fluid && splats.length) {
      const radius = Math.pow(clamp(s.cursorSize, 4, 600) / height, 2) * 0.35, aspect = width / height;
      for (const [u, v, du, dv, turn] of splats) {
        if (turn === null) { splat(fluid.vel, [u, v], [du * SPLAT_FORCE, dv * SPLAT_FORCE, 0], radius); splat(fluid.ink, [u, v], [0.13, 0, 0], radius); continue; }
        const jet = radius * 0.55, reach = Math.sqrt(jet * 0.5) * 1.9, push = SPLAT_FORCE * 0.08;
        for (let i = 0; i < SPLASH_JETS; i++) {
          const a = turn + (i / SPLASH_JETS) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
          const pt = [u + (dx * reach) / aspect, v + dy * reach];
          splat(fluid.vel, pt, [(dx - dy) * Math.SQRT1_2 * push, (dy + dx) * Math.SQRT1_2 * push, 0], jet);
          splat(fluid.ink, pt, [0.75, 0, 0], jet);
        }
        splat(fluid.ink, [u, v], [0.45, 0, 0], radius);
      }
      splats.length = 0; fluidDirty = true;
    }
    const active = !!fluid && now < fluidUntil;
    if (fluid) { if (active) stepFluid(fluid, Math.min(Math.max(dt, 1 / 240), 1 / 30)); else if (fluidDirty) { clearFluid(fluid); fluidDirty = false; } }

    const L = layout();
    draw(P.field, {
      uSize: [width, height], uGrid: L.grid, uOrigin: L.origin, uSlat: [L.sw, L.sh], uTime: time, uScale: s.scale,
      uDirection: (s.direction * Math.PI) / 180, uChop: clamp(s.chop, 0, 1.5), uStretch: clamp(s.stretch, 0, 0.95), uGlint: Math.max(0, s.glint),
      uContrast: clamp(s.contrast, 0.2, 4), uPerspective: clamp(s.perspective, 0, 1), uFog: clamp(s.fog, 0, 1), uIntro: ease,
      uFluid: active ? 1 : 0, tVelocity: fluid ? fluid.vel.read.tex : blank, tInk: fluid ? fluid.ink.read.tex : blank,
      uFluidTexel: texel, uInk: clamp(s.cursorStrength, 0, 3), uLean: clamp(s.lean, 0, 1),
    }, field);
    draw(P.slat, {
      tField: field.tex, uSize: [width, height], uDpr: dpr, uGrid: L.grid, uOrigin: L.origin, uSlat: [L.sw, L.sh],
      uRound: clamp(s.roundness, 0, 1), uTilt: active && s.lean > 0 ? L.tilt : 0, uColor: rgb(s.color), uGlintColor: rgb(s.glintColor), uBackground: s.background,
    }, null);

    const moving = (!calm && !paused && s.speed !== 0) || introClock < 1;
    if (visible && !document.hidden && (moving || active || fluidDirty)) raf = requestAnimationFrame(frame);
  };
  const start = () => { if (raf || !visible || !alive || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(frame); };

  const locate = (e) => {
    const r = container.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, w = Math.max(1, r.width), h = Math.max(1, r.height);
    return { x, y, u: x / w, v: 1 - y / h, h, inside: x >= 0 && y >= 0 && x <= w && y <= h };
  };
  const queue = (...a) => { if (splats.length > 32) splats.shift(); splats.push(a); fluidUntil = performance.now() + Math.max(1.5, s.trail * 5) * 1000; start(); };
  const onMove = (e) => {
    const p = locate(e);
    if (!fluid || !p.inside) { pointer.tracked = false; return; }
    if (pointer.tracked && (p.x !== pointer.x || p.y !== pointer.y)) queue(p.u, p.v, (p.x - pointer.x) / p.h, (pointer.y - p.y) / p.h, null);
    pointer.x = p.x; pointer.y = p.y; pointer.tracked = true;
  };
  const onDown = (e) => { const p = locate(e); if (fluid && p.inside) { splashTurn += 2.39996; queue(p.u, p.v, 0, 0, splashTurn); } };
  const onLeave = () => { pointer.tracked = false; };
  const onOut = (e) => { if (!e.relatedTarget) onLeave(); };
  const onVis = () => { if (!document.hidden) start(); };
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onDown, { passive: true });
  addEventListener("pointerout", onOut, { passive: true });
  addEventListener("blur", onLeave);
  document.addEventListener("visibilitychange", onVis);
  const ro = new ResizeObserver(() => { resizePending = true; start(); });
  ro.observe(container);
  start();

  const stop = () => {
    alive = false; cancelAnimationFrame(raf); ro.disconnect();
    removeEventListener("pointermove", onMove); removeEventListener("pointerdown", onDown); removeEventListener("pointerout", onOut); removeEventListener("blur", onLeave);
    document.removeEventListener("visibilitychange", onVis);
    disposeFluid(); drop(field);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  };
  stop.setPaused = (v) => { paused = !!v; start(); }; // freeze the swell (cursor can still stir it)
  stop.set = (o = {}) => { Object.assign(s, PRESETS[o.preset] || {}, o); start(); }; // live colour / style change from Settings
  return stop;
}
