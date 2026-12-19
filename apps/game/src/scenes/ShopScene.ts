import Phaser from "phaser";
import type { ZoneRef } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t, toggleLocale } from "../i18n/index.js";
import { ROLE_COLORS, UnitSprite } from "../view/UnitSprite.js";
import { getArenaSlotPosition } from "../view/BattleReplayer.js";
import { sfx } from "../audio/sfx.js";
import { drawSunnyArenaBackdrop } from "../ui/arenaBackdrop.js";
import {
  createCartoonButton,
  createCornerIconButton,
  drawArenaPad,
  drawCartoonCoin,
  drawCartoonDice,
  drawConceptTopHud,
  drawShopDockBackground,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/cartoonUi.js";

interface DropZoneInfo {
  zone: "board" | "bench" | "sell";
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class ShopScene extends Phaser.Scene {
  private dropZones: DropZoneInfo[] = [];
  private toastText?: Phaser.GameObjects.Text;
  private sellOverlay?: Phaser.GameObjects.Container;
  private settingsModal?: Phaser.GameObjects.Container;
  private tooltipContainer?: Phaser.GameObjects.Container;

  constructor() {
    super("ShopScene");
  }

  create(): void {
    this.dropZones = [];
    this.settingsModal = undefined;

    drawSunnyArenaBackdrop(this);

    const run = gameSession.run;
    const opp = gameSession.getNextOpponent();

    drawConceptTopHud(this, {
      roundLabel: t("hud.round", { n: run.round }),
      lives: run.lives,
      maxLives: gameSession.config.run.startingLives,
      wins: run.wins,
      nickname: opp.nickname,
    });

    this.drawCornerControlsAndSynergies();
    this.drawArenaPadsAndUnits();
    this.drawBenchSlots();
    this.drawShopDockAndCards();
    this.drawBottomActionBar();
    this.createSellDragOverlay();
    this.setupDragHandlers();
  }

  private drawCornerControlsAndSynergies(): void {
    createCornerIconButton(this, 32, 78, "menu", () => {
      this.toggleSettingsModal();
    });

    createCornerIconButton(this, 448, 78, sfx.muted ? "sound_off" : "sound_on", () => {
      sfx.toggleMute();
      this.scene.restart();
    });

    const syns = gameSession.getActiveSynergies().slice(0, 3);
    if (syns.length > 0) {
      const chipW = 104;
      const totalW = syns.length * chipW + (syns.length - 1) * 6;
      let sx = 240 - totalW / 2 + chipW / 2;

      for (const s of syns) {
        const pal = ROLE_COLORS[s.role] ?? ROLE_COLORS.Tank!;
        const active = s.activeTier > 0;
        const g = this.add.graphics();
        g.fillStyle(active ? pal.fill : 0x2c476b, active ? 1 : 0.9);
        g.fillRoundedRect(sx - chipW / 2, 66, chipW, 24, 10);
        g.lineStyle(2.4, active ? 0xfacc15 : INK, 1);
        g.strokeRoundedRect(sx - chipW / 2, 66, chipW, 24, 10);

        this.add
          .text(sx, 78, `${t(s.nameKey)} ${s.uniqueCount}/${s.nextThreshold}`, {
            fontFamily: FONT_MAIN,
            fontSize: "11px",
            fontStyle: "bold",
            color: active ? "#ffffff" : "#cbd5e1",
            stroke: INK_HEX,
            strokeThickness: 3,
          })
          .setOrigin(0.5);

        sx += chipW + 6;
      }
    }
  }

  private drawArenaPadsAndUnits(): void {
    const layout = gameSession.config.board.layout;
    const opp = gameSession.getNextOpponent();
    const padW = 84;
    const padH = 74;

    // 1. Enemy Preview Squad (top half — coral-red ground pedestals)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition(layout, "B", slot);
      drawArenaPad(this, pos.x, pos.y, padW, padH, "B");

      const enemyUnit = opp.slots[slot];
      if (enemyUnit) {
        const def = gameSession.getUnitDef(enemyUnit.unitId);
        const sp = new UnitSprite(this, pos.x, pos.y, {
          unitDef: def,
          star: enemyUnit.star,
          team: "B",
          showBars: false,
          showName: false,
          size: 74,
        });
        sp.setDepth(Math.round(pos.y / 10));
      }
    }

    // 2. Player Squad (bottom half — sky-blue golden-rimmed ground pedestals)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition(layout, "A", slot);
      drawArenaPad(this, pos.x, pos.y, padW, padH, "A");

      // Clear subtle slot number / ÖN indicator on the oval pedestal
      const tag =
        slot === 0
          ? t("shop.front")
          : layout === "2x2" && slot === 1
            ? t("shop.front")
            : String(slot + 1);
      this.add
        .text(pos.x, pos.y + 30, tag, {
          fontFamily: FONT_MAIN,
          fontSize: "10px",
          fontStyle: "bold",
          color: slot === 0 || (layout === "2x2" && slot === 1) ? "#fef9c3" : "#e0f2fe",
          stroke: INK_HEX,
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      this.dropZones.push({
        zone: "board",
        index: slot,
        x: pos.x,
        y: pos.y,
        w: 94,
        h: 84,
      });

      const unit = gameSession.run.board[slot];
      if (unit) {
        this.spawnDraggableUnit(
          unit.unitId,
          unit.star,
          { zone: "board", index: slot },
          pos.x,
          pos.y,
          78
        );
      }
    }
  }

  private drawBenchSlots(): void {
    const positions = [
      { x: 74, y: 590 },
      { x: 406, y: 590 },
    ];

    for (let i = 0; i < gameSession.run.bench.length; i++) {
      const pos = positions[i] ?? { x: 74 + i * 332, y: 590 };
      drawArenaPad(this, pos.x, pos.y, 82, 60, "bench");

      this.add
        .text(pos.x, pos.y - 23, "YEDEK", {
          fontFamily: FONT_MAIN,
          fontSize: "9px",
          fontStyle: "bold",
          color: "#fef3c7",
          stroke: INK_HEX,
          strokeThickness: 2.5,
        })
        .setOrigin(0.5);

      this.dropZones.push({
        zone: "bench",
        index: i,
        x: pos.x,
        y: pos.y,
        w: 86,
        h: 68,
      });

      const unit = gameSession.run.bench[i];
      if (unit) {
        this.spawnDraggableUnit(
          unit.unitId,
          unit.star,
          { zone: "bench", index: i },
          pos.x,
          pos.y + 2,
          56
        );
      }
    }
  }

  private drawShopDockAndCards(): void {
    drawShopDockBackground(this, gameSession.run.gold);

    const offers = gameSession.run.shop;
    const cardW = 122;
    const cardH = 108;
    const xs = [98, 240, 382];
    const cy = 710;

    offers.forEach((offer, idx) => {
      const cx = xs[idx] ?? 240;
      const def = gameSession.getUnitDef(offer.unitId);
      const palette = ROLE_COLORS[def.rol] ?? ROLE_COLORS.Tank!;
      const canAfford = gameSession.run.gold >= offer.cost;

      const cardContainer = this.add.container(cx, cy).setDepth(90);
      const g = this.add.graphics();

      g.fillStyle(0x2c1e16, 0.45);
      g.fillRoundedRect(-cardW / 2, -cardH / 2 + 4, cardW, cardH, 12);

      // Clean warm cream-white card (no dark inner square — transparent PNG hero sits right on cream!)
      g.fillStyle(offer.purchased ? 0xb8a389 : 0xfff8e7, offer.purchased ? 0.45 : 1);
      g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 12);
      g.lineStyle(3, INK, 1);
      g.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 12);

      cardContainer.add(g);

      if (offer.purchased) {
        cardContainer.add(
          this.add
            .text(0, 0, "✓", {
              fontFamily: FONT_MAIN,
              fontSize: "30px",
              fontStyle: "bold",
              color: "#5c3d22",
            })
            .setOrigin(0.5)
        );
        return;
      }

      // Soft warm cream-tan arch glow behind character (like concept cards!)
      const softHalo = this.add.graphics();
      softHalo.fillStyle(palette.fill, 0.16);
      softHalo.fillCircle(0, -14, 30);
      cardContainer.add(softHalo);

      const texKey = `unit_${def.id}`;
      if (this.textures.exists(texKey)) {
        const img = this.add.image(0, -14, texKey).setDisplaySize(66, 66);
        cardContainer.add(img);
      }

      // Role color corner pill
      const roleG = this.add.graphics();
      roleG.fillStyle(palette.fill, 1);
      roleG.fillRoundedRect(-cardW / 2 + 6, -cardH / 2 + 6, 46, 15, 5);
      roleG.lineStyle(1.5, INK, 1);
      roleG.strokeRoundedRect(-cardW / 2 + 6, -cardH / 2 + 6, 46, 15, 5);
      cardContainer.add(roleG);

      cardContainer.add(
        this.add
          .text(-cardW / 2 + 29, -cardH / 2 + 13, t(`role.${def.rol}`).slice(0, 6), {
            fontFamily: FONT_MAIN,
            fontSize: "9px",
            fontStyle: "bold",
            color: "#ffffff",
            stroke: INK_HEX,
            strokeThickness: 2.5,
          })
          .setOrigin(0.5)
      );

      // Unit name
      cardContainer.add(
        this.add
          .text(0, 22, t(def.adAnahtari), {
            fontFamily: FONT_MAIN,
            fontSize: "12px",
            fontStyle: "bold",
            color: "#2c1e16",
          })
          .setOrigin(0.5)
      );

      // Chunky Gold Coin + Price
      const coin = drawCartoonCoin(this, -12, 40, 9);
      const priceText = this.add
        .text(8, 40, String(offer.cost), {
          fontFamily: FONT_MAIN,
          fontSize: "16px",
          fontStyle: "bold",
          color: canAfford ? "#2c1e16" : "#b91c1c",
        })
        .setOrigin(0, 0.5);
      cardContainer.add([coin, priceText]);

      cardContainer.setSize(cardW, cardH);
      cardContainer.setInteractive({ useHandCursor: true });

      cardContainer.on("pointerover", () => {
        this.showUnitTooltip(def.id, cx);
        this.tweens.add({ targets: cardContainer, y: cy - 5, duration: 90, ease: "Quad.easeOut" });
      });
      cardContainer.on("pointerout", () => {
        this.hideUnitTooltip();
        this.tweens.add({ targets: cardContainer, y: cy, duration: 90, ease: "Quad.easeOut" });
      });
      cardContainer.on("pointerdown", () => {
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
                ? "Yer yok (birim sürükleyip sat)"
                : "Alınamadı"
          );
        }
      });
    });

    const pendingToast = this.registry.get("shopToast") as string | undefined;
    if (pendingToast) {
      this.registry.remove("shopToast");
      this.showToast(pendingToast, "#fef08a");
    }
  }

  private drawBottomActionBar(): void {
    const canReroll = gameSession.run.gold >= gameSession.config.economy.rerollCost;

    const rerollBtn = createCartoonButton(this, 126, 818, 92, 56, {
      fill: 0x2f9cf4,
      bevel: 0x1a65b0,
      highlight: 0x93c5fd,
      radius: 14,
      disabled: !canReroll,
      onClick: () => {
        if (gameSession.reroll()) {
          sfx.playReroll();
          this.scene.restart();
        }
      },
    });
    rerollBtn.add(drawCartoonDice(this, 0, -2));

    const costCoin = drawCartoonCoin(this, 32, 18, 9);
    const costTxt = this.add
      .text(32, 18, String(gameSession.config.economy.rerollCost), {
        fontFamily: FONT_MAIN,
        fontSize: "11px",
        fontStyle: "bold",
        color: "#2c1e16",
      })
      .setOrigin(0.5);
    rerollBtn.add([costCoin, costTxt]);

    createCartoonButton(this, 308, 818, 232, 56, {
      fill: 0xcfe81d,
      bevel: 0x8da60b,
      highlight: 0xf7ff9e,
      label: t("shop.fight"),
      fontSize: "26px",
      radius: 16,
      onClick: () => {
        if (!gameSession.canFight()) {
          this.showToast(t("shop.need_unit"), "#fca5a5");
          return;
        }
        sfx.playBattleStart();
        gameSession.startBattle();
        this.scene.start("BattleScene");
      },
    });
  }

  private createSellDragOverlay(): void {
    this.sellOverlay = this.add.container(240, 710).setDepth(130).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0xb91c1c, 0.94);
    g.fillRoundedRect(-212, -58, 424, 116, 14);
    g.lineStyle(3.5, 0xfef08a, 1);
    g.strokeRoundedRect(-212, -58, 424, 116, 14);
    const txt = this.add
      .text(0, 0, t("shop.sell_hint"), {
        fontFamily: FONT_MAIN,
        fontSize: "20px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.sellOverlay.add([g, txt]);

    this.dropZones.push({
      zone: "sell",
      index: 0,
      x: 240,
      y: 710,
      w: 424,
      h: 124,
    });
  }

  private showUnitTooltip(unitId: string, anchorX: number): void {
    this.hideUnitTooltip();
    const def = gameSession.getUnitDef(unitId);
    const tx = Phaser.Math.Clamp(anchorX, 132, 348);
    const ty = 626;

    this.tooltipContainer = this.add.container(tx, ty).setDepth(160);
    const g = this.add.graphics();
    g.fillStyle(0x1e293b, 0.96);
    g.fillRoundedRect(-124, -28, 248, 54, 10);
    g.lineStyle(2.5, 0xfacc15, 1);
    g.strokeRoundedRect(-124, -28, 248, 54, 10);

    const header = this.add
      .text(0, -14, `${t(def.adAnahtari)}  •  ♥${def.can}  ⚔${def.hasar}`, {
        fontFamily: FONT_MAIN,
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fde047",
      })
      .setOrigin(0.5);

    const desc = this.add
      .text(0, 9, t(`unit.${def.id}.desc`), {
        fontFamily: FONT_MAIN,
        fontSize: "11px",
        color: "#f8fafc",
        align: "center",
        wordWrap: { width: 230 },
      })
      .setOrigin(0.5);

    this.tooltipContainer.add([g, header, desc]);
  }

  private hideUnitTooltip(): void {
    this.tooltipContainer?.destroy();
    this.tooltipContainer = undefined;
  }

  private toggleSettingsModal(): void {
    if (this.settingsModal) {
      this.settingsModal.destroy();
      this.settingsModal = undefined;
      return;
    }

    const m = this.add.container(0, 0).setDepth(220);
    const dimmer = this.add
      .rectangle(240, 430, 480, 860, 0x000000, 0.55)
      .setInteractive();
    dimmer.on("pointerdown", () => this.toggleSettingsModal());
    m.add(dimmer);

    const panel = this.add.graphics();
    panel.fillStyle(0x2c476b, 1);
    panel.fillRoundedRect(70, 220, 340, 350, 20);
    panel.fillStyle(0xfff8e7, 1);
    panel.fillRoundedRect(82, 272, 316, 282, 14);
    panel.lineStyle(3.5, INK, 1);
    panel.strokeRoundedRect(70, 220, 340, 350, 20);
    panel.strokeRoundedRect(82, 272, 316, 282, 14);
    m.add(panel);

    m.add(
      this.add
        .text(240, 246, "AYARLAR", {
          fontFamily: FONT_MAIN,
          fontSize: "22px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 4,
        })
        .setOrigin(0.5)
    );

    const layout = gameSession.config.board.layout;
    const mergeLabel = gameSession.getMergePresetLabel();

    m.add(
      createCartoonButton(this, 240, 320, 260, 48, {
        fill: 0x3b82f6,
        bevel: 0x1d4ed8,
        highlight: 0x93c5fd,
        label: t("settings.layout", { v: layout }),
        fontSize: "17px",
        onClick: () => {
          gameSession.toggleLayout();
          this.scene.restart();
        },
      })
    );

    m.add(
      createCartoonButton(this, 240, 382, 260, 48, {
        fill: 0xf59e0b,
        bevel: 0xb45309,
        highlight: 0xfde68a,
        label: t("settings.merge", { v: mergeLabel }),
        fontSize: "17px",
        onClick: () => {
          gameSession.cycleMergePreset();
          this.scene.restart();
        },
      })
    );

    m.add(
      createCartoonButton(this, 240, 444, 260, 48, {
        fill: 0x10b981,
        bevel: 0x047857,
        highlight: 0x6ee7b7,
        label: `Dil / Lang: ${t("settings.lang")}`,
        fontSize: "17px",
        onClick: () => {
          toggleLocale();
          this.scene.restart();
        },
      })
    );

    m.add(
      createCartoonButton(this, 240, 510, 170, 44, {
        fill: 0xef4444,
        bevel: 0xb91c1c,
        highlight: 0xfca5a5,
        label: "Kapat",
        fontSize: "16px",
        onClick: () => this.toggleSettingsModal(),
      })
    );

    this.settingsModal = m;
  }

  private spawnDraggableUnit(
    unitId: string,
    star: 1 | 2 | 3,
    ref: ZoneRef,
    x: number,
    y: number,
    size: number
  ): void {
    const def = gameSession.getUnitDef(unitId);
    const sprite = new UnitSprite(this, x, y, {
      unitDef: def,
      star,
      team: "A",
      showBars: false,
      showName: false,
      size,
    });
    sprite.setDepth(Math.round(y / 10));
    sprite.setSize(size + 8, size + 8);
    sprite.setInteractive({ draggable: true, useHandCursor: true });
    sprite.setData("zoneRef", ref);
    sprite.setData("originX", x);
    sprite.setData("originY", y);
    sprite.setData("originDepth", Math.round(y / 10));
    this.input.setDraggable(sprite);
  }

  private setupDragHandlers(): void {
    this.input.on("dragstart", (_pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => {
      this.hideUnitTooltip();
      const sprite = obj as UnitSprite;
      sprite.setDepth(150);
      sprite.setScale(1.15);
      this.sellOverlay?.setVisible(true);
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
      this.sellOverlay?.setVisible(false);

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
      sprite.setDepth((sprite.getData("originDepth") as number) ?? 40);
      sprite.setPosition(
        sprite.getData("originX") as number,
        sprite.getData("originY") as number
      );
    });
  }

  private showToast(msg: string, color = "#fef08a"): void {
    if (this.toastText) this.toastText.destroy();
    this.toastText = this.add
      .text(240, 356, msg, {
        fontFamily: FONT_MAIN,
        fontSize: "18px",
        fontStyle: "bold",
        color,
        stroke: INK_HEX,
        strokeThickness: 5,
        backgroundColor: "#2c1e16cc",
        padding: { x: 14, y: 7 },
      })
      .setOrigin(0.5)
      .setDepth(200);

    this.time.delayedCall(1700, () => {
      this.toastText?.destroy();
    });
  }
}
