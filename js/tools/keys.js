// Keys and secrets, all with Web Crypto: key pairs (PEM / JWK / OpenSSH), SSH keys, RSA keys, JWT signing,
// TOTP codes, passphrases, and password-protected files (AES-256-GCM + PBKDF2).
import { html, esc, copy, download, toast, store, bytes, dropzone, utf8, vendorImport } from "../ui.js";
import { WORDS } from "../lib/wordlist.js";

export const IMPLEMENTED = ["key-pair-generator", "ssh-key-generator", "rsa-key-generator", "jwt-generator-signer", "2fa-code-generator-totp", "passphrase-generator", "encrypt-file", "decrypt-file"];

export default function mount(root, { tool }) {
  const id = tool.id;
  if (id === "jwt-generator-signer") return jwtSigner(root);
  if (id === "2fa-code-generator-totp") return totp(root);
  if (id === "passphrase-generator") return passphrase(root);
  if (id === "encrypt-file" || id === "decrypt-file") return fileCrypt(root, id === "encrypt-file");
  return keyGen(root, id);
}

// ---------- byte helpers ----------
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
const b64u = (u8) => b64(u8).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const u32 = (n) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const pem = (label, der) => `-----BEGIN ${label}-----\n${b64(der).match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`;
const unpem = (t) => { const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]+?)-----END \1-----/.exec(t); if (!m) throw new Error("Paste a PEM block (-----BEGIN … -----)"); return { label: m[1], der: unb64(m[2]) }; };

