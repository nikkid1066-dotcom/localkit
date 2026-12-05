// v1.3 everyday extras: typing test, keyboard tester, dead pixel test, screen ruler, flashcards, kanban, habits,
// text to speech, word cloud, password strength. All local; boards/decks/habits are kept in localStorage only.
import { html, esc, store, download, copy, toast, tiles } from "../ui.js";

export const IMPLEMENTED = ["typing-speed-test", "keyboard-tester", "dead-pixel-test", "screen-ruler", "flashcards", "kanban-board", "habit-tracker", "text-to-speech", "word-cloud-generator", "password-strength-checker"];

const MOUNT = {};
export default function mount(root, { tool }) { return MOUNT[tool.id](root); }
const q = (el, s) => el.querySelector(s);
const add = (root, s) => { const el = html(s); root.appendChild(el); return el; };

// ---------- typing speed test ----------
const PASSAGES = [
  "The quiet river carried small boats past the old mill while children waved from the bridge. Every morning the baker opened his windows and the smell of fresh bread drifted down the narrow street.",
  "Good tools feel invisible. You open them, do the job and move on without thinking about menus or accounts. That is the kind of software worth building, simple, fast and respectful of your time.",
  "Practice a little every day and your speed will grow. Keep your eyes on the text, not the keys, and let accuracy come first. Speed follows naturally once your fingers know the way.",
];
MOUNT["typing-speed-test"] = (root) => {
  const el = add(root, `<div class="tt"><div class="bar"><label class="fld"><span>Time</span><select id="dur"><option value="30">30 seconds</option><option value="60" selected>1 minute</option><option value="120">2 minutes</option></select></label><button class="btn" id="re">New text</button><span class="tt-clock" id="clock">60</span></div>
    <div class="tt-text" id="txt" aria-hidden="true"></div>
    <textarea id="in" class="tt-in" rows="3" placeholder="Start typing the text above. The timer starts on your first key." spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
    <div id="stats"></div><pre id="out" class="qr-payload">Your result appears here when the time is up.</pre></div>`);
  let target = "", start = 0, timer = 0, done = false, pi = 0;
  const dur = () => +q(el, "#dur").value;
  const render = () => {
    const typed = q(el, "#in").value;
    q(el, "#txt").innerHTML = [...target].map((c, i) => `<span class="${i < typed.length ? (typed[i] === c ? "ok" : "no") : i === typed.length ? "cur" : ""}">${esc(c)}</span>`).join("");
  };
  const stats = (final) => {
    const typed = q(el, "#in").value, secs = start ? Math.min(dur(), (performance.now() - start) / 1000) : 0;
    let right = 0; for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) right++;
    const wpm = secs ? Math.round((right / 5) / (secs / 60)) : 0, raw = secs ? Math.round((typed.length / 5) / (secs / 60)) : 0, acc = typed.length ? Math.round((right / typed.length) * 100) : 100;
    q(el, "#stats").innerHTML = tiles([["Words per minute", String(wpm)], ["Accuracy", acc + "%"], ["Raw WPM", String(raw)], ["Mistakes", String(typed.length - right)]]);
    if (final) q(el, "#out").textContent = `${wpm} WPM at ${acc}% accuracy (${raw} raw WPM, ${typed.length - right} mistakes) in ${Math.round(secs)} seconds.`;
  };
  const finish = () => { done = true; clearInterval(timer); q(el, "#in").disabled = true; stats(true); toast("Time's up!"); };
  const reset = (next) => {
    clearInterval(timer); start = 0; done = false; if (next) pi = (pi + 1) % PASSAGES.length;
    target = PASSAGES[pi] + " " + PASSAGES[(pi + 1) % PASSAGES.length];
    const i = q(el, "#in"); i.value = ""; i.disabled = false; q(el, "#clock").textContent = dur(); render(); stats(false);
  };
  q(el, "#in").addEventListener("input", () => {
    if (done) return;
    if (!start) { start = performance.now(); timer = setInterval(() => { const left = Math.max(0, dur() - (performance.now() - start) / 1000); q(el, "#clock").textContent = Math.ceil(left); stats(false); if (!left) finish(); }, 200); }
    render(); if (q(el, "#in").value.length >= target.length) finish();
  });
  q(el, "#re").onclick = () => reset(true);
  q(el, "#dur").onchange = () => reset(false);
  reset(false);
  return () => clearInterval(timer);
};

