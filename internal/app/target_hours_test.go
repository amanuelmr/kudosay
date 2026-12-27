package app

import (
	"io"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTargetOpeningHours(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("hours")
	a.grantRoles(&mod, "moderator")

	week := map[string]any{"mon": []any{[]any{"08:00", "18:00"}}, "sun": []any{}}
	status, res := a.do("POST", "/api/v1/targets", map[string]any{
		"target_type": "restaurant", "category_id": catRestaurantID,
		"name": "Early Cafe", "opening_hours": week,
	}, mod.Access)
	require.Equal(t, http.StatusCreated, status, "%v", res)
	assert.Equal(t, week, data(res)["opening_hours"])
	slug := data(res)["slug"].(string)
	path := "/api/v1/targets/" + slug

	page := func() string {
		res, err := http.Get(a.srv.URL + "/t/" + slug + "?lang=en")
		require.NoError(t, err)
		defer res.Body.Close()
		require.Equal(t, http.StatusOK, res.StatusCode)
		body, err := io.ReadAll(res.Body)
		require.NoError(t, err)
		return string(body)
	}
	assert.Contains(t, page(), "8:00 AM – 6:00 PM")
	assert.Contains(t, page(), "2:00 morning – 12:00 evening (Ethiopian)")

	for _, bad := range []any{
		map[string]any{"mon": []any{[]any{"8", "18:00"}}},
		map[string]any{"funday": []any{}},
	} {
		changes := map[string]any{"opening_hours": bad}
		status, _ = a.do("PATCH", path, changes, mod.Access)
		assert.Equal(t, http.StatusUnprocessableEntity, status)
		status, _ = a.do("POST", path+"/edit-suggestions", map[string]any{"changes": changes}, mod.Access)
		assert.Equal(t, http.StatusUnprocessableEntity, status)
	}
	status, res = a.do("POST", path+"/edit-suggestions",
		map[string]any{"changes": map[string]any{"opening_hours": week}}, mod.Access)
	assert.Equal(t, http.StatusCreated, status, "%v", res)

	status, res = a.do("PATCH", path, map[string]any{"opening_hours": map[string]any{}}, mod.Access)
	require.Equal(t, http.StatusOK, status, "%v", res)
	assert.Nil(t, data(res)["opening_hours"], "an empty week clears it")
	assert.NotContains(t, page(), "All hours")
}
