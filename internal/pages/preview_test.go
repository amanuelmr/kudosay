package pages

import (
	"bytes"
	"context"
	"errors"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/image/math/fixed"

	"github.com/kudosay-platform/backend/internal/ratings"
	"github.com/kudosay-platform/backend/internal/targets"
)

func previewStacks(t *testing.T, size float64) *stack {
	t.Helper()
	fs, err := loadPreviewFonts()
	require.NoError(t, err)
	s, err := newStack(size, fs.figtree800, fs.benaiah, fs.noto600)
	require.NoError(t, err)
	return s
}

func TestPreviewNameSize(t *testing.T) {
	assert.Equal(t, 92.0, nameSize("Abol Coffee House"))
	assert.Equal(t, 92.0, nameSize(strings.Repeat("a", 22)))
	assert.Equal(t, 60.0, nameSize(strings.Repeat("a", 23)))
	assert.Equal(t, 92.0, nameSize("ቶሞካ ቡና ፒያሳ"), "counted in characters, not bytes")
}

func TestPreviewStarsRoundToHalves(t *testing.T) {
	for in, want := range map[float64]float64{4.8: 5, 4.7: 4.5, 4.3: 4.5, 4.2: 4, 3.6: 3.5, 1.0: 1} {
		assert.Equal(t, want, roundHalf(in), "%v", in)
	}
}

func TestPreviewNameWrapsToThreeLines(t *testing.T) {
	s := previewStacks(t, 60)
	width := fixed.I(leftWidth)
	lines := wrap(s, "Bole Medhanialem Mobile Phone and Laptop Repair Center Number Two Branch Office", width, 3)
	require.Len(t, lines, 3)
	assert.True(t, strings.HasSuffix(lines[2], "…"), lines[2])
	for _, l := range lines {
		assert.LessOrEqual(t, s.measure(l), width, l)
	}
	assert.Equal(t, []string{"Abol Coffee House"}, wrap(s, "Abol Coffee House", width, 3))

	long := wrap(s, strings.Repeat("W", 60), width, 3)
	for _, l := range long {
		assert.LessOrEqual(t, s.measure(l), width, "a word wider than a line is broken")
	}
}

func TestPreviewTruncateEndsOnAWord(t *testing.T) {
	s := previewStacks(t, 30)
	got := truncate(s, "Electronics & Phone Repair · Bole Medhanialem, next to Friendship Mall", fixed.I(leftWidth), false)
	assert.True(t, strings.HasSuffix(got, "…"))
	assert.NotContains(t, got, "Medhaniale…", "cut between words, not inside one")
	assert.Equal(t, "Short", truncate(s, "Short", fixed.I(leftWidth), false))
}

func TestPreviewDrawsEthiopicNames(t *testing.T) {
	s := previewStacks(t, 92)
	// ኰ is one of the syllables Benaiah lacks; Noto fills it in.
	for _, name := range []string{"ቶሞካ ቡና ፒያሳ", "ቋንቋ ኳስ ጓደኛ", "ኰ ዀ", "Kategna ቃተኛ"} {
		assert.True(t, s.covers(name), name)
	}
	assert.True(t, hasEthiopic("Kategna ቃተኛ"))
	assert.False(t, hasEthiopic("Kategna"))
}