// ---------- keyboard tester ----------
const KB = [
  ["Escape:Esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"],
  ["Backquote:`", "Digit1:1", "Digit2:2", "Digit3:3", "Digit4:4", "Digit5:5", "Digit6:6", "Digit7:7", "Digit8:8", "Digit9:9", "Digit0:0", "Minus:-", "Equal:=", "Backspace:⌫:2"],
  ["Tab:Tab:1.5", "KeyQ:Q", "KeyW:W", "KeyE:E", "KeyR:R", "KeyT:T", "KeyY:Y", "KeyU:U", "KeyI:I", "KeyO:O", "KeyP:P", "BracketLeft:[", "BracketRight:]", "Backslash:\\:1.5"],
  ["CapsLock:Caps:1.8", "KeyA:A", "KeyS:S", "KeyD:D", "KeyF:F", "KeyG:G", "KeyH:H", "KeyJ:J", "KeyK:K", "KeyL:L", "Semicolon:;", "Quote:'", "Enter:Enter:2.2"],
  ["ShiftLeft:Shift:2.4", "KeyZ:Z", "KeyX:X", "KeyC:C", "KeyV:V", "KeyB:B", "KeyN:N", "KeyM:M", "Comma:,", "Period:.", "Slash:/", "ShiftRight:Shift:2.6"],
  ["ControlLeft:Ctrl:1.4", "MetaLeft:Win/⌘:1.3", "AltLeft:Alt:1.3", "Space:Space:6", "AltRight:Alt:1.3", "MetaRight:Win/⌘:1.3", "ContextMenu:Menu:1.2", "ControlRight:Ctrl:1.4"],
  ["ArrowLeft:←", "ArrowUp:↑", "ArrowDown:↓", "ArrowRight:→", "Insert:Ins", "Delete:Del", "Home", "End", "PageUp:PgUp", "PageDown:PgDn"],
];
MOUNT["keyboard-tester"] = (root) => {
  const el = add(root, `<div class="kt"><p class="status">Press any key. Keys turn green once they've worked. Your browser or system may keep a few keys (like Win/⌘ or F11) for itself.</p>
    <div class="kt-kb">${KB.map((r) => `<div class="kt-row">${r.map((k) => { const [code, label = code, w = 1] = k.split(":"); return `<span class="kt-k" data-code="${code}" style="flex:${w}">${esc(label)}</span>`; }).join("")}</div>`).join("")}</div>
    <div id="last"></div><pre id="out" class="qr-payload">No keys pressed yet.</pre><button class="btn" id="clr">Reset</button></div>`);
  const seen = new Set();
  const down = (e) => {
    if (["Tab", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Backspace", "Quote", "Slash", "F1", "F3", "F5", "F6", "F7", "PageUp", "PageDown", "Home", "End"].includes(e.code) || e.key === "Alt") e.preventDefault();
    seen.add(e.code);
    el.querySelectorAll(`[data-code="${CSS.escape(e.code)}"]`).forEach((k) => k.classList.add("hit", "now"));
    q(el, "#last").innerHTML = tiles([["key", e.key === " " ? "Space" : e.key], ["code", e.code || "—"], ["keyCode (legacy)", String(e.keyCode)], ["Location", ["Standard", "Left", "Right", "Numpad"][e.location] || "—"]]);
    q(el, "#out").textContent = `${seen.size} different keys pressed: ${[...seen].join(", ")}`;
  };
  const up = (e) => el.querySelectorAll(`[data-code="${CSS.escape(e.code)}"]`).forEach((k) => k.classList.remove("now"));
  addEventListener("keydown", down); addEventListener("keyup", up);
  q(el, "#clr").onclick = () => { seen.clear(); el.querySelectorAll(".kt-k").forEach((k) => k.classList.remove("hit", "now")); q(el, "#out").textContent = "No keys pressed yet."; q(el, "#last").innerHTML = ""; };
  return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); };
};

// ---------- dead pixel test ----------
const COLORS = [["#000000", "Black"], ["#ffffff", "White"], ["#ff0000", "Red"], ["#00ff00", "Green"], ["#0000ff", "Blue"], ["#ffff00", "Yellow"], ["#00ffff", "Cyan"], ["#ff00ff", "Magenta"], ["#808080", "Grey"]];
MOUNT["dead-pixel-test"] = (root) => {
  const el = add(root, `<div class="dp"><p class="status">Clean your screen, then start the test. Click, tap or press → to step through the colors; press Esc to finish. A dot that stays black on white is dead; one that stays coloured on black is stuck.</p>
    <div class="dp-sw">${COLORS.map(([c, n]) => `<button class="dp-c" style="background:${c}" data-c="${c}" title="${n}"><span>${n}</span></button>`).join("")}</div>
    <div class="bar"><button class="btn" id="go">Start full-screen test</button><label class="fld chk"><input type="checkbox" id="auto"><span>Auto-advance every 3 s</span></label></div>
    <div class="dp-full" id="full" hidden><span id="lbl"></span></div><pre id="out" class="qr-payload">Tip: a stuck pixel can sometimes be revived by flashing colors over it for a few minutes.</pre></div>`);
  const full = q(el, "#full"); let i = 0, auto = 0;
  const show = () => { full.style.background = COLORS[i][0]; q(el, "#lbl").textContent = `${COLORS[i][1]} · ${i + 1}/${COLORS.length}`; };
  const next = (d = 1) => { i = (i + d + COLORS.length) % COLORS.length; show(); };
  const close = () => { clearInterval(auto); full.hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  const open = (start = 0) => { i = start; full.hidden = false; show(); full.requestFullscreen?.().catch(() => {}); if (q(el, "#auto").checked) auto = setInterval(() => next(), 3000); };
  q(el, "#go").onclick = () => open(0);
  el.querySelectorAll(".dp-c").forEach((b, k) => (b.onclick = () => open(k)));
  full.onclick = () => next();
  const key = (e) => { if (full.hidden) return; if (e.key === "Escape") close(); else if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); next(); } else if (e.key === "ArrowLeft") next(-1); };
  const fs = () => { if (!document.fullscreenElement && !full.hidden) close(); };
  addEventListener("keydown", key); document.addEventListener("fullscreenchange", fs);
  return () => { close(); removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", fs); };
};

