// Document → PDF typesetting for LOCALKIT: HTML (from Markdown, Word or pasted HTML) is turned into blocks,
// then laid out with pdf-lib's standard fonts so the text stays selectable. PowerPoint slides are drawn from their XML.
import { pdfLib, PAPER, mmToPt, winAnsi } from "./pdf-core.js";
import { vendorImport } from "../ui.js";

// ---------- HTML → blocks ----------
const BLOCK_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "HR", "TABLE", "IMG", "DIV", "SECTION", "ARTICLE", "HEADER", "FOOTER", "MAIN", "NAV", "ASIDE", "FIGURE", "FIGCAPTION", "DL", "DT", "DD", "BODY"]);
function inlineRuns(node, style = {}, out = []) {
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { const t = n.nodeValue.replace(/\s+/g, " "); if (t) out.push({ text: t, ...style }); continue; }
    if (n.nodeType !== 1) continue;
    const tag = n.tagName;
    if (tag === "BR") { out.push({ text: "\n", ...style }); continue; }
    if (BLOCK_TAGS.has(tag) && tag !== "IMG") continue; // handled as a block
    if (tag === "IMG") continue;
    const s = { ...style };
    if (tag === "B" || tag === "STRONG" || tag === "TH") s.b = true;
    if (tag === "I" || tag === "EM" || tag === "CITE") s.i = true;
    if (tag === "CODE" || tag === "KBD" || tag === "SAMP" || tag === "TT") s.code = true;
    if (tag === "A" && n.getAttribute("href")) s.link = n.getAttribute("href");
    if (tag === "U" || tag === "INS") s.u = true;
    if (tag === "S" || tag === "DEL" || tag === "STRIKE") s.s = true;
    const fw = n.style?.fontWeight; if (fw === "bold" || +fw >= 600) s.b = true;
    if (n.style?.fontStyle === "italic") s.i = true;
    inlineRuns(n, s, out);
  }
  return out;
}
const trimRuns = (runs) => {
  const r = runs.map((x) => ({ ...x }));
  while (r.length && !r[0].text.trim() && r[0].text !== "\n") r.shift();
  if (r.length) r[0].text = r[0].text.replace(/^ +/, "");
  while (r.length && !r.at(-1).text.trim()) r.pop();
  if (r.length) r[r.length - 1].text = r.at(-1).text.replace(/ +$/, "");
  return r;
};
// Inline runs from a cell or list item, flattening any paragraphs inside it (Word puts <p> in every cell).
function deepRuns(node, style = {}, out = []) {
  for (const n of node.childNodes) {
    if (n.nodeType === 1 && (n.tagName === "UL" || n.tagName === "OL")) continue;
    if (n.nodeType === 1 && BLOCK_TAGS.has(n.tagName) && n.tagName !== "IMG") { if (out.length && out.at(-1).text !== "\n") out.push({ text: "\n", ...style }); deepRuns(n, /^(H[1-6]|TH|DT)$/.test(n.tagName) ? { ...style, b: true } : style, out); continue; }
    inlineRuns({ childNodes: [n] }, style, out);
  }
  return out;
}
export function htmlToBlocks(root) {
  const blocks = [];
  const walk = (node, ctx = { depth: 0 }) => {
    let pending = [];
    const flush = () => { const r = trimRuns(pending); if (r.length) blocks.push({ type: ctx.quote ? "quote" : "p", runs: r }); pending = []; };
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { pending.push(...inlineRuns({ childNodes: [n] })); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName;
      if (!BLOCK_TAGS.has(tag)) { if (tag === "BR") pending.push({ text: "\n" }); else if (!/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(tag)) pending.push(...inlineRuns({ childNodes: [n] })); continue; }
      flush();
      if (/^H[1-6]$/.test(tag)) blocks.push({ type: "h", level: +tag[1], runs: trimRuns(inlineRuns(n, { b: true })) });
      else if (tag === "P" || tag === "DT" || tag === "FIGCAPTION") { walkInline(n, ctx, tag === "DT" ? { b: true } : {}); }
      else if (tag === "UL" || tag === "OL") {
        let k = +(n.getAttribute("start") || 1);
        for (const li of n.children) if (li.tagName === "LI") {
          const chk = li.querySelector(":scope > input[type=checkbox]");
          blocks.push({ type: "li", depth: ctx.depth, bullet: chk ? (chk.checked ? "[x]" : "[ ]") : tag === "OL" ? `${k++}.` : ["•", "–", "·"][ctx.depth % 3], runs: trimRuns(deepRuns(li)) });
          for (const sub of li.children) if (sub.tagName === "UL" || sub.tagName === "OL") walk({ childNodes: [sub] }, { ...ctx, depth: ctx.depth + 1 });
          else if (sub.tagName === "P" && li.children.length > 1) { /* paragraphs inside items were already included as runs */ }
        }
      }
      else if (tag === "BLOCKQUOTE") walk(n, { ...ctx, quote: true });
      else if (tag === "PRE") blocks.push({ type: "code", text: n.textContent.replace(/\n$/, "") });
      else if (tag === "HR") blocks.push({ type: "hr" });
      else if (tag === "IMG") { const src = n.getAttribute("src") || ""; if (src.startsWith("data:image/")) blocks.push({ type: "img", src, alt: n.getAttribute("alt") || "" }); else if (n.getAttribute("alt")) blocks.push({ type: "p", runs: [{ text: `[Image: ${n.getAttribute("alt")}]`, i: true }] }); }
      else if (tag === "TABLE") {
        const rows = [...n.querySelectorAll("tr")].map((tr) => [...tr.children].filter((c) => /^T[DH]$/.test(c.tagName)).map((c) => ({ runs: trimRuns(deepRuns(c, c.tagName === "TH" ? { b: true } : {})), head: c.tagName === "TH" })));
        if (rows.length) blocks.push({ type: "table", rows });
      }
      else if (tag === "DD") walk(n, { ...ctx, depth: ctx.depth + 1, quote: false });
      else walk(n, ctx);
      // images inside paragraphs
      if (tag === "P") for (const img of n.querySelectorAll("img")) { const src = img.getAttribute("src") || ""; if (src.startsWith("data:image/")) blocks.push({ type: "img", src, alt: img.getAttribute("alt") || "" }); }
    }
    flush();
  };
  const walkInline = (n, ctx, style) => { const r = trimRuns(inlineRuns(n, style)); if (r.length) blocks.push({ type: ctx.quote ? "quote" : "p", runs: r, indent: ctx.depth }); };
  walk(root);
  return blocks;
}

