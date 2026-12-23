package bootstrap

import (
	"context"
	"errors"
	"fmt"

	"dexter-full/internal/blockchain"
	"dexter-full/internal/config"
	"dexter-full/pkg/core/logger"
	"dexter-full/pkg/core/telemetry"
	"dexter-full/pkg/infra/database"

	"go.uber.org/zap"
)

// ListenerApp is the on-chain listener binary (cmd/listener). It deploys
// independently but shares infrastructure and business code with the server.
type ListenerApp struct {
	config            *config.Config
	shutdownTelemetry telemetry.ShutdownFunc
	db                *database.PostgresDB
	redis             *database.RedisClient
	listener          *blockchain.Listener
}

// NewListenerApp creates a ListenerApp instance.
func NewListenerApp(
	cfg *config.Config,
	shutdownTelemetry telemetry.ShutdownFunc,
	db *database.PostgresDB,
	redis *database.RedisClient,
	listener *blockchain.Listener,
) *ListenerApp {
	return &ListenerApp{
		config:            cfg,
		shutdownTelemetry: shutdownTelemetry,
		db:                db,
		redis:             redis,
		listener:          listener,
	}
}

// Run starts the listener and blocks until an interrupt signal arrives.
func (a *ListenerApp) Run() error {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	go func() {
		if err := a.listener.Start(ctx); err != nil && !errors.Is(err, context.Canceled) {
			logger.Error("Listener stopped with error", zap.Error(err))
		}
	}()
	fmt.Printf("\n  🔗 Blockchain Listener running\n  📝 Mode: %s\n\n", a.config.Server.Mode)

	waitForSignal()

	logger.Info("Shutting down listener...")
	cancel()

	return a.Shutdown()
}

// Shutdown releases the listener's resources.
func (a *ListenerApp) Shutdown() error {
	closeInfra(a.shutdownTelemetry, a.db, a.redis)
	logger.Info("Listener exited gracefully")
	return nil
}
