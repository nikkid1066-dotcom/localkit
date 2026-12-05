// Lorem Ipsum, Find & Replace, Fancy Text Generator, URL Parser / Query String Parser.
import { html, esc, copy, controls, ioPanes, debounce, store } from "../ui.js";
import { FANCY_STYLES } from "./transform.js";

const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum".split(" ");
const r = (n) => Math.floor(Math.random() * n);
const sentence = () => { const n = 6 + r(10); const w = Array.from({ length: n }, () => LOREM[r(LOREM.length)]); w[0] = w[0][0].toUpperCase() + w[0].slice(1); if (n > 9) w[4] += ","; return w.join(" ") + "."; };
const para = () => Array.from({ length: 3 + r(4) }, sentence).join(" ");

function lorem(root) {
  const ctl = controls(root, [{ id: "n", label: "Amount", type: "number", value: 3, min: 1, max: 200 }, { id: "u", label: "Unit", type: "select", value: "p", options: [["p", "Paragraphs"], ["s", "Sentences"], ["w", "Words"]] }, { id: "classic", label: "Start with “Lorem ipsum…”", type: "checkbox", value: true }, { id: "html", label: "Wrap in <p>", type: "checkbox" }]);
  const io = ioPanes(root, { inLabel: "Options", outLabel: "Placeholder text" });
  io.el.querySelector(".pane").remove();
  io.el.classList.add("one");
  const run = () => {
    const n = Math.max(1, Math.min(200, ctl.val("n")));
    let out;
    if (ctl.val("u") === "w") out = [Array.from({ length: n }, () => LOREM[r(LOREM.length)]).join(" ")];
    else if (ctl.val("u") === "s") out = [Array.from({ length: n }, sentence).join(" ")];
    else out = Array.from({ length: n }, para);
    if (ctl.val("classic")) out[0] = "Lorem ipsum dolor sit amet, " + out[0].charAt(0).toLowerCase() + out[0].slice(1);
    io.output.value = ctl.val("html") ? out.map((p) => `<p>${p}</p>`).join("\n") : out.join("\n\n");
    io.stats.textContent = `${io.output.value.split(/\s+/).length} words`;
  };
  const b = html(`<button class="btn primary">Generate new text</button>`);
  b.onclick = run;
  ctl.el.appendChild(b);
  root.addEventListener("change", run);
  run();
}

function findReplace(root) {
  const s = store.get("fr", { f: "colour", r: "color" });
  const ctl = controls(root, [{ id: "f", label: "Find", value: s.f }, { id: "r", label: "Replace with", value: s.r }, { id: "rx", label: "Regex", type: "checkbox" }, { id: "ci", label: "Ignore case", type: "checkbox", value: true }, { id: "ww", label: "Whole words", type: "checkbox" }]);
  const io = ioPanes(root, { key: "fr", sample: "Pick a colour. The Colour Picker shows every colour value.\nColourful UIs need colour contrast checks." });
  const run = () => {
    const f = ctl.val("f");
    store.set("fr", { f, r: ctl.val("r") });
    if (!f) { io.output.value = io.input.value; io.stats.textContent = ""; return; }
    try {
      let pat = ctl.val("rx") ? f : f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (ctl.val("ww")) pat = `\\b(?:${pat})\\b`;
      const re = new RegExp(pat, "g" + (ctl.val("ci") ? "i" : "") + "u");
      const n = (io.input.value.match(re) || []).length;
      io.output.value = io.input.value.replace(re, ctl.val("rx") ? ctl.val("r") : () => ctl.val("r"));
      io.stats.textContent = `${n} replacement${n === 1 ? "" : "s"}`;
    } catch (e) { io.stats.textContent = "⚠ " + e.message; }
  };
  root.addEventListener("input", debounce(run, 80));
  root.addEventListener("change", run);
  run();
}

function fancy(root) {
  const inp = html(`<label class="fld wide"><span>Your text</span><input id="ft" value="${esc(store.get("in:fancy", "LOCALKIT tools"))}"></label>`);
  root.appendChild(inp);
  const list = html(`<div class="fancy" aria-live="polite"></div>`);
  root.appendChild(list);
  const names = { bold: "Bold", italic: "Italic", boldItalic: "Bold italic", script: "Script", boldScript: "Bold script", fraktur: "Fraktur", doubleStruck: "Double-struck", monospace: "Monospace", sans: "Sans", sansBold: "Sans bold", bubble: "Circled", squared: "Squared", fullwidth: "Full width", smallCaps: "Small caps", strike: "Strikethrough", underline: "Underline", upsideDown: "Upside down" };
  const run = () => {
    const t = inp.querySelector("input").value;
    store.set("in:fancy", t);
    list.innerHTML = Object.entries(names).map(([k, n]) => { const v = FANCY_STYLES[k](t); return `<button class="fx" data-copy="${esc(v)}"><small>${n}</small><span>${esc(v)}</span></button>`; }).join("");
  };
  list.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  inp.addEventListener("input", run);
  run();
}

function urlParser(root, qsOnly) {
  const el = html(`<div><label class="fld wide"><span>URL</span><input id="u" class="mono" spellcheck="false" value="${esc(store.get("in:url", "https://user:pw@shop.example.com:8443/products/view?id=42&tags=a%20b&tags=c&utm_source=mail#reviews"))}"></label><div id="o" aria-live="polite"></div></div>`);
  root.appendChild(el);
  const run = () => {
    const v = el.querySelector("#u").value.trim();
    store.set("in:url", v);
    const o = el.querySelector("#o");
    let u;
    try { u = new URL(v.includes("://") || v.startsWith("?") ? (v.startsWith("?") ? "https://x.invalid/" + v : v) : "https://" + v); }
    catch { o.innerHTML = `<p class="status bad">✗ Not a valid URL</p>`; return; }
    const parts = qsOnly ? [] : [["Protocol", u.protocol], ["Username", u.username], ["Password", u.password ? "•".repeat(u.password.length) : ""], ["Host", u.hostname], ["Port", u.port || "(default)"], ["Path", decodeURIComponent(u.pathname)], ["Query", u.search], ["Fragment", u.hash], ["Origin", u.origin]];
    const params = [...u.searchParams];
    o.innerHTML = (parts.length ? `<table class="kv">${parts.filter((p) => p[1]).map(([k, x]) => `<tr><th>${k}</th><td class="mono">${esc(x)}</td></tr>`).join("")}</table>` : "") +
      `<h3>${params.length} query parameter${params.length === 1 ? "" : "s"}</h3><div class="scroll"><table class="grid"><thead><tr><th>Key</th><th>Value (decoded)</th></tr></thead><tbody>${params.map(([k, x]) => `<tr><td class="mono">${esc(k)}</td><td class="mono">${esc(x)}</td></tr>`).join("")}</tbody></table></div>` +
      `<p><button class="btn sm" data-copy="${esc(JSON.stringify(Object.fromEntries(params.map(([k]) => [k, u.searchParams.getAll(k).length > 1 ? u.searchParams.getAll(k) : u.searchParams.get(k)])), null, 2))}">Copy parameters as JSON</button></p>`;
  };
  el.addEventListener("input", run);
  el.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  run();
}

export const IMPLEMENTED = ["lorem-ipsum", "find-and-replace", "fancy-text-generator", "url-parser", "query-string-parser"];

export default function mount(root, { tool }) {
  ({
    "lorem-ipsum": () => lorem(root),
    "find-and-replace": () => findReplace(root),
    "fancy-text-generator": () => fancy(root),
    "url-parser": () => urlParser(root, false),
    "query-string-parser": () => urlParser(root, true),
  })[tool.id]();
}
