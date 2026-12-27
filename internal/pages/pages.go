// Package pages is Kudosay's thin server-rendered web layer
// (docs/mobile-plan.md §1): target profiles, review permalinks, and the
// Trust Center, so a link shared on Telegram lands somewhere readable
// without the app; plus a home page, category pages and a sitemap, so the
// places can be found from a search engine too (discovery.go). Plain HTML with one small stylesheet and no JavaScript,
// sized for the slow connections docs/frontend-handoff.md §5 budgets for.
package pages

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"io/fs"
	"log/slog"
	"math"
	"mime"
	"net/http"
	"net/url"
	"path"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"github.com/kudosay-platform/backend/internal/categories"
	"github.com/kudosay-platform/backend/internal/platform/web"
	"github.com/kudosay-platform/backend/internal/ratings"
	"github.com/kudosay-platform/backend/internal/reviews"
	"github.com/kudosay-platform/backend/internal/targets"
	"github.com/kudosay-platform/backend/internal/users"
)

//go:embed templates/*.html
var templateFS embed.FS

//go:embed static
var staticFS embed.FS

const reviewsPerPage = 20

// Dependencies are the read methods the pages reuse from the API modules,
// so both surfaces apply the same publication and aggregation rules.
type Dependencies struct {
	Targets    *targets.Repo
	Ratings    *ratings.Repo
	Reviews    *reviews.Repo
	Categories *categories.Repo
}

type Config struct {
	// BaseURL is the public origin used for canonical and Open Graph URLs.
	BaseURL string
	// StoragePublicBaseURL is where review photos are served from; its
	// origin is allowed by the page CSP.
	StoragePublicBaseURL string
	// AndroidDownloadURL is where "Download for Android" points (the APK);
	// without it the pages show no download. AndroidDownloadSize is shown on
	// the button ("35 MB"). IOSInviteURL is where iPhone users ask for an
	// invite; without it the pages just say iPhone is by invite.
	AndroidDownloadURL  string
	AndroidDownloadSize string
	IOSInviteURL        string
	AndroidPackage      string
	AndroidCertSHA256s  []string
	// PrivacyContact is the address for data requests shown on /privacy,
	// and for questions about /terms; without it the pages point to the
	// app's own controls.
	PrivacyContact string
}

type Handler struct {
	deps      Dependencies
	cfg       Config
	dicts     map[string]dictionary
	templates map[string]*template.Template
	csp       string
	// previews caches drawn per-place link previews (preview_handler.go).
	previews *previewCache
	// static is the embedded /static tree; gzipped holds the text files in
	// it (CSS, SVG) compressed once at startup.
	static  fs.FS
	gzipped map[string][]byte
	// cssVersion is a hash of the stylesheet, put in its URL so a new
	// deploy's styles aren't hidden behind a day of browser cache.
	cssVersion string
}

func NewHandler(deps Dependencies, cfg Config) (*Handler, error) {
	dicts, err := loadDictionaries()
	if err != nil {
		return nil, err
	}
	h := &Handler{deps: deps, cfg: cfg, dicts: dicts, templates: map[string]*template.Template{}, previews: newPreviewCache()}
	for _, name := range []string{"home", "category", "target", "review", "trust", "privacy", "terms", "notfound"} {
		t, err := template.New("layout.html").Funcs(funcs).
			ParseFS(templateFS, "templates/layout.html", "templates/partials.html", "templates/"+name+".html")
		if err != nil {
			return nil, fmt.Errorf("parsing %s template: %w", name, err)
		}
		h.templates[name] = t
	}
	img := "'self'"
	if u, err := url.Parse(cfg.StoragePublicBaseURL); err == nil && u.Scheme != "" && u.Host != "" {
		img += " " + u.Scheme + "://" + u.Host
	}
	h.csp = "default-src 'none'; style-src 'self'; font-src 'self'; img-src " + img +
		"; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

	h.static, _ = fs.Sub(staticFS, "static")
	h.gzipped = map[string][]byte{}
	err = fs.WalkDir(h.static, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !compressible(name) {
			return err
		}
		raw, err := fs.ReadFile(h.static, name)
		if err != nil {
			return err
		}
		h.gzipped[name] = gzipBytes(raw)
		if name == "site.css" {
			sum := sha256.Sum256(raw)
			h.cssVersion = hex.EncodeToString(sum[:6])
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("reading static files: %w", err)
	}
	return h, nil
}

func (h *Handler) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /{$}", h.home)
	mux.HandleFunc("GET /c/{code}", h.category)
	mux.HandleFunc("GET /t/{slug}", h.target)
	mux.HandleFunc("GET /r/{id}", h.review)
	mux.HandleFunc("GET /og/t/{file}", h.placePreview)
	mux.HandleFunc("GET /trust", h.trust)
	mux.HandleFunc("GET /privacy", h.privacy)
	mux.HandleFunc("GET /terms", h.terms)
	mux.HandleFunc("GET /banner/dismiss", h.dismissBanner)
	mux.HandleFunc("GET /.well-known/assetlinks.json", h.assetLinks)
	mux.HandleFunc("GET /robots.txt", h.robots)
	mux.HandleFunc("GET /sitemap.xml", h.sitemap)
	mux.HandleFunc("GET /favicon.ico", h.favicon)
	files := http.StripPrefix("/static/", http.FileServerFS(h.static))
	mux.Handle("GET /static/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=86400")
		name := strings.TrimPrefix(r.URL.Path, "/static/")
		if body, ok := h.gzipped[name]; ok {
			w.Header().Set("Vary", "Accept-Encoding")
			if acceptsGzip(r) {
				w.Header().Set("Content-Type", mime.TypeByExtension(path.Ext(name)))
				w.Header().Set("Content-Encoding", "gzip")
				_, _ = w.Write(body)
				return
			}
		}
		files.ServeHTTP(w, r)
	}))
}

