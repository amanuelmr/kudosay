package pages

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"strconv"
	"strings"
	"sync"
	"unicode"

	"golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/font/sfnt"
	"golang.org/x/image/math/fixed"
	"golang.org/x/image/vector"
)

// Per-place link previews: the 1200×630 og:image shown when a place or
// review link is shared on Telegram, WhatsApp, Facebook or X. Drawn in pure
// Go from the embedded fonts and wordmark (ogassets/README.md), so it needs
// no browser or cgo and stays the same on every machine.

//go:embed ogassets/*.ttf ogassets/wordmark.png
var ogAssets embed.FS

// previewVersion changes whenever the drawing changes, so previews already
// cached by chat apps under the old version are fetched again.
const previewVersion = "1"

const (
	previewW = 1200
	previewH = 630
	// The rating panel on the right.
	panelX = 780
	// Left column: inset and the widest a line of text may run.
	leftX     = 80
	leftWidth = panelX - leftX - 56
	// Panel content.
	panelPad   = 65
	panelInner = previewW - panelX - 2*panelPad
)

var (
	colGround    = color.RGBA{0x0D, 0x10, 0x13, 0xFF}
	colPanel     = color.RGBA{0x15, 0x1A, 0x1F, 0xFF}
	colHairline  = color.RGBA{0x24, 0x29, 0x2E, 0xFF}
	colText      = color.RGBA{0xF2, 0xF3, 0xF1, 0xFF}
	colSecondary = color.RGBA{0xA9, 0xAF, 0xB7, 0xFF}
	colGreen     = color.RGBA{0x1C, 0xBA, 0x79, 0xFF}
	colStarEmpty = color.RGBA{0x3A, 0x42, 0x4E, 0xFF}
	colTrack     = color.RGBA{0x25, 0x2B, 0x34, 0xFF}
)

// previewData is everything a preview shows. Its version (below) is a hash
// of these fields, so a link's image URL changes exactly when the picture
// would.
type previewData struct {
	Name    string
	Context string // category · area
	// ShowAggregate follows the page's rule: no average below 3 reviews.
	ShowAggregate bool
	Average       float64
	Count         int
	Distribution  [5]int // index 0 = 1★
	// Localized labels.
	CountLabel string // "214 reviews"
	FewLabel   string // shown instead of the average when there isn't one
	Lang       string
	// Unsupported means the fonts can't draw the name or area without
	// losing letters; the site-wide image is used instead.
	Unsupported bool
}

func (d previewData) version() string {
	h := sha256.New()
	_, _ = fmt.Fprintf(h, "%s|%s|%s|%t|%.1f|%d|%v|%s|%s|%s", previewVersion, d.Name, d.Context,
		d.ShowAggregate, d.Average, d.Count, d.Distribution, d.CountLabel, d.FewLabel, d.Lang)
	return hex.EncodeToString(h.Sum(nil))[:12]
}

// ---- fonts ----

type previewFonts struct {
	figtree800, figtree600, benaiah, noto600 *sfnt.Font
	// wordmark is pre-scaled to its drawn size, once.
	wordmark *image.RGBA
}

const wordmarkH = 44

var (
	loadPreviewFontsOnce sync.Once
	loadedPreviewFonts   *previewFonts
	errPreviewFonts      error
)

func loadPreviewFonts() (*previewFonts, error) {
	loadPreviewFontsOnce.Do(func() {
		parse := func(name string) *sfnt.Font {
			if errPreviewFonts != nil {
				return nil
			}
			b, err := ogAssets.ReadFile("ogassets/" + name)
			if err != nil {
				errPreviewFonts = err
				return nil
			}
			f, err := opentype.Parse(b)
			if err != nil {
				errPreviewFonts = fmt.Errorf("parsing %s: %w", name, err)
			}
			return f
		}
		fs := &previewFonts{
			figtree800: parse("figtree-800.ttf"),
			figtree600: parse("figtree-600.ttf"),
			benaiah:    parse("benaiah-700.ttf"),
			noto600:    parse("noto-ethiopic-600.ttf"),
		}
		if errPreviewFonts != nil {
			return
		}
		b, err := ogAssets.ReadFile("ogassets/wordmark.png")
		var src image.Image
		if err == nil {
			src, err = png.Decode(bytes.NewReader(b))
		}
		if err != nil {
			errPreviewFonts = fmt.Errorf("loading wordmark: %w", err)
			return
		}
		w := src.Bounds().Dx() * wordmarkH / src.Bounds().Dy()
		fs.wordmark = image.NewRGBA(image.Rect(0, 0, w, wordmarkH))
		draw.CatmullRom.Scale(fs.wordmark, fs.wordmark.Bounds(), src, src.Bounds(), draw.Src, nil)
		loadedPreviewFonts = fs
	})
	return loadedPreviewFonts, errPreviewFonts
}

