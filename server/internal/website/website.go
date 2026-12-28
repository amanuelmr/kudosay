// Package website is what the API still answers for the website, which lives
// in web/ and is served from BASE_URL. Old page addresses on this host are
// redirected there; assetlinks.json and robots.txt are served here.
package website

import (
	"encoding/json"
	"net"
	"net/http"
	"net/url"
	"strings"
)

type Config struct {
	// BaseURL is the website's public origin, where old page addresses go.
	BaseURL            string
	AndroidPackage     string
	AndroidCertSHA256s []string
}

// The paths this server used to render itself. Shared links, installed apps
// and search engines still use them.
var pagePaths = []string{
	"/{$}", "/c/{code}", "/t/{slug}", "/r/{id}", "/og/t/{file}",
	"/trust", "/privacy", "/terms", "/sitemap.xml", "/static/", "/favicon.ico",
}

// Routes registers the redirects and the two files served here.
func Routes(mux *http.ServeMux, cfg Config) {
	redirect := redirectTo(cfg.BaseURL)
	for _, p := range pagePaths {
		mux.Handle("GET "+p, redirect)
	}
	mux.HandleFunc("GET /.well-known/assetlinks.json", assetLinks(cfg))
	mux.HandleFunc("GET /robots.txt", robots)
}

// redirectTo sends a request to the same path and query on the website. It
// answers 404 when there is no website to send it to, or when the website is
// this host, which would loop.
func redirectTo(baseURL string) http.HandlerFunc {
	base, err := url.Parse(baseURL)
	usable := err == nil && (base.Scheme == "https" || base.Scheme == "http") && base.Host != ""
	return func(w http.ResponseWriter, r *http.Request) {
		if !usable || hostKey(r.Host) == hostKey(base.Host) {
			http.NotFound(w, r)
			return
		}
		// The origin comes only from configuration and the path starts with a
		// slash, so nothing in the request can point the redirect elsewhere.
		// The escaped path keeps the percent-encoding the caller sent.
		target := strings.TrimRight(baseURL, "/") + r.URL.EscapedPath()
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		w.Header().Set("Cache-Control", "public, max-age=3600")
		http.Redirect(w, r, target, http.StatusMovedPermanently)
	}
}

// hostKey makes hosts comparable: case, a trailing dot and a default port
// don't make a different host.
func hostKey(hostport string) string {
	host, port, err := net.SplitHostPort(hostport)
	if err != nil {
		host, port = hostport, ""
	}
	if port == "80" || port == "443" {
		port = ""
	}
	return strings.TrimSuffix(strings.ToLower(host), ".") + ":" + port
}

// assetLinks lets https links to this host open in the Android app. Android
// does not follow redirects for it, so it is served here too.
func assetLinks(cfg Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if cfg.AndroidPackage == "" || len(cfg.AndroidCertSHA256s) == 0 {
			http.NotFound(w, r)
			return
		}
		body, _ := json.Marshal([]map[string]any{{
			"relation": []string{"delegate_permission/common.handle_all_urls"},
			"target": map[string]any{
				"namespace":                "android_app",
				"package_name":             cfg.AndroidPackage,
				"sha256_cert_fingerprints": cfg.AndroidCertSHA256s,
			},
		}})
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age=3600")
		_, _ = w.Write(body)
	}
}

// robots keeps crawlers out of the API. Everything else stays open so they
// can follow the page redirects.
func robots(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=86400")
	_, _ = w.Write([]byte("User-agent: *\nDisallow: /api/\nDisallow: /docs\n"))
}
