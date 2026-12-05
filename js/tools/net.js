// Network and permissions calculators: IPv4 CIDR, subnet splitting, range→CIDR,
// IP address formats, IPv6 compress/expand, chmod.
import { html, esc, copy, store, debounce } from "../ui.js";

// ---------- IPv4 ----------
export function ip2n(s) {
  const p = s.trim().split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) throw new Error(`"${s.trim()}" is not a valid IPv4 address`);
  return p.reduce((a, x) => a * 256 + +x, 0);
}
export const n2ip = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
const maskOf = (bits) => (bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0);
function parseCidr(s) {
  const m = s.trim().match(/^([\d.]+)(?:\s*\/\s*(\d{1,2}))?$|^([\d.]+)\s+([\d.]+)$/);
  if (!m) throw new Error("Use a form like 192.168.1.10/24");
  if (m[3]) { // address + dotted mask
    const mask = ip2n(m[4]);
    const bits = 32 - Math.log2((~mask >>> 0) + 1);
    if (!Number.isInteger(bits)) throw new Error("That subnet mask is not contiguous");
    return [ip2n(m[3]), bits];
  }
  const bits = m[2] == null ? 32 : +m[2];
  if (bits > 32) throw new Error("Prefix length must be 0 to 32");
  return [ip2n(m[1]), bits];
}
function ipClass(n) {
  const a = n >>> 24;
  const priv = (n >>> 24) === 10 || (n >>> 20) === (172 << 4 | 1) || (n >>> 16) === (192 << 8 | 168);
  const special = a === 127 ? "Loopback" : (n >>> 16) === (169 << 8 | 254) ? "Link-local" : a >= 224 && a < 240 ? "Multicast" : (n >>> 22) === (100 << 2 | 1) ? "Carrier-grade NAT (100.64/10)" : priv ? "Private (RFC 1918)" : a === 0 ? "This network" : a >= 240 ? "Reserved" : "Public";
  return special;
}
function cidrInfo(addr, bits) {
  const mask = maskOf(bits), net = (addr & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - bits);
  const hosts = bits >= 31 ? total : total - 2;
  const first = bits >= 31 ? net : net + 1, last = bits >= 31 ? bc : bc - 1;
  return { net, bc, mask, total, hosts, first, last, wildcard: ~mask >>> 0 };
}
export function rangeToCidrs(a, b) {
  if (b < a) [a, b] = [b, a];
  const out = [];
  while (a <= b) {
    let size = 32;
    while (size > 0) {
      const m = maskOf(size - 1);
      if (((a & m) >>> 0) !== a || a + 2 ** (32 - size + 1) - 1 > b) break;
      size--;
    }
    out.push(`${n2ip(a)}/${size}`);
    a += 2 ** (32 - size);
  }
  return out;
}
const bin = (n) => n.toString(2).padStart(32, "0").replace(/(.{8})(?!$)/g, "$1.");

// ---------- IPv6 ----------
function expand6(s) {
  s = s.trim().toLowerCase().replace(/^\[|\]$/g, "");
  let [addr, pre] = s.split("/");
  let tail = [];
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) { const n = ip2n(v4[1]); tail = [(n >>> 16).toString(16), (n & 0xffff).toString(16)]; addr = addr.slice(0, -v4[1].length) + "0:0"; }
  const halves = addr.split("::");
  if (halves.length > 2) throw new Error("“::” may appear only once");
  const h = (x) => (x ? x.split(":") : []);
  let groups = halves.length === 2 ? [...h(halves[0]), ...Array(8 - h(halves[0]).length - h(halves[1]).length).fill("0"), ...h(halves[1])] : h(addr);
  if (v4) groups.splice(-2, 2, ...tail);
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) throw new Error("Not a valid IPv6 address");
  const bits = pre == null ? 128 : +pre;
  if (!(bits >= 0 && bits <= 128)) throw new Error("Prefix must be 0 to 128");
  return { groups: groups.map((g) => g.padStart(4, "0")), bits };
}
function compress6(groups) {
  const g = groups.map((x) => x.replace(/^0+(?=.)/, ""));
  let best = [-1, 0], cur = [-1, 0];
  g.forEach((x, i) => {
    if (x === "0") { if (cur[0] < 0) cur = [i, 0]; cur[1]++; if (cur[1] > best[1]) best = [...cur]; } else cur = [-1, 0];
  });
  if (best[1] < 2) return g.join(":");
  return (g.slice(0, best[0]).join(":") + "::" + g.slice(best[0] + best[1]).join(":")).replace(/^:::/, "::");
}
const big6 = (groups) => BigInt("0x" + groups.join(""));
const groups6 = (n) => n.toString(16).padStart(32, "0").match(/.{4}/g);

