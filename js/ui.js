// Shared UI helpers that every tool module can use.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Escape text for safe use inside an HTML string. */
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Build an element from an HTML string (trusted, static markup only). */
export function html(str) {
  const t = document.createElement("template");
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}

export function debounce(fn, ms = 120) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

let toastTimer;
export function toast(msg) {
  let el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), 1800);
}

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard");
  } catch {
    // Fallback for sandboxed frames that refuse the async clipboard.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    ta.remove();
    toast(ok ? "Copied to clipboard" : "Copy was blocked here. Select the text and copy it.");
  }
}

/** Save a Blob or string as a file. Downloads can be blocked inside embedded previews. */
/** Save a file. Inside the Claude preview, downloads go through its save prompt; elsewhere a normal browser download. */
let dlCap;
export async function download(data, filename, type = "text/plain") {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (typeof window.claude?.use === "function") {
    dlCap ??= window.claude.use("downloads").catch(() => null);
    const cap = await dlCap;
    if (cap) {
      try { await cap.save({ filename, data: blob }); toast("Saved " + filename); return true; }
      catch (e) {
        const code = e?.code;
        if (code === "declined") { toast("Download cancelled"); return false; }
        if (code === "rate_limited") { toast("A save prompt is already open"); return false; }
        if (code === "rejected_extension" || code === "extension_not_enabled") { toast("This file type can't be saved here"); return false; }
        if (code === "host_unavailable") { toast("This app can't save files. Open the page in a browser."); return false; }
        // anything else: fall through to a normal download
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

/** Remember a value per tool in localStorage (fails quietly when storage is unavailable). */
export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem("lk:" + key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("lk:" + key, JSON.stringify(value)); } catch {}
  },
};

export const bytes = (n) => {
  if (n < 1024) return n + " B";
  const u = ["KB", "MB", "GB"];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return n.toFixed(n < 10 ? 2 : 1) + " " + u[i];
};

export const utf8 = (s) => new TextEncoder().encode(s);

/**
 * Standard two-pane layout: input textarea, output textarea, toolbar.
 * Returns { input, output, bar, stats, set(text), el }.
 */
export function ioPanes(root, { inLabel = "Input", outLabel = "Output", placeholder = "Type or paste text…", sample = "", key, readonlyOut = true } = {}) {
  const el = html(`
    <div class="io">
      <div class="pane">
        <div class="pane-h"><label for="in">${esc(inLabel)}</label>
          <span class="pane-a"><button class="btn ghost sm" data-a="sample">Sample</button><button class="btn ghost sm" data-a="clear">Clear</button></span></div>
        <textarea id="in" spellcheck="false" placeholder="${esc(placeholder)}"></textarea>
      </div>
      <div class="pane">
        <div class="pane-h"><label for="out">${esc(outLabel)}</label>
          <span class="pane-a"><span class="stats" aria-live="polite"></span><button class="btn sm" data-a="copy">Copy</button><button class="btn ghost sm" data-a="dl">Download</button></span></div>
        <textarea id="out" spellcheck="false" ${readonlyOut ? "readonly" : ""}></textarea>
      </div>
    </div>`);
  root.appendChild(el);
  const input = $("#in", el), output = $("#out", el), stats = $(".stats", el);
  if (key) input.value = store.get("in:" + key, sample);
  else input.value = sample;
  el.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (!a) return;
    if (a === "copy") copy(output.value);
    if (a === "dl") download(output.value, "localkit-output.txt");
    if (a === "clear") { input.value = ""; input.dispatchEvent(new Event("input")); input.focus(); }
    if (a === "sample") { input.value = sample; input.dispatchEvent(new Event("input")); }
  });
  if (key) input.addEventListener("input", debounce(() => store.set("in:" + key, input.value.slice(0, 200000)), 400));
  return { el, input, output, stats };
}

