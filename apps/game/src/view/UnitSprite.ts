import Phaser from "phaser";
import type { StarLevel, TeamSide, UnitDef } from "@piko-arena/core";
import { t } from "../i18n/index.js";
import { FONT_MAIN, INK, INK_HEX } from "../ui/arenaBackdrop.js";
import { RENDER_SCALE } from "./viewport.js";

export const ROLE_COLORS: Record<string, { fill: number; stroke: number; badge: string }> = {
  Tank: { fill: 0x3b82f6, stroke: 0x93c5fd, badge: "#3b82f6" },
  Menzilli: { fill: 0x10b981, stroke: 0x6ee7b7, badge: "#10b981" },
  Buyucu: { fill: 0xf97316, stroke: 0xfdba74, badge: "#f97316" },
  Destek: { fill: 0x22c55e, stroke: 0x86efac, badge: "#22c55e" },
  Suikastci: { fill: 0xa855f7, stroke: 0xd8b4fe, badge: "#a855f7" },
};

export interface UnitSpriteOptions {
  unitDef: UnitDef;
  star: StarLevel;
  team?: TeamSide;
  maxHp?: number;
  showBars?: boolean;
  showName?: boolean;
  size?: number;
  isSummon?: boolean;
}

/**
 * Free-standing transparent PNG hero sprite — zero square frames!
 * Stands directly on the sunny meadow pedestal with ground shadow, idle squash & stretch,
 * chunky cartoon HP bar, floating shield badge, and golden stars.
 */
