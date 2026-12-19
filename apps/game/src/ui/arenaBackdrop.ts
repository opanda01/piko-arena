import Phaser from "phaser";
import { INK } from "./cartoonUi.js";

/**
 * Draws the sunny lush fantasy meadow arena matching the concept art:
 * sunlit grass, sandy dirt battlefield clearing, chunky stone walls,
 * wooden fences, bushes, daisies, clovers, and center stepping stones.
 * Automatically uses `/assets/arena_bg.jpg` if the user drops a custom image later.
 */
export function drawSunnyArenaBackdrop(scene: Phaser.Scene): void {
  if (scene.textures.exists("arena_bg")) {
    const img = scene.add.image(210, 390, "arena_bg");
    img.setDisplaySize(420, 780);
    return;
  }

  const g = scene.add.graphics();

  // 1. Lush sunny meadow grass base
  g.fillStyle(0x83c847, 1);
  g.fillRect(0, 0, 420, 780);

  // Subtle sunlit grass hills & soft patches
  g.fillStyle(0x95d658, 0.75);
  g.fillEllipse(110, 82, 220, 90);
  g.fillEllipse(325, 92, 200, 85);
  g.fillEllipse(210, 490, 360, 120);

  g.fillStyle(0x6fb337, 0.55);
  g.fillEllipse(26, 260, 86, 220);
  g.fillEllipse(394, 260, 86, 220);
  g.fillEllipse(210, 520, 420, 90);

  // 2. Warm sandy dirt arena clearing (y = 116..496)
  // Dirt earthen cliff lip / shadow edge
  g.fillStyle(0x9c6e3b, 1);
  g.fillRoundedRect(24, 118, 372, 374, 34);
  g.lineStyle(3, INK, 0.85);
  g.strokeRoundedRect(24, 118, 372, 374, 34);

  // Main warm sunlit sand floor
  g.fillStyle(0xebd298, 1);
  g.fillRoundedRect(28, 126, 364, 362, 30);

  // Lighter sunlit center sand patch
  g.fillStyle(0xf2deae, 0.75);
  g.fillEllipse(210, 310, 310, 250);

  // Subtle dirt shading near top & side walls
  g.fillStyle(0xd8b775, 0.48);
  g.fillRoundedRect(34, 130, 352, 26, 14);
  g.fillEllipse(85, 312, 80, 26);
  g.fillEllipse(335, 312, 80, 26);

  // Grass overhang tufts along upper dirt lip
  g.fillStyle(0x7ac140, 1);
  for (let gx = 48; gx <= 372; gx += 34) {
    g.fillEllipse(gx, 124, 28, 14);
  }
  g.lineStyle(2.2, 0x3b5e1d, 0.8);
  for (let gx = 48; gx <= 372; gx += 34) {
    g.strokeEllipse(gx, 124, 28, 14);
  }

  // 3. Stepping pebbles along center dividing line (y ~ 308)
  const stones: Array<[number, number, number, number]> = [
    [62, 312, 28, 16],
    [102, 304, 34, 18],
    [146, 314, 22, 13],
    [274, 312, 26, 14],
    [312, 303, 36, 19],
    [354, 312, 24, 14],
  ];
  for (const [sx, sy, sw, sh] of stones) {
    g.fillStyle(0xb8a37e, 0.85);
    g.fillRoundedRect(sx - sw / 2, sy - sh / 2 + 2, sw, sh, 6);
    g.fillStyle(0xd9c8a7, 1);
    g.fillRoundedRect(sx - sw / 2, sy - sh / 2, sw, sh, 6);
    g.lineStyle(1.8, 0x7a6547, 0.65);
    g.strokeRoundedRect(sx - sw / 2, sy - sh / 2, sw, sh, 6);
  }

  // 4. Wooden fences at the top edge of the clearing
  const drawFence = (fx: number, fy: number) => {
    // Horizontal planks
    g.fillStyle(0xa86f38, 1);
    g.fillRoundedRect(fx - 26, fy - 10, 52, 8, 3);
    g.fillRoundedRect(fx - 26, fy + 1, 52, 8, 3);
    g.lineStyle(2.2, INK, 1);
    g.strokeRoundedRect(fx - 26, fy - 10, 52, 8, 3);
    g.strokeRoundedRect(fx - 26, fy + 1, 52, 8, 3);
    // Vertical fence posts
    for (const px of [fx - 18, fx + 18]) {
      g.fillStyle(0x945d2a, 1);
      g.fillRoundedRect(px - 6, fy - 18, 12, 32, 4);
      g.fillStyle(0xc98b4e, 0.85);
      g.fillRoundedRect(px - 4, fy - 16, 8, 6, 2);
      g.lineStyle(2.4, INK, 1);
      g.strokeRoundedRect(px - 6, fy - 18, 12, 32, 4);
    }
  };
  drawFence(128, 102);
  drawFence(292, 102);

  // 5. Chunky cartoon stone walls on upper-left & upper-right corners
  const drawStoneBlock = (bx: number, by: number, bw: number, bh: number) => {
    g.fillStyle(0x7c828c, 1);
    g.fillRoundedRect(bx, by + 5, bw, bh, 7);
    g.fillStyle(0xb9c0c9, 1);
    g.fillRoundedRect(bx, by, bw, bh - 3, 7);
    g.fillStyle(0xdbe0e6, 0.7);
    g.fillRoundedRect(bx + 3, by + 2, bw - 6, 7, 4);
    g.lineStyle(2.4, INK, 1);
    g.strokeRoundedRect(bx, by, bw, bh + 2, 7);
  };
  // Left stone corner
  drawStoneBlock(4, 96, 36, 26);
  drawStoneBlock(36, 88, 36, 26);
  drawStoneBlock(2, 122, 30, 32);
  drawStoneBlock(2, 152, 26, 28);
  // Right stone corner
  drawStoneBlock(380, 96, 36, 26);
  drawStoneBlock(348, 88, 36, 26);
  drawStoneBlock(388, 122, 30, 32);
  drawStoneBlock(392, 152, 26, 28);

  // 6. Cute fluffy bushes framing the side edges
  const drawBush = (cx: number, cy: number, scale = 1) => {
    g.fillStyle(0x478c24, 1);
    g.fillCircle(cx - 12 * scale, cy + 4 * scale, 15 * scale);
    g.fillCircle(cx + 12 * scale, cy + 4 * scale, 15 * scale);
    g.fillCircle(cx, cy - 4 * scale, 18 * scale);
    g.fillStyle(0x6ebd35, 1);
    g.fillCircle(cx - 10 * scale, cy + 1 * scale, 11 * scale);
    g.fillCircle(cx + 10 * scale, cy + 1 * scale, 11 * scale);
    g.fillCircle(cx, cy - 7 * scale, 13 * scale);
    g.lineStyle(2.4, INK, 0.9);
    g.strokeCircle(cx, cy - 4 * scale, 18 * scale);
  };
  drawBush(12, 212, 0.95);
  drawBush(408, 212, 0.95);
  drawBush(10, 396, 1.05);
  drawBush(410, 396, 1.05);
  drawBush(14, 492, 1.15);
  drawBush(406, 492, 1.15);

  // 7. Tiny white daisies & clovers on the grass
  const drawDaisy = (dx: number, dy: number) => {
    g.fillStyle(0xffffff, 1);
    const petals: readonly [number, number][] = [
      [-4, 0],
      [4, 0],
      [0, -4],
      [0, 4],
    ];
    for (const [ox, oy] of petals) {
      g.fillCircle(dx + ox, dy + oy, 3);
    }
    g.fillStyle(0xfacc15, 1);
    g.fillCircle(dx, dy, 2.5);
  };
  drawDaisy(178, 86);
  drawDaisy(14, 290);
  drawDaisy(404, 284);
  drawDaisy(122, 504);
  drawDaisy(298, 502);
}
