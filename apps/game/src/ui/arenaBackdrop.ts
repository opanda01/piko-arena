import Phaser from "phaser";
import { INK } from "./cartoonUi.js";

/**
 * Draws the expansive 480x860 sunny fantasy meadow battlefield:
 * wide sunlit sandy clearing (y = 108..618) so 4 staggered units on each side
 * have plenty of room to breathe, framed by chunky stone walls, wooden fences,
 * fluffy bushes, daisies, and center stepping stones.
 */
export function drawSunnyArenaBackdrop(scene: Phaser.Scene): void {
  if (scene.textures.exists("arena_bg")) {
    const img = scene.add.image(240, 430, "arena_bg");
    img.setDisplaySize(480, 860);
    return;
  }

  const g = scene.add.graphics();

  // 1. Vibrant sunny meadow grass base
  g.fillStyle(0x83c847, 1);
  g.fillRect(0, 0, 480, 860);

  // Soft sunlit grass hills
  g.fillStyle(0x95d658, 0.78);
  g.fillEllipse(120, 72, 260, 96);
  g.fillEllipse(370, 80, 240, 90);
  g.fillEllipse(240, 624, 420, 120);

  g.fillStyle(0x6fb337, 0.52);
  g.fillEllipse(20, 320, 74, 340);
  g.fillEllipse(460, 320, 74, 340);

  // 2. Expansive warm sandy dirt arena clearing (y = 108..614, 506px tall!)
  g.fillStyle(0x9c6e3b, 1);
  g.fillRoundedRect(20, 106, 440, 510, 38);
  g.lineStyle(3, INK, 0.85);
  g.strokeRoundedRect(20, 106, 440, 510, 38);

  // Main warm sunlit sand floor
  g.fillStyle(0xebd298, 1);
  g.fillRoundedRect(25, 114, 430, 496, 34);

  // Lighter sunlit center clearing
  g.fillStyle(0xf4e2b4, 0.78);
  g.fillEllipse(240, 360, 370, 360);

  // Subtle top wall shadow
  g.fillStyle(0xd8b775, 0.45);
  g.fillRoundedRect(32, 118, 416, 26, 14);

  // Grass overhang tufts along upper dirt lip
  g.fillStyle(0x7ac140, 1);
  for (let gx = 54; gx <= 426; gx += 38) {
    g.fillEllipse(gx, 112, 32, 14);
  }
  g.lineStyle(2, 0x3b5e1d, 0.75);
  for (let gx = 54; gx <= 426; gx += 38) {
    g.strokeEllipse(gx, 112, 32, 14);
  }

  // 3. Stepping pebbles along the horizontal battle midline (y = 358)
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
    g.fillStyle(0xb8a37e, 0.85);
    g.fillRoundedRect(sx - sw / 2, sy - sh / 2 + 2, sw, sh, 7);
    g.fillStyle(0xd9c8a7, 1);
    g.fillRoundedRect(sx - sw / 2, sy - sh / 2, sw, sh, 7);
    g.lineStyle(1.8, 0x7a6547, 0.6);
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

  // 5. Chunky cartoon stone walls on upper corners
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
  drawStoneBlock(4, 90, 38, 26);
  drawStoneBlock(38, 82, 38, 26);
  drawStoneBlock(2, 116, 28, 32);
  drawStoneBlock(438, 90, 38, 26);
  drawStoneBlock(404, 82, 38, 26);
  drawStoneBlock(450, 116, 28, 32);

  // 6. Fluffy bushes along outer edges
  const drawBush = (cx: number, cy: number, scale = 1) => {
    g.fillStyle(0x478c24, 1);
    g.fillCircle(cx - 12 * scale, cy + 4 * scale, 15 * scale);
    g.fillCircle(cx + 12 * scale, cy + 4 * scale, 15 * scale);
    g.fillCircle(cx, cy - 4 * scale, 18 * scale);
    g.fillStyle(0x6ebd35, 1);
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

  // 7. Tiny white daisies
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
  drawDaisy(205, 84);
  drawDaisy(14, 355);
  drawDaisy(466, 355);
  drawDaisy(146, 622);
  drawDaisy(334, 622);
}
