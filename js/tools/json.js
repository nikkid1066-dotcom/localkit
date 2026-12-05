// JSON tools: formatter, validator, minifier, sort keys, flatten/unflatten,
// tree viewer, TypeScript and JSON Schema generation. One module, many modes.
import { ioPanes, controls, debounce, bytes, utf8, esc, html } from "../ui.js";

const SAMPLE = `{"store":{"name":"Corner Books","open":true,"rating":4.7,"tags":["indie","used","rare"],
"book":[{"title":"Sayings of the Century","author":"Nigel Rees","price":8.95,"isbn":null},
{"title":"Moby Dick","author":"Herman Melville","price":8.99,"isbn":"0-553-21311-3"}],
"address":{"street":"12 Elm St","city":"Portland","geo":{"lat":45.52,"lng":-122.68}}}}`;

/** Parse with a precise line/column error. */
export function parseJSON(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    let pos = null;
    const m = /position (\d+)/i.exec(e.message);
    const lc = /line (\d+) column (\d+)/i.exec(e.message);
    let line, col;
    if (lc) { line = +lc[1]; col = +lc[2]; }
    else if (m) { pos = +m[1]; const before = text.slice(0, pos).split("\n"); line = before.length; col = before.at(-1).length + 1; }
    const msg = e.message.replace(/^JSON\.parse: /, "").replace(/ in JSON at position \d+.*$/, "").replace(/\s*\(line \d+ column \d+\)/, "");
    return { ok: false, error: msg, line, col };
  }
}

const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;

const flatten = (v, pre = "", out = {}) => {
  if (v && typeof v === "object" && Object.keys(v).length) {
    for (const [k, x] of Object.entries(v)) flatten(x, pre ? `${pre}.${k}` : k, out);
  } else out[pre] = v;
  return out;
};
const unflatten = (obj) => {
  if (typeof obj !== "object" || Array.isArray(obj) || !obj) throw new Error("Expected an object with dot-path keys");
  const root = {};
  for (const [path, val] of Object.entries(obj)) {
    const parts = path.split(".");
    let cur = root;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) cur[p] = val;
      else cur = cur[p] ??= /^\d+$/.test(parts[i + 1]) ? [] : {};
    });
  }
  return root;
};

