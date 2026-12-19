import Phaser from "phaser";
import type { ArenaThemeId, BattleResult, BotLineupEntry } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import {
  drawArenaPad,
  drawSunnyArenaBackdrop,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/arenaBackdrop.js";
import { UnitSprite } from "../view/UnitSprite.js";
import { BattleReplayer, getArenaSlotPosition } from "../view/BattleReplayer.js";

export interface ArenaSceneBridge {
  onReady?: () => void;
  onBoardMutated?: () => void;
  onBoardSlotTap?: (slot: number) => void;
  onDragSellState?: (dragging: boolean, unitLabel?: string) => void;
  onBoardSold?: (slot: number, unitName: string) => void;
  onBattleTick?: (tick: number, isOvertime: boolean) => void;
  onBattleLog?: (line: string) => void;
  onBattleComplete?: (result: BattleResult) => void;
}

const SELL_Y_THRESHOLD = 548;

export class ArenaScene extends Phaser.Scene {
  private bridge: ArenaSceneBridge = {};
  private ready = false;
  private mode: "idle" | "shop" | "battle" = "idle";
  private pendingAction: (() => void) | null = null;

  private backdropLayer!: Phaser.GameObjects.Container;
  private padLayer!: Phaser.GameObjects.Container;
  private previewLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;

  private replayer: BattleReplayer | null = null;
  private battleIntroDelayMs = 0;
  private selectedBoardSlot: number | null = null;
  private benchSelectActive = false;
  private customBgProbed = new Set<ArenaThemeId>();

  constructor() {
    super("ArenaScene");
  }

  public setBridge(bridge: ArenaSceneBridge): void {
    this.bridge = bridge;
    if (this.ready) {
      this.bridge.onReady?.();
    }
  }

  preload(): void {
    for (const unit of gameSession.config.units) {
      const key = `unit_${unit.id}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, `assets/units/${unit.id}.png`);
      }
    }
  }

  create(): void {
    this.backdropLayer = this.add.container(0, 0).setDepth(0);
    this.padLayer = this.add.container(0, 0).setDepth(5);
    this.previewLayer = this.add.container(0, 0).setDepth(10);
    this.unitLayer = this.add.container(0, 0).setDepth(20);
    this.fxLayer = this.add.container(0, 0).setDepth(120);

    this.ready = true;
    this.renderBackdrop(gameSession.activeTheme);
    this.probeOptionalCustomArena(gameSession.activeTheme);
    this.bridge.onReady?.();

    if (this.pendingAction) {
      const fn = this.pendingAction;
      this.pendingAction = null;
      fn();
    }
  }

  override update(_time: number, delta: number): void {
    if (this.mode === "battle" && this.replayer) {
      if (this.battleIntroDelayMs > 0) {
        this.battleIntroDelayMs -= delta;
        return;
      }
      this.replayer.update(delta);
    }
  }

  private runOrQueue(fn: () => void): void {
    if (!this.ready) {
      this.pendingAction = fn;
      return;
    }
    fn();
  }

  /**
   * Optional Google Flow drop-in artwork loader:
   * if the user places `public/assets/arenas/<theme>.jpg`, it smoothly upgrades the backdrop.
   */
  private probeOptionalCustomArena(theme: ArenaThemeId): void {
    if (this.customBgProbed.has(theme)) return;
    this.customBgProbed.add(theme);
    const key = `arena_bg_${theme}`;
    if (this.textures.exists(key)) return;

    const img = new Image();
    img.onload = () => {
      if (!this.sys?.isActive()) return;
      if (!this.textures.exists(key)) {
        this.textures.addImage(key, img);
      }
      if (gameSession.activeTheme === theme) {
        this.renderBackdrop(theme);
      }
    };
    img.src = `assets/arenas/${theme}.jpg`;
  }

  public setTheme(theme: ArenaThemeId): void {
    this.runOrQueue(() => {
      this.renderBackdrop(theme);
      this.probeOptionalCustomArena(theme);
    });
  }

  private renderBackdrop(theme: ArenaThemeId): void {
    this.backdropLayer.removeAll(true);
    drawSunnyArenaBackdrop(this, this.backdropLayer, theme);
  }

  public setIdle(): void {
    this.runOrQueue(() => {
      this.mode = "idle";
      this.battleIntroDelayMs = 0;
      this.cleanupBattle();
      this.tweens.killTweensOf(this.cameras.main);
      this.cameras.main.scrollY = 0;
      this.cameras.main.zoom = 1;
      this.padLayer.removeAll(true);
      this.previewLayer.removeAll(true);
      this.unitLayer.removeAll(true);
      this.fxLayer.removeAll(true);
    });
  }

  public enterShop(opponent: BotLineupEntry): void {
    this.runOrQueue(() => {
      this.mode = "shop";
      this.cleanupBattle();
      this.selectedBoardSlot = null;
      this.benchSelectActive = false;

      // Smoothly glide camera back up so the 4 player slots sit cleanly above the Shop drawer
      this.tweens.killTweensOf(this.cameras.main);
      this.tweens.add({
        targets: this.cameras.main,
        scrollY: 0,
        zoom: 1,
        duration: 280,
        ease: "Cubic.easeOut",
      });

      this.renderBackdrop(gameSession.activeTheme);
      this.renderPads(true);
      this.renderOpponentPreview(opponent);
      this.renderShopBoardUnits();
    });
  }

  public setSelectionHighlight(boardSlot: number | null, benchActive: boolean): void {
    this.selectedBoardSlot = boardSlot;
    this.benchSelectActive = benchActive;
    if (this.mode === "shop" && this.ready) {
      this.renderPads(true);
    }
  }

  public refreshShopBoard(popSlot?: number): void {
    if (!this.ready || this.mode !== "shop") return;
    this.renderPads(true);
    this.renderShopBoardUnits(popSlot);
  }

  public playMergeBurst(slot: number, star: number): void {
    if (!this.ready) return;
    const pos = getArenaSlotPosition("A", slot);
    const ring = this.add.circle(pos.x, pos.y, 18, 0xfde047, 0.55);
    ring.setStrokeStyle(4, 0xffffff);
    this.fxLayer.add(ring);

    this.tweens.add({
      targets: ring,
      scale: 3.6,
      alpha: 0,
      duration: 420,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });

    const starBanner = this.add
      .text(pos.x, pos.y - 36, "★".repeat(star), {
        fontFamily: FONT_MAIN,
        fontSize: star >= 3 ? "28px" : "22px",
        fontStyle: "bold",
        color: "#fde047",
        stroke: INK_HEX,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.fxLayer.add(starBanner);

    this.tweens.add({
      targets: starBanner,
      y: pos.y - 84,
      alpha: 0,
      duration: 720,
      ease: "Back.easeOut",
      onComplete: () => starBanner.destroy(),
    });
  }

  private renderPads(interactive: boolean): void {
    this.padLayer.removeAll(true);

    // Enemy pads (Team B)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition("B", slot);
      const pad = drawArenaPad(this, pos.x, pos.y, 82, 70, "B", false);
      this.padLayer.add(pad);
    }

    // Player pads (Team A)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition("A", slot);
      const highlighted = this.selectedBoardSlot === slot || this.benchSelectActive;
      const pad = drawArenaPad(this, pos.x, pos.y, 84, 72, "A", highlighted);
      this.padLayer.add(pad);

      if (interactive) {
        const occupied = gameSession.run.board[slot] !== null;
        if (!occupied) {
          const hintText = this.add
            .text(pos.x, pos.y + 16, slot < 2 ? t("shop.front") : t("shop.back"), {
              fontFamily: FONT_MAIN,
              fontSize: "11px",
              fontStyle: "bold",
              color: "#ffffff",
              stroke: INK_HEX,
              strokeThickness: 3,
            })
            .setOrigin(0.5)
            .setAlpha(0.85);
          this.padLayer.add(hintText);
        }

        const hit = this.add
          .zone(pos.x, pos.y + 4, 88, 78)
          .setInteractive({ useHandCursor: true });
        hit.on("pointerdown", () => {
          this.bridge.onBoardSlotTap?.(slot);
        });
        this.padLayer.add(hit);
      }
    }
  }

  private renderOpponentPreview(opponent: BotLineupEntry): void {
    this.previewLayer.removeAll(true);
    for (let slot = 0; slot < 4; slot++) {
      const unit = opponent.slots[slot];
      if (!unit) continue;
      const def = gameSession.getUnitDef(unit.unitId);
      const pos = getArenaSlotPosition("B", slot);
      const sprite = new UnitSprite(this, pos.x, pos.y, {
        unitDef: def,
        star: unit.star,
        team: "B",
        showBars: false,
        showName: false,
        size: 72,
      });
      sprite.setAlpha(0.76);
      this.previewLayer.add(sprite);
    }
  }

  private renderShopBoardUnits(popSlot?: number): void {
    this.unitLayer.removeAll(true);

    for (let slot = 0; slot < 4; slot++) {
      const unit = gameSession.run.board[slot];
      if (!unit) continue;

      const def = gameSession.getUnitDef(unit.unitId);
      const pos = getArenaSlotPosition("A", slot);
      const sprite = new UnitSprite(this, pos.x, pos.y, {
        unitDef: def,
        star: unit.star,
        team: "A",
        showBars: false,
        showName: true,
        size: 78,
      });

      if (popSlot === slot) {
        sprite.playPop();
      }

      sprite.setSize(76, 82);
      sprite.setInteractive({ useHandCursor: true, draggable: true });
      this.input.setDraggable(sprite);

      let dragged = false;
      let startX = pos.x;
      let startY = pos.y;

      sprite.on("dragstart", () => {
        dragged = false;
        startX = sprite.x;
        startY = sprite.y;
        sprite.setDepth(95);
        this.unitLayer.bringToTop(sprite);
        this.bridge.onDragSellState?.(true, t(def.adAnahtari));
      });

      sprite.on("drag", (_pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        if (Math.hypot(dragX - startX, dragY - startY) > 8) {
          dragged = true;
        }
        sprite.setPosition(dragX, dragY);
      });

      sprite.on("dragend", () => {
        this.bridge.onDragSellState?.(false);
        if (!dragged) {
          sprite.setPosition(pos.x, pos.y);
          this.bridge.onBoardSlotTap?.(slot);
          return;
        }

        // Dropped in sell zone at the bottom
        if (sprite.y >= SELL_Y_THRESHOLD) {
          const sold = gameSession.sell({ zone: "board", index: slot });
          if (sold) {
            sfx.playSell();
            this.bridge.onBoardSold?.(slot, t(def.adAnahtari));
            this.refreshShopBoard();
            return;
          }
        }

        // Find nearest player board slot
        let bestSlot = slot;
        let bestDist = 76;
        for (let target = 0; target < 4; target++) {
          const tp = getArenaSlotPosition("A", target);
          const d = Math.hypot(sprite.x - tp.x, sprite.y - tp.y);
          if (d < bestDist) {
            bestDist = d;
            bestSlot = target;
          }
        }

        if (bestSlot !== slot) {
          gameSession.move(
            { zone: "board", index: slot },
            { zone: "board", index: bestSlot }
          );
          sfx.playBuy();
          this.bridge.onBoardMutated?.();
        }
        this.refreshShopBoard();
      });

      this.unitLayer.add(sprite);
    }
  }

  public startBattle(result: BattleResult): void {
    this.runOrQueue(() => {
      this.mode = "battle";
      this.cleanupBattle();
      this.selectedBoardSlot = null;
      this.benchSelectActive = false;

      this.previewLayer.removeAll(true);
      this.unitLayer.removeAll(true);
      this.renderPads(false);

      // Hold simulation ticks briefly during the dramatic camera drop & shake
      // so the player sees the entire arena (including Shadow Cat jumping backline!) clearly
      this.battleIntroDelayMs = 380;

      const cam = this.cameras.main;
      this.tweens.killTweensOf(cam);
      // Pan camera upward (scrollY = -105) so the battlefield slides DOWN into the exact visual center
      this.tweens.add({
        targets: cam,
        scrollY: -105,
        duration: 440,
        ease: "Back.easeOut",
      });
      // Impact zoom punch + camera shake
      this.tweens.add({
        targets: cam,
        zoom: 1.045,
        duration: 150,
        yoyo: true,
        ease: "Quad.easeOut",
      });
      cam.shake(280, 0.01);

      // Dramatic "SAVAŞ!" / "FIGHT!" flash banner + shockwave ring in center of arena
      const ring = this.add.circle(240, 338, 20, 0xfde047, 0.4).setDepth(130);
      ring.setStrokeStyle(4, 0xffffff);
      this.fxLayer.add(ring);
      this.tweens.add({
        targets: ring,
        scale: 7,
        alpha: 0,
        duration: 440,
        ease: "Quad.easeOut",
        onComplete: () => ring.destroy(),
      });

      const banner = this.add
        .text(240, 332, t("shop.fight"), {
          fontFamily: FONT_MAIN,
          fontSize: "44px",
          fontStyle: "bold",
          color: "#fde047",
          stroke: INK_HEX,
          strokeThickness: 8,
        })
        .setOrigin(0.5)
        .setScale(0.35)
        .setDepth(135);
      this.fxLayer.add(banner);
      this.tweens.add({
        targets: banner,
        scale: 1.12,
        duration: 210,
        ease: "Back.easeOut",
        onComplete: () => {
          this.tweens.add({
            targets: banner,
            scale: 1.32,
            alpha: 0,
            duration: 280,
            delay: 140,
            ease: "Quad.easeIn",
            onComplete: () => banner.destroy(),
          });
        },
      });

      this.replayer = new BattleReplayer(this, result, {
        onTickUpdate: (tick, isOvertime) => {
          this.bridge.onBattleTick?.(tick, isOvertime);
        },
        onLogAppend: (line) => {
          this.bridge.onBattleLog?.(line);
        },
        onComplete: () => {
          this.time.delayedCall(380, () => {
            if (this.mode === "battle") {
              this.bridge.onBattleComplete?.(result);
            }
          });
        },
      });
    });
  }

  public skipBattle(): void {
    if (this.mode === "battle" && this.replayer) {
      this.battleIntroDelayMs = 0;
      this.replayer.skipToEnd();
    }
  }

  public getBattleLogs(): string[] {
    return this.replayer?.logLines ?? [];
  }

  public spawnEmoteBubble(side: "A" | "B", text: string): void {
    if (!this.ready) return;
    const x = side === "A" ? 132 : 348;
    const y = side === "A" ? 560 : 126;

    const bubble = this.add.container(x, y).setScale(0.3);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(-72, -21, 144, 40, 14);
    g.lineStyle(2.8, INK, 1);
    g.strokeRoundedRect(-72, -21, 144, 40, 14);

    const txt = this.add
      .text(0, -1, text, {
        fontFamily: FONT_MAIN,
        fontSize: "15px",
        fontStyle: "bold",
        color: "#1e1610",
      })
      .setOrigin(0.5);

    bubble.add([g, txt]);
    this.fxLayer.add(bubble);

    this.tweens.add({
      targets: bubble,
      scale: 1,
      duration: 180,
      ease: "Back.easeOut",
    });

    this.time.delayedCall(1400, () => {
      this.tweens.add({
        targets: bubble,
        alpha: 0,
        y: y - 16,
        duration: 240,
        onComplete: () => bubble.destroy(),
      });
    });
  }

  private cleanupBattle(): void {
    if (this.replayer) {
      this.replayer.destroy();
      this.replayer = null;
    }
  }
}
