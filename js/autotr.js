// Translates whatever the built-in dictionaries (js/i18n.js, js/i18n-cats.js, settings) don't cover: tool names,
// descriptions, category blurbs and the labels/buttons on tool screens. It uses the browser's own on-device
// Translator API (Chrome / Edge desktop), so no text ever leaves the device. Where that API is missing, the rest
// simply stays in English. Results are cached in localStorage ("lk:tr:<lang>") so pages are instant next time.
import { LANG, t } from "./i18n.js";
import { DICT } from "./i18n.js";
import { TR_UI, SUB_NAMES } from "./i18n-cats.js";

const KEY = `lk:tr:${LANG}`, NO_KEY = `lk:trno:${LANG}`, MAX_CACHE = 9000;
// never touch these (code, user input/output, the language menu, things marked with another language)
const SKIP = "script,style,noscript,code,pre,textarea,kbd,samp,var,svg,canvas,video,audio,iframe,input,[contenteditable],[translate=no],.notranslate,.pill.tech,#langmenu,#langbtn,.lk-trbar,.brand,#setpanel";
// inside a tool's own screen only interface text is translated, never results
const TOOL_UI = "label,button,legend,h1,h2,h3,h4,h5,h6,summary,option,optgroup,figcaption,.hint,.muted,.status,.note,.help,.lbl,.empty";
const ATTRS = ["placeholder", "title", "aria-label"];

let cache = {};
try { cache = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch {}
let translator = null;
const pending = new Map(); // English string -> Set of targets ({n: textNode} | {el, a})
const done = new WeakMap(); // node/element -> {attr or "text": translated value we wrote}
let saveTimer, running = false;

// strings that are already in the target language: any non-Latin letter, or a known dictionary string (es/fr)
const NON_LATIN = /(?![\p{Script=Latin}])\p{L}/u;
const KNOWN = [];
const known = (v) => { if (typeof v === "string") KNOWN.push(new RegExp("^" + v.replace(/<[^>]+>/g, "").replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\\?\{\w+\\?\}/g, "[\\s\\S]*?") + "$")); else if (v && typeof v === "object") Object.values(v).forEach(known); };
known(DICT); known(SUB_NAMES[LANG]);
const already = (s) => NON_LATIN.test(s) || KNOWN.some((r) => r.test(s));
const worth = (s) => s.length > 1 && !/^@/.test(s) && /[a-z]/.test(s) && !already(s) && s.length < 600 && /[A-Za-z]{2}/.test(s) && !/^(https?:|www\.|[\w.+-]+@[\w-]+\.)/.test(s) && !/^[\w-]+\.[a-z0-9]{2,5}$/i.test(s) && !/^[\w$]+\(|[{};=<>]{2}|^[#.]?[\w-]+:\s*[\w#]/.test(s);

function skipEl(el) {
  if (!el || el.closest(SKIP)) return true;
  const l = el.closest("[lang]");
  if (l && l !== document.documentElement) return true;
  // an <option> whose value is its own text is data (e.g. a CSV column name), not interface text
  if (el.tagName === "OPTION" && el.getAttribute("value") === el.textContent) return true;
  const root = el.closest("#toolroot");
  return !!root && !el.closest(TOOL_UI);
}

function queue(src, target) {
  const hit = cache[src];
  if (hit !== undefined) return apply(target, src, hit);
  if (!translator) return; // no model: leave English
  if (!pending.has(src)) pending.set(src, new Set());
  pending.get(src).add(target);
  pump();
}

function apply(target, src, out) {
  if (target.n) {
    const n = target.n, raw = n.data, m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (m[2] !== src) return; // text changed since
    const v = m[1] + out + m[3];
    done.set(n, v);
    const o = n.parentElement;
    if (o?.tagName === "OPTION" && !o.hasAttribute("value")) o.setAttribute("value", o.value); // keep what the tool reads
    if (raw !== v) n.data = v;
  } else {
    const { el, a } = target;
    if (el.getAttribute(a)?.trim() !== src) return;
    const rec = done.get(el) || {};
    rec[a] = out; done.set(el, rec);
    el.setAttribute(a, out);
  }
}

function scanText(n) {
  const raw = n.data;
  if (done.get(n) === raw) return; // we wrote it
  const s = raw.trim();
  if (!worth(s) || skipEl(n.parentElement)) return;
  queue(s, { n });
}
function scanAttrs(el) {
  if (skipEl(el)) return;
  const rec = done.get(el);
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || rec?.[a] === v) continue;
    const s = v.trim();
    if (worth(s)) queue(s, { el, a });
  }
}
function scan(root) {
  if (root.nodeType === 3) return scanText(root);
  if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (x) => (x.nodeType === 1 && x.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  if (root.hasAttribute?.("title") || root.hasAttribute?.("placeholder") || root.hasAttribute?.("aria-label")) scanAttrs(root);
  for (let x = w.nextNode(); x; x = w.nextNode()) x.nodeType === 3 ? scanText(x) : (x.hasAttribute("title") || x.hasAttribute("placeholder") || x.hasAttribute("aria-label")) && scanAttrs(x);
}

async function pump() {
  if (running || !translator) return;
  running = true;
  try {
    while (pending.size) {
      const [src, targets] = pending.entries().next().value;
      pending.delete(src);
      const live = [...targets].filter((x) => (x.n ? x.n.isConnected : x.el.isConnected));
      if (!live.length) continue; // user moved on; translate the current page first
      let out;
      try { out = (await translator.translate(src)).trim(); } catch { continue; }
      if (!out) continue;
      if (!/\d/.test(src)) { cache[src] = out; save(); } // numbers change; don't fill the cache with them
      for (const x of live) apply(x, src, out);
    }
  } finally { running = false; }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE) for (const k of keys.slice(0, keys.length - MAX_CACHE)) delete cache[k];
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {}
  }, 800);
}

