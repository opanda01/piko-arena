import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyClaim,
  applyRunToProgress,
  BOX_ODDS_BP,
  COSMETICS,
  createProgress,
  DAILY_GIFT_COINS,
  DeterministicRng,
  getClaimableRoadSteps,
  getCollectionLevel,
  getCollectionReward,
  getCosmetic,
  getHeroUnlockTrophies,
  getQuest,
  normalizeProgress,
  rollDay,
  TROPHY_ROAD,
  WELCOME_REWARDS,
  type BalanceConfig,
  type Claim,
  type ClaimContext,
  type PlayedRound,
  type ProgressState,
} from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(
  fs.readFileSync(path.resolve(here, "../../../data/balance.json"), "utf8")
) as BalanceConfig;

const DAY = "2027-01-10";
const rng = new DeterministicRng(5);
const ctx: ClaimContext = { ymd: DAY, coins: 0, themes: ["meadow"], random: (n) => rng.nextInt(n) };

const win: PlayedRound = { won: true, slots: [{ unitId: "okcu", star: 2 }, null, null, null] };
const loss: PlayedRound = { won: false, slots: [{ unitId: "sovalye", star: 1 }, null, null, null] };

function claim(state: ProgressState, c: Claim, context = ctx) {
  const res = applyClaim(state, c, context);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe("Player progress", () => {
  it("gives a new player four rewards and a hero within 75 trophies", () => {
    const early = TROPHY_ROAD.filter((s) => s.trophies <= 75);
    expect(early.length).toBeGreaterThanOrEqual(4);
    expect(early.some((s) => s.reward.kind === "hero")).toBe(true);
  });

  it("keeps the road ordered, unique and in line with hero unlocks", () => {
    const trophies = TROPHY_ROAD.map((s) => s.trophies);
    expect(trophies).toEqual([...new Set(trophies)].sort((a, b) => a - b));
    for (const { trophies: at, reward } of TROPHY_ROAD) {
      if (reward.kind === "hero") {
        expect(at).toBe(getHeroUnlockTrophies(reward.id, cfg.run.leagues));
      }
      if (reward.kind === "cosmetic") expect(getCosmetic(reward.id)).toBeDefined();
    }
    const onRoad = TROPHY_ROAD.filter((s) => s.reward.kind === "hero").length;
    expect(onRoad).toBe(cfg.units.length - cfg.run.leagues[0]!.unlockUnits.length);
  });

  it("never gives the same item twice across the gift, the road and collection levels", () => {
    const levels = Array.from({ length: 49 }, (_, i) => getCollectionReward(i + 1));
    const items = [...WELCOME_REWARDS, ...TROPHY_ROAD.map((s) => s.reward), ...levels].flatMap((r) =>
      r.kind === "coins" ? [] : [r.id]
    );
    expect(new Set(items).size).toBe(items.length);
  });

  it("pays a road step once, and only after it was reached", () => {
    let state = createProgress();
    expect(applyClaim(state, { type: "road", id: "t10" }, ctx)).toEqual({ ok: false, reason: "not_ready" });
    state = applyRunToProgress(state, [win], 40, DAY, cfg);
    expect(getClaimableRoadSteps(state).map((s) => s.id)).toEqual(["t10", "t25"]);
    const res = claim(state, { type: "road", id: "t10" });
    expect(res.coinsDelta).toBe(40);
    expect(applyClaim(res.state, { type: "road", id: "t10" }, ctx)).toEqual({ ok: false, reason: "already_claimed" });
    expect(applyRunToProgress(res.state, [loss], 20, DAY, cfg).bestTrophies).toBe(40);
  });

  it("raises mastery and the collection level by winning with a hero", () => {
    let state = createProgress();
    expect(getCollectionLevel(state)).toBe(1);
    expect(applyClaim(state, { type: "collection" }, ctx).ok).toBe(false);
    state = applyRunToProgress(state, [win, win, win, win, win, loss], 0, DAY, cfg);
    expect(state.mastery).toEqual({ okcu: 5 });
    expect(getCollectionLevel(state)).toBe(2);
    const res = claim(state, { type: "collection" });
    expect(res.coinsDelta).toBeGreaterThan(0);
    expect(applyClaim(res.state, { type: "collection" }, ctx).ok).toBe(false);
  });

  it("earns at most three boxes a day and keeps unopened ones", () => {
    let state = applyRunToProgress(createProgress(), [win, win, win, win, win], 0, DAY, cfg);
    expect(state.boxes).toBe(3);
    state = applyRunToProgress(state, [win], 0, DAY, cfg);
    expect(state.boxes).toBe(3);
    state = claim(state, { type: "box" }).state;
    state = applyRunToProgress(state, [win], 0, "2027-01-11", cfg);
    expect(state.boxes).toBe(3);
  });

  it("draws boxes at the odds shown to the player", () => {
    expect(Object.values(BOX_ODDS_BP).reduce((a, b) => a + b, 0)).toBe(10000);
    const state = { ...rollDay(createProgress(), DAY), boxes: 1 };
    const seen: Record<string, number> = {};
    const draws = 20000;
    for (let i = 0; i < draws; i++) {
      const { boxRarity } = claim(state, { type: "box" });
      seen[boxRarity!] = (seen[boxRarity!] ?? 0) + 1;
    }
    for (const [rarity, odds] of Object.entries(BOX_ODDS_BP)) {
      expect(Math.abs(seen[rarity]! / draws - odds / 10000)).toBeLessThan(0.015);
    }
  });

  it("offers three quests a day and carries finished ones into the next gift", () => {
    const state = rollDay(createProgress(), DAY);
    expect(state.daily.quests).toHaveLength(3);
    const first = state.daily.quests[0]!;
    const quest = getQuest(first.id)!;
    expect(applyClaim(state, { type: "quest", id: first.id }, ctx)).toEqual({ ok: false, reason: "not_ready" });
    const done: ProgressState = {
      ...state,
      daily: { ...state.daily, quests: [{ ...first, progress: quest.target }, ...state.daily.quests.slice(1)] },
    };
    expect(claim(done, { type: "quest", id: first.id }).coinsDelta).toBe(quest.coins);
    const nextDay = { ...ctx, ymd: "2027-01-11" };
    expect(claim(done, { type: "gift" }, nextDay).coinsDelta).toBe(DAILY_GIFT_COINS + quest.coins);
  });

  it("sells cosmetics only when they are affordable and new", () => {
    const state = createProgress();
    expect(applyClaim(state, { type: "buy", id: "emote_gg" }, ctx)).toEqual({ ok: false, reason: "insufficient_coins" });
    const rich = { ...ctx, coins: 500 };
    const res = claim(state, { type: "buy", id: "emote_gg" }, rich);
    expect(res.coinsDelta).toBe(-getCosmetic("emote_gg")!.costCoins);
    expect(applyClaim(res.state, { type: "buy", id: "emote_gg" }, rich).ok).toBe(false);
    const equipped = claim(res.state, { type: "equip", id: "emote_gg", slot: 2 }).state.equipped.emotes;
    expect(equipped).toEqual(["emote_wave", "emote_clap", "emote_gg", "emote_fire"]);
    expect(applyClaim(state, { type: "equip", id: "banner_moon" }, ctx).ok).toBe(false);
  });

  it("turns a duplicate into coins and survives damaged saves", () => {
    const owner = { ...createProgress(), bestTrophies: 30, owned: COSMETICS.map((c) => c.id) };
    expect(claim(owner, { type: "road", id: "t25" }).coinsDelta).toBe(75);
    for (const raw of [null, 3, {}, { daily: {} }]) {
      expect(claim(normalizeProgress(raw), { type: "welcome" }).coinsDelta).toBe(100);
    }
  });
});
