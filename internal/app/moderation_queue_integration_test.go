package app

import (
	"context"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestModerationQueues(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("queuemod")
	a.grantRoles(&mod, "moderator")
	author := a.register("queueauthor")
	place := a.createTarget(mod, "Queue Test Cafe", catRestaurantID, "restaurant")
	held := a.review(author, place, 4, nil)

	ids := func(path string) []string {
		status, res := a.do("GET", path+"?limit=100", nil, mod.Access)
		require.Equal(t, http.StatusOK, status, "%v", res)
		var out []string
		for _, item := range dataList(res) {
			out = append(out, item.(map[string]any)["id"].(string))
		}
		return out
	}

	assert.NotContains(t, ids("/api/v1/moderation/reviews"), held)
	status, _ := a.do("POST", "/api/v1/moderation/reviews/"+held+"/decision",
		map[string]any{"action": "under_review"}, mod.Access)
	require.Equal(t, http.StatusOK, status)
	assert.Contains(t, ids("/api/v1/moderation/reviews"), held)

	assert.NotContains(t, ids("/api/v1/moderation/targets"), place)
	_, err := a.pool.Exec(context.Background(),
		`UPDATE review_targets SET moderation_status = 'pending' WHERE id = $1`, place)
	require.NoError(t, err)
	assert.Contains(t, ids("/api/v1/moderation/targets"), place)
}