func TestPreviewFor(t *testing.T) {
	h, _ := newTestHandler(t, Config{BaseURL: "https://kudosay.example"})
	place := targets.Target{Name: "Abol Coffee House", Slug: "abol-coffee-house", AddressText: "Bole"}
	avg := 4.8
	rated := ratings.TargetStats{ReviewCount: 214, Average: &avg, Confidence: "high", Distribution: [5]int{4, 2, 8, 29, 171}}

	d := h.previewFor(place, "Restaurants & Cafés", rated, "en")
	assert.True(t, d.ShowAggregate)
	assert.Equal(t, "Restaurants & Cafés · Bole", d.Context)
	assert.Equal(t, "214 reviews", d.CountLabel)
	assert.Empty(t, d.FewLabel)
	assert.Equal(t, d.version(), h.previewFor(place, "Restaurants & Cafés", rated, "en").version(), "stable")
	assert.NotEqual(t, d.version(), h.previewFor(place, "ምግብ ቤቶች እና ካፌዎች", rated, "am").version())

	few := h.previewFor(place, "", ratings.TargetStats{ReviewCount: 2, Confidence: "none", Distribution: [5]int{0, 0, 0, 1, 1}}, "en")
	assert.False(t, few.ShowAggregate, "same rule as the page: no average below 3 reviews")
	assert.Equal(t, "2 reviews", few.CountLabel)
	assert.Equal(t, "Not enough reviews yet for a reliable rating.", few.FewLabel)
	assert.Equal(t, "Bole", few.Context)

	none := h.previewFor(place, "", ratings.TargetStats{Confidence: "none"}, "am")
	assert.Equal(t, "እስካሁን ግምገማ የለም።", none.CountLabel)
	assert.Empty(t, none.FewLabel)

	u := h.previewURL(place.Slug, d)
	assert.True(t, strings.HasPrefix(u, "https://kudosay.example/og/t/abol-coffee-house.png?lang=en&v="), u)
}

func TestRenderPreview(t *testing.T) {
	for _, d := range []previewData{
		{Name: "Abol Coffee House", Context: "Restaurants & Cafés · Bole", ShowAggregate: true, Average: 4.8, Count: 214, Distribution: [5]int{4, 2, 8, 29, 171}, CountLabel: "214 reviews", Lang: "en"},
		{Name: "ቶሞካ ቡና", Context: "ፒያሳ", Count: 2, CountLabel: "2 ግምገማዎች", FewLabel: "ለአስተማማኝ ደረጃ ገና በቂ ግምገማዎች የሉም።", Lang: "am"},
	} {
		b, err := renderPreview(d)
		require.NoError(t, err)
		img, err := png.Decode(bytes.NewReader(b))
		require.NoError(t, err)
		assert.Equal(t, previewW, img.Bounds().Dx())
		assert.Equal(t, previewH, img.Bounds().Dy())
		assert.Less(t, len(b), 100<<10)
	}
}

func TestPreviewRouteNeedsAPNGName(t *testing.T) {
	_, mux := newTestHandler(t, Config{})
	assert.Equal(t, 404, get(mux, "/og/t/abol-coffee-house").Code)
	assert.Equal(t, 404, get(mux, "/og/t/.png").Code)
}

func TestPreviewErrorsAreNotCached(t *testing.T) {
	h, _ := newTestHandler(t, Config{})
	h.previews.render = func(previewData) ([]byte, error) { return nil, errors.New("drawing failed") }
	d := previewData{Name: "Abol Coffee House", Count: 1, CountLabel: "1 review", Lang: "en"}
	req := httptest.NewRequest(http.MethodGet, "/og/t/abol.png?lang=en&v="+d.version(), nil)
	rec := httptest.NewRecorder()
	h.servePreview(rec, req, d)
	assert.Equal(t, http.StatusInternalServerError, rec.Code)
	assert.Equal(t, "no-store", rec.Header().Get("Cache-Control"), "a failure must not be kept for a year")
	assert.Empty(t, rec.Header().Get("ETag"))
}

func TestPreviewServesAndRevalidates(t *testing.T) {
	h, _ := newTestHandler(t, Config{})
	h.previews.render = func(previewData) ([]byte, error) { return []byte("\x89PNG fake"), nil }
	d := previewData{Name: "Abol Coffee House", Count: 1, CountLabel: "1 review", Lang: "en"}
	etag := `"og-` + d.version() + `"`

	rec := httptest.NewRecorder()
	h.servePreview(rec, httptest.NewRequest(http.MethodGet, "/og/t/abol.png?v="+d.version(), nil), d)
	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "public, max-age=31536000, immutable", rec.Header().Get("Cache-Control"))
	assert.Equal(t, etag, rec.Header().Get("ETag"))

	for _, inm := range []string{etag, `"x", W/` + etag, "*"} {
		req := httptest.NewRequest(http.MethodGet, "/og/t/abol.png", nil)
		req.Header.Set("If-None-Match", inm)
		rec := httptest.NewRecorder()
		h.servePreview(rec, req, d)
		assert.Equal(t, http.StatusNotModified, rec.Code, inm)
	}
}

