// v2 developer converters: JSON → typed classes in 9 languages, config formats (YAML/TOML/ENV/INI/properties),
// tables, JSX, IDs, Docker, headers and API docs. Text in → text out, run by transform.js mountOp.
import { mountOp } from "./transform.js";
import { vendorImport } from "../ui.js";
import { parseCSV } from "../lib/data-core.js";

const yaml = () => vendorImport("js-yaml.mjs");
const j = (s) => { try { return JSON.parse(s); } catch (e) { throw new Error("Invalid JSON: " + e.message); } };
const lines = (s) => s.split(/\r?\n/);
const wordsOf = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
const pascal = (s) => { const w = wordsOf(s).map((x) => x[0].toUpperCase() + x.slice(1)).join("") || "Field"; return /^\d/.test(w) ? "N" + w : w; };
const camel = (s) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };
const snake = (s) => { const w = wordsOf(s).map((x) => x.toLowerCase()).join("_") || "field"; return /^\d/.test(w) ? "n_" + w : w; };
const singular = (s) => (/ies$/i.test(s) ? s.replace(/ies$/i, "y") : /(ss|us)$/i.test(s) ? s : /s$/i.test(s) && s.length > 3 ? s.slice(0, -1) : s + "Item");
const ROOT = { id: "root", label: "Root type name", value: "Root" };
const SAMPLE_JSON = `{\n  "id": 42,\n  "name": "Asha Rao",\n  "email": "asha@example.com",\n  "is_active": true,\n  "score": 97.5,\n  "tags": ["admin", "beta"],\n  "address": { "city": "Pune", "zip": "411001" },\n  "orders": [\n    { "order_id": "A-1", "total": 1299.5, "paid": true },\n    { "order_id": "A-2", "total": 499, "paid": false, "coupon": "SAVE10" }\n  ],\n  "manager": null\n}`;

// ---------- JSON shape inference ----------
function shape(v) {
  if (v === null) return { k: "null" };
  if (Array.isArray(v)) return { k: "array", of: merge(v.map(shape)) };
  if (typeof v === "object") return { k: "object", fields: Object.entries(v).map(([n, x]) => [n, shape(x)]) };
  if (typeof v === "number") return { k: Number.isInteger(v) ? "int" : "float" };
  return { k: typeof v === "boolean" ? "bool" : "string" };
}
function merge(list) {
  if (!list.length) return { k: "any" };
  const nul = list.some((s) => s.k === "null"), rest = list.filter((s) => s.k !== "null");
  if (!rest.length) return { k: "any", nul: true };
  const kinds = new Set(rest.map((s) => s.k));
  let out;
  if (kinds.size === 1 && kinds.has("object")) {
    const names = [], by = new Map();
    for (const s of rest) for (const [n, t] of s.fields) { if (!by.has(n)) { by.set(n, []); names.push(n); } by.get(n).push(t); }
    out = { k: "object", fields: names.map((n) => { const ts = by.get(n), m = merge(ts); if (ts.length < rest.length) m.opt = true; return [n, m]; }) };
  } else if (kinds.size === 1 && kinds.has("array")) out = { k: "array", of: merge(rest.map((s) => s.of)) };
  else if ([...kinds].every((k) => k === "int" || k === "float")) out = { k: kinds.has("float") ? "float" : "int" };
  else if (kinds.size === 1) out = { ...rest[0] };
  else out = { k: "any" };
  if (nul) out.nul = true;
  return out;
}
// Collect named object types (depth-first, children before parents)
function collect(root, rootName) {
  const types = [], used = new Set();
  const uniqName = (n) => { let x = n, i = 2; while (used.has(x)) x = n + i++; used.add(x); return x; };
  const walk = (s, name) => {
    if (s.k === "array") return walk(s.of, singular(name));
    if (s.k !== "object") return;
    s.name = uniqName(pascal(name));
    for (const [n, f] of s.fields) walk(f, n);
    types.push(s);
  };
  if (root.k === "array") walk(root.of, rootName); else walk(root, rootName);
  return types;
}
const prep = (s, v) => { const data = j(s); const sh = shape(data); const types = collect(sh, v("root") || "Root"); if (!types.length) throw new Error("Paste a JSON object (or an array of objects)"); return types; };

