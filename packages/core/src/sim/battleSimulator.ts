import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  getInitialArenaPoint,
  getReachUnits,
  getSlotCoord,
  MOVE_SPEED_PER_TICK,
  pointDistance,
} from "../board/topology.js";
import type { BalanceConfig, Lineup, TeamSide, UnitDef, UnitRole } from "../data/types.js";
import { BP_BASE, clampInt, fnv1aHex, mulBp, ratioBp } from "../util/intMath.js";
import { DeterministicRng } from "../util/rng.js";
import type { BattleEvent, BattleResult, BattleSummary, SpawnActorSnapshot } from "./events.js";
import { getSynergyBonusMap } from "./synergy.js";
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
  const totalHasteBp =
    actor.synergyHasteBp + (actor.hasteTicks > 0 ? actor.hasteBp : 0);
  if (totalHasteBp > 0) {
    interval = Math.max(4, Math.floor((interval * BP_BASE) / (BP_BASE + totalHasteBp)));
  }
  return Math.max(4, interval);
}

function createActors(
  lineup: Lineup,
  team: TeamSide,
  unitMap: Map<string, UnitDef>,
  synergyBonuses: Map<UnitRole, number>,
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
    const pt = getInitialArenaPoint(team, slot);
    const mult = getStarMult(cfg, entry.star);
    const maxHp = Math.max(1, mulBp(def.can, mult));
    let damage = mulBp(def.hasar, mult);

    if (def.rol === "Suikastci") {
      const bonusBp = synergyBonuses.get("Suikastci") ?? 0;
      if (bonusBp > 0) damage = mulBp(damage, BP_BASE + bonusBp);
    }

    let abilityValue =
      def.yetenek.etki === "hasar" ||
      def.yetenek.etki === "kalkan" ||
      def.yetenek.etki === "iyilestir" ||
      def.yetenek.etki === "zehir"
        ? mulBp(def.yetenek.deger, mult)
        : def.yetenek.deger;

    if (
      def.rol === "Buyucu" &&
      (def.yetenek.etki === "hasar" || def.yetenek.etki === "zehir" || def.yetenek.etki === "yavaslat")
    ) {
      const mageBp = synergyBonuses.get("Buyucu") ?? 0;
      if (mageBp > 0) abilityValue = mulBp(abilityValue, BP_BASE + mageBp);
    }

    const synergyHasteBp = def.rol === "Menzilli" ? (synergyBonuses.get("Menzilli") ?? 0) : 0;
    const synergySupportBp = def.rol === "Destek" ? (synergyBonuses.get("Destek") ?? 0) : 0;

    actors.push({
      actorId: `${team}_${slot}_${def.id}`,
      team,
      unitDef: def,
      star: entry.star,
      slot,
      row: coord.row,
      col: coord.col,
      x: pt.x,
      y: pt.y,
      maxHp,
      hp: maxHp,
      shield: 0,
      damage,
      abilityValue,
      alive: true,
      isFlanking: false,
      isSummon: false,
      synergyHasteBp,
      synergySupportBp,
      attackCooldown: Math.floor(def.saldiriAraligiTick / 2),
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

function createSplitSummons(
  source: BattleActor,
  count: number,
  summonCounter: { value: number },
  tick: number,
  allActors: BattleActor[],
  summary: BattleSummary,
  events: BattleEvent[]
): void {
  const miniHp = Math.max(15, mulBp(source.maxHp, 3600));
  const miniDamage = Math.max(4, mulBp(source.damage, 4500));

  const miniDef: UnitDef = {
    ...source.unitDef,
    id: source.unitDef.id,
    can: miniHp,
    hasar: miniDamage,
    saldiriAraligiTick: 22,
    menzil: 1,
    hedef: "en_yakin_dusman",
    yetenek: {
      tetik: "savas_basi",
      tetikParam: 0,
      hedef: "kendi",
      etki: "kalkan",
      deger: 0,
      sureTick: 0,
    },
  };

  for (let i = 0; i < count; i++) {
    summonCounter.value += 1;
    const summonId = `${source.team}_s${summonCounter.value}_${source.unitDef.id}`;
    const offsetX = i % 2 === 0 ? -55 : 55;
    const sx = clampInt(source.x + offsetX, 90, ARENA_WIDTH - 90);
    const sy = clampInt(source.y, 120, ARENA_HEIGHT - 120);

    const summonActor: BattleActor = {
      actorId: summonId,
      team: source.team,
      unitDef: miniDef,
      star: 1,
      slot: 10 + summonCounter.value,
      row: source.row,
      col: source.col,
      x: sx,
      y: sy,
      maxHp: miniHp,
      hp: miniHp,
      shield: 0,
      damage: miniDamage,
      abilityValue: 0,
      alive: true,
      isFlanking: false,
      isSummon: true,
      synergyHasteBp: 0,
      synergySupportBp: 0,
      attackCooldown: 10,
      hitCount: 0,
      tickCounter: 0,
      thresholdTriggered: true,
      slowTicks: 0,
      slowBp: 0,
      hasteTicks: 0,
      hasteBp: 0,
      poisonTicks: 0,
      poisonDamage: 0,
      poisonNextTick: 0,
      lastDamagedBy: null,
    };

    allActors.push(summonActor);
    summary.damageDealtByActor[summonId] = 0;
    summary.healingDoneByActor[summonId] = 0;
    summary.shieldGainedByActor[summonId] = 0;
    summary.killsByActor[summonId] = 0;

    events.push({
      type: "spawn_summon",
      tick,
      sourceId: source.actorId,
      actor: {
        actorId: summonId,
        team: source.team,
        unitId: source.unitDef.id,
        star: 1,
        slot: source.slot,
        row: source.row,
        col: source.col,
        x: sx,
        y: sy,
        maxHp: miniHp,
        damage: miniDamage,
      },
    });
  }
}

const MIN_JUMP_SEPARATION = 115;
const MIN_MOVE_ALLY_SEPARATION = 95;

/**
 * Picks a deterministic, non-overlapping landing point behind `backTarget` for `zipla`
 * abilities. When multiple assassins leap onto the same backline target, they spread out
 * side-by-side horizontally instead of stacking on top of each other.
 */
function findJumpLandingPoint(
  actor: BattleActor,
  backTarget: BattleActor,
  allActors: BattleActor[]
): { x: number; y: number } {
  const behindSign = actor.team === "A" ? -1 : 1;
  const behindOffsetY = behindSign * 75;
  const baseX = clampInt(backTarget.x, 110, ARENA_WIDTH - 110);
  const baseY = clampInt(backTarget.y + behindOffsetY, 95, ARENA_HEIGHT - 95);

  const others = allActors.filter((o) => o.alive && o.actorId !== actor.actorId);
  const minDistToOthers = (x: number, y: number): number => {
    let minD = Number.MAX_SAFE_INTEGER;
    for (const o of others) {
      const d = pointDistance({ x, y }, o);
      if (d < minD) minD = d;
    }
    return minD;
  };

  // Prefer expanding toward the side closer to the jumping actor's origin so paths don't cross.
  const dir = actor.x < baseX ? -1 : 1;
  const offsets: readonly [number, number][] = [
    [0, 0],
    [dir * 130, 0],
    [-dir * 130, 0],
    [dir * 250, 0],
    [-dir * 250, 0],
    [dir * 130, -behindSign * 65],
    [-dir * 130, -behindSign * 65],
    [dir * 210, -behindSign * 65],
    [-dir * 210, -behindSign * 65],
  ];

  let bestX = baseX;
  let bestY = baseY;
  let bestMinDist = -1;

  for (const [dx, dy] of offsets) {
    const cx = clampInt(baseX + dx, 110, ARENA_WIDTH - 110);
    const cy = clampInt(baseY + dy, 95, ARENA_HEIGHT - 95);
    const d = minDistToOthers(cx, cy);
    if (d >= MIN_JUMP_SEPARATION) {
      return { x: cx, y: cy };
    }
    if (d > bestMinDist) {
      bestMinDist = d;
      bestX = cx;
      bestY = cy;
    }
  }

  return { x: bestX, y: bestY };
}

function triggerAbility(
  actor: BattleActor,
  allActors: BattleActor[],
  cfg: BalanceConfig,
  tick: number,
  events: BattleEvent[],
  pendingDamages: PendingDamage[],
  pendingHeals: PendingHeal[],
  pendingShields: PendingShield[],
  summonCounter: { value: number },
  summary: BattleSummary
): void {
  const ab = actor.unitDef.yetenek;
  if (ab.etki === "bolun") {
    const count = Math.max(1, Math.min(3, ab.deger));
    events.push({
      type: "ability",
      tick,
      casterId: actor.actorId,
      effect: "bolun",
      targetIds: [actor.actorId],
      value: count,
    });
    createSplitSummons(actor, count, summonCounter, tick, allActors, summary, events);
    return;
  }

  if (ab.etki === "zipla") {
    const targets = selectTargets(actor, ab.hedef, allActors, cfg.board.layout, false);
    const backTarget = targets[0];
    if (!backTarget) return;

    // Leap behind the enemy backmost unit, spreading side-by-side if another unit occupies the spot.
    const { x: toX, y: toY } = findJumpLandingPoint(actor, backTarget, allActors);
    actor.x = toX;
    actor.y = toY;
    actor.isFlanking = true;

    events.push({
      type: "ability",
      tick,
      casterId: actor.actorId,
      effect: "zipla",
      targetIds: [backTarget.actorId],
      value: 0,
    });
    events.push({
      type: "jump",
      tick,
      actorId: actor.actorId,
      targetEnemyTeam: actor.team === "A" ? "B" : "A",
      toX,
      toY,
    });
    return;
  }

  if (ab.deger === 0) return;

  const enforceRange = ab.etki === "hasar" && ab.hedef === "alan" && ab.tetik === "her_n_vurus";
  const targets = selectTargets(actor, ab.hedef, allActors, cfg.board.layout, enforceRange);
  if (targets.length === 0) return;

  const supportMultBp = BP_BASE + actor.synergySupportBp;
  const effectiveAbilityVal =
    (ab.etki === "iyilestir" || ab.etki === "kalkan") && actor.synergySupportBp > 0
      ? mulBp(actor.abilityValue, supportMultBp)
      : actor.abilityValue;

  events.push({
    type: "ability",
    tick,
    casterId: actor.actorId,
    effect: ab.etki,
    targetIds: targets.map((t) => t.actorId),
    value: effectiveAbilityVal,
  });

  for (const target of targets) {
    switch (ab.etki) {
      case "kalkan":
        pendingShields.push({ actor: target, amount: effectiveAbilityVal });
        break;
      case "iyilestir":
        pendingHeals.push({ sourceId: actor.actorId, target, amount: effectiveAbilityVal });
        break;
      case "hasar":
        pendingDamages.push({
          attackerId: actor.actorId,
          target,
          amount: effectiveAbilityVal,
          kind: "ability",
        });
        break;
      case "yavaslat":
        target.slowTicks = Math.max(target.slowTicks, ab.sureTick);
        target.slowBp = Math.max(target.slowBp, effectiveAbilityVal);
        events.push({
          type: "status",
          tick,
          sourceId: actor.actorId,
          targetId: target.actorId,
          status: "yavaslat",
          value: effectiveAbilityVal,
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
        target.poisonDamage = Math.max(target.poisonDamage, effectiveAbilityVal);
        if (target.poisonNextTick <= tick) {
          target.poisonNextTick = tick + cfg.battle.ticksPerSecond;
        }
        events.push({
          type: "status",
          tick,
          sourceId: actor.actorId,
          targetId: target.actorId,
          status: "zehir",
          value: effectiveAbilityVal,
          durationTicks: ab.sureTick,
        });
        break;
    }
  }
}

/** Moves a melee actor deterministically toward its target using integer vector stepping. */
function stepActorToward(
  actor: BattleActor,
  target: BattleActor,
  allActors: BattleActor[],
  tick: number,
  events: BattleEvent[]
): void {
  const dist = pointDistance(actor, target);
  const reach = getReachUnits(actor.unitDef.menzil);
  if (dist <= reach || dist === 0) return;

  const step = Math.min(MOVE_SPEED_PER_TICK, dist - reach + 4);
  const dx = target.x - actor.x;
  const dy = target.y - actor.y;
  let moveX = Math.trunc((dx * step) / dist);
  let moveY = Math.trunc((dy * step) / dist);

  // Gently separate from nearby allies so multiple melee/assassin units don't stack while moving.
  for (const other of allActors) {
    if (!other.alive || other.actorId === actor.actorId || other.team !== actor.team) continue;
    const candX = actor.x + moveX;
    const candY = actor.y + moveY;
    const allyDist = pointDistance({ x: candX, y: candY }, other);
    if (allyDist < MIN_MOVE_ALLY_SEPARATION) {
      const pushX = candX - other.x;
      const pushY = candY - other.y;
      if (pushX === 0 && pushY === 0) {
        moveX += actor.slot % 2 === 0 ? -8 : 8;
      } else {
        const pushStep = Math.min(8, MIN_MOVE_ALLY_SEPARATION - allyDist);
        const norm = Math.max(1, allyDist);
        moveX += Math.trunc((pushX * pushStep) / norm);
        moveY += Math.trunc((pushY * pushStep) / norm);
      }
    }
  }

  const nextX = clampInt(actor.x + moveX, 80, ARENA_WIDTH - 80);
  const nextY = clampInt(actor.y + moveY, 95, ARENA_HEIGHT - 95);
  if (nextX !== actor.x || nextY !== actor.y) {
    actor.x = nextX;
    actor.y = nextY;
    // Emit move event every 2 ticks to keep event log compact & smooth
    if (tick % 2 === 1 || pointDistance(actor, target) <= reach) {
      events.push({
        type: "move",
        tick,
        actorId: actor.actorId,
        toX: nextX,
        toY: nextY,
      });
    }
  }
}

export function simulateBattle(
  lineupA: Lineup,
  lineupB: Lineup,
  seed: number,
  cfg: BalanceConfig
): BattleResult {
  const _rng = new DeterministicRng(seed);
  void _rng;

  const unitMap = new Map<string, UnitDef>();
  for (const u of cfg.units) {
    unitMap.set(u.id, u);
  }

  const synA = getSynergyBonusMap(lineupA, cfg);
  const synB = getSynergyBonusMap(lineupB, cfg);

  const actorsA = createActors(lineupA, "A", unitMap, synA, cfg);
  const actorsB = createActors(lineupB, "B", unitMap, synB, cfg);
  const allActors: BattleActor[] = [...actorsA, ...actorsB];
  const summonCounter = { value: 0 };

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
    x: a.x,
    y: a.y,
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

  // Trigger Tank synergy shields + savas_basi abilities at tick 0
  {
    const startDamages: PendingDamage[] = [];
    const startHeals: PendingHeal[] = [];
    const startShields: PendingShield[] = [];

    const tankShieldA = synA.get("Tank") ?? 0;
    if (tankShieldA > 0) {
      for (const a of actorsA) startShields.push({ actor: a, amount: tankShieldA });
    }
    const tankShieldB = synB.get("Tank") ?? 0;
    if (tankShieldB > 0) {
      for (const b of actorsB) startShields.push({ actor: b, amount: tankShieldB });
    }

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
          startShields,
          summonCounter,
          summary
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
  }

  const teamAMaxTotalHp = actorsA.reduce((acc, a) => acc + a.maxHp, 0);
  const teamBMaxTotalHp = actorsB.reduce((acc, a) => acc + a.maxHp, 0);

  let finalTick = 0;
  let winner: TeamSide | "berabere" = "berabere";
  let reason: BattleResult["reason"] = "timeout_draw";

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

    const orderedActors = [...allActors]
      .filter((a) => a.alive)
      .sort((a, b) => {
        if (a.team !== b.team) return a.team === "A" ? -1 : 1;
        return a.slot - b.slot;
      });

    for (const actor of orderedActors) {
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
          pendingShields,
          summonCounter,
          summary
        );
      }

      if (actor.attackCooldown > 0) {
        actor.attackCooldown -= 1;
      }

      // Check if an enemy is in attack reach; if melee is out of reach, walk toward nearest enemy!
      const inRange = selectTargets(actor, actor.unitDef.hedef, allActors, cfg.board.layout, true);
      const target = inRange[0];

      if (!target) {
        const nearestAny = selectTargets(
          actor,
          actor.unitDef.hedef,
          allActors,
          cfg.board.layout,
          false
        )[0];
        if (nearestAny) {
          stepActorToward(actor, nearestAny, allActors, tick, events);
        }
      } else if (actor.attackCooldown === 0 && actor.damage > 0) {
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
            pendingShields,
            summonCounter,
            summary
          );
        }
      }
    }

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

    const isOvertime = tick > Math.floor((cfg.battle.maxTicks * 3) / 4);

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

    const reactiveDamages: PendingDamage[] = [];
    const reactiveHeals: PendingHeal[] = [];
    const reactiveShields: PendingShield[] = [];

    for (const actor of orderedActors) {
      if (
        actor.alive &&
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
            reactiveShields,
            summonCounter,
            summary
          );
        }
      }
    }

    for (const actor of orderedActors) {
      if (actor.alive && actor.hp <= 0) {
        actor.alive = false;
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
            reactiveShields,
            summonCounter,
            summary
          );
        }
      }
    }

    for (const d of reactiveDamages) {
      if (!d.target.alive) continue;
      const effectiveAmount = isOvertime ? Math.floor((d.amount * 3) / 2) : d.amount;
      const shieldAbsorbed = Math.min(d.target.shield, effectiveAmount);
      d.target.shield -= shieldAbsorbed;
      const hpDamage = effectiveAmount - shieldAbsorbed;
      d.target.hp = Math.max(0, d.target.hp - hpDamage);
      summary.damageDealtByActor[d.attackerId] =
        (summary.damageDealtByActor[d.attackerId] ?? 0) + effectiveAmount;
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
      if (d.target.hp <= 0) {
        d.target.alive = false;
        summary.killsByActor[d.attackerId] = (summary.killsByActor[d.attackerId] ?? 0) + 1;
        events.push({
          type: "death",
          tick,
          actorId: d.target.actorId,
          killerId: d.attackerId,
        });
      }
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

  const teamARemainingHp = allActors.reduce(
    (acc, a) => acc + (a.team === "A" && a.alive ? a.hp : 0),
    0
  );
  const teamBRemainingHp = allActors.reduce(
    (acc, a) => acc + (a.team === "B" && a.alive ? a.hp : 0),
    0
  );
  const teamAHpBp = ratioBp(teamARemainingHp, teamAMaxTotalHp);
  const teamBHpBp = ratioBp(teamBRemainingHp, teamBMaxTotalHp);

  if (!ended) {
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
