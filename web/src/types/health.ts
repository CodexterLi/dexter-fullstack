/**
 * Backend health check (GET /health).
 * The endpoint answers 200 when every probe passes and 503 with the same body otherwise.
 */
export interface HealthResponse {
  status: "ok" | "degraded";
  /** Probe name (currently db, redis) → reachable */
  checks: Record<string, boolean>;
}

/** Health state shown in the UI, derived from the query (see features/example/utils.ts). */
export type HealthStatus = "checking" | "ok" | "degraded" | "unreachable";
