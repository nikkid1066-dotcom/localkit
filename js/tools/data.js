// Data tools workbench: paste or open CSV / JSON / numbers → options (column pickers fill in from the data) →
// live result (table preview, report, chart) + text output to copy or download. Engine: js/lib/data-core.js.
import { html, esc, copy, download, controls, debounce, toast, store, tiles } from "../ui.js";
import * as D from "../lib/data-core.js";
import { renderChart, bins, regression } from "../lib/data-chart.js";

// ---------- sample data ----------
function salesSample() {
  const r = D.rng(2026), regions = ["North", "South", "East", "West"], reps = ["Ana Costa", "Ben Okafor", "Chen Wei", "Diya Patel", "Emeka Mensah", "Sara Kim"], prods = [["Desk Lamp", 39], ["Notebook", 6.5], ["Backpack", 59], ["Headphones", 89], ["Coffee Mug", 12]], ch = ["Online", "Retail", "Partner"];
  const rows = [["order_id", "date", "region", "sales_rep", "product", "units", "unit_price", "revenue", "channel"]];
  for (let i = 0; i < 48; i++) {
    const [p, price] = prods[Math.floor(r() * prods.length)], u = 1 + Math.floor(r() * 18), d = new Date(Date.UTC(2026, Math.floor(i / 8), 1 + Math.floor(r() * 27)));
    const row = [String(1001 + i), d.toISOString().slice(0, 10), regions[Math.floor(r() * 4)], reps[Math.floor(r() * reps.length)], p, String(u), price.toFixed(2), (u * price).toFixed(2), ch[Math.floor(r() * 3)]];
    if (i === 7) row[2] = ""; if (i === 13) row[8] = "N/A"; if (i === 21) row[3] = "  Chen Wei "; if (i === 30) row[5] = "";
    rows.push(row);
    if (i === 10 || i === 25) rows.push(row.slice());
  }
  return D.toCSV(rows);
}
const SALES = salesSample();
const JSON_SAMPLE = JSON.stringify({ store: "Corner Books", orders: [
  { id: 1, customer: { name: "Ana Costa", city: "Lisbon" }, items: ["Notebook", "Pen"], total: 14.5, paid: true, note: null },
  { id: 2, customer: { name: "Ben Okafor", city: "Lagos" }, items: ["Backpack"], total: 59, paid: false, note: "Gift wrap, \"blue\" paper" },
  { id: 3, customer: { name: "Chen Wei", city: "Taipei" }, items: [], total: 0, paid: true, note: "Cancelled; refunded" },
  { id: 4, customer: { name: "Diya Patel", city: "Pune" }, items: ["Headphones", "Case"], total: 104.99, paid: true },
] }, null, 2);
const BOOKS = JSON.stringify({ store: { book: [
  { category: "reference", author: "Nigel Rees", title: "Sayings of the Century", price: 8.95 },
  { category: "fiction", author: "Evelyn Waugh", title: "Sword of Honour", price: 12.99 },
  { category: "fiction", author: "Herman Melville", title: "Moby Dick", isbn: "0-553-21311-3", price: 8.99 },
  { category: "fiction", author: "J. R. R. Tolkien", title: "The Lord of the Rings", isbn: "0-395-19395-8", price: 22.99 },
], bicycle: { color: "red", price: 19.95 } } }, null, 2);
const NUMS = "12, 15, 15, 18, 21, 22, 22, 22, 25, 27, 29, 31, 34, 35, 38, 41, 44, 47, 52, 96";
const TSV = SALES.split("\n").slice(0, 12).map((l) => D.parseCSV(l, { delimiter: "," }).rows[0]?.join("\t") ?? "").join("\n");