// ---------- blocks → PDF ----------
const FAMILIES = {
  sans: ["Helvetica", "HelveticaBold", "HelveticaOblique", "HelveticaBoldOblique"],
  serif: ["TimesRoman", "TimesRomanBold", "TimesRomanItalic", "TimesRomanBoldItalic"],
  mono: ["Courier", "CourierBold", "CourierOblique", "CourierBoldOblique"],
};
export async function blocksToPdf(blocks, { paper = "A4", margin = 20, size = 11, family = "sans", title = "", accent = [0.11, 0.17, 0.85] } = {}) {
  const { PDFDocument, StandardFonts, rgb, PDFName, PDFString } = await pdfLib();
  const doc = await PDFDocument.create();
  const fonts = {};
  for (const fam of [family, "mono"]) for (const [k, name] of FAMILIES[fam].entries()) fonts[fam + k] = await doc.embedFont(StandardFonts[name]);
  const fontFor = (r) => fonts[(r.code ? "mono" : family) + ((r.b ? 1 : 0) + (r.i ? 2 : 0))];
  const [W, H] = PAPER[paper] || PAPER.A4, m = mmToPt(margin), maxW = W - 2 * m;
  const ink = rgb(0.1, 0.1, 0.12), mute = rgb(0.42, 0.44, 0.5), line = rgb(0.82, 0.84, 0.88), codeBg = rgb(0.95, 0.96, 0.97);
  let page, y;
  const newPage = () => { page = doc.addPage([W, H]); y = H - m; };
  newPage();
  const need = (h) => { if (y - h < m) newPage(); };
  const links = [];

  // Lay out runs into lines of positioned pieces.
  function layout(runs, fs, width) {
    const words = [];
    for (const r of runs) {
      const f = fontFor(r), s = r.code ? fs * 0.9 : fs;
      const parts = winAnsi(f, r.text).split(/(\n| +)/);
      for (const p of parts) if (p) words.push({ t: p, f, s, r });
    }
    const lines = []; let cur = [], x = 0;
    const push = () => { while (cur.length && /^ +$/.test(cur.at(-1).t)) { x -= cur.at(-1).w; cur.pop(); } lines.push({ items: cur, w: x }); cur = []; x = 0; };
    for (const wd of words) {
      if (wd.t === "\n") { push(); continue; }
      const w = wd.f.widthOfTextAtSize(wd.t, wd.s);
      if (/^ +$/.test(wd.t)) { if (cur.length) { cur.push({ ...wd, w, x }); x += w; } continue; }
      if (x + w > width && cur.length) push();
      if (w > width) { // break very long words
        let t = wd.t;
        while (wd.f.widthOfTextAtSize(t, wd.s) > width - x) { let k = t.length; while (k > 1 && wd.f.widthOfTextAtSize(t.slice(0, k), wd.s) > width - x) k--; cur.push({ ...wd, t: t.slice(0, k), w: wd.f.widthOfTextAtSize(t.slice(0, k), wd.s), x }); push(); t = t.slice(k); }
        if (t) { const tw = wd.f.widthOfTextAtSize(t, wd.s); cur.push({ ...wd, t, w: tw, x }); x += tw; }
        continue;
      }
      cur.push({ ...wd, w, x }); x += w;
    }
    if (cur.length || !lines.length) push();
    return lines;
  }
  function drawLines(lines, x0, fs, lh, color = ink, align = "left", width = maxW) {
    for (const ln of lines) {
      need(lh);
      const off = align === "center" ? (width - ln.w) / 2 : align === "right" ? width - ln.w : 0;
      for (const it of ln.items) {
        if (/^ +$/.test(it.t)) continue;
        const c = it.r.link ? rgb(accent[0], accent[1], accent[2]) : color;
        const bx = x0 + off + it.x, by = y - fs;
        if (it.r.code) page.drawRectangle({ x: bx - 1, y: by - fs * 0.2, width: it.w + 2, height: fs * 1.1, color: codeBg });
        page.drawText(it.t, { x: bx, y: by, size: it.s, font: it.f, color: c });
        if (it.r.u || it.r.link) page.drawLine({ start: { x: bx, y: by - 1.5 }, end: { x: bx + it.w, y: by - 1.5 }, thickness: 0.6, color: c });
        if (it.r.s) page.drawLine({ start: { x: bx, y: by + fs * 0.3 }, end: { x: bx + it.w, y: by + fs * 0.3 }, thickness: 0.7, color: c });
        if (it.r.link && /^(https?:|mailto:)/i.test(it.r.link)) links.push({ page, rect: [bx, by - 2, bx + it.w, by + fs * 0.9], uri: it.r.link });
      }
      y -= lh;
    }
  }
  const HS = [0, 2.0, 1.6, 1.3, 1.15, 1.0, 0.92];
  let first = true;
  for (const b of blocks) {
    if (b.type === "h") {
      const fs = size * HS[b.level], lh = fs * 1.25;
      y -= first ? 0 : fs * 0.7; need(lh * 2);
      drawLines(layout(b.runs.map((r) => ({ ...r, b: true })), fs, maxW), m, fs, lh, b.level <= 2 ? ink : ink);
      if (b.level === 1) { y -= 2; page.drawLine({ start: { x: m, y }, end: { x: W - m, y }, thickness: 0.8, color: line }); y -= 8; }
      y -= fs * 0.25;
    } else if (b.type === "p" || b.type === "quote") {
      const ind = (b.indent || 0) * 18 + (b.type === "quote" ? 14 : 0);
      const lines = layout(b.type === "quote" ? b.runs.map((r) => ({ ...r, i: true })) : b.runs, size, maxW - ind);
      const top = y;
      drawLines(lines, m + ind, size, size * 1.45, b.type === "quote" ? mute : ink);
      if (b.type === "quote") page.drawRectangle({ x: m + 2, y: y + size * 0.3, width: 2.5, height: Math.max(0, Math.min(top, H - m) - y - size * 0.3), color: line });
      y -= size * 0.6;
    } else if (b.type === "li") {
      const ind = 14 + b.depth * 18, f = fonts[family + 0];
      const lines = layout(b.runs, size, maxW - ind - 6);
      need(size * 1.45);
      page.drawText(winAnsi(f, b.bullet), { x: m + ind - f.widthOfTextAtSize(winAnsi(f, b.bullet), size) - 4, y: y - size, size, font: f, color: ink });
      drawLines(lines, m + ind + 2, size, size * 1.45);
      y -= size * 0.25;
    } else if (b.type === "code") {
      const fs = size * 0.85, lh = fs * 1.4, f = fonts.mono0;
      const raw = b.text.split("\n").flatMap((l) => { const out = []; let t = winAnsi(f, l.replace(/\t/g, "  ")); const per = Math.max(10, Math.floor((maxW - 16) / f.widthOfTextAtSize("M", fs))); if (!t) return [""]; while (t.length > per) { out.push(t.slice(0, per)); t = t.slice(per); } out.push(t); return out; });
      y -= 4;
      for (let i = 0; i < raw.length; i++) {
        if (y - lh < m) newPage();
        page.drawRectangle({ x: m, y: y - lh, width: maxW, height: lh, color: codeBg });
        page.drawText(raw[i], { x: m + 8, y: y - lh + fs * 0.35, size: fs, font: f, color: ink });
        y -= lh;
      }
      y -= size * 0.8;
    } else if (b.type === "hr") {
      need(14); y -= 6; page.drawLine({ start: { x: m, y }, end: { x: W - m, y }, thickness: 0.8, color: line }); y -= 10;
    } else if (b.type === "img") {
      try {
        const bytes = Uint8Array.from(atob(b.src.split(",")[1]), (c) => c.charCodeAt(0));
        let img;
        if (/^data:image\/png/.test(b.src)) img = await doc.embedPng(bytes);
        else if (/^data:image\/jpe?g/.test(b.src)) img = await doc.embedJpg(bytes);
        else { const bmp = await createImageBitmap(new Blob([bytes])); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); img = await doc.embedPng(new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/png"))).arrayBuffer())); }
        const s = Math.min(1, maxW / img.width, (H - 2 * m) / img.height);
        need(img.height * s + 6);
        page.drawImage(img, { x: m, y: y - img.height * s, width: img.width * s, height: img.height * s });
        y -= img.height * s + 10;
      } catch { /* unsupported image: skip */ }
    } else if (b.type === "table") {
      const cols = Math.max(...b.rows.map((r) => r.length)), cw = maxW / cols, pad = 5, fs = size * 0.9, lh = fs * 1.35;
      y -= 4;
      for (const row of b.rows) {
        const cells = Array.from({ length: cols }, (_, i) => row[i] || { runs: [] });
        const lay = cells.map((c) => layout(c.runs, fs, cw - 2 * pad));
        const h = Math.max(...lay.map((l) => l.length)) * lh + 2 * pad;
        if (y - h < m) newPage();
        const head = cells.some((c) => c.head);
        cells.forEach((c, i) => {
          page.drawRectangle({ x: m + i * cw, y: y - h, width: cw, height: h, borderColor: line, borderWidth: 0.6, color: head ? codeBg : undefined });
          let yy = y - pad;
          for (const ln of lay[i]) { for (const it of ln.items) if (!/^ +$/.test(it.t)) page.drawText(it.t, { x: m + i * cw + pad + it.x, y: yy - fs, size: it.s, font: it.f, color: ink }); yy -= lh; }
        });
        y -= h;
      }
      y -= size * 0.8;
    }
    first = false;
  }
  // clickable links
  for (const l of links) {
    const annot = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: l.rect, Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(l.uri) } });
    l.page.node.addAnnot(doc.context.register(annot));
  }
  void PDFName;
  if (title) doc.setTitle(title);
  doc.setCreator("LOCALKIT");
  return doc;
}

