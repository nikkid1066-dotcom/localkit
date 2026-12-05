// Live tools: stopwatch, timers, pomodoro, tone and noise generators, metronome, scientific calculator.
// Everything runs on timers or Web Audio; mount() returns a cleanup that stops them when you leave the tool.
import { html, esc, copy, download, toast, store } from "../ui.js";

export const IMPLEMENTED = ["stopwatch", "countdown-timer", "pomodoro-timer", "tone-generator", "white-pink-brown-noise", "metronome", "scientific-calculator"];

const pad = (n, w = 2) => String(Math.floor(n)).padStart(w, "0");
const clock = (ms, cs = true) => { ms = Math.max(0, ms); const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), c = Math.floor((ms % 1000) / 10); return (h ? h + ":" + pad(m) : pad(m)) + ":" + pad(s) + (cs ? "." + pad(c) : ""); };

// one shared AudioContext, created on the first user gesture
let AC = null;
const audio = () => { AC ??= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC; };
function beep({ f = 880, dur = 0.15, at = 0, vol = 0.3, type = "sine" } = {}) {
  const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
const alarm = () => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) beep({ f: 988, dur: 0.12, at: i * 0.9 + j * 0.18, vol: 0.35 }); };
function notify(title, body) { try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(title, { body }); } catch {} }
const askNotify = () => { try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch {} };

export default function mount(root, { tool }) {
  return { "stopwatch": stopwatch, "countdown-timer": timer, "pomodoro-timer": pomodoro, "tone-generator": tone, "white-pink-brown-noise": noise, "metronome": metronome, "scientific-calculator": sci }[tool.id](root, tool);
}

