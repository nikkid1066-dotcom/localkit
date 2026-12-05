// Pixel effects for LOCALKIT image tools. Each takes a canvas and returns a new canvas.
import { canvas, toCanvas, mapPixels, pixels, lum, clamp, blur, convolve, hexRgb, rgbToHsl, hslToRgb, ctx2d } from "./img-core.js";

export const grayscale = (c, amt = 1) => mapPixels(c, (r, g, b) => { const l = lum(r, g, b); return [r + (l - r) * amt, g + (l - g) * amt, b + (l - b) * amt]; });
export const sepia = (c, amt = 1) => mapPixels(c, (r, g, b) => { const R = r * 0.393 + g * 0.769 + b * 0.189, G = r * 0.349 + g * 0.686 + b * 0.168, B = r * 0.272 + g * 0.534 + b * 0.131; return [r + (R - r) * amt, g + (G - g) * amt, b + (B - b) * amt]; });
export const invert = (c) => mapPixels(c, (r, g, b) => [255 - r, 255 - g, 255 - b]);
export function duotone(c, dark, light, contrast = 1) { const a = hexRgb(dark), b = hexRgb(light); return mapPixels(c, (r, g, bb) => { let t = lum(r, g, bb) / 255; t = Math.min(1, Math.max(0, (t - 0.5) * contrast + 0.5)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }); }
export function posterize(c, levels = 4) { const s = 255 / (levels - 1); return mapPixels(c, (r, g, b) => [Math.round(r / s) * s, Math.round(g / s) * s, Math.round(b / s) * s]); }
export function threshold(c, t = 128, dither = false) {
  if (!dither) return mapPixels(c, (r, g, b) => { const v = lum(r, g, b) >= t ? 255 : 0; return [v, v, v]; });
  const o = toCanvas(c), { g, d } = pixels(o), p = d.data, w = o.width, h = o.height, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = lum(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, v = L[i] >= t ? 255 : 0, e = L[i] - v; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; if (x + 1 < w) L[i + 1] += (e * 7) / 16; if (y + 1 < h) { if (x) L[i + w - 1] += (e * 3) / 16; L[i + w] += (e * 5) / 16; if (x + 1 < w) L[i + w + 1] += e / 16; } }
  g.putImageData(d, 0, 0); return o;
}
export const emboss = (c, strength = 1) => convolve(c, [-2 * strength, -strength, 0, -strength, 1, strength, 0, strength, 2 * strength], { divisor: 1, offset: 128, gray: true });
export function edges(c, { invert: inv = false, strength = 1 } = {}) {
  const o = toCanvas(c), { g, d } = pixels(o), w = o.width, h = o.height, s = d.data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = lum(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]);
  const out = new Uint8ClampedArray(s.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = (k) => L[k];
    const gx = -a(i - w - 1) - 2 * a(i - 1) - a(i + w - 1) + a(i - w + 1) + 2 * a(i + 1) + a(i + w + 1);
    const gy = -a(i - w - 1) - 2 * a(i - w) - a(i - w + 1) + a(i + w - 1) + 2 * a(i + w) + a(i + w + 1);
    let v = Math.min(255, Math.hypot(gx, gy) * strength); if (inv) v = 255 - v;
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255;
  }
  d.data.set(out); g.putImageData(d, 0, 0); return o;
}
export function sketch(c, { radius = 8, darkness = 1 } = {}) {
  const gray = grayscale(c), inv = blur(invert(gray), radius);
  const o = toCanvas(gray), { g, d } = pixels(o), p = d.data, q = ctx2d(inv).getImageData(0, 0, inv.width, inv.height).data;
  for (let i = 0; i < p.length; i += 4) { const base = p[i], top = q[i]; let v = top >= 255 ? 255 : Math.min(255, (base * 255) / (255 - top)); v = 255 - (255 - v) * darkness; p[i] = p[i + 1] = p[i + 2] = clamp(v); }
  g.putImageData(d, 0, 0); return o;
}
export function halftone(c, { cell = 10, color = "#111111", bg = "#ffffff", angle = 45, colorMode = false } = {}) {
  const w = c.width, h = c.height, o = canvas(w, h), g = o.getContext("2d"), src = ctx2d(c).getImageData(0, 0, w, h).data;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const a = (angle * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), diag = Math.hypot(w, h);
  for (let v = -diag; v < diag; v += cell) for (let u = -diag; u < diag; u += cell) {
    const x = w / 2 + u * ca - v * sa, y = h / 2 + u * sa + v * ca;
    if (x < -cell || y < -cell || x > w + cell || y > h + cell) continue;
    const xi = Math.min(w - 1, Math.max(0, x | 0)), yi = Math.min(h - 1, Math.max(0, y | 0)), k = (yi * w + xi) * 4;
    const l = lum(src[k], src[k + 1], src[k + 2]) / 255, r = (cell / 2) * Math.sqrt(1 - l) * 1.15;
    if (r < 0.3) continue;
    g.fillStyle = colorMode ? `rgb(${src[k]},${src[k + 1]},${src[k + 2]})` : color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return o;
}
export function pixelate(c, block = 12, region) {
  const o = toCanvas(c), g = o.getContext("2d");
  const [x, y, w, h] = region ? [region.x, region.y, region.w, region.h].map(Math.round) : [0, 0, c.width, c.height];
  if (w < 1 || h < 1) return o;
  const sw = Math.max(1, Math.round(w / block)), sh = Math.max(1, Math.round(h / block));
  const small = canvas(sw, sh), sg = small.getContext("2d"); sg.imageSmoothingQuality = "high"; sg.drawImage(c, x, y, w, h, 0, 0, sw, sh);
  g.imageSmoothingEnabled = false; g.clearRect(x, y, w, h); g.drawImage(small, 0, 0, sw, sh, x, y, w, h);
  return o;
}
export function colorize(c, color, amt = 0.6) { const [R, G, B] = hexRgb(color); return mapPixels(c, (r, g, b) => { const l = lum(r, g, b) / 255; return [r + (R * l * 1.4 - r) * amt, g + (G * l * 1.4 - g) * amt, b + (B * l * 1.4 - b) * amt].map(clamp); }); }
export function vignette(c, { amount = 0.6, size = 0.55, color = "#000000" } = {}) {
  const o = toCanvas(c), g = o.getContext("2d"), w = o.width, h = o.height, r = Math.hypot(w, h) / 2, [R, G, B] = hexRgb(color);
  const gr = g.createRadialGradient(w / 2, h / 2, r * size * 0.6, w / 2, h / 2, r); gr.addColorStop(0, `rgba(${R},${G},${B},0)`); gr.addColorStop(1, `rgba(${R},${G},${B},${amount})`);
  g.fillStyle = gr; g.fillRect(0, 0, w, h); return o;
}
export function grain(c, { amount = 22, mono = true, size = 1 } = {}) {
  let n = canvas(Math.ceil(c.width / size), Math.ceil(c.height / size));
  const { g, d } = pixels(n), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const a = (Math.random() - 0.5) * 2 * amount; p[i] = 128 + a; p[i + 1] = 128 + (mono ? a : (Math.random() - 0.5) * 2 * amount); p[i + 2] = 128 + (mono ? a : (Math.random() - 0.5) * 2 * amount); p[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  const o = toCanvas(c), og = o.getContext("2d"); og.globalCompositeOperation = "overlay"; og.imageSmoothingEnabled = size > 1; og.drawImage(n, 0, 0, c.width, c.height);
  // keep original alpha
  og.globalCompositeOperation = "destination-in"; og.drawImage(c, 0, 0); return o;
}
export const sharpen = (c, amt = 1) => convolve(c, [0, -amt, 0, -amt, 1 + 4 * amt, -amt, 0, -amt, 0], { divisor: 1 });
export function unsharp(c, radius = 2, amount = 1) { const b = blur(c, radius), o = toCanvas(c), { g, d } = pixels(o), p = d.data, q = ctx2d(b).getImageData(0, 0, b.width, b.height).data; for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) p[i + k] = clamp(p[i + k] + (p[i + k] - q[i + k]) * amount); g.putImageData(d, 0, 0); return o; }
export function gamma(c, gm = 1) { const lut = Array.from({ length: 256 }, (_, i) => 255 * Math.pow(i / 255, 1 / gm)); return mapPixels(c, (r, g, b) => [lut[r], lut[g], lut[b]]); }
export function hueShift(c, deg = 0, sat = 1) { return mapPixels(c, (r, g, b) => { const [h, s, l] = rgbToHsl(r, g, b); return hslToRgb(h + deg, Math.min(1, s * sat), l); }); }
export const solarize = (c, t = 128) => mapPixels(c, (r, g, b) => [r > t ? 255 - r : r, g > t ? 255 - g : g, b > t ? 255 - b : b]);
/** Basic adjustments: values are -100..100 except exposure (stops) and temperature. */
export function adjust(c, { brightness = 0, contrast = 0, saturation = 0, exposure = 0, temperature = 0, tint = 0, highlights = 0, shadows = 0, fade = 0 } = {}) {
  const cf = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55)), ex = Math.pow(2, exposure), sf = 1 + saturation / 100;
  return mapPixels(c, (r, g, b) => {
    r = r * ex + brightness * 2.55; g = g * ex + brightness * 2.55; b = b * ex + brightness * 2.55;
    r += temperature * 0.6; b -= temperature * 0.6; g += tint * 0.5;
    r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; b = cf * (b - 128) + 128;
    const l = lum(r, g, b);
    if (highlights || shadows) { const hl = Math.max(0, (l - 128) / 127), sh = Math.max(0, (128 - l) / 128), dl = highlights * 0.6 * hl + shadows * 0.6 * sh; r += dl; g += dl; b += dl; }
    const L2 = lum(r, g, b); r = L2 + (r - L2) * sf; g = L2 + (g - L2) * sf; b = L2 + (b - L2) * sf;
    if (fade) { const f = fade / 100; r = r * (1 - f * 0.25) + 40 * f; g = g * (1 - f * 0.25) + 40 * f; b = b * (1 - f * 0.25) + 40 * f; }
    return [clamp(r), clamp(g), clamp(b)];
  });
}
export const LOOKS = {
  None: {}, Noir: { saturation: -100, contrast: 35, brightness: -4 }, Warm: { temperature: 28, saturation: 12, brightness: 3 }, Cool: { temperature: -26, saturation: 5 }, Matte: { fade: 45, contrast: -12, saturation: -10 },
  Vintage: { temperature: 22, fade: 35, saturation: -25, contrast: -5 }, Vivid: { saturation: 45, contrast: 18 }, Fade: { fade: 60, saturation: -20 }, Drama: { contrast: 45, saturation: -15, highlights: -20, shadows: -10 }, Golden: { temperature: 35, tint: -6, brightness: 6, saturation: 15 },
  Mono: { saturation: -100, contrast: 10 }, Film: { fade: 25, temperature: 10, contrast: 8, saturation: -8 },
};
// colour vision deficiency (Machado et al. 2009, severity 1)
export const CVD = {
  Protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  Deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  Tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  Achromatopsia: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
};
export function simulateCvd(c, type) {
  const m = CVD[type]; if (!m) return toCanvas(c);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, gam = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const LUT = Array.from({ length: 256 }, (_, i) => lin(i));
  return mapPixels(c, (r, g, b) => { const R = LUT[r], G = LUT[g], B = LUT[b]; return [clamp(gam(Math.max(0, Math.min(1, m[0] * R + m[1] * G + m[2] * B)))), clamp(gam(Math.max(0, Math.min(1, m[3] * R + m[4] * G + m[5] * B)))), clamp(gam(Math.max(0, Math.min(1, m[6] * R + m[7] * G + m[8] * B))))]; });
}

