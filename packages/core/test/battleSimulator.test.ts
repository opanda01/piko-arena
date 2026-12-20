import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { simulateBattle, type BalanceConfig, type Lineup } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BALANCE_PATH = path.resolve(__dirname, "../../../data/balance.json");

function loadCfg(overrides?: Partial<BalanceConfig>): BalanceConfig {
  const base = JSON.parse(fs.readFileSync(BALANCE_PATH, "utf8")) as BalanceConfig;
  return { ...base, ...overrides };
}

describe("BattleSimulator", () => {
  it("gives Knight a shield at battle start (tick 0)", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      { slots: [{ unitId: "sovalye", star: 1 }, null, null, null] },
      { slots: [{ unitId: "okcu", star: 1 }, null, null, null] },
      100,
      cfg
    );
    const shieldEvent = res.events.find((e) => e.type === "shield" && e.tick === 0);
    expect(shieldEvent).toBeDefined();
    if (shieldEvent && shieldEvent.type === "shield") {
      expect(shieldEvent.actorId).toBe("A_0_sovalye");
      expect(shieldEvent.amount).toBe(55);
    }
  });

  it("makes Healer heal the lowest-HP ally", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          null,
          { unitId: "sifaci", star: 1 },
          null,
        ],
      },
      {
        slots: [
          { unitId: "okcu", star: 1 },
          { unitId: "okcu", star: 1 },
          null,
          null,
        ],
      },
      200,
      cfg
    );
    const healEvents = res.events.filter((e) => e.type === "heal");
    expect(healEvents.length).toBeGreaterThan(0);
    // Knight takes frontline damage so Healer heals Knight
    const firstHeal = healEvents[0];
    if (firstHeal && firstHeal.type === "heal") {
      expect(firstHeal.sourceId).toBe("A_2_sifaci");
      expect(firstHeal.targetId).toBe("A_0_sovalye");
    }
  });

  it("makes Shadow Cat jump to enemy backline and attack rear unit first", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      { slots: [{ unitId: "golge_kedi", star: 1 }, null, null, null] },
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          null,
          { unitId: "okcu", star: 1 },
          null,
        ],
      },
      300,
      cfg
    );
    const jumpEvent = res.events.find((e) => e.type === "jump");
    expect(jumpEvent).toBeDefined();
    const firstCatAttack = res.events.find(
      (e) => e.type === "attack" && e.attackerId === "A_0_golge_kedi"
    );
    expect(firstCatAttack).toBeDefined();
    if (firstCatAttack && firstCatAttack.type === "attack") {
      // Backline Archer (slot 2) is attacked instead of frontline Knight (slot 0)
      expect(firstCatAttack.targetId).toBe("B_2_okcu");
    }
  });

  it("separates multiple Shadow Cat assassins side-by-side when jumping to the same backline target", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          { unitId: "golge_kedi", star: 1 },
          { unitId: "golge_kedi", star: 1 },
          { unitId: "golge_kedi", star: 1 },
          null,
        ],
      },
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          null,
          { unitId: "okcu", star: 1 },
          null,
        ],
      },
      301,
      cfg
    );
    const jumpEvents = res.events.filter((e) => e.type === "jump");
    expect(jumpEvents).toHaveLength(3);

    for (let i = 0; i < jumpEvents.length; i++) {
      for (let j = i + 1; j < jumpEvents.length; j++) {
        const a = jumpEvents[i];
        const b = jumpEvents[j];
        if (a?.type === "jump" && b?.type === "jump") {
          const dist = Math.hypot(a.toX - b.toX, a.toY - b.toY);
          expect(dist).toBeGreaterThanOrEqual(115);
        }
      }
    }

    // First two assassins should be separated horizontally side-by-side (not stacked on same X)
    const j0 = jumpEvents[0];
    const j1 = jumpEvents[1];
    if (j0?.type === "jump" && j1?.type === "jump") {
      expect(Math.abs(j0.toX - j1.toX)).toBeGreaterThanOrEqual(115);
    }

    // Both initial assassins still attack the backline Archer immediately
    const a0Attack = res.events.find(
      (e) => e.type === "attack" && e.attackerId === "A_0_golge_kedi"
    );
    const a1Attack = res.events.find(
      (e) => e.type === "attack" && e.attackerId === "A_1_golge_kedi"
    );
    expect(a0Attack?.type === "attack" && a0Attack.targetId).toBe("B_2_okcu");
    expect(a1Attack?.type === "attack" && a1Attack.targetId).toBe("B_2_okcu");
  });

  it("makes Fireball splash nearby enemies within splash radius on every 3rd hit", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      { slots: [{ unitId: "alev_topu", star: 1 }, null, null, null] },
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          { unitId: "sovalye", star: 1 },
          null,
          null,
        ],
      },
      400,
      cfg
    );
    const splashAbility = res.events.find(
      (e) => e.type === "ability" && e.casterId === "A_0_alev_topu"
    );
    expect(splashAbility).toBeDefined();
    if (splashAbility && splashAbility.type === "ability") {
      expect(splashAbility.targetIds.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("makes melee units walk toward nearest enemy instead of slot-shifting, while ranged shoots from any slot", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          null,
          null,
          { unitId: "okcu", star: 1 },
        ],
      },
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          null,
          { unitId: "alev_topu", star: 1 },
          null,
        ],
      },
      500,
      cfg
    );
    // Melee Knight emits move events walking toward center
    const moves = res.events.filter((e) => e.type === "move" && e.actorId === "A_0_sovalye");
    expect(moves.length).toBeGreaterThan(0);
    // No slot-shifting events
    expect(res.events.some((e) => e.type === "shift")).toBe(false);
    // Backline Archer in slot 3 attacks without waiting or moving
    const archerAttacks = res.events.filter(
      (e) => e.type === "attack" && e.attackerId === "A_3_okcu"
    );
    expect(archerAttacks.length).toBeGreaterThan(0);
  });

  it("ensures backline ranged units target enemy frontline before enemy backline even across diagonals", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          null,
          null,
          null,
          { unitId: "okcu", star: 1 }, // Back-Right (755, 815)
        ],
      },
      {
        slots: [
          null,
          { unitId: "sovalye", star: 1 }, // Front-Left (300, 335)
          { unitId: "okcu", star: 1 }, // Back-Right (755, 155) — raw Euclidean 660 vs 661!
          null,
        ],
      },
      606,
      cfg
    );
    const firstArcherShot = res.events.find(
      (e) => e.type === "attack" && e.attackerId === "A_3_okcu"
    );
    expect(firstArcherShot).toBeDefined();
    if (firstArcherShot && firstArcherShot.type === "attack") {
      expect(firstArcherShot.targetId).toBe("B_1_sovalye");
    }
  });

  it("handles mirror matchups symmetrically as mutual elimination or draw", () => {
    const cfg = loadCfg();
    const mirror: Lineup = {
      slots: [
        { unitId: "sovalye", star: 1 },
        { unitId: "okcu", star: 1 },
        { unitId: "alev_topu", star: 1 },
        { unitId: "sifaci", star: 1 },
      ],
    };
    const res = simulateBattle(mirror, mirror, 777, cfg);
    expect(res.winner).toBe("berabere");
    expect(res.teamAHpBp).toBe(res.teamBHpBp);
  });

  it("is 100% deterministic: identical inputs produce identical event log hash", () => {
    const cfg = loadCfg();
    const a: Lineup = {
      slots: [
        { unitId: "sovalye", star: 2 },
        { unitId: "alev_topu", star: 1 },
        { unitId: "okcu", star: 1 },
        { unitId: "sifaci", star: 1 },
      ],
    };
    const b: Lineup = {
      slots: [
        { unitId: "sovalye", star: 1 },
        { unitId: "golge_kedi", star: 2 },
        { unitId: "okcu", star: 1 },
        { unitId: "sifaci", star: 1 },
      ],
    };
    const run1 = simulateBattle(a, b, 987654, cfg);
    const run2 = simulateBattle(a, b, 987654, cfg);
    expect(run1.hash).toBe(run2.hash);
    expect(run1.events).toEqual(run2.events);
  });
});
