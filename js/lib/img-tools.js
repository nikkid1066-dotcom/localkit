// Definitions of every LOCALKIT image tool. The workbench (js/tools/img.js) gives each one files, a live preview,
// output format and quality, and saving (one file directly, many as a ZIP).
//
// A tool is { files, sample, fields, each | run, … }:
//   files:  "one" | "many" | "two" | "none" | "camera"
//   each(c, v, ctx) → canvas: applied to every image (ctx.k scales pixel sizes for the downscaled preview)
//   run(ctx) → { canvas?, images?, files?, text?, html?, node? }: tools that make one result from all inputs
//   full: run once at full resolution (no preview pass); overlay: "crop" | "regions" | "point" | "pick"
import { canvas, toCanvas, resize, ctx2d, encode, zip, baseName, palette, blur, hexRgb, rgbHex, SAMPLES, lum } from "./img-core.js";
import * as F from "./img-fx.js";
import * as G from "./img-gen.js";
import { readMeta, stripMeta, decodeGif, encodeGif, buildIco } from "./img-formats.js";

// ---------- field helpers ----------
const R = (id, label, value, min, max, step = 1) => ({ id, label, type: "range", value, min, max, step });
const S = (id, label, value, options) => ({ id, label, type: "select", value, options });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const Col = (id, label, value) => ({ id, label, type: "color", value });
const N = (id, label, value, min, max) => ({ id, label, type: "number", value, min, max });
const Tx = (id, label, value, placeholder) => ({ id, label, value, placeholder });
const BG = (id = "bg", value = "Ocean", label = "Background") => S(id, label, value, [...Object.keys(G.BACKDROPS), ["#ffffff", "White"], ["#000000", "Black"], ["transparent", "Transparent"]]);
const FONT = (value = "Sans") => S("font", "Font", value, Object.keys(G.FONTS));
const RATIOS = [["0", "Original"], ["1", "1:1 square"], ["0.8", "4:5 portrait"], ["1.3333", "4:3"], ["1.5", "3:2"], ["1.7778", "16:9"], ["0.5625", "9:16 story"], ["0.6667", "2:3"], ["2", "2:1"]];

// ---------- geometry helpers ----------
export function rotateFlip(src, deg = 0, fh = false, fv = false, bg = "transparent") {
  const a = (deg * Math.PI) / 180, s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a));
  const w = Math.round(src.width * c + src.height * s), h = Math.round(src.width * s + src.height * c);
  const o = canvas(w, h), g = o.getContext("2d");
  if (bg !== "transparent") { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.translate(w / 2, h / 2); g.rotate(a); g.scale(fh ? -1 : 1, fv ? -1 : 1); g.imageSmoothingQuality = "high";
  g.drawImage(src, -src.width / 2, -src.height / 2);
  return o;
}
/** Straighten: rotate by a small angle and crop to the largest upright rectangle, so no corners show. */
function straighten(src, deg) {
  if (!deg) return src;
  const a = Math.abs((deg * Math.PI) / 180), W = src.width, H = src.height;
  const r = rotateFlip(src, deg), sc = Math.min(W / (W * Math.cos(a) + H * Math.sin(a)), H / (W * Math.sin(a) + H * Math.cos(a)));
  const cw = W * sc, ch = H * sc, o = canvas(cw, ch);
  o.getContext("2d").drawImage(r, (r.width - cw) / 2, (r.height - ch) / 2, cw, ch, 0, 0, o.width, o.height);
  return o;
}
export function cropToRatio(src, ratio, anchor = "center") {
  ratio = Number(ratio); if (!ratio) return src;
  let w = src.width, h = src.height;
  if (w / h > ratio) w = h * ratio; else h = w / ratio;
  const x = anchor === "left" ? 0 : anchor === "right" ? src.width - w : (src.width - w) / 2;
  const y = anchor === "top" ? 0 : anchor === "bottom" ? src.height - h : (src.height - h) / 2;
  const o = canvas(w, h); o.getContext("2d").drawImage(src, x, y, w, h, 0, 0, o.width, o.height); return o;
}
function cropRect(src, r) {
  const x = Math.round(r.x * src.width), y = Math.round(r.y * src.height), w = Math.max(1, Math.round(r.w * src.width)), h = Math.max(1, Math.round(r.h * src.height));
  const o = canvas(w, h); o.getContext("2d").drawImage(src, x, y, w, h, 0, 0, w, h); return o;
}
/** Target size for a resize, from the original size. */
function targetSize(img, v) {
  const W = img.w, H = img.h;
  if (v("mode") === "percent") { const p = Math.max(1, v("pct")) / 100; return [W * p, H * p]; }
  let w = Number(v("w")) || 0, h = Number(v("h")) || 0;
  if (v("mode") === "fit") { const m = Math.min(1, (w || Infinity) / W, (h || Infinity) / H); return [W * (v("enlarge") ? Math.min((w || Infinity) / W, (h || Infinity) / H) : m), H * (v("enlarge") ? Math.min((w || Infinity) / W, (h || Infinity) / H) : m)]; }
  if (!w && !h) return [W, H];
  if (!h || (v("lock") && w)) h = (w * H) / W;
  else if (!w || v("lock")) w = (h * W) / H;
  return [w, h];
}
const resizeTo = (c, w, h) => (Math.round(w) === c.width && Math.round(h) === c.height ? c : resize(c, w, h));
function fitWithin(c, max) { if (!max || (c.width <= max && c.height <= max)) return c; const s = max / Math.max(c.width, c.height); return resize(c, c.width * s, c.height * s); }
const fileOf = async (c, type, name) => { const b = await encode(c, type, 0.9); return { name, type, size: b.size, bytes: new Uint8Array(await b.arrayBuffer()) }; };
const lbl = (g, text, x, y, size, color = "#fff") => { g.save(); g.font = `600 ${size}px system-ui, sans-serif`; g.textBaseline = "top"; g.fillStyle = "rgba(0,0,0,.55)"; const w = g.measureText(text).width; g.fillRect(x, y, w + size, size * 1.6); g.fillStyle = color; g.fillText(text, x + size / 2, y + size * 0.3); g.restore(); };

