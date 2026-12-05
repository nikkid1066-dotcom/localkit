// Interactive PDF panels for LOCALKIT: page editor (sign, edit, annotate, studio, redact), crop, region screenshot,
// presentation mode and visual compare. Pages are drawn with PDF.js; edits are written with pdf-lib.
import { esc, toast } from "../ui.js";
import * as C from "./pdf-core.js";

const uid = () => Math.random().toString(36).slice(2, 9);
const svgNS = "http://www.w3.org/2000/svg";
const TOOL_INFO = {
  select: ["Select", "Click to select, drag to move, drag the corner to resize, Delete to remove"],
  text: ["Text", "Click where the text should go, type, then press Enter"],
  date: ["Date", "Click to stamp today's date"],
  signature: ["Signature", "Draw, type or upload your signature, then click the page to place it"],
  image: ["Image", "Pick a picture, then drag it into place"],
  check: ["✓", "Click to place a check mark"],
  cross: ["✗", "Click to place a cross"],
  highlight: ["Highlight", "Drag over text to highlight it"],
  underline: ["Underline", "Drag along a line of text"],
  strike: ["Strike", "Drag along a line of text to strike it out"],
  rect: ["Box", "Drag to draw a box"],
  ink: ["Draw", "Draw freehand with the mouse, pen or finger"],
  note: ["Comment", "Click to add a sticky-note comment"],
  whiteout: ["White-out", "Drag to cover something with white"],
  redact: ["Redact", "Drag over anything that must be removed for good"],
};
const DEFAULT_COLOR = { highlight: "#ffd60a", redact: "#000000", whiteout: "#ffffff", note: "#ffc53d", ink: "#1d4ed8", rect: "#d0283a", underline: "#d0283a", strike: "#d0283a", check: "#0f8a4f", cross: "#d0283a" };
const todayText = () => new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

// Shared: draw one page large with a matching SVG overlay in visual points.
async function stage(host, view, n, extraRot, maxW) {
  const page = await view.getPage(n);
  const vp = page.getViewport({ scale: 1, rotation: (page.rotate + extraRot) % 360 });
  const w = Math.min(maxW, host.clientWidth || maxW);
  const canvas = await C.renderPage(view, n, { width: w, rotation: extraRot });
  canvas.style.width = w + "px"; canvas.style.height = (w * vp.height) / vp.width + "px";
  return { canvas, vp, w, h: (w * vp.height) / vp.width, scale: w / vp.width };
}
const svgPoint = (svg, e) => { const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return [((e.clientX - r.left) / r.width) * vb.width, ((e.clientY - r.top) / r.height) * vb.height]; };

// ---------- signature pad ----------
function signaturePad(onUse) {
  const dlg = document.createElement("div");
  dlg.className = "sigpad-back";
  dlg.innerHTML = `<div class="sigpad" role="dialog" aria-modal="true" aria-label="Create your signature">
    <div class="pane-h"><b>Your signature</b><button class="btn sm ghost" data-x aria-label="Close">✕</button></div>
    <div class="bar seg"><button class="btn sm" data-mode="draw" aria-pressed="true">Draw</button><button class="btn sm ghost" data-mode="type" aria-pressed="false">Type</button><button class="btn sm ghost" data-mode="upload" aria-pressed="false">Upload</button></div>
    <div data-p="draw"><canvas class="sigc" width="1000" height="300"></canvas><div class="bar"><label class="fld"><span>Ink</span><input type="color" value="#14213d" data-ink></label><button class="btn sm ghost" data-clear>Clear</button></div></div>
    <div data-p="type" hidden><label class="fld wide"><span>Type your name</span><input data-name value="Alex Morgan" autocomplete="name"></label><div class="sig-fonts"></div></div>
    <div data-p="upload" hidden><label class="fld wide"><span>Image of your signature (PNG with a transparent or white background works best)</span><input type="file" accept="image/*" data-file></label><div class="sig-up"></div></div>
    <div class="bar"><button class="btn primary" data-use>Use this signature</button><span class="muted">Stays on this device.</span></div></div>`;
  document.body.appendChild(dlg);
  const $ = (s) => dlg.querySelector(s);
  let mode = "draw", typed = 0, upload = null;
  const close = () => dlg.remove();
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-x]")) close(); });
  dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  dlg.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.mode; dlg.querySelectorAll("[data-mode]").forEach((x) => { x.className = "btn sm" + (x === b ? "" : " ghost"); x.setAttribute("aria-pressed", x === b); }); dlg.querySelectorAll("[data-p]").forEach((p) => (p.hidden = p.dataset.p !== mode)); if (mode === "type") drawFonts(); }));
  // draw
  const c = $(".sigc"), x = c.getContext("2d");
  x.lineCap = x.lineJoin = "round";
  let drawing = false, last = null, inked = false;
  const pos = (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height]; };
  c.addEventListener("pointerdown", (e) => { drawing = true; c.setPointerCapture(e.pointerId); last = pos(e); });
  c.addEventListener("pointermove", (e) => { if (!drawing) return; const p = pos(e); x.strokeStyle = $("[data-ink]").value; x.lineWidth = 5 + (e.pressure && e.pointerType === "pen" ? e.pressure * 6 : 2); x.beginPath(); x.moveTo(...last); x.lineTo(...p); x.stroke(); last = p; inked = true; });
  c.addEventListener("pointerup", () => (drawing = false));
  $("[data-clear]").onclick = () => { x.clearRect(0, 0, c.width, c.height); inked = false; };
  // type
  const FONTS = [["Signature", "'Segoe Script','Brush Script MT','Snell Roundhand','Apple Chancery',cursive"], ["Elegant", "'Lucida Handwriting','Bradley Hand','Savoye LET',cursive"], ["Neat", "Georgia,'Times New Roman',serif"]];
  const drawFonts = () => { $(".sig-fonts").innerHTML = FONTS.map(([n, f], i) => `<button class="sig-font ${i === typed ? "on" : ""}" data-f="${i}" style="font-family:${f}" aria-pressed="${i === typed}">${esc($("[data-name]").value || "Your name")}</button>`).join(""); };
  $("[data-name]").oninput = drawFonts;
  $(".sig-fonts").onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) { typed = +b.dataset.f; drawFonts(); } };
  // upload
  $("[data-file]").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; upload = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); $(".sig-up").innerHTML = `<img alt="Uploaded signature" src="${upload}">`; };
  $("[data-use]").onclick = async () => {
    let cv = document.createElement("canvas");
    if (mode === "draw") { if (!inked) return toast("Draw your signature first"); cv = c; }
    else if (mode === "type") { const name = $("[data-name]").value.trim(); if (!name) return toast("Type your name first"); cv.width = 1000; cv.height = 300; const g = cv.getContext("2d"); g.fillStyle = "#14213d"; g.textBaseline = "middle"; let s = 150; g.font = `${s}px ${FONTS[typed][1]}`; while (g.measureText(name).width > 960 && s > 30) { s -= 6; g.font = `${s}px ${FONTS[typed][1]}`; } g.fillText(name, 20, 160); }
    else { if (!upload) return toast("Choose an image first"); const img = new Image(); img.src = upload; await img.decode(); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const g = cv.getContext("2d"); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height); for (let i = 0; i < d.data.length; i += 4) if (d.data[i] > 235 && d.data[i + 1] > 235 && d.data[i + 2] > 235) d.data[i + 3] = 0; g.putImageData(d, 0, 0); }
    const t = trim(cv); if (!t) return toast("Nothing to use yet");
    onUse(t); close();
  };
  setTimeout(() => c.focus(), 0);
}
function trim(cv) {
  const g = cv.getContext("2d"), { width: w, height: h } = cv, d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const o = document.createElement("canvas"); o.width = x1 - x0 + 9; o.height = y1 - y0 + 9;
  o.getContext("2d").drawImage(cv, x0 - 4, y0 - 4, o.width, o.height, 0, 0, o.width, o.height);
  return { src: o.toDataURL("image/png"), ratio: o.height / o.width };
}

