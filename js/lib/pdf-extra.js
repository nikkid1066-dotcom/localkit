// The second wave of PDF tools: security, editing, conversion, inspection. Plugged into the workbench in js/tools/pdf.js.
import * as C from "./pdf-core.js";
import * as X from "./pdf-crypt.js";
import * as E from "./pdf-editor.js";
import * as F from "./pdf-flow.js";
import * as I from "./pdf-inspect.js";
import { esc, vendorImport, vendorScript, bytes as fmtBytes } from "../ui.js";

const base = (n) => n.replace(/\.[a-z0-9]+$/i, "");
const pdfOut = (bytes, name, note) => ({ kind: "pdf", bytes, name, note });
const file = (name, bytes, type = "application/pdf") => ({ name, type, size: bytes.length, bytes });
const PERM_FIELDS = X.PERMISSIONS.map((p) => ({ id: "p_" + p.id, label: p.label, type: "checkbox", value: true }));
const permsFrom = (v) => Object.fromEntries(X.PERMISSIONS.map((p) => [p.id, v("p_" + p.id)]));
const PAPERS = Object.keys(C.PAPER);
const today = () => new Date().toISOString().slice(0, 10);

// ---------- samples ----------
async function samplePlain(label = "Quarterly report", pages = 4) { return file("report.pdf", await C.samplePdf(label, pages)); }
async function sampleLocked(owner = false) {
  const doc = await C.openEdit(await C.samplePdf("Payroll summary", 3));
  return file(owner ? "restricted.pdf" : "locked.pdf", await X.encryptDocument(doc, owner ? { userPassword: "", ownerPassword: "owner-secret", perms: { copy: false, modify: false, print: true } } : { userPassword: "1234", ownerPassword: "owner-secret" }));
}
async function canvasPng(w, h, draw, type = "image/png") { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return new Uint8Array(await (await new Promise((r) => c.toBlob(r, type, 0.9))).arrayBuffer()); }
async function richSample() {
  const { PDFDocument, StandardFonts, rgb } = await C.pdfLib();
  const doc = await PDFDocument.load(await C.samplePdf("Product catalog", 3));
  const photo = await doc.embedJpg(await canvasPng(640, 420, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#0ea5e9"); gr.addColorStop(1, "#1e3a8a"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#fde68a"; g.beginPath(); g.arc(w * 0.75, h * 0.3, 60, 0, 7); g.fill(); g.fillStyle = "#065f46"; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.35, h * 0.45); g.lineTo(w * 0.7, h); g.fill(); }, "image/jpeg"));
  const logo = await doc.embedPng(await canvasPng(300, 300, (g, w) => { g.fillStyle = "#f59e0b"; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 6, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "bold 150px sans-serif"; g.textAlign = "center"; g.fillText("L", w / 2, w / 2 + 52); }));
  const [p1, p2] = doc.getPages();
  p1.drawImage(photo, { x: 330, y: 420, width: 220, height: 145 });
  p2.drawImage(logo, { x: 420, y: 470, width: 110, height: 110 });
  const times = await doc.embedFont(StandardFonts.TimesRoman);
  p2.drawText("Printed in Times, a standard font that is not embedded.", { x: 48, y: 120, size: 11, font: times, color: rgb(0.2, 0.2, 0.25) });
  await doc.attach(new TextEncoder().encode("sku,name,price\nLK-1,Offline toolkit,0\nLK-2,Coffee,5\n"), "price-list.csv", { mimeType: "text/csv", description: "Price list", creationDate: new Date(), modificationDate: new Date() });
  await doc.attach(new TextEncoder().encode("Thanks for trying LOCALKIT.\nEverything in this file was made on your device.\n"), "readme.txt", { mimeType: "text/plain", description: "Read me" });
  const form = doc.getForm(); const tf = form.createTextField("customer.name"); tf.setText("Alex Morgan"); tf.addToPage(doc.getPage(2), { x: 48, y: 120, width: 220, height: 22 });
  doc.setTitle("Product catalog"); doc.setAuthor("LOCALKIT sample"); doc.setProducer("LOCALKIT");
  return file("catalog.pdf", await doc.save());
}
async function sampleForm() {
  const { PDFDocument, StandardFonts, rgb } = await C.pdfLib();
  const doc = await PDFDocument.create();
  const p = doc.addPage([595.28, 841.89]), b = await doc.embedFont(StandardFonts.HelveticaBold), r = await doc.embedFont(StandardFonts.Helvetica);
  p.drawRectangle({ x: 0, y: 770, width: 595.28, height: 72, color: rgb(0.12, 0.23, 0.54) });
  p.drawText("Volunteer sign-up form", { x: 48, y: 795, size: 22, font: b, color: rgb(1, 1, 1) });
  const lab = (t, y) => p.drawText(t, { x: 48, y, size: 11, font: r, color: rgb(0.3, 0.3, 0.35) });
  const form = doc.getForm();
  lab("Full name", 720); const n = form.createTextField("name"); n.addToPage(p, { x: 48, y: 690, width: 300, height: 24 });
  lab("Email", 660); const e = form.createTextField("email"); e.addToPage(p, { x: 48, y: 630, width: 300, height: 24 });
  lab("Preferred day", 600); const d = form.createDropdown("day"); d.addOptions(["Saturday", "Sunday", "Either"]); d.addToPage(p, { x: 48, y: 570, width: 160, height: 24 });
  const c = form.createCheckBox("agree"); c.addToPage(p, { x: 48, y: 520, width: 16, height: 16 });
  p.drawText("I agree to the volunteer guidelines", { x: 72, y: 523, size: 11, font: r });
  p.drawText("Signature", { x: 48, y: 430, size: 11, font: r, color: rgb(0.3, 0.3, 0.35) });
  p.drawLine({ start: { x: 48, y: 380 }, end: { x: 300, y: 380 }, thickness: 0.8, color: rgb(0.5, 0.5, 0.55) });
  p.drawText("Date", { x: 340, y: 430, size: 11, font: r, color: rgb(0.3, 0.3, 0.35) });
  p.drawLine({ start: { x: 340, y: 380 }, end: { x: 540, y: 380 }, thickness: 0.8, color: rgb(0.5, 0.5, 0.55) });
  p.drawText("Contact: Dana Rivers, 555-0142, dana.rivers@example.org. Account 4417 1234 5678 9113.", { x: 48, y: 300, size: 10, font: r, color: rgb(0.2, 0.2, 0.25) });
  doc.setTitle("Volunteer sign-up form");
  return file("sign-up-form.pdf", await doc.save());
}
async function sampleChanged() {
  const a = await C.samplePdf("Contract draft", 4);
  const doc = await C.openEdit(a);
  const { StandardFonts, rgb } = await C.pdfLib();
  const f = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.getPage(1).drawRectangle({ x: 48, y: 560, width: 300, height: 40, color: rgb(1, 0.9, 0.5) });
  doc.getPage(1).drawText("Payment due in 14 days", { x: 56, y: 574, size: 14, font: f });
  doc.getPage(3).drawText("Signed", { x: 400, y: 120, size: 18, font: f, color: rgb(0.1, 0.4, 0.2) });
  return [file("contract-v1.pdf", a), file("contract-v2.pdf", await doc.save())];
}

// ---------- extractors ----------
async function pageImages(view, count, { minSize = 16 } = {}) {
  const pj = await C.pdfjs(), OPS = pj.OPS, out = [], seen = new Set();
  for (let i = 1; i <= count; i++) {
    const pg = await view.getPage(i), ops = await pg.getOperatorList();
    for (let k = 0; k < ops.fnArray.length; k++) {
      const fn = ops.fnArray[k];
      if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject && fn !== OPS.paintImageXObjectRepeat) continue;
      let img;
      if (fn === OPS.paintInlineImageXObject) img = ops.argsArray[k][0];
      else { const id = ops.argsArray[k][0]; if (seen.has(id)) continue; seen.add(id); img = await new Promise((res) => { const objs = id.startsWith("g_") ? pg.commonObjs : pg.objs; try { objs.get(id, res); } catch { res(null); } setTimeout(() => res(null), 4000); }); }
      if (!img || img.width < minSize || img.height < minSize) continue;
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d");
      if (img.bitmap) g.drawImage(img.bitmap, 0, 0);
      else if (img.data) {
        const id = g.createImageData(img.width, img.height), d = id.data, s = img.data;
        if (img.kind === 3 || s.length === img.width * img.height * 4) d.set(s.subarray(0, d.length));
        else if (img.kind === 2 || s.length === img.width * img.height * 3) for (let p = 0, q = 0; p < d.length; p += 4, q += 3) { d[p] = s[q]; d[p + 1] = s[q + 1]; d[p + 2] = s[q + 2]; d[p + 3] = 255; }
        else if (img.kind === 1) { const rowBytes = (img.width + 7) >> 3; for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const bit = (s[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1, p = (y * img.width + x) * 4, v = bit ? 255 : 0; d[p] = d[p + 1] = d[p + 2] = v; d[p + 3] = 255; } }
        else continue;
        g.putImageData(id, 0, 0);
      } else continue;
      out.push({ page: i, canvas: c });
    }
    pg.cleanup();
  }
  return out;
}
async function textToHtml(view, count, title) {
  const parts = [];
  const sizes = [];
  const pagesTxt = [];
  for (let i = 1; i <= count; i++) {
    const tc = await (await view.getPage(i)).getTextContent();
    const lines = []; let cur = null;
    for (const it of tc.items) {
      if (!it.str && !it.hasEOL) continue;
      const y = it.transform[5], h = Math.round(Math.hypot(it.transform[2], it.transform[3]) || it.height || 10);
      if (!cur || Math.abs(cur.y - y) > h * 0.5) { cur = { y, h, text: "", gap: cur ? cur.y - y : 0 }; lines.push(cur); }
      cur.text += it.str; cur.h = Math.max(cur.h, h);
      if (it.hasEOL) cur = null;
    }
    lines.forEach((l) => l.text.trim() && sizes.push(l.h));
    pagesTxt.push(lines);
  }
  sizes.sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] || 11;
  pagesTxt.forEach((lines, i) => {
    parts.push(`<section id="page-${i + 1}">`);
    let para = [];
    const flush = () => { if (para.length) parts.push(`  <p>${esc(para.join(" ").replace(/\s+/g, " ").trim())}</p>`); para = []; };
    let prev = null;
    for (const l of lines) {
      const t = l.text.trim(); if (!t) { flush(); continue; }
      if (l.h >= body * 1.6) { flush(); parts.push(`  <h1>${esc(t)}</h1>`); }
      else if (l.h >= body * 1.25) { flush(); parts.push(`  <h2>${esc(t)}</h2>`); }
      else { if (prev && Math.abs(prev.y - l.y) > prev.h * 1.9) flush(); para.push(t); }
      prev = l;
    }
    flush();
    parts.push(`</section>`);
  });
  const html = `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(title)}</title>\n<style>body{font:17px/1.6 system-ui,sans-serif;max-width:46em;margin:2em auto;padding:0 1em;color:#1f2328}section{border-bottom:1px solid #ddd;padding-bottom:1em}h1,h2{line-height:1.2}</style>\n</head>\n<body>\n${parts.join("\n")}\n</body>\n</html>\n`;
  return { html, sections: parts.join("\n") };
}

// ---------- compress ----------
async function compress(bytes, v, view, count) {
  const P = await C.pdfLib();
  if (v("mode") === "images") {
    const out = await P.PDFDocument.create();
    for (let i = 1; i <= count; i++) {
      const pg = await view.getPage(i), vp = pg.getViewport({ scale: 1 });
      const cv = await C.renderPage(view, i, { scale: +v("dpi") / 72 });
      const jpg = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, "image/jpeg", v("q") / 100))).arrayBuffer());
      const img = await out.embedJpg(jpg);
      out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    }
    return out.save({ useObjectStreams: true });
  }
  const { deflateSync } = await vendorImport("fflate.mjs");
  const doc = await C.openEdit(bytes), ctx = doc.context, N = (s) => P.PDFName.of(s);
  if (v("meta")) { ["Title", "Author", "Subject", "Keywords", "Creator", "Producer"].forEach((k) => doc["set" + k]?.(k === "Keywords" ? [] : "")); doc.catalog.delete(N("Metadata")); }
  // squeeze uncompressed streams; drop page thumbnails and unused piece info
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof P.PDFRawStream && !obj.dict.get(N("Filter")) && obj.contents.length > 64) {
      const z = deflateSync(obj.contents, { level: 9 });
      if (z.length < obj.contents.length) { const d = obj.dict.clone(ctx); d.set(N("Filter"), N("FlateDecode")); d.delete(N("DecodeParms")); ctx.assign(ref, P.PDFRawStream.of(d, z)); }
    }
  }
  for (const p of doc.getPages()) { p.node.delete(N("Thumb")); p.node.delete(N("PieceInfo")); }
  doc.catalog.delete(N("PieceInfo"));
  return doc.save({ useObjectStreams: true });
}

