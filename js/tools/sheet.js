// Spreadsheet tools: open .xlsx (or CSV) → view, image, PDF, CSV, JSON, HTML; and CSV / JSON → .xlsx. All local.
import { html, esc, copy, download, toast, dropzone, vendorImport, store } from "../ui.js";
import { readXlsx, writeXlsx, cellText, colName, isXlsx } from "../lib/xlsx.js";
import { parseCSV, toCSV, isNum, findRecords, recordsToTable } from "../lib/data-core.js";

const READERS = ["excel-viewer", "excel-to-image", "excel-to-csv", "excel-to-json", "excel-to-html-table", "excel-to-pdf", "csv-to-image"];
const WRITERS = ["csv-to-excel", "json-to-excel"];
export const IMPLEMENTED = [...READERS, ...WRITERS];

const SAMPLE_ROWS = [["Roll No", "Student", "Class", "Maths", "Science", "English", "Total", "Result"], [1, "Aarav Sharma", "10-A", 92, 88, 79, 259, "Pass"], [2, "Diya Patel", "10-A", 67, 74, 81, 222, "Pass"], [3, "Kabir Singh", "10-B", 45, 52, 38, 135, "Retest"], [4, "Meera Iyer", "10-B", 98, 95, 91, 284, "Distinction"], [5, "Rohan Das", "10-A", 73, 69, 77, 219, "Pass"], [6, "Sara Khan", "10-B", 84, 90, 86, 260, "Pass"]];
const SAMPLE_CSV = toCSV(SAMPLE_ROWS);
const SAMPLE_JSON = JSON.stringify(SAMPLE_ROWS.slice(1).map((r) => Object.fromEntries(SAMPLE_ROWS[0].map((h, i) => [h, r[i]]))), null, 2);