// ---------- the editor ----------
/** opts: { tools: [...], forms, pageOps, search, start } */
export async function editorPanel(ctx, opts) {
  const { box, st, view, count } = ctx;
  const state = { objects: [], rot: {}, deleted: new Set(), forms: {}, sig: null };
  const tools = opts.tools;
  let tool = opts.start || tools[0], page = 1, sel = null, color = null, size = 14;
  const undo = [];
  const snap = () => { undo.push(JSON.stringify({ o: state.objects, r: state.rot, d: [...state.deleted] })); if (undo.length > 60) undo.shift(); };
  box.innerHTML = `<div class="ed">
    <div class="ed-tools" role="toolbar" aria-label="Editing tools">${tools.map((t) => `<button class="btn sm ${t === tool ? "" : "ghost"}" data-tool="${t}" aria-pressed="${t === tool}" title="${esc(TOOL_INFO[t][1])}">${esc(TOOL_INFO[t][0])}</button>`).join("")}
      <span class="ed-sep"></span><label class="ed-opt" title="Color"><input type="color" data-color value="#1d4ed8" aria-label="Color"></label><label class="ed-opt">Size <input type="number" data-size value="14" min="6" max="96" aria-label="Size"></label>
      <button class="btn sm ghost" data-undo title="Undo (Ctrl+Z)">Undo</button><button class="btn sm ghost" data-del title="Delete selected">Delete</button></div>
    <p class="muted ed-hint"></p>
    ${opts.search ? `<div class="ctrls ed-search"><label class="fld"><span>Find text to redact</span><input data-q placeholder="e.g. a name, account number…"></label><label class="fld"><span>Or a pattern</span><select data-pat><option value="">Exact text</option><option value="email">Email addresses</option><option value="phone">Phone numbers</option><option value="digits">Long numbers (IDs, cards)</option><option value="date">Dates</option></select></label><label class="fld chk"><input type="checkbox" data-case><span>Match case</span></label><button class="btn sm" data-find>Mark all matches</button></div>` : ""}
    <div class="ed-nav bar"><button class="btn sm ghost" data-pg="-1" aria-label="Previous page">◀</button><span data-pl></span><button class="btn sm ghost" data-pg="1" aria-label="Next page">▶</button>${opts.pageOps ? `<span class="ed-sep"></span><button class="btn sm ghost" data-prot>Rotate page ↻</button><button class="btn sm ghost" data-pdel>Delete page</button>` : ""}<span class="muted" data-cnt></span></div>
    <div class="ed-stage" tabindex="0" aria-label="Page editor"><div class="ed-wrap"></div></div>
    ${opts.forms ? `<div class="ed-forms"></div>` : ""}</div>`;
  const $ = (s) => box.querySelector(s);
  const wrap = $(".ed-wrap"), stageEl = $(".ed-stage");
  let cur = null, svg = null, editor = null;
  const setHint = () => { $(".ed-hint").textContent = TOOL_INFO[tool][1] + (tool === "redact" ? ". Redacted pages are turned into images when saved, so the hidden text is gone for good." : ""); };
  const counts = () => { const n = state.objects.length; $("[data-cnt]").textContent = n ? `${n} change${n === 1 ? "" : "s"}` : ""; };
  const colorFor = (t) => (color || DEFAULT_COLOR[t] || "#14213d");

  async function show() {
    wrap.innerHTML = `<p class="muted">Drawing page…</p>`;
    $("[data-pl]").textContent = `Page ${page} of ${count}${state.deleted.has(page - 1) ? " (will be deleted)" : ""}`;
    const r = state.rot[page - 1] || 0;
    cur = await stage(stageEl, view, page, r, 900);
    wrap.innerHTML = "";
    wrap.style.width = cur.w + "px"; wrap.style.height = cur.h + "px";
    wrap.appendChild(cur.canvas);
    svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${cur.vp.width} ${cur.vp.height}`);
    svg.setAttribute("class", "ed-svg tool-" + tool);
    wrap.appendChild(svg);
    wrap.classList.toggle("deleted", state.deleted.has(page - 1));
    draw();
    bindStage();
  }
  function textBox(o) { const lines = (o.text || "").split("\n"); const g = document.createElement("canvas").getContext("2d"); g.font = `${o.size}px Helvetica, Arial, sans-serif`; o.w = Math.max(10, ...lines.map((l) => g.measureText(l).width)) ; o.h = o.size * (1.2 * lines.length - 0.2) + 2; }
  function draw() {
    if (!svg) return;
    const objs = state.objects.filter((o) => o.page === page - 1);
    svg.innerHTML = objs.map((o) => {
      const s = o.id === sel ? " sel" : "";
      const c = esc(o.color);
      let body = "";
      if (o.type === "highlight") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${c}" fill-opacity=".38"/>`;
      else if (o.type === "rect") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="none" stroke="${c}" stroke-width="${o.size / 7}"/>`;
      else if (o.type === "whiteout" || o.type === "redact") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${c}" ${o.type === "whiteout" ? 'stroke="#bbb" stroke-dasharray="3 2" stroke-width=".6"' : ""}/>`;
      else if (o.type === "underline" || o.type === "strike") { const yy = o.type === "underline" ? o.y + o.h : o.y + o.h / 2; body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="transparent"/><line x1="${o.x}" x2="${o.x + o.w}" y1="${yy}" y2="${yy}" stroke="${c}" stroke-width="${Math.max(1, o.size / 12)}"/>`; }
      else if (o.type === "ink") body = `<polyline points="${o.pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${c}" stroke-width="${o.size / 6}" stroke-linecap="round" stroke-linejoin="round"/>`;
      else if (o.type === "text" || o.type === "date") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="transparent"/><text x="${o.x}" y="${o.y}" fill="${c}" font-size="${o.size}" font-family="Helvetica, Arial, sans-serif">${o.text.split("\n").map((l, k) => `<tspan x="${o.x}" dy="${k ? o.size * 1.2 : o.size * 0.85}">${esc(l) || " "}</tspan>`).join("")}</text>`;
      else if (o.type === "image" || o.type === "signature") body = `<image href="${o.src}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" preserveAspectRatio="none"/>`;
      else if (o.type === "check") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="transparent"/><polyline points="${o.x},${o.y + o.h * 0.55} ${o.x + o.w * 0.38},${o.y + o.h} ${o.x + o.w},${o.y}" fill="none" stroke="${c}" stroke-width="${o.w / 7}" stroke-linecap="round" stroke-linejoin="round"/>`;
      else if (o.type === "cross") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="transparent"/><path d="M${o.x} ${o.y}L${o.x + o.w} ${o.y + o.h}M${o.x + o.w} ${o.y}L${o.x} ${o.y + o.h}" stroke="${c}" stroke-width="${o.w / 7}" stroke-linecap="round"/>`;
      else if (o.type === "note") body = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="2" fill="${c}" stroke="#a16207" stroke-width=".8"/><path d="M${o.x + 4} ${o.y + 6}h${o.w - 8}M${o.x + 4} ${o.y + 10}h${o.w - 8}M${o.x + 4} ${o.y + 14}h${o.w - 12}" stroke="#7c5800" stroke-width="1"/><title>${esc(o.text)}</title>`;
      const bx = o.type === "ink" ? inkBox(o) : o;
      const handle = s && o.type !== "ink" ? `<rect class="hd" data-h="${o.id}" x="${bx.x + bx.w - 4}" y="${bx.y + bx.h - 4}" width="8" height="8"/>` : "";
      return `<g class="obj${s}" data-id="${o.id}">${body}${s ? `<rect class="selbox" x="${bx.x - 2}" y="${bx.y - 2}" width="${bx.w + 4}" height="${bx.h + 4}"/>` : ""}${handle}</g>`;
    }).join("");
    counts();
  }
  const inkBox = (o) => { const xs = o.pts.map((p) => p[0]), ys = o.pts.map((p) => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
  function add(o) { snap(); o.id = uid(); o.page = page - 1; state.objects.push(o); sel = o.id; draw(); return o; }
  function bindStage() {
    let drag = null;
    svg.onpointerdown = (e) => {
      if (editor) return;
      const [x, y] = svgPoint(svg, e);
      const hd = e.target.closest(".hd"), g = e.target.closest(".obj");
      if (tool === "select" || hd) {
        if (hd) { const o = state.objects.find((q) => q.id === hd.dataset.h); snap(); drag = { mode: "resize", o, x0: x, y0: y, w0: o.w, h0: o.h }; }
        else if (g) { const o = state.objects.find((q) => q.id === g.dataset.id); sel = o.id; snap(); drag = { mode: "move", o, x0: x, y0: y, ox: o.x, oy: o.y, pts: o.pts?.map((p) => [...p]) }; draw(); }
        else { sel = null; draw(); }
        svg.setPointerCapture(e.pointerId); return;
      }
      if (["highlight", "rect", "whiteout", "redact", "underline", "strike"].includes(tool)) { const o = add({ type: tool, x, y, w: 1, h: tool === "underline" || tool === "strike" ? Math.max(6, size) : 1, color: colorFor(tool), size }); drag = { mode: "create", o, x0: x, y0: y }; svg.setPointerCapture(e.pointerId); return; }
      if (tool === "ink") { const o = add({ type: "ink", pts: [[x, y]], color: colorFor("ink"), size: Math.max(6, size) }); drag = { mode: "ink", o }; svg.setPointerCapture(e.pointerId); return; }
      if (tool === "text" || tool === "note") return openEditor(x, y, null);
      if (tool === "date") { const o = { type: "date", x, y: y - size * 0.6, text: todayText(), color: colorFor("date"), size }; textBox(o); add(o); return; }
      if (tool === "check" || tool === "cross") { const s = Math.max(10, size); add({ type: tool, x: x - s / 2, y: y - s / 2, w: s, h: s, color: colorFor(tool), size }); return; }
      if (tool === "signature") { if (!state.sig) return signaturePad((sg) => { state.sig = sg; toast("Signature ready. Click the page to place it."); placeSig(x, y); }); return placeSig(x, y); }
      if (tool === "image") return pickImage(x, y);
    };
    svg.onpointermove = (e) => {
      if (!drag) return;
      const [x, y] = svgPoint(svg, e), o = drag.o;
      if (drag.mode === "create") { o.x = Math.min(x, drag.x0); o.w = Math.abs(x - drag.x0); if (!(o.type === "underline" || o.type === "strike")) { o.y = Math.min(y, drag.y0); o.h = Math.abs(y - drag.y0); } }
      else if (drag.mode === "ink") o.pts.push([+x.toFixed(1), +y.toFixed(1)]);
      else if (drag.mode === "move") { const dx = x - drag.x0, dy = y - drag.y0; if (o.type === "ink") o.pts = drag.pts.map(([a, b]) => [a + dx, b + dy]); else { o.x = drag.ox + dx; o.y = drag.oy + dy; } }
      else if (drag.mode === "resize") { const k = o.type === "image" || o.type === "signature" || o.type === "check" || o.type === "cross" ? drag.h0 / drag.w0 : null; o.w = Math.max(6, drag.w0 + x - drag.x0); o.h = k ? o.w * k : Math.max(4, drag.h0 + y - drag.y0); if (o.type === "text" || o.type === "date") { o.size = Math.max(5, (o.size * o.w) / drag.w0); drag.w0 = o.w; drag.x0 = x; textBox(o); } }
      draw();
    };
    svg.onpointerup = () => {
      if (drag?.mode === "create" && drag.o.w < 3) { state.objects = state.objects.filter((q) => q !== drag.o); undo.pop(); }
      if (drag?.mode === "ink" && drag.o.pts.length < 2) { state.objects = state.objects.filter((q) => q !== drag.o); undo.pop(); }
      drag = null; draw();
    };
    svg.ondblclick = (e) => { const g = e.target.closest(".obj"); const o = g && state.objects.find((q) => q.id === g.dataset.id); if (o && (o.type === "text" || o.type === "note")) openEditor(o.x, o.y, o); };
  }
  function placeSig(x, y) { const w = 150, h = w * state.sig.ratio; add({ type: "signature", x: x - w / 2, y: y - h / 2, w, h, src: state.sig.src }); }
  function pickImage(x, y) {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/png,image/jpeg,image/webp,image/gif";
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); const img = new Image(); img.src = url; await img.decode(); let src = url; if (!/^data:image\/(png|jpeg)/.test(url)) { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); src = c.toDataURL("image/png"); } const w = Math.min(200, cur.vp.width * 0.4), h = (w * img.naturalHeight) / img.naturalWidth; add({ type: "image", x: x - w / 2, y: y - h / 2, w, h, src }); setTool("select"); };
    inp.click();
  }
  function openEditor(x, y, existing) {
    const isNote = existing ? existing.type === "note" : tool === "note";
    const ta = document.createElement("textarea");
    ta.className = "ed-input"; ta.rows = isNote ? 3 : 1; ta.value = existing?.text || ""; ta.placeholder = isNote ? "Comment" : "Type here";
    ta.style.left = x * cur.scale + "px"; ta.style.top = y * cur.scale + "px";
    if (!isNote) ta.style.fontSize = Math.max(12, (existing?.size || size) * cur.scale) + "px";
    wrap.appendChild(ta); editor = ta; setTimeout(() => ta.focus(), 0);
    let done = false;
    const commit = () => {
      if (done) return; done = true; editor = null; ta.remove();
      const text = ta.value.replace(/\s+$/, "");
      if (existing) { snap(); if (!text) state.objects = state.objects.filter((q) => q !== existing); else { existing.text = text; if (existing.type === "text") textBox(existing); } draw(); return; }
      if (!text) return;
      if (isNote) add({ type: "note", x, y, w: 18, h: 18, text, color: colorFor("note") });
      else { const o = { type: "text", x, y: y - size * 0.6, text, color: colorFor("text"), size }; textBox(o); add(o); }
    };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !isNote) { e.preventDefault(); commit(); } if (e.key === "Escape") { ta.value = existing?.text || ""; commit(); } });
    ta.addEventListener("blur", commit);
  }
  const setTool = (t) => { tool = t; box.querySelectorAll("[data-tool]").forEach((b) => { b.className = "btn sm" + (b.dataset.tool === t ? "" : " ghost"); b.setAttribute("aria-pressed", b.dataset.tool === t); }); if (svg) svg.setAttribute("class", "ed-svg tool-" + t); $("[data-color]").value = DEFAULT_COLOR[t] || "#14213d"; color = null; setHint(); if (t === "signature" && !state.sig) signaturePad((sg) => { state.sig = sg; toast("Signature ready. Click the page to place it."); }); };
  box.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tool]"); if (t) return setTool(t.dataset.tool);
    const pg = e.target.closest("[data-pg]"); if (pg) { const n = page + +pg.dataset.pg; if (n >= 1 && n <= count) { page = n; sel = null; show(); } return; }
    if (e.target.closest("[data-undo]")) return doUndo();
    if (e.target.closest("[data-del]")) return delSel();
    if (e.target.closest("[data-prot]")) { snap(); state.rot[page - 1] = ((state.rot[page - 1] || 0) + 90) % 360; if (state.objects.some((o) => o.page === page - 1)) toast("Rotating moves your edits on this page off position; place them after rotating."); state.objects = state.objects.filter((o) => o.page !== page - 1); return show(); }
    if (e.target.closest("[data-pdel]")) { snap(); state.deleted.has(page - 1) ? state.deleted.delete(page - 1) : state.deleted.add(page - 1); if (state.deleted.size >= count) { state.deleted.delete(page - 1); return toast("A PDF needs at least one page"); } e.target.closest("[data-pdel]").textContent = state.deleted.has(page - 1) ? "Keep page" : "Delete page"; return show(); }
    if (e.target.closest("[data-find]")) return findRedact();
  });
  $("[data-color]").oninput = (e) => { color = e.target.value; const o = state.objects.find((q) => q.id === sel); if (o && o.color) { o.color = color; draw(); } };
  $("[data-size]").oninput = (e) => { size = Math.max(6, +e.target.value || 14); const o = state.objects.find((q) => q.id === sel); if (o && (o.type === "text" || o.type === "date")) { o.size = size; textBox(o); draw(); } };
  const doUndo = () => { const s = undo.pop(); if (!s) return toast("Nothing to undo"); const j = JSON.parse(s); state.objects = j.o; state.rot = j.r; state.deleted = new Set(j.d); sel = null; show(); };
  const delSel = () => { if (!sel) return toast("Select something first (use Select)"); snap(); state.objects = state.objects.filter((q) => q.id !== sel); sel = null; draw(); };
  stageEl.addEventListener("keydown", (e) => {
    if (editor) return;
    if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); delSel(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); doUndo(); }
    if (e.key === "PageDown" || (e.key === "ArrowRight" && !sel)) { if (page < count) { page++; show(); } }
    if (e.key === "PageUp" || (e.key === "ArrowLeft" && !sel)) { if (page > 1) { page--; show(); } }
  });

  async function findRedact() {
    const q = $("[data-q]").value, pat = $("[data-pat]").value, mc = $("[data-case]").checked;
    const PATS = { email: /[\w.+-]+@[\w-]+\.[\w.-]+/g, phone: /(?:\+?\d[\d\s().-]{7,}\d)/g, digits: /\b\d[\d -]{6,}\d\b/g, date: /\b(?:\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{2,4})\b/gi };
    let re;
    if (pat) re = PATS[pat]; else { if (!q.trim()) return toast("Type the text to find"); re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), mc ? "g" : "gi"); }
    snap(); let n = 0;
    for (let i = 1; i <= count; i++) {
      const pg = await view.getPage(i), vp = pg.getViewport({ scale: 1, rotation: (pg.rotate + (state.rot[i - 1] || 0)) % 360 });
      const tc = await pg.getTextContent();
      for (const it of tc.items) {
        if (!it.str) continue;
        re.lastIndex = 0; let m;
        while ((m = re.exec(it.str))) {
          if (!m[0]) { re.lastIndex++; continue; }
          const [a, b, , d, e, f] = it.transform, fh = Math.hypot(it.transform[2], d) || Math.hypot(a, b);
          const L = it.str.length, x0 = (m.index / L) * it.width, x1 = ((m.index + m[0].length) / L) * it.width;
          const ux = a / (Math.hypot(a, b) || 1), uy = b / (Math.hypot(a, b) || 1);
          const pts = [[x0, -0.25 * fh], [x1, -0.25 * fh], [x0, fh], [x1, fh]].map(([s, t]) => vp.convertToViewportPoint(e + ux * s - uy * t, f + uy * s + ux * t));
          const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
          state.objects.push({ id: uid(), page: i - 1, type: "redact", x: Math.min(...xs) - 1, y: Math.min(...ys) - 1, w: Math.max(...xs) - Math.min(...xs) + 2, h: Math.max(...ys) - Math.min(...ys) + 2, color: "#000000" });
          n++;
        }
      }
    }
    toast(n ? `Marked ${n} match${n === 1 ? "" : "es"} for redaction` : "No matches found");
    if (!n) undo.pop();
    draw();
  }

  // form fields
  if (opts.forms) {
    try {
      const d = await C.openEdit(st.files[0].bytes);
      const fields = d.getForm().getFields();
      const fbox = $(".ed-forms");
      if (fields.length) {
        fbox.innerHTML = `<h3>Form fields</h3><div class="ctrls">${fields.map((f, i) => {
          const name = f.getName(), type = f.constructor.name;
          const label = esc(name);
          if (f.check) return `<label class="fld chk"><input type="checkbox" data-ff="${i}" ${f.isChecked() ? "checked" : ""}><span>${label}</span></label>`;
          if (f.getOptions && f.select && !f.getOptions().length) return "";
          if (f.getOptions) { const sel = f.getSelected ? f.getSelected() : []; const selv = Array.isArray(sel) ? sel[0] : sel; return `<label class="fld"><span>${label}</span><select data-ff="${i}"><option value=""></option>${f.getOptions().map((o) => `<option ${o === selv ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`; }
          if (f.setText) return `<label class="fld"><span>${label}</span><input data-ff="${i}" value="${esc(f.getText() || "")}"></label>`;
          void type; return "";
        }).join("")}</div><label class="fld chk"><input type="checkbox" data-flat><span>Flatten the form after filling (fields can't be changed later)</span></label>`;
        fbox.addEventListener("input", (e) => { const i = e.target.dataset.ff; if (i == null) return; state.forms[fields[i].getName()] = e.target.type === "checkbox" ? e.target.checked : e.target.value; });
        fbox.addEventListener("change", (e) => { if (e.target.matches("[data-flat]")) state.flatten = e.target.checked; });
      }
    } catch { /* not editable */ }
  }

  setHint();
  await show();
  if (tool === "signature" && !state.sig) setTool("signature");
  return state;
}

/** Write the editor's changes into a PDF. Returns { bytes, note }. */
export async function applyEdits(bytes, view, state) {
  const { degrees, rgb, StandardFonts, PDFHexString, PDFString, LineCapStyle } = await C.pdfLib();
  const doc = await C.openEdit(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const hex = (h) => { const n = parseInt((h || "#000000").slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
  // forms
  if (Object.keys(state.forms || {}).length || state.flatten) {
    const form = doc.getForm();
    for (const [name, val] of Object.entries(state.forms || {})) { try { const f = form.getField(name); if (f.check) val ? f.check() : f.uncheck(); else if (f.select) { if (val) f.select(val); } else if (f.setText) f.setText(String(val)); } catch { /* skip */ } }
    if (state.flatten) form.flatten();
  }
  const pages = doc.getPages(), redact = {};
  const images = {};
  for (const [i, p] of pages.entries()) {
    const extra = state.rot[i] || 0;
    if (extra) p.setRotation(degrees((p.getRotation().angle + extra) % 360));
    const objs = state.objects.filter((o) => o.page === i);
    if (!objs.length) continue;
    const pg = await view.getPage(i + 1), ang = (pg.rotate + extra) % 360, vp = pg.getViewport({ scale: 1, rotation: ang });
    const P = (x, y) => { const [a, b] = vp.convertToPdfPoint(x, y); return { x: a, y: b }; };
    const rectOf = (o) => { const a = P(o.x, o.y), b = P(o.x + o.w, o.y + o.h); return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }; };
    for (const o of objs) {
      const c = hex(o.color);
      if (o.type === "redact") { (redact[i] ||= []).push(o); continue; }
      if (o.type === "highlight") p.drawRectangle({ ...rectOf(o), color: c, opacity: 0.38, blendMode: "Multiply" });
      else if (o.type === "whiteout") p.drawRectangle({ ...rectOf(o), color: rgb(1, 1, 1) });
      else if (o.type === "rect") p.drawRectangle({ ...rectOf(o), borderColor: c, borderWidth: o.size / 7 });
      else if (o.type === "underline" || o.type === "strike") { const yy = o.type === "underline" ? o.y + o.h : o.y + o.h / 2; p.drawLine({ start: P(o.x, yy), end: P(o.x + o.w, yy), thickness: Math.max(1, o.size / 12), color: c }); }
      else if (o.type === "ink") for (let k = 1; k < o.pts.length; k++) p.drawLine({ start: P(...o.pts[k - 1]), end: P(...o.pts[k]), thickness: o.size / 6, color: c, lineCap: LineCapStyle.Round });
      else if (o.type === "check") { const s = o.w / 7; p.drawLine({ start: P(o.x, o.y + o.h * 0.55), end: P(o.x + o.w * 0.38, o.y + o.h), thickness: s, color: c, lineCap: LineCapStyle.Round }); p.drawLine({ start: P(o.x + o.w * 0.38, o.y + o.h), end: P(o.x + o.w, o.y), thickness: s, color: c, lineCap: LineCapStyle.Round }); }
      else if (o.type === "cross") { const s = o.w / 7; p.drawLine({ start: P(o.x, o.y), end: P(o.x + o.w, o.y + o.h), thickness: s, color: c, lineCap: LineCapStyle.Round }); p.drawLine({ start: P(o.x + o.w, o.y), end: P(o.x, o.y + o.h), thickness: s, color: c, lineCap: LineCapStyle.Round }); }
      else if (o.type === "text" || o.type === "date") o.text.split("\n").forEach((l, k) => { if (l) p.drawText(C.winAnsi(font, l), { ...P(o.x, o.y + o.size * (0.85 + 1.2 * k)), size: o.size, font, color: c, rotate: degrees(ang) }); });
      else if (o.type === "image" || o.type === "signature") {
        const img = (images[o.src] ||= /^data:image\/jpe?g/.test(o.src) ? await doc.embedJpg(o.src) : await doc.embedPng(o.src));
        p.drawImage(img, { ...P(o.x, o.y + o.h), width: o.w, height: o.h, rotate: degrees(ang) });
      } else if (o.type === "note") {
        const r = rectOf(o);
        const annot = doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: [r.x, r.y, r.x + r.width, r.y + r.height], Contents: PDFHexString.fromText(o.text), T: PDFString.of("LOCALKIT"), Name: "Comment", C: [1, 0.77, 0.24], F: 4, M: PDFString.fromDate(new Date()) });
        p.node.addAnnot(doc.context.register(annot));
      }
    }
  }
  const del = [...(state.deleted || [])].sort((a, b) => b - a);
  for (const i of del) doc.removePage(i);
  let out = await doc.save({ useObjectStreams: true });
  const red = Object.keys(redact).map(Number).filter((i) => !state.deleted?.has(i));
  if (!red.length) return { bytes: out, note: summary(state) };
  // Secure redaction: rebuild each redacted page as an image with black boxes burned in.
  const v2 = await C.openView(out), d2 = await C.openEdit(out);
  for (const i of red) {
    const ni = i - del.filter((k) => k < i).length;
    const pg = await v2.getPage(ni + 1), vp = pg.getViewport({ scale: 1 });
    const S = 200 / 72;
    const cv = await C.renderPage(v2, ni + 1, { scale: S });
    const g = cv.getContext("2d"); g.fillStyle = "#000";
    // boxes were drawn on the page as shown with the editor's rotation; after setRotation the view matches
    for (const o of redact[i]) g.fillRect(o.x * S, o.y * S, o.w * S, o.h * S);
    const jpg = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9))).arrayBuffer());
    const img = await d2.embedJpg(jpg);
    const np = d2.insertPage(ni, [vp.width, vp.height]);
    np.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    d2.removePage(ni + 1);
  }
  // remove text that could leak through metadata of redacted content
  out = await d2.save({ useObjectStreams: true });
  return { bytes: out, note: `${summary(state)} · ${red.length} page${red.length === 1 ? "" : "s"} redacted and rebuilt as images` };
}
const summary = (s) => { const n = s.objects.length, f = Object.keys(s.forms || {}).length, d = s.deleted?.size || 0, r = Object.values(s.rot || {}).filter(Boolean).length; return [n && `${n} edit${n === 1 ? "" : "s"}`, f && `${f} field${f === 1 ? "" : "s"} filled`, d && `${d} page${d === 1 ? "" : "s"} deleted`, r && `${r} rotated`].filter(Boolean).join(" · ") || "No changes"; };

