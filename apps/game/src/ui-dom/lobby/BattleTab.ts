import {
  BOX_COINS,
  BOX_ODDS_BP,
  DAILY_BOXES,
  getClaimableRoadSteps,
  getNextRoadStep,
  getQuest,
  TROPHY_ROAD,
  type Rarity,
} from "@piko-arena/core";
import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { islandSpot } from "../../view/island.js";
import { islandFlags, islandUrl, RARITY_COLORS, rewardArt, rewardName } from "../cosmeticArt.js";
import { boxUrl, esc, leagueUrl, unitAssetUrl } from "../domUtil.js";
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
  constructor(private readonly host: LobbyHost) {}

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

  /** The day's first three wins each fill one slot; boxes left from earlier days stay openable. */
  private renderBoxes(): string {
    const { boxes, daily } = gameSession.progress;
    const earned = Math.min(DAILY_BOXES, daily.wins);
    const opened = Math.max(0, earned - boxes);
    const box = `<img class="box-art" src="${boxUrl("common")}" alt="" />`;
    const slots = Array.from({ length: DAILY_BOXES }, (_, i) => {
      if (i < opened) return `<span class="box-slot opened">${ICONS.check}</span>`;
      if (i < opened + boxes) {
        const more = i === DAILY_BOXES - 1 ? boxes - (DAILY_BOXES - 1 - opened) : 1;
        return `
          <button class="box-slot ready" data-action="open-box">
            ${box}<b>${esc(t("box.open"))}</b>${more > 1 ? `<em class="badge">${more}</em>` : ""}
          </button>`;
      }
      return `<span class="box-slot">${box}<b>${esc(t("box.wins_left", { n: i + 1 - daily.wins }))}</b></span>`;
    }).join("");
    return `
      <div class="box-row">
        ${slots}
        <button class="box-info" data-action="box-info" aria-label="${esc(t("box.odds_title"))}">?</button>
      </div>`;
  }

  private readyQuests(): number {
    return gameSession.progress.daily.quests.filter((q) => {
      const quest = getQuest(q.id);
      return quest && !q.claimed && q.progress >= quest.target;
    }).length;
  }

  private openQuests(): void {
    const rows = gameSession.progress.daily.quests.flatMap((state) => {
      const quest = getQuest(state.id);
      if (!quest) return [];
      const done = state.progress >= quest.target;
      const right = state.claimed
        ? `<span class="quest-done">${ICONS.check}</span>`
        : done
          ? `<button class="btn-3d btn-green road-claim" data-quest="${esc(state.id)}">${esc(t("road.claim"))}</button>`
          : "";
      return `
        <div class="quest-row ${state.claimed ? "claimed" : ""}">
          <span class="quest-coins">${ICONS.coin}<b>${quest.coins}</b></span>
          <div>
            <b>${esc(t(`quest.${state.id}`, { n: quest.target }))}</b>
            <span class="next-bar"><i style="width:${(state.progress / quest.target) * 100}%"></i><span>${state.progress}/${quest.target}</span></span>
          </div>
          ${right}
        </div>`;
    });
    const body = this.host.modals.openSheet(
      t("quest.title"),
      `${rows.join("")}<p class="sheet-text">${esc(t("quest.about"))}</p>`
    );
    body.querySelectorAll<HTMLButtonElement>("[data-quest]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await this.host.collect({ type: "quest", id: btn.dataset.quest! }, t("quest.title"));
        this.openQuests();
      });
    });
  }

  private openBoxInfo(): void {
    const rows = (Object.keys(BOX_ODDS_BP) as Rarity[])
      .map((rarity) => {
        const coins = t("reward.coins", { n: BOX_COINS[rarity] });
        const content = rarity === "epic" || rarity === "legendary" ? t("box.item_or", { coins }) : coins;
        return `
          <div class="odds-row" style="--reveal:${RARITY_COLORS[rarity]}">
            <img class="box-art" src="${boxUrl(rarity)}" alt="" />
            <div><b>${esc(t(`rarity.${rarity}`))}</b><small>${esc(content)}</small></div>
            <strong>%${BOX_ODDS_BP[rarity] / 100}</strong>
          </div>`;
      })
      .join("");
    this.host.modals.openSheet(t("box.odds_title"), `<p class="sheet-text">${esc(t("box.about"))}</p>${rows}`);
  }

  private renderPlayButtons(): string {
    const { practiceMode, config } = gameSession;
    const target = config.run.targetWins;
    const arena = gameSession.getOpenRun("arena");
    const daily = practiceMode ? null : gameSession.getOpenRun("daily");
    return `
      <div class="play-row">
        <button class="btn-3d btn-primary btn-play-giant ${arena ? "resume" : ""}" data-play="arena">
          <span>${esc(t(arena ? "home.resume" : "home.battle"))}</span>
          ${arena ? `<small>${ICONS.crown}${arena.wins}/${target} ${ICONS.heartFull}${arena.lives}</small>` : ""}
        </button>
        <button class="btn-3d btn-purple btn-daily" data-play="daily" ${practiceMode ? "disabled" : ""}>
          ${ICONS.bolt}
          <span>${esc(t("home.daily"))}</span>
          <small>${daily ? esc(t("home.resume_short")) : `${gameSession.getTodayDailyBest()}/${target}`}</small>
        </button>
      </div>`;
  }

  public render(): string {
    const league = gameSession.getCurrentLeague();
    const readyQuests = this.readyQuests();
    return `
      <div class="home">
        <div class="home-title">
          <div class="home-league ${esc(league.id)}">
            <img src="${leagueUrl(league.id)}" alt="" />${esc(t("home.league", { league: t(league.nameKey) }))}
          </div>
          <button class="home-nick" data-action="reroll-nick" aria-label="${esc(t("home.reroll_nick"))}">
            ${esc(gameSession.nickname)} ${ICONS.refresh}
          </button>
          ${this.renderNotices()}
        </div>

        <div class="island-stage">
          <div class="island">
            <img class="island-img" src="${islandUrl(gameSession.activeTheme)}" alt="" draggable="false" />
            ${islandFlags(gameSession.progress.equipped.banner)}
            ${this.renderSquad()}
          </div>
          <button class="btn-3d btn-navy btn-quests" data-action="quests">
            ${ICONS.scroll}<span>${esc(t("quest.short"))}</span>
            ${readyQuests > 0 ? `<em class="badge">${readyQuests}</em>` : ""}
          </button>
        </div>

        ${this.renderNextReward()}

        ${this.renderPlayButtons()}

        ${this.renderBoxes()}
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

    root.querySelectorAll("[data-action='open-box']").forEach((btn) => {
      btn.addEventListener("click", () => void this.host.collect({ type: "box" }, t("box.name"), "box"));
    });
    root.querySelector("[data-action='quests']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.openQuests();
    });
    root.querySelector("[data-action='box-info']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.openBoxInfo();
    });

    root.querySelectorAll<HTMLButtonElement>("[data-squad]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playBuy();
        this.host.modals.openHeroDetail(gameSession.getUnitDef(btn.dataset.squad!));
      });
    });

    root.querySelector("[data-action='reroll-nick']")?.addEventListener("click", async () => {
      const name = await gameSession.rerollNickname();
      sfx.playReroll();
      this.host.render();
      this.host.showToast(name ? t("lobby.new_nick", { name }) : t("auth.action_failed"));
    });

    root.querySelector("[data-action='reconnect']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.host.cb.onReconnect();
    });

    root.querySelector("[data-action='save-progress']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.host.cb.onSaveProgress();
    });
  }
}
