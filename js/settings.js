// Settings panel (gear in the top bar). Everything is saved in this browser only (localStorage "lk:settings").
// Colours/motion/size are applied by js/theme-boot.js (window.lkApplyTheme) so they load before first paint.
import { SITE } from "./config.js";
import { t, LANG, LANGS, setLang } from "./i18n.js";
import { esc } from "./ui.js";

const L = {
  en: { theme: "Theme", modes: ["Dark", "Light"], title: "Settings", wave: "Background color", accent: "Accent color", custom: "Custom", style: "Background style", styles: ["Swell", "Tide", "Storm", "Signal", "Off"], calm: "Reduce motion", calmSub: "Stops the moving background and animations.", size: "Text size", data: "Your data", clear: "Clear favorites, recent tools and saved inputs", sure: "Click again to clear", cleared: "Cleared", reset: "Reset all settings", note: "Settings are saved only in this browser.", support: "Support LOCALKIT", close: "Close" },
  hi: { theme: "थीम", modes: ["डार्क", "लाइट"], title: "सेटिंग्स", wave: "बैकग्राउंड रंग", accent: "एक्सेंट रंग", custom: "अपना रंग", style: "बैकग्राउंड स्टाइल", styles: ["लहर", "ज्वार", "तूफ़ान", "सिग्नल", "बंद"], calm: "मोशन कम करें", calmSub: "चलता बैकग्राउंड और एनिमेशन बंद करता है।", size: "टेक्स्ट साइज़", data: "आपका डेटा", clear: "पसंदीदा, हाल के टूल और सेव इनपुट मिटाएँ", sure: "मिटाने के लिए फिर क्लिक करें", cleared: "मिटा दिया", reset: "सभी सेटिंग्स रीसेट करें", note: "सेटिंग्स सिर्फ़ इसी ब्राउज़र में सेव होती हैं।", support: "LOCALKIT को सपोर्ट करें", close: "बंद करें" },
  zh: { theme: "主题", modes: ["深色", "浅色"], title: "设置", wave: "背景颜色", accent: "强调色", custom: "自定义", style: "背景样式", styles: ["涌浪", "潮汐", "风暴", "信号", "关闭"], calm: "减少动效", calmSub: "停止动态背景和动画。", size: "文字大小", data: "你的数据", clear: "清除收藏、最近使用和已保存的输入", sure: "再次点击以清除", cleared: "已清除", reset: "重置所有设置", note: "设置只保存在此浏览器中。", support: "支持 LOCALKIT", close: "关闭" },
  es: { theme: "Tema", modes: ["Oscuro", "Claro"], title: "Ajustes", wave: "Color de fondo", accent: "Color de acento", custom: "Personalizado", style: "Estilo de fondo", styles: ["Oleaje", "Marea", "Tormenta", "Señal", "Apagado"], calm: "Reducir movimiento", calmSub: "Detiene el fondo animado y las animaciones.", size: "Tamaño del texto", data: "Tus datos", clear: "Borrar favoritos, herramientas recientes y datos guardados", sure: "Haz clic otra vez para borrar", cleared: "Borrado", reset: "Restablecer ajustes", note: "Los ajustes se guardan solo en este navegador.", support: "Apoya LOCALKIT", close: "Cerrar" },
  ar: { theme: "المظهر", modes: ["داكن", "فاتح"], title: "الإعدادات", wave: "لون الخلفية", accent: "لون التمييز", custom: "مخصص", style: "نمط الخلفية", styles: ["موج", "مد", "عاصفة", "إشارة", "إيقاف"], calm: "تقليل الحركة", calmSub: "يوقف الخلفية المتحركة والرسوم المتحركة.", size: "حجم النص", data: "بياناتك", clear: "مسح المفضلة والأدوات الأخيرة والمدخلات المحفوظة", sure: "انقر مرة أخرى للمسح", cleared: "تم المسح", reset: "إعادة ضبط كل الإعدادات", note: "تُحفظ الإعدادات في هذا المتصفح فقط.", support: "ادعم LOCALKIT", close: "إغلاق" },
  fr: { theme: "Thème", modes: ["Sombre", "Clair"], title: "Paramètres", wave: "Couleur du fond", accent: "Couleur d'accent", custom: "Personnalisée", style: "Style du fond", styles: ["Houle", "Marée", "Tempête", "Signal", "Désactivé"], calm: "Réduire les animations", calmSub: "Arrête le fond animé et les animations.", size: "Taille du texte", data: "Vos données", clear: "Effacer favoris, outils récents et saisies enregistrées", sure: "Cliquez encore pour effacer", cleared: "Effacé", reset: "Réinitialiser les paramètres", note: "Les paramètres sont enregistrés uniquement dans ce navigateur.", support: "Soutenir LOCALKIT", close: "Fermer" },
  bn: { theme: "থিম", modes: ["ডার্ক", "লাইট"], title: "সেটিংস", wave: "ব্যাকগ্রাউন্ডের রং", accent: "অ্যাকসেন্ট রং", custom: "নিজের রং", style: "ব্যাকগ্রাউন্ড স্টাইল", styles: ["ঢেউ", "জোয়ার", "ঝড়", "সিগন্যাল", "বন্ধ"], calm: "মোশন কমান", calmSub: "চলমান ব্যাকগ্রাউন্ড ও অ্যানিমেশন বন্ধ করে।", size: "লেখার আকার", data: "আপনার ডেটা", clear: "প্রিয়, সাম্প্রতিক টুল ও সেভ করা ইনপুট মুছুন", sure: "মুছতে আবার ক্লিক করুন", cleared: "মুছে ফেলা হয়েছে", reset: "সব সেটিংস রিসেট করুন", note: "সেটিংস শুধু এই ব্রাউজারেই সেভ থাকে।", support: "LOCALKIT-কে সাপোর্ট করুন", close: "বন্ধ করুন" },
  ja: { theme: "テーマ", modes: ["ダーク", "ライト"], title: "設定", wave: "背景の色", accent: "アクセントカラー", custom: "カスタム", style: "背景のスタイル", styles: ["うねり", "潮", "嵐", "シグナル", "オフ"], calm: "動きを減らす", calmSub: "動く背景とアニメーションを止めます。", size: "文字サイズ", data: "あなたのデータ", clear: "お気に入り・最近使ったツール・保存した入力を消去", sure: "もう一度クリックで消去", cleared: "消去しました", reset: "すべての設定をリセット", note: "設定はこのブラウザにのみ保存されます。", support: "LOCALKIT を応援", close: "閉じる" },
  te: { theme: "థీమ్", modes: ["డార్క్", "లైట్"], title: "సెట్టింగ్‌లు", wave: "బ్యాక్‌గ్రౌండ్ రంగు", accent: "యాక్సెంట్ రంగు", custom: "మీ రంగు", style: "బ్యాక్‌గ్రౌండ్ స్టైల్", styles: ["అల", "పోటు", "తుఫాను", "సిగ్నల్", "ఆఫ్"], calm: "మోషన్ తగ్గించు", calmSub: "కదిలే బ్యాక్‌గ్రౌండ్, యానిమేషన్‌లను ఆపుతుంది.", size: "అక్షరాల పరిమాణం", data: "మీ డేటా", clear: "ఇష్టమైనవి, ఇటీవలి టూల్స్, సేవ్ చేసిన ఇన్‌పుట్‌లు తొలగించు", sure: "తొలగించడానికి మళ్ళీ క్లిక్ చేయండి", cleared: "తొలగించబడింది", reset: "అన్ని సెట్టింగ్‌లు రీసెట్ చేయి", note: "సెట్టింగ్‌లు ఈ బ్రౌజర్‌లో మాత్రమే సేవ్ అవుతాయి.", support: "LOCALKIT కి సపోర్ట్ చేయండి", close: "మూసివేయి" },
  ta: { theme: "தீம்", modes: ["இருள்", "ஒளி"], title: "அமைப்புகள்", wave: "பின்னணி நிறம்", accent: "முதன்மை நிறம்", custom: "உங்கள் நிறம்", style: "பின்னணி பாணி", styles: ["அலை", "ஓதம்", "புயல்", "சிக்னல்", "அணை"], calm: "இயக்கத்தைக் குறை", calmSub: "நகரும் பின்னணியையும் அனிமேஷன்களையும் நிறுத்தும்.", size: "எழுத்து அளவு", data: "உங்கள் தரவு", clear: "பிடித்தவை, சமீபத்திய கருவிகள், சேமித்த உள்ளீடுகளை அழி", sure: "அழிக்க மீண்டும் கிளிக் செய்யவும்", cleared: "அழிக்கப்பட்டது", reset: "எல்லா அமைப்புகளையும் மீட்டமை", note: "அமைப்புகள் இந்த உலாவியில் மட்டுமே சேமிக்கப்படும்.", support: "LOCALKIT-ஐ ஆதரியுங்கள்", close: "மூடு" },
};
const s = L[LANG] || L.en;

