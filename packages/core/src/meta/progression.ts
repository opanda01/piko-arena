import type { BalanceConfig, SlotUnit, UnitRole } from "../data/types.js";
import {
  ARENA_THEMES,
  COSMETICS,
  getCosmetic,
  type ArenaThemeId,
  type CosmeticKind,
  type Rarity,
} from "./cosmetics.js";
import { TROPHY_ROAD } from "./trophyRoad.js";

/**
 * Everything a player collects outside a battle, as pure functions over one plain object.
 * The server runs this file to decide rewards; the client runs it only for previews.
 */

export type Reward =
  | { kind: "coins"; amount: number }
  | { kind: "cosmetic"; id: string }
  | { kind: "theme"; id: ArenaThemeId }
  | { kind: "hero"; id: string };

export interface QuestProgress {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface ProgressState {
  bestTrophies: number;
  roadClaimed: string[];
  owned: string[];
  equipped: { emotes: string[]; banner: string; victory: string };
  /** Battles won per hero. */
  mastery: Record<string, number>;
  /** Highest collection level whose reward was collected. */
  collectionClaimed: number;
  welcomeClaimed: boolean;
  /** Unopened Piko Boxes; they stay until the player opens them. */
  boxes: number;
  daily: {
    ymd: string;
    wins: number;
    quests: QuestProgress[];
    /** Today's free gift, including quest coins left uncollected on earlier days. */
    giftCoins: number;
    giftClaimed: boolean;
  };
}

const STARTERS = COSMETICS.filter((c) => c.costCoins === 0).map((c) => c.id);
const EMOTE_SLOTS = 4;
export const DAILY_GIFT_COINS = 25;

export function createProgress(): ProgressState {
  return {
    bestTrophies: 0,
    roadClaimed: [],
    owned: [...STARTERS],
    equipped: {
      emotes: STARTERS.filter((id) => id.startsWith("emote_")),
      banner: "banner_star",
      victory: "victory_confetti",
    },
    mastery: {},
    collectionClaimed: 1,
    welcomeClaimed: false,
    boxes: 0,
    daily: { ymd: "", wins: 0, quests: [], giftCoins: DAILY_GIFT_COINS, giftClaimed: false },
  };
}

/** Accepts whatever was stored earlier; missing fields fall back to a new player's values. */
export function normalizeProgress(raw: unknown): ProgressState {
  const base = createProgress();
  if (typeof raw !== "object" || raw === null) return base;
  const saved = raw as Partial<ProgressState>;
  return {
    ...base,
    ...saved,
    owned: [...new Set([...STARTERS, ...(saved.owned ?? [])])],
    equipped: { ...base.equipped, ...saved.equipped },
    mastery: { ...saved.mastery },
    daily: { ...base.daily, ...saved.daily },
  };
}

// --- Hero mastery and collection level -------------------------------------------------------

export type MasteryTier = 0 | 1 | 2 | 3 | 4;

/** Battles to win with a hero for the bronze, silver, gold and animated frame. */
export const MASTERY_WINS: readonly number[] = [5, 20, 60, 150];

export function getMastery(wins: number): { tier: MasteryTier; next: number | null } {
  const tier = MASTERY_WINS.filter((need) => wins >= need).length as MasteryTier;
  return { tier, next: MASTERY_WINS[tier] ?? null };
}

/** Starts at 1; every mastery frame earned on any hero adds one. */
export function getCollectionLevel(state: ProgressState): number {
  return Object.values(state.mastery).reduce<number>((sum, wins) => sum + getMastery(wins).tier, 1);
}

const COLLECTION_COSMETICS: Readonly<Record<number, string>> = {
  5: "emote_heart",
  10: "emote_cry",
  20: "banner_flame",
  30: "emote_crown",
};

export function getCollectionReward(level: number): Reward {
  const id = COLLECTION_COSMETICS[level];
  return id ? { kind: "cosmetic", id } : { kind: "coins", amount: 30 };
}

// --- Daily quests ----------------------------------------------------------------------------

export interface PlayedRound {
  won: boolean;
  slots: readonly (SlotUnit | null)[];
}

export interface QuestDef {
  id: string;
  target: number;
  coins: number;
  /** How much one finished run adds. */
  count: (rounds: readonly PlayedRound[], cfg: BalanceConfig) => number;
}

const wonWith = (rounds: readonly PlayedRound[], test: (unit: SlotUnit) => boolean) =>
  rounds.filter((r) => r.won && r.slots.some((u) => u !== null && test(u))).length;

const roleQuest = (role: UnitRole): QuestDef => ({
  id: `role_${role}`,
  target: 5,
  coins: 30,
  count: (rounds, cfg) =>
    wonWith(rounds, (u) => cfg.units.find((d) => d.id === u.unitId)?.rol === role),
});

/** One quest is drawn from each row, so a day always mixes easy, varied and harder goals. */
const QUEST_ROWS: readonly (readonly QuestDef[])[] = [
  [
    { id: "win_battles", target: 6, coins: 20, count: (r) => r.filter((x) => x.won).length },
    { id: "finish_runs", target: 2, coins: 20, count: () => 1 },
  ],
  [
    roleQuest("Tank"),
    roleQuest("Menzilli"),
    roleQuest("Buyucu"),
    roleQuest("Destek"),
    roleQuest("Suikastci"),
  ],
  [
    { id: "win_star2", target: 6, coins: 45, count: (r) => wonWith(r, (u) => u.star >= 2) },
    { id: "win_star3", target: 1, coins: 45, count: (r) => wonWith(r, (u) => u.star === 3) },
    { id: "run_wins_5", target: 1, coins: 45, count: (r) => (r.filter((x) => x.won).length >= 5 ? 1 : 0) },
  ],
];

export function getQuest(id: string): QuestDef | undefined {
  return QUEST_ROWS.flat().find((q) => q.id === id);
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  }
  return hash;
}

