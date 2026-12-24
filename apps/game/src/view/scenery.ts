import type { ArenaThemeId } from "@piko-arena/core";
import { ellipse, polygon, roundRect, shade, verticalGradient, type Ctx } from "./canvasKit.js";

export type FoliageKind = "round" | "pine" | "lava" | "crystal";

export interface SceneryPalette {
  skyTop: string;
  skyBottom: string;
  tileLight: string;
  tileDark: string;
  ground: string;
  lane: string;
  stone: string;
  river: string;
  riverDeep: string;
  foam: string;
  wood: string;
  foliage: string;
  accent: string;
  kind: FoliageKind;
}

export const SCENERY: Record<ArenaThemeId, SceneryPalette> = {
  meadow: {
    skyTop: "#2f7fd6", skyBottom: "#bfe6fb",
    tileLight: "#a3cc57", tileDark: "#94bf4a", ground: "#5f9438", lane: "#d9c388",
    stone: "#a9a597", river: "#4fb4d8", riverDeep: "#2c86b4", foam: "#d6f3fb",
    wood: "#a8743f", foliage: "#4c8a35", accent: "#f4f1e4", kind: "round",
  },
  autumn: {
    skyTop: "#a5553a", skyBottom: "#fbd9a4",
    tileLight: "#d9b25c", tileDark: "#cba24d", ground: "#9a6a30", lane: "#e6cd98",
    stone: "#a89684", river: "#5aa3b5", riverDeep: "#38788c", foam: "#e2f1ee",
    wood: "#8f5a30", foliage: "#c4592a", accent: "#f0b23c", kind: "round",
  },
  frost: {
    skyTop: "#2b5f9c", skyBottom: "#dff2fb",
    tileLight: "#e3f0f7", tileDark: "#d2e5f0", ground: "#9dc0d6", lane: "#f4f8fa",
    stone: "#8fa9bd", river: "#58b4e0", riverDeep: "#2e7fb5", foam: "#f2fbff",
    wood: "#8a6b52", foliage: "#3f7f86", accent: "#ffffff", kind: "pine",
  },
  volcano: {
    skyTop: "#2a1218", skyBottom: "#c4512c",
    tileLight: "#6d5650", tileDark: "#614b46", ground: "#38262a", lane: "#8a6d5c",
    stone: "#5a4d50", river: "#f7862f", riverDeep: "#c93a1c", foam: "#ffe08a",
    wood: "#5b3d30", foliage: "#4a383c", accent: "#ff9a3d", kind: "lava",
  },
  sakura: {
    skyTop: "#7a6bb8", skyBottom: "#fde1ea",
    tileLight: "#bfd68a", tileDark: "#b1ca7b", ground: "#7da257", lane: "#eddcc4",
    stone: "#b3a8ab", river: "#74bcd6", riverDeep: "#4a90b4", foam: "#eefafc",
    wood: "#9c5f4a", foliage: "#e58fb0", accent: "#fff0f5", kind: "round",
  },
  galaxy: {
    skyTop: "#120c36", skyBottom: "#6d4fb0",
    tileLight: "#5a4f96", tileDark: "#4f4589", ground: "#2a2257", lane: "#7a6cb8",
    stone: "#6f6a9c", river: "#37d0e6", riverDeep: "#2273b8", foam: "#d9fbff",
    wood: "#6b4f8f", foliage: "#9d6cf0", accent: "#ffe27a", kind: "crystal",
  },
};