// ---------- table → canvas ----------
const THEMES = {
  excel: { bg: "#ffffff", ink: "#1f2328", grid: "#d0d7de", head: "#f3f4f6", headInk: "#111827", hdrBg: "#e9ecef", hdrInk: "#6b7280", zebra: null, accent: "#217346" },
  clean: { bg: "#ffffff", ink: "#1e293b", grid: "#e2e8f0", head: "#4f46e5", headInk: "#ffffff", hdrBg: "#f8fafc", hdrInk: "#94a3b8", zebra: "#f8fafc", accent: "#4f46e5" },
  dark: { bg: "#0f172a", ink: "#e2e8f0", grid: "#334155", head: "#1e293b", headInk: "#f8fafc", hdrBg: "#111827", hdrInk: "#64748b", zebra: "#131c31", accent: "#38bdf8" },
  green: { bg: "#ffffff", ink: "#14532d", grid: "#bbf7d0", head: "#16a34a", headInk: "#ffffff", hdrBg: "#f0fdf4", hdrInk: "#4ade80", zebra: "#f0fdf4", accent: "#16a34a" },
  mono: { bg: "#ffffff", ink: "#000000", grid: "#000000", head: "#ffffff", headInk: "#000000", hdrBg: "#ffffff", hdrInk: "#666666", zebra: null, accent: "#000000" },
};
export function renderTable(sheet, o = {}) {
  const T = THEMES[o.theme] || THEMES.excel, fs = o.font || 14, pad = Math.round(fs * 0.6), lh = Math.round(fs * 1.9), scale = o.scale || 2;
  const rows = sheet.rows.slice(0, o.maxRows || 1000), styles = sheet.styles || [], merges = sheet.merges || [];
  const ncol = Math.max(1, ...rows.map((r) => r.length)), meas = document.createElement("canvas").getContext("2d"), font = (b, i, sz = fs) => `${i ? "italic " : ""}${b ? 600 : 400} ${sz}px Inter, "Segoe UI", Arial, sans-serif`;
  const covered = new Set(); for (const m of merges) for (let r = m.r0; r <= m.r1; r++) for (let c = m.c0; c <= m.c1; c++) if (r !== m.r0 || c !== m.c0) covered.add(r + ":" + c);
  const widths = Array.from({ length: ncol }, (_, c) => { let w = 40; rows.forEach((r, ri) => { if (covered.has(ri + ":" + c) || merges.some((m) => m.r0 === ri && m.c0 === c && m.c1 > c)) return; const s = styles[ri]?.[c]; meas.font = font(s?.b || (o.header && ri === 0), s?.i); w = Math.max(w, meas.measureText(cellText(r[c])).width + pad * 2); }); return Math.min(o.maxCol || 420, Math.ceil(w)); });
  const hw = o.headers ? Math.max(36, String(rows.length).length * fs * 0.7 + pad * 2) : 0, hh = o.headers ? lh : 0;
  const title = o.title ? lh * 1.4 : 0, W = hw + widths.reduce((a, b) => a + b, 0) + 1, H = title + hh + rows.length * lh + 1;
  const cv = document.createElement("canvas"); cv.width = Math.ceil(W * scale); cv.height = Math.ceil(H * scale);
  if (cv.width * cv.height > 160e6) throw new Error("This sheet is too big for one image. Lower the row limit.");
  const g = cv.getContext("2d"); g.scale(scale, scale); g.fillStyle = T.bg; g.fillRect(0, 0, W, H); g.textBaseline = "middle";
  if (title) { g.fillStyle = T.ink; g.font = font(true, false, fs * 1.25); g.fillText(o.title, 4, title / 2); }
  const xs = [hw]; widths.forEach((w) => xs.push(xs.at(-1) + w));
  const y0 = title + hh;
  if (o.headers) {
    g.fillStyle = T.hdrBg; g.fillRect(0, title, W, hh); g.fillRect(0, title, hw, H - title); g.fillStyle = T.hdrInk; g.font = font(false, false, fs * 0.85); g.textAlign = "center";
    widths.forEach((w, c) => g.fillText(colName(c), xs[c] + w / 2, title + hh / 2)); rows.forEach((_, r) => g.fillText(String(r + 1), hw / 2, y0 + r * lh + lh / 2));
  }
  rows.forEach((row, r) => {
    const y = y0 + r * lh, isHead = o.header && r === 0;
    if (isHead) { g.fillStyle = T.head; g.fillRect(hw, y, W - hw, lh); } else if (T.zebra && r % 2 === 0) { g.fillStyle = T.zebra; g.fillRect(hw, y, W - hw, lh); }
    for (let c = 0; c < ncol; c++) {
      if (covered.has(r + ":" + c)) continue;
      const m = merges.find((mm) => mm.r0 === r && mm.c0 === c), cw = m ? xs[Math.min(ncol, m.c1 + 1)] - xs[c] : widths[c], ch = m ? (m.r1 - m.r0 + 1) * lh : lh, s = styles[r]?.[c], v = row[c];
      if (s?.fill && !isHead) { g.fillStyle = s.fill; g.fillRect(xs[c], y, cw, ch); }
      const t = cellText(v); if (!t) continue;
      g.font = font(isHead || s?.b, s?.i); g.fillStyle = isHead ? T.headInk : s?.color && s.color !== "#000000" && o.theme !== "dark" ? s.color : T.ink;
      const num = typeof v === "number" || (typeof v === "string" && isNum(v)), al = s?.align || (num && !isHead ? "right" : m ? "center" : "left");
      g.textAlign = al === "right" ? "right" : al === "center" || al === "centerContinuous" ? "center" : "left";
      const tx = g.textAlign === "right" ? xs[c] + cw - pad : g.textAlign === "center" ? xs[c] + cw / 2 : xs[c] + pad;
      g.save(); g.beginPath(); g.rect(xs[c], y, cw, ch); g.clip(); g.fillText(t, tx, y + ch / 2); g.restore();
    }
  });
  if (o.grid !== false) {
    g.strokeStyle = T.grid; g.lineWidth = 1; g.beginPath();
    for (let r = 0; r <= rows.length; r++) { const y = Math.round(y0 + r * lh) + 0.5; g.moveTo(hw, y); g.lineTo(W, y); }
    xs.forEach((x) => { g.moveTo(Math.round(x) + 0.5, title + (o.headers ? 0 : 0)); g.lineTo(Math.round(x) + 0.5, H); });
    if (o.headers) { g.moveTo(0, title + hh + 0.5); g.lineTo(hw, title + hh + 0.5); }
    g.stroke();
    // clear grid lines inside merged cells
    for (const m of merges) { if (m.r0 >= rows.length) continue; const x = xs[m.c0] + 1, y = y0 + m.r0 * lh + 1, w = xs[Math.min(ncol, m.c1 + 1)] - xs[m.c0] - 1, h = (Math.min(rows.length - 1, m.r1) - m.r0 + 1) * lh - 1; const s = styles[m.r0]?.[m.c0]; g.fillStyle = s?.fill || T.bg; g.fillRect(x, y, w, h); const t = cellText(rows[m.r0][m.c0]); g.font = font(s?.b, s?.i); g.fillStyle = T.ink; g.textAlign = "center"; g.fillText(t, x + w / 2, y + h / 2); }
  }
  return cv;
}

