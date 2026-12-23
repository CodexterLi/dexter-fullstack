// Package blockchain is the on-chain event listener run by the listener binary.
//
// It is an inbound adapter, like the HTTP handlers: decoded chain events are
// dispatched in-process to application services injected by bootstrap, with
// no network hop between processes.
package blockchain

import (
	"context"
	"time"

	baseconfig "dexter-full/pkg/core/config"
	"dexter-full/pkg/core/logger"

	"go.uber.org/zap"
)

// Listener is the chain event listener skeleton. It owns the lifecycle,
// reconnect loop and graceful shutdown; the actual chain subscription is a TODO.
type Listener struct {
	cfg baseconfig.BlockchainConfig
}

// NewListener creates a Listener.
func NewListener(cfg baseconfig.BlockchainConfig) *Listener {
	return &Listener{cfg: cfg}
}

// Start runs the listener and blocks until ctx is cancelled, reconnecting on failure.
func (l *Listener) Start(ctx context.Context) error {
	logger.Info("Blockchain listener starting",
		zap.String("ws_url", l.cfg.WSUrl),
		zap.String("contract", l.cfg.PaymentContractAddress),
		zap.Uint64("from_block", l.cfg.FromBlock),
	)

	for {
		if err := l.subscribe(ctx); err != nil {
			if ctx.Err() != nil {
				return ctx.Err()
			}
			logger.Error("Listener subscription dropped, reconnecting", zap.Error(err))
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(l.healthCheckInterval()):
			}
			continue
		}
		return nil
	}
}

// subscribe subscribes to chain events.
// TODO: dial l.cfg.WSUrl with go-ethereum's ethclient, scan history with
// FilterLogs and follow new blocks with SubscribeFilterLogs on
// l.cfg.PaymentContractAddress, then hand each decoded event to an
// application service.
// Handle each event inside a span of its own (otel.Tracer(...).Start(ctx,
// "handle <event>")), as scheduler.runOnce does for a job run: the telemetry
// of the listener binary is already set up by bootstrap.
func (l *Listener) subscribe(ctx context.Context) error {
	// Skeleton placeholder: idle at the health-check interval to prove the lifecycle works.
	ticker := time.NewTicker(l.healthCheckInterval())
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
			logger.Debug("Listener heartbeat (no chain subscription yet)")
		}
	}
}

func (l *Listener) healthCheckInterval() time.Duration {
	if l.cfg.HealthCheckInterval <= 0 {
		return time.Minute
	}
	return l.cfg.HealthCheckInterval
}
