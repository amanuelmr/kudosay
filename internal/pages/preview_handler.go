package pages

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/kudosay-platform/backend/internal/ratings"
	"github.com/kudosay-platform/backend/internal/targets"
)

// previewCacheSize bounds the in-memory cache of drawn previews (~30–60 KB
// each). Chat apps fetch an image once and keep it, so this only absorbs
// bursts, such as a link going round a busy group.
const previewCacheSize = 128

// previewRenderTimeout bounds one shared drawing, including the wait for a
// drawing slot. It runs apart from any one request (see get).
const previewRenderTimeout = 15 * time.Second

// previewCache keeps recently drawn previews by version, evicting the
// oldest. Drawing is limited to two at a time and deduplicated per
// version, so a burst of crawlers can't tie up the CPU.
type previewCache struct {
	mu    sync.Mutex
	items map[string][]byte
	order []string
	group singleflight.Group
	slots chan struct{}
	// render draws a preview; tests replace it.
	render func(previewData) ([]byte, error)
}

func newPreviewCache() *previewCache {
	return &previewCache{items: map[string][]byte{}, slots: make(chan struct{}, 2), render: renderPreview}
}

func (c *previewCache) get(ctx context.Context, d previewData) ([]byte, error) {
	key := d.version()
	c.mu.Lock()
	if b, ok := c.items[key]; ok {
		c.mu.Unlock()
		return b, nil
	}
	c.mu.Unlock()
	// The drawing is shared by every request for this version, so it runs on
	// a context none of them owns: one client hanging up mustn't fail the
	// others. Each caller still stops waiting when its own request ends.
	work, cancel := context.WithTimeout(context.WithoutCancel(ctx), previewRenderTimeout)
	ch := c.group.DoChan(key, func() (any, error) {
		defer cancel()
		select {
		case c.slots <- struct{}{}:
		case <-work.Done():
			return nil, work.Err()
		}
		defer func() { <-c.slots }()
		b, err := c.render(d)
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
	select {
	case res := <-ch:
		// The drawing is done (by this call or one it joined); release this
		// caller's timer. A caller that stops waiting early leaves it to
		// the drawing's own defer, or to the timeout if it only joined.
		cancel()
		if res.Err != nil {
			return nil, res.Err
		}
		return res.Val.([]byte), nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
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
	// Never draw a name with letters missing: symbols the fonts lack (emoji)
	// are left out, and a name or area with letters they lack gets the
	// site-wide picture instead.
	if fs, err := loadPreviewFonts(); err == nil {
		var nameOK, ctxOK bool
		d.Name, nameOK = coverage(d.Name, fs.figtree800, fs.benaiah, fs.noto600)
		d.Context, ctxOK = coverage(d.Context, fs.figtree600, fs.noto600)
		d.Unsupported = !nameOK || !ctxOK || d.Name == ""
	} else {
		d.Unsupported = true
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
	h.servePreview(w, r, h.previewFor(t, category, stats, lang))
}

// servePreview answers with the drawn preview. Cache headers go on only
// with a picture: an error is never cached.
func (h *Handler) servePreview(w http.ResponseWriter, r *http.Request, d previewData) {
	if d.Unsupported {
		http.Redirect(w, r, "/static/og.png", http.StatusFound)
		return
	}
	version := d.version()
	etag := `"og-` + version + `"`
	hd := w.Header()
	if etagMatches(r.Header.Get("If-None-Match"), etag) {
		hd.Set("ETag", etag)
		hd.Set("Cache-Control", previewCacheControl(r, version))
		w.WriteHeader(http.StatusNotModified)
		return
	}
	b, err := h.previews.get(r.Context(), d)
	if err != nil {
		h.failImage(w, r, err)
		return
	}
	hd.Set("ETag", etag)
	hd.Set("Cache-Control", previewCacheControl(r, version))
	hd.Set("Content-Type", "image/png")
	hd.Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(b)
}

// previewCacheControl: a URL carrying the current version always draws
// this picture, so it can be kept for good; any other (an old version, or
// none) is re-checked hourly.
func previewCacheControl(r *http.Request, version string) string {
	if r.URL.Query().Get("v") == version {
		return "public, max-age=31536000, immutable"
	}
	return "public, max-age=3600"
}

// etagMatches reads an If-None-Match header: a list of tags, any of them
// possibly weak (W/), or "*".
func etagMatches(header, etag string) bool {
	for _, tag := range strings.Split(header, ",") {
		tag = strings.TrimPrefix(strings.TrimSpace(tag), "W/")
		if tag == etag || tag == "*" {
			return true
		}
	}
	return false
}

// failImage answers an image request without an HTML error page.
func (h *Handler) failImage(w http.ResponseWriter, r *http.Request, err error) {
	if isNotFound(err) {
		http.NotFound(w, r)
		return
	}
	logPageError(r, err)
	w.Header().Set("Cache-Control", "no-store")
	http.Error(w, http.StatusText(http.StatusInternalServerError), http.StatusInternalServerError)
}
