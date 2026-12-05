// Code formatters and minifiers: YAML (js-yaml), SQL (sql-formatter), XML (DOMParser), HTML, CSS.
// Libraries are vendored in js/vendor and loaded only when one of these tools opens.
import { ioPanes, controls, debounce, utf8, bytes, vendorImport, vendorScript } from "../ui.js";

let yamlLib;
const yaml = async () => (yamlLib ??= await vendorImport("js-yaml.mjs"));
const sql = async () => { await vendorScript("sql-formatter.min.js"); return window.sqlFormatter; };

// ---------- samples ----------
const S = {
  yaml: `# app config\nname: localkit\nversion: 0.2.0\nfeatures:\n  offline: true\n  uploads: false\ncategories: [pdf, image, data, developer]\nowner:\n    name: Nikki\n    email: hello@example.com\n`,
  json: `{"name":"localkit","version":"0.2.0","features":{"offline":true,"uploads":false},"categories":["pdf","image","data"]}`,
  sql: `select u.id, u.name, count(o.id) as orders, sum(o.total) as revenue from users u left join orders o on o.user_id = u.id where u.created_at >= '2026-01-01' and u.status in ('active','trial') group by u.id, u.name having count(o.id) > 2 order by revenue desc limit 20;`,
  xml: `<?xml version="1.0" encoding="UTF-8"?><catalog><book id="bk101"><author>Gambardella, Matthew</author><title>XML Developer's Guide</title><price currency="USD">44.95</price><!-- first edition --></book><book id="bk102"><author>Ralls, Kim</author><title>Midnight Rain</title><price currency="USD">5.95</price></book></catalog>`,
  html: `<!DOCTYPE html><html><head><title>Demo</title><style>body{margin:0}</style></head><body><!-- nav --><nav class="top"><a href="/">Home</a><a href="/tools">Tools</a></nav><main><h1>Hello</h1><p>Some <b>bold</b> and <i>italic</i> text.<br>New line.</p><ul><li>One</li><li>Two</li></ul><pre>  keep
    this</pre></main></body></html>`,
  css: `/* buttons */ .btn{display:inline-flex;padding:8px 14px;border-radius:8px;background:#4d7cff;color:#fff}.btn:hover,.btn:focus-visible{background:#3a66e6}@media (max-width:600px){.btn{width:100%;content:"a { b }"}}`,
};

