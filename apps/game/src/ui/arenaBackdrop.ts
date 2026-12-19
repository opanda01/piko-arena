import Phaser from "phaser";
import type { ArenaThemeId } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { INK } from "./cartoonUi.js";

interface ThemePalette {
  grass: number;
  hillLight: number;
  hillDark: number;
  cliff: number;
  sand: number;
  sandCenter: number;
  sandShade: number;
  tuft: number;
  tuftStroke: number;
  pebbleDark: number;
  pebbleLight: number;
  bushDark: number;
  bushLight: number;
  stoneDark: number;
  stoneMid: number;
  stoneLight: number;
  flowerPetal: number;
  flowerCore: number;
}

const PALETTES: Record<ArenaThemeId, ThemePalette> = {
  meadow: {
    grass: 0x83c847,
    hillLight: 0x95d658,
    hillDark: 0x6fb337,
    cliff: 0x9c6e3b,
    sand: 0xebd298,
    sandCenter: 0xf4e2b4,
    sandShade: 0xd8b775,
    tuft: 0x7ac140,
    tuftStroke: 0x3b5e1d,
    pebbleDark: 0xb8a37e,
    pebbleLight: 0xd9c8a7,
    bushDark: 0x478c24,
    bushLight: 0x6ebd35,
    stoneDark: 0x7c828c,
    stoneMid: 0xb9c0c9,
    stoneLight: 0xdbe0e6,
    flowerPetal: 0xffffff,
    flowerCore: 0xfacc15,
  },
  autumn: {
    grass: 0xd48b2e,
    hillLight: 0xe6a145,
    hillDark: 0xb56d1c,
    cliff: 0x7c4520,
    sand: 0xf0c992,
    sandCenter: 0xf7dbb0,
    sandShade: 0xd9a86c,
    tuft: 0xc97b24,
    tuftStroke: 0x6b3a0f,
    pebbleDark: 0x9e7a56,
    pebbleLight: 0xc9a882,
    bushDark: 0xb93818,
    bushLight: 0xe85d28,
    stoneDark: 0x7d6b5d,
    stoneMid: 0xb5a394,
    stoneLight: 0xd9ccc1,
    flowerPetal: 0xfef08a,
    flowerCore: 0xea580c,
  },
  frost: {
    grass: 0x6ebee6,
    hillLight: 0x93d5f5,
    hillDark: 0x4ba0cc,
    cliff: 0x3e749c,
    sand: 0xdcf4ff,
    sandCenter: 0xf0faff,
    sandShade: 0xb8e2f8,
    tuft: 0xbce7fc,
    tuftStroke: 0x2c5c80,
    pebbleDark: 0x7aa8c4,
    pebbleLight: 0xb8dcf0,
    bushDark: 0x1e607a,
    bushLight: 0x3288a8,
    stoneDark: 0x5d89a8,
    stoneMid: 0x9ac6e3,
    stoneLight: 0xd9f0ff,
    flowerPetal: 0xffffff,
    flowerCore: 0x38bdf8,
  },
};

