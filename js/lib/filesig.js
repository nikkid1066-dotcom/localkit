// File type detection from the first bytes ("magic numbers"), not from the name.
// Used by File Inspector, File Type Detector, Hex Viewer and the archive tools.

const S = (hex) => hex.split(" ").map((h) => (h === "??" ? -1 : parseInt(h, 16)));
// [bytes, offset, ext, mime, label, family]
const SIGS = [
  [S("25 50 44 46 2D"), 0, "pdf", "application/pdf", "PDF document", "document"],
  [S("89 50 4E 47 0D 0A 1A 0A"), 0, "png", "image/png", "PNG image", "image"],
  [S("FF D8 FF"), 0, "jpg", "image/jpeg", "JPEG image", "image"],
  [S("47 49 46 38 37 61"), 0, "gif", "image/gif", "GIF image (87a)", "image"],
  [S("47 49 46 38 39 61"), 0, "gif", "image/gif", "GIF image (89a)", "image"],
  [S("52 49 46 46 ?? ?? ?? ?? 57 45 42 50"), 0, "webp", "image/webp", "WebP image", "image"],
  [S("52 49 46 46 ?? ?? ?? ?? 57 41 56 45"), 0, "wav", "audio/wav", "WAV audio", "audio"],
  [S("52 49 46 46 ?? ?? ?? ?? 41 56 49 20"), 0, "avi", "video/x-msvideo", "AVI video", "video"],
  [S("42 4D"), 0, "bmp", "image/bmp", "BMP image", "image"],
  [S("00 00 01 00"), 0, "ico", "image/x-icon", "Windows icon", "image"],
  [S("49 49 2A 00"), 0, "tif", "image/tiff", "TIFF image (little-endian)", "image"],
  [S("4D 4D 00 2A"), 0, "tif", "image/tiff", "TIFF image (big-endian)", "image"],
  [S("38 42 50 53"), 0, "psd", "image/vnd.adobe.photoshop", "Photoshop document", "image"],
  [S("FF 0A"), 0, "jxl", "image/jxl", "JPEG XL image", "image"],
  [S("00 00 00 0C 4A 58 4C 20"), 0, "jxl", "image/jxl", "JPEG XL image", "image"],
  [S("50 4B 03 04"), 0, "zip", "application/zip", "ZIP archive", "archive"],
  [S("50 4B 05 06"), 0, "zip", "application/zip", "ZIP archive (empty)", "archive"],
  [S("1F 8B"), 0, "gz", "application/gzip", "Gzip compressed", "archive"],
  [S("42 5A 68"), 0, "bz2", "application/x-bzip2", "Bzip2 compressed", "archive"],
  [S("FD 37 7A 58 5A 00"), 0, "xz", "application/x-xz", "XZ compressed", "archive"],
  [S("28 B5 2F FD"), 0, "zst", "application/zstd", "Zstandard compressed", "archive"],
  [S("37 7A BC AF 27 1C"), 0, "7z", "application/x-7z-compressed", "7-Zip archive", "archive"],
  [S("52 61 72 21 1A 07"), 0, "rar", "application/vnd.rar", "RAR archive", "archive"],
  [S("75 73 74 61 72"), 257, "tar", "application/x-tar", "TAR archive", "archive"],
  [S("4F 67 67 53"), 0, "ogg", "audio/ogg", "Ogg container (audio/video)", "audio"],
  [S("66 4C 61 43"), 0, "flac", "audio/flac", "FLAC audio", "audio"],
  [S("49 44 33"), 0, "mp3", "audio/mpeg", "MP3 audio (ID3 tag)", "audio"],
  [S("FF FB"), 0, "mp3", "audio/mpeg", "MP3 audio", "audio"],
  [S("FF F3"), 0, "mp3", "audio/mpeg", "MP3 audio", "audio"],
  [S("FF F1"), 0, "aac", "audio/aac", "AAC audio (ADTS)", "audio"],
  [S("4D 54 68 64"), 0, "mid", "audio/midi", "MIDI file", "audio"],
  [S("1A 45 DF A3"), 0, "webm", "video/webm", "WebM / Matroska video", "video"],
  [S("00 00 01 BA"), 0, "mpg", "video/mpeg", "MPEG program stream", "video"],
  [S("77 4F 46 46"), 0, "woff", "font/woff", "WOFF font", "font"],
  [S("77 4F 46 32"), 0, "woff2", "font/woff2", "WOFF2 font", "font"],
  [S("00 01 00 00 00"), 0, "ttf", "font/ttf", "TrueType font", "font"],
  [S("4F 54 54 4F"), 0, "otf", "font/otf", "OpenType font", "font"],
  [S("7F 45 4C 46"), 0, "elf", "application/x-elf", "ELF executable (Linux)", "executable"],
  [S("4D 5A"), 0, "exe", "application/vnd.microsoft.portable-executable", "Windows executable (EXE/DLL)", "executable"],
  [S("CF FA ED FE"), 0, "macho", "application/x-mach-binary", "Mach-O executable (macOS, 64-bit)", "executable"],
  [S("CA FE BA BE"), 0, "class", "application/java-vm", "Java class or macOS universal binary", "executable"],
  [S("00 61 73 6D"), 0, "wasm", "application/wasm", "WebAssembly module", "executable"],
  [S("D0 CF 11 E0 A1 B1 1A E1"), 0, "doc", "application/x-ole-storage", "Old Office file (DOC/XLS/PPT/MSI)", "document"],
  [S("7B 5C 72 74 66"), 0, "rtf", "application/rtf", "Rich Text document", "document"],
  [S("53 51 4C 69 74 65 20 66 6F 72 6D 61 74 20 33 00"), 0, "sqlite", "application/vnd.sqlite3", "SQLite database", "data"],
  [S("4C 4B 46 31"), 0, "enc", "application/octet-stream", "LOCALKIT encrypted file", "encrypted"],
  [S("2D 2D 2D 2D 2D 42 45 47 49 4E"), 0, "pem", "application/x-pem-file", "PEM key or certificate", "text"],
  [S("62 70 6C 69 73 74"), 0, "plist", "application/x-plist", "Apple binary plist", "data"],
  [S("21 3C 61 72 63 68 3E"), 0, "deb", "application/vnd.debian.binary-package", "Debian package / ar archive", "archive"],
  [S("78 61 72 21"), 0, "xar", "application/x-xar", "XAR archive (.pkg)", "archive"],
  [S("45 52 02 00"), 0, "dmg", "application/x-apple-diskimage", "Disk image", "archive"],
];

