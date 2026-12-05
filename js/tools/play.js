// Code playgrounds: HTML/CSS/JS, CSS only, and JavaScript with a console.
// Code runs in a sandboxed iframe (allow-scripts only: no same-origin access, no storage of this site, no popups).
import { html, esc, copy, download, store, debounce } from "../ui.js";

export const IMPLEMENTED = ["html-css-js-playground", "css-playground", "javascript-playground"];

const SAMPLES = {
  html: `<main class="card">
  <h1>Hello, LOCALKIT</h1>
  <p>Edit the HTML, CSS and JavaScript. The preview updates as you type.</p>
  <button id="btn">Clicked 0 times</button>
</main>`,
  css: `body { font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0;
  background: linear-gradient(135deg, #4f46e5, #db2777); }
.card { background: #fff; padding: 32px 40px; border-radius: 20px; box-shadow: 0 20px 60px rgb(0 0 0 / .25); max-width: 420px; }
h1 { margin: 0 0 8px; }
button { font: inherit; padding: 10px 18px; border: 0; border-radius: 10px; background: #4f46e5; color: #fff; cursor: pointer; }
button:hover { background: #4338ca; }`,
  js: `let n = 0;
const btn = document.querySelector("#btn");
btn.addEventListener("click", () => {
  n++;
  btn.textContent = \`Clicked \${n} time\${n === 1 ? "" : "s"}\`;
  console.log("click", n);
});
console.log("Ready at", new Date().toLocaleTimeString());`,
  cssOnly: `/* Style the fixed demo page on the right. Try changing colors, grid, or the button. */
:root { --accent: #0ea5e9; --radius: 14px; }
body { font-family: system-ui, sans-serif; margin: 0; padding: 32px; background: #f8fafc; color: #0f172a; }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
nav a { margin-left: 16px; color: var(--accent); text-decoration: none; font-weight: 600; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; }
.card { background: #fff; border-radius: var(--radius); padding: 20px; box-shadow: 0 1px 3px rgb(0 0 0 / .08); transition: transform .2s; }
.card:hover { transform: translateY(-4px); }
.btn { display: inline-block; margin-top: 12px; padding: 8px 16px; background: var(--accent); color: #fff; border-radius: 999px; }`,
  jsOnly: `// Runs in a sandbox. console.log shows below; the last expression's value too.
const nums = Array.from({ length: 10 }, (_, i) => i + 1);
const squares = nums.map((n) => n * n);
console.log("squares:", squares);
console.table(nums.slice(0, 4).map((n) => ({ n, square: n * n, even: n % 2 === 0 })));

async function slow() {
  await new Promise((r) => setTimeout(r, 300));
  return "done after 300 ms";
}
slow().then(console.info);

const sum = squares.reduce((a, b) => a + b, 0);
sum;`,
};
const CSS_FIXTURE = `<header><h2>Brand</h2><nav><a href="#">Home</a><a href="#">Pricing</a><a href="#">Docs</a></nav></header>
<section class="grid">${["Fast", "Private", "Offline", "Free"].map((t) => `<article class="card"><h3>${t}</h3><p>Some text for the ${t.toLowerCase()} card so you can see type and spacing.</p><a class="btn" href="#">Learn more</a></article>`).join("")}</section>
<p><button>Button</button> <input placeholder="Input"> <label><input type="checkbox" checked> Checkbox</label></p>`;

// Injected first into the sandboxed page: forwards console output and errors to the parent.
const BRIDGE = `<script>(()=>{const send=(level,args)=>{try{parent.postMessage({__lk:1,level,args:args.map(fmt)},"*")}catch(e){}};
const fmt=(v,d=0)=>{if(v instanceof Error)return v.name+": "+v.message;if(typeof v==="string")return v;if(typeof v==="function")return "ƒ "+(v.name||"anonymous")+"()";if(v===undefined)return "undefined";if(v instanceof Element)return "<"+v.tagName.toLowerCase()+(v.id?"#"+v.id:"")+">";try{return JSON.stringify(v,(k,x)=>typeof x==="bigint"?x+"n":x instanceof Map?Object.fromEntries(x):x instanceof Set?[...x]:x,d?0:2)}catch(e){return String(v)}};
for(const l of ["log","info","warn","error","debug"]){const o=console[l];console[l]=(...a)=>{send(l,a);o.apply(console,a)}}
console.table=(rows)=>{send("table",[rows])};console.clear=()=>send("clear",[]);
addEventListener("error",e=>send("error",[(e.message||"Error")+(e.lineno?" (line "+e.lineno+")":"")]));
addEventListener("unhandledrejection",e=>send("error",["Unhandled promise rejection: "+fmt(e.reason)]));})();<\/script>`;