const LANGS = {
  go: (types) => types.map((t) => `type ${t.name} struct {\n${t.fields.map(([n, f]) => `\t${pascal(n)} ${goT(f)} \`json:"${n}${f.opt || f.nul ? ",omitempty" : ""}"\``).join("\n")}\n}`).reverse().join("\n\n"),
  python: (types) => `from __future__ import annotations\nfrom dataclasses import dataclass, field\nfrom typing import Any, Optional\n\n\n` + types.map((t) => { const fs = [...t.fields].sort((a, b) => !!(a[1].opt || a[1].nul) - !!(b[1].opt || b[1].nul)); return `@dataclass\nclass ${t.name}:\n${fs.map(([n, f]) => `    ${snake(n)}: ${pyT(f)}${f.opt || f.nul ? " = None" : ""}`).join("\n") || "    pass"}`; }).join("\n\n\n"),
  java: (types) => `import com.fasterxml.jackson.annotation.JsonProperty;\nimport java.util.List;\n\n` + types.map((t) => `public record ${t.name}(\n${t.fields.map(([n, f]) => `    ${camel(n) !== n ? `@JsonProperty("${n}") ` : ""}${javaT(f)} ${camel(n)}`).join(",\n")}\n) {}`).reverse().join("\n\n"),
  csharp: (types) => `using System.Collections.Generic;\nusing System.Text.Json.Serialization;\n\n` + types.map((t) => `public class ${t.name}\n{\n${t.fields.map(([n, f]) => `    [JsonPropertyName("${n}")]\n    public ${csT(f)} ${pascal(n)} { get; set; }${f.k === "string" && !(f.opt || f.nul) ? " = string.Empty;" : f.k === "array" ? " = new();" : ""}`).join("\n\n")}\n}`).reverse().join("\n\n"),
  kotlin: (types) => `import kotlinx.serialization.SerialName\nimport kotlinx.serialization.Serializable\nimport kotlinx.serialization.json.JsonElement\n\n` + types.map((t) => `@Serializable\ndata class ${t.name}(\n${t.fields.map(([n, f]) => `    ${camel(n) !== n ? `@SerialName("${n}") ` : ""}val ${camel(n)}: ${ktT(f)}${f.opt || f.nul ? " = null" : ""}`).join(",\n")}\n)`).reverse().join("\n\n"),
  rust: (types) => `use serde::{Deserialize, Serialize};\n\n` + types.map((t) => `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${t.name} {\n${t.fields.map(([n, f]) => `${snake(n) !== n ? `    #[serde(rename = "${n}")]\n` : ""}${f.opt ? '    #[serde(default, skip_serializing_if = "Option::is_none")]\n' : ""}    pub ${rsName(snake(n))}: ${rsT(f)},`).join("\n")}\n}`).join("\n\n"),
  swift: (types) => `import Foundation\n\n` + types.map((t) => { const ren = t.fields.some(([n]) => camel(n) !== n); return `struct ${t.name}: Codable {\n${t.fields.map(([n, f]) => `    let ${camel(n)}: ${swT(f)}`).join("\n")}${ren ? `\n\n    enum CodingKeys: String, CodingKey {\n${t.fields.map(([n]) => `        case ${camel(n)}${camel(n) !== n ? ` = "${n}"` : ""}`).join("\n")}\n    }` : ""}\n}`; }).reverse().join("\n\n"),
  dart: (types) => types.map((t) => `class ${t.name} {\n${t.fields.map(([n, f]) => `  final ${dtT(f)} ${camel(n)};`).join("\n")}\n\n  ${t.name}({\n${t.fields.map(([n, f]) => `    ${f.opt || f.nul ? "" : "required "}this.${camel(n)},`).join("\n")}\n  });\n\n  factory ${t.name}.fromJson(Map<String, dynamic> json) => ${t.name}(\n${t.fields.map(([n, f]) => `        ${camel(n)}: ${dtFrom(f, `json['${n}']`)},`).join("\n")}\n      );\n\n  Map<String, dynamic> toJson() => {\n${t.fields.map(([n, f]) => `        '${n}': ${dtTo(f, camel(n))},`).join("\n")}\n      };\n}`).reverse().join("\n\n"),
  zod: (types, v) => `import { z } from "zod";\n\n` + types.map((t) => `export const ${t.name}Schema = z.object({\n${t.fields.map(([n, f]) => `  ${/^[A-Za-z_$][\w$]*$/.test(n) ? n : JSON.stringify(n)}: ${zT(f)},`).join("\n")}\n});\nexport type ${t.name} = z.infer<typeof ${t.name}Schema>;`).join("\n\n"),
};
const opt = (f, s, wrap) => (f.opt || f.nul ? wrap(s) : s);
const goT = (f) => { const b = f.k === "string" ? "string" : f.k === "int" ? "int64" : f.k === "float" ? "float64" : f.k === "bool" ? "bool" : f.k === "array" ? "[]" + goT({ ...f.of, opt: false, nul: false }) : f.k === "object" ? f.name : "interface{}"; return (f.nul || f.opt) && f.k === "object" ? "*" + b : b; };
const pyT = (f) => opt(f, f.k === "string" ? "str" : f.k === "int" ? "int" : f.k === "float" ? "float" : f.k === "bool" ? "bool" : f.k === "array" ? `list[${pyT({ ...f.of, opt: false, nul: false })}]` : f.k === "object" ? f.name : "Any", (s) => (s === "Any" ? s : `Optional[${s}]`));
const javaT = (f) => f.k === "string" ? "String" : f.k === "int" ? (f.opt || f.nul ? "Long" : "long") : f.k === "float" ? (f.opt || f.nul ? "Double" : "double") : f.k === "bool" ? (f.opt || f.nul ? "Boolean" : "boolean") : f.k === "array" ? `List<${box(javaT({ ...f.of, opt: false, nul: false }))}>` : f.k === "object" ? f.name : "Object";
const box = (t) => ({ long: "Long", double: "Double", boolean: "Boolean" })[t] || t;
const csT = (f) => opt(f, f.k === "string" ? "string" : f.k === "int" ? "long" : f.k === "float" ? "double" : f.k === "bool" ? "bool" : f.k === "array" ? `List<${csT({ ...f.of, opt: false, nul: false })}>` : f.k === "object" ? f.name : "object", (s) => s + "?");
const ktT = (f) => opt(f, f.k === "string" ? "String" : f.k === "int" ? "Long" : f.k === "float" ? "Double" : f.k === "bool" ? "Boolean" : f.k === "array" ? `List<${ktT({ ...f.of, opt: false, nul: false })}>` : f.k === "object" ? f.name : "JsonElement", (s) => s + "?");
const RS_KW = new Set("as break const continue crate else enum extern false fn for if impl in let loop match mod move mut pub ref return self static struct super trait true type unsafe use where while async await dyn".split(" "));
const rsName = (n) => (RS_KW.has(n) ? "r#" + n : n);
const rsT = (f) => opt(f, f.k === "string" ? "String" : f.k === "int" ? "i64" : f.k === "float" ? "f64" : f.k === "bool" ? "bool" : f.k === "array" ? `Vec<${rsT({ ...f.of, opt: false, nul: false })}>` : f.k === "object" ? f.name : "serde_json::Value", (s) => `Option<${s}>`);
const swT = (f) => opt(f, f.k === "string" ? "String" : f.k === "int" ? "Int" : f.k === "float" ? "Double" : f.k === "bool" ? "Bool" : f.k === "array" ? `[${swT({ ...f.of, opt: false, nul: false })}]` : f.k === "object" ? f.name : "String", (s) => s + "?");
const dtB = (f) => f.k === "string" ? "String" : f.k === "int" ? "int" : f.k === "float" ? "double" : f.k === "bool" ? "bool" : f.k === "array" ? `List<${dtB(f.of)}>` : f.k === "object" ? f.name : "dynamic";
const dtT = (f) => { const b = dtB(f); return (f.opt || f.nul) && b !== "dynamic" ? b + "?" : b; };
const dtFrom = (f, x) => { const o = f.opt || f.nul, g = (s) => (o ? `${x} == null ? null : ${s}` : s);
  if (f.k === "object") return g(`${f.name}.fromJson(${x} as Map<String, dynamic>)`);
  if (f.k === "float") return g(`(${x} as num).toDouble()`);
  if (f.k === "array") return f.of.k === "object" ? g(`(${x} as List).map((e) => ${f.of.name}.fromJson(e as Map<String, dynamic>)).toList()`) : f.of.k === "float" ? g(`(${x} as List).map((e) => (e as num).toDouble()).toList()`) : g(`List<${dtB(f.of)}>.from(${x} as List)`);
  return f.k === "any" ? x : `${x} as ${dtT(f)}`; };
const dtTo = (f, x) => { const q = f.opt || f.nul ? "?" : ""; return f.k === "object" ? `${x}${q}.toJson()` : f.k === "array" && f.of.k === "object" ? `${x}${q}.map((e) => e.toJson()).toList()` : x; };
const zT = (f) => { let s = f.k === "string" ? "z.string()" : f.k === "int" ? "z.number().int()" : f.k === "float" ? "z.number()" : f.k === "bool" ? "z.boolean()" : f.k === "array" ? `z.array(${zT({ ...f.of, opt: false, nul: false })})` : f.k === "object" ? `${f.name}Schema` : "z.unknown()"; if (f.nul) s += ".nullable()"; if (f.opt) s += ".optional()"; return s; };
const typeOp = (lang) => ({ ctrls: [ROOT], fn: (s, v) => LANGS[lang](prep(s, v), v), sample: SAMPLE_JSON });

// ---------- TOML ----------
function toToml(obj) {
  const key = (k) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k));
  const val = (x) => x === null ? '""' : typeof x === "string" ? JSON.stringify(x) : typeof x === "number" || typeof x === "boolean" ? String(x) : Array.isArray(x) ? `[${x.map(val).join(", ")}]` : `{ ${Object.entries(x).map(([k, y]) => `${key(k)} = ${val(y)}`).join(", ")} }`;
  const isTbl = (x) => x && typeof x === "object" && !Array.isArray(x), isAot = (x) => Array.isArray(x) && x.length && x.every(isTbl);
  const out = [];
  const emit = (o, path) => {
    const simple = Object.entries(o).filter(([, x]) => !isTbl(x) && !isAot(x)), tabs = Object.entries(o).filter(([, x]) => isTbl(x)), aots = Object.entries(o).filter(([, x]) => isAot(x));
    for (const [k, x] of simple) out.push(`${key(k)} = ${val(x)}`);
    for (const [k, x] of tabs) { const p = [...path, key(k)]; out.push("", `[${p.join(".")}]`); emit(x, p); }
    for (const [k, arr] of aots) for (const x of arr) { const p = [...path, key(k)]; out.push("", `[[${p.join(".")}]]`); emit(x, p); }
  };
  if (!isTbl(obj)) throw new Error("TOML needs a JSON object at the top level");
  emit(obj, []); return out.join("\n").replace(/^\n+/, "") + "\n";
}
function fromToml(src) {
  const root = {}; let cur = root, i = 0; const s = src;
  const err = (m) => { const ln = s.slice(0, i).split("\n").length; throw new Error(`TOML line ${ln}: ${m}`); };
  const ws = () => { while (i < s.length) { if (s[i] === " " || s[i] === "\t") i++; else if (s[i] === "#") { while (i < s.length && s[i] !== "\n") i++; } else break; } };
  const wsn = () => { while (i < s.length) { ws(); if (s[i] === "\n" || s[i] === "\r") i++; else break; } };
  const keyPart = () => { ws(); if (s[i] === '"' || s[i] === "'") return str(); const m = /^[A-Za-z0-9_-]+/.exec(s.slice(i)); if (!m) err("expected a key"); i += m[0].length; return m[0]; };
  const dotted = () => { const ks = [keyPart()]; ws(); while (s[i] === ".") { i++; ks.push(keyPart()); ws(); } return ks; };
  const str = () => { const q = s[i]; if (s.startsWith(q.repeat(3), i)) { i += 3; if (s[i] === "\n") i++; const e = s.indexOf(q.repeat(3), i); if (e < 0) err("unclosed string"); let t = s.slice(i, e); i = e + 3; return q === '"' ? unesc(t.replace(/\\\r?\n\s*/g, "")) : t; } i++; let t = ""; while (i < s.length && s[i] !== q) { if (s[i] === "\n") err("newline in string"); if (q === '"' && s[i] === "\\") { t += s[i] + s[i + 1]; i += 2; } else t += s[i++]; } i++; return q === '"' ? unesc(t) : t; };
  const unesc = (t) => t.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, c) => c[0] === "u" || c[0] === "U" ? String.fromCodePoint(parseInt(c.slice(1), 16)) : ({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", '"': '"', "\\": "\\" })[c] ?? c);
  const value = () => { ws(); const c = s[i];
    if (c === '"' || c === "'") return str();
    if (c === "[") { i++; const a = []; wsn(); while (s[i] !== "]") { a.push(value()); wsn(); if (s[i] === ",") { i++; wsn(); } else if (s[i] !== "]") err("expected , or ]"); } i++; return a; }
    if (c === "{") { i++; const o = {}; ws(); while (s[i] !== "}") { const ks = dotted(); if (s[i] !== "=") err("expected ="); i++; setPath(o, ks, value()); ws(); if (s[i] === ",") { i++; ws(); } } i++; return o; }
    const m = /^[^\s,\]}#]+(?: \d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?/.exec(s.slice(i)); if (!m) err("expected a value"); i += m[0].length; const t = m[0];
    if (t === "true") return true; if (t === "false") return false; if (/^(inf|\+inf|-inf|nan|\+nan|-nan)$/.test(t)) return t.includes("nan") ? NaN : t.startsWith("-") ? -Infinity : Infinity;
    if (/^\d{4}-\d{2}-\d{2}/.test(t) || /^\d{2}:\d{2}/.test(t)) return t;
    const n = t.replace(/_/g, ""); if (/^[+-]?0x[0-9a-f]+$/i.test(n)) return parseInt(n, 16); if (/^[+-]?0o[0-7]+$/i.test(n)) return parseInt(n.replace("0o", ""), 8); if (/^[+-]?0b[01]+$/i.test(n)) return parseInt(n.replace("0b", ""), 2);
    if (!isNaN(+n)) return +n; err(`can't read value "${t}"`); };
  const setPath = (o, ks, v) => { let t = o; for (const k of ks.slice(0, -1)) { t[k] ??= {}; t = t[k]; } t[ks.at(-1)] = v; };
  const getTable = (ks, aot) => { let t = root; ks.forEach((k, n) => { const last = n === ks.length - 1; if (last && aot) { t[k] ??= []; const o = {}; t[k].push(o); t = o; } else { if (Array.isArray(t[k])) t = t[k].at(-1); else { t[k] ??= {}; t = t[k]; } } }); return t; };
  while (i < s.length) { wsn(); if (i >= s.length) break;
    if (s[i] === "[") { const aot = s[i + 1] === "["; i += aot ? 2 : 1; const ks = dotted(); i += aot ? 2 : 1; cur = getTable(ks, aot); continue; }
    const ks = dotted(); if (s[i] !== "=") err("expected ="); i++; setPath(cur, ks, value()); ws(); if (i < s.length && s[i] !== "\n" && s[i] !== "\r") err("unexpected text after value"); }
  return root;
}