const match = (u8, sig, off) => sig.every((b, i) => b < 0 || u8[off + i] === b);
const ascii = (u8, a, b) => String.fromCharCode(...u8.subarray(a, b));

/** Detect from the first bytes (pass at least 4 KB). Returns {ext, mime, label, family, how} or null. */
export function detect(u8, name = "") {
  // ISO-BMFF (MP4, MOV, HEIC, AVIF, M4A, 3GP)
  if (ascii(u8, 4, 8) === "ftyp") {
    const brand = ascii(u8, 8, 12).trim();
    const map = { heic: ["heic", "image/heic", "HEIC image"], heix: ["heic", "image/heic", "HEIC image"], mif1: ["heic", "image/heif", "HEIF image"], avif: ["avif", "image/avif", "AVIF image"], avis: ["avif", "image/avif", "AVIF image sequence"], "M4A": ["m4a", "audio/mp4", "M4A audio"], qt: ["mov", "video/quicktime", "QuickTime video"], "3gp4": ["3gp", "video/3gpp", "3GP video"], "3gp5": ["3gp", "video/3gpp", "3GP video"] };
    const m = map[brand] || ["mp4", "video/mp4", `MP4 video (brand ${brand})`];
    return { ext: m[0], mime: m[1], label: m[2], family: m[1].split("/")[0], how: `bytes 4–11 "ftyp${brand}"` };
  }
  for (const [sig, off, ext, mime, label, family] of SIGS) {
    if (u8.length >= off + sig.length && match(u8, sig, off)) {
      if (ext === "zip") return zipFlavor(u8, name) || { ext, mime, label, family, how: hexOf(sig, off) };
      return { ext, mime, label, family, how: hexOf(sig, off) };
    }
  }
  return textGuess(u8, name);
}
const hexOf = (sig, off) => `${sig.map((b) => (b < 0 ? "??" : b.toString(16).padStart(2, "0").toUpperCase())).join(" ")}${off ? ` at offset ${off}` : ""}`;

