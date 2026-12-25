import { EMOTES, getCosmetic, getMastery, type BattleResult, type ZoneRef } from "@piko-arena/core";
import { gameSession, type RunEndSummary } from "../state/gameSession.js";
import { renderCrowns, RunEndView } from "./RunEndView.js";
import { playVictoryEffect } from "./victoryEffects.js";
import { getCoachHint, type CoachHint } from "../state/firstRun.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { haptics } from "../services/haptics.js";
import type { ArenaScene } from "../scenes/ArenaScene.js";
import { playStats } from "../services/playStats.js";
import { cosmeticArt } from "./cosmeticArt.js";
import { UnitDrag, type DragSource, type DropTarget } from "./unitDrag.js";
import { getRoleMeta, ICONS } from "./icons.js";
import { esc, unitAssetUrl } from "./domUtil.js";
import { WORLD_WIDTH } from "../view/viewport.js";

export interface MatchCallbacks {
  onOpenSettings: () => void;
  onExitToLobby: () => void;
  onPlayAgain: () => void;
  /** The guided run was won, or the player asked to leave it. */
  onFirstRunEnd: (reason: "won" | "skipped" | "sign_in") => void;
}

const isSameSlot = (a: ZoneRef, b: ZoneRef) => a.zone === b.zone && a.index === b.index;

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
  private readonly drag: UnitDrag;

  constructor(root: HTMLElement, arena: ArenaScene, cb: MatchCallbacks) {
    this.root = root;
    this.arena = arena;
    this.cb = cb;

    this.drag = new UnitDrag(root.parentElement!, document.getElementById("phaser-layer")!, root, {
      canDrag: () =>
        this.phase === "shop" && this.arena.isReady && !this.root.classList.contains("hidden"),
      heroAt: (ref) => gameSession.run[ref.zone][ref.index] ?? null,
      offerAt: (index) => {
        const { shop, gold } = gameSession.run;
        const offer = shop[index];
        if (!offer || offer.purchased || gold < offer.cost) return null;
        return { unitId: offer.unitId, star: 1, cost: offer.cost };
      },
      slotSpot: (slot) => this.arena.getSlotSpot(slot),
      sellValue: (hero) => gameSession.config.economy.sellRefund * hero.star,
      onPick: (source) => this.showCarried(source, true),
      onAim: (slot) => this.arena.setAimedSlot(slot),
      onRelease: (source) => this.showCarried(source, false),
      onDrop: (source, target) => this.handleDrop(source, target),
      onTap: (source) => {
        if (source.kind === "offer") this.handleBuy(source.index);
        else if (source.ref.zone === "board") this.handleBoardSlotTap(source.ref.index);
        else this.handleBenchTap(source.ref.index);
      },
    });

    this.arena.setBridge({
      onBattleTick: (tick, isOvertime) => this.updateBattleTimer(tick, isOvertime),
      onBattleLog: () => {
        if (this.logVisible) this.refreshLogDom();
      },
      onBattleComplete: (result) => this.showRoundResultModal(result),
    });
  }

  /** Opens the match where the player left it, which can also be its result. */
  public open(): void {
    this.startShopPhase();
    if (gameSession.lastRunSummary) this.showRunEnd(gameSession.lastRunSummary);
  }

  private startShopPhase(): void {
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
    this.placeDragHint();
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
    this.drag.cancel();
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
    const selected = this.selectedRef && run[this.selectedRef.zone][this.selectedRef.index];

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
            class="shop-card mastery-frame ${canAfford ? "" : "cant-afford"} ${willMerge ? "merge-glow" : ""}"
            data-buy="${idx}"
            data-tier="${getMastery(gameSession.progress.mastery[def.id] ?? 0).tier}"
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

    const emotesHtml = gameSession.progress.equipped.emotes
      .map((id) => {
        const label = esc(t(getCosmetic(id)?.nameKey ?? id));
        return `<button class="emote-btn" data-emote="${esc(id)}" aria-label="${label}">${cosmeticArt(id)}</button>`;
      })
      .join("");

    const coach =
      gameSession.firstRunActive && this.phase === "shop"
        ? getCoachHint(run, gameSession.runConfig, this.moved)
        : null;

    this.root.dataset.phase = this.phase;
    this.root.classList.toggle("coached", coach !== null);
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
        ${coach ? this.renderCoach(coach) : ""}
      </div>
      ${coach?.move ? this.renderDragHint(coach.move) : ""}

      <div class="match-toast" id="match-toast"></div>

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
        <section class="shop-drawer" aria-label="Shop">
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
                selected
                  ? `<button class="btn-3d btn-red sell-mini-btn" data-action="sell-selected">${ICONS.trash} ${esc(t("shop.sell", { gold: gameSession.config.economy.sellRefund * selected.star }))}</button>`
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
    this.placeDragHint();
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

  private renderDragHint({ from, to }: NonNullable<CoachHint["move"]>): string {
    const hero = gameSession.run.board[from];
    if (!hero) return "";
    return `
      <div class="coach-drag" data-from="${from}" data-to="${to}" aria-hidden="true">
        <img src="${unitAssetUrl(hero.unitId)}" alt="" />
        ${ICONS.hand}
      </div>
    `;
  }

  /** The hand travels between two slots, and those move whenever the arena is framed anew. */
  private placeDragHint(): void {
    const hint = this.root.querySelector<HTMLElement>(".coach-drag");
    if (!hint || !this.arena.isReady) return;
    const origin = this.root.getBoundingClientRect();
    const [from, to] = [hint.dataset.from, hint.dataset.to].map((slot) => {
      const spot = this.arena.getSlotSpot(Number(slot));
      return `translate(${spot.x - origin.left}px, ${spot.y - origin.top}px)`;
    });
    for (const running of hint.getAnimations()) running.cancel();
    hint.animate(
      [
        { opacity: 0, transform: `${from} scale(1.16)` },
        { opacity: 1, transform: from, offset: 0.14 },
        { opacity: 1, transform: from, offset: 0.24, easing: "ease-in-out" },
        { opacity: 1, transform: to, offset: 0.7 },
        { opacity: 1, transform: to, offset: 0.84 },
        { opacity: 0, transform: to },
      ],
      { duration: 2400, iterations: Infinity }
    );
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
      this.leave();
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
      if (this.selectedRef) this.sellUnit(this.selectedRef);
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
      playStats.firstBattle();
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
        sfx.playBuy();
        this.showEmote("A", btn.dataset.emote!);

        if (Math.random() < 0.5) {
          window.setTimeout(() => {
            if (this.phase !== "battle" || this.modalActive) return;
            this.showEmote("B", EMOTES[Math.floor(Math.random() * EMOTES.length)]!.id);
          }, 680);
        }
      });
    });
  }

  private showEmote(side: "A" | "B", id: string): void {
    this.arena.showEmote(side, id);
  }

  /** Buys into the first free slot, or into the slot the card was dragged to. */
  private handleBuy(offerIndex: number, target?: ZoneRef): void {
    const { run } = gameSession;
    const beforeBoard = run.board.map((u) => (u ? `${u.unitId}_${u.star}` : null));
    const freeSlots = (["board", "bench"] as const).flatMap((zone) =>
      run[zone].flatMap((unit, index): ZoneRef[] => (unit ? [] : [{ zone, index }]))
    );
    const res = gameSession.buy(offerIndex, target);
    if (!res.ok) {
      sfx.playSell();
      this.showToast(res.reason === "insufficient_gold" ? t("shop.no_gold") : t("shop.board_full"));
      return;
    }

    this.selectedRef = null;
    this.arena.setSelectionHighlight(null, false);

    // Dropped onto another hero: the new one takes the place, the old one moves to the free slot
    let slide: { from: number; to: number } | undefined;
    const landed = freeSlots.find(({ zone, index }) => run[zone][index]);
    if (target && landed && res.merges.length === 0 && !freeSlots.some((ref) => isSameSlot(ref, target))) {
      gameSession.move(landed, target);
      if (target.zone === "board" && landed.zone === "board") {
        slide = { from: target.index, to: landed.index };
      }
    }

    // Find which board slot changed for pop animation
    let changedSlot: number | undefined;
    for (let i = 0; i < 4; i++) {
      const u = gameSession.run.board[i];
      const cur = u ? `${u.unitId}_${u.star}` : null;
      if (cur && cur !== beforeBoard[i] && i !== slide?.to) {
        changedSlot = i;
        break;
      }
    }

    this.arena.refreshShopBoard(changedSlot, slide);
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

  /** The place a hero was picked up from stays visible, but faded, until it is let go. */
  private showCarried(source: DragSource, carried: boolean): void {
    if (carried) {
      this.selectedRef = null;
      this.arena.setSelectionHighlight(null, false);
      this.root.querySelector(".bench-slot.selected")?.classList.remove("selected");
      this.root.querySelector(".selected-unit-actions")!.innerHTML = "";
      sfx.playBuy();
      haptics.play("tap");
    }
    if (source.kind === "slot" && source.ref.zone === "board") {
      this.arena.setHeroFaded(source.ref.index, carried);
    } else {
      const home =
        source.kind === "offer" ? `[data-buy="${source.index}"]` : `[data-bench="${source.ref.index}"]`;
      this.root.querySelector(home)?.classList.toggle("carried", carried);
    }
    this.arena.setCarrying(carried);
  }

  private handleDrop(source: DragSource, target: DropTarget): void {
    if (source.kind === "offer") {
      if (target.kind === "slot") this.handleBuy(source.index, target.ref);
      return;
    }
    const from = source.ref;
    if (target.kind === "sell") {
      this.sellUnit(from);
      return;
    }
    const to = target.ref;
    const swapped = gameSession.run[to.zone][to.index] !== null;
    if (!gameSession.move(from, to)) return;
    if (from.zone === "board" || to.zone === "board") this.moved = true;
    sfx.playBuy();
    haptics.play("tap");
    this.arena.refreshShopBoard(
      to.zone === "board" ? to.index : swapped ? from.index : undefined,
      swapped && from.zone === "board" && to.zone === "board"
        ? { from: to.index, to: from.index }
        : undefined
    );
    this.render();
  }

  private sellUnit(ref: ZoneRef): void {
    const unit = gameSession.run[ref.zone][ref.index];
    if (!unit || !gameSession.sell(ref)) return;
    sfx.playSell();
    this.selectedRef = null;
    this.arena.setSelectionHighlight(null, false);
    this.arena.refreshShopBoard();
    this.render();
    const gold = gameSession.config.economy.sellRefund * unit.star;
    this.showToast(
      `${t(gameSession.getUnitDef(unit.unitId).adAnahtari)}: ${t("shop.sold", { gold })}`
    );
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

    const outcome = result.winner === "A" ? "win" : result.winner === "B" ? "loss" : "draw";
    const titleKey =
      result.winner === "A"
        ? "battle.win"
        : result.winner === "B"
          ? "battle.loss"
          : "battle.draw";

    // Praise the player's own best hero, also after a loss
    const [mvpActor, mvpDamage] = Object.entries(result.summary.damageDealtByActor)
      .filter(([actor]) => actor.startsWith("A_"))
      .reduce((best, entry) => (entry[1] > best[1] ? entry : best), ["", 0]);
    const mvpUnitId = mvpActor.split("_").slice(2).join("_");
    const mvpHtml = mvpUnitId
      ? `
        <div class="mvp-box">
          <img src="${unitAssetUrl(mvpUnitId)}" alt="" />
          <span>${esc(t("battle.mvp", { unit: t(`unit.${mvpUnitId}.name`), dmg: mvpDamage }))}</span>
        </div>
      `
      : "";

    const slot = this.root.querySelector<HTMLElement>("#match-modal-slot");
    if (!slot) return;

    const reason = result.reason === "elimination" ? `elimination_${outcome}` : result.reason;
    const { run, runConfig, progress } = gameSession;
    slot.innerHTML = `
      <div class="round-end ${outcome}">
        <h2 class="round-end-title modal-title">${esc(t(titleKey))}</h2>
        ${renderCrowns(run.wins, runConfig.run.targetWins, result.winner === "A")}
        <div class="round-end-lives">
          ${Array.from({ length: runConfig.run.startingLives }, (_, i) => (i < run.lives ? ICONS.heartFull : ICONS.heartEmpty)).join("")}
        </div>
        <div class="round-end-foot">
          ${mvpHtml}
          <div class="result-reason">${esc(t(`battle.reason_${reason}`))}</div>
          <button class="btn-3d btn-primary" data-action="continue">${esc(t("battle.continue"))}</button>
        </div>
      </div>
    `;
    if (result.winner === "A") playVictoryEffect(slot, progress.equipped.victory);

    slot.querySelector("[data-action='continue']")?.addEventListener("click", () => {
      sfx.playBuy();
      if (gameSession.run.status === "finished" && gameSession.firstRunActive) {
        this.cb.onFirstRunEnd("won");
      } else if (gameSession.lastRunSummary) {
        this.showRunEnd(gameSession.lastRunSummary);
      } else {
        slot.innerHTML = "";
        this.startShopPhase();
      }
    });
  }

  private showRunEnd(summary: RunEndSummary): void {
    new RunEndView(this.root.querySelector<HTMLElement>("#match-modal-slot")!, summary, {
      onLobby: this.cb.onExitToLobby,
      onPlayAgain: this.cb.onPlayAgain,
    });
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
    this.leave();
    return true;
  }

  /** The match waits for the player, but a battle on screen cannot be watched again later. */
  private leave(): void {
    if (this.phase === "battle") this.showLeaveConfirm();
    else this.cb.onExitToLobby();
  }

  private showLeaveConfirm(): void {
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
            <button class="btn-3d btn-navy" style="height:46px;font-size:16px;" data-action="leave">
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
