// v2 image tools: quality (upscale, enhance, denoise), AI-label check, embed codes + optional imgbb upload,
// thumbnails, carousel splitter, and a set of photo effects. Same contract as js/lib/img-tools.js.
import { canvas, toCanvas, resize, ctx2d, blur, mapPixels, pixels, lum, clamp, hexRgb, rgbHex, rgbToHsl, hslToRgb, convolve } from "./img-core.js";
import * as F from "./img-fx.js";
import { flatten, autoLevels } from "./scan-core.js";
import { html, esc, copy, store, toast } from "../ui.js";

const R = (id, label, value, min, max, step = 1) => ({ id, label, type: "range", value, min, max, step });
const S = (id, label, value, options) => ({ id, label, type: "select", value, options });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const Col = (id, label, value) => ({ id, label, type: "color", value });
const N = (id, label, value, min, max) => ({ id, label, type: "number", value, min, max });
const Tx = (id, label, value, placeholder) => ({ id, label, value, placeholder });
const effect = (fields, fn, extra = {}) => ({ files: "many", sample: "photo", fields, each: fn, ...extra });

// ---------- quality helpers ----------
/** Upscale in 2x steps with high-quality smoothing (sharper than one big jump). */
export function upscale(src, factor) {
  let c = src; const tw = Math.round(src.width * factor), th = Math.round(src.height * factor);
  while (c.width * 2 <= tw) { const o = canvas(c.width * 2, c.height * 2), g = o.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, o.width, o.height); c = o; }
  if (c.width !== tw) { const o = canvas(tw, th), g = o.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, tw, th); c = o; }
  return c;
}
/** Edge-preserving smoothing: blend toward a blurred copy only where the difference is small (flat areas, noise). */
export function denoise(src, strength = 0.5, radius = 1.5) {
  const b = blur(src, radius), o = toCanvas(src), { g, d } = pixels(o), p = d.data, q = ctx2d(b).getImageData(0, 0, b.width, b.height).data, t = 10 + strength * 40;
  for (let i = 0; i < p.length; i += 4) { const diff = (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 3, w = Math.max(0, 1 - diff / t) * strength; for (let k = 0; k < 3; k++) p[i + k] = p[i + k] + (q[i + k] - p[i + k]) * w; }
  g.putImageData(d, 0, 0); return o;
}
/** Gray-world white balance. */
export function whiteBalance(src, amt = 1) {
  const d = ctx2d(src).getImageData(0, 0, src.width, src.height).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { const l = lum(d[i], d[i + 1], d[i + 2]); if (l < 20 || l > 240) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
  if (!n) return toCanvas(src); r /= n; gg /= n; b /= n; const avg = (r + gg + b) / 3, kr = 1 + (avg / r - 1) * amt, kg = 1 + (avg / gg - 1) * amt, kb = 1 + (avg / b - 1) * amt;
  return mapPixels(src, (x, y, z) => [clamp(x * kr), clamp(y * kg), clamp(z * kb)]);
}
const vibrance = (src, amt) => mapPixels(src, (r, g, b) => { const mx = Math.max(r, g, b), avg = (r + g + b) / 3, k = ((Math.abs(mx - avg) * 2) / 255) * (-amt / 100) * 3 + 1 + amt / 100; const L = lum(r, g, b); return [clamp(L + (r - L) * k), clamp(L + (g - L) * k), clamp(L + (b - L) * k)]; });
function enhance(c, v, k) {
  let o = c;
  if (v("dn")) o = denoise(o, v("dn") / 100, 1.2 * Math.max(0.5, k));
  if (v("wb")) o = whiteBalance(o, 0.8);
  if (v("lv")) o = autoLevels(o, 0.004, false);
  if (v("clar")) o = F.unsharp(o, Math.max(2, 18 * k), v("clar") / 200);
  if (v("vib")) o = vibrance(o, v("vib"));
  if (v("sh")) o = F.unsharp(o, Math.max(0.6, 1.2 * k), v("sh") / 100);
  return o;
}

// ---------- AI label check (metadata only) ----------
const AI_MARKS = [
  [/c2pa|jumb|contentauth|cai\b/i, "Content Credentials (C2PA) manifest", "Signed provenance data. Tools like Adobe Firefly, OpenAI (DALL·E / ChatGPT images), Microsoft Designer, Google and some cameras add this. Open it at contentcredentials.org/verify to read who made it."],
  [/trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia/, "IPTC “Digital Source Type: trained algorithmic media”", "The standard label that says an image was made or edited by generative AI."],
  [/Made with Google AI|Google AI|SynthID/i, "Google AI label", "Google adds this text to images made with its AI tools. (The SynthID watermark itself is invisible and can only be checked by Google's own detector.)"],
  [/DALL[·.\-\s]?E|OpenAI|ChatGPT/i, "OpenAI / DALL·E mention", "The file mentions OpenAI tooling."],
  [/Midjourney/i, "Midjourney mention", "The file mentions Midjourney."],
  [/Adobe Firefly|Firefly/i, "Adobe Firefly mention", "The file mentions Adobe Firefly."],
  [/Stable Diffusion|sd-?xl|ComfyUI|AUTOMATIC1111|Negative prompt:|Steps: \d+, Sampler:|"prompt":\s*\{/i, "Stable Diffusion / ComfyUI settings", "Generation settings (prompt, sampler, steps) saved by Stable Diffusion tools."],
  [/Leonardo\.?Ai|NovelAI|Ideogram|Flux|Imagen|Bing Image Creator|Microsoft Designer|Copilot|Canva AI|Gemini/i, "Other AI generator mention", "The file names a known AI image service."],
  [/Generated by AI|AI[-\s]generated|artificial intelligence/i, "“AI generated” text", "A plain-text AI label inside the file."],
];
const CAMERA = /\b(Canon|NIKON|SONY|FUJIFILM|OLYMPUS|Panasonic|Apple|samsung|Google Pixel|LEICA|HUAWEI|Xiaomi|OnePlus|motorola|vivo|OPPO|realme)\b/i;
function aiCheck(img) {
  const bytes = img.bytes, s = new TextDecoder("latin1").decode(bytes.length > 6e6 ? new Uint8Array([...bytes.subarray(0, 3e6), ...bytes.subarray(bytes.length - 3e6)]) : bytes);
  const hits = AI_MARKS.filter(([re]) => re.test(s)).map(([re, name, why]) => { const m = s.match(re); const at = m.index; const ctx = s.slice(Math.max(0, at - 40), at + 80).replace(/[^\x20-\x7e]+/g, " ").trim(); return { name, why, ctx }; });
  const cam = s.match(CAMERA), exif = /Exif\0\0/.test(s), sw = s.match(/(?:Software|CreatorTool|softwareAgent)[^\x20-\x7e]{0,4}([\x20-\x7e]{3,60})/);
  const verdict = hits.length ? ["AI labels found", "bad", "This file carries a label or settings that say AI was used to make or edit it."] : cam && exif ? ["No AI labels · camera data present", "ok", `The file has camera details (${cam[1]}) and no AI labels. Camera data can be faked, so this is a hint, not proof.`] : ["No AI labels found", "warn", "Nothing in the file says AI made it, but labels are easy to strip (screenshots, re-saving, social apps remove them). An unlabelled image can still be AI-made."];
  return `<div class="ai-gauge ${verdict[1]}"><b>${esc(verdict[0])}</b><span>${esc(verdict[2])}</span></div>
    ${hits.length ? `<table class="kv">${hits.map((h) => `<tr><th>${esc(h.name)}</th><td>${esc(h.why)}<br><code class="muted">${esc(h.ctx)}</code></td></tr>`).join("")}</table>` : ""}
    <table class="kv"><tr><th>File</th><td>${esc(img.name)} · ${img.w} × ${img.h}px · ${(bytes.length / 1024).toFixed(0)} KB</td></tr><tr><th>Camera EXIF</th><td>${exif ? (cam ? esc(cam[1]) : "present") : "none"}</td></tr><tr><th>Software</th><td>${sw ? esc(sw[1]) : "not recorded"}</td></tr></table>
    <p class="muted">This reads labels saved inside the file. It does not look at the pixels, because no tool can reliably spot AI images from pixels alone. Invisible watermarks such as Google SynthID can only be checked by the company that adds them.</p>`;
}

// ---------- embed codes + optional imgbb upload ----------
const fileToB64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
function codesFor(url, { alt = "", w = "", link = "", thumb = "" }) {
  const a = esc(alt), size = w ? ` width="${esc(w)}"` : "", img = `<img src="${esc(url)}" alt="${a}"${size}>`;
  return [["Direct link", url], ["HTML", link ? `<a href="${esc(link)}">${img}</a>` : img], ["HTML (clickable thumbnail)", thumb ? `<a href="${esc(url)}"><img src="${esc(thumb)}" alt="${a}"></a>` : `<a href="${esc(url)}">${img}</a>`], ["Markdown", `![${alt}](${url})`], ["Markdown (linked)", `[![${alt}](${thumb || url})](${link || url})`], ["BBCode (forums)", `[img]${url}[/img]`], ["BBCode (linked)", `[url=${link || url}][img]${thumb || url}[/img][/url]`], ["CSS background", `background-image: url("${url}");`]];
}
const codeTable = (rows) => `<table class="kv c-rows">${rows.map(([k, x]) => `<tr><th>${esc(k)}</th><td><code class="emb">${esc(x.length > 400 ? x.slice(0, 200) + "…" + x.slice(-60) : x)}</code></td><td class="c-cp"><button type="button" class="btn ghost sm" data-copy="${esc(x)}">Copy</button></td></tr>`).join("")}</table>`;
function uploadPanel(img, v) {
  const node = html(`<div class="up-panel"><h3 class="ai-h">Upload to imgbb (optional)</h3>
    <p class="status warnc">⚠ This is the one LOCALKIT feature that sends a file off your device: it goes straight from your browser to imgbb.com, using your own free imgbb API key. LOCALKIT never sees the image or the key. Anyone with the link can view the image.</p>
    <div class="ctrls"><label class="fld"><span>Your imgbb API key (<a href="https://api.imgbb.com/" target="_blank" rel="noopener">get one free</a>)</span><input id="ibk" type="password" autocomplete="off" placeholder="Paste API key"></label>
    <label class="fld"><span>Delete after</span><select id="ibx"><option value="">Never</option><option value="3600">1 hour</option><option value="86400">1 day</option><option value="604800">1 week</option><option value="2592000">30 days</option></select></label>
    <label class="fld chk"><input type="checkbox" id="ibr"><span>Remember key on this device</span></label></div>
    <div class="bar"><button class="btn primary" id="ibgo">Upload ${esc(img.name)}</button><span class="status" id="ibst"></span></div><div id="ibres"></div></div>`);
  const $ = (s) => node.querySelector(s), saved = store.get("imgbb:key", "");
  if (saved) { $("#ibk").value = saved; $("#ibr").checked = true; }
  $("#ibgo").onclick = async () => {
    const key = $("#ibk").value.trim(); if (!key) { $("#ibst").textContent = "Paste your imgbb API key first."; return; }
    if ($("#ibr").checked) store.set("imgbb:key", key); else store.set("imgbb:key", "");
    if (img.bytes.length > 32e6) { $("#ibst").textContent = "imgbb accepts files up to 32 MB."; return; }
    $("#ibst").className = "status"; $("#ibst").textContent = "Uploading…"; $("#ibgo").disabled = true;
    try {
      const fd = new FormData(); fd.append("image", fileToB64(img.bytes)); fd.append("name", img.name.replace(/\.[^.]+$/, "")); if ($("#ibx").value) fd.append("expiration", $("#ibx").value);
      const r = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, { method: "POST", body: fd }), j = await r.json().catch(() => null);
      if (!r.ok || !j?.success) throw new Error(j?.error?.message || `imgbb answered ${r.status}`);
      const d = j.data; $("#ibst").className = "status ok"; $("#ibst").textContent = "✓ Uploaded";
      $("#ibres").innerHTML = codeTable([["Viewer page", d.url_viewer], ...codesFor(d.url, { alt: v("alt"), w: v("w") || "", link: d.url_viewer, thumb: d.thumb?.url || d.medium?.url }), ["Delete link (keep private)", d.delete_url]]);
    } catch (e) { $("#ibst").className = "status bad"; $("#ibst").textContent = "✗ " + (e.message === "Failed to fetch" ? "Couldn't reach imgbb (offline or blocked)." : e.message); }
    finally { $("#ibgo").disabled = false; }
  };
  node.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  return node;
}

// ---------- effects ----------
function rgbSplit(c, d) { const o = canvas(c.width, c.height), s = ctx2d(c).getImageData(0, 0, c.width, c.height).data, g = ctx2d(o), od = g.createImageData(c.width, c.height), p = od.data, w = c.width, h = c.height;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, xr = Math.min(w - 1, Math.max(0, x - d)), xb = Math.min(w - 1, Math.max(0, x + d)); p[i] = s[(y * w + xr) * 4]; p[i + 1] = s[i + 1]; p[i + 2] = s[(y * w + xb) * 4 + 2]; p[i + 3] = s[i + 3]; }
  g.putImageData(od, 0, 0); return o; }
function glitch(c, amt, seed, k) { let rnd = seed; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647); const o = rgbSplit(c, Math.round(amt * 0.3 * k + 2)), g = o.getContext("2d"), src = toCanvas(o);
  for (let i = 0; i < 6 + amt / 4; i++) { const y = r() * o.height, h = (4 + r() * 40) * k, dx = (r() - 0.5) * amt * 3 * k; g.drawImage(src, 0, y, o.width, h, dx, y, o.width, h); }
  return o; }
