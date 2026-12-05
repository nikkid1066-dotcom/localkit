// PDF password security, written for LOCALKIT so it runs anywhere (no WebAssembly download).
// Reads: RC4 40/128-bit (R2-R4), AES-128 (R4) and AES-256 (R5/R6). Writes: AES-256 (R6), the current standard.
// Works on pdf-lib's object model: objects are decrypted as the parser reads them, so object streams parse correctly.
import { pdfLib } from "./pdf-core.js";

// ---------- small sync primitives ----------
function md5(bytes) {
  const K = new Int32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0;
  const len = bytes.length, n = ((len + 8) >> 6) + 1, w = new Int32Array(n * 16);
  for (let i = 0; i < len; i++) w[i >> 2] |= bytes[i] << ((i % 4) * 8);
  w[len >> 2] |= 0x80 << ((len % 4) * 8);
  w[n * 16 - 2] = (len * 8) | 0; w[n * 16 - 1] = Math.floor(len / 0x20000000);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  for (let o = 0; o < w.length; o += 16) {
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g; const r = i >> 4;
      if (r === 0) { f = (b & c) | (~b & d); g = i; } else if (r === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; } else if (r === 2) { f = b ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = b;
      const x = (a + f + K[i] + w[o + g]) | 0, s = S[r * 4 + (i % 4)];
      b = (b + ((x << s) | (x >>> (32 - s)))) | 0; a = t;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  const out = new Uint8Array(16);
  [a0, b0, c0, d0].forEach((v, i) => { for (let k = 0; k < 4; k++) out[i * 4 + k] = (v >>> (8 * k)) & 255; });
  return out;
}
function rc4(key, data) {
  const s = new Uint8Array(256); for (let i = 0; i < 256; i++) s[i] = i;
  for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
  const out = new Uint8Array(data.length);
  for (let k = 0, i = 0, j = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]]; out[k] = data[k] ^ s[(s[i] + s[j]) & 255]; }
  return out;
}
// AES (FIPS-197), table based, encrypt + decrypt, 128/256-bit keys.
const SBOX = new Uint8Array(256), INV = new Uint8Array(256);
(() => { let p = 1, q = 1; do { p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 0xff; if (q & 0x80) q ^= 0x09; const x = q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4)); SBOX[p] = (x ^ 0x63) & 0xff; } while (p !== 1); SBOX[0] = 0x63; for (let i = 0; i < 256; i++) INV[SBOX[i]] = i; })();
const xt = (b) => ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff;
const mul = (a, b) => { let r = 0; while (b) { if (b & 1) r ^= a; a = xt(a); b >>= 1; } return r; };
function expandKey(key) {
  const nk = key.length / 4, nr = nk + 6, w = new Uint8Array(16 * (nr + 1)); w.set(key);
  let rcon = 1;
  for (let i = nk; i < 4 * (nr + 1); i++) {
    let t = w.slice((i - 1) * 4, i * 4);
    if (i % nk === 0) { t = new Uint8Array([SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]); rcon = xt(rcon); } else if (nk > 6 && i % nk === 4) t = t.map((b) => SBOX[b]);
    for (let k = 0; k < 4; k++) w[i * 4 + k] = w[(i - nk) * 4 + k] ^ t[k];
  }
  return { w, nr };
}
function encBlock({ w, nr }, inp) {
  const s = inp.slice(0, 16); for (let i = 0; i < 16; i++) s[i] ^= w[i];
  for (let r = 1; r <= nr; r++) {
    for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
    const t = s.slice(); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) s[c * 4 + rr] = t[((c + rr) % 4) * 4 + rr];
    if (r < nr) for (let c = 0; c < 4; c++) { const a = s.slice(c * 4, c * 4 + 4); s[c * 4] = xt(a[0]) ^ xt(a[1]) ^ a[1] ^ a[2] ^ a[3]; s[c * 4 + 1] = a[0] ^ xt(a[1]) ^ xt(a[2]) ^ a[2] ^ a[3]; s[c * 4 + 2] = a[0] ^ a[1] ^ xt(a[2]) ^ xt(a[3]) ^ a[3]; s[c * 4 + 3] = xt(a[0]) ^ a[0] ^ a[1] ^ a[2] ^ xt(a[3]); }
    for (let i = 0; i < 16; i++) s[i] ^= w[r * 16 + i];
  }
  return s;
}
function decBlock({ w, nr }, inp) {
  const s = inp.slice(0, 16); for (let i = 0; i < 16; i++) s[i] ^= w[nr * 16 + i];
  for (let r = nr - 1; r >= 0; r--) {
    const t = s.slice(); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) s[((c + rr) % 4) * 4 + rr] = t[c * 4 + rr];
    for (let i = 0; i < 16; i++) s[i] = INV[s[i]];
    for (let i = 0; i < 16; i++) s[i] ^= w[r * 16 + i];
    if (r > 0) for (let c = 0; c < 4; c++) { const a = s.slice(c * 4, c * 4 + 4); s[c * 4] = mul(a[0], 14) ^ mul(a[1], 11) ^ mul(a[2], 13) ^ mul(a[3], 9); s[c * 4 + 1] = mul(a[0], 9) ^ mul(a[1], 14) ^ mul(a[2], 11) ^ mul(a[3], 13); s[c * 4 + 2] = mul(a[0], 13) ^ mul(a[1], 9) ^ mul(a[2], 14) ^ mul(a[3], 11); s[c * 4 + 3] = mul(a[0], 11) ^ mul(a[1], 13) ^ mul(a[2], 9) ^ mul(a[3], 14); }
  }
  return s;
}
function cbcEncrypt(key, iv, data, pad = true) {
  const k = expandKey(key), pl = pad ? 16 - (data.length % 16) : 0;
  const src = new Uint8Array(data.length + pl); src.set(data); src.fill(pl, data.length);
  const out = new Uint8Array(src.length); let prev = iv;
  for (let o = 0; o < src.length; o += 16) { const b = src.slice(o, o + 16); for (let i = 0; i < 16; i++) b[i] ^= prev[i]; prev = encBlock(k, b); out.set(prev, o); }
  return out;
}
function cbcDecrypt(key, iv, data, unpad = true) {
  const k = expandKey(key), n = data.length - (data.length % 16), out = new Uint8Array(n); let prev = iv;
  for (let o = 0; o < n; o += 16) { const b = data.subarray(o, o + 16), p = decBlock(k, b); for (let i = 0; i < 16; i++) out[o + i] = p[i] ^ prev[i]; prev = b; }
  if (!unpad || !n) return out;
  const pl = out[n - 1];
  return pl >= 1 && pl <= 16 ? out.subarray(0, n - pl) : out;
}
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const sha = async (alg, d) => new Uint8Array(await crypto.subtle.digest(alg, d));
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const PAD = new Uint8Array([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
const latin1 = (s) => Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 255));
const padPw = (pw) => { const b = latin1(pw).slice(0, 32); return cat(b, PAD.slice(0, 32 - b.length)); };
const utf8pw = (pw) => new TextEncoder().encode(pw.normalize("NFKC")).slice(0, 127);
const le32 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);

