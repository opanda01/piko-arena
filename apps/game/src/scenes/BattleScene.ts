import Phaser from "phaser";
import type { BattleResult } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { BattleReplayer, getArenaSlotPosition } from "../view/BattleReplayer.js";
import { sfx } from "../audio/sfx.js";
import { drawSunnyArenaBackdrop } from "../ui/arenaBackdrop.js";
import {
  createCartoonButton,
  createCornerIconButton,
  drawArenaPad,
  drawConceptTopHud,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/cartoonUi.js";

export class BattleScene extends Phaser.Scene {
  private replayer!: BattleReplayer;
  private timerText!: Phaser.GameObjects.Text;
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

    const result = gameSession.lastBattleResult;
    if (!result) {
      this.scene.start("ShopScene");
      return;
    }

    drawSunnyArenaBackdrop(this);
    this.drawBattleArenaPads();
    this.drawHudAndControls();
    this.createLogOverlay();

    this.replayer = new BattleReplayer(this, result, {
      onTickUpdate: (tick, isOvertime) => {
        const sec = (tick / gameSession.config.battle.ticksPerSecond).toFixed(1);
        const maxSec = (
          gameSession.config.battle.maxTicks / gameSession.config.battle.ticksPerSecond
        ).toFixed(0);
        this.timerText.setText(isOvertime ? `⚡ ${sec}s / ${maxSec}s` : `${sec}s / ${maxSec}s`);
        this.timerText.setColor(isOvertime ? "#fde047" : "#ffffff");
      },
      onLogAppend: () => {
        if (this.logVisible) {
          this.refreshLogText();
        }
      },
      onComplete: () => {
        if (!this.modalShown) {
          this.modalShown = true;
          this.time.delayedCall(380, () => this.showResultModal(result));
        }
      },
    });
  }

  override update(_time: number, delta: number): void {
    this.replayer?.update(delta);
  }

  private drawBattleArenaPads(): void {
    const layout = gameSession.config.board.layout;
    const padW = layout === "1x4" ? 76 : 84;
    const padH = layout === "1x4" ? 84 : 74;

    for (const team of ["A", "B"] as const) {
      for (let slot = 0; slot < 4; slot++) {
        const pos = getArenaSlotPosition(layout, team, slot);
        drawArenaPad(this, pos.x, pos.y, padW, padH, team);
      }
    }
  }

  private drawHudAndControls(): void {
    const run = gameSession.run;
    const oppName = gameSession.lastOpponent?.nickname ?? "Rakip";

    drawConceptTopHud(this, {
      roundLabel: t("hud.round", { n: Math.max(1, run.history.length) }),
      lives: run.lives,
      maxLives: gameSession.config.run.startingLives,
      wins: run.wins,
      nickname: oppName,
    });

    // Timer pill centered above the stone wall
    const tg = this.add.graphics();
    tg.fillStyle(0x2c476b, 1);
    tg.fillRoundedRect(146, 66, 128, 30, 12);
    tg.lineStyle(2.8, INK, 1);
    tg.strokeRoundedRect(146, 66, 128, 30, 12);

    this.timerText = this.add
      .text(210, 81, "0.0s / 20s", {
        fontFamily: FONT_MAIN,
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    // Top-right sound button
    createCornerIconButton(this, 390, 82, sfx.muted ? "sound_off" : "sound_on", () => {
      sfx.toggleMute();
    });

    // Bottom wooden/steel battle control dock (y = 560..780)
    const dg = this.add.graphics();
    dg.fillStyle(0x2a4569, 1);
    dg.fillRect(0, 668, 420, 112);
    dg.fillStyle(0x395b87, 1);
    dg.fillRect(0, 668, 420, 8);
    dg.lineStyle(3, INK, 1);
    dg.lineBetween(0, 668, 420, 668);

    const speedBtn = createCartoonButton(this, 82, 726, 116, 52, {
      fill: 0x3b82f6,
      bevel: 0x1d4ed8,
      highlight: 0x93c5fd,
      label: `${gameSession.battleSpeed}x`,
      fontSize: "20px",
      onClick: () => {
        const next = gameSession.cycleSpeed();
        const label = speedBtn.list.find((o) => o instanceof Phaser.GameObjects.Text) as
          | Phaser.GameObjects.Text
          | undefined;
        label?.setText(`${next}x`);
      },
    });

    createCartoonButton(this, 210, 726, 116, 52, {
      fill: 0xf59e0b,
      bevel: 0xb45309,
      highlight: 0xfde68a,
      label: t("battle.log_toggle"),
      fontSize: "16px",
      onClick: () => {
        this.logVisible = !this.logVisible;
        this.logContainer.setVisible(this.logVisible);
        if (this.logVisible) this.refreshLogText();
      },
    });

    createCartoonButton(this, 338, 726, 116, 52, {
      fill: 0x10b981,
      bevel: 0x047857,
      highlight: 0x6ee7b7,
      label: t("battle.skip"),
      fontSize: "17px",
      onClick: () => {
        this.replayer.skipToEnd();
      },
    });
  }

  private createLogOverlay(): void {
    this.logContainer = this.add.container(0, 0).setDepth(140).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0x1e293b, 0.94);
    g.fillRoundedRect(18, 120, 384, 520, 16);
    g.lineStyle(3, 0xfacc15, 1);
    g.strokeRoundedRect(18, 120, 384, 520, 16);

    const title = this.add.text(32, 134, "Olay Günlüğü (Son 22 satır)", {
      fontFamily: FONT_MAIN,
      fontSize: "14px",
      fontStyle: "bold",
      color: "#fde047",
    });
    this.logText = this.add.text(32, 162, "", {
      fontSize: "10px",
      fontFamily: "Consolas, monospace",
      color: "#f1f5f9",
      lineSpacing: 5,
      wordWrap: { width: 356 },
    });
    this.logContainer.add([g, title, this.logText]);
  }

  private refreshLogText(): void {
    const recent = this.replayer.logLines.slice(-22);
    this.logText.setText(recent.join("\n"));
  }

  private showResultModal(result: BattleResult): void {
    if (result.winner === "A") sfx.playVictory();
    else if (result.winner === "B") sfx.playDefeat();

    const overlay = this.add.container(0, 0).setDepth(200);
    overlay.add(this.add.rectangle(210, 390, 420, 780, 0x000000, 0.52));

    const headerColor =
      result.winner === "A" ? 0x22c55e : result.winner === "B" ? 0xef4444 : 0xf59e0b;
    const titleKey =
      result.winner === "A"
        ? "battle.win"
        : result.winner === "B"
          ? "battle.loss"
          : "battle.draw";

    const card = this.add.graphics();
    card.fillStyle(headerColor, 1);
    card.fillRoundedRect(38, 224, 344, 290, 22);
    card.fillStyle(0xfff8e7, 1);
    card.fillRoundedRect(50, 286, 320, 214, 16);
    card.lineStyle(3.5, INK, 1);
    card.strokeRoundedRect(38, 224, 344, 290, 22);
    card.strokeRoundedRect(50, 286, 320, 214, 16);
    overlay.add(card);

    overlay.add(
      this.add
        .text(210, 256, t(titleKey), {
          fontFamily: FONT_MAIN,
          fontSize: "30px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 5,
        })
        .setOrigin(0.5)
    );

    overlay.add(
      this.add
        .text(210, 322, t(`battle.reason_${result.reason}`), {
          fontFamily: FONT_MAIN,
          fontSize: "14px",
          fontStyle: "bold",
          color: "#2c1e16",
          align: "center",
          wordWrap: { width: 290 },
        })
        .setOrigin(0.5)
    );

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
          .text(210, 370, t("battle.mvp", { unit: `${side}: ${unitName}`, dmg: mvpDmg }), {
            fontFamily: FONT_MAIN,
            fontSize: "15px",
            fontStyle: "bold",
            color: "#b45309",
          })
          .setOrigin(0.5)
      );
    }

    overlay.add(
      this.add
        .text(
          210,
          402,
          `Sen: %${Math.round(result.teamAHpBp / 100)}  •  Rakip: %${Math.round(result.teamBHpBp / 100)}`,
          {
            fontFamily: FONT_MAIN,
            fontSize: "13px",
            color: "#6b5442",
          }
        )
        .setOrigin(0.5)
    );

    overlay.add(
      createCartoonButton(this, 210, 460, 210, 52, {
        fill: 0xcfe81d,
        bevel: 0x8da60b,
        highlight: 0xf7ff9e,
        label: t("battle.continue"),
        fontSize: "20px",
        onClick: () => {
          if (gameSession.run.status === "finished") {
            this.scene.start("ResultScene");
          } else {
            this.scene.start("ShopScene");
          }
        },
      })
    );
  }
}
