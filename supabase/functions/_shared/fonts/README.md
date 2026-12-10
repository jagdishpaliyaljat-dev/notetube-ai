# PDF fonts

`pdf.ts` embeds its fonts as base64 (`../fonts.ts`) because Supabase Edge
Functions cannot read files from disk at runtime.

| File | Purpose | Source | License |
| --- | --- | --- | --- |
| `Mukta-Regular.ttf` | Clean Devanagari + Latin body | [Mukta](https://github.com/google/fonts/tree/main/ofl/mukta) | OFL 1.1 |
| `Mukta-Bold.ttf` | Bold headings and emphasis | [Mukta](https://github.com/google/fonts/tree/main/ofl/mukta) | OFL 1.1 |
| `NotoSansSymbols-Regular.ttf` | Donor for arrows and bullets | [Noto Sans Symbols](https://github.com/notofonts/noto-fonts) | OFL 1.1 |
| `NotoSansSymbols2-Subset.ttf` | Donor for ▶, ★, ✓, ✗ and geometric marks | [Noto Sans Symbols 2](https://github.com/notofonts/noto-fonts) | OFL 1.1 |
| `OFL.txt` | Mukta license | Google Fonts | OFL 1.1 |
| `OFL-NotoSansSymbols.txt` | Noto license | notofonts | OFL 1.1 |

The checked-in `../fonts.ts` contains **Mukta plus any extra glyphs copied from the
donor symbol fonts**. It is generated, not hand-edited. To rebuild it:

```bash
python3 scripts/merge-pdf-fonts.py
```

The script copies only the missing symbol/subscript glyphs, then subsets the
result to Latin, Devanagari, punctuation, maths and the symbols the layout uses.
`Mukta-*-PDF.ttf` and `Mukta-*-Merged.ttf` are intermediate files and are ignored
by git.

A character that still has no glyph is dropped by the renderer's sanitizer, so a
PDF never contains tofu boxes.
