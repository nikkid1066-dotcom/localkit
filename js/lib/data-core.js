// Data engine for LOCALKIT: CSV parsing and writing (RFC 4180), column types, statistics, percentiles,
// JSON flattening, SQL generation, JSONPath, JSON diff and seeded mock data. No dependencies, no network.

// ---------- CSV ----------
export const DELIMS = { ",": "Comma", ";": "Semicolon", "\t": "Tab", "|": "Pipe" };
/** Guess the delimiter: the candidate that appears the same number of times (and most often) on the first lines. */
export function sniffDelimiter(text) {
  const lines = []; let cur = "", q = false;
  for (let i = 0; i < text.length && lines.length < 12; i++) { const c = text[i]; if (c === '"') q = !q; if (!q && (c === "\n" || c === "\r")) { if (cur) lines.push(cur); cur = ""; if (c === "\r" && text[i + 1] === "\n") i++; } else cur += c; }
  if (cur && lines.length < 12) lines.push(cur);
  let best = ",", score = -1;
  for (const d of Object.keys(DELIMS)) {
    const counts = lines.map((l) => { let n = 0, qq = false; for (const c of l) { if (c === '"') qq = !qq; else if (c === d && !qq) n++; } return n; });
    if (!counts.length || !counts[0]) continue;
    const same = counts.filter((n) => n === counts[0]).length / counts.length;
    const s = same * 100 + Math.min(counts[0], 50);
    if (s > score) { score = s; best = d; }
  }
  return best;
}
/** Parse CSV text. Returns { rows: string[][], delimiter, issues: [{line, msg}], eol, bom }. */
export function parseCSV(text, { delimiter = "auto" } = {}) {
  const issues = [], bom = text.charCodeAt(0) === 0xfeff;
  if (bom) text = text.slice(1);
  const d = delimiter === "auto" || !delimiter ? sniffDelimiter(text) : delimiter;
  const rows = []; let row = [], field = "", q = false, line = 1, rowLine = 1, wasQuoted = false, crlf = 0, lf = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { q = false; const n = text[i + 1]; if (n !== undefined && n !== d && n !== "\n" && n !== "\r") issues.push({ line, msg: `Text after a closing quote in row ${rows.length + 1}` }); } }
      else { if (c === "\n") line++; field += c; }
      continue;
    }
    if (c === '"') { if (field === "" && !wasQuoted) { q = true; wasQuoted = true; } else { issues.push({ line, msg: `Stray quote inside an unquoted field in row ${rows.length + 1}` }); field += c; } }
    else if (c === d) { row.push(field); field = ""; wasQuoted = false; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") { i++; crlf++; } else lf++;
      row.push(field); rows.push(Object.assign(row, { line: rowLine })); row = []; field = ""; wasQuoted = false; line++; rowLine = line;
    } else field += c;
  }
  if (q) issues.push({ line: rowLine, msg: `A quote opened in row ${rows.length + 1} is never closed` });
  if (field !== "" || row.length) { row.push(field); rows.push(Object.assign(row, { line: rowLine })); }
  // drop fully empty trailing lines
  while (rows.length && rows.at(-1).length === 1 && rows.at(-1)[0] === "") rows.pop();
  return { rows, delimiter: d, issues, eol: crlf > lf ? "\r\n" : "\n", mixedEol: crlf > 0 && lf > 0, bom };
}
const needsQuote = (s, d) => s.includes(d) || s.includes('"') || s.includes("\n") || s.includes("\r") || /^\s|\s$/.test(s);
export function toCSV(rows, { delimiter = ",", eol = "\n", quote = "minimal" } = {}) {
  return rows.map((r) => r.map((v) => { const s = v == null ? "" : String(v); const qq = quote === "all" || (quote === "nonnumeric" && !isNum(s)) || needsQuote(s, delimiter); return qq ? `"${s.replace(/"/g, '""')}"` : s; }).join(delimiter)).join(eol);
}
/** Turn parsed rows into a table with headers. */
export function toTable(rows, header = true) {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const headers = header && rows.length ? rows[0].map((h, i) => (h.trim() || `Column ${i + 1}`)) : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
  while (headers.length < width) headers.push(`Column ${headers.length + 1}`);
  const body = (header ? rows.slice(1) : rows).map((r) => { const o = r.slice(); while (o.length < headers.length) o.push(""); o.line = r.line; return o; });
  return { headers, rows: body };
}
export const tableToRows = (t) => [t.headers, ...t.rows];

