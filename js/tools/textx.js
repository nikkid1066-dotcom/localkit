// Text analysis and social text: Unicode inspector, redactor, duplicate words, repeated phrases,
// social character counter, thread splitter, hashtag / caption / line-break formatters.
import { html, esc, copy, store, debounce, ioPanes, controls, utf8 } from "../ui.js";

const POST = `Big news: LOCALKIT now has 150+ private tools 🎉

Everything runs in your browser. No uploads, no accounts, no tracking.

Try the JSON formatter, cURL converter and the new cron helper today.
#privacy #webdev #opensource`;

// ---------- Unicode ----------
const CATS = [["Lu", "Uppercase letter"], ["Ll", "Lowercase letter"], ["Lt", "Titlecase letter"], ["Lm", "Modifier letter"], ["Lo", "Other letter"], ["Mn", "Combining mark"], ["Mc", "Spacing mark"], ["Me", "Enclosing mark"], ["Nd", "Digit"], ["Nl", "Letter number"], ["No", "Other number"], ["Pc", "Connector punctuation"], ["Pd", "Dash"], ["Ps", "Open punctuation"], ["Pe", "Close punctuation"], ["Pi", "Initial quote"], ["Pf", "Final quote"], ["Po", "Punctuation"], ["Sm", "Math symbol"], ["Sc", "Currency symbol"], ["Sk", "Modifier symbol"], ["So", "Symbol"], ["Zs", "Space"], ["Zl", "Line separator"], ["Zp", "Paragraph separator"], ["Cc", "Control"], ["Cf", "Format (invisible)"], ["Co", "Private use"], ["Cn", "Unassigned"]].map(([c, n]) => [new RegExp(`^\\p{${c}}$`, "u"), c, n]);
const cat = (ch) => { for (const [re, c, n] of CATS) if (re.test(ch)) return `${n} (${c})`; return "Unknown"; };
const SCRIPTS = ["Latin", "Greek", "Cyrillic", "Arabic", "Hebrew", "Devanagari", "Bengali", "Tamil", "Telugu", "Gujarati", "Gurmukhi", "Kannada", "Malayalam", "Thai", "Han", "Hiragana", "Katakana", "Hangul", "Armenian", "Georgian", "Ethiopic"].map((s) => [new RegExp(`\\p{Script=${s}}`, "u"), s]);
const script = (ch) => (SCRIPTS.find(([re]) => re.test(ch)) || [, /\p{Extended_Pictographic}/u.test(ch) ? "Emoji" : "Common"])[1];
const NAMES = { 0x20: "SPACE", 0xa0: "NO-BREAK SPACE", 0x200b: "ZERO WIDTH SPACE", 0x200c: "ZERO WIDTH NON-JOINER", 0x200d: "ZERO WIDTH JOINER", 0x2060: "WORD JOINER", 0xfeff: "BYTE ORDER MARK", 0x9: "TAB", 0xa: "LINE FEED", 0xd: "CARRIAGE RETURN", 0x2028: "LINE SEPARATOR", 0x202e: "RIGHT-TO-LEFT OVERRIDE", 0xfe0f: "VARIATION SELECTOR-16", 0x2013: "EN DASH", 0x2014: "EM DASH", 0x2019: "RIGHT SINGLE QUOTE", 0x201c: "LEFT DOUBLE QUOTE", 0x201d: "RIGHT DOUBLE QUOTE" };

// ---------- redaction ----------
const RX = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  phone: /(?<![\w.])\+?\(?\d[\d\s().-]{6,}\d\b/g,
  card: /\b\d(?:[ -]?\d){12,18}\b/g,
  ip: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  url: /\bhttps?:\/\/[^\s<>"']+/g,
  ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
  iban: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g,
};
const luhn = (s) => { const d = s.replace(/\D/g, ""); if (d.length < 13) return false; let sum = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return sum % 10 === 0; };

// ---------- social ----------
const LIMITS = [["X / Twitter post", 280, "weighted"], ["X Premium post", 25000], ["Threads", 500], ["Bluesky", 300, "graphemes"], ["Mastodon (default)", 500], ["Instagram caption", 2200], ["Instagram bio", 150], ["LinkedIn post", 3000], ["LinkedIn headline", 220], ["TikTok caption", 4000], ["YouTube title", 100], ["YouTube description", 5000], ["Facebook post", 63206], ["Pinterest description", 500], ["Google title (SEO)", 60], ["Meta description (SEO)", 160], ["SMS (GSM-7)", 160, "sms"]];
const graphemes = (s) => (Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].length : [...s].length);
// X counts most CJK/emoji as 2 and every URL as 23
const xWeight = (s) => {
  let n = 0; const t = s.replace(/https?:\/\/\S+/g, () => { n += 23; return ""; });
  for (const ch of t) { const c = ch.codePointAt(0); n += c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037) ? 1 : 2; }
  return n;
};
const GSM = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
const smsInfo = (s) => { const gsm = GSM.test(s); const len = gsm ? [...s].reduce((a, c) => a + ("^{}\\[~]|€".includes(c) ? 2 : 1), 0) : s.length; const per = gsm ? (len > 160 ? 153 : 160) : len > 70 ? 67 : 70; return { len, parts: Math.max(1, Math.ceil(len / per)), enc: gsm ? "GSM-7" : "UCS-2 (Unicode)" }; };

