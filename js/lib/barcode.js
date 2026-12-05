// 1D barcodes, written from the specs: Code 128 (auto B/C), EAN-13, EAN-8, UPC-A, Code 39. Output is SVG.
const C128 = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];
const widthsToBits = (w) => [...w].map((n, i) => (i % 2 ? "0" : "1").repeat(+n)).join("");

export function code128(text) {
  if (!text) throw new Error("Enter something to encode");
  for (const ch of text) { const c = ch.charCodeAt(0); if (c < 32 || c > 126) throw new Error(`Code 128 here supports printable ASCII only (not "${ch}")`); }
  const codes = []; let set = null, i = 0;
  const digitRun = (k) => { let n = 0; while (k + n < text.length && /\d/.test(text[k + n])) n++; return n; };
  while (i < text.length) {
    const run = digitRun(i);
    const useC = run >= (set === null ? (run === text.length ? 2 : 4) : (i + run === text.length ? 4 : 6));
    if (useC) {
      if (set !== "C") { codes.push(set === null ? 105 : 99); set = "C"; }
      const pairs = Math.floor(run / 2);
      for (let k = 0; k < pairs; k++) { codes.push(+text.substr(i, 2)); i += 2; }
    } else {
      if (set !== "B") { codes.push(set === null ? 104 : 100); set = "B"; }
      codes.push(text.charCodeAt(i) - 32); i++;
    }
  }
  const check = codes.reduce((s, c, k) => s + c * (k || 1), 0) % 103;
  codes.push(check, 106);
  return { bits: codes.map((c) => widthsToBits(C128[c])).join(""), text, guards: [], label: text, kind: "code128" };
}

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
export function eanCheck(digits) { // digits without the check digit; weights 3,1 from the right
  let s = 0; [...digits].reverse().forEach((d, i) => (s += +d * (i % 2 ? 1 : 3))); return String((10 - (s % 10)) % 10);
}
function needDigits(t, lens, name) {
  t = t.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(t)) throw new Error(`${name} takes digits only`);
  if (!lens.includes(t.length)) throw new Error(`${name} needs ${lens.join(" or ")} digits (you have ${t.length})`);
  return t;
}
export function ean13(t) {
  t = needDigits(t, [12, 13], "EAN-13"); const want = eanCheck(t.slice(0, 12)); let note = "";
  if (t.length === 13 && t[12] !== want) throw new Error(`The check digit should be ${want}, not ${t[12]}. Enter the first 12 digits to have it added.`);
  if (t.length === 12) { note = `Check digit ${want} added`; t += want; }
  const p = PARITY[+t[0]]; let bits = "101";
  for (let i = 1; i <= 6; i++) bits += (p[i - 1] === "L" ? L : G)[+t[i]];
  bits += "01010"; for (let i = 7; i <= 12; i++) bits += R[+t[i]]; bits += "101";
  return { bits, text: t, guards: [[0, 3], [45, 50], [92, 95]], kind: "ean13", note };
}
export function upca(t) {
  t = needDigits(t, [11, 12], "UPC-A"); const want = eanCheck(t.slice(0, 11)); let note = "";
  if (t.length === 12 && t[11] !== want) throw new Error(`The check digit should be ${want}, not ${t[11]}. Enter the first 11 digits to have it added.`);
  if (t.length === 11) { note = `Check digit ${want} added`; t += want; }
  const e = ean13("0" + t);
  return { ...e, text: t, kind: "upca", guards: [[0, 10], [45, 50], [85, 95]], note };
}
export function ean8(t) {
  t = needDigits(t, [7, 8], "EAN-8"); const want = eanCheck(t.slice(0, 7)); let note = "";
  if (t.length === 8 && t[7] !== want) throw new Error(`The check digit should be ${want}, not ${t[7]}`);
  if (t.length === 7) { note = `Check digit ${want} added`; t += want; }
  let bits = "101"; for (let i = 0; i < 4; i++) bits += L[+t[i]]; bits += "01010"; for (let i = 4; i < 8; i++) bits += R[+t[i]]; bits += "101";
  return { bits, text: t, guards: [[0, 3], [31, 36], [64, 67]], kind: "ean8", note };
}
const C39 = { "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000", "4": "000110001", "5": "100110000", "6": "001110000", "7": "000100101", "8": "100100100", "9": "001100100", A: "100001001", B: "001001001", C: "101001000", D: "000011001", E: "100011000", F: "001011000", G: "000001101", H: "100001100", I: "001001100", J: "000011100", K: "100000011", L: "001000011", M: "101000010", N: "000010011", O: "100010010", P: "001010010", Q: "000000111", R: "100000110", S: "001000110", T: "000010110", U: "110000001", V: "011000001", W: "111000000", X: "010010001", Y: "110010000", Z: "011010000", "-": "010000101", ".": "110000100", " ": "011000100", $: "010101000", "/": "010100010", "+": "010001010", "%": "000101010", "*": "010010100" };
const C39CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";
export function code39(t, withCheck = false) {
  t = t.toUpperCase(); if (!t) throw new Error("Enter something to encode");
  for (const ch of t) if (!(ch in C39) || ch === "*") throw new Error(`Code 39 can't encode "${ch}". It takes A–Z, 0–9, space and - . $ / + %`);
  let note = "";
  if (withCheck) { const c = C39CHARS[[...t].reduce((s, ch) => s + C39CHARS.indexOf(ch), 0) % 43]; t += c; note = `Mod 43 check character "${c}" added`; }
  const bits = [..."*" + t + "*"].map((ch) => [...C39[ch]].map((w, i) => (i % 2 ? "0" : "1").repeat(w === "1" ? 3 : 1)).join("")).join("0");
  return { bits, text: t, label: "*" + t + "*", guards: [], kind: "code39", note };
}

