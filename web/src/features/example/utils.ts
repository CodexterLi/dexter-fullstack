import { ApiErrorClass, type HealthResponse, type HealthStatus } from "@/types";

/** The parts of a health query that decide what the card shows. */
export interface HealthQueryState {
  isPending: boolean;
  data?: HealthResponse;
  error: unknown;
}

/**
 * Map a health query to the UI state: a 503 means the backend answered but a dependency is
 * down; any other failure (network error, proxy error, timeout) means it is unreachable.
 */
export function toHealthStatus({ isPending, data, error }: HealthQueryState): HealthStatus {
  if (data) return data.status === "ok" ? "ok" : "degraded";
  if (isPending) return "checking";
  if (error instanceof ApiErrorClass && error.status === 503) return "degraded";
  return "unreachable";
}

/** Dependency probes sorted by name, for a stable list order. */
export function sortChecks(checks: Record<string, boolean>): [name: string, ok: boolean][] {
  return Object.entries(checks).sort(([a], [b]) => a.localeCompare(b));
}
