export type UnitRole = "Tank" | "Menzilli" | "Buyucu" | "Destek" | "Suikastci";

export type BoardLayout = "1x4" | "2x2";

export type AbilityTrigger =
  | "savas_basi"
  | "her_n_vurus"
  | "oldugunde"
  | "can_esik_alti"
  | "her_n_tick";

export type TargetRule =
  | "kendi"
  | "en_yakin_dusman"
  | "en_dusuk_can_dost"
  | "en_dusuk_can_dusman"
  | "en_arka_dusman"
  | "tum_takim"
  | "onundeki_dost"
  | "alan";

export type EffectType =
  | "hasar"
  | "kalkan"
  | "iyilestir"
  | "yavaslat"
  | "zehir"
  | "saldiri_hizi"
  | "zipla"
  | "bolun";

export interface AbilityDef {
  tetik: AbilityTrigger;
  /** For her_n_vurus (every N hits), her_n_tick (every N ticks), or can_esik_alti (HP% in bp, e.g. 3000 = 30%). */
  tetikParam: number;
  hedef: TargetRule;
  etki: EffectType;
  deger: number;
  sureTick: number;
}

export interface UnitDef {
  id: string;
  adAnahtari: string;
  rol: UnitRole;
  maliyet: number;
  tier: number;
  minLeague: string;
  can: number;
  hasar: number;
  saldiriAraligiTick: number;
  menzil: number;
  hedef: TargetRule;
  yetenek: AbilityDef;
}

export interface LeagueDef {
  id: string;
  nameKey: string;
  minTrophies: number;
  unlockUnits: string[];
}

export interface EconomyConfig {
  incomePerRound: number;
  rerollCost: number;
  sellRefund: number;
  shopSize: number;
  tiers: {
    enabled: boolean;
    /** Optional round -> tier weights (basis points) for Phase 2+. */
    roundTierWeightsBp?: Record<string, number[]>;
  };
}

export interface MergeConfig {
  /** Number of identical copies required to upgrade a star (2 or 3). */
  copiesPerStar: 2 | 3;
  maxStar: 3;
  /** Stat multipliers in basis points: index 0 = 1★ (10000), index 1 = 2★ (18000), index 2 = 3★ (32000). */
  starMultBp: [number, number, number];
}

export interface BattleRulesConfig {
  ticksPerSecond: number;
  maxTicks: number;
  /** Draw threshold in basis points (500 = 5% remaining HP% difference). */
  drawThresholdBp: number;
}

export interface RunRulesConfig {
  startingLives: number;
  targetWins: number;
  /** Trophy delta indexed by wins [0..targetWins]. */
  trophyDeltaByWins: number[];
  leagues: LeagueDef[];
}

export interface BoardConfig {
  layout: BoardLayout;
  boardSize: 4;
  benchSize: number;
}

export interface BalanceConfig {
  version: number;
  battle: BattleRulesConfig;
  board: BoardConfig;
  economy: EconomyConfig;
  merge: MergeConfig;
  run: RunRulesConfig;
  units: UnitDef[];
}

export type StarLevel = 1 | 2 | 3;

export interface SlotUnit {
  unitId: string;
  star: StarLevel;
}

export interface Lineup {
  /** Exactly 4 entries; null means empty slot. */
  slots: (SlotUnit | null)[];
  nickname?: string;
}

export type TeamSide = "A" | "B";

export interface BotLineupEntry {
  id: string;
  round: number;
  trophies: number;
  nickname: string;
  slots: (SlotUnit | null)[];
}
