import { describe, expect, it } from "vitest";

import { toCamelCase, toSnakeCase } from "@/lib/api/case-converter";

describe("API case converter", () => {
  it("converts nested objects and arrays both ways", () => {
    const wire = {
      user_id: "1",
      created_at: "2026-01-01T00:00:00Z",
      roles: [{ role_name: "admin" }],
    };
    const app = {
      userId: "1",
      createdAt: "2026-01-01T00:00:00Z",
      roles: [{ roleName: "admin" }],
    };

    expect(toCamelCase(wire)).toEqual(app);
    expect(toSnakeCase(app)).toEqual(wire);
  });

  it("separates numeric suffixes in outgoing snake_case keys", () => {
    expect(toSnakeCase({ change24h: "1.5", volume30d: "1000" })).toEqual({
      change_24h: "1.5",
      volume_30d: "1000",
    });
  });

  it("keeps digit-bearing fields reversible", () => {
    const wire = { change_24h: "1.5", change_pct_24h: "0.25", volume_30d: "1000" };

    expect(toSnakeCase(toCamelCase(wire))).toEqual(wire);
  });

  it("leaves non-plain objects untouched", () => {
    const date = new Date(0);

    const converted = toCamelCase<Record<string, unknown>>({ sent_at: date });

    expect(converted).toEqual({ sentAt: date });
    expect(converted.sentAt).toBe(date);
  });
});
