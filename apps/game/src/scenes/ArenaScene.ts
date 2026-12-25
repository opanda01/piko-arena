import Phaser from "phaser";
import { EMOTES, type ArenaThemeId, type BattleResult, type RunOpponent } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import {
  drawArenaPad,
  drawArenaBackdrop,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/arenaBackdrop.js";
import { UnitSprite } from "../view/UnitSprite.js";
import { prepareHeroTexture } from "../view/heroTexture.js";
import { BattleReplayer, getArenaSlotPosition } from "../view/BattleReplayer.js";
import { emoteUrl } from "../ui-dom/domUtil.js";
import type { SlotSpot } from "../ui-dom/unitDrag.js";
import { computeCameraFrame, RENDER_SCALE, type ViewInsets } from "../view/viewport.js";

export interface ArenaSceneBridge {
  onReady?: () => void;
  onBattleTick?: (tick: number, isOvertime: boolean) => void;
  onBattleComplete?: (result: BattleResult) => void;
}

export class ArenaScene extends Phaser.Scene {
  private bridge: ArenaSceneBridge = {};
  private ready = false;
  private mode: "idle" | "shop" | "battle" = "idle";
  private pendingActions: Array<() => void> = [];

  private backdropLayer!: Phaser.GameObjects.Container;
  private padLayer!: Phaser.GameObjects.Container;
  private previewLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;

  private replayer: BattleReplayer | null = null;
  private battleIntroDelayMs = 0;
  private selectedBoardSlot: number | null = null;
  private benchSelectActive = false;
  /** Set while the player carries a hero: every own pad opens up and the aimed one lights up. */
  private carrying = false;
  private aimedSlot: number | null = null;
  private insets: ViewInsets = { top: 110, bottom: 250 };
  private customBgProbed = new Set<ArenaThemeId>();
  private boardSprites: (UnitSprite | null)[] = [];
  private emoteBubbles: { A?: Phaser.GameObjects.Container; B?: Phaser.GameObjects.Container } = {};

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
    for (const { id } of EMOTES) this.load.image(id, emoteUrl(id));
  }

  create(): void {
    for (const unit of gameSession.config.units) prepareHeroTexture(this, unit.id);

    this.backdropLayer = this.add.container(0, 0).setDepth(0);
    this.padLayer = this.add.container(0, 0).setDepth(5);
    this.previewLayer = this.add.container(0, 0).setDepth(18);
    this.unitLayer = this.add.container(0, 0).setDepth(20);
    this.fxLayer = this.add.container(0, 0).setDepth(120);

    this.ready = true;
    this.frameCamera(0);
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.frameCamera(0));
    this.renderBackdrop(gameSession.activeTheme);
    this.probeOptionalCustomArena(gameSession.activeTheme);
    this.bridge.onReady?.();

    const queued = this.pendingActions;
    this.pendingActions = [];
    for (const fn of queued) fn();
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

  /** DOM overlays report how much of the battlefield they cover; the camera re-frames around them. */
  public setInsets(insets: ViewInsets, durationMs = 0): void {
    this.insets = insets;
    if (this.ready) this.frameCamera(durationMs);
  }

  private frameCamera(durationMs: number): void {
    const cam = this.cameras.main;
    const frame = computeCameraFrame(cam.width, cam.height, this.insets);
    this.tweens.killTweensOf(cam);
    if (durationMs <= 0) {
      cam.setZoom(frame.zoom);
      cam.setScroll(frame.scrollX, frame.scrollY);
      return;
    }
    this.tweens.add({ targets: cam, ...frame, duration: durationMs, ease: "Cubic.easeOut" });
  }

  /** False while the hero pictures are still loading. */
  public get isReady(): boolean {
    return this.ready;
  }

  /** Centre of a player slot on the page once the camera has settled. */
  public getSlotSpot(slot: number): SlotSpot {
    const { width, height } = this.cameras.main;
    const { zoom, scrollX, scrollY } = computeCameraFrame(width, height, this.insets);
    const rect = this.game.canvas.getBoundingClientRect();
    const css = rect.width / width;
    const pos = getArenaSlotPosition("A", slot);
    return {
      x: rect.left + ((pos.x - scrollX - width / 2) * zoom + width / 2) * css,
      y: rect.top + ((pos.y - scrollY - height / 2) * zoom + height / 2) * css,
      unit: zoom * css,
    };
  }

  public setCarrying(carrying: boolean): void {
    this.carrying = carrying;
    this.aimedSlot = null;
    if (this.mode === "shop" && this.ready) this.renderPads();
  }

  public setAimedSlot(slot: number | null): void {
    this.aimedSlot = slot;
    if (this.mode === "shop" && this.ready) this.renderPads();
  }

  /** Fades the hero that is being carried, so its slot shows where it came from. */
  public setHeroFaded(slot: number, faded: boolean): void {
    this.boardSprites[slot]?.setAlpha(faded ? 0.3 : 1);
  }

  private runOrQueue(fn: () => void): void {
    if (!this.ready) {
      this.pendingActions.push(fn);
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
    drawArenaBackdrop(this, this.backdropLayer, theme);
  }

  public setIdle(): void {
    this.runOrQueue(() => {
      this.mode = "idle";
      this.battleIntroDelayMs = 0;
      this.cleanupBattle();
      this.frameCamera(0);
      this.padLayer.removeAll(true);
      this.previewLayer.removeAll(true);
      this.unitLayer.removeAll(true);
      this.fxLayer.removeAll(true);
    });
  }

  public enterShop(opponent: RunOpponent): void {
    this.runOrQueue(() => {
      this.mode = "shop";
      this.cleanupBattle();
      this.selectedBoardSlot = null;
      this.benchSelectActive = false;

      this.renderBackdrop(gameSession.activeTheme);
      this.renderPads();
      this.renderOpponentPreview(opponent);
      this.renderShopBoardUnits();
    });
  }

  public setSelectionHighlight(boardSlot: number | null, benchActive: boolean): void {
    this.selectedBoardSlot = boardSlot;
    this.benchSelectActive = benchActive;
    if (this.mode === "shop" && this.ready) {
      this.renderPads();
    }
  }

  /** Redraws the player's team; `slide` moves the hero that had to make room from its old slot. */
  public refreshShopBoard(popSlot?: number, slide?: { from: number; to: number }): void {
    if (!this.ready || this.mode !== "shop") return;
    this.renderPads();
    this.renderShopBoardUnits(popSlot);
    if (slide) {
      const start = getArenaSlotPosition("A", slide.from);
      this.boardSprites[slide.to]?.slideFrom(start.x, start.y);
    }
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
        resolution: RENDER_SCALE,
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

  private renderPads(): void {
    this.padLayer.removeAll(true);

    // Enemy pads (Team B)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition("B", slot);
      const pad = drawArenaPad(this, pos.x, pos.y, "B");
      this.padLayer.add(pad);
    }

    // Player pads (Team A)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition("A", slot);
      const open = this.selectedBoardSlot === slot || this.benchSelectActive || this.carrying;
      const state = this.aimedSlot === slot ? "aimed" : open ? "open" : "idle";
      this.padLayer.add(drawArenaPad(this, pos.x, pos.y, "A", state));

      const occupied = gameSession.run.board[slot] !== null;
      if (!occupied) {
        const hintText = this.add
          .text(pos.x, pos.y + 20, slot < 2 ? t("shop.front") : t("shop.back"), {
            fontFamily: FONT_MAIN,
      resolution: RENDER_SCALE,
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
    }
  }

  private renderOpponentPreview(opponent: RunOpponent): void {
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
        size: 100,
      });
      sprite.setAlpha(0.88);
      this.previewLayer.add(sprite);
    }
  }

  private renderShopBoardUnits(popSlot?: number): void {
    this.unitLayer.removeAll(true);
    this.boardSprites = [null, null, null, null];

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
        size: 100,
      });

      if (popSlot === slot) {
        sprite.playPop();
      }

      this.boardSprites[slot] = sprite;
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
      this.padLayer.removeAll(true);

      // Hold simulation ticks briefly during the dramatic camera drop & shake
      // so the player sees the entire arena (including Shadow Cat jumping backline!) clearly
      this.battleIntroDelayMs = 380;

      this.cameras.main.shake(260, 0.006);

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

      this.showBanner(t("shop.fight"), 140);

      let announced = false;
      this.replayer = new BattleReplayer(this, result, {
        onTickUpdate: (tick, isOvertime) => {
          if (isOvertime && !announced) {
            announced = true;
            this.showBanner(t("battle.overtime"), 700);
          }
          this.bridge.onBattleTick?.(tick, isOvertime);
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

  /** Big words that pop up in the middle of the arena and fade again. */
  private showBanner(text: string, holdMs: number): void {
    const banner = this.add
      .text(240, 332, text, {
        fontFamily: FONT_MAIN,
        resolution: RENDER_SCALE,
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
          delay: holdMs,
          ease: "Quad.easeIn",
          onComplete: () => banner.destroy(),
        });
      },
    });
  }

  public skipBattle(): void {
    if (this.mode === "battle" && this.replayer) {
      this.battleIntroDelayMs = 0;
      this.replayer.skipToEnd();
    }
  }

  /** Pops up a drawn emote in a speech bubble at the player's (A) or the rival's (B) side. */
  public showEmote(side: "A" | "B", id: string): void {
    if (!this.ready || !this.textures.exists(id)) return;
    const own = side === "A";
    const [x, y] = own ? [104, 556] : [376, 132];
    const tail = own ? 1 : -1;

    const back = this.add.graphics();
    back.lineStyle(7, INK, 1);
    back.strokeRoundedRect(-50, -46, 100, 92, 26);
    back.strokeTriangle(-16, 40 * tail, 16, 40 * tail, 0, 62 * tail);
    back.fillStyle(own ? 0xdff0ff : 0xffe3df, 1);
    back.fillRoundedRect(-50, -46, 100, 92, 26);
    back.fillTriangle(-16, 40 * tail, 16, 40 * tail, 0, 62 * tail);

    const picture = this.add.image(0, -8, id).setDisplaySize(118, 118);
    const bubble = this.add.container(x, y, [back, picture]).setScale(0);
    this.fxLayer.add(bubble);
    // One bubble per side: a new emote takes the place of the last one
    this.emoteBubbles[side]?.destroy();
    this.emoteBubbles[side] = bubble;

    this.tweens.add({ targets: bubble, scale: 1, duration: 260, ease: "Back.easeOut" });
    this.tweens.add({ targets: picture, angle: { from: -5, to: 5 }, duration: 210, yoyo: true, repeat: 3, ease: "Sine.easeInOut" });
    this.tweens.add({
      targets: bubble,
      scale: 0,
      delay: 1900,
      duration: 180,
      ease: "Back.easeIn",
      onComplete: () => bubble.destroy(),
    });
  }

  private cleanupBattle(): void {
    if (this.replayer) {
      this.replayer.destroy();
      this.replayer = null;
    }
  }
}
