/**
 * Compile-time contract check: every hand-written camelCase type that mirrors a
 * backend schema must equal the type generated from docs/api/openapi.yaml
 * (./openapi.gen.ts, written by `pnpm gen:api`) once its keys are converted to
 * camelCase. A mismatch fails `pnpm typecheck`. This file holds types only and
 * never reaches the bundle.
 */

import type { ErrorResponse } from "./api";
import type { HealthResponse } from "./health";
import type { components } from "./openapi.gen";

type Schemas = components["schemas"];

type CamelCase<S extends string> = S extends `${infer Head}_${infer Tail}`
  ? `${Head}${Capitalize<CamelCase<Tail>>}`
  : S;

/**
 * Recursively converts object keys from snake_case to camelCase, the way the
 * request layer does at runtime (see lib/api/case-converter.ts).
 */
export type CamelKeysDeep<T> = T extends readonly (infer Item)[]
  ? CamelKeysDeep<Item>[]
  : T extends object
    ? { [K in keyof T as K extends string ? CamelCase<K> : K]: CamelKeysDeep<T[K]> }
    : T;

type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

type Assert<T extends true> = T;

/**
 * One line per hand-written type that mirrors a schema. Bodies of successful responses
 * reach the app in camelCase, so they are compared after key conversion; the error body
 * is read as sent. When you add a type for a new endpoint, add its line here so it
 * cannot drift from the spec.
 */
export type ContractChecks = [
  Assert<Equals<ErrorResponse, Schemas["ErrorResponse"]>>,
  Assert<Equals<HealthResponse, CamelKeysDeep<Schemas["HealthResponse"]>>>,
];
