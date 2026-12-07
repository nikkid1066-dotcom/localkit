// Document scanning math: find a page in a photo, straighten it (perspective warp) and clean it up.
import { canvas, ctx2d, blur, resize } from "./img-core.js";

/** Find the 4 corners of a bright page on a darker background. Returns [[x,y]×4] (tl, tr, br, bl) in source pixels, or null. */
export function detectPage(src) {
  const k = Math.min(1, 360 / Math.max(src.width, src.height)), w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k));
  const small = resize(src, w, h), d = ctx2d(small).getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  // box blur 5x5
  const b = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(w - 1, x + 2); xx++) { s += g[yy * w + xx]; n++; } b[y * w + x] = s / n; }
  // Otsu threshold
  const hist = new Array(256).fill(0); for (const v of b) hist[v | 0]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, t = 128; const N = w * h;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, between = wB * wF * (mB - mF) ** 2; if (between > best) { best = between; t = i; } }
  // largest bright component
  const lab = new Int32Array(N).fill(-1); let bestC = null;
  for (let i = 0; i < N; i++) {
    if (lab[i] !== -1 || b[i] <= t) continue;
    const stack = [i], pts = []; lab[i] = i;
    while (stack.length) { const p = stack.pop(); pts.push(p); const x = p % w, y = (p / w) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && lab[q] === -1 && b[q] > t) { lab[q] = i; stack.push(q); } }
    if (!bestC || pts.length > bestC.length) bestC = pts;
  }
  if (!bestC || bestC.length < N * 0.12 || bestC.length > N * 0.985) return null;
  let tl, tr, br, bl, a = Infinity, bb = -Infinity, c = -Infinity, dd = Infinity;
  for (const p of bestC) { const x = p % w, y = (p / w) | 0, s = x + y, df = x - y;
    if (s < a) { a = s; tl = [x, y]; } if (s > bb) { bb = s; br = [x, y]; } if (df > c) { c = df; tr = [x, y]; } if (df < dd) { dd = df; bl = [x, y]; } }
  const q = [tl, tr, br, bl].map(([x, y]) => [(x + 0.5) / k, (y + 0.5) / k]);
  return area(q) > src.width * src.height * 0.1 ? q : null;
}
const area = (q) => Math.abs(q.reduce((s, [x, y], i) => { const [x2, y2] = q[(i + 1) % 4]; return s + x * y2 - x2 * y; }, 0)) / 2;
export const fullQuad = (c, m = 0) => [[c.width * m, c.height * m], [c.width * (1 - m), c.height * m], [c.width * (1 - m), c.height * (1 - m)], [c.width * m, c.height * (1 - m)]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Perspective-correct the quad (tl, tr, br, bl) into a flat rectangle. maxSide caps the output size. */
export function warp(src, quad, maxSide = 2600) {
  const [p0, p1, p2, p3] = quad;
  let W = Math.max(dist(p0, p1), dist(p3, p2)), H = Math.max(dist(p0, p3), dist(p1, p2));
  const s = Math.min(1, maxSide / Math.max(W, H)); W = Math.max(1, Math.round(W * s)); H = Math.max(1, Math.round(H * s));
  // unit square → quad (Heckbert)
  const [x0, y0] = p0, [x1, y1] = p1, [x2, y2] = p2, [x3, y3] = p3;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g = 0, h = 0;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; }
  else { const det = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / det; h = (dx1 * dy3 - dx3 * dy1) / det; a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0; d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0; }
  const sw = src.width, sh = src.height, sd = ctx2d(src).getImageData(0, 0, sw, sh).data;
  const out = canvas(W, H), og = ctx2d(out), od = og.createImageData(W, H), o = od.data;
  for (let j = 0; j < H; j++) { const v = (j + 0.5) / H;
    for (let i = 0; i < W; i++) { const u = (i + 0.5) / W, z = g * u + h * v + 1, X = (a * u + b * v + c) / z - 0.5, Y = (d * u + e * v + f) / z - 0.5;
      const xi = Math.max(0, Math.min(sw - 2, Math.floor(X))), yi = Math.max(0, Math.min(sh - 2, Math.floor(Y))), fx = Math.max(0, Math.min(1, X - xi)), fy = Math.max(0, Math.min(1, Y - yi));
      const i00 = (yi * sw + xi) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, k = (j * W + i) * 4;
      for (let ch = 0; ch < 3; ch++) o[k + ch] = (sd[i00 + ch] * (1 - fx) + sd[i10 + ch] * fx) * (1 - fy) + (sd[i01 + ch] * (1 - fx) + sd[i11 + ch] * fx) * fy;
      o[k + 3] = 255; } }
  og.putImageData(od, 0, 0); return out;
}