// stack is a list of faces tried in order for each character: Latin from
// Figtree, Ethiopic from Benaiah, and Noto for what Benaiah lacks.
type stack struct {
	fonts []*sfnt.Font
	faces []font.Face
	buf   sfnt.Buffer
}

func newStack(size float64, fonts ...*sfnt.Font) (*stack, error) {
	s := &stack{fonts: fonts}
	for _, f := range fonts {
		face, err := opentype.NewFace(f, &opentype.FaceOptions{Size: size, DPI: 72, Hinting: font.HintingNone})
		if err != nil {
			return nil, err
		}
		s.faces = append(s.faces, face)
	}
	return s, nil
}

// faceFor returns the first face that has a glyph for r, or the last face
// (whose notdef box then shows) if none does.
func (s *stack) faceFor(r rune) int {
	for i, f := range s.fonts {
		if gi, err := f.GlyphIndex(&s.buf, r); err == nil && gi != 0 {
			return i
		}
	}
	return len(s.fonts) - 1
}

// covers reports whether every character of text has a glyph in the stack.
func (s *stack) covers(text string) bool {
	for _, r := range text {
		if unicode.IsSpace(r) {
			continue
		}
		i := s.faceFor(r)
		if gi, err := s.fonts[i].GlyphIndex(&s.buf, r); err != nil || gi == 0 {
			return false
		}
	}
	return true
}

func (s *stack) measure(text string) fixed.Int26_6 {
	return s.draw(nil, text, 0, 0, nil)
}

// draw renders text with its baseline at (x, y) and returns its advance;
// with a nil dst it only measures. Kerning applies between characters from
// the same face.
func (s *stack) draw(dst draw.Image, text string, x, y int, col color.Color) fixed.Int26_6 {
	dot := fixed.P(x, y)
	start := dot.X
	prevFace, prev := -1, rune(0)
	for _, r := range text {
		i := s.faceFor(r)
		face := s.faces[i]
		if i == prevFace {
			dot.X += face.Kern(prev, r)
		}
		if dst != nil {
			d := font.Drawer{Dst: dst, Src: image.NewUniform(col), Face: face, Dot: dot}
			d.DrawString(string(r))
		}
		adv, _ := face.GlyphAdvance(r)
		dot.X += adv
		prevFace, prev = i, r
	}
	return dot.X - start
}

// coverage reports whether fonts can draw every letter and digit of
// text, and returns text without the other characters none of them has
// (emoji, dingbats), which would otherwise be drawn as gaps.
func coverage(text string, fonts ...*sfnt.Font) (cleaned string, ok bool) {
	var buf sfnt.Buffer
	has := func(r rune) bool {
		for _, f := range fonts {
			if gi, err := f.GlyphIndex(&buf, r); err == nil && gi != 0 {
				return true
			}
		}
		return false
	}
	ok = true
	var b strings.Builder
	for _, r := range text {
		switch {
		case unicode.IsSpace(r) || has(r):
			b.WriteRune(r)
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			ok = false
		}
	}
	return strings.Join(strings.Fields(b.String()), " "), ok
}

// ---- layout ----

const ellipsis = "…"

// wrap breaks text into at most maxLines lines no wider than width, ending
// the last kept line with an ellipsis if anything was cut. A word too wide
// for a line on its own is broken between characters.
func wrap(s *stack, text string, width fixed.Int26_6, maxLines int) []string {
	var lines []string
	line := ""
	fits := func(t string) bool { return s.measure(t) <= width }
	for _, word := range strings.Fields(text) {
		candidate := word
		if line != "" {
			candidate = line + " " + word
		}
		if fits(candidate) {
			line = candidate
			continue
		}
		if line != "" {
			lines = append(lines, line)
		}
		for !fits(word) {
			// Break the word at the most characters that fit.
			rs := []rune(word)
			n := len(rs) - 1
			for n > 1 && !fits(string(rs[:n])) {
				n--
			}
			if n < 1 {
				n = 1 // always make progress, even past one too-wide character
			}
			lines = append(lines, string(rs[:n]))
			word = string(rs[n:])
		}
		line = word
	}
	if line != "" {
		lines = append(lines, line)
	}
	if len(lines) <= maxLines {
		return lines
	}
	lines = lines[:maxLines]
	lines[maxLines-1] = truncate(s, lines[maxLines-1], width, true)
	return lines
}

