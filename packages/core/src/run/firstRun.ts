import type { BalanceConfig, BotLineupEntry } from "../data/types.js";
import { createRunState, type RunState } from "./runState.js";

export const FIRST_RUN_TARGET_WINS = 3;

/** Three easy-to-read roles only, so a new player sees pairs (and a merge) right away. */
export const FIRST_RUN_UNITS: readonly string[] = ["okcu", "sovalye", "alev_topu"];

/**
 * Chosen so the opening shop holds two archers and a knight, and the second shop offers the third
 * archer. A test pins this behaviour, because a shop or RNG change would silently break it.
 */
export const FIRST_RUN_SEED = 194;

const TRAINERS: readonly BotLineupEntry[] = [
  {
    id: "trainer_1",
    round: 1,
    trophies: 0,
    nickname: "Antrenör Piko",
    slots: [{ unitId: "sifaci", star: 1 }, null, null, null],
  },
  {
    id: "trainer_2",
    round: 2,
    trophies: 0,
    nickname: "Antrenör Piko",
    slots: [{ unitId: "sovalye", star: 1 }, null, { unitId: "okcu", star: 1 }, null],
  },
  {
    id: "trainer_3",
    round: 3,
    trophies: 0,
    nickname: "Antrenör Piko",
    slots: [{ unitId: "sovalye", star: 1 }, { unitId: "golge_kedi", star: 1 }, { unitId: "sifaci", star: 1 }, null],
  },
];

/** Same rules as a normal run, but it ends after three wins. */
export function getFirstRunConfig(cfg: BalanceConfig): BalanceConfig {
  return { ...cfg, run: { ...cfg.run, targetWins: FIRST_RUN_TARGET_WINS } };
}

export function createFirstRun(cfg: BalanceConfig): RunState {
  return createRunState(getFirstRunConfig(cfg), FIRST_RUN_SEED, [...FIRST_RUN_UNITS]);
}

/** Losing a round keeps the opponent at the same level instead of making it harder. */
export function getFirstRunOpponent(run: RunState): BotLineupEntry {
  const trainer = TRAINERS[Math.min(run.wins, TRAINERS.length - 1)]!;
  return { ...trainer, round: run.round };
}