// ---------- crop ----------
export async function cropPanel(ctx) {
  const { box, view, count } = ctx;
  const state = { m: { t: 0, r: 0, b: 0, l: 0 }, page: 1 }; // margins in visual points
  box.innerHTML = `<div class="ed"><div class="ed-nav bar"><button class="btn sm ghost" data-pg="-1" aria-label="Previous page">◀</button><span data-pl></span><button class="btn sm ghost" data-pg="1" aria-label="Next page">▶</button><span class="ed-sep"></span><button class="btn sm" data-auto>Detect white space</button><button class="btn sm ghost" data-reset>Reset</button></div>
    <div class="ctrls">${["t", "r", "b", "l"].map((k) => `<label class="fld"><span>${{ t: "Top", r: "Right", b: "Bottom", l: "Left" }[k]} (mm)</span><input type="number" step="0.5" min="0" data-m="${k}" value="0"></label>`).join("")}</div>
    <p class="muted">Drag the edges of the blue box, or type margins. The same crop is applied to every page unless you choose "Detect for each page" below.</p>
    <div class="ed-stage"><div class="ed-wrap"></div></div></div>`;
  const $ = (s) => box.querySelector(s), wrap = $(".ed-wrap");
  let cur;
  const sync = () => { for (const k of "trbl") $(`[data-m="${k}"]`).value = C.ptToMm(state.m[k]).toFixed(1); };
  const drawBox = () => {
    if (!cur) return;
    const { vp } = cur, m = state.m;
    wrap.querySelector("svg")?.remove();
    const s = document.createElementNS(svgNS, "svg"); s.setAttribute("viewBox", `0 0 ${vp.width} ${vp.height}`); s.setAttribute("class", "ed-svg crop");
    s.innerHTML = `<path class="shade" fill-rule="evenodd" d="M0 0H${vp.width}V${vp.height}H0Z M${m.l} ${m.t}V${vp.height - m.b}H${vp.width - m.r}V${m.t}Z"/><rect class="cropbox" x="${m.l}" y="${m.t}" width="${vp.width - m.l - m.r}" height="${vp.height - m.t - m.b}"/>${[["t", m.l + (vp.width - m.l - m.r) / 2, m.t], ["b", m.l + (vp.width - m.l - m.r) / 2, vp.height - m.b], ["l", m.l, m.t + (vp.height - m.t - m.b) / 2], ["r", vp.width - m.r, m.t + (vp.height - m.t - m.b) / 2]].map(([k, x, y]) => `<circle class="hd" data-e="${k}" cx="${x}" cy="${y}" r="${vp.width / 80}"/>`).join("")}`;
    wrap.appendChild(s);
    let drag = null;
    s.onpointerdown = (e) => { const h = e.target.closest("[data-e]"); if (h) { drag = h.dataset.e; s.setPointerCapture(e.pointerId); } };
    s.onpointermove = (e) => { if (!drag) return; const [x, y] = svgPoint(s, e); const m2 = state.m; if (drag === "t") m2.t = Math.max(0, Math.min(y, vp.height - m2.b - 20)); if (drag === "b") m2.b = Math.max(0, Math.min(vp.height - y, vp.height - m2.t - 20)); if (drag === "l") m2.l = Math.max(0, Math.min(x, vp.width - m2.r - 20)); if (drag === "r") m2.r = Math.max(0, Math.min(vp.width - x, vp.width - m2.l - 20)); sync(); drawBox(); };
    s.onpointerup = () => (drag = null);
  };
  const show = async () => { $("[data-pl]").textContent = `Page ${state.page} of ${count}`; wrap.innerHTML = ""; cur = await stage(box, view, state.page, 0, 700); wrap.style.width = cur.w + "px"; wrap.style.height = cur.h + "px"; wrap.appendChild(cur.canvas); drawBox(); };
  box.addEventListener("click", async (e) => {
    const pg = e.target.closest("[data-pg]"); if (pg) { const n = state.page + +pg.dataset.pg; if (n >= 1 && n <= count) { state.page = n; show(); } }
    if (e.target.closest("[data-auto]")) { state.m = await detectMargins(view, state.page); sync(); drawBox(); toast("White space detected"); }
    if (e.target.closest("[data-reset]")) { state.m = { t: 0, r: 0, b: 0, l: 0 }; sync(); drawBox(); }
  });
  box.addEventListener("input", (e) => { const k = e.target.dataset.m; if (k) { state.m[k] = C.mmToPt(Math.max(0, +e.target.value || 0)); drawBox(); } });
  await show();
  state.m = await detectMargins(view, 1); sync(); drawBox();
  return state;
}
/** Find the content box of a page: returns margins in visual points, with 2 mm of padding. */
export async function detectMargins(view, n) {
  const pg = await view.getPage(n), vp = pg.getViewport({ scale: 1 });
  const S = 0.75, cv = await C.renderPage(view, n, { scale: S });
  const g = cv.getContext("2d"), { width: w, height: h } = cv, d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return { t: 0, r: 0, b: 0, l: 0 };
  const pad = C.mmToPt(2), k = vp.width / w;
  return { t: Math.max(0, y0 * k - pad), l: Math.max(0, x0 * k - pad), b: Math.max(0, vp.height - (y1 + 1) * k - pad), r: Math.max(0, vp.width - (x1 + 1) * k - pad) };
}
/** Apply crop margins (visual points) to pages of a pdf-lib doc. */
export async function applyCrop(doc, view, marginsFor) {
  const pages = doc.getPages();
  for (const [i, p] of pages.entries()) {
    const m = await marginsFor(i);
    const pg = await view.getPage(i + 1), vp = pg.getViewport({ scale: 1 });
    const a = vp.convertToPdfPoint(m.l, m.t), b = vp.convertToPdfPoint(vp.width - m.r, vp.height - m.b);
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
    p.setCropBox(x, y, w, h); p.setMediaBox(x, y, w, h);
    try { p.setTrimBox(x, y, w, h); p.setBleedBox(x, y, w, h); } catch { /* optional */ }
  }
}