/** SVG for an encoded barcode. o: { module (px), height, text, fg, bg, font } */
export function barcodeSvg(b, { module = 2, height = 80, text = true, fg = "#000000", bg = "#ffffff", quiet = 10 } = {}) {
  const ean = ["ean13", "upca", "ean8"].includes(b.kind);
  const left = (b.kind === "ean13" ? 9 : b.kind === "upca" ? 9 : quiet) * module, right = (b.kind === "upca" ? 9 : quiet) * module;
  const W = left + b.bits.length * module + right, fs = Math.max(10, module * 7), textH = text ? fs + 4 : 0;
  const H = height + (text ? (ean ? fs * 1.15 : textH) : 0) + module * 4;
  const top = module * 2, inGuard = (i) => b.guards.some(([a, z]) => i >= a && i < z);
  let rects = ""; let i = 0;
  while (i < b.bits.length) {
    if (b.bits[i] === "1") { let j = i; while (j < b.bits.length && b.bits[j] === "1") j++; const tall = ean && text && inGuard(i); rects += `<rect x="${left + i * module}" y="${top}" width="${(j - i) * module}" height="${height + (tall ? fs * 0.5 : 0)}"/>`; i = j; } else i++;
  }
  let label = "";
  if (text) {
    const ty = top + height + (ean ? fs * 0.95 : fs + 2), T = (x, s, anchor = "middle", size = fs) => `<text x="${x}" y="${ty}" font-size="${size}" text-anchor="${anchor}">${s.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
    const m = (k) => left + k * module;
    if (b.kind === "ean13") label = T(left - module * 2, b.text[0], "end") + T(m(24), b.text.slice(1, 7)) + T(m(70), b.text.slice(7));
    else if (b.kind === "upca") label = T(left - module * 2, b.text[0], "end", fs * 0.8) + T(m(28), b.text.slice(1, 6)) + T(m(67), b.text.slice(6, 11)) + T(m(95) + module * 2, b.text[11], "start", fs * 0.8);
    else if (b.kind === "ean8") label = T(m(17), b.text.slice(0, 4)) + T(m(50), b.text.slice(4));
    else label = T(W / 2, b.label || b.text);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.ceil(H)}" viewBox="0 0 ${W} ${Math.ceil(H)}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${bg}"/><g fill="${fg}">${rects}</g><g fill="${fg}" font-family="'OCR-B','JetBrains Mono',ui-monospace,Menlo,Consolas,monospace">${label}</g></svg>`;
}
export const FORMATS = { code128: ["Code 128", code128, "Letters, numbers and symbols (shipping, inventory)", "LOCALKIT-2026"], ean13: ["EAN-13", ean13, "Retail products worldwide", "590123412345"], upca: ["UPC-A", upca, "Retail products in the US and Canada", "03600029145"], ean8: ["EAN-8", ean8, "Small retail packages", "9638507"], code39: ["Code 39", code39, "A–Z, 0–9 and a few symbols (industry, badges)", "LK-1066"] };
