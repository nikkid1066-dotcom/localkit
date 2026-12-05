// Encrypt Text / Decrypt Text: AES-256-GCM with a PBKDF2-SHA-256 key (600,000 iterations).
// Format: "LK1." + base64( salt[16] | iv[12] | ciphertext+tag )
import { html, esc, copy, utf8 } from "../ui.js";

const ITER = 600000;
const toB64 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function key(pw, salt) {
  const base = await crypto.subtle.importKey("raw", utf8(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encrypt(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pw, salt), utf8(text)));
  const out = new Uint8Array(28 + ct.length);
  out.set(salt); out.set(iv, 16); out.set(ct, 28);
  return "LK1." + toB64(out);
}
export async function decrypt(blob, pw) {
  const raw = fromB64(blob.trim().replace(/^LK1\./, "").replace(/\s/g, ""));
  if (raw.length < 29) throw new Error("This doesn't look like LOCALKIT encrypted text");
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(16, 28) }, await key(pw, raw.slice(0, 16)), raw.slice(28));
    return new TextDecoder().decode(pt);
  } catch { throw new Error("Wrong password, or the text was changed"); }
}

export const IMPLEMENTED = ["encrypt-text", "decrypt-text"];

export default function mount(root, { tool }) {
  const enc = tool.id === "encrypt-text";
  const el = html(`<div>
    <label class="fld wide"><span>${enc ? "Message" : "Encrypted text (starts with LK1.)"}</span><textarea id="src" rows="6" spellcheck="false" class="${enc ? "" : "mono"}">${enc ? "Meet at the north entrance at 7. Bring the blue folder." : ""}</textarea></label>
    <div class="ctrls"><label class="fld"><span>Password</span><input type="password" id="pw" autocomplete="new-password"></label>
    <label class="fld chk"><input type="checkbox" id="show"><span>Show password</span></label>
    <button class="btn primary" id="go">${enc ? "Encrypt" : "Decrypt"}</button></div>
    <p class="status" id="st" role="status">AES-256-GCM · key from PBKDF2-SHA-256 with ${ITER.toLocaleString()} iterations · runs on this device only.</p>
    <label class="fld wide"><span>${enc ? "Encrypted (safe to paste anywhere)" : "Decrypted message"}</span><textarea id="out" rows="6" readonly class="${enc ? "mono" : ""}"></textarea></label>
    <button class="btn" id="cp">Copy result</button></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  $("#show").onchange = () => ($("#pw").type = $("#show").checked ? "text" : "password");
  $("#cp").onclick = () => copy($("#out").value);
  $("#go").onclick = async () => {
    const st = $("#st");
    if (!$("#pw").value) { st.className = "status bad"; st.textContent = "✗ Enter a password first."; return; }
    st.className = "status"; st.textContent = enc ? "Encrypting…" : "Decrypting…";
    try {
      $("#out").value = enc ? await encrypt($("#src").value, $("#pw").value) : await decrypt($("#src").value, $("#pw").value);
      st.className = "status ok"; st.textContent = enc ? "✓ Encrypted. Anyone with the password can open it in Decrypt Text." : "✓ Decrypted.";
    } catch (e) { $("#out").value = ""; st.className = "status bad"; st.textContent = "✗ " + e.message; }
  };
}
