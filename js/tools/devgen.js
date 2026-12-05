// Developer helpers: cron, semver, conventional commits, branch names, GitHub URLs,
// SQL IN clauses, query strings and UTM links.
import { html, esc, copy, store, debounce, controls } from "../ui.js";

// ---------- cron ----------
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_N = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_N = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MACROS = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };
const FIELDS = [["minute", 0, 59], ["hour", 0, 23], ["day of month", 1, 31], ["month", 1, 12, MON], ["day of week", 0, 7, DOW]];

function parseField(src, [name, lo, hi, names]) {
  const set = new Set();
  for (const part of src.toLowerCase().split(",")) {
    const m = part.match(/^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/);
    if (!m) throw new Error(`Can't read "${part}" in the ${name} field`);
    const num = (x) => { if (names && names.includes(x)) return names.indexOf(x) + (name === "month" ? 1 : 0); const n = +x; if (!/^\d+$/.test(x) || n < lo || n > hi) throw new Error(`${x} is out of range for ${name} (${lo}–${hi})`); return n; };
    let a = lo, b = hi;
    if (m[1] !== "*") { const [x, y] = m[1].split("-"); a = num(x); b = y != null ? num(y) : m[2] ? hi : a; }
    const step = m[2] ? +m[2] : 1;
    if (!step) throw new Error("Step can't be 0");
    for (let i = a; i <= b; i += step) set.add(name === "day of week" && i === 7 ? 0 : i);
  }
  return set;
}
export function parseCron(expr) {
  const e = MACROS[expr.trim().toLowerCase()] || expr.trim();
  const parts = e.split(/\s+/);
  if (parts.length !== 5) throw new Error(`Expected 5 fields (minute hour day month weekday), got ${parts.length}`);
  const sets = parts.map((p, i) => parseField(p, FIELDS[i]));
  return { parts, sets, domStar: parts[2] === "*", dowStar: parts[4] === "*" };
}
export function nextRuns(c, from = new Date(), n = 10) {
  const out = [];
  const d = new Date(from); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
  for (let guard = 0; out.length < n && guard < 600000; guard++) {
    if (!c.sets[3].has(d.getMonth() + 1)) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0); continue; }
    const domOk = c.sets[2].has(d.getDate()), dowOk = c.sets[4].has(d.getDay());
    const dayOk = c.domStar || c.dowStar ? domOk && dowOk : domOk || dowOk; // cron's OR rule
    if (!dayOk) { d.setDate(d.getDate() + 1); d.setHours(0, 0); continue; }
    if (!c.sets[1].has(d.getHours())) { d.setHours(d.getHours() + 1, 0); continue; }
    if (!c.sets[0].has(d.getMinutes())) { d.setMinutes(d.getMinutes() + 1); continue; }
    out.push(new Date(d)); d.setMinutes(d.getMinutes() + 1);
  }
  return out;
}
function describeField(p, i) {
  const f = FIELDS[i];
  const nm = (x) => (i === 3 ? MONTH_N[+x - 1] ?? x : i === 4 ? DAY_N[+x % 7] ?? x : x);
  const word = (x) => (f[3] && f[3].includes(x.toLowerCase()) ? nm(f[3].indexOf(x.toLowerCase()) + (i === 3 ? 1 : 0)) : nm(x));
  if (p === "*") return null;
  return p.split(",").map((part) => {
    const [r, st] = part.split("/");
    const range = r === "*" ? "" : r.includes("-") ? `${word(r.split("-")[0])} through ${word(r.split("-")[1])}` : word(r);
    if (st) return `every ${st} ${f[0]}s${range ? ` ${r.includes("-") ? "from " + range : "starting at " + range}` : ""}`;
    return range;
  }).join(", ");
}
export function describeCron(expr) {
  const { parts } = parseCron(expr);
  const [mi, h, dom, mo, dow] = parts.map(describeField);
  let time;
  if (/^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) time = `At ${parts[1].padStart(2, "0")}:${parts[0].padStart(2, "0")}`;
  else if (/^\d+$/.test(parts[0]) && !h) time = `At minute ${parts[0]} past every hour`;
  else time = `${mi ? (mi.startsWith("every") ? mi[0].toUpperCase() + mi.slice(1) : `At minute ${mi}`) : "Every minute"}${h ? `, ${h.startsWith("every") ? h : "past hour " + h}` : ""}`;
  const days = [dom && `on day ${dom} of the month`, dow && `${dom ? "or " : ""}on ${dow}`].filter(Boolean).join(" ");
  return `${time}${days ? ", " + days : ""}${mo ? `, in ${mo}` : ""}.`;
}

