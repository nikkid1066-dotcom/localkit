// Searchable references and inspectors: HTTP status codes, HTTP headers, MIME types, ASCII table,
// git commands, User-Agent parsing, browser info and keyboard events.
import { html, esc, copy, debounce } from "../ui.js";

const STATUS = `100 Continue|The server got the request headers; send the body.
101 Switching Protocols|Upgrading the connection, e.g. to WebSocket.
103 Early Hints|Preload hints sent before the final response.
200 OK|The request succeeded.
201 Created|A new resource was created; see the Location header.
202 Accepted|Accepted for processing, which has not finished.
204 No Content|Success with no body, common for DELETE and PUT.
206 Partial Content|A byte range was returned (video seeking, resumable downloads).
301 Moved Permanently|The URL changed for good; update links. Search engines pass ranking.
302 Found|Temporary redirect. Browsers may switch POST to GET.
303 See Other|Redirect to a GET, typically after a form POST.
304 Not Modified|The cached copy is still fresh (ETag / If-Modified-Since).
307 Temporary Redirect|Temporary redirect that keeps the method and body.
308 Permanent Redirect|Permanent redirect that keeps the method and body.
400 Bad Request|Malformed syntax or invalid input.
401 Unauthorized|Missing or invalid credentials; really "unauthenticated".
402 Payment Required|Reserved; some APIs use it for billing limits.
403 Forbidden|Authenticated, but not allowed to access this.
404 Not Found|No resource at this URL.
405 Method Not Allowed|The URL exists but not for this HTTP method; see Allow.
406 Not Acceptable|Can't produce a format matching the Accept header.
408 Request Timeout|The client took too long to send the request.
409 Conflict|Conflicts with the current state, e.g. an edit collision.
410 Gone|Removed permanently, with no forwarding address.
411 Length Required|Content-Length header is needed.
412 Precondition Failed|An If-Match / If-Unmodified-Since condition failed.
413 Content Too Large|The body is bigger than the server accepts.
414 URI Too Long|The URL is too long, often an oversized query string.
415 Unsupported Media Type|The body's Content-Type isn't supported.
416 Range Not Satisfiable|The requested byte range is outside the file.
418 I'm a teapot|An April Fools' joke from RFC 2324, still recognised.
422 Unprocessable Content|Well-formed but semantically invalid, e.g. validation errors.
425 Too Early|Refused to process a request that might be replayed.
426 Upgrade Required|Switch to a different protocol, e.g. TLS.
428 Precondition Required|The server requires a conditional request.
429 Too Many Requests|Rate limited; check Retry-After.
431 Request Header Fields Too Large|Headers (often cookies) are too big.
451 Unavailable For Legal Reasons|Blocked for legal reasons.
500 Internal Server Error|A generic server-side failure.
501 Not Implemented|The server doesn't support this functionality.
502 Bad Gateway|A proxy got an invalid response from upstream.
503 Service Unavailable|Overloaded or down for maintenance; see Retry-After.
504 Gateway Timeout|A proxy timed out waiting for upstream.
505 HTTP Version Not Supported|The HTTP version isn't supported.
507 Insufficient Storage|The server can't store what's needed.
508 Loop Detected|Infinite loop while processing (WebDAV).
511 Network Authentication Required|Log in to the network first, e.g. a captive portal.`;

