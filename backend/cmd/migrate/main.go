// Command migrate applies the top-level migrations/*.sql files in file-name
// order to initialize an empty database. It is written in Go (instead of a
// script) to keep the repository single-language. seed/ and upgrades/ are
// never executed here.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"time"

	"dexter-full/internal/config"

	"github.com/jackc/pgx/v5"
)

func main() {
	configPath := flag.String("config", "config/config.yaml", "path to the config file")
	migrationsDir := flag.String("dir", "../migrations", "migrations directory")
	flag.Parse()

	cfg, err := config.Load(*configPath)
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}

	files, err := sqlFiles(*migrationsDir)
	if err != nil {
		log.Fatalf("%v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	connString := fmt.Sprintf(
		"host=%s port=%d user=%s password=%s dbname=%s sslmode=%s",
		cfg.Database.Host, cfg.Database.Port, cfg.Database.User,
		cfg.Database.Password, cfg.Database.DBName, cfg.Database.SSLMode,
	)
	if cfg.Database.RequireAuth != "" {
		connString += fmt.Sprintf(" require_auth=%s", cfg.Database.RequireAuth)
	}
	conn, err := pgx.Connect(ctx, connString)
	if err != nil {
		log.Fatalf("failed to connect: %v", err)
	}
	// Best-effort close: the process exits right after, so a close error is not actionable.
	defer func() { _ = conn.Close(ctx) }()

	fmt.Printf("🗄️  Target database: %s@%s:%d/%s\n", cfg.Database.User, cfg.Database.Host, cfg.Database.Port, cfg.Database.DBName)
	for i, f := range files {
		sql, err := os.ReadFile(f)
		if err != nil {
			log.Fatalf("failed to read %s: %v", f, err)
		}
		fmt.Printf("[%d/%d] %s ... ", i+1, len(files), filepath.Base(f))
		if _, err := conn.Exec(ctx, string(sql)); err != nil {
			fmt.Println("❌")
			log.Fatalf("failed to apply %s: %v", filepath.Base(f), err)
		}
		fmt.Println("✓")
	}
	fmt.Printf("✅ Database initialized (%d migration files)\n", len(files))
}

func sqlFiles(dir string) ([]string, error) {
	files, err := filepath.Glob(filepath.Join(dir, "*.sql"))
	if err != nil {
		return nil, err
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("no SQL files in migrations directory: %s", dir)
	}
	sort.Strings(files)
	return files, nil
}