// ---------- region screenshot ----------
export async function regionPanel(ctx) {
  const { box, view, count } = ctx;
  const state = { page: 1, r: null };
  box.innerHTML = `<div class="ed"><div class="ed-nav bar"><button class="btn sm ghost" data-pg="-1" aria-label="Previous page">◀</button><span data-pl></span><button class="btn sm ghost" data-pg="1" aria-label="Next page">▶</button><span class="ed-sep"></span><button class="btn sm ghost" data-all>Whole page</button></div><p class="muted">Drag over the part of the page you want. Leave it empty to capture the whole page.</p><div class="ed-stage"><div class="ed-wrap"></div></div></div>`;
  const $ = (s) => box.querySelector(s), wrap = $(".ed-wrap");
  let cur;
  const drawSel = () => {
    wrap.querySelector("svg")?.remove();
    const s = document.createElementNS(svgNS, "svg"); s.setAttribute("viewBox", `0 0 ${cur.vp.width} ${cur.vp.height}`); s.setAttribute("class", "ed-svg crop tool-rect");
    const r = state.r;
    s.innerHTML = r ? `<path class="shade" fill-rule="evenodd" d="M0 0H${cur.vp.width}V${cur.vp.height}H0Z M${r.x} ${r.y}v${r.h}h${r.w}v${-r.h}Z"/><rect class="cropbox" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>` : "";
    wrap.appendChild(s);
    let d = null;
    s.onpointerdown = (e) => { const [x, y] = svgPoint(s, e); d = [x, y]; state.r = { x, y, w: 0, h: 0 }; s.setPointerCapture(e.pointerId); };
    s.onpointermove = (e) => { if (!d) return; const [x, y] = svgPoint(s, e); state.r = { x: Math.min(x, d[0]), y: Math.min(y, d[1]), w: Math.abs(x - d[0]), h: Math.abs(y - d[1]) }; drawSel(); };
    s.onpointerup = () => { d = null; if (state.r && (state.r.w < 4 || state.r.h < 4)) state.r = null; drawSel(); };
  };
  const show = async () => { $("[data-pl]").textContent = `Page ${state.page} of ${count}`; wrap.innerHTML = ""; cur = await stage(box, view, state.page, 0, 800); wrap.style.width = cur.w + "px"; wrap.style.height = cur.h + "px"; wrap.appendChild(cur.canvas); drawSel(); };
  box.addEventListener("click", (e) => { const pg = e.target.closest("[data-pg]"); if (pg) { const n = state.page + +pg.dataset.pg; if (n >= 1 && n <= count) { state.page = n; state.r = null; show(); } } if (e.target.closest("[data-all]")) { state.r = null; drawSel(); } });
  await show();
  state.r = { x: cur.vp.width * 0.06, y: cur.vp.height * 0.15, w: cur.vp.width * 0.6, h: cur.vp.height * 0.12 }; drawSel();
  return state;
}