const HEADERS = `Accept|Request|Media types the client can handle, e.g. application/json.
Accept-Encoding|Request|Compression the client supports: gzip, br, zstd.
Accept-Language|Request|Preferred languages, e.g. en-US,en;q=0.9.
Authorization|Request|Credentials, e.g. Bearer <token> or Basic <base64>.
Cache-Control|Both|Caching rules: no-store, no-cache, max-age=3600, immutable.
Content-Disposition|Response|inline or attachment; filename="report.pdf".
Content-Encoding|Response|Compression applied to the body: gzip, br.
Content-Length|Both|Body size in bytes.
Content-Security-Policy|Response|Restricts where scripts, styles and frames may load from.
Content-Type|Both|Media type of the body, e.g. application/json; charset=utf-8.
Cookie|Request|Cookies previously set by the server.
Cross-Origin-Opener-Policy|Response|Isolates the browsing context (needed for SharedArrayBuffer).
Cross-Origin-Embedder-Policy|Response|require-corp; with COOP enables cross-origin isolation.
Access-Control-Allow-Origin|Response|CORS: which origins may read the response.
Access-Control-Allow-Methods|Response|CORS preflight: allowed methods.
Access-Control-Allow-Headers|Response|CORS preflight: allowed request headers.
Access-Control-Allow-Credentials|Response|CORS: allow cookies/auth on cross-origin requests.
ETag|Response|Version identifier used for conditional requests.
Expires|Response|Legacy absolute cache expiry date.
Host|Request|The domain (and port) being requested.
If-Match|Request|Only proceed if the ETag matches (safe updates).
If-None-Match|Request|Return 304 if the ETag still matches.
If-Modified-Since|Request|Return 304 if not changed since this date.
Last-Modified|Response|When the resource last changed.
Location|Response|Redirect target, or the URL of a created resource.
Origin|Request|The origin that started a cross-origin request.
Permissions-Policy|Response|Enables or disables browser features (camera, geolocation…).
Range|Request|Ask for part of a resource, e.g. bytes=0-1023.
Referer|Request|The page that linked here (spelling is historic).
Referrer-Policy|Response|How much referrer info to send: strict-origin-when-cross-origin.
Retry-After|Response|Seconds or a date to wait before retrying (429, 503).
Server|Response|Server software name; often hidden for security.
Set-Cookie|Response|Sets a cookie; use Secure; HttpOnly; SameSite=Lax.
Strict-Transport-Security|Response|HSTS: always use HTTPS, e.g. max-age=31536000; includeSubDomains.
Transfer-Encoding|Response|chunked: body is streamed in pieces.
User-Agent|Request|Identifies the client software.
Vary|Response|Which request headers change the response (affects caching).
WWW-Authenticate|Response|How to authenticate, sent with 401.
X-Content-Type-Options|Response|nosniff: don't guess the MIME type.
X-Frame-Options|Response|DENY or SAMEORIGIN; legacy clickjacking protection.
X-Forwarded-For|Request|Original client IP when behind proxies.`;

const MIME = `html htm|text/html;css|text/css;js mjs|text/javascript;json|application/json;jsonld|application/ld+json;xml|application/xml;txt|text/plain;csv|text/csv;tsv|text/tab-separated-values;md|text/markdown;yaml yml|application/yaml;ics|text/calendar;vcf|text/vcard;rtf|application/rtf;pdf|application/pdf;zip|application/zip;gz|application/gzip;tar|application/x-tar;7z|application/x-7z-compressed;rar|application/vnd.rar;bz2|application/x-bzip2;xz|application/x-xz;wasm|application/wasm;png|image/png;jpg jpeg|image/jpeg;gif|image/gif;webp|image/webp;avif|image/avif;svg|image/svg+xml;ico|image/vnd.microsoft.icon;bmp|image/bmp;tif tiff|image/tiff;heic|image/heic;heif|image/heif;jxl|image/jxl;mp3|audio/mpeg;wav|audio/wav;ogg oga|audio/ogg;opus|audio/opus;flac|audio/flac;m4a|audio/mp4;aac|audio/aac;weba|audio/webm;mid midi|audio/midi;mp4 m4v|video/mp4;webm|video/webm;ogv|video/ogg;mov|video/quicktime;mkv|video/x-matroska;avi|video/x-msvideo;3gp|video/3gpp;woff|font/woff;woff2|font/woff2;ttf|font/ttf;otf|font/otf;doc|application/msword;docx|application/vnd.openxmlformats-officedocument.wordprocessingml.document;xls|application/vnd.ms-excel;xlsx|application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;ppt|application/vnd.ms-powerpoint;pptx|application/vnd.openxmlformats-officedocument.presentationml.presentation;odt|application/vnd.oasis.opendocument.text;ods|application/vnd.oasis.opendocument.spreadsheet;odp|application/vnd.oasis.opendocument.presentation;epub|application/epub+zip;apk|application/vnd.android.package-archive;exe dll|application/vnd.microsoft.portable-executable;sh|application/x-sh;bin|application/octet-stream;webmanifest|application/manifest+json;rss|application/rss+xml;atom|application/atom+xml;sql|application/sql;graphql gql|application/graphql;toml|application/toml;ts|video/mp2t (or TypeScript: text/typescript);py|text/x-python;php|application/x-httpd-php;jar|application/java-archive;psd|image/vnd.adobe.photoshop;ai eps|application/postscript;dmg|application/x-apple-diskimage;iso|application/x-iso9660-image`
  .split(";").map((x) => { const [e, m] = x.split("|"); return [e.split(" "), m]; });

