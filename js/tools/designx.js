// Design tools that work on files or draw their own preview: SVG viewer / optimizer / inspector,
// font preview (local font files via the FontFace API) and code to image (own highlighter + Canvas).
import { html, esc, copy, download, toast, store, bytes } from "../ui.js";

export const IMPLEMENTED = ["svg-viewer", "svg-optimizer", "svg-inspector", "font-preview", "code-to-image"];

export default function mount(root, { tool }) {
  if (tool.id === "font-preview") return fontPreview(root);
  if (tool.id === "code-to-image") return codeToImage(root);
  return svgTool(root, tool.id);
}

// ---------- SVG ----------
const SAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="240" height="240" viewBox="0 0 240 240" version="1.1" id="svg8" inkscape:version="1.3" sodipodi:docname="badge.svg">
  <metadata id="metadata5"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description about="badge"/></rdf:RDF></metadata>
  <sodipodi:namedview id="base" pagecolor="#ffffff" inkscape:zoom="1.4"/>
  <defs id="defs2">
    <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4F46E5"/><stop offset="1.000000" stop-color="#DB2777"/></linearGradient>
    <linearGradient id="unused"><stop offset="0" stop-color="#000000"/></linearGradient>
  </defs>
  <g id="layer1" inkscape:label="Layer 1" inkscape:groupmode="layer">
    <g id="g10"></g>
    <rect id="rect1" x="20.000000" y="20.000000" width="200.000000" height="200.000000" rx="48.000000" fill="url(#g1)" fill-opacity="1" stroke="none"/>
    <path id="path1" d="M 70.123456,122.987654 L 104.000001,156.499999 L 172.333333,86.666667" fill="none" stroke="#ffffff" stroke-width="18.000000" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;fill:none"/>
  </g>
  <script>alert('hi')</script>
