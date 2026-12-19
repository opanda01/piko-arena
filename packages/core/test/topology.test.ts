import { describe, expect, it } from "vitest";
import { computeDistance, getAdjacentSlots, getSlotCoord, getTopology } from "../src/index.js";

describe("Board topology", () => {
  it("maps 1x4 slots to rows 0..3 in a single column", () => {
    const topo = getTopology("1x4");
    expect(topo.columns).toEqual([[0, 1, 2, 3]]);
    expect(getSlotCoord("1x4", 0)).toEqual({ slot: 0, row: 0, col: 0 });
    expect(getSlotCoord("1x4", 3)).toEqual({ slot: 3, row: 3, col: 0 });
  });

  it("maps 2x2 slots to 2 front + 2 back across 2 columns", () => {
    const topo = getTopology("2x2");
    expect(topo.columns).toEqual([
      [0, 2],
      [1, 3],
    ]);
    expect(getSlotCoord("2x2", 1)).toEqual({ slot: 1, row: 0, col: 1 });
    expect(getSlotCoord("2x2", 2)).toEqual({ slot: 2, row: 1, col: 0 });
  });

  it("computes symmetric distance for normal and flanking actors", () => {
    // Normal: rowA + rowB + 1
    expect(
      computeDistance({ row: 0, isFlanking: false }, { row: 0, isFlanking: false }, 3, 3)
    ).toBe(1);
    expect(
      computeDistance({ row: 2, isFlanking: false }, { row: 0, isFlanking: false }, 3, 3)
    ).toBe(3);

    // Flanker behind defender team (maxRow = 3): distance 1 to row 3, distance 4 to row 0
    expect(
      computeDistance({ row: 0, isFlanking: true }, { row: 3, isFlanking: false }, 3, 3)
    ).toBe(1);
    expect(
      computeDistance({ row: 0, isFlanking: true }, { row: 0, isFlanking: false }, 3, 3)
    ).toBe(4);
    // Symmetric from defender's perspective
    expect(
      computeDistance({ row: 3, isFlanking: false }, { row: 0, isFlanking: true }, 3, 3)
    ).toBe(1);
  });

  it("returns adjacent slots properly for splash", () => {
    expect(getAdjacentSlots("1x4", 0)).toEqual([1]);
    expect(getAdjacentSlots("1x4", 1)).toEqual([0, 2]);
    expect(getAdjacentSlots("2x2", 0)).toEqual([1, 2]);
  });
});
