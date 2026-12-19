import Phaser from "phaser";
import type { ArenaThemeId } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";

export const FONT_MAIN = '"Fredoka", "Nunito", system-ui, sans-serif';
export const INK = 0x1e1610;
export const INK_HEX = "#1e1610";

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
    grass: 0x7ac440,
    hillLight: 0x91d955,
    hillDark: 0x62ab2d,
    cliff: 0x966734,
    sand: 0xecd399,
    sandCenter: 0xf6e6bb,
    sandShade: 0xd6b572,
    tuft: 0x76bf3c,
    tuftStroke: 0x385c1b,
    pebbleDark: 0xb8a37e,
    pebbleLight: 0xded0b2,
    bushDark: 0x428720,
    bushLight: 0x69bd33,
    stoneDark: 0x757d87,
    stoneMid: 0xb6bec7,
    stoneLight: 0xdbe1e8,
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
    grass: 0x67bae3,
    hillLight: 0x8fd4f5,
    hillDark: 0x4698c4,
    cliff: 0x3b7199,
    sand: 0xdcf4ff,
    sandCenter: 0xf2fbff,
    sandShade: 0xb6e1f7,
    tuft: 0xbce7fc,
    tuftStroke: 0x2a5a7d,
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
  volcano: {
    grass: 0x451a1a,
    hillLight: 0x6b221e,
    hillDark: 0x2b0e0e,
    cliff: 0xf97316,
    sand: 0x5c3a31,
    sandCenter: 0x7a4b3e,
    sandShade: 0x3d221c,
    tuft: 0xfb923c,
    tuftStroke: 0x9a3412,
    pebbleDark: 0x291815,
    pebbleLight: 0x573b36,
    bushDark: 0x991b1b,
    bushLight: 0xef4444,
    stoneDark: 0x262020,
    stoneMid: 0x4a3f3f,
    stoneLight: 0xf97316,
    flowerPetal: 0xfef08a,
    flowerCore: 0xef4444,
  },
  sakura: {
    grass: 0xe88cb5,
    hillLight: 0xf7b2d1,
    hillDark: 0xc96594,
    cliff: 0x9d4d73,
    sand: 0xfdecf3,
    sandCenter: 0xfff7fa,
    sandShade: 0xf4cde0,
    tuft: 0xf472b6,
    tuftStroke: 0x831843,
    pebbleDark: 0xb58da3,
    pebbleLight: 0xe6cfe0,
    bushDark: 0xdb2777,
    bushLight: 0xf9a8d4,
    stoneDark: 0x7c6f7a,
    stoneMid: 0xb8aeb8,
    stoneLight: 0xebe6eb,
    flowerPetal: 0xffffff,
    flowerCore: 0xf472b6,
  },
  galaxy: {
    grass: 0x1e1b4b,
    hillLight: 0x312e81,
    hillDark: 0x110e2e,
    cliff: 0x7c3aed,
    sand: 0x2e236c,
    sandCenter: 0x4335a7,
    sandShade: 0x1b1445,
    tuft: 0xa78bfa,
    tuftStroke: 0x4c1d95,
    pebbleDark: 0x3b2d7a,
    pebbleLight: 0x818cf8,
    bushDark: 0x4c1d95,
    bushLight: 0x8b5cf6,
    stoneDark: 0x1e1b4b,
    stoneMid: 0x4f46e5,
    stoneLight: 0x38bdf8,
    flowerPetal: 0xe0e7ff,
    flowerCore: 0xfde047,
  },
};

