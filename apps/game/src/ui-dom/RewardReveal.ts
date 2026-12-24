import type { ChestReward, Rarity, Reward } from "@piko-arena/core";
import { haptics } from "../services/haptics.js";
import { sfx } from "../audio/sfx.js";
import { t } from "../i18n/index.js";
import { RARITY_COLORS, rewardArt, rewardColor, rewardKind, rewardName } from "./cosmeticArt.js";
import type { MasteryUp } from "../state/gameSession.js";
import { boxUrl, chestUrl, esc, unitAssetUrl } from "./domUtil.js";
import { ICONS } from "./icons.js";

export type RevealContainer =
  | { kind: "chest"; tier: ChestReward["tier"] }
  | { kind: "box"; rarity: Rarity };

interface Slide {
  art: string;
  name: string;
  detail: string;
  color: string;
  /** Counts up to this number instead of showing the name at once. */
  coins?: number;
}

const RARITY_STEPS: readonly Rarity[] = ["common", "rare", "epic", "legendary"];

let open = false;

/** True while a full-screen reveal covers the game; the hardware back button is ignored then. */
export function isRevealOpen(): boolean {
  return open;
}

export function countUp(el: HTMLElement, from: number, to: number, ms = 700): void {
  const start = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / ms);
    el.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function openLayer(): { layer: HTMLElement; nextTap: () => Promise<void>; close: () => void } {
  const layer = document.createElement("div");
  layer.className = "reveal";
  document.getElementById("shell")!.append(layer);
  open = true;
  return {
    layer,
    nextTap: () => new Promise((resolve) => layer.addEventListener("click", () => resolve(), { once: true })),
    close: () => {
      layer.remove();
      open = false;
    },
  };
}

async function openContainer(
  layer: HTMLElement,
  nextTap: () => Promise<void>,
  title: string,
  container: RevealContainer
): Promise<void> {
  const isBox = container.kind === "box";
  const last = isBox ? RARITY_STEPS.indexOf(container.rarity) : 0;
  const artUrl = (rarity: Rarity, opened = false) =>
    isBox ? boxUrl(rarity, opened) : chestUrl(container.tier, opened);
  // Fetched while the player still looks at the closed one, so it opens without a gap
  const openedImage = new Image();
  openedImage.src = artUrl(isBox ? container.rarity : "common", true);

  for (let step = 0; step <= last; step++) {
    const rarity = RARITY_STEPS[step]!;
    layer.style.setProperty("--reveal", isBox ? RARITY_COLORS[rarity] : "#ffc93c");
    layer.innerHTML = `
      <div class="reveal-rays"></div>
      <div class="reveal-title">${esc(title)}</div>
      <div class="reveal-container ${step > 0 ? "upgraded" : ""}"><img src="${artUrl(rarity)}" alt="" /></div>
      <div class="reveal-name">${isBox ? esc(t(`rarity.${rarity}`)) : ""}</div>
      <div class="reveal-hint">${esc(t("reward.tap"))}</div>
    `;
    if (step > 0) sfx.playMerge(Math.min(3, step + 1));
    await nextTap();
    sfx.playChestShake();
    haptics.play("tap");
  }
  const stage = layer.querySelector(".reveal-container");
  stage?.classList.add("opening");
  stage?.replaceChildren(openedImage);
  sfx.playChestOpen();
  await new Promise((resolve) => setTimeout(resolve, 850));
}

async function showSlides(
  layer: HTMLElement,
  nextTap: () => Promise<void>,
  title: string,
  slides: readonly Slide[]
): Promise<void> {
  for (const [index, slide] of slides.entries()) {
    const left = slides.length - index - 1;
    layer.style.setProperty("--reveal", slide.color);
    layer.innerHTML = `
      <div class="reveal-rays"></div>
      <div class="reveal-title">${esc(title)}</div>
      <div class="reveal-item">${slide.art}</div>
      <div class="reveal-name">${slide.coins ? `+<span data-count>0</span>` : slide.name}</div>
      <div class="reveal-detail">${esc(slide.detail)}</div>
      <div class="reveal-hint">${esc(t("reward.tap"))}</div>
      ${left > 0 ? `<div class="reveal-left">${left}</div>` : ""}
    `;
    const counter = layer.querySelector<HTMLElement>("[data-count]");
    if (counter && slide.coins) countUp(counter, 0, slide.coins);
    sfx.playChestOpen();
    haptics.play("merge");
    await nextTap();
  }
}

function toSlide(reward: Reward): Slide {
  return {
    art: rewardArt(reward),
    name: rewardName(reward),
    detail: rewardKind(reward),
    color: rewardColor(reward),
    coins: reward.kind === "coins" ? reward.amount : undefined,
  };
}

/** Opens the chest or box first (a box may turn rarer with each tap), then shows rewards one by one. */
export async function revealRewards(options: {
  title: string;
  rewards: readonly Reward[];
  container?: RevealContainer;
}): Promise<void> {
  const { layer, nextTap, close } = openLayer();
  if (options.container) await openContainer(layer, nextTap, options.title, options.container);
  await showSlides(layer, nextTap, options.title, options.rewards.map(toSlide));

  if (options.rewards.length > 1) {
    layer.style.setProperty("--reveal", "#ffc93c");
    layer.innerHTML = `
      <div class="reveal-rays"></div>
      <div class="reveal-title">${esc(options.title)}</div>
      <div class="reveal-summary">
        ${options.rewards
          .map((r) => `<div class="reveal-cell" style="--reveal:${rewardColor(r)}">${rewardArt(r)}<b>${rewardName(r)}</b></div>`)
          .join("")}
      </div>
      <button class="btn-3d btn-primary reveal-done">${esc(t("battle.continue"))}</button>
    `;
    await nextTap();
  }
  close();
}

const MASTERY_COLORS = ["", "#e08a45", "#c3d2e6", "#ffd23f", "#c06bff"] as const;

export async function revealMastery(ups: readonly MasteryUp[]): Promise<void> {
  if (ups.length === 0) return;
  const { layer, nextTap, close } = openLayer();
  const slides = ups.map(({ unitId, tier }) => ({
    art: `<span class="reveal-frame mastery-frame" data-tier="${tier}"><img src="${unitAssetUrl(unitId)}" alt="" /></span>`,
    name: esc(t(`unit.${unitId}.name`)),
    detail: t(`mastery.tier_${tier}`),
    color: MASTERY_COLORS[tier],
  }));
  await showSlides(layer, nextTap, t("mastery.up"), slides);
  close();
}

export async function revealLeague(leagueId: string, leagueName: string): Promise<void> {
  const { layer, nextTap, close } = openLayer();
  await showSlides(layer, nextTap, t("result.new_league"), [
    {
      art: `<span class="reveal-crest ${esc(leagueId)}">${ICONS.crown}</span>`,
      name: esc(leagueName),
      detail: t("result.league_note"),
      color: "#5fc2ff",
    },
  ]);
  close();
}
