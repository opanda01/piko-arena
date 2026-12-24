import type { LeagueDef } from "../data/types.js";
import type { Reward } from "./progression.js";

/** Heroes that join later than their league gate, so each one arrives as its own event. */
const HERO_UNLOCK_TROPHIES: Readonly<Record<string, number>> = {
  buz_buyucusu: 50,
  davulcu: 450,
  zehirli_kurbaga: 1000,
  kalkanli_baykus: 1800,
};

export interface RoadStep {
  id: string;
  trophies: number;
  reward: Reward;
}

const coins = (amount: number): Reward => ({ kind: "coins", amount });
const cosmetic = (id: string): Reward => ({ kind: "cosmetic", id });
const hero = (id: string): Reward => ({ kind: "hero", id });

/**
 * Dense at the start (four rewards and a hero within the first couple of runs), then one reward
 * every 25 to 50 trophies, slowing to 100 near the top.
 */
const ROAD: ReadonlyArray<readonly [trophies: number, reward: Reward]> = [
  [10, coins(40)],
  [25, cosmetic("emote_gg")],
  [50, hero("buz_buyucusu")],
  [75, coins(60)],
  [100, cosmetic("banner_leaf")],
  [130, coins(80)],
  [165, cosmetic("emote_think")],
  [200, coins(100)],
  [250, cosmetic("victory_stars")],
  [300, hero("tas_golem")],
  [340, coins(100)],
  [380, cosmetic("banner_bolt")],
  [420, coins(120)],
  [450, hero("davulcu")],
  [500, cosmetic("emote_sleep")],
  [550, coins(120)],
  [600, { kind: "theme", id: "autumn" }],
  [650, coins(140)],
  [700, cosmetic("emote_heart")],
  [750, coins(140)],
  [800, hero("bomba_robot")],
  [850, coins(160)],
  [900, cosmetic("banner_moon")],
  [950, coins(160)],
  [1000, hero("zehirli_kurbaga")],
  [1050, coins(180)],
  [1100, cosmetic("victory_petals")],
  [1200, { kind: "theme", id: "volcano" }],
  [1300, coins(200)],
  [1400, cosmetic("emote_angry")],
  [1500, hero("keskin_nisanci")],
  [1600, coins(250)],
  [1700, cosmetic("banner_crown")],
  [1800, hero("kalkanli_baykus")],
  [1900, coins(300)],
  [2000, cosmetic("victory_fireworks")],
];

export const TROPHY_ROAD: readonly RoadStep[] = ROAD.map(([trophies, reward]) => ({
  id: `t${trophies}`,
  trophies,
  reward,
}));

export function getHeroUnlockTrophies(unitId: string, leagues: readonly LeagueDef[]): number {
  return (
    HERO_UNLOCK_TROPHIES[unitId] ??
    leagues.find((l) => l.unlockUnits.includes(unitId))?.minTrophies ??
    0
  );
}

/** Pass the best trophy count ever reached: a hero is never taken away after a losing streak. */
export function getUnlockedUnitIds(bestTrophies: number, leagues: readonly LeagueDef[]): string[] {
  return leagues
    .flatMap((l) => l.unlockUnits)
    .filter((id) => bestTrophies >= getHeroUnlockTrophies(id, leagues));
}
