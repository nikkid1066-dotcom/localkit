// Generative image tools: NFT collection generator (layered traits with rarity weights → images + ERC-721 metadata),
// generative art, pixel avatars and identicons. No blockchain, no uploads: you get files to mint wherever you like.
import { html, esc, download, toast, vendorImport, store } from "../ui.js";

export const IMPLEMENTED = ["nft-art-generator", "generative-art-generator", "pixel-avatar-generator", "identicon-generator"];
const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
export function rng(seed) { let h = 1779033703 ^ String(seed).length; for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); } return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
const PALETTES = { Sunset: ["#0b1d51", "#725cad", "#ff6f91", "#ff9671", "#ffc75f", "#f9f871"], Ocean: ["#03045e", "#0077b6", "#00b4d8", "#90e0ef", "#caf0f8", "#ffffff"], Forest: ["#081c15", "#1b4332", "#40916c", "#74c69d", "#b7e4c7", "#d8f3dc"], Bauhaus: ["#f1e9da", "#2e294e", "#d90368", "#ffd400", "#0066ff", "#111111"], Neon: ["#0d0221", "#261447", "#ff3864", "#2de2e6", "#f6019d", "#fff700"], Mono: ["#0a0a0a", "#333333", "#777777", "#bbbbbb", "#eeeeee", "#ffffff"], Candy: ["#fff1f2", "#ffafcc", "#cdb4db", "#a2d2ff", "#bde0fe", "#ffc8dd"] };

export default function mount(root, { tool }) { return ({ "nft-art-generator": nft, "generative-art-generator": genArt, "pixel-avatar-generator": avatars, "identicon-generator": identicons })[tool.id](root); }