const camelTag = (w) => "#" + w.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^#+/, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((x, i) => (i || /^\p{Lu}/u.test(x) ? x[0].toUpperCase() + x.slice(1) : x[0].toUpperCase() + x.slice(1))).join("");

function splitThread(text, limit, numbering) {
  const reserve = numbering === "none" ? 0 : numbering === "slash" ? 6 : 3; // room for " 10/12" or " 🧵"
  const max = limit - reserve, len = (x) => graphemes(x);
  // Pack whole sentences; only split a sentence by words when it alone is too long.
  const paras = text.replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const posts = []; let cur = "";
  const add = (piece, sep) => {
    if (!cur) { cur = piece; return; }
    if (len(cur + sep + piece) <= max) cur += sep + piece; else { posts.push(cur); cur = piece; }
  };
  for (const para of paras) {
    let first = true;
    for (const sent of para.match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)\s*/g).map((x) => x.trim()).filter(Boolean)) {
      const sep = first ? "\n\n" : " "; first = false;
      if (len(sent) <= max) { add(sent, sep); continue; }
      let s0 = sep;
      for (const w of sent.split(/\s+/)) { let word = w; while (len(word) > max) { add([...word].slice(0, max).join(""), s0); word = [...word].slice(max).join(""); s0 = " "; } add(word, s0); s0 = " "; }
    }
  }
  if (cur) posts.push(cur);
  return posts.map((p, i) => (numbering === "slash" ? `${p} ${i + 1}/${posts.length}` : numbering === "emoji" && i < posts.length - 1 ? `${p} 🧵` : p));
}

