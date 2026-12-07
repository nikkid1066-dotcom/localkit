// More calculator definitions: unit converters, CSS unit helpers, clocks and time zones, and secure random tools.
// Same shape as calc-defs.js. Extra keys the workbench understands:
//   tick: ms          re-run calc on a timer (live clocks)
//   again: "label"    show a button that re-runs calc (random tools)
//   swap: [a, b]      show a ⇄ button that swaps two fields
//   field.opts(v)     options for a select that depend on other fields

const N = (id, label, value, o = {}) => ({ id, label, type: "number", value, step: "any", ...o });
const S = (id, label, value, options, o = {}) => ({ id, label, type: "select", value, options, ...o });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const T = (id, label, value = "", o = {}) => ({ id, label, type: "text", value, ...o });
const TA = (id, label, value = "", o = {}) => ({ id, label, type: "textarea", value, ...o });
const DT = (id, label, value = "now") => ({ id, label, type: "datetime-local", value });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- number formatting for conversions ----------
export function fmtNum(x, sig = 10) {
  if (!isFinite(x)) return String(x);
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e15 || a < 1e-6) return x.toExponential(Math.min(sig, 8) - 1).replace(/\.?0+e/, "e").replace("e+", " × 10^").replace("e-", " × 10^-");
  const r = Number(x.toPrecision(sig));
  return r.toLocaleString("en-US", { maximumFractionDigits: 12 });
}
const plain = (x) => fmtNum(x).replace(/,/g, "");

