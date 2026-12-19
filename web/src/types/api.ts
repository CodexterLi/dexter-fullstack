/**
 * Shared API types: errors, request options and wire-level primitives.
 */

/** Backend entity ID: a UUID string (the backend generates UUIDv7). Opaque: never convert it to a number or sort by it. */
export type ApiId = string;

/** Decimal number string: prices and amounts travel as strings, never floats. */
export type DecimalString = string;

/**
 * Error body the backend answers with (ErrorResponse in docs/api/openapi.yaml).
 * It is read as sent: the request layer does not convert the keys of a failed response.
 */
export interface ErrorResponse {
  error: ErrorDetail;
}

/** The error object inside ErrorResponse, in the shape of Google's API error model (AIP-193). */
export interface ErrorDetail {
  /** HTTP status code, the same as the response status line */
  code: number;
  /** English message for developers; never a key to branch or translate on */
  message: string;
  /** Canonical status (a google.rpc.Code name), for example NOT_FOUND */
  status: string;
  /** Machine-readable details; the backend always sends one ErrorInfo */
  details: ErrorInfo[];
}

/** google.rpc.ErrorInfo: the stable identity of an error. */
export interface ErrorInfo {
  "@type": "type.googleapis.com/google.rpc.ErrorInfo";
  /** The specific cause in UPPER_SNAKE_CASE, for example USER_NOT_FOUND: what to branch and translate on */
  reason: string;
  /** The system the reason belongs to */
  domain: string;
}

/**
 * A failed request, normalized by the request layer.
 * @property detail - Displayable error detail
 * @property status - HTTP status code (0 for network-level failures)
 * @property message - Error message
 * @property reason - The backend's reason for the error (for example USER_NOT_FOUND); absent when the failure did not come from the backend
 */
export interface ApiError {
  detail?: string;
  status?: number;
  message?: string;
  reason?: string;
}

/**
 * Options for a request instance.
 */
export interface CreateRequestOptions {
  /** Send credentials (cookies). Defaults to true. */
  withCredentials?: boolean;
  /** Convert keys between camelCase and snake_case. Defaults to true. */
  transformCase?: boolean;
  /** Timeout in milliseconds. Defaults to 20000. */
  timeout?: number;
  /** On 401, refresh once via /api/v1/auth/refresh and replay the request. Defaults to true. */
  refreshOnUnauthorized?: boolean;
}

/**
 * Error thrown by the request layer (used with axios).
 * Extends Error so Promise rejections carry a stack trace.
 */
export class ApiErrorClass extends Error {
  detail?: string;
  status?: number;
  reason?: string;

  constructor(apiError: ApiError) {
    super(apiError.detail || apiError.message || "API Error");
    this.name = "ApiError";
    this.detail = apiError.detail;
    this.status = apiError.status;
    this.reason = apiError.reason;
    this.message = apiError.message || apiError.detail || "API Error";

    // Keep the prototype chain intact for instanceof checks.
    Object.setPrototypeOf(this, ApiErrorClass.prototype);
  }
}

/** Whether the error is an API error the backend gave the given reason for (see ERROR_REASONS). */
export function isApiErrorReason(error: unknown, reason: string): boolean {
  return error instanceof ApiErrorClass && error.reason === reason;
}

/** Whether the error is an API error with the given HTTP status. */
export function isApiErrorStatus(error: unknown, status: number): boolean {
  return error instanceof ApiErrorClass && error.status === status;
}
