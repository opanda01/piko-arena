import Phaser from "phaser";
import {
  getInitialArenaPoint,
  type BattleEvent,
  type BattleResult,
  type TeamSide,
} from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { UnitSprite } from "./UnitSprite.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { FONT_MAIN, INK_HEX } from "../ui/arenaBackdrop.js";
import { FIELD_HEIGHT, FIELD_LEFT, FIELD_TOP, FIELD_WIDTH, RENDER_SCALE } from "./viewport.js";

export interface SlotPos {
  x: number;
  y: number;
}

/** Maps logical 1000x1000 simulation coordinates onto the battlefield (midline y = 338). */
export function logicalToScreen(lx: number, ly: number): SlotPos {
  return {
    x: Math.round(FIELD_LEFT + (lx / 1000) * FIELD_WIDTH),
    y: Math.round(FIELD_TOP + (ly / 1000) * FIELD_HEIGHT),
  };
}

export function getArenaSlotPosition(team: TeamSide, slot: number): SlotPos {
  const pt = getInitialArenaPoint(team, slot);
  return logicalToScreen(pt.x, pt.y);
}

export class BattleReplayer {
  private scene: Phaser.Scene;
  private result: BattleResult;
  private sprites = new Map<string, UnitSprite>();
  private vitals = new Map<string, { hp: number; shield: number }>();
  private eventIndex = 0;
  private currentTick = 0;
  private tickAccumulatorMs = 0;
  private finished = false;
  public logLines: string[] = [];

  private onTickUpdate: (tick: number, isOvertime: boolean) => void;
  private onLogAppend: (line: string) => void;
  private onComplete: () => void;

  constructor(
    scene: Phaser.Scene,
    result: BattleResult,
    callbacks: {
      onTickUpdate: (tick: number, isOvertime: boolean) => void;
      onLogAppend: (line: string) => void;
      onComplete: () => void;
    }
  ) {
    this.scene = scene;
    this.result = result;
    this.onTickUpdate = callbacks.onTickUpdate;
    this.onLogAppend = callbacks.onLogAppend;
    this.onComplete = callbacks.onComplete;

    this.processEventsAtTick(0);
  }

  public update(deltaMs: number): void {
    if (this.finished) return;

    const msPerTick = 1000 / gameSession.config.battle.ticksPerSecond;
    this.tickAccumulatorMs += deltaMs * gameSession.battleSpeed;

    while (this.tickAccumulatorMs >= msPerTick && !this.finished) {
      this.tickAccumulatorMs -= msPerTick;
      this.currentTick += 1;
      const isOvertime =
        this.currentTick > Math.floor((gameSession.config.battle.maxTicks * 3) / 4);
      this.onTickUpdate(this.currentTick, isOvertime);
      this.processEventsAtTick(this.currentTick);

      if (this.eventIndex >= this.result.events.length) {
        this.finished = true;
        this.onComplete();
      }
    }
  }

  public destroy(): void {
    this.finished = true;
    for (const sprite of this.sprites.values()) {
      sprite.destroy();
    }
    this.sprites.clear();
    this.vitals.clear();
  }

  public skipToEnd(): void {
    if (this.finished) return;
    while (this.eventIndex < this.result.events.length) {
      const ev = this.result.events[this.eventIndex]!;
      this.currentTick = ev.tick;
      this.applyEvent(ev, true);
      this.eventIndex += 1;
    }
    this.finished = true;
    this.onTickUpdate(this.result.ticks, false);
    this.onComplete();
  }

  public getSurvivorPositions(team: TeamSide): SlotPos[] {
    const out: SlotPos[] = [];
    for (const [actorId, sprite] of this.sprites) {
      if (sprite.team === team && (this.vitals.get(actorId)?.hp ?? 0) > 0) {
        out.push({ x: sprite.x, y: sprite.y });
      }
    }
    return out;
  }

  private processEventsAtTick(tick: number): void {
    while (this.eventIndex < this.result.events.length) {
      const ev = this.result.events[this.eventIndex]!;
      if (ev.tick > tick) break;
      this.applyEvent(ev, false);
      this.eventIndex += 1;
    }
  }

  private actorName(actorId: string): string {
    const sprite = this.sprites.get(actorId);
    if (!sprite) return actorId;
    const side = sprite.team === "A" ? "A" : "B";
    return `${side}:${t(sprite.unitDef.adAnahtari)}`;
  }

