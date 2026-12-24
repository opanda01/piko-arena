import type { ArenaThemeId } from "@piko-arena/core";
import { createCanvas, ellipse, polygon, roundRect, seededRandom, shade, verticalGradient, type Ctx } from "./canvasKit.js";
import { paintBanner, paintFoliage, paintRock, SCENERY, type SceneryPalette } from "./scenery.js";

/** Wide enough that the trees and rock corners at both sides are not cut off. */
export const ISLAND = { w: 1080, h: 900 } as const;

/** The field narrows towards the back; the ground around it is a little wider. */
const FIELD = { top: 190, bottom: 610, topWidth: 560, bottomWidth: 760 } as const;
const COLS = 8;
const ROWS = 9;
const RIVER = { from: 0.36, to: 0.47 } as const;

type Point = [number, number];

/** Maps a spot on the field (0..1 across, 0 back to 1 front) to canvas pixels. */
function project(u: number, v: number): Point {
  const width = FIELD.topWidth + (FIELD.bottomWidth - FIELD.topWidth) * v;
  const depth = v * 0.8 + v * v * 0.2;
  return [ISLAND.w / 2 + (u - 0.5) * width, FIELD.top + (FIELD.bottom - FIELD.top) * depth];
}

/** Same mapping in percent of the island image, for DOM heroes standing on it. */
export function islandSpot(u: number, v: number): { left: number; top: number } {
  const [x, y] = project(u, v);
  return { left: (x / ISLAND.w) * 100, top: (y / ISLAND.h) * 100 };
}

const quad = (u0: number, u1: number, v0: number, v1: number): Point[] => [
  project(u0, v0),
  project(u1, v0),
  project(u1, v1),
  project(u0, v1),
];

function paintRockBase(ctx: Ctx, p: SceneryPalette, rnd: () => number): void {
  const [lx, ly] = project(-0.13, 1.09);
  const [rx] = project(1.13, 1.09);
  const [blx, bly] = project(-0.15, 0.1);
  const [brx] = project(1.15, 0.1);
  // Amounts below include a base darkening, because shade() only takes the palette's hex colours
  const rock = (amount: number) => shade(p.wood, amount);

  // Side walls down to the front edge
  polygon(ctx, [[blx, bly], [lx, ly], [lx + 30, ly + 90], [blx + 60, bly + 170]], rock(-0.55));
  polygon(ctx, [[brx, bly], [rx, ly], [rx - 30, ly + 90], [brx - 60, bly + 170]], rock(-0.62));

  // Hanging rock below the front edge, in facets that alternate between light and shadow
  const columns = 9;
  const bottoms = [54, 118, 96, 176, 214, 190, 132, 104, 46];
  const width = rx - lx;
  for (let i = 0; i < columns; i++) {
    const x0 = lx + (width * i) / columns;
    const x1 = lx + (width * (i + 1)) / columns;
    const y1 = ly + bottoms[i]!;
    const mid = (x0 + x1) / 2 + (rnd() - 0.5) * 24;
    polygon(ctx, [[x0 - 1, ly - 8], [x1 + 1, ly - 8], [x1 + 1, y1 - 26 - rnd() * 18], [mid, y1], [x0 - 1, y1 - 30 - rnd() * 16]], rock(i % 2 ? -0.44 : -0.34));
    polygon(ctx, [[x0 - 1, ly - 8], [mid - 6, ly - 8], [mid - 12, y1 - 22], [x0 - 1, y1 - 46]], rock(i % 2 ? -0.3 : -0.16));
  }
  // Grass lip over the rock
  ctx.fillStyle = shade(p.ground, -0.28);
  ctx.beginPath();
  ctx.roundRect(lx - 4, ly - 26, width + 8, 40, 20);
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    const x = lx + 14 + ((width - 28) * i) / 15;
    ellipse(ctx, x, ly + 12, 20 + rnd() * 9, 9 + rnd() * 9, shade(p.ground, -0.28));
  }
}

function paintGround(ctx: Ctx, p: SceneryPalette): void {
  const outline = [project(-0.15, -0.1), project(1.15, -0.1), project(1.13, 1.08), project(-0.13, 1.08)];
  ctx.fillStyle = p.ground;
  ctx.strokeStyle = p.ground;
  ctx.lineWidth = 34;
  ctx.lineJoin = "round";
  ctx.beginPath();
  outline.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function paintField(ctx: Ctx, p: SceneryPalette): void {
  polygon(ctx, quad(-0.045, 1.045, -0.05, 1.075), shade(p.stone, -0.4));
  polygon(ctx, quad(-0.04, 1.04, -0.05, 1.05), p.stone);
  polygon(ctx, quad(-0.024, 1.024, -0.034, 1.026), shade(p.stone, 0.24));
  polygon(ctx, quad(0, 1, 0, 1), p.tileDark);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if ((r + c) % 2 === 0) {
        polygon(ctx, quad(c / COLS, (c + 1) / COLS, r / ROWS, (r + 1) / ROWS), p.tileLight);
      }
    }
  }
}

