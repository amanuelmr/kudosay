package database

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Migrate applies pending .sql files from fsys in lexical order and returns
// how many it applied. Migrations are up-only by design (rollbacks are
// roll-forward migrations); each file runs in its own transaction, and an
// advisory lock serializes concurrent migrators (e.g., several replicas
// starting at once). It needs two connections from the pool.
//
// File naming: NNNN_description.sql, applied in ascending NNNN order and
// recorded in schema_migrations by filename.
func Migrate(ctx context.Context, pool *pgxpool.Pool, fsys fs.FS) (int, error) {
	files, err := fs.Glob(fsys, "*.sql")
	if err != nil {
		return 0, fmt.Errorf("listing migrations: %w", err)
	}
	sort.Strings(files)

	// With one connection the lock transaction would starve the migrator.
	if n := pool.Config().MaxConns; n < 2 {
		return 0, fmt.Errorf("migrating needs at least 2 database connections; DATABASE_MAX_CONNS is %d", n)
	}

	// The lock belongs to a transaction held open for the whole run, not to
	// a session: a transaction-mode pooler (Neon's) can move a session
	// between server connections, leaving a session lock that is never
	// released.
	lock, err := pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("beginning lock transaction: %w", err)
	}
	// Ending the transaction releases the lock. It wrote nothing, and ctx may
	// already be done, so roll back on a fresh context.
	rollback := func() error {
		releaseCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		return lock.Rollback(releaseCtx)
	}

	// Arbitrary fixed key identifying "kudosay schema migration".
	const lockKey = 7431_0001
	// The lock transaction sits idle while the files run; the server must not
	// end it, and with it the lock.
	_, err = lock.Exec(ctx, "SET LOCAL idle_in_transaction_session_timeout = 0")
	if err == nil {
		_, err = lock.Exec(ctx, "SELECT pg_advisory_xact_lock($1)", lockKey)
	}
	if err != nil {
		// A cancelled query closes the connection, so this can fail too;
		// there is no lock to report on.
		_ = rollback()
		return 0, fmt.Errorf("acquiring migration lock: %w", err)
	}
	defer func() {
		if err := rollback(); err != nil {
			slog.Error("releasing migration lock failed", "error", err)
		}
	}()

	conn, err := pool.Acquire(ctx)
	if err != nil {
		return 0, fmt.Errorf("acquiring connection: %w", err)
	}
	defer conn.Release()

	if _, err := conn.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version    text PRIMARY KEY,
			applied_at timestamptz NOT NULL DEFAULT now()
		)`); err != nil {
		return 0, fmt.Errorf("creating schema_migrations: %w", err)
	}

	applied := make(map[string]bool)
	rows, err := conn.Query(ctx, "SELECT version FROM schema_migrations")
	if err != nil {
		return 0, fmt.Errorf("reading applied migrations: %w", err)
	}
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			rows.Close()
			return 0, fmt.Errorf("scanning migration version: %w", err)
		}
		applied[v] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, fmt.Errorf("iterating applied migrations: %w", err)
	}

	count := 0
	for _, name := range files {
		if applied[name] {
			continue
		}
		sql, err := fs.ReadFile(fsys, name)
		if err != nil {
			return count, fmt.Errorf("reading migration %s: %w", name, err)
		}
		tx, err := conn.Begin(ctx)
		if err != nil {
			return count, fmt.Errorf("beginning transaction for %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, string(sql)); err != nil {
			_ = tx.Rollback(ctx)
			return count, fmt.Errorf("applying migration %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, "INSERT INTO schema_migrations (version) VALUES ($1)", name); err != nil {
			_ = tx.Rollback(ctx)
			return count, fmt.Errorf("recording migration %s: %w", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return count, fmt.Errorf("committing migration %s: %w", name, err)
		}
		count++
		slog.Info("applied migration", "version", strings.TrimSuffix(name, ".sql"))
	}
	return count, nil
}
