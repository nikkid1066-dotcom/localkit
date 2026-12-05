// Developer extras: regex pattern library, .gitignore builder, HTTP client, hex viewer, file inspector.
import { html, esc, copy, download, toast, store, bytes, dropzone, debounce } from "../ui.js";
import { detect, extOf, extMatches, entropy } from "../lib/filesig.js";

export const IMPLEMENTED = ["regex-patterns", "gitignore-generator", "http-client", "hex-viewer", "file-inspector"];

export default function mount(root, { tool }) {
  return { "regex-patterns": regexPatterns, "gitignore-generator": gitignore, "http-client": httpClient, "hex-viewer": hexViewer, "file-inspector": fileInspector }[tool.id](root);
}

// ---------- Regex patterns ----------
const PATTERNS = [
  ["Email address", "Contact", String.raw`^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$`, "", "ana@example.com\nbad@\nname.surname+tag@mail.co.uk", "Practical check, not full RFC 5322."],
  ["URL (http/https)", "Web", String.raw`^https?:\/\/[^\s/$.?#].[^\s]*$`, "i", "https://example.com/path?q=1\nftp://nope\nhttp://localhost:8080"],
  ["Domain name", "Web", String.raw`^(?=.{1,253}$)(?!-)(?:[A-Za-z0-9-]{1,63}(?<!-)\.)+[A-Za-z]{2,63}$`, "", "example.com\nsub.domain.co.uk\n-bad.com"],
  ["IPv4 address", "Network", String.raw`^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$`, "", "192.168.1.1\n256.1.1.1\n10.0.0.255"],
  ["IPv6 address (full or compressed)", "Network", String.raw`^(?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}$|^(?:[0-9A-Fa-f]{1,4}:){0,6}[0-9A-Fa-f]{0,4}::(?:[0-9A-Fa-f]{1,4}:){0,6}[0-9A-Fa-f]{0,4}$`, "", "2001:db8::1\n::1\nfe80:0:0:0:200:f8ff:fe21:67cf\n12345::"],
  ["MAC address", "Network", String.raw`^(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$`, "", "00:1A:2B:3C:4D:5E\n00-1a-2b-3c-4d-5e\n001A2B3C4D5E"],
  ["Date YYYY-MM-DD", "Date & time", String.raw`^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$`, "", "2026-12-04\n2026-13-01\n2026-02-30", "Doesn't check month lengths (2026-02-30 passes)."],
  ["Date DD/MM/YYYY", "Date & time", String.raw`^(?:0[1-9]|[12]\d|3[01])\/(?:0[1-9]|1[0-2])\/\d{4}$`, "", "04/12/2026\n31/04/2026\n4/12/2026"],
  ["Time 24h HH:MM(:SS)", "Date & time", String.raw`^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$`, "", "23:59\n24:00\n09:05:30"],
  ["ISO 8601 date-time", "Date & time", String.raw`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$`, "", "2026-12-04T10:30:00Z\n2026-12-04T10:30+05:30\n2026-12-04 10:30"],
  ["Phone (E.164)", "Contact", String.raw`^\+[1-9]\d{6,14}$`, "", "+919876543210\n+14155552671\n09876543210"],
  ["Indian mobile number", "Contact", String.raw`^(?:\+91[\s-]?|0)?[6-9]\d{9}$`, "", "+91 9876543210\n09876543210\n5876543210"],
  ["US phone number", "Contact", String.raw`^(?:\+1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$`, "", "(415) 555-2671\n415.555.2671\n+1 415 555 2671\n555-2671"],
  ["Postal code: India PIN", "Contact", String.raw`^[1-9]\d{5}$`, "", "560001\n056001\n11000"],
  ["Postal code: US ZIP", "Contact", String.raw`^\d{5}(?:-\d{4})?$`, "", "94103\n94103-1234\n9410"],
  ["Postal code: UK", "Contact", String.raw`^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$`, "i", "SW1A 1AA\nEC1A1BB\nW1 1AA"],
  ["Strong password", "Security", String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$`, "", "Tr0ub4dor&3xyz\npassword123\nSh0rt!"],
  ["Username (3–16, letters, digits, _ -)", "Security", String.raw`^[a-zA-Z0-9_-]{3,16}$`, "", "nikki_01\nab\nthis-name-is-way-too-long"],
  ["Hex color", "Design", String.raw`^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$`, "", "#fff\n#4F46E5\n#4F46E580\n#ggg"],
  ["CSS rgb()/rgba()", "Design", String.raw`^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$`, "", "rgb(79, 70, 229)\nrgba(0,0,0,.5)\nrgb(1,2)"],
  ["UUID", "Developer", String.raw`^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`, "i", "3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70\nnot-a-uuid"],
  ["Semantic version", "Developer", String.raw`^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$`, "", "1.2.3\n1.0.0-beta.1+build.5\n01.2.3", "The official regex from semver.org."],
  ["Slug", "Developer", String.raw`^[a-z0-9]+(?:-[a-z0-9]+)*$`, "", "my-blog-post\nMy Post\nbad--slug"],
  ["Git commit SHA", "Developer", String.raw`^[0-9a-f]{7,40}$`, "i", "a1b2c3d\n3f2b8c1e9a4d4c2b8f1e2d3c4b5a6f708e9d0c1b\nxyz1234"],
  ["JWT", "Developer", String.raw`^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$`, "", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig\nnot.a"],
  ["Base64", "Developer", String.raw`^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$`, "", "SGVsbG8=\nSGVsbG8\n!!!"],
  ["HTML tag", "Developer", String.raw`<\/?([a-z][a-z0-9-]*)\b[^>]*>`, "gi", '<div class="a">Hi <b>there</b></div>', "Finds tags in text. Don't parse HTML with regex for anything important."],
  ["Hashtag", "Social", String.raw`(?<!\w)#[\p{L}\p{N}_]+`, "gu", "Loving #LOCALKIT and #privacy_first #2026"],
  ["@mention", "Social", String.raw`(?<![\w@])@[A-Za-z0-9_]{1,30}`, "g", "Thanks @nikki and @local_kit! mail@example.com"],
  ["Credit card (format only)", "Finance", String.raw`^(?:4\d{12}(?:\d{3})?|5[1-5]\d{14}|3[47]\d{13}|6(?:011|5\d{2})\d{12})$`, "", "4111111111111111\n5500000000000004\n1234567890123456", "Checks the shape only. Use the Luhn checker for real validation."],
  ["IBAN", "Finance", String.raw`^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$`, "", "GB82WEST12345698765432\nDE89370400440532013000\nGB82"],
  ["India PAN", "Finance", String.raw`^[A-Z]{5}\d{4}[A-Z]$`, "", "ABCDE1234F\nABCD1234F"],
  ["India GSTIN", "Finance", String.raw`^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$`, "", "27ABCDE1234F1Z5\n27ABCDE1234F1Y5"],
  ["India IFSC", "Finance", String.raw`^[A-Z]{4}0[A-Z0-9]{6}$`, "", "SBIN0001234\nSBIN1001234"],
  ["Price / amount", "Finance", String.raw`^[$€£₹]?\s?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{1,2})?$`, "", "$1,299.99\n₹ 2,50,000\n12.345"],
  ["Number with thousands separators", "Text", String.raw`\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b`, "g", "Sold 1,234 units for 56,789.50 in 2026"],
  ["Duplicate words", "Text", String.raw`\b(\w+)\s+\1\b`, "gi", "This is is a test of the the pattern"],
  ["Trailing whitespace", "Text", String.raw`[ \t]+$`, "gm", "line one   \nline two\t\nline three"],
  ["Empty lines", "Text", String.raw`^\s*$\n`, "gm", "one\n\n\ntwo\n   \nthree"],
  ["Windows file path", "Files", String.raw`^[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\)*[^\\/:*?"<>|\r\n]*$`, "", "C:\\Users\\nikki\\file.txt\nC:/wrong"],
  ["File extension", "Files", String.raw`\.([A-Za-z0-9]{1,8})$`, "", "photo.final.JPG\narchive.tar.gz\nREADME"],
  ["YouTube video ID", "Web", String.raw`(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})`, "", "https://www.youtube.com/watch?v=dQw4w9WgXcQ\nhttps://youtu.be/dQw4w9WgXcQ"],
  ["Query string parameter", "Web", String.raw`[?&]([^=&#]+)=([^&#]*)`, "g", "https://x.test/p?utm_source=mail&id=42#top"],
];

function regexPatterns(root) {
  const cats = [...new Set(PATTERNS.map((p) => p[1]))];
  const el = html(`<div class="dxw">
    <div class="ctrls"><label class="fld grow"><span>Search patterns</span><input id="q" placeholder="email, date, IP…"></label>
      <label class="fld"><span>Category</span><select id="cat"><option value="">All (${PATTERNS.length})</option>${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
      <label class="fld"><span>Copy as</span><select id="as"><option value="js">JavaScript /…/flags</option><option value="raw">Plain pattern</option><option value="py">Python r"…"</option><option value="go">Go regexp</option><option value="php">PHP '/…/'</option><option value="java">Java string</option></select></label></div>
    <div id="out" class="rx-list"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const asCode = (p, f, k) => k === "raw" ? p : k === "py" ? `re.compile(r"${p.replace(/"/g, '\\"')}"${f.includes("i") ? ", re.IGNORECASE" : ""}${f.includes("m") ? (f.includes("i") ? " | re.MULTILINE" : ", re.MULTILINE") : ""})` : k === "go" ? `regexp.MustCompile(\`${f.includes("i") ? "(?i)" : ""}${p}\`)` : k === "php" ? `'/${p.replace(/'/g, "\\'").replace(/\//g, "\\/")}/${f.replace(/g/g, "")}'` : k === "java" ? `Pattern.compile(${JSON.stringify(p)}${f.includes("i") ? ", Pattern.CASE_INSENSITIVE" : ""})` : `/${p.replace(/(?<!\\)\//g, "\\/")}/${f}`;
  const render = () => {
    const q = $("#q").value.trim().toLowerCase(), c = $("#cat").value;
    const list = PATTERNS.map((p, i) => [p, i]).filter(([p]) => (!c || p[1] === c) && (!q || (p[0] + " " + p[1]).toLowerCase().includes(q)));
    $("#out").innerHTML = list.length ? list.map(([[name, cat, pat, flags, sample, note], i]) => `<section class="rx-card" data-i="${i}">
      <header><b>${esc(name)}</b><span class="dx-chip">${esc(cat)}</span><span class="grow"></span><button class="btn sm" data-copy="${i}">Copy</button></header>
      <code class="rx-pat">/${esc(pat)}/${esc(flags)}</code>${note ? `<p class="muted small">${esc(note)}</p>` : ""}
      <label class="fld"><span>Try it (one test per line${flags.includes("g") ? ", matches highlighted" : ""})</span><textarea class="mono rx-try" rows="3" spellcheck="false">${esc(sample)}</textarea></label><div class="rx-res"></div></section>`).join("") : `<p class="muted">No pattern matches "${esc(q)}".</p>`;
    el.querySelectorAll(".rx-card").forEach(test);
  };
  const test = (card) => {
    const [, , pat, flags] = PATTERNS[card.dataset.i], txt = card.querySelector(".rx-try").value, res = card.querySelector(".rx-res");
    try {
      if (flags.includes("g")) {
        const re = new RegExp(pat, flags); let out = "", last = 0, n = 0;
        for (const m of txt.matchAll(re)) { if (!m[0]) continue; out += esc(txt.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`; last = m.index + m[0].length; n++; }
        res.innerHTML = `<div class="rx-hl mono">${out + esc(txt.slice(last))}</div><p class="muted small">${n} match${n === 1 ? "" : "es"}</p>`;
      } else {
        const re = new RegExp(pat, flags.replace("g", ""));
        res.innerHTML = txt.split("\n").filter((l) => l.length).map((l) => { const ok = re.test(l); return `<div class="rx-line ${ok ? "ok" : "no"}"><span>${ok ? "✓" : "✕"}</span><code>${esc(l)}</code></div>`; }).join("");
      }
    } catch (e) { res.innerHTML = `<p class="status bad">${esc(e.message)}</p>`; }
  };
  el.addEventListener("input", (e) => { const card = e.target.closest(".rx-card"); if (card) test(card); else render(); });
  el.addEventListener("change", (e) => { if (e.target.id === "cat") render(); });
  el.addEventListener("click", (e) => { const i = e.target.dataset.copy; if (i == null) return; const p = PATTERNS[i]; copy(asCode(p[2], p[3], $("#as").value)); });
  render();
}

// ---------- .gitignore ----------
const GI = {
  "Node.js": "# Node\nnode_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.pnpm-store/\n.npm/\n.yarn/cache\n.yarn/unplugged\n.yarn/install-state.gz\n*.tsbuildinfo\ncoverage/\n.nyc_output/\ndist/\nbuild/\n.cache/\n.eslintcache\n.env\n.env.*\n!.env.example",
  "Next.js": "# Next.js\n.next/\nout/\nnext-env.d.ts\n.vercel/\n*.pem",
  "Vite / React": "# Vite\ndist/\ndist-ssr/\n*.local\n.vite/",
  "Nuxt / Vue": "# Nuxt\n.nuxt/\n.output/\n.data/\n.nitro/\n.cache/",
  "SvelteKit": "# SvelteKit\n.svelte-kit/\n/package\n/build",
  "Astro": "# Astro\ndist/\n.astro/",
  "Python": "# Python\n__pycache__/\n*.py[cod]\n*$py.class\n*.so\n.Python\nbuild/\ndist/\n*.egg-info/\n.eggs/\n.venv/\nvenv/\nenv/\n.pytest_cache/\n.mypy_cache/\n.ruff_cache/\n.tox/\n.coverage\nhtmlcov/\n.ipynb_checkpoints/\n.env",
  "Django": "# Django\n*.log\nlocal_settings.py\ndb.sqlite3\ndb.sqlite3-journal\nmedia/\nstaticfiles/",
  "Go": "# Go\n*.exe\n*.exe~\n*.dll\n*.so\n*.dylib\n*.test\n*.out\ngo.work\ngo.work.sum\nvendor/\nbin/",
  "Rust": "# Rust\n/target\n**/*.rs.bk\n*.pdb",
  "Java / Gradle / Maven": "# Java\n*.class\n*.jar\n*.war\n*.ear\nhs_err_pid*\n.gradle/\nbuild/\ntarget/\n!gradle/wrapper/gradle-wrapper.jar\nout/",
  "Android": "# Android\n*.apk\n*.aab\n.gradle/\nlocal.properties\n/build\n/captures\n.externalNativeBuild/\n.cxx/\n*.keystore\n!debug.keystore",
  "iOS / Swift": "# Xcode\nbuild/\nDerivedData/\n*.xcuserstate\nxcuserdata/\n*.xcscmblueprint\nPods/\n.swiftpm/\n.build/\nCarthage/Build/\nfastlane/report.xml\nfastlane/screenshots",
  "Flutter / Dart": "# Flutter\n.dart_tool/\n.flutter-plugins\n.flutter-plugins-dependencies\n.packages\n.pub-cache/\n.pub/\nbuild/",
  ".NET / C#": "# .NET\nbin/\nobj/\n*.user\n*.suo\n*.userprefs\n.vs/\n*.nupkg\nTestResults/\n[Dd]ebug/\n[Rr]elease/",
  "PHP / Laravel": "# PHP\n/vendor/\ncomposer.phar\n.phpunit.result.cache\n/node_modules\n/public/hot\n/public/storage\n/storage/*.key\n.env\nHomestead.yaml",
  "Ruby / Rails": "# Ruby\n*.gem\n.bundle/\nvendor/bundle\nlog/*\ntmp/*\n!log/.keep\n!tmp/.keep\nstorage/*\n.byebug_history\nconfig/master.key",
  "Unity": "# Unity\n/[Ll]ibrary/\n/[Tt]emp/\n/[Oo]bj/\n/[Bb]uild/\n/[Bb]uilds/\n/[Ll]ogs/\n/[Uu]ser[Ss]ettings/\n*.csproj\n*.sln\n*.pidb\n*.apk\n*.unitypackage",
  "Terraform": "# Terraform\n.terraform/\n*.tfstate\n*.tfstate.*\ncrash.log\n*.tfvars\n*.tfvars.json\noverride.tf\noverride.tf.json\n.terraformrc\nterraform.rc",
  "Jekyll / Hugo": "# Static sites\n_site/\n.sass-cache/\n.jekyll-cache/\n.jekyll-metadata\n/public/\n/resources/_gen/\n.hugo_build.lock",
  "LaTeX": "# LaTeX\n*.aux\n*.lof\n*.log\n*.lot\n*.fls\n*.out\n*.toc\n*.fmt\n*.fot\n*.cb\n*.cb2\n*.bbl\n*.bcf\n*.blg\n*.run.xml\n*.synctex.gz\n*.fdb_latexmk",
  "VS Code": "# VS Code\n.vscode/*\n!.vscode/settings.json\n!.vscode/tasks.json\n!.vscode/launch.json\n!.vscode/extensions.json\n*.code-workspace\n.history/",
  "JetBrains": "# JetBrains\n.idea/\n*.iml\n*.ipr\n*.iws\nout/",
  "Vim / Emacs": "# Vim / Emacs\n*.swp\n*.swo\n*~\n\\#*\\#\n.\\#*\nSession.vim\n.netrwhist",
  "macOS": "# macOS\n.DS_Store\n.AppleDouble\n.LSOverride\n._*\n.Spotlight-V100\n.Trashes\n.fseventsd",
  "Windows": "# Windows\nThumbs.db\nehthumbs.db\nDesktop.ini\n$RECYCLE.BIN/\n*.lnk",
  "Linux": "# Linux\n*~\n.fuse_hidden*\n.directory\n.Trash-*\n.nfs*",
  "Secrets": "# Secrets (never commit)\n.env\n.env.*\n!.env.example\n*.pem\n*.key\nid_rsa*\nid_ed25519*\n*.p12\n*.pfx\nsecrets.*\ncredentials.json\nservice-account*.json",
  "Logs & temp": "# Logs and temp\n*.log\nlogs/\ntmp/\ntemp/\n*.tmp\n*.bak\n*.orig",
};
function gitignore(root) {
  const saved = store.get("gi:sel", ["Node.js", "VS Code", "macOS", "Windows", "Secrets"]);
  const el = html(`<div class="dxw dx-split"><div><fieldset class="chips-f"><legend>Pick everything your project uses</legend><div class="chips gi-chips">${Object.keys(GI).map((k) => `<label class="chip-t"><input type="checkbox" value="${esc(k)}" ${saved.includes(k) ? "checked" : ""}><span>${esc(k)}</span></label>`).join("")}</div></fieldset>
    <label class="fld wide"><span>Your own lines (added at the end)</span><textarea id="own" class="mono" rows="4" placeholder="uploads/\n*.sqlite">${esc(store.get("gi:own", ""))}</textarea></label>
    <label class="fld chk"><input type="checkbox" id="dedupe" checked><span>Remove duplicate lines</span></label></div>
    <div class="pane"><div class="pane-h"><label for="out">.gitignore</label><span class="pane-a"><span class="muted" id="cnt"></span><button class="btn sm" id="cp">Copy</button><button class="btn sm primary" id="dl">Download</button></span></div><textarea id="out" class="mono" rows="24" readonly spellcheck="false"></textarea></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const build = () => {
    const sel = [...el.querySelectorAll(".gi-chips input:checked")].map((i) => i.value); store.set("gi:sel", sel); store.set("gi:own", $("#own").value);
    const seen = new Set(), dd = $("#dedupe").checked;
    const blocks = sel.map((k) => GI[k].split("\n").filter((l) => { if (!dd || l.startsWith("#") || !l.trim()) return true; if (seen.has(l)) return false; seen.add(l); return true; }).join("\n"));
    if ($("#own").value.trim()) blocks.push("# Project\n" + $("#own").value.trim());
    $("#out").value = blocks.length ? `# .gitignore made with LOCALKIT\n\n${blocks.join("\n\n")}\n` : "";
    $("#cnt").textContent = `${$("#out").value.split("\n").filter((l) => l.trim() && !l.startsWith("#")).length} rules`;
  };
  el.addEventListener("input", build); el.addEventListener("change", build);
  $("#cp").onclick = () => copy($("#out").value); $("#dl").onclick = () => download($("#out").value, ".gitignore");
  build();
}

// ---------- HTTP client ----------
function httpClient(root) {
  const last = store.get("http:last", { m: "GET", url: "https://httpbin.org/get?hello=localkit", h: "Accept: application/json", b: "" });
  const el = html(`<div class="dxw">
    <div class="http-row"><select id="m" aria-label="Method">${["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => `<option ${m === last.m ? "selected" : ""}>${m}</option>`).join("")}</select><input id="url" class="mono" value="${esc(last.url)}" aria-label="URL" spellcheck="false"><button class="btn primary" id="go">Send</button></div>
    <div class="dx-split"><label class="fld wide"><span>Headers (one per line, Name: value)</span><textarea id="h" class="mono" rows="5" spellcheck="false">${esc(last.h)}</textarea></label>
      <label class="fld wide"><span>Body <select id="bt" class="sm-sel"><option value="json">JSON</option><option value="form">Form (a=1&b=2)</option><option value="text">Text</option></select></span><textarea id="b" class="mono" rows="5" spellcheck="false" placeholder='{"name": "LOCALKIT"}'>${esc(last.b)}</textarea></label></div>
    <div class="bar"><label class="fld chk"><input type="checkbox" id="cred"><span>Send cookies (credentials: include)</span></label><button class="btn ghost sm" id="curl">Copy as curl</button><button class="btn ghost sm" id="fetch">Copy as fetch()</button></div>
    <p class="status" id="st" role="status">The request goes straight from your browser to that server. Sites that don't allow cross-origin requests (CORS) will be blocked by the browser; that's the server's choice, not a bug.</p>
    <div id="res" hidden><div class="tiles" id="tl"></div><div class="tabs-row bar"><button class="btn sm" data-tab="body">Body</button><button class="btn sm ghost" data-tab="headers">Headers</button><span class="grow"></span><button class="btn sm ghost" id="cpb">Copy body</button><button class="btn sm ghost" id="dlb">Download</button></div><pre id="out" class="c-code mono"></pre></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const headers = () => { const h = new Headers(); for (const l of $("#h").value.split("\n")) { const i = l.indexOf(":"); if (i > 0) { try { h.append(l.slice(0, i).trim(), l.slice(i + 1).trim()); } catch { throw new Error(`Bad header line: ${l}`); } } } return h; };
  const hasBody = () => !["GET", "HEAD"].includes($("#m").value) && $("#b").value.trim();
  const ctype = () => ({ json: "application/json", form: "application/x-www-form-urlencoded", text: "text/plain" })[$("#bt").value];
  let resp = { body: "", headers: "", blob: null, name: "response.txt" };
  const show = (tab) => { el.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("ghost", b.dataset.tab !== tab)); $("#out").textContent = tab === "headers" ? resp.headers : resp.body; };
  el.addEventListener("click", (e) => { if (e.target.dataset.tab) show(e.target.dataset.tab); });
  $("#go").onclick = async () => {
    const st = $("#st"); let url;
    try { url = new URL($("#url").value.trim()); if (!/^https?:$/.test(url.protocol)) throw 0; } catch { st.className = "status bad"; st.textContent = "Enter a full http:// or https:// URL"; return; }
    store.set("http:last", { m: $("#m").value, url: url.href, h: $("#h").value, b: $("#b").value });
    let h; try { h = headers(); } catch (e) { st.className = "status bad"; st.textContent = e.message; return; }
    if (hasBody() && !h.has("content-type")) h.set("content-type", ctype());
    if (hasBody() && $("#bt").value === "json") { try { JSON.parse($("#b").value); } catch (e) { st.className = "status bad"; st.textContent = "The body isn't valid JSON: " + e.message; return; } }
    st.className = "status"; st.textContent = "Sending…"; $("#go").disabled = true;
    const t0 = performance.now();
    try {
      const r = await fetch(url, { method: $("#m").value, headers: h, body: hasBody() ? $("#b").value : undefined, credentials: $("#cred").checked ? "include" : "omit", redirect: "follow", cache: "no-store" });
      const blob = await r.blob(), ms = performance.now() - t0, ct = r.headers.get("content-type") || "";
      let body = "";
      if (/json|text|xml|javascript|html|csv|yaml/.test(ct) || !ct) { body = await blob.text(); if (/json/.test(ct)) { try { body = JSON.stringify(JSON.parse(body), null, 2); } catch {} } }
      else body = `(${ct}, ${bytes(blob.size)}: binary, use Download)`;
      resp = { body, headers: [...r.headers].map(([k, v]) => `${k}: ${v}`).join("\n") || "(the server exposed no headers to the browser)", blob, name: "response" + (/json/.test(ct) ? ".json" : /html/.test(ct) ? ".html" : /xml/.test(ct) ? ".xml" : /text/.test(ct) ? ".txt" : ".bin") };
      $("#tl").innerHTML = [["Status", `${r.status} ${r.statusText}`], ["Time", `${ms.toFixed(0)} ms`], ["Size", bytes(blob.size)], ["Type", ct.split(";")[0] || "unknown"]].map(([l, v]) => `<div class="tile ${l === "Status" ? (r.ok ? "good" : "badt") : ""}"><b>${esc(v)}</b><span>${l}</span></div>`).join("");
      $("#res").hidden = false; show("body");
      st.className = r.ok ? "status ok" : "status warnc"; st.textContent = `${r.ok ? "✓" : "⚠"} ${r.status} from ${url.host}${r.redirected ? ` (redirected to ${new URL(r.url).host})` : ""}`;
    } catch (e) {
      st.className = "status bad"; st.textContent = `The browser blocked or couldn't reach ${url.host}. Most often the server doesn't allow cross-origin requests (CORS), or it's offline. Try the "Copy as curl" button and run it in a terminal.`;
    } finally { $("#go").disabled = false; }
  };
  const sh = (s) => "'" + s.replace(/'/g, "'\\''") + "'";
  $("#curl").onclick = () => { let h; try { h = headers(); } catch { h = new Headers(); } if (hasBody() && !h.has("content-type")) h.set("content-type", ctype()); copy(`curl -X ${$("#m").value} ${sh($("#url").value.trim())}${[...h].map(([k, v]) => ` \\\n  -H ${sh(`${k}: ${v}`)}`).join("")}${hasBody() ? ` \\\n  --data-raw ${sh($("#b").value)}` : ""}`); };
  $("#fetch").onclick = () => { let h; try { h = headers(); } catch { h = new Headers(); } if (hasBody() && !h.has("content-type")) h.set("content-type", ctype()); const o = { method: $("#m").value, headers: Object.fromEntries(h) }; copy(`const res = await fetch(${JSON.stringify($("#url").value.trim())}, ${JSON.stringify(o, null, 2).replace(/\n}$/, "")}${hasBody() ? `,\n  "body": ${$("#bt").value === "json" ? `JSON.stringify(${$("#b").value.trim()})` : JSON.stringify($("#b").value)}` : ""}\n});\nconst data = await res.${/json/.test(h.get("accept") || "") ? "json" : "text"}();`); };
  $("#cpb").onclick = () => copy(resp.body); $("#dlb").onclick = () => download(resp.blob || resp.body, resp.name, resp.blob?.type || "text/plain");
  $("#url").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#go").click(); });
  // Visible output before the first send, so the page isn't empty.
  $("#res").hidden = false; resp.body = "Press Send to see the response here."; resp.headers = ""; $("#tl").innerHTML = ""; show("body");
}

// ---------- Hex viewer ----------
const SAMPLE_BYTES = () => { const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAPklEQVR4nGNgGAWjYBSMglEwCkbBKBgFo2AUjAJGRkbG/0xQgv8MDAwMjEwMDAwMDP8ZGBj+MzAw/GdgYAAAp7gJBMrK0z8AAAAASUVORK5CYII="), (c) => c.charCodeAt(0)); return new File([png, new TextEncoder().encode("\n\nHello from LOCALKIT. This text sits after the PNG's IEND chunk.")], "sample.png", { type: "image/png" }); };
function hexViewer(root) {
  const el = html(`<div class="dxw"><div class="drop-slot"></div>
    <div class="bar"><button class="btn ghost sm" id="smp">Sample file</button><span class="muted" id="meta"></span></div>
    <div class="ctrls" id="ctl" hidden><label class="fld grow"><span>Find (text, or hex like 89 50 4E 47)</span><input id="find" class="mono"></label><label class="fld"><span>Go to offset (hex 0x1F0 or decimal)</span><input id="goto" class="mono" placeholder="0x0"></label><label class="fld"><span>Bytes per row</span><select id="bpr"><option>8</option><option selected>16</option><option>24</option><option>32</option></select></label></div>
    <p class="status" id="st" role="status"></p>
    <div class="hx-wrap" hidden id="wrap"><div class="hx-view mono" id="out" tabindex="0" aria-label="Hex dump"></div><aside class="hx-insp" id="insp"><b>Inspector</b><p class="muted">Click a byte.</p></aside></div>
    <div class="bar" id="pager" hidden><button class="btn sm ghost" id="prev">◀ Previous</button><span class="muted" id="pg"></span><button class="btn sm ghost" id="next">Next ▶</button><span class="grow"></span><button class="btn sm ghost" id="dlhex">Download hex dump (.txt)</button></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  let u8 = new Uint8Array(), name = "", page = 0, sel = -1, hits = [];
  const ROWS = 32, per = () => +$("#bpr").value * ROWS;
  const hx = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, "0");
  const ch = (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "·");
  const hitSet = () => { const s = new Set(); for (const [a, l] of hits) for (let i = 0; i < l; i++) s.add(a + i); return s; };
  const render = () => {
    const bpr = +$("#bpr").value, start = page * per(), end = Math.min(u8.length, start + per()), hs = hitSet(); let out = "";
    for (let r = start; r < end; r += bpr) {
      let h = "", a = "";
      for (let i = 0; i < bpr; i++) { const k = r + i; if (k < end) { const c = `${k === sel ? " sel" : ""}${hs.has(k) ? " hit" : ""}`; h += `<span data-o="${k}" class="b${c}">${hx(u8[k])}</span>`; a += `<span data-o="${k}" class="a${c}">${esc(ch(u8[k]))}</span>`; } else { h += `<span class="b"> </span>`; } if (i % 8 === 7 && i < bpr - 1) h += `<i></i>`; }
      out += `<div class="hx-row"><span class="off">${hx(r, 8)}</span><span class="hx">${h}</span><span class="asc">${a}</span></div>`;
    }
    $("#out").innerHTML = out; $("#out").style.setProperty("--bpr", bpr);
    const pages = Math.max(1, Math.ceil(u8.length / per())); $("#pg").textContent = `Page ${page + 1} of ${pages}`; $("#prev").disabled = page === 0; $("#next").disabled = page >= pages - 1; $("#pager").hidden = pages < 2 && false;
  };
  const inspect = (o) => {
    sel = o; render(); const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), left = u8.length - o;
    const row = (l, f, need) => (left >= need ? `<tr><th>${l}</th><td class="mono">${esc(String(f()))}</td></tr>` : "");
    $("#insp").innerHTML = `<b>Offset ${o} (0x${hx(o)})</b><table class="kv">${row("Binary", () => u8[o].toString(2).padStart(8, "0"), 1)}${row("uint8 / int8", () => `${u8[o]} / ${dv.getInt8(o)}`, 1)}${row("uint16 LE / BE", () => `${dv.getUint16(o, true)} / ${dv.getUint16(o)}`, 2)}${row("int32 LE / BE", () => `${dv.getInt32(o, true)} / ${dv.getInt32(o)}`, 4)}${row("uint32 LE / BE", () => `${dv.getUint32(o, true)} / ${dv.getUint32(o)}`, 4)}${row("float32 LE", () => dv.getFloat32(o, true).toPrecision(7), 4)}${row("float64 LE", () => dv.getFloat64(o, true).toPrecision(12), 8)}${row("uint64 LE", () => dv.getBigUint64(o, true), 8)}${row("UTF-8 from here", () => new TextDecoder().decode(u8.subarray(o, o + 24)).replace(/[\x00-\x1f]/g, "·"), 1)}${row("Unix time (uint32 LE)", () => new Date(dv.getUint32(o, true) * 1000).toISOString(), 4)}</table>`;
  };
  const find = () => {
    const q = $("#find").value.trim(); hits = []; if (!q) { render(); $("#st").textContent = ""; return; }
    let needle; if (/^([0-9a-f]{2}\s*)+$/i.test(q) && q.replace(/\s/g, "").length % 2 === 0 && /\s|^[0-9A-F]+$/.test(q)) needle = Uint8Array.from(q.replace(/\s/g, "").match(/../g), (h) => parseInt(h, 16)); else needle = new TextEncoder().encode(q);
    outer: for (let i = 0; i <= u8.length - needle.length && hits.length < 10000; i++) { for (let j = 0; j < needle.length; j++) if (u8[i + j] !== needle[j]) continue outer; hits.push([i, needle.length]); }
    $("#st").className = "status"; $("#st").textContent = hits.length ? `${hits.length}${hits.length === 10000 ? "+" : ""} match${hits.length === 1 ? "" : "es"}; first at offset ${hits[0][0]} (0x${hx(hits[0][0])})` : "Not found";
    if (hits.length) { page = Math.floor(hits[0][0] / per()); } render();
  };
  const load = async (file) => {
    if (file.size > 512 * 1024 * 1024) { $("#st").className = "status bad"; $("#st").textContent = "That file is over 512 MB; open a smaller one."; return; }
    name = file.name; u8 = new Uint8Array(await file.arrayBuffer()); page = 0; sel = -1; hits = [];
    const t = detect(u8.subarray(0, 4096), name);
    $("#meta").textContent = `${name} · ${bytes(u8.length)} (${u8.length.toLocaleString()} bytes) · ${t ? t.label : "unknown binary"}`;
    $("#ctl").hidden = $("#wrap").hidden = $("#pager").hidden = false; render(); find();
  };
  dropzone(el.querySelector(".drop-slot"), { label: "Drop any file or choose one", onFiles: (f) => load(f[0]) });
  $("#smp").onclick = () => load(SAMPLE_BYTES());
  load(SAMPLE_BYTES());
  $("#out").addEventListener("click", (e) => { const o = e.target.dataset.o; if (o != null) inspect(+o); });
  $("#find").addEventListener("input", debounce(find, 250));
  $("#goto").addEventListener("change", () => { const v = $("#goto").value.trim(), o = /^0x/i.test(v) ? parseInt(v, 16) : parseInt(v, 10); if (o >= 0 && o < u8.length) { page = Math.floor(o / per()); inspect(o); } });
  $("#bpr").onchange = () => { page = sel >= 0 ? Math.floor(sel / per()) : 0; render(); };
  $("#prev").onclick = () => { page--; render(); }; $("#next").onclick = () => { page++; render(); };
  $("#dlhex").onclick = () => { const bpr = +$("#bpr").value, lim = Math.min(u8.length, 4 * 1024 * 1024); let s = ""; for (let r = 0; r < lim; r += bpr) { const row = u8.subarray(r, Math.min(lim, r + bpr)); s += `${hx(r, 8)}  ${[...row].map((b) => hx(b)).join(" ").padEnd(bpr * 3 - 1)}  |${[...row].map(ch).join("")}|\n`; } if (lim < u8.length) s += `… first 4 MB of ${u8.length} bytes\n`; download(s, name.replace(/\.[^.]+$/, "") + ".hex.txt"); };
}

// ---------- File inspector ----------
function fileInspector(root) {
  const el = html(`<div class="dxw"><div class="drop-slot"></div><div class="bar"><button class="btn ghost sm" id="smp">Sample file</button></div><p class="status" id="st" role="status"></p><div id="res"></div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const hx = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, "0");
  const digest = async (alg, buf) => [...new Uint8Array(await crypto.subtle.digest(alg, buf))].map((b) => hx(b).toLowerCase()).join("");
  const load = async (file) => {
    $("#st").className = "status"; $("#st").textContent = `Reading ${file.name}…`;
    const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf), head = u8.subarray(0, 4096);
    const t = detect(head, file.name), claimed = extOf(file.name), ok = extMatches(claimed, t?.ext);
    const ent = entropy(u8.length > 4e6 ? u8.subarray(0, 4e6) : u8);
    const [sha256, sha1] = u8.length <= 1024 * 1024 * 1024 ? await Promise.all([digest("SHA-256", buf), digest("SHA-1", buf)]) : ["(file too big)", ""];
    const extra = await details(u8, t);
    const flags = [];
    if (!ok) flags.push(`The name says <b>.${esc(claimed)}</b> but the content is <b>${esc(t.label)}</b>. Files with a misleading extension are a common way to hide malware.`);
    if (t?.family === "executable") flags.push("This is a program. Only run it if you trust where it came from.");
    if (/\.(pdf|docx?|xlsx?|jpg|png|txt)\.(exe|scr|bat|cmd|js|vbs|ps1)$/i.test(file.name)) flags.push("Double extension: the real type is the last one.");
    if (extra.risk) flags.push(...extra.risk);
    const entLabel = ent > 7.5 ? "very high: compressed or encrypted" : ent > 6 ? "high: binary or media" : ent > 4 ? "medium: text or mixed" : "low: text or repetitive";
    $("#st").className = flags.length ? "status warnc" : "status ok"; $("#st").textContent = flags.length ? `⚠ ${flags.length} thing${flags.length > 1 ? "s" : ""} to check` : "✓ Nothing unusual found";
    $("#res").innerHTML = `${flags.length ? `<div class="fi-flags">${flags.map((f) => `<p class="warnc">⚠ ${f}</p>`).join("")}</div>` : ""}
      <table class="kv" id="out"><tr><th>Name</th><td>${esc(file.name)}</td></tr><tr><th>Size</th><td>${bytes(file.size)} (${file.size.toLocaleString()} bytes)</td></tr>
      <tr><th>Detected type</th><td><b>${esc(t ? t.label : "Unknown binary data")}</b>${t ? ` · ${esc(t.mime)} · .${esc(t.ext || "?")}` : ""}<div class="muted small">${t ? "Signature: " + esc(t.how) : "No known signature"}</div></td></tr>
      <tr><th>Extension</th><td>${claimed ? "." + esc(claimed) : "none"} ${ok ? '<span class="okc">✓ matches</span>' : '<span class="warnc">✕ does not match</span>'}</td></tr>
      <tr><th>Browser says</th><td>${esc(file.type || "(unknown; guessed from name only)")}</td></tr>
      <tr><th>Last modified</th><td>${file.lastModified ? new Date(file.lastModified).toLocaleString() : "unknown"}</td></tr>
      <tr><th>Entropy</th><td>${ent.toFixed(2)} bits/byte (${entLabel})</td></tr>
      ${extra.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}
      <tr><th>SHA-256</th><td class="mono small">${sha256}</td></tr><tr><th>SHA-1</th><td class="mono small">${sha1}</td></tr>
      <tr><th>First 64 bytes</th><td class="mono small">${[...u8.subarray(0, 64)].map((b) => hx(b)).join(" ")}</td></tr></table>
      <div class="bar"><button class="btn sm" id="cprep">Copy report</button></div>`;
    $("#cprep").onclick = () => copy([...$("#out").querySelectorAll("tr")].map((r) => `${r.cells[0].textContent}: ${r.cells[1].textContent.replace(/\s+/g, " ").trim()}`).join("\n"));
  };
  dropzone(el.querySelector(".drop-slot"), { label: "Drop any file to inspect it", onFiles: (f) => load(f[0]) });
  $("#smp").onclick = () => { const s = SAMPLE_BYTES(); load(new File([s], "invoice.pdf", { type: "application/pdf" })); };
  $("#smp").click();
}

/** Format-specific facts that are cheap to read. */
async function details(u8, t) {
  const rows = [], risk = [], dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), txt = (a, b) => new TextDecoder("latin1").decode(u8.subarray(a, b));
  try {
    if (t?.ext === "png" && u8.length > 24) { rows.push(["Dimensions", `${dv.getUint32(16)} × ${dv.getUint32(20)} px, ${dv.getUint8(24)}-bit, color type ${dv.getUint8(25)}`]); const chunks = []; let end = 0; for (let o = 8; o + 8 <= u8.length && chunks.length < 200;) { const len = dv.getUint32(o), type = txt(o + 4, o + 8); chunks.push(type); o += 12 + len; if (type === "IEND") { end = o; break; } } rows.push(["PNG chunks", [...new Set(chunks)].join(", ")]); if (end && end < u8.length) risk.push(`${u8.length - end} extra bytes after the end of the PNG image. Hidden data sometimes sits there.`); }
    if (t?.ext === "jpg") { for (let o = 2; o + 9 < u8.length;) { if (u8[o] !== 0xff) break; const m = u8[o + 1], len = dv.getUint16(o + 2); if (m >= 0xc0 && m <= 0xc3) { rows.push(["Dimensions", `${dv.getUint16(o + 7)} × ${dv.getUint16(o + 5)} px`]); break; } if (m === 0xe1 && txt(o + 4, o + 8) === "Exif") rows.push(["EXIF", "present (may include camera, date and GPS). Use Remove Metadata to strip it."]); o += 2 + len; } }
    if (t?.ext === "gif") rows.push(["Dimensions", `${dv.getUint16(6, true)} × ${dv.getUint16(8, true)} px`]);
    if (t?.ext === "bmp") rows.push(["Dimensions", `${dv.getInt32(18, true)} × ${Math.abs(dv.getInt32(22, true))} px`]);
    if (t?.ext === "pdf") { const s = txt(0, Math.min(u8.length, 2e6)); rows.push(["PDF version", s.slice(5, 8)]); const pages = (s.match(/\/Type\s*\/Page[^s]/g) || []).length; if (pages) rows.push(["Pages (approx.)", String(pages)]); if (/\/JavaScript|\/JS\s/.test(s)) risk.push("The PDF contains JavaScript."); if (/\/Launch/.test(s)) risk.push("The PDF has a Launch action (can try to open other programs)."); if (/\/EmbeddedFile/.test(s)) risk.push("The PDF has embedded files."); if (/\/Encrypt/.test(s)) rows.push(["Encryption", "yes"]); }
    if (t?.ext === "wav") rows.push(["Audio", `${dv.getUint16(22, true)} channel(s), ${dv.getUint32(24, true)} Hz, ${dv.getUint16(34, true)}-bit`]);
    if (t?.family === "archive" && /zip|docx|xlsx|pptx|jar|apk|epub/.test(t.ext)) { let n = 0; const names = []; for (let o = 0; o + 30 < u8.length && n < 5000;) { if (dv.getUint32(o, true) !== 0x04034b50) break; const nl = dv.getUint16(o + 26, true), el = dv.getUint16(o + 28, true), cs = dv.getUint32(o + 18, true), fl = dv.getUint16(o + 6, true); const nm = new TextDecoder().decode(u8.subarray(o + 30, o + 30 + nl)); names.push(nm); n++; if (fl & 8 && !cs) break; o += 30 + nl + el + cs; } rows.push(["Entries (from local headers)", `${n}${names.length ? ": " + names.slice(0, 8).join(", ") + (names.length > 8 ? "…" : "") : ""}`]); if (names.some((x) => /\.(exe|scr|bat|cmd|vbs|js|ps1|lnk)$/i.test(x))) risk.push("The archive contains programs or scripts."); if (names.some((x) => x.includes("..") || x.startsWith("/"))) risk.push("The archive has paths that point outside its folder (zip-slip)."); }
    if (t?.ext === "exe") { const pe = dv.getUint32(0x3c, true); if (pe + 6 < u8.length && txt(pe, pe + 4) === "PE\0\0") { const mach = dv.getUint16(pe + 4, true); rows.push(["Machine", { 0x14c: "x86 (32-bit)", 0x8664: "x64", 0xaa64: "ARM64" }[mach] || "0x" + mach.toString(16)]); rows.push(["Built (header timestamp)", new Date(dv.getUint32(pe + 8, true) * 1000).toISOString().slice(0, 10)]); } }
    if (t?.family === "text" || t?.ext === "svg") { const s = new TextDecoder().decode(u8.subarray(0, Math.min(u8.length, 2e6))); rows.push(["Lines", String(s.split("\n").length)]); rows.push(["Line endings", s.includes("\r\n") ? "Windows (CRLF)" : s.includes("\r") ? "old Mac (CR)" : "Unix (LF)"]); rows.push(["Text encoding", u8[0] === 0xef && u8[1] === 0xbb ? "UTF-8 with BOM" : /[^\x00-\x7f]/.test(s) ? "UTF-8" : "ASCII"]); if (t.ext === "svg" && /<script|on\w+\s*=/i.test(s)) risk.push("The SVG contains scripts or event handlers."); }
  } catch {}
  return { rows, risk };
}
