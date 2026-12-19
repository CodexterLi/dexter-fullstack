package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"time"

	"dexter-full/internal/config"
	"dexter-full/internal/infrastructure/messaging"
	"dexter-full/internal/transport/http/middleware"
	"dexter-full/pkg/core/logger"
	"dexter-full/pkg/core/telemetry"
	"dexter-full/pkg/infra/database"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

// ServerApp is the HTTP API binary (cmd/server).
type ServerApp struct {
	config            *config.Config
	shutdownTelemetry telemetry.ShutdownFunc
	server            *http.Server
	debugServer       *http.Server // optional pprof listener; nil when disabled
	db                *database.PostgresDB
	redis             *database.RedisClient
	deps              *Dependencies
	wsContext         context.Context
	wsCancel          context.CancelFunc
}

// NewServerApp creates a ServerApp instance.
func NewServerApp(
	cfg *config.Config,
	shutdownTelemetry telemetry.ShutdownFunc,
	db *database.PostgresDB,
	redis *database.RedisClient,
	deps *Dependencies,
	r *gin.Engine,
) *ServerApp {
	addr := fmt.Sprintf("%s:%d", cfg.Server.Host, cfg.Server.Port)

	// Create the HTTP multiplexer
	mux := http.NewServeMux()

	// WebSocket endpoint (bypasses Gin, handled directly)
	if deps.WebSocketHandler != nil {
		mux.HandleFunc("/ws", deps.WebSocketHandler.HandleConnection)
	}

	// All other requests go through Gin, each inside one server span
	mux.Handle("/", middleware.TraceHandler(telemetryServerName(cfg), r))

	server := &http.Server{
		Addr:           addr,
		Handler:        mux,
		MaxHeaderBytes: 1 << 20,
	}

	wsContext, wsCancel := context.WithCancel(context.Background())

	return &ServerApp{
		config:            cfg,
		shutdownTelemetry: shutdownTelemetry,
		server:            server,
		debugServer:       newDebugServer(cfg.Server.PprofAddr),
		db:                db,
		redis:             redis,
		deps:              deps,
		wsContext:         wsContext,
		wsCancel:          wsCancel,
	}
}

// telemetryServerName is how the server is named on its spans and metrics:
// the telemetry service name and the port it listens on.
func telemetryServerName(cfg *config.Config) string {
	return net.JoinHostPort(cfg.Telemetry.ServiceName, strconv.Itoa(cfg.Server.Port))
}

// Run starts the HTTP API service and blocks until an interrupt signal arrives.
func (a *ServerApp) Run() error {
	// Start the WebSocket Hub
	go a.deps.WebSocketHub.Run(a.wsContext)

	// Start the notification consumer
	go a.startNotifyConsumer()

	// Start the HTTP server
	go func() {
		if err := a.server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Fatal("Failed to start HTTP server", zap.Error(err))
		}
	}()

	// Start the optional diagnostics server (pprof)
	if a.debugServer != nil {
		go a.serveDebug()
	}

	// Print startup info
	printBanner(a.server.Addr, a.config.Server.Mode)

	// Wait for an interrupt signal
	waitForSignal()

	logger.Info("Shutting down HTTP API Server...")

	return a.Shutdown()
}

// serveDebug runs the diagnostics server. A failure here is logged rather than
// treated as fatal: diagnostics must never take the API down.
func (a *ServerApp) serveDebug() {
	logger.Info("Debug server starting", zap.String("address", a.debugServer.Addr))
	if err := a.debugServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Error("Debug server stopped unexpectedly", zap.Error(err))
	}
}

// startNotifyConsumer pushes notifications published by any binary
// (server / worker / listener) to the connected WebSocket clients.
func (a *ServerApp) startNotifyConsumer() {
	if a.deps.NotifyConsumer == nil {
		return
	}

	err := a.deps.NotifyConsumer.Start(a.wsContext, func(n *messaging.Message) {
		a.deps.WebSocketHub.SendToChannel(n.Channel, n.Type, n.Data)
	})
	if err != nil && err != context.Canceled {
		logger.Error("Notification consumer error", zap.Error(err))
	}
}

// Shutdown gracefully shuts down the HTTP API service.
func (a *ServerApp) Shutdown() error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// Stop the WebSocket Hub and the notification consumer
	logger.Info("Stopping WebSocket Hub...")
	a.wsCancel()
	logger.Info("WebSocket Hub stopped")

	// Stop the diagnostics server
	if a.debugServer != nil {
		if err := a.debugServer.Shutdown(ctx); err != nil {
			logger.Error("Failed to stop debug server", zap.Error(err))
		}
	}

	// Shut down the HTTP server
	if err := a.server.Shutdown(ctx); err != nil {
		logger.Error("Server forced to shutdown", zap.Error(err))
	} else {
		logger.Info("HTTP Server stopped")
	}

	closeInfra(a.shutdownTelemetry, a.db, a.redis)

	logger.Info("HTTP API Server exited gracefully")
	return nil
}

// printBanner prints where the server listens. It names no project, so a
// rename leaves it as it is.
func printBanner(addr string, mode string) {
	fmt.Println()
	fmt.Printf("  🚀 HTTP Server running at http://%s\n", addr)
	fmt.Printf("  📝 Mode: %s\n\n", mode)
}
