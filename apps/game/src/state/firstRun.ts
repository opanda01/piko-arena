import type { BalanceConfig, RunState } from "@piko-arena/core";

const DONE_KEY = "piko.firstRun.done.v1";
/** Players who finished the earlier coach marks already know the basics. */
const LEGACY_DONE_KEY = "piko.tutorial.done.v1";

export type CoachStep = "buy" | "fill" | "merge" | "place" | "fight";

export interface CoachHint {
  step: CoachStep;
  /** Shop card the pointing hand rests on, when the step is about buying. */
  card?: number;
  /** How many more of that card it takes until the heroes merge. */
  copies?: number;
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

/** The cheapest way to a merge: how many more copies it takes, if this shop and the gold allow it. */
function suggestMerge(run: RunState, cfg: BalanceConfig): Pick<CoachHint, "card" | "copies"> | null {
  const places = [...run.board, ...run.bench];
  const free = places.filter((unit) => unit === null).length;
  let best: { card: number; copies: number } | null = null;

  run.shop.forEach((offer, card) => {
    const owned = places.filter((u) => u?.unitId === offer.unitId && u.star === 1).length;
    const copies = cfg.merge.copiesFor2Star - owned;
    const offers = run.shop.filter((o) => !o.purchased && o.unitId === offer.unitId).length;
    const possible =
      !offer.purchased &&
      owned > 0 &&
      copies <= offers &&
      copies * offer.cost <= run.gold &&
      // The last copy merges at once and needs no place of its own
      copies - 1 <= free;
    if (possible && (!best || copies < best.copies)) best = { card, copies };
  });
  return best;
}

/**
 * Works out what to point at from the run itself, so players who go their own way still get a
 * hint that makes sense instead of being stuck on a scripted step.
 */
export function getCoachHint(run: RunState, cfg: BalanceConfig, moved: boolean): CoachHint {
  const merge = suggestMerge(run, cfg);
  if (merge) return { step: "merge", ...merge };

  const move = run.round > 1 && !moved ? suggestMove(run, cfg) : undefined;
  if (move) return { step: "place", move };

  // Gold does not last until the next round, so it should go into the empty places
  const card = run.shop.findIndex((offer) => !offer.purchased && run.gold >= offer.cost);
  if (card >= 0 && run.board.includes(null)) {
    return { step: run.round === 1 ? "buy" : "fill", card };
  }
  return { step: "fight" };
}
