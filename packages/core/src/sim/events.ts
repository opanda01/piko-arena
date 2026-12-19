import type { EffectType, StarLevel, TeamSide } from "../data/types.js";

export interface SpawnActorSnapshot {
  actorId: string;
  team: TeamSide;
  unitId: string;
  star: StarLevel;
  slot: number;
  row: number;
  col: number;
  x: number;
  y: number;
  maxHp: number;
  damage: number;
}

export type BattleEvent =
  | {
      type: "battle_start";
      tick: 0;
      seed: number;
      layout: "1x4" | "2x2";
      actors: SpawnActorSnapshot[];
    }
  | {
      type: "attack";
      tick: number;
      attackerId: string;
      targetId: string;
      rawDamage: number;
      shieldAbsorbed: number;
      hpDamage: number;
      targetHpAfter: number;
      targetShieldAfter: number;
    }
  | {
      type: "ability";
      tick: number;
      casterId: string;
      effect: EffectType;
      targetIds: string[];
      value: number;
    }
  | {
      type: "shield";
      tick: number;
      actorId: string;
      amount: number;
      shieldAfter: number;
    }
  | {
      type: "heal";
      tick: number;
      sourceId: string;
      targetId: string;
      amount: number;
      hpAfter: number;
    }
  | {
      type: "jump";
      tick: number;
      actorId: string;
      targetEnemyTeam: TeamSide;
      toX: number;
      toY: number;
    }
  | {
      type: "move";
      tick: number;
      actorId: string;
      toX: number;
      toY: number;
    }
  | {
      type: "status";
      tick: number;
      sourceId: string;
      targetId: string;
      status: "yavaslat" | "zehir" | "saldiri_hizi";
      value: number;
      durationTicks: number;
    }
  | {
      type: "poison_tick";
      tick: number;
      targetId: string;
      damage: number;
      targetHpAfter: number;
    }
  | {
      type: "spawn_summon";
      tick: number;
      sourceId: string;
      actor: SpawnActorSnapshot;
    }
  | {
      type: "death";
      tick: number;
      actorId: string;
      killerId: string | null;
    }
  | {
      type: "shift";
      tick: number;
      actorId: string;
      fromSlot: number;
      toSlot: number;
      toRow: number;
      toCol: number;
    }
  | {
      type: "battle_end";
      tick: number;
      winner: TeamSide | "berabere";
      reason: "elimination" | "timeout_hp" | "timeout_draw" | "mutual_elimination";
      teamAHpBp: number;
      teamBHpBp: number;
    };

export interface BattleSummary {
  damageDealtByActor: Record<string, number>;
  healingDoneByActor: Record<string, number>;
  shieldGainedByActor: Record<string, number>;
  killsByActor: Record<string, number>;
}

export interface BattleResult {
  winner: TeamSide | "berabere";
  reason: "elimination" | "timeout_hp" | "timeout_draw" | "mutual_elimination";
  ticks: number;
  teamAHpBp: number;
  teamBHpBp: number;
  events: BattleEvent[];
  summary: BattleSummary;
  hash: string;
}
