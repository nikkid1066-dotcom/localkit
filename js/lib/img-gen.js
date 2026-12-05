// Composition for LOCALKIT image tools: frames, device mockups, text, layouts and generated backgrounds.
import { canvas, toCanvas, hexRgb, rgbHex, hslToRgb } from "./img-core.js";

export const FONTS = { Impact: "Impact, 'Anton', 'Arial Black', sans-serif", Sans: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif", Serif: "Georgia, 'Times New Roman', serif", Mono: "ui-monospace, Menlo, Consolas, monospace", Rounded: "'Arial Rounded MT Bold', 'Nunito', system-ui, sans-serif", Hand: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive" };
export const BACKDROPS = {
  Sunset: ["#f97316", "#db2777"], Ocean: ["#0ea5e9", "#4f46e5"], Mint: ["#34d399", "#0ea5e9"], Grape: ["#8b5cf6", "#ec4899"], Night: ["#0f172a", "#334155"], Paper: ["#f5f5f4", "#e7e5e4"], Peach: ["#fecaca", "#fde68a"], Forest: ["#065f46", "#84cc16"],
};
function fillBackdrop(g, w, h, bg) {
  if (!bg || bg === "transparent") return;
  if (BACKDROPS[bg]) { const [a, b] = BACKDROPS[bg], gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; } else g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
}
export function roundedImage(src, r) { const o = canvas(src.width, src.height), g = o.getContext("2d"); g.beginPath(); g.roundRect(0, 0, src.width, src.height, Math.min(r, src.width / 2, src.height / 2)); g.clip(); g.drawImage(src, 0, 0); return o; }
/** Padding + background + rounded corners + shadow + border around an image. */
export function frame(src, { pad = 64, bg = "Ocean", radius = 16, shadow = 30, border = 0, borderColor = "#ffffff", inset = 0 } = {}) {
  const w = src.width + 2 * pad, h = src.height + 2 * pad, o = canvas(w, h), g = o.getContext("2d");
  fillBackdrop(g, w, h, bg);
  let img = src;
  if (inset) { const n = canvas(src.width + 2 * inset, src.height + 2 * inset), ng = n.getContext("2d"); ng.fillStyle = borderColor; ng.fillRect(0, 0, n.width, n.height); ng.drawImage(src, inset, inset); img = n; }
  const x = (w - img.width) / 2, y = (h - img.height) / 2;
  if (shadow) { g.save(); g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = shadow; g.shadowOffsetY = shadow / 3; g.fillStyle = "#000"; g.beginPath(); g.roundRect(x, y, img.width, img.height, radius); g.fill(); g.restore(); }
  g.save(); g.beginPath(); g.roundRect(x, y, img.width, img.height, radius); g.clip(); g.drawImage(img, x, y); g.restore();
  if (border) { g.strokeStyle = borderColor; g.lineWidth = border; g.beginPath(); g.roundRect(x - border / 2, y - border / 2, img.width + border, img.height + border, radius + border / 2); g.stroke(); }
  return o;
}
export function circle(src, { zoom = 1, ox = 0.5, oy = 0.5, ring = 0, ringColor = "#ffffff", size } = {}) {
  const s = Math.min(src.width, src.height) / zoom, S = size || Math.round(Math.min(src.width, src.height)), o = canvas(S, S), g = o.getContext("2d");
  const sx = Math.max(0, Math.min(src.width - s, ox * src.width - s / 2)), sy = Math.max(0, Math.min(src.height - s, oy * src.height - s / 2));
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - ring, 0, 7); g.save(); g.clip(); g.drawImage(src, sx, sy, s, s, ring, ring, S - 2 * ring, S - 2 * ring); g.restore();
  if (ring) { g.strokeStyle = ringColor; g.lineWidth = ring; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - ring / 2, 0, 7); g.stroke(); }
  return o;
}

