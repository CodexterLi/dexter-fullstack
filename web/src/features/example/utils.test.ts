import { describe, expect, it } from "vitest";

import { ApiErrorClass } from "@/types";

import { sortChecks, toHealthStatus } from "./utils";

describe("toHealthStatus", () => {
  it("is checking until the first answer arrives", () => {
    expect(toHealthStatus({ isPending: true, error: null })).toBe("checking");
  });

  it("follows the status of a successful response", () => {
    const checks = { postgres: true };
    expect(toHealthStatus({ isPending: false, data: { status: "ok", checks }, error: null })).toBe(
      "ok",
    );
    expect(
      toHealthStatus({ isPending: false, data: { status: "degraded", checks }, error: null }),
    ).toBe("degraded");
  });

  it("treats 503 as degraded and other failures as unreachable", () => {
    const degraded = new ApiErrorClass({ status: 503, detail: "Service Unavailable" });
    const network = new ApiErrorClass({ status: 0, detail: "network error" });
    const proxy = new ApiErrorClass({ status: 500, detail: "Internal Server Error" });

    expect(toHealthStatus({ isPending: false, error: degraded })).toBe("degraded");
    expect(toHealthStatus({ isPending: false, error: network })).toBe("unreachable");
    expect(toHealthStatus({ isPending: false, error: proxy })).toBe("unreachable");
  });
});

describe("sortChecks", () => {
  it("orders probes by name", () => {
    expect(sortChecks({ redis: false, postgres: true })).toEqual([
      ["postgres", true],
      ["redis", false],
    ]);
  });
});
