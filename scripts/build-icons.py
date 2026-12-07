#!/usr/bin/env python3
"""Build the 3D-style category icons in icons/cat/<id>.svg (and icons/cat/g-<group>.svg).

Each icon is a Lucide line glyph (ISC licence, js/vendor/licenses/lucide.txt; glyph bodies are
kept in scripts/icon-glyphs.json) rendered as a chunky "clay" object: stacked darker copies give
it depth, a top-lit gradient face, a white rim highlight and a soft floor shadow.
Colors follow the category's group color, nudged in hue so neighbours differ.
"""
import colorsys, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from categories import GROUPS, CATS, GROUP_ICON  # noqa: E402

GLYPHS = json.loads((ROOT / "scripts" / "icon-glyphs.json").read_text())
OUT = ROOT / "icons" / "cat"


def hx(rgb):
    return "#" + "".join(f"{max(0, min(255, round(v * 255))):02x}" for v in rgb)


def tone(color, dh=0.0, dl=0.0, ds=0.0):
    r, g, b = (int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    return hx(colorsys.hls_to_rgb((h + dh) % 1, max(0, min(1, l + dl)), max(0, min(1, s + ds))))


def icon(glyph: str, color: str) -> str:
    top, mid, low = tone(color, dl=0.2, ds=0.05), tone(color, dl=0.02), tone(color, dl=-0.12, ds=0.05)
    side = tone(color, dl=-0.27, ds=-0.05)
    depth = "".join(f'<use href="#g" transform="translate({0.16 * i:.2f} {0.3 * i:.2f})"/>' for i in range(6, 0, -1))
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
<defs><linearGradient id="f" x1="0" y1="2" x2="0" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{top}"/><stop offset=".55" stop-color="{mid}"/><stop offset="1" stop-color="{low}"/></linearGradient>
<radialGradient id="s"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<g id="g">{glyph}</g></defs>
<ellipse cx="33" cy="57.5" rx="21" ry="4.2" fill="url(#s)"/>
<g transform="translate(7.5 5) scale(2.05)" fill="none" stroke-linecap="round" stroke-linejoin="round">
<g stroke="{side}" stroke-width="2.7">{depth}</g>
<use href="#g" stroke="url(#f)" stroke-width="2.7"/>
<use href="#g" stroke="#fff" stroke-opacity=".55" stroke-width=".7" transform="translate(-.28 -.42)"/>
</g></svg>
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    gcolor = {g[0]: g[3] for g in GROUPS}
    by_group = {}
    for c in CATS:
        by_group.setdefault(c[3], []).append(c)
    n = 0
    for g, cats in by_group.items():
        for i, c in enumerate(cats):
            shift = (i - (len(cats) - 1) / 2) * 0.022
            (OUT / f"{c[0]}.svg").write_text(icon(GLYPHS[c[4]], tone(gcolor[g], dh=shift)), encoding="utf-8")
            n += 1
        (OUT / f"g-{g}.svg").write_text(icon(GLYPHS[GROUP_ICON[g]], gcolor[g]), encoding="utf-8")
    print(f"icons: {n} category + {len(by_group)} group icons -> icons/cat/")


if __name__ == "__main__":
    main()