/** One piece of edge scenery (tree, pine, lava rock or crystal) standing on (x, y). */
export function paintFoliage(ctx: Ctx, p: SceneryPalette, x: number, y: number, size: number): void {
  const c = p.foliage;
  ellipse(ctx, x + size * 0.12, y, size * 0.62, size * 0.2, "rgba(20, 24, 30, 0.28)");

  if (p.kind === "round") {
    roundRect(ctx, x - size * 0.09, y - size * 0.42, size * 0.18, size * 0.44, 3, shade(p.wood, -0.3));
    ellipse(ctx, x, y - size * 0.68, size * 0.56, size * 0.48, shade(c, -0.32));
    ellipse(ctx, x - size * 0.04, y - size * 0.76, size * 0.5, size * 0.42, c);
    ellipse(ctx, x - size * 0.16, y - size * 0.9, size * 0.28, size * 0.2, shade(c, 0.22));
    return;
  }
  if (p.kind === "pine") {
    roundRect(ctx, x - size * 0.07, y - size * 0.2, size * 0.14, size * 0.22, 2, shade(p.wood, -0.3));
    for (let i = 0; i < 3; i++) {
      const w = size * (0.52 - i * 0.12);
      const base = y - size * (0.14 + i * 0.32);
      const tip = base - size * 0.52;
      polygon(ctx, [[x - w, base], [x, tip], [x + w, base]], shade(c, -0.2 + i * 0.06));
      polygon(ctx, [[x - w, base], [x, tip], [x - w * 0.1, base]], shade(c, 0.08 + i * 0.05));
      polygon(ctx, [[x - w * 0.42, tip + size * 0.22], [x, tip], [x + w * 0.36, tip + size * 0.2], [x, tip + size * 0.15]], p.accent);
    }
    return;
  }
  // Faceted rock / crystal cluster
  const glow = p.kind === "crystal" ? c : p.accent;
  const shards: ReadonlyArray<readonly [number, number, number]> = [
    [-0.28, 0.62, 0.2],
    [0.24, 0.78, 0.22],
    [-0.02, 1.12, 0.28],
  ];
  for (const [ox, h, w] of shards) {
    const sx = x + ox * size;
    const top = y - h * size;
    const half = w * size;
    polygon(ctx, [[sx - half, y], [sx - half * 0.7, top + half], [sx, top], [sx + half * 0.7, top + half], [sx + half, y]], shade(c, -0.25));
    polygon(ctx, [[sx - half, y], [sx - half * 0.7, top + half], [sx, top], [sx - half * 0.05, y]], shade(c, 0.18));
    if (p.kind === "lava") {
      polygon(ctx, [[sx - half * 0.1, y], [sx + half * 0.18, y - h * size * 0.5], [sx + half * 0.3, y]], glow);
    }
  }
}

export function paintRock(ctx: Ctx, p: SceneryPalette, x: number, y: number, size: number): void {
  ellipse(ctx, x + 2, y + size * 0.1, size * 0.62, size * 0.24, "rgba(20, 24, 30, 0.25)");
  polygon(ctx, [[x - size * 0.5, y], [x - size * 0.36, y - size * 0.42], [x + size * 0.08, y - size * 0.56], [x + size * 0.46, y - size * 0.24], [x + size * 0.5, y + size * 0.06]], shade(p.stone, -0.18));
  polygon(ctx, [[x - size * 0.5, y], [x - size * 0.36, y - size * 0.42], [x + size * 0.08, y - size * 0.56], [x - size * 0.02, y - size * 0.1]], shade(p.stone, 0.22));
}

const TEAM_COLORS = {
  A: { main: "#3f7fd4", light: "#74aaf0", dark: "#24508f" },
  B: { main: "#cf4a45", light: "#ef7f74", dark: "#8c2a2b" },
} as const;

export const TOWER_WIDTH = 116;
export const TOWER_HEIGHT = 150;