// ---------- CSS ----------
// Split CSS into tokens while keeping strings and comments intact.
function cssTokens(src) {
  const out = [];
  let i = 0, buf = "";
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); const end = e < 0 ? src.length : e + 2; out.push(buf, { comment: src.slice(i, end) }); buf = ""; i = end; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1; buf += src.slice(i, j + 1); i = j + 1; continue; }
    if ("{};".includes(c)) { out.push(buf, c); buf = ""; i++; continue; }
    buf += c; i++;
  }
  out.push(buf);
  return out.filter((t) => t !== "");
}
const squash = (s) => s.replace(/\s+/g, " ").trim();
function cssFormat(src, ind) {
  let depth = 0, out = "";
  const pad = () => ind.repeat(depth);
  for (const t of cssTokens(src)) {
    if (typeof t === "object") { out += pad() + t.comment.trim() + "\n"; continue; }
    if (t === "{") { out = out.replace(/\s*$/, "") + " {\n"; depth++; continue; }
    if (t === "}") { if (!/[\n{]\s*$/.test(out)) out = out.replace(/\s*$/, "") + ";\n"; depth = Math.max(0, depth - 1); out += pad() + "}\n" + (depth ? "" : "\n"); continue; }
    if (t === ";") { out = out.replace(/\s*$/, "") + ";\n"; continue; }
    const s = squash(t);
    if (!s) continue;
    // selector lists one per line; declarations get "prop: value"
    const decl = /^[-\w]+\s*:/.test(s) && depth > 0 && !/^[-\w]+:(hover|focus|active|not|is|where|has|nth|first|last|before|after)/.test(s);
    out += pad() + (decl ? s.replace(/^([-\w]+)\s*:\s*/, "$1: ") : s.replace(/\s*,\s*/g, ",\n" + pad()));
  }
  return out.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
function cssMinify(src) {
  return cssTokens(src).map((t) => {
    if (typeof t === "string" && !"{};".includes(t) && !t.trim()) return "";
    if (typeof t === "object") return t.comment.startsWith("/*!") ? t.comment : "";
    if ("{};".includes(t)) return t;
    // collapse whitespace outside strings
    return t.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/).map((p, i) => (i % 2 ? p : p.replace(/\s+/g, " ").replace(/\s*([,>+~:(])\s*/g, "$1").replace(/\s*\)/g, ")"))).join("").trim()
      .replace(/\band\(/g, "and (");
  }).filter((t, i, a) => !(t === ";" && a[i + 1] === "}")).join("");
}

// ---------- HTML ----------
const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const INLINE = new Set("a abbr b bdi bdo br cite code data dfn em i kbd mark q s samp small span strong sub sup time u var".split(" "));
const RAW = new Set(["pre", "textarea", "script", "style"]);
function htmlTokens(src) {
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?([a-zA-Z][\w:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\s*\/?>/gi;
  const out = [];
  let last = 0, m;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ text: src.slice(last, m.index) });
    const tag = m[0], name = (m[1] || "").toLowerCase();
    if (tag.startsWith("<!--")) out.push({ comment: tag });
    else if (/^<!doctype/i.test(tag)) out.push({ doctype: tag });
    else if (tag.startsWith("</")) out.push({ close: name, raw: tag });
    else {
      out.push({ open: name, raw: tag, self: VOID.has(name) || tag.endsWith("/>") });
      if (RAW.has(name)) {
        const end = src.toLowerCase().indexOf("</" + name, re.lastIndex);
        const stop = end < 0 ? src.length : end;
        if (stop > re.lastIndex) out.push({ raw: src.slice(re.lastIndex, stop), keep: name });
        re.lastIndex = stop;
      }
    }
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ text: src.slice(last) });
  return out;
}
function htmlFormat(src, ind) {
  let depth = 0, out = [], line = "";
  const flush = () => { if (line.trim()) out.push(ind.repeat(depth) + line.trim()); line = ""; };
  for (const t of htmlTokens(src)) {
    if (t.text != null) { const s = t.text.replace(/\s+/g, " "); if (s.trim()) line += s; else if (line) line += " "; continue; }
    if (t.keep) { // preserve pre/textarea exactly; re-indent script/style lightly
      if (t.keep === "pre" || t.keep === "textarea") line += t.raw;
      else { flush(); depth++; for (const l of t.raw.trim().split("\n")) if (l.trim()) out.push(ind.repeat(depth) + l.trim()); depth--; }
      continue;
    }
    if (t.comment || t.doctype) { flush(); out.push(ind.repeat(depth) + (t.comment || t.doctype)); continue; }
    if (t.open) {
      if (INLINE.has(t.open) || (RAW.has(t.open) && (t.open === "pre" || t.open === "textarea"))) { line += t.raw; continue; }
      flush(); out.push(ind.repeat(depth) + t.raw);
      if (!t.self && !RAW.has(t.open)) depth++;
      continue;
    }
    if (t.close) {
      if (INLINE.has(t.close) || t.close === "pre" || t.close === "textarea") { line += t.raw; continue; }
      if (!RAW.has(t.close)) { flush(); depth = Math.max(0, depth - 1); }
      // fold "<li>One</li>" back onto one line
      const prev = out[out.length - 1];
      if (prev && !line && new RegExp(`^\\s*<${t.close}[\\s>]`, "i").test(prev) && !prev.includes("</")) { out[out.length - 1] = prev + t.raw; continue; }
      if (out.length >= 2 && !line) {
        const opener = out[out.length - 2], body = out[out.length - 1];
        if (new RegExp(`^\\s*<${t.close}[\\s>]`, "i").test(opener) && !/^\s*</.test(body) && body.length < 100) { out.splice(-2, 2, opener + body.trim() + t.raw); continue; }
      }
      flush(); out.push(ind.repeat(depth) + t.raw);
    }
  }
  flush();
  return out.join("\n") + "\n";
}
function htmlMinify(src, keepComments) {
  return htmlTokens(src).map((t) => {
    if (t.keep) return t.keep === "style" ? cssMinify(t.raw) : t.keep === "script" ? t.raw.trim() : t.raw;
    if (t.comment) return keepComments || /^<!--\[if/.test(t.comment) ? t.comment : "";
    if (t.text != null) return t.text.replace(/\s+/g, " ");
    return (t.raw || t.doctype).replace(/\s+/g, " ").replace(/\s+(\/?>)$/, "$1");
  }).join("").replace(/>\s+</g, (m, i, s) => "> <").replace(/\s*(<\/?(?:html|head|body|div|p|ul|ol|li|nav|main|section|header|footer|meta|link|title|h[1-6]|table|tr|td|th|thead|tbody)[\s>\/])/gi, "$1").trim();
}

// ---------- XML ----------
function xmlParse(src) {
  const doc = new DOMParser().parseFromString(src, "application/xml");
  const err = doc.querySelector("parsererror");
  if (err) {
    const msg = err.textContent.replace(/\s+/g, " ").replace(/^.*?error[^:]*:\s*/i, "").replace(/Below is a rendering.*$/i, "").trim();
    throw new Error(msg || "XML is not well-formed");
  }
  return doc;
}
function xmlFormat(src, ind) {
  const doc = xmlParse(src);
  const decl = (src.match(/^\s*<\?xml[^>]*\?>/) || [""])[0].trim();
  const escT = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escA = (s) => escT(s).replace(/"/g, "&quot;");
  const walk = (n, d) => {
    const pad = ind.repeat(d);
    switch (n.nodeType) {
      case 1: {
        const attrs = [...n.attributes].map((a) => ` ${a.name}="${escA(a.value)}"`).join("");
        const kids = [...n.childNodes].filter((c) => !(c.nodeType === 3 && !c.nodeValue.trim()));
        if (!kids.length) return `${pad}<${n.nodeName}${attrs}/>`;
        if (kids.length === 1 && kids[0].nodeType === 3) return `${pad}<${n.nodeName}${attrs}>${escT(kids[0].nodeValue.trim())}</${n.nodeName}>`;
        return `${pad}<${n.nodeName}${attrs}>\n${kids.map((k) => walk(k, d + 1)).join("\n")}\n${pad}</${n.nodeName}>`;
      }
      case 3: return pad + escT(n.nodeValue.trim());
      case 4: return `${pad}<![CDATA[${n.nodeValue}]]>`;
      case 7: return `${pad}<?${n.target} ${n.data}?>`;
      case 8: return `${pad}<!--${n.nodeValue}-->`;
      default: return "";
    }
  };
  return (decl ? decl + "\n" : "") + [...doc.childNodes].map((n) => walk(n, 0)).filter(Boolean).join("\n") + "\n";
}
const xmlMinify = (src) => { xmlParse(src); return src.replace(/>\s+</g, "><").replace(/<!--[\s\S]*?-->/g, "").trim(); };

// ---------- SQL ----------
function sqlMinify(src) {
  let out = "", i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"' || c === "`") { let j = i + 1; while (j < src.length && !(src[j] === c && src[j + 1] !== c)) j += src[j] === c ? 2 : 1; out += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === "-" && src[i + 1] === "-") { const e = src.indexOf("\n", i); i = e < 0 ? src.length : e; out += " "; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; out += " "; continue; }
    if (/\s/.test(c)) { out += " "; while (/\s/.test(src[i])) i++; continue; }
    out += c; i++;
  }
  return out.replace(/ ?([,;=<>]) ?/g, "$1").replace(/\( /g, "(").replace(/ \)/g, ")").replace(/,/g, ", ").replace(/ +/g, " ").trim();
}

const DIALECTS = [["sql", "Standard SQL"], ["postgresql", "PostgreSQL"], ["mysql", "MySQL"], ["mariadb", "MariaDB"], ["sqlite", "SQLite"], ["tsql", "SQL Server"], ["plsql", "Oracle PL/SQL"], ["bigquery", "BigQuery"], ["snowflake", "Snowflake"], ["redshift", "Redshift"], ["spark", "Spark"]];

const TOOLS = {
  "yaml-formatter": { sample: S.yaml, mode: true, modes: [["fmt", "Format YAML"], ["json", "YAML → JSON"]],
    run: async (s, v, ind) => { const y = await yaml(); const doc = y.load(s); return v("mode") === "json" ? JSON.stringify(doc, null, ind) : y.dump(doc, { indent: typeof ind === "number" ? ind : 2, lineWidth: 120, noRefs: true }); } },
  "yaml-to-json": { sample: S.yaml, mode: true, modes: [["auto", "Auto-detect"], ["y2j", "YAML → JSON"], ["j2y", "JSON → YAML"]],
    run: async (s, v, ind, ctx) => {
      const y = await yaml();
      let m = v("mode");
      if (m === "auto") m = /^\s*[{[]/.test(s) ? "j2y" : "y2j";
      ctx.note = m === "y2j" ? "YAML → JSON" : "JSON → YAML";
      return m === "y2j" ? JSON.stringify(y.load(s), null, ind) : y.dump(JSON.parse(s), { indent: typeof ind === "number" ? ind : 2, lineWidth: 120, noRefs: true });
    } },
  "sql-formatter": { sample: S.sql, dialect: true, upper: true,
    run: async (s, v, ind) => (await sql()).format(s, { language: v("dialect"), tabWidth: typeof ind === "number" ? ind : 2, useTabs: ind === "\t", keywordCase: v("kw"), linesBetweenQueries: 2 }) },
  "sql-minifier": { sample: S.sql, run: async (s) => sqlMinify(s), noIndent: true },
  "xml-formatter": { sample: S.xml, mode: true, modes: [["fmt", "Pretty-print"], ["min", "Minify"]],
    run: async (s, v, ind) => (v("mode") === "min" ? xmlMinify(s) : xmlFormat(s, typeof ind === "number" ? " ".repeat(ind) : ind)) },
  "xml-validator": { sample: S.xml, noIndent: true, validate: true,
    run: async (s) => { const d = xmlParse(s); const all = d.getElementsByTagName("*"); return `✓ Well-formed XML\n\nRoot element: <${d.documentElement.nodeName}>\nElements: ${all.length}\nAttributes: ${[...all].reduce((a, e) => a + e.attributes.length, 0)}\nMax depth: ${(function depth(n) { return n.children.length ? 1 + Math.max(...[...n.children].map(depth)) : 1; })(d.documentElement)}`; } },
  "html-formatter": { sample: S.html, run: async (s, v, ind) => htmlFormat(s, typeof ind === "number" ? " ".repeat(ind) : ind) },
  "html-minifier": { sample: S.html, noIndent: true, comments: true, run: async (s, v) => htmlMinify(s, v("keepc")) },
  "css-formatter": { sample: S.css, run: async (s, v, ind) => cssFormat(s, typeof ind === "number" ? " ".repeat(ind) : ind) },
  "css-minifier": { sample: S.css, noIndent: true, run: async (s) => cssMinify(s) },
};
export const IMPLEMENTED = Object.keys(TOOLS);
export { htmlFormat, cssFormat, cssMinify, htmlMinify, sqlMinify, xmlFormat };

export default function mount(root, { tool }) {
  const t = TOOLS[tool.id];
  const fields = [];
  if (t.mode) fields.push({ id: "mode", label: "Mode", type: "select", value: t.modes[0][0], options: t.modes });
  if (t.dialect) fields.push({ id: "dialect", label: "Dialect", type: "select", value: "sql", options: DIALECTS });
  if (t.upper) fields.push({ id: "kw", label: "Keywords", type: "select", value: "upper", options: [["upper", "UPPERCASE"], ["lower", "lowercase"], ["preserve", "Keep as typed"]] });
  if (!t.noIndent) fields.push({ id: "indent", label: "Indent", type: "select", value: "2", options: [["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tabs"]] });
  if (t.comments) fields.push({ id: "keepc", label: "Keep comments", type: "checkbox" });
  const ctl = fields.length ? controls(root, fields) : { val: () => null };
  const status = document.createElement("p");
  status.className = "status";
  status.setAttribute("role", "status");
  root.appendChild(status);
  const io = ioPanes(root, { sample: t.sample, key: tool.id });
  let seq = 0;
  const run = async () => {
    const my = ++seq;
    const src = io.input.value;
    if (!src.trim()) { io.output.value = ""; status.className = "status"; status.textContent = "Paste something to start."; return; }
    const ind = t.noIndent ? 2 : ctl.val("indent") === "tab" ? "\t" : Number(ctl.val("indent"));
    const ctx = {};
    try {
      const out = await t.run(src, ctl.val, ind, ctx);
      if (my !== seq) return;
      io.output.value = out;
      const a = utf8(src).length, b = utf8(out).length;
      status.className = "status ok";
      status.textContent = t.validate ? "✓ Valid" : `✓ ${ctx.note ? ctx.note + " · " : ""}${bytes(a)} → ${bytes(b)}${b < a ? ` (${Math.round((1 - b / a) * 100)}% smaller)` : ""}`;
    } catch (e) {
      if (my !== seq) return;
      io.output.value = "";
      status.className = "status bad";
      const where = e.mark ? ` at line ${e.mark.line + 1}, column ${e.mark.column + 1}` : "";
      status.textContent = `✗ ${t.validate ? "Not well-formed" : "Could not parse"}${where}: ${(e.reason || e.message || String(e)).split("\n")[0]}`;
    }
  };
  io.input.addEventListener("input", debounce(run, 150));
  root.addEventListener("change", run);
  run();
}
