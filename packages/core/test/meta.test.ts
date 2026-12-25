import { describe, expect, it } from "vitest";
import {
  ARENA_THEMES,
  computeChestReward,
  generateSafeNickname,
  getDailyChallengeSeed,
  NICKNAME_WORDS,
} from "../src/index.js";

describe("Phase 3 Meta: Safe Nicknames, Daily Challenge, Cosmetics & Chests", () => {
  it("generates deterministic child-safe TR and EN nicknames", () => {
    for (const locale of ["tr", "en"] as const) {
      const { adjectives, animals } = NICKNAME_WORDS[locale];
      const known = new RegExp(`^(${adjectives.join("|")})(${animals.join("|")})[1-9][0-9]$`);
      for (let seed = 1; seed <= 200; seed++) {
        const name = generateSafeNickname(seed, locale);
        expect(name).toMatch(known);
        expect(generateSafeNickname(seed, locale)).toBe(name);
      }
    }
  });

  it("derives identical daily challenge seeds for the same date and distinct seeds across dates", () => {
    const d1 = getDailyChallengeSeed("2026-12-19");
    const d1Again = getDailyChallengeSeed("2026-12-19");
    const d2 = getDailyChallengeSeed("2026-12-20");
    expect(d1).toBe(d1Again);
    expect(d1).not.toBe(d2);
    expect(d1).toBeGreaterThan(0);
  });

  it("awards scaling cosmetic-only chest tiers by wins", () => {
    expect(computeChestReward(0).tier).toBe("bronze");
    expect(computeChestReward(4).tier).toBe("silver");
    expect(computeChestReward(7).tier).toBe("gold");
    expect(computeChestReward(7).coins).toBeGreaterThan(computeChestReward(4).coins);
    expect(ARENA_THEMES).toHaveLength(6);
  });
});
