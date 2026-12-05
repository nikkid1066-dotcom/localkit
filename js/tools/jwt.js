// JWT Decoder / Token Inspector: header + claims, expiry check, HMAC (HS256/384/512) verification.
import { html, esc, debounce, utf8, store } from "../ui.js";

// Sample token signed with secret "localkit-demo-secret" (HS256).
const SAMPLE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQyIiwibmFtZSI6IkFuYSBMaW1hIiwicm9sZSI6ImVkaXRvciIsImlhdCI6MTc2NDgwMDAwMCwiZXhwIjoxOTIyNTY2NDAwfQ.PLACEHOLDER";

const b64urlDecode = (s) => {
  const b = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b + "===".slice((b.length + 3) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
};
const b64urlEncode = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (s) => JSON.parse(new TextDecoder().decode(b64urlDecode(s)));

async function hmac(alg, secret, data) {
  const hash = { HS256: "SHA-256", HS384: "SHA-384", HS512: "SHA-512" }[alg];
  const k = await crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, utf8(data)));
}
export async function signDemo() {
  const [h, p] = SAMPLE.split(".");
  return `${h}.${p}.${b64urlEncode(await hmac("HS256", "localkit-demo-secret", `${h}.${p}`))}`;
}

const TIME_CLAIMS = { exp: "Expires", iat: "Issued at", nbf: "Not before", auth_time: "Authenticated" };
const NAMES = { iss: "Issuer", sub: "Subject", aud: "Audience", jti: "JWT ID", ...TIME_CLAIMS };

export const IMPLEMENTED = ["jwt-decoder", "token-inspector"];

export default async function mount(root) {
  const el = html(`<div>
    <label class="fld wide"><span>Encoded token</span><textarea id="tok" class="mono" rows="4" spellcheck="false"></textarea></label>
    <div id="res" aria-live="polite"></div>
    <label class="fld wide"><span>Secret to verify an HMAC signature (HS256/384/512). The demo token uses <code>localkit-demo-secret</code>.</span><input id="sec" class="mono" autocomplete="off"></label>
    <p id="ver" class="status" role="status"></p></div>`);
  root.appendChild(el);
  const tok = el.querySelector("#tok"), res = el.querySelector("#res"), sec = el.querySelector("#sec"), ver = el.querySelector("#ver");
  tok.value = store.get("in:jwt", "") || (await signDemo());

  const run = async () => {
    const t = tok.value.trim().replace(/^Bearer\s+/i, "");
    store.set("in:jwt", t);
    const parts = t.split(".");
    if (parts.length < 2) { res.innerHTML = `<p class="status bad">✗ A JWT has three parts separated by dots.</p>`; ver.textContent = ""; return; }
    let h, p;
    try { h = dec(parts[0]); p = dec(parts[1]); }
    catch { res.innerHTML = `<p class="status bad">✗ The header or payload is not valid Base64URL JSON.</p>`; ver.textContent = ""; return; }
    const now = Date.now() / 1000;
    let state = `<span class="pill ok">No expiry claim</span>`;
    if (typeof p.exp === "number") state = p.exp < now ? `<span class="pill bad">Expired ${new Date(p.exp * 1000).toLocaleString()}</span>` : `<span class="pill ok">Valid until ${new Date(p.exp * 1000).toLocaleString()}</span>`;
    if (typeof p.nbf === "number" && p.nbf > now) state += ` <span class="pill warn">Not active yet</span>`;
    const claims = Object.entries(p).map(([k, v]) => `<tr><th>${esc(k)}${NAMES[k] ? ` <small>${NAMES[k]}</small>` : ""}</th><td class="mono">${esc(JSON.stringify(v))}${TIME_CLAIMS[k] && typeof v === "number" ? `<br><small>${esc(new Date(v * 1000).toString())}</small>` : ""}</td></tr>`).join("");
    res.innerHTML = `<p>${state} <span class="pill">alg ${esc(h.alg ?? "?")}</span></p>
      <div class="cols"><div><h3>Header</h3><pre class="mono jwt-h">${esc(JSON.stringify(h, null, 2))}</pre></div>
      <div><h3>Payload</h3><pre class="mono jwt-p">${esc(JSON.stringify(p, null, 2))}</pre></div></div>
      <table class="kv">${claims}</table>`;
    if (!sec.value) { ver.className = "status"; ver.textContent = "Enter the secret to verify the signature."; return; }
    if (!/^HS(256|384|512)$/.test(h.alg)) { ver.className = "status"; ver.textContent = `Verifying ${h.alg} needs a public key; HMAC is supported here.`; return; }
    const sig = b64urlEncode(await hmac(h.alg, sec.value, `${parts[0]}.${parts[1]}`));
    const ok = sig === parts[2];
    ver.className = "status " + (ok ? "ok" : "bad");
    ver.textContent = ok ? "✓ Signature verified with this secret." : "✗ Signature does not match this secret.";
  };
  el.addEventListener("input", debounce(run, 120));
  run();
}
