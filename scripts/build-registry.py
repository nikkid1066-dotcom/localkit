#!/usr/bin/env python3
"""Build js/registry.js from data/catalog.txt.

Usage:  python3 scripts/build-registry.py   (run from the project root)

- Dedupes tools that appear in several categories into one entry with many tags.
- Picks the web technology each tool should use ("tech"), so every tool can use
  the lightest stack that fits it instead of one stack for everything.
"""
import json, re, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

ROOT = pathlib.Path(__file__).resolve().parent.parent
CATALOG = ROOT / "data" / "catalog.txt"
OUT = ROOT / "js" / "registry.js"

from categories import GROUPS, CATS, RULES, DEFAULT

# Ordered rules: first match wins. (regex on name, tech label)
TECH_RULES = [
    (r"^Base64 to Image$", "atob + Blob URL"),
    (r"^XML to JSON$|^JSON to XML$", "DOMParser / Vanilla JS"),
    (r"Word to PDF", "mammoth.js + pdf-lib"),
    (r"^(Trim|Crop|Compress|Resize|Rotate / Flip|Remove Audio from) Video$|^Change Video Speed$|^Video Converter", "Canvas + MediaRecorder (real time)"),
    (r"^Video to GIF$", "Canvas + own GIF encoder"),
    (r"^Change Tempo|^Pitch Shifter$", "Web Audio + own WSOLA stretch"),
    (r"^Video (Metadata|Frame Extractor|Thumbnails)$", "HTMLVideoElement + Canvas"),
    (r"^Passphrase Generator$", "crypto.getRandomValues + BIP-39 words"),
    (r"^(HTML / CSS / JS|CSS|JavaScript) Playground$", "Sandboxed iframe"),
    (r"^HTTP Client$", "fetch (CORS rules apply)"),
    (r"PowerPoint to PDF", "JSZip + pdf-lib"),
    (r"(HTML|Markdown) to PDF", "Print CSS + DOMPurify"),
    (r"(Protect|Unlock|Password|Permissions).*PDF|PDF Password", "qpdf.wasm"),
    (r"Compress PDF", "qpdf.wasm + Canvas"),
    (r"PDF to (Images|JPG|PNG|WebP|Text|HTML)|PDF Viewer|Presentation|PDF Screenshot|Compare PDFs|PDF Word|Redact PDF|PDF Annotator", "PDF.js"),
    (r"PDF|Merge Front|Pages|Bates|N-Up|Booklet|Sign PDF|Watermark$|Page Numbers|Page Organizer|Split PDF|Flatten", "pdf-lib"),
    (r"Images to PDF|Text to PDF", "pdf-lib"),
    (r"Screen Recorder|Webcam Recorder|Voice Recorder", "MediaRecorder"),
    (r"Webcam Photo", "getUserMedia + Canvas"),
    (r"Video Converter|Compress Video|Resize Video|Crop Video|Trim Video|Rotate / Flip Video|Video Speed|Remove Audio", "WebCodecs (ffmpeg.wasm fallback)"),
    (r"Video to GIF|GIF Maker|Images to GIF", "gifenc + Web Worker"),
    (r"GIF Frame|GIF to PNG", "ImageDecoder / gifuct-js"),
    (r"Extract Audio", "Web Audio API"),
    (r"Video", "HTMLVideoElement + Canvas"),
    (r"Tempo|Pitch", "Web Audio + SoundTouch"),
    (r"Audio|Waveform|Spectrogram|Tone|Noise$|Brown Noise|Sweep|Binaural|DTMF|Metronome|Silence|Stereo|Pomodoro", "Web Audio API"),
    (r"AVIF", "Canvas + AVIF WASM codec"),
    (r"EXIF|Image Metadata|^Remove Metadata", "exifr"),
    (r"QR Code Scanner", "BarcodeDetector + jsQR"),
    (r"QR", "qrcode-generator"),
    (r"Barcode|EAN|UPC", "Vanilla JS (own barcode encoder)"),
    (r"ZIP|Archive|Batch Rename", "fflate (ZIP)"),
    (r"Batch|Sprite|Favicon|App Icon|Image to ICO", "Canvas + fflate (ZIP)"),
    (r"Encrypt|Decrypt", "Web Crypto (AES-GCM + PBKDF2)"),
    (r"Hash|Checksum|Duplicate File|File Compare", "Web Crypto (SubtleCrypto.digest)"),
    (r"Key|TOTP|JWT Generator", "Web Crypto"),
    (r"Password|Passphrase|PIN|Random|UUID|Nano ID|Dice", "crypto.getRandomValues"),
    (r"YAML", "js-yaml"),
    (r"SQL Formatter", "sql-formatter"),
    (r"HTML to Markdown", "turndown + DOMPurify"),
    (r"Markdown", "marked + DOMPurify"),
    (r"CSV Charts", "Canvas 2D charts"),
    (r"CSV|TSV|Column|Sort & Filter|Duplicate Row|Missing Value", "Vanilla JS (RFC 4180 CSV)"),
    (r"JSONPath", "Vanilla JS (JSONPath engine)"),
    (r"XML", "DOMParser"),
    (r"Playground", "Sandboxed iframe"),
    (r"Code to Image", "highlight.js + Canvas"),
    (r"HTTP Client", "fetch (CORS-limited)"),
    (r"Font Preview", "FontFace API"),
    (r"Time Zone|World Clock", "Intl API"),
    (r"SVG", "DOMParser + Canvas"),
    (r"Image|Photo|Screenshot|Mockup|Frame|Crop|Resize|Compress|Convert|Blur|Pixelate|Filter|Effect|Gray|Sepia|Invert|Duotone|Posterize|Threshold|Emboss|Edge|Sketch|Halftone|Colorize|Vignette|Grain|Sharpen|Gamma|Hue|Solarize|Color Blind|Border|Corners|Circle|Stitch|JPG|PNG|WebP|BMP|Background|Mesh|Pattern|Texture|Meme|Caption|ASCII Art|Signature|Green Screen|Color Extractor|Palette from|Contact Sheet|Rotator|Flipper|Watermark|Splitter|Combiner|Dimensions|Viewer|Social Image|Instagram|Twitter|LinkedIn|YouTube|Open Graph|Profile Picture", "Canvas 2D / OffscreenCanvas", {"image", "social", "design"}),
    (r"Invoice|Receipt|Quote|Bill Generator|Expense|Packing|Purchase Order|Credit Note|Timesheet", "pdf-lib + Print CSS"),
]

