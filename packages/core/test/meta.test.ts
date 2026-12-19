import { describe, expect, it } from "vitest";
import {
  ARENA_THEMES,
  BATTLE_EMOTES,
  computeChestReward,
  generateSafeNickname,
  getDailyChallengeSeed,
} from "../src/index.js";

describe("Phase 3 Meta: Safe Nicknames, Daily Challenge, Cosmetics & Chests", () => {
  it("generates deterministic child-safe TR and EN nicknames", () => {
    const tr1 = generateSafeNickname(12345, "tr");
    const tr2 = generateSafeNickname(12345, "tr");
    const en1 = generateSafeNickname(12345, "en");
    expect(tr1).toBe(tr2);
    expect(tr1).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{2}$/);
    expect(en1).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{2}$/);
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
    expect(ARENA_THEMES).toHaveLength(3);
    expect(BATTLE_EMOTES).toHaveLength(4);
  });
});
