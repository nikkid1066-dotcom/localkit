// Image tools workbench. One shared UI for every image tool: add images → set options (live preview) → pick format and
// quality → save. One image downloads directly; several go into a ZIP. Tool definitions: js/lib/img-tools.js.
import { html, esc, copy, download, bytes as fmtBytes, controls, dropzone, toast, debounce } from "../ui.js";
import { canvas, toCanvas, resize, decode, encode, canEncode, hasAlpha, zip, baseName, EXT, MIME, ctx2d, rgbHex, SAMPLES } from "../lib/img-core.js";
import { TOOLS as T1, startCamera } from "../lib/img-tools.js";
import { TOOLS2 } from "../lib/img-tools2.js";
const TOOLS = { ...T1, ...TOOLS2 };

export const IMPLEMENTED = Object.keys(TOOLS);
const PREVIEW_MAX = 1200;
const MAX_PIXELS = 120e6;

export default async function mount(root, { tool }) {
  const T = TOOLS[tool.id];
  const each = typeof T.each === "function" && !T.run;
  const st = { files: [], sel: 0, crop: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, regions: [], pt: { x: 0.5, y: tool.id === "add-text-to-image" ? 0.82 : tool.id === "circle-crop" ? 0.42 : 0.85 }, res: null, gen: 0, full: null };
  const el = html(`<div class="imgw">
    <div class="img-files"></div>
    <div class="img-opts"></div>
    <p class="status" role="status" id="ist"></p>
    <div class="img-view" hidden>
      <div class="img-stagewrap"><div class="img-stage"><div class="img-frame"><canvas id="icv" aria-label="Preview"></canvas><div class="img-ov"></div></div></div><div class="img-side" hidden><span class="muted">Result</span><canvas id="icv2"></canvas></div></div>
      <div class="img-node"></div>
    </div>
    <div class="img-thumbs"></div>
    <div class="bar img-save" hidden></div>
    <div class="img-info"></div>
    <div class="img-text"></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const status = (msg, cls = "") => { $("#ist").className = "status " + cls; $("#ist").textContent = msg; };
  const cv = $("#icv"), ov = $(".img-ov");

  // ----- options -----
  if (T.hint) $(".img-opts").insertAdjacentHTML("beforeend", `<p class="muted img-hint">${esc(T.hint)}</p>`);
  const ctl = T.fields?.length ? controls($(".img-opts"), T.fields) : null;
  const v = (id) => { const i = ctl?.el.querySelector("#" + CSS.escape(id)); if (!i) return undefined; return i.type === "checkbox" ? i.checked : i.type === "range" || i.type === "number" ? (i.value === "" ? 0 : Number(i.value)) : i.value; };
  ctl?.el.querySelectorAll("input[type=range]").forEach((r) => { const o = document.createElement("output"); o.textContent = r.value; r.after(o); r.addEventListener("input", () => (o.textContent = r.value)); });
  const rerender = debounce(() => render(), T.full ? 300 : 90);
  ctl?.el.addEventListener("input", (e) => { if (e.target.id === "ratio" && T.overlay === "crop") fitCropRatio(); rerender(); });
  ctl?.el.addEventListener("change", rerender);

  // ----- files -----
  if (T.files === "camera") {
    $(".img-files").innerHTML = `<div class="cam-box"><button class="btn primary" id="camgo">Start camera</button><p class="muted">Your camera stays on this device. Nothing is recorded or uploaded.</p></div>`;
    $("#camgo").onclick = async () => {
      try { st.stopCam?.(); st.stopCam = await startCamera($(".cam-box"), async (f) => { await setFiles([f]); toast("Photo taken"); }); }
      catch (err) { status(err.name === "NotAllowedError" ? "Camera permission was blocked. Allow camera access in your browser's address bar, or open this tool in its own browser tab." : "Can't start the camera here: " + (err.message || err.name) + ". If this page is embedded, open it in its own tab.", "bad"); }
    };
  } else if (T.files !== "none") {
    const many = T.files !== "one";
    dropzone($(".img-files"), { accept: T.accept || "image/*", multiple: many, label: many ? "Drop images here or choose them" : "Drop an image here or choose one", onFiles: (fl) => addFiles([...fl]) });
    $(".img-files").insertAdjacentHTML("beforeend", `<div class="pdf-flist img-flist"></div><div class="bar"><button class="btn sm ghost" id="smp">Try with a sample${many && T.files !== "two" ? "s" : ""}</button><label class="btn sm ghost" hidden id="paste-hint">Paste with Ctrl+V</label></div>`);
    $("#smp").onclick = () => loadSample();
    // paste from clipboard
    const onPaste = (e) => { if (!el.isConnected) return document.removeEventListener("paste", onPaste); const fs = [...(e.clipboardData?.files || [])].filter((f) => /^image\//.test(f.type)); if (fs.length && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); addFiles(fs.map((f, i) => new File([f], f.name && f.name !== "image.png" ? f.name : `pasted-${i + 1}.png`, { type: f.type }))); } };
    document.addEventListener("paste", onPaste);
  }

  async function addFiles(list) {
    const ok = list.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|svg|ico|heic|heif|tiff?)$/i.test(f.name));
    if (ok.length < list.length) toast(`${list.length - ok.length} file(s) skipped: not an image`);
    const read = await Promise.all(ok.map(async (f) => ({ name: f.name, type: f.type || MIME[(f.name.split(".").pop() || "").toLowerCase()] || "", size: f.size, bytes: new Uint8Array(await f.arrayBuffer()) })));
    await setFiles(T.files === "one" ? read.slice(0, 1) : T.files === "two" ? [...st.files, ...read].slice(-2) : [...st.files, ...read]);
  }
  async function loadSample() {
    status("Making a sample image on this device…");
    const s = typeof T.sample === "function" ? await T.sample() : await (SAMPLES[T.sample || (T.files === "one" ? "photo" : "photos")])();
    await setFiles(Array.isArray(s) ? s : [s]);
  }
  async function setFiles(list) {
    status(list.length ? `Opening ${list.length} image${list.length > 1 ? "s" : ""}…` : "");
    const out = [];
    for (const f of list) {
      if (f.bmp) { out.push(f); continue; }
      try {
        const d = await decode({ ...f, type: f.type });
        if (d.w * d.h > MAX_PIXELS) throw new Error(`${f.name} is too large (${(d.w * d.h / 1e6).toFixed(0)} MP)`);
        const k = Math.min(1, PREVIEW_MAX / Math.max(d.w, d.h));
        out.push({ ...f, bmp: d.bitmap, img: d.img, w: d.w, h: d.h, k, prev: k < 1 ? resize(d.bitmap, d.w * k, d.h * k) : toCanvas(d.bitmap) });
      } catch (err) { toast(err.message); }
    }
    st.files = out; st.sel = Math.min(st.sel, Math.max(0, out.length - 1)); st.full = null;
    if (T.overlay === "regions" && !st.regions.length && out.length) st.regions = [{ x: 0.36, y: 0.14, w: 0.28, h: 0.34 }];
    if (T.overlay === "crop") fitCropRatio();
    renderFileList();
    await render();
  }
  const getFull = (f) => (f.fullC ??= f.bmp instanceof HTMLCanvasElement ? f.bmp : toCanvas(f.bmp));

  function renderFileList() {
    const box = $(".img-flist"); if (!box) return;
    box.innerHTML = st.files.map((f, i) => `<div class="pdf-file ${i === st.sel && st.files.length > 1 ? "cur" : ""}" data-i="${i}"><span class="pdf-ico">${esc((EXT[f.type] || f.name.split(".").pop() || "img").toUpperCase().slice(0, 4))}</span><button class="pdf-fn linkish" data-pick="${i}" title="Preview this image">${esc(f.name)}</button><small>${f.w}×${f.h} · ${fmtBytes(f.size)}</small><span class="pdf-fa">${st.files.length > 1 ? `<button class="btn sm ghost" data-up="${i}" aria-label="Move up">↑</button><button class="btn sm ghost" data-down="${i}" aria-label="Move down">↓</button>` : ""}<button class="btn sm ghost" data-rm="${i}" aria-label="Remove">✕</button></span></div>`).join("") + (st.files.length > 1 ? `<div class="bar"><span class="muted">${st.files.length} images · ${fmtBytes(st.files.reduce((a, f) => a + f.size, 0))}</span><button class="btn sm ghost" data-clear>Clear all</button></div>` : "");
  }
  $(".img-files").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t || !t.closest(".img-flist")) return;
    if (t.dataset.clear != null) { st.files = []; }
    else {
      const i = +(t.dataset.up ?? t.dataset.down ?? t.dataset.rm ?? t.dataset.pick);
      if (t.dataset.pick != null) { st.sel = i; renderFileList(); return render(); }
      if (t.dataset.rm != null) st.files.splice(i, 1);
      else if (t.dataset.up != null && i > 0) [st.files[i - 1], st.files[i]] = [st.files[i], st.files[i - 1]];
      else if (t.dataset.down != null && i < st.files.length - 1) [st.files[i + 1], st.files[i]] = [st.files[i], st.files[i + 1]];
      else return;
    }
    st.sel = Math.min(st.sel, Math.max(0, st.files.length - 1)); st.full = null; renderFileList(); render();
  });

  // ----- output format bar -----
  const raster = !T.noSave;
  const fmts = [["keep", "Same as original"], ["auto", "Auto (smallest)"], ["png", "PNG"], ["jpeg", "JPEG"], ["webp", "WebP"]];
  if (await canEncode("image/avif")) fmts.push(["avif", "AVIF"]);
  const defFmt = T.out || "keep";
  $(".img-save").innerHTML = `${raster ? `<label class="fld"><span>Format</span><select id="fmt">${fmts.map(([k, l]) => `<option value="${k}" ${k === defFmt ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="fld q-fld"><span>Quality</span><input type="range" id="q" min="1" max="100" value="${T.quality || 88}"><output>${T.quality || 88}</output></label>
    <label class="fld jbg-fld"><span>JPEG background</span><input type="color" id="jbg" value="#ffffff"></label>` : ""}
    <button class="btn primary" id="dl">Download</button><span class="img-extra"></span>
    ${each || T.compare === true ? `<button class="btn ghost" id="cmp" title="Hold to see the original">Hold to compare</button>` : ""}
    <span class="muted" id="est"></span>`;
  const fmtSel = $("#fmt"), q = $("#q");
  const syncFmt = () => { if (!fmtSel) return; const f = fmtSel.value, cur = st.files[st.sel]; const resolved = f === "keep" ? (cur ? keepType(cur) : "image/png") : f; $(".q-fld").hidden = resolved === "png" || resolved === "image/png"; $(".jbg-fld").hidden = !(f === "jpeg" || (f === "keep" && resolved === "image/jpeg")); };
  q?.addEventListener("input", () => { q.nextElementSibling.textContent = q.value; });
  fmtSel?.addEventListener("change", () => { syncFmt(); render(); });
  q?.addEventListener("change", () => render());
  q?.addEventListener("input", debounce(() => T.showEncoded && render(), 150));
  $("#jbg")?.addEventListener("change", () => render());
  syncFmt();
  const keepType = (f) => (["image/png", "image/jpeg", "image/webp", "image/avif"].includes(f.type) ? f.type : "image/png");
  const typeFor = (c, f) => { const s = fmtSel?.value || "png"; if (s === "keep") return f ? keepType(f) : "image/png"; if (s === "auto") return hasAlpha(c) ? "image/webp" : "image/jpeg"; return MIME[s]; };
  const enc = (c, f) => encode(c, typeFor(c, f), (q?.value || 90) / 100, $("#jbg")?.value || "#ffffff");
  const outName = (f, c, type, n = 0) => (T.rename ? T.rename(f, v, n, c) : (T.name && !each ? T.name : baseName(f?.name || T.name || tool.id) + (T.suffix ?? ""))) + "." + EXT[type];

  // compare (hold)
  const cmp = $("#cmp");
  if (cmp) {
    const show = (on) => { const f = st.files[st.sel]; if (!f || !st.shown) return; const src = on ? f.prev : st.shown; cv.width = src.width; cv.height = src.height; cv.getContext("2d").drawImage(src, 0, 0); cmp.classList.toggle("on", on); };
    cmp.addEventListener("pointerdown", () => show(true)); ["pointerup", "pointerleave", "blur"].forEach((ev) => cmp.addEventListener(ev, () => show(false)));
    cmp.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); show(true); } }); cmp.addEventListener("keyup", () => show(false));
  }

  // ----- run + preview -----
  function ctxFor(preview) {
    if (each) return null;
    if (!preview || T.full) return { imgs: st.files.map((f) => ({ ...f, c: getFull(f) })), v, k: 1, preview: false, st };
    const k = Math.min(1, ...st.files.map((f) => f.k));
    return { imgs: st.files.map((f) => ({ ...f, c: f.k === k ? f.prev : resize(f.bmp, f.w * k, f.h * k) })), v, k, preview: true, st };
  }
  async function render() {
    const gen = ++st.gen; st.full = null;
    const need = T.files === "none" ? 0 : 1;
    if (st.files.length < need) { $(".img-view").hidden = true; $(".img-save").hidden = true; $(".img-thumbs").innerHTML = $(".img-info").innerHTML = $(".img-text").innerHTML = ""; if (T.files !== "camera") status(""); return; }
    syncFmt();
    status(T.full ? "Working…" : "");
    let res;
    try {
      if (each) { const f = st.files[st.sel]; res = { canvas: await T.each(f.prev, v, { k: f.k, img: f, st, preview: true }) }; }
      else res = await T.run(ctxFor(true));
      if (res instanceof HTMLCanvasElement) res = { canvas: res };
    } catch (err) { if (gen === st.gen) status("✗ " + (err.message || err), "bad"); console.warn(err); return; }
    if (gen !== st.gen) return;
    st.res = res; if (T.full) st.full = res;
    await show(res, gen);
  }

  async function show(res, gen) {
    const f = st.files[st.sel];
    $(".img-view").hidden = !(res.canvas || res.node);
    // stage
    const stage = $(".img-stagewrap");
    stage.hidden = !res.canvas || !!res.node;
    $(".img-node").innerHTML = ""; if (res.node) $(".img-node").appendChild(res.node);
    const sourceStage = T.overlay === "crop" || tool.id === "circle-crop";
    if (res.canvas) {
      let shown = res.canvas;
      if (T.showEncoded && f) { try { const b = await enc(res.canvas, f); if (gen !== st.gen) return; const d = await decode(b); shown = toCanvas(d.bitmap); st.encSize = b.size; } catch (err) { status("✗ " + err.message, "bad"); } }
      st.shown = shown;
      const main = sourceStage ? f.prev : shown;
      cv.width = main.width; cv.height = main.height; const g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(main, 0, 0);
      $(".img-side").hidden = !sourceStage;
      if (sourceStage) { const c2 = $("#icv2"); c2.width = shown.width; c2.height = shown.height; c2.getContext("2d").drawImage(shown, 0, 0); }
      drawOverlay();
    }
    // multiple images: thumbnails
    const th = $(".img-thumbs"); th.innerHTML = "";
    if (res.images?.length > 1 || (res.images && !res.canvas)) {
      th.innerHTML = `<p class="muted">${res.images.length} image${res.images.length > 1 ? "s" : ""}${res.images.length > 24 ? " (first 24 shown)" : ""}</p><div class="thumbs"></div>`;
      for (const im of res.images.slice(0, 24)) { const fig = html(`<figure><canvas></canvas><figcaption>${esc(im.name)}</figcaption></figure>`), c = fig.querySelector("canvas"), s = Math.min(1, 160 / Math.max(im.canvas.width, im.canvas.height)); c.width = Math.max(1, im.canvas.width * s); c.height = Math.max(1, im.canvas.height * s); c.getContext("2d").drawImage(im.canvas, 0, 0, c.width, c.height); th.querySelector(".thumbs").appendChild(fig); }
      if (!res.canvas) { $(".img-view").hidden = false; stage.hidden = false; const first = res.images[0].canvas; cv.width = first.width; cv.height = first.height; cv.getContext("2d").drawImage(first, 0, 0); st.shown = first; }
    }
    // html + text
    $(".img-info").innerHTML = res.html || "";
    $(".img-info").querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copy(b.dataset.copy)));
    const tx = $(".img-text"); tx.innerHTML = "";
    if (res.text != null) {
      tx.innerHTML = `<label class="fld wide"><span>${esc(res.textLabel || "Result")}</span><textarea id="out" rows="${res.mono ? 14 : 8}" readonly class="${res.mono ? "mono ascii" : "mono"}" spellcheck="false"></textarea></label><div class="bar"><button class="btn sm" id="tcopy">Copy</button><button class="btn sm ghost" id="tdl">Download ${esc(res.textName || "text")}</button>${res.htmlFile ? `<button class="btn sm ghost" id="hdl">Download colored HTML</button>` : ""}</div>`;
      tx.querySelector("#out").value = res.text;
      tx.querySelector("#tcopy").onclick = () => copy(res.text);
      tx.querySelector("#tdl").onclick = () => download(res.text, res.textName || "result.txt", /\.csv$/.test(res.textName) ? "text/csv" : /\.html$/.test(res.textName) ? "text/html" : /\.svg$/.test(res.textName) ? "image/svg+xml" : /\.css$/.test(res.textName) ? "text/css" : "text/plain");
      if (res.htmlFile) tx.querySelector("#hdl").onclick = () => download(res.htmlFile.text, res.htmlFile.name, "text/html");
    }
    // save bar
    const canRaster = raster && (res.canvas || res.images) && !(res.node && !res.saveLabel && !res.canvas);
    const bar = $(".img-save"); bar.hidden = !(canRaster || res.files?.length);
    bar.querySelectorAll(".fld").forEach((x) => (x.style.display = canRaster ? "" : "none"));
    const dl = $("#dl"), extra = $(".img-extra"); extra.innerHTML = "";
    const nOut = each ? st.files.length : res.images ? res.images.length : 1;
    const files = res.files || [];
    if (canRaster) {
      dl.textContent = res.saveLabel || (nOut > 1 ? `Download all ${nOut} (ZIP)` : "Download");
      dl.onclick = () => saveRaster(dl);
      files.forEach((fl, i) => extra.insertAdjacentHTML("beforeend", `<button class="btn ghost" data-file="${i}">${esc(fl.label || "Download " + fl.name)}</button>`));
    } else if (files.length) {
      dl.textContent = files.length > 1 && res.zipName ? `Download all ${files.length} (ZIP)` : `Download ${files[0].name}`;
      dl.onclick = async () => { if (files.length > 1 && res.zipName) await download(await zip(files), res.zipName, "application/zip"); else await download(files[0].blob, files[0].name, files[0].blob.type); };
      files.forEach((fl, i) => { if (i || (files.length > 1 && res.zipName)) extra.insertAdjacentHTML("beforeend", `<button class="btn ghost" data-file="${i}">${esc(fl.label || "Download " + fl.name)}</button>`); });
    }
    extra.querySelectorAll("[data-file]").forEach((b) => (b.onclick = () => { const fl = files[+b.dataset.file]; download(fl.blob, fl.name, fl.blob.type); }));
    // status line
    const dims = raster && res.canvas && !res.node ? (() => { const kk = T.full ? 1 : each ? f.k : Math.min(1, ...st.files.map((x) => x.k)); return `${Math.round(res.canvas.width / kk)} × ${Math.round(res.canvas.height / kk)} px`; })() : "";
    const msg = [res.note, sourceStage && dims ? "Result: " + dims : dims && !res.images ? "Output: " + dims : "", each && st.files.length > 1 ? `Previewing ${st.sel + 1} of ${st.files.length} (click a file name to preview it)` : ""].filter(Boolean).join(" · ");
    status(msg, msg ? "ok" : "");
    estimate(res);
  }

  // size estimate: exact for one image up to ~8 MP, else scaled from the preview
  const estimate = debounce(async (res) => {
    const est = $("#est"); if (!est || !raster || !res.canvas || res.node) { if (est) est.textContent = ""; return; }
    const gen = st.gen, f = st.files[st.sel];
    try {
      let size, exact = true;
      if (each && f && f.w * f.h <= 8e6) { const out = await fullEach(f); if (gen !== st.gen) return; size = (await enc(out, f)).size; }
      else if (T.full) size = (await enc(res.canvas, f)).size;
      else { const kk = each ? f.k : Math.min(1, ...st.files.map((x) => x.k)); size = (st.encSize && T.showEncoded ? st.encSize : (await enc(res.canvas, f)).size) / (kk * kk); exact = kk === 1; }
      if (gen !== st.gen) return;
      const orig = f?.size; const pct = orig ? Math.round((1 - size / orig) * 100) : null;
      est.innerHTML = `${exact ? "" : "≈ "}${fmtBytes(size)}${orig && each ? ` <span class="${pct > 0 ? "good" : "worse"}">(${pct > 0 ? pct + "% smaller" : -pct + "% larger"} than ${fmtBytes(orig)})</span>` : ""}`;
    } catch { est.textContent = ""; }
  }, 350);
  const fullCache = new Map();
  async function fullEach(f) {
    const key = f.name + "|" + st.gen + "|" + st.files.indexOf(f);
    if (!fullCache.has(key)) { if (fullCache.size > 4) fullCache.clear(); fullCache.set(key, Promise.resolve(T.each(getFull(f), v, { k: 1, img: f, st, preview: false }))); }
    return fullCache.get(key);
  }

  async function saveRaster(btn) {
    const label = btn.textContent; btn.disabled = true;
    try {
      let outs = [];
      if (each) {
        for (let i = 0; i < st.files.length; i++) {
          const f = st.files[i]; btn.textContent = st.files.length > 1 ? `Processing ${i + 1}/${st.files.length}…` : "Saving…";
          const c = await fullEach(f), type = typeFor(c, f);
          outs.push({ name: outName(f, c, type, i), blob: await enc(c, f) });
          await new Promise((r) => setTimeout(r));
        }
      } else {
        btn.textContent = "Saving…";
        const res = T.full ? st.full : await T.run(ctxFor(false));
        const f = st.files[0];
        if (res.images) for (let i = 0; i < res.images.length; i++) { const im = res.images[i], type = typeFor(im.canvas, f); outs.push({ name: baseName(im.name) + "." + EXT[type], blob: await enc(im.canvas, f) }); }
        else { const c = res.canvas, type = typeFor(c, f); outs.push({ name: (res.name || (T.name ? T.name : baseName(f?.name || tool.id) + (T.suffix ?? ""))) + "." + EXT[type], blob: await enc(c, f) }); }
      }
      if (outs.length === 1) await download(outs[0].blob, outs[0].name, outs[0].blob.type);
      else { btn.textContent = "Zipping…"; await download(await zip(outs), `${T.zipName || (st.files.length === 1 ? baseName(st.files[0].name) : "images")}${T.suffix || ""}.zip`, "application/zip"); }
      const total = outs.reduce((a, o) => a + o.blob.size, 0);
      status(`Saved ${outs.length} file${outs.length > 1 ? "s" : ""} · ${fmtBytes(total)}`, "ok");
    } catch (err) { status("✗ " + (err.message || err), "bad"); }
    btn.disabled = false; btn.textContent = label;
  }

  // ----- overlays: crop box, regions, point, color pick -----
  function fitCropRatio() {
    const f = st.files[st.sel], r = Number(v("ratio")); if (!f || !r) return;
    const W = f.w, H = f.h; let w = 0.8 * W, h = w / r; if (h > 0.8 * H) { h = 0.8 * H; w = h * r; }
    st.crop = { x: (1 - w / W) / 2, y: (1 - h / H) / 2, w: w / W, h: h / H };
  }
  function drawOverlay() {
    ov.innerHTML = "";
    ov.className = "img-ov " + (T.overlay || "");
    if (T.overlay === "crop") { const c = st.crop; ov.innerHTML = `<div class="crop-box" style="left:${c.x * 100}%;top:${c.y * 100}%;width:${c.w * 100}%;height:${c.h * 100}%"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div>`; }
    if (T.overlay === "regions") ov.innerHTML = st.regions.map((r, i) => `<div class="reg" style="left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%"><button class="reg-x" data-del="${i}" aria-label="Remove area">✕</button></div>`).join("") + (st.regions.length ? `<button class="btn sm reg-clear" data-clear>Clear all areas</button>` : "");
    if (T.overlay === "point") ov.innerHTML = `<div class="pt" style="left:${st.pt.x * 100}%;top:${st.pt.y * 100}%"></div>`;
  }
  const norm = (e) => { const r = cv.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  let drag = null;
  ov.addEventListener("pointerdown", (e) => {
    if (!T.overlay || !st.files.length) return;
    if (e.target.closest("[data-del]")) { st.regions.splice(+e.target.closest("[data-del]").dataset.del, 1); return render(); }
    if (e.target.closest("[data-clear]")) { st.regions = []; return render(); }
    const p = norm(e); ov.setPointerCapture(e.pointerId); e.preventDefault();
    if (T.overlay === "point") { st.pt = p; drawOverlay(); drag = { kind: "pt" }; rerender(); }
    else if (T.overlay === "pick") { const f = st.files[st.sel], d = ctx2d(f.prev).getImageData(Math.min(f.prev.width - 1, p.x * f.prev.width | 0), Math.min(f.prev.height - 1, p.y * f.prev.height | 0), 1, 1).data; const hex = rgbHex(d[0], d[1], d[2]); const ci = ctl.el.querySelector("#color"); if (ci) ci.value = hex; const au = ctl.el.querySelector("#auto"); if (au) au.checked = false; toast("Picked " + hex); render(); }
    else if (T.overlay === "regions") { drag = { kind: "reg", p0: p }; st.regions.push({ x: p.x, y: p.y, w: 0, h: 0 }); }
    else if (T.overlay === "crop") {
      const c = st.crop, h = e.target.dataset?.h;
      if (h) drag = { kind: "resize", fx: h.includes("w") ? c.x + c.w : c.x, fy: h.includes("n") ? c.y + c.h : c.y };
      else if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) drag = { kind: "move", p0: p, c0: { ...c } };
      else { drag = { kind: "resize", fx: p.x, fy: p.y }; st.crop = { x: p.x, y: p.y, w: 0.01, h: 0.01 }; }
    }
  });
  ov.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = norm(e);
    if (drag.kind === "pt") { st.pt = p; drawOverlay(); rerender(); }
    if (drag.kind === "reg") { const r = st.regions.at(-1), a = drag.p0; Object.assign(r, { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) }); drawOverlay(); }
    if (drag.kind === "move") { const c0 = drag.c0; st.crop = { ...c0, x: Math.min(1 - c0.w, Math.max(0, c0.x + p.x - drag.p0.x)), y: Math.min(1 - c0.h, Math.max(0, c0.y + p.y - drag.p0.y)) }; drawOverlay(); }
    if (drag.kind === "resize") {
      const { fx, fy } = drag, f = st.files[st.sel], r = Number(v("ratio")) || 0;
      let w = Math.min(Math.abs(p.x - fx), p.x < fx ? fx : 1 - fx), hh = Math.min(Math.abs(p.y - fy), p.y < fy ? fy : 1 - fy);
      if (r) { const ar = (r * f.h) / f.w; if (w / Math.max(hh, 1e-6) > ar) w = hh * ar; else hh = w / ar; }
      w = Math.max(0.01, w); hh = Math.max(0.01, hh);
      st.crop = { x: p.x < fx ? fx - w : fx, y: p.y < fy ? fy - hh : fy, w, h: hh };
      drawOverlay();
    }
  });
  const endDrag = () => { if (!drag) return; if (drag.kind === "reg") { const r = st.regions.at(-1); if (r.w < 0.01 || r.h < 0.01) st.regions.pop(); } drag = null; render(); };
  ov.addEventListener("pointerup", endDrag); ov.addEventListener("pointercancel", endDrag);

  if (T.files === "none") await render();
}