// ---------- screen ruler ----------
MOUNT["screen-ruler"] = (root) => {
  let pxPerMm = store.get("rulerPxMm", 96 / 25.4);
  const el = add(root, `<div class="sr"><div class="bar"><label class="fld"><span>Units</span><select id="u"><option value="cm">Centimetres</option><option value="in">Inches</option><option value="px">Pixels</option></select></label><button class="btn" id="cal">Calibrate with a card</button><span class="status" id="info"></span></div>
    <div class="sr-cal" id="calbox" hidden><p class="status">Hold a bank card or ID card (85.6 mm wide) against the screen and drag the slider until the box is exactly as wide as the card.</p><div class="sr-card" id="card"></div><input type="range" id="sl" min="2" max="8" step="0.005" style="width:100%"><button class="btn" id="ok">Done</button></div>
    <canvas id="cv" class="sr-cv" height="110"></canvas><p class="status">Move your mouse over the ruler to measure. Click to set a start point; the distance from it is shown.</p><pre id="out" class="qr-payload"></pre></div>`);
  const cv = q(el, "#cv"), g = cv.getContext("2d"); let mark = null, hover = null;
  const unit = () => q(el, "#u").value;
  const scale = () => (unit() === "cm" ? pxPerMm * 10 : unit() === "in" ? pxPerMm * 25.4 : 1);
  const fmtLen = (px) => unit() === "px" ? `${Math.round(px)} px` : `${(px / scale()).toFixed(2)} ${unit()}`;
  const draw = () => {
    const w = cv.clientWidth, dpr = devicePixelRatio || 1; cv.width = w * dpr; cv.height = 110 * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#f6d365"; g.fillRect(0, 0, w, 110); g.fillStyle = "#111"; g.strokeStyle = "#111"; g.font = "12px JetBrains Mono, monospace"; g.lineWidth = 1;
    const u = unit(), major = scale() * (u === "px" ? 100 : 1), sub = u === "cm" ? 10 : u === "in" ? 16 : 10;
    for (let k = 0; k * major / sub <= w; k++) { const x = Math.round(k * major / sub) + 0.5, len = k % sub === 0 ? 40 : k % (sub / 2) === 0 ? 26 : 14; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, len); g.stroke(); if (k % sub === 0) g.fillText(String(u === "px" ? k / sub * 100 : k / sub), x + 3, 54); }
    if (mark != null) { g.fillStyle = "rgba(77,124,255,.35)"; g.fillRect(Math.min(mark, hover ?? mark), 60, Math.abs((hover ?? mark) - mark), 50); }
    if (hover != null) { g.strokeStyle = "#d11"; g.beginPath(); g.moveTo(hover + .5, 0); g.lineTo(hover + .5, 110); g.stroke(); }
    q(el, "#info").textContent = `Scale: ${(pxPerMm * 25.4).toFixed(1)} px per inch${store.get("rulerPxMm", null) ? " (calibrated)" : " (not calibrated)"}`;
    q(el, "#out").textContent = hover == null ? "Point at the ruler." : mark != null ? `Distance: ${fmtLen(Math.abs(hover - mark))}` : `Position: ${fmtLen(hover)}`;
  };
  cv.onpointermove = (e) => { hover = e.offsetX; draw(); };
  cv.onpointerleave = () => { hover = null; draw(); };
  cv.onclick = (e) => { mark = mark == null ? e.offsetX : null; draw(); };
  q(el, "#u").onchange = draw;
  const card = () => { const c = q(el, "#card"); c.style.width = pxPerMm * 85.6 + "px"; c.style.height = pxPerMm * 53.98 + "px"; };
  q(el, "#cal").onclick = () => { q(el, "#calbox").hidden = false; q(el, "#sl").value = pxPerMm; card(); };
  q(el, "#sl").oninput = (e) => { pxPerMm = +e.target.value; card(); draw(); };
  q(el, "#ok").onclick = () => { store.set("rulerPxMm", pxPerMm); q(el, "#calbox").hidden = true; draw(); toast("Calibration saved on this device"); };
  const ro = new ResizeObserver(draw); ro.observe(cv);
  return () => ro.disconnect();
};

