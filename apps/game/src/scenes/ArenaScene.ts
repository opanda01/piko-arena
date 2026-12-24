import Phaser from "phaser";
import type { ArenaThemeId, BattleResult, BotLineupEntry, TeamSide } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { haptics } from "../services/haptics.js";
import {
  drawArenaPad,
  ensureTowerTextures,
  drawArenaBackdrop,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/arenaBackdrop.js";
import { CastleTower } from "../view/CastleTower.js";
import { UnitSprite } from "../view/UnitSprite.js";
import { prepareHeroTexture } from "../view/heroTexture.js";
import { BattleReplayer, getArenaSlotPosition } from "../view/BattleReplayer.js";
import { computeCameraFrame, RENDER_SCALE, type ViewInsets } from "../view/viewport.js";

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

  private towers: Partial<Record<TeamSide, CastleTower>> = {};
  private replayer: BattleReplayer | null = null;
  private battleIntroDelayMs = 0;
  private selectedBoardSlot: number | null = null;
  private benchSelectActive = false;
  private insets: ViewInsets = { top: 110, bottom: 250 };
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
    for (const unit of gameSession.config.units) prepareHeroTexture(this, unit.id);
    ensureTowerTextures(this);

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

  /** World Y where the bottom drawer begins; dropping a hero past it sells the hero. */
  private sellLineY(): number {
    const cam = this.cameras.main;
    const { zoom, scrollY } = computeCameraFrame(cam.width, cam.height, this.insets);
    const drawerPx = cam.height - this.insets.bottom * RENDER_SCALE;
    return scrollY + cam.height / 2 + (drawerPx - cam.height / 2) / zoom - 16;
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
      this.clearTowers();
    });
  }

  public enterShop(opponent: BotLineupEntry): void {
    this.runOrQueue(() => {
      this.mode = "shop";
      this.cleanupBattle();
      this.selectedBoardSlot = null;
      this.benchSelectActive = false;

      this.renderBackdrop(gameSession.activeTheme);
      this.renderTowers();
      this.renderPads();
      this.renderOpponentPreview(opponent);
      this.renderShopBoardUnits();
    });
  }

  private clearTowers(): void {
    this.towers.A?.destroy();
    this.towers.B?.destroy();
    this.towers = {};
  }

  /** Tower strength mirrors the run: lives left for the player, wins still needed for the enemy. */
  private towerHp(team: TeamSide): number {
    const { run, config } = gameSession;
    return team === "A" ? run.lives : config.run.targetWins - run.wins;
  }

  private renderTowers(): void {
    this.clearTowers();
    const { startingLives, targetWins } = gameSession.config.run;
    this.towers.A = new CastleTower(this, "A", this.towerHp("A"), startingLives);
    this.towers.B = new CastleTower(this, "B", this.towerHp("B"), targetWins);
  }

  /** The winning team fires a volley at the losing tower, then the round result is shown. */
  private strikeLosingTower(result: BattleResult, onDone: () => void): void {
    const target = result.winner === "A" ? "B" : result.winner === "B" ? "A" : null;
    const tower = target ? this.towers[target] : undefined;
    if (!target || !tower) {
      this.time.delayedCall(380, onDone);
      return;
    }

    const hpAfter = this.towerHp(target);
    const origins = this.replayer?.getSurvivorPositions(result.winner === "A" ? "A" : "B") ?? [];
    const from = origins.length > 0 ? origins : [{ x: 240, y: 338 }];
    const color = target === "B" ? 0x7cc4ff : 0xff8a7a;
    const flightMs = 300;

    from.forEach((origin, i) => {
      const shot = this.add.circle(origin.x, origin.y - 20, 8, color, 1).setDepth(125);
      shot.setStrokeStyle(3, 0xffffff, 0.9);
      this.tweens.add({ targets: shot, x: tower.aim.x, duration: flightMs, delay: i * 70 });
      this.tweens.add({
        targets: shot,
        y: tower.aim.y,
        duration: flightMs,
        delay: i * 70,
        ease: target === "B" ? "Quad.easeOut" : "Quad.easeIn",
        onComplete: () => shot.destroy(),
      });
    });

    const impactAt = flightMs + (from.length - 1) * 70;
    this.time.delayedCall(impactAt, () => {
      if (this.mode !== "battle") return;
      tower.takeHit(hpAfter);
      haptics.play(hpAfter <= 0 ? "towerFall" : "towerHit");
      sfx.playExplosion();
      this.cameras.main.shake(hpAfter <= 0 ? 420 : 180, hpAfter <= 0 ? 0.012 : 0.006);
      this.spawnDebris(tower.aim.x, tower.aim.y, hpAfter <= 0 ? 22 : 10);
    });
    this.time.delayedCall(impactAt + (hpAfter <= 0 ? 1000 : 620), onDone);
  }

  private spawnDebris(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const size = Phaser.Math.Between(4, 10);
      const chip = this.add
        .rectangle(x, y, size, size, i % 3 === 0 ? 0xf0a94a : 0xc3bcab)
        .setDepth(126);
      const angle = Math.random() * Math.PI * 2;
      const dist = 30 + Math.random() * 56;
      this.tweens.add({
        targets: chip,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.7 + 26,
        angle: Phaser.Math.Between(-220, 220),
        alpha: 0,
        duration: 420 + Math.random() * 280,
        ease: "Quad.easeOut",
        onComplete: () => chip.destroy(),
      });
    }
  }

  public setSelectionHighlight(boardSlot: number | null, benchActive: boolean): void {
    this.selectedBoardSlot = boardSlot;
    this.benchSelectActive = benchActive;
    if (this.mode === "shop" && this.ready) {
      this.renderPads();
    }
  }

  public refreshShopBoard(popSlot?: number): void {
    if (!this.ready || this.mode !== "shop") return;
    this.renderPads();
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
      const highlighted = this.selectedBoardSlot === slot || this.benchSelectActive;
      const pad = drawArenaPad(this, pos.x, pos.y, "A", highlighted);
      this.padLayer.add(pad);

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

      const hit = this.add
        .zone(pos.x, pos.y + 4, 88, 78)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => {
        this.bridge.onBoardSlotTap?.(slot);
      });
      this.padLayer.add(hit);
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
        size: 100,
      });
      sprite.setAlpha(0.88);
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
        size: 100,
      });

      if (popSlot === slot) {
        sprite.playPop();
      }

      sprite.setSize(88, 96);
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
        if (sprite.y >= this.sellLineY()) {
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

      const banner = this.add
        .text(240, 332, t("shop.fight"), {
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
          this.strikeLosingTower(result, () => {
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
        resolution: RENDER_SCALE,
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
