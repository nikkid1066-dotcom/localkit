// Shared image engine for LOCALKIT: decode, draw, resize, filter and encode with Canvas 2D. Nothing leaves the device.
import { vendorImport } from "../ui.js";

export const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const ctx2d = (c, o) => c.getContext("2d", { willReadFrequently: true, ...o });

/** Decode a File/Blob/bytes into { bitmap, w, h }. Handles every format the browser can decode (PNG, JPEG, WebP, AVIF, GIF, BMP, ICO, SVG). */
export async function decode(file) {
  const blob = file instanceof Blob ? file : new Blob([file.bytes], { type: file.type || "" });
  const isSvg = /svg/.test(blob.type) || /\.svg$/i.test(file.name || "");
  if (!isSvg) { try { const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" }); return { bitmap: bmp, w: bmp.width, h: bmp.height }; } catch { /* try <img> */ } }
  const url = URL.createObjectURL(isSvg ? new Blob([await blob.arrayBuffer()], { type: "image/svg+xml" }) : blob);
  try {
    const img = new Image(); img.decoding = "async"; img.src = url;
    await img.decode();
    let w = img.naturalWidth, h = img.naturalHeight;
    if (isSvg && (!w || !h)) { w = 512; h = 512; }
    const c = canvas(w, h); c.getContext("2d").drawImage(img, 0, 0, w, h);
    return { bitmap: c, w, h, img };
  } catch { throw new Error(`Can't open ${file.name || "this file"}: this browser can't decode it`); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/** Copy any drawable into a fresh canvas. */
export function toCanvas(src, w = src.width, h = src.height) { const c = canvas(w, h); ctx2d(c).drawImage(src, 0, 0, w, h); return c; }

/** High-quality downscale: halve repeatedly, then finish with one smooth draw. */
export function resize(src, w, h, { smooth = true } = {}) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  let cur = src, cw = src.width, ch = src.height;
  if (smooth) while (cw / 2 >= w && ch / 2 >= h) { const n = canvas(cw / 2, ch / 2), g = n.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(cur, 0, 0, n.width, n.height); cur = n; cw = n.width; ch = n.height; }
  const out = canvas(w, h), g = out.getContext("2d");
  g.imageSmoothingEnabled = smooth; g.imageSmoothingQuality = "high";
  g.drawImage(cur, 0, 0, w, h);
  return out;
}

// ---------- encoding ----------
const support = {};
export async function canEncode(type) {
  if (type in support) return support[type];
  const b = await new Promise((r) => canvas(2, 2).toBlob(r, type, 0.8));
  return (support[type] = !!b && b.type === type);
}
export const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif", "image/x-icon": "ico", "image/bmp": "bmp", "image/svg+xml": "svg" };
export const MIME = Object.fromEntries(Object.entries(EXT).map(([k, v]) => [v, k]));
MIME.jpeg = "image/jpeg";
export function hasAlpha(c) { const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 255) return true; return false; }
/** Encode a canvas. JPEG has no transparency, so it is flattened onto bg first. */
export async function encode(c, type = "image/png", quality = 0.9, bg = "#ffffff") {
  if (!(await canEncode(type))) throw new Error(`This browser can't save ${EXT[type]?.toUpperCase() || type}. Try PNG, JPEG or WebP.`);
  let src = c;
  if (type === "image/jpeg") { src = canvas(c.width, c.height); const g = src.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0); }
  const b = await new Promise((r) => src.toBlob(r, type, type === "image/png" ? undefined : quality));
  if (!b) throw new Error("The image is too large for this browser to save");
  return b;
}
export async function zip(files) {
  const { zipSync } = await vendorImport("fflate.mjs");
  const obj = {};
  for (const f of files) { let name = f.name, k = 1; while (obj[name]) name = f.name.replace(/(\.\w+)?$/, `-${++k}$1`); obj[name] = [f.bytes || new Uint8Array(await f.blob.arrayBuffer()), { level: /\.(png|jpe?g|webp|avif|gif|zip)$/i.test(name) ? 0 : 6 }]; }
  return new Blob([zipSync(obj)], { type: "application/zip" });
}
export const baseName = (n) => (n || "image").replace(/\.[a-z0-9]+$/i, "");

// ---------- pixel helpers ----------
export function pixels(c) { const g = ctx2d(c); return { g, d: g.getImageData(0, 0, c.width, c.height) }; }
/** Apply fn(r,g,b,a,i) → [r,g,b,a?] to every pixel of a copy. */
export function mapPixels(src, fn) {
  const c = toCanvas(src), { g, d } = pixels(c), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const o = fn(p[i], p[i + 1], p[i + 2], p[i + 3], i); p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2]; if (o.length > 3) p[i + 3] = o[3]; }
  g.putImageData(d, 0, 0); return c;
}
export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const clamp = (x) => (x < 0 ? 0 : x > 255 ? 255 : x);
/** Fast blur (three box passes ≈ Gaussian), works in every browser. */
let filterOK;
function canFilter() {
  if (filterOK !== undefined) return filterOK;
  try { const a = canvas(8, 1), g = a.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 4, 1); const b = canvas(8, 1), h = b.getContext("2d"); h.filter = "blur(2px)"; h.drawImage(a, 0, 0); filterOK = h.getImageData(4, 0, 1, 1).data[3] > 0; } catch { filterOK = false; }
  return filterOK;
}
export function blur(src, radius) {
  if (radius >= 0.5 && canFilter()) { const pad = Math.ceil(radius * 3), e = canvas(src.width + 2 * pad, src.height + 2 * pad), eg = e.getContext("2d"); eg.drawImage(src, pad, pad); eg.drawImage(src, 0, 0, src.width, 1, pad, 0, src.width, pad); eg.drawImage(src, 0, src.height - 1, src.width, 1, pad, src.height + pad, src.width, pad); eg.drawImage(e, pad, 0, 1, e.height, 0, 0, pad, e.height); eg.drawImage(e, pad + src.width - 1, 0, 1, e.height, pad + src.width, 0, pad, e.height); const c = canvas(src.width, src.height), g = c.getContext("2d"); g.filter = `blur(${radius}px)`; g.drawImage(e, -pad, -pad); return c; }
  return boxBlur(src, radius);
}
function boxBlur(src, radius) {
  const c = toCanvas(src); if (radius < 0.5) return c;
  const { g, d } = pixels(c), w = c.width, h = c.height, p = d.data, tmp = new Float32Array(p.length);
  const r = Math.max(1, Math.round(radius / 1.7));
  const pass = (from, to, horiz) => {
    const len = horiz ? w : h, lines = horiz ? h : w;
    for (let l = 0; l < lines; l++) for (let ch = 0; ch < 4; ch++) {
      const idx = (k) => (horiz ? (l * w + k) * 4 + ch : (k * w + l) * 4 + ch);
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += from[idx(Math.min(len - 1, Math.max(0, k)))];
      for (let k = 0; k < len; k++) { to[idx(k)] = acc / (2 * r + 1); acc += from[idx(Math.min(len - 1, k + r + 1))] - from[idx(Math.max(0, k - r))]; }
    }
  };
  let a = Float32Array.from(p), b = tmp;
  for (let i = 0; i < 3; i++) { pass(a, b, true); pass(b, a, false); }
  for (let i = 0; i < p.length; i++) p[i] = a[i];
  g.putImageData(d, 0, 0); return c;
}
export function convolve(src, k, { divisor, offset = 0, gray = false } = {}) {
  const c = toCanvas(src), { g, d } = pixels(c), w = c.width, h = c.height, s = Uint8ClampedArray.from(d.data), p = d.data, n = Math.sqrt(k.length) | 0, half = n >> 1;
  const div = divisor ?? (k.reduce((a, b) => a + b, 0) || 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, gg = 0, b = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const yy = Math.min(h - 1, Math.max(0, y + j - half)), xx = Math.min(w - 1, Math.max(0, x + i - half)), o = (yy * w + xx) * 4, kv = k[j * n + i]; r += s[o] * kv; gg += s[o + 1] * kv; b += s[o + 2] * kv; }
    const o = (y * w + x) * 4;
    if (gray) { const v = clamp(lum(r, gg, b) / div + offset); p[o] = p[o + 1] = p[o + 2] = v; } else { p[o] = clamp(r / div + offset); p[o + 1] = clamp(gg / div + offset); p[o + 2] = clamp(b / div + offset); }
  }
  g.putImageData(d, 0, 0); return c;
}
export function hexRgb(hex) { const n = parseInt(String(hex).replace("#", "").padEnd(6, "0").slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export const rgbHex = (r, g, b) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
export function rgbToHsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
export function hslToRgb(h, s, l) { h = ((h % 360) + 360) % 360 / 360; if (!s) return [l * 255, l * 255, l * 255]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = (t) => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)]; }