function observe() {
  scan(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") scanText(m.target);
      else if (m.type === "attributes") scanAttrs(m.target);
      else for (const n of m.addedNodes) scan(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

function bar(avail) {
  const ui = TR_UI[LANG];
  if (!ui) return;
  try { if (localStorage.getItem(NO_KEY)) return; } catch {}
  const el = document.createElement("div");
  el.className = "lk-trbar";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", t("language"));
  el.innerHTML = `<p></p><div class="lk-trbar-a"><button type="button" class="btn primary" data-go></button><button type="button" class="btn ghost" data-no></button></div>`;
  el.querySelector("p").textContent = ui.offer;
  el.querySelector("[data-go]").textContent = ui.go;
  el.querySelector("[data-no]").textContent = ui.no;
  document.body.appendChild(el);
  el.querySelector("[data-no]").onclick = () => { try { localStorage.setItem(NO_KEY, "1"); } catch {} el.remove(); };
  el.querySelector("[data-go]").onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = ui.busy.replace("{p}", "0");
    try {
      translator = await self.Translator.create({
        sourceLanguage: "en", targetLanguage: LANG,
        monitor(m) { m.addEventListener("downloadprogress", (ev) => { b.textContent = ui.busy.replace("{p}", Math.round((ev.loaded || 0) * 100)); }); },
      });
      el.remove();
      scan(document.body);
    } catch (err) {
      console.warn("On-device translation unavailable:", err);
      el.remove();
    }
  };
}

export async function startAutoTranslate() {
  if (LANG === "en") return;
  observe(); // cached translations apply right away, even before the model loads
  if (!("Translator" in self)) return;
  let avail = "unavailable";
  try { avail = await self.Translator.availability({ sourceLanguage: "en", targetLanguage: LANG }); } catch {}
  if (avail === "available") {
    try { translator = await self.Translator.create({ sourceLanguage: "en", targetLanguage: LANG }); scan(document.body); } catch {}
  } else if (avail === "downloadable" || avail === "downloading") bar(avail); // first download needs a click
}
