import { describe, expect, it } from "vitest";

const SRC_FILES = Object.keys(import.meta.glob("/src/**/*", { query: "?raw" })).map((file) =>
  file.replace(/^\/src\//, ""),
);
const ALLOWED_NON_KEBAB = new Set(["en-US.ts", "zh-CN.ts", "README.md", "vite-env.d.ts"]);
const KEBAB_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9-]+)*$/;

describe("project structure", () => {
  it("forbids top-level src/domains and src/locales trees", () => {
    expect(SRC_FILES.length).toBeGreaterThan(0);
    const forbidden = SRC_FILES.filter(
      (file) => file.startsWith("domains/") || file.startsWith("locales/"),
    );

    expect(forbidden).toEqual([]);
  });

  it("uses kebab-case filenames under src/", () => {
    const invalid = SRC_FILES.filter((file) => {
      const base = file.split("/").pop() ?? file;
      if (ALLOWED_NON_KEBAB.has(base) || base.endsWith(".d.ts")) {
        return false;
      }
      return !KEBAB_FILE.test(base);
    });

    expect(invalid).toEqual([]);
  });
});