// BMP writer (24-bit), used to make BMP samples.
function bmpBytes(c) {
  const w = c.width, h = c.height, row = Math.ceil((w * 3) / 4) * 4, size = 54 + row * h, b = new Uint8Array(size), dv = new DataView(b.buffer);
  b[0] = 66; b[1] = 77; dv.setUint32(2, size, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true); dv.setInt32(18, w, true); dv.setInt32(22, h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, row * h, true);
  const p = ctx2d(c).getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x) * 4, o = 54 + y * row + x * 3; b[o] = p[s + 2]; b[o + 1] = p[s + 1]; b[o + 2] = p[s]; }
  return b;
}
async function sampleAs(ext) {
  const c = SAMPLES.draw.scene(1200, 800, ext === "png" ? 1 : 0);
  if (ext === "bmp") { const by = bmpBytes(resize(c, 600, 400)); return { name: "scan.bmp", type: "image/bmp", size: by.length, bytes: by }; }
  if (ext === "gif") { const fr = [0, 1, 2, 3].map((i) => { const f = resize(SAMPLES.draw.scene(600, 400, i % 2), 300, 200), g = f.getContext("2d"); g.fillStyle = "#fff"; g.font = "700 40px sans-serif"; g.fillText(String(i + 1), 20, 50); return f; }); const by = encodeGif(fr, { delay: 300 }); return { name: "animation.gif", type: "image/gif", size: by.length, bytes: by }; }
  const type = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" }[ext];
  try { return await fileOf(c, type, `photo.${ext}`); } catch { return fileOf(c, "image/jpeg", "photo.jpg"); }
}
function svgSample() {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><rect width="128" height="128" rx="28" fill="url(#g)"/><path d="M38 34h14v46h30v14H38z" fill="#fff"/><circle cx="90" cy="44" r="10" fill="#fff" opacity=".85"/></svg>`;
  const bytes = new TextEncoder().encode(s); return { name: "logo.svg", type: "image/svg+xml", size: bytes.length, bytes };
}
async function compareSample() {
  const a = SAMPLES.draw.scene(1200, 800, 0), b = toCanvas(a), g = b.getContext("2d");
  g.fillStyle = "#fde047"; g.beginPath(); g.arc(900, 220, 60, 0, 7); g.fill(); g.fillStyle = "#ef4444"; g.fillRect(180, 560, 160, 90);
  return [await fileOf(a, "image/png", "before.png"), await fileOf(b, "image/png", "after.png")];
}

// ---------- effects catalog (shared by image-effects and the single-effect tools) ----------
const EFFECTS = {
  Grayscale: (c, a) => F.grayscale(c, a / 100), Sepia: (c, a) => F.sepia(c, a / 100), Invert: (c) => F.invert(c),
  Duotone: (c, a) => F.duotone(c, "#1e1b4b", "#f472b6", 0.6 + a / 100), Posterize: (c, a) => F.posterize(c, Math.max(2, Math.round(2 + (100 - a) / 12))),
  Threshold: (c, a) => F.threshold(c, 55 + a * 1.5), Dither: (c, a) => F.threshold(c, 55 + a * 1.5, true), Emboss: (c, a) => F.emboss(c, 0.3 + a / 50),
  Edges: (c, a) => F.edges(c, { strength: 0.3 + a / 40, invert: true }), "Pencil sketch": (c, a, k) => F.sketch(c, { radius: (3 + a / 8) * k }),
  Halftone: (c, a, k) => F.halftone(c, { cell: Math.max(3, (4 + a / 6) * k) }), "Color halftone": (c, a, k) => F.halftone(c, { cell: Math.max(3, (4 + a / 6) * k), colorMode: true, bg: "#ffffff" }),
  Pixelate: (c, a, k) => F.pixelate(c, Math.max(2, (4 + a / 3) * k)), Colorize: (c, a) => F.colorize(c, "#3b82f6", a / 100), Vignette: (c, a) => F.vignette(c, { amount: a / 100 }),
  "Film grain": (c, a) => F.grain(c, { amount: a / 2 }), Blur: (c, a, k) => blur(c, (a / 8) * k), Sharpen: (c, a, k) => F.unsharp(c, 2 * k, a / 40),
  Gamma: (c, a) => F.gamma(c, 0.4 + a / 50), "Hue shift": (c, a) => F.hueShift(c, a * 3.6), Solarize: (c, a) => F.solarize(c, 255 - a * 2),
};

// ---------- reusable tool shapes ----------
const conv = (to, fromLabel, accept, ext) => ({ files: "many", out: to, sample: () => sampleAs(ext), accept, hint: `Drop ${fromLabel} files. Each one is converted on this device; several download as a ZIP.`, each: (c) => c, compare: false,
  ...(ext === "gif" ? { fields: [B("frames", "Save every frame of animated GIFs")], run: async ({ imgs, v, preview }) => {
    if (!v("frames") || preview) return { images: imgs.map((i) => ({ name: i.name, canvas: i.c })) };
    const out = []; for (const i of imgs) { try { const g = decodeGif(i.bytes); if (g.frames.length > 1) { g.frames.forEach((f, n) => out.push({ name: `${baseName(i.name)}-frame-${String(n + 1).padStart(3, "0")}.png`, canvas: f.canvas })); continue; } } catch { /* not a GIF */ } out.push({ name: i.name, canvas: i.c }); }
    return { images: out };
  } } : {}) });
function trimAlpha(c, pad = 0) { // crop to the visible (non-transparent) pixels
  const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c; x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(c.width - 1, Math.ceil(x1 + pad)); y1 = Math.min(c.height - 1, Math.ceil(y1 + pad));
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1); ctx2d(o).drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height); return o;
}
const effect = (fields, fn, extra = {}) => ({ files: "many", fields, each: fn, ...extra });
const resizeFields = (w = 1200) => [S("mode", "Resize by", "px", [["px", "Width and height"], ["fit", "Fit inside a box"], ["percent", "Percentage"]]), N("w", "Width (px)", w, 1, 20000), N("h", "Height (px)", "", 1, 20000), B("lock", "Keep aspect ratio", true), R("pct", "Percent", 50, 1, 400), B("enlarge", "Allow enlarging (fit mode)")];
const resizeEach = (c, v, { k, img }) => { const [w, h] = targetSize(img, v); return resizeTo(c, w * k, h * k); };
const mock = (fn, fields, sample = "screenshot") => ({ files: "many", sample, fields, out: "png", each: fn, suffix: "-mockup", compare: false });
const rotateFields = [S("rot", "Rotate", "0", [["0", "No rotation"], ["90", "90° clockwise"], ["180", "180°"], ["270", "90° counter-clockwise"]]), B("fh", "Flip horizontally"), B("fv", "Flip vertically")];

// Favicon / icon packs
async function pngOf(c) { return new Uint8Array(await (await encode(c, "image/png")).arrayBuffer()); }
function square(src, { bg = "transparent", padPct = 0, radiusPct = 0, size = 512 } = {}) {
  const o = canvas(size, size), g = o.getContext("2d"), pad = (size * padPct) / 100, inner = size - pad * 2, s = Math.min(inner / src.width, inner / src.height);
  if (bg !== "transparent") { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, size, size, (size * radiusPct) / 100); g.fill(); }
  g.imageSmoothingQuality = "high"; const big = src.width * s < src.width / 2 ? resize(src, src.width * s, src.height * s) : src;
  g.drawImage(big, (size - src.width * s) / 2, (size - src.height * s) / 2, src.width * s, src.height * s); return o;
}
async function faviconPack(master, name = "favicon") {
  const at = (n) => resize(master, n, n), files = {};
  const ico = buildIco(await Promise.all([16, 32, 48].map(async (n) => ({ size: n, bytes: await pngOf(at(n)) }))));
  files["favicon.ico"] = ico;
  for (const [f, n] of [["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["apple-touch-icon.png", 180], ["android-chrome-192x192.png", 192], ["android-chrome-512x512.png", 512]]) files[f] = await pngOf(at(n));
  const manifest = JSON.stringify({ name, short_name: name, icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" }, { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" }], theme_color: "#ffffff", background_color: "#ffffff", display: "standalone" }, null, 2);
  files["site.webmanifest"] = new TextEncoder().encode(manifest);
  const snippet = `<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">`;
  const zipBlob = await zip(Object.entries(files).map(([n, b]) => ({ name: n, bytes: b })));
  // preview: the sizes side by side
  const sizes = [16, 32, 48, 64, 180, 192], pv = canvas(sizes.reduce((a, n) => a + n + 24, 24), 240), g = pv.getContext("2d"); let x = 24;
  g.fillStyle = "#94a3b8"; g.font = "12px system-ui"; for (const n of sizes) { g.drawImage(at(n), x, 200 - n); g.fillText(`${n}px`, x, 222); x += n + 24; }
  return { canvas: pv, files: [{ name: "favicons.zip", blob: zipBlob }, { name: "favicon.ico", blob: new Blob([ico], { type: "image/x-icon" }) }], text: snippet, textName: "favicon-tags.html", textLabel: "Paste into your page's <head>" };
}
function letterIcon(v, size = 512) {
  const o = canvas(size, size), g = o.getContext("2d"), shape = v("shape");
  g.fillStyle = v("bg"); g.beginPath();
  if (shape === "circle") g.arc(size / 2, size / 2, size / 2, 0, 7); else g.roundRect(0, 0, size, size, shape === "rounded" ? size * 0.22 : 0);
  g.fill();
  const t = v("text") || "A", s = (size * v("size")) / 100 / Math.max(1, [...t].length * 0.55);
  g.fillStyle = v("fg"); g.font = `${v("weight")} ${Math.min(size * 0.8, s)}px ${G.FONTS[v("font")] || v("font")}`; g.textAlign = "center"; g.textBaseline = "middle";
  const m = g.measureText(t), dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.fillText(t, size / 2, size / 2 + (isFinite(dy) ? dy : 0)); return o;
}
const ORIENT = { 1: "Normal", 3: "Rotated 180°", 6: "Rotated 90° clockwise", 8: "Rotated 90° counter-clockwise" };
function metaHtml(img, m) {
  const rows = Object.entries(m.exif).filter(([k]) => !/^GPS/.test(k)).map(([k, x]) => [k, k === "Orientation" ? ORIENT[x] || x : k === "ExposureTime" && x < 1 ? `1/${Math.round(1 / x)} s` : k === "FNumber" ? `f/${(+x).toFixed(1)}` : Array.isArray(x) ? x.map((n) => (typeof n === "number" ? +n.toFixed(3) : n)).join(", ") : typeof x === "number" ? +x.toFixed(4) : x]);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const gps = m.gps && m.gps.lat != null ? `<div class="img-warn"><b>📍 This photo contains a location.</b> ${m.gps.lat.toFixed(5)}, ${m.gps.lon.toFixed(5)}${m.gps.alt ? ` · ${(+m.gps.alt).toFixed(0)} m` : ""}. Anyone you send it to can see where it was taken. <a href="https://www.openstreetmap.org/?mlat=${m.gps.lat}&mlon=${m.gps.lon}#map=15/${m.gps.lat}/${m.gps.lon}" target="_blank" rel="noopener">Open map ↗</a> · Use EXIF Remover to strip it.</div>` : `<p class="ok-note">✓ No GPS location in this file.</p>`;
  return `${gps}<table class="kv"><tr><th>File</th><td>${esc(img.name)}</td></tr><tr><th>Type</th><td>${esc(img.type || "unknown")}</td></tr><tr><th>Dimensions</th><td>${img.w} × ${img.h} px (${((img.w * img.h) / 1e6).toFixed(1)} MP)</td></tr><tr><th>Metadata blocks</th><td>${m.found.length ? esc(m.found.join(", ")) : "None found"}</td></tr>${rows.map(([k, x]) => `<tr><th>${esc(k)}</th><td>${esc(x)}</td></tr>`).join("")}</table>${rows.length ? "" : `<p class="muted">No camera (EXIF) data in this file.</p>`}`;
}
async function gifFrom({ imgs, v }) {
  const W = Math.max(16, v("width") | 0), first = imgs[0].c, H = Math.round((W * (v("fit") === "first" ? first.height / first.width : 1)) / (v("fit") === "first" ? 1 : 1)) || W;
  const h = v("fit") === "square" ? W : H;
  const frames = imgs.map((i) => { const o = canvas(W, h), g = o.getContext("2d"); g.fillStyle = v("bg"); g.fillRect(0, 0, W, h); const s = v("cover") ? Math.max(W / i.c.width, h / i.c.height) : Math.min(W / i.c.width, h / i.c.height); const sm = resize(i.c, i.c.width * s, i.c.height * s); g.drawImage(sm, (W - sm.width) / 2, (h - sm.height) / 2); return o; });
  if (v("bounce") && frames.length > 2) frames.push(...frames.slice(1, -1).reverse());
  const bytes = encodeGif(frames, { delay: v("delay"), loop: v("loop") ? 0 : -1, dither: v("dither") });
  const blob = new Blob([bytes], { type: "image/gif" }), url = URL.createObjectURL(blob);
  const node = document.createElement("div"); node.className = "img-gifprev"; node.innerHTML = `<img alt="Animated GIF preview" src="${url}"><p class="muted">${frames.length} frames · ${W}×${h} · ${(bytes.length / 1024).toFixed(0)} KB</p>`;
  return { node, files: [{ name: "animation.gif", blob }] };
}
const gifFields = [N("delay", "Frame delay (ms)", 500, 20, 10000), N("width", "Width (px)", 480, 16, 1600), S("fit", "Shape", "first", [["first", "Same shape as first image"], ["square", "Square"]]), B("cover", "Fill the frame (crop edges)"), Col("bg", "Background", "#ffffff"), B("loop", "Loop forever", true), B("bounce", "Play forward then back"), B("dither", "Dither (smoother gradients)", true)];

