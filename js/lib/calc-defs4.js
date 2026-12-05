// v1.5 calculators and generators (health, study, kitchen, money, science, web/SEO, validators). Same contract as calc-defs.js.
const N = (id, label, value, o = {}) => ({ id, label, type: "number", value, step: "any", ...o });
const M = (id, label, value, o = {}) => ({ id, label, type: "number", value, money: true, ...o });
const P = (id, label, value, o = {}) => ({ id, label, type: "number", value, suffix: "%", step: "any", ...o });
const S = (id, label, value, options, o = {}) => ({ id, label, type: "select", value, options, ...o });
const B = (id, label, value = false) => ({ id, label, type: "checkbox", value });
const T = (id, label, value = "", o = {}) => ({ id, label, type: "text", value, ...o });
const TA = (id, label, value = "", o = {}) => ({ id, label, type: "textarea", value, ...o });
const D = (id, label, value = "today") => ({ id, label, type: "date", value });
const TM = (id, label, value) => ({ id, label, type: "time", value });

const parseDate = (s) => { if (!s) return null; const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
const fmtDay = (d) => d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
const fmtTime = (d) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const r1 = (x, d = 1) => Number(x.toFixed(d));
const half = (x) => Math.round(x * 2) / 2;
const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const human = (sec) => {
  if (!isFinite(sec)) return "—";
  if (sec < 1) return `${Math.round(sec * 1000)} ms`;
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  return [d && `${d} d`, h && `${h} h`, m && `${m} min`, (s || (!d && !h && !m)) && `${s} s`].filter(Boolean).slice(0, 3).join(" ");
};

// ---------- cooking ----------
const INGR = [["water", "Water", 236.6], ["milk", "Milk", 242], ["flour", "Flour (all-purpose / maida)", 125], ["atta", "Whole wheat flour (atta)", 120], ["sugar", "Sugar (granulated)", 200], ["brown", "Brown sugar (packed)", 220], ["icing", "Powdered / icing sugar", 120], ["butter", "Butter", 227], ["oil", "Oil / ghee (melted)", 218], ["honey", "Honey", 340], ["rice", "Rice (uncooked)", 185], ["oats", "Rolled oats", 90], ["cocoa", "Cocoa powder", 85], ["salt", "Salt (table)", 288], ["yogurt", "Yogurt / curd", 245], ["nuts", "Chopped nuts", 120], ["chips", "Chocolate chips", 170], ["besan", "Gram flour (besan)", 92]];
const KUNITS = [["cup", "US cups", "v", 236.588], ["mcup", "Metric cups (250 mL)", "v", 250], ["tbsp", "Tablespoons", "v", 14.787], ["tsp", "Teaspoons", "v", 4.929], ["ml", "Millilitres (mL)", "v", 1], ["l", "Litres (L)", "v", 1000], ["floz", "US fluid ounces", "v", 29.574], ["g", "Grams (g)", "m", 1], ["kg", "Kilograms (kg)", "m", 1000], ["oz", "Ounces (oz)", "m", 28.3495], ["lb", "Pounds (lb)", "m", 453.592]];

// ---------- shoe sizes (Brannock-style from foot length) ----------
const SHOE = { // foot length (in) from size, and back
  us: { m: [(x) => (x + 22) / 3, (L) => 3 * L - 22], w: [(x) => (x + 20.5) / 3, (L) => 3 * L - 20.5] },
  uk: { m: [(x) => (x + 23) / 3, (L) => 3 * L - 23], w: [(x) => (x + 22.5) / 3, (L) => 3 * L - 22.5] },
  eu: { m: [(x) => (x / 1.5 - 1.5) / 2.54, (L) => 1.5 * (L * 2.54 + 1.5)], w: [(x) => (x / 1.5 - 1.5) / 2.54, (L) => 1.5 * (L * 2.54 + 1.5)] },
  cm: { m: [(x) => x / 2.54, (L) => L * 2.54], w: [(x) => x / 2.54, (L) => L * 2.54] },
};

// ---------- moon ----------
const SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
const PHASES = [["New Moon", "🌑"], ["Waxing Crescent", "🌒"], ["First Quarter", "🌓"], ["Waxing Gibbous", "🌔"], ["Full Moon", "🌕"], ["Waning Gibbous", "🌖"], ["Last Quarter", "🌗"], ["Waning Crescent", "🌘"]];

// ---------- validators ----------
const CARDS = [["American Express", /^3[47]/, [15]], ["Diners Club", /^3(0[0-5]|[689])/, [14, 16, 19]], ["JCB", /^35(2[89]|[3-8])/, [16, 17, 18, 19]], ["Visa", /^4/, [13, 16, 19]], ["Mastercard", /^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, [16]], ["RuPay", /^(60|65|81|82|508|353|356)/, [16]], ["Discover", /^(6011|64[4-9]|65)/, [16, 19]], ["UnionPay", /^62/, [16, 17, 18, 19]], ["Maestro", /^(5[06-9]|6)/, [12, 13, 14, 15, 16, 17, 18, 19]]];
const luhn = (d) => { let s = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; } return s % 10 === 0; };
const IBAN_LEN = { AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18, NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SC: 31, SE: 24, SI: 19, SK: 24, SM: 27, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20 };
const mod97 = (s) => { let r = 0; for (const c of s) r = (r * 10 + +c) % 97; return r; };
const isbn10ok = (s) => { let t = 0; for (let i = 0; i < 10; i++) t += (s[i] === "X" ? 10 : +s[i]) * (10 - i); return t % 11 === 0 && !s.slice(0, 9).includes("X"); };
const isbn13check = (s12) => { let t = 0; for (let i = 0; i < 12; i++) t += +s12[i] * (i % 2 ? 3 : 1); return String((10 - (t % 10)) % 10); };
const isbn10check = (s9) => { let t = 0; for (let i = 0; i < 9; i++) t += +s9[i] * (10 - i); const c = (11 - (t % 11)) % 11; return c === 10 ? "X" : String(c); };

