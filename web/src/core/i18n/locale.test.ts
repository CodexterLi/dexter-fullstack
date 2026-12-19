import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE, isLocale, normalizeLocale } from "./locale";

describe("locale", () => {
  it("recognizes supported locales only", () => {
    expect(isLocale("zh-CN")).toBe(true);
    expect(isLocale("en-US")).toBe(true);
    expect(isLocale("fr-FR")).toBe(false);
  });

  it("normalizes saved or browser locales", () => {
    expect(normalizeLocale("en-US")).toBe("en-US");
    expect(normalizeLocale("en-GB")).toBe("en-US");
    expect(normalizeLocale("zh-TW")).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale(null)).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale("")).toBe(DEFAULT_LOCALE);
  });
});
