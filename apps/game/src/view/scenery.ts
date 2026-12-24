import type { ArenaThemeId } from "@piko-arena/core";
import { ellipse, polygon, roundRect, shade, type Ctx } from "./canvasKit.js";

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
  A: { main: "#3f7fd4", light: "#74aaf0" },
  B: { main: "#cf4a45", light: "#ef7f74" },
} as const;

/** Team banner on a pole, standing on (x, y). */
export function paintBanner(ctx: Ctx, team: "A" | "B", x: number, y: number): void {
  const c = TEAM_COLORS[team];
  const top = y - 58;
  ellipse(ctx, x + 3, y + 1, 10, 4, "rgba(20, 24, 30, 0.3)");
  roundRect(ctx, x - 2, top, 4, 58, 2, "#7a5230");
  roundRect(ctx, x - 13, top + 2, 26, 4, 2, "#93653b");
  polygon(ctx, [[x - 11, top + 5], [x + 11, top + 5], [x + 11, top + 36], [x, top + 44], [x - 11, top + 36]], c.main);
  polygon(ctx, [[x - 11, top + 5], [x, top + 5], [x, top + 44], [x - 11, top + 36]], c.light);
  const star: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 7 : 3.1;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    star.push([x + Math.cos(a) * r, top + 21 + Math.sin(a) * r]);
  }
  polygon(ctx, star, "#ffe08a");
  ellipse(ctx, x, top - 1, 3.5, 3.5, "#ffe08a");
}
