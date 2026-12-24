import Phaser from "phaser";
import type { TeamSide } from "@piko-arena/core";
import { ARENA_CENTER_Y } from "./viewport.js";
import { TOWER_HEIGHT } from "./scenery.js";

const TOWER_SCALE = 0.84;
const BASE_OFFSET = 266;
const BAR_WIDTH = 78;

/** World position of a team's tower base. */
export function getTowerPosition(team: TeamSide): { x: number; y: number } {
  return { x: 240, y: ARENA_CENTER_Y + (team === "A" ? BASE_OFFSET : -BASE_OFFSET + 84) };
}

/**
 * Visual anchor for the run score: the enemy tower holds one segment per win still needed and the
 * player's tower one per remaining life. It never feeds back into the battle simulation.
 */
export class CastleTower extends Phaser.GameObjects.Container {
  private readonly team: TeamSide;
  private readonly maxHp: number;
  private readonly image: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, team: TeamSide, hp: number, maxHp: number) {
    const pos = getTowerPosition(team);
    super(scene, pos.x, pos.y);
    this.team = team;
    this.maxHp = maxHp;
    this.image = scene.add
      .image(0, 14, `tower_${team}`)
      .setOrigin(0.5, 1)
      .setDisplaySize(116 * TOWER_SCALE, TOWER_HEIGHT * TOWER_SCALE);
    this.bar = scene.add.graphics();
    this.add([this.image, this.bar]);
    this.setDepth(Math.round(pos.y / 10));
    this.setHp(hp);
    scene.add.existing(this);
  }

  /** Point projectiles should aim at. */
  public get aim(): { x: number; y: number } {
    return { x: this.x, y: this.y - 52 };
  }

  public setHp(hp: number): void {
    const alive = hp > 0;
    this.image.setTexture(alive ? `tower_${this.team}` : `tower_${this.team}_ruin`);
    this.bar.clear();
    if (!alive) return;

    const gap = 2;
    const segment = (BAR_WIDTH - gap * (this.maxHp - 1)) / this.maxHp;
    this.bar.fillStyle(0x231b18, 0.92);
    this.bar.fillRoundedRect(-BAR_WIDTH / 2 - 3, -8, BAR_WIDTH + 6, 13, 5);
    for (let i = 0; i < this.maxHp; i++) {
      const x = -BAR_WIDTH / 2 + i * (segment + gap);
      this.bar.fillStyle(i < hp ? (this.team === "A" ? 0x5fb3ff : 0xff7468) : 0x4a403c, 1);
      this.bar.fillRoundedRect(x, -5, segment, 7, 2);
    }
  }

  public takeHit(hpAfter: number): void {
    this.setHp(hpAfter);
    this.image.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.image.clearTint());
    this.scene.tweens.add({
      targets: this.image,
      x: { from: -5, to: 5 },
      duration: 45,
      yoyo: true,
      repeat: 3,
      onComplete: () => this.image.setX(0),
    });
  }
}