function zipFlavor(u8, name) {
  // First entry name and the mimetype file reveal Office / EPUB / JAR / APK.
  const s = ascii(u8, 0, Math.min(u8.length, 4096));
  const how = "50 4B 03 04 + entry names";
  if (s.includes("mimetypeapplication/epub+zip")) return { ext: "epub", mime: "application/epub+zip", label: "EPUB e-book", family: "document", how };
  if (s.includes("mimetypeapplication/vnd.oasis.opendocument.text")) return { ext: "odt", mime: "application/vnd.oasis.opendocument.text", label: "OpenDocument text", family: "document", how };
  if (s.includes("mimetypeapplication/vnd.oasis.opendocument.spreadsheet")) return { ext: "ods", mime: "application/vnd.oasis.opendocument.spreadsheet", label: "OpenDocument spreadsheet", family: "document", how };
  if (s.includes("word/")) return { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "Word document (DOCX)", family: "document", how };
  if (s.includes("xl/")) return { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "Excel workbook (XLSX)", family: "document", how };
  if (s.includes("ppt/")) return { ext: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", label: "PowerPoint (PPTX)", family: "document", how };
  if (s.includes("AndroidManifest.xml")) return { ext: "apk", mime: "application/vnd.android.package-archive", label: "Android app (APK)", family: "executable", how };
  if (s.includes("META-INF/MANIFEST.MF")) return { ext: "jar", mime: "application/java-archive", label: "Java archive (JAR)", family: "archive", how };
  if (/\.(docx|xlsx|pptx)$/i.test(name) && s.includes("[Content_Types].xml")) return { ext: name.split(".").pop().toLowerCase(), mime: "application/zip", label: "Office Open XML document", family: "document", how };
  return null;
}

function textGuess(u8, name) {
  const n = Math.min(u8.length, 4096); if (!n) return { ext: "", mime: "application/x-empty", label: "Empty file", family: "empty", how: "0 bytes" };
  let bad = 0; for (let i = 0; i < n; i++) { const c = u8[i]; if (c === 0) return null; if (c < 9 || (c > 13 && c < 32)) bad++; }
  if (bad / n > 0.02) return null;
  let s; try { s = new TextDecoder("utf-8", { fatal: true }).decode(u8.subarray(0, n)); } catch { s = new TextDecoder("latin1").decode(u8.subarray(0, n)); }
  const t = s.replace(/^﻿/, "").trimStart(), how = "looks like text";
  if (/^<\?xml[^>]*>\s*(<!--[\s\S]*?-->\s*)*<svg/i.test(t) || /^<svg[\s>]/i.test(t)) return { ext: "svg", mime: "image/svg+xml", label: "SVG image", family: "image", how };
  if (/^<!doctype html|^<html[\s>]/i.test(t)) return { ext: "html", mime: "text/html", label: "HTML page", family: "text", how };
  if (/^<\?xml/i.test(t)) return { ext: "xml", mime: "application/xml", label: "XML document", family: "text", how };
  if (/^[{[]/.test(t)) { try { JSON.parse(s); return { ext: "json", mime: "application/json", label: "JSON", family: "text", how }; } catch { if (u8.length > n) return { ext: "json", mime: "application/json", label: "JSON (probably)", family: "text", how }; } }
  if (/^#!/.test(t)) return { ext: "sh", mime: "text/x-shellscript", label: `Script (${t.slice(2, 40).split("\n")[0].trim()})`, family: "text", how: "starts with #!" };
  if (/^-----BEGIN /.test(t)) return { ext: "pem", mime: "application/x-pem-file", label: "PEM " + (/^-----BEGIN ([A-Z0-9 ]+)-----/.exec(t)?.[1] || "block").toLowerCase(), family: "text", how };
  if (/^ssh-(ed25519|rsa) |^ecdsa-sha2-/.test(t)) return { ext: "pub", mime: "text/plain", label: "SSH public key", family: "text", how };
  if (/^%PDF/.test(t)) return { ext: "pdf", mime: "application/pdf", label: "PDF document", family: "document", how };
  if (/^BEGIN:VCARD/i.test(t)) return { ext: "vcf", mime: "text/vcard", label: "Contact card (vCard)", family: "text", how };
  if (/^BEGIN:VCALENDAR/i.test(t)) return { ext: "ics", mime: "text/calendar", label: "Calendar (iCalendar)", family: "text", how };
  if (/^LK1\./.test(t)) return { ext: "txt", mime: "text/plain", label: "LOCALKIT encrypted text", family: "encrypted", how: 'starts with "LK1."' };
  const lines = t.split(/\r?\n/).slice(0, 6).filter(Boolean);
  if (lines.length > 1 && lines.every((l) => (l.match(/,/g) || []).length === (lines[0].match(/,/g) || []).length && l.includes(","))) return { ext: "csv", mime: "text/csv", label: "CSV table", family: "text", how };
  if (lines.length > 1 && lines.every((l) => l.includes("\t"))) return { ext: "tsv", mime: "text/tab-separated-values", label: "TSV table", family: "text", how };
  if (/^#{1,6} |\n#{1,6} |\]\(http/.test(t)) return { ext: "md", mime: "text/markdown", label: "Markdown text", family: "text", how };
  return { ext: "txt", mime: "text/plain", label: "Plain text", family: "text", how };
}

/** What the extension claims, for comparing with what the bytes say. */
export const extOf = (name) => (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] || "").toLowerCase();
const SAME = [["jpg", "jpeg", "jpe", "jfif"], ["tif", "tiff"], ["htm", "html"], ["mid", "midi"], ["webm", "mkv"], ["doc", "xls", "ppt", "msi"], ["exe", "dll", "sys", "scr"], ["txt", "log", "text", "ini", "cfg", "conf", "md", "csv", "tsv", "js", "mjs", "ts", "css", "py", "rb", "go", "rs", "java", "c", "h", "cpp", "sh", "yml", "yaml", "toml", "env"], ["zip", "docx", "xlsx", "pptx", "jar", "apk", "epub", "odt", "ods", "odp"], ["mp4", "m4v", "m4a", "mov", "3gp"], ["ogg", "oga", "ogv", "opus"], ["ttf", "ttc"], ["pem", "crt", "cer", "key", "pub"], ["heic", "heif"], ["sqlite", "db", "sqlite3"], ["gz", "tgz"]];
export function extMatches(claimed, detected) {
  if (!claimed || !detected) return true;
  if (claimed === detected) return true;
  return SAME.some((g) => g.includes(claimed) && g.includes(detected));
}

/** Shannon entropy in bits per byte (0–8). Near 8 = compressed or encrypted. */
export function entropy(u8) {
  const f = new Uint32Array(256); for (const b of u8) f[b]++;
  let h = 0; for (const c of f) if (c) { const p = c / u8.length; h -= p * Math.log2(p); }
  return h;
}
