import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene.js";
import { ShopScene } from "./scenes/ShopScene.js";
import { BattleScene } from "./scenes/BattleScene.js";
import { ResultScene } from "./scenes/ResultScene.js";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  width: 420,
  height: 780,
  backgroundColor: "#141b2d",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, ShopScene, BattleScene, ResultScene],
};

new Phaser.Game(config);
