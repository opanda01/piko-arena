import { RULES_VERSION, type RunAction, type RunPlan, type RunState } from "@piko-arena/core";

/** Practice has its own place, so it cannot push out a run the server is waiting for. */
export type RunSlot = "arena" | "daily" | "practice";

/** Everything needed to go on with a run, or to hand it in, after the app was closed. */
export interface RunRecord {
  /** Null for runs that stay on the device, like the two below. */
  runId: string | null;
  playerId: string | null;
  expiresAt: string | null;
  plan: RunPlan;
  actions: RunAction[];
}

export interface SavedRun extends RunRecord {
  /** Shown on the home page, which does not play the run again. */
  wins: number;
  lives: number;
}

const SLOTS: readonly RunSlot[] = ["arena", "daily", "practice"];
const keyOf = (slot: RunSlot) => `piko.run.${slot}`;

export function saveRun(
  slot: RunSlot,
  record: RunRecord,
  { wins, lives }: Pick<RunState, "wins" | "lives">
): void {
  try {
    const saved = { ...record, wins, lives, rulesVersion: RULES_VERSION };
    window.localStorage.setItem(keyOf(slot), JSON.stringify(saved));
  } catch {
    // Storage may be blocked; the run then lasts only as long as the app stays open
  }
}

/** A run from an older version of the app would go on under other rules, so it does not count. */
export function loadRun(slot: RunSlot): SavedRun | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(keyOf(slot)) ?? "null");
    return saved?.rulesVersion === RULES_VERSION ? saved : null;
  } catch {
    return null;
  }
}

export function forgetRun(slot: RunSlot): void {
  try {
    window.localStorage.removeItem(keyOf(slot));
  } catch {
    // Nothing was stored then
  }
}

/** The server has moved the runs of a guest to another account, so the ones on the phone follow. */
export function handOverRuns(fromPlayer: string, toPlayer: string): void {
  for (const slot of SLOTS) {
    const saved = loadRun(slot);
    if (saved?.playerId !== fromPlayer) continue;
    saveRun(slot, { ...saved, playerId: toPlayer }, saved);
  }
}

export function forgetAllRuns(): void {
  SLOTS.forEach(forgetRun);
}