// Simple webcam UI (files: "camera").
export async function startCamera(box, onShot) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser doesn't offer camera access here");
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
  box.innerHTML = `<div class="cam"><video autoplay playsinline muted></video><div class="cam-count" hidden></div></div><div class="bar"><label class="fld"><span>Timer</span><select id="camt"><option value="0">None</option><option value="3" selected>3 s</option><option value="5">5 s</option><option value="10">10 s</option></select></label><label class="fld chk"><input type="checkbox" id="camm" checked><span>Mirror</span></label><button class="btn primary" id="camshot">📸 Take photo</button><button class="btn ghost" id="camstop">Stop camera</button></div>`;
  const vid = box.querySelector("video"), cnt = box.querySelector(".cam-count"); vid.srcObject = stream;
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  box.querySelector("#camstop").onclick = () => { stop(); box.innerHTML = `<p class="muted">Camera stopped.</p>`; };
  box.querySelector("#camshot").onclick = async () => {
    for (let n = +box.querySelector("#camt").value; n > 0; n--) { cnt.hidden = false; cnt.textContent = n; await new Promise((r) => setTimeout(r, 1000)); }
    cnt.hidden = true;
    const c = canvas(vid.videoWidth, vid.videoHeight), g = c.getContext("2d"); if (box.querySelector("#camm").checked) { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(vid, 0, 0);
    const d = new Date(), name = `photo-${d.toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
    onShot(await fileOf(c, "image/png", name));
  };
  return stop;
}

// ---------- the tools ----------
export const TOOLS = {
  // ----- core editing -----
  "photo-editor": { files: "one", sample: "photo", overlay: "point", suffix: "-edited", hint: "Drag the sliders. Hold Compare to see the original. Click the photo to place the caption.",
    fields: [S("look", "Look", "None", Object.keys(F.LOOKS)), R("brightness", "Brightness", 0, -100, 100), R("contrast", "Contrast", 0, -100, 100), R("saturation", "Saturation", 0, -100, 100), R("exposure", "Exposure", 0, -100, 100), R("temperature", "Warmth", 0, -100, 100), R("tint", "Tint", 0, -100, 100), R("highlights", "Highlights", 0, -100, 100), R("shadows", "Shadows", 0, -100, 100), R("fade", "Fade", 0, 0, 100), R("vig", "Vignette", 0, 0, 100), R("grain", "Grain", 0, 0, 60), R("sharp", "Sharpen", 0, 0, 100), S("ratio", "Crop", "0", RATIOS), S("rot", "Rotate", "0", [["0", "0°"], ["90", "90°"], ["180", "180°"], ["270", "270°"]]), B("fh", "Flip horizontally"), Tx("text", "Caption (optional)", "", "Type text to place on the photo"), R("tsize", "Caption size", 6, 2, 20), Col("tcolor", "Caption color", "#ffffff")],
    each: (c, v, { k, st }) => {
      let o = rotateFlip(cropToRatio(c, v("ratio")), +v("rot"), v("fh"));
      const look = F.LOOKS[v("look")] || {}, adj = {}; for (const key of ["brightness", "contrast", "saturation", "exposure", "temperature", "tint", "highlights", "shadows", "fade"]) adj[key] = (look[key] || 0) + v(key);
      if (Object.values(adj).some(Boolean)) o = F.adjust(o, adj);
      if (v("vig")) o = F.vignette(o, { amount: v("vig") / 100 });
      if (v("grain")) o = F.grain(o, { amount: v("grain") });
      if (v("sharp")) o = F.unsharp(o, 2 * k, v("sharp") / 40);
      if (v("text")) { o = o === c ? toCanvas(o) : o; G.drawText(o.getContext("2d"), v("text"), { x: st.pt.x, y: st.pt.y, size: (o.width * v("tsize")) / 100, color: v("tcolor"), stroke: "#000000", strokeW: (o.width * v("tsize")) / 1500, shadow: (o.width * v("tsize")) / 300 }); }
      return o;
    } },
  "screenshot-studio": { files: "many", sample: "screenshot", out: "png", suffix: "-framed", compare: false, hint: "Frame a screenshot with a window, background and shadow, ready for a post or slide.",
    fields: [S("style", "Window", "mac", [["none", "No window"], ["mac", "macOS"], ["browser", "Browser"], ["windows", "Windows"]]), Tx("title", "Window title / URL", "localkit.app"), BG("bg", "Sunset"), R("pad", "Padding", 64, 0, 200), R("radius", "Corner radius", 12, 0, 40), R("shadow", "Shadow", 40, 0, 100), B("dark", "Dark window")],
    each: (c, v, { k }) => { const s = Math.max(1, c.width / 1200); return v("style") === "none" ? G.frame(c, { pad: v("pad") * s, bg: v("bg"), radius: v("radius") * s, shadow: v("shadow") * s }) : G.windowFrame(c, { style: v("style"), title: v("title"), dark: v("dark"), bg: v("bg"), pad: v("pad"), radius: v("radius") }); void k; } },
  "image-compressor": { files: "many", sample: "photos", out: "auto", quality: 72, showEncoded: true, suffix: "-compressed", hint: "Lower the quality until you see a difference, then nudge it back up. Auto picks JPEG for photos and WebP for images with transparency.",
    fields: [N("max", "Max width/height (px, 0 = keep)", 0, 0, 20000)], each: (c, v, { k }) => fitWithin(c, v("max") * k) },
  "image-converter": { files: "many", sample: "photos", out: "png", compare: false, hint: "Pick the format below. Several files download as a ZIP.", each: (c) => c },
  "image-resizer": { files: "many", sample: "photo", suffix: "-resized", compare: false, fields: resizeFields(), each: resizeEach },
  "image-cropper": { files: "one", sample: "photo", overlay: "crop", suffix: "-cropped", hint: "Drag on the image to draw the crop, drag inside it to move, drag a corner to resize.", fields: [S("ratio", "Aspect ratio", "free", [["free", "Free"], ...RATIOS.slice(1)])], each: (c, v, { st }) => cropRect(c, st.crop) },
  "image-rotator": { files: "many", sample: "photo", suffix: "-rotated", compare: false, fields: [...rotateFields, R("straight", "Straighten (°)", 0, -45, 45, 0.5)], each: (c, v) => straighten(rotateFlip(c, +v("rot"), v("fh"), v("fv")), v("straight")) },
  "image-optimizer": { files: "many", sample: "photos", out: "webp", quality: 80, suffix: "", showEncoded: true, hint: "Web-ready in one step: resized to fit, converted to WebP, metadata removed.", fields: [N("max", "Max width/height (px)", 1920, 16, 10000)], each: (c, v, { k }) => fitWithin(c, v("max") * k) },
  "batch-resize": { files: "many", sample: "photos", suffix: "-resized", compare: false, fields: resizeFields(800), each: resizeEach },
  "batch-converter": { files: "many", sample: "photos", out: "webp", compare: false, each: (c) => c },
  "batch-compressor": { files: "many", sample: "photos", out: "auto", quality: 70, showEncoded: true, suffix: "-compressed", fields: [N("max", "Max width/height (px, 0 = keep)", 0, 0, 20000)], each: (c, v, { k }) => fitWithin(c, v("max") * k) },
  "pixelate": { files: "one", sample: "portrait", overlay: "regions", suffix: "-pixelated", hint: "Drag over the parts to hide: faces, names, number plates. Each box can be removed with ✕.",
    fields: [S("how", "Hide with", "pixelate", [["pixelate", "Pixelate"], ["blur", "Blur"], ["black", "Black box"]]), R("block", "Strength", 16, 4, 60)],
    each: (c, v, { k, st }) => { let o = toCanvas(c); for (const r of st.regions) { const rr = { x: r.x * c.width, y: r.y * c.height, w: r.w * c.width, h: r.h * c.height }; if (v("how") === "pixelate") o = F.pixelate(o, v("block") * k, rr); else if (v("how") === "black") { const g = o.getContext("2d"); g.fillStyle = "#000"; g.fillRect(rr.x, rr.y, rr.w, rr.h); } else { const b = blur(cropRect(o, r), v("block") * k * 0.8); o.getContext("2d").drawImage(b, rr.x, rr.y); } } return o; } },
  "image-splitter": { files: "one", sample: "photo", out: "png", hint: "For Instagram grids, carousels or printing posters across pages.", fields: [N("cols", "Columns", 3, 1, 20), N("rows", "Rows", 3, 1, 20), B("square", "Crop to square tiles first")],
    run: ({ imgs, v, preview }) => {
      const cols = Math.max(1, v("cols") | 0), rows = Math.max(1, v("rows") | 0); let c = imgs[0].c; if (v("square")) c = cropToRatio(c, cols / rows);
      const tw = c.width / cols, th = c.height / rows;
      if (preview) { const o = toCanvas(c), g = o.getContext("2d"); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = Math.max(2, c.width / 300); g.setLineDash([10, 6]); for (let i = 1; i < cols; i++) { g.beginPath(); g.moveTo(i * tw, 0); g.lineTo(i * tw, c.height); g.stroke(); } for (let j = 1; j < rows; j++) { g.beginPath(); g.moveTo(0, j * th); g.lineTo(c.width, j * th); g.stroke(); } for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) lbl(g, String(j * cols + i + 1), i * tw + 8, j * th + 8, Math.max(12, tw / 12)); return { canvas: o, note: `${cols * rows} tiles` }; }
      const images = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) images.push({ name: `${baseName(imgs[0].name)}-${String(j * cols + i + 1).padStart(2, "0")}.png`, canvas: cropRect(c, { x: i / cols, y: j / rows, w: 1 / cols, h: 1 / rows }) });
      return { images };
    } },
  "image-combiner": { files: "many", sample: "photos", out: "jpeg", name: "combined", fields: [S("dir", "Direction", "horizontal", [["horizontal", "Side by side"], ["vertical", "Stacked"], ["grid", "Grid"]]), N("cols", "Grid columns", 2, 1, 10), R("gap", "Gap", 12, 0, 100), Col("bg", "Background", "#ffffff"), B("same", "Make images the same height/width", true)],
    run: ({ imgs, v, k }) => {
      const list = imgs.map((i) => i.c);
      if (v("dir") === "grid") { const cols = Math.max(1, v("cols") | 0), cell = Math.max(...list.map((c) => Math.max(c.width, c.height))); return { canvas: G.contactSheet(list, [], { cols, cell, gap: v("gap") * k, bg: v("bg"), captions: false }) }; }
      return { canvas: G.combine(list, { dir: v("dir"), gap: v("gap") * k, bg: v("bg"), align: v("same") ? "fit" : "none" }) };
    } },
  "image-dimensions": { files: "many", sample: "photos", full: true, noSave: true,
    run: ({ imgs }) => {
      const gcd = (a, b) => (b ? gcd(b, a % b) : a), esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
      const rows = imgs.map((i) => { const d = gcd(i.w, i.h); return [i.name, `${i.w} × ${i.h}`, `${i.w / d}:${i.h / d}${i.w / d > 50 ? ` (≈ ${(i.w / i.h).toFixed(2)}:1)` : ""}`, ((i.w * i.h) / 1e6).toFixed(2) + " MP", i.w > i.h ? "Landscape" : i.w < i.h ? "Portrait" : "Square", (i.type || "").replace("image/", "").toUpperCase() || "?", (i.size / 1024).toFixed(0) + " KB", `${(i.w / 300 * 2.54).toFixed(1)} × ${(i.h / 300 * 2.54).toFixed(1)} cm`]; });
      const text = ["File,Width × Height,Aspect,Megapixels,Orientation,Type,Size,Print size at 300 dpi", ...rows.map((r) => r.map((x) => `"${x}"`).join(","))].join("\n");
      return { html: `<table class="kv grid"><tr>${["File", "Pixels", "Aspect ratio", "Megapixels", "Orientation", "Type", "Size", "Print at 300 dpi"].map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table>`, text, textName: "image-dimensions.csv", textLabel: "As CSV" };
    } },
  "image-compare": { files: "two", sample: compareSample, out: "png", name: "difference", hint: "Drop two versions of an image: before and after, two exports, two screenshots.",
    fields: [S("mode", "View", "slider", [["slider", "Slider"], ["side", "Side by side"], ["diff", "Difference (highlight changes)"], ["blink", "Blink"]]), R("sens", "Change sensitivity", 24, 1, 100)],
    run: ({ imgs, v }) => {
      if (imgs.length < 2) return { html: `<p class="muted">Add a second image to compare.</p>` };
      const a = imgs[0].c, b = resizeTo(imgs[1].c, a.width, a.height), W = a.width, H = a.height;
      const pa = ctx2d(a).getImageData(0, 0, W, H).data, pb = ctx2d(b).getImageData(0, 0, W, H).data, d = canvas(W, H), dg = d.getContext("2d"), di = dg.createImageData(W, H), t = v("sens") * 2;
      let changed = 0; for (let i = 0; i < pa.length; i += 4) { const diff = Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]); const l = lum(pa[i], pa[i + 1], pa[i + 2]) * 0.35 + 150; if (diff > t) { changed++; di.data.set([255, 40, 80, 255], i); } else di.data.set([l, l, l, 255], i); }
      dg.putImageData(di, 0, 0);
      const pct = (100 * changed) / (W * H), note = `${pct < 0.01 && changed ? "<0.01" : pct.toFixed(2)}% of pixels differ${imgs[1].w !== imgs[0].w || imgs[1].h !== imgs[0].h ? ` · sizes differ (${imgs[0].w}×${imgs[0].h} vs ${imgs[1].w}×${imgs[1].h}), second scaled to match` : ""}`;
      const mode = v("mode");
      if (mode === "diff") return { canvas: d, note };
      if (mode === "side") return { canvas: G.combine([a, b], { gap: Math.round(W / 60), bg: "#ffffff" }), note };
      const node = document.createElement("div"); node.className = "img-cmp " + mode;
      const ca = toCanvas(a), cb = toCanvas(b);
      node.append(ca, cb);
      if (mode === "slider") { const r = document.createElement("input"); r.type = "range"; r.min = 0; r.max = 100; r.value = 50; r.setAttribute("aria-label", "Slide between images"); const set = () => { cb.style.clipPath = `inset(0 0 0 ${r.value}%)`; node.style.setProperty("--x", r.value + "%"); }; r.oninput = set; set(); node.append(r); }
      else { let on = false; const tm = setInterval(() => { if (!node.isConnected) return clearInterval(tm); on = !on; cb.style.opacity = on ? 1 : 0; }, 700); }
      return { node, canvas: d, note, saveLabel: "Download difference image" };
    } },
  "image-watermark": { files: "many", sample: "photos", suffix: "-watermarked", fields: [Tx("text", "Watermark text", "© Your Name 2026"), S("wmode", "Layout", "tile", [["tile", "Tiled across the image"], ["single", "Single corner stamp"]]), S("pos", "Position (single)", "bottom-right", ["bottom-right", "bottom-left", "top-right", "top-left", "center"]), R("size", "Size", 4, 1, 15, 0.5), R("opacity", "Opacity", 30, 5, 100), R("angle", "Angle", -30, -90, 90), Col("color", "Color", "#ffffff")],
    each: (c, v) => G.watermark(c, v("text") || " ", { mode: v("wmode"), size: v("size") / 100, opacity: v("opacity") / 100, angle: v("angle"), color: v("color"), pos: v("pos") }) },
  "image-filters": effect([S("look", "Look", "Noir", Object.keys(F.LOOKS).filter((x) => x !== "None")), R("str", "Strength", 100, 0, 150)], (c, v) => { const L = F.LOOKS[v("look")] || {}, o = {}; for (const [k, x] of Object.entries(L)) o[k] = (x * v("str")) / 100; return F.adjust(c, o); }, { sample: "photo", suffix: "-filtered" }),
  "image-effects": effect([S("fx", "Effect", "Duotone", Object.keys(EFFECTS)), R("amt", "Amount", 50, 0, 100)], (c, v, { k }) => EFFECTS[v("fx")](c, v("amt"), k), { sample: "photo", suffix: "-fx" }),
  "grayscale-image": effect([R("amt", "Amount", 100, 0, 100), R("con", "Contrast", 0, -50, 50)], (c, v) => { let o = F.grayscale(c, v("amt") / 100); if (v("con")) o = F.adjust(o, { contrast: v("con") }); return o; }, { sample: "photo", suffix: "-bw" }),
  "sepia-filter": effect([R("amt", "Amount", 100, 0, 100), R("fade", "Faded edges", 30, 0, 100)], (c, v) => { let o = F.sepia(c, v("amt") / 100); if (v("fade")) o = F.vignette(o, { amount: v("fade") / 150, color: "#2b1a0e" }); return o; }, { sample: "photo", suffix: "-sepia" }),
  "invert-colors": effect([B("alpha", "Keep transparency", true)], (c) => F.invert(c), { sample: "photo", suffix: "-inverted" }),
  "duotone-effect": effect([Col("dark", "Shadows color", "#1e1b4b"), Col("light", "Highlights color", "#f472b6"), R("con", "Contrast", 20, 0, 100)], (c, v) => F.duotone(c, v("dark"), v("light"), 1 + v("con") / 50), { sample: "portrait", suffix: "-duotone" }),
  "posterize-image": effect([R("levels", "Color levels", 4, 2, 16)], (c, v) => F.posterize(c, v("levels")), { sample: "photo", suffix: "-posterized" }),
  "signature-extractor": { files: "one", sample: "signature", out: "png", suffix: "-signature", hint: "Photograph or scan the signature on plain white paper in good light. The paper turns transparent; only the ink stays.",
    fields: [R("t", "Paper vs ink cutoff", 160, 60, 240), R("soft", "Edge softness", 22, 0, 60), S("color", "Ink color", "navy", [["navy", "Blue pen"], ["black", "Black"], ["orig", "Keep the original"], ["custom", "Custom"]]), Col("ink", "Custom color", "#1e2a78"), B("trim", "Trim to the signature", true), R("pad", "Padding (px)", 12, 0, 100)],
    each: (c, v, { k }) => { const ink = { navy: "#1e2a78", black: "#111111", custom: v("ink") }[v("color")] || "#000000"; let o = F.extractInk(c, { threshold: v("t"), smooth: v("soft"), ink, keepColor: v("color") === "orig" }); return v("trim") ? trimAlpha(o, v("pad") * k) : o; } },
  "black-and-white-threshold": effect([R("t", "Cutoff", 128, 0, 255), B("dither", "Dither (dots instead of hard edges)")], (c, v) => F.threshold(c, v("t"), v("dither")), { sample: "signature", suffix: "-bw", out: "png" }),
  "emboss-effect": effect([R("s", "Strength", 1, 0.2, 4, 0.1)], (c, v) => F.emboss(c, v("s")), { sample: "photo", suffix: "-emboss" }),
  "edge-detection": effect([R("s", "Strength", 1.5, 0.2, 5, 0.1), B("inv", "Dark lines on white", true)], (c, v) => F.edges(c, { strength: v("s"), invert: v("inv") }), { sample: "photo", suffix: "-edges", out: "png" }),
  "photo-to-pencil-sketch": effect([R("r", "Line softness", 8, 1, 30), R("dark", "Darkness", 1, 0.3, 3, 0.1)], (c, v, { k }) => F.sketch(c, { radius: v("r") * k, darkness: v("dark") }), { sample: "portrait", suffix: "-sketch" }),
  "halftone-generator": effect([R("cell", "Dot size", 10, 3, 40), R("angle", "Screen angle", 45, 0, 90), B("cm", "Keep colors"), Col("color", "Dot color", "#111111"), Col("bg", "Paper color", "#ffffff")], (c, v, { k }) => F.halftone(c, { cell: Math.max(2, v("cell") * k), angle: v("angle"), colorMode: v("cm"), color: v("color"), bg: v("bg") }), { sample: "portrait", suffix: "-halftone", out: "png" }),
  "pixelate-image": effect([R("block", "Block size", 16, 2, 100)], (c, v, { k }) => F.pixelate(c, Math.max(1, v("block") * k)), { sample: "portrait", suffix: "-pixel", out: "png" }),
  "colorize-image": effect([Col("color", "Tint", "#0ea5e9"), R("amt", "Amount", 60, 0, 100)], (c, v) => F.colorize(c, v("color"), v("amt") / 100), { sample: "photo", suffix: "-tinted" }),
  "vignette": effect([R("amt", "Amount", 60, 0, 100), R("size", "Clear center", 55, 10, 100), Col("color", "Color", "#000000")], (c, v) => F.vignette(c, { amount: v("amt") / 100, size: v("size") / 100, color: v("color") }), { sample: "portrait", suffix: "-vignette" }),
  "film-grain": effect([R("amt", "Amount", 22, 1, 80), B("mono", "Monochrome grain", true)], (c, v) => F.grain(c, { amount: v("amt"), mono: v("mono") }), { sample: "photo", suffix: "-grain" }),
  "blur-image": effect([R("r", "Blur radius", 12, 0, 80)], (c, v, { k }) => blur(c, v("r") * k), { sample: "photo", suffix: "-blur" }),
  "sharpen-image": effect([R("amt", "Amount", 80, 0, 300), R("r", "Radius", 1.5, 0.5, 6, 0.1)], (c, v, { k }) => F.unsharp(c, v("r") * k, v("amt") / 100), { sample: "photo", suffix: "-sharp" }),
  "gamma-correction": effect([R("g", "Gamma", 1.4, 0.2, 3, 0.05)], (c, v) => F.gamma(c, v("g")), { sample: "photo", suffix: "-gamma" }),
  "hue-shift": effect([R("deg", "Hue rotation (°)", 120, -180, 180), R("sat", "Saturation", 100, 0, 200)], (c, v) => F.hueShift(c, v("deg"), v("sat") / 100), { sample: "photo", suffix: "-hue" }),
  "solarize": effect([R("t", "Threshold", 128, 0, 255)], (c, v) => F.solarize(c, v("t")), { sample: "photo", suffix: "-solarized" }),
  "color-blindness-check-image": { files: "one", sample: "screenshot", out: "png", compare: false, hint: "See how a chart, map or UI reads for people with color vision deficiency.",
    fields: [S("type", "Show", "all", [["all", "All four, side by side"], ...Object.keys(F.CVD).map((x) => [x, x])])],
    run: ({ imgs, v }) => {
      const c = imgs[0].c, label = { Protanopia: "Protanopia (no red cones, ~1% of men)", Deuteranopia: "Deuteranopia (no green cones, ~1% of men)", Tritanopia: "Tritanopia (no blue cones, rare)", Achromatopsia: "Achromatopsia (no color)" };
      if (v("type") !== "all") { const o = F.simulateCvd(c, v("type")); lbl(o.getContext("2d"), label[v("type")], 10, 10, Math.max(12, c.width / 50)); return { canvas: o }; }
      const list = [["Original", c], ...Object.keys(F.CVD).map((t) => [label[t], F.simulateCvd(c, t)])], gap = Math.round(c.width / 60), cols = 2, rows = 3;
      const o = canvas(cols * c.width + gap * (cols + 1), rows * c.height + gap * (rows + 1)), g = o.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, o.width, o.height);
      list.forEach(([n, im], i) => { const x = gap + (i % cols) * (c.width + gap), y = gap + Math.floor(i / cols) * (c.height + gap); g.drawImage(im, x, y); lbl(g, n, x + 8, y + 8, Math.max(12, c.width / 45)); });
      return { canvas: o };
    } },
  "image-viewer": { files: "many", sample: "photos", full: true, noSave: true, hint: "Keys: ← → next/previous, + − zoom, 0 fit, R rotate, F flip.",
    run: ({ imgs }) => {
      const node = document.createElement("div"); node.className = "img-viewer"; node.tabIndex = 0;
      node.innerHTML = `<div class="bar"><button class="btn sm" data-a="prev">←</button><button class="btn sm" data-a="next">→</button><button class="btn sm ghost" data-a="out">−</button><button class="btn sm ghost" data-a="fit">Fit</button><button class="btn sm ghost" data-a="one">100%</button><button class="btn sm ghost" data-a="in">+</button><button class="btn sm ghost" data-a="rot">↻</button><button class="btn sm ghost" data-a="flip">⇋</button><button class="btn sm ghost" data-a="fs">Full screen</button><span class="muted vinfo"></span></div><div class="vstage"><canvas></canvas></div>`;
      const stage = node.querySelector(".vstage"), cv = node.querySelector("canvas"), info = node.querySelector(".vinfo");
      let i = 0, z = 0, rot = 0, flip = false, px = 0, py = 0;
      const draw = () => { const im = imgs[i]; cv.width = im.c.width; cv.height = im.c.height; cv.getContext("2d").drawImage(im.c, 0, 0); const fit = Math.min(stage.clientWidth / im.c.width, (stage.clientHeight || 500) / im.c.height, 1) || 1, s = z || fit; cv.style.transform = `translate(${px}px,${py}px) rotate(${rot}deg) scale(${flip ? -s : s},${s})`; info.textContent = `${i + 1} / ${imgs.length} · ${im.name} · ${im.w}×${im.h} · ${Math.round(s * 100)}%`; };
      const act = (a) => { const im = imgs[i], fit = Math.min(stage.clientWidth / im.c.width, (stage.clientHeight || 500) / im.c.height, 1) || 1, cur = z || fit; if (a === "next" || a === "prev") { i = (i + (a === "next" ? 1 : imgs.length - 1)) % imgs.length; z = 0; px = py = 0; rot = 0; } if (a === "in") z = Math.min(16, cur * 1.25); if (a === "out") z = Math.max(0.05, cur / 1.25); if (a === "fit") { z = 0; px = py = 0; } if (a === "one") z = 1; if (a === "rot") rot = (rot + 90) % 360; if (a === "flip") flip = !flip; if (a === "fs") (node.requestFullscreen?.() || Promise.resolve()).catch(() => {}); draw(); };
      node.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b) act(b.dataset.a); });
      node.addEventListener("keydown", (e) => { const m = { ArrowRight: "next", ArrowLeft: "prev", "+": "in", "=": "in", "-": "out", 0: "fit", 1: "one", r: "rot", f: "flip" }[e.key]; if (m) { e.preventDefault(); act(m); } });
      stage.addEventListener("wheel", (e) => { e.preventDefault(); act(e.deltaY < 0 ? "in" : "out"); }, { passive: false });
      let drag = null; stage.addEventListener("pointerdown", (e) => { drag = [e.clientX - px, e.clientY - py]; stage.setPointerCapture(e.pointerId); }); stage.addEventListener("pointermove", (e) => { if (drag) { px = e.clientX - drag[0]; py = e.clientY - drag[1]; draw(); } }); stage.addEventListener("pointerup", () => (drag = null));
      requestAnimationFrame(draw); setTimeout(draw, 60);
      return { node };
    } },
  "rotate-flip-and-crop-batch": { files: "many", sample: "photos", suffix: "-edited", compare: false, fields: [...rotateFields, S("ratio", "Crop to", "0", RATIOS), S("anchor", "Crop from", "center", ["center", "top", "bottom", "left", "right"]), R("border", "Border (px)", 0, 0, 200), Col("bcolor", "Border color", "#ffffff")],
    each: (c, v, { k }) => { let o = cropToRatio(rotateFlip(c, +v("rot"), v("fh"), v("fv")), v("ratio"), v("anchor")); if (v("border")) o = G.frame(o, { pad: v("border") * k, bg: v("bcolor"), radius: 0, shadow: 0 }); return o; } },
  "image-flipper": { files: "many", sample: "portrait", suffix: "-flipped", compare: false, fields: [S("dir", "Flip", "h", [["h", "Horizontally (mirror)"], ["v", "Vertically (upside down)"], ["both", "Both"]])], each: (c, v) => rotateFlip(c, 0, v("dir") !== "v", v("dir") !== "h") },
  "batch-rotate": { files: "many", sample: "photos", suffix: "-rotated", compare: false, fields: [S("rot", "Rotate", "90", [["90", "90° clockwise"], ["180", "180°"], ["270", "90° counter-clockwise"], ["0", "No rotation"]]), B("fh", "Flip horizontally"), B("fv", "Flip vertically")], each: (c, v) => rotateFlip(c, +v("rot"), v("fh"), v("fv")) },
  "batch-crop-to-ratio": { files: "many", sample: "photos", suffix: "-cropped", compare: false, fields: [S("ratio", "Aspect ratio", "1", RATIOS.slice(1)), S("anchor", "Keep", "center", [["center", "Center"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]]), N("w", "Then resize to width (px, 0 = keep)", 0, 0, 10000)],
    each: (c, v, { k }) => { const o = cropToRatio(c, v("ratio"), v("anchor")); return v("w") ? resize(o, v("w") * k, (v("w") * k * o.height) / o.width) : o; } },
  "add-border-and-frame": { files: "many", sample: "photos", suffix: "-framed", compare: false, fields: [BG("bg", "#ffffff"), R("pad", "Padding", 40, 0, 300), R("radius", "Corner radius", 0, 0, 120), R("shadow", "Shadow", 0, 0, 100), R("border", "Inner border", 0, 0, 60), Col("bcolor", "Inner border color", "#ffffff")],
    each: (c, v, { k }) => G.frame(c, { pad: v("pad") * k, bg: v("bg"), radius: v("radius") * k, shadow: v("shadow") * k, inset: v("border") * k, borderColor: v("bcolor") }) },
  "rounded-corners": { files: "many", sample: "photos", out: "png", suffix: "-rounded", compare: false, fields: [R("r", "Corner radius (% of short side)", 8, 0, 50)], each: (c, v) => G.roundedImage(c, (Math.min(c.width, c.height) * v("r")) / 100) },
  "circle-crop": { files: "one", sample: "portrait", out: "png", suffix: "-circle", compare: false, overlay: "point", hint: "Click the face to center the circle on it.", fields: [R("zoom", "Zoom", 1, 1, 4, 0.05), R("ring", "Ring width", 0, 0, 40), Col("ringc", "Ring color", "#ffffff"), N("size", "Output size (px, 0 = largest)", 0, 0, 4000)],
    each: (c, v, { k, st }) => G.circle(c, { zoom: v("zoom"), ox: st.pt.x, oy: st.pt.y, ring: v("ring") * k, ringColor: v("ringc"), size: v("size") ? v("size") * k : undefined }) },
  "stitch-screenshots-vertical": { files: "many", sample: "screenshots", out: "png", name: "stitched", fields: [R("gap", "Gap", 0, 0, 80), Col("bg", "Background", "#ffffff"), B("same", "Scale to the same width", true)], run: ({ imgs, v, k }) => ({ canvas: G.combine(imgs.map((i) => i.c), { dir: "vertical", gap: v("gap") * k, bg: v("bg"), align: v("same") ? "fit" : "none" }) }) },
  "stitch-images-side-by-side": { files: "many", sample: "photos", out: "jpeg", name: "side-by-side", fields: [R("gap", "Gap", 0, 0, 80), Col("bg", "Background", "#ffffff"), B("same", "Scale to the same height", true)], run: ({ imgs, v, k }) => ({ canvas: G.combine(imgs.map((i) => i.c), { dir: "horizontal", gap: v("gap") * k, bg: v("bg"), align: v("same") ? "fit" : "none" }) }) },
  "browser-mockup": mock((c, v) => G.windowFrame(c, { style: "browser", title: v("title"), dark: v("dark"), bg: v("bg"), pad: v("pad") }), [Tx("title", "Address", "localkit.app/dashboard"), BG("bg", "Ocean"), R("pad", "Padding", 56, 0, 200), B("dark", "Dark theme")]),
  "macos-window-frame": mock((c, v) => G.windowFrame(c, { style: "mac", title: v("title"), dark: v("dark"), bg: v("bg"), pad: v("pad") }), [Tx("title", "Window title", "Dashboard"), BG("bg", "Grape"), R("pad", "Padding", 56, 0, 200), B("dark", "Dark window")]),
  "windows-window-frame": mock((c, v) => G.windowFrame(c, { style: "windows", title: v("title"), dark: v("dark"), bg: v("bg"), pad: v("pad") }), [Tx("title", "Window title", "Dashboard"), BG("bg", "Mint"), R("pad", "Padding", 56, 0, 200), B("dark", "Dark window")]),
  "phone-mockup": mock((c, v) => G.phoneMockup(c, { color: v("color"), bg: v("bg"), pad: v("pad") }), [Col("color", "Phone color", "#111827"), BG("bg", "Grape"), R("pad", "Padding", 80, 0, 300)], "portrait"),
  "laptop-mockup": mock((c, v) => G.laptopMockup(c, { color: v("color"), bg: v("bg"), pad: v("pad") }), [Col("color", "Base color", "#cbd5e1"), BG("bg", "Night"), R("pad", "Padding", 80, 0, 300)]),
  // ----- converters -----
  "jpg-to-png": conv("png", "JPG", "image/jpeg,.jpg,.jpeg", "jpg"),
  "png-to-jpg": { ...conv("jpeg", "PNG", "image/png,.png", "png"), hint: "Transparent areas become the background color below (JPG has no transparency)." },
  "jpg-to-webp": conv("webp", "JPG", "image/jpeg,.jpg,.jpeg", "jpg"),
  "png-to-webp": conv("webp", "PNG", "image/png,.png", "png"),
  "webp-to-jpg": conv("jpeg", "WebP", "image/webp,.webp", "webp"),
  "webp-to-png": conv("png", "WebP", "image/webp,.webp", "webp"),
  "avif-to-jpg": conv("jpeg", "AVIF", "image/avif,.avif", "avif"),
  "avif-to-png": conv("png", "AVIF", "image/avif,.avif", "avif"),
  "bmp-to-png": conv("png", "BMP", "image/bmp,.bmp", "bmp"),
  "gif-to-png": conv("png", "GIF", "image/gif,.gif", "gif"),
  "image-to-ico": { files: "one", sample: "logo", full: true, noSave: true, accept: "image/*,.svg", fields: [B("s16", "16 px", true), B("s24", "24 px", true), B("s32", "32 px", true), B("s48", "48 px", true), B("s64", "64 px", true), B("s128", "128 px"), B("s256", "256 px", true), B("sq", "Pad to square (otherwise crop)", true)],
    run: async ({ imgs, v }) => {
      const src = v("sq") ? square(imgs[0].c, { size: Math.max(imgs[0].c.width, imgs[0].c.height) }) : cropToRatio(imgs[0].c, 1);
      const sizes = [16, 24, 32, 48, 64, 128, 256].filter((n) => v("s" + n)); if (!sizes.length) throw new Error("Pick at least one size");
      const ico = buildIco(await Promise.all(sizes.map(async (n) => ({ size: n, bytes: await pngOf(resize(src, n, n)) }))));
      const pv = canvas(sizes.reduce((a, n) => a + n + 20, 20), 300), g = pv.getContext("2d"); let x = 20; g.fillStyle = "#94a3b8"; g.font = "12px system-ui"; for (const n of sizes) { g.drawImage(resize(src, n, n), x, 270 - n); g.fillText(n + "", x, 290); x += n + 20; }
      return { canvas: pv, files: [{ name: baseName(imgs[0].name) + ".ico", blob: new Blob([ico], { type: "image/x-icon" }) }], note: `${sizes.length} sizes in one .ico · ${(ico.length / 1024).toFixed(1)} KB` };
    } },
  // ----- backgrounds -----
  "remove-solid-background": { files: "many", sample: "logoWhite", out: "png", overlay: "pick", suffix: "-transparent", hint: "Click the background to pick its color. Keep the inside off to also clear holes inside letters.",
    fields: [Col("color", "Background color", "#ffffff"), B("auto", "Detect the color from the edges", true), R("tol", "Tolerance", 18, 0, 100), R("feather", "Soft edge", 12, 0, 60), B("flood", "Only clear the outer background (keep inside)", true)],
    each: (c, v) => F.removeColor(c, v("auto") ? F.edgeColor(c) : v("color"), { tolerance: v("tol"), feather: v("feather"), flood: v("flood") }) },
  "remove-white-background": { files: "many", sample: "signature", out: "png", suffix: "-transparent", hint: "Great for signatures, stamps and logos scanned on white paper.",
    fields: [R("tol", "Tolerance", 22, 0, 100), R("feather", "Soft edge", 15, 0, 60), B("flood", "Only clear the outer background")], each: (c, v) => F.removeColor(c, "#ffffff", { tolerance: v("tol"), feather: v("feather"), flood: v("flood") }) },
  "green-screen-remover": { files: "many", sample: "green", out: "png", suffix: "-keyed",
    fields: [S("key", "Screen color", "green", [["green", "Green"], ["blue", "Blue"]]), R("tol", "Tolerance", 30, 0, 100), R("soft", "Softness", 25, 1, 100), R("spill", "Spill removal", 70, 0, 100), BG("bg", "transparent", "Replace background with")],
    each: (c, v) => { const o = F.chromaKey(c, { key: v("key"), tolerance: v("tol"), softness: v("soft"), spill: v("spill") }); if (v("bg") === "transparent") return o; const f = G.frame(o, { pad: 0, bg: v("bg"), radius: 0, shadow: 0 }); return f; } },
  "add-text-to-image": { files: "one", sample: "photo", overlay: "point", suffix: "-text", hint: "Click or drag on the image to place the text.",
    fields: [Tx("text", "Text", "Hello from LOCALKIT"), FONT("Sans"), R("size", "Size", 8, 1, 30, 0.5), Col("color", "Color", "#ffffff"), Col("stroke", "Outline color", "#000000"), R("sw", "Outline", 2, 0, 20), S("weight", "Weight", "700", [["400", "Regular"], ["700", "Bold"], ["900", "Black"]]), S("align", "Align", "center", ["left", "center", "right"]), B("box", "Background box"), Col("boxc", "Box color", "#000000"), R("shadow", "Shadow", 20, 0, 100), B("upper", "UPPERCASE")],
    each: (c, v, { st }) => { const o = toCanvas(c), s = (o.width * v("size")) / 100; G.drawText(o.getContext("2d"), v("text"), { x: st.pt.x, y: st.pt.y, size: s, font: v("font"), weight: v("weight"), color: v("color"), stroke: v("stroke"), strokeW: (v("sw") * s) / 20, align: v("align"), box: v("box") ? v("boxc") + "cc" : "", shadow: (v("shadow") * s) / 100, upper: v("upper") }); return o; } },
  // ----- metadata -----
  "image-metadata": { files: "one", sample: "photo", full: true, noSave: true, run: ({ imgs }) => ({ html: metaHtml(imgs[0], readMeta(imgs[0].bytes)) }) },
  "exif-viewer": { files: "one", sample: "photo", full: true, noSave: true, run: ({ imgs }) => ({ html: metaHtml(imgs[0], readMeta(imgs[0].bytes)) }) },
  "exif-remover": { files: "many", sample: "photos", full: true, hint: "JPEG, PNG and WebP are cleaned without re-compressing, so quality is untouched. Other formats are re-saved as PNG.", fields: [B("icc", "Keep color profile (recommended)", true)],
    run: async ({ imgs, v }) => {
      const files = [], rows = [];
      for (const i of imgs) {
        const before = readMeta(i.bytes); let out, how;
        try { out = stripMeta(i.bytes, { keepIcc: v("icc") }); how = "lossless"; } catch { out = await pngOf(i.c); how = "re-saved as PNG"; }
        const name = how === "lossless" ? i.name : baseName(i.name) + ".png";
        files.push({ name, blob: new Blob([out], { type: how === "lossless" ? i.type : "image/png" }) });
        rows.push(`<tr><td>${i.name.replace(/</g, "&lt;")}</td><td>${before.found.length ? before.found.join(", ") : "nothing"}${before.gps ? " <b>(incl. GPS location)</b>" : ""}</td><td>${(i.bytes.length / 1024).toFixed(1)} → ${(out.length / 1024).toFixed(1)} KB · ${how}</td></tr>`);
      }
      return { html: `<table class="kv grid"><tr><th>File</th><th>Removed</th><th>Result</th></tr>${rows.join("")}</table>`, files, zipName: "cleaned-images.zip" };
    } },
  "palette-from-image": { files: "one", sample: "photo", full: true, fields: [R("n", "Colors", 6, 2, 12)], out: "png", name: "palette",
    run: ({ imgs, v }) => {
      const pal = palette(imgs[0].c, v("n")), o = canvas(1200, 300), g = o.getContext("2d"), w = o.width / pal.length;
      pal.forEach((p, i) => { g.fillStyle = p.hex; g.fillRect(i * w, 0, w + 1, 300); g.fillStyle = lum(...p.rgb) > 140 ? "#111" : "#fff"; g.font = "600 22px ui-monospace, monospace"; g.fillText(p.hex, i * w + 16, 270); });
      const text = `:root {\n${pal.map((p, i) => `  --color-${i + 1}: ${p.hex}; /* ${(p.share * 100).toFixed(0)}% */`).join("\n")}\n}\n\n/* As a list: ${pal.map((p) => p.hex).join(", ")} */`;
      return { canvas: o, html: `<div class="swatches">${pal.map((p) => `<button class="sw" data-copy="${p.hex}" style="background:${p.hex};color:${lum(...p.rgb) > 140 ? "#111" : "#fff"}"><b>${p.hex}</b><small>${(p.share * 100).toFixed(0)}%</small></button>`).join("")}</div><p class="muted">Click a color to copy it.</p>`, text, textName: "palette.css", textLabel: "CSS variables" };
    } },
  // ----- GIFs -----
  "gif-maker": { files: "many", sample: "photos", full: true, fields: gifFields, hint: "Images play in the order listed; use ↑ ↓ to reorder.", run: gifFrom },
  "images-to-gif": { files: "many", sample: "photos", full: true, fields: gifFields, hint: "Images play in the order listed; use ↑ ↓ to reorder.", run: gifFrom },
  "gif-frame-extractor": { files: "one", sample: () => sampleAs("gif"), accept: "image/gif,.gif", full: true, out: "png", fields: [N("every", "Keep every Nth frame", 1, 1, 100)],
    run: ({ imgs, v }) => {
      const g = decodeGif(imgs[0].bytes), n = Math.max(1, v("every") | 0), frames = g.frames.filter((_, i) => i % n === 0);
      const images = frames.map((f, i) => ({ name: `${baseName(imgs[0].name)}-frame-${String(i * n + 1).padStart(3, "0")}.png`, canvas: f.canvas }));
      const sheet = G.contactSheet(frames.slice(0, 48).map((f) => f.canvas), images.map((x, i) => `${i * n + 1} · ${g.frames[i * n].delay}ms`), { cols: Math.min(6, frames.length), cell: 200, gap: 12, bg: "#ffffff" });
      return { canvas: sheet, images, note: `${g.frames.length} frames · ${g.width}×${g.height} · ${(g.frames.reduce((a, f) => a + f.delay, 0) / 1000).toFixed(1)} s total` };
    } },
  // ----- icons -----
  "favicon-generator": { files: "one", sample: "logo", full: true, noSave: true, accept: "image/*,.svg", fields: [BG("bg", "transparent"), R("pad", "Padding (%)", 6, 0, 30), R("radius", "Background corner radius (%)", 20, 0, 50), Tx("name", "Site name (for the manifest)", "My Site")],
    run: ({ imgs, v }) => faviconPack(square(imgs[0].c, { bg: v("bg"), padPct: v("pad"), radiusPct: v("radius") }), v("name")) },
  "letter-emoji-favicon": { files: "none", full: true, noSave: true, fields: [Tx("text", "Letters or emoji", "LK"), FONT("Sans"), S("weight", "Weight", "800", [["400", "Regular"], ["600", "Semibold"], ["800", "Bold"]]), Col("bg", "Background", "#4f46e5"), Col("fg", "Text color", "#ffffff"), S("shape", "Shape", "rounded", [["square", "Square"], ["rounded", "Rounded"], ["circle", "Circle"]]), R("size", "Text size", 62, 20, 100), Tx("name", "Site name", "My Site")],
    run: async ({ v }) => { const r = await faviconPack(letterIcon(v), v("name")); r.canvas = (() => { const big = letterIcon(v, 256), pv = canvas(big.width + r.canvas.width + 24, Math.max(256, r.canvas.height)), g = pv.getContext("2d"); g.drawImage(big, 0, 0); g.drawImage(r.canvas, big.width + 24, pv.height - r.canvas.height); return pv; })(); return r; } },
  "app-icon-generator": { files: "one", sample: "logo", full: true, noSave: true, accept: "image/*,.svg", hint: "Use a square image of at least 1024 px. iOS icons get a solid background because Apple rejects transparency.", fields: [Col("bg", "iOS background", "#ffffff"), R("pad", "Padding (%)", 10, 0, 30), B("ios", "iOS (App Store + all devices)", true), B("android", "Android (all densities + Play Store)", true)],
    run: async ({ imgs, v }) => {
      const src = imgs[0].c, files = [], master = square(src, { padPct: v("pad"), size: 1024 }), opaque = square(src, { bg: v("bg"), padPct: v("pad"), size: 1024 });
      if (v("ios")) { const sizes = [[20, 2], [20, 3], [29, 2], [29, 3], [40, 2], [40, 3], [60, 2], [60, 3], [20, 1], [29, 1], [40, 1], [76, 1], [76, 2], [83.5, 2], [1024, 1]], images = []; for (const [pt, sc] of sizes) { const px = Math.round(pt * sc), name = `Icon-${pt}@${sc}x.png`; if (!files.some((f) => f.name === "ios/AppIcon.appiconset/" + name)) files.push({ name: "ios/AppIcon.appiconset/" + name, bytes: await pngOf(resize(opaque, px, px)) }); images.push({ size: `${pt}x${pt}`, idiom: pt === 1024 ? "ios-marketing" : [76, 83.5].includes(pt) || sc === 1 ? "ipad" : "iphone", filename: name, scale: `${sc}x` }); } files.push({ name: "ios/AppIcon.appiconset/Contents.json", bytes: new TextEncoder().encode(JSON.stringify({ images, info: { version: 1, author: "localkit" } }, null, 2)) }); }
      if (v("android")) { for (const [d, n] of [["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192]]) { files.push({ name: `android/mipmap-${d}/ic_launcher.png`, bytes: await pngOf(resize(master, n, n)) }); files.push({ name: `android/mipmap-${d}/ic_launcher_round.png`, bytes: await pngOf(resize(G.circle(opaque), n, n)) }); } files.push({ name: "android/playstore-icon.png", bytes: await pngOf(resize(opaque, 512, 512)) }); }
      if (!files.length) throw new Error("Pick iOS, Android or both");
      const blob = await zip(files), pv = canvas(760, 220), g = pv.getContext("2d"); let x = 10; for (const n of [180, 120, 87, 58, 40]) { g.drawImage(resize(G.roundedImage(opaque, 1024 * 0.22), n, n), x, 200 - n); x += n + 20; } g.drawImage(resize(G.circle(opaque), 96, 96), x, 104);
      return { canvas: pv, files: [{ name: "app-icons.zip", blob }], note: `${files.length} files` };
    } },
  // ----- text on images -----
  "meme-generator": { files: "one", sample: "photo", suffix: "-meme", fields: [Tx("top", "Top text", "When the tool runs offline"), Tx("bottom", "Bottom text", "and nothing gets uploaded"), FONT("Impact"), R("size", "Text size", 9, 3, 20, 0.5), Col("color", "Fill", "#ffffff"), Col("stroke", "Outline", "#000000")],
    each: (c, v) => G.meme(c, v("top"), v("bottom"), { font: v("font"), size: v("size") / 100, color: v("color"), stroke: v("stroke") }) },
  "add-caption-to-image": { files: "many", sample: "photo", suffix: "-caption", compare: false, fields: [Tx("text", "Caption", "Sunrise over the valley, 6:12 am"), S("pos", "Position", "below", [["below", "Below the image"], ["above", "Above the image"]]), R("size", "Text size", 4.5, 1.5, 12, 0.5), FONT("Sans"), S("align", "Align", "center", ["left", "center", "right"]), Col("bg", "Bar color", "#ffffff"), Col("color", "Text color", "#111111")],
    each: (c, v) => G.caption(c, v("text"), { pos: v("pos"), size: v("size") / 100, bg: v("bg"), color: v("color"), font: v("font"), align: v("align") }) },
  "image-to-ascii-art": { files: "one", sample: "portrait", full: true, noSave: true, fields: [R("cols", "Width (characters)", 100, 20, 300), S("cs", "Characters", "Standard", Object.keys(G.CHARSETS)), B("inv", "For dark backgrounds"), B("color", "Show colored HTML preview")],
    run: ({ imgs, v }) => { const a = G.ascii(imgs[0].c, { cols: v("cols"), charset: v("cs"), invert: v("inv") }); return { text: a.text, textName: baseName(imgs[0].name) + "-ascii.txt", textLabel: "Text art", mono: true, html: v("color") ? `<div class="ascii-html">${a.html}</div>` : "", htmlFile: v("color") ? { name: baseName(imgs[0].name) + "-ascii.html", text: `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000">${a.html}` } : null }; } },
  "placeholder-image-generator": { files: "none", out: "png", name: "placeholder", fields: [N("w", "Width", 1200, 1, 8000), N("h", "Height", 630, 1, 8000), Col("bg", "Background", "#cbd5e1"), Col("fg", "Text color", "#475569"), Tx("text", "Text (blank = size)", "")],
    run: ({ v }) => { const w = Math.max(1, v("w") | 0), h = Math.max(1, v("h") | 0); if (w * h > 64e6) throw new Error("That's too large (max 64 megapixels)"); const svg = G.placeholderSvg(w, h, { bg: v("bg"), fg: v("fg"), text: v("text") }); return { canvas: G.placeholder(w, h, { bg: v("bg"), fg: v("fg"), text: v("text") }), name: `placeholder-${w}x${h}`, files: [{ name: `placeholder-${w}x${h}.svg`, blob: new Blob([svg], { type: "image/svg+xml" }), label: "Download SVG" }], text: svg, textName: `placeholder-${w}x${h}.svg`, textLabel: "SVG code" }; } },
  "image-to-base64": { files: "one", sample: "logo", full: true, noSave: true, fields: [S("as", "Output", "uri", [["uri", "Data URI"], ["raw", "Raw Base64"], ["css", "CSS background"], ["img", "HTML <img>"], ["md", "Markdown"]]), N("max", "Shrink first to max px (0 = original file)", 0, 0, 4000)],
    run: async ({ imgs, v }) => {
      const i = imgs[0]; let bytes = i.bytes, type = i.type || "image/png";
      if (v("max") && Math.max(i.w, i.h) > v("max")) { const b = await encode(fitWithin(i.c, v("max")), type === "image/jpeg" ? "image/jpeg" : "image/png", 0.85); bytes = new Uint8Array(await b.arrayBuffer()); type = b.type; }
      let s = ""; for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
      const b64 = btoa(s), uri = `data:${type};base64,${b64}`;
      const text = { uri, raw: b64, css: `background-image: url("${uri}");`, img: `<img src="${uri}" width="${i.w}" height="${i.h}" alt="">`, md: `![image](${uri})` }[v("as")];
      return { text, textName: baseName(i.name) + "-base64.txt", textLabel: `${(text.length / 1024).toFixed(1)} KB of text (${(bytes.length / 1024).toFixed(1)} KB image)`, mono: true };
    } },
  "batch-image-processor": { files: "many", sample: "photos", out: "webp", quality: 82, compare: false, hint: "Resize, convert and rename a batch in one go. Rename pattern: {name}, {n} (number), {w}, {h}.",
    fields: [N("maxw", "Max width (px, 0 = keep)", 1600, 0, 20000), N("maxh", "Max height (px, 0 = keep)", 0, 0, 20000), Tx("rename", "Rename pattern", "{name}"), B("strip", "Remove metadata", true)],
    each: (c, v, { k }) => { const mw = v("maxw") * k || Infinity, mh = v("maxh") * k || Infinity, s = Math.min(1, mw / c.width, mh / c.height); return s < 1 ? resize(c, c.width * s, c.height * s) : c; },
    rename: (img, v, n, out) => (v("rename") || "{name}").replace(/\{name\}/g, baseName(img.name)).replace(/\{n\}/g, String(n + 1).padStart(3, "0")).replace(/\{w\}/g, out.width).replace(/\{h\}/g, out.height) },
  "svg-to-png": { files: "one", sample: svgSample, accept: "image/svg+xml,.svg", out: "png", compare: false, hint: "SVG is redrawn at the target size, so edges stay sharp at any resolution.", fields: [N("w", "Width (px)", 1024, 1, 16000), B("lockh", "Keep aspect ratio", true), N("h", "Height (px, if not locked)", 1024, 1, 16000), BG("bg", "transparent")],
    run: ({ imgs, v, k }) => { const i = imgs[0], W = v("w") * k, H = v("lockh") ? (W * i.h) / i.w : v("h") * k, o = canvas(W, H), g = o.getContext("2d"); if (v("bg") !== "transparent") { const f = G.frame(canvas(W, H), { pad: 0, bg: v("bg"), radius: 0, shadow: 0 }); g.drawImage(f, 0, 0); } g.drawImage(i.img || i.c, 0, 0, o.width, o.height); return { canvas: o }; } },
  "webcam-photo": { files: "camera", out: "jpeg", quality: 92, compare: false, suffix: "", fields: [S("look", "Look", "None", Object.keys(F.LOOKS))], each: (c, v) => (v("look") === "None" ? c : F.adjust(c, F.LOOKS[v("look")])) },
};
export const SHAPE_HELPERS = { rotateFlip, cropToRatio };

// ---------- v0.8: design, social and remaining image tools ----------
const SIZES = { "instagram-post": [1080, 1080, "Instagram post"], "instagram-portrait": [1080, 1350, "Instagram portrait"], "instagram-story": [1080, 1920, "Instagram story / Reel"], "x-post": [1600, 900, "X / Twitter post"], "x-header": [1500, 500, "X / Twitter header"], "linkedin-post": [1200, 627, "LinkedIn post"], "linkedin-banner": [1584, 396, "LinkedIn banner"], "facebook-post": [1200, 630, "Facebook post"], "facebook-cover": [1640, 624, "Facebook cover"], "youtube-thumb": [1280, 720, "YouTube thumbnail"], "youtube-banner": [2560, 1440, "YouTube banner"], "og": [1200, 630, "Open Graph / link preview"], "pinterest": [1000, 1500, "Pinterest pin"], "tiktok": [1080, 1920, "TikTok"] };
// safe areas as fractions [x, y, w, h] of the canvas: where text and faces are never covered or cropped
const SAFE = { "instagram-story": [0.06, 0.14, 0.88, 0.67], "x-header": [0.05, 0.12, 0.9, 0.62], "linkedin-banner": [0.3, 0.08, 0.65, 0.84], "youtube-banner": [0.3046, 0.3854, 0.3906, 0.2292], "youtube-thumb": [0.03, 0.05, 0.78, 0.86] };
const GUIDE = { "x-header": "The avatar overlaps the bottom left on profiles.", "linkedin-banner": "The profile photo covers the left side on desktop.", "youtube-banner": "Only the middle box (1546 × 423) shows on every device; the rest appears on TVs and wide screens.", "youtube-thumb": "The video length badge covers the bottom right corner.", "instagram-story": "The top and bottom of Stories are covered by the app's buttons." };
function coverInto(src, w, h, { mode = "cover", bg = "#111111", ox = 0.5, oy = 0.5 } = {}) {
  const o = canvas(w, h), g = o.getContext("2d");
  if (mode === "blur") { const s = Math.max(w / src.width, h / src.height), bw = src.width * s, bh = src.height * s; g.drawImage(blur(resize(src, bw / 8, bh / 8), 6), (w - bw) / 2, (h - bh) / 2, bw, bh); g.fillStyle = "rgba(0,0,0,.15)"; g.fillRect(0, 0, w, h); }
  else if (mode === "contain") { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  const s = mode === "cover" ? Math.max(w / src.width, h / src.height) : Math.min(w / src.width, h / src.height), dw = src.width * s, dh = src.height * s;
  const big = s < 0.5 ? resize(src, dw, dh) : src;
  g.imageSmoothingQuality = "high"; g.drawImage(big, (w - dw) * ox, (h - dh) * oy, dw, dh); return o;
}
function drawSafe(o, key, k = 1) {
  const s = SAFE[key]; if (!s) return o; const g = o.getContext("2d"), [x, y, w, h] = [s[0] * o.width, s[1] * o.height, s[2] * o.width, s[3] * o.height];
  g.save(); g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = Math.max(2, 3 * k); g.setLineDash([12 * k, 8 * k]); g.strokeRect(x, y, w, h); g.strokeStyle = "rgba(0,0,0,.6)"; g.lineDashOffset = 10 * k; g.strokeRect(x, y, w, h); g.restore();
  lbl(g, "Safe area (guide only, not saved)", x + 8, y + 8, Math.max(12, o.width / 70)); return o;
}
const socialFields = (fixed, { headline = "Ship faster with private tools", sub = "Everything runs in your browser. Nothing is uploaded.", layout = "photo" } = {}) => [
  ...(fixed ? [] : [S("size", "Size", "instagram-post", Object.entries(SIZES).map(([k, [w, h, n]]) => [k, `${n} · ${w}×${h}`]))]),
  S("layout", "Layout", layout, [["photo", "Photo with text over it"], ["split", "Photo on one side, text on the other"], ["plain", "Background only (no photo)"], ["photoonly", "Photo only (no text)"]]),
  Tx("head", "Headline", headline), Tx("sub", "Subtitle", sub), Tx("tag", "Small label (top)", "LOCALKIT"),
  FONT("Sans"), S("align", "Text align", "left", ["left", "center"]), BG("bg", "Night", "Background"), Col("color", "Text color", "#ffffff"), Col("accent", "Label color", "#facc15"), R("dim", "Darken photo", 45, 0, 90), R("scale", "Text size", 100, 50, 200), B("guide", "Show safe-area guide", true),
];
function socialRender(c, v, k, key, preview) {
  const [W, H] = SIZES[key], w = W * k, h = H * k, lay = v("layout"), o = canvas(w, h), g = o.getContext("2d");
  const fill = (x, y, ww, hh) => { const f = G.frame(canvas(Math.max(1, ww), Math.max(1, hh)), { pad: 0, bg: v("bg") === "transparent" ? "Night" : v("bg"), radius: 0, shadow: 0 }); g.drawImage(f, x, y, ww, hh); };
  let tx = 0, tw = w;
  if (lay === "photo" || lay === "photoonly") { g.drawImage(coverInto(c, w, h), 0, 0); if (lay === "photo") { const gr = g.createLinearGradient(0, h * 0.25, 0, h); gr.addColorStop(0, `rgba(0,0,0,${v("dim") / 250})`); gr.addColorStop(1, `rgba(0,0,0,${v("dim") / 100})`); g.fillStyle = gr; g.fillRect(0, 0, w, h); } }
  else if (lay === "split") { const portrait = h > w * 1.1; if (portrait) { g.drawImage(coverInto(c, w, h * 0.55), 0, 0); fill(0, h * 0.55, w, h * 0.45); } else { fill(0, 0, w * 0.5, h); g.drawImage(coverInto(c, w * 0.5, h), w * 0.5, 0); tw = w * 0.5; } }
  else fill(0, 0, w, h);
  if (lay !== "photoonly") {
    const base = Math.min(w, h) * (v("scale") / 100), pad = Math.max(w, h) * 0.06, safe = SAFE[key], left = (lay === "split" ? 0 : safe ? safe[0] * w : 0) + pad, width = (lay === "split" ? tw : safe ? safe[2] * w : w) - pad * 2;
    const portraitSplit = lay === "split" && h > w * 1.1, top0 = portraitSplit ? h * 0.6 : 0, areaH = portraitSplit ? h * 0.4 : h;
    const hs = Math.max(14, base * (w / h > 2.5 ? 0.17 : 0.095)), ss = hs * 0.46, ls = hs * 0.3, al = v("align");
    const ax = al === "center" ? (left + width / 2) / w : left / w;
    const yMid = (top0 + areaH * (lay === "photo" ? 0.62 : 0.5)) / h;
    const hd = G.drawText(g, v("head"), { x: ax, y: yMid, size: hs, font: v("font"), weight: 800, color: v("color"), align: al, maxW: width, lineH: 1.08 });
    if (v("tag")) G.drawText(g, v("tag").toUpperCase(), { x: ax, y: (hd.top - ls * 1.6) / h, size: ls, font: v("font"), weight: 700, color: v("accent"), align: al, maxW: width });
    if (v("sub")) G.drawText(g, v("sub"), { x: ax, y: (hd.top + hd.height + ss * 1.4) / h, size: ss, font: v("font"), weight: 500, color: v("color"), align: al, maxW: width, lineH: 1.3 });
  }
  if (preview && v("guide")) drawSafe(o, key, k);
  return o;
}
const socialTool = (key, extra = {}) => ({ files: "one", sample: "photo", out: key === "youtube-thumb" ? "jpeg" : "png", quality: 90, compare: false, name: key, hint: `${SIZES[key][2]}: ${SIZES[key][0]} × ${SIZES[key][1]} px. ${GUIDE[key] || "Drop your own photo, or pick “Background only”."}`, fields: socialFields(true, extra),
  run: ({ imgs, v, k, preview }) => ({ canvas: socialRender(imgs[0].c, v, k, key, preview), name: `${key}-${SIZES[key][0]}x${SIZES[key][1]}` }) });
function iconSamples() {
  const shapes = [["home", (g) => { g.beginPath(); g.moveTo(32, 10); g.lineTo(56, 30); g.lineTo(50, 30); g.lineTo(50, 54); g.lineTo(14, 54); g.lineTo(14, 30); g.lineTo(8, 30); g.closePath(); g.fill(); }], ["star", (g) => { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 26, a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(32 + r * Math.cos(a), 34 + r * Math.sin(a)); } g.closePath(); g.fill(); }], ["heart", (g) => { g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 10, 8, 32, 22); g.bezierCurveTo(54, 8, 60, 34, 32, 54); g.fill(); }], ["circle", (g) => { g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill(); }], ["square", (g) => { g.beginPath(); g.roundRect(12, 12, 40, 40, 8); g.fill(); }], ["bolt", (g) => { g.beginPath(); g.moveTo(36, 6); g.lineTo(14, 36); g.lineTo(30, 36); g.lineTo(26, 58); g.lineTo(50, 26); g.lineTo(34, 26); g.closePath(); g.fill(); }]];
  const cols = ["#4f46e5", "#f59e0b", "#e11d48", "#0ea5e9", "#10b981", "#8b5cf6"];
  return Promise.all(shapes.map(async ([n, f], i) => { const c = canvas(64, 64), g = c.getContext("2d"); g.fillStyle = cols[i]; f(g); return fileOf(c, "image/png", `icon-${n}.png`); }));
}
const bgSizes = [["1920x1080", "Desktop 1920 × 1080"], ["2560x1440", "QHD 2560 × 1440"], ["3840x2160", "4K 3840 × 2160"], ["1080x1920", "Phone 1080 × 1920"], ["1170x2532", "iPhone 1170 × 2532"], ["1080x1080", "Square 1080"], ["1500x500", "Header 1500 × 500"]];
const dims = (v) => v("size").split("x").map(Number);
Object.assign(TOOLS, {
  "remove-metadata": TOOLS["exif-remover"],
  "color-blindness-simulator": TOOLS["color-blindness-check-image"],
  "color-extractor": { ...TOOLS["palette-from-image"], hint: "Finds the main colors by clustering every pixel. Click a swatch to copy it." },
  "blur-and-redact": { ...TOOLS["pixelate"], sample: "screenshot", suffix: "-redacted", hint: "Drag boxes over anything to hide: faces, names, emails, card or account numbers. Use Black box for text; blur can sometimes be reversed.", fields: [S("how", "Hide with", "black", [["black", "Black box (safest for text)"], ["pixelate", "Pixelate"], ["blur", "Blur"]]), R("block", "Strength", 18, 4, 60)] },
  "contact-sheet": { files: "many", sample: "photos", out: "jpeg", quality: 90, name: "contact-sheet", compare: false, fields: [N("cols", "Columns", 4, 1, 12), N("cell", "Cell size (px)", 300, 60, 1200), R("gap", "Gap", 16, 0, 80), B("cap", "File names under each image", true), Tx("title", "Title", "Contact sheet"), Col("bg", "Background", "#ffffff")],
    run: ({ imgs, v, k }) => ({ canvas: G.contactSheet(imgs.map((i) => i.c), imgs.map((i) => i.name), { cols: Math.max(1, v("cols") | 0), cell: v("cell") * k, gap: v("gap") * k, bg: v("bg"), captions: v("cap"), title: v("title") }) }) },
  "sprite-sheet-generator": { files: "many", sample: iconSamples, out: "png", name: "sprite", full: true, compare: false, hint: "Drop icons or animation frames. You get one PNG plus CSS classes and a JSON frame map.", fields: [N("pad", "Padding (px)", 2, 0, 64), N("cols", "Columns (0 = auto)", 0, 0, 50)],
    run: ({ imgs, v }) => { const s = G.spriteSheet(imgs.map((i) => i.c), imgs.map((i) => i.name), { pad: v("pad"), cols: v("cols") | 0 }); return { canvas: s.canvas, name: "sprite", text: s.css, textName: "sprite.css", textLabel: "CSS", files: [{ name: "sprite.json", blob: new Blob([s.json], { type: "application/json" }), label: "Download JSON" }, { name: "sprite.css", blob: new Blob([s.css], { type: "text/css" }), label: "Download CSS" }], note: `${imgs.length} sprites · ${s.canvas.width} × ${s.canvas.height}` }; } },
  "mesh-gradient-generator": { files: "none", out: "png", name: "mesh-gradient", fields: [S("size", "Size", "1920x1080", bgSizes), Col("c1", "Color 1", "#4f46e5"), Col("c2", "Color 2", "#ec4899"), Col("c3", "Color 3", "#f59e0b"), Col("c4", "Color 4", "#06b6d4"), R("seed", "Arrangement (try different numbers)", 7, 1, 200), R("grain", "Grain", 6, 0, 40)],
    run: ({ v, k }) => { const [w, h] = dims(v); return { canvas: G.meshGradient(w * k, h * k, [v("c1"), v("c2"), v("c3"), v("c4")], { seed: v("seed"), grainAmt: v("grain") }), name: `mesh-gradient-${w}x${h}` }; } },
  "background-generator": { files: "none", out: "png", name: "background", fields: [S("kind", "Style", "mesh", [["mesh", "Mesh gradient"], ["linear", "Linear gradient"], ["radial", "Radial gradient"], ["conic", "Conic gradient"], ["pattern", "Pattern"]]), S("size", "Size", "1920x1080", bgSizes), Col("c1", "Color 1", "#0f172a"), Col("c2", "Color 2", "#4f46e5"), Col("c3", "Color 3", "#ec4899"), R("angle", "Angle", 135, 0, 360), S("pat", "Pattern", "dots", G.PATTERNS), R("seed", "Arrangement", 11, 1, 200), R("grain", "Grain", 8, 0, 40)],
    run: ({ v, k }) => { const [w, h] = dims(v), W = w * k, H = h * k, cols = [v("c1"), v("c2"), v("c3")]; let o; const kind = v("kind");
      if (kind === "mesh") o = G.meshGradient(W, H, cols, { seed: v("seed") }); else if (kind === "pattern") o = G.pattern(W, H, v("pat"), { fg: v("c2"), bg: v("c1"), size: Math.max(8, 40 * k), stroke: Math.max(1, 3 * k) }); else o = G.gradient(W, H, cols, { type: kind, angle: v("angle") });
      if (v("grain")) G.addNoise(o, v("grain"), v("seed")); return { canvas: o, name: `background-${kind}-${w}x${h}` }; } },
  "pattern-generator": { files: "none", out: "png", name: "pattern", fields: [S("pat", "Pattern", "dots", G.PATTERNS), Col("fg", "Shape color", "#4f46e5"), Col("bg", "Background", "#eef2ff"), R("s", "Tile size", 32, 6, 200), R("stroke", "Line width", 3, 1, 20), N("w", "Width (px)", 1200, 16, 8000), N("h", "Height (px)", 800, 16, 8000)],
    run: ({ v, k }) => { const css = G.patternCss(v("pat"), { fg: v("fg"), bg: v("bg"), size: v("s"), stroke: v("stroke") }); return { canvas: G.pattern(v("w") * k, v("h") * k, v("pat"), { fg: v("fg"), bg: v("bg"), size: v("s") * k, stroke: v("stroke") * k }), name: `pattern-${v("pat")}`, ...(css ? { text: css, textName: `pattern-${v("pat")}.css`, textLabel: "Same pattern as CSS" } : { note: "This pattern needs the PNG; CSS can't draw it cleanly." }) }; } },
  "css-pattern-generator": { files: "none", out: "png", name: "css-pattern", hint: "Pure CSS backgrounds: no image request, sharp at any zoom. The PNG is there if you need it.", fields: [S("pat", "Pattern", "dots", ["dots", "grid", "stripes", "diagonal", "checks", "crosses", "circles"]), Col("fg", "Shape color", "#0f766e"), Col("bg", "Background", "#ecfeff"), R("s", "Tile size", 28, 6, 160), R("stroke", "Line width", 2, 1, 16)],
    run: ({ v, k }) => { const css = G.patternCss(v("pat"), { fg: v("fg"), bg: v("bg"), size: v("s"), stroke: v("stroke") }); return { canvas: G.pattern(900 * k, 500 * k, v("pat"), { fg: v("fg"), bg: v("bg"), size: v("s") * k, stroke: v("stroke") * k }), text: `.pattern {\n  ${css.replace(/\n/g, "\n  ")}\n}`, textName: "pattern.css", textLabel: "CSS (copy this)", html: `<div class="css-pat-prev" style="${css.replace(/"/g, "'").replace(/\n/g, " ")}"></div><p class="muted">Above: the CSS itself, rendered by your browser.</p>` }; } },
  "noise-texture-generator": { files: "none", out: "png", name: "noise", fields: [Col("base", "Base color", "#808080"), R("amt", "Amount", 40, 2, 128), B("mono", "Gray grain (off = colored)", true), B("alpha", "Transparent (grain only, to layer over things)", false), N("s", "Size (px)", 256, 16, 4096), R("seed", "Seed", 1, 1, 999)],
    run: ({ v, k }) => { const s = Math.max(16, v("s") * k), o = canvas(s, s), g = o.getContext("2d"); g.fillStyle = v("base"); g.fillRect(0, 0, s, s); G.addNoise(o, v("amt"), v("seed"), v("mono"));
      if (v("alpha")) { const d = g.getImageData(0, 0, s, s), p = d.data, [R0, G0, B0] = hexRgb(v("base")); for (let i = 0; i < p.length; i += 4) { const dv = (p[i] - R0 + p[i + 1] - G0 + p[i + 2] - B0) / 3; p[i + 3] = Math.min(255, Math.abs(dv) * 2.2); const c = dv > 0 ? 255 : 0; p[i] = p[i + 1] = p[i + 2] = c; } g.putImageData(d, 0, 0); }
      return { canvas: o, name: `noise-${v("s")}`, note: "Seamless when tiled. Use it as background-image with background-repeat: repeat." }; } },
  "social-image-maker": { files: "one", sample: "photo", out: "png", compare: false, name: "social", hint: "Pick a platform size, then edit the text. Drop your own photo or choose “Background only”.", fields: socialFields(false),
    run: ({ imgs, v, k, preview }) => ({ canvas: socialRender(imgs[0].c, v, k, v("size"), preview), name: `${v("size")}-${SIZES[v("size")][0]}x${SIZES[v("size")][1]}` }) },
  "social-image-resizer": { files: "one", sample: "photo", out: "jpeg", quality: 90, compare: false, hint: "One photo, every platform size, as a ZIP. Cover fills the frame (edges may be cropped); Fit keeps the whole photo over a blurred copy.", fields: [S("mode", "Fit", "cover", [["cover", "Cover (crop to fill)"], ["blur", "Fit on a blurred background"], ["contain", "Fit on a solid color"]]), Col("bg", "Solid color", "#111111"), ...Object.entries(SIZES).map(([key, [w, h, n]]) => B("p_" + key, `${n} (${w}×${h})`, ["instagram-post", "instagram-story", "x-post", "linkedin-post", "facebook-post", "youtube-thumb"].includes(key)))],
    run: ({ imgs, v, k, preview }) => { const keys = Object.keys(SIZES).filter((key) => v("p_" + key)); if (!keys.length) throw new Error("Tick at least one size");
      const outs = keys.map((key) => ({ key, c: coverInto(imgs[0].c, SIZES[key][0] * (preview ? 0.25 : 1), SIZES[key][1] * (preview ? 0.25 : 1), { mode: v("mode"), bg: v("bg") }) }));
      if (preview) { const sheet = G.contactSheet(outs.map((x) => x.c), outs.map((x) => SIZES[x.key][2]), { cols: Math.min(4, outs.length), cell: 260, gap: 14, bg: "#ffffff" }); return { canvas: sheet, note: `${outs.length} sizes. Save downloads them as a ZIP.` }; }
      return { images: outs.map((x) => ({ name: `${baseName(imgs[0].name)}-${x.key}-${SIZES[x.key][0]}x${SIZES[x.key][1]}.jpg`, canvas: x.c })) }; } },
  "instagram-post-1080-1080": socialTool("instagram-post"),
  "instagram-story-1080-1920": socialTool("instagram-story", { layout: "split" }),
  "x-twitter-post-image-1600-900": socialTool("x-post"),
  "x-twitter-header-1500-500": socialTool("x-header", { layout: "plain", headline: "Privacy-first tools for everyone", sub: "localkit.app" }),
  "linkedin-post-1200-627": socialTool("linkedin-post", { layout: "split" }),
  "linkedin-banner-1584-396": socialTool("linkedin-banner", { layout: "plain", headline: "Product designer · Lisbon", sub: "Building calm, fast software" }),
  "youtube-thumbnail-1280-720": socialTool("youtube-thumb", { headline: "I built 500 tools. Here's how", sub: "" }),
  "youtube-banner-2560-1440": socialTool("youtube-banner", { layout: "plain", headline: "LOCALKIT", sub: "New tools every week" }),
  "open-graph-image-1200-630": socialTool("og", { layout: "plain", headline: "How LOCALKIT keeps your files private", sub: "localkit.app/blog" }),
  "profile-picture-maker": { files: "one", sample: "portrait", out: "png", suffix: "-avatar", compare: false, overlay: "point", hint: "Click the face to center on it.", fields: [S("shape", "Shape", "circle", [["circle", "Circle"], ["rounded", "Rounded square"], ["square", "Square"]]), R("zoom", "Zoom", 1.1, 1, 4, 0.05), S("size", "Size", "800", [["400", "400 × 400"], ["800", "800 × 800"], ["1080", "1080 × 1080"]]), BG("bg", "transparent", "Background behind"), R("ring", "Ring width", 0, 0, 60), Col("ringc", "Ring color", "#ffffff")],
    each: (c, v, { k, st }) => { const S0 = +v("size") * k; let sq = G.circle(c, { zoom: v("zoom"), ox: st.pt.x, oy: st.pt.y, ring: 0, size: S0 });
      if (v("shape") !== "circle") { const s = Math.min(c.width, c.height) / v("zoom"), x = Math.min(c.width - s, Math.max(0, st.pt.x * c.width - s / 2)), y = Math.min(c.height - s, Math.max(0, st.pt.y * c.height - s / 2)); sq = canvas(S0, S0); sq.getContext("2d").drawImage(c, x, y, s, s, 0, 0, S0, S0); if (v("shape") === "rounded") sq = G.roundedImage(sq, S0 * 0.22); }
      const o = canvas(S0, S0), g = o.getContext("2d"); if (v("bg") !== "transparent") { g.save(); g.beginPath(); if (v("shape") === "circle") g.arc(S0 / 2, S0 / 2, S0 / 2, 0, 7); else g.roundRect(0, 0, S0, S0, v("shape") === "rounded" ? S0 * 0.22 : 0); g.clip(); g.drawImage(G.frame(canvas(S0, S0), { pad: 0, bg: v("bg"), radius: 0, shadow: 0 }), 0, 0); g.restore(); }
      g.drawImage(sq, 0, 0); if (v("ring")) { g.strokeStyle = v("ringc"); g.lineWidth = v("ring") * k; g.beginPath(); const r = v("ring") * k / 2; if (v("shape") === "circle") g.arc(S0 / 2, S0 / 2, S0 / 2 - r, 0, 7); else g.roundRect(r, r, S0 - 2 * r, S0 - 2 * r, v("shape") === "rounded" ? S0 * 0.22 : 0); g.stroke(); } return o; } },
});
