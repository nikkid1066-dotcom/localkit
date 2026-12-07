// Minimal Excel (.xlsx) reader and writer on top of fflate. Reads values, shared/inline strings, dates, booleans,
// formulas' cached results, merged cells, column widths and basic styles (bold, italic, fill, font color, alignment).
import { vendorImport } from "../ui.js";

const fflate = () => vendorImport("fflate.mjs");
const dec = new TextDecoder();
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const kids = (n, tag) => [...n.getElementsByTagName(tag)];
const colNum = (s) => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export const colName = (i) => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = ((i - m) / 26) | 0; } return s; };
const ref = (r) => { const m = /^([A-Z]+)(\d+)$/.exec(r); return m ? [+m[2] - 1, colNum(m[1])] : [0, 0]; };
const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
const THEME = ["#FFFFFF", "#000000", "#E7E6E6", "#44546A", "#4472C4", "#ED7D31", "#A5A5A5", "#FFC000", "#5B9BD5", "#70AD47"];
const argb = (c) => { if (!c) return null; const rgb = c.getAttribute("rgb"); if (rgb) return "#" + rgb.slice(-6); const t = c.getAttribute("theme"); if (t != null) return THEME[+t] || null; const ix = c.getAttribute("indexed"); if (ix != null) return { 8: "#000000", 9: "#FFFFFF", 10: "#FF0000", 11: "#00FF00", 12: "#0000FF", 13: "#FFFF00", 64: null }[+ix] ?? null; return null; };

export const isXlsx = (bytes) => bytes[0] === 0x50 && bytes[1] === 0x4b;

