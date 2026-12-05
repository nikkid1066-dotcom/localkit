// Look inside a PDF without changing it: version, security, fonts, images, colour spaces, annotations,
// attachments and what takes up the bytes. Uses pdf-lib's object model; works on encrypted files too.
import { pdfLib } from "./pdf-core.js";
import { encryptionInfo } from "./pdf-crypt.js";
import { esc, bytes as fmtBytes } from "../ui.js";

export async function inspect(bytes) {
  const P = await pdfLib();
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFRawStream, PDFStream, PDFDocument } = P;
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const ctx = doc.context, N = (s) => PDFName.of(s), L = (o) => (o instanceof PDFRef ? ctx.lookup(o) : o);
  const name = (o) => { o = L(o); return o ? String(o).replace(/^\//, "") : ""; };
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  const headerVersion = (head.match(/%PDF-(\d\.\d)/) || [])[1] || "?";
  const catVersion = name(doc.catalog.get(N("Version")));
  const version = catVersion && catVersion > headerVersion ? catVersion : headerVersion;
  const enc = await encryptionInfo(bytes).catch(() => null);
  const res = { size: bytes.length, version, headerVersion, enc, linearized: /\/Linearized\s/.test(head), pages: doc.getPageCount() };

  // Info + XMP
  const info = L(ctx.trailerInfo.Info);
  res.info = {};
  if (info instanceof PDFDict && !enc) for (const k of ["Title", "Author", "Subject", "Creator", "Producer", "CreationDate", "ModDate"]) { const v = L(info.get(N(k))); if (v?.decodeText) try { res.info[k] = v.decodeText(); } catch { /* */ } }
  const meta = L(doc.catalog.get(N("Metadata")));
  if (meta instanceof PDFRawStream && !enc) { try { const xmp = new TextDecoder().decode(P.decodePDFRawStream(meta).decode()); const part = xmp.match(/pdfaid:part(?:>|=")(\d)/), conf = xmp.match(/pdfaid:conformance(?:>|=")(\w)/), ua = xmp.match(/pdfuaid:part(?:>|=")(\d)/); if (part) res.pdfa = `PDF/A-${part[1]}${conf ? conf[1].toLowerCase() : ""}`; if (ua) res.pdfua = `PDF/UA-${ua[1]}`; res.xmp = true; } catch { /* */ } }
  const mark = L(doc.catalog.get(N("MarkInfo")));
  res.tagged = !!(mark instanceof PDFDict && String(L(mark.get(N("Marked")))) === "true") || !!doc.catalog.get(N("StructTreeRoot"));
  res.lang = (() => { const v = L(doc.catalog.get(N("Lang"))); try { return v?.decodeText?.() || ""; } catch { return ""; } })();
  res.outlines = !!L(doc.catalog.get(N("Outlines")));
  const names = L(doc.catalog.get(N("Names")));
  res.javascript = !!(names instanceof PDFDict && names.get(N("JavaScript"))) || /\/JS\s*[(<]|\/S\s*\/JavaScript/.test(new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 4e6))));
  const acro = L(doc.catalog.get(N("AcroForm")));
  const fields = acro instanceof PDFDict ? L(acro.get(N("Fields"))) : null;
  res.formFields = fields instanceof PDFArray ? fields.size() : 0;

  // walk pages: fonts, images, annotations
  const fonts = new Map(), images = new Map(), annots = {}, seenRes = new Set(), pageContent = [];
  const fontInfo = (ref, dict, page) => {
    const key = ref ? ref.toString() : dict;
    if (!fonts.has(key)) {
      const sub = name(dict.get(N("Subtype"))), base = name(dict.get(N("BaseFont"))) || "(unnamed)";
      let fd = L(dict.get(N("FontDescriptor"))), cid = "";
      if (sub === "Type0") { const df = L(L(dict.get(N("DescendantFonts")))?.get?.(0)); if (df instanceof PDFDict) { fd = L(df.get(N("FontDescriptor"))); cid = name(df.get(N("Subtype"))); } }
      let embedded = false, file = "";
      if (fd instanceof PDFDict) for (const k of ["FontFile", "FontFile2", "FontFile3"]) if (fd.get(N(k))) { embedded = true; file = { FontFile: "Type 1", FontFile2: "TrueType", FontFile3: name(L(fd.get(N(k)))?.dict?.get(N("Subtype"))) || "CFF" }[k]; }
      if (sub === "Type3") embedded = true;
      const std14 = /^(Times|Helvetica|Courier|Symbol|ZapfDingbats)/.test(base.replace(/^[A-Z]{6}\+/, ""));
      fonts.set(key, { base: base.replace(/^[A-Z]{6}\+/, ""), subset: /^[A-Z]{6}\+/.test(base), type: sub === "Type0" ? `Type 0 (${cid === "CIDFontType2" ? "TrueType" : "CFF"})` : sub, embedded, file, std14, enc: name(dict.get(N("Encoding"))) || (L(dict.get(N("Encoding"))) ? "custom" : ""), pages: new Set() });
    }
    fonts.get(key).pages.add(page);
  };
  const csName = (cs) => {
    cs = L(cs);
    if (!cs) return "?";
    if (cs instanceof PDFArray) {
      const t = name(cs.get(0));
      if (t === "ICCBased") { const s = L(cs.get(1)); const n = s?.dict ? Number(String(L(s.dict.get(N("N"))))) : 0; return `ICC ${({ 1: "Gray", 3: "RGB", 4: "CMYK" })[n] || n}`; }
      if (t === "Indexed") return `Indexed (${csName(cs.get(1))})`;
      if (t === "Separation") return `Separation (${name(cs.get(1))})`;
      if (t === "DeviceN") return `DeviceN (${L(cs.get(1))?.size?.() || "?"} inks)`;
      return t;
    }
    return name(cs).replace("Device", "Device ");
  };
  const FILTER = { DCTDecode: "JPEG", JPXDecode: "JPEG 2000", FlateDecode: "Flate (lossless)", CCITTFaxDecode: "CCITT fax", JBIG2Decode: "JBIG2", LZWDecode: "LZW", RunLengthDecode: "Run length" };
  const walkRes = (resDict, page) => {
    resDict = L(resDict);
    if (!(resDict instanceof PDFDict)) return;
    const fd = L(resDict.get(N("Font")));
    if (fd instanceof PDFDict) for (const [, v] of fd.entries()) { const d = L(v); if (d instanceof PDFDict) fontInfo(v instanceof PDFRef ? v : null, d, page); }
    const xo = L(resDict.get(N("XObject")));
    if (xo instanceof PDFDict) for (const [, v] of xo.entries()) {
      const s = L(v); if (!(s instanceof PDFStream)) continue;
      const st = name(s.dict.get(N("Subtype"))), key = v.toString();
      if (st === "Image") {
        if (!images.has(key)) { const f = L(s.dict.get(N("Filter"))); const fl = f instanceof PDFArray ? f.asArray().map(name) : [name(f)].filter(Boolean); images.set(key, { w: +String(L(s.dict.get(N("Width")))), h: +String(L(s.dict.get(N("Height")))), cs: s.dict.get(N("ImageMask")) ? "Mask" : csName(s.dict.get(N("ColorSpace"))), bpc: String(L(s.dict.get(N("BitsPerComponent"))) || ""), filter: fl.map((x) => FILTER[x] || x).join(" + ") || "None", bytes: s.contents?.length || 0, pages: new Set() }); }
        images.get(key).pages.add(page);
      } else if (st === "Form" && !seenRes.has(key)) { seenRes.add(key); walkRes(s.dict.get(N("Resources")), page); }
    }
  };
  doc.getPages().forEach((p, i) => {
    walkRes(p.node.Resources(), i + 1);
    const an = L(p.node.get(N("Annots")));
    if (an instanceof PDFArray) for (const a of an.asArray()) { const d = L(a); if (d instanceof PDFDict) { const t = name(d.get(N("Subtype"))) || "?"; annots[t] = (annots[t] || 0) + 1; } }
    const c = L(p.node.get(N("Contents")));
    const arr = c instanceof PDFArray ? c.asArray().map(L) : [c];
    pageContent.push(arr.reduce((s, x) => s + (x?.contents?.length || 0), 0));
  });
  res.fonts = [...fonts.values()].map((f) => ({ ...f, pages: [...f.pages] }));
  res.images = [...images.values()].map((f) => ({ ...f, pages: [...f.pages] }));
  res.annots = annots;
  res.pageContent = pageContent;
  // attachments
  res.attachments = 0;
  const ef = names instanceof PDFDict ? L(names.get(N("EmbeddedFiles"))) : null;
  const countTree = (node) => { node = L(node); if (!(node instanceof PDFDict)) return 0; const nm = L(node.get(N("Names"))); let n = nm instanceof PDFArray ? nm.size() / 2 : 0; const kids = L(node.get(N("Kids"))); if (kids instanceof PDFArray) for (const k of kids.asArray()) n += countTree(k); return n; };
  res.attachments = countTree(ef) + (annots.FileAttachment || 0);

  // size breakdown
  const cat = { Images: 0, Fonts: 0, "Page content": 0, "Vector graphics (forms)": 0, Attachments: 0, Metadata: 0, "Colour profiles": 0, "Structure and other": 0 };
  const fontFiles = new Set(), contentRefs = new Set();
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && name(obj.get(N("Type"))) === "FontDescriptor") for (const k of ["FontFile", "FontFile2", "FontFile3"]) { const r = obj.get(N(k)); if (r) fontFiles.add(r.toString()); }
    if (obj instanceof PDFDict && name(obj.get(N("Type"))) === "Page") { const c = obj.get(N("Contents")); const cc = L(c); if (cc instanceof PDFArray) cc.asArray().forEach((x) => contentRefs.add(x.toString())); else if (c) contentRefs.add(c.toString()); }
    void ref;
  }
  const biggest = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    const sz = obj.sizeInBytes ? obj.sizeInBytes() : 0, k = ref.toString();
    let c = "Structure and other";
    if (obj instanceof PDFStream) {
      const st = name(obj.dict.get(N("Subtype"))), ty = name(obj.dict.get(N("Type")));
      if (st === "Image") c = "Images"; else if (fontFiles.has(k)) c = "Fonts"; else if (contentRefs.has(k)) c = "Page content"; else if (st === "Form") c = "Vector graphics (forms)"; else if (ty === "EmbeddedFile") c = "Attachments"; else if (ty === "Metadata" || st === "XML") c = "Metadata"; else if (obj.dict.get(N("N")) && obj.dict.get(N("Alternate")) !== undefined) c = "Colour profiles"; else if (obj.dict.get(N("N")) && !obj.dict.get(N("Subtype"))) c = "Colour profiles";
      biggest.push({ ref: k, cat: c, bytes: sz, desc: st === "Image" ? `${String(L(obj.dict.get(N("Width"))))}×${String(L(obj.dict.get(N("Height"))))} image` : c === "Fonts" ? "Font file" : c === "Page content" ? "Page drawing instructions" : ty || st || "Stream" });
    }
    cat[c] += sz;
  }
  res.sizeByCat = cat;
  res.biggest = biggest.sort((a, b) => b.bytes - a.bytes).slice(0, 10);
  return res;
}

