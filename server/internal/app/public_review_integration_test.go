package app

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// A permalink shows one review without reading the place's whole listing, so
// the single review carries what the listing shows, and nothing more.
func TestSingleReviewMatchesItsListing(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("publicmod")
	a.grantRoles(&mod, "moderator")
	author := a.register("publicauthor")
	target := a.createTarget(mod, "Public Review Cafe", catRestaurantID, "restaurant")
	review := a.review(author, target, 4, nil)
	a.uploadPhoto(author, review)
	_, err := a.pool.Exec(context.Background(), `
		INSERT INTO businesses (id, name, slug) VALUES (gen_random_uuid(), 'Owner', 'owner')`)
	require.NoError(t, err)
	_, err = a.pool.Exec(context.Background(), `
		INSERT INTO business_responses (id, review_id, business_id, author_user_id, body)
		SELECT gen_random_uuid(), $1, id, $2, 'Thank you for visiting.' FROM businesses WHERE slug = 'owner'`, review, mod.ID)
	require.NoError(t, err)

	status, res := a.do("GET", "/api/v1/reviews/"+review, nil, "")
	require.Equal(t, http.StatusOK, status, "%v", res)
	one := data(res)
	status, res = a.do("GET", "/api/v1/targets/"+target+"/reviews", nil, "")
	require.Equal(t, http.StatusOK, status)
	require.Len(t, dataList(res), 1)
	listed := dataList(res)[0].(map[string]any)

	for field, want := range listed {
		assert.Equal(t, want, one[field], field)
	}
	for field := range one {
		if field != "criterion_scores" {
			assert.Contains(t, listed, field, "the single review shows more than the listing")
		}
	}
	assert.Equal(t, "Test publicauthor", one["reviewer_name"])
	assert.Len(t, one["media"], 1)
	assert.NotNil(t, one["business_response"])
	raw, err := json.Marshal(one)
	require.NoError(t, err)
	for _, private := range []string{author.Email, author.ID, "evidence", "signal", "ip_hash", "device"} {
		assert.NotContains(t, string(raw), private)
	}

	_, err = a.pool.Exec(context.Background(),
		`UPDATE reviews SET moderation_status = 'hidden' WHERE id = $1`, review)
	require.NoError(t, err)
	status, _ = a.do("GET", "/api/v1/reviews/"+review, nil, "")
	assert.Equal(t, http.StatusNotFound, status)
}

func TestMergedPlaceNamesItsSurvivor(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("mergedmod")
	a.grantRoles(&mod, "moderator")
	old := a.createTarget(mod, "Old Name Cafe", catRestaurantID, "restaurant")
	survivor := a.createTarget(mod, "New Name Cafe", catRestaurantID, "restaurant")
	oldSlug, survivorSlug := a.slugOf(old), a.slugOf(survivor)
	_, err := a.pool.Exec(context.Background(), `
		UPDATE review_targets SET moderation_status = 'merged', merged_into_id = $2 WHERE id = $1`, old, survivor)
	require.NoError(t, err)

	details := func(idOrSlug string) any {
		status, res := a.do("GET", "/api/v1/targets/"+idOrSlug, nil, "")
		require.Equal(t, http.StatusNotFound, status, "%v", res)
		return res["error"].(map[string]any)["details"]
	}
	want := map[string]any{"merged_into_slug": survivorSlug}
	assert.Equal(t, want, details(oldSlug))
	assert.Equal(t, want, details(old))

	// A survivor that is not public is not named.
	_, err = a.pool.Exec(context.Background(),
		`UPDATE review_targets SET moderation_status = 'hidden' WHERE id = $1`, survivor)
	require.NoError(t, err)
	assert.Nil(t, details(oldSlug))
	assert.Nil(t, details(survivorSlug))
}