/** Dominant colours by k-means on a downsampled copy. Returns [{hex, rgb, share}] sorted by share. */
export function palette(src, k = 6) {
  const s = resize(src, Math.min(120, src.width), Math.round(Math.min(120, src.width) * (src.height / src.width)) || 1);
  const p = ctx2d(s).getImageData(0, 0, s.width, s.height).data, pts = [];
  for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128) pts.push([p[i], p[i + 1], p[i + 2]]);
  if (!pts.length) return [];
  let cents = Array.from({ length: k }, (_, i) => pts[Math.floor(((i + 0.5) / k) * pts.length)].slice());
  // k-means++-ish spread: sort by luminance first
  pts.sort((a, b) => lum(...a) - lum(...b)); cents = Array.from({ length: k }, (_, i) => pts[Math.floor(((i + 0.5) / k) * pts.length)].slice());
  let asg = new Int32Array(pts.length);
  for (let it = 0; it < 12; it++) {
    const sum = cents.map(() => [0, 0, 0, 0]);
    pts.forEach((q, i) => { let best = 0, bd = 1e9; cents.forEach((c, j) => { const d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (d < bd) { bd = d; best = j; } }); asg[i] = best; const t = sum[best]; t[0] += q[0]; t[1] += q[1]; t[2] += q[2]; t[3]++; });
    cents = sum.map((t, j) => (t[3] ? [t[0] / t[3], t[1] / t[3], t[2] / t[3]] : cents[j]));
  }
  const cnt = new Array(k).fill(0); asg.forEach((a) => cnt[a]++);
  return cents.map((c, j) => ({ rgb: c.map(Math.round), hex: rgbHex(...c), share: cnt[j] / pts.length })).filter((c) => c.share > 0.004).sort((a, b) => b.share - a.share);
}