// ---------- types ----------
export const isNum = (s) => /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(s);
export const toNum = (s) => { if (typeof s === "number") return s; const t = String(s).trim().replace(/^\$|€|£|%$/g, "").replace(/(?<=\d),(?=\d{3}\b)/g, ""); return isNum(t) ? Number(t) : NaN; };
const isBool = (s) => /^(true|false|yes|no|y|n)$/i.test(s.trim());
const isDate = (s) => /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(s.trim()) || (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(s.trim()));
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const isUrl = (s) => /^https?:\/\/\S+$/i.test(s.trim());
export const MISSING = /^\s*(|na|n\/a|null|none|nan|-|\?|undefined)\s*$/i;
export function columnType(values) {
  const v = values.filter((x) => x != null && String(x).trim() !== "");
  if (!v.length) return "empty";
  const share = (f) => v.filter(f).length / v.length;
  if (share((x) => isNum(x) || !isNaN(toNum(x))) >= 0.95) return v.every((x) => Number.isInteger(toNum(x))) ? "integer" : "number";
  if (share(isBool) >= 0.95) return "boolean";
  if (share(isDate) >= 0.95) return "date";
  if (share(isEmail) >= 0.9) return "email";
  if (share(isUrl) >= 0.9) return "url";
  return "text";
}
export const numericTypes = new Set(["integer", "number"]);
export function profile(table) {
  return table.headers.map((h, i) => {
    const col = table.rows.map((r) => r[i] ?? ""), type = columnType(col), filled = col.filter((x) => !MISSING.test(x));
    const uniq = new Map(); for (const x of filled) uniq.set(x, (uniq.get(x) || 0) + 1);
    const p = { name: h, index: i, type, count: col.length, filled: filled.length, missing: col.length - filled.length, unique: uniq.size, top: [...uniq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) };
    if (numericTypes.has(type)) { p.stats = describe(filled.map(toNum).filter((n) => !isNaN(n))); }
    else { const lens = filled.map((x) => x.length); p.minLen = Math.min(...lens); p.maxLen = Math.max(...lens); }
    return p;
  });
}

// ---------- statistics ----------
export function parseNumbers(text) { return (String(text).match(/[-+]?(?:\d+(?:[.,]\d{3})*(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?/g) || []).map((s) => Number(/,\d{3}/.test(s) && !/\.\d+,/.test(s) ? s.replace(/,/g, "") : s)).filter((n) => isFinite(n)); }
/** Percentile p (0–100). method: "inclusive" (Excel PERCENTILE.INC, R-7), "exclusive" (PERCENTILE.EXC, R-6), "nearest" (nearest rank), "lower", "higher", "midpoint". */
export function percentile(sorted, p, method = "inclusive") {
  const n = sorted.length; if (!n) return NaN; const f = p / 100;
  if (method === "nearest") return sorted[Math.max(0, Math.ceil(f * n) - 1)];
  let h = method === "exclusive" ? (n + 1) * f - 1 : (n - 1) * f;
  h = Math.min(n - 1, Math.max(0, h));
  const lo = Math.floor(h), hi = Math.ceil(h);
  if (method === "lower") return sorted[lo]; if (method === "higher") return sorted[hi]; if (method === "midpoint") return (sorted[lo] + sorted[hi]) / 2;
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}
export function describe(nums, method = "inclusive") {
  const n = nums.length; if (!n) return null;
  const s = [...nums].sort((a, b) => a - b), sum = nums.reduce((a, b) => a + b, 0), mean = sum / n;
  const ss = nums.reduce((a, x) => a + (x - mean) ** 2, 0), varP = ss / n, varS = n > 1 ? ss / (n - 1) : NaN;
  const sdP = Math.sqrt(varP), sdS = Math.sqrt(varS);
  const freq = new Map(); for (const x of nums) freq.set(x, (freq.get(x) || 0) + 1);
  const maxF = Math.max(...freq.values()), mode = maxF > 1 ? [...freq].filter(([, c]) => c === maxF).map(([x]) => x).sort((a, b) => a - b) : [];
  const q1 = percentile(s, 25, method), q2 = percentile(s, 50, method), q3 = percentile(s, 75, method), iqr = q3 - q1;
  const lowF = q1 - 1.5 * iqr, highF = q3 + 1.5 * iqr, outliers = s.filter((x) => x < lowF || x > highF);
  const m3 = nums.reduce((a, x) => a + (x - mean) ** 3, 0) / n, m4 = nums.reduce((a, x) => a + (x - mean) ** 4, 0) / n;
  const skew = n > 2 && sdP ? (Math.sqrt(n * (n - 1)) / (n - 2)) * (m3 / sdP ** 3) : NaN;
  const kurt = n > 3 && varP ? ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * (m4 / varP ** 2) - 3 * (n - 1)) : NaN;
  const geo = s[0] > 0 ? Math.exp(nums.reduce((a, x) => a + Math.log(x), 0) / n) : NaN, harm = s[0] > 0 ? n / nums.reduce((a, x) => a + 1 / x, 0) : NaN;
  return { n, sum, mean, median: q2, mode, modeCount: maxF, min: s[0], max: s[n - 1], range: s[n - 1] - s[0], varP, varS, sdP, sdS, se: sdS / Math.sqrt(n), cv: mean ? sdS / Math.abs(mean) : NaN, q1, q3, iqr, lowF, highF, outliers, skew, kurt, geo, harm, sorted: s };
}
export const fmt = (x, d = 4) => (x == null || Number.isNaN(x) ? "—" : !isFinite(x) ? String(x) : Number.isInteger(x) && Math.abs(x) < 1e15 ? x.toLocaleString("en-US") : Math.abs(x) >= 1e6 || (Math.abs(x) < 1e-4 && x !== 0) ? x.toExponential(d - 1) : (+x.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d }));

