// Package scheduler is the minimal periodic-job shell run by the worker binary.
//
// Jobs sit at the same level as HTTP handlers: they are inbound adapters that
// call application services (injected by bootstrap) and never talk to
// PostgreSQL / Redis directly.
package scheduler

import (
	"context"
	"errors"
	"time"

	"dexter-full/pkg/core/logger"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
	"go.uber.org/zap"
)

// tracerName is the instrumentation scope of the job spans.
const tracerName = "dexter-full/internal/scheduler"

// Job is a periodic task. Implement it and register it with the Scheduler.
type Job interface {
	Name() string                  // job name (for logs)
	Interval() time.Duration       // run interval
	Run(ctx context.Context) error // job body
}

// Scheduler runs one ticker loop per registered Job.
// Swap it for robfig/cron when cron expressions are needed.
type Scheduler struct {
	jobs []Job
}

// New creates a Scheduler.
func New() *Scheduler {
	return &Scheduler{}
}

// Register registers jobs.
func (s *Scheduler) Register(jobs ...Job) {
	s.jobs = append(s.jobs, jobs...)
}

// Start starts every job and blocks until ctx is cancelled.
func (s *Scheduler) Start(ctx context.Context) {
	for _, job := range s.jobs {
		go s.run(ctx, job)
		logger.Info("Job registered", zap.String("job", job.Name()), zap.Duration("interval", job.Interval()))
	}
	<-ctx.Done()
}

func (s *Scheduler) run(ctx context.Context, job Job) {
	ticker := time.NewTicker(job.Interval())
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.runOnce(ctx, job)
		}
	}
}

// runOnce runs one tick of a job as one span, the root of its own trace. The
// job gets the span's context, so what it logs through logger.Ctx and every
// PostgreSQL or Redis call it makes belong to that trace.
func (s *Scheduler) runOnce(ctx context.Context, job Job) {
	ctx, span := otel.Tracer(tracerName).Start(ctx, "job "+job.Name(),
		trace.WithAttributes(attribute.String("job.name", job.Name())))
	defer span.End()

	if err := job.Run(ctx); err != nil && !errors.Is(err, context.Canceled) {
		span.RecordError(err)
		span.SetStatus(codes.Error, "job failed")
		logger.Ctx(ctx).Error("Job failed", zap.String("job", job.Name()), zap.Error(err))
	}
}
