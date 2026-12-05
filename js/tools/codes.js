// QR codes (make and scan) and 1D barcodes. QR encoding: qrcode-generator (vendored, UTF-8 patched in).
// Scanning: the browser's BarcodeDetector when it has one, otherwise jsQR. Barcodes: js/lib/barcode.js.
import { html, esc, copy, download, toast, store, vendorImport, vendorScript, dropzone } from "../ui.js";
import { FORMATS, barcodeSvg } from "../lib/barcode.js";

export const IMPLEMENTED = ["qr-code-generator", "wi-fi-qr-code", "contact-qr-code-vcard", "qr-code-scanner", "barcode-generator", "ean-13-barcode", "upc-a-barcode"];

let QR = null;
async function qrLib() {
  if (!QR) { QR = (await vendorImport("qrcode.mjs")).default; QR.stringToBytes = (s) => [...new TextEncoder().encode(s)]; }
  return QR;
}
export async function qrMatrix(text, ecl = "M") {
  const qrcode = await qrLib();
  const q = qrcode(0, ecl); q.addData(text, "Byte"); q.make();
  const n = q.getModuleCount(); return { n, dark: (r, c) => q.isDark(r, c), version: (n - 17) / 4 };
}

// ---------- payload builders ----------
const wesc = (s) => String(s).replace(/([\\;,:"])/g, "\\$1");
const vesc = (s) => String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
export function wifiPayload({ ssid, pass, sec, hidden }) {
  if (!ssid) throw new Error("Enter the network name (SSID)");
  if (sec !== "nopass" && !pass) throw new Error("Enter the password, or pick “No password”");
  return `WIFI:T:${sec};S:${wesc(ssid)};${sec !== "nopass" ? `P:${wesc(pass)};` : ""}${hidden ? "H:true;" : ""};`;
}
export function vcardPayload(f) {
  if (!f.first && !f.last && !f.org) throw new Error("Enter a name or a company");
  const L = ["BEGIN:VCARD", "VERSION:3.0", `N:${vesc(f.last)};${vesc(f.first)};;;`, `FN:${vesc([f.first, f.last].filter(Boolean).join(" ") || f.org)}`];
  if (f.org) L.push(`ORG:${vesc(f.org)}`); if (f.title) L.push(`TITLE:${vesc(f.title)}`);
  if (f.mobile) L.push(`TEL;TYPE=CELL:${f.mobile}`); if (f.work) L.push(`TEL;TYPE=WORK,VOICE:${f.work}`);
  if (f.email) L.push(`EMAIL;TYPE=INTERNET:${f.email}`); if (f.url) L.push(`URL:${f.url}`);
  if (f.street || f.city || f.zip || f.country) L.push(`ADR;TYPE=WORK:;;${vesc(f.street)};${vesc(f.city)};${vesc(f.region)};${vesc(f.zip)};${vesc(f.country)}`);
  if (f.note) L.push(`NOTE:${vesc(f.note)}`);
  L.push("END:VCARD"); return L.join("\r\n");
}
const KINDS = {
  url: ["Link", [["url", "Web address", "https://example.com"]], (f) => { if (!f.url) throw new Error("Enter a link"); return /^[a-z][a-z0-9+.-]*:/i.test(f.url) ? f.url : "https://" + f.url; }],
  text: ["Text", [["text", "Text", "Hello from LOCALKIT", "ta"]], (f) => { if (!f.text) throw new Error("Enter some text"); return f.text; }],
  email: ["Email", [["to", "To", "hello@example.com"], ["subject", "Subject", "Hello"], ["body", "Message", "", "ta"]], (f) => { if (!f.to) throw new Error("Enter an address"); const q = new URLSearchParams(); if (f.subject) q.set("subject", f.subject); if (f.body) q.set("body", f.body); const s = q.toString().replace(/\+/g, "%20"); return `mailto:${f.to}${s ? "?" + s : ""}`; }],
  phone: ["Phone", [["tel", "Phone number", "+1 555 0100"]], (f) => { if (!f.tel) throw new Error("Enter a number"); return "tel:" + f.tel.replace(/[^\d+]/g, ""); }],
  sms: ["SMS", [["tel", "Phone number", "+1 555 0100"], ["msg", "Message", "Hi!", "ta"]], (f) => { if (!f.tel) throw new Error("Enter a number"); return `SMSTO:${f.tel.replace(/[^\d+]/g, "")}:${f.msg || ""}`; }],
  wifi: ["Wi-Fi", [["ssid", "Network name (SSID)", "Home WiFi"], ["pass", "Password", "correct horse battery"], ["sec", "Security", "WPA", "sel", [["WPA", "WPA / WPA2 / WPA3"], ["WEP", "WEP (old)"], ["nopass", "No password"]]], ["hidden", "Hidden network", false, "chk"]], wifiPayload],
  vcard: ["Contact", [["first", "First name", "Ana"], ["last", "Last name", "Costa"], ["org", "Company", "Corner Books"], ["title", "Job title", "Owner"], ["mobile", "Mobile", "+351 912 345 678"], ["work", "Work phone", ""], ["email", "Email", "ana@example.com"], ["url", "Website", "https://example.com"], ["street", "Street", ""], ["city", "City", "Lisbon"], ["region", "State / region", ""], ["zip", "Postcode", ""], ["country", "Country", "Portugal"], ["note", "Note", "", "ta"]], vcardPayload],
  geo: ["Location", [["lat", "Latitude", "38.7223"], ["lon", "Longitude", "-9.1393"]], (f) => { const a = +f.lat, b = +f.lon; if (!(Math.abs(a) <= 90 && Math.abs(b) <= 180) || f.lat === "" || f.lon === "") throw new Error("Latitude −90…90, longitude −180…180"); return `geo:${a},${b}`; }],
};

// ---------- QR → SVG ----------
function qrSvg(m, { size = 512, margin = 4, fg = "#000000", bg = "#ffffff", style = "square", logo = null, logoScale = 0.22 }) {
  const N = m.n + margin * 2, u = size / N;
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= m.n - 7) || (r >= m.n - 7 && c < 7);
  const logoBox = logo ? Math.ceil(m.n * logoScale) | 1 : 0, lo = (m.n - logoBox) / 2;
  const underLogo = (r, c) => logo && r >= lo - 0.5 && r < lo + logoBox + 0.5 && c >= lo - 0.5 && c < lo + logoBox + 0.5;
  let d = "", dots = "";
  for (let r = 0; r < m.n; r++) for (let c = 0; c < m.n; c++) {
    if (!m.dark(r, c) || finder(r, c) || underLogo(r, c)) continue;
    const x = (c + margin) * u, y = (r + margin) * u;
    if (style === "dots") dots += `<circle cx="${(x + u / 2).toFixed(2)}" cy="${(y + u / 2).toFixed(2)}" r="${(u * 0.48).toFixed(2)}"/>`;
    else if (style === "rounded") dots += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${u.toFixed(2)}" height="${u.toFixed(2)}" rx="${(u * 0.35).toFixed(2)}"/>`;
    else d += `M${x.toFixed(2)} ${y.toFixed(2)}h${u.toFixed(2)}v${u.toFixed(2)}h-${u.toFixed(2)}z`;
  }
  const eye = (r, c) => { const x = (c + margin) * u, y = (r + margin) * u, rr = style === "square" ? 0 : u * 1.6; return `<path fill-rule="evenodd" d="${roundRect(x, y, 7 * u, 7 * u, rr)}${roundRect(x + u, y + u, 5 * u, 5 * u, style === "square" ? 0 : u * 1.1)}"/>${`<path d="${roundRect(x + 2 * u, y + 2 * u, 3 * u, 3 * u, style === "square" ? 0 : u * 0.8)}"/>`}`; };
  const eyes = eye(0, 0) + eye(0, m.n - 7) + eye(m.n - 7, 0);
  const lg = logo ? (() => { const s = logoBox * u, x = (lo + margin) * u, pad = u * 0.6; return `<rect x="${(x - pad).toFixed(2)}" y="${(x - pad).toFixed(2)}" width="${(s + 2 * pad).toFixed(2)}" height="${(s + 2 * pad).toFixed(2)}" rx="${u}" fill="${bg}"/><image href="${logo}" x="${x.toFixed(2)}" y="${x.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`; })() : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"${style === "square" ? ' shape-rendering="crispEdges"' : ""}><rect width="100%" height="100%" fill="${bg}"/><g fill="${fg}">${d ? `<path d="${d}"/>` : ""}${dots}${eyes}</g>${lg}</svg>`;
}
function roundRect(x, y, w, h, r) {
  if (!r) return `M${x.toFixed(2)} ${y.toFixed(2)}h${w.toFixed(2)}v${h.toFixed(2)}h${(-w).toFixed(2)}z`;
  const f = (n) => n.toFixed(2);
  return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}v${f(h - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(r)}h${f(-(w - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)}v${f(-(h - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}z`;
}
export async function svgToPng(svg, scale = 1) {
  const img = new Image(); const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try { img.src = url; await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, "image/png"));
}
const contrast = (a, b) => { const L = (h) => { const n = parseInt(h.slice(1), 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]; }; const [x, y] = [L(a), L(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export default function mount(root, { tool }) {
  if (tool.id === "qr-code-scanner") return scanner(root);
  if (["barcode-generator", "ean-13-barcode", "upc-a-barcode"].includes(tool.id)) return barcodes(root, tool);
  return qrGen(root, tool);
}

// ---------- QR generator (also Wi-Fi and vCard presets) ----------
function qrGen(root, tool) {
  const fixed = { "wi-fi-qr-code": "wifi", "contact-qr-code-vcard": "vcard" }[tool.id];
  const key = "codes:" + tool.id, saved = store.get(key, {});
  let kind = fixed || saved.kind || "url", logo = null;
  const el = html(`<div class="qrw"><div class="qr-form">
      ${fixed ? "" : `<div class="seg" role="tablist">${Object.entries(KINDS).map(([k, [l]]) => `<button type="button" class="btn sm" data-k="${k}">${l}</button>`).join("")}</div>`}
      <form class="ctrls qr-fields" onsubmit="return false" autocomplete="off"></form>
      <details class="qr-style" ${fixed ? "" : "open"}><summary>Style</summary><div class="ctrls">
        <label class="fld"><span>Error correction</span><select id="ecl"><option value="L">Low (7%)</option><option value="M" selected>Medium (15%)</option><option value="Q">Quartile (25%)</option><option value="H">High (30%)</option></select></label>
        <label class="fld"><span>Size (px)</span><select id="size">${[256, 512, 1024, 2048].map((s) => `<option ${s === 1024 ? "selected" : ""}>${s}</option>`).join("")}</select></label>
        <label class="fld"><span>Margin (modules)</span><input type="number" id="margin" min="0" max="10" value="4"></label>
        <label class="fld"><span>Dots</span><select id="style"><option value="square">Square</option><option value="rounded">Rounded</option><option value="dots">Dots</option></select></label>
        <label class="fld"><span>Color</span><input type="color" id="fg" value="#111111"></label>
        <label class="fld"><span>Background</span><input type="color" id="bg" value="#ffffff"></label>
        <label class="fld"><span>Logo in the middle</span><span class="c-affix"><label class="btn sm ghost">Choose image<input type="file" id="logo" accept="image/*" hidden></label><button type="button" class="btn sm ghost" id="nologo" hidden>Remove</button></span></label>
      </div></details></div>
    <div class="qr-out"><div class="qr-prev" id="prev"></div><p class="status" id="st" role="status"></p>
      <div class="bar"><button class="btn primary" id="png">Download PNG</button><button class="btn" id="svg">Download SVG</button><button class="btn ghost" id="cpimg">Copy image</button>${kind === "vcard" ? `<button class="btn ghost" id="vcf">Download .vcf</button>` : ""}${kind === "wifi" ? `<button class="btn ghost" id="card">Download printable card</button>` : ""}</div>
      <details><summary>Encoded text</summary><pre id="out" class="qr-payload"></pre><button class="btn sm ghost" id="cptxt">Copy text</button></details></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q), form = $(".qr-fields");
  for (const [id, v] of Object.entries(saved.style || {})) if ($("#" + id)) $("#" + id).value = v;
  const vals = () => Object.fromEntries([...form.querySelectorAll("[data-f]")].map((i) => [i.dataset.f, i.type === "checkbox" ? i.checked : i.value.trim()]));
  function buildFields() {
    const prev = saved.f?.[kind] || {};
    form.innerHTML = KINDS[kind][1].map(([id, label, def, t, opts]) => {
      const v = prev[id] ?? def;
      if (t === "ta") return `<label class="fld wide"><span>${esc(label)}</span><textarea data-f="${id}" rows="3">${esc(v)}</textarea></label>`;
      if (t === "sel") return `<label class="fld"><span>${esc(label)}</span><select data-f="${id}">${opts.map(([a, b]) => `<option value="${a}" ${a === v ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></label>`;
      if (t === "chk") return `<label class="fld chk"><input type="checkbox" data-f="${id}" ${v ? "checked" : ""}><span>${esc(label)}</span></label>`;
      return `<label class="fld"><span>${esc(label)}</span><input data-f="${id}" value="${esc(v)}" ${id === "pass" ? 'type="text" spellcheck="false"' : ""}></label>`;
    }).join("");
    el.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("primary", b.dataset.k === kind));
  }
  let svg = "", payload = "";
  async function render() {
    const f = vals(); saved.kind = fixed ? saved.kind : kind; saved.f = { ...(saved.f || {}), [kind]: f };
    saved.style = Object.fromEntries(["ecl", "size", "margin", "style", "fg", "bg"].map((id) => [id, $("#" + id).value])); store.set(key, saved);
    try {
      payload = KINDS[kind][2](f);
      const ecl = logo && $("#ecl").value !== "H" ? "H" : $("#ecl").value;
      const m = await qrMatrix(payload, ecl);
      svg = qrSvg(m, { size: +$("#size").value, margin: Math.max(0, +$("#margin").value || 0), fg: $("#fg").value, bg: $("#bg").value, style: $("#style").value, logo });
      $("#prev").innerHTML = svg; $("#out").textContent = payload;
      const cr = contrast($("#fg").value, $("#bg").value), warns = [];
      if (cr < 4) warns.push(`low contrast (${cr.toFixed(1)}:1), some phones may not read it`);
      if (parseInt($("#fg").value.slice(1), 16) > parseInt($("#bg").value.slice(1), 16) && cr >= 4) warns.push("light dots on a dark background don't scan in every app");
      if (logo && $("#ecl").value !== "H") warns.push("error correction raised to High for the logo");
      $("#st").className = "status" + (warns.length ? " warnc" : "");
      $("#st").textContent = `Version ${m.version} · ${m.n}×${m.n} modules · ${new TextEncoder().encode(payload).length} bytes · error correction ${ecl}` + (warns.length ? " · ⚠ " + warns.join("; ") : "");
    } catch (e) { $("#st").className = "status bad"; $("#st").textContent = "✗ " + (/overflow|too long|code length/i.test(e.message) ? "Too much data for a QR code. Shorten it or lower error correction." : e.message); }
  }
  let t; const later = () => { clearTimeout(t); t = setTimeout(render, 120); };
  el.addEventListener("input", later); el.addEventListener("change", later);
  el.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { kind = b.dataset.k; buildFields(); render(); }));
  const base = () => (kind === "wifi" ? "wifi-" + (vals().ssid || "qr") : kind === "vcard" ? "contact-" + ([vals().first, vals().last].filter(Boolean).join("-") || "qr") : "qr-code").replace(/[^\w-]+/g, "-").toLowerCase();
  $("#png").onclick = async () => svg && download(await svgToPng(svg), base() + ".png", "image/png");
  $("#svg").onclick = () => svg && download(svg, base() + ".svg", "image/svg+xml");
  $("#cpimg").onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": svgToPng(svg) })]); toast("Image copied"); } catch { toast("Your browser can't copy images here. Use Download PNG."); } };
  $("#cptxt").onclick = () => copy(payload);
  $("#vcf")?.addEventListener("click", () => download(payload, base() + ".vcf", "text/vcard"));
  $("#card")?.addEventListener("click", async () => { const f = vals(); const qr = await qrMatrix(payload, "M"); const inner = qrSvg(qr, { size: 420, margin: 2, fg: "#111111", bg: "#ffffff", style: "square" }).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, ""); const x = (s) => esc(s);
    const card = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" rx="24" fill="#ffffff"/><rect x="12" y="12" width="576" height="776" rx="18" fill="none" stroke="#dddddd" stroke-width="2"/><text x="300" y="86" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="38" font-weight="700" fill="#111">Wi-Fi</text><text x="300" y="126" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="20" fill="#555">Scan with your phone camera to join</text><g transform="translate(90 160)">${inner}</g><text x="300" y="650" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="18" fill="#777">Network</text><text x="300" y="684" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="26" font-weight="600" fill="#111">${x(f.ssid)}</text>${f.sec !== "nopass" ? `<text x="300" y="724" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="18" fill="#777">Password</text><text x="300" y="758" text-anchor="middle" font-family="JetBrains Mono,Menlo,monospace" font-size="24" fill="#111">${x(f.pass)}</text>` : ""}</svg>`;
    download(await svgToPng(card, 2), base() + "-card.png", "image/png"); });
  $("#logo").onchange = (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { logo = r.result; $("#nologo").hidden = false; render(); }; r.readAsDataURL(f); };
  $("#nologo").onclick = () => { logo = null; $("#nologo").hidden = true; $("#logo").value = ""; render(); };
  buildFields(); render();
}

// ---------- barcodes ----------
function barcodes(root, tool) {
  const fixed = { "ean-13-barcode": "ean13", "upc-a-barcode": "upca" }[tool.id];
  const key = "codes:" + tool.id, saved = store.get(key, {});
  let fmt = fixed || saved.fmt || "code128";
  const el = html(`<div class="bcw">${fixed ? "" : `<div class="seg">${Object.entries(FORMATS).map(([k, [l]]) => `<button type="button" class="btn sm" data-k="${k}">${l}</button>`).join("")}</div>`}
    <p class="muted" id="desc"></p>
    <div class="ctrls"><label class="fld grow"><span id="lbl">Value</span><input id="val" spellcheck="false" autocomplete="off"></label>
      <label class="fld chk" id="ckw" hidden><input type="checkbox" id="c39ck"><span>Add mod 43 check</span></label></div>
    <div class="ctrls"><label class="fld"><span>Bar width (px)</span><input type="number" id="mod" min="1" max="10" value="${saved.mod || 3}"></label><label class="fld"><span>Height (px)</span><input type="number" id="h" min="20" max="600" value="${saved.h || 110}"></label><label class="fld chk"><input type="checkbox" id="txt" ${saved.txt === false ? "" : "checked"}><span>Show the digits</span></label><label class="fld"><span>Bars</span><input type="color" id="fg" value="#000000"></label><label class="fld"><span>Background</span><input type="color" id="bg" value="#ffffff"></label></div>
    <div class="bc-prev" id="prev"></div><p class="status" id="st" role="status"></p>
    <div class="bar"><button class="btn primary" id="png">Download PNG</button><button class="btn" id="svg">Download SVG</button><button class="btn ghost" id="cp">Copy value</button></div>
    <details><summary>Make many at once</summary><p class="muted">One value per line. You get a ZIP of SVG files.</p><textarea id="batch" rows="4" spellcheck="false"></textarea><button class="btn sm" id="zip">Download ZIP</button></details>
    <pre id="out" class="qr-payload"></pre></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let svg = "", enc = null;
  const setFmt = (k) => { fmt = k; const F = FORMATS[k]; $("#desc").textContent = F[2] + "."; $("#val").value = saved.v?.[k] ?? F[3]; $("#lbl").textContent = { ean13: "12 digits (check digit added) or 13", upca: "11 digits (check digit added) or 12", ean8: "7 digits (check digit added) or 8", code39: "Text (A–Z, 0–9, - . $ / + % space)", code128: "Text or number" }[k]; $("#ckw").hidden = k !== "code39"; el.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("primary", b.dataset.k === k)); };
  const make = (v) => (fmt === "code39" ? FORMATS.code39[1](v, $("#c39ck").checked) : FORMATS[fmt][1](v));
  const opts = () => ({ module: Math.max(1, +$("#mod").value || 2), height: Math.max(20, +$("#h").value || 100), text: $("#txt").checked, fg: $("#fg").value, bg: $("#bg").value });
  function render() {
    saved.fmt = fmt; saved.v = { ...(saved.v || {}), [fmt]: $("#val").value }; saved.mod = +$("#mod").value; saved.h = +$("#h").value; saved.txt = $("#txt").checked; store.set(key, saved);
    try {
      enc = make($("#val").value.trim()); svg = barcodeSvg(enc, opts());
      $("#prev").innerHTML = svg; $("#st").className = "status ok"; $("#st").textContent = `✓ ${FORMATS[fmt][0]} · ${enc.text}${enc.note ? " · " + enc.note : ""}`;
      $("#out").textContent = `${FORMATS[fmt][0]}: ${enc.text}\n${enc.bits.length} modules wide`;
    } catch (e) { $("#st").className = "status bad"; $("#st").textContent = "✗ " + e.message; }
  }
  let t; const later = () => { clearTimeout(t); t = setTimeout(render, 100); };
  el.addEventListener("input", (e) => { if (e.target.id !== "batch") later(); }); el.addEventListener("change", (e) => { if (e.target.id !== "batch") later(); });
  el.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { setFmt(b.dataset.k); render(); }));
  const name = () => `${fmt}-${(enc?.text || "barcode").replace(/[^\w-]+/g, "_")}`;
  $("#png").onclick = async () => svg && download(await svgToPng(svg, 2), name() + ".png", "image/png");
  $("#svg").onclick = () => svg && download(svg, name() + ".svg", "image/svg+xml");
  $("#cp").onclick = () => enc && copy(enc.text);
  $("#zip").onclick = async () => {
    const lines = $("#batch").value.split("\n").map((s) => s.trim()).filter(Boolean); if (!lines.length) return toast("Add some values first");
    const { zipSync, strToU8 } = await vendorImport("fflate.mjs"); const files = {}, bad = [];
    lines.forEach((l, i) => { try { const e = make(l); files[`${String(i + 1).padStart(3, "0")}-${e.text.replace(/[^\w-]+/g, "_")}.svg`] = strToU8(barcodeSvg(e, opts())); } catch (err) { bad.push(`${l}: ${err.message}`); } });
    if (Object.keys(files).length) download(new Blob([zipSync(files)], { type: "application/zip" }), `${fmt}-barcodes.zip`, "application/zip");
    if (bad.length) toast(`${bad.length} skipped: ${bad[0]}`);
  };
  setFmt(fmt); render();
}

// ---------- scanner ----------
function scanner(root) {
  const el = html(`<div class="scanw"><div class="scan-src"></div><div class="bar"><button class="btn" id="cam">Use camera</button><button class="btn ghost" id="smp">Scan a sample</button><span class="muted">or paste an image (Ctrl+V)</span></div>
    <div class="scan-view" hidden><video id="vid" playsinline muted></video><div class="scan-frame"></div><button class="btn sm" id="stopcam">Stop camera</button></div>
    <canvas id="cv" hidden></canvas><img id="shot" class="scan-shot" alt="" hidden>
    <p class="status" id="st" role="status">Drop a picture or screenshot of a QR code, or point your camera at one.</p>
    <div id="res" class="scan-res"></div><pre id="out" class="qr-payload" hidden></pre></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q);
  let stream = null, loop = 0, detector = null, lastSeen = "";
  const st = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };
  async function getDetector() {
    if (detector !== null) return detector;
    try { if ("BarcodeDetector" in window) { const f = await BarcodeDetector.getSupportedFormats(); if (f.includes("qr_code")) return (detector = new BarcodeDetector({ formats: f })); } } catch {}
    return (detector = false);
  }
  async function decode(source, w, h) {
    const det = await getDetector();
    if (det) { try { const r = await det.detect(source); if (r.length) return r.map((x) => ({ text: x.rawValue, format: x.format })); } catch {} }
    await vendorScript("jsQR.js");
    const c = $("#cv"); const scale = Math.min(1, 1600 / Math.max(w, h)); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(source, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height); const r = window.jsQR(d.data, d.width, d.height, { inversionAttempts: "attemptBoth" });
    return r ? [{ text: r.data, format: "qr_code" }] : [];
  }
  function show(results) {
    if (!results.length) { st("No QR code found. Try a sharper, closer or better-lit picture.", "bad"); return; }
    st(`✓ Found ${results.length} code${results.length > 1 ? "s" : ""}`, "ok");
    $("#out").textContent = results.map((r) => r.text).join("\n\n");
    $("#res").innerHTML = results.map((r, i) => `<div class="scan-item"><div class="bar"><span class="pill">${esc(r.format.replace(/_/g, " ").toUpperCase())}</span><b>${esc(kindOf(r.text))}</b><button class="btn sm ghost" data-cp="${i}">Copy</button>${/^https?:\/\//i.test(r.text) ? `<a class="btn sm" href="${esc(r.text)}" target="_blank" rel="noopener noreferrer">Open link ↗</a>` : ""}</div>${details(r.text)}<pre class="qr-payload">${esc(r.text)}</pre></div>`).join("");
    $("#res").querySelectorAll("[data-cp]").forEach((b) => (b.onclick = () => copy(results[b.dataset.cp].text)));
  }
  const kindOf = (t) => (/^https?:/i.test(t) ? "Link" : /^WIFI:/i.test(t) ? "Wi-Fi network" : /^BEGIN:VCARD/i.test(t) ? "Contact card" : /^mailto:/i.test(t) ? "Email" : /^(tel|SMSTO):/i.test(t) ? "Phone / SMS" : /^geo:/i.test(t) ? "Location" : /^BEGIN:VEVENT/i.test(t) ? "Calendar event" : "Text");
  function details(t) {
    if (/^WIFI:/i.test(t)) { const g = (k) => (t.match(new RegExp(`[:;]${k}:((?:\\\\.|[^;])*)`)) || [])[1]?.replace(/\\(.)/g, "$1") || ""; return `<table class="kv"><tr><th>Network</th><td>${esc(g("S"))}</td></tr><tr><th>Password</th><td>${esc(g("P") || "(none)")}</td></tr><tr><th>Security</th><td>${esc(g("T") || "open")}</td></tr></table>`; }
    if (/^BEGIN:VCARD/i.test(t)) { const rows = t.split(/\r?\n/).filter((l) => /^(FN|ORG|TITLE|TEL|EMAIL|URL|ADR)/i.test(l)).map((l) => { const i = l.indexOf(":"); return [l.slice(0, i).split(";")[0], l.slice(i + 1).replace(/\\([,;])/g, "$1").replace(/;+/g, " ").trim()]; }); return `<table class="kv">${rows.map(([k, v]) => `<tr><th>${esc({ FN: "Name", ORG: "Company", TITLE: "Title", TEL: "Phone", EMAIL: "Email", URL: "Website", ADR: "Address" }[k.toUpperCase()] || k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>`; }
    return "";
  }
  async function fromFile(file) {
    if (!file || !file.type.startsWith("image/")) return st("That isn't an image.", "bad");
    stopCam(); const url = URL.createObjectURL(file); const img = $("#shot"); img.src = url; await img.decode().catch(() => {}); img.hidden = false;
    st("Reading…"); show(await decode(img, img.naturalWidth, img.naturalHeight));
  }
  dropzone($(".scan-src"), { accept: "image/*", label: "Drop an image with a QR code, or choose one", onFiles: (f) => fromFile(f[0]) });
  const paste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); fromFile(f); } };
  document.addEventListener("paste", paste);
  $("#smp").onclick = async () => { const m = await qrMatrix("https://example.com/hello-from-localkit", "M"); const png = await svgToPng(qrSvg(m, { size: 480, margin: 4, fg: "#111111", bg: "#ffffff" })); fromFile(new File([png], "sample.png", { type: "image/png" })); };
  async function startCam() {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); }
    catch (e) { return st(e.name === "NotAllowedError" ? "Camera permission was refused. Allow it in the address bar, or drop an image instead." : "No camera available. Drop an image instead.", "bad"); }
    const v = $("#vid"); v.srcObject = stream; await v.play(); $(".scan-view").hidden = false; $("#shot").hidden = true; st("Point the camera at a QR code…"); lastSeen = "";
    const tick = async () => { if (!stream) return; if (v.videoWidth) { const r = await decode(v, v.videoWidth, v.videoHeight); if (r.length && r[0].text !== lastSeen) { lastSeen = r[0].text; show(r); try { navigator.vibrate?.(60); } catch {} } } loop = setTimeout(tick, 250); };
    tick();
  }
  function stopCam() { clearTimeout(loop); stream?.getTracks().forEach((t) => t.stop()); stream = null; $(".scan-view").hidden = true; }
  $("#cam").onclick = startCam; $("#stopcam").onclick = stopCam;
  $("#smp").click();
  return () => { stopCam(); document.removeEventListener("paste", paste); };
}