/** Read an .xlsx file → { sheets: [{ name, rows: [[value]], styles: [[style]], merges, widths }] } */
export async function readXlsx(bytes) {
  if (!isXlsx(bytes)) {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("This is an old .xls file. Open it in Excel, Google Sheets or LibreOffice and save it as .xlsx first.");
    throw new Error("Not an .xlsx file");
  }
  const { unzipSync } = await fflate(), z = unzipSync(bytes), get = (p) => (z[p] ? dec.decode(z[p]) : null);
  const wb = xml(get("xl/workbook.xml") || ""), rels = xml(get("xl/_rels/workbook.xml.rels") || "<r/>");
  const relMap = Object.fromEntries(kids(rels, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const date1904 = kids(wb, "workbookPr")[0]?.getAttribute("date1904") === "1";
  // shared strings (rich text runs joined)
  const sst = get("xl/sharedStrings.xml"); const strings = sst ? kids(xml(sst), "si").map((si) => kids(si, "t").map((t) => t.textContent).join("")) : [];
  // styles
  const st = get("xl/styles.xml"), styles = []; if (st) {
    const d = xml(st), fmts = Object.fromEntries(kids(d, "numFmt").map((n) => [+n.getAttribute("numFmtId"), n.getAttribute("formatCode")]));
    const fonts = kids(kids(d, "fonts")[0] || d, "font").map((f) => ({ b: kids(f, "b").length > 0, i: kids(f, "i").length > 0, color: argb(kids(f, "color")[0]), size: +(kids(f, "sz")[0]?.getAttribute("val") || 11) }));
    const fills = kids(kids(d, "fills")[0] || d, "fill").map((f) => { const p = kids(f, "patternFill")[0]; return p && p.getAttribute("patternType") === "solid" ? argb(kids(p, "fgColor")[0]) : null; });
    for (const x of kids(kids(d, "cellXfs")[0] || d, "xf")) {
      const id = +x.getAttribute("numFmtId"), code = fmts[id] || "", f = fonts[+x.getAttribute("fontId")] || {}, al = kids(x, "alignment")[0];
      styles.push({ date: DATE_IDS.has(id) || (/[dmyh]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, "")) && !/^[#0.,%]+$/.test(code)), pct: /%/.test(code) || id === 9 || id === 10, b: f.b, i: f.i, color: f.color, size: f.size, fill: fills[+x.getAttribute("fillId")] || null, align: al?.getAttribute("horizontal") || null, wrap: al?.getAttribute("wrapText") === "1" });
    }
  }
  const sheets = [];
  for (const s of kids(wb, "sheet")) {
    const rid = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    let target = relMap[rid] || ""; target = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
    const src = get(target); if (!src) continue;
    const d = xml(src), rows = [], sty = [];
    for (const c of kids(d, "c")) {
      const [r, ci] = ref(c.getAttribute("r") || "A1"), t = c.getAttribute("t"), si = c.getAttribute("s"), vEl = kids(c, "v")[0];
      let val = vEl ? vEl.textContent : null; const style = si != null ? styles[+si] : null;
      if (t === "s") val = strings[+val] ?? ""; else if (t === "inlineStr") val = kids(c, "t").map((x) => x.textContent).join(""); else if (t === "b") val = val === "1"; else if (t === "str" || t === "e") val = val ?? "";
      else if (val != null) { val = Number(val); if (style?.date) val = excelDate(val, date1904); }
      (rows[r] ??= [])[ci] = val; if (style) (sty[r] ??= [])[ci] = style;
    }
    const merges = kids(d, "mergeCell").map((m) => { const [a, b] = m.getAttribute("ref").split(":").map(ref); return { r0: a[0], c0: a[1], r1: b[0], c1: b[1] }; });
    const widths = []; for (const col of kids(d, "col")) { const w = +col.getAttribute("width"); for (let i = +col.getAttribute("min") - 1; i < +col.getAttribute("max") && i < 200; i++) widths[i] = w; }
    const w = Math.max(0, ...rows.map((r) => (r ? r.length : 0)));
    sheets.push({ name: s.getAttribute("name"), rows: Array.from({ length: rows.length }, (_, i) => Array.from({ length: w }, (_, j) => rows[i]?.[j] ?? null)), styles: sty, merges, widths });
  }
  return { sheets };
}
function excelDate(n, d1904) {
  const ms = Math.round((n - (d1904 ? -1462 : 25569)) * 864e5), d = new Date(ms);
  return { date: d, text: n % 1 === 0 ? d.toISOString().slice(0, 10) : d.toISOString().slice(0, 16).replace("T", " ") };
}
/** Display text for any cell value. */
export const cellText = (v) => (v == null ? "" : typeof v === "object" && v.text ? v.text : typeof v === "number" ? (Number.isInteger(v) ? String(v) : String(+v.toPrecision(12))) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v));

/** Write sheets [{ name, rows }] → .xlsx bytes. Numbers stay numbers; first row can be bold. */
export async function writeXlsx(sheets, { boldHeader = true } = {}) {
  const { zipSync, strToU8 } = await fflate();
  const x = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x((s.name || "Sheet" + (i + 1)).replace(/[\\/?*[\]:]/g, " ").slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
  };
  sheets.forEach((s, i) => {
    const w = Math.max(1, ...s.rows.map((r) => r.length));
    const widths = Array.from({ length: w }, (_, c) => Math.min(60, Math.max(8, ...s.rows.slice(0, 500).map((r) => cellText(r[c]).length + 2))));
    const body = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      if (v == null || v === "") return ""; const a = `${colName(ci)}${ri + 1}`, st = boldHeader && ri === 0 ? ' s="1"' : "";
      if (typeof v === "number" && isFinite(v)) return `<c r="${a}"${st}><v>${v}</v></c>`;
      if (typeof v === "boolean") return `<c r="${a}" t="b"${st}><v>${v ? 1 : 0}</v></c>`;
      return `<c r="${a}" t="inlineStr"${st}><is><t xml:space="preserve">${x(cellText(v))}</t></is></c>`;
    }).join("")}</row>`).join("");
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${boldHeader ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : ""}<cols>${widths.map((wd, c) => `<col min="${c + 1}" max="${c + 1}" width="${wd}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData></worksheet>`;
  });
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 });
}
