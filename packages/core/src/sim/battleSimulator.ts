import { getSlotCoord, getTopology } from "../board/topology.js";
import type { BalanceConfig, Lineup, TeamSide, UnitDef } from "../data/types.js";
import { BP_BASE, fnv1aHex, mulBp, ratioBp } from "../util/intMath.js";
import { DeterministicRng } from "../util/rng.js";
import type { BattleEvent, BattleResult, BattleSummary, SpawnActorSnapshot } from "./events.js";
import { type BattleActor, selectTargets } from "./targeting.js";

interface PendingDamage {
  attackerId: string;
  target: BattleActor;
  amount: number;
  kind: "attack" | "ability" | "poison";
}

interface PendingHeal {
  sourceId: string;
  target: BattleActor;
  amount: number;
}

interface PendingShield {
  actor: BattleActor;
  amount: number;
}

function getStarMult(cfg: BalanceConfig, star: 1 | 2 | 3): number {
  return cfg.merge.starMultBp[star - 1] ?? BP_BASE;
}

function computeEffectiveAttackInterval(actor: BattleActor): number {
  let interval = actor.unitDef.saldiriAraligiTick;
  if (actor.slowTicks > 0 && actor.slowBp > 0) {
    interval = Math.floor((interval * (BP_BASE + actor.slowBp)) / BP_BASE);
  }
  if (actor.hasteTicks > 0 && actor.hasteBp > 0) {
    interval = Math.max(4, Math.floor((interval * BP_BASE) / (BP_BASE + actor.hasteBp)));
  }
  return Math.max(4, interval);
}

function createActors(
  lineup: Lineup,
  team: TeamSide,
  unitMap: Map<string, UnitDef>,
  cfg: BalanceConfig
): BattleActor[] {
  const actors: BattleActor[] = [];
  for (let slot = 0; slot < cfg.board.boardSize; slot++) {
    const entry = lineup.slots[slot];
    if (!entry) continue;
    const def = unitMap.get(entry.unitId);
    if (!def) {
      throw new Error(`Unknown unitId "${entry.unitId}" in team ${team} slot ${slot}`);
    }
    const coord = getSlotCoord(cfg.board.layout, slot);
    const mult = getStarMult(cfg, entry.star);
    const maxHp = Math.max(1, mulBp(def.can, mult));
    const damage = mulBp(def.hasar, mult);
    const abilityValue =
      def.yetenek.etki === "hasar" ||
      def.yetenek.etki === "kalkan" ||
      def.yetenek.etki === "iyilestir" ||
      def.yetenek.etki === "zehir"
        ? mulBp(def.yetenek.deger, mult)
        : def.yetenek.deger;

    actors.push({
      actorId: `${team}_${slot}_${def.id}`,
      team,
      unitDef: def,
      star: entry.star,
      slot,
      row: coord.row,
      col: coord.col,
      maxHp,
      hp: maxHp,
      shield: 0,
      damage,
      abilityValue,
      alive: true,
      isFlanking: false,
      attackCooldown: Math.floor(def.saldiriAraligiTick / 2), // initial stagger so combat begins snappily
      hitCount: 0,
      tickCounter: 0,
      thresholdTriggered: false,
      slowTicks: 0,
      slowBp: 0,
      hasteTicks: 0,
      hasteBp: 0,
      poisonTicks: 0,
      poisonDamage: 0,
      poisonNextTick: 0,
      lastDamagedBy: null,
    });
  }
  return actors;
}

/** Compacts surviving non-flanking units forward along each board column. */
function shiftForwardAll(
  actors: BattleActor[],
  cfg: BalanceConfig,
  tick: number,
  events: BattleEvent[]
): void {
  const topo = getTopology(cfg.board.layout);
  for (const team of ["A", "B"] as const) {
    for (const columnSlots of topo.columns) {
      // Collect alive non-flanking actors currently in this column, front-to-back
      const inColumn: BattleActor[] = [];
      for (const slot of columnSlots) {
        const found = actors.find(
          (a) => a.alive && a.team === team && !a.isFlanking && a.slot === slot
        );
        if (found) inColumn.push(found);
      }
      // Assign them to the front-most slots of the column
      for (let i = 0; i < inColumn.length; i++) {
        const actor = inColumn[i]!;
        const targetSlot = columnSlots[i]!;
        if (actor.slot !== targetSlot) {
          const fromSlot = actor.slot;
          const coord = getSlotCoord(cfg.board.layout, targetSlot);
          actor.slot = targetSlot;
          actor.row = coord.row;
          actor.col = coord.col;
          events.push({
            type: "shift",
            tick,
            actorId: actor.actorId,
            fromSlot,
            toSlot: targetSlot,
            toRow: coord.row,
            toCol: coord.col,
          });
        }
      }
    }
  }
}

