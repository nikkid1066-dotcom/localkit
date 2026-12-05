// Audio workbench: one engine for the file-based audio tools and the tone generators.
// Decoding and the browser's resampler come from Web Audio; everything else is our own DSP (lib/audio-dsp.js).
import { html, esc, copy, download, toast, store, bytes, dropzone, debounce } from "../ui.js";
import * as A from "../lib/audio-dsp.js";

const R = (id, label, value, min, max, step = 1, unit = "") => ({ id, label, type: "range", value, min, max, step, unit });
const S = (id, label, value, options) => ({ id, label, type: "select", value, options });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const N = (id, label, value, min, max, step = "any") => ({ id, label, type: "number", value, min, max, step });
const T = (id, label, value) => ({ id, label, type: "text", value });

const fadeFields = [R("fin", "Fade in", 0, 0, 10, 0.05, "s"), R("fout", "Fade out", 0, 0, 10, 0.05, "s")];
const applyFades = (a, v) => (v("fin") || v("fout") ? A.fade(a, v("fin"), v("fout"), "s") : a);

const TOOLS = {
  "audio-inspector": { info: true, hint: "Everything is read on this device. Drag on the waveform to measure a section." , sel: true,
    run: async (a, v, c) => ({ out: null, html: inspectHtml(a, c) }) },
  "waveform-viewer": { image: true, fields: [S("style", "Style", "bars", [["bars", "Rounded bars"], ["mirror", "Classic (mirrored)"], ["top", "Bottom-up"], ["line", "Line"]]), { id: "color", label: "Wave color", type: "color", value: "#4f46e5" }, { id: "bg", label: "Background", type: "color", value: "#ffffff" }, B("transp", "Transparent background"), N("w", "Width (px)", 1600, 200, 8000, 1), N("h", "Height (px)", 360, 40, 3000, 1)],
    run: async (a, v) => { const c = document.createElement("canvas"); c.width = v("w"); c.height = v("h"); A.drawWave(c, a, { color: v("color"), bg: v("transp") ? "" : v("bg"), style: v("style") }); return { out: null, canvas: c, svg: waveSvg(a, v), note: `✓ ${c.width} × ${c.height} px waveform` }; } },
  "audio-trimmer": { sel: true, hint: "Drag across the waveform to choose the part to keep, or type exact times.", fields: [N("t0", "Start (s)", 0, 0, 1e5, 0.01), N("t1", "End (s)", 0, 0, 1e5, 0.01), S("mode", "Keep", "inside", [["inside", "The selection"], ["outside", "Everything except the selection"]]), R("edge", "Soft edges", 10, 0, 500, 5, "ms")],
    run: async (a, v) => { const t0 = Math.max(0, Math.min(v("t0"), v("t1"))), t1 = Math.min(A.dur(a), Math.max(v("t0"), v("t1"))); if (t1 - t0 < 0.01) throw new Error("Select at least 10 ms of audio"); const e = v("edge") / 1000; const out = v("mode") === "inside" ? A.fade(A.slice(a, t0, t1), e, e, "s") : A.join([A.fade(A.slice(a, 0, t0), 0, e, "s"), A.fade(A.slice(a, t1, A.dur(a)), e, 0, "s")], 0, 0); return { out, suffix: "-trim" }; } },
  "audio-spectrogram": { image: true, fields: [S("size", "Detail (FFT size)", "2048", [["1024", "1024: sharper in time"], ["2048", "2048: balanced"], ["4096", "4096: sharper in pitch"]]), S("scale", "Frequency scale", "log", [["log", "Logarithmic (music, speech)"], ["lin", "Linear"]]), N("fmax", "Highest frequency (Hz)", 12000, 500, 96000, 1), R("range", "Dynamic range", 90, 40, 130, 5, "dB"), N("h", "Image height (px)", 600, 100, 2000, 1)],
    run: async (a, v) => spectroImage(a, v) },
  "extract-audio-from-video": { video: true, hint: "Works with MP4, WebM and MOV files whose sound this browser can decode. Drag on the waveform to keep only part of it.", sel: true, fields: [B("useSel", "Only the selected part"), S("bits", "WAV bit depth", "16", [["16", "16-bit (CD quality)"], ["24", "24-bit"], ["32", "32-bit float"]]), ...fadeFields],
    run: async (a, v, c) => { let o = v("useSel") && c.sel ? A.slice(a, c.sel[0], c.sel[1]) : a; return { out: applyFades(o, v), bits: +v("bits"), suffix: "-audio" }; } },
  "change-audio-volume": { fields: [R("g", "Volume change", 6, -30, 30, 0.5, "dB"), B("lim", "Soft limiter (prevents clipping)", true), ...fadeFields],
    run: async (a, v) => { let o = A.gain(a, A.undb(v("g"))); const pk = A.stats(o).peak; if (v("lim")) o = A.limit(o); return { out: applyFades(o, v), suffix: "-volume", note: !v("lim") && pk > 1 ? `⚠ Peaks reach ${A.fmtDb(A.db(pk))}: they will clip. Turn on the limiter or lower the volume.` : "" }; } },
  "audio-fade-in-out": { fields: [R("fin", "Fade in", 2, 0, 30, 0.1, "s"), R("fout", "Fade out", 3, 0, 30, 0.1, "s"), S("curve", "Curve", "s", [["s", "Smooth (S-curve)"], ["linear", "Linear"], ["exp", "Exponential (natural for fade-outs)"], ["log", "Logarithmic (fast start)"]])],
    run: async (a, v) => ({ out: A.fade(a, Math.min(v("fin"), A.dur(a) / 2), Math.min(v("fout"), A.dur(a) / 2), v("curve")), suffix: "-fade" }) },
  "change-audio-speed": { fields: [R("rate", "Speed", 1.25, 0.25, 4, 0.05, "×"), B("keepRate", "Keep the original sample rate", true)],
    run: async (a, v) => ({ out: await A.resample(a, a.sr, v("rate")), suffix: `-${v("rate")}x`, note: `Pitch moves ${(12 * Math.log2(v("rate"))).toFixed(1)} semitones, like a tape. Use Change Tempo to keep the pitch.` }) },
  "change-tempo-keep-pitch": { fields: [R("t", "Tempo", 125, 50, 200, 1, "%"), N("bpm", "Or from BPM: original", 0, 0, 400, 1), N("bpm2", "→ target BPM", 0, 0, 400, 1)],
    run: async (a, v) => { const rate = v("bpm") > 0 && v("bpm2") > 0 ? v("bpm2") / v("bpm") : v("t") / 100; if (rate < 0.25 || rate > 4) throw new Error("Pick a tempo between 25% and 400%"); return { out: A.stretch(a, rate), suffix: `-tempo${Math.round(rate * 100)}`, note: `Tempo ×${rate.toFixed(3)} · length ${A.fmtTime(A.dur(a))} → ${A.fmtTime(A.dur(a) / rate)}` }; } },
  "pitch-shifter": { fields: [R("st", "Semitones", 3, -12, 12, 1), R("ct", "Fine tune", 0, -100, 100, 1, "cents")],
    run: async (a, v) => { const s = v("st") + v("ct") / 100; return { out: await A.pitch(a, s), suffix: `-pitch${s >= 0 ? "+" : ""}${s}`, note: `Shifted ${s >= 0 ? "up" : "down"} ${Math.abs(s)} semitone${Math.abs(s) === 1 ? "" : "s"} (×${(2 ** (s / 12)).toFixed(3)}), same length` }; } },
  "reverse-audio": { run: async (a) => ({ out: A.reverse(a), suffix: "-reversed" }) },
  "normalize-audio": { fields: [S("mode", "Normalize by", "peak", [["peak", "Peak level"], ["rms", "Average loudness (RMS)"]]), R("target", "Target", -1, -30, 0, 0.5, "dB")],
    run: async (a, v) => { const before = A.stats(a), { out, g } = A.normalize(a, v("mode"), v("target")), after = A.stats(out); return { out, suffix: "-normalized", note: `Gain ${A.fmtDb(A.db(g))} · peak ${A.fmtDb(before.peakDb)} → ${A.fmtDb(after.peakDb)} · RMS ${A.fmtDb(before.rmsDb)} → ${A.fmtDb(after.rmsDb)}` }; } },
  "remove-silence": { fields: [R("thr", "Silence is quieter than", -40, -70, -10, 1, "dB"), R("min", "Shortest pause to cut", 0.6, 0.1, 5, 0.1, "s"), R("keep", "Pause left behind", 0.15, 0, 1, 0.05, "s"), S("where", "Cut", "all", [["all", "All long pauses"], ["ends", "Only at the start and end"]])],
    run: async (a, v) => { let reg = A.silences(a, v("thr"), v("min")); if (v("where") === "ends") reg = reg.filter(([s, e]) => s === 0 || e >= A.dur(a) - 1e-6); const out = reg.length ? A.cutRegions(a, reg, v("keep") / 2) : a; return { out, suffix: "-nosilence", regions: reg, note: reg.length ? `Removed ${reg.length} pause${reg.length > 1 ? "s" : ""}: ${A.fmtTime(A.dur(a))} → ${A.fmtTime(A.dur(out))}` : "No pauses found at this level. Raise the threshold." }; } },
  "stereo-to-mono": { fields: [S("mode", "Make", "mono", [["mono", "Mono (mix both channels)"], ["left", "Mono from the left channel"], ["right", "Mono from the right channel"], ["stereo", "Stereo (copy to both ears)"], ["swap", "Swap left and right"], ["invert-right", "Invert right (phase check)"]])],
    run: async (a, v) => ({ out: A.channels(a, v("mode")), suffix: "-" + v("mode") }) },
  "audio-to-wav-converter": { video: true, fields: [S("bits", "Bit depth", "16", [["16", "16-bit PCM (most compatible)"], ["24", "24-bit PCM"], ["32", "32-bit float"]]), S("sr", "Sample rate", "0", [["0", "Keep original"], ["48000", "48 kHz"], ["44100", "44.1 kHz"], ["32000", "32 kHz"], ["22050", "22.05 kHz"], ["16000", "16 kHz (speech)"], ["8000", "8 kHz (telephone)"]]), S("chn", "Channels", "keep", [["keep", "Keep"], ["mono", "Mono"], ["stereo", "Stereo"]])],
    run: async (a, v) => { let o = +v("sr") && +v("sr") !== a.sr ? await A.resample(a, +v("sr")) : a; if (v("chn") !== "keep") o = A.channels(o, v("chn")); return { out: o, bits: +v("bits"), suffix: "" }; } },
  "audio-joiner": { many: true, fields: [R("gap", "Gap between clips", 0, 0, 10, 0.1, "s"), R("xf", "Crossfade", 0, 0, 5, 0.05, "s"), B("norm", "Match loudness of each clip")],
    run: async (a, v, c) => { let parts = c.list.map((x) => x.audio); const sr = Math.max(...parts.map((p) => p.sr)); parts = await Promise.all(parts.map((p) => (p.sr === sr ? p : A.resample(p, sr)))); if (v("norm")) parts = parts.map((p) => A.normalize(p, "rms", -18).out); if (v("xf") && v("gap")) throw new Error("Use either a gap or a crossfade"); return { out: A.join(parts, v("gap"), v("xf")), suffix: "-joined", name: "joined", note: `${parts.length} clips joined` }; } },
  "frequency-sweep": { gen: true, fields: [N("f0", "Start (Hz)", 20, 1, 24000, 1), N("f1", "End (Hz)", 20000, 1, 24000, 1), R("d", "Length", 10, 1, 120, 1, "s"), S("curve", "Sweep", "log", [["log", "Logarithmic (equal time per octave)"], ["lin", "Linear"]]), S("wave", "Wave", "sine", [["sine", "Sine"], ["square", "Square"], ["saw", "Sawtooth"]]), R("lvl", "Level", -12, -40, 0, 1, "dB")],
    run: async (_, v) => { const sr = 48000, n = Math.round(v("d") * sr), d = new Float32Array(n), f0 = v("f0"), f1 = v("f1"), T = v("d"), g = A.undb(v("lvl")); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = v("curve") === "log" ? f0 * (f1 / f0) ** (t / T) : f0 + (f1 - f0) * (t / T); ph += f / sr; const p = ph % 1; const x = v("wave") === "square" ? (p < 0.5 ? 0.8 : -0.8) : v("wave") === "saw" ? 2 * p - 1 : Math.sin(2 * Math.PI * ph); d[i] = x * g * Math.min(1, i / 480, (n - i) / 480); } return { out: { sr, ch: [d] }, name: `sweep-${f0}-${f1}hz`, note: `${f0} Hz → ${f1} Hz over ${T} s` }; } },
  "binaural-beats": { gen: true, hint: "Use headphones: each ear gets a slightly different tone, and your brain hears the difference as a slow beat. Claims about effects on focus or sleep are not well proven.", fields: [S("preset", "Preset", "10", [["2", "Delta 2 Hz (deep sleep)"], ["6", "Theta 6 Hz (meditation)"], ["10", "Alpha 10 Hz (relaxed focus)"], ["18", "Beta 18 Hz (alert)"], ["40", "Gamma 40 Hz"], ["custom", "Custom"]]), N("beat", "Beat (Hz)", 10, 0.5, 50, 0.5), N("car", "Carrier tone (Hz)", 200, 50, 1000, 1), R("min", "Length", 5, 1, 60, 1, "min"), S("bed", "Background", "none", [["none", "None"], ["pink", "Soft pink noise"], ["brown", "Soft brown noise"]]), R("lvl", "Level", -14, -40, -3, 1, "dB")],
    run: async (_, v) => { const sr = 44100, n = Math.round(v("min") * 60 * sr), L = new Float32Array(n), Rr = new Float32Array(n), b = v("preset") === "custom" ? v("beat") : +v("preset"), c = v("car"), g = A.undb(v("lvl")); let p0 = 0, p1 = 0, w = 0, b0 = 0, b1 = 0, b2 = 0; const fl = c - b / 2, fr = c + b / 2; for (let i = 0; i < n; i++) { p0 += fl / sr; p1 += fr / sr; const env = Math.min(1, i / (sr * 3), (n - i) / (sr * 3)); let bed = 0; if (v("bed") !== "none") { const r = Math.random() * 2 - 1; if (v("bed") === "brown") { w = (w + 0.02 * r) / 1.02; bed = w * 1.2; } else { b0 = 0.99765 * b0 + r * 0.099046; b1 = 0.963 * b1 + r * 0.2965164; b2 = 0.57 * b2 + r * 1.0526913; bed = (b0 + b1 + b2 + r * 0.1848) * 0.03; } } L[i] = (Math.sin(2 * Math.PI * p0) * g + bed * g) * env; Rr[i] = (Math.sin(2 * Math.PI * p1) * g + bed * g) * env; if (p0 > 1e6) { p0 %= 1; p1 %= 1; } } return { out: { sr, ch: [L, Rr] }, name: `binaural-${b}hz-${c}hz`, note: `Left ${fl.toFixed(2)} Hz · right ${fr.toFixed(2)} Hz → ${b} Hz beat` }; } },
  "dtmf-tone-generator": { gen: true, keypad: true, fields: [T("num", "Number to dial", "+1 (555) 010-2026"), R("on", "Tone length", 120, 40, 500, 10, "ms"), R("off", "Gap", 80, 40, 500, 10, "ms"), R("lvl", "Level", -10, -30, 0, 1, "dB")],
    run: async (_, v) => { const keys = v("num").toUpperCase().replace(/[^0-9A-D*#,]/g, ""); if (!keys) throw new Error("Type digits 0–9, *, #, A–D (a comma adds a 1 s pause)"); const sr = 44100, on = v("on") / 1000, off = v("off") / 1000, g = A.undb(v("lvl")) / 2; const seq = [...keys]; const n = Math.round(seq.reduce((t, k) => t + (k === "," ? 1 : on + off), 0.1) * sr), d = new Float32Array(n); let pos = Math.round(0.05 * sr); for (const k of seq) { if (k === ",") { pos += sr; continue; } const [lo, hi] = DTMF[k], m = Math.round(on * sr); for (let i = 0; i < m && pos + i < n; i++) { const env = Math.min(1, i / 88, (m - i) / 88); d[pos + i] = (Math.sin(2 * Math.PI * lo * i / sr) + Math.sin(2 * Math.PI * hi * i / sr)) * g * env; } pos += m + Math.round(off * sr); } return { out: { sr, ch: [d] }, name: "dtmf-" + keys.replace(/[*#,]/g, (c) => ({ "*": "star", "#": "hash", ",": "_" })[c]), note: `${seq.filter((k) => k !== ",").length} tones: ${keys}` }; } },
};
const DTMF = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], A: [697, 1633], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], B: [770, 1633], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], C: [852, 1633], "*": [941, 1209], 0: [941, 1336], "#": [941, 1477], D: [941, 1633] };

