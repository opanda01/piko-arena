export type ArenaThemeId = "meadow" | "autumn" | "frost" | "volcano" | "sakura" | "galaxy";

export interface ArenaThemeDef {
  id: ArenaThemeId;
  nameKey: string;
  costCoins: number;
  previewColor: number;
}

export type CosmeticKind = "emote" | "banner" | "victory";
export type Rarity = "common" | "rare" | "epic" | "legendary";

/** Everything here is looks only; nothing changes a battle. */
export interface CosmeticDef {
  id: string;
  kind: CosmeticKind;
  nameKey: string;
  rarity: Rarity;
  /** 0 marks starter items every player owns. */
  costCoins: number;
}

export interface ChestReward {
  tier: "bronze" | "silver" | "gold";
  nameKey: string;
  coins: number;
}

/** Cosmetic-only arena themes (ZERO gameplay stats / P2W). */
export const ARENA_THEMES: readonly ArenaThemeDef[] = [
  { id: "meadow", nameKey: "theme.meadow", costCoins: 0, previewColor: 0x83c847 },
  { id: "autumn", nameKey: "theme.autumn", costCoins: 180, previewColor: 0xd97706 },
  { id: "frost", nameKey: "theme.frost", costCoins: 360, previewColor: 0x38bdf8 },
  { id: "volcano", nameKey: "theme.volcano", costCoins: 450, previewColor: 0xef4444 },
  { id: "sakura", nameKey: "theme.sakura", costCoins: 520, previewColor: 0xf472b6 },
  { id: "galaxy", nameKey: "theme.galaxy", costCoins: 680, previewColor: 0x8b5cf6 },
];

function defineCosmetics(
  kind: CosmeticKind,
  rows: ReadonlyArray<readonly [id: string, rarity: Rarity, costCoins: number]>
): readonly CosmeticDef[] {
  return rows.map(([id, rarity, costCoins]) => ({
    id: `${kind}_${id}`,
    kind,
    nameKey: `${kind}.${id}`,
    rarity,
    costCoins,
  }));
}

/** Preset battle emotes: there is no free chat, which keeps the game safe for children. */
export const EMOTES = defineCosmetics("emote", [
  ["wave", "common", 0],
  ["clap", "common", 0],
  ["smile", "common", 0],
  ["fire", "common", 0],
  ["gg", "rare", 150],
  ["wow", "rare", 150],
  ["think", "rare", 150],
  ["heart", "rare", 180],
  ["sleep", "epic", 260],
  ["cry", "epic", 260],
  ["angry", "epic", 260],
  ["crown", "legendary", 420],
]);

/** Flags that fly on the player's half of the arena. */
export const BANNERS = defineCosmetics("banner", [
  ["star", "common", 0],
  ["leaf", "rare", 200],
  ["bolt", "rare", 200],
  ["moon", "epic", 320],
  ["flame", "epic", 320],
  ["crown", "legendary", 480],
]);

/** Celebration played over the arena after a win. */
export const VICTORY_EFFECTS = defineCosmetics("victory", [
  ["confetti", "common", 0],
  ["stars", "rare", 260],
  ["petals", "epic", 380],
  ["fireworks", "legendary", 560],
]);

export const COSMETICS: readonly CosmeticDef[] = [...EMOTES, ...BANNERS, ...VICTORY_EFFECTS];

export function getCosmetic(id: string): CosmeticDef | undefined {
  return COSMETICS.find((c) => c.id === id);
}

/** Computes fair, cosmetic-only chest coin reward at the end of an Arena Run. */
export function computeChestReward(wins: number): ChestReward {
  if (wins >= 7) {
    return { tier: "gold", nameKey: "chest.gold", coins: 160 };
  }
  if (wins >= 4) {
    return { tier: "silver", nameKey: "chest.silver", coins: 85 + (wins - 4) * 15 };
  }
  return { tier: "bronze", nameKey: "chest.bronze", coins: 35 + Math.max(0, wins) * 12 };
}
