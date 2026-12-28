#!/usr/bin/env python3
"""Draws the hand-written lines of the paper slip (src/components/ask/ListSlip.jsx) as outlines, one SVG file for each line.

    npm pack @fontsource/kalam          # Kalam, SIL Open Font License; unpack it into its own folder
    pip install fonttools brotli uharfbuzz
    python3 scripts/fonts/handwriting.py <kalam files>

Outlines instead of a font: the page needs these four lines only.
"""
import io
import re
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

OUT = Path(__file__).resolve().parents[2] / "src/assets/slip"
LINES = {
    "cement": "सीमेंट  50 बोरी",
    "tmt": "सरिया  5 क्विंटल",
    "sand": "बालू  1 ट्रॉली",
    "gitti": "गिट्टी  1 ट्रॉली",
}
SIZE = 100  # one em in the drawing
HINDI = re.compile(r"[\u0900-\u097F]+")


def load(path):
    font = TTFont(path)
    font.flavor = None
    data = io.BytesIO()
    font.save(data)
    return font, hb.Font(hb.Face(data.getvalue()))


def runs(text):
    at = 0
    for found in HINDI.finditer(text):
        if found.start() > at:
            yield "latin", text[at:found.start()]
        yield "hindi", found.group()
        at = found.end()
    if at < len(text):
        yield "latin", text[at:]


def draw(text, fonts):
    pen = SVGPathPen(None, ntos=lambda n: f"{n:.0f}")
    x, top, bottom = 0, 0, 0
    for script, run in runs(text):
        font, shaper = fonts[script]
        scale = SIZE / font["head"].unitsPerEm
        glyphs, order = font.getGlyphSet(), font.getGlyphOrder()
        buf = hb.Buffer()
        buf.add_str(run)
        buf.guess_segment_properties()
        hb.shape(shaper, buf)
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            place = (scale, 0, 0, -scale, x + pos.x_offset * scale, -pos.y_offset * scale)
            glyphs[order[info.codepoint]].draw(TransformPen(pen, place))
            x += pos.x_advance * scale
        top = min(top, -font["hhea"].ascent * scale)
        bottom = max(bottom, -font["hhea"].descent * scale)
    return pen.getCommands(), round(x)


def main(files):
    files = Path(files)
    fonts = {"hindi": load(files / "kalam-devanagari-400-normal.woff2"), "latin": load(files / "kalam-latin-400-normal.woff2")}
    OUT.mkdir(parents=True, exist_ok=True)
    for name, text in LINES.items():
        path, width = draw(text, fonts)
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -96 {width} 132"><path fill="#2447a8" d="{path}"/></svg>\n'
        (OUT / f"{name}.svg").write_text(svg, encoding="utf8")
        print(f"{name}.svg: {len(svg) / 1024:.1f} KB, {width} wide")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
