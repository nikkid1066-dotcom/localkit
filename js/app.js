// LOCALKIT app shell: routing, search, categories, favorites, recents, lazy tool loading, offline.
import { HOME_TITLE, HOME_DESC, toolTitle, toolDesc, catTitle, catDesc, pathRoute } from "./seo.js";
import { CATEGORIES, TOOLS } from "./registry.js";
import { IMPL } from "./impl.js";
import { $, esc, store, toast } from "./ui.js";
import { SITE } from "./config.js";
import { heroHTML, mountHero } from "./hero.js";
import { suggestHTML, mountSuggest } from "./suggest.js";
import { t, catName, applyStatic, LANG } from "./i18n.js";
import { mountLangMenu } from "./langmenu.js";
import { mountSettings, getSettings, onSettings } from "./settings.js";
import { mountShaderCard } from "./shadercard.js";
const T = t; // alias for places where `t` is a tool variable

for (const c of CATEGORIES) c.n = catName(c.id, c.n); // translated category names

const COLORS = { pdf: "#ff5d5d", image: "#ffa63d", data: "#3ecf8e", developer: "#4d7cff", design: "#d36bff", media: "#ff6fae", security: "#22c7b8", social: "#f5c84c", text: "#8fa2ff", business: "#c49a6c", file: "#8aa0b6", everyday: "#7bd65f" };
const byId = new Map(TOOLS.map((t) => [t.id, t]));
const catById = new Map(CATEGORIES.map((c) => [c.id, c]));
const ready = (t) => !!IMPL[t.id];
const READY = TOOLS.filter(ready);
const count = (cat) => TOOLS.filter((t) => t.c.includes(cat)).length;

let favs = new Set(store.get("favs", []));
let recents = store.get("recents", []);
let cleanup = null;
let currentActive = "home";
let renderToken = 0;

