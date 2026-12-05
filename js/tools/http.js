// HTTP request code: cURL → code converter, and request form → cURL / fetch / Axios / HTTPie / Python / Go / PHP.
import { html, esc, copy, store, debounce } from "../ui.js";

// ---------- cURL parsing ----------
function shellWords(s) {
  const out = []; let cur = "", q = null, any = false;
  s = s.replace(/\\\r?\n/g, " ").replace(/\^\r?\n/g, " ");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) q = null;
      else if (c === "\\" && q === '"' && /["\\$`]/.test(s[i + 1])) cur += s[++i];
      else cur += c;
    } else if (c === "'" || c === '"') { q = c; any = true; }
    else if (c === "$" && s[i + 1] === "'") { q = "'"; any = true; i++; }
    else if (c === "\\") cur += s[++i] ?? "";
    else if (/\s/.test(c)) { if (cur || any) out.push(cur); cur = ""; any = false; }
    else cur += c;
  }
  if (q) throw new Error("Unclosed quote in the command");
  if (cur || any) out.push(cur);
  return out;
}
export function parseCurl(cmd) {
  const w = shellWords(cmd.trim());
  if (!w.length || !/^curl(\.exe)?$/.test(w[0])) throw new Error("Paste a command that starts with curl");
  const r = { method: "", url: "", headers: [], body: "", user: "", form: [] };
  const takes = new Set(["-X", "--request", "-H", "--header", "-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode", "--json", "-u", "--user", "-F", "--form", "-A", "--user-agent", "-e", "--referer", "-b", "--cookie", "--url", "-o", "--output", "-m", "--max-time", "--connect-timeout", "-x", "--proxy"]);
  for (let i = 1; i < w.length; i++) {
    let a = w[i], v;
    const eq = a.match(/^(--[\w-]+)=(.*)$/s);
    if (eq) { a = eq[1]; v = eq[2]; }
    else if (/^-[A-Za-z]./.test(a) && takes.has(a.slice(0, 2))) { v = a.slice(2); a = a.slice(0, 2); }
    else if (takes.has(a)) v = w[++i];
    switch (a) {
      case "-X": case "--request": r.method = v.toUpperCase(); break;
      case "-H": case "--header": { const k = v.indexOf(":"); if (k > 0) r.headers.push([v.slice(0, k).trim(), v.slice(k + 1).trim()]); break; }
      case "-d": case "--data": case "--data-raw": case "--data-binary": case "--data-ascii": r.body += (r.body ? "&" : "") + v; break;
      case "--data-urlencode": { const k = v.indexOf("="); r.body += (r.body ? "&" : "") + (k >= 0 ? v.slice(0, k + 1) + encodeURIComponent(v.slice(k + 1)) : encodeURIComponent(v)); break; }
      case "--json": r.body = v; r.headers.push(["Content-Type", "application/json"], ["Accept", "application/json"]); break;
      case "-u": case "--user": r.user = v; break;
      case "-F": case "--form": { const k = v.indexOf("="); r.form.push([v.slice(0, k), v.slice(k + 1)]); break; }
      case "-A": case "--user-agent": r.headers.push(["User-Agent", v]); break;
      case "-e": case "--referer": r.headers.push(["Referer", v]); break;
      case "-b": case "--cookie": r.headers.push(["Cookie", v]); break;
      case "-I": case "--head": r.method = "HEAD"; break;
      case "-G": case "--get": r.get = true; break;
      case "--url": r.url = v; break;
      default: if (!a.startsWith("-") && !r.url) r.url = a;
    }
  }
  if (!r.url) throw new Error("No URL found in the command");
  if (!/^\w+:\/\//.test(r.url)) r.url = "https://" + r.url;
  if (r.get && r.body) { r.url += (r.url.includes("?") ? "&" : "?") + r.body; r.body = ""; }
  if (r.user) r.headers.push(["Authorization", "Basic " + btoa(r.user)]);
  r.method ||= r.body || r.form.length ? "POST" : "GET";
  if (r.body && !r.headers.some(([k]) => /^content-type$/i.test(k)) && !r.form.length) r.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
  return r;
}

// ---------- generators ----------
const sq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
const js = (s) => JSON.stringify(s);
const isJson = (r) => r.headers.some(([k, v]) => /^content-type$/i.test(k) && /json/i.test(v));
const jsonBody = (r) => { try { return JSON.parse(r.body); } catch { return null; } };
const indentJson = (o, pad) => JSON.stringify(o, null, 2).replace(/\n/g, "\n" + pad);

export const GEN = {
  curl: (r) => [`curl${r.method !== "GET" || r.body ? ` -X ${r.method}` : ""} ${sq(r.url)}`, ...r.headers.map(([k, v]) => `  -H ${sq(`${k}: ${v}`)}`), ...r.form.map(([k, v]) => `  -F ${sq(`${k}=${v}`)}`), ...(r.body ? [`  --data-raw ${sq(r.body)}`] : [])].join(" \\\n"),
  fetch: (r) => {
    const o = [`  method: ${js(r.method)}`];
    if (r.headers.length) o.push(`  headers: {\n${r.headers.map(([k, v]) => `    ${js(k)}: ${js(v)}`).join(",\n")}\n  }`);
    if (r.form.length) o.push(`  body: form`);
    else if (r.body) { const j = isJson(r) && jsonBody(r); o.push(`  body: ${j ? `JSON.stringify(${indentJson(j, "  ")})` : js(r.body)}`); }
    const pre = r.form.length ? `const form = new FormData();\n${r.form.map(([k, v]) => `form.append(${js(k)}, ${v.startsWith("@") ? `fileInput.files[0] /* ${v.slice(1)} */` : js(v)});`).join("\n")}\n\n` : "";
    return `${pre}const res = await fetch(${js(r.url)}, {\n${o.join(",\n")}\n});\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.${/json/i.test(r.headers.find(([k]) => /^accept$/i.test(k))?.[1] || "") || isJson(r) ? "json" : "text"}();`;
  },
  axios: (r) => {
    const o = [`  method: ${js(r.method.toLowerCase())}`, `  url: ${js(r.url)}`];
    if (r.headers.length) o.push(`  headers: {\n${r.headers.map(([k, v]) => `    ${js(k)}: ${js(v)}`).join(",\n")}\n  }`);
    if (r.body) { const j = isJson(r) && jsonBody(r); o.push(`  data: ${j ? indentJson(j, "  ") : js(r.body)}`); }
    return `import axios from "axios";\n\nconst { data } = await axios({\n${o.join(",\n")}\n});`;
  },
  httpie: (r) => {
    const j = isJson(r) && jsonBody(r);
    const items = r.headers.filter(([k]) => !(j && /^content-type$/i.test(k))).map(([k, v]) => sq(`${k}:${v}`));
    if (j && typeof j === "object" && !Array.isArray(j) && Object.values(j).every((x) => typeof x !== "object" || x === null)) items.push(...Object.entries(j).map(([k, v]) => (typeof v === "string" ? sq(`${k}=${v}`) : sq(`${k}:=${JSON.stringify(v)}`))));
    const raw = r.body && !(j && typeof j === "object" && !Array.isArray(j) && Object.values(j).every((x) => typeof x !== "object" || x === null)) ? ` --raw ${sq(r.body)}` : "";
    const form = r.form.length ? ` --form ${r.form.map(([k, v]) => sq(`${k}${v.startsWith("@") ? "@" + v.slice(1) : "=" + v}`)).join(" ")}` : "";
    return `http${form} ${r.method} ${sq(r.url)} ${items.join(" ")}${raw}`.replace(/ +/g, " ").trim();
  },
  python: (r) => {
    const j = isJson(r) && jsonBody(r);
    const lines = ["import requests", ""];
    if (r.headers.length) lines.push(`headers = {\n${r.headers.map(([k, v]) => `    ${js(k)}: ${js(v)},`).join("\n")}\n}`);
    if (j) lines.push(`payload = ${JSON.stringify(j, null, 4).replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None")}`);
    else if (r.body) lines.push(`data = ${js(r.body)}`);
    const args = [js(r.url), r.headers.length && "headers=headers", j ? "json=payload" : r.body && "data=data"].filter(Boolean);
    lines.push("", `response = requests.${r.method.toLowerCase()}(${args.join(", ")})`, "response.raise_for_status()", `print(response.${j || isJson(r) ? "json()" : "text"})`);
    return lines.join("\n");
  },
  go: (r) => `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"${r.body ? '\n\t"strings"' : ""}\n)\n\nfunc main() {\n\t${r.body ? `body := strings.NewReader(${js(r.body)})\n\treq, err := http.NewRequest(${js(r.method)}, ${js(r.url)}, body)` : `req, err := http.NewRequest(${js(r.method)}, ${js(r.url)}, nil)`}\n\tif err != nil {\n\t\tpanic(err)\n\t}\n${r.headers.map(([k, v]) => `\treq.Header.Set(${js(k)}, ${js(v)})\n`).join("")}\n\tresp, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer resp.Body.Close()\n\tout, _ := io.ReadAll(resp.Body)\n\tfmt.Println(resp.Status, string(out))\n}`,
  php: (r) => `<?php\n$ch = curl_init(${js(r.url)});\ncurl_setopt_array($ch, [\n    CURLOPT_RETURNTRANSFER => true,\n    CURLOPT_CUSTOMREQUEST => ${js(r.method)},\n${r.headers.length ? `    CURLOPT_HTTPHEADER => [\n${r.headers.map(([k, v]) => `        ${sq(`${k}: ${v}`)},`).join("\n")}\n    ],\n` : ""}${r.body ? `    CURLOPT_POSTFIELDS => ${sq(r.body)},\n` : ""}]);\n$response = curl_exec($ch);\n$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);\ncurl_close($ch);\necho $status . PHP_EOL . $response;`,
};
const TARGETS = [["fetch", "JavaScript fetch"], ["axios", "Axios"], ["python", "Python requests"], ["go", "Go net/http"], ["php", "PHP cURL"], ["httpie", "HTTPie"], ["curl", "cURL"]];

const SAMPLE_CURL = `curl -X POST 'https://api.example.com/v1/invoices' \\
  -H 'Authorization: Bearer sk_test_123' \\
  -H 'Content-Type: application/json' \\
  -d '{"customer":"cus_42","amount":1999,"currency":"usd","paid":false}'`;

function requestForm(root, target) {
  const s = store.get("httpform", { method: "POST", url: "https://api.example.com/v1/invoices", headers: "Authorization: Bearer sk_test_123\nContent-Type: application/json", body: '{"customer":"cus_42","amount":1999}' });
  const el = html(`<div>
    <div class="row"><select id="m" aria-label="Method">${["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => `<option ${m === s.method ? "selected" : ""}>${m}</option>`).join("")}</select><input id="u" class="mono" aria-label="URL" value="${esc(s.url)}"></div>
    <div class="io"><label class="fld"><span>Headers (one per line, Name: value)</span><textarea id="h" rows="5" spellcheck="false">${esc(s.headers)}</textarea></label>
    <label class="fld"><span>Body</span><textarea id="b" rows="5" spellcheck="false">${esc(s.body)}</textarea></label></div>
    ${target ? "" : `<label class="fld"><span>Output</span><select id="t">${TARGETS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>`}
    <div class="pane-h"><b>Code</b><button class="btn sm" id="cp">Copy</button></div><pre class="mono" id="o"></pre></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const run = () => {
    const r = { method: $("#m").value, url: $("#u").value.trim(), headers: $("#h").value.split("\n").map((l) => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : null; }).filter(Boolean), body: ["GET", "HEAD"].includes($("#m").value) ? "" : $("#b").value, form: [] };
    store.set("httpform", { method: r.method, url: r.url, headers: $("#h").value, body: $("#b").value });
    $("#o").textContent = GEN[target || $("#t").value](r);
  };
  el.addEventListener("input", debounce(run, 80));
  el.addEventListener("change", run);
  $("#cp").onclick = () => copy($("#o").textContent);
  run();
}

function curlConverter(root) {
  const el = html(`<div><label class="fld wide"><span>cURL command (from DevTools: right-click a request → Copy as cURL)</span><textarea id="c" rows="7" class="mono" spellcheck="false">${esc(store.get("in:curl", SAMPLE_CURL))}</textarea></label>
    <div class="ctrls"><label class="fld"><span>Convert to</span><select id="t">${TARGETS.filter(([k]) => k !== "curl").map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div>
    <p class="status" id="st" role="status"></p><div class="pane-h"><b>Code</b><button class="btn sm" id="cp">Copy</button></div><pre class="mono" id="o"></pre></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const run = () => {
    store.set("in:curl", $("#c").value);
    try { const r = parseCurl($("#c").value); $("#o").textContent = GEN[$("#t").value](r); $("#st").className = "status ok"; $("#st").textContent = `✓ ${r.method} ${r.url} · ${r.headers.length} header${r.headers.length === 1 ? "" : "s"}${r.body ? " · body" : ""}`; }
    catch (e) { $("#o").textContent = ""; $("#st").className = "status bad"; $("#st").textContent = "✗ " + e.message; }
  };
  el.addEventListener("input", debounce(run, 100));
  el.addEventListener("change", run);
  $("#cp").onclick = () => copy($("#o").textContent);
  run();
}

export const IMPLEMENTED = ["curl-converter", "curl-generator", "fetch-code-generator", "axios-code-generator", "httpie-command-generator"];
export default function mount(root, { tool }) {
  if (tool.id === "curl-converter") return curlConverter(root);
  requestForm(root, { "curl-generator": "curl", "fetch-code-generator": "fetch", "axios-code-generator": "axios", "httpie-command-generator": "httpie" }[tool.id]);
}