export class UnitSprite extends Phaser.GameObjects.Container {
  public readonly unitDef: UnitDef;
  public readonly star: StarLevel;
  public readonly team: TeamSide;
  private bodyContainer: Phaser.GameObjects.Container;
  private heroImage?: Phaser.GameObjects.Image;
  private hpBarBg?: Phaser.GameObjects.Graphics;
  private hpBarFill?: Phaser.GameObjects.Rectangle;
  private shieldBarFill?: Phaser.GameObjects.Rectangle;
  private shieldBadge?: Phaser.GameObjects.Container;
  private maxHp: number;
  private currentHp: number;
  private currentShield: number = 0;
  private readonly barWidth: number;
  private readonly barY: number;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: UnitSpriteOptions) {
    super(scene, x, y);
    this.unitDef = opts.unitDef;
    this.star = opts.star;
    this.team = opts.team ?? "A";
    this.maxHp = opts.maxHp ?? opts.unitDef.can;
    this.currentHp = this.maxHp;

    const baseSize = opts.isSummon ? Math.round((opts.size ?? 74) * 0.68) : (opts.size ?? 78);
    // Higher star units look slightly grander on the battlefield!
    const starBoost = opts.star === 3 ? 1.14 : opts.star === 2 ? 1.06 : 1;
    const size = Math.round(baseSize * starBoost);
    this.barWidth = Math.max(54, Math.round(size * 0.8));
    const half = size * 0.5;
    this.barY = -half - 6;

    // Ground contact shadow (stays grounded while hero bounces!)
    const shadow = scene.add.ellipse(0, half * 0.56, size * 0.66, size * 0.2, 0x2c1e16, 0.36);
    this.add(shadow);

    this.bodyContainer = scene.add.container(0, -6);
    this.add(this.bodyContainer);

    const texKey = `unit_${opts.unitDef.id}`;
    if (scene.textures.exists(texKey)) {
      this.heroImage = scene.add.image(0, 0, texKey);
      this.heroImage.setDisplaySize(size, size);
      this.bodyContainer.add(this.heroImage);
    } else {
      const palette = ROLE_COLORS[opts.unitDef.rol] ?? ROLE_COLORS.Tank!;
      const g = scene.add.graphics();
      g.fillStyle(palette.fill, 1);
      g.fillCircle(0, 0, half * 0.8);
      g.lineStyle(3, INK, 1);
      g.strokeCircle(0, 0, half * 0.8);
      this.bodyContainer.add(g);
    }

    // Golden cartoon stars floating cleanly above hero
    if (!opts.isSummon && (opts.star >= 2 || !opts.showBars)) {
      const starY = opts.showBars ? this.barY - 14 : -half - 4;
      const starText = scene.add
        .text(0, starY, "★".repeat(opts.star), {
          fontFamily: FONT_MAIN,
          resolution: RENDER_SCALE,
          fontSize: opts.star === 3 ? "17px" : "14px",
          fontStyle: "bold",
          color: "#fde047",
          stroke: INK_HEX,
          strokeThickness: 4,
        })
        .setOrigin(0.5);
      this.add(starText);
    }

    if (opts.showName) {
      const nameLabel = opts.isSummon ? "Taş" : t(opts.unitDef.adAnahtari);
      const nameText = scene.add
        .text(0, half * 0.72, nameLabel, {
          fontFamily: FONT_MAIN,
          resolution: RENDER_SCALE,
          fontSize: "11px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 3.5,
        })
        .setOrigin(0.5);
      this.add(nameText);
    }

    // Chunky cartoon HP bar + floating blue shield icon
    if (opts.showBars) {
      const bw = this.barWidth;
      const bh = 9;
      this.hpBarBg = scene.add.graphics();
      this.hpBarBg.fillStyle(0x2c1e16, 1);
      this.hpBarBg.fillRoundedRect(-bw / 2 - 2, this.barY - bh / 2 - 2, bw + 4, bh + 4, 5);
      this.hpBarBg.fillStyle(0x473830, 1);
      this.hpBarBg.fillRoundedRect(-bw / 2, this.barY - bh / 2, bw, bh, 4);

      this.hpBarFill = scene.add
        .rectangle(
          -bw / 2,
          this.barY,
          bw,
          bh - 1,
          this.team === "A" ? 0x65d936 : 0xeb4d4b
        )
        .setOrigin(0, 0.5);

      this.shieldBarFill = scene.add
        .rectangle(-bw / 2, this.barY - 5, 0, 3.5, 0x38bdf8)
        .setOrigin(0, 0.5);

      this.shieldBadge = scene.add.container(half * 0.68, -half * 0.42).setVisible(false);
      const sg = scene.add.graphics();
      sg.fillStyle(0x38bdf8, 1);
      sg.fillRoundedRect(-7, -8, 14, 15, 4);
      sg.lineStyle(2, INK, 1);
      sg.strokeRoundedRect(-7, -8, 14, 15, 4);
      sg.fillStyle(0xe0f2fe, 0.75);
      sg.fillRect(-4, -5, 4, 7);
      this.shieldBadge.add(sg);

      this.add([this.hpBarBg, this.hpBarFill, this.shieldBarFill, this.shieldBadge]);
    }

    // Lively cartoon breathing squash & stretch
    scene.tweens.add({
      targets: this.bodyContainer,
      scaleY: 1.05,
      scaleX: 0.96,
      y: -8,
      duration: 620 + (Math.abs(x + y) % 240),
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    scene.add.existing(this);
  }

  public updateVitals(hp: number, shield: number): void {
    this.currentHp = Math.max(0, hp);
    this.currentShield = Math.max(0, shield);
    if (this.hpBarFill) {
      const ratio = this.maxHp > 0 ? this.currentHp / this.maxHp : 0;
      this.hpBarFill.width = Math.max(0, this.barWidth * ratio);
    }
    if (this.shieldBarFill) {
      const sRatio = this.maxHp > 0 ? Math.min(1, this.currentShield / this.maxHp) : 0;
      this.shieldBarFill.width = this.barWidth * sRatio;
    }
    if (this.shieldBadge) {
      this.shieldBadge.setVisible(this.currentShield > 0 && this.currentHp > 0);
    }
  }

  public playAttackLunge(targetX: number, targetY: number, speed: number): void {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const len = Math.hypot(dx, dy) || 1;
    const lunge = 18;
    const dur = Math.max(40, Math.floor(110 / speed));

    this.scene.tweens.add({
      targets: this.bodyContainer,
      x: (dx / len) * lunge,
      y: -6 + (dy / len) * lunge,
      scaleX: 1.16,
      scaleY: 0.88,
      duration: dur,
      yoyo: true,
      ease: "Quad.easeOut",
    });
  }

  public playHitFlash(speed: number): void {
    const dur = Math.max(45, Math.floor(120 / speed));
    if (this.heroImage) {
      this.heroImage.setTintFill(0xffffff);
      this.scene.time.delayedCall(dur, () => {
        this.heroImage?.clearTint();
      });
    }
    this.scene.tweens.add({
      targets: this.bodyContainer,
      x: this.team === "A" ? -6 : 6,
      duration: Math.max(30, Math.floor(60 / speed)),
      yoyo: true,
    });
  }

  public playPop(): void {
    this.setScale(0.35);
    this.scene.tweens.add({
      targets: this,
      scale: 1,
      duration: 240,
      ease: "Back.easeOut",
    });
  }

  public playDeath(speed: number): void {
    const dur = Math.max(80, Math.floor(240 / speed));
    this.scene.tweens.add({
      targets: this,
      alpha: 0.1,
      scale: 0.35,
      angle: this.team === "A" ? -28 : 28,
      duration: dur,
      ease: "Quad.easeIn",
    });
  }
}
