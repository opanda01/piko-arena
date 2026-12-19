import {
  getReachUnits,
  pointDistance,
  SPLASH_RADIUS_UNITS,
} from "../board/topology.js";
import type { BoardLayout, StarLevel, TargetRule, TeamSide, UnitDef } from "../data/types.js";

export interface BattleActor {
  actorId: string;
  team: TeamSide;
  unitDef: UnitDef;
  star: StarLevel;
  slot: number;
  row: number;
  col: number;
  x: number;
  y: number;
  maxHp: number;
  hp: number;
  shield: number;
  damage: number;
  abilityValue: number;
  alive: boolean;
  isFlanking: boolean;
  isSummon: boolean;
  synergyHasteBp: number;
  synergySupportBp: number;
  attackCooldown: number;
  hitCount: number;
  tickCounter: number;
  thresholdTriggered: boolean;
  slowTicks: number;
  slowBp: number;
  hasteTicks: number;
  hasteBp: number;
  poisonTicks: number;
  poisonDamage: number;
  poisonNextTick: number;
  lastDamagedBy: string | null;
}

export function getActorDistanceUnits(a: BattleActor, b: BattleActor): number {
  return pointDistance(a, b);
}

/**
 * Selects target(s) deterministically using integer 2D coordinates on the 1000x1000 arena.
 * Always breaks ties by lowest slot index, then actorId.
 */
export function selectTargets(
  actor: BattleActor,
  rule: TargetRule,
  allActors: readonly BattleActor[],
  _layout: BoardLayout,
  enforceRange: boolean
): BattleActor[] {
  const allies = allActors.filter((a) => a.alive && a.team === actor.team);
  const enemies = allActors.filter((a) => a.alive && a.team !== actor.team);

  if (rule === "kendi") {
    return actor.alive ? [actor] : [];
  }
  if (rule === "tum_takim") {
    return [...allies].sort((a, b) => a.slot - b.slot);
  }
  if (rule === "en_dusuk_can_dost") {
    if (allies.length === 0) return [];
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
    // Nearest other ally closer to enemy midline; if none ahead, nearest other ally!
    const others = allies.filter((a) => a.actorId !== actor.actorId);
    if (others.length === 0) return [];
    const ahead = others.filter((a) => (actor.team === "A" ? a.y < actor.y : a.y > actor.y));
    const pool = ahead.length > 0 ? ahead : others;
    const sorted = [...pool].sort((a, b) => {
      const dA = pointDistance(actor, a);
      const dB = pointDistance(actor, b);
      if (dA !== dB) return dA - dB;
      return a.slot - b.slot;
    });
    return [sorted[0]!];
  }

  if (enemies.length === 0) return [];

  const reach = getReachUnits(actor.unitDef.menzil);
  const candidates = enforceRange
    ? enemies.filter((e) => pointDistance(actor, e) <= reach)
    : enemies;

  if (candidates.length === 0) return [];

  if (rule === "en_yakin_dusman") {
    const isRanged = actor.unitDef.menzil > 1;
    const sorted = [...candidates].sort((a, b) => {
      if (isRanged) {
        // Ranged units never shoot past a clearly closer frontline enemy just because of horizontal offset;
        // still immediately turns on a flanking assassin right next to them (tiny dy).
        const dyA = Math.abs(actor.y - a.y);
        const dyB = Math.abs(actor.y - b.y);
        if (Math.abs(dyA - dyB) > 90) {
          return dyA - dyB;
        }
      }
      const dA = pointDistance(actor, a);
      const dB = pointDistance(actor, b);
      if (dA !== dB) return dA - dB;
      return a.slot - b.slot;
    });
    return [sorted[0]!];
  }

  if (rule === "en_dusuk_can_dusman") {
    const sorted = [...candidates].sort((a, b) => {
      if (a.hp !== b.hp) return a.hp - b.hp;
      return a.slot - b.slot;
    });
    return [sorted[0]!];
  }

  if (rule === "en_arka_dusman") {
    // Enemy furthest from the midline (Team B smallest y, Team A largest y)
    const sorted = [...candidates].sort((a, b) => {
      const depthDiff = actor.team === "A" ? a.y - b.y : b.y - a.y;
      if (depthDiff !== 0) return depthDiff;
      return b.slot - a.slot;
    });
    return [sorted[0]!];
  }

  if (rule === "alan") {
    const primaryList = selectTargets(actor, "en_yakin_dusman", allActors, _layout, enforceRange);
    const primary = primaryList[0];
    if (!primary) return [];
    const result: BattleActor[] = [primary];
    const nearby = enemies
      .filter(
        (e) =>
          e.actorId !== primary.actorId &&
          pointDistance(primary, e) <= SPLASH_RADIUS_UNITS
      )
      .sort((a, b) => pointDistance(primary, a) - pointDistance(primary, b))
      .slice(0, 2);
    result.push(...nearby);
    return result;
  }

  return [];
}