// ---------- booklet ----------
async function booklet(bytes, v) {
  const { PDFDocument } = await C.pdfLib();
  const src = await C.openEdit(bytes), out = await PDFDocument.create();
  const emb = await out.embedPdf(src, src.getPageIndices());
  const n = emb.length, total = Math.ceil(n / 4) * 4;
  let [W, H] = C.PAPER[v("size")]; if (H > W) [W, H] = [H, W]; // landscape sheet
  const order = [];
  for (let s = 0; s < total / 4; s++) { order.push([total - 1 - 2 * s, 2 * s]); order.push([2 * s + 1, total - 2 - 2 * s]); }
  const gut = C.mmToPt(v("gutter"));
  for (const side of order) {
    const pg = out.addPage([W, H]);
    const pair = v("rtl") ? [side[1], side[0]] : side;
    pair.forEach((idx, k) => {
      const e = emb[idx]; if (!e) return;
      const cw = W / 2 - gut / 2, s = Math.min(cw / e.width, H / e.height), w = e.width * s, h = e.height * s;
      const x = k === 0 ? W / 2 - gut / 2 - w : W / 2 + gut / 2;
      pg.drawPage(e, { x, y: (H - h) / 2, width: w, height: h });
    });
  }
  return { bytes: await out.save(), note: `${order.length / 2} sheet${order.length === 2 ? "" : "s"} · ${total - n} blank page${total - n === 1 ? "" : "s"} added · print double-sided, flip on the short edge, fold in half` };
}