// ---------- search ----------
const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/⇄|↔/g, " to ");
const INDEX = TOOLS.map((t) => ({ t, name: norm(t.n), desc: norm(t.d), tags: t.c.join(" ") + " " + norm(t.t) }));
const ALIASES = { pwd: "password", img: "image", pic: "image", photo: "image", b64: "base64", ts: "timestamp", epoch: "timestamp", guid: "uuid", md: "markdown", sha: "hash", checksum: "hash", beautify: "format", prettify: "format", jpeg: "jpg", count: "counter", words: "word" };
export function search(q) {
  const terms = norm(q).split(/\s+/).filter(Boolean).map((w) => ALIASES[w] || w);
  if (!terms.length) return [];
  const out = [];
  for (const x of INDEX) {
    let score = 0;
    for (const w of terms) {
      let s = 0;
      if (x.name === w) s = 100;
      else if (x.name.startsWith(w)) s = 60;
      else if (new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(x.name)) s = 40;
      else if (x.name.includes(w)) s = 25;
      else if (x.tags.includes(w)) s = 12;
      else if (x.desc.includes(w)) s = 8;
      if (!s) { score = 0; break; }
      score += s;
    }
    if (score) out.push([score + (ready(x.t) ? 5 : 0) - x.name.length / 100, x.t]);
  }
  return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

// ---------- rendering helpers ----------
const card = (t) => {
  const c = t.c[0];
  return `<a class="card ${ready(t) ? "" : "planned"}" href="#t-${t.id}" style="--c:${COLORS[c]}">
    <h3><span class="dot" aria-hidden="true"></span>${esc(t.n)}</h3>
    <p>${esc(t.d)}</p>
    <span class="meta">${ready(t) ? "" : `<span class="pill">Planned</span>`}<span class="pill tech">${esc(t.t)}</span></span>
    <button class="star" data-fav="${t.id}" aria-pressed="${favs.has(t.id)}" aria-label="${favs.has(t.id) ? "Remove from" : "Add to"} favorites">${favs.has(t.id) ? "★" : "☆"}</button></a>`;
};
const grid = (list, empty = "Nothing here yet.") => (list.length ? `<div class="grid-t">${list.map(card).join("")}</div>` : `<p class="empty">${empty}</p>`);
const mobileChips = (active) => `<div class="mchips" role="navigation" aria-label="Categories"><a class="chip" href="#home" ${!active ? 'aria-pressed="true"' : ""}>${t("allTools")}</a>${CATEGORIES.map((c) => `<a class="chip" href="#c-${c.id}" style="--c:${COLORS[c.id]}" ${active === c.id ? 'aria-pressed="true"' : ""}><span class="dot"></span>${c.n}</a>`).join("")}</div>`;

function renderSide(active) {
  currentActive = active;
  $("#side").innerHTML = `
    <a href="#home" ${active === "home" ? 'aria-current="page"' : ""}><span class="dot" style="--c:var(--ink)"></span>${t("allTools")}<span class="n">${TOOLS.length}</span></a>
    <a href="#favorites" ${active === "favorites" ? 'aria-current="page"' : ""}><span class="dot" style="--c:var(--warn)"></span>${t("favorites")}<span class="n">${favs.size}</span></a>
    <a href="#sponsors" ${active === "sponsors" ? 'aria-current="page"' : ""}><span class="dot" style="--c:#ffdd00"></span>${t("sponsors")}</a>
    <div class="lbl">${t("categories")}</div>
    ${CATEGORIES.map((c) => `<a href="#c-${c.id}" ${active === c.id ? 'aria-current="page"' : ""} style="--c:${COLORS[c.id]}"><span class="dot"></span>${c.n}<span class="n">${count(c.id)}</span></a>`).join("")}
    <div class="side-coffee">${coffeeBtn("sm")}<p>${t("coffeeNote")}</p></div>`;
}

// ---------- support ----------
const CUP = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 8h13v5a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6V8Z" fill="currentColor" opacity=".9"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 3c0 1.5 1.5 1.5 1.5 3M12 3c0 1.5 1.5 1.5 1.5 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const bmcUrl = () => (SITE.buyMeACoffee ? `https://buymeacoffee.com/${encodeURIComponent(SITE.buyMeACoffee)}` : "");
function coffeeBtn(size = "") {
  const url = bmcUrl();
  return url
    ? `<a class="coffee ${size}" href="${esc(url)}" target="_blank" rel="noopener">${CUP}<span>${t("coffee")}</span></a>`
    : `<a class="coffee ${size} unset" href="#sponsors" title="Add your Buy Me a Coffee username in js/config.js">${CUP}<span>${t("coffee")}</span></a>`;
}
const footer = () => `<footer class="foot"><div><b>LOCALKIT</b><span>${t("footTag", { n: TOOLS.length })}</span></div><div class="foot-a">${coffeeBtn("sm")}<a href="#sponsors">${t("sponsors")}</a><a href="#all">${t("allTools")}</a>${SITE.x ? `<a class="xcard" href="${esc(SITE.x)}" target="_blank" rel="noopener"><span class="xcard-ic">${X_ICON}</span><span class="xcard-t"><b>@${esc(SITE.x.split("/").pop().split("?")[0])}</b><small>${t("followX")}</small></span><span class="xcard-go" aria-hidden="true">${t("followGo")}</span></a>` : ""}</div></footer>`;
const X_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.8L22 21h-6.3l-4.9-6.4L5.2 21H2.1l7.3-8.3L1.8 3h6.4l4.4 5.9L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z"/></svg>';
const companyMail = () => SITE.contactEmail ? `mailto:${SITE.contactEmail}?subject=${encodeURIComponent("Add my company to LOCALKIT")}&body=${encodeURIComponent("Hi,\n\nCompany name:\nWebsite:\nWhat we do (one line):\nLogo link (optional):\n\nThanks!")}` : "";
function sponsorRail() {
  const real = SITE.sponsors.map((sp) => `<a class="sp-card" href="${esc(sp.url)}" target="_blank" rel="noopener sponsored">${sp.logo ? `<img src="${esc(sp.logo)}" alt="" width="44" height="44">` : `<span class="sp-ini">${esc(sp.name.slice(0, 1))}</span>`}<span class="sp-t"><b>${esc(sp.name)}</b><small>${esc(sp.tagline || "")}</small></span><span class="sp-go" aria-hidden="true">→</span></a>`);
  const handle = SITE.x ? SITE.x.split("/").pop().split("?")[0] : "";
  return `<p class="sp-h">${t("sponsoredBy")}</p>
  ${(() => { const m = companyMail(); if (m) real.push(`<a class="sp-card open sp-add" href="${esc(m)}"><span class="sp-ini">+</span><span class="sp-t"><b>Your company here</b><small>One sponsor slot open</small></span><span class="btn sp-add-btn">Add your company</span></a>`); return ""; })()}<div class="sp-grid${real.length ? "" : " empty"}">${real.join("")}</div>
  ${SITE.x ? `<p class="sp-h">${t("sponsorSlots")}</p><a class="sp-dm" href="${esc(SITE.x)}" target="_blank" rel="noopener">${SITE.xAvatar ? `<span class="sp-dm-av"><img src="${esc(SITE.xAvatar)}" alt="" width="72" height="72"><i>${X_ICON}</i></span>` : `<span class="sp-dm-ic">${X_ICON}</span>`}<span><small>${t("wantSlot")}</small><b>${t("dmX")}</b><span class="sp-dm-u">x.com/${esc(handle)} →</span></span></a>` : ""}`;
}

function viewSponsors() {
  const url = bmcUrl();
  const extra = [
    SITE.githubSponsors && [`https://github.com/sponsors/${encodeURIComponent(SITE.githubSponsors)}`, "GitHub Sponsors"],
    SITE.kofi && [`https://ko-fi.com/${encodeURIComponent(SITE.kofi)}`, "Ko-fi"],
  ].filter(Boolean);
  const slots = SITE.sponsors.map((sp) => `<a class="sponsor" href="${esc(sp.url)}" target="_blank" rel="noopener sponsored">${sp.logo ? `<img src="${esc(sp.logo)}" alt="" width="40" height="40">` : `<span class="ini">${esc(sp.name.slice(0, 1))}</span>`}<b>${esc(sp.name)}</b><span>${esc(sp.tagline || "")}</span></a>`).join("");
  const mail = companyMail();
  return `<section class="support">
    <div class="support-hero">
      <h1>Keep LOCALKIT free and private</h1>
      <p>Every tool runs on your device, so there are no server bills to pass on, no accounts and no tracking. If LOCALKIT saved you time, you can say thanks with a coffee. It pays for new tools and keeps the site ad-free.</p>
      <div class="support-btns">${coffeeBtn("lg")}${extra.map(([u, l]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${l}</a>`).join("")}</div>
      ${url ? "" : `<p class="setup-note">Setup needed: add your Buy Me a Coffee username to <code>js/config.js</code> (<code>buyMeACoffee</code>) and every coffee button on the site will link to your page.</p>`}
    </div>
    <div class="cup-art" aria-hidden="true"><svg viewBox="0 0 200 200"><ellipse cx="100" cy="176" rx="70" ry="10" fill="currentColor" opacity=".12"/><path d="M40 70h104v40a52 52 0 0 1-52 52 52 52 0 0 1-52-52Z" fill="#ffdd00"/><path d="M40 70h104v12H40z" fill="#000" opacity=".12"/><path d="M144 84h10a20 20 0 0 1 0 40h-12" fill="none" stroke="#ffdd00" stroke-width="10"/><path d="M70 30c0 12 12 12 12 24M100 22c0 12 12 12 12 24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" opacity=".35"/></svg></div>
  </section>
  <div class="sec-h"><h2>Sponsors</h2></div>
  <div class="sponsors">${slots}
    ${mail ? `<a class="sponsor add-co" href="${esc(mail)}"><span class="ini">+</span><b>Your company here</b><span>One sponsor slot is open. Reach people who care about privacy. Email ${esc(SITE.contactEmail)}</span><span class="btn shc-btn">Add your company</span></a>` : ""}
  </div>
  <div class="sec-h"><h2>Other ways to help</h2></div>
  <ul class="help-list"><li>Share LOCALKIT with someone who still uploads private files to random websites.</li><li>Star your favourite tools so they're one click away.</li><li>Tell us which tool to build next.</li></ul>`;
}