// ---------- flashcards ----------
MOUNT["flashcards"] = (root) => {
  const def = "Capital of Japan | Tokyo\nH2O is | Water\n7 × 8 | 56\nLargest planet | Jupiter\n\"Merci\" in English | Thank you";
  const el = add(root, `<div class="fc"><div class="fc-grid"><label class="fld wide"><span>Your cards: one per line, front | back</span><textarea id="deck" rows="8"></textarea></label>
    <div class="fc-play"><div class="fc-card" id="card" tabindex="0" role="button" aria-label="Flip card"><div class="fc-in"><div class="fc-f" id="front"></div><div class="fc-b" id="back"></div></div></div>
    <div class="bar"><button class="btn" id="flip">Flip</button><button class="btn" id="miss">Again</button><button class="btn" id="got">Got it</button><button class="btn ghost" id="shuf">Shuffle</button></div></div></div>
    <div id="stats"></div><pre id="out" class="qr-payload"></pre></div>`);
  const ta = q(el, "#deck"); ta.value = store.get("fcDeck", def);
  let cards = [], order = [], pos = 0, known = new Set();
  const parse = () => { cards = ta.value.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((p) => p[0]); order = cards.map((_, i) => i).filter((i) => !known.has(i)); pos = 0; };
  const show = () => {
    const c = cards[order[pos]]; q(el, "#card").classList.remove("on");
    q(el, "#front").textContent = c ? c[0] : cards.length ? "All done! 🎉" : "Add some cards"; q(el, "#back").textContent = c ? c[1] || "(no back)" : "";
    q(el, "#stats").innerHTML = tiles([["Cards", String(cards.length)], ["Known", String(known.size)], ["Left", String(order.length - pos)]]);
    q(el, "#out").textContent = `${known.size} of ${cards.length} cards known.`;
  };
  const flip = () => q(el, "#card").classList.toggle("on");
  q(el, "#card").onclick = flip; q(el, "#flip").onclick = flip;
  q(el, "#card").onkeydown = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } };
  q(el, "#got").onclick = () => { if (order[pos] != null) known.add(order[pos]); pos++; show(); };
  q(el, "#miss").onclick = () => { if (order[pos] != null) order.push(order[pos]); pos++; show(); };
  q(el, "#shuf").onclick = () => { known.clear(); parse(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } show(); };
  ta.oninput = () => { store.set("fcDeck", ta.value); known.clear(); parse(); show(); };
  parse(); show();
};

// ---------- kanban board ----------
MOUNT["kanban-board"] = (root) => {
  const COLS = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]];
  let board = store.get("kanban", { todo: ["Plan the week", "Reply to emails"], doing: ["Write report"], done: ["Book tickets"] });
  const el = add(root, `<div class="kb"><div class="kb-cols"></div><div class="bar"><button class="btn" id="exp">Copy as text</button><button class="btn ghost" id="clr">Clear Done</button></div><pre id="out" class="qr-payload"></pre></div>`);
  const save = () => { store.set("kanban", board); render(); };
  const render = () => {
    q(el, ".kb-cols").innerHTML = COLS.map(([id, name]) => `<section class="kb-col" data-col="${id}"><h3>${name} <span class="pill">${board[id].length}</span></h3>
      <div class="kb-list">${board[id].map((t, i) => `<div class="kb-card" draggable="true" data-i="${i}" data-c="${id}"><span>${esc(t)}</span><button class="kb-x" data-del aria-label="Delete">×</button></div>`).join("")}</div>
      <form class="kb-add"><input placeholder="Add a card…" aria-label="Add a card to ${name}"><button class="btn sm">Add</button></form></section>`).join("");
    q(el, "#out").textContent = COLS.map(([id, n]) => `${n}:\n${board[id].map((t) => "- " + t).join("\n") || "(empty)"}`).join("\n\n");
  };
  el.addEventListener("submit", (e) => { e.preventDefault(); const col = e.target.closest(".kb-col").dataset.col, i = e.target.querySelector("input"); if (i.value.trim()) { board[col].push(i.value.trim()); save(); q(el, `[data-col="${col}"] input`).focus(); } });
  el.addEventListener("click", (e) => { if (e.target.matches("[data-del]")) { const c = e.target.closest(".kb-card"); board[c.dataset.c].splice(+c.dataset.i, 1); save(); } });
  el.addEventListener("dblclick", (e) => { const c = e.target.closest(".kb-card"); if (!c) return; const order = COLS.map((x) => x[0]), next = order[(order.indexOf(c.dataset.c) + 1) % 3]; board[next].push(...board[c.dataset.c].splice(+c.dataset.i, 1)); save(); });
  let drag = null;
  el.addEventListener("dragstart", (e) => { const c = e.target.closest(".kb-card"); if (c) { drag = c; e.dataTransfer.effectAllowed = "move"; } });
  el.addEventListener("dragover", (e) => { if (drag && e.target.closest(".kb-col")) e.preventDefault(); });
  el.addEventListener("drop", (e) => { const col = e.target.closest(".kb-col"); if (!drag || !col) return; e.preventDefault(); const [t] = board[drag.dataset.c].splice(+drag.dataset.i, 1); const over = e.target.closest(".kb-card"); const to = board[col.dataset.col]; to.splice(over && over.dataset.c === col.dataset.col ? +over.dataset.i : to.length, 0, t); drag = null; save(); });
  q(el, "#exp").onclick = () => copy(q(el, "#out").textContent);
  q(el, "#clr").onclick = () => { board.done = []; save(); };
  render();
  const hint = html(`<p class="status">Drag cards between columns, or double-click a card to move it along. Saved in this browser only.</p>`); el.prepend(hint);
};

