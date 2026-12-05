// Shared PDF engine for every PDF tool: pdf-lib edits documents, PDF.js renders and reads text.
// Both are vendored in js/vendor and only load when a PDF tool opens.
import { vendorImport, vendorUrl } from "../ui.js";

let PL, PJ;
export const pdfLib = async () => (PL ??= await vendorImport("pdf-lib.esm.min.js"));
export async function pdfjs() {
  if (!PJ) {
    const m = await vendorImport("pdf.min.mjs");
    m.GlobalWorkerOptions.workerSrc = vendorUrl("pdf.worker.min.mjs", "pdf.min.mjs");
    PJ = m;
  }
  return PJ;
}

/** Open with PDF.js (rendering, text). Pass a copy: PDF.js transfers the buffer to its worker. */
export async function openView(bytes, password) {
  const pj = await pdfjs();
  try {
    return await pj.getDocument({ data: bytes.slice(0), password, isEvalSupported: false, disableFontFace: false }).promise;
  } catch (e) {
    if (e?.name === "PasswordException") throw new Error("This PDF is password-protected. Remove the password first (Unlock PDF).");
    throw new Error("This file could not be read as a PDF: " + (e?.message || e));
  }
}
/** Open with pdf-lib (editing). */
export async function openEdit(bytes) {
  const { PDFDocument } = await pdfLib();
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (/encrypt/i.test(e.message)) throw new Error("This PDF is encrypted. Remove the password or restrictions first (Unlock PDF).");
    throw new Error("This file could not be read as a PDF: " + e.message);
  }
}

/** Render one page (1-based) into a canvas at a target CSS width or a scale. */
export async function renderPage(doc, n, { width, scale, rotation = 0, canvas = document.createElement("canvas"), background = "#fff" } = {}) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  const s = scale ?? (width / base.width) * (window.devicePixelRatio || 1);
  const vp = page.getViewport({ scale: s, rotation: (page.rotate + rotation) % 360 });
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return canvas;
}

/** "1-3, 5, 8-" → 0-based indexes in the order written. Throws on bad input. */
export function parseRanges(str, count, { allowEmpty = false } = {}) {
  const out = [];
  const s = String(str).trim();
  if (!s) { if (allowEmpty) return out; throw new Error("Enter pages, like 1-3, 5"); }
  for (const part of s.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+|last|end)?(?:(-)(\d+|last|end)?)?$/i);
    if (!m || (!m[1] && !m[2])) throw new Error(`"${part}" is not a page or range`);
    const num = (x, d) => (x == null ? d : /last|end/i.test(x) ? count : +x);
    const a = num(m[1], 1), b = m[2] ? num(m[3], count) : a;
    if (a < 1 || b < 1 || a > count || b > count) throw new Error(`Page ${a > count || a < 1 ? a : b} doesn't exist (this PDF has ${count})`);
    const step = a <= b ? 1 : -1;
    for (let i = a; step > 0 ? i <= b : i >= b; i += step) out.push(i - 1);
  }
  return out;
}
/** Ranges as groups, for splitting: "1-3, 4-6" → [[0,1,2],[3,4,5]] */
export function parseGroups(str, count) {
  return String(str).split(/[,;]+/).map((g) => g.trim()).filter(Boolean).map((g) => parseRanges(g, count));
}

/** Copy pages [idx...] from src into a new document. rotations: optional map idx → extra degrees. */
export async function pickPages(srcLib, indexes, rotations = {}) {
  const { PDFDocument, degrees } = await pdfLib();
  const out = await PDFDocument.create();
  const pages = await out.copyPages(srcLib, indexes);
  pages.forEach((p, i) => {
    const extra = rotations[i] || 0;
    if (extra) p.setRotation(degrees((p.getRotation().angle + extra) % 360));
    out.addPage(p);
  });
  return out;
}

export async function saveBytes(doc) { return doc.save({ useObjectStreams: true }); }

export async function zipFiles(files) {
  const { zipSync } = await vendorImport("fflate.mjs");
  const obj = {};
  for (const f of files) {
    let name = f.name, k = 1;
    while (obj[name]) name = f.name.replace(/(\.\w+)?$/, `-${++k}$1`);
    obj[name] = [f.bytes, { level: /\.(png|jpe?g|webp|pdf|zip)$/i.test(name) ? 0 : 6 }];
  }
  return zipSync(obj);
}

export const PAPER = { A3: [841.89, 1190.55], A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008], Tabloid: [792, 1224] };
export function paperName(w, h) {
  const [a, b] = [Math.min(w, h), Math.max(w, h)];
  for (const [n, [x, y]] of Object.entries(PAPER)) if (Math.abs(a - x) < 3 && Math.abs(b - y) < 3) return n;
  return "Custom";
}
export const ptToMm = (pt) => (pt / 72) * 25.4;
export const mmToPt = (mm) => (mm / 25.4) * 72;

