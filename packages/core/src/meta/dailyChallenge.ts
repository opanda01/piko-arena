import { fnv1aHex } from "../util/intMath.js";

/**
 * Produces a deterministic 32-bit seed for a given YYYY-MM-DD calendar date.
 * Every player worldwide gets the exact same shop offers & opponent sequence on that day!
 */
export function getDailyChallengeSeed(isoDateYmd: string): number {
  const hex = fnv1aHex(`piko-arena-daily::${isoDateYmd}`);
  return (Number.parseInt(hex, 16) >>> 0) || 1;
}
