// Markdown tools: editor with live preview, preview of a file, Markdown ⇄ HTML, TOC, link extractor, formatter.
// marked renders, DOMPurify sanitizes every preview, turndown converts HTML back to Markdown.
import { html, esc, copy, store, debounce, dropzone, ioPanes, download, controls, vendorImport } from "../ui.js";

let libs;
async function load() {
  if (!libs) {
    const [{ marked }, { default: DOMPurify }] = await Promise.all([vendorImport("marked.esm.js"), vendorImport("purify.es.mjs")]);
    marked.setOptions({ gfm: true, breaks: false });
    libs = { marked, DOMPurify };
  }
  return libs;
}
const render = async (md) => { const { marked, DOMPurify } = await load(); return DOMPurify.sanitize(marked.parse(md), { USE_PROFILES: { html: true } }); };

export const SAMPLE = `# LOCALKIT notes

Private tools that run **entirely in your browser**. See [the README](https://example.com/readme) or the [roadmap](#roadmap).

## Features

- No uploads, ever
- Works *offline* after the first visit
- 546 tools in 12 categories

### Code

\`\`\`js
const hash = await crypto.subtle.digest("SHA-256", data);
\`\`\`

## Roadmap

| Phase | Category | Status |
|------:|----------|--------|
| 1 | Developer | Done |
| 2 | PDF | Next |

> Tip: press / to search any tool.

[ref-link]: https://example.com/reference
`;

