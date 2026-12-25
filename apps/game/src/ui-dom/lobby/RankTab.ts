import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession, type TrophyLeaderboardEntry } from "../../state/gameSession.js";
import { esc, leagueUrl, unitAssetUrl } from "../domUtil.js";
import { ICONS } from "../icons.js";
import type { LobbyHost, LobbyTabView } from "./types.js";

type Scope = "league" | "global";

/** Players have no pictures of their own, so each name always gets the same hero. */
function faceUrl(nickname: string): string {
  const { units } = gameSession.config;
  let hash = 0;
  for (let i = 0; i < nickname.length; i++) hash = (hash * 31 + nickname.charCodeAt(i)) >>> 0;
  return unitAssetUrl(units[hash % units.length]!.id);
}

export class RankTab implements LobbyTabView {
  private scope: Scope = "league";
  /** Null when the server did not answer. */
  private boards: Partial<Record<Scope, TrophyLeaderboardEntry[] | null>> = {};
  private loading = false;
  private root?: HTMLElement;

  constructor(private readonly host: LobbyHost) {}

  /** Trophies may have changed in the match, so standings are loaded again when next opened. */
  public invalidate(): void {
    this.boards = {};
  }

  private async load(scope: Scope): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.boards[scope] = await gameSession.fetchLeaderboard(scope);
    this.loading = false;
    if (this.root?.isConnected) this.host.render();
  }

  private renderTrophies(entry: TrophyLeaderboardEntry): string {
    return `<span class="rank-trophies">${ICONS.trophy}${entry.trophies}</span>`;
  }

  private renderPlace(place: number, entry?: TrophyLeaderboardEntry): string {
    const player = entry
      ? `${place === 1 ? ICONS.crown : ""}
        <span class="podium-face">
          <img src="${faceUrl(entry.nickname)}" alt="" />
          ${entry.isSelf ? `<em class="you-tag">${esc(t("league.you_badge"))}</em>` : ""}
        </span>
        <b>${esc(entry.nickname)}</b>
        ${this.renderTrophies(entry)}`
      : "";
    return `
      <div class="podium-place ${entry ? "" : "free"}" data-place="${place}">
        ${player}
        <span class="podium-step">${place}</span>
      </div>`;
  }

  private renderRow(entry: TrophyLeaderboardEntry): string {
    return `
      <div class="rank-row ${entry.isSelf ? "own" : ""}">
        <b>${entry.rank}</b>
        <img class="rank-face" src="${faceUrl(entry.nickname)}" alt="" loading="lazy" />
        <span class="rank-name">${esc(entry.nickname)}</span>
        ${this.scope === "global" ? `<img class="rank-league" src="${leagueUrl(entry.league)}" alt="${esc(t(`league.${entry.league}`))}" />` : ""}
        ${this.renderTrophies(entry)}
      </div>`;
  }

  private renderBoard(): string {
    const board = this.boards[this.scope];
    if (board === undefined) return `<div class="rank-note">${esc(t("league.loading"))}</div>`;
    if (board === null) {
      return `
        <div class="rank-note">
          ${esc(t("league.failed"))}
          <button class="btn-3d btn-primary" data-action="reload">${esc(t("auth.retry"))}</button>
        </div>`;
    }
    return `
      <div class="podium">${[2, 1, 3].map((place) => this.renderPlace(place, board[place - 1])).join("")}</div>
      ${board.slice(3).map((entry) => this.renderRow(entry)).join("")}
      ${board.length < 4 ? `<div class="rank-note">${esc(t("league.few_players"))}</div>` : ""}`;
  }

  public render(): string {
    if (this.boards[this.scope] === undefined) void this.load(this.scope);

    const league = gameSession.getCurrentLeague();
    const scopes: [Scope, string, string][] = [
      ["league", `<img src="${leagueUrl(league.id)}" alt="" />`, t("home.league", { league: t(league.nameKey) })],
      ["global", ICONS.globe, t("league.everyone")],
    ];
    return `
      <div class="rank-scopes">
        ${scopes
          .map(
            ([scope, icon, label]) =>
              `<button class="${this.scope === scope ? "active" : ""}" data-scope="${scope}">${icon}${esc(label)}</button>`
          )
          .join("")}
      </div>
      ${this.renderBoard()}`;
  }

  public bind(root: HTMLElement): void {
    this.root = root;
    root.querySelectorAll<HTMLButtonElement>("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.scope = btn.dataset.scope as Scope;
        sfx.playBuy();
        this.host.render();
      });
    });
    root.querySelector("[data-action='reload']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.invalidate();
      this.host.render();
    });
  }
}
