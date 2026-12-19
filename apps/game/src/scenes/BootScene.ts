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
      .text(210, 336, "PİKO ARENA", {
        fontFamily: FONT_MAIN,
        fontSize: "34px",
        fontStyle: "bold",
        color: "#fde047",
        stroke: INK_HEX,
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const g = this.add.graphics();
    g.fillStyle(0x2c476b, 1);
    g.fillRoundedRect(88, 382, 244, 20, 10);
    g.lineStyle(3, INK, 1);
    g.strokeRoundedRect(88, 382, 244, 20, 10);
    const barFill = this.add.rectangle(92, 392, 0, 12, 0xcfe81d).setOrigin(0, 0.5);

    this.load.on("progress", (val: number) => {
      barFill.width = 236 * val;
    });

    this.load.on("complete", () => {
      title.destroy();
      g.destroy();
      barFill.destroy();
    });

    for (const unit of gameSession.config.units) {
      this.load.image(`unit_${unit.id}`, `/assets/units/${unit.id}.jpg`);
    }
  }

  create(): void {
    this.scene.start("ShopScene");
  }
}