export const IMPLEMENTED = Object.keys(TOOLS);

// ---------- workbench ----------
export default function mount(root, { tool }) {
  const D = TOOLS[tool.id], key = "aud:" + tool.id, saved = store.get(key, {});
  const el = html(`<div class="aud">
    ${D.gen ? "" : `<div class="drop-slot"></div><div class="bar"><button class="btn ghost sm" id="smp">${D.video ? "Sample video" : "Sample audio"}</button><span class="muted" id="meta"></span></div>`}
    ${D.many ? `<ol class="aud-list" id="list"></ol>` : ""}
    ${D.hint ? `<p class="muted small">${esc(D.hint)}</p>` : ""}
    ${D.keypad ? `<div class="dtmf-pad">${"123A456B789C*0#D".split("").map((k) => `<button class="btn" data-k="${k}">${k}</button>`).join("")}</div>` : ""}
    ${D.gen || D.many ? "" : `<div class="aud-wave"><canvas id="wave" height="140" aria-label="Waveform${D.sel ? ". Drag to select a section" : ""}"></canvas>${D.sel ? `<div class="aud-selinfo muted small" id="selinfo">Drag on the waveform to select</div>` : ""}</div>`}
    <div class="ctrls aud-f"></div>
    <p class="status" id="out" role="status">${D.gen ? "Generating…" : "Loading the sample…"}</p>
    <div class="aud-res" id="res" hidden>${D.image ? `<div class="aud-img" id="img"></div>` : D.info ? "" : `<canvas id="rwave" height="90" aria-label="Result waveform"></canvas><audio id="player" controls preload="auto"></audio>`}
      <div class="bar">${D.info ? `<button class="btn sm" id="cprep">Copy report</button>` : D.image ? `<button class="btn primary" id="dl">Download PNG</button>${tool.id === "waveform-viewer" ? `<button class="btn ghost" id="dlsvg">Download SVG</button>` : ""}` : `<button class="btn primary" id="dl">Download WAV</button><span class="muted small" id="size"></span>`}</div>
      <div id="info"></div></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), st = $("#out");
  // fields
  const F = D.fields || [];
  $(".aud-f").innerHTML = F.map((f) => {
    const val = saved[f.id] ?? f.value;
    if (f.type === "range") return `<label class="fld"><span>${esc(f.label)} <output id="o-${f.id}"></output></span><input type="range" id="f-${f.id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${val}" data-unit="${esc(f.unit)}"></label>`;
    if (f.type === "select") return `<label class="fld"><span>${esc(f.label)}</span><select id="f-${f.id}">${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    if (f.type === "checkbox") return `<label class="fld chk"><input type="checkbox" id="f-${f.id}" ${val ? "checked" : ""}><span>${esc(f.label)}</span></label>`;
    return `<label class="fld"><span>${esc(f.label)}</span><input type="${f.type}" id="f-${f.id}" value="${esc(val)}" ${f.min != null ? `min="${f.min}" max="${f.max}" step="${f.step}"` : ""} ${f.type === "text" ? 'class="mono"' : ""}></label>`;
  }).join("");
  const v = (id) => { const i = $("#f-" + id); return i.type === "checkbox" ? i.checked : i.type === "range" || i.type === "number" ? +i.value : i.value; };
  const outs = () => F.filter((f) => f.type === "range").forEach((f) => { $("#o-" + f.id).textContent = `${v(f.id)}${f.unit ? " " + f.unit : ""}`; });
  outs();
  if (tool.id === "binaural-beats") { const sync = () => { $("#f-beat").closest(".fld").hidden = v("preset") !== "custom"; }; $("#f-preset").addEventListener("change", sync); sync(); }

  let input = null, fileName = "", bytesIn = null, result = null, sel = null, list = [], token = 0, url = "";
  const ctx = () => ({ sel, list, bytes: bytesIn, name: fileName });
  const run = async () => {
    const my = ++token;
    if (!D.gen && !(D.many ? list.length : input)) return;
    store.set(key, Object.fromEntries(F.map((f) => [f.id, v(f.id)])));
    st.className = "status"; st.textContent = "Working…";
    try {
      const r = await D.run(input, v, ctx()); if (my !== token) return;
      result = r; $("#res").hidden = false;
      if (r.html != null) $("#info").innerHTML = r.html;
      if (r.canvas) { $("#img").innerHTML = ""; r.canvas.className = "aud-canvas"; $("#img").appendChild(r.canvas); }
      if (r.out) {
        const blob = A.wavBlob(r.out, r.bits || 16); r.blob = blob;
        if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); $("#player").src = url;
        const cv = $("#rwave"); cv.width = cv.clientWidth * devicePixelRatio || 800; cv.height = 90 * devicePixelRatio; A.drawWave(cv, r.out, { color: "#43d18a", style: "mirror", sel: null });
        $("#size").textContent = `${bytes(blob.size)} · ${A.fmtTime(A.dur(r.out))} · ${(r.out.sr / 1000).toFixed(1).replace(/\.0$/, "")} kHz · ${r.out.ch.length === 1 ? "mono" : r.out.ch.length === 2 ? "stereo" : r.out.ch.length + " ch"} · ${r.bits || 16}-bit`;
      }
      if (D.sel || input) drawInput();
      st.className = r.note?.startsWith("⚠") ? "status warnc" : "status ok";
      st.textContent = r.note || (r.out ? `✓ Ready: ${A.fmtTime(A.dur(r.out))} of audio` : D.info ? `✓ ${fileName}` : "✓ Done");
    } catch (e) { if (my !== token) return; st.className = "status bad"; st.textContent = e.message; console.warn(e); }
  };
  const later = debounce(run, D.gen ? 250 : 350);
  el.querySelector(".aud-f").addEventListener("input", (e) => { outs(); if (["t0", "t1"].includes(e.target.id.slice(2)) && input) { sel = [v("t0"), v("t1")].sort((x, y) => x - y); drawInput(); } later(); });

  // input waveform with selection
  const drawInput = () => { const cv = $("#wave"); if (!cv || !input) return; cv.width = cv.clientWidth * devicePixelRatio || 800; cv.height = 140 * devicePixelRatio; A.drawWave(cv, input, { color: "#8eacff", style: "mirror", sel: D.sel ? sel : null }); if (D.sel && sel) $("#selinfo").textContent = `Selected ${A.fmtTime(sel[0])} → ${A.fmtTime(sel[1])} (${(sel[1] - sel[0]).toFixed(2)} s)`; };
  if (D.sel) {
    const cv = $("#wave"); let down = null;
    const tAt = (e) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * A.dur(input); };
    cv.addEventListener("pointerdown", (e) => { if (!input) return; down = tAt(e); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { if (down == null) return; const t = tAt(e); sel = [Math.min(down, t), Math.max(down, t)]; drawInput(); });
    cv.addEventListener("pointerup", (e) => { if (down == null) return; const t = tAt(e); down = null; if (sel && sel[1] - sel[0] < 0.02) sel = null; if (sel && $("#f-t0")) { $("#f-t0").value = sel[0].toFixed(2); $("#f-t1").value = sel[1].toFixed(2); } if (sel && $("#f-useSel")) $("#f-useSel").checked = true; drawInput(); run(); });
  }
  const loaded = (a, name, u8, size) => {
    input = a; fileName = name; bytesIn = u8; sel = null;
    if ($("#f-t0")) { const d = A.dur(a); $("#f-t0").value = (d * 0.2).toFixed(2); $("#f-t1").value = (d * 0.7).toFixed(2); $("#f-t0").max = $("#f-t1").max = d.toFixed(2); sel = [d * 0.2, d * 0.7]; }
    $("#meta").textContent = `${name} · ${size ? bytes(size) + " · " : ""}${A.fmtTime(A.dur(a))} · ${(a.sr / 1000).toFixed(1).replace(/\.0$/, "")} kHz · ${a.ch.length === 1 ? "mono" : a.ch.length === 2 ? "stereo" : a.ch.length + " channels"}`;
    drawInput(); run();
  };
  const open = async (files) => {
    st.className = "status"; st.textContent = "Decoding…";
    try {
      if (D.many) { for (const f of files) { const { audio } = await A.decode(f); list.push({ name: f.name, audio }); } renderList(); run(); return; }
      const f = files[0], { audio, bytes: u8 } = await A.decode(f); loaded(audio, f.name, u8, f.size);
    } catch (e) { st.className = "status bad"; st.textContent = e.message; }
  };
  const renderList = () => { $("#list").innerHTML = list.map((x, i) => `<li><span class="grow">${esc(x.name)}</span><span class="muted small">${A.fmtTime(A.dur(x.audio))}</span><button class="btn sm ghost" data-up="${i}" ${i ? "" : "disabled"} aria-label="Move up">↑</button><button class="btn sm ghost" data-dn="${i}" ${i < list.length - 1 ? "" : "disabled"} aria-label="Move down">↓</button><button class="btn sm ghost" data-rm="${i}" aria-label="Remove">✕</button></li>`).join(""); $("#meta").textContent = list.length ? `${list.length} clips · ${A.fmtTime(list.reduce((t, x) => t + A.dur(x.audio), 0))} total` : ""; };
  if (D.many) $("#list").onclick = (e) => { const d = e.target.dataset; if (d.up) [list[d.up - 1], list[d.up]] = [list[d.up], list[d.up - 1]]; else if (d.dn) [list[+d.dn + 1], list[d.dn]] = [list[d.dn], list[+d.dn + 1]]; else if (d.rm) list.splice(d.rm, 1); else return; renderList(); run(); };
  if (!D.gen) {
    dropzone(el.querySelector(".drop-slot"), { label: D.many ? "Drop audio files to join (or choose several)" : D.video ? "Drop a video or audio file" : "Drop an audio file (MP3, WAV, M4A, Ogg, FLAC…)", accept: D.video ? "video/*,audio/*" : "audio/*,video/*", multiple: !!D.many, onFiles: open });
    $("#smp").onclick = async () => {
      if (D.many) { const a = A.sampleClip(); list = [{ name: "melody-part-1.wav", audio: A.slice(a, 0, 3) }, { name: "melody-part-2.wav", audio: A.slice(a, 3.3, 6.3) }, { name: "melody-part-3.wav", audio: A.slice(a, 6.5, 8.4) }]; renderList(); return run(); }
      if (D.video) { st.textContent = "Making a 3-second sample video…"; try { const { sampleVideo } = await import("./video.js"); const f = await sampleVideo(); return open([f]); } catch (e) { /* fall back to plain audio */ } }
      loaded(A.sampleClip(), "sample-melody.wav", null, 0);
    };
    $("#smp").click();
  } else run();
  // keypad: play a tone live
  if (D.keypad) { let ac; el.querySelector(".dtmf-pad").addEventListener("click", (e) => { const k = e.target.dataset.k; if (!k) return; ac ??= new AudioContext(); const t = ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + 0.005); g.gain.setValueAtTime(0.15, t + 0.15); g.gain.linearRampToValueAtTime(0, t + 0.16); g.connect(ac.destination); for (const f of DTMF[k]) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.17); } $("#f-num").value += k; later(); }); }
  // downloads
  const base = () => (result?.name || (fileName || tool.id).replace(/\.[a-z0-9]+$/i, "") + (result?.suffix ?? ""));
  $("#dl") && ($("#dl").onclick = async () => { if (!result) return; if (result.canvas) { const b = await new Promise((r) => result.canvas.toBlob(r, "image/png")); return download(b, base() + (tool.id === "audio-spectrogram" ? "-spectrogram" : "-waveform") + ".png", "image/png"); } if (result.blob) download(result.blob, base() + ".wav", "audio/wav"); });
  $("#dlsvg") && ($("#dlsvg").onclick = () => result?.svg && download(result.svg, base() + "-waveform.svg", "image/svg+xml"));
  $("#cprep") && ($("#cprep").onclick = () => copy([...el.querySelectorAll("#info tr")].map((r) => `${r.cells[0].textContent}: ${r.cells[1].textContent}`).join("\n")));
  addEventListener("resize", drawInput);
  return () => { token++; if (url) URL.revokeObjectURL(url); removeEventListener("resize", drawInput); };
}

