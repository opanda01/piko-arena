import Phaser from "phaser";
import { gameSession } from "../state/gameSession.js";
import { FONT_MAIN, INK, INK_HEX } from "../ui/cartoonUi.js";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload(): void {
    this.cameras.main.setBackgroundColor("#83c847");

    const title = this.add
      .text(240, 380, "PİKO ARENA", {
        fontFamily: FONT_MAIN,
        fontSize: "38px",
        fontStyle: "bold",
        color: "#fde047",
        stroke: INK_HEX,
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    const g = this.add.graphics();
    g.fillStyle(0x2c476b, 1);
    g.fillRoundedRect(108, 430, 264, 22, 11);
    g.lineStyle(3, INK, 1);
    g.strokeRoundedRect(108, 430, 264, 22, 11);
    const barFill = this.add.rectangle(112, 441, 0, 14, 0xcfe81d).setOrigin(0, 0.5);

    this.load.on("progress", (val: number) => {
      barFill.width = 256 * val;
    });

    this.load.on("complete", () => {
      title.destroy();
      g.destroy();
      barFill.destroy();
    });

    for (const unit of gameSession.config.units) {
      this.load.image(`unit_${unit.id}`, `/assets/units/${unit.id}.png`);
    }
  }

  create(): void {
    this.scene.start("LobbyScene");
  }
}
