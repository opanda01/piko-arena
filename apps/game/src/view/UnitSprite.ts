import Phaser from "phaser";
import type { StarLevel, TeamSide, UnitDef } from "@piko-arena/core";
import { t } from "../i18n/index.js";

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
  size?: number;
  isSummon?: boolean;
}

export class UnitSprite extends Phaser.GameObjects.Container {
  public readonly unitDef: UnitDef;
  public readonly star: StarLevel;
  public readonly team: TeamSide;
  private bodyContainer: Phaser.GameObjects.Container;
  private flashOverlay: Phaser.GameObjects.Graphics;
  private auraRing: Phaser.GameObjects.Arc;
  private hpBarBg?: Phaser.GameObjects.Rectangle;
  private hpBarFill?: Phaser.GameObjects.Rectangle;
  private shieldBarFill?: Phaser.GameObjects.Rectangle;
  private hpText?: Phaser.GameObjects.Text;
  private maxHp: number;
  private currentHp: number;
  private currentShield: number = 0;
  private readonly barWidth: number;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: UnitSpriteOptions) {
    super(scene, x, y);
    this.unitDef = opts.unitDef;
    this.star = opts.star;
    this.team = opts.team ?? "A";
    this.maxHp = opts.maxHp ?? opts.unitDef.can;
    this.currentHp = this.maxHp;

    const size = opts.isSummon ? Math.round((opts.size ?? 48) * 0.72) : (opts.size ?? 54);
    this.barWidth = size + 6;
    const r = size * 0.46;

    this.bodyContainer = scene.add.container(0, 0);
    this.add(this.bodyContainer);

    const palette = ROLE_COLORS[opts.unitDef.rol] ?? ROLE_COLORS.Tank!;
    const borderCol = opts.team === "B" ? 0xf87171 : palette.stroke;

    // Soft drop shadow
    const shadow = scene.add.ellipse(0, r + 4, size * 0.84, size * 0.24, 0x000000, 0.35);
    this.bodyContainer.add(shadow);

    // Subtle pulsing outer role aura glow
    this.auraRing = scene.add.circle(0, 0, r + 4, palette.fill, 0.28);
    this.bodyContainer.add(this.auraRing);

    const texKey = `unit_${opts.unitDef.id}`;
    if (scene.textures.exists(texKey)) {
      // Portrait inside rounded medallion frame
      const frameBg = scene.add.circle(0, 0, r + 1, 0x141b2d, 1);
      const img = scene.add.image(0, 0, texKey);
      img.setDisplaySize(r * 2, r * 2);

      // Circular vignette ring to blend edges smoothly with role aura
      const rim = scene.add.graphics();
      rim.lineStyle(opts.star >= 2 ? 3.5 : 2.5, opts.star === 3 ? 0xfacc15 : borderCol, 1);
      rim.strokeRoundedRect(-r, -r, r * 2, r * 2, 10);

      this.bodyContainer.add([frameBg, img, rim]);
    } else {
      // Fallback stylized silhouette if texture is missing
      const g = scene.add.graphics();
      g.fillStyle(palette.fill, 1);
      g.lineStyle(3, borderCol, 1);
      g.fillRoundedRect(-r, -r, r * 2, r * 2, 10);
      g.strokeRoundedRect(-r, -r, r * 2, r * 2, 10);
      this.bodyContainer.add(g);
    }

    // White hit-flash overlay
    this.flashOverlay = scene.add.graphics();
    this.flashOverlay.fillStyle(0xffffff, 0.85);
    this.flashOverlay.fillRoundedRect(-r, -r, r * 2, r * 2, 10);
    this.flashOverlay.setAlpha(0);
    this.bodyContainer.add(this.flashOverlay);

    // Star badge
    if (!opts.isSummon) {
      const starsStr = "★".repeat(opts.star);
      const starText = scene.add
        .text(0, -r - 8, starsStr, {
          fontSize: opts.star === 3 ? "14px" : "11px",
          fontStyle: "bold",
          color: opts.star === 3 ? "#fde047" : "#facc15",
          stroke: "#0f172a",
          strokeThickness: 3,
        })
        .setOrigin(0.5);
      this.bodyContainer.add(starText);
    }

    // Short unit name
    const nameLabel = opts.isSummon ? "Taş" : t(opts.unitDef.adAnahtari);
    const nameText = scene.add
      .text(0, r + 9, nameLabel, {
        fontSize: opts.isSummon ? "9px" : "10px",
        fontStyle: "bold",
        color: "#f1f5f9",
        stroke: "#0f172a",
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.add(nameText);

    if (opts.showBars) {
      const barY = -r - 20;
      this.hpBarBg = scene.add
        .rectangle(0, barY, this.barWidth, 7, 0x0f172a, 0.92)
        .setStrokeStyle(1, 0x475569);
      this.hpBarFill = scene.add
        .rectangle(
          -this.barWidth / 2,
          barY,
          this.barWidth,
          5,
          this.team === "A" ? 0x22c55e : 0xef4444
        )
        .setOrigin(0, 0.5);
      this.shieldBarFill = scene.add
        .rectangle(-this.barWidth / 2, barY - 4, 0, 3, 0x38bdf8)
        .setOrigin(0, 0.5);
      this.hpText = scene.add
        .text(0, barY - 10, `${this.currentHp}`, {
          fontSize: "9px",
          fontStyle: "bold",
          color: "#e2e8f0",
          stroke: "#0f172a",
          strokeThickness: 2,
        })
        .setOrigin(0.5);

      this.add([this.hpBarBg, this.hpBarFill, this.shieldBarFill, this.hpText]);
    }

    // Gentle breathing squash & stretch + aura shimmer
    scene.tweens.add({
      targets: this.bodyContainer,
      scaleY: 1.04,
      scaleX: 0.97,
      duration: 680 + (Math.abs(x + y) % 240),
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    scene.tweens.add({
      targets: this.auraRing,
      alpha: 0.55,
      scale: 1.08,
      duration: 900,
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
    if (this.hpText) {
      this.hpText.setText(
        this.currentShield > 0
          ? `${this.currentHp}+${this.currentShield}`
          : `${this.currentHp}`
      );
    }
  }

  public playAttackLunge(targetX: number, targetY: number, speed: number): void {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const len = Math.hypot(dx, dy) || 1;
    const lunge = 14;
    const dur = Math.max(40, Math.floor(110 / speed));

    this.scene.tweens.add({
      targets: this.bodyContainer,
      x: (dx / len) * lunge,
      y: (dy / len) * lunge,
      scaleX: 1.14,
      scaleY: 0.9,
      duration: dur,
      yoyo: true,
      ease: "Quad.easeOut",
    });
  }

  public playHitFlash(speed: number): void {
    const dur = Math.max(35, Math.floor(120 / speed));
    this.flashOverlay.setAlpha(0.9);
    this.scene.tweens.add({
      targets: this.flashOverlay,
      alpha: 0,
      duration: dur,
    });
    this.scene.tweens.add({
      targets: this.bodyContainer,
      x: this.team === "A" ? -5 : 5,
      duration: Math.max(30, Math.floor(60 / speed)),
      yoyo: true,
    });
  }

  public playPop(): void {
    this.setScale(0.4);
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
      alpha: 0.14,
      scale: 0.4,
      angle: this.team === "A" ? -25 : 25,
      duration: dur,
      ease: "Quad.easeIn",
    });
  }
}
