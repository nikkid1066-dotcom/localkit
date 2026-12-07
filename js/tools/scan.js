// Document scanner (CamScanner-style) and ID card copy maker. Camera or photos in → auto page detection with draggable
// corners → perspective fix → clean-up filters → multi-page PDF, JPG or PNG. Everything runs on this device.
import { html, esc, download, toast, vendorImport } from "../ui.js";
import { canvas, decode } from "../lib/img-core.js";
import { detectPage, fullQuad, warp, rotate90, applyFilter, FILTERS, samplePhoto } from "../lib/scan-core.js";

export const IMPLEMENTED = ["document-scanner", "id-card-scanner"];

const SIZES = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], fit: null };
const blobOf = (c, type = "image/jpeg", q = 0.9) => new Promise((r) => c.toBlob(r, type, q));

export default function mount(root, { tool }) {
  const ID = tool.id === "id-card-scanner";
  const el = html(`<div class="scw">
    <div class="bar"><button class="btn primary" id="cam">📷 Scan with camera</button><label class="btn">🖼 Add photos<input type="file" id="pick" accept="image/*" multiple hidden></label><button class="btn ghost" id="smp">Sample</button>
      <span class="muted">${ID ? "Scan the front, then the back. Both are placed at real ID-card size on one page." : "Add as many pages as you like. Photos never leave this device."}</span></div>
    <div class="sc-cam" hidden></div>
    <div class="sc-main" hidden>
      <div class="sc-edit"><div class="sc-stage"><canvas id="src"></canvas><svg class="sc-ov" id="ov"></svg></div>
        <div class="bar"><button class="btn sm" id="auto">Auto detect edges</button><button class="btn sm ghost" id="full">Use whole photo</button><button class="btn sm ghost" id="rot">Rotate ↻</button>
          <label class="fld"><span>Filter</span><select id="flt">${FILTERS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>
          <label class="fld" id="cutw"><span>Text darkness</span><input type="range" id="cut" min="120" max="225" value="175"></label></div>
        <p class="muted sc-tip">Drag the four corner dots onto the corners of the ${ID ? "card" : "page"}.</p></div>
      <div class="sc-res"><canvas id="res"></canvas></div>
    </div>
    <div class="sc-pages" id="pages"></div>
    <div class="bar sc-save" hidden>
      <label class="fld"><span>Save as</span><select id="fmt"><option value="pdf">PDF (all pages)</option><option value="jpg">JPG images</option><option value="png">PNG images</option></select></label>
      ${ID ? "" : `<label class="fld"><span>PDF page size</span><select id="size"><option value="a4">A4</option><option value="letter">Letter</option><option value="legal">Legal</option><option value="fit">Same as scan</option></select></label>`}
      <label class="fld"><span>Quality</span><select id="q"><option value="0.95">High</option><option value="0.85" selected>Standard</option><option value="0.7">Smaller file</option></select></label>
      <button class="btn primary" id="save">Save</button><span class="status" id="st" role="status"></span></div>
  </div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), src = $("#src"), ov = $("#ov"), res = $("#res");
  const pages = []; let cur = -1, stopCam = null;
  const status = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };

  async function addCanvas(c) {
    const q = detectPage(c) || fullQuad(c, 0.03);
    pages.push({ src: c, quad: q, rot: 0, filter: ID ? "enhance" : "magic", cut: 175, out: null });
    select(pages.length - 1);
  }
  async function addFiles(files) {
    for (const f of files) { try { const d = await decode(f); const k = Math.min(1, 4000 / Math.max(d.w, d.h)), c = canvas(d.w * k, d.h * k); c.getContext("2d").drawImage(d.bitmap, 0, 0, c.width, c.height); await addCanvas(c); } catch (e) { toast("Could not open " + f.name); } }
  }
  function select(i) {
    cur = i; const p = pages[i]; if (!p) { $(".sc-main").hidden = true; renderPages(); return; }
    $(".sc-main").hidden = false; $(".sc-save").hidden = false;
    $("#flt").value = p.filter; $("#cut").value = p.cut; $("#cutw").hidden = p.filter !== "bw";
    src.width = p.src.width; src.height = p.src.height; src.getContext("2d").drawImage(p.src, 0, 0);
    ov.setAttribute("viewBox", `0 0 ${p.src.width} ${p.src.height}`); drawQuad(); process();
  }
  function drawQuad() {
    const p = pages[cur], r = Math.max(p.src.width, p.src.height) / 45;
    ov.innerHTML = `<polygon points="${p.quad.map((pt) => pt.join(",")).join(" ")}" class="sc-poly" style="stroke-width:${r / 4}"/>` + p.quad.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${r}" data-i="${i}" class="sc-h" style="stroke-width:${r / 4}"/>`).join("");
  }
  let pt; function process() {
    clearTimeout(pt); pt = setTimeout(() => {
      const p = pages[cur]; if (!p) return;
      p.out = applyFilter(rotate90(warp(p.src, p.quad), p.rot), p.filter, p.cut);
      res.width = p.out.width; res.height = p.out.height; res.getContext("2d").drawImage(p.out, 0, 0); renderPages();
    }, 60);
  }
  function renderPages() {
    $("#pages").innerHTML = pages.map((p, i) => `<figure class="sc-pg${i === cur ? " on" : ""}" data-i="${i}"><img alt="Page ${i + 1}" src="${p.out ? p.out.toDataURL("image/jpeg", 0.5) : ""}"><figcaption>${ID ? (i % 2 ? "Back" : "Front") : "Page " + (i + 1)}<span><button class="btn ghost sm" data-m="-1" title="Move left" aria-label="Move left">←</button><button class="btn ghost sm" data-m="1" title="Move right" aria-label="Move right">→</button><button class="btn ghost sm" data-d title="Delete" aria-label="Delete">✕</button></span></figcaption></figure>`).join("");
    $(".sc-save").hidden = !pages.length;
  }

  // dragging corners
  let drag = -1;
  const toSrc = (e) => { const b = ov.getBoundingClientRect(), p = pages[cur]; return [Math.max(0, Math.min(p.src.width, ((e.clientX - b.left) / b.width) * p.src.width)), Math.max(0, Math.min(p.src.height, ((e.clientY - b.top) / b.height) * p.src.height))]; };
  ov.addEventListener("pointerdown", (e) => {
    const p = pages[cur]; if (!p) return; const [x, y] = toSrc(e);
    let best = -1, bd = Infinity; p.quad.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = i; } });
    if (bd < Math.max(p.src.width, p.src.height) / 6) { drag = best; ov.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  ov.addEventListener("pointermove", (e) => { if (drag < 0) return; pages[cur].quad[drag] = toSrc(e); drawQuad(); process(); });
  ov.addEventListener("pointerup", () => (drag = -1));
  ov.addEventListener("pointercancel", () => (drag = -1));

  $("#auto").onclick = () => { const p = pages[cur]; const q = detectPage(p.src); if (!q) toast("Couldn't find the page edges. Drag the corners instead."); p.quad = q || fullQuad(p.src, 0.03); drawQuad(); process(); };
  $("#full").onclick = () => { const p = pages[cur]; p.quad = fullQuad(p.src); drawQuad(); process(); };
  $("#rot").onclick = () => { pages[cur].rot = (pages[cur].rot + 1) % 4; process(); };
  $("#flt").onchange = (e) => { pages[cur].filter = e.target.value; $("#cutw").hidden = e.target.value !== "bw"; process(); };
  $("#cut").oninput = (e) => { pages[cur].cut = +e.target.value; process(); };
  $("#pick").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
  $("#smp").onclick = () => addCanvas(samplePhoto());
  $("#pages").onclick = (e) => {
    const f = e.target.closest(".sc-pg"); if (!f) return; const i = +f.dataset.i, b = e.target.closest("button");
    if (b?.dataset.d != null) { pages.splice(i, 1); select(Math.min(i, pages.length - 1)); return; }
    if (b?.dataset.m) { const j = i + +b.dataset.m; if (j < 0 || j >= pages.length) return; [pages[i], pages[j]] = [pages[j], pages[i]]; select(j); return; }
    select(i);
  };
  $("#cam").onclick = async () => {
    const box = $(".sc-cam");
    if (stopCam) { stopCam(); stopCam = null; box.hidden = true; $("#cam").textContent = "📷 Scan with camera"; return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
      box.hidden = false; box.innerHTML = `<div class="cam"><video autoplay playsinline muted></video></div><div class="bar"><button class="btn primary" id="shot">📸 Capture page</button><span class="muted" id="ncap"></span></div>`;
      const vid = box.querySelector("video"); vid.srcObject = stream; stopCam = () => stream.getTracks().forEach((t) => t.stop()); $("#cam").textContent = "Done scanning";
      box.querySelector("#shot").onclick = async () => { const c = canvas(vid.videoWidth, vid.videoHeight); c.getContext("2d").drawImage(vid, 0, 0); await addCanvas(c); box.querySelector("#ncap").textContent = `${pages.length} page${pages.length > 1 ? "s" : ""} captured`; };
    } catch (e) { toast("Camera not available: " + (e.message || e.name)); }
  };

  $("#save").onclick = async () => {
    if (!pages.length) return; const fmt = $("#fmt").value, q = +$("#q").value, stamp = new Date().toISOString().slice(0, 10);
    status("Preparing…");
    try {
      for (const p of pages) if (!p.out) p.out = applyFilter(rotate90(warp(p.src, p.quad), p.rot), p.filter, p.cut);
      if (fmt !== "pdf") {
        const type = fmt === "png" ? "image/png" : "image/jpeg";
        if (pages.length === 1) { await download(await blobOf(pages[0].out, type, q), `scan-${stamp}.${fmt}`, type); status("Saved", "ok"); return; }
        const { zipSync } = await vendorImport("fflate.mjs"), files = {};
        for (const [i, p] of pages.entries()) files[`scan-${stamp}-${String(i + 1).padStart(2, "0")}.${fmt}`] = new Uint8Array(await (await blobOf(p.out, type, q)).arrayBuffer());
        await download(new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }), `scan-${stamp}.zip`, "application/zip"); status(`Saved ${pages.length} images`, "ok"); return;
      }
      const { PDFDocument } = await vendorImport("pdf-lib.esm.min.js"), doc = await PDFDocument.create();
      doc.setTitle(ID ? "ID card copy" : "Scanned document"); doc.setProducer("LOCALKIT"); doc.setCreator("LOCALKIT Document Scanner");
      const embed = async (c) => doc.embedJpg(new Uint8Array(await (await blobOf(c, "image/jpeg", q)).arrayBuffer()));
      if (ID) {
        const mm = 72 / 25.4, cw = 85.6 * mm, ch = 53.98 * mm, [W, H] = SIZES.a4;
        for (let i = 0; i < pages.length; i += 2) {
          const page = doc.addPage([W, H]); const pair = pages.slice(i, i + 2);
          for (const [j, p] of pair.entries()) { let c = p.out; if (c.height > c.width) c = rotate90(c, 1); const im = await embed(c), y = H - 50 * mm - (j + 1) * ch - j * 20 * mm; page.drawImage(im, { x: (W - cw) / 2, y, width: cw, height: ch }); }
        }
      } else {
        const size = SIZES[$("#size").value];
        for (const p of pages) {
          const im = await embed(p.out);
          if (!size) { doc.addPage([p.out.width * 0.75, p.out.height * 0.75]).drawImage(im, { x: 0, y: 0, width: p.out.width * 0.75, height: p.out.height * 0.75 }); continue; }
          let [W, H] = size; if (p.out.width > p.out.height) [W, H] = [H, W];
          const m = 18, s = Math.min((W - 2 * m) / p.out.width, (H - 2 * m) / p.out.height), w = p.out.width * s, h = p.out.height * s;
          doc.addPage([W, H]).drawImage(im, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
        }
      }
      const bytes = await doc.save(); await download(new Blob([bytes], { type: "application/pdf" }), `${ID ? "id-card" : "scan"}-${stamp}.pdf`, "application/pdf");
      status(`Saved a ${doc.getPageCount()}-page PDF`, "ok");
    } catch (e) { status("✗ " + (e.message || e), "bad"); }
  };

  addCanvas(samplePhoto());
  return () => stopCam?.();
}
