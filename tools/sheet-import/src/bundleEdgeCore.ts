import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RULES_VERSION } from "@piko-arena/core";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const RULES_DIR = path.join(REPO_ROOT, "supabase/functions/_shared/rules");
const NOTE = "// Auto-generated from packages/core and data/ by `pnpm build:edge`. Do not edit.";

/**
 * Bundles the game rules for the Edge Functions, one file per RULES_VERSION. Files of older versions
 * stay as they are, so players who have not updated the app yet can go on playing by them. Deleting
 * such a file makes those players update.
 */
async function main() {
  await build({
    // Balance and bots travel with the code, so the server can never run on other numbers
    stdin: {
      contents: `
        export * from "./packages/core/src/index.ts";
        export { default as BALANCE } from "./data/balance.json";
        export { default as BOTS } from "./data/bots.json";
      `,
      resolveDir: REPO_ROOT,
    },
    outfile: path.join(RULES_DIR, `${RULES_VERSION}.js`),
    bundle: true,
    minify: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    banner: { js: NOTE },
  });

  const versions = fs
    .readdirSync(RULES_DIR)
    .flatMap((file) => /^(\d+)\.js$/.exec(file)?.[1] ?? [])
    .map(Number)
    .sort((a, b) => a - b);
  const index = [
    NOTE,
    "",
    ...versions.map((v) => `import * as rules${v} from "./${v}.js";`),
    "",
    "/** The rules of every app version that may still play, by RULES_VERSION. */",
    "// deno-lint-ignore no-explicit-any",
    "export const RULES: Record<number, any> = {",
    ...versions.map((v) => `  ${v}: rules${v},`),
    "};",
    "",
    `export * from "./${RULES_VERSION}.js";`,
    "",
  ];
  fs.writeFileSync(path.join(RULES_DIR, "index.ts"), index.join("\n"));

  console.log(`Bundled the rules, version ${RULES_VERSION}. The server knows: ${versions.join(", ")}`);
}

main();
