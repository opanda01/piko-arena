import type { BalanceConfig, SlotUnit, StarLevel } from "../data/types.js";

export interface MergeOutcome {
  merged: boolean;
  mergesPerformed: Array<{ unitId: string; newStar: StarLevel }>;
}

/**
 * Checks board + bench for mergeable copies (configurable 2 or 3 per star).
 * Prefers keeping the upgraded unit on the board (lowest board slot) rather than bench.
 * Loops until no further merges (including chain merges 1★ -> 2★ -> 3★) are possible.
 */
export function resolveAutoMerges(
  board: (SlotUnit | null)[],
  bench: (SlotUnit | null)[],
  cfg: BalanceConfig
): MergeOutcome {
  const needed = cfg.merge.copiesPerStar;
  const maxStar = cfg.merge.maxStar;
  const mergesPerformed: Array<{ unitId: string; newStar: StarLevel }> = [];

  let didMerge = true;
  while (didMerge) {
    didMerge = false;

    // Collect locations keyed by `${unitId}:${star}`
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
      if (locs.length >= needed) {
        const [unitId, starStr] = key.split(":");
        const currentStar = Number(starStr) as StarLevel;
        const nextStar = (currentStar + 1) as StarLevel;

        // First location (board preferred due to insertion order) becomes the upgraded unit
        const keep = locs[0]!;
        if (keep.zone === "board") {
          board[keep.index] = { unitId: unitId!, star: nextStar };
        } else {
          bench[keep.index] = { unitId: unitId!, star: nextStar };
        }

        // Remove the remaining (needed - 1) copies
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
        break; // Re-scan from scratch for chain merges
      }
    }
  }

  return {
    merged: mergesPerformed.length > 0,
    mergesPerformed,
  };
}
