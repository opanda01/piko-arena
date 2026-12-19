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
  // Drop shadow
  g.fillStyle(0x000000, 0.28);
  g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
  // Bottom 3D bevel
  g.fillStyle(bevel, 1);
  g.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
  // Main glossy face
  g.fillStyle(fill, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h - 4, r);
  // Top specular shine
  g.fillStyle(highlight, 0.42);
  g.fillRoundedRect(-w / 2 + 5, -h / 2 + 3, w - 10, Math.max(8, (h - 10) * 0.42), r - 4);
  // Dark cartoon ink outline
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

/** Draws a plump glossy cartoon red heart (filled or empty). */
export function drawCartoonHeart(
  scene: Phaser.Scene,
  x: number,
  y: number,
  filled: boolean,
  scale = 1
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.setScale(scale);

  // Subtle shadow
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

  // Gloss highlight
  if (filled) {
    g.fillStyle(0xffffff, 0.55);
    g.fillEllipse(-7, -5, 4.5, 2.5);
  }

  g.lineStyle(2.2, INK, 1);
  g.strokeCircle(-6, -3, 7);
  g.strokeCircle(6, -3, 7);
  return g;
}

/** Draws a shiny cartoon gold coin icon. */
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

/** Draws a glossy golden trophy badge with numeric count inside. */
export function drawCartoonTrophy(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count: number
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  // Cup handles
  g.lineStyle(2.8, INK, 1);
  g.strokeCircle(-11, -3, 5);
  g.strokeCircle(11, -3, 5);
  g.lineStyle(2, 0xfacc15, 1);
  g.strokeCircle(-11, -3, 4);
  g.strokeCircle(11, -3, 4);
  // Base & stem
  g.fillStyle(0xd97706, 1);
  g.fillRoundedRect(-8, 10, 16, 5, 2);
  g.lineStyle(2, INK, 1);
  g.strokeRoundedRect(-8, 10, 16, 5, 2);
  g.fillRect(-3, 5, 6, 6);
  // Cup bowl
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

/** Draws a cute cartoon die icon for the blue Reroll button. */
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
  // 5 pips
  g.fillCircle(-6, -8, 2.3);
  g.fillCircle(6, -8, 2.3);
  g.fillCircle(0, -2, 2.3);
  g.fillCircle(-6, 4, 2.3);
  g.fillCircle(6, 4, 2.3);
  return g;
}

