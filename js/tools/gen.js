// Secure random generators: passwords, UUID v4/v7, Nano ID, strings, hex, keys and PINs.
// Everything uses crypto.getRandomValues with rejection sampling (no modulo bias).
import { controls, html, esc, copy, download } from "../ui.js";

const randInt = (n) => {
  // uniform integer in [0, n)
  const max = Math.floor(0x100000000 / n) * n;
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= max);
  return a[0] % n;
};
const pick = (alpha, len) => Array.from({ length: len }, () => alpha[randInt(alpha.length)]).join("");
const rbytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const b64url = (u8) => b64(u8).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function uuidv4() {
  return crypto.randomUUID ? crypto.randomUUID() : fmtUuid((() => { const b = rbytes(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; return b; })());
}
const fmtUuid = (b) => { const h = hex(b); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
export function uuidv7() {
  const b = rbytes(16);
  let ts = BigInt(Date.now());
  for (let i = 5; i >= 0; i--) { b[i] = Number(ts & 0xffn); ts >>= 8n; }
  b[6] = (b[6] & 15) | 0x70;
  b[8] = (b[8] & 63) | 128;
  return fmtUuid(b);
}

const SETS = { lower: "abcdefghijklmnopqrstuvwxyz", upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", digits: "0123456789", symbols: "!@#$%^&*()-_=+[]{};:,.<>/?~" };
const AMBIG = /[Il1O0o]/g;
const NANO = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";

function strength(bits) {
  if (bits < 40) return ["Weak", "bad"];
  if (bits < 64) return ["Fair", "warn"];
  if (bits < 100) return ["Strong", "ok"];
  return ["Very strong", "ok"];
}

const MODES = {
  "password-generator": {
    fields: [{ id: "len", label: "Length", type: "number", value: 20, min: 4, max: 256 }, { id: "n", label: "How many", type: "number", value: 5, min: 1, max: 500 },
      { id: "upper", label: "A–Z", type: "checkbox", value: true }, { id: "lower", label: "a–z", type: "checkbox", value: true }, { id: "digits", label: "0–9", type: "checkbox", value: true }, { id: "symbols", label: "Symbols", type: "checkbox", value: true }, { id: "amb", label: "Avoid look-alikes (Il1O0)", type: "checkbox" }],
    gen: (v) => {
      const groups = ["upper", "lower", "digits", "symbols"].filter((k) => v(k)).map((k) => (v("amb") ? SETS[k].replace(AMBIG, "") : SETS[k]));
      if (!groups.length) throw new Error("Pick at least one character set");
      const all = groups.join("");
      const len = Math.max(4, Math.min(256, v("len")));
      const one = () => {
        // guarantee one of each chosen set, then shuffle
        const chars = groups.map((g) => g[randInt(g.length)]).concat([...pick(all, len - groups.length)]);
        for (let i = chars.length - 1; i > 0; i--) { const j = randInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
        return chars.join("");
      };
      return { items: Array.from({ length: v("n") }, one), bits: len * Math.log2(all.length) };
    },
  },
  "uuid-generator": {
    fields: [{ id: "ver", label: "Version", type: "select", value: "v4", options: [["v4", "v4 (random)"], ["v7", "v7 (time-ordered)"]] }, { id: "n", label: "How many", type: "number", value: 10, min: 1, max: 1000 }, { id: "up", label: "Uppercase", type: "checkbox" }, { id: "nod", label: "No hyphens", type: "checkbox" }],
    gen: (v) => ({ items: Array.from({ length: v("n") }, () => { let u = v("ver") === "v7" ? uuidv7() : uuidv4(); if (v("nod")) u = u.replace(/-/g, ""); return v("up") ? u.toUpperCase() : u; }), bits: v("ver") === "v7" ? 74 : 122 }),
  },
  "nano-id-generator": {
    fields: [{ id: "len", label: "Length", type: "number", value: 21, min: 2, max: 128 }, { id: "alpha", label: "Alphabet", value: NANO }, { id: "n", label: "How many", type: "number", value: 10, min: 1, max: 1000 }],
    gen: (v) => { const a = [...new Set(v("alpha"))].join(""); if (a.length < 2) throw new Error("The alphabet needs at least 2 characters"); return { items: Array.from({ length: v("n") }, () => pick(a, v("len"))), bits: v("len") * Math.log2(a.length) }; },
  },
  "random-string-generator": {
    fields: [{ id: "len", label: "Length", type: "number", value: 32, min: 1, max: 4096 }, { id: "set", label: "Characters", type: "select", value: "alnum", options: [["alnum", "Letters + digits"], ["alpha", "Letters"], ["lower", "lowercase + digits"], ["hex", "Hex"], ["digits", "Digits"], ["all", "Letters, digits, symbols"], ["custom", "Custom…"]] }, { id: "custom", label: "Custom set", value: "ABCDEF123456" }, { id: "n", label: "How many", type: "number", value: 5, min: 1, max: 1000 }],
    gen: (v) => {
      const a = { alnum: SETS.upper + SETS.lower + SETS.digits, alpha: SETS.upper + SETS.lower, lower: SETS.lower + SETS.digits, hex: "0123456789abcdef", digits: SETS.digits, all: SETS.upper + SETS.lower + SETS.digits + SETS.symbols, custom: [...new Set(v("custom"))].join("") }[v("set")];
      if (!a || a.length < 2) throw new Error("Character set needs at least 2 characters");
      return { items: Array.from({ length: v("n") }, () => pick(a, v("len"))), bits: v("len") * Math.log2(a.length) };
    },
  },
  "random-hex-generator": {
    fields: [{ id: "bytes", label: "Bytes", type: "number", value: 16, min: 1, max: 1024 }, { id: "n", label: "How many", type: "number", value: 5, min: 1, max: 1000 }, { id: "pre", label: "0x prefix", type: "checkbox" }],
    gen: (v) => ({ items: Array.from({ length: v("n") }, () => (v("pre") ? "0x" : "") + hex(rbytes(v("bytes")))), bits: v("bytes") * 8 }),
  },
  "secret-key-generator": {
    fields: [{ id: "bits", label: "Key size", type: "select", value: "256", options: [["128", "128-bit"], ["192", "192-bit"], ["256", "256-bit"], ["384", "384-bit"], ["512", "512-bit"]] }],
    gen: (v) => { const u = rbytes(Number(v("bits")) / 8); return { rows: [["Hex", hex(u)], ["Base64", b64(u)], ["Base64URL", b64url(u)]], bits: Number(v("bits")) }; },
  },
  "random-base64-key-generator": {
    fields: [{ id: "bytes", label: "Bytes", type: "number", value: 32, min: 1, max: 1024 }],
    gen: (v) => { const u = rbytes(v("bytes")); return { rows: [["Hex", hex(u)], ["Base64", b64(u)], ["Base64URL", b64url(u)]], bits: v("bytes") * 8 }; },
  },
  "pin-generator": {
    fields: [{ id: "len", label: "Digits", type: "number", value: 6, min: 3, max: 20 }, { id: "n", label: "How many", type: "number", value: 10, min: 1, max: 1000 }, { id: "weak", label: "Skip easy PINs (1234, 1111)", type: "checkbox", value: true }],
    gen: (v) => {
      const bad = (p) => /^(\d)\1+$/.test(p) || "01234567890123456789".includes(p) || "98765432109876543210".includes(p);
      const one = () => { let p; do p = pick(SETS.digits, v("len")); while (v("weak") && bad(p)); return p; };
      return { items: Array.from({ length: v("n") }, one), bits: v("len") * Math.log2(10) };
    },
  },
};
export const IMPLEMENTED = Object.keys(MODES);

export default function mount(root, { tool }) {
  const m = MODES[tool.id];
  const ctl = controls(root, m.fields);
  const bar = html(`<div class="bar"><button class="btn primary" data-a="gen">Generate</button><button class="btn ghost" data-a="all">Copy all</button><button class="btn ghost" data-a="dl">Download .txt</button><span class="meter"></span></div>`);
  root.appendChild(bar);
  const list = html(`<ol class="genlist" aria-live="polite"></ol>`);
  root.appendChild(list);
  let last = [];
  const run = () => {
    try {
      const r = m.gen(ctl.val);
      const rows = r.rows || r.items.map((x) => [null, x]);
      last = rows.map((x) => x[1]);
      list.innerHTML = rows.map(([l, x]) => `<li>${l ? `<span class="hname">${esc(l)}</span>` : ""}<code>${esc(x)}</code><button class="btn sm" data-copy="${esc(x)}">Copy</button></li>`).join("");
      const [s, cls] = strength(r.bits);
      bar.querySelector(".meter").innerHTML = `<span class="pill ${cls}">${s}</span> ${Math.round(r.bits)} bits of entropy each`;
    } catch (e) {
      list.innerHTML = `<li class="err">⚠ ${esc(e.message)}</li>`;
    }
  };
  root.addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]"); if (c) return copy(c.dataset.copy);
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "gen") run();
    if (a === "all") copy(last.join("\n"));
    if (a === "dl") download(last.join("\n") + "\n", `${tool.id}.txt`);
  });
  root.addEventListener("change", run);
  run();
}
