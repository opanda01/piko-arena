import { getCosmetic, type ArenaThemeId, type Rarity, type Reward } from "@piko-arena/core";
import { t } from "../i18n/index.js";
import { createCanvas, outlined } from "../view/canvasKit.js";
import { ISLAND, islandSpot } from "../view/island.js";
import { paintFlag } from "../view/scenery.js";
import { emoteUrl, esc, unitAssetUrl } from "./domUtil.js";

export const RARITY_COLORS: Readonly<Record<Rarity, string>> = {
  common: "#8fb3d9",
  rare: "#ff9f43",
  epic: "#c06bff",
  legendary: "#ffd23f",
};

const mark = (body: string) =>
  `<svg viewBox="0 0 32 32" stroke="#1b2436" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const VICTORY_ART: Record<string, string> = {
  victory_confetti: mark(`<path d="M4 28l7-17 10 10z" fill="#5aa0f0"/><path d="M7 21l5 5" fill="none"/><path d="M20 5l3 3-3 3-3-3z" fill="#ff5f6d"/><circle cx="27" cy="14" r="2.500" fill="#ffd23f"/><path d="M12 4l2 4-4 0z" fill="#62cf7f"/><path d="M24 22l4-1 0 4z" fill="#c06bff"/>`),
  victory_stars: mark(`<path d="M13 8l3 6.500 7 .8-5.200 4.800 1.400 7L13 23.500l-6.200 3.600 1.400-7L3 15.300l7-.8z" fill="#ffd23f"/><path d="M24 3l1.500 3.300 3.500.4-2.600 2.400.7 3.500L24 10.800l-3.100 1.800.7-3.500L19 6.700l3.500-.4z" fill="#fff4c2"/>`),
  victory_petals: mark(`<g fill="#ff9ec4"><ellipse cx="16" cy="8" rx="4.500" ry="6"/><ellipse cx="8.500" cy="14" rx="6" ry="4.500"/><ellipse cx="23.500" cy="14" rx="6" ry="4.500"/><ellipse cx="11" cy="23" rx="4.800" ry="5.500"/><ellipse cx="21" cy="23" rx="4.800" ry="5.500"/></g><circle cx="16" cy="16" r="4" fill="#ffd23f"/>`),
  victory_fireworks: mark(`<path d="M16 9.500V5M16 22.500V27M9.500 16H5M22.500 16H27M11.500 11.500L8.200 8.200M20.500 20.500l3.300 3.300M11.500 20.500l-3.300 3.300M20.500 11.500l3.300-3.300" stroke-width="6"/><g stroke-width="2.800"><path d="M16 9.500V5M16 22.500V27M9.500 16H5M22.500 16H27" stroke="#ff5f6d"/><path d="M11.500 11.500L8.200 8.200M20.500 20.500l3.300 3.300M11.500 20.500l-3.300 3.300M20.500 11.500l3.300-3.300" stroke="#ffd23f"/></g><g stroke-width="1.600"><circle cx="16" cy="2.6" r="1.900" fill="#ff8f98"/><circle cx="16" cy="29.4" r="1.900" fill="#ff8f98"/><circle cx="2.6" cy="16" r="1.900" fill="#ff8f98"/><circle cx="29.4" cy="16" r="1.900" fill="#ff8f98"/><circle cx="5.6" cy="5.6" r="1.900" fill="#ffe27a"/><circle cx="26.4" cy="26.4" r="1.900" fill="#ffe27a"/><circle cx="5.6" cy="26.4" r="1.900" fill="#ffe27a"/><circle cx="26.4" cy="5.6" r="1.900" fill="#ffe27a"/></g><circle cx="16" cy="16" r="3.600" fill="#fff"/>`),
};

/** An arena drawn as a floating island. */
export function islandUrl(theme: ArenaThemeId): string {
  return `assets/islands/${theme}.webp`;
}

const flagUrls = new Map<string, string>();
/** Size of the flag picture in the units of `paintFlag`, and where the pole stands in it. */
const FLAG = { w: 44, h: 66, x: 22, y: 62 } as const;

function flagUrl(id: string): string {
  let url = flagUrls.get(id);
  if (!url) {
    const zoom = 4;
    const { canvas, ctx } = createCanvas(FLAG.w * zoom, FLAG.h * zoom);
    ctx.scale(zoom, zoom);
    paintFlag(ctx, id, FLAG.x, FLAG.y);
    url = outlined(canvas, 6).toDataURL("image/webp", 0.92);
    flagUrls.set(id, url);
  }
  return url;
}

/** Flags at the corners of the island's field: the rival's at the back, the player's in front. */
export function islandFlags(banner: string): string {
  const corners = [
    ["rival", -0.03, 0.08, 1.35],
    ["rival", 1.03, 0.08, 1.35],
    [banner, -0.03, 1.02, 1.75],
    [banner, 1.03, 1.02, 1.75],
  ] as const;
  return corners
    .map(([id, u, v, scale]) => {
      const { left, top } = islandSpot(u, v);
      const width = ((FLAG.w * scale) / ISLAND.w) * 100;
      return `<img class="island-flag" src="${flagUrl(id)}" style="left:${left}%;top:${top}%;width:${width}%" alt="" draggable="false" />`;
    })
    .join("");
}

export function cosmeticArt(id: string): string {
  const kind = getCosmetic(id)?.kind;
  if (kind === "banner") return `<img class="art art-banner" src="${flagUrl(id)}" alt="" />`;
  if (kind === "victory") return `<span class="art art-victory">${VICTORY_ART[id] ?? ""}</span>`;
  if (kind === "emote") return `<img class="art art-emote" src="${emoteUrl(id)}" alt="" draggable="false" />`;
  return "";
}

export function rewardArt(reward: Reward): string {
  switch (reward.kind) {
    case "coins":
      return `<img class="art" src="assets/coins/${reward.amount >= 80 ? "many" : "few"}.webp" alt="" draggable="false" />`;
    case "cosmetic":
      return cosmeticArt(reward.id);
    case "hero":
      return `<img class="art art-hero" src="${unitAssetUrl(reward.id)}" alt="" />`;
    case "theme":
      return `<img class="art art-theme" src="${islandUrl(reward.id)}" alt="" />`;
  }
}

/** Short name of a reward, such as "40 sikke" or a hero's name. Already escaped. */
export function rewardName(reward: Reward): string {
  switch (reward.kind) {
    case "coins":
      return esc(t("reward.coins", { n: reward.amount }));
    case "cosmetic":
      return esc(t(getCosmetic(reward.id)?.nameKey ?? reward.id));
    case "hero":
      return esc(t(`unit.${reward.id}.name`));
    case "theme":
      return esc(t(`theme.${reward.id}`));
  }
}

/** What kind of thing it is, shown as a small line under the name. */
export function rewardKind(reward: Reward): string {
  if (reward.kind === "cosmetic") return t(`reward.kind_${getCosmetic(reward.id)?.kind ?? "emote"}`);
  return t(`reward.kind_${reward.kind}`);
}

export function rewardColor(reward: Reward): string {
  if (reward.kind === "cosmetic") return RARITY_COLORS[getCosmetic(reward.id)?.rarity ?? "common"];
  return { coins: "#ffc93c", hero: "#5fc2ff", theme: "#62cf7f" }[reward.kind];
}
