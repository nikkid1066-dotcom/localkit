#!/usr/bin/env python3
"""Smoke-test every ready tool in a real browser.

Usage: npm run serve  (in another terminal), then  python3 scripts/test-tools.py [base_url] [chrome_path]
Opens each implemented tool, waits for it to mount, and fails on JS errors or empty output.
"""
import json, re, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080/"
CHROME = sys.argv[2] if len(sys.argv) > 2 else None
impl = json.loads(re.search(r"IMPL = (\{.*\});", open("js/impl.js").read(), re.S).group(1))
import os
if os.environ.get("LK_ONLY"):  # e.g. LK_ONLY=calc,codes to test some modules only
    keep = set(os.environ["LK_ONLY"].split(","))
    impl = {k: v for k, v in impl.items() if v in keep}

fails = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch()
    page = b.new_page(viewport={"width": 1280, "height": 900})
    if os.environ.get("LK_LANG"):  # e.g. LK_LANG=hi: test in another language with a stand-in on-device translator
        page.add_init_script("if (window.top === window) try { localStorage.setItem('lk:lang', JSON.stringify(%s)); localStorage.setItem('lk:trno:' + %s, '1');"
                             "self.Translator = { availability: async () => 'available', create: async () => ({ translate: async (s) => '\u00ab' + s + '\u00bb' }) }; } catch (e) {}"
                             % (json.dumps(os.environ["LK_LANG"]), json.dumps(os.environ["LK_LANG"])))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(BASE + "#home")
    page.wait_for_selector(".card")
    for tid, mod in impl.items():
        errors.clear()
        page.evaluate(f"location.hash = 't-{tid}'")
        try:
            page.wait_for_function("() => { const r = document.querySelector('#toolroot'); return r && !r.textContent.includes('Loading tool'); }", timeout=5000)
            page.wait_for_timeout(250 if mod not in ("crypt",) else 50)
        except Exception as e:
            fails.append((tid, "did not mount")); continue
        info = page.evaluate("""() => {
          const r = document.querySelector('#toolroot');
          const out = r.querySelector('#out');
          const bad = [...r.querySelectorAll('.status.bad, .err')].map(e => e.textContent.trim()).filter(Boolean);
          return { out: out ? (out.value ?? out.textContent).length : -1, text: r.innerText.length, bad };
        }""")
        problem = None
        if errors: problem = "JS error: " + errors[0][:160]
        elif info["bad"]: problem = "error shown: " + info["bad"][0][:160]
        elif info["out"] == 0 and mod not in ("crypt",): problem = "empty output"
        elif info["text"] < 40: problem = "almost no content"
        if problem: fails.append((tid, problem))
    b.close()

print(f"{len(impl) - len(fails)}/{len(impl)} tools passed")
for t, why in fails: print(f"  FAIL {t}: {why}")
sys.exit(1 if fails else 0)
