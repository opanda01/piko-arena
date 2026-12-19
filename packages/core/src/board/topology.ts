import type { BoardLayout } from "../data/types.js";

export interface SlotCoord {
  slot: number;
  row: number;
  col: number;
}

export interface BoardTopology {
  layout: BoardLayout;
  rows: number;
  cols: number;
  slots: readonly SlotCoord[];
  /** Columns listed front-to-back (row 0 -> maxRow) for unified shift-forward logic. */
  columns: readonly (readonly number[])[];
}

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

export interface DistanceActor {
  row: number;
  isFlanking: boolean;
}

/**
 * Symmetric distance formula across both 1x4 and 2x2:
 * - Normal vs Normal: a.row + b.row + 1
 * - Flanking vs Normal (standing behind defender team's maxAliveRow): (normalTeamMaxRow - normal.row) + 1
 * - Flanking vs Flanking: 1
 */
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

/** Returns neighbor slot indices adjacent to a given slot on the same board (for splash/aura). */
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