// ---------- habit tracker ----------
MOUNT["habit-tracker"] = (root) => {
  let data = store.get("habits", { list: ["Drink 8 glasses of water", "Read 20 minutes", "Walk 30 minutes"], done: {} });
  const el = add(root, `<div class="ht"><form class="bar" id="f"><input id="nh" placeholder="New habit, e.g. Meditate 10 min" aria-label="New habit" style="flex:1;min-width:200px"><button class="btn">Add habit</button></form><div class="ht-nav" id="nav"></div><div class="ht-wrap" id="grid"></div><pre id="out" class="qr-payload"></pre></div>`);
  // Dates are keyed by the LOCAL calendar day (not UTC), so they always match the user's own clock.
  const pad = (n) => String(n).padStart(2, "0");
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const noon = (d = new Date()) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };
  let offset = 0; // weeks back from the current one (0 = last week + this week)
  // Two full weeks, Monday to Sunday: last week and the current week (which holds today).
  const getDays = () => { const t = noon(); const mon = noon(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7) - 7 - offset * 7); return [...Array(14)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; }); };
  const streak = (h) => { let n = 0; const d = noon(); if (!data.done[`${h}|${key(d)}`]) d.setDate(d.getDate() - 1); while (data.done[`${h}|${key(d)}`]) { n++; d.setDate(d.getDate() - 1); } return n; };
  const save = () => { store.set("habits", data); render(); };
  const fmt = (d, o) => d.toLocaleDateString(undefined, o);
  const render = () => {
    const days = getDays(), today = key(noon());
    const range = `${fmt(days[0], { day: "numeric", month: "short" })} – ${fmt(days[13], { day: "numeric", month: "short", year: "numeric" })}`;
    q(el, "#nav").innerHTML = `<button class="btn" data-nav="1" aria-label="Previous two weeks">‹ Earlier</button><b class="ht-range">${range}</b><button class="btn" data-nav="-1" ${offset ? "" : "disabled"} aria-label="Next two weeks">Later ›</button>${offset ? `<button class="btn" data-nav="0">Back to today</button>` : ""}<span class="ht-now">Today is ${fmt(noon(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>`;
    const head = days.map((d, i) => { const k = key(d), isT = k === today; const mon = i === 0 || d.getDate() === 1 ? `<i>${fmt(d, { month: "short" })}</i>` : ""; return `<th class="${isT ? "ht-today" : ""}" title="${fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}">${mon}${fmt(d, { weekday: "short" })}<small>${d.getDate()}</small>${isT ? "<em>Today</em>" : ""}</th>`; }).join("");
    q(el, "#grid").innerHTML = `<table class="ht-t"><thead><tr><th>Habit</th>${head}<th>Streak</th><th></th></tr></thead><tbody>
      ${data.list.map((h, i) => `<tr><td>${esc(h)}</td>${days.map((d) => { const dk = key(d), k = `${h}|${dk}`, fut = dk > today; return `<td class="${dk === today ? "ht-today" : ""}"><button class="ht-c ${data.done[k] ? "on" : ""}" data-k="${esc(k)}" ${fut ? "disabled" : ""} aria-pressed="${!!data.done[k]}" aria-label="${esc(h)} on ${fmt(d, { weekday: "long", day: "numeric", month: "long" })}"></button></td>`; }).join("")}<td><b>${streak(h)}🔥</b></td><td><button class="kb-x" data-rm="${i}" aria-label="Remove habit">×</button></td></tr>`).join("")}</tbody></table>`;
    q(el, "#out").textContent = `Today: ${data.list.filter((h) => data.done[`${h}|${today}`]).length} of ${data.list.length} habits done. Saved in this browser only.`;
  };
  // Keep the dates current if the page stays open past midnight.
  let shown = key(noon());
  const tick = setInterval(() => { if (!el.isConnected) return clearInterval(tick); if (key(noon()) !== shown) { shown = key(noon()); render(); } }, 60000);
  el.addEventListener("click", (e) => {
    const n = e.target.closest("[data-nav]"); if (n) { const v = +n.dataset.nav; offset = v === 0 ? 0 : Math.max(0, offset + v); render(); return; }
    // The whole day cell is a tap target, not only the small square inside it.
    const td = e.target.closest(".ht-t tbody td"); const c = e.target.closest(".ht-c") || (td && td.querySelector(".ht-c:not(:disabled)")); if (c && !c.disabled) { data.done[c.dataset.k] ? delete data.done[c.dataset.k] : (data.done[c.dataset.k] = 1); save(); }
    const r = e.target.closest("[data-rm]"); if (r) { data.list.splice(+r.dataset.rm, 1); save(); }
  });
  q(el, "#f").onsubmit = (e) => { e.preventDefault(); const v = q(el, "#nh").value.trim(); if (v && !data.list.includes(v)) { data.list.push(v); q(el, "#nh").value = ""; save(); } };
  render();
};