const pascal = (s) => s.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, __, c) => c.toUpperCase()).replace(/^\d/, "_$&") || "Item";
function toTS(value, rootName = "Root") {
  const out = [];
  const seen = new Map();
  const typeOf = (v, name) => {
    if (v === null) return "null";
    if (Array.isArray(v)) {
      if (!v.length) return "unknown[]";
      const objs = v.filter((x) => x && typeof x === "object" && !Array.isArray(x));
      if (objs.length === v.length) return `${iface(mergeObjs(objs), name.replace(/s$/, ""))}[]`;
      const ts = [...new Set(v.map((x) => typeOf(x, name)))];
      return ts.length === 1 ? `${ts[0]}[]` : `(${ts.join(" | ")})[]`;
    }
    if (typeof v === "object") return iface(v, name);
    return typeof v;
  };
  const mergeObjs = (objs) => {
    const m = {}; const counts = {};
    for (const o of objs) for (const [k, v] of Object.entries(o)) { counts[k] = (counts[k] || 0) + 1; if (!(k in m) || m[k] === null) m[k] = v; }
    for (const k in m) if (counts[k] < objs.length) m["__opt_" + k] = true;
    return m;
  };
  const iface = (obj, name) => {
    let n = pascal(name);
    while (seen.has(n)) n += "_";
    seen.set(n, 1);
    const body = Object.entries(obj).filter(([k]) => !k.startsWith("__opt_")).map(([k, v]) => {
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${key}${obj["__opt_" + k] ? "?" : ""}: ${typeOf(v, k)};`;
    });
    out.push(`export interface ${n} {\n${body.join("\n")}\n}`);
    return n;
  };
  const t = typeOf(value, rootName);
  if (!(value && typeof value === "object" && !Array.isArray(value))) out.push(`export type ${rootName} = ${t};`);
  return out.reverse().join("\n\n");
}

function toSchema(v) {
  if (v === null) return { type: "null" };
  if (Array.isArray(v)) return { type: "array", items: v.length ? toSchema(v[0]) : {} };
  if (typeof v === "object") return { type: "object", properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toSchema(x)])), required: Object.keys(v) };
  if (typeof v === "number") return { type: Number.isInteger(v) ? "integer" : "number" };
  return { type: typeof v };
}

function tree(v, key) {
  const label = key == null ? "" : `<span class="k">${esc(key)}</span>: `;
  if (v && typeof v === "object") {
    const arr = Array.isArray(v);
    const n = arr ? v.length : Object.keys(v).length;
    const kids = Object.entries(v).map(([k, x]) => `<li>${tree(x, arr ? Number(k) : k)}</li>`).join("");
    return `<details open><summary>${label}<span class="t">${arr ? `Array(${n})` : `{${n}}`}</span></summary><ul>${kids}</ul></details>`;
  }
  const cls = v === null ? "n" : typeof v === "string" ? "s" : typeof v;
  return `${label}<span class="${cls}">${esc(JSON.stringify(v))}</span>`;
}

const MODES = {
  format: "Format", minify: "Minify", sort: "Sort keys", flatten: "Flatten", unflatten: "Unflatten", tree: "Tree view", ts: "TypeScript", schema: "JSON Schema",
};
const TOOL_MODE = {
  "json-formatter": "format", "json-validator": "format", "json-minifier": "minify", "json-sort-keys": "sort", "json-flatten": "flatten",
  "json-unflatten": "unflatten", "json-viewer": "tree", "json-to-typescript": "ts", "json-schema-generator": "schema", "json-studio": "format",
};
export const IMPLEMENTED = Object.keys(TOOL_MODE);

export default function mount(root, { tool }) {
  const studio = tool.id === "json-studio";
  const fields = [];
  if (studio) fields.push({ id: "mode", label: "Mode", type: "select", value: "format", options: Object.entries(MODES) });
  fields.push({ id: "indent", label: "Indent", type: "select", value: "2", options: [["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tabs"]] });
  const ctl = controls(root, fields);
  const status = html(`<p class="status" role="status"></p>`);
  root.appendChild(status);
  const io = ioPanes(root, { sample: tool.id === "json-unflatten" ? JSON.stringify(flatten(JSON.parse(SAMPLE)), null, 2) : SAMPLE, key: "json" });
  const treeBox = html(`<div class="jtree" hidden></div>`);
  io.el.querySelector(".pane:last-child").appendChild(treeBox);

  const run = () => {
    const mode = studio ? ctl.val("mode") : TOOL_MODE[tool.id];
    const ind = ctl.val("indent") === "tab" ? "\t" : Number(ctl.val("indent"));
    const src = io.input.value;
    treeBox.hidden = mode !== "tree";
    io.output.hidden = mode === "tree";
    if (!src.trim()) { io.output.value = ""; status.className = "status"; status.textContent = "Paste JSON to start."; return; }
    const r = parseJSON(src);
    if (!r.ok) {
      status.className = "status bad";
      status.textContent = `✗ Invalid JSON${r.line ? ` at line ${r.line}, column ${r.col}` : ""}: ${r.error}`;
      io.output.value = "";
      treeBox.innerHTML = "";
      if (r.line) {
        // put the caret on the error
        const lines = src.split("\n");
        const pos = lines.slice(0, r.line - 1).reduce((a, l) => a + l.length + 1, 0) + (r.col - 1);
        if (document.activeElement !== io.input) io.input.setSelectionRange(pos, pos + 1);
      }
      return;
    }
    const v = r.value;
    let out;
    try {
      out = {
        format: () => JSON.stringify(v, null, ind),
        minify: () => JSON.stringify(v),
        sort: () => JSON.stringify(sortKeys(v), null, ind),
        flatten: () => JSON.stringify(flatten(v), null, ind),
        unflatten: () => JSON.stringify(unflatten(v), null, ind),
        tree: () => { treeBox.innerHTML = tree(v); return JSON.stringify(v, null, ind); },
        ts: () => toTS(v),
        schema: () => JSON.stringify({ $schema: "https://json-schema.org/draft/2020-12/schema", ...toSchema(v) }, null, ind),
      }[mode]();
    } catch (e) {
      status.className = "status bad"; status.textContent = "✗ " + e.message; io.output.value = ""; return;
    }
    io.output.value = out;
    const a = utf8(src).length, b = utf8(out).length;
    status.className = "status ok";
    status.textContent = `✓ Valid JSON · input ${bytes(a)} → output ${bytes(b)}${mode === "minify" && a ? ` (${Math.round((1 - b / a) * 100)}% smaller)` : ""}`;
  };
  io.input.addEventListener("input", debounce(run, 120));
  root.addEventListener("change", run);
  run();
}
