// PDF tools workbench. One shared UI: pick files → (pick/arrange pages) → set options → create → preview + download.
// Engine: js/lib/pdf-core.js (pdf-lib for editing, PDF.js for rendering and text).
import { html, esc, copy, download, bytes as fmtBytes, controls, dropzone, toast } from "../ui.js";
import * as C from "../lib/pdf-core.js";
import { EXTRA } from "../lib/pdf-extra.js";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const POS = [["bottom-center", "Bottom center"], ["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["top-center", "Top center"], ["top-right", "Top right"], ["top-left", "Top left"]];
const base = (name) => name.replace(/\.pdf$/i, "");
const pdfOut = (bytes, name) => ({ kind: "pdf", bytes, name });

// Helpers used by stamping tools
async function stampAll(files, fn) {
  const { StandardFonts } = await C.pdfLib();
  const doc = await C.openEdit(files[0].bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) await fn(pages[i], i, pages.length, { font, bold, doc });
  return doc;
}
const rangeFilter = (v, total) => (v("which") && v("which").trim() ? new Set(C.parseRanges(v("which"), total)) : null);

// ---------- tool definitions ----------
// files: "one" | "many" | "two" | "images" | "none"; grid: null | "select" | "order" | "rotate" | "organize" | "preview"
const TOOLS = {
  "merge-pdf": { files: "many", min: 2, sample: 3, action: "Merge PDFs", hint: "Drag files to set the order. Every page of every file is kept.",
    run: async ({ files }) => { const { PDFDocument } = await C.pdfLib(); const out = await PDFDocument.create(); for (const f of files) { const src = await C.openEdit(f.bytes); for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p); } return pdfOut(await C.saveBytes(out), "merged.pdf"); } },
  "merge-front-and-back-scans": { files: "two", sample: 2, action: "Interleave pages", hint: "First file: front sides. Second file: back sides.",
    fields: [{ id: "rev", label: "Back sides were scanned in reverse order", type: "checkbox", value: true }],
    run: async ({ files, v }) => {
      const { PDFDocument } = await C.pdfLib();
      const [a, b] = await Promise.all(files.slice(0, 2).map((f) => C.openEdit(f.bytes)));
      const out = await PDFDocument.create();
      const fa = await out.copyPages(a, a.getPageIndices()), fb = await out.copyPages(b, b.getPageIndices());
      if (v("rev")) fb.reverse();
      for (let i = 0; i < Math.max(fa.length, fb.length); i++) { if (fa[i]) out.addPage(fa[i]); if (fb[i]) out.addPage(fb[i]); }
      return pdfOut(await C.saveBytes(out), "interleaved.pdf");
    } },
  "split-pdf": { files: "one", grid: "preview", action: "Split PDF",
    fields: [{ id: "mode", label: "Split", type: "select", value: "ranges", options: [["ranges", "By ranges"], ["each", "Every page"], ["n", "Every N pages"]] }, { id: "ranges", label: "Ranges (each becomes a file)", value: "1-2, 3-4, 5-" }, { id: "n", label: "N", type: "number", value: 2, min: 1 }],
    run: async ({ files, v, count }) => {
      const src = await C.openEdit(files[0].bytes);
      const groups = v("mode") === "each" ? Array.from({ length: count }, (_, i) => [i]) : v("mode") === "n" ? Array.from({ length: Math.ceil(count / Math.max(1, v("n"))) }, (_, k) => Array.from({ length: Math.min(v("n"), count - k * v("n")) }, (_, j) => k * v("n") + j)) : C.parseGroups(v("ranges"), count);
      const outs = [];
      for (const g of groups) { const d = await C.pickPages(src, g); outs.push({ name: `${base(files[0].name)}_p${g[0] + 1}${g.length > 1 ? "-" + (g.at(-1) + 1) : ""}.pdf`, bytes: await C.saveBytes(d) }); }
      return { kind: "many", files: outs, zipName: `${base(files[0].name)}-split.zip` };
    } },
  "extract-pages": { files: "one", grid: "select", action: "Extract selected pages", hint: "Click pages to select them, or type ranges.", ranges: true,
    run: async ({ files, sel }) => { if (!sel.length) throw new Error("Select at least one page"); const d = await C.pickPages(await C.openEdit(files[0].bytes), sel); return pdfOut(await C.saveBytes(d), `${base(files[0].name)}-extract.pdf`); } },
  "extract-odd-or-even-pages": { files: "one", grid: "preview", action: "Extract pages",
    fields: [{ id: "which", label: "Keep", type: "select", value: "odd", options: [["odd", "Odd pages (1, 3, 5…)"], ["even", "Even pages (2, 4, 6…)"]] }],
    run: async ({ files, v, count }) => { const idx = Array.from({ length: count }, (_, i) => i).filter((i) => (v("which") === "odd" ? i % 2 === 0 : i % 2 === 1)); if (!idx.length) throw new Error("No pages match"); return pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), idx)), `${base(files[0].name)}-${v("which")}.pdf`); } },
  "delete-pages": { files: "one", grid: "select", action: "Delete selected pages", hint: "Click the pages you want to remove.", ranges: true, danger: true,
    run: async ({ files, sel, count }) => { const del = new Set(sel); const keep = Array.from({ length: count }, (_, i) => i).filter((i) => !del.has(i)); if (!del.size) throw new Error("Select pages to delete"); if (!keep.length) throw new Error("You can't delete every page"); return pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), keep)), `${base(files[0].name)}-edited.pdf`); } },
  "remove-pages-by-range": { files: "one", grid: "preview", action: "Remove pages",
    fields: [{ id: "r", label: "Pages to remove", value: "2-3, 5" }],
    run: async ({ files, v, count }) => { const del = new Set(C.parseRanges(v("r"), count)); const keep = Array.from({ length: count }, (_, i) => i).filter((i) => !del.has(i)); if (!keep.length) throw new Error("That would remove every page"); return pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), keep)), `${base(files[0].name)}-edited.pdf`); } },
  "reorder-pages": { files: "one", grid: "order", action: "Save new order", hint: "Drag pages, or use the arrow buttons, to change the order.",
    run: async ({ files, order }) => pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), order.map((p) => p.i))), `${base(files[0].name)}-reordered.pdf`) },
  "rotate-pages": { files: "one", grid: "rotate", action: "Save rotation", hint: "Click a page to turn it 90° clockwise, or rotate them all.",
    run: async ({ files, order }) => pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), order.map((p) => p.i), Object.fromEntries(order.map((p, k) => [k, p.rot])))), `${base(files[0].name)}-rotated.pdf`) },
  "duplicate-pages": { files: "one", grid: "select", action: "Duplicate selected pages", ranges: true,
    fields: [{ id: "copies", label: "Extra copies", type: "number", value: 1, min: 1, max: 20 }, { id: "place", label: "Put copies", type: "select", value: "after", options: [["after", "Right after each page"], ["end", "At the end"]] }],
    run: async ({ files, sel, count, v }) => {
      if (!sel.length) throw new Error("Select pages to duplicate");
      const set = new Set(sel), n = Math.max(1, v("copies")), order = [];
      for (let i = 0; i < count; i++) { order.push(i); if (v("place") === "after" && set.has(i)) for (let k = 0; k < n; k++) order.push(i); }
      if (v("place") === "end") for (let k = 0; k < n; k++) order.push(...sel);
      return pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), order)), `${base(files[0].name)}-duplicated.pdf`);
    } },
  "reverse-pages": { files: "one", grid: "preview", action: "Reverse page order",
    run: async ({ files, count }) => pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), Array.from({ length: count }, (_, i) => count - 1 - i))), `${base(files[0].name)}-reversed.pdf`) },
  "page-organizer": { files: "one", grid: "organize", action: "Save PDF", hint: "Drag to reorder. Each page has rotate, duplicate and delete buttons.",
    run: async ({ files, order }) => { if (!order.length) throw new Error("No pages left"); return pdfOut(await C.saveBytes(await C.pickPages(await C.openEdit(files[0].bytes), order.map((p) => p.i), Object.fromEntries(order.map((p, k) => [k, p.rot])))), `${base(files[0].name)}-organized.pdf`); } },
  "add-page-numbers": { files: "one", grid: "preview", action: "Add page numbers",
    fields: [{ id: "fmt", label: "Format ({n}, {total})", value: "Page {n} of {total}" }, { id: "pos", label: "Position", type: "select", value: "bottom-center", options: POS }, { id: "start", label: "Start at", type: "number", value: 1 }, { id: "size", label: "Size", type: "number", value: 11, min: 6, max: 48 }, { id: "skip", label: "Skip first page (cover)", type: "checkbox" }],
    run: async ({ files, v }) => pdfOut(await C.saveBytes(await stampAll(files, async (p, i, total, { font }) => { if (v("skip") && i === 0) return; const n = i + v("start") - (v("skip") ? 1 : 0); await C.stampText(p, v("fmt").replace(/\{n\}/g, n).replace(/\{total\}/g, total - (v("skip") ? 1 : 0) + v("start") - 1), { font, size: v("size"), pos: v("pos") }); })), `${base(files[0].name)}-numbered.pdf`) },
  "add-watermark": { files: "one", grid: "preview", action: "Add watermark",
    fields: [{ id: "text", label: "Text", value: "CONFIDENTIAL" }, { id: "size", label: "Size", type: "number", value: 64, min: 8, max: 200 }, { id: "angle", label: "Angle", type: "number", value: 45, min: -90, max: 90 }, { id: "op", label: "Opacity %", type: "number", value: 18, min: 5, max: 100 }, { id: "color", label: "Color", type: "color", value: "#d0283a" }, { id: "which", label: "Only pages (optional)", value: "" }],
    run: async ({ files, v }) => { const color = await C.hexToRgb(v("color")); return pdfOut(await C.saveBytes(await stampAll(files, async (p, i, total, { bold }) => { const only = rangeFilter(v, total); if (only && !only.has(i)) return; await C.stampText(p, v("text"), { font: bold, size: v("size"), pos: "center", angle: v("angle"), color, opacity: v("op") / 100 }); })), `${base(files[0].name)}-watermarked.pdf`); } },
  "add-date-to-pdf": { files: "one", grid: "preview", action: "Stamp the date",
    fields: [{ id: "d", label: "Date", type: "date", value: today() }, { id: "fmt", label: "Format", type: "select", value: "long", options: [["long", "4 December 2026"], ["iso", "2026-12-04"], ["us", "12/04/2026"], ["eu", "04/12/2026"]] }, { id: "prefix", label: "Text before", value: "Date: " }, { id: "pos", label: "Position", type: "select", value: "top-right", options: POS }, { id: "size", label: "Size", type: "number", value: 10 }],
    run: async ({ files, v }) => {
      const [y, m, d] = v("d").split("-").map(Number); const dt = new Date(y, m - 1, d);
      const txt = v("prefix") + ({ long: dt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), iso: v("d"), us: `${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}/${y}`, eu: `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}` })[v("fmt")];
      return pdfOut(await C.saveBytes(await stampAll(files, (p, i, t, { font }) => C.stampText(p, txt, { font, size: v("size"), pos: v("pos") }))), `${base(files[0].name)}-dated.pdf`);
    } },
  "bates-numbering": { files: "one", grid: "preview", action: "Apply Bates numbers",
    fields: [{ id: "pre", label: "Prefix", value: "ACME-" }, { id: "start", label: "Start number", type: "number", value: 1, min: 0 }, { id: "digits", label: "Digits", type: "number", value: 6, min: 1, max: 12 }, { id: "suf", label: "Suffix", value: "" }, { id: "pos", label: "Position", type: "select", value: "bottom-right", options: POS }, { id: "size", label: "Size", type: "number", value: 10 }],
    run: async ({ files, v }) => pdfOut(await C.saveBytes(await stampAll(files, (p, i, t, { bold }) => C.stampText(p, `${v("pre")}${String(v("start") + i).padStart(v("digits"), "0")}${v("suf")}`, { font: bold, size: v("size"), pos: v("pos") }))), `${base(files[0].name)}-bates.pdf`) },
  "pdf-header-and-footer": { files: "one", grid: "preview", action: "Add header and footer", hint: "Tokens: {n} page, {total} pages, {file} file name, {date} today.",
    fields: [{ id: "hl", label: "Header left", value: "{file}" }, { id: "hc", label: "Header center", value: "" }, { id: "hr", label: "Header right", value: "{date}" }, { id: "fl", label: "Footer left", value: "Confidential" }, { id: "fc", label: "Footer center", value: "" }, { id: "fr", label: "Footer right", value: "{n} / {total}" }, { id: "size", label: "Size", type: "number", value: 9 }],
    run: async ({ files, v }) => pdfOut(await C.saveBytes(await stampAll(files, async (p, i, total, { font }) => {
      const sub = (s) => s.replace(/\{n\}/g, i + 1).replace(/\{total\}/g, total).replace(/\{file\}/g, files[0].name).replace(/\{date\}/g, today());
      for (const [id, pos] of [["hl", "top-left"], ["hc", "top-center"], ["hr", "top-right"], ["fl", "bottom-left"], ["fc", "bottom-center"], ["fr", "bottom-right"]]) if (v(id).trim()) await C.stampText(p, sub(v(id)), { font, size: v("size"), pos, margin: 24 });
    })), `${base(files[0].name)}-header-footer.pdf`) },
  "resize-pdf-pages": { files: "one", grid: "preview", action: "Resize pages",
    fields: [{ id: "size", label: "Paper", type: "select", value: "A4", options: Object.keys(C.PAPER) }, { id: "orient", label: "Orientation", type: "select", value: "auto", options: [["auto", "Match each page"], ["portrait", "Portrait"], ["landscape", "Landscape"]] }],
    run: async ({ files, v }) => fitPages(files[0], v, 0) },
  "add-margins-to-pdf": { files: "one", grid: "preview", action: "Add margins",
    fields: [{ id: "mm", label: "Margin (mm)", type: "number", value: 15, min: 1, max: 80 }, { id: "side", label: "Where", type: "select", value: "all", options: [["all", "All sides"], ["binding", "Binding edge only (left on odd, right on even)"]] }],
    run: async ({ files, v }) => {
      const { PDFDocument } = await C.pdfLib();
      const src = await C.openEdit(files[0].bytes), out = await PDFDocument.create(), m = C.mmToPt(v("mm"));
      const emb = await out.embedPdf(src, src.getPageIndices());
      emb.forEach((e, i) => {
        const binding = v("side") === "binding";
        const W = e.width + (binding ? m : 2 * m), H = e.height + (binding ? 0 : 2 * m);
        const pg = out.addPage([W, H]);
        pg.drawPage(e, { x: binding ? (i % 2 === 0 ? m : 0) : m, y: binding ? 0 : m });
      });
      return pdfOut(await C.saveBytes(out), `${base(files[0].name)}-margins.pdf`);
    } },
  "n-up-pdf-pages-per-sheet": { files: "one", grid: "preview", action: "Create N-up PDF",
    fields: [{ id: "n", label: "Pages per sheet", type: "select", value: "4", options: ["2", "4", "6", "9", "16"] }, { id: "size", label: "Sheet", type: "select", value: "A4", options: Object.keys(C.PAPER) }, { id: "border", label: "Draw page borders", type: "checkbox", value: true }],
    run: async ({ files, v }) => {
      const { PDFDocument, rgb } = await C.pdfLib();
      const src = await C.openEdit(files[0].bytes), out = await PDFDocument.create();
      const n = +v("n"), [cols, rows] = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3], 16: [4, 4] }[n];
      let [W, H] = C.PAPER[v("size")]; if (cols > rows) [W, H] = [H, W]; // landscape for 2 and 6
      const emb = await out.embedPdf(src, src.getPageIndices()); const gap = 12, cw = (W - gap * (cols + 1)) / cols, ch = (H - gap * (rows + 1)) / rows;
      for (let s = 0; s < emb.length; s += n) {
        const pg = out.addPage([W, H]);
        emb.slice(s, s + n).forEach((e, k) => {
          const c = k % cols, r = Math.floor(k / cols), sc = Math.min(cw / e.width, ch / e.height), w = e.width * sc, h = e.height * sc;
          const x = gap + c * (cw + gap) + (cw - w) / 2, y = H - gap - (r + 1) * ch - r * gap + (ch - h) / 2;
          pg.drawPage(e, { x, y, width: w, height: h });
          if (v("border")) pg.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.75, 0.75, 0.78), borderWidth: 0.5 });
        });
      }
      return pdfOut(await C.saveBytes(out), `${base(files[0].name)}-${n}up.pdf`);
    } },
  "flatten-pdf-form": { files: "one", grid: "preview", action: "Flatten form",
    run: async ({ files }) => { const d = await C.openEdit(files[0].bytes); const form = d.getForm(); const n = form.getFields().length; form.flatten(); return { ...pdfOut(await C.saveBytes(d), `${base(files[0].name)}-flattened.pdf`), note: n ? `${n} form field${n === 1 ? "" : "s"} flattened` : "This PDF has no form fields; saved unchanged" }; } },
  "pdf-metadata": { files: "one", action: "Save metadata", meta: true,
    fields: [{ id: "title", label: "Title", value: "" }, { id: "author", label: "Author", value: "" }, { id: "subject", label: "Subject", value: "" }, { id: "keywords", label: "Keywords (comma-separated)", value: "" }, { id: "creator", label: "Creator app", value: "" }, { id: "producer", label: "Producer", value: "" }],
    run: async ({ files, v }) => { const d = await C.openEdit(files[0].bytes); d.setTitle(v("title")); d.setAuthor(v("author")); d.setSubject(v("subject")); d.setKeywords(v("keywords").split(",").map((k) => k.trim()).filter(Boolean)); d.setCreator(v("creator")); d.setProducer(v("producer")); d.setModificationDate(new Date()); return pdfOut(await C.saveBytes(d), files[0].name); } },
  "remove-pdf-metadata": { files: "one", grid: "preview", action: "Remove metadata", info: "meta",
    run: async ({ files }) => {
      const { PDFName } = await C.pdfLib();
      const d = await C.openEdit(files[0].bytes);
      d.setTitle(""); d.setAuthor(""); d.setSubject(""); d.setKeywords([]); d.setCreator(""); d.setProducer(""); d.setCreationDate(new Date(0)); d.setModificationDate(new Date(0));
      const info = d.context.trailerInfo; if (info.Info) { d.context.delete(info.Info); delete info.Info; }
      d.catalog.delete(PDFName.of("Metadata")); // XMP
      return { ...pdfOut(await d.save({ useObjectStreams: true, updateFieldAppearances: false }), `${base(files[0].name)}-clean.pdf`), note: "Removed document info (title, author, dates, software) and XMP metadata" };
    } },
  "images-to-pdf": { files: "images", min: 1, sample: 0, action: "Create PDF",
    fields: [{ id: "size", label: "Page size", type: "select", value: "fit", options: [["fit", "Same as each image"], ...Object.keys(C.PAPER).map((k) => [k, k])] }, { id: "orient", label: "Orientation", type: "select", value: "auto", options: [["auto", "Auto"], ["portrait", "Portrait"], ["landscape", "Landscape"]] }, { id: "mm", label: "Margin (mm)", type: "number", value: 10, min: 0, max: 50 }, { id: "q", label: "JPEG quality (non-JPEG/PNG inputs)", type: "number", value: 90, min: 30, max: 100 }],
    run: async ({ files, v }) => imagesToPdf(files, v) },
  "text-to-pdf": { files: "none", action: "Create PDF",
    fields: [{ id: "text", label: "Text", type: "textarea", value: "Meeting notes, 4 December\n\nAttendees: Ana, Li, Sam\n\n1. LOCALKIT round 3 shipped: Sponsors page and PDF tools.\n2. Next: image engine, then data tools.\n3. Everything stays on the device, so no server costs.\n\nAction items\n- Ana: write the launch post\n- Li: test PDF tools on large files\n- Sam: set up Buy Me a Coffee" }, { id: "size", label: "Paper", type: "select", value: "A4", options: Object.keys(C.PAPER) }, { id: "font", label: "Font", type: "select", value: "Helvetica", options: [["Helvetica", "Sans (Helvetica)"], ["TimesRoman", "Serif (Times)"], ["Courier", "Monospace (Courier)"]] }, { id: "fs", label: "Font size", type: "number", value: 12, min: 6, max: 36 }, { id: "mm", label: "Margin (mm)", type: "number", value: 20 }],
    run: async ({ v }) => textToPdf(v) },
  "pdf-to-images": { files: "one", grid: "preview", action: "Convert pages", toImages: "choose" },
  "pdf-to-jpg": { files: "one", grid: "preview", action: "Convert to JPG", toImages: "image/jpeg" },
  "pdf-to-png": { files: "one", grid: "preview", action: "Convert to PNG", toImages: "image/png" },
  "pdf-to-webp": { files: "one", grid: "preview", action: "Convert to WebP", toImages: "image/webp" },
  "pdf-to-text": { files: "one", action: "Extract text", text: true },
  "pdf-word-counter": { files: "one", info: "words" },
  "pdf-page-counter": { files: "one", info: "pages" },
  "pdf-page-size-and-orientation": { files: "one", info: "sizes" },
  "pdf-viewer": { files: "one", viewer: true },
};
for (const [id, t] of Object.entries(TOOLS)) if (t.toImages) {
  t.fields = [...(t.toImages === "choose" ? [{ id: "fmt", label: "Format", type: "select", value: "image/png", options: [["image/png", "PNG"], ["image/jpeg", "JPEG"], ["image/webp", "WebP"]] }] : []), { id: "dpi", label: "Resolution (DPI)", type: "select", value: "150", options: [["72", "72 (screen)"], ["150", "150 (default)"], ["200", "200"], ["300", "300 (print)"]] }, { id: "q", label: "Quality (JPEG/WebP)", type: "number", value: 90, min: 30, max: 100 }, { id: "r", label: "Pages (blank = all)", value: "" }];
  t.run = async ({ files, v, view, count }) => {
    const type = t.toImages === "choose" ? v("fmt") : t.toImages, ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[type];
    const idx = v("r").trim() ? C.parseRanges(v("r"), count) : Array.from({ length: count }, (_, i) => i);
    const outs = [];
    for (const i of idx) {
      const cv = await C.renderPage(view, i + 1, { scale: +v("dpi") / 72 });
      const blob = await new Promise((r) => cv.toBlob(r, type, v("q") / 100));
      if (!blob || (type !== "image/png" && blob.type !== type)) throw new Error(`This browser can't encode ${ext.toUpperCase()}. Try PNG or JPEG.`);
      outs.push({ name: `${base(files[0].name)}-page-${String(i + 1).padStart(String(count).length, "0")}.${ext}`, bytes: new Uint8Array(await blob.arrayBuffer()), preview: cv });
    }
    return { kind: "many", files: outs, zipName: `${base(files[0].name)}-${ext}.zip` };
  };
}

