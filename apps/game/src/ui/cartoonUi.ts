import Phaser from "phaser";

export const FONT_MAIN = '"Fredoka", "Segoe UI", system-ui, sans-serif';
export const INK = 0x2c1e16;
export const INK_HEX = "#2c1e16";

/** Draws a glossy 3D cartoon rounded button with bottom bevel, top highlight, and press tween. */
export function createCartoonButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill: number;
    bevel: number;
    highlight: number;
    label?: string;
    fontSize?: string;
    textColor?: string;
    radius?: number;
    disabled?: boolean;
    onClick: () => void;
  }
): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y);
  const r = opts.radius ?? 14;
  const fill = opts.disabled ? 0x64748b : opts.fill;
  const bevel = opts.disabled ? 0x475569 : opts.bevel;
  const highlight = opts.disabled ? 0x94a3b8 : opts.highlight;

  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.28);
  g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
  g.fillStyle(bevel, 1);
  g.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
  g.fillStyle(fill, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h - 4, r);
  g.fillStyle(highlight, 0.42);
  g.fillRoundedRect(-w / 2 + 5, -h / 2 + 3, w - 10, Math.max(8, (h - 10) * 0.42), r - 4);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h - 4, r);

  container.add(g);

  if (opts.label) {
    const txt = scene.add
      .text(0, -2, opts.label, {
        fontFamily: FONT_MAIN,
        fontSize: opts.fontSize ?? "20px",
        fontStyle: "bold",
        color: opts.textColor ?? "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    container.add(txt);
  }

  container.setSize(w, h);
  if (!opts.disabled) {
    container.setInteractive({ useHandCursor: true });
    container.on("pointerdown", () => {
      scene.tweens.add({
        targets: container,
        y: y + 3,
        scaleX: 0.96,
        scaleY: 0.94,
        duration: 65,
        yoyo: true,
        ease: "Quad.easeOut",
        onComplete: opts.onClick,
      });
    });
  }

  return container;
}

export function drawCartoonHeart(
  scene: Phaser.Scene,
  x: number,
  y: number,
  filled: boolean,
  scale = 1
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.setScale(scale);

  g.fillStyle(0x000000, 0.22);
  g.fillCircle(-6, -1, 7.5);
  g.fillCircle(6, -1, 7.5);
  g.fillTriangle(-13, 1, 13, 1, 0, 15);

  const color = filled ? 0xe53945 : 0x5c4b45;
  const dark = filled ? 0xb71c2c : 0x3f332e;

  g.fillStyle(dark, 1);
  g.fillCircle(-6, -2, 7.5);
  g.fillCircle(6, -2, 7.5);
  g.fillTriangle(-13, 0, 13, 0, 0, 14);

  g.fillStyle(color, 1);
  g.fillCircle(-6, -3, 6.5);
  g.fillCircle(6, -3, 6.5);
  g.fillTriangle(-12, -1, 12, -1, 0, 11.5);

  if (filled) {
    g.fillStyle(0xffffff, 0.55);
    g.fillEllipse(-7, -5, 4.5, 2.5);
  }

  g.lineStyle(2.2, INK, 1);
  g.strokeCircle(-6, -3, 7);
  g.strokeCircle(6, -3, 7);
  return g;
}

export function drawCartoonCoin(
  scene: Phaser.Scene,
  x: number,
  y: number,
  r = 10
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0xd97706, 1);
  g.fillCircle(0, 1.5, r);
  g.fillStyle(0xfacc15, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(2.2, INK, 1);
  g.strokeCircle(0, 0, r);
  g.lineStyle(1.6, 0xca8a04, 1);
  g.strokeCircle(0, 0, r * 0.65);
  g.fillStyle(0xfef9c3, 0.75);
  g.fillEllipse(-r * 0.25, -r * 0.3, r * 0.45, r * 0.25);
  return g;
}

export function drawCartoonTrophy(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count: number
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.lineStyle(2.8, INK, 1);
  g.strokeCircle(-11, -3, 5);
  g.strokeCircle(11, -3, 5);
  g.lineStyle(2, 0xfacc15, 1);
  g.strokeCircle(-11, -3, 4);
  g.strokeCircle(11, -3, 4);
  g.fillStyle(0xd97706, 1);
  g.fillRoundedRect(-8, 10, 16, 5, 2);
  g.lineStyle(2, INK, 1);
  g.strokeRoundedRect(-8, 10, 16, 5, 2);
  g.fillRect(-3, 5, 6, 6);
  g.fillStyle(0xfacc15, 1);
  g.fillRoundedRect(-11, -11, 22, 18, 6);
  g.fillStyle(0xfef08a, 0.6);
  g.fillRoundedRect(-8, -9, 6, 10, 3);
  g.lineStyle(2.4, INK, 1);
  g.strokeRoundedRect(-11, -11, 22, 18, 6);

  const txt = scene.add
    .text(0, -2, String(count), {
      fontFamily: FONT_MAIN,
      fontSize: "12px",
      fontStyle: "bold",
      color: "#ffffff",
      stroke: INK_HEX,
      strokeThickness: 3.5,
    })
    .setOrigin(0.5);

  c.add([g, txt]);
  return c;
}

export function drawCartoonDice(
  scene: Phaser.Scene,
  x: number,
  y: number
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0xe2e8f0, 1);
  g.fillRoundedRect(-13, -12, 26, 26, 6);
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(-13, -14, 26, 24, 6);
  g.lineStyle(2.5, INK, 1);
  g.strokeRoundedRect(-13, -14, 26, 26, 6);
  g.fillStyle(0x1e293b, 1);
  g.fillCircle(-6, -8, 2.3);
  g.fillCircle(6, -8, 2.3);
  g.fillCircle(0, -2, 2.3);
  g.fillCircle(-6, 4, 2.3);
  g.fillCircle(6, 4, 2.3);
  return g;
}