function kuwahara(c, rad) { // oil-paint look
  const w = c.width, h = c.height, s = ctx2d(c).getImageData(0, 0, w, h).data, o = canvas(w, h), g = ctx2d(o), od = g.createImageData(w, h), p = od.data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = lum(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let best = Infinity, br = 0, bg = 0, bb = 0;
    for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { let n = 0, m = 0, m2 = 0, sr = 0, sg = 0, sb = 0;
      for (let j = 0; j <= rad; j += Math.max(1, rad >> 2)) for (let i = 0; i <= rad; i += Math.max(1, rad >> 2)) { const xx = Math.min(w - 1, Math.max(0, x + i * qx)), yy = Math.min(h - 1, Math.max(0, y + j * qy)), k = yy * w + xx; const l = L[k]; m += l; m2 += l * l; sr += s[k * 4]; sg += s[k * 4 + 1]; sb += s[k * 4 + 2]; n++; }
      const vr = m2 / n - (m / n) ** 2; if (vr < best) { best = vr; br = sr / n; bg = sg / n; bb = sb / n; } }
    const i = (y * w + x) * 4; p[i] = br; p[i + 1] = bg; p[i + 2] = bb; p[i + 3] = s[i + 3]; }
  g.putImageData(od, 0, 0); return o; }