// Algorithm 2.B (ISO 32000-2): the hash behind AES-256 passwords.
async function hash2B(pw, salt, udata, R) {
  let K = await sha("SHA-256", cat(pw, salt, udata));
  if (R < 6) return K;
  for (let i = 0; ; ) {
    const unit = cat(pw, K, udata), K1 = new Uint8Array(unit.length * 64);
    for (let r = 0; r < 64; r++) K1.set(unit, r * unit.length);
    const E = cbcEncrypt(K.slice(0, 16), K.slice(16, 32), K1, false);
    let sum = 0; for (let k = 0; k < 16; k++) sum += E[k];
    K = await sha(["SHA-256", "SHA-384", "SHA-512"][sum % 3], E);
    i++;
    if (i >= 64 && E[E.length - 1] <= i - 32) break;
  }
  return K.slice(0, 32);
}

// ---------- reading the Encrypt dictionary ----------
const PERM_BITS = [[3, "print", "Print"], [12, "printHigh", "Print in high quality"], [4, "modify", "Change the document"], [11, "assemble", "Insert, rotate or delete pages"], [5, "copy", "Copy text and images"], [10, "access", "Extract text for accessibility"], [6, "annotate", "Add comments"], [9, "fill", "Fill in forms"]];
export const PERMISSIONS = PERM_BITS.map(([bit, id, label]) => ({ bit, id, label }));
export function decodePerms(P) { return Object.fromEntries(PERM_BITS.map(([bit, id]) => [id, !!(P & (1 << (bit - 1)))])); }

