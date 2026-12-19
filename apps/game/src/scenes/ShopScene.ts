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
    // Left corner menu button (opens clean settings popup)
    createCornerIconButton(this, 30, 82, "menu", () => {
      this.toggleSettingsModal();
    });

    // Right corner sound toggle button
    createCornerIconButton(this, 390, 82, sfx.muted ? "sound_off" : "sound_on", () => {
      sfx.toggleMute();
      this.scene.restart();
    });

    // Active synergy pills centered cleanly above the stone wall
    const syns = gameSession.getActiveSynergies().slice(0, 3);
    if (syns.length > 0) {
      const chipW = 94;
      const totalW = syns.length * chipW + (syns.length - 1) * 6;
      let sx = 210 - totalW / 2 + chipW / 2;

      for (const s of syns) {
        const pal = ROLE_COLORS[s.role] ?? ROLE_COLORS.Tank!;
        const active = s.activeTier > 0;
        const g = this.add.graphics();
        g.fillStyle(active ? pal.fill : 0x2c476b, active ? 1 : 0.9);
        g.fillRoundedRect(sx - chipW / 2, 70, chipW, 24, 10);
        g.lineStyle(2.4, active ? 0xfacc15 : INK, 1);
        g.strokeRoundedRect(sx - chipW / 2, 70, chipW, 24, 10);

        this.add
          .text(sx, 82, `${t(s.nameKey)} ${s.uniqueCount}/${s.nextThreshold}`, {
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
    const padW = layout === "1x4" ? 76 : 84;
    const padH = layout === "1x4" ? 84 : 74;

    // 1. Enemy Preview Row (top half of sunny clearing — coral-red pads!)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition(layout, "B", slot);
      drawArenaPad(this, pos.x, pos.y, padW, padH, "B");

      const enemyUnit = opp.slots[slot];
      if (enemyUnit) {
        const def = gameSession.getUnitDef(enemyUnit.unitId);
        const sp = new UnitSprite(this, pos.x, pos.y - 2, {
          unitDef: def,
          star: enemyUnit.star,
          team: "B",
          showBars: false,
          showName: false,
          size: layout === "1x4" ? 56 : 52,
        });
        sp.setDepth(15);
      }
    }

    // 2. Player Row (bottom half of sunny clearing — sky-blue golden-rimmed pads!)
    for (let slot = 0; slot < 4; slot++) {
      const pos = getArenaSlotPosition(layout, "A", slot);
      drawArenaPad(this, pos.x, pos.y, padW, padH, "A");

      // Subtle slot order indicator on empty front slot
      if (slot === 0) {
        this.add
          .text(pos.x, pos.y + padH / 2 - 9, t("shop.front"), {
            fontFamily: FONT_MAIN,
            fontSize: "10px",
            fontStyle: "bold",
            color: "#fef9c3",
            stroke: INK_HEX,
            strokeThickness: 3,
          })
          .setOrigin(0.5);
      }

      this.dropZones.push({
        zone: "board",
        index: slot,
        x: pos.x,
        y: pos.y,
        w: padW,
        h: padH,
      });

      const unit = gameSession.run.board[slot];
      if (unit) {
        this.spawnDraggableUnit(
          unit.unitId,
          unit.star,
          { zone: "board", index: slot },
          pos.x,
          pos.y - 2,
          layout === "1x4" ? 58 : 52
        );
      }
    }
  }

  private drawBenchSlots(): void {
    // 2 compact wooden reserve slots cleanly flanking the raised Gold Coin pill!
    const positions = [
      { x: 74, y: 472 },
      { x: 346, y: 472 },
    ];

    for (let i = 0; i < gameSession.run.bench.length; i++) {
      const pos = positions[i] ?? { x: 74 + i * 272, y: 472 };
      drawArenaPad(this, pos.x, pos.y, 76, 56, "bench");

      this.add
        .text(pos.x, pos.y - 22, "YEDEK", {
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
        w: 76,
        h: 56,
      });

      const unit = gameSession.run.bench[i];
      if (unit) {
        this.spawnDraggableUnit(unit.unitId, unit.star, { zone: "bench", index: i }, pos.x, pos.y + 2, 42);
      }
    }
  }

  private drawShopDockAndCards(): void {
    drawShopDockBackground(this, gameSession.run.gold);

    const offers = gameSession.run.shop;
    const cardW = 104;
    const cardH = 122;
    const xs = [88, 210, 332];
    const cy = 608;

    offers.forEach((offer, idx) => {
      const cx = xs[idx] ?? 210;
      const def = gameSession.getUnitDef(offer.unitId);
      const palette = ROLE_COLORS[def.rol] ?? ROLE_COLORS.Tank!;
      const canAfford = gameSession.run.gold >= offer.cost;

      const cardContainer = this.add.container(cx, cy).setDepth(30);
      const g = this.add.graphics();

      // Card shadow on wooden plank
      g.fillStyle(0x2c1e16, 0.45);
      g.fillRoundedRect(-cardW / 2, -cardH / 2 + 4, cardW, cardH, 12);

      // Crisp cream-white card body (matching concept art!)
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

      // Inner framed hero portrait box
      const artBg = this.add.graphics();
      artBg.fillStyle(0x1e293b, 1);
      artBg.fillRoundedRect(-41, -50, 82, 68, 8);
      cardContainer.add(artBg);

      const texKey = `unit_${def.id}`;
      if (this.textures.exists(texKey)) {
        const img = this.add.image(0, -16, texKey).setDisplaySize(78, 64);
        cardContainer.add(img);
      }

      const artRim = this.add.graphics();
      artRim.lineStyle(2.4, palette.fill, 1);
      artRim.strokeRoundedRect(-41, -50, 82, 68, 8);
      // Role badge pill on top-left of card art
      artRim.fillStyle(palette.fill, 1);
      artRim.fillRoundedRect(-40, -49, 44, 15, 5);
      artRim.lineStyle(1.5, INK, 1);
      artRim.strokeRoundedRect(-40, -49, 44, 15, 5);
      cardContainer.add(artRim);

      cardContainer.add(
        this.add
          .text(-18, -42, t(`role.${def.rol}`).slice(0, 6), {
            fontFamily: FONT_MAIN,
            fontSize: "9px",
            fontStyle: "bold",
            color: "#ffffff",
            stroke: INK_HEX,
            strokeThickness: 2.5,
          })
          .setOrigin(0.5)
      );

      // Unit name on cream card
      cardContainer.add(
        this.add
          .text(0, 27, t(def.adAnahtari), {
            fontFamily: FONT_MAIN,
            fontSize: "12px",
            fontStyle: "bold",
            color: "#2c1e16",
          })
          .setOrigin(0.5)
      );

      // Chunky Gold Coin + Price (matching concept art!)
      const coin = drawCartoonCoin(this, -12, 46, 9);
      const priceText = this.add
        .text(8, 46, String(offer.cost), {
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

    // Glossy Sky-Blue Dice Button (Reroll)
    const rerollBtn = createCartoonButton(this, 108, 732, 82, 58, {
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

    // Small 1-gold cost pill on corner of dice button
    const costCoin = drawCartoonCoin(this, 28, 18, 9);
    const costTxt = this.add
      .text(28, 18, String(gameSession.config.economy.rerollCost), {
        fontFamily: FONT_MAIN,
        fontSize: "11px",
        fontStyle: "bold",
        color: "#2c1e16",
      })
      .setOrigin(0.5);
    rerollBtn.add([costCoin, costTxt]);

    // Big Glossy Lime-Yellow SAVAŞ! Button
    createCartoonButton(this, 272, 732, 212, 58, {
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
    this.sellOverlay = this.add.container(210, 608).setDepth(90).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0xb91c1c, 0.92);
    g.fillRoundedRect(-182, -64, 364, 128, 14);
    g.lineStyle(3.5, 0xfef08a, 1);
    g.strokeRoundedRect(-182, -64, 364, 128, 14);
    const txt = this.add
      .text(0, 0, t("shop.sell_hint"), {
        fontFamily: FONT_MAIN,
        fontSize: "19px",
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
      x: 210,
      y: 608,
      w: 364,
      h: 132,
    });
  }

  private showUnitTooltip(unitId: string, anchorX: number): void {
    this.hideUnitTooltip();
    const def = gameSession.getUnitDef(unitId);
    const tx = Phaser.Math.Clamp(anchorX, 118, 302);
    const ty = 528;

    this.tooltipContainer = this.add.container(tx, ty).setDepth(140);
    const g = this.add.graphics();
    g.fillStyle(0x1e293b, 0.96);
    g.fillRoundedRect(-110, -28, 220, 52, 10);
    g.lineStyle(2.5, 0xfacc15, 1);
    g.strokeRoundedRect(-110, -28, 220, 52, 10);

    const header = this.add
      .text(0, -14, `${t(def.adAnahtari)}  •  ♥${def.can}  ⚔${def.hasar}`, {
        fontFamily: FONT_MAIN,
        fontSize: "12px",
        fontStyle: "bold",
        color: "#fde047",
      })
      .setOrigin(0.5);

    const desc = this.add
      .text(0, 8, t(`unit.${def.id}.desc`), {
        fontFamily: FONT_MAIN,
        fontSize: "10px",
        color: "#f8fafc",
        align: "center",
        wordWrap: { width: 204 },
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

    const m = this.add.container(0, 0).setDepth(200);
    const dimmer = this.add
      .rectangle(210, 390, 420, 780, 0x000000, 0.55)
      .setInteractive();
    dimmer.on("pointerdown", () => this.toggleSettingsModal());
    m.add(dimmer);

    const panel = this.add.graphics();
    panel.fillStyle(0x2c476b, 1);
    panel.fillRoundedRect(50, 190, 320, 340, 20);
    panel.fillStyle(0xfff8e7, 1);
    panel.fillRoundedRect(62, 240, 296, 276, 14);
    panel.lineStyle(3.5, INK, 1);
    panel.strokeRoundedRect(50, 190, 320, 340, 20);
    panel.strokeRoundedRect(62, 240, 296, 276, 14);
    m.add(panel);

    m.add(
      this.add
        .text(210, 216, "AYARLAR", {
          fontFamily: FONT_MAIN,
          fontSize: "20px",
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
      createCartoonButton(this, 210, 286, 250, 46, {
        fill: 0x3b82f6,
        bevel: 0x1d4ed8,
        highlight: 0x93c5fd,
        label: t("settings.layout", { v: layout }),
        fontSize: "16px",
        onClick: () => {
          gameSession.toggleLayout();
          this.scene.restart();
        },
      })
    );

    m.add(
      createCartoonButton(this, 210, 346, 250, 46, {
        fill: 0xf59e0b,
        bevel: 0xb45309,
        highlight: 0xfde68a,
        label: t("settings.merge", { v: mergeLabel }),
        fontSize: "16px",
        onClick: () => {
          gameSession.cycleMergePreset();
          this.scene.restart();
        },
      })
    );

    m.add(
      createCartoonButton(this, 210, 406, 250, 46, {
        fill: 0x10b981,
        bevel: 0x047857,
        highlight: 0x6ee7b7,
        label: `Dil / Lang: ${t("settings.lang")}`,
        fontSize: "16px",
        onClick: () => {
          toggleLocale();
          this.scene.restart();
        },
      })
    );

    m.add(
      createCartoonButton(this, 210, 470, 160, 42, {
        fill: 0xef4444,
        bevel: 0xb91c1c,
        highlight: 0xfca5a5,
        label: "Kapat",
        fontSize: "15px",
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
    sprite.setDepth(25);
    sprite.setSize(size + 14, size + 14);
    sprite.setInteractive({ draggable: true, useHandCursor: true });
    sprite.setData("zoneRef", ref);
    sprite.setData("originX", x);
    sprite.setData("originY", y);
    this.input.setDraggable(sprite);
  }

  private setupDragHandlers(): void {
    this.input.on("dragstart", (_pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => {
      this.hideUnitTooltip();
      const sprite = obj as UnitSprite;
      sprite.setDepth(120);
      sprite.setScale(1.14);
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
      sprite.setDepth(25);
      sprite.setPosition(
        sprite.getData("originX") as number,
        sprite.getData("originY") as number
      );
    });
  }

  private showToast(msg: string, color = "#fef08a"): void {
    if (this.toastText) this.toastText.destroy();
    this.toastText = this.add
      .text(210, 308, msg, {
        fontFamily: FONT_MAIN,
        fontSize: "16px",
        fontStyle: "bold",
        color,
        stroke: INK_HEX,
        strokeThickness: 5,
        backgroundColor: "#2c1e16cc",
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(180);

    this.time.delayedCall(1700, () => {
      this.toastText?.destroy();
    });
  }
}