export function drawSunnyArenaBackdrop(scene: Phaser.Scene, themeOverride?: ArenaThemeId): void {
  const theme = themeOverride ?? gameSession.activeTheme;
  if (theme === "meadow" && scene.textures.exists("arena_bg")) {
    const img = scene.add.image(240, 430, "arena_bg");
    img.setDisplaySize(480, 860);
    return;
  }

  const p = PALETTES[theme] ?? PALETTES.meadow;
  const g = scene.add.graphics();

  // 1. Meadow / Grove / Snowfield base
  g.fillStyle(p.grass, 1);
  g.fillRect(0, 0, 480, 860);

  g.fillStyle(p.hillLight, 0.78);
  g.fillEllipse(120, 72, 260, 96);
  g.fillEllipse(370, 80, 240, 90);
  g.fillEllipse(240, 624, 420, 120);

  g.fillStyle(p.hillDark, 0.52);
  g.fillEllipse(20, 320, 74, 340);
  g.fillEllipse(460, 320, 74, 340);

  // 2. Expansive battlefield clearing (y = 108..614)
  g.fillStyle(p.cliff, 1);
  g.fillRoundedRect(20, 106, 440, 510, 38);
  g.lineStyle(3, INK, 0.85);
  g.strokeRoundedRect(20, 106, 440, 510, 38);

  g.fillStyle(p.sand, 1);
  g.fillRoundedRect(25, 114, 430, 496, 34);

  g.fillStyle(p.sandCenter, 0.78);
  g.fillEllipse(240, 360, 370, 360);

  g.fillStyle(p.sandShade, 0.45);
  g.fillRoundedRect(32, 118, 416, 26, 14);

  g.fillStyle(p.tuft, 1);
  for (let gx = 54; gx <= 426; gx += 38) {
    g.fillEllipse(gx, 112, 32, 14);
  }
  g.lineStyle(2, p.tuftStroke, 0.75);
  for (let gx = 54; gx <= 426; gx += 38) {
    g.strokeEllipse(gx, 112, 32, 14);
  }

  // 3. Stepping pebbles along center midline
  const stones: Array<[number, number, number, number]> = [
    [66, 360, 32, 17],
    [114, 352, 38, 19],
    [164, 363, 24, 14],
    [240, 357, 28, 15],
    [316, 362, 26, 14],
    [364, 352, 38, 19],
    [414, 360, 28, 16],
  ];
  for (const [sx, sy, sw, sh] of stones) {
    g.fillStyle(p.pebbleDark, 0.85);
    g.fillRoundedRect(sx - sw / 2, sy - sh / 2 + 2, sw, sh, 7);
    g.fillStyle(p.pebbleLight, 1);
    g.fillRoundedRect(sx - sw / 2, sy - sh / 2, sw, sh, 7);
    g.lineStyle(1.8, p.pebbleDark, 0.75);
    g.strokeRoundedRect(sx - sw / 2, sy - sh / 2, sw, sh, 7);
  }

  // 4. Wooden fences at the top edge
  const drawFence = (fx: number, fy: number) => {
    g.fillStyle(0xa86f38, 1);
    g.fillRoundedRect(fx - 28, fy - 9, 56, 8, 3);
    g.fillRoundedRect(fx - 28, fy + 2, 56, 8, 3);
    g.lineStyle(2.2, INK, 1);
    g.strokeRoundedRect(fx - 28, fy - 9, 56, 8, 3);
    g.strokeRoundedRect(fx - 28, fy + 2, 56, 8, 3);
    for (const px of [fx - 20, fx + 20]) {
      g.fillStyle(0x945d2a, 1);
      g.fillRoundedRect(px - 6, fy - 17, 12, 30, 4);
      g.fillStyle(0xc98b4e, 0.85);
      g.fillRoundedRect(px - 4, fy - 15, 8, 6, 2);
      g.lineStyle(2.4, INK, 1);
      g.strokeRoundedRect(px - 6, fy - 17, 12, 30, 4);
    }
  };
  drawFence(136, 94);
  drawFence(344, 94);

  // 5. Stone / Ice walls on upper corners
  const drawStoneBlock = (bx: number, by: number, bw: number, bh: number) => {
    g.fillStyle(p.stoneDark, 1);
    g.fillRoundedRect(bx, by + 5, bw, bh, 7);
    g.fillStyle(p.stoneMid, 1);
    g.fillRoundedRect(bx, by, bw, bh - 3, 7);
    g.fillStyle(p.stoneLight, 0.7);
    g.fillRoundedRect(bx + 3, by + 2, bw - 6, 7, 4);
    g.lineStyle(2.4, INK, 1);
    g.strokeRoundedRect(bx, by, bw, bh + 2, 7);
  };
  drawStoneBlock(4, 90, 38, 26);
  drawStoneBlock(38, 82, 38, 26);
  drawStoneBlock(2, 116, 28, 32);
  drawStoneBlock(438, 90, 38, 26);
  drawStoneBlock(404, 82, 38, 26);
  drawStoneBlock(450, 116, 28, 32);

  // 6. Bushes / pines along outer edges
  const drawBush = (cx: number, cy: number, scale = 1) => {
    g.fillStyle(p.bushDark, 1);
    g.fillCircle(cx - 12 * scale, cy + 4 * scale, 15 * scale);
    g.fillCircle(cx + 12 * scale, cy + 4 * scale, 15 * scale);
    g.fillCircle(cx, cy - 4 * scale, 18 * scale);
    g.fillStyle(p.bushLight, 1);
    g.fillCircle(cx - 10 * scale, cy + 1 * scale, 11 * scale);
    g.fillCircle(cx + 10 * scale, cy + 1 * scale, 11 * scale);
    g.fillCircle(cx, cy - 7 * scale, 13 * scale);
    g.lineStyle(2.2, INK, 0.85);
    g.strokeCircle(cx, cy - 4 * scale, 18 * scale);
  };
  drawBush(10, 230, 0.95);
  drawBush(470, 230, 0.95);
  drawBush(10, 480, 1.0);
  drawBush(470, 480, 1.0);
  drawBush(14, 624, 1.15);
  drawBush(466, 624, 1.15);

  // 7. Tiny daisies / autumn blooms / snowflakes
  const drawDaisy = (dx: number, dy: number) => {
    g.fillStyle(p.flowerPetal, 1);
    const petals: readonly [number, number][] = [
      [-4, 0],
      [4, 0],
      [0, -4],
      [0, 4],
    ];
    for (const [ox, oy] of petals) {
      g.fillCircle(dx + ox, dy + oy, 3);
    }
    g.fillStyle(p.flowerCore, 1);
    g.fillCircle(dx, dy, 2.5);
  };
  drawDaisy(205, 84);
  drawDaisy(14, 355);
  drawDaisy(466, 355);
  drawDaisy(146, 622);
  drawDaisy(334, 622);
}