export async function htmlStringToBlocks(htmlStr) {
  const { default: DOMPurify } = await vendorImport("purify.es.mjs");
  const clean = DOMPurify.sanitize(htmlStr, { WHOLE_DOCUMENT: false, ADD_DATA_URI_TAGS: ["img"] });
  const tpl = document.createElement("template");
  tpl.innerHTML = clean;
  return htmlToBlocks(tpl.content);
}
export async function markdownToBlocks(md) {
  const { marked } = await vendorImport("marked.esm.js");
  return htmlStringToBlocks(marked.parse(md, { gfm: true }));
}
export const firstTitle = (blocks) => { const h = blocks.find((b) => b.type === "h"); return h ? h.runs.map((r) => r.text).join("").trim() : ""; };

// ---------- PowerPoint (PPTX) → PDF ----------
const EMU = 12700; // EMU per point
export async function pptxToPdf(bytes) {
  const { unzipSync, strFromU8 } = await vendorImport("fflate.mjs");
  const { PDFDocument, StandardFonts, rgb } = await pdfLib();
  const zip = unzipSync(bytes);
  const read = (p) => (zip[p] ? new DOMParser().parseFromString(strFromU8(zip[p]), "application/xml") : null);
  const rels = (p) => { const dir = p.replace(/[^/]+$/, ""), r = read(dir + "_rels/" + p.split("/").pop() + ".rels"); const map = {}; if (r) for (const e of r.getElementsByTagName("Relationship")) map[e.getAttribute("Id")] = { target: resolve(dir, e.getAttribute("Target")), type: e.getAttribute("Type") }; return map; };
  const resolve = (dir, t) => { if (t.startsWith("/")) return t.slice(1); const parts = (dir + t).split("/"); const out = []; for (const p of parts) { if (p === "..") out.pop(); else if (p !== ".") out.push(p); } return out.join("/"); };
  const pres = read("ppt/presentation.xml");
  if (!pres) throw new Error("This doesn't look like a PowerPoint (.pptx) file");
  const q = (el, name) => el ? [...el.getElementsByTagNameNS("*", name)] : [];
  const q1 = (el, name) => q(el, name)[0] || null;
  const sz = q1(pres, "sldSz");
  const SW = +(sz?.getAttribute("cx") || 12192000) / EMU, SH = +(sz?.getAttribute("cy") || 6858000) / EMU;
  const prel = rels("ppt/presentation.xml");
  const slides = q(pres, "sldId").map((e) => prel[e.getAttribute("r:id") || e.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")]?.target).filter(Boolean);
  // theme colors
  const theme = Object.values(prel).find((r) => /theme/.test(r.type)) ? read(Object.values(prel).find((r) => /theme/.test(r.type)).target) : null;
  const scheme = { dk1: "000000", lt1: "FFFFFF", dk2: "1F2937", lt2: "E5E7EB", accent1: "4472C4", accent2: "ED7D31", accent3: "A5A5A5", accent4: "FFC000", accent5: "5B9BD5", accent6: "70AD47", hlink: "0563C1" };
  if (theme) for (const k of Object.keys(scheme)) { const n = q1(theme, k); const c = n && (q1(n, "srgbClr")?.getAttribute("val") || q1(n, "sysClr")?.getAttribute("lastClr")); if (c) scheme[k] = c; }
  const alias = { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" };
  const colorOf = (el) => { if (!el) return null; const s = q1(el, "srgbClr")?.getAttribute("val") || (() => { const sc = q1(el, "schemeClr")?.getAttribute("val"); return sc ? scheme[alias[sc] || sc] : null; })(); if (!s) return null; const n = parseInt(s, 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
  const doc = await PDFDocument.create();
  const F = { r: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold), i: await doc.embedFont(StandardFonts.HelveticaOblique), bi: await doc.embedFont(StandardFonts.HelveticaBoldOblique) };
  const directChild = (el, name) => [...(el?.children || [])].find((c) => c.localName === name) || null;
  const xfrmOf = (sp) => { const x = q1(directChild(sp, "spPr") || directChild(sp, "grpSpPr") || sp, "xfrm"); if (!x) return null; const off = q1(x, "off"), ext = q1(x, "ext"); return off && ext ? { x: +off.getAttribute("x") / EMU, y: +off.getAttribute("y") / EMU, w: +ext.getAttribute("cx") / EMU, h: +ext.getAttribute("cy") / EMU } : null; };
  const phOf = (sp) => { const ph = q1(sp, "ph"); return ph ? { type: ph.getAttribute("type") || "body", idx: ph.getAttribute("idx") } : null; };
  let warned = 0;
  for (const sp of slides) {
    const sx = read(sp); if (!sx) continue;
    const srel = rels(sp);
    const layoutPath = Object.values(srel).find((r) => /slideLayout/.test(r.type))?.target;
    const layout = layoutPath ? read(layoutPath) : null;
    const masterPath = layoutPath ? Object.values(rels(layoutPath)).find((r) => /slideMaster/.test(r.type))?.target : null;
    const master = masterPath ? read(masterPath) : null;
    const inherit = (ph) => { for (const src of [layout, master]) { if (!src) continue; for (const s of q(src, "sp")) { const p = phOf(s); if (p && (p.type === ph.type || (ph.idx && p.idx === ph.idx) || (ph.type === "ctrTitle" && p.type === "title") || (ph.type === "subTitle" && p.type === "body"))) { const x = xfrmOf(s); if (x) return x; } } } return null; };
    const page = doc.addPage([SW, SH]);
    const bg = colorOf(q1(q1(sx, "bg"), "solidFill")) || colorOf(q1(q1(layout, "bg"), "solidFill")) || colorOf(q1(q1(master, "bg"), "solidFill"));
    if (bg) page.drawRectangle({ x: 0, y: 0, width: SW, height: SH, color: bg });
    const spTree = q1(sx, "spTree");
    const drawTree = async (tree, T = (b) => b) => {
      for (const node of tree.children) {
        const name = node.localName;
        if (name === "grpSp") {
          const gx = q1(directChild(node, "grpSpPr"), "xfrm"); let T2 = T;
          if (gx) { const off = q1(gx, "off"), ext = q1(gx, "ext"), co = q1(gx, "chOff"), ce = q1(gx, "chExt"); if (off && ext && co && ce) { const ox = +off.getAttribute("x") / EMU, oy = +off.getAttribute("y") / EMU, sx_ = (+ext.getAttribute("cx") || 1) / (+ce.getAttribute("cx") || 1), sy_ = (+ext.getAttribute("cy") || 1) / (+ce.getAttribute("cy") || 1), cx = +co.getAttribute("x") / EMU, cy = +co.getAttribute("y") / EMU; T2 = (b) => T({ x: ox + (b.x - cx) * sx_, y: oy + (b.y - cy) * sy_, w: b.w * sx_, h: b.h * sy_ }); } }
          await drawTree(node, T2); continue;
        }
        if (name === "sp" || name === "cxnSp") {
          const ph = phOf(node);
          let box = xfrmOf(node) || (ph ? inherit(ph) : null);
          if (!box) { if (ph?.type === "title" || ph?.type === "ctrTitle") box = { x: SW * 0.07, y: SH * 0.06, w: SW * 0.86, h: SH * 0.18 }; else if (ph) box = { x: SW * 0.07, y: SH * 0.28, w: SW * 0.86, h: SH * 0.62 }; else continue; }
          box = T(box);
          const spPr = directChild(node, "spPr");
          const fill = colorOf(directChild(spPr, "solidFill"));
          const ln = directChild(spPr, "ln"), lnc = colorOf(directChild(ln, "solidFill"));
          const geom = q1(spPr, "prstGeom")?.getAttribute("prst") || "rect";
          const Y = SH - box.y - box.h;
          if (fill || lnc) {
            if (geom === "ellipse") page.drawEllipse({ x: box.x + box.w / 2, y: Y + box.h / 2, xScale: box.w / 2, yScale: box.h / 2, color: fill || undefined, borderColor: lnc || undefined, borderWidth: lnc ? 1 : 0 });
            else if (name === "cxnSp" || geom === "line") page.drawLine({ start: { x: box.x, y: Y + box.h }, end: { x: box.x + box.w, y: Y }, color: lnc || rgb(0, 0, 0), thickness: 1 });
            else page.drawRectangle({ x: box.x, y: Y, width: box.w, height: box.h, color: fill || undefined, borderColor: lnc || undefined, borderWidth: lnc ? 1 : 0 });
          }
          const tx = directChild(node, "txBody"); if (!tx) continue;
          const isTitle = ph && /title|ctrTitle/i.test(ph.type);
          const bodyPr = q1(tx, "bodyPr"), anchor = bodyPr?.getAttribute("anchor") || (isTitle ? "ctr" : "t");
          const inset = 7.2, width = Math.max(10, box.w - 2 * inset);
          const lines = [];
          for (const p of q(tx, "p")) {
            const pPr = q1(p, "pPr"), lvl = +(pPr?.getAttribute("lvl") || 0), algn = pPr?.getAttribute("algn") || (ph?.type === "ctrTitle" || ph?.type === "subTitle" ? "ctr" : "l");
            const runs = [];
            for (const r of p.children) if (r.localName === "r" || r.localName === "fld") {
              const rp = q1(r, "rPr"), t = q1(r, "t")?.textContent || "";
              const size = +(rp?.getAttribute("sz") || q1(q1(tx, "lstStyle"), "defRPr")?.getAttribute("sz") || (isTitle ? 3600 : ph ? 2000 : 1800)) / 100;
              runs.push({ t, size, f: F[(rp?.getAttribute("b") === "1" ? "b" : "") + (rp?.getAttribute("i") === "1" ? "i" : "") || "r"] || F.r, c: colorOf(directChild(rp, "solidFill")) || rgb(+0, 0, 0) });
            } else if (r.localName === "br") runs.push({ t: "\n", size: 18, f: F.r, c: rgb(0, 0, 0) });
            const bulletChar = q1(pPr, "buChar")?.getAttribute("char");
            const bullet = q1(pPr, "buNone") ? "" : bulletChar || (ph && !isTitle && ph.type !== "subTitle" && runs.some((x) => x.t.trim()) ? "•" : "");
            const size0 = runs[0]?.size || (isTitle ? 36 : 18);
            const ind = lvl * size0 * 1.2 + (bullet ? size0 * 1.1 : 0);
            // wrap
            let cur = [], x = 0;
            const flush = (firstLine) => { lines.push({ items: cur, w: x, algn, ind, bullet: firstLine ? bullet : "", size: Math.max(size0, ...cur.map((c) => c.size)), lvl }); cur = []; x = 0; };
            let firstLine = true;
            for (const r of runs) {
              if (r.t === "\n") { flush(firstLine); firstLine = false; continue; }
              for (const wd of winAnsi(r.f, r.t).split(/( +)/)) {
                if (!wd) continue; const w = r.f.widthOfTextAtSize(wd, r.size);
                if (x + w > width - ind && cur.length && !/^ +$/.test(wd)) { flush(firstLine); firstLine = false; if (/^ +$/.test(wd)) continue; }
                cur.push({ ...r, t: wd, x, w }); x += w;
              }
            }
            flush(firstLine);
          }
          const total = lines.reduce((a, l) => a + l.size * 1.2, 0);
          let yy = anchor === "ctr" ? Y + box.h / 2 + total / 2 : anchor === "b" ? Y + inset + total : Y + box.h - inset;
          for (const l of lines) {
            yy -= l.size * 1.2;
            const avail = width - l.ind, off = l.algn === "ctr" ? (avail - l.w) / 2 : l.algn === "r" ? avail - l.w : 0;
            const x0 = box.x + inset + l.ind + Math.max(0, off);
            if (l.bullet) page.drawText(winAnsi(F.r, l.bullet), { x: x0 - l.size * 1.0, y: yy + l.size * 0.2, size: l.size, font: F.r, color: l.items[0]?.c || rgb(0, 0, 0) });
            for (const it of l.items) if (it.t.trim()) page.drawText(it.t, { x: x0 + it.x, y: yy + l.size * 0.2, size: it.size, font: it.f, color: it.c });
          }
        } else if (name === "pic") {
          let box = xfrmOf(node); if (!box) continue; box = T(box);
          const id = q1(node, "blip")?.getAttribute("r:embed") || q1(node, "blip")?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "embed");
          const target = srel[id]?.target, data = target && zip[target];
          if (!data) continue;
          try {
            const img = /\.png$/i.test(target) ? await doc.embedPng(data) : /\.jpe?g$/i.test(target) ? await doc.embedJpg(data) : null;
            if (img) page.drawImage(img, { x: box.x, y: SH - box.y - box.h, width: box.w, height: box.h }); else warned++;
          } catch { warned++; }
        } else if (name === "graphicFrame") {
          const tbl = q1(node, "tbl"); let box = (() => { const x = q1(node, "xfrm"); if (!x) return null; const off = q1(x, "off"), ext = q1(x, "ext"); return { x: +off.getAttribute("x") / EMU, y: +off.getAttribute("y") / EMU, w: +ext.getAttribute("cx") / EMU, h: +ext.getAttribute("cy") / EMU }; })();
          if (!tbl || !box) continue; box = T(box);
          const rows = q(tbl, "tr"), cols = q(tbl, "gridCol").map((c) => +c.getAttribute("w") / EMU);
          let yy = SH - box.y;
          for (const tr of rows) {
            const h = +(tr.getAttribute("h") || 370840) / EMU; let xx = box.x;
            q(tr, "tc").forEach((tc, i) => {
              const w = cols[i] || box.w / cols.length;
              page.drawRectangle({ x: xx, y: yy - h, width: w, height: h, borderColor: rgb(0.7, 0.7, 0.75), borderWidth: 0.6, color: colorOf(directChild(q1(tc, "tcPr"), "solidFill")) || undefined });
              const t = winAnsi(F.r, q(tc, "t").map((e) => e.textContent).join(" ")); let s = 12; while (s > 6 && F.r.widthOfTextAtSize(t, s) > w - 8) s--;
              page.drawText(t, { x: xx + 4, y: yy - h / 2 - s * 0.35, size: s, font: F.r, color: rgb(0, 0, 0) });
              xx += w;
            });
            yy -= h;
          }
        }
      }
    };
    if (spTree) await drawTree(spTree);
  }
  doc.setCreator("LOCALKIT PowerPoint to PDF");
  return { doc, slides: slides.length, skippedImages: warned };
}

// ---------- tiny DOCX / PPTX samples, generated on the device ----------
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export async function sampleDocx() {
  const { zipSync, strToU8 } = await vendorImport("fflate.mjs");
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const p = (text, style, runs) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${runs || `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`}</w:p>`;
  const r = (t, b, i) => `<w:r><w:rPr>${b ? "<w:b/>" : ""}${i ? "<w:i/>" : ""}</w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`;
  const body = [
    p("Project proposal: offline toolkit", "Heading1"),
    p("", null, r("Prepared for ") + r("Northwind Studio", true) + r(", December 2026.", false, true)),
    p("Why it matters", "Heading2"),
    p("Every tool runs in the browser, so files never leave the device. Teams can use it on flights, in clinics and in classrooms with poor connections."),
    p("Plan", "Heading2"),
    p("Week 1: PDF tools and the image engine", "ListParagraph"),
    p("Week 2: data tools and charts", "ListParagraph"),
    p("Week 3: launch and feedback", "ListParagraph"),
    `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/></w:tblPr>${[["Item", "Owner", "Status"], ["PDF tools", "Ana", "Done"], ["Image engine", "Li", "In progress"], ["Launch post", "Sam", "Not started"]].map((row, k) => `<w:tr>${row.map((c) => `<w:tc><w:p>${r(c, k === 0)}</w:p></w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`,
    p("Next step", "Heading2"),
    p("", null, r("Approve the plan by ") + r("Friday", true) + r(" so work can start on Monday.")),
  ].join("");
  const styles = `${XML}<w:styles ${W}>${[["Heading1", "heading 1"], ["Heading2", "heading 2"], ["ListParagraph", "List Paragraph"]].map(([id, n]) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${n}"/></w:style>`).join("")}</w:styles>`;
  const files = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "word/document.xml": `${XML}<w:document ${W}><w:body>${body}</w:body></w:document>`,
    "word/styles.xml": styles,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
export async function samplePptx() {
  const { zipSync, strToU8 } = await vendorImport("fflate.mjs");
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const E = (pt) => Math.round(pt * EMU);
  const box = (id, x, y, w, h, paras, { fill, anchor = "t" } = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Box ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill ? `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>` : ""}</p:spPr><p:txBody><a:bodyPr anchor="${anchor}"/><a:lstStyle/>${paras.map(([t, sz, color = "1F2937", b = 0, algn = "l", bu = ""]) => `<a:p><a:pPr algn="${algn}">${bu ? `<a:buChar char="${bu}"/>` : "<a:buNone/>"}</a:pPr><a:r><a:rPr lang="en-US" sz="${sz * 100}" b="${b}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:rPr><a:t>${t}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sp>`;
  const slide = (shapes, bg = "FFFFFF") => `${XML}<p:sld ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld></p:sld>`;
  const s = [
    slide(box(2, 60, 150, 840, 120, [["Quarterly review", 54, "FFFFFF", 1], ["Q4 2026 · Northwind Studio", 24, "C7D2FE"]], { anchor: "ctr" }) + box(3, 60, 440, 200, 6, [["", 1]], { fill: "F59E0B" }), "1E3A8A"),
    slide(box(2, 50, 36, 860, 70, [["What we shipped", 36, "1E3A8A", 1]]) + box(3, 50, 120, 520, 360, [["193 browser tools, all offline", 22, "1F2937", 0, "l", "•"], ["PDF workbench with 60 tools", 22, "1F2937", 0, "l", "•"], ["Sponsors page and coffee buttons", 22, "1F2937", 0, "l", "•"], ["No uploads, ever", 22, "1F2937", 0, "l", "•"]]) + box(4, 620, 140, 290, 300, [["0", 96, "1E3A8A", 1, "ctr"], ["files uploaded", 22, "1E3A8A", 0, "ctr"]], { fill: "E0E7FF", anchor: "ctr" })),
    slide(box(2, 50, 36, 860, 70, [["Next quarter", 36, "1E3A8A", 1]]) + [["Image engine", "Jan"], ["Data tools", "Feb"], ["Launch", "Mar"]].map(([t, m], i) => box(5 + i, 50 + i * 290, 160, 260, 220, [[m, 20, "92400E", 1], [t, 28, "1F2937", 1]], { fill: "FEF3C7", anchor: "ctr" })).join("")),
  ];
  const files = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>${s.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
    "ppt/presentation.xml": `${XML}<p:presentation ${NS}><p:sldIdLst>${s.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${E(960)}" cy="${E(540)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join("")}</Relationships>`,
    ...Object.fromEntries(s.map((x, i) => [`ppt/slides/slide${i + 1}.xml`, x])),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
