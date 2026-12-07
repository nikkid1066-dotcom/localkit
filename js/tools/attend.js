// Attendance tools: a printable monthly attendance sheet (PDF, Excel, PNG) and a day-by-day attendance register
// that keeps its data in this browser only (localStorage), with monthly percentages and export.
import { html, esc, download, store, toast, tiles, vendorImport } from "../ui.js";
import { writeXlsx } from "../lib/xlsx.js";
import { renderTable } from "./sheet.js";

export const IMPLEMENTED = ["attendance-sheet-maker", "attendance-register"];
const NAMES = "Aarav Sharma\nDiya Patel\nKabir Singh\nMeera Iyer\nRohan Das\nSara Khan\nVivaan Gupta\nAnaya Reddy";
const pad = (n) => String(n).padStart(2, "0");
const ymNow = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const daysIn = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); };
const dow = (ym, d) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
const monthName = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }); };
const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function mount(root, { tool }) { return tool.id === "attendance-sheet-maker" ? maker(root) : register(root); }

function maker(root) {
  const S = store.get("att:maker", {});
  const el = html(`<div class="shw">
    <div class="ctrls">
      <label class="fld"><span>School / organisation</span><input id="org" value="${esc(S.org ?? "Sunrise Public School")}"></label>
      <label class="fld"><span>Class / team</span><input id="cls" value="${esc(S.cls ?? "Class 10-A")}"></label>
      <label class="fld"><span>Teacher / in charge</span><input id="tch" value="${esc(S.tch ?? "")}" placeholder="optional"></label>
      <label class="fld"><span>Month</span><input type="month" id="ym" value="${esc(S.ym ?? ymNow())}"></label>
      <label class="fld"><span>Days off</span><select id="off"><option value="0">Sundays</option><option value="06">Saturdays and Sundays</option><option value="">None</option><option value="5">Fridays</option><option value="56">Fridays and Saturdays</option></select></label>
      <label class="fld"><span>Holidays (day numbers)</span><input id="hol" value="${esc(S.hol ?? "")}" placeholder="e.g. 15, 25"></label>
      <label class="fld chk"><input type="checkbox" id="roll" ${S.roll !== false ? "checked" : ""}><span>Roll number column</span></label>
      <label class="fld chk"><input type="checkbox" id="tot" ${S.tot !== false ? "checked" : ""}><span>Present / Absent / % columns</span></label>
    </div>
    <label class="fld wide"><span>Names (one per line)</span><textarea id="names" rows="8">${esc(S.names ?? NAMES)}</textarea></label>
    <p class="status" id="st"></p>
    <div class="sh-prev"><canvas id="cv"></canvas></div>
    <div class="bar"><button class="btn primary" id="pdf">Download PDF (print)</button><button class="btn" id="xlsx">Download Excel</button><button class="btn ghost" id="png">Download PNG</button></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  $("#off").value = S.off ?? "0";
  const val = () => ({ org: $("#org").value, cls: $("#cls").value, tch: $("#tch").value, ym: $("#ym").value || ymNow(), off: $("#off").value, hol: $("#hol").value, roll: $("#roll").checked, tot: $("#tot").checked, names: $("#names").value });
  function grid() {
    const o = val(), n = daysIn(o.ym), names = o.names.split("\n").map((s) => s.trim()).filter(Boolean);
    const hol = new Set(o.hol.split(/[\s,;]+/).map(Number).filter((x) => x >= 1 && x <= n)), off = new Set([...o.off].map(Number));
    const closed = (d) => off.has(dow(o.ym, d)) || hol.has(d);
    const head = [...(o.roll ? ["No."] : []), "Name", ...Array.from({ length: n }, (_, i) => `${i + 1}`), ...(o.tot ? ["P", "A", "%"] : [])];
    const sub = [...(o.roll ? [""] : []), "", ...Array.from({ length: n }, (_, i) => DOW[dow(o.ym, i + 1)]), ...(o.tot ? ["", "", ""] : [])];
    const rows = names.map((nm, i) => [...(o.roll ? [i + 1] : []), nm, ...Array.from({ length: n }, (_, d) => (closed(d + 1) ? (hol.has(d + 1) ? "H" : "–") : "")), ...(o.tot ? ["", "", ""] : [])]);
    const first = o.roll ? 2 : 1;
    return { o, n, head, sub, rows, first, closed, working: Array.from({ length: n }, (_, d) => d + 1).filter((d) => !closed(d)).length };
  }
  let cv;
  function render() {
    store.set("att:maker", val());
    const G = grid(), styles = [[], [], ...G.rows.map(() => [])], gray = "#e5e7eb";
    for (let d = 1; d <= G.n; d++) if (G.closed(d)) styles.forEach((r) => (r[G.first + d - 1] = { fill: gray }));
    cv = renderTable({ rows: [G.head, G.sub, ...G.rows], styles, merges: [] }, { theme: "excel", font: 12, header: true, grid: true, title: `${G.o.org} · ${G.o.cls} · Attendance ${monthName(G.o.ym)}`, scale: 2, maxCol: 220 });
    const c = $("#cv"); c.width = cv.width; c.height = cv.height; c.getContext("2d").drawImage(cv, 0, 0);
    $("#st").textContent = `${G.rows.length} names · ${G.working} working days in ${monthName(G.o.ym)}`;
  }
  el.addEventListener("input", (() => { let t; return () => { clearTimeout(t); t = setTimeout(render, 150); }; })());
  el.addEventListener("change", render);
  $("#png").onclick = () => cv.toBlob((b) => download(b, `attendance-${val().ym}.png`, "image/png"));
  $("#xlsx").onclick = async () => { const G = grid(); const rows = [[`${G.o.org} · ${G.o.cls} · ${monthName(G.o.ym)}`], G.head, G.sub, ...G.rows]; download(new Blob([await writeXlsx([{ name: G.o.ym, rows }], { boldHeader: true })]), `attendance-${G.o.ym}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); };
  $("#pdf").onclick = async () => {
    const G = grid(), { PDFDocument, StandardFonts, rgb } = await vendorImport("pdf-lib.esm.min.js"), doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), W = 841.89, H = 595.28, m = 24;
    const clean = (s) => String(s).replace(/[^\x20-\x7e -ÿ]/g, "?").replace("–", "-");
    const nameW = Math.min(150, Math.max(80, ...G.rows.map((r) => font.widthOfTextAtSize(clean(r[G.first - 1]), 8) + 8))), rollW = G.o.roll ? 24 : 0, totW = G.o.tot ? 22 * 3 : 0;
    const dayW = (W - 2 * m - nameW - rollW - totW) / G.n, rowH = 16, perPage = Math.floor((H - 2 * m - 70) / rowH) - 2;
    for (let p = 0; p * perPage < Math.max(1, G.rows.length); p++) {
      const page = doc.addPage([W, H]); let y = H - m;
      page.drawText(clean(G.o.org), { x: m, y: y - 14, size: 14, font: bold }); page.drawText(clean(`${G.o.cls} · Attendance for ${monthName(G.o.ym)}`.replace("·", "-")), { x: m, y: y - 30, size: 10, font });
      if (G.o.tch) page.drawText(clean("Teacher: " + G.o.tch), { x: W - m - 200, y: y - 30, size: 10, font });
      page.drawText(`Working days: ${G.working}    P = present, A = absent, L = leave, H = holiday`, { x: m, y: y - 44, size: 8, font, color: rgb(0.35, 0.35, 0.35) });
      y -= 56;
      const cols = [...(G.o.roll ? [rollW] : []), nameW, ...Array(G.n).fill(dayW), ...(G.o.tot ? [22, 22, 22] : [])], xs = [m]; cols.forEach((w) => xs.push(xs.at(-1) + w));
      const body = [G.head, G.sub, ...G.rows.slice(p * perPage, (p + 1) * perPage)];
      body.forEach((r, ri) => {
        const yy = y - (ri + 1) * rowH;
        for (let d = 1; d <= G.n; d++) if (G.closed(d)) page.drawRectangle({ x: xs[G.first + d - 1], y: yy, width: dayW, height: rowH, color: rgb(0.9, 0.9, 0.92) });
        if (ri < 2) page.drawRectangle({ x: m, y: yy, width: xs.at(-1) - m, height: rowH, color: rgb(0.95, 0.95, 0.96), opacity: 0.6 });
        r.forEach((c, ci) => { const t = clean(c ?? ""); if (!t) return; const f = ri < 2 ? bold : font, sz = ri === 1 ? 6 : 7.5, w = f.widthOfTextAtSize(t, sz); page.drawText(t, { x: ci === G.first - 1 ? xs[ci] + 3 : xs[ci] + (cols[ci] - w) / 2, y: yy + 5, size: sz, font: f }); });
      });
      const rowsN = body.length, top = y, bot = y - rowsN * rowH;
      for (let i = 0; i <= rowsN; i++) page.drawLine({ start: { x: m, y: top - i * rowH }, end: { x: xs.at(-1), y: top - i * rowH }, thickness: 0.4 });
      xs.forEach((x) => page.drawLine({ start: { x, y: top }, end: { x, y: bot }, thickness: 0.4 }));
      page.drawText("Signature: ____________________", { x: W - m - 180, y: m, size: 9, font });
    }
    download(new Blob([await doc.save()], { type: "application/pdf" }), `attendance-${G.o.ym}.pdf`, "application/pdf");
  };
  render();
}