async function fitPages(file, v) {
  const { PDFDocument, degrees } = await C.pdfLib();
  const src = await C.openEdit(file.bytes), out = await PDFDocument.create();
  const [pw, ph] = C.PAPER[v("size")];
  const emb = await out.embedPdf(src, src.getPageIndices());
  src.getPages().forEach((p, i) => {
    const e = emb[i], rot = p.getRotation().angle % 180 !== 0;
    const land = v("orient") === "landscape" || (v("orient") === "auto" && (rot ? e.height > e.width : e.width > e.height));
    const W = land ? ph : pw, H = land ? pw : ph;
    const pg = out.addPage([W, H]);
    const ew = rot ? e.height : e.width, eh = rot ? e.width : e.height, s = Math.min(W / ew, H / eh);
    if (rot) { // draw rotated content upright
      pg.drawPage(e, { x: (W + eh * s) / 2, y: (H - ew * s) / 2, xScale: s, yScale: s, rotate: degrees(90) });
    } else pg.drawPage(e, { x: (W - ew * s) / 2, y: (H - eh * s) / 2, xScale: s, yScale: s });
  });
  return pdfOut(await C.saveBytes(out), `${base(file.name)}-${v("size")}.pdf`);
}

async function imagesToPdf(files, v) {
  const { PDFDocument } = await C.pdfLib();
  const out = await PDFDocument.create(), m = C.mmToPt(v("mm"));
  for (const f of files) {
    let img;
    if (/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(f.name)) img = await out.embedJpg(f.bytes);
    else if (/png$/i.test(f.type) || /\.png$/i.test(f.name)) img = await out.embedPng(f.bytes);
    else { // WebP, GIF, BMP, AVIF… via the browser's decoder
      const bmp = await createImageBitmap(new Blob([f.bytes], { type: f.type }));
      const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
      const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(bmp, 0, 0);
      img = await out.embedJpg(new Uint8Array(await (await new Promise((r) => cv.toBlob(r, "image/jpeg", v("q") / 100))).arrayBuffer()));
    }
    let W, H;
    if (v("size") === "fit") { W = img.width * 0.75 + 2 * m; H = img.height * 0.75 + 2 * m; }
    else { [W, H] = C.PAPER[v("size")]; const land = v("orient") === "landscape" || (v("orient") === "auto" && img.width > img.height); if (land) [W, H] = [H, W]; }
    const s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
    out.addPage([W, H]).drawImage(img, { x: (W - img.width * s) / 2, y: (H - img.height * s) / 2, width: img.width * s, height: img.height * s });
  }
  return pdfOut(await C.saveBytes(out), files.length === 1 ? files[0].name.replace(/\.\w+$/, "") + ".pdf" : "images.pdf");
}

