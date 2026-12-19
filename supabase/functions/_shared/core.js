// Auto-generated ESM bundle of @piko-arena/core for Deno Edge Functions. Run `pnpm build:edge` to update.

// ../../packages/core/src/util/rng.ts
var DeterministicRng = class {
  state;
  constructor(seed) {
    this.state = seed >>> 0 || 1831565813;
  }
  /** Returns next unsigned 32-bit integer in [0, 0xFFFFFFFF]. */
  nextUint32() {
    this.state = this.state + 1831565813 | 0;
    let t = Math.imul(this.state ^ this.state >>> 15, 1 | this.state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return (t ^ t >>> 14) >>> 0;
  }
  /** Returns deterministic integer in [0, maxExclusive - 1]. */
  nextInt(maxExclusive) {
    if (maxExclusive <= 0) {
      throw new Error(`nextInt requires maxExclusive > 0, got ${maxExclusive}`);
    }
    if (maxExclusive === 1) return 0;
    const limit = Math.floor(4294967296 / maxExclusive) * maxExclusive;
    let r = this.nextUint32();
    while (r >= limit) {
      r = this.nextUint32();
    }
    return r % maxExclusive;
  }
  /** Returns deterministic integer in [minInclusive, maxInclusive]. */
  nextRange(minInclusive, maxInclusive) {
    if (maxInclusive < minInclusive) {
      throw new Error(`Invalid range [${minInclusive}, ${maxInclusive}]`);
    }
    return minInclusive + this.nextInt(maxInclusive - minInclusive + 1);
  }
  /** Picks one deterministic element from a non-empty array. */
  pick(items) {
    if (items.length === 0) {
      throw new Error("Cannot pick from empty array");
    }
    return items[this.nextInt(items.length)];
  }
  /** Derives an independent child seed deterministically. */
  deriveSeed(salt) {
    const mixed = Math.imul(this.nextUint32() ^ salt >>> 0, 2654435761) >>> 0;
    return mixed || 1;
  }
};

// ../../packages/core/src/util/intMath.ts
var BP_BASE = 1e4;
function mulBp(value, bp) {
  return Math.floor(value * bp / BP_BASE);
}
function ratioBp(part, total) {
  if (total <= 0) return 0;
  return Math.floor(part * BP_BASE / total);
}
function clampInt(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return Math.trunc(value);
}
function isqrt(n) {
  if (n <= 0) return 0;
  let x = Math.trunc(n);
  let y = Math.floor((x + 1) / 2);
  while (y < x) {
    x = y;
    y = Math.floor((x + Math.floor(n / x)) / 2);
  }
  return x;
}
function fnv1aHex(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

// ../../packages/core/src/data/validate.ts
var VALID_ROLES = /* @__PURE__ */ new Set(["Tank", "Menzilli", "Buyucu", "Destek", "Suikastci"]);
var VALID_LAYOUTS = /* @__PURE__ */ new Set(["1x4", "2x2"]);
var VALID_TRIGGERS = /* @__PURE__ */ new Set([
  "savas_basi",
  "her_n_vurus",
  "oldugunde",
  "can_esik_alti",
  "her_n_tick"
]);
var VALID_TARGETS = /* @__PURE__ */ new Set([
  "kendi",
  "en_yakin_dusman",
  "en_dusuk_can_dost",
  "en_dusuk_can_dusman",
  "en_arka_dusman",
  "tum_takim",
  "onundeki_dost",
  "alan"
]);
var VALID_EFFECTS = /* @__PURE__ */ new Set([
  "hasar",
  "kalkan",
  "iyilestir",
  "yavaslat",
  "zehir",
  "saldiri_hizi",
  "zipla",
  "bolun"
]);
function isPositiveInt(v) {
  return typeof v === "number" && Number.isInteger(v) && v > 0;
}
function isNonNegativeInt(v) {
  return typeof v === "number" && Number.isInteger(v) && v >= 0;
}
function validateUnitDef(u, index) {
  const errors = [];
  const prefix = `units[${index}] (${u?.id ?? "?"})`;
  if (!u.id || !/^[a-z0-9_]+$/.test(u.id)) {
    errors.push(`${prefix}: id must be lowercase alphanumeric/underscore`);
  }
  if (!u.adAnahtari) {
    errors.push(`${prefix}: adAnahtari is required`);
  }
  if (!VALID_ROLES.has(u.rol)) {
    errors.push(`${prefix}: invalid rol "${String(u.rol)}"`);
  }
  if (!isPositiveInt(u.maliyet)) {
    errors.push(`${prefix}: maliyet must be positive integer`);
  }
  if (!isPositiveInt(u.can)) {
    errors.push(`${prefix}: can must be positive integer`);
  }
  if (!isNonNegativeInt(u.hasar)) {
    errors.push(`${prefix}: hasar must be non-negative integer`);
  }
  if (!isPositiveInt(u.saldiriAraligiTick)) {
    errors.push(`${prefix}: saldiriAraligiTick must be positive integer`);
  }
  if (!isPositiveInt(u.menzil) || u.menzil > 8) {
    errors.push(`${prefix}: menzil must be integer in 1..8`);
  }
  if (!VALID_TARGETS.has(u.hedef)) {
    errors.push(`${prefix}: invalid hedef "${String(u.hedef)}"`);
  }
  if (!u.yetenek) {
    errors.push(`${prefix}: yetenek is required`);
  } else {
    if (!VALID_TRIGGERS.has(u.yetenek.tetik)) {
      errors.push(`${prefix}: invalid yetenek.tetik "${String(u.yetenek.tetik)}"`);
    }
    if (!isNonNegativeInt(u.yetenek.tetikParam)) {
      errors.push(`${prefix}: yetenek.tetikParam must be non-negative integer`);
    }
    if (!VALID_TARGETS.has(u.yetenek.hedef)) {
      errors.push(`${prefix}: invalid yetenek.hedef "${String(u.yetenek.hedef)}"`);
    }
    if (!VALID_EFFECTS.has(u.yetenek.etki)) {
      errors.push(`${prefix}: invalid yetenek.etki "${String(u.yetenek.etki)}"`);
    }
    if (!isNonNegativeInt(u.yetenek.deger)) {
      errors.push(`${prefix}: yetenek.deger must be non-negative integer`);
    }
    if (!isNonNegativeInt(u.yetenek.sureTick)) {
      errors.push(`${prefix}: yetenek.sureTick must be non-negative integer`);
    }
  }
  return errors;
}
function validateBalanceConfig(cfg) {
  const errors = [];
  if (!isPositiveInt(cfg.version)) errors.push("version must be positive integer");
  if (!isPositiveInt(cfg.battle.ticksPerSecond)) errors.push("battle.ticksPerSecond must be positive integer");
  if (!isPositiveInt(cfg.battle.maxTicks)) errors.push("battle.maxTicks must be positive integer");
  if (!isNonNegativeInt(cfg.battle.drawThresholdBp)) errors.push("battle.drawThresholdBp must be non-negative integer");
  if (!VALID_LAYOUTS.has(cfg.board.layout)) errors.push(`invalid board.layout "${String(cfg.board.layout)}"`);
  if (cfg.board.boardSize !== 4) errors.push("board.boardSize must be 4");
  if (!isNonNegativeInt(cfg.board.benchSize)) errors.push("board.benchSize must be non-negative integer");
  if (cfg.merge.copiesFor2Star !== 2 && cfg.merge.copiesFor2Star !== 3) {
    errors.push("merge.copiesFor2Star must be 2 or 3");
  }
  if (cfg.merge.copiesFor3Star !== 2 && cfg.merge.copiesFor3Star !== 3) {
    errors.push("merge.copiesFor3Star must be 2 or 3");
  }
  if (!Array.isArray(cfg.units) || cfg.units.length === 0) {
    errors.push("units must be a non-empty array");
  } else {
    const seen = /* @__PURE__ */ new Set();
    cfg.units.forEach((u, idx) => {
      if (seen.has(u.id)) errors.push(`duplicate unit id "${u.id}"`);
      seen.add(u.id);
      errors.push(...validateUnitDef(u, idx));
    });
  }
  return errors;
}
function assertValidBalanceConfig(cfg) {
  const errors = validateBalanceConfig(cfg);
  if (errors.length > 0) {
    throw new Error(`Invalid BalanceConfig:
- ${errors.join("\n- ")}`);
  }
}

// ../../packages/core/src/board/topology.ts
var ARENA_WIDTH = 1e3;
var ARENA_HEIGHT = 1e3;
var MELEE_RANGE_UNITS = 155;
var SPLASH_RADIUS_UNITS = 290;
var MOVE_SPEED_PER_TICK = 14;
var TOPOLOGY_1X4 = {
  layout: "1x4",
  rows: 4,
  cols: 1,
  slots: [
    { slot: 0, row: 0, col: 0 },
    { slot: 1, row: 1, col: 0 },
    { slot: 2, row: 2, col: 0 },
    { slot: 3, row: 3, col: 0 }
  ],
  columns: [[0, 1, 2, 3]]
};
var TOPOLOGY_2X2 = {
  layout: "2x2",
  rows: 2,
  cols: 2,
  slots: [
    { slot: 0, row: 0, col: 0 },
    { slot: 1, row: 0, col: 1 },
    { slot: 2, row: 1, col: 0 },
    { slot: 3, row: 1, col: 1 }
  ],
  columns: [
    [0, 2],
    [1, 3]
  ]
};
var STAGGERED_TEAM_A = [
  { x: 330, y: 635 },
  // Slot 0: Front-Left (ÖN)
  { x: 700, y: 665 },
  // Slot 1: Front-Right (ÖN, slightly staggered)
  { x: 245, y: 845 },
  // Slot 2: Back-Left (ARKA)
  { x: 755, y: 815 }
  // Slot 3: Back-Right (ARKA, slightly staggered)
];
var STAGGERED_TEAM_B = [
  { x: 670, y: 365 },
  // Slot 0: Front
  { x: 300, y: 335 },
  // Slot 1: Front
  { x: 755, y: 155 },
  // Slot 2: Back
  { x: 245, y: 185 }
  // Slot 3: Back
];
function getInitialArenaPoint(team, slot) {
  const list = team === "A" ? STAGGERED_TEAM_A : STAGGERED_TEAM_B;
  const pt = list[slot];
  if (!pt) return { x: 500, y: team === "A" ? 720 : 280 };
  return { x: pt.x, y: pt.y };
}
function getTopology(layout) {
  return layout === "1x4" ? TOPOLOGY_1X4 : TOPOLOGY_2X2;
}
function getSlotCoord(layout, slot) {
  const topo = getTopology(layout);
  const coord = topo.slots[slot];
  if (!coord) {
    throw new Error(`Invalid slot ${slot} for layout ${layout}`);
  }
  return coord;
}
function pointDistance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return isqrt(dx * dx + dy * dy);
}
function getReachUnits(menzil) {
  if (menzil <= 1) return MELEE_RANGE_UNITS;
  if (menzil === 2) return 450;
  return 1500;
}
function computeDistance(attacker, defender, attackerTeamMaxRow, defenderTeamMaxRow) {
  if (!attacker.isFlanking && !defender.isFlanking) {
    return attacker.row + defender.row + 1;
  }
  if (attacker.isFlanking && !defender.isFlanking) {
    return Math.max(0, defenderTeamMaxRow - defender.row) + 1;
  }
  if (!attacker.isFlanking && defender.isFlanking) {
    return Math.max(0, attackerTeamMaxRow - attacker.row) + 1;
  }
  return 1;
}
function getAdjacentSlots(layout, slot) {
  const topo = getTopology(layout);
  const c = getSlotCoord(layout, slot);
  const result = [];
  for (const other of topo.slots) {
    if (other.slot === slot) continue;
    const manhattan = Math.abs(other.row - c.row) + Math.abs(other.col - c.col);
    if (manhattan === 1) {
      result.push(other.slot);
    }
  }
  return result;
}

// ../../packages/core/src/sim/synergy.ts
function computeActiveSynergies(lineup, cfg) {
  const unitMap = /* @__PURE__ */ new Map();
  for (const u of cfg.units) {
    unitMap.set(u.id, u);
  }
  const uniqueByRole = /* @__PURE__ */ new Map();
  for (const slot of lineup.slots) {
    if (!slot) continue;
    const def = unitMap.get(slot.unitId);
    if (!def) continue;
    let set = uniqueByRole.get(def.rol);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      uniqueByRole.set(def.rol, set);
    }
    set.add(def.id);
  }
  const results = [];
  for (const syn of cfg.synergies) {
    const count = uniqueByRole.get(syn.role)?.size ?? 0;
    if (count === 0) continue;
    let activeTier = 0;
    let value = 0;
    let nextThreshold = syn.tiers[0]?.count ?? 2;
    for (let i = 0; i < syn.tiers.length; i++) {
      const tier = syn.tiers[i];
      if (count >= tier.count) {
        activeTier = i + 1;
        value = tier.value;
        nextThreshold = syn.tiers[i + 1]?.count ?? tier.count;
      }
    }
    results.push({
      role: syn.role,
      nameKey: syn.nameKey,
      descKey: syn.descKey,
      uniqueCount: count,
      activeTier,
      value,
      nextThreshold
    });
  }
  results.sort((a, b) => {
    if (b.activeTier !== a.activeTier) return b.activeTier - a.activeTier;
    return b.uniqueCount - a.uniqueCount;
  });
  return results;
}
function getSynergyBonusMap(lineup, cfg) {
  const map = /* @__PURE__ */ new Map();
  for (const s of computeActiveSynergies(lineup, cfg)) {
    if (s.activeTier > 0) {
      map.set(s.role, s.value);
    }
  }
  return map;
}
function getDefaultSynergies() {
  return [
    {
      role: "Tank",
      nameKey: "role.Tank",
      descKey: "synergy.Tank",
      tiers: [
        { count: 2, value: 30 },
        { count: 3, value: 70 }
      ]
    },
    {
      role: "Menzilli",
      nameKey: "role.Menzilli",
      descKey: "synergy.Menzilli",
      tiers: [
        { count: 2, value: 1500 },
        { count: 3, value: 3200 }
      ]
    },
    {
      role: "Buyucu",
      nameKey: "role.Buyucu",
      descKey: "synergy.Buyucu",
      tiers: [
        { count: 2, value: 2e3 },
        { count: 3, value: 4500 }
      ]
    },
    {
      role: "Destek",
      nameKey: "role.Destek",
      descKey: "synergy.Destek",
      tiers: [
        { count: 2, value: 2e3 },
        { count: 3, value: 4500 }
      ]
    },
    {
      role: "Suikastci",
      nameKey: "role.Suikastci",
      descKey: "synergy.Suikastci",
      tiers: [{ count: 2, value: 1800 }]
    }
  ];
}

