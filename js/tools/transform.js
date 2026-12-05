// Generic "text in → text out" tool. One module powers dozens of catalog entries;
// the registry entry picks the operation with opts.op.
import { ioPanes, controls, debounce, utf8, bytes, $ } from "../ui.js";

// ---------- helpers ----------
const words = (s) =>
  s.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const perLine = (fn) => (s) => s.split("\n").map(fn).join("\n");
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const lines = (s) => s.split(/\r?\n/);
const uniq = (a) => [...new Set(a)];

const SMALL = new Set("a an and as at but by for from in nor of on or per the to vs via with".split(" "));
const titleCase = perLine((l) =>
  l.toLowerCase().replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (w, i, all) => (all.slice(0, i).trim() && SMALL.has(w) ? w : cap(w))));
const sentenceCase = (s) =>
  s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, p, c) => p + c.toUpperCase());

// Unicode "font" maps using Mathematical Alphanumeric Symbols.
const mathMap = (upperStart, lowerStart, digitStart, exceptions = {}) => (s) =>
  [...s].map((ch) => {
    if (exceptions[ch]) return exceptions[ch];
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(upperStart + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(lowerStart + c - 97);
    if (digitStart && c >= 48 && c <= 57) return String.fromCodePoint(digitStart + c - 48);
    return ch;
  }).join("");
const SCRIPT_EXC = { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" };
const FANCY = {
  bold: mathMap(0x1d400, 0x1d41a, 0x1d7ce),
  italic: mathMap(0x1d608, 0x1d622),
  boldItalic: mathMap(0x1d63c, 0x1d656),
  script: mathMap(0x1d49c, 0x1d4b6, 0, SCRIPT_EXC),
  boldScript: mathMap(0x1d4d0, 0x1d4ea),
  fraktur: mathMap(0x1d504, 0x1d51e, 0, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" }),
  doubleStruck: mathMap(0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" }),
  monospace: mathMap(0x1d670, 0x1d68a, 0x1d7f6),
  sans: mathMap(0x1d5a0, 0x1d5ba, 0x1d7e2),
  sansBold: mathMap(0x1d5d4, 0x1d5ee, 0x1d7ec),
  bubble: (s) => [...s].map((ch) => {
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(0x24b6 + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(0x24d0 + c - 97);
    if (c >= 49 && c <= 57) return String.fromCodePoint(0x2460 + c - 49);
    if (c === 48) return "⓪";
    return ch;
  }).join(""),
  squared: (s) => [...s.toUpperCase()].map((ch) => {
    const c = ch.codePointAt(0);
    return c >= 65 && c <= 90 ? String.fromCodePoint(0x1f130 + c - 65) : ch;
  }).join(""),
  fullwidth: (s) => [...s].map((ch) => {
    const c = ch.codePointAt(0);
    return c >= 33 && c <= 126 ? String.fromCodePoint(0xff01 + c - 33) : ch === " " ? "\u3000" : ch;
  }).join(""),
  smallCaps: (s) => [...s].map((ch) => "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ"["abcdefghijklmnopqrstuvwxyz".indexOf(ch.toLowerCase())] ?? ch).join(""),
  strike: (s) => [...s].map((ch) => (ch === "\n" ? ch : ch + "\u0336")).join(""),
  underline: (s) => [...s].map((ch) => (ch === "\n" ? ch : ch + "\u0332")).join(""),
  upsideDown: (s) => {
    const a = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?'\"()[]{}<>_&";
    const b = "ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ᗺƆᗡƎℲ⅁HIſꓘ˥WNOԀῸᴚS⊥∩ΛMX⅄Z0ƖᄅƐㄣϛ9ㄥ86˙'¡¿,„)(][}{><‾⅋";
    return [...s].reverse().map((ch) => { const i = a.indexOf(ch); return i < 0 ? ch : [...b][i]; }).join("");
  },
};
export const FANCY_STYLES = FANCY;

const fancyToPlain = (s) => {
  const UD = "ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz";
  const SC = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ";
  return [...s.normalize("NFKC").replace(/[\u0332\u0336\u0335\u0338]/g, "")]
    .map((ch) => {
      const c = ch.codePointAt(0);
      if (c >= 0x1f130 && c <= 0x1f149) return String.fromCharCode(65 + c - 0x1f130);
      let i = SC.indexOf(ch); if (i >= 0) return "abcdefghijklmnopqrstuvwxyz"[i];
      return ch;
    }).join("");
};

const MORSE = { a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..", 0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.", ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", "_": "..--.-", '"': ".-..-.", "@": ".--.-." };
const MORSE_R = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

const TRACKING = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|msclkid|mc_cid|mc_eid|yclid|igshid|_hsenc|_hsmi|mkt_tok|vero_id|ref_src|si|spm|wt_mc|oly_\w+|__s)$/i;
const cleanUrl = (onlyUtm) => (s) => s.split("\n").map((line) => line.replace(/https?:\/\/[^\s<>"']+/g, (u) => {
  try {
    const url = new URL(u);
    for (const k of [...url.searchParams.keys()]) if (onlyUtm ? /^utm_/i.test(k) : TRACKING.test(k)) url.searchParams.delete(k);
    return url.toString().replace(/\?$/, "");
  } catch { return u; }
})).join("\n");

const b64enc = (s) => { let bin = ""; for (const b of utf8(s)) bin += String.fromCharCode(b); return btoa(bin); };
const b64dec = (s) => {
  const clean = s.trim().replace(/^data:[^,]*,/, "").replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  const pad = clean + "===".slice((clean.length + 3) % 4);
  return new TextDecoder().decode(Uint8Array.from(atob(pad), (c) => c.charCodeAt(0)));
};
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32enc = (s) => {
  let bits = 0, val = 0, out = "";
  for (const b of utf8(s)) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out + "=".repeat((8 - (out.length % 8)) % 8);
};
const b32dec = (s) => {
  const clean = s.toUpperCase().replace(/[=\s]/g, "");
  let bits = 0, val = 0; const out = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch); if (i < 0) throw new Error(`"${ch}" is not a Base32 character`);
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new TextDecoder().decode(new Uint8Array(out));
};
const bytesOut = (radix, pad, sep = " ") => (s) => [...utf8(s)].map((b) => b.toString(radix).padStart(pad, "0")).join(sep);
const bytesIn = (radix) => (s) => {
  const parts = s.trim().split(/[\s,]+/).filter(Boolean).map((p) => p.replace(/^0x/i, ""));
  const arr = parts.map((p) => { const n = parseInt(p, radix); if (Number.isNaN(n) || n > 255) throw new Error(`"${p}" is not a valid byte`); return n; });
  return new TextDecoder().decode(new Uint8Array(arr));
};
const looksEncoded = (s, re) => re.test(s.trim());

const htmlEntities = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
  .replace(/[\u00a0-\uffff]/g, (c) => `&#${c.codePointAt(0)};`);
const htmlDecode = (s) => { const d = new DOMParser().parseFromString(`<!doctype html><body><textarea>${s.replace(/</g, "&lt;")}</textarea>`, "text/html"); return d.querySelector("textarea").value; };
const stripTags = (s) => { const d = new DOMParser().parseFromString(s, "text/html"); d.querySelectorAll("script,style,noscript,template").forEach((n) => n.remove()); return (d.body.innerText ?? d.body.textContent).replace(/\n{3,}/g, "\n\n").trim(); };

const naturalCmp = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;
const shuffle = (a) => { const r = new Uint32Array(a.length); crypto.getRandomValues(r); for (let i = a.length - 1; i > 0; i--) { const j = r[i] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const SAMPLE_PROSE = "The quick brown fox jumps over the lazy dog.\nprivacy-first tools run in your browser\n  Nothing is uploaded, ever.  \n\nThe quick brown fox jumps over the lazy dog.";
const SAMPLE_IDS = "user profile settings\nhttpRequestCount\nXMLParser_config-value";
const SAMPLE_LINKS = "Read more: https://example.com/post?id=42&utm_source=newsletter&utm_medium=email&fbclid=IwAR123\nContact team@example.com or +1 (555) 010-2477 #privacy #localfirst @localkit\nPrices: 19.99, -4, 1,250 and 3.5e3";

// ---------- operations ----------
// Each op: fn(text, val) → string, plus optional ctrls, sample and labels.
const OPS = {
  // case conversions
  "camelcase": { fn: perLine((l) => words(l).map((w, i) => (i ? cap(w) : w.toLowerCase())).join("")), sample: SAMPLE_IDS },
  "pascalcase": { fn: perLine((l) => words(l).map(cap).join("")), sample: SAMPLE_IDS },
  "snake-case": { fn: perLine((l) => words(l).join("_").toLowerCase()), sample: SAMPLE_IDS },
  "kebab-case": { fn: perLine((l) => words(l).join("-").toLowerCase()), sample: SAMPLE_IDS },
  "constant-case": { fn: perLine((l) => words(l).join("_").toUpperCase()), sample: SAMPLE_IDS },
  "dot-case": { fn: perLine((l) => words(l).join(".").toLowerCase()), sample: SAMPLE_IDS },
  "path-case": { fn: perLine((l) => words(l).join("/").toLowerCase()), sample: SAMPLE_IDS },
  "lowercase": { fn: (s) => s.toLowerCase() },
  "uppercase": { fn: (s) => s.toUpperCase() },
  "title-case": { fn: titleCase },
  "sentence-case": { fn: sentenceCase },
  "case-converter": {
    ctrls: [{ id: "c", label: "Convert to", type: "select", value: "title", options: [["upper", "UPPERCASE"], ["lower", "lowercase"], ["title", "Title Case"], ["sentence", "Sentence case"], ["camel", "camelCase"], ["pascal", "PascalCase"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["constant", "CONSTANT_CASE"], ["dot", "dot.case"], ["path", "path/case"], ["toggle", "tOGGLE cASE"]] }],
    fn: (s, v) => {
      const m = { upper: "uppercase", lower: "lowercase", title: "title-case", sentence: "sentence-case", camel: "camelcase", pascal: "pascalcase", snake: "snake-case", kebab: "kebab-case", constant: "constant-case", dot: "dot-case", path: "path-case" };
      if (v("c") === "toggle") return [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join("");
      return OPS[m[v("c")]].fn(s);
    },
  },
  "slug-generator": {
    ctrls: [{ id: "sep", label: "Separator", type: "select", value: "-", options: [["-", "Hyphen -"], ["_", "Underscore _"]] }, { id: "max", label: "Max length", type: "number", value: 80, min: 0 }],
    fn: (s, v) => s.split("\n").map((l) => {
      let r = l.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, v("sep")).replace(new RegExp(`^\\${v("sep")}+|\\${v("sep")}+$`, "g"), "");
      if (v("max") > 0) r = r.slice(0, v("max")).replace(new RegExp(`\\${v("sep")}+$`), "");
      return r;
    }).join("\n"),
    sample: "10 Privacy-First Tools You'll Actually Use!\nCafé & Crème Brûlée: A Guide",
  },

  // line tools
  "remove-duplicate-lines": {
    ctrls: [{ id: "ci", label: "Ignore case", type: "checkbox" }, { id: "tr", label: "Ignore surrounding spaces", type: "checkbox", value: true }],
    fn: (s, v) => { const seen = new Set(); return lines(s).filter((l) => { let k = v("tr") ? l.trim() : l; if (v("ci")) k = k.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).join("\n"); },
    stat: (i, o) => `${lines(i).length - lines(o).length} removed`,
    sample: "apple\nbanana\nApple\napple\ncherry\nbanana",
  },
  "sort-lines": {
    ctrls: [{ id: "m", label: "Order", type: "select", value: "natural", options: [["natural", "Natural (file2 < file10)"], ["alpha", "Alphabetical"], ["length", "By length"], ["numeric", "Numeric"]] }, { id: "rev", label: "Descending", type: "checkbox" }, { id: "u", label: "Unique only", type: "checkbox" }],
    fn: (s, v) => {
      let a = lines(s);
      if (v("u")) a = uniq(a);
      const cmp = { natural: naturalCmp, alpha: (x, y) => (x < y ? -1 : x > y ? 1 : 0), length: (x, y) => x.length - y.length || naturalCmp(x, y), numeric: (x, y) => (parseFloat(x) || 0) - (parseFloat(y) || 0) }[v("m")];
      a.sort(cmp); if (v("rev")) a.reverse(); return a.join("\n");
    },
    sample: "file10.txt\nfile2.txt\nbanana\nApple\nfile1.txt",
  },
  "reverse-lines": { fn: (s) => lines(s).reverse().join("\n"), sample: "first\nsecond\nthird" },
  "shuffle-lines": { fn: (s) => shuffle(lines(s)).join("\n"), sample: "Alice\nBob\nCarmen\nDmitri\nEsi", live: false },
  "remove-empty-lines": { ctrls: [{ id: "ws", label: "Treat whitespace-only as empty", type: "checkbox", value: true }], fn: (s, v) => lines(s).filter((l) => (v("ws") ? l.trim() : l)).join("\n"), sample: "one\n\n\ntwo\n   \nthree" },
  "trim-whitespace": { fn: (s) => lines(s).map((l) => l.trim()).join("\n"), sample: "   indented line\ntrailing spaces     \n\t tabbed\t" },
  "remove-extra-spaces": { fn: (s) => lines(s).map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim()).join("\n"), sample: "Too    many   spaces\there." },
  "line-numbers": {
    ctrls: [{ id: "m", label: "Mode", type: "select", value: "add", options: [["add", "Add numbers"], ["remove", "Remove numbers"]] }, { id: "start", label: "Start at", type: "number", value: 1 }, { id: "sep", label: "Separator", value: ". " }],
    fn: (s, v) => {
      const a = lines(s);
      if (v("m") === "remove") return a.map((l) => l.replace(/^\s*\d+[.):\]\s-]*\s?/, "")).join("\n");
      const w = String(a.length + v("start") - 1).length;
      return a.map((l, i) => String(i + v("start")).padStart(w, " ") + v("sep") + l).join("\n");
    },
    sample: "alpha\nbeta\ngamma",
  },
  "text-cleaner": {
    ctrls: [{ id: "trim", label: "Trim lines", type: "checkbox", value: true }, { id: "spaces", label: "Collapse spaces", type: "checkbox", value: true }, { id: "empty", label: "Remove empty lines", type: "checkbox", value: true }, { id: "dedupe", label: "Remove duplicates", type: "checkbox" }, { id: "sort", label: "Sort", type: "checkbox" }, { id: "quotes", label: "Straighten quotes", type: "checkbox" }],
    fn: (s, v) => {
      let a = lines(s);
      if (v("quotes")) a = a.map(OPS["smart-quotes-to-straight"].fn);
      if (v("spaces")) a = a.map((l) => l.replace(/[ \t\u00a0]+/g, " "));
      if (v("trim")) a = a.map((l) => l.trim());
      if (v("empty")) a = a.filter((l) => l.trim());
      if (v("dedupe")) a = uniq(a);
      if (v("sort")) a.sort(naturalCmp);
      return a.join("\n");
    },
    sample: SAMPLE_PROSE,
  },

  // cleanup
  "strip-html-tags": { fn: stripTags, sample: "<h1>Hello</h1><p>This is <b>bold</b> and <a href='#'>a link</a>.</p><script>alert(1)</script>" },
  "smart-quotes-to-straight": { fn: (s) => s.replace(/[\u2018\u2019\u201a\u201b\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "..."), sample: "“Smart” quotes aren’t always welcome — especially in code…" },
  "whitespace-visualizer": { fn: (s) => s.replace(/ /g, "·").replace(/\t/g, "→\t").replace(/\u00a0/g, "⍽").replace(/[\u200b-\u200d\u2060\ufeff]/g, (c) => `⟨U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}⟩`).replace(/\r/g, "␍").replace(/\n/g, "↵\n"), sample: "Tab\there, two  spaces, a non\u00a0breaking space and a zero\u200bwidth one.  " },

  // extractors
  "extract-urls": { fn: (s) => uniq(s.match(/\bhttps?:\/\/[^\s<>"'()]+[^\s<>"'().,;:!?]/gi) || []).join("\n"), stat: (i, o) => `${o ? lines(o).length : 0} found`, sample: SAMPLE_LINKS },
  "extract-emails": { fn: (s) => uniq(s.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []).join("\n"), stat: (i, o) => `${o ? lines(o).length : 0} found`, sample: SAMPLE_LINKS },
  "extract-hashtags": { fn: (s) => uniq(s.match(/(?<![\w&])#[\p{L}\p{N}_]+/gu) || []).join("\n"), stat: (i, o) => `${o ? lines(o).length : 0} found`, sample: SAMPLE_LINKS },
  "extract-mentions": { fn: (s) => uniq(s.match(/(?<![\w.])@[\w.]{1,30}\w/g) || []).join("\n"), stat: (i, o) => `${o ? lines(o).length : 0} found`, sample: SAMPLE_LINKS },
  "extract-numbers": { fn: (s) => (s.match(/-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) || []).join("\n"), stat: (i, o) => `${o ? lines(o).length : 0} found`, sample: SAMPLE_LINKS },
  "extract-phone-numbers": { fn: (s) => uniq((s.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d[\d\s.-]{6,}\d/g) || []).map((x) => x.trim()).filter((x) => x.replace(/\D/g, "").length >= 7)).join("\n"), stat: (i, o) => `${o ? lines(o).length : 0} found`, sample: SAMPLE_LINKS },

  // URL helpers
  "url-cleaner": { fn: cleanUrl(false), sample: SAMPLE_LINKS },
  "utm-cleaner": { fn: cleanUrl(true), sample: SAMPLE_LINKS },

  // encoders
  "url-encoder": { ctrls: [{ id: "m", label: "Encode", type: "select", value: "component", options: [["component", "Component (encodeURIComponent)"], ["uri", "Full URL (encodeURI)"]] }], fn: (s, v) => (v("m") === "uri" ? encodeURI(s) : encodeURIComponent(s)), sample: "name=Zoë & co/?q=100% local" },
  "url-decoder": { fn: (s) => decodeURIComponent(s.replace(/\+/g, " ")), sample: "name%3DZo%C3%AB%20%26%20co%2F%3Fq%3D100%25%20local" },
  "html-encoder": { fn: htmlEntities, sample: `<a href="x">Tom & Jerry's "café"</a>` },
  "html-decoder": { fn: htmlDecode, sample: "&lt;p&gt;Tom &amp; Jerry&#39;s &quot;caf&eacute;&quot;&lt;/p&gt; &#128512;" },
  "base64-encoder": { ctrls: [{ id: "url", label: "URL-safe (Base64URL)", type: "checkbox" }], fn: (s, v) => { const r = b64enc(s); return v("url") ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r; }, sample: "Hello, LOCALKIT! Ünïcödé works too ✓" },
  "base64-decoder": { fn: b64dec, sample: "SGVsbG8sIExPQ0FMS0lUISDDnG7Dr2PDtmTDqSB3b3JrcyB0b28g4pyT" },
  "base32-encode-decode": { auto: (s) => looksEncoded(s, /^[A-Z2-7=\s]+$/), fn: (s, v) => (v("dir") === "dec" ? b32dec(s) : b32enc(s)), dir: true, sample: "Hello TOTP" },
  "hex-encoder": { ctrls: [{ id: "sep", label: "Separator", type: "select", value: " ", options: [[" ", "Space"], ["", "None"], [":", "Colon"]] }], fn: (s, v) => bytesOut(16, 2, v("sep"))(s), sample: "LOCALKIT ✓" },
  "hex-decoder": { fn: (s) => { const c = s.replace(/0x/gi, "").replace(/[^0-9a-f]/gi, ""); if (c.length % 2) throw new Error("Odd number of hex digits"); return bytesIn(16)(c.match(/../g)?.join(" ") || ""); }, sample: "4c 4f 43 41 4c 4b 49 54 20 e2 9c 93" },
  "text-to-binary": { dir: true, fn: (s, v) => (v("dir") === "dec" ? bytesIn(2)(s) : bytesOut(2, 8)(s)), sample: "Hi!" },
  "text-to-ascii-codes": { dir: true, fn: (s, v) => (v("dir") === "dec" ? bytesIn(10)(s) : bytesOut(10, 0)(s)), sample: "Hi!" },
  "text-to-octal": { dir: true, fn: (s, v) => (v("dir") === "dec" ? bytesIn(8)(s) : bytesOut(8, 3)(s)), sample: "Hi!" },
  "unicode-escape-converter": { dir: true, fn: (s, v) => v("dir") === "dec" ? s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, a, b, c) => String.fromCodePoint(parseInt(a || b || c, 16))) : [...s].map((ch) => { const c = ch.codePointAt(0); return c < 128 ? ch : c > 0xffff ? `\\u{${c.toString(16)}}` : "\\u" + c.toString(16).padStart(4, "0"); }).join(""), sample: "Café ☕ 🚀" },
  "text-to-unicode-code-points": { dir: true, fn: (s, v) => v("dir") === "dec" ? s.replace(/U\+([0-9a-f]{4,6})\s?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))) : [...s].map((ch) => "U+" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join(" "), sample: "Aé😀" },
  "json-escape": { fn: (s) => JSON.stringify(s), sample: 'He said "hi"\n\tthen left \\o/' },
  "json-unescape": { fn: (s) => { const t = s.trim(); const r = JSON.parse(t.startsWith('"') ? t : `"${t}"`); if (typeof r !== "string") throw new Error("Not a JSON string literal"); return r; }, sample: '"He said \\"hi\\"\\n\\tthen left \\\\o/"' },
  "regex-escape": { fn: (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"), sample: "price: $9.99 (approx.) [USD]?" },
  "rot13": { fn: (s) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.charCodeAt(0) & 31) + 12) % 26 + (c <= "Z" ? 65 : 97))), sample: "Why did the chicken cross the road?" },
  "morse-code-translator": {
    auto: (s) => looksEncoded(s, /^[.\-\s/]+$/), dir: true,
    fn: (s, v) => v("dir") === "dec" ? s.trim().split(/\s*\/\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => MORSE_R[c] ?? "?").join("")).join(" ") : s.toLowerCase().split(/\s+/).filter(Boolean).map((w) => [...w].map((c) => MORSE[c] ?? "").filter(Boolean).join(" ")).join(" / "),
    sample: "SOS help is near",
  },

  // fancy text
  "bold-text-generator": { fn: FANCY.bold, sample: "Bold text for your bio" },
  "italic-text-generator": { fn: FANCY.italic, sample: "Italic text that pastes anywhere" },
  "cursive-text-generator": { fn: FANCY.script, sample: "Script and cursive letters" },
  "strikethrough-text": { fn: FANCY.strike, sample: "Strike through this" },
  "upside-down-text": { fn: FANCY.upsideDown, sample: "Flip text upside down" },
  "small-caps-text": { fn: FANCY.smallCaps, sample: "small caps unicode text" },
  "bubble-text": { ctrls: [{ id: "s", label: "Style", type: "select", value: "bubble", options: [["bubble", "Circled"], ["squared", "Squared"]] }], fn: (s, v) => FANCY[v("s")](s), sample: "Circled letters 123" },
  "fancy-text-to-plain-text": { fn: fancyToPlain, sample: "𝐁𝐨𝐥𝐝 𝘪𝘵𝘢𝘭𝘪𝘤 Ⓑⓤⓑⓑⓛⓔ 🅂🅀🅄🄰🅁🄴🄳 ｗｉｄｅ" },
};

export const IMPLEMENTED = Object.keys(OPS);

export default function mount(root, { tool }) {
  const op = OPS[tool.id];
  let dirCtl;
  if (op.dir) {
    dirCtl = controls(root, [{ id: "dir", label: "Direction", type: "select", value: "enc", options: [["enc", "Encode  →"], ["dec", "←  Decode"]] }]);
  }
  const ctl = op.ctrls ? controls(root, op.ctrls) : null;
  const io = ioPanes(root, { sample: op.sample ?? SAMPLE_PROSE, key: tool.id });
  const v = (id) => (id === "dir" ? dirCtl.val("dir") : ctl.val(id));
  const err = document.createElement("p");
  err.className = "err";
  err.setAttribute("role", "status");
  io.el.after(err);

  const run = () => {
    const src = io.input.value;
    if (op.auto && dirCtl && src && document.activeElement !== dirCtl.el.querySelector("select")) {
      // auto-pick decode when the input already looks encoded
      dirCtl.el.querySelector("select").value = op.auto(src) ? "dec" : "enc";
    }
    try {
      const out = op.fn(src, v);
      io.output.value = out;
      err.textContent = "";
      io.stats.textContent = op.stat ? op.stat(src, out) : `${[...out].length.toLocaleString()} chars · ${bytes(utf8(out).length)}`;
    } catch (e) {
      io.output.value = "";
      io.stats.textContent = "";
      err.textContent = "⚠ " + (e.message || "Could not convert this input");
    }
  };
  const d = debounce(run, 60);
  io.input.addEventListener("input", d);
  root.addEventListener("change", run);
  if (op.live === false) {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = "Shuffle again";
    b.onclick = run;
    io.el.before(b);
  }
  run();
}