function readEnc(P, ctx) {
  const enc = ctx.lookup(ctx.trailerInfo.Encrypt);
  if (!enc) return null;
  const get = (k) => enc.get(P.PDFName.of(k));
  const num = (k, d) => { const v = ctx.lookup(get(k)); return v ? v.asNumber() : d; };
  const str = (k) => { const v = ctx.lookup(get(k)); return v ? v.asBytes() : new Uint8Array(0); };
  const filter = ctx.lookup(get("Filter"))?.asString?.() || ctx.lookup(get("Filter"))?.toString();
  const V = num("V", 0), R = num("R", 2);
  let method = V >= 5 ? "AESV3" : V === 4 ? "V2" : "RC4";
  let encMeta = true;
  const em = ctx.lookup(get("EncryptMetadata")); if (em && em.asBoolean && !em.asBoolean()) encMeta = false;
  let stm = method, str_ = method;
  if (V >= 4) {
    const cf = ctx.lookup(get("CF"));
    const cfm = (name) => { if (!name || name === "/Identity") return "Identity"; const f = cf && ctx.lookup(cf.get(P.PDFName.of(name.slice(1)))); const m = f && ctx.lookup(f.get(P.PDFName.of("CFM"))); return m ? m.toString().slice(1) : "None"; };
    stm = cfm(ctx.lookup(get("StmF"))?.toString()); str_ = cfm(ctx.lookup(get("StrF"))?.toString());
    method = stm === "None" ? "Identity" : stm;
  }
  const idArr = ctx.lookup(ctx.trailerInfo.ID);
  const id0 = idArr ? ctx.lookup(idArr.get(0)).asBytes() : new Uint8Array(0);
  return { filter, V, R, P: num("P", -1) | 0, len: num("Length", 40), O: str("O"), U: str("U"), OE: str("OE"), UE: str("UE"), Perms: str("Perms"), id0, stm, str: str_, method, encMeta, encRef: ctx.trailerInfo.Encrypt };
}
export function describeMethod(e) {
  if (!e) return "Not encrypted";
  if (e.R >= 5) return "AES-256";
  if (e.method === "AESV2") return "AES-128";
  return `RC4 ${e.R === 2 ? 40 : e.len}-bit`;
}

