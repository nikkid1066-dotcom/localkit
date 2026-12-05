// Audio DSP on plain {sr, ch: Float32Array[]} objects: decoding, WAV encoding, effects,
// WSOLA time-stretch, resampling, FFT spectrogram, silence detection and waveform drawing.

export const dur = (a) => a.ch[0].length / a.sr;
export const make = (sr, n, chans = 1) => ({ sr, ch: Array.from({ length: chans }, () => new Float32Array(Math.max(0, Math.round(n)))) });
export const fromBuffer = (b) => ({ sr: b.sampleRate, ch: Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i).slice()) });
export function toBuffer(a, ctx) { const b = (ctx || new OfflineAudioContext(1, 1, a.sr)).createBuffer(a.ch.length, Math.max(1, a.ch[0].length), a.sr); a.ch.forEach((d, i) => b.copyToChannel(d, i)); return b; }
export const map = (a, fn) => ({ sr: a.sr, ch: a.ch.map((d, c) => fn(d, c)) });
export const slice = (a, t0, t1) => ({ sr: a.sr, ch: a.ch.map((d) => d.slice(Math.max(0, Math.round(t0 * a.sr)), Math.min(d.length, Math.round(t1 * a.sr)))) });

/** Sample rate written in the file header (WAV, FLAC, MP3, Ogg Opus/Vorbis), or 0. */
export function headerRate(u8) {
  const s = (a, b) => String.fromCharCode(...u8.subarray(a, b)), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  try {
    if (s(0, 4) === "RIFF" && s(8, 12) === "WAVE") { for (let o = 12; o + 8 < u8.length;) { const id = s(o, o + 4), len = dv.getUint32(o + 4, true); if (id === "fmt ") return dv.getUint32(o + 12, true); o += 8 + len + (len & 1); } }
    if (s(0, 4) === "fLaC") return (dv.getUint32(18) >>> 12) & 0xfffff;
    if (s(0, 4) === "OggS") { const i = s(0, 200).indexOf("OpusHead"); if (i >= 0) return 48000; const v = s(0, 200).indexOf("vorbis"); if (v >= 0) return dv.getUint32(v + 11, true); }
    let o = 0; if (s(0, 3) === "ID3") o = 10 + ((u8[6] & 127) << 21 | (u8[7] & 127) << 14 | (u8[8] & 127) << 7 | (u8[9] & 127));
    for (let i = o; i < Math.min(u8.length - 4, o + 8192); i++) if (u8[i] === 0xff && (u8[i + 1] & 0xe0) === 0xe0) { const ver = (u8[i + 1] >> 3) & 3, ri = (u8[i + 2] >> 2) & 3; if (ri === 3 || ver === 1) continue; const base = [44100, 48000, 32000][ri]; return ver === 3 ? base : ver === 2 ? base / 2 : base / 4; }
  } catch {}
  return 0;
}

/** Decode any file the browser understands (audio, or the soundtrack of a video). */
export async function decode(file) {
  const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf), sr = headerRate(u8) || 48000;
  const ctx = new OfflineAudioContext(1, 1, Math.min(192000, Math.max(8000, sr)));
  try { return { audio: fromBuffer(await ctx.decodeAudioData(buf.slice(0))), bytes: u8 }; }
  catch { throw new Error(`This browser can't decode "${file.name}". Try WAV, MP3, M4A/AAC, Ogg, Opus, FLAC or WebM, or a video with a soundtrack.`); }
}

/** WAV file: 16 or 24-bit PCM, or 32-bit float. */
export function wavBlob(a, bits = 16) {
  const n = a.ch[0].length, C = a.ch.length, B = bits / 8, fmt = bits === 32 ? 3 : 1, size = n * C * B;
  const buf = new ArrayBuffer(44 + size), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + size, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, fmt, true); v.setUint16(22, C, true); v.setUint32(24, a.sr, true); v.setUint32(28, a.sr * C * B, true); v.setUint16(32, C * B, true); v.setUint16(34, bits, true); w(36, "data"); v.setUint32(40, size, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) {
    const x = Math.max(-1, Math.min(1, a.ch[c][i]));
    if (bits === 16) { v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
    else if (bits === 24) { const q = Math.round(x < 0 ? x * 0x800000 : x * 0x7fffff); v.setUint8(o, q & 255); v.setUint8(o + 1, (q >> 8) & 255); v.setUint8(o + 2, (q >> 16) & 255); o += 3; }
    else { v.setFloat32(o, a.ch[c][i], true); o += 4; }
  }
  return new Blob([buf], { type: "audio/wav" });
}

