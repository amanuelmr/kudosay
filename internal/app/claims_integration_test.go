package app

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