function register(root) {
  const K = "att:register";
  let D = store.get(K, null) || { classes: { "Class 10-A": { names: NAMES.split("\n"), marks: {} } }, cur: "Class 10-A" };
  const save = () => store.set(K, D);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const el = html(`<div class="shw">
    <div class="ctrls"><label class="fld"><span>Class / group</span><select id="cls"></select></label><button class="btn sm ghost" id="newc">+ New class</button><button class="btn sm ghost" id="delc">Delete class</button>
      <label class="fld"><span>Date</span><input type="date" id="dt" value="${today()}"></label><button class="btn sm" id="allp">Mark all present</button></div>
    <div class="att-list" id="list"></div>
    <details><summary>Edit names</summary><label class="fld wide"><span>One name per line (keep the order to keep past marks)</span><textarea id="names" rows="8"></textarea></label><button class="btn sm" id="savenames">Save names</button></details>
    <h3 class="ai-h">Month summary</h3>
    <div class="ctrls"><label class="fld"><span>Month</span><input type="month" id="ym" value="${ymNow()}"></label><button class="btn sm" id="csv">Download CSV</button><button class="btn sm" id="xlsx">Download Excel</button><button class="btn sm ghost" id="bk">Backup (JSON)</button><label class="btn sm ghost">Restore<input type="file" id="rs" accept=".json" hidden></label></div>
    <div id="sum"></div><div class="dtable-wrap" id="tbl"></div>
    <p class="muted">Saved in this browser only. Use Backup to move it to another device.</p></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), C = () => D.classes[D.cur];
  const opts = () => { $("#cls").innerHTML = Object.keys(D.classes).map((c) => `<option ${c === D.cur ? "selected" : ""}>${esc(c)}</option>`).join(""); $("#names").value = C().names.join("\n"); };
  const STATES = [["P", "Present"], ["A", "Absent"], ["L", "Leave"], ["", "—"]];
  function list() {
    const day = C().marks[$("#dt").value] || {};
    $("#list").innerHTML = C().names.map((n, i) => `<div class="att-row"><span class="att-n">${i + 1}. ${esc(n)}</span><span class="att-b">${STATES.slice(0, 3).map(([k, l]) => `<button class="btn sm ${day[i] === k ? "on att-" + k : "ghost"}" data-i="${i}" data-k="${k}" title="${l}">${k}</button>`).join("")}</span></div>`).join("") || `<p class="muted">Add names below.</p>`;
  }
  function summary() {
    const ym = $("#ym").value || ymNow(), dates = Object.keys(C().marks).filter((d) => d.startsWith(ym)).sort();
    const rows = C().names.map((n, i) => { let p = 0, a = 0, l = 0; for (const d of dates) { const k = C().marks[d][i]; if (k === "P") p++; else if (k === "A") a++; else if (k === "L") l++; } const t = p + a + l; return [i + 1, n, p, a, l, t ? Math.round((p / t) * 1000) / 10 : 0]; });
    const avg = rows.length ? rows.reduce((s, r) => s + r[5], 0) / rows.length : 0;
    $("#sum").innerHTML = tiles([["Days marked", String(dates.length)], ["Average attendance", avg.toFixed(1) + "%"], ["Below 75%", String(rows.filter((r) => r[5] < 75 && r[2] + r[3] + r[4]).length)]]);
    $("#tbl").innerHTML = `<table class="dtable"><thead><tr><th>No.</th><th>Name</th><th>Present</th><th>Absent</th><th>Leave</th><th>%</th></tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, j) => `<td${j > 1 ? ' style="text-align:right"' : ""}${j === 5 && x < 75 && r[2] + r[3] + r[4] ? ' class="att-low"' : ""}>${esc(String(x))}${j === 5 ? "%" : ""}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    return { ym, dates, rows };
  }
  const refresh = () => { opts(); list(); summary(); };
  $("#list").onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; const d = $("#dt").value, m = (C().marks[d] ??= {}); m[b.dataset.i] = m[b.dataset.i] === b.dataset.k ? "" : b.dataset.k; save(); list(); summary(); };
  $("#allp").onclick = () => { const m = (C().marks[$("#dt").value] ??= {}); C().names.forEach((_, i) => { if (!m[i]) m[i] = "P"; }); save(); list(); summary(); };
  $("#dt").onchange = list; $("#ym").onchange = summary;
  $("#cls").onchange = (e) => { D.cur = e.target.value; save(); refresh(); };
  $("#newc").onclick = () => { let n = "Class " + (Object.keys(D.classes).length + 1); while (D.classes[n]) n += "+"; D.classes[n] = { names: [], marks: {} }; D.cur = n; save(); refresh(); el.querySelector("details").open = true; toast("New class added. Rename it by editing names; class name: " + n); };
  $("#delc").onclick = () => { if (Object.keys(D.classes).length < 2) return toast("Keep at least one class"); if (!confirm(`Delete ${D.cur} and all its marks?`)) return; delete D.classes[D.cur]; D.cur = Object.keys(D.classes)[0]; save(); refresh(); };
  $("#savenames").onclick = () => { C().names = $("#names").value.split("\n").map((s) => s.trim()).filter(Boolean); save(); refresh(); toast("Names saved"); };
  const table = () => { const s = summary(); return [["No.", "Name", ...s.dates, "Present", "Absent", "Leave", "%"], ...C().names.map((n, i) => [i + 1, n, ...s.dates.map((d) => C().marks[d][i] || ""), ...s.rows[i].slice(2)])]; };
  $("#csv").onclick = () => download(table().map((r) => r.map((x) => (/[",\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(",")).join("\n"), `attendance-${D.cur}-${$("#ym").value}.csv`.replace(/\s+/g, "-"), "text/csv");
  $("#xlsx").onclick = async () => download(new Blob([await writeXlsx([{ name: $("#ym").value, rows: table() }])]), `attendance-${D.cur}-${$("#ym").value}.xlsx`.replace(/\s+/g, "-"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  $("#bk").onclick = () => download(JSON.stringify(D, null, 1), "attendance-backup.json", "application/json");
  $("#rs").onchange = async (e) => { try { const x = JSON.parse(await e.target.files[0].text()); if (!x.classes) throw 0; D = x; save(); refresh(); toast("Restored"); } catch { toast("That isn't an attendance backup"); } };
  refresh();
}
