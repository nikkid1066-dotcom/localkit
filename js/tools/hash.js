// Hash Generator (text + HMAC) and File Hash / Checksum, using Web Crypto.
import { controls, dropzone, html, esc, copy, debounce, utf8, bytes, store } from "../ui.js";

const ALGOS = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

async function digest(algo, data, key) {
  if (key) {
    const k = await crypto.subtle.importKey("raw", utf8(key), { name: "HMAC", hash: algo }, false, ["sign"]);
    return crypto.subtle.sign("HMAC", k, data);
  }
  return crypto.subtle.digest(algo, data);
}

export const IMPLEMENTED = ["hash-generator", "file-hash-checksum"];

export default function mount(root, { tool }) {
  const isFile = tool.id === "file-hash-checksum";
  const ctl = controls(root, [
    { id: "fmt", label: "Output", type: "select", value: "hex", options: [["hex", "Hex"], ["HEX", "HEX (upper)"], ["b64", "Base64"]] },
    ...(isFile ? [{ id: "expect", label: "Compare with expected hash", placeholder: "Paste a published checksum" }] : [{ id: "key", label: "HMAC secret (optional)", placeholder: "Leave empty for a plain hash" }]),
  ]);
  let data = null, label = "";
  const ta = html(`<textarea class="solo" spellcheck="false" placeholder="Type or paste text to hash…"></textarea>`);
  if (isFile) {
    dropzone(root, { label: "Drop any file to hash it", onFiles: async (fl) => { const f = fl[0]; label = `${f.name} · ${bytes(f.size)}`; out.innerHTML = `<p class="muted">Hashing ${esc(f.name)}…</p>`; data = await f.arrayBuffer(); run(); } });
  } else {
    ta.value = store.get("in:hash", "hello world");
    root.appendChild(ta);
    ta.addEventListener("input", debounce(() => { store.set("in:hash", ta.value); run(); }, 100));
  }
  const out = html(`<div class="hashes" aria-live="polite"></div>`);
  root.appendChild(out);
  out.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });

  async function run() {
    const src = isFile ? data : utf8(ta.value);
    if (!src) { out.innerHTML = `<p class="muted">Drop a file above. It is read on this device only.</p>`; return; }
    const key = isFile ? "" : ctl.val("key");
    const expect = isFile ? ctl.val("expect").trim().toLowerCase() : "";
    const rows = await Promise.all(ALGOS.map(async (a) => {
      const d = await digest(a, src, key);
      const f = ctl.val("fmt");
      const v = f === "b64" ? b64(d) : f === "HEX" ? hex(d).toUpperCase() : hex(d);
      const match = expect && (hex(d) === expect || b64(d).toLowerCase() === expect);
      return `<div class="hrow ${match ? "match" : ""}"><span class="hname">${key ? "HMAC-" : ""}${a}${match ? " ✓ match" : ""}</span><code>${esc(v)}</code><button class="btn sm" data-copy="${esc(v)}">Copy</button></div>`;
    }));
    const anyMatch = rows.some((r) => r.includes("match\""));
    out.innerHTML = (label ? `<p class="muted">${esc(label)}</p>` : "") + rows.join("") +
      (expect ? `<p class="status ${anyMatch ? "ok" : "bad"}">${anyMatch ? "✓ The file matches the expected checksum." : "✗ No algorithm matches the expected checksum."}</p>` : "");
  }
  root.addEventListener("change", run);
  root.addEventListener("input", (e) => { if (e.target.id === "expect" || e.target.id === "key") run(); });
  run();
}