// SSH wire format
const sshStr = (x) => { const b = typeof x === "string" ? utf8(x) : x; return cat(u32(b.length), b); };
const mpint = (u8) => { let i = 0; while (i < u8.length - 1 && u8[i] === 0) i++; let b = u8.subarray(i); if (b[0] & 0x80) b = cat(Uint8Array.of(0), b); return sshStr(b); };
const CURVE = { "P-256": ["nistp256", 32, "SHA-256"], "P-384": ["nistp384", 48, "SHA-384"], "P-521": ["nistp521", 66, "SHA-512"] };
function sshPublicBlob(jwk) {
  if (jwk.kty === "OKP") return cat(sshStr("ssh-ed25519"), sshStr(unb64u(jwk.x)));
  if (jwk.kty === "RSA") return cat(sshStr("ssh-rsa"), mpint(unb64u(jwk.e)), mpint(unb64u(jwk.n)));
  const [nm] = CURVE[jwk.crv]; return cat(sshStr("ecdsa-sha2-" + nm), sshStr(nm), sshStr(cat(Uint8Array.of(4), unb64u(jwk.x), unb64u(jwk.y))));
}
const sshType = (jwk) => (jwk.kty === "OKP" ? "ssh-ed25519" : jwk.kty === "RSA" ? "ssh-rsa" : "ecdsa-sha2-" + CURVE[jwk.crv][0]);
function sshPrivate(jwk, comment) {
  const pub = sshPublicBlob(jwk), chk = crypto.getRandomValues(new Uint8Array(4));
  let body;
  if (jwk.kty === "OKP") { const x = unb64u(jwk.x); body = cat(sshStr("ssh-ed25519"), sshStr(x), sshStr(cat(unb64u(jwk.d), x))); }
  else if (jwk.kty === "RSA") body = cat(sshStr("ssh-rsa"), mpint(unb64u(jwk.n)), mpint(unb64u(jwk.e)), mpint(unb64u(jwk.d)), mpint(unb64u(jwk.qi)), mpint(unb64u(jwk.p)), mpint(unb64u(jwk.q)));
  else { const [nm] = CURVE[jwk.crv]; body = cat(sshStr("ecdsa-sha2-" + nm), sshStr(nm), sshStr(cat(Uint8Array.of(4), unb64u(jwk.x), unb64u(jwk.y))), mpint(unb64u(jwk.d))); }
  let priv = cat(chk, chk, body, sshStr(comment)); const pad = []; for (let i = 1; (priv.length + pad.length) % 8; i++) pad.push(i); priv = cat(priv, Uint8Array.from(pad));
  const blob = cat(utf8("openssh-key-v1\0"), sshStr("none"), sshStr("none"), sshStr(""), u32(1), sshStr(pub), sshStr(priv));
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64(blob).match(/.{1,70}/g).join("\n")}\n-----END OPENSSH PRIVATE KEY-----\n`;
}
const sha256 = async (u8) => new Uint8Array(await crypto.subtle.digest("SHA-256", u8));
const fingerprint = async (blob) => "SHA256:" + b64(await sha256(blob)).replace(/=+$/, "");

// Minimal DER walker, to turn PKCS#8 / SPKI RSA keys into PKCS#1 ("BEGIN RSA PRIVATE KEY")
function derRead(u8, i = 0) { const tag = u8[i]; let len = u8[i + 1], h = 2; if (len & 0x80) { const n = len & 0x7f; len = 0; for (let k = 0; k < n; k++) len = len * 256 + u8[i + 2 + k]; h = 2 + n; } return { tag, start: i + h, end: i + h + len }; }
function derChildren(u8, node) { const out = []; for (let i = node.start; i < node.end;) { const c = derRead(u8, i); out.push(c); i = c.end; } return out; }
function pkcs8ToPkcs1(der) { const seq = derRead(der); const kids = derChildren(der, seq); const oct = kids[2]; return der.slice(oct.start, oct.end); }
function spkiToPkcs1(der) { const seq = derRead(der); const kids = derChildren(der, seq); const bit = kids[1]; return der.slice(bit.start + 1, bit.end); }

const ALGS = {
  ed25519: { label: "Ed25519 (recommended)", gen: { name: "Ed25519" }, sign: { name: "Ed25519" } },
  "rsa-2048": { label: "RSA 2048", gen: { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" } },
  "rsa-3072": { label: "RSA 3072", gen: { name: "RSASSA-PKCS1-v1_5", modulusLength: 3072, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" } },
  "rsa-4096": { label: "RSA 4096", gen: { name: "RSASSA-PKCS1-v1_5", modulusLength: 4096, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" } },
  "p-256": { label: "ECDSA P-256", gen: { name: "ECDSA", namedCurve: "P-256" } },
  "p-384": { label: "ECDSA P-384", gen: { name: "ECDSA", namedCurve: "P-384" } },
  "p-521": { label: "ECDSA P-521", gen: { name: "ECDSA", namedCurve: "P-521" } },
};

// ---------- Key pair / SSH / RSA generators ----------
function keyGen(root, id) {
  const ssh = id === "ssh-key-generator", rsa = id === "rsa-key-generator";
  const opts = rsa ? ["rsa-2048", "rsa-3072", "rsa-4096"] : ssh ? ["ed25519", "rsa-3072", "rsa-4096", "p-256"] : Object.keys(ALGS);
  const el = html(`<div class="dxw">
    <div class="ctrls"><label class="fld"><span>Key type</span><select id="alg">${opts.map((k) => `<option value="${k}" ${k === (rsa ? "rsa-3072" : "ed25519") ? "selected" : ""}>${ALGS[k].label}</option>`).join("")}</select></label>
      ${rsa ? "" : `<label class="fld grow"><span>Comment (usually your email or machine)</span><input id="cm" value="${esc(store.get("ssh:comment", "me@laptop"))}"></label>`}
      <button class="btn primary" id="go">Generate new keys</button></div>
    <p class="status" id="st" role="status">Keys are made by your browser's Web Crypto and never leave this page.</p>
    <div id="res"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const gen = async () => {
    const k = $("#alg").value, A = ALGS[k], st = $("#st"); st.className = "status"; st.textContent = k.startsWith("rsa") ? "Generating… RSA 4096 can take a few seconds." : "Generating…"; $("#go").disabled = true;
    try {
      const t0 = performance.now(), kp = await crypto.subtle.generateKey(A.gen, true, ["sign", "verify"]);
      const [jwk, jwkPub, p8, spki] = await Promise.all([crypto.subtle.exportKey("jwk", kp.privateKey), crypto.subtle.exportKey("jwk", kp.publicKey), crypto.subtle.exportKey("pkcs8", kp.privateKey), crypto.subtle.exportKey("spki", kp.publicKey)]);
      const comment = $("#cm")?.value.trim() || ""; if (!rsa) store.set("ssh:comment", comment);
      const blob = sshPublicBlob(jwk), sshPub = `${sshType(jwk)} ${b64(blob)}${comment ? " " + comment : ""}\n`, fp = await fingerprint(blob);
      const base = jwk.kty === "OKP" ? "id_ed25519" : jwk.kty === "RSA" ? "id_rsa" : "id_ecdsa";
      const outs = [];
      if (ssh || !rsa) outs.push(["OpenSSH private key", base, sshPrivate(jwk, comment), true], ["OpenSSH public key", base + ".pub", sshPub]);
      outs.push(["Private key (PEM, PKCS#8)", rsa ? "private.pem" : base + ".pkcs8.pem", pem("PRIVATE KEY", new Uint8Array(p8)), true], ["Public key (PEM, SPKI)", rsa ? "public.pem" : base + ".spki.pem", pem("PUBLIC KEY", new Uint8Array(spki))]);
      if (jwk.kty === "RSA") outs.push(["Private key (PEM, PKCS#1 / traditional)", "private.rsa.pem", pem("RSA PRIVATE KEY", pkcs8ToPkcs1(new Uint8Array(p8))), true], ["Public key (PEM, PKCS#1)", "public.rsa.pem", pem("RSA PUBLIC KEY", spkiToPkcs1(new Uint8Array(spki)))]);
      if (!ssh) { const kid = b64u(await sha256(utf8(JSON.stringify(jwkPub)))).slice(0, 16); outs.push(["Private key (JWK)", "private.jwk.json", JSON.stringify({ ...jwk, kid }, null, 2), true], ["Public key (JWK)", "public.jwk.json", JSON.stringify({ ...jwkPub, kid, use: "sig" }, null, 2)]); }
      st.className = "status ok"; st.textContent = `✓ ${A.label} key pair in ${(performance.now() - t0).toFixed(0)} ms · fingerprint ${fp}`;
      $("#res").innerHTML = `${ssh ? `<div class="hint-box"><b>Install</b><ol><li>Save <code>${base}</code> and <code>${base}.pub</code> in <code>~/.ssh/</code></li><li>Run <code>chmod 600 ~/.ssh/${base}</code></li><li>Paste the public key into GitHub → Settings → SSH keys, or into the server's <code>~/.ssh/authorized_keys</code></li></ol><p class="muted small">This private key has no passphrase. Add one with <code>ssh-keygen -p -f ~/.ssh/${base}</code>.</p></div>` : ""}
        <div class="bar"><button class="btn sm primary" id="zip">Download all (.zip)</button></div>
        ${outs.map(([l, n, t, secret], i) => `<section class="pane key-out"><div class="pane-h"><label for="k${i}">${esc(l)} ${secret ? '<span class="warnc small">secret</span>' : ""}</label><span class="pane-a"><button class="btn sm" data-c="${i}">Copy</button><button class="btn sm ghost" data-d="${i}">${esc(n)}</button></span></div><textarea id="${i === 0 ? "out" : "k" + i}" class="mono" readonly rows="${Math.min(14, t.split("\n").length + 1)}" spellcheck="false">${esc(t)}</textarea></section>`).join("")}`;
      $("#res").onclick = (e) => { const c = e.target.dataset.c, d = e.target.dataset.d; if (c) copy(outs[c][2]); if (d) download(outs[d][2], outs[d][1], "application/x-pem-file"); };
      $("#zip").onclick = async () => { const { zipSync } = await vendorImport("fflate.mjs"); download(new Blob([zipSync(Object.fromEntries(outs.map(([, n, t]) => [n, utf8(t)])))], { type: "application/zip" }), (rsa ? "rsa" : base) + "-keys.zip", "application/zip"); };
    } catch (e) { st.className = "status bad"; st.textContent = /Ed25519|not supported|Unrecognized/i.test(e.message + e.name) ? "This browser can't make Ed25519 keys yet. Pick RSA or ECDSA, or update the browser." : "Couldn't generate keys: " + e.message; }
    finally { $("#go").disabled = false; }
  };
  $("#go").onclick = gen; gen();
}

// ---------- JWT signer ----------
const JALG = {
  HS256: { k: "hmac", imp: { name: "HMAC", hash: "SHA-256" } }, HS384: { k: "hmac", imp: { name: "HMAC", hash: "SHA-384" } }, HS512: { k: "hmac", imp: { name: "HMAC", hash: "SHA-512" } },
  RS256: { k: "pk", gen: ALGS["rsa-2048"].gen, imp: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, sig: { name: "RSASSA-PKCS1-v1_5" } },
  PS256: { k: "pk", gen: { ...ALGS["rsa-2048"].gen, name: "RSA-PSS" }, imp: { name: "RSA-PSS", hash: "SHA-256" }, sig: { name: "RSA-PSS", saltLength: 32 } },
  ES256: { k: "pk", gen: { name: "ECDSA", namedCurve: "P-256" }, imp: { name: "ECDSA", namedCurve: "P-256" }, sig: { name: "ECDSA", hash: "SHA-256" } },
  EdDSA: { k: "pk", gen: { name: "Ed25519" }, imp: { name: "Ed25519" }, sig: { name: "Ed25519" } },
};
function jwtSigner(root) {
  const now = Math.floor(Date.now() / 1000);
  const el = html(`<div class="dxw dx-split"><div class="dxw">
    <div class="ctrls"><label class="fld"><span>Algorithm</span><select id="alg">${Object.keys(JALG).map((a) => `<option>${a}</option>`).join("")}</select></label><label class="fld"><span>Expires in</span><select id="exp"><option value="0">No exp</option><option value="900">15 minutes</option><option value="3600" selected>1 hour</option><option value="86400">1 day</option><option value="604800">7 days</option><option value="2592000">30 days</option></select></label><label class="fld chk"><input type="checkbox" id="iat" checked><span>Add iat</span></label></div>
    <label class="fld wide"><span>Payload (claims, JSON)</span><textarea id="pl" class="mono" rows="8" spellcheck="false">${esc(JSON.stringify({ sub: "user_123", name: "Ana Costa", role: "admin", iss: "https://auth.example.com", aud: "my-api" }, null, 2))}</textarea></label>
    <label class="fld wide"><span>Extra header fields (JSON, optional)</span><input id="hd" class="mono" value='{"kid": "key-1"}'></label>
    <div id="keybox"></div></div>
    <div class="dxw"><div class="pane"><div class="pane-h"><label for="out">Signed token</label><span class="pane-a"><button class="btn sm" id="cp">Copy</button></span></div><div id="out" class="jwt-out mono" tabindex="0"></div></div>
    <p class="status" id="st" role="status"></p><table class="kv" id="dec"></table></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  let keys = {}, token = "";
  const keyUi = async () => {
    const a = $("#alg").value, J = JALG[a];
    if (J.k === "hmac") { $("#keybox").innerHTML = `<label class="fld wide"><span>Secret (at least 32 characters for HS256)</span><input id="sec" class="mono" value="${esc(store.get("jwt:secret", "localkit-demo-secret-change-me-please-32+"))}"></label><label class="fld chk"><input type="checkbox" id="secb64"><span>Secret is base64url-encoded</span></label>`; return sign(); }
    if (!keys[a]) keys[a] = await crypto.subtle.generateKey(J.gen, true, ["sign", "verify"]);
    const pub = pem("PUBLIC KEY", new Uint8Array(await crypto.subtle.exportKey("spki", keys[a].publicKey))), jwk = await crypto.subtle.exportKey("jwk", keys[a].publicKey);
    $("#keybox").innerHTML = `<label class="fld wide"><span>Private key (PKCS#8 PEM). A fresh one was made for you; paste your own to replace it.</span><textarea id="priv" class="mono" rows="4" spellcheck="false">${esc(pem("PRIVATE KEY", new Uint8Array(await crypto.subtle.exportKey("pkcs8", keys[a].privateKey))))}</textarea></label>
      <div class="bar"><button class="btn sm ghost" id="newk">New key</button><button class="btn sm ghost" id="cpub">Copy public key (PEM)</button><button class="btn sm ghost" id="cjwk">Copy public JWK</button></div>`;
    $("#newk").onclick = async () => { delete keys[a]; keyUi(); };
    $("#cpub").onclick = () => copy(pub); $("#cjwk").onclick = () => copy(JSON.stringify({ ...jwk, alg: a, use: "sig" }, null, 2));
    sign();
  };
  const sign = async () => {
    const a = $("#alg").value, J = JALG[a], st = $("#st");
    try {
      let payload; try { payload = JSON.parse($("#pl").value); } catch (e) { throw new Error("Payload isn't valid JSON: " + e.message); }
      let extra = {}; if ($("#hd").value.trim()) { try { extra = JSON.parse($("#hd").value); } catch { throw new Error("Extra header isn't valid JSON"); } }
      const t = Math.floor(Date.now() / 1000); if ($("#iat").checked) payload = { ...payload, iat: t }; if (+$("#exp").value) payload = { ...payload, exp: t + +$("#exp").value };
      const header = { alg: a, typ: "JWT", ...extra }, input = b64u(utf8(JSON.stringify(header))) + "." + b64u(utf8(JSON.stringify(payload)));
      let key, sigAlg;
      if (J.k === "hmac") { const s = $("#sec").value; if (!s) throw new Error("Enter a secret"); store.set("jwt:secret", s); key = await crypto.subtle.importKey("raw", $("#secb64").checked ? unb64u(s) : utf8(s), J.imp, false, ["sign"]); sigAlg = "HMAC"; if (!$("#secb64").checked && utf8(s).length < 32 && a === "HS256") st.dataset.weak = "1"; else delete st.dataset.weak; }
      else { const p = unpem($("#priv").value); if (p.label !== "PRIVATE KEY") throw new Error("Use a PKCS#8 key (-----BEGIN PRIVATE KEY-----)"); key = await crypto.subtle.importKey("pkcs8", p.der, J.imp, false, ["sign"]); sigAlg = J.sig; }
      const sig = new Uint8Array(await crypto.subtle.sign(sigAlg, key, utf8(input)));
      token = input + "." + b64u(sig);
      const [h, p, s] = token.split(".");
      $("#out").innerHTML = `<span class="jh">${h}</span>.<span class="jp">${p}</span>.<span class="js">${s}</span>`;
      $("#dec").innerHTML = `<tr><th>Header</th><td class="mono small">${esc(JSON.stringify(header))}</td></tr><tr><th>Payload</th><td class="mono small">${esc(JSON.stringify(payload))}</td></tr>${payload.exp ? `<tr><th>Expires</th><td>${new Date(payload.exp * 1000).toLocaleString()}</td></tr>` : ""}<tr><th>Length</th><td>${token.length} characters</td></tr>`;
      st.className = st.dataset.weak ? "status warnc" : "status ok"; st.textContent = st.dataset.weak ? "⚠ Signed, but secrets under 32 bytes are easy to brute-force." : `✓ Signed with ${a}`;
    } catch (e) { st.className = "status bad"; st.textContent = e.message; $("#out").textContent = "—"; token = ""; }
  };
  el.addEventListener("input", (e) => { if (e.target.id !== "alg") sign(); });
  el.addEventListener("change", (e) => { if (e.target.id === "alg") keyUi(); else sign(); });
  $("#cp").onclick = () => token && copy(token);
  keyUi();
}

// ---------- TOTP ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32enc = (u8) => { let bits = 0, v = 0, s = ""; for (const b of u8) { v = (v << 8) | b; bits += 8; while (bits >= 5) { s += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) s += B32[(v << (5 - bits)) & 31]; return s; };
const b32dec = (s) => { const c = s.toUpperCase().replace(/[\s=-]/g, ""); if (!c || /[^A-Z2-7]/.test(c)) throw new Error("The secret must be base32 (letters A–Z and digits 2–7)"); let bits = 0, v = 0; const o = []; for (const ch of c) { v = (v << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Uint8Array.from(o); };
export async function hotp(secret, counter, digits = 6, hash = "SHA-1") {
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash }, false, ["sign"]);
  const msg = new Uint8Array(8); let c = BigInt(counter); for (let i = 7; i >= 0; i--) { msg[i] = Number(c & 255n); c >>= 8n; }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg)), o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digits).padStart(digits, "0");
}
function totp(root) {
  const el = html(`<div class="dxw dx-split"><div class="dxw">
    <label class="fld wide"><span>Secret (base32) or otpauth:// link</span><input id="sec" class="mono" spellcheck="false" autocomplete="off"></label>
    <div class="ctrls"><label class="fld grow"><span>Account</span><input id="acct" value="ana@example.com"></label><label class="fld grow"><span>Issuer</span><input id="iss" value="LOCALKIT Demo"></label></div>
    <div class="ctrls"><label class="fld"><span>Digits</span><select id="dg"><option>6</option><option>8</option></select></label><label class="fld"><span>Period</span><select id="per"><option value="30">30 s</option><option value="60">60 s</option></select></label><label class="fld"><span>Algorithm</span><select id="hs"><option value="SHA-1">SHA1 (most apps)</option><option value="SHA-256">SHA256</option><option value="SHA-512">SHA512</option></select></label></div>
    <div class="bar"><button class="btn ghost sm" id="new">New random secret</button><button class="btn ghost sm" id="cpu">Copy otpauth:// link</button></div>
    <p class="muted small">Codes are computed here from the secret (RFC 6238). Don't paste the secret of a real account into a computer you don't trust.</p></div>
    <div class="dxw totp-card"><div class="totp-code mono" id="out" aria-live="polite">------</div><div class="totp-bar"><i id="pbar"></i></div><p class="muted" id="left"></p>
      <div class="bar"><button class="btn primary" id="cp">Copy code</button></div><p class="muted small" id="nb"></p><div id="qr" class="totp-qr"></div><p class="status" id="st" role="status"></p></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  $("#sec").value = store.get("totp:demo", "") || b32enc(crypto.getRandomValues(new Uint8Array(20)));
  let timer, code = "", qrFor = "";
  const uri = () => `otpauth://totp/${encodeURIComponent($("#iss").value.trim())}:${encodeURIComponent($("#acct").value.trim())}?secret=${b32enc(b32dec($("#sec").value))}&issuer=${encodeURIComponent($("#iss").value.trim())}&algorithm=${$("#hs").value.replace("-", "")}&digits=${$("#dg").value}&period=${$("#per").value}`;
  const parseUri = () => { const v = $("#sec").value.trim(); if (!v.startsWith("otpauth://")) return; try { const u = new URL(v), q = u.searchParams, label = decodeURIComponent(u.pathname.replace(/^\/+/, "").replace(/^totp\//, "")); if (u.host !== "totp") throw new Error("Only TOTP links are supported (not HOTP)"); $("#sec").value = q.get("secret") || ""; const [i, a] = label.includes(":") ? label.split(":") : [q.get("issuer") || "", label]; $("#iss").value = q.get("issuer") || i; $("#acct").value = a.trim(); if (q.get("digits")) $("#dg").value = q.get("digits"); if (q.get("period")) $("#per").value = q.get("period"); if (q.get("algorithm")) $("#hs").value = q.get("algorithm").toUpperCase().replace("SHA", "SHA-"); } catch (e) { $("#st").className = "status bad"; $("#st").textContent = e.message; } };
  const tick = async () => {
    try {
      const sec = b32dec($("#sec").value), per = +$("#per").value, d = +$("#dg").value, hs = $("#hs").value, t = Date.now() / 1000, ctr = Math.floor(t / per);
      code = await hotp(sec, ctr, d, hs); const next = await hotp(sec, ctr + 1, d, hs), left = per - (t % per);
      $("#out").textContent = code.replace(d === 6 ? /(\d{3})(\d{3})/ : /(\d{4})(\d{4})/, "$1 $2"); $("#pbar").style.width = (left / per) * 100 + "%"; $("#pbar").classList.toggle("low", left < 6);
      $("#left").textContent = `${Math.ceil(left)} s left`; $("#nb").textContent = `Next code: ${next}`;
      if (sec.length < 10) { $("#st").className = "status warnc"; $("#st").textContent = "⚠ Secrets shorter than 80 bits (16 base32 characters) are weak."; } else if ($("#st").classList.contains("bad") || $("#st").classList.contains("warnc")) { $("#st").className = "status"; $("#st").textContent = ""; }
      const u = uri(); if (u !== qrFor) { qrFor = u; drawQr(u); }
    } catch (e) { $("#out").textContent = "------"; $("#st").className = "status bad"; $("#st").textContent = e.message; }
  };
  const drawQr = async (text) => { try { const { qrMatrix } = await import("./codes.js"); const m = await qrMatrix(text, "M"), q = 4, s = m.n + q * 2; let p = ""; for (let r = 0; r < m.n; r++) for (let c = 0; c < m.n; c++) if (m.dark(r, c)) p += `M${c + q} ${r + q}h1v1h-1z`; $("#qr").innerHTML = `<svg viewBox="0 0 ${s} ${s}" width="200" height="200" role="img" aria-label="Setup QR code"><rect width="${s}" height="${s}" fill="#fff"/><path d="${p}" fill="#000"/></svg><p class="muted small">Scan with Google Authenticator, Authy, 1Password… to add this account.</p>`; } catch { $("#qr").textContent = ""; } };
  el.addEventListener("input", (e) => { if (e.target.id === "sec") parseUri(); tick(); });
  el.addEventListener("change", tick);
  $("#new").onclick = () => { $("#sec").value = b32enc(crypto.getRandomValues(new Uint8Array(20))); tick(); };
  $("#cpu").onclick = () => { try { copy(uri()); } catch (e) { toast(e.message); } };
  $("#cp").onclick = () => code && copy(code);
  tick(); timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
}

// ---------- Passphrase ----------
function passphrase(root) {
  const el = html(`<div class="dxw">
    <div class="ctrls"><label class="fld"><span>Words</span><input type="range" id="n" min="3" max="12" value="${store.get("pp:n", 6)}"><output id="nv"></output></label>
      <label class="fld"><span>Separator</span><select id="sep"><option value="-">Hyphen -</option><option value=" ">Space</option><option value=".">Dot .</option><option value="_">Underscore _</option><option value="">None</option><option value="rand">Random digit/symbol</option></select></label>
      <label class="fld"><span>Letters</span><select id="cs"><option value="lower">lowercase</option><option value="title">Title Case</option><option value="one">One random word in CAPS</option></select></label>
      <label class="fld chk"><input type="checkbox" id="num"><span>Add a number</span></label><label class="fld chk"><input type="checkbox" id="sym"><span>Add a symbol</span></label>
      <label class="fld"><span>How many</span><select id="cnt"><option>1</option><option selected>5</option><option>10</option><option>25</option></select></label></div>
    <div class="bar"><button class="btn primary" id="go">Generate</button><span class="muted" id="ent"></span></div>
    <div id="out" class="pp-list"></div>
    <p class="muted small">Words come from the 2048-word BIP-39 list (11 bits each), picked with crypto.getRandomValues. Nothing is stored or sent.</p></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const rnd = (n) => { const lim = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
  const SYM = "!@#$%^&*?+=", SEPS = "0123456789" + SYM;
  const one = () => {
    const n = +$("#n").value, cs = $("#cs").value, sepK = $("#sep").value; let w = Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]);
    if (cs === "title") w = w.map((x) => x[0].toUpperCase() + x.slice(1)); if (cs === "one") { const i = rnd(n); w[i] = w[i].toUpperCase(); }
    if ($("#num").checked) { const i = rnd(n); w[i] += rnd(100); } if ($("#sym").checked) { const i = rnd(n); w[i] += SYM[rnd(SYM.length)]; }
    return sepK === "rand" ? w.reduce((s, x, i) => (i ? s + SEPS[rnd(SEPS.length)] + x : x), "") : w.join(sepK);
  };
  const bits = () => { const n = +$("#n").value; let b = n * 11; if ($("#cs").value === "one") b += Math.log2(n); if ($("#num").checked) b += Math.log2(100) + Math.log2(n); if ($("#sym").checked) b += Math.log2(SYM.length) + Math.log2(n); if ($("#sep").value === "rand") b += (n - 1) * Math.log2(SEPS.length); return b; };
  const crack = (b) => { const s = 2 ** (b - 1) / 1e10; const y = s / 31557600; return y > 1e12 ? "longer than the age of the universe" : y > 1e6 ? `${(y / 1e6).toFixed(0)} million years` : y > 1 ? `${y.toFixed(0)} years` : s > 86400 ? `${(s / 86400).toFixed(0)} days` : s > 3600 ? `${(s / 3600).toFixed(0)} hours` : "under an hour"; };
  const gen = () => {
    store.set("pp:n", +$("#n").value); $("#nv").textContent = $("#n").value;
    const list = Array.from({ length: +$("#cnt").value }, one), b = bits();
    $("#ent").innerHTML = `<b>${b.toFixed(0)} bits</b> of entropy · ${b < 50 ? '<span class="warnc">weak</span>' : b < 70 ? "good" : b < 90 ? '<span class="okc">strong</span>' : '<span class="okc">very strong</span>'} · ~${crack(b)} at 10 billion guesses/second`;
    $("#out").innerHTML = list.map((p, i) => `<div class="pp-row"><code class="mono">${esc(p)}</code><button class="btn sm" data-i="${i}">Copy</button></div>`).join("");
    $("#out").onclick = (e) => { const i = e.target.dataset.i; if (i != null) copy(list[i]); };
  };
  el.addEventListener("input", gen); $("#go").onclick = gen; gen();
}

// ---------- File encryption ----------
// Format: "LKF1" | iterations u32 BE | salt[16] | iv[12] | AES-256-GCM( nameLen u16 BE | name UTF-8 | file bytes )
const MAGIC = utf8("LKF1"), ITER = 600000;
async function fkey(pw, salt, iter) { const base = await crypto.subtle.importKey("raw", utf8(pw), "PBKDF2", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
export async function encryptFile(file, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), name = utf8(file.name).slice(0, 1000);
  const plain = cat(Uint8Array.of(name.length >> 8, name.length & 255), name, new Uint8Array(await file.arrayBuffer()));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await fkey(pw, salt, ITER), plain));
  return new Blob([MAGIC, u32(ITER), salt, iv, ct], { type: "application/octet-stream" });
}
export async function decryptFile(buf, pw) {
  const u8 = new Uint8Array(buf);
  if (u8.length < 36 || String.fromCharCode(...u8.subarray(0, 4)) !== "LKF1") throw new Error("This isn't a file made by LOCALKIT Encrypt File (it doesn't start with LKF1).");
  const iter = new DataView(buf).getUint32(4), salt = u8.subarray(8, 24), iv = u8.subarray(24, 36);
  let plain; try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await fkey(pw, salt, iter), u8.subarray(36))); } catch { throw new Error("Wrong password, or the file was changed or damaged."); }
  const nl = (plain[0] << 8) | plain[1];
  return { name: new TextDecoder().decode(plain.subarray(2, 2 + nl)) || "decrypted", data: plain.subarray(2 + nl) };
}
function fileCrypt(root, enc) {
  const el = html(`<div class="dxw"><div class="drop-slot"></div><div class="bar"><span class="muted" id="fn">No file chosen</span>${enc ? '<button class="btn ghost sm" id="smp">Sample file</button>' : '<button class="btn ghost sm" id="smp">Sample (password: localkit)</button>'}</div>
    <div class="ctrls"><label class="fld grow"><span>Password</span><input type="password" id="pw" autocomplete="new-password"></label>${enc ? '<label class="fld grow"><span>Repeat password</span><input type="password" id="pw2" autocomplete="new-password"></label>' : ""}<label class="fld chk"><input type="checkbox" id="show"><span>Show</span></label></div>
    <div class="bar"><button class="btn primary" id="go" disabled>${enc ? "Encrypt" : "Decrypt"}</button><span class="muted small" id="pws"></span></div>
    <p class="status" id="out" role="status">${enc ? "AES-256-GCM, key from your password with PBKDF2-SHA-256 (600,000 rounds). The result is a .enc file only Decrypt File (with the password) can open. There's no way to recover a forgotten password." : "Open a .enc file made with Encrypt File and enter its password."}</p></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  let file = null;
  const ready = () => { $("#go").disabled = !file || !$("#pw").value || (enc && $("#pw").value !== $("#pw2").value); if (enc) { const p = $("#pw").value; $("#pws").textContent = !p ? "" : $("#pw2").value && p !== $("#pw2").value ? "Passwords don't match" : p.length < 10 ? "Short password: use 10+ characters or a passphrase" : ""; } };
  const pick = (f) => { file = f; $("#fn").textContent = `${f.name} · ${bytes(f.size)}`; if (f.size > 1.5 * 1024 ** 3) { file = null; $("#out").className = "status bad"; $("#out").textContent = "Files over 1.5 GB don't fit in browser memory."; } ready(); };
  dropzone(el.querySelector(".drop-slot"), { label: enc ? "Drop the file to lock" : "Drop the .enc file", accept: enc ? "" : ".enc", onFiles: (f) => pick(f[0]) });
  el.addEventListener("input", ready);
  $("#show").onchange = () => el.querySelectorAll("input[type=password], input.pwv").forEach((i) => { i.type = $("#show").checked ? "text" : "password"; i.classList.add("pwv"); });
  $("#smp").onclick = async () => { const f = new File([`Secret notes from LOCALKIT\nCreated ${new Date().toISOString()}\n`], "notes.txt", { type: "text/plain" }); if (enc) pick(f); else { const b = await encryptFile(f, "localkit"); pick(new File([b], "notes.txt.enc")); $("#pw").value = "localkit"; ready(); } };
  $("#go").onclick = async () => {
    const st = $("#out"); st.className = "status"; st.textContent = enc ? "Encrypting…" : "Decrypting…"; $("#go").disabled = true;
    try {
      if (enc) { const b = await encryptFile(file, $("#pw").value); await download(b, file.name + ".enc", "application/octet-stream"); st.className = "status ok"; st.textContent = `✓ ${file.name}.enc saved (${bytes(b.size)}). Keep the password safe: without it the file can't be opened.`; }
      else { const r = await decryptFile(await file.arrayBuffer(), $("#pw").value); await download(new Blob([r.data]), r.name, "application/octet-stream"); st.className = "status ok"; st.textContent = `✓ Decrypted ${r.name} (${bytes(r.data.length)}). The file was not changed since it was encrypted.`; }
    } catch (e) { st.className = "status bad"; st.textContent = e.message; } finally { ready(); }
  };
}
