import { hasAnyBoardUnit, type BalanceConfig, type RunState } from "@piko-arena/core";

const DONE_KEY = "piko.firstRun.done.v1";
/** Players who finished the earlier coach marks already know the basics. */
const LEGACY_DONE_KEY = "piko.tutorial.done.v1";

export type CoachStep = "buy" | "merge" | "place" | "fight";

export interface CoachHint {
  step: CoachStep;
  /** Shop card the pointing hand rests on, when the step is about buying. */
  card?: number;
  /** Board slots the hand drags a hero between, when the team could stand better. */
  move?: { from: number; to: number };
}

export function isFirstRunDone(): boolean {
  try {
    return (
      window.localStorage.getItem(DONE_KEY) === "1" ||
      window.localStorage.getItem(LEGACY_DONE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function markFirstRunDone(): void {
  try {
    window.localStorage.setItem(DONE_KEY, "1");
  } catch {
    // Private mode: the guided run simply shows again next time
  }
}

const FRONT = [0, 1];
const BACK = [2, 3];
/** Roles that hit from afar or heal, and fall quickly when they stand in front. */
const FRAGILE = new Set(["Menzilli", "Buyucu", "Destek"]);

/** The move worth showing: a fragile hero to the back, or else a tank to the front. */
function suggestMove(run: RunState, cfg: BalanceConfig): CoachHint["move"] {
  const roles = run.board.map((unit) => cfg.units.find((def) => def.id === unit?.unitId)?.rol);
  const isFragile = (slot: number) => FRAGILE.has(roles[slot] ?? "");
  const isTank = (slot: number) => roles[slot] === "Tank";
  const target = (row: number[], partner: (slot: number) => boolean) =>
    row.find((slot) => !roles[slot]) ?? row.find(partner);

  const fragile = FRONT.find(isFragile);
  const back = target(BACK, isTank);
  if (fragile !== undefined && back !== undefined) return { from: fragile, to: back };

  const tank = BACK.find(isTank);
  const front = target(FRONT, isFragile);
  if (tank !== undefined && front !== undefined) return { from: tank, to: front };
  return undefined;
}

/**
 * Works out what to point at from the run itself, so players who go their own way still get a
 * hint that makes sense instead of being stuck on a scripted step.
 */
export function getCoachHint(run: RunState, cfg: BalanceConfig, moved: boolean): CoachHint {
  const affordable = run.shop.flatMap((offer, index) =>
    !offer.purchased && run.gold >= offer.cost ? [{ index, unitId: offer.unitId }] : []
  );
  const copies = (unitId: string) =>
    [...run.board, ...run.bench].filter((u) => u?.unitId === unitId && u.star === 1).length;

  const merging = affordable.find((o) => copies(o.unitId) === cfg.merge.copiesFor2Star - 1);
  if (merging) return { step: "merge", card: merging.index };

  const hasRoom = [...run.board, ...run.bench].some((u) => u === null);
  if (run.round === 1 && affordable[0] && hasRoom) return { step: "buy", card: affordable[0].index };
  if (run.round === 3 && !moved && hasAnyBoardUnit(run)) {
    return { step: "place", move: suggestMove(run, cfg) };
  }
  return { step: "fight" };
}