// ---------- JSON helpers ----------
export function flattenObj(v, pre = "", out = {}, { arrays = "index" } = {}) {
  if (Array.isArray(v)) {
    if (arrays === "json") { out[pre] = JSON.stringify(v); return out; }
    if (arrays === "join" && v.every((x) => x === null || typeof x !== "object")) { out[pre] = v.join("; "); return out; }
    if (!v.length) { out[pre] = ""; return out; }
    v.forEach((x, i) => flattenObj(x, pre ? `${pre}.${i}` : String(i), out, { arrays }));
  } else if (v && typeof v === "object") { const ks = Object.keys(v); if (!ks.length && pre) out[pre] = ""; for (const k of ks) flattenObj(v[k], pre ? `${pre}.${k}` : k, out, { arrays }); }
  else out[pre || "value"] = v;
  return out;
}
/** Find the list of records in parsed JSON: an array, JSON Lines, or the first array inside an object. */
export function findRecords(text) {
  const t = text.trim(); if (!t) throw new Error("Paste some JSON");
  let data;
  try { data = JSON.parse(t); }
  catch (e) { const lines = t.split(/\r?\n/).filter((l) => l.trim()); try { data = lines.map((l) => JSON.parse(l)); } catch { throw new Error("Not valid JSON: " + e.message.replace(/^JSON\.parse: /, "")); } }
  if (Array.isArray(data)) return { records: data, path: "$" };
  if (data && typeof data === "object") {
    const q = [[data, "$"]];
    while (q.length) { const [o, p] = q.shift(); for (const [k, x] of Object.entries(o)) { if (Array.isArray(x) && x.length && x.some((y) => y && typeof y === "object")) return { records: x, path: `${p}.${k}` }; if (x && typeof x === "object" && !Array.isArray(x)) q.push([x, `${p}.${k}`]); } }
    return { records: [data], path: "$" };
  }
  return { records: [{ value: data }], path: "$" };
}
export function recordsToTable(records, opts = {}) {
  const flat = records.map((r) => (r && typeof r === "object" ? flattenObj(r, "", {}, opts) : { value: r }));
  const headers = []; const seen = new Set(); for (const f of flat) for (const k of Object.keys(f)) if (!seen.has(k)) { seen.add(k); headers.push(k); }
  return { headers, rows: flat.map((f) => headers.map((h) => (f[h] == null ? (f[h] === null && opts.nulls ? "null" : "") : typeof f[h] === "object" ? JSON.stringify(f[h]) : String(f[h])))), types: headers.map((h) => { const vs = flat.map((f) => f[h]).filter((x) => x != null && x !== ""); return vs.length && vs.every((x) => typeof x === "number") ? (vs.every(Number.isInteger) ? "integer" : "number") : vs.length && vs.every((x) => typeof x === "boolean") ? "boolean" : null; }) };
}
export function convertValue(s, type) {
  if (s === "" || s == null) return null;
  if (numericTypes.has(type)) { const n = toNum(s); return isNaN(n) ? s : n; }
  if (type === "boolean") return /^(true|yes|y)$/i.test(s.trim());
  return s;
}
export function unflattenRow(obj) {
  const root = {};
  for (const [path, val] of Object.entries(obj)) {
    const parts = path.split("."); let cur = root;
    parts.forEach((p, i) => { if (i === parts.length - 1) cur[p] = val; else { if (cur[p] == null || typeof cur[p] !== "object") cur[p] = /^\d+$/.test(parts[i + 1]) ? [] : {}; cur = cur[p]; } });
  }
  return root;
}