// ---------- semver ----------
const SEMVER = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
export function sv(s) {
  const m = String(s).trim().match(SEMVER);
  if (!m) throw new Error(`"${s}" is not a valid semantic version (like 1.4.2 or 2.0.0-beta.1)`);
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split(".") : [], build: m[5] || "" };
}
const fmtV = (v) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? "-" + v.pre.join(".") : ""}`;
export function cmpV(a, b) {
  for (const k of ["major", "minor", "patch"]) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length ? -1 : b.pre.length ? 1 : 0;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x == null) return -1; if (y == null) return 1;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny && +x !== +y) return +x < +y ? -1 : 1;
    if (nx !== ny) return nx ? -1 : 1;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
function bump(v, kind, id = "beta") {
  const r = { ...v, pre: [...v.pre] };
  if (kind === "major") return { ...r, major: r.pre.length && !r.minor && !r.patch ? r.major : r.major + 1, minor: 0, patch: 0, pre: [] };
  if (kind === "minor") return { ...r, minor: r.pre.length && !r.patch ? r.minor : r.minor + 1, patch: 0, pre: [] };
  if (kind === "patch") return { ...r, patch: r.pre.length ? r.patch : r.patch + 1, pre: [] };
  if (kind === "prerelease") {
    if (r.pre.length && r.pre[0] === id) { const n = r.pre.length > 1 && /^\d+$/.test(r.pre.at(-1)) ? +r.pre.at(-1) + 1 : 0; return { ...r, pre: [id, String(n)] }; }
    return { ...r, patch: r.pre.length ? r.patch : r.patch + 1, pre: [id, "0"] };
  }
}
// npm-style range: ||, hyphen ranges, ^ ~ x * and comparators
const partial = (s) => { const m = s.replace(/^v/, "").match(/^(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([\w.-]+))?$/); if (!m) throw new Error(`Can't read "${s}" in the range`); const w = (x) => (x == null || /[xX*]/.test(x) ? null : +x); return { M: w(m[1]), m: w(m[2]), p: w(m[3]), pre: m[4] }; };
const V3 = (M, m, p, pre) => sv(`${M}.${m}.${p}${pre ? "-" + pre : ""}`);
function comparators(range) {
  return range.split("||").map((alt) => {
    const a = alt.trim();
    const hy = a.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hy) { const lo = partial(hy[1]), hi = partial(hy[2]); return [[">=", V3(lo.M ?? 0, lo.m ?? 0, lo.p ?? 0, lo.pre)], hi.p != null ? ["<=", V3(hi.M, hi.m, hi.p, hi.pre)] : ["<", hi.m != null ? V3(hi.M, hi.m + 1, 0) : V3(hi.M + 1, 0, 0)]]; }
    const out = [];
    for (const tok of a.split(/\s+/).filter(Boolean)) {
      const m = tok.match(/^(\^|~>?|>=|<=|>|<|=)?(.*)$/); const op = m[1] || "", p = partial(m[2] || "*");
      if (p.M == null) { out.push([">=", V3(0, 0, 0)]); continue; }
      if (op === "^") { const lo = V3(p.M, p.m ?? 0, p.p ?? 0, p.pre); const hi = p.M > 0 || p.m == null ? V3(p.M + 1, 0, 0) : p.m > 0 || p.p == null ? V3(0, p.m + 1, 0) : V3(0, 0, p.p + 1); out.push([">=", lo], ["<", hi]); }
      else if (op.startsWith("~")) { out.push([">=", V3(p.M, p.m ?? 0, p.p ?? 0, p.pre)], ["<", p.m == null ? V3(p.M + 1, 0, 0) : V3(p.M, p.m + 1, 0)]); }
      else if (p.m == null || p.p == null) { // x-range
        const lo = V3(p.M, p.m ?? 0, 0), hi = p.m == null ? V3(p.M + 1, 0, 0) : V3(p.M, p.m + 1, 0);
        if (op === ">") out.push([">=", hi]); else if (op === "<") out.push(["<", lo]); else if (op === "<=") out.push(["<", hi]); else if (op === ">=") out.push([">=", lo]); else out.push([">=", lo], ["<", hi]);
      } else out.push([op || "=", V3(p.M, p.m, p.p, p.pre)]);
    }
    return out;
  });
}
export function satisfies(v, range) {
  return comparators(range).some((set) => set.every(([op, c]) => {
    const r = cmpV(v, c);
    // pre-releases only match comparators on the same [major, minor, patch] tuple
    if (v.pre.length && !set.some(([, x]) => x.pre.length && x.major === v.major && x.minor === v.minor && x.patch === v.patch)) return false;
    return { "=": r === 0, ">": r > 0, ">=": r >= 0, "<": r < 0, "<=": r <= 0 }[op];
  }));
}

