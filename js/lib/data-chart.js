// Canvas 2D charts for LOCALKIT data tools: bar, horizontal bar, line, histogram, scatter and donut.
// Palette: the validated default categorical order (light and dark steps), assigned in fixed order.
import { fmt } from "./data-core.js";

const PAL = {
  light: { s: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"], other: "#9aa3b2", surf: "#ffffff", ink: "#191919", mute: "#666666", grid: "#e6e8ec" },
  dark: { s: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"], other: "#6b7385", surf: "#121722", ink: "#efefef", mute: "#9c9c9c", grid: "#262e3d" },
};
export function theme() {
  const bg = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) || [255, 255, 255];
  return (bg[0] * 0.299 + bg[1] * 0.587 + bg[2] * 0.114) < 128 ? PAL.dark : PAL.light;
}
function niceTicks(min, max, n = 5) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0)), r = step0 / mag;
  const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag, lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (let v = lo; v <= hi + step / 2; v += step) t.push(+v.toPrecision(12));
  return t;
}
const short = (x) => { const a = Math.abs(x); return a >= 1e9 ? +(x / 1e9).toFixed(1) + "B" : a >= 1e6 ? +(x / 1e6).toFixed(1) + "M" : a >= 1e4 ? +(x / 1e3).toFixed(1) + "k" : fmt(x, 3); };
const trunc = (g, s, w) => { s = String(s); if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + "…").width > w) s = s.slice(0, -1); return s + "…"; };

/**
 * spec: { type: "bar"|"hbar"|"line"|"hist"|"scatter"|"donut", title, xLabel, yLabel,
 *         labels:[], series:[{name, values:[]}], points:[[x,y,label]] }
 * Renders into box (replacing its content). Returns { canvas, png() }.
 */
