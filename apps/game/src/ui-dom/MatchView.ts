import { BATTLE_EMOTES, type BattleResult, type ZoneRef } from "@piko-arena/core";
import { gameSession, type RunEndSummary } from "../state/gameSession.js";
import { getCoachHint, type CoachHint } from "../state/firstRun.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { haptics } from "../services/haptics.js";
import type { ArenaScene } from "../scenes/ArenaScene.js";
import { getEmoteIcon, getRoleMeta, ICONS } from "./icons.js";
import { esc, unitAssetUrl } from "./domUtil.js";
import { WORLD_WIDTH } from "../view/viewport.js";

export interface MatchCallbacks {
  onOpenSettings: () => void;
  onExitToLobby: () => void;
  onPlayAgain: () => void;
  /** The guided run was won, or the player asked to leave it. */
  onFirstRunEnd: (reason: "won" | "skipped" | "sign_in") => void;
}

export class MatchView {
  private root: HTMLElement;
  private arena: ArenaScene;
  private cb: MatchCallbacks;

  private phase: "shop" | "battle" = "shop";
  private selectedRef: ZoneRef | null = null;
  private logVisible = false;
  private lastEmoteAt = 0;
  private modalActive = false;
  private battleHudSnapshot: { lives: number; wins: number } | null = null;
  private toastTimer?: number;
  /** True once the player has rearranged the board this round. */
  private moved = false;
  /** Survives re-renders so the clock does not jump back to zero behind the result dialog. */
  private battleClock = { tick: 0, overtime: false };

  constructor(root: HTMLElement, arena: ArenaScene, cb: MatchCallbacks) {
    this.root = root;
    this.arena = arena;
    this.cb = cb;

    this.arena.setBridge({
      onBoardMutated: () => {
        this.moved = true;
        this.selectedRef = null;
        this.arena.setSelectionHighlight(null, false);
        this.render();
      },
      onBoardSlotTap: (slot) => this.handleBoardSlotTap(slot),
      onDragSellState: (dragging, unitLabel) => this.updateDragSellBanner(dragging, unitLabel),
      onBoardSold: (_slot, unitName) => {
        this.selectedRef = null;
        this.arena.setSelectionHighlight(null, false);
        this.render();
        this.showToast(`${unitName}: ${t("shop.sold", { gold: gameSession.config.economy.sellRefund })}`);
      },
      onBattleTick: (tick, isOvertime) => this.updateBattleTimer(tick, isOvertime),
      onBattleLog: () => {
        if (this.logVisible) this.refreshLogDom();
      },
      onBattleComplete: (result) => this.showRoundResultModal(result),
    });
  }

  public startShopPhase(): void {
    this.phase = "shop";
    this.selectedRef = null;
    this.moved = false;
    this.logVisible = false;
    this.modalActive = false;
    this.battleHudSnapshot = null;
    this.root.classList.remove("hidden");
    this.root.dataset.phase = "shop";

    const opp = gameSession.getNextOpponent();
    this.arena.enterShop(opp);
    this.render();
    this.syncInsets(280);
  }

  /** Measures the DOM HUD and the active bottom drawer so the battlefield is framed between them. */
  public syncInsets(durationMs: number): void {
    const width = this.root.clientWidth;
    const top = this.root.querySelector<HTMLElement>(".match-top");
    const bottom = this.root.querySelector<HTMLElement>(
      this.phase === "battle" ? ".battle-bar" : ".shop-drawer"
    );
    if (!width || !top || !bottom) return;
    const toWorld = WORLD_WIDTH / width;
    this.arena.setInsets(
      { top: top.offsetHeight * toWorld, bottom: bottom.offsetHeight * toWorld },
      durationMs
    );
  }

  public hide(): void {
    this.root.classList.add("hidden");
    this.root.innerHTML = "";
    this.arena.setIdle();
  }

  public refresh(): void {
    if (!this.root.classList.contains("hidden")) {
      this.render();
      if (this.phase === "shop") {
        this.arena.refreshShopBoard();
      }
    }
  }

  private countOwnedCopies(unitId: string): number {
    let count = 0;
    for (const u of gameSession.run.board) {
      if (u && u.unitId === unitId && u.star === 1) count += 1;
    }
    for (const u of gameSession.run.bench) {
      if (u && u.unitId === unitId && u.star === 1) count += 1;
    }
    return count;
  }