function paintRiver(ctx: Ctx, p: SceneryPalette, rnd: () => number): void {
  polygon(ctx, quad(-0.17, 1.17, RIVER.from - 0.02, RIVER.to + 0.02), shade(p.stone, -0.3));
  const [, y0] = project(0, RIVER.from);
  const [, y1] = project(0, RIVER.to);
  ctx.save();
  ctx.beginPath();
  quad(-0.18, 1.18, RIVER.from, RIVER.to).forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.clip();
  ctx.fillStyle = verticalGradient(ctx, y0, y1, [p.riverDeep, p.river]);
  ctx.fillRect(0, y0, ISLAND.w, y1 - y0);
  ctx.strokeStyle = p.foam;
  ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    const x = rnd() * ISLAND.w;
    const y = y0 + 8 + rnd() * (y1 - y0 - 14);
    ctx.globalAlpha = 0.35 + rnd() * 0.4;
    ctx.lineWidth = 2 + rnd() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 14, y - 4, x + 28 + rnd() * 14, y);
    ctx.stroke();
  }
  ctx.restore();

  // The river pours over both sides of the island
  for (const side of [-1, 1]) {
    const [ex] = project(side < 0 ? -0.18 : 1.18, (RIVER.from + RIVER.to) / 2);
    const x = side < 0 ? ex - 8 : ex - 26;
    const fall = 210;
    ctx.fillStyle = verticalGradient(ctx, y0, y0 + fall, [p.river, p.foam, "rgba(255, 255, 255, 0)"]);
    ctx.beginPath();
    ctx.roundRect(x, y0 + 4, 34, fall, 14);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    for (const [dx, len] of [[6, 0.6], [15, 0.78], [25, 0.52]] as const) {
      ctx.fillRect(x + dx, y0 + 16, 3, fall * len);
    }
  }

  for (const u of [0.27, 0.73]) {
    const half = 0.075;
    const from = RIVER.from - 0.035;
    const to = RIVER.to + 0.035;
    polygon(ctx, quad(u - half - 0.012, u + half + 0.012, from, to + 0.02), shade(p.wood, -0.45));
    const planks = 6;
    for (let i = 0; i < planks; i++) {
      const v0 = from + ((to - from) * i) / planks;
      const v1 = from + ((to - from) * (i + 0.86)) / planks;
      polygon(ctx, quad(u - half, u + half, v0, v1), shade(p.wood, i % 2 ? 0.14 : 0.24));
    }
    for (const edge of [u - half, u + half]) {
      const [x, top] = project(edge, from);
      const [, bottom] = project(edge, to);
      roundRect(ctx, x - 6, top - 12, 12, bottom - top + 14, 5, shade(p.wood, -0.12));
      roundRect(ctx, x - 9, bottom - 12, 18, 20, 5, shade(p.stone, 0.1));
      roundRect(ctx, x - 9, top - 16, 18, 18, 5, shade(p.stone, 0.1));
    }
  }
}

function paintProps(ctx: Ctx, p: SceneryPalette, rnd: () => number): void {
  const props: { x: number; y: number; size: number; rock: boolean }[] = [];
  for (let i = 0; i < 11; i++) {
    const [x, y] = project(-0.12 + (1.24 * i) / 10, -0.08);
    props.push({ x, y: y + rnd() * 10, size: 74 + rnd() * 34, rock: false });
  }
  for (const v of [0.08, 0.22, 0.62, 0.78, 0.94]) {
    for (const u of [-0.115, 1.115]) {
      const [x, y] = project(u, v + rnd() * 0.04);
      const rock = rnd() > 0.72;
      props.push({ x, y, size: rock ? 44 : 66 + v * 26 + rnd() * 12, rock });
    }
  }
  props.sort((a, b) => a.y - b.y);
  for (const o of props) (o.rock ? paintRock : paintFoliage)(ctx, p, o.x, o.y, o.size);
}

function paintFlags(ctx: Ctx, banner: string): void {
  const flags = [
    ["rival", -0.03, 0.08, 1.35],
    ["rival", 1.03, 0.08, 1.35],
    [banner, -0.03, 1.02, 1.75],
    [banner, 1.03, 1.02, 1.75],
  ] as const;
  for (const [id, u, v, scale] of flags) {
    const [x, y] = project(u, v);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    paintBanner(ctx, id, 0, 0);
    ctx.restore();
  }
}

/** The equipped arena as a floating island, seen from the player's side. */
export function paintIsland(theme: ArenaThemeId, banner: string): HTMLCanvasElement {
  const p = SCENERY[theme] ?? SCENERY.meadow;
  const rnd = seededRandom(4211);
  const { canvas, ctx } = createCanvas(ISLAND.w, ISLAND.h);
  paintRockBase(ctx, p, rnd);
  paintGround(ctx, p);
  paintField(ctx, p);
  paintRiver(ctx, p, rnd);
  paintProps(ctx, p, rnd);
  paintFlags(ctx, banner);
  return canvas;
}