/**
 * Starts a fresh day when the date changed. Nothing is lost: there is no streak, unopened boxes
 * stay, and finished quests or gifts left uncollected are added to the new day's gift.
 */
export function rollDay(state: ProgressState, ymd: string): ProgressState {
  if (state.daily.ymd === ymd) return state;
  const quests = QUEST_ROWS.map((row, i) => {
    const quest = row[hashText(`${ymd}:${i}`) % row.length]!;
    return { id: quest.id, progress: 0, claimed: false };
  });
  const unclaimed = state.daily.quests.reduce((sum, q) => {
    const quest = getQuest(q.id);
    return quest && !q.claimed && q.progress >= quest.target ? sum + quest.coins : sum;
  }, 0);
  return {
    ...state,
    daily: { ymd, wins: 0, quests, giftCoins: DAILY_GIFT_COINS + unclaimed, giftClaimed: false },
  };
}

/** Adds a finished run: best trophies, hero mastery, quests and the day's win boxes. */
export function applyRunToProgress(
  state: ProgressState,
  rounds: readonly PlayedRound[],
  trophiesAfter: number,
  ymd: string,
  cfg: BalanceConfig
): ProgressState {
  const today = rollDay(state, ymd);
  const won = rounds.filter((r) => r.won);
  const wins = today.daily.wins + won.length;

  const mastery = { ...today.mastery };
  for (const round of won) {
    for (const id of new Set(round.slots.flatMap((u) => (u ? [u.unitId] : [])))) {
      mastery[id] = (mastery[id] ?? 0) + 1;
    }
  }

  return {
    ...today,
    bestTrophies: Math.max(today.bestTrophies, trophiesAfter),
    mastery,
    boxes: today.boxes + boxesEarned(wins) - boxesEarned(today.daily.wins),
    daily: {
      ...today.daily,
      wins,
      quests: today.daily.quests.map((q) => {
        const quest = getQuest(q.id);
        return quest
          ? { ...q, progress: Math.min(quest.target, q.progress + quest.count(rounds, cfg)) }
          : q;
      }),
    },
  };
}

