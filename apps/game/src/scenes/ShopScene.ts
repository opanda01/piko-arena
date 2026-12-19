import Phaser from "phaser";
import type { ZoneRef } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t, toggleLocale } from "../i18n/index.js";
import { ROLE_COLORS, UnitSprite } from "../view/UnitSprite.js";
import { sfx } from "../audio/sfx.js";

interface DropZoneInfo {
  zone: "board" | "bench" | "sell";
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rect: Phaser.GameObjects.Rectangle;
}

export class ShopScene extends Phaser.Scene {
  private dropZones: DropZoneInfo[] = [];
  private toastText?: Phaser.GameObjects.Text;
  private sellBox?: Phaser.GameObjects.Rectangle;
  private sellLabel?: Phaser.GameObjects.Text;

  constructor() {
    super("ShopScene");
  }

  create(): void {
    this.dropZones = [];
    this.cameras.main.setBackgroundColor("#141b2d");

    this.drawTopHud();
    this.drawSettingsBar();
    this.drawSynergyBar();
    this.drawBoardAndBench();
    this.drawSellZone();
    this.drawShopTray();
    this.drawBottomActions();
    this.setupDragHandlers();
  }

  private drawTopHud(): void {
    const run = gameSession.run;
    const league = gameSession.getCurrentLeague();

    this.add.rectangle(210, 26, 420, 52, 0x0f172a, 0.95);
    this.add.text(14, 8, t("hud.round", { n: run.round }), {
      fontSize: "15px",
      fontStyle: "bold",
      color: "#f8fafc",
    });

    this.add.text(14, 29, `${t("hud.trophies", { n: gameSession.trophies })} • ${t(league.nameKey)}`, {
      fontSize: "11px",
      color: "#94a3b8",
    });

    const hearts =
      "♥".repeat(run.lives) +
      "♡".repeat(Math.max(0, gameSession.config.run.startingLives - run.lives));
    this.add
      .text(210, 8, hearts, {
        fontSize: "16px",
        color: "#fb7185",
      })
      .setOrigin(0.5, 0);

    this.add
      .text(210, 29, t("hud.wins", { n: run.wins, max: gameSession.config.run.targetWins }), {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#facc15",
      })
      .setOrigin(0.5, 0);

    // Gold pill
    this.add.rectangle(358, 26, 98, 28, 0x713f12, 1).setStrokeStyle(2, 0xfacc15);
    this.add
      .text(358, 26, t("hud.gold", { n: run.gold }), {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fef08a",
      })
      .setOrigin(0.5);
  }

  private drawSettingsBar(): void {
    const y = 68;
    const layout = gameSession.config.board.layout;
    const mergeLabel = gameSession.getMergePresetLabel();

    this.makePillButton(68, y, 108, 24, t("settings.layout", { v: layout }), 0x1e293b, () => {
      gameSession.toggleLayout();
      this.scene.restart();
    });

    this.makePillButton(182, y, 108, 24, t("settings.merge", { v: mergeLabel }), 0x1e293b, () => {
      gameSession.cycleMergePreset();
      this.scene.restart();
    });

    this.makePillButton(284, y, 82, 24, `Dil: ${t("settings.lang")}`, 0x1e293b, () => {
      toggleLocale();
      this.scene.restart();
    });

    this.makePillButton(366, y, 66, 24, sfx.muted ? "🔇" : "🔊", 0x1e293b, () => {
      sfx.toggleMute();
      this.scene.restart();
    });
  }

  private drawSynergyBar(): void {
    const y = 98;
    this.add.rectangle(210, y, 392, 26, 0x0f172a, 0.85).setStrokeStyle(1, 0x334155);

    const syns = gameSession.getActiveSynergies();
    if (syns.length === 0) {
      this.add
        .text(210, y, t("synergy.none"), {
          fontSize: "10px",
          color: "#64748b",
        })
        .setOrigin(0.5);
      return;
    }

    // Draw up to 4 synergy badges horizontally
    const shown = syns.slice(0, 4);
    const chipW = 92;
    const totalW = shown.length * chipW + (shown.length - 1) * 4;
    let startX = 210 - totalW / 2 + chipW / 2;

    for (const s of shown) {
      const pal = ROLE_COLORS[s.role] ?? ROLE_COLORS.Tank!;
      const active = s.activeTier > 0;
      this.add
        .rectangle(startX, y, chipW, 20, active ? pal.fill : 0x1e293b, active ? 0.92 : 0.9)
        .setStrokeStyle(1.5, active ? 0xfef08a : 0x475569);

      const label = `${t(s.nameKey)} ${s.uniqueCount}/${s.nextThreshold}`;
      this.add
        .text(startX, y, label, {
          fontSize: "10px",
          fontStyle: "bold",
          color: active ? "#ffffff" : "#94a3b8",
        })
        .setOrigin(0.5);

      startX += chipW + 4;
    }
  }