// ../../packages/core/src/sim/targeting.ts
function getActorDistanceUnits(a, b) {
  return pointDistance(a, b);
}
function selectTargets(actor, rule, allActors, _layout, enforceRange) {
  const allies = allActors.filter((a) => a.alive && a.team === actor.team);
  const enemies = allActors.filter((a) => a.alive && a.team !== actor.team);
  if (rule === "kendi") {
    return actor.alive ? [actor] : [];
  }
  if (rule === "tum_takim") {
    return [...allies].sort((a, b) => a.slot - b.slot);
  }
  if (rule === "en_dusuk_can_dost") {
    if (allies.length === 0) return [];
    const sorted = [...allies].sort((a, b) => {
      const ratioA = Math.floor(a.hp * 1e4 / a.maxHp);
      const ratioB = Math.floor(b.hp * 1e4 / b.maxHp);
      if (ratioA !== ratioB) return ratioA - ratioB;
      if (a.hp !== b.hp) return a.hp - b.hp;
      return a.slot - b.slot;
    });
    return [sorted[0]];
  }
  if (rule === "onundeki_dost") {
    const others = allies.filter((a) => a.actorId !== actor.actorId);
    if (others.length === 0) return [];
    const ahead = others.filter((a) => actor.team === "A" ? a.y < actor.y : a.y > actor.y);
    const pool = ahead.length > 0 ? ahead : others;
    const sorted = [...pool].sort((a, b) => {
      const dA = pointDistance(actor, a);
      const dB = pointDistance(actor, b);
      if (dA !== dB) return dA - dB;
      return a.slot - b.slot;
    });
    return [sorted[0]];
  }
  if (enemies.length === 0) return [];
  const reach = getReachUnits(actor.unitDef.menzil);
  const candidates = enforceRange ? enemies.filter((e) => pointDistance(actor, e) <= reach) : enemies;
  if (candidates.length === 0) return [];
  if (rule === "en_yakin_dusman") {
    const isRanged = actor.unitDef.menzil > 1;
    const sorted = [...candidates].sort((a, b) => {
      if (isRanged) {
        const dyA = Math.abs(actor.y - a.y);
        const dyB = Math.abs(actor.y - b.y);
        if (Math.abs(dyA - dyB) > 90) {
          return dyA - dyB;
        }
      }
      const dA = pointDistance(actor, a);
      const dB = pointDistance(actor, b);
      if (dA !== dB) return dA - dB;
      return a.slot - b.slot;
    });
    return [sorted[0]];
  }
  if (rule === "en_dusuk_can_dusman") {
    const sorted = [...candidates].sort((a, b) => {
      if (a.hp !== b.hp) return a.hp - b.hp;
      return a.slot - b.slot;
    });
    return [sorted[0]];
  }
  if (rule === "en_arka_dusman") {
    const sorted = [...candidates].sort((a, b) => {
      const depthDiff = actor.team === "A" ? a.y - b.y : b.y - a.y;
      if (depthDiff !== 0) return depthDiff;
      return b.slot - a.slot;
    });
    return [sorted[0]];
  }
  if (rule === "alan") {
    const primaryList = selectTargets(actor, "en_yakin_dusman", allActors, _layout, enforceRange);
    const primary = primaryList[0];
    if (!primary) return [];
    const result = [primary];
    const nearby = enemies.filter(
      (e) => e.actorId !== primary.actorId && pointDistance(primary, e) <= SPLASH_RADIUS_UNITS
    ).sort((a, b) => pointDistance(primary, a) - pointDistance(primary, b)).slice(0, 2);
    result.push(...nearby);
    return result;
  }
  return [];
}

