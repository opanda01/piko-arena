import { getClaimableRoadSteps, getNextRoadStep, TROPHY_ROAD } from "@piko-arena/core";
import { sfx } from "../audio/sfx.js";
import { t } from "../i18n/index.js";
import { gameSession, type RunEndSummary } from "../state/gameSession.js";
import { rewardArt } from "./cosmeticArt.js";
import { chestUrl, esc, unitAssetUrl } from "./domUtil.js";
import { ICONS } from "./icons.js";
import { countUp, revealLeague, revealMastery, revealRewards } from "./RewardReveal.js";
import { playVictoryEffect } from "./victoryEffects.js";

export interface RunEndCallbacks {
  onLobby: () => void;
  onPlayAgain: () => void;
}

/** One crown per won battle, filling up to the run's target. */
export function renderCrowns(wins: number, target: number, justWon = false): string {
  return `<div class="crowns">${Array.from({ length: target }, (_, i) => {
    const won = i < wins ? "won" : "";
    const fresh = justWon && i === wins - 1 ? "fresh" : "";
    return `<span class="${won} ${fresh}" style="--i:${i}">${ICONS.crown}</span>`;
  }).join("")}</div>`;
}

/** Full-screen end of a run: result, trophies towards the next reward, then the chest. */
export class RunEndView {
  private busy = false;
  private trophiesShown = false;
  private unsubscribe: () => void;

  constructor(
    private readonly slot: HTMLElement,
    private readonly summary: RunEndSummary,
    private readonly cb: RunEndCallbacks
  ) {
    this.unsubscribe = gameSession.onStateChange(() => {
      if (!this.busy) this.render();
    });
    this.render();
    if (summary.outcome === "victory") {
      playVictoryEffect(slot, gameSession.progress.equipped.victory);
    }
  }

  private renderTrophies(): string {
    const s = this.summary;
    if (s.practice) return `<div class="run-end-note">${esc(t("practice.result_note"))}</div>`;
    // Nothing is certain before the server has counted the run
    if (s.verificationStatus === "failed" || s.verificationStatus === "lost") return "";
    if (s.mode === "daily") {
      return `<div class="run-end-note">${esc(t("result.daily_best", { best: s.dailyBestWins }))}</div>`;
    }

    const next = getNextRoadStep(gameSession.progress);
    const from = TROPHY_ROAD.filter((r) => next && r.trophies < next.trophies).at(-1)?.trophies ?? 0;
    const percent = next ? ((s.newTrophies - from) / (next.trophies - from)) * 100 : 100;
    const ready = getClaimableRoadSteps(gameSession.progress).length;
    const delta = s.newTrophies - s.previousTrophies;

    return `
      <div class="run-end-trophies">
        <div class="run-end-total">
          ${ICONS.trophy}<b data-trophies>${this.trophiesShown ? s.newTrophies : s.previousTrophies}</b>
          ${delta === 0 ? "" : `<em class="${delta < 0 ? "minus" : ""}">${delta > 0 ? "+" : ""}${delta}</em>`}
        </div>
        ${
          next
            ? `<div class="next-bar"><i style="width:${Math.max(4, Math.min(100, percent))}%"></i><span>${next.trophies}</span></div>
               <div class="next-art">${rewardArt(next.reward)}</div>`
            : ""
        }
      </div>
      ${ready > 0 ? `<div class="run-end-note good">${esc(t("result.road_ready", { n: ready }))}</div>` : ""}
      ${s.floorSaved ? `<div class="run-end-note">${esc(t("result.floor_saved"))}</div>` : ""}
    `;
  }

