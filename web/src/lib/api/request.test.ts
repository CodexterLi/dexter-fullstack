import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createRequest } from "@/lib/api/request";
import { ApiErrorClass } from "@/types";

interface RecordedRequest {
  method: string;
  url: string;
  headers: AxiosHeaders;
  body: unknown;
}

interface Reply {
  status: number;
  body?: unknown;
}

/**
 * Replace the axios transport with an in-memory backend that records every request.
 * Instances copy the default adapter when they are created, so call this before
 * createRequest().
 */
function fakeBackend(handle: (request: RecordedRequest) => Reply): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const recorded: RecordedRequest = {
      method: (config.method ?? "get").toUpperCase(),
      url: config.url ?? "",
      headers: config.headers,
      body: typeof config.data === "string" ? JSON.parse(config.data) : config.data,
    };
    requests.push(recorded);

    const reply = handle(recorded);
    const response: AxiosResponse = {
      data: reply.body,
      status: reply.status,
      statusText: "",
      headers: {},
      config,
      request: {},
    };
    if (reply.status >= 400) {
      throw new AxiosError("Request failed", AxiosError.ERR_BAD_RESPONSE, config, {}, response);
    }
    return response;
  };
  axios.defaults.adapter = adapter;
  return requests;
}

const ME = "/api/v1/users/me";
const REFRESH = "/api/v1/auth/refresh";
const UNAUTHORIZED: Reply = {
  status: 401,
  body: {
    error: {
      code: 401,
      message: "invalid token",
      status: "UNAUTHENTICATED",
      details: [
        {
          "@type": "type.googleapis.com/google.rpc.ErrorInfo",
          reason: "INVALID_TOKEN",
          domain: "dexter",
        },
      ],
    },
  },
};

describe("request", () => {
  const defaultAdapter = axios.defaults.adapter;

  beforeEach(() => {
    // The request layer logs every failure; keep the test output readable.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    axios.defaults.adapter = defaultAdapter;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends snake_case and returns camelCase", async () => {
    const requests = fakeBackend(() => ({ status: 200, body: { created_at: "2026-01-01" } }));
    const request = createRequest("");

    const result = await request.post("/api/v1/things", { pageSize: 20 });

    expect(requests[0].body).toEqual({ page_size: 20 });
    expect(result).toEqual({ createdAt: "2026-01-01" });
  });

  it("sends no CSRF token header, even when a csrf_token cookie exists", async () => {
    // The backend protects writes by request origin, so there is no token to echo.
    vi.stubGlobal("document", { cookie: "csrf_token=abc123" });
    const requests = fakeBackend(() => ({ status: 200, body: {} }));
    const request = createRequest("");

    await request.post("/api/v1/things", {});
    await request.delete("/api/v1/things/1");

    expect(requests).toHaveLength(2);
    for (const recorded of requests) {
      expect(recorded.headers.has("X-CSRF-Token")).toBe(false);
    }
  });

  it.each([
    {
      name: "business error",
      reply: {
        status: 404,
        body: {
          error: {
            code: 404,
            message: "user not found",
            status: "NOT_FOUND",
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.ErrorInfo",
                reason: "USER_NOT_FOUND",
                domain: "dexter",
              },
            ],
          },
        },
      },
      expected: { status: 404, reason: "USER_NOT_FOUND", detail: "user not found" },
    },
    {
      name: "validation failure",
      reply: {
        status: 400,
        body: {
          error: {
            code: 400,
            message: "name is required",
            status: "INVALID_ARGUMENT",
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.ErrorInfo",
                reason: "INVALID_REQUEST",
                domain: "dexter",
              },
            ],
          },
        },
      },
      expected: { status: 400, reason: "INVALID_REQUEST", detail: "name is required" },
    },
    {
      name: "cross-origin write rejected by the backend",
      reply: {
        status: 403,
        body: {
          error: {
            code: 403,
            message: "cross-origin request rejected",
            status: "PERMISSION_DENIED",
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.ErrorInfo",
                reason: "PERMISSION_DENIED",
                domain: "dexter",
              },
            ],
          },
        },
      },
      expected: {
        status: 403,
        reason: "PERMISSION_DENIED",
        detail: "cross-origin request rejected",
      },
    },
    {
      // A proxy or a gateway answers in its own shape: no reason, but still an error.
      name: "error body that is not the backend's",
      reply: { status: 502, body: { error: { message: "bad gateway", details: "upstream" } } },
      expected: { status: 502, reason: undefined, detail: "bad gateway" },
    },
  ])("normalizes a $name into ApiErrorClass", async ({ reply, expected }) => {
    fakeBackend(() => reply);
    const request = createRequest("");

    const error = await request.post("/api/v1/things", {}).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiErrorClass);
    expect(error).toMatchObject(expected);
  });

  it("reports an unreachable backend with status 0", async () => {
    axios.defaults.adapter = async (config) => {
      throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config, {});
    };
    const request = createRequest("");

    const error = await request.get(ME).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiErrorClass);
    expect(error).toMatchObject({ status: 0 });
  });

  it("refreshes the session once on 401 and replays the request", async () => {
    let refreshed = false;
    const requests = fakeBackend(({ url }) => {
      if (url === REFRESH) {
        refreshed = true;
        return { status: 200, body: {} };
      }
      return refreshed ? { status: 200, body: { wallet_address: "0xabc" } } : UNAUTHORIZED;
    });
    const request = createRequest("");

    const result = await request.get(ME);

    expect(result).toEqual({ walletAddress: "0xabc" });
    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      `GET ${ME}`,
      `POST ${REFRESH}`,
      `GET ${ME}`,
    ]);
  });

  it("shares one refresh between concurrent 401s", async () => {
    let refreshed = false;
    const requests = fakeBackend(({ url }) => {
      if (url === REFRESH) {
        refreshed = true;
        return { status: 200, body: {} };
      }
      return refreshed ? { status: 200, body: {} } : UNAUTHORIZED;
    });
    const request = createRequest("");

    await Promise.all([request.get(ME), request.get("/api/v1/users/other")]);

    expect(requests.filter((r) => r.url === REFRESH)).toHaveLength(1);
  });

  it("surfaces the original 401 when the refresh fails", async () => {
    const requests = fakeBackend(() => UNAUTHORIZED);
    const request = createRequest("");

    const error = await request.get(ME).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 401, reason: "INVALID_TOKEN" });
    // One original request and one refresh attempt: no retry loop.
    expect(requests.map((r) => r.url)).toEqual([ME, REFRESH]);
  });

  it("does not refresh when skipAuthRefresh is set", async () => {
    const requests = fakeBackend(() => UNAUTHORIZED);
    const request = createRequest("");

    const error = await request.get(ME, { skipAuthRefresh: true }).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 401 });
    expect(requests.map((r) => r.url)).toEqual([ME]);
  });

  it("does not refresh when refreshOnUnauthorized is off", async () => {
    const requests = fakeBackend(() => UNAUTHORIZED);
    const request = createRequest("", { refreshOnUnauthorized: false });

    await request.get(ME).catch(() => undefined);

    expect(requests.map((r) => r.url)).toEqual([ME]);
  });
});
