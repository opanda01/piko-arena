import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertValidBalanceConfig,
  type AbilityTrigger,
  type BalanceConfig,
  type EffectType,
  type TargetRule,
  type UnitDef,
  type UnitRole,
} from "@piko-arena/core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

const EXPECTED_HEADERS = [
  "id",
  "ad_anahtari",
  "rol",
  "maliyet",
  "tier",
  "min_league",
  "can",
  "hasar",
  "saldiri_araligi_tick",
  "menzil",
  "hedef",
  "yetenek_tetik",
  "yetenek_tetik_param",
  "yetenek_hedef",
  "yetenek_etki",
  "deger",
  "sure_tick",
] as const;

function parseIntStrict(raw: string, colName: string, rowNum: number): number {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Row ${rowNum}, column "${colName}": expected integer, got "${raw}"`);
  }
  return Number.parseInt(trimmed, 10);
}

function parseCsv(content: string): UnitDef[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  if (lines.length < 2) {
    throw new Error("CSV must have a header row and at least one unit row.");
  }

  const header = lines[0]!.split(",").map((h) => h.trim());
  for (let i = 0; i < EXPECTED_HEADERS.length; i++) {
    if (header[i] !== EXPECTED_HEADERS[i]) {
      throw new Error(
        `CSV header mismatch at column ${i + 1}: expected "${EXPECTED_HEADERS[i]}", got "${header[i] ?? ""}"`
      );
    }
  }

  const units: UnitDef[] = [];
  for (let r = 1; r < lines.length; r++) {
    const rowNum = r + 1;
    const cols = lines[r]!.split(",").map((c) => c.trim());
    if (cols.length !== EXPECTED_HEADERS.length) {
      throw new Error(
        `Row ${rowNum}: expected ${EXPECTED_HEADERS.length} columns, got ${cols.length}`
      );
    }

    units.push({
      id: cols[0]!,
      adAnahtari: cols[1]!,
      rol: cols[2]! as UnitRole,
      maliyet: parseIntStrict(cols[3]!, "maliyet", rowNum),
      tier: parseIntStrict(cols[4]!, "tier", rowNum),
      minLeague: cols[5]!,
      can: parseIntStrict(cols[6]!, "can", rowNum),
      hasar: parseIntStrict(cols[7]!, "hasar", rowNum),
      saldiriAraligiTick: parseIntStrict(cols[8]!, "saldiri_araligi_tick", rowNum),
      menzil: parseIntStrict(cols[9]!, "menzil", rowNum),
      hedef: cols[10]! as TargetRule,
      yetenek: {
        tetik: cols[11]! as AbilityTrigger,
        tetikParam: parseIntStrict(cols[12]!, "yetenek_tetik_param", rowNum),
        hedef: cols[13]! as TargetRule,
        etki: cols[14]! as EffectType,
        deger: parseIntStrict(cols[15]!, "deger", rowNum),
        sureTick: parseIntStrict(cols[16]!, "sure_tick", rowNum),
      },
    });
  }

  return units;
}

function estimateUnitMetrics(u: UnitDef, ticksPerSec: number) {
  const baseDps = (u.hasar * ticksPerSec) / u.saldiriAraligiTick;
  let effectiveHp = u.can;
  let extraThroughput = 0;

  if (u.yetenek.etki === "kalkan" && u.yetenek.tetik === "savas_basi") {
    effectiveHp += u.yetenek.deger;
  } else if (u.yetenek.etki === "hasar" && u.yetenek.tetik === "her_n_vurus" && u.yetenek.tetikParam > 0) {
    const hitsPerSec = ticksPerSec / u.saldiriAraligiTick;
    const targetsEst = u.yetenek.hedef === "alan" ? 1.5 : 1.0;
    extraThroughput += (hitsPerSec / u.yetenek.tetikParam) * u.yetenek.deger * targetsEst;
  } else if (u.yetenek.etki === "iyilestir" && u.yetenek.tetik === "her_n_tick" && u.yetenek.tetikParam > 0) {
    extraThroughput += (ticksPerSec / u.yetenek.tetikParam) * u.yetenek.deger;
  }

  const effectiveDps = baseDps + extraThroughput;
  const powerBudget = (effectiveHp * effectiveDps) / u.maliyet;
  return { baseDps, effectiveHp, effectiveDps, powerBudget };
}

function main() {
  const csvPath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(REPO_ROOT, "data/units.csv");
  const outPath = process.argv[3]
    ? path.resolve(process.argv[3])
    : path.join(REPO_ROOT, "data/balance.json");

  const csvRaw = fs.readFileSync(csvPath, "utf8");
  const units = parseCsv(csvRaw);

  const config: BalanceConfig = {
    version: 1,
    battle: {
      ticksPerSecond: 20,
      maxTicks: 400,
      drawThresholdBp: 500,
    },
    board: {
      layout: "1x4",
      boardSize: 4,
      benchSize: 2,
    },
    economy: {
      incomePerRound: 10,
      rerollCost: 1,
      sellRefund: 1,
      shopSize: 3,
      tiers: {
        enabled: false,
      },
    },
    merge: {
      copiesPerStar: 3,
      maxStar: 3,
      starMultBp: [10000, 18000, 32000],
    },
    run: {
      startingLives: 3,
      targetWins: 7,
      trophyDeltaByWins: [-20, -20, -10, 0, 10, 20, 30, 40],
      leagues: [
        {
          id: "bronz",
          nameKey: "league.bronz",
          minTrophies: 0,
          unlockUnits: ["sovalye", "okcu", "alev_topu", "sifaci", "golge_kedi"],
        },
        {
          id: "gumus",
          nameKey: "league.gumus",
          minTrophies: 300,
          unlockUnits: [],
        },
        {
          id: "altin",
          nameKey: "league.altin",
          minTrophies: 800,
          unlockUnits: [],
        },
        {
          id: "elmas",
          nameKey: "league.elmas",
          minTrophies: 1500,
          unlockUnits: [],
        },
      ],
    },
    units,
  };

  assertValidBalanceConfig(config);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(config, null, 2) + "\n", "utf8");

  console.log(`Imported ${units.length} units -> ${path.relative(REPO_ROOT, outPath)}\n`);

  // Print power budget report & ±15% check
  const metrics = units.map((u) => ({
    u,
    m: estimateUnitMetrics(u, config.battle.ticksPerSecond),
  }));
  const avgBudget = metrics.reduce((acc, x) => acc + x.m.powerBudget, 0) / metrics.length;

  console.log("Unit           Role       HP(Eff)  BaseDPS  EffDPS   Budget   Diff");
  console.log("--------------------------------------------------------------------");
  for (const { u, m } of metrics) {
    const diffPct = ((m.powerBudget - avgBudget) / avgBudget) * 100;
    const flag = Math.abs(diffPct) > 15 ? " [WARN >15%]" : "";
    console.log(
      `${u.id.padEnd(14)} ${u.rol.padEnd(10)} ${String(m.effectiveHp).padStart(7)}  ${m.baseDps
        .toFixed(1)
        .padStart(7)}  ${m.effectiveDps.toFixed(1).padStart(6)}  ${m.powerBudget
        .toFixed(0)
        .padStart(6)}  ${(diffPct >= 0 ? "+" : "") + diffPct.toFixed(1)}%${flag}`
    );
  }
}

main();
