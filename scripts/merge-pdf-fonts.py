#!/usr/bin/env python3
"""Rebuild the embedded PDF handwriting fonts.

PDFKit runs inside a Supabase Edge Function, so it cannot read font files from
disk. This script:

1. copies the arrow/star/tick glyphs that Kalam lacks from Noto Sans Symbols
   and Noto Sans Symbols 2,
2. subsets the merged font to the scripts the notes actually use, and
3. writes the base64 payloads to `supabase/functions/_shared/fonts.ts`.

Run it after replacing `Kalam-Regular.ttf`, `Kalam-Bold.ttf` or
`NotoSansSymbols2-Regular.ttf`:

    python3 scripts/merge-pdf-fonts.py
"""

from __future__ import annotations

import base64
import io
from pathlib import Path

from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = ROOT / "supabase/functions/_shared/fonts"
OUT = ROOT / "supabase/functions/_shared/fonts.ts"

# Extra glyphs that the symbol font adds to Kalam.
SYMBOL_RANGES = [
    (0x00B0, 0x00B3),
    (0x00D7, 0x00D7),
    (0x00F7, 0x00F7),
    (0x0394, 0x0394),
    (0x03C0, 0x03C0),
    (0x2022, 0x2022),
    (0x2070, 0x209F),
    (0x2190, 0x21FF),
    (0x2212, 0x2212),
    (0x221A, 0x221A),
    (0x221E, 0x221E),
    (0x2260, 0x2260),
    (0x2264, 0x2265),
    (0x23F5, 0x23F5),
    (0x25A0, 0x25FF),
    (0x2605, 0x2606),
    (0x2713, 0x2714),
    (0x2717, 0x2718),
    (0x27A0, 0x27BF),
    (0x27F0, 0x27FF),
]

# Scripts kept in the final bundle: Latin, Devanagari, punctuation and the
# maths/symbol marks used by the notes layout.
KEEP_RANGES = [
    (0x0020, 0x007E),
    (0x00A0, 0x00FF),
    (0x0900, 0x097F),
    (0x2000, 0x206F),
    (0x2070, 0x209F),
    (0x20B9, 0x20B9),
    (0x2190, 0x21FF),
    (0x2212, 0x2212),
    (0x221A, 0x221A),
    (0x221E, 0x221E),
    (0x2260, 0x2260),
    (0x2264, 0x2265),
    (0x23F5, 0x23F5),
    (0x25A0, 0x25FF),
    (0x2605, 0x2606),
    (0x2713, 0x2714),
    (0x2717, 0x2718),
    (0x27A0, 0x27BF),
    (0x27F0, 0x27FF),
]


def expand(ranges: list[tuple[int, int]]) -> set[int]:
    out: set[int] = set()
    for start, end in ranges:
        out.update(range(start, end + 1))
    return out


def merge_symbols(base_path: Path, donor_paths: list[Path], out_path: Path) -> None:
    base = TTFont(base_path)
    base_cmap = base.getBestCmap()

    glyf = base["glyf"]
    hmtx = base["hmtx"]
    order = base.getGlyphOrder()
    wanted = expand(SYMBOL_RANGES)

    mapped: dict[int, str] = {}
    added = 0
    for donor_path in donor_paths:
        donor = TTFont(donor_path)
        donor_cmap = donor.getBestCmap()
        donor_glyphs = donor.getGlyphSet()

        for codepoint in sorted(donor_cmap):
            if codepoint not in wanted or codepoint in base_cmap or codepoint in mapped:
                continue
            source_name = donor_cmap[codepoint]
            target_name = f"sym{codepoint:04X}"
            if target_name in order:
                continue

            pen = TTGlyphPen(donor_glyphs)
            donor_glyphs[source_name].draw(pen)
            glyph = pen.glyph()
            if hasattr(glyph, "removeHinting"):
                glyph.removeHinting()
            glyf[target_name] = glyph

            advance, left_side_bearing = donor["hmtx"][source_name]
            hmtx.metrics[target_name] = (advance, left_side_bearing)
            # glyf.__setitem__ appends the new name to the shared glyph order.
            mapped[codepoint] = target_name
            added += 1

    base.setGlyphOrder(order)
    glyf.glyphOrder = order
    base["maxp"].numGlyphs = len(order)
    base["hhea"].numberOfHMetrics = len(order)
    for table in base["cmap"].tables:
        if not table.isUnicode():
            continue
        for codepoint, target_name in mapped.items():
            table.cmap[codepoint] = target_name

    base.save(out_path)
    print(f"{out_path.name}: +{added} symbols, {len(order)} glyphs")


def subset_font(source: Path, target: Path) -> None:
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.notdef_outline = True
    options.recommended_glyphs = True

    font = subset.load_font(str(source), options)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=expand(KEEP_RANGES))
    subsetter.subset(font)

    buffer = io.BytesIO()
    font.flavor = None
    font.save(buffer)
    target.write_bytes(buffer.getvalue())
    print(f"{target.name}: {target.stat().st_size / 1024:.0f} KB")


def base64_of(path: Path) -> str:
    return base64.b64encode(path.read_bytes()).decode("ascii")


def main() -> None:
    common = [
        FONT_DIR / "NotoSansSymbols-Regular.ttf",
        FONT_DIR / "NotoSansSymbols2-Subset.ttf",
    ]
    for family in ("Regular", "Bold"):
        source = FONT_DIR / f"Kalam-{family}.ttf"
        merged = FONT_DIR / f"Kalam-{family}-Merged.ttf"
        final = FONT_DIR / f"Kalam-{family}-PDF.ttf"
        donor = FONT_DIR / f"Mukta-{family}.ttf"
        merge_symbols(source, [donor, *common], merged)
        subset_font(merged, final)
        merged.unlink()

    regular = base64_of(FONT_DIR / "Kalam-Regular-PDF.ttf")
    bold = base64_of(FONT_DIR / "Kalam-Bold-PDF.ttf")

    OUT.write_text(
        "/** Kalam (OFL 1.1) with the arrow/star/tick glyphs from Noto Sans Symbols 2.\n"
        " * Devanagari + Latin handwriting for the study-notes PDF.\n"
        " * Generated by `scripts/merge-pdf-fonts.py`; do not edit by hand.\n"
        " * Sources: https://github.com/google/fonts/tree/main/ofl/kalam and\n"
        " * https://github.com/notofonts/noto-fonts\n"
        " */\n\n"
        f"export const FONT_REGULAR = '{regular}';\n\n"
        f"export const FONT_BOLD = '{bold}';\n",
        encoding="utf-8",
    )
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
