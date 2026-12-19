import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { toCamelCase, toSnakeCase } from "@/lib/api/case-converter";
import {
  API_PREFIX,
  AUTH_PATHS,
  ERROR_INFO_TYPE,
  ERROR_REASONS,
  HEALTH_PATH,
} from "@/lib/api/contract";

// The API contract (docs/api/contract.yaml), read as text when the tests run.
import contractYaml from "../../../../docs/api/contract.yaml?raw";

interface Schema {
  properties?: Record<string, Schema>;
  items?: Schema;
}

interface Contract {
  "x-contract": {
    "api-prefix": string;
    errors: { "error-info-type": string; reasons: Record<string, unknown> };
    pagination: { "page-param": string; "page-size-param": string };
  };
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, Schema> };
}

const contract = parse(contractYaml) as Contract;
const shared = contract["x-contract"];

/** Every property name of a schema, nested objects and array items included. */
function propertyNames(schema: Schema): string[] {
  const own = Object.entries(schema.properties ?? {}).flatMap(([name, property]) => [
    name,
    ...propertyNames(property),
  ]);
  return schema.items ? [...own, ...propertyNames(schema.items)] : own;
}

/**
 * The tests below check this client against ../docs/api/contract.yaml, the way each backend
 * checks itself against its own copy. Expected values are read from the file, so they
 * follow the contract when it changes.
 */
describe("shared backend contract", () => {
  it("knows exactly the error reasons every backend shares", () => {
    expect(ERROR_INFO_TYPE).toBe(shared.errors["error-info-type"]);
    expect(Object.values(ERROR_REASONS).sort()).toEqual(Object.keys(shared.errors.reasons).sort());
  });

  it("puts business endpoints under the contract's API prefix", () => {
    expect(API_PREFIX).toBe(shared["api-prefix"]);
  });

  // The method this client sends to each shared path (see request.ts and services/).
  const calls: [method: string, path: string][] = [
    ["get", HEALTH_PATH],
    ["post", AUTH_PATHS.refresh],
  ];

  it.each(calls)("calls %s %s, an operation of the contract", (method, path) => {
    expect(contract.paths[path]?.[method]).toBeDefined();
  });

  it("checks every shared auth path", () => {
    const checked = calls.map(([, path]) => path);

    expect(checked).toEqual(expect.arrayContaining(Object.values(AUTH_PATHS)));
  });

  it("keeps the contract's field names intact through the key conversion", () => {
    // App code writes query parameters and reads bodies in camelCase; the request layer
    // converts them. A name that does not survive the round trip would reach the backend
    // under another spelling.
    const names = [
      shared.pagination["page-param"],
      shared.pagination["page-size-param"],
      ...Object.values(contract.components.schemas).flatMap(propertyNames),
    ];
    const wire = Object.fromEntries(names.map((name) => [name, true]));

    expect(names).not.toContain(undefined);
    expect(toSnakeCase(toCamelCase(wire))).toEqual(wire);
  });
});