/** Team castle tower; origin is the top-left of a TOWER_WIDTH × TOWER_HEIGHT box. */
export function paintTower(ctx: Ctx, team: "A" | "B", ruined = false): void {
  const c = TEAM_COLORS[team];
  const stone = "#c3bcab";
  const cx = TOWER_WIDTH / 2;
  const base = TOWER_HEIGHT - 16;
  ellipse(ctx, cx + 5, base + 4, 52, 13, "rgba(20, 24, 30, 0.32)");

  const wall = ctx.createLinearGradient(cx - 40, 0, cx + 40, 0);
  wall.addColorStop(0, shade(stone, 0.28));
  wall.addColorStop(0.45, stone);
  wall.addColorStop(1, shade(stone, -0.36));

  // Plinth
  roundRect(ctx, cx - 46, base - 16, 92, 22, 7, shade(stone, -0.34));
  roundRect(ctx, cx - 46, base - 20, 92, 18, 7, wall);

  if (ruined) {
    polygon(ctx, [[cx - 36, base - 18], [cx - 34, base - 50], [cx - 18, base - 40], [cx - 8, base - 58], [cx + 8, base - 34], [cx + 24, base - 44], [cx + 36, base - 18]], shade(stone, -0.12));
    polygon(ctx, [[cx - 36, base - 18], [cx - 34, base - 50], [cx - 18, base - 40], [cx - 16, base - 18]], shade(stone, 0.2));
    polygon(ctx, [[cx - 6, base - 14], [cx + 16, base - 28], [cx + 30, base - 10]], c.dark);
    for (const [ox, oy, r] of [[-30, 2, 8], [6, 4, 10], [34, 0, 7]] as const) {
      ellipse(ctx, cx + ox, base + oy, r, r * 0.65, shade(stone, -0.2));
      ellipse(ctx, cx + ox - 1, base + oy - 2, r * 0.75, r * 0.42, shade(stone, 0.2));
    }
    return;
  }

  // Shaft with a few staggered bricks
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(cx - 36, base - 14);
  ctx.lineTo(cx - 31, base - 76);
  ctx.lineTo(cx + 31, base - 76);
  ctx.lineTo(cx + 36, base - 14);
  ctx.closePath();
  ctx.fill();
  for (const [ox, oy] of [[-24, -32], [14, -26], [18, -56], [-28, -58], [-20, -68]] as const) {
    roundRect(ctx, cx + ox, base + oy, 11, 5, 2, "rgba(70, 60, 48, 0.2)");
  }

  // Team banner with a star
  polygon(ctx, [[cx - 13, base - 74], [cx + 13, base - 74], [cx + 13, base - 34], [cx, base - 25], [cx - 13, base - 34]], c.main);
  polygon(ctx, [[cx - 13, base - 74], [cx, base - 74], [cx, base - 25], [cx - 13, base - 34]], c.light);
  const star: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 8.5 : 3.8;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    star.push([cx + Math.cos(a) * r, base - 52 + Math.sin(a) * r]);
  }
  polygon(ctx, star, "#ffe08a");

  // Overhanging battlement
  roundRect(ctx, cx - 43, base - 92, 86, 20, 5, shade(stone, -0.36));
  roundRect(ctx, cx - 43, base - 97, 86, 20, 5, wall);
  roundRect(ctx, cx - 43, base - 86, 86, 5, 2, c.main);
  for (let i = 0; i < 5; i++) {
    const mx = cx - 43 + i * 18;
    roundRect(ctx, mx, base - 109, 14, 15, 3, i < 3 ? shade(stone, 0.18) : shade(stone, -0.14));
  }

  // Flag
  roundRect(ctx, cx - 1.5, base - 134, 3, 34, 1.5, shade("#8a5a30", -0.2));
  polygon(ctx, [[cx + 1, base - 133], [cx + 27, base - 126], [cx + 1, base - 117]], c.main);
  polygon(ctx, [[cx + 1, base - 133], [cx + 27, base - 126], [cx + 1, base - 126]], c.light);
}

