// Image file formats written for LOCALKIT: EXIF reading, lossless metadata stripping, GIF decode/encode, ICO writing.

// ---------- EXIF / metadata ----------
const TAGS = {
  0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation", 0x011a: "XResolution", 0x011b: "YResolution", 0x0128: "ResolutionUnit", 0x0131: "Software", 0x0132: "DateTime", 0x013b: "Artist", 0x8298: "Copyright",
  0x829a: "ExposureTime", 0x829d: "FNumber", 0x8822: "ExposureProgram", 0x8827: "ISO", 0x9003: "DateTimeOriginal", 0x9004: "DateTimeDigitized", 0x9201: "ShutterSpeedValue", 0x9202: "ApertureValue", 0x9204: "ExposureBias", 0x9207: "MeteringMode", 0x9209: "Flash", 0x920a: "FocalLength", 0xa002: "PixelXDimension", 0xa003: "PixelYDimension", 0xa405: "FocalLength35mm", 0xa433: "LensMake", 0xa434: "LensModel", 0xa420: "ImageUniqueID", 0xa431: "BodySerialNumber", 0x9010: "OffsetTime",
  0x0001: "GPSLatitudeRef", 0x0002: "GPSLatitude", 0x0003: "GPSLongitudeRef", 0x0004: "GPSLongitude", 0x0005: "GPSAltitudeRef", 0x0006: "GPSAltitude", 0x0007: "GPSTimeStamp", 0x001d: "GPSDateStamp",
};
function readTiff(view, start) {
  const le = view.getUint16(start) === 0x4949;
  const u16 = (o) => view.getUint16(start + o, le), u32 = (o) => view.getUint32(start + o, le), s32 = (o) => view.getInt32(start + o, le);
  const out = {};
  const SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const readIfd = (off, gps) => {
    if (!off || start + off + 2 > view.byteLength) return;
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12; if (start + e + 12 > view.byteLength) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4), size = (SIZES[type] || 1) * count;
      const vo = size > 4 ? u32(e + 8) : e + 8;
      if (start + vo + size > view.byteLength) continue;
      const val = (k) => { const o = vo + k * (SIZES[type] || 1); switch (type) { case 3: return u16(o); case 4: return u32(o); case 9: return s32(o); case 5: { const d = u32(o + 4); return d ? u32(o) / d : 0; } case 10: { const d = s32(o + 4); return d ? s32(o) / d : 0; } default: return view.getUint8(start + o); } };
      if (!gps && tag === 0x8769) { readIfd(u32(e + 8)); continue; }
      if (!gps && tag === 0x8825) { readIfd(u32(e + 8), true); continue; }
      const name = gps ? (tag <= 0x1d ? TAGS[tag] : null) : tag > 0x1d ? TAGS[tag] : null;
      if (!name) continue;
      let v;
      if (type === 2) { v = ""; for (let k = 0; k < count; k++) { const c = view.getUint8(start + vo + k); if (!c) break; v += String.fromCharCode(c); } v = v.trim(); }
      else if (count === 1) v = val(0);
      else if (type !== 7) v = Array.from({ length: Math.min(count, 8) }, (_, k) => val(k));
      else continue;
      out[name] = v;
    }
    return u32(off + 2 + n * 12);
  };
  readIfd(u32(4));
  return out;
}
/** Read metadata from JPEG, PNG or WebP bytes. Returns { exif, gps, chunks: [names found] }. */
export function readMeta(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), found = [];
  let exif = {};
  const ascii = (o, n) => String.fromCharCode(...bytes.subarray(o, o + n));
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let o = 2;
    while (o + 4 < bytes.length && bytes[o] === 0xff) {
      const m = bytes[o + 1], len = v.getUint16(o + 2);
      if (m === 0xda || m === 0xd9) break;
      if (m === 0xe1 && ascii(o + 4, 4) === "Exif") { found.push("EXIF"); exif = { ...exif, ...readTiff(v, o + 10) }; }
      else if (m === 0xe1 && ascii(o + 4, 4) === "http") found.push("XMP");
      else if (m === 0xe2 && ascii(o + 4, 11) === "ICC_PROFILE") found.push("ICC colour profile");
      else if (m === 0xed) found.push("IPTC / Photoshop");
      else if (m === 0xfe) found.push("Comment");
      o += 2 + len;
    }
  } else if (ascii(1, 3) === "PNG") {
    let o = 8;
    while (o + 8 <= bytes.length) {
      const len = v.getUint32(o), type = ascii(o + 4, 4);
      if (type === "eXIf") { found.push("EXIF"); exif = { ...exif, ...readTiff(v, o + 8) }; }
      else if (/^(tEXt|iTXt|zTXt)$/.test(type)) found.push("Text: " + ascii(o + 8, Math.min(len, 40)).split("\0")[0]);
      else if (type === "iCCP") found.push("ICC colour profile"); else if (type === "tIME") found.push("Modification time");
      if (type === "IEND") break;
      o += 12 + len;
    }
  } else if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    let o = 12;
    while (o + 8 <= bytes.length) { const t = ascii(o, 4), len = v.getUint32(o + 4, true); if (t === "EXIF") { found.push("EXIF"); const s = ascii(o + 8, 4) === "Exif" ? o + 14 : o + 8; exif = { ...exif, ...readTiff(v, s) }; } else if (t === "XMP ") found.push("XMP"); else if (t === "ICCP") found.push("ICC colour profile"); o += 8 + len + (len & 1); }
  }
  const dms = (a, ref) => (Array.isArray(a) ? (a[0] + (a[1] || 0) / 60 + (a[2] || 0) / 3600) * (/[SW]/.test(ref || "") ? -1 : 1) : null);
  const gps = exif.GPSLatitude ? { lat: dms(exif.GPSLatitude, exif.GPSLatitudeRef), lon: dms(exif.GPSLongitude, exif.GPSLongitudeRef), alt: exif.GPSAltitude } : null;
  return { exif, gps, found: [...new Set(found)] };
}
/** Remove metadata without re-encoding pixels. keepIcc keeps the colour profile so colours don't shift. */
export function stripMeta(bytes, { keepIcc = true } = {}) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), ascii = (o, n) => String.fromCharCode(...bytes.subarray(o, o + n));
  const parts = [];
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    parts.push(bytes.subarray(0, 2)); let o = 2;
    while (o + 4 < bytes.length && bytes[o] === 0xff) {
      const m = bytes[o + 1];
      if (m === 0xda) { parts.push(bytes.subarray(o)); break; }
      const len = v.getUint16(o + 2), seg = bytes.subarray(o, o + 2 + len);
      const drop = m === 0xe1 || m === 0xed || m === 0xfe || (m >= 0xe3 && m <= 0xef) || (m === 0xe2 && !keepIcc);
      if (!drop) parts.push(seg);
      o += 2 + len;
    }
  } else if (ascii(1, 3) === "PNG") {
    parts.push(bytes.subarray(0, 8)); let o = 8;
    while (o + 8 <= bytes.length) { const len = v.getUint32(o), t = ascii(o + 4, 4); if (!/^(tEXt|iTXt|zTXt|eXIf|tIME)$/.test(t) && !(t === "iCCP" && !keepIcc)) parts.push(bytes.subarray(o, o + 12 + len)); o += 12 + len; if (t === "IEND") break; }
  } else if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunks = []; let o = 12;
    while (o + 8 <= bytes.length) { const t = ascii(o, 4), len = v.getUint32(o + 4, true), end = o + 8 + len + (len & 1); if (!(t === "EXIF" || t === "XMP " || (t === "ICCP" && !keepIcc))) chunks.push(bytes.slice(o, end)); o = end; }
    const vp8x = chunks.find((c) => String.fromCharCode(...c.subarray(0, 4)) === "VP8X");
    if (vp8x) vp8x[8] &= ~(0x08 | 0x04 | (keepIcc ? 0 : 0x20)); // clear EXIF, XMP (and ICC) flags
    const body = chunks.reduce((a, c) => a + c.length, 0), head = new Uint8Array(12); head.set(bytes.subarray(0, 12)); new DataView(head.buffer).setUint32(4, body + 4, true);
    parts.push(head, ...chunks);
  } else throw new Error("Only JPEG, PNG and WebP can be cleaned without re-encoding");
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; }
  return out;
}