# Category-level fallbacks (by primary category)
CAT_FALLBACK = {"file": "File API + DataView", "design": "CSS + Vanilla JS"}


def slug(name: str) -> str:
    s = name.lower()
    s = s.replace("⇄", " to ").replace("↔", " to ").replace("&", " and ").replace("()", "")
    s = s.replace("c++", "cpp").replace("'", "").replace("’", "")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def tech_for(name: str, cat: str) -> str:
    for rule in TECH_RULES:
        rx, label = rule[0], rule[1]
        cats = rule[2] if len(rule) > 2 else None
        if re.search(rx, name) and (cats is None or cat in cats):
            return label
    return CAT_FALLBACK.get(cat, "Vanilla JS")


CAT_GROUP = {c[0]: c[3] for c in CATS}
COMPILED = [(cid, re.compile(rx)) for cid, rx in RULES]


def subcat(name: str, group: str) -> str:
    for cid, rx in COMPILED:
        if rx.search(name):
            return cid
    return DEFAULT[group]


def main():
    tools, order = {}, []
    cat = None
    for raw in CATALOG.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(r"^=== (\w+) ===$", line)
        if m:
            cat = m.group(1)
            continue
        name, _, desc = line.partition(" - ")
        name, desc = name.strip(), desc.strip()
        tid = slug(name)
        if tid not in tools:
            tools[tid] = {"id": tid, "n": name, "d": desc, "c": [cat], "t": tech_for(name, cat)}
            order.append(tid)
        elif cat not in tools[tid]["c"]:
            tools[tid]["c"].append(cat)

    listed = sum(1 for l in CATALOG.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("==="))
    data = [tools[i] for i in order]
    for t in data:
        s = subcat(t["n"], t["c"][0])
        g = CAT_GROUP[s]
        t["c"] = list(dict.fromkeys([g] + t["c"][1:]))
        t["s"] = s
    counts = {c[0]: sum(1 for t in data if t["s"] == c[0]) for c in CATS}
    empty = [k for k, v in counts.items() if not v]
    if empty:
        raise SystemExit(f"empty categories: {empty}")
    body = (
        "// GENERATED by scripts/build-registry.py from data/catalog.txt. Do not edit by hand.\n"
        f"// {listed} catalog entries -> {len(data)} unique tools.\n"
        "export const GROUPS = " + json.dumps([{"id": a, "n": b, "d": c, "c": k} for a, b, c, k in GROUPS], ensure_ascii=False) + ";\n"
        "export const CATEGORIES = [\n" + ",\n".join(json.dumps({"id": a, "n": b, "d": c, "g": g, "e": e}, ensure_ascii=False) for a, b, c, g, i, e in CATS) + "\n];\n"
        "export const TOOLS = [\n" + ",\n".join(json.dumps(t, ensure_ascii=False) for t in data) + "\n];\n"
    )
    OUT.write_text(body, encoding="utf-8")
    print(f"{listed} entries -> {len(data)} unique tools -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