// ---------- samples drawn on the device ----------
function scene(w, h, seed = 0) {
  const c = canvas(w, h), g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, h * 0.7); sky.addColorStop(0, ["#f59e0b", "#38bdf8", "#a78bfa"][seed % 3]); sky.addColorStop(1, ["#fde68a", "#e0f2fe", "#fce7f3"][seed % 3]);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(w * (0.72 - seed * 0.1), h * 0.28, h * 0.11, 0, 7); g.fill();
  const hill = (y, col, amp, f) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / w * Math.PI * f + seed) * amp); g.lineTo(w, h); g.fill(); };
  hill(h * 0.6, "#4c7a5a", h * 0.06, 2.2); hill(h * 0.72, "#2f5d44", h * 0.05, 3.1); hill(h * 0.86, "#1f3d2e", h * 0.03, 4.3);
  g.fillStyle = "#14241b"; for (let i = 0; i < 9; i++) { const x = (i / 9) * w + ((seed * 37 + i * 53) % 40), y = h * 0.8 + ((i * 29) % 30); g.beginPath(); g.moveTo(x, y - h * 0.12); g.lineTo(x - h * 0.04, y); g.lineTo(x + h * 0.04, y); g.fill(); }
  // grain for realism
  const { d } = pixels(c); const p = d.data; for (let i = 0; i < p.length; i += 4) { const n = (Math.random() - 0.5) * 14; p[i] = clamp(p[i] + n); p[i + 1] = clamp(p[i + 1] + n); p[i + 2] = clamp(p[i + 2] + n); } c.getContext("2d").putImageData(d, 0, 0);
  return c;
}
function portrait(w, h) {
  const c = canvas(w, h), g = c.getContext("2d");
  const bg = g.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h / 2, w); bg.addColorStop(0, "#fef3c7"); bg.addColorStop(1, "#d97706"); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = "#1e3a8a"; g.beginPath(); g.ellipse(w / 2, h * 1.02, w * 0.38, h * 0.36, 0, 0, 7); g.fill();
  g.fillStyle = "#c08457"; g.beginPath(); g.ellipse(w / 2, h * 0.42, w * 0.17, h * 0.21, 0, 0, 7); g.fill();
  g.fillStyle = "#3b2414"; g.beginPath(); g.ellipse(w / 2, h * 0.3, w * 0.19, h * 0.12, 0, Math.PI, 2 * Math.PI); g.fill();
  g.fillStyle = "#1f2937"; [[-1, 1]].flat().forEach((s) => { g.beginPath(); g.arc(w / 2 + s * w * 0.06, h * 0.42, w * 0.015, 0, 7); g.fill(); });
  g.strokeStyle = "#7c2d12"; g.lineWidth = w * 0.01; g.beginPath(); g.arc(w / 2, h * 0.48, w * 0.05, 0.2, Math.PI - 0.2); g.stroke();
  return c;
}
function screenshot(w, h) {
  const c = canvas(w, h), g = c.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, 56);
  g.fillStyle = "#fff"; g.font = "600 22px system-ui, sans-serif"; g.fillText("Dashboard", 24, 36);
  g.fillStyle = "#f1f5f9"; g.fillRect(0, 56, 200, h - 56);
  ["Overview", "Sales", "Customers", "Reports", "Settings"].forEach((t, i) => { g.fillStyle = i === 0 ? "#2563eb" : "#334155"; g.font = "16px system-ui, sans-serif"; g.fillText(t, 24, 100 + i * 40); });
  [["Revenue", "$48,210", "#2563eb"], ["Orders", "1,284", "#16a34a"], ["Refunds", "12", "#dc2626"]].forEach(([l, v, col], i) => { const x = 228 + i * ((w - 252) / 3); g.fillStyle = "#f8fafc"; g.fillRect(x, 84, (w - 276) / 3, 96); g.fillStyle = "#64748b"; g.font = "14px system-ui, sans-serif"; g.fillText(l, x + 16, 112); g.fillStyle = col; g.font = "700 28px system-ui, sans-serif"; g.fillText(v, x + 16, 152); });
  g.strokeStyle = "#2563eb"; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 12; i++) { const x = 228 + i * ((w - 260) / 12), y = h - 70 - (Math.sin(i * 0.8) * 0.5 + 0.5 + i / 16) * (h - 320) * 0.5; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.fillStyle = "#64748b"; g.font = "13px system-ui, sans-serif"; g.fillText("Contact: jamie.lee@example.com · +1 415 555 0182", 228, h - 24);
  return c;
}
function logo(w, h, bg = "#ffffff") {
  const c = canvas(w, h), g = c.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = "#2563eb"; g.beginPath(); g.roundRect(w * 0.2, h * 0.2, w * 0.6, h * 0.6, w * 0.14); g.fill();
  g.fillStyle = "#fff"; g.font = `700 ${h * 0.42}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("L", w / 2, h * 0.52);
  return c;
}
function signature(w, h) {
  const c = canvas(w, h), g = c.getContext("2d");
  g.fillStyle = "#f4efe4"; g.fillRect(0, 0, w, h);
  const { d } = pixels(c); const p = d.data; for (let i = 0; i < p.length; i += 4) { const n = (Math.random() - 0.5) * 18; p[i] = clamp(p[i] + n); p[i + 1] = clamp(p[i + 1] + n); p[i + 2] = clamp(p[i + 2] + n); } g.putImageData(d, 0, 0);
  g.strokeStyle = "#cbd5e1"; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.1, h * 0.72); g.lineTo(w * 0.9, h * 0.72); g.stroke();
  g.strokeStyle = "#1e2a78"; g.lineWidth = h * 0.018; g.lineCap = g.lineJoin = "round"; g.beginPath();
  const pts = Array.from({ length: 70 }, (_, i) => [w * 0.15 + i * w * 0.0095, h * 0.55 - Math.sin(i * 0.45) * h * 0.14 - (i % 9 < 2 ? h * 0.12 : 0)]);
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  g.beginPath(); g.moveTo(w * 0.2, h * 0.62); g.quadraticCurveTo(w * 0.5, h * 0.5, w * 0.82, h * 0.6); g.stroke();
  return c;
}
function greenScreen(w, h) {
  const c = canvas(w, h), g = c.getContext("2d");
  g.fillStyle = "#16c247"; g.fillRect(0, 0, w, h);
  const p = portrait(w, h), pg = p.getContext("2d");
  // keep the person shapes only
  pg.globalCompositeOperation = "destination-in"; pg.beginPath(); pg.ellipse(w / 2, h * 1.02, w * 0.38, h * 0.36, 0, 0, 7); pg.ellipse(w / 2, h * 0.4, w * 0.2, h * 0.23, 0, 0, 7); pg.fill();
  g.drawImage(p, 0, 0);
  return c;
}
const blobOf = async (c, type = "image/png", name = "sample.png") => { const b = await encode(c, type, 0.9); return { name, type, size: b.size, bytes: new Uint8Array(await b.arrayBuffer()) }; };
export const SAMPLES = {
  photo: () => blobOf(scene(1600, 1067), "image/jpeg", "mountains.jpg"),
  photos: async () => Promise.all([blobOf(scene(1600, 1067, 0), "image/jpeg", "sunset.jpg"), blobOf(scene(1200, 1500, 1), "image/jpeg", "valley.jpg"), blobOf(portrait(1000, 1000), "image/png", "portrait.png")]),
  portrait: () => blobOf(portrait(1000, 1000), "image/png", "portrait.png"),
  screenshot: () => blobOf(screenshot(1280, 800), "image/png", "dashboard.png"),
  screenshots: async () => Promise.all([blobOf(screenshot(1280, 800), "image/png", "part-1.png"), blobOf(scene(1280, 700, 1), "image/png", "part-2.png"), blobOf(screenshot(1280, 600), "image/png", "part-3.png")]),
  logo: () => blobOf(logo(800, 800), "image/png", "logo.png"),
  logoWhite: () => blobOf(logo(800, 800, "#ffffff"), "image/jpeg", "logo-on-white.jpg"),
  signature: () => blobOf(signature(1400, 600), "image/jpeg", "signature-scan.jpg"),
  green: () => blobOf(greenScreen(1000, 1000), "image/png", "green-screen.png"),
  draw: { scene, portrait, screenshot, logo },
};