func TestPreviewOfAnUndrawableNameUsesTheSiteImage(t *testing.T) {
	h, _ := newTestHandler(t, Config{})
	rec := httptest.NewRecorder()
	h.servePreview(rec, httptest.NewRequest(http.MethodGet, "/og/t/x.png", nil), previewData{Unsupported: true})
	assert.Equal(t, http.StatusFound, rec.Code)
	assert.Equal(t, "/static/og.png", rec.Header().Get("Location"))
}

func TestPreviewCoverage(t *testing.T) {
	h, _ := newTestHandler(t, Config{})
	place := func(name string) targets.Target { return targets.Target{Name: name, AddressText: "Bole"} }
	stats := ratings.TargetStats{Confidence: "none"}

	d := h.previewFor(place("Café 🍕 Pizza Łódź Şişli ✓"), "", stats, "en")
	assert.False(t, d.Unsupported, "Latin Extended-A letters are drawn")
	assert.Equal(t, "Café Pizza Łódź Şişli", d.Name, "symbols the fonts lack are left out, not drawn as gaps")

	d = h.previewFor(place("Ресторан Москва"), "", stats, "en")
	assert.True(t, d.Unsupported, "letters the fonts lack mean the site-wide picture")

	d = h.previewFor(place("ቶሞካ ቡና"), "ምግብ ቤቶች እና ካፌዎች", stats, "am")
	assert.False(t, d.Unsupported)

	b := base{Lang: "en", dicts: h.dicts, OGImage: "site"}
	h.setPlacePreview(&b, place("Ресторан"), "", stats)
	assert.Equal(t, "site", b.OGImage, "the page keeps the site-wide image")
}

// TestPreviewCacheSharesOneDrawing: concurrent requests for one picture
// draw it once, and a caller that gives up doesn't fail the others.
func TestPreviewCacheSharesOneDrawing(t *testing.T) {
	c := newPreviewCache()
	var calls atomic.Int32
	release := make(chan struct{})
	c.render = func(previewData) ([]byte, error) {
		calls.Add(1)
		<-release
		return []byte("png"), nil
	}
	d := previewData{Name: "Abol", Lang: "en"}

	gone, cancel := context.WithCancel(context.Background())
	results := make(chan error, 3)
	go func() { _, err := c.get(gone, d); results <- err }()
	time.Sleep(20 * time.Millisecond) // let the first caller start the drawing
	var wg sync.WaitGroup
	for range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			b, err := c.get(context.Background(), d)
			if err == nil && string(b) != "png" {
				err = errors.New("wrong bytes")
			}
			results <- err
		}()
	}
	time.Sleep(20 * time.Millisecond)
	cancel() // the client that started the drawing hangs up
	assert.ErrorIs(t, <-results, context.Canceled)
	close(release)
	wg.Wait()
	assert.NoError(t, <-results)
	assert.NoError(t, <-results)
	assert.Equal(t, int32(1), calls.Load(), "drawn once")

	b, err := c.get(context.Background(), d)
	require.NoError(t, err)
	assert.Equal(t, "png", string(b), "then served from the cache")
	assert.Equal(t, int32(1), calls.Load())
}

func TestWrapBreaksAWordWiderThanALine(t *testing.T) {
	s := previewStacks(t, 92)
	lines := wrap(s, "W", fixed.I(10), 3)
	assert.Equal(t, []string{"W"}, lines, "a single character wider than the line still moves on")
}
