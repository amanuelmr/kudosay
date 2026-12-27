package app

import (
	"net/http"
	"regexp"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

var ogImageRe = regexp.MustCompile(`<meta property="og:image" content="([^"]+)">`)

// ogImagePath returns the path and query of a page's og:image.
func ogImagePath(t *testing.T, body string) string {
	t.Helper()
	m := ogImageRe.FindStringSubmatch(body)
	require.Len(t, m, 2, "page has an og:image")
	u := strings.ReplaceAll(m[1], "&amp;", "&")
	i := strings.Index(u, "/og/")
	require.GreaterOrEqual(t, i, 0, "og:image is a place preview: %s", u)
	return u[i:]
}

func TestPlaceLinkPreviews(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("previewmod")
	a.grantRoles(&mod, "moderator", "admin")
	target := a.createTarget(mod, "Preview Test Café", catRestaurantID, "restaurant")
	slug := a.slugOf(target)
	first := a.review(a.register("preview1"), target, 5, nil)
	a.review(a.register("preview2"), target, 4, nil)
	a.review(a.register("preview3"), target, 4, nil)

	_, body := a.page("/t/" + slug)
	img := ogImagePath(t, body)

	t.Run("place and review pages point at the place's own preview", func(t *testing.T) {
		assert.True(t, strings.HasPrefix(img, "/og/t/"+slug+".png?"), img)
		assert.Contains(t, img, "lang=en")
		assert.Regexp(t, `v=[0-9a-f]{12}`, img)
		assert.Contains(t, body, `<meta name="twitter:image" content="`)
		assert.Contains(t, body, `<meta property="og:image:alt" content="Rated 4.3 out of 5 from 3 reviews · Preview Test Café">`)

		_, review := a.page("/r/" + first)
		assert.Equal(t, img, ogImagePath(t, review))

		_, am := a.page("/t/" + slug + "?lang=am")
		assert.Contains(t, ogImagePath(t, am), "lang=am", "the Amharic page shares the Amharic picture")
	})

	t.Run("the preview is a PNG kept for good at its current version", func(t *testing.T) {
		res, png := a.page(img)
		require.Equal(t, http.StatusOK, res.StatusCode)
		assert.Equal(t, "image/png", res.Header.Get("Content-Type"))
		assert.True(t, strings.HasPrefix(png, "\x89PNG\r\n\x1a\n"))
		assert.Less(t, len(png), 100<<10, "small enough for chat apps on slow connections")
		assert.Equal(t, "public, max-age=31536000, immutable", res.Header.Get("Cache-Control"))

		etag := res.Header.Get("ETag")
		require.NotEmpty(t, etag)
		again, _ := a.page(img, "If-None-Match", etag)
		assert.Equal(t, http.StatusNotModified, again.StatusCode)

		bare, _ := a.page("/og/t/" + slug + ".png")
		assert.Equal(t, http.StatusOK, bare.StatusCode)
		assert.Equal(t, "public, max-age=3600", bare.Header.Get("Cache-Control"), "an unversioned URL is re-checked")
	})

	t.Run("a new review changes the preview's URL", func(t *testing.T) {
		a.review(a.register("preview4"), target, 1, nil)
		_, body := a.page("/t/" + slug)
		assert.NotEqual(t, img, ogImagePath(t, body))
	})

	t.Run("only published places have previews", func(t *testing.T) {
		user := a.register("previewpending")
		status, res := a.do("POST", "/api/v1/targets", map[string]any{
			"target_type": "restaurant", "category_id": catRestaurantID, "name": "Pending Preview Place",
		}, user.Access)
		require.Equal(t, http.StatusCreated, status, "%v", res)
		pending := data(res)["slug"].(string)
		for _, path := range []string{"/og/t/" + pending + ".png", "/og/t/no-such-place.png", "/og/t/" + slug} {
			res, _ := a.page(path)
			assert.Equal(t, http.StatusNotFound, res.StatusCode, path)
		}
	})

	t.Run("a merged place's preview redirects to the survivor's", func(t *testing.T) {
		dup := a.createTarget(mod, "Preview Test Cafe Duplicate", catRestaurantID, "restaurant")
		dupSlug := a.slugOf(dup)
		status, res := a.do("POST", "/api/v1/admin/targets/"+dup+"/merge", map[string]any{"into_id": target}, mod.Access)
		require.Equal(t, http.StatusOK, status, "%v", res)
		page, _ := a.page("/og/t/" + dupSlug + ".png?lang=am")
		assert.Equal(t, http.StatusMovedPermanently, page.StatusCode)
		assert.Equal(t, "/og/t/"+slug+".png?lang=am", page.Header.Get("Location"))
	})
}