async function textToPdf(v) {
  const { PDFDocument, StandardFonts, rgb } = await C.pdfLib();
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts[v("font")]);
  const [W, H] = C.PAPER[v("size")], m = C.mmToPt(v("mm")), fs = v("fs"), lh = fs * 1.4, maxW = W - 2 * m;
  const lines = [];
  for (const para of C.winAnsi(font, v("text").replace(/\t/g, "    ")).split("\n")) {
    if (!para.trim()) { lines.push(""); continue; }
    let cur = "";
    for (const word of para.split(/(\s+)/)) {
      const tryLine = cur + word;
      if (font.widthOfTextAtSize(tryLine.trimEnd(), fs) <= maxW) { cur = tryLine; continue; }
      if (cur.trim()) lines.push(cur.trimEnd());
      cur = word.trimStart();
      while (font.widthOfTextAtSize(cur, fs) > maxW) { let k = cur.length; while (k > 1 && font.widthOfTextAtSize(cur.slice(0, k), fs) > maxW) k--; lines.push(cur.slice(0, k)); cur = cur.slice(k); }
    }
    lines.push(cur.trimEnd());
  }
  const perPage = Math.max(1, Math.floor((H - 2 * m) / lh));
  for (let i = 0; i < Math.max(1, lines.length); i += perPage) {
    const pg = out.addPage([W, H]);
    lines.slice(i, i + perPage).forEach((l, k) => l && pg.drawText(l, { x: m, y: H - m - fs - k * lh, size: fs, font, color: rgb(0.08, 0.08, 0.1) }));
  }
  out.setTitle(v("text").split("\n")[0].slice(0, 80)); out.setCreator("LOCALKIT Text to PDF");
  return pdfOut(await C.saveBytes(out), "document.pdf");
}

