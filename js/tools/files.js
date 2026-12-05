// File tools: ZIP / TAR browsing, extracting and creating (fflate), type detection, folder
// overviews, size analysis, batch renaming, duplicate finding and byte-for-byte comparison.
import { html, esc, copy, download, toast, store, bytes, vendorImport } from "../ui.js";
import { detect, extOf, extMatches } from "../lib/filesig.js";

export const IMPLEMENTED = ["zip-extractor", "zip-creator", "file-type-detector", "file-size-analyzer", "batch-rename", "duplicate-file-finder", "file-compare", "folder-overview", "archive-browser"];

export default function mount(root, { tool }) {
  return { "zip-extractor": archive, "archive-browser": archive, "zip-creator": zipCreator, "file-type-detector": typeDetector, "file-size-analyzer": sizeAnalyzer, "batch-rename": batchRename, "duplicate-file-finder": dupes, "file-compare": compare, "folder-overview": overview }[tool.id](root, tool.id);
}

// ---------- shared ----------
const fflate = () => vendorImport("fflate.mjs");
const enc = new TextEncoder();
const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");
const base = (p) => p.split("/").pop();
const dirOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

/** Drop zone that accepts files AND folders (recursively). onFiles([{path, file}]) */
function picker(root, { label, folder = false, multiple = true, accept = "", onFiles }) {
  const el = html(`<div class="drop fpick" tabindex="0"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(label)}</span>
    <span class="bar"><label class="btn sm">Choose file${multiple ? "s" : ""}<input type="file" ${multiple ? "multiple" : ""} accept="${esc(accept)}" hidden data-k="f"></label>${folder ? `<label class="btn sm">Choose a folder<input type="file" webkitdirectory multiple hidden data-k="d"></label>` : ""}</span><small>Files never leave this device</small></div>`);
  root.appendChild(el);
  el.querySelectorAll("input").forEach((i) => i.addEventListener("change", () => { if (i.files.length) onFiles([...i.files].map((f) => ({ path: f.webkitRelativePath || f.name, file: f }))); i.value = ""; }));
  el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("over"); });
  el.addEventListener("dragleave", () => el.classList.remove("over"));
  el.addEventListener("drop", async (e) => {
    e.preventDefault(); el.classList.remove("over");
    const items = [...(e.dataTransfer.items || [])].map((it) => it.webkitGetAsEntry?.()).filter(Boolean);
    if (!items.length) return onFiles([...e.dataTransfer.files].map((f) => ({ path: f.name, file: f })));
    const out = [];
    const walk = async (entry, pre) => {
      if (entry.isFile) { const f = await new Promise((r, j) => entry.file(r, j)); out.push({ path: pre + f.name, file: f }); }
      else if (entry.isDirectory) { const rd = entry.createReader(); let batch; do { batch = await new Promise((r, j) => rd.readEntries(r, j)); for (const c of batch) await walk(c, pre + entry.name + "/"); } while (batch.length); }
    };
    for (const it of items) await walk(it, "");
    onFiles(out);
  });
  return el;
}

/** A small made-up project folder, so every tool can be tried without your files. */
function sampleFolder() {
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const t = Date.UTC(2026, 10, 20, 10, 30);
  const mk = (path, data, type = "", mins = 0) => ({ path, file: new File([data], base(path), { type, lastModified: t + mins * 6e4 }) });
  const big = "id,name,amount\n" + Array.from({ length: 4000 }, (_, i) => `${i + 1},Customer ${i + 1},${(i * 37.5) % 999}`).join("\n");
  return [
    mk("my-project/README.md", "# My project\n\nA sample folder made by LOCALKIT.\n", "text/markdown", 1),
    mk("my-project/package.json", JSON.stringify({ name: "my-project", version: "1.0.0", scripts: { start: "node index.js" } }, null, 2), "application/json", 2),
    mk("my-project/index.js", "console.log('hello');\n", "text/javascript", 3),
    mk("my-project/src/app.js", "export const app = () => 'app';\n".repeat(40), "text/javascript", 4),
    mk("my-project/src/util.js", "export const add = (a, b) => a + b;\n", "text/javascript", 5),
    mk("my-project/src/util-copy.js", "export const add = (a, b) => a + b;\n", "text/javascript", 6),
    mk("my-project/data/customers.csv", big, "text/csv", 7),
    mk("my-project/data/customers-backup.csv", big, "text/csv", 8),
    mk("my-project/images/logo.png", png, "image/png", 9),
    mk("my-project/images/IMG_2041.JPG", png, "image/jpeg", 10),
    mk("my-project/images/photo copy.png", png, "image/png", 11),
    mk("my-project/docs/invoice.pdf", "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF", "application/pdf", 12),
    mk("my-project/docs/notes.txt", "Remember to back up.\n", "text/plain", 13),
  ];
}
const sampleBtn = (el, fn, label = "Sample folder") => { const b = html(`<div class="bar"><button class="btn ghost sm" id="smp">${label}</button><span class="muted" id="meta"></span></div>`); el.appendChild(b); b.querySelector("#smp").onclick = fn; return b; };
const shell = (root, cls = "") => { const el = html(`<div class="filew ${cls}"></div>`); root.appendChild(el); return el; };
const status = (el, text = "") => { const p = html(`<p class="status" id="out" role="status">${esc(text)}</p>`); el.appendChild(p); return p; };
const setSt = (p, t, cls = "") => { p.className = "status " + cls; p.textContent = t; };

