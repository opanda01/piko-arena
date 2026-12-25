import type {
  BalanceConfig,
  BotLineupEntry,
  LeagueDef,
  Lineup,
  SlotUnit,
} from "../data/types.js";
import type { BattleResult } from "../sim/events.js";
import { simulateBattle } from "../sim/battleSimulator.js";
import { DeterministicRng } from "../util/rng.js";
import {
  buyShopOffer,
  moveOrSwapUnit,
  rollShop,
  sellUnit,
  type BuyResult,
  type ShopOffer,
  type ZoneRef,
} from "./economy.js";

export interface RunHistoryEntry {
  round: number;
  opponentName: string;
  playerSlots: (SlotUnit | null)[];
  opponentSlots: (SlotUnit | null)[];
  winner: "A" | "B" | "berabere";
  ticks: number;
  hash: string;
}

export interface RunState {
  seed: number;
  round: number;
  lives: number;
  wins: number;
  losses: number;
  gold: number;
  status: "shop" | "finished";
  outcome: "ongoing" | "victory" | "defeat";
  board: (SlotUnit | null)[];
  bench: (SlotUnit | null)[];
  shop: ShopOffer[];
  unlockedUnits: string[];
  history: RunHistoryEntry[];
  /** Monotonic RNG step counter so shop rolls stay reproducible. */
  rollCounter: number;
}

export function getLeagueForTrophies(trophies: number, leagues: readonly LeagueDef[]): LeagueDef {
  let current = leagues[0]!;
  for (const l of leagues) {
    if (trophies >= l.minTrophies) {
      current = l;
    }
  }
  return current;
}

/**
 * Applies trophy delta while enforcing child-friendly league floor protection:
 * once a player reaches a league, their trophies never drop below that league's minTrophies.
 */
export function applyTrophyDeltaWithFloor(
  currentTrophies: number,
  delta: number,
  leagues: readonly LeagueDef[]
): { newTrophies: number; previousLeague: LeagueDef; newLeague: LeagueDef; promoted: boolean } {
  const previousLeague = getLeagueForTrophies(currentTrophies, leagues);
  const floor = previousLeague.minTrophies;
  const newTrophies = Math.max(floor, currentTrophies + delta);
  const newLeague = getLeagueForTrophies(newTrophies, leagues);
  return {
    newTrophies,
    previousLeague,
    newLeague,
    promoted: newLeague.minTrophies > previousLeague.minTrophies,
  };
}

export function getTrophyDeltaForRun(wins: number, cfg: BalanceConfig): number {
  const table = cfg.run.trophyDeltaByWins;
  const idx = Math.max(0, Math.min(table.length - 1, wins));
  return table[idx] ?? 0;
}

export function createRunState(
  cfg: BalanceConfig,
  seed: number,
  unlockedUnits?: string[]
): RunState {
  const rng = new DeterministicRng(seed);
  const units = unlockedUnits && unlockedUnits.length > 0 ? [...unlockedUnits] : cfg.units.map((u) => u.id);
  const shop = rollShop(cfg, rng, 1, units);

  return {
    seed,
    round: 1,
    lives: cfg.run.startingLives,
    wins: 0,
    losses: 0,
    gold: cfg.economy.incomePerRound,
    status: "shop",
    outcome: "ongoing",
    board: Array.from({ length: cfg.board.boardSize }, () => null),
    bench: Array.from({ length: cfg.board.benchSize }, () => null),
    shop,
    unlockedUnits: units,
    history: [],
    rollCounter: 1,
  };
}

export function rerollRunShop(state: RunState, cfg: BalanceConfig): boolean {
  if (state.status !== "shop") return false;
  if (state.gold < cfg.economy.rerollCost) return false;
  state.gold -= cfg.economy.rerollCost;
  state.rollCounter += 1;
  const rng = new DeterministicRng((state.seed ^ (state.rollCounter * 0x9e3779b1)) >>> 0);
  state.shop = rollShop(cfg, rng, state.round, state.unlockedUnits);
  return true;
}

