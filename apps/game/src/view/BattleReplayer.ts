import Phaser from "phaser";
import type { BattleEvent, BattleResult, BoardLayout, TeamSide } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { UnitSprite } from "./UnitSprite.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { FONT_MAIN, INK_HEX } from "../ui/cartoonUi.js";

export interface SlotPos {
  x: number;
  y: number;
}

/**
 * Spacious organic staggered formations across the 480x506 sunlit arena clearing!
 * - 1x4: Front-to-back diagonal staggered wave so units feel like a real squad
 *   spread across the battlefield instead of cramped shoulder-to-shoulder.
 * - 2x2: Wide classic 2-front / 2-back staggered diamond with generous spacing.
 */
export function getArenaSlotPosition(layout: BoardLayout, team: TeamSide, slot: number): SlotPos {
  if (layout === "1x4") {
    const teamAPositions: readonly SlotPos[] = [
      { x: 196, y: 408 }, // Slot 0: Front (ÖN)
      { x: 356, y: 452 }, // Slot 1: Mid-Right
      { x: 118, y: 498 }, // Slot 2: Mid-Back Left
      { x: 288, y: 552 }, // Slot 3: Back (ARKA)
    ];
    const teamBPositions: readonly SlotPos[] = [
      { x: 284, y: 308 }, // Slot 0: Front
      { x: 124, y: 264 }, // Slot 1: Mid-Left
      { x: 362, y: 218 }, // Slot 2: Mid-Back Right
      { x: 192, y: 164 }, // Slot 3: Back
    ];
    const list = team === "A" ? teamAPositions : teamBPositions;
    return list[slot] ?? { x: 240, y: team === "A" ? 460 : 250 };
  }

  // Spacious 2x2 grid
  const teamA2x2: readonly SlotPos[] = [
    { x: 162, y: 416 }, // Front-Left
    { x: 318, y: 416 }, // Front-Right
    { x: 128, y: 534 }, // Back-Left (slightly fanned out!)
    { x: 352, y: 534 }, // Back-Right
  ];
  const teamB2x2: readonly SlotPos[] = [
    { x: 162, y: 300 }, // Front-Left
    { x: 318, y: 300 }, // Front-Right
    { x: 128, y: 182 }, // Back-Left
    { x: 352, y: 182 }, // Back-Right
  ];
  const list = team === "A" ? teamA2x2 : teamB2x2;
  return list[slot] ?? { x: 240, y: team === "A" ? 460 : 250 };
}

export function getFlankPosition(layout: BoardLayout, targetEnemyTeam: TeamSide): SlotPos {
  if (layout === "1x4") {
    return targetEnemyTeam === "B" ? { x: 102, y: 152 } : { x: 378, y: 564 };
  }
  return targetEnemyTeam === "B" ? { x: 240, y: 142 } : { x: 240, y: 576 };
}

export class BattleReplayer {
  private scene: Phaser.Scene;
  private result: BattleResult;
  private layout: BoardLayout;
  private sprites = new Map<string, UnitSprite>();
  private vitals = new Map<string, { hp: number; shield: number }>();
  private summonSpawnIndex = 0;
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
    this.layout = gameSession.config.board.layout;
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
        fontSize: "16px",
        fontStyle: "bold",
        color,
        stroke: INK_HEX,
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(80);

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
    const ring = this.scene.add.circle(x, y, 14, color, 0.45).setDepth(70);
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

  private spawnProjectile(from: UnitSprite, to: UnitSprite, color: number, radius = 6): void {
    const speed = gameSession.battleSpeed;
    const proj = this.scene.add.circle(from.x, from.y - 8, radius, color, 1).setDepth(65);
    proj.setStrokeStyle(2.2, 0x2c1e16);
    this.scene.tweens.add({
      targets: proj,
      x: to.x,
      y: to.y - 8,
      duration: Math.max(45, Math.floor(150 / speed)),
      ease: "Linear",
      onComplete: () => proj.destroy(),
    });
  }