// Swatches: [name, hex]. First one is the default for that row.
const WAVES = [["Rust", "#E0592A"], ["Violet", "#A855F7"], ["Indigo", "#6366F1"], ["Blue", "#3B82F6"], ["Cyan", "#06B6D4"], ["Teal", "#14B8A6"], ["Green", "#22C55E"], ["Lime", "#84CC16"], ["Gold", "#EAB308"], ["Orange", "#F97316"], ["Red", "#EF4444"], ["Pink", "#EC4899"], ["Silver", "#CBD5E1"]];
const ACCENTS = [["Rust", "#E0592A"], ["Blue", "#4D7CFF"], ["Violet", "#A855F7"], ["Indigo", "#6366F1"], ["Cyan", "#06B6D4"], ["Teal", "#14B8A6"], ["Green", "#22C55E"], ["Gold", "#EAB308"], ["Orange", "#F97316"], ["Red", "#EF4444"], ["Pink", "#EC4899"]];
const STYLES = ["swell", "tide", "storm", "signal", "off"];
const SIZES = [[90, "A−"], [100, "A"], [112, "A+"], [125, "A++"]];

let cur = window.lkReadSettings ? window.lkReadSettings() : { theme: "dark", wave: "#E0592A", accent: "#e0592a", style: "off", calm: false, size: 100 };
const subs = new Set();
export const getSettings = () => ({ ...cur });
export const onSettings = (fn) => { subs.add(fn); return () => subs.delete(fn); };

