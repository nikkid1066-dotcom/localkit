// AI-style text tools. When the browser has on-device AI (Chrome's built-in Summarizer, Translator, Language Detector,
// Proofreader, Rewriter and Prompt APIs), the text is handled by that local model: nothing is uploaded. Otherwise each
// tool falls back to the offline helpers in js/lib/text-nlp.js, which work in every browser.
import { html, esc, copy, download, store, tiles, toast } from "../ui.js";
import { summarize, keywords, topWords, fixGrammar, rewrite, guessLanguage, langName, aiSignals, sentences, wordsOf } from "../lib/text-nlp.js";

export const IMPLEMENTED = ["text-summarizer", "text-translator", "grammar-fixer", "paraphrasing-tool", "tone-changer", "language-detector", "ai-text-detector", "keyword-extractor", "on-device-ai-chat"];

const PROSE = `Remote work has changed how many teams operate. Before 2020, most companies expected people in the office five days a week. Today, a large share of knowledge workers split their time between home and the office. Supporters say remote work saves commuting time, lets people live where they want and widens the pool of candidates a company can hire. Critics worry that it weakens team culture, makes mentoring harder for junior staff and blurs the line between work and rest. Research so far is mixed: some studies find productivity rises for focused tasks, while others find that collaboration and new ideas suffer when people rarely meet. Many firms have settled on a hybrid model, with set office days for meetings and teamwork and home days for deep work. The key, most managers now agree, is to be deliberate about which work happens where.`;
const SAMPLES = {
  "grammar-fixer": "i think their is alot of reasons why this dont work. We should of tested it more then we did,and the the results was definately wrong . an user said it was a honest mistake.",
  "tone-changer": "Hey guys, we gotta push the launch to next week cause the app is pretty buggy. Thanks for being patient, we'll get it sorted real soon!",
  "language-detector": "La vida es como una bicicleta: para mantener el equilibrio hay que seguir adelante.",
  "ai-text-detector": `In today's fast-paced digital world, it is important to note that effective communication plays a crucial role in fostering collaboration. Moreover, organizations that leverage robust tools can seamlessly navigate the complexities of remote work. Furthermore, a holistic approach to team building is paramount. By embracing transparency, empathy, and accountability, leaders can unlock the full potential of their teams. In conclusion, communication is not only a skill but also a testament to a company's commitment to its people. Ultimately, the journey toward better collaboration is a multifaceted endeavor that requires meticulous planning and continuous improvement.`,
  "on-device-ai-chat": "Give me three quick ideas for a healthy breakfast.",
};

// ---------- on-device AI (Chrome built-in AI) ----------
async function availability(name, opts) {
  const G = globalThis[name]; if (!G?.availability) return "unavailable";
  try { return await G.availability(opts); } catch { return "unavailable"; }
}
const monitor = (onP) => (m) => m.addEventListener("downloadprogress", (e) => onP(Math.round((e.loaded ?? 0) * 100)));
const cache = new Map();
async function model(name, opts, onP) {
  const key = name + JSON.stringify(opts); if (cache.has(key)) return cache.get(key);
  const p = globalThis[name].create({ ...opts, monitor: monitor(onP) }); cache.set(key, p);
  try { return await p; } catch (e) { cache.delete(key); throw e; }
}
const LM_OPTS = { expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] };
async function prompt(system, text, onP) {
  const lm = await model("LanguageModel", { initialPrompts: [{ role: "system", content: system }], ...LM_OPTS }, onP);
  const s = await lm.clone(); try { return (await s.prompt(text)).trim(); } finally { s.destroy?.(); }
}