// base is the data every template gets: language, strings, and the shared
// head/header/footer fields.
type base struct {
	Lang        string
	Title       string
	Description string
	Canonical   string
	// Alternates are the hreflang URLs: each language explicitly, and the
	// bare path (language picked from the browser) as x-default.
	AltEN, AltAM, AltDefault string
	OGImage                  string
	// OGImageAlt describes OGImage; empty means the site-wide image.
	OGImageAlt    string
	LangSwitchURL string
	// AppLink is the app's own deep link. html/template rejects non-http
	// schemes, so it's built here from an escaped slug and marked trusted.
	AppLink template.URL
	// Download is how to get the app; nil hides every download prompt.
	Download *download
	// BandTitle and BandBody are the closing call to write a review.
	BandTitle, BandBody string
	OGType              string
	Year                int
	// CSSVersion busts the stylesheet's cache when it changes.
	CSSVersion   string
	dicts        map[string]dictionary
	explicitLang bool
}

// T renders a localized string; args are name/value pairs (see translate).
func (b base) T(key string, args ...any) string { return translate(b.dicts, b.Lang, key, args...) }

// Link adds ?lang= to internal links when the reader chose a language
// explicitly, so it sticks while they browse.
func (b base) Link(path string, query url.Values) string {
	if query == nil {
		query = url.Values{}
	}
	if b.explicitLang {
		query.Set("lang", b.Lang)
	}
	if len(query) == 0 {
		return path
	}
	return path + "?" + query.Encode()
}

func (h *Handler) newBase(r *http.Request, path string) base {
	lang, explicit := pickLanguage(r)
	other := "am"
	if lang == "am" {
		other = "en"
	}
	switchQuery := r.URL.Query()
	switchQuery.Set("lang", other)
	abs := h.absURL(path)
	b := base{
		Lang: lang,
		// A page chosen by ?lang= is its own language version; the bare URL
		// negotiates and is the x-default.
		Canonical:     abs,
		AltEN:         abs + "?lang=en",
		AltAM:         abs + "?lang=am",
		AltDefault:    abs,
		OGImage:       h.absURL("/static/og.png"),
		LangSwitchURL: path + "?" + switchQuery.Encode(),
		OGType:        "website",
		dicts:         h.dicts,
		explicitLang:  explicit,
		Year:          time.Now().Year(),
		CSSVersion:    h.cssVersion,
	}
	if explicit {
		b.Canonical = abs + "?lang=" + lang
	}
	if h.cfg.AndroidDownloadURL != "" {
		b.Download = &download{URL: h.cfg.AndroidDownloadURL, Size: h.cfg.AndroidDownloadSize,
			InviteURL: h.cfg.IOSInviteURL, APK: isAPK(h.cfg.AndroidDownloadURL)}
	}
	return b
}

