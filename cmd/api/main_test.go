package main

import (
	"context"
	"testing"
	"testing/fstest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kudosay-platform/backend/internal/platform/testdb"
)

func TestMigrateOnStart(t *testing.T) {
	pool := testdb.New(t)
	ctx := context.Background()
	fsys := fstest.MapFS{"9001_probe.sql": {Data: []byte("CREATE TABLE probe (id int)")}}

	require.NoError(t, migrateOnStart(ctx, pool, fsys, time.Minute))
	_, err := pool.Exec(ctx, "SELECT id FROM probe")
	require.NoError(t, err)
	require.NoError(t, migrateOnStart(ctx, pool, fsys, time.Minute), "a second start is a no-op")

	broken := fstest.MapFS{"9002_broken.sql": {Data: []byte("NOT SQL")}}
	assert.ErrorContains(t, migrateOnStart(ctx, pool, broken, time.Minute), "9002_broken.sql")

	// Another migrator holds the lock: startup gives up instead of hanging.
	holder, err := pool.Begin(ctx)
	require.NoError(t, err)
	_, err = holder.Exec(ctx, "SELECT pg_advisory_xact_lock(74310001)")
	require.NoError(t, err)
	assert.ErrorIs(t, migrateOnStart(ctx, pool, fsys, 200*time.Millisecond), context.DeadlineExceeded)
	require.NoError(t, holder.Rollback(ctx))

	require.NoError(t, migrateOnStart(ctx, pool, fsys, time.Minute), "the lock is free again")
}
