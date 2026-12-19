import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

async function main() {
  const entry = path.join(REPO_ROOT, "packages/core/src/index.ts");
  const outfile = path.join(REPO_ROOT, "supabase/functions/verify-run/core.js");

  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    banner: {
      js: "// Auto-generated ESM bundle of @piko-arena/core for Deno Edge Functions. Run `pnpm build:edge` to update.",
    },
  });

  console.log(`Bundled @piko-arena/core -> ${path.relative(REPO_ROOT, outfile)}`);
}

main();
