import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession, type TrophyLeaderboardEntry } from "../../state/gameSession.js";
import { esc, unitAssetUrl } from "../domUtil.js";
import { ICONS } from "../icons.js";
import type { LobbyHost, LobbyTabView } from "./types.js";

type Scope = "league" | "global";

export class RankTab implements LobbyTabView {
  private scope: Scope = "league";
  private leaderboardCache: Partial<Record<Scope, TrophyLeaderboardEntry[]>> = {};
  private leaderboardLoading = false;

  constructor(private readonly host: LobbyHost) {}

  /** Trophies may have changed in the match, so standings are loaded again when next opened. */
  public invalidate(): void {
    this.leaderboardCache = {};
  }

  private getAvatarForName(name: string): string {
    const units = gameSession.config.units;
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    const unit = units[hash % units.length] ?? units[0]!;
    return unitAssetUrl(unit.id);
  }

  private async ensureLeaderboardLoaded(scope: "league" | "global"): Promise<void> {
    if (this.leaderboardLoading) return;
    this.leaderboardLoading = true;
    const rows = await gameSession.fetchLeaderboard(scope);
    this.leaderboardCache[scope] = rows;
    this.leaderboardLoading = false;
    this.host.render();
  }

  private renderPodiumAndList(entries: TrophyLeaderboardEntry[]): string {
    if (entries.length === 0) {
      return `<div class="lb-loading">${esc(t("league.loading"))}</div>`;
    }

    const top3 = [entries[1], entries[0], entries[2]]; // visual order: 2nd (left), 1st (center), 3rd (right)
    const podiumSlots = top3
      .map((entry, visIdx) => {
        if (!entry) return `<div class="podium-col empty"></div>`;
        const place = visIdx === 1 ? 1 : visIdx === 0 ? 2 : 3;
        const avatar = this.getAvatarForName(entry.nickname);
        const leagueLabel = t(`league.${entry.league}`);
        return `
          <div class="podium-col place-${place} ${entry.isSelf ? "is-self" : ""}">
            <div class="podium-avatar-wrap">
              ${place === 1 ? `<div class="podium-crown">${ICONS.crown}</div>` : ""}
              <img class="podium-avatar" src="${avatar}" alt="" />
              <span class="podium-rank-pill">#${place}</span>
            </div>
            <div class="podium-nick">${esc(entry.nickname)}${entry.isSelf ? ` <span class="you-tag">${esc(t("league.you_badge"))}</span>` : ""}</div>
            <div class="podium-block">
              <div class="podium-trophies">${ICONS.trophy} ${entry.trophies}</div>
              <div class="podium-league-tag">${esc(leagueLabel)}</div>
            </div>
          </div>
        `;
      })
      .join("");

    const rest = entries.slice(3);
    const listHtml = rest
      .map((entry) => {
        const avatar = this.getAvatarForName(entry.nickname);
        return `
          <div class="lb-row ${entry.isSelf ? "is-self" : ""}">
            <span class="lb-rank">#${entry.rank}</span>
            <img class="lb-avatar" src="${avatar}" alt="" loading="lazy" />
            <div class="lb-name-col">
              <div class="lb-name">
                ${esc(entry.nickname)}
                ${entry.isSelf ? `<span class="you-tag">${esc(t("league.you_badge"))}</span>` : ""}
              </div>
              <div class="lb-league-sub">${esc(t(`league.${entry.league}`))}</div>
            </div>
            <div class="lb-trophies">${ICONS.trophy} <span>${entry.trophies}</span></div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="podium-stage">${podiumSlots}</div>
      <div class="lb-list">${listHtml}</div>
      ${entries.length < 4 ? `<div class="lb-loading">${esc(t("league.few_players"))}</div>` : ""}
    `;
  }

  public render(): string {
    const cached = this.leaderboardCache[this.scope];
    if (!cached && !this.leaderboardLoading) void this.ensureLeaderboardLoaded(this.scope);

    const scopeButton = (scope: Scope, icon: string, label: string) => `
      <button class="league-subtab ${this.scope === scope ? "active" : ""}" data-scope="${scope}">
        ${icon} <span>${esc(label)}</span>
      </button>`;

    return `
      <div class="tab-header">
        <h2 class="tab-title text-stroke">${esc(t("nav.rank"))}</h2>
      </div>
      <div class="league-subtabs">
        ${scopeButton("league", ICONS.trophy, t("league.tab_my_league"))}
        ${scopeButton("global", ICONS.globe, t("league.tab_global"))}
      </div>
      ${this.renderPodiumAndList(cached ?? [])}
    `;
  }

  public bind(root: HTMLElement): void {
    root.querySelectorAll<HTMLButtonElement>("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.scope = btn.dataset.scope as Scope;
        sfx.playBuy();
        this.host.render();
      });
    });
  }
}
