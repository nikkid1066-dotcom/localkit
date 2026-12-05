// Language picker in the top bar: a styled menu instead of the browser's plain <select>.
import { LANG, LANGS, setLang, t } from "./i18n.js";

const META = { // [letter shown in the badge, English name]
  en: ["EN", "English"], hi: ["अ", "Hindi"], zh: ["中", "Chinese"], es: ["ES", "Spanish"], ar: ["ع", "Arabic"],
  fr: ["FR", "French"], bn: ["অ", "Bengali"], ja: ["あ", "Japanese"], te: ["అ", "Telugu"], ta: ["அ", "Tamil"],
};
const CHECK = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function mountLangMenu() {
  const btn = document.getElementById("langbtn"), menu = document.getElementById("langmenu");
  if (!btn || !menu) return;
  const cur = LANGS.find(([c]) => c === LANG) || LANGS[0];
  btn.querySelector(".lang-cur").textContent = cur[1];
  btn.querySelector(".lang-code").textContent = META[cur[0]]?.[0] || cur[0].toUpperCase();
  menu.innerHTML = `<div class="lm-head"><b>${t("language")}</b><span>${LANGS.length}</span></div>
    <div class="lm-list">${LANGS.map(([c, name]) => {
      const [g, en] = META[c] || [c.toUpperCase(), name];
      return `<button type="button" role="option" class="lm-item" data-lang="${c}" lang="${c}" aria-selected="${c === LANG}">
        <span class="lm-g">${g}</span><span class="lm-t"><b>${name}</b>${en !== name ? `${en !== name ? `<small lang="en">${en}</small>` : ""}` : ""}</span><span class="lm-ok">${c === LANG ? CHECK : ""}</span></button>`;
    }).join("")}</div>`;
  const items = () => [...menu.querySelectorAll(".lm-item")];
  const open = (v, focusSel = true) => {
    menu.hidden = !v;
    btn.setAttribute("aria-expanded", String(v));
    if (v && focusSel) (menu.querySelector('[aria-selected="true"]') || items()[0]).focus();
    if (!v && menu.contains(document.activeElement)) btn.focus();
  };
  btn.addEventListener("click", (e) => { e.stopPropagation(); open(menu.hidden); });
  btn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(true); } });
  menu.addEventListener("click", (e) => {
    const it = e.target.closest(".lm-item");
    if (!it) return;
    if (it.dataset.lang === LANG) return open(false);
    it.classList.add("busy");
    setLang(it.dataset.lang);
  });
  menu.addEventListener("keydown", (e) => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === "Home") { e.preventDefault(); list[0].focus(); }
    else if (e.key === "End") { e.preventDefault(); list.at(-1).focus(); }
    else if (e.key === "Escape" || e.key === "Tab") open(false);
  });
  document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) open(false); });
  addEventListener("hashchange", () => open(false));
}
