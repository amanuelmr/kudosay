package app

import (
	"context"
	"io"
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPriceSummary(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("mod")
	a.grantRoles(&mod, "moderator")
	target := a.createTarget(mod, "Priced Cafe", catRestaurantID, "business")

	summary := func() any {
		status, res := a.do("GET", "/api/v1/targets/"+target+"/price-summary", nil, "")
		require.Equal(t, http.StatusOK, status, "%v", res)
		return res["data"]
	}
	paid := func(price int, daysAgo int) (testUser, string) {
		u := a.register("payer")
		return u, a.review(u, target, 4, map[string]any{
			"price_paid":      price,
			"experience_date": time.Now().AddDate(0, 0, -daysAgo).Format("2006-01-02"),
		})
	}

	paid(100, 1)
	paid(200, 2)
	assert.Nil(t, summary(), "two prices are too few")

	paid(1000, 3)
	paid(1200, 4)
	paid(1500, 5)
	paid(2000, 6)
	paid(9999, 400) // older than 12 months
	_, hidden := paid(8888, 1)
	suspended, _ := paid(7777, 1)
	a.review(a.register("free"), target, 4, nil) // no price
	ctx := context.Background()
	_, err := a.pool.Exec(ctx, `UPDATE reviews SET moderation_status = 'hidden' WHERE id = $1`, hidden)
	require.NoError(t, err)
	_, err = a.pool.Exec(ctx, `UPDATE users SET status = 'suspended' WHERE id = $1`, suspended.ID)
	require.NoError(t, err)

	got := summary().(map[string]any)
	assert.Equal(t, "ETB", got["currency"])
	assert.EqualValues(t, 6, got["count"])
	assert.EqualValues(t, 1100, got["median"])
	assert.EqualValues(t, 100, got["min"])
	assert.EqualValues(t, 2000, got["max"])
	recent := got["recent"].([]any)
	require.Len(t, recent, 5)
	assert.EqualValues(t, 100, recent[0].(map[string]any)["price"])
	assert.EqualValues(t, 1500, recent[4].(map[string]any)["price"])

	_, place := a.do("GET", "/api/v1/targets/"+target, nil, "")
	slug := data(place)["slug"].(string)
	page := func(lang string) string {
		resp, err := a.srv.Client().Get(a.srv.URL + "/t/" + slug + "?lang=" + lang)
		require.NoError(t, err)
		defer resp.Body.Close()
		require.Equal(t, http.StatusOK, resp.StatusCode)
		body, err := io.ReadAll(resp.Body)
		require.NoError(t, err)
		return string(body)
	}
	assert.Contains(t, page("en"), "Typical: ETB 1,100 (range 100–2,000, 6 reviews)")
	assert.Contains(t, page("am"), "1,100 ብር")
}

func TestPriceSummaryOnePricePerUser(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("mod")
	a.grantRoles(&mod, "moderator")
	target := a.createTarget(mod, "Regulars Cafe", catRestaurantID, "business")
	summary := func() any {
		status, res := a.do("GET", "/api/v1/targets/"+target+"/price-summary", nil, "")
		require.Equal(t, http.StatusOK, status, "%v", res)
		return res["data"]
	}

	regular := a.register("regular")
	for _, price := range []int{100, 200, 300} {
		a.review(regular, target, 4, map[string]any{"price_paid": price})
		// Step past the repeat-review cooldown.
		_, err := a.pool.Exec(context.Background(),
			`UPDATE reviews SET created_at = created_at - interval '40 days' WHERE user_id = $1`, regular.ID)
		require.NoError(t, err)
	}
	assert.Nil(t, summary(), "one user is one data point")

	a.review(a.register("second"), target, 4, map[string]any{"price_paid": 500})
	assert.Nil(t, summary(), "two users are too few")
	a.review(a.register("third"), target, 4, map[string]any{"price_paid": 700})

	got := summary().(map[string]any)
	assert.EqualValues(t, 3, got["count"])
	assert.EqualValues(t, 500, got["median"])
	assert.EqualValues(t, 300, got["min"], "the regular's latest price")
}
