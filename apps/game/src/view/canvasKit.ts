/** Small Canvas 2D helpers shared by the painted arena and lobby scenery. */
export type Ctx = CanvasRenderingContext2D;

/** Deterministic 0..1 generator so scenery looks identical on every repaint. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mixes a #rrggbb colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const target = amount > 0 ? 255 : 0;
  const k = Math.min(1, Math.abs(amount));
  const mix = (v: number) => Math.round(v + (target - v) * k);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function roundRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function ellipse(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function polygon(ctx: Ctx, points: ReadonlyArray<readonly [number, number]>, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

export function verticalGradient(ctx: Ctx, y0: number, y1: number, stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), c));
  return g;
}

/** The drawing with a dark line of the given width around it, like the drawn pictures have. */
export function outlined(source: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(source.width, source.height);
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12;
    ctx.drawImage(source, Math.cos(angle) * width, Math.sin(angle) * width);
  }
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#1b2436";
  ctx.fillRect(0, 0, source.width, source.height);
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(source, 0, 0);
  return canvas;
}

export function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable");
  return { canvas, ctx };
}
