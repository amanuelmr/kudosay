package pages

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func newTestHandler(t *testing.T, cfg Config) (*Handler, *http.ServeMux) {
	t.Helper()
	h, err := NewHandler(Dependencies{}, cfg)
	require.NoError(t, err)
	mux := http.NewServeMux()
	h.Routes(mux)
	return h, mux
}

func get(mux *http.ServeMux, target string, headers ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, target, nil)
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestTranslatePluralsAndFallback(t *testing.T) {
	dicts, err := loadDictionaries()
	require.NoError(t, err)

	assert.Equal(t, "1 review", translate(dicts, "en", "target.reviews", "count", 1))
	assert.Equal(t, "12 reviews", translate(dicts, "en", "target.reviews", "count", 12))
	assert.Equal(t, "12 ግምገማዎች", translate(dicts, "am", "target.reviews", "count", 12))
	assert.Equal(t, "no.such.key", translate(dicts, "am", "no.such.key"), "missing keys stay visible rather than blank")
}

func TestDictionariesHaveMatchingKeys(t *testing.T) {
	dicts, err := loadDictionaries()
	require.NoError(t, err)
	var walk func(prefix string, node any, out map[string]bool)
	walk = func(prefix string, node any, out map[string]bool) {
		switch v := node.(type) {
		case map[string]any:
			for k, child := range v {
				walk(prefix+"."+k, child, out)
			}
		case []any:
			out[prefix] = true // trust sections: compared by presence, content differs by language
		default:
			out[prefix] = true
		}
	}
	en, am := map[string]bool{}, map[string]bool{}
	walk("", map[string]any(dicts["en"]), en)
	walk("", map[string]any(dicts["am"]), am)
	assert.Equal(t, en, am)
}

func TestPickLanguage(t *testing.T) {
	cases := []struct {
		url, accept, want string
		explicit          bool
	}{
		{"/trust?lang=am", "en-US", "am", true},
		{"/trust", "am-ET,am;q=0.9,en;q=0.8", "am", false},
		{"/trust", "fr-FR, en;q=0.5", "en", false},
		{"/trust?lang=xx", "", "en", false},
	}
	for _, tc := range cases {
		r := httptest.NewRequest(http.MethodGet, tc.url, nil)
		r.Header.Set("Accept-Language", tc.accept)
		lang, explicit := pickLanguage(r)
		assert.Equal(t, tc.want, lang, tc.url+" "+tc.accept)
		assert.Equal(t, tc.explicit, explicit)
	}
}

func TestTrustCenterRendersInBothLanguages(t *testing.T) {
	_, mux := newTestHandler(t, Config{BaseURL: "https://kudosay.example", StoragePublicBaseURL: "https://cdn.example/public"})

	en := get(mux, "/trust")
	require.Equal(t, http.StatusOK, en.Code)
	assert.Contains(t, en.Body.String(), `<html lang="en">`)
	assert.Contains(t, en.Body.String(), "The rating you see is never adjusted")
	assert.Contains(t, en.Body.String(), `<link rel="canonical" href="https://kudosay.example/trust">`)

	am := get(mux, "/trust", "Accept-Language", "am")
	require.Equal(t, http.StatusOK, am.Code)
	assert.Contains(t, am.Body.String(), `<html lang="am">`)
	assert.Contains(t, am.Body.String(), "የሚያዩትን ደረጃ በፍጹም አንነካካውም")
}

func TestTermsRenderInBothLanguages(t *testing.T) {
	_, mux := newTestHandler(t, Config{BaseURL: "https://kudosay.example", PrivacyContact: "hello@kudosay.example"})

	en := get(mux, "/terms")
	require.Equal(t, http.StatusOK, en.Code)
	body := en.Body.String()
	assert.Contains(t, body, `<h1 class="ph1">Terms of service</h1>`)
	assert.Contains(t, body, "Last updated Dec 25, 2026.")
	assert.Contains(t, body, "Honest reviews")
	assert.Contains(t, body, "hello@kudosay.example", "questions go to the configured contact, as on /privacy")
	assert.Contains(t, body, `<link rel="canonical" href="https://kudosay.example/terms">`)
	assert.Contains(t, body, `<a href="#t1">`, "the table of contents links to its sections")
	assert.Contains(t, body, `id="t1"`)

	am := get(mux, "/terms?lang=am").Body.String()
	assert.Contains(t, am, `<html lang="am">`)
	assert.Contains(t, am, `<h1 class="ph1">የአገልግሎት ውል</h1>`)
	assert.Contains(t, am, "መጨረሻ የተሻሻለው፦ 2026-12-25።")

	assert.Contains(t, body, "write to us at the address below", "with an address, appeals and disputes go to it")
	assert.NotContains(t, body, "verified label", "moderators never take verification away")

	_, noContact := newTestHandler(t, Config{})
	without := get(noContact, "/terms").Body.String()
	assert.Contains(t, without, "use Report in the app", "without an address, the app is the way in")
	assert.NotContains(t, without, "write to us", "no promise of a channel that doesn't exist")
	assert.Contains(t, without, "competent courts of Ethiopia", "the rest of the paragraph-level text stays")
	assert.NotContains(t, get(noContact, "/terms?lang=am").Body.String(), "ከታች ባለው አድራሻ")
}