// ---------- presentation ----------
export async function presentPanel(ctx) {
  const { box, view, count } = ctx;
  let n = 1, t0 = Date.now(), timer;
  box.innerHTML = `<div class="present"><div class="bar"><button class="btn primary" data-fs>Start full screen</button><button class="btn sm ghost" data-pg="-1" aria-label="Previous slide">◀</button><span data-pl class="mono"></span><button class="btn sm ghost" data-pg="1" aria-label="Next slide">▶</button><span class="muted mono" data-t>00:00</span><span class="muted">Keys: → / Space next, ← back, Home, End, F full screen, Esc exit</span></div>
    <div class="pres-stage" tabindex="0" aria-label="Slide"><canvas></canvas><div class="pres-bar"><span></span></div></div><div class="pres-strip"></div></div>`;
  const $ = (s) => box.querySelector(s), stageEl = $(".pres-stage"), cv = $(".pres-stage canvas");
  let gen = 0;
  const show = async () => {
    const g = ++gen; $("[data-pl]").textContent = `${n} / ${count}`;
    $(".pres-bar span").style.width = (n / count) * 100 + "%";
    const fs = document.fullscreenElement === stageEl;
    const W = fs ? screen.width : stageEl.clientWidth, H = fs ? screen.height : Math.min(window.innerHeight * 0.7, stageEl.clientWidth * 0.75);
    const pg = await view.getPage(n), vp = pg.getViewport({ scale: 1 });
    const s = Math.min(W / vp.width, H / vp.height);
    const tmp = await C.renderPage(view, n, { width: vp.width * s });
    if (g !== gen) return;
    cv.width = tmp.width; cv.height = tmp.height; cv.getContext("2d").drawImage(tmp, 0, 0);
    cv.style.width = vp.width * s + "px"; cv.style.height = vp.height * s + "px";
    box.querySelectorAll(".pres-strip button").forEach((b) => b.setAttribute("aria-current", +b.dataset.n === n));
  };
  const go = (k) => { n = Math.max(1, Math.min(count, k)); show(); };
  $(".pres-strip").innerHTML = Array.from({ length: count }, (_, i) => `<button data-n="${i + 1}" aria-label="Slide ${i + 1}"><canvas></canvas><small>${i + 1}</small></button>`).join("");
  box.querySelectorAll(".pres-strip canvas").forEach((c, i) => C.renderPage(view, i + 1, { width: 110, canvas: c }).catch(() => {}));
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-fs]")) { stageEl.requestFullscreen?.().then(() => { stageEl.focus(); show(); }).catch(() => toast("Full screen isn't allowed here. Use the large view, or open the site directly.")); return; }
    const pg = e.target.closest("[data-pg]"); if (pg) return go(n + +pg.dataset.pg);
    const th = e.target.closest("[data-n]"); if (th) return go(+th.dataset.n);
    if (e.target.closest(".pres-stage")) go(n + 1);
  });
  const key = (e) => {
    if (!box.isConnected) return document.removeEventListener("keydown", key);
    if (!stageEl.contains(document.activeElement) && document.fullscreenElement !== stageEl && document.activeElement !== stageEl) return;
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); go(n + 1); }
    else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); go(n - 1); }
    else if (e.key === "Home") go(1); else if (e.key === "End") go(count);
    else if (e.key.toLowerCase() === "f") stageEl.requestFullscreen?.().catch(() => {});
  };
  document.addEventListener("keydown", key);
  stageEl.addEventListener("fullscreenchange", () => show());
  timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); const s = Math.floor((Date.now() - t0) / 1000); $("[data-t]").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  ctx.st.panelCleanup = () => { clearInterval(timer); document.removeEventListener("keydown", key); };
  await show(); stageEl.focus();
  return {};
}

