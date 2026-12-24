import Phaser from "phaser";
import type { ArenaThemeId } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import {
  createCanvas,
  ellipse,
  roundRect,
  seededRandom,
  shade,
  verticalGradient,
  type Ctx,
} from "../view/canvasKit.js";
import {
  paintFoliage,
  paintRock,
  paintTower,
  SCENERY,
  TOWER_HEIGHT,
  TOWER_WIDTH,
  type SceneryPalette,
} from "../view/scenery.js";
import { ARENA_CENTER_Y, RENDER_SCALE } from "../view/viewport.js";

export const FONT_MAIN = '"Fredoka", "Nunito", system-ui, sans-serif';
export const INK = 0x1e1610;
export const INK_HEX = "#1e1610";

/** Painted area in world units; larger than the 480-wide world so short screens can zoom out. */
const PAINT = { x: -110, y: -260, w: 700, h: 1240 } as const;

const FIELD = { x: 24, y: 52, w: 432, h: 572 } as const;
const TILE = 43.2;
const RIVER_HALF = 23;
/** Bridges line up with the two front-row slots of each team. */
const BRIDGE_X = [164, 316] as const;
const BRIDGE_W = 74;

function paintField(ctx: Ctx, p: SceneryPalette): void {
  // Raised stone rim
  roundRect(ctx, FIELD.x - 16, FIELD.y - 10, FIELD.w + 32, FIELD.h + 34, 26, "rgba(15, 20, 28, 0.3)");
  roundRect(ctx, FIELD.x - 13, FIELD.y - 12, FIELD.w + 26, FIELD.h + 30, 22, shade(p.stone, -0.4));
  roundRect(ctx, FIELD.x - 13, FIELD.y - 14, FIELD.w + 26, FIELD.h + 24, 22, p.stone);
  roundRect(ctx, FIELD.x - 9, FIELD.y - 11, FIELD.w + 18, FIELD.h + 17, 18, shade(p.stone, 0.2));

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 12);
  ctx.clip();
  ctx.fillStyle = p.tileDark;
  ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.fillStyle = p.tileLight;
  const firstRow = ARENA_CENTER_Y - Math.ceil((ARENA_CENTER_Y - FIELD.y) / TILE) * TILE;
  for (let r = 0; firstRow + r * TILE < FIELD.y + FIELD.h; r++) {
    for (let c = 0; c < 10; c++) {
      if ((r + c) % 2 === 0) ctx.fillRect(FIELD.x + c * TILE, firstRow + r * TILE, TILE, TILE);
    }
  }

  // Worn lanes joining each bridge to the towers
  ctx.strokeStyle = p.lane;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [width, alpha] of [[50, 0.35], [38, 0.6]] as const) {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.roundRect(BRIDGE_X[0], 150, BRIDGE_X[1] - BRIDGE_X[0], 376, 34);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Inner edge shadow gives the field depth
  const edge = ctx.createLinearGradient(FIELD.x, 0, FIELD.x + FIELD.w, 0);
  edge.addColorStop(0, "rgba(20, 30, 20, 0.22)");
  edge.addColorStop(0.06, "rgba(20, 30, 20, 0)");
  edge.addColorStop(0.96, "rgba(20, 30, 20, 0)");
  edge.addColorStop(1, "rgba(20, 30, 20, 0.14)");
  ctx.fillStyle = edge;
  ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.fillStyle = verticalGradient(ctx, FIELD.y, FIELD.y + 16, ["rgba(20, 30, 20, 0.28)", "rgba(20, 30, 20, 0)"]);
  ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, 16);
  ctx.restore();

  // Rim block seams
  ctx.strokeStyle = shade(p.stone, -0.3);
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  for (let y = FIELD.y + 26; y < FIELD.y + FIELD.h; y += 40) {
    ctx.beginPath();
    ctx.moveTo(FIELD.x - 12, y);
    ctx.lineTo(FIELD.x - 1, y);
    ctx.moveTo(FIELD.x + FIELD.w + 1, y + 14);
    ctx.lineTo(FIELD.x + FIELD.w + 12, y + 14);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintRiver(ctx: Ctx, p: SceneryPalette, rnd: () => number): void {
  const top = ARENA_CENTER_Y - RIVER_HALF;
  const h = RIVER_HALF * 2;
  ctx.fillStyle = shade(p.ground, -0.3);
  ctx.fillRect(PAINT.x, top - 5, PAINT.w, h + 9);
  ctx.fillStyle = shade(p.stone, -0.12);
  ctx.fillRect(FIELD.x - 13, top - 5, FIELD.w + 26, h + 9);
  ctx.fillStyle = verticalGradient(ctx, top, top + h, [p.riverDeep, p.river, p.river]);
  ctx.fillRect(PAINT.x, top, PAINT.w, h);
  ctx.fillStyle = "rgba(10, 30, 50, 0.28)";
  ctx.fillRect(PAINT.x, top, PAINT.w, 6);

  ctx.strokeStyle = p.foam;
  ctx.lineCap = "round";
  for (let i = 0; i < 40; i++) {
    const x = PAINT.x + rnd() * PAINT.w;
    const y = top + 11 + rnd() * (h - 17);
    const len = 8 + rnd() * 18;
    ctx.globalAlpha = 0.25 + rnd() * 0.4;
    ctx.lineWidth = 1.6 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintBridge(ctx: Ctx, p: SceneryPalette, cx: number): void {
  const x = cx - BRIDGE_W / 2;
  const top = ARENA_CENTER_Y - RIVER_HALF - 12;
  const h = RIVER_HALF * 2 + 24;
  roundRect(ctx, x + 5, top + 9, BRIDGE_W, h, 6, "rgba(10, 20, 35, 0.35)");
  roundRect(ctx, x, top, BRIDGE_W, h, 5, shade(p.wood, -0.35));
  const planks = 7;
  const ph = h / planks;
  for (let i = 0; i < planks; i++) {
    roundRect(ctx, x + 2, top + i * ph + 0.6, BRIDGE_W - 4, ph - 1.6, 2, shade(p.wood, i % 2 ? 0.12 : 0.2));
    roundRect(ctx, x + 2, top + i * ph + 0.6, BRIDGE_W - 4, 2, 1, shade(p.wood, 0.36));
  }
  for (const side of [x - 4, x + BRIDGE_W - 6]) {
    roundRect(ctx, side, top - 3, 10, h + 6, 4, shade(p.wood, -0.3));
    roundRect(ctx, side, top - 5, 10, h + 3, 4, shade(p.wood, -0.05));
    for (const py of [top - 8, top + h - 8]) {
      roundRect(ctx, side - 2, py, 14, 15, 4, shade(p.stone, -0.3));
      roundRect(ctx, side - 2, py - 3, 14, 13, 4, shade(p.stone, 0.18));
    }
  }
}

function paintSurroundings(ctx: Ctx, p: SceneryPalette, rnd: () => number): void {
  ctx.fillStyle = p.ground;
  ctx.fillRect(PAINT.x, PAINT.y, PAINT.w, PAINT.h);
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.1 + rnd() * 0.14;
    ellipse(
      ctx,
      PAINT.x + rnd() * PAINT.w,
      PAINT.y + rnd() * PAINT.h,
      18 + rnd() * 46,
      8 + rnd() * 18,
      shade(p.ground, rnd() > 0.5 ? 0.2 : -0.25)
    );
  }
  ctx.globalAlpha = 1;
}

function paintEdgeProps(ctx: Ctx, p: SceneryPalette, rnd: () => number): void {
  const props: { x: number; y: number; size: number; rock: boolean }[] = [];
  // Tree line behind the enemy tower and in front of the player's
  for (let x = PAINT.x; x < PAINT.x + PAINT.w; x += 42) {
    props.push({ x: x + rnd() * 18, y: 6 + rnd() * 14, size: 46 + rnd() * 18, rock: false });
    props.push({ x: x + rnd() * 24, y: -50 - rnd() * 26, size: 52 + rnd() * 20, rock: false });
    props.push({ x: x + rnd() * 18, y: 700 + rnd() * 30, size: 48 + rnd() * 20, rock: false });
  }
  // Side props stay clear of the river mouth
  for (let y = 80; y < 640; y += 58) {
    if (Math.abs(y - ARENA_CENTER_Y) < 60) continue;
    for (const x of [-14, 494]) {
      const rock = rnd() > 0.68;
      props.push({ x: x + rnd() * 8 - 4, y: y + rnd() * 24, size: rock ? 24 : 38 + rnd() * 14, rock });
    }
  }
  props.sort((a, b) => a.y - b.y);
  for (const o of props) {
    if (o.rock) paintRock(ctx, p, o.x, o.y, o.size);
    else paintFoliage(ctx, p, o.x, o.y, o.size);
  }
}

/** Paints the whole battlefield for a theme into a reusable canvas. */
export function paintArena(theme: ArenaThemeId, scale: number = RENDER_SCALE): HTMLCanvasElement {
  const p = SCENERY[theme] ?? SCENERY.meadow;
  const rnd = seededRandom(7919);
  const { canvas, ctx } = createCanvas(PAINT.w * scale, PAINT.h * scale);
  ctx.scale(scale, scale);
  ctx.translate(-PAINT.x, -PAINT.y);
  paintSurroundings(ctx, p, rnd);
  paintField(ctx, p);
  paintRiver(ctx, p, rnd);
  for (const x of BRIDGE_X) paintBridge(ctx, p, x);
  paintEdgeProps(ctx, p, rnd);
  return canvas;
}

export function drawArenaBackdrop(
  scene: Phaser.Scene,
  targetLayer: Phaser.GameObjects.Container,
  themeOverride?: ArenaThemeId
): void {
  const theme = themeOverride ?? gameSession.activeTheme;
  const customKey = `arena_bg_${theme}`;
  if (scene.textures.exists(customKey)) {
    const img = scene.add.image(240, ARENA_CENTER_Y, customKey);
    img.setDisplaySize(PAINT.w, PAINT.h);
    targetLayer.add(img);
    return;
  }

  // Only the active theme stays in GPU memory
  const key = "arena_painted";
  const current = scene.textures.exists(key) ? scene.textures.get(key) : null;
  if (!current || (current.customData as { theme?: string }).theme !== theme) {
    if (current) scene.textures.remove(key);
    const texture = scene.textures.addCanvas(key, paintArena(theme));
    if (texture) (texture.customData as { theme?: string }).theme = theme;
  }
  targetLayer.add(scene.add.image(PAINT.x, PAINT.y, key).setOrigin(0).setScale(1 / RENDER_SCALE));
}

/** Registers the painted tower textures (`tower_A`, `tower_B` and their `_ruin` variants). */
export function ensureTowerTextures(scene: Phaser.Scene): void {
  for (const team of ["A", "B"] as const) {
    for (const ruined of [false, true]) {
      const key = `tower_${team}${ruined ? "_ruin" : ""}`;
      if (scene.textures.exists(key)) continue;
      const { canvas, ctx } = createCanvas(TOWER_WIDTH * RENDER_SCALE, TOWER_HEIGHT * RENDER_SCALE);
      ctx.scale(RENDER_SCALE, RENDER_SCALE);
      paintTower(ctx, team, ruined);
      scene.textures.addCanvas(key, canvas);
    }
  }
}

/** Placement tile under a deployable slot. */
export function drawArenaPad(
  scene: Phaser.Scene,
  x: number,
  y: number,
  side: "A" | "B",
  highlighted = false
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y: y + 20 });
  const color = side === "A" ? 0x2f6fc4 : 0xb8403c;
  const w = 82;
  const h = 48;
  g.fillStyle(highlighted ? 0xffd64a : color, highlighted ? 0.5 : 0.24);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
  g.lineStyle(highlighted ? 3.5 : 2.5, highlighted ? 0xfff0b0 : 0xffffff, highlighted ? 1 : 0.5);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
  return g;
}
