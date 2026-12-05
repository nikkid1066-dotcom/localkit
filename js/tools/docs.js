// Business documents: invoice, receipt, quote, bill, expense report, packing slip, timesheet invoice,
// purchase order, proforma invoice, credit note. One editor, a live paper preview, a real PDF (pdf-lib)
// and Print for full-Unicode output. Your business details and logo are remembered across all of them.
import { html, esc, download, toast, store } from "../ui.js";
import { pdfLib, winAnsi, PAPER } from "../lib/pdf-core.js";
import { defaultCurrency } from "./calc.js";

const PRICE = [{ k: "desc", l: "Description", t: "text", w: 5 }, { k: "qty", l: "Qty", t: "num", w: 1 }, { k: "price", l: "Unit price", t: "money", w: 1.6 }];
const SKUPRICE = [{ k: "sku", l: "SKU", t: "text", w: 1.4 }, ...PRICE];
const HOURS = [{ k: "date", l: "Date", t: "date", w: 1.6 }, { k: "desc", l: "Work done", t: "text", w: 4.4 }, { k: "qty", l: "Hours", t: "num", w: 1 }, { k: "price", l: "Rate", t: "money", w: 1.4 }];
const EXPENSE = [{ k: "date", l: "Date", t: "date", w: 1.6 }, { k: "cat", l: "Category", t: "text", w: 1.8 }, { k: "desc", l: "Description", t: "text", w: 4 }, { k: "amt", l: "Amount", t: "money", w: 1.6 }];
const PACKING = [{ k: "sku", l: "SKU", t: "text", w: 1.6 }, { k: "desc", l: "Item", t: "text", w: 5 }, { k: "ord", l: "Ordered", t: "num", w: 1.1 }, { k: "qty", l: "Shipped", t: "num", w: 1.1 }];

const D = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const SAMPLE_ITEMS = [{ desc: "Website design: home page and 4 inner pages", qty: 1, price: 1200 }, { desc: "Logo refresh (3 concepts, 2 revisions)", qty: 1, price: 450 }, { desc: "Hosting setup and launch support", qty: 3, price: 60 }];
const DOCS = {
  "invoice-generator": { title: "Invoice", prefix: "INV-", to: "Bill to", dates: [["date", "Invoice date", 0], ["due", "Due date", 14]], cols: PRICE, tax: 1, disc: 1, ship: 1, paid: 1, pay: 1, notes: "Thank you for your business!", terms: "Payment is due within 14 days. Please include the invoice number with your payment." },
  "receipt-generator": { title: "Receipt", prefix: "RCT-", to: "Received from", dates: [["date", "Date paid", 0]], cols: PRICE, tax: 1, disc: 1, method: 1, stamp: "PAID", fullPaid: 1, notes: "Thank you! This receipt confirms your payment in full.", items: [{ desc: "Annual membership", qty: 1, price: 120 }, { desc: "Workshop: Intro to pottery", qty: 2, price: 35 }] },
  "quote-estimate-generator": { title: "Quote", titles: ["Quote", "Estimate"], prefix: "Q-", to: "Prepared for", dates: [["date", "Date", 0], ["due", "Valid until", 30]], cols: PRICE, tax: 1, disc: 1, ship: 1, accept: 1, notes: "Prices include all materials listed. Timeline: about 3 weeks from approval.", terms: "This quote is valid until the date above. A 30% deposit confirms the booking." },
  "simple-bill-generator": { title: "Bill", prefix: "B-", to: "Customer", dates: [["date", "Date", 0]], cols: PRICE, tax: 1, simple: 1, taxRate: 0, notes: "Thank you, visit again!", items: [{ desc: "Masala chai", qty: 2, price: 30 }, { desc: "Paneer sandwich", qty: 1, price: 120 }, { desc: "Chocolate brownie", qty: 1, price: 90 }] },
  "expense-report": { title: "Expense report", prefix: "EXP-", employee: 1, dates: [["date", "Submitted", 0]], cols: EXPENSE, advance: 1, notes: "Receipts attached for every item over 25.", items: [{ date: D(-9), cat: "Travel", desc: "Train to client site, return", amt: 64.5 }, { date: D(-9), cat: "Meals", desc: "Lunch with client team (3 people)", amt: 78.2 }, { date: D(-6), cat: "Lodging", desc: "Hotel, 1 night", amt: 129 }, { date: D(-5), cat: "Supplies", desc: "Printing of workshop handouts", amt: 22.4 }] },
  "packing-slip": { title: "Packing slip", prefix: "PS-", to: "Ship to", dates: [["date", "Ship date", 0]], cols: PACKING, extra: [["order", "Order number", "SO-10452"], ["carrier", "Carrier", "DHL Express"], ["track", "Tracking number", "1Z 999 AA1 01 2345 6784"]], noMoney: 1, notes: "Please check the contents and contact us within 7 days if anything is missing or damaged.", items: [{ sku: "LMP-01", desc: "Desk lamp, matte black", ord: 2, qty: 2 }, { sku: "NBK-A5", desc: "Notebook A5, dotted", ord: 10, qty: 10 }, { sku: "MUG-12", desc: "Coffee mug 12 oz", ord: 4, qty: 3 }] },
  "timesheet-to-invoice": { title: "Invoice", prefix: "INV-", to: "Bill to", dates: [["date", "Invoice date", 0], ["due", "Due date", 14]], cols: HOURS, tax: 1, disc: 1, paid: 1, pay: 1, paste: 1, notes: "Hours are rounded to the nearest quarter hour.", terms: "Payment is due within 14 days.", items: [{ date: D(-12), desc: "Discovery call and requirements", qty: 1.5, price: 85 }, { date: D(-11), desc: "Wireframes for checkout flow", qty: 4, price: 85 }, { date: D(-8), desc: "UI design, 6 screens", qty: 7.25, price: 85 }, { date: D(-4), desc: "Revisions after review", qty: 2.5, price: 85 }] },
  "purchase-order-generator": { title: "Purchase order", prefix: "PO-", from: "Buyer", to: "Vendor", shipTo: 1, dates: [["date", "PO date", 0], ["due", "Deliver by", 21]], cols: SKUPRICE, tax: 1, ship: 1, authorize: 1, terms: "Please quote the PO number on all invoices and delivery notes. Partial deliveries need approval.", items: [{ sku: "PAP-A4-80", desc: "Copy paper A4 80 gsm, box of 5 reams", qty: 10, price: 24.9 }, { sku: "TNR-58A", desc: "Toner cartridge 58A, black", qty: 4, price: 89 }, { sku: "PEN-BLU-50", desc: "Ballpoint pens, blue, pack of 50", qty: 2, price: 11.5 }] },
  "proforma-invoice": { title: "Proforma invoice", prefix: "PF-", to: "Buyer", dates: [["date", "Date", 0], ["due", "Valid until", 30]], cols: PRICE, tax: 1, disc: 1, ship: 1, pay: 1, extra: [["incoterms", "Incoterms", "FOB Lisbon"], ["origin", "Country of origin", "Portugal"], ["hs", "HS code (optional)", "4820.10"]], notes: "This proforma invoice is a quotation and is not a demand for payment or a tax invoice.", items: [{ desc: "Handmade notebooks, A5, cork cover", qty: 200, price: 6.4 }, { desc: "Gift boxes, kraft", qty: 200, price: 0.9 }] },
  "credit-note": { title: "Credit note", prefix: "CN-", to: "Credit to", dates: [["date", "Date", 0]], cols: PRICE, tax: 1, extra: [["ref", "Original invoice no.", "INV-0007"], ["reason", "Reason", "Returned item, damaged in transit"]], credit: 1, notes: "This amount has been credited to your account and will be refunded to the original payment method.", items: [{ desc: "Ceramic vase, large (returned)", qty: 1, price: 85 }] },
};
export const IMPLEMENTED = Object.keys(DOCS);

