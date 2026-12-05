// Diff Checker / Text Diff / Markdown Diff: line diff (Myers LCS) with word-level detail.
import { html, esc, debounce, store, copy } from "../ui.js";

const A = `LOCALKIT runs every tool in your browser.
Files are never uploaded.
It works offline after the first visit.
There are 500 tools in 12 categories.`;
const B = `LOCALKIT runs every tool inside your browser.
Files are never uploaded.
There are 546 tools in 12 categories.
New tools ship every week.`;

/** Myers O(ND) diff on arrays. Returns [{t:'=',a}, {t:'-',a}, {t:'+',b}] */
export function diff(a, b, eq = (x, y) => x === y) {
  const n = a.length, m = b.length, max = n + m;
  const v = new Int32Array(2 * max + 2), trace = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[max + k - 1] < v[max + k + 1]) ? v[max + k + 1] : v[max + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && eq(a[x], b[y])) { x++; y++; }
      v[max + k] = x;
      if (x >= n && y >= m) return backtrack(trace, a, b, max, d);
    }
    if (d > 4000) break; // safety for huge inputs
  }
  return [...a.map((x) => ({ t: "-", v: x })), ...b.map((x) => ({ t: "+", v: x }))];
}
function backtrack(trace, a, b, max, D) {
  let x = a.length, y = b.length; const out = [];
  for (let d = D; d > 0; d--) {
    const v = trace[d], k = x - y;
    const pk = k === -d || (k !== d && v[max + k - 1] < v[max + k + 1]) ? k + 1 : k - 1;
    const px = v[max + pk], py = px - pk;
    while (x > px && y > py) out.push({ t: "=", v: a[--x] }), y--;
    if (x === px) out.push({ t: "+", v: b[--y] }); else out.push({ t: "-", v: a[--x] });
  }
  while (x > 0) out.push({ t: "=", v: a[--x] }), y--;
  return out.reverse();
}

const sim = (a, b) => {
  const wa = a.toLowerCase().split(/\W+/).filter(Boolean), wb = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  if (!wa.length && !wb.size) return 1;
  return (2 * wa.filter((w) => wb.has(w)).length) / (wa.length + wb.size || 1);
};
const wordDiff = (a, b) => {
  const ta = a.split(/(\s+)/), tb = b.split(/(\s+)/);
  const d = diff(ta, tb);
  let l = "", r = "";
  for (const p of d) {
    if (p.t === "=") { l += esc(p.v); r += esc(p.v); }
    else if (p.t === "-") l += `<del>${esc(p.v)}</del>`;
    else r += `<ins>${esc(p.v)}</ins>`;
  }
  return [l, r];
};

export const IMPLEMENTED = ["diff-checker", "text-diff", "markdown-diff"];

export default function mount(root) {
  const s = store.get("diff", { a: A, b: B });
  const el = html(`<div>
    <div class="ctrls"><label class="fld chk"><input type="checkbox" id="ws"><span>Ignore whitespace</span></label><label class="fld chk"><input type="checkbox" id="ci"><span>Ignore case</span></label>
      <label class="fld"><span>View</span><select id="view"><option value="split">Side by side</option><option value="unified">Unified</option></select></label></div>
    <div class="io"><div class="pane"><div class="pane-h"><label for="a">Original</label></div><textarea id="a" spellcheck="false">${esc(s.a)}</textarea></div>
    <div class="pane"><div class="pane-h"><label for="b">Changed</label></div><textarea id="b" spellcheck="false">${esc(s.b)}</textarea></div></div>
    <div class="pane-h"><span class="stats" id="sum" aria-live="polite"></span><span class="pane-a"><button class="btn sm" id="cp">Copy as patch</button></span></div>
    <div class="diff scroll" id="out"></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let patch = "";
  const run = () => {
    const a = $("#a").value, b = $("#b").value;
    store.set("diff", { a, b });
    const norm = (x) => { let r = x; if ($("#ws").checked) r = r.replace(/\s+/g, " ").trim(); if ($("#ci").checked) r = r.toLowerCase(); return r; };
    const la = a.split("\n"), lb = b.split("\n");
    const d = diff(la, lb, (x, y) => norm(x) === norm(y));
    // pair adjacent -/+ runs into "changed" rows
    const rows = [];
    let ia = 0, ib = 0;
    for (let i = 0; i < d.length; i++) {
      if (d[i].t === "=") { rows.push(["=", ++ia, d[i].v, ++ib, lb[ib - 1]]); continue; }
      const dels = [], adds = [];
      while (i < d.length && d[i].t !== "=") { (d[i].t === "-" ? dels : adds).push(d[i].v); i++; }
      i--;
      // Pair each removed line with the most similar added line (in order), so edits line up.
      let k = 0;
      for (const dl of dels) {
        let best = -1, bestS = 0.4;
        for (let j = k; j < adds.length; j++) { const sc = sim(dl, adds[j]); if (sc > bestS) { bestS = sc; best = j; } }
        if (best < 0) { rows.push(["~", ++ia, dl, "", undefined]); continue; }
        while (k < best) rows.push(["~", "", undefined, ++ib, adds[k++]]);
        rows.push(["~", ++ia, dl, ++ib, adds[k++]]);
      }
      while (k < adds.length) rows.push(["~", "", undefined, ++ib, adds[k++]]);
    }
    const added = d.filter((x) => x.t === "+").length, removed = d.filter((x) => x.t === "-").length;
    $("#sum").textContent = added || removed ? `+${added} added · −${removed} removed · ${rows.filter((r) => r[0] === "=").length} unchanged` : "✓ No differences";
    patch = d.map((x) => (x.t === "=" ? " " : x.t) + x.v).join("\n");
    if ($("#view").value === "unified") {
      $("#out").innerHTML = `<table class="dt"><tbody>${d.map((x) => `<tr class="${x.t === "+" ? "add" : x.t === "-" ? "del" : ""}"><td class="sign">${x.t === "=" ? "" : x.t === "-" ? "−" : "+"}</td><td class="mono">${esc(x.v)}</td></tr>`).join("")}</tbody></table>`;
    } else {
      $("#out").innerHTML = `<table class="dt split"><tbody>${rows.map(([t, na, va, nb, vb]) => {
        if (t === "=") return `<tr><td class="ln">${na}</td><td class="mono">${esc(va)}</td><td class="ln">${nb}</td><td class="mono">${esc(vb)}</td></tr>`;
        const [l, r] = va != null && vb != null ? wordDiff(va, vb) : [esc(va ?? ""), esc(vb ?? "")];
        return `<tr><td class="ln">${na}</td><td class="mono ${va != null ? "del" : "empty"}">${l}</td><td class="ln">${nb}</td><td class="mono ${vb != null ? "add" : "empty"}">${r}</td></tr>`;
      }).join("")}</tbody></table>`;
    }
  };
  el.addEventListener("input", debounce(run, 150));
  el.addEventListener("change", run);
  $("#cp").addEventListener("click", () => copy(patch));
  run();
}