// ---------- units ----------
// [id, label, factor to base unit]
export const UNITS = {
  length: { n: "Length", base: "m", u: [["nm", "Nanometres (nm)", 1e-9], ["um", "Micrometres (µm)", 1e-6], ["mm", "Millimetres (mm)", 1e-3], ["cm", "Centimetres (cm)", 0.01], ["m", "Metres (m)", 1], ["km", "Kilometres (km)", 1000], ["in", "Inches (in)", 0.0254], ["ft", "Feet (ft)", 0.3048], ["yd", "Yards (yd)", 0.9144], ["mi", "Miles (mi)", 1609.344], ["nmi", "Nautical miles", 1852], ["mil", "Mils (thou)", 2.54e-5], ["au", "Astronomical units", 1.495978707e11], ["ly", "Light-years", 9.4607304725808e15]], def: ["cm", "in"] },
  weight: { n: "Weight / mass", base: "kg", u: [["ug", "Micrograms (µg)", 1e-9], ["mg", "Milligrams (mg)", 1e-6], ["g", "Grams (g)", 1e-3], ["kg", "Kilograms (kg)", 1], ["t", "Tonnes (t)", 1000], ["ct", "Carats (ct)", 2e-4], ["gr", "Grains (gr)", 6.479891e-5], ["oz", "Ounces (oz)", 0.028349523125], ["lb", "Pounds (lb)", 0.45359237], ["st", "Stone (st)", 6.35029318], ["ozt", "Troy ounces", 0.0311034768], ["ust", "US tons (short)", 907.18474], ["ukt", "UK tons (long)", 1016.0469088]], def: ["kg", "lb"] },
  temperature: { n: "Temperature", base: "K", u: [["C", "Celsius (°C)"], ["F", "Fahrenheit (°F)"], ["K", "Kelvin (K)"], ["R", "Rankine (°R)"]], def: ["C", "F"] },
  speed: { n: "Speed", base: "m/s", u: [["ms", "Metres per second (m/s)", 1], ["kmh", "Kilometres per hour (km/h)", 1 / 3.6], ["mph", "Miles per hour (mph)", 0.44704], ["kn", "Knots (kn)", 1852 / 3600], ["fts", "Feet per second (ft/s)", 0.3048], ["mach", "Mach (sea level, 15 °C)", 340.29], ["c", "Speed of light (c)", 299792458]], def: ["kmh", "mph"] },
  area: { n: "Area", base: "m²", u: [["mm2", "Square millimetres", 1e-6], ["cm2", "Square centimetres", 1e-4], ["m2", "Square metres (m²)", 1], ["ha", "Hectares (ha)", 1e4], ["km2", "Square kilometres", 1e6], ["in2", "Square inches", 0.00064516], ["ft2", "Square feet", 0.09290304], ["yd2", "Square yards", 0.83612736], ["ac", "Acres", 4046.8564224], ["mi2", "Square miles", 2589988.110336]], def: ["m2", "ft2"] },
  volume: { n: "Volume", base: "L", u: [["ml", "Millilitres (mL)", 1e-3], ["cl", "Centilitres (cL)", 1e-2], ["l", "Litres (L)", 1], ["m3", "Cubic metres (m³)", 1000], ["cm3", "Cubic centimetres (cm³)", 1e-3], ["in3", "Cubic inches", 0.016387064], ["ft3", "Cubic feet", 28.316846592], ["tsp", "Teaspoons (US)", 0.00492892159375], ["tbsp", "Tablespoons (US)", 0.01478676478125], ["floz", "Fluid ounces (US)", 0.0295735295625], ["cup", "Cups (US)", 0.2365882365], ["pt", "Pints (US)", 0.473176473], ["qt", "Quarts (US)", 0.946352946], ["gal", "Gallons (US)", 3.785411784], ["flozuk", "Fluid ounces (UK)", 0.0284130625], ["ptuk", "Pints (UK)", 0.56826125], ["galuk", "Gallons (UK)", 4.54609]], def: ["l", "gal"] },
  bytes: { n: "Data size", base: "byte", u: [["bit", "Bits", 1 / 8], ["B", "Bytes (B)", 1], ["kB", "Kilobytes (kB, 1000)", 1e3], ["MB", "Megabytes (MB)", 1e6], ["GB", "Gigabytes (GB)", 1e9], ["TB", "Terabytes (TB)", 1e12], ["PB", "Petabytes (PB)", 1e15], ["KiB", "Kibibytes (KiB, 1024)", 1024], ["MiB", "Mebibytes (MiB)", 1024 ** 2], ["GiB", "Gibibytes (GiB)", 1024 ** 3], ["TiB", "Tebibytes (TiB)", 1024 ** 4], ["PiB", "Pebibytes (PiB)", 1024 ** 5], ["kbit", "Kilobits (kbit)", 125], ["Mbit", "Megabits (Mbit)", 125e3], ["Gbit", "Gigabits (Gbit)", 125e6]], def: ["GB", "GiB"] },
  time: { n: "Time", base: "s", u: [["ns", "Nanoseconds", 1e-9], ["us", "Microseconds", 1e-6], ["ms", "Milliseconds", 1e-3], ["s", "Seconds", 1], ["min", "Minutes", 60], ["h", "Hours", 3600], ["d", "Days", 86400], ["wk", "Weeks", 604800], ["mo", "Months (average)", 2629746], ["yr", "Years (365.2425 d)", 31556952], ["dec", "Decades", 315569520], ["cen", "Centuries", 3155695200]], def: ["h", "min"] },
  pressure: { n: "Pressure", base: "Pa", u: [["pa", "Pascals (Pa)", 1], ["kpa", "Kilopascals (kPa)", 1e3], ["mpa", "Megapascals (MPa)", 1e6], ["bar", "Bar", 1e5], ["mbar", "Millibar (hPa)", 100], ["psi", "PSI (lb/in²)", 6894.757293168], ["atm", "Atmospheres", 101325], ["mmhg", "mmHg (Torr)", 133.322387415], ["inhg", "Inches of mercury", 3386.389]], def: ["bar", "psi"] },
  energy: { n: "Energy", base: "J", u: [["j", "Joules (J)", 1], ["kj", "Kilojoules (kJ)", 1e3], ["cal", "Calories (cal)", 4.184], ["kcal", "Kilocalories (kcal)", 4184], ["wh", "Watt-hours (Wh)", 3600], ["kwh", "Kilowatt-hours (kWh)", 3.6e6], ["btu", "BTU", 1055.05585262], ["ev", "Electronvolts (eV)", 1.602176634e-19], ["ftlb", "Foot-pounds", 1.3558179483314]], def: ["kcal", "kj"] },
  power: { n: "Power", base: "W", u: [["w", "Watts (W)", 1], ["kw", "Kilowatts (kW)", 1e3], ["mw", "Megawatts (MW)", 1e6], ["hp", "Horsepower (mechanical)", 745.69987158227], ["ps", "Metric horsepower (PS)", 735.49875], ["btuh", "BTU per hour", 0.29307107]], def: ["kw", "hp"] },
  angle: { n: "Angle", base: "rad", u: [["deg", "Degrees (°)", Math.PI / 180], ["rad", "Radians", 1], ["grad", "Gradians", Math.PI / 200], ["turn", "Turns", 2 * Math.PI], ["arcmin", "Arcminutes", Math.PI / 10800], ["arcsec", "Arcseconds", Math.PI / 648000]], def: ["deg", "rad"] },
  frequency: { n: "Frequency", base: "Hz", u: [["hz", "Hertz (Hz)", 1], ["khz", "Kilohertz (kHz)", 1e3], ["mhz", "Megahertz (MHz)", 1e6], ["ghz", "Gigahertz (GHz)", 1e9], ["rpm", "Revolutions per minute", 1 / 60]], def: ["mhz", "khz"] },
};
const toK = { C: (x) => x + 273.15, F: (x) => ((x - 32) * 5) / 9 + 273.15, K: (x) => x, R: (x) => (x * 5) / 9 };
const fromK = { C: (k) => k - 273.15, F: (k) => ((k - 273.15) * 9) / 5 + 32, K: (k) => k, R: (k) => (k * 9) / 5 };
export function convert(q, x, from, to) {
  if (q === "temperature") return fromK[to](toK[from](x));
  const U = UNITS[q].u, f = U.find((u) => u[0] === from), t = U.find((u) => u[0] === to);
  if (!f || !t) throw new Error("Pick both units");
  const base = f[3] === "inv" ? f[2] / x : x * f[2];
  return t[3] === "inv" ? t[2] / base : base / t[2];
}
const unitLabel = (q, id) => UNITS[q].u.find((u) => u[0] === id)?.[1] ?? id;
const unitShort = (q, id) => (unitLabel(q, id).match(/\(([^)]+)\)$/)?.[1] || unitLabel(q, id).toLowerCase());
function converterResult(q, v) {
  const x = v("x"), from = v("from"), to = v("to");
  if (!isFinite(x)) throw new Error("Enter a number");
  if (q === "temperature" && toK[from](x) < -1e-9) throw new Error("That's below absolute zero (−273.15 °C)");
  const y = convert(q, x, from, to);
  const rows = UNITS[q].u.map(([id, l]) => [l, fmtNum(convert(q, x, from, id))]);
  let note = "";
  if (q === "bytes") note = "kB, MB and GB use 1000 (as on drives and in networking). KiB, MiB and GiB use 1024 (as Windows and RAM report).";
  if (q === "volume") note = "US and UK fluid ounces, pints and gallons are different sizes; cups and spoons are US customary.";
  if (q === "temperature") note = "°F = °C × 9/5 + 32 · K = °C + 273.15";
  return { main: `${fmtNum(y)} ${unitShort(q, to)}`, sub: `${fmtNum(x)} ${unitShort(q, from)} =`, table: { headers: ["Unit", "Value"], rows }, copyText: plain(y), note };
}
const unitOpts = (q) => UNITS[q].u.map(([id, l]) => [id, l]);
export function converter(q, x = 1) {
  return { fields: [N("x", "Value", x), S("from", "From", UNITS[q].def[0], unitOpts(q)), S("to", "To", UNITS[q].def[1], unitOpts(q))], swap: ["from", "to"], calc: (v) => converterResult(q, v) };
}