// ---------- SQL ----------
const SQLQ = { mysql: ["`", "`"], postgres: ['"', '"'], sqlite: ['"', '"'], sqlserver: ["[", "]"] };
export function sqlIdent(name, dialect) { const clean = String(name).trim() || "col"; const [a, b] = SQLQ[dialect] || SQLQ.postgres; return a + clean.replace(new RegExp(b === "]" ? "\\]" : b, "g"), b + b) + b; }
export function sqlType(type, dialect, maxLen = 255) {
  const big = maxLen > 255;
  return { integer: dialect === "sqlserver" ? "INT" : "INTEGER", number: dialect === "postgres" ? "NUMERIC" : dialect === "sqlite" ? "REAL" : "DECIMAL(18,6)", boolean: dialect === "mysql" ? "TINYINT(1)" : dialect === "sqlserver" ? "BIT" : dialect === "sqlite" ? "INTEGER" : "BOOLEAN", date: dialect === "sqlite" ? "TEXT" : "DATE" }[type] || (dialect === "sqlite" ? "TEXT" : dialect === "sqlserver" ? (big ? "NVARCHAR(MAX)" : `NVARCHAR(${Math.max(1, maxLen)})`) : big ? "TEXT" : `VARCHAR(${Math.max(1, maxLen)})`);
}
export function sqlValue(v, type, dialect, { emptyNull = true } = {}) {
  if (v == null || (emptyNull && v === "")) return "NULL";
  if (numericTypes.has(type)) { const n = toNum(v); if (!isNaN(n)) return String(n); }
  if (type === "boolean" && typeof v !== "number") { const t = typeof v === "boolean" ? v : /^(true|yes|y|1)$/i.test(String(v).trim()); return dialect === "postgres" ? (t ? "TRUE" : "FALSE") : t ? "1" : "0"; }
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return dialect === "postgres" ? String(v).toUpperCase() : v ? "1" : "0";
  return (dialect === "sqlserver" ? "N'" : "'") + String(v).replace(/'/g, "''") + "'";
}
export function buildSql({ headers, rows, types }, { table = "my_table", dialect = "postgres", create = true, batch = 100, emptyNull = true, drop = false }) {
  const T = sqlIdent(table, dialect), cols = headers.map((h) => sqlIdent(h, dialect)), out = [];
  if (drop) out.push(`DROP TABLE IF EXISTS ${T};`);
  if (create) { const lens = headers.map((_, i) => Math.max(1, ...rows.map((r) => String(r[i] ?? "").length))); out.push(`CREATE TABLE ${T} (\n${cols.map((c, i) => `  ${c} ${sqlType(types[i], dialect, Math.ceil(lens[i] / 50) * 50)}`).join(",\n")}\n);`); out.push(""); }
  const b = Math.max(1, batch | 0);
  for (let i = 0; i < rows.length; i += b) {
    const chunk = rows.slice(i, i + b).map((r) => `(${r.map((v, j) => sqlValue(v, types[j], dialect, { emptyNull })).join(", ")})`);
    out.push(`INSERT INTO ${T} (${cols.join(", ")}) VALUES\n  ${chunk.join(",\n  ")};`);
  }
  return out.join("\n");
}

// ---------- JSONPath (Goessner / RFC 9535 subset with filters) ----------
function tokenizePath(path) {
  const p = path.trim(); if (!p.startsWith("$")) throw new Error("A JSONPath starts with $");
  const segs = []; let i = 1;
  const readBracket = () => { let depth = 0, s = "", q = null; for (; i < p.length; i++) { const c = p[i]; if (q) { s += c; if (c === "\\") { s += p[++i]; continue; } if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; s += c; continue; } if (c === "[" || c === "(") depth++; if (c === "]" || c === ")") { if (depth === 0) break; depth--; } s += c; } if (p[i] !== "]") throw new Error("Missing ]"); i++; return s.trim(); };
  while (i < p.length) {
    if (p.startsWith("..", i)) { i += 2; if (p[i] === "[") { i++; segs.push({ desc: true, sel: readBracket() }); } else { const m = /^(\*|[\w$-]+)/.exec(p.slice(i)); if (!m) throw new Error("Expected a name after .."); i += m[0].length; segs.push({ desc: true, sel: m[0] === "*" ? "*" : `'${m[0]}'` }); } }
    else if (p[i] === ".") { i++; const m = /^(\*|[\w$-]+)/.exec(p.slice(i)); if (!m) throw new Error("Expected a name after ."); i += m[0].length; segs.push({ sel: m[0] === "*" ? "*" : `'${m[0]}'` }); }
    else if (p[i] === "[") { i++; segs.push({ sel: readBracket() }); }
    else if (/\s/.test(p[i])) i++;
    else throw new Error(`Unexpected "${p[i]}" at position ${i}`);
  }
  return segs;
}
function splitTop(s, sep) { const out = []; let depth = 0, q = null, cur = ""; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === "\\") { cur += s[++i]; continue; } if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; cur += c; continue; } if ("([{".includes(c)) depth++; if (")]}".includes(c)) depth--; if (c === sep && depth === 0) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map((x) => x.trim()); }
// Small, safe expression evaluator for filters: @.a.b, $.x, literals, comparisons, &&, ||, !, arithmetic, =~ /re/, in, length()
function evalExpr(src, cur, root) {
  const toks = []; const re = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|(\/(?:[^/\\]|\\.)+\/[a-z]*)|(==|!=|<=|>=|&&|\|\||=~|[<>!()+\-*/%,])|([@$](?:\.[\w$-]+|\[[^\]]*\])*)|(true|false|null|in|nin|length|size|empty)\b)/y;
  let m, pos = 0; while (pos < src.length) { re.lastIndex = pos; m = re.exec(src); if (!m || m[0].length === 0) { if (/^\s*$/.test(src.slice(pos))) break; throw new Error(`Can't read filter near "${src.slice(pos, pos + 12)}"`); } pos = re.lastIndex; toks.push(m[1] ? { n: Number(m[1]) } : m[2] ? { s: m[2].slice(1, -1).replace(/\\(.)/g, "$1") } : m[3] ? { re: m[3] } : m[4] ? { op: m[4] } : m[5] ? { path: m[5] } : { kw: m[6] }); }
  let k = 0; const peek = () => toks[k], take = () => toks[k++];
  const resolve = (p) => { const base = p[0] === "@" ? cur : root; const r = query(base, "$" + p.slice(1)); return r.length ? r[0].value : undefined; };
  const prim = () => { const t = take(); if (!t) throw new Error("Filter ends too early");
    if (t.op === "(") { const v = or(); if (take()?.op !== ")") throw new Error("Missing )"); return v; }
    if (t.op === "!") return !prim(); if (t.op === "-") return -prim();
    if ("n" in t) return t.n; if ("s" in t) return t.s; if (t.re) return t.re; if (t.path) { const v = resolve(t.path); if (peek()?.op === "." ) take(); return v; }
    if (t.kw === "true") return true; if (t.kw === "false") return false; if (t.kw === "null") return null;
    if (t.kw === "length" || t.kw === "size") { if (take()?.op !== "(") throw new Error("Expected ("); const v = or(); take(); return v == null ? undefined : typeof v === "object" ? Object.keys(v).length : String(v).length; }
    if (t.op === "[") throw new Error("Array literals aren't supported in filters");
    throw new Error("Unexpected token in filter"); };
  const mul = () => { let a = prim(); while (["*", "/", "%"].includes(peek()?.op)) { const o = take().op, b = prim(); a = o === "*" ? a * b : o === "/" ? a / b : a % b; } return a; };
  const add = () => { let a = mul(); while (["+", "-"].includes(peek()?.op)) { const o = take().op, b = mul(); a = o === "+" ? a + b : a - b; } return a; };
  const eq = (a, b) => (a && typeof a === "object") || (b && typeof b === "object") ? JSON.stringify(a) === JSON.stringify(b) : a === b;
  const cmp = () => { let a = add(); for (;;) { const t = peek(); if (t && (["==", "!=", "<", ">", "<=", ">=", "=~"].includes(t.op) || t.kw === "in" || t.kw === "nin" || t.kw === "empty")) { take(); if (t.kw === "empty") { const b = prim(); const e = a == null || (typeof a === "object" ? !Object.keys(a).length : String(a) === ""); a = b ? e : !e; continue; } const b = add(); if (t.op === "=~") { const mm = /^\/(.*)\/([a-z]*)$/.exec(b); a = !!mm && typeof a === "string" && new RegExp(mm[1], mm[2].replace(/g/g, "")).test(a); } else if (t.kw) { const has = Array.isArray(b) ? b.some((x) => eq(x, a)) : typeof b === "string" ? b.includes(a) : false; a = t.kw === "in" ? has : !has; } else a = t.op === "==" ? eq(a, b) : t.op === "!=" ? !eq(a, b) : a == null || b == null ? false : t.op === "<" ? a < b : t.op === ">" ? a > b : t.op === "<=" ? a <= b : a >= b; } else return a; } };
  const and = () => { let a = cmp(); while (peek()?.op === "&&") { take(); const b = cmp(); a = !!a && !!b; } return a; };
  const or = () => { let a = and(); while (peek()?.op === "||") { take(); const b = and(); a = !!a || !!b; } return a; };
  const v = or(); if (k < toks.length) throw new Error("Unexpected text at the end of the filter"); return v;
}
/** Evaluate a JSONPath. Returns [{ path, value }]. */
export function query(root, path) {
  let nodes = [{ path: "$", value: root }];
  const kids = (n) => { const v = n.value; if (Array.isArray(v)) return v.map((x, i) => ({ path: `${n.path}[${i}]`, value: x })); if (v && typeof v === "object") return Object.keys(v).map((k) => ({ path: `${n.path}[${JSON.stringify(k).replace(/^"|"$/g, "'")}]`, value: v[k] })); return []; };
  const all = (n) => { const out = [n]; for (const c of kids(n)) out.push(...all(c)); return out; };
  for (const seg of tokenizePath(path)) {
    const base = seg.desc ? nodes.flatMap(all) : nodes, next = [];
    for (const n of base) {
      for (const part of seg.sel === "*" ? ["*"] : splitTop(seg.sel, ",")) {
        const v = n.value;
        if (part === "*") { next.push(...kids(n)); continue; }
        if (/^\?/.test(part)) { const ex = part.replace(/^\?\s*/, "").replace(/^\((.*)\)$/s, "$1"); for (const c of kids(n)) if (evalExpr(ex, c.value, root)) next.push(c); continue; }
        if (/^['"]/.test(part)) { const key = part.slice(1, -1).replace(/\\(.)/g, "$1"); if (v && typeof v === "object" && !Array.isArray(v) && Object.hasOwn(v, key)) next.push({ path: `${n.path}['${key}']`, value: v[key] }); else if (Array.isArray(v) && key === "length") next.push({ path: `${n.path}.length`, value: v.length }); continue; }
        const sl = /^(-?\d*)\s*:\s*(-?\d*)(?:\s*:\s*(-?\d+))?$/.exec(part);
        if (sl && Array.isArray(v)) { const L = v.length, step = sl[3] ? +sl[3] : 1; if (!step) continue; let a = sl[1] === "" ? (step > 0 ? 0 : L - 1) : +sl[1], b = sl[2] === "" ? (step > 0 ? L : -L - 1) : +sl[2]; if (a < 0) a += L; if (b < 0) b += L; if (step > 0) { for (let i = Math.max(0, a); i < Math.min(L, b); i += step) next.push({ path: `${n.path}[${i}]`, value: v[i] }); } else for (let i = Math.min(L - 1, a); i > Math.max(-1, b); i += step) next.push({ path: `${n.path}[${i}]`, value: v[i] }); continue; }
        if (/^-?\d+$/.test(part) && Array.isArray(v)) { let i = +part; if (i < 0) i += v.length; if (i >= 0 && i < v.length) next.push({ path: `${n.path}[${i}]`, value: v[i] }); continue; }
        if (/^[\w$-]+$/.test(part) && v && typeof v === "object" && !Array.isArray(v) && Object.hasOwn(v, part)) next.push({ path: `${n.path}['${part}']`, value: v[part] });
      }
    }
    nodes = next;
  }
  return nodes;
}

// ---------- JSON diff ----------
/** Deep compare. Returns [{ op: "add"|"remove"|"replace", path (JSON Pointer), from?, to? }]. Key order is ignored. */
export function jsonDiff(a, b, { ignoreArrayOrder = false, tolerance = 0, ignoreCase = false } = {}, path = "", out = []) {
  const ptr = (k) => `${path}/${String(k).replace(/~/g, "~0").replace(/\//g, "~1")}`;
  const same = (x, y) => { if (typeof x === "number" && typeof y === "number") return Math.abs(x - y) <= tolerance; if (ignoreCase && typeof x === "string" && typeof y === "string") return x.toLowerCase() === y.toLowerCase(); return x === y; };
  const typ = (x) => (x === null ? "null" : Array.isArray(x) ? "array" : typeof x);
  if (typ(a) !== typ(b)) { out.push({ op: "replace", path, from: a, to: b }); return out; }
  if (Array.isArray(a)) {
    if (ignoreArrayOrder) {
      const key = (x) => JSON.stringify(canon(x)); const bk = b.map(key), used = new Set();
      a.forEach((x, i) => { const k = key(x), j = bk.findIndex((y, jj) => y === k && !used.has(jj)); if (j >= 0) used.add(j); else out.push({ op: "remove", path: ptr(i), from: x }); });
      b.forEach((y, j) => { if (!used.has(j)) out.push({ op: "add", path: ptr(j), to: y }); });
      return out;
    }
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) jsonDiff(a[i], b[i], arguments[2], ptr(i), out);
    for (let i = n; i < b.length; i++) out.push({ op: "add", path: ptr(i), to: b[i] });
    for (let i = a.length - 1; i >= n; i--) out.push({ op: "remove", path: ptr(i), from: a[i] });
    return out;
  }
  if (a && typeof a === "object") {
    for (const k of Object.keys(a)) if (!Object.hasOwn(b, k)) out.push({ op: "remove", path: ptr(k), from: a[k] }); else jsonDiff(a[k], b[k], arguments[2], ptr(k), out);
    for (const k of Object.keys(b)) if (!Object.hasOwn(a, k)) out.push({ op: "add", path: ptr(k), to: b[k] });
    return out;
  }
  if (!same(a, b)) out.push({ op: "replace", path, from: a, to: b });
  return out;
}
export const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);

