import { HEALTH_PATH } from "@/lib/api/contract";
import { request } from "@/lib/api/request";
import type { HealthResponse } from "@/types";

/**
 * Health service
 * @description GET /health on the backend. Unauthenticated, so a 401 never triggers a refresh.
 */
export const healthService = {
  /**
   * Check backend liveness and dependency reachability
   * @description 200 when every probe passes; 503 (thrown as ApiErrorClass) when one fails
   */
  check(): Promise<HealthResponse> {
    return request.get<HealthResponse>(HEALTH_PATH, { skipAuthRefresh: true });
  },
};