// Returns { key, owner } if the password opens the file, else null.
async function authenticate(e, password) {
  if (e.R >= 5) {
    const pw = utf8pw(password);
    const U = e.U.slice(0, 48), O = e.O.slice(0, 48);
    if (eq(await hash2B(pw, O.slice(32, 40), U, e.R), O.slice(0, 32))) return { key: cbcDecrypt(await hash2B(pw, O.slice(40, 48), U, e.R), new Uint8Array(16), e.OE, false), owner: true };
    if (eq(await hash2B(pw, U.slice(32, 40), new Uint8Array(0), e.R), U.slice(0, 32))) return { key: cbcDecrypt(await hash2B(pw, U.slice(40, 48), new Uint8Array(0), e.R), new Uint8Array(16), e.UE, false), owner: false };
    return null;
  }
  const n = e.R === 2 ? 5 : e.len / 8;
  const userKey = (pwBytes) => {
    let h = md5(cat(pwBytes, e.O.slice(0, 32), le32(e.P), e.id0, e.R >= 4 && !e.encMeta ? new Uint8Array([255, 255, 255, 255]) : new Uint8Array(0)));
    if (e.R >= 3) for (let i = 0; i < 50; i++) h = md5(h.slice(0, n));
    return h.slice(0, n);
  };
  const checkUser = (key) => {
    if (e.R === 2) return eq(rc4(key, PAD), e.U.slice(0, 32));
    let x = rc4(key, md5(cat(PAD, e.id0)));
    for (let i = 1; i <= 19; i++) x = rc4(key.map((b) => b ^ i), x);
    return eq(x.slice(0, 16), e.U.slice(0, 16));
  };
  // owner password → recover the user password
  let ok = md5(padPw(password));
  if (e.R >= 3) for (let i = 0; i < 50; i++) ok = md5(ok);
  ok = ok.slice(0, n);
  let up = e.O.slice(0, 32);
  if (e.R === 2) up = rc4(ok, up); else for (let i = 19; i >= 0; i--) up = rc4(ok.map((b) => b ^ i), up);
  const kOwner = userKey(up);
  if (checkUser(kOwner)) return { key: kOwner, owner: true };
  const kUser = userKey(padPw(password));
  if (checkUser(kUser)) return { key: kUser, owner: false };
  return null;
}

function objectKey(e, key, num, gen, aes) {
  if (e.R >= 5) return key;
  const h = md5(cat(key, new Uint8Array([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255]), aes ? latin1("sAlT") : new Uint8Array(0)));
  return h.slice(0, Math.min(key.length + 5, 16));
}
function decryptBytes(e, key, num, gen, data, kind) {
  const m = kind === "str" ? e.str : e.stm;
  if (m === "Identity") return data;
  const aes = e.R >= 5 || m === "AESV2" || m === "AESV3";
  const k = objectKey(e, key, num, gen, aes);
  if (!aes) return rc4(k, data);
  if (data.length < 32) return data.length === 16 ? new Uint8Array(0) : data; // just an IV
  return cbcDecrypt(k, data.slice(0, 16), data.subarray(16));
}

// ---------- open an encrypted PDF ----------
let hook = null, patched = false;
async function patch() {
  const P = await pdfLib();
  if (patched) return P;
  patched = true;
  const assign = P.PDFContext.prototype.assign;
  P.PDFContext.prototype.assign = function (ref, obj) { if (hook && hook.ctx === this && !hook.inObjStm) hook.fix(ref, obj); return assign.call(this, ref, obj); };
  // Object streams are parsed straight away and never assigned: decrypt them here, keyed by the header just read.
  const header = P.PDFParser.prototype.parseIndirectObjectHeader;
  P.PDFParser.prototype.parseIndirectObjectHeader = function (...a) { const ref = header.apply(this, a); if (hook) hook.lastRef = ref; return ref; };
  const forStream = P.PDFObjectStreamParser.forStream;
  P.PDFObjectStreamParser.forStream = function (raw, ...a) { if (hook && !hook.inObjStm && hook.lastRef) hook.fix(hook.lastRef, raw); return forStream.call(this, raw, ...a); };
  const parse = P.PDFObjectStreamParser.prototype.parseIntoContext;
  P.PDFObjectStreamParser.prototype.parseIntoContext = async function (...a) { if (hook) hook.inObjStm++; try { return await parse.apply(this, a); } finally { if (hook) hook.inObjStm--; } };
  return P;
}