// ---------- shared helpers ----------
const colIdx = (t, name) => t.headers.indexOf(name);
const numCols = (t) => D.profile(t).filter((p) => D.numericTypes.has(p.type)).map((p) => p.name);
const textCols = (t) => D.profile(t).filter((p) => !D.numericTypes.has(p.type)).map((p) => p.name);
function tableHtml(t, limit = 200, mark) {
  const rows = t.rows.slice(0, limit);
  return `<div class="dtable-wrap"><table class="dtable"><thead><tr><th class="rn">#</th>${t.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr${mark?.(r, i) ? ' class="mark"' : ""}><td class="rn">${i + 1}</td>${t.headers.map((_, j) => { const v = r[j] ?? ""; return `<td${D.MISSING.test(v) ? ' class="empty"' : D.isNum(v) ? ' class="num"' : ""}>${esc(v)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>${t.rows.length > limit ? `<p class="muted">Showing ${limit} of ${t.rows.length.toLocaleString()} rows. The download has all of them.</p>` : ""}`;
}
function sparkSvg(nums) { const b = bins(nums, Math.min(20, Math.max(5, Math.ceil(Math.sqrt(nums.length))))), m = Math.max(...b.counts, 1), w = 120 / b.counts.length; return `<svg class="spark" viewBox="0 0 120 32" width="120" height="32" aria-hidden="true">${b.counts.map((c, i) => `<rect x="${(i * w + 0.5).toFixed(1)}" y="${(32 - (c / m) * 30).toFixed(1)}" width="${Math.max(1, w - 1).toFixed(1)}" height="${((c / m) * 30).toFixed(1)}" rx="1"/>`).join("")}</svg>`; }
const TYPE_LABEL = { integer: "Whole numbers", number: "Numbers", boolean: "True / false", date: "Dates", email: "Emails", url: "URLs", text: "Text", empty: "Empty" };
function profileHtml(t) {
  return `<div class="dprof">${D.profile(t).map((p) => `<div class="dcol"><div class="dcol-h"><b>${esc(p.name)}</b><span class="pill">${TYPE_LABEL[p.type]}</span></div>
    <div class="dbar" title="${p.filled} filled, ${p.missing} missing"><i style="width:${p.count ? (100 * p.filled) / p.count : 0}%"></i></div>
    <small>${p.filled.toLocaleString()} filled${p.missing ? ` · <span class="warnc">${p.missing} missing</span>` : ""} · ${p.unique.toLocaleString()} unique</small>
    ${p.stats ? `${sparkSvg(p.stats.sorted)}<table class="mini"><tr><td>min</td><td>${D.fmt(p.stats.min)}</td><td>mean</td><td>${D.fmt(p.stats.mean)}</td></tr><tr><td>max</td><td>${D.fmt(p.stats.max)}</td><td>median</td><td>${D.fmt(p.stats.median)}</td></tr><tr><td>sum</td><td>${D.fmt(p.stats.sum)}</td><td>std dev</td><td>${D.fmt(p.stats.sdS)}</td></tr>${p.stats.outliers.length ? `<tr><td colspan="4" class="warnc">${p.stats.outliers.length} outlier${p.stats.outliers.length > 1 ? "s" : ""}: ${p.stats.outliers.slice(0, 5).map((x) => D.fmt(x)).join(", ")}</td></tr>` : ""}</table>`
      : `<ul class="topv">${p.top.map(([v, c]) => `<li><span>${esc(v.length > 28 ? v.slice(0, 27) + "…" : v)}</span><small>${c}</small></li>`).join("")}</ul>`}</div>`).join("")}</div>`;
}
function sortRows(t, name, dir = "asc") {
  const i = colIdx(t, name); if (i < 0) return t.rows;
  const numeric = D.numericTypes.has(D.columnType(t.rows.map((r) => r[i])));
  const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  const s = [...t.rows].sort((a, b) => { const x = a[i] ?? "", y = b[i] ?? ""; if (x === "" && y !== "") return 1; if (y === "" && x !== "") return -1; const c = numeric ? D.toNum(x) - D.toNum(y) : coll.compare(x, y); return dir === "desc" ? -c : c; });
  return s;
}
const OPS = [["contains", "contains"], ["equals", "equals"], ["not", "does not equal"], ["starts", "starts with"], ["ends", "ends with"], [">", ">"], [">=", "≥"], ["<", "<"], ["<=", "≤"], ["empty", "is empty"], ["filled", "is not empty"], ["regex", "matches regex"]];
function rowMatch(op, cell, val) {
  const a = String(cell ?? ""), al = a.toLowerCase(), bl = String(val).toLowerCase();
  switch (op) {
    case "contains": return al.includes(bl); case "equals": return al.trim() === bl.trim(); case "not": return al.trim() !== bl.trim(); case "starts": return al.startsWith(bl); case "ends": return al.endsWith(bl);
    case ">": case ">=": case "<": case "<=": { const x = D.toNum(a), y = D.toNum(val); const [p, q] = isNaN(x) || isNaN(y) ? [a, String(val)] : [x, y]; return op === ">" ? p > q : op === ">=" ? p >= q : op === "<" ? p < q : p <= q; }
    case "empty": return D.MISSING.test(a); case "filled": return !D.MISSING.test(a);
    case "regex": try { return new RegExp(val, "i").test(a); } catch { throw new Error("That regular expression isn't valid"); }
  }
  return true;
}
function aggregate(t, xName, yName, agg) {
  const xi = colIdx(t, xName), yi = colIdx(t, yName), groups = new Map();
  for (const r of t.rows) { const k = (r[xi] ?? "").trim() || "(blank)"; if (!groups.has(k)) groups.set(k, []); if (agg !== "count") { const n = D.toNum(r[yi]); if (!isNaN(n)) groups.get(k).push(n); } else groups.get(k).push(1); }
  return [...groups].map(([k, a]) => [k, agg === "count" ? a.length : agg === "sum" ? a.reduce((s, x) => s + x, 0) : agg === "mean" ? (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN) : agg === "min" ? Math.min(...a) : agg === "max" ? Math.max(...a) : a.length]);
}
function chartSpec(t, { type, x, y, agg, sort = "value", top = 20, nbins = 0 }) {
  const yi = colIdx(t, y), xi = colIdx(t, x);
  if (type === "hist") { const col = y || x, nums = t.rows.map((r) => D.toNum(r[colIdx(t, col)])).filter((n) => !isNaN(n)); if (!nums.length) throw new Error(`"${col}" has no numbers to plot`); const b = bins(nums, nbins); return { spec: { type: "hist", title: `Distribution of ${col}`, labels: b.labels, series: [{ name: "Count", values: b.counts }], xLabel: col, yLabel: "Rows" }, data: [["bin", "count"], ...b.labels.map((l, i) => [l, b.counts[i]])] }; }
  if (type === "scatter") { const pts = t.rows.map((r) => [D.toNum(r[xi]), D.toNum(r[yi])]).filter((p) => !isNaN(p[0]) && !isNaN(p[1])); if (pts.length < 2) throw new Error("Pick two number columns for a scatter plot"); const tr = regression(pts); return { spec: { type: "scatter", title: `${y} vs ${x}`, points: pts, xLabel: x, yLabel: y, trend: tr }, data: [[x, y], ...pts], note: `Correlation r = ${tr.r.toFixed(3)} · trend y = ${D.fmt(tr.m)}x + ${D.fmt(tr.b)}` }; }
  if (type === "line") {
    const numericX = D.numericTypes.has(D.columnType(t.rows.map((r) => r[xi])));
    let g = agg === "none" ? t.rows.map((r) => [r[xi], D.toNum(r[yi])]) : aggregate(t, x, y, agg);
    g = g.filter((p) => p[0] !== "" && !isNaN(p[1]));
    const coll = new Intl.Collator(undefined, { numeric: true }); g.sort((a, b) => (numericX ? D.toNum(a[0]) - D.toNum(b[0]) : coll.compare(a[0], b[0])));
    const label = agg === "none" ? y : aggLabel(agg, y);
    return { spec: { type: "line", title: `${label} by ${x}`, labels: g.map((p) => p[0]), series: [{ name: label, values: g.map((p) => p[1]) }], xLabel: x, yLabel: label }, data: [[x, label], ...g] };
  }
  let g = aggregate(t, x, y, agg).filter((p) => isFinite(p[1]));
  if (sort === "value") g.sort((a, b) => b[1] - a[1]); else if (sort === "label") { const coll = new Intl.Collator(undefined, { numeric: true }); g.sort((a, b) => coll.compare(a[0], b[0])); }
  const label = aggLabel(agg, y);
  if (type !== "donut" && g.length > top) { const rest = g.slice(top).reduce((a, p) => a + p[1], 0); g = g.slice(0, top); if (agg === "count" || agg === "sum") g.push(["Other", rest]); }
  const hz = type === "hbar" || (type === "bar" && (g.length > 12 || Math.max(...g.map((p) => String(p[0]).length)) > 14));
  return { spec: { type: type === "donut" ? "donut" : hz ? "hbar" : "bar", title: `${label} by ${x}`, labels: g.map((p) => p[0]), series: [{ name: label, values: g.map((p) => p[1]) }], yLabel: label, xLabel: hz ? "" : x, height: hz ? Math.max(300, g.length * 26 + 90) : undefined }, data: [[x, label], ...g] };
}
const aggLabel = (agg, y) => (agg === "count" ? "Rows" : `${{ sum: "Total", mean: "Average", min: "Minimum", max: "Maximum" }[agg] || agg} ${y}`);
function exportAs(t, f, { name = "data", table = "my_table", dialect = "postgres" } = {}) {
  const types = D.profile(t).map((p) => p.type);
  const objs = () => t.rows.map((r) => Object.fromEntries(t.headers.map((h, i) => [h, D.convertValue(r[i], types[i])])));
  switch (f) {
    case "csv": return { text: D.toCSV(D.tableToRows(t)), name: name + ".csv", mime: "text/csv" };
    case "tsv": return { text: D.toCSV(D.tableToRows(t), { delimiter: "\t" }), name: name + ".tsv", mime: "text/tab-separated-values" };
    case "json": return { text: JSON.stringify(objs(), null, 2), name: name + ".json", mime: "application/json" };
    case "jsonl": return { text: objs().map((o) => JSON.stringify(o)).join("\n"), name: name + ".jsonl", mime: "application/x-ndjson" };
    case "md": { const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " "); return { text: [`| ${t.headers.map(cell).join(" | ")} |`, `| ${types.map((ty) => (D.numericTypes.has(ty) ? "---:" : "---")).join(" | ")} |`, ...t.rows.map((r) => `| ${t.headers.map((_, i) => cell(r[i])).join(" | ")} |`)].join("\n"), name: name + ".md", mime: "text/markdown" }; }
    case "html": return { text: `<table>\n  <thead>\n    <tr>${t.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>\n  </thead>\n  <tbody>\n${t.rows.map((r) => `    <tr>${t.headers.map((_, i) => `<td>${esc(r[i] ?? "")}</td>`).join("")}</tr>`).join("\n")}\n  </tbody>\n</table>`, name: name + ".html", mime: "text/html" };
    case "sql": return { text: D.buildSql({ headers: t.headers, rows: t.rows, types }, { table, dialect }), name: name + ".sql", mime: "application/sql" };
  }
}
const EXPORTS = [["csv", "CSV"], ["tsv", "TSV"], ["json", "JSON"], ["jsonl", "JSON Lines"], ["md", "Markdown table"], ["html", "HTML table"], ["sql", "SQL inserts"]];
const DIALECTS = [["postgres", "PostgreSQL"], ["mysql", "MySQL / MariaDB"], ["sqlite", "SQLite"], ["sqlserver", "SQL Server"]];
const CHART_TYPES = [["bar", "Bar"], ["hbar", "Horizontal bar"], ["line", "Line"], ["hist", "Histogram"], ["scatter", "Scatter"], ["donut", "Donut"]];
const AGGS = [["count", "Count rows"], ["sum", "Sum"], ["mean", "Average"], ["min", "Minimum"], ["max", "Maximum"]];
const firstText = (t) => textCols(t).find((n) => { const i = colIdx(t, n), u = new Set(t.rows.map((r) => r[i])).size; return u > 1 && u <= Math.max(12, t.rows.length / 3); }) || t.headers[0];
const firstNum = (t, skip = 0) => numCols(t).filter((n) => !/(^|_)(id|zip|code)$/i.test(n))[skip] || numCols(t)[skip] || t.headers[1] || t.headers[0];
const C = (id, label, pick, opt = false) => ({ id, label, type: "col", pick, opt });
const CS = (id, label, pick) => ({ id, label, type: "cols", pick });
const S = (id, label, value, options) => ({ id, label, type: "select", value, options });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const Tx = (id, label, value = "", placeholder) => ({ id, label, value, placeholder });
const N = (id, label, value, min, max) => ({ id, label, type: "number", value, min, max });
const tableOut = (t, note, extra = {}) => ({ table: t, note, ...extra });
const statsTiles = (s) => tiles([["Count", D.fmt(s.n)], ["Mean", D.fmt(s.mean)], ["Median", D.fmt(s.median)], ["Mode", s.mode.length ? s.mode.slice(0, 3).map((x) => D.fmt(x)).join(", ") + (s.mode.length > 3 ? "…" : "") : "none"], ["Std dev (sample)", D.fmt(s.sdS)], ["Range", `${D.fmt(s.min)} – ${D.fmt(s.max)}`]]);
function boxPlotSvg(s) {
  const lo = Math.min(s.min, s.lowF), hi = Math.max(s.max, s.highF), x = (v) => 20 + ((v - lo) / (hi - lo || 1)) * 560, wl = Math.min(...s.sorted.filter((v) => v >= s.lowF)), wh = Math.max(...s.sorted.filter((v) => v <= s.highF));
  return `<svg class="boxplot" viewBox="0 0 600 90" role="img" aria-label="Box plot"><line x1="${x(wl)}" x2="${x(s.q1)}" y1="40" y2="40"/><line x1="${x(s.q3)}" x2="${x(wh)}" y1="40" y2="40"/><line x1="${x(wl)}" x2="${x(wl)}" y1="28" y2="52"/><line x1="${x(wh)}" x2="${x(wh)}" y1="28" y2="52"/><rect x="${x(s.q1)}" y="22" width="${Math.max(1, x(s.q3) - x(s.q1))}" height="36" rx="4"/><line class="med" x1="${x(s.median)}" x2="${x(s.median)}" y1="22" y2="58"/>${s.outliers.map((o) => `<circle cx="${x(o)}" cy="40" r="4.5"/>`).join("")}<text x="${x(s.q1)}" y="76" text-anchor="middle">Q1 ${D.fmt(s.q1, 3)}</text><text x="${x(s.median)}" y="14" text-anchor="middle">median ${D.fmt(s.median, 3)}</text><text x="${x(s.q3)}" y="76" text-anchor="middle">Q3 ${D.fmt(s.q3, 3)}</text></svg>`;
}

// ---------- the tools ----------
const csvIn = { input: "csv", sample: SALES };
const TOOLS = {
  "csv-studio": { ...csvIn, hint: "Explore a table: search, sort, profile every column, chart it and export to another format.",
    fields: [Tx("q", "Search all cells", "", "e.g. North"), C("sort", "Sort by", () => "", true), S("dir", "Direction", "asc", [["asc", "A → Z, low → high"], ["desc", "Z → A, high → low"]]), S("chart", "Chart", "bar", [["none", "No chart"], ...CHART_TYPES]), C("x", "Chart: group by / X", firstText), C("y", "Chart: value / Y", (t) => firstNum(t, 2)), S("agg", "Chart: combine with", "sum", AGGS), S("fmt", "Export as", "csv", EXPORTS)],
    run: ({ table: t, v, base }) => {
      let rows = t.rows; const q = v("q").trim().toLowerCase();
      if (q) rows = rows.filter((r) => r.some((c) => String(c).toLowerCase().includes(q)));
      let view = { headers: t.headers, rows }; if (v("sort")) view.rows = sortRows(view, v("sort"), v("dir"));
      const prof = D.profile(t);
      const out = { ...exportAs(view, v("fmt"), { name: base }), html: `${tiles([["Rows", t.rows.length.toLocaleString()], ["Columns", t.headers.length], ["Number columns", prof.filter((p) => D.numericTypes.has(p.type)).length], ["Missing cells", prof.reduce((a, p) => a + p.missing, 0)]])}<h3>Table${q ? ` · ${view.rows.length} matching rows` : ""}</h3>${tableHtml(view, 100)}<h3>Columns</h3>${profileHtml(t)}`, textLabel: "Export" };
      if (v("chart") !== "none") { try { const c = chartSpec(view, { type: v("chart"), x: v("x"), y: v("y"), agg: v("agg") }); out.chart = c.spec; out.chartNote = c.note; } catch (e) { out.chartNote = "Chart: " + e.message; } }
      return out;
    } },
  "csv-analyzer": { ...csvIn, hint: "A profile of every column: type, how full it is, distinct values, statistics, distribution and outliers.",
    run: ({ table: t, base }) => {
      const prof = D.profile(t);
      const csv = D.toCSV([["column", "type", "filled", "missing", "unique", "min", "max", "mean", "median", "std_dev", "outliers", "top_value"], ...prof.map((p) => [p.name, p.type, p.filled, p.missing, p.unique, p.stats ? p.stats.min : "", p.stats ? p.stats.max : "", p.stats ? +p.stats.mean.toFixed(6) : "", p.stats ? p.stats.median : "", p.stats ? +p.stats.sdS.toFixed(6) || "" : "", p.stats ? p.stats.outliers.length : "", p.top[0]?.[0] ?? ""])]);
      const dupes = t.rows.length - new Set(t.rows.map((r) => JSON.stringify(r))).size;
      return { html: `${tiles([["Rows", t.rows.length.toLocaleString()], ["Columns", t.headers.length], ["Duplicate rows", dupes], ["Complete rows", t.rows.filter((r) => r.every((c) => !D.MISSING.test(c))).length]])}${profileHtml(t)}`, text: csv, name: base + "-profile.csv", mime: "text/csv", textLabel: "Column summary (CSV)" };
    } },
  "csv-cleaner": { ...csvIn, hint: "Tick the fixes you want. The note under the options says what changed.",
    fields: [B("trim", "Trim spaces around values", true), B("spaces", "Collapse repeated spaces", true), B("emptyRows", "Remove empty rows", true), B("emptyCols", "Remove empty columns", true), B("dedupe", "Remove duplicate rows", true), B("na", "Turn N/A, null, - into empty", true), S("headers", "Header names", "keep", [["keep", "Keep as they are"], ["snake", "snake_case"], ["camel", "camelCase"], ["title", "Title Case"], ["lower", "lowercase"]]), B("numbers", "Clean numbers (remove $, %, thousands separators)"), B("dates", "Convert dates to YYYY-MM-DD"), { id: "rename", label: "Rename columns (one per line: old = new)", type: "textarea", value: "" }, CS("drop", "Drop columns", () => []), Tx("fill", "Fill empty cells with", "", "leave blank to keep empty")],
    run: ({ table: t, v, base }) => {
      const log = []; let rows = t.rows.map((r) => r.slice()), headers = t.headers.slice(); let n;
      if (v("trim")) { n = 0; rows = rows.map((r) => r.map((c) => { const x = c.trim(); if (x !== c) n++; return x; })); if (n) log.push(`trimmed ${n} cells`); }
      if (v("spaces")) { n = 0; rows = rows.map((r) => r.map((c) => { const x = c.replace(/[ \t]{2,}/g, " "); if (x !== c) n++; return x; })); if (n) log.push(`collapsed spaces in ${n} cells`); }
      if (v("na")) { n = 0; rows = rows.map((r) => r.map((c) => (c !== "" && D.MISSING.test(c) ? (n++, "") : c))); if (n) log.push(`cleared ${n} N/A-style values`); }
      if (v("numbers")) { n = 0; rows = rows.map((r) => r.map((c) => { if (/^\s*[-+]?[$€£₹]?\s?[\d,]+(\.\d+)?\s?%?\s*$/.test(c) && /[$€£₹,%]/.test(c)) { const x = String(D.toNum(c.replace(/[$€£₹%\s]/g, ""))); if (x !== "NaN") { n++; return x; } } return c; })); if (n) log.push(`cleaned ${n} numbers`); }
      if (v("dates")) { n = 0; rows = rows.map((r) => r.map((c) => { const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(c.trim()); if (m) { let [, a, b, y] = m; const [d, mo] = +a > 12 ? [a, b] : [b, a]; n++; return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`; } return c; })); if (n) log.push(`converted ${n} dates (assumed month/day when ambiguous)`); }
      if (v("emptyRows")) { const b = rows.length; rows = rows.filter((r) => r.some((c) => c.trim() !== "")); if (b - rows.length) log.push(`removed ${b - rows.length} empty rows`); }
      if (v("dedupe")) { const seen = new Set(), b = rows.length; rows = rows.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); if (b - rows.length) log.push(`removed ${b - rows.length} duplicate rows`); }
      const keep = headers.map((h, i) => !(v("drop").includes(h)) && !(v("emptyCols") && rows.every((r) => (r[i] ?? "").trim() === "")));
      const dropped = headers.filter((_, i) => !keep[i]); if (dropped.length) log.push(`dropped ${dropped.length} column${dropped.length > 1 ? "s" : ""} (${dropped.join(", ")})`);
      headers = headers.filter((_, i) => keep[i]); rows = rows.map((r) => r.filter((_, i) => keep[i]));
      const ren = Object.fromEntries(v("rename").split("\n").map((l) => l.split("=").map((s) => s.trim())).filter((p) => p.length === 2 && p[0]));
      const words = (s) => s.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
      headers = headers.map((h) => { if (ren[h]) return ren[h]; const w = words(h); switch (v("headers")) { case "snake": return w.join("_").toLowerCase(); case "camel": return w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join(""); case "title": return w.map((x) => x[0].toUpperCase() + x.slice(1).toLowerCase()).join(" "); case "lower": return h.toLowerCase(); default: return h; } });
      if (v("fill")) { n = 0; rows = rows.map((r) => r.map((c) => (c === "" ? (n++, v("fill")) : c))); if (n) log.push(`filled ${n} empty cells`); }
      return tableOut({ headers, rows }, log.length ? "Cleaned: " + log.join(", ") + "." : "Nothing needed changing with these options.", { name: base + "-clean.csv" });
    } },
  "csv-charts": { ...csvIn, hint: "Pick a chart type and columns. Hover the chart for exact values. Download it as a PNG, or the numbers behind it as CSV.",
    fields: [S("type", "Chart type", "bar", CHART_TYPES), C("x", "Group by / X axis", firstText), C("y", "Value / Y axis", (t) => firstNum(t, 2)), S("agg", "Combine values with", "sum", [...AGGS, ["none", "Don't combine (line only)"]]), S("sort", "Order bars by", "value", [["value", "Largest first"], ["label", "Label"], ["none", "As in the data"]]), N("top", "Show top N groups", 15, 1, 200), N("bins", "Histogram bins (0 = auto)", 0, 0, 100)],
    run: ({ table: t, v, base }) => { const c = chartSpec(t, { type: v("type"), x: v("x"), y: v("y"), agg: v("agg") === "none" && v("type") !== "line" ? "sum" : v("agg"), sort: v("sort"), top: v("top"), nbins: v("bins") }); return { chart: c.spec, chartNote: c.note, text: D.toCSV(c.data.map((r) => r.map((x) => (typeof x === "number" ? +x.toFixed(6) : x)))), name: base + "-chart-data.csv", mime: "text/csv", textLabel: "Data behind the chart" }; } },
  "duplicate-row-finder": { ...csvIn, hint: "Leave the columns empty to compare whole rows, or pick the columns that identify a record (for example email).",
    fields: [CS("keys", "Compare only these columns", () => []), B("ci", "Ignore upper/lower case", true), B("trim", "Ignore spaces around values", true), S("keep", "Output", "dedupe", [["dedupe", "Rows without duplicates (keep first)"], ["last", "Rows without duplicates (keep last)"], ["dupes", "Only the duplicate rows"], ["counts", "Each distinct row with its count"]])],
    run: ({ table: t, v, base }) => {
      const ks = v("keys").length ? v("keys").map((k) => colIdx(t, k)) : t.headers.map((_, i) => i);
      const key = (r) => JSON.stringify(ks.map((i) => { let c = r[i] ?? ""; if (v("trim")) c = c.trim(); if (v("ci")) c = c.toLowerCase(); return c; }));
      const groups = new Map(); t.rows.forEach((r, i) => { const k = key(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
      const dup = [...groups.values()].filter((g) => g.length > 1), extra = dup.reduce((a, g) => a + g.length - 1, 0);
      let rows, headers = t.headers;
      if (v("keep") === "dedupe") rows = [...groups.values()].map((g) => t.rows[g[0]]).sort((a, b) => t.rows.indexOf(a) - t.rows.indexOf(b));
      else if (v("keep") === "last") rows = [...groups.values()].map((g) => g.at(-1)).sort((a, b) => a - b).map((i) => t.rows[i]);
      else if (v("keep") === "dupes") rows = dup.flat().sort((a, b) => a - b).map((i) => t.rows[i]);
      else { headers = [...t.headers, "count"]; rows = [...groups.values()].map((g) => [...t.rows[g[0]], String(g.length)]); }
      const report = dup.length ? `<h3>${dup.length} group${dup.length > 1 ? "s" : ""} of duplicates</h3><ul class="dups">${dup.slice(0, 20).map((g) => `<li>Rows ${g.map((i) => i + 1).join(", ")}: <code>${esc(ks.map((i) => t.rows[g[0]][i]).join(" · ").slice(0, 120))}</code></li>`).join("")}</ul>` : "";
      return tableOut({ headers, rows }, dup.length ? `${extra} duplicate row${extra > 1 ? "s" : ""} in ${dup.length} group${dup.length > 1 ? "s" : ""} (of ${t.rows.length} rows).` : "No duplicates found.", { html: report, name: base + (v("keep") === "dupes" ? "-duplicates.csv" : "-deduped.csv"), mark: v("keep") === "counts" ? (r) => +r.at(-1) > 1 : null });
    } },
  "missing-value-analyzer": { ...csvIn, fields: [B("na", "Count N/A, null, NaN, - and ? as missing", true), S("keep", "Download", "report", [["report", "Missing-value report"], ["rows", "Rows with something missing"], ["complete", "Only complete rows"]])],
    run: ({ table: t, v, base }) => {
      const miss = (c) => (v("na") ? D.MISSING.test(c ?? "") : (c ?? "").trim() === "");
      const per = t.headers.map((h, i) => { const m = t.rows.filter((r) => miss(r[i])).length; return [h, m, t.rows.length ? (100 * m) / t.rows.length : 0]; });
      const bad = t.rows.filter((r) => t.headers.some((_, i) => miss(r[i]))), total = per.reduce((a, p) => a + p[1], 0);
      const htm = `${tiles([["Missing cells", total.toLocaleString()], ["Of all cells", ((100 * total) / Math.max(1, t.rows.length * t.headers.length)).toFixed(1) + "%"], ["Rows with gaps", bad.length], ["Complete rows", t.rows.length - bad.length]])}<table class="kv grid miss"><tr><th>Column</th><th>Missing</th><th></th></tr>${per.map(([h, m, p]) => `<tr><td>${esc(h)}</td><td>${m} <small>(${p.toFixed(1)}%)</small></td><td><div class="dbar miss"><i style="width:${p}%"></i></div></td></tr>`).join("")}</table>`;
      const missMark = (r) => t.headers.some((_, i) => miss(r[i]));
      if (v("keep") === "report") return { html: htm, text: D.toCSV([["column", "missing", "percent"], ...per.map(([h, m, p]) => [h, m, p.toFixed(2)])]), name: base + "-missing.csv", mime: "text/csv", textLabel: "Report (CSV)", preview: tableHtml(t, 100, missMark) };
      return tableOut({ headers: t.headers, rows: v("keep") === "rows" ? bad : t.rows.filter((r) => !missMark(r)) }, "", { html: htm, name: base + (v("keep") === "rows" ? "-with-gaps.csv" : "-complete.csv"), mark: missMark });
    } },
  "column-splitter": { input: "csv", sample: "name,email,tags\nAna Costa,ana@example.com,design; print; logo\nBen Okafor,ben@example.org,web\nChen Wei,chen@example.net,web; seo\n", fields: [C("col", "Column to split", (t) => t.headers[0]), Tx("sep", "Split on", " ", "e.g. space, ; or @"), N("max", "Max parts (0 = all)", 2, 0, 50), Tx("names", "New column names (comma-separated, optional)", "first_name, last_name"), B("keep", "Keep the original column"), B("trim", "Trim parts", true)],
    run: ({ table: t, v, base }) => {
      const i = colIdx(t, v("col")), sep = v("sep") || " ", max = v("max") | 0;
      const parts = t.rows.map((r) => { let p = String(r[i] ?? "").split(sep === "\\t" ? "\t" : sep); if (max > 0 && p.length > max) p = [...p.slice(0, max - 1), p.slice(max - 1).join(sep)]; return v("trim") ? p.map((s) => s.trim()) : p; });
      const n = Math.max(1, ...parts.map((p) => p.length)), given = v("names").split(",").map((s) => s.trim()).filter(Boolean);
      const newH = Array.from({ length: n }, (_, k) => given[k] || `${t.headers[i]}_${k + 1}`);
      const headers = [...t.headers.slice(0, i + (v("keep") ? 1 : 0)), ...newH, ...t.headers.slice(i + 1)];
      const rows = t.rows.map((r, ri) => [...r.slice(0, i + (v("keep") ? 1 : 0)), ...Array.from({ length: n }, (_, k) => parts[ri][k] ?? ""), ...r.slice(i + 1)]);
      return tableOut({ headers, rows }, `Split "${t.headers[i]}" into ${n} column${n > 1 ? "s" : ""}.`, { name: base + "-split.csv" });
    } },
  "column-merger": { input: "csv", sample: "first,last,street,city,zip\nAna,Costa,12 Elm St,Lisbon,1100\nBen,Okafor,,Lagos,100001\nChen,Wei,8 Park Rd,Taipei,\n", fields: [CS("cols", "Columns to join (in this order)", (t) => t.headers.slice(0, 2)), Tx("sep", "Separator", " "), Tx("name", "New column name", "full_name"), B("skip", "Skip empty values", true), B("keep", "Keep the original columns")],
    run: ({ table: t, v, base }) => {
      const cols = v("cols"); if (cols.length < 2) throw new Error("Tick at least two columns to join");
      const idx = cols.map((c) => colIdx(t, c)), first = Math.min(...idx), sep = v("sep").replace(/\\t/g, "\t").replace(/\\n/g, "\n");
      const join = (r) => idx.map((i) => r[i] ?? "").filter((x) => !v("skip") || x.trim() !== "").join(sep);
      const keepCol = (i) => v("keep") || !idx.includes(i);
      const headers = [], rows = t.rows.map(() => []);
      t.headers.forEach((h, i) => { if (i === first) { headers.push(v("name") || "merged"); t.rows.forEach((r, k) => rows[k].push(join(r))); } if (keepCol(i)) { headers.push(h); t.rows.forEach((r, k) => rows[k].push(r[i] ?? "")); } });
      return tableOut({ headers, rows }, `Joined ${cols.length} columns into "${v("name") || "merged"}".`, { name: base + "-merged.csv" });
    } },
  "sort-and-filter-data": { ...csvIn, fields: [C("s1", "Sort by", (t) => firstNum(t, 2), true), S("d1", "Order", "desc", [["asc", "Ascending"], ["desc", "Descending"]]), C("s2", "Then by", () => "", true), S("d2", "Order", "asc", [["asc", "Ascending"], ["desc", "Descending"]]), C("fc", "Filter column", () => "", true), S("op", "Condition", "contains", OPS), Tx("fv", "Value", ""), Tx("q", "Search all columns", ""), N("limit", "Keep first N rows (0 = all)", 0, 0, 1e7)],
    run: ({ table: t, v, base }) => {
      let rows = t.rows;
      if (v("fc")) { const i = colIdx(t, v("fc")); rows = rows.filter((r) => rowMatch(v("op"), r[i], v("fv"))); }
      const q = v("q").trim().toLowerCase(); if (q) rows = rows.filter((r) => r.some((c) => String(c).toLowerCase().includes(q)));
      let view = { headers: t.headers, rows };
      if (v("s2")) view.rows = sortRows(view, v("s2"), v("d2"));
      if (v("s1")) { const i1 = colIdx(t, v("s1")), num = D.numericTypes.has(D.columnType(t.rows.map((r) => r[i1]))), coll = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }); view.rows = view.rows.map((r, k) => [r, k]).sort(([a, ka], [b, kb]) => { const x = a[i1] ?? "", y = b[i1] ?? ""; if (x === "" !== (y === "")) return x === "" ? 1 : -1; const c = num ? D.toNum(x) - D.toNum(y) : coll.compare(x, y); return (v("d1") === "desc" ? -c : c) || ka - kb; }).map(([r]) => r); }
      if (v("limit") > 0) view.rows = view.rows.slice(0, v("limit"));
      return tableOut(view, `${view.rows.length.toLocaleString()} of ${t.rows.length.toLocaleString()} rows.`, { name: base + "-sorted.csv" });
    } },
  "csv-to-json": { ...csvIn, fields: [S("shape", "Output", "objects", [["objects", "Array of objects"], ["arrays", "Array of arrays"], ["keyed", "Object keyed by first column"], ["columns", "Object of columns"], ["jsonl", "JSON Lines (one object per line)"]]), B("types", "Detect numbers and true/false", true), B("nulls", "Empty cells become null", true), B("nest", "Nest dotted headers (address.city → {address:{city}})"), S("indent", "Indent", "2", [["2", "2 spaces"], ["4", "4 spaces"], ["\t", "Tabs"], ["0", "Minified"]])],
    run: ({ table: t, v, base }) => {
      const types = D.profile(t).map((p) => p.type);
      const cell = (r, i) => { const s = r[i] ?? ""; if (s === "" ) return v("nulls") ? null : ""; return v("types") ? D.convertValue(s, types[i]) : s; };
      const obj = (r) => { const o = Object.fromEntries(t.headers.map((h, i) => [h, cell(r, i)])); return v("nest") ? D.unflattenRow(o) : o; };
      const ind = v("indent") === "0" ? undefined : v("indent") === "\t" ? "\t" : +v("indent");
      let data;
      switch (v("shape")) {
        case "arrays": data = [t.headers, ...t.rows.map((r) => t.headers.map((_, i) => cell(r, i)))]; break;
        case "keyed": data = Object.fromEntries(t.rows.map((r) => { const o = obj(r); const k = String(r[0]); delete o[t.headers[0]]; return [k, o]; })); break;
        case "columns": data = Object.fromEntries(t.headers.map((h, i) => [h, t.rows.map((r) => cell(r, i))])); break;
        case "jsonl": return { text: t.rows.map((r) => JSON.stringify(obj(r))).join("\n"), name: base + ".jsonl", mime: "application/x-ndjson", note: `${t.rows.length} records` };
        default: data = t.rows.map(obj);
      }
      return { text: JSON.stringify(data, null, ind), name: base + ".json", mime: "application/json", note: `${t.rows.length} records, ${t.headers.length} fields`, preview: tableHtml(t, 20) };
    } },
  "json-to-csv": { input: "json", sample: JSON_SAMPLE, hint: "Paste an array of objects, JSON Lines, or any JSON with a list inside: the first list of records is used. Nested fields become dotted columns.",
    fields: [S("arrays", "Lists inside records", "join", [["join", "Join simple lists with ;"], ["index", "One column per item (items.0, items.1)"], ["json", "Keep as JSON text"]]), S("delim", "Delimiter", ",", [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], ["|", "Pipe"]]), B("nulls", "Write null as the word null"), B("bom", "Add BOM (helps Excel with accents)")],
    run: ({ text, v, base }) => { const { records, path } = D.findRecords(text); const t = D.recordsToTable(records, { arrays: v("arrays"), nulls: v("nulls") }); const csv = D.toCSV(D.tableToRows(t), { delimiter: v("delim") }); return { text: (v("bom") ? "﻿" : "") + csv, name: base + (v("delim") === "\t" ? ".tsv" : ".csv"), mime: "text/csv", note: `${records.length} records from ${path} → ${t.headers.length} columns`, preview: tableHtml(t, 50) }; } },
  "json-diff": { input: "two", sampleA: JSON.stringify({ name: "localkit", version: "1.4.0", private: true, tags: ["pdf", "image"], deps: { "pdf-lib": "1.17.1", fflate: "0.8.2" }, limits: { maxMB: 50 } }, null, 2), sampleB: JSON.stringify({ deps: { fflate: "0.8.2", marked: "15.0.0" }, version: "1.5.0", name: "localkit", tags: ["pdf", "image", "data"], limits: { maxMB: 100 }, private: true }, null, 2), labels: ["Original JSON", "Changed JSON"],
    fields: [B("order", "Ignore the order of list items"), B("case", "Ignore upper/lower case in text"), N("tol", "Number tolerance", 0, 0, 1e9)],
    run: ({ a, b, base, v }) => {
      const pa = parse(a, "the original"), pb = parse(b, "the changed version");
      const d = D.jsonDiff(pa, pb, { ignoreArrayOrder: v("order"), ignoreCase: v("case"), tolerance: v("tol") });
      const show = (x) => esc(JSON.stringify(x)?.slice(0, 200) ?? "undefined");
      const counts = { add: 0, remove: 0, replace: 0 }; d.forEach((x) => counts[x.op]++);
      const htm = d.length ? `${tiles([["Added", counts.add], ["Removed", counts.remove], ["Changed", counts.replace]])}<ul class="jdiff">${d.map((x) => `<li class="${x.op}"><code>${esc(x.path || "/")}</code> ${x.op === "add" ? `added <span class="nv">${show(x.to)}</span>` : x.op === "remove" ? `removed <span class="ov">${show(x.from)}</span>` : `<span class="ov">${show(x.from)}</span> → <span class="nv">${show(x.to)}</span>`}</li>`).join("")}</ul>` : `<p class="ok-note">✓ The two documents are the same${v("order") ? " (ignoring list order)" : ""}. Key order doesn't matter.</p>`;
      return { html: htm, text: JSON.stringify(d.map((x) => (x.op === "remove" ? { op: "remove", path: x.path } : { op: x.op, path: x.path, value: x.to })), null, 2), name: base + "-patch.json", mime: "application/json", textLabel: "JSON Patch (RFC 6902)", note: d.length ? `${d.length} difference${d.length > 1 ? "s" : ""}` : "No differences" };
    } },
  "tsv-to-csv": { input: "csv", sample: TSV, delimDefault: "\t", fields: [S("quote", "Quoting", "minimal", [["minimal", "Only when needed"], ["all", "Quote every field"]])], run: ({ parsed, v, base }) => ({ text: D.toCSV(parsed.rows, { quote: v("quote") }), name: base + ".csv", mime: "text/csv", note: `${parsed.rows.length} rows` }) },
  "csv-to-tsv": { ...csvIn, fields: [B("clean", "Replace tabs and line breaks inside cells with spaces", true)], run: ({ parsed, v, base }) => ({ text: v("clean") ? parsed.rows.map((r) => r.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n") : D.toCSV(parsed.rows, { delimiter: "\t" }), name: base + ".tsv", mime: "text/tab-separated-values", note: `${parsed.rows.length} rows` }) },
  "csv-delimiter-converter": { ...csvIn, fields: [S("to", "Convert to", ";", [[",", "Comma ,"], [";", "Semicolon ; (European Excel)"], ["\t", "Tab"], ["|", "Pipe |"]]), S("quote", "Quoting", "minimal", [["minimal", "Only when needed"], ["all", "Quote every field"], ["nonnumeric", "Quote text, not numbers"]]), B("comma", "Use decimal commas (3,14) for numbers")],
    run: ({ parsed, v, base }) => { let rows = parsed.rows; if (v("comma")) rows = rows.map((r) => r.map((c) => (/^-?\d+\.\d+$/.test(c.trim()) ? c.trim().replace(".", ",") : c))); return { text: D.toCSV(rows, { delimiter: v("to"), quote: v("quote") }), name: base + (v("to") === "\t" ? ".tsv" : ".csv"), mime: "text/csv", note: `${D.DELIMS[parsed.delimiter] || "?"} → ${D.DELIMS[v("to")]} · ${rows.length} rows` }; } },
  "csv-validator": { input: "csv", sample: 'id,name,email,age,name\n1,Ana Costa,ana@example.com,34\n2,"Ben ""BO"" Okafor",ben@example,29,extra\n3,Chen Wei,chen@example.net,thirty\n4,"Diya Patel,diya@example.com,41\n', hint: "Checks structure (quotes, row lengths, headers) and content (values that don't fit their column).",
    run: ({ parsed: p, table: t, text, base }) => {
      const found = [], add = (sev, line, msg) => found.push({ sev, line, msg });
      p.issues.forEach((x) => add("error", x.line, x.msg));
      const width = p.rows[0]?.length || 0;
      p.rows.forEach((r, i) => { if (i && r.length !== width && !(r.length === 1 && r[0] === "")) add("error", r.line, `Row ${i + 1} has ${r.length} fields, expected ${width}`); });
      const seen = new Map(); (p.rows[0] || []).forEach((h, i) => { const k = h.trim().toLowerCase(); if (!k) add("warn", 1, `Column ${i + 1} has no header name`); else if (seen.has(k)) add("error", 1, `Duplicate header "${h.trim()}" (columns ${seen.get(k) + 1} and ${i + 1})`); else seen.set(k, i); if (h !== h.trim()) add("warn", 1, `Header "${h}" has spaces around it`); });
      if (p.bom) add("info", 1, "File starts with a byte-order mark (BOM)"); if (p.mixedEol) add("warn", null, "Mixed line endings (CRLF and LF)");
      text.split(/\r?\n/).forEach((l, i) => { if (!l.trim() && i < text.split(/\r?\n/).length - 1) add("warn", i + 1, "Empty line"); });
      const prof = D.profile(t);
      prof.forEach((c, j) => { const vals = t.rows.map((r) => r[j]); const nums = vals.filter((x) => x.trim() && D.isNum(x)).length, filled = vals.filter((x) => x.trim()).length; if (filled >= 3 && nums / filled >= 0.6 && nums < filled) t.rows.forEach((r, ri) => { const x = r[j]; if (x.trim() && !D.isNum(x) && !D.MISSING.test(x)) add("warn", r.line, `"${c.name}" is mostly numbers, but row ${ri + 2} has "${x.slice(0, 30)}"`); }); if (/e-?mail/i.test(c.name)) t.rows.forEach((r, ri) => { const x = r[j]; if (x.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim())) add("warn", r.line, `Row ${ri + 2}: "${x}" doesn't look like an email`); }); });
      const errs = found.filter((f) => f.sev === "error").length, warns = found.filter((f) => f.sev === "warn").length;
      const htm = `${tiles([["Errors", errs], ["Warnings", warns], ["Rows", t.rows.length], ["Delimiter", D.DELIMS[p.delimiter] || p.delimiter]])}${found.length ? `<ul class="vlist">${found.map((f) => `<li class="${f.sev}"><b>${f.sev === "error" ? "Error" : f.sev === "warn" ? "Warning" : "Note"}</b>${f.line ? ` <span class="muted">line ${f.line}</span>` : ""} ${esc(f.msg)}</li>`).join("")}</ul>` : `<p class="ok-note">✓ Valid CSV: ${t.rows.length} rows × ${t.headers.length} columns, consistent row lengths, unique headers.</p>`}`;
      return { html: htm, text: found.length ? found.map((f) => `${f.sev.toUpperCase()}\t${f.line ?? ""}\t${f.msg}`).join("\n") : "Valid CSV: no problems found.", name: base + "-validation.txt", mime: "text/plain", textLabel: "Report", note: errs ? `${errs} error${errs > 1 ? "s" : ""}, ${warns} warning${warns === 1 ? "" : "s"}` : warns ? `Valid structure, ${warns} warning${warns > 1 ? "s" : ""}` : "Valid" };
    } },
  "csv-formatter": { input: "csv", sample: ' id ; name ;city\n1;"Ana Costa"; Lisbon \r\n2;Ben Okafor;"Lagos"\n\n3;Chen Wei\n', fields: [S("odelim", "Delimiter", ",", [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], ["|", "Pipe"]]), S("quote", "Quoting", "minimal", [["minimal", "Only when needed"], ["all", "Quote every field"], ["nonnumeric", "Quote text, not numbers"]]), S("eol", "Line endings", "\n", [["\n", "LF (Mac, Linux, web)"], ["\r\n", "CRLF (Windows, Excel)"]]), B("trim", "Trim cells", true), B("pad", "Pad short rows to the header width", true), B("blank", "Remove blank lines", true), B("aligned", "Aligned columns (for reading, not for import)")],
    run: ({ parsed: p, v, base }) => {
      let rows = p.rows.map((r) => (v("trim") ? r.map((c) => c.trim()) : r.slice()));
      if (v("blank")) rows = rows.filter((r) => r.some((c) => c !== ""));
      const w = rows[0]?.length || 0; if (v("pad")) rows = rows.map((r) => { while (r.length < w) r.push(""); return r; });
      if (v("aligned")) { const ws = Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => Math.max(...rows.map((r) => [...(r[i] ?? "")].length))); return { text: rows.map((r) => r.map((c, i) => (D.isNum(c) ? c.padStart(ws[i]) : c.padEnd(ws[i]))).join(" │ ").trimEnd()).join("\n"), name: base + "-aligned.txt", mime: "text/plain", mono: true }; }
      return { text: D.toCSV(rows, { delimiter: v("odelim"), quote: v("quote"), eol: v("eol") }) + v("eol"), name: base + ".csv", mime: "text/csv", note: `${rows.length} rows · read as ${D.DELIMS[p.delimiter] || p.delimiter}-separated` };
    } },
  "csv-to-sql-insert": { ...csvIn, fields: [Tx("table", "Table name", "sales"), S("dialect", "Database", "postgres", DIALECTS), B("create", "Include CREATE TABLE (types detected)", true), B("drop", "Include DROP TABLE IF EXISTS"), N("batch", "Rows per INSERT", 100, 1, 10000), B("nulls", "Empty cells become NULL", true)],
    run: ({ table: t, v }) => { const types = D.profile(t).map((p) => p.type); return { text: D.buildSql({ headers: t.headers, rows: t.rows, types }, { table: v("table") || "my_table", dialect: v("dialect"), create: v("create"), drop: v("drop"), batch: v("batch"), emptyNull: v("nulls") }), name: (v("table") || "data") + ".sql", mime: "application/sql", note: `${t.rows.length} rows · ${t.headers.length} columns (${types.join(", ")})` }; } },
  "json-to-sql-insert": { input: "json", sample: JSON_SAMPLE, hint: "Nested objects become dotted column names; lists are stored as JSON text.", fields: [Tx("table", "Table name", "orders"), S("dialect", "Database", "postgres", DIALECTS), B("create", "Include CREATE TABLE", true), N("batch", "Rows per INSERT", 100, 1, 10000)],
    run: ({ text, v }) => { const { records } = D.findRecords(text); const t = D.recordsToTable(records, { arrays: "json" }); const prof = D.profile(t), types = t.types.map((ty, i) => ty || (prof[i].type === "boolean" ? "boolean" : prof[i].type === "date" ? "date" : "text")); const rows = t.rows.map((r) => r.map((c, i) => (c === "" && records.some(() => false) ? null : c))); return { text: D.buildSql({ headers: t.headers, rows, types }, { table: v("table") || "my_table", dialect: v("dialect"), create: v("create"), batch: v("batch") }), name: (v("table") || "data") + ".sql", mime: "application/sql", note: `${records.length} records → ${t.headers.length} columns` }; } },
  "statistics-calculator": { input: "numbers", sample: NUMS, fields: [S("method", "Quartile method", "inclusive", [["inclusive", "Inclusive (Excel QUARTILE.INC)"], ["exclusive", "Exclusive (Excel QUARTILE.EXC)"]])],
    run: ({ nums, v }) => {
      const s = D.describe(nums, v("method")); const b = bins(nums);
      const rows = [["Count", s.n], ["Sum", s.sum], ["Mean (average)", s.mean], ["Median", s.median], ["Mode", s.mode.length ? s.mode.join(", ") + ` (appears ${s.modeCount}×)` : "No value repeats"], ["Minimum", s.min], ["Maximum", s.max], ["Range", s.range], ["Standard deviation (sample, n−1)", s.sdS], ["Standard deviation (population, n)", s.sdP], ["Variance (sample)", s.varS], ["Variance (population)", s.varP], ["Standard error of the mean", s.se], ["Coefficient of variation", isNaN(s.cv) ? "—" : (s.cv * 100).toFixed(2) + "%"], ["Q1 (25th percentile)", s.q1], ["Q3 (75th percentile)", s.q3], ["Interquartile range", s.iqr], ["Outliers (beyond 1.5 × IQR)", s.outliers.length ? s.outliers.join(", ") : "None"], ["Skewness", s.skew], ["Excess kurtosis", s.kurt], ["Geometric mean", s.geo], ["Harmonic mean", s.harm]];
      return { html: `${statsTiles(s)}<h3>Box plot</h3>${boxPlotSvg(s)}<table class="kv">${rows.map(([k, x]) => `<tr><th>${k}</th><td>${typeof x === "number" ? D.fmt(x, 6) : esc(String(x))}</td></tr>`).join("")}</table>`, chart: { type: "hist", title: "Distribution", labels: b.labels, series: [{ name: "Count", values: b.counts }], yLabel: "Count" }, text: rows.map(([k, x]) => `${k}: ${typeof x === "number" ? +x.toPrecision(10) : x}`).join("\n"), name: "statistics.txt", mime: "text/plain", textLabel: "Summary", note: `${s.n} numbers read`, chartAfter: true };
    } },
  "standard-deviation-calculator": { input: "numbers", sample: "2, 4, 4, 4, 5, 5, 7, 9", fields: [S("type", "Data is a", "sample", [["sample", "Sample (divide by n − 1)"], ["population", "Whole population (divide by n)"]])],
    run: ({ nums, v }) => {
      const s = D.describe(nums), pop = v("type") === "population", sd = pop ? s.sdP : s.sdS, va = pop ? s.varP : s.varS, ss = s.varP * s.n;
      const steps = nums.slice(0, 60).map((x, i) => `<tr><td>${i + 1}</td><td>${D.fmt(x)}</td><td>${D.fmt(x - s.mean)}</td><td>${D.fmt((x - s.mean) ** 2)}</td></tr>`).join("");
      return { html: `${tiles([[pop ? "Population std dev σ" : "Sample std dev s", D.fmt(sd, 6)], [pop ? "Population variance σ²" : "Sample variance s²", D.fmt(va, 6)], ["Mean", D.fmt(s.mean, 6)], ["Count n", s.n]])}<p class="muted">The other one: ${pop ? `sample s = ${D.fmt(s.sdS, 6)}` : `population σ = ${D.fmt(s.sdP, 6)}`}. Use sample when your numbers are a subset of a bigger group.</p><h3>How it's worked out</h3><ol class="steps"><li>Mean = ${D.fmt(s.sum)} ÷ ${s.n} = <b>${D.fmt(s.mean, 6)}</b></li><li>Subtract the mean from each number and square it (table below).</li><li>Add the squares: Σ(x − mean)² = <b>${D.fmt(ss, 6)}</b></li><li>Divide by ${pop ? `n = ${s.n}` : `n − 1 = ${s.n - 1}`}: variance = <b>${D.fmt(va, 6)}</b></li><li>Square root: standard deviation = <b>${D.fmt(sd, 6)}</b></li></ol><div class="dtable-wrap"><table class="dtable"><thead><tr><th>#</th><th>x</th><th>x − mean</th><th>(x − mean)²</th></tr></thead><tbody>${steps}</tbody></table></div>${nums.length > 60 ? `<p class="muted">First 60 of ${nums.length} shown.</p>` : ""}`, text: `n = ${s.n}\nmean = ${+s.mean.toPrecision(12)}\nsum of squares = ${+ss.toPrecision(12)}\nsample variance = ${+s.varS.toPrecision(12)}\nsample standard deviation = ${+s.sdS.toPrecision(12)}\npopulation variance = ${+s.varP.toPrecision(12)}\npopulation standard deviation = ${+s.sdP.toPrecision(12)}`, name: "standard-deviation.txt", mime: "text/plain", textLabel: "Results", note: `${s.n} numbers` };
    } },
  "percentile-calculator": { input: "numbers", sample: NUMS, fields: [Tx("ps", "Percentiles to show", "10, 25, 50, 75, 90, 95, 99"), S("method", "Method", "inclusive", [["inclusive", "Linear, inclusive (Excel PERCENTILE.INC, NumPy default)"], ["exclusive", "Linear, exclusive (Excel PERCENTILE.EXC)"], ["nearest", "Nearest rank"], ["lower", "Lower value"], ["higher", "Higher value"], ["midpoint", "Midpoint"]]), Tx("val", "Percentile rank of a value (optional)", "40")],
    run: ({ nums, v }) => {
      const s = D.describe(nums, v("method")), sorted = s.sorted, ps = D.parseNumbers(v("ps")).filter((p) => p >= 0 && p <= 100);
      const rows = ps.map((p) => [`P${p}`, D.percentile(sorted, p, v("method"))]);
      let rank = ""; const val = D.toNum(v("val")); if (v("val").trim() && !isNaN(val)) { const below = sorted.filter((x) => x < val).length, eq = sorted.filter((x) => x === val).length; rank = `<p class="lead"><b>${D.fmt(val)}</b> is at the <b>${(((below + 0.5 * eq) / sorted.length) * 100).toFixed(1)}th</b> percentile: ${below} of ${sorted.length} values are below it${eq ? `, ${eq} equal` : ""}.</p>`; }
      return { html: `${tiles([["Q1 (P25)", D.fmt(s.q1)], ["Median (P50)", D.fmt(s.median)], ["Q3 (P75)", D.fmt(s.q3)], ["IQR", D.fmt(s.iqr)], ["Lower fence", D.fmt(s.lowF)], ["Upper fence", D.fmt(s.highF)]])}${rank}${boxPlotSvg(s)}<table class="kv">${rows.map(([k, x]) => `<tr><th>${k}</th><td>${D.fmt(x, 6)}</td></tr>`).join("")}</table>`, text: rows.map(([k, x]) => `${k}\t${+x.toPrecision(12)}`).join("\n"), name: "percentiles.tsv", mime: "text/tab-separated-values", textLabel: "Percentiles", note: `${s.n} numbers · ${s.outliers.length} outlier${s.outliers.length === 1 ? "" : "s"}` };
    } },
  "jsonpath-tester": { input: "json", sample: BOOKS, hint: "Examples: $.store.book[*].author · $..price · $.store.book[?(@.price < 10)].title · $.store.book[-1:] · $..book[?(@.isbn)]",
    fields: [Tx("path", "JSONPath", "$.store.book[?(@.price < 10)].title")],
    run: ({ text, v }) => {
      const doc = parse(text, "the JSON");
      const res = D.query(doc, v("path") || "$");
      const examples = ["$.store.book[*].author", "$..price", "$.store.book[?(@.price < 10)].title", "$.store.book[?(@.category == 'fiction' && @.price > 10)]", "$.store.book[-1:]", "$..book[?(@.isbn)].title", "$.store.*", "$..book.length"];
      return { html: `<div class="bar chips">${examples.map((e) => `<button class="btn sm ghost" data-path="${esc(e)}">${esc(e)}</button>`).join("")}</div>${res.length ? `<table class="kv grid"><tr><th>Path</th><th>Value</th></tr>${res.slice(0, 200).map((r) => `<tr><td><code>${esc(r.path)}</code></td><td><code>${esc(JSON.stringify(r.value)?.slice(0, 160) ?? "")}</code></td></tr>`).join("")}</table>` : `<p class="muted">No matches.</p>`}`, text: JSON.stringify(res.map((r) => r.value), null, 2), name: "jsonpath-result.json", mime: "application/json", textLabel: "Matches", note: `${res.length} match${res.length === 1 ? "" : "es"}` };
    } },
  "mock-data-generator": { input: "none", fields: [S("preset", "Start from", "Users", [...Object.keys(D.MOCK_PRESETS), ["custom", "Custom (edit below)"]]), { id: "schema", label: "Fields (name: type). Add ? to a type for some empty values.", type: "textarea", value: D.MOCK_PRESETS.Users }, N("n", "Rows", 25, 1, 100000), N("seed", "Seed (same seed = same data)", 42, 0, 1e9), S("fmt", "Format", "json", [["json", "JSON"], ["csv", "CSV"], ["jsonl", "JSON Lines"], ["sql", "SQL inserts"], ["ts", "TypeScript"]])],
    run: ({ v }) => mockOut(v, v("fmt")) },
  "mock-csv-generator": { input: "none", fields: [S("preset", "Start from", "Orders", [...Object.keys(D.MOCK_PRESETS), ["custom", "Custom (edit below)"]]), { id: "schema", label: "Columns (name: type). Add ? to a type for some empty values.", type: "textarea", value: D.MOCK_PRESETS.Orders }, N("n", "Rows", 100, 1, 200000), N("seed", "Seed", 7, 0, 1e9), S("delim", "Delimiter", ",", [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"]])],
    run: ({ v }) => mockOut(v, "csv", v("delim")) },
  "sql-insert-generator": { ...csvIn, hint: "Paste CSV (or TSV) with a header row. Column types are detected for CREATE TABLE and quoting.",
    fields: [Tx("table", "Table name", "sales"), S("dialect", "Database", "postgres", DIALECTS), S("mode", "Statement", "insert", [["insert", "INSERT"], ["ignore", "Skip duplicates (ON CONFLICT DO NOTHING / INSERT IGNORE / OR IGNORE)"], ["upsert", "Upsert on the first column"]]), N("batch", "Rows per INSERT", 100, 1, 10000), B("create", "Include CREATE TABLE", false), B("tx", "Wrap in a transaction", true), B("nulls", "Empty cells become NULL", true)],
    run: ({ table: t, v }) => {
      const types = D.profile(t).map((p) => p.type), d = v("dialect"), mode = v("mode");
      let sql = D.buildSql({ headers: t.headers, rows: t.rows, types }, { table: v("table") || "my_table", dialect: d, create: v("create"), batch: v("batch"), emptyNull: v("nulls") });
      const q = (s) => (d === "mysql" ? "`" + s.replace(/`/g, "``") + "`" : d === "sqlserver" ? "[" + s.replace(/]/g, "]]") + "]" : '"' + s.replace(/"/g, '""') + '"');
      const key = q(t.headers[0]), rest = t.headers.slice(1).map(q);
      if (mode !== "insert") {
        if (d === "sqlserver" && mode === "upsert") throw new Error("SQL Server has no simple upsert: use MERGE, or pick \"INSERT\" and load into a staging table");
        sql = sql.replace(/INSERT INTO ([^\n]+) VALUES\n([\s\S]*?);(?=\n|$)/g, (m, head, vals) => {
          if (mode === "ignore") return d === "mysql" ? `INSERT IGNORE INTO ${head} VALUES\n${vals};` : d === "sqlite" ? `INSERT OR IGNORE INTO ${head} VALUES\n${vals};` : d === "sqlserver" ? m : `INSERT INTO ${head} VALUES\n${vals}\nON CONFLICT DO NOTHING;`;
          if (d === "mysql") return `INSERT INTO ${head} VALUES\n${vals}\nON DUPLICATE KEY UPDATE ${rest.map((c) => `${c} = VALUES(${c})`).join(", ")};`;
          return `INSERT INTO ${head} VALUES\n${vals}\nON CONFLICT (${key}) DO UPDATE SET ${rest.map((c) => `${c} = excluded.${c}`).join(", ")};`;
        });
      }
      if (v("tx")) sql = (d === "sqlserver" ? "BEGIN TRANSACTION;\n" : d === "mysql" ? "START TRANSACTION;\n" : "BEGIN;\n") + sql + "\nCOMMIT;";
      return { text: sql, name: (v("table") || "data") + ".sql", mime: "application/sql", note: `${t.rows.length} rows in ${Math.ceil(t.rows.length / Math.max(1, v("batch") | 0))} statement(s)${mode === "ignore" && d === "sqlserver" ? " · SQL Server has no skip-duplicates form, so plain INSERT is used" : ""}` };
    } },
  "mock-json-generator": { input: "json", sample: JSON.stringify({ id: "uuid", name: "fullName", email: "email", age: "int(18,70)", plan: "enum(free|pro|team)", active: "boolean", joined: "date", address: { city: "city", country: "country" }, tags: ["word", 1, 4], orders: [{ sku: "sku", price: "price", qty: "quantity" }, 0, 3] }, null, 2),
    hint: "Write a JSON template: each string value is a type (fullName, email, int(1,9), enum(a|b), date… the Mock Data Generator lists them all). [template, min, max] makes a list. Strings that aren't types stay as they are; wrap text in {{ }} to mix, e.g. \"{{firstName}}@acme.test\".",
    fields: [N("n", "Records", 10, 1, 50000), N("seed", "Seed (same seed = same data)", 42, 0, 1e9), S("shape", "Output", "array", [["array", "JSON array"], ["jsonl", "JSON Lines"], ["one", "One object"]]), B("pretty", "Pretty-print", true)],
    run: ({ text, v }) => {
      const tpl = parse(text, "the template"), known = new Set(Object.keys(D.MOCK_TYPES).concat(["bool"]));
      const isType = (s) => known.has((/^(\w+)/.exec(s.trim().replace(/\?$/, "")) || [])[1]);
      const r = D.rng(v("seed") | 0), n = v("shape") === "one" ? 1 : Math.min(50000, Math.max(1, v("n") | 0));
      const gen = (t, ctx) => {
        if (typeof t === "string") {
          if (/\{\{.+?\}\}/.test(t)) return t.replace(/\{\{(.+?)\}\}/g, (_, ty) => String(D.mockValue(ty, r, ctx)));
          if (!isType(t)) return t;
          return t.endsWith("?") ? (r() < 0.15 ? null : D.mockValue(t.slice(0, -1), r, ctx)) : D.mockValue(t, r, ctx);
        }
        if (Array.isArray(t)) { if (t.length === 3 && typeof t[1] === "number" && typeof t[2] === "number") { const k = Math.floor(t[1] + r() * (t[2] - t[1] + 1)); return Array.from({ length: k }, (_, j) => gen(t[0], { ...ctx, i: j })); } return t.map((x) => gen(x, ctx)); }
        if (t && typeof t === "object") { const o = {}; for (const [k, x] of Object.entries(t)) o[k] = gen(x, ctx); return o; }
        return t;
      };
      const recs = Array.from({ length: n }, (_, i) => gen(tpl, { i }));
      const sp = v("pretty") ? 2 : 0, out = v("shape") === "jsonl" ? recs.map((x) => JSON.stringify(x)).join("\n") : JSON.stringify(v("shape") === "one" ? recs[0] : recs, null, sp);
      return { text: out, name: v("shape") === "jsonl" ? "mock.jsonl" : "mock.json", mime: "application/json", note: `${n} record${n > 1 ? "s" : ""} · ${(out.length / 1024).toFixed(1)} KB` };
    } },
};
function parse(text, what) { const r = (() => { try { return { ok: true, v: JSON.parse(text) }; } catch (e) { return { ok: false, e }; } })(); if (!r.ok) throw new Error(`${what[0].toUpperCase() + what.slice(1)} isn't valid JSON: ${r.e.message.replace(/^JSON\.parse: /, "")}`); return r.v; }
function mockOut(v, f, delim = ",") {
  const fields = D.parseSchema(v("schema")), n = Math.min(200000, Math.max(1, v("n") | 0)), recs = D.mockRecords(fields, n, v("seed") | 0);
  const t = D.recordsToTable(recs, { arrays: "json" }), types = fields.map((x) => { const k = x.type.replace(/\?$/, "").replace(/\(.*$/, ""); return ["id", "int", "age", "quantity", "percent", "rating"].includes(k) ? "integer" : ["float", "price", "lat", "lng"].includes(k) ? "number" : k === "boolean" ? "boolean" : ["date", "birthdate", "futureDate"].includes(k) ? "date" : "text"; });
  const preview = tableHtml({ headers: t.headers, rows: t.rows }, 20);
  const tsType = (ty) => (ty === "integer" || ty === "number" ? "number" : ty === "boolean" ? "boolean" : "string");
  switch (f) {
    case "csv": return { text: D.toCSV(D.tableToRows(t), { delimiter: delim }), name: "mock-data.csv", mime: "text/csv", preview, note: `${n} rows` };
    case "jsonl": return { text: recs.map((r) => JSON.stringify(r)).join("\n"), name: "mock-data.jsonl", mime: "application/x-ndjson", preview, note: `${n} rows` };
    case "sql": return { text: D.buildSql({ headers: t.headers, rows: recs.map((r) => fields.map((x) => r[x.name])), types }, { table: (v("preset") === "custom" ? "records" : v("preset").toLowerCase()), dialect: "postgres" }), name: "mock-data.sql", mime: "application/sql", preview, note: `${n} rows` };
    case "ts": { const name = v("preset") === "custom" ? "Record" : v("preset").replace(/s$/, ""); return { text: `export interface ${name} {\n${fields.map((x, i) => `  ${/^[A-Za-z_$][\w$]*$/.test(x.name) ? x.name : JSON.stringify(x.name)}${x.type.endsWith("?") ? "?" : ""}: ${tsType(types[i])}${x.type.endsWith("?") ? " | null" : ""};`).join("\n")}\n}\n\nexport const ${name.toLowerCase()}s: ${name}[] = ${JSON.stringify(recs, null, 2)};\n`, name: "mock-data.ts", mime: "text/typescript", preview, note: `${n} rows` }; }
    default: return { text: JSON.stringify(recs, null, 2), name: "mock-data.json", mime: "application/json", preview, note: `${n} rows` };
  }
}

export const IMPLEMENTED = Object.keys(TOOLS);

// ---------- workbench ----------
export default async function mount(root, { tool }) {
  const T = TOOLS[tool.id], key = "data:" + tool.id;
  const el = html(`<div class="dataw"><div class="d-in"></div><div class="d-opts"></div><p class="status" role="status" id="dst"></p><div class="d-res"><div class="d-chart"></div><div class="d-chartbar bar" hidden><button class="btn sm" id="pngdl">Download chart (PNG)</button><span class="muted d-chartnote"></span></div><div class="d-html"></div><div class="d-text"></div><div class="d-prev"></div></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q), status = (m, c = "") => { $("#dst").className = "status " + c; $("#dst").textContent = m; };
  const base = () => (st.fileName || (T.input === "json" ? "data" : tool.id.includes("json") ? "data" : "data")).replace(/\.[a-z0-9]+$/i, "");
  const st = { fileName: "" };

  // ----- input -----
  const inp = $(".d-in");
  if (T.input === "two") {
    const saved = store.get(key, null);
    inp.innerHTML = `<div class="io">${[0, 1].map((k) => `<div class="pane"><div class="pane-h"><label for="in${k}">${esc(T.labels[k])}</label><span class="pane-a"><label class="btn ghost sm">Open file<input type="file" accept=".json,.txt,application/json" hidden data-k="${k}"></label></span></div><textarea id="in${k}" spellcheck="false" class="mono"></textarea></div>`).join("")}</div><div class="bar"><button class="btn sm ghost" id="smp">Sample</button><button class="btn sm ghost" id="swap">Swap ⇄</button><button class="btn sm ghost" id="clr">Clear</button></div>`;
    $("#in0").value = saved?.[0] ?? T.sampleA; $("#in1").value = saved?.[1] ?? T.sampleB;
    $("#smp").onclick = () => { $("#in0").value = T.sampleA; $("#in1").value = T.sampleB; run(); };
    $("#swap").onclick = () => { const a = $("#in0").value; $("#in0").value = $("#in1").value; $("#in1").value = a; run(); };
    $("#clr").onclick = () => { $("#in0").value = $("#in1").value = ""; run(); };
    inp.querySelectorAll("input[type=file]").forEach((f) => (f.onchange = async () => { const file = f.files[0]; if (file) { $("#in" + f.dataset.k).value = await file.text(); run(); } }));
  } else if (T.input !== "none") {
    const accept = T.input === "json" ? ".json,.jsonl,.ndjson,.txt,application/json" : T.input === "numbers" ? ".txt,.csv,.tsv" : ".csv,.tsv,.txt,.tab,text/csv";
    inp.innerHTML = `<div class="pane"><div class="pane-h"><label for="in">${T.input === "json" ? "JSON" : T.input === "numbers" ? "Numbers (any separator: commas, spaces, new lines)" : "CSV / TSV data"}</label><span class="pane-a"><span class="muted d-meta"></span><label class="btn ghost sm">Open file<input type="file" accept="${accept}" hidden id="dfile"></label><button class="btn ghost sm" id="smp">Sample</button><button class="btn ghost sm" id="clr">Clear</button></span></div><textarea id="in" spellcheck="false" class="mono" rows="${T.input === "numbers" ? 5 : 10}"></textarea></div>${T.input === "csv" ? `<div class="ctrls"><label class="fld"><span>Delimiter</span><select id="delim"><option value="auto">Detect</option><option value=",">Comma ,</option><option value=";">Semicolon ;</option><option value="&#9;">Tab</option><option value="|">Pipe |</option></select></label><label class="fld chk"><input type="checkbox" id="hdr" checked><span>First row is headers</span></label></div>` : ""}`;
    $("#in").value = store.get(key, null) ?? T.sample;
    if (T.delimDefault) $("#delim").value = T.delimDefault;
    $("#smp").onclick = () => { $("#in").value = T.sample; st.fileName = ""; run(); };
    $("#clr").onclick = () => { $("#in").value = ""; st.fileName = ""; run(); $("#in").focus(); };
    $("#dfile").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 50e6) return toast("That file is over 50 MB"); st.fileName = f.name; $("#in").value = await f.text(); if (/\.tsv$|\.tab$/i.test(f.name) && $("#delim")) $("#delim").value = "\t"; run(); };
    inp.addEventListener("dragover", (e) => e.preventDefault());
    inp.addEventListener("drop", async (e) => { const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); st.fileName = f.name; $("#in").value = await f.text(); run(); });
    $("#delim")?.addEventListener("change", () => run()); $("#hdr")?.addEventListener("change", () => run());
  }

  // ----- options (column pickers are filled from the data) -----
  if (T.hint) $(".d-opts").insertAdjacentHTML("beforeend", `<p class="muted">${esc(T.hint)}</p>`);
  const plain = (T.fields || []).filter((f) => !["col", "cols", "textarea"].includes(f.type));
  const colF = (T.fields || []).filter((f) => f.type === "col"), colsF = (T.fields || []).filter((f) => f.type === "cols"), taF = (T.fields || []).filter((f) => f.type === "textarea");
  const ctl = plain.length || colF.length ? controls($(".d-opts"), [...colF.map((f) => ({ id: f.id, label: f.label, type: "select", options: [["", f.opt ? "(none)" : "…"]], value: "" })), ...plain]) : null;
  for (const f of colsF) $(".d-opts").insertAdjacentHTML("beforeend", `<fieldset class="fld chips-f" id="${f.id}"><legend>${esc(f.label)}</legend><div class="chips"></div></fieldset>`);
  for (const f of taF) $(".d-opts").insertAdjacentHTML("beforeend", `<label class="fld wide"><span>${esc(f.label)}</span><textarea id="${f.id}" rows="${f.id === "schema" ? 9 : 3}" class="mono" spellcheck="false">${esc(f.value)}</textarea></label>`);
  if ($("#schema")) $(".d-opts").insertAdjacentHTML("beforeend", `<details class="types"><summary>Available types</summary><p class="muted">${Object.entries(D.MOCK_TYPES).map(([k, d]) => `<code>${k}</code> ${esc(d)}`).join(" · ")}</p></details>`);
  const v = (id) => { const c = $(".d-opts #" + CSS.escape(id)); if (!c) return undefined; if (c.tagName === "FIELDSET") return [...c.querySelectorAll("input:checked")].map((i) => i.value); if (c.tagName === "TEXTAREA") return c.value; return ctl.val(id); };
  const fillCols = (t) => {
    for (const f of colF) { const s = $(".d-opts #" + CSS.escape(f.id)), cur = s.value, want = s.dataset.touched ? cur : f.pick(t); s.innerHTML = `<option value="">${f.opt ? "(none)" : "Pick a column"}</option>` + t.headers.map((h) => `<option ${h === want ? "selected" : ""}>${esc(h)}</option>`).join(""); if (!t.headers.includes(want)) s.value = f.opt ? "" : t.headers[0] || ""; }
    for (const f of colsF) { const box = $(".d-opts #" + CSS.escape(f.id)), prev = box.dataset.touched ? new Set([...box.querySelectorAll("input:checked")].map((i) => i.value)) : new Set(f.pick(t)); box.querySelector(".chips").innerHTML = t.headers.map((h) => `<label class="chip"><input type="checkbox" value="${esc(h)}" ${prev.has(h) ? "checked" : ""}><span>${esc(h)}</span></label>`).join(""); }
  };
  $(".d-opts").addEventListener("change", (e) => { const fs = e.target.closest("fieldset"); if (fs) fs.dataset.touched = 1; if (e.target.tagName === "SELECT" && colF.some((f) => f.id === e.target.id)) e.target.dataset.touched = 1; if (e.target.id === "preset" && e.target.value !== "custom") $("#schema").value = D.MOCK_PRESETS[e.target.value]; });
  $("#schema")?.addEventListener("input", () => { const p = $("#preset"); if (p && p.value !== "custom" && $("#schema").value !== D.MOCK_PRESETS[p.value]) p.value = "custom"; });
  $(".d-res").addEventListener("click", (e) => { const b = e.target.closest("[data-path]"); if (b) { $(".d-opts #path").value = b.dataset.path; run(); } });

  // ----- run -----
  let chartObj = null;
  async function run() {
    const ins = T.input === "two" ? [$("#in0").value, $("#in1").value] : $("#in")?.value;
    if (T.input !== "none") store.set(key, ins);
    const ctx = { v, base: base() };
    try {
      if (T.input === "csv") {
        if (!ins.trim()) return clear("Paste CSV or open a file to start.");
        const p = D.parseCSV(ins, { delimiter: $("#delim").value }); const t = D.toTable(p.rows, $("#hdr").checked);
        $(".d-meta").textContent = `${t.rows.length.toLocaleString()} rows × ${t.headers.length} columns · ${D.DELIMS[p.delimiter] || "?"}`;
        fillCols(t); Object.assign(ctx, { parsed: p, table: t, text: ins });
      } else if (T.input === "json") { if (!ins.trim()) return clear("Paste JSON or open a file to start."); ctx.text = ins; $(".d-meta").textContent = `${(ins.length / 1024).toFixed(1)} KB`; }
      else if (T.input === "numbers") { const nums = D.parseNumbers(ins); if (!nums.length) return clear("Type or paste some numbers."); ctx.nums = nums; $(".d-meta").textContent = `${nums.length} numbers`; }
      else if (T.input === "two") { if (!ins[0].trim() || !ins[1].trim()) return clear("Paste JSON on both sides to compare."); [ctx.a, ctx.b] = ins; }
      const res = await T.run(ctx);
      show(res);
    } catch (err) { status("✗ " + (err.message || err), "bad"); console.warn(err); }
  }
  function clear(msg) { status(msg); $(".d-chart").innerHTML = $(".d-html").innerHTML = $(".d-text").innerHTML = $(".d-prev").innerHTML = ""; $(".d-chartbar").hidden = true; }
  function show(res) {
    let text = res.text, name = res.name || base() + ".txt", mime = res.mime || "text/plain";
    if (res.table && text == null) { text = D.toCSV(D.tableToRows(res.table)); name = res.name || base() + ".csv"; mime = "text/csv"; }
    status(res.note || "", res.note ? "ok" : "");
    // chart
    if (res.chart) { $(".d-chartbar").hidden = false; requestAnimationFrame(() => { chartObj = renderChart($(".d-chart"), res.chart); }); $(".d-chartnote").textContent = res.chartNote || ""; }
    else { $(".d-chart").innerHTML = ""; $(".d-chartbar").hidden = !res.chartNote; $(".d-chartnote").textContent = res.chartNote || ""; chartObj = null; if (!res.chart) $("#pngdl").hidden = true; }
    if (res.chart) $("#pngdl").hidden = false;
    $(".d-html").innerHTML = res.html || "";
    $(".d-res").classList.toggle("chart-after", !!res.chartAfter);
    // text output
    const box = $(".d-text");
    if (text != null) {
      if (!box.querySelector("#out")) box.innerHTML = `<div class="pane"><div class="pane-h"><label for="out" id="outl"></label><span class="pane-a"><span class="muted" id="osz"></span><button class="btn sm" id="ocopy">Copy</button><button class="btn sm primary" id="dl">Download</button></span></div><textarea id="out" readonly spellcheck="false" class="mono" rows="12"></textarea></div>`;
      const big = text.length > 400000;
      $("#out").value = big ? text.slice(0, 400000) + "\n… (preview cut here; Copy and Download have everything)" : text;
      $("#out").classList.toggle("nowrap", !!res.mono || mime === "text/csv");
      $("#outl").textContent = (res.textLabel || "Result") + " · " + name;
      $("#osz").textContent = `${text.length > 1e6 ? (text.length / 1e6).toFixed(1) + " MB" : (text.length / 1024).toFixed(1) + " KB"}`;
      $("#ocopy").onclick = () => copy(text);
      $("#dl").onclick = () => download(text, name, mime + ";charset=utf-8");
    } else box.innerHTML = "";
    $(".d-prev").innerHTML = res.table ? `<h3>Preview</h3>${tableHtml(res.table, 100, res.mark)}` : res.preview ? `<h3>Preview</h3>${res.preview}` : "";
  }
  $("#pngdl").onclick = async () => { if (chartObj) download(await chartObj.png(), base() + "-chart.png", "image/png"); };
  const rerun = debounce(run, 220);
  el.addEventListener("input", (e) => { if (e.target.closest(".d-res")) return; rerun(); });
  $(".d-opts").addEventListener("change", rerun);
  window.addEventListener("resize", debounce(() => { if (el.isConnected && chartObj) run(); }, 300));
  await run();
}
