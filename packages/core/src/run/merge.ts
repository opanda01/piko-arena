import type { BalanceConfig, MergeConfig, SlotUnit, StarLevel } from "../data/types.js";

export interface MergeOutcome {
  merged: boolean;
  mergesPerformed: Array<{ unitId: string; newStar: StarLevel }>;
}

/** Returns copies required to upgrade a unit currently at `currentStar`. */
export function getCopiesNeededForStar(mergeCfg: MergeConfig, currentStar: StarLevel): number {
  if (currentStar === 1) return mergeCfg.copiesFor2Star;
  if (currentStar === 2) return mergeCfg.copiesFor3Star;
  return Infinity;
}

/**
 * Checks board + bench for mergeable copies (supports Hybrid 3+2, Classic 3+3, or Double 2+2).
 * Prefers keeping the upgraded unit on the board (lowest board slot) rather than bench.
 * Loops until no further merges (including chain merges 1★ -> 2★ -> 3★) are possible.
 */
export function resolveAutoMerges(
  board: (SlotUnit | null)[],
  bench: (SlotUnit | null)[],
  cfg: BalanceConfig
): MergeOutcome {
  const maxStar = cfg.merge.maxStar;
  const mergesPerformed: Array<{ unitId: string; newStar: StarLevel }> = [];

  let didMerge = true;
  while (didMerge) {
    didMerge = false;

    const buckets = new Map<string, Array<{ zone: "board" | "bench"; index: number }>>();

    for (let i = 0; i < board.length; i++) {
      const u = board[i];
      if (!u || u.star >= maxStar) continue;
      const key = `${u.unitId}:${u.star}`;
      const list = buckets.get(key) ?? [];
      list.push({ zone: "board", index: i });
      buckets.set(key, list);
    }
    for (let i = 0; i < bench.length; i++) {
      const u = bench[i];
      if (!u || u.star >= maxStar) continue;
      const key = `${u.unitId}:${u.star}`;
      const list = buckets.get(key) ?? [];
      list.push({ zone: "bench", index: i });
      buckets.set(key, list);
    }

    for (const [key, locs] of buckets.entries()) {
      const [unitId, starStr] = key.split(":");
      const currentStar = Number(starStr) as StarLevel;
      const needed = getCopiesNeededForStar(cfg.merge, currentStar);

      if (locs.length >= needed) {
        const nextStar = (currentStar + 1) as StarLevel;

        const keep = locs[0]!;
        if (keep.zone === "board") {
          board[keep.index] = { unitId: unitId!, star: nextStar };
        } else {
          bench[keep.index] = { unitId: unitId!, star: nextStar };
        }

        for (let k = 1; k < needed; k++) {
          const remove = locs[k]!;
          if (remove.zone === "board") {
            board[remove.index] = null;
          } else {
            bench[remove.index] = null;
          }
        }

        mergesPerformed.push({ unitId: unitId!, newStar: nextStar });
        didMerge = true;
        break;
      }
    }
  }

  return {
    merged: mergesPerformed.length > 0,
    mergesPerformed,
  };
}