function triggerAbility(
  actor: BattleActor,
  allActors: BattleActor[],
  cfg: BalanceConfig,
  tick: number,
  events: BattleEvent[],
  pendingDamages: PendingDamage[],
  pendingHeals: PendingHeal[],
  pendingShields: PendingShield[]
): void {
  const ab = actor.unitDef.yetenek;
  const enforceRange = ab.etki === "hasar" && ab.hedef === "alan";
  const targets = selectTargets(actor, ab.hedef, allActors, cfg.board.layout, enforceRange);

  if (ab.etki === "zipla") {
    // Jump behind enemy backline even if no range check
    const hasEnemy = allActors.some((e) => e.alive && e.team !== actor.team);
    if (!hasEnemy) return;
    actor.isFlanking = true;
    events.push({
      type: "ability",
      tick,
      casterId: actor.actorId,
      effect: "zipla",
      targetIds: targets.map((t) => t.actorId),
      value: 0,
    });
    events.push({
      type: "jump",
      tick,
      actorId: actor.actorId,
      targetEnemyTeam: actor.team === "A" ? "B" : "A",
    });
    return;
  }

  if (targets.length === 0) return;

  events.push({
    type: "ability",
    tick,
    casterId: actor.actorId,
    effect: ab.etki,
    targetIds: targets.map((t) => t.actorId),
    value: actor.abilityValue,
  });

  for (const target of targets) {
    switch (ab.etki) {
      case "kalkan":
        pendingShields.push({ actor: target, amount: actor.abilityValue });
        break;
      case "iyilestir":
        pendingHeals.push({ sourceId: actor.actorId, target, amount: actor.abilityValue });
        break;
      case "hasar":
        pendingDamages.push({
          attackerId: actor.actorId,
          target,
          amount: actor.abilityValue,
          kind: "ability",
        });
        break;
      case "yavaslat":
        target.slowTicks = Math.max(target.slowTicks, ab.sureTick);
        target.slowBp = Math.max(target.slowBp, ab.deger);
        events.push({
          type: "status",
          tick,
          sourceId: actor.actorId,
          targetId: target.actorId,
          status: "yavaslat",
          value: ab.deger,
          durationTicks: ab.sureTick,
        });
        break;
      case "saldiri_hizi":
        target.hasteTicks = Math.max(target.hasteTicks, ab.sureTick);
        target.hasteBp = Math.max(target.hasteBp, ab.deger);
        events.push({
          type: "status",
          tick,
          sourceId: actor.actorId,
          targetId: target.actorId,
          status: "saldiri_hizi",
          value: ab.deger,
          durationTicks: ab.sureTick,
        });
        break;
      case "zehir":
        target.poisonTicks = Math.max(target.poisonTicks, ab.sureTick);
        target.poisonDamage = Math.max(target.poisonDamage, actor.abilityValue);
        if (target.poisonNextTick <= tick) {
          target.poisonNextTick = tick + cfg.battle.ticksPerSecond;
        }
        events.push({
          type: "status",
          tick,
          sourceId: actor.actorId,
          targetId: target.actorId,
          status: "zehir",
          value: actor.abilityValue,
          durationTicks: ab.sureTick,
        });
        break;
      case "bolun":
        // Reserved for Phase 2 (Stone Golem)
        break;
    }
  }
}

