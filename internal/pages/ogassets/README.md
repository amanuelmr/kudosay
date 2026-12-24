# Link-preview assets

Fonts and the wordmark used to draw the per-place link previews
(`../preview.go`, served at `/og/t/{slug}.png`). They're embedded in the
binary, not served to browsers. The web pages' own fonts are in
`../static/fonts/` (see its README for the Benaiah provenance).

| File | Used for | Source | Licence |
|---|---|---|---|
| `figtree-800.ttf` | Place name, rating (Latin) | `@expo-google-fonts/figtree` 800 ExtraBold | SIL Open Font License 1.1 |
| `figtree-600.ttf` | Category, area, counts (Latin) | `@expo-google-fonts/figtree` 600 SemiBold | SIL Open Font License 1.1 |
| `benaiah-700.ttf` | Place name (Ethiopic) | Benaiah, by Abraham Fikadu / EthiopicFonts | Free for public use (see `../static/fonts/README.md`) |
| `noto-ethiopic-600.ttf` | Ethiopic labels, and syllables Benaiah lacks | `@expo-google-fonts/noto-sans-ethiopic` 600 SemiBold | SIL Open Font License 1.1 |
| `wordmark.png` | The Kudosay wordmark (light letters) | `mobile/assets/images/logo-wordmark-dark.png` | Kudosay |

They're TrueType (Go's font package doesn't read WOFF2), subset with
fontTools `pyftsubset`: Figtree to Basic Latin, Latin-1, general
punctuation and €; Benaiah and Noto to U+1200–139F, U+2D80–2DDF and
U+AB00–AB2F plus the space.