function cartoon(c, levels, edge, k) { const sm = denoise(c, 0.9, 2 * k), post = F.posterize(sm, levels), e = F.edges(c, { invert: true, strength: edge }); const o = toCanvas(post), g = o.getContext("2d"); g.globalCompositeOperation = "multiply"; g.drawImage(e, 0, 0); return o; }
function tiltShift(c, pos, band, amt, k) { const b = blur(c, amt * k), o = toCanvas(c), g = o.getContext("2d"), m = canvas(c.width, c.height), mg = m.getContext("2d"), y = pos * c.height, hb = (band / 2) * c.height;
  const gr = mg.createLinearGradient(0, 0, 0, c.height); const s = (v) => Math.max(0, Math.min(1, v / c.height)); gr.addColorStop(0, "#000"); gr.addColorStop(s(y - hb * 1.8), "#000"); gr.addColorStop(s(y - hb * 0.6), "rgba(0,0,0,0)"); gr.addColorStop(s(y + hb * 0.6), "rgba(0,0,0,0)"); gr.addColorStop(s(y + hb * 1.8), "#000"); gr.addColorStop(1, "#000");
  mg.fillStyle = gr; mg.fillRect(0, 0, c.width, c.height); mg.globalCompositeOperation = "source-in"; mg.drawImage(b, 0, 0); g.drawImage(m, 0, 0); return F.adjust(o, { saturation: 25, contrast: 8 }); }
