package scheduler

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"dexter-full/pkg/core/telemetry/telemetrytest"

	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

// countingJob counts its runs and optionally fails every one of them.
type countingJob struct {
	name     string
	interval time.Duration
	err      error
	runs     atomic.Int32
	traceID  atomic.Value // trace.TraceID the last run was given
}

func (j *countingJob) Name() string            { return j.name }
func (j *countingJob) Interval() time.Duration { return j.interval }

func (j *countingJob) Run(ctx context.Context) error {
	j.runs.Add(1)
	j.traceID.Store(trace.SpanContextFromContext(ctx).TraceID())
	return j.err
}

// startScheduler runs the scheduler inside the current synctest bubble and
// returns a stop function that cancels it and waits for Start to return.
func startScheduler(t *testing.T, jobs ...Job) (stop func()) {
	t.Helper()

	s := New()
	s.Register(jobs...)

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		s.Start(ctx)
	}()

	return func() {
		cancel()
		<-done
		synctest.Wait()
	}
}

// The scheduler tests run on synctest's fake clock: minutes of job intervals
// elapse instantly and deterministically, without real sleeps.

func TestScheduler_Start_RunsJobEveryInterval(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		job := &countingJob{name: "tick", interval: 30 * time.Second}
		stop := startScheduler(t, job)
		defer stop()

		synctest.Wait()
		if got := job.runs.Load(); got != 0 {
			t.Fatalf("runs before the first interval = %d, want 0", got)
		}

		synctest.Sleep(job.interval)
		if got := job.runs.Load(); got != 1 {
			t.Fatalf("runs after one interval = %d, want 1", got)
		}

		synctest.Sleep(2 * job.interval)
		if got := job.runs.Load(); got != 3 {
			t.Fatalf("runs after three intervals = %d, want 3", got)
		}
	})
}

func TestScheduler_Start_StopsOnCancel(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		job := &countingJob{name: "tick", interval: 30 * time.Second}
		stop := startScheduler(t, job)

		synctest.Sleep(job.interval)
		stop()

		synctest.Sleep(10 * job.interval)
		if got := job.runs.Load(); got != 1 {
			t.Fatalf("runs after cancel = %d, want 1 (no runs once stopped)", got)
		}
	})
}

func TestScheduler_Start_KeepsRunningAfterJobError(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		job := &countingJob{name: "flaky", interval: time.Minute, err: errors.New("upstream unavailable")}
		stop := startScheduler(t, job)
		defer stop()

		synctest.Sleep(3 * job.interval)

		if got := job.runs.Load(); got != 3 {
			t.Fatalf("runs = %d, want 3 (a failing run must not stop the loop)", got)
		}
	})
}

func TestScheduler_Start_JobsRunOnTheirOwnInterval(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		fast := &countingJob{name: "fast", interval: 10 * time.Second}
		slow := &countingJob{name: "slow", interval: 25 * time.Second}
		stop := startScheduler(t, fast, slow)
		defer stop()

		synctest.Sleep(50 * time.Second)

		if got := fast.runs.Load(); got != 5 {
			t.Errorf("fast job runs = %d, want 5", got)
		}
		if got := slow.runs.Load(); got != 2 {
			t.Errorf("slow job runs = %d, want 2", got)
		}
	})
}

// Every run of a job is one span, the root of a trace of its own, and the job
// runs inside it: what it logs and the database calls it makes are found
// from that trace.
func TestScheduler_Start_EachRunIsASpan(t *testing.T) {
	spans, _ := telemetrytest.Record(t)

	synctest.Test(t, func(t *testing.T) {
		ok := &countingJob{name: "sweep", interval: time.Minute}
		failing := &countingJob{name: "flaky", interval: time.Minute, err: errors.New("upstream unavailable")}
		stop := startScheduler(t, ok, failing)

		synctest.Sleep(time.Minute)
		stop()

		recorded := map[string]codes.Code{}
		for _, span := range spans.GetSpans() {
			recorded[span.Name] = span.Status.Code
			if span.Parent.IsValid() {
				t.Errorf("span %q has a parent, want each run to start its own trace", span.Name)
			}
			job := ok
			if span.Name == "job flaky" {
				job = failing
			}
			if seen := job.traceID.Load(); seen != span.SpanContext.TraceID() {
				t.Errorf("%q ran in trace %v, want the trace of its span %s", span.Name, seen, span.SpanContext.TraceID())
			}
		}
		if len(recorded) != 2 || recorded["job sweep"] == codes.Error || recorded["job flaky"] != codes.Error {
			t.Errorf("recorded spans (name: status) = %v, want job sweep (not failed) and job flaky (Error)", recorded)
		}
	})
}