// truncate shortens text to fit width with a trailing ellipsis; force adds
// the ellipsis even when the text already fits (the text after it was cut).
func truncate(s *stack, text string, width fixed.Int26_6, force bool) string {
	if !force && s.measure(text) <= width {
		return text
	}
	full := []rune(strings.TrimSpace(text))
	rs := full
	for len(rs) > 0 && s.measure(string(rs)+ellipsis) > width {
		rs = rs[:len(rs)-1]
	}
	// Prefer ending on a whole word, unless that throws away most of the line.
	if len(rs) < len(full) && !unicode.IsSpace(full[len(rs)]) {
		if i := strings.LastIndexFunc(string(rs), unicode.IsSpace); i > 0 && len([]rune(string(rs)[:i])) > len(rs)/2 {
			rs = []rune(string(rs)[:i])
		}
	}
	return strings.TrimRightFunc(string(rs), func(r rune) bool { return unicode.IsSpace(r) || r == '·' || r == ',' }) + ellipsis
}

// nameSize is the design's rule: short names large, longer ones smaller.
func nameSize(name string) float64 {
	if len([]rune(name)) <= 22 {
		return 92
	}
	return 60
}

func hasEthiopic(s string) bool {
	for _, r := range s {
		if unicode.Is(unicode.Ethiopic, r) {
			return true
		}
	}
	return false
}

// roundHalf rounds a rating to the nearest half star.
func roundHalf(v float64) float64 {
	return math.Round(v*2) / 2
}

// ---- drawing ----

func fill(dst *image.RGBA, r image.Rectangle, c color.Color) {
	draw.Draw(dst, r, image.NewUniform(c), image.Point{}, draw.Src)
}

// star draws a five-point star centred on (cx, cy) with outer radius rad,
// green up to frac (0–1) of its width and grey beyond. The rasterizer and
// mask cover only the star's box, not the whole picture.
func star(dst *image.RGBA, cx, cy, rad, frac float64) {
	box := image.Rect(int(cx-rad)-1, int(cy-rad)-1, int(cx+rad)+2, int(cy+rad)+2)
	ras := vector.NewRasterizer(box.Dx(), box.Dy())
	ox, oy := cx-float64(box.Min.X), cy-float64(box.Min.Y)
	for i := 0; i < 10; i++ {
		r := rad
		if i%2 == 1 {
			r = rad * 0.48
		}
		a := -math.Pi/2 + float64(i)*math.Pi/5
		x, y := float32(ox+r*math.Cos(a)), float32(oy+r*math.Sin(a))
		if i == 0 {
			ras.MoveTo(x, y)
		} else {
			ras.LineTo(x, y)
		}
	}
	ras.ClosePath()
	mask := image.NewAlpha(image.Rect(0, 0, box.Dx(), box.Dy()))
	ras.Draw(mask, mask.Bounds(), image.Opaque, image.Point{})
	split := int(math.Round(cx - rad + frac*2*rad))
	paint := func(r image.Rectangle, c color.Color) {
		draw.DrawMask(dst, r, image.NewUniform(c), image.Point{}, mask, r.Min.Sub(box.Min), draw.Over)
	}
	if split > box.Min.X {
		paint(image.Rect(box.Min.X, box.Min.Y, split, box.Max.Y), colGreen)
	}
	if split < box.Max.X {
		paint(image.Rect(split, box.Min.Y, box.Max.X, box.Max.Y), colStarEmpty)
	}
}

// bar draws a rounded bar of height h from x over width w, rasterized
// over its own box only.
func bar(dst *image.RGBA, x, y, w, h float64, c color.Color) {
	if w < h {
		w = h
	}
	box := image.Rect(int(math.Floor(x)), int(math.Floor(y)), int(math.Ceil(x+w)), int(math.Ceil(y+h)))
	ras := vector.NewRasterizer(box.Dx(), box.Dy())
	// A stadium: two half circles joined by straight edges.
	const k = 0.5523
	x0, y0 := float32(x-float64(box.Min.X)), float32(y-float64(box.Min.Y))
	x1, y1 := x0+float32(w), y0+float32(h)
	rf := float32(h / 2)
	cy := y0 + rf
	kk := float32(k) * rf
	ras.MoveTo(x0+rf, y0)
	ras.LineTo(x1-rf, y0)
	ras.CubeTo(x1-rf+kk, y0, x1, cy-kk, x1, cy)
	ras.CubeTo(x1, cy+kk, x1-rf+kk, y1, x1-rf, y1)
	ras.LineTo(x0+rf, y1)
	ras.CubeTo(x0+rf-kk, y1, x0, cy+kk, x0, cy)
	ras.CubeTo(x0, cy-kk, x0+rf-kk, y0, x0+rf, y0)
	ras.ClosePath()
	ras.Draw(dst, box, image.NewUniform(c), image.Point{})
}

