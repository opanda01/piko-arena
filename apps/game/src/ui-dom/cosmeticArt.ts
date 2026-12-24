import { getCosmetic, type ArenaThemeId, type Rarity, type Reward } from "@piko-arena/core";
import { t } from "../i18n/index.js";
import { createCanvas, outlined } from "../view/canvasKit.js";
import { ISLAND, islandSpot } from "../view/island.js";
import { paintFlag } from "../view/scenery.js";
import { esc, unitAssetUrl } from "./domUtil.js";
import { ICONS } from "./icons.js";

export const RARITY_COLORS: Readonly<Record<Rarity, string>> = {
  common: "#8fb3d9",
  rare: "#ff9f43",
  epic: "#c06bff",
  legendary: "#ffd23f",
};

const mark = (body: string) =>
  `<svg viewBox="0 0 32 32" stroke="#1b2436" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

/** Emotes reuse the heroes, each with a sign that carries the feeling. `word` also shows in battle. */
const EMOTE_ART: Record<string, { hero: string; mark: string }> = {
  emote_wave: { hero: "sifaci", mark: mark(`<path d="M10 17V8a2.500 2.500 0 0 1 5 0v6-9a2.500 2.500 0 0 1 5 0v9-6a2.500 2.500 0 0 1 5 0v11c0 6-3 9-8 9-4 0-6-2-8-6l-3-5c-1-2 2-4 4 0z" fill="#ffd9a8"/>`) },
  emote_clap: { hero: "okcu", mark: mark(`<path d="M16 3l3.800 8 8.700 1-6.500 6 1.800 8.700L16 22.300l-7.800 4.400L10 18l-6.500-6 8.700-1z" fill="#ffd23f"/>`) },
  emote_smile: { hero: "alev_topu", mark: "<b>HA!</b>" },
  emote_fire: { hero: "golge_kedi", mark: mark(`<path d="M17 3c1 6 8 8 7 16-1 6-4 9-8 9s-8-3-8-9c0-5 3-6 4-10 2 1 3 3 3 5 2-3 3-7 2-11z" fill="#ff7a3c"/><path d="M16 27c-3 0-4-2-4-4 0-3 3-4 4-7 1 3 4 4 4 7 0 2-1 4-4 4z" fill="#ffd23f"/>`) },
  emote_gg: { hero: "sovalye", mark: "<b>GG</b>" },
  emote_wow: { hero: "buz_buyucusu", mark: "<b>!!</b>" },
  emote_think: { hero: "kalkanli_baykus", mark: "<b>?</b>" },
  emote_heart: { hero: "sifaci", mark: mark(`<path d="M16 28C6 21 3 16 3 11a6.500 6.500 0 0 1 13-2 6.500 6.500 0 0 1 13 2c0 5-3 10-13 17z" fill="#ff5f6d"/>`) },
  emote_sleep: { hero: "tas_golem", mark: "<b>Zzz</b>" },
  emote_cry: { hero: "zehirli_kurbaga", mark: mark(`<path d="M16 3c5 8 9 12 9 17a9 9 0 0 1-18 0c0-5 4-9 9-17z" fill="#58b7f5"/>`) },
  emote_angry: { hero: "bomba_robot", mark: mark(`<path d="M12 3v7a2 2 0 0 1-2 2H3M20 3v7a2 2 0 0 0 2 2h7M12 29v-7a2 2 0 0 0-2-2H3M20 29v-7a2 2 0 0 1 2-2h7" fill="none" stroke="#e33b3b" stroke-width="4.500"/>`) },
  emote_crown: { hero: "keskin_nisanci", mark: mark(`<path d="M4 10l6 6 6-11 6 11 6-6-2 15H6z" fill="#ffd23f"/>`) },
};

const VICTORY_ART: Record<string, string> = {
  victory_confetti: mark(`<path d="M4 28l7-17 10 10z" fill="#5aa0f0"/><path d="M7 21l5 5" fill="none"/><path d="M20 5l3 3-3 3-3-3z" fill="#ff5f6d"/><circle cx="27" cy="14" r="2.500" fill="#ffd23f"/><path d="M12 4l2 4-4 0z" fill="#62cf7f"/><path d="M24 22l4-1 0 4z" fill="#c06bff"/>`),
  victory_stars: mark(`<path d="M13 8l3 6.500 7 .8-5.200 4.800 1.400 7L13 23.500l-6.200 3.600 1.400-7L3 15.300l7-.8z" fill="#ffd23f"/><path d="M24 3l1.500 3.300 3.500.4-2.600 2.400.7 3.500L24 10.800l-3.100 1.800.7-3.500L19 6.700l3.500-.4z" fill="#fff4c2"/>`),
  victory_petals: mark(`<g fill="#ff9ec4"><ellipse cx="16" cy="8" rx="4.500" ry="6"/><ellipse cx="8.500" cy="14" rx="6" ry="4.500"/><ellipse cx="23.500" cy="14" rx="6" ry="4.500"/><ellipse cx="11" cy="23" rx="4.800" ry="5.500"/><ellipse cx="21" cy="23" rx="4.800" ry="5.500"/></g><circle cx="16" cy="16" r="4" fill="#ffd23f"/>`),
  victory_fireworks: mark(`<g fill="none" stroke-width="3"><path d="M16 11V3M16 21v8M11 16H3M21 16h8" stroke="#ff5f6d"/><path d="M12.500 12.500L7 7M19.500 19.500L25 25M12.500 19.500L7 25M19.500 12.500L25 7" stroke="#ffd23f"/></g><circle cx="16" cy="16" r="3" fill="#fff"/>`),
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

export function getEmoteHero(id: string): string {
  return EMOTE_ART[id]?.hero ?? "sifaci";
}

export function cosmeticArt(id: string): string {
  const kind = getCosmetic(id)?.kind;
  if (kind === "banner") return `<img class="art art-banner" src="${flagUrl(id)}" alt="" />`;
  if (kind === "victory") return `<span class="art art-victory">${VICTORY_ART[id] ?? ""}</span>`;
  const emote = EMOTE_ART[id];
  if (!emote) return "";
  return `<span class="art art-emote"><img src="${unitAssetUrl(emote.hero)}" alt="" /><i>${emote.mark}</i></span>`;
}

export function rewardArt(reward: Reward): string {
  switch (reward.kind) {
    case "coins":
      return `<span class="art art-coins">${ICONS.coin}${reward.amount >= 80 ? ICONS.coin + ICONS.coin : ""}</span>`;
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