/** Look at a file's security without a password. Returns null when it is not encrypted. */
export async function encryptionInfo(bytes) {
  const P = await patch();
  const ctx = await quietParse(P, bytes);
  const e = readEnc(P, ctx);
  if (!e) return null;
  return { ...e, label: describeMethod(e), perms: decodePerms(e.P), needsPassword: !(await authenticate(e, "")) };
}
async function quietParse(P, bytes) {
  const warn = console.warn, log = console.log; console.warn = console.log = () => {};
  try { return await P.PDFParser.forBytesWithOptions(bytes, 100, false).parseDocument(); } finally { console.warn = warn; console.log = log; }
}

/** Open a password-protected PDF and return a decrypted pdf-lib document (Encrypt removed). */
export async function openDecrypted(bytes, password = "") {
  const P = await patch();
  const first = await quietParse(P, bytes);
  const e = readEnc(P, first);
  if (!e) return { doc: await P.PDFDocument.load(bytes, { updateMetadata: false }), info: null };
  if (e.filter && !/Standard/.test(e.filter)) throw new Error("This PDF uses certificate security, which needs the recipient's private key. Only password protection can be removed here.");
  const auth = await authenticate(e, password);
  if (!auth) throw new Error(password ? "Wrong password" : "This PDF needs a password to open. Enter it above.");
  const encNum = e.encRef?.objectNumber;
  const fixVal = (v, num, gen) => {
    if (v instanceof P.PDFString || v instanceof P.PDFHexString) return P.PDFHexString.of(hex(decryptBytes(e, auth.key, num, gen, v.asBytes(), "str")));
    if (v instanceof P.PDFDict) { for (const [k, x] of v.entries()) { const y = fixVal(x, num, gen); if (y !== x) v.set(k, y); } return v; }
    if (v instanceof P.PDFArray) { for (let i = 0; i < v.size(); i++) { const x = v.get(i), y = fixVal(x, num, gen); if (y !== x) v.set(i, y); } return v; }
    return v;
  };
  const ctxs = [];
  hook = {
    ctx: null, inObjStm: 0,
    fix(ref, obj) {
      const num = ref.objectNumber, gen = ref.generationNumber;
      if (num === encNum) return;
      if (obj instanceof P.PDFRawStream) {
        const type = obj.dict.get(P.PDFName.of("Type"))?.toString();
        if (type === "/XRef") return;
        fixVal(obj.dict, num, gen);
        if (type === "/Metadata" && !e.encMeta) return;
        obj.contents = decryptBytes(e, auth.key, num, gen, obj.contents, "stm");
      } else if (obj instanceof P.PDFDict || obj instanceof P.PDFArray) fixVal(obj, num, gen);
      else if (obj instanceof P.PDFString || obj instanceof P.PDFHexString) { /* bare indirect strings: rare, replaced below */ ctxs.push([ref, fixVal(obj, num, gen)]); }
    },
  };
  // Give the hook the context the parser creates.
  const create = P.PDFContext.create;
  P.PDFContext.create = function (...a) { const c = create.apply(this, a); if (hook && !hook.ctx) hook.ctx = c; return c; };
  let ctx;
  try { ctx = await quietParse(P, bytes); } finally { P.PDFContext.create = create; hook = null; }
  for (const [ref, v] of ctxs) ctx.assign(ref, v);
  if (ctx.trailerInfo.Encrypt) { ctx.delete(ctx.trailerInfo.Encrypt); delete ctx.trailerInfo.Encrypt; }
  const doc = await rebuild(P, ctx);
  return { doc, info: { ...e, label: describeMethod(e), perms: decodePerms(e.P), owner: auth.owner } };
}
async function rebuild(P, ctx) {
  // Serialize the decrypted context, then load it as a normal document.
  const bytes = await P.PDFWriter.forContext(ctx, 50).serializeToBuffer();
  return P.PDFDocument.load(bytes, { updateMetadata: false });
}
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

