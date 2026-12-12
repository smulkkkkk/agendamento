package database

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

const schema = `
CREATE TABLE IF NOT EXISTS appointments (
	id                INTEGER PRIMARY KEY AUTOINCREMENT,
	client_id         INTEGER NOT NULL,
	client_name       TEXT    NOT NULL,
	professional_id   INTEGER NOT NULL,
	professional_name TEXT    NOT NULL,
	service_id        INTEGER NOT NULL,
	service_name      TEXT    NOT NULL,
	start_at          TEXT    NOT NULL,
	end_at            TEXT    NOT NULL,
	duration_minutes  INTEGER NOT NULL CHECK (duration_minutes > 0),
	price             REAL    NOT NULL CHECK (price >= 0),
	status            TEXT    NOT NULL CHECK (status IN ('SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
	notes             TEXT    NOT NULL DEFAULT '',
	created_at        TEXT    NOT NULL,
	updated_at        TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appointments_start ON appointments (start_at);
CREATE INDEX IF NOT EXISTS idx_appointments_professional_start ON appointments (professional_id, start_at);
CREATE INDEX IF NOT EXISTS idx_appointments_client_start ON appointments (client_id, start_at);
`

func Open(ctx context.Context, path string) (*sql.DB, error) {
	if path != ":memory:" {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			return nil, fmt.Errorf("criar diretorio do banco: %w", err)
		}
	}
	dsn := "file:" + filepath.ToSlash(path) + "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("abrir banco: %w", err)
	}
	db.SetMaxOpenConns(1)
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("conectar ao banco: %w", err)
	}
	if _, err := db.ExecContext(ctx, schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("aplicar schema: %w", err)
	}
	return db, nil
}