// ---------- window and device frames ----------
export function windowFrame(src, { style = "browser", title = "localkit.app", dark = false, bg = "Ocean", pad = 56, radius = 12 } = {}) {
  const k = Math.max(1, src.width / 1200), bar = Math.round((style === "browser" ? 76 : style === "windows" ? 40 : 44) * k);
  const win = canvas(src.width, src.height + bar), g = win.getContext("2d");
  const chrome = dark ? "#1f2430" : style === "windows" ? "#f3f3f3" : "#eceef2", ink = dark ? "#cbd5e1" : "#334155";
  g.fillStyle = chrome; g.fillRect(0, 0, win.width, bar);
  g.drawImage(src, 0, bar);
  g.font = `${13 * k}px system-ui, sans-serif`; g.textBaseline = "middle";
  if (style === "windows") {
    g.fillStyle = ink; g.fillText(title, 16 * k, bar / 2);
    const bw = 46 * k; ["—", "☐", "✕"].forEach((s, i) => { const x = win.width - bw * (3 - i); if (i === 2) { g.fillStyle = dark ? "#2b3040" : "#e9e9e9"; } g.fillStyle = ink; g.textAlign = "center"; g.fillText(s, x + bw / 2, bar / 2); g.textAlign = "left"; });
  } else {
    const dots = ["#ff5f57", "#febc2e", "#28c840"], cy = style === "browser" ? 20 * k : bar / 2;
    dots.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc((20 + i * 20) * k, cy, 6 * k, 0, 7); g.fill(); });
    if (style === "mac") { g.fillStyle = ink; g.textAlign = "center"; g.fillText(title, win.width / 2, bar / 2); g.textAlign = "left"; }
    else {
      g.fillStyle = dark ? "#2b3142" : "#ffffff"; g.beginPath(); g.roundRect(84 * k, 8 * k, Math.min(220 * k, win.width / 3), 26 * k, [8 * k, 8 * k, 0, 0]); g.fill();
      g.fillStyle = ink; g.fillText(title.replace(/^https?:\/\//, "").split("/")[0].slice(0, 24), 96 * k, 21 * k);
      g.fillStyle = dark ? "#2b3142" : "#ffffff"; g.beginPath(); g.roundRect(84 * k, 40 * k, win.width - 168 * k, 28 * k, 14 * k); g.fill();
      g.fillStyle = dark ? "#94a3b8" : "#64748b"; g.fillText("🔒 " + (title.startsWith("http") ? title : "https://" + title), 100 * k, 54 * k);
      g.fillStyle = ink; g.fillText("←  →  ↻", 16 * k, 54 * k);
    }
  }
  return frame(roundedTop(win, radius * k), { pad: pad * k, bg, radius: radius * k, shadow: 40 * k });
}
const roundedTop = (c, r) => roundedImage(c, r);
export function phoneMockup(src, { color = "#111827", bg = "Grape", pad = 80 } = {}) {
  const sw = 390, sh = 844, scale = Math.max(sw / src.width, sh / src.height);
  const screen = canvas(sw * 2, sh * 2), sg = screen.getContext("2d");
  const k = scale * 2, dw = src.width * k, dh = src.height * k; sg.drawImage(src, (screen.width - dw) / 2, 0, dw, dh);
  const bz = 28, W = screen.width + bz * 2, H = screen.height + bz * 2, o = canvas(W + pad * 4, H + pad * 4), g = o.getContext("2d");
  fillBackdrop(g, o.width, o.height, bg);
  const x = pad * 2, y = pad * 2;
  g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 80; g.shadowOffsetY = 30; g.fillStyle = color; g.beginPath(); g.roundRect(x, y, W, H, 120); g.fill(); g.restore();
  g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 4; g.beginPath(); g.roundRect(x + 3, y + 3, W - 6, H - 6, 117); g.stroke();
  g.save(); g.beginPath(); g.roundRect(x + bz, y + bz, screen.width, screen.height, 94); g.clip(); g.fillStyle = "#000"; g.fillRect(x + bz, y + bz, screen.width, screen.height); g.drawImage(screen, x + bz, y + bz); g.restore();
  g.fillStyle = "#000"; g.beginPath(); g.roundRect(x + W / 2 - 120, y + bz + 22, 240, 70, 35); g.fill();
  return o;
}
export function laptopMockup(src, { color = "#cbd5e1", bg = "Night", pad = 80 } = {}) {
  const SW = 1440, SH = 900, screen = canvas(SW, SH), sg = screen.getContext("2d"), sc = Math.max(SW / src.width, SH / src.height);
  sg.fillStyle = "#000"; sg.fillRect(0, 0, SW, SH); sg.drawImage(src, (SW - src.width * sc) / 2, 0, src.width * sc, src.height * sc);
  const bez = 34, lw = SW + bez * 2, lh = SH + bez * 2 + 10, baseH = 40, W = lw + 360, o = canvas(W + pad * 2, lh + baseH + pad * 2), g = o.getContext("2d");
  fillBackdrop(g, o.width, o.height, bg);
  const x = (o.width - lw) / 2, y = pad;
  g.save(); g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 60; g.shadowOffsetY = 20; g.fillStyle = "#0b0b0f"; g.beginPath(); g.roundRect(x, y, lw, lh, [28, 28, 0, 0]); g.fill(); g.restore();
  g.drawImage(screen, x + bez, y + bez);
  const bx = (o.width - W) / 2, by = y + lh, gr = g.createLinearGradient(0, by, 0, by + baseH); gr.addColorStop(0, color); gr.addColorStop(1, "#64748b");
  g.fillStyle = gr; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + W, by); g.lineTo(bx + W - 30, by + baseH); g.lineTo(bx + 30, by + baseH); g.closePath(); g.fill();
  g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.roundRect(o.width / 2 - 120, by, 240, 12, [0, 0, 10, 10]); g.fill();
  return o;
}

