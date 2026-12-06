// LOCALKIT homepage hero: drifting glow field, count-up stats, rotating headline word, inline search.
// Pure Canvas + CSS, no network. Honors prefers-reduced-motion and pauses when hidden or scrolled away.
import { esc } from "./ui.js";
import { t } from "./i18n.js";

const WORDS = t("words");

export function heroHTML({ total, cats, chips, actions = "" }) {
  return `<section class="hh" aria-labelledby="hh-title">
    <canvas class="hh-fx" aria-hidden="true"></canvas>
    <div class="hh-in">
      <span class="hh-badge"><i></i>${t("badge")}</span>
      <h1 id="hh-title">${t("headline").replace("{w}", `<span class="hh-rot" aria-live="off"><span class="hh-word">${WORDS[0]}</span></span>`)}</h1>
      <p class="hh-sub">${t("sub", { n: total })}</p>
      ${actions ? `<div class="hh-act">${actions}</div>` : ""}
      <form class="hh-search" role="search" autocomplete="off">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <input id="hq" type="search" placeholder="${esc(t("heroSearch"))}" aria-label="Search all tools" aria-controls="hh-res" spellcheck="false" />
        <button type="submit">${t("open")}</button>
        <ul id="hh-res" class="hh-res" role="listbox" hidden></ul>
      </form>
      <div class="hh-stats">
        <span><b data-count="${total}">${total}</b>${t("statTools")}</span>
        <span><b data-count="${cats}">${cats}</b>${t("statCats")}</span>
        <span><b>0</b>${t("statUploads")}</span>
        <span><b>0</b>${t("statSignups")}</span>
      </div>
      <nav class="hh-chips" aria-label="Jump to a category">${chips.map((c, i) => `<a class="hh-chip" href="#c-${c.id}" style="--c:${c.color};--i:${i}"><span class="dot"></span>${esc(c.n)}<small>${c.count}</small></a>`).join("")}</nav>
    </div>
  </section>`;
}

export function mountHero(root, { search, colors }) {
  const el = root.querySelector(".hh");
  if (!el) return () => {};
  const osReduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const siteCalm = document.documentElement.classList.contains("calm");
  const calm = osReduce || siteCalm;
  const stops = [];

  // count-up stats
  if (!calm) {
    for (const b of el.querySelectorAll("[data-count]")) {
      const end = +b.dataset.count, t0 = performance.now(), dur = 1100;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
        if (k < 1) id = requestAnimationFrame(step);
      };
      let id = requestAnimationFrame(step);
      stops.push(() => cancelAnimationFrame(id));
    }
  }

  // rotating word
  const word = el.querySelector(".hh-word");
  // The OS "reduce motion" setting only softens it to a slow crossfade; the site's own Reduce motion setting stops it.
  if (!siteCalm && word && WORDS.length > 1) {
    let i = 0;
    if (osReduce) word.classList.add("soft");
    const iv = setInterval(() => {
      i = (i + 1) % WORDS.length;
      word.classList.add("out");
      setTimeout(() => { word.textContent = WORDS[i]; word.classList.remove("out"); }, 260);
    }, osReduce ? 3200 : 2400);
    stops.push(() => clearInterval(iv));
  }

  // inline search
  const input = el.querySelector("#hq"), list = el.querySelector("#hh-res"), form = el.querySelector(".hh-search");
  let res = [], sel = 0;
  const paint = () => {
    list.hidden = !res.length;
    list.innerHTML = res.map((t, i) => `<li role="option" aria-selected="${i === sel}"><a href="#t-${t.id}" style="--c:${colors[t.c[0]]}"><span class="dot"></span><b>${esc(t.n)}</b><span>${esc(t.d)}</span></a></li>`).join("");
  };
  input.addEventListener("input", () => { res = input.value.trim() ? search(input.value).slice(0, 6) : []; sel = 0; paint(); });
  input.addEventListener("keydown", (e) => {
    if (!res.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : res.length - 1)) % res.length; paint(); }
    if (e.key === "Escape") { input.value = ""; res = []; paint(); }
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); if (res[sel]) location.hash = "t-" + res[sel].id; });
  // keep focus in the box while a result is pressed, so a slow tap on a phone isn't lost to blur
  list.addEventListener("pointerdown", (e) => e.preventDefault());
  input.addEventListener("blur", () => setTimeout(() => { list.hidden = true; }, 300));
  input.addEventListener("focus", () => { if (res.length) list.hidden = false; });

  // glow field: soft colored orbs + faint linked dots, drawn on one canvas
  const cv = el.querySelector(".hh-fx");
  const ctx = cv.getContext("2d");
  const hues = Object.values(colors);
  let w = 0, h = 0, dpr = 1, raf = 0, visible = true, pts = [], orbs = [];
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = el.clientWidth; h = el.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, (w * h) / 9000));
    pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 }));
    orbs = [0, 1, 2].map((i) => ({ c: hues[(i * 4 + 3) % hues.length], r: Math.max(w, h) * (.32 + i * .06), a: Math.random() * 6.28, s: .00012 + i * .00005, ox: [.18, .82, .55][i], oy: [.3, .25, .85][i] }));
  };
  const draw = (now = 0) => {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (const o of orbs) {
      const x = w * o.ox + Math.cos(o.a + now * o.s) * w * .08, y = h * o.oy + Math.sin(o.a + now * o.s * 1.3) * h * .12;
      const g = ctx.createRadialGradient(x, y, 0, x, y, o.r);
      g.addColorStop(0, o.c + "38"); g.addColorStop(1, o.c + "00");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(180,200,255,.55)";
    for (const p of pts) {
      if (!calm) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > w) p.vx *= -1; if (p.y < 0 || p.y > h) p.vy *= -1; }
      ctx.fillRect(p.x - .9, p.y - .9, 1.8, 1.8);
    }
    ctx.lineWidth = .6;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (d < 11000) { ctx.strokeStyle = `rgba(142,172,255,${(.16 * (1 - d / 11000)).toFixed(3)})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
  };
  const loop = (now) => { if (!el.isConnected) { raf = 0; return; } draw(now); raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0; };
  const kick = () => { if (!calm && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop); };
  size(); draw();
  const ro = new ResizeObserver(() => { size(); draw(performance.now()); });
  ro.observe(el);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); });
  io.observe(el);
  document.addEventListener("visibilitychange", kick);
  kick();

  // pointer spotlight (CSS var only)
  const move = (e) => { const r = el.getBoundingClientRect(); el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`); };
  if (!calm) el.addEventListener("pointermove", move);

  return () => {
    stops.forEach((f) => f());
    cancelAnimationFrame(raf); raf = 0; visible = false;
    ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", kick);
  };
}
