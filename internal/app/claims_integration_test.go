package app

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/google/uuid"
	"github.com/kudosay-platform/backend/internal/platform/config"
)

func TestClaimPlace(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("claimmod")
	a.grantRoles(&mod, "moderator")
	owner := a.register("claimowner")

	var status int
	var res map[string]any
	targetID := a.createTarget(mod, "Claimable Cafe", catElectronicsID, "business")

	target := func() map[string]any {
		status, res := a.do("GET", "/api/v1/targets/"+targetID, nil, "")
		require.Equal(t, http.StatusOK, status, res)
		return data(res)
	}
	assert.Equal(t, false, target()["claimed"])

	claim := map[string]any{"method": "phone", "message": "Role: Owner"}
	path := "/api/v1/targets/" + targetID + "/claims"
	status, _ = a.do("POST", path, claim, "")
	assert.Equal(t, http.StatusUnauthorized, status)
	status, _ = a.do("POST", path, map[string]any{"method": "pigeon"}, owner.Access)
	assert.Equal(t, http.StatusUnprocessableEntity, status)
	assert.Nil(t, target()["business_id"], "a rejected request creates no business")

	status, res = a.do("POST", path, claim, owner.Access)
	require.Equal(t, http.StatusCreated, status, res)
	claimID := data(res)["id"].(string)
	businessID := data(res)["business_id"]
	assert.Equal(t, businessID, target()["business_id"])
	assert.Equal(t, false, target()["claimed"], "pending grants nothing")

	status, _ = a.do("POST", path, claim, owner.Access)
	assert.Equal(t, http.StatusConflict, status)

	status, res = a.do("GET", "/api/v1/claims/mine", nil, owner.Access)
	require.Equal(t, http.StatusOK, status, res)
	assert.Equal(t, "Claimable Cafe", dataList(res)[0].(map[string]any)["business_name"])

	status, res = a.do("POST", "/api/v1/moderation/claims/"+claimID+"/decision",
		map[string]any{"decision": "approved"}, mod.Access)
	require.Equal(t, http.StatusOK, status, res)
	assert.Equal(t, true, target()["claimed"])

	status, res = a.do("POST", "/api/v1/moderation/claims/"+claimID+"/revoke", map[string]any{}, mod.Access)
	require.Equal(t, http.StatusOK, status, res)
	assert.Equal(t, false, target()["claimed"])
}

func TestClaimLimitsAndOwnership(t *testing.T) {
	a := newTestAPI(t)
	mod := a.register("limitmod")
	a.grantRoles(&mod, "moderator")
	first, second := a.register("firstowner"), a.register("secondowner")
	claim := map[string]any{"method": "phone", "message": "Role: owner"}
	place := func(name string) string {
		return "/api/v1/targets/" + a.createTarget(mod, name, catElectronicsID, "business") + "/claims"
	}
	decide := func(id string) int {
		status, _ := a.do("POST", "/api/v1/moderation/claims/"+id+"/decision",
			map[string]any{"decision": "approved"}, mod.Access)
		return status
	}

	shared := place("Shared Place")
	status, res := a.do("POST", shared, claim, first.Access)
	require.Equal(t, http.StatusCreated, status, res)
	firstID := data(res)["id"].(string)
	status, res = a.do("POST", shared, claim, second.Access)
	require.Equal(t, http.StatusCreated, status, res)
	secondID := data(res)["id"].(string)

	for _, name := range []string{"Second Place", "Third Place"} {
		status, res = a.do("POST", place(name), claim, first.Access)
		require.Equal(t, http.StatusCreated, status, res)
	}
	status, _ = a.do("POST", place("Fourth Place"), claim, first.Access)
	assert.Equal(t, http.StatusTooManyRequests, status, "open claim cap")

	status, _ = a.do("GET", "/api/v1/moderation/claims", nil, first.Access)
	assert.Equal(t, http.StatusForbidden, status)
	status, res = a.do("GET", "/api/v1/moderation/claims?status=pending&limit=1", nil, mod.Access)
	require.Equal(t, http.StatusOK, status, res)
	require.Len(t, dataList(res), 1)
	item := dataList(res)[0].(map[string]any)
	assert.Equal(t, firstID, item["id"])
	assert.Equal(t, "Shared Place", item["place_name"])
	assert.NotEmpty(t, item["place_slug"])
	assert.Equal(t, "Test firstowner", item["claimant_name"])
	assert.Equal(t, "Role: owner", item["message"])
	assert.NotEmpty(t, item["created_at"])
	assert.EqualValues(t, 0, item["owner_count"])

	require.Equal(t, http.StatusOK, decide(firstID))
	assert.Equal(t, http.StatusConflict, decide(secondID), "already owned")
	third := a.register("thirdowner")
	status, _ = a.do("POST", shared, claim, third.Access)
	assert.Equal(t, http.StatusConflict, status, "already owned")

	verified := place("Verified Place")
	status, res = a.do("POST", verified, claim, third.Access)
	require.Equal(t, http.StatusCreated, status, res)
	pendingID := data(res)["id"].(string)
	_, err := a.pool.Exec(t.Context(), `UPDATE businesses SET verification_status = 'verified' WHERE id = $1`,
		data(res)["business_id"])
	require.NoError(t, err)
	status, _ = a.do("POST", verified, claim, second.Access)
	assert.Equal(t, http.StatusConflict, status, "verified")
	assert.Equal(t, http.StatusConflict, decide(pendingID), "verified")
}

func TestClaimRateLimit(t *testing.T) {
	a := newTestAPIWith(t, func(c *config.Config) { c.RateLimitEnabled = true })
	user := a.register("eagerowner")
	path := "/api/v1/targets/" + uuid.NewString() + "/claims"
	claim := map[string]any{"method": "phone"}
	for range 5 {
		status, _ := a.do("POST", path, claim, user.Access)
		require.Equal(t, http.StatusNotFound, status)
	}
	status, _ := a.do("POST", path, claim, user.Access)
	assert.Equal(t, http.StatusTooManyRequests, status)
}