// GitHub-style heading anchors
export function slugGH(text, seen) {
  let s = text.toLowerCase().trim().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
  const n = seen.get(s) || 0; seen.set(s, n + 1);
  return n ? `${s}-${n}` : s;
}
function headings(md) {
  const out = []; let fence = false;
  for (const line of md.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (m) out.push([m[1].length, m[2].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "")]);
  }
  return out;
}
function formatMd(md, bullet) {
  let fence = false;
  const lines = md.replace(/\r\n?/g, "\n").split("\n").map((l) => {
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return l.trimEnd(); }
    if (fence) return l;
    let x = l.replace(/\s+$/, "");
    x = x.replace(/^(#{1,6})([^#\s])/, "$1 $2").replace(/^(#{1,6}\s+.*?)\s+#+$/, "$1"); // "##Title" → "## Title", drop closing #s
    x = x.replace(/^(\s*)[*+-]\s+/, `$1${bullet} `);
    x = x.replace(/^(\s*)(\d+)[.)]\s+/, "$1$2. ");
    return x;
  });
  const out = [];
  lines.forEach((l, i) => {
    const isH = /^#{1,6}\s/.test(l);
    if (isH && out.length && out[out.length - 1] !== "") out.push("");
    out.push(l);
    if (isH && lines[i + 1] !== undefined && lines[i + 1] !== "") out.push("");
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const VIEWS = {
  "markdown-editor": async (root) => {
    const el = html(`<div class="io"><div class="pane"><div class="pane-h"><label for="md">Markdown</label><span class="pane-a"><button class="btn ghost sm" id="smp">Sample</button><button class="btn sm" id="dl">Save .md</button></span></div><textarea id="md" spellcheck="true">${esc(store.get("in:md", SAMPLE))}</textarea></div>
      <div class="pane"><div class="pane-h"><b>Preview</b><span class="pane-a"><span class="stats" id="st"></span><button class="btn sm" id="cp">Copy HTML</button></span></div><div class="md-preview" id="pv"></div></div></div>`);
    root.appendChild(el);
    const $ = (q) => el.querySelector(q);
    let out = "";
    const run = async () => { const md = $("#md").value; store.set("in:md", md); out = await render(md); $("#pv").innerHTML = out; $("#st").textContent = `${(md.match(/\S+/g) || []).length} words`; };
    $("#md").addEventListener("input", debounce(run, 120));
    $("#smp").onclick = () => { $("#md").value = SAMPLE; run(); };
    $("#cp").onclick = () => copy(out);
    $("#dl").onclick = () => download($("#md").value, "notes.md", "text/markdown");
    await run();
  },
  "markdown-preview": async (root) => {
    const pv = html(`<div class="md-preview" style="max-height:none"></div>`);
    dropzone(root, { accept: ".md,.markdown,.txt,text/markdown,text/plain", label: "Drop a Markdown file to preview it", onFiles: async (fl) => { pv.innerHTML = await render(await fl[0].text()); } });
    root.appendChild(pv);
    pv.innerHTML = await render(SAMPLE);
  },
  "markdown-to-html": async (root) => {
    const io = ioPanes(root, { sample: SAMPLE, key: "md2html", outLabel: "Sanitized HTML" });
    const run = async () => { io.output.value = (await render(io.input.value)).trim(); io.stats.textContent = "Scripts and event handlers removed"; };
    io.input.addEventListener("input", debounce(run, 120)); await run();
  },
  "html-to-markdown": async (root) => {
    const io = ioPanes(root, { sample: `<h2>Release notes</h2><p>LOCALKIT now has <strong>115 tools</strong>. Read the <a href="https://example.com/blog">blog post</a>.</p><ul><li>YAML &amp; SQL formatters</li><li>cURL converter</li></ul><pre><code>npm run build</code></pre><script>alert('removed')</script>`, key: "html2md", outLabel: "Markdown" });
    const [{ default: Turndown }, { DOMPurify }] = await Promise.all([vendorImport("turndown.es.js"), load()]);
    const td = new Turndown({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-", emDelimiter: "*" });
    const run = () => { io.output.value = td.turndown(DOMPurify.sanitize(io.input.value)).replace(/^(\s*)([-*]|\d+\.) {2,}/gm, "$1$2 "); io.stats.textContent = "Sanitized before converting"; };
    io.input.addEventListener("input", debounce(run, 120)); run();
  },
  "markdown-toc-generator": (root) => {
    const ctl = controls(root, [{ id: "min", label: "From level", type: "select", value: "2", options: [["1", "H1"], ["2", "H2"], ["3", "H3"]] }, { id: "max", label: "To level", type: "select", value: "4", options: [["2", "H2"], ["3", "H3"], ["4", "H4"], ["6", "H6"]] }, { id: "num", label: "Numbered", type: "checkbox" }]);
    const io = ioPanes(root, { sample: SAMPLE, key: "toc", outLabel: "Table of contents" });
    const run = () => {
      const seen = new Map(), min = +ctl.val("min"), max = +ctl.val("max"), counters = [];
      const hs = headings(io.input.value);
      io.output.value = hs.map(([lvl, t]) => {
        const anchor = slugGH(t, seen);
        if (lvl < min || lvl > max) return null;
        const d = lvl - min; counters[d] = (counters[d] || 0) + 1; counters.length = d + 1;
        return `${"  ".repeat(d)}${ctl.val("num") ? counters[d] + "." : "-"} [${t}](#${anchor})`;
      }).filter(Boolean).join("\n");
      io.stats.textContent = `${hs.length} headings`;
    };
    io.input.addEventListener("input", debounce(run, 100)); root.addEventListener("change", run); run();
  },
  "markdown-link-extractor": (root) => {
    const io = ioPanes(root, { sample: SAMPLE, key: "mdlinks", outLabel: "Links (type · text · URL)" });
    const run = () => {
      const md = io.input.value.replace(/```[\s\S]*?```/g, "");
      const rows = [];
      for (const m of md.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"([^"]*)")?\s*\)/g)) rows.push([m[1] ? "image" : "link", m[2], m[3]]);
      for (const m of md.matchAll(/^\s*\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+"[^"]*")?\s*$/gm)) rows.push(["reference", m[1], m[2]]);
      for (const m of md.matchAll(/<(https?:\/\/[^>\s]+)>/g)) rows.push(["autolink", "", m[1]]);
      io.output.value = rows.map((r) => r.join("\t")).join("\n");
      const ext = rows.filter((r) => /^https?:/.test(r[2])).length;
      io.stats.textContent = `${rows.length} found · ${ext} external · ${rows.length - ext} internal`;
    };
    io.input.addEventListener("input", debounce(run, 100)); run();
  },
  "markdown-formatter": (root) => {
    const ctl = controls(root, [{ id: "b", label: "Bullet style", type: "select", value: "-", options: [["-", "- dash"], ["*", "* asterisk"]] }]);
    const io = ioPanes(root, { sample: "#Title\nSome text   \n* one\n+ two\n1) first\n\n\n\n##Section ##\nMore text", key: "mdfmt", outLabel: "Formatted Markdown" });
    const run = () => { io.output.value = formatMd(io.input.value, ctl.val("b")); };
    io.input.addEventListener("input", debounce(run, 100)); root.addEventListener("change", run); run();
  },
};
export const IMPLEMENTED = Object.keys(VIEWS);
export default function mount(root, { tool }) { return VIEWS[tool.id](root); }