// ---------- shared reading ----------
async function readAny(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isXlsx(bytes)) return readXlsx(bytes);
  if (/\.xls$/i.test(file.name) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) return readXlsx(bytes); // throws a helpful message
  const text = new TextDecoder().decode(bytes);
  return { sheets: [{ name: file.name.replace(/\.[^.]+$/, ""), rows: parseCSV(text).rows, styles: [], merges: [] }] };
}
const valuesOf = (sheet) => sheet.rows.map((r) => r.map((v) => (v && typeof v === "object" ? v.text : v)));
const trimEmpty = (rows) => { rows = rows.filter((r) => r.some((v) => v != null && v !== "")); const w = Math.max(0, ...rows.map((r) => { let i = r.length; while (i && (r[i - 1] == null || r[i - 1] === "")) i--; return i; })); return rows.map((r) => r.slice(0, w)); };

export default function mount(root, { tool }) {
  return WRITERS.includes(tool.id) ? writer(root, tool) : reader(root, tool);
}

function reader(root, tool) {
  const id = tool.id, csvIn = id === "csv-to-image", visual = ["excel-to-image", "csv-to-image", "excel-to-pdf"].includes(id), textOut = ["excel-to-csv", "excel-to-json", "excel-to-html-table"].includes(id);
  const el = html(`<div class="shw">
    <div class="sh-in"></div>
    <div class="bar sh-tabs" hidden></div>
    <div class="ctrls sh-opts">
      ${visual ? `<label class="fld"><span>Style</span><select id="theme"><option value="excel">Spreadsheet</option><option value="clean">Clean (purple header)</option><option value="green">Green</option><option value="dark">Dark</option><option value="mono">Black & white</option></select></label>
      <label class="fld"><span>Text size</span><select id="font"><option value="12">Small</option><option value="14" selected>Medium</option><option value="18">Large</option></select></label>
      <label class="fld chk"><input type="checkbox" id="hdr" checked><span>First row is a header</span></label>
      <label class="fld chk"><input type="checkbox" id="rc"><span>Show A B C / 1 2 3</span></label>
      <label class="fld chk"><input type="checkbox" id="grid" checked><span>Grid lines</span></label>
      <label class="fld"><span>Title (optional)</span><input id="ttl" placeholder="e.g. Class 10 results"></label>
      <label class="fld"><span>Rows (max)</span><input type="number" id="maxr" value="300" min="1" max="5000"></label>` : ""}
      ${id === "excel-to-json" ? `<label class="fld"><span>Shape</span><select id="shape"><option value="objects">Array of objects (header row → keys)</option><option value="arrays">Array of rows</option><option value="all">All sheets (by name)</option></select></label>` : ""}
      ${id === "excel-to-csv" ? `<label class="fld"><span>Delimiter</span><select id="delim"><option value=",">Comma</option><option value=";">Semicolon</option><option value="\t">Tab</option></select></label>` : ""}
      ${textOut || id === "excel-viewer" ? `<label class="fld chk"><input type="checkbox" id="skip" checked><span>Skip empty rows</span></label>` : ""}
    </div>
    ${csvIn ? `<label class="fld wide"><span>Paste CSV, TSV or a table copied from Excel / Sheets</span><textarea id="csv" rows="7" spellcheck="false"></textarea></label>` : ""}
    <p class="status" id="st" role="status"></p>
    ${visual ? `<div class="sh-prev"><canvas id="cv"></canvas></div><div class="bar"><button class="btn primary" id="dl">${id === "excel-to-pdf" ? "Download PDF" : "Download PNG"}</button>${id !== "excel-to-pdf" ? `<button class="btn" id="jpg">Download JPG</button><button class="btn ghost" id="cp">Copy image</button>` : `<label class="fld"><span>Page</span><select id="psize"><option value="a4">A4</option><option value="letter">Letter</option></select></label><label class="fld"><span>Orientation</span><select id="orient"><option value="auto">Auto</option><option value="p">Portrait</option><option value="l">Landscape</option></select></label>`}</div>` : ""}
    ${textOut ? `<div class="pane"><div class="pane-h"><label for="out">Result</label><span class="pane-a"><span class="stats"></span><button class="btn sm" id="cpy">Copy</button><button class="btn ghost sm" id="dlt">Download</button></span></div><textarea id="out" readonly rows="14"></textarea></div>` : ""}
    ${id === "excel-viewer" ? `<div class="dtable-wrap sh-view"></div>` : ""}
  </div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), status = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };
  let book = null, si = 0, fname = "sheet", canvasOut = null;
  const v = (k) => { const i = $("#" + k); return !i ? undefined : i.type === "checkbox" ? i.checked : i.value; };
  if (!csvIn) dropzone($(".sh-in"), { accept: ".xlsx,.xlsm,.csv,.tsv,.txt", label: "Drop an Excel file (.xlsx) or CSV here, or choose one", onFiles: async (fl) => { try { status("Reading…"); fname = fl[0].name.replace(/\.[^.]+$/, ""); book = await readAny(fl[0]); si = 0; tabs(); render(); } catch (e) { status("✗ " + e.message, "bad"); } } });
  function tabs() { const t = $(".sh-tabs"); t.hidden = !book || book.sheets.length < 2; t.innerHTML = (book?.sheets || []).map((s, i) => `<button class="btn sm ${i === si ? "primary" : "ghost"}" data-s="${i}">${esc(s.name)}</button>`).join(""); }
  $(".sh-tabs").onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) { si = +b.dataset.s; tabs(); render(); } };
  function render() {
    if (csvIn) { const rows = parseCSV($("#csv").value.trim()).rows; book = { sheets: [{ name: "Table", rows, styles: [], merges: [] }] }; }
    const sh = book?.sheets[si]; if (!sh) { status("This file has no sheets", "bad"); return; }
    try {
      const vals = valuesOf(sh), rows = v("skip") === false ? vals : trimEmpty(vals);
      if (visual) {
        const s = { ...sh, rows: sh.rows.slice(0, +v("maxr") || 300) };
        canvasOut = renderTable(s, { theme: v("theme"), font: +v("font"), header: v("hdr"), headers: v("rc"), grid: v("grid"), title: v("ttl").trim(), scale: 2 });
        const cv = $("#cv"); cv.width = canvasOut.width; cv.height = canvasOut.height; cv.getContext("2d").drawImage(canvasOut, 0, 0);
        status(`${sh.rows.length} rows × ${Math.max(0, ...sh.rows.map((r) => r.length))} columns${sh.rows.length > (+v("maxr") || 300) ? ` (first ${v("maxr")} shown)` : ""} · image ${canvasOut.width}×${canvasOut.height}px`);
      } else if (textOut) {
        let out;
        if (id === "excel-to-csv") out = toCSV(rows.map((r) => r.map(cellText)), { delimiter: v("delim") });
        else if (id === "excel-to-json") {
          const asObjects = (rs) => { const [h, ...b] = rs; const keys = (h || []).map((k, i) => cellText(k) || `column${i + 1}`); return b.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? null]))); };
          out = JSON.stringify(v("shape") === "arrays" ? rows : v("shape") === "all" ? Object.fromEntries(book.sheets.map((s) => [s.name, asObjects(trimEmpty(valuesOf(s)))])) : asObjects(rows), null, 2);
        } else { const e = (x) => esc(cellText(x)); const [h, ...b] = rows; out = `<table>\n  <thead>\n    <tr>${(h || []).map((x) => `<th>${e(x)}</th>`).join("")}</tr>\n  </thead>\n  <tbody>\n${b.map((r) => `    <tr>${r.map((x) => `<td>${e(x)}</td>`).join("")}</tr>`).join("\n")}\n  </tbody>\n</table>`; }
        $("#out").value = out; $(".stats").textContent = `${rows.length} rows`; status(`Sheet “${sh.name}”`);
      } else {
        const w = Math.max(1, ...rows.map((r) => r.length));
        $(".sh-view").innerHTML = `<table class="dtable"><thead><tr><th></th>${Array.from({ length: w }, (_, c) => `<th>${colName(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 2000).map((r, ri) => `<tr><th>${ri + 1}</th>${Array.from({ length: w }, (_, c) => { const s = sh.styles?.[ri]?.[c]; return `<td style="${s?.b ? "font-weight:600;" : ""}${s?.fill ? `background:${s.fill};color:#111;` : ""}${typeof r[c] === "number" ? "text-align:right;" : ""}">${esc(cellText(r[c]))}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
        status(`Sheet “${sh.name}” · ${rows.length} rows × ${w} columns${rows.length > 2000 ? " (first 2,000 shown)" : ""}`);
      }
    } catch (e) { status("✗ " + e.message, "bad"); }
  }
  el.querySelector(".sh-opts").addEventListener("change", render);
  el.querySelector(".sh-opts").addEventListener("input", (e) => { if (e.target.id === "ttl") render(); });
  if (csvIn) { $("#csv").value = store.get("in:csv-to-image", SAMPLE_CSV); let t; $("#csv").addEventListener("input", () => { store.set("in:csv-to-image", $("#csv").value.slice(0, 200000)); clearTimeout(t); t = setTimeout(render, 200); }); }
  const blob = (type, q) => new Promise((r) => canvasOut.toBlob(r, type, q));
  $("#dl")?.addEventListener("click", async () => {
    if (!canvasOut) return;
    if (id !== "excel-to-pdf") return download(await blob("image/png"), `${fname}.png`, "image/png");
    const { PDFDocument } = await vendorImport("pdf-lib.esm.min.js"), doc = await PDFDocument.create();
    let [W, H] = $("#psize").value === "letter" ? [612, 792] : [595.28, 841.89];
    const o = $("#orient").value; if (o === "l" || (o === "auto" && canvasOut.width > canvasOut.height * 1.1)) [W, H] = [H, W];
    const m = 28, s = Math.min(1, (W - 2 * m) / (canvasOut.width / 2)) / 2, sliceH = Math.floor((H - 2 * m) / s);
    for (let y = 0; y < canvasOut.height; y += sliceH) {
      const h = Math.min(sliceH, canvasOut.height - y), c = document.createElement("canvas"); c.width = canvasOut.width; c.height = h; c.getContext("2d").drawImage(canvasOut, 0, -y);
      const im = await doc.embedPng(new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/png"))).arrayBuffer()));
      doc.addPage([W, H]).drawImage(im, { x: m, y: H - m - h * s, width: c.width * s, height: h * s });
    }
    download(new Blob([await doc.save()], { type: "application/pdf" }), `${fname}.pdf`, "application/pdf");
  });
  $("#jpg")?.addEventListener("click", async () => canvasOut && download(await blob("image/jpeg", 0.92), `${fname}.jpg`, "image/jpeg"));
  $("#cp")?.addEventListener("click", async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob("image/png") })]); toast("Image copied"); } catch { toast("Copying images is blocked here. Use Download."); } });
  $("#cpy")?.addEventListener("click", () => copy($("#out").value));
  $("#dlt")?.addEventListener("click", () => download($("#out").value, `${fname}.${{ "excel-to-csv": "csv", "excel-to-json": "json", "excel-to-html-table": "html" }[id]}`, id === "excel-to-json" ? "application/json" : "text/plain"));
  // sample workbook (round-trips through the writer so both halves are exercised)
  if (csvIn) render();
  else (async () => { try { book = await readXlsx(await writeXlsx([{ name: "Results", rows: SAMPLE_ROWS }, { name: "Summary", rows: [["Class", "Students", "Average"], ["10-A", 3, 233.3], ["10-B", 3, 226.3]] }])); fname = "sample"; tabs(); render(); status($("#st").textContent + " · sample file, drop your own above"); } catch (e) { status("✗ " + e.message, "bad"); } })();
}