// ---------- views ----------
const kv = (rows) => `<table class="kv">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td class="mono">${esc(v)}</td><td><button class="btn sm ghost" data-copy="${esc(v)}">Copy</button></td></tr>`).join("")}</table>`;
function inputView(root, { label, value, key, render, extra = "" }) {
  const el = html(`<div><label class="fld wide"><span>${label}</span><input id="v" class="mono" spellcheck="false" autocomplete="off" value="${esc(store.get("in:" + key, value))}"></label>${extra}<div id="o" aria-live="polite"></div></div>`);
  root.appendChild(el);
  const o = el.querySelector("#o");
  const run = () => {
    const v = el.querySelector("#v").value;
    store.set("in:" + key, v);
    try { o.innerHTML = render(v, el); } catch (e) { o.innerHTML = `<p class="status bad">✗ ${esc(e.message)}</p>`; }
  };
  el.addEventListener("input", debounce(run, 80));
  el.addEventListener("change", run);
  el.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  run();
}

const VIEWS = {
  "subnet-cidr-calculator": (root) => inputView(root, { label: "IPv4 address with prefix or mask (e.g. 10.20.30.40/22 or 192.168.1.5 255.255.255.0)", value: "192.168.10.77/26", key: "cidr", render: (v) => {
    const [a, b] = parseCidr(v); const i = cidrInfo(a, b);
    return `<div class="tiles"><div class="tile"><b>${i.hosts.toLocaleString()}</b><span>usable hosts</span></div><div class="tile"><b>/${b}</b><span>prefix</span></div><div class="tile"><b>${ipClass(a)}</b><span>address type</span></div></div>` +
      kv([["Network", `${n2ip(i.net)}/${b}`], ["Netmask", n2ip(i.mask)], ["Wildcard", n2ip(i.wildcard)], ["Broadcast", n2ip(i.bc)], ["First host", n2ip(i.first)], ["Last host", n2ip(i.last)], ["Total addresses", i.total.toLocaleString()], ["Host range", `${n2ip(i.first)} – ${n2ip(i.last)}`], ["Binary address", bin(a)], ["Binary mask", bin(i.mask)], ["Reverse DNS zone", n2ip(i.net).split(".").slice(0, Math.max(1, Math.floor(b / 8))).reverse().join(".") + ".in-addr.arpa"]]);
  } }),
  "subnet-splitter": (root) => inputView(root, { label: "Network to split", value: "10.0.0.0/22", key: "split", extra: `<div class="ctrls"><label class="fld"><span>New prefix length</span><input type="number" id="np" min="1" max="32" value="24"></label></div>`, render: (v, el) => {
    const [a, b] = parseCidr(v); const np = +el.querySelector("#np").value;
    if (np <= b || np > 32) throw new Error(`New prefix must be between /${b + 1} and /32`);
    const n = 2 ** (np - b); if (n > 4096) throw new Error(`That makes ${n.toLocaleString()} subnets. Pick a shorter prefix (4,096 max).`);
    const base = cidrInfo(a, b).net, size = 2 ** (32 - np);
    const rows = Array.from({ length: n }, (_, k) => { const i = cidrInfo(base + k * size, np); return `<tr><td>${k + 1}</td><td class="mono">${n2ip(i.net)}/${np}</td><td class="mono">${n2ip(i.first)} – ${n2ip(i.last)}</td><td class="mono">${n2ip(i.bc)}</td><td>${i.hosts.toLocaleString()}</td></tr>`; });
    const list = Array.from({ length: n }, (_, k) => `${n2ip(base + k * size)}/${np}`).join("\n");
    return `<p class="status ok">✓ ${n} subnets of ${size.toLocaleString()} addresses <button class="btn sm" data-copy="${esc(list)}">Copy list</button></p><div class="scroll"><table class="grid"><thead><tr><th>#</th><th>Subnet</th><th>Hosts</th><th>Broadcast</th><th>Usable</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  } }),
  "ip-range-to-cidr": (root) => inputView(root, { label: "IP range (start – end)", value: "192.168.1.10 - 192.168.1.100", key: "range", render: (v) => {
    const m = v.split(/\s*(?:-|–|to|\s)\s*/).filter(Boolean);
    if (m.length !== 2) throw new Error("Enter two addresses, like 10.0.0.5 - 10.0.0.70");
    const list = rangeToCidrs(ip2n(m[0]), ip2n(m[1]));
    return `<p class="status ok">✓ ${list.length} CIDR block${list.length === 1 ? "" : "s"} cover exactly this range <button class="btn sm" data-copy="${esc(list.join("\n"))}">Copy</button></p><pre class="mono">${esc(list.join("\n"))}</pre>`;
  } }),
  "ip-address-converter": (root) => inputView(root, { label: "IPv4 address, integer, or hex (0xC0A80101)", value: "192.168.1.1", key: "ipconv", render: (v) => {
    const t = v.trim();
    const n = /^0x[0-9a-f]+$/i.test(t) ? parseInt(t, 16) : /^\d+$/.test(t) ? +t : ip2n(t);
    if (!(n >= 0 && n <= 0xffffffff)) throw new Error("Out of IPv4 range");
    return kv([["Dotted decimal", n2ip(n)], ["Integer", String(n)], ["Hex", "0x" + n.toString(16).toUpperCase().padStart(8, "0")], ["Dotted hex", n2ip(n).split(".").map((x) => (+x).toString(16).padStart(2, "0")).join(".")], ["Binary", bin(n)], ["Octal (dotted)", n2ip(n).split(".").map((x) => "0" + (+x).toString(8)).join(".")], ["IPv4-mapped IPv6", "::ffff:" + n2ip(n)], ["IPv4-mapped IPv6 (hex)", "::ffff:" + (n >>> 16).toString(16) + ":" + (n & 0xffff).toString(16)], ["Type", ipClass(n)], ["Reverse DNS", n2ip(n).split(".").reverse().join(".") + ".in-addr.arpa"]]);
  } }),
  "ipv6-calculator": (root) => inputView(root, { label: "IPv6 address, optionally with a prefix", value: "2001:db8:0:0:8:800:200c:417a/64", key: "ipv6", render: (v) => {
    const { groups, bits } = expand6(v);
    const n = big6(groups), mask = bits === 0 ? 0n : ((1n << 128n) - 1n) ^ ((1n << BigInt(128 - bits)) - 1n);
    const net = n & mask, last = net | (((1n << 128n) - 1n) ^ mask);
    const type = groups[0].startsWith("fe8") ? "Link-local" : /^f[cd]/.test(groups[0]) ? "Unique local (private)" : groups[0].startsWith("ff") ? "Multicast" : n === 1n ? "Loopback" : groups[0] === "2001" && groups[1] === "0db8" ? "Documentation" : groups.slice(0, 6).join("") === "00000000000000000000ffff" ? "IPv4-mapped" : "Global unicast";
    return kv([["Compressed", compress6(groups) + (bits < 128 ? "/" + bits : "")], ["Expanded", groups.join(":")], ["Network", compress6(groups6(net)) + "/" + bits], ["First address", compress6(groups6(net))], ["Last address", compress6(groups6(last))], ["Addresses in prefix", bits >= 64 ? (2n ** BigInt(128 - bits)).toLocaleString() : `2^${128 - bits}`], ["Type", type], ["Reverse DNS", groups.join("").split("").reverse().join(".") + ".ip6.arpa"]]);
  } }),
  "chmod-calculator": (root) => {
    const who = ["Owner", "Group", "Others"], what = [["r", 4, "Read"], ["w", 2, "Write"], ["x", 1, "Execute"]];
    const el = html(`<div><div class="scroll"><table class="grid chmod"><thead><tr><th></th>${what.map((w) => `<th>${w[2]}</th>`).join("")}</tr></thead><tbody>${who.map((w, i) => `<tr><th>${w}</th>${what.map((p) => `<td><input type="checkbox" data-i="${i}" data-v="${p[1]}" aria-label="${w} ${p[2]}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="ctrls"><label class="fld"><span>Octal</span><input id="oct" class="mono" value="${esc(store.get("in:chmod", "755"))}" size="6"></label><label class="fld"><span>Symbolic</span><input id="sym" class="mono" size="12"></label>
      <label class="fld chk"><input type="checkbox" id="suid"><span>setuid</span></label><label class="fld chk"><input type="checkbox" id="sgid"><span>setgid</span></label><label class="fld chk"><input type="checkbox" id="sticky"><span>sticky</span></label></div><div id="o"></div></div>`);
    root.appendChild(el);
    const $ = (q) => el.querySelector(q), boxes = [...el.querySelectorAll("[data-i]")];
    const fromBoxes = () => { const d = [0, 0, 0]; for (const b of boxes) if (b.checked) d[b.dataset.i] += +b.dataset.v; const s = ($("#suid").checked ? 4 : 0) + ($("#sgid").checked ? 2 : 0) + ($("#sticky").checked ? 1 : 0); return (s ? String(s) : "") + d.join(""); };
    const setOct = (o) => {
      if (!/^[0-7]{3,4}$/.test(o)) return false;
      const d = o.padStart(4, "0").split("").map(Number);
      $("#suid").checked = !!(d[0] & 4); $("#sgid").checked = !!(d[0] & 2); $("#sticky").checked = !!(d[0] & 1);
      for (const b of boxes) b.checked = !!(d[+b.dataset.i + 1] & +b.dataset.v);
      return true;
    };
    const sym = () => {
      const d = fromBoxes().padStart(4, "0").split("").map(Number);
      return [1, 2, 3].map((i) => {
        let s = (d[i] & 4 ? "r" : "-") + (d[i] & 2 ? "w" : "-");
        const x = d[i] & 1, sp = i === 1 ? d[0] & 4 : i === 2 ? d[0] & 2 : d[0] & 1;
        return s + (sp ? (i === 3 ? (x ? "t" : "T") : x ? "s" : "S") : x ? "x" : "-");
      }).join("");
    };
    const render = (skip) => {
      const o = fromBoxes();
      if (skip !== "oct") $("#oct").value = o;
      if (skip !== "sym") $("#sym").value = sym();
      store.set("in:chmod", o);
      const umask = (0o777 & ~parseInt(o.slice(-3), 8)).toString(8).padStart(3, "0");
      $("#o").innerHTML = kv([["Command", `chmod ${o} file`], ["ls -l shows", "-" + sym()], ["Symbolic command", `chmod u=${sym().slice(0, 3).replace(/-/g, "")},g=${sym().slice(3, 6).replace(/-/g, "")},o=${sym().slice(6).replace(/-/g, "")} file`], ["Matching umask", umask]]);
    };
    el.addEventListener("change", (e) => { if (e.target.type === "checkbox") render(); });
    $("#oct").addEventListener("input", () => { if (setOct($("#oct").value.trim())) render("oct"); });
    $("#sym").addEventListener("input", () => {
      const s = $("#sym").value.trim().replace(/^[-dl]/, (m) => ($("#sym").value.trim().length === 10 ? "" : m));
      if (!/^[-r][-w][-xsS][-r][-w][-xsS][-r][-w][-xtT]$/.test(s)) return;
      const d = [0, 3, 6].map((k) => (s[k] === "r" ? 4 : 0) + (s[k + 1] === "w" ? 2 : 0) + (/[xst]/.test(s[k + 2]) ? 1 : 0));
      const sp = (/[sS]/.test(s[2]) ? 4 : 0) + (/[sS]/.test(s[5]) ? 2 : 0) + (/[tT]/.test(s[8]) ? 1 : 0);
      setOct((sp ? String(sp) : "") + d.join(""));
      render("sym");
    });
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
    setOct($("#oct").value); render();
  },
};
export const IMPLEMENTED = Object.keys(VIEWS);
export default function mount(root, { tool }) { VIEWS[tool.id](root); }