// ---------- NFT collection generator ----------
function demoLayers() {
  const S = 512, L = [], add = (trait, value, weight, draw) => { const c = mk(S, S), g = c.getContext("2d"); draw(g); L.push({ trait, value, weight, img: c }); };
  [["Sky", "#7dd3fc", 30], ["Peach", "#fdba74", 25], ["Mint", "#86efac", 25], ["Night", "#1e1b4b", 12], ["Gold", "#facc15", 8]].forEach(([n, col, w]) => add("1 Background", n, w, (g) => { g.fillStyle = col; g.fillRect(0, 0, S, S); }));
  [["Blue", "#3b82f6", 35], ["Pink", "#ec4899", 30], ["Green", "#22c55e", 25], ["Robot", "#94a3b8", 10]].forEach(([n, col, w]) => add("2 Body", n, w, (g) => { g.fillStyle = col; g.beginPath(); g.ellipse(256, 330, 150, 170, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.ellipse(210, 280, 50, 70, -0.4, 0, Math.PI * 2); g.fill(); }));
  [["Round", 40, (g) => { for (const x of [205, 307]) { g.fillStyle = "#fff"; g.beginPath(); g.arc(x, 290, 30, 0, 7); g.fill(); g.fillStyle = "#111"; g.beginPath(); g.arc(x + 6, 294, 14, 0, 7); g.fill(); } }], ["Sleepy", 30, (g) => { g.strokeStyle = "#111"; g.lineWidth = 9; g.lineCap = "round"; for (const x of [205, 307]) { g.beginPath(); g.arc(x, 285, 24, 0.2, Math.PI - 0.2); g.stroke(); } }], ["Laser", 10, (g) => { g.fillStyle = "#ef4444"; g.fillRect(170, 275, 175, 26); g.fillStyle = "rgba(239,68,68,.35)"; g.fillRect(345, 280, 170, 16); }], ["Shades", 20, (g) => { g.fillStyle = "#111"; g.beginPath(); g.roundRect(160, 268, 90, 46, 12); g.roundRect(262, 268, 90, 46, 12); g.fill(); g.fillRect(240, 280, 32, 8); }]].forEach(([n, w, d]) => add("3 Eyes", n, w, d));
  [["Smile", 45, (g) => { g.strokeStyle = "#111"; g.lineWidth = 8; g.lineCap = "round"; g.beginPath(); g.arc(256, 360, 40, 0.3, Math.PI - 0.3); g.stroke(); }], ["Open", 30, (g) => { g.fillStyle = "#7f1d1d"; g.beginPath(); g.ellipse(256, 380, 34, 24, 0, 0, 7); g.fill(); }], ["Fangs", 25, (g) => { g.strokeStyle = "#111"; g.lineWidth = 7; g.beginPath(); g.moveTo(216, 370); g.lineTo(296, 370); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(228, 372); g.lineTo(238, 396); g.lineTo(248, 372); g.moveTo(264, 372); g.lineTo(274, 396); g.lineTo(284, 372); g.fill(); }]].forEach(([n, w, d]) => add("4 Mouth", n, w, d));
  [["None", 40, () => {}], ["Crown", 8, (g) => { g.fillStyle = "#facc15"; g.beginPath(); g.moveTo(180, 175); g.lineTo(195, 105); g.lineTo(230, 150); g.lineTo(256, 95); g.lineTo(282, 150); g.lineTo(317, 105); g.lineTo(332, 175); g.closePath(); g.fill(); }], ["Cap", 30, (g) => { g.fillStyle = "#ef4444"; g.beginPath(); g.arc(256, 185, 95, Math.PI, 0); g.fill(); g.fillRect(256, 178, 150, 18); }], ["Halo", 12, (g) => { g.strokeStyle = "#fde047"; g.lineWidth = 12; g.beginPath(); g.ellipse(256, 120, 90, 24, 0, 0, 7); g.stroke(); }], ["Antenna", 10, (g) => { g.strokeStyle = "#111"; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 165); g.lineTo(256, 95); g.stroke(); g.fillStyle = "#f43f5e"; g.beginPath(); g.arc(256, 90, 16, 0, 7); g.fill(); }]].forEach(([n, w, d]) => add("5 Headwear", n, w, d));
  return L;
}
function parseName(path) {
  // "Background/Blue#20.png", "1-Background__Blue#20.png", "Background_Blue.png"
  const parts = path.split("/").filter(Boolean), file = parts.pop().replace(/\.[^.]+$/, "");
  let trait, value; if (parts.length) { trait = parts.pop(); value = file; } else { const m = /^(.+?)(?:__|_|-)(.+)$/.exec(file); trait = m ? m[1] : "Layer"; value = m ? m[2] : file; }
  const wm = /#(\d+(?:\.\d+)?)$/.exec(value); const weight = wm ? +wm[1] : 10; value = value.replace(/#[\d.]+$/, "");
  return { trait, value: value.replace(/[_-]+/g, " ").trim(), weight };
}
function nft(root) {
  const el = html(`<div class="shw">
    <p class="muted">Make a collection of unique images from trait layers (background, body, eyes, hat…), with rarity weights. You get the images plus ERC-721 metadata JSON, ready to upload to IPFS and mint on any marketplace. Nothing is minted or uploaded here.</p>
    <div class="bar"><label class="btn primary">Choose layer folder<input type="file" id="dir" webkitdirectory multiple hidden></label><label class="btn">Choose layer files<input type="file" id="files" accept="image/png,image/webp,image/svg+xml,image/gif" multiple hidden></label><button class="btn ghost" id="demo">Use demo layers</button></div>
    <details><summary>How to name layers</summary><p class="muted">One folder per trait, numbered in drawing order, e.g. <code>1 Background/Blue#30.png</code>, <code>2 Body/Robot#5.png</code>. The number after # is the rarity weight (higher = more common; default 10). Without folders, name files <code>Background__Blue#30.png</code>. Use transparent PNGs of the same size.</p></details>
    <div class="ctrls"><label class="fld"><span>Collection name</span><input id="cn" value="Pixel Pals"></label><label class="fld"><span>Description</span><input id="cd" value="A tiny collection made with LOCALKIT."></label>
      <label class="fld"><span>How many</span><input type="number" id="n" value="24" min="1" max="10000"></label><label class="fld"><span>Image size (px)</span><input type="number" id="sz" value="512" min="32" max="4096"></label>
      <label class="fld"><span>Image base URI</span><input id="uri" value="ipfs://YOUR_CID/"></label><label class="fld"><span>Seed</span><input id="seed" value="1"></label></div>
    <p class="status" id="st"></p>
    <div class="bar"><button class="btn primary" id="gen">Generate preview</button><button class="btn" id="zip" disabled>Download ZIP (images + metadata)</button></div>
    <div class="nft-grid" id="grid"></div><div id="rar"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s), st = (m, c = "") => { $("#st").className = "status " + c; $("#st").textContent = m; };
  let layers = [], items = [];
  async function load(files) {
    const out = [];
    for (const f of files) { if (!/^image\//.test(f.type) && !/\.(png|webp|svg|gif)$/i.test(f.name)) continue; const p = parseName(f.webkitRelativePath ? f.webkitRelativePath.split("/").slice(1).join("/") || f.name : f.name); const img = await createImageBitmap(f).catch(() => null); if (img) out.push({ ...p, img }); }
    if (!out.length) return st("No images found. Use PNG layers.", "bad");
    layers = out; summary(); generate();
  }
  const groups = () => { const m = new Map(); for (const l of layers) { if (!m.has(l.trait)) m.set(l.trait, []); m.get(l.trait).push(l); } return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })); };
  const clean = (t) => t.replace(/^\d+[\s._-]*/, "");
  function summary() { const g = groups(), combos = g.reduce((a, [, v]) => a * v.length, 1); st(`${layers.length} layers in ${g.length} traits (${g.map(([t, v]) => `${clean(t)} ${v.length}`).join(", ")}) · ${combos.toLocaleString()} possible combinations`); }
  function generate() {
    const g = groups(), want = Math.max(1, Math.min(10000, +$("#n").value | 0)), r = rng($("#seed").value), seen = new Set(); items = [];
    const combos = g.reduce((a, [, v]) => a * v.length, 1); if (want > combos) return st(`Only ${combos} unique combinations exist. Add more layers or lower the count.`, "bad");
    let tries = 0;
    while (items.length < want && tries++ < want * 50) {
      const pick = g.map(([, v]) => { const tot = v.reduce((a, x) => a + x.weight, 0); let x = r() * tot; for (const l of v) { x -= l.weight; if (x <= 0) return l; } return v.at(-1); });
      const dna = pick.map((p) => p.trait + ":" + p.value).join("|"); if (seen.has(dna)) continue; seen.add(dna); items.push(pick);
    }
    if (items.length < want) st(`Made ${items.length} unique items (rare traits ran out of new combinations).`, "warn"); else summary();
    $("#grid").innerHTML = ""; for (const [i, it] of items.slice(0, 48).entries()) { const c = draw(it, 160); const f = html(`<figure><figcaption>#${i + 1}</figcaption></figure>`); f.prepend(c); $("#grid").appendChild(f); }
    const counts = new Map(); for (const it of items) for (const p of it) { const k = clean(p.trait) + "\u0000" + p.value; counts.set(k, (counts.get(k) || 0) + 1); }
    $("#rar").innerHTML = `<h3 class="ai-h">Trait rarity</h3><table class="kv">${[...counts.entries()].sort().map(([k, n]) => { const [t, v] = k.split("\u0000"); return `<tr><th>${esc(t)}: ${esc(v)}</th><td>${n} (${((n / items.length) * 100).toFixed(1)}%)</td></tr>`; }).join("")}</table>`;
    $("#zip").disabled = !items.length;
  }
  function draw(it, size) { const c = mk(size, size), g = c.getContext("2d"); for (const l of it) g.drawImage(l.img, 0, 0, size, size); return c; }
  $("#dir").onchange = (e) => load([...e.target.files]); $("#files").onchange = (e) => load([...e.target.files]);
  $("#demo").onclick = () => { layers = demoLayers(); summary(); generate(); };
  $("#gen").onclick = generate;
  $("#zip").onclick = async () => {
    const { zipSync, strToU8 } = await vendorImport("fflate.mjs"), size = Math.max(32, Math.min(4096, +$("#sz").value | 0)), files = {}, all = [], base = $("#uri").value.trim();
    for (const [i, it] of items.entries()) {
      st(`Rendering ${i + 1} / ${items.length}…`); const b = await new Promise((r) => draw(it, size).toBlob(r, "image/png")); files[`images/${i + 1}.png`] = new Uint8Array(await b.arrayBuffer());
      const meta = { name: `${$("#cn").value} #${i + 1}`, description: $("#cd").value, image: `${base}${i + 1}.png`, edition: i + 1, attributes: it.map((p) => ({ trait_type: clean(p.trait), value: p.value })) };
      files[`metadata/${i + 1}.json`] = strToU8(JSON.stringify(meta, null, 2)); all.push(meta);
      if (i % 20 === 0) await new Promise((r) => setTimeout(r));
    }
    files["metadata/_metadata.json"] = strToU8(JSON.stringify(all, null, 2));
    download(new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }), `${$("#cn").value.replace(/\W+/g, "-").toLowerCase() || "collection"}.zip`, "application/zip"); st(`Saved ${items.length} images with metadata`, "ok");
  };
  layers = demoLayers(); summary(); generate();
}