// ---------- write an AES-256 (R6) encrypted PDF ----------
/**
 * doc: a pdf-lib document (not encrypted). Returns encrypted bytes.
 * perms: { print, printHigh, modify, assemble, copy, access, annotate, fill } booleans.
 */
export async function encryptDocument(doc, { userPassword = "", ownerPassword = "", perms = {} }) {
  const P = await pdfLib();
  // Re-load from plain bytes so every stream is raw and nothing sits in an object stream.
  const plain = await doc.save({ useObjectStreams: false });
  const d = await P.PDFDocument.load(plain, { updateMetadata: false });
  const ctx = d.context;
  const owner = utf8pw(ownerPassword || userPassword || hex(rand(16))), user = utf8pw(userPassword);
  const fileKey = rand(32);
  let Pv = 0xfffff0c0 | 0; for (const [bit, id] of PERM_BITS) if (perms[id] !== false) Pv |= 1 << (bit - 1);
  const uvs = rand(8), uks = rand(8), U = cat(await hash2B(user, uvs, new Uint8Array(0), 6), uvs, uks);
  const UE = cbcEncrypt(await hash2B(user, uks, new Uint8Array(0), 6), new Uint8Array(16), fileKey, false);
  const ovs = rand(8), oks = rand(8), O = cat(await hash2B(owner, ovs, U, 6), ovs, oks);
  const OE = cbcEncrypt(await hash2B(owner, oks, U, 6), new Uint8Array(16), fileKey, false);
  const permsBlock = cat(le32(Pv), new Uint8Array([255, 255, 255, 255]), latin1("Tadb"), rand(4));
  const Perms = encBlock(expandKey(fileKey), permsBlock);
  const encStr = (b) => P.PDFHexString.of(hex(aesWithIv(fileKey, b)));
  const fixVal = (v) => {
    if (v instanceof P.PDFString || v instanceof P.PDFHexString) return encStr(v.asBytes());
    if (v instanceof P.PDFDict) { for (const [k, x] of v.entries()) { const y = fixVal(x); if (y !== x) v.set(k, y); } return v; }
    if (v instanceof P.PDFArray) { for (let i = 0; i < v.size(); i++) { const x = v.get(i), y = fixVal(x); if (y !== x) v.set(i, y); } return v; }
    return v;
  };
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof P.PDFRawStream) { fixVal(obj.dict); obj.contents = aesWithIv(fileKey, obj.contents); }
    else if (obj instanceof P.PDFStream) { const raw = P.PDFRawStream.of(obj.dict, aesWithIv(fileKey, obj.getContents())); fixVal(raw.dict); ctx.assign(ref, raw); }
    else if (obj instanceof P.PDFDict || obj instanceof P.PDFArray) fixVal(obj);
    else if (obj instanceof P.PDFString || obj instanceof P.PDFHexString) ctx.assign(ref, fixVal(obj));
  }
  const N = (s) => P.PDFName.of(s);
  const stdCF = ctx.obj({ CFM: "AESV3", AuthEvent: "DocOpen", Length: 32 });
  const enc = ctx.obj({ Filter: "Standard", V: 5, R: 6, Length: 256, P: Pv, StmF: "StdCF", StrF: "StdCF" });
  enc.set(N("CF"), ctx.obj({ StdCF: stdCF }));
  for (const [k, b] of [["O", O], ["U", U], ["OE", OE], ["UE", UE], ["Perms", Perms]]) enc.set(N(k), P.PDFHexString.of(hex(b)));
  ctx.trailerInfo.Encrypt = ctx.register(enc);
  const id = P.PDFHexString.of(hex(rand(16)));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
  return d.save({ useObjectStreams: false, updateFieldAppearances: false });
}
function aesWithIv(key, data) { const iv = rand(16); return cat(iv, cbcEncrypt(key, iv, data)); }

// exported for tests
export const _t = { md5, rc4, cbcEncrypt, cbcDecrypt, hash2B };