// ---------- GIF ----------
/** Decode an animated GIF into full frames: [{ canvas, delay }]. */
export function decodeGif(bytes) {
  const v = bytes; let p = 0;
  const u16 = () => { const x = v[p] | (v[p + 1] << 8); p += 2; return x; };
  if (String.fromCharCode(...v.subarray(0, 3)) !== "GIF") throw new Error("Not a GIF file");
  p = 6; const W = u16(), H = u16(), flags = v[p++]; p += 2; // bg, aspect
  let gct = null; if (flags & 0x80) { const n = 2 << (flags & 7); gct = v.subarray(p, p + n * 3); p += n * 3; }
  const frames = []; const screen = document.createElement("canvas"); screen.width = W; screen.height = H; const sg = screen.getContext("2d", { willReadFrequently: true });
  let gce = { delay: 100, disposal: 0, transp: -1 };
  while (p < v.length) {
    const b = v[p++];
    if (b === 0x3b) break;
    if (b === 0x21) { const label = v[p++]; if (label === 0xf9) { p++; const f = v[p++], d = u16(), t = v[p++]; p++; gce = { delay: (d || 10) * 10, disposal: (f >> 2) & 7, transp: f & 1 ? t : -1 }; } else { while (v[p]) p += v[p] + 1; p++; } continue; }
    if (b !== 0x2c) break;
    const x = u16(), y = u16(), w = u16(), h = u16(), f = v[p++];
    let ct = gct; if (f & 0x80) { const n = 2 << (f & 7); ct = v.subarray(p, p + n * 3); p += n * 3; }
    const interlaced = f & 0x40, minCode = v[p++];
    const data = []; while (v[p]) { for (let k = 1; k <= v[p]; k++) data.push(v[p + k]); p += v[p] + 1; } p++;
    const idx = lzwDecode(minCode, data, w * h);
    const before = gce.disposal === 3 ? sg.getImageData(0, 0, W, H) : null;
    const img = sg.getImageData(x, y, w, h), d = img.data;
    const rows = interlaced ? [...range(0, h, 8), ...range(4, h, 8), ...range(2, h, 4), ...range(1, h, 2)] : range(0, h, 1);
    rows.forEach((row, ri) => { for (let c = 0; c < w; c++) { const ci = idx[ri * w + c]; if (ci === gce.transp || ci === undefined || !ct) continue; const o = (row * w + c) * 4; d[o] = ct[ci * 3]; d[o + 1] = ct[ci * 3 + 1]; d[o + 2] = ct[ci * 3 + 2]; d[o + 3] = 255; } });
    sg.putImageData(img, x, y);
    const fr = document.createElement("canvas"); fr.width = W; fr.height = H; fr.getContext("2d").drawImage(screen, 0, 0);
    frames.push({ canvas: fr, delay: gce.delay });
    if (gce.disposal === 2) sg.clearRect(x, y, w, h); else if (before) sg.putImageData(before, 0, 0);
    gce = { delay: 100, disposal: 0, transp: -1 };
  }
  return { width: W, height: H, frames };
}
const range = (a, b, s) => { const r = []; for (let i = a; i < b; i += s) r.push(i); return r; };
function lzwDecode(minCode, data, size) {
  const clear = 1 << minCode, eoi = clear + 1, out = new Uint8Array(size);
  let codeSize = minCode + 1, dict = [], next = eoi + 1, prev = null, op = 0, bits = 0, acc = 0, i = 0;
  const reset = () => { dict = []; for (let k = 0; k < clear; k++) dict[k] = [k]; codeSize = minCode + 1; next = eoi + 1; prev = null; };
  reset();
  while (i < data.length || bits >= codeSize) {
    while (bits < codeSize && i < data.length) { acc |= data[i++] << bits; bits += 8; }
    if (bits < codeSize) break;
    const code = acc & ((1 << codeSize) - 1); acc >>>= codeSize; bits -= codeSize;
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    let entry = dict[code];
    if (!entry && prev) entry = [...prev, prev[0]];
    if (!entry) break;
    for (const c of entry) if (op < size) out[op++] = c;
    if (prev && next < 4096) { dict[next++] = [...prev, entry[0]]; if (next === 1 << codeSize && codeSize < 12) codeSize++; }
    prev = entry;
  }
  return out;
}
/** Encode frames (canvases of equal size) as an animated GIF. Each frame gets its own 256-colour palette. */
export function encodeGif(frames, { delay = 100, loop = 0, dither = true } = {}) {
  const W = frames[0].width, H = frames[0].height, out = [];
  const push = (...b) => out.push(...b), u16 = (n) => push(n & 255, (n >> 8) & 255);
  push(...[..."GIF89a"].map((c) => c.charCodeAt(0))); u16(W); u16(H); push(0x70, 0, 0); // no global table
  push(0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 3, 1); u16(loop); push(0);
  for (const fr of frames) {
    const d = fr.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const { pal, idx, transp } = quantize(d, W, H, dither);
    push(0x21, 0xf9, 4, transp >= 0 ? 0x09 : 0x04); u16(Math.round((fr.delay ?? delay) / 10)); push(Math.max(0, transp), 0);
    push(0x2c); u16(0); u16(0); u16(W); u16(H); push(0x87); // local table, 256 entries
    for (let k = 0; k < 256; k++) push(pal[k * 3] || 0, pal[k * 3 + 1] || 0, pal[k * 3 + 2] || 0);
    const lz = lzwEncode(8, idx); push(8);
    for (let k = 0; k < lz.length; k += 255) { const n = Math.min(255, lz.length - k); out.push(n); for (let j = 0; j < n; j++) out.push(lz[k + j]); }
    push(0);
  }
  push(0x3b);
  return new Uint8Array(out);
}
function quantize(d, W, H, dither) {
  // median cut to 255 colours (+1 transparent slot)
  const n = W * H, cols = [];
  let hasT = false;
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 40000))) { if (d[i * 4 + 3] < 128) { hasT = true; continue; } cols.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); }
  for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 128) { hasT = true; break; }
  let boxes = [cols.length ? cols : [[0, 0, 0]]];
  const max = hasT ? 255 : 256;
  while (boxes.length < max) {
    let bi = -1, br = -1, ch = 0;
    boxes.forEach((b, i) => { if (b.length < 2) return; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } if (hi - lo > br) { br = hi - lo; bi = i; ch = c; } } });
    if (bi < 0 || br <= 0) break;
    const b = boxes[bi].sort((x, y) => x[ch] - y[ch]), m = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  }
  const pal = new Uint8Array(768);
  boxes.forEach((b, i) => { const s = [0, 0, 0]; for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } pal[i * 3] = s[0] / b.length; pal[i * 3 + 1] = s[1] / b.length; pal[i * 3 + 2] = s[2] / b.length; });
  const np = boxes.length, transp = hasT ? np : -1;
  const cache = new Map(), near = (r, g, b) => { const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2); let k = cache.get(key); if (k !== undefined) return k; let bd = 1e9; for (let j = 0; j < np; j++) { const dr = r - pal[j * 3], dg = g - pal[j * 3 + 1], db = b - pal[j * 3 + 2], dd = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (dd < bd) { bd = dd; k = j; } } cache.set(key, k); return k; };
  const idx = new Uint8Array(n), err = dither ? new Float32Array(n * 3) : null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (d[i * 4 + 3] < 128) { idx[i] = transp; continue; }
    let r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    if (err) { r = Math.max(0, Math.min(255, r + err[i * 3])); g = Math.max(0, Math.min(255, g + err[i * 3 + 1])); b = Math.max(0, Math.min(255, b + err[i * 3 + 2])); }
    const k = near(r, g, b); idx[i] = k;
    if (err) { const er = r - pal[k * 3], eg = g - pal[k * 3 + 1], eb = b - pal[k * 3 + 2]; const spread = (dx, dy, f) => { const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy >= H) return; const j = (yy * W + xx) * 3; err[j] += er * f; err[j + 1] += eg * f; err[j + 2] += eb * f; }; spread(1, 0, 7 / 16); spread(-1, 1, 3 / 16); spread(0, 1, 5 / 16); spread(1, 1, 1 / 16); }
  }
  return { pal, idx, transp };
}
function lzwEncode(minCode, idx) {
  const clear = 1 << minCode, eoi = clear + 1, out = [];
  let codeSize = minCode + 1, next = eoi + 1, dict = new Map(), acc = 0, bits = 0;
  const emit = (c) => { acc |= c << bits; bits += codeSize; while (bits >= 8) { out.push(acc & 255); acc >>>= 8; bits -= 8; } };
  emit(clear);
  let w = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = w * 4096 + k, hit = dict.get(key);
    if (hit !== undefined) { w = hit; continue; }
    emit(w);
    if (next < 4096) { dict.set(key, next++); if (next > 1 << codeSize && codeSize < 12) codeSize++; }
    else { emit(clear); dict = new Map(); codeSize = minCode + 1; next = eoi + 1; }
    w = k;
  }
  emit(w); emit(eoi);
  if (bits > 0) out.push(acc & 255);
  return out;
}

// ---------- ICO ----------
/** Build a .ico from PNG-encoded images of square sizes ≤ 256. pngs: [{ size, bytes }] */
export function buildIco(pngs) {
  const head = 6 + 16 * pngs.length, total = head + pngs.reduce((a, p) => a + p.bytes.length, 0);
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint16(2, 1, true); dv.setUint16(4, pngs.length, true);
  let off = head;
  pngs.forEach((p, i) => { const e = 6 + 16 * i; out[e] = p.size >= 256 ? 0 : p.size; out[e + 1] = p.size >= 256 ? 0 : p.size; dv.setUint16(e + 4, 1, true); dv.setUint16(e + 6, 32, true); dv.setUint32(e + 8, p.bytes.length, true); dv.setUint32(e + 12, off, true); out.set(p.bytes, off); off += p.bytes.length; });
  return out;
}
