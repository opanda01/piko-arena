import type { BoardLayout, TeamSide } from "../data/types.js";
import { isqrt } from "../util/intMath.js";

export interface SlotCoord {
  slot: number;
  row: number;
  col: number;
}

export interface ArenaPoint {
  /** Logical integer coordinates on a 1000x1000 tactical arena (Team B at top, Team A at bottom). */
  x: number;
  y: number;
}

export interface BoardTopology {
  layout: BoardLayout;
  rows: number;
  cols: number;
  slots: readonly SlotCoord[];
  columns: readonly (readonly number[])[];
}

export const ARENA_WIDTH = 1000;
export const ARENA_HEIGHT = 1000;
/** Distance threshold for melee basic attacks (in logical 0..1000 arena units). */
export const MELEE_RANGE_UNITS = 155;
/** Splash radius for `alan` abilities (Fireball / Bomb Robot). */
export const SPLASH_RADIUS_UNITS = 290;
/** Melee movement speed per tick (at 20 ticks/s -> 240 units/sec, reaches center in ~0.8s). */
export const MOVE_SPEED_PER_TICK = 14;

const TOPOLOGY_1X4: BoardTopology = {
  layout: "1x4",
  rows: 4,
  cols: 1,
  slots: [
    { slot: 0, row: 0, col: 0 },
    { slot: 1, row: 1, col: 0 },
    { slot: 2, row: 2, col: 0 },
    { slot: 3, row: 3, col: 0 },
  ],
  columns: [[0, 1, 2, 3]],
};

const TOPOLOGY_2X2: BoardTopology = {
  layout: "2x2",
  rows: 2,
  cols: 2,
  slots: [
    { slot: 0, row: 0, col: 0 },
    { slot: 1, row: 0, col: 1 },
    { slot: 2, row: 1, col: 0 },
    { slot: 3, row: 1, col: 1 },
  ],
  columns: [
    [0, 2],
    [1, 3],
  ],
};

/**
 * Staggered Frontline (slots 0, 1) + Backline (slots 2, 3) logical starting coordinates
 * on the 1000x1000 arena. Mirrors symmetrically between Team A (bottom) and Team B (top).
 */
const STAGGERED_TEAM_A: readonly ArenaPoint[] = [
  { x: 330, y: 635 }, // Slot 0: Front-Left (ÖN)
  { x: 700, y: 665 }, // Slot 1: Front-Right (ÖN, slightly staggered)
  { x: 245, y: 845 }, // Slot 2: Back-Left (ARKA)
  { x: 755, y: 815 }, // Slot 3: Back-Right (ARKA, slightly staggered)
];

const STAGGERED_TEAM_B: readonly ArenaPoint[] = [
  { x: 670, y: 365 }, // Slot 0: Front
  { x: 300, y: 335 }, // Slot 1: Front
  { x: 755, y: 155 }, // Slot 2: Back
  { x: 245, y: 185 }, // Slot 3: Back
];

export function getInitialArenaPoint(team: TeamSide, slot: number): ArenaPoint {
  const list = team === "A" ? STAGGERED_TEAM_A : STAGGERED_TEAM_B;
  const pt = list[slot];
  if (!pt) return { x: 500, y: team === "A" ? 720 : 280 };
  return { x: pt.x, y: pt.y };
}

export function getTopology(layout: BoardLayout): BoardTopology {
  return layout === "1x4" ? TOPOLOGY_1X4 : TOPOLOGY_2X2;
}

export function getSlotCoord(layout: BoardLayout, slot: number): SlotCoord {
  const topo = getTopology(layout);
  const coord = topo.slots[slot];
  if (!coord) {
    throw new Error(`Invalid slot ${slot} for layout ${layout}`);
  }
  return coord;
}

/** Deterministic integer Euclidean distance between two logical arena points. */
export function pointDistance(a: ArenaPoint, b: ArenaPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return isqrt(dx * dx + dy * dy);
}

/** Converts a unit's discrete `menzil` (1..4) into logical arena attack reach. */
export function getReachUnits(menzil: number): number {
  if (menzil <= 1) return MELEE_RANGE_UNITS;
  if (menzil === 2) return 450;
  // Ranged / Mage / Support (menzil >= 3) can reach across the entire arena from any slot!
  return 1500;
}

export interface DistanceActor {
  row: number;
  isFlanking: boolean;
}

export function computeDistance(
  attacker: DistanceActor,
  defender: DistanceActor,
  attackerTeamMaxRow: number,
  defenderTeamMaxRow: number
): number {
  if (!attacker.isFlanking && !defender.isFlanking) {
    return attacker.row + defender.row + 1;
  }
  if (attacker.isFlanking && !defender.isFlanking) {
    return Math.max(0, defenderTeamMaxRow - defender.row) + 1;
  }
  if (!attacker.isFlanking && defender.isFlanking) {
    return Math.max(0, attackerTeamMaxRow - attacker.row) + 1;
  }
  return 1;
}

export function getAdjacentSlots(layout: BoardLayout, slot: number): number[] {
  const topo = getTopology(layout);
  const c = getSlotCoord(layout, slot);
  const result: number[] = [];
  for (const other of topo.slots) {
    if (other.slot === slot) continue;
    const manhattan = Math.abs(other.row - c.row) + Math.abs(other.col - c.col);
    if (manhattan === 1) {
      result.push(other.slot);
    }
  }
  return result;
}
