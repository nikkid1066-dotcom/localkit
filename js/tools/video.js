// Video tools without uploads or big downloads: the browser decodes the video in a <video> element,
// each frame is drawn to a canvas (crop / resize / rotate happen there), and MediaRecorder re-encodes
// the canvas plus the original sound in real time. Frame tools (thumbnails, frames, GIF) seek and grab.
import { html, esc, copy, download, toast, store, bytes, dropzone, vendorImport } from "../ui.js";
import { encodeGif } from "../lib/img-formats.js";

const R = (id, label, value, min, max, step = 1, unit = "") => ({ id, label, type: "range", value, min, max, step, unit });
const S = (id, label, value, options) => ({ id, label, type: "select", value, options });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const N = (id, label, value, min, max, step = "any") => ({ id, label, type: "number", value, min, max, step });

const FMT = S("fmt", "Save as", "auto", [["auto", "Best available (MP4 if possible)"], ["mp4", "MP4 (H.264)"], ["webm", "WebM (VP9/VP8)"]]);
const QUAL = S("q", "Quality", "high", [["max", "Very high"], ["high", "High"], ["med", "Medium (smaller)"], ["low", "Low (smallest)"]]);
const BPP = { max: 0.2, high: 0.12, med: 0.07, low: 0.035 }; // bits per pixel per frame
const RANGE = [N("t0", "Start (s)", 0, 0, 1e6, 0.01), N("t1", "End (s)", 0, 0, 1e6, 0.01)];