// --- Piko Box --------------------------------------------------------------------------------

/** The first three battle wins of a day each hold one box. Boxes are earned, never sold. */
export const DAILY_BOXES = 3;

/** Shown to the player as is, in basis points. */
export const BOX_ODDS_BP: Readonly<Record<Rarity, number>> = {
  common: 6000,
  rare: 2800,
  epic: 1000,
  legendary: 200,
};

export const BOX_COINS: Readonly<Record<Rarity, number>> = {
  common: 15,
  rare: 35,
  epic: 100,
  legendary: 250,
};

const boxesEarned = (dailyWins: number) => Math.min(DAILY_BOXES, dailyWins);

/** `random` returns an integer in [0, max). Epic and better hold a new item while any is left. */
function openBox(state: ProgressState, random: (max: number) => number) {
  let roll = random(10000);
  let rarity: Rarity = "common";
  for (const [name, odds] of Object.entries(BOX_ODDS_BP) as [Rarity, number][]) {
    rarity = name;
    if (roll < odds) break;
    roll -= odds;
  }
  const missing = COSMETICS.filter((c) => c.rarity === rarity && !state.owned.includes(c.id));
  const holdsItem = (rarity === "epic" || rarity === "legendary") && missing.length > 0;
  const reward: Reward = holdsItem
    ? { kind: "cosmetic", id: missing[random(missing.length)]!.id }
    : { kind: "coins", amount: BOX_COINS[rarity] };
  return { rarity, reward };
}

// --- Claims ----------------------------------------------------------------------------------

export type Claim =
  | { type: "welcome" }
  | { type: "road"; id: string }
  | { type: "collection" }
  | { type: "quest"; id: string }
  | { type: "box" }
  | { type: "gift" }
  | { type: "buy"; id: string }
  | { type: "equip"; id: string; slot?: number };

export interface ClaimContext {
  ymd: string;
  coins: number;
  themes: readonly string[];
  random: (max: number) => number;
}

export type ClaimOutcome =
  | {
      ok: true;
      state: ProgressState;
      rewards: Reward[];
      coinsDelta: number;
      newThemes: ArenaThemeId[];
      boxRarity?: Rarity;
    }
  | { ok: false; reason: "not_ready" | "already_claimed" | "unknown" | "insufficient_coins" };

export const WELCOME_REWARDS: readonly Reward[] = [
  { kind: "coins", amount: 100 },
  { kind: "cosmetic", id: "emote_wow" },
];

/** An item the player already owns turns into half its price in coins. */
function settle(state: ProgressState, themes: readonly string[], reward: Reward): Reward {
  if (reward.kind === "cosmetic" && state.owned.includes(reward.id)) {
    return { kind: "coins", amount: Math.floor((getCosmetic(reward.id)?.costCoins ?? 0) / 2) };
  }
  if (reward.kind === "theme" && themes.includes(reward.id)) {
    const cost = ARENA_THEMES.find((t) => t.id === reward.id)?.costCoins ?? 0;
    return { kind: "coins", amount: Math.floor(cost / 2) };
  }
  return reward;
}

function grant(
  state: ProgressState,
  ctx: ClaimContext,
  offered: readonly Reward[],
  boxRarity?: Rarity
): ClaimOutcome {
  const rewards = offered.map((r) => settle(state, ctx.themes, r));
  return {
    ok: true,
    state: {
      ...state,
      owned: [...state.owned, ...rewards.flatMap((r) => (r.kind === "cosmetic" ? [r.id] : []))],
    },
    rewards,
    coinsDelta: rewards.reduce((sum, r) => sum + (r.kind === "coins" ? r.amount : 0), 0),
    newThemes: rewards.flatMap((r) => (r.kind === "theme" ? [r.id] : [])),
    boxRarity,
  };
}

