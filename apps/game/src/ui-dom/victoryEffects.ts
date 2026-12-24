import { createCanvas } from "../view/canvasKit.js";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  color: string;
  /** Seconds until the particle appears. */
  delay: number;
}

type Shape = "paper" | "star" | "petal" | "spark";

interface EffectDef {
  shape: Shape;
  colors: readonly string[];
  gravity: number;
  spawn: (w: number, h: number, i: number) => Omit<Particle, "size" | "spin" | "color">;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** Falls from above the screen. */
const rain = (speed: number): EffectDef["spawn"] => (w, h) => ({
  x: rand(0, w),
  y: rand(-h * 0.25, -10),
  vx: rand(-30, 30),
  vy: rand(speed * 0.7, speed * 1.3),
  delay: rand(0, 0.9),
});

const EFFECTS: Record<string, EffectDef> = {
  victory_confetti: {
    shape: "paper",
    colors: ["#ff5f6d", "#ffd23f", "#5aa0f0", "#62cf7f", "#c06bff"],
    gravity: 120,
    spawn: rain(190),
  },
  victory_petals: { shape: "petal", colors: ["#ffb3d1", "#ff8fbb", "#ffe0ec"], gravity: 10, spawn: rain(120) },
  victory_stars: {
    shape: "star",
    colors: ["#ffd23f", "#fff1b8", "#ffb52e"],
    gravity: 420,
    // Two fountains from the lower corners
    spawn: (w, h, i) => ({
      x: i % 2 ? w * 0.04 : w * 0.96,
      y: h * 0.72,
      vx: (i % 2 ? 1 : -1) * rand(60, 300),
      vy: -rand(320, 620),
      delay: rand(0, 1.1),
    }),
  },
  victory_fireworks: {
    shape: "spark",
    colors: ["#ff5f6d", "#ffd23f", "#5fc2ff", "#8dffb0"],
    gravity: 90,
    spawn: (w, h, i) => {
      const burst = i % 6;
      const angle = rand(0, Math.PI * 2);
      const speed = rand(60, 230);
      return {
        x: w * (0.18 + 0.13 * burst + (burst % 2) * 0.04),
        y: h * (0.16 + 0.07 * ((burst * 5) % 4)),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        delay: burst * 0.28,
      };
    },
  },
};

function draw(ctx: CanvasRenderingContext2D, shape: Shape, size: number): void {
  if (shape === "paper") {
    ctx.fillRect(-size / 2, -size / 4, size, size / 2);
    return;
  }
  ctx.beginPath();
  if (shape === "petal") {
    ctx.ellipse(0, 0, size * 0.62, size * 0.34, 0, 0, Math.PI * 2);
  } else if (shape === "spark") {
    ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
  } else {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? size * 0.26 : size * 0.6;
      ctx.lineTo(Math.cos((i * Math.PI) / 5) * r, Math.sin((i * Math.PI) / 5) * r);
    }
  }
  ctx.fill();
}

const COUNT = 110;
const SECONDS = 2.8;

/** Plays the player's equipped celebration once over `host`; skipped when motion is reduced. */
export function playVictoryEffect(host: HTMLElement, id: string): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const def = EFFECTS[id] ?? EFFECTS.victory_confetti!;
  const { width, height } = host.getBoundingClientRect();
  const { canvas, ctx } = createCanvas(width, height);
  canvas.className = "victory-effect";
  host.append(canvas);

  const particles: Particle[] = Array.from({ length: COUNT }, (_, i) => ({
    ...def.spawn(width, height, i),
    size: rand(9, 17),
    spin: rand(-7, 7),
    color: def.colors[i % def.colors.length]!,
  }));

  const start = performance.now();
  const frame = (now: number) => {
    const time = (now - start) / 1000;
    if (time > SECONDS || !canvas.isConnected) {
      canvas.remove();
      return;
    }
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      const age = time - p.delay;
      if (age < 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (SECONDS - time) * 1.6));
      ctx.translate(p.x + p.vx * age, p.y + p.vy * age + (def.gravity * age * age) / 2);
      ctx.rotate(p.spin * age);
      ctx.fillStyle = p.color;
      draw(ctx, def.shape, p.size);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