// ---------- fractions ----------
function toFraction(x, maxDen) {
  let [h0, h1, k0, k1] = [0, 1, 1, 0], b = x;
  for (let i = 0; i < 64; i++) {
    const a = Math.floor(b), h2 = a * h1 + h0, k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    [h0, h1, k0, k1] = [h1, h2, k1, k2];
    if (Math.abs(x - h1 / k1) < 1e-12 || b === a) break;
    b = 1 / (b - a);
  }
  return [h1, k1];
}
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

export const CALCS5 = {
  // ===== health =====
  "sleep-calculator": { fields: [S("mode", "I want to", "wake", [["wake", "Wake up at a set time"], ["bed", "Go to bed at a set time"], ["now", "Go to bed now"]]), TM("t", "Time", "07:00"), N("fall", "Minutes to fall asleep", 15, { min: 0, max: 120 })],
    calc(v) {
      const [hh, mm] = String(v("t") || "07:00").split(":").map(Number), base = new Date(); base.setSeconds(0, 0);
      if (v("mode") !== "now") base.setHours(hh || 0, mm || 0);
      const fall = v("fall") * 6e4, cyc = 90 * 6e4, rows = [];
      for (const n of [6, 5, 4, 3]) {
        const t = v("mode") === "wake" ? new Date(+base - n * cyc - fall) : new Date(+base + n * cyc + fall);
        rows.push([fmtTime(t), `${n} cycles`, `${n * 1.5} h of sleep`, n >= 5 ? "Best" : n === 4 ? "OK" : "Short"]);
      }
      const wake = v("mode") === "wake";
      return { main: `${rows[0][0]} or ${rows[1][0]}`, sub: wake ? "go to bed at" : "set your alarm for", table: { title: wake ? "Bedtimes" : "Wake-up times", headers: [wake ? "Go to bed" : "Wake up", "Cycles", "Sleep", ""], rows },
        note: "Sleep runs in cycles of about 90 minutes. Waking at the end of a cycle, not in the middle, usually feels easier. Adults need 7 to 9 hours." };
    } },
  "water-intake-calculator": { fields: [N("w", "Body weight", 65, { min: 1 }), S("u", "Weight in", "kg", [["kg", "kg"], ["lb", "lb"]]), N("ex", "Exercise per day (minutes)", 30, { min: 0 }), S("cl", "Weather", "mild", [["mild", "Mild / indoors"], ["hot", "Hot or humid"]]), S("sp", "Special", "none", [["none", "None"], ["preg", "Pregnant"], ["bf", "Breastfeeding"]])],
    calc(v, h) {
      const kg = v("u") === "lb" ? v("w") * 0.453592 : v("w"); if (!(kg > 0)) throw new Error("Enter your weight");
      const ml = kg * 33 + v("ex") * 12 + (v("cl") === "hot" ? 500 : 0) + (v("sp") === "preg" ? 300 : v("sp") === "bf" ? 700 : 0);
      return { main: `${r1(ml / 1000)} litres`, sub: "of water a day", tiles: [["Glasses (250 mL)", String(Math.round(ml / 250))], ["US fluid ounces", h.num(ml / 29.574, 0)], ["Per waking hour", `${Math.round(ml / 16)} mL`]],
        note: "A general guide (about 33 mL per kg plus extra for exercise and heat). Food and other drinks count too. People with heart or kidney conditions should follow their doctor's advice." };
    } },
  "body-fat-calculator": { fields: [S("sex", "Sex", "m", [["m", "Male"], ["f", "Female"]]), S("u", "Units", "cm", [["cm", "Centimetres"], ["in", "Inches"]]), N("h", "Height", 175), N("neck", "Neck (below the larynx)", 38), N("waist", "Waist (at the navel for men, narrowest for women)", 85), N("hip", "Hips (widest, women only)", 95), N("kg", "Weight in kg (optional, for fat mass)", 72)],
    calc(v, h) {
      const k = v("u") === "in" ? 2.54 : 1, H = v("h") * k, nk = v("neck") * k, W = v("waist") * k, hip = v("hip") * k, f = v("sex") === "f";
      if (W - nk <= 0 || (f && W + hip - nk <= 0)) throw new Error("Waist must be bigger than neck");
      const bf = f ? 495 / (1.29579 - 0.35004 * Math.log10(W + hip - nk) + 0.221 * Math.log10(H)) - 450 : 495 / (1.0324 - 0.19077 * Math.log10(W - nk) + 0.15456 * Math.log10(H)) - 450;
      if (!(bf > 0 && bf < 75)) throw new Error("Check the measurements; the result is out of range");
      const cats = f ? [[14, "Essential fat"], [21, "Athletes"], [25, "Fitness"], [32, "Average"], [99, "Obese"]] : [[6, "Essential fat"], [14, "Athletes"], [18, "Fitness"], [25, "Average"], [99, "Obese"]];
      const cat = cats.find(([lim]) => bf < lim)[1], kg = v("kg");
      return { main: h.pct(bf, 1), sub: `body fat · ${cat}`, tiles: kg > 0 ? [["Fat mass", `${r1((kg * bf) / 100)} kg`], ["Lean mass", `${r1(kg - (kg * bf) / 100)} kg`]] : [],
        table: { title: "Categories (American Council on Exercise)", headers: ["Category", f ? "Women" : "Men"], rows: f ? [["Essential fat", "10–13%"], ["Athletes", "14–20%"], ["Fitness", "21–24%"], ["Average", "25–31%"], ["Obese", "32%+"]] : [["Essential fat", "2–5%"], ["Athletes", "6–13%"], ["Fitness", "14–17%"], ["Average", "18–24%"], ["Obese", "25%+"]] },
        note: "U.S. Navy tape-measure method. Usually within 3 to 4% of lab methods. Measure relaxed, with the tape snug but not tight." };
    } },
  "ideal-weight-calculator": { fields: [S("sex", "Sex", "m", [["m", "Male"], ["f", "Female"]]), N("h", "Height", 170), S("u", "Height in", "cm", [["cm", "cm"], ["in", "inches"]])],
    calc(v, h) {
      const cm = v("u") === "in" ? v("h") * 2.54 : v("h"), inch = cm / 2.54, over = Math.max(0, inch - 60), m = v("sex") === "m";
      if (!(cm > 100 && cm < 250)) throw new Error("Enter a height between 100 and 250 cm");
      const f = { Devine: m ? 50 + 2.3 * over : 45.5 + 2.3 * over, Robinson: m ? 52 + 1.9 * over : 49 + 1.7 * over, Miller: m ? 56.2 + 1.41 * over : 53.1 + 1.36 * over, Hamwi: m ? 48 + 2.7 * over : 45.5 + 2.2 * over };
      const lo = 18.5 * (cm / 100) ** 2, hi = 24.9 * (cm / 100) ** 2, avg = Object.values(f).reduce((a, b) => a + b) / 4;
      return { main: `${r1(lo)}–${r1(hi)} kg`, sub: "healthy weight range (BMI 18.5–24.9)", tiles: [["Formula average", `${r1(avg)} kg`], ["In pounds", `${Math.round(lo * 2.20462)}–${Math.round(hi * 2.20462)} lb`]],
        table: { title: "Classic formulas", headers: ["Formula", "Ideal weight"], rows: Object.entries(f).map(([k, x]) => [k, `${r1(x)} kg (${Math.round(x * 2.20462)} lb)`]) },
        note: "Formulas were made for adults of average build. Muscle, frame size and age change what is healthy for you." };
    } },

  // ===== study =====
  "attendance-calculator": { fields: [N("a", "Classes attended", 42, { min: 0 }), N("t", "Classes held so far", 60, { min: 1 }), P("p", "Required attendance", 75)],
    calc(v, h) {
      const a = v("a"), t = v("t"), p = v("p") / 100; if (a > t) throw new Error("Attended can't be more than classes held"); if (!(p > 0 && p < 1)) throw new Error("Required attendance must be between 1 and 99%");
      const cur = (a / t) * 100;
      if (a / t >= p) { const skip = Math.floor(a / p - t + 1e-9); return { main: `You can miss ${skip} class${skip === 1 ? "" : "es"}`, sub: `and stay at ${h.pct(p * 100, 0)} or above`, tiles: [["Attendance now", h.pct(cur, 1)], ["After missing them", h.pct((a / (t + skip)) * 100, 1)]] }; }
      const need = Math.ceil((p * t - a) / (1 - p) - 1e-9);
      return { main: `Attend the next ${need} class${need === 1 ? "" : "es"}`, sub: `in a row to reach ${h.pct(p * 100, 0)}`, tiles: [["Attendance now", h.pct(cur, 1)], ["After attending them", h.pct(((a + need) / (t + need)) * 100, 1)], ["Short by", `${Math.ceil(p * t - a)} classes today`]] };
    } },
  "marks-percentage-calculator": { fields: [TA("rows", "One subject per line: name, marks, out of", "Maths, 88, 100\nScience, 76, 100\nEnglish, 81, 100\nHindi, 69, 80\nComputer, 45, 50", { rows: 6 })],
    calc(v, h) {
      const rows = []; let got = 0, max = 0;
      for (const raw of v("rows").split("\n")) {
        const l = raw.trim(); if (!l) continue;
        const nums = l.match(/-?\d+(?:\.\d+)?/g) || [], name = l.replace(/-?\d+(?:\.\d+)?/g, "").replace(/[,/;:\t|]+/g, " ").trim() || `Subject ${rows.length + 1}`;
        if (nums.length < 2) throw new Error(`Check "${l}": write marks and out of`);
        const g = +nums[nums.length - 2], m = +nums[nums.length - 1]; if (!(m > 0) || g > m || g < 0) throw new Error(`Check "${l}": marks must be between 0 and the maximum`);
        got += g; max += m; rows.push([name, `${g} / ${m}`, h.pct((g / m) * 100, 1)]);
      }
      if (!rows.length) throw new Error("Add at least one subject");
      const pc = (got / max) * 100, grade = pc >= 90 ? "A+" : pc >= 80 ? "A" : pc >= 70 ? "B" : pc >= 60 ? "C" : pc >= 50 ? "D" : pc >= 33 ? "E (pass)" : "Fail";
      return { main: h.pct(pc, 2), sub: `${got} of ${max} marks`, tiles: [["Grade (common scale)", grade], ["Subjects", String(rows.length)], ["CGPA estimate (÷ 9.5)", h.num(pc / 9.5, 2)]], table: { headers: ["Subject", "Marks", "Percent"], rows }, note: "Grade bands vary by board and school. CGPA ÷ 9.5 is the common CBSE conversion." };
    } },

  // ===== kitchen & everyday =====
  "cooking-measurement-converter": { fields: [N("x", "Amount", 1), S("from", "From", "cup", KUNITS.map(([a, b]) => [a, b])), S("to", "To", "g", KUNITS.map(([a, b]) => [a, b])), S("ing", "Ingredient", "flour", INGR.map(([a, b]) => [a, b]))], swap: ["from", "to"],
    calc(v, h) {
      const den = INGR.find((i) => i[0] === v("ing"))[2] / 236.588, U = (id) => KUNITS.find((u) => u[0] === id);
      const grams = (x, u) => (u[2] === "m" ? x * u[3] : x * u[3] * den);
      const g = grams(v("x"), U(v("from"))), out = (u) => (u[2] === "m" ? g / u[3] : g / den / u[3]);
      const t = U(v("to"));
      return { main: `${h.num(out(t), 2)} ${t[1].replace(/ \(.*\)/, "").replace(/^US /, "").toLowerCase()}`, sub: `${h.num(v("x"), 3)} × ${U(v("from"))[1]} of ${INGR.find((i) => i[0] === v("ing"))[1].toLowerCase()} =`, copyText: h.num(out(t), 2),
        table: { headers: ["Unit", "Amount"], rows: KUNITS.map((u) => [u[1], h.num(out(u), 2)]) }, note: "Cup weights are averages for spooned and levelled cups. Weighing with a kitchen scale is always most accurate." };
    } },
  "shoe-size-converter": { fields: [S("sex", "Size type", "m", [["m", "Men's"], ["w", "Women's"]]), S("sys", "Your size is in", "us", [["us", "US"], ["uk", "UK / India"], ["eu", "EU"], ["cm", "Foot length (cm)"]]), N("x", "Size", 9)],
    calc(v) {
      const s = v("sex"), L = SHOE[v("sys")][s][0](v("x")); if (!(L > 6 && L < 14)) throw new Error("That size is outside the adult range");
      const us = half(SHOE.us[s][1](L)), uk = half(SHOE.uk[s][1](L)), eu = half(SHOE.eu[s][1](L)), cm = r1(L * 2.54);
      const other = s === "m" ? half(SHOE.us.w[1](L)) : half(SHOE.us.m[1](L));
      return { main: `US ${us} · UK ${uk} · EU ${eu}`, sub: `${s === "m" ? "men's" : "women's"} sizes for a ${cm} cm foot`, rows: [["US", us], ["UK / India", uk], ["EU", eu], ["Foot length", `${cm} cm (${r1(L, 2)} in)`], ["Mondopoint (mm)", Math.round(L * 25.4)], [s === "m" ? "US women's equivalent" : "US men's equivalent", other]],
        note: "Sizes differ between brands, so use these as a starting point. Measure your foot in the evening, heel to longest toe." };
    } },
  "day-of-the-week-finder": { fields: [D("d", "Date", "today")],
    calc(v) {
      const d = parseDate(v("d")); if (!d || isNaN(d)) throw new Error("Pick a date");
      const y = d.getFullYear(), start = new Date(y, 0, 1), doy = Math.round((d - start) / 864e5) + 1, leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      const today = new Date(); today.setHours(0, 0, 0, 0); const diff = Math.round((d - today) / 864e5);
      const t = new Date(Date.UTC(y, d.getMonth(), d.getDate())); const dn = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dn); const wk = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
      return { main: d.toLocaleDateString(undefined, { weekday: "long" }), sub: fmtDay(d), tiles: [["Day of the year", `${doy} of ${leap ? 366 : 365}`], ["ISO week", String(wk)], ["From today", diff === 0 ? "Today" : diff > 0 ? `In ${diff} days` : `${-diff} days ago`], ["Leap year", leap ? "Yes" : "No"]] };
    } },
  "moon-phase-calculator": { fields: [D("d", "Date", "today")],
    calc(v) {
      const d = parseDate(v("d")); if (!d) throw new Error("Pick a date"); d.setHours(12);
      const days = +d / 864e5, age = (((days - NEW0) % SYN) + SYN) % SYN, frac = age / SYN, illum = (1 - Math.cos(2 * Math.PI * frac)) / 2;
      const idx = Math.floor((frac * 8 + 0.5) % 8), [name, emoji] = PHASES[idx];
      const nextAt = (target) => { let dd = (target - frac) * SYN; if (dd < 0.5) dd += SYN; return new Date(+d + dd * 864e5); };
      return { main: `${emoji} ${name}`, sub: fmtDay(d), tiles: [["Illuminated", `${Math.round(illum * 100)}%`], ["Moon age", `${r1(age)} days`], ["Next full moon", nextAt(0.5).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })], ["Next new moon", nextAt(1).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })]],
        note: "Calculated from the average lunar cycle (29.53 days), so dates can be off by up to a day." };
    } },

  // ===== math & science =====
  "ohms-law-calculator": { fields: [S("find", "Find", "i", [["v", "Voltage (V)"], ["i", "Current (I)"], ["r", "Resistance (R)"], ["p", "Power from V and I"]]), N("V", "Voltage (volts)", 12), N("I", "Current (amps)", 0.5), N("R", "Resistance (ohms)", 24)],
    calc(v, h) {
      let V = v("V"), I = v("I"), R = v("R"); const f = v("find");
      if (f === "v") V = I * R; else if (f === "i") { if (!R) throw new Error("Resistance can't be 0"); I = V / R; } else if (f === "r") { if (!I) throw new Error("Current can't be 0"); R = V / I; } else R = I ? V / I : NaN;
      const P = V * I, unit = { v: "V", i: "A", r: "Ω", p: "W" }[f], val = { v: V, i: I, r: R, p: P }[f];
      return { main: `${h.num(val, 4)} ${unit}`, sub: { v: "voltage", i: "current", r: "resistance", p: "power" }[f], rows: [["Voltage", `${h.num(V, 4)} V`], ["Current", `${h.num(I, 4)} A (${h.num(I * 1000, 2)} mA)`], ["Resistance", `${h.num(R, 4)} Ω`], ["Power", `${h.num(P, 4)} W`]], note: "V = I × R · P = V × I. The field you are finding is ignored." };
    } },
  "area-and-perimeter-calculator": { fields: [S("s", "Shape", "rect", [["sq", "Square (a)"], ["rect", "Rectangle (a × b)"], ["circle", "Circle (radius a)"], ["tri", "Triangle (sides a, b, c)"], ["rtri", "Right triangle (legs a, b)"], ["ell", "Ellipse (semi-axes a, b)"], ["trap", "Trapezoid (parallel a, b; height c)"], ["poly", "Regular polygon (side a, b sides)"]]), N("a", "a", 5), N("b", "b", 3), N("c", "c", 4)],
    calc(v, h) {
      const a = v("a"), b = v("b"), c = v("c"), s = v("s"); let A, Pm, extra = [];
      if (s === "sq") { A = a * a; Pm = 4 * a; extra = [["Diagonal", h.num(a * Math.SQRT2, 4)]]; }
      else if (s === "rect") { A = a * b; Pm = 2 * (a + b); extra = [["Diagonal", h.num(Math.hypot(a, b), 4)]]; }
      else if (s === "circle") { A = Math.PI * a * a; Pm = 2 * Math.PI * a; extra = [["Diameter", h.num(2 * a, 4)]]; }
      else if (s === "tri") { const p = (a + b + c) / 2, q = p * (p - a) * (p - b) * (p - c); if (!(q > 0)) throw new Error("These sides can't make a triangle"); A = Math.sqrt(q); Pm = a + b + c; }
      else if (s === "rtri") { const hy = Math.hypot(a, b); A = (a * b) / 2; Pm = a + b + hy; extra = [["Hypotenuse", h.num(hy, 4)], ["Angles", `${h.num((Math.atan(a / b) * 180) / Math.PI, 2)}° and ${h.num((Math.atan(b / a) * 180) / Math.PI, 2)}°`]]; }
      else if (s === "ell") { A = Math.PI * a * b; const hh = ((a - b) / (a + b)) ** 2; Pm = Math.PI * (a + b) * (1 + (3 * hh) / (10 + Math.sqrt(4 - 3 * hh))); }
      else if (s === "trap") { A = ((a + b) / 2) * c; Pm = NaN; }
      else { const n = Math.round(b); if (n < 3) throw new Error("A polygon needs at least 3 sides (b)"); A = (n * a * a) / (4 * Math.tan(Math.PI / n)); Pm = n * a; extra = [["Interior angle", `${h.num(180 - 360 / n, 2)}°`]]; }
      if (!(A >= 0)) throw new Error("Enter positive lengths");
      return { main: h.num(A, 4), sub: "area (square units)", tiles: [["Perimeter", isFinite(Pm) ? h.num(Pm, 4) : "Needs the slanted sides"], ...extra], note: s === "ell" ? "Ellipse perimeter uses Ramanujan's approximation." : "Use the same unit for every length; area comes out in that unit squared." };
    } },
  "decimal-to-fraction": { fields: [T("x", "Decimal or fraction (e.g. 0.375, 2.75, 3/8)", "0.375"), N("max", "Largest denominator", 1000, { min: 1 })],
    calc(v, h) {
      const s = String(v("x")).trim().replace(/\s+/g, " ");
      let x; const m = /^(-?\d+)\s+(\d+)\/(\d+)$/.exec(s) || /^(-?)(\d+)\/(\d+)$/.exec(s);
      if (m && s.includes("/")) { const whole = m[1] === "-" ? 0 : +m[1] || 0, neg = s.startsWith("-"); x = (Math.abs(whole) + +m[2] / +m[3]) * (neg ? -1 : 1); if (!+m[3]) throw new Error("Denominator can't be 0"); }
      else { x = Number(s.replace(/,/g, "")); if (s === "" || !isFinite(x)) throw new Error("Enter a number like 0.375 or a fraction like 3/8"); }
      const sign = x < 0 ? -1 : 1, [n, d] = toFraction(Math.abs(x), Math.max(1, v("max") | 0)), g = gcd(n, d) || 1, nn = (sign * n) / g, dd = d / g;
      const whole = Math.trunc(nn / dd), rem = Math.abs(nn % dd), exact = Math.abs(nn / dd - x) < 1e-12;
      return { main: dd === 1 ? String(nn) : `${nn}/${dd}`, sub: exact ? "exact" : `closest with denominator ≤ ${v("max")}`, tiles: [["Mixed number", rem && whole ? `${whole} ${rem}/${dd}` : dd === 1 ? String(nn) : `${nn}/${dd}`], ["Decimal", h.num(x, 12)], ["Percent", h.pct(x * 100, 6)], ...(exact ? [] : [["Error", h.num(Math.abs(nn / dd - x), 12)]])] };
    } },
  "download-time-calculator": { fields: [N("size", "File size", 4.5), S("su", "Size unit", "GB", [["MB", "MB"], ["GB", "GB"], ["TB", "TB"], ["MiB", "MiB"], ["GiB", "GiB"]]), N("sp", "Connection speed", 100), S("spu", "Speed unit", "Mbps", [["Kbps", "Kbps"], ["Mbps", "Mbps (megabits/s)"], ["Gbps", "Gbps"], ["MBs", "MB/s (megabytes/s)"]]), P("oh", "Overhead (protocol, Wi-Fi)", 10)],
    calc(v) {
      const B = v("size") * { MB: 1e6, GB: 1e9, TB: 1e12, MiB: 2 ** 20, GiB: 2 ** 30 }[v("su")], bps = v("sp") * { Kbps: 1e3, Mbps: 1e6, Gbps: 1e9, MBs: 8e6 }[v("spu")] * (1 - v("oh") / 100);
      if (!(bps > 0)) throw new Error("Enter a speed above 0"); if (!(B > 0)) throw new Error("Enter a file size");
      const sec = (B * 8) / bps, rows = [[10, "Mbps"], [50, "Mbps"], [100, "Mbps"], [300, "Mbps"], [1, "Gbps"]].map(([x, u]) => [`${x} ${u}`, human((B * 8) / (x * (u === "Gbps" ? 1e9 : 1e6) * (1 - v("oh") / 100)))]);
      return { main: human(sec), sub: `to download ${v("size")} ${v("su")}`, tiles: [["Real speed", `${(bps / 8e6).toFixed(2)} MB/s`]], table: { title: "At other speeds", headers: ["Speed", "Time"], rows } };
    } },

  // ===== money =====
  "rd-calculator": { money: true, fields: [M("m", "Monthly deposit", 5000), P("r", "Interest rate (yearly)", 7), N("n", "Tenure (months)", 36, { min: 1, max: 600, step: 1 })],
    calc(v, h) {
      const n = Math.round(v("n")), q = v("r") / 400; let mat = 0; const rows = [];
      for (let k = 1; k <= n; k++) { mat += v("m") * (1 + q) ** ((n - k + 1) / 3); }
      for (let y = 1; y <= Math.ceil(n / 12); y++) { const mm = Math.min(n, y * 12); let b = 0; for (let k = 1; k <= mm; k++) b += v("m") * (1 + q) ** ((mm - k + 1) / 3); rows.push([y, h.money(v("m") * mm), h.money(b)]); }
      return { main: h.money(mat), sub: "maturity amount", tiles: [["Total deposited", h.money(v("m") * n)], ["Interest earned", h.money(mat - v("m") * n)]], table: { headers: ["Year", "Deposited", "Value"], rows }, note: "Uses quarterly compounding like most Indian banks. Your bank may round slightly differently; TDS is not deducted here." };
    } },
  "credit-card-payoff-calculator": { money: true, fields: [M("b", "Balance owed", 50000), P("apr", "Interest rate (APR, yearly)", 36), M("pay", "Payment each month", 3000)],
    calc(v, h) {
      const i = v("apr") / 1200; let bal = v("b"), m = 0, int = 0; const rows = [];
      if (bal * i >= v("pay")) throw new Error(`Pay more than ${h.money(bal * i)} a month, or the balance never goes down`);
      while (bal > 0.005 && m < 1200) { const it = bal * i, p = Math.min(v("pay"), bal + it); bal = bal + it - p; int += it; m++; if (m <= 360) rows.push([m, h.money(p), h.money(it), h.money(Math.max(0, bal))]); }
      const d = new Date(); d.setMonth(d.getMonth() + m);
      const minPay = (n) => (i ? (v("b") * i) / (1 - (1 + i) ** -n) : v("b") / n);
      return { main: `${m} months`, sub: `debt-free by ${d.toLocaleDateString(undefined, { month: "long", year: "numeric" })}`, tiles: [["Total interest", h.money(int)], ["Total paid", h.money(v("b") + int)], ["To clear in 12 months, pay", h.money(minPay(12))], ["To clear in 24 months, pay", h.money(minPay(24))]], table: { title: "Month by month", headers: ["Month", "Payment", "Interest", "Balance left"], rows }, note: "Assumes no new spending and a fixed rate. Paying more than the minimum saves the most interest." };
    } },
  "gratuity-calculator": { money: true, fields: [M("sal", "Last monthly basic + DA", 50000), N("y", "Years of service", 7, { min: 0, step: 1 }), N("mo", "Extra months", 7, { min: 0, max: 11, step: 1 }), S("act", "Employer covered by the Gratuity Act?", "yes", [["yes", "Yes (10+ employees)"], ["no", "No"]])],
    calc(v, h) {
      const yrs = v("act") === "yes" ? v("y") + (v("mo") >= 6 ? 1 : 0) : v("y"), div = v("act") === "yes" ? 26 : 30, g = (15 / div) * v("sal") * yrs;
      return { main: h.money(g), sub: `for ${yrs} counted years`, tiles: [["Formula", `15 ÷ ${div} × salary × years`], ["Tax-free limit", h.money(2000000)], ["Taxable part", h.money(Math.max(0, g - 2000000))]], warn: v("y") < 5 ? "Gratuity is usually paid only after 5 years of continuous service (except on death or disability)." : undefined,
        note: "Under India's Payment of Gratuity Act, a final part-year of 6 months or more counts as a full year. Government employees and fixed-term rules can differ." };
    } },

  // ===== web, SEO & social =====
  "meta-tag-generator": { fields: [T("title", "Page title", "LocalKit: 600 private browser tools"), TA("desc", "Description", "Free tools for PDF, images, data and more. Everything runs on your device; nothing is uploaded.", { rows: 3 }), T("url", "Page URL", "https://example.com/"), T("img", "Share image URL (1200×630)", "https://example.com/og.png"), T("site", "Site name", "Example"), T("tw", "X / Twitter handle", "@example"), { id: "color", label: "Theme color", type: "color", value: "#4d7cff" }, B("noindex", "Hide from search engines (noindex)")],
    calc(v) {
      const e = xmlEsc, t = v("title").trim(), d = v("desc").trim().replace(/\s+/g, " "), L = [];
      L.push(`<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, `<title>${e(t)}</title>`, `<meta name="description" content="${e(d)}">`);
      if (v("noindex")) L.push(`<meta name="robots" content="noindex, nofollow">`);
      if (v("url")) L.push(`<link rel="canonical" href="${e(v("url"))}">`);
      L.push(`<meta name="theme-color" content="${e(v("color"))}">`, "", "<!-- Open Graph (Facebook, LinkedIn, WhatsApp) -->", `<meta property="og:type" content="website">`, `<meta property="og:title" content="${e(t)}">`, `<meta property="og:description" content="${e(d)}">`);
      if (v("url")) L.push(`<meta property="og:url" content="${e(v("url"))}">`);
      if (v("img")) L.push(`<meta property="og:image" content="${e(v("img"))}">`);
      if (v("site")) L.push(`<meta property="og:site_name" content="${e(v("site"))}">`);
      L.push("", "<!-- X / Twitter -->", `<meta name="twitter:card" content="${v("img") ? "summary_large_image" : "summary"}">`, `<meta name="twitter:title" content="${e(t)}">`, `<meta name="twitter:description" content="${e(d)}">`);
      if (v("img")) L.push(`<meta name="twitter:image" content="${e(v("img"))}">`);
      if (v("tw")) L.push(`<meta name="twitter:site" content="${e(v("tw").startsWith("@") ? v("tw") : "@" + v("tw"))}">`);
      const warn = [t.length > 60 && `Title is ${t.length} characters; search results show about 60.`, d.length > 160 && `Description is ${d.length} characters; about 155–160 show.`, !t && "Add a title."].filter(Boolean).join(" ");
      return { tiles: [["Title length", `${t.length} / 60`], ["Description length", `${d.length} / 160`]], warn: warn || undefined, code: { label: "Paste inside <head>", text: L.join("\n"), name: "meta-tags.html" } };
    } },
  "robots-txt-generator": { fields: [S("def", "All crawlers", "allow", [["allow", "Allow everything"], ["block", "Block everything"]]), TA("dis", "Paths to block (one per line)", "/admin/\n/private/\n/search", { rows: 4 }), TA("allow", "Paths to always allow (one per line)", ""), B("ai", "Block AI training crawlers (GPTBot, ClaudeBot, Google-Extended…)"), N("delay", "Crawl delay in seconds (0 = none)", 0, { min: 0 }), T("sm", "Sitemap URL", "https://example.com/sitemap.xml")],
    calc(v) {
      const ln = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean).map((p) => (p.startsWith("/") || p.startsWith("*") ? p : "/" + p));
      const L = ["User-agent: *"];
      if (v("def") === "block") L.push("Disallow: /"); else { const d = ln(v("dis")); L.push(...(d.length ? d.map((p) => "Disallow: " + p) : ["Disallow:"])); }
      L.push(...ln(v("allow")).map((p) => "Allow: " + p));
      if (v("delay") > 0) L.push(`Crawl-delay: ${v("delay")}`);
      if (v("ai")) for (const b of ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "anthropic-ai", "Google-Extended", "CCBot", "PerplexityBot", "Bytespider", "Applebot-Extended", "Meta-ExternalAgent"]) L.push("", `User-agent: ${b}`, "Disallow: /");
      if (v("sm").trim()) L.push("", `Sitemap: ${v("sm").trim()}`);
      return { code: { label: "robots.txt (put it at your site's root)", text: L.join("\n") + "\n", name: "robots.txt" }, note: "robots.txt is a polite request; well-behaved crawlers follow it, but it does not hide pages. Google ignores Crawl-delay." };
    } },
  "whatsapp-link-generator": { fields: [T("ph", "Phone number with country code", "+91 98765 43210"), TA("msg", "Message (optional)", "Hi! I found you on your website and have a question.", { rows: 3 })],
    calc(v) {
      const digits = v("ph").replace(/\D/g, "").replace(/^00/, ""); if (digits && (digits.length < 8 || digits.length > 15)) throw new Error("Enter the full number with country code, e.g. +44 7700 900123");
      const link = `https://wa.me/${digits}${v("msg").trim() ? "?text=" + encodeURIComponent(v("msg").trim()) : ""}`;
      return { main: link, bigText: true, sub: digits ? "opens a chat with this number" : "no number: lets the user pick a contact", code: { label: "Button HTML", text: `<a href="${xmlEsc(link)}" target="_blank" rel="noopener">Chat on WhatsApp</a>`, name: "whatsapp-button.html" }, note: "Works on phones and WhatsApp Web. Leave out spaces, dashes and the leading 0 of local numbers." };
    } },

  // ===== validators =====
  "card-number-validator-luhn": { fields: [T("n", "Card number", "4111 1111 1111 1111", { placeholder: "Card number" })],
    calc(v) {
      const d = v("n").replace(/[\s-]/g, ""); if (!/^\d{8,19}$/.test(d)) throw new Error("Enter 8 to 19 digits");
      const ok = luhn(d), brand = CARDS.find(([, rx]) => rx.test(d)), lenOk = brand ? brand[2].includes(d.length) : true;
      return { main: ok && lenOk ? "✓ Valid number format" : "✗ Not a valid number", sub: brand ? brand[0] : "Unknown network", rows: [["Luhn checksum", ok ? "Passes" : "Fails"], ["Length", `${d.length} digits${brand && !lenOk ? ` (${brand[0]} uses ${brand[2].join(" or ")})` : ""}`], ["Network (from first digits)", brand ? brand[0] : "Unknown"], ["Formatted", d.replace(/(\d{4})(?=\d)/g, "$1 ")]],
        note: "Checks only the math in the number; it can't tell if a card is real, active or yours. Nothing you type leaves this page. Use test numbers when you can." };
    } },
  "iban-validator": { fields: [T("n", "IBAN", "GB82 WEST 1234 5698 7654 32")],
    calc(v) {
      const s = v("n").replace(/[\s-]/g, "").toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(s)) throw new Error("An IBAN starts with 2 letters and 2 digits, e.g. DE89 3704 0044 0532 0130 00");
      const cc = s.slice(0, 2), len = IBAN_LEN[cc], num = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55)), ok = mod97(num) === 1, lenOk = !len || s.length === len;
      let region = cc; try { region = new Intl.DisplayNames(undefined, { type: "region" }).of(cc); } catch {}
      return { main: ok && lenOk ? "✓ Valid IBAN" : "✗ Invalid IBAN", sub: region, rows: [["Checksum (mod 97)", ok ? "Passes" : "Fails"], ["Length", len ? `${s.length} (${cc} needs ${len})` : `${s.length} (country length not in list)`], ["Check digits", s.slice(2, 4)], ["Bank & account part", s.slice(4)], ["Print format", s.replace(/(.{4})/g, "$1 ").trim()]], copyText: s.replace(/(.{4})/g, "$1 ").trim(),
        note: "Confirms the IBAN is well formed; only your bank can confirm the account exists." };
    } },
  "isbn-validator-and-converter": { fields: [T("n", "ISBN-10 or ISBN-13", "978-0-306-40615-7")],
    calc(v) {
      const s = v("n").replace(/[\s-]/g, "").toUpperCase();
      if (/^\d{9}[\dX]$/.test(s)) { const ok = isbn10ok(s), i13 = "978" + s.slice(0, 9) + isbn13check("978" + s.slice(0, 9)); return { main: ok ? "✓ Valid ISBN-10" : "✗ Invalid ISBN-10", sub: ok ? `ISBN-13: ${i13}` : `check digit should be ${isbn10check(s.slice(0, 9))}`, rows: [["ISBN-10", s], ["ISBN-13", i13], ["Check digit", `${s[9]} (expected ${isbn10check(s.slice(0, 9))})`]], copyText: i13 }; }
      if (/^\d{13}$/.test(s)) { const exp = isbn13check(s.slice(0, 12)), ok = exp === s[12] && /^97[89]/.test(s), i10 = s.startsWith("978") ? s.slice(3, 12) + isbn10check(s.slice(3, 12)) : "None (979 prefix)"; return { main: ok ? "✓ Valid ISBN-13" : "✗ Invalid ISBN-13", sub: ok ? `ISBN-10: ${i10}` : !/^97[89]/.test(s) ? "ISBN-13 starts with 978 or 979" : `check digit should be ${exp}`, rows: [["ISBN-13", s], ["ISBN-10", i10], ["Prefix", s.slice(0, 3)], ["Check digit", `${s[12]} (expected ${exp})`]], copyText: String(i10) }; }
      throw new Error("Enter 10 or 13 digits (ISBN-10 may end in X)");
    } },
};