function equip(state: ProgressState, id: string, slot: number): ProgressState {
  const kind: CosmeticKind = getCosmetic(id)!.kind;
  if (kind !== "emote") return { ...state, equipped: { ...state.equipped, [kind]: id } };
  const emotes = [...state.equipped.emotes];
  const current = emotes.indexOf(id);
  const target = Math.max(0, Math.min(EMOTE_SLOTS - 1, Math.trunc(slot) || 0));
  if (current >= 0) emotes[current] = emotes[target]!;
  emotes[target] = id;
  return { ...state, equipped: { ...state.equipped, emotes } };
}

/** Decides one claim. Never mutates `saved`, so a failed save can simply be retried. */
export function applyClaim(saved: ProgressState, claim: Claim, ctx: ClaimContext): ClaimOutcome {
  const state = rollDay(saved, ctx.ymd);

  switch (claim.type) {
    case "welcome":
      if (state.welcomeClaimed) return { ok: false, reason: "already_claimed" };
      return grant({ ...state, welcomeClaimed: true }, ctx, WELCOME_REWARDS);

    case "road": {
      const step = TROPHY_ROAD.find((s) => s.id === claim.id);
      if (!step) return { ok: false, reason: "unknown" };
      if (state.roadClaimed.includes(step.id)) return { ok: false, reason: "already_claimed" };
      if (state.bestTrophies < step.trophies) return { ok: false, reason: "not_ready" };
      return grant({ ...state, roadClaimed: [...state.roadClaimed, step.id] }, ctx, [step.reward]);
    }

    case "collection": {
      const level = state.collectionClaimed + 1;
      if (level > getCollectionLevel(state)) return { ok: false, reason: "not_ready" };
      return grant({ ...state, collectionClaimed: level }, ctx, [getCollectionReward(level)]);
    }

    case "quest": {
      const entry = state.daily.quests.find((q) => q.id === claim.id);
      const quest = getQuest(claim.id);
      if (!entry || !quest) return { ok: false, reason: "unknown" };
      if (entry.claimed) return { ok: false, reason: "already_claimed" };
      if (entry.progress < quest.target) return { ok: false, reason: "not_ready" };
      const quests = state.daily.quests.map((q) => (q === entry ? { ...q, claimed: true } : q));
      return grant({ ...state, daily: { ...state.daily, quests } }, ctx, [
        { kind: "coins", amount: quest.coins },
      ]);
    }

    case "box": {
      if (state.boxes <= 0) return { ok: false, reason: "not_ready" };
      const { rarity, reward } = openBox(state, ctx.random);
      return grant({ ...state, boxes: state.boxes - 1 }, ctx, [reward], rarity);
    }

    case "gift":
      if (state.daily.giftClaimed) return { ok: false, reason: "already_claimed" };
      return grant({ ...state, daily: { ...state.daily, giftClaimed: true } }, ctx, [
        { kind: "coins", amount: state.daily.giftCoins },
      ]);

    case "buy": {
      const item = getCosmetic(claim.id);
      if (!item) return { ok: false, reason: "unknown" };
      if (state.owned.includes(item.id)) return { ok: false, reason: "already_claimed" };
      if (ctx.coins < item.costCoins) return { ok: false, reason: "insufficient_coins" };
      const bought = grant(state, ctx, [{ kind: "cosmetic", id: item.id }]);
      return bought.ok ? { ...bought, coinsDelta: -item.costCoins } : bought;
    }

    case "equip":
      if (!getCosmetic(claim.id) || !state.owned.includes(claim.id)) {
        return { ok: false, reason: "unknown" };
      }
      return grant(equip(state, claim.id, claim.slot ?? 0), ctx, []);

    default:
      return { ok: false, reason: "unknown" };
  }
}

/** Reached but uncollected road steps, lowest first. */
export function getClaimableRoadSteps(state: ProgressState) {
  return TROPHY_ROAD.filter(
    (s) => s.trophies <= state.bestTrophies && !state.roadClaimed.includes(s.id)
  );
}

export function getNextRoadStep(state: ProgressState) {
  return TROPHY_ROAD.find((s) => s.trophies > state.bestTrophies) ?? null;
}