function save(patch, repaint = true) {
  cur = { ...cur, ...patch };
  try { localStorage.setItem("lk:settings", JSON.stringify(cur)); } catch {}
  window.lkApplyTheme?.(cur);
  for (const fn of subs) try { fn({ ...cur }, patch); } catch {}
  if (repaint) paint();
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const swatches = (key, list) => {
  const v = cur[key], isPreset = list.some(([, h]) => same(h, v));
  return `<div class="st-sw-row" role="radiogroup" aria-label="${esc(s[key])}">${list.map(([n, h]) =>
    `<button type="button" class="st-sw" role="radio" aria-checked="${same(h, v)}" data-k="${key}" data-v="${h}" title="${n}" style="--c:${h}"><span class="st-sr">${n}</span></button>`).join("")}
    <label class="st-sw st-sw-custom" title="${esc(s.custom)}" aria-checked="${!isPreset}" style="--c:${esc(v)}"><input type="color" data-k="${key}" value="${esc(v.toLowerCase())}" aria-label="${esc(s[key])}: ${esc(s.custom)}" /><span aria-hidden="true">+</span></label>
  </div>`;
};
const seg = (key, items) => `<div class="st-seg" role="radiogroup" aria-label="${esc(s[key])}">${items.map(([v, label]) =>
  `<button type="button" role="radio" aria-checked="${String(cur[key]) === String(v)}" data-k="${key}" data-v="${v}">${esc(label)}</button>`).join("")}</div>`;

const panel = () => document.getElementById("setpanel");
const gear = () => document.getElementById("gear");

function paint() {
  const el = panel();
  if (!el || el.hidden) return;
  const bmc = SITE.buyMeACoffee ? `https://buymeacoffee.com/${encodeURIComponent(SITE.buyMeACoffee)}` : "";
  const keepFocus = document.activeElement && el.contains(document.activeElement) ? [document.activeElement.dataset.k, document.activeElement.dataset.v, document.activeElement.id] : null;
  el.innerHTML = `<div class="st-card" role="dialog" aria-modal="true" aria-labelledby="st-h">
    <header class="st-head"><h2 id="st-h">${esc(s.title)}</h2><button type="button" class="st-x" id="st-x" aria-label="${esc(s.close)}">✕</button></header>
    <div class="st-body">
      <section><h3>${esc(s.theme)}</h3>${seg("theme", [["dark", "☾  " + s.modes[0]], ["light", "☀  " + s.modes[1]]])}</section>
      <section><h3>${esc(s.wave)}</h3>${swatches("wave", WAVES)}</section>
      <section><h3>${esc(s.style)}</h3>${seg("style", STYLES.map((v, i) => [v, s.styles[i]]))}</section>
      <section><h3>${esc(s.accent)}</h3>${swatches("accent", ACCENTS)}</section>
      <section><h3>${esc(s.size)}</h3>${seg("size", SIZES)}</section>
      <section class="st-tog"><label><input type="checkbox" id="st-calm" ${cur.calm ? "checked" : ""} /><span><b>${esc(s.calm)}</b><small>${esc(s.calmSub)}</small></span></label></section>
      <section><h3>${esc(t("language"))}</h3><select id="st-lang" class="st-sel">${LANGS.map(([c, n]) => `<option value="${c}" ${c === LANG ? "selected" : ""}>${n}</option>`).join("")}</select></section>
      <section><h3>${esc(s.data)}</h3><div class="st-btns"><button type="button" class="btn sm" id="st-clear">${esc(s.clear)}</button><button type="button" class="btn sm ghost" id="st-reset">${esc(s.reset)}</button></div><p class="st-note">${esc(s.note)}</p></section>
    </div>
    ${bmc ? `<footer class="st-foot"><b>${esc(s.support)}</b><p>${esc(t("coffeeNote"))}</p><a class="coffee" href="${esc(bmc)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 8h12v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V8Zm12 1h1.5a2.5 2.5 0 0 1 0 5H17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 3.5c0 1 1 1 1 2M11.5 3.5c0 1 1 1 1 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span>${esc(t("coffee"))}</span></a></footer>` : ""}
  </div>`;
  if (keepFocus) {
    const [k, v, id] = keepFocus;
    (id ? el.querySelector("#" + id) : el.querySelector(`[data-k="${k}"][data-v="${v}"]`) || el.querySelector(`input[data-k="${k}"]`))?.focus();
  }
}

let lastFocus = null;
function open(v) {
  const el = panel();
  if (!el) return;
  if (v) { lastFocus = document.activeElement; el.hidden = false; paint(); el.querySelector("#st-x")?.focus(); }
  else { el.hidden = true; el.innerHTML = ""; (lastFocus || gear())?.focus?.(); }
  gear()?.setAttribute("aria-expanded", String(!!v));
}

function syncThemeBtn() {
  const b = document.getElementById("themebtn");
  if (!b) return;
  const light = cur.theme === "light";
  b.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
  b.setAttribute("aria-pressed", String(light));
}

export function mountSettings() {
  const el = panel(), g = gear();
  const tb = document.getElementById("themebtn");
  if (tb) { syncThemeBtn(); tb.addEventListener("click", () => save({ theme: cur.theme === "light" ? "dark" : "light" })); }
  onSettings(syncThemeBtn);
  if (!el || !g) return;
  g.addEventListener("click", () => open(el.hidden));
  el.addEventListener("click", (e) => {
    if (e.target === el || e.target.closest("#st-x")) return open(false);
    const b = e.target.closest("button[data-k]");
    if (b) { const k = b.dataset.k; save({ [k]: k === "size" ? +b.dataset.v : b.dataset.v }); return; }
    const clr = e.target.closest("#st-clear");
    if (clr) {
      if (!clr.dataset.armed) { clr.dataset.armed = "1"; clr.textContent = s.sure; clr.classList.add("warn"); return; }
      try { for (const k of Object.keys(localStorage)) if (k.startsWith("lk:") && k !== "lk:settings" && k !== "lk:lang") localStorage.removeItem(k); } catch {}
      clr.textContent = s.cleared; clr.disabled = true;
      setTimeout(() => location.reload(), 600);
      return;
    }
    if (e.target.closest("#st-reset")) save({ ...window.lkThemeDefaults });
  });
  el.addEventListener("input", (e) => { // live colour drag: don't rebuild the panel (it would close the picker)
    const i = e.target;
    if (i.type !== "color" || !i.dataset.k) return;
    save({ [i.dataset.k]: i.value }, false);
    const row = i.closest(".st-sw-row");
    row.querySelectorAll("button.st-sw").forEach((b) => b.setAttribute("aria-checked", String(same(b.dataset.v, i.value))));
    const lab = i.closest(".st-sw-custom");
    lab.style.setProperty("--c", i.value);
    lab.setAttribute("aria-checked", String(![...row.querySelectorAll("button.st-sw")].some((b) => same(b.dataset.v, i.value))));
  });
  el.addEventListener("change", (e) => {
    if (e.target.id === "st-calm") save({ calm: e.target.checked });
    if (e.target.id === "st-lang") setLang(e.target.value);
  });
  document.addEventListener("keydown", (e) => {
    if (el.hidden) return;
    if (e.key === "Escape") open(false);
    if (e.key === "Tab") { // keep focus inside the panel
      const f = [...el.querySelectorAll("button, input, select, a[href]")].filter((n) => !n.disabled && n.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  });
  addEventListener("hashchange", () => { if (!el.hidden) open(false); });
}
