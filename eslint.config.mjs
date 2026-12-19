import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/.vite/**",
      "supabase/functions/**",
      "apps/game/android/**",
      "apps/game/ios/**",
    ],
  },
  {
    files: ["packages/core/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:*", "fs", "path", "crypto", "http", "https", "phaser", "@piko-arena/game"],
              message: "packages/core must remain pure TypeScript with zero Node/DOM/Phaser imports.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "window", message: "DOM globals are forbidden in packages/core." },
        { name: "document", message: "DOM globals are forbidden in packages/core." },
        { name: "process", message: "Node globals are forbidden in packages/core." },
        { name: "Date", message: "Date is forbidden in packages/core for determinism." },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Math.random is forbidden in packages/core; use deterministic RNG.",
        },
        {
          object: "Math",
          property: "sin",
          message: "Trigonometry is forbidden in packages/core for cross-engine determinism.",
        },
        {
          object: "Math",
          property: "cos",
          message: "Trigonometry is forbidden in packages/core for cross-engine determinism.",
        },
      ],
    },
  }
);
