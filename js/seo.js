// Search-engine titles, descriptions and URLs. Shared by the app (document.title / meta description)
// and scripts/build-seo.mjs (static /tools/<id>/ and /category/<id>/ pages + sitemap.xml).
export const SITE_URL = "https://localkit.space";
export const HOME_TITLE = "LOCALKIT: 1000+ Free Private Online Tools for PDF, Image, Text & Code";
export const HOME_DESC = "1000+ free online tools for PDF, images, data, code, text and more. Everything runs in your browser: no uploads, no sign-up, works offline. localkit.space";

const cut = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n - 1)).replace(/[,;:.]$/, "") + "…");

export const toolPath = (t) => `/tools/${t.id}/`;
export const catPath = (c) => `/category/${c.id}/`;
export const toolTitle = (t) => `${t.n}: Free Online, No Upload | LOCALKIT`;
export const toolDesc = (t) => cut(`${t.d.replace(/\.$/, "")}. Free and private: runs in your browser, no uploads, no sign-up, works offline.`, 160);
export const catTitle = (c, n) => `${n} Free ${c.n} Tools Online, No Upload | LOCALKIT`;
export const catDesc = (c, n) => cut(`${n} free ${c.n.toLowerCase()} tools: ${c.d.toLowerCase()}. Private by design: everything runs in your browser, nothing is uploaded.`, 160);

// Which in-app route a static page stands for: /tools/<id>/ -> "t-<id>", /category/<id>/ -> "c-<id>".
export function pathRoute(pathname = location.pathname) {
  const m = /^\/(tools|category)\/([a-z0-9-]+)\/?$/.exec(pathname);
  return m ? (m[1] === "tools" ? "t-" : "c-") + m[2] : "";
}