/** Draws a sunny coral-red (enemy) or sky-blue gold-rimmed (player) glossy arena pad. */
export function drawArenaPad(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  side: "A" | "B" | "bench"
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const r = 12;

  // Ground contact shadow
  g.fillStyle(0x5c3d22, 0.32);
  g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);

  if (side === "A") {
    // Player golden-framed glossy sky-blue pad
    g.fillStyle(0xeab308, 1);
    g.fillRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, r + 2);
    g.lineStyle(2.5, INK, 1);
    g.strokeRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, r + 2);

    g.fillStyle(0x38a3eb, 1);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, r - 2);
    g.fillStyle(0x7dd3fc, 0.5);
    g.fillRoundedRect(-w / 2 + 6, -h / 2 + 5, w - 12, (h - 10) * 0.45, r - 4);
  } else if (side === "B") {
    // Enemy coral-red pad
    g.fillStyle(0xdc534c, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.fillStyle(0xf2847d, 0.55);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 10, r - 3);
    g.lineStyle(2.5, INK, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  } else {
    // Wooden bench pad
    g.fillStyle(0x8c5a32, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    g.fillStyle(0xb07846, 0.85);
    g.fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 8, 8);
    g.lineStyle(2.4, INK, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
  }

  return g;
}

/** Draws the iconic wooden + steel-blue treasure chest shop dock at the bottom of the screen. */
export function drawShopDockBackground(scene: Phaser.Scene, gold: number): void {
  const g = scene.add.graphics();

  // Bottom steel action bar (y = 688..780)
  g.fillStyle(0x2a4569, 1);
  g.fillRect(0, 684, 420, 96);
  g.fillStyle(0x395b87, 1);
  g.fillRect(0, 684, 420, 8);
  g.lineStyle(3, INK, 1);
  g.lineBetween(0, 684, 420, 684);

  // Decorative steel rivets
  for (const rx of [16, 404]) {
    for (const ry of [702, 764]) {
      g.fillStyle(0x1b2e47, 1);
      g.fillCircle(rx, ry, 4);
      g.fillStyle(0x6488b5, 0.8);
      g.fillCircle(rx - 1, ry - 1, 2);
    }
  }

  // Wooden chest shelf interior (y = 524..684)
  g.fillStyle(0x7c4a24, 1);
  g.fillRoundedRect(14, 524, 392, 160, 12);
  // Inner recessed wood planks
  g.fillStyle(0x5e3618, 1);
  g.fillRect(24, 540, 372, 134);
  g.fillStyle(0x9a6234, 1);
  g.fillRect(24, 650, 372, 24);
  // Subtle wood grain plank lines
  g.lineStyle(2, 0x472811, 0.65);
  g.lineBetween(24, 650, 396, 650);
  g.lineBetween(24, 595, 396, 595);

  // Steel-blue top lid rim
  g.fillStyle(0x36567d, 1);
  g.fillRoundedRect(10, 514, 400, 26, 8);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(10, 514, 400, 26, 8);
  g.strokeRoundedRect(14, 528, 392, 156, 10);

  // Golden corner brackets
  const drawBracket = (bx: number, flipX: number) => {
    g.fillStyle(0xf5b82e, 1);
    g.fillRoundedRect(bx, 510, 26 * flipX, 14, 4);
    g.fillRoundedRect(bx, 510, 12 * flipX, 34, 4);
    g.lineStyle(2.4, INK, 1);
    g.strokeRoundedRect(bx, 510, 26 * flipX, 14, 4);
    g.strokeRoundedRect(bx, 510, 12 * flipX, 34, 4);
  };
  drawBracket(8, 1);
  drawBracket(412, -1);

  // Raised center Gold Pill notch
  g.fillStyle(0x2c476b, 1);
  g.fillRoundedRect(144, 496, 132, 38, 12);
  g.fillStyle(0x1e334d, 1);
  g.fillRoundedRect(150, 502, 120, 26, 8);
  g.lineStyle(3, INK, 1);
  g.strokeRoundedRect(144, 496, 132, 38, 12);

  drawCartoonCoin(scene, 182, 515, 10);
  scene.add
    .text(224, 515, String(gold), {
      fontFamily: FONT_MAIN,
      fontSize: "21px",
      fontStyle: "bold",
      color: "#ffffff",
      stroke: INK_HEX,
      strokeThickness: 4,
    })
    .setOrigin(0.5);
}

/** Draws the glossy top HUD matching the concept: TUR badge, hearts, trophy, nameplate. */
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

  // Subtle top bar tint for contrast over grass
  g.fillStyle(0x2c1e16, 0.14);
  g.fillRect(0, 0, 420, 56);

  // Left: TUR badge (blue ribbon with gold border)
  g.fillStyle(0xf5b82e, 1);
  g.fillRoundedRect(8, 8, 94, 38, 12);
  g.lineStyle(2.8, INK, 1);
  g.strokeRoundedRect(8, 8, 94, 38, 12);
  g.fillStyle(0x2b6cb0, 1);
  g.fillRoundedRect(12, 12, 86, 30, 8);
  g.fillStyle(0x63b3ed, 0.35);
  g.fillRoundedRect(14, 13, 82, 12, 6);

  scene.add
    .text(55, 27, opts.roundLabel.toUpperCase(), {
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
    drawCartoonHeart(scene, 122 + i * 27, 27, i < opts.lives, 0.92);
  }

  // Center-right: Golden Trophy with wins
  drawCartoonTrophy(scene, 218, 27, opts.wins);

  // Right: Warm crimson/gold Opponent or Player Nameplate pill
  g.fillStyle(0xf5b82e, 1);
  g.fillRoundedRect(244, 8, 168, 38, 14);
  g.lineStyle(2.8, INK, 1);
  g.strokeRoundedRect(244, 8, 168, 38, 14);
  g.fillStyle(0xc53d3d, 1);
  g.fillRoundedRect(248, 12, 160, 30, 10);
  g.fillStyle(0xfca5a5, 0.25);
  g.fillRoundedRect(250, 13, 156, 11, 6);

  // Cute mini fox emblem circle on nameplate
  g.fillStyle(0xfef3c7, 1);
  g.fillCircle(266, 27, 12);
  g.lineStyle(2, INK, 1);
  g.strokeCircle(266, 27, 12);
  // Fox ears & face
  g.fillStyle(0xf97316, 1);
  g.fillTriangle(258, 22, 261, 16, 264, 22);
  g.fillTriangle(274, 22, 271, 16, 268, 22);
  g.fillCircle(266, 27, 7);
  g.fillStyle(0xfffbeb, 1);
  g.fillEllipse(266, 30, 9, 5);
  g.fillStyle(INK, 1);
  g.fillCircle(263.5, 26, 1.3);
  g.fillCircle(268.5, 26, 1.3);
  g.fillCircle(266, 29, 1.4);

  const shortName =
    opts.nickname.length > 13 ? opts.nickname.slice(0, 12) + "…" : opts.nickname;
  scene.add
    .text(342, 27, shortName, {
      fontFamily: FONT_MAIN,
      fontSize: "14px",
      fontStyle: "bold",
      color: "#ffffff",
      stroke: INK_HEX,
      strokeThickness: 3.5,
    })
    .setOrigin(0.5);
}

/** Draws the small glossy blue corner icon button (e.g. menu ☰ or coin/sound). */
export function createCornerIconButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  kind: "menu" | "sound_on" | "sound_off" | "speed" | "log",
  onClick: () => void,
  labelOverride?: string
): Phaser.GameObjects.Container {
  const btn = createCartoonButton(scene, x, y, 40, 40, {
    fill: 0x3b82c4,
    bevel: 0x1e4e79,
    highlight: 0x93c5fd,
    radius: 10,
    onClick,
  });

  if (labelOverride) {
    const txt = scene.add
      .text(0, -2, labelOverride, {
        fontFamily: FONT_MAIN,
        fontSize: "12px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    btn.add(txt);
    return btn;
  }

  const g = scene.add.graphics();
  if (kind === "menu") {
    g.fillStyle(0xffffff, 1);
    for (const ly of [-8, -2, 4]) {
      g.fillRoundedRect(-9, ly, 18, 3.2, 1.5);
    }
  } else if (kind === "sound_on" || kind === "sound_off") {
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
  } else if (kind === "log") {
    g.fillStyle(0xfef9c3, 1);
    g.fillRoundedRect(-8, -10, 16, 17, 3);
    g.lineStyle(1.8, INK, 1);
    g.strokeRoundedRect(-8, -10, 16, 17, 3);
    g.lineBetween(-5, -5, 5, -5);
    g.lineBetween(-5, -1, 5, -1);
    g.lineBetween(-5, 3, 2, 3);
  }
  btn.add(g);
  return btn;
}