// ---------- views ----------
const yes = (b, good = true) => `<span class="pill ${b === good ? "ok" : "warn"}">${b ? "Yes" : "No"}</span>`;
const tiles = (items) => `<div class="tiles">${items.map(([l, v]) => `<div class="tile"><b>${esc(String(v))}</b><span>${esc(l)}</span></div>`).join("")}</div>`;
const table = (head, rows) => rows.length ? `<div class="scroll"><table class="grid"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="muted">None found.</p>`;
const pagesList = (p) => (p.length > 8 ? `${p.slice(0, 8).join(", ")} +${p.length - 8}` : p.join(", "));
const secLine = (r) => (r.enc ? `${r.enc.label}${r.enc.needsPassword ? ", needs a password to open" : ", opens without a password (restrictions only)"}` : "None");

export function versionView(r) {
  return tiles([["PDF version", r.version], ["Security", r.enc ? r.enc.label : "None"], ["Tagged for accessibility", r.tagged ? "Yes" : "No"], ["Fast web view", r.linearized ? "Yes" : "No"]]) +
    `<table class="kv"><tr><th>Header version</th><td>${esc(r.headerVersion)}${r.version !== r.headerVersion ? ` (catalog says ${esc(r.version)})` : ""}</td></tr>
    <tr><th>Encryption</th><td>${esc(secLine(r))}</td></tr>
    ${r.enc ? `<tr><th>Allowed</th><td>${Object.entries(r.enc.perms).map(([k, v]) => `${v ? "✓" : "✗"} ${esc({ print: "print", printHigh: "high-quality print", modify: "edit", assemble: "assemble pages", copy: "copy", access: "accessibility", annotate: "comment", fill: "fill forms" }[k])}`).join(" · ")}</td></tr>` : ""}
    <tr><th>Tagged PDF</th><td>${yes(r.tagged)} ${r.lang ? `· language ${esc(r.lang)}` : "· no document language set"}</td></tr>
    <tr><th>Fast web view (linearized)</th><td>${yes(r.linearized)} ${r.linearized ? "" : "<small>The first page can't show until the whole file has downloaded.</small>"}</td></tr>
    <tr><th>PDF/A archive standard</th><td>${esc(r.pdfa || "Not declared")}</td></tr>
    <tr><th>PDF/UA accessibility standard</th><td>${esc(r.pdfua || "Not declared")}</td></tr>
    <tr><th>Made with</th><td>${esc([r.info.Creator, r.info.Producer].filter(Boolean).join(" / ") || "Unknown")}</td></tr>
    <tr><th>Pages</th><td>${r.pages}</td></tr><tr><th>File size</th><td>${fmtBytes(r.size)}</td></tr></table>`;
}
export function fontView(r) {
  const notEmb = r.fonts.filter((f) => !f.embedded && !f.std14).length;
  return tiles([["fonts", r.fonts.length], ["embedded", r.fonts.filter((f) => f.embedded).length], ["standard (built into readers)", r.fonts.filter((f) => !f.embedded && f.std14).length], ["missing (not embedded)", notEmb]]) +
    (notEmb ? `<p class="status bad">${notEmb} font${notEmb === 1 ? " is" : "s are"} not embedded. Other computers will substitute a different font, so the text may look different or reflow.</p>` : r.fonts.length ? `<p class="status ok">Every font that matters is embedded, so the text looks the same everywhere.</p>` : "") +
    table(["Font", "Type", "Embedded", "Subset", "Encoding", "Pages"], r.fonts.map((f) => [`<b>${esc(f.base)}</b>`, esc(f.type + (f.file ? ` · ${f.file}` : "")), f.embedded ? yes(true) : f.std14 ? `<span class="pill">Standard 14</span>` : yes(false), f.subset ? "Yes" : "No", esc(f.enc || "built-in"), pagesList(f.pages)]));
}
export function colorView(r) {
  const by = {}; r.images.forEach((i) => (by[i.cs] = (by[i.cs] || 0) + 1));
  const cmyk = r.images.filter((i) => /CMYK/.test(i.cs)).length;
  return tiles([["images", r.images.length], ["RGB", r.images.filter((i) => /RGB/.test(i.cs)).length], ["CMYK", cmyk], ["Gray", r.images.filter((i) => /Gray/.test(i.cs)).length]]) +
    (cmyk ? `<p class="muted">CMYK images are meant for print. Screens convert them, so colours can look different from the printed result.</p>` : "") +
    `<h3>Images by colour space</h3>` + table(["Colour space", "Images"], Object.entries(by).map(([k, n]) => [esc(k), n])) +
    `<h3>Every image</h3>` + table(["Size (px)", "Colour space", "Bits", "Compression", "Bytes", "Pages"], r.images.map((i) => [`${i.w} × ${i.h}`, esc(i.cs), esc(i.bpc), esc(i.filter), fmtBytes(i.bytes), pagesList(i.pages)])) +
    `<h3>Annotations</h3>` + table(["Type", "Count"], Object.entries(r.annots).map(([k, n]) => [esc(k), n]));
}
export function sizeView(r) {
  const total = Object.values(r.sizeByCat).reduce((a, b) => a + b, 0) || 1;
  const rows = Object.entries(r.sizeByCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top = rows[0];
  const tip = !top ? "" : top[0] === "Images" ? "Images make up most of this file. Compress PDF (image mode) or lower-resolution images will shrink it the most." : top[0] === "Fonts" ? "Fonts make up most of this file. Fonts that are fully embedded instead of subset are often the cause." : top[0] === "Attachments" ? "Attached files make up most of this file. Save them with the attachment extractor and remove them." : "Page drawing instructions and structure make up most of this file. Compress PDF (lossless mode) can pack them tighter.";
  return tiles([["file size", fmtBytes(r.size)], ["pages", r.pages], ["average per page", fmtBytes(r.size / Math.max(1, r.pages))], ["images", r.images.length]]) +
    `<div class="bars">${rows.map(([k, v]) => `<div class="barrow"><span class="bl">${esc(k)}</span><span class="bt"><span style="width:${((v / total) * 100).toFixed(1)}%"></span></span><span class="bv mono">${fmtBytes(v)} · ${((v / total) * 100).toFixed(0)}%</span></div>`).join("")}</div>` +
    `<p>${esc(tip)}</p><h3>Largest objects</h3>` + table(["Object", "What", "Bytes"], r.biggest.map((b) => [`<span class="mono">${esc(b.ref)}</span>`, esc(b.desc), fmtBytes(b.bytes)])) +
    `<h3>Drawing instructions per page</h3>` + table(["Page", "Bytes"], r.pageContent.slice(0, 50).map((b, i) => [i + 1, fmtBytes(b)]));
}
export function structureView(r) {
  return versionView(r) + `<h3>Contents</h3><table class="kv">
    <tr><th>Fonts</th><td>${r.fonts.length} (${r.fonts.filter((f) => f.embedded).length} embedded)</td></tr>
    <tr><th>Images</th><td>${r.images.length}</td></tr>
    <tr><th>Annotations</th><td>${Object.entries(r.annots).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "None"}</td></tr>
    <tr><th>Form fields</th><td>${r.formFields || "None"}</td></tr>
    <tr><th>Attachments</th><td>${r.attachments || "None"}</td></tr>
    <tr><th>Bookmarks</th><td>${r.outlines ? "Yes" : "None"}</td></tr>
    <tr><th>JavaScript</th><td>${r.javascript ? `<span class="pill warn">Present</span> <small>Scripts can run when the file opens in some viewers.</small>` : "None"}</td></tr>
    <tr><th>XMP metadata</th><td>${r.xmp ? "Yes" : "None"}</td></tr>
    ${Object.entries(r.info).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>` +
    `<h3>Fonts</h3>` + fontView(r).replace(/^<div class="tiles">.*?<\/div><\/div>/s, "") + `<h3>Images and colour</h3>` + colorView(r).replace(/^<div class="tiles">.*?<\/div><\/div>/s, "");
}
