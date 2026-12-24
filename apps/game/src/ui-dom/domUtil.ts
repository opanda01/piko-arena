import type { ChestReward, Rarity } from "@piko-arena/core";

export function esc(value: string | number): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function unitAssetUrl(unitId: string): string {
  return `assets/units/${encodeURIComponent(unitId)}.png`;
}

export function emoteUrl(id: string): string {
  return `assets/emotes/${encodeURIComponent(id)}.webp`;
}

export function boxUrl(rarity: Rarity, open = false): string {
  return `assets/boxes/${rarity}${open ? "_open" : ""}.webp`;
}

export function chestUrl(tier: ChestReward["tier"], open = false): string {
  return `assets/chests/${tier}${open ? "_open" : ""}.webp`;
}

export function leagueUrl(leagueId: string): string {
  return `assets/leagues/${encodeURIComponent(leagueId)}.webp`;
}
