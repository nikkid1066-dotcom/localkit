// Calculator workbench: one engine for ~90 calculators, converters, clocks and random tools.
// Definitions live in js/lib/calc-defs.js (money, business, math, dates, health) and js/lib/calc-defs2.js
// (units, CSS units, clocks, time zones, random). Inputs recalculate live and are remembered per tool.
import { html, esc, copy, download, toast, store, tiles } from "../ui.js";
import { CALCS } from "../lib/calc-defs.js";
import { CALCS2, localZone } from "../lib/calc-defs2.js";
import { CALCS3 } from "../lib/design-defs.js";
import { CALCS4 } from "../lib/calc-defs3.js";
import { CALCS5 } from "../lib/calc-defs4.js";
import { CALCS6 } from "../lib/calc-defs5.js";
import { CALCS7 } from "../lib/calc-defs6.js";
import { CALCS8 } from "../lib/design-defs2.js";
import { CALCS9 } from "../lib/gen-defs.js";
import { renderChart } from "../lib/data-chart.js";

const ALL = { ...CALCS, ...CALCS2, ...CALCS3, ...CALCS4, ...CALCS5, ...CALCS6, ...CALCS7, ...CALCS8, ...CALCS9 };
export const IMPLEMENTED = Object.keys(ALL);

// ---------- currency ----------
const CURRENCIES = ["USD", "EUR", "GBP", "INR", "JPY", "CNY", "CAD", "AUD", "NZD", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "TRY", "AED", "SAR", "ILS", "SGD", "HKD", "KRW", "MYR", "IDR", "PHP", "THB", "VND", "PKR", "BDT", "LKR", "NPR", "NGN", "KES", "GHS", "ZAR", "EGP", "MAD", "BRL", "MXN", "ARS", "CLP", "COP", "PEN"];
const REGION_CCY = { US: "USD", GB: "GBP", IN: "INR", JP: "JPY", CN: "CNY", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", TR: "TRY", AE: "AED", SA: "SAR", IL: "ILS", SG: "SGD", HK: "HKD", KR: "KRW", MY: "MYR", ID: "IDR", PH: "PHP", TH: "THB", VN: "VND", PK: "PKR", BD: "BDT", LK: "LKR", NP: "NPR", NG: "NGN", KE: "KES", GH: "GHS", ZA: "ZAR", EG: "EGP", MA: "MAD", BR: "BRL", MX: "MXN", AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN" };
const EURO = new Set(["AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES"]);
export function defaultCurrency() {
  const saved = store.get("calc:ccy", null); if (saved) return saved;
  const langs = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const l of langs) { const r = (l.split("-")[1] || "").toUpperCase(); if (EURO.has(r)) return "EUR"; if (REGION_CCY[r]) return REGION_CCY[r]; }
  return "USD";
}
const symbolOf = (c) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: c, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value || c; } catch { return c; } };
const ccyName = (c) => { try { return new Intl.DisplayNames(undefined, { type: "currency" }).of(c); } catch { return c; } };