const GIT = `Start|git init|Create a new repository in this folder.
Start|git clone <url>|Copy a remote repository.
Daily|git status|See changed, staged and untracked files.
Daily|git add -p|Stage changes hunk by hunk.
Daily|git commit -m "message"|Commit staged changes.
Daily|git commit --amend|Change the last commit (message or content) before pushing.
Daily|git pull --rebase|Get remote changes and replay yours on top.
Daily|git push -u origin <branch>|Push a new branch and track it.
Branches|git switch -c <branch>|Create and switch to a new branch.
Branches|git switch <branch>|Switch branches.
Branches|git branch -d <branch>|Delete a merged branch.
Branches|git merge <branch>|Merge a branch into the current one.
Branches|git rebase main|Replay your branch on top of main.
Inspect|git log --oneline --graph --all|Compact history graph.
Inspect|git diff|Unstaged changes.
Inspect|git diff --staged|Staged changes.
Inspect|git blame <file>|Who changed each line.
Inspect|git show <commit>|One commit's changes.
Stash|git stash push -m "wip"|Shelve uncommitted work.
Stash|git stash pop|Restore the latest stash.
Undo|git restore <file>|Discard unstaged changes to a file.
Undo|git restore --staged <file>|Unstage a file, keeping the changes.
Undo|git reset --soft HEAD~1|Undo the last commit, keep changes staged.
Undo|git reset --hard HEAD~1|Delete the last commit and its changes (careful).
Undo|git revert <commit>|New commit that undoes an old one (safe on shared branches).
Undo|git reflog|Find "lost" commits after a bad reset or rebase.
Undo|git checkout <commit> -- <file>|Restore a file from an older commit.
Undo|git clean -fd|Delete untracked files and folders (careful).
Remote|git remote -v|List remotes.
Remote|git fetch --prune|Update remote branches, removing deleted ones.
Remote|git push --force-with-lease|Force-push only if nobody else pushed.
Tags|git tag -a v1.0.0 -m "v1.0.0"|Create an annotated tag.
Tags|git push --tags|Push tags.
Fix|git cherry-pick <commit>|Apply one commit onto this branch.
Fix|git rebase -i HEAD~3|Squash, reorder or edit recent commits.
Fix|git bisect start|Binary-search for the commit that broke something.`;

