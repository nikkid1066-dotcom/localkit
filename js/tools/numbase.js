// Number Base Converter: any base 2–36, arbitrary size (BigInt), live in every direction.
import { html, esc, copy } from "../ui.js";

const DIG = "0123456789abcdefghijklmnopqrstuvwxyz";
function parse(str, base) {
  let s = str.trim().toLowerCase().replace(/[\s_]/g, "");
  let neg = false;
  if (s.startsWith("-")) { neg = true; s = s.slice(1); }
  if (base === 16) s = s.replace(/^0x/, ""); if (base === 2) s = s.replace(/^0b/, ""); if (base === 8) s = s.replace(/^0o/, "");
  if (!s) return null;
  const B = BigInt(base);
  let n = 0n;
  for (const ch of s) {
    const d = DIG.indexOf(ch);
    if (d < 0 || d >= base) throw new Error(`"${ch}" is not a base-${base} digit`);
    n = n * B + BigInt(d);
  }
  return neg ? -n : n;
}
const fmt = (n, base) => (n < 0n ? "-" : "") + (n < 0n ? -n : n).toString(base);
const group = (s, size, sep = " ") => s.replace(new RegExp(`\\B(?=(.{${size}})+$)`, "g"), sep);

export const IMPLEMENTED = ["number-base-converter"];

export default function mount(root) {
  const bases = [[2, "Binary"], [8, "Octal"], [10, "Decimal"], [16, "Hexadecimal"], [32, "Base 32"], [36, "Base 36"]];
  const el = html(`<div>
    <div class="bases">${bases.map(([b, n]) => `<label class="fld wide"><span>${n} <small>base ${b}</small></span><div class="row"><input class="mono" data-b="${b}" spellcheck="false" autocomplete="off"><button class="btn sm ghost" data-c="${b}">Copy</button></div></label>`).join("")}
    <label class="fld wide"><span>Custom base</span><div class="row"><input type="number" id="cb" min="2" max="36" value="7" style="max-width:6em"><input class="mono" data-b="custom" spellcheck="false"><button class="btn sm ghost" data-c="custom">Copy</button></div></label></div>
    <p class="status" id="st" role="status"></p><div id="info"></div></div>`);
  root.appendChild(el);
  const inputs = [...el.querySelectorAll("input[data-b]")];
  const baseOf = (i) => (i.dataset.b === "custom" ? Number(el.querySelector("#cb").value) : Number(i.dataset.b));
  let current = 3054n;
  const render = (skip) => {
    for (const i of inputs) if (i !== skip) i.value = current == null ? "" : fmt(current, baseOf(i));
    const st = el.querySelector("#st");
    st.className = "status ok";
    if (current == null) { st.textContent = ""; el.querySelector("#info").innerHTML = ""; return; }
    const abs = current < 0n ? -current : current;
    const bits = abs.toString(2).length;
    st.textContent = `✓ ${bits} bit${bits === 1 ? "" : "s"} · ${Math.ceil(bits / 8)} byte${bits > 8 ? "s" : ""}`;
    el.querySelector("#info").innerHTML = `<table class="kv"><tr><th>Grouped binary</th><td class="mono">${esc(group(abs.toString(2), 4))}</td></tr><tr><th>Grouped decimal</th><td class="mono">${esc(current.toLocaleString())}</td></tr></table>`;
  };
  el.addEventListener("input", (e) => {
    const i = e.target;
    if (i.id === "cb") return render();
    try { current = parse(i.value, baseOf(i)); render(i); }
    catch (err) { const st = el.querySelector("#st"); st.className = "status bad"; st.textContent = "✗ " + err.message; }
  });
  el.addEventListener("click", (e) => { const c = e.target.closest("[data-c]"); if (c) copy(el.querySelector(`input[data-b="${c.dataset.c}"]`).value); });
  render();
}
