import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene.js";
import { LobbyScene } from "./scenes/LobbyScene.js";
import { ShopScene } from "./scenes/ShopScene.js";
import { BattleScene } from "./scenes/BattleScene.js";
import { ResultScene } from "./scenes/ResultScene.js";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  width: 480,
  height: 860,
  backgroundColor: "#83c847",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, LobbyScene, ShopScene, BattleScene, ResultScene],
};

new Phaser.Game(config);