// ---------- text to speech ----------
MOUNT["text-to-speech"] = (root) => {
  const el = add(root, `<div class="tts"><label class="fld wide"><span>Text</span><textarea id="t" rows="7">Hello! This text is being read aloud by a voice on your own device. Paste anything here and press Speak.</textarea></label>
    <div class="ctrls"><label class="fld"><span>Voice</span><select id="v"></select></label><label class="fld chk"><input type="checkbox" id="loc" checked><span>Only on-device voices (private)</span></label>
    <label class="fld"><span>Speed <b id="rv">1</b></span><input type="range" id="r" min="0.5" max="2" step="0.1" value="1"></label><label class="fld"><span>Pitch <b id="pv">1</b></span><input type="range" id="p" min="0" max="2" step="0.1" value="1"></label></div>
    <div class="bar"><button class="btn" id="go">▶ Speak</button><button class="btn" id="pause">⏸ Pause</button><button class="btn ghost" id="stop">■ Stop</button></div>
    <p class="status" id="st"></p><pre id="out" class="qr-payload"></pre></div>`);
  const ss = window.speechSynthesis;
  if (!ss) { q(el, "#st").textContent = "This browser can't read text aloud."; q(el, "#st").className = "status bad"; return; }
  const fill = () => {
    const all = ss.getVoices(), only = q(el, "#loc").checked, vs = all.filter((v) => !only || v.localService);
    q(el, "#v").innerHTML = vs.map((v) => `<option value="${esc(v.voiceURI)}" ${v.default ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})${v.localService ? "" : " · online"}</option>`).join("") || `<option value="">No ${only ? "on-device " : ""}voices found</option>`;
    q(el, "#out").textContent = `${all.length} voices available, ${all.filter((v) => v.localService).length} on this device. Online voices send your text to the voice provider, so they're hidden unless you untick the box.`;
  };
  fill(); ss.addEventListener("voiceschanged", fill);
  q(el, "#loc").onchange = fill;
  q(el, "#r").oninput = (e) => (q(el, "#rv").textContent = e.target.value);
  q(el, "#p").oninput = (e) => (q(el, "#pv").textContent = e.target.value);
  q(el, "#go").onclick = () => {
    ss.cancel(); const u = new SpeechSynthesisUtterance(q(el, "#t").value);
    const v = ss.getVoices().find((x) => x.voiceURI === q(el, "#v").value); if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = +q(el, "#r").value; u.pitch = +q(el, "#p").value;
    u.onstart = () => (q(el, "#st").textContent = "Speaking…"); u.onend = () => (q(el, "#st").textContent = "Done."); u.onerror = (e) => (q(el, "#st").textContent = "Couldn't speak: " + e.error);
    ss.speak(u);
  };
  q(el, "#pause").onclick = () => { if (ss.paused) { ss.resume(); q(el, "#pause").textContent = "⏸ Pause"; } else { ss.pause(); q(el, "#pause").textContent = "▶ Resume"; } };
  q(el, "#stop").onclick = () => ss.cancel();
  return () => { ss.cancel(); ss.removeEventListener("voiceschanged", fill); };
};

