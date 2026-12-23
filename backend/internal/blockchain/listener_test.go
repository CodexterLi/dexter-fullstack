package blockchain

import (
	"context"
	"errors"
	"testing"
	"testing/synctest"
	"time"

	baseconfig "dexter-full/pkg/core/config"
)

// TestListener_Start_StopsOnCancel runs on synctest's fake clock: the listener
// idles through an hour of heartbeats instantly, then must return promptly once
// its context is cancelled instead of leaving a goroutine behind.
func TestListener_Start_StopsOnCancel(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		l := NewListener(baseconfig.BlockchainConfig{HealthCheckInterval: time.Minute})

		ctx, cancel := context.WithCancel(context.Background())
		result := make(chan error, 1)
		go func() { result <- l.Start(ctx) }()

		synctest.Sleep(time.Hour)
		select {
		case err := <-result:
			t.Fatalf("Start() returned %v while the context was still live", err)
		default:
		}

		cancel()
		synctest.Wait()

		select {
		case err := <-result:
			if !errors.Is(err, context.Canceled) {
				t.Fatalf("Start() error = %v, want %v", err, context.Canceled)
			}
		default:
			t.Fatal("Start() did not return after the context was cancelled")
		}
	})
}

func TestListener_healthCheckInterval(t *testing.T) {
	tests := []struct {
		name     string
		interval time.Duration
		want     time.Duration
	}{
		{name: "configured", interval: 15 * time.Second, want: 15 * time.Second},
		{name: "zero falls back to the default", interval: 0, want: time.Minute},
		{name: "negative falls back to the default", interval: -time.Second, want: time.Minute},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			l := NewListener(baseconfig.BlockchainConfig{HealthCheckInterval: tt.interval})

			if got := l.healthCheckInterval(); got != tt.want {
				t.Fatalf("healthCheckInterval() = %v, want %v", got, tt.want)
			}
		})
	}
}
