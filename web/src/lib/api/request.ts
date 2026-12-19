import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";

import { env } from "@/env";
import { toCamelCase, toSnakeCase } from "@/lib/api/case-converter";
import { AUTH_PATHS, ERROR_INFO_TYPE } from "@/lib/api/contract";
import type { ApiError, CreateRequestOptions, ErrorDetail } from "@/types";
import { ApiErrorClass } from "@/types";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Skip the refresh-on-401 flow (refresh/login endpoints and replayed requests). */
    skipAuthRefresh?: boolean;
  }
}

/**
 * Body of a failed response. The backend answers with ErrorResponse
 * ({"error": {"code", "message", "status", "details"}}), but a proxy or a third-party
 * API can answer with anything, so every field is read as optional.
 */
interface BackendErrorBody {
  detail?: string;
  message?: string;
  error?: Partial<ErrorDetail>;
}

// The reason of a backend error: the one its ErrorInfo detail carries.
function reasonOf(error: Partial<ErrorDetail> | undefined): string | undefined {
  const details = Array.isArray(error?.details) ? error.details : [];
  return details.find((detail) => detail?.["@type"] === ERROR_INFO_TYPE)?.reason;
}

// Normalize every failure into ApiErrorClass with a displayable detail.
function toApiError(error: AxiosError<BackendErrorBody>): ApiErrorClass {
  if (error.code === "ECONNABORTED" && error.message.includes("timeout")) {
    return new ApiErrorClass({ detail: "Request timed out", status: 0 });
  }

  if (error.response) {
    const data = error.response.data;
    const apiError: ApiError = {
      detail: data?.detail || data?.error?.message || error.response.statusText,
      status: error.response.status,
      message: data?.message || data?.error?.message,
      reason: reasonOf(data?.error),
    };
    console.error(apiError.detail);
    return new ApiErrorClass(apiError);
  }

  if (error.request) {
    const apiError: ApiError = {
      detail: "Network error, please check your network connection",
      status: 0,
    };
    console.error(apiError.detail);
    return new ApiErrorClass(apiError);
  }

  const apiError: ApiError = {
    detail: `Request configuration error: ${error.message}`,
    status: 0,
  };
  console.error(apiError.detail);
  return new ApiErrorClass(apiError);
}

function setupInterceptors(
  instance: AxiosInstance,
  transformCase: boolean,
  refreshOnUnauthorized: boolean,
): void {
  // Concurrent 401s share one refresh call.
  let refreshing: Promise<unknown> | null = null;
  const refreshSession = () => {
    refreshing ??= instance.post(AUTH_PATHS.refresh, {}, { skipAuthRefresh: true }).finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  instance.interceptors.request.use(
    (config) => {
      // No CSRF token is sent: the backend rejects cross-origin writes by request origin
      // (Sec-Fetch-Site / Origin). When the SPA is served from another origin than the API,
      // that origin must be listed in the backend's cors.allowed_origins or writes get a 403.
      // Backend speaks snake_case; app code stays camelCase.
      if (transformCase) {
        if (config.data && typeof config.data === "object") {
          config.data = toSnakeCase(config.data);
        }
        if (config.params && typeof config.params === "object") {
          config.params = toSnakeCase(config.params);
        }
      }
      return config;
    },
    (error) => Promise.reject(error),
  );

  instance.interceptors.response.use(
    (response) => (transformCase ? toCamelCase(response.data) : response.data),
    async (error: AxiosError<BackendErrorBody>) => {
      const config = error.config as InternalAxiosRequestConfig | undefined;
      // Access token expired: refresh once via the refresh_token cookie, then
      // replay the original request. A failed refresh surfaces the original 401.
      if (
        refreshOnUnauthorized &&
        error.response?.status === 401 &&
        config &&
        !config.skipAuthRefresh
      ) {
        try {
          await refreshSession();
        } catch {
          return Promise.reject(toApiError(error));
        }
        return instance.request({ ...config, skipAuthRefresh: true });
      }
      return Promise.reject(toApiError(error));
    },
  );
}

/**
 * Request-instance factory.
 *
 * @example
 * // Same-origin backend (default instance below)
 * request.get("/api/v1/users", { params: { pageSize: 20 } });
 *
 * // Third-party API: no cookies, keep original casing
 * const coingeckoApi = createRequest("https://api.coingecko.com", {
 *   withCredentials: false,
 *   transformCase: false,
 *   refreshOnUnauthorized: false,
 * });
 */
export function createRequest(baseURL: string, options: CreateRequestOptions = {}) {
  const {
    withCredentials = true,
    transformCase = true,
    timeout = 20000,
    refreshOnUnauthorized = true,
  } = options;
  const instance: AxiosInstance = axios.create({
    baseURL,
    timeout,
    headers: {
      "Content-Type": "application/json",
    },
    withCredentials,
  });

  setupInterceptors(instance, transformCase, refreshOnUnauthorized);

  // The response interceptor unwraps AxiosResponse into its data. Since axios 1.19 the
  // types no longer allow that narrowing implicitly, so assert it here.
  const unwrap = <T>(promise: Promise<unknown>) => promise as Promise<T>;

  return {
    get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
      return unwrap<T>(instance.get(url, config));
    },

    post<T = unknown, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig): Promise<T> {
      return unwrap<T>(instance.post(url, data, config));
    },

    put<T = unknown, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig): Promise<T> {
      return unwrap<T>(instance.put(url, data, config));
    },

    patch<T = unknown, D = unknown>(
      url: string,
      data?: D,
      config?: AxiosRequestConfig,
    ): Promise<T> {
      return unwrap<T>(instance.patch(url, data, config));
    },

    delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
      return unwrap<T>(instance.delete(url, config));
    },
  };
}

/**
 * Default instance. Same-origin: in development Vite proxies /api to the backend
 * (see vite.config.ts); in production the SPA is served next to it.
 */
export const request = createRequest(env.VITE_API_BASE_URL);
