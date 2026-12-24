# Web page fonts

Self-hosted, subset to the characters the pages use, and compressed as
WOFF2. `site.css` loads each by `unicode-range`, so English pages fetch only
Figtree and Amharic pages add Benaiah. Regular Ethiopic text uses the
reader's own font (Noto Sans Ethiopic on Android, Nyala on Windows, Kefa on
Apple), so it costs nothing to download.

| File | Font | Characters | Source | Licence |
|---|---|---|---|---|
| `figtree-400/600/700/800.woff2` | Figtree | Latin | `@expo-google-fonts/figtree` (the app's font) | SIL Open Font License 1.1 |
| `benaiah-700.woff2` | Benaiah (bold only) | Ethiopic | EthiopicFonts, by Abraham Fikadu (t.me/ethiopicfonts) | Free for public use, per its maker; the font file carries no licence text |

Benaiah is used for Ethiopic headings and other bold text. It has no
regular weight and lacks some rarely used syllables; anything it doesn't
cover falls back to the system's Ethiopic font.

To regenerate, subset with fontTools (`pyftsubset`, `--flavor=woff2`) to
Basic Latin, Latin-1 and general punctuation for Figtree, and to
U+1200–139F and U+2D80–2DDF for Benaiah.
