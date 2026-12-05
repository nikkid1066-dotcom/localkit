// Word, character, sentence, paragraph, line counters and reading time.
import { ioPanes, tiles, debounce, utf8, bytes, html, esc } from "../ui.js";

const SAMPLE = `Privacy should be the default, not a premium feature. Every LOCALKIT tool runs inside your browser, so your files never travel to a server.

That also makes the tools fast: there is no upload, no queue and no waiting. Open a tool, drop a file, and get the result instantly.

It even works offline once the page has loaded.`;

const seg = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
const countWords = (s) => seg ? [...seg.segment(s)].filter((x) => x.isWordLike).length : (s.match(/[\p{L}\p{N}'’-]+/gu) || []).length;
const sentences = (s) => s.split(/(?<=[.!?…])\s+|\n{2,}/).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
const syllables = (w) => {
  w = w.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return w ? 1 : 0;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) || []).length);
};
const fmtTime = (min) => (min < 1 ? `${Math.max(1, Math.round(min * 60))} sec` : `${Math.floor(min)} min ${Math.round((min % 1) * 60)} sec`);

export const IMPLEMENTED = ["word-counter", "character-counter", "text-analyzer", "reading-time", "sentence-counter", "paragraph-counter", "line-counter"];

export default function mount(root, { tool }) {
  const box = html(`<div class="result" aria-live="polite"></div>`);
  root.appendChild(box);
  const io = ioPanes(root, { sample: SAMPLE, key: "counter", outLabel: "Top words" });
  const run = () => {
    const s = io.input.value;
    const w = countWords(s);
    const chars = [...s].length;
    const noSpace = [...s.replace(/\s/g, "")].length;
    const sents = sentences(s);
    const paras = s.split(/\n\s*\n/).filter((p) => p.trim());
    const ls = s.split("\n");
    const wordList = s.match(/[\p{L}\p{N}'’]+/gu) || [];
    const syl = wordList.reduce((a, x) => a + syllables(x), 0);
    const flesch = w && sents.length ? 206.835 - 1.015 * (w / sents.length) - 84.6 * (syl / w) : 0;
    const read = w / 238, speak = w / 150;
    const sets = {
      "word-counter": [["Words", w], ["Characters", chars], ["Sentences", sents.length], ["Paragraphs", paras.length]],
      "character-counter": [["Characters", chars], ["Without spaces", noSpace], ["UTF-8 bytes", bytes(utf8(s).length)], ["Words", w]],
      "reading-time": [["Reading (238 wpm)", fmtTime(read)], ["Speaking (150 wpm)", fmtTime(speak)], ["Words", w], ["Sentences", sents.length]],
      "sentence-counter": [["Sentences", sents.length], ["Avg words / sentence", sents.length ? (w / sents.length).toFixed(1) : 0], ["Flesch reading ease", flesch.toFixed(0)], ["Longest sentence", sents.reduce((m, x) => Math.max(m, countWords(x)), 0) + " words"]],
      "paragraph-counter": [["Paragraphs", paras.length], ["Avg words / paragraph", paras.length ? (w / paras.length).toFixed(1) : 0], ["Words", w], ["Sentences", sents.length]],
      "line-counter": [["Lines", s ? ls.length : 0], ["Blank lines", ls.filter((l) => !l.trim()).length], ["Longest line", ls.reduce((m, l) => Math.max(m, [...l].length), 0) + " chars"], ["Non-blank", ls.filter((l) => l.trim()).length]],
    };
    const main = sets[tool.id] || [["Words", w], ["Characters", chars], ["Sentences", sents.length], ["Paragraphs", paras.length], ["Reading time", fmtTime(read)], ["Flesch ease", flesch.toFixed(0)], ["Lines", ls.length], ["UTF-8 bytes", bytes(utf8(s).length)]];
    box.innerHTML = tiles(main.map(([l, v]) => [l, typeof v === "number" ? v.toLocaleString() : v]));
    const freq = {};
    for (const x of wordList) { const k = x.toLowerCase(); if (k.length > 3) freq[k] = (freq[k] || 0) + 1; }
    io.output.value = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${String(n).padStart(4)}  ${k}`).join("\n");
    io.stats.textContent = `${Object.keys(freq).length} distinct words`;
  };
  io.input.addEventListener("input", debounce(run, 80));
  run();
}