function mirror(c, mode) { const o = toCanvas(c), g = o.getContext("2d"), w = c.width, h = c.height;
  if (mode === "lr") { g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(c, 0, 0, w / 2, h, 0, 0, w / 2, h); g.restore(); }
  else if (mode === "rl") { g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(c, w / 2, 0, w / 2, h, w / 2, 0, w / 2, h); g.restore(); }
  else if (mode === "tb") { g.save(); g.translate(0, h); g.scale(1, -1); g.drawImage(c, 0, 0, w, h / 2, 0, 0, w, h / 2); g.restore(); }
  else { const q = toCanvas(c); g.clearRect(0, 0, w, h); for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.save(); g.translate(sx < 0 ? w : 0, sy < 0 ? h : 0); g.scale(sx, sy); g.drawImage(q, 0, 0, w / 2, h / 2, 0, 0, w / 2, h / 2); g.restore(); } }
  return o; }
const lutFx = (fn) => (c) => mapPixels(c, fn);
const thermal = (c) => { const stops = [[0, [0, 0, 32]], [0.25, [84, 0, 160]], [0.5, [220, 30, 60]], [0.75, [255, 170, 0]], [1, [255, 255, 220]]]; return mapPixels(c, (r, g, b) => { const t = lum(r, g, b) / 255; let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const [t0, a] = stops[i], [t1, bb] = stops[i + 1], f = (t - t0) / (t1 - t0); return a.map((x, j) => x + (bb[j] - x) * f); }); };
function polaroid(c, caption, k, font) { const side = Math.min(c.width, c.height), sq = canvas(side, side); sq.getContext("2d").drawImage(c, (c.width - side) / 2, (c.height - side) / 2, side, side, 0, 0, side, side);
  const m = side * 0.06, bottom = side * 0.24, o = canvas(side + 2 * m, side + m + bottom), g = o.getContext("2d"); g.fillStyle = "#fbfaf6"; g.fillRect(0, 0, o.width, o.height); g.drawImage(sq, m, m);
  if (caption) { g.fillStyle = "#2b2b2b"; g.font = `${side * 0.07}px ${font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(caption, o.width / 2, side + m + bottom / 2, side); }
  return o; }
function dropShadow(c, blurPx, off, color, op, k) { const pad = Math.ceil((blurPx * 2 + Math.abs(off)) * k), o = canvas(c.width + pad * 2, c.height + pad * 2), g = o.getContext("2d"); const [r, gg, b] = hexRgb(color);
  g.shadowColor = `rgba(${r},${gg},${b},${op / 100})`; g.shadowBlur = blurPx * k; g.shadowOffsetX = off * k * 0.5; g.shadowOffsetY = off * k; g.drawImage(c, pad, pad); return o; }
function replaceColor(c, from, to, tol) { const [fr, fg, fb] = hexRgb(from), [tr, tg, tb] = hexRgb(to), [fh] = rgbToHsl(fr, fg, fb), [th, ts] = rgbToHsl(tr, tg, tb);
  return mapPixels(c, (r, g, b) => { const d = Math.hypot(r - fr, g - fg, b - fb); if (d > tol * 4.4) return [r, g, b]; const w = 1 - d / (tol * 4.4), [, s, l] = rgbToHsl(r, g, b), [nr, ng, nb] = hslToRgb(th, Math.max(s, ts * 0.9), l); return [r + (nr - r) * Math.min(1, w * 1.6), g + (ng - g) * Math.min(1, w * 1.6), b + (nb - b) * Math.min(1, w * 1.6)]; }); }
function pixelArt(c, size, colors, k) { const s = Math.max(1, Math.round(size * k)), w = Math.max(1, Math.round(c.width / s)), h = Math.max(1, Math.round(c.height / s)), sm = resize(c, w, h), q = F.posterize(sm, colors), o = canvas(w * s, h * s), g = o.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(q, 0, 0, o.width, o.height); return o; }
function neonEdges(c, color, k) { const e = F.edges(c, { strength: 2 }), tint = hexRgb(color), col = mapPixels(e, (r, g, b) => { const l = lum(r, g, b) / 255; return [tint[0] * l, tint[1] * l, tint[2] * l]; }), o = canvas(c.width, c.height), g = o.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, o.width, o.height); g.globalCompositeOperation = "lighter"; g.drawImage(blur(col, 6 * k), 0, 0); g.drawImage(col, 0, 0); return o; }
function histogram(c) { const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data, H = [0, 1, 2, 3].map(() => new Array(256).fill(0)); for (let i = 0; i < d.length; i += 4) { H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; H[3][Math.round(lum(d[i], d[i + 1], d[i + 2]))]++; }
  const o = canvas(1024, 400), g = o.getContext("2d"); g.fillStyle = "#0f172a"; g.fillRect(0, 0, 1024, 400); const mx = Math.max(...H.flatMap((h) => h.slice(1, 255)));
  [["rgba(239,68,68,.55)", 0], ["rgba(34,197,94,.55)", 1], ["rgba(59,130,246,.55)", 2], ["rgba(255,255,255,.85)", 3]].forEach(([col, ch]) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, 400); H[ch].forEach((n, x) => g.lineTo(x * 4, 400 - Math.min(1, n / mx) * 380)); g.lineTo(1024, 400); g.closePath(); if (ch === 3) { g.strokeStyle = col; g.lineWidth = 2; g.stroke(); } else { g.globalCompositeOperation = "screen"; g.fill(); g.globalCompositeOperation = "source-over"; } });
  let mean = 0, n = 0; H[3].forEach((x, i) => { mean += x * i; n += x; }); mean /= n; const clipLo = H[3][0] / n, clipHi = H[3][255] / n;
  return { canvas: o, html: `<table class="kv"><tr><th>Average brightness</th><td>${mean.toFixed(1)} / 255</td></tr><tr><th>Pure black pixels</th><td>${(clipLo * 100).toFixed(2)}%</td></tr><tr><th>Pure white pixels</th><td>${(clipHi * 100).toFixed(2)}%</td></tr><tr><th>Exposure hint</th><td>${mean < 70 ? "Dark (underexposed)" : mean > 185 ? "Bright (overexposed)" : "Balanced"}</td></tr></table>` }; }

export const TOOLS2 = {
  "image-upscaler": { files: "many", sample: "portrait", suffix: "-upscaled", hint: "Enlarges with smooth 2× steps, then sharpens and cleans noise. It can't invent detail like AI upscalers, but gives clean, sharp results for photos, logos and screenshots.",
    fields: [S("x", "Upscale", "2", [["1.5", "1.5×"], ["2", "2×"], ["3", "3×"], ["4", "4×"]]), R("sh", "Sharpen", 70, 0, 200), R("dn", "Smooth noise", 25, 0, 100), B("px", "Pixel art (keep hard edges)")],
    each: (c, v, { k, img }) => { const f = +v("x"); if (img.w * img.h * f * f > 100e6) throw new Error("The result would be over 100 megapixels. Pick a smaller factor."); if (v("px")) { const o = canvas(c.width * f, c.height * f), g = o.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, o.width, o.height); return o; } let o = c; if (v("dn")) o = denoise(o, v("dn") / 100, Math.max(0.6, k)); o = upscale(o, f); return v("sh") ? F.unsharp(o, Math.max(0.6, 1.1 * f * k), v("sh") / 100) : o; } },
  "image-quality-enhancer": { files: "many", sample: "photo", suffix: "-enhanced", hint: "One-click fix for dull, noisy or color-cast photos: noise smoothing, white balance, auto levels, clarity, vibrance and sharpening.",
    fields: [R("dn", "Noise reduction", 30, 0, 100), B("wb", "Fix color cast (white balance)", true), B("lv", "Auto levels (contrast)", true), R("clar", "Clarity", 40, 0, 150), R("vib", "Vibrance", 25, -50, 100), R("sh", "Sharpen", 60, 0, 200)],
    each: (c, v, { k }) => enhance(c, v, k) },
  "photo-denoiser": effect([R("s", "Strength", 60, 0, 100), R("r", "Radius", 1.5, 0.5, 5, 0.1)], (c, v, { k }) => denoise(c, v("s") / 100, v("r") * Math.max(0.5, k)), { suffix: "-denoised" }),
  "auto-white-balance": effect([R("a", "Amount", 100, 0, 150)], (c, v) => whiteBalance(c, v("a") / 100), { suffix: "-balanced" }),
  "auto-contrast": effect([R("clip", "Clip (%)", 0.5, 0, 5, 0.1), B("pc", "Per color channel (also fixes color)", false)], (c, v) => autoLevels(c, v("clip") / 100, v("pc")), { suffix: "-contrast" }),
  "whiteboard-photo-cleaner": effect([R("s", "Shadow removal", 100, 0, 100), R("sat", "Marker color boost", 40, 0, 100)], (c, v) => F.adjust(autoLevels(flatten(c, v("s") / 100), 0.01, false), { saturation: v("sat") }), { sample: "screenshot", suffix: "-clean", hint: "Turns a phone photo of a whiteboard, notebook or receipt into a clean, bright image. For multi-page PDFs use Document Scanner." }),
  "brightness-and-contrast": effect([R("b", "Brightness", 10, -100, 100), R("c", "Contrast", 15, -100, 100)], (c, v) => F.adjust(c, { brightness: v("b"), contrast: v("c") }), { suffix: "-adjusted" }),
  "saturation-adjuster": effect([R("s", "Saturation", 40, -100, 100), B("vib", "Vibrance (protect skin tones)")], (c, v) => (v("vib") ? vibrance(c, v("s")) : F.adjust(c, { saturation: v("s") })), { suffix: "-saturated" }),
  "image-opacity-changer": effect([R("o", "Opacity (%)", 60, 0, 100)], (c, v) => { const o = canvas(c.width, c.height), g = o.getContext("2d"); g.globalAlpha = v("o") / 100; g.drawImage(c, 0, 0); return o; }, { sample: "logo", out: "png", suffix: "-transparent" }),
  "add-drop-shadow-to-image": effect([R("b", "Blur", 30, 0, 120), R("o", "Offset", 16, -80, 80), Col("col", "Shadow color", "#000000"), R("op", "Opacity", 45, 0, 100)], (c, v, { k }) => dropShadow(c, v("b"), v("o"), v("col"), v("op"), k), { sample: "logo", out: "png", suffix: "-shadow" }),
  "image-color-replacer": effect([Col("from", "Replace this color", "#3b82f6"), Col("to", "With this color", "#ef4444"), R("tol", "Tolerance", 30, 1, 100)], (c, v) => replaceColor(c, v("from"), v("to"), v("tol")), { sample: "logo", suffix: "-recolored" }),
  "rgb-split-effect": effect([R("d", "Shift (px)", 8, 1, 60)], (c, v, { k }) => rgbSplit(c, Math.max(1, Math.round(v("d") * k))), { suffix: "-rgb" }),
  "glitch-effect": effect([R("a", "Glitch amount", 30, 1, 100), N("seed", "Variation", 7, 1, 9999)], (c, v, { k }) => glitch(c, v("a"), v("seed"), k), { suffix: "-glitch" }),
  "oil-painting-effect": effect([R("r", "Brush size", 5, 2, 12)], (c, v, { k }) => kuwahara(c, Math.max(2, Math.round(v("r") * k))), { suffix: "-painting", sample: "portrait" }),
  "cartoon-effect": effect([R("lv", "Color levels", 6, 2, 12), R("e", "Outline strength", 1.2, 0.2, 3, 0.1)], (c, v, { k }) => cartoon(c, v("lv"), v("e"), k), { suffix: "-cartoon", sample: "portrait" }),
  "tilt-shift-effect": effect([R("pos", "Focus line (%)", 55, 0, 100), R("band", "Focus band (%)", 30, 5, 80), R("amt", "Blur", 10, 1, 40)], (c, v, { k }) => tiltShift(c, v("pos") / 100, v("band") / 100, v("amt"), k), { suffix: "-tiltshift" }),
  "mirror-image-effect": effect([S("m", "Mirror", "lr", [["lr", "Left half → right"], ["rl", "Right half → left"], ["tb", "Top half → bottom"], ["quad", "Kaleidoscope (4 ways)"]])], (c, v) => mirror(c, v("m")), { suffix: "-mirror", sample: "portrait" }),
  "pixel-art-converter": effect([R("s", "Pixel size", 10, 2, 60), R("lv", "Colors per channel", 5, 2, 16)], (c, v, { k }) => pixelArt(c, v("s"), v("lv"), k), { suffix: "-pixelart", out: "png" }),
  "thermal-camera-effect": effect([], thermal, { suffix: "-thermal" }),
  "night-vision-effect": effect([R("n", "Noise", 25, 0, 80)], (c, v) => F.vignette(F.grain(mapPixels(c, (r, g, b) => { const l = lum(r, g, b) * 1.4; return [l * 0.25, clamp(l), l * 0.3]; }), { amount: v("n") }), { amount: 0.8, size: 0.5 }), { suffix: "-nightvision" }),
  "old-photo-effect": effect([R("a", "Age", 70, 0, 100)], (c, v) => { const a = v("a") / 100; return F.vignette(F.grain(F.adjust(F.sepia(c, a), { fade: 40 * a, contrast: -10 * a }), { amount: 18 * a }), { amount: 0.55 * a, color: "#2b1a0e" }); }, { suffix: "-old", sample: "portrait" }),
  "neon-glow-effect": effect([Col("col", "Glow color", "#22d3ee")], (c, v, { k }) => neonEdges(c, v("col"), k), { suffix: "-neon", sample: "portrait" }),
  "polaroid-frame": effect([Tx("cap", "Caption", "Summer 2026", "optional"), S("font", "Handwriting", "Comic Sans MS, Segoe Print, cursive", [["Comic Sans MS, Segoe Print, cursive", "Casual"], ["Brush Script MT, cursive", "Script"], ["Georgia, serif", "Serif"]])], (c, v, { k }) => polaroid(c, v("cap"), k, v("font")), { suffix: "-polaroid", out: "png" }),
  "image-histogram": { files: "one", sample: "photo", full: true, out: "png", name: "histogram", run: ({ imgs }) => histogram(imgs[0].c) },
  "average-color-of-image": { files: "one", sample: "photo", full: true, noSave: true, run: ({ imgs }) => { const c = resize(imgs[0].c, 64, 64), d = ctx2d(c).getImageData(0, 0, 64, 64).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 10) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } const hx = rgbHex(r / n, g / n, b / n), [h, s, l] = rgbToHsl(r / n, g / n, b / n);
    return { html: `<div style="display:flex;gap:14px;align-items:center"><div style="width:120px;height:120px;border-radius:14px;background:${hx};border:1px solid var(--line)"></div><table class="kv"><tr><th>HEX</th><td>${hx}</td></tr><tr><th>RGB</th><td>rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})</td></tr><tr><th>HSL</th><td>hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)</td></tr></table></div>`, text: hx, textLabel: "Average color" }; } },
  "ai-image-detector": { files: "one", sample: "photo", full: true, noSave: true, hint: "Checks the file for AI labels: Content Credentials (C2PA), the IPTC “AI generated” tag, Stable Diffusion settings and generator names. Use the original file, not a screenshot.", run: ({ imgs }) => ({ html: aiCheck(imgs[0]) }) },
  "image-embed-code-generator": { files: "one", sample: "logo", full: true, noSave: true, hint: "Get HTML, Markdown, BBCode and CSS for an image. Paste the address where it's hosted, use the built-in data link (no hosting needed, best for small images), or upload it to imgbb with your own key.",
    fields: [Tx("url", "Image address (if already online)", "", "https://…"), Tx("alt", "Alt text", "", "Describe the image"), N("w", "Display width (px, optional)", "", 1, 5000)],
    run: ({ imgs, v }) => { const i = imgs[0], url = v("url").trim(), data = `data:${i.type || "image/png"};base64,${fileToB64(i.bytes)}`;
      const box = html(`<div></div>`);
      box.innerHTML = (url ? `<h3 class="ai-h">For ${esc(url)}</h3>${codeTable(codesFor(url, { alt: v("alt"), w: v("w") || "" }))}` : "") + `<h3 class="ai-h">Self-contained (data link, ${(data.length / 1024).toFixed(0)} KB${data.length > 150e3 ? " · large, a hosted link is better" : ""})</h3>${codeTable(codesFor(data, { alt: v("alt"), w: v("w") || "" }).filter(([k]) => !/linked|thumbnail|BBCode/.test(k)))}`;
      box.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
      box.appendChild(uploadPanel(i, v)); return { node: box }; } },
  "image-uploader-imgbb": { files: "one", sample: "photo", full: true, noSave: true, hint: "Upload an image to imgbb.com with your own free API key and get direct links, embed codes and a delete link. The file goes straight from your browser to imgbb.",
    fields: [Tx("alt", "Alt text for embed codes", "", "optional"), N("w", "Display width in codes (px, optional)", "", 1, 5000)],
    run: ({ imgs, v }) => ({ node: uploadPanel(imgs[0], v) }) },
  "thumbnail-generator": { files: "many", sample: "photos", out: "jpg", hint: "Makes several sizes of each image in one go (like an image host's thumbnail set).",
    fields: [Tx("sizes", "Widths (px, comma separated)", "150, 320, 640, 1280"), S("fit", "Shape", "keep", [["keep", "Keep proportions"], ["square", "Square crop"], ["169", "16:9 crop"]])],
    run: ({ imgs, v, k }) => { const ws = [...new Set(v("sizes").split(/[\s,;]+/).map(Number).filter((x) => x >= 8 && x <= 8000))]; if (!ws.length) throw new Error("Enter at least one width, e.g. 150, 320"); const images = [];
      for (const im of imgs) for (const w of ws) { let c = im.c; const r = v("fit") === "square" ? 1 : v("fit") === "169" ? 16 / 9 : c.width / c.height; if (v("fit") !== "keep") { const cw = Math.min(c.width, c.height * r), ch = cw / r, t = canvas(cw, ch); t.getContext("2d").drawImage(c, (c.width - cw) / 2, (c.height - ch) / 2, cw, ch, 0, 0, cw, ch); c = t; } images.push({ canvas: resize(c, Math.max(1, Math.round(w * k)), Math.max(1, Math.round((w * k) / r))), name: `${im.name.replace(/\.[^.]+$/, "")}-${w}w` }); }
      return { images }; } },
  "carousel-splitter": { files: "one", sample: "photo", out: "jpg", hint: "Cut a wide image into seamless swipeable slides for Instagram or LinkedIn carousels.",
    fields: [N("n", "Slides", 3, 2, 10), S("ratio", "Slide shape", "1", [["1", "Square 1:1"], ["0.8", "Portrait 4:5"]]), N("px", "Slide width (px)", 1080, 320, 2160)],
    run: ({ imgs, v, k }) => { const n = Math.max(2, v("n") | 0), r = +v("ratio"), c = imgs[0].c, totalR = n * r, cw = Math.min(c.width, c.height * totalR), ch = cw / totalR, sx = (c.width - cw) / 2, sy = (c.height - ch) / 2, W = v("px") * k, H = W / r, images = [];
      for (let i = 0; i < n; i++) { const o = canvas(W, H); o.getContext("2d").drawImage(c, sx + (cw / n) * i, sy, cw / n, ch, 0, 0, W, H); images.push({ canvas: o, name: `slide-${i + 1}` }); }
      return { images }; } },
};
