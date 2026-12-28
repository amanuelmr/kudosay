# Link-preview assets

Fonts and the wordmark used to draw the per-place link previews
(`src/app/og/t/`, served at `/og/t/{slug}.png`). The server reads them when it
draws; browsers never fetch them. The pages' own fonts are in
`public/static/fonts/` (see its README for the Benaiah provenance).

| File | Used for | Source | Licence |
|---|---|---|---|
| `figtree-800.ttf` | Place name, rating (Latin) | `@expo-google-fonts/figtree` 800 ExtraBold | SIL Open Font License 1.1 (`OFL-Figtree.txt`) |
| `figtree-600.ttf` | Category, area, counts (Latin) | `@expo-google-fonts/figtree` 600 SemiBold | SIL Open Font License 1.1 (`OFL-Figtree.txt`) |
| `benaiah-700.ttf` | Place name (Ethiopic) | Benaiah, by Abraham Fikadu / EthiopicFonts | Free for public use (see `../../public/static/fonts/README.md`) |
| `noto-ethiopic-600.ttf` | Ethiopic labels, and syllables Benaiah lacks | `@expo-google-fonts/noto-sans-ethiopic` 600 SemiBold | SIL Open Font License 1.1 (`OFL-NotoSansEthiopic.txt`) |
| `wordmark.png` | The Kudosay wordmark (light letters) | `mobile/assets/images/logo-wordmark-dark.png` | Kudosay |

They're TrueType (the renderer doesn't read WOFF2), subset with
fontTools `pyftsubset`: Figtree to Basic Latin, Latin-1, Latin Extended-A
(Ł, Ş, Ő…), the Romanian comma letters, general punctuation, € and ™; Benaiah and Noto to U+1200–139F, U+2D80–2DDF and
U+AB00–AB2F plus the space.

Characters none of these fonts has are never drawn as gaps: symbols such
as emoji are left out, and a name or area whose letters can't all be drawn
gets the site-wide preview instead (`src/lib/preview.ts`).
