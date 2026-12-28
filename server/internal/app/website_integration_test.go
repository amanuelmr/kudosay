package app

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kudosay-platform/backend/internal/platform/config"
)

func TestOldPageAddressesGoToTheWebsite(t *testing.T) {
	a := newTestAPIWith(t, func(c *config.Config) { c.BaseURL = "https://kudosay.example" })
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	get := func(path string) (status int, location string) {
		res, err := client.Get(a.srv.URL + path)
		require.NoError(t, err)
		require.NoError(t, res.Body.Close())
		return res.StatusCode, res.Header.Get("Location")
	}

	status, location := get("/t/some-place?lang=am")
	assert.Equal(t, http.StatusMovedPermanently, status)
	assert.Equal(t, "https://kudosay.example/t/some-place?lang=am", location)

	for _, path := range []string{"/health", "/api/v1/categories"} {
		status, _ = get(path)
		assert.Equal(t, http.StatusOK, status, "the API's own routes stay: %s", path)
	}
}