// ---------- helpers ----------
function waveSvg(a, v) {
  const W = v("w"), H = v("h"), { mn, mx } = A.peaks(a, Math.min(W, 1200)), cols = mn.length, sx = W / cols, mid = H / 2;
  let body = "";
  if (v("style") === "bars") { const bw = Math.max(2, Math.round(W / 140)), gap = Math.max(1, Math.round(bw / 2)); for (let x = 0; x < W; x += bw + gap) { let m = 0; for (let k = Math.floor(x / sx); k < Math.min(cols, Math.ceil((x + bw) / sx)); k++) m = Math.max(m, mx[k], -mn[k]); const h = Math.max(2, m * H * 0.92); body += `<rect x="${x}" y="${(mid - h / 2).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="${Math.min(bw / 2, 3)}"/>`; } }
  else { let top = "", bot = ""; for (let i = 0; i < cols; i++) { const x = (i * sx).toFixed(1); if (v("style") === "top") top += `${i ? "L" : "M"}${x} ${(H - Math.max(mx[i], -mn[i]) * H * 0.95).toFixed(1)}`; else { top += `${i ? "L" : "M"}${x} ${(mid - mx[i] * mid * 0.95).toFixed(1)}`; bot = `L${x} ${(mid - mn[i] * mid * 0.95).toFixed(1)}` + bot; } } body = v("style") === "top" ? `<path d="${top}L${W} ${H}L0 ${H}Z"/>` : v("style") === "line" ? `<path d="${top}" fill="none" stroke="${v("color")}" stroke-width="${Math.max(1, H / 120)}"/>` : `<path d="${top}${bot}Z"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${v("transp") ? "" : `<rect width="${W}" height="${H}" fill="${v("bg")}"/>`}<g fill="${v("color")}">${body}</g></svg>`;
}

function spectroImage(a, v) {
  const size = +v("size"), sp = A.spectrogram(a, size, 1600), H = v("h"), W = sp.frames.length, nyq = a.sr / 2, fmax = Math.min(v("fmax"), nyq), fmin = 20, range = v("range");
  if (!W) throw new Error("The clip is too short for a spectrogram");
  const axis = 64, foot = 28, c = document.createElement("canvas"); c.width = W + axis; c.height = H + foot;
  const g = c.getContext("2d"); g.fillStyle = "#0b0e14"; g.fillRect(0, 0, c.width, c.height);
  const img = g.createImageData(W, H), log = v("scale") === "log";
  const yToBin = new Float32Array(H); for (let y = 0; y < H; y++) { const k = 1 - y / (H - 1); const f = log ? fmin * (fmax / fmin) ** k : k * fmax; yToBin[y] = (f / nyq) * sp.bins; }
  let top = -Infinity; for (const fr of sp.frames) for (let i = 1; i < fr.length; i++) if (fr[i] > top) top = fr[i];
  const ramp = (t) => { // dark → indigo → magenta → amber → near-white (perceptually ordered)
    const stops = [[11, 14, 20], [49, 46, 129], [160, 50, 140], [240, 110, 60], [252, 220, 120], [255, 250, 235]]; const p = Math.max(0, Math.min(0.999, t)) * (stops.length - 1), i = Math.floor(p), f = p - i; return stops[i].map((x, k) => x + (stops[i + 1][k] - x) * f); };
  for (let x = 0; x < W; x++) { const fr = sp.frames[x]; for (let y = 0; y < H; y++) { const b = yToBin[y], i = Math.floor(b), f = b - i, m = (fr[i] ?? -200) * (1 - f) + (fr[i + 1] ?? -200) * f, t = (m - (top - range)) / range, [r, gg, bb] = ramp(t), o = (y * W + x) * 4; img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = bb; img.data[o + 3] = 255; } }
  g.putImageData(img, axis, 0);
  g.fillStyle = "#8f9bb0"; g.font = "12px Inter, system-ui, sans-serif"; g.textAlign = "right"; g.textBaseline = "middle";
  const ticks = log ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 40000].filter((f) => f >= fmin && f <= fmax) : Array.from({ length: 6 }, (_, i) => Math.round((fmax * i) / 5));
  for (const f of ticks) { const y = log ? (1 - Math.log(f / fmin) / Math.log(fmax / fmin)) * (H - 1) : (1 - f / fmax) * (H - 1); g.fillText(f >= 1000 ? f / 1000 + " kHz" : f + " Hz", axis - 8, Math.min(H - 6, Math.max(6, y))); g.fillRect(axis - 4, y, 3, 1); }
  g.textAlign = "center"; g.textBaseline = "top"; const d = A.dur(a), step = d > 120 ? 30 : d > 30 ? 10 : d > 8 ? 2 : 1;
  for (let t = 0; t <= d; t += step) { const x = axis + (t / d) * W; g.fillText(A.fmtTime(t).replace(/\.\d+$/, ""), Math.min(c.width - 20, Math.max(axis + 14, x)), H + 8); }
  // dominant frequency over the clip
  const avg = new Float32Array(sp.bins); for (const fr of sp.frames) for (let i = 0; i < sp.bins; i++) avg[i] += 10 ** (fr[i] / 10);
  let bi = 2; for (let i = 2; i < sp.bins; i++) if (avg[i] > avg[bi]) bi = i;
  const y0 = avg[bi - 1], y1 = avg[bi], y2 = avg[bi + 1] ?? y1, off = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1), fDom = ((bi + off) * a.sr) / size;
  return { out: null, canvas: c, note: `Strongest frequency: ${fDom.toFixed(1)} Hz (${A.noteOf(fDom)}) · ${W} time slices × ${sp.bins} bands` };
}