const LANGS = [["en", "English"], ["hi", "Hindi"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["it", "Italian"], ["pt", "Portuguese"], ["nl", "Dutch"], ["ru", "Russian"], ["uk", "Ukrainian"], ["pl", "Polish"], ["tr", "Turkish"], ["ar", "Arabic"], ["he", "Hebrew"], ["fa", "Persian"], ["ur", "Urdu"], ["bn", "Bengali"], ["ta", "Tamil"], ["te", "Telugu"], ["mr", "Marathi"], ["gu", "Gujarati"], ["kn", "Kannada"], ["ml", "Malayalam"], ["pa", "Punjabi"], ["zh", "Chinese (Simplified)"], ["zh-Hant", "Chinese (Traditional)"], ["ja", "Japanese"], ["ko", "Korean"], ["vi", "Vietnamese"], ["th", "Thai"], ["id", "Indonesian"], ["ms", "Malay"], ["fil", "Filipino"], ["sv", "Swedish"], ["da", "Danish"], ["no", "Norwegian"], ["fi", "Finnish"], ["cs", "Czech"], ["el", "Greek"], ["ro", "Romanian"], ["hu", "Hungarian"], ["bg", "Bulgarian"], ["hr", "Croatian"], ["sw", "Swahili"]];
const opt = (pairs, val) => pairs.map(([v, l]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(l)}</option>`).join("");
const sel = (id, label, pairs, val) => `<label class="fld"><span>${label}</span><select id="${id}">${opt(pairs, val)}</select></label>`;

// ---------- per-tool definitions ----------
const DEFS = {
  "text-summarizer": {
    api: "Summarizer",
    ctrls: () => sel("type", "Style", [["key-points", "Key points (bullets)"], ["tldr", "TL;DR paragraph"], ["teaser", "Teaser"], ["headline", "Headline"]], "key-points") + sel("len", "Length", [["short", "Short"], ["medium", "Medium"], ["long", "Long"]], "medium"),
    async ai(text, v, onP) { const s = await model("Summarizer", { type: v("type"), length: v("len"), format: "plain-text", expectedInputLanguages: ["en"], outputLanguage: "en" }, onP); return s.summarize(text); },
    basic(text, v) {
      const n = { short: 0.18, medium: 0.3, long: 0.45 }[v("len")], pick = summarize(text, { ratio: n, max: v("type") === "headline" ? 1 : v("type") === "teaser" ? 2 : 0 });
      if (v("type") === "headline") { const h = pick[0] || ""; return h.length > 110 ? h.slice(0, 107).replace(/\s+\S*$/, "") + "…" : h; }
      return v("type") === "key-points" ? pick.map((s) => "• " + s).join("\n") : pick.join(" ");
    },
    stat(i, o) { const a = wordsOf(i).length, b = wordsOf(o).length; return `${a} → ${b} words (${a ? Math.round((b / a) * 100) : 0}%)`; },
  },
  "text-translator": {
    api: "Translator", needsAi: true,
    ctrls: () => sel("from", "From", [["auto", "Detect language"], ...LANGS], "auto") + sel("to", "To", LANGS, (navigator.language || "en").startsWith("en") ? "hi" : "en"),
    async ai(text, v, onP) {
      let from = v("from");
      if (from === "auto") { if (!(await usable("LanguageDetector"))) from = guessLanguage(text)[0]?.code || "en"; else { const d = await model("LanguageDetector", {}, onP); from = (await d.detect(text))[0]?.detectedLanguage || "en"; } }
      if (from === v("to")) return text;
      const ok = await availability("Translator", { sourceLanguage: from, targetLanguage: v("to") });
      if (ok === "unavailable") throw new Error(`This browser has no on-device model for ${langName(from)} → ${langName(v("to"))}.`);
      const t = await model("Translator", { sourceLanguage: from, targetLanguage: v("to") }, onP); return t.translate(text);
    },
    basic() { return ""; },
    none: "Translation runs on the AI model built into Chrome (version 138 or newer, on Windows, Mac, Linux or ChromeOS), so your text never leaves this device. This browser doesn't offer it. Open LOCALKIT in desktop Chrome to translate.",
  },
  "grammar-fixer": {
    api: "Proofreader", lm: true,
    ctrls: () => `<label class="fld chk"><input type="checkbox" id="sp" checked><span>Fix spelling</span></label>`,
    async ai(text, v, onP) {
      if (await usable("Proofreader")) { const p = await model("Proofreader", { expectedInputLanguages: ["en"] }, onP); const r = await p.proofread(text); return r.correctedInput ?? r.correction ?? text; }
      return prompt("You are a proofreader. Correct grammar, spelling and punctuation in the user's text. Keep the meaning, wording and tone; change as little as possible. Reply with the corrected text only.", text, onP);
    },
    basic(text, v, out) { const r = fixGrammar(text, { spelling: v("sp") }); out.fixes = r.fixes; return r.text; },
    extra(o) {
      if (!o.fixes) return "";
      if (!o.fixes.length) return `<p class="status ok">✓ No problems found by the offline checker.</p>`;
      return `<h3 class="ai-h">${o.fixes.length} fix${o.fixes.length > 1 ? "es" : ""}</h3><table class="kv">${o.fixes.slice(0, 200).map((f) => `<tr><th>${esc(f.why)}</th><td><s>${esc(f.from || "·")}</s> → <b>${esc(f.to || "(removed)")}</b></td></tr>`).join("")}</table>`;
    },
  },
  "paraphrasing-tool": {
    api: "Rewriter", lm: true,
    ctrls: () => sel("mode", "Mode", [["standard", "Standard"], ["fluent", "Fluent"], ["formal", "Formal"], ["casual", "Casual"], ["natural", "Natural (sounds human)"], ["shorter", "Shorter"]], "standard") + `<label class="fld"><span>Word changes (basic mode)</span><input type="range" id="str" min="10" max="100" value="55"></label>`,
    async ai(text, v, onP) {
      const m = v("mode");
      if (await usable("Rewriter")) { const r = await model("Rewriter", { tone: m === "formal" ? "more-formal" : m === "casual" || m === "natural" ? "more-casual" : "as-is", length: m === "shorter" ? "shorter" : "as-is", format: "plain-text", expectedInputLanguages: ["en"], outputLanguage: "en" }, onP); return r.rewrite(text, { context: "Paraphrase this text in new words, keeping the meaning." }); }
      const style = { standard: "Use different words and sentence structure", fluent: "Make it read smoothly and clearly", formal: "Use a formal, professional tone", casual: "Use a relaxed, conversational tone", natural: "Make it sound like a real person wrote it: varied sentence lengths, plain everyday words, contractions, no buzzwords or filler", shorter: "Make it noticeably shorter" }[m];
      return prompt(`You paraphrase text. ${style}. Keep the original meaning and facts. Reply with the rewritten text only.`, text, onP);
    },
    basic(text, v) { return rewrite(text, { mode: v("mode"), strength: v("str") / 100, seed: Date.now() & 0xffff }); },
    again: "Rewrite again",
  },
  "tone-changer": {
    api: "Rewriter", lm: true,
    ctrls: () => sel("tone", "Change the tone to", [["formal", "Formal / professional"], ["casual", "Casual / friendly"], ["natural", "Natural (plain, human)"], ["shorter", "Shorter and direct"]], "formal"),
    async ai(text, v, onP) {
      const t = v("tone");
      if (await usable("Rewriter")) { const r = await model("Rewriter", { tone: t === "formal" ? "more-formal" : t === "shorter" ? "as-is" : "more-casual", length: t === "shorter" ? "shorter" : "as-is", format: "plain-text", expectedInputLanguages: ["en"], outputLanguage: "en" }, onP); return r.rewrite(text); }
      return prompt(`Rewrite the user's text in a ${{ formal: "formal, professional", casual: "casual, friendly", natural: "natural, plain and human (varied sentences, everyday words, contractions, no buzzwords)", shorter: "short and direct" }[t]} tone. Keep the meaning. Reply with the rewritten text only.`, text, onP);
    },
    basic(text, v) { return rewrite(text, { mode: v("tone"), strength: 0.15, seed: 7 }); },
  },
  "language-detector": {
    api: "LanguageDetector", out: false,
    ctrls: () => "",
    async ai(text, v, onP, o) { const d = await model("LanguageDetector", {}, onP); o.list = (await d.detect(text)).slice(0, 5).map((r) => ({ code: r.detectedLanguage, name: langName(r.detectedLanguage), score: r.confidence })); return o.list[0] ? `${o.list[0].name} (${o.list[0].code})` : "Unknown"; },
    basic(text, v, o) { o.list = guessLanguage(text).slice(0, 5); return o.list[0] ? `${o.list[0].name} (${o.list[0].code})` : "Not enough text to tell"; },
    extra(o) { return o.list?.length ? `<table class="kv">${o.list.map((r) => `<tr><th>${esc(r.name)} <span class="muted">${esc(r.code)}</span></th><td><div class="ai-meter"><i style="width:${Math.round(r.score * 100)}%"></i></div></td><td>${Math.round(r.score * 100)}%</td></tr>`).join("")}</table>` : ""; },
  },
  "ai-text-detector": {
    api: null, out: false,
    ctrls: () => "",
    basic(text, v, o) { const r = aiSignals(text); if (r.error) throw new Error(r.error); o.r = r; return `${r.score}% AI-like signals`; },
    extra(o) {
      const r = o.r; if (!r) return ""; const lvl = r.score >= 65 ? ["High", "bad"] : r.score >= 40 ? ["Mixed", "warn"] : ["Low", "ok"];
      return `<div class="ai-gauge ${lvl[1]}"><b>${r.score}%</b><span>${lvl[0]} AI-like signals · ${r.words} words, ${r.sentences} sentences</span><div class="ai-meter big"><i style="width:${r.score}%"></i></div></div>
      <table class="kv">${r.signals.map(([n, x, d]) => `<tr><th>${esc(n)}</th><td><div class="ai-meter"><i style="width:${Math.round(x * 100)}%"></i></div></td><td class="muted">${esc(d)}</td></tr>`).join("")}</table>
      ${r.phrases.length ? `<p><b>Phrases often overused by AI:</b> ${r.phrases.slice(0, 30).map(([p, n]) => `<code>${esc(p)}</code>${n > 1 ? "×" + n : ""}`).join(" ")}</p>` : ""}
      <p class="muted">This is a pattern check, not proof. No tool can reliably tell AI text from human text: careful writers can score high and edited AI text can score low. Never use a score like this alone to accuse anyone.</p>`;
    },
  },
  "keyword-extractor": {
    api: null, out: true,
    ctrls: () => sel("n", "How many", [["10", "10"], ["20", "20"], ["40", "40"]], "20"),
    basic(text, v, o) { o.k = keywords(text, +v("n")); o.w = topWords(text, +v("n")); return o.k.map((x) => x.k).join(", "); },
    extra(o) { return o.k ? `<div class="ai-cols"><div><h3 class="ai-h">Key phrases</h3><table class="kv">${o.k.map((x) => `<tr><th>${esc(x.k)}</th><td>${x.sc.toFixed(1)}</td></tr>`).join("")}</table></div><div><h3 class="ai-h">Most used words</h3><table class="kv">${o.w.map(([w, n]) => `<tr><th>${esc(w)}</th><td>${n}</td></tr>`).join("")}</table></div></div>` : ""; },
  },
  "on-device-ai-chat": {
    api: "LanguageModel", needsAi: true, chat: true,
    ctrls: () => "",
    async ai(text, v, onP, o, st) {
      st.session ??= await model("LanguageModel", { initialPrompts: [{ role: "system", content: "You are a helpful, concise assistant running on the user's own device." }], ...LM_OPTS }, onP).then((m) => m.clone());
      return (await st.session.prompt(text)).trim();
    },
    basic() { return ""; },
    none: "Chat runs on Gemini Nano, the small AI model built into desktop Chrome (version 148 or newer, with about 22 GB of free disk space). Your messages never leave this device. This browser doesn't offer it yet.",
  },
};
const usable = async (name) => { const a = await availability(name, name === "Proofreader" ? { expectedInputLanguages: ["en"] } : name === "LanguageModel" ? LM_OPTS : undefined); return a !== "unavailable"; };