const VIEWS = {
  "unicode-character-inspector": (root) => {
    const el = html(`<div><label class="fld wide"><span>Text to inspect (up to 500 characters)</span><input id="t" value="${esc(store.get("in:uni", "Café ☕ 👩🏽‍💻 ‘quotes’ nbsp"))}"></label><p class="status" id="sum"></p><div class="scroll"><table class="grid uni"><thead><tr><th>Char</th><th>Code point</th><th>Name / type</th><th>Script</th><th>UTF-8</th><th>UTF-16</th><th>Escape</th></tr></thead><tbody id="b"></tbody></table></div></div>`);
    root.appendChild(el);
    const run = () => {
      const t = el.querySelector("#t").value; store.set("in:uni", t);
      const chars = [...t].slice(0, 500);
      el.querySelector("#sum").textContent = `${chars.length} code points · ${graphemes(t)} visible characters · ${t.length} UTF-16 units · ${utf8(t).length} UTF-8 bytes${chars.some((c) => /\p{Cf}| /u.test(c)) ? " · ⚠ contains invisible characters" : ""}`;
      el.querySelector("#b").innerHTML = chars.map((ch) => {
        const c = ch.codePointAt(0), hex = c.toString(16).toUpperCase().padStart(4, "0");
        const show = /\p{C}|\p{Z}/u.test(ch) ? `<small>${esc(NAMES[c] || "invisible")}</small>` : esc(ch);
        const u16 = [...ch].length ? Array.from({ length: ch.length }, (_, i) => ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join(" ") : "";
        return `<tr><td class="ch">${show}</td><td class="mono">U+${hex}</td><td>${esc(NAMES[c] ? NAMES[c] + " · " : "")}${esc(cat(ch))}</td><td>${script(ch)}</td><td class="mono">${[...utf8(ch)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ")}</td><td class="mono">${u16}</td><td class="mono">${c > 0xffff ? `\\u{${hex}}` : `\\u${hex}`}</td></tr>`;
      }).join("");
    };
    el.addEventListener("input", debounce(run, 80)); run();
  },
  "text-redactor": (root) => {
    const ctl = controls(root, [{ id: "email", label: "Emails", type: "checkbox", value: true }, { id: "phone", label: "Phone numbers", type: "checkbox", value: true }, { id: "card", label: "Card numbers", type: "checkbox", value: true }, { id: "ssn", label: "SSNs", type: "checkbox", value: true }, { id: "iban", label: "IBANs", type: "checkbox", value: true }, { id: "ip", label: "IP addresses", type: "checkbox" }, { id: "url", label: "URLs", type: "checkbox" }, { id: "words", label: "Also redact these words (comma-separated)", value: "Priya Sharma, Project Falcon" }, { id: "style", label: "Replace with", type: "select", value: "block", options: [["block", "█████"], ["label", "[EMAIL], [PHONE]…"], ["x", "xxxxx"]] }]);
    const io = ioPanes(root, { key: "redact", sample: "Hi team, please contact Priya Sharma at priya.sharma@example.com or +91 98765 43210.\nRefund card 4111 1111 1111 1111 for order #5521 (Project Falcon).\nServer 10.24.8.19 logged SSN 123-45-6789 and IBAN GB82 WEST 1234 5698 7654 32.\nDocs: https://intranet.example.com/falcon", outLabel: "Redacted text" });
    const run = () => {
      let s = io.input.value; const counts = {};
      const rep = (label, m) => { counts[label] = (counts[label] || 0) + 1; const st = ctl.val("style"); return st === "label" ? `[${label.toUpperCase()}]` : (st === "x" ? "x" : "█").repeat(Math.max(4, Math.min([...m].length, 12))); };
      const words = ctl.val("words").split(",").map((w) => w.trim()).filter(Boolean);
      if (words.length) s = s.replace(new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi"), (m) => rep("name", m));
      for (const k of ["email", "url", "iban", "card", "ssn", "ip", "phone"]) {
        if (!ctl.val(k)) continue;
        s = s.replace(RX[k], (m) => (k === "card" && !luhn(m) ? m : k === "phone" && (m.replace(/\D/g, "").length < 7 || /^\d{1,3}(\.\d{1,3}){3}$|^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(m.trim())) ? m : rep(k, m)));
      }
      io.output.value = s;
      io.stats.textContent = Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(" · ") || "Nothing found";
    };
    io.input.addEventListener("input", debounce(run, 100)); root.addEventListener("change", run); root.addEventListener("input", (e) => { if (e.target.id === "words") run(); }); run();
  },
  "duplicate-word-finder": (root) => {
    const io = ioPanes(root, { key: "dupw", sample: "The the report is ready. We we checked the numbers, and the report shows the the growth in the third quarter. The report report is final.", outLabel: "Findings" });
    const STOP = new Set("the a an and or of to in on for is are was were be it that this with as at by from".split(" "));
    const run = () => {
      const t = io.input.value;
      const doubles = [...t.matchAll(/\b(\p{L}[\p{L}'’]*)\s+(\1)\b/giu)].map((m) => `"${m[1]} ${m[2]}" at character ${m.index + 1}`);
      const freq = {}; for (const w of t.toLowerCase().match(/\p{L}[\p{L}'’]*/gu) || []) if (!STOP.has(w) && w.length > 2) freq[w] = (freq[w] || 0) + 1;
      const total = Object.values(freq).reduce((a, b) => a + b, 0) || 1;
      const over = Object.entries(freq).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 30);
      io.output.value = `Accidental doubles (${doubles.length}):\n${doubles.join("\n") || "  none"}\n\nMost repeated words (stop words skipped):\n${over.map(([w, n]) => `  ${String(n).padStart(3)}×  ${w}  (${((n / total) * 100).toFixed(1)}%)`).join("\n") || "  none"}`;
      io.stats.textContent = `${doubles.length} doubled word${doubles.length === 1 ? "" : "s"}`;
    };
    io.input.addEventListener("input", debounce(run, 100)); run();
  },
  "repeated-phrase-finder": (root) => {
    const ctl = controls(root, [{ id: "min", label: "Words per phrase (min)", type: "number", value: 3, min: 2, max: 10 }, { id: "max", label: "Max", type: "number", value: 6, min: 2, max: 12 }]);
    const io = ioPanes(root, { key: "phrase", sample: "At the end of the day, privacy matters. Our tools are fast, and at the end of the day users want tools that are fast and private. Tools that are fast win.", outLabel: "Repeated phrases" });
    const run = () => {
      const w = io.input.value.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || [];
      const found = new Map();
      for (let n = Math.min(ctl.val("max"), 12); n >= Math.max(2, ctl.val("min")); n--) for (let i = 0; i + n <= w.length; i++) { const p = w.slice(i, i + n).join(" "); found.set(p, (found.get(p) || 0) + 1); }
      let list = [...found].filter(([, c]) => c > 1).sort((a, b) => b[0].split(" ").length * b[1] - a[0].split(" ").length * a[1]);
      list = list.filter(([p, c]) => !list.some(([q, d]) => q !== p && q.includes(p) && d >= c)); // drop sub-phrases of longer repeats
      io.output.value = list.slice(0, 50).map(([p, c]) => `${c}×  ${p}`).join("\n");
      io.stats.textContent = `${list.length} repeated phrase${list.length === 1 ? "" : "s"}`;
    };
    io.input.addEventListener("input", debounce(run, 150)); root.addEventListener("change", run); run();
  },
  "social-character-counter": (root) => {
    const el = html(`<div><label class="fld wide"><span>Your post</span><textarea id="t" rows="7">${esc(store.get("in:social", POST))}</textarea></label><div id="o" class="scroll" aria-live="polite"></div></div>`);
    root.appendChild(el);
    const run = () => {
      const t = el.querySelector("#t").value; store.set("in:social", t);
      const g = graphemes(t), sms = smsInfo(t);
      el.querySelector("#o").innerHTML = `<div class="tiles"><div class="tile"><b>${g}</b><span>characters</span></div><div class="tile"><b>${(t.match(/\S+/g) || []).length}</b><span>words</span></div><div class="tile"><b>${(t.match(/#[\p{L}\p{N}_]+/gu) || []).length}</b><span>hashtags</span></div><div class="tile"><b>${(t.match(/\n/g) || []).length + (t ? 1 : 0)}</b><span>lines</span></div></div>
        <table class="grid"><thead><tr><th>Platform</th><th>Used</th><th>Limit</th><th>Left</th></tr></thead><tbody>${LIMITS.map(([name, lim, mode]) => {
          const used = mode === "weighted" ? xWeight(t) : mode === "sms" ? sms.len : g;
          const left = mode === "sms" ? `${sms.parts} SMS part${sms.parts > 1 ? "s" : ""} · ${sms.enc}` : lim - used;
          const bad = typeof left === "number" && left < 0;
          return `<tr><td>${name}</td><td class="mono">${used}</td><td class="mono">${lim.toLocaleString()}</td><td><span class="pill ${bad ? "bad" : typeof left === "number" && left < lim * 0.1 ? "warn" : "ok"}">${typeof left === "number" ? (bad ? `${-left} over` : `${left.toLocaleString()} left`) : left}</span></td></tr>`;
        }).join("")}</tbody></table>`;
    };
    el.addEventListener("input", debounce(run, 60)); run();
  },
  "thread-splitter": (root) => {
    const ctl = controls(root, [{ id: "lim", label: "Platform", type: "select", value: "280", options: [["280", "X / Twitter (280)"], ["500", "Threads / Mastodon (500)"], ["300", "Bluesky (300)"], ["3000", "LinkedIn (3000)"]] }, { id: "num", label: "Numbering", type: "select", value: "slash", options: [["slash", "1/5 at the end"], ["emoji", "🧵 on each"], ["none", "None"]] }]);
    const ta = html(`<label class="fld wide"><span>Long text</span><textarea id="t" rows="8">${esc(store.get("in:thread", "Most online tools upload your files to a server you know nothing about. That's a privacy problem when the file is a contract, a passport scan or a payslip.\n\nLOCALKIT takes a different approach: every tool runs inside your browser using modern web APIs like Web Crypto, Canvas and WebAssembly. Your files never leave your device, which also makes everything instant.\n\nIt even works offline once loaded. Today there are over 150 working tools, from JSON formatting to cron schedules, with PDF and image tools coming next. Try it and tell me which tool you want most."))}</textarea></label>`);
    root.appendChild(ta);
    const out = html(`<div><div class="pane-h"><b id="n"></b><button class="btn sm" id="cp">Copy all</button></div><div class="posts" id="p"></div></div>`);
    root.appendChild(out);
    let posts = [];
    const run = () => {
      const t = ta.querySelector("textarea").value; store.set("in:thread", t);
      posts = splitThread(t.trim(), +ctl.val("lim"), ctl.val("num"));
      out.querySelector("#n").textContent = `${posts.length} post${posts.length === 1 ? "" : "s"}`;
      out.querySelector("#p").innerHTML = posts.map((p, i) => `<div class="post">${esc(p)}<small><span>${graphemes(p)} / ${ctl.val("lim")}</span><button class="btn sm ghost" data-copy="${esc(p)}">Copy post ${i + 1}</button></small></div>`).join("");
    };
    out.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
    out.querySelector("#cp").onclick = () => copy(posts.join("\n\n---\n\n"));
    root.addEventListener("input", debounce(run, 100)); root.addEventListener("change", run); run();
  },
  "hashtag-formatter": (root) => {
    const ctl = controls(root, [{ id: "max", label: "Max hashtags", type: "number", value: 30, min: 1 }, { id: "sep", label: "Separate with", type: "select", value: " ", options: [[" ", "Spaces"], ["\n", "New lines"]] }]);
    const io = ioPanes(root, { key: "tags", sample: "privacy first, web dev, #OpenSource, javascript, web dev, café culture, AI tools", outLabel: "Hashtags" });
    const run = () => {
      const tags = [...new Map(io.input.value.split(/[,\n]+|(?=#)/).map((w) => w.trim()).filter(Boolean).map(camelTag).filter((t) => t.length > 1).map((t) => [t.toLowerCase(), t])).values()].slice(0, ctl.val("max"));
      io.output.value = tags.join(ctl.val("sep"));
      io.stats.textContent = `${tags.length} unique`;
    };
    io.input.addEventListener("input", debounce(run, 80)); root.addEventListener("change", run); run();
  },
  "line-break-formatter": (root) => {
    const ctl = controls(root, [{ id: "m", label: "Blank lines", type: "select", value: "braille", options: [["braille", "Invisible character (⠀) — keeps spacing on Instagram"], ["dot", "A single dot (.)"], ["zw", "Zero-width space"]] }]);
    const io = ioPanes(root, { key: "lb", sample: POST, outLabel: "Ready to paste" });
    const run = () => {
      const fill = { braille: "⠀", dot: ".", zw: "​" }[ctl.val("m")];
      io.output.value = io.input.value.replace(/[ \t]+$/gm, "").replace(/\n[ \t]*\n/g, `\n${fill}\n`);
      io.stats.textContent = "Blank lines preserved";
    };
    io.input.addEventListener("input", debounce(run, 80)); root.addEventListener("change", run); run();
  },
  "caption-formatter": (root) => {
    const ctl = controls(root, [{ id: "tags", label: "Hashtags", type: "select", value: "end", options: [["end", "Move to the end"], ["keep", "Leave in place"]] }, { id: "gap", label: "Spacer before hashtags", type: "select", value: "dots", options: [["dots", "⠀ lines"], ["none", "None"]] }, { id: "max", label: "Max hashtags (Instagram allows 30)", type: "number", value: 30 }]);
    const io = ioPanes(root, { key: "caption", sample: "New drop! 🌿 #summer   Fresh linen shirts are here #fashion\n\n\nShop the link in bio #ootd #summer #linen   \n\nTag a friend who needs one!", outLabel: "Instagram-ready caption" });
    const run = () => {
      let t = io.input.value;
      const tags = [...new Map((t.match(/#[\p{L}\p{N}_]+/gu) || []).map((x) => [x.toLowerCase(), x])).values()];
      if (ctl.val("tags") === "end") t = t.replace(/[ \t]*#[\p{L}\p{N}_]+/gu, "");
      t = t.replace(/[ \t]+/g, " ").replace(/ +$/gm, "").replace(/\n{3,}/g, "\n\n").trim().replace(/\n\n/g, "\n⠀\n");
      const keep = tags.slice(0, ctl.val("max"));
      if (ctl.val("tags") === "end" && keep.length) t += (ctl.val("gap") === "dots" ? "\n⠀\n⠀\n" : "\n\n") + keep.join(" ");
      io.output.value = t;
      io.stats.textContent = `${graphemes(t)} / 2,200 · ${keep.length} hashtag${keep.length === 1 ? "" : "s"}${tags.length > keep.length ? ` (${tags.length - keep.length} dropped)` : ""}`;
    };
    io.input.addEventListener("input", debounce(run, 80)); root.addEventListener("change", run); run();
  },
};
export const IMPLEMENTED = Object.keys(VIEWS);
export default function mount(root, { tool }) { VIEWS[tool.id](root); }
