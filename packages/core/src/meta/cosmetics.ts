export type ArenaThemeId = "meadow" | "autumn" | "frost" | "volcano" | "sakura" | "galaxy";

export interface ArenaThemeDef {
  id: ArenaThemeId;
  nameKey: string;
  costCoins: number;
  previewColor: number;
}

export interface EmoteDef {
  id: string;
  emoji: string;
  textKey: string;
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

/** Predefined child-safe battle emotes (zero free chat). */
export const BATTLE_EMOTES: readonly EmoteDef[] = [
  { id: "wave", emoji: "👋", textKey: "emote.wave" },
  { id: "clap", emoji: "👏", textKey: "emote.clap" },
  { id: "smile", emoji: "😄", textKey: "emote.smile" },
  { id: "fire", emoji: "🔥", textKey: "emote.fire" },
];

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
