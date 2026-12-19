package bootstrap

import (
	"os"
	"os/signal"
	"syscall"

	"dexter-full/internal/config"
	"dexter-full/pkg/core/logger"
	"dexter-full/pkg/core/telemetry"
	"dexter-full/pkg/infra/database"

	"go.uber.org/zap"
)

// This file is what the three binaries share at both ends of their life:
// connecting at startup, waiting for a signal, and closing at shutdown.

// infra is what every binary connects to.
type infra struct {
	cfg               *config.Config
	shutdownTelemetry telemetry.ShutdownFunc
	db                *database.PostgresDB
	redis             *database.RedisClient
}

// connect loads the configuration of a binary and opens its infrastructure.
// Telemetry comes before the connections so that whatever is built afterwards
// is traced from its first call. A connection opened here is closed again when
// a later one fails, so a refused start leaves nothing behind.
func connect(configPath string, binary BinaryName) (*infra, error) {
	cfg, err := ProvideConfig(configPath, binary)
	if err != nil {
		return nil, err
	}
	shutdownTelemetry, err := ProvideTelemetry(cfg)
	if err != nil {
		return nil, err
	}

	db, err := database.NewPostgresDB(databaseConfig(cfg))
	if err != nil {
		return nil, err
	}
	redis, err := database.NewRedisClient(redisConfig(cfg))
	if err != nil {
		db.Close()
		return nil, err
	}
	return &infra{cfg: cfg, shutdownTelemetry: shutdownTelemetry, db: db, redis: redis}, nil
}

// close releases the connections when the rest of the assembly fails.
func (i *infra) close() {
	_ = i.redis.Close()
	i.db.Close()
}

// ProvideConfig loads the configuration and initializes the global logger.
// Everything else is built from *config.Config, so the logger is configured
// before PostgreSQL / Redis connect and start logging. binary fills in what
// the configuration leaves to the binary: the telemetry service name.
func ProvideConfig(configPath string, binary BinaryName) (*config.Config, error) {
	cfg, err := config.Load(configPath)
	if err != nil {
		return nil, err
	}
	if err := logger.Init(cfg.Log.Level, cfg.Log.Format); err != nil {
		return nil, err
	}
	if cfg.Telemetry.ServiceName == "" {
		cfg.Telemetry.ServiceName = string(binary)
	}
	return cfg, nil
}

// databaseConfig maps the database settings to the connection options.
func databaseConfig(cfg *config.Config) *database.PostgresConfig {
	return &database.PostgresConfig{
		Host:            cfg.Database.Host,
		Port:            cfg.Database.Port,
		User:            cfg.Database.User,
		Password:        cfg.Database.Password,
		DBName:          cfg.Database.DBName,
		SSLMode:         cfg.Database.SSLMode,
		RequireAuth:     cfg.Database.RequireAuth,
		MaxConns:        cfg.Database.MaxConns,
		MinConns:        cfg.Database.MinConns,
		ConnMaxLifetime: cfg.Database.ConnMaxLifetime,
	}
}

// redisConfig maps the Redis settings to the connection options.
func redisConfig(cfg *config.Config) *database.RedisConfig {
	return &database.RedisConfig{
		Host:            cfg.Redis.Host,
		Port:            cfg.Redis.Port,
		Username:        cfg.Redis.Username,
		Password:        cfg.Redis.Password,
		DB:              cfg.Redis.DB,
		PoolSize:        cfg.Redis.PoolSize,
		MinIdleConns:    cfg.Redis.MinIdleConns,
		Protocol:        cfg.Redis.Protocol,
		ReadBuffer:      cfg.Redis.ReadBuffer,
		WriteBuffer:     cfg.Redis.WriteBuffer,
		TLSEnabled:      cfg.Redis.TLSEnabled,
		DisableIdentity: cfg.Redis.DisableIdentity,
	}
}

// waitForSignal blocks until SIGINT or SIGTERM arrives.
func waitForSignal() {
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
}

// closeInfra flushes the telemetry, releases the shared infrastructure and
// flushes the logger. Every binary calls it last during shutdown, once it has
// stopped taking work.
func closeInfra(shutdownTelemetry telemetry.ShutdownFunc, db *database.PostgresDB, redis *database.RedisClient) {
	// Send the buffered spans and metrics
	flushTelemetry(shutdownTelemetry)

	// Close the Redis connection
	if err := redis.Close(); err != nil {
		logger.Error("Failed to close Redis", zap.Error(err))
	}

	// Close the database connection
	db.Close()

	// Flush buffered log entries
	_ = logger.Sync()
}