// ---------- text ----------
export function wrapLines(g, text, maxW) {
  const out = [];
  for (const para of String(text).split("\n")) { let cur = ""; for (const w of para.split(/\s+/)) { const t = cur ? cur + " " + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; } out.push(cur); }
  return out;
}
/** Draw text block at (x,y) fractions with outline/shadow/background. */
export function drawText(g, text, { x = 0.5, y = 0.5, size = 48, font = "Sans", weight = 700, color = "#ffffff", stroke = "#000000", strokeW = 0, align = "center", maxW, box = "", shadow = 0, upper = false, lineH = 1.15 } = {}) {
  const W = g.canvas.width, H = g.canvas.height;
  g.save();
  g.font = `${weight} ${size}px ${FONTS[font] || font}`; g.textAlign = align; g.textBaseline = "top"; g.lineJoin = "round";
  const lines = wrapLines(g, upper ? text.toUpperCase() : text, maxW || W * 0.92), lh = size * lineH, th = lines.length * lh;
  const ax = x * W, ay = Math.min(H - th - size * 0.1, Math.max(size * 0.1, y * H - th / 2));
  if (box) { const bw = Math.max(...lines.map((l) => g.measureText(l).width)) + size * 0.8, bx = align === "center" ? ax - bw / 2 : align === "right" ? ax - bw + size * 0.4 : ax - size * 0.4; g.fillStyle = box; g.beginPath(); g.roundRect(bx, ay - size * 0.25, bw, th + size * 0.4, size * 0.25); g.fill(); }
  if (shadow) { g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = shadow; g.shadowOffsetY = shadow / 3; }
  lines.forEach((l, i) => { const ly = ay + i * lh; if (strokeW) { g.strokeStyle = stroke; g.lineWidth = strokeW; g.strokeText(l, ax, ly); } g.fillStyle = color; g.fillText(l, ax, ly); });
  g.restore();
  return { top: ay, height: th };
}
export function meme(src, top, bottom, { font = "Impact", size = 0.1, color = "#ffffff", stroke = "#000000" } = {}) {
  const o = toCanvas(src), g = o.getContext("2d"), s = Math.round(o.width * size);
  const opts = { size: s, font, color, stroke, strokeW: s / 7, upper: true, weight: 400, lineH: 1.05 };
  if (top) { g.save(); g.font = `400 ${s}px ${FONTS[font]}`; const lines = wrapLines(g, top.toUpperCase(), o.width * 0.92); g.restore(); drawText(g, top, { ...opts, y: (s * 0.15 + (lines.length * s * 1.05) / 2) / o.height }); }
  if (bottom) { g.save(); g.font = `400 ${s}px ${FONTS[font]}`; const lines = wrapLines(g, bottom.toUpperCase(), o.width * 0.92); g.restore(); drawText(g, bottom, { ...opts, y: 1 - (s * 0.2 + (lines.length * s * 1.05) / 2) / o.height }); }
  return o;
}
export function caption(src, text, { pos = "below", size = 0.045, bg = "#ffffff", color = "#111111", font = "Sans", align = "center" } = {}) {
  const t = canvas(1, 1).getContext("2d"), s = Math.max(12, Math.round(src.width * size)); t.font = `500 ${s}px ${FONTS[font]}`;
  const lines = wrapLines(t, text, src.width - s * 2), barH = Math.round(lines.length * s * 1.3 + s * 1.4);
  const o = canvas(src.width, src.height + barH), g = o.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, o.width, o.height);
  g.drawImage(src, 0, pos === "above" ? barH : 0);
  g.fillStyle = color; g.font = `500 ${s}px ${FONTS[font]}`; g.textBaseline = "top"; g.textAlign = align;
  const x = align === "center" ? o.width / 2 : align === "right" ? o.width - s : s, y0 = (pos === "above" ? 0 : src.height) + s * 0.7;
  lines.forEach((l, i) => g.fillText(l, x, y0 + i * s * 1.3));
  return o;
}
export function watermark(src, text, { mode = "tile", size = 0.04, opacity = 0.25, angle = -30, color = "#ffffff", pos = "bottom-right" } = {}) {
  const o = toCanvas(src), g = o.getContext("2d"), s = Math.max(10, Math.round(Math.max(o.width, o.height) * size));
  g.font = `600 ${s}px ${FONTS.Sans}`; g.fillStyle = color; g.globalAlpha = opacity; g.textBaseline = "middle";
  g.strokeStyle = color === "#ffffff" ? "rgba(0,0,0,.35)" : "rgba(255,255,255,.35)"; g.lineWidth = Math.max(1, s / 14);
  if (mode === "tile") {
    const tw = g.measureText(text).width + s * 3, th = s * 4;
    g.translate(o.width / 2, o.height / 2); g.rotate((angle * Math.PI) / 180);
    const R = Math.hypot(o.width, o.height);
    for (let y = -R; y < R; y += th) for (let x = -R + ((y / th) % 2 ? tw / 2 : 0); x < R; x += tw) { g.strokeText(text, x, y); g.fillText(text, x, y); }
  } else {
    const [v, hz] = pos === "center" ? ["middle", "center"] : pos.split("-"), m = s;
    g.textAlign = hz === "left" ? "left" : hz === "right" ? "right" : "center";
    const x = hz === "left" ? m : hz === "right" ? o.width - m : o.width / 2, y = v === "top" ? m : v === "bottom" ? o.height - m : o.height / 2;
    g.strokeText(text, x, y); g.fillText(text, x, y);
  }
  return o;
}