// ---------- shared form helper ----------
function form(root, fields, render, key) {
  const saved = store.get("form:" + key, {});
  const ctl = controls(root, fields.map((f) => ({ ...f, value: saved[f.id] ?? f.value })));
  const out = html(`<div class="result" aria-live="polite"></div>`);
  root.appendChild(out);
  const run = () => {
    const vals = {}; for (const f of fields) vals[f.id] = ctl.val(f.id);
    store.set("form:" + key, vals);
    try { out.innerHTML = render(ctl.val); } catch (e) { out.innerHTML = `<p class="status bad">✗ ${esc(e.message)}</p>`; }
  };
  root.addEventListener("input", debounce(run, 80));
  root.addEventListener("change", run);
  root.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  run();
}
const result = (text, label = "Result") => `<div class="pane-h"><b>${esc(label)}</b><button class="btn sm" data-copy="${esc(text)}">Copy</button></div><pre class="mono">${esc(text)}</pre>`;
const kv = (rows) => `<table class="kv">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td class="mono">${esc(v)}</td></tr>`).join("")}</table>`;
const slugify = (s, max = 60) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, "");

const VIEWS = {
  "cron-expression-helper": (root) => {
    const presets = [["*/5 * * * *", "Every 5 minutes"], ["0 * * * *", "Hourly"], ["0 9 * * 1-5", "9:00 on weekdays"], ["30 2 * * 0", "Sundays 02:30"], ["0 0 1 * *", "Monthly"], ["0 12 1,15 * *", "1st and 15th at noon"], ["@daily", "@daily"]];
    form(root, [{ id: "c", label: "Cron expression (minute hour day-of-month month day-of-week)", value: "0 9 * * 1-5" }, { id: "p", label: "Presets", type: "select", value: "", options: [["", "Pick a preset…"], ...presets] }], (v) => {
      const sel = root.querySelector("#p");
      if (sel.value) { root.querySelector("#c").value = sel.value; sel.value = ""; }
      const expr = root.querySelector("#c").value;
      const c = parseCron(expr);
      const runs = nextRuns(c);
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return `<p class="cron-say">${esc(describeCron(expr))}</p>
        <table class="grid"><thead><tr>${FIELDS.map((f) => `<th>${f[0]}</th>`).join("")}</tr></thead><tbody><tr>${c.parts.map((p) => `<td class="mono">${esc(p)}</td>`).join("")}</tr></tbody></table>
        <h3>Next ${runs.length} runs (${esc(tz)})</h3><ol class="genlist">${runs.map((d) => `<li><code>${esc(d.toLocaleString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }))}</code></li>`).join("")}</ol>`;
    }, "cron");
  },
  "semver-calculator": (root) => form(root, [{ id: "a", label: "Version", value: "1.4.2" }, { id: "b", label: "Compare with", value: "1.10.0-beta.2" }, { id: "r", label: "npm range to check", value: "^1.4.0" }, { id: "pid", label: "Pre-release id", value: "beta" }], (v) => {
    const a = sv(v("a")); const b = v("b").trim() ? sv(v("b")) : null;
    const c = b ? cmpV(a, b) : 0;
    const bumps = ["major", "minor", "patch", "prerelease"].map((k) => [`Next ${k}`, fmtV(bump(a, k, v("pid") || "beta"))]);
    const rows = [...bumps];
    if (b) rows.unshift(["Comparison", `${fmtV(a)} ${c < 0 ? "<" : c > 0 ? ">" : "="} ${fmtV(b)}`]);
    if (v("r").trim()) { rows.push([`${fmtV(a)} in "${v("r")}"`, satisfies(a, v("r")) ? "✓ satisfies" : "✗ does not satisfy"]); if (b) rows.push([`${fmtV(b)} in "${v("r")}"`, satisfies(b, v("r")) ? "✓ satisfies" : "✗ does not satisfy"]); }
    return kv(rows);
  }, "semver"),
  "semver-parser": (root) => form(root, [{ id: "a", label: "Version", value: "v2.3.0-rc.1+build.2026.12" }], (v) => {
    const x = sv(v("a"));
    return kv([["Major", x.major], ["Minor", x.minor], ["Patch", x.patch], ["Pre-release", x.pre.join(".") || "(none)"], ["Build metadata", x.build || "(none)"], ["Normalized", fmtV(x) + (x.build ? "+" + x.build : "")], ["Stable release?", x.pre.length ? "No, pre-release" : x.major === 0 ? "No, 0.x is initial development" : "Yes"]]);
  }, "semverp"),
  "conventional-commit-builder": (root) => form(root, [
    { id: "type", label: "Type", type: "select", value: "feat", options: [["feat", "feat: new feature"], ["fix", "fix: bug fix"], ["docs", "docs"], ["style", "style"], ["refactor", "refactor"], ["perf", "perf"], ["test", "test"], ["build", "build"], ["ci", "ci"], ["chore", "chore"], ["revert", "revert"]] },
    { id: "scope", label: "Scope (optional)", value: "pdf" }, { id: "desc", label: "Short description", value: "add merge tool with drag-to-reorder" },
    { id: "brk", label: "Breaking change", type: "checkbox" }, { id: "body", label: "Body (optional)", value: "" }, { id: "brkd", label: "Breaking change details", value: "" }, { id: "issue", label: "Closes issue #", value: "42" }], (v) => {
    const desc = v("desc").trim().replace(/\.$/, "");
    if (!desc) throw new Error("Write a short description");
    const head = `${v("type")}${v("scope").trim() ? `(${v("scope").trim()})` : ""}${v("brk") ? "!" : ""}: ${desc.charAt(0).toLowerCase() + desc.slice(1)}`;
    const parts = [head];
    if (v("body").trim()) parts.push(v("body").trim());
    const foot = [];
    if (v("brk")) foot.push(`BREAKING CHANGE: ${v("brkd").trim() || desc}`);
    if (v("issue").trim()) foot.push(`Closes #${v("issue").trim().replace(/^#/, "")}`);
    if (foot.length) parts.push(foot.join("\n"));
    const msg = parts.join("\n\n");
    const warn = head.length > 72 ? `<p class="status bad">Header is ${head.length} characters; keep it under 72.</p>` : `<p class="status ok">✓ Header is ${head.length} characters</p>`;
    return warn + result(msg, "Commit message") + result(`git commit -m ${JSON.stringify(head)}${parts.slice(1).map((p) => ` -m ${JSON.stringify(p)}`).join("")}`, "Command");
  }, "commit"),
  "git-branch-name-generator": (root) => form(root, [{ id: "type", label: "Prefix", type: "select", value: "feature", options: ["feature", "fix", "hotfix", "chore", "docs", "refactor", "release", "(none)"] }, { id: "ticket", label: "Ticket (optional)", value: "LK-128" }, { id: "desc", label: "Description", value: "Add PDF merge tool & drag reordering" }, { id: "max", label: "Max length", type: "number", value: 60 }], (v) => {
    const t = v("ticket").trim().replace(/\s+/g, "-");
    const pre = v("type") === "(none)" ? "" : v("type") + "/";
    const name = (pre + [t && t.toUpperCase(), slugify(v("desc"), 200)].filter(Boolean).join("-")).slice(0, v("max")).replace(/[-/.]+$/, "");
    return result(name, "Branch name") + result(`git switch -c ${name}`, "Command");
  }, "branch"),
  "github-url-parser": (root) => form(root, [{ id: "u", label: "GitHub URL, SSH remote or owner/repo", value: "https://github.com/vitejs/vite/blob/main/packages/vite/package.json" }], (v) => {
    const s = v("u").trim();
    let m = s.match(/^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/) || s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)(?:\/(tree|blob|raw|commit|pull|issues|releases)\/([^#?]*))?/) || s.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (!m) { const r = s.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(.*)$/); if (r) m = [s, r[1], r[2], "blob", r[3]]; }
    if (!m) throw new Error("Not a GitHub repository URL");
    const owner = m[1], repo = m[2].replace(/\.git$/, ""), kind = m[3], rest = m[4] || "";
    const [ref, ...p] = rest.split("/"); const path = p.join("/");
    const rows = [["Owner", owner], ["Repository", repo], ...(kind ? [["Type", kind], [kind === "commit" ? "Commit" : kind === "pull" ? "PR number" : "Branch / ref", ref], ["Path", path || "(root)"]] : []),
      ["Web", `https://github.com/${owner}/${repo}`], ["HTTPS clone", `https://github.com/${owner}/${repo}.git`], ["SSH clone", `git@github.com:${owner}/${repo}.git`], ["ZIP download", `https://github.com/${owner}/${repo}/archive/refs/heads/${kind && ref ? ref : "main"}.zip`]];
    if (kind === "blob" || kind === "raw") rows.push(["Raw file", `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`]);
    return `<table class="kv">${rows.map(([k, x]) => `<tr><th>${esc(k)}</th><td class="mono">${esc(x)}</td><td><button class="btn sm ghost" data-copy="${esc(x)}">Copy</button></td></tr>`).join("")}</table>`;
  }, "gh"),
  "sql-in-clause-generator": (root) => {
    const ta = html(`<label class="fld wide"><span>Values, one per line or separated by commas</span><textarea id="vals" rows="7">${esc(store.get("in:sqlin", "1001\n1002\n1003\nO'Brien\n1003"))}</textarea></label>`);
    root.appendChild(ta);
    form(root, [{ id: "col", label: "Column", value: "customer_id" }, { id: "q", label: "Quote values", type: "select", value: "auto", options: [["auto", "Auto (numbers bare)"], ["always", "Always quote"], ["never", "Never quote"]] }, { id: "dedupe", label: "Remove duplicates", type: "checkbox", value: true }, { id: "chunk", label: "Max per IN (Oracle: 1000)", type: "number", value: 1000, min: 1 }], (v) => {
      const raw = ta.querySelector("textarea").value; store.set("in:sqlin", raw);
      let vals = raw.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
      if (v("dedupe")) vals = [...new Set(vals)];
      if (!vals.length) throw new Error("Add some values");
      const fmt = (x) => (v("q") === "never" || (v("q") === "auto" && /^-?\d+(\.\d+)?$/.test(x)) ? x : `'${x.replace(/'/g, "''")}'`);
      const size = Math.max(1, v("chunk")), groups = [];
      for (let i = 0; i < vals.length; i += size) groups.push(`${v("col")} IN (${vals.slice(i, i + size).map(fmt).join(", ")})`);
      return `<p class="status ok">✓ ${vals.length} values</p>` + result(groups.length > 1 ? `(${groups.join("\n  OR ")})` : groups[0], "SQL");
    }, "sqlin");
  },
  "query-string-builder": (root) => {
    const ta = html(`<label class="fld wide"><span>Parameters, one per line as key=value (values are encoded for you)</span><textarea id="kv" rows="6">${esc(store.get("in:qsb", "q=private pdf tools\nlang=en\ntags=pdf\ntags=offline\nemail=ana+test@example.com"))}</textarea></label>`);
    root.appendChild(ta);
    form(root, [{ id: "base", label: "Base URL (optional)", value: "https://example.com/search" }, { id: "space", label: "Encode spaces as", type: "select", value: "%20", options: [["%20", "%20"], ["+", "+ (form style)"]] }], (v) => {
      const raw = ta.querySelector("textarea").value; store.set("in:qsb", raw);
      const pairs = raw.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf("="); return i < 0 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1)]; });
      const enc = (s) => encodeURIComponent(s).replace(/%20/g, v("space"));
      const qs = pairs.map(([k, x]) => `${enc(k)}=${enc(x)}`).join("&");
      const base = v("base").trim();
      return result((base ? base + (base.includes("?") ? "&" : "?") : "?") + qs, "URL") + result(qs, "Query string only");
    }, "qsb");
  },
  "utm-link-builder": (root) => form(root, [{ id: "url", label: "Website URL", value: "https://localkit.app/pdf" }, { id: "source", label: "utm_source (required)", value: "newsletter" }, { id: "medium", label: "utm_medium", value: "email" }, { id: "campaign", label: "utm_campaign", value: "december-launch" }, { id: "term", label: "utm_term", value: "" }, { id: "content", label: "utm_content", value: "" }, { id: "lower", label: "Force lowercase", type: "checkbox", value: true }], (v) => {
    let u;
    try { u = new URL(v("url").trim().includes("://") ? v("url").trim() : "https://" + v("url").trim()); } catch { throw new Error("Enter a valid website URL"); }
    if (!v("source").trim()) throw new Error("utm_source is required");
    for (const k of ["source", "medium", "campaign", "term", "content"]) {
      let x = v(k).trim().replace(/\s+/g, "-"); if (v("lower")) x = x.toLowerCase();
      if (x) u.searchParams.set("utm_" + k, x); else u.searchParams.delete("utm_" + k);
    }
    return result(u.toString(), "Campaign URL");
  }, "utm"),
};
export const IMPLEMENTED = Object.keys(VIEWS);
export default function mount(root, { tool }) { VIEWS[tool.id](root); }