</svg>`;
const DANGER = /^(script|foreignObject|iframe|embed|object|audio|video|handler|listener)$/i;
function parseSvg(text) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const err = doc.querySelector("parsererror"); if (err) throw new Error("This isn't valid SVG: " + (err.textContent || "").split("\n")[0].slice(0, 140));
  if (doc.documentElement.localName !== "svg") throw new Error("The file's root element isn't <svg>");
  return doc;
}
function sanitize(doc) { // remove anything that can run code or load from the network
  const removed = [];
  for (const el of [...doc.querySelectorAll("*")]) {
    if (DANGER.test(el.localName)) { removed.push(`<${el.localName}>`); el.remove(); continue; }
    for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name)) { removed.push(`${a.name}=…`); el.removeAttribute(a.name); }
      else if (/(^|:)href$/i.test(a.name) && !/^(#|data:image\/(png|jpe?g|gif|webp);)/i.test(a.value.trim())) { removed.push(`${a.name}="${a.value.slice(0, 40)}"`); el.removeAttribute(a.name); }
      else if (/javascript:/i.test(a.value)) { removed.push(`${a.name} with javascript:`); el.removeAttribute(a.name); }
    }
  }
  return removed;
}
const serialize = (doc) => new XMLSerializer().serializeToString(doc.documentElement);
function inspect(doc, text) {
  const svg = doc.documentElement, all = [...doc.querySelectorAll("*")], count = {};
  for (const e of all) count[e.localName] = (count[e.localName] || 0) + 1;
  const colors = new Set(); const colRe = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi;
  for (const e of all) for (const a of e.attributes) if (/fill|stroke|stop-color|color|style/.test(a.name)) (a.value.match(colRe) || []).forEach((c) => colors.add(c.toLowerCase()));
  for (const st of doc.querySelectorAll("style")) (st.textContent.match(colRe) || []).forEach((c) => colors.add(c.toLowerCase()));
  const fonts = new Set(); for (const e of all) { const f = e.getAttribute("font-family"); if (f) fonts.add(f); } (text.match(/font-family\s*:\s*([^;"}]+)/g) || []).forEach((f) => fonts.add(f.split(":")[1].trim()));
  const risky = []; for (const e of all) { if (DANGER.test(e.localName)) risky.push(`<${e.localName}> element`); for (const a of e.attributes) { if (/^on/i.test(a.name)) risky.push(`${a.name} handler on <${e.localName}>`); if (/javascript:/i.test(a.value)) risky.push(`javascript: link on <${e.localName}>`); if (/(^|:)href$/i.test(a.name) && /^(https?:)?\/\//i.test(a.value)) risky.push(`external link/load: ${a.value.slice(0, 60)}`); } }
  const ids = all.map((e) => e.id).filter(Boolean), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  const images = [...doc.querySelectorAll("image")].map((i) => (i.getAttribute("href") || i.getAttribute("xlink:href") || "").slice(0, 30));
  return { w: svg.getAttribute("width"), h: svg.getAttribute("height"), vb: svg.getAttribute("viewBox"), count, colors: [...colors], fonts: [...fonts], risky, ids, dup: [...new Set(dup)], images, size: new Blob([text]).size, total: all.length, ns: [...svg.attributes].filter((a) => a.name.startsWith("xmlns:")).map((a) => a.name.slice(6)) };
}
const EDITOR_NS = /inkscape|sodipodi|sketch|illustrator|adobe|figma|serif|bx|ns\d|i:|x:|graph|a:/i;
const DEFAULTS = { "fill-opacity": "1", "stroke-opacity": "1", opacity: "1", "stroke-width": "1", "fill-rule": "nonzero", "stroke-linecap": "butt", "stroke-linejoin": "miter", "stroke-miterlimit": "4", "stroke-dasharray": "none", "stroke-dashoffset": "0", "font-style": "normal", "font-weight": "normal", visibility: "visible", display: "inline", x: "0", y: "0" };
export function optimize(text, { precision = 2, removeDims = false, keepIds = false, removeTitle = false } = {}) {
  const doc = parseSvg(text), svg = doc.documentElement, round = (s) => s.replace(/-?\d*\.\d+(e[-+]?\d+)?/gi, (n) => String(+(+n).toFixed(precision)));
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION); const kill = []; while (walker.nextNode()) kill.push(walker.currentNode); kill.forEach((n) => n.remove());
  for (const el of [...doc.querySelectorAll("metadata, script")]) el.remove();
  if (removeTitle) doc.querySelectorAll("title, desc").forEach((e) => e.remove());
  for (const el of [...doc.querySelectorAll("*")]) { if (el.prefix && EDITOR_NS.test(el.prefix)) { el.remove(); continue; } }
  const used = new Set(); const refRe = /url\(\s*#([^)\s]+)\s*\)|^#(.+)$/g;
  for (const el of doc.querySelectorAll("*")) for (const a of el.attributes) { let m; refRe.lastIndex = 0; while ((m = refRe.exec(a.value))) used.add(m[1] || m[2]); }
  for (const st of doc.querySelectorAll("style")) (st.textContent.match(/#[\w-]+/g) || []).forEach((x) => used.add(x.slice(1)));
  // unused gradients/patterns/etc in <defs>
  for (const d of [...doc.querySelectorAll("defs > *")]) if (d.id && !used.has(d.id)) d.remove();
  for (const el of [...doc.querySelectorAll("*")]) {
    for (const a of [...el.attributes]) {
      const n = a.name;
      if (a.prefix && EDITOR_NS.test(a.prefix) || (n.startsWith("xmlns:") && EDITOR_NS.test(n.slice(6))) || n === "xml:space" || n === "version" && el === svg || n === "enable-background" || n === "data-name") { el.removeAttribute(n); continue; }
      if (n === "id" && !keepIds && !used.has(a.value)) { el.removeAttribute(n); continue; }
      if (DEFAULTS[n] === a.value && !["x", "y"].includes(n)) { el.removeAttribute(n); continue; }
      if (n === "style") { const decl = a.value.split(";").map((s) => s.trim()).filter(Boolean).filter((s) => { const [k, v] = s.split(":").map((x) => x.trim()); return !(DEFAULTS[k] === v) && !(el.getAttribute(k) === v); }); if (decl.length) el.setAttribute(n, decl.join(";")); else el.removeAttribute(n); continue; }
      if (["d", "points", "transform", "viewBox", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "stroke-width", "offset", "font-size"].includes(n)) el.setAttribute(n, round(a.value).replace(/\s*,\s*/g, ",").replace(/\s+/g, " ").replace(/ ?([MLHVCSQTAZmlhvcsqtaz]) ?/g, "$1").trim());
      if (/^#[0-9a-f]{6}$/i.test(a.value)) { const v = a.value.toLowerCase(); el.setAttribute(n, v[1] === v[2] && v[3] === v[4] && v[5] === v[6] ? "#" + v[1] + v[3] + v[5] : v); }
    }
  }
  // empty groups, empty defs
  let changed = true; while (changed) { changed = false; for (const g of [...doc.querySelectorAll("g, defs")]) if (!g.children.length && !g.textContent.trim()) { g.remove(); changed = true; } }
  if (removeDims && svg.getAttribute("viewBox")) { svg.removeAttribute("width"); svg.removeAttribute("height"); }
  if (!svg.getAttribute("viewBox") && svg.getAttribute("width") && svg.getAttribute("height")) svg.setAttribute("viewBox", `0 0 ${parseFloat(svg.getAttribute("width"))} ${parseFloat(svg.getAttribute("height"))}`);
  let out = serialize(doc).replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").replace(/ xmlns:xlink="[^"]*"(?![\s\S]*xlink:)/, "");
  return out;
}
const svgUrl = (text) => URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
async function svgToPng(text, w) {
  const img = new Image(), u = svgUrl(text); img.src = u; await img.decode(); URL.revokeObjectURL(u);
  const ratio = (img.naturalHeight || img.height || 1) / (img.naturalWidth || img.width || 1), c = document.createElement("canvas"); c.width = w; c.height = Math.round(w * ratio); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/png"));
}

function svgTool(root, id) {
  const key = "dx:" + id;
  const el = html(`<div class="dxw"><div class="pane"><div class="pane-h"><label for="in">SVG code</label><span class="pane-a"><span class="muted" id="meta"></span><label class="btn ghost sm">Open file<input type="file" accept=".svg,image/svg+xml" hidden id="file"></label><button class="btn ghost sm" id="smp">Sample</button><button class="btn ghost sm" id="clr">Clear</button></span></div><textarea id="in" class="mono" rows="10" spellcheck="false"></textarea></div>
    ${id === "svg-optimizer" ? `<div class="ctrls"><label class="fld"><span>Decimal places</span><select id="prec">${[0, 1, 2, 3, 4].map((n) => `<option ${n === 2 ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="fld chk"><input type="checkbox" id="dims"><span>Remove width/height (scale with CSS)</span></label><label class="fld chk"><input type="checkbox" id="ids"><span>Keep all IDs</span></label><label class="fld chk"><input type="checkbox" id="title"><span>Remove title/desc</span></label></div>` : ""}
    ${id === "svg-viewer" ? `<div class="bar"><span class="muted">Background</span>${["checker", "#ffffff", "#0b0e14"].map((b, i) => `<button class="btn sm ${i ? "ghost" : ""}" data-bg="${b}">${["Checks", "White", "Dark"][i]}</button>`).join("")}<span class="muted">Zoom</span><input type="range" id="zoom" min="10" max="400" value="100"><output id="zo">100%</output></div>` : ""}
    <p class="status" id="st" role="status"></p><div id="res"></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  $("#in").value = store.get(key, null) ?? SAMPLE_SVG;
  let bg = "checker", url = null, last = "";
  const st = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };
  function run() {
    const text = $("#in").value; store.set(key, text); if (url) URL.revokeObjectURL(url), (url = null);
    $("#meta").textContent = text ? bytes(new Blob([text]).size) : "";
    if (!text.trim()) { $("#res").innerHTML = ""; return st("Paste SVG code or open a file."); }
    try {
      if (id === "svg-inspector") {
        const doc = parseSvg(text), r = inspect(doc, text), k = Object.entries(r.count).sort((a, b) => b[1] - a[1]);
        const safe = !r.risky.length;
        st(safe ? "✓ No scripts, event handlers or external loads found" : `⚠ ${r.risky.length} thing${r.risky.length > 1 ? "s" : ""} that can run code or load from the internet`, safe ? "ok" : "warnc");
        const clean = parseSvg(text); sanitize(clean); url = svgUrl(serialize(clean));
        $("#res").innerHTML = `<div class="dx-split"><div class="dx-prev checker"><img src="${url}" alt="SVG preview"></div><table class="kv" id="out"><tr><th>Size</th><td>${bytes(r.size)}</td></tr><tr><th>width × height</th><td>${esc(r.w || "not set")} × ${esc(r.h || "not set")}</td></tr><tr><th>viewBox</th><td>${esc(r.vb || "missing (won't scale cleanly)")}</td></tr><tr><th>Elements</th><td>${r.total}: ${k.map(([n, c]) => `${esc(n)} ${c}`).join(", ")}</td></tr><tr><th>Colors (${r.colors.length})</th><td>${r.colors.map((c) => `<span class="dx-chip"><i style="background:${esc(c)}"></i>${esc(c)}</span>`).join(" ") || "none set (inherits currentColor/black)"}</td></tr><tr><th>Fonts</th><td>${esc(r.fonts.join(", ") || "none")}</td></tr><tr><th>Embedded images</th><td>${r.images.length ? r.images.map(esc).join(", ") : "none"}</td></tr><tr><th>IDs</th><td>${r.ids.length}${r.dup.length ? ` <span class="warnc">duplicate: ${esc(r.dup.join(", "))}</span>` : ""}</td></tr><tr><th>Editor leftovers</th><td>${r.ns.filter((n) => EDITOR_NS.test(n)).map(esc).join(", ") || "none"}</td></tr><tr><th>Safety</th><td>${safe ? "Safe to inline" : r.risky.map((x) => `<div class="warnc">• ${esc(x)}</div>`).join("") + `<div class="muted">The SVG Viewer and Optimizer remove these.</div>`}</td></tr></table></div>`;
        last = JSON.stringify(r, null, 2);
        return;
      }
      if (id === "svg-viewer") {
        const doc = parseSvg(text), removed = sanitize(doc), clean = serialize(doc); url = svgUrl(clean); const r = inspect(doc, clean);
        st(removed.length ? `Showing a safe copy: removed ${removed.length} risky part${removed.length > 1 ? "s" : ""} (${removed.slice(0, 3).join(", ")}${removed.length > 3 ? "…" : ""})` : "✓ Rendered as an image, so nothing in it can run", removed.length ? "warnc" : "ok");
        $("#res").innerHTML = `<div class="dx-prev big ${bg === "checker" ? "checker" : ""}" style="${bg !== "checker" ? `background:${bg}` : ""}"><img id="vimg" src="${url}" alt="SVG preview" style="width:${$("#zoom").value}%"></div><p class="muted" id="out">${esc(r.w || "?")} × ${esc(r.h || "?")} · viewBox ${esc(r.vb || "none")} · ${r.total} elements · ${bytes(r.size)}</p><div class="bar"><button class="btn primary" id="png1">Download PNG (1024px)</button><button class="btn" id="png2">PNG 2048px</button><button class="btn ghost" id="svgdl">Download safe SVG</button></div>`;
        $("#png1").onclick = async () => download(await svgToPng(clean, 1024), "image.png", "image/png");
        $("#png2").onclick = async () => download(await svgToPng(clean, 2048), "image@2x.png", "image/png");
        $("#svgdl").onclick = () => download(clean, "image-safe.svg", "image/svg+xml");
        return;
      }
      // optimizer
      const out = optimize(text, { precision: +$("#prec").value, removeDims: $("#dims").checked, keepIds: $("#ids").checked, removeTitle: $("#title").checked });
      const a = new Blob([text]).size, b = new Blob([out]).size; last = out; url = svgUrl(out); const u0 = svgUrl((() => { const d = parseSvg(text); sanitize(d); return serialize(d); })());
      st(`✓ ${bytes(a)} → ${bytes(b)} (${Math.round((1 - b / a) * 100)}% smaller). Check the two previews match.`, "ok");
      $("#res").innerHTML = `<div class="dx-cmp"><figure><div class="dx-prev checker"><img src="${u0}" alt=""></div><figcaption>Before · ${bytes(a)}</figcaption></figure><figure><div class="dx-prev checker"><img src="${url}" alt=""></div><figcaption>After · ${bytes(b)}</figcaption></figure></div><div class="bar"><button class="btn primary" id="dl">Download optimized SVG</button><button class="btn" id="cp">Copy code</button><button class="btn ghost" id="cpuri">Copy as CSS data URI</button></div><textarea id="out" class="mono" rows="8" readonly>${esc(out)}</textarea>`;
      setTimeout(() => URL.revokeObjectURL(u0), 3000);
      $("#dl").onclick = () => download(out, "optimized.svg", "image/svg+xml"); $("#cp").onclick = () => copy(out);
      $("#cpuri").onclick = () => copy(`url("data:image/svg+xml,${out.replace(/"/g, "'").replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}")`);
    } catch (e) { st("✗ " + e.message, "bad"); $("#res").innerHTML = ""; }
  }
  let t; el.addEventListener("input", (e) => { if (e.target.id === "zoom") { $("#zo").textContent = e.target.value + "%"; const i = $("#vimg"); if (i) i.style.width = e.target.value + "%"; return; } clearTimeout(t); t = setTimeout(run, 200); });
  el.addEventListener("change", (e) => { if (e.target.closest(".ctrls")) run(); });
  el.querySelectorAll("[data-bg]").forEach((b) => (b.onclick = () => { bg = b.dataset.bg; el.querySelectorAll("[data-bg]").forEach((x) => x.classList.toggle("ghost", x !== b)); run(); }));
  $("#smp").onclick = () => { $("#in").value = SAMPLE_SVG; run(); }; $("#clr").onclick = () => { $("#in").value = ""; run(); };
  $("#file").onchange = async (e) => { const f = e.target.files[0]; if (f) { $("#in").value = await f.text(); run(); } };
  el.addEventListener("dragover", (e) => e.preventDefault()); el.addEventListener("drop", async (e) => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); $("#in").value = await f.text(); run(); } });
  run();
  return () => url && URL.revokeObjectURL(url);
}