  private render(): void {
    const run = gameSession.run;
    const maxLives = gameSession.config.run.startingLives;
    const targetWins = gameSession.runConfig.run.targetWins;
    const oppName =
      this.phase === "battle"
        ? (gameSession.lastOpponent?.nickname ?? t("battle.opponent"))
        : gameSession.getNextOpponent().nickname;

    const roundNum = this.phase === "battle" ? Math.max(1, run.history.length) : run.round;
    const shownLives =
      this.phase === "battle" && this.battleHudSnapshot ? this.battleHudSnapshot.lives : run.lives;
    const shownWins =
      this.phase === "battle" && this.battleHudSnapshot ? this.battleHudSnapshot.wins : run.wins;

    const heartsHtml = Array.from({ length: maxLives }, (_, i) =>
      i < shownLives ? ICONS.heartFull : ICONS.heartEmpty
    ).join("");

    const synergies = gameSession.getActiveSynergies();
    const synergyHtml =
      synergies.length > 0
        ? synergies
            .slice(0, 4)
            .map((syn) => {
              const meta = getRoleMeta(syn.role);
              const active = syn.activeTier > 0 ? "active" : "";
              return `
                <span class="syn-pill ${active}" title="${esc(t(syn.descKey))}">
                  <span class="syn-dot" style="background:${meta.color};"></span>
                  <span>${esc(t(syn.nameKey))} ${syn.uniqueCount}/${syn.nextThreshold}</span>
                </span>
              `;
            })
            .join("")
        : `<span class="syn-pill">${esc(t("synergy.none"))}</span>`;

    // Bench slots (2)
    const benchHtml = run.bench
      .map((u, idx) => {
        const isSelected =
          this.selectedRef?.zone === "bench" && this.selectedRef.index === idx;
        if (!u) {
          return `
            <button class="bench-slot ${isSelected ? "selected" : ""}" data-bench="${idx}" title="${esc(t("shop.bench_short"))}">
              <span class="bench-empty-plus">+</span>
            </button>
          `;
        }
        const def = gameSession.getUnitDef(u.unitId);
        return `
          <button class="bench-slot occupied ${isSelected ? "selected" : ""}" data-bench="${idx}" title="${esc(t(def.adAnahtari))}">
            ${u.star >= 2 ? `<span class="bench-star">${"★".repeat(u.star)}</span>` : ""}
            <img src="${unitAssetUrl(u.unitId)}" alt="${esc(t(def.adAnahtari))}" />
          </button>
        `;
      })
      .join("");

    // Sell quick button when a board or bench unit is selected
    const hasSelectedUnit =
      this.selectedRef !== null &&
      (this.selectedRef.zone === "board"
        ? run.board[this.selectedRef.index] !== null
        : run.bench[this.selectedRef.index] !== null);

    const sellRefund = gameSession.config.economy.sellRefund;

    // 4 Shop cards
    const copiesFor2 = gameSession.config.merge.copiesFor2Star;
    const cardsHtml = run.shop
      .map((offer, idx) => {
        if (offer.purchased) {
          return `<div class="shop-card sold"></div>`;
        }
        const def = gameSession.getUnitDef(offer.unitId);
        const meta = getRoleMeta(def.rol);
        const canAfford = run.gold >= offer.cost;
        const owned1 = this.countOwnedCopies(def.id);
        const willMerge = owned1 >= copiesFor2 - 1;
        const isPair = !willMerge && owned1 >= 1;

        return `
          <button
            class="shop-card ${canAfford ? "" : "cant-afford"} ${willMerge ? "merge-glow" : ""}"
            data-buy="${idx}"
          >
            <div class="shop-card-top" style="background:${meta.color};">${esc(t(`role.${def.rol}`))}</div>
            ${
              willMerge
                ? `<span class="shop-merge-tag stat-inline">${ICONS.star} ${esc(t("shop.merge_ready"))}</span>`
                : isPair
                  ? `<span class="shop-merge-tag">${esc(t("shop.pair_hint"))}</span>`
                  : ""
            }
            <img class="shop-card-img" src="${unitAssetUrl(def.id)}" alt="${esc(t(def.adAnahtari))}" />
            <div class="shop-card-name">${esc(t(def.adAnahtari))}</div>
            <div class="shop-card-stats">
              <span class="stat-inline" style="color:#dc2626;">${ICONS.heartMini}${def.can}</span>
              <span class="stat-inline" style="color:#d97706;">${ICONS.swordMini}${def.hasar}</span>
            </div>
            <div class="shop-card-price">${ICONS.coin} ${offer.cost}</div>
          </button>
        `;
      })
      .join("");

    const canReroll = run.gold >= gameSession.config.economy.rerollCost;
    const canFight = gameSession.canFight();

    const emotesHtml = BATTLE_EMOTES.map(
      (e) =>
        `<button class="emote-btn" data-emote="${esc(e.id)}" title="${esc(t(e.textKey))}" aria-label="${esc(t(e.textKey))}">${getEmoteIcon(e.id)}</button>`
    ).join("");

    const coach =
      gameSession.firstRunActive && this.phase === "shop"
        ? getCoachHint(run, gameSession.runConfig, this.moved)
        : null;

    this.root.dataset.phase = this.phase;
    this.root.innerHTML = `
      <div class="match-top">
        <div class="hud-bar">
          <div class="hud-round text-stroke">${esc(t("hud.round", { n: roundNum }).toUpperCase())}</div>
          <div class="hud-hearts">${heartsHtml}</div>
          <div class="hud-wins">${ICONS.trophy} <span>${shownWins}/${targetWins}</span></div>
          <div class="hud-opp">
            ${ICONS.fox}
            <span>${esc(oppName)}</span>
          </div>
        </div>

        <div class="hud-subrow">
          <div class="synergy-strip">${synergyHtml}</div>
          <div class="hud-corner-btns">
            ${
              gameSession.firstRunActive
                ? `<button class="have-account-btn" data-action="have-account">${esc(t("first_run.have_account"))}</button>`
                : `<button class="btn-3d btn-navy icon-btn" data-action="home" aria-label="${esc(t("result.lobby"))}">${ICONS.home}</button>
                   <button class="btn-3d btn-navy icon-btn" data-action="menu" aria-label="Settings">${ICONS.settings}</button>`
            }
          </div>
        </div>

        ${
          this.phase === "battle"
            ? `<div class="battle-timer-pill" id="battle-timer"></div>`
            : ""
        }
      </div>

      <div class="match-toast" id="match-toast"></div>

      <div class="sell-drop-banner" id="sell-drop-banner">
        ${ICONS.trash}
        <span id="sell-drop-label">${esc(t("shop.sell_hint"))}</span>
      </div>

      <div class="log-overlay ${this.logVisible ? "" : "hidden"}" id="battle-log-panel">
        <div class="log-head">
          <span>${esc(t("battle.log_title"))}</span>
          <button class="modal-close" data-action="close-log">${ICONS.close}</button>
        </div>
        <div class="log-body" id="battle-log-body"></div>
      </div>

      <div id="match-modal-slot"></div>

      <div class="match-bottom-stack">
        <!-- Sliding Shop Drawer -->
        <section class="shop-drawer" aria-label="Shop" data-coach="${coach?.step ?? ""}">
          ${coach ? this.renderCoach(coach) : ""}
          <div class="shop-top-bar">
            <div class="bench-strip">
              <span class="bench-label">${esc(t("shop.bench_short"))}</span>
              ${benchHtml}
            </div>

            <div class="shop-gold-notch">
              ${ICONS.coin}
              <span>${run.gold}</span>
            </div>

            <div class="selected-unit-actions">
              ${
                hasSelectedUnit
                  ? `<button class="btn-3d btn-red sell-mini-btn" data-action="sell-selected">${ICONS.trash} ${esc(t("shop.sell", { gold: sellRefund }))}</button>`
                  : `<span style="width:44px;display:inline-block;"></span>`
              }
            </div>
          </div>

          <div class="shop-cards">
            ${cardsHtml}
            ${coach?.card !== undefined ? `<span class="coach-hand" style="left:${(coach.card + 0.5) * 25}%;">${ICONS.hand}</span>` : ""}
          </div>

          <div class="shop-actions">
            <button class="btn-3d btn-blue btn-reroll" data-action="reroll" ${canReroll ? "" : "disabled"}>
              ${ICONS.dice}
              <span>${gameSession.config.economy.rerollCost}</span>
            </button>
            <button class="btn-3d btn-primary btn-fight" data-action="fight" ${canFight ? "" : "disabled"}>
              ${ICONS.swords} ${esc(t("shop.fight"))}
            </button>
            ${coach?.step === "fight" ? `<span class="coach-hand" style="left:64%;">${ICONS.hand}</span>` : ""}
          </div>
        </section>

        <!-- Sliding Battle Bar + 4 Child-Safe Emotes -->
        <section class="battle-bar" aria-label="Battle controls">
          <div class="emote-row">${emotesHtml}</div>
          <div class="battle-controls">
            <button class="btn-3d btn-navy" data-action="speed" id="btn-speed">${ICONS.fastForward} <span>${gameSession.battleSpeed}x</span></button>
            <button class="btn-3d btn-navy" data-action="toggle-log">${ICONS.scrollLog} <span>${esc(t("battle.log_toggle"))}</span></button>
            <button class="btn-3d btn-blue" data-action="skip">${ICONS.skipEnd} <span>${esc(t("battle.skip"))}</span></button>
          </div>
        </section>
      </div>
    `;

    this.bindEvents();
    if (this.phase === "battle") {
      this.updateBattleTimer(this.battleClock.tick, this.battleClock.overtime);
    }
    if (this.logVisible) {
      this.refreshLogDom();
    }
  }