export default function mount(root, { tool }) {
  const id = tool.id, mode = id === "css-playground" ? "css" : id === "javascript-playground" ? "js" : "all";
  const tabs = mode === "all" ? ["html", "css", "js"] : mode === "css" ? ["css"] : ["js"];
  const key = "play:" + id;
  const def = mode === "all" ? { html: SAMPLES.html, css: SAMPLES.css, js: SAMPLES.js } : mode === "css" ? { css: SAMPLES.cssOnly, html: CSS_FIXTURE } : { js: SAMPLES.jsOnly };
  const code = { ...def, ...store.get(key, {}) };
  const el = html(`<div class="play play-${mode}">
    <div class="play-ed">
      <div class="play-tabs bar" role="tablist">${tabs.map((t, i) => `<button class="btn sm ${i ? "ghost" : ""}" role="tab" data-tab="${t}" aria-selected="${!i}">${t === "js" ? "JavaScript" : t.toUpperCase()}</button>`).join("")}${mode === "css" ? `<button class="btn sm ghost" data-tab="html" role="tab" aria-selected="false">Demo HTML</button>` : ""}<span class="grow"></span>
        <label class="fld chk sm"><input type="checkbox" id="auto" ${store.get("play:auto", true) ? "checked" : ""}><span>Auto-run</span></label><button class="btn sm primary" id="run" title="Ctrl+Enter">Run ▶</button></div>
      <textarea id="ed" class="mono play-code" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Code editor"></textarea>
      <div class="bar"><button class="btn sm ghost" id="reset">Reset to sample</button><button class="btn sm ghost" id="cp">Copy</button><button class="btn sm ghost" id="dl">Download .html</button>${mode !== "js" ? '<button class="btn sm ghost" id="pop">Open in new tab</button>' : ""}</div>
    </div>
    <div class="play-right">
      ${mode === "js" ? "" : `<div class="play-prev"><iframe id="frame" title="Preview" sandbox="allow-scripts allow-modals allow-forms"></iframe></div>`}
      <div class="play-con"><div class="pane-h"><b>Console</b><span class="grow"></span><button class="btn sm ghost" id="clr">Clear</button></div><div id="out" class="play-log mono" aria-live="polite"></div></div>
      ${mode === "js" ? `<iframe id="frame" title="JavaScript sandbox" sandbox="allow-scripts" hidden></iframe>` : ""}
    </div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), ed = $("#ed"), frame = $("#frame"), log = $("#out");
  let tab = tabs[0], token = 0;
  ed.value = code[tab];
  const doc = () => {
    const js = code.js ?? "";
    const body = mode === "js" ? `<script>(async()=>{try{const __r=eval(${JSON.stringify(js + "\n//# sourceURL=playground.js")});const v=await __r;if(v!==undefined)console.info("→",v)}catch(e){console.error(e)}})();<\/script>`
      : `${code.html ?? ""}\n<script>${(js || "").replace(/<\/script/gi, "<\\/script")}\n<\/script>`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${BRIDGE}<style>${code.css ?? ""}</style></head><body>${body}</body></html>`;
  };
  const line = (level, text) => { const d = document.createElement("div"); d.className = "pl-" + level; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; };
  const table = (rows) => { if (!Array.isArray(rows) && typeof rows === "string") { try { rows = JSON.parse(rows); } catch { return line("log", rows); } } const arr = Array.isArray(rows) ? rows : Object.values(rows || {}); const cols = [...new Set(arr.flatMap((r) => (r && typeof r === "object" ? Object.keys(r) : ["value"])))]; const t = document.createElement("div"); t.innerHTML = `<table class="kv grid small"><tr><th>(index)</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${arr.map((r, i) => `<tr><td>${i}</td>${cols.map((c) => `<td>${esc(String(r && typeof r === "object" ? r[c] ?? "" : r))}</td>`).join("")}</tr>`).join("")}</table>`; log.appendChild(t); };
  const onMsg = (e) => { if (e.source !== frame.contentWindow || !e.data?.__lk) return; const { level, args } = e.data; if (level === "clear") log.textContent = ""; else if (level === "table") table(args[0]); else line(level, args.join(" ")); };
  addEventListener("message", onMsg);
  const run = () => { token++; log.textContent = ""; frame.srcdoc = doc(); if (mode !== "all" || !code.js?.trim()) line("muted", mode === "js" ? "Running…" : "Rendered."); };
  const save = debounce(() => store.set(key, mode === "css" ? { css: code.css, html: code.html } : code), 400);
  const autoRun = debounce(() => $("#auto").checked && run(), 500);
  ed.addEventListener("input", () => { code[tab] = ed.value; save(); autoRun(); });
  ed.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); const s = ed.selectionStart; ed.setRangeText("  ", s, ed.selectionEnd, "end"); ed.dispatchEvent(new Event("input")); }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
  });
  el.querySelector(".play-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (!b) return; tab = b.dataset.tab; el.querySelectorAll("[data-tab]").forEach((x) => { x.classList.toggle("ghost", x !== b); x.setAttribute("aria-selected", x === b); }); ed.value = code[tab] ?? ""; ed.focus(); });
  $("#auto").onchange = () => store.set("play:auto", $("#auto").checked);
  $("#run").onclick = run;
  $("#clr").onclick = () => (log.textContent = "");
  $("#reset").onclick = () => { Object.assign(code, def); ed.value = code[tab]; store.set(key, {}); run(); };
  $("#cp").onclick = () => copy(ed.value);
  const fullDoc = () => mode === "js" ? `<!doctype html><html><head><meta charset="utf-8"><title>Playground</title></head><body><script>\n${code.js}\n<\/script></body></html>` : `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Playground</title>\n<style>\n${code.css ?? ""}\n</style>\n</head>\n<body>\n${code.html ?? ""}\n<script>\n${code.js ?? ""}\n<\/script>\n</body>\n</html>\n`;
  $("#dl").onclick = () => download(fullDoc(), mode === "js" ? "script.html" : "index.html", "text/html");
  $("#pop") && ($("#pop").onclick = () => { const u = URL.createObjectURL(new Blob([fullDoc()], { type: "text/html" })); window.open(u, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(u), 60000); });
  run();
  return () => removeEventListener("message", onMsg);
}