func TestTermsParagraphConditionsAreKnown(t *testing.T) {
	// A mistyped "if" would silently show a paragraph that should be
	// conditional, so only the conditions the handler knows are allowed.
	dicts, err := loadDictionaries()
	require.NoError(t, err)
	for _, lang := range []string{"en", "am"} {
		raw, err := json.Marshal(dicts[lang].lookup("terms.sections"))
		require.NoError(t, err)
		var sections []struct {
			Paragraphs []termsParagraph `json:"paragraphs"`
		}
		require.NoError(t, json.Unmarshal(raw, &sections), lang)
		require.NotEmpty(t, sections, lang)
		for _, s := range sections {
			for _, p := range s.Paragraphs {
				assert.NotEmpty(t, p.Text, lang)
				assert.Contains(t, []string{"", "contact"}, p.If, "%s: %q", lang, p.Text)
			}
		}
	}
}

func TestFooterLinksPrivacyAndTerms(t *testing.T) {
	_, mux := newTestHandler(t, Config{})
	for _, path := range []string{"/trust", "/privacy", "/terms"} {
		body := get(mux, path).Body.String()
		assert.Contains(t, body, `<a href="/privacy">Privacy</a>`, path)
		assert.Contains(t, body, `<a href="/terms">Terms</a>`, path)
	}
	am := get(mux, "/trust?lang=am").Body.String()
	assert.Contains(t, am, `<a href="/terms?lang=am">የአገልግሎት ውል</a>`)
}

func TestPageHeadersReplaceTheAPIDefaults(t *testing.T) {
	_, mux := newTestHandler(t, Config{StoragePublicBaseURL: "https://cdn.example/public"})

	rec := get(mux, "/trust")
	csp := rec.Header().Get("Content-Security-Policy")
	assert.Contains(t, csp, "style-src 'self'")
	assert.Contains(t, csp, "font-src 'self'", "the fonts are self-hosted")
	assert.Contains(t, csp, "img-src 'self' https://cdn.example", "review photos load from storage")
	assert.NotContains(t, csp, "script-src", "pages ship no JavaScript")
	assert.Equal(t, "public, max-age=300", rec.Header().Get("Cache-Control"))
	assert.Equal(t, "text/html; charset=utf-8", rec.Header().Get("Content-Type"))
	assert.Equal(t, "Accept-Language, Accept-Encoding", rec.Header().Get("Vary"), "no cookie: nothing on the page depends on one now")

	etag := rec.Header().Get("ETag")
	require.NotEmpty(t, etag)
	assert.Equal(t, http.StatusNotModified, get(mux, "/trust", "If-None-Match", etag).Code)
}

func TestNoInlineStylesOrScripts(t *testing.T) {
	// The CSP blocks both; this catches a template reintroducing them. The
	// one script tag allowed is JSON-LD, a data block browsers never run.
	for _, name := range []string{"layout", "partials", "home", "category", "target", "review", "trust", "privacy", "terms", "notfound"} {
		raw, err := templateFS.ReadFile("templates/" + name + ".html")
		require.NoError(t, err)
		assert.NotContains(t, string(raw), "style=", name)
		withoutData := strings.ReplaceAll(string(raw), `<script type="application/ld+json">`, "")
		assert.NotContains(t, withoutData, "<script", name)
	}
}

