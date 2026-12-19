/**
 * Pure deterministic PRNG (Mulberry32) using 32-bit integer arithmetic only.
 * Zero dependency on Math.random or engine-specific floating point behavior.
 */
export class DeterministicRng {
  private state: number;

  constructor(seed: number) {
    // Normalize seed to unsigned 32-bit integer; avoid degenerate zero if needed
    this.state = (seed >>> 0) || 0x6d2b79f5;
  }

  /** Returns next unsigned 32-bit integer in [0, 0xFFFFFFFF]. */
  nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Returns deterministic integer in [0, maxExclusive - 1]. */
  nextInt(maxExclusive: number): number {
    if (maxExclusive <= 0) {
      throw new Error(`nextInt requires maxExclusive > 0, got ${maxExclusive}`);
    }
    if (maxExclusive === 1) return 0;
    // Rejection sampling to avoid modulo bias
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let r = this.nextUint32();
    while (r >= limit) {
      r = this.nextUint32();
    }
    return r % maxExclusive;
  }

  /** Returns deterministic integer in [minInclusive, maxInclusive]. */
  nextRange(minInclusive: number, maxInclusive: number): number {
    if (maxInclusive < minInclusive) {
      throw new Error(`Invalid range [${minInclusive}, ${maxInclusive}]`);
    }
    return minInclusive + this.nextInt(maxInclusive - minInclusive + 1);
  }

  /** Picks one deterministic element from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error("Cannot pick from empty array");
    }
    return items[this.nextInt(items.length)]!;
  }

  /** Derives an independent child seed deterministically. */
  deriveSeed(salt: number): number {
    const mixed = Math.imul(this.nextUint32() ^ (salt >>> 0), 0x9e3779b1) >>> 0;
    return mixed || 1;
  }
}