// ---------- background removal ----------
/** Make pixels close to a colour transparent. flood: only regions connected to the edges (keeps the inside of letters). */
export function removeColor(c, color, { tolerance = 30, feather = 10, flood = true } = {}) {
  const o = toCanvas(c), { g, d } = pixels(o), p = d.data, w = o.width, h = o.height, [R, G, B] = hexRgb(color);
  const dist = (i) => Math.sqrt(((p[i] - R) ** 2 + (p[i + 1] - G) ** 2 + (p[i + 2] - B) ** 2) / 3);
  const tol = tolerance * 2.55, fe = Math.max(1, feather * 2.55);
  const alphaFor = (i) => { const dd = dist(i); return dd <= tol ? 0 : dd >= tol + fe ? 1 : (dd - tol) / fe; };
  if (!flood) { for (let i = 0; i < p.length; i += 4) p[i + 3] = Math.min(p[i + 3], 255 * alphaFor(i)); g.putImageData(d, 0, 0); return o; }
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const k = stack.pop(); if (seen[k]) continue; seen[k] = 1;
    const a = alphaFor(k * 4); if (a >= 1) continue;
    p[k * 4 + 3] = Math.min(p[k * 4 + 3], 255 * a);
    const x = k % w, y = (k / w) | 0;
    if (x > 0) stack.push(k - 1); if (x < w - 1) stack.push(k + 1); if (y > 0) stack.push(k - w); if (y < h - 1) stack.push(k + w);
  }
  g.putImageData(d, 0, 0); return o;
}
/** The most common edge colour: a good guess for a plain background. */
export function edgeColor(c) {
  const { d } = pixels(toCanvas(c)), p = d.data, w = c.width, h = c.height, count = new Map();
  const add = (x, y) => { const i = (y * w + x) * 4, k = ((p[i] >> 4) << 8) | ((p[i + 1] >> 4) << 4) | (p[i + 2] >> 4); const e = count.get(k) || [0, 0, 0, 0]; e[0]++; e[1] += p[i]; e[2] += p[i + 1]; e[3] += p[i + 2]; count.set(k, e); };
  for (let x = 0; x < w; x += 2) { add(x, 0); add(x, h - 1); } for (let y = 0; y < h; y += 2) { add(0, y); add(w - 1, y); }
  const best = [...count.values()].sort((a, b) => b[0] - a[0])[0];
  return "#" + [best[1], best[2], best[3]].map((v) => Math.round(v / best[0]).toString(16).padStart(2, "0")).join("");
}
/** Chroma key with spill suppression. */
export function chromaKey(c, { key = "green", tolerance = 40, softness = 20, spill = 60 } = {}) {
  const k = key === "blue" ? 2 : 1, oth = [0, 1, 2].filter((i) => i !== k);
  return mapPixels(c, (r, g, b, a) => {
    const ch = [r, g, b], lim = Math.max(ch[oth[0]], ch[oth[1]]), m = ch[k] - lim;
    const t = tolerance * 1.2, s = Math.max(1, softness * 1.2);
    const alpha = m >= t + s ? 0 : m <= t ? 1 : 1 - (m - t) / s;
    if (m > 0 && spill) ch[k] -= m * (spill / 100);
    return [ch[0], ch[1], ch[2], a * alpha];
  });
}
/** Keep dark ink on paper as a transparent PNG in a chosen ink colour. */
export function extractInk(c, { threshold: t = 150, smooth = 25, ink = "#1e2a78", keepColor = false } = {}) {
  const [R, G, B] = hexRgb(ink);
  return mapPixels(c, (r, g, b) => { const l = lum(r, g, b); const a = l <= t - smooth ? 1 : l >= t + smooth ? 0 : (t + smooth - l) / (2 * smooth || 1); return keepColor ? [r, g, b, 255 * a] : [R, G, B, 255 * a]; });
}