  private appendLog(text: string): void {
    this.logLines.push(text);
    this.onLogAppend(text);
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const speed = gameSession.battleSpeed;
    const ft = this.scene.add
      .text(x + Phaser.Math.Between(-12, 12), y - 34, text, {
        fontFamily: FONT_MAIN,
        resolution: RENDER_SCALE,
        fontSize: "16px",
        fontStyle: "bold",
        color,
        stroke: INK_HEX,
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(85);

    this.scene.tweens.add({
      targets: ft,
      y: y - 66,
      alpha: 0,
      duration: Math.max(180, Math.floor(650 / speed)),
      ease: "Quad.easeOut",
      onComplete: () => ft.destroy(),
    });
  }

  private spawnExplosionRing(x: number, y: number, color: number): void {
    const speed = gameSession.battleSpeed;
    const ring = this.scene.add.circle(x, y, 14, color, 0.45).setDepth(75);
    ring.setStrokeStyle(3, 0xfef08a);
    this.scene.tweens.add({
      targets: ring,
      scale: 5,
      alpha: 0,
      duration: Math.max(140, Math.floor(320 / speed)),
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private spawnImpactBurst(x: number, y: number, color: number, count = 4): void {
    const speed = gameSession.battleSpeed;
    const dur = Math.max(90, Math.floor(210 / speed));
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 16 + Math.random() * 14;
      const dot = this.scene.add.circle(x, y - 6, 3.5, color, 0.95).setDepth(76);
      this.scene.tweens.add({
        targets: dot,
        x: x + Math.cos(ang) * dist,
        y: y - 6 + Math.sin(ang) * dist,
        scale: 0.2,
        alpha: 0,
        duration: dur,
        ease: "Quad.easeOut",
        onComplete: () => dot.destroy(),
      });
    }
  }

  private spawnSlashArc(x: number, y: number, color: number, isClaw = false): void {
    const speed = gameSession.battleSpeed;
    const g = this.scene.add.graphics({ x, y: y - 8 }).setDepth(76);
    if (isClaw) {
      // Triple shadow-cat claw marks
      g.lineStyle(3.2, color, 0.95);
      for (const off of [-8, 0, 8]) {
        g.beginPath();
        g.moveTo(-14 + off * 0.4, -14 + off * 0.5);
        g.lineTo(14 + off * 0.4, 14 + off * 0.5);
        g.strokePath();
      }
    } else {
      // Metallic knight sword crescent
      g.lineStyle(4.5, color, 0.95);
      g.beginPath();
      g.arc(0, 0, 22, -Math.PI * 0.65, Math.PI * 0.35, false);
      g.strokePath();
      g.lineStyle(2, 0xffffff, 0.85);
      g.beginPath();
      g.arc(0, 0, 19, -Math.PI * 0.55, Math.PI * 0.25, false);
      g.strokePath();
    }
    g.setScale(0.6);
    this.scene.tweens.add({
      targets: g,
      scale: 1.25,
      alpha: 0,
      angle: isClaw ? 10 : 32,
      duration: Math.max(80, Math.floor(190 / speed)),
      ease: "Quad.easeOut",
      onComplete: () => g.destroy(),
    });
  }

  /** Spawns a unit-specific signature visual attack effect (projectile, slash, wave, or slam). */
  private spawnUnitAttackVfx(from: UnitSprite, to: UnitSprite): void {
    const speed = gameSession.battleSpeed;
    const id = from.unitDef.id;
    const sx = from.x;
    const sy = from.y - 8;
    const tx = to.x;
    const ty = to.y - 8;
    const angle = Math.atan2(ty - sy, tx - sx);
    const travelMs = Math.max(45, Math.floor(150 / speed));

    switch (id) {
      case "sovalye": {
        this.spawnSlashArc(tx, to.y, 0xe0f2fe, false);
        this.spawnImpactBurst(tx, to.y, 0xfde047, 4);
        break;
      }
      case "tas_golem": {
        const ring = this.scene.add.ellipse(tx, to.y + 8, 22, 10, 0xd6d3d1, 0.5).setDepth(74);
        ring.setStrokeStyle(3, 0x78716c);
        this.scene.tweens.add({
          targets: ring,
          scaleX: 2.8,
          scaleY: 2.4,
          alpha: 0,
          duration: Math.max(100, Math.floor(240 / speed)),
          ease: "Quad.easeOut",
          onComplete: () => ring.destroy(),
        });
        this.spawnImpactBurst(tx, to.y, 0xa8a29e, 5);
        break;
      }
      case "bomba_robot": {
        const bomb = this.scene.add.circle(sx, sy, 6, 0x1e293b, 1).setDepth(72);
        bomb.setStrokeStyle(2, 0xf97316);
        this.scene.tweens.add({
          targets: bomb,
          x: tx,
          y: ty,
          duration: Math.max(40, Math.floor(125 / speed)),
          ease: "Quad.easeIn",
          onComplete: () => {
            bomb.destroy();
            this.spawnImpactBurst(tx, to.y, 0xf97316, 5);
          },
        });
        break;
      }
      case "golge_kedi": {
        this.spawnSlashArc(tx, to.y, 0xc084fc, true);
        this.spawnImpactBurst(tx, to.y, 0xa855f7, 4);
        break;
      }
      case "okcu": {
        const arrow = this.scene.add.graphics({ x: sx, y: sy }).setDepth(72);
        arrow.lineStyle(3, 0x92400e, 1);
        arrow.beginPath();
        arrow.moveTo(-10, 0);
        arrow.lineTo(8, 0);
        arrow.strokePath();
        arrow.fillStyle(0x34d399, 1);
        arrow.fillTriangle(12, 0, 5, -4, 5, 4);
        arrow.setRotation(angle);
        this.scene.tweens.add({
          targets: arrow,
          x: tx,
          y: ty,
          duration: Math.max(40, Math.floor(120 / speed)),
          onComplete: () => arrow.destroy(),
        });
        break;
      }
      case "keskin_nisanci": {
        // Fast luminous sniper laser-bolt
        const beam = this.scene.add.graphics().setDepth(73);
        beam.lineStyle(3.5, 0x38bdf8, 0.95);
        beam.beginPath();
        beam.moveTo(sx, sy);
        beam.lineTo(tx, ty);
        beam.strokePath();
        beam.lineStyle(1.6, 0xfef08a, 1);
        beam.beginPath();
        beam.moveTo(sx, sy);
        beam.lineTo(tx, ty);
        beam.strokePath();
        this.scene.tweens.add({
          targets: beam,
          alpha: 0,
          duration: Math.max(60, Math.floor(150 / speed)),
          onComplete: () => beam.destroy(),
        });
        this.spawnImpactBurst(tx, to.y, 0xfef08a, 4);
        break;
      }
      case "alev_topu": {
        const fire = this.scene.add.container(sx, sy).setDepth(73);
        const outer = this.scene.add.circle(0, 0, 10, 0xf97316, 0.92);
        const core = this.scene.add.circle(0, 0, 5.5, 0xfef08a, 1);
        fire.add([outer, core]);
        this.scene.tweens.add({
          targets: fire,
          x: tx,
          y: ty,
          scale: 1.25,
          duration: travelMs,
          onComplete: () => {
            fire.destroy();
            this.spawnImpactBurst(tx, to.y, 0xf97316, 6);
          },
        });
        break;
      }
      case "buz_buyucusu": {
        const shard = this.scene.add.graphics({ x: sx, y: sy }).setDepth(73);
        shard.fillStyle(0x7dd3fc, 1);
        shard.lineStyle(2, 0xffffff, 0.95);
        shard.fillPoints(
          [
            { x: 11, y: 0 },
            { x: 0, y: -5.5 },
            { x: -10, y: 0 },
            { x: 0, y: 5.5 },
          ],
          true
        );
        shard.strokePath();
        shard.setRotation(angle);
        this.scene.tweens.add({
          targets: shard,
          x: tx,
          y: ty,
          duration: travelMs,
          onComplete: () => {
            shard.destroy();
            this.spawnImpactBurst(tx, to.y, 0xbae6fd, 5);
          },
        });
        break;
      }
      case "zehirli_kurbaga": {
        const glob = this.scene.add.circle(sx, sy, 7.5, 0x84cc16, 0.95).setDepth(73);
        glob.setStrokeStyle(2, 0x365314);
        this.scene.tweens.add({
          targets: glob,
          x: tx,
          y: ty,
          scaleX: 1.25,
          scaleY: 0.8,
          duration: travelMs,
          onComplete: () => {
            glob.destroy();
            this.spawnImpactBurst(tx, to.y, 0xa3e635, 5);
          },
        });
        break;
      }
      case "sifaci": {
        const orb = this.scene.add.circle(sx, sy, 6.5, 0xfef08a, 0.95).setDepth(72);
        orb.setStrokeStyle(2.5, 0x34d399);
        this.scene.tweens.add({
          targets: orb,
          x: tx,
          y: ty,
          duration: travelMs,
          onComplete: () => {
            orb.destroy();
            this.spawnImpactBurst(tx, to.y, 0x86efac, 4);
          },
        });
        break;
      }
      case "davulcu": {
        const wave = this.scene.add.circle(sx, sy, 10, 0xfde047, 0.25).setDepth(73);
        wave.setStrokeStyle(3, 0xf59e0b);
        this.scene.tweens.add({
          targets: wave,
          x: tx,
          y: ty,
          scale: 2.3,
          alpha: 0,
          duration: Math.max(90, Math.floor(210 / speed)),
          ease: "Quad.easeOut",
          onComplete: () => wave.destroy(),
        });
        break;
      }
      case "kalkanli_baykus": {
        const feather = this.scene.add.graphics({ x: sx, y: sy }).setDepth(72);
        feather.fillStyle(0x38bdf8, 0.95);
        feather.fillEllipse(0, 0, 18, 7);
        feather.lineStyle(1.6, 0xe0f2fe, 0.9);
        feather.beginPath();
        feather.moveTo(-8, 0);
        feather.lineTo(8, 0);
        feather.strokePath();
        feather.setRotation(angle);
        this.scene.tweens.add({
          targets: feather,
          x: tx,
          y: ty,
          duration: travelMs,
          onComplete: () => {
            feather.destroy();
            this.spawnImpactBurst(tx, to.y, 0x7dd3fc, 4);
          },
        });
        break;
      }
      default: {
        if (from.unitDef.menzil > 1) {
          const proj = this.scene.add.circle(sx, sy, 6, 0x34d399, 1).setDepth(70);
          proj.setStrokeStyle(2, 0x2c1e16);
          this.scene.tweens.add({
            targets: proj,
            x: tx,
            y: ty,
            duration: travelMs,
            onComplete: () => proj.destroy(),
          });
        }
        break;
      }
    }
  }

  private applyEvent(ev: BattleEvent, silent: boolean): void {
    const speed = gameSession.battleSpeed;

    switch (ev.type) {
      case "battle_start": {
        for (const a of ev.actors) {
          const def = gameSession.getUnitDef(a.unitId);
          const pos = logicalToScreen(a.x, a.y);
          const sprite = new UnitSprite(this.scene, pos.x, pos.y, {
            unitDef: def,
            star: a.star,
            team: a.team,
            maxHp: a.maxHp,
            showBars: true,
            showName: false,
            size: 104,
          });
          sprite.setDepth(Math.round(pos.y / 10));
          this.sprites.set(a.actorId, sprite);
          this.vitals.set(a.actorId, { hp: a.maxHp, shield: 0 });
        }
        this.appendLog(`[0.0s] Savaş başladı (seed=${ev.seed})`);
        break;
      }

      case "move": {
        const s = this.sprites.get(ev.actorId);
        if (s) {
          const dest = logicalToScreen(ev.toX, ev.toY);
          if (silent) {
            s.setPosition(dest.x, dest.y);
            s.setDepth(Math.round(dest.y / 10));
          } else {
            s.playWalk(speed);
            this.scene.tweens.add({
              targets: s,
              x: dest.x,
              y: dest.y,
              duration: Math.max(30, Math.floor(105 / speed)),
              ease: "Linear",
              onComplete: () => s.setDepth(Math.round(dest.y / 10)),
            });
          }
        }
        break;
      }

      case "spawn_summon": {
        const a = ev.actor;
        const def = gameSession.getUnitDef(a.unitId);
        const pos = logicalToScreen(a.x, a.y);
        const sprite = new UnitSprite(this.scene, pos.x, pos.y, {
          unitDef: def,
          star: 1,
          team: a.team,
          maxHp: a.maxHp,
          showBars: true,
          showName: false,
          size: 100,
          isSummon: true,
        });
        sprite.setDepth(Math.round(pos.y / 10) + 1);
        if (!silent) {
          sprite.playPop();
          this.spawnFloatingText(sprite.x, sprite.y, t("fx.split"), "#93c5fd");
        }
        this.sprites.set(a.actorId, sprite);
        this.vitals.set(a.actorId, { hp: a.maxHp, shield: 0 });
        this.appendLog(`[${(ev.tick / 20).toFixed(1)}s] ${this.actorName(ev.sourceId)} bölündü!`);
        break;
      }

      case "shield": {
        const s = this.sprites.get(ev.actorId);
        const v = this.vitals.get(ev.actorId);
        if (v) v.shield = ev.shieldAfter;
        if (s && v) {
          s.updateVitals(v.hp, v.shield);
          if (!silent) {
            sfx.playShield();
            this.spawnFloatingText(s.x, s.y, `+${ev.amount}`, "#7dd3fc");
          }
        }
        this.appendLog(
          `[${(ev.tick / 20).toFixed(1)}s] ${this.actorName(ev.actorId)} +${ev.amount} kalkan`
        );
        break;
      }

      case "jump": {
        const s = this.sprites.get(ev.actorId);
        if (s) {
          const startX = s.x;
          const startY = s.y;
          const dest = logicalToScreen(ev.toX, ev.toY);
          if (silent) {
            s.setPosition(dest.x, dest.y);
            s.setDepth(Math.round(dest.y / 10));
          } else {
            const dur = Math.max(120, Math.floor(340 / speed));
            sfx.playSpin();
            this.spawnJumpTrailVfx(startX, startY, dest.x, dest.y, dur);
            this.scene.tweens.add({
              targets: s,
              x: dest.x,
              y: dest.y,
              duration: dur,
              ease: "Back.easeOut",
              onComplete: () => {
                s.setDepth(Math.round(dest.y / 10));
                this.spawnRingBurst(dest.x, dest.y, 0xc084fc, 16, 48, 220 / speed);
              },
            });
            this.scene.tweens.add({
              targets: s,
              scaleX: 1.18,
              scaleY: 0.86,
              duration: Math.max(60, Math.floor(dur * 0.45)),
              yoyo: true,
              ease: "Sine.easeOut",
            });
            this.spawnFloatingText(dest.x, dest.y, t("fx.jump"), "#e9d5ff");
          }
        }
        this.appendLog(
          `[${(ev.tick / 20).toFixed(1)}s] ${this.actorName(ev.actorId)} arka hatta zıpladı!`
        );
        break;
      }

      case "status": {
        const tgt = this.sprites.get(ev.targetId);
        if (tgt && !silent) {
          if (ev.status === "yavaslat") {
            this.spawnRingBurst(tgt.x, tgt.y, 0x38bdf8, 12, 42, 240 / speed);
            this.spawnFloatingText(tgt.x, tgt.y, t("fx.slow"), "#7dd3fc");
          } else if (ev.status === "zehir") {
            this.spawnRingBurst(tgt.x, tgt.y, 0x84cc16, 12, 42, 240 / speed);
            this.spawnFloatingText(tgt.x, tgt.y, t("fx.poison"), "#bef264");
          } else if (ev.status === "saldiri_hizi") {
            this.spawnRingBurst(tgt.x, tgt.y, 0xfacc15, 12, 44, 240 / speed);
            this.spawnFloatingText(tgt.x, tgt.y, t("fx.haste"), "#fde047");
          }
        }
        this.appendLog(
          `[${(ev.tick / 20).toFixed(1)}s] ${this.actorName(ev.sourceId)} → ${this.actorName(ev.targetId)} (${ev.status})`
        );
        break;
      }

      case "poison_tick": {
        const tgt = this.sprites.get(ev.targetId);
        const v = this.vitals.get(ev.targetId);
        if (v) v.hp = ev.targetHpAfter;
        if (tgt && v) {
          tgt.updateVitals(v.hp, v.shield);
          if (!silent) {
            this.spawnFloatingText(tgt.x, tgt.y, `-${ev.damage}`, "#bef264");
          }
        }
        break;
      }

      case "attack": {
        const atk = this.sprites.get(ev.attackerId);
        const tgt = this.sprites.get(ev.targetId);
        const v = this.vitals.get(ev.targetId);
        if (v) {
          v.hp = ev.targetHpAfter;
          v.shield = ev.targetShieldAfter;
        }
        if (tgt && v) {
          tgt.updateVitals(v.hp, v.shield);
          if (!silent) {
            if (atk) {
              sfx.playUnitAttack(atk.unitDef.id);
              atk.playAttackLunge(tgt.x, tgt.y, speed);
              this.spawnUnitAttackVfx(atk, tgt);
            } else {
              sfx.playHit();
            }
            tgt.playHitFlash(speed);
            const isHeavy = ev.rawDamage >= 25 && ev.hpDamage > 0;
            if (isHeavy) {
              this.spawnRingBurst(tgt.x, tgt.y, 0xfbbf24, 10, 38, 190 / speed);
              this.scene.cameras.main?.shake(70, 0.0022);
            }
            const txt =
              ev.shieldAbsorbed > 0 && ev.hpDamage === 0
                ? `-${ev.shieldAbsorbed}`
                : isHeavy
                  ? `-${ev.rawDamage}!`
                  : `-${ev.rawDamage}`;
            this.spawnFloatingText(
              tgt.x,
              tgt.y,
              txt,
              ev.shieldAbsorbed > 0 && ev.hpDamage === 0
                ? "#7dd3fc"
                : isHeavy
                  ? "#fb923c"
                  : "#fef08a"
            );
          }
        }
        this.appendLog(
          `[${(ev.tick / 20).toFixed(1)}s] ${this.actorName(ev.attackerId)} → ${this.actorName(ev.targetId)} (-${ev.rawDamage})`
        );
        break;
      }

      case "ability": {
        const caster = this.sprites.get(ev.casterId);
        if (caster && !silent && ev.effect === "hasar") {
          if (caster.unitDef.id === "bomba_robot") {
            sfx.playExplosion();
            this.spawnExplosionRing(caster.x, caster.y, 0xef4444);
            this.spawnFloatingText(caster.x, caster.y - 10, t("fx.boom"), "#fca5a5");
          } else if (ev.targetIds.length > 1) {
            sfx.playExplosion();
            this.spawnExplosionRing(caster.x, caster.y, 0xf97316);
            this.spawnFloatingText(caster.x, caster.y - 10, t("fx.splash"), "#fdba74");
          }
        }
        break;
      }

      case "heal": {
        const tgt = this.sprites.get(ev.targetId);
        const v = this.vitals.get(ev.targetId);
        if (v) v.hp = ev.hpAfter;
        if (tgt && v) {
          tgt.updateVitals(v.hp, v.shield);
          if (!silent) {
            sfx.playHeal();
            this.spawnFloatingText(tgt.x, tgt.y, `+${ev.amount}`, "#86efac");
          }
        }
        this.appendLog(
          `[${(ev.tick / 20).toFixed(1)}s] ${this.actorName(ev.sourceId)} iyileştirdi ${this.actorName(ev.targetId)} (+${ev.amount})`
        );
        break;
      }

      case "death": {
        const s = this.sprites.get(ev.actorId);
        if (s) {
          if (silent) {
            s.setAlpha(0);
          } else {
            this.spawnImpactBurst(s.x, s.y + 16, 0xf3ead8, 8);
            s.playDeath(speed);
          }
        }
        this.appendLog(`[${(ev.tick / 20).toFixed(1)}s] ✕ ${this.actorName(ev.actorId)} düştü`);
        break;
      }

      case "battle_end": {
        this.appendLog(`[${(ev.tick / 20).toFixed(1)}s] BİTTİ: ${ev.winner} (${ev.reason})`);
        break;
      }

      default:
        break;
    }
  }

  private spawnRingBurst(
    x: number,
    y: number,
    color: number,
    startRadius: number,
    endRadius: number,
    durationMs: number
  ): void {
    const ring = this.scene.add.circle(x, y, startRadius, color, 0);
    ring.setStrokeStyle(3, color, 0.9);
    ring.setDepth(Math.round(y / 10) + 12);
    const scaleTarget = Math.max(1.2, endRadius / Math.max(1, startRadius));
    this.scene.tweens.add({
      targets: ring,
      scaleX: scaleTarget,
      scaleY: scaleTarget,
      alpha: 0,
      duration: Math.max(90, Math.floor(durationMs)),
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private spawnJumpTrailVfx(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    durationMs: number
  ): void {
    const streak = this.scene.add.graphics();
    streak.setDepth(90);
    streak.lineStyle(5, 0xa855f7, 0.55);
    streak.beginPath();
    streak.moveTo(fromX, fromY);
    streak.lineTo(toX, toY);
    streak.strokePath();
    this.scene.tweens.add({
      targets: streak,
      alpha: 0,
      duration: Math.max(140, Math.floor(durationMs * 0.9)),
      ease: "Quad.easeOut",
      onComplete: () => streak.destroy(),
    });

    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const px = fromX + (toX - fromX) * t;
      const py = fromY + (toY - fromY) * t;
      const ghost = this.scene.add.circle(px, py, 12 - i * 2, 0xc084fc, 0.45);
      ghost.setDepth(91);
      this.scene.tweens.add({
        targets: ghost,
        scaleX: 0.2,
        scaleY: 0.2,
        alpha: 0,
        delay: Math.floor((durationMs * t) * 0.35),
        duration: Math.max(110, Math.floor(durationMs * 0.7)),
        ease: "Quad.easeOut",
        onComplete: () => ghost.destroy(),
      });
    }
  }
}
