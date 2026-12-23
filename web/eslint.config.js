import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

const featureInternals = {
  group: ["@/features/*/**"],
  message: "Import a feature through its barrel (@/features/<domain>), not internal files.",
};

const deepHooks = {
  group: ["@/hooks/*"],
  message: "Import shared hooks through the barrel (@/hooks), not deep paths.",
};

const importMetaEnvRule = {
  selector:
    'MemberExpression[object.type="MetaProperty"][object.meta.name="import"][object.property.name="meta"][property.name="env"]',
  message: "Read browser environment variables through @/env, not import.meta.env directly.",
};

const apiLiteralRules = [
  {
    selector: "Literal[value=/(?:^|\\/)api\\/v1(?:\\/|$)|^\\/health(?:\\/|$)/]",
    message:
      "Import shared API prefixes and paths from @/lib/api/contract instead of repeating literals.",
  },
  {
    selector: "TemplateElement[value.raw=/(?:^|\\/)api\\/v1(?:\\/|$)|^\\/health(?:\\/|$)/]",
    message:
      "Import shared API prefixes and paths from @/lib/api/contract instead of repeating literals.",
  },
];

export default defineConfig([
  globalIgnores(["dist", "src/types/openapi.gen.ts"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      // Includes the React Compiler rules.
      reactHooks.configs.flat["recommended-latest"],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  // Global module-boundary guards. Later blocks repeat applicable base patterns
  // because ESLint replaces rule options rather than merging across config entries.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [featureInternals, deepHooks] }],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            featureInternals,
            deepHooks,
            {
              group: [
                "@/features",
                "@/features/*",
                "../features",
                "../features/**",
                "../../features/**",
              ],
              message: "Components must stay domain-neutral and never import from features.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            featureInternals,
            deepHooks,
            {
              group: ["@/features", "@/features/*"],
              message:
                "Features must not import other features; lift shared code to a shared layer.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/hooks/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            featureInternals,
            {
              group: ["@/hooks", "@/hooks/*"],
              message: "Inside src/hooks/, import siblings by relative path, not via @/hooks.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/lib/api/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@tanstack/react-query",
              message: "Place React Query hooks under src/hooks/queries/, not src/lib/api/.",
            },
          ],
          patterns: [featureInternals, deepHooks],
        },
      ],
    },
  },
  // Partitioned so no-restricted-syntax rules do not overwrite each other.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/env.ts", "src/lib/api/contract.ts", "**/*.test.*"],
    rules: {
      "no-restricted-syntax": ["error", importMetaEnvRule, ...apiLiteralRules],
    },
  },
  {
    files: ["src/env.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...apiLiteralRules],
    },
  },
  {
    files: ["src/lib/api/contract.ts"],
    rules: {
      "no-restricted-syntax": ["error", importMetaEnvRule],
    },
  },
]);