func TestLanguageAlternatesAndCanonical(t *testing.T) {
	_, mux := newTestHandler(t, Config{BaseURL: "https://kudosay.example"})

	body := get(mux, "/trust").Body.String()
	assert.Contains(t, body, `<link rel="canonical" href="https://kudosay.example/trust">`)
	assert.Contains(t, body, `<link rel="alternate" hreflang="en" href="https://kudosay.example/trust?lang=en">`)
	assert.Contains(t, body, `<link rel="alternate" hreflang="am" href="https://kudosay.example/trust?lang=am">`)
	assert.Contains(t, body, `<link rel="alternate" hreflang="x-default" href="https://kudosay.example/trust">`)
	assert.Contains(t, body, `<meta property="og:image" content="https://kudosay.example/static/og.png">`)

	am := get(mux, "/trust?lang=am").Body.String()
	assert.Contains(t, am, `<link rel="canonical" href="https://kudosay.example/trust?lang=am">`,
		"a chosen language is its own version")
}

func TestShareImage(t *testing.T) {
	_, mux := newTestHandler(t, Config{})
	rec := get(mux, "/static/og.png")
	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "image/png", rec.Header().Get("Content-Type"))
	assert.Less(t, rec.Body.Len(), 100<<10)
}

func TestDownloadPrompts(t *testing.T) {
	_, none := newTestHandler(t, Config{})
	body := get(none, "/trust").Body.String()
	assert.NotContains(t, body, "Download for Android", "no download configured, no prompts")
	assert.NotContains(t, body, `class="btn btn-sm"`)

	_, mux := newTestHandler(t, Config{
		AndroidDownloadURL: "https://downloads.example/kudosay.apk", AndroidDownloadSize: "35 MB",
		IOSInviteURL: "https://kudosay.example/invite",
	})
	body = get(mux, "/trust").Body.String()
	assert.Contains(t, body, `<a class="btn btn-sm" href="/#download">`,
		"the header goes to the download section, which offers iPhone an invite, not straight to an APK")
	assert.Contains(t, body, `href="https://downloads.example/kudosay.apk"`)
	assert.Contains(t, body, "Free · APK · 35 MB")
	assert.Contains(t, body, `href="https://kudosay.example/invite"`)
	assert.Contains(t, body, "Ask for an invite")

	_, noInvite := newTestHandler(t, Config{AndroidDownloadURL: "https://downloads.example/kudosay.apk"})
	body = get(noInvite, "/trust?lang=am").Body.String()
	assert.Contains(t, body, "ነፃ · APK<", "no size, no size on the button")
	assert.Contains(t, body, "በግብዣ ብቻ", "iPhone is by invite, with nowhere to ask")
	assert.NotContains(t, body, "ግብዣ ይጠይቁ")
}

func TestStoreLinksArentCalledAPKs(t *testing.T) {
	// The download falls back to APP_ANDROID_STORE_URL, which may be a store
	// page: only a link to an .apk file is labelled as one.
	_, store := newTestHandler(t, Config{AndroidDownloadURL: "https://play.example/store/apps/details?id=work.amanuel.kudosay", AndroidDownloadSize: "35 MB"})
	body := get(store, "/trust").Body.String()
	assert.Contains(t, body, `<span class="dl-meta">Free · 35 MB</span>`)
	assert.NotContains(t, body, "APK")

	_, bare := newTestHandler(t, Config{AndroidDownloadURL: "https://play.example/kudosay"})
	assert.Contains(t, get(bare, "/trust").Body.String(), `<span class="dl-meta">Free</span>`)

	_, apk := newTestHandler(t, Config{AndroidDownloadURL: "https://downloads.example/Kudosay.APK?v=2"})
	assert.Contains(t, get(apk, "/trust").Body.String(), `<span class="dl-meta">Free · APK</span>`)
}

func TestOldBannerDismissLinksStillWork(t *testing.T) {
	_, mux := newTestHandler(t, Config{BaseURL: "https://kudosay.example"})
	rec := get(mux, "/banner/dismiss?next=%2Ftrust%3Flang%3Dam")
	assert.Equal(t, http.StatusSeeOther, rec.Code)
	assert.Equal(t, "/trust?lang=am", rec.Header().Get("Location"))
	assert.Empty(t, rec.Header().Get("Set-Cookie"), "the banner is gone, so nothing to remember")
}