// ---------- stopwatch ----------
function stopwatch(root) {
  const el = html(`<div class="livew"><div class="big-clock" id="out">00:00.00</div><div class="bar center"><button class="btn primary" id="go">Start</button><button class="btn ghost" id="lap" disabled>Lap</button><button class="btn ghost" id="rst">Reset</button></div><p class="muted center">Keyboard: Space starts and stops, L records a lap, R resets.</p><div id="laps"></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let start = 0, acc = 0, running = false, laps = [], raf = 0;
  const now = () => acc + (running ? performance.now() - start : 0);
  const draw = () => { $("#out").textContent = clock(now()); if (running) raf = requestAnimationFrame(draw); };
  const toggle = () => { if (running) { acc = now(); running = false; } else { start = performance.now(); running = true; draw(); } $("#go").textContent = running ? "Stop" : acc ? "Resume" : "Start"; $("#lap").disabled = !running; $("#go").classList.toggle("stop", running); };
  const lap = () => { if (!running) return; const t = now(); laps.push(t); drawLaps(); };
  const reset = () => { running = false; acc = 0; laps = []; cancelAnimationFrame(raf); $("#out").textContent = clock(0); $("#go").textContent = "Start"; $("#lap").disabled = true; $("#go").classList.remove("stop"); drawLaps(); };
  function drawLaps() {
    if (!laps.length) return ($("#laps").innerHTML = "");
    const splits = laps.map((t, i) => t - (laps[i - 1] || 0)), best = Math.min(...splits), worst = Math.max(...splits);
    $("#laps").innerHTML = `<div class="bar"><b class="c-th">Laps</b><button class="btn sm ghost" id="lcsv">Download CSV</button><button class="btn sm ghost" id="lcp">Copy</button></div><table class="dtable"><thead><tr><th>Lap</th><th>Lap time</th><th>Total</th></tr></thead><tbody>${laps.map((t, i) => [i, t]).reverse().map(([i, t]) => `<tr class="${laps.length > 2 && splits[i] === best ? "best" : laps.length > 2 && splits[i] === worst ? "worst" : ""}"><td>${i + 1}</td><td>${clock(splits[i])}</td><td>${clock(t)}</td></tr>`).join("")}</tbody></table>`;
    const rows = laps.map((t, i) => `${i + 1},${clock(splits[i])},${clock(t)}`);
    $("#lcsv").onclick = () => download("lap,lap_time,total\n" + rows.join("\n"), "laps.csv", "text/csv");
    $("#lcp").onclick = () => copy(rows.map((r) => r.replace(/,/g, "\t")).join("\n"));
  }
  $("#go").onclick = toggle; $("#lap").onclick = lap; $("#rst").onclick = reset;
  const key = (e) => { if (e.target.closest("input,textarea,select")) return; if (e.code === "Space") { e.preventDefault(); toggle(); } else if (e.key === "l" || e.key === "L") lap(); else if (e.key === "r" || e.key === "R") reset(); };
  document.addEventListener("keydown", key);
  return () => { cancelAnimationFrame(raf); document.removeEventListener("keydown", key); };
}

// ---------- countdown timer ----------
function timer(root) {
  const saved = store.get("live:timer", { m: 5, s: 0 });
  const el = html(`<div class="livew"><div class="ring-wrap"><svg viewBox="0 0 120 120" class="ring"><circle cx="60" cy="60" r="54" class="ring-bg"/><circle cx="60" cy="60" r="54" class="ring-fg" id="arc"/></svg><div class="big-clock" id="out">05:00</div></div>
    <div class="ctrls center"><label class="fld"><span>Hours</span><input id="hh" type="number" min="0" max="99" value="0"></label><label class="fld"><span>Minutes</span><input id="mm" type="number" min="0" max="59" value="${saved.m}"></label><label class="fld"><span>Seconds</span><input id="ss" type="number" min="0" max="59" value="${saved.s}"></label></div>
    <div class="bar center presets">${[1, 3, 5, 10, 15, 25, 30, 60].map((m) => `<button class="btn sm ghost" data-m="${m}">${m} min</button>`).join("")}</div>
    <div class="bar center"><button class="btn primary" id="go">Start</button><button class="btn ghost" id="rst">Reset</button><label class="fld chk"><input type="checkbox" id="snd" checked><span>Sound the alarm</span></label></div><p class="status center" id="st" role="status"></p></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let total = 0, left = 0, end = 0, running = false, iv = 0;
  const C = 2 * Math.PI * 54; $("#arc").style.strokeDasharray = C;
  const read = () => ((+$("#hh").value || 0) * 3600 + (+$("#mm").value || 0) * 60 + (+$("#ss").value || 0)) * 1000;
  const draw = () => { const ms = running ? end - Date.now() : left; $("#out").textContent = clock(Math.ceil(ms / 1000) * 1000, false); $("#arc").style.strokeDashoffset = total ? C * (1 - Math.max(0, ms) / total) : 0; document.title = running ? `${clock(Math.ceil(ms / 1000) * 1000, false)} · Timer` : document.title; };
  const set = () => { if (running) return; total = left = read(); store.set("live:timer", { m: +$("#mm").value || 0, s: +$("#ss").value || 0 }); draw(); };
  const tick = () => { if (end - Date.now() <= 0) { running = false; clearInterval(iv); left = 0; draw(); $("#go").textContent = "Start"; $("#st").textContent = "⏰ Time's up!"; el.classList.add("done"); if ($("#snd").checked) alarm(); notify("Time's up", "Your LOCALKIT timer finished."); } else draw(); };
  $("#go").onclick = () => {
    audio(); askNotify(); el.classList.remove("done"); $("#st").textContent = "";
    if (running) { left = end - Date.now(); running = false; clearInterval(iv); $("#go").textContent = "Resume"; }
    else { if (!left) set(); if (!left) return toast("Set a time first"); end = Date.now() + left; running = true; iv = setInterval(tick, 200); $("#go").textContent = "Pause"; }
    draw();
  };
  $("#rst").onclick = () => { running = false; clearInterval(iv); left = 0; set(); $("#go").textContent = "Start"; $("#st").textContent = ""; el.classList.remove("done"); };
  el.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { $("#hh").value = Math.floor(b.dataset.m / 60); $("#mm").value = b.dataset.m % 60; $("#ss").value = 0; $("#rst").onclick(); }));
  el.querySelectorAll("input[type=number]").forEach((i) => i.addEventListener("input", set));
  const title = document.title; set();
  return () => { clearInterval(iv); document.title = title; };
}