// ---------- views ----------
function viewHome() {
  const recentTools = recents.map((id) => byId.get(id)).filter(Boolean);
  const contact = SITE.contactEmail ? `<a class="btn hh-contact" href="mailto:${esc(SITE.contactEmail)}?subject=${encodeURIComponent("Hello from LOCALKIT")}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>${t("contact")}</a>` : "";
  return `<div class="home-top">
    <div class="home-l">
      ${heroHTML({ total: TOOLS.length, cats: CATEGORIES.length, actions: coffeeBtn("lg") + contact, chips: CATEGORIES.map((c) => ({ id: c.id, n: c.n, color: COLORS[c.id], count: count(c.id) })) })}
      ${suggestHTML()}
    </div>
    <aside class="home-r" aria-label="Sponsors">${sponsorRail()}</aside>
  </div>
  <div class="flow" aria-label="How LOCALKIT works"><div><b>${t("s1")}</b>${t("s1d")}</div><div><b>${t("s2")}</b>${t("s2d")}</div><div><b>${t("s3")}</b>${t("s3d")}</div></div>
  ${recentTools.length ? `<div class="sec-h"><h2>${t("recent")}</h2></div>${grid(recentTools.slice(0, 6))}` : ""}
  <div class="sec-h"><h2>${t("popular")}</h2><a href="#all">${t("seeAll", { n: TOOLS.length })}</a></div>
  ${grid(["merge-pdf", "json-formatter", "password-generator", "qr-code-generator", "word-counter", "typing-speed-test", "diff-checker", "emi-calculator", "hash-generator", "case-converter", "text-to-speech", "uuid-generator"].map((id) => byId.get(id)).filter(Boolean))}
  <div class="sec-h"><h2>${t("browse")}</h2></div>
  <div class="cats">${CATEGORIES.map((c) => `<a class="cat" href="#c-${c.id}" style="--c:${COLORS[c.id]}"><b><span class="dot"></span>${c.n}</b><span>${c.d}</span><span>${t("nTools", { n: count(c.id) })}</span></a>`).join("")}</div>`;
}

