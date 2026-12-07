// Runs before the page paints: applies the saved Settings (accent colour, motion, text size) so there is no flash.
// Kept tiny and dependency-free; js/settings.js calls window.lkApplyTheme() again when something changes.
(function () {
  var DEF = { theme: "dark", wave: "#E0592A", accent: "#e0592a", style: "off", calm: false, size: 100 };
  function read() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem("lk:settings")) || {}; } catch (e) {}
    var o = {};
    for (var k in DEF) o[k] = s[k] == null ? DEF[k] : s[k];
    return o;
  }
  function hex(v) { return /^#[0-9a-f]{6}$/i.test(v) ? v : null; }
  function onColor(h) { // black or white text, whichever reads better on the accent
    var n = parseInt(h.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (x) { x /= 255; return x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); });
    var L = .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    return (L + .05) / .05 > 1.05 / (L + .05) ? "#000000" : "#ffffff";
  }
  function apply(o) {
    o = o || read();
    var r = document.documentElement, st = r.style, a = hex(o.accent);
    if (a && a.toLowerCase() !== DEF.accent) {
      st.setProperty("--accent", a);
      st.setProperty("--accent-ink", "light-dark(color-mix(in srgb, " + a + " 75%, #000000), color-mix(in srgb, " + a + " 62%, #ffffff))");
      st.setProperty("--on-accent", onColor(a));
    } else { st.removeProperty("--accent"); st.removeProperty("--accent-ink"); st.removeProperty("--on-accent"); }
    st.setProperty("--wave", hex(o.wave) || DEF.wave);
    st.setProperty("--ui-zoom", String((+o.size || 100) / 100));
    r.classList.toggle("calm", !!o.calm);
    var light = o.theme === "light";
    r.setAttribute("data-theme", light ? "light" : "dark");
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", light ? "#ffffff" : "#000000");
    return o;
  }
  window.lkThemeDefaults = DEF;
  window.lkReadSettings = read;
  window.lkApplyTheme = apply;
  apply();
})();
