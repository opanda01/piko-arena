import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { BalanceConfig, BotLineupEntry } from "@piko-arena/core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

function sqlQuote(str: string): string {
  return `'${str.replaceAll("'", "''")}'`;
}

function main() {
  const balance = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "data/balance.json"), "utf8")
  ) as BalanceConfig;
  const bots = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "data/bots.json"), "utf8")
  ) as BotLineupEntry[];

  const lines: string[] = [
    "-- Auto-generated from data/balance.json and data/bots.json via pnpm seed:sql",
    "-- Safe to re-run (idempotent upsert for balance_config and bot ghost_lineups).",
    "",
    "begin;",
    "",
    "-- 1. Upsert active balance_config",
    "update public.balance_config set active = false where version <> " + balance.version + ";",
    `insert into public.balance_config (version, data, active)`,
    `values (${balance.version}, ${sqlQuote(JSON.stringify(balance))}::jsonb, true)`,
    `on conflict (version) do update set data = excluded.data, active = true, updated_at = now();`,
    "",
    "-- 2. Replace starter bot ghost_lineups for this balance version",
    `delete from public.ghost_lineups where is_bot = true and balance_version = ${balance.version};`,
    "",
    "insert into public.ghost_lineups (nickname, round, trophies, balance_version, is_bot, lineup) values",
  ];

  const valueRows = bots.map((b) => {
    const lineupJson = JSON.stringify({ slots: b.slots });
    return `  (${sqlQuote(b.nickname)}, ${b.round}, ${b.trophies}, ${balance.version}, true, ${sqlQuote(lineupJson)}::jsonb)`;
  });

  lines.push(valueRows.join(",\n") + ";");
  lines.push("");
  lines.push("commit;");
  lines.push("");

  const outPath = path.join(REPO_ROOT, "supabase/seed.sql");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
  console.log(`Generated ${path.relative(REPO_ROOT, outPath)} (balance v${balance.version}, ${bots.length} bots)`);
}

main();
