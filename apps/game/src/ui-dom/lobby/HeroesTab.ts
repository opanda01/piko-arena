import type { UnitRole } from "@piko-arena/core";
import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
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

  public render(): string {
    const units =
      this.roleFilter === "ALL"
        ? gameSession.config.units
        : gameSession.config.units.filter((u) => u.rol === this.roleFilter);

    const chips = ROLE_FILTERS.map((role) => {
      const label = role === "ALL" ? t("heroes.all") : t(`role.${role}`);
      const active = this.roleFilter === role ? "active" : "";
      return `<button class="filter-chip ${active}" data-filter="${role}">${esc(label)}</button>`;
    }).join("");

    const cards = units
      .map((u) => {
        const meta = getRoleMeta(u.rol);
        const league = gameSession.config.run.leagues.find((l) => l.id === u.minLeague);
        const locked = !gameSession.isUnitUnlocked(u.id);
        return `
          <div class="hero-card ${locked ? "locked" : ""}" data-hero-id="${esc(u.id)}">
            <div class="hero-card-strip" style="background:${meta.color};">${esc(t(`role.${u.rol}`))}</div>
            <span class="hero-card-cost">${u.maliyet}</span>
            <img class="hero-card-img" src="${unitAssetUrl(u.id)}" alt="${esc(t(u.adAnahtari))}" loading="lazy" />
            <div class="hero-card-name">${esc(t(u.adAnahtari))}</div>
            ${
              locked && league
                ? `<div class="hero-card-lock">${ICONS.lock} ${esc(t(league.nameKey))}</div>`
                : `<div class="hero-card-stats">
              <span class="stat-inline" style="color:#dc2626;">${ICONS.heartMini}${u.can}</span>
              <span class="stat-inline" style="color:#d97706;">${ICONS.swordMini}${u.hasar}</span>
            </div>`
            }
          </div>
        `;
      })
      .join("");

    return `
      <div class="tab-header">
        <h2 class="tab-title text-stroke">${esc(t("lobby.collection"))} (${units.length})</h2>
      </div>
      <div class="filter-row">${chips}</div>
      <div class="heroes-grid">${cards}</div>
    `;
  }

  public bind(root: HTMLElement): void {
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
