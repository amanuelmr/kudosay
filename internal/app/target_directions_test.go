package app

import (
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTargetLandmarkAndFloor(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("directions")
	a.grantRoles(&mod, "moderator")

	create := map[string]any{
		"target_type": "restaurant",
		"category_id": catRestaurantID,
		"name":        "Upstairs Cafe",
		"landmark":    "  behind Bole Medhanialem church ",
		"floor":       " 2 ",
	}
	status, res := a.do("POST", "/api/v1/targets", create, mod.Access)
	require.Equal(t, http.StatusCreated, status, "%v", res)
	assert.Equal(t, "behind Bole Medhanialem church", data(res)["landmark"])
	assert.Equal(t, "2", data(res)["floor"])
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
	assert.Contains(t, page(), "Directions: behind Bole Medhanialem church · Floor 2")

	status, res = a.do("PATCH", path, map[string]any{"floor": "B1", "landmark": " "}, mod.Access)
	require.Equal(t, http.StatusOK, status, "%v", res)
	assert.Equal(t, "B1", data(res)["floor"])
	assert.Nil(t, data(res)["landmark"], "blank clears it")
	assert.NotContains(t, page(), "Directions:")

	for _, bad := range []map[string]any{
		{"landmark": strings.Repeat("a", 201)},
		{"floor": strings.Repeat("1", 11)},
	} {
		status, _ = a.do("PATCH", path, bad, mod.Access)
		assert.Equal(t, http.StatusUnprocessableEntity, status)
		status, _ = a.do("POST", path+"/edit-suggestions", map[string]any{"changes": bad}, mod.Access)
		assert.Equal(t, http.StatusUnprocessableEntity, status)
	}
	status, _ = a.do("POST", path+"/edit-suggestions", map[string]any{"changes": map[string]any{"floor": 2}}, mod.Access)
	assert.Equal(t, http.StatusUnprocessableEntity, status)
	status, res = a.do("POST", path+"/edit-suggestions",
		map[string]any{"changes": map[string]any{"landmark": "next to Edna Mall", "floor": "G"}}, mod.Access)
	assert.Equal(t, http.StatusCreated, status, "%v", res)
}
