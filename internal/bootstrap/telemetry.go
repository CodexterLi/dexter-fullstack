package bootstrap

import (
	"context"
	"time"

	"dexter-full/internal/config"
	"dexter-full/pkg/core/logger"
	"dexter-full/pkg/core/telemetry"

	"go.uber.org/zap"
)

// BinaryName is the name of the binary being assembled: "server",
// "worker" or "listener". It is the default telemetry service name.
type BinaryName string

// telemetryFlushTimeout bounds how long a shutdown waits for buffered spans
// and metrics to reach the collector.
const telemetryFlushTimeout = 5 * time.Second

// ProvideTelemetry sets up OpenTelemetry for the binary and provides the
// function that flushes it on shutdown. Trace IDs are generated, propagated
// and logged whatever the configuration; spans and metrics are exported only
// when telemetry.enabled is set, and then a missing or malformed
// telemetry.endpoint is a startup error.
func ProvideTelemetry(cfg *config.Config) (telemetry.ShutdownFunc, error) {
	sampleRatio := 1.0
	if cfg.Telemetry.SampleRatio != nil {
		sampleRatio = *cfg.Telemetry.SampleRatio
	}

	return telemetry.Setup(context.Background(), telemetry.Config{
		Enabled:     cfg.Telemetry.Enabled,
		Endpoint:    cfg.Telemetry.Endpoint,
		ServiceName: cfg.Telemetry.ServiceName,
		SampleRatio: sampleRatio,
	})
}

// flushTelemetry sends what is still buffered, waiting at most
// telemetryFlushTimeout: an unreachable collector must not hold up a shutdown.
func flushTelemetry(shutdown telemetry.ShutdownFunc) {
	ctx, cancel := context.WithTimeout(context.Background(), telemetryFlushTimeout)
	defer cancel()

	if err := shutdown(ctx); err != nil {
		logger.Warn("Failed to flush telemetry", zap.Error(err))
	}
}
