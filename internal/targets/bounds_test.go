package targets

import (
	"context"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kudosay-platform/backend/internal/platform/testdb"
)

func TestParseBounds(t *testing.T) {
	for query, ok := range map[string]bool{
		"min_lat=8.9&min_lng=38.6&max_lat=9.1&max_lng=38.9": true,
		"min_lat=8&min_lng=38&max_lat=10&max_lng=40":        true,
		"min_lat=8.9&min_lng=38.6&max_lat=9.1":              false,
		"min_lat=9.1&min_lng=38.6&max_lat=8.9&max_lng=38.9": false,
		"min_lat=8&min_lng=38&max_lat=11&max_lng=39":        false,
		"min_lat=8&min_lng=38&max_lat=9&max_lng=41":         false,
		"min_lat=NaN&min_lng=38&max_lat=9&max_lng=39":       false,
		"min_lat=89&min_lng=38&max_lat=91&max_lng=39":       false,
	} {
		_, err := ParseBounds(httptest.NewRequest("GET", "/api/v1/targets/in-bounds?"+query, nil))
		assert.Equal(t, ok, err == nil, query)
	}
}

func TestRepoInBounds(t *testing.T) {
	pool := testdb.New(t)
	creator := seedNearbyUser(t, pool)
	repo := NewRepo(pool, "")
	at := func(name string, lat, lng float64, publish bool) {
		seedAt(t, repo, creator, name, &lat, &lng, publish)
	}
	at("Inside", 9.00, 38.75, true)
	at("Unpublished", 9.01, 38.75, false)
	at("Outside", 9.50, 38.75, true)
	seedAt(t, repo, creator, "Online Only", nil, nil, true)

	box := Bounds{MinLat: 8.9, MinLng: 38.6, MaxLat: 9.1, MaxLng: 38.9}
	got, err := repo.InBounds(context.Background(), BrowseFilter{}, box, 10)
	require.NoError(t, err)
	require.Len(t, got, 1)
	assert.Equal(t, "Inside", got[0].Name)
}