// ../../packages/core/src/sim/battleSimulator.ts
function getStarMult(cfg, star) {
  return cfg.merge.starMultBp[star - 1] ?? BP_BASE;
}
function computeEffectiveAttackInterval(actor) {
  let interval = actor.unitDef.saldiriAraligiTick;
  if (actor.slowTicks > 0 && actor.slowBp > 0) {
    interval = Math.floor(interval * (BP_BASE + actor.slowBp) / BP_BASE);
  }
  const totalHasteBp = actor.synergyHasteBp + (actor.hasteTicks > 0 ? actor.hasteBp : 0);
  if (totalHasteBp > 0) {
    interval = Math.max(4, Math.floor(interval * BP_BASE / (BP_BASE + totalHasteBp)));
  }
  return Math.max(4, interval);
}
function createActors(lineup, team, unitMap, synergyBonuses, cfg) {
  const actors = [];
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
    let abilityValue = def.yetenek.etki === "hasar" || def.yetenek.etki === "kalkan" || def.yetenek.etki === "iyilestir" || def.yetenek.etki === "zehir" ? mulBp(def.yetenek.deger, mult) : def.yetenek.deger;
    if (def.rol === "Buyucu" && (def.yetenek.etki === "hasar" || def.yetenek.etki === "zehir" || def.yetenek.etki === "yavaslat")) {
      const mageBp = synergyBonuses.get("Buyucu") ?? 0;
      if (mageBp > 0) abilityValue = mulBp(abilityValue, BP_BASE + mageBp);
    }
    const synergyHasteBp = def.rol === "Menzilli" ? synergyBonuses.get("Menzilli") ?? 0 : 0;
    const synergySupportBp = def.rol === "Destek" ? synergyBonuses.get("Destek") ?? 0 : 0;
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
      lastDamagedBy: null
    });
  }
  return actors;
}
function createSplitSummons(source, count, summonCounter, tick, allActors, summary, events) {
  const miniHp = Math.max(15, mulBp(source.maxHp, 3600));
  const miniDamage = Math.max(4, mulBp(source.damage, 4500));
  const miniDef = {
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
      sureTick: 0
    }
  };
  for (let i = 0; i < count; i++) {
    summonCounter.value += 1;
    const summonId = `${source.team}_s${summonCounter.value}_${source.unitDef.id}`;
    const offsetX = i % 2 === 0 ? -55 : 55;
    const sx = clampInt(source.x + offsetX, 90, ARENA_WIDTH - 90);
    const sy = clampInt(source.y, 120, ARENA_HEIGHT - 120);
    const summonActor = {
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
      lastDamagedBy: null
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
        damage: miniDamage
      }
    });
  }
}
function triggerAbility(actor, allActors, cfg, tick, events, pendingDamages, pendingHeals, pendingShields, summonCounter, summary) {
  const ab = actor.unitDef.yetenek;
  if (ab.etki === "bolun") {
    const count = Math.max(1, Math.min(3, ab.deger));
    events.push({
      type: "ability",
      tick,
      casterId: actor.actorId,
      effect: "bolun",
      targetIds: [actor.actorId],
      value: count
    });
    createSplitSummons(actor, count, summonCounter, tick, allActors, summary, events);
    return;
  }
  if (ab.etki === "zipla") {
    const targets2 = selectTargets(actor, ab.hedef, allActors, cfg.board.layout, false);
    const backTarget = targets2[0];
    if (!backTarget) return;
    const behindOffsetY = actor.team === "A" ? -75 : 75;
    const toX = clampInt(backTarget.x, 110, ARENA_WIDTH - 110);
    const toY = clampInt(backTarget.y + behindOffsetY, 95, ARENA_HEIGHT - 95);
    actor.x = toX;
    actor.y = toY;
    actor.isFlanking = true;
    events.push({
      type: "ability",
      tick,
      casterId: actor.actorId,
      effect: "zipla",
      targetIds: [backTarget.actorId],
      value: 0
    });
    events.push({
      type: "jump",
      tick,
      actorId: actor.actorId,
      targetEnemyTeam: actor.team === "A" ? "B" : "A",
      toX,
      toY
    });
    return;
  }
  if (ab.deger === 0) return;
  const enforceRange = ab.etki === "hasar" && ab.hedef === "alan" && ab.tetik === "her_n_vurus";
  const targets = selectTargets(actor, ab.hedef, allActors, cfg.board.layout, enforceRange);
  if (targets.length === 0) return;
  const supportMultBp = BP_BASE + actor.synergySupportBp;
  const effectiveAbilityVal = (ab.etki === "iyilestir" || ab.etki === "kalkan") && actor.synergySupportBp > 0 ? mulBp(actor.abilityValue, supportMultBp) : actor.abilityValue;
  events.push({
    type: "ability",
    tick,
    casterId: actor.actorId,
    effect: ab.etki,
    targetIds: targets.map((t) => t.actorId),
    value: effectiveAbilityVal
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
          kind: "ability"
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
          durationTicks: ab.sureTick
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
          durationTicks: ab.sureTick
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
          durationTicks: ab.sureTick
        });
        break;
    }
  }
}
function stepActorToward(actor, target, tick, events) {
  const dist = pointDistance(actor, target);
  const reach = getReachUnits(actor.unitDef.menzil);
  if (dist <= reach || dist === 0) return;
  const step = Math.min(MOVE_SPEED_PER_TICK, dist - reach + 4);
  const dx = target.x - actor.x;
  const dy = target.y - actor.y;
  const moveX = Math.trunc(dx * step / dist);
  const moveY = Math.trunc(dy * step / dist);
  const nextX = clampInt(actor.x + moveX, 80, ARENA_WIDTH - 80);
  const nextY = clampInt(actor.y + moveY, 95, ARENA_HEIGHT - 95);
  if (nextX !== actor.x || nextY !== actor.y) {
    actor.x = nextX;
    actor.y = nextY;
    if (tick % 2 === 1 || pointDistance(actor, target) <= reach) {
      events.push({
        type: "move",
        tick,
        actorId: actor.actorId,
        toX: nextX,
        toY: nextY
      });
    }
  }
}
function simulateBattle(lineupA, lineupB, seed, cfg) {
  const _rng = new DeterministicRng(seed);
  void _rng;
  const unitMap = /* @__PURE__ */ new Map();
  for (const u of cfg.units) {
    unitMap.set(u.id, u);
  }
  const synA = getSynergyBonusMap(lineupA, cfg);
  const synB = getSynergyBonusMap(lineupB, cfg);
  const actorsA = createActors(lineupA, "A", unitMap, synA, cfg);
  const actorsB = createActors(lineupB, "B", unitMap, synB, cfg);
  const allActors = [...actorsA, ...actorsB];
  const summonCounter = { value: 0 };
  const summary = {
    damageDealtByActor: {},
    healingDoneByActor: {},
    shieldGainedByActor: {},
    killsByActor: {}
  };
  for (const a of allActors) {
    summary.damageDealtByActor[a.actorId] = 0;
    summary.healingDoneByActor[a.actorId] = 0;
    summary.shieldGainedByActor[a.actorId] = 0;
    summary.killsByActor[a.actorId] = 0;
  }
  const initialSnapshots = allActors.map((a) => ({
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
    damage: a.damage
  }));
  const events = [
    {
      type: "battle_start",
      tick: 0,
      seed,
      layout: cfg.board.layout,
      actors: initialSnapshots
    }
  ];
  {
    const startDamages = [];
    const startHeals = [];
    const startShields = [];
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
      summary.shieldGainedByActor[s.actor.actorId] = (summary.shieldGainedByActor[s.actor.actorId] ?? 0) + s.amount;
      events.push({
        type: "shield",
        tick: 0,
        actorId: s.actor.actorId,
        amount: s.amount,
        shieldAfter: s.actor.shield
      });
    }
  }
  const teamAMaxTotalHp = actorsA.reduce((acc, a) => acc + a.maxHp, 0);
  const teamBMaxTotalHp = actorsB.reduce((acc, a) => acc + a.maxHp, 0);
  let finalTick = 0;
  let winner = "berabere";
  let reason = "timeout_draw";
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
  for (let tick = 1; tick <= cfg.battle.maxTicks && !ended; tick++) {
    finalTick = tick;
    const pendingDamages = [];
    const pendingHeals = [];
    const pendingShields = [];
    const orderedActors = [...allActors].filter((a) => a.alive).sort((a, b) => {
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
            kind: "poison"
          });
        }
      }
      actor.tickCounter += 1;
      if (actor.unitDef.yetenek.tetik === "her_n_tick" && actor.unitDef.yetenek.tetikParam > 0 && actor.tickCounter % actor.unitDef.yetenek.tetikParam === 0) {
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
          stepActorToward(actor, nearestAny, tick, events);
        }
      } else if (actor.attackCooldown === 0 && actor.damage > 0) {
        pendingDamages.push({
          attackerId: actor.actorId,
          target,
          amount: actor.damage,
          kind: "attack"
        });
        actor.hitCount += 1;
        actor.attackCooldown = computeEffectiveAttackInterval(actor);
        if (actor.unitDef.yetenek.tetik === "her_n_vurus" && actor.unitDef.yetenek.tetikParam > 0 && actor.hitCount % actor.unitDef.yetenek.tetikParam === 0) {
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
      summary.shieldGainedByActor[s.actor.actorId] = (summary.shieldGainedByActor[s.actor.actorId] ?? 0) + s.amount;
      events.push({
        type: "shield",
        tick,
        actorId: s.actor.actorId,
        amount: s.amount,
        shieldAfter: s.actor.shield
      });
    }
    const isOvertime = tick > Math.floor(cfg.battle.maxTicks * 3 / 4);
    for (const h of pendingHeals) {
      if (!h.target.alive) continue;
      const effectiveHeal = isOvertime ? Math.floor(h.amount / 2) : h.amount;
      const before = h.target.hp;
      h.target.hp = Math.min(h.target.maxHp, h.target.hp + effectiveHeal);
      const actual = h.target.hp - before;
      if (actual > 0) {
        summary.healingDoneByActor[h.sourceId] = (summary.healingDoneByActor[h.sourceId] ?? 0) + actual;
        events.push({
          type: "heal",
          tick,
          sourceId: h.sourceId,
          targetId: h.target.actorId,
          amount: actual,
          hpAfter: h.target.hp
        });
      }
    }
    for (const d of pendingDamages) {
      if (!d.target.alive) continue;
      const effectiveAmount = isOvertime ? Math.floor(d.amount * 3 / 2) : d.amount;
      const shieldAbsorbed = Math.min(d.target.shield, effectiveAmount);
      d.target.shield -= shieldAbsorbed;
      const hpDamage = effectiveAmount - shieldAbsorbed;
      d.target.hp = Math.max(0, d.target.hp - hpDamage);
      if (d.attackerId !== "poison") {
        d.target.lastDamagedBy = d.attackerId;
        summary.damageDealtByActor[d.attackerId] = (summary.damageDealtByActor[d.attackerId] ?? 0) + effectiveAmount;
      }
      if (d.kind === "poison") {
        events.push({
          type: "poison_tick",
          tick,
          targetId: d.target.actorId,
          damage: effectiveAmount,
          targetHpAfter: d.target.hp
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
          targetShieldAfter: d.target.shield
        });
      }
    }
    const reactiveDamages = [];
    const reactiveHeals = [];
    const reactiveShields = [];
    for (const actor of orderedActors) {
      if (actor.alive && !actor.thresholdTriggered && actor.unitDef.yetenek.tetik === "can_esik_alti") {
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
          summary.killsByActor[actor.lastDamagedBy] = (summary.killsByActor[actor.lastDamagedBy] ?? 0) + 1;
        }
        events.push({
          type: "death",
          tick,
          actorId: actor.actorId,
          killerId: actor.lastDamagedBy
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
      const effectiveAmount = isOvertime ? Math.floor(d.amount * 3 / 2) : d.amount;
      const shieldAbsorbed = Math.min(d.target.shield, effectiveAmount);
      d.target.shield -= shieldAbsorbed;
      const hpDamage = effectiveAmount - shieldAbsorbed;
      d.target.hp = Math.max(0, d.target.hp - hpDamage);
      summary.damageDealtByActor[d.attackerId] = (summary.damageDealtByActor[d.attackerId] ?? 0) + effectiveAmount;
      events.push({
        type: "attack",
        tick,
        attackerId: d.attackerId,
        targetId: d.target.actorId,
        rawDamage: effectiveAmount,
        shieldAbsorbed,
        hpDamage,
        targetHpAfter: d.target.hp,
        targetShieldAfter: d.target.shield
      });
      if (d.target.hp <= 0) {
        d.target.alive = false;
        summary.killsByActor[d.attackerId] = (summary.killsByActor[d.attackerId] ?? 0) + 1;
        events.push({
          type: "death",
          tick,
          actorId: d.target.actorId,
          killerId: d.attackerId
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
    teamBHpBp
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
    hash
  };
}

// ../../packages/core/src/run/merge.ts
function getCopiesNeededForStar(mergeCfg, currentStar) {
  if (currentStar === 1) return mergeCfg.copiesFor2Star;
  if (currentStar === 2) return mergeCfg.copiesFor3Star;
  return Infinity;
}
function resolveAutoMerges(board, bench, cfg) {
  const maxStar = cfg.merge.maxStar;
  const mergesPerformed = [];
  let didMerge = true;
  while (didMerge) {
    didMerge = false;
    const buckets = /* @__PURE__ */ new Map();
    for (let i = 0; i < board.length; i++) {
      const u = board[i];
      if (!u || u.star >= maxStar) continue;
      const key = `${u.unitId}:${u.star}`;
      const list = buckets.get(key) ?? [];
      list.push({ zone: "board", index: i });
      buckets.set(key, list);
    }
    for (let i = 0; i < bench.length; i++) {
      const u = bench[i];
      if (!u || u.star >= maxStar) continue;
      const key = `${u.unitId}:${u.star}`;
      const list = buckets.get(key) ?? [];
      list.push({ zone: "bench", index: i });
      buckets.set(key, list);
    }
    for (const [key, locs] of buckets.entries()) {
      const [unitId, starStr] = key.split(":");
      const currentStar = Number(starStr);
      const needed = getCopiesNeededForStar(cfg.merge, currentStar);
      if (locs.length >= needed) {
        const nextStar = currentStar + 1;
        const keep = locs[0];
        if (keep.zone === "board") {
          board[keep.index] = { unitId, star: nextStar };
        } else {
          bench[keep.index] = { unitId, star: nextStar };
        }
        for (let k = 1; k < needed; k++) {
          const remove = locs[k];
          if (remove.zone === "board") {
            board[remove.index] = null;
          } else {
            bench[remove.index] = null;
          }
        }
        mergesPerformed.push({ unitId, newStar: nextStar });
        didMerge = true;
        break;
      }
    }
  }
  return {
    merged: mergesPerformed.length > 0,
    mergesPerformed
  };
}

// ../../packages/core/src/run/economy.ts
function getUnlockedUnitPool(cfg, unlockedUnitIds) {
  if (!unlockedUnitIds || unlockedUnitIds.length === 0) {
    return cfg.units;
  }
  const set = new Set(unlockedUnitIds);
  const pool = cfg.units.filter((u) => set.has(u.id));
  return pool.length > 0 ? pool : cfg.units;
}
function rollShop(cfg, rng, round, unlockedUnitIds) {
  const pool = getUnlockedUnitPool(cfg, unlockedUnitIds);
  const offers = [];
  for (let i = 0; i < cfg.economy.shopSize; i++) {
    let candidates = pool;
    if (cfg.economy.tiers.enabled && cfg.economy.tiers.roundTierWeightsBp) {
      const weights = cfg.economy.tiers.roundTierWeightsBp[String(round)] ?? cfg.economy.tiers.roundTierWeightsBp["default"];
      if (weights && weights.length > 0) {
        const total = weights.reduce((a, b) => a + b, 0);
        if (total > 0) {
          let roll = rng.nextInt(total);
          let chosenTier = 1;
          for (let t = 0; t < weights.length; t++) {
            const w = weights[t] ?? 0;
            if (roll < w) {
              chosenTier = t + 1;
              break;
            }
            roll -= w;
          }
          const byTier = pool.filter((u) => u.tier === chosenTier);
          if (byTier.length > 0) candidates = byTier;
        }
      }
    }
    const picked = rng.pick(candidates);
    offers.push({
      unitId: picked.id,
      cost: picked.maliyet,
      purchased: false
    });
  }
  return offers;
}
function canMergeWithIncoming(unitId, board, bench, cfg) {
  let count = 0;
  for (const u of board) {
    if (u && u.unitId === unitId && u.star === 1) count++;
  }
  for (const u of bench) {
    if (u && u.unitId === unitId && u.star === 1) count++;
  }
  return count + 1 >= cfg.merge.copiesFor2Star;
}
function buyShopOffer(state, offerIndex, cfg, preferredTarget) {
  const offer = state.shop[offerIndex];
  if (!offer) return { ok: false, reason: "invalid_offer", merges: [] };
  if (offer.purchased) return { ok: false, reason: "already_purchased", merges: [] };
  if (state.gold < offer.cost) return { ok: false, reason: "insufficient_gold", merges: [] };
  let dest = null;
  if (preferredTarget) {
    const arr = preferredTarget.zone === "board" ? state.board : state.bench;
    if (preferredTarget.index >= 0 && preferredTarget.index < arr.length && arr[preferredTarget.index] === null) {
      dest = preferredTarget;
    }
  }
  if (!dest) {
    const emptyBoard = state.board.findIndex((s) => s === null);
    if (emptyBoard !== -1) {
      dest = { zone: "board", index: emptyBoard };
    } else {
      const emptyBench = state.bench.findIndex((s) => s === null);
      if (emptyBench !== -1) {
        dest = { zone: "bench", index: emptyBench };
      }
    }
  }
  if (!dest) {
    if (!canMergeWithIncoming(offer.unitId, state.board, state.bench, cfg)) {
      return { ok: false, reason: "no_space", merges: [] };
    }
    state.gold -= offer.cost;
    offer.purchased = true;
    state.bench.push({ unitId: offer.unitId, star: 1 });
    const mergeRes2 = resolveAutoMerges(state.board, state.bench, cfg);
    state.bench.pop();
    return { ok: true, merges: mergeRes2.mergesPerformed };
  }
  state.gold -= offer.cost;
  offer.purchased = true;
  if (dest.zone === "board") {
    state.board[dest.index] = { unitId: offer.unitId, star: 1 };
  } else {
    state.bench[dest.index] = { unitId: offer.unitId, star: 1 };
  }
  const mergeRes = resolveAutoMerges(state.board, state.bench, cfg);
  return { ok: true, merges: mergeRes.mergesPerformed };
}
function moveOrSwapUnit(board, bench, from, to) {
  const fromArr = from.zone === "board" ? board : bench;
  const toArr = to.zone === "board" ? board : bench;
  if (from.index < 0 || from.index >= fromArr.length || to.index < 0 || to.index >= toArr.length) {
    return false;
  }
  const unitA = fromArr[from.index] ?? null;
  if (!unitA) return false;
  const unitB = toArr[to.index] ?? null;
  toArr[to.index] = unitA;
  fromArr[from.index] = unitB;
  return true;
}
function sellUnit(state, target, cfg) {
  const arr = target.zone === "board" ? state.board : state.bench;
  if (target.index < 0 || target.index >= arr.length) return false;
  const unit = arr[target.index];
  if (!unit) return false;
  arr[target.index] = null;
  state.gold += cfg.economy.sellRefund * unit.star;
  return true;
}

// ../../packages/core/src/run/runState.ts
function getLeagueForTrophies(trophies, leagues) {
  let current = leagues[0];
  for (const l of leagues) {
    if (trophies >= l.minTrophies) {
      current = l;
    }
  }
  return current;
}
function applyTrophyDeltaWithFloor(currentTrophies, delta, leagues) {
  const previousLeague = getLeagueForTrophies(currentTrophies, leagues);
  const floor = previousLeague.minTrophies;
  const newTrophies = Math.max(floor, currentTrophies + delta);
  const newLeague = getLeagueForTrophies(newTrophies, leagues);
  return {
    newTrophies,
    previousLeague,
    newLeague,
    promoted: newLeague.minTrophies > previousLeague.minTrophies
  };
}
function getTrophyDeltaForRun(wins, cfg) {
  const table = cfg.run.trophyDeltaByWins;
  const idx = Math.max(0, Math.min(table.length - 1, wins));
  return table[idx] ?? 0;
}
function createRunState(cfg, seed, unlockedUnits) {
  const rng = new DeterministicRng(seed);
  const units = unlockedUnits && unlockedUnits.length > 0 ? [...unlockedUnits] : cfg.units.map((u) => u.id);
  const shop = rollShop(cfg, rng, 1, units);
  return {
    seed,
    round: 1,
    lives: cfg.run.startingLives,
    wins: 0,
    losses: 0,
    gold: cfg.economy.incomePerRound,
    status: "shop",
    outcome: "ongoing",
    board: Array.from({ length: cfg.board.boardSize }, () => null),
    bench: Array.from({ length: cfg.board.benchSize }, () => null),
    shop,
    unlockedUnits: units,
    history: [],
    rollCounter: 1
  };
}
function rerollRunShop(state, cfg) {
  if (state.status !== "shop") return false;
  if (state.gold < cfg.economy.rerollCost) return false;
  state.gold -= cfg.economy.rerollCost;
  state.rollCounter += 1;
  const rng = new DeterministicRng((state.seed ^ state.rollCounter * 2654435761) >>> 0);
  state.shop = rollShop(cfg, rng, state.round, state.unlockedUnits);
  return true;
}
function buyFromRunShop(state, offerIndex, cfg, preferredTarget) {
  if (state.status !== "shop") {
    return { ok: false, reason: "invalid_offer", merges: [] };
  }
  return buyShopOffer(state, offerIndex, cfg, preferredTarget);
}
function moveRunUnit(state, from, to) {
  if (state.status !== "shop") return false;
  return moveOrSwapUnit(state.board, state.bench, from, to);
}
function sellRunUnit(state, target, cfg) {
  if (state.status !== "shop") return false;
  return sellUnit(state, target, cfg);
}
function hasAnyBoardUnit(state) {
  return state.board.some((s) => s !== null);
}
function selectOpponentLineup(bots, round, playerTrophies, seed) {
  const rng = new DeterministicRng((seed ^ round * 2246822507) >>> 0);
  const sameRound = bots.filter((b) => b.round === round);
  let pool = sameRound;
  if (pool.length === 0) {
    let bestDiff = Infinity;
    for (const b of bots) {
      const diff = Math.abs(b.round - round);
      if (diff < bestDiff) bestDiff = diff;
    }
    pool = bots.filter((b) => Math.abs(b.round - round) === bestDiff);
  }
  const nearTrophy = pool.filter((b) => Math.abs(b.trophies - playerTrophies) <= 150);
  if (nearTrophy.length > 0) {
    return rng.pick(nearTrophy);
  }
  return rng.pick(pool);
}
function resolveRunRound(state, opponent, cfg) {
  if (state.status !== "shop") {
    throw new Error("Run is already finished");
  }
  const battleSeed = (state.seed ^ Math.imul(state.round, 668265261)) >>> 0;
  const playerLineup = {
    slots: state.board.map((u) => u ? { ...u } : null)
  };
  const result = simulateBattle(playerLineup, opponent, battleSeed, cfg);
  state.history.push({
    round: state.round,
    opponentName: opponent.nickname ?? "Rakip",
    playerSlots: playerLineup.slots,
    opponentSlots: opponent.slots.map((u) => u ? { ...u } : null),
    winner: result.winner,
    ticks: result.ticks,
    hash: result.hash
  });
  if (result.winner === "A") {
    state.wins += 1;
  } else if (result.winner === "B") {
    state.losses += 1;
    state.lives = Math.max(0, state.lives - 1);
  }
  if (state.wins >= cfg.run.targetWins) {
    state.status = "finished";
    state.outcome = "victory";
  } else if (state.lives <= 0 || state.history.length >= 15) {
    state.status = "finished";
    state.outcome = state.wins >= cfg.run.targetWins ? "victory" : "defeat";
  } else {
    state.round += 1;
    state.gold = cfg.economy.incomePerRound;
    state.rollCounter += 1;
    const rng = new DeterministicRng((state.seed ^ state.rollCounter * 2654435761) >>> 0);
    state.shop = rollShop(cfg, rng, state.round, state.unlockedUnits);
  }
  return result;
}

// ../../packages/core/src/meta/nickname.ts
var ADJECTIVES_TR = [
  "Cesur",
  "Minik",
  "Hizli",
  "Sakin",
  "Parlak",
  "Neseli",
  "Ucan",
  "Zeki",
  "Yildiz",
  "Bulut",
  "Kivilcim",
  "Mavi",
  "Altin",
  "Ruzgar",
  "Firtina",
  "Gunes",
  "Sihirli",
  "Kozmik"
];
var ANIMALS_TR = [
  "Tilki",
  "Ejder",
  "Penguen",
  "Baykus",
  "Kirpi",
  "Kedi",
  "Tavsan",
  "Panda",
  "Kurt",
  "Sincap",
  "Sahin",
  "Aslan",
  "Kurbaga",
  "Fok",
  "Ayicik",
  "Kartal"
];
var ADJECTIVES_EN = [
  "Brave",
  "Tiny",
  "Swift",
  "Sunny",
  "Bright",
  "Happy",
  "Flying",
  "Clever",
  "Starry",
  "Cloud",
  "Spark",
  "Azure",
  "Golden",
  "Breezy",
  "Storm",
  "Magic",
  "Cosmic"
];
var ANIMALS_EN = [
  "Fox",
  "Dragon",
  "Penguin",
  "Owl",
  "Hedgehog",
  "Cat",
  "Bunny",
  "Panda",
  "Wolf",
  "Squirrel",
  "Falcon",
  "Lion",
  "Frog",
  "Seal",
  "Bear",
  "Eagle"
];
function generateSafeNickname(seed, locale = "tr") {
  const rng = new DeterministicRng(seed);
  const adjs = locale === "en" ? ADJECTIVES_EN : ADJECTIVES_TR;
  const animals = locale === "en" ? ANIMALS_EN : ANIMALS_TR;
  const adj = rng.pick(adjs);
  const animal = rng.pick(animals);
  const num = rng.nextRange(10, 99);
  return `${adj}${animal}${num}`;
}

// ../../packages/core/src/meta/dailyChallenge.ts
function getDailyChallengeSeed(isoDateYmd) {
  const hex = fnv1aHex(`piko-arena-daily::${isoDateYmd}`);
  return Number.parseInt(hex, 16) >>> 0 || 1;
}

// ../../packages/core/src/meta/cosmetics.ts
var ARENA_THEMES = [
  { id: "meadow", nameKey: "theme.meadow", costCoins: 0, previewColor: 8636487 },
  { id: "autumn", nameKey: "theme.autumn", costCoins: 180, previewColor: 14251782 },
  { id: "frost", nameKey: "theme.frost", costCoins: 360, previewColor: 3718648 }
];
var BATTLE_EMOTES = [
  { id: "wave", emoji: "\u{1F44B}", textKey: "emote.wave" },
  { id: "clap", emoji: "\u{1F44F}", textKey: "emote.clap" },
  { id: "smile", emoji: "\u{1F604}", textKey: "emote.smile" },
  { id: "fire", emoji: "\u{1F525}", textKey: "emote.fire" }
];
function computeChestReward(wins) {
  if (wins >= 7) {
    return { tier: "gold", nameKey: "chest.gold", coins: 160 };
  }
  if (wins >= 4) {
    return { tier: "silver", nameKey: "chest.silver", coins: 85 + (wins - 4) * 15 };
  }
  return { tier: "bronze", nameKey: "chest.bronze", coins: 35 + Math.max(0, wins) * 12 };
}
export {
  ARENA_HEIGHT,
  ARENA_THEMES,
  ARENA_WIDTH,
  BATTLE_EMOTES,
  BP_BASE,
  DeterministicRng,
  MELEE_RANGE_UNITS,
  MOVE_SPEED_PER_TICK,
  SPLASH_RADIUS_UNITS,
  applyTrophyDeltaWithFloor,
  assertValidBalanceConfig,
  buyFromRunShop,
  buyShopOffer,
  clampInt,
  computeActiveSynergies,
  computeChestReward,
  computeDistance,
  createRunState,
  fnv1aHex,
  generateSafeNickname,
  getActorDistanceUnits,
  getAdjacentSlots,
  getCopiesNeededForStar,
  getDailyChallengeSeed,
  getDefaultSynergies,
  getInitialArenaPoint,
  getLeagueForTrophies,
  getReachUnits,
  getSlotCoord,
  getSynergyBonusMap,
  getTopology,
  getTrophyDeltaForRun,
  getUnlockedUnitPool,
  hasAnyBoardUnit,
  isqrt,
  moveOrSwapUnit,
  moveRunUnit,
  mulBp,
  pointDistance,
  ratioBp,
  rerollRunShop,
  resolveAutoMerges,
  resolveRunRound,
  rollShop,
  selectOpponentLineup,
  selectTargets,
  sellRunUnit,
  sellUnit,
  simulateBattle,
  validateBalanceConfig,
  validateUnitDef
};