const TOOLS = {
  "video-metadata": { kind: "info" },
  "video-frame-extractor": { kind: "frames", fields: [S("mode", "Grab", "one", [["one", "The frame at the playhead"], ["every", "One frame every N seconds"], ["count", "N evenly spaced frames"]]), N("n", "N", 1, 0.1, 1000, 0.1), S("img", "Image format", "png", [["png", "PNG (lossless)"], ["jpeg", "JPEG"], ["webp", "WebP"]]), R("scale", "Size", 100, 10, 100, 5, "%")] },
  "video-thumbnails": { kind: "sheet", fields: [N("n", "Thumbnails", 12, 2, 100, 1), N("cols", "Columns", 4, 1, 12, 1), N("tw", "Thumbnail width (px)", 320, 80, 1280, 1), B("ts", "Show timestamps", true), B("hdr", "Header with file details", true), { id: "bg", label: "Background", type: "color", value: "#111827" }] },
  "video-to-gif": { kind: "gif", fields: [...RANGE, N("fps", "Frames per second", 10, 2, 25, 1), N("w", "Width (px)", 480, 80, 1280, 1), B("dither", "Dither (smoother gradients, bigger file)", true), S("loop", "Loop", "0", [["0", "Forever"], ["1", "Play once"]])], hint: "Keep GIFs short: up to 15 seconds and about 640 px wide. MP4 or WebM is 10× smaller for longer clips." },
  "trim-video": { kind: "enc", fields: [...RANGE, FMT, QUAL], hint: "Play the preview and use the buttons to set the start and end at the playhead." },
  "crop-video": { kind: "enc", fields: [S("ar", "Shape", "1:1", [["1:1", "Square 1:1"], ["9:16", "Vertical 9:16 (Reels, Shorts, TikTok)"], ["4:5", "Portrait 4:5 (Instagram feed)"], ["16:9", "Wide 16:9"], ["4:3", "4:3"], ["21:9", "Cinema 21:9"]]), R("x", "Horizontal position", 50, 0, 100, 1, "%"), R("y", "Vertical position", 50, 0, 100, 1, "%"), R("zoom", "Zoom", 100, 100, 300, 5, "%"), FMT, QUAL] },
  "compress-video": { kind: "enc", fields: [S("res", "Resolution", "720", [["keep", "Keep"], ["1080", "1080p"], ["720", "720p"], ["540", "540p"], ["480", "480p"], ["360", "360p"]]), S("q", "Quality", "med", [["high", "High"], ["med", "Medium"], ["low", "Low (smallest)"]]), N("mb", "Or aim for a size (MB, 0 = off)", 0, 0, 4000, 0.5), N("fps", "Max frames per second", 30, 10, 60, 1), B("mono", "Keep sound", true), FMT] },
  "resize-video": { kind: "enc", fields: [S("res", "Size", "720", [["2160", "4K (2160p)"], ["1440", "1440p"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"], ["custom", "Custom width"]]), N("cw", "Custom width (px)", 960, 64, 7680, 2), FMT, QUAL] },
  "remove-audio-from-video": { kind: "enc", fields: [FMT, QUAL], silent: true },
  "rotate-flip-video": { kind: "enc", fields: [S("rot", "Rotate", "90", [["0", "No rotation"], ["90", "90° clockwise"], ["180", "180°"], ["270", "90° counter-clockwise"]]), B("fh", "Mirror (flip left ↔ right)"), B("fv", "Flip upside down"), FMT, QUAL] },
  "change-video-speed": { kind: "enc", fields: [R("rate", "Speed", 2, 0.25, 4, 0.25, "×"), FMT, QUAL], hint: "Speeding up is quick; slowing down takes longer than the clip, because the video is re-recorded as it plays." },
  "video-converter-webm-mp4": { kind: "enc", fields: [S("fmt", "Convert to", "mp4", [["mp4", "MP4 (H.264, plays everywhere)"], ["webm", "WebM (VP9/VP8)"]]), QUAL] },
};
export const IMPLEMENTED = Object.keys(TOOLS);

// ---------- shared helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const once = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));
const fmtT = (s) => { if (!isFinite(s)) return "?"; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${r.toFixed(2).padStart(5, "0")}`; };
export function pickMime(want = "auto", audio = true) {
  const mp4 = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,opus", "video/mp4"];
  const webm = audio ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"] : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const list = want === "webm" ? [...webm, ...mp4] : [...mp4, ...webm];
  return list.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
}
/** Load a file into a <video>, fixing WebM files whose duration is unknown. */
export async function loadVideo(video, file) {
  const prev = video._url; if (prev) setTimeout(() => URL.revokeObjectURL(prev), 1000);
  video._url = URL.createObjectURL(file); video.src = video._url; video.preload = "auto"; video.playsInline = true;
  await Promise.race([once(video, "loadedmetadata"), once(video, "error").then(() => { throw new Error(`This browser can't play "${file.name}". MP4 (H.264) and WebM work everywhere; MOV, HEVC and AVI depend on the browser.`); })]);
  if (!isFinite(video.duration)) { video.currentTime = 1e7; await Promise.race([once(video, "durationchange"), sleep(3000)]); video.currentTime = 0; await once(video, "seeked"); }
  if (!video.videoWidth) throw new Error("This file has no video track this browser can show");
  return video;
}
export async function seek(video, t) { if (Math.abs(video.currentTime - t) < 1e-3 && video.readyState >= 2) return; video.currentTime = t; await once(video, "seeked"); if (video.readyState < 2) await once(video, "loadeddata"); }

/** A 3-second sample video (moving shapes, a clock and a tone), recorded right here. */
export async function sampleVideo() {
  const W = 640, H = 360, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  const stream = c.captureStream(30); let ac;
  try { ac = new AudioContext(); const o = ac.createOscillator(), gn = ac.createGain(), dst = ac.createMediaStreamDestination(); o.frequency.value = 440; gn.gain.value = 0.12; o.connect(gn).connect(dst); o.start(); o.frequency.setValueAtTime(440, ac.currentTime); o.frequency.setValueAtTime(554, ac.currentTime + 1); o.frequency.setValueAtTime(659, ac.currentTime + 2); dst.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch {}
  const mime = pickMime("webm"), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2.5e6 }), chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const t0 = performance.now(), draw = () => { const t = (performance.now() - t0) / 1000; const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, `hsl(${240 + t * 40} 70% 45%)`); gr.addColorStop(1, `hsl(${320 + t * 40} 70% 50%)`); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.arc(80 + ((t * 180) % (W - 160)), H / 2 + Math.sin(t * 4) * 80, 36, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "bold 42px Inter, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("LOCALKIT sample", W / 2, 70); g.font = "600 64px 'JetBrains Mono', monospace"; g.fillText(t.toFixed(2) + " s", W / 2, H - 40); };
  draw(); rec.start(250); const iv = setInterval(draw, 1000 / 30);
  await sleep(3000); clearInterval(iv); const done = once(rec, "stop"); rec.stop(); await Promise.race([done, sleep(5000).then(() => { throw new Error("the recorder didn't finish"); })]); stream.getTracks().forEach((t) => t.stop()); ac?.close();
  return new File(chunks, "sample-video." + (mime.includes("mp4") ? "mp4" : "webm"), { type: mime.split(";")[0] });
}

/**
 * Re-encode in real time. draw(g, video, W, H) paints each frame. Returns a Blob.
 * Takes (t1 - t0) / rate seconds.
 */
export async function transcode(video, { t0 = 0, t1 = video.duration, rate = 1, W, H, draw, audio = true, fmt = "auto", vbps, fps = 30, onProgress, signal }) {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { alpha: false });
  const stream = c.captureStream(fps); let ac, src;
  if (audio) { try { ac = new AudioContext(); if (ac.state === "suspended") await ac.resume(); src = video._src && video._srcCtx === ac ? video._src : ac.createMediaElementSource(video); const dst = ac.createMediaStreamDestination(); src.connect(dst); dst.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch (e) { audio = false; } }
  const mime = pickMime(fmt, audio); if (!mime) throw new Error("This browser can't record video (MediaRecorder is missing)");
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(vbps), audioBitsPerSecond: 128000 }), chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  video.pause(); video.muted = !audio; await seek(video, t0); video.playbackRate = rate; video.preservesPitch = true;
  draw(g, video, W, H);
  let stopped = false; const finish = () => { if (stopped) return; stopped = true; video.pause(); if (rec.state !== "inactive") rec.stop(); };
  const paint = () => { if (stopped) return; draw(g, video, W, H); onProgress?.((video.currentTime - t0) / (t1 - t0)); if (video.currentTime >= t1 - 0.5 / fps || video.ended || signal?.aborted) return finish(); if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(paint); else setTimeout(paint, 1000 / fps); };
  rec.start(500);
  await video.play().catch(() => { throw new Error("The browser blocked playback. Click the button again."); });
  paint(); const timer = setInterval(() => { if (!stopped && (video.currentTime >= t1 - 0.02 || video.ended)) finish(); else if (!stopped) draw(g, video, W, H); }, 1000 / fps);
  video.addEventListener("ended", finish, { once: true });
  await once(rec, "stop"); clearInterval(timer);
  stream.getVideoTracks().forEach((t) => t.stop()); try { src?.disconnect(); } catch {} ac?.close(); video.playbackRate = 1; video.muted = false;
  if (signal?.aborted) throw new Error("Stopped");
  return { blob: new Blob(chunks, { type: mime.split(";")[0] }), mime };
}

// ---------- workbench ----------
export default function mount(root, { tool }) {
  const D = TOOLS[tool.id], key = "vid:" + tool.id, saved = store.get(key, {}), F = D.fields || [];
  const el = html(`<div class="vid">
    <div class="drop-slot"></div><div class="bar"><button class="btn ghost sm" id="smp">Sample video</button><span class="muted" id="meta"></span></div>
    ${D.hint ? `<p class="muted small">${esc(D.hint)}</p>` : ""}
    <div class="vid-grid"><div class="vid-stage"><video id="vin" controls playsinline muted></video><canvas id="ov" class="vid-ov" hidden></canvas></div>
      <div class="vid-side"><div class="ctrls vid-f"></div>${F.some((f) => f.id === "t0") ? `<div class="bar"><button class="btn sm ghost" id="setA">Start = playhead</button><button class="btn sm ghost" id="setB">End = playhead</button></div>` : ""}
      ${D.kind === "info" ? "" : `<div class="bar"><button class="btn primary" id="go" disabled>${{ frames: "Save frames", sheet: "Make contact sheet", gif: "Make GIF", enc: "Start" }[D.kind]}</button><button class="btn ghost" id="stop" hidden>Stop</button></div><div class="vid-prog" hidden><i></i></div>`}
      <p class="status" id="out" role="status">Loading a sample video…</p><p class="muted small" id="est"></p></div></div>
    <div id="res" class="vid-res" hidden></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), st = $("#out"), video = $("#vin");
  $(".vid-f").innerHTML = F.map((f) => {
    const val = saved[f.id] ?? f.value;
    if (f.type === "range") return `<label class="fld"><span>${esc(f.label)} <output id="o-${f.id}"></output></span><input type="range" id="f-${f.id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${val}"></label>`;
    if (f.type === "select") return `<label class="fld"><span>${esc(f.label)}</span><select id="f-${f.id}">${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    if (f.type === "checkbox") return `<label class="fld chk"><input type="checkbox" id="f-${f.id}" ${val ? "checked" : ""}><span>${esc(f.label)}</span></label>`;
    return `<label class="fld"><span>${esc(f.label)}</span><input type="${f.type}" id="f-${f.id}" value="${esc(val)}" ${f.min != null ? `min="${f.min}" max="${f.max}" step="${f.step}"` : ""}></label>`;
  }).join("");
  const v = (id) => { const i = $("#f-" + id); if (!i) return undefined; return i.type === "checkbox" ? i.checked : i.type === "range" || i.type === "number" ? +i.value : i.value; };
  const outs = () => F.filter((f) => f.type === "range").forEach((f) => { $("#o-" + f.id).textContent = `${v(f.id)}${f.unit ? " " + f.unit : ""}`; });
  outs();
  let file = null, busy = null, resUrl = "";

  // geometry for the encoders
  const geom = () => {
    const vw = video.videoWidth, vh = video.videoHeight, even = (x) => Math.max(2, Math.round(x / 2) * 2);
    if (tool.id === "crop-video") {
      const [a, b] = v("ar").split(":").map(Number), ar = a / b, z = v("zoom") / 100; let cw = vw, ch = vw / ar; if (ch > vh) { ch = vh; cw = vh * ar; } cw /= z; ch /= z;
      const sx = (vw - cw) * (v("x") / 100), sy = (vh - ch) * (v("y") / 100), W = even(Math.min(cw, 1920)), H = even(W / ar);
      return { W, H, draw: (g, vid) => g.drawImage(vid, sx, sy, cw, ch, 0, 0, W, H), box: [sx, sy, cw, ch] };
    }
    if (tool.id === "rotate-flip-video") {
      const r = +v("rot"), sw = r % 180 ? vh : vw, sh = r % 180 ? vw : vh, W = even(sw), H = even(sh), fh = v("fh"), fv = v("fv");
      return { W, H, draw: (g, vid) => { g.save(); g.translate(W / 2, H / 2); g.rotate((r * Math.PI) / 180); g.scale(fh ? -1 : 1, fv ? -1 : 1); g.drawImage(vid, -vw / 2, -vh / 2, vw, vh); g.restore(); } };
    }
    let W = vw, H = vh;
    const res = v("res");
    if (res && res !== "keep") { if (res === "custom") { W = v("cw"); H = (W * vh) / vw; } else { const target = +res; if (Math.min(vw, vh) > target || tool.id === "resize-video") { const s = target / Math.min(vw, vh); W = vw * s; H = vh * s; } } }
    W = even(W); H = even(H);
    return { W, H, draw: (g, vid) => g.drawImage(vid, 0, 0, W, H) };
  };
  const span = () => { const d = video.duration || 0, t0 = Math.max(0, Math.min(d, v("t0") ?? 0)), t1raw = v("t1") ?? d, t1 = t1raw > t0 ? Math.min(d, t1raw) : d; return [t0, t1]; };
  const estimate = () => {
    if (!file || D.kind !== "enc") return;
    const { W, H } = geom(), [t0, t1] = span(), rate = v("rate") || 1, fps = Math.min(v("fps") || 30, 30), q = v("q") || "high";
    let vbps = W * H * fps * (BPP[q] ?? 0.12); const len = (t1 - t0) / rate;
    if (v("mb") > 0) vbps = Math.max(150e3, (v("mb") * 8e6) / len - 128e3);
    $("#est").textContent = `Output ${W} × ${H} · about ${bytes(((vbps + (D.silent || v("mono") === false ? 0 : 128e3)) * len) / 8)} · takes about ${fmtT(len)} (it plays through once)`;
    return { vbps, fps };
  };
  const overlay = () => {
    const ov = $("#ov"); if (tool.id !== "crop-video" || !file) { ov.hidden = true; return; }
    const r = video.getBoundingClientRect(), vw = video.videoWidth, vh = video.videoHeight, s = Math.min(r.width / vw, (r.height - 0) / vh), ox = (r.width - vw * s) / 2, oy = (r.height - vh * s) / 2;
    ov.hidden = false; ov.width = r.width * devicePixelRatio; ov.height = r.height * devicePixelRatio; ov.style.width = r.width + "px"; ov.style.height = r.height + "px";
    const g = ov.getContext("2d"); g.scale(devicePixelRatio, devicePixelRatio); const [sx, sy, cw, ch] = geom().box;
    g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.rect(0, 0, r.width, r.height); g.rect(ox + sx * s, oy + sy * s, cw * s, ch * s); g.fill("evenodd");
    g.strokeStyle = "#ffbf47"; g.lineWidth = 2; g.strokeRect(ox + sx * s, oy + sy * s, cw * s, ch * s);
  };
  const changed = () => { outs(); store.set(key, Object.fromEntries(F.map((f) => [f.id, v(f.id)]))); estimate(); overlay(); };
  $(".vid-f").addEventListener("input", changed);

  const open = async (f) => {
    if (busy) busy.abort(); st.className = "status"; st.textContent = "Opening…"; $("#res").hidden = true;
    try {
      await loadVideo(video, f); file = f;
      $("#meta").textContent = `${f.name} · ${bytes(f.size)} · ${video.videoWidth} × ${video.videoHeight} · ${fmtT(video.duration)}`;
      if ($("#f-t0")) { $("#f-t0").value = 0; $("#f-t1").value = (D.kind === "gif" ? Math.min(video.duration, 5) : video.duration).toFixed(2); }
      if ($("#go")) $("#go").disabled = false;
      st.className = "status ok"; st.textContent = D.kind === "info" ? "✓ Read" : `✓ Ready: ${fmtT(video.duration)} of video`;
      changed();
      if (D.kind === "info") showInfo();
    } catch (e) { st.className = "status bad"; st.textContent = e.message; }
  };
  dropzone(el.querySelector(".drop-slot"), { label: "Drop a video (MP4, WebM, MOV…)", accept: "video/*", onFiles: (fs) => open(fs[0]) });
  $("#smp").onclick = async () => { st.className = "status"; st.textContent = "Recording a 3-second sample video…"; try { open(await sampleVideo()); } catch (e) { st.className = "status bad"; st.textContent = "Couldn't make a sample here: " + e.message; } };
  $("#setA") && ($("#setA").onclick = () => { $("#f-t0").value = video.currentTime.toFixed(2); changed(); });
  $("#setB") && ($("#setB").onclick = () => { $("#f-t1").value = video.currentTime.toFixed(2); changed(); });
  video.addEventListener("loadeddata", overlay); addEventListener("resize", overlay);

  const prog = (p) => { const b = $(".vid-prog"); b.hidden = false; b.firstElementChild.style.width = Math.max(0, Math.min(100, p * 100)).toFixed(1) + "%"; };
  const showResult = (blob, name, note, isImg) => {
    if (resUrl) URL.revokeObjectURL(resUrl); resUrl = URL.createObjectURL(blob);
    $("#res").hidden = false;
    $("#res").innerHTML = `${isImg ? `<img src="${resUrl}" alt="Result" class="vid-out-img">` : `<video src="${resUrl}" controls playsinline class="vid-out"></video>`}<div class="bar"><button class="btn primary" id="dl">Download ${esc(name.split(".").pop().toUpperCase())}</button><span class="muted">${esc(name)} · ${bytes(blob.size)}${note ? " · " + esc(note) : ""}</span></div>`;
    $("#dl").onclick = () => download(blob, name, blob.type);
  };
  const base = () => (file?.name || "video").replace(/\.[a-z0-9]+$/i, "");

  $("#go") && ($("#go").onclick = async () => {
    if (!file || busy) return; busy = new AbortController(); $("#go").disabled = true; $("#stop").hidden = false; st.className = "status"; prog(0);
    try {
      if (D.kind === "enc") {
        const { W, H, draw } = geom(), [t0, t1] = span(), rate = v("rate") || 1, { vbps, fps } = estimate();
        st.textContent = `Recording… keep this tab open (${fmtT((t1 - t0) / rate)})`;
        const keepSound = !D.silent && v("mono") !== false;
        const { blob, mime } = await transcode(video, { t0, t1, rate, W, H, draw, audio: keepSound, fmt: v("fmt"), vbps, fps, onProgress: prog, signal: busy.signal });
        const ext = mime.includes("mp4") ? "mp4" : "webm", suffix = { "trim-video": "-trim", "crop-video": "-" + (v("ar") || "").replace(":", "x"), "compress-video": "-small", "resize-video": `-${H}p`, "remove-audio-from-video": "-silent", "rotate-flip-video": "-rotated", "change-video-speed": `-${rate}x`, "video-converter-webm-mp4": "" }[tool.id] ?? "";
        const pct = Math.round((1 - blob.size / file.size) * 100);
        showResult(blob, base() + suffix + "." + ext, `${W} × ${H}${tool.id === "compress-video" ? ` · ${pct > 0 ? pct + "% smaller" : "not smaller: try a lower quality or resolution"}` : ""}`);
        st.className = "status ok"; st.textContent = `✓ Done${v("fmt") === "mp4" && ext !== "mp4" ? " (this browser can't record MP4, so it's WebM)" : ""}`;
      } else if (D.kind === "frames") await doFrames();
      else if (D.kind === "sheet") await doSheet();
      else if (D.kind === "gif") await doGif();
      prog(1);
    } catch (e) { st.className = "status bad"; st.textContent = e.message; }
    finally { busy = null; $("#go").disabled = false; $("#stop").hidden = true; setTimeout(() => { if (!busy) $(".vid-prog").hidden = true; }, 800); }
  });
  $("#stop") && ($("#stop").onclick = () => busy?.abort());

  const grab = (W, H) => { const c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(video, 0, 0, W, H); return c; };
  async function doFrames() {
    const d = video.duration, s = v("scale") / 100, W = Math.round(video.videoWidth * s), H = Math.round(video.videoHeight * s), type = "image/" + v("img"), ext = v("img") === "jpeg" ? "jpg" : v("img");
    let times = v("mode") === "one" ? [video.currentTime] : v("mode") === "every" ? Array.from({ length: Math.min(500, Math.floor(d / Math.max(0.1, v("n"))) + 1) }, (_, i) => i * Math.max(0.1, v("n"))) : Array.from({ length: Math.min(500, Math.max(1, Math.round(v("n")))) }, (_, i, a) => (a.length === 1 ? d / 2 : (i * (d - 0.05)) / (a.length - 1)));
    times = times.filter((t) => t <= d);
    const files = [];
    for (const [i, t] of times.entries()) { if (busy.signal.aborted) throw new Error("Stopped"); await seek(video, Math.min(d - 0.01, t)); const blob = await new Promise((r) => grab(W, H).toBlob(r, type, 0.92)); files.push({ name: `${base()}-${fmtT(t).replace(/[:.]/g, "-")}.${ext}`, blob }); prog((i + 1) / times.length); st.textContent = `Frame ${i + 1} of ${times.length}`; }
    if (files.length === 1) { showResult(files[0].blob, files[0].name, `${W} × ${H} at ${fmtT(times[0])}`, true); }
    else { const { zipSync } = await vendorImport("fflate.mjs"); const z = {}; for (const f of files) z[f.name] = new Uint8Array(await f.blob.arrayBuffer()); const zip = new Blob([zipSync(z, { level: 0 })], { type: "application/zip" }); showResult(files[0].blob, files[0].name, "first frame", true); $("#res").insertAdjacentHTML("beforeend", `<div class="bar"><button class="btn" id="dlzip">Download all ${files.length} frames (.zip, ${bytes(zip.size)})</button></div>`); $("#dlzip").onclick = () => download(zip, base() + "-frames.zip", "application/zip"); }
    st.className = "status ok"; st.textContent = `✓ ${files.length} frame${files.length > 1 ? "s" : ""} at ${W} × ${H}`;
  }
  async function doSheet() {
    const n = v("n"), cols = Math.min(v("cols"), n), rows = Math.ceil(n / cols), tw = v("tw"), th = Math.round((tw * video.videoHeight) / video.videoWidth), pad = Math.round(tw / 32), head = v("hdr") ? 56 : 0;
    const c = document.createElement("canvas"); c.width = cols * tw + (cols + 1) * pad; c.height = head + rows * th + (rows + 1) * pad; const g = c.getContext("2d");
    g.fillStyle = v("bg"); g.fillRect(0, 0, c.width, c.height);
    const light = parseInt(v("bg").slice(1, 3), 16) + parseInt(v("bg").slice(3, 5), 16) + parseInt(v("bg").slice(5, 7), 16) > 380, ink = light ? "#111" : "#f3f4f6";
    if (head) { g.fillStyle = ink; g.font = `600 ${Math.max(14, pad + 10)}px Inter, system-ui, sans-serif`; g.textBaseline = "middle"; g.fillText(file.name, pad, head / 2 - 8); g.font = `${Math.max(12, pad + 4)}px Inter, system-ui, sans-serif`; g.globalAlpha = 0.7; g.fillText(`${video.videoWidth} × ${video.videoHeight} · ${fmtT(video.duration)} · ${bytes(file.size)}`, pad, head / 2 + 14); g.globalAlpha = 1; }
    for (let i = 0; i < n; i++) {
      if (busy.signal.aborted) throw new Error("Stopped");
      const t = ((i + 0.5) * video.duration) / n; await seek(video, t);
      const x = pad + (i % cols) * (tw + pad), y = head + pad + Math.floor(i / cols) * (th + pad); g.drawImage(video, x, y, tw, th);
      if (v("ts")) { const label = fmtT(t).replace(/\.\d+$/, ""); g.font = `600 ${Math.max(11, tw / 18)}px 'JetBrains Mono', monospace`; const m = g.measureText(label).width; g.fillStyle = "rgba(0,0,0,.65)"; g.fillRect(x + tw - m - 12, y + th - tw / 18 - 10, m + 8, tw / 18 + 6); g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.fillText(label, x + tw - m - 8, y + th - 8); }
      prog((i + 1) / n);
    }
    const blob = await new Promise((r) => c.toBlob(r, "image/png")); showResult(blob, base() + "-thumbnails.png", `${c.width} × ${c.height}`, true);
    st.className = "status ok"; st.textContent = `✓ ${n} thumbnails`;
  }
  async function doGif() {
    const [t0, t1] = span(), fps = v("fps"), len = Math.min(t1 - t0, 30), n = Math.max(1, Math.round(len * fps)), W = Math.min(v("w"), video.videoWidth), H = Math.round((W * video.videoHeight) / video.videoWidth);
    if (n > 400) throw new Error("That's over 400 frames: shorten the clip or lower the frame rate");
    const frames = [];
    for (let i = 0; i < n; i++) { if (busy.signal.aborted) throw new Error("Stopped"); await seek(video, Math.min(video.duration - 0.01, t0 + i / fps)); const c = grab(W, H); c.delay = 1000 / fps; frames.push(c); prog((i + 1) / n * 0.6); st.textContent = `Grabbing frame ${i + 1} of ${n}`; }
    st.textContent = "Encoding the GIF…"; await sleep(30);
    const gif = encodeGif(frames, { delay: 1000 / fps, loop: +v("loop") === 1 ? -1 : 0, dither: v("dither") });
    const blob = new Blob([gif], { type: "image/gif" }); showResult(blob, base() + ".gif", `${W} × ${H} · ${n} frames · ${fps} fps`, true);
    st.className = blob.size > 15e6 ? "status warnc" : "status ok"; st.textContent = blob.size > 15e6 ? "⚠ Big GIF: many sites limit uploads to 15 MB. Lower the width or frame rate." : `✓ GIF ready`;
  }
  async function showInfo() {
    const u8 = new Uint8Array(await file.slice(0, Math.min(file.size, 64 * 1024 * 1024)).arrayBuffer()), box = mp4Info(u8);
    const fps = await measureFps(video), rows = [["File", file.name], ["Size", `${bytes(file.size)} (${file.size.toLocaleString()} bytes)`], ["Type", file.type || "unknown"], ["Container", box.brand ? `MP4 / ISO-BMFF (${box.brand})` : u8[0] === 0x1a && u8[1] === 0x45 ? "WebM / Matroska" : "other"], ["Duration", `${fmtT(video.duration)} (${video.duration.toFixed(3)} s)`], ["Resolution", `${video.videoWidth} × ${video.videoHeight} (${aspect(video.videoWidth, video.videoHeight)})`], ["Frame rate", fps ? `≈ ${fps.toFixed(2)} fps (measured)` : "unknown"], ["Average bitrate", `${((file.size * 8) / video.duration / 1e6).toFixed(2)} Mbps`]];
    if (box.codecs.length) rows.push(["Codecs", box.codecs.join(", ")]); if (box.created) rows.push(["Recorded (from file)", box.created]); if (box.rotation) rows.push(["Rotation flag", box.rotation + "°"]); if (box.gps) rows.push(["Location in file", box.gps]); if (box.make) rows.push(["Device", box.make]);
    await seek(video, Math.min(video.duration / 3, 2)); const c = grab(Math.min(480, video.videoWidth), Math.round((Math.min(480, video.videoWidth) * video.videoHeight) / video.videoWidth));
    $("#res").hidden = false; $("#res").innerHTML = `<div class="dx-split"><table class="kv">${rows.map(([k, val]) => `<tr><th>${esc(k)}</th><td>${esc(val)}</td></tr>`).join("")}</table><div><img src="${c.toDataURL("image/jpeg", 0.85)}" alt="Frame preview" class="vid-out-img"><div class="bar"><button class="btn sm" id="cprep">Copy details</button></div></div></div>`;
    $("#cprep").onclick = () => copy(rows.map(([k, val]) => `${k}: ${val}`).join("\n"));
    st.className = box.gps ? "status warnc" : "status ok"; st.textContent = box.gps ? "⚠ This video contains a GPS location" : "✓ Read";
  }
  $("#smp").click();
  return () => { busy?.abort(); video.pause(); video.removeAttribute("src"); video.load(); if (video._url) setTimeout(() => URL.revokeObjectURL(video._url), 1000); if (resUrl) URL.revokeObjectURL(resUrl); removeEventListener("resize", overlay); };
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const aspect = (w, h) => { const g = gcd(w, h); const r = `${w / g}:${h / g}`; return r.length > 7 ? (w / h).toFixed(2) + ":1" : r; };
async function measureFps(video) {
  if (!video.requestVideoFrameCallback) return 0;
  const was = video.currentTime; video.muted = true; const ts = [];
  await new Promise((res) => { const cb = (_, m) => { ts.push(m.mediaTime); if (ts.length < 12) video.requestVideoFrameCallback(cb); else res(); }; video.requestVideoFrameCallback(cb); video.play().catch(res); setTimeout(res, 1500); });
  video.pause(); await seek(video, was);
  const d = []; for (let i = 1; i < ts.length; i++) if (ts[i] > ts[i - 1]) d.push(ts[i] - ts[i - 1]); if (!d.length) return 0; d.sort((a, b) => a - b); return 1 / d[Math.floor(d.length / 2)];
}
function mp4Info(u8) {
  const out = { brand: "", codecs: [], created: "", rotation: 0, gps: "", make: "" }, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), s = (a, b) => String.fromCharCode(...u8.subarray(a, b));
  if (s(4, 8) !== "ftyp") return out; out.brand = s(8, 12).trim();
  const walk = (o, end, depth) => { while (o + 8 <= end && depth < 8) { let size = dv.getUint32(o); const type = s(o + 4, o + 8); let h = 8; if (size === 1) { size = Number(dv.getBigUint64(o + 8)); h = 16; } if (size === 0) size = end - o; if (size < 8 || o + size > u8.length + 1e9) break; const body = o + h, stop = Math.min(end, o + size);
    if (["moov", "trak", "mdia", "minf", "stbl", "udta", "meta"].includes(type)) walk(type === "meta" ? body + 4 : body, stop, depth + 1);
    else if (type === "mvhd" && body + 20 < u8.length) { const ver = u8[body], t = ver === 1 ? Number(dv.getBigUint64(body + 4)) : dv.getUint32(body + 4); if (t > 0) { const d = new Date(Date.UTC(1904, 0, 1) + t * 1000); if (d.getUTCFullYear() > 1990) out.created = d.toISOString().replace("T", " ").slice(0, 19) + " UTC"; } }
    else if (type === "tkhd" && body + 84 < u8.length) { const ver = u8[body], m = body + (ver === 1 ? 52 : 40), a = dv.getInt32(m), b = dv.getInt32(m + 4); if (a === 0 && b === 65536) out.rotation = 90; else if (a === 0 && b === -65536) out.rotation = 270; else if (a === -65536) out.rotation = 180; }
    else if (type === "stsd" && body + 16 < u8.length) out.codecs.push(s(body + 12, body + 16).replace(/[^\x20-\x7e]/g, "") .replace(/^avc1$/, "avc1 (H.264)").replace(/^hvc1$|^hev1$/, "$& (HEVC/H.265)").replace(/^mp4a$/, "mp4a (AAC)").replace(/^av01$/, "av01 (AV1)").replace(/^vp09$/, "vp09 (VP9)"));
    else if (type === "©xyz" || type === "\xa9xyz") out.gps = s(body + 4, stop).replace(/[^\x20-\x7e]/g, "");
    else if (type === "©mak" || type === "\xa9mak") out.make = s(body + 4, stop).replace(/[^\x20-\x7e]/g, "");
    o += size; } };
  try { walk(0, u8.length, 0); } catch {}
  if (!out.gps) { const i = s(0, Math.min(u8.length, 4e6)).search(/[+-]\d{2}\.\d{4}[+-]\d{3}\.\d{4}/); if (i > 0) out.gps = s(i, i + 30).match(/[+-]\d{2}\.\d+[+-]\d{3}\.\d+/)?.[0] || ""; }
  return out;
}