// ---------- layouts ----------
export function combine(imgs, { dir = "horizontal", gap = 0, bg = "#ffffff", align = "fit" } = {}) {
  if (!imgs.length) return canvas(1, 1);
  const horiz = dir === "horizontal";
  const target = align === "fit" ? (horiz ? Math.min(...imgs.map((i) => i.height)) : Math.min(...imgs.map((i) => i.width))) : null;
  const sized = imgs.map((i) => { if (!target) return { i, w: i.width, h: i.height }; const k = horiz ? target / i.height : target / i.width; return { i, w: Math.round(i.width * k), h: Math.round(i.height * k) }; });
  const W = horiz ? sized.reduce((a, s) => a + s.w, 0) + gap * (imgs.length - 1) : Math.max(...sized.map((s) => s.w));
  const H = horiz ? Math.max(...sized.map((s) => s.h)) : sized.reduce((a, s) => a + s.h, 0) + gap * (imgs.length - 1);
  const o = canvas(W, H), g = o.getContext("2d");
  if (bg !== "transparent") { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
  let p = 0;
  for (const s of sized) { const x = horiz ? p : (W - s.w) / 2, y = horiz ? (H - s.h) / 2 : p; g.drawImage(s.i, x, y, s.w, s.h); p += (horiz ? s.w : s.h) + gap; }
  return o;
}
export function contactSheet(imgs, names, { cols = 4, cell = 300, gap = 16, bg = "#ffffff", captions = true, title = "" } = {}) {
  const rows = Math.ceil(imgs.length / cols), capH = captions ? 30 : 0, titleH = title ? 70 : 0;
  const o = canvas(cols * cell + (cols + 1) * gap, titleH + rows * (cell + capH) + (rows + 1) * gap), g = o.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, o.width, o.height);
  const ink = bg === "#ffffff" || bg === "#f5f5f4" ? "#1f2937" : "#e5e7eb";
  if (title) { g.fillStyle = ink; g.font = `700 32px ${FONTS.Sans}`; g.textBaseline = "middle"; g.fillText(title, gap, titleH / 2 + gap / 2); }
  imgs.forEach((im, i) => {
    const c = i % cols, r = Math.floor(i / cols), x = gap + c * (cell + gap), y = titleH + gap + r * (cell + capH + gap);
    const k = Math.min(cell / im.width, cell / im.height), w = im.width * k, h = im.height * k;
    g.drawImage(im, x + (cell - w) / 2, y + (cell - h) / 2, w, h);
    if (captions) { g.fillStyle = ink; g.font = `14px ${FONTS.Sans}`; g.textAlign = "center"; g.textBaseline = "top"; let t = `${i + 1}. ${names[i] || ""}`; while (g.measureText(t).width > cell && t.length > 4) t = t.slice(0, -2); g.fillText(t, x + cell / 2, y + cell + 8); g.textAlign = "left"; }
  });
  return o;
}
export function spriteSheet(imgs, names, { pad = 2, cols = 0 } = {}) {
  const n = imgs.length, C = cols || Math.ceil(Math.sqrt(n)), cw = Math.max(...imgs.map((i) => i.width)), ch = Math.max(...imgs.map((i) => i.height));
  const R = Math.ceil(n / C), o = canvas(C * (cw + pad) + pad, R * (ch + pad) + pad), g = o.getContext("2d"), frames = {};
  imgs.forEach((im, i) => { const x = pad + (i % C) * (cw + pad), y = pad + Math.floor(i / C) * (ch + pad); g.drawImage(im, x, y); frames[names[i]] = { x, y, w: im.width, h: im.height }; });
  const cls = (s) => s.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sprite";
  const css = `.sprite {\n  background-image: url("sprite.png");\n  background-repeat: no-repeat;\n  display: inline-block;\n}\n` + Object.entries(frames).map(([k, f]) => `.sprite-${cls(k)} { width: ${f.w}px; height: ${f.h}px; background-position: -${f.x}px -${f.y}px; }`).join("\n") + "\n";
  const json = JSON.stringify({ meta: { image: "sprite.png", size: { w: o.width, h: o.height } }, frames: Object.fromEntries(Object.entries(frames).map(([k, f]) => [k, { frame: f }])) }, null, 2);
  return { canvas: o, css, json };
}