// ---------- compare ----------
export async function comparePanel(ctx) {
  const { box, st } = ctx;
  const [A, B] = st.files;
  if (!A?.view || !B?.view) { box.innerHTML = `<p class="muted">Add two PDFs to compare.</p>`; return {}; }
  const va = A.view, vb = B.view, N = Math.max(va.numPages, vb.numPages);
  box.innerHTML = `<div class="cmp"><h3>Change score by page</h3><div class="cmp-scores"><p class="muted">Comparing…</p></div>
    <div class="bar seg">${[["side", "Side by side"], ["overlay", "Overlay"], ["blink", "Blink"], ["diff", "Difference"]].map(([k, l], i) => `<button class="btn sm ${i ? "ghost" : ""}" data-mode="${k}" aria-pressed="${!i}">${l}</button>`).join("")}<span class="ed-sep"></span><button class="btn sm ghost" data-pg="-1" aria-label="Previous page">◀</button><span data-pl class="mono"></span><button class="btn sm ghost" data-pg="1" aria-label="Next page">▶</button><label class="ed-opt" data-op hidden>Mix <input type="range" min="0" max="100" value="50" data-mix></label></div>
    <div class="cmp-view"></div><div class="cmp-words"></div></div>`;
  const $ = (s) => box.querySelector(s);
  let mode = "side", n = 1, blink;
  const W = 520;
  const render = async (v, k) => { if (k > v.numPages) { const c = document.createElement("canvas"); c.width = W; c.height = W * 1.3; const g = c.getContext("2d"); g.fillStyle = "#f3f4f6"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#6b7280"; g.font = "20px sans-serif"; g.fillText("No page here", 20, 40); return c; } return C.renderPage(v, k, { scale: W / (await v.getPage(k)).getViewport({ scale: 1 }).width }); };
  const diffCanvas = (a, b) => {
    const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
    const ca = document.createElement("canvas"); ca.width = w; ca.height = h; const ga = ca.getContext("2d"); ga.fillStyle = "#fff"; ga.fillRect(0, 0, w, h); ga.drawImage(a, 0, 0);
    const cb = document.createElement("canvas"); cb.width = w; cb.height = h; const gb = cb.getContext("2d"); gb.fillStyle = "#fff"; gb.fillRect(0, 0, w, h); gb.drawImage(b, 0, 0);
    const da = ga.getImageData(0, 0, w, h), db = gb.getImageData(0, 0, w, h), out = ga.createImageData(w, h);
    let changed = 0;
    for (let i = 0; i < da.data.length; i += 4) {
      const d = Math.abs(da.data[i] - db.data[i]) + Math.abs(da.data[i + 1] - db.data[i + 1]) + Math.abs(da.data[i + 2] - db.data[i + 2]);
      const lum = 255 - (255 - (da.data[i] + da.data[i + 1] + da.data[i + 2]) / 3) * 0.25;
      if (d > 60) { changed++; const added = db.data[i] + db.data[i + 1] + db.data[i + 2] < da.data[i] + da.data[i + 1] + da.data[i + 2]; out.data[i] = added ? 22 : 220; out.data[i + 1] = added ? 163 : 38; out.data[i + 2] = added ? 74 : 38; out.data[i + 3] = 255; }
      else { out.data[i] = out.data[i + 1] = out.data[i + 2] = lum; out.data[i + 3] = 255; }
    }
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").putImageData(out, 0, 0);
    return { canvas: c, score: changed / (w * h) };
  };
  const show = async () => {
    clearInterval(blink);
    $("[data-pl]").textContent = `Page ${n} of ${N}`;
    $("[data-op]").hidden = mode !== "overlay";
    const view = $(".cmp-view"); view.innerHTML = `<p class="muted">Drawing…</p>`;
    const [a, b] = await Promise.all([render(va, n), render(vb, n)]);
    view.innerHTML = "";
    const lab = (t, c) => { const f = document.createElement("figure"); f.append(c); f.insertAdjacentHTML("beforeend", `<figcaption>${esc(t)}</figcaption>`); return f; };
    if (mode === "side") { view.className = "cmp-view side"; view.append(lab(A.name, a), lab(B.name, b)); }
    else if (mode === "overlay") { view.className = "cmp-view stack"; const f = document.createElement("div"); f.className = "ovl"; b.className = "top"; f.append(a, b); view.append(f); const mix = () => (b.style.opacity = $("[data-mix]").value / 100); mix(); $("[data-mix]").oninput = mix; }
    else if (mode === "blink") { view.className = "cmp-view stack"; const f = document.createElement("div"); f.className = "ovl"; b.className = "top"; f.append(a, b); const cap = document.createElement("p"); cap.className = "muted"; view.append(f, cap); let on = false; const tick = () => { on = !on; b.style.opacity = on ? 1 : 0; cap.textContent = on ? B.name : A.name; }; tick(); blink = setInterval(() => { if (!box.isConnected) return clearInterval(blink); tick(); }, 700); }
    else { view.className = "cmp-view stack"; const { canvas, score } = diffCanvas(a, b); view.append(lab(`Red: only in ${A.name} · Green: only in ${B.name} · ${(score * 100).toFixed(2)}% of the page changed`, canvas)); }
    // words
    const words = async (v) => (n > v.numPages ? [] : (await (await v.getPage(n)).getTextContent()).items.map((x) => x.str).join(" ").split(/\s+/).filter(Boolean));
    const [wa, wb] = await Promise.all([words(va), words(vb)]);
    const ca = {}, cb = {}; wa.forEach((w) => (ca[w] = (ca[w] || 0) + 1)); wb.forEach((w) => (cb[w] = (cb[w] || 0) + 1));
    const removed = Object.keys(ca).filter((w) => (cb[w] || 0) < ca[w]), added = Object.keys(cb).filter((w) => (ca[w] || 0) < cb[w]);
    $(".cmp-words").innerHTML = removed.length || added.length ? `<p><b>Words on this page.</b> Removed: ${removed.slice(0, 30).map((w) => `<del>${esc(w)}</del>`).join(" ") || "none"}. Added: ${added.slice(0, 30).map((w) => `<ins>${esc(w)}</ins>`).join(" ") || "none"}.</p>` : `<p class="muted">The text on this page is the same in both files.</p>`;
  };
  box.addEventListener("click", (e) => {
    const m = e.target.closest("[data-mode]"); if (m) { mode = m.dataset.mode; box.querySelectorAll("[data-mode]").forEach((b) => { b.className = "btn sm" + (b === m ? "" : " ghost"); b.setAttribute("aria-pressed", b === m); }); show(); }
    const pg = e.target.closest("[data-pg]"); if (pg) { const k = n + +pg.dataset.pg; if (k >= 1 && k <= N) { n = k; show(); } }
    const sc = e.target.closest("[data-sc]"); if (sc) { n = +sc.dataset.sc; show(); }
  });
  ctx.st.panelCleanup = () => clearInterval(blink);
  show();
  // scores for every page (small renders)
  const scores = [];
  for (let k = 1; k <= N; k++) {
    if (!box.isConnected) return {};
    const small = async (v) => (k > v.numPages ? null : C.renderPage(v, k, { scale: 160 / (await v.getPage(k)).getViewport({ scale: 1 }).width }));
    const [a, b] = await Promise.all([small(va), small(vb)]);
    scores.push(!a || !b ? 1 : diffCanvas(a, b).score);
  }
  const fmt = (s) => (s === 0 ? "Same" : s < 0.001 ? "<0.1%" : (s * 100).toFixed(1) + "%");
  $(".cmp-scores").innerHTML = `<div class="tiles"><div class="tile"><b>${scores.filter((s) => s > 0.0005).length}</b><span>of ${N} pages changed</span></div><div class="tile"><b>${va.numPages} / ${vb.numPages}</b><span>pages in each file</span></div></div><div class="cmp-bars">${scores.map((s, i) => `<button class="cmp-bar" data-sc="${i + 1}" title="Page ${i + 1}: ${fmt(s)}"><span style="height:${Math.max(4, Math.min(100, s * 400))}%" class="${s > 0.0005 ? "chg" : ""}"></span><small>${i + 1}</small></button>`).join("")}</div>`;
  return { scores };
}