// ---------- tools ----------
const editorTool = (tools, extra = {}) => ({
  files: "one", action: extra.action || "Save PDF", hint: extra.hint, sample: extra.sample,
  panel: (ctx) => E.editorPanel(ctx, { tools, ...extra }),
  run: async ({ files, view, panel }) => { if (!panel) throw new Error("Open a PDF first"); const r = await E.applyEdits(files[0].bytes, view, panel); return pdfOut(r.bytes, `${base(files[0].name)}-${extra.suffix || "edited"}.pdf`, r.note); },
});
const inspector = (view) => ({ files: "one", sample: richSample, info: async ({ out, files }) => { const r = await I.inspect(files[0].bytes); out.innerHTML = view(r); } });

export const EXTRA = {
  // security
  "protect-pdf": { files: "one", action: "Protect PDF", hint: "Uses AES-256, the strongest PDF encryption. Keep the password safe: it can't be recovered.",
    fields: [{ id: "pw", label: "Password to open", type: "password", value: "" }, { id: "pw2", label: "Repeat password", type: "password", value: "" }, { id: "owner", label: "Owner password (optional, for changing permissions)", type: "password", value: "" }, ...PERM_FIELDS],
    run: async ({ files, v }) => {
      if (!v("pw")) throw new Error("Choose a password"); if (v("pw") !== v("pw2")) throw new Error("The passwords don't match");
      const { doc } = await X.openDecrypted(files[0].bytes, "");
      return { ...pdfOut(await X.encryptDocument(doc, { userPassword: v("pw"), ownerPassword: v("owner") || v("pw"), perms: permsFrom(v) }), `${base(files[0].name)}-protected.pdf`, "AES-256 · needs the password to open"), viewPw: v("pw") };
    } },
  "unlock-pdf": { files: "one", pw: true, samplePw: "1234", action: "Remove password", sample: () => Promise.all([sampleLocked(false)]), hint: "The sample is locked with the password 1234, already filled in. Only unlock files you own or have permission to change.",
    info: async ({ out, files }) => { const e = await X.encryptionInfo(files[0].bytes).catch(() => null); out.innerHTML = e ? `<table class="kv"><tr><th>Protection</th><td>${esc(e.label)}</td></tr><tr><th>Password to open</th><td>${e.needsPassword ? "Yes" : "No, restrictions only"}</td></tr><tr><th>Currently allowed</th><td>${Object.entries(e.perms).filter(([, x]) => x).map(([k]) => esc(k)).join(", ") || "nothing"}</td></tr></table>` : `<p class="muted">This PDF has no password or restrictions.</p>`; },
    run: async ({ files, pw }) => { const { doc, info } = await X.openDecrypted(files[0].bytes, pw || ""); return pdfOut(await doc.save({ useObjectStreams: true }), `${base(files[0].name)}-unlocked.pdf`, info ? `Removed ${info.label} protection and all restrictions` : "This file had no protection"); } },
  "change-pdf-password": { files: "one", pw: true, samplePw: "1234", action: "Change password", sample: () => Promise.all([sampleLocked(false)]), hint: "Open the file with its current password (the sample's is 1234), then choose a new one.",
    fields: [{ id: "pw", label: "New password to open (blank = none)", type: "password", value: "" }, { id: "pw2", label: "Repeat new password", type: "password", value: "" }, { id: "owner", label: "New owner password", type: "password", value: "" }, { id: "keep", label: "Keep the current permissions", type: "checkbox", value: true }],
    run: async ({ files, pw, v }) => {
      if (v("pw") !== v("pw2")) throw new Error("The new passwords don't match");
      const { doc, info } = await X.openDecrypted(files[0].bytes, pw || "");
      if (!v("pw") && !v("owner")) throw new Error("Enter a new password or owner password");
      return { ...pdfOut(await X.encryptDocument(doc, { userPassword: v("pw"), ownerPassword: v("owner") || v("pw"), perms: v("keep") && info ? info.perms : {} }), `${base(files[0].name)}-new-password.pdf`, v("pw") ? "AES-256 · needs the new password to open" : "AES-256 · opens without a password"), viewPw: v("pw") };
    } },
  "restrict-pdf-permissions": { files: "one", action: "Apply restrictions", hint: "Anyone can open the file; the owner password is needed to lift the restrictions. Some apps ignore restrictions, so don't rely on them for secrets.",
    fields: [{ id: "owner", label: "Owner password", type: "password", value: "" }, ...PERM_FIELDS.map((f) => ({ ...f, value: f.id === "p_print" || f.id === "p_printHigh" || f.id === "p_access" }))],
    run: async ({ files, v }) => { if (!v("owner")) throw new Error("Choose an owner password"); const { doc } = await X.openDecrypted(files[0].bytes, ""); const perms = permsFrom(v); return pdfOut(await X.encryptDocument(doc, { userPassword: "", ownerPassword: v("owner"), perms }), `${base(files[0].name)}-restricted.pdf`, `Allowed: ${X.PERMISSIONS.filter((p) => perms[p.id]).map((p) => p.label.toLowerCase()).join(", ") || "nothing"}`); } },

  // editing
  "sign-pdf": editorTool(["signature", "text", "date", "check", "select"], { start: "signature", sample: () => Promise.all([sampleForm()]), action: "Save signed PDF", suffix: "signed", hint: "Create your signature once, then click to place it. Add your name and the date the same way. This is a visual signature, not a certificate-based digital signature." }),
  "pdf-editor": editorTool(["select", "text", "image", "signature", "whiteout", "rect", "highlight", "ink", "redact"], { start: "text", forms: true, sample: () => Promise.all([sampleForm()]), hint: "Pick a tool, then click or drag on the page. Fill any form fields below the page." }),
  "pdf-annotator": editorTool(["highlight", "underline", "strike", "ink", "note", "rect", "text", "select"], { start: "highlight", suffix: "annotated", hint: "Highlights and drawings are added to the page. Comments become real PDF notes that other apps can show." }),
  "pdf-studio": editorTool(["select", "text", "highlight", "ink", "note", "signature", "image", "rect", "whiteout", "check", "cross", "date", "redact"], { start: "select", pageOps: true, forms: true, sample: () => Promise.all([sampleForm()]), hint: "All the editing tools plus page rotate and delete. Use Page Organizer for bigger reshuffles." }),
  "redact-pdf-secure": editorTool(["redact", "select"], { start: "redact", search: true, sample: () => Promise.all([sampleForm()]), action: "Redact and save", suffix: "redacted", hint: "Drag boxes over anything sensitive, or find text below. Pages with redactions are rebuilt as images, so the covered text can't be copied or recovered." }),

  // page geometry
  "crop-pdf": { files: "one", action: "Crop pages", panel: (ctx) => E.cropPanel(ctx),
    fields: [{ id: "each", label: "Detect white space separately for each page", type: "checkbox", value: false }],
    run: async ({ files, view, panel, v }) => { const doc = await C.openEdit(files[0].bytes); await E.applyCrop(doc, view, async (i) => (v("each") ? E.detectMargins(view, i + 1) : panel.m)); return pdfOut(await doc.save({ useObjectStreams: true }), `${base(files[0].name)}-cropped.pdf`); } },
  "pdf-booklet-maker": { files: "one", grid: "preview", action: "Make booklet", sample: async () => [file("story.pdf", await C.samplePdf("Short story", 8))],
    fields: [{ id: "size", label: "Sheet", type: "select", value: "A4", options: PAPERS }, { id: "gutter", label: "Gap at the fold (mm)", type: "number", value: 0, min: 0, max: 30 }, { id: "rtl", label: "Right-to-left binding", type: "checkbox", value: false }],
    run: async ({ files, v }) => { const r = await booklet(files[0].bytes, v); return pdfOut(r.bytes, `${base(files[0].name)}-booklet.pdf`, r.note); } },
  "compress-pdf": { files: "one", grid: "preview", action: "Compress PDF", hint: "Lossless keeps everything sharp and selectable. Image mode turns each page into a picture: smallest for scans, but text can no longer be selected.",
    fields: [{ id: "mode", label: "Mode", type: "select", value: "lossless", options: [["lossless", "Lossless (repack)"], ["images", "Strong (pages as images)"]] }, { id: "dpi", label: "Image mode resolution (DPI)", type: "select", value: "120", options: [["72", "72 (smallest)"], ["100", "100"], ["120", "120"], ["150", "150 (sharp)"], ["200", "200"]] }, { id: "q", label: "Image mode quality", type: "number", value: 70, min: 20, max: 95 }, { id: "meta", label: "Also remove metadata", type: "checkbox", value: false }],
    run: async ({ files, v, view, count }) => {
      const before = files[0].bytes.length, out = await compress(files[0].bytes, v, view, count), pct = ((1 - out.length / before) * 100);
      return pdfOut(out, `${base(files[0].name)}-compressed.pdf`, pct > 0.5 ? `${fmtBytes(before)} → ${fmtBytes(out.length)} (${pct.toFixed(0)}% smaller)` : `No saving: ${fmtBytes(before)} → ${fmtBytes(out.length)}. This file is already compact${v("mode") === "lossless" ? "; try Strong mode" : ""}`);
    } },
  "pdf-screenshot": { files: "one", action: "Capture PNG", panel: (ctx) => E.regionPanel(ctx),
    fields: [{ id: "dpi", label: "Resolution (DPI)", type: "select", value: "200", options: [["96", "96 (screen)"], ["150", "150"], ["200", "200 (crisp)"], ["300", "300 (print)"], ["600", "600"]] }, { id: "bg", label: "Transparent background where the page is white", type: "checkbox", value: false }],
    run: async ({ files, view, panel, v }) => {
      const S = +v("dpi") / 72, full = await C.renderPage(view, panel.page, { scale: S });
      const r = panel.r || { x: 0, y: 0, w: full.width / S, h: full.height / S };
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(r.w * S)); c.height = Math.max(1, Math.round(r.h * S));
      const g = c.getContext("2d"); g.drawImage(full, -r.x * S, -r.y * S);
      if (v("bg")) { const d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) if (d.data[i] > 248 && d.data[i + 1] > 248 && d.data[i + 2] > 248) d.data[i + 3] = 0; g.putImageData(d, 0, 0); }
      const png = new Uint8Array(await (await new Promise((res) => c.toBlob(res, "image/png"))).arrayBuffer());
      return { kind: "many", files: [{ name: `${base(files[0].name)}-p${panel.page}-${c.width}x${c.height}.png`, bytes: png, preview: c }], note: `${c.width} × ${c.height} px` };
    } },
  "pdf-presentation-mode": { files: "one", sample: async () => [file("slides.pdf", await C.samplePdf("Team update", 6))], panel: (ctx) => E.presentPanel(ctx) },
  "compare-pdfs": { files: "two", sample: sampleChanged, hint: "First file: the original. Second file: the new version.", panel: (ctx) => E.comparePanel(ctx) },

  // extract
  "extract-pdf-images": { files: "one", action: "Extract images", sample: richSample,
    fields: [{ id: "fmt", label: "Save as", type: "select", value: "image/png", options: [["image/png", "PNG (lossless)"], ["image/jpeg", "JPEG (smaller)"]] }, { id: "min", label: "Skip images smaller than (px)", type: "number", value: 32, min: 1 }],
    run: async ({ files, view, count, v }) => {
      const imgs = await pageImages(view, count, { minSize: v("min") });
      if (!imgs.length) throw new Error("No images found. Text and vector drawings aren't images; use PDF to Images to render whole pages.");
      const ext = v("fmt") === "image/png" ? "png" : "jpg", per = {};
      const outs = [];
      for (const im of imgs) { per[im.page] = (per[im.page] || 0) + 1; const b = new Uint8Array(await (await new Promise((r) => im.canvas.toBlob(r, v("fmt"), 0.92))).arrayBuffer()); outs.push({ name: `${base(files[0].name)}-p${im.page}-${per[im.page]}.${ext}`, bytes: b, preview: im.canvas }); }
      return { kind: "many", files: outs, zipName: `${base(files[0].name)}-images.zip` };
    } },
  "pdf-attachment-extractor": { files: "one", action: "Save attachments", sample: richSample,
    info: async ({ out, view, count }) => { const list = await attachments(view, count); out.innerHTML = list.length ? `<table class="grid"><thead><tr><th>File</th><th>Size</th><th>Where</th></tr></thead><tbody>${list.map((a) => `<tr><td>${esc(a.name)}</td><td>${fmtBytes(a.bytes.length)}</td><td>${esc(a.where)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">This PDF has no attached files.</p>`; },
    run: async ({ files, view, count }) => { const list = await attachments(view, count); if (!list.length) throw new Error("This PDF has no attached files"); return { kind: "many", files: list, zipName: `${base(files[0].name)}-attachments.zip` }; } },
  "pdf-to-html": { files: "one", action: "Convert to HTML",
    run: async ({ files, view, count }) => { const { html, sections } = await textToHtml(view, count, base(files[0].name)); if (!/<p>|<h[12]>/.test(sections)) throw new Error("No text layer found. This looks like a scanned PDF."); return { kind: "text", text: html, name: `${base(files[0].name)}.html`, type: "text/html", preview: sections, note: "Headings are guessed from text size" }; } },

  // inspectors
  "pdf-size-analyzer": inspector(I.sizeView),
  "pdf-structure-inspector": inspector(I.structureView),
  "pdf-version-checker": inspector(I.versionView),
  "pdf-font-inspector": inspector(I.fontView),
  "pdf-color-space-inspector": inspector(I.colorView),

  // conversions into PDF
  "markdown-to-pdf": { files: "none", action: "Create PDF", textFile: { accept: ".md,.markdown,.txt,text/markdown,text/plain", label: "Open a .md file…" },
    fields: [{ id: "text", label: "Markdown", type: "textarea", value: `# Trip plan: Lisbon\n\nA **four-day** city break in *spring*, booked on ${today()}.\n\n## Days\n\n1. Alfama walk and castle\n2. Belém: tower, monastery, pastries\n3. Day trip to Sintra\n4. LX Factory and the river\n\n## Packing\n\n- [x] Passport\n- [ ] Comfortable shoes\n- [ ] Rain jacket\n\n> Trams fill up by 10 am, so start early.\n\n| Day | Budget |\n|-----|-------:|\n| 1 | €60 |\n| 2 | €45 |\n| 3 | €70 |\n\n\`\`\`\nFlight TP1351 · 09:40 → 11:15\n\`\`\`\n\nMore ideas: [visitlisboa.com](https://www.visitlisboa.com)\n` }, { id: "paper", label: "Paper", type: "select", value: "A4", options: PAPERS }, { id: "family", label: "Font", type: "select", value: "sans", options: [["sans", "Sans (Helvetica)"], ["serif", "Serif (Times)"]] }, { id: "size", label: "Text size", type: "number", value: 11, min: 7, max: 18 }, { id: "margin", label: "Margin (mm)", type: "number", value: 20, min: 5, max: 50 }],
    run: async ({ v }) => { const blocks = await F.markdownToBlocks(v("text")); const doc = await F.blocksToPdf(blocks, { paper: v("paper"), family: v("family"), size: v("size"), margin: v("margin"), title: F.firstTitle(blocks) }); return pdfOut(await doc.save(), `${(F.firstTitle(blocks) || "document").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "document"}.pdf`, "Text stays selectable · characters outside Western European fonts show as ?"); } },
  "html-to-pdf": { files: "none", action: "Create PDF", textFile: { accept: ".html,.htm,text/html", label: "Open an .html file…" }, hint: "Scripts and remote content are removed first. Layout follows headings, paragraphs, lists, tables and images, not CSS.",
    fields: [{ id: "text", label: "HTML", type: "textarea", value: `<h1>Invoice INV-2041</h1>\n<p>Billed to <strong>Northwind Studio</strong>, 12 Harbour Street, Bristol.</p>\n<table>\n  <tr><th>Item</th><th>Qty</th><th>Price</th></tr>\n  <tr><td>Design review</td><td>2</td><td>£180.00</td></tr>\n  <tr><td>PDF toolkit setup</td><td>1</td><td>£95.00</td></tr>\n  <tr><td><b>Total</b></td><td></td><td><b>£455.00</b></td></tr>\n</table>\n<p>Please pay within <em>14 days</em>. Thank you!</p>\n<script>alert('removed')</script>` }, { id: "paper", label: "Paper", type: "select", value: "A4", options: PAPERS }, { id: "family", label: "Font", type: "select", value: "sans", options: [["sans", "Sans (Helvetica)"], ["serif", "Serif (Times)"]] }, { id: "size", label: "Text size", type: "number", value: 11, min: 7, max: 18 }, { id: "margin", label: "Margin (mm)", type: "number", value: 20, min: 5, max: 50 }],
    run: async ({ v }) => { const blocks = await F.htmlStringToBlocks(v("text")); if (!blocks.length) throw new Error("Nothing to print. Paste some HTML first."); const doc = await F.blocksToPdf(blocks, { paper: v("paper"), family: v("family"), size: v("size"), margin: v("margin"), title: F.firstTitle(blocks) }); return pdfOut(await doc.save(), "page.pdf"); } },
  "word-to-pdf": { files: "doc", accept: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document", exts: "docx", dropLabel: "Drop a Word document (.docx) or choose one", sampleLabel: "Try with a sample .docx", action: "Convert to PDF", hint: "Headings, paragraphs, bold and italic, lists, tables and pictures are kept. Exact fonts and page layout are not. Old .doc files need saving as .docx first.",
    sample: async () => [file("proposal.docx", await F.sampleDocx(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")],
    fields: [{ id: "paper", label: "Paper", type: "select", value: "A4", options: PAPERS }, { id: "family", label: "Font", type: "select", value: "serif", options: [["sans", "Sans (Helvetica)"], ["serif", "Serif (Times)"]] }, { id: "size", label: "Text size", type: "number", value: 11, min: 7, max: 18 }],
    run: async ({ files, v }) => {
      await vendorScript("mammoth.browser.min.js");
      const r = await window.mammoth.convertToHtml({ arrayBuffer: files[0].bytes.slice().buffer });
      const blocks = await F.htmlStringToBlocks(r.value);
      const doc = await F.blocksToPdf(blocks, { paper: v("paper"), family: v("family"), size: v("size"), title: F.firstTitle(blocks) || base(files[0].name) });
      return pdfOut(await doc.save(), `${base(files[0].name)}.pdf`, r.messages.length ? `${r.messages.length} formatting note${r.messages.length === 1 ? "" : "s"} from the converter` : "Text stays selectable");
    } },
  "powerpoint-to-pdf": { files: "doc", accept: ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation", exts: "pptx", dropLabel: "Drop a PowerPoint file (.pptx) or choose one", sampleLabel: "Try with a sample .pptx", action: "Convert to PDF", hint: "One slide per page with text, shapes, pictures and tables. Charts, SmartArt, animations and custom fonts are simplified.",
    sample: async () => [file("review.pptx", await F.samplePptx(), "application/vnd.openxmlformats-officedocument.presentationml.presentation")],
    run: async ({ files }) => { const r = await F.pptxToPdf(files[0].bytes); if (!r.slides) throw new Error("No slides found"); return pdfOut(await r.doc.save(), `${base(files[0].name)}.pdf`, `${r.slides} slide${r.slides === 1 ? "" : "s"}${r.skippedImages ? ` · ${r.skippedImages} picture${r.skippedImages === 1 ? "" : "s"} in formats PDF can't hold were skipped` : ""}`); } },
};

async function attachments(view, count) {
  const out = [];
  const att = (await view.getAttachments()) || {};
  for (const a of Object.values(att)) if (a?.content) out.push({ name: a.filename || "attachment", bytes: a.content, where: "Attached to the document" });
  for (let i = 1; i <= count; i++) for (const an of await (await view.getPage(i)).getAnnotations()) if (an.subtype === "FileAttachment" && an.file?.content) out.push({ name: an.file.filename || "attachment", bytes: an.file.content, where: `Pinned on page ${i}` });
  return out;
}