function writer(root, tool) {
  const isJson = tool.id === "json-to-excel", key = "in:" + tool.id;
  const el = html(`<div class="shw">
    <label class="fld wide"><span>${isJson ? "Paste JSON (an array of objects, or an object holding one)" : "Paste CSV / TSV, or a table copied from a web page or Sheets"}</span><textarea id="in" rows="10" spellcheck="false"></textarea></label>
    <div class="ctrls"><label class="btn ghost">Open file<input type="file" id="f" accept="${isJson ? ".json,.ndjson,.txt" : ".csv,.tsv,.txt"}" hidden></label>
      <label class="fld"><span>Sheet name</span><input id="name" value="Sheet1"></label>
      <label class="fld chk"><input type="checkbox" id="bold" checked><span>Bold, frozen header row</span></label>
      <label class="fld chk"><input type="checkbox" id="nums" checked><span>Store numbers as numbers</span></label></div>
    <p class="status" id="st" role="status"></p>
    <div class="bar"><button class="btn primary" id="go">Download .xlsx</button></div>
    <div class="dtable-wrap sh-view"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), status = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };
  $("#in").value = store.get(key, isJson ? SAMPLE_JSON : SAMPLE_CSV);
  const rowsNow = () => {
    let rows;
    if (isJson) { const { records } = findRecords($("#in").value); const t = recordsToTable(records); rows = [t.headers, ...t.rows]; }
    else rows = parseCSV($("#in").value.trim()).rows;
    if ($("#nums").checked) rows = rows.map((r, ri) => r.map((x) => (ri > 0 || !$("#bold").checked) && typeof x === "string" && isNum(x) && !/^0\d/.test(x.trim()) && x.trim().length < 16 ? Number(x) : x));
    return rows;
  };
  const preview = () => { try { const rows = rowsNow(); $(".sh-view").innerHTML = `<table class="dtable">${rows.slice(0, 200).map((r, i) => `<tr>${r.map((x) => `<${i === 0 && $("#bold").checked ? "th" : "td"}${typeof x === "number" ? ' style="text-align:right"' : ""}>${esc(cellText(x))}</${i === 0 && $("#bold").checked ? "th" : "td"}>`).join("")}</tr>`).join("")}</table>`; status(`${rows.length} rows ready`); } catch (e) { status("✗ " + e.message, "bad"); } };
  let t; $("#in").addEventListener("input", () => { store.set(key, $("#in").value.slice(0, 200000)); clearTimeout(t); t = setTimeout(preview, 200); });
  el.querySelector(".ctrls").addEventListener("change", preview);
  $("#f").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; $("#in").value = await f.text(); $("#name").value = f.name.replace(/\.[^.]+$/, "").slice(0, 31); preview(); };
  $("#go").onclick = async () => { try { const bytes = await writeXlsx([{ name: $("#name").value || "Sheet1", rows: rowsNow() }], { boldHeader: $("#bold").checked }); download(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${($("#name").value || "sheet").replace(/[^\w.-]+/g, "-")}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); status("Saved", "ok"); } catch (e) { status("✗ " + e.message, "bad"); } };
  preview();
}
