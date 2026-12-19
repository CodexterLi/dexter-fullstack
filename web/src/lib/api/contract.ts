/**
 * Values this client shares with the backend. They are fixed by the API spec
 * (../docs/api/openapi.yaml) and, where they must stay stable, by the API
 * contract (../docs/api/contract.yaml); contract.test.ts compares each of them with those
 * files: change one only together with the spec. Endpoints of a single feature stay in
 * their service file, built on API_PREFIX.
 */

/** Prefix of every business endpoint. */
export const API_PREFIX = "/api/v1";

/** Health check: a system endpoint, outside API_PREFIX. */
export const HEALTH_PATH = "/health";

/** Auth endpoints this client calls. */
export const AUTH_PATHS = {
  /** Trades the refresh_token cookie for a new access token. */
  refresh: `${API_PREFIX}/auth/refresh`,
} as const;

/** Type of the detail that carries an error's reason (google.rpc.ErrorInfo). */
export const ERROR_INFO_TYPE = "type.googleapis.com/google.rpc.ErrorInfo";

/**
 * Reasons every backend answers with (`error.details[].reason`). Branch and key
 * translations on these, never on the message. The server sends reasons of its own on
 * top (see the table at the top of docs/api/openapi.yaml); add the ones a feature
 * handles next to that feature.
 */
export const ERROR_REASONS = {
  invalidRequest: "INVALID_REQUEST",
  unauthenticated: "UNAUTHENTICATED",
  permissionDenied: "PERMISSION_DENIED",
  notFound: "NOT_FOUND",
  alreadyExists: "ALREADY_EXISTS",
  rateLimitExceeded: "RATE_LIMIT_EXCEEDED",
  internalError: "INTERNAL_ERROR",
} as const;
