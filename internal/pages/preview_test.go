package pages

import (
	"bytes"
	"image/png"
	"strings"
	"testing"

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