// ---------- word cloud ----------
const STOP = new Set("a an and are as at be but by for from has have he her his i if in into is it its me my no not of on or our she so that the their them then there these they this to us was we were what when which who will with you your".split(" "));
const PALETTES = { Vivid: ["#4d7cff", "#ff6fae", "#ffa63d", "#3ecf8e", "#d36bff", "#22c7b8"], Ocean: ["#0b4f6c", "#01baef", "#20bf55", "#0a2463", "#3e92cc"], Sunset: ["#ff5d5d", "#ffa63d", "#f5c84c", "#c94277", "#7b2d26"], Mono: ["#111111", "#444444", "#777777"] };
MOUNT["word-cloud-generator"] = (root) => {
  const el = add(root, `<div class="wc"><label class="fld wide"><span>Text</span><textarea id="t" rows="6">Privacy matters. Local tools keep your files private, fast and offline. Fast tools, private tools, simple tools. Your browser does the work, no uploads, no servers, no tracking. Privacy first, speed always, simple design, open web, local first.</textarea></label>
    <div class="ctrls"><label class="fld"><span>Max words</span><input type="number" id="n" value="80" min="5" max="250"></label><label class="fld"><span>Colors</span><select id="pal">${Object.keys(PALETTES).map((k) => `<option>${k}</option>`).join("")}</select></label><label class="fld"><span>Background</span><input type="color" id="bg" value="#ffffff"></label><label class="fld chk"><input type="checkbox" id="rot" checked><span>Some vertical words</span></label><label class="fld chk"><input type="checkbox" id="sw" checked><span>Skip common words</span></label></div>
    <canvas id="cv" class="wc-cv" width="1200" height="700"></canvas><div class="bar"><button class="btn" id="png">Download PNG</button><button class="btn" id="svg">Download SVG</button><button class="btn ghost" id="again">Shuffle layout</button></div><pre id="out" class="qr-payload"></pre></div>`);
  const cv = q(el, "#cv"), g = cv.getContext("2d"); let placed = [];
  const build = () => {
    const words = (q(el, "#t").value.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) || []).filter((w) => w.length > 1 && !(q(el, "#sw").checked && STOP.has(w)));
    const freq = {}; for (const w of words) freq[w] = (freq[w] || 0) + 1;
    const list = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, Math.max(5, +q(el, "#n").value || 80));
    const W = cv.width, H = cv.height, max = list[0]?.[1] || 1, min = list[list.length - 1]?.[1] || 1, pal = PALETTES[q(el, "#pal").value];
    g.fillStyle = q(el, "#bg").value; g.fillRect(0, 0, W, H); placed = []; const boxes = [];
    const hit = (b) => b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H || boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    list.forEach(([w, c], i) => {
      const big = Math.min(170, 1000 / Math.sqrt(list.length)), small = Math.max(16, big * 0.22);
      const size = Math.round(small + (max === min ? 0.6 : Math.sqrt((c - min) / (max - min))) * (big - small)); g.font = `700 ${size}px "Space Grotesk", Inter, sans-serif`;
      const tw = g.measureText(w).width, th = size * 0.9, vert = q(el, "#rot").checked && i > 0 && Math.random() < 0.25;
      const bw = vert ? th : tw, bh = vert ? tw : th, a0 = Math.random() * 6.28;
      for (let t = 0; t < 2400; t++) {
        const r = 3 * Math.sqrt(t) * 2.2, a = a0 + t * 0.35, x = W / 2 + r * Math.cos(a) * 1.5 - bw / 2, y = H / 2 + r * Math.sin(a) - bh / 2, b = { x, y, w: bw, h: bh };
        if (!hit(b)) { boxes.push({ x: x - 2, y: y - 2, w: bw + 4, h: bh + 4 }); const color = pal[i % pal.length]; placed.push({ w, size, x: x + bw / 2, y: y + bh / 2, vert, color });
          g.save(); g.translate(x + bw / 2, y + bh / 2); if (vert) g.rotate(-Math.PI / 2); g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(w, 0, 0); g.restore(); break; }
      }
    });
    q(el, "#out").textContent = `${placed.length} of ${list.length} words placed. Top words: ${list.slice(0, 8).map(([w, c]) => `${w} (${c})`).join(", ")}`;
  };
  q(el, "#png").onclick = () => cv.toBlob((b) => download(b, "word-cloud.png"), "image/png");
  q(el, "#svg").onclick = () => download(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cv.width} ${cv.height}"><rect width="100%" height="100%" fill="${q(el, "#bg").value}"/>${placed.map((p) => `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" font-family="Space Grotesk, Inter, sans-serif" font-weight="700" font-size="${p.size}" fill="${p.color}" text-anchor="middle" dominant-baseline="middle"${p.vert ? ` transform="rotate(-90 ${p.x.toFixed(1)} ${p.y.toFixed(1)})"` : ""}>${esc(p.w)}</text>`).join("")}</svg>`, "word-cloud.svg", "image/svg+xml");
  let tmr; const later = () => { clearTimeout(tmr); tmr = setTimeout(build, 250); };
  el.querySelectorAll("textarea, input, select").forEach((i) => i.addEventListener("input", later));
  q(el, "#again").onclick = build;
  document.fonts?.ready.then(build); build();
  return () => clearTimeout(tmr);
};