export function rotate90(src, times = 1) {
  times = ((times % 4) + 4) % 4; if (!times) return src;
  const o = canvas(times % 2 ? src.height : src.width, times % 2 ? src.width : src.height), g = o.getContext("2d");
  g.translate(o.width / 2, o.height / 2); g.rotate((times * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2); return o;
}

/** Remove uneven lighting and shadows: divide each pixel by a heavily blurred copy (the "paper" brightness). */
export function flatten(src, strength = 1) {
  const k = Math.min(1, 500 / Math.max(src.width, src.height)), small = resize(src, src.width * k, src.height * k);
  const bg = resize(blur(small, Math.max(6, Math.round(Math.max(small.width, small.height) / 18))), src.width, src.height);
  const g = ctx2d(src), id = g.getImageData(0, 0, src.width, src.height), p = id.data, q = ctx2d(bg).getImageData(0, 0, src.width, src.height).data;
  const out = canvas(src.width, src.height), og = ctx2d(out), od = og.createImageData(src.width, src.height), o = od.data;
  for (let i = 0; i < p.length; i += 4) { for (let c = 0; c < 3; c++) { const v = (p[i + c] / Math.max(24, q[i + c])) * 255; o[i + c] = Math.min(255, p[i + c] + (v - p[i + c]) * strength); } o[i + 3] = 255; }
  og.putImageData(od, 0, 0); return out;
}

/** Per-channel auto levels (clip 0.5% each end) with a little contrast. */
export function autoLevels(src, clip = 0.005, perChannel = true) {
  const out = canvas(src.width, src.height), og = ctx2d(out), id = ctx2d(src).getImageData(0, 0, src.width, src.height), p = id.data, n = p.length / 4;
  const lo = [], hi = [];
  for (let c = 0; c < 3; c++) { const hst = new Array(256).fill(0); for (let i = c; i < p.length; i += 4) hst[perChannel ? p[i] : Math.round(0.299 * p[i - c] + 0.587 * p[i - c + 1] + 0.114 * p[i - c + 2])]++;
    let acc = 0, l = 0, hgh = 255; for (let v = 0; v < 256; v++) { acc += hst[v]; if (acc > n * clip) { l = v; break; } } acc = 0; for (let v = 255; v >= 0; v--) { acc += hst[v]; if (acc > n * clip) { hgh = v; break; } } lo[c] = l; hi[c] = Math.max(l + 1, hgh); }
  for (let i = 0; i < p.length; i += 4) for (let c = 0; c < 3; c++) p[i + c] = Math.max(0, Math.min(255, ((p[i + c] - lo[c]) / (hi[c] - lo[c])) * 255));
  og.putImageData(id, 0, 0); return out;
}

export function toGray(src, contrast = 1.15) {
  const out = canvas(src.width, src.height), og = ctx2d(out), id = ctx2d(src).getImageData(0, 0, src.width, src.height), p = id.data;
  for (let i = 0; i < p.length; i += 4) { const l = Math.max(0, Math.min(255, (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] - 128) * contrast + 128)); p[i] = p[i + 1] = p[i + 2] = l; }
  og.putImageData(id, 0, 0); return out;
}
export function toBW(src, cut = 175) {
  const out = canvas(src.width, src.height), og = ctx2d(out), id = ctx2d(src).getImageData(0, 0, src.width, src.height), p = id.data;
  for (let i = 0; i < p.length; i += 4) { const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2], v = l > cut + 18 ? 255 : l < cut - 18 ? 0 : ((l - cut + 18) / 36) * 255; p[i] = p[i + 1] = p[i + 2] = v; }
  og.putImageData(id, 0, 0); return out;
}

export const FILTERS = [["magic", "Magic color (clean paper)"], ["enhance", "Enhanced photo"], ["gray", "Grayscale"], ["bw", "Black & white (text)"], ["none", "Original"]];
export function applyFilter(c, f, cut = 175) {
  if (f === "none") return c;
  if (f === "enhance") return autoLevels(c, 0.004);
  const flat = autoLevels(flatten(c), 0.01, false);
  if (f === "magic") return flat;
  if (f === "gray") return toGray(flat);
  return toBW(flat, cut);
}

/** Sample "photo of a document on a desk" so the scanner has something to show. */
export function samplePhoto() {
  const c = canvas(1200, 900), g = c.getContext("2d");
  const wood = g.createLinearGradient(0, 0, 1200, 900); wood.addColorStop(0, "#5b3a22"); wood.addColorStop(1, "#3b2414"); g.fillStyle = wood; g.fillRect(0, 0, 1200, 900);
  for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`; g.beginPath(); g.moveTo(0, i * 16 + Math.random() * 8); g.bezierCurveTo(400, i * 15, 800, i * 17, 1200, i * 16); g.stroke(); }
  g.save(); g.translate(600, 450); g.rotate(-0.11); g.transform(1, 0.02, -0.06, 1, 0, 0);
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 28; g.fillStyle = "#f3f1ea"; g.fillRect(-300, -390, 600, 780); g.shadowColor = "transparent";
  const shade = g.createLinearGradient(-300, -390, 300, 390); shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(60,40,20,.22)"); g.fillStyle = shade; g.fillRect(-300, -390, 600, 780);
  g.fillStyle = "#1d2433"; g.font = "bold 34px Georgia, serif"; g.fillText("Rental Agreement", -250, -310);
  g.font = "17px Georgia, serif"; const lines = ["This agreement is made on 7 December 2026 between", "the owner and the tenant named below. The tenant", "agrees to pay the monthly rent on or before the 5th", "day of each month by bank transfer.", "", "1. Term: eleven months from the start date.", "2. Deposit: two months of rent, refundable.", "3. Maintenance: minor repairs by the tenant.", "4. Notice: one month from either side.", "", "Both parties have read and accept these terms."];
  lines.forEach((l, i) => g.fillText(l, -250, -250 + i * 34));
  g.strokeStyle = "#1d2433"; g.beginPath(); g.moveTo(-250, 230); g.lineTo(-60, 230); g.moveTo(60, 230); g.lineTo(250, 230); g.stroke();
  g.font = "15px Georgia, serif"; g.fillText("Owner", -250, 255); g.fillText("Tenant", 60, 255);
  g.strokeStyle = "#1e3a8a"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-240, 220); g.bezierCurveTo(-200, 180, -170, 240, -130, 205); g.bezierCurveTo(-110, 190, -95, 225, -70, 210); g.stroke();
  g.restore(); return c;
}