const SAMPLE_FROM = { name: "Northwind Studio", addr: "12 Harbour Street\nLisbon 1100-001\nPortugal", email: "hello@northwind.example", phone: "+351 21 000 0000", taxid: "PT 123 456 789", web: "northwind.example" };
const SAMPLE_TO = { name: "Ana Costa, Corner Books", addr: "48 Rua Augusta\nLisbon 1100-053\nPortugal", email: "ana@cornerbooks.example" };
const SAMPLE_EMP = { name: "Diya Patel", dept: "Client Services", manager: "Ben Okafor", period: "" };

const num = (x) => { const n = parseFloat(String(x ?? "").replace(/[\s,]/g, "")); return isFinite(n) ? n : 0; };
const fmtDate = (s) => { if (!s) return ""; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); };
const nextNumber = (s) => s.replace(/(\d+)(?!.*\d)/, (d) => String(+d + 1).padStart(d.length, "0")) || s + "-2";

function defaults(id) {
  const C = DOCS[id];
  return {
    title: C.title, number: C.prefix + "0001", ccy: defaultCurrency(), paper: /^en-(US|CA)|es-MX/.test(navigator.language) ? "Letter" : "A4", accent: "#2f5bd3",
    dates: Object.fromEntries((C.dates || []).map(([k, , off]) => [k, D(off)])),
    extra: Object.fromEntries((C.extra || []).map(([k, , v]) => [k, v])),
    to: { ...SAMPLE_TO }, ship: { name: "Northwind Studio, Warehouse", addr: "Unit 4, Parque Industrial\n2660-000 Loures, Portugal" }, emp: { ...SAMPLE_EMP, period: `${fmtDate(D(-10))} – ${fmtDate(D(-3))}` },
    items: JSON.parse(JSON.stringify(C.items || SAMPLE_ITEMS)),
    taxLabel: "Tax", taxRate: C.taxRate ?? (C.tax ? 10 : 0), discType: "pct", disc: 0, shipping: 0, paidAmt: 0, method: "Card", advance: 100,
    notes: C.notes || "", terms: C.terms || "", payInfo: C.pay ? "Bank transfer to Northwind Studio\nIBAN: PT50 0000 0000 0000 0000 0000 0\nReference: the invoice number" : "",
  };
}

