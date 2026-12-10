# PDF fonts

`pdf.ts` embeds its fonts as base64 (`../fonts.ts`) because Supabase Edge
Functions cannot read files from disk at runtime.

| File | Purpose | Source | License |
| --- | --- | --- | --- |
| `Kalam-Regular.ttf` | Handwriting body | [Kalam](https://github.com/google/fonts/tree/main/ofl/kalam) | OFL 1.1 |
| `Kalam-Bold.ttf` | Handwriting headings/bold | [Kalam](https://github.com/google/fonts/tree/main/ofl/kalam) | OFL 1.1 |
| `Mukta-Regular.ttf` | Donor for ₀–₉ subscripts/superscripts that Kalam lacks | [Mukta](https://github.com/google/fonts/tree/main/ofl/mukta) | OFL 1.1 |
| `Mukta-Bold.ttf` | Bold subscript donor | [Mukta](https://github.com/google/fonts/tree/main/ofl/mukta) | OFL 1.1 |
| `NotoSansSymbols-Regular.ttf` | Donor for arrows and bullets | [Noto Sans Symbols](https://github.com/notofonts/noto-fonts) | OFL 1.1 |
| `NotoSansSymbols2-Subset.ttf` | Donor for ▶, ★, ✓, ✗ and geometric marks | [Noto Sans Symbols 2](https://github.com/notofonts/noto-fonts) | OFL 1.1 |
| `OFL.txt` | Mukta license | Google Fonts | OFL 1.1 |
| `OFL-Kalam.txt` | Kalam license | Google Fonts | OFL 1.1 |
| `OFL-NotoSansSymbols.txt` | Noto license | notofonts | OFL 1.1 |

The checked-in `../fonts.ts` contains only **Kalam plus the extra glyphs copied
from the donor fonts**. It is generated, not hand-edited. To rebuild it:

```bash
python3 scripts/merge-pdf-fonts.py
```

The script copies only the missing symbol/subscript glyphs, then subsets the
result to Latin, Devanagari, punctuation, maths and the symbols the layout uses.
`Kalam-*-PDF.ttf` and `Kalam-*-Merged.ttf` are intermediate files and are ignored
by git.

A character that still has no glyph is dropped by the renderer's sanitizer, so a
PDF never contains tofu boxes.