// ---------- archives ----------
async function readArchive(file) {
  const u8 = new Uint8Array(await file.arrayBuffer()), t = detect(u8.subarray(0, 4096), file.name);
  const { unzipSync, gunzipSync } = await fflate();
  if (t?.ext && ["zip", "docx", "xlsx", "pptx", "jar", "apk", "epub", "odt", "ods"].includes(t.ext)) {
    const meta = zipDirectory(u8);
    const entries = meta.map((m) => ({ ...m, data: null }));
    return { kind: "ZIP" + (t.ext !== "zip" ? ` (${t.label})` : ""), entries, get: (name) => { const r = unzipSync(u8, { filter: (f) => f.name === name }); return r[name]; } };
  }
  let tar = null, kind = "TAR";
  if (t?.ext === "gz") { const inner = gunzipSync(u8); if (String.fromCharCode(...inner.subarray(257, 262)) === "ustar") { tar = inner; kind = "TAR.GZ"; } else return { kind: "GZIP", entries: [{ name: file.name.replace(/\.gz$/i, "") || "file", size: inner.length, csize: u8.length, date: file.lastModified, dir: false, data: inner }], get: () => inner }; }
  else if (t?.ext === "tar") tar = u8;
  if (!tar) throw new Error(`"${file.name}" isn't a ZIP, TAR or GZIP archive${t ? ` (it looks like ${t.label})` : ""}. 7z and RAR can't be opened in the browser yet.`);
  const entries = []; let longName = "";
  for (let o = 0; o + 512 <= tar.length;) {
    const h = tar.subarray(o, o + 512); if (h.every((b) => b === 0)) break;
    const str = (a, b) => new TextDecoder().decode(h.subarray(a, b)).replace(/\0.*$/s, "");
    let name = str(0, 100); const prefix = str(345, 500); if (prefix) name = prefix + "/" + name; if (longName) { name = longName; longName = ""; }
    const size = parseInt(str(124, 136).trim() || "0", 8), type = String.fromCharCode(h[156] || 48), mt = parseInt(str(136, 148).trim() || "0", 8) * 1000;
    const data = tar.subarray(o + 512, o + 512 + size);
    if (type === "L") longName = new TextDecoder().decode(data).replace(/\0.*$/s, "");
    else if (type !== "x" && type !== "g") entries.push({ name, size, csize: size, date: mt, dir: type === "5" || name.endsWith("/"), data });
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return { kind, entries, get: (name) => entries.find((e) => e.name === name)?.data };
}
/** Read the ZIP central directory without decompressing anything. */
function zipDirectory(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("This ZIP is damaged (no central directory)");
  let n = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true);
  if (off === 0xffffffff || n === 0xffff) { const loc = eocd - 20; if (dv.getUint32(loc, true) === 0x07064b50) { const z = Number(dv.getBigUint64(loc + 8, true)); n = Number(dv.getBigUint64(z + 32, true)); off = Number(dv.getBigUint64(z + 48, true)); } }
  const out = [];
  for (let i = 0, o = off; i < n && o + 46 <= u8.length; i++) {
    if (dv.getUint32(o, true) !== 0x02014b50) break;
    const flags = dv.getUint16(o + 8, true), method = dv.getUint16(o + 10, true), time = dv.getUint16(o + 12, true), date = dv.getUint16(o + 14, true);
    let csize = dv.getUint32(o + 20, true), size = dv.getUint32(o + 24, true); const nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true);
    const nameBytes = u8.subarray(o + 46, o + 46 + nl), name = flags & 0x800 ? new TextDecoder().decode(nameBytes) : new TextDecoder("utf-8").decode(nameBytes);
    for (let x = o + 46 + nl; x + 4 <= o + 46 + nl + xl;) { const id = dv.getUint16(x, true), len = dv.getUint16(x + 2, true); if (id === 1) { let p = x + 4; if (size === 0xffffffff) { size = Number(dv.getBigUint64(p, true)); p += 8; } if (csize === 0xffffffff) csize = Number(dv.getBigUint64(p, true)); } x += 4 + len; }
    const d = new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
    out.push({ name, size, csize, date: d.getTime(), dir: name.endsWith("/"), encrypted: !!(flags & 1), method: { 0: "stored", 8: "deflate", 9: "deflate64", 12: "bzip2", 14: "lzma", 93: "zstd", 99: "AES" }[method] || "method " + method });
    o += 46 + nl + xl + cl;
  }
  return out;
}
const TEXT_EXT = /\.(txt|md|json|csv|tsv|xml|html?|css|js|mjs|ts|py|rb|go|rs|java|c|h|cpp|sh|yml|yaml|toml|ini|cfg|log|svg|env|gitignore|sql)$/i, IMG_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i;
async function sampleZip() {
  const { zipSync } = await fflate(); const files = {};
  for (const { path, file } of sampleFolder()) files[path] = [new Uint8Array(await file.arrayBuffer()), { mtime: new Date(file.lastModified) }];
  return new File([zipSync(files, { level: 6 })], "my-project.zip", { type: "application/zip" });
}

