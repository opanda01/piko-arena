import {
  computeActiveSynergies,
  type BalanceConfig,
  type RunHistoryEntry,
  type SlotUnit,
} from "@piko-arena/core";

export type BattleTip = "fill" | "stars" | "front" | "bonus";

/**
 * What the team lacked in a lost battle, the most important thing first. Against an equal rival a
 * free place loses nearly every battle, a merged hero wins nearly every one, and a Tank in front
 * or a role bonus wins about one more in ten.
 */
export function getBattleTip(battle: RunHistoryEntry, cfg: BalanceConfig): BattleTip | null {
  const { playerSlots: own, opponentSlots: rival } = battle;
  if (own.includes(null)) return "fill";

  const stars = (team: (SlotUnit | null)[]) => team.reduce((sum, unit) => sum + (unit?.star ?? 0), 0);
  if (stars(own) < stars(rival)) return "stars";

  const tanks = cfg.units.filter((def) => def.rol === "Tank").map((def) => def.id);
  if (!own.slice(0, 2).some((unit) => unit && tanks.includes(unit.unitId))) return "front";

  const bonuses = computeActiveSynergies({ slots: own }, cfg);
  return bonuses.some((bonus) => bonus.activeTier > 0) ? null : "bonus";
}