export function renderChart(box, spec) {
  const P = theme(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(320, Math.min(1100, box.clientWidth || 800)), H = spec.height || Math.round(Math.min(460, Math.max(300, W * 0.5)));
  box.innerHTML = ""; box.classList.add("chart-box");
  const c = document.createElement("canvas"); c.width = W * dpr; c.height = H * dpr; c.style.width = W + "px"; c.style.maxWidth = "100%"; c.setAttribute("role", "img"); c.setAttribute("aria-label", spec.title || "Chart");
  const tip = document.createElement("div"); tip.className = "chart-tip"; tip.hidden = true;
  box.append(c, tip);
  const g = c.getContext("2d"); g.scale(dpr, dpr);
  g.fillStyle = P.surf; g.fillRect(0, 0, W, H);
  const font = (s, w = 400) => `${w} ${s}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const hits = []; // {x,y,w,h | cx,cy,r | path}, text
  let top = 16;
  if (spec.title) { g.font = font(15, 600); g.fillStyle = P.ink; g.textBaseline = "top"; g.fillText(trunc(g, spec.title, W - 32), 16, 14); top = 44; }
  const series = spec.series || [];
  // legend for ≥ 2 series
  if (series.length > 1 && spec.type !== "donut") { g.font = font(12); let x = 16; series.forEach((s, i) => { g.fillStyle = P.s[i] || P.other; g.beginPath(); g.roundRect(x, top, 10, 10, 2); g.fill(); g.fillStyle = P.ink; g.textBaseline = "middle"; g.fillText(s.name, x + 16, top + 5); x += 16 + g.measureText(s.name).width + 18; }); top += 24; }

  if (spec.type === "donut") {
    const vals = series[0].values.map((v, i) => [spec.labels[i], Math.max(0, v)]).sort((a, b) => b[1] - a[1]);
    let slices = vals.slice(0, 7); const rest = vals.slice(7).reduce((a, x) => a + x[1], 0); if (rest > 0) slices.push(["Other", rest]);
    slices = slices.filter((s) => s[1] > 0);
    const total = slices.reduce((a, s) => a + s[1], 0) || 1, R = Math.min((H - top - 20) / 2, W * 0.22), cx = 24 + R, cy = top + (H - top) / 2 - 4;
    let a = -Math.PI / 2;
    slices.forEach(([l, v], i) => { const da = (v / total) * Math.PI * 2, col = l === "Other" && i === slices.length - 1 && rest > 0 ? P.other : P.s[i]; g.fillStyle = col; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, a + da); g.closePath(); g.fill(); g.strokeStyle = P.surf; g.lineWidth = 2; g.stroke(); hits.push({ arc: [cx, cy, R * 0.58, R, a, a + da], text: `${l}: ${fmt(v)} (${((v / total) * 100).toFixed(1)}%)` }); a += da; });
    g.fillStyle = P.surf; g.beginPath(); g.arc(cx, cy, R * 0.58, 0, 7); g.fill();
    g.fillStyle = P.ink; g.font = font(18, 600); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(short(total), cx, cy - 7); g.font = font(11); g.fillStyle = P.mute; g.fillText("total", cx, cy + 12); g.textAlign = "left";
    // legend with values (identity never by color alone)
    g.font = font(13); let ly = cy - (slices.length * 24) / 2 + 12; const lx = cx + R + 32;
    slices.forEach(([l, v], i) => { g.fillStyle = l === "Other" && rest > 0 && i === slices.length - 1 ? P.other : P.s[i]; g.beginPath(); g.roundRect(lx, ly - 6, 12, 12, 3); g.fill(); g.fillStyle = P.ink; g.textBaseline = "middle"; g.fillText(trunc(g, l, W - lx - 140), lx + 20, ly); g.fillStyle = P.mute; g.textAlign = "right"; g.fillText(`${((v / total) * 100).toFixed(1)}%`, W - 20, ly); g.textAlign = "left"; ly += 24; });
  } else {
    const horiz = spec.type === "hbar";
    const isXY = spec.type === "scatter" || (spec.type === "line" && spec.numericX);
    // value range
    let vals = series.flatMap((s) => s.values).filter((v) => isFinite(v)); if (spec.type === "scatter") vals = spec.points.map((p) => p[1]);
    let vmin = Math.min(0, ...vals), vmax = Math.max(0, ...vals); if (spec.type === "scatter" || spec.type === "line") { vmin = Math.min(...vals); vmax = Math.max(...vals); if (spec.type === "line" && vmin > 0 && vmin < vmax * 0.3) vmin = 0; }
    const ticks = niceTicks(vmin, vmax); const t0 = ticks[0], t1 = ticks.at(-1);
    g.font = font(12);
    const labW = horiz ? Math.min(W * 0.3, Math.max(...spec.labels.map((l) => g.measureText(String(l)).width)) + 12) : Math.max(...ticks.map((t) => g.measureText(short(t)).width)) + 14;
    const L = 16 + labW + (spec.yLabel && !horiz ? 16 : 0), R = W - 20, T = top + 8, B = H - (horiz ? 34 : 46) - (spec.xLabel ? 16 : 0);
    const sx = (v) => L + ((v - t0) / (t1 - t0)) * (R - L), sy = (v) => B - ((v - t0) / (t1 - t0)) * (B - T);
    // grid + value axis
    g.strokeStyle = P.grid; g.lineWidth = 1; g.fillStyle = P.mute; g.font = font(11);
    for (const t of ticks) { if (horiz) { const x = Math.round(sx(t)) + 0.5; g.beginPath(); g.moveTo(x, T); g.lineTo(x, B); g.stroke(); g.textAlign = "center"; g.textBaseline = "top"; g.fillText(short(t), x, B + 6); } else { const y = Math.round(sy(t)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke(); g.textAlign = "right"; g.textBaseline = "middle"; g.fillText(short(t), L - 8, y); } }
    g.textAlign = "left";
    if (spec.yLabel && !horiz) { g.save(); g.translate(14, (T + B) / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillStyle = P.mute; g.font = font(12); g.fillText(trunc(g, spec.yLabel, B - T), 0, 0); g.restore(); }
    if (spec.xLabel) { g.textAlign = "center"; g.fillStyle = P.mute; g.font = font(12); g.textBaseline = "bottom"; g.fillText(spec.xLabel, (L + R) / 2, H - 6); g.textAlign = "left"; }
    if (spec.type === "scatter" || isXY) {
      const xs = spec.type === "scatter" ? spec.points.map((p) => p[0]) : spec.x; const xt = niceTicks(Math.min(...xs), Math.max(...xs)); const x0 = xt[0], x1 = xt.at(-1);
      const px = (v) => L + ((v - x0) / (x1 - x0)) * (R - L);
      g.fillStyle = P.mute; g.font = font(11); g.textAlign = "center"; g.textBaseline = "top"; for (const t of xt) g.fillText(short(t), px(t), B + 6); g.textAlign = "left";
      if (spec.type === "scatter") {
        for (const [x, y, l] of spec.points) { const cx = px(x), cy = sy(y); g.globalAlpha = 0.85; g.fillStyle = P.s[0]; g.beginPath(); g.arc(cx, cy, 4.5, 0, 7); g.fill(); g.globalAlpha = 1; g.strokeStyle = P.surf; g.lineWidth = 1.5; g.stroke(); hits.push({ cx, cy, r: 8, text: `${l ? l + ": " : ""}${spec.xLabel || "x"} ${fmt(x)}, ${spec.yLabel || "y"} ${fmt(y)}` }); }
        if (spec.trend) { const { m, b, r2 } = spec.trend; g.strokeStyle = P.mute; g.setLineDash([6, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(px(x0), sy(m * x0 + b)); g.lineTo(px(x1), sy(m * x1 + b)); g.stroke(); g.setLineDash([]); g.fillStyle = P.mute; g.font = font(11); g.fillText(`trend  R² = ${r2.toFixed(3)}`, R - 110, T + 4); }
      } else series.forEach((s, si) => lineSeries(s.values.map((v, i) => [px(spec.x[i]), sy(v), spec.x[i], v]), si, s.name));
    } else if (spec.type === "line") {
      const n = spec.labels.length, step = (R - L) / Math.max(1, n - 1);
      const every = Math.ceil(n / Math.max(2, Math.floor((R - L) / 70)));
      g.fillStyle = P.mute; g.font = font(11); g.textAlign = "center"; g.textBaseline = "top"; spec.labels.forEach((l, i) => { if (i % every === 0) g.fillText(trunc(g, l, step * every - 6), L + i * step, B + 6); }); g.textAlign = "left";
      series.forEach((s, si) => lineSeries(s.values.map((v, i) => [L + i * step, sy(v), spec.labels[i], v]), si, s.name));
    } else {
      // bars (vertical, horizontal, histogram): one or more series, grouped
      const n = spec.labels.length, band = (horiz ? B - T : R - L) / n, gap = spec.type === "hist" ? 2 : Math.max(2, band * 0.25), k = series.length, bw = Math.max(1, (band - gap) / k);
      const every = horiz ? 1 : Math.ceil(n / Math.max(1, Math.floor((R - L) / 56)));
      spec.labels.forEach((l, i) => {
        g.fillStyle = P.mute; g.font = font(11);
        if (horiz) { g.textAlign = "right"; g.textBaseline = "middle"; if (band >= 11) g.fillText(trunc(g, l, labW - 10), L - 8, T + i * band + band / 2); }
        else if (i % every === 0) { g.textAlign = "center"; g.textBaseline = "top"; g.fillText(trunc(g, l, band * every - 4), L + i * band + band / 2, B + 6); }
        g.textAlign = "left";
        series.forEach((s, si) => {
          const v = s.values[i]; if (!isFinite(v)) return;
          g.fillStyle = P.s[si] || P.other;
          const z = horiz ? sx(0) : sy(0), r = Math.min(4, bw / 2);
          if (horiz) { const y = T + i * band + gap / 2 + si * bw, x2 = sx(v), w = x2 - z; g.beginPath(); g.roundRect(Math.min(z, x2), y, Math.abs(w), Math.max(1, bw - (k > 1 ? 2 : 0)), w >= 0 ? [0, r, r, 0] : [r, 0, 0, r]); g.fill(); hits.push({ x: Math.min(z, x2), y, w: Math.max(6, Math.abs(w)), h: bw, text: `${l}${k > 1 ? " · " + s.name : ""}: ${fmt(v)}` }); }
          else { const x = L + i * band + gap / 2 + si * bw, y2 = sy(v), h = z - y2; g.beginPath(); g.roundRect(x, Math.min(z, y2), Math.max(1, bw - (k > 1 ? 2 : 0)), Math.abs(h), h >= 0 ? [r, r, 0, 0] : [0, 0, r, r]); g.fill(); hits.push({ x, y: T, w: bw, h: B - T, text: `${l}${k > 1 ? " · " + s.name : ""}: ${fmt(v)}` }); }
        });
      });
      // direct value labels on a single series with few bars
      if (k === 1 && n <= 16) { g.font = font(11, 600); g.fillStyle = P.ink; spec.labels.forEach((l, i) => { const v = series[0].values[i]; if (!isFinite(v)) return; if (horiz) { g.textBaseline = "middle"; g.textAlign = "left"; g.fillText(short(v), sx(Math.max(0, v)) + 6, T + i * band + band / 2); } else { g.textAlign = "center"; g.textBaseline = "bottom"; g.fillText(short(v), L + i * band + band / 2, sy(Math.max(0, v)) - 3); } }); g.textAlign = "left"; }
    }
    // baseline
    g.strokeStyle = P.mute; g.lineWidth = 1; g.beginPath(); if (horiz) { g.moveTo(Math.round(sx(Math.max(t0, Math.min(0, t1)))) + 0.5, T); g.lineTo(Math.round(sx(Math.max(t0, Math.min(0, t1)))) + 0.5, B); } else { const y = Math.round(sy(Math.max(t0, Math.min(0, t1)))) + 0.5; g.moveTo(L, y); g.lineTo(R, y); } g.stroke();
    function lineSeries(pts, si, name) {
      g.strokeStyle = P.s[si] || P.other; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath(); let started = false; for (const [x, y, , v] of pts) { if (!isFinite(v)) { started = false; continue; } started ? g.lineTo(x, y) : g.moveTo(x, y); started = true; } g.stroke();
      if (pts.length <= 40) for (const [x, y, , v] of pts) if (isFinite(v)) { g.fillStyle = P.s[si]; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.strokeStyle = P.surf; g.lineWidth = 2; g.stroke(); }
      for (const [x, y, l, v] of pts) if (isFinite(v)) hits.push({ cx: x, cy: y, r: Math.max(10, (R - L) / pts.length / 2), col: true, text: `${l}${series.length > 1 ? " · " + name : ""}: ${fmt(v)}` });
    }
  }
  // hover tooltips
  const at = (e) => { const r = c.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; return { x, y, sx: r.width / W }; };
  c.addEventListener("pointermove", (e) => {
    const { x, y } = at(e); let best = null, bd = Infinity;
    for (const h of hits) {
      if (h.arc) { const [cx, cy, r0, r1, a0, a1] = h.arc, d = Math.hypot(x - cx, y - cy); let a = Math.atan2(y - cy, x - cx); while (a < a0) a += Math.PI * 2; if (d >= r0 && d <= r1 && a <= a1) { best = h; break; } }
      else if (h.r) { const d = h.col ? Math.abs(x - h.cx) : Math.hypot(x - h.cx, y - h.cy); if (d < h.r && d < bd) { bd = d; best = h; } }
      else if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { best = h; break; }
    }
    if (!best) { tip.hidden = true; return; }
    tip.hidden = false; tip.textContent = best.text;
    const br = box.getBoundingClientRect(); tip.style.left = Math.min(br.width - tip.offsetWidth - 4, e.clientX - br.left + 12) + "px"; tip.style.top = (e.clientY - br.top - 34) + "px";
  });
  c.addEventListener("pointerleave", () => (tip.hidden = true));
  return { canvas: c, png: () => new Promise((r) => c.toBlob(r, "image/png")) };
}

/** Histogram bins (Freedman–Diaconis, clamped to 5–40 bins). */
export function bins(nums, count) {
  const s = [...nums].sort((a, b) => a - b), n = s.length; if (!n) return { labels: [], counts: [] };
  const q = (p) => s[Math.min(n - 1, Math.floor(p * (n - 1)))], iqr = q(0.75) - q(0.25), min = s[0], max = s[n - 1];
  let k = count || (iqr > 0 ? Math.ceil((max - min) / (2 * iqr * n ** (-1 / 3))) : Math.ceil(Math.sqrt(n)));
  k = Math.max(5, Math.min(40, k || 5)); if (min === max) k = 1;
  const w = (max - min) / k || 1, counts = Array(k).fill(0);
  for (const x of s) counts[Math.min(k - 1, Math.floor((x - min) / w))]++;
  return { labels: counts.map((_, i) => `${short(min + i * w)}–${short(min + (i + 1) * w)}`), counts, edges: counts.map((_, i) => [min + i * w, min + (i + 1) * w]) };
}
export function regression(pts) {
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  const m = sxx ? sxy / sxx : 0, r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  return { m, b: my - m * mx, r, r2: r * r };
}
