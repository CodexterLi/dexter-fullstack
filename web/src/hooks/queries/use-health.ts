import { useQuery } from "@tanstack/react-query";

import { healthService } from "@/services";

import { queryKeys } from "./keys";

/** Poll interval of the backend health check */
export const HEALTH_POLL_MS = 30_000;

/**
 * Backend health
 * @description Polls GET /health; no retries, a failed probe is a result, not a glitch.
 */
export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: healthService.check,
    retry: false,
    refetchInterval: HEALTH_POLL_MS,
  });
}