export function simulateBattle(
  lineupA: Lineup,
  lineupB: Lineup,
  seed: number,
  cfg: BalanceConfig
): BattleResult {
  // RNG initialized deterministically for future random-target abilities
  const _rng = new DeterministicRng(seed);
  void _rng;

  const unitMap = new Map<string, UnitDef>();
  for (const u of cfg.units) {
    unitMap.set(u.id, u);
  }

  const actorsA = createActors(lineupA, "A", unitMap, cfg);
  const actorsB = createActors(lineupB, "B", unitMap, cfg);
  const allActors: BattleActor[] = [...actorsA, ...actorsB];

  const summary: BattleSummary = {
    damageDealtByActor: {},
    healingDoneByActor: {},
    shieldGainedByActor: {},
    killsByActor: {},
  };

  for (const a of allActors) {
    summary.damageDealtByActor[a.actorId] = 0;
    summary.healingDoneByActor[a.actorId] = 0;
    summary.shieldGainedByActor[a.actorId] = 0;
    summary.killsByActor[a.actorId] = 0;
  }

  const initialSnapshots: SpawnActorSnapshot[] = allActors.map((a) => ({
    actorId: a.actorId,
    team: a.team,
    unitId: a.unitDef.id,
    star: a.star,
    slot: a.slot,
    row: a.row,
    col: a.col,
    maxHp: a.maxHp,
    damage: a.damage,
  }));

  const events: BattleEvent[] = [
    {
      type: "battle_start",
      tick: 0,
      seed,
      layout: cfg.board.layout,
      actors: initialSnapshots,
    },
  ];

  // Compact initial empty front slots before combat begins so frontline always starts engaged
  shiftForwardAll(allActors, cfg, 0, events);

  // Trigger savas_basi abilities at tick 0
  {
    const startDamages: PendingDamage[] = [];
    const startHeals: PendingHeal[] = [];
    const startShields: PendingShield[] = [];

    for (const actor of allActors) {
      if (actor.alive && actor.unitDef.yetenek.tetik === "savas_basi") {
        triggerAbility(
          actor,
          allActors,
          cfg,
          0,
          events,
          startDamages,
          startHeals,
          startShields
        );
      }
    }

    for (const s of startShields) {
      s.actor.shield += s.amount;
      summary.shieldGainedByActor[s.actor.actorId] =
        (summary.shieldGainedByActor[s.actor.actorId] ?? 0) + s.amount;
      events.push({
        type: "shield",
        tick: 0,
        actorId: s.actor.actorId,
        amount: s.amount,
        shieldAfter: s.actor.shield,
      });
    }

    // Re-compact in case a flanker left its original slot
    shiftForwardAll(allActors, cfg, 0, events);
  }

  const teamAMaxTotalHp = actorsA.reduce((acc, a) => acc + a.maxHp, 0);
  const teamBMaxTotalHp = actorsB.reduce((acc, a) => acc + a.maxHp, 0);

  let finalTick = 0;
  let winner: TeamSide | "berabere" = "berabere";
  let reason: BattleResult["reason"] = "timeout_draw";

  // Check if one side started empty
  const checkTeamAlive = () => {
    const aAlive = allActors.some((a) => a.alive && a.team === "A");
    const bAlive = allActors.some((a) => a.alive && a.team === "B");
    return { aAlive, bAlive };
  };

  let ended = false;
  {
    const { aAlive, bAlive } = checkTeamAlive();
    if (!aAlive && !bAlive) {
      winner = "berabere";
      reason = "mutual_elimination";
      ended = true;
    } else if (!aAlive) {
      winner = "B";
      reason = "elimination";
      ended = true;
    } else if (!bAlive) {
      winner = "A";
      reason = "elimination";
      ended = true;
    }
  }

  // Main deterministic tick loop
  for (let tick = 1; tick <= cfg.battle.maxTicks && !ended; tick++) {
    finalTick = tick;

    const pendingDamages: PendingDamage[] = [];
    const pendingHeals: PendingHeal[] = [];
    const pendingShields: PendingShield[] = [];

    // Fixed deterministic processing order: Team A (slot 0..3), then Team B (slot 0..3)
    const orderedActors = [...allActors]
      .filter((a) => a.alive)
      .sort((a, b) => {
        if (a.team !== b.team) return a.team === "A" ? -1 : 1;
        return a.slot - b.slot;
      });

    for (const actor of orderedActors) {
      // Status decay & poison ticks
      if (actor.slowTicks > 0) actor.slowTicks -= 1;
      if (actor.hasteTicks > 0) actor.hasteTicks -= 1;
      if (actor.poisonTicks > 0) {
        actor.poisonTicks -= 1;
        if (tick >= actor.poisonNextTick) {
          actor.poisonNextTick = tick + cfg.battle.ticksPerSecond;
          pendingDamages.push({
            attackerId: "poison",
            target: actor,
            amount: actor.poisonDamage,
            kind: "poison",
          });
        }
      }

      // Periodic ability trigger (her_n_tick)
      actor.tickCounter += 1;
      if (
        actor.unitDef.yetenek.tetik === "her_n_tick" &&
        actor.unitDef.yetenek.tetikParam > 0 &&
        actor.tickCounter % actor.unitDef.yetenek.tetikParam === 0
      ) {
        triggerAbility(
          actor,
          allActors,
          cfg,
          tick,
          events,
          pendingDamages,
          pendingHeals,
          pendingShields
        );
      }

      // Basic attack cooldown
      if (actor.attackCooldown > 0) {
        actor.attackCooldown -= 1;
      }

      if (actor.attackCooldown === 0 && actor.damage > 0) {
        const targets = selectTargets(actor, actor.unitDef.hedef, allActors, cfg.board.layout, true);
        const target = targets[0];
        if (target) {
          pendingDamages.push({
            attackerId: actor.actorId,
            target,
            amount: actor.damage,
            kind: "attack",
          });
          actor.hitCount += 1;
          actor.attackCooldown = computeEffectiveAttackInterval(actor);

          if (
            actor.unitDef.yetenek.tetik === "her_n_vurus" &&
            actor.unitDef.yetenek.tetikParam > 0 &&
            actor.hitCount % actor.unitDef.yetenek.tetikParam === 0
          ) {
            triggerAbility(
              actor,
              allActors,
              cfg,
              tick,
              events,
              pendingDamages,
              pendingHeals,
              pendingShields
            );
          }
        }
      }
    }

    // Apply shields first
    for (const s of pendingShields) {
      if (!s.actor.alive) continue;
      s.actor.shield += s.amount;
      summary.shieldGainedByActor[s.actor.actorId] =
        (summary.shieldGainedByActor[s.actor.actorId] ?? 0) + s.amount;
      events.push({
        type: "shield",
        tick,
        actorId: s.actor.actorId,
        amount: s.amount,
        shieldAfter: s.actor.shield,
      });
    }

    // Overtime (last 25% of battle duration): +50% damage, -50% healing to prevent infinite tank/healer stalls
    const isOvertime = tick > Math.floor((cfg.battle.maxTicks * 3) / 4);

    // Apply heals before simultaneous damage resolution
    for (const h of pendingHeals) {
      if (!h.target.alive) continue;
      const effectiveHeal = isOvertime ? Math.floor(h.amount / 2) : h.amount;
      const before = h.target.hp;
      h.target.hp = Math.min(h.target.maxHp, h.target.hp + effectiveHeal);
      const actual = h.target.hp - before;
      if (actual > 0) {
        summary.healingDoneByActor[h.sourceId] =
          (summary.healingDoneByActor[h.sourceId] ?? 0) + actual;
        events.push({
          type: "heal",
          tick,
          sourceId: h.sourceId,
          targetId: h.target.actorId,
          amount: actual,
          hpAfter: h.target.hp,
        });
      }
    }

    // Apply all damages simultaneously (so units that hit on the same tick can trade kills)
    for (const d of pendingDamages) {
      if (!d.target.alive) continue;
      const effectiveAmount = isOvertime ? Math.floor((d.amount * 3) / 2) : d.amount;
      const shieldAbsorbed = Math.min(d.target.shield, effectiveAmount);
      d.target.shield -= shieldAbsorbed;
      const hpDamage = effectiveAmount - shieldAbsorbed;
      d.target.hp = Math.max(0, d.target.hp - hpDamage);
      if (d.attackerId !== "poison") {
        d.target.lastDamagedBy = d.attackerId;
        summary.damageDealtByActor[d.attackerId] =
          (summary.damageDealtByActor[d.attackerId] ?? 0) + effectiveAmount;
      }

      if (d.kind === "poison") {
        events.push({
          type: "poison_tick",
          tick,
          targetId: d.target.actorId,
          damage: effectiveAmount,
          targetHpAfter: d.target.hp,
        });
      } else {
        events.push({
          type: "attack",
          tick,
          attackerId: d.attackerId,
          targetId: d.target.actorId,
          rawDamage: effectiveAmount,
          shieldAbsorbed,
          hpDamage,
          targetHpAfter: d.target.hp,
          targetShieldAfter: d.target.shield,
        });
      }
    }

    // Threshold triggers (can_esik_alti)
    const reactiveDamages: PendingDamage[] = [];
    const reactiveHeals: PendingHeal[] = [];
    const reactiveShields: PendingShield[] = [];
    for (const actor of orderedActors) {
      if (
        actor.alive &&
        actor.hp > 0 &&
        !actor.thresholdTriggered &&
        actor.unitDef.yetenek.tetik === "can_esik_alti"
      ) {
        const hpBp = ratioBp(actor.hp, actor.maxHp);
        if (hpBp <= actor.unitDef.yetenek.tetikParam) {
          actor.thresholdTriggered = true;
          triggerAbility(
            actor,
            allActors,
            cfg,
            tick,
            events,
            reactiveDamages,
            reactiveHeals,
            reactiveShields
          );
        }
      }
    }

    // Resolve deaths
    let anyDeath = false;
    for (const actor of orderedActors) {
      if (actor.alive && actor.hp <= 0) {
        actor.alive = false;
        anyDeath = true;
        if (actor.lastDamagedBy) {
          summary.killsByActor[actor.lastDamagedBy] =
            (summary.killsByActor[actor.lastDamagedBy] ?? 0) + 1;
        }
        events.push({
          type: "death",
          tick,
          actorId: actor.actorId,
          killerId: actor.lastDamagedBy,
        });

        if (actor.unitDef.yetenek.tetik === "oldugunde") {
          triggerAbility(
            actor,
            allActors,
            cfg,
            tick,
            events,
            reactiveDamages,
            reactiveHeals,
            reactiveShields
          );
        }
      }
    }

    // Apply reactive damages if any (from death / threshold explosions)
    for (const d of reactiveDamages) {
      if (!d.target.alive) continue;
      const shieldAbsorbed = Math.min(d.target.shield, d.amount);
      d.target.shield -= shieldAbsorbed;
      const hpDamage = d.amount - shieldAbsorbed;
      d.target.hp = Math.max(0, d.target.hp - hpDamage);
      summary.damageDealtByActor[d.attackerId] =
        (summary.damageDealtByActor[d.attackerId] ?? 0) + d.amount;
      events.push({
        type: "attack",
        tick,
        attackerId: d.attackerId,
        targetId: d.target.actorId,
        rawDamage: d.amount,
        shieldAbsorbed,
        hpDamage,
        targetHpAfter: d.target.hp,
        targetShieldAfter: d.target.shield,
      });
      if (d.target.hp <= 0) {
        d.target.alive = false;
        anyDeath = true;
        summary.killsByActor[d.attackerId] = (summary.killsByActor[d.attackerId] ?? 0) + 1;
        events.push({
          type: "death",
          tick,
          actorId: d.target.actorId,
          killerId: d.attackerId,
        });
      }
    }

    if (anyDeath) {
      shiftForwardAll(allActors, cfg, tick, events);
    }

    const { aAlive, bAlive } = checkTeamAlive();
    if (!aAlive || !bAlive) {
      if (!aAlive && !bAlive) {
        winner = "berabere";
        reason = "mutual_elimination";
      } else if (aAlive) {
        winner = "A";
        reason = "elimination";
      } else {
        winner = "B";
        reason = "elimination";
      }
      ended = true;
    }
  }

  const teamARemainingHp = actorsA.reduce((acc, a) => acc + (a.alive ? a.hp : 0), 0);
  const teamBRemainingHp = actorsB.reduce((acc, a) => acc + (a.alive ? a.hp : 0), 0);
  const teamAHpBp = ratioBp(teamARemainingHp, teamAMaxTotalHp);
  const teamBHpBp = ratioBp(teamBRemainingHp, teamBMaxTotalHp);

  if (!ended) {
    // Timeout at maxTicks: compare remaining total HP percentage with draw threshold
    const diff = Math.abs(teamAHpBp - teamBHpBp);
    if (diff < cfg.battle.drawThresholdBp) {
      winner = "berabere";
      reason = "timeout_draw";
    } else if (teamAHpBp > teamBHpBp) {
      winner = "A";
      reason = "timeout_hp";
    } else {
      winner = "B";
      reason = "timeout_hp";
    }
  }

  events.push({
    type: "battle_end",
    tick: finalTick,
    winner,
    reason,
    teamAHpBp,
    teamBHpBp,
  });

  const hash = fnv1aHex(JSON.stringify(events));

  return {
    winner,
    reason,
    ticks: finalTick,
    teamAHpBp,
    teamBHpBp,
    events,
    summary,
    hash,
  };
}