// download is the app's install routes: the Android download (with its
// size for the button) and, optionally, where iPhone users ask for an
// invite. APK says whether the link is the app file itself; a store page
// (the APP_ANDROID_STORE_URL fallback) isn't labelled as one.
type download struct {
	URL       string
	Size      string
	InviteURL string
	APK       bool
}

// isAPK reports whether a download link points at an .apk file.
func isAPK(link string) bool {
	u, err := url.Parse(link)
	return err == nil && strings.HasSuffix(strings.ToLower(u.Path), ".apk")
}

// ---- target profile ----

type histogramRow struct {
	Stars int
	Count int
	// Width is the bar length rounded to 5% steps: the page CSP forbids
	// inline styles, so widths are predefined classes in site.css.
	Width  int
	URL    string
	Active bool
}

type responseView struct {
	Body string
	Date string
}

type reviewView struct {
	// B gives the shared "review" partial the page's language and strings.
	B        base
	Reviewer string
	// Initials and Tone draw the reviewer's avatar; Erased shows a plain one.
	Initials          string
	Tone              int
	Erased            bool
	Title             string
	Body              string
	Rating            int
	Date              string
	Edited            bool
	Verified          bool
	Helpful           int
	Incentive         string
	Connection        string
	DisclosureDetails string
	Media             []reviews.MediaRef
	Response          *responseView
	Permalink         string
}

type targetPage struct {
	base
	Target          targets.Target
	Category        string
	CategoryURL     string
	Stars           int
	ShowAggregate   bool
	Average         string
	ReviewCount     int
	VerifiedAverage string
	Histogram       []histogramRow
	Rating          int
	Reviews         []reviewView
	NextURL         string
	AllRatingsURL   string
	JSONLD          *structuredData
	Prices          *priceView
	// Directions is the "landmark · floor" line, empty when the place has neither.
	Directions string
	Hours      *hoursView
	// Claimable shows the "claim it in the app" line.
	Claimable bool
}