// ---------- time zones ----------
const allZones = () => { try { return Intl.supportedValuesOf("timeZone"); } catch { return ["UTC", "Europe/London", "America/New_York", "Asia/Kolkata", "Asia/Tokyo"]; } };
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const zoneOpts = () => [["local", `Your time zone (${localZone()})`], ["UTC", "UTC"], ...allZones().filter((z) => z !== "UTC").map((z) => [z, z.replace(/_/g, " ")])];
const zoneOf = (z) => (z === "local" || !z ? localZone() : z);
export function tzOffsetMin(date, tz) { // minutes east of UTC for this zone at this instant
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(date).map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUTC - Math.floor(date / 1000) * 1000) / 60000);
}
function wallToInstant(str, tz) { // "2026-12-04T15:30" read as wall time in tz
  const [d, t = "00:00"] = str.split("T"); const [y, mo, da] = d.split("-").map(Number); const [h, mi] = t.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, da, h, mi);
  let off = tzOffsetMin(new Date(guess), tz), inst = guess - off * 60000;
  const off2 = tzOffsetMin(new Date(inst), tz); if (off2 !== off) inst = guess - off2 * 60000;
  return new Date(inst);
}
const offText = (m) => `UTC${m < 0 ? "−" : "+"}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`;
const diffText = (m) => (m === 0 ? "same time" : `${m > 0 ? "+" : "−"}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? ":" + String(Math.abs(m) % 60).padStart(2, "0") : ""} h`);
const zoneName = (z) => z.split("/").pop().replace(/_/g, " ");
const hourIn = (date, tz) => +new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(date) % 24;
const ZONE_HINT = "One per line, like Europe/Paris or America/Chicago. Start typing a city and pick from the list.";

