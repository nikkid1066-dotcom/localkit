// Regex Tester (live highlight, groups, replace), Regex Splitter and Match Extractor.
import { html, esc, copy, debounce, store } from "../ui.js";

const SAMPLE = `Order #1042 shipped to ana@example.com on 2026-11-30.
Order #1043 pending for li.wei@example.org since 2026-12-02.
Refund #0977 issued 2026-12-03 to sam+shop@example.net`;

export const IMPLEMENTED = ["regex-tester", "regex-splitter", "regex-match-extractor"];

export default function mount(root, { tool }) {
  const mode = { "regex-tester": "test", "regex-splitter": "split", "regex-match-extractor": "extract" }[tool.id];
  const saved = store.get("regex", { p: "#(\\d+).*?([\\w.+-]+@[\\w.-]+)", f: "gm", r: "[$1] → $2" });
  const el = html(`<div>
    <div class="rx"><span class="mono">/</span><input id="pat" class="mono" spellcheck="false" aria-label="Pattern" value="${esc(saved.p)}"><span class="mono">/</span><input id="flags" class="mono" aria-label="Flags" value="${esc(saved.f)}" size="5"></div>
    <p class="status" id="st" role="status"></p>
    <label class="fld wide"><span>Test text</span><textarea id="txt" spellcheck="false" rows="7">${esc(store.get("in:regex", SAMPLE))}</textarea></label>
    <div class="hl mono" id="hl" aria-label="Matches highlighted"></div>
    ${mode === "test" ? `<label class="fld wide"><span>Replace with ($1, $&lt;name&gt;, $&amp;)</span><input id="rep" class="mono" value="${esc(saved.r)}"></label>` : ""}
    <div class="pane-h"><b>${mode === "test" ? "Matches and replace result" : mode === "split" ? "Pieces" : "Extracted"}</b><span class="pane-a">
      ${mode === "extract" ? `<select id="grp" aria-label="What to extract"><option value="0">Whole match</option><option value="1">Group 1</option><option value="2">Group 2</option><option value="3">Group 3</option></select>` : ""}
      <button class="btn sm" id="cp">Copy</button></span></div>
    <div id="out"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  let outText = "";

  const run = () => {
    const p = $("#pat").value, f = $("#flags").value, txt = $("#txt").value;
    store.set("regex", { p, f, r: $("#rep")?.value ?? saved.r });
    store.set("in:regex", txt);
    let re;
    try { re = new RegExp(p, f.includes("g") ? f : f + "g"); }
    catch (e) { $("#st").className = "status bad"; $("#st").textContent = "✗ " + e.message; $("#hl").textContent = txt; $("#out").innerHTML = ""; return; }
    if (!p) { $("#st").textContent = "Type a pattern"; $("#hl").textContent = txt; $("#out").innerHTML = ""; return; }
    const ms = [...txt.matchAll(re)].slice(0, 5000);
    $("#st").className = "status ok";
    $("#st").textContent = `✓ ${ms.length} match${ms.length === 1 ? "" : "es"}`;
    // highlight
    let h = "", last = 0;
    for (const m of ms) { if (!m[0].length) continue; h += esc(txt.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`; last = m.index + m[0].length; }
    $("#hl").innerHTML = h + esc(txt.slice(last));
    if (mode === "test") {
      const rows = ms.slice(0, 200).map((m, i) => `<tr><td>${i + 1}</td><td class="mono">${esc(m[0])}</td><td>${m.index}</td><td class="mono">${m.slice(1).map((g, j) => `<span class="grp">$${j + 1}</span> ${esc(g ?? "∅")}`).join("<br>")}${m.groups ? Object.entries(m.groups).map(([k, g]) => `<br><span class="grp">${esc(k)}</span> ${esc(g ?? "∅")}`).join("") : ""}</td></tr>`).join("");
      let replaced = "";
      try { replaced = txt.replace(new RegExp(p, f), $("#rep").value); } catch {}
      outText = replaced;
      $("#out").innerHTML = `<div class="scroll"><table class="grid"><thead><tr><th>#</th><th>Match</th><th>Index</th><th>Groups</th></tr></thead><tbody>${rows}</tbody></table></div><pre class="mono">${esc(replaced)}</pre>`;
    } else if (mode === "split") {
      const parts = txt.split(new RegExp(p, f.replace("g", "")));
      outText = parts.join("\n");
      $("#out").innerHTML = `<ol class="genlist">${parts.map((x) => `<li><code>${esc(x ?? "")}</code></li>`).join("")}</ol>`;
    } else {
      const g = Number($("#grp").value);
      const vals = ms.map((m) => m[g]).filter((x) => x != null);
      outText = vals.join("\n");
      $("#out").innerHTML = `<pre class="mono">${esc(outText)}</pre>`;
    }
  };
  el.addEventListener("input", debounce(run, 80));
  el.addEventListener("change", run);
  $("#cp").addEventListener("click", () => copy(outText));
  run();
}