// ---------- defaults that are relative to today ----------
const pad = (n) => String(n).padStart(2, "0");
const isoD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoDT = (d) => `${isoD(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
function resolveDefault(f) {
  const v = f.value;
  if (f.type === "date") { if (v === "today") return isoD(new Date()); const m = /^([+-]\d+)$/.exec(v); if (m) { const d = new Date(); d.setDate(d.getDate() + +m[1]); return isoD(d); } return v; }
  if (f.type === "datetime-local") {
    if (v === "now") return isoDT(new Date());
    if (v === "newyear") return `${new Date().getFullYear() + 1}-01-01T00:00`;
    const m = /^([+-]\d+)([dhm])$/.exec(v); if (m) { const d = new Date(); const k = +m[1]; if (m[2] === "d") d.setDate(d.getDate() + k); else if (m[2] === "h") d.setHours(d.getHours() + k); else d.setMinutes(d.getMinutes() + k); return isoDT(d); }
    return v;
  }
  return v;
}

// ---------- helpers given to calc() ----------
function helpers(ccy) {
  let nf; try { nf = new Intl.NumberFormat(undefined, { style: "currency", currency: ccy }); } catch { nf = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }); }
  const num = (x, d = 6) => (x == null || !isFinite(x) ? "—" : Number(x).toLocaleString(undefined, { maximumFractionDigits: d }));
  return { cur: ccy, money: (x) => (x == null || !isFinite(x) ? "—" : nf.format(Object.is(x, -0) ? 0 : x)), num, pct: (x, d = 2) => (x == null || !isFinite(x) ? "—" : num(x, d) + "%") };
}
const csvCell = (s) => { s = String(s ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const stripTags = (s) => String(s ?? "").replace(/<[^>]*>/g, "");

// ---------- the workbench ----------
export default function mount(root, { tool }) {
  const D = ALL[tool.id]; if (!D) { root.textContent = "Not available."; return; }
  const key = "calc:" + tool.id;
  let saved = store.get(key, {}) || {};
  const el = html(`<div class="calcw"><form class="c-form" autocomplete="off" onsubmit="return false"></form><div class="c-bar bar"></div><p class="status" role="status" id="cw-st"></p><div class="c-res" aria-live="polite"></div></div>`);
  root.appendChild(el);
  const form = el.querySelector(".c-form"), bar = el.querySelector(".c-bar"), res = el.querySelector(".c-res"), st = el.querySelector("#cw-st");
  const fid = (id) => "f-" + id;
  const get = (id) => form.querySelector("#" + CSS.escape(fid(id)));

  // currency
  let ccy = defaultCurrency();
  const needsMoney = D.money || D.fields.some((f) => f.money);
  if (needsMoney) {
    form.insertAdjacentHTML("beforeend", `<label class="fld c-ccy"><span>Currency</span><select id="cw-ccy">${[...new Set([ccy, ...CURRENCIES])].map((c) => `<option value="${c}" ${c === ccy ? "selected" : ""}>${c} · ${esc(ccyName(c))}</option>`).join("")}</select></label>`);
    el.querySelector("#cw-ccy").onchange = (e) => { ccy = e.target.value; store.set("calc:ccy", ccy); form.querySelectorAll(".c-sym").forEach((s) => (s.textContent = symbolOf(ccy))); run(); };
  }

  // fields
  const init = (f) => (saved[f.id] !== undefined ? saved[f.id] : resolveDefault(f));
  for (const f of D.fields) {
    const val = init(f), id = fid(f.id);
    let inner;
    if (f.type === "select") inner = `<select id="${id}" data-f="${f.id}">${(f.opts ? [] : f.options).map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(l)}</option>`; }).join("")}</select>`;
    else if (f.type === "checkbox") inner = `<input type="checkbox" id="${id}" data-f="${f.id}" ${val ? "checked" : ""}>`;
    else if (f.type === "color") inner = `<input type="color" id="${id}" data-f="${f.id}" value="${esc(val)}">`;
    else if (f.type === "range") inner = `<span class="c-range"><input type="range" id="${id}" data-f="${f.id}" min="${f.min}" max="${f.max}" step="${f.step ?? 1}" value="${esc(val)}"><output>${esc(val)}</output></span>`;
    else if (f.type === "textarea") inner = `<textarea id="${id}" data-f="${f.id}" rows="${f.rows || Math.min(8, Math.max(3, String(val).split("\n").length))}" spellcheck="false">${esc(val)}</textarea>`;
    else {
      const t = f.type === "number" ? "text" : f.type; // numbers as text + inputmode so "1,500" and "1e6" work
      inner = `<input type="${t}" id="${id}" data-f="${f.id}" value="${esc(val ?? "")}" ${f.type === "number" ? `inputmode="decimal"` : ""} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ""}>`;
      if (f.money) inner = `<span class="c-affix"><span class="c-sym">${esc(symbolOf(ccy))}</span>${inner}</span>`;
      else if (f.suffix) inner = `<span class="c-affix suf">${inner}<span class="c-suf">${esc(f.suffix)}</span></span>`;
    }
    const wide = f.type === "textarea" ? " wide" : "";
    form.insertAdjacentHTML("beforeend", f.type === "checkbox"
      ? `<label class="fld chk" data-wrap="${f.id}">${inner}<span>${esc(f.label)}</span></label>`
      : `<label class="fld${wide}" data-wrap="${f.id}"><span>${esc(f.label)}</span>${inner}${f.hint ? `<small class="muted">${esc(f.hint)}</small>` : ""}</label>`);
    if (f.list === "zones") {
      let zs = []; try { zs = Intl.supportedValuesOf("timeZone"); } catch {}
      form.insertAdjacentHTML("beforeend", `<div class="fld c-addzone" data-wrap="${f.id}"><span>Add a time zone</span><span class="c-affix"><input id="cw-addz" list="cw-zones" placeholder="Type a city, e.g. Paris"><button type="button" class="btn sm" id="cw-addzb">Add</button></span><datalist id="cw-zones">${zs.map((z) => `<option value="${z}">${z.replace(/_/g, " ")}</option>`).join("")}</datalist></div>`);
      const add = () => { const inp = el.querySelector("#cw-addz"); let z = inp.value.trim(); if (!z) return; const hit = zs.find((x) => x.toLowerCase() === z.toLowerCase()) || zs.find((x) => x.toLowerCase().split("/").pop().replace(/_/g, " ") === z.toLowerCase()) || zs.find((x) => x.toLowerCase().includes(z.toLowerCase().replace(/ /g, "_"))); if (!hit) return toast("No time zone matches " + z); const ta = get(f.id); ta.value = (ta.value.trim() ? ta.value.trim() + "\n" : "") + hit; inp.value = ""; run(); };
      el.querySelector("#cw-addzb").onclick = add; el.querySelector("#cw-addz").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
    }
  }

  // value reader: numbers tolerate thousands separators and spaces
  const v = (id) => {
    const f = D.fields.find((x) => x.id === id), c = get(id);
    if (!f || !c) return undefined;
    if (f.type === "checkbox") return c.checked;
    if (f.type === "range") return Number(c.value);
    if (f.type === "number") { const s = c.value.trim().replace(/[\s,_]/g, "").replace(/^[^\d.+-]+/, ""); return s === "" ? 0 : Number(s); }
    return c.value;
  };

  // selects whose options depend on other fields
  const optSig = {};
  function refreshOpts() {
    for (const f of D.fields.filter((x) => x.opts)) {
      const opts = f.opts(v).map((o) => (Array.isArray(o) ? o : [o, o])), sig = opts.length + ":" + opts[0]?.[0] + ":" + opts.at(-1)?.[0];
      if (optSig[f.id] === sig) continue;
      const c = get(f.id), cur = optSig[f.id] === undefined ? init(f) : c.value;
      c.innerHTML = opts.map(([a, b]) => `<option value="${esc(a)}">${esc(b)}</option>`).join("");
      c.value = opts.some(([a]) => String(a) === String(cur)) ? cur : (f.pick?.(v) ?? opts[0]?.[0] ?? "");
      optSig[f.id] = sig;
    }
  }
  function applyShow() {
    if (!D.show) return; const vis = new Set(D.show(v));
    for (const id of D.hideIds || []) form.querySelectorAll(`[data-wrap="${CSS.escape(id)}"]`).forEach((w) => (w.hidden = !vis.has(id)));
  }

  // buttons
  if (D.swap) bar.insertAdjacentHTML("beforeend", `<button type="button" class="btn sm" id="cw-swap">Swap ⇄</button>`);
  if (D.again) bar.insertAdjacentHTML("beforeend", `<button type="button" class="btn primary" id="cw-again">${esc(D.again)}</button>`);
  bar.insertAdjacentHTML("beforeend", `<button type="button" class="btn sm ghost" id="cw-reset">Reset</button>`);
  el.querySelector("#cw-swap")?.addEventListener("click", () => { const [a, b] = D.swap.map(get); [a.value, b.value] = [b.value, a.value]; run(); });
  el.querySelector("#cw-again")?.addEventListener("click", () => run());
  el.querySelector("#cw-reset").onclick = () => { saved = {}; store.set(key, {}); for (const k of Object.keys(optSig)) delete optSig[k]; for (const f of D.fields) { const c = get(f.id), val = resolveDefault(f); if (f.type === "checkbox") c.checked = !!val; else if (!f.opts) c.value = val ?? ""; } run(); };

  // run
  let chart = null, lastText = "";
  function save() { const o = {}; for (const f of D.fields) { const c = get(f.id); o[f.id] = f.type === "checkbox" ? c.checked : c.value; } store.set(key, o); }
  function run(fromTick = false) {
    if (!fromTick) { refreshOpts(); applyShow(); save(); }
    let r;
    try { r = D.calc(v, helpers(ccy)); }
    catch (e) { st.className = "status bad"; st.textContent = "✗ " + (e.message || e); res.classList.add("stale"); return; }
    st.className = "status"; st.textContent = "";
    res.classList.remove("stale");
    render(r, fromTick);
  }
  function render(r, fromTick) {
    const mainText = r.copyText ?? stripTags(r.main);
    lastText = mainText;
    const parts = [];
    const hasMain = r.main != null && r.main !== "";
    if (hasMain) parts.push(`<div class="c-head"><div><div id="out" class="c-main${r.bigText ? " long" : ""}">${esc(r.main)}</div>${r.sub ? `<div class="c-sub">${esc(r.sub)}</div>` : ""}</div><button type="button" class="btn sm" data-act="copy">Copy</button></div>`);
    if (r.warn) parts.push(`<p class="status warnc">⚠ ${esc(r.warn)}</p>`);
    if (r.tiles?.length) parts.push(tiles(r.tiles.map(([l, x]) => [l, String(x)])));
    if (r.html) parts.push(`<div class="c-html"${!hasMain && !r.code ? ' id="out"' : ""}>${r.html}</div>`);
    if (r.code) parts.push(`<div class="c-code"><div class="bar"><b class="c-th">${esc(r.code.label || "Code")}</b><button type="button" class="btn sm primary" data-act="copycode">Copy</button><button type="button" class="btn sm ghost" data-act="dlcode">Download</button></div><pre${hasMain ? "" : ' id="out"'}>${esc(r.code.text)}</pre></div>`);
    if (r.rows?.length) parts.push(`<table class="kv c-rows">${r.rows.map(([k, x]) => `<tr><th>${esc(k)}</th><td>${esc(String(x))}</td>${r.copyRows ? `<td class="c-cp"><button type="button" class="btn ghost sm" data-copy="${esc(String(x))}">Copy</button></td>` : ""}</tr>`).join("")}</table>`);
    if (r.chart) parts.push(`<div class="c-chart"></div><div class="bar"><button type="button" class="btn sm ghost" data-act="png">Download chart (PNG)</button></div>`);
    if (r.table?.rows?.length) parts.push(`<div class="c-tablewrap"><div class="bar"><b class="c-th">${esc(r.table.title || "Breakdown")}</b><button type="button" class="btn sm ghost" data-act="csv">Download CSV</button><button type="button" class="btn sm ghost" data-act="copytable">Copy table</button></div><div class="dtable-wrap"><table class="dtable"><thead><tr>${r.table.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${r.table.rows.map((row) => `<tr>${row.map((c) => `<td>${esc(String(c ?? ""))}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`);
    if (r.note) parts.push(`<p class="muted c-note">${esc(r.note)}</p>`);
    // live tools: only update the moving parts so buttons and focus stay put
    if (fromTick && res.dataset.shape === shapeOf(r)) {
      const o = res.querySelector(".c-main"); if (o) o.textContent = r.main ?? "";
      const sub = res.querySelector(".c-sub"); if (sub) sub.textContent = r.sub ?? "";
      const h = res.querySelector(".c-html"); if (h) h.innerHTML = r.html;
      const t = res.querySelector(".tiles"); if (t) t.outerHTML = tiles(r.tiles.map(([l, x]) => [l, String(x)]));
      res._r = r; return;
    }
    res.innerHTML = parts.join(""); res.dataset.shape = shapeOf(r); res._r = r;
    if (r.chart) requestAnimationFrame(() => { const box = res.querySelector(".c-chart"); if (box) chart = renderChart(box, r.chart); });
  }
  const shapeOf = (r) => [r.main != null, !!r.code, !!r.sub, !!r.html, r.tiles?.length || 0, !!r.warn, r.table?.rows?.length || 0].join();

  res.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-copy]"); if (!b) return; const r = res._r;
    if (b.dataset.copy != null) return copy(b.dataset.copy);
    const act = b.dataset.act;
    if (act === "copy") copy(lastText);
    if (act === "copycode") copy(r.code.text);
    if (act === "dlcode") download(r.code.text, r.code.name || tool.id + ".txt", /\.css$/.test(r.code.name) ? "text/css" : /\.json$/.test(r.code.name) ? "application/json" : "text/plain");
    if (act === "csv") download([r.table.headers, ...r.table.rows].map((row) => row.map(csvCell).join(",")).join("\n"), tool.id + ".csv", "text/csv");
    if (act === "copytable") copy([r.table.headers, ...r.table.rows].map((row) => row.join("\t")).join("\n"));
    if (act === "png" && chart) download(await chart.png(), tool.id + "-chart.png", "image/png");
  });

  let t; const later = () => { clearTimeout(t); t = setTimeout(() => run(), 120); };
  form.addEventListener("input", (e) => { if (e.target.type === "range") e.target.nextElementSibling.textContent = e.target.value; later(); });
  form.addEventListener("change", () => run());
  run();

  let timer = null;
  if (D.tick) timer = setInterval(() => { if (!document.hidden) run(true); }, D.tick);
  return () => { clearInterval(timer); clearTimeout(t); };
}

export { localZone };