  private drawBoardAndBench(): void {
    const layout = gameSession.config.board.layout;
    const opp = gameSession.getNextOpponent();

    // Arena card
    this.add.rectangle(210, 226, 392, 214, 0x1e293b, 0.72).setStrokeStyle(2, 0x334155);
    this.add.text(26, 126, t("shop.board"), {
      fontSize: "11px",
      fontStyle: "bold",
      color: "#94a3b8",
    });
    this.add
      .text(394, 126, t("shop.next_opp", { name: opp.nickname }), {
        fontSize: "11px",
        color: "#fca5a5",
      })
      .setOrigin(1, 0);

    const boardSlots: Array<{ index: number; x: number; y: number; tag: string }> =
      layout === "1x4"
        ? [
            { index: 0, x: 344, y: 230, tag: t("shop.front") },
            { index: 1, x: 255, y: 230, tag: "2" },
            { index: 2, x: 165, y: 230, tag: "3" },
            { index: 3, x: 76, y: 230, tag: t("shop.back") },
          ]
        : [
            { index: 0, x: 150, y: 186, tag: `${t("shop.front")} 1` },
            { index: 1, x: 270, y: 186, tag: `${t("shop.front")} 2` },
            { index: 2, x: 150, y: 278, tag: `${t("shop.back")} 3` },
            { index: 3, x: 270, y: 278, tag: `${t("shop.back")} 4` },
          ];

    const slotW = layout === "1x4" ? 78 : 96;
    const slotH = layout === "1x4" ? 96 : 80;

    if (layout === "1x4") {
      this.add
        .text(210, 158, "← " + t("shop.back") + "          " + t("shop.front") + " →", {
          fontSize: "11px",
          fontStyle: "bold",
          color: "#60a5fa",
        })
        .setOrigin(0.5);
    }

    for (const s of boardSlots) {
      const isFront = layout === "1x4" ? s.index === 0 : s.index <= 1;
      const rect = this.add
        .rectangle(s.x, s.y, slotW, slotH, isFront ? 0x172554 : 0x0f172a, 0.9)
        .setStrokeStyle(2, isFront ? 0x3b82f6 : 0x475569);

      this.add
        .text(s.x, s.y - slotH / 2 + 10, s.tag, {
          fontSize: "9px",
          fontStyle: "bold",
          color: isFront ? "#93c5fd" : "#64748b",
        })
        .setOrigin(0.5);

      this.dropZones.push({
        zone: "board",
        index: s.index,
        x: s.x,
        y: s.y,
        w: slotW,
        h: slotH,
        rect,
      });

      const unit = gameSession.run.board[s.index];
      if (unit) {
        this.spawnDraggableUnit(unit.unitId, unit.star, { zone: "board", index: s.index }, s.x, s.y + 4);
      }
    }

    // Bench area
    this.add.rectangle(210, 392, 392, 98, 0x1e293b, 0.55).setStrokeStyle(2, 0x334155);
    this.add.text(26, 350, t("shop.bench"), {
      fontSize: "11px",
      fontStyle: "bold",
      color: "#94a3b8",
    });

    const benchXs = [150, 270];
    for (let i = 0; i < gameSession.run.bench.length; i++) {
      const bx = benchXs[i] ?? 150 + i * 110;
      const by = 400;
      const rect = this.add
        .rectangle(bx, by, 84, 70, 0x0f172a, 0.9)
        .setStrokeStyle(2, 0x475569);

      this.dropZones.push({
        zone: "bench",
        index: i,
        x: bx,
        y: by,
        w: 84,
        h: 70,
        rect,
      });

      const unit = gameSession.run.bench[i];
      if (unit) {
        this.spawnDraggableUnit(unit.unitId, unit.star, { zone: "bench", index: i }, bx, by + 2);
      }
    }
  }

