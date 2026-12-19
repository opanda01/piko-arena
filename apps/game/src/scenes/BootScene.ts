import Phaser from "phaser";
import { gameSession } from "../state/gameSession.js";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload(): void {
    this.cameras.main.setBackgroundColor("#141b2d");

    const title = this.add
      .text(210, 340, "PİKO ARENA", {
        fontSize: "28px",
        fontStyle: "bold",
        color: "#facc15",
      })
      .setOrigin(0.5);

    const barBg = this.add.rectangle(210, 392, 240, 14, 0x0f172a).setStrokeStyle(2, 0x334155);
    const barFill = this.add.rectangle(92, 392, 0, 10, 0x38bdf8).setOrigin(0, 0.5);

    this.load.on("progress", (val: number) => {
      barFill.width = 236 * val;
    });

    this.load.on("complete", () => {
      title.destroy();
      barBg.destroy();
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