export default function mount(root, { tool }) {
  const D = DEFS[tool.id], key = "ai:" + tool.id, st = {};
  const sample = SAMPLES[tool.id] ?? PROSE;
  const el = html(`<div class="aiw">
    <div class="ctrls">${D.ctrls()}${D.api || D.lm ? `<label class="fld"><span>Engine</span><select id="eng"><option value="auto">On-device AI when available</option><option value="basic">Basic (offline rules)</option></select></label>` : ""}</div>
    <p class="ai-eng muted" id="engst"></p>
    <div class="io ${D.out === false ? "one" : ""}">
      <div class="pane"><div class="pane-h"><label for="in">${D.chat ? "Your message" : "Your text"}</label><span class="pane-a"><button class="btn ghost sm" data-a="sample">Sample</button><button class="btn ghost sm" data-a="clear">Clear</button></span></div>
        <textarea id="in" spellcheck="true" placeholder="Type or paste text…"></textarea></div>
      ${D.out === false ? "" : `<div class="pane"><div class="pane-h"><label for="out">${D.chat ? "Reply" : "Result"}</label><span class="pane-a"><span class="stats"></span><button class="btn sm" data-a="copy">Copy</button><button class="btn ghost sm" data-a="dl">Download</button></span></div><textarea id="out" readonly></textarea></div>`}
    </div>
    <div class="bar"><button class="btn primary" id="go">${D.chat ? "Send" : D.again ? "Rewrite" : "Run"}</button>${D.again ? `<button class="btn" id="again">${D.again}</button>` : ""}<span class="status" role="status" id="st"></span></div>
    ${D.out === false ? `<div class="c-head"><div id="out" class="c-main"></div></div>` : ""}
    ${D.chat ? `<div class="ai-chat" id="log"></div>` : ""}
    <div id="extra"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), inp = $("#in"), out = $("#out"), status = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };
  inp.value = store.get("in:" + key, sample);
  const v = (id) => { const i = el.querySelector("#" + id); return !i ? undefined : i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value; };
  const setOut = (t) => { if (out.tagName === "TEXTAREA") out.value = t; else out.textContent = t; };
  let avail = "unavailable", busy = false;
  const engLabel = () => {
    const basic = v("eng") === "basic" || !D.api && !D.lm;
    $("#engst").textContent = D.api === null ? "Runs offline in your browser. Nothing is uploaded." : basic ? "Basic mode: offline rules in your browser. Nothing is uploaded."
      : avail === "available" ? "Using the AI model built into your browser. Nothing is uploaded." : avail === "downloadable" || avail === "downloading" ? "Your browser can download its built-in AI model (one time). Press Run to start; until then basic mode is used." : D.needsAi ? "" : "This browser has no built-in AI, so basic offline mode is used. Nothing is uploaded.";
  };
  (async () => {
    if (D.api || D.lm) { avail = D.api ? await availability(D.api, D.api === "Translator" ? { sourceLanguage: "en", targetLanguage: "es" } : D.api === "Proofreader" ? { expectedInputLanguages: ["en"] } : D.api === "LanguageModel" ? LM_OPTS : undefined) : "unavailable"; if (avail === "unavailable" && D.lm) avail = await availability("LanguageModel", LM_OPTS); }
    engLabel(); run(false);
  })();
  el.querySelector("#eng")?.addEventListener("change", () => { engLabel(); run(true); });

  async function run(user) {
    const text = inp.value.trim(); $("#extra").innerHTML = "";
    if (!text) { setOut(""); status(""); return; }
    const o = {}, onP = (p) => status(`Downloading the on-device model… ${p}%`);
    const useAi = (D.api || D.lm) && v("eng") !== "basic" && (avail === "available" || (user && (avail === "downloadable" || avail === "downloading")));
    if (D.needsAi && !useAi) { setOut(avail === "unavailable" ? D.none : "Press " + $("#go").textContent + " to download the on-device model (one time)."); status(""); return; }
    if (busy) return; busy = true;
    try {
      status(useAi ? "Working on this device…" : "");
      const t0 = performance.now();
      const res = useAi ? await D.ai(text, v, onP, o, st) : D.basic(text, v, o);
      if (useAi) { avail = "available"; engLabel(); }
      if (D.chat) { $("#log").insertAdjacentHTML("beforeend", `<div class="ai-msg me">${esc(text)}</div><div class="ai-msg">${esc(res)}</div>`); inp.value = ""; }
      setOut(res); el.querySelector(".stats") && (el.querySelector(".stats").textContent = D.stat ? D.stat(text, res) : `${wordsOf(res).length} words`);
      $("#extra").innerHTML = D.extra ? D.extra(o) : "";
      status(useAi ? `Done in ${((performance.now() - t0) / 1000).toFixed(1)} s on this device` : "", useAi ? "ok" : "");
    } catch (e) { status("✗ " + (e.message || e), "bad"); if (useAi && D.basic && !D.needsAi) { try { setOut(D.basic(text, v, o)); $("#extra").innerHTML = D.extra ? D.extra(o) : ""; status("On-device AI failed, so basic mode was used: " + (e.message || e), ""); } catch {} } }
    finally { busy = false; }
  }
  $("#go").onclick = () => run(true);
  $("#again")?.addEventListener("click", () => run(true));
  let t; inp.addEventListener("input", () => { store.set("in:" + key, inp.value.slice(0, 100000)); if (D.chat || D.needsAi) return; clearTimeout(t); t = setTimeout(() => { if (avail !== "available" || v("eng") === "basic") run(false); }, 400); });
  if (D.chat) inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); run(true); } });
  el.querySelector(".ctrls").addEventListener("change", (e) => { if (e.target.id !== "eng") run(avail === "available"); });
  el.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
    if (a === "copy") copy(out.value ?? out.textContent);
    if (a === "dl") download(out.value ?? out.textContent, tool.id + ".txt");
    if (a === "clear") { inp.value = ""; inp.focus(); run(false); }
    if (a === "sample") { inp.value = sample; run(false); }
  });
}
