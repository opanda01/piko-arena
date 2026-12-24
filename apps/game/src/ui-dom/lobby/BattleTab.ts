import { getClaimableRoadSteps, getNextRoadStep, TROPHY_ROAD } from "@piko-arena/core";
import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { islandSpot, paintIsland } from "../../view/island.js";
import { rewardArt, rewardName } from "../cosmeticArt.js";
import { esc, unitAssetUrl } from "../domUtil.js";
import { ICONS } from "../icons.js";
import type { LobbyHost, LobbyTab, LobbyTabView } from "./types.js";

/** Where board slots stand on the island, and how large: the back row comes first in the DOM. */
const SQUAD_SPOTS = [
  { slot: 2, u: 0.36, v: 0.6, size: 23 },
  { slot: 3, u: 0.64, v: 0.6, size: 23 },
  { slot: 0, u: 0.17, v: 0.96, size: 27 },
  { slot: 1, u: 0.83, v: 0.96, size: 27 },
] as const;

export class BattleTab implements LobbyTabView {
  private island = { key: "", url: "" };

  constructor(private readonly host: LobbyHost) {}

  private islandUrl(): string {
    const theme = gameSession.activeTheme;
    const { banner } = gameSession.progress.equipped;
    const key = `${theme}:${banner}`;
    if (this.island.key !== key) {
      this.island = { key, url: paintIsland(theme, banner).toDataURL("image/webp", 0.92) };
    }
    return this.island.url;
  }

  private renderSquad(): string {
    return SQUAD_SPOTS.map(({ slot, u, v, size }) => {
      const unit = gameSession.lastTeam[slot];
      if (!unit) return "";
      const { left, top } = islandSpot(u, v);
      return `
        <button class="island-hero" data-squad="${esc(unit.unitId)}"
          style="left:${left}%;top:${top}%;width:${size}%;animation-delay:-${slot * 0.55}s;"
          aria-label="${esc(t(`unit.${unit.unitId}.name`))}">
          <img src="${unitAssetUrl(unit.unitId)}" alt="" draggable="false" />
          ${unit.star > 1 ? `<span class="island-stars">${ICONS.star.repeat(unit.star)}</span>` : ""}
        </button>`;
    }).join("");
  }

  private renderNotices(): string {
    if (gameSession.practiceMode) {
      return `<button class="home-notice" data-action="reconnect">${ICONS.refresh} ${esc(t("practice.badge"))}</button>`;
    }
    if (gameSession.canLinkAccount()) {
      return `<button class="home-notice" data-action="save-progress">${ICONS.cloud} ${esc(t("auth.save_progress_cta"))}</button>`;
    }
    return "";
  }

  private renderNextReward(): string {
    const { progress, trophies } = gameSession;
    const ready = getClaimableRoadSteps(progress);
    if (ready[0]) {
      return `
        <button class="next-reward ready" data-tab-link="road">
          <span class="next-art">${rewardArt(ready[0].reward)}</span>
          <b>${esc(t("home.reward_ready", { n: ready.length }))}</b>
        </button>`;
    }
    const next = getNextRoadStep(progress);
    if (!next) return "";
    const from = TROPHY_ROAD.filter((s) => s.trophies < next.trophies).at(-1)?.trophies ?? 0;
    const percent = ((trophies - from) / (next.trophies - from)) * 100;
    return `
      <button class="next-reward" data-tab-link="road">
        <span class="next-text">${esc(t("home.next_reward"))}: <b>${rewardName(next.reward)}</b></span>
        <span class="next-bar"><i style="width:${Math.max(0, Math.min(100, percent))}%"></i><span>${trophies}/${next.trophies}</span></span>
        <span class="next-art">${rewardArt(next.reward)}</span>
      </button>`;
  }

  public render(): string {
    const league = gameSession.getCurrentLeague();
    return `
      <div class="home">
        <div class="home-title">
          <div class="home-league ${esc(league.id)}">${esc(t("home.league", { league: t(league.nameKey) }))}</div>
          <button class="home-nick" data-action="reroll-nick" aria-label="${esc(t("home.reroll_nick"))}">
            ${esc(gameSession.nickname)} ${ICONS.refresh}
          </button>
          ${this.renderNotices()}
        </div>

        <div class="island-stage">
          <div class="island">
            <img class="island-img" src="${this.islandUrl()}" alt="" draggable="false" />
            ${this.renderSquad()}
          </div>
        </div>

        ${this.renderNextReward()}

        <div class="play-row">
          <button class="btn-3d btn-primary btn-play-giant" data-play="arena">${esc(t("home.battle"))}</button>
          <button class="btn-3d btn-purple btn-daily" data-play="daily" ${gameSession.practiceMode ? "disabled" : ""}>
            ${ICONS.bolt}
            <span>${esc(t("home.daily"))}</span>
            <small>${gameSession.getTodayDailyBest()}/${gameSession.config.run.targetWins}</small>
          </button>
        </div>
      </div>
    `;
  }

  public bind(root: HTMLElement): void {
    root.querySelectorAll<HTMLButtonElement>("[data-play]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playBattleStart();
        this.host.cb.onPlay(btn.dataset.play as "arena" | "daily");
      });
    });

    root.querySelectorAll<HTMLButtonElement>("[data-tab-link]").forEach((btn) => {
      btn.addEventListener("click", () => this.host.goTo(btn.dataset.tabLink as LobbyTab));
    });

    root.querySelectorAll<HTMLButtonElement>("[data-squad]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playBuy();
        this.host.modals.openHeroDetail(gameSession.getUnitDef(btn.dataset.squad!));
      });
    });

    root.querySelector("[data-action='reroll-nick']")?.addEventListener("click", async () => {
      const name = await gameSession.rerollSafeNickname();
      sfx.playReroll();
      this.host.render();
      this.host.showToast(t("lobby.new_nick", { name }));
    });

    root.querySelector("[data-action='reconnect']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.host.cb.onReconnect();
    });

    root.querySelector("[data-action='save-progress']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.host.cb.onOpenSettings();
    });
  }
}
