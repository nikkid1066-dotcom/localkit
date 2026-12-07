# LOCALKIT

A privacy-first browser tool suite: 1000+ tools in 14 categories (split into 86 subcategories), all running on the user's device. No uploads, no server, works offline, deploys as plain static files.

**Status (v2.0):** app shell, search, categories, favorites, offline support, a Sponsors page, and **all 1002 tools working**, every one running on the device with nothing uploaded.

v2.0 added 402 tools: on-device AI text tools (`js/tools/ai.js` + `js/lib/text-nlp.js`, using Chrome's built-in Summarizer, Translator, Rewriter and Prompt APIs when present, with offline rules otherwise), a document and ID card scanner (`js/tools/scan.js`, `js/lib/scan-core.js`), Excel tools with an own XLSX reader/writer (`js/tools/sheet.js`, `js/lib/xlsx.js`), attendance sheets (`js/tools/attend.js`), 30 image tools including an upscaler, enhancer, effects and an AI-image metadata detector (`js/lib/img-tools2.js`), NFT and generative art (`js/tools/genart.js`), about 180 calculators and converters (`js/lib/calc-defs5.js`, `calc-defs6.js`), gradient and CSS generators (`js/lib/design-defs2.js`), developer converters (`js/tools/devconv.js`), text tools and ciphers (`js/tools/writing.js`) and project/server/SEO generators (`js/lib/gen-defs.js`). The only feature that sends anything off the device is the optional imgbb upload, which uses the visitor's own imgbb API key and is clearly labelled.

v0.7 added the **Everyday and Business categories**: one calculator engine (`js/tools/calc.js` with `js/lib/calc-defs.js` and `calc-defs2.js`) for 82 calculators, unit converters, clocks, time zones and secure random tools; live tools in `js/tools/live.js` (stopwatch, timer, Pomodoro, tone and noise generators, metronome, a safe-parser scientific calculator); QR codes and barcodes in `js/tools/codes.js` (qrcode-generator with UTF-8, jsQR or BarcodeDetector for scanning, Code 128/EAN/UPC/Code 39 written in `js/lib/barcode.js`); and ten business documents in `js/tools/docs.js` (live paper preview, PDF via pdf-lib, Print for full Unicode).

v0.6 added the **Data category** on one workbench (`js/tools/data.js`): paste or open CSV/TSV/JSON, column pickers that fill in from your data, live results. Engines written for LOCALKIT: `data-core` (RFC 4180 CSV parser with delimiter detection, column type detection, statistics and six percentile methods, JSON flattening, SQL for PostgreSQL/MySQL/SQLite/SQL Server, a JSONPath engine with filters, JSON diff to JSON Patch, seeded mock data) and `data-chart` (Canvas bar, line, histogram, scatter with trend line and donut charts, hover values, colour-blind-safe palette in light and dark).

v0.5 added the **Image category** on one shared workbench (`js/tools/img.js`, definitions in `js/lib/img-tools.js`): live preview with hold-to-compare, output format (PNG/JPEG/WebP/AVIF, or Auto) and quality with an exact size estimate, batch processing into a ZIP, paste from clipboard, crop box, blur/pixelate areas, click-to-place text. Engines written for LOCALKIT: `img-core` (decode, HQ resize, encode, k-means palette), `img-fx` (21 effects, film looks, colour-blindness simulation, background and green-screen removal), `img-gen` (frames, browser/macOS/Windows/phone/laptop mockups, memes, captions, watermarks, layouts, placeholders, ASCII art) and `img-formats` (EXIF/GPS reader, lossless metadata stripping, GIF decoder and encoder, ICO writer).

v0.4 finished the **PDF category**: sign, edit (text, images, white-out, form filling), annotate (highlights, drawings, real PDF comments), PDF Studio, secure redaction (search or draw; redacted pages are rebuilt as images), crop with white-space detection, compress, booklet imposition, region screenshot, presentation mode, visual compare, extract images and attachments, PDF to HTML, five inspectors (size, structure, version, fonts, colour spaces), Markdown/HTML/Word/PowerPoint to PDF, and password tools (protect, unlock, change password, restrict) using a built-in AES-256 engine (`js/lib/pdf-crypt.js`, checked against qpdf/pikepdf). Downloads inside the Claude preview go through its save prompt (`downloads` capability); on your own site they are normal downloads. mammoth.js is vendored for Word files.

v0.3 added a **Sponsors** tab with Buy Me a Coffee buttons (sidebar, footer, Sponsors page) and the **PDF workbench**: merge, merge front/back scans, split (ZIP), extract, odd/even, delete, reorder, rotate, duplicate, reverse, page organizer, page numbers, watermark, date stamp, Bates numbering, header/footer, resize, margins, N-up, flatten forms, edit/remove metadata, images to PDF, text to PDF, PDF to PNG/JPG/WebP, PDF to text, word/page counters, page size inspector and a viewer with search. pdf-lib, PDF.js and fflate are vendored in `js/vendor/`.

**Set up your support links** in `js/config.js`: put your Buy Me a Coffee username in `buyMeACoffee` (and optionally `githubSponsors`, `kofi`, `contactEmail`, and paid `sponsors`). Until then the buttons lead to the Sponsors page.

v0.2 added YAML/XML/SQL/HTML/CSS formatters, cron, semver, IPv4/IPv6 subnet tools, chmod, cURL converter and code generators, HTTP/MIME/ASCII/git references, Markdown tools, Unicode inspector, text redactor, social character counter and thread splitter.

## Run it

No build step is needed to run it. Any static server works:

```bash
npm run serve          # python3 -m http.server 8080, then open http://localhost:8080
```

Deploy by uploading the folder to Cloudflare Pages, Netlify, GitHub Pages or Vercel (static). Leave out `scripts/` and `data/` if you like.

## How it is built

| Piece | File | What it does |
|---|---|---|
| Catalog | `data/catalog.txt` | Your tool list, by category, one `Name - Description` per line. Edit this to add tools. |
| Categories | `scripts/categories.py` | The 14 categories and their 86 subcategories, plus the name rules that file each tool into one category (unmatched tools go to their group's default). |
| Category icons | `icons/cat/` | 3D-style SVG icons generated by `scripts/build-icons.py` from Lucide glyphs (ISC). |
| Registry | `js/registry.js` (generated) | Deduplicates tools listed in several categories (709 entries → 561 tools) and tags each with its tech. |
| Impl map | `js/impl.js` (generated) | Which tool ids are built, and which module runs them. |
| Shell | `index.html`, `css/app.css`, `js/app.js` | Hash routing (`#t-json-formatter`, `#c-pdf`), search with aliases, favorites, recents, theme. |
| Shared UI | `js/ui.js` | Input/output panes, controls, copy, download, drop zone, local storage. |
| Tools | `js/tools/*.js` | One ES module per tool family, **loaded only when a tool is opened**. |
| Libraries | `js/vendor/` | Pinned copies of js-yaml 4.1.0, marked 15.0.12, DOMPurify 3.5.1, turndown 7.2.5, sql-formatter 15.10.0, pdf-lib, PDF.js, fflate, qrcode-generator 2.0.4, jsQR 1.4.0 and more (licenses in `js/vendor/licenses/`). No CDN at runtime. |
| Offline | `sw.js`, `precache.js`, `manifest.webmanifest` | Service worker precaches the shell and built tools; installable as an app. |

After changing the catalog or adding a tool: `npm run build`, then `npm test` (smoke-tests every ready tool in a real browser with Playwright).

### Adding a tool

1. Create or extend a module in `js/tools/`. It exports `IMPLEMENTED` (tool ids) and `default function mount(root, { tool })`.
2. Run `npm run build`. The build fails if an id isn't in the catalog.
3. Many tools are one-liners: add an entry to `OPS` in `js/tools/transform.js` (input text → output text).

## Stack: picked per tool, loaded on demand

The core is vanilla JavaScript ES modules with no framework, so the whole shell, including the 600-tool catalog, is about 35 KB gzipped, and each tool pulls in only what it needs. Heavy libraries load the first time someone opens a tool that needs them, then the service worker caches them for offline use. The tech tag on every tool card is generated by `scripts/build-registry.py`.

| Need | Tech | Used by |
|---|---|---|
| Text, encoders, calculators | Vanilla JS, `Intl` | ~200 tools (done first) |
| Hashing, encryption, keys, random | Web Crypto, `crypto.getRandomValues` | Security, TOTP, JWT, file encrypt |
| PDF editing (merge, split, stamp, sign) | **pdf-lib** | ~42 PDF tools |
| PDF rendering and text (view, to images, to text, redact) | **PDF.js** | ~13 PDF tools |
| PDF passwords and encryption | **qpdf.wasm** (WASM) | Protect, Unlock, Change Password |
| Images | Canvas 2D / OffscreenCanvas in Web Workers | ~110 image and social tools |
| AVIF encode, EXIF | AVIF WASM codec, exifr | Converters, metadata |
| ZIP | fflate | Batch tools, ZIP creator/extractor |
| Audio | Web Audio API (+ SoundTouch for tempo/pitch) | ~22 media tools |
| Video | WebCodecs + MediaRecorder; **ffmpeg.wasm only as fallback** (~30 MB, so only when needed) | Trim, crop, convert, compress |
| GIF | gifenc in a Worker | GIF maker, video to GIF |
| CSV / YAML / Markdown / SQL | own RFC 4180 CSV engine, js-yaml, marked + DOMPurify, sql-formatter | Data and Text tools |
| QR / barcodes | qrcode-generator 2.0.4, own Code 128/EAN/UPC/Code 39 encoder, BarcodeDetector + jsQR 1.4.0 | Everyday, Business |
| Documents (invoices, receipts) | HTML templates + print CSS, pdf-lib for direct PDF | Business |

Libraries should be **vendored** (copied into `js/vendor/`) and pinned before launch, so the site works fully offline and never depends on a CDN.

## Roadmap

1. ~~**Developer + Text**~~ (done; v1.0 added playgrounds, JWT signer, key / SSH / RSA generators, TOTP, regex patterns, HTTP client, hex viewer).
2. ~~**PDF**~~ (done in v0.4, all 61 tools). Later: OCR for scanned PDFs, Unicode fonts for non-Latin text in generated PDFs.
3. ~~**Image**~~ (done in v0.5). Later: move heavy effects into a Web Worker, HEIC input where the browser can't decode it.
4. ~~**Data**~~ (done in v0.6, all 25 tools).
5. ~~**Everyday and Business**~~ (done in v0.7).
6. ~~**Design**~~ (done in v1.0: CSS generators, SVG viewer / optimizer / inspector, font preview, code to image).
7. ~~**Media**~~ (done in v1.0: 19 Web Audio tools with own WSOLA tempo/pitch, 12 video tools via Canvas + MediaRecorder in real time, screen / webcam / voice recorders). Later: WebCodecs + a muxer for faster-than-real-time video, ffmpeg.wasm for formats the browser can't play.
8. ~~**File, Social, Security**~~ (done in v1.0: ZIP/TAR browse, extract and create, batch rename, duplicates, file compare, social image makers, file encryption, passphrases).
9. **Launch polish**: vendor libraries, per-tool SEO pages (pre-render `/tools/<id>/` HTML for search engines), i18n, analytics-free usage counters.

## Search engines (SEO)

The app routes with hashes (`#t-<id>`), which Google does not index as separate pages. So `node scripts/build-seo.mjs` (run by `npm run build:registry`) generates, from `js/registry.js` and `index.html`:

- `tools/<id>/index.html` and `category/<id>/index.html`: the same app with its own title, description, canonical URL, Open Graph tags, JSON-LD and a static pre-render. They use `<base href="/">`; `js/app.js` reads the route from the path until a hash is set.
- `sitemap.xml` (every page) and `robots.txt`.
- The `<!-- seo -->` and `<!-- body -->` blocks in `index.html` itself. Edit `index.html` outside those blocks; titles and descriptions live in `js/seo.js`.

Commit the generated files: the site deploys without a build step.