const CTRL = ["NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "TAB", "LF", "VT", "FF", "CR", "SO", "SI", "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US"];

function searchTable(root, { placeholder, rows, head, render, filterText }) {
  const el = html(`<div><label class="fld wide"><span>Search</span><input id="f" type="search" placeholder="${esc(placeholder)}" autocomplete="off"></label><p class="status" id="n"></p><div class="scroll"><table class="grid"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody id="b"></tbody></table></div></div>`);
  root.appendChild(el);
  const run = () => {
    const q = el.querySelector("#f").value.trim().toLowerCase();
    const list = rows.filter((r) => !q || filterText(r).toLowerCase().includes(q));
    el.querySelector("#n").textContent = `${list.length} of ${rows.length}`;
    el.querySelector("#b").innerHTML = list.map(render).join("") || `<tr><td colspan="${head.length}">No matches</td></tr>`;
  };
  el.addEventListener("input", debounce(run, 60));
  el.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  run();
}

export function parseUA(ua) {
  const m = (re) => (ua.match(re) || [])[1];
  let browser = "Unknown", version = "";
  for (const [name, re] of [["Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/], ["Opera", /OPR\/([\d.]+)/], ["Samsung Internet", /SamsungBrowser\/([\d.]+)/], ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/], ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/], ["Safari", /Version\/([\d.]+).*Safari/], ["Internet Explorer", /(?:MSIE |rv:)([\d.]+)\) like Gecko|MSIE ([\d.]+)/]]) {
    const v = m(re); if (v) { browser = name; version = v; break; }
  }
  const engine = /Gecko\/\d/.test(ua) && /Firefox/.test(ua) ? "Gecko" : /AppleWebKit/.test(ua) ? (/Chrome|CriOS|Edg|OPR/.test(ua) && !/iPhone|iPad/.test(ua) ? "Blink" : "WebKit") : /Trident/.test(ua) ? "Trident" : "Unknown";
  let os = "Unknown";
  if (/Windows NT 10/.test(ua)) os = "Windows 10/11"; else if (/Windows NT ([\d.]+)/.test(ua)) os = "Windows NT " + m(/Windows NT ([\d.]+)/);
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS " + (m(/OS (\d+[_\d]*)/) || "").replace(/_/g, ".");
  else if (/Android/.test(ua)) os = "Android " + (m(/Android ([\d.]+)/) || "");
  else if (/Mac OS X/.test(ua)) os = "macOS " + (m(/Mac OS X (\d+[_.\d]*)/) || "").replace(/_/g, ".");
  else if (/CrOS/.test(ua)) os = "ChromeOS"; else if (/Linux/.test(ua)) os = "Linux";
  const device = /iPad|Tablet|SM-T/.test(ua) ? "Tablet" : /Mobi|iPhone|Android.*Mobile/.test(ua) ? "Mobile" : /bot|crawl|spider|slurp/i.test(ua) ? "Bot" : "Desktop";
  const model = m(/Android [\d.]+; ([^;)]+?)(?: Build|\))/) || m(/\((iPhone|iPad|iPod)/) || "";
  return { browser, version, engine, os: os.trim(), device, model, bot: /bot|crawl|spider|slurp|bingpreview/i.test(ua) };
}

const VIEWS = {
  "http-status-codes": (root) => searchTable(root, { placeholder: "e.g. 404, redirect, rate limit", head: ["Code", "Name", "Meaning"], rows: STATUS.split("\n").map((l) => { const [a, d] = l.split("|"); return [a.slice(0, 3), a.slice(4), d]; }), filterText: (r) => r.join(" "),
    render: ([c, n, d]) => `<tr><td class="mono"><span class="pill ${c[0] === "2" ? "ok" : c[0] === "4" ? "warn" : c[0] === "5" ? "bad" : ""}">${c}</span></td><td><b>${esc(n)}</b></td><td>${esc(d)}</td></tr>` }),
  "http-headers-reference": (root) => searchTable(root, { placeholder: "e.g. cache, cors, cookie", head: ["Header", "Sent in", "What it does"], rows: HEADERS.split("\n").map((l) => l.split("|")), filterText: (r) => r.join(" "),
    render: ([h, w, d]) => `<tr><td class="mono"><b>${esc(h)}</b></td><td>${w}</td><td>${esc(d)}</td></tr>` }),
  "mime-type-lookup": (root) => searchTable(root, { placeholder: "Extension (pdf, .webp) or type (image/)", head: ["Extension", "MIME type", ""], rows: MIME, filterText: ([e, m]) => e.map((x) => "." + x).join(" ") + " " + m,
    render: ([e, mt]) => `<tr><td class="mono">${e.map((x) => "." + x).join(" ")}</td><td class="mono">${esc(mt)}</td><td><button class="btn sm ghost" data-copy="${esc(mt.split(" ")[0])}">Copy</button></td></tr>` }),
  "git-command-reference": (root) => searchTable(root, { placeholder: "e.g. undo, branch, stash", head: ["Topic", "Command", "What it does"], rows: GIT.split("\n").map((l) => l.split("|")), filterText: (r) => r.join(" "),
    render: ([t, c, d]) => `<tr><td>${t}</td><td><button class="btn sm ghost mono" data-copy="${esc(c)}" title="Copy">${esc(c)}</button></td><td>${esc(d)}</td></tr>` }),
  "ascii-table": (root) => searchTable(root, { placeholder: "Character, name or number", head: ["Char", "Dec", "Hex", "Oct", "Binary", "HTML"], rows: Array.from({ length: 128 }, (_, i) => i), filterText: (i) => `${i < 32 ? CTRL[i] : i === 127 ? "DEL" : i === 32 ? "space" : String.fromCharCode(i)} ${i} ${i.toString(16)} 0x${i.toString(16)}`,
    render: (i) => `<tr><td class="mono"><b>${i < 32 ? CTRL[i] : i === 127 ? "DEL" : i === 32 ? "SP" : esc(String.fromCharCode(i))}</b></td><td class="mono">${i}</td><td class="mono">0x${i.toString(16).toUpperCase().padStart(2, "0")}</td><td class="mono">${i.toString(8).padStart(3, "0")}</td><td class="mono">${i.toString(2).padStart(8, "0")}</td><td class="mono">&amp;#${i};</td></tr>` }),
  "user-agent-inspector": (root) => {
    const el = html(`<div><label class="fld wide"><span>User-Agent string (yours is filled in)</span><textarea id="ua" rows="3" class="mono" spellcheck="false">${esc(navigator.userAgent)}</textarea></label><div id="o"></div></div>`);
    root.appendChild(el);
    const run = () => { const r = parseUA(el.querySelector("#ua").value); el.querySelector("#o").innerHTML = `<div class="tiles"><div class="tile"><b>${esc(r.browser)}</b><span>browser ${esc(r.version.split(".")[0])}</span></div><div class="tile"><b>${esc(r.os)}</b><span>operating system</span></div><div class="tile"><b>${esc(r.device)}</b><span>device${r.model ? " · " + esc(r.model) : ""}</span></div><div class="tile"><b>${esc(r.engine)}</b><span>engine</span></div></div><table class="kv"><tr><th>Full browser version</th><td class="mono">${esc(r.version || "?")}</td></tr><tr><th>Looks like a bot</th><td>${r.bot ? "Yes" : "No"}</td></tr></table>`; };
    el.addEventListener("input", run); run();
  },
  "browser-info": (root) => {
    const n = navigator, s = screen;
    const feat = (ok) => (ok ? `<span class="pill ok">Yes</span>` : `<span class="pill bad">No</span>`);
    const rows = [["Browser", (() => { const r = parseUA(n.userAgent); return `${r.browser} ${r.version.split(".")[0]} on ${r.os}`; })()], ["Language", n.languages?.join(", ") || n.language], ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone], ["Screen", `${s.width} × ${s.height} at ${devicePixelRatio}× (${Math.round(s.width * devicePixelRatio)} × ${Math.round(s.height * devicePixelRatio)} physical)`], ["Window", `${innerWidth} × ${innerHeight}`], ["Color depth", s.colorDepth + "-bit"], ["CPU threads", n.hardwareConcurrency ?? "hidden"], ["Memory (approx.)", n.deviceMemory ? n.deviceMemory + " GB" : "hidden"], ["Touch points", n.maxTouchPoints], ["Color scheme", matchMedia("(prefers-color-scheme: dark)").matches ? "Dark" : "Light"], ["Reduced motion", matchMedia("(prefers-reduced-motion: reduce)").matches ? "On" : "Off"], ["Online", n.onLine ? "Yes" : "No"], ["Cookies enabled", n.cookieEnabled ? "Yes" : "No"]];
    const feats = [["WebAssembly", typeof WebAssembly === "object"], ["Web Crypto", !!crypto.subtle], ["Web Workers", typeof Worker === "function"], ["Service Workers", "serviceWorker" in n], ["OffscreenCanvas", typeof OffscreenCanvas === "function"], ["WebGL", (() => { try { return !!document.createElement("canvas").getContext("webgl"); } catch { return false; } })()], ["WebGPU", "gpu" in n], ["WebCodecs", typeof VideoEncoder === "function"], ["MediaRecorder", typeof MediaRecorder === "function"], ["File System Access", "showOpenFilePicker" in window], ["Clipboard API", !!n.clipboard], ["IndexedDB", "indexedDB" in window], ["SharedArrayBuffer", typeof SharedArrayBuffer === "function"], ["BarcodeDetector", "BarcodeDetector" in window], ["CompressionStream", typeof CompressionStream === "function"], ["WebP encode", (() => { const c = document.createElement("canvas"); c.width = c.height = 1; return c.toDataURL("image/webp").startsWith("data:image/webp"); })()]];
    root.appendChild(html(`<div><p class="muted">Read from this browser only. Nothing is sent anywhere.</p><table class="kv">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(String(v))}</td></tr>`).join("")}</table><h3>Features LOCALKIT can use here</h3><div class="feats">${feats.map(([k, v]) => `<div class="hrow"><span class="hname">${k}</span><span id="f-${k.replace(/\W/g, "")}">${v == null ? "…" : feat(v)}</span></div>`).join("")}</div></div>`));
  },
  "keyboard-inspector": (root) => {
    const el = html(`<div><div class="keybox" tabindex="0" id="kb" aria-label="Press any key here">Click here, then press any key</div><div id="o" aria-live="polite"><p class="muted">Shows event.key, event.code, the legacy keyCode, key location (left, right, numpad) and modifiers, which is handy when writing keyboard shortcuts.</p></div><h3>History</h3><ol class="genlist" id="h"></ol></div>`);
    root.appendChild(el);
    const kb = el.querySelector("#kb"); kb.focus();
    const hist = [];
    kb.addEventListener("keydown", (e) => {
      if (!["Tab"].includes(e.key) || e.shiftKey) e.preventDefault();
      const mods = ["ctrlKey", "altKey", "shiftKey", "metaKey"].filter((k) => e[k]).map((k) => k.replace("Key", ""));
      const combo = [...mods.map((m) => ({ ctrl: "Ctrl", alt: "Alt", shift: "Shift", meta: "Meta" })[m]), e.key.length === 1 ? e.key.toUpperCase() : e.key].filter((x, i, a) => a.indexOf(x) === i).join(" + ");
      kb.textContent = e.key === " " ? "Space" : e.key;
      el.querySelector("#o").innerHTML = `<table class="kv"><tr><th>event.key</th><td class="mono">${esc(JSON.stringify(e.key))}</td></tr><tr><th>event.code</th><td class="mono">${esc(e.code)}</td></tr><tr><th>Legacy keyCode / which</th><td class="mono">${e.keyCode} / ${e.which}</td></tr><tr><th>Location</th><td>${["Standard", "Left", "Right", "Numpad"][e.location]}</td></tr><tr><th>Modifiers</th><td>${mods.join(", ") || "none"}</td></tr><tr><th>Repeat</th><td>${e.repeat ? "Yes (held down)" : "No"}</td></tr><tr><th>Shortcut</th><td class="mono">${esc(combo)}</td></tr></table>`;
      hist.unshift(`${combo}  ·  code ${e.code}`); hist.length = Math.min(hist.length, 12);
      el.querySelector("#h").innerHTML = hist.map((x) => `<li><code>${esc(x)}</code></li>`).join("");
    });
  },
};
export const IMPLEMENTED = Object.keys(VIEWS);
export default function mount(root, { tool }) { VIEWS[tool.id](root); }
