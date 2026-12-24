import Phaser from "phaser";
import { createCanvas } from "./canvasKit.js";

const OUTLINE_PX = 5;
const OUTLINE_COLOR = "#2b211b";

export function heroTextureKey(unitId: string): string {
  return `hero_${unitId}`;
}

/**
 * Unifies the hero art at load time: every portrait gets the same dark contour and the same
 * top-left key light, so characters read as one set and stand out from the grass.
 */
export function prepareHeroTexture(scene: Phaser.Scene, unitId: string): void {
  const key = heroTextureKey(unitId);
  const rawKey = `unit_${unitId}`;
  if (scene.textures.exists(key) || !scene.textures.exists(rawKey)) return;
  const source = scene.textures.get(rawKey).getSourceImage() as HTMLImageElement;
  const { width: w, height: h } = source;

  const silhouette = createCanvas(w, h);
  silhouette.ctx.drawImage(source, 0, 0);
  silhouette.ctx.globalCompositeOperation = "source-in";
  silhouette.ctx.fillStyle = OUTLINE_COLOR;
  silhouette.ctx.fillRect(0, 0, w, h);

  const lit = createCanvas(w, h);
  lit.ctx.drawImage(source, 0, 0);
  lit.ctx.globalCompositeOperation = "source-atop";
  const light = lit.ctx.createLinearGradient(w * 0.2, 0, w * 0.75, h);
  light.addColorStop(0, "rgba(255, 246, 214, 0.26)");
  light.addColorStop(0.45, "rgba(255, 246, 214, 0)");
  light.addColorStop(1, "rgba(28, 22, 48, 0.3)");
  lit.ctx.fillStyle = light;
  lit.ctx.fillRect(0, 0, w, h);

  const out = createCanvas(w, h);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    out.ctx.drawImage(silhouette.canvas, Math.cos(a) * OUTLINE_PX, Math.sin(a) * OUTLINE_PX);
  }
  out.ctx.drawImage(lit.canvas, 0, 0);
  scene.textures.addCanvas(key, out.canvas);
}