function totals(C, s) {
  if (C.noMoney) return null;
  const line = (it) => (C.cols === EXPENSE ? num(it.amt) : num(it.qty) * num(it.price));
  const sub = s.items.reduce((a, it) => a + line(it), 0);
  const disc = C.disc ? (s.discType === "pct" ? (sub * num(s.disc)) / 100 : num(s.disc)) : 0;
  const taxable = Math.max(0, sub - disc), tax = C.tax ? (taxable * num(s.taxRate)) / 100 : 0;
  const ship = C.ship || C.paid ? num(s.shipping) : 0;
  const total = taxable + tax + (C.ship ? ship : 0);
  const paid = C.fullPaid ? total : C.paid ? num(s.paidAmt) : 0;
  const adv = C.advance ? num(s.advance) : 0;
  return { line, sub, disc, tax, ship: C.ship ? ship : 0, total, paid, due: C.advance ? total - adv : total - paid, adv };
}

export default function mount(root, { tool }) {
  const C = DOCS[tool.id], key = "doc:" + tool.id;
  let s = { ...defaults(tool.id), ...store.get(key, {}) };
  let from = store.get("doc:from", null) || { ...SAMPLE_FROM }, logo = store.get("doc:logo", null);
  const el = html(`<div class="docw"><div class="doc-ed"></div><div class="doc-side"><div class="bar doc-actions"><button class="btn primary" id="pdf">Download PDF</button><button class="btn" id="print">Print / Save as PDF</button><button class="btn ghost" id="next" title="Keep your details and start the next number">Next ${esc(C.title.toLowerCase())}</button></div><p class="status" id="st" role="status"></p><div class="doc-paperwrap"><div class="doc-paper" id="out"></div></div></div></div>`);
  root.appendChild(el);
  const $ = (q) => el.querySelector(q), ed = $(".doc-ed");
  const money = (x, forPdf = false) => { let f; try { f = new Intl.NumberFormat(undefined, { style: "currency", currency: s.ccy }); } catch { f = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }); } let out = f.format(x); if (forPdf && /[^\x20-\x7e -ÿ€£¥  ]/.test(out)) out = new Intl.NumberFormat(undefined, { style: "currency", currency: s.ccy, currencyDisplay: "code" }).format(x); return out; };

  // ----- editor -----
  const inp = (path, label, val, o = {}) => `<label class="fld${o.wide ? " wide" : ""}"><span>${esc(label)}</span>${o.ta ? `<textarea data-p="${path}" rows="${o.rows || 3}">${esc(val ?? "")}</textarea>` : `<input data-p="${path}" type="${o.type || "text"}" value="${esc(val ?? "")}" ${o.type === "number" ? 'step="any"' : ""}>`}</label>`;
  const party = (path, label, obj, extra = "") => `<fieldset class="doc-sec"><legend>${esc(label)}</legend><div class="ctrls">${inp(path + ".name", "Name", obj.name)}${inp(path + ".email", "Email", obj.email)}${extra}${inp(path + ".addr", "Address", obj.addr, { ta: 1, wide: 1 })}</div></fieldset>`;
  function buildEditor() {
    const ccys = [...new Set([s.ccy, "USD", "EUR", "GBP", "INR", "CAD", "AUD", "JPY", "CNY", "SGD", "AED", "ZAR", "NGN", "KES", "BRL", "MXN", "CHF", "SEK", "NZD", "PHP", "PKR", "BDT", "MYR", "IDR", "TRY", "PLN"])];
    ed.innerHTML = `
      <fieldset class="doc-sec"><legend>Document</legend><div class="ctrls">
        ${C.titles ? `<label class="fld"><span>Title</span><select data-p="title">${C.titles.map((t) => `<option ${t === s.title ? "selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}
        ${inp("number", "Number", s.number)}
        ${(C.dates || []).map(([k, l]) => inp("dates." + k, l, s.dates[k], { type: "date" })).join("")}
        ${(C.extra || []).map(([k, l]) => inp("extra." + k, l, s.extra[k])).join("")}
        ${C.noMoney ? "" : `<label class="fld"><span>Currency</span><select data-p="ccy">${ccys.map((c) => `<option ${c === s.ccy ? "selected" : ""}>${c}</option>`).join("")}</select></label>`}
        <label class="fld"><span>Paper</span><select data-p="paper">${["A4", "Letter"].map((p) => `<option ${p === s.paper ? "selected" : ""}>${p}</option>`).join("")}</select></label>
        <label class="fld"><span>Accent</span><input type="color" data-p="accent" value="${esc(s.accent)}"></label>
      </div></fieldset>
      <fieldset class="doc-sec"><legend>${esc(C.employee ? "Company" : C.from || "From (your business)")}</legend><p class="muted small">Saved on this device and reused on every document.</p><div class="ctrls">
        ${inp("from.name", "Business name", from.name)}${inp("from.email", "Email", from.email)}${inp("from.phone", "Phone", from.phone)}${C.simple ? "" : inp("from.taxid", "Tax ID (VAT, GSTIN, EIN…)", from.taxid)}${inp("from.web", "Website", from.web)}
        ${inp("from.addr", "Address", from.addr, { ta: 1, wide: 1 })}
        <label class="fld"><span>Logo</span><span class="c-affix"><label class="btn sm ghost">${logo ? "Change" : "Add logo"}<input type="file" id="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>${logo ? `<button type="button" class="btn sm ghost" id="nologo">Remove</button>` : ""}</span></label>
      </div></fieldset>
      ${C.employee ? `<fieldset class="doc-sec"><legend>Employee</legend><div class="ctrls">${inp("emp.name", "Name", s.emp.name)}${inp("emp.dept", "Department", s.emp.dept)}${inp("emp.manager", "Approver", s.emp.manager)}${inp("emp.period", "Period", s.emp.period)}</div></fieldset>` : party("to", C.to || "To", s.to)}
      ${C.shipTo ? party("ship", "Ship to", s.ship) : ""}
      <fieldset class="doc-sec"><legend>Items</legend><div class="doc-items"></div><div class="bar"><button type="button" class="btn sm" id="addrow">+ Add line</button>${C.paste || C.cols === EXPENSE ? `<button type="button" class="btn sm ghost" id="pastebtn">Paste rows from a spreadsheet</button>` : ""}<button type="button" class="btn sm ghost" id="clearrows">Clear all</button></div>
        <div id="pastebox" hidden><p class="muted small">Paste rows copied from Excel or Sheets, columns in this order: ${C.cols.map((c) => c.l).join(", ")}.</p><textarea id="pastein" rows="4"></textarea><button type="button" class="btn sm" id="pasteadd">Add rows</button></div></fieldset>
      ${C.noMoney ? "" : `<fieldset class="doc-sec"><legend>Totals</legend><div class="ctrls">
        ${C.tax ? inp("taxLabel", "Tax name", s.taxLabel) + inp("taxRate", "Tax rate %", s.taxRate, { type: "number" }) : ""}
        ${C.disc ? `<label class="fld"><span>Discount</span><span class="c-affix"><input data-p="disc" type="number" step="any" value="${esc(s.disc)}"><select data-p="discType" class="c-suf-sel"><option value="pct" ${s.discType === "pct" ? "selected" : ""}>%</option><option value="amt" ${s.discType === "amt" ? "selected" : ""}>${esc(s.ccy)}</option></select></span></label>` : ""}
        ${C.ship ? inp("shipping", "Shipping", s.shipping, { type: "number" }) : ""}
        ${C.paid ? inp("paidAmt", "Amount already paid", s.paidAmt, { type: "number" }) : ""}
        ${C.method ? `<label class="fld"><span>Paid by</span><select data-p="method">${["Cash", "Card", "Bank transfer", "UPI", "PayPal", "Cheque", "Mobile money", "Other"].map((m) => `<option ${m === s.method ? "selected" : ""}>${m}</option>`).join("")}</select></label>` : ""}
        ${C.advance ? inp("advance", "Advance already received", s.advance, { type: "number" }) : ""}
      </div></fieldset>`}
      <fieldset class="doc-sec"><legend>Notes</legend><div class="ctrls">${inp("notes", "Notes", s.notes, { ta: 1, wide: 1, rows: 2 })}${C.terms !== undefined || s.terms ? inp("terms", "Terms", s.terms, { ta: 1, wide: 1, rows: 2 }) : ""}${C.pay ? inp("payInfo", "How to pay", s.payInfo, { ta: 1, wide: 1 }) : ""}</div></fieldset>
      <div class="bar"><button type="button" class="btn sm ghost" id="reset">Start over with the sample</button></div>`;
    buildItems();
    $("#logo").onchange = (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 1.5e6) return toast("Pick a logo under 1.5 MB"); const r = new FileReader(); r.onload = async () => { logo = await toPng(r.result); store.set("doc:logo", logo); buildEditor(); render(); }; r.readAsDataURL(f); };
    $("#nologo")?.addEventListener("click", () => { logo = null; store.set("doc:logo", null); buildEditor(); render(); });
    $("#addrow").onclick = () => { s.items.push({}); buildItems(); render(); ed.querySelector(".doc-row:last-child input")?.focus(); };
    $("#clearrows").onclick = () => { s.items = [{}]; buildItems(); render(); };
    $("#pastebtn")?.addEventListener("click", () => ($("#pastebox").hidden = !$("#pastebox").hidden));
    $("#pasteadd")?.addEventListener("click", () => { const rows = $("#pastein").value.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/\t|;|,(?=\s*\S)/)); const add = rows.map((r) => Object.fromEntries(C.cols.map((c, i) => [c.k, c.t === "date" ? toIsoDate(r[i]) : (r[i] || "").trim()]))); s.items = [...s.items.filter((it) => Object.values(it).some((v) => String(v).trim())), ...add]; $("#pastein").value = ""; $("#pastebox").hidden = true; buildItems(); render(); });
    $("#reset").onclick = () => { s = defaults(tool.id); from = { ...SAMPLE_FROM }; store.set("doc:from", from); buildEditor(); render(); };
  }
  const toIsoDate = (x = "") => { x = x.trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(x)) return x; const d = new Date(x); return isNaN(d) ? "" : D(Math.round((d - new Date(D(0))) / 864e5)); };
  function buildItems() {
    const box = ed.querySelector(".doc-items"), grid = C.cols.map((c) => c.w + "fr").join(" ") + (C.noMoney ? "" : " 1.4fr") + " 32px";
    box.innerHTML = `<div class="doc-row head" style="grid-template-columns:${grid}">${C.cols.map((c) => `<span>${esc(c.l)}</span>`).join("")}${C.noMoney || C.cols === EXPENSE ? (C.cols === EXPENSE ? "<span></span>" : "") : "<span>Amount</span>"}<span></span></div>` +
      s.items.map((it, i) => `<div class="doc-row" style="grid-template-columns:${grid}">${C.cols.map((c) => `<input data-i="${i}" data-k="${c.k}" aria-label="${esc(c.l)}" type="${c.t === "date" ? "date" : "text"}" ${c.t === "num" || c.t === "money" ? 'inputmode="decimal" class="r"' : ""} value="${esc(it[c.k] ?? "")}">`).join("")}${C.noMoney ? "" : `<output class="r" data-amt="${i}"></output>`}<button type="button" class="btn ghost sm doc-x" data-del="${i}" aria-label="Remove line">×</button></div>`).join("");
  }
  const setPath = (obj, path, v) => { const ks = path.split("."); let o = obj; while (ks.length > 1) o = o[ks.shift()] ??= {}; o[ks[0]] = v; };
  ed.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.i != null) { s.items[+t.dataset.i][t.dataset.k] = t.value; }
    else if (t.dataset.p) { if (t.dataset.p.startsWith("from.")) { setPath(from, t.dataset.p.slice(5), t.value); store.set("doc:from", from); } else setPath(s, t.dataset.p, t.value); if (t.dataset.p === "ccy") buildEditor(); }
    later();
  });
  ed.addEventListener("change", (e) => { if (e.target.dataset.p === "ccy" || e.target.dataset.p === "discType") { setPath(s, e.target.dataset.p, e.target.value); if (e.target.dataset.p === "ccy") buildEditor(); render(); } });
  ed.addEventListener("click", (e) => { const b = e.target.closest("[data-del]"); if (b) { s.items.splice(+b.dataset.del, 1); if (!s.items.length) s.items.push({}); buildItems(); render(); } });
  let tm; const later = () => { clearTimeout(tm); tm = setTimeout(render, 150); };

  // ----- preview -----
  const filled = () => s.items.filter((it) => C.cols.some((c) => String(it[c.k] ?? "").trim()));
  function render() {
    store.set(key, s);
    const T = totals(C, { ...s, items: filled() }), items = filled();
    ed.querySelectorAll("[data-amt]").forEach((o) => { const it = s.items[+o.dataset.amt]; o.textContent = it && T ? money(T.line(it)) : ""; });
    const A = s.accent || "#2f5bd3";
    const addr = (o) => (o ? [o.name && `<b>${esc(o.name)}</b>`, o.addr && esc(o.addr).replace(/\n/g, "<br>"), o.email && esc(o.email), o.phone && esc(o.phone), o.taxid && `Tax ID: ${esc(o.taxid)}`, o.web && esc(o.web)].filter(Boolean).join("<br>") : "");
    const meta = [...(C.dates || []).map(([k, l]) => [l, fmtDate(s.dates[k])]), ...(C.extra || []).map(([k, l]) => [l.replace(" (optional)", ""), s.extra[k]])].filter(([, v]) => v);
    const colsH = C.cols.map((c) => `<th class="${c.t === "num" || c.t === "money" ? "r" : ""}" style="width:${(c.w / (C.cols.reduce((a, x) => a + x.w, 0) + (C.noMoney || C.cols === EXPENSE ? 0 : 1.6))) * 100}%">${esc(c.l)}</th>`).join("") + (C.noMoney || C.cols === EXPENSE ? "" : `<th class="r">Amount</th>`);
    const cell = (c, it) => c.t === "money" ? money(num(it[c.k])) : c.t === "date" ? fmtDate(it[c.k]) : c.t === "num" ? esc(String(num(it[c.k]))) : esc(it[c.k] ?? "");
    const rowsH = items.map((it) => `<tr>${C.cols.map((c) => `<td class="${c.t === "num" || c.t === "money" ? "r" : ""}">${cell(c, it)}</td>`).join("")}${C.noMoney || C.cols === EXPENSE ? "" : `<td class="r">${money(T.line(it))}</td>`}</tr>`).join("") || `<tr><td colspan="9" class="muted">No items yet</td></tr>`;
    const tl = T ? totalLines(T) : [];
    $("#out").className = "doc-paper " + (s.paper === "Letter" ? "letter" : "a4");
    $("#out").style.setProperty("--acc", A);
    $("#out").innerHTML = `
      <header class="dp-head"><div class="dp-brand">${logo ? `<img src="${logo}" alt="">` : ""}<div>${addr(from)}</div></div><div class="dp-title"><h1>${esc(s.title)}</h1><p class="dp-no">${esc(s.number)}</p>${meta.map(([l, v]) => `<p><span>${esc(l)}</span> ${esc(v)}</p>`).join("")}</div></header>
      ${C.stamp ? `<div class="dp-stamp">${C.stamp}</div>` : ""}
      <section class="dp-parties">${C.employee ? `<div><h4>Employee</h4><b>${esc(s.emp.name)}</b><br>${esc(s.emp.dept)}${s.emp.period ? `<br>Period: ${esc(s.emp.period)}` : ""}${s.emp.manager ? `<br>Approver: ${esc(s.emp.manager)}` : ""}</div>` : `<div><h4>${esc(C.to)}</h4>${addr(s.to)}</div>`}${C.shipTo ? `<div><h4>Ship to</h4>${addr(s.ship)}</div>` : ""}</section>
      <table class="dp-items"><thead><tr>${colsH}</tr></thead><tbody>${rowsH}</tbody></table>
      ${C.noMoney ? `<p class="dp-sum">Total items shipped: <b>${items.reduce((a, it) => a + num(it.qty), 0)}</b> of ${items.reduce((a, it) => a + num(it.ord), 0)} ordered${items.some((it) => num(it.qty) < num(it.ord)) ? " · Some items are on back order" : ""}</p>` : `<table class="dp-totals">${tl.map(([l, v, strong]) => `<tr class="${strong ? "grand" : ""}"><td>${esc(l)}</td><td class="r">${esc(v)}</td></tr>`).join("")}</table>`}
      ${s.payInfo && C.pay ? `<section class="dp-note"><h4>How to pay</h4><p>${esc(s.payInfo).replace(/\n/g, "<br>")}</p></section>` : ""}
      ${s.notes ? `<section class="dp-note"><h4>Notes</h4><p>${esc(s.notes).replace(/\n/g, "<br>")}</p></section>` : ""}
      ${s.terms ? `<section class="dp-note"><h4>Terms</h4><p>${esc(s.terms).replace(/\n/g, "<br>")}</p></section>` : ""}
      ${C.accept ? `<section class="dp-sign"><div>Accepted by (name and signature)</div><div>Date</div></section>` : C.authorize ? `<section class="dp-sign"><div>Authorized by</div><div>Date</div></section>` : C.employee ? `<section class="dp-sign"><div>Employee signature</div><div>Approved by</div></section>` : C.noMoney ? `<section class="dp-sign"><div>Received by (name and signature)</div><div>Date</div></section>` : ""}`;
    $("#st").textContent = T ? `${items.length} line${items.length === 1 ? "" : "s"} · ${C.credit ? "credit" : "total"} ${money(T.total)}${C.advance ? ` · ${T.due >= 0 ? "owed to employee" : "to return"} ${money(Math.abs(T.due))}` : C.paid && T.paid ? ` · balance ${money(T.due)}` : ""}` : `${items.length} line${items.length === 1 ? "" : "s"}`;
  }
  function totalLines(T, pdf = false) {
    const m = (x) => money(x, pdf), out = [["Subtotal", m(T.sub)]];
    if (T.disc) out.push([`Discount${s.discType === "pct" ? ` (${num(s.disc)}%)` : ""}`, "−" + m(T.disc).replace(/^-/, "")]);
    if (C.tax && num(s.taxRate)) out.push([`${s.taxLabel || "Tax"} (${num(s.taxRate)}%)`, m(T.tax)]);
    if (T.ship) out.push(["Shipping", m(T.ship)]);
    out.push([C.credit ? "Total credit" : C.employee ? "Total expenses" : "Total", m(T.total), !C.paid && !C.fullPaid && !C.advance]);
    if (C.fullPaid) out.push([`Paid (${s.method})`, m(T.paid)], ["Balance", m(0), true]);
    else if (C.paid) { if (T.paid) out.push(["Paid", "−" + m(T.paid)]); out.push(["Balance due", m(T.due), true]); }
    else if (C.advance) { out.push(["Less advance", "−" + m(T.adv)], [T.due >= 0 ? "Owed to employee" : "To return to company", m(Math.abs(T.due)), true]); }
    return out;
  }

  // ----- PDF (pdf-lib, standard fonts) -----
  async function makePdf() {
    const { PDFDocument, StandardFonts, rgb } = await pdfLib();
    const doc = await PDFDocument.create(); doc.setTitle(`${s.title} ${s.number}`); doc.setCreator("LOCALKIT"); doc.setProducer("LOCALKIT (pdf-lib)");
    const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
    const [PW, PH] = PAPER[s.paper] || PAPER.A4, M = 46, W = PW - 2 * M;
    const hex = (h) => { const n = parseInt((h || "#2f5bd3").slice(1), 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
    const ACC = hex(s.accent), INK = rgb(0.1, 0.12, 0.16), MUTE = rgb(0.42, 0.45, 0.52), LINE = rgb(0.86, 0.88, 0.91);
    let lossy = false;
    const safe = (t) => { const raw = String(t ?? "").normalize("NFC"); let out = winAnsi(F, raw); if (out.includes("?") && !raw.includes("?")) { const strip = winAnsi(F, raw.normalize("NFD").replace(/[̀-ͯ]/g, "")); if ((strip.match(/\?/g) || []).length < (out.match(/\?/g) || []).length) out = strip; if (out.includes("?")) lossy = true; } return out; };
    const wrap = (t, font, size, width) => { const lines = []; for (const para of String(t ?? "").split(/\r?\n/).map(safe)) { let cur = ""; for (const w of para.split(/(\s+)/)) { const test = cur + w; if (font.widthOfTextAtSize(test.trimEnd(), size) > width && cur.trim()) { lines.push(cur.trimEnd()); cur = w.trimStart(); while (font.widthOfTextAtSize(cur, size) > width && cur.length > 1) { let k = cur.length; while (k > 1 && font.widthOfTextAtSize(cur.slice(0, k), size) > width) k--; lines.push(cur.slice(0, k)); cur = cur.slice(k); } } else cur = test; } lines.push(cur.trimEnd()); } return lines; };
    let page, y;
    const newPage = () => { page = doc.addPage([PW, PH]); y = PH - M; page.drawRectangle({ x: 0, y: PH - 6, width: PW, height: 6, color: ACC }); };
    const text = (t, x, yy, { font = F, size = 9.5, color = INK, align = "left", width = 0 } = {}) => { const st = safe(t); const tw = font.widthOfTextAtSize(st, size); page.drawText(st, { x: align === "right" ? x + width - tw : align === "center" ? x + (width - tw) / 2 : x, y: yy, size, font, color }); };
    newPage();
    // header
    let leftY = y, rightY = y;
    if (logo) { try { const img = await doc.embedPng(await (await fetch(logo)).arrayBuffer()); const sc = Math.min(150 / img.width, 54 / img.height, 1); page.drawImage(img, { x: M, y: leftY - img.height * sc, width: img.width * sc, height: img.height * sc }); leftY -= img.height * sc + 10; } catch {} }
    const fromLines = [[from.name, FB, 11]].concat((from.addr || "").split("\n").map((l) => [l, F, 9]), [[from.email, F, 9], [from.phone, F, 9], [!C.simple && from.taxid ? "Tax ID: " + from.taxid : "", F, 9], [from.web, F, 9]]).filter(([t]) => t);
    for (const [t, f, sz] of fromLines) { leftY -= sz + 3.5; text(t, M, leftY, { font: f, size: sz, color: f === FB ? INK : MUTE }); }
    rightY -= 24; text(s.title.toUpperCase(), M, rightY, { font: FB, size: 22, color: ACC, align: "right", width: W });
    rightY -= 16; text(s.number, M, rightY, { font: FB, size: 11, align: "right", width: W });
    const meta = [...(C.dates || []).map(([k, l]) => [l, fmtDate(s.dates[k])]), ...(C.extra || []).map(([k, l]) => [l.replace(" (optional)", ""), s.extra[k]])].filter(([, v]) => v);
    for (const [l, v] of meta) { rightY -= 13; const vw = F.widthOfTextAtSize(safe(v), 9); text(v, M, rightY, { size: 9, align: "right", width: W }); text(l, M, rightY, { size: 9, color: MUTE, align: "right", width: W - vw - 8 }); }
    y = Math.min(leftY, rightY) - 22;
    if (C.stamp) { page.drawText(C.stamp, { x: PW - M - 150, y: y + 4, size: 30, font: FB, color: rgb(0.06, 0.55, 0.31), opacity: 0.55, rotate: { type: "degrees", angle: 12 } }); }
    // parties
    const blocks = C.employee ? [["EMPLOYEE", [s.emp.name, s.emp.dept, s.emp.period && "Period: " + s.emp.period, s.emp.manager && "Approver: " + s.emp.manager]]] : [[(C.to || "To").toUpperCase(), [s.to.name, ...(s.to.addr || "").split("\n"), s.to.email]]];
    if (C.shipTo) blocks.push(["SHIP TO", [s.ship.name, ...(s.ship.addr || "").split("\n"), s.ship.email]]);
    let lowest = y;
    blocks.forEach(([h, lines], bi) => { const x = M + bi * (W / 2); let yy = y; text(h, x, yy, { font: FB, size: 8, color: MUTE }); lines.filter(Boolean).forEach((l, i) => { yy -= 13; text(l, x, yy, { font: i === 0 ? FB : F, size: i === 0 ? 10.5 : 9.5 }); }); lowest = Math.min(lowest, yy); });
    y = lowest - 26;
    // items table
    const cols = [...C.cols, ...(C.noMoney || C.cols === EXPENSE ? [] : [{ k: "_amt", l: "Amount", t: "money", w: 1.6 }])];
    const tw = cols.reduce((a, c) => a + c.w, 0), cx = []; let acc = M; for (const c of cols) { cx.push(acc); acc += (c.w / tw) * W; }
    const cw = (i) => (cols[i].w / tw) * W - 8;
    const T = totals(C, { ...s, items: filled() });
    const head = () => { page.drawRectangle({ x: M, y: y - 6, width: W, height: 20, color: ACC, opacity: 0.1 }); cols.forEach((c, i) => text(c.l, cx[i] + 4, y, { font: FB, size: 8.5, color: INK, align: c.t === "num" || c.t === "money" ? "right" : "left", width: cw(i) })); y -= 22; };
    head();
    for (const it of filled()) {
      const vals = cols.map((c) => c.k === "_amt" ? money(T.line(it), true) : c.t === "money" ? money(num(it[c.k]), true) : c.t === "date" ? fmtDate(it[c.k]) : c.t === "num" ? String(num(it[c.k])) : it[c.k] ?? "");
      const wrapped = vals.map((v, i) => (cols[i].t === "text" ? wrap(v, F, 9.5, cw(i)) : [safe(v)]));
      const h = Math.max(...wrapped.map((l) => l.length)) * 12.5 + 6;
      if (y - h < M + 40) { newPage(); head(); }
      wrapped.forEach((lines, i) => lines.forEach((l, k) => text(l, cx[i] + 4, y - k * 12.5, { size: 9.5, align: cols[i].t === "num" || cols[i].t === "money" ? "right" : "left", width: cw(i) })));
      y -= h; page.drawLine({ start: { x: M, y: y + 9 }, end: { x: M + W, y: y + 9 }, thickness: 0.6, color: LINE });
    }
    y -= 8;
    // totals
    if (T) {
      const lines = totalLines(T, true); if (y - lines.length * 17 < M + 20) newPage();
      const x0 = M + W * 0.52;
      for (const [l, v, strong] of lines) {
        if (strong) { page.drawRectangle({ x: x0, y: y - 7, width: W * 0.48, height: 22, color: ACC }); text(l, x0 + 8, y, { font: FB, size: 11, color: rgb(1, 1, 1) }); text(v, x0, y, { font: FB, size: 11, color: rgb(1, 1, 1), align: "right", width: W * 0.48 - 8 }); y -= 26; }
        else { text(l, x0 + 8, y, { size: 9.5, color: MUTE }); text(v, x0, y, { size: 9.5, align: "right", width: W * 0.48 - 8 }); y -= 16; }
      }
    } else { text(`Total shipped: ${filled().reduce((a, it) => a + num(it.qty), 0)} of ${filled().reduce((a, it) => a + num(it.ord), 0)} ordered`, M, y, { font: FB, size: 10 }); y -= 20; }
    // notes
    for (const [h, body] of [[C.pay ? "HOW TO PAY" : "", C.pay ? s.payInfo : ""], ["NOTES", s.notes], ["TERMS", s.terms]]) {
      if (!h || !body) continue; const ls = wrap(body, F, 9, W);
      if (y - 16 - ls.length * 12 < M) newPage();
      y -= 10; text(h, M, y, { font: FB, size: 8, color: MUTE }); for (const l of ls) { y -= 12; text(l, M, y, { size: 9 }); } y -= 6;
    }
    const sig = C.accept ? ["Accepted by (name and signature)", "Date"] : C.authorize ? ["Authorized by", "Date"] : C.employee ? ["Employee signature", "Approved by"] : C.noMoney ? ["Received by (name and signature)", "Date"] : null;
    if (sig) { if (y < M + 60) newPage(); y = Math.min(y - 40, M + 40); sig.forEach((l, i) => { const x = M + i * (W * 0.55), w = i ? W * 0.45 : W * 0.5; page.drawLine({ start: { x, y }, end: { x: x + w - 10, y }, thickness: 0.8, color: MUTE }); text(l, x, y - 12, { size: 8, color: MUTE }); }); }
    // page footers
    const pages = doc.getPages(); pages.forEach((p, i) => { const f = `${s.title} ${s.number} · page ${i + 1} of ${pages.length}`; page = p; text(f, M, 24, { size: 7.5, color: MUTE, align: "center", width: W }); });
    return { bytes: await doc.save(), lossy };
  }
  async function toPng(dataUrl) { // logos become PNG so pdf-lib can embed any format
    const img = new Image(); img.src = dataUrl; await img.decode(); const sc = Math.min(1, 600 / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc)); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/png");
  }
  const fileBase = () => `${s.title}-${s.number}`.replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").toLowerCase();
  $("#pdf").onclick = async () => { try { $("#pdf").disabled = true; const { bytes, lossy } = await makePdf(); download(new Blob([bytes], { type: "application/pdf" }), fileBase() + ".pdf", "application/pdf"); if (lossy) toast("Some characters aren't in the PDF's standard font and show as ?. Use Print → Save as PDF for those."); } catch (e) { toast("Couldn't make the PDF: " + e.message); console.warn(e); } finally { $("#pdf").disabled = false; } };
  $("#print").onclick = () => {
    const css = [...document.styleSheets].map((ss) => { try { return [...ss.cssRules].map((r) => r.cssText).join("\n"); } catch { return ""; } }).join("\n");
    const w = window.open("", "_blank");
    if (!w) return toast("Allow pop-ups to print, or use Download PDF");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(fileBase())}</title><style>${css}\n@page{size:${s.paper};margin:0}body{margin:0;background:#fff}.doc-paper{box-shadow:none!important;border:0!important;margin:0 auto!important;transform:none!important}</style></head><body>${$("#out").outerHTML}<script>onload=()=>{setTimeout(()=>{print()},200)}<\/script></body></html>`);
    w.document.close();
  };
  $("#next").onclick = () => { s.number = nextNumber(s.number); s.dates = Object.fromEntries((C.dates || []).map(([k, , off]) => [k, D(off)])); s.items = [{}]; s.paidAmt = 0; buildEditor(); render(); toast(`Started ${s.number}. Your details are kept.`); };
  buildEditor(); render();
}