// ---------- pomodoro ----------
function pomodoro(root) {
  const cfg = store.get("live:pomo", { focus: 25, short: 5, long: 15, every: 4 });
  const el = html(`<div class="livew pomo"><div class="bar center modes"><button class="btn sm" data-p="focus">Focus</button><button class="btn sm" data-p="short">Short break</button><button class="btn sm" data-p="long">Long break</button></div>
    <div class="ring-wrap"><svg viewBox="0 0 120 120" class="ring"><circle cx="60" cy="60" r="54" class="ring-bg"/><circle cx="60" cy="60" r="54" class="ring-fg" id="arc"/></svg><div class="big-clock" id="out">25:00</div><div class="pomo-lbl" id="lbl">Focus</div></div>
    <div class="bar center"><button class="btn primary" id="go">Start</button><button class="btn ghost" id="skip">Skip</button><button class="btn ghost" id="rst">Reset</button></div>
    <p class="center" id="rounds"></p>
    <details><summary>Settings</summary><div class="ctrls"><label class="fld"><span>Focus (min)</span><input type="number" id="focus" min="1" value="${cfg.focus}"></label><label class="fld"><span>Short break</span><input type="number" id="short" min="1" value="${cfg.short}"></label><label class="fld"><span>Long break</span><input type="number" id="long" min="1" value="${cfg.long}"></label><label class="fld"><span>Long break every</span><input type="number" id="every" min="2" value="${cfg.every}"></label><label class="fld chk"><input type="checkbox" id="auto" checked><span>Start the next round automatically</span></label><label class="fld chk"><input type="checkbox" id="snd" checked><span>Sound</span></label></div></details></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q), C = 2 * Math.PI * 54; $("#arc").style.strokeDasharray = C;
  const NAMES = { focus: "Focus", short: "Short break", long: "Long break" };
  let phase = "focus", done = 0, left = 0, total = 0, end = 0, running = false, iv = 0; const title = document.title;
  const mins = (p) => Math.max(1, +$("#" + p).value || cfg[p]);
  const draw = () => { const ms = running ? end - Date.now() : left; const txt = clock(Math.ceil(ms / 1000) * 1000, false); $("#out").textContent = txt; $("#lbl").textContent = NAMES[phase]; $("#arc").style.strokeDashoffset = C * (1 - Math.max(0, ms) / total); el.dataset.phase = phase; $("#rounds").innerHTML = `${"●".repeat(done % mins("every"))}${"○".repeat(mins("every") - (done % mins("every")))} <span class="muted">· ${done} focus round${done === 1 ? "" : "s"} done today</span>`; el.querySelectorAll("[data-p]").forEach((b) => b.classList.toggle("primary", b.dataset.p === phase)); if (running) document.title = `${txt} · ${NAMES[phase]}`; };
  const setPhase = (p) => { phase = p; total = left = mins(p) * 60000; running = false; clearInterval(iv); $("#go").textContent = "Start"; draw(); };
  const next = () => { if (phase === "focus") { done++; phase = done % mins("every") === 0 ? "long" : "short"; } else phase = "focus"; setPhase(phase); if ($("#auto").checked) start(); };
  const tick = () => { if (end - Date.now() <= 0) { if ($("#snd").checked) phase === "focus" ? alarm() : [0, 0.25].forEach((at) => beep({ f: 660, at, dur: 0.2 })); notify(phase === "focus" ? "Focus round done" : "Break over", phase === "focus" ? "Time for a break." : "Back to focus."); next(); } else draw(); };
  function start() { if (!left) left = total; end = Date.now() + left; running = true; clearInterval(iv); iv = setInterval(tick, 250); $("#go").textContent = "Pause"; draw(); }
  $("#go").onclick = () => { audio(); askNotify(); if (running) { left = end - Date.now(); running = false; clearInterval(iv); $("#go").textContent = "Resume"; draw(); } else start(); };
  $("#skip").onclick = () => { const a = $("#auto").checked; $("#auto").checked = false; next(); $("#auto").checked = a; };
  $("#rst").onclick = () => { done = 0; setPhase("focus"); document.title = title; };
  el.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => setPhase(b.dataset.p)));
  el.querySelectorAll("details input[type=number]").forEach((i) => i.addEventListener("change", () => { store.set("live:pomo", { focus: mins("focus"), short: mins("short"), long: mins("long"), every: mins("every") }); if (!running) setPhase(phase); }));
  setPhase("focus");
  return () => { clearInterval(iv); document.title = title; };
}

// ---------- tone generator ----------
const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteOf = (f) => { const n = Math.round(12 * Math.log2(f / 440)) + 57; const cents = Math.round(1200 * Math.log2(f / (440 * 2 ** ((n - 57) / 12)))); return `${NOTES[((n % 12) + 12) % 12]}${Math.floor(n / 12)}${cents ? ` ${cents > 0 ? "+" : ""}${cents}¢` : ""}`; };
function tone(root) {
  const s = store.get("live:tone", { f: 440, type: "sine", vol: 30 });
  const el = html(`<div class="livew"><div class="big-clock" id="out">${s.f} Hz</div><p class="center muted" id="note"></p>
    <label class="fld wide"><span>Frequency</span><input type="range" id="fr" min="0" max="1000" step="1"></label>
    <div class="ctrls"><label class="fld"><span>Hz</span><input type="number" id="hz" min="1" max="22000" step="any" value="${s.f}"></label><label class="fld"><span>Wave</span><select id="wave">${["sine", "square", "triangle", "sawtooth"].map((w) => `<option ${w === s.type ? "selected" : ""}>${w}</option>`).join("")}</select></label><label class="fld"><span>Volume</span><input type="range" id="vol" min="0" max="100" value="${s.vol}"></label><label class="fld"><span>Balance (L / R)</span><input type="range" id="pan" min="-100" max="100" value="0"></label></div>
    <div class="bar center presets">${[[60, "60 Hz hum"], [100, "100"], [261.63, "C4"], [440, "A4 440"], [1000, "1 kHz"], [4000, "4 kHz"], [10000, "10 kHz"], [15000, "15 kHz"]].map(([f, l]) => `<button class="btn sm ghost" data-f="${f}">${l}</button>`).join("")}</div>
    <div class="bar center"><button class="btn primary" id="go">Play</button><button class="btn ghost" id="dn">− 1 Hz</button><button class="btn ghost" id="up">+ 1 Hz</button><button class="btn ghost" id="wav">Download 5 s WAV</button></div>
    <p class="muted center">Start with the volume low, especially with headphones. Very high and very low tones can be hard to hear but still loud.</p></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let osc = null, gain = null, pan = null;
  const toSlider = (f) => Math.round((Math.log10(f / 20) / 3) * 1000), fromSlider = (x) => 20 * 10 ** ((x / 1000) * 3);
  const f = () => Math.min(22000, Math.max(1, +$("#hz").value || 440));
  const upd = () => { const F = f(); $("#out").textContent = `${+F.toFixed(2)} Hz`; $("#note").textContent = `Nearest note: ${noteOf(F)} · wavelength ${(343 / F).toFixed(F < 100 ? 2 : 3)} m in air`; $("#fr").value = toSlider(F); if (osc) { osc.frequency.setTargetAtTime(F, AC.currentTime, 0.01); osc.type = $("#wave").value; gain.gain.setTargetAtTime(($("#vol").value / 100) ** 2 * 0.5, AC.currentTime, 0.02); pan.pan.value = $("#pan").value / 100; } store.set("live:tone", { f: F, type: $("#wave").value, vol: +$("#vol").value }); };
  const stop = () => { if (!osc) return; gain.gain.setTargetAtTime(0, AC.currentTime, 0.02); const o = osc; setTimeout(() => o.stop(), 120); osc = null; $("#go").textContent = "Play"; $("#go").classList.remove("stop"); };
  $("#go").onclick = () => { if (osc) return stop(); const a = audio(); osc = a.createOscillator(); gain = a.createGain(); pan = a.createStereoPanner(); gain.gain.value = 0; osc.connect(gain).connect(pan).connect(a.destination); osc.start(); $("#go").textContent = "Stop"; $("#go").classList.add("stop"); upd(); };
  $("#fr").oninput = () => { $("#hz").value = +fromSlider(+$("#fr").value).toFixed(1); upd(); };
  ["#hz", "#wave", "#vol", "#pan"].forEach((q) => $(q).addEventListener("input", upd));
  $("#dn").onclick = () => { $("#hz").value = +(f() - 1).toFixed(2); upd(); }; $("#up").onclick = () => { $("#hz").value = +(f() + 1).toFixed(2); upd(); };
  el.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { $("#hz").value = b.dataset.f; upd(); }));
  $("#wav").onclick = () => { const sr = 44100, n = sr * 5, F = f(), vol = ($("#vol").value / 100) ** 2 * 0.8, w = $("#wave").value; const data = new Float32Array(n); for (let i = 0; i < n; i++) { const ph = (F * i / sr) % 1; let x = w === "sine" ? Math.sin(2 * Math.PI * ph) : w === "square" ? (ph < 0.5 ? 1 : -1) : w === "triangle" ? 1 - 4 * Math.abs(ph - 0.5) : 2 * ph - 1; const env = Math.min(1, i / 441, (n - i) / 441); data[i] = x * vol * env; } download(wav(data, sr), `tone-${+F.toFixed(2)}hz-${w}.wav`, "audio/wav"); };
  upd();
  return stop;
}
export function wav(samples, sr, ch = 1) { // 16-bit PCM WAV from interleaved Float32 samples
  const b = new ArrayBuffer(44 + samples.length * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([b], { type: "audio/wav" });
}

// ---------- noise ----------
function noiseBuffer(kind, sr, seconds) {
  const n = sr * seconds, d = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w * 0.5;
    else if (kind === "pink") { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  }
  const fade = Math.min(n / 2, sr * 0.05); for (let i = 0; i < fade; i++) { const k = i / fade; d[n - 1 - i] = d[n - 1 - i] * k + d[fade - 1 - i] * (1 - k); } // smooth loop seam
  return d;
}
function noise(root) {
  const s = store.get("live:noise", { kind: "pink", vol: 40, mins: 0 });
  const el = html(`<div class="livew"><div class="bar center modes">${[["white", "White"], ["pink", "Pink"], ["brown", "Brown"]].map(([k, l]) => `<button class="btn" data-k="${k}">${l}</button>`).join("")}</div>
    <p class="center muted" id="desc"></p><canvas id="viz" class="noise-viz" width="800" height="120"></canvas>
    <div class="ctrls center"><label class="fld"><span>Volume</span><input type="range" id="vol" min="0" max="100" value="${s.vol}"></label><label class="fld"><span>Tone (low-pass)</span><input type="range" id="lp" min="0" max="100" value="100"></label><label class="fld"><span>Stop after</span><select id="mins">${[[0, "Never"], [15, "15 min"], [30, "30 min"], [60, "1 hour"], [120, "2 hours"], [480, "8 hours"]].map(([m, l]) => `<option value="${m}" ${m == s.mins ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <div class="bar center"><button class="btn primary" id="go">Play</button><button class="btn ghost" id="dl">Download 30 s WAV</button></div><p class="status center" id="st"></p></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const DESC = { white: "Equal energy at every frequency. Bright and hissy, good for masking voices.", pink: "Energy falls by 3 dB per octave. Softer and more natural, like steady rain.", brown: "Energy falls by 6 dB per octave. Deep and rumbly, like a waterfall or distant thunder." };
  let kind = s.kind, src = null, gain = null, lp = null, an = null, raf = 0, stopAt = 0;
  const lpHz = () => 200 * 100 ** ($("#lp").value / 100);
  const save = () => store.set("live:noise", { kind, vol: +$("#vol").value, mins: +$("#mins").value });
  const start = () => { const a = audio(); const buf = a.createBuffer(1, a.sampleRate * 4, a.sampleRate); buf.copyToChannel(noiseBuffer(kind, a.sampleRate, 4), 0); src = a.createBufferSource(); src.buffer = buf; src.loop = true; gain = a.createGain(); gain.gain.value = 0; lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = lpHz(); an = a.createAnalyser(); an.fftSize = 2048; src.connect(lp).connect(gain).connect(an).connect(a.destination); src.start(); gain.gain.setTargetAtTime(($("#vol").value / 100) ** 2, a.currentTime, 0.3); $("#go").textContent = "Stop"; $("#go").classList.add("stop"); stopAt = +$("#mins").value ? Date.now() + $("#mins").value * 60000 : 0; draw(); };
  const stop = () => { if (!src) return; gain.gain.setTargetAtTime(0, AC.currentTime, 0.15); const s0 = src; setTimeout(() => s0.stop(), 600); src = null; cancelAnimationFrame(raf); $("#go").textContent = "Play"; $("#go").classList.remove("stop"); $("#st").textContent = ""; };
  function draw() {
    const c = $("#viz"), g = c.getContext("2d"), data = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(data);
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = getComputedStyle(c).color; const bars = 100;
    for (let i = 0; i < bars; i++) { const idx = Math.floor((data.length - 1) * (Math.pow(1000, i / bars) - 1) / 999); const h = (data[idx] / 255) * c.height; g.fillRect(i * (c.width / bars), c.height - h, c.width / bars - 2, h); }
    if (stopAt) { const left = stopAt - Date.now(); $("#st").textContent = left > 0 ? `Stops in ${clock(left, false)}` : ""; if (left <= 0) return stop(); }
    raf = requestAnimationFrame(draw);
  }
  const setKind = (k) => { kind = k; el.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("primary", b.dataset.k === k)); $("#desc").textContent = DESC[k]; save(); if (src) { stop(); setTimeout(start, 200); } };
  el.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => setKind(b.dataset.k)));
  $("#go").onclick = () => (src ? stop() : start());
  $("#vol").oninput = () => { save(); if (gain) gain.gain.setTargetAtTime(($("#vol").value / 100) ** 2, AC.currentTime, 0.05); };
  $("#lp").oninput = () => { if (lp) lp.frequency.setTargetAtTime(lpHz(), AC.currentTime, 0.05); };
  $("#mins").onchange = () => { save(); stopAt = +$("#mins").value && src ? Date.now() + $("#mins").value * 60000 : 0; };
  $("#dl").onclick = () => { const sr = 44100, d = noiseBuffer(kind, sr, 30), v = ($("#vol").value / 100) ** 2 || 0.3; for (let i = 0; i < d.length; i++) d[i] *= v; download(wav(d, sr), `${kind}-noise-30s.wav`, "audio/wav"); };
  setKind(kind);
  return () => { stop(); cancelAnimationFrame(raf); };
}

