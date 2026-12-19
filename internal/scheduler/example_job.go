package scheduler

import (
	"context"
	"time"

	"dexter-full/pkg/core/logger"
)

// ExampleJob is a placeholder job. Copy it for a real task: add the
// application services it needs as fields (e.g. userApp.Service), take them in
// the constructor, and register it in bootstrap.ProvideScheduler.
type ExampleJob struct{}

// NewExampleJob creates the example job.
func NewExampleJob() *ExampleJob {
	return &ExampleJob{}
}

// Name returns the job name.
func (j *ExampleJob) Name() string { return "example" }

// Interval returns the run interval.
func (j *ExampleJob) Interval() time.Duration { return 30 * time.Second }

// Run executes one tick.
func (j *ExampleJob) Run(ctx context.Context) error {
	// TODO: replace with real business logic that calls application services.
	logger.Info("Example job tick")
	return nil
}