export function buyFromRunShop(
  state: RunState,
  offerIndex: number,
  cfg: BalanceConfig,
  preferredTarget?: ZoneRef
): BuyResult {
  if (state.status !== "shop") {
    return { ok: false, reason: "invalid_offer", merges: [] };
  }
  return buyShopOffer(state, offerIndex, cfg, preferredTarget);
}

export function moveRunUnit(state: RunState, from: ZoneRef, to: ZoneRef): boolean {
  if (state.status !== "shop") return false;
  return moveOrSwapUnit(state.board, state.bench, from, to);
}

export function sellRunUnit(state: RunState, target: ZoneRef, cfg: BalanceConfig): boolean {
  if (state.status !== "shop") return false;
  return sellUnit(state, target, cfg);
}

export function hasAnyBoardUnit(state: RunState): boolean {
  return state.board.some((s) => s !== null);
}

/** With a trophy count, the opponent is one of this many closest ones. */
const CLOSEST_OPPONENTS = 3;

/** Picks an opponent for the round by seed; without a trophy count every one of them can come. */
export function selectOpponentLineup(
  bots: readonly BotLineupEntry[],
  round: number,
  playerTrophies: number | null,
  seed: number
): BotLineupEntry {
  const rng = new DeterministicRng((seed ^ (round * 0x85ebca6b)) >>> 0);
  const sameRound = bots.filter((b) => b.round === round);
  let pool = sameRound;
  if (pool.length === 0) {
    // Fallback to closest round available
    let bestDiff = Infinity;
    for (const b of bots) {
      const diff = Math.abs(b.round - round);
      if (diff < bestDiff) bestDiff = diff;
    }
    pool = bots.filter((b) => Math.abs(b.round - round) === bestDiff);
  }
  if (playerTrophies === null) return rng.pick(pool);
  const distance = (b: BotLineupEntry) => Math.abs(b.trophies - playerTrophies);
  return rng.pick([...pool].sort((a, b) => distance(a) - distance(b)).slice(0, CLOSEST_OPPONENTS));
}

/** Draws cost no life, so a cap keeps every run finite. */
export const MAX_ROUNDS = 15;

/** The server uses the same rule to accept a finished run. */
export function isRunOver(wins: number, losses: number, rounds: number, cfg: BalanceConfig): boolean {
  return wins >= cfg.run.targetWins || losses >= cfg.run.startingLives || rounds >= MAX_ROUNDS;
}

/**
 * Executes the current round's battle against the provided opponent lineup and advances run state.
 * - Win: +1 win
 * - Loss: -1 life, +1 loss
 * - Draw: no life lost, no win gained, round still advances
 */
export function resolveRunRound(
  state: RunState,
  opponent: Lineup,
  cfg: BalanceConfig
): BattleResult {
  if (state.status !== "shop") {
    throw new Error("Run is already finished");
  }

  const battleSeed = (state.seed ^ Math.imul(state.round, 0x27d4eb2d)) >>> 0;
  const playerLineup: Lineup = {
    slots: state.board.map((u) => (u ? { ...u } : null)),
  };

  const result = simulateBattle(playerLineup, opponent, battleSeed, cfg);

  state.history.push({
    round: state.round,
    opponentName: opponent.nickname ?? "Rakip",
    playerSlots: playerLineup.slots,
    opponentSlots: opponent.slots.map((u) => (u ? { ...u } : null)),
    winner: result.winner,
    ticks: result.ticks,
    hash: result.hash,
  });

  if (result.winner === "A") {
    state.wins += 1;
  } else if (result.winner === "B") {
    state.losses += 1;
    state.lives = Math.max(0, state.lives - 1);
  }

  if (isRunOver(state.wins, state.losses, state.history.length, cfg)) {
    state.status = "finished";
    state.outcome = state.wins >= cfg.run.targetWins ? "victory" : "defeat";
  } else {
    state.round += 1;
    state.gold = cfg.economy.incomePerRound;
    state.rollCounter += 1;
    const rng = new DeterministicRng((state.seed ^ (state.rollCounter * 0x9e3779b1)) >>> 0);
    state.shop = rollShop(cfg, rng, state.round, state.unlockedUnits);
  }

  return result;
}