  private renderCoach({ step }: CoachHint): string {
    return `
      <div class="coach" role="status">
        <img class="coach-guide" src="${unitAssetUrl("sifaci")}" alt="" />
        <div>
          <div class="coach-text">${esc(t(`first_run.${step}`))}</div>
          <button class="coach-skip" data-action="coach-skip">${esc(t("first_run.skip"))}</button>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.root.querySelector("[data-action='coach-skip']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.cb.onFirstRunEnd("skipped");
    });
    this.root.querySelector("[data-action='have-account']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.cb.onFirstRunEnd("sign_in");
    });

    this.root.querySelector("[data-action='home']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.showReturnToLobbyConfirm();
    });

    this.root.querySelector("[data-action='menu']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.cb.onOpenSettings();
    });

    // Bench tap
    this.root.querySelectorAll<HTMLButtonElement>("[data-bench]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.bench);
        this.handleBenchTap(idx);
      });
    });

    // Quick sell selected unit
    this.root.querySelector("[data-action='sell-selected']")?.addEventListener("click", () => {
      if (!this.selectedRef) return;
      const ok = gameSession.sell(this.selectedRef);
      if (ok) {
        sfx.playSell();
        this.selectedRef = null;
        this.arena.setSelectionHighlight(null, false);
        this.arena.refreshShopBoard();
        this.render();
        this.showToast(t("shop.sold", { gold: gameSession.config.economy.sellRefund }));
      }
    });

    // Buy card
    this.root.querySelectorAll<HTMLButtonElement>("[data-buy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const offerIdx = Number(btn.dataset.buy);
        this.handleBuy(offerIdx);
      });
    });

    // Reroll
    this.root.querySelector("[data-action='reroll']")?.addEventListener("click", () => {
      if (gameSession.reroll()) {
        sfx.playReroll();
        this.render();
      } else {
        this.showToast(t("shop.no_gold"));
      }
    });

    // Fight! (Seamless drawer transition on the exact same ArenaScene!)
    this.root.querySelector("[data-action='fight']")?.addEventListener("click", () => {
      if (!gameSession.canFight()) {
        this.showToast(t("shop.need_unit"));
        return;
      }
      sfx.playBattleStart();
      this.selectedRef = null;
      this.phase = "battle";
      this.logVisible = false;
      this.modalActive = false;
      // Snapshot pre-battle lives/wins so the HUD doesn't spoil the outcome during replay
      this.battleHudSnapshot = {
        lives: gameSession.run.lives,
        wins: gameSession.run.wins,
      };

      this.battleClock = { tick: 0, overtime: false };
      const result = gameSession.startBattle();
      this.render();
      this.syncInsets(440);
      this.arena.startBattle(result);
    });

    // Battle controls
    this.root.querySelector("[data-action='speed']")?.addEventListener("click", () => {
      const next = gameSession.cycleSpeed();
      sfx.playBuy();
      const span = this.root.querySelector<HTMLElement>("#btn-speed span");
      if (span) span.textContent = `${next}x`;
    });

    this.root.querySelector("[data-action='toggle-log']")?.addEventListener("click", () => {
      this.logVisible = !this.logVisible;
      sfx.playBuy();
      const panel = this.root.querySelector<HTMLElement>("#battle-log-panel");
      panel?.classList.toggle("hidden", !this.logVisible);
      if (this.logVisible) this.refreshLogDom();
    });

    this.root.querySelector("[data-action='close-log']")?.addEventListener("click", () => {
      this.logVisible = false;
      this.root.querySelector<HTMLElement>("#battle-log-panel")?.classList.add("hidden");
    });

    this.root.querySelector("[data-action='skip']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.arena.skipBattle();
    });

    // Child-safe emotes
    this.root.querySelectorAll<HTMLButtonElement>("[data-emote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const now = performance.now();
        if (now - this.lastEmoteAt < 750) return;
        this.lastEmoteAt = now;
        const emote = BATTLE_EMOTES.find((e) => e.id === btn.dataset.emote);
        if (!emote) return;
        sfx.playBuy();
        this.arena.spawnEmoteBubble("A", t(emote.textKey));

        if (Math.random() < 0.5) {
          window.setTimeout(() => {
            if (this.phase !== "battle" || this.modalActive) return;
            const reply = BATTLE_EMOTES[Math.floor(Math.random() * BATTLE_EMOTES.length)]!;
            this.arena.spawnEmoteBubble("B", t(reply.textKey));
          }, 680);
        }
      });
    });
  }

  private handleBuy(offerIndex: number): void {
    const beforeBoard = gameSession.run.board.map((u) => (u ? `${u.unitId}_${u.star}` : null));
    const res = gameSession.buy(offerIndex);
    if (!res.ok) {
      sfx.playSell();
      this.showToast(res.reason === "insufficient_gold" ? t("shop.no_gold") : t("shop.board_full"));
      return;
    }

    this.selectedRef = null;
    this.arena.setSelectionHighlight(null, false);

    // Find which board slot changed for pop animation
    let changedSlot: number | undefined;
    for (let i = 0; i < 4; i++) {
      const u = gameSession.run.board[i];
      const cur = u ? `${u.unitId}_${u.star}` : null;
      if (cur && cur !== beforeBoard[i]) {
        changedSlot = i;
        break;
      }
    }

    this.arena.refreshShopBoard(changedSlot);
    this.render();

    if (res.merges.length > 0) {
      const topMerge = res.merges[res.merges.length - 1]!;
      sfx.playMerge(topMerge.newStar);
      haptics.play("merge");
      const unitDef = gameSession.getUnitDef(topMerge.unitId);
      this.showToast(
        t("shop.merged", { unit: t(unitDef.adAnahtari), star: topMerge.newStar })
      );
      const mergeSlot = gameSession.run.board.findIndex(
        (u) => u && u.unitId === topMerge.unitId && u.star === topMerge.newStar
      );
      if (mergeSlot >= 0) {
        this.arena.playMergeBurst(mergeSlot, topMerge.newStar);
      }
    } else {
      sfx.playBuy();
      haptics.play("tap");
    }
  }

  private handleBenchTap(benchIndex: number): void {
    if (this.phase !== "shop") return;
    const benchUnit = gameSession.run.bench[benchIndex];

    // If a board unit is selected, move/swap it to this bench slot
    if (this.selectedRef && this.selectedRef.zone === "board") {
      gameSession.move(this.selectedRef, { zone: "bench", index: benchIndex });
      sfx.playBuy();
      this.selectedRef = null;
      this.arena.setSelectionHighlight(null, false);
      this.arena.refreshShopBoard();
      this.render();
      return;
    }

    // If another bench slot is selected, swap bench slots
    if (this.selectedRef && this.selectedRef.zone === "bench") {
      if (this.selectedRef.index === benchIndex) {
        this.selectedRef = null;
        this.arena.setSelectionHighlight(null, false);
        this.render();
        return;
      }
      gameSession.move(this.selectedRef, { zone: "bench", index: benchIndex });
      sfx.playBuy();
      this.selectedRef = null;
      this.arena.setSelectionHighlight(null, false);
      this.render();
      return;
    }

    if (!benchUnit) return;

    this.selectedRef = { zone: "bench", index: benchIndex };
    this.arena.setSelectionHighlight(null, true);
    sfx.playBuy();
    this.render();
    this.showToast(t("shop.bench_hint"));
  }

  private handleBoardSlotTap(slot: number): void {
    if (this.phase !== "shop") return;

    // If a bench or another board unit is selected, move/swap directly into this board slot
    if (this.selectedRef) {
      if (this.selectedRef.zone === "board" && this.selectedRef.index === slot) {
        this.selectedRef = null;
        this.arena.setSelectionHighlight(null, false);
        this.render();
        return;
      }
      gameSession.move(this.selectedRef, { zone: "board", index: slot });
      this.moved = true;
      sfx.playBuy();
      this.selectedRef = null;
      this.arena.setSelectionHighlight(null, false);
      this.arena.refreshShopBoard(slot);
      this.render();
      return;
    }

    if (gameSession.run.board[slot]) {
      this.selectedRef = { zone: "board", index: slot };
      this.arena.setSelectionHighlight(slot, false);
      sfx.playBuy();
      this.render();
    }
  }

  private updateDragSellBanner(dragging: boolean, unitLabel?: string): void {
    const banner = this.root.querySelector<HTMLElement>("#sell-drop-banner");
    const label = this.root.querySelector<HTMLElement>("#sell-drop-label");
    if (!banner) return;
    banner.classList.toggle("active", dragging);
    if (label && dragging) {
      label.textContent = unitLabel
        ? `${unitLabel} — ${t("shop.sell", { gold: gameSession.config.economy.sellRefund })}`
        : t("shop.sell_hint");
    }
  }

  private updateBattleTimer(tick: number, isOvertime: boolean): void {
    this.battleClock = { tick, overtime: isOvertime };
    const el = this.root.querySelector<HTMLElement>("#battle-timer");
    if (!el) return;
    const sec = (tick / gameSession.config.battle.ticksPerSecond).toFixed(1);
    const maxSec = Math.round(
      gameSession.config.battle.maxTicks / gameSession.config.battle.ticksPerSecond
    );
    el.innerHTML = isOvertime
      ? `${ICONS.bolt} ${esc(t("battle.overtime"))} ${sec}s`
      : `${sec}s / ${maxSec}s`;
    el.classList.toggle("overtime", isOvertime);
  }

  private refreshLogDom(): void {
    const body = this.root.querySelector<HTMLElement>("#battle-log-body");
    if (!body) return;
    const lines = this.arena.getBattleLogs();
    body.textContent = lines.slice(-40).join("\n");
    body.scrollTop = body.scrollHeight;
  }

  private showToast(msg: string): void {
    const el = this.root.querySelector<HTMLElement>("#match-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove("show");
    }, 1850);
  }

  private showRoundResultModal(result: BattleResult): void {
    if (this.modalActive) return;
    this.modalActive = true;
    this.battleHudSnapshot = null;
    this.render();

    if (result.winner === "A") {
      sfx.playVictory();
      haptics.play("victory");
    } else if (result.winner === "B") {
      sfx.playDefeat();
      haptics.play("defeat");
    }

    const headClass = result.winner === "A" ? "win" : result.winner === "B" ? "loss" : "draw";
    const titleKey =
      result.winner === "A"
        ? "battle.win"
        : result.winner === "B"
          ? "battle.loss"
          : "battle.draw";

    let mvpUnitId = "";
    let mvpSide = "";
    let mvpDmg = 0;
    for (const [actorId, dmg] of Object.entries(result.summary.damageDealtByActor)) {
      if (dmg > mvpDmg) {
        mvpDmg = dmg;
        const parts = actorId.split("_");
        mvpSide = parts[0] === "A" ? t("battle.you") : t("battle.opponent");
        mvpUnitId = parts.slice(2).join("_");
      }
    }

    const mvpHtml = mvpUnitId
      ? `
        <div class="mvp-box">
          <img src="${unitAssetUrl(mvpUnitId)}" alt="" />
          <div class="mvp-info stat-inline" style="gap:6px;">
            ${ICONS.trophy} ${esc(t("battle.mvp", { unit: `${mvpSide}: ${t(`unit.${mvpUnitId}.name`)}`, dmg: mvpDmg }))}
          </div>
        </div>
      `
      : "";

    const slot = this.root.querySelector<HTMLElement>("#match-modal-slot");
    if (!slot) return;

    slot.innerHTML = `
      <div class="modal-backdrop">
        <div class="cartoon-modal">
          <div class="modal-head ${headClass}" style="justify-content:center;">
            <h2 class="modal-title text-stroke" style="font-size:28px;">${esc(t(titleKey))}</h2>
          </div>
          <div class="modal-body">
            <div class="result-reason">${esc(t(`battle.reason_${result.reason}`))}</div>
            ${mvpHtml}
            <div class="hp-compare">
              <div class="hp-pill" style="color:#15803d;">${esc(t("battle.you"))}: ${Math.round(result.teamAHpBp / 100)}%</div>
              <div class="hp-pill" style="color:#b91c1c;">${esc(t("battle.opponent"))}: ${Math.round(result.teamBHpBp / 100)}%</div>
            </div>
            <button class="btn-3d btn-primary" style="height:52px;font-size:20px;" data-action="continue">
              ${esc(t("battle.continue"))}
            </button>
          </div>
        </div>
      </div>
    `;

    slot.querySelector("[data-action='continue']")?.addEventListener("click", () => {
      sfx.playBuy();
      if (gameSession.run.status === "finished" && gameSession.firstRunActive) {
        this.cb.onFirstRunEnd("won");
      } else if (gameSession.run.status === "finished" && gameSession.lastRunSummary) {
        this.showRunEndModal(gameSession.lastRunSummary);
      } else {
        slot.innerHTML = "";
        this.startShopPhase();
      }
    });
  }

  private showRunEndModal(summary: RunEndSummary): void {
    const slot = this.root.querySelector<HTMLElement>("#match-modal-slot");
    if (!slot) return;

    let claiming = false;
    let justOpened = false;
    let openingAnim = false;
    let unsub: (() => void) | null = null;

    const cleanup = () => {
      if (unsub) {
        unsub();
        unsub = null;
      }
    };

    const renderSummary = () => {
      const headClass =
        summary.mode === "daily" ? "daily" : summary.outcome === "victory" ? "win" : "loss";
      const title =
        summary.mode === "daily"
          ? t("result.daily_title")
          : summary.outcome === "victory"
            ? t("result.victory")
            : t("result.defeat");

      const deltaStr =
        summary.trophyDelta >= 0 ? `+${summary.trophyDelta}` : `${summary.trophyDelta}`;

      const verifying = summary.verificationStatus === "verifying";
      const failed = summary.verificationStatus === "failed";
      const verified = summary.verificationStatus === "verified";

      const trophyBlock = summary.practice
        ? `<div>${esc(t("practice.result_note"))}</div>`
        : summary.mode === "daily"
          ? `<div class="stat-inline" style="justify-content:center;gap:5px;">${ICONS.bolt} ${esc(t("result.daily_best", { best: summary.dailyBestWins }))}</div>`
          : `
            <div class="stat-inline" style="justify-content:center;gap:5px;">${ICONS.trophy} ${esc(
              t("result.trophy_change", {
                delta: deltaStr,
                total: summary.newTrophies,
                league: t(summary.newLeague.nameKey),
              })
            )}</div>
            ${
              summary.promoted
                ? `<div class="promo-pill stat-inline" style="justify-content:center;gap:6px;">${ICONS.crown} ${esc(t("result.promoted", { league: t(summary.newLeague.nameKey) }))}</div>
                  <div class="unlock-row">
                    <span>${esc(t("result.new_heroes"))}</span>
                    ${summary.newLeague.unlockUnits
                      .map((id) => `<img src="${unitAssetUrl(id)}" alt="${esc(t(`unit.${id}.name`))}" />`)
                      .join("")}
                  </div>`
                : ""
            }
            ${
              summary.floorSaved
                ? `<div class="floor-pill stat-inline" style="justify-content:center;gap:6px;">${ICONS.shield} ${esc(t("result.floor_saved"))}</div>`
                : ""
            }
          `;

      const verifyBanner = verifying
        ? `<div class="verify-status verifying">${esc(t("auth.verifying_run"))}</div>`
        : failed
          ? `
            <div class="verify-status failed">
              <span>${esc(summary.verificationError ?? t("auth.verify_failed"))}</span>
              <button class="btn-3d btn-gold setting-toggle" data-action="retry-verify">${esc(t("auth.verify_retry"))}</button>
            </div>
          `
          : "";

      const coinParticlesHtml = () => {
        const bursts: Array<[number, number, number, number]> = [
          [-88, -68, -32, 0],
          [-56, -92, -18, 40],
          [-20, -104, 14, 70],
          [22, -102, -12, 50],
          [58, -90, 26, 85],
          [90, -64, 42, 30],
          [-74, -36, -45, 110],
          [74, -34, 48, 100],
          [-38, -74, 20, 130],
          [38, -76, -24, 120],
        ];
        return bursts
          .map(
            ([tx, ty, rot, delay], i) =>
              `<span class="chest-burst-particle ${i % 2 === 0 ? "is-coin" : "is-star"}" style="--tx:${tx}px;--ty:${ty}px;--rot:${rot}deg;--delay:${delay}ms;">${i % 2 === 0 ? ICONS.coin : ICONS.sparkle}</span>`
          )
          .join("");
      };

      const renderSummaryContent = () => {
        const visuallyOpened = summary.chestOpened && !openingAnim;
        const chestStateClass = visuallyOpened
          ? justOpened
            ? "opened just-opened"
            : "opened"
          : openingAnim
            ? "opening"
            : "unopened";

        const chestSvg = visuallyOpened ? ICONS.chestOpen : ICONS.chest;

        return `
          <div class="run-stat-badges">
            <div style="font-family:var(--font-display);font-size:17px;">
              ${esc(t("result.summary", { wins: summary.wins, losses: summary.losses, rounds: summary.rounds }))}
            </div>
            ${trophyBlock}
          </div>

          ${verifyBanner}

          ${summary.practice ? "" : `<div class="chest-stage ${summary.chest.tier} ${chestStateClass} ${!verified ? "locked" : ""}" data-action="open-chest">
            <div class="chest-rays"></div>
            <div class="chest-flash"></div>
            <div class="chest-particles">${visuallyOpened ? coinParticlesHtml() : ""}</div>
            <div class="chest-icon-wrap">${chestSvg}</div>
            <div class="chest-name">${esc(t(summary.chest.nameKey))}</div>
            <div class="chest-cta stat-inline" style="gap:6px;">
              ${
                visuallyOpened
                  ? `<span class="chest-reward-pill stat-inline">${ICONS.coin} +${summary.chest.coins} ${ICONS.sparkle}</span>`
                  : openingAnim
                    ? `${ICONS.sparkle} ...`
                    : verified
                      ? `${ICONS.star} ${esc(t("chest.tap"))}`
                      : esc(t("auth.verifying_run"))
              }
            </div>
          </div>`}

          <div class="modal-actions-2">
            <button class="btn-3d btn-navy" style="height:48px;font-size:16px;" data-action="go-lobby" ${verifying || openingAnim ? "disabled" : ""}>
              ${esc(t("result.lobby"))}
            </button>
            <button class="btn-3d btn-primary" style="height:48px;font-size:17px;" data-action="play-again" ${verifying || openingAnim ? "disabled" : ""}>
              ${esc(t("result.play_again"))}
            </button>
          </div>
        `;
      };

      // Build modal shell ONCE so opening the chest animates smoothly in-place without re-popping the whole dialog
      if (!slot.querySelector(".run-summary-modal")) {
        slot.innerHTML = `
          <div class="modal-backdrop">
            <div class="cartoon-modal run-summary-modal">
              <div class="modal-head ${headClass}" style="justify-content:center;">
                <h2 class="modal-title text-stroke" style="font-size:26px;">${esc(title)}</h2>
              </div>
              <div class="modal-body" data-role="summary-body"></div>
            </div>
          </div>
        `;
      }

      const bodyEl = slot.querySelector<HTMLElement>("[data-role='summary-body']");
      if (!bodyEl) return;

      const updateBody = () => {
        bodyEl.innerHTML = renderSummaryContent();

        bodyEl.querySelector("[data-action='retry-verify']")?.addEventListener("click", () => {
          sfx.playBuy();
          void gameSession.verifyFinishedRun();
        });

        bodyEl.querySelector("[data-action='open-chest']")?.addEventListener("click", async () => {
          if (!summary.chestOpened && summary.verificationStatus === "verified" && !claiming && !openingAnim) {
            claiming = true;
            openingAnim = true;
            sfx.playChestShake();
            updateBody();

            // Run shake anticipation (~450ms) in parallel with server chest claim
            const [added] = await Promise.all([
              gameSession.openPendingChest(),
              new Promise((r) => window.setTimeout(r, 460)),
            ]);

            claiming = false;
            openingAnim = false;
            if (added > 0 || summary.chestOpened) {
              justOpened = true;
              sfx.playChestOpen();
            }
            updateBody();
          }
        });

        bodyEl.querySelector("[data-action='go-lobby']")?.addEventListener("click", async () => {
          if (verifying || openingAnim) return;
          if (!summary.practice && !summary.chestOpened && summary.verificationStatus === "verified") {
            await gameSession.openPendingChest();
          }
          cleanup();
          sfx.playBuy();
          slot.innerHTML = "";
          this.cb.onExitToLobby();
        });

        bodyEl.querySelector("[data-action='play-again']")?.addEventListener("click", async () => {
          if (verifying || openingAnim) return;
          if (!summary.practice && !summary.chestOpened && summary.verificationStatus === "verified") {
            await gameSession.openPendingChest();
          }
          cleanup();
          sfx.playBattleStart();
          slot.innerHTML = "";
          this.cb.onPlayAgain();
        });
      };

      updateBody();
    };

    unsub = gameSession.onStateChange(() => {
      if (slot.innerHTML) renderSummary();
    });

    renderSummary();
  }

  public handleBack(): boolean {
    const slot = this.root.querySelector<HTMLElement>("#match-modal-slot");
    if (slot && slot.innerHTML.trim() !== "") {
      // Close confirm modal if open
      const stayBtn = slot.querySelector<HTMLButtonElement>("[data-action='stay']");
      if (stayBtn) {
        stayBtn.click();
        return true;
      }
      return true;
    }
    if (this.logVisible) {
      this.logVisible = false;
      this.root.querySelector("#battle-log-panel")?.classList.add("hidden");
      return true;
    }
    if (gameSession.firstRunActive) return false;
    this.showReturnToLobbyConfirm();
    return true;
  }

  private showReturnToLobbyConfirm(): void {
    const slot = this.root.querySelector<HTMLElement>("#match-modal-slot");
    if (!slot) {
      this.cb.onExitToLobby();
      return;
    }

    slot.innerHTML = `
      <div class="modal-backdrop" data-close="backdrop">
        <div class="cartoon-modal">
          <div class="modal-head">
            <h2 class="modal-title text-stroke stat-inline" style="gap:8px;">${ICONS.home} ${esc(t("lobby.exit_confirm_title"))}</h2>
            <button class="modal-close" data-action="stay" aria-label="Close">${ICONS.close}</button>
          </div>
          <div class="modal-body">
            <div class="result-reason">${esc(t("lobby.exit_confirm_desc"))}</div>
            <button class="btn-3d btn-primary" style="height:48px;font-size:17px;" data-action="stay">
              ${esc(t("lobby.exit_confirm_stay"))}
            </button>
            <button class="btn-3d btn-red" style="height:46px;font-size:16px;" data-action="leave">
              ${ICONS.home} ${esc(t("lobby.exit_confirm_leave"))}
            </button>
          </div>
        </div>
      </div>
    `;

    const closePopup = () => {
      slot.innerHTML = "";
    };

    const backdrop = slot.querySelector<HTMLElement>(".modal-backdrop");
    backdrop?.addEventListener("click", (ev) => {
      if (ev.target === backdrop) {
        sfx.playBuy();
        closePopup();
      }
    });

    slot.querySelectorAll<HTMLButtonElement>("[data-action='stay']").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playBuy();
        closePopup();
      });
    });

    slot.querySelector<HTMLButtonElement>("[data-action='leave']")?.addEventListener("click", () => {
      sfx.playSell();
      closePopup();
      this.cb.onExitToLobby();
    });
  }
}