function inspectHtml(a, c) {
  const s = A.stats(a), u8 = c.bytes, part = c.sel ? A.stats(A.slice(a, c.sel[0], c.sel[1])) : null, rows = [];
  const fmt = u8 ? sniff(u8) : "WAV (generated sample)";
  rows.push(["Format", fmt], ["Duration", `${A.fmtTime(A.dur(a))} (${A.dur(a).toFixed(3)} s)`], ["Sample rate", `${a.sr.toLocaleString()} Hz`], ["Channels", a.ch.length === 1 ? "1 (mono)" : a.ch.length === 2 ? "2 (stereo)" : String(a.ch.length)]);
  if (u8) rows.push(["Average bitrate", `${Math.round((u8.length * 8) / A.dur(a) / 1000)} kbps`]);
  rows.push(["Peak level", A.fmtDb(s.peakDb)], ["Average level (RMS)", A.fmtDb(s.rmsDb)], ["Crest factor", isFinite(s.peakDb - s.rmsDb) ? `${(s.peakDb - s.rmsDb).toFixed(1)} dB` : "—"], ["Clipped samples", s.clip ? `${s.clip.toLocaleString()} (distortion likely)` : "none"], ["DC offset", `${(s.dc * 100).toFixed(3)} %`]);
  if (a.ch.length === 2) { const [L, R] = a.ch; let num = 0, dl = 0, dr = 0; for (let i = 0; i < L.length; i += 4) { num += L[i] * R[i]; dl += L[i] * L[i]; dr += R[i] * R[i]; } const corr = num / Math.sqrt(dl * dr || 1); rows.push(["Stereo correlation", `${corr.toFixed(2)} ${corr > 0.98 ? "(effectively mono)" : corr < 0 ? "(phase problems: may vanish in mono)" : "(real stereo)"}`]); }
  const sil = A.silences(a, -50, 0.5); rows.push(["Silent stretches (> 0.5 s under −50 dB)", sil.length ? `${sil.length}, ${sil.reduce((t, [x, y]) => t + y - x, 0).toFixed(1)} s total` : "none"]);
  if (part) rows.push(["Selection", `${A.fmtTime(c.sel[0])} → ${A.fmtTime(c.sel[1])} · peak ${A.fmtDb(part.peakDb)} · RMS ${A.fmtDb(part.rmsDb)}`]);
  if (u8) for (const [k, val] of id3(u8)) rows.push([k, val]);
  return `<table class="kv">${rows.map(([k, val]) => `<tr><th>${esc(k)}</th><td>${esc(val)}</td></tr>`).join("")}</table>`;
}
function sniff(u8) {
  const s = String.fromCharCode(...u8.subarray(0, 12));
  if (s.startsWith("RIFF") && s.slice(8) === "WAVE") { const dv = new DataView(u8.buffer, u8.byteOffset); const fmt = dv.getUint16(20, true), bits = dv.getUint16(34, true); return `WAV (${fmt === 3 ? "float" : fmt === 1 ? "PCM" : "codec " + fmt}, ${bits}-bit)`; }
  if (s.startsWith("ID3") || (u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0)) return "MP3";
  if (s.startsWith("fLaC")) return "FLAC (lossless)";
  if (s.startsWith("OggS")) return String.fromCharCode(...u8.subarray(28, 36)).includes("Opus") ? "Ogg Opus" : "Ogg Vorbis";
  if (s.slice(4, 8) === "ftyp") return `MP4 / M4A (${s.slice(8, 12).trim()})`;
  if (u8[0] === 0x1a && u8[1] === 0x45) return "WebM / Matroska";
  if (u8[0] === 0xff && (u8[1] & 0xf6) === 0xf0) return "AAC (ADTS)";
  return "Unknown container";
}
function id3(u8) {
  const out = []; if (String.fromCharCode(...u8.subarray(0, 3)) !== "ID3") return out;
  const ver = u8[3], size = ((u8[6] & 127) << 21) | ((u8[7] & 127) << 14) | ((u8[8] & 127) << 7) | (u8[9] & 127), names = { TIT2: "Title", TPE1: "Artist", TALB: "Album", TYER: "Year", TDRC: "Year", TCON: "Genre", TRCK: "Track", TPE2: "Album artist", TCOM: "Composer", COMM: "Comment", APIC: "Cover art" };
  for (let o = 10; o + 10 < Math.min(u8.length, 10 + size);) {
    const id = String.fromCharCode(...u8.subarray(o, o + 4)); if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const len = ver === 4 ? ((u8[o + 4] & 127) << 21) | ((u8[o + 5] & 127) << 14) | ((u8[o + 6] & 127) << 7) | (u8[o + 7] & 127) : (u8[o + 4] << 24) | (u8[o + 5] << 16) | (u8[o + 6] << 8) | u8[o + 7];
    if (names[id]) { if (id === "APIC") out.push([names[id], `embedded image, ${len.toLocaleString()} bytes`]); else { const enc = u8[o + 10], body = u8.subarray(o + 11 + (id === "COMM" ? 3 : 0), o + 10 + len); let t = enc === 1 || enc === 2 ? new TextDecoder(enc === 1 ? "utf-16" : "utf-16be").decode(body) : new TextDecoder(enc === 3 ? "utf-8" : "latin1").decode(body); t = t.replace(/\0/g, " ").trim(); if (t) out.push([names[id], t]); } }
    o += 10 + len;
  }
  return out;
}
