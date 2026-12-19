import Phaser from "phaser";
import type { ZoneRef } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t, toggleLocale } from "../i18n/index.js";
import { ROLE_COLORS, UnitSprite } from "../view/UnitSprite.js";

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
    this.drawBoardAndBench();
    this.drawSellZone();
    this.drawShopTray();
    this.drawBottomActions();
    this.setupDragHandlers();
  }

  private drawTopHud(): void {
    const run = gameSession.run;
    const league = gameSession.getCurrentLeague();

    this.add.rectangle(210, 28, 420, 56, 0x0f172a, 0.95);
    this.add
      .text(14, 10, t("hud.round", { n: run.round }), {
        fontSize: "15px",
        fontStyle: "bold",
        color: "#f8fafc",
      });

    this.add
      .text(14, 32, `${t("hud.trophies", { n: gameSession.trophies })} • ${t(league.nameKey)}`, {
        fontSize: "11px",
        color: "#94a3b8",
      });

    // Lives & Wins
    const hearts = "♥".repeat(run.lives) + "♡".repeat(Math.max(0, gameSession.config.run.startingLives - run.lives));
    this.add
      .text(210, 12, hearts, {
        fontSize: "16px",
        color: "#fb7185",
      })
      .setOrigin(0.5, 0);

    this.add
      .text(210, 32, t("hud.wins", { n: run.wins, max: gameSession.config.run.targetWins }), {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#facc15",
      })
      .setOrigin(0.5, 0);

    // Gold pill
    this.add.rectangle(360, 28, 96, 30, 0x713f12, 1).setStrokeStyle(2, 0xfacc15);
    this.add
      .text(360, 28, t("hud.gold", { n: run.gold }), {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fef08a",
      })
      .setOrigin(0.5);
  }

  private drawSettingsBar(): void {
    const y = 74;
    const layout = gameSession.config.board.layout;
    const copies = gameSession.config.merge.copiesPerStar;

    this.makePillButton(76, y, 124, 26, t("settings.layout", { v: layout }), 0x1e293b, () => {
      gameSession.toggleLayout();
      this.scene.restart();
    });

    this.makePillButton(210, y, 132, 26, t("settings.merge", { v: copies }), 0x1e293b, () => {
      gameSession.toggleMergeRule();
      this.scene.restart();
    });

    this.makePillButton(344, y, 110, 26, t("settings.lang"), 0x1e293b, () => {
      toggleLocale();
      this.scene.restart();
    });
  }

  private drawBoardAndBench(): void {
    const layout = gameSession.config.board.layout;
    const opp = gameSession.getNextOpponent();

    // Arena container card
    this.add.rectangle(210, 212, 392, 224, 0x1e293b, 0.72).setStrokeStyle(2, 0x334155);
    this.add
      .text(26, 108, t("shop.board"), {
        fontSize: "11px",
        fontStyle: "bold",
        color: "#94a3b8",
      });
    this.add
      .text(394, 108, t("shop.next_opp", { name: opp.nickname }), {
        fontSize: "11px",
        color: "#fca5a5",
      })
      .setOrigin(1, 0);

    // Compute board slot positions for 1x4 vs 2x2
    const boardSlots: Array<{ index: number; x: number; y: number; tag: string }> =
      layout === "1x4"
        ? [
            { index: 0, x: 344, y: 215, tag: t("shop.front") },
            { index: 1, x: 255, y: 215, tag: "2" },
            { index: 2, x: 165, y: 215, tag: "3" },
            { index: 3, x: 76, y: 215, tag: t("shop.back") },
          ]
        : [
            { index: 0, x: 150, y: 170, tag: `${t("shop.front")} 1` },
            { index: 1, x: 270, y: 170, tag: `${t("shop.front")} 2` },
            { index: 2, x: 150, y: 266, tag: `${t("shop.back")} 3` },
            { index: 3, x: 270, y: 266, tag: `${t("shop.back")} 4` },
          ];

    const slotW = layout === "1x4" ? 78 : 96;
    const slotH = layout === "1x4" ? 96 : 82;

    if (layout === "1x4") {
      this.add
        .text(210, 142, "← " + t("shop.back") + "          " + t("shop.front") + " →", {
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

    // Bench area (2 slots)
    this.add.rectangle(210, 386, 392, 102, 0x1e293b, 0.55).setStrokeStyle(2, 0x334155);
    this.add.text(26, 342, t("shop.bench"), {
      fontSize: "11px",
      fontStyle: "bold",
      color: "#94a3b8",
    });

    const benchXs = [150, 270];
    for (let i = 0; i < gameSession.run.bench.length; i++) {
      const bx = benchXs[i] ?? 150 + i * 110;
      const by = 394;
      const rect = this.add
        .rectangle(bx, by, 84, 72, 0x0f172a, 0.9)
        .setStrokeStyle(2, 0x475569);

      this.dropZones.push({
        zone: "bench",
        index: i,
        x: bx,
        y: by,
        w: 84,
        h: 72,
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
      .rectangle(210, 464, 392, 34, 0x450a0a, 0.5)
      .setStrokeStyle(2, 0xef4444)
      .setAlpha(0.35);

    this.sellLabel = this.add
      .text(210, 464, t("shop.sell_hint"), {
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
      y: 464,
      w: 392,
      h: 40,
      rect: this.sellBox,
    });
  }

  private drawShopTray(): void {
    this.add.rectangle(210, 588, 392, 194, 0x0f172a, 0.92).setStrokeStyle(2, 0x334155);
    this.add.text(26, 498, t("shop.title"), {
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
      const cy = 596;
      const def = gameSession.getUnitDef(offer.unitId);
      const palette = ROLE_COLORS[def.rol] ?? ROLE_COLORS.Tank!;
      const canAfford = gameSession.run.gold >= offer.cost;

      const card = this.add
        .rectangle(cx, cy, cardW, cardH, offer.purchased ? 0x1e293b : 0x1e293b, offer.purchased ? 0.35 : 1)
        .setStrokeStyle(2, offer.purchased ? 0x334155 : canAfford ? palette.stroke : 0x475569);

      if (offer.purchased) {
        this.add
          .text(cx, cy, "✓", { fontSize: "28px", color: "#475569" })
          .setOrigin(0.5);
        return;
      }

      // Role banner
      this.add.rectangle(cx, cy - cardH / 2 + 12, cardW - 4, 20, palette.fill, 0.9);
      this.add
        .text(cx, cy - cardH / 2 + 12, t(`role.${def.rol}`), {
          fontSize: "10px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5);

      // Preview icon
      new UnitSprite(this, cx, cy - 18, {
        unitDef: def,
        star: 1,
        size: 38,
      });

      // Stats line
      this.add
        .text(cx, cy + 20, `♥${def.can}  ⚔${def.hasar}`, {
          fontSize: "11px",
          fontStyle: "bold",
          color: "#e2e8f0",
        })
        .setOrigin(0.5);

      // Short ability description
      this.add
        .text(cx, cy + 42, t(`unit.${def.id}.desc`), {
          fontSize: "9px",
          color: "#94a3b8",
          align: "center",
          wordWrap: { width: cardW - 10 },
        })
        .setOrigin(0.5);

      // Price pill
      this.add
        .rectangle(cx, cy + cardH / 2 - 14, 58, 20, canAfford ? 0xca8a04 : 0x334155, 1)
        .setStrokeStyle(1, canAfford ? 0xfef08a : 0x475569);
      this.add
        .text(cx, cy + cardH / 2 - 14, `${offer.cost} G`, {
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
            const mergedDef = gameSession.getUnitDef(last.unitId);
            this.scene.restart();
            // Briefly show merge banner on restarted scene via registry
            this.registry.set(
              "shopToast",
              t("shop.merged", { unit: t(mergedDef.adAnahtari), star: last.newStar })
            );
          } else {
            this.scene.restart();
          }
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

    // Show pending merge toast if any
    const pendingToast = this.registry.get("shopToast") as string | undefined;
    if (pendingToast) {
      this.registry.remove("shopToast");
      this.showToast(pendingToast, "#facc15");
    }
  }

  private drawBottomActions(): void {
    const y = 732;
    const canReroll = gameSession.run.gold >= gameSession.config.economy.rerollCost;

    this.makePillButton(
      105,
      y,
      168,
      48,
      t("shop.reroll"),
      canReroll ? 0x2563eb : 0x334155,
      () => {
        if (gameSession.reroll()) {
          this.scene.restart();
        }
      }
    );

    this.makePillButton(300, y, 200, 48, t("shop.fight"), 0x16a34a, () => {
      if (!gameSession.canFight()) {
        this.showToast(t("shop.need_unit"), "#fb7185");
        return;
      }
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

      // Find closest overlapping drop zone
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
            this.scene.restart();
            return;
          }
        } else if (matched.zone !== from.zone || matched.index !== from.index) {
          if (gameSession.move(from, { zone: matched.zone, index: matched.index })) {
            this.scene.restart();
            return;
          }
        }
      }

      // Snap back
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
      .text(210, 326, msg, {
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
