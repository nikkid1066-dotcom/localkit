// v1.5 extras that need their own screen: Base64 to Image (decode a data URI or raw Base64 back into a picture).
import { html, esc, download, toast, store, debounce, bytes } from "../ui.js";

export const IMPLEMENTED = ["base64-to-image"];

const MOUNT = {};
export default function mount(root, { tool }) { return MOUNT[tool.id](root); }

// 8×8 checker PNG as a sample
const SAMPLE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAUUlEQVR42u3XsQ0AIAgEQBe0dBsHckNLHQFJjDaXfP1cB5TaV5jRZphbPQUICAgICCgJejnspAcICAgICCgLsu2BgICAgPxlzg8gICAgoK+gDUnHzvGttSc+AAAAAElFTkSuQmCC";
const SIGS = [["image/png", [0x89, 0x50, 0x4e, 0x47]], ["image/jpeg", [0xff, 0xd8, 0xff]], ["image/gif", [0x47, 0x49, 0x46]], ["image/webp", [0x52, 0x49, 0x46, 0x46], 8, [0x57, 0x45, 0x42, 0x50]], ["image/bmp", [0x42, 0x4d]], ["image/x-icon", [0, 0, 1, 0]], ["image/avif", [0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66], 4]];
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/bmp": "bmp", "image/x-icon": "ico", "image/avif": "avif", "image/svg+xml": "svg" };
function sniff(b) {
  for (const [type, sig, off = 0, sig2] of SIGS) {
    if (type === "image/avif") { if (sig.every((x, i) => b[4 + i] === x)) return type; continue; }
    if (sig.every((x, i) => b[i] === x) && (!sig2 || sig2.every((x, i) => b[off + i] === x))) return type;
  }
  const head = new TextDecoder().decode(b.slice(0, 256)).trim();
  if (/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(head) || /<svg[\s>]/i.test(head)) return "image/svg+xml";
  return null;
}

MOUNT["base64-to-image"] = (root) => {
  const el = html(`<div class="b2i">
    <label class="fld wide"><span>Paste Base64 or a data: URI</span><textarea id="in" class="solo" rows="6" spellcheck="false" placeholder="data:image/png;base64,iVBORw0KGgo… or just the Base64 text"></textarea></label>
    <div class="bar"><button type="button" class="btn ghost sm" id="smp">Load sample</button><button type="button" class="btn ghost sm" id="clr">Clear</button></div>
    <p class="status" role="status" id="st"></p>
    <div id="out" class="b2i-out" aria-live="polite"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), ta = $("#in"), out = $("#out"), st = $("#st");
  let url = null;
  ta.value = store.get("in:b2i", SAMPLE);
  const run = () => {
    if (url) { URL.revokeObjectURL(url); url = null; }
    const raw = ta.value.trim(); store.set("in:b2i", raw.length < 200000 ? raw : "");
    if (!raw) { st.className = "status"; st.textContent = ""; out.innerHTML = `<p class="muted">Paste Base64 above to see the picture. It is decoded on this device only.</p>`; return; }
    const m = /^data:([\w/+.-]+)?(;[^,]*)?,/i.exec(raw);
    let body = m ? raw.slice(m[0].length) : raw, b;
    try {
      if (m && !/;base64/i.test(m[2] || "")) b = new TextEncoder().encode(decodeURIComponent(body));
      else { body = body.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"); while (body.length % 4) body += "="; const s = atob(body); b = Uint8Array.from(s, (c) => c.charCodeAt(0)); }
    } catch { st.className = "status bad"; st.textContent = "✗ That isn't valid Base64."; out.innerHTML = ""; return; }
    const type = sniff(b) || (m && m[1]) || null;
    if (!type || !/^image\//.test(type)) { st.className = "status bad"; st.textContent = `✗ Decoded ${bytes(b.length)}, but it doesn't look like an image${m?.[1] ? ` (says ${m[1]})` : ""}.`; out.innerHTML = ""; return; }
    url = URL.createObjectURL(new Blob([b], { type }));
    out.innerHTML = `<div class="b2i-img"><img alt="Decoded image" src="${url}"></div><div class="bar"><span class="muted" id="meta">${esc(type)} · ${bytes(b.length)}</span><button type="button" class="btn primary" id="dl">Download .${EXT[type] || "img"}</button></div>`;
    const img = out.querySelector("img");
    img.onload = () => { if (img.naturalWidth < 128 && img.naturalHeight < 128) { img.style.width = img.naturalWidth * Math.floor(256 / Math.max(img.naturalWidth, img.naturalHeight)) + "px"; img.style.imageRendering = "pixelated"; } const mt = out.querySelector("#meta"); if (mt) mt.textContent = `${type} · ${img.naturalWidth} × ${img.naturalHeight} px · ${bytes(b.length)}`; };
    img.onerror = () => { st.className = "status bad"; st.textContent = "✗ The data is damaged or the browser can't show this format."; };
    out.querySelector("#dl").onclick = () => download(new Blob([b], { type }), `image.${EXT[type] || "bin"}`, type);
    st.className = "status"; st.textContent = "";
  };
  ta.addEventListener("input", debounce(run, 150));
  $("#smp").onclick = () => { ta.value = SAMPLE; run(); };
  $("#clr").onclick = () => { ta.value = ""; run(); ta.focus(); };
  run();
  return () => { if (url) URL.revokeObjectURL(url); };
};