/**
 * Draws a sleek organic ground pedestal (soft glossy oval ring) underneath each character
 * so free-standing transparent heroes pop cleanly against the sunny sand without boxy frames!
 */
export function drawArenaPad(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  side: "A" | "B" | "bench"
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });

  if (side === "bench") {
    g.fillStyle(0x5c3d22, 0.35);
    g.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 14);
    g.fillStyle(0x9a6234, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    g.fillStyle(0xbe824c, 0.85);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 10, 10);
    g.lineStyle(2.5, INK, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    return g;
  }

  // Organic ground oval pedestal (sits gently beneath character feet!)
  const oy = 18;
  const ow = w;
  const oh = Math.round(h * 0.44);

  // Soft earth shadow
  g.fillStyle(0x5c3d22, 0.28);
  g.fillEllipse(0, oy + 4, ow + 4, oh + 2);

  if (side === "A") {
    // Golden outer ring + glossy sky-blue inner disc
    g.fillStyle(0xf5b82e, 1);
    g.fillEllipse(0, oy, ow + 4, oh + 4);
    g.lineStyle(2.4, INK, 0.9);
    g.strokeEllipse(0, oy, ow + 4, oh + 4);
    g.fillStyle(0x38a3eb, 0.92);
    g.fillEllipse(0, oy - 1, ow - 6, oh - 4);
    g.fillStyle(0x93e1ff, 0.45);
    g.fillEllipse(0, oy - 4, ow * 0.62, oh * 0.45);
  } else {
    // Enemy coral-red ground ring
    g.fillStyle(0xdc534c, 0.92);
    g.fillEllipse(0, oy, ow, oh);
    g.lineStyle(2.4, INK, 0.9);
    g.strokeEllipse(0, oy, ow, oh);
    g.fillStyle(0xf5928c, 0.48);
    g.fillEllipse(0, oy - 2, ow * 0.72, oh * 0.55);
  }

  return g;
}

/** Sleeker 480px wooden + steel-blue treasure chest dock (y = 636..860) maximizing battlefield size. */
export function drawShopDockBackground(scene: Phaser.Scene, gold: number): void {
  const g = scene.add.graphics();

  // Bottom steel action bar (y = 776..860)
  g.fillStyle(0x2a4569, 1);
  g.fillRect(0, 774, 480, 86);
  g.fillStyle(0x395b87, 1);
  g.fillRect(0, 774, 480, 7);
  g.lineStyle(3, INK, 1);
  g.lineBetween(0, 774, 480, 774);

  for (const rx of [16, 464]) {
    for (const ry of [792, 844]) {
      g.fillStyle(0x1b2e47, 1);
      g.fillCircle(rx, ry, 4);
      g.fillStyle(0x6488b5, 0.8);
      g.fillCircle(rx - 1, ry - 1, 2);
    }
  }

  // Wooden chest shelf interior (y = 642..774)
  g.fillStyle(0x7c4a24, 1);
  g.fillRoundedRect(14, 642, 452, 132, 12);
  g.fillStyle(0x5e3618, 1);
  g.fillRect(24, 654, 432, 114);
  g.fillStyle(0x9a6234, 1);
  g.fillRect(24, 746, 432, 22);
  g.lineStyle(2, 0x472811, 0.65);
  g.lineBetween(24, 746, 456, 746);

  // Steel-blue top lid rim
  g.fillStyle(0x36567d, 1);
  g.fillRoundedRect(10, 632, 460, 22, 8);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(10, 632, 460, 22, 8);
  g.strokeRoundedRect(14, 644, 452, 130, 10);

  // Golden corner brackets
  const drawBracket = (bx: number, flipX: number) => {
    g.fillStyle(0xf5b82e, 1);
    g.fillRoundedRect(bx, 628, 26 * flipX, 13, 4);
    g.fillRoundedRect(bx, 628, 12 * flipX, 30, 4);
    g.lineStyle(2.4, INK, 1);
    g.strokeRoundedRect(bx, 628, 26 * flipX, 13, 4);
    g.strokeRoundedRect(bx, 628, 12 * flipX, 30, 4);
  };
  drawBracket(8, 1);
  drawBracket(472, -1);

  // Raised center Gold Pill notch
  g.fillStyle(0x2c476b, 1);
  g.fillRoundedRect(174, 614, 132, 36, 12);
  g.fillStyle(0x1e334d, 1);
  g.fillRoundedRect(180, 620, 120, 24, 8);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(174, 614, 132, 36, 12);

  drawCartoonCoin(scene, 212, 632, 10);
  scene.add
    .text(254, 632, String(gold), {
      fontFamily: FONT_MAIN,
      fontSize: "21px",
      fontStyle: "bold",
      color: "#ffffff",
      stroke: INK_HEX,
      strokeThickness: 4,
    })
    .setOrigin(0.5);
}

