# PDF fonts

`pdf.ts` embeds its fonts as base64 (`../fonts.ts`) because Supabase Edge
Functions cannot read files from disk at runtime.

| File | Purpose | Source | License |
| --- | --- | --- | --- |
| `Mukta-Regular.ttf` | Devanagari + Latin text, merged with arrow/tick symbols | [Mukta](https://github.com/google/fonts/tree/main/ofl/mukta) + subsets of [Noto Sans Symbols / Symbols 2](https://github.com/notofonts/noto-fonts) | OFL 1.1 |
| `Mukta-Bold.ttf` | Bold text, same merge | same as above | OFL 1.1 |
| `OFL.txt` | Mukta license | Google Fonts | OFL 1.1 |
| `OFL-NotoSansSymbols.txt` | Noto license | notofonts | OFL 1.1 |

The symbol subsets add `→ ← ↑ ↓ ↔`, `▶`, `✓`, `✗` and geometric marks that
Mukta does not contain. To rebuild the merged fonts, merge the original Mukta
file with `NotoSansSymbols` (U+2190–21FF, U+27F0–27FF) and `NotoSansSymbols2`
(U+23F5, U+25A0–25FF, U+2605–2606, U+2713–2714, U+2717–2718, U+27A0–27BF)
using `fontTools.merge`, then regenerate `../fonts.ts` with the base64 output.

Any character still missing from the merged font is dropped by the renderer's
sanitizer, so a PDF never contains tofu boxes.
