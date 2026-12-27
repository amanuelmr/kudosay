package app

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAdminCategoryDescriptionTranslations(t *testing.T) {
	a := newTestAPI(t)
	admin := a.register("catadmin")
	a.grantRoles(&admin, "admin")

	translations := func() any {
		status, res := a.do("GET", "/api/v1/categories/"+catRestaurantID, nil, "")
		require.Equal(t, http.StatusOK, status, "%v", res)
		return data(res)["description_translations"]
	}
	seeded := translations()
	require.NotEmpty(t, seeded)

	patch := func(extra map[string]any) int {
		body := map[string]any{"name": "Restaurants", "description": "Food spots"}
		for k, v := range extra {
			body[k] = v
		}
		status, _ := a.do("PATCH", "/api/v1/admin/categories/"+catRestaurantID, body, admin.Access)
		return status
	}

	require.Equal(t, http.StatusOK, patch(nil))
	assert.Equal(t, seeded, translations(), "omitting the field keeps the stored text")

	require.Equal(t, http.StatusOK, patch(map[string]any{"description_translations": map[string]any{"am": " ምግብ "}}))
	assert.Equal(t, map[string]any{"am": "ምግብ"}, translations())

	assert.Equal(t, http.StatusUnprocessableEntity,
		patch(map[string]any{"description_translations": map[string]any{"fr": "x"}}))

	status, res := a.do("POST", "/api/v1/admin/categories",
		map[string]any{"code": "bakery", "name": "Bakeries"}, admin.Access)
	require.Equal(t, http.StatusCreated, status, "%v", res)
}
