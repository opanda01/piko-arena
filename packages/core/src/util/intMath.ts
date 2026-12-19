/** Basis points denominator: 10000 = 100.00%. */
export const BP_BASE = 10000;

/** Integer multiplication by basis points, floored deterministically. */
export function mulBp(value: number, bp: number): number {
  return Math.floor((value * bp) / BP_BASE);
}

/** Integer ratio in basis points: floor((part * 10000) / total). */
export function ratioBp(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.floor((part * BP_BASE) / total);
}

/** Clamp integer between min and max. */
export function clampInt(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return Math.trunc(value);
}

/** Integer square root (floor(sqrt(n))) using pure deterministic integer Newton's method. */
export function isqrt(n: number): number {
  if (n <= 0) return 0;
  let x = Math.trunc(n);
  let y = Math.floor((x + 1) / 2);
  while (y < x) {
    x = y;
    y = Math.floor((x + Math.floor(n / x)) / 2);
  }
  return x;
}

/** Deterministic 32-bit FNV-1a hash returned as 8-char lowercase hex string. */
export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
