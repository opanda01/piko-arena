import Phaser from "phaser";
import type { StarLevel, TeamSide, UnitDef } from "@piko-arena/core";
import { t } from "../i18n/index.js";
import { FONT_MAIN, INK, INK_HEX } from "../ui/cartoonUi.js";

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

export class UnitSprite extends Phaser.GameObjects.Container {
  public readonly unitDef: UnitDef;
  public readonly star: StarLevel;
  public readonly team: TeamSide;
  private bodyContainer: Phaser.GameObjects.Container;
  private flashOverlay: Phaser.GameObjects.Graphics;
  private auraRing: Phaser.GameObjects.Arc;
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

    const size = opts.isSummon ? Math.round((opts.size ?? 54) * 0.72) : (opts.size ?? 58);
    this.barWidth = size + 6;
    const r = size * 0.46;
    this.barY = -r - 13;

    this.bodyContainer = scene.add.container(0, 0);
    this.add(this.bodyContainer);

    const palette = ROLE_COLORS[opts.unitDef.rol] ?? ROLE_COLORS.Tank!;
    const rimColor =
      opts.star === 3
        ? 0xfacc15
        : opts.team === "B"
          ? 0xef4444
          : opts.star === 2
            ? 0xfbbf24
            : 0x38bdf8;

    // Ground contact shadow
    const shadow = scene.add.ellipse(0, r + 3, size * 0.88, size * 0.24, 0x2c1e16, 0.35);
    this.bodyContainer.add(shadow);

    // Subtle pulsing aura ring
    this.auraRing = scene.add.circle(0, 0, r + 5, palette.fill, 0.3);
    this.bodyContainer.add(this.auraRing);

    const texKey = `unit_${opts.unitDef.id}`;
    // Glossy 3D rounded hero medallion frame with thick cartoon ink border
    const frameG = scene.add.graphics();
    frameG.fillStyle(rimColor, 1);
    frameG.fillRoundedRect(-r - 3, -r - 3, (r + 3) * 2, (r + 3) * 2, 14);
    frameG.lineStyle(3, INK, 1);
    frameG.strokeRoundedRect(-r - 3, -r - 3, (r + 3) * 2, (r + 3) * 2, 14);
    this.bodyContainer.add(frameG);

    if (scene.textures.exists(texKey)) {
      const img = scene.add.image(0, 0, texKey);
      img.setDisplaySize(r * 2 - 2, r * 2 - 2);
      this.bodyContainer.add(img);

      // Inner dark bezel + glossy top reflection over the portrait
      const glass = scene.add.graphics();
      glass.lineStyle(2.2, INK, 0.85);
      glass.strokeRoundedRect(-r + 1, -r + 1, (r - 1) * 2, (r - 1) * 2, 10);
      glass.fillStyle(0xffffff, 0.16);
      glass.fillRoundedRect(-r + 3, -r + 3, (r - 3) * 2, r * 0.55, 8);
      this.bodyContainer.add(glass);
    } else {
      const g = scene.add.graphics();
      g.fillStyle(palette.fill, 1);
      g.fillRoundedRect(-r, -r, r * 2, r * 2, 10);
      this.bodyContainer.add(g);
    }

    // Small role color pip on bottom-right corner
    const rolePip = scene.add.graphics();
    rolePip.fillStyle(palette.fill, 1);
    rolePip.fillCircle(r - 2, r - 2, 6);
    rolePip.lineStyle(2, INK, 1);
    rolePip.strokeCircle(r - 2, r - 2, 6);
    this.bodyContainer.add(rolePip);

    // White hit-flash overlay
    this.flashOverlay = scene.add.graphics();
    this.flashOverlay.fillStyle(0xffffff, 0.88);
    this.flashOverlay.fillRoundedRect(-r, -r, r * 2, r * 2, 10);
    this.flashOverlay.setAlpha(0);
    this.bodyContainer.add(this.flashOverlay);

    // Glossy cartoon stars above (like concept art!)
    if (!opts.isSummon && (opts.star >= 2 || !opts.showBars)) {
      const starY = opts.showBars ? this.barY - 13 : -r - 10;
      const starText = scene.add
        .text(0, starY, "★".repeat(opts.star), {
          fontFamily: FONT_MAIN,
          fontSize: opts.star === 3 ? "15px" : "13px",
          fontStyle: "bold",
          color: "#fde047",
          stroke: INK_HEX,
          strokeThickness: 4,
        })
        .setOrigin(0.5);
      this.bodyContainer.add(starText);
    }

    // Optional name caption below
    if (opts.showName !== false) {
      const nameLabel = opts.isSummon ? "Taş" : t(opts.unitDef.adAnahtari);
      const nameText = scene.add
        .text(0, r + 11, nameLabel, {
          fontFamily: FONT_MAIN,
          fontSize: opts.isSummon ? "9px" : "11px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 3.5,
        })
        .setOrigin(0.5);
      this.add(nameText);
    }

    // Chunky cartoon HP bar + shield indicator (matching concept art!)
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

      // Cute floating shield icon on top-right when unit has shield
      this.shieldBadge = scene.add.container(r + 4, -r + 4).setVisible(false);
      const sg = scene.add.graphics();
      sg.fillStyle(0x38bdf8, 1);
      sg.fillRoundedRect(-7, -8, 14, 15, 4);
      sg.lineStyle(2, INK, 1);
      sg.strokeRoundedRect(-7, -8, 14, 15, 4);
      sg.fillStyle(0xe0f2fe, 0.7);
      sg.fillRect(-4, -5, 4, 7);
      this.shieldBadge.add(sg);

      this.add([this.hpBarBg, this.hpBarFill, this.shieldBarFill, this.shieldBadge]);
    }

    // Subtle idle cartoon squash & stretch
    scene.tweens.add({
      targets: this.bodyContainer,
      scaleY: 1.045,
      scaleX: 0.965,
      duration: 640 + (Math.abs(x + y) % 240),
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    scene.tweens.add({
      targets: this.auraRing,
      alpha: 0.52,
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
    if (this.shieldBadge) {
      this.shieldBadge.setVisible(this.currentShield > 0 && this.currentHp > 0);
    }
  }

  public playAttackLunge(targetX: number, targetY: number, speed: number): void {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const len = Math.hypot(dx, dy) || 1;
    const lunge = 16;
    const dur = Math.max(40, Math.floor(110 / speed));

    this.scene.tweens.add({
      targets: this.bodyContainer,
      x: (dx / len) * lunge,
      y: (dy / len) * lunge,
      scaleX: 1.15,
      scaleY: 0.88,
      duration: dur,
      yoyo: true,
      ease: "Quad.easeOut",
    });
  }

  public playHitFlash(speed: number): void {
    const dur = Math.max(35, Math.floor(120 / speed));
    this.flashOverlay.setAlpha(0.92);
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
      alpha: 0.12,
      scale: 0.4,
      angle: this.team === "A" ? -25 : 25,
      duration: dur,
      ease: "Quad.easeIn",
    });
  }
}