// ---------- generated images ----------
const rand = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
export function meshGradient(w, h, colors, { seed = 7, blurK = 0.18, grainAmt = 0 } = {}) {
  const r = rand(seed), o = canvas(w, h), g = o.getContext("2d");
  g.fillStyle = colors[0]; g.fillRect(0, 0, w, h);
  const blobs = colors.length * 2;
  for (let i = 0; i < blobs; i++) { const c = colors[i % colors.length], [R, G, B] = hexRgb(c), x = r() * w, y = r() * h, rad = (0.35 + r() * 0.45) * Math.max(w, h); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${R},${G},${B},.95)`); gr.addColorStop(1, `rgba(${R},${G},${B},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  void blurK;
  if (grainAmt) addNoise(o, grainAmt, seed);
  return o;
}
export function addNoise(o, amt, seed = 1, mono = true) {
  const r = rand(seed), g = o.getContext("2d"), d = g.getImageData(0, 0, o.width, o.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 2 * amt; p[i] = Math.max(0, Math.min(255, p[i] + n)); p[i + 1] = Math.max(0, Math.min(255, p[i + 1] + (mono ? n : (r() - 0.5) * 2 * amt))); p[i + 2] = Math.max(0, Math.min(255, p[i + 2] + (mono ? n : (r() - 0.5) * 2 * amt))); }
  g.putImageData(d, 0, 0); return o;
}
export function gradient(w, h, colors, { type = "linear", angle = 135 } = {}) {
  const o = canvas(w, h), g = o.getContext("2d"), a = (angle * Math.PI) / 180, R = Math.hypot(w, h) / 2;
  const gr = type === "radial" ? g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R) : type === "conic" && g.createConicGradient ? g.createConicGradient(a, w / 2, h / 2) : g.createLinearGradient(w / 2 - Math.cos(a) * R, h / 2 - Math.sin(a) * R, w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R);
  colors.forEach((c, i) => gr.addColorStop(i / Math.max(1, colors.length - 1), c)); if (type === "conic") gr.addColorStop(1, colors[0]);
  g.fillStyle = gr; g.fillRect(0, 0, w, h); return o;
}
export const PATTERNS = ["dots", "grid", "stripes", "diagonal", "checks", "waves", "zigzag", "triangles", "hexagons", "crosses", "circles", "noise"];
export function pattern(w, h, type, { fg = "#4f46e5", bg = "#eef2ff", size = 32, stroke = 3 } = {}) {
  const o = canvas(w, h), g = o.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.strokeStyle = fg; g.lineWidth = stroke; g.lineCap = "round";
  const s = size;
  if (type === "dots") for (let y = s / 2; y < h + s; y += s) for (let x = s / 2; x < w + s; x += s) { g.beginPath(); g.arc(x, y, s * 0.16, 0, 7); g.fill(); }
  else if (type === "grid") { for (let x = 0; x <= w; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += s) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }
  else if (type === "stripes") for (let x = 0; x < w; x += s) g.fillRect(x, 0, s / 2, h);
  else if (type === "diagonal") { g.lineWidth = s / 3; for (let x = -h; x < w + h; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke(); } }
  else if (type === "checks") for (let y = 0; y < h; y += s) for (let x = ((y / s) % 2) * s; x < w; x += 2 * s) g.fillRect(x, y, s, s);
  else if (type === "waves") for (let y = 0; y < h + s; y += s / 1.5) { g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin((x / s) * Math.PI) * s * 0.25); g.stroke(); }
  else if (type === "zigzag") for (let y = 0; y < h + s; y += s / 1.5) { g.beginPath(); for (let x = 0, k = 0; x <= w + s; x += s / 2, k++) g.lineTo(x, y + (k % 2 ? s * 0.3 : 0)); g.stroke(); }
  else if (type === "triangles") for (let y = 0; y < h; y += s) for (let x = ((y / s) % 2) * (s / 2) - s; x < w + s; x += s) { g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + s / 2, y); g.lineTo(x + s, y + s); g.closePath(); if (((x + y) / s) % 2 < 1) g.fill(); else g.stroke(); }
  else if (type === "hexagons") { const r = s / 2, hh = Math.sqrt(3) * r; for (let y = 0, row = 0; y < h + hh; y += hh / 2, row++) for (let x = row % 2 ? r * 1.5 : 0; x < w + 2 * r; x += r * 3) { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + r * Math.cos((k * Math.PI) / 3), y + r * Math.sin((k * Math.PI) / 3)); g.closePath(); g.stroke(); } }
  else if (type === "crosses") for (let y = s / 2; y < h + s; y += s) for (let x = s / 2; x < w + s; x += s) { g.beginPath(); g.moveTo(x - s * 0.18, y); g.lineTo(x + s * 0.18, y); g.moveTo(x, y - s * 0.18); g.lineTo(x, y + s * 0.18); g.stroke(); }
  else if (type === "circles") for (let y = 0; y < h + s; y += s) for (let x = 0; x < w + s; x += s) { g.beginPath(); g.arc(x, y, s / 2, 0, 7); g.stroke(); }
  else if (type === "noise") addNoise(o, 40, 3);
  return o;
}
/** CSS for the same patterns, where CSS can do it. */
export function patternCss(type, { fg, bg, size = 32, stroke = 3 }) {
  const s = size;
  return ({
    dots: `background-color: ${bg};\nbackground-image: radial-gradient(${fg} ${Math.round(s * 0.16)}px, transparent ${Math.round(s * 0.16) + 1}px);\nbackground-size: ${s}px ${s}px;`,
    grid: `background-color: ${bg};\nbackground-image: linear-gradient(${fg} ${stroke}px, transparent ${stroke}px), linear-gradient(90deg, ${fg} ${stroke}px, transparent ${stroke}px);\nbackground-size: ${s}px ${s}px;`,
    stripes: `background: repeating-linear-gradient(90deg, ${fg} 0 ${s / 2}px, ${bg} ${s / 2}px ${s}px);`,
    diagonal: `background: repeating-linear-gradient(45deg, ${fg} 0 ${Math.round(s / 3)}px, ${bg} ${Math.round(s / 3)}px ${Math.round(s * 0.7)}px);`,
    checks: `background-color: ${bg};\nbackground-image: conic-gradient(${fg} 25%, transparent 0 50%, ${fg} 0 75%, transparent 0);\nbackground-size: ${s * 2}px ${s * 2}px;`,
    crosses: `background-color: ${bg};\nbackground-image: linear-gradient(${fg} ${stroke}px, transparent ${stroke}px), linear-gradient(90deg, ${fg} ${stroke}px, transparent ${stroke}px);\nbackground-size: ${s}px ${s}px;\nbackground-position: ${s / 2}px ${s / 2}px;`,
    circles: `background-color: ${bg};\nbackground-image: radial-gradient(circle at center, transparent ${s / 2 - stroke}px, ${fg} ${s / 2 - stroke}px ${s / 2}px, transparent ${s / 2}px);\nbackground-size: ${s}px ${s}px;`,
  })[type] || null;
}
export function placeholder(w, h, { bg = "#cbd5e1", fg = "#475569", text = "" } = {}) {
  const o = canvas(w, h), g = o.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.globalAlpha = 0.25; g.lineWidth = Math.max(1, Math.min(w, h) / 200); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); g.globalAlpha = 1;
  const t = text || `${w} × ${h}`, s = Math.max(10, Math.min(w / (t.length * 0.62), h / 4));
  g.fillStyle = fg; g.font = `600 ${s}px ${FONTS.Sans}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, w / 2, h / 2);
  return o;
}
export function placeholderSvg(w, h, { bg, fg, text }) { const t = text || `${w} × ${h}`, s = Math.max(10, Math.min(w / (t.length * 0.62), h / 4)); return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="${fg}" stroke-opacity=".25"/><text x="50%" y="50%" fill="${fg}" font-family="system-ui,sans-serif" font-weight="600" font-size="${s.toFixed(0)}" text-anchor="middle" dominant-baseline="middle">${t.replace(/[<&>]/g, "")}</text></svg>`; }
export function randomPalette(seed) { const r = rand(seed), h0 = r() * 360; return [0, 40, 160, 210].map((d, i) => rgbHex(...hslToRgb(h0 + d + r() * 20, 0.55 + r() * 0.3, 0.45 + i * 0.08))); }

