import { computeDistance, getAdjacentSlots } from "../board/topology.js";
import type { BoardLayout, StarLevel, TargetRule, TeamSide, UnitDef } from "../data/types.js";

export interface BattleActor {
  actorId: string;
  team: TeamSide;
  unitDef: UnitDef;
  star: StarLevel;
  slot: number;
  row: number;
  col: number;
  maxHp: number;
  hp: number;
  shield: number;
  damage: number;
  abilityValue: number;
  alive: boolean;
  isFlanking: boolean;
  isSummon: boolean;
  /** Permanent role synergy haste bonus in bp (e.g. Menzilli synergy). */
  synergyHasteBp: number;
  /** Permanent role synergy heal/shield bonus in bp (e.g. Destek synergy). */
  synergySupportBp: number;
  attackCooldown: number;
  hitCount: number;
  tickCounter: number;
  thresholdTriggered: boolean;
  /** Slow status: remaining ticks & percentage slowdown in bp (e.g. 3000 = 30% slower). */
  slowTicks: number;
  slowBp: number;
  /** Haste status: remaining ticks & percentage speedup in bp. */
  hasteTicks: number;
  hasteBp: number;
  /** Poison status: remaining ticks, damage per tick interval (every 20 ticks). */
  poisonTicks: number;
  poisonDamage: number;
  poisonNextTick: number;
  /** Last attacker id for kill attribution. */
  lastDamagedBy: string | null;
}

export function getTeamMaxAliveRow(actors: readonly BattleActor[], team: TeamSide): number {
  let maxRow = 0;
  let found = false;
  for (const a of actors) {
    if (a.alive && a.team === team && !a.isFlanking) {
      if (!found || a.row > maxRow) {
        maxRow = a.row;
        found = true;
      }
    }
  }
  return maxRow;
}

export function getActorDistance(
  attacker: BattleActor,
  defender: BattleActor,
  allActors: readonly BattleActor[]
): number {
  const atkMaxRow = getTeamMaxAliveRow(allActors, attacker.team);
  const defMaxRow = getTeamMaxAliveRow(allActors, defender.team);
  return computeDistance(attacker, defender, atkMaxRow, defMaxRow);
}

/**
 * Selects target(s) deterministically according to TargetRule.
 * Always breaks ties by lowest slot index, then actorId.
 */
export function selectTargets(
  actor: BattleActor,
  rule: TargetRule,
  allActors: readonly BattleActor[],
  layout: BoardLayout,
  enforceRange: boolean
): BattleActor[] {
  const allies = allActors.filter((a) => a.alive && a.team === actor.team);
  const enemies = allActors.filter((a) => a.alive && a.team !== actor.team);

  if (rule === "kendi") {
    return actor.alive ? [actor] : [];
  }
  if (rule === "tum_takim") {
    return allies.sort((a, b) => a.slot - b.slot);
  }
  if (rule === "en_dusuk_can_dost") {
    if (allies.length === 0) return [];
    // Prioritize injured allies by lowest remaining HP ratio, tie-break by lowest HP, then slot
    const sorted = [...allies].sort((a, b) => {
      const ratioA = Math.floor((a.hp * 10000) / a.maxHp);
      const ratioB = Math.floor((b.hp * 10000) / b.maxHp);
      if (ratioA !== ratioB) return ratioA - ratioB;
      if (a.hp !== b.hp) return a.hp - b.hp;
      return a.slot - b.slot;
    });
    return [sorted[0]!];
  }
  if (rule === "onundeki_dost") {
    const inFront = allies
      .filter((a) => !a.isFlanking && a.col === actor.col && a.row < actor.row)
      .sort((a, b) => b.row - a.row);
    return inFront.length > 0 ? [inFront[0]!] : [];
  }

  // Enemy-targeted rules
  if (enemies.length === 0) return [];

  const inRangeEnemies = enforceRange
    ? enemies.filter((e) => getActorDistance(actor, e, allActors) <= actor.unitDef.menzil)
    : enemies;

  if (inRangeEnemies.length === 0) return [];

  if (rule === "en_yakin_dusman") {
    const sorted = [...inRangeEnemies].sort((a, b) => {
      const dA = getActorDistance(actor, a, allActors);
      const dB = getActorDistance(actor, b, allActors);
      if (dA !== dB) return dA - dB;
      // Tie-break: non-flanking first if same distance, then lowest slot
      if (a.isFlanking !== b.isFlanking) return a.isFlanking ? 1 : -1;
      return a.slot - b.slot;
    });
    return [sorted[0]!];
  }

  if (rule === "en_dusuk_can_dusman") {
    const sorted = [...inRangeEnemies].sort((a, b) => {
      if (a.hp !== b.hp) return a.hp - b.hp;
      return a.slot - b.slot;
    });
    return [sorted[0]!];
  }

  if (rule === "en_arka_dusman") {
    const sorted = [...inRangeEnemies].sort((a, b) => {
      if (a.row !== b.row) return b.row - a.row;
      return b.slot - a.slot;
    });
    return [sorted[0]!];
  }

  if (rule === "alan") {
    // Primary target is nearest in-range enemy, plus adjacent alive enemies on enemy board
    const primaryList = selectTargets(actor, "en_yakin_dusman", allActors, layout, enforceRange);
    const primary = primaryList[0];
    if (!primary) return [];
    const result: BattleActor[] = [primary];
    if (!primary.isFlanking) {
      if (primary.isSummon || primary.slot >= 4) {
        const nearby = enemies
          .filter(
            (e) =>
              e.actorId !== primary.actorId &&
              !e.isFlanking &&
              Math.abs(e.row - primary.row) + Math.abs(e.col - primary.col) <= 1
          )
          .sort((a, b) => a.slot - b.slot)
          .slice(0, 2);
        result.push(...nearby);
      } else {
        const adjSlots = getAdjacentSlots(layout, primary.slot);
        const adjEnemies = enemies
          .filter((e) => !e.isFlanking && !e.isSummon && adjSlots.includes(e.slot))
          .sort((a, b) => a.slot - b.slot);
        result.push(...adjEnemies);
      }
    }
    return result;
  }

  return [];
}