// ---------- secure random ----------
export function rand(n) { // uniform integer in [0, n)
  if (n <= 0) return 0; if (n > 2 ** 32) return Math.floor((crypto.getRandomValues(new Uint32Array(2)).reduce((a, b) => a * 2 ** 32 + b, 0) / 2 ** 64) * n);
  const lim = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n;
}
const randFloat = () => { const a = crypto.getRandomValues(new Uint32Array(2)); return (a[0] * 2 ** 21 + (a[1] >>> 11)) / 2 ** 53; };
function shuffle(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pick = (a) => a[rand(a.length)];
const FIRST = ["Aarav", "Abebe", "Ada", "Aiko", "Akira", "Alejandro", "Amara", "Amira", "Ana", "Anika", "Arjun", "Astrid", "Ayesha", "Bea", "Ben", "Camila", "Carlos", "Chen", "Chiara", "Chloe", "Dara", "David", "Diya", "Elena", "Elif", "Emeka", "Emma", "Erik", "Fatima", "Felix", "Freya", "Gabriel", "Hana", "Hiro", "Ines", "Isaac", "Ivan", "Jada", "Jamal", "Jin", "Jonas", "Kai", "Kavya", "Kenji", "Kofi", "Lara", "Layla", "Leo", "Liam", "Lina", "Lucia", "Luis", "Maya", "Mateo", "Mei", "Mia", "Miguel", "Nadia", "Nia", "Noah", "Nora", "Omar", "Priya", "Rafael", "Ravi", "Rosa", "Sam", "Sara", "Sofia", "Tariq", "Theo", "Uma", "Valentina", "Wei", "Yara", "Yusuf", "Zara", "Zoe"];
const LAST = ["Abara", "Adeyemi", "Ahmed", "Alvarez", "Andersen", "Bauer", "Bianchi", "Brown", "Chen", "Costa", "Das", "Dubois", "Eriksson", "Fernandes", "Fischer", "Garcia", "Gupta", "Haddad", "Hansen", "Hernandez", "Ibrahim", "Ito", "Iyer", "Jensen", "Johnson", "Kaur", "Khan", "Kim", "Kowalski", "Kumar", "Larsen", "Lee", "Lopez", "Martin", "Mensah", "Moreau", "Murphy", "Nair", "Nakamura", "Nguyen", "Novak", "Okafor", "Okoye", "Olsen", "Patel", "Petrov", "Pham", "Popescu", "Quinn", "Ramos", "Reddy", "Rossi", "Santos", "Sato", "Schmidt", "Sharma", "Silva", "Singh", "Smith", "Suzuki", "Tanaka", "Taylor", "Torres", "Wang", "Williams", "Wong", "Yamamoto", "Yilmaz", "Zhang", "Zielinski"];
const ADJ = ["amber", "brave", "calm", "clever", "cosmic", "crisp", "daring", "eager", "fuzzy", "gentle", "golden", "happy", "jolly", "lucky", "mellow", "misty", "nimble", "quiet", "rapid", "rustic", "silver", "sunny", "swift", "tidy", "witty", "zesty"];
const NOUN = ["badger", "comet", "falcon", "fern", "harbor", "heron", "koala", "lantern", "maple", "meadow", "otter", "panda", "pebble", "pixel", "raven", "river", "rocket", "sparrow", "tiger", "tulip", "walrus", "willow", "yak", "zephyr"];

// ---------- colors ----------
function hslToRgb(h, s, l) { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)].map((x) => Math.round(x * 255)); }
const hex = (rgb) => "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
const lum = ([r, g, b]) => { const c = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b); };

// ---------- definitions ----------
const commonPx = [10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64];

