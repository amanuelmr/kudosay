package main

import (
	"context"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kudosay-platform/backend/internal/platform/database"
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

func TestConcurrentMigrators(t *testing.T) {
	pool := testdb.New(t)
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	// The sleep keeps the first migrator busy while the second arrives; the
	// CREATE TABLE statements fail if a file is applied twice.
	fsys := fstest.MapFS{
		"9001_first.sql":  {Data: []byte("SELECT pg_sleep(0.3); CREATE TABLE first (id int)")},
		"9002_second.sql": {Data: []byte("CREATE TABLE second (id int)")},
	}

	type result struct {
		applied int
		err     error
	}
	results := make(chan result, 2)
	for range 2 {
		go func() {
			n, err := database.Migrate(ctx, pool, fsys)
			results <- result{n, err}
		}()
	}

	total := 0
	for range 2 {
		r := <-results
		assert.NoError(t, r.err)
		total += r.applied
	}
	assert.Equal(t, len(fsys), total, "each file is applied once")
}

func TestMigrateNeedsTwoConnections(t *testing.T) {
	cfg := testdb.New(t).Config()
	cfg.MaxConns = 1
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	require.NoError(t, err)
	defer pool.Close()

	_, err = database.Migrate(context.Background(), pool, fstest.MapFS{})
	assert.ErrorContains(t, err, "at least 2")
}