func (h *Handler) target(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	t, err := h.deps.Targets.GetByIDOrSlug(ctx, r.PathValue("slug"))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if t.ModerationStatus == targets.ModerationMerged {
		h.redirectMerged(w, r, t.ID)
		return
	}
	if t.ModerationStatus != targets.ModerationPublished {
		h.notFound(w, r)
		return
	}

	path := "/t/" + t.Slug
	p := targetPage{base: h.newBase(r, path), Target: t}
	p.Claimable = t.Claimed != nil && !*t.Claimed
	p.Title = t.Name
	p.AppLink = appLink(t.Slug)
	p.BandTitle = p.T("target.beenTo", "name", t.Name)
	p.BandBody = p.T("target.beenToBody")

	if cat, err := h.deps.Categories.GetByIDOrCode(ctx, t.CategoryID.String()); err == nil {
		p.Category = categoryName(cat, p.Lang)
		p.CategoryURL = p.Link("/c/"+url.PathEscape(cat.Code), nil)
	}

	stats, err := h.deps.Ratings.Stats(ctx, t.ID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	p.ReviewCount = stats.ReviewCount
	// Same rule as the app: below 3 reviews there's no aggregate to show.
	p.ShowAggregate = stats.Confidence != "none" && stats.Average != nil
	if p.ShowAggregate {
		p.Average = strconv.FormatFloat(*stats.Average, 'f', 1, 64)
		p.Stars = roundStars(*stats.Average)
		if stats.VerifiedCount > 0 && stats.VerifiedAverage != nil {
			p.VerifiedAverage = strconv.FormatFloat(*stats.VerifiedAverage, 'f', 1, 64)
		}
		p.Title = fmt.Sprintf("%s — %s★ (%d)", t.Name, p.Average, stats.ReviewCount)
	}
	p.Directions = directionsLine(p.base, t)
	p.Hours = newHoursView(p.base, t.OpeningHours, time.Now())
	p.Description = strings.Join(nonEmpty(p.Category, t.AddressText, p.T("tagline")), " · ")
	p.JSONLD = h.targetStructuredData(t, stats, p.ShowAggregate)
	h.setPlacePreview(&p.base, t, p.Category, stats)

	prices, err := h.deps.Reviews.PriceSummary(ctx, t.ID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if prices != nil {
		p.Prices = newPriceView(p.base, prices)
	}

	if n, err := strconv.Atoi(r.URL.Query().Get("rating")); err == nil && n >= 1 && n <= 5 {
		p.Rating = n
	}
	p.AllRatingsURL = p.Link(path, nil)
	for stars := 5; stars >= 1; stars-- {
		count := stats.Distribution[stars-1]
		row := histogramRow{Stars: stars, Count: count, Active: p.Rating == stars,
			URL: p.Link(path, url.Values{"rating": {strconv.Itoa(stars)}})}
		if stats.ReviewCount > 0 {
			row.Width = (count*100/stats.ReviewCount + 2) / 5 * 5
		}
		p.Histogram = append(p.Histogram, row)
	}

	cursor, err := web.ParseCursor(r)
	if err != nil {
		cursor = nil // a mangled ?cursor= just means the first page
	}
	items, next, err := h.deps.Reviews.ListForTarget(ctx, t.ID, uuid.Nil,
		reviews.ListFilter{Rating: p.Rating}, reviews.SortNewest, cursor, reviewsPerPage)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	for _, rv := range items {
		p.Reviews = append(p.Reviews, h.reviewView(p.base, rv))
	}
	if next != nil {
		q := url.Values{"cursor": {next.Encode()}}
		if p.Rating > 0 {
			q.Set("rating", strconv.Itoa(p.Rating))
		}
		p.NextURL = p.Link(path, q)
	}
	h.render(w, r, "target", http.StatusOK, p)
}

func (h *Handler) redirectMerged(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	into, err := h.deps.Targets.MergedInto(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if into == nil {
		h.notFound(w, r)
		return
	}
	survivor, err := h.deps.Targets.GetByIDOrSlug(r.Context(), into.String())
	if err != nil || survivor.ModerationStatus != targets.ModerationPublished {
		h.notFound(w, r)
		return
	}
	http.Redirect(w, r, "/t/"+survivor.Slug, http.StatusMovedPermanently)
}

// ---- review permalink ----

type reviewPage struct {
	base
	Target      targets.Target
	Review      reviewView
	AllURL      string
	Category    string
	CategoryURL string
}

func (h *Handler) review(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		h.notFound(w, r)
		return
	}
	rv, err := h.deps.Reviews.GetListed(ctx, id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	t, err := h.deps.Targets.GetByIDOrSlug(ctx, rv.TargetID.String())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if t.ModerationStatus != targets.ModerationPublished {
		h.notFound(w, r)
		return
	}
	p := reviewPage{base: h.newBase(r, "/r/"+id.String()), Target: t}
	p.Review = h.reviewView(p.base, rv)
	p.AllURL = p.Link("/t/"+t.Slug, nil)
	if cat, err := h.deps.Categories.GetByIDOrCode(ctx, t.CategoryID.String()); err == nil {
		p.Category = categoryName(cat, p.Lang)
		p.CategoryURL = p.Link("/c/"+url.PathEscape(cat.Code), nil)
	}
	p.AppLink = appLink(t.Slug)
	p.BandTitle = p.T("target.beenTo", "name", t.Name)
	p.BandBody = p.T("target.beenToBody")
	p.OGType = "article"
	if stats, err := h.deps.Ratings.Stats(ctx, t.ID); err == nil {
		h.setPlacePreview(&p.base, t, p.Category, stats)
	}
	p.Title = stars(rv.OverallRating) + " " + p.T("review.reviewOf", "name", t.Name)
	p.Description = excerpt(firstNonEmpty(rv.Title, rv.Body), 200)
	h.render(w, r, "review", http.StatusOK, p)
}

func (h *Handler) reviewView(b base, rv reviews.ListedReview) reviewView {
	v := reviewView{
		B:                 b,
		Reviewer:          rv.ReviewerName,
		Title:             rv.Title,
		Body:              rv.Body,
		Rating:            rv.OverallRating,
		Date:              formatDate(b.Lang, rv.CreatedAt),
		Edited:            rv.EditCount > 0,
		Helpful:           rv.HelpfulCount,
		DisclosureDetails: rv.DisclosureDetails,
		Media:             rv.Media,
		Permalink:         b.Link("/r/"+rv.ID.String(), nil),
	}
	if rv.ReviewerErased {
		v.Reviewer = b.T("review.formerMember")
		v.Erased = true
	} else {
		v.Initials, v.Tone = avatar(rv.ReviewerName)
	}
	switch rv.VerificationLevel {
	case "receipt_submitted", "location_verified", "partner_verified":
		v.Verified = true
	}
	// docs/moderation-policy.md §6: any disclosure other than none is labeled.
	if rv.IncentiveType != "" && rv.IncentiveType != "none" {
		v.Incentive = b.T("disclosure.incentive", "value", b.T("disclosure.incentiveValue."+rv.IncentiveType))
	}
	if rv.MaterialConnection != "" && rv.MaterialConnection != "none" {
		v.Connection = b.T("disclosure.connection", "value", b.T("disclosure.connectionValue."+rv.MaterialConnection))
	}
	if rv.Response != nil {
		v.Response = &responseView{Body: rv.Response.Body, Date: formatDate(b.Lang, rv.Response.CreatedAt)}
	}
	return v
}

// ---- trust center ----

type trustSection struct {
	Title      string   `json:"title"`
	Paragraphs []string `json:"paragraphs"`
}

type trustPage struct {
	base
	Sections []trustSection
}

func (h *Handler) trust(w http.ResponseWriter, r *http.Request) {
	p := trustPage{base: h.newBase(r, "/trust")}
	p.Title = p.T("trust.title")
	p.Description = p.T("trust.intro")
	p.BandTitle = p.T("cta.lately") + " " + p.T("cta.sayHow")
	p.BandBody = p.T("cta.body")
	raw, _ := json.Marshal(h.dicts[p.Lang].lookup("trust.sections"))
	if err := json.Unmarshal(raw, &p.Sections); err != nil {
		h.fail(w, r, err)
		return
	}
	h.render(w, r, "trust", http.StatusOK, p)
}

// ---- privacy notice ----

// legalPage is the privacy notice and the terms: dated sections of prose
// with a contact line.
type legalPage struct {
	base
	Updated  string
	Contact  string
	Sections []trustSection
}

func (h *Handler) privacy(w http.ResponseWriter, r *http.Request) {
	p := legalPage{base: h.newBase(r, "/privacy"), Contact: h.cfg.PrivacyContact}
	p.Title = p.T("privacy.title")
	p.Description = p.T("privacy.intro")
	updated, _ := time.Parse(time.DateOnly, users.PrivacyNoticeVersion)
	p.Updated = formatDate(p.Lang, updated)
	raw, _ := json.Marshal(h.dicts[p.Lang].lookup("privacy.sections"))
	if err := json.Unmarshal(raw, &p.Sections); err != nil {
		h.fail(w, r, err)
		return
	}
	h.render(w, r, "privacy", http.StatusOK, p)
}

// ---- terms of service ----

func (h *Handler) terms(w http.ResponseWriter, r *http.Request) {
	p := legalPage{base: h.newBase(r, "/terms"), Contact: h.cfg.PrivacyContact}
	p.Title = p.T("terms.title")
	p.Description = p.T("terms.intro")
	updated, _ := time.Parse(time.DateOnly, users.TermsVersion)
	p.Updated = formatDate(p.Lang, updated)
	raw, _ := json.Marshal(h.dicts[p.Lang].lookup("terms.sections"))
	var sections []struct {
		Title      string           `json:"title"`
		Paragraphs []termsParagraph `json:"paragraphs"`
	}
	if err := json.Unmarshal(raw, &sections); err != nil {
		h.fail(w, r, err)
		return
	}
	for _, s := range sections {
		out := trustSection{Title: s.Title}
		for _, para := range s.Paragraphs {
			// Sentences that send people to write to us only make sense
			// when there is an address to write to.
			if para.If == "contact" && p.Contact == "" {
				continue
			}
			out.Paragraphs = append(out.Paragraphs, para.Text)
		}
		p.Sections = append(p.Sections, out)
	}
	h.render(w, r, "terms", http.StatusOK, p)
}

// termsParagraph is a paragraph of the terms: a plain string, or
// {"text": ..., "if": "contact"} for one shown only when a contact address
// is configured.
type termsParagraph struct {
	Text string `json:"text"`
	If   string `json:"if"`
}

func (t *termsParagraph) UnmarshalJSON(b []byte) error {
	if len(b) > 0 && b[0] == '"' {
		return json.Unmarshal(b, &t.Text)
	}
	type plain termsParagraph
	return json.Unmarshal(b, (*plain)(t))
}

// ---- app links ----

// dismissBanner is what the old install banner's "Not now" linked to. The
// banner is gone (the header's Download button replaced it), but cached
// pages and shared links may still point here, so it just goes back.
func (h *Handler) dismissBanner(w http.ResponseWriter, r *http.Request) {
	http.Redirect(w, r, safeNext(r.URL.Query().Get("next")), http.StatusSeeOther)
}

// safeNext keeps the post-dismiss redirect on this site: only a local
// absolute path, never "//host" or a full URL (an open redirect otherwise).
// Browsers drop tabs and newlines and read a backslash as "/", so "/\t/evil" would
// leave the site too: control characters and backslashes are refused
// anywhere, and what's left must parse as a path with no scheme or host.
func safeNext(next string) string {
	const fallback = "/trust"
	if !strings.HasPrefix(next, "/") || strings.HasPrefix(next, "//") {
		return fallback
	}
	if strings.ContainsFunc(next, func(r rune) bool { return r < 0x20 || r == 0x7f || r == '\\' }) {
		return fallback
	}
	u, err := url.Parse(next)
	if err != nil || u.Scheme != "" || u.Host != "" || u.Opaque != "" || u.User != nil {
		return fallback
	}
	return next
}

func (h *Handler) assetLinks(w http.ResponseWriter, r *http.Request) {
	if h.cfg.AndroidPackage == "" || len(h.cfg.AndroidCertSHA256s) == 0 {
		http.NotFound(w, r)
		return
	}
	body, _ := json.Marshal([]map[string]any{{
		"relation": []string{"delegate_permission/common.handle_all_urls"},
		"target": map[string]any{
			"namespace":                "android_app",
			"package_name":             h.cfg.AndroidPackage,
			"sha256_cert_fingerprints": h.cfg.AndroidCertSHA256s,
		},
	}})
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	_, _ = w.Write(body)
}

// favicon: browsers and crawlers request /favicon.ico regardless of the
// <link rel="icon"> tag; point them at the SVG instead of a 404.
func (h *Handler) favicon(w http.ResponseWriter, r *http.Request) {
	http.Redirect(w, r, "/static/favicon.svg", http.StatusMovedPermanently)
}

// ---- rendering ----

func (h *Handler) notFound(w http.ResponseWriter, r *http.Request) {
	p := struct{ base }{h.newBase(r, r.URL.Path)}
	p.Title = p.T("notFound.title")
	h.render(w, r, "notfound", http.StatusNotFound, p)
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	if isNotFound(err) {
		h.notFound(w, r)
		return
	}
	logPageError(r, err)
	http.Error(w, http.StatusText(http.StatusInternalServerError), http.StatusInternalServerError)
}

func isNotFound(err error) bool {
	var we *web.Error
	return errors.As(err, &we) && we.Status == http.StatusNotFound
}

func logPageError(r *http.Request, err error) {
	slog.ErrorContext(r.Context(), "rendering page", "path", r.URL.Path, "error", err)
}

// render overrides the API's JSON-oriented headers (no-store, CSP
// default-src 'none') with page-appropriate ones, and serves an ETag so a
// revisit over a slow connection costs a 304, not the page again.
func (h *Handler) render(w http.ResponseWriter, r *http.Request, name string, status int, data any) {
	var buf bytes.Buffer
	if err := h.templates[name].Execute(&buf, data); err != nil {
		h.fail(w, r, err)
		return
	}
	// The validator comes from the page itself; the gzipped copy is a
	// different representation, so it gets its own suffix. Both are known
	// before compressing, so a revalidation costs no gzip work.
	gzipped := acceptsGzip(r)
	sum := sha256.Sum256(buf.Bytes())
	etag := hex.EncodeToString(sum[:8])
	if gzipped {
		etag += "-gz"
	}
	etag = `"` + etag + `"`

	hd := w.Header()
	hd.Set("Content-Type", "text/html; charset=utf-8")
	hd.Set("Content-Security-Policy", h.csp)
	hd.Set("Referrer-Policy", "strict-origin-when-cross-origin")
	hd.Set("Vary", "Accept-Language, Accept-Encoding")
	if status == http.StatusOK {
		hd.Set("Cache-Control", "public, max-age=300")
		hd.Set("ETag", etag)
		if r.Header.Get("If-None-Match") == etag {
			w.WriteHeader(http.StatusNotModified)
			return
		}
	} else {
		hd.Set("Cache-Control", "no-store")
	}
	body := buf.Bytes()
	if gzipped {
		body = gzipBytes(body)
		hd.Set("Content-Encoding", "gzip")
	}
	w.WriteHeader(status)
	_, _ = w.Write(body)
}

// Pages and their text assets go out gzipped: on the slow connections
// these pages are sized for, the stylesheet alone shrinks from about 30 KB
// to 6. Fonts and images are compressed already.
func compressible(name string) bool {
	switch path.Ext(name) {
	case ".css", ".svg":
		return true
	}
	return false
}

// acceptsGzip reads Accept-Encoding for gzip, honouring an explicit q=0.
func acceptsGzip(r *http.Request) bool {
	for _, part := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		coding, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		if !strings.EqualFold(strings.TrimSpace(coding), "gzip") {
			continue
		}
		q, ok := strings.CutPrefix(strings.ReplaceAll(params, " ", ""), "q=")
		if !ok {
			return true
		}
		v, err := strconv.ParseFloat(q, 64)
		return err == nil && v > 0
	}
	return false
}

func gzipBytes(raw []byte) []byte {
	var out bytes.Buffer
	zw, _ := gzip.NewWriterLevel(&out, gzip.BestCompression)
	_, _ = zw.Write(raw)
	_ = zw.Close()
	return out.Bytes()
}

// ---- helpers ----

func appLink(slug string) template.URL {
	return template.URL("kudosay://target/" + url.PathEscape(slug)) //nolint:gosec // fixed scheme, escaped server-generated slug
}

var funcs = template.FuncMap{
	"stars":    stars,
	"starsOn":  func(n int) string { return strings.Repeat("★", clampStars(n)) },
	"starsOff": func(n int) string { return strings.Repeat("★", 5-clampStars(n)) },
	"inc":      func(i int) int { return i + 1 },
}

func clampStars(n int) int { return min(max(n, 0), 5) }

// roundStars is how many of five stars an average fills, to the nearest.
func roundStars(avg float64) int { return clampStars(int(math.Round(avg))) }

// avatar picks a reviewer's initials (two Latin letters, or one Ethiopic
// syllable, which already reads as a whole sound) and one of four tones, so
// the same name always gets the same circle.
func avatar(name string) (string, int) {
	var initials []rune
	for _, word := range strings.Fields(name) {
		r := []rune(word)[0]
		if !unicode.IsLetter(r) {
			continue
		}
		initials = append(initials, unicode.ToUpper(r))
		if unicode.Is(unicode.Ethiopic, r) || len(initials) == 2 {
			break
		}
	}
	sum := 0
	for _, r := range name {
		sum += int(r)
	}
	return string(initials), sum%4 + 1
}

func stars(n int) string {
	if n < 0 {
		n = 0
	}
	if n > 5 {
		n = 5
	}
	return strings.Repeat("★", n) + strings.Repeat("☆", 5-n)
}

// Gregorian, Western digits for everyone (docs/frontend-handoff.md §7);
// Amharic avoids month names that would need translating.
func formatDate(lang string, t time.Time) string {
	if lang == "am" {
		return t.Format("2006-01-02")
	}
	return t.Format("Jan 2, 2006")
}

func excerpt(s string, max int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= max {
		return string(r)
	}
	return strings.TrimSpace(string(r[:max])) + "…"
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func nonEmpty(values ...string) []string {
	out := values[:0:0]
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			out = append(out, v)
		}
	}
	return out
}

// directionsLine is how people find a place: the landmark, then the floor.
func directionsLine(b base, t targets.Target) string {
	var landmark, floor string
	if t.Landmark != "" {
		landmark = b.T("target.landmark", "landmark", t.Landmark)
	}
	if t.Floor != "" {
		floor = b.T("target.floor", "floor", t.Floor)
	}
	return strings.Join(nonEmpty(landmark, floor), " · ")
}

// setPlacePreview points a page's og:image at the place's own preview.
func (h *Handler) setPlacePreview(b *base, t targets.Target, category string, stats ratings.TargetStats) {
	d := h.previewFor(t, category, stats, b.Lang)
	if d.Unsupported {
		return // keep the site-wide image
	}
	b.OGImage = h.previewURL(t.Slug, d)
	b.OGImageAlt = strings.Join(nonEmpty(t.Name, d.CountLabel), " · ")
	if d.ShowAggregate {
		b.OGImageAlt = b.T("target.ratedSummary", "rating", strconv.FormatFloat(d.Average, 'f', 1, 64), "count", d.Count) + " · " + t.Name
	}
}