/** Painted lobby diorama: sky, distant castle, rolling hills and a stone hero podium. */
export function paintLobbyScene(ctx: Ctx, theme: ArenaThemeId, w: number, h: number): void {
  const p = SCENERY[theme] ?? SCENERY.meadow;
  const horizon = h * 0.5;
  ctx.fillStyle = verticalGradient(ctx, 0, horizon, [p.skyTop, p.skyBottom]);
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.4, 10, w * 0.5, h * 0.4, w * 0.7);
  glow.addColorStop(0, "rgba(255, 248, 220, 0.75)");
  glow.addColorStop(1, "rgba(255, 248, 220, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  if (p.kind === "round" || p.kind === "pine") {
    for (const [x, y, s] of [[0.14, 0.2, 1], [0.83, 0.15, 1.2], [0.7, 0.29, 0.7]] as const) {
      const r = w * 0.055 * s;
      ellipse(ctx, w * x, h * y, r * 2.3, r * 0.7, "rgba(255, 255, 255, 0.7)");
      ellipse(ctx, w * x - r * 0.6, h * y - r * 0.5, r, r * 0.8, "rgba(255, 255, 255, 0.8)");
      ellipse(ctx, w * x + r * 0.5, h * y - r * 0.7, r * 1.2, r, "rgba(255, 255, 255, 0.8)");
    }
  }

  // Distant hills and castle silhouette
  const far = shade(p.skyBottom.startsWith("#") ? p.skyBottom : "#cccccc", -0.22);
  ellipse(ctx, w * 0.12, horizon + h * 0.05, w * 0.5, h * 0.13, far);
  ellipse(ctx, w * 0.92, horizon + h * 0.06, w * 0.5, h * 0.16, far);
  const castle = shade(p.skyBottom, -0.34);
  const cy = horizon - h * 0.015;
  for (const [x, tw, th] of [[0.2, 0.07, 0.13], [0.28, 0.1, 0.09], [0.36, 0.06, 0.16], [0.66, 0.06, 0.15], [0.74, 0.1, 0.09], [0.82, 0.07, 0.12]] as const) {
    ctx.fillStyle = castle;
    ctx.fillRect(w * (x - tw / 2), cy - h * th, w * tw, h * th + h * 0.05);
    polygon(ctx, [[w * (x - tw * 0.7), cy - h * th], [w * x, cy - h * (th + 0.055)], [w * (x + tw * 0.7), cy - h * th]], shade(p.skyBottom, -0.46));
  }

  // Near hills
  ellipse(ctx, w * 0.02, horizon + h * 0.1, w * 0.62, h * 0.12, shade(p.ground, 0.1));
  ellipse(ctx, w * 1.0, horizon + h * 0.1, w * 0.62, h * 0.11, shade(p.ground, 0.04));

  // Checkered meadow in perspective
  const top = horizon + h * 0.045;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 1.04, w * 1.1, h - top + h * 0.04, 0, Math.PI, Math.PI * 2);
  ctx.rect(0, h, w, 1);
  ctx.clip();
  ctx.fillStyle = p.tileDark;
  ctx.fillRect(0, top, w, h - top);
  const rows = 7;
  for (let r = 0; r < rows; r++) {
    const y0 = top + (h - top) * (r / rows) ** 1.7;
    const y1 = top + (h - top) * ((r + 1) / rows) ** 1.7;
    const s0 = 0.09 + 0.17 * (r / rows);
    const s1 = 0.09 + 0.17 * ((r + 1) / rows);
    for (let c = -7; c < 7; c++) {
      if ((c + r) % 2 !== 0) continue;
      polygon(ctx, [[w * (0.5 + c * s0), y0], [w * (0.5 + (c + 1) * s0), y0], [w * (0.5 + (c + 1) * s1), y1], [w * (0.5 + c * s1), y1]], p.tileLight);
    }
  }
  ctx.fillStyle = verticalGradient(ctx, top, h, ["rgba(255,255,255,0.12)", "rgba(10, 20, 30, 0.34)"]);
  ctx.fillRect(0, top, w, h - top);
  ctx.restore();

  for (const [x, y, s] of [[0.04, 0.6, 0.15], [0.16, 0.575, 0.11], [0.95, 0.605, 0.16], [0.85, 0.575, 0.1]] as const) {
    paintFoliage(ctx, p, w * x, h * y, w * s);
  }
  paintRock(ctx, p, w * 0.1, h * 0.68, w * 0.08);
  paintRock(ctx, p, w * 0.91, h * 0.7, w * 0.07);
}
