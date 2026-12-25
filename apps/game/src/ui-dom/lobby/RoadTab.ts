import { getNextRoadStep, TROPHY_ROAD, type LeagueDef, type RoadStep } from "@piko-arena/core";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { rewardArt, rewardColor, rewardKind, rewardName } from "../cosmeticArt.js";
import { esc, leagueUrl } from "../domUtil.js";
import { ICONS } from "../icons.js";
import type { LobbyHost, LobbyTabView } from "./types.js";

/** The road climbs upwards: the start is at the bottom and the page opens at the player's spot. */
export class RoadTab implements LobbyTabView {
  constructor(private readonly host: LobbyHost) {}

  private renderStep(step: RoadStep): string {
    const { bestTrophies, roadClaimed } = gameSession.progress;
    const claimed = roadClaimed.includes(step.id);
    const reached = bestTrophies >= step.trophies;
    const isNext = getNextRoadStep(gameSession.progress)?.id === step.id;
    const state = claimed ? "claimed" : reached ? "ready" : "locked";

    const action = claimed
      ? `<span class="road-done">${ICONS.check}</span>`
      : reached
        ? `<button class="btn-3d btn-green road-claim" data-claim="${step.id}">${esc(t("road.claim"))}</button>`
        : "";
    const detail = isNext
      ? t("road.left", { n: step.trophies - bestTrophies })
      : step.reward.kind === "coins"
        ? ""
        : rewardKind(step.reward);

    return `
      <div class="road-step ${state} ${isNext ? "next" : ""}" style="--reveal:${rewardColor(step.reward)}">
        <span class="road-node">${step.trophies}</span>
        <div class="road-card">
          <div class="road-art">${rewardArt(step.reward)}</div>
          <div class="road-text"><b>${rewardName(step.reward)}</b><small>${esc(detail)}</small></div>
          ${action}
        </div>
      </div>`;
  }

  private renderGate(league: LeagueDef): string {
    const reached = gameSession.progress.bestTrophies >= league.minTrophies;
    return `
      <div class="road-gate ${esc(league.id)} ${reached ? "" : "locked"}">
        <img src="${leagueUrl(league.id)}" alt="" />
        <b>${esc(t("home.league", { league: t(league.nameKey) }))}</b>
        <span>${ICONS.trophy} ${league.minTrophies}</span>
      </div>`;
  }

  public render(): string {
    const rows = [
      ...gameSession.config.run.leagues.map((l) => ({ at: l.minTrophies - 0.5, html: this.renderGate(l) })),
      ...TROPHY_ROAD.map((s) => ({ at: s.trophies, html: this.renderStep(s) })),
    ].sort((a, b) => b.at - a.at);

    return `
      <div class="road">${rows.map((r) => r.html).join("")}</div>
      <div class="road-note">${esc(t("league.floor_note"))}</div>
    `;
  }

  public onOpen(root: HTMLElement): void {
    const spot = root.querySelector(".road-step.ready:last-of-type") ?? root.querySelector(".road-step.next");
    spot?.scrollIntoView({ block: "center" });
  }

  public bind(root: HTMLElement): void {
    root.querySelectorAll<HTMLButtonElement>("[data-claim]").forEach((btn) => {
      btn.addEventListener("click", () => {
        void this.host.collect({ type: "road", id: btn.dataset.claim! }, t("nav.road"));
      });
    });
  }
}
