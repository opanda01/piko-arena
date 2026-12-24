import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { esc, unitAssetUrl } from "../domUtil.js";
import { ICONS } from "../icons.js";
import type { LobbyTabView } from "./types.js";

export class RoadTab implements LobbyTabView {
  public render(): string {
    const curLeague = gameSession.getCurrentLeague();
    const leagues = [...gameSession.config.run.leagues].reverse();
    const rows = leagues
      .map((l) => {
        const isCurrent = l.id === curLeague.id;
        const reached = gameSession.trophies >= l.minTrophies;
        const unlockedUnits = gameSession.config.units.filter((u) => u.minLeague === l.id);

        const unitsHtml =
          unlockedUnits.length > 0
            ? unlockedUnits
                .map(
                  (u) => `
                  <span class="league-unit-chip">
                    <img src="${unitAssetUrl(u.id)}" alt="" />
                    ${esc(t(u.adAnahtari))}
                  </span>`
                )
                .join("")
            : `<span class="league-unit-chip">${esc(t("league.all_starter"))}</span>`;

        return `
          <div class="league-step ${isCurrent ? "current" : ""} ${!reached ? "locked" : ""}">
            <div class="league-crest ${esc(l.id)}">
              ${ICONS.trophy}
              <span>${l.minTrophies}</span>
            </div>
            <div class="league-info">
              <div class="league-row-head">
                <span class="league-row-name">${esc(t(l.nameKey))}</span>
                ${isCurrent ? `<span class="league-current-badge">${esc(t("league.current"))}</span>` : ""}
              </div>
              <div class="league-unlock-row">${unitsHtml}</div>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="tab-header">
        <h2 class="tab-title text-stroke">${esc(t("nav.road"))}</h2>
        <span class="coin-pill">${ICONS.trophy} ${gameSession.trophies}</span>
      </div>
      <div class="floor-callout">
        ${ICONS.shield}
        <span>${esc(t("league.floor_note"))}</span>
      </div>
      <div class="league-road">${rows}</div>
    `;
  }

  public bind(): void {}
}
