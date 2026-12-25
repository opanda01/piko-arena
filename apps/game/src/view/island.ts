/** Frame of the island drawings in assets/islands; tools/art-import crops them to it. */
export const ISLAND = { w: 1080, h: 900 } as const;

/** Where the drawn field lies in that frame. It narrows towards the back. */
const FIELD = { top: 190, bottom: 610, topWidth: 560, bottomWidth: 760 } as const;

/** Maps a spot on the field (0..1 across, 0 back to 1 front) to percent of the island picture. */
export function islandSpot(u: number, v: number): { left: number; top: number } {
  const width = FIELD.topWidth + (FIELD.bottomWidth - FIELD.topWidth) * v;
  const x = ISLAND.w / 2 + (u - 0.5) * width;
  const y = FIELD.top + (FIELD.bottom - FIELD.top) * (v * 0.8 + v * v * 0.2);
  return { left: (x / ISLAND.w) * 100, top: (y / ISLAND.h) * 100 };
}
