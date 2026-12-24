import {
  getCollectionLevel,
  getCollectionReward,
  getHeroUnlockTrophies,
  getMastery,
  type UnitDef,
  type UnitRole,
} from "@piko-arena/core";
import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { rewardArt } from "../cosmeticArt.js";
import { esc, unitAssetUrl } from "../domUtil.js";
import { getRoleMeta, ICONS } from "../icons.js";
import type { LobbyHost, LobbyTabView } from "./types.js";

const ROLE_FILTERS: ReadonlyArray<"ALL" | UnitRole> = [
  "ALL",
  "Tank",
  "Menzilli",
  "Buyucu",
  "Destek",
  "Suikastci",
];

export class HeroesTab implements LobbyTabView {
  private roleFilter: "ALL" | UnitRole = "ALL";

  constructor(private readonly host: LobbyHost) {}

  /** Collection level with its next reward. Every mastery frame on any hero raises the level. */
  private renderLevel(): string {
    const { progress } = gameSession;
    const level = getCollectionLevel(progress);
    const waiting = level - progress.collectionClaimed;
    const reward = getCollectionReward(progress.collectionClaimed + 1);
    return `
      <div class="collection-level ${waiting > 0 ? "ready" : ""}">
        <span class="level-badge">${ICONS.levelStar}<span>${level}</span></span>
        <div>
          <b>${esc(t("home.level"))}</b>
          <small>${esc(t(waiting > 0 ? "mastery.level_ready" : "mastery.level_hint"))}</small>
        </div>
        <span class="collection-reward">${rewardArt(reward)}</span>
        ${waiting > 0 ? `<button class="btn-3d btn-green road-claim" data-action="claim-level">${esc(t("road.claim"))}</button>` : ""}
      </div>`;
  }

  private renderCard(unit: UnitDef): string {
    const role = getRoleMeta(unit.rol);
    const strip = `<div class="hero-card-strip" style="background:${role.color};">${esc(t(`role.${unit.rol}`))}</div>`;
    const portrait = `
      <img class="hero-card-img" src="${unitAssetUrl(unit.id)}" alt="" loading="lazy" />
      <div class="hero-card-name">${esc(t(unit.adAnahtari))}</div>`;

    if (!gameSession.isUnitUnlocked(unit.id)) {
      const trophies = getHeroUnlockTrophies(unit.id, gameSession.config.run.leagues);
      return `
        <div class="hero-card locked" data-hero-id="${esc(unit.id)}">
          ${strip}${portrait}
          <div class="hero-card-lock">${ICONS.trophy} ${trophies}</div>
        </div>`;
    }

    const wins = gameSession.progress.mastery[unit.id] ?? 0;
    const { tier, next } = getMastery(wins);
    return `
      <div class="hero-card mastery-frame" data-tier="${tier}" data-hero-id="${esc(unit.id)}">
        ${strip}${portrait}
        <div class="mastery-bar">
          <i style="width:${next ? (wins / next) * 100 : 100}%"></i>
          <span>${next ? `${wins}/${next}` : esc(t("mastery.max"))}</span>
        </div>
      </div>`;
  }

  public render(): string {
    const units = gameSession.config.units
      .filter((u) => this.roleFilter === "ALL" || u.rol === this.roleFilter)
      .sort((a, b) => Number(gameSession.isUnitUnlocked(b.id)) - Number(gameSession.isUnitUnlocked(a.id)));

    const chips = ROLE_FILTERS.map((role) => {
      const label = role === "ALL" ? t("heroes.all") : t(`role.${role}`);
      const active = this.roleFilter === role ? "active" : "";
      return `<button class="filter-chip ${active}" data-filter="${role}">${esc(label)}</button>`;
    }).join("");

    return `
      ${this.renderLevel()}
      <div class="filter-row">${chips}</div>
      <div class="heroes-grid">${units.map((u) => this.renderCard(u)).join("")}</div>
    `;
  }

  public bind(root: HTMLElement): void {
    root.querySelector("[data-action='claim-level']")?.addEventListener("click", () => {
      void this.host.collect({ type: "collection" }, t("home.level"));
    });

    root.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.roleFilter = btn.dataset.filter as "ALL" | UnitRole;
        sfx.playBuy();
        this.host.render();
      });
    });

    root.querySelectorAll<HTMLElement>("[data-hero-id]").forEach((card) => {
      card.addEventListener("click", () => {
        sfx.playBuy();
        this.host.modals.openHeroDetail(gameSession.getUnitDef(card.dataset.heroId!));
      });
    });
  }
}