func TestDismissRedirectStaysOnSite(t *testing.T) {
	for _, next := range []string{
		"https://evil.example", "//evil.example", `/\evil.example`, "", "javascript:alert(1)",
		"/\t/evil.example", "/\n/evil.example", "/\r//evil.example", "/\x00/evil", "/\x7f/evil",
		`/t/\\evil.example`, "/%zz",
	} {
		assert.Equal(t, "/trust", safeNext(next), "%q", next)
	}
	for _, next := range []string{"/t/tomoca", "/trust?lang=am", "/t/ቶሞካ", "/t/x?cursor=a%2Fb#reviews"} {
		assert.Equal(t, next, safeNext(next))
	}

	// End to end: a tab survives the query string and reaches the handler.
	_, mux := newTestHandler(t, Config{})
	rec := get(mux, "/banner/dismiss?next=%2F%09%2Fevil.example")
	assert.Equal(t, http.StatusSeeOther, rec.Code)
	assert.Equal(t, "/trust", rec.Header().Get("Location"))
}

func TestAssetLinks(t *testing.T) {
	_, off := newTestHandler(t, Config{AndroidPackage: "work.amanuel.kudosay"})
	assert.Equal(t, http.StatusNotFound, get(off, "/.well-known/assetlinks.json").Code, "no cert configured yet")

	_, mux := newTestHandler(t, Config{AndroidPackage: "work.amanuel.kudosay", AndroidCertSHA256s: []string{"AA:BB"}})
	rec := get(mux, "/.well-known/assetlinks.json")
	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "application/json", rec.Header().Get("Content-Type"))
	var body []struct {
		Relation []string `json:"relation"`
		Target   struct {
			Namespace   string   `json:"namespace"`
			PackageName string   `json:"package_name"`
			Certs       []string `json:"sha256_cert_fingerprints"`
		} `json:"target"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
	require.Len(t, body, 1)
	assert.Equal(t, []string{"delegate_permission/common.handle_all_urls"}, body[0].Relation)
	assert.Equal(t, "android_app", body[0].Target.Namespace)
	assert.Equal(t, "work.amanuel.kudosay", body[0].Target.PackageName)
	assert.Equal(t, []string{"AA:BB"}, body[0].Target.Certs)
}

func TestStaticStylesheetIsSmallAndCacheable(t *testing.T) {
	_, mux := newTestHandler(t, Config{})
	rec := get(mux, "/static/site.css")
	require.Equal(t, http.StatusOK, rec.Code)
	assert.True(t, strings.HasPrefix(rec.Header().Get("Content-Type"), "text/css"))
	assert.Equal(t, "public, max-age=86400", rec.Header().Get("Cache-Control"))
	// One stylesheet for every page, cached for a day: small next to the
	// fonts, well inside docs/frontend-handoff.md §5's per-page budget.
	assert.Less(t, rec.Body.Len(), 32<<10)
}

func TestSelfHostedFontsAndScreens(t *testing.T) {
	_, mux := newTestHandler(t, Config{})
	for _, font := range []string{"figtree-400", "figtree-600", "figtree-700", "figtree-800", "benaiah-700"} {
		rec := get(mux, "/static/fonts/"+font+".woff2")
		require.Equal(t, http.StatusOK, rec.Code, font)
		assert.Equal(t, "font/woff2", rec.Header().Get("Content-Type"), font)
		assert.Less(t, rec.Body.Len(), 64<<10, font)
	}
	css := get(mux, "/static/site.css").Body.String()
	assert.Contains(t, css, "font-display: swap")
	assert.Contains(t, css, "unicode-range: U+1200", "Ethiopic fonts load only for Ethiopic text")

	// The home page shows the app's screens in the page's language.
	for _, lang := range languages {
		for _, screen := range []string{"home", "place", "activity", "write"} {
			rec := get(mux, "/static/screens/"+screen+"-"+lang+".webp")
			require.Equal(t, http.StatusOK, rec.Code, screen+"-"+lang)
			assert.Less(t, rec.Body.Len(), 48<<10, screen+"-"+lang)
		}
	}
	assert.Equal(t, http.StatusOK, get(mux, "/static/apple-touch-icon.png").Code)
	assert.Equal(t, http.StatusOK, get(mux, "/static/wordmark.png").Code)
}

func TestRobotsAndFavicon(t *testing.T) {
	_, mux := newTestHandler(t, Config{})

	robots := get(mux, "/robots.txt")
	require.Equal(t, http.StatusOK, robots.Code)
	assert.True(t, strings.HasPrefix(robots.Header().Get("Content-Type"), "text/plain"))
	assert.Contains(t, robots.Body.String(), "Allow: /t/")
	assert.Contains(t, robots.Body.String(), "Allow: /c/")
	assert.Contains(t, robots.Body.String(), "Allow: /terms")
	assert.Contains(t, robots.Body.String(), "Disallow: /api/")
	assert.NotContains(t, robots.Body.String(), "Sitemap:", "no absolute URL without a base URL")

	_, withBase := newTestHandler(t, Config{BaseURL: "https://kudosay.example/"})
	assert.Contains(t, get(withBase, "/robots.txt").Body.String(), "Sitemap: https://kudosay.example/sitemap.xml")

	ico := get(mux, "/favicon.ico")
	assert.Equal(t, http.StatusMovedPermanently, ico.Code)
	assert.Equal(t, "/static/favicon.svg", ico.Header().Get("Location"))
	svg := get(mux, "/static/favicon.svg")
	require.Equal(t, http.StatusOK, svg.Code)
	assert.Equal(t, "image/svg+xml", svg.Header().Get("Content-Type"))
}

func TestHeadingsDontSkipLevels(t *testing.T) {
	// The review partial sits directly under each page's <h1>, so its
	// headings must be <h2>: skipping to <h3> breaks heading navigation.
	raw, err := templateFS.ReadFile("templates/partials.html")
	require.NoError(t, err)
	assert.NotContains(t, string(raw), "<h3")
}

func TestAvatarInitials(t *testing.T) {
	for _, tc := range []struct{ name, want string }{
		{"Hanna Tesfaye", "HT"},
		{"dawit m.", "DM"},
		{"Selam", "S"},
		{"ሐና ተስፋዬ", "ሐ"},
		{"  ", ""},
		{"@x Abel", "A"},
	} {
		got, tone := avatar(tc.name)
		assert.Equal(t, tc.want, got, tc.name)
		assert.True(t, tone >= 1 && tone <= 4, tc.name)
	}
	_, a := avatar("Hanna T.")
	_, b := avatar("Hanna T.")
	assert.Equal(t, a, b, "the same name keeps its colour")
}

func TestPagesAndTextAssetsAreGzipped(t *testing.T) {
	_, mux := newTestHandler(t, Config{})

	page := get(mux, "/trust", "Accept-Encoding", "gzip, deflate, br")
	require.Equal(t, http.StatusOK, page.Code)
	assert.Equal(t, "gzip", page.Header().Get("Content-Encoding"))
	assert.Contains(t, page.Header().Get("Vary"), "Accept-Encoding")
	zr, err := gzip.NewReader(page.Body)
	require.NoError(t, err)
	html, err := io.ReadAll(zr)
	require.NoError(t, err)
	assert.Contains(t, string(html), "The rating you see is never adjusted")

	etag := page.Header().Get("ETag")
	assert.NotEqual(t, etag, get(mux, "/trust").Header().Get("ETag"), "each encoding has its own validator")
	assert.Equal(t, http.StatusNotModified, get(mux, "/trust", "Accept-Encoding", "gzip", "If-None-Match", etag).Code)

	css := get(mux, "/static/site.css", "Accept-Encoding", "gzip")
	assert.Equal(t, "gzip", css.Header().Get("Content-Encoding"))
	assert.True(t, strings.HasPrefix(css.Header().Get("Content-Type"), "text/css"))
	assert.Less(t, css.Body.Len(), 10<<10)

	plain := get(mux, "/static/site.css", "Accept-Encoding", "gzip;q=0")
	assert.Empty(t, plain.Header().Get("Content-Encoding"), "q=0 refuses gzip")
	assert.Empty(t, get(mux, "/static/fonts/figtree-400.woff2", "Accept-Encoding", "gzip").Header().Get("Content-Encoding"),
		"fonts are compressed already")
}

func TestStylesheetURLChangesWithItsContent(t *testing.T) {
	h, mux := newTestHandler(t, Config{})
	require.Len(t, h.cssVersion, 12)
	assert.Contains(t, get(mux, "/trust").Body.String(), `href="/static/site.css?v=`+h.cssVersion+`"`)
}

func TestLandmarksAndAnchors(t *testing.T) {
	// Breadcrumbs are their own landmark, not a second "Categories" nav.
	for _, name := range []string{"target", "review"} {
		raw, err := templateFS.ReadFile("templates/" + name + ".html")
		require.NoError(t, err)
		assert.Contains(t, string(raw), `<nav class="crumbs" aria-label="{{.T "nav.breadcrumb"}}">`, name)
	}
	// The header's Download button lands on the home page's download section.
	raw, err := templateFS.ReadFile("templates/home.html")
	require.NoError(t, err)
	assert.Contains(t, string(raw), `id="download"`)
}