/** A row of labelled controls. Each field: {id,label,type,value,options,min,max,step} */
export function controls(root, fields) {
  const el = html(`<div class="ctrls"></div>`);
  for (const f of fields) {
    let inner;
    if (f.type === "select") {
      inner = `<select id="${f.id}">${f.options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(v)}" ${String(v) === String(f.value) ? "selected" : ""}>${esc(l)}</option>`;
      }).join("")}</select>`;
    } else if (f.type === "checkbox") {
      inner = `<input type="checkbox" id="${f.id}" ${f.value ? "checked" : ""}>`;
    } else {
      inner = `<input type="${f.type || "text"}" id="${f.id}" value="${esc(f.value ?? "")}" ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} ${f.step != null ? `step="${f.step}"` : ""} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ""}>`;
    }
    const cls = f.type === "checkbox" ? "fld chk" : "fld";
    el.insertAdjacentHTML("beforeend", f.type === "checkbox"
      ? `<label class="${cls}">${inner}<span>${esc(f.label)}</span></label>`
      : `<label class="${cls}"><span>${esc(f.label)}</span>${inner}</label>`);
  }
  root.appendChild(el);
  const val = (id) => {
    const i = $("#" + id, el);
    return i.type === "checkbox" ? i.checked : i.type === "number" ? Number(i.value) : i.value;
  };
  return { el, val };
}

/** A grid of big result tiles. items: [[label, value], …] */
export function tiles(items) {
  return `<div class="tiles">${items.map(([l, v]) => `<div class="tile"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div>`;
}

/** Drop zone + file input. onFiles(FileList) */
export function dropzone(root, { accept = "", multiple = false, label = "Drop a file here or choose one", onFiles }) {
  const el = html(`<label class="drop"><input type="file" ${multiple ? "multiple" : ""} accept="${esc(accept)}" hidden>
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span>${esc(label)}</span><small>Files never leave this device</small></label>`);
  root.appendChild(el);
  const inp = $("input", el);
  inp.addEventListener("change", () => inp.files.length && onFiles(inp.files));
  el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("over"); });
  el.addEventListener("dragleave", () => el.classList.remove("over"));
  el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("over"); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); });
  return el;
}

/** Load a classic (UMD) script once; resolves when it has run. Used for vendored libraries. */
const loaded = new Map();
export function loadScript(src) {
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = () => { loaded.delete(src); rej(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    }));
  }
  return loaded.get(src);
}

// Vendored libraries live in js/vendor (works offline). If a copy is missing, e.g. in a slim
// preview build, fall back to the same pinned version on jsDelivr.
const VENDOR = new URL("./vendor/", import.meta.url).href;
const CDN = {
  "js-yaml.mjs": "https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/dist/js-yaml.mjs",
  "marked.esm.js": "https://cdn.jsdelivr.net/npm/marked@15.0.12/lib/marked.esm.js",
  "purify.es.mjs": "https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.es.mjs",
  "turndown.es.js": "https://cdn.jsdelivr.net/npm/turndown@7.2.5/lib/turndown.browser.es.js",
  "sql-formatter.min.js": "https://cdn.jsdelivr.net/npm/sql-formatter@15.10.0/dist/sql-formatter.min.js",
  "pdf-lib.esm.min.js": "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js",
  "pdf.min.mjs": "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs",
  "pdf.worker.min.mjs": "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs",
  "fflate.mjs": "https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js",
  "qrcode.mjs": "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.mjs",
  "jsQR.js": "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js",
  "mammoth.browser.min.js": "https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js",
};
const vendorFrom = {}; // file -> base URL that worked (local or CDN)
export async function vendorImport(file) {
  try { const m = await import(VENDOR + file); vendorFrom[file] = "local"; return m; }
  catch (e) { if (!CDN[file]) throw e; vendorFrom[file] = "cdn"; return import(CDN[file]); }
}
/** URL for a companion file (e.g. a worker), from the same place its library loaded from. */
export const vendorUrl = (file, like) => (vendorFrom[like] === "cdn" && CDN[file] ? CDN[file] : VENDOR + file);
export async function vendorScript(file) {
  try { await loadScript(VENDOR + file); }
  catch (e) { if (!CDN[file]) throw e; await loadScript(CDN[file]); }
}
