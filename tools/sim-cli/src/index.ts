import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buyFromRunShop,
  createRunState,
  DeterministicRng,
  rerollRunShop,
  resolveRunRound,
  selectOpponentLineup,
  simulateBattle,
  type BalanceConfig,
  type BoardLayout,
  type BotLineupEntry,
  type Lineup,
  type SlotUnit,
} from "@piko-arena/core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

function loadBalance(
  layoutOverride?: BoardLayout,
  copies2Override?: 2 | 3,
  copies3Override?: 2 | 3
): BalanceConfig {
  const raw = fs.readFileSync(path.join(REPO_ROOT, "data/balance.json"), "utf8");
  const cfg = JSON.parse(raw) as BalanceConfig;
  if (layoutOverride) cfg.board.layout = layoutOverride;
  if (copies2Override) cfg.merge.copiesFor2Star = copies2Override;
  if (copies3Override) cfg.merge.copiesFor3Star = copies3Override;
  return cfg;
}

function loadBots(): BotLineupEntry[] {
  const raw = fs.readFileSync(path.join(REPO_ROOT, "data/bots.json"), "utf8");
  return JSON.parse(raw) as BotLineupEntry[];
}

function parseArgs(argv: string[]) {
  const cleaned = argv[0] === "--" ? argv.slice(1) : argv;
  const cmd = cleaned[0] ?? "matrix";
  const flags: Record<string, string> = {};
  for (let i = 1; i < cleaned.length; i++) {
    const a = cleaned[i]!;
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = cleaned[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = "true";
      }
    }
  }
  return { cmd, flags };
}

function runMatrix(cfg: BalanceConfig) {
  console.log(`\n=== 5x5 Unit 1v1 Matrix (layout: ${cfg.board.layout}) ===\n`);
  const ids = cfg.units.map((u) => u.id);
  const header = "A \\ B".padEnd(13) + ids.map((id) => id.padStart(12)).join("");
  console.log(header);
  console.log("-".repeat(header.length));

  for (const aId of ids) {
    let row = aId.padEnd(13);
    for (const bId of ids) {
      const lineupA: Lineup = { slots: [{ unitId: aId, star: 1 }, null, null, null] };
      const lineupB: Lineup = { slots: [{ unitId: bId, star: 1 }, null, null, null] };
      const res = simulateBattle(lineupA, lineupB, 1337, cfg);
      const sec = (res.ticks / cfg.battle.ticksPerSecond).toFixed(1);
      const label =
        res.winner === "A" ? `W(${sec}s)` : res.winner === "B" ? `L(${sec}s)` : `D(${sec}s)`;
      row += label.padStart(12);
    }
    console.log(row);
  }
}

function randomLineup(cfg: BalanceConfig, rng: DeterministicRng): Lineup {
  const slots: (SlotUnit | null)[] = [];
  for (let i = 0; i < 4; i++) {
    const u = rng.pick(cfg.units);
    slots.push({ unitId: u.id, star: 1 });
  }
  return { slots };
}

