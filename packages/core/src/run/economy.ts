import type { BalanceConfig, SlotUnit, UnitDef } from "../data/types.js";
import type { DeterministicRng } from "../util/rng.js";
import { resolveAutoMerges } from "./merge.js";

export interface ShopOffer {
  unitId: string;
  cost: number;
  purchased: boolean;
}

export interface ZoneRef {
  zone: "board" | "bench";
  index: number;
}

export function getUnlockedUnitPool(cfg: BalanceConfig, unlockedUnitIds?: readonly string[]): UnitDef[] {
  if (!unlockedUnitIds || unlockedUnitIds.length === 0) {
    return cfg.units;
  }
  const set = new Set(unlockedUnitIds);
  const pool = cfg.units.filter((u) => set.has(u.id));
  return pool.length > 0 ? pool : cfg.units;
}

/**
 * Rolls shop offers deterministically.
 * Tiered shop weights are supported when cfg.economy.tiers.enabled = true.
 */
export function rollShop(
  cfg: BalanceConfig,
  rng: DeterministicRng,
  round: number,
  unlockedUnitIds?: readonly string[]
): ShopOffer[] {
  const pool = getUnlockedUnitPool(cfg, unlockedUnitIds);
  const offers: ShopOffer[] = [];

  for (let i = 0; i < cfg.economy.shopSize; i++) {
    let candidates = pool;
    if (cfg.economy.tiers.enabled && cfg.economy.tiers.roundTierWeightsBp) {
      const weights =
        cfg.economy.tiers.roundTierWeightsBp[String(round)] ??
        cfg.economy.tiers.roundTierWeightsBp["default"];
      if (weights && weights.length > 0) {
        const total = weights.reduce((a, b) => a + b, 0);
        if (total > 0) {
          let roll = rng.nextInt(total);
          let chosenTier = 1;
          for (let t = 0; t < weights.length; t++) {
            const w = weights[t] ?? 0;
            if (roll < w) {
              chosenTier = t + 1;
              break;
            }
            roll -= w;
          }
          const byTier = pool.filter((u) => u.tier === chosenTier);
          if (byTier.length > 0) candidates = byTier;
        }
      }
    }
    const picked = rng.pick(candidates);
    offers.push({
      unitId: picked.id,
      cost: picked.maliyet,
      purchased: false,
    });
  }

  return offers;
}

export interface BuyResult {
  ok: boolean;
  reason?: "invalid_offer" | "already_purchased" | "insufficient_gold" | "no_space";
  merges: Array<{ unitId: string; newStar: 1 | 2 | 3 }>;
}

/**
 * Checks whether buying `unitId` can immediately merge even if board+bench are full!
 * (Player-friendly TFT/SAP rule: you can buy the last copy for a merge even when full.)
 */
function canMergeWithIncoming(
  unitId: string,
  board: (SlotUnit | null)[],
  bench: (SlotUnit | null)[],
  cfg: BalanceConfig
): boolean {
  let count = 0;
  for (const u of board) {
    if (u && u.unitId === unitId && u.star === 1) count++;
  }
  for (const u of bench) {
    if (u && u.unitId === unitId && u.star === 1) count++;
  }
  return count + 1 >= cfg.merge.copiesFor2Star;
}

export function buyShopOffer(
  state: {
    gold: number;
    shop: ShopOffer[];
    board: (SlotUnit | null)[];
    bench: (SlotUnit | null)[];
  },
  offerIndex: number,
  cfg: BalanceConfig,
  preferredTarget?: ZoneRef
): BuyResult {
  const offer = state.shop[offerIndex];
  if (!offer) return { ok: false, reason: "invalid_offer", merges: [] };
  if (offer.purchased) return { ok: false, reason: "already_purchased", merges: [] };
  if (state.gold < offer.cost) return { ok: false, reason: "insufficient_gold", merges: [] };

  // Find destination slot
  let dest: ZoneRef | null = null;
  if (preferredTarget) {
    const arr = preferredTarget.zone === "board" ? state.board : state.bench;
    if (preferredTarget.index >= 0 && preferredTarget.index < arr.length && arr[preferredTarget.index] === null) {
      dest = preferredTarget;
    }
  }
  if (!dest) {
    const emptyBoard = state.board.findIndex((s) => s === null);
    if (emptyBoard !== -1) {
      dest = { zone: "board", index: emptyBoard };
    } else {
      const emptyBench = state.bench.findIndex((s) => s === null);
      if (emptyBench !== -1) {
        dest = { zone: "bench", index: emptyBench };
      }
    }
  }

  // If no free slot, allow buying ONLY if it triggers an immediate merge
  if (!dest) {
    if (!canMergeWithIncoming(offer.unitId, state.board, state.bench, cfg)) {
      return { ok: false, reason: "no_space", merges: [] };
    }
    // Temporarily append to bench, resolveAutoMerges will immediately consume copies and restore length
    state.gold -= offer.cost;
    offer.purchased = true;
    state.bench.push({ unitId: offer.unitId, star: 1 });
    const mergeRes = resolveAutoMerges(state.board, state.bench, cfg);
    state.bench.pop(); // slot was cleared by merge
    return { ok: true, merges: mergeRes.mergesPerformed };
  }

  state.gold -= offer.cost;
  offer.purchased = true;
  if (dest.zone === "board") {
    state.board[dest.index] = { unitId: offer.unitId, star: 1 };
  } else {
    state.bench[dest.index] = { unitId: offer.unitId, star: 1 };
  }

  const mergeRes = resolveAutoMerges(state.board, state.bench, cfg);
  return { ok: true, merges: mergeRes.mergesPerformed };
}

export function moveOrSwapUnit(
  board: (SlotUnit | null)[],
  bench: (SlotUnit | null)[],
  from: ZoneRef,
  to: ZoneRef
): boolean {
  const fromArr = from.zone === "board" ? board : bench;
  const toArr = to.zone === "board" ? board : bench;
  if (
    from.index < 0 ||
    from.index >= fromArr.length ||
    to.index < 0 ||
    to.index >= toArr.length
  ) {
    return false;
  }
  const unitA = fromArr[from.index] ?? null;
  if (!unitA) return false;
  const unitB = toArr[to.index] ?? null;
  toArr[to.index] = unitA;
  fromArr[from.index] = unitB;
  return true;
}

export function sellUnit(
  state: {
    gold: number;
    board: (SlotUnit | null)[];
    bench: (SlotUnit | null)[];
  },
  target: ZoneRef,
  cfg: BalanceConfig
): boolean {
  const arr = target.zone === "board" ? state.board : state.bench;
  if (target.index < 0 || target.index >= arr.length) return false;
  const unit = arr[target.index];
  if (!unit) return false;
  arr[target.index] = null;
  // Higher stars refund proportionally: 1★ = sellRefund, 2★ = sellRefund * 2, 3★ = sellRefund * 3
  state.gold += cfg.economy.sellRefund * unit.star;
  return true;
}
