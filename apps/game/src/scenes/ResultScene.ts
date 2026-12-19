import Phaser from "phaser";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { drawSunnyArenaBackdrop } from "../ui/arenaBackdrop.js";
import {
  createCartoonButton,
  drawCartoonCoin,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/cartoonUi.js";

export class ResultScene extends Phaser.Scene {
  constructor() {
    super("ResultScene");
  }

  create(): void {
    drawSunnyArenaBackdrop(this);
    const summary = gameSession.lastRunSummary;
    if (!summary) {
      this.scene.start("LobbyScene");
      return;
    }

    this.add.rectangle(240, 430, 480, 860, 0x000000, 0.48);

    const isDaily = summary.mode === "daily";
    const isVictory = summary.outcome === "victory";
    const bannerColor = isDaily ? 0x9333ea : isVictory ? 0x22c55e : 0xf97316;
    const titleText = isDaily
      ? t("result.daily_title")
      : t(isVictory ? "result.victory" : "result.defeat");

    const card = this.add.graphics();
    card.fillStyle(bannerColor, 1);
    card.fillRoundedRect(40, 128, 400, 588, 24);
    card.fillStyle(0xfff8e7, 1);
    card.fillRoundedRect(52, 202, 376, 496, 16);
    card.lineStyle(3.5, INK, 1);
    card.strokeRoundedRect(40, 128, 400, 588, 24);
    card.strokeRoundedRect(52, 202, 376, 496, 16);

    this.add
      .text(240, 166, titleText, {
        fontFamily: FONT_MAIN,
        fontSize: "30px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    this.add
      .text(
        240,
        244,
        t("result.summary", {
          wins: summary.wins,
          losses: summary.losses,
          rounds: summary.rounds,
        }),
        {
          fontFamily: FONT_MAIN,
          fontSize: "19px",
          fontStyle: "bold",
          color: "#2c1e16",
        }
      )
      .setOrigin(0.5);

    if (isDaily) {
      this.add
        .text(240, 286, t("result.daily_best", { best: summary.dailyBestWins }), {
          fontFamily: FONT_MAIN,
          fontSize: "17px",
          fontStyle: "bold",
          color: "#7e22ce",
        })
        .setOrigin(0.5);
    } else {
      const deltaStr =
        summary.trophyDelta >= 0 ? `+${summary.trophyDelta}` : `${summary.trophyDelta}`;
      this.add
        .text(
          240,
          286,
          t("result.trophy_change", {
            delta: deltaStr,
            total: summary.newTrophies,
            league: t(summary.newLeague.nameKey),
          }),
          {
            fontFamily: FONT_MAIN,
            fontSize: "17px",
            fontStyle: "bold",
            color: "#b45309",
          }
        )
        .setOrigin(0.5);

      if (summary.promoted) {
        this.add
          .text(240, 320, t("result.promoted", { league: t(summary.newLeague.nameKey) }), {
            fontFamily: FONT_MAIN,
            fontSize: "16px",
            fontStyle: "bold",
            color: "#0284c7",
          })
          .setOrigin(0.5);
      } else if (summary.floorSaved) {
        this.add
          .text(240, 320, t("result.floor_saved"), {
            fontFamily: FONT_MAIN,
            fontSize: "14px",
            fontStyle: "bold",
            color: "#0284c7",
          })
          .setOrigin(0.5);
      }
    }

    // Interactive Cosmetic Chest Reward Box (ZERO P2W!)
    this.drawInteractiveChest(240, 446, summary.chest.tier, summary.chest.nameKey, summary.chest.coins);

    // Bottom Action Buttons: Lobby & Play Again
    createCartoonButton(this, 148, 636, 152, 56, {
      fill: 0x3b82f6,
      bevel: 0x1d4ed8,
      highlight: 0x93c5fd,
      label: t("result.lobby"),
      fontSize: "19px",
      onClick: () => {
        if (!summary.chestOpened) gameSession.openPendingChest();
        this.scene.start("LobbyScene");
      },
    });

    createCartoonButton(this, 324, 636, 174, 56, {
      fill: 0xcfe81d,
      bevel: 0x8da60b,
      highlight: 0xf7ff9e,
      label: t("result.play_again"),
      fontSize: "19px",
      onClick: () => {
        if (!summary.chestOpened) gameSession.openPendingChest();
        gameSession.startNewRun(summary.mode);
        this.scene.start("ShopScene");
      },
    });
  }

  private drawInteractiveChest(
    x: number,
    y: number,
    tier: "bronze" | "silver" | "gold",
    nameKey: string,
    coins: number
  ): void {
    const chestColors =
      tier === "gold"
        ? { body: 0xeab308, lid: 0xfacc15, trim: 0xfef08a }
        : tier === "silver"
          ? { body: 0x64748b, lid: 0x94a3b8, trim: 0xe2e8f0 }
          : { body: 0x92400e, lid: 0xb45309, trim: 0xfbbf24 };

    const container = this.add.container(x, y);
    const g = this.add.graphics();
    // Shadow
    g.fillStyle(0x2c1e16, 0.25);
    g.fillEllipse(0, 44, 118, 24);
    // Chest body
    g.fillStyle(chestColors.body, 1);
    g.fillRoundedRect(-54, -10, 108, 52, 10);
    g.lineStyle(3, INK, 1);
    g.strokeRoundedRect(-54, -10, 108, 52, 10);
    // Chest lid
    g.fillStyle(chestColors.lid, 1);
    g.fillRoundedRect(-58, -42, 116, 36, 12);
    g.lineStyle(3, INK, 1);
    g.strokeRoundedRect(-58, -42, 116, 36, 12);
    // Center clasp
    g.fillStyle(chestColors.trim, 1);
    g.fillRoundedRect(-14, -18, 28, 26, 6);
    g.lineStyle(2.5, INK, 1);
    g.strokeRoundedRect(-14, -18, 28, 26, 6);
    container.add(g);

    const label = this.add
      .text(x, y + 72, `${t(nameKey)} — ${t("chest.tap")}`, {
        fontFamily: FONT_MAIN,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#b45309",
      })
      .setOrigin(0.5);

    const wiggle = this.tweens.add({
      targets: container,
      angle: { from: -4, to: 4 },
      scaleX: 1.04,
      scaleY: 0.96,
      duration: 280,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    container.setSize(124, 96);
    container.setInteractive({ useHandCursor: true });
    container.on("pointerdown", () => {
      const earned = gameSession.openPendingChest();
      if (earned <= 0) return;

      wiggle.stop();
      container.setAngle(0);
      sfx.playMerge(3);

      this.tweens.add({
        targets: container,
        scale: 1.22,
        duration: 150,
        yoyo: true,
        ease: "Back.easeOut",
      });

      drawCartoonCoin(this, x - 64, y + 72, 11);
      label.setText(t("chest.opened", { coins }));
      label.setColor("#15803d");

      const pop = this.add
        .text(x, y - 48, `+${earned} 🪙`, {
          fontFamily: FONT_MAIN,
          fontSize: "26px",
          fontStyle: "bold",
          color: "#fde047",
          stroke: INK_HEX,
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      this.tweens.add({
        targets: pop,
        y: y - 96,
        alpha: 0,
        duration: 950,
        ease: "Quad.easeOut",
        onComplete: () => pop.destroy(),
      });
    });
  }
}