// ---------- password strength ----------
const COMMON = new Set("123456 password 123456789 12345678 12345 qwerty abc123 password1 111111 123123 1234567 iloveyou admin welcome monkey dragon letmein football 1234567890 000000 qwerty123 sunshine princess master login passw0rd shadow baseball superman trustno1 hello 654321 michael charlie 1q2w3e4r zaq12wsx india123 qwertyuiop asdfghjkl".split(" "));
const SEQS = ["abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm", "01234567890", "1qaz2wsx3edc"];
function analyse(pw) {
  if (!pw) return null;
  const low = pw.toLowerCase(), tips = [];
  let pool = 0; if (/[a-z]/.test(pw)) pool += 26; if (/[A-Z]/.test(pw)) pool += 26; if (/\d/.test(pw)) pool += 10; if (/[^a-zA-Z0-9]/.test(pw)) pool += 33; if (/[^\x00-\x7f]/.test(pw)) pool += 100;
  let bits = pw.length * Math.log2(pool || 1);
  const un = low.replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!|]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/7/g, "t");
  if (COMMON.has(low) || COMMON.has(un) || COMMON.has(un.replace(/\d+$/, ""))) { bits = Math.min(bits, 8); tips.push("This is one of the most common passwords. Attackers try it first."); }
  if (/(.)\1{2,}/.test(pw)) { bits -= 8; tips.push("Avoid repeated characters like “aaa”."); }
  for (const s of SEQS) for (let i = 0; i + 4 <= s.length; i++) if (low.includes(s.slice(i, i + 4)) || low.includes([...s.slice(i, i + 4)].reverse().join(""))) { bits -= 10; tips.push("Avoid keyboard or alphabet runs like “abcd”, “1234” or “qwer”."); i = s.length; }
  if (/(19|20)\d\d/.test(pw)) { bits -= 6; tips.push("Years and dates are easy to guess."); }
  const m = /^([A-Za-z]+)(\d+)([^A-Za-z0-9]{0,2})$/.exec(pw);
  if (m && m[1].length >= 3) { // word + digits + symbol: guessed as dictionary word, then number, then symbol
    const digits = /^(19|20)\d\d$/.test(m[2]) ? 7 : m[2].length * 3.32;
    bits = Math.min(bits, 16 + (m[1].length > 8 ? 4 : 0) + digits + m[3].length * 5 + (/[A-Z]/.test(m[1]) ? 1 : 0));
    tips.push("“Word + numbers + symbol” is the first pattern cracking tools try.");
  }
  if (pw.length < 12) tips.push("Use at least 12 characters. Length matters more than symbols.");
  if (pool <= 36 && pw.length < 16) tips.push("Mix upper and lower case, numbers and symbols, or use a longer passphrase.");
  bits = Math.max(0, Math.round(Math.min(bits, pw.length * 8)));
  return { bits, tips: [...new Set(tips)], score: bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4 };
}
const crack = (bits, rate) => { const s = 2 ** bits / 2 / rate; if (s < 1) return "instantly"; const u = [[3153.6e7, "centuries"], [31536000, "years"], [2592000, "months"], [86400, "days"], [3600, "hours"], [60, "minutes"], [1, "seconds"]]; for (const [d, n] of u) if (s >= d) { const v = s / d; return v > 1e6 ? "longer than the age of the universe" : `${v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString()} ${n}`; } return "instantly"; };
MOUNT["password-strength-checker"] = (root) => {
  const el = add(root, `<div class="ps"><label class="fld wide"><span>Password (checked on this device, never sent or saved)</span><div class="bar"><input type="password" id="pw" value="Summer2024!" autocomplete="off" spellcheck="false" style="flex:1;font-family:var(--f-mono)"><button class="btn" id="eye" type="button">Show</button></div></label>
    <div class="ps-meter"><i id="bar"></i></div><div id="res"></div><pre id="out" class="qr-payload"></pre></div>`);
  const LABEL = ["Very weak", "Weak", "Fair", "Strong", "Very strong"], COL = ["var(--bad)", "#ff8a3d", "var(--warn)", "#7bd65f", "var(--ok)"];
  const run = () => {
    const a = analyse(q(el, "#pw").value);
    if (!a) { q(el, "#res").innerHTML = ""; q(el, "#out").textContent = "Type a password to check it."; q(el, "#bar").style.width = "0"; return; }
    q(el, "#bar").style.cssText = `width:${(a.score + 1) * 20}%;background:${COL[a.score]}`;
    q(el, "#res").innerHTML = tiles([["Strength", LABEL[a.score]], ["Estimated entropy", a.bits + " bits"], ["Online attack (100 guesses/s)", crack(a.bits, 100)], ["Offline, fast hash (100 billion/s)", crack(a.bits, 1e11)]]);
    q(el, "#out").textContent = a.tips.length ? "How to improve it:\n• " + a.tips.join("\n• ") : "Looks good. Use it for one site only, and keep it in a password manager.";
  };
  q(el, "#pw").oninput = run;
  q(el, "#eye").onclick = () => { const i = q(el, "#pw"); i.type = i.type === "password" ? "text" : "password"; q(el, "#eye").textContent = i.type === "password" ? "Show" : "Hide"; };
  run();
};