function runRandomLineups(cfg: BalanceConfig, n: number) {
  const start = performance.now();
  const rng = new DeterministicRng(20261219);

  const unitAppearances: Record<string, number> = {};
  const unitWins: Record<string, number> = {};
  const unitDraws: Record<string, number> = {};
  const compWins: Record<string, { wins: number; games: number }> = {};

  for (const u of cfg.units) {
    unitAppearances[u.id] = 0;
    unitWins[u.id] = 0;
    unitDraws[u.id] = 0;
  }

  let totalTicks = 0;
  let draws = 0;
  let timeouts = 0;
  const tickSamples: number[] = [];

  for (let i = 0; i < n; i++) {
    const a = randomLineup(cfg, rng);
    const b = randomLineup(cfg, rng);
    const res = simulateBattle(a, b, i + 1, cfg);
    totalTicks += res.ticks;
    tickSamples.push(res.ticks);
    if (res.winner === "berabere") draws++;
    if (res.reason === "timeout_hp" || res.reason === "timeout_draw") timeouts++;

    const tally = (lineup: Lineup, side: "A" | "B") => {
      const present = new Set(lineup.slots.filter((s): s is SlotUnit => s !== null).map((s) => s.unitId));
      const compKey = [...lineup.slots.filter((s): s is SlotUnit => s !== null).map((s) => s.unitId)]
        .sort()
        .join("+");
      const entry = (compWins[compKey] ??= { wins: 0, games: 0 });
      entry.games += 1;
      if (res.winner === side) entry.wins += 1;
      else if (res.winner === "berabere") entry.wins += 0.5;

      for (const uid of present) {
        unitAppearances[uid] = (unitAppearances[uid] ?? 0) + 1;
        if (res.winner === side) unitWins[uid] = (unitWins[uid] ?? 0) + 1;
        else if (res.winner === "berabere") unitDraws[uid] = (unitDraws[uid] ?? 0) + 1;
      }
    };

    tally(a, "A");
    tally(b, "B");
  }

  const elapsedMs = performance.now() - start;
  tickSamples.sort((x, y) => x - y);
  const avgSec = totalTicks / n / cfg.battle.ticksPerSecond;
  const medianSec = (tickSamples[Math.floor(n / 2)] ?? 0) / cfg.battle.ticksPerSecond;
  const p95Sec = (tickSamples[Math.floor(n * 0.95)] ?? 0) / cfg.battle.ticksPerSecond;

  console.log(`\n=== Random 4v4 Simulation (${n} matches, layout: ${cfg.board.layout}) ===`);
  console.log(`Elapsed: ${elapsedMs.toFixed(0)} ms (${Math.round((n / elapsedMs) * 1000)} battles/sec)`);
  console.log(
    `Duration: avg=${avgSec.toFixed(2)}s | median=${medianSec.toFixed(2)}s | p95=${p95Sec.toFixed(2)}s`
  );
  console.log(
    `Draws: ${((draws / n) * 100).toFixed(2)}% | Timeouts: ${((timeouts / n) * 100).toFixed(2)}%\n`
  );

  console.log("Unit           Games     Win%   (incl. 0.5 Draw)  Status");
  console.log("---------------------------------------------------------");
  let anyOver60 = false;
  for (const u of cfg.units) {
    const games = unitAppearances[u.id] ?? 0;
    const wins = unitWins[u.id] ?? 0;
    const dr = unitDraws[u.id] ?? 0;
    const effRate = games > 0 ? ((wins + dr * 0.5) / games) * 100 : 0;
    const status = effRate > 60 ? "FAIL (>60%)" : effRate < 40 ? "WEAK (<40%)" : "OK";
    if (effRate > 60) anyOver60 = true;
    console.log(
      `${u.id.padEnd(14)} ${String(games).padStart(6)}   ${effRate.toFixed(2).padStart(6)}%   ${status}`
    );
  }

  // Top 5 compositions with >= 30 appearances
  const topComps = Object.entries(compWins)
    .filter(([, v]) => v.games >= 30)
    .map(([k, v]) => ({ comp: k, rate: (v.wins / v.games) * 100, games: v.games }))
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 5);

  console.log("\nTop 5 4-unit compositions (min 30 games):");
  for (const c of topComps) {
    console.log(`  ${c.rate.toFixed(1)}% (${c.games} games) -> ${c.comp}`);
  }
  if (anyOver60) {
    console.log("\n[WARN] At least one unit exceeded 60% winrate!");
  }
}

/**
 * Simple AI player for A/B testing 2-copy vs 3-copy merge rules across full Arena Runs:
 * prioritizes buying copies of units already owned (for merges), fills board first,
 * and rerolls leftover gold when looking for upgrades.
 */
function simulateAiRun(cfg: BalanceConfig, bots: BotLineupEntry[], seed: number) {
  const state = createRunState(cfg, seed);
  let first2StarRound: number | null = null;
  let reached3Star = false;

  while (state.status === "shop") {
    // AI shopping loop
    let safety = 20;
    while (safety-- > 0 && state.gold >= 3) {
      const ownedCounts = new Map<string, number>();
      for (const s of [...state.board, ...state.bench]) {
        if (!s) continue;
        ownedCounts.set(s.unitId, (ownedCounts.get(s.unitId) ?? 0) + 1);
      }

      // Rank available offers: prefer units we already own (for merges), then Tank if missing Tank
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < state.shop.length; i++) {
        const offer = state.shop[i]!;
        if (offer.purchased || offer.cost > state.gold) continue;
        let score = 10;
        const owned = ownedCounts.get(offer.unitId) ?? 0;
        if (owned > 0) score += 25 * owned;
        if (offer.unitId === "sovalye" && !ownedCounts.has("sovalye")) score += 15;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx !== -1) {
        const res = buyFromRunShop(state, bestIdx, cfg);
        if (res.ok) {
          for (const m of res.merges) {
            if (m.newStar === 2 && first2StarRound === null) first2StarRound = state.round;
            if (m.newStar === 3) reached3Star = true;
          }
          continue;
        }
      }

      // If no good buy or full, reroll if we have enough gold to buy after reroll
      if (state.gold >= cfg.economy.rerollCost + 3) {
        rerollRunShop(state, cfg);
      } else {
        break;
      }
    }

    // Ensure tanks are in front (slot 0) and ranged/healer in back
    const allUnits = state.board.filter((u): u is SlotUnit => u !== null);
    const rolePriority: Record<string, number> = {
      sovalye: 0,
      golge_kedi: 1,
      alev_topu: 2,
      okcu: 3,
      sifaci: 4,
    };
    allUnits.sort((a, b) => (rolePriority[a.unitId] ?? 5) - (rolePriority[b.unitId] ?? 5));
    state.board = [
      allUnits[0] ?? null,
      allUnits[1] ?? null,
      allUnits[2] ?? null,
      allUnits[3] ?? null,
    ];

    const opp = selectOpponentLineup(bots, state.round, 150, seed);
    resolveRunRound(state, { slots: opp.slots, nickname: opp.nickname }, cfg);
  }

  return {
    wins: state.wins,
    rounds: state.history.length,
    first2StarRound,
    reached3Star,
  };
}