// ---------- generative art ----------
const ART = {
  flow(g, W, H, r, P) { g.fillStyle = P[0]; g.fillRect(0, 0, W, H); const s = r() * 0.004 + 0.002, off = r() * 1000; g.lineWidth = Math.max(1, W / 700); g.globalAlpha = 0.55;
    for (let i = 0; i < 1400; i++) { let x = r() * W, y = r() * H; g.strokeStyle = P[1 + Math.floor(r() * (P.length - 1))]; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 60; k++) { const a = (Math.sin(x * s + off) + Math.cos(y * s - off)) * Math.PI; x += Math.cos(a) * W / 300; y += Math.sin(a) * W / 300; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; },
  circles(g, W, H, r, P) { g.fillStyle = P[0]; g.fillRect(0, 0, W, H); const cs = []; for (let t = 0; t < 6000 && cs.length < 600; t++) { const x = r() * W, y = r() * H; let R = Math.min(W, H) * (0.01 + r() * 0.12); for (const c of cs) { const d = Math.hypot(c.x - x, c.y - y) - c.r - 3; if (d < R) R = d; } if (R < 3) continue; cs.push({ x, y, r: R }); g.fillStyle = P[1 + Math.floor(r() * (P.length - 1))]; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } },
  bauhaus(g, W, H, r, P) { const n = 4 + Math.floor(r() * 4), s = W / n; for (let i = 0; i < n; i++) for (let j = 0; j < Math.ceil(H / s); j++) { const x = i * s, y = j * s, c = () => P[Math.floor(r() * P.length)]; g.fillStyle = c(); g.fillRect(x, y, s, s); g.fillStyle = c(); const k = Math.floor(r() * 4); g.beginPath(); if (k === 0) g.arc(x + s / 2, y + s / 2, s * 0.4, 0, 7); else if (k === 1) { g.moveTo(x, y); g.arc(x, y, s, 0, Math.PI / 2); } else if (k === 2) { g.moveTo(x, y + s); g.lineTo(x + s / 2, y); g.lineTo(x + s, y + s); } else g.rect(x + s * 0.25, y, s * 0.5, s); g.fill(); } },
  waves(g, W, H, r, P) { g.fillStyle = P[0]; g.fillRect(0, 0, W, H); const n = 26, f = 2 + r() * 4, ph = r() * 6; for (let i = 0; i < n; i++) { const y0 = (H * (i + 1)) / (n + 1); g.fillStyle = P[1 + (i % (P.length - 1))]; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += W / 200) g.lineTo(x, y0 + Math.sin((x / W) * f * Math.PI + ph + i * 0.35) * H * 0.05 * (1 + Math.sin(i))); g.lineTo(W, H); g.fill(); } },
  truchet(g, W, H, r, P) { const s = W / (10 + Math.floor(r() * 10)); g.fillStyle = P[0]; g.fillRect(0, 0, W, H); g.lineWidth = s / 5; g.lineCap = "round"; for (let x = 0; x < W; x += s) for (let y = 0; y < H; y += s) { g.strokeStyle = P[1 + Math.floor(r() * (P.length - 1))]; g.beginPath(); if (r() < 0.5) { g.arc(x, y, s / 2, 0, Math.PI / 2); g.moveTo(x + s, y + s / 2); g.arc(x + s, y + s, s / 2, -Math.PI / 2, -Math.PI, true); } else { g.arc(x + s, y, s / 2, Math.PI / 2, Math.PI); g.moveTo(x + s / 2, y + s); g.arc(x, y + s, s / 2, -Math.PI / 2, 0); } g.stroke(); } },
  mondrian(g, W, H, r, P) { const rects = [[0, 0, W, H]]; for (let i = 0; i < 14; i++) { const k = Math.floor(r() * rects.length), [x, y, w, h] = rects.splice(k, 1)[0]; if (w > h) { const s = w * (0.3 + r() * 0.4); rects.push([x, y, s, h], [x + s, y, w - s, h]); } else { const s = h * (0.3 + r() * 0.4); rects.push([x, y, w, s], [x, y + s, w, h - s]); } } const lw = W / 90; for (const [x, y, w, h] of rects) { g.fillStyle = r() < 0.65 ? "#f5f1e8" : P[2 + Math.floor(r() * (P.length - 2))]; g.fillRect(x, y, w, h); g.strokeStyle = "#111"; g.lineWidth = lw; g.strokeRect(x, y, w, h); } },
};
function genArt(root) {
  const el = html(`<div class="shw"><div class="ctrls"><label class="fld"><span>Style</span><select id="sty"><option value="flow">Flow field</option><option value="circles">Circle packing</option><option value="bauhaus">Bauhaus tiles</option><option value="waves">Layered waves</option><option value="truchet">Truchet curves</option><option value="mondrian">Mondrian blocks</option></select></label>
    <label class="fld"><span>Palette</span><select id="pal">${Object.keys(PALETTES).map((p) => `<option>${p}</option>`).join("")}</select></label><label class="fld"><span>Size</span><select id="sz"><option value="1080x1080">1080 × 1080</option><option value="2048x2048">2048 × 2048</option><option value="1920x1080">1920 × 1080 (wallpaper)</option><option value="1080x1920">1080 × 1920 (phone)</option><option value="3000x3000">3000 × 3000 (print)</option></select></label>
    <label class="fld"><span>Seed</span><input id="seed" value="42"></label></div>
    <div class="bar"><button class="btn primary" id="new">🎲 New random</button><button class="btn" id="dl">Download PNG</button></div><div class="sh-prev"><canvas id="cv"></canvas></div></div>`);
  root.appendChild(el); const $ = (s) => el.querySelector(s);
  const S = store.get("genart", {}); for (const k of ["sty", "pal", "sz", "seed"]) if (S[k]) $("#" + k).value = S[k];
  const render = (scale = 0.5) => { const [W, H] = $("#sz").value.split("x").map(Number), c = $("#cv"); c.width = W * scale; c.height = H * scale; ART[$("#sty").value](c.getContext("2d"), c.width, c.height, rng($("#sty").value + $("#seed").value), PALETTES[$("#pal").value]); store.set("genart", { sty: $("#sty").value, pal: $("#pal").value, sz: $("#sz").value, seed: $("#seed").value }); return c; };
  el.addEventListener("change", () => render()); $("#seed").addEventListener("input", () => render());
  $("#new").onclick = () => { $("#seed").value = Math.floor(Math.random() * 1e6); render(); };
  $("#dl").onclick = () => { const c = render(1); c.toBlob((b) => download(b, `art-${$("#sty").value}-${$("#seed").value}.png`, "image/png")); setTimeout(() => render(), 50); };
  render();
}

