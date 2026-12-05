// Timestamp Converter / Unix Timestamp: epoch seconds or ms ⇄ ISO 8601 ⇄ time zones.
import { html, esc, copy } from "../ui.js";

const ZONES = ["UTC", "America/Los_Angeles", "America/New_York", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"];
const local = Intl.DateTimeFormat().resolvedOptions().timeZone;

function parseAny(s) {
  s = s.trim();
  if (!s) return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    // 10-digit-ish → seconds, 13 → ms, 16 → µs, 19 → ns
    const abs = Math.abs(n);
    if (abs >= 1e17) return new Date(n / 1e6);
    if (abs >= 1e14) return new Date(n / 1e3);
    if (abs >= 1e11) return new Date(n);
    return new Date(n * 1000);
  }
  const d = new Date(s);
  return isNaN(d) ? undefined : d;
}
const rel = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
function relative(d) {
  const diff = (d - Date.now()) / 1000;
  const units = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
  for (const [u, s] of units) if (Math.abs(diff) >= s || u === "second") return rel.format(Math.round(diff / s), u);
}
const fmtZone = (d, tz) => new Intl.DateTimeFormat(undefined, { timeZone: tz, dateStyle: "medium", timeStyle: "long" }).format(d);

export const IMPLEMENTED = ["timestamp-converter", "unix-timestamp"];

export default function mount(root) {
  const el = html(`<div>
    <div class="now"><div><span class="muted">Current Unix time</span><b class="big mono" id="nowS"></b></div>
      <div class="nowbtns"><button class="btn sm" data-a="cs">Copy seconds</button><button class="btn sm ghost" data-a="cms">Copy ms</button><button class="btn sm ghost" data-a="use">Use now</button></div></div>
    <label class="fld wide"><span>Timestamp or date (seconds, ms, µs, ISO 8601, RFC 2822…)</span><input id="ts" class="mono" autocomplete="off" value="1767225600"></label>
    <div id="res" aria-live="polite"></div></div>`);
  root.appendChild(el);
  const inp = el.querySelector("#ts"), res = el.querySelector("#res"), nowS = el.querySelector("#nowS");
  const tick = () => { nowS.textContent = Math.floor(Date.now() / 1000); };
  tick();
  const iv = setInterval(tick, 1000);

  const run = () => {
    const d = parseAny(inp.value);
    if (d === null) { res.innerHTML = ""; return; }
    if (d === undefined) { res.innerHTML = `<p class="status bad">✗ Could not read that as a date or timestamp.</p>`; return; }
    const rows = [
      ["Unix seconds", Math.floor(d.getTime() / 1000)], ["Unix milliseconds", d.getTime()], ["ISO 8601 (UTC)", d.toISOString()],
      ["RFC 2822", d.toUTCString()], [`Local (${local})`, fmtZone(d, local)], ["Relative", relative(d)],
      ...ZONES.filter((z) => z !== local).map((z) => [z.replace(/_/g, " "), fmtZone(d, z)]),
    ];
    res.innerHTML = `<table class="kv">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td class="mono">${esc(v)}</td><td><button class="btn sm ghost" data-copy="${esc(v)}">Copy</button></td></tr>`).join("")}</table>`;
  };
  el.addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]"); if (c) return copy(c.dataset.copy);
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "cs") copy(String(Math.floor(Date.now() / 1000)));
    if (a === "cms") copy(String(Date.now()));
    if (a === "use") { inp.value = Math.floor(Date.now() / 1000); run(); }
  });
  inp.addEventListener("input", run);
  run();
  return () => clearInterval(iv);
}