// ---------- ASCII art ----------
export const CHARSETS = { Standard: " .:-=+*#%@", Detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", Blocks: " ░▒▓█", Binary: " 01", Dots: " ⠁⠃⠇⡇⣇⣧⣷⣿" };
export function ascii(src, { cols = 100, charset = "Standard", invert = false }) {
  const chars = CHARSETS[charset] || charset, rows = Math.max(1, Math.round((cols * src.height) / src.width / 2));
  const s = canvas(cols, rows), g = s.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, cols, rows); g.drawImage(src, 0, 0, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data, lines = [], colored = [];
  for (let y = 0; y < rows; y++) { let line = "", cl = ""; for (let x = 0; x < cols; x++) { const i = (y * cols + x) * 4; let l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; if (!invert) l = 1 - l; const ch = chars[Math.min(chars.length - 1, Math.floor(l * chars.length))]; line += ch; cl += `<span style="color:rgb(${d[i]},${d[i + 1]},${d[i + 2]})">${ch === " " ? "&nbsp;" : ch.replace(/[<&>]/g, (c) => ({ "<": "&lt;", "&": "&amp;", ">": "&gt;" })[c])}</span>`; } lines.push(line.replace(/\s+$/, "")); colored.push(cl); }
  return { text: lines.join("\n"), html: `<pre style="font:8px/1 monospace;background:#000;letter-spacing:0">${colored.join("\n")}</pre>` };
}
