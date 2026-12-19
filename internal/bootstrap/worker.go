package bootstrap

import (
	"context"
	"fmt"

	"dexter-full/internal/config"
	"dexter-full/internal/scheduler"
	"dexter-full/pkg/core/logger"
	"dexter-full/pkg/core/telemetry"
	"dexter-full/pkg/infra/database"
)

// WorkerApp is the scheduled-job binary (cmd/worker). It shares the same
// infrastructure and business code as the server, in-process, but deploys and
// scales independently.
type WorkerApp struct {
	config            *config.Config
	shutdownTelemetry telemetry.ShutdownFunc
	db                *database.PostgresDB
	redis             *database.RedisClient
	scheduler         *scheduler.Scheduler
}

// ProvideScheduler provides the worker's scheduler with all jobs registered.
// To give a job business capabilities, add the application services it needs
// as parameters here and construct them in InitializeWorkerApp (assemble.go).
func ProvideScheduler() *scheduler.Scheduler {
	s := scheduler.New()
	s.Register(
		scheduler.NewExampleJob(),
	)
	return s
}

// NewWorkerApp creates a WorkerApp instance.
func NewWorkerApp(
	cfg *config.Config,
	shutdownTelemetry telemetry.ShutdownFunc,
	db *database.PostgresDB,
	redis *database.RedisClient,
	sched *scheduler.Scheduler,
) *WorkerApp {
	return &WorkerApp{
		config:            cfg,
		shutdownTelemetry: shutdownTelemetry,
		db:                db,
		redis:             redis,
		scheduler:         sched,
	}
}

// Run starts the scheduler and blocks until an interrupt signal arrives.
func (a *WorkerApp) Run() error {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	go a.scheduler.Start(ctx)
	fmt.Printf("\n  ⏰ Worker running (scheduler started)\n  📝 Mode: %s\n\n", a.config.Server.Mode)

	waitForSignal()

	logger.Info("Shutting down worker...")
	cancel()

	return a.Shutdown()
}

// Shutdown releases the worker's resources.
func (a *WorkerApp) Shutdown() error {
	closeInfra(a.shutdownTelemetry, a.db, a.redis)
	logger.Info("Worker exited gracefully")
	return nil
}
