import Phaser from "phaser";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { drawSunnyArenaBackdrop } from "../ui/arenaBackdrop.js";
import {
  createCartoonButton,
  drawCartoonTrophy,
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
      this.scene.start("ShopScene");
      return;
    }

    this.add.rectangle(240, 430, 480, 860, 0x000000, 0.45);

    const isVictory = summary.outcome === "victory";
    const bannerColor = isVictory ? 0x22c55e : 0xf97316;

    const card = this.add.graphics();
    card.fillStyle(bannerColor, 1);
    card.fillRoundedRect(48, 200, 384, 432, 24);
    card.fillStyle(0xfff8e7, 1);
    card.fillRoundedRect(60, 276, 360, 340, 16);
    card.lineStyle(3.5, INK, 1);
    card.strokeRoundedRect(48, 200, 384, 432, 24);
    card.strokeRoundedRect(60, 276, 360, 340, 16);

    this.add
      .text(240, 238, t(isVictory ? "result.victory" : "result.defeat"), {
        fontFamily: FONT_MAIN,
        fontSize: "30px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    const trophy = drawCartoonTrophy(this, 240, 330, summary.wins);
    trophy.setScale(1.75);

    this.add
      .text(
        240,
        392,
        t("result.summary", {
          wins: summary.wins,
          losses: summary.losses,
          rounds: summary.rounds,
        }),
        {
          fontFamily: FONT_MAIN,
          fontSize: "18px",
          fontStyle: "bold",
          color: "#2c1e16",
        }
      )
      .setOrigin(0.5);

    const deltaStr =
      summary.trophyDelta >= 0 ? `+${summary.trophyDelta}` : `${summary.trophyDelta}`;
    this.add
      .text(
        240,
        440,
        t("result.trophy_change", {
          delta: deltaStr,
          total: summary.newTrophies,
          league: t(summary.newLeague.nameKey),
        }),
        {
          fontFamily: FONT_MAIN,
          fontSize: "18px",
          fontStyle: "bold",
          color: "#b45309",
        }
      )
      .setOrigin(0.5);

    if (summary.promoted) {
      this.add
        .text(240, 484, t("result.promoted", { league: t(summary.newLeague.nameKey) }), {
          fontFamily: FONT_MAIN,
          fontSize: "17px",
          fontStyle: "bold",
          color: "#0284c7",
        })
        .setOrigin(0.5);
    } else if (summary.floorSaved) {
      this.add
        .text(240, 484, t("result.floor_saved"), {
          fontFamily: FONT_MAIN,
          fontSize: "15px",
          fontStyle: "bold",
          color: "#0284c7",
        })
        .setOrigin(0.5);
    }

    createCartoonButton(this, 240, 558, 256, 60, {
      fill: 0xcfe81d,
      bevel: 0x8da60b,
      highlight: 0xf7ff9e,
      label: t("result.play_again"),
      fontSize: "21px",
      onClick: () => {
        gameSession.startNewRun();
        this.scene.start("ShopScene");
      },
    });
  }
}
