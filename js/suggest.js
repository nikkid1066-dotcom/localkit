// Homepage "drop or paste anything" zone: detects what you gave it (on this device) and suggests matching tools.
import { esc } from "./ui.js";
import { t } from "./i18n.js";

// what to search for, per detected kind
const RULES = {
  pdf: ["pdf"], png: ["png", "image"], jpg: ["jpg", "image"], gif: ["gif"], webp: ["webp", "image"], svg: ["svg"], heic: ["heic", "image"], avif: ["avif", "image"], bmp: ["bmp", "image"], ico: ["favicon", "ico"], tiff: ["tiff", "image"],
  mp4: ["video"], mov: ["video"], webm: ["video", "webm"], "3gp": ["video"], mkv: ["video"], avi: ["video"],
  mp3: ["audio", "mp3"], wav: ["audio", "wav"], m4a: ["audio"], ogg: ["audio"], flac: ["audio"],
  zip: ["zip", "archive"], gz: ["gzip", "archive"], tar: ["tar", "archive"], docx: ["docx", "word"], xlsx: ["excel", "xlsx"], csv: ["csv"], tsv: ["tsv", "csv"],
  json: ["json"], xml: ["xml"], html: ["html"], md: ["markdown"], yaml: ["yaml"], sql: ["sql"], css: ["css"], js: ["javascript"],
  pem: ["pem", "key", "certificate"], pub: ["ssh"], vcf: ["vcard", "contact"], ics: ["calendar", "ics"],
  url: ["url"], jwt: ["jwt"], base64: ["base64"], color: ["color"], text: ["text", "word", "case"],
};
const FAMILY = { image: ["image"], video: ["video"], audio: ["audio"], archive: ["archive"], text: ["text"] };

function guessText(s) {
  const t = s.trim();
  if (!t) return null;
  if (/^[{[]/.test(t)) { try { JSON.parse(t); return ["json", "JSON"]; } catch {} }
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(t)) return ["jwt", "JSON Web Token"];
  if (/^https?:\/\/\S+$/i.test(t)) return ["url", "Web address"];
  if (/^(#[0-9a-f]{3,8}|rgba?\(.+\)|hsla?\(.+\))$/i.test(t)) return ["color", "Color value"];
  if (/^<(!doctype|html|div|p|body|head)[\s>]/i.test(t)) return ["html", "HTML"];
  if (/^<\?xml|^<[a-z][\w:-]*[\s>]/i.test(t) && /<\/[a-z]/i.test(t)) return ["xml", "XML"];
  if (/^-----BEGIN /.test(t)) return ["pem", "PEM key or certificate"];
  if (/^(select|insert|update|delete|create|with)\s/i.test(t)) return ["sql", "SQL"];
  const lines = t.split("\n");
  if (lines.length > 1 && lines[0].includes(",") && lines.slice(0, 5).every((l) => l.split(",").length === lines[0].split(",").length)) return ["csv", "CSV table"];
  if (/^[\w-]+:\s/m.test(t) && lines.length > 1 && !/[{};]/.test(t)) return ["yaml", "YAML"];
  if (/^(#{1,6} |[-*] |\d+\. )/m.test(t) && /\n/.test(t)) return ["md", "Markdown"];
  if (t.length >= 16 && /^[A-Za-z0-9+/]+={0,2}$/.test(t) && t.length % 4 === 0) return ["base64", "Base64"];
  return ["text", "Plain text"];
}

export function suggestHTML() {
  return `<section class="sg" aria-labelledby="sg-h">
    <label class="sg-drop" tabindex="0">
      <input type="file" id="sg-file" hidden />
      <span class="sg-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
      <span><b id="sg-h">${t("dropTitle")}</b><small>${t("dropSub")}</small></span>
      <span class="sg-btn">${t("chooseFile")}</span>
    </label>
    <div id="sg-out" aria-live="polite"></div>
  </section>`;
}

export function mountSuggest(root, { search, grid }) {
  const box = root.querySelector(".sg");
  if (!box) return () => {};
  const drop = box.querySelector(".sg-drop"), out = box.querySelector("#sg-out"), file = box.querySelector("#sg-file");

  const show = (kind, label, name) => {
    const qs = RULES[kind] || ["file"];
    const seen = new Set(), list = [];
    for (const q of qs) for (const t of search(q)) if (!seen.has(t.id)) { seen.add(t.id); list.push(t); }
    out.innerHTML = `<div class="sec-h sg-h"><h2>Tools for ${esc(name ? `“${name}”` : "what you pasted")} <span class="pill">${esc(label)}</span></h2><button class="chip" id="sg-clear" type="button">Clear</button></div>
      ${grid(list.slice(0, 12), "No direct match. Try the search box above.")}
      ${name ? `<p class="sg-note">Open a tool, then drop the file there. LOCALKIT never stores it.</p>` : ""}`;
    out.querySelector("#sg-clear").onclick = () => { out.innerHTML = ""; };
    out.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const onFile = async (f) => {
    if (!f) return;
    const { detect, extOf } = await import("./lib/filesig.js");
    const head = new Uint8Array(await f.slice(0, 8192).arrayBuffer());
    const d = detect(head, f.name);
    let kind = d?.ext || extOf(f.name);
    if (!RULES[kind]) kind = Object.keys(FAMILY).find((k) => d?.family === k) ? FAMILY[d.family][0] === "image" ? "png" : d.family === "video" ? "mp4" : d.family === "audio" ? "mp3" : "text" : kind;
    show(kind, d?.label || (kind ? kind.toUpperCase() + " file" : "Unknown file"), f.name);
  };

  file.addEventListener("change", () => onFile(file.files[0]));
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
  const over = (e) => { e.preventDefault(); drop.classList.add("on"); };
  const leave = () => drop.classList.remove("on");
  drop.addEventListener("dragover", over);
  drop.addEventListener("dragleave", leave);
  drop.addEventListener("drop", (e) => { e.preventDefault(); leave(); onFile(e.dataTransfer.files[0]); });

  // paste anywhere on the homepage (but not into a text field)
  const paste = (e) => {
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
    const f = e.clipboardData?.files?.[0];
    if (f) { e.preventDefault(); return onFile(f); }
    const g = guessText(e.clipboardData?.getData("text") || "");
    if (g) { e.preventDefault(); show(g[0], g[1], ""); }
  };
  document.addEventListener("paste", paste);
  return () => document.removeEventListener("paste", paste);
}
