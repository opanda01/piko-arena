import {
  ARENA_THEMES,
  BANNERS,
  EMOTES,
  getCosmetic,
  TROPHY_ROAD,
  VICTORY_EFFECTS,
  type ArenaThemeId,
  type Reward,
} from "@piko-arena/core";
import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { cosmeticArt, islandUrl, paintIslandImages, RARITY_COLORS, rewardArt, rewardKind, rewardName } from "../cosmeticArt.js";
import { esc } from "../domUtil.js";
import { ICONS } from "../icons.js";
import { revealRewards } from "../RewardReveal.js";
import { playVictoryEffect } from "../victoryEffects.js";
import type { LobbyHost, LobbyTabView } from "./types.js";

/** Anything the store shows: an arena or a cosmetic. */
type Item = Extract<Reward, { kind: "theme" | "cosmetic" }>;

const SECTIONS: ReadonlyArray<{ title: string; items: readonly Item[] }> = [
  { title: "store.arenas", items: ARENA_THEMES.map((x) => ({ kind: "theme", id: x.id })) },
  { title: "store.emotes", items: EMOTES.map((x) => ({ kind: "cosmetic", id: x.id })) },
  { title: "store.banners", items: BANNERS.map((x) => ({ kind: "cosmetic", id: x.id })) },
  { title: "store.victory", items: VICTORY_EFFECTS.map((x) => ({ kind: "cosmetic", id: x.id })) },
];

function getPrice(item: Item): number {
  return item.kind === "theme"
    ? ARENA_THEMES.find((x) => x.id === item.id)!.costCoins
    : getCosmetic(item.id)!.costCoins;
}

function isOwned(item: Item): boolean {
  return item.kind === "theme"
    ? gameSession.unlockedThemes.includes(item.id)
    : gameSession.progress.owned.includes(item.id);
}

function isEquipped(item: Item): boolean {
  if (item.kind === "theme") return gameSession.activeTheme === item.id;
  const { emotes, banner, victory } = gameSession.progress.equipped;
  return emotes.includes(item.id) || banner === item.id || victory === item.id;
}

export class StoreTab implements LobbyTabView {
  constructor(private readonly host: LobbyHost) {}

  private renderGift(): string {
    const { giftCoins, giftClaimed } = gameSession.progress.daily;
    return `
      <div class="store-gift ${giftClaimed ? "claimed" : ""}">
        <span class="gift-art">${ICONS.pikoBox}</span>
        <div>
          <b>${esc(t("store.gift"))}</b>
          <small>${esc(giftClaimed ? t("store.gift_tomorrow") : t("reward.coins", { n: giftCoins }))}</small>
        </div>
        ${
          giftClaimed
            ? `<span class="road-done">${ICONS.check}</span>`
            : `<button class="btn-3d btn-green road-claim" data-action="gift">${esc(t("store.free"))}</button>`
        }
      </div>`;
  }

  private renderItem(item: Item): string {
    const status = isEquipped(item)
      ? `<span class="item-state on">${esc(t("theme.equipped"))}</span>`
      : isOwned(item)
        ? `<span class="item-state">${esc(t("store.owned"))}</span>`
        : `<span class="item-state price">${ICONS.coin} ${getPrice(item)}</span>`;
    const art =
      item.kind === "theme" ? `<img class="item-theme" data-island="${item.id}" alt="" />` : cosmeticArt(item.id);
    const rarity = item.kind === "cosmetic" ? getCosmetic(item.id)!.rarity : "rare";
    return `
      <button class="store-item ${item.kind} ${isEquipped(item) ? "equipped" : ""}"
        style="--reveal:${item.kind === "theme" ? "#5aa0f0" : RARITY_COLORS[rarity]}" data-item="${esc(item.id)}">
        <span class="item-art">${art}</span>
        <b>${rewardName(item)}</b>
        ${status}
      </button>`;
  }

  public render(): string {
    const sections = SECTIONS.map(
      ({ title, items }) => `
        <h2 class="store-title">${esc(t(title))}</h2>
        <div class="store-grid ${items[0]!.kind}">${items.map((i) => this.renderItem(i)).join("")}</div>`
    ).join("");
    return `${this.renderGift()}${sections}<p class="road-note">${esc(t("store.no_power"))}</p>`;
  }