// ---------- pixel avatars & identicons ----------
function avatar(seed, size, style) {
  const r = rng(seed), n = style === "big" ? 12 : 8, c = mk(size, size), g = c.getContext("2d"), cell = size / (n + 2), hue = Math.floor(r() * 360);
  g.fillStyle = `hsl(${(hue + 180) % 360} 45% 88%)`; g.fillRect(0, 0, size, size);
  const body = `hsl(${hue} 65% 52%)`, dark = `hsl(${hue} 60% 28%)`, half = Math.ceil(n / 2), grid = [];
  for (let y = 0; y < n; y++) { grid[y] = []; for (let x = 0; x < half; x++) { const edge = (x === 0 ? 0.25 : 0.62) - Math.abs(y - n / 2) / n * 0.4; grid[y][x] = r() < edge ? (r() < 0.2 ? 2 : 1) : 0; } }
  const ey = Math.floor(n * 0.35), ex = Math.max(1, half - 2); grid[ey][ex] = 3; if (grid[ey + 1]) grid[ey + 1][ex] = 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = grid[y][x < half ? x : n - 1 - x]; if (!v) continue; g.fillStyle = v === 1 ? body : v === 2 ? dark : "#111"; g.fillRect(Math.round((x + 1) * cell), Math.round((y + 1) * cell), Math.ceil(cell), Math.ceil(cell)); if (v === 3) { g.fillStyle = "#fff"; g.fillRect(Math.round((x + 1) * cell), Math.round((y + 1) * cell), Math.ceil(cell / 2), Math.ceil(cell / 2)); } }
  return c;
}
async function identicon(text, size, bg) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), c = mk(size, size), g = c.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, size, size); g.fillStyle = `hsl(${(h[0] * 360) / 256} ${55 + (h[1] % 20)}% ${45 + (h[2] % 15)}%)`;
  const cell = size / 6; for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (h[3 + y * 3 + x] % 2 === 0) { g.fillRect(cell * (0.5 + x), cell * (0.5 + y), cell + 0.5, cell + 0.5); g.fillRect(cell * (0.5 + 4 - x), cell * (0.5 + y), cell + 0.5, cell + 0.5); }
  return c;
}
function avatars(root) {
  const el = html(`<div class="shw"><div class="ctrls"><label class="fld"><span>Name or seed (same text = same avatar)</span><input id="seed" value="localkit"></label><label class="fld"><span>Detail</span><select id="sty"><option value="small">8 × 8</option><option value="big">12 × 12</option></select></label><label class="fld"><span>Download size</span><select id="sz"><option>256</option><option selected>512</option><option>1024</option></select></label></div>
    <div class="bar"><button class="btn primary" id="rnd">🎲 Random batch</button><button class="btn" id="dl">Download this avatar</button></div><div class="sh-prev" style="max-width:340px"><canvas id="cv"></canvas></div><div class="nft-grid" id="grid"></div></div>`);
  root.appendChild(el); const $ = (s) => el.querySelector(s);
  const draw = () => { const a = avatar($("#seed").value, 320, $("#sty").value), c = $("#cv"); c.width = 320; c.height = 320; c.getContext("2d").drawImage(a, 0, 0); };
  const batch = () => { $("#grid").innerHTML = ""; for (let i = 0; i < 18; i++) { const s = Math.random().toString(36).slice(2, 8), f = html(`<figure title="Use this one"><figcaption>${s}</figcaption></figure>`); f.prepend(avatar(s, 120, $("#sty").value)); f.onclick = () => { $("#seed").value = s; draw(); }; $("#grid").appendChild(f); } };
  el.addEventListener("input", draw); el.addEventListener("change", draw); $("#rnd").onclick = batch;
  $("#dl").onclick = () => avatar($("#seed").value, +$("#sz").value, $("#sty").value).toBlob((b) => download(b, `avatar-${$("#seed").value.replace(/\W+/g, "-")}.png`, "image/png"));
  draw(); batch();
}
function identicons(root) {
  const el = html(`<div class="shw"><div class="ctrls"><label class="fld"><span>Text (username, email, ID)</span><input id="t" value="hello@localkit.space"></label><label class="fld"><span>Background</span><input type="color" id="bg" value="#f0f0f0"></label><label class="fld"><span>Size</span><select id="sz"><option>64</option><option>128</option><option selected>256</option><option>512</option></select></label></div>
    <div class="bar"><button class="btn primary" id="dl">Download PNG</button><button class="btn" id="svg">Download SVG</button></div><div class="sh-prev" style="max-width:300px"><canvas id="cv"></canvas></div><p class="muted">Same text always gives the same picture (SHA-256 based), like the default avatars on code sites.</p></div>`);
  root.appendChild(el); const $ = (s) => el.querySelector(s);
  const draw = async () => { const a = await identicon($("#t").value, 256, $("#bg").value), c = $("#cv"); c.width = 256; c.height = 256; c.getContext("2d").drawImage(a, 0, 0); };
  el.addEventListener("input", draw);
  $("#dl").onclick = async () => (await identicon($("#t").value, +$("#sz").value, $("#bg").value)).toBlob((b) => download(b, "identicon.png", "image/png"));
  $("#svg").onclick = async () => { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode($("#t").value))), col = `hsl(${(h[0] * 360) / 256} ${55 + (h[1] % 20)}% ${45 + (h[2] % 15)}%)`; let r = ""; for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (h[3 + y * 3 + x] % 2 === 0) { r += `<rect x="${0.5 + x}" y="${0.5 + y}" width="1" height="1"/>`; if (x < 2) r += `<rect x="${4.5 - x}" y="${0.5 + y}" width="1" height="1"/>`; } download(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 6 6" shape-rendering="crispEdges"><rect width="6" height="6" fill="${$("#bg").value}"/><g fill="${col}">${r}</g></svg>`, "identicon.svg", "image/svg+xml"); };
  draw();
}
