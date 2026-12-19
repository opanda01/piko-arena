import type {
  AbilityTrigger,
  BalanceConfig,
  BoardLayout,
  EffectType,
  TargetRule,
  UnitDef,
  UnitRole,
} from "./types.js";

const VALID_ROLES = new Set<UnitRole>(["Tank", "Menzilli", "Buyucu", "Destek", "Suikastci"]);
const VALID_LAYOUTS = new Set<BoardLayout>(["1x4", "2x2"]);
const VALID_TRIGGERS = new Set<AbilityTrigger>([
  "savas_basi",
  "her_n_vurus",
  "oldugunde",
  "can_esik_alti",
  "her_n_tick",
]);
const VALID_TARGETS = new Set<TargetRule>([
  "kendi",
  "en_yakin_dusman",
  "en_dusuk_can_dost",
  "en_dusuk_can_dusman",
  "en_arka_dusman",
  "tum_takim",
  "onundeki_dost",
  "alan",
]);
const VALID_EFFECTS = new Set<EffectType>([
  "hasar",
  "kalkan",
  "iyilestir",
  "yavaslat",
  "zehir",
  "saldiri_hizi",
  "zipla",
  "bolun",
]);

function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0;
}

function isNonNegativeInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0;
}

export function validateUnitDef(u: UnitDef, index: number): string[] {
  const errors: string[] = [];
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

export function validateBalanceConfig(cfg: BalanceConfig): string[] {
  const errors: string[] = [];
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
    const seen = new Set<string>();
    cfg.units.forEach((u, idx) => {
      if (seen.has(u.id)) errors.push(`duplicate unit id "${u.id}"`);
      seen.add(u.id);
      errors.push(...validateUnitDef(u, idx));
    });
  }
  return errors;
}

export function assertValidBalanceConfig(cfg: BalanceConfig): void {
  const errors = validateBalanceConfig(cfg);
  if (errors.length > 0) {
    throw new Error(`Invalid BalanceConfig:\n- ${errors.join("\n- ")}`);
  }
}