// ---------- flat formats ----------
const flatten = (o, pre = "", sep = ".", out = {}) => { if (o && typeof o === "object") { const ent = Array.isArray(o) ? o.map((x, i) => [i, x]) : Object.entries(o); if (!ent.length && pre) out[pre] = Array.isArray(o) ? "[]" : "{}"; for (const [k, v] of ent) flatten(v, pre ? `${pre}${sep}${k}` : String(k), sep, out); } else out[pre] = o; return out; };
const unflatten = (flat, sep = ".") => { const root = {}; for (const [k, v] of Object.entries(flat)) { const ks = k.split(sep); let t = root; ks.forEach((p, n) => { if (n === ks.length - 1) t[p] = v; else { t[p] ??= /^\d+$/.test(ks[n + 1]) ? [] : {}; t = t[p]; } }); } return root; };
const typed = (v) => (/^(true|false)$/i.test(v) ? v.toLowerCase() === "true" : /^-?\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v) ? +v : v === "null" ? null : v);
function parseEnv(s) { const o = {}; for (let l of lines(s)) { l = l.trim(); if (!l || l.startsWith("#")) continue; l = l.replace(/^export\s+/, ""); const m = /^([\w.-]+)\s*=\s*(.*)$/.exec(l); if (!m) continue; let v = m[2]; if (/^"/.test(v)) v = v.replace(/^"(.*)"\s*(#.*)?$/, "$1").replace(/\\n/g, "\n").replace(/\\"/g, '"'); else if (/^'/.test(v)) v = v.replace(/^'(.*)'\s*(#.*)?$/, "$1"); else v = v.replace(/\s+#.*$/, ""); o[m[1]] = v; } return o; }
const envQuote = (v) => { const s = v === null ? "" : String(v); return /^[\w@%+=:,./-]*$/.test(s) ? s : `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`; };
function parseProps(s) { const o = {}; const ls = lines(s); for (let n = 0; n < ls.length; n++) { let l = ls[n].replace(/^\s+/, ""); if (!l || /^[#!]/.test(l)) continue; while (/(^|[^\\])(\\\\)*\\$/.test(l) && n + 1 < ls.length) l = l.slice(0, -1) + ls[++n].replace(/^\s+/, ""); const m = /^((?:\\.|[^=:\s])+)\s*[=:\s]\s*(.*)$/.exec(l) || [, l, ""]; const un = (x) => x.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, (_, c) => ({ n: "\n", t: "\t", r: "\r" })[c] ?? c); o[un(m[1])] = un(m[2]); } return o; }
const propEsc = (s, key) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(key ? /([=: #!])/g : /^([ #!])/g, "\\$1").replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
function parseIni(s) { const root = {}; let cur = root; for (let l of lines(s)) { l = l.trim(); if (!l || /^[;#]/.test(l)) continue; const sec = /^\[(.+)\]$/.exec(l); if (sec) { cur = root; for (const p of sec[1].split(".")) { cur[p.trim()] ??= {}; cur = cur[p.trim()]; } continue; } const m = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(l); if (!m) { cur[l] = true; continue; } let v = m[2].replace(/\s+[;#].*$/, ""); if (/^".*"$|^'.*'$/.test(v)) v = v.slice(1, -1); else v = typed(v); const k = m[1].replace(/\[\]$/, ""); if (m[1].endsWith("[]")) (cur[k] ??= []).push(v); else cur[k] = v; } return root; }
function toIni(o) { const out = [], simple = (x) => x === null || typeof x !== "object" || Array.isArray(x); const val = (x) => (Array.isArray(x) ? x : [x]); const emit = (obj, path) => { const kv = Object.entries(obj).filter(([, x]) => simple(x)), subs = Object.entries(obj).filter(([, x]) => !simple(x)); if (path && kv.length) out.push("", `[${path}]`); for (const [k, x] of kv) if (Array.isArray(x)) for (const y of x) out.push(`${k}[] = ${fmt(y)}`); else out.push(`${k} = ${fmt(x)}`); for (const [k, x] of subs) emit(x, path ? `${path}.${k}` : k); }; const fmt = (x) => (x === null ? "" : typeof x === "string" && /[;#=]|^\s|\s$/.test(x) ? `"${x}"` : typeof x === "object" ? JSON.stringify(x) : String(x)); emit(o, ""); return out.join("\n").replace(/^\n+/, ""); }

// ---------- tables ----------
const mdCell = (x) => String(x ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
function mdTable(rows, align = []) { const w = rows[0].map((_, c) => Math.max(3, ...rows.map((r) => [...String(r[c] ?? "")].length))); const pad = (x, c) => { const s = String(x ?? ""), n = w[c] - [...s].length; return align[c] === "right" ? " ".repeat(n) + s : align[c] === "center" ? " ".repeat(n >> 1) + s + " ".repeat(n - (n >> 1)) : s + " ".repeat(n); };
  const sep = w.map((n, c) => (align[c] === "right" ? "-".repeat(n - 1) + ":" : align[c] === "center" ? ":" + "-".repeat(n - 2) + ":" : "-".repeat(n)));
  return [rows[0], sep, ...rows.slice(1)].map((r, i) => "| " + (i === 1 ? r : r.map(pad)).join(" | ") + " |").join("\n"); }
function parseMdTable(s) { const ls = lines(s).map((l) => l.trim()).filter((l) => l.startsWith("|") || l.includes("|")); if (ls.length < 2) throw new Error("Paste a Markdown table (rows starting with |)"); const split = (l) => { const t = l.replace(/^\|/, "").replace(/\|$/, ""); const out = []; let cur = ""; for (let i = 0; i < t.length; i++) { if (t[i] === "\\" && t[i + 1] === "|") { cur += "|"; i++; } else if (t[i] === "|") { out.push(cur.trim()); cur = ""; } else cur += t[i]; } out.push(cur.trim()); return out; }; const rows = ls.map(split); const sepIdx = rows.findIndex((r) => r.every((c) => /^:?-{1,}:?$/.test(c))); const align = sepIdx >= 0 ? rows[sepIdx].map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : "left")) : []; return { rows: rows.filter((_, i) => i !== sepIdx), align }; }
const csvCell = (x) => { const s = String(x ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = (rows, d = ",") => rows.map((r) => r.map((x) => (d === "," ? csvCell(x) : String(x ?? "").replace(/[\t\n]/g, " "))).join(d)).join("\n");

// ---------- JS object literal → JSON (no eval) ----------
function jsToJson(src) {
  let i = 0, out = ""; const s = src.trim().replace(/^(?:(?:export\s+default|module\.exports\s*=|(?:const|let|var)\s+[\w$]+\s*=)\s*)/, "").replace(/;\s*$/, "");
  const err = (m) => { throw new Error(`${m} at character ${i + 1}`); };
  const skip = () => { for (;;) { while (/\s/.test(s[i] ?? "")) i++; if (s.startsWith("//", i)) { while (i < s.length && s[i] !== "\n") i++; } else if (s.startsWith("/*", i)) { const e = s.indexOf("*/", i + 2); i = e < 0 ? s.length : e + 2; } else break; } };
  const str = () => { const q = s[i++]; let t = ""; while (i < s.length && s[i] !== q) { if (s[i] === "\\") { const c = s[i + 1]; if (c === "'" ) { t += "'"; i += 2; continue; } if (c === "\n") { i += 2; continue; } t += s[i] + c; i += 2; continue; } if (q === "`" && s.startsWith("${", i)) err("Template expressions can't be converted"); if (s[i] === '"') t += '\\"'; else if (s[i] === "\n") t += "\\n"; else if (s[i] === "\t") t += "\\t"; else t += s[i]; i++; } i++; return `"${t}"`; };
  const val = () => { skip(); const c = s[i];
    if (c === "{") { i++; out += "{"; let first = true; for (;;) { skip(); if (s[i] === "}") { i++; break; } if (!first) err("Expected , or }"); first = false; let k; if (s[i] === '"' || s[i] === "'" || s[i] === "`") k = str(); else if (s[i] === "[") err("Computed keys can't be converted"); else { const m = /^[\w$]+/.exec(s.slice(i)); if (!m) err("Expected a key"); i += m[0].length; k = JSON.stringify(m[0]); } skip(); if (s[i] === ":") { i++; out += k + ":"; val(); } else if (s[i] === "," || s[i] === "}") err(`Shorthand property ${k} has no value`); else err("Expected :"); skip(); if (s[i] === ",") { i++; skip(); first = true; if (s[i] !== "}") out += ","; } } out += "}"; return; }
    if (c === "[") { i++; out += "["; let n = 0; for (;;) { skip(); if (s[i] === "]") { i++; break; } if (n++) out += ","; val(); skip(); if (s[i] === ",") i++; else if (s[i] !== "]") err("Expected , or ]"); } out += "]"; return; }
    if (c === '"' || c === "'" || c === "`") { out += str(); return; }
    const m = /^(?:-?(?:0x[0-9a-f]+|\d[\d_]*\.?\d*(?:e[+-]?\d+)?|\.\d+)|true|false|null|undefined|NaN|-?Infinity)/i.exec(s.slice(i)); if (!m) err("Unexpected token");
    i += m[0].length; const t = m[0]; out += t === "undefined" || t === "NaN" || /Infinity/.test(t) ? "null" : /^-?0x/i.test(t) ? String(parseInt(t, 16)) : /^-?\.\d/.test(t) ? t.replace(".", "0.") : /\d/.test(t) ? String(+t.replace(/_/g, "")) : t; };
  val(); skip(); if (i < s.length) err("Unexpected text after the value");
  return out;
}

// ---------- JSX ----------
const JSX_ATTR = { class: "className", for: "htmlFor", tabindex: "tabIndex", readonly: "readOnly", maxlength: "maxLength", minlength: "minLength", colspan: "colSpan", rowspan: "rowSpan", cellpadding: "cellPadding", cellspacing: "cellSpacing", contenteditable: "contentEditable", crossorigin: "crossOrigin", autocomplete: "autoComplete", autofocus: "autoFocus", autoplay: "autoPlay", enctype: "encType", frameborder: "frameBorder", srcset: "srcSet", usemap: "useMap", novalidate: "noValidate", spellcheck: "spellCheck", "accept-charset": "acceptCharset", "http-equiv": "httpEquiv", allowfullscreen: "allowFullScreen", datetime: "dateTime", inputmode: "inputMode", playsinline: "playsInline", referrerpolicy: "referrerPolicy", "xlink:href": "xlinkHref", "xml:space": "xmlSpace", "xmlns:xlink": "xmlnsXlink", charset: "charSet", formaction: "formAction", hreflang: "hrefLang", marginwidth: "marginWidth", marginheight: "marginHeight", srcdoc: "srcDoc", srclang: "srcLang", accesskey: "accessKey" };
const BOOL = new Set("allowfullscreen async autofocus autoplay checked controls default defer disabled formnovalidate hidden inert loop multiple muted nomodule novalidate open playsinline readonly required reversed selected".split(" "));
const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const camelAttr = (a) => a.replace(/[-:](\w)/g, (_, c) => c.toUpperCase());
const styleObj = (st) => "{{ " + st.split(";").map((d) => d.trim()).filter(Boolean).map((d) => { const k = d.slice(0, d.indexOf(":")).trim(), v = d.slice(d.indexOf(":") + 1).trim(); const key = k.startsWith("--") ? JSON.stringify(k) : k.replace(/^-ms-/, "ms-").replace(/-(\w)/g, (_, c) => c.toUpperCase()); return `${key}: ${/^-?\d+(\.\d+)?$/.test(v) && v !== "0" ? v : JSON.stringify(v)}`; }).join(", ") + " }}";
function toJsx(src, { svg, comp }) {
  const doc = new DOMParser().parseFromString(`<body>${src}</body>`, "text/html"), body = doc.body, ind = (n) => "  ".repeat(n), out = [];
  const attrs = (el) => [...el.attributes].map((a) => { let n = a.name, v = a.value; const isSvg = el.namespaceURI === "http://www.w3.org/2000/svg";
    if (n === "style") return `style=${styleObj(v)}`;
    if (/^on[a-z]+$/.test(n)) return `${"on" + n[2].toUpperCase() + n.slice(3)}={() => { /* ${v.replace(/\*\//g, "* /")} */ }}`;
    if (n.startsWith("data-") || n.startsWith("aria-")) return `${n}=${JSON.stringify(v)}`;
    n = JSX_ATTR[n] ?? (isSvg || svg ? camelAttr(n) : n);
    if (BOOL.has(a.name) && (v === "" || v === a.name)) return n;
    return `${n}=${JSON.stringify(v).replace(/\\"/g, "&quot;")}`; });
  const txt = (t) => t.replace(/[{}<>]/g, (c) => `{'${c}'}`);
  const walk = (node, d) => { if (node.nodeType === 3) { const t = node.textContent; if (!t.trim()) return; out.push(ind(d) + txt(t.trim().replace(/\s+/g, " "))); return; }
    if (node.nodeType === 8) { out.push(`${ind(d)}{/* ${node.textContent.trim().replace(/\*\//g, "* /")} */}`); return; }
    if (node.nodeType !== 1) return; const tag = node.namespaceURI === "http://www.w3.org/2000/svg" ? node.localName : node.localName, at = attrs(node), open = `<${tag}${at.length ? " " + at.join(" ") : ""}`;
    const kids = [...node.childNodes].filter((k) => !(k.nodeType === 3 && !k.textContent.trim()));
    if (!kids.length || VOID.has(tag)) { out.push(`${ind(d)}${open} />`); return; }
    if (kids.length === 1 && kids[0].nodeType === 3 && kids[0].textContent.trim().length < 60) { out.push(`${ind(d)}${open}>${txt(kids[0].textContent.trim().replace(/\s+/g, " "))}</${tag}>`); return; }
    out.push(`${ind(d)}${open}>`); kids.forEach((k) => walk(k, d + 1)); out.push(`${ind(d)}</${tag}>`); };
  const roots = [...body.childNodes].filter((k) => !(k.nodeType === 3 && !k.textContent.trim()));
  if (!roots.length) return "";
  const base = 0, frag = roots.length > 1;
  if (frag) out.push(ind(base) + "<>"); roots.forEach((r) => walk(r, base + (frag ? 1 : 0))); if (frag) out.push(ind(base) + "</>");
  return comp ? `export default function ${pascal(comp)}(props) {\n  return (\n${out.map((l) => "    " + l).join("\n")}\n  );\n}` : out.join("\n");
}

// ---------- IDs ----------
const CROCK = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function uuidInfo(u) { const h = u.trim().toLowerCase().replace(/^urn:uuid:|[{}]/g, ""); if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/.test(h)) return [`${u.trim()}`, "✗ not a valid UUID"]; const x = h.replace(/-/g, ""), ver = parseInt(x[12], 16), vb = parseInt(x[16], 16), variant = vb >> 3 === 0 ? "NCS" : vb >> 2 === 2 ? "RFC 4122 / 9562" : vb >> 1 === 6 ? "Microsoft" : "Future";
  const rows = [`UUID:     ${x.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5")}`, `Version:  ${x === "0".repeat(32) ? "nil UUID" : x === "f".repeat(32) ? "max UUID" : ver + ({ 1: " (time + MAC)", 2: " (DCE security)", 3: " (MD5 name-based)", 4: " (random)", 5: " (SHA-1 name-based)", 6: " (reordered time)", 7: " (Unix time + random)", 8: " (custom)" }[ver] || "")}`, `Variant:  ${variant}`];
  if (ver === 7) { const ms = parseInt(x.slice(0, 12), 16); rows.push(`Created:  ${new Date(ms).toISOString()} (${ms} ms)`); }
  if (ver === 1 || ver === 6) { const t = ver === 1 ? BigInt("0x" + x.slice(13, 16) + x.slice(8, 12) + x.slice(0, 8)) : BigInt("0x" + x.slice(0, 12) + x.slice(13, 16)); const ms = Number((t - 122192928000000000n) / 10000n); rows.push(`Created:  ${new Date(ms).toISOString()}`); if (ver === 1) rows.push(`Node:     ${x.slice(20).replace(/(..)(?!$)/g, "$1:")}${parseInt(x[21], 16) & 1 ? " (random, multicast bit set)" : " (MAC address)"}`); }
  return rows; }
function snowflake(id, epoch) { const n = BigInt(id.trim()); const ms = Number(n >> 22n) + epoch; return [`ID:         ${id.trim()}`, `Created:    ${new Date(ms).toISOString()}  (${new Date(ms).toLocaleString()})`, `Worker:     ${Number((n >> 17n) & 31n)}`, `Process:    ${Number((n >> 12n) & 31n)}`, `Increment:  ${Number(n & 4095n)}`]; }

// ---------- shell words (for docker run) ----------
function shellWords(s) { const out = []; let cur = "", q = null, has = false; s = s.replace(/\\\r?\n/g, " "); for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = null; else if (c === "\\" && q === '"' && /["\\$`]/.test(s[i + 1])) cur += s[++i]; else cur += c; } else if (c === "'" || c === '"') { q = c; has = true; } else if (c === "\\") { cur += s[++i] ?? ""; has = true; } else if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ""; has = false; } else { cur += c; has = true; } } if (q) throw new Error("Unclosed quote"); if (cur || has) out.push(cur); return out; }
const yq = (s) => (/^[\w./@:-]+$/.test(s) && !/^(true|false|yes|no|null|on|off|\d+(\.\d+)?)$/i.test(s) && !/:\s|^-|:$/.test(s) ? s : JSON.stringify(s));
function dockerRun(cmd) {
  const services = []; for (const one of cmd.split(/\n\s*\n|(?<=\S)\s*&&\s*/).map((x) => x.trim()).filter(Boolean)) {
    const w = shellWords(one); let i = w.findIndex((x) => x === "run"); if (i < 0) throw new Error("Paste a `docker run …` command"); i++;
    const svc = { ports: [], volumes: [], env: [], envFile: [], labels: [], capAdd: [], devices: [], dns: [], extraHosts: [], other: [] }; const val = () => w[++i];
    for (; i < w.length; i++) { let a = w[i]; if (!a.startsWith("-")) break; let v = null; if (a.startsWith("--") && a.includes("=")) { v = a.slice(a.indexOf("=") + 1); a = a.slice(0, a.indexOf("=")); } const g = () => v ?? val();
      switch (a) { case "-d": case "--detach": case "-i": case "-t": case "-it": case "-ti": case "--rm": case "--interactive": case "--tty": break;
        case "--name": svc.name = g(); break; case "-p": case "--publish": svc.ports.push(g()); break; case "-v": case "--volume": case "--mount": svc.volumes.push(g()); break;
        case "-e": case "--env": svc.env.push(g()); break; case "--env-file": svc.envFile.push(g()); break; case "--restart": svc.restart = g(); break; case "--network": case "--net": svc.network = g(); break;
        case "-w": case "--workdir": svc.workdir = g(); break; case "--entrypoint": svc.entrypoint = g(); break; case "-u": case "--user": svc.user = g(); break; case "-l": case "--label": svc.labels.push(g()); break;
        case "-h": case "--hostname": svc.hostname = g(); break; case "--cap-add": svc.capAdd.push(g()); break; case "--device": svc.devices.push(g()); break; case "--privileged": svc.privileged = true; break;
        case "--dns": svc.dns.push(g()); break; case "--add-host": svc.extraHosts.push(g()); break; case "-m": case "--memory": svc.memory = g(); break; case "--cpus": svc.cpus = g(); break; case "--shm-size": svc.shm = g(); break;
        case "--health-cmd": svc.health = g(); break; case "--platform": svc.platform = g(); break; case "--init": svc.init = true; break; case "--gpus": svc.gpus = g(); break; case "--pull": svc.pull = g(); break;
        default: if (v == null && w[i + 1] && !w[i + 1].startsWith("-") && /^--/.test(a)) svc.other.push(`${a} ${w[++i]}`); else svc.other.push(v == null ? a : `${a}=${v}`); } }
    svc.image = w[i]; if (!svc.image) throw new Error("No image name found"); svc.command = w.slice(i + 1); services.push(svc); }
  const vols = new Set(); const out = ["services:"];
  for (const s of services) { const key = (s.name || s.image.split("/").pop().split(":")[0]).replace(/[^\w.-]/g, "-"); out.push(`  ${key}:`, `    image: ${yq(s.image)}`); if (s.name) out.push(`    container_name: ${yq(s.name)}`); if (s.platform) out.push(`    platform: ${yq(s.platform)}`); if (s.hostname) out.push(`    hostname: ${yq(s.hostname)}`); if (s.restart) out.push(`    restart: ${yq(s.restart)}`); if (s.pull) out.push(`    pull_policy: ${yq(s.pull)}`);
    if (s.entrypoint) out.push(`    entrypoint: ${yq(s.entrypoint)}`); if (s.command.length) out.push(`    command: [${s.command.map((x) => JSON.stringify(x)).join(", ")}]`); if (s.user) out.push(`    user: ${yq(s.user)}`); if (s.workdir) out.push(`    working_dir: ${yq(s.workdir)}`);
    const list = (k, a) => { if (a.length) out.push(`    ${k}:`, ...a.map((x) => `      - ${yq(x)}`)); };
    list("ports", s.ports); list("volumes", s.volumes); list("env_file", s.envFile);
    if (s.env.length) out.push("    environment:", ...s.env.map((e) => { const k = e.split("=")[0], v = e.includes("=") ? e.slice(k.length + 1) : null; return v == null ? `      - ${k}` : `      ${k}: ${yq(v)}`; }));
    list("labels", s.labels); list("cap_add", s.capAdd); list("devices", s.devices); list("dns", s.dns); list("extra_hosts", s.extraHosts);
    if (s.privileged) out.push("    privileged: true"); if (s.init) out.push("    init: true"); if (s.shm) out.push(`    shm_size: ${yq(s.shm)}`); if (s.memory) out.push(`    mem_limit: ${yq(s.memory)}`); if (s.cpus) out.push(`    cpus: ${yq(s.cpus)}`);
    if (s.gpus) out.push("    deploy:", "      resources:", "        reservations:", "          devices:", "            - driver: nvidia", `              count: ${s.gpus === "all" ? "all" : (/\d+/.exec(s.gpus) || ["all"])[0]}`, "              capabilities: [gpu]");
    if (s.health) out.push("    healthcheck:", `      test: ["CMD-SHELL", ${JSON.stringify(s.health)}]`);
    if (s.network) out.push(s.network === "host" ? "    network_mode: host" : `    networks:\n      - ${yq(s.network)}`);
    if (s.other.length) out.push(`    # not converted: ${s.other.join(" ")}`);
    for (const v of s.volumes) { const src = v.split(":")[0]; if (src && !/^[./~$]/.test(src) && !src.includes("/") && !v.includes("type=")) vols.add(src); } }
  if (vols.size) out.push("", "volumes:", ...[...vols].map((v) => `  ${v}:`));
  const nets = [...new Set(services.map((s) => s.network).filter((n) => n && !["host", "bridge", "none"].includes(n)))]; if (nets.length) out.push("", "networks:", ...nets.map((n) => `  ${n}:\n    external: true`));
  return out.join("\n");
}

// ---------- headers & cookies ----------
const SEC_HEADERS = { "strict-transport-security": "Forces HTTPS on return visits", "content-security-policy": "Limits where scripts, styles and other content can load from", "x-content-type-options": "Should be nosniff", "x-frame-options": "Blocks clickjacking (or use CSP frame-ancestors)", "referrer-policy": "Controls how much of the URL is sent to other sites", "permissions-policy": "Turns off camera, mic, geolocation and more for your pages", "cross-origin-opener-policy": "Isolates your window from cross-origin popups" };
function headersReport(s) { const hs = []; let status = ""; for (const l of lines(s)) { if (/^HTTP\/\S+\s+\d{3}/.test(l.trim())) { status = l.trim(); continue; } const m = /^([\w-]+)\s*:\s*(.*)$/.exec(l.trim()); if (m) hs.push([m[1], m[2]]); } if (!hs.length) throw new Error("Paste raw headers like  Content-Type: text/html");
  const names = new Set(hs.map(([k]) => k.toLowerCase())), w = Math.max(...hs.map(([k]) => k.length));
  const out = [status && `Status: ${status}`, `${hs.length} headers`, "", ...hs.map(([k, v]) => `${k.padEnd(w)}  ${v}`), "", "Security headers check:", ...Object.entries(SEC_HEADERS).map(([k, why]) => `${names.has(k) ? "✓" : "✗"} ${k}${names.has(k) ? "" : `  (missing: ${why})`}`)];
  const leak = hs.filter(([k]) => /^(server|x-powered-by|x-aspnet-version|x-aspnetmvc-version)$/i.test(k)); if (leak.length) out.push("", "Reveals server software (consider removing):", ...leak.map(([k, v]) => `  ${k}: ${v}`));
  const cache = hs.find(([k]) => k.toLowerCase() === "cache-control"); if (cache) out.push("", `Caching: ${cache[1]}`);
  out.push("", "As JSON:", JSON.stringify(Object.fromEntries(hs.map(([k, v]) => [k.toLowerCase(), v])), null, 2)); return out.filter((x) => x !== "").length ? out.join("\n").replace(/^\n/, "") : ""; }
function cookieReport(s) { const out = []; for (let l of lines(s).map((x) => x.trim()).filter(Boolean)) { const set = /^set-cookie\s*:/i.test(l); l = l.replace(/^(set-)?cookie\s*:\s*/i, "");
    if (set || /;\s*(path|domain|expires|max-age|secure|httponly|samesite)\b/i.test(l)) { const [nv, ...attrs] = l.split(";").map((x) => x.trim()); const [n, ...v] = nv.split("="); const at = Object.fromEntries(attrs.map((a) => { const [k, ...x] = a.split("="); return [k.toLowerCase(), x.join("=") || true]; }));
      out.push(`Set-Cookie: ${n}`, `  value:     ${decodeURIComponentSafe(v.join("="))}`, ...Object.entries(at).map(([k, x]) => `  ${k.padEnd(10)} ${x === true ? "yes" : x}`));
      const warn = []; if (!at.secure) warn.push("no Secure flag (sent over plain HTTP)"); if (!at.httponly) warn.push("no HttpOnly (readable by JavaScript)"); if (!at.samesite) warn.push("no SameSite (browsers default to Lax)"); if (String(at.samesite).toLowerCase() === "none" && !at.secure) warn.push("SameSite=None requires Secure");
      if (at["max-age"]) out.push(`  expires in ${Math.round(+at["max-age"] / 86400 * 10) / 10} days`); if (warn.length) out.push(...warn.map((x) => "  ⚠ " + x)); out.push(""); }
    else { const pairs = l.split(";").map((x) => x.trim()).filter(Boolean).map((p) => { const k = p.split("=")[0]; return [k, decodeURIComponentSafe(p.slice(k.length + 1))]; }); const w = Math.max(...pairs.map(([k]) => k.length)); out.push(`Cookie header: ${pairs.length} cookies`, ...pairs.map(([k, v]) => `  ${k.padEnd(w)}  ${v}`), "", JSON.stringify(Object.fromEntries(pairs), null, 2), ""); } }
  return out.join("\n").trim(); }
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// ---------- punycode (RFC 3492) ----------
const PB = 36, adapt = (d, n, first) => { let k = 0; d = first ? Math.floor(d / 700) : d >> 1; d += Math.floor(d / n); for (; d > 455; k += PB) d = Math.floor(d / 35); return Math.floor(k + (36 * d) / (d + 38)); };
function punyDecode(s) { const out = []; let b = s.lastIndexOf("-"); if (b < 0) b = 0; for (let j = 0; j < b; j++) out.push(s.charCodeAt(j)); let n = 128, bias = 72, i = 0; for (let idx = b > 0 ? b + 1 : 0; idx < s.length;) { const oldi = i; for (let w = 1, k = PB; ; k += PB) { const c = s.charCodeAt(idx++), d = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : PB; if (d >= PB) throw new Error("Bad punycode"); i += d * w; const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (d < t) break; w *= PB - t; } bias = adapt(i - oldi, out.length + 1, oldi === 0); n += Math.floor(i / (out.length + 1)); i %= out.length + 1; out.splice(i++, 0, n); } return String.fromCodePoint(...out); }
const toAscii = (d) => { try { return new URL("http://" + d).hostname; } catch { throw new Error(`"${d}" isn't a valid domain`); } };
const toUnicode = (d) => d.split(".").map((p) => (/^xn--/i.test(p) ? punyDecode(p.slice(4).toLowerCase()) : p)).join(".");

// ---------- comments / indentation ----------
function stripComments(s, lang) {
  if (lang === "html") return s.replace(/<!--(?!\[if)[\s\S]*?-->/g, "");
  const line = { js: "//", css: null, py: "#", sql: "--", sh: "#", php: "//" }[lang], block = lang === "py" || lang === "sh" ? null : ["/*", "*/"]; let out = "", i = 0, q = null;
  while (i < s.length) { const c = s[i];
    if (q) { out += c; if (c === "\\" && lang !== "sql") { out += s[i + 1] ?? ""; i += 2; continue; } if (s.startsWith(q, i)) { out += q.slice(1); i += q.length; q = null; continue; } i++; continue; }
    if (lang === "py" && (s.startsWith('"""', i) || s.startsWith("'''", i))) { q = s.slice(i, i + 3); out += q; i += 3; continue; }
    if (c === '"' || c === "'" || (c === "`" && lang === "js")) { q = c; out += c; i++; continue; }
    if (block && s.startsWith(block[0], i)) { const e = s.indexOf(block[1], i + 2); const end = e < 0 ? s.length : e + 2, chunk = s.slice(i, end), restOfLine = /^[ \t]*(\r?\n|$)/.exec(s.slice(end)); if (/(^|\n)[ \t]*$/.test(out) && restOfLine) { out = out.replace(/[ \t]*$/, ""); i = end + restOfLine[0].length; continue; } out += chunk.includes("\n") ? "\n" : " "; i = end; continue; }
    if (line && s.startsWith(line, i) && !(lang === "js" && /[:]$/.test(out) && /\/\/\S/.test(s.slice(i, i + 3)) && /https?:$/.test(out.slice(-6)))) { while (i < s.length && s[i] !== "\n") i++; if (/(^|\n)[ \t]*$/.test(out)) { out = out.replace(/[ \t]*$/, ""); if (s[i] === "\n" && (out === "" || out.endsWith("\n"))) i++; } continue; }
    if (lang === "php" && c === "#" ) { while (i < s.length && s[i] !== "\n") i++; continue; }
    out += c; i++; }
  return out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// ---------- OpenAPI / Postman ----------
async function openapiDocs(s) {
  const y = await yaml(); let d; try { d = y.load(s); } catch (e) { throw new Error("Couldn't read YAML/JSON: " + e.message); }
  if (!d || !d.paths) throw new Error("This doesn't look like an OpenAPI / Swagger file (no paths)");
  const ref = (o) => { let n = 0; while (o && o.$ref && n++ < 10) { const p = o.$ref.replace(/^#\//, "").split("/"); o = p.reduce((a, k) => a?.[k], d); } return o; };
  const typeOf = (sc) => { if (sc?.$ref) return sc.$ref.split("/").pop(); sc = ref(sc) || {}; if (sc.type === "array") return `${typeOf(sc.items)}[]`; return sc.type ? sc.type + (sc.format ? ` (${sc.format})` : "") : sc.oneOf ? "oneOf" : sc.properties ? "object" : "any"; };
  const out = [`# ${d.info?.title || "API"}${d.info?.version ? ` v${d.info.version}` : ""}`, "", d.info?.description || "", ""];
  const servers = d.servers?.map((x) => x.url) || (d.host ? [`${(d.schemes || ["https"])[0]}://${d.host}${d.basePath || ""}`] : []); if (servers.length) out.push(`**Base URL:** ${servers.join(", ")}`, "");
  let count = 0; const byTag = {};
  for (const [p, item] of Object.entries(d.paths)) for (const [m, op] of Object.entries(item)) { if (!/^(get|post|put|patch|delete|head|options)$/.test(m)) continue; count++; (byTag[op.tags?.[0] || "Endpoints"] ??= []).push([m.toUpperCase(), p, op, item]); }
  out.push(`${count} endpoints`, "", "## Overview", "", mdTable([["Method", "Path", "Summary"], ...Object.values(byTag).flat().map(([m, p, op]) => [m, "`" + p + "`", mdCell(op.summary || op.operationId || "")])]), "");
  for (const [tag, ops] of Object.entries(byTag)) { out.push(`## ${tag}`, ""); for (const [m, p, op, item] of ops) { out.push(`### ${m} ${p}`, ""); if (op.summary) out.push(op.summary, ""); if (op.description && op.description !== op.summary) out.push(op.description, "");
      const params = [...(item.parameters || []), ...(op.parameters || [])].map(ref); if (params.length) out.push("**Parameters**", "", mdTable([["Name", "In", "Type", "Required", "Description"], ...params.map((x) => [x.name, x.in, typeOf(x.schema || x), x.required ? "yes" : "", mdCell(x.description || "")])]), "");
      const body = ref(op.requestBody); if (body?.content) out.push(`**Request body** (${Object.keys(body.content).join(", ")}): \`${typeOf(Object.values(body.content)[0].schema)}\``, "");
      if (op.responses) out.push("**Responses**", "", ...Object.entries(op.responses).map(([c, r]) => { r = ref(r); const sc = r?.content ? Object.values(r.content)[0]?.schema : r?.schema; return `- \`${c}\` ${r?.description || ""}${sc ? ` → \`${typeOf(sc)}\`` : ""}`; }), "");
      out.push(`\`\`\`bash\ncurl -X ${m} "${(servers[0] || "https://api.example.com")}${p}"${body?.content ? ` \\\n  -H "Content-Type: ${Object.keys(body.content)[0]}" \\\n  -d '{}'` : ""}\n\`\`\``, ""); } }
  const schemas = d.components?.schemas || d.definitions; if (schemas) { out.push("## Schemas", ""); for (const [n, sc] of Object.entries(schemas)) { out.push(`### ${n}`, ""); const props = ref(sc)?.properties; if (props) out.push(mdTable([["Field", "Type", "Required", "Description"], ...Object.entries(props).map(([k, x]) => [k, typeOf(x), (sc.required || []).includes(k) ? "yes" : "", mdCell(ref(x)?.description || "")])]), ""); else out.push(`Type: \`${typeOf(sc)}\``, ""); } }
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
function postmanCurl(s, v) { const c = j(s); const items = []; const vars = Object.fromEntries((c.variable || []).map((x) => [x.key, x.value]));
  const sub = (t) => (v("vars") ? String(t ?? "").replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m) : String(t ?? ""));
  const walk = (list, path) => { for (const it of list || []) { if (it.item) walk(it.item, [...path, it.name]); else if (it.request) items.push([[...path, it.name].join(" / "), it.request]); } }; walk(c.item, []);
  if (!items.length) throw new Error("No requests found. Export the collection as Collection v2.1 JSON.");
  const q = (x) => `'${String(x).replace(/'/g, `'\\''`)}'`;
  return items.map(([name, r]) => { const req = typeof r === "string" ? { method: "GET", url: r } : r; const url = typeof req.url === "string" ? req.url : req.url?.raw || ""; const parts = [`curl -X ${req.method || "GET"} ${q(sub(url))}`];
    for (const h of req.header || []) if (!h.disabled) parts.push(`-H ${q(`${h.key}: ${sub(h.value)}`)}`);
    const a = req.auth; if (a?.type === "bearer") parts.push(`-H ${q(`Authorization: Bearer ${sub((a.bearer || []).find((x) => x.key === "token")?.value)}`)}`); if (a?.type === "basic") { const g = (k) => sub((a.basic || []).find((x) => x.key === k)?.value); parts.push(`-u ${q(`${g("username")}:${g("password")}`)}`); }
    const b = req.body; if (b?.mode === "raw" && b.raw) parts.push(`--data-raw ${q(sub(b.raw))}`); if (b?.mode === "urlencoded") for (const p of b.urlencoded || []) if (!p.disabled) parts.push(`--data-urlencode ${q(`${p.key}=${sub(p.value)}`)}`); if (b?.mode === "formdata") for (const p of b.formdata || []) if (!p.disabled) parts.push(`-F ${q(p.type === "file" ? `${p.key}=@${p.src || "file"}` : `${p.key}=${sub(p.value)}`)}`); if (b?.mode === "graphql") parts.push(`--data-raw ${q(JSON.stringify({ query: b.graphql?.query, variables: b.graphql?.variables ? JSON.parse(b.graphql.variables || "{}") : undefined }))}`);
    return `# ${name}\n${parts.join(" \\\n  ")}`; }).join("\n\n"); }

// ---------- SQL INSERT → CSV ----------
function sqlInsertToCsv(s) { const rows = []; let cols = null; const re = /insert\s+into\s+[`"[\]\w.]+\s*(\(([^)]*)\))?\s*values\s*/gi; let m;
  while ((m = re.exec(s))) { if (m[2] && !cols) cols = m[2].split(",").map((x) => x.trim().replace(/^[`"[]|[`"\]]$/g, "")); let i = re.lastIndex;
    for (;;) { while (/\s/.test(s[i])) i++; if (s[i] !== "(") break; i++; const row = []; let cur = "", q = false, quoted = false;
      for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === "'" && s[i + 1] === "'") { cur += "'"; i++; } else if (c === "\\" && s[i + 1]) { cur += ({ n: "\n", t: "\t", r: "\r", 0: "" })[s[i + 1]] ?? s[i + 1]; i++; } else if (c === "'") q = false; else cur += c; } else if (c === "'") { q = true; quoted = true; cur = ""; } else if (c === "," || c === ")") { const t = cur.trim(); row.push(quoted ? cur : /^null$/i.test(t) ? "" : t); cur = ""; quoted = false; if (c === ")") { i++; break; } } else if (!quoted) cur += c; }
      rows.push(row); while (/\s/.test(s[i])) i++; if (s[i] === ",") { i++; continue; } break; } re.lastIndex = i; }
  if (!rows.length) throw new Error("No INSERT … VALUES statements found"); return toCsv([cols || rows[0].map((_, k) => `col${k + 1}`), ...rows]); }

// ---------- GraphQL formatter ----------
function gqlFormat(s, v) { const toks = s.match(/"""[\s\S]*?"""|"(?:\\.|[^"\\])*"|#[^\n]*|\.\.\.|[{}()[\]:,!=@$|&]|[^\s{}()[\]:,!=@$|&"#]+/g) || []; let out = "", d = 0, paren = 0; const ind = () => " ".repeat(d * v("ind")); const nl = () => { out = out.replace(/[ ]+$/, ""); out += "\n" + ind(); };
  for (let k = 0; k < toks.length; k++) { const t = toks[k];
    if (t.startsWith("#")) { if (v("comments")) { out += t; nl(); } continue; }
    if (t === "{" && paren) { out += "{ "; continue; }
    if (t === "}" && paren) { out = out.replace(/[\s,]+$/, "") + " } "; continue; }
    if (t === "...") { out += "..."; continue; }
    if (t === "{") { out = out.replace(/\s*$/, " ") + "{"; d++; nl(); continue; }
    if (t === "}") { d = Math.max(0, d - 1); out = out.replace(/\s*$/, ""); nl(); out += "}"; if (toks[k + 1] && toks[k + 1] !== "}" && paren === 0) nl(); continue; }
    if (t === "(") { paren++; out = out.replace(/\s+$/, "") + "("; continue; } if (t === ")") { paren--; out = out.replace(/[\s,]+$/, "") + ")"; out += " "; continue; }
    if (t === ":") { out = out.replace(/\s+$/, "") + ": "; continue; } if (t === ",") { out = out.replace(/\s+$/, "") + (paren ? ", " : ""); if (!paren) nl(); continue; }
    if (t === "!" ) { out = out.replace(/\s+$/, "") + "! "; continue; } if (t === "=") { out += "= "; continue; }
    if (t === "$" || t === "@") { out += t; continue; } if (t === "[" ) { out += "["; continue; } if (t === "]") { out = out.replace(/\s+$/, "") + "] "; continue; }
    out += t; if (paren || ["query", "mutation", "subscription", "fragment", "on", "...", "type", "input", "enum", "interface", "schema", "extend", "implements", "union", "scalar", "directive"].includes(t) || /^[{(]/.test(toks[k + 1] || "") || toks[k + 1] === ":" || toks[k + 1] === "@") out += " "; else if (toks[k + 1] && !/^[}),:!\]]/.test(toks[k + 1]) && d > 0) nl(); else out += " "; }
  return out.replace(/[ \t]+$/gm, "").replace(/\n\s*\n/g, "\n").replace(/\n(query|mutation|subscription|fragment|type|input|enum|interface|schema|extend|union|scalar|directive)\b/g, "\n\n$1").trim(); }

// ---------- string escaping & arrays ----------
const ESC = {
  js: [(s) => JSON.stringify(s).slice(1, -1).replace(/'/g, "\\'").replace(/`/g, "\\`").replace(/\$\{/g, "\\${"), (s) => JSON.parse(`"${s.replace(/\\'/g, "'").replace(/\\`/g, "`").replace(/\\\$/g, "$").replace(/(^|[^\\])"/g, '$1\\"')}"`)],
  json: [(s) => JSON.stringify(s).slice(1, -1), (s) => JSON.parse(`"${s}"`)],
  java: [(s) => JSON.stringify(s).slice(1, -1), (s) => JSON.parse(`"${s.replace(/\\'/g, "'")}"`)],
  python: [(s) => JSON.stringify(s).slice(1, -1).replace(/'/g, "\\'"), (s) => JSON.parse(`"${s.replace(/\\'/g, "'").replace(/\\x([0-9a-f]{2})/gi, "\\u00$1")}"`)],
  sql: [(s) => s.replace(/'/g, "''"), (s) => s.replace(/''/g, "'")],
  shell: [(s) => `'${s.replace(/'/g, `'\\''`)}'`, (s) => shellWords(s).join(" ")],
  csv: [(s) => csvCell(s), (s) => (/^".*"$/s.test(s) ? s.slice(1, -1).replace(/""/g, '"') : s)],
  regex: [(s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), (s) => s.replace(/\\(.)/g, "$1")],
  xml: [(s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"), (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")],
};
function linesToArray(s, v) { let items = lines(s); if (v("trim")) items = items.map((x) => x.trim()); if (v("skip")) items = items.filter(Boolean); if (v("uniq")) items = [...new Set(items)];
  const num = v("nums") && items.every((x) => /^-?\d+(\.\d+)?$/.test(x)), q = (x, c = '"') => (num ? x : c + (c === "'" ? x.replace(/\\/g, "\\\\").replace(/'/g, "\\'") : JSON.stringify(x).slice(1, -1)) + c), name = v("name") || "items";
  const one = (a, sep = ", ") => a.join(sep), wrap = (pre, a, post) => (items.length > 6 ? `${pre}\n  ${a.join(",\n  ")},\n${post}` : `${pre}${one(a)}${post}`);
  switch (v("lang")) {
    case "js": return wrap(`const ${name} = [`, items.map((x) => q(x)), "];");
    case "ts": return wrap(`const ${name}: ${num ? "number" : "string"}[] = [`, items.map((x) => q(x)), "];");
    case "json": return JSON.stringify(num ? items.map(Number) : items, null, items.length > 6 ? 2 : 0);
    case "python": return wrap(`${name} = [`, items.map((x) => q(x)), "]");
    case "php": return wrap(`$${name} = [`, items.map((x) => q(x, "'")), "];");
    case "java": return wrap(`${num ? "int" : "String"}[] ${name} = {`, items.map((x) => q(x)), "};");
    case "csharp": return wrap(`var ${name} = new ${num ? "int" : "string"}[] { `, items.map((x) => q(x)), " };");
    case "go": return wrap(`${name} := []${num ? "int" : "string"}{`, items.map((x) => q(x)), "}");
    case "ruby": return num ? `${name} = [${one(items)}]` : items.every((x) => /^\S+$/.test(x)) ? `${name} = %w[${items.join(" ")}]` : wrap(`${name} = [`, items.map((x) => q(x)), "]");
    case "rust": return wrap(`let ${name} = vec![`, items.map((x) => q(x)), "];");
    case "swift": return wrap(`let ${name} = [`, items.map((x) => q(x)), "]");
    case "kotlin": return wrap(`val ${name} = listOf(`, items.map((x) => q(x)), ")");
    case "sql": return `(${items.map((x) => (num ? x : `'${x.replace(/'/g, "''")}'`)).join(", ")})`;
    case "bash": return `${name}=(${items.map((x) => `'${x.replace(/'/g, `'\\''`)}'`).join(" ")})`;
  } }

const b64u = { enc: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), dec: (s) => { const t = s.trim().replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "===".slice((t.length + 3) % 4)); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } };

const OPS = {
  // JSON → types
  "json-to-go-struct": typeOp("go"), "json-to-python-dataclass": typeOp("python"), "json-to-java-class": typeOp("java"), "json-to-csharp-class": typeOp("csharp"), "json-to-kotlin-data-class": typeOp("kotlin"),
  "json-to-rust-struct": typeOp("rust"), "json-to-swift-struct": typeOp("swift"), "json-to-dart-class": typeOp("dart"), "json-to-zod-schema": typeOp("zod"),

  // config formats
  "json-to-yaml": { ctrls: [{ id: "ind", label: "Indent", type: "select", value: "2", options: [["2", "2 spaces"], ["4", "4 spaces"]] }, { id: "sort", label: "Sort keys", type: "checkbox" }], fn: async (s, v) => (await yaml()).dump(j(s), { indent: +v("ind"), sortKeys: v("sort"), lineWidth: 120, noRefs: true }), sample: SAMPLE_JSON },
  "csv-to-yaml": { fn: async (s) => { const { rows } = parseCSV(s.trim()); if (rows.length < 2) throw new Error("Need a header row and at least one data row"); const [h, ...b] = rows; return (await yaml()).dump(b.map((r) => Object.fromEntries(h.map((k, i) => [k, typed(r[i] ?? "")]))), { lineWidth: 120 }); }, sample: "name,role,age,active\nAsha,Designer,29,true\nRavi,Engineer,34,false\nMeera,Manager,41,true" },
  "json-to-toml": { fn: (s) => toToml(j(s)), sample: `{"title":"My app","owner":{"name":"Asha","dob":"1990-05-27"},"database":{"ports":[8000,8001],"enabled":true,"limits":{"cpu":2.5}},"servers":[{"name":"alpha","ip":"10.0.0.1"},{"name":"beta","ip":"10.0.0.2"}]}` },
  "toml-to-json": { fn: (s) => JSON.stringify(fromToml(s), null, 2), sample: `# Example\ntitle = "My app"\n\n[owner]\nname = "Asha"\ndob = 1990-05-27\n\n[database]\nports = [ 8000, 8001 ]\nenabled = true\nlimits = { cpu = 2.5, memory = "4GB" }\n\n[[servers]]\nname = "alpha"\nip = "10.0.0.1"\n\n[[servers]]\nname = "beta"\nip = "10.0.0.2"` },
  "json-to-env": { ctrls: [{ id: "pre", label: "Prefix", value: "" }, { id: "sep", label: "Nested key separator", type: "select", value: "__", options: [["__", "Double underscore __"], ["_", "Underscore _"]] }], fn: (s, v) => Object.entries(flatten(j(s), "", "\u0000")).map(([k, x]) => `${(v("pre") + k.split("\u0000").join(v("sep"))).replace(/[^\w]/g, "_").toUpperCase()}=${envQuote(x)}`).join("\n"), sample: `{"port":3000,"database":{"host":"localhost","user":"app","password":"s3cret word"},"debug":false}` },
  "env-to-json": { ctrls: [{ id: "types", label: "Detect numbers and booleans", type: "checkbox", value: true }, { id: "nest", label: "Nest keys on __", type: "checkbox" }], fn: (s, v) => { let o = parseEnv(s); if (v("types")) o = Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typed(x)])); return JSON.stringify(v("nest") ? unflatten(o, "__") : o, null, 2); }, sample: `# app settings\nPORT=3000\nDATABASE__HOST=localhost\nDATABASE__USER=app\nDATABASE__PASSWORD="s3cret word"\nexport DEBUG=false` },
  "json-to-properties": { fn: (s) => Object.entries(flatten(j(s))).map(([k, x]) => `${propEsc(k, true)}=${propEsc(x)}`).join("\n"), sample: `{"server":{"port":8080,"servlet":{"context-path":"/api"}},"spring":{"datasource":{"url":"jdbc:mysql://localhost/db","username":"root"}}}` },
  "properties-to-json": { ctrls: [{ id: "nest", label: "Nest dotted keys", type: "checkbox", value: true }], fn: (s, v) => { const o = Object.fromEntries(Object.entries(parseProps(s)).map(([k, x]) => [k, typed(x)])); return JSON.stringify(v("nest") ? unflatten(o) : o, null, 2); }, sample: `# Spring config\nserver.port=8080\nserver.servlet.context-path=/api\nspring.datasource.url=jdbc:mysql://localhost/db\nspring.datasource.username = root\napp.greeting=Hello \\\n    world` },
  "ini-to-json": { fn: (s) => JSON.stringify(parseIni(s), null, 2), sample: `; settings\nname = My app\n\n[database]\nhost = localhost\nport = 5432\nssl = true\n\n[paths]\nlog = /var/log/app.log\nplugins[] = auth\nplugins[] = cache` },
  "json-to-ini": { fn: (s) => toIni(j(s)), sample: `{"name":"My app","database":{"host":"localhost","port":5432,"ssl":true},"paths":{"log":"/var/log/app.log","plugins":["auth","cache"]}}` },

  // tables
  "json-to-markdown-table": { ctrls: [{ id: "flat", label: "Flatten nested objects", type: "checkbox", value: true }], fn: (s, v) => { let d = j(s); if (!Array.isArray(d)) d = [d]; const rows = d.map((x) => (x && typeof x === "object" ? (v("flat") ? flatten(x) : x) : { value: x })); const cols = [...new Set(rows.flatMap(Object.keys))]; return mdTable([cols, ...rows.map((r) => cols.map((c) => mdCell(r[c] == null ? "" : typeof r[c] === "object" ? JSON.stringify(r[c]) : r[c])))]); }, sample: `[{"name":"Asha","role":"Designer","city":"Pune"},{"name":"Ravi","role":"Engineer","city":"Delhi"},{"name":"Meera","role":"Manager","city":"Goa"}]` },
  "markdown-table-to-csv": { ctrls: [{ id: "fmt", label: "Output", type: "select", value: "csv", options: [["csv", "CSV"], ["tsv", "TSV"], ["json", "JSON"]] }], fn: (s, v) => { const { rows } = parseMdTable(s); const clean = rows.map((r) => r.map((c) => c.replace(/<br\s*\/?>/gi, "\n").replace(/\*\*|__|`/g, ""))); return v("fmt") === "json" ? JSON.stringify(clean.slice(1).map((r) => Object.fromEntries(clean[0].map((h, i) => [h, r[i] ?? ""]))), null, 2) : toCsv(clean, v("fmt") === "tsv" ? "\t" : ","); }, sample: "| Name | Role | City |\n|------|------|------|\n| Asha | Designer | Pune |\n| Ravi | Engineer | Delhi |" },
  "markdown-table-formatter": { ctrls: [{ id: "al", label: "Alignment", type: "select", value: "keep", options: [["keep", "Keep as written"], ["left", "All left"], ["center", "All center"], ["right", "All right"]] }], fn: (s, v) => { const { rows, align } = parseMdTable(s); const n = Math.max(...rows.map((r) => r.length)); const R = rows.map((r) => [...r, ...Array(n - r.length).fill("")]); return mdTable(R, v("al") === "keep" ? align : Array(n).fill(v("al"))); }, sample: "|Name|Role|Score|\n|:-|:-:|-:|\n|Asha|Designer|97|\n|Ravi Kumar|Engineer|8|" },
  "html-table-to-csv": { ctrls: [{ id: "fmt", label: "Output", type: "select", value: "csv", options: [["csv", "CSV"], ["tsv", "TSV"], ["md", "Markdown table"], ["json", "JSON"]] }, { id: "n", label: "Table number (if several)", type: "number", value: 1, min: 1 }], fn: (s, v) => { const doc = new DOMParser().parseFromString(s, "text/html"), tabs = doc.querySelectorAll("table"); if (!tabs.length) throw new Error("No <table> found in the HTML"); const t = tabs[Math.min(tabs.length, Math.max(1, v("n"))) - 1]; const grid = []; [...t.rows].forEach((tr, r) => { grid[r] ??= []; let c = 0; for (const td of tr.cells) { while (grid[r][c] !== undefined) c++; const txt = td.textContent.replace(/\s+/g, " ").trim(); for (let dr = 0; dr < (td.rowSpan || 1); dr++) for (let dc = 0; dc < (td.colSpan || 1); dc++) { (grid[r + dr] ??= [])[c + dc] = dr || dc ? "" : txt; } c += td.colSpan || 1; } }); const rows = grid.map((r) => [...r].map((x) => x ?? "")); return v("fmt") === "md" ? mdTable(rows.map((r) => r.map(mdCell))) : v("fmt") === "json" ? JSON.stringify(rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h || `col${i + 1}`, r[i] ?? ""]))), null, 2) : toCsv(rows, v("fmt") === "tsv" ? "\t" : ","); }, sample: `<table>\n  <tr><th>Name</th><th>Role</th><th>City</th></tr>\n  <tr><td>Asha</td><td>Designer</td><td rowspan="2">Pune</td></tr>\n  <tr><td>Ravi</td><td>Engineer</td></tr>\n</table>` },
  "sql-insert-to-csv": { fn: sqlInsertToCsv, sample: `INSERT INTO users (id, name, email, city) VALUES\n  (1, 'Asha Rao', 'asha@example.com', 'Pune'),\n  (2, 'Ravi O''Neil', 'ravi@example.com', NULL);\nINSERT INTO users (id, name, email, city) VALUES (3, 'Meera', 'meera@example.com', 'Goa');` },

  // JSON utilities
  "json-path-finder": { ctrls: [{ id: "style", label: "Path style", type: "select", value: "js", options: [["js", "JavaScript  data.items[0].name"], ["jsonpath", "JSONPath  $.items[0].name"], ["pointer", "JSON Pointer  /items/0/name"], ["jq", "jq  .items[0].name"]] }, { id: "vals", label: "Show values", type: "checkbox", value: true }, { id: "leaf", label: "Leaves only", type: "checkbox", value: true }], fn: (s, v) => { const out = [], st = v("style"); const fmt = (p) => st === "pointer" ? "/" + p.map((k) => String(k).replace(/~/g, "~0").replace(/\//g, "~1")).join("/") : (st === "jsonpath" ? "$" : st === "jq" ? "" : "data") + p.map((k) => (typeof k === "number" ? `[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`)).join("") || (st === "jq" ? "." : "");
      const walk = (x, p) => { const obj = x && typeof x === "object"; if (!obj || !v("leaf")) out.push(fmt(p) + (v("vals") ? `  =  ${obj ? (Array.isArray(x) ? `[${x.length} items]` : "{…}") : JSON.stringify(x)}` : "")); if (obj) (Array.isArray(x) ? x.map((y, i) => [i, y]) : Object.entries(x)).forEach(([k, y]) => walk(y, [...p, k])); }; walk(j(s), []); return out.join("\n"); }, sample: SAMPLE_JSON },
  "js-object-to-json": { ctrls: [{ id: "ind", label: "Indent", type: "select", value: "2", options: [["0", "Minified"], ["2", "2 spaces"], ["4", "4 spaces"]] }], fn: (s, v) => JSON.stringify(JSON.parse(jsToJson(s)), null, +v("ind")), sample: `const config = {\n  name: 'My app', // single quotes are fine\n  version: 2,\n  features: ['search', 'dark-mode',], // trailing comma\n  limits: { maxUsers: 1_000, ratio: .75, debug: undefined },\n  "quoted-key": true,\n};` },
  "json-merge": { ctrls: [{ id: "arr", label: "Arrays", type: "select", value: "replace", options: [["replace", "Later replaces earlier"], ["concat", "Join them"], ["union", "Join, no duplicates"]] }], fn: (s, v) => { const docs = s.split(/^\s*-{3,}\s*$/m).map((x) => x.trim()).filter(Boolean).map(j); if (docs.length < 2) throw new Error("Paste two or more JSON documents separated by a line with ---"); const m = (a, b) => { if (Array.isArray(a) && Array.isArray(b)) return v("arr") === "replace" ? b : v("arr") === "concat" ? [...a, ...b] : [...new Map([...a, ...b].map((x) => [JSON.stringify(x), x])).values()]; if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) { const o = { ...a }; for (const [k, x] of Object.entries(b)) o[k] = k in a ? m(a[k], x) : x; return o; } return b; }; return JSON.stringify(docs.reduce(m), null, 2); }, sample: `{"name":"app","db":{"host":"localhost","port":5432},"features":["a","b"]}\n---\n{"db":{"host":"prod.example.com","ssl":true},"features":["b","c"],"debug":false}` },
  "graphql-formatter": { ctrls: [{ id: "ind", label: "Indent", type: "select", value: "2", options: [["2", "2 spaces"], ["4", "4 spaces"]] }, { id: "comments", label: "Keep comments", type: "checkbox", value: true }], fn: (s, v) => gqlFormat(s, (k) => (k === "ind" ? +v("ind") : v(k))), sample: `query GetUser($id: ID!, $first: Int = 10) { user(id: $id) { id name email posts(first: $first, orderBy: {field: CREATED_AT, direction: DESC}) { edges { node { id title ...PostMeta } } } } } fragment PostMeta on Post { createdAt tags }` },

  // JSX / SVG
  "html-to-jsx": { ctrls: [{ id: "comp", label: "Wrap in component named (optional)", value: "" }], fn: (s, v) => toJsx(s, { comp: v("comp").trim() }), sample: `<!-- Signup card -->\n<div class="card" style="padding: 16px; border-radius: 8px; --accent: #4d7cff">\n  <label for="email">Email</label>\n  <input id="email" type="email" class="input" autofocus required tabindex="1">\n  <button class="btn" onclick="signup()">Sign up {free}</button>\n</div>` },
  "svg-to-jsx": { ctrls: [{ id: "comp", label: "Component name", value: "Icon" }, { id: "props", label: "Spread props onto <svg>", type: "checkbox", value: true }], fn: (s, v) => { let out = toJsx(s.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/gi, ""), { svg: true, comp: v("comp").trim() }); if (v("props")) out = out.replace(/<svg([^>]*?)(\s*\/?>)/, "<svg$1 {...props}$2"); return out; }, sample: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>` },
  "svg-to-data-uri": { ctrls: [{ id: "uenc", label: "Encoding", type: "select", value: "url", options: [["url", "URL-encoded (smaller)"], ["b64", "Base64"]] }, { id: "uout", label: "Output as", type: "select", value: "css", options: [["css", "CSS background-image"], ["uri", "Data URI only"], ["img", "<img> tag"]] }], fn: (s, v) => { let svg = s.trim().replace(/<\?xml[^>]*>|<!--[\s\S]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim(); if (!/^<svg[\s>]/i.test(svg)) throw new Error("Paste SVG code starting with <svg"); if (!/xmlns=/.test(svg)) svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"'); const uri = v("uenc") === "b64" ? "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg))) : "data:image/svg+xml," + svg.replace(/"/g, "'").replace(/[\r\n%#()<>?[\\\]^`{|}]/g, encodeURIComponent); return v("uout") === "css" ? `background-image: url("${uri}");` : v("uout") === "img" ? `<img src="${uri}" alt="">` : uri; }, sample: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#4d7cff" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>` },

  // escaping / arrays / encodings
  "string-escape-unescape": { ctrls: [{ id: "lang", label: "Language", type: "select", value: "js", options: [["js", "JavaScript"], ["json", "JSON"], ["java", "Java / C# / C"], ["python", "Python"], ["sql", "SQL (single quotes)"], ["shell", "Shell (bash)"], ["csv", "CSV field"], ["regex", "Regular expression"], ["xml", "XML / HTML"]] }, { id: "mode", label: "Mode", type: "select", value: "esc", options: [["esc", "Escape"], ["un", "Unescape"]] }], fn: (s, v) => { try { return ESC[v("lang")][v("mode") === "esc" ? 0 : 1](s); } catch (e) { throw new Error("Couldn't unescape: " + e.message); } }, sample: `He said "it's 50% off" \\ today\n\tTab and newline included.` },
  "lines-to-array-converter": { ctrls: [{ id: "lang", label: "Language", type: "select", value: "js", options: [["js", "JavaScript"], ["ts", "TypeScript"], ["json", "JSON"], ["python", "Python"], ["php", "PHP"], ["java", "Java"], ["csharp", "C#"], ["go", "Go"], ["ruby", "Ruby"], ["rust", "Rust"], ["swift", "Swift"], ["kotlin", "Kotlin"], ["sql", "SQL IN list"], ["bash", "Bash array"]] }, { id: "name", label: "Variable name", value: "items" }, { id: "trim", label: "Trim spaces", type: "checkbox", value: true }, { id: "skip", label: "Skip empty lines", type: "checkbox", value: true }, { id: "uniq", label: "Remove duplicates", type: "checkbox" }, { id: "nums", label: "Keep numbers unquoted", type: "checkbox", value: true }], fn: linesToArray, sample: "apple\nbanana\ncherry\ndragon fruit\nO'Brien's mango" },
  "base64url-encoder-decoder": { dir: true, auto: (s) => /^[A-Za-z0-9_-]+$/.test(s.trim()) && s.trim().length % 4 !== 1, fn: (s, v) => { try { return v("dir") === "enc" ? b64u.enc(s) : b64u.dec(s); } catch { throw new Error("That isn't valid Base64URL"); } }, sample: "Hello, LOCALKIT! 👋 ?query=a+b&c=d" },
  "punycode-converter": { fn: (s) => lines(s).map((l) => l.trim()).filter(Boolean).map((d) => { const host = d.replace(/^\w+:\/\//, "").split(/[/?#]/)[0]; const uni = toUnicode(host.toLowerCase()), asc = toAscii(uni); return asc === uni ? `${uni}  (plain ASCII, nothing to convert)` : `${uni}  ⇄  ${asc}`; }).join("\n"), sample: "münchen.de\nxn--fiqs8s.cn\nbücher.example\n例え.テスト\nlocalkit.space" },

  // IDs
  "uuid-inspector": { fn: (s) => lines(s).map((l) => l.trim()).filter(Boolean).map((u) => uuidInfo(u).join("\n")).join("\n\n"), sample: "0193a8f2-7c4e-7b1a-9f3e-2d4c6b8a0e11\nf47ac10b-58cc-4372-a567-0e02b2c3d479\nc232ab00-9414-11ec-b3c8-9e6bdeced846\n6ba7b810-9dad-51d1-80b4-00c04fd430c8" },
  "objectid-to-timestamp": { fn: (s) => lines(s).map((l) => l.trim()).filter(Boolean).map((id) => { if (!/^[0-9a-f]{24}$/i.test(id)) return `${id}\n  ✗ not a 24-character hex ObjectId`; const t = parseInt(id.slice(0, 8), 16); return `${id}\n  Created:  ${new Date(t * 1000).toISOString()}  (${new Date(t * 1000).toLocaleString()})\n  Unix:     ${t}\n  Random:   ${id.slice(8, 18)}\n  Counter:  ${parseInt(id.slice(18), 16)}\n  Smallest ObjectId for this second: ${id.slice(0, 8)}0000000000000000`; }).join("\n\n"), sample: "65a1f2c3e4b0a1b2c3d4e5f6\n507f1f77bcf86cd799439011" },
  "snowflake-id-decoder": { ctrls: [{ id: "ep", label: "Platform", type: "select", value: "1420070400000", options: [["1420070400000", "Discord"], ["1288834974657", "X / Twitter"], ["0", "Unix epoch (custom)"]] }], fn: (s, v) => lines(s).map((l) => l.trim()).filter(Boolean).map((id) => { if (!/^\d{5,20}$/.test(id)) return `${id}\n  ✗ not a numeric snowflake ID`; return snowflake(id, +v("ep")).join("\n"); }).join("\n\n"), sample: "175928847299117063\n1212092628029698048" },

  // devops
  "docker-run-to-compose": { fn: dockerRun, sample: `docker run -d --name web --restart unless-stopped \\\n  -p 8080:80 -p 443:443 \\\n  -v web-data:/usr/share/nginx/html -v ./nginx.conf:/etc/nginx/nginx.conf:ro \\\n  -e TZ=Asia/Kolkata -e "GREETING=hello world" \\\n  --network proxy \\\n  nginx:1.27-alpine` },
  "http-header-parser": { fn: headersReport, sample: `HTTP/2 200\ncontent-type: text/html; charset=utf-8\ncache-control: public, max-age=3600\nserver: nginx/1.25.3\nx-powered-by: Express\nstrict-transport-security: max-age=31536000; includeSubDomains\nx-content-type-options: nosniff\nset-cookie: sid=abc123; Path=/; HttpOnly` },
  "cookie-parser": { fn: cookieReport, sample: `Cookie: theme=dark; lang=en-IN; cart=%5B%22sku-1%22%2C%22sku-2%22%5D\nSet-Cookie: session=9f8e7d; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=Lax\nSet-Cookie: tracking=xyz; Domain=example.com; SameSite=None` },
  "openapi-to-markdown": { fn: openapiDocs, sample: `openapi: 3.0.3\ninfo:\n  title: Notes API\n  version: 1.0.0\n  description: A tiny example API.\nservers:\n  - url: https://api.example.com/v1\npaths:\n  /notes:\n    get:\n      tags: [Notes]\n      summary: List notes\n      parameters:\n        - name: limit\n          in: query\n          schema: { type: integer }\n      responses:\n        '200':\n          description: OK\n          content:\n            application/json:\n              schema:\n                type: array\n                items: { $ref: '#/components/schemas/Note' }\n    post:\n      tags: [Notes]\n      summary: Create a note\n      requestBody:\n        content:\n          application/json:\n            schema: { $ref: '#/components/schemas/Note' }\n      responses:\n        '201': { description: Created }\n  /notes/{id}:\n    delete:\n      tags: [Notes]\n      summary: Delete a note\n      parameters:\n        - { name: id, in: path, required: true, schema: { type: string } }\n      responses:\n        '204': { description: Deleted }\ncomponents:\n  schemas:\n    Note:\n      type: object\n      required: [title]\n      properties:\n        id: { type: string, description: Unique id }\n        title: { type: string }\n        done: { type: boolean }` },
  "postman-to-curl": { ctrls: [{ id: "vars", label: "Fill in collection variables", type: "checkbox", value: true }], fn: postmanCurl, sample: JSON.stringify({ info: { name: "Demo", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" }, variable: [{ key: "base", value: "https://api.example.com" }], item: [{ name: "Users", item: [{ name: "List users", request: { method: "GET", header: [{ key: "Accept", value: "application/json" }], url: { raw: "{{base}}/users?page=1" } } }, { name: "Create user", request: { method: "POST", auth: { type: "bearer", bearer: [{ key: "token", value: "YOUR_TOKEN" }] }, header: [{ key: "Content-Type", value: "application/json" }], body: { mode: "raw", raw: '{"name":"Asha"}' }, url: { raw: "{{base}}/users" } } }] }] }, null, 2) },

  // code hygiene
  "remove-code-comments": { ctrls: [{ id: "lang", label: "Language", type: "select", value: "js", options: [["js", "JavaScript / TS / Java / C / C# / Go"], ["css", "CSS"], ["html", "HTML / XML"], ["py", "Python"], ["sh", "Shell / YAML / Ruby"], ["sql", "SQL"], ["php", "PHP"]] }], fn: (s, v) => stripComments(s, v("lang")), sample: `// Helper to greet\nfunction greet(name) {\n  /* build the message */\n  const url = "https://example.com"; // keep strings intact\n  return \`Hi \${name}\`; // template\n}` },
  "indentation-converter": { ctrls: [{ id: "to", label: "Convert to", type: "select", value: "s2", options: [["tab", "Tabs"], ["s2", "2 spaces"], ["s4", "4 spaces"]] }, { id: "from", label: "Current spaces per level", type: "select", value: "auto", options: [["auto", "Detect"], ["2", "2"], ["4", "4"], ["8", "8"]] }], fn: (s, v) => { const ls = lines(s); let w = +v("from"); if (!w) { const ind = ls.map((l) => /^ +/.exec(l)?.[0].length).filter(Boolean); const g = (a, b) => (b ? g(b, a % b) : a); w = ind.length ? ind.reduce(g) : 4; if (w === 1) w = 2; } const unit = v("to") === "tab" ? "\t" : " ".repeat(v("to") === "s2" ? 2 : 4); return ls.map((l) => { const m = /^[ \t]*/.exec(l)[0]; const lvl = [...m].reduce((a, c) => a + (c === "\t" ? w : 1), 0); const n = Math.floor(lvl / w), extra = lvl % w; return unit.repeat(n) + " ".repeat(extra) + l.slice(m.length); }).join("\n"); }, sample: "function hello() {\n    if (true) {\n        console.log('hi');\n    }\n}" },
};

export const IMPLEMENTED = Object.keys(OPS);
export default function mount(root, { tool }) { return mountOp(root, OPS[tool.id], tool.id); }
