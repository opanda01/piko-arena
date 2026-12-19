import { describe, expect, it } from "vitest";
import { DeterministicRng } from "../src/index.js";

describe("DeterministicRng", () => {
  it("produces identical sequences for identical seeds", () => {
    const a = new DeterministicRng(424242);
    const b = new DeterministicRng(424242);
    const seqA = Array.from({ length: 50 }, () => a.nextUint32());
    const seqB = Array.from({ length: 50 }, () => b.nextUint32());
    expect(seqA).toEqual(seqB);
  });

  it("stays strictly inside nextInt bounds", () => {
    const rng = new DeterministicRng(999);
    for (let i = 0; i < 500; i++) {
      const v = rng.nextInt(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});
