// Screen, webcam and voice recorders with MediaRecorder. Nothing leaves the device:
// the recording stays in memory until you download it.
import { html, esc, download, store, bytes } from "../ui.js";
import { pickMime } from "./video.js";
import * as A from "../lib/audio-dsp.js";

export const IMPLEMENTED = ["screen-recorder", "webcam-recorder", "voice-recorder"];

const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function mount(root, { tool }) {
  const kind = { "screen-recorder": "screen", "webcam-recorder": "cam", "voice-recorder": "voice" }[tool.id], saved = store.get("rec:" + kind, {});
  const el = html(`<div class="rec rec-${kind}">
    <div class="ctrls">
      ${kind === "screen" ? `<label class="fld chk"><input type="checkbox" id="sys" ${saved.sys !== false ? "checked" : ""}><span>Tab / system audio (when offered)</span></label><label class="fld chk"><input type="checkbox" id="mic" ${saved.mic ? "checked" : ""}><span>Microphone</span></label><label class="fld chk"><input type="checkbox" id="pip" ${saved.pip ? "checked" : ""}><span>Webcam bubble</span></label>` : ""}
      ${kind === "cam" ? `<label class="fld"><span>Quality</span><select id="res"><option value="720">720p</option><option value="1080">1080p</option><option value="480">480p</option></select></label><label class="fld chk"><input type="checkbox" id="mic" checked><span>Microphone</span></label><label class="fld chk"><input type="checkbox" id="mirror" checked><span>Mirror preview</span></label>` : ""}
      ${kind === "voice" ? `<label class="fld chk"><input type="checkbox" id="ns" ${saved.ns !== false ? "checked" : ""}><span>Noise suppression</span></label><label class="fld chk"><input type="checkbox" id="ec" ${saved.ec !== false ? "checked" : ""}><span>Echo cancellation</span></label><label class="fld chk"><input type="checkbox" id="agc" ${saved.agc ? "checked" : ""}><span>Auto gain</span></label>` : ""}
      ${kind !== "voice" ? `<label class="fld"><span>Format</span><select id="fmt"><option value="auto">Best available</option><option value="mp4">MP4</option><option value="webm">WebM</option></select></label>` : ""}
      <label class="fld"><span>Countdown</span><select id="cd"><option value="0">None</option><option value="3" selected>3 s</option><option value="5">5 s</option></select></label>
    </div>
    <div class="rec-stage">${kind === "voice" ? `<canvas id="meter" height="120" aria-label="Input level"></canvas>` : `<video id="live" muted playsinline autoplay></video>`}<div class="rec-badge" id="badge" hidden><i></i><span id="clock">0:00</span></div><div class="rec-count" id="count" hidden></div></div>
    <div class="bar"><button class="btn primary" id="start">${kind === "screen" ? "Choose what to record" : kind === "cam" ? "Start camera" : "Start microphone"}</button><button class="btn" id="rec" hidden>● Record</button><button class="btn" id="pause" hidden>Pause</button><button class="btn ghost" id="stop" hidden>■ Stop</button></div>
    <p class="status" id="out" role="status">${kind === "screen" ? "Your browser asks which screen, window or tab to share. Recording stays on this device." : kind === "cam" ? "Your browser asks for camera access. Nothing is uploaded." : "Your browser asks for microphone access. Nothing is uploaded."}</p>
    <div id="takes" class="rec-takes"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), st = $("#out");
  let stream = null, rec = null, chunks = [], t0 = 0, paused = 0, pauseAt = 0, tick, raf, ac, analyser, pipCam, comp;
  const takes = [];
  const save = () => store.set("rec:" + kind, Object.fromEntries([...el.querySelectorAll(".ctrls input[type=checkbox]")].map((i) => [i.id, i.checked])));
  el.querySelector(".ctrls").addEventListener("change", () => { save(); if (kind === "cam" && $("#mirror")) $("#live").classList.toggle("mirror", $("#mirror").checked); });

  const stopAll = () => { [stream, pipCam, comp?.stream].forEach((s) => s?.getTracks().forEach((t) => t.stop())); stream = pipCam = null; comp?.stop(); comp = null; cancelAnimationFrame(raf); clearInterval(tick); ac?.close(); ac = null; };
  const start = async () => {
    try {
      st.className = "status"; st.textContent = "Waiting for permission…";
      if (kind === "screen") {
        const disp = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: $("#sys").checked, selfBrowserSurface: "exclude", systemAudio: "include" });
        const tracks = [...disp.getVideoTracks()];
        let mic = null; if ($("#mic").checked) { try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { st.textContent = "Microphone not allowed: recording without it."; } }
        const audios = [...disp.getAudioTracks(), ...(mic?.getAudioTracks() || [])];
        if (audios.length > 1) { ac = new AudioContext(); const dst = ac.createMediaStreamDestination(); for (const t of audios) ac.createMediaStreamSource(new MediaStream([t])).connect(dst); tracks.push(...dst.stream.getAudioTracks()); } else tracks.push(...audios);
        stream = new MediaStream(tracks); stream._extra = [disp, mic];
        if ($("#pip").checked) { try { pipCam = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 320 } }); comp = composite(disp, pipCam); stream = new MediaStream([...comp.stream.getVideoTracks(), ...stream.getAudioTracks()]); stream._extra = [disp, mic]; } catch { st.textContent = "Camera not allowed: recording without the bubble."; } }
        disp.getVideoTracks()[0].addEventListener("ended", () => { if (rec?.state === "recording" || rec?.state === "paused") rec.stop(); else reset(); });
      } else if (kind === "cam") {
        const h = +$("#res").value; stream = await navigator.mediaDevices.getUserMedia({ video: { height: { ideal: h }, width: { ideal: Math.round((h * 16) / 9) }, facingMode: "user" }, audio: $("#mic").checked });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: $("#ns").checked, echoCancellation: $("#ec").checked, autoGainControl: $("#agc").checked } });
      }
      if (kind !== "voice") { const lv = $("#live"); lv.srcObject = stream; lv.classList.toggle("mirror", kind === "cam" && $("#mirror")?.checked); await lv.play().catch(() => {}); }
      else meter();
      $("#start").hidden = true; $("#rec").hidden = false; $("#stop").hidden = false;
      st.className = "status ok"; st.textContent = kind === "screen" ? "✓ Sharing. Press Record when ready." : "✓ Ready. Press Record.";
      if (kind === "screen") record();
    } catch (e) {
      st.className = "status bad"; st.textContent = e.name === "NotAllowedError" ? "Permission was refused. Allow it in the address bar's site settings and try again." : e.name === "NotFoundError" ? `No ${kind === "voice" ? "microphone" : kind === "cam" ? "camera" : "screen source"} found.` : !navigator.mediaDevices ? "This page needs a secure (https) connection to use the camera, microphone or screen." : "Couldn't start: " + e.message;
      stopAll();
    }
  };
  const meter = () => {
    ac = new AudioContext(); analyser = ac.createAnalyser(); analyser.fftSize = 2048; ac.createMediaStreamSource(stream).connect(analyser);
    const cv = $("#meter"), g = cv.getContext("2d"), buf = new Float32Array(analyser.fftSize), hist = [];
    const draw = () => { cv.width = cv.clientWidth * devicePixelRatio; cv.height = 120 * devicePixelRatio; analyser.getFloatTimeDomainData(buf); let pk = 0; for (const x of buf) pk = Math.max(pk, Math.abs(x)); hist.push(pk); if (hist.length > 240) hist.shift(); const W = cv.width, H = cv.height, bw = W / 240; g.clearRect(0, 0, W, H); g.fillStyle = rec?.state === "recording" ? "#ff6b7a" : "#8eacff"; hist.forEach((p, i) => { const h = Math.max(2, Math.min(1, p * 1.4) * H * 0.9); g.fillRect(i * bw, (H - h) / 2, Math.max(1, bw - 1), h); }); g.fillStyle = "#8f9bb0"; g.font = `${12 * devicePixelRatio}px Inter, sans-serif`; g.fillText(A.fmtDb(A.db(pk)), 8, 16 * devicePixelRatio); if (pk > 0.98) { g.fillStyle = "#ffbf47"; g.fillText("Too loud: move back", 8, H - 8); } raf = requestAnimationFrame(draw); };
    draw();
  };
  const record = async () => {
    const cd = +$("#cd").value; $("#rec").disabled = true;
    for (let i = cd; i > 0; i--) { $("#count").hidden = false; $("#count").textContent = i; await new Promise((r) => setTimeout(r, 1000)); } $("#count").hidden = true;
    const audioOnly = kind === "voice", mime = audioOnly ? ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "" : pickMime($("#fmt").value, stream.getAudioTracks().length > 0);
    const vbps = kind === "screen" ? 6e6 : kind === "cam" ? (+$("#res").value >= 1080 ? 8e6 : 4e6) : undefined;
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: vbps, audioBitsPerSecond: 128000 }); chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = finish;
    rec.start(1000); t0 = performance.now(); paused = 0;
    $("#badge").hidden = false; $("#rec").hidden = true; $("#pause").hidden = false; $("#rec").disabled = false;
    tick = setInterval(() => { if (rec.state === "recording") $("#clock").textContent = fmtT((performance.now() - t0 - paused) / 1000); }, 250);
    st.className = "status"; st.textContent = "Recording…";
  };
  const finish = () => {
    clearInterval(tick); $("#badge").hidden = true; $("#pause").hidden = true; $("#pause").textContent = "Pause";
    const type = rec.mimeType.split(";")[0] || (kind === "voice" ? "audio/webm" : "video/webm"), blob = new Blob(chunks, { type }), secs = (performance.now() - t0 - paused) / 1000;
    const ext = type.includes("mp4") ? (kind === "voice" ? "m4a" : "mp4") : type.includes("ogg") ? "ogg" : "webm", stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    takes.unshift({ blob, name: `${kind === "screen" ? "screen" : kind === "cam" ? "webcam" : "voice"}-${stamp}.${ext}`, secs }); renderTakes();
    st.className = "status ok"; st.textContent = `✓ Saved take: ${fmtT(secs)} · ${bytes(blob.size)}. ${kind === "screen" ? "" : "Record again, or download below."}`;
    if (kind === "screen") reset(); else { $("#rec").hidden = false; }
  };
  const reset = () => { stopAll(); $("#start").hidden = false; ["#rec", "#pause", "#stop", "#badge"].forEach((q) => ($(q).hidden = true)); if ($("#live")) $("#live").srcObject = null; };
  const renderTakes = () => {
    $("#takes").innerHTML = takes.map((t, i) => { t.url ??= URL.createObjectURL(t.blob); return `<div class="rec-take">${kind === "voice" ? `<audio src="${t.url}" controls></audio>` : `<video src="${t.url}" controls playsinline></video>`}<div class="bar"><b>${esc(t.name)}</b><span class="muted">${fmtT(t.secs)} · ${bytes(t.blob.size)}</span><span class="grow"></span><button class="btn sm primary" data-d="${i}">Download</button>${kind === "voice" ? `<button class="btn sm" data-w="${i}">Download WAV</button>` : ""}<button class="btn sm ghost" data-x="${i}">Delete</button></div></div>`; }).join("");
  };
  $("#takes").addEventListener("click", async (e) => {
    const d = e.target.dataset;
    if (d.d) download(takes[d.d].blob, takes[d.d].name, takes[d.d].blob.type);
    if (d.w) { const t = takes[d.w]; try { const { audio } = await A.decode(new File([t.blob], t.name)); download(A.wavBlob(audio), t.name.replace(/\.\w+$/, ".wav"), "audio/wav"); } catch (err) { st.className = "status bad"; st.textContent = err.message; } }
    if (d.x) { URL.revokeObjectURL(takes[d.x].url); takes.splice(d.x, 1); renderTakes(); }
  });
  $("#start").onclick = start; $("#rec").onclick = record;
  $("#pause").onclick = () => { if (rec.state === "recording") { rec.pause(); pauseAt = performance.now(); $("#pause").textContent = "Resume"; st.textContent = "Paused"; } else if (rec.state === "paused") { rec.resume(); paused += performance.now() - pauseAt; $("#pause").textContent = "Pause"; st.textContent = "Recording…"; } };
  $("#stop").onclick = () => { if (rec && rec.state !== "inactive") rec.stop(); else reset(); };
  return () => { if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); } stopAll(); takes.forEach((t) => t.url && URL.revokeObjectURL(t.url)); };
}

/** Screen + round webcam bubble in the corner, drawn to a canvas. */
function composite(disp, cam) {
  const sv = document.createElement("video"), cv = document.createElement("video"); sv.muted = cv.muted = true; sv.srcObject = disp; cv.srcObject = cam; sv.play(); cv.play();
  const s = disp.getVideoTracks()[0].getSettings(), W = s.width || 1920, H = s.height || 1080, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  let on = true; const r = Math.round(Math.min(W, H) * 0.14);
  const draw = () => { if (!on) return; g.drawImage(sv, 0, 0, W, H); if (cv.videoWidth) { const x = W - r * 2 - 32, y = H - r * 2 - 32, side = Math.min(cv.videoWidth, cv.videoHeight); g.save(); g.beginPath(); g.arc(x + r, y + r, r, 0, 7); g.clip(); g.translate(x + r * 2, y); g.scale(-1, 1); g.drawImage(cv, (cv.videoWidth - side) / 2, (cv.videoHeight - side) / 2, side, side, 0, 0, r * 2, r * 2); g.restore(); g.lineWidth = 4; g.strokeStyle = "#fff"; g.beginPath(); g.arc(x + r, y + r, r, 0, 7); g.stroke(); } setTimeout(draw, 1000 / 30); };
  draw();
  return { stream: c.captureStream(30), stop: () => { on = false; } };
}