// ---------- metronome ----------
function metronome(root) {
  const s = store.get("live:metro", { bpm: 100, beats: 4, sub: 1 });
  const el = html(`<div class="livew"><div class="big-clock" id="out">${s.bpm}<small> BPM</small></div><p class="center muted" id="tempo"></p><div class="beats" id="beats"></div>
    <label class="fld wide"><span>Tempo</span><input type="range" id="bpm" min="20" max="300" value="${s.bpm}"></label>
    <div class="ctrls center"><label class="fld"><span>Beats per bar</span><select id="beatsN">${[1, 2, 3, 4, 5, 6, 7, 9, 12].map((n) => `<option ${n === s.beats ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="fld"><span>Subdivision</span><select id="sub">${[[1, "Quarter notes"], [2, "Eighths"], [3, "Triplets"], [4, "Sixteenths"]].map(([n, l]) => `<option value="${n}" ${n === s.sub ? "selected" : ""}>${l}</option>`).join("")}</select></label><label class="fld"><span>Volume</span><input type="range" id="vol" min="0" max="100" value="70"></label></div>
    <div class="bar center"><button class="btn ghost" id="m5">− 5</button><button class="btn primary" id="go">Start</button><button class="btn ghost" id="p5">+ 5</button><button class="btn ghost" id="tap">Tap tempo</button></div><p class="muted center">Space starts and stops. The first beat of each bar is accented.</p></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  const NAMES = [[40, "Grave"], [60, "Largo"], [66, "Larghetto"], [76, "Adagio"], [108, "Andante"], [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"], [999, "Prestissimo"]];
  let running = false, next = 0, n = 0, iv = 0, taps = [];
  const bpm = () => +$("#bpm").value, beats = () => +$("#beatsN").value, sub = () => +$("#sub").value;
  const ui = () => { $("#out").innerHTML = `${bpm()}<small> BPM</small>`; $("#tempo").textContent = NAMES.find(([b]) => bpm() < b)[1] + ` · ${(60 / bpm()).toFixed(3)} s per beat`; $("#beats").innerHTML = Array.from({ length: beats() }, (_, i) => `<i data-i="${i}"></i>`).join(""); store.set("live:metro", { bpm: bpm(), beats: beats(), sub: sub() }); };
  function schedule() {
    const a = AC, step = 60 / bpm() / sub();
    while (next < a.currentTime + 0.12) {
      const beatIdx = Math.floor(n / sub()) % beats(), isBeat = n % sub() === 0, vol = ($("#vol").value / 100) ** 2;
      const t = next - a.currentTime;
      beep({ f: isBeat ? (beatIdx === 0 ? 1600 : 1000) : 700, dur: 0.05, at: Math.max(0, t), vol: isBeat ? vol * (beatIdx === 0 ? 1 : 0.7) : vol * 0.4, type: "square" });
      if (isBeat) setTimeout(() => { el.querySelectorAll("#beats i").forEach((x, i) => x.classList.toggle("on", i === beatIdx)); }, Math.max(0, t * 1000));
      next += step; n++;
    }
  }
  const toggle = () => { if (running) { running = false; clearInterval(iv); $("#go").textContent = "Start"; $("#go").classList.remove("stop"); el.querySelectorAll("#beats i").forEach((x) => x.classList.remove("on")); return; } audio(); running = true; n = 0; next = AC.currentTime + 0.05; schedule(); iv = setInterval(schedule, 25); $("#go").textContent = "Stop"; $("#go").classList.add("stop"); };
  $("#go").onclick = toggle;
  const setB = (x) => { $("#bpm").value = Math.max(20, Math.min(300, Math.round(x))); ui(); };
  $("#m5").onclick = () => setB(bpm() - 5); $("#p5").onclick = () => setB(bpm() + 5);
  $("#tap").onclick = () => { const t = performance.now(); taps = taps.filter((x) => t - x < 3000); taps.push(t); if (taps.length > 1) setB(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1))); };
  $("#bpm").oninput = ui; $("#beatsN").onchange = ui; $("#sub").onchange = ui;
  const key = (e) => { if (e.code === "Space" && !e.target.closest("input,textarea,select,button")) { e.preventDefault(); toggle(); } };
  document.addEventListener("keydown", key); ui();
  return () => { clearInterval(iv); running = false; document.removeEventListener("keydown", key); };
}

// ---------- scientific calculator ----------
// A small, safe expression parser (no eval): numbers, + − × ÷ ^ %, parentheses, functions, constants, implicit multiplication, factorial.
const FUNCS = { sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, sinh: 1, cosh: 1, tanh: 1, sqrt: 1, cbrt: 1, ln: 1, log: 1, log2: 1, exp: 1, abs: 1, floor: 1, ceil: 1, round: 1 };
export function evaluate(src, { deg = true, ans = 0 } = {}) {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/\s+/g, "");
  let i = 0;
  const peek = () => s[i], eat = (c) => { if (s[i] === c) { i++; return true; } return false; };
  const toRad = (x) => (deg ? (x * Math.PI) / 180 : x), fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
  const fact = (n) => { if (n < 0 || !Number.isInteger(n)) { if (n > -1 && n < 171) return gamma(n + 1); throw new Error("Factorial needs a whole number ≥ 0"); } if (n > 170) return Infinity; let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; };
  const gamma = (z) => { const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z -= 1; let x = c[0]; for (let k = 1; k < g + 2; k++) x += c[k] / (z + k); const t = z + g + 0.5; return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x; };
  const fixTrig = (x) => (Math.abs(x) < 1e-12 ? 0 : x);
  const call = (f, x) => ({ sin: () => fixTrig(Math.sin(toRad(x))), cos: () => fixTrig(Math.cos(toRad(x))), tan: () => { const r = toRad(x); if (Math.abs(Math.cos(r)) < 1e-12) throw new Error("tan is undefined there"); return fixTrig(Math.tan(r)); }, asin: () => fromRad(Math.asin(x)), acos: () => fromRad(Math.acos(x)), atan: () => fromRad(Math.atan(x)), sinh: () => Math.sinh(x), cosh: () => Math.cosh(x), tanh: () => Math.tanh(x), sqrt: () => { if (x < 0) throw new Error("Square root of a negative number"); return Math.sqrt(x); }, cbrt: () => Math.cbrt(x), ln: () => Math.log(x), log: () => Math.log10(x), log2: () => Math.log2(x), exp: () => Math.exp(x), abs: () => Math.abs(x), floor: () => Math.floor(x), ceil: () => Math.ceil(x), round: () => Math.round(x) })[f]();
  function expr() { let v = term(); for (;;) { if (eat("+")) v += term(); else if (eat("-")) v -= term(); else return v; } }
  function term() { let v = unary(); for (;;) { if (eat("*")) v *= unary(); else if (eat("/")) { const d = unary(); if (d === 0) throw new Error("Division by zero"); v /= d; } else if (s.startsWith("mod", i)) { i += 3; v %= unary(); } else if (/[0-9.(a-zπ]/i.test(peek() || "") ) v *= unary(); else return v; } }
  function unary() { if (eat("-")) return -unary(); if (eat("+")) return unary(); return power(); }
  function power() { const b = postfix(); if (eat("^")) return b ** unary(); return b; }
  function postfix() { let v = atom(); for (;;) { if (eat("!")) v = fact(v); else if (eat("%")) v /= 100; else return v; } }
  function atom() {
    if (eat("(")) { const v = expr(); if (!eat(")")) throw new Error("Missing )"); return v; }
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(s.slice(i)); if (num) { i += num[0].length; return parseFloat(num[0]); }
    const id = /^[a-z][a-z0-9]*/i.exec(s.slice(i)); if (id) {
      let name = id[0].toLowerCase();
      // longest known prefix (so "pi2" or "sin30" work)
      const known = [...Object.keys(FUNCS), "pi", "e", "ans", "tau", "phi"].filter((k) => name.startsWith(k)).sort((a, b) => b.length - a.length)[0];
      if (!known) throw new Error(`Unknown name "${name}"`);
      i += known.length; name = known;
      if (name === "pi") return Math.PI; if (name === "e") return Math.E; if (name === "tau") return 2 * Math.PI; if (name === "phi") return (1 + Math.sqrt(5)) / 2; if (name === "ans") return ans;
      const arg = peek() === "(" ? atom() : postfix(); return call(name, arg);
    }
    throw new Error(i >= s.length ? "Incomplete expression" : `Unexpected "${s[i]}"`);
  }
  if (!s) return 0;
  const v = expr(); if (i < s.length) throw new Error(`Unexpected "${s[i]}"`); return v;
}
const fmtR = (x) => { if (!isFinite(x)) return isNaN(x) ? "Not a number" : x > 0 ? "∞" : "−∞"; const a = Math.abs(x); if (a !== 0 && (a >= 1e15 || a < 1e-9)) return x.toExponential(10).replace(/\.?0+e/, "e"); return String(+x.toPrecision(14)); };
function sci(root) {
  const st = store.get("live:sci", { deg: true, hist: [], mem: 0 });
  const K = [["2nd", "fn"], ["deg", "mode"], ["(", "("], [")", ")"], ["%", "%"], ["⌫", "back"], ["AC", "clear"],
    ["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "÷"],
    ["ln", "ln("], ["log", "log("], ["√", "√("], ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×"],
    ["x²", "^2"], ["xʸ", "^"], ["x!", "!"], ["1", "1"], ["2", "2"], ["3", "3"], ["−", "−"],
    ["π", "π"], ["e", "e"], ["Ans", "ans"], ["0", "0"], [".", "."], ["EXP", "×10^"], ["+", "+"],
    ["MC", "mc"], ["MR", "mr"], ["M+", "m+"], ["M−", "m-"], ["1/x", "inv"], ["=", "eq"]];
  const SECOND = { "sin(": ["sin⁻¹", "asin("], "cos(": ["cos⁻¹", "acos("], "tan(": ["tan⁻¹", "atan("], "ln(": ["eˣ", "exp("], "log(": ["10ˣ", "10^"], "√(": ["∛", "cbrt("], "^2": ["x³", "^3"] };
  const el = html(`<div class="sciw"><div class="sci-screen"><div class="sci-mode" id="mode"></div><input id="in" class="sci-in" spellcheck="false" autocomplete="off" aria-label="Expression" placeholder="0"><div id="out" class="sci-out">0</div></div>
    <div class="sci-keys">${K.map(([l, v]) => `<button type="button" class="sk${/^[0-9.]$/.test(l) ? " num" : ""}${["÷", "×", "−", "+"].includes(l) ? " op" : ""}${l === "=" ? " eq" : ""}${l === "AC" ? " ac" : ""}" data-v="${v}" data-l="${l}">${l}</button>`).join("")}</div>
    <div class="sci-side"><div class="bar"><b class="c-th">History</b><button class="btn sm ghost" id="hcp">Copy</button><button class="btn sm ghost" id="hclr">Clear</button></div><ol id="hist" class="sci-hist"></ol><p class="muted">Type straight into the display too: <code>2(3+4)^2</code>, <code>sin 30</code>, <code>5!</code>, <code>10 mod 3</code>, <code>ans/2</code>. Enter = equals, Esc clears.</p></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q), inp = $("#in");
  let deg = st.deg, second = false, ans = st.hist[0]?.r ?? 0, mem = st.mem || 0, justEq = false;
  const save = () => store.set("live:sci", { deg, hist: st.hist.slice(0, 50), mem });
  const mode = () => { $("#mode").textContent = `${deg ? "DEG" : "RAD"}${mem ? " · M" : ""}${second ? " · 2nd" : ""}`; el.querySelector('[data-v="mode"]').textContent = deg ? "deg" : "rad"; el.querySelectorAll(".sk").forEach((b) => { const s2 = SECOND[b.dataset.orig || b.dataset.v]; if (!b.dataset.orig && s2) b.dataset.orig = b.dataset.v; if (b.dataset.orig) { const o = b.dataset.orig; b.textContent = second ? SECOND[o][0] : b.dataset.l; b.dataset.v = second ? SECOND[o][1] : o; } }); el.querySelector('[data-v="fn"]').classList.toggle("on", second); };
  const preview = () => { try { const r = evaluate(inp.value, { deg, ans }); $("#out").textContent = inp.value.trim() ? "= " + fmtR(r) : "0"; $("#out").classList.remove("err-t"); return r; } catch (e) { $("#out").textContent = inp.value.trim() ? e.message : "0"; $("#out").classList.add("err-t"); return null; } };
  const hist = () => { $("#hist").innerHTML = st.hist.map((h, i) => `<li><button class="linkish" data-h="${i}">${esc(h.e)}</button> <b>= ${esc(fmtR(h.r))}</b></li>`).join(""); };
  const insert = (t) => { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; inp.value = inp.value.slice(0, a) + t + inp.value.slice(b); const p = a + t.length; inp.setSelectionRange(p, p); };
  const equals = () => { let r; try { r = evaluate(inp.value, { deg, ans }); } catch (e) { $("#out").textContent = e.message; $("#out").classList.add("err-t"); return; } if (!inp.value.trim()) return; st.hist.unshift({ e: inp.value, r }); ans = r; save(); hist(); $("#out").textContent = "= " + fmtR(r); inp.value = fmtR(r).replace("∞", "Infinity"); justEq = true; };
  el.querySelector(".sci-keys").addEventListener("click", (e) => {
    const b = e.target.closest(".sk"); if (!b) return; const v = b.dataset.v;
    if (v === "fn") { second = !second; mode(); return; }
    if (v === "mode") { deg = !deg; save(); mode(); preview(); return; }
    if (v === "clear") { inp.value = ""; preview(); return; }
    if (v === "back") { const a = inp.selectionStart, bb = inp.selectionEnd; if (a !== bb) insert(""); else if (a > 0) { inp.value = inp.value.slice(0, a - 1) + inp.value.slice(a); inp.setSelectionRange(a - 1, a - 1); } preview(); return; }
    if (v === "eq") return equals();
    if (v === "inv") { inp.value = `1/(${inp.value || 0})`; preview(); return; }
    if (v === "mc") { mem = 0; save(); mode(); return; } if (v === "mr") { insert(fmtR(mem)); preview(); return; }
    if (v === "m+" || v === "m-") { const r = preview(); if (r != null) { mem += v === "m+" ? r : -r; save(); mode(); toast(`Memory: ${fmtR(mem)}`); } return; }
    if (justEq && /^[0-9.(π√a-z]/i.test(v) && !/^\^|!/.test(v)) inp.value = "";
    justEq = false; insert(v); if (second && SECOND[b.dataset.orig]) { second = false; mode(); } preview();
  });
  inp.addEventListener("input", () => { justEq = false; preview(); });
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "=") { e.preventDefault(); equals(); } else if (e.key === "Escape") { inp.value = ""; preview(); } });
  $("#hist").addEventListener("click", (e) => { const b = e.target.closest("[data-h]"); if (b) { inp.value = st.hist[b.dataset.h].e; preview(); inp.focus(); } });
  $("#hcp").onclick = () => copy(st.hist.map((h) => `${h.e} = ${fmtR(h.r)}`).join("\n"));
  $("#hclr").onclick = () => { st.hist = []; save(); hist(); };
  inp.value = st.hist.length ? "" : "2(3+4)^2 − sin(30)"; mode(); hist(); preview(); inp.focus();
  if (!st.hist.length) $("#out").textContent = "= " + fmtR(evaluate(inp.value, { deg }));
}