function archive(root, id) {
  const extract = id === "zip-extractor", el = shell(root, "arch");
  picker(el, { label: "Drop a ZIP, TAR or .tar.gz file", multiple: false, accept: ".zip,.tar,.gz,.tgz,.jar,.apk,.epub,.docx,.xlsx,.pptx,application/zip", onFiles: (fs) => open(fs[0].file) });
  sampleBtn(el, async () => open(await sampleZip()), "Sample ZIP");
  const st = status(el, "Open an archive to see what's inside. Nothing is uploaded.");
  const body = html(`<div class="arch-body" hidden><div class="ctrls"><label class="fld grow"><span>Filter</span><input id="q" placeholder="name or .ext"></label>${extract ? `<div class="bar"><button class="btn sm ghost" id="all">Select all</button><button class="btn sm ghost" id="none">None</button></div>` : ""}</div>
    <div class="tiles" id="tl"></div><div class="arch-split"><div class="arch-list" id="list"></div><aside class="arch-prev" id="prev"><p class="muted">Click a file to preview it.</p></aside></div>
    ${extract ? `<div class="bar"><button class="btn primary" id="dlsel">Download selected</button>${"showDirectoryPicker" in window ? `<button class="btn" id="todir">Extract to a folder…</button>` : ""}<span class="muted" id="selc"></span></div>` : `<div class="bar"><button class="btn sm" id="cplist">Copy file list</button><button class="btn sm ghost" id="csv">Download list (.csv)</button></div>`}</div>`);
  el.appendChild(body);
  const $ = (s) => el.querySelector(s);
  let arc = null, name = "", sel = new Set(), prevUrl = "";
  const files = () => arc.entries.filter((e) => !e.dir);
  const render = () => {
    const q = $("#q").value.trim().toLowerCase(), list = files().filter((e) => !q || e.name.toLowerCase().includes(q));
    const groups = {}; for (const e of list) (groups[dirOf(e.name)] ??= []).push(e);
    $("#list").innerHTML = Object.keys(groups).sort().map((d) => `<div class="arch-dir">${d ? `<b>📁 ${esc(d)}/</b>` : ""}${groups[d].sort((a, b) => a.name.localeCompare(b.name)).map((e) => `<div class="arch-row ${e.name === prevName ? "on" : ""}" data-n="${esc(e.name)}">${extract ? `<input type="checkbox" ${sel.has(e.name) ? "checked" : ""} aria-label="Select ${esc(base(e.name))}">` : ""}<span class="grow">${esc(base(e.name))}${e.encrypted ? ' <span class="warnc small">🔒 encrypted</span>' : ""}${/(^|\/)\.\.(\/|$)|^\//.test(e.name) ? ' <span class="warnc small">⚠ unsafe path</span>' : ""}</span><span class="muted small">${bytes(e.size)}</span>${extract ? "" : `<span class="muted small arch-date">${fmtDate(e.date)}</span>`}</div>`).join("")}</div>`).join("") || `<p class="muted">Nothing matches.</p>`;
    if (extract) $("#selc").textContent = `${sel.size} of ${files().length} selected · ${bytes(files().filter((e) => sel.has(e.name)).reduce((t, e) => t + e.size, 0))}`;
  };
  let prevName = "";
  const preview = async (n) => {
    prevName = n; const e = arc.entries.find((x) => x.name === n), p = $("#prev"); if (prevUrl) URL.revokeObjectURL(prevUrl);
    if (e.encrypted) { p.innerHTML = `<p class="warnc">This file is password-protected; the browser can't decrypt ZIP passwords.</p>`; return render(); }
    let data; try { data = arc.get(n); } catch (err) { p.innerHTML = `<p class="status bad">${esc(err.message)}</p>`; return; }
    const t = detect(data.subarray(0, 4096), n);
    let view = "";
    if (IMG_EXT.test(n) || t?.family === "image") { prevUrl = URL.createObjectURL(new Blob([data], { type: t?.mime || "" })); view = `<img src="${prevUrl}" alt="${esc(base(n))}">`; }
    else if (TEXT_EXT.test(n) || t?.family === "text") view = `<pre class="mono">${esc(new TextDecoder().decode(data.subarray(0, 20000)))}${data.length > 20000 ? "\n…" : ""}</pre>`;
    else view = `<p class="muted">No preview for this type.</p>`;
    p.innerHTML = `<div class="bar"><b class="grow">${esc(base(n))}</b><button class="btn sm" id="dl1">Download</button></div><p class="muted small">${bytes(data.length)} · ${esc(t?.label || "binary")}${e.csize && e.size ? ` · stored at ${Math.round((e.csize / e.size) * 100)}%` : ""}</p>${view}`;
    $("#dl1").onclick = () => download(new Blob([data]), base(n), t?.mime || "application/octet-stream");
    render();
  };
  const open = async (file) => {
    setSt(st, "Reading…");
    try {
      arc = await readArchive(file); name = file.name; sel = new Set(files().map((e) => e.name)); prevName = "";
      const fs = files(), total = fs.reduce((t, e) => t + e.size, 0), comp = fs.reduce((t, e) => t + (e.csize || 0), 0), dirs = new Set(fs.map((e) => dirOf(e.name)).filter(Boolean));
      const risky = fs.filter((e) => /(^|\/)\.\.(\/|$)|^\//.test(e.name)), enc = fs.filter((e) => e.encrypted), exe = fs.filter((e) => /\.(exe|scr|bat|cmd|vbs|vbe|ps1|lnk|msi|com|pif)$/i.test(e.name));
      $("#tl").innerHTML = [["Files", fs.length.toLocaleString()], ["Folders", dirs.size], ["Unpacked size", bytes(total)], ["Archive size", bytes(file.size)], ["Saved by compression", total ? Math.max(0, Math.round((1 - file.size / total) * 100)) + "%" : "—"], ["Format", arc.kind]].map(([l, v]) => `<div class="tile"><b>${esc(v)}</b><span>${l}</span></div>`).join("");
      body.hidden = false; $("#prev").innerHTML = `<p class="muted">Click a file to preview it.</p>`; render();
      const warn = [risky.length && `${risky.length} file(s) with paths that escape the folder (zip-slip)`, enc.length && `${enc.length} encrypted file(s)`, exe.length && `${exe.length} program or script file(s)`, total > 50 * file.size && total > 100e6 && "it expands more than 50× (possible zip bomb)"].filter(Boolean);
      setSt(st, warn.length ? "⚠ " + warn.join(" · ") : `✓ ${name}: ${fs.length} files`, warn.length ? "warnc" : "ok");
      const first = fs.find((e) => TEXT_EXT.test(e.name)); if (first) preview(first.name);
    } catch (e) { setSt(st, e.message, "bad"); }
  };
  $("#q").addEventListener("input", render);
  $("#list").addEventListener("click", (e) => { const row = e.target.closest(".arch-row"); if (!row) return; if (e.target.type === "checkbox") { e.target.checked ? sel.add(row.dataset.n) : sel.delete(row.dataset.n); render(); return; } preview(row.dataset.n); });
  if (extract) {
    $("#all").onclick = () => { files().forEach((e) => sel.add(e.name)); render(); }; $("#none").onclick = () => { sel.clear(); render(); };
    $("#dlsel").onclick = async () => {
      const pick = files().filter((e) => sel.has(e.name) && !e.encrypted); if (!pick.length) return toast("Select some files first");
      if (pick.length === 1) return download(new Blob([arc.get(pick[0].name)]), base(pick[0].name));
      if (pick.length <= 10) { for (const e of pick) { await download(new Blob([arc.get(e.name)]), base(e.name)); await new Promise((r) => setTimeout(r, 250)); } return; }
      const { zipSync } = await fflate(), z = {}; for (const e of pick) z[e.name] = arc.get(e.name);
      download(new Blob([zipSync(z, { level: 6 })], { type: "application/zip" }), name.replace(/\.\w+$/, "") + "-selected.zip", "application/zip"); toast("More than 10 files: saved as one smaller ZIP");
    };
    $("#todir") && ($("#todir").onclick = async () => {
      try {
        const dir = await showDirectoryPicker({ mode: "readwrite" }); let n = 0;
        for (const e of files().filter((x) => sel.has(x.name) && !x.encrypted)) {
          const parts = e.name.split("/").filter((p) => p && p !== "." && p !== ".."); let d = dir;
          for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
          const w = await (await d.getFileHandle(parts.at(-1), { create: true })).createWritable(); await w.write(arc.get(e.name)); await w.close(); n++;
        }
        setSt(st, `✓ Extracted ${n} files into "${dir.name}"`, "ok");
      } catch (e) { if (e.name !== "AbortError") setSt(st, "Couldn't write there: " + e.message, "bad"); }
    });
  } else {
    const rows = () => files().map((e) => [e.name, e.size, e.csize, new Date(e.date).toISOString()]);
    $("#cplist").onclick = () => copy(files().map((e) => e.name).join("\n"));
    $("#csv").onclick = () => download("path,size,compressed,modified\n" + rows().map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n"), name.replace(/\.\w+$/, "") + "-contents.csv", "text/csv");
  }
  $("#smp").click();
}

// ---------- ZIP creator ----------
function zipCreator(root) {
  const el = shell(root);
  picker(el, { label: "Drop files and folders to bundle", folder: true, onFiles: (fs) => add(fs) });
  sampleBtn(el, () => add(sampleFolder()));
  const opts = html(`<div class="ctrls"><label class="fld grow"><span>ZIP name</span><input id="zn" value="archive"></label><label class="fld"><span>Compression</span><select id="lvl"><option value="0">None (fastest; best for photos, videos)</option><option value="6" selected>Normal</option><option value="9">Maximum</option></select></label><label class="fld chk"><input type="checkbox" id="flat"><span>Put everything at the top level</span></label><label class="fld chk"><input type="checkbox" id="junk" checked><span>Skip .DS_Store / Thumbs.db</span></label></div>`);
  el.appendChild(opts);
  const st = status(el, "Add files or a folder.");
  const list = html(`<div><div class="file-table" id="list"></div><div class="bar"><button class="btn primary" id="go" disabled>Create ZIP</button><button class="btn ghost sm" id="clr">Clear</button></div></div>`); el.appendChild(list);
  const $ = (s) => el.querySelector(s); let items = [];
  const render = () => {
    const total = items.reduce((t, x) => t + x.file.size, 0);
    $("#list").innerHTML = items.length ? `<table class="kv grid small"><tr><th>Path in ZIP</th><th>Size</th><th></th></tr>${items.slice(0, 500).map((x, i) => `<tr><td>${esc($("#flat").checked ? base(x.path) : x.path)}</td><td>${bytes(x.file.size)}</td><td><button class="btn sm ghost" data-rm="${i}" aria-label="Remove">✕</button></td></tr>`).join("")}</table>${items.length > 500 ? `<p class="muted small">…and ${items.length - 500} more</p>` : ""}` : "";
    $("#go").disabled = !items.length; $("#meta").textContent = items.length ? `${items.length} files · ${bytes(total)}` : "";
    if (items.length) setSt(st, `${items.length} files ready (${bytes(total)})`);
  };
  const add = (fs) => { const junk = $("#junk").checked; for (const f of fs) if (!(junk && /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(f.path)) && !items.some((x) => x.path === f.path)) items.push(f); if (!$("#zn").dataset.touched && items.length) { const top = items[0].path.split("/")[0]; $("#zn").value = items.every((x) => x.path.startsWith(top + "/")) ? top : "archive"; } render(); };
  $("#zn").addEventListener("input", () => ($("#zn").dataset.touched = 1));
  $("#list").onclick = (e) => { const i = e.target.dataset.rm; if (i != null) { items.splice(i, 1); render(); } };
  $("#flat").onchange = render; $("#clr").onclick = () => { items = []; render(); setSt(st, "Add files or a folder."); };
  $("#go").onclick = async () => {
    setSt(st, "Compressing…"); $("#go").disabled = true;
    try {
      const { zip } = await fflate(), lvl = +$("#lvl").value, z = {}, seen = new Map();
      for (const x of items) { let p = $("#flat").checked ? base(x.path) : x.path; if (seen.has(p)) { const n = seen.get(p) + 1; seen.set(p, n); p = p.replace(/(\.[^./]+)?$/, ` (${n})$1`); } else seen.set(p, 1); z[p] = [new Uint8Array(await x.file.arrayBuffer()), { level: /\.(jpe?g|png|gif|webp|avif|mp4|mov|webm|mp3|m4a|zip|gz|7z|rar|pdf)$/i.test(p) ? 0 : lvl, mtime: new Date(x.file.lastModified || Date.now()) }]; }
      const data = await new Promise((res, rej) => zip(z, (err, d) => (err ? rej(err) : res(d))));
      const total = items.reduce((t, x) => t + x.file.size, 0), name = ($("#zn").value.trim() || "archive").replace(/\.zip$/i, "") + ".zip";
      download(new Blob([data], { type: "application/zip" }), name, "application/zip");
      setSt(st, `✓ ${name}: ${bytes(data.length)} (${total ? Math.round((1 - data.length / total) * 100) : 0}% smaller than the ${bytes(total)} of files)`, "ok");
    } catch (e) { setSt(st, e.message, "bad"); } finally { $("#go").disabled = false; }
  };
  $("#smp").click();
}

// ---------- type detector ----------
function typeDetector(root) {
  const el = shell(root);
  picker(el, { label: "Drop files to identify them by their contents", folder: true, onFiles: (fs) => run(fs) });
  sampleBtn(el, () => { const s = sampleFolder(); s.push({ path: "my-project/downloads/report.pdf", file: new File([s[8].file], "report.pdf") }, { path: "my-project/downloads/setup.txt", file: new File([Uint8Array.of(0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0)], "setup.txt") }); run(s); }, "Sample files");
  const st = status(el, "Drop any files.");
  const res = html(`<div id="res"></div>`); el.appendChild(res);
  const run = async (fs) => {
    const rows = [];
    for (const { path, file } of fs) { const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer()), t = detect(head, file.name), ext = extOf(file.name); rows.push({ path, size: file.size, t, ext, ok: extMatches(ext, t?.ext) }); }
    const bad = rows.filter((r) => !r.ok);
    res.innerHTML = `<table class="kv grid small"><tr><th>File</th><th>Really is</th><th>MIME</th><th>Extension</th><th>Size</th></tr>${rows.map((r) => `<tr class="${r.ok ? "" : "rowwarn"}"><td>${esc(r.path)}</td><td><b>${esc(r.t?.label || "Unknown binary")}</b><div class="muted">${esc(r.t?.how || "no known signature")}</div></td><td class="mono">${esc(r.t?.mime || "application/octet-stream")}</td><td>${r.ext ? "." + esc(r.ext) : "none"} ${r.ok ? '<span class="okc">✓</span>' : `<span class="warnc">✕ should be .${esc(r.t?.ext || "?")}</span>`}</td><td>${bytes(r.size)}</td></tr>`).join("")}</table><div class="bar"><button class="btn sm" id="csv">Download as CSV</button></div>`;
    res.querySelector("#csv").onclick = () => download("file,detected,mime,extension,matches,size\n" + rows.map((r) => [r.path, r.t?.label || "unknown", r.t?.mime || "", r.ext, r.ok, r.size].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n"), "file-types.csv", "text/csv");
    setSt(st, bad.length ? `⚠ ${bad.length} of ${rows.length} files have an extension that doesn't match their contents` : `✓ All ${rows.length} files are what their names say`, bad.length ? "warnc" : "ok");
  };
  $q(el, "#smp").click();
}
const $q = (el, s) => el.querySelector(s);

// ---------- size analyzer & folder overview ----------
const FAMILY = (p, t) => { const e = extOf(p); if (/^(jpe?g|png|gif|webp|avif|heic|bmp|tiff?|svg|ico|raw|cr2|nef|dng|psd)$/.test(e)) return "Images"; if (/^(mp4|mov|m4v|webm|mkv|avi|wmv|3gp)$/.test(e)) return "Video"; if (/^(mp3|wav|m4a|aac|flac|ogg|opus|wma|aiff?)$/.test(e)) return "Audio"; if (/^(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|pages|numbers|key|epub)$/.test(e)) return "Documents"; if (/^(zip|rar|7z|gz|tgz|tar|bz2|xz|dmg|iso)$/.test(e)) return "Archives"; if (/^(js|mjs|ts|tsx|jsx|py|rb|go|rs|java|c|h|cpp|cs|php|swift|kt|sh|html?|css|scss|vue|svelte|json|ya?ml|toml|xml|sql)$/.test(e)) return "Code & data"; if (/^(txt|md|csv|tsv|log|ini|cfg)$/.test(e)) return "Text"; if (/^(exe|dll|msi|app|apk|deb|rpm|bin|so|dylib)$/.test(e)) return "Programs"; if (/^(ttf|otf|woff2?)$/.test(e)) return "Fonts"; return "Other"; };
const COLORS = { Images: "#4f8cff", Video: "#e0559a", Audio: "#f29f3d", Documents: "#43b581", Archives: "#a070e8", "Code & data": "#2bb8c4", Text: "#9aa4b6", Programs: "#e5534b", Fonts: "#c9a227", Other: "#6b7280" };
function barRows(entries, total, color) { const max = Math.max(...entries.map((e) => e[1]), 1); return entries.map(([k, v, extra]) => `<div class="sz-row"><span class="sz-k" title="${esc(k)}">${esc(k)}</span><span class="sz-bar"><i style="width:${((v / max) * 100).toFixed(1)}%;background:${color?.(k) || "var(--accent-ink)"}"></i></span><span class="sz-v">${bytes(v)}</span><span class="sz-p muted">${((v / total) * 100).toFixed(1)}%${extra ? " · " + esc(extra) : ""}</span></div>`).join(""); }

function sizeAnalyzer(root) {
  const el = shell(root);
  picker(el, { label: "Drop a folder (or many files) to see what takes up space", folder: true, onFiles: (fs) => run(fs) });
  sampleBtn(el, () => run(sampleFolder()));
  const st = status(el, "Choose a folder. Only names and sizes are read.");
  const res = html(`<div id="res" class="sz"></div>`); el.appendChild(res);
  const run = (fs) => {
    const total = fs.reduce((t, x) => t + x.file.size, 0) || 1, byDir = {}, byFam = {}, byExt = {};
    for (const { path, file } of fs) { const parts = path.split("/"), top = parts.length > 2 ? parts.slice(0, 2).join("/") : parts.length === 2 ? parts[0] + "/ (files)" : "(top level)"; byDir[top] = (byDir[top] || 0) + file.size; const f = FAMILY(path); byFam[f] = (byFam[f] || 0) + file.size; const e = extOf(path) || "(none)"; (byExt[e] ??= [0, 0]); byExt[e][0] += file.size; byExt[e][1]++; }
    const sort = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
    const largest = [...fs].sort((a, b) => b.file.size - a.file.size).slice(0, 20);
    const famSorted = sort(byFam);
    res.innerHTML = `<div class="tiles">${[["Total size", bytes(total)], ["Files", fs.length.toLocaleString()], ["Largest file", bytes(largest[0]?.file.size || 0)], ["Biggest type", famSorted[0]?.[0] || "—"]].map(([l, v]) => `<div class="tile"><b>${esc(v)}</b><span>${l}</span></div>`).join("")}</div>
      <div class="sz-stack" role="img" aria-label="Share of space by type">${famSorted.map(([k, v]) => `<i style="flex:${v};background:${COLORS[k]}" title="${esc(k)}: ${bytes(v)}"></i>`).join("")}</div>
      <div class="sz-legend">${famSorted.map(([k, v]) => `<span><i style="background:${COLORS[k]}"></i>${esc(k)} ${((v / total) * 100).toFixed(0)}%</span>`).join("")}</div>
      <div class="dx-split"><section><h3>By folder</h3>${barRows(sort(byDir).slice(0, 25), total)}</section><section><h3>By type</h3>${barRows(famSorted, total, (k) => COLORS[k])}</section></div>
      <section><h3>Largest files</h3>${barRows(largest.map((x) => [x.path, x.file.size]), total)}</section>
      <section><h3>By extension</h3>${barRows(Object.entries(byExt).sort((a, b) => b[1][0] - a[1][0]).slice(0, 25).map(([k, [v, n]]) => ["." + k, v, `${n} file${n > 1 ? "s" : ""}`]), total)}</section>
      <div class="bar"><button class="btn sm" id="csv">Download full list (.csv)</button></div>`;
    res.querySelector("#csv").onclick = () => download("path,bytes,type,modified\n" + [...fs].sort((a, b) => b.file.size - a.file.size).map((x) => `"${x.path.replace(/"/g, '""')}",${x.file.size},${FAMILY(x.path)},${new Date(x.file.lastModified).toISOString()}`).join("\n"), "folder-sizes.csv", "text/csv");
    setSt(st, `✓ ${fs.length.toLocaleString()} files, ${bytes(total)}`, "ok");
  };
  $q(el, "#smp").click();
}

function overview(root) {
  const el = shell(root);
  picker(el, { label: "Drop a folder to get an overview", folder: true, onFiles: (fs) => run(fs) });
  sampleBtn(el, () => run(sampleFolder()));
  const st = status(el, "Choose a folder. Only names, sizes and dates are read.");
  const res = html(`<div id="res" class="sz"></div>`); el.appendChild(res);
  const run = (fs) => {
    const total = fs.reduce((t, x) => t + x.file.size, 0), fam = {}, ext = {}, dirs = new Set();
    for (const { path, file } of fs) { const f = FAMILY(path); (fam[f] ??= { n: 0, s: 0 }); fam[f].n++; fam[f].s += file.size; const e = extOf(path) || "(none)"; ext[e] = (ext[e] || 0) + 1; let d = dirOf(path); while (d) { dirs.add(d); d = dirOf(d); } }
    const byTime = [...fs].sort((a, b) => a.file.lastModified - b.file.lastModified), deepest = fs.reduce((m, x) => (x.path.split("/").length > m.path.split("/").length ? x : m), fs[0] || { path: "" });
    const hidden = fs.filter((x) => x.path.split("/").some((p) => p.startsWith("."))).length, empty = fs.filter((x) => !x.file.size).length;
    res.innerHTML = `<div class="tiles">${[["Files", fs.length.toLocaleString()], ["Folders", dirs.size.toLocaleString()], ["Total size", bytes(total)], ["File types", Object.keys(ext).length], ["Hidden files", hidden], ["Empty files", empty]].map(([l, v]) => `<div class="tile"><b>${esc(v)}</b><span>${l}</span></div>`).join("")}</div>
      <table class="kv grid small" id="tbl"><tr><th>Kind</th><th>Files</th><th>Size</th><th>Share of files</th></tr>${Object.entries(fam).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<tr><td><i class="dot" style="background:${COLORS[k]}"></i> ${esc(k)}</td><td>${v.n}</td><td>${bytes(v.s)}</td><td><span class="sz-bar inline"><i style="width:${((v.n / fs.length) * 100).toFixed(1)}%;background:${COLORS[k]}"></i></span> ${((v.n / fs.length) * 100).toFixed(0)}%</td></tr>`).join("")}</table>
      <h3>Extensions</h3><div class="chips">${Object.entries(ext).sort((a, b) => b[1] - a[1]).map(([e, n]) => `<span class="dx-chip">.${esc(e)} <b>${n}</b></span>`).join("")}</div>
      <table class="kv small"><tr><th>Oldest change</th><td>${esc(byTime[0]?.path || "")} · ${fmtDate(byTime[0]?.file.lastModified)}</td></tr><tr><th>Newest change</th><td>${esc(byTime.at(-1)?.path || "")} · ${fmtDate(byTime.at(-1)?.file.lastModified)}</td></tr><tr><th>Deepest path</th><td>${esc(deepest.path)} (${deepest.path.split("/").length - 1} folders deep)</td></tr><tr><th>Longest name</th><td>${esc(fs.reduce((m, x) => (base(x.path).length > m.length ? base(x.path) : m), ""))}</td></tr></table>
      <div class="bar"><button class="btn sm" id="tree">Copy as tree</button><button class="btn sm ghost" id="csv">Download list (.csv)</button></div>`;
    res.querySelector("#tree").onclick = () => copy(tree(fs.map((x) => x.path)));
    res.querySelector("#csv").onclick = () => download("path,kind,bytes,modified\n" + fs.map((x) => `"${x.path.replace(/"/g, '""')}",${FAMILY(x.path)},${x.file.size},${new Date(x.file.lastModified).toISOString()}`).join("\n"), "folder-overview.csv", "text/csv");
    setSt(st, `✓ ${fs.length.toLocaleString()} files in ${dirs.size} folders`, "ok");
  };
  $q(el, "#smp").click();
}
function tree(paths) {
  const rootN = {}; for (const p of paths.sort()) { let n = rootN; for (const part of p.split("/")) n = n[part] ??= {}; }
  const lines = []; const walk = (n, pre) => { const ks = Object.keys(n); ks.forEach((k, i) => { const last = i === ks.length - 1; lines.push(pre + (last ? "└── " : "├── ") + k); walk(n[k], pre + (last ? "    " : "│   ")); }); };
  walk(rootN, ""); return lines.join("\n");
}

// ---------- batch rename ----------
function batchRename(root) {
  const el = shell(root);
  picker(el, { label: "Drop the files to rename", folder: true, onFiles: (fs) => { items.push(...fs); render(); } });
  sampleBtn(el, () => { items = sampleFolder().filter((x) => /\.(png|jpe?g|JPG)$/i.test(x.path) || x.path.endsWith(".txt")); render(); }, "Sample files");
  const s = store.get("ren:opts", {});
  const opts = html(`<div class="dxw"><div class="ctrls"><label class="fld grow"><span>New name pattern</span><input id="pat" class="mono" value="${esc(s.pat ?? "{folder}-{date}-{n}")}"></label><label class="fld"><span>Start number</span><input id="n0" type="number" value="${s.n0 ?? 1}" min="0"></label><label class="fld"><span>Digits</span><input id="pad" type="number" value="${s.pad ?? 3}" min="1" max="8"></label></div>
    <p class="muted small">Tokens: <code>{name}</code> original name, <code>{ext}</code> extension, <code>{n}</code> counter, <code>{date}</code> file date (YYYY-MM-DD), <code>{time}</code>, <code>{folder}</code> parent folder, <code>{size}</code> in KB. Example: <code>holiday-{date}-{n}</code></p>
    <div class="ctrls"><label class="fld grow"><span>Find (in the result)</span><input id="find" class="mono" value="${esc(s.find ?? "")}"></label><label class="fld grow"><span>Replace with</span><input id="rep" class="mono" value="${esc(s.rep ?? "")}"></label><label class="fld chk"><input type="checkbox" id="rx" ${s.rx ? "checked" : ""}><span>Regex</span></label></div>
    <div class="ctrls"><label class="fld"><span>Letters</span><select id="case"><option value="">Keep</option><option value="lower">lowercase</option><option value="upper">UPPERCASE</option><option value="title">Title Case</option></select></label><label class="fld"><span>Spaces</span><select id="sp"><option value="">Keep</option><option value="-">→ hyphens</option><option value="_">→ underscores</option><option value="">→ remove</option></select></label><label class="fld"><span>Extension</span><select id="extc"><option value="keep">Keep</option><option value="lower">lowercase (.JPG → .jpg)</option><option value="upper">UPPERCASE</option></select></label><label class="fld"><span>Order</span><select id="ord"><option value="name">By name</option><option value="date">By date</option><option value="size">By size</option><option value="added">As added</option></select></label></div></div>`);
  el.appendChild(opts);
  ["case", "sp", "extc", "ord"].forEach((k) => { if (s[k] != null) opts.querySelector("#" + k).value = s[k]; });
  const st = status(el, "Add files.");
  const res = html(`<div><div id="list" class="file-table"></div><div class="bar"><button class="btn primary" id="go" disabled>Download renamed (.zip)</button><button class="btn ghost sm" id="cpmap">Copy rename list</button><button class="btn ghost sm" id="clr">Clear</button></div></div>`); el.appendChild(res);
  const $ = (q) => el.querySelector(q); let items = [], plan = [];
  const pad = (n, w) => String(n).padStart(w, "0");
  const compute = () => {
    const ord = $("#ord").value, list = [...items]; if (ord === "name") list.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })); if (ord === "date") list.sort((a, b) => a.file.lastModified - b.file.lastModified); if (ord === "size") list.sort((a, b) => a.file.size - b.file.size);
    let re = null; if ($("#find").value) { try { re = $("#rx").checked ? new RegExp($("#find").value, "g") : null; } catch (e) { setSt(st, "Regex error: " + e.message, "bad"); return []; } }
    const used = new Map();
    return list.map((x, i) => {
      const nm = base(x.path), dot = nm.lastIndexOf("."), stem = dot > 0 ? nm.slice(0, dot) : nm; let ext = dot > 0 ? nm.slice(dot + 1) : ""; const d = new Date(x.file.lastModified);
      let out = $("#pat").value.replace(/\{(name|ext|n|date|time|folder|size)\}/g, (_, k) => ({ name: stem, ext, n: pad(+$("#n0").value + i, +$("#pad").value), date: `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`, time: `${pad(d.getHours(), 2)}${pad(d.getMinutes(), 2)}${pad(d.getSeconds(), 2)}`, folder: base(dirOf(x.path)) || "files", size: Math.round(x.file.size / 1024) })[k]);
      if ($("#find").value) out = re ? out.replace(re, $("#rep").value) : out.split($("#find").value).join($("#rep").value);
      const c = $("#case").value; if (c === "lower") out = out.toLowerCase(); if (c === "upper") out = out.toUpperCase(); if (c === "title") out = out.toLowerCase().replace(/(^|[\s_-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
      if ($("#sp").selectedIndex > 0) out = out.replace(/\s+/g, $("#sp").value);
      out = out.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim() || "file";
      if ($("#extc").value === "lower") ext = ext.toLowerCase(); if ($("#extc").value === "upper") ext = ext.toUpperCase();
      let full = ext && !$("#pat").value.includes("{ext}") ? `${out}.${ext}` : out;
      const k = full.toLowerCase(); if (used.has(k)) { const n = used.get(k) + 1; used.set(k, n); full = full.replace(/(\.[^.]+)?$/, `-${n}$1`); } else used.set(k, 1);
      return { from: x, to: full };
    });
  };
  const render = () => {
    store.set("ren:opts", Object.fromEntries(["pat", "n0", "pad", "find", "rep", "case", "sp", "extc", "ord"].map((k) => [k, $("#" + k).value]).concat([["rx", $("#rx").checked]])));
    plan = compute(); $("#go").disabled = !plan.length; $("#meta").textContent = items.length ? `${items.length} files` : "";
    $("#list").innerHTML = plan.length ? `<table class="kv grid small"><tr><th>Before</th><th></th><th>After</th></tr>${plan.slice(0, 400).map((p) => `<tr><td>${esc(base(p.from.path))}</td><td class="muted">→</td><td class="${base(p.from.path) === p.to ? "muted" : ""}"><b>${esc(p.to)}</b></td></tr>`).join("")}</table>` : "";
    if (plan.length) setSt(st, `${plan.filter((p) => base(p.from.path) !== p.to).length} of ${plan.length} names change`, "ok");
  };
  opts.addEventListener("input", render); opts.addEventListener("change", render);
  $("#clr").onclick = () => { items = []; render(); setSt(st, "Add files."); };
  $("#cpmap").onclick = () => copy(plan.map((p) => `${p.from.path} -> ${p.to}`).join("\n"));
  $("#go").onclick = async () => { const { zipSync } = await fflate(), z = {}; for (const p of plan) z[p.to] = [new Uint8Array(await p.from.file.arrayBuffer()), { level: 0, mtime: new Date(p.from.file.lastModified) }]; download(new Blob([zipSync(z)], { type: "application/zip" }), "renamed-files.zip", "application/zip"); setSt(st, `✓ ${plan.length} files saved in renamed-files.zip. Browsers can't rename files on your disk directly, so unzip it where you like.`, "ok"); };
  $("#smp").click();
}

// ---------- duplicates ----------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(file) { if (file.size > 1.5e9) throw new Error(`${file.name} is too big to hash here`); return hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())); }
function dupes(root) {
  const el = shell(root);
  picker(el, { label: "Drop a folder (or files) to find duplicates", folder: true, onFiles: (fs) => run(fs) });
  sampleBtn(el, () => run(sampleFolder()));
  const st = status(el, "Files are compared by SHA-256 of their contents, so renamed copies are found too.");
  const res = html(`<div id="res"></div>`); el.appendChild(res);
  const run = async (fs) => {
    const bySize = {}; for (const x of fs) if (x.file.size > 0) (bySize[x.file.size] ??= []).push(x);
    const cands = Object.values(bySize).filter((g) => g.length > 1).flat(); const byHash = {}; let i = 0;
    for (const x of cands) { setSt(st, `Hashing ${++i} of ${cands.length}…`); (byHash[await sha256(x.file)] ??= []).push(x); }
    const groups = Object.entries(byHash).filter(([, g]) => g.length > 1).sort((a, b) => b[1][0].file.size * (b[1].length - 1) - a[1][0].file.size * (a[1].length - 1));
    const wasted = groups.reduce((t, [, g]) => t + g[0].file.size * (g.length - 1), 0);
    res.innerHTML = groups.length ? `<div class="tiles">${[["Duplicate groups", groups.length], ["Extra copies", groups.reduce((t, [, g]) => t + g.length - 1, 0)], ["Space you could free", bytes(wasted)], ["Files checked", fs.length]].map(([l, v]) => `<div class="tile"><b>${esc(v)}</b><span>${l}</span></div>`).join("")}</div>${groups.map(([h, g]) => `<section class="dup"><div class="bar"><b>${g.length} copies · ${bytes(g[0].file.size)} each</b><span class="muted small mono">${h.slice(0, 16)}…</span></div><ul>${g.sort((a, b) => a.file.lastModified - b.file.lastModified).map((x, k) => `<li>${k === 0 ? '<span class="okc small">oldest</span> ' : ""}${esc(x.path)} <span class="muted small">${fmtDate(x.file.lastModified)}</span></li>`).join("")}</ul></section>`).join("")}<div class="bar"><button class="btn sm" id="csv">Download report (.csv)</button></div>` : "";
    res.querySelector("#csv")?.addEventListener("click", () => download("group,sha256,path,bytes,modified\n" + groups.flatMap(([h, g], gi) => g.map((x) => `${gi + 1},${h},"${x.path.replace(/"/g, '""')}",${x.file.size},${new Date(x.file.lastModified).toISOString()}`)).join("\n"), "duplicates.csv", "text/csv"));
    setSt(st, groups.length ? `✓ Found ${groups.length} set${groups.length > 1 ? "s" : ""} of identical files. Nothing was deleted: browsers can't delete files, so use this list.` : `✓ No duplicates among ${fs.length} files`, "ok");
  };
  $q(el, "#smp").click();
}

// ---------- compare ----------
function compare(root) {
  const el = shell(root, "cmp");
  const two = html(`<div class="dx-split"><div class="slot-a"></div><div class="slot-b"></div></div>`); el.appendChild(two);
  const files = [null, null];
  picker(two.querySelector(".slot-a"), { label: "First file", multiple: false, onFiles: (fs) => { files[0] = fs[0].file; run(); } });
  picker(two.querySelector(".slot-b"), { label: "Second file", multiple: false, onFiles: (fs) => { files[1] = fs[0].file; run(); } });
  sampleBtn(el, () => { const a = enc.encode("LOCALKIT sample file.\nVersion 1 of the text, with a few lines.\nThe end.\n"), b = a.slice(); b[30] = 50; files[0] = new File([a], "version-a.txt"); files[1] = new File([b], "version-b.txt"); run(); }, "Sample pair");
  const st = status(el, "Choose two files.");
  const res = html(`<div id="res"></div>`); el.appendChild(res);
  const run = async () => {
    if (!files[0] || !files[1]) { setSt(st, files[0] || files[1] ? "Now choose the other file." : "Choose two files."); return; }
    setSt(st, "Comparing…");
    const [a, b] = files, [ha, hb] = await Promise.all([sha256(a), sha256(b)]), same = ha === hb;
    let firstDiff = -1, diffCount = 0, ctx = "";
    if (!same) {
      const ua = new Uint8Array(await a.arrayBuffer()), ub = new Uint8Array(await b.arrayBuffer()), n = Math.min(ua.length, ub.length);
      for (let i = 0; i < n; i++) if (ua[i] !== ub[i]) { if (firstDiff < 0) firstDiff = i; diffCount++; }
      if (firstDiff < 0) firstDiff = n;
      const s = Math.max(0, firstDiff - 8), row = (u) => [...u.subarray(s, s + 24)].map((x, k) => `<span class="${s + k === firstDiff ? "hit" : ""}">${x.toString(16).padStart(2, "0")}</span>`).join(" ");
      ctx = `<h3>Around the first difference (offset ${firstDiff.toLocaleString()} = 0x${firstDiff.toString(16)})</h3><div class="mono small cmp-hex"><div><b>A</b> ${row(ua)}</div><div><b>B</b> ${row(ub)}</div></div>`;
    }
    res.innerHTML = `<table class="kv"><tr><th></th><th>A: ${esc(a.name)}</th><th>B: ${esc(b.name)}</th></tr><tr><th>Size</th><td>${bytes(a.size)} (${a.size.toLocaleString()} bytes)</td><td>${bytes(b.size)} (${b.size.toLocaleString()} bytes)</td></tr><tr><th>Modified</th><td>${fmtDate(a.lastModified)}</td><td>${fmtDate(b.lastModified)}</td></tr><tr><th>SHA-256</th><td class="mono small">${ha}</td><td class="mono small">${hb}</td></tr>${same ? "" : `<tr><th>Differences</th><td colspan="2">${diffCount.toLocaleString()} differing bytes in the shared length${a.size !== b.size ? `, and ${Math.abs(a.size - b.size).toLocaleString()} extra bytes in ${a.size > b.size ? "A" : "B"}` : ""}</td></tr>`}</table>${ctx}${same ? "" : `<p class="muted small">For text files, the Text Diff tool shows line-by-line changes.</p>`}`;
    setSt(st, same ? "✓ Identical: every byte matches" : `✕ Different: first change at byte ${firstDiff.toLocaleString()}`, same ? "ok" : "warnc");
  };
  $q(el, "#smp").click();
}