function runMergeAb(runs: number, layout?: BoardLayout) {
  const bots = loadBots();
  console.log(`\n=== Merge Rule A/B/C Test (${runs} simulated runs each, 12-unit pool) ===`);
  console.log("Targets: first 2★ in rounds 2–4 | 3★ achieved in 10%–25% of runs\n");

  const rules: Array<{ label: string; c2: 2 | 3; c3: 2 | 3 }> = [
    { label: "Hybrid (3x1★=2★, 2x2★=3★ -> 6 total)", c2: 3, c3: 2 },
    { label: "Classic (3x1★=2★, 3x2★=3★ -> 9 total)", c2: 3, c3: 3 },
    { label: "Double (2x1★=2★, 2x2★=3★ -> 4 total)", c2: 2, c3: 2 },
  ];

  for (const rule of rules) {
    const cfg = loadBalance(layout, rule.c2, rule.c3);
    let total2StarRound = 0;
    let count2Star = 0;
    let count3Star = 0;
    let totalWins = 0;
    let totalRounds = 0;

    for (let i = 0; i < runs; i++) {
      const r = simulateAiRun(cfg, bots, 100000 + i);
      totalWins += r.wins;
      totalRounds += r.rounds;
      if (r.first2StarRound !== null) {
        total2StarRound += r.first2StarRound;
        count2Star++;
      }
      if (r.reached3Star) count3Star++;
    }

    const avg2Round = count2Star > 0 ? total2StarRound / count2Star : 0;
    const pct2 = (count2Star / runs) * 100;
    const pct3 = (count3Star / runs) * 100;
    const avgWins = totalWins / runs;
    const avgRounds = totalRounds / runs;

    const ok2 = avg2Round >= 2.0 && avg2Round <= 4.0;
    const ok3 = pct3 >= 10 && pct3 <= 25;

    console.log(`Rule: ${rule.label}`);
    console.log(
      `  2★ reached: ${pct2.toFixed(1)}% of runs | avg first round: ${avg2Round.toFixed(2)} ${ok2 ? "[IN TARGET 2-4]" : "[OUT OF TARGET]"}`
    );
    console.log(
      `  3★ reached: ${pct3.toFixed(1)}% of runs ${ok3 ? "[IN TARGET 10-25%]" : "[OUT OF TARGET]"}`
    );
    console.log(`  Avg wins: ${avgWins.toFixed(2)} | Avg rounds/run: ${avgRounds.toFixed(2)}\n`);
  }
}

function main() {
  const { cmd, flags } = parseArgs(process.argv.slice(2));
  const layout = flags["layout"] as BoardLayout | undefined;
  const c2 = flags["c2"] ? (Number(flags["c2"]) as 2 | 3) : undefined;
  const c3 = flags["c3"] ? (Number(flags["c3"]) as 2 | 3) : undefined;
  const cfg = loadBalance(layout, c2, c3);

  switch (cmd) {
    case "matrix":
      runMatrix(cfg);
      break;
    case "random-lineups":
      runRandomLineups(cfg, Number(flags["n"] ?? "10000"));
      break;
    case "merge-ab":
      runMergeAb(Number(flags["runs"] ?? "2000"), layout);
      break;
    default:
      console.error(`Unknown command: ${cmd}. Use: matrix | random-lineups | merge-ab`);
      process.exit(1);
  }
}

main();
