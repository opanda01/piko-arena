import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** `pnpm test:server`; needs a running local Supabase, so it is not part of `pnpm test`. */
export default defineConfig({
  root,
  resolve: {
    alias: {
      "@supabase/supabase-js": `${root}/apps/game/node_modules/@supabase/supabase-js`,
      "@piko-arena/core": `${root}/packages/core/src/index.ts`,
    },
  },
  test: {
    include: ["supabase/tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
