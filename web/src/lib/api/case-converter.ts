/**
 * camelCase ↔ snake_case key conversion.
 *
 * App code uses camelCase while the backend (Go) speaks snake_case: request bodies and
 * params are converted to snake_case and responses back to camelCase. Nested objects and
 * arrays are converted recursively; non-plain objects (Date, File, ...) are left as is.
 */

function snakeKey(key: string): string {
  return key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`).replace(/([a-z])([0-9]+)/g, "$1_$2");
}

function camelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function convertKeys<T>(input: T, transform: (key: string) => string): T {
  if (Array.isArray(input)) {
    return input.map((item) => convertKeys(item, transform)) as unknown as T;
  }
  if (isPlainObject(input)) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      result[transform(key)] = convertKeys(value, transform);
    }
    return result as T;
  }
  return input;
}

export function toSnakeCase<T>(input: T): T {
  return convertKeys(input, snakeKey);
}

export function toCamelCase<T>(input: T): T {
  return convertKeys(input, camelKey);
}