/** Visual page size and a function mapping visual coordinates to page space, honoring /Rotate. */
export function visualFrame(page) {
  const { width: w, height: h } = page.getSize();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const vw = rot % 180 ? h : w, vh = rot % 180 ? w : h;
  const toPage = (vx, vy) => (rot === 90 ? [w - vy, vx] : rot === 180 ? [w - vx, h - vy] : rot === 270 ? [vy, h - vx] : [vx, vy]);
  return { vw, vh, rot, toPage };
}

/** Make text safe for the standard (WinAnsi) fonts; unsupported characters become "?". */
const TRANSLIT = { "→": "->", "←": "<-", "↔": "<->", "⇒": "=>", "≤": "<=", "≥": ">=", "≠": "!=", "≈": "~", "✓": "v", "✔": "v", "✗": "x", "✘": "x", "★": "*", "☆": "*", "•": "•", "‐": "-", "‑": "-", "−": "-", "⁄": "/", "\u00a0": " ", "\u2009": " ", "\u202f": " ", "\u200b": "" };
export function winAnsi(font, text) {
  return [...String(text).replace(/[→←↔⇒≤≥≠≈✓✔✗✘★☆‐‑−⁄\u00a0\u2009\u202f\u200b]/g, (c) => TRANSLIT[c] ?? c).replace(/\p{Extended_Pictographic}\uFE0F?/gu, "")].map((ch) => { try { font.encodeText(ch); return ch; } catch { return "?"; } }).join("");
}

/**
 * Draw a line of text at a named position on the page as the reader sees it.
 * pos: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right" | "center"
 */
export async function stampText(page, text, { font, size = 11, pos = "bottom-center", margin = 28, color, opacity = 1, angle = 0 }) {
  const { degrees, rgb } = await pdfLib();
  const f = visualFrame(page);
  const t = winAnsi(font, text);
  const tw = font.widthOfTextAtSize(t, size);
  let vx, vy;
  if (pos === "center") {
    const a = (angle * Math.PI) / 180;
    vx = f.vw / 2 - (tw / 2) * Math.cos(a) + size * 0.35 * Math.sin(a);
    vy = f.vh / 2 - (tw / 2) * Math.sin(a) - size * 0.35 * Math.cos(a);
  } else {
    const [v, hz] = pos.split("-");
    vx = hz === "left" ? margin : hz === "right" ? f.vw - margin - tw : (f.vw - tw) / 2;
    vy = v === "top" ? f.vh - margin - size * 0.8 : margin;
  }
  const [x, y] = f.toPage(vx, vy);
  page.drawText(t, { x, y, size, font, color: color || rgb(0.1, 0.1, 0.1), opacity, rotate: degrees((angle + f.rot) % 360) });
}

export const hexToRgb = async (hex) => {
  const { rgb } = await pdfLib();
  const n = parseInt(hex.replace("#", ""), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** A small, believable sample PDF so every tool can be tried without a file. */
export async function samplePdf(label = "Sample report", pages = 6, hue = 220) {
  const { PDFDocument, StandardFonts, rgb } = await pdfLib();
  const doc = await PDFDocument.create();
  doc.setTitle(label); doc.setAuthor("LOCALKIT sample"); doc.setSubject("Generated on this device"); doc.setCreator("LOCALKIT");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold), reg = await doc.embedFont(StandardFonts.Helvetica);
  const sections = ["Overview", "Revenue", "Customers", "Product", "Operations", "Next steps", "Appendix A", "Appendix B"];
  const c = (l) => { const h = hue / 360, s = 0.55; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return rgb(f(h + 1 / 3), f(h), f(h - 1 / 3)); };
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawRectangle({ x: 0, y: 761.89, width: 595.28, height: 80, color: c(0.35) });
    page.drawText(label, { x: 48, y: 793, size: 22, font: bold, color: rgb(1, 1, 1) });
    page.drawText(`${sections[i % sections.length]}`, { x: 48, y: 700, size: 30, font: bold, color: c(0.3) });
    page.drawText(String(i + 1), { x: 595.28 / 2 - bold.widthOfTextAtSize(String(i + 1), 220) / 2, y: 330, size: 220, font: bold, color: c(0.88) });
    for (let l = 0; l < 6; l++) page.drawRectangle({ x: 48, y: 640 - l * 22, width: 380 + ((l * 53 + i * 31) % 120), height: 9, color: rgb(0.86, 0.87, 0.9) });
    for (let b = 0; b < 5; b++) { const hgt = 30 + ((b * 37 + i * 19) % 90); page.drawRectangle({ x: 70 + b * 60, y: 170, width: 36, height: hgt, color: c(0.45 + b * 0.06) }); }
    page.drawText(`Page ${i + 1} of ${pages}`, { x: 48, y: 40, size: 10, font: reg, color: rgb(0.45, 0.45, 0.5) });
  }
  return doc.save();
}