Object.assign(TOOLS, EXTRA);
export const IMPLEMENTED = Object.keys(TOOLS);

// ---------- UI ----------
export default async function mount(root, { tool }) {
  const T = TOOLS[tool.id];
  const st = { files: [], view: null, count: 0, order: [], sel: new Set(), result: null, gen: 0 };
  const el = html(`<div class="pdfw">
    <div class="pdf-files"></div>
    <div class="pdf-opts"></div>
    <p class="status" role="status" id="pst"></p>
    <div class="pdf-grid-wrap"></div>
    <div class="pdf-panel"></div>
    <div class="bar pdf-act"></div>
    <div class="pdf-result" aria-live="polite"></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const status = (msg, cls = "") => { $("#pst").className = "status " + cls; $("#pst").textContent = msg; };
  const fields = (T.fields || []).filter((f) => f.type !== "textarea");
  const ctl = fields.length ? controls($(".pdf-opts"), fields) : null;
  const ta = (T.fields || []).find((f) => f.type === "textarea");
  if (ta) $(".pdf-opts").insertAdjacentHTML("beforeend", `<label class="fld wide"><span>${esc(ta.label)}</span><textarea id="${ta.id}" rows="12" spellcheck="true">${esc(ta.value)}</textarea></label>`);
  const v = (id) => (ta && id === ta.id ? $("#" + id).value : ctl.val(id));
  if (ta && T.textFile) { $(".pdf-opts").insertAdjacentHTML("beforeend", `<div class="bar"><label class="btn sm ghost">${esc(T.textFile.label)}<input type="file" accept="${T.textFile.accept}" hidden id="tfile"></label></div>`); $("#tfile").onchange = async (e) => { const f = e.target.files[0]; if (f) { $("#" + ta.id).value = await f.text(); toast("Loaded " + f.name); } }; }
  if (T.pw) { $(".pdf-opts").insertAdjacentHTML("afterbegin", `<div class="ctrls pw-row" hidden><label class="fld"><span>Password to open this PDF</span><input type="password" id="openpw" autocomplete="off"></label><button class="btn sm" id="openpwgo">Open</button></div>`); $("#openpwgo").onclick = () => { for (const f of st.files) { f.pages = 0; f.view = null; } refresh(); }; $("#openpw").onkeydown = (e) => { if (e.key === "Enter") $("#openpwgo").click(); }; }
  if (T.hint) $(".pdf-opts").insertAdjacentHTML("afterbegin", `<p class="muted pdf-hint">${esc(T.hint)}</p>`);
  if (T.ranges) $(".pdf-opts").insertAdjacentHTML("beforeend", `<div class="ctrls"><label class="fld"><span>Pages (type ranges, or click thumbnails)</span><input id="rng" class="mono" placeholder="e.g. 1-3, 5"></label><button class="btn sm ghost" id="selAll">Select all</button><button class="btn sm ghost" id="selNone">Clear</button></div>`);

  // ----- files -----
  const isDoc = T.files === "doc";
  const accept = T.files === "images" ? "image/*" : isDoc ? T.accept : "application/pdf,.pdf";
  if (T.files !== "none") {
    const many = T.files === "many" || T.files === "images" || T.files === "two";
    dropzone($(".pdf-files"), { accept, multiple: many, label: isDoc ? T.dropLabel : T.files === "images" ? "Drop images (JPG, PNG, WebP, GIF…) or choose them" : many ? "Drop PDF files here or choose them" : "Drop a PDF here or choose one", onFiles: (fl) => addFiles([...fl]) });
    $(".pdf-files").insertAdjacentHTML("beforeend", `<div class="pdf-flist"></div><div class="bar"><button class="btn sm ghost" id="smp">${T.files === "images" ? "Try with sample images" : isDoc ? T.sampleLabel || "Try with a sample file" : "Try with a sample PDF"}</button></div>`);
    $("#smp").onclick = () => loadSample();
  }
  async function addFiles(list) {
    const want = isDoc ? (f) => new RegExp(`\\.(${T.exts})$`, "i").test(f.name) : T.files === "images" ? (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name) : (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    const ok = list.filter(want);
    if (ok.length < list.length) toast(`${list.length - ok.length} file(s) skipped: wrong type`);
    const read = await Promise.all(ok.map(async (f) => ({ name: f.name, type: f.type, size: f.size, bytes: new Uint8Array(await f.arrayBuffer()) })));
    st.files = T.files === "one" || isDoc ? read.slice(0, 1) : T.files === "two" ? [...st.files, ...read].slice(-2) : [...st.files, ...read];
    await refresh();
  }
  async function loadSample() {
    status("Making a sample on this device…");
    if (T.samplePw && el.querySelector("#openpw")) el.querySelector("#openpw").value = T.samplePw;
    if (T.sample instanceof Function) { const r = await T.sample(); st.files = Array.isArray(r) ? r : [r]; }
    else if (T.files === "images") {
      const mk = (hue, label, w, h) => new Promise((res) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hue} 70% 55%)`); g.addColorStop(1, `hsl(${hue + 40} 70% 35%)`); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "rgba(255,255,255,.9)"; x.font = `600 ${h / 6}px sans-serif`; x.textAlign = "center"; x.fillText(label, w / 2, h / 2 + h / 18); c.toBlob(async (b) => res({ name: label.toLowerCase().replace(/\s/g, "-") + ".png", type: "image/png", size: b.size, bytes: new Uint8Array(await b.arrayBuffer()) }), "image/png"); });
      st.files = await Promise.all([mk(200, "Photo 1", 1200, 800), mk(20, "Photo 2", 800, 1200), mk(140, "Photo 3", 1000, 1000)]);
    } else {
      const n = T.files === "many" ? 3 : T.files === "two" ? 2 : 1;
      const names = T.files === "two" ? ["fronts", "backs"] : ["report", "invoice", "appendix"];
      st.files = await Promise.all(Array.from({ length: n }, async (_, k) => { const b = await C.samplePdf(T.files === "two" ? (k ? "Back sides" : "Front sides") : ["Quarterly report", "Invoice pack", "Appendix"][k], T.files === "two" ? 3 : 6 - k * 2, [220, 15, 150][k]); return { name: names[k] + ".pdf", type: "application/pdf", size: b.length, bytes: b }; }));
    }
    await refresh();
    if (T.grid === "select" && st.count > 2) { st.sel = new Set([1, 2]); syncRange(); renderGrid(); } // show how picking works
  }

  // ----- file list (order for merge) -----
  function renderFileList() {
    const box = $(".pdf-flist"); if (!box) return;
    box.innerHTML = st.files.map((f, i) => `<div class="pdf-file" draggable="${st.files.length > 1}" data-i="${i}"><span class="pdf-ico">${T.files === "images" ? "IMG" : "PDF"}</span><span class="pdf-fn">${esc(f.name)}</span><small>${fmtBytes(f.size)}${f.pages ? ` · ${f.pages} page${f.pages > 1 ? "s" : ""}` : ""}</small><span class="pdf-fa">${st.files.length > 1 ? `<button class="btn sm ghost" data-up="${i}" aria-label="Move up">↑</button><button class="btn sm ghost" data-down="${i}" aria-label="Move down">↓</button>` : ""}<button class="btn sm ghost" data-rm="${i}" aria-label="Remove">✕</button></span></div>`).join("");
  }
  $(".pdf-files")?.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const i = +(t.dataset.up ?? t.dataset.down ?? t.dataset.rm);
    if (t.dataset.rm != null) st.files.splice(i, 1);
    else if (t.dataset.up != null && i > 0) [st.files[i - 1], st.files[i]] = [st.files[i], st.files[i - 1]];
    else if (t.dataset.down != null && i < st.files.length - 1) [st.files[i + 1], st.files[i]] = [st.files[i], st.files[i + 1]];
    else return;
    refresh(false);
  });
  let dragFile = null;
  $(".pdf-files")?.addEventListener("dragstart", (e) => { const r = e.target.closest(".pdf-file"); if (r) dragFile = +r.dataset.i; });
  $(".pdf-files")?.addEventListener("dragover", (e) => { if (dragFile != null && e.target.closest(".pdf-file")) e.preventDefault(); });
  $(".pdf-files")?.addEventListener("drop", (e) => { const r = e.target.closest(".pdf-file"); if (dragFile == null || !r) return; e.preventDefault(); e.stopPropagation(); const [m] = st.files.splice(dragFile, 1); st.files.splice(+r.dataset.i, 0, m); dragFile = null; refresh(false); });

  // ----- page grid -----
  const gridWrap = $(".pdf-grid-wrap");
  let io;
  function renderGrid() {
    gridWrap.innerHTML = "";
    if (!st.view || !T.grid) return;
    const editable = T.grid !== "preview";
    const g = html(`<div class="pgrid ${T.grid}" role="list"></div>`);
    gridWrap.appendChild(g);
    if (T.grid === "rotate") gridWrap.insertAdjacentHTML("afterbegin", `<div class="bar"><button class="btn sm" data-rotall="90">Rotate all ↻</button><button class="btn sm ghost" data-rotall="-90">Rotate all ↺</button><button class="btn sm ghost" data-rotall="0">Reset</button></div>`);
    const limit = T.grid === "preview" ? Math.min(st.order.length, 24) : st.order.length;
    st.order.slice(0, limit).forEach((p, k) => {
      const sel = st.sel.has(p.i);
      g.insertAdjacentHTML("beforeend", `<div class="pg ${sel ? "sel" : ""}" role="listitem" data-k="${k}" ${T.grid === "order" || T.grid === "organize" ? 'draggable="true"' : ""} ${T.grid === "select" || T.grid === "rotate" ? `tabindex="0" aria-pressed="${T.grid === "select" ? sel : "false"}" aria-label="Page ${p.i + 1}"` : ""}>
        <div class="pgc"><canvas data-i="${p.i}" style="transform:rotate(${p.rot}deg)"></canvas></div>
        <div class="pgl"><span>${p.i + 1}${p.copy ? "′" : ""}</span>${T.grid === "order" ? `<span><button class="btn sm ghost" data-mv="-1" aria-label="Move left">←</button><button class="btn sm ghost" data-mv="1" aria-label="Move right">→</button></span>` : T.grid === "organize" ? `<span><button class="btn sm ghost" data-rot aria-label="Rotate">↻</button><button class="btn sm ghost" data-dup aria-label="Duplicate">⧉</button><button class="btn sm ghost" data-del aria-label="Delete">✕</button></span>` : ""}</div></div>`);
    });
    if (st.order.length > limit) g.insertAdjacentHTML("beforeend", `<p class="muted">+ ${st.order.length - limit} more pages</p>`);
    // lazy thumbnails
    io?.disconnect();
    const gen = st.gen;
    io = new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); if (gen === st.gen) C.renderPage(st.view, +en.target.dataset.i + 1, { width: 130, canvas: en.target }).catch(() => {}); }
    }, { rootMargin: "300px" });
    g.querySelectorAll("canvas").forEach((c) => io.observe(c));
    if (!editable) g.classList.add("ro");
  }
  gridWrap.addEventListener("click", (e) => {
    const ra = e.target.closest("[data-rotall]");
    if (ra) { const d = +ra.dataset.rotall; st.order.forEach((p) => (p.rot = d === 0 ? 0 : (p.rot + d + 360) % 360)); return renderGrid(); }
    const pg = e.target.closest(".pg"); if (!pg) return;
    const k = +pg.dataset.k, p = st.order[k];
    if (e.target.closest("[data-mv]")) { const d = +e.target.closest("[data-mv]").dataset.mv, j = k + d; if (j >= 0 && j < st.order.length) { [st.order[k], st.order[j]] = [st.order[j], st.order[k]]; renderGrid(); } return; }
    if (e.target.closest("[data-rot]") || T.grid === "rotate") { p.rot = (p.rot + 90) % 360; pg.querySelector("canvas").style.transform = `rotate(${p.rot}deg)`; return; }
    if (e.target.closest("[data-dup]")) { st.order.splice(k + 1, 0, { ...p, copy: true }); return renderGrid(); }
    if (e.target.closest("[data-del]")) { st.order.splice(k, 1); return renderGrid(); }
    if (T.grid === "select") { st.sel.has(p.i) ? st.sel.delete(p.i) : st.sel.add(p.i); pg.classList.toggle("sel"); pg.setAttribute("aria-pressed", st.sel.has(p.i)); syncRange(); }
  });
  gridWrap.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("pg")) { e.preventDefault(); e.target.click(); } });
  let dragK = null;
  gridWrap.addEventListener("dragstart", (e) => { const pg = e.target.closest(".pg"); if (pg) { dragK = +pg.dataset.k; pg.classList.add("drag"); } });
  gridWrap.addEventListener("dragover", (e) => { if (dragK != null && e.target.closest(".pg")) e.preventDefault(); });
  gridWrap.addEventListener("drop", (e) => { const pg = e.target.closest(".pg"); if (dragK == null || !pg) return; e.preventDefault(); const [m] = st.order.splice(dragK, 1); st.order.splice(+pg.dataset.k, 0, m); dragK = null; renderGrid(); });
  gridWrap.addEventListener("dragend", () => { dragK = null; });

  // ranges ⇄ selection
  const syncRange = () => { const r = $("#rng"); if (!r) return; const a = [...st.sel].sort((x, y) => x - y); const parts = []; for (let i = 0; i < a.length; i++) { let j = i; while (a[j + 1] === a[j] + 1) j++; parts.push(j > i ? `${a[i] + 1}-${a[j] + 1}` : `${a[i] + 1}`); i = j; } r.value = parts.join(", "); };
  $("#rng")?.addEventListener("input", () => { try { st.sel = new Set(C.parseRanges($("#rng").value, st.count, { allowEmpty: true })); status(`${st.sel.size} page${st.sel.size === 1 ? "" : "s"} selected`); renderGrid(); } catch (err) { status("✗ " + err.message, "bad"); } });
  $("#selAll")?.addEventListener("click", () => { st.sel = new Set(st.order.map((p) => p.i)); syncRange(); renderGrid(); });
  $("#selNone")?.addEventListener("click", () => { st.sel.clear(); syncRange(); renderGrid(); });

  // ----- refresh after files change -----
  async function refresh(resetPages = true) {
    st.result = null; $(".pdf-result").innerHTML = ""; st.panelCleanup?.(); $(".pdf-panel").innerHTML = "";
    renderFileList();
    if (isDoc) { status(st.files.length ? `${st.files[0].name} · ${fmtBytes(st.files[0].size)}` : "", "ok"); return renderAction(); }
    if (T.files === "images" || T.files === "none") { status(st.files.length ? `${st.files.length} image${st.files.length === 1 ? "" : "s"} ready` : ""); return renderAction(); }
    if (!st.files.length) { st.view = null; st.count = 0; gridWrap.innerHTML = ""; status(""); return renderAction(); }
    try {
      const pwRow = el.querySelector(".pw-row"), pw = el.querySelector("#openpw")?.value || undefined;
      for (const f of st.files) if (!f.pages) {
        try { const d = await C.openView(f.bytes, pw); f.pages = d.numPages; f.view = d; f.pw = pw; }
        catch (err) { if (T.pw && /password/i.test(err.message)) { pwRow.hidden = false; renderFileList(); status(pw ? "✗ Wrong password. Try again." : "This PDF is locked with a password. Enter it to continue.", pw ? "bad" : ""); el.querySelector("#openpw").focus(); st.view = null; gridWrap.innerHTML = ""; return renderAction(); } throw err; }
      }
      renderFileList();
      const main = st.files[0];
      st.view = main.view; st.count = main.pages; st.gen++;
      if (resetPages) { st.order = Array.from({ length: st.count }, (_, i) => ({ i, rot: 0 })); st.sel = new Set(); }
      status(st.files.length > 1 ? `${st.files.length} files · ${st.files.reduce((a, f) => a + f.pages, 0)} pages in total` : `${main.name} · ${st.count} page${st.count === 1 ? "" : "s"} · ${fmtBytes(main.size)}`, "ok");
      if (T.meta) await fillMeta();
      renderGrid();
      if (typeof T.info === "function") { const out = $(".pdf-result"); out.innerHTML = `<p class="muted">Reading…</p>`; await T.info({ out, st, v, files: st.files, view: st.view, count: st.count, download, copy }); }
      else if (T.info) await showInfo();
      if (T.panel) { st.panelState = await T.panel({ box: $(".pdf-panel"), st, v, status, files: st.files, view: st.view, count: st.count, el, toast }); }
      if (T.viewer) await showViewer();
      if (T.text) await extractText();
    } catch (err) { status("✗ " + err.message, "bad"); st.view = null; gridWrap.innerHTML = ""; $(".pdf-panel").innerHTML = ""; }
    renderAction();
  }

  async function fillMeta() {
    const d = await C.openEdit(st.files[0].bytes);
    const get = { title: d.getTitle(), author: d.getAuthor(), subject: d.getSubject(), keywords: d.getKeywords(), creator: d.getCreator(), producer: d.getProducer() };
    for (const [k, val] of Object.entries(get)) { const i = el.querySelector("#" + k); if (i) i.value = val || ""; }
  }

  async function showInfo() {
    const view = st.view, out = $(".pdf-result");
    if (T.info === "meta") {
      const md = await view.getMetadata();
      const info = md.info || {};
      const rows = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"].map((k) => [k, info[k] || "—"]);
      out.innerHTML = `<h3>Metadata found in this file</h3><table class="kv">${rows.map(([k, x]) => `<tr><th>${k}</th><td>${esc(String(x))}</td></tr>`).join("")}<tr><th>XMP metadata</th><td>${md.metadata ? "Present" : "None"}</td></tr></table>`;
      return;
    }
    if (T.info === "words") {
      out.innerHTML = `<p class="muted">Reading text…</p>`;
      const per = [];
      for (let i = 1; i <= st.count; i++) { const tc = await (await view.getPage(i)).getTextContent(); const t = tc.items.map((x) => x.str + (x.hasEOL ? "\n" : " ")).join(""); per.push({ w: (t.match(/[\p{L}\p{N}'’-]+/gu) || []).length, c: [...t.replace(/\s/g, "")].length }); }
      const W = per.reduce((a, p) => a + p.w, 0), Cc = per.reduce((a, p) => a + p.c, 0);
      out.innerHTML = `<div class="tiles"><div class="tile"><b>${W.toLocaleString()}</b><span>words</span></div><div class="tile"><b>${Cc.toLocaleString()}</b><span>characters (no spaces)</span></div><div class="tile"><b>${Math.max(1, Math.round(W / 238))} min</b><span>reading time</span></div><div class="tile"><b>${st.count}</b><span>pages</span></div></div>${W === 0 ? `<p class="status bad">No text layer found. This looks like a scanned PDF; text recognition (OCR) is planned.</p>` : ""}<div class="scroll"><table class="grid"><thead><tr><th>Page</th><th>Words</th><th>Characters</th></tr></thead><tbody>${per.map((p, i) => `<tr><td>${i + 1}</td><td>${p.w}</td><td>${p.c}</td></tr>`).join("")}</tbody></table></div>`;
      return;
    }
    const lib = await C.openEdit(st.files[0].bytes);
    const pages = lib.getPages().map((p, i) => { const { width: w, height: h } = p.getSize(); const r = p.getRotation().angle % 360; const vw = r % 180 ? h : w, vh = r % 180 ? w : h; return { i, w, h, r, vw, vh, name: C.paperName(w, h), orient: vw > vh ? "Landscape" : vw < vh ? "Portrait" : "Square", crop: p.getCropBox(), media: p.getMediaBox() }; });
    const sizes = {}; pages.forEach((p) => { const k = `${p.name} ${p.orient}`; sizes[k] = (sizes[k] || 0) + 1; });
    const head = `<div class="tiles"><div class="tile"><b>${st.count}</b><span>pages</span></div>${Object.entries(sizes).slice(0, 3).map(([k, n]) => `<div class="tile"><b>${n}</b><span>${esc(k)}</span></div>`).join("")}</div>`;
    const mm = (pt) => C.ptToMm(pt).toFixed(1), inch = (pt) => (pt / 72).toFixed(2);
    out.innerHTML = head + `<div class="scroll"><table class="grid"><thead><tr><th>Page</th><th>Paper</th><th>Orientation</th><th>Size (mm)</th><th>Size (in)</th><th>Points</th><th>Rotation</th>${T.info === "sizes" ? "<th>MediaBox</th><th>CropBox</th>" : ""}</tr></thead><tbody>${pages.map((p) => `<tr><td>${p.i + 1}</td><td>${p.name}</td><td>${p.orient}</td><td class="mono">${mm(p.vw)} × ${mm(p.vh)}</td><td class="mono">${inch(p.vw)} × ${inch(p.vh)}</td><td class="mono">${p.w.toFixed(0)} × ${p.h.toFixed(0)}</td><td>${p.r}°</td>${T.info === "sizes" ? `<td class="mono">${[p.media.x, p.media.y, p.media.width, p.media.height].map((n) => n.toFixed(0)).join(" ")}</td><td class="mono">${[p.crop.x, p.crop.y, p.crop.width, p.crop.height].map((n) => n.toFixed(0)).join(" ")}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
  }

  async function extractText() {
    const out = $(".pdf-result");
    out.innerHTML = `<p class="muted">Reading text…</p>`;
    let text = "";
    for (let i = 1; i <= st.count; i++) {
      const tc = await (await st.view.getPage(i)).getTextContent();
      let line = "", lastY = null;
      for (const it of tc.items) { const y = it.transform?.[5]; if (lastY != null && y != null && Math.abs(y - lastY) > 2 && !line.endsWith("\n")) line += "\n"; line += it.str + (it.hasEOL ? "\n" : ""); lastY = y; }
      text += `--- Page ${i} ---\n${line.replace(/[ \t]+\n/g, "\n").trim()}\n\n`;
    }
    const empty = !text.replace(/--- Page \d+ ---/g, "").trim();
    out.innerHTML = `${empty ? `<p class="status bad">No text layer found. This looks like a scanned PDF; text recognition (OCR) is planned.</p>` : ""}<div class="pane-h"><b>Extracted text</b><span class="pane-a"><span class="stats">${(text.match(/\S+/g) || []).length - st.count * 3} words</span><button class="btn sm" id="cpt">Copy</button><button class="btn sm ghost" id="dlt">Download .txt</button></span></div><textarea readonly rows="16">${esc(text.trim())}</textarea>`;
    $("#cpt").onclick = () => copy(text.trim());
    $("#dlt").onclick = () => download(text.trim(), base(st.files[0].name) + ".txt");
  }

  async function showViewer() {
    const out = $(".pdf-result");
    out.innerHTML = `<div class="bar viewer-bar"><button class="btn sm" data-z="-0.25">−</button><span id="zl">100%</span><button class="btn sm" data-z="0.25">+</button><button class="btn sm ghost" data-z="fit">Fit width</button><label class="fld"><input id="vq" type="search" placeholder="Find in document"></label><span class="stats" id="vfound"></span></div><div class="viewer" tabindex="0"></div>`;
    const vbox = out.querySelector(".viewer");
    let zoom = 1;
    const draw = async () => {
      const gen = ++st.gen;
      vbox.innerHTML = Array.from({ length: st.count }, (_, i) => `<div class="vpage" data-n="${i + 1}"><canvas></canvas><small>${i + 1} / ${st.count}</small></div>`).join("");
      out.querySelector("#zl").textContent = Math.round(zoom * 100) + "%";
      const w = Math.min(vbox.clientWidth - 24, 1100) * zoom;
      const obs = new IntersectionObserver((ents) => { for (const en of ents) if (en.isIntersecting) { obs.unobserve(en.target); if (gen === st.gen) C.renderPage(st.view, +en.target.dataset.n, { width: w, canvas: en.target.querySelector("canvas") }).then((c) => (c.style.width = w + "px")); } }, { root: null, rootMargin: "600px" });
      vbox.querySelectorAll(".vpage").forEach((p) => obs.observe(p));
    };
    out.addEventListener("click", (e) => { const z = e.target.closest("[data-z]")?.dataset.z; if (!z) return; zoom = z === "fit" ? 1 : Math.min(4, Math.max(0.25, zoom + +z)); draw(); });
    out.querySelector("#vq").addEventListener("change", async (e) => {
      const q = e.target.value.trim().toLowerCase(); if (!q) return;
      const hits = [];
      for (let i = 1; i <= st.count; i++) { const t = (await (await st.view.getPage(i)).getTextContent()).items.map((x) => x.str).join(" ").toLowerCase(); let k = -1, n = 0; while ((k = t.indexOf(q, k + 1)) >= 0) n++; if (n) hits.push([i, n]); }
      out.querySelector("#vfound").textContent = hits.length ? `Found on page${hits.length > 1 ? "s" : ""} ${hits.map(([p, n]) => `${p} (${n})`).join(", ")}` : "No matches";
      if (hits.length) vbox.querySelector(`.vpage[data-n="${hits[0][0]}"]`).scrollIntoView({ behavior: "smooth", block: "start" });
    });
    await draw();
  }

  // ----- action + result -----
  function renderAction() {
    const bar = $(".pdf-act");
    if (!T.run) { bar.innerHTML = ""; return; }
    const need = T.files === "none" ? 0 : T.min || 1;
    const needView = !["images", "none", "doc"].includes(T.files);
    const ready = st.files.length >= need && (T.files === "two" ? st.files.length === 2 : true) && (!needView || !!st.view);
    bar.innerHTML = `<button class="btn primary" id="go" ${ready ? "" : "disabled"}>${esc(T.action)}</button>${!ready && T.files !== "none" ? `<span class="muted">${T.files === "two" ? "Add two PDFs" : need > 1 ? `Add at least ${need} files` : "Add a file first"}</span>` : ""}`;
    $("#go").onclick = go;
  }
  async function go() {
    const btn = $("#go"); btn.disabled = true; const label = btn.textContent; btn.textContent = "Working…";
    const out = $(".pdf-result");
    try {
      const t0 = performance.now();
      const res = await T.run({ files: st.files, v, sel: [...st.sel].sort((a, b) => a - b), order: st.order, count: st.count, view: st.view, panel: st.panelState, pw: st.files[0]?.pw });
      st.result = res;
      const ms = Math.round(performance.now() - t0);
      if (res.kind === "pdf") {
        const d = await C.openView(res.bytes, res.viewPw);
        out.innerHTML = `<div class="res-head"><div><b>${esc(res.name)}</b><small>${d.numPages} page${d.numPages === 1 ? "" : "s"} · ${fmtBytes(res.bytes.length)} · made in ${ms} ms on this device${res.note ? " · " + esc(res.note) : ""}</small></div><div class="bar"><button class="btn primary" id="dl">Download PDF</button></div></div><div class="pgrid ro res">${Array.from({ length: Math.min(d.numPages, 12) }, (_, i) => `<div class="pg"><div class="pgc"><canvas data-n="${i + 1}"></canvas></div><div class="pgl"><span>${i + 1}</span></div></div>`).join("")}</div>${d.numPages > 12 ? `<p class="muted">Showing the first 12 pages.</p>` : ""}`;
        $("#dl").onclick = () => download(new Blob([res.bytes], { type: "application/pdf" }), res.name);
        (async () => { for (const c of out.querySelectorAll("canvas")) await C.renderPage(d, +c.dataset.n, { width: 130, canvas: c }).catch(() => {}); })();
      } else if (res.kind === "text") {
        out.innerHTML = `<div class="res-head"><div><b>${esc(res.name)}</b><small>${fmtBytes(new Blob([res.text]).size)} · made in ${ms} ms on this device${res.note ? " · " + esc(res.note) : ""}</small></div><div class="bar"><button class="btn sm" id="cpr">Copy</button><button class="btn primary" id="dl">Download</button></div></div>${res.preview ? `<div class="html-prev">${res.preview}</div>` : ""}<textarea readonly rows="14" class="mono">${esc(res.text)}</textarea>`;
        $("#cpr").onclick = () => copy(res.text);
        $("#dl").onclick = () => download(new Blob([res.text], { type: res.type || "text/plain" }), res.name);
      } else if (res.kind === "none") {
        out.innerHTML = res.html || "";
      } else {
        out.innerHTML = `<div class="res-head"><div><b>${res.files.length} file${res.files.length === 1 ? "" : "s"}</b><small>${fmtBytes(res.files.reduce((a, f) => a + f.bytes.length, 0))} · made in ${ms} ms on this device${res.note ? " · " + esc(res.note) : ""}</small></div><div class="bar">${res.files.length > 1 ? `<button class="btn primary" id="zip">Download all (.zip)</button>` : ""}</div></div><div class="flist">${res.files.map((f, i) => `<div class="pdf-file">${f.preview ? `<span class="thumb"></span>` : `<span class="pdf-ico">${esc((f.name.split(".").pop() || "file").slice(0, 4).toUpperCase())}</span>`}<span class="pdf-fn">${esc(f.name)}</span><small>${fmtBytes(f.bytes.length)}</small><button class="btn sm" data-dl="${i}">Download</button></div>`).join("")}</div>`;
        out.querySelectorAll(".thumb").forEach((s, i) => { const src = res.files[i].preview, c = document.createElement("canvas"), k = 56 / Math.max(src.width, src.height); c.width = src.width * k; c.height = src.height * k; c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); s.appendChild(c); });
        out.onclick = async (e) => {
          const b = e.target.closest("[data-dl]"); if (b) { const f = res.files[+b.dataset.dl]; download(new Blob([f.bytes]), f.name); }
          if (e.target.id === "zip") download(new Blob([await C.zipFiles(res.files)], { type: "application/zip" }), res.zipName);
        };
      }

    } catch (err) {
      out.innerHTML = `<p class="status bad">✗ ${esc(err.message || String(err))}</p>`;
    }
    btn.disabled = false; btn.textContent = label;
  }

  renderAction();
  if (T.files === "none") return;
  // Open mid-use: start with a sample so every tool can be tried right away.
  await loadSample();
  return () => io?.disconnect();
}