export const CALCS2 = {
  // unit converters
  "unit-converter": { fields: [S("q", "Measure", "length", Object.entries(UNITS).map(([k, u]) => [k, u.n])), N("x", "Value", 1), S("from", "From", "cm", [], { opts: (v) => unitOpts(v("q")), pick: (v) => UNITS[v("q")].def[0] }), S("to", "To", "in", [], { opts: (v) => unitOpts(v("q")), pick: (v) => UNITS[v("q")].def[1] })], swap: ["from", "to"], calc: (v) => converterResult(v("q"), v) },
  "length-converter": converter("length", 100),
  "weight-converter": converter("weight", 70),
  "temperature-converter": converter("temperature", 25),
  "speed-converter": converter("speed", 100),
  "area-converter": converter("area", 50),
  "volume-converter": converter("volume", 2),
  "bytes-converter": converter("bytes", 500),

  // CSS units and layout helpers
  "px-to-rem-em-converter": { fields: [N("x", "Value", 24), S("u", "Unit", "px", [["px", "px"], ["rem", "rem"], ["em", "em"], ["pt", "pt"], ["pct", "% (of parent)"]]), N("root", "Root font size (px)", 16, { min: 1 }), N("parent", "Parent font size (px, for em and %)", 16, { min: 1 })],
    calc(v) { const px = { px: 1, rem: v("root"), em: v("parent"), pt: 4 / 3, pct: v("parent") / 100 }[v("u")] * v("x"); const r = (x) => fmtNum(+x.toFixed(4)); const out = [["px", r(px) + "px"], ["rem", r(px / v("root")) + "rem"], ["em", r(px / v("parent")) + "em"], ["pt", r(px * 0.75) + "pt"], ["%", r((px / v("parent")) * 100) + "%"]];
      return { main: out.find((o) => o[0] === (v("u") === "rem" ? "px" : "rem"))[1], sub: `${fmtNum(v("x"))}${v("u") === "pct" ? "%" : v("u")} =`, tiles: out.map(([k, x]) => [k, x]), table: { headers: ["px", "rem", "em"], rows: commonPx.map((p) => [p + "px", r(p / v("root")) + "rem", r(p / v("parent")) + "em"]) }, note: `1rem = ${fmtNum(v("root"))}px (the root font size). em is relative to the parent's font size. 1pt = 1.333px.` }; } },
  "viewport-unit-calculator": { fields: [N("x", "Value", 50), S("u", "Unit", "vw", [["vw", "vw"], ["vh", "vh"], ["vmin", "vmin"], ["vmax", "vmax"], ["px", "px"]]), N("w", "Viewport width (px)", 1440, { min: 1 }), N("h", "Viewport height (px)", 900, { min: 1 })],
    calc(v) { const W = v("w"), H = v("h"), unit = { vw: W, vh: H, vmin: Math.min(W, H), vmax: Math.max(W, H), px: 100 }[v("u")]; const px = (v("x") * unit) / 100; const r = (x) => fmtNum(+x.toFixed(3));
      const devices = [["Phone 360 × 800", 360, 800], ["Phone 390 × 844", 390, 844], ["Tablet 768 × 1024", 768, 1024], ["Laptop 1280 × 800", 1280, 800], ["Desktop 1440 × 900", 1440, 900], ["Full HD 1920 × 1080", 1920, 1080]];
      const at = (w, h) => (v("u") === "px" ? px : (v("x") * { vw: w, vh: h, vmin: Math.min(w, h), vmax: Math.max(w, h) }[v("u")]) / 100);
      return { main: v("u") === "px" ? r((px / W) * 100) + "vw" : r(px) + "px", sub: `${fmtNum(v("x"))}${v("u")} at ${W} × ${H}`, tiles: [["vw", r((px / W) * 100) + "vw"], ["vh", r((px / H) * 100) + "vh"], ["vmin", r((px / Math.min(W, H)) * 100) + "vmin"], ["vmax", r((px / Math.max(W, H)) * 100) + "vmax"], ["px", r(px) + "px"]], table: v("u") === "px" ? null : { headers: ["Screen", `${fmtNum(v("x"))}${v("u")} in px`], rows: devices.map(([n, w, h]) => [n, r(at(w, h)) + "px"]) } }; } },
  "8px-grid-calculator": { fields: [N("x", "Size (px)", 37), N("g", "Grid unit (px)", 8, { min: 1 }), N("root", "Root font size (px)", 16, { min: 1 }), TA("list", "Snap a list of sizes (optional)", "13, 22, 45, 70, 101")],
    calc(v) { const g = v("g"), x = v("x"); if (!(g > 0)) throw new Error("Grid unit must be above 0"); const dn = Math.floor(x / g) * g, up = Math.ceil(x / g) * g, near = x - dn <= up - x ? dn : up; const r = (n) => fmtNum(+n.toFixed(4));
      const list = (v("list").match(/-?\d*\.?\d+/g) || []).map(Number); const steps = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16];
      return { main: r(near) + "px", sub: `nearest ${g}px step to ${fmtNum(x)}px`, tiles: [["Round down", r(dn) + "px"], ["Round up", r(up) + "px"], ["In grid units", r(near / g) + " × " + g], ["In rem", r(near / v("root")) + "rem"]],
        rows: list.length ? [["Your list snapped", list.map((n) => r(Math.round(n / g) * g)).join(", ")]] : [], table: { headers: ["Step", "px", "rem", "Token"], rows: steps.map((s, i) => [`× ${s}`, r(s * g) + "px", r((s * g) / v("root")) + "rem", `--space-${i + 1}: ${r(s * g)}px;`]) }, copyText: `:root {\n${steps.map((s, i) => `  --space-${i + 1}: ${r(s * g)}px;`).join("\n")}\n}` }; } },
  "golden-ratio-calculator": { fields: [N("x", "Value", 960), S("as", "This value is", "total", [["total", "the whole (a + b)"], ["long", "the longer part (a)"], ["short", "the shorter part (b)"]])],
    calc(v) { const φ = (1 + Math.sqrt(5)) / 2, x = v("x"); const a = v("as") === "total" ? x / φ : v("as") === "long" ? x : x * φ, b = a / φ; const r = (n) => fmtNum(+n.toFixed(3));
      return { main: `${r(a)} : ${r(b)}`, sub: "longer : shorter (φ ≈ 1.618)", tiles: [["Longer part (a)", r(a)], ["Shorter part (b)", r(b)], ["Whole (a + b)", r(a + b)], ["Next larger (a × φ)", r(a * φ)]],
        html: `<div class="golden"><i style="flex:${a}">a · ${r(a)}</i><i style="flex:${b}">b · ${r(b)}</i></div>`,
        table: { headers: ["Step", "Size (× φ from 16)"], rows: [-2, -1, 0, 1, 2, 3, 4, 5].map((k) => [k < 0 ? `${k}` : `+${k}`, r(16 * φ ** k)]) }, note: "Use the step table as a type or spacing scale: each size is 1.618 × the one before." }; } },

  // clocks and time zones
  "world-clock": { tick: 1000, fields: [TA("zones", "Cities and time zones", "America/Los_Angeles\nAmerica/New_York\nEurope/London\nEurope/Berlin\nAsia/Dubai\nAsia/Kolkata\nAsia/Singapore\nAsia/Tokyo\nAustralia/Sydney", { list: "zones", hint: ZONE_HINT }), B("h24", "24-hour clock", true), B("secs", "Show seconds", true)],
    calc(v) { const now = new Date(), here = localZone(), myOff = tzOffsetMin(now, here); const zs = v("zones").split("\n").map((s) => s.trim()).filter(Boolean); const bad = zs.filter((z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return false; } catch { return true; } });
      const good = zs.filter((z) => !bad.includes(z)); const tf = (z) => now.toLocaleTimeString(undefined, { timeZone: z, hour: "2-digit", minute: "2-digit", ...(v("secs") ? { second: "2-digit" } : {}), hour12: !v("h24") });
      const card = (z, mine) => { const off = tzOffsetMin(now, z), hr = hourIn(now, z), day = hr >= 7 && hr < 19; return `<div class="clock${mine ? " mine" : ""}"><div class="clock-h"><b>${esc(mine ? "You · " + zoneName(z) : zoneName(z))}</b><span title="${day ? "Daytime" : "Night"}">${day ? "☀" : "☾"}</span></div><div class="clock-t">${tf(z)}</div><small>${now.toLocaleDateString(undefined, { timeZone: z, weekday: "short", day: "numeric", month: "short" })} · ${offText(off)}${mine ? "" : " · " + diffText(off - myOff)}</small><small class="muted">${esc(z)}</small></div>`; };
      return { main: tf(here), sub: `${now.toLocaleDateString(undefined, { dateStyle: "full" })} · ${here}`, html: `<div class="clocks">${card(here, true)}${good.map((z) => card(z)).join("")}</div>`, warn: bad.length ? `Not a time zone name: ${bad.join(", ")}` : "", copyText: good.map((z) => `${zoneName(z)}: ${tf(z)}`).join("\n") }; } },
  "time-zone-converter": { fields: [DT("x", "Date and time", "now"), S("from", "In time zone", "local", [], { opts: zoneOpts }), TA("to", "Show it in", "UTC\nAmerica/New_York\nEurope/London\nAsia/Kolkata\nAsia/Tokyo", { list: "zones", hint: ZONE_HINT }), B("h24", "24-hour clock", true)],
    calc(v) { if (!v("x")) throw new Error("Pick a date and time"); const fromZ = zoneOf(v("from")), inst = wallToInstant(v("x"), fromZ); const zs = v("to").split("\n").map((s) => s.trim()).filter(Boolean);
      const bad = zs.filter((z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return false; } catch { return true; } }), good = zs.filter((z) => !bad.includes(z));
      const fOff = tzOffsetMin(inst, fromZ), fmt = (z) => inst.toLocaleString(undefined, { timeZone: z, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: !v("h24") });
      const all = [fromZ, ...good.filter((z) => z !== fromZ)];
      const grid = `<div class="tzgrid"><div class="tzrow tzhead"><span></span>${Array.from({ length: 24 }, (_, i) => `<i>${i}</i>`).join("")}</div>${all.map((z) => { const base = new Date(inst); base.setUTCMinutes(0, 0, 0); const startH = hourIn(inst, fromZ); return `<div class="tzrow"><span>${esc(zoneName(z))}</span>${Array.from({ length: 24 }, (_, i) => { const t = new Date(+base + (i - startH) * 3600000), h = hourIn(t, z); return `<i class="${h >= 9 && h < 17 ? "work" : h >= 7 && h < 22 ? "awake" : "night"}${i === startH ? " now" : ""}">${h}</i>`; }).join("")}</div>`; }).join("")}<p class="muted">Columns are hours of the day in ${esc(zoneName(fromZ))}. Green = 9:00–17:00 working hours, light = 7:00–22:00, dark = night.</p></div>`;
      return { main: fmt(fromZ), sub: `${zoneName(fromZ)} · ${offText(fOff)} · ${inst.toISOString().replace(".000", "")}`, table: { headers: ["Time zone", "Local time", "Offset", "Difference"], rows: good.map((z) => { const o = tzOffsetMin(inst, z); return [z, fmt(z), offText(o), diffText(o - fOff)]; }) }, html: grid, warn: bad.length ? `Not a time zone name: ${bad.join(", ")}` : "" }; } },
  "countdown": { tick: 1000, fields: [T("label", "Event", "New Year"), DT("x", "Date and time", "newyear"), S("tz", "Time zone", "local", [], { opts: zoneOpts })],
    calc(v) { if (!v("x")) throw new Error("Pick a date and time"); const target = wallToInstant(v("x"), zoneOf(v("tz"))), now = Date.now(), ms = target - now, past = ms < 0, a = Math.abs(ms) / 1000;
      const d = Math.floor(a / 86400), h = Math.floor((a % 86400) / 3600), m = Math.floor((a % 3600) / 60), s = Math.floor(a % 60), p2 = (n) => String(n).padStart(2, "0");
      return { main: `${d ? d + "d " : ""}${p2(h)}:${p2(m)}:${p2(s)}`, sub: past ? `since ${v("label") || "the date"}` : `until ${v("label") || "the date"}`, html: `<div class="cd">${[[d, "days"], [h, "hours"], [m, "minutes"], [s, "seconds"]].map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join("")}</div>`,
        tiles: [["Total days", fmtNum(+(a / 86400).toFixed(2))], ["Total hours", Math.floor(a / 3600).toLocaleString()], ["Total minutes", Math.floor(a / 60).toLocaleString()], ["Target", target.toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })]], copyText: `${d} days, ${h} hours, ${m} minutes ${past ? "since" : "until"} ${v("label")}` }; } },

  // secure random
  "random-number-generator": { again: "Generate again", fields: [N("min", "From", 1), N("max", "To", 100), N("n", "How many", 1, { min: 1, step: 1 }), N("dp", "Decimal places", 0, { min: 0, max: 10, step: 1 }), B("uniq", "No repeats"), B("sort", "Sort the results")],
    calc(v) { let lo = v("min"), hi = v("max"); if (lo > hi) [lo, hi] = [hi, lo]; const n = Math.min(10000, Math.max(1, Math.round(v("n")))), dp = Math.min(10, Math.max(0, Math.round(v("dp")))), sc = 10 ** dp; const L = Math.ceil(lo * sc), H = Math.floor(hi * sc), span = H - L + 1;
      if (span <= 0) throw new Error("No numbers fit in that range"); if (v("uniq") && n > span) throw new Error(`Only ${span.toLocaleString()} different numbers fit in that range`);
      let out = []; if (v("uniq")) { const seen = new Set(); while (out.length < n) { const x = L + rand(span); if (!seen.has(x)) { seen.add(x); out.push(x); } } } else out = Array.from({ length: n }, () => L + rand(span));
      if (v("sort")) out.sort((a, b) => a - b); const txt = out.map((x) => (x / sc).toFixed(dp));
      return { main: n === 1 ? txt[0] : txt.slice(0, 12).join(", ") + (n > 12 ? " …" : ""), sub: `${n === 1 ? "" : n + " numbers "}between ${fmtNum(lo)} and ${fmtNum(hi)}`, html: n > 12 ? `<pre class="bigint">${txt.join(", ")}</pre>` : "", copyText: txt.join(n > 20 ? "\n" : ", "), note: "Made with your browser's cryptographic random generator (crypto.getRandomValues), without bias." }; } },
  "random-color-generator": { again: "New colors", fields: [N("n", "How many", 8, { min: 1, max: 64, step: 1 }), S("mode", "Style", "any", [["any", "Any color"], ["vivid", "Vivid"], ["pastel", "Pastel"], ["dark", "Dark"], ["light", "Light"], ["gray", "Grays"]])],
    calc(v) { const n = Math.min(64, Math.max(1, Math.round(v("n")))); const cols = Array.from({ length: n }, () => { const h = rand(360); const [s, l] = { any: [rand(101), rand(101)], vivid: [75 + rand(26), 45 + rand(16)], pastel: [55 + rand(30), 78 + rand(12)], dark: [30 + rand(60), 12 + rand(18)], light: [30 + rand(60), 82 + rand(14)], gray: [0, 8 + rand(85)] }[v("mode")]; const rgb = hslToRgb(h, s, l); return { h, s, l, rgb, hex: hex(rgb) }; });
      return { main: cols[0].hex, sub: `rgb(${cols[0].rgb.join(", ")}) · hsl(${cols[0].h}, ${cols[0].s}%, ${cols[0].l}%)`, html: `<div class="swatches">${cols.map((c) => `<button class="sw" data-copy="${c.hex}" style="background:${c.hex};color:${lum(c.rgb) > 0.18 ? "#111" : "#fff"}" title="Copy ${c.hex}"><b>${c.hex}</b><small>rgb(${c.rgb.join(", ")})</small><small>hsl(${c.h} ${c.s}% ${c.l}%)</small></button>`).join("")}</div>`, copyText: cols.map((c) => c.hex).join("\n"), note: "Click a swatch to copy its HEX code." }; } },
  "random-name-generator": { again: "New names", fields: [N("n", "How many", 10, { min: 1, max: 500, step: 1 }), S("kind", "Kind", "full", [["full", "Full names"], ["first", "First names"], ["last", "Last names"], ["user", "Usernames"], ["email", "Test emails (example.com)"]])],
    calc(v) { const n = Math.min(500, Math.max(1, Math.round(v("n")))); const one = () => { const f = pick(FIRST), l = pick(LAST); return { full: `${f} ${l}`, first: f, last: l, user: `${pick(ADJ)}_${pick(NOUN)}${rand(100)}`, email: `${f}.${l}${rand(100)}@example.com`.toLowerCase() }[v("kind")]; }; const out = Array.from({ length: n }, one);
      return { main: out[0], sub: n > 1 ? `and ${n - 1} more` : "", html: `<ol class="namelist">${out.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`, copyText: out.join("\n"), note: "Made-up combinations for test data and placeholders. Any match with a real person is a coincidence. example.com never delivers mail." }; } },
  "random-picker": { again: "Pick again", fields: [TA("items", "Entries (one per line)", "Ana\nBen\nChen\nDiya\nEmeka\nFreya\nHiro\nLayla", { rows: 7 }), S("mode", "Do", "pick", [["pick", "Pick winners"], ["shuffle", "Shuffle the list"], ["teams", "Split into teams"]]), N("k", "How many winners / teams", 1, { min: 1, step: 1 }), B("dedupe", "Ignore duplicate entries", true)],
    calc(v) { let items = v("items").split("\n").map((s) => s.trim()).filter(Boolean); if (v("dedupe")) items = [...new Set(items)]; if (!items.length) throw new Error("Add at least one entry"); const k = Math.max(1, Math.round(v("k"))), sh = shuffle(items);
      if (v("mode") === "shuffle") return { main: sh[0], sub: `first of ${sh.length} in random order`, html: `<ol class="namelist">${sh.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`, copyText: sh.join("\n") };
      if (v("mode") === "teams") { const t = Math.min(k, items.length), teams = Array.from({ length: t }, () => []); sh.forEach((x, i) => teams[i % t].push(x)); return { main: `${t} teams`, sub: `of about ${Math.floor(items.length / t)}–${Math.ceil(items.length / t)}`, html: `<div class="teams">${teams.map((tm, i) => `<div class="team"><b>Team ${i + 1}</b><ul>${tm.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div>`, copyText: teams.map((tm, i) => `Team ${i + 1}: ${tm.join(", ")}`).join("\n") }; }
      const w = sh.slice(0, Math.min(k, items.length)); return { main: w.length === 1 ? w[0] : w.join(", "), sub: `picked from ${items.length} entr${items.length === 1 ? "y" : "ies"}`, bigText: w.length > 3, copyText: w.join("\n"), note: "Every entry has the same chance. Picks use crypto.getRandomValues." }; } },
  "dice-roller-and-coin-flip": { again: "Roll again", fields: [S("mode", "Roll", "dice", [["dice", "Dice"], ["coin", "Coins"]]), N("n", "How many", 2, { min: 1, max: 100, step: 1 }), S("sides", "Sides", "6", [["4", "d4"], ["6", "d6"], ["8", "d8"], ["10", "d10"], ["12", "d12"], ["20", "d20"], ["100", "d100"]]), N("mod", "Add (modifier)", 0, { step: 1 })],
    show: (v) => (v("mode") === "dice" ? ["mode", "n", "sides", "mod"] : ["mode", "n"]), hideIds: ["sides", "mod"],
    calc(v) { const n = Math.min(100, Math.max(1, Math.round(v("n")))); const PIPS = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
      if (v("mode") === "coin") { const f = Array.from({ length: n }, () => (rand(2) ? "Heads" : "Tails")), hN = f.filter((x) => x === "Heads").length; return { main: n === 1 ? f[0] : `${hN} heads, ${n - hN} tails`, sub: n === 1 ? "coin flip" : `${n} coins`, html: `<div class="dice">${f.map((x) => `<span class="coin ${x === "Heads" ? "h" : "t"}">${x === "Heads" ? "H" : "T"}</span>`).join("")}</div>`, copyText: f.join(", ") }; }
      const sides = +v("sides"), r = Array.from({ length: n }, () => 1 + rand(sides)), sum = r.reduce((a, b) => a + b, 0) + v("mod");
      return { main: String(sum), sub: `${n}d${sides}${v("mod") ? (v("mod") > 0 ? " + " : " − ") + Math.abs(v("mod")) : ""}`, html: `<div class="dice">${r.map((x) => `<span class="die">${sides === 6 ? PIPS[x] : x}</span>`).join("")}</div>`, tiles: [["Rolls", r.join(" + ")], ["Highest", String(Math.max(...r))], ["Lowest", String(Math.min(...r))]], copyText: `${r.join(" + ")}${v("mod") ? ` ${v("mod") > 0 ? "+" : "−"} ${Math.abs(v("mod"))}` : ""} = ${sum}` }; } },
};