export function drawArenaPad(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  side: "A" | "B",
  highlighted = false
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const oy = 18;
  const ow = w;
  const oh = Math.round(h * 0.44);

  g.fillStyle(0x4a311b, 0.28);
  g.fillEllipse(0, oy + 4, ow + 4, oh + 2);

  if (side === "A") {
    g.fillStyle(highlighted ? 0xdcfa24 : 0xf5b82e, 1);
    g.fillEllipse(0, oy, ow + (highlighted ? 10 : 4), oh + (highlighted ? 8 : 4));
    g.lineStyle(2.4, INK, 0.9);
    g.strokeEllipse(0, oy, ow + (highlighted ? 10 : 4), oh + (highlighted ? 8 : 4));
    g.fillStyle(highlighted ? 0x65d936 : 0x38a3eb, 0.92);
    g.fillEllipse(0, oy - 1, ow - 6, oh - 4);
    g.fillStyle(0xb8ecff, 0.48);
    g.fillEllipse(0, oy - 4, ow * 0.62, oh * 0.44);
  } else {
    g.fillStyle(0xdc534c, 0.9);
    g.fillEllipse(0, oy, ow, oh);
    g.lineStyle(2.2, INK, 0.85);
    g.strokeEllipse(0, oy, ow, oh);
    g.fillStyle(0xf5928c, 0.46);
    g.fillEllipse(0, oy - 2, ow * 0.72, oh * 0.54);
  }

  return g;
}

export function drawSunnyArenaBackdrop(
  scene: Phaser.Scene,
  targetLayer: Phaser.GameObjects.Container,
  themeOverride?: ArenaThemeId
): void {
  const theme = themeOverride ?? gameSession.activeTheme;
  const customKey = `arena_bg_${theme}`;
  if (scene.textures.exists(customKey)) {
    const img = scene.add.image(240, 390, customKey);
    img.setDisplaySize(480, 1020);
    targetLayer.add(img);
    return;
  }

  const p = PALETTES[theme] ?? PALETTES.meadow;
  const g = scene.add.graphics();
  targetLayer.add(g);

  // 1. Base meadow / grove / frost terrain (extended above y=0 for battle camera pan-down)
  g.fillStyle(p.grass, 1);
  g.fillRect(0, -160, 480, 1060);

  g.fillStyle(p.hillLight, 0.78);
  g.fillEllipse(120, 68, 260, 96);
  g.fillEllipse(370, 76, 240, 90);
  g.fillEllipse(240, 600, 440, 140);

  g.fillStyle(p.hillDark, 0.5);
  g.fillEllipse(18, 320, 74, 340);
  g.fillEllipse(462, 320, 74, 340);

  // 2. Expansive battlefield clearing (y = 104..574, midline y = 338)
  g.fillStyle(p.cliff, 1);
  g.fillRoundedRect(18, 102, 444, 474, 38);
  g.lineStyle(3, INK, 0.85);
  g.strokeRoundedRect(18, 102, 444, 474, 38);

  g.fillStyle(p.sand, 1);
  g.fillRoundedRect(23, 110, 434, 460, 34);

  g.fillStyle(p.sandCenter, 0.78);
  g.fillEllipse(240, 338, 376, 330);

  g.fillStyle(p.sandShade, 0.45);
  g.fillRoundedRect(30, 114, 420, 24, 14);

  g.fillStyle(p.tuft, 1);
  for (let gx = 54; gx <= 426; gx += 38) {
    g.fillEllipse(gx, 108, 32, 14);
  }
  g.lineStyle(2, p.tuftStroke, 0.75);
  for (let gx = 54; gx <= 426; gx += 38) {
    g.strokeEllipse(gx, 108, 32, 14);
  }

  // 3. Stepping pebbles along center midline (y = 338)
  const stones: Array<[number, number, number, number]> = [
    [66, 338, 32, 16],
    [114, 332, 38, 18],
    [164, 342, 24, 14],
    [240, 336, 28, 15],
    [316, 341, 26, 14],
    [364, 332, 38, 18],
    [414, 338, 28, 16],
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
  drawFence(136, 92);
  drawFence(344, 92);

  // 5. Stone / Ice corner rocks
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
  drawStoneBlock(4, 90, 36, 24);
  drawStoneBlock(36, 82, 36, 24);
  drawStoneBlock(440, 90, 36, 24);
  drawStoneBlock(408, 82, 36, 24);

  // 6. Outer edge bushes / evergreens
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
  drawBush(10, 224, 0.95);
  drawBush(470, 224, 0.95);
  drawBush(10, 456, 1.0);
  drawBush(470, 456, 1.0);
  drawBush(16, 588, 1.1);
  drawBush(464, 588, 1.1);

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
  drawDaisy(205, 86);
  drawDaisy(14, 336);
  drawDaisy(466, 336);
  drawDaisy(148, 594);
  drawDaisy(332, 594);
}
