import Phaser from "phaser";
import type { BattleResult } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { BattleReplayer, getBattleSlotPosition } from "../view/BattleReplayer.js";
import { sfx } from "../audio/sfx.js";

export class BattleScene extends Phaser.Scene {
  private replayer!: BattleReplayer;
  private timerText!: Phaser.GameObjects.Text;
  private speedBtnLabel!: Phaser.GameObjects.Text;
  private logContainer!: Phaser.GameObjects.Container;
  private logText!: Phaser.GameObjects.Text;
  private logVisible = false;
  private modalShown = false;

  constructor() {
    super("BattleScene");
  }

  create(): void {
    this.modalShown = false;
    this.logVisible = false;
    this.cameras.main.setBackgroundColor("#141b2d");

    const result = gameSession.lastBattleResult;
    if (!result) {
      this.scene.start("ShopScene");
      return;
    }

    this.drawArenaBackdrop();
    this.drawTopBar();
    this.createLogOverlay();

    this.replayer = new BattleReplayer(this, result, {
      onTickUpdate: (tick, isOvertime) => {
        const sec = (tick / gameSession.config.battle.ticksPerSecond).toFixed(1);
        const maxSec = (
          gameSession.config.battle.maxTicks / gameSession.config.battle.ticksPerSecond
        ).toFixed(0);
        this.timerText.setText(isOvertime ? `⚡ ${sec}s / ${maxSec}s` : `${sec}s / ${maxSec}s`);
        this.timerText.setColor(isOvertime ? "#fb923c" : "#f8fafc");
      },
      onLogAppend: () => {
        if (this.logVisible) {
          this.refreshLogText();
        }
      },
      onComplete: () => {
        if (!this.modalShown) {
          this.modalShown = true;
          this.time.delayedCall(350, () => this.showResultModal(result));
        }
      },
    });
  }

  override update(_time: number, delta: number): void {
    this.replayer?.update(delta);
  }

  private drawArenaBackdrop(): void {
    const layout = gameSession.config.board.layout;
    // Arena floor
    this.add.rectangle(210, 395, 392, 600, 0x1e293b, 0.72).setStrokeStyle(2, 0x334155);

    // Center battle divider line
    const g = this.add.graphics();
    g.lineStyle(2, 0x475569, 0.7);
    g.lineBetween(24, 380, 396, 380);

    // Enemy & player subtle slot circles
    for (const team of ["A", "B"] as const) {
      for (let slot = 0; slot < 4; slot++) {
        const pos = getBattleSlotPosition(layout, team, slot);
        this.add
          .circle(pos.x, pos.y, layout === "1x4" ? 24 : 30, team === "A" ? 0x1e3a8a : 0x450a0a, 0.45)
          .setStrokeStyle(1, team === "A" ? 0x3b82f6 : 0xef4444, 0.5);
      }
    }
  }

