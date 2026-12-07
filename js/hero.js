// LOCALKIT homepage hero: plain editorial header, inline search and a numbered category index.
// No canvas, no count-up, no rotating word: the tools are the point, so the hero stays still.
import { esc } from "./ui.js";
import { t } from "./i18n.js";

const WORDS = t("words");

export function heroHTML({ total, cats, chips, actions = "" }) {
  const pad = (i) => String(i + 1).padStart(2, "0");
  return `<section class="hh" aria-labelledby="hh-title">
    <div class="hh-in">
      <p class="hh-kick">${t("badge")}</p>
      <h1 id="hh-title">${t("headline").replace("{w}", `<em>${esc(WORDS[0])}</em>`)}</h1>
      <p class="hh-sub">${t("sub", { n: total })}</p>
      ${actions ? `<div class="hh-act">${actions}</div>` : ""}
      <form class="hh-search" role="search" autocomplete="off">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <input id="hq" type="search" placeholder="${esc(t("heroSearch"))}" aria-label="Search all tools" aria-controls="hh-res" spellcheck="false" />
        <button type="submit">${t("open")}</button>
        <ul id="hh-res" class="hh-res" role="listbox" hidden></ul>
      </form>
      <p class="hh-stats"><span><b>${total}</b> ${t("statTools")}</span><span><b>${cats}</b> ${t("statCats")}</span><span><b>0</b> ${t("statUploads")}</span><span><b>0</b> ${t("statSignups")}</span></p>
    </div>
    <nav class="hh-chips" aria-label="Jump to a category">${chips.map((c, i) => `<a class="hh-chip" href="#c-${c.id}" style="--c:${c.color}"><span class="hh-ix">${pad(i)}</span><span class="hh-nm">${esc(c.n)}</span><small>${c.count}</small></a>`).join("")}</nav>
  </section>`;
}

export function mountHero(root, { search, colors }) {
  const el = root.querySelector(".hh");
  if (!el) return () => {};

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

  return () => {};
}
