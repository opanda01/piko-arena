import type { BalanceConfig, Lineup, SynergyDef, UnitDef, UnitRole } from "../data/types.js";

export interface ActiveSynergy {
  role: UnitRole;
  nameKey: string;
  descKey: string;
  /** Count of unique unit IDs of this role currently on the 4-slot board. */
  uniqueCount: number;
  /** Active tier index (1 = first threshold met, 2 = second threshold met, 0 = inactive). */
  activeTier: number;
  /** Bonus value from the active tier (0 if inactive). */
  value: number;
  /** Current or next target threshold for HUD display (e.g. 2 or 3). */
  nextThreshold: number;
}

/**
 * Evaluates active role synergies for a 4-slot board lineup.
 * Counts UNIQUE unit IDs per role to reward diverse 2+2 and 3+1 compositions.
 */
export function computeActiveSynergies(
  lineup: Lineup,
  cfg: BalanceConfig
): ActiveSynergy[] {
  const unitMap = new Map<string, UnitDef>();
  for (const u of cfg.units) {
    unitMap.set(u.id, u);
  }

  const uniqueByRole = new Map<UnitRole, Set<string>>();
  for (const slot of lineup.slots) {
    if (!slot) continue;
    const def = unitMap.get(slot.unitId);
    if (!def) continue;
    let set = uniqueByRole.get(def.rol);
    if (!set) {
      set = new Set<string>();
      uniqueByRole.set(def.rol, set);
    }
    set.add(def.id);
  }

  const results: ActiveSynergy[] = [];
  for (const syn of cfg.synergies) {
    const count = uniqueByRole.get(syn.role)?.size ?? 0;
    if (count === 0) continue;

    let activeTier = 0;
    let value = 0;
    let nextThreshold = syn.tiers[0]?.count ?? 2;

    for (let i = 0; i < syn.tiers.length; i++) {
      const tier = syn.tiers[i]!;
      if (count >= tier.count) {
        activeTier = i + 1;
        value = tier.value;
        nextThreshold = syn.tiers[i + 1]?.count ?? tier.count;
      }
    }

    results.push({
      role: syn.role,
      nameKey: syn.nameKey,
      descKey: syn.descKey,
      uniqueCount: count,
      activeTier,
      value,
      nextThreshold,
    });
  }

  // Sort active synergies first, then by count descending
  results.sort((a, b) => {
    if (b.activeTier !== a.activeTier) return b.activeTier - a.activeTier;
    return b.uniqueCount - a.uniqueCount;
  });

  return results;
}

export function getSynergyBonusMap(
  lineup: Lineup,
  cfg: BalanceConfig
): Map<UnitRole, number> {
  const map = new Map<UnitRole, number>();
  for (const s of computeActiveSynergies(lineup, cfg)) {
    if (s.activeTier > 0) {
      map.set(s.role, s.value);
    }
  }
  return map;
}

export function getDefaultSynergies(): SynergyDef[] {
  return [
    {
      role: "Tank",
      nameKey: "role.Tank",
      descKey: "synergy.Tank",
      tiers: [
        { count: 2, value: 30 },
        { count: 3, value: 70 },
      ],
    },
    {
      role: "Menzilli",
      nameKey: "role.Menzilli",
      descKey: "synergy.Menzilli",
      tiers: [
        { count: 2, value: 1500 },
        { count: 3, value: 3200 },
      ],
    },
    {
      role: "Buyucu",
      nameKey: "role.Buyucu",
      descKey: "synergy.Buyucu",
      tiers: [
        { count: 2, value: 2000 },
        { count: 3, value: 4500 },
      ],
    },
    {
      role: "Destek",
      nameKey: "role.Destek",
      descKey: "synergy.Destek",
      tiers: [
        { count: 2, value: 2000 },
        { count: 3, value: 4500 },
      ],
    },
    {
      role: "Suikastci",
      nameKey: "role.Suikastci",
      descKey: "synergy.Suikastci",
      tiers: [{ count: 2, value: 1800 }],
    },
  ];
}
