import Phaser from "phaser";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";

export class ResultScene extends Phaser.Scene {
  constructor() {
    super("ResultScene");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#141b2d");
    const summary = gameSession.lastRunSummary;
    if (!summary) {
      this.scene.start("ShopScene");
      return;
    }

    const isVictory = summary.outcome === "victory";
    const accent = isVictory ? 0x22c55e : 0xf97316;
    const titleColor = isVictory ? "#4ade80" : "#fb923c";

    this.add
      .rectangle(210, 360, 356, 380, 0x0f172a, 0.96)
      .setStrokeStyle(3, accent);

    this.add
      .text(210, 224, t(isVictory ? "result.victory" : "result.defeat"), {
        fontSize: "28px",
        fontStyle: "bold",
        color: titleColor,
      })
      .setOrigin(0.5);

    this.add
      .text(
        210,
        282,
        t("result.summary", {
          wins: summary.wins,
          losses: summary.losses,
          rounds: summary.rounds,
        }),
        {
          fontSize: "15px",
          fontStyle: "bold",
          color: "#f8fafc",
        }
      )
      .setOrigin(0.5);

    const deltaStr =
      summary.trophyDelta >= 0 ? `+${summary.trophyDelta}` : `${summary.trophyDelta}`;
    this.add
      .text(
        210,
        336,
        t("result.trophy_change", {
          delta: deltaStr,
          total: summary.newTrophies,
          league: t(summary.newLeague.nameKey),
        }),
        {
          fontSize: "15px",
          fontStyle: "bold",
          color: "#facc15",
        }
      )
      .setOrigin(0.5);

    if (summary.promoted) {
      this.add
        .text(210, 378, t("result.promoted", { league: t(summary.newLeague.nameKey) }), {
          fontSize: "15px",
          fontStyle: "bold",
          color: "#38bdf8",
        })
        .setOrigin(0.5);
    } else if (summary.floorSaved) {
      this.add
        .text(210, 378, t("result.floor_saved"), {
          fontSize: "13px",
          fontStyle: "bold",
          color: "#38bdf8",
        })
        .setOrigin(0.5);
    }

    const btn = this.add
      .rectangle(210, 476, 236, 52, 0x16a34a, 1)
      .setStrokeStyle(2, 0x86efac)
      .setInteractive({ useHandCursor: true });

    this.add
      .text(210, 476, t("result.play_again"), {
        fontSize: "16px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    btn.on("pointerdown", () => {
      gameSession.startNewRun();
      this.scene.start("ShopScene");
    });
  }
}
