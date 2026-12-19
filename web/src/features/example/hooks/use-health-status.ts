import { useHealth } from "@/hooks";

import { sortChecks, toHealthStatus } from "../utils";

/**
 * Health card state: combines the shared health query with this domain's display rules.
 */
export function useHealthStatus() {
  const query = useHealth();

  return {
    status: toHealthStatus(query),
    checks: query.data ? sortChecks(query.data.checks) : [],
    /** Time of the last answer, success or failure; 0 before the first one */
    updatedAt: Math.max(query.dataUpdatedAt, query.errorUpdatedAt),
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
