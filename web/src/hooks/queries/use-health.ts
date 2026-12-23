import { useQuery } from "@tanstack/react-query";

import { healthService } from "@/services";

import { queryKeys } from "./keys";

export const HEALTH_POLL_MS = 30_000;

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: healthService.check,
    // No retries: a failed probe is a result, not a transient glitch.
    retry: false,
    refetchInterval: HEALTH_POLL_MS,
  });
}