// ---------- font preview ----------
function readName(buf) { // family / subfamily / version from the OpenType 'name' table (TTF/OTF only)
  try {
    const v = new DataView(buf), tag = v.getUint32(0); if (tag === 0x774f4646 || tag === 0x774f4632) return null; // WOFF/WOFF2 are compressed
    const n = v.getUint16(4); let off = -1; for (let i = 0; i < n; i++) { const p = 12 + i * 16; if (String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3)) === "name") off = v.getUint32(p + 8); }
    if (off < 0) return null; const count = v.getUint16(off + 2), so = off + v.getUint16(off + 4), out = {};
    for (let i = 0; i < count; i++) { const r = off + 6 + i * 12, pid = v.getUint16(r), id = v.getUint16(r + 6), len = v.getUint16(r + 8), o = so + v.getUint16(r + 10); if (out[id] || ![1, 2, 4, 5, 6, 0, 13].includes(id)) continue; let s = ""; if (pid === 3 || pid === 0) for (let k = 0; k < len; k += 2) s += String.fromCharCode(v.getUint16(o + k)); else for (let k = 0; k < len; k++) s += String.fromCharCode(v.getUint8(o + k)); out[id] = s; }
    return { family: out[1], style: out[2], full: out[4], version: out[5], ps: out[6], copyright: out[0], license: out[13] };
  } catch { return null; }
}
function fontPreview(root) {
  const el = html(`<div class="dxw"><label class="drop"><input type="file" multiple accept=".ttf,.otf,.woff,.woff2,font/*" hidden id="file"><span>Drop font files (TTF, OTF, WOFF, WOFF2) or choose them</span><small>Fonts never leave this device</small></label>
    <div class="ctrls"><label class="fld grow"><span>Or a font installed on this device</span><input id="local" placeholder="e.g. Georgia, Segoe UI, Helvetica Neue" list="fontlist"><datalist id="fontlist">${["Arial", "Helvetica Neue", "Georgia", "Times New Roman", "Verdana", "Trebuchet MS", "Courier New", "Segoe UI", "Roboto", "San Francisco", "Gill Sans", "Palatino", "Garamond", "Futura", "Avenir", "Optima", "Baskerville", "Impact", "Comic Sans MS", "Menlo", "Consolas"].map((f) => `<option>${f}</option>`).join("")}</datalist></label><button class="btn" id="uselocal">Preview</button></div>
    <div class="ctrls"><label class="fld grow"><span>Sample text</span><input id="txt" value="Sphinx of black quartz, judge my vow"></label><label class="fld"><span>Size</span><input type="range" id="sz" min="12" max="160" value="56"></label><label class="fld"><span>Weight (variable fonts)</span><input type="range" id="wt" min="100" max="900" step="50" value="400"></label><label class="fld chk"><input type="checkbox" id="dark"><span>Dark</span></label></div>
    <p class="status" id="st" role="status">Drop a font file to see it. Nothing is installed or uploaded.</p><div id="fonts"></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q); const faces = []; let n = 0;
  function render() {
    if (!faces.length) { $("#fonts").innerHTML = `<div id="out" class="muted">No font yet. Try “Georgia” above, or drop a file.</div>`; return; }
    const t = esc($("#txt").value || "Aa"), sz = +$("#sz").value, wt = $("#wt").value, dk = $("#dark").checked;
    $("#fonts").innerHTML = faces.map((f, i) => `<section class="fp ${dk ? "dark" : ""}" ${i === 0 ? 'id="out"' : ""}><header><b>${esc(f.label)}</b><span class="muted">${esc(f.info)}</span><button class="btn sm ghost" data-css="${i}">Copy @font-face</button><button class="btn sm ghost" data-rm="${i}">Remove</button></header>
      <div class="fp-big" style="font-family:${f.css};font-size:${sz}px;font-weight:${wt}">${t}</div>
      <div class="fp-water" style="font-family:${f.css};font-weight:${wt}">${[72, 48, 36, 24, 18, 14, 12].map((s) => `<div><small>${s}px</small><span style="font-size:${s}px">${t}</span></div>`).join("")}</div>
      <p class="fp-para" style="font-family:${f.css};font-weight:${wt}">Typography is the craft of endowing human language with a durable visual form. Good body text is quiet: it lets the reader forget the letters and follow the ideas. 0123456789 &amp; @ ? ! “quotes” — dash – (brackets) {braces} [square] €£¥$₹</p>
      <div class="fp-glyphs" style="font-family:${f.css};font-weight:${wt}">${[..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?&@#%*()[]{}<>/\\|ÀÉÎÕÜÇÑßæøåœ€£¥₹©®™§¶†•…"].map((c) => `<span>${esc(c)}</span>`).join("")}</div></section>`).join("");
  }
  async function addFiles(list) {
    for (const file of list) {
      try { const buf = await file.arrayBuffer(), name = `LKFont${++n}`, ff = new FontFace(name, buf); await ff.load(); document.fonts.add(ff); const meta = readName(buf);
        faces.unshift({ label: meta?.full || file.name, info: [meta?.style, meta?.version, (file.size / 1024).toFixed(0) + " KB", file.name.split(".").pop().toUpperCase()].filter(Boolean).join(" · ") + (meta?.license ? " · has a license note" : ""), css: `"${name}"`, face: ff, fontFace: `@font-face {\n  font-family: "${meta?.family || file.name.replace(/\.[^.]+$/, "")}";\n  src: url("${file.name}") format("${{ ttf: "truetype", otf: "opentype", woff: "woff", woff2: "woff2" }[file.name.split(".").pop().toLowerCase()] || "truetype"}");\n  font-weight: ${/bold/i.test(meta?.style || "") ? 700 : 400};\n  font-style: ${/italic/i.test(meta?.style || "") ? "italic" : "normal"};\n  font-display: swap;\n}` });
        $("#st").className = "status ok"; $("#st").textContent = `✓ Loaded ${file.name}`;
      } catch { $("#st").className = "status bad"; $("#st").textContent = `✗ ${file.name} isn't a font this browser can read`; }
    }
    render();
  }
  $("#file").onchange = (e) => addFiles([...e.target.files]);
  el.querySelector(".drop").addEventListener("dragover", (e) => e.preventDefault());
  el.querySelector(".drop").addEventListener("drop", (e) => { e.preventDefault(); addFiles([...e.dataTransfer.files]); });
  const useLocal = () => { const name = $("#local").value.trim(); if (!name) return; const okk = document.fonts.check(`16px "${name}"`) && isInstalled(name); faces.unshift({ label: name, info: okk ? "installed on this device" : "not found on this device, showing a fallback", css: `"${name}", monospace`, fontFace: `font-family: "${name}", system-ui, sans-serif;` }); render(); };
  const isInstalled = (name) => { const c = document.createElement("canvas").getContext("2d"), s = "mmmmmmmmmmlli1WQ@"; return ["monospace", "serif"].some((b) => { c.font = `40px ${b}`; const w0 = c.measureText(s).width; c.font = `40px "${name}", ${b}`; return c.measureText(s).width !== w0; }); };
  $("#uselocal").onclick = useLocal; $("#local").addEventListener("keydown", (e) => e.key === "Enter" && useLocal());
  el.addEventListener("input", (e) => { if (["txt", "sz", "wt"].includes(e.target.id)) render(); }); $("#dark").onchange = render;
  $("#fonts").addEventListener("click", (e) => { const c = e.target.closest("[data-css]"), r = e.target.closest("[data-rm]"); if (c) copy(faces[c.dataset.css].fontFace); if (r) { const f = faces.splice(r.dataset.rm, 1)[0]; if (f.face) document.fonts.delete(f.face); render(); } });
  $("#local").value = "Georgia"; useLocal();
  return () => faces.forEach((f) => f.face && document.fonts.delete(f.face));
}

// ---------- code to image ----------
const KW = {
  js: "await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield async",
  ts: "await break case catch class const continue default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of private protected public readonly return static super switch this throw true try type typeof undefined var void while async as keyof",
  python: "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self print",
  go: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false err",
  rust: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while Some None Ok Err",
  css: "important media supports keyframes import from to root",
  sql: "select from where and or not insert into values update set delete create table index primary key foreign references join left right inner outer on group by order having limit offset as distinct null is in like between case when then else end count sum avg min max union all",
  bash: "if then else elif fi for while do done case esac function return in export local echo cd ls sudo npm git",
  html: "", json: "true false null",
};
const COMMENTS = { js: [/\/\/.*|\/\*[\s\S]*?\*\//], ts: [/\/\/.*|\/\*[\s\S]*?\*\//], go: [/\/\/.*|\/\*[\s\S]*?\*\//], rust: [/\/\/.*|\/\*[\s\S]*?\*\//], css: [/\/\*[\s\S]*?\*\//], python: [/#.*/], bash: [/#.*/], sql: [/--.*/], html: [/<!--[\s\S]*?-->/], json: [/$^/] };
function tokenize(code, lang) {
  if (lang === "html") return [...code.matchAll(/(<!--[\s\S]*?-->)|(<\/?[\w-]+)|(\s[\w-:@]+)(?==)|("[^"]*"|'[^']*')|(\/?>)|([^<]+|.)/g)].map((m) => [m[1] ? "com" : m[2] ? "tag" : m[3] ? "attr" : m[4] ? "str" : m[5] ? "tag" : "txt", m[0]]);
  const kw = new Set((KW[lang] || "").split(" ")), com = COMMENTS[lang]?.[0]?.source || "$^";
  const re = new RegExp(`(${com})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d[\\d_.]*(?:e[-+]?\\d+)?\\b|#[0-9a-fA-F]{3,8}\\b)|([A-Za-z_$][\\w$-]*)(?=\\s*\\()|([A-Za-z_$@][\\w$-]*)|(\\s+)|([^\\sA-Za-z0-9_$])`, "g");
  return [...code.matchAll(re)].map((m) => m[1] ? ["com", m[0]] : m[2] ? ["str", m[0]] : m[3] ? ["num", m[0]] : m[4] ? [kw.has(m[4]) ? "kw" : "fn", m[0]] : m[5] ? [kw.has(lang === "sql" ? m[5].toLowerCase() : m[5]) ? "kw" : /^[A-Z]/.test(m[5]) ? "type" : lang === "css" && /^[a-z-]+$/.test(m[5]) ? "prop" : "txt", m[0]] : m[6] ? ["ws", m[0]] : ["pun", m[0]]);
}
function guessLang(c) { if (/^\s*</.test(c)) return "html"; if (/^\s*[{[]/.test(c) && /"\s*:/.test(c)) return "json"; if (/\bdef \w+\(|^\s*import \w+$|print\(/m.test(c)) return "python"; if (/\bfunc \w+\(|package \w+/.test(c)) return "go"; if (/\bfn \w+\(|let mut /.test(c)) return "rust"; if (/^\s*(select|insert|update|create)\b/im.test(c)) return "sql"; if (/^[.#]?[\w-]+\s*\{[\s\S]*:[\s\S]*;/m.test(c) && !/function|=>/.test(c)) return "css"; if (/:\s*(string|number|boolean)\b|interface \w+/.test(c)) return "ts"; if (/^\s*(\$ |npm |git |cd |echo )/m.test(c)) return "bash"; return "js"; }
const THEMES = {
  Midnight: { bg: "#0f172a", fg: "#e2e8f0", kw: "#c084fc", str: "#86efac", num: "#fdba74", com: "#64748b", fn: "#7dd3fc", type: "#fcd34d", pun: "#94a3b8", tag: "#f472b6", attr: "#fcd34d", prop: "#7dd3fc", bar: "#1e293b", ln: "#475569" },
  Daylight: { bg: "#ffffff", fg: "#1f2937", kw: "#7c3aed", str: "#15803d", num: "#c2410c", com: "#94a3b8", fn: "#0369a1", type: "#b45309", pun: "#64748b", tag: "#be185d", attr: "#b45309", prop: "#0369a1", bar: "#f1f5f9", ln: "#cbd5e1" },
  Ember: { bg: "#1c1412", fg: "#f5e6dc", kw: "#ff7b72", str: "#ffd580", num: "#f0a46c", com: "#8a6f63", fn: "#9fd6ff", type: "#ffb38a", pun: "#c4a99b", tag: "#ff7b72", attr: "#ffd580", prop: "#9fd6ff", bar: "#2a1f1b", ln: "#5c4a42" },
  Forest: { bg: "#0f1f1a", fg: "#d8eee3", kw: "#7ee0b3", str: "#e6db74", num: "#f7a072", com: "#5d7d70", fn: "#8ac6ff", type: "#c3e88d", pun: "#9fb8ad", tag: "#7ee0b3", attr: "#e6db74", prop: "#8ac6ff", bar: "#16302a", ln: "#3e5a50" },
};
const BACKS = { Ocean: ["#0ea5e9", "#4f46e5"], Sunset: ["#f97316", "#db2777"], Grape: ["#8b5cf6", "#ec4899"], Mint: ["#34d399", "#0ea5e9"], Night: ["#0f172a", "#334155"], Paper: ["#f5f5f4", "#e7e5e4"], None: null };
const SAMPLE_CODE = `// Debounce: run fn after the user stops typing
export function debounce(fn, ms = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

const search = debounce((q) => console.log("Searching", q), 300);`;
function codeToImage(root) {
  const s = store.get("dx:code", {});
  const el = html(`<div class="dxw ci"><div class="ci-form"><label class="fld wide"><span>Code</span><textarea id="code" class="mono" rows="12" spellcheck="false"></textarea></label>
    <div class="ctrls"><label class="fld"><span>Language</span><select id="lang"><option value="auto">Detect</option>${Object.keys(KW).map((l) => `<option>${l}</option>`).join("")}</select></label><label class="fld"><span>Theme</span><select id="theme">${Object.keys(THEMES).map((t) => `<option>${t}</option>`).join("")}</select></label><label class="fld"><span>Background</span><select id="back">${Object.keys(BACKS).map((t) => `<option>${t}</option>`).join("")}</select></label><label class="fld"><span>Font size</span><input type="range" id="fs" min="11" max="28" value="16"></label><label class="fld"><span>Padding</span><input type="range" id="pad" min="0" max="120" value="56"></label><label class="fld"><span>Title</span><input id="title" value="debounce.js"></label><label class="fld chk"><input type="checkbox" id="win" checked><span>Window buttons</span></label><label class="fld chk"><input type="checkbox" id="ln"><span>Line numbers</span></label><label class="fld"><span>Scale</span><select id="scale"><option value="1">1×</option><option value="2" selected>2× (sharp)</option><option value="3">3×</option></select></label></div></div>
    <div class="ci-out"><div class="ci-prev"><canvas id="cv"></canvas></div><div class="bar"><button class="btn primary" id="png">Download PNG</button><button class="btn" id="cpimg">Copy image</button><span class="muted" id="out"></span></div></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  $("#code").value = s.code ?? SAMPLE_CODE; for (const k of ["lang", "theme", "back", "fs", "pad", "title"]) if (s[k] != null) $("#" + k).value = s[k]; if (s.win != null) $("#win").checked = s.win; if (s.ln != null) $("#ln").checked = s.ln;
  function draw() {
    const code = $("#code").value.replace(/\t/g, "  ").replace(/\s+$/, "") || " ", lang = $("#lang").value === "auto" ? guessLang(code) : $("#lang").value, th = THEMES[$("#theme").value], back = BACKS[$("#back").value], fs = +$("#fs").value, pad = back ? +$("#pad").value : 0, sc = +$("#scale").value, showLn = $("#ln").checked, win = $("#win").checked;
    store.set("dx:code", { code: $("#code").value, lang: $("#lang").value, theme: $("#theme").value, back: $("#back").value, fs, pad: $("#pad").value, title: $("#title").value, win, ln: showLn });
    const c = $("#cv"), g = c.getContext("2d"), font = `${fs}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`; g.font = font;
    const lines = code.split("\n"), cw = g.measureText("M").width, lh = Math.round(fs * 1.6), lnW = showLn ? (String(lines.length).length + 2) * cw : 0;
    const textW = Math.max(...lines.map((l) => l.length)) * cw, barH = win || $("#title").value ? Math.round(fs * 2.6) : Math.round(fs * 0.8), innerPad = Math.round(fs * 1.4);
    const cardW = Math.max(320, lnW + textW + innerPad * 2), cardH = barH + lines.length * lh + innerPad, W = cardW + pad * 2, H = cardH + pad * 2;
    c.width = W * sc; c.height = H * sc; c.style.width = Math.min(W, 1000) + "px"; g.setTransform(sc, 0, 0, sc, 0, 0);
    if (back) { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, back[0]); gr.addColorStop(1, back[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    g.save(); if (back) { g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 40; g.shadowOffsetY = 16; } g.fillStyle = th.bg; g.beginPath(); g.roundRect(pad, pad, cardW, cardH, back ? 12 : 0); g.fill(); g.restore();
    if (win) ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(pad + innerPad + i * fs * 1.25, pad + barH / 2, fs * 0.38, 0, 7); g.fill(); });
    if ($("#title").value) { g.fillStyle = th.com; g.font = `${Math.round(fs * 0.85)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText($("#title").value, pad + cardW / 2, pad + barH / 2); g.textAlign = "left"; }
    g.font = font; g.textBaseline = "alphabetic"; let x = 0, row = 0; const x0 = pad + innerPad + lnW, y0 = pad + barH + lh * 0.72;
    if (showLn) { g.fillStyle = th.ln; lines.forEach((_, i) => { const t = String(i + 1); g.fillText(t, pad + innerPad + lnW - (t.length + 1.5) * cw, y0 + i * lh); }); }
    for (const [k, txt] of tokenize(code, lang)) { const parts = txt.split("\n"); parts.forEach((p, i) => { if (i) { row++; x = 0; } if (p) { g.fillStyle = th[k] || th.fg; g.fillText(p, x0 + x, y0 + row * lh); x += p.length * cw; } }); }
    $("#out").textContent = `${lang.toUpperCase()} · ${lines.length} lines · ${Math.round(W * sc)} × ${Math.round(H * sc)}px`;
  }
  const blob = () => new Promise((r) => $("#cv").toBlob(r, "image/png"));
  $("#png").onclick = async () => download(await blob(), ($("#title").value || "code").replace(/[^\w.-]+/g, "-") + ".png", "image/png");
  $("#cpimg").onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob() })]); toast("Image copied"); } catch { toast("Your browser can't copy images here. Use Download PNG."); } };
  let t; el.addEventListener("input", () => { clearTimeout(t); t = setTimeout(draw, 80); }); el.addEventListener("change", draw);
  $("#code").addEventListener("keydown", (e) => { if (e.key === "Tab") { e.preventDefault(); const a = e.target.selectionStart; e.target.setRangeText("  ", a, e.target.selectionEnd, "end"); draw(); } });
  (document.fonts?.ready || Promise.resolve()).then(draw); draw();
}