/** Draws the glossy 480px top HUD matching the concept: TUR badge, hearts, trophy, nameplate. */
export function drawConceptTopHud(
  scene: Phaser.Scene,
  opts: {
    roundLabel: string;
    lives: number;
    maxLives: number;
    wins: number;
    nickname: string;
  }
): void {
  const g = scene.add.graphics();
  g.fillStyle(0x2c1e16, 0.14);
  g.fillRect(0, 0, 480, 54);

  // Left: TUR badge
  g.fillStyle(0xf5b82e, 1);
  g.fillRoundedRect(10, 8, 98, 38, 12);
  g.lineStyle(2.8, INK, 1);
  g.strokeRoundedRect(10, 8, 98, 38, 12);
  g.fillStyle(0x2b6cb0, 1);
  g.fillRoundedRect(14, 12, 90, 30, 8);
  g.fillStyle(0x63b3ed, 0.35);
  g.fillRoundedRect(16, 13, 86, 12, 6);

  scene.add
    .text(59, 27, opts.roundLabel.toUpperCase(), {
      fontFamily: FONT_MAIN,
      fontSize: "17px",
      fontStyle: "bold",
      color: "#ffffff",
      stroke: INK_HEX,
      strokeThickness: 4,
    })
    .setOrigin(0.5);

  // Center-left: 3 Plump Glossy Hearts
  for (let i = 0; i < opts.maxLives; i++) {
    drawCartoonHeart(scene, 136 + i * 29, 27, i < opts.lives, 0.96);
  }

  // Center-right: Golden Trophy
  drawCartoonTrophy(scene, 242, 27, opts.wins);

  // Right: Nameplate pill
  g.fillStyle(0xf5b82e, 1);
  g.fillRoundedRect(272, 8, 198, 38, 14);
  g.lineStyle(2.8, INK, 1);
  g.strokeRoundedRect(272, 8, 198, 38, 14);
  g.fillStyle(0xc53d3d, 1);
  g.fillRoundedRect(276, 12, 190, 30, 10);
  g.fillStyle(0xfca5a5, 0.25);
  g.fillRoundedRect(278, 13, 186, 11, 6);

  // Cute fox emblem
  g.fillStyle(0xfef3c7, 1);
  g.fillCircle(295, 27, 12);
  g.lineStyle(2, INK, 1);
  g.strokeCircle(295, 27, 12);
  g.fillStyle(0xf97316, 1);
  g.fillTriangle(287, 22, 290, 16, 293, 22);
  g.fillTriangle(303, 22, 300, 16, 297, 22);
  g.fillCircle(295, 27, 7);
  g.fillStyle(0xfffbeb, 1);
  g.fillEllipse(295, 30, 9, 5);
  g.fillStyle(INK, 1);
  g.fillCircle(292.5, 26, 1.3);
  g.fillCircle(297.5, 26, 1.3);
  g.fillCircle(295, 29, 1.4);

  const shortName =
    opts.nickname.length > 14 ? opts.nickname.slice(0, 13) + "…" : opts.nickname;
  scene.add
    .text(384, 27, shortName, {
      fontFamily: FONT_MAIN,
      fontSize: "15px",
      fontStyle: "bold",
      color: "#ffffff",
      stroke: INK_HEX,
      strokeThickness: 3.5,
    })
    .setOrigin(0.5);
}

export function createCornerIconButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  kind: "menu" | "sound_on" | "sound_off",
  onClick: () => void
): Phaser.GameObjects.Container {
  const btn = createCartoonButton(scene, x, y, 42, 42, {
    fill: 0x3b82c4,
    bevel: 0x1e4e79,
    highlight: 0x93c5fd,
    radius: 11,
    onClick,
  });

  const g = scene.add.graphics();
  if (kind === "menu") {
    g.fillStyle(0xffffff, 1);
    for (const ly of [-8, -2, 4]) {
      g.fillRoundedRect(-9, ly, 18, 3.2, 1.5);
    }
  } else {
    g.fillStyle(0xffffff, 1);
    g.fillRect(-9, -6, 5, 8);
    g.fillTriangle(-4, -6, 3, -11, 3, 7);
    if (kind === "sound_on") {
      g.lineStyle(2.2, 0xfef08a, 1);
      g.beginPath();
      g.arc(4, -2, 6, -0.7, 0.7);
      g.strokePath();
    } else {
      g.lineStyle(2.5, 0xfca5a5, 1);
      g.lineBetween(4, -7, 11, 3);
      g.lineBetween(11, -7, 4, 3);
    }
  }
  btn.add(g);
  return btn;
}
