#!/usr/bin/env python3
"""Builds the font files in src/assets/fonts from the full open-licence fonts.

    npm pack @fontsource-variable/{inter,anek-latin,anek-devanagari}   # unpack each into its own folder
    pip install fonttools brotli uharfbuzz
    python3 scripts/fonts/build.py <inter files> <anek-latin files> <anek-devanagari files>

Each argument is the `files` folder of one package. The Hindi file holds only the words in src/data/hindiWords.js.
"""
import io
import os
import re
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools import subset
from fontTools.otlLib.builder import buildPairPosGlyphsSubtable, buildValue
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/assets/fonts"
ANEK_AXES = {"wght": (500, 800), "wdth": (75, 100)}
INTER_AXES = {"wght": (400, 700)}
LATIN = [*range(0x20, 0x7F), 0xA0, 0xB0, 0xB2, 0xB3, 0xB7, 0xBC, 0xBD, 0xBE, 0xD7, 0xE9,
         0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2032, 0x2033, 0x2212]
RUPEE = [0x20B9]


def narrowed(src, axes):
    """The font with its axes cut to the range we use, as bytes."""
    font = instancer.instantiateVariableFont(TTFont(src), axes)
    font.flavor = None
    data = io.BytesIO()
    font.save(data)
    return data.getvalue()


def save(data, name, unicodes, features, glyphs=(), closure=True):
    font = TTFont(io.BytesIO(data))
    options = subset.Options()
    options.layout_features = features
    options.layout_closure = closure
    options.hinting = False
    options.notdef_outline = True
    options.name_IDs = ["*"]
    options.flavor = "woff2"
    cut = subset.Subsetter(options)
    cut.populate(unicodes=unicodes, glyphs=list(glyphs))
    cut.subset(font)
    font.flavor = "woff2"
    font.save(OUT / name)
    print(f"{name}: {os.path.getsize(OUT / name) / 1024:.1f} KB")


def space_pair(name, first, second, units):
    """Sets the space between two letters, for a pair that the font draws too close"""
    font = TTFont(OUT / name)
    glyphs = font.getBestCmap()
    pair = (glyphs[ord(first)], glyphs[ord(second)])
    gpos = font["GPOS"].table
    [kern] = {i for f in gpos.FeatureList.FeatureRecord if f.FeatureTag == "kern" for i in f.Feature.LookupListIndex}
    lookup = gpos.LookupList.Lookup[kern]
    # The first table that knows a pair decides
    lookup.SubTable.insert(0, buildPairPosGlyphsSubtable({pair: (buildValue({"XAdvance": units}), None)}, font.getReverseGlyphMap()))
    lookup.SubTableCount = len(lookup.SubTable)
    font.save(OUT / name)


def shape(data, word, seen=None):
    font = hb.Font(hb.Face(data))
    buf = hb.Buffer()
    buf.add_str(word)
    buf.guess_segment_properties()
    if seen is not None:
        # Conjuncts are built in steps, so every glyph on the way is needed, not only the last ones.
        # Outside a lookup the buffer can still hold characters instead of glyphs.
        def watch(message):
            if message.startswith(("start lookup", "end lookup")):
                seen.update(g.codepoint for g in buf.glyph_infos)
            return True
        buf.set_message_func(watch)
    hb.shape(font, buf)
    if seen is not None:
        seen.update(g.codepoint for g in buf.glyph_infos)
    return [(p.x_advance, p.x_offset, p.y_offset) for p in buf.glyph_positions]


def hindi(src):
    text = (ROOT / "src/data/hindiWords.js").read_text(encoding="utf8")
    words = sorted({w for quoted in re.findall(r'"([^"]*[\u0900-\u097F][^"]*)"', text) for w in quoted.split()})
    data = narrowed(src, ANEK_AXES)
    order = TTFont(io.BytesIO(data)).getGlyphOrder()
    seen = set()
    for word in words:
        shape(data, word, seen)
    name = "anek-devanagari-words.woff2"
    save(data, name, sorted({ord(c) for w in words for c in w}), ["*"], [order[i] for i in sorted(seen)], closure=False)
    small = TTFont(OUT / name)
    small.flavor = None
    check = io.BytesIO()
    small.save(check)
    wrong = [w for w in words if shape(data, w) != shape(check.getvalue(), w)]
    if wrong:
        sys.exit(f"These words are not drawn like the full font draws them: {wrong}")


def main(inter, latin, devanagari):
    inter, latin, devanagari = Path(inter), Path(latin), Path(devanagari)
    text = ["ccmp", "calt", "kern", "locl", "mark", "mkmk", "tnum"]
    save(narrowed(inter / "inter-latin-wght-normal.woff2", INTER_AXES), "inter-latin.woff2",
         sorted({*LATIN, *range(0xA0, 0x100), *range(0x2190, 0x2194), 0x2215}), [*text, "frac", "numr", "dnom"])
    save(narrowed(inter / "inter-latin-ext-wght-normal.woff2", INTER_AXES), "inter-rupee.woff2", RUPEE, text)
    save(narrowed(latin / "anek-latin-latin-standard-normal.woff2", ANEK_AXES), "anek-latin.woff2", LATIN, [*text, "liga"])
    space_pair("anek-latin.woff2", "k", "g", 60)  # "kg" is on every steel price
    save(narrowed(latin / "anek-latin-latin-ext-standard-normal.woff2", ANEK_AXES), "anek-rupee.woff2", RUPEE, text)
    hindi(devanagari / "anek-devanagari-devanagari-standard-normal.woff2")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
