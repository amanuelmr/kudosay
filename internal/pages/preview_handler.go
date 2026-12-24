package pages

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"sync"

	"golang.org/x/sync/singleflight"

	"github.com/kudosay-platform/backend/internal/ratings"
	"github.com/kudosay-platform/backend/internal/targets"
)

// previewCacheSize bounds the in-memory cache of drawn previews (~30–60 KB
// each). Chat apps fetch an image once and keep it, so this only absorbs
// bursts, such as a link going round a busy group.
const previewCacheSize = 128

// previewCache keeps recently drawn previews by version, evicting the
// oldest. Drawing is limited to two at a time and deduplicated per
// version, so a burst of crawlers can't tie up the CPU.
type previewCache struct {
	mu    sync.Mutex
	items map[string][]byte
	order []string
	group singleflight.Group
	slots chan struct{}
}

func newPreviewCache() *previewCache {
	return &previewCache{items: map[string][]byte{}, slots: make(chan struct{}, 2)}
}

func (c *previewCache) get(ctx context.Context, d previewData) ([]byte, error) {
	key := d.version()
	c.mu.Lock()
	if b, ok := c.items[key]; ok {
		c.mu.Unlock()
		return b, nil
	}
	c.mu.Unlock()
	v, err, _ := c.group.Do(key, func() (any, error) {
		select {
		case c.slots <- struct{}{}:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
		defer func() { <-c.slots }()
		b, err := renderPreview(d)
		if err != nil {
			return nil, err
		}
		c.mu.Lock()
		if _, ok := c.items[key]; !ok {
			c.items[key] = b
			c.order = append(c.order, key)
			if len(c.order) > previewCacheSize {
				delete(c.items, c.order[0])
				c.order = c.order[1:]
			}
		}
		c.mu.Unlock()
		return b, nil
	})
	if err != nil {
		return nil, err
	}
	return v.([]byte), nil
}

// previewFor gathers what a place's preview shows, in lang, from data the
// page has already loaded.
func (h *Handler) previewFor(t targets.Target, category string, stats ratings.TargetStats, lang string) previewData {
	d := previewData{
		Name:         t.Name,
		Context:      strings.Join(nonEmpty(category, t.AddressText), " · "),
		Count:        stats.ReviewCount,
		Distribution: stats.Distribution,
		Lang:         lang,
	}
	d.ShowAggregate = stats.Confidence != "none" && stats.Average != nil
	if d.ShowAggregate {
		d.Average = *stats.Average
	}
	if stats.ReviewCount == 0 {
		d.CountLabel = translate(h.dicts, lang, "target.noReviews")
	} else {
		d.CountLabel = translate(h.dicts, lang, "target.reviews", "count", stats.ReviewCount)
		if !d.ShowAggregate {
			d.FewLabel = translate(h.dicts, lang, "target.notEnough")
		}
	}
	return d
}

// previewURL is the absolute og:image URL for a place, versioned by what
// the picture shows so chat apps fetch it again when the rating changes.
func (h *Handler) previewURL(slug string, d previewData) string {
	q := url.Values{"lang": {d.Lang}, "v": {d.version()}}
	return h.absURL("/og/t/" + url.PathEscape(slug) + ".png?" + q.Encode())
}

// placePreview serves GET /og/t/{slug}.png. The language comes only from
// ?lang= (never the request headers), so one URL always draws one picture.
func (h *Handler) placePreview(w http.ResponseWriter, r *http.Request) {
	slug, ok := strings.CutSuffix(r.PathValue("file"), ".png")
	if !ok || slug == "" {
		http.NotFound(w, r)
		return
	}
	lang := r.URL.Query().Get("lang")
	if !isLanguage(lang) {
		lang = languages[0]
	}
	ctx := r.Context()
	t, err := h.deps.Targets.GetByIDOrSlug(ctx, slug)
	if err != nil {
		h.failImage(w, r, err)
		return
	}
	if t.ModerationStatus == targets.ModerationMerged {
		into, err := h.deps.Targets.MergedInto(ctx, t.ID)
		if err != nil || into == nil {
			http.NotFound(w, r)
			return
		}
		survivor, err := h.deps.Targets.GetByIDOrSlug(ctx, into.String())
		if err != nil || survivor.ModerationStatus != targets.ModerationPublished {
			http.NotFound(w, r)
			return
		}
		http.Redirect(w, r, "/og/t/"+url.PathEscape(survivor.Slug)+".png?"+url.Values{"lang": {lang}}.Encode(), http.StatusMovedPermanently)
		return
	}
	if t.ModerationStatus != targets.ModerationPublished {
		http.NotFound(w, r)
		return
	}
	category := ""
	if cat, err := h.deps.Categories.GetByIDOrCode(ctx, t.CategoryID.String()); err == nil {
		category = categoryName(cat, lang)
	}
	stats, err := h.deps.Ratings.Stats(ctx, t.ID)
	if err != nil {
		h.failImage(w, r, err)
		return
	}
	d := h.previewFor(t, category, stats, lang)
	version := d.version()

	etag := `"og-` + version + `"`
	hd := w.Header()
	// A URL carrying the current version always draws this picture, so it
	// can be kept for good; any other (an old version, or none) is
	// re-checked hourly.
	if r.URL.Query().Get("v") == version {
		hd.Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		hd.Set("Cache-Control", "public, max-age=3600")
	}
	hd.Set("ETag", etag)
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	b, err := h.previews.get(ctx, d)
	if err != nil {
		h.failImage(w, r, err)
		return
	}
	hd.Set("Content-Type", "image/png")
	hd.Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(b)
}

// failImage answers an image request without an HTML error page.
func (h *Handler) failImage(w http.ResponseWriter, r *http.Request, err error) {
	if isNotFound(err) {
		http.NotFound(w, r)
		return
	}
	logPageError(r, err)
	http.Error(w, http.StatusText(http.StatusInternalServerError), http.StatusInternalServerError)
}