// ---------- levels ----------
export function stats(a) {
  let peak = 0, sum = 0, clip = 0, dc = 0, n = 0;
  for (const d of a.ch) for (let i = 0; i < d.length; i++) { const x = d[i], ax = Math.abs(x); if (ax > peak) peak = ax; if (ax >= 0.999) clip++; sum += x * x; dc += x; n++; }
  return { peak, peakDb: db(peak), rms: Math.sqrt(sum / Math.max(1, n)), rmsDb: db(Math.sqrt(sum / Math.max(1, n))), clip, dc: dc / Math.max(1, n) };
}
export const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
export const undb = (d) => 10 ** (d / 20);
export const fmtDb = (d) => (isFinite(d) ? `${d.toFixed(1)} dB` : "−∞ dB");
export const fmtTime = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(2).padStart(5, "0")}`; };

export function gain(a, g) { return map(a, (d) => d.map((x) => x * g)); }
export function fade(a, inS, outS, curve = "linear", from = 0, to = dur(a)) {
  const shape = (k) => (curve === "exp" ? k * k : curve === "log" ? Math.sqrt(k) : curve === "s" ? 0.5 - 0.5 * Math.cos(Math.PI * k) : k);
  const i0 = Math.round(from * a.sr), i1 = Math.round(to * a.sr), fi = Math.round(inS * a.sr), fo = Math.round(outS * a.sr);
  return map(a, (d) => { const o = d.slice(); for (let i = 0; i < fi && i0 + i < d.length; i++) o[i0 + i] *= shape(i / fi); for (let i = 0; i < fo && i1 - 1 - i >= 0; i++) o[i1 - 1 - i] *= shape(i / fo); return o; });
}
export const reverse = (a) => map(a, (d) => d.slice().reverse());
export function normalize(a, mode, target) {
  const s = stats(a); if (!s.peak) return { out: a, g: 1 };
  let g = mode === "rms" ? undb(target) / s.rms : undb(target) / s.peak;
  if (mode === "rms" && s.peak * g > 0.999) g = 0.999 / s.peak; // never clip
  return { out: gain(a, g), g };
}
export function limit(a, ceiling = 0.98) { return map(a, (d) => d.map((x) => (Math.abs(x) <= ceiling ? x : Math.sign(x) * (ceiling + (1 - ceiling) * Math.tanh((Math.abs(x) - ceiling) / (1 - ceiling)))))); }
export function channels(a, mode) {
  const [L, R = L] = a.ch;
  if (mode === "mono") { const m = new Float32Array(L.length); for (let i = 0; i < m.length; i++) m[i] = (L[i] + R[i]) / 2; return { sr: a.sr, ch: [m] }; }
  if (mode === "left") return { sr: a.sr, ch: [L.slice()] };
  if (mode === "right") return { sr: a.sr, ch: [R.slice()] };
  if (mode === "swap") return { sr: a.sr, ch: [R.slice(), L.slice()] };
  if (mode === "stereo") { const m = a.ch.length > 1 ? channels(a, "mono").ch[0] : L; return { sr: a.sr, ch: [m.slice(), m.slice()] }; }
  if (mode === "invert-right") return { sr: a.sr, ch: [L.slice(), R.map((x) => -x)] };
  return a;
}

// ---------- resampling and speed ----------
/** High-quality resample using the browser's own resampler. */
export async function resample(a, sr, rate = 1) {
  const n = Math.ceil((a.ch[0].length / a.sr) * sr / rate);
  const ctx = new OfflineAudioContext(a.ch.length, Math.max(1, n), sr), src = ctx.createBufferSource();
  src.buffer = toBuffer(a, ctx); src.playbackRate.value = rate; src.connect(ctx.destination); src.start();
  return fromBuffer(await ctx.startRendering());
}
/** WSOLA time-stretch: rate > 1 = faster/shorter, pitch unchanged. */
export function stretch(a, rate) {
  if (Math.abs(rate - 1) < 1e-4) return a;
  const sr = a.sr, N = Math.round(sr * 0.046) & ~1, Hs = N >> 1, Ha = Hs * rate, tol = Math.round(sr * 0.012);
  const len = a.ch[0].length, outLen = Math.ceil(len / rate) + N, win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const mono = a.ch.length === 1 ? a.ch[0] : channels(a, "mono").ch[0];
  const out = a.ch.map(() => new Float32Array(outLen)), norm = new Float32Array(outLen);
  let prev = 0; // input position whose natural continuation we try to match
  for (let k = 0, outPos = 0; outPos + N < outLen; k++, outPos += Hs) {
    const target = Math.round(k * Ha); if (target + N >= len) break;
    let best = target;
    if (k > 0) {
      const nat = prev + Hs; let bestC = -Infinity; const L = Math.min(N >> 1, 1024);
      for (let d = -tol; d <= tol; d += 2) {
        const p = target + d; if (p < 0 || p + L >= len) continue;
        let c = 0; for (let i = 0; i < L; i += 4) c += mono[nat + i] * mono[p + i];
        if (c > bestC) { bestC = c; best = p; }
      }
    }
    for (let c = 0; c < a.ch.length; c++) { const src = a.ch[c], dst = out[c]; for (let i = 0; i < N; i++) dst[outPos + i] += src[best + i] * win[i]; }
    for (let i = 0; i < N; i++) norm[outPos + i] += win[i];
    prev = best;
  }
  const n = Math.round(len / rate);
  return { sr, ch: out.map((d) => { const o = d.subarray(0, n); for (let i = 0; i < n; i++) if (norm[i] > 1e-3) o[i] /= norm[i]; return o.slice(); }) };
}
/** Pitch shift in semitones keeping length: stretch, then resample. */
export async function pitch(a, semis) {
  const r = 2 ** (semis / 12); if (Math.abs(r - 1) < 1e-4) return a;
  const st = stretch(a, 1 / r);
  return resample(st, a.sr, r);
}

// ---------- silence ----------
export function silences(a, thrDb, minLen) {
  const win = Math.round(a.sr * 0.01), thr = undb(thrDb), n = a.ch[0].length, out = []; let start = -1;
  for (let i = 0; i < n; i += win) {
    let s = 0, m = 0; for (const d of a.ch) for (let j = i; j < Math.min(n, i + win); j++) { s += d[j] * d[j]; m++; }
    const quiet = Math.sqrt(s / m) < thr;
    if (quiet && start < 0) start = i; if (!quiet && start >= 0) { if ((i - start) / a.sr >= minLen) out.push([start / a.sr, i / a.sr]); start = -1; }
  }
  if (start >= 0 && (n - start) / a.sr >= minLen) out.push([start / a.sr, n / a.sr]);
  return out;
}
export function cutRegions(a, regions, keep = 0) {
  const keepSeg = []; let t = 0, total = dur(a);
  for (const [s, e] of regions) { const s2 = s === 0 ? 0 : s + keep, e2 = e >= total - 1e-6 ? total : e - keep; if (e2 > s2) { keepSeg.push([t, s2]); t = e2; } }
  keepSeg.push([t, total]);
  return join(keepSeg.filter(([x, y]) => y - x > 0.001).map(([x, y]) => slice(a, x, y)), 0, 0.005);
}
export function join(parts, gap = 0, xfade = 0) {
  const sr = parts[0].sr, C = Math.max(...parts.map((p) => p.ch.length)), xf = Math.round(xfade * sr), g = Math.round(gap * sr);
  let n = 0; parts.forEach((p, i) => { n += p.ch[0].length + (i ? g - Math.min(xf, p.ch[0].length) : 0); });
  const out = make(sr, Math.max(1, n), C); let pos = 0;
  parts.forEach((p, i) => {
    const L = p.ch[0].length, x = i ? Math.min(xf, L, pos) : 0; if (i) pos += g - x;
    for (let c = 0; c < C; c++) { const s = p.ch[Math.min(c, p.ch.length - 1)], d = out.ch[c]; for (let k = 0; k < L; k++) { const w = k < x ? k / x : 1; d[pos + k] = d[pos + k] * (k < x ? 1 - w : 1) + s[k] * w; } }
    pos += L;
  });
  return out;
}

// ---------- FFT ----------
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ar = re[i + j], ai = im[i + j], br = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, bi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ar + br; im[i + j] = ai + bi; re[i + j + len / 2] = ar - br; im[i + j + len / 2] = ai - bi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
/** Magnitude frames (dB) for a spectrogram: returns {frames: Float32Array[], bins, hop, size}. */
export function spectrogram(a, size = 2048, maxFrames = 1600) {
  const mono = a.ch.length > 1 ? channels(a, "mono").ch[0] : a.ch[0], hop = Math.max(size / 4, Math.ceil((mono.length - size) / maxFrames));
  const win = new Float32Array(size).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)), frames = [];
  for (let p = 0; p + size <= mono.length; p += hop) {
    const re = new Float32Array(size), im = new Float32Array(size); for (let i = 0; i < size; i++) re[i] = mono[p + i] * win[i];
    fft(re, im); const m = new Float32Array(size / 2); for (let i = 0; i < size / 2; i++) m[i] = 10 * Math.log10((re[i] * re[i] + im[i] * im[i]) / (size * size) + 1e-12) + 6;
    frames.push(m);
  }
  return { frames, bins: size / 2, hop, size };
}
const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export function noteOf(f) { if (!(f > 0)) return ""; const m = 69 + 12 * Math.log2(f / 440), r = Math.round(m); return `${NOTES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1} ${m - r >= 0 ? "+" : "−"}${Math.abs((m - r) * 100).toFixed(0)}¢`; }

// ---------- drawing ----------
/** Min/max peaks per pixel column, for a channel or the mix. */
export function peaks(a, cols, from = 0, to = dur(a)) {
  const i0 = Math.floor(from * a.sr), i1 = Math.min(a.ch[0].length, Math.ceil(to * a.sr)), step = Math.max(1, (i1 - i0) / cols), mn = new Float32Array(cols), mx = new Float32Array(cols);
  for (let c = 0; c < cols; c++) { let lo = 1, hi = -1; const s = Math.floor(i0 + c * step), e = Math.min(i1, Math.floor(i0 + (c + 1) * step) + 1); for (const d of a.ch) for (let i = s; i < e; i++) { const x = d[i]; if (x < lo) lo = x; if (x > hi) hi = x; } if (lo > hi) lo = hi = 0; mn[c] = lo; mx[c] = hi; }
  return { mn, mx };
}
export function drawWave(cv, a, { color = "#8eacff", bg = "", style = "mirror", sel, played } = {}) {
  const g = cv.getContext("2d"), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
  if (!a) return;
  const { mn, mx } = peaks(a, W), mid = H / 2;
  if (sel) { const x0 = (sel[0] / dur(a)) * W, x1 = (sel[1] / dur(a)) * W; g.fillStyle = "rgba(142,172,255,.16)"; g.fillRect(x0, 0, x1 - x0, H); }
  g.fillStyle = color;
  if (style === "bars") { const bw = Math.max(2, Math.round(W / 140)), gap = Math.max(1, Math.round(bw / 2)); for (let x = 0; x < W; x += bw + gap) { let m = 0; for (let k = x; k < Math.min(W, x + bw); k++) m = Math.max(m, mx[k], -mn[k]); const h = Math.max(2, m * H * 0.92); g.beginPath(); g.roundRect(x, mid - h / 2, bw, h, Math.min(bw / 2, 3)); g.fill(); } }
  else if (style === "line") { g.strokeStyle = color; g.lineWidth = Math.max(1, H / 120); g.beginPath(); for (let x = 0; x < W; x++) { const y = mid - ((mx[x] + mn[x]) / 2 + (mx[x] - mn[x]) / 2 * Math.sign(Math.sin(x))) * mid * 0.95; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  else if (style === "top") { for (let x = 0; x < W; x++) { const h = Math.max(1, Math.max(mx[x], -mn[x]) * H * 0.95); g.fillRect(x, H - h, 1, h); } }
  else { for (let x = 0; x < W; x++) { const y0 = mid - mx[x] * mid * 0.95, y1 = mid - mn[x] * mid * 0.95; g.fillRect(x, y0, 1, Math.max(1, y1 - y0)); } }
  if (sel) { g.fillStyle = "#ffbf47"; for (const t of sel) g.fillRect((t / dur(a)) * W - 1, 0, 2, H); }
  if (played != null) { g.fillStyle = "#fff"; g.fillRect((played / dur(a)) * W, 0, 1.5, H); }
}

/** A short demo clip: a little melody with pauses, in stereo. */
export function sampleClip(sr = 44100) {
  const notes = [[0, 0.45, 523.25], [0.5, 0.45, 659.25], [1, 0.45, 783.99], [1.5, 0.9, 1046.5], [3.4, 0.45, 392], [3.9, 0.45, 493.88], [4.4, 1.1, 587.33], [6.6, 0.6, 440], [7.25, 0.9, 349.23]];
  const n = Math.round(sr * 8.4), L = new Float32Array(n), R = new Float32Array(n);
  for (const [t, d, f] of notes) { const s = Math.round(t * sr), e = Math.round((t + d) * sr); for (let i = s; i < e && i < n; i++) { const k = (i - s) / sr, env = Math.min(1, k / 0.01) * Math.exp(-3 * k), x = (Math.sin(2 * Math.PI * f * k) + 0.35 * Math.sin(4 * Math.PI * f * k) + 0.12 * Math.sin(6 * Math.PI * f * k)) * env * 0.42; L[i] += x * 0.9; R[i] += x * (0.6 + 0.4 * Math.sin(t)); } }
  for (let i = 0; i < n; i++) { const hiss = (Math.random() - 0.5) * 0.002; L[i] += hiss; R[i] += hiss; }
  return { sr, ch: [L, R] };
}
