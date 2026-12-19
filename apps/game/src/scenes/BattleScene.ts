import Phaser from "phaser";
import { BATTLE_EMOTES, type BattleResult } from "@piko-arena/core";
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
  private lastEmoteAt = 0;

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
    this.drawChildSafeEmoteBar();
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
    for (const team of ["A", "B"] as const) {
      for (let slot = 0; slot < 4; slot++) {
        const pos = getArenaSlotPosition(team, slot);
        drawArenaPad(this, pos.x, pos.y, 84, 74, team);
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

    const tg = this.add.graphics();
    tg.fillStyle(0x2c476b, 1);
    tg.fillRoundedRect(172, 62, 136, 30, 12);
    tg.lineStyle(2.8, INK, 1);
    tg.strokeRoundedRect(172, 62, 136, 30, 12);

    this.timerText = this.add
      .text(240, 77, "0.0s / 20s", {
        fontFamily: FONT_MAIN,
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    createCornerIconButton(this, 448, 78, sfx.muted ? "sound_off" : "sound_on", () => {
      sfx.toggleMute();
    });

    const dg = this.add.graphics();
    dg.fillStyle(0x2a4569, 1);
    dg.fillRect(0, 756, 480, 104);
    dg.fillStyle(0x395b87, 1);
    dg.fillRect(0, 756, 480, 7);
    dg.lineStyle(3, INK, 1);
    dg.lineBetween(0, 756, 480, 756);

    const speedBtn = createCartoonButton(this, 94, 810, 132, 54, {
      fill: 0x3b82f6,
      bevel: 0x1d4ed8,
      highlight: 0x93c5fd,
      label: `${gameSession.battleSpeed}x`,
      fontSize: "21px",
      onClick: () => {
        const next = gameSession.cycleSpeed();
        const label = speedBtn.list.find((o) => o instanceof Phaser.GameObjects.Text) as
          | Phaser.GameObjects.Text
          | undefined;
        label?.setText(`${next}x`);
      },
    });

    createCartoonButton(this, 240, 810, 132, 54, {
      fill: 0xf59e0b,
      bevel: 0xb45309,
      highlight: 0xfde68a,
      label: t("battle.log_toggle"),
      fontSize: "17px",
      onClick: () => {
        this.logVisible = !this.logVisible;
        this.logContainer.setVisible(this.logVisible);
        if (this.logVisible) this.refreshLogText();
      },
    });

    createCartoonButton(this, 386, 810, 132, 54, {
      fill: 0x10b981,
      bevel: 0x047857,
      highlight: 0x6ee7b7,
      label: t("battle.skip"),
      fontSize: "18px",
      onClick: () => {
        this.replayer.skipToEnd();
      },
    });
  }

  /** Predefined child-safe battle emotes (zero free chat, COPPA/GDPR-K friendly). */
  private drawChildSafeEmoteBar(): void {
    const y = 706;
    const xs = [108, 196, 284, 372];

    BATTLE_EMOTES.forEach((emote, idx) => {
      const bx = xs[idx] ?? 240;
      const btn = createCartoonButton(this, bx, y, 76, 42, {
        fill: 0xfff8e7,
        bevel: 0xd6c4a5,
        highlight: 0xffffff,
        radius: 14,
        onClick: () => {
          const now = performance.now();
          if (now - this.lastEmoteAt < 800) return;
          this.lastEmoteAt = now;
          sfx.playBuy();
          this.spawnEmoteBubble("A", `${emote.emoji} ${t(emote.textKey)}`);

          // Friendly ghost occasionally replies with an emote!
          if (Phaser.Math.Between(0, 1) === 1) {
            this.time.delayedCall(700, () => {
              if (this.modalShown) return;
              const reply = BATTLE_EMOTES[Phaser.Math.Between(0, BATTLE_EMOTES.length - 1)]!;
              this.spawnEmoteBubble("B", `${reply.emoji} ${t(reply.textKey)}`);
            });
          }
        },
      });
      btn.add(
        this.add
          .text(0, -2, emote.emoji, { fontSize: "20px" })
          .setOrigin(0.5)
      );
    });
  }

  private spawnEmoteBubble(side: "A" | "B", text: string): void {
    const x = side === "A" ? 132 : 348;
    const y = side === "A" ? 624 : 136;

    const bubble = this.add.container(x, y).setDepth(130).setScale(0.3);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(-68, -22, 136, 42, 14);
    g.lineStyle(2.8, INK, 1);
    g.strokeRoundedRect(-68, -22, 136, 42, 14);

    const txt = this.add
      .text(0, -1, text, {
        fontFamily: FONT_MAIN,
        fontSize: "15px",
        fontStyle: "bold",
        color: "#2c1e16",
      })
      .setOrigin(0.5);

    bubble.add([g, txt]);

    this.tweens.add({
      targets: bubble,
      scale: 1,
      duration: 180,
      ease: "Back.easeOut",
    });

    this.time.delayedCall(1450, () => {
      this.tweens.add({
        targets: bubble,
        alpha: 0,
        y: y - 16,
        duration: 240,
        onComplete: () => bubble.destroy(),
      });
    });
  }

  private createLogOverlay(): void {
    this.logContainer = this.add.container(0, 0).setDepth(150).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0x1e293b, 0.94);
    g.fillRoundedRect(24, 118, 432, 550, 16);
    g.lineStyle(3, 0xfacc15, 1);
    g.strokeRoundedRect(24, 118, 432, 550, 16);

    const title = this.add.text(40, 134, "Olay Günlüğü (Son 24 satır)", {
      fontFamily: FONT_MAIN,
      fontSize: "15px",
      fontStyle: "bold",
      color: "#fde047",
    });
    this.logText = this.add.text(40, 164, "", {
      fontSize: "11px",
      fontFamily: "Consolas, monospace",
      color: "#f1f5f9",
      lineSpacing: 5,
      wordWrap: { width: 400 },
    });
    this.logContainer.add([g, title, this.logText]);
  }

  private refreshLogText(): void {
    const recent = this.replayer.logLines.slice(-24);
    this.logText.setText(recent.join("\n"));
  }

  private showResultModal(result: BattleResult): void {
    if (result.winner === "A") sfx.playVictory();
    else if (result.winner === "B") sfx.playDefeat();

    const overlay = this.add.container(0, 0).setDepth(220);
    overlay.add(this.add.rectangle(240, 430, 480, 860, 0x000000, 0.52));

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
    card.fillRoundedRect(54, 250, 372, 306, 22);
    card.fillStyle(0xfff8e7, 1);
    card.fillRoundedRect(66, 314, 348, 226, 16);
    card.lineStyle(3.5, INK, 1);
    card.strokeRoundedRect(54, 250, 372, 306, 22);
    card.strokeRoundedRect(66, 314, 348, 226, 16);
    overlay.add(card);

    overlay.add(
      this.add
        .text(240, 282, t(titleKey), {
          fontFamily: FONT_MAIN,
          fontSize: "32px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 5,
        })
        .setOrigin(0.5)
    );

    overlay.add(
      this.add
        .text(240, 352, t(`battle.reason_${result.reason}`), {
          fontFamily: FONT_MAIN,
          fontSize: "15px",
          fontStyle: "bold",
          color: "#2c1e16",
          align: "center",
          wordWrap: { width: 310 },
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
          .text(240, 402, t("battle.mvp", { unit: `${side}: ${unitName}`, dmg: mvpDmg }), {
            fontFamily: FONT_MAIN,
            fontSize: "16px",
            fontStyle: "bold",
            color: "#b45309",
          })
          .setOrigin(0.5)
      );
    }

    overlay.add(
      this.add
        .text(
          240,
          436,
          `Sen: %${Math.round(result.teamAHpBp / 100)}  •  Rakip: %${Math.round(result.teamBHpBp / 100)}`,
          {
            fontFamily: FONT_MAIN,
            fontSize: "14px",
            color: "#6b5442",
          }
        )
        .setOrigin(0.5)
    );

    overlay.add(
      createCartoonButton(this, 240, 496, 224, 54, {
        fill: 0xcfe81d,
        bevel: 0x8da60b,
        highlight: 0xf7ff9e,
        label: t("battle.continue"),
        fontSize: "21px",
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