  private renderChest(): string {
    const s = this.summary;
    if (s.practice) return "";
    if (s.verificationStatus === "lost") {
      return `<div class="run-end-note">${esc(t("result.lost"))}</div>`;
    }
    if (s.verificationStatus === "failed") {
      return `
        <div class="run-end-note">${esc(t("result.send_failed"))}</div>
        <button class="btn-3d btn-gold run-end-retry" data-action="retry-verify">${esc(t("result.send_again"))}</button>`;
    }
    const waiting = s.verificationStatus === "verifying";
    const label = s.chestOpened
      ? `+${s.chest.coins} ${ICONS.coin}`
      : esc(t(waiting ? "result.sending" : "chest.tap"));
    return `
      <button class="run-end-chest ${s.chestOpened ? "opened" : "ready"}"
        data-action="open-chest" ${waiting || s.chestOpened ? "disabled" : ""}>
        <img src="${chestUrl(s.chest.tier, s.chestOpened)}" alt="" />
        <b>${esc(t(s.chest.nameKey))}</b>
        <span>${label}</span>
      </button>`;
  }

  private render(): void {
    const s = this.summary;
    const waiting = s.verificationStatus === "verifying";
    const { targetWins, trophyDeltaByWins } = gameSession.config.run;
    // Enough wins for trophies is a success, even when the last battle was lost
    const good = (trophyDeltaByWins[s.wins] ?? 0) > 0;
    const title = t(
      s.mode === "daily"
        ? "result.daily_title"
        : `result.${s.outcome === "victory" ? "victory" : good ? "good" : "defeat"}`
    );
    const team = gameSession.run.board.filter((u) => u !== null);

    this.slot.innerHTML = `
      <div class="run-end ${s.mode === "daily" ? "daily" : good ? "win" : "loss"}">
        <div class="reveal-rays"></div>
        <h2 class="run-end-title">${esc(title)}</h2>
        ${renderCrowns(s.wins, targetWins)}
        <div class="run-end-team">
          ${team.map((u) => `<img src="${unitAssetUrl(u.unitId)}" alt="" />`).join("")}
        </div>
        ${this.renderTrophies()}
        ${this.renderChest()}
        <div class="run-end-actions">
          <button class="btn-3d btn-navy" data-action="go-lobby" ${waiting ? "disabled" : ""}>${esc(t("result.lobby"))}</button>
          <button class="btn-3d btn-primary" data-action="play-again" ${waiting ? "disabled" : ""}>${esc(t("result.play_again"))}</button>
        </div>
      </div>
    `;

    const counter = this.slot.querySelector<HTMLElement>("[data-trophies]");
    if (counter && !waiting && !this.trophiesShown) {
      this.trophiesShown = true;
      countUp(counter, s.previousTrophies, s.newTrophies, 900);
    }

    const on = (action: string, handler: () => void) =>
      this.slot.querySelector(`[data-action='${action}']`)?.addEventListener("click", handler);
    on("retry-verify", () => {
      sfx.playBuy();
      void gameSession.verifyFinishedRun();
    });
    on("open-chest", () => void this.openChest());
    on("go-lobby", () => void this.leave(this.cb.onLobby));
    on("play-again", () => void this.leave(this.cb.onPlayAgain));
  }

  private async openChest(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    sfx.playChestShake();
    const s = this.summary;
    const coins = await gameSession.openPendingChest();
    if (coins > 0) {
      await revealRewards({
        title: t(s.chest.nameKey),
        container: { kind: "chest", tier: s.chest.tier },
        rewards: [{ kind: "coins", amount: coins }],
      });
      await this.revealGrowth();
    }
    this.busy = false;
    this.render();
  }

  private async revealGrowth(): Promise<void> {
    const s = this.summary;
    await revealMastery(s.masteryUps);
    if (s.promoted) await revealLeague(s.newLeague.id, t(s.newLeague.nameKey));
  }

  /** The chest is never lost: leaving without opening it collects the coins silently. */
  private async leave(next: () => void): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const s = this.summary;
    if (!s.practice && !s.chestOpened && s.verificationStatus === "verified") {
      await gameSession.openPendingChest();
      await this.revealGrowth();
    }
    this.unsubscribe();
    sfx.playBuy();
    this.slot.innerHTML = "";
    next();
  }
}