  private drawSellZone(): void {
    this.sellBox = this.add
      .rectangle(210, 466, 392, 32, 0x450a0a, 0.5)
      .setStrokeStyle(2, 0xef4444)
      .setAlpha(0.35);

    this.sellLabel = this.add
      .text(210, 466, t("shop.sell_hint"), {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#fca5a5",
      })
      .setOrigin(0.5)
      .setAlpha(0.55);

    this.dropZones.push({
      zone: "sell",
      index: 0,
      x: 210,
      y: 466,
      w: 392,
      h: 38,
      rect: this.sellBox,
    });
  }

  private drawShopTray(): void {
    this.add.rectangle(210, 590, 392, 194, 0x0f172a, 0.92).setStrokeStyle(2, 0x334155);
    this.add.text(26, 500, t("shop.title"), {
      fontSize: "12px",
      fontStyle: "bold",
      color: "#cbd5e1",
    });

    const offers = gameSession.run.shop;
    const cardW = 118;
    const cardH = 152;
    const xs = [82, 210, 338];

    offers.forEach((offer, idx) => {
      const cx = xs[idx] ?? 210;
      const cy = 598;
      const def = gameSession.getUnitDef(offer.unitId);
      const palette = ROLE_COLORS[def.rol] ?? ROLE_COLORS.Tank!;
      const canAfford = gameSession.run.gold >= offer.cost;

      const card = this.add
        .rectangle(cx, cy, cardW, cardH, 0x1e293b, offer.purchased ? 0.35 : 1)
        .setStrokeStyle(2, offer.purchased ? 0x334155 : canAfford ? palette.stroke : 0x475569);

      if (offer.purchased) {
        this.add.text(cx, cy, "✓", { fontSize: "28px", color: "#475569" }).setOrigin(0.5);
        return;
      }

      // Role banner
      this.add.rectangle(cx, cy - cardH / 2 + 12, cardW - 4, 20, palette.fill, 0.92);
      this.add
        .text(cx, cy - cardH / 2 + 12, t(`role.${def.rol}`), {
          fontSize: "10px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5);

      // Unit portrait
      new UnitSprite(this, cx, cy - 18, {
        unitDef: def,
        star: 1,
        size: 42,
      });

      this.add
        .text(cx, cy + 20, `♥${def.can}  ⚔${def.hasar}`, {
          fontSize: "11px",
          fontStyle: "bold",
          color: "#e2e8f0",
        })
        .setOrigin(0.5);

      this.add
        .text(cx, cy + 43, t(`unit.${def.id}.desc`), {
          fontSize: "9px",
          color: "#94a3b8",
          align: "center",
          wordWrap: { width: cardW - 10 },
        })
        .setOrigin(0.5);

      this.add
        .rectangle(cx, cy + cardH / 2 - 13, 58, 20, canAfford ? 0xca8a04 : 0x334155, 1)
        .setStrokeStyle(1, canAfford ? 0xfef08a : 0x475569);
      this.add
        .text(cx, cy + cardH / 2 - 13, `${offer.cost} G`, {
          fontSize: "11px",
          fontStyle: "bold",
          color: canAfford ? "#ffffff" : "#94a3b8",
        })
        .setOrigin(0.5);

      card.setInteractive({ useHandCursor: true });
      card.on("pointerdown", () => {
        const res = gameSession.buy(idx);
        if (res.ok) {
          if (res.merges.length > 0) {
            const last = res.merges[res.merges.length - 1]!;
            sfx.playMerge(last.newStar);
            const mergedDef = gameSession.getUnitDef(last.unitId);
            this.registry.set(
              "shopToast",
              t("shop.merged", { unit: t(mergedDef.adAnahtari), star: last.newStar })
            );
          } else {
            sfx.playBuy();
          }
          this.scene.restart();
        } else {
          this.showToast(
            res.reason === "insufficient_gold"
              ? "Yetersiz altın!"
              : res.reason === "no_space"
                ? "Yer yok (önce bir birim sat)"
                : "Alınamadı"
          );
        }
      });
    });

    const pendingToast = this.registry.get("shopToast") as string | undefined;
    if (pendingToast) {
      this.registry.remove("shopToast");
      this.showToast(pendingToast, "#facc15");
    }
  }

  private drawBottomActions(): void {
    const y = 734;
    const canReroll = gameSession.run.gold >= gameSession.config.economy.rerollCost;

    this.makePillButton(
      105,
      y,
      168,
      46,
      t("shop.reroll"),
      canReroll ? 0x2563eb : 0x334155,
      () => {
        if (gameSession.reroll()) {
          sfx.playReroll();
          this.scene.restart();
        }
      }
    );

    this.makePillButton(300, y, 200, 46, t("shop.fight"), 0x16a34a, () => {
      if (!gameSession.canFight()) {
        this.showToast(t("shop.need_unit"), "#fb7185");
        return;
      }
      sfx.playBattleStart();
      gameSession.startBattle();
      this.scene.start("BattleScene");
    });
  }

  private spawnDraggableUnit(
    unitId: string,
    star: 1 | 2 | 3,
    ref: ZoneRef,
    x: number,
    y: number
  ): void {
    const def = gameSession.getUnitDef(unitId);
    const sprite = new UnitSprite(this, x, y, {
      unitDef: def,
      star,
      team: "A",
      size: 46,
    });
    sprite.setDepth(20);
    sprite.setSize(68, 68);
    sprite.setInteractive({ draggable: true, useHandCursor: true });
    sprite.setData("zoneRef", ref);
    sprite.setData("originX", x);
    sprite.setData("originY", y);
    this.input.setDraggable(sprite);
  }

  private setupDragHandlers(): void {
    this.input.on("dragstart", (_pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => {
      const sprite = obj as UnitSprite;
      sprite.setDepth(100);
      sprite.setScale(1.12);
      if (this.sellBox && this.sellLabel) {
        this.sellBox.setAlpha(0.95);
        this.sellLabel.setAlpha(1);
      }
    });

    this.input.on(
      "drag",
      (_pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject, dragX: number, dragY: number) => {
        const sprite = obj as UnitSprite;
        sprite.x = dragX;
        sprite.y = dragY;
      }
    );

    this.input.on("dragend", (_pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => {
      const sprite = obj as UnitSprite;
      const from = sprite.getData("zoneRef") as ZoneRef;

      if (this.sellBox && this.sellLabel) {
        this.sellBox.setAlpha(0.35);
        this.sellLabel.setAlpha(0.55);
      }

      let matched: DropZoneInfo | null = null;
      for (const dz of this.dropZones) {
        if (
          Math.abs(sprite.x - dz.x) <= dz.w / 2 + 12 &&
          Math.abs(sprite.y - dz.y) <= dz.h / 2 + 12
        ) {
          matched = dz;
          break;
        }
      }

      if (matched) {
        if (matched.zone === "sell") {
          if (gameSession.sell(from)) {
            sfx.playSell();
            this.scene.restart();
            return;
          }
        } else if (matched.zone !== from.zone || matched.index !== from.index) {
          if (gameSession.move(from, { zone: matched.zone, index: matched.index })) {
            sfx.playBuy();
            this.scene.restart();
            return;
          }
        }
      }

      sprite.setScale(1);
      sprite.setDepth(20);
      sprite.setPosition(
        sprite.getData("originX") as number,
        sprite.getData("originY") as number
      );
    });
  }

  private showToast(msg: string, color = "#fef08a"): void {
    if (this.toastText) this.toastText.destroy();
    this.toastText = this.add
      .text(210, 336, msg, {
        fontSize: "13px",
        fontStyle: "bold",
        color,
        backgroundColor: "#0f172a",
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(150);

    this.time.delayedCall(1700, () => {
      this.toastText?.destroy();
    });
  }

  private makePillButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fill: number,
    onClick: () => void
  ): void {
    const rect = this.add
      .rectangle(x, y, w, h, fill, 1)
      .setStrokeStyle(2, 0x64748b)
      .setInteractive({ useHandCursor: true });

    this.add
      .text(x, y, label, {
        fontSize: h >= 40 ? "15px" : "11px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5);

    rect.on("pointerdown", () => {
      this.tweens.add({
        targets: rect,
        scale: 0.96,
        duration: 60,
        yoyo: true,
        onComplete: onClick,
      });
    });
  }
}