  private drawTopBar(): void {
    const oppName = gameSession.lastOpponent?.nickname ?? "Rakip";
    this.add.rectangle(210, 34, 420, 68, 0x0f172a, 0.95);

    this.add
      .text(210, 14, t("battle.vs", { opp: oppName }), {
        fontSize: "14px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5, 0);

    this.timerText = this.add
      .text(210, 38, "0.0s / 20s", {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#94a3b8",
      })
      .setOrigin(0.5, 0);

    // Bottom debug & speed controls
    const y = 736;
    const speedRect = this.add
      .rectangle(80, y, 114, 40, 0x1e293b, 1)
      .setStrokeStyle(2, 0x64748b)
      .setInteractive({ useHandCursor: true });
    this.speedBtnLabel = this.add
      .text(80, y, t("battle.speed", { v: gameSession.battleSpeed }), {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5);
    speedRect.on("pointerdown", () => {
      const next = gameSession.cycleSpeed();
      this.speedBtnLabel.setText(t("battle.speed", { v: next }));
    });

    const logRect = this.add
      .rectangle(210, y, 114, 40, 0x1e293b, 1)
      .setStrokeStyle(2, 0x64748b)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(210, y, t("battle.log_toggle"), {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5);
    logRect.on("pointerdown", () => {
      this.logVisible = !this.logVisible;
      this.logContainer.setVisible(this.logVisible);
      if (this.logVisible) this.refreshLogText();
    });

    const skipRect = this.add
      .rectangle(340, y, 114, 40, 0x334155, 1)
      .setStrokeStyle(2, 0x94a3b8)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(340, y, t("battle.skip"), {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5);
    skipRect.on("pointerdown", () => {
      this.replayer.skipToEnd();
    });
  }

  private createLogOverlay(): void {
    this.logContainer = this.add.container(0, 0).setDepth(120).setVisible(false);
    const bg = this.add
      .rectangle(210, 410, 384, 540, 0x020617, 0.92)
      .setStrokeStyle(2, 0x38bdf8);
    const title = this.add
      .text(30, 152, "Olay Günlüğü (Son 24 satır)", {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#38bdf8",
      });
    this.logText = this.add.text(30, 176, "", {
      fontSize: "10px",
      fontFamily: "Consolas, monospace",
      color: "#e2e8f0",
      lineSpacing: 5,
      wordWrap: { width: 360 },
    });
    this.logContainer.add([bg, title, this.logText]);
  }

  private refreshLogText(): void {
    const recent = this.replayer.logLines.slice(-24);
    this.logText.setText(recent.join("\n"));
  }

  private showResultModal(result: BattleResult): void {
    if (result.winner === "A") sfx.playVictory();
    else if (result.winner === "B") sfx.playDefeat();

    const overlay = this.add.container(0, 0).setDepth(200);
    overlay.add(this.add.rectangle(210, 390, 420, 780, 0x000000, 0.55));

    const border =
      result.winner === "A" ? 0x22c55e : result.winner === "B" ? 0xef4444 : 0xfacc15;
    const titleKey =
      result.winner === "A"
        ? "battle.win"
        : result.winner === "B"
          ? "battle.loss"
          : "battle.draw";
    const titleColor =
      result.winner === "A" ? "#4ade80" : result.winner === "B" ? "#f87171" : "#facc15";

    overlay.add(
      this.add.rectangle(210, 380, 336, 250, 0x0f172a, 0.98).setStrokeStyle(3, border)
    );
    overlay.add(
      this.add
        .text(210, 286, t(titleKey), {
          fontSize: "28px",
          fontStyle: "bold",
          color: titleColor,
        })
        .setOrigin(0.5)
    );

    overlay.add(
      this.add
        .text(210, 332, t(`battle.reason_${result.reason}`), {
          fontSize: "12px",
          color: "#cbd5e1",
          align: "center",
          wordWrap: { width: 290 },
        })
        .setOrigin(0.5)
    );

    // Find top damage dealer for player readability ("why did this battle go this way?")
    let mvpId = "";
    let mvpDmg = 0;
    for (const [actorId, dmg] of Object.entries(result.summary.damageDealtByActor)) {
      if (dmg > mvpDmg) {
        mvpDmg = dmg;
        mvpId = actorId;
      }
    }
    if (mvpId) {
      const parts = mvpId.split("_");
      const side = parts[0] === "A" ? "Sen" : "Rakip";
      const unitId = parts.slice(2).join("_");
      const unitName = t(`unit.${unitId}.name`);
      overlay.add(
        this.add
          .text(210, 376, t("battle.mvp", { unit: `${side}: ${unitName}`, dmg: mvpDmg }), {
            fontSize: "13px",
            fontStyle: "bold",
            color: "#fef08a",
          })
          .setOrigin(0.5)
      );
    }

    // Remaining HP% line + deterministic hash for debug
    overlay.add(
      this.add
        .text(
          210,
          404,
          `Sen: %${Math.round(result.teamAHpBp / 100)}  •  Rakip: %${Math.round(result.teamBHpBp / 100)}  •  #${result.hash}`,
          {
            fontSize: "11px",
            color: "#94a3b8",
          }
        )
        .setOrigin(0.5)
    );

    const btn = this.add
      .rectangle(210, 462, 200, 44, 0x2563eb, 1)
      .setStrokeStyle(2, 0x93c5fd)
      .setInteractive({ useHandCursor: true });
    const btnTxt = this.add
      .text(210, 462, t("battle.continue"), {
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    btn.on("pointerdown", () => {
      if (gameSession.run.status === "finished") {
        this.scene.start("ResultScene");
      } else {
        this.scene.start("ShopScene");
      }
    });

    overlay.add([btn, btnTxt]);
  }
}
