// More calculators (v1.3): FD, PPF, retirement, GPA/CGPA, pregnancy due date. Same contract as calc-defs.js.
const N = (id, label, value, o = {}) => ({ id, label, type: "number", value, ...o });
const M = (id, label, value, o = {}) => ({ id, label, type: "number", value, money: true, ...o });
const P = (id, label, value, o = {}) => ({ id, label, type: "number", value, suffix: "%", step: "any", ...o });
const S = (id, label, value, options, o = {}) => ({ id, label, type: "select", value, options, ...o });
const TA = (id, label, value = "", o = {}) => ({ id, label, type: "textarea", value, ...o });
const D = (id, label, value = "today") => ({ id, label, type: "date", value });

const parseDate = (s) => { if (!s) return null; const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (d) => d.toLocaleDateString(undefined, { weekday: "short", year: "numeric", month: "long", day: "numeric" });

const GRADES10 = { O: 10, "A+": 9, A: 8, "B+": 7, B: 6, C: 5, P: 4, F: 0 };
const GRADES4 = { "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, F: 0 };

export const CALCS4 = {
  "fd-calculator": { money: true, fields: [M("p", "Deposit amount", 100000), P("r", "Interest rate (yearly)", 7), N("t", "Tenure", 5, { step: "any" }), S("u", "Tenure in", "years", [["years", "Years"], ["months", "Months"], ["days", "Days"]]), S("c", "Compounding", "4", [["4", "Quarterly (most banks)"], ["12", "Monthly"], ["2", "Half-yearly"], ["1", "Yearly"], ["0", "Simple interest (payout)"]]), P("tds", "Tax on interest (optional)", 0)],
    calc(v, h) {
      const yrs = v("t") / (v("u") === "months" ? 12 : v("u") === "days" ? 365 : 1), n = +v("c"), r = v("r") / 100;
      const amt = n ? v("p") * (1 + r / n) ** (n * yrs) : v("p") * (1 + r * yrs), int = amt - v("p"), tax = (int * v("tds")) / 100;
      const rows = []; for (let y = 1; y <= Math.min(30, Math.ceil(yrs)); y++) { const t = Math.min(y, yrs); rows.push([y, h.money(n ? v("p") * (1 + r / n) ** (n * t) : v("p") * (1 + r * t))]); }
      return { main: h.money(amt - tax), sub: "maturity amount" + (tax ? " after tax" : ""), tiles: [["Interest earned", h.money(int)], ["Effective yearly yield", h.pct(n ? ((1 + r / n) ** n - 1) * 100 : r * 100, 2)], ...(tax ? [["Tax on interest", h.money(tax)]] : [])], table: { headers: ["Year", "Value"], rows }, note: "Banks may round or compound slightly differently. Check your bank's exact terms." };
    } },
  "ppf-calculator": { money: true, fields: [M("y", "Deposit each year", 150000, { max: 150000 }), P("r", "Interest rate (yearly)", 7.1), N("n", "Years", 15, { min: 15, max: 50 })],
    calc(v, h) {
      const r = v("r") / 100, years = Math.max(15, v("n") | 0), dep = Math.min(150000, Math.max(0, v("y")));
      let bal = 0; const rows = [];
      for (let k = 1; k <= years; k++) { bal = (bal + dep) * (1 + r); rows.push([k, h.money(dep * k), h.money(bal)]); }
      return { main: h.money(bal), sub: `after ${years} years`, tiles: [["Total deposited", h.money(dep * years)], ["Interest earned", h.money(bal - dep * years)]], table: { headers: ["Year", "Deposited", "Balance"], rows },
        note: "Assumes you deposit before 5 April each year and the rate stays the same. The government sets the PPF rate every quarter (7.1% for several years), so check the current rate. Yearly limit ₹1.5 lakh; lock-in 15 years, extendable in 5-year blocks." + (v("y") > 150000 ? " Your amount was capped at ₹1.5 lakh." : "") };
    } },
  "retirement-calculator": { money: true, fields: [N("age", "Your age now", 30), N("ret", "Retire at age", 60), N("life", "Plan until age", 85), M("exp", "Monthly expenses today", 40000), P("inf", "Inflation", 6), M("saved", "Already saved", 200000), P("pre", "Return before retirement", 11), P("post", "Return after retirement", 7)],
    calc(v, h) {
      const n = v("ret") - v("age"), m = v("life") - v("ret");
      if (n <= 0) throw new Error("Retirement age must be after your current age");
      if (m <= 0) throw new Error("Plan-until age must be after retirement age");
      const expAtRet = v("exp") * (1 + v("inf") / 100) ** n;
      const real = (1 + v("post") / 100) / (1 + v("inf") / 100) - 1, rm = (1 + real) ** (1 / 12) - 1, months = m * 12;
      const corpus = rm ? expAtRet * (1 - (1 + rm) ** -months) / rm * (1 + rm) : expAtRet * months;
      const i = (1 + v("pre") / 100) ** (1 / 12) - 1, N_ = n * 12, fvSaved = v("saved") * (1 + i) ** N_, gap = Math.max(0, corpus - fvSaved);
      const sip = gap ? (i ? (gap * i) / (((1 + i) ** N_ - 1) * (1 + i)) : gap / N_) : 0;
      return { main: h.money(sip), sub: "to invest every month from now", tiles: [["Money needed at retirement", h.money(corpus)], ["Monthly expenses then", h.money(expAtRet)], ["Your savings will grow to", h.money(fvSaved)], ["Years to retirement", String(n)]],
        note: "The corpus pays inflation-rising expenses until the plan-until age. Returns are assumptions, not guarantees." };
    } },
  "gpa-and-cgpa-calculator": { fields: [S("scale", "Grading scale", "10", [["10", "10-point (India: O, A+, A… or numbers)"], ["4", "4-point (US: A, A-, B+…)"]]), TA("rows", "One subject per line: grade or points, credits (add a line with --- between semesters)", "A+, 4\nA, 3\nO, 4\nB+, 3\n---\nA, 4\nA+, 4\nB, 3")],
    calc(v, h) {
      const tbl = v("scale") === "4" ? GRADES4 : GRADES10, max = +v("scale");
      const sems = [[]];
      for (const raw of v("rows").split("\n")) {
        const l = raw.trim(); if (!l) continue;
        if (/^-{3,}$/.test(l)) { sems.push([]); continue; }
        const p = l.split(/\s*[,;\t]\s*|\s+/).filter(Boolean), credits = +p[p.length - 1], g = p.length > 2 ? p[p.length - 2] : p[0];
        const pts = g.toUpperCase() in tbl ? tbl[g.toUpperCase()] : +g;
        if (!isFinite(pts) || !(credits > 0) || pts > max) throw new Error(`Check "${l}": write a grade or points, then credits`);
        sems[sems.length - 1].push([pts, credits]);
      }
      const done = sems.filter((s) => s.length); if (!done.length) throw new Error("Add at least one subject");
      const gpa = (s) => s.reduce((a, [p, c]) => a + p * c, 0) / s.reduce((a, [, c]) => a + c, 0);
      const all = done.flat(), cg = gpa(all);
      return { main: h.num(cg, 2), sub: done.length > 1 ? `CGPA over ${done.length} semesters` : "GPA", tiles: [["Total credits", String(all.reduce((a, [, c]) => a + c, 0))], ...(max === 10 ? [["Percentage (× 9.5)", h.pct(cg * 9.5, 1)]] : [["Percentage (approx.)", h.pct((cg / 4) * 100, 1)]])],
        table: { headers: ["Semester", "Subjects", "Credits", "GPA"], rows: done.map((s, k) => [k + 1, s.length, s.reduce((a, [, c]) => a + c, 0), h.num(gpa(s), 2)]) },
        note: max === 10 ? "CGPA × 9.5 is the common CBSE/AICTE conversion. Your university may use a different formula." : "4-point percentage is only a rough guide." };
    } },
  "pregnancy-due-date-calculator": { fields: [S("by", "Calculate from", "lmp", [["lmp", "First day of last period"], ["conc", "Conception date"]]), D("d", "Date", "-60"), N("cycle", "Usual cycle length (days)", 28, { min: 20, max: 45 })],
    calc(v, h) {
      const d = parseDate(v("d")); if (!d) throw new Error("Pick a date");
      const lmp = v("by") === "conc" ? addDays(d, -14) : addDays(d, (v("cycle") || 28) - 28);
      const due = addDays(lmp, 280), today = new Date(); today.setHours(0, 0, 0, 0);
      const days = Math.round((today - lmp) / 864e5), w = Math.floor(days / 7), dd = days % 7;
      const tri = days < 0 ? "—" : w < 13 ? "First trimester" : w < 27 ? "Second trimester" : "Third trimester";
      return { main: fmt(due), sub: "estimated due date", tiles: [["Pregnant for", days >= 0 && days <= 300 ? `${w} weeks ${dd} days` : "—"], ["Stage", tri], ["Days to go", String(Math.max(0, Math.round((due - today) / 864e5)))]],
        table: { headers: ["Milestone", "Date"], rows: [["Conception (approx.)", fmt(addDays(lmp, 14))], ["End of first trimester (week 13)", fmt(addDays(lmp, 91))], ["End of second trimester (week 27)", fmt(addDays(lmp, 189))], ["Full term (week 37)", fmt(addDays(lmp, 259))], ["Due date (week 40)", fmt(due)]] },
        note: "An estimate (Naegele's rule). Only about 1 in 20 babies arrive on the due date. Your doctor's scan date is more accurate." };
    } },
};