// renderPreview draws the place preview and encodes it as PNG.
func renderPreview(d previewData) ([]byte, error) {
	fs, err := loadPreviewFonts()
	if err != nil {
		return nil, err
	}
	img := image.NewRGBA(image.Rect(0, 0, previewW, previewH))
	fill(img, img.Bounds(), colGround)
	fill(img, image.Rect(panelX, 0, previewW, previewH), colPanel)
	fill(img, image.Rect(panelX, 0, panelX+1, previewH), colHairline)

	// Left: category · area, the name, the wordmark.
	small, err := newStack(30, fs.figtree600, fs.noto600)
	if err != nil {
		return nil, err
	}
	small.draw(img, truncate(small, d.Context, fixed.I(leftWidth), false), leftX, 104, colSecondary)

	size := nameSize(d.Name)
	name, err := newStack(size, fs.figtree800, fs.benaiah, fs.noto600)
	if err != nil {
		return nil, err
	}
	lineH := size * 1.02
	if hasEthiopic(d.Name) {
		lineH = size * 1.24
	}
	top := 137.0 // the top of the name block, under the context line
	for i, line := range wrap(name, d.Name, fixed.I(leftWidth), 3) {
		baseline := top + size*0.74 + float64(i)*lineH
		name.draw(img, line, leftX, int(math.Round(baseline)), colText)
	}

	wm := image.Rect(leftX, previewH-70-wordmarkH, leftX+fs.wordmark.Bounds().Dx(), previewH-70)
	draw.Draw(img, wm, fs.wordmark, image.Point{}, draw.Over)

	// Right: the rating, or the review count when there isn't one yet.
	x := panelX + panelPad
	label, err := newStack(28, fs.figtree600, fs.noto600)
	if err != nil {
		return nil, err
	}
	if d.ShowAggregate {
		big, err := newStack(150, fs.figtree800)
		if err != nil {
			return nil, err
		}
		big.draw(img, strconv.FormatFloat(d.Average, 'f', 1, 64), x-6, 180, colText)

		rounded := roundHalf(d.Average)
		const starR, starGap = 15.0, 8.0
		for i := 0; i < 5; i++ {
			frac := math.Max(0, math.Min(1, rounded-float64(i)))
			star(img, float64(x)+starR+float64(i)*(2*starR+starGap), 228, starR, frac)
		}
		label.draw(img, truncate(label, d.CountLabel, fixed.I(panelInner), false), x, 284, colSecondary)

		digits, err := newStack(24, fs.figtree600)
		if err != nil {
			return nil, err
		}
		const barX, barW, barH = 35, 256, 10
		for row := 0; row < 5; row++ {
			stars := 5 - row
			cy := 372 + row*43
			digits.draw(img, strconv.Itoa(stars), x, cy+9, colSecondary)
			bar(img, float64(x+barX), float64(cy-barH/2), barW, barH, colTrack)
			if count := d.Distribution[stars-1]; count > 0 && d.Count > 0 {
				bar(img, float64(x+barX), float64(cy-barH/2), barW*float64(count)/float64(d.Count), barH, colText)
			}
		}
	} else {
		headSize := 44.0
		if d.Count == 0 {
			headSize = 36 // "No reviews yet." stays on one line
		}
		head, err := newStack(headSize, fs.figtree800, fs.benaiah, fs.noto600)
		if err != nil {
			return nil, err
		}
		y := 170
		for _, line := range wrap(head, d.CountLabel, fixed.I(panelInner), 2) {
			head.draw(img, line, x, y, colText)
			y += int(headSize * 1.22)
		}
		if d.FewLabel != "" {
			y += 14
			for _, line := range wrap(label, d.FewLabel, fixed.I(panelInner), 4) {
				label.draw(img, line, x, y, colSecondary)
				y += 38
			}
		}
	}

	var buf bytes.Buffer
	enc := png.Encoder{CompressionLevel: png.BestCompression}
	if err := enc.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