  private renderActions(item: Item): string {
    if (!isOwned(item)) {
      const price = getPrice(item);
      const missing = price - gameSession.coins;
      const step = TROPHY_ROAD.find((s) => s.reward.kind === item.kind && "id" in s.reward && s.reward.id === item.id);
      return `
        <button class="btn-3d btn-primary item-action" data-action="buy" ${missing > 0 ? "disabled" : ""}>
          ${ICONS.coin} ${missing > 0 ? esc(t("store.missing", { n: missing })) : `${price} · ${esc(t("store.buy"))}`}
        </button>
        ${step ? `<p class="sheet-text center">${esc(t("store.on_road", { n: step.trophies }))}</p>` : ""}`;
    }
    if (item.kind === "cosmetic" && getCosmetic(item.id)?.kind === "emote") {
      const slots = gameSession.progress.equipped.emotes
        .map(
          (id, slot) => `
          <button class="emote-slot ${id === item.id ? "on" : ""}" data-slot="${slot}" aria-label="${slot + 1}">
            ${cosmeticArt(id)}
          </button>`
        )
        .join("");
      return `<p class="sheet-text center">${esc(t("store.pick_slot"))}</p><div class="emote-slots">${slots}</div>`;
    }
    return isEquipped(item)
      ? `<button class="btn-3d btn-green item-action" disabled>${esc(t("theme.equipped"))}</button>`
      : `<button class="btn-3d btn-blue item-action" data-action="equip">${esc(t("theme.equip"))}</button>`;
  }

  private openItem(item: Item): void {
    const isVictory = item.kind === "cosmetic" && getCosmetic(item.id)?.kind === "victory";
    const art =
      item.kind === "theme"
        ? `<img class="item-island" src="${islandUrl(item.id, "banner_star")}" alt="" />`
        : rewardArt(item);
    const color = item.kind === "theme" ? "#5aa0f0" : RARITY_COLORS[getCosmetic(item.id)!.rarity];

    const body = this.host.modals.openSheet(
      t(item.kind === "theme" ? `theme.${item.id}` : getCosmetic(item.id)!.nameKey),
      `
      <div class="item-stage ${item.kind}" style="--reveal:${color}">
        ${art}
        <span class="reveal-detail">${esc(item.kind === "theme" ? "Arena" : rewardKind(item))}</span>
      </div>
      ${this.renderActions(item)}`
    );

    if (isVictory) playVictoryEffect(body.querySelector<HTMLElement>(".item-stage")!, item.id);
    body.querySelector("[data-action='buy']")?.addEventListener("click", () => void this.buy(item));
    body.querySelector("[data-action='equip']")?.addEventListener("click", () => void this.equip(item));
    body.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((btn) => {
      btn.addEventListener("click", () => void this.equip(item, Number(btn.dataset.slot)));
    });
  }

  private async buy(item: Item): Promise<void> {
    this.host.modals.close();
    if (item.kind === "cosmetic") {
      await this.host.collect({ type: "buy", id: item.id }, t("store.new_item"));
    } else if ((await gameSession.unlockOrEquipTheme(item.id)) === "unlocked") {
      this.host.cb.onThemeChanged(item.id);
      await revealRewards({ title: t("store.new_item"), rewards: [item] });
      this.host.render();
    } else {
      this.fail();
    }
    if (isOwned(item)) this.openItem(item);
  }

  private async equip(item: Item, slot?: number): Promise<void> {
    const ok =
      item.kind === "theme"
        ? (await gameSession.unlockOrEquipTheme(item.id)) === "equipped"
        : (await gameSession.claim({ type: "equip", id: item.id, slot })) !== null;
    if (!ok) {
      this.fail();
      return;
    }
    if (item.kind === "theme") this.host.cb.onThemeChanged(item.id);
    sfx.playMerge(2);
    this.host.modals.close();
    this.host.render();
    this.host.showToast(t("store.equipped", { name: t(item.kind === "theme" ? `theme.${item.id}` : getCosmetic(item.id)!.nameKey) }));
  }

  private fail(): void {
    sfx.playSell();
    this.host.modals.close();
    this.host.showToast(t(gameSession.practiceMode ? "reward.offline" : "auth.action_failed"));
  }

  public bind(root: HTMLElement): void {
    void paintIslandImages(root);
    root.querySelector("[data-action='gift']")?.addEventListener("click", () => {
      void this.host.collect({ type: "gift" }, t("store.gift"));
    });
    root.querySelectorAll<HTMLButtonElement>("[data-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.item!;
        sfx.playBuy();
        this.openItem(getCosmetic(id) ? { kind: "cosmetic", id } : { kind: "theme", id: id as ArenaThemeId });
      });
    });
  }
}