  private applyEvent(ev: BattleEvent, silent: boolean): void {
    const speed = gameSession.battleSpeed;

    switch (ev.type) {
      case "battle_start": {
        for (const a of ev.actors) {
          const def = gameSession.getUnitDef(a.unitId);
          const pos = getArenaSlotPosition(this.layout, a.team, a.slot);
          const sprite = new UnitSprite(this.scene, pos.x, pos.y, {
            unitDef: def,
            star: a.star,
            team: a.team,
            maxHp: a.maxHp,
            showBars: true,
            showName: false,
            size: 80,
          });
          // Depth-sort by Y so lower units naturally overlap in front of upper units!
          sprite.setDepth(Math.round(pos.y / 10));
          this.sprites.set(a.actorId, sprite);
          this.vitals.set(a.actorId, { hp: a.maxHp, shield: 0 });
        }
        this.appendLog(`[0.0s] Savaş başladı (${ev.layout}, seed=${ev.seed})`);
        break;
      }

      case "spawn_summon": {
        const a = ev.actor;
        const def = gameSession.getUnitDef(a.unitId);
        const basePos = getArenaSlotPosition(this.layout, a.team, Math.min(3, a.slot));
        this.summonSpawnIndex += 1;
        const offsetX = this.summonSpawnIndex % 2 === 1 ? -30 : 30;
        const sprite = new UnitSprite(this.scene, basePos.x + offsetX, basePos.y, {
          unitDef: def,
          star: 1,
          team: a.team,
          maxHp: a.maxHp,
          showBars: true,
          showName: false,
          size: 74,
          isSummon: true,
        });
        sprite.setDepth(Math.round(basePos.y / 10) + 1);
        if (!silent) {
          sprite.playPop();
          this.spawnFloatingText(sprite.x, sprite.y, "BÖLÜNDÜ!", "#93c5fd");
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
          const dest = getFlankPosition(this.layout, ev.targetEnemyTeam);
          if (silent) {
            s.setPosition(dest.x, dest.y);
            s.setDepth(Math.round(dest.y / 10));
          } else {
            this.scene.tweens.add({
              targets: s,
              x: dest.x,
              y: dest.y,
              duration: Math.max(120, Math.floor(340 / speed)),
              ease: "Back.easeOut",
              onComplete: () => s.setDepth(Math.round(dest.y / 10)),
            });
            this.spawnFloatingText(dest.x, dest.y, "ZIPLA!", "#e9d5ff");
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
            this.spawnFloatingText(tgt.x, tgt.y, "YAVAŞ", "#7dd3fc");
          } else if (ev.status === "zehir") {
            this.spawnFloatingText(tgt.x, tgt.y, "ZEHİR", "#bef264");
          } else if (ev.status === "saldiri_hizi") {
            this.spawnFloatingText(tgt.x, tgt.y, "HIZ+", "#fde047");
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
            sfx.playHit();
            if (atk) {
              atk.playAttackLunge(tgt.x, tgt.y, speed);
              if (atk.unitDef.menzil > 1) {
                const projColor =
                  atk.unitDef.id === "buz_buyucusu"
                    ? 0x38bdf8
                    : atk.unitDef.id === "zehirli_kurbaga"
                      ? 0xa3e635
                      : atk.unitDef.rol === "Buyucu"
                        ? 0xf97316
                        : 0x34d399;
                this.spawnProjectile(atk, tgt, projColor, atk.unitDef.rol === "Buyucu" ? 8 : 5);
              }
            }
            tgt.playHitFlash(speed);
            const txt =
              ev.shieldAbsorbed > 0 && ev.hpDamage === 0
                ? `-${ev.shieldAbsorbed}`
                : `-${ev.rawDamage}`;
            this.spawnFloatingText(
              tgt.x,
              tgt.y,
              txt,
              ev.shieldAbsorbed > 0 && ev.hpDamage === 0 ? "#7dd3fc" : "#fef08a"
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
            this.spawnFloatingText(caster.x, caster.y - 10, "BOOM!", "#fca5a5");
          } else if (ev.targetIds.length > 1) {
            sfx.playExplosion();
            this.spawnExplosionRing(caster.x, caster.y, 0xf97316);
            this.spawnFloatingText(caster.x, caster.y - 10, "ALAN!", "#fdba74");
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
            s.setAlpha(0.1);
          } else {
            s.playDeath(speed);
          }
        }
        this.appendLog(`[${(ev.tick / 20).toFixed(1)}s] ✕ ${this.actorName(ev.actorId)} düştü`);
        break;
      }

      case "shift": {
        const s = this.sprites.get(ev.actorId);
        if (s) {
          const dest = getArenaSlotPosition(this.layout, s.team, ev.toSlot);
          if (silent) {
            s.setPosition(dest.x, dest.y);
            s.setDepth(Math.round(dest.y / 10));
          } else {
            this.scene.tweens.add({
              targets: s,
              x: dest.x,
              y: dest.y,
              duration: Math.max(90, Math.floor(240 / speed)),
              ease: "Quad.easeOut",
              onComplete: () => s.setDepth(Math.round(dest.y / 10)),
            });
          }
        }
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
}