// ---------- mock data ----------
export function rng(seed) { let s = (seed >>> 0) || 0x9e3779b9; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const FIRST = ["Aarav", "Amara", "Ana", "Ben", "Carlos", "Chloe", "Daniel", "Diya", "Elena", "Emeka", "Fatima", "Gabriel", "Hana", "Isabella", "Ivan", "Jamal", "Ji-woo", "Kai", "Kavya", "Leila", "Liam", "Lucas", "Maya", "Mei", "Mohammed", "Noah", "Nia", "Olivia", "Omar", "Priya", "Rafael", "Rohan", "Sakura", "Samuel", "Sara", "Sofia", "Tariq", "Thandiwe", "Tomás", "Valentina", "Wei", "Yara", "Yusuf", "Zainab", "Zoe", "Arjun", "Ines", "Mateo", "Ngozi", "Ravi"];
const LAST = ["Adeyemi", "Ahmed", "Alvarez", "Andersen", "Bauer", "Chen", "Costa", "Das", "Dubois", "Evans", "Fernandes", "Garcia", "Gupta", "Haddad", "Ivanova", "Jensen", "Johnson", "Kaur", "Khan", "Kim", "Kowalski", "Lee", "Lopez", "Martin", "Mensah", "Moreau", "Müller", "Nakamura", "Nguyen", "Novak", "Okafor", "Patel", "Petrov", "Reyes", "Rossi", "Santos", "Schmidt", "Sharma", "Silva", "Singh", "Smith", "Suzuki", "Tanaka", "Torres", "Wang", "Williams", "Yilmaz", "Zhang", "Ortiz", "Iyer"];
const CITIES = [["Mumbai", "Maharashtra", "India", "IN"], ["Bengaluru", "Karnataka", "India", "IN"], ["Austin", "Texas", "United States", "US"], ["Portland", "Oregon", "United States", "US"], ["Toronto", "Ontario", "Canada", "CA"], ["London", "England", "United Kingdom", "GB"], ["Manchester", "England", "United Kingdom", "GB"], ["Berlin", "Berlin", "Germany", "DE"], ["Paris", "Île-de-France", "France", "FR"], ["Lagos", "Lagos", "Nigeria", "NG"], ["Nairobi", "Nairobi", "Kenya", "KE"], ["São Paulo", "São Paulo", "Brazil", "BR"], ["Mexico City", "CDMX", "Mexico", "MX"], ["Tokyo", "Tokyo", "Japan", "JP"], ["Seoul", "Seoul", "South Korea", "KR"], ["Sydney", "New South Wales", "Australia", "AU"], ["Madrid", "Madrid", "Spain", "ES"], ["Singapore", "Singapore", "Singapore", "SG"], ["Dubai", "Dubai", "United Arab Emirates", "AE"], ["Stockholm", "Stockholm", "Sweden", "SE"]];
const STREETS = ["Maple", "Oak", "Cedar", "Park", "Lake", "Hill", "River", "Station", "Market", "Church", "Mill", "Garden", "Elm", "High", "King", "Queen", "Bridge", "Sunset", "Harbor", "Willow"];
const STREET_T = ["Street", "Avenue", "Road", "Lane", "Drive", "Way", "Court", "Place"];
const CO_A = ["Blue", "Bright", "North", "Silver", "Green", "Swift", "Prime", "Clear", "Red", "Bold", "Quiet", "True"], CO_B = ["Harbor", "Peak", "Leaf", "Field", "Stone", "Wave", "Pixel", "Forge", "Orbit", "Bridge", "Lantern", "Cedar"], CO_C = ["Labs", "Systems", "Co", "Studio", "Group", "Works", "Ltd", "Inc", "Partners", "Analytics"];
const JOBS = ["Software Engineer", "Product Manager", "Data Analyst", "Designer", "Sales Lead", "Accountant", "Nurse", "Teacher", "Support Specialist", "Marketing Manager", "Operations Lead", "HR Partner", "QA Engineer", "Researcher", "Consultant"];
const DEPTS = ["Engineering", "Sales", "Marketing", "Finance", "Operations", "Support", "HR", "Design", "Legal", "Research"];
const PRODUCTS = ["Wireless Mouse", "Desk Lamp", "Notebook", "Water Bottle", "Backpack", "Headphones", "Coffee Mug", "Yoga Mat", "Phone Case", "Keyboard", "Running Shoes", "Sunglasses", "Plant Pot", "Throw Blanket", "Chef Knife", "Bluetooth Speaker", "Desk Chair", "Monitor Stand", "Tea Sampler", "Sketchbook"];
const CATS = ["Electronics", "Home", "Office", "Sports", "Kitchen", "Fashion", "Garden", "Books", "Toys", "Beauty"];
const WORDS = "the of and to in is it you that was for on are with as be at one have this from or had by word but what some we can out other were all there when up use your how said an each she which do their time if will way about many then them write would like so these her long make thing see him two has look more day could go come did number sound no most people my over know water than call first who may down side been now find".split(" ");
const DOMAINS = ["example.com", "example.org", "example.net", "mail.test", "inbox.test"];
const pick = (r, a) => a[Math.floor(r() * a.length)];
const int = (r, a, b) => Math.floor(a + r() * (b - a + 1));
const pad = (n, w = 2) => String(n).padStart(w, "0");
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
const isoDate = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const MOCK_TYPES = {
  id: "1, 2, 3…", uuid: "UUID v4", firstName: "First name", lastName: "Last name", fullName: "Full name", email: "Email (example domains)", username: "Username", phone: "Phone (+1 555 numbers)", company: "Company", jobTitle: "Job title", department: "Department",
  street: "Street address", city: "City", state: "State / region", country: "Country", countryCode: "Country code", zip: "Postal code", lat: "Latitude", lng: "Longitude",
  date: "Date (last 5 years)", datetime: "Date and time (ISO)", futureDate: "Date (next year)", birthdate: "Birth date (18–80)", age: "Age 18–80",
  int: "Integer int(min,max)", float: "Decimal float(min,max,decimals)", price: "Price", quantity: "Quantity 1–10", boolean: "true/false", percent: "Percent 0–100",
  product: "Product name", category: "Category", sku: "SKU", status: "Order status", currency: "Currency code", color: "Hex color", url: "URL", ip: "IPv4", word: "Word", sentence: "Sentence", paragraph: "Paragraph", enum: "One of enum(a|b|c)", rating: "Rating 1–5",
};
export function mockValue(type, r, ctx) {
  const [t, argStr] = (/^(\w+)(?:\((.*)\))?$/.exec(type.trim()) || [, type]).slice(1), args = argStr ? argStr.split(/[,|]/).map((s) => s.trim()) : [];
  const now = Date.UTC(2026, 11, 1);
  const person = (ctx.person ??= { first: pick(r, FIRST), last: pick(r, LAST) }), place = (ctx.place ??= pick(r, CITIES));
  switch (t) {
    case "id": return ctx.i + 1;
    case "uuid": { const h = Array.from({ length: 32 }, () => int(r, 0, 15).toString(16)); h[12] = "4"; h[16] = (8 + int(r, 0, 3)).toString(16); const s = h.join(""); return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`; }
    case "firstName": return person.first; case "lastName": return person.last; case "fullName": case "name": return `${person.first} ${person.last}`;
    case "email": return `${slug(person.first)}.${slug(person.last)}${int(r, 1, 99)}@${pick(r, DOMAINS)}`;
    case "username": return `${slug(person.first).replace(/\./g, "")}${pick(r, ["_", ".", ""])}${slug(person.last).slice(0, 4)}${int(r, 1, 999)}`;
    case "phone": return `+1-555-${pad(int(r, 100, 999), 3)}-${pad(int(r, 0, 9999), 4)}`;
    case "company": return `${pick(r, CO_A)}${pick(r, CO_B)} ${pick(r, CO_C)}`; case "jobTitle": return pick(r, JOBS); case "department": return pick(r, DEPTS);
    case "street": return `${int(r, 1, 999)} ${pick(r, STREETS)} ${pick(r, STREET_T)}`; case "city": return place[0]; case "state": return place[1]; case "country": return place[2]; case "countryCode": return place[3];
    case "zip": return pad(int(r, 10000, 99999), 5); case "lat": return +(r() * 180 - 90).toFixed(5); case "lng": return +(r() * 360 - 180).toFixed(5);
    case "date": return isoDate(now - r() * 5 * 365 * 864e5); case "futureDate": return isoDate(now + r() * 365 * 864e5);
    case "datetime": return new Date(now - r() * 2 * 365 * 864e5).toISOString().replace(/\.\d+Z$/, "Z");
    case "birthdate": return isoDate(now - (18 + r() * 62) * 365.25 * 864e5); case "age": return int(r, 18, 80);
    case "int": return int(r, +(args[0] ?? 0), +(args[1] ?? 1000)); case "float": return +((+(args[0] ?? 0)) + r() * ((+(args[1] ?? 100)) - (+(args[0] ?? 0)))).toFixed(+(args[2] ?? 2));
    case "price": return +(Math.round((2 + r() ** 2 * 300) * 100) / 100 - 0.01).toFixed(2); case "quantity": return int(r, 1, 10); case "boolean": case "bool": return r() < 0.5; case "percent": return int(r, 0, 100); case "rating": return int(r, 1, 5);
    case "product": return pick(r, PRODUCTS); case "category": return pick(r, CATS); case "sku": return `${pick(r, CATS).slice(0, 3).toUpperCase()}-${pad(int(r, 0, 99999), 5)}`;
    case "status": return pick(r, ["pending", "paid", "shipped", "delivered", "delivered", "delivered", "cancelled", "refunded"]); case "currency": return pick(r, ["USD", "EUR", "INR", "GBP", "JPY", "BRL"]);
    case "color": return "#" + pad(int(r, 0, 0xffffff).toString(16), 6); case "url": return `https://${pick(r, DOMAINS)}/${pick(r, WORDS)}/${int(r, 1, 999)}`; case "ip": return `${int(r, 1, 223)}.${int(r, 0, 255)}.${int(r, 0, 255)}.${int(r, 1, 254)}`;
    case "word": return pick(r, WORDS); case "sentence": { const n = int(r, 6, 14), w = Array.from({ length: n }, () => pick(r, WORDS)).join(" "); return w[0].toUpperCase() + w.slice(1) + "."; }
    case "paragraph": return Array.from({ length: int(r, 3, 5) }, () => mockValue("sentence", r, ctx)).join(" ");
    case "enum": case "oneOf": return args.length ? pick(r, args) : "";
    default: throw new Error(`Unknown type "${t}". Use one of: ${Object.keys(MOCK_TYPES).join(", ")}`);
  }
}
export const MOCK_PRESETS = {
  Users: "id: id\nfirst_name: firstName\nlast_name: lastName\nemail: email\nphone: phone\ncity: city\ncountry: country\nsigned_up: date\nis_active: boolean",
  Orders: "order_id: id\ncustomer: fullName\nproduct: product\ncategory: category\nquantity: quantity\nunit_price: price\nstatus: status\nordered_at: datetime",
  Products: "sku: sku\nname: product\ncategory: category\nprice: price\nstock: int(0,500)\nrating: float(1,5,1)\ncolor: color",
  Employees: "employee_id: id\nname: fullName\nemail: email\njob_title: jobTitle\ndepartment: department\nsalary: int(30000,180000)\nstart_date: date\ncity: city",
  Transactions: "id: uuid\ndate: date\naccount: int(10000,99999)\ndescription: enum(Groceries|Rent|Salary|Coffee|Transport|Utilities|Refund)\namount: float(-500,2500,2)\ncurrency: currency",
  Addresses: "id: id\nname: fullName\nstreet: street\ncity: city\nstate: state\npostal_code: zip\ncountry: country\nlat: lat\nlng: lng",
};
export function parseSchema(text) {
  const fields = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => { const m = /^([^:=]+)[:=]\s*(.+)$/.exec(l); if (!m) throw new Error(`Write each field as "name: type" (got "${l}")`); return { name: m[1].trim(), type: m[2].trim() }; });
  if (!fields.length) throw new Error("Add at least one field");
  return fields;
}
export function mockRecords(fields, n, seed) {
  const r = rng(seed); const out = [];
  for (let i = 0; i < n; i++) { const ctx = { i }; const o = {}; for (const f of fields) { o[f.name] = f.type.endsWith("?") ? (r() < 0.15 ? null : mockValue(f.type.slice(0, -1), r, ctx)) : mockValue(f.type, r, ctx); } out.push(o); }
  return out;
}
