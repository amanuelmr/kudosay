package website

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const site = "https://kudosay.example"

func get(cfg Config, host, target string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	Routes(mux, cfg)
	req := httptest.NewRequest(http.MethodGet, target, nil)
	req.Host = host
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestOldPagesRedirectToTheWebsite(t *testing.T) {
	for _, target := range []string{
		"/", "/?lang=am", "/c/restaurant_cafe", "/t/tomoca?rating=5&lang=am",
		"/t/%E1%89%B6%E1%88%9E%E1%8A%AB", "/t/a%2Fb%3Fc?cursor=x%2Fy%3D", "/r/0f3a",
		"/og/t/tomoca.png?lang=am&v=abc", "/trust", "/privacy?lang=en", "/terms",
		"/sitemap.xml", "/static/fonts/figtree-400.woff2", "/favicon.ico",
	} {
		for _, base := range []string{site, site + "/"} {
			rec := get(Config{BaseURL: base}, "api.kudosay.example", target)
			assert.Equal(t, http.StatusMovedPermanently, rec.Code, target)
			assert.Equal(t, site+target, rec.Header().Get("Location"), target)
		}
	}
}

func TestNoRedirectLeavesTheWebsite(t *testing.T) {
	for _, target := range []string{
		"//evil.com", "//evil.com/t/x", "/t//evil", "/t/%2F%2Fevil.com", "/static//evil.com",
		"/static/../../evil.com", "/t/%5Cevil.com", `/static/\\evil.com`, "/t/@evil.com",
		"http://evil.com/t/x", "/t/x?next=//evil.com",
	} {
		rec := get(Config{BaseURL: site}, "api.kudosay.example", target)
		location := rec.Header().Get("Location")
		if location == "" {
			assert.Equal(t, http.StatusNotFound, rec.Code, target)
			continue
		}
		u, err := url.Parse(location)
		require.NoError(t, err, target)
		// The router's own tidy-up redirects are relative: a single slash.
		if u.Host == "" {
			assert.Regexp(t, `^/([^/\\]|$)`, location, target)
			continue
		}
		assert.Equal(t, "https", u.Scheme, target)
		assert.Equal(t, "kudosay.example", u.Host, target)
		assert.Nil(t, u.User, target)
	}
}

func TestNoRedirectWithoutAWebsiteElsewhere(t *testing.T) {
	for _, c := range []struct{ base, host string }{
		{"", "api.kudosay.example"},
		{"kudosay.example", "api.kudosay.example"}, // no scheme: would be relative
		{"/site", "api.kudosay.example"},
		{site, "kudosay.example"},
		{site, "KUDOSAY.example:443"},
		{site + ":443", "kudosay.example."},
		{"http://localhost:8080", "localhost:8080"},
	} {
		rec := get(Config{BaseURL: c.base}, c.host, "/t/tomoca")
		assert.Equal(t, http.StatusNotFound, rec.Code, "BASE_URL=%q Host=%q", c.base, c.host)
		assert.Empty(t, rec.Header().Get("Location"))
	}
	// Another port on the same machine is another server.
	rec := get(Config{BaseURL: "http://localhost:3000"}, "localhost:8080", "/trust")
	assert.Equal(t, "http://localhost:3000/trust", rec.Header().Get("Location"))
}

func TestAssetLinks(t *testing.T) {
	const path = "/.well-known/assetlinks.json"
	off := get(Config{AndroidPackage: "work.amanuel.kudosay"}, "x", path)
	assert.Equal(t, http.StatusNotFound, off.Code, "no cert configured yet")

	rec := get(Config{BaseURL: site, AndroidPackage: "work.amanuel.kudosay", AndroidCertSHA256s: []string{"AA:BB"}},
		"api.kudosay.example", path)
	require.Equal(t, http.StatusOK, rec.Code, "served here, not redirected")
	assert.Equal(t, "application/json", rec.Header().Get("Content-Type"))
	assert.JSONEq(t, `[{"relation":["delegate_permission/common.handle_all_urls"],
		"target":{"namespace":"android_app","package_name":"work.amanuel.kudosay",
		"sha256_cert_fingerprints":["AA:BB"]}}]`, rec.Body.String())
}

func TestRobots(t *testing.T) {
	rec := get(Config{BaseURL: site}, "api.kudosay.example", "/robots.txt")
	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "User-agent: *\nDisallow: /api/\nDisallow: /docs\n", rec.Body.String())
}
