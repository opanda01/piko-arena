/**
 * Single source of truth for how the Phaser battlefield maps onto the screen.
 *
 * World space is always 480 units wide; its height follows the device aspect ratio, so heroes are
 * never stretched on tall phones. Everything is rasterised at RENDER_SCALE× so it stays crisp on
 * high-density screens.
 */
export const WORLD_WIDTH = 480;
export const RENDER_SCALE = 2;
export const DEFAULT_WORLD_HEIGHT = 860;

/** Battlefield frame (world units) that must stay visible between the HUD and the bottom drawer. */
export const ARENA_CENTER_Y = 338;
export const ARENA_VIEW_HEIGHT = 584;

/** Simulation coordinates (0..1000) are projected into this rectangle. */
export const FIELD_LEFT = 34;
export const FIELD_WIDTH = 412;
export const FIELD_TOP = 78;
export const FIELD_HEIGHT = 520;

/** Small phones zoom out this far, so all heroes stay visible above the shop. */
const MIN_FIT = 0.58;

/** Space covered by DOM overlays, in world units. */
export interface ViewInsets {
  top: number;
  bottom: number;
}

export interface CameraFrame {
  zoom: number;
  scrollX: number;
  scrollY: number;
}

/** Camera placement that centres the battlefield inside the area not covered by DOM overlays. */
export function computeCameraFrame(
  canvasWidth: number,
  canvasHeight: number,
  insets: ViewInsets
): CameraFrame {
  const worldHeight = canvasHeight / RENDER_SCALE;
  const freeHeight = Math.max(1, worldHeight - insets.top - insets.bottom);
  const fit = Math.min(1, Math.max(MIN_FIT, freeHeight / ARENA_VIEW_HEIGHT));
  const zoom = RENDER_SCALE * fit;
  const targetPx = (insets.top + freeHeight / 2) * RENDER_SCALE;
  return {
    zoom,
    scrollX: WORLD_WIDTH / 2 - canvasWidth / 2,
    scrollY: ARENA_CENTER_Y - canvasHeight / 2 - (targetPx - canvasHeight / 2) / zoom,
  };
}