function viewCategory(id) {
  const c = catById.get(id);
  const list = TOOLS.filter((t) => t.c.includes(id));
  return `${mobileChips(id)}<div class="thead" style="--c:${COLORS[id]}"><div><h1>${c.n}</h1><p>${LANG === "en" ? c.d + ". " : ""}${t("catSub", { n: list.length })}</p></div></div>${grid(list)}`;
}

function viewList(title, list, sub, empty) {
  return `${mobileChips()}<div class="thead"><div><h1>${title}</h1><p>${sub}</p></div></div>${grid(list, empty)}`;
}

function viewTool(t) {
  const cats = t.c.map((c) => `<a class="chip" href="#c-${c}" style="--c:${COLORS[c]}"><span class="dot"></span>${catById.get(c).n}</a>`).join("");
  const related = TOOLS.filter((x) => x !== t && x.c.some((c) => t.c.includes(c))).sort((a, b) => ready(b) - ready(a)).slice(0, 6);
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="#home">${T("allTools")}</a><span>/</span><a href="#c-${t.c[0]}">${catById.get(t.c[0]).n}</a></nav>
    <div class="thead"><div><h1>${esc(t.n)}</h1><p>${esc(t.d)}</p>
      <div class="meta">${cats}<span class="pill tech" title="Web technology this tool uses">${esc(t.t)}</span>${ready(t) ? `<span class="pill ready">${T("runsHere")}</span>` : `<span class="pill">Planned</span>`}</div></div>
      <button class="chip" data-fav="${t.id}" aria-pressed="${favs.has(t.id)}">${favs.has(t.id) ? T("isFav") : T("addFav")}</button></div>
    <section class="tool" id="toolroot" aria-label="${esc(t.n)}">${ready(t) ? `<p class="muted">Loading tool…</p>` : `<div class="planned-box"><h2>This tool is planned</h2><p>${esc(t.n)} is in the catalog and will use <b>${esc(t.t)}</b>, loaded only when you open it. ${related.some(ready) ? "These related tools work today:" : ""}</p></div>`}</section>
    <div class="sec-h"><h2>${T("related")}</h2></div>${grid(related)}`;
}

async function mountTool(t, token) {
  const root = $("#toolroot");
  try {
    const mod = await import(`./tools/${IMPL[t.id]}.js`);
    if (token !== renderToken) return; // user navigated away while loading
    root.innerHTML = "";
    cleanup = (await mod.default(root, { tool: t })) || null;
  } catch (e) {
    console.error(e);
    root.innerHTML = `<p class="status bad">✗ This tool failed to load: ${esc(e.message)}</p>`;
  }
}

// ---------- router ----------
// Routes live in the hash (#t-<id>, #c-<cat>). Static SEO pages (/tools/<id>/, /category/<id>/) stand for their route until a hash is set.
let lastRouted = "";
const currentRoute = () => decodeURIComponent(location.hash.slice(1)) || pathRoute() || "home";
const onNav = () => { if (location.pathname + location.hash !== lastRouted) route(); };
function route() {
  if (typeof cleanup === "function") { try { cleanup(); } catch {} }
  cleanup = null;
  const token = ++renderToken;
  const h = currentRoute();
  lastRouted = location.pathname + location.hash;
  const main = $("#main");
  let active = "home", title = HOME_TITLE, desc = HOME_DESC;
  const q = $("#q");
  if (h.startsWith("t-") && byId.has(h.slice(2))) {
    const t = byId.get(h.slice(2));
    active = t.c[0];
    title = toolTitle(t);
    desc = toolDesc(t);
    main.innerHTML = viewTool(t);
    if (ready(t)) {
      recents = [t.id, ...recents.filter((x) => x !== t.id)].slice(0, 12);
      store.set("recents", recents);
      mountTool(t, token);
    }
  } else if (h.startsWith("c-") && catById.has(h.slice(2))) {
    active = h.slice(2);
    const n = TOOLS.filter((x) => x.c.includes(active)).length;
    title = catTitle(catById.get(active), n);
    desc = catDesc(catById.get(active), n);
    main.innerHTML = viewCategory(active);
  } else if (h === "all" || h === "ready") {
    active = "home";
    title = `${t("allTools")} · LOCALKIT`;
    main.innerHTML = viewList(t("allTools"), TOOLS, t("allSub", { n: TOOLS.length }));
  } else if (h === "sponsors") {
    active = "sponsors";
    title = "Sponsors · LOCALKIT";
    main.innerHTML = viewSponsors();
    const card = main.querySelector(".add-co");
    if (card) {
      const o = getSettings();
      const fx = mountShaderCard(card, { color: o.wave, calm: o.calm, light: o.theme === "light" });
      const off = onSettings((n) => fx.set({ color: n.wave, calm: n.calm, light: n.theme === "light" }));
      cleanup = () => { off(); fx(); };
    }
  } else if (h === "favorites") {
    active = "favorites";
    main.innerHTML = viewList(t("favorites"), [...favs].map((id) => byId.get(id)).filter(Boolean), t("favSub"), t("favEmpty") || "Star a tool with ☆ to keep it here.");
  } else {
    main.innerHTML = viewHome();
    const stopHero = mountHero(main, { search, colors: COLORS });
    const stopSuggest = mountSuggest(main, { search, grid });
    cleanup = () => { stopHero(); stopSuggest(); };
  }
  if (q.value) q.value = "";
  main.insertAdjacentHTML("beforeend", footer());
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute("content", desc);
  renderSide(active);
  window.scrollTo(0, 0);
}

function renderSearch(qs) {
  const res = search(qs);
  const main = $("#main");
  main.innerHTML = `<div class="thead"><div><h1>${res.length ? (res.length === 1 ? t("oneResult") : t("results", { n: res.length })) : t("noMatch")}</h1><p>${t("resultsFor", { q: esc(qs) })}</p></div></div>
    ${grid(res.slice(0, 120), "Try a shorter word, like “pdf”, “json” or “resize”.")}`;
}

// ---------- events ----------
// A link to the page already showing (e.g. a search result for the open tool) fires no hashchange: route by hand.
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.target.closest("[data-fav]") || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (a.getAttribute("href") === location.hash) { e.preventDefault(); route(); }
  // On a static SEO page (<base href="/">) a hash link would reload the app at "/": switch URL in place instead.
  else if (location.pathname !== "/" && pathRoute()) { e.preventDefault(); history.pushState(null, "", "/" + a.getAttribute("href")); route(); }
});
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-fav]");
  if (f) {
    e.preventDefault();
    e.stopPropagation();
    const id = f.dataset.fav;
    favs.has(id) ? favs.delete(id) : favs.add(id);
    store.set("favs", [...favs]);
    toast(favs.has(id) ? "Added to favorites" : "Removed from favorites");
    for (const b of document.querySelectorAll(`[data-fav="${id}"]`)) {
      b.setAttribute("aria-pressed", favs.has(id));
      b.textContent = b.classList.contains("star") ? (favs.has(id) ? "★" : "☆") : favs.has(id) ? t("isFav") : t("addFav");
    }
    renderSide(currentActive);
    return;
  }
});

const q = $("#q");
let searchTimer;
q.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => (q.value.trim() ? renderSearch(q.value.trim()) : route()), 90);
});
q.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const first = search(q.value)[0];
    if (first) { if (location.hash === "#t-" + first.id) route(); else location.hash = "t-" + first.id; q.blur(); }
  }
  if (e.key === "Escape") { q.value = ""; route(); q.blur(); }
});
document.addEventListener("keydown", (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
    e.preventDefault();
    q.focus();
    q.select();
  }
});
applyStatic(TOOLS.length);
mountSettings();
mountLangMenu();
window.addEventListener("hashchange", onNav);
window.addEventListener("popstate", onNav);
route();

// ---------- wave background (WebGL2; skipped if unsupported or when Save-Data is on). Colour/style come from Settings ----------
if (!navigator.connection?.saveData) {
  import("./slats.js").then(({ mountSlats }) => {
    let bg = null;
    const shade = (hex, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
    // keep the waves moving on browsing pages, freeze them while a tool is open (or Reduce motion is on)
    const sync = () => bg?.setPaused?.(currentRoute().startsWith("t-") || getSettings().calm);
    const apply = (o) => {
      if (o.style === "off") { if (bg) { bg(); bg = null; } return; }
      // dark mode: white glints on black; light mode: deep glints of the same hue so the waves still read on white
      const glint = o.theme === "light" ? shade(o.wave, 0.45) : "#ffffff";
      if (!bg) bg = mountSlats($("#bgfx"), { preset: o.style, color: o.wave, glintColor: glint, background: [0, 0, 0, 0] });
      else bg.set({ preset: o.style, color: o.wave, glintColor: glint });
      sync();
    };
    apply(getSettings());
    onSettings(apply);
    addEventListener("hashchange", sync);
    addEventListener("popstate", sync);
  }).catch(() => {});
}

// ---------- visitor counter (real visits via Abacus + offset; +1 per visit = per browser tab session) ----------
(async () => {
  const c = SITE.counter;
  if (!c?.namespace) return;
  let seen = false;
  try { seen = sessionStorage.getItem("lk:visited") === "1"; } catch {}
  const url = (op) => `https://abacus.jasoncameron.dev/${op}/${encodeURIComponent(c.namespace)}/${encodeURIComponent(c.key)}`;
  for (const op of seen ? ["get"] : ["hit", "hit"]) { // one retry if the first hit fails
    try {
      const r = await fetch(url(op), { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) continue;
      const { value } = await r.json();
      if (!Number.isFinite(value)) continue;
      try { sessionStorage.setItem("lk:visited", "1"); } catch {}
      $("#visitn").textContent = (value + (c.offset || 0)).toLocaleString("en-US");
      $("#visits").hidden = false;
      return;
    } catch {}
  }
})();

// ---------- offline (PWA) ----------
const net = () => {
  $("#netlabel").textContent = navigator.onLine ? t("localOnly") : "Offline · still working";
  $("#net").classList.toggle("off", !navigator.onLine);
  $("#netstate").textContent = navigator.onLine ? "Status: online. Tools still run locally." : "Status: offline. Tools you've opened before keep working.";
};
const pop = $("#netpop"), netBtn = $("#net");
const setPop = (open) => { pop.hidden = !open; netBtn.setAttribute("aria-expanded", open); };
netBtn.addEventListener("click", (e) => { e.stopPropagation(); setPop(pop.hidden); });
document.addEventListener("click", (e) => { if (!pop.hidden && !pop.contains(e.target)) setPop(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setPop(false); });
window.addEventListener("hashchange", () => setPop(false));
window.addEventListener("online", net);
window.addEventListener("offline", net);
net();
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && window.top === window) {
  navigator.serviceWorker.register("sw.js").then(() => {}, () => {}); // blocked in sandboxed previews; fine
}
