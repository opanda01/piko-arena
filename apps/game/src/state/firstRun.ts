import { hasAnyBoardUnit, type BalanceConfig, type RunState } from "@piko-arena/core";

const DONE_KEY = "piko.firstRun.done.v1";
/** Players who finished the earlier coach marks already know the basics. */
const LEGACY_DONE_KEY = "piko.tutorial.done.v1";

export type CoachStep = "buy" | "merge" | "place" | "fight";

export interface CoachHint {
  step: CoachStep;
  /** Shop card the pointing hand rests on, when the step is about buying. */
  card?: number;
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
  if (run.round === 3 && !moved && hasAnyBoardUnit(run)) return { step: "place" };
  return { step: "fight" };
}
