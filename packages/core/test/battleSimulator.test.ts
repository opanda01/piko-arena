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
      expect(shieldEvent.amount).toBe(70);
    }
  });

  it("makes Healer heal the lowest-HP ally", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          { unitId: "sifaci", star: 1 },
          null,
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
      expect(firstHeal.sourceId).toBe("A_1_sifaci");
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
          { unitId: "okcu", star: 1 },
          null,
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
      // Backline Archer (slot 1) is attacked instead of frontline Knight (slot 0)
      expect(firstCatAttack.targetId).toBe("B_1_okcu");
    }
  });

  it("makes Fireball splash adjacent enemy on every 3rd hit", () => {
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
      expect(splashAbility.targetIds).toEqual(["B_0_sovalye", "B_1_sovalye"]);
    }
  });

  it("shifts surviving units forward when frontline dies in both 1x4 and 2x2", () => {
    for (const layout of ["1x4", "2x2"] as const) {
      const cfg = loadCfg();
      cfg.board.layout = layout;
      const res = simulateBattle(
        {
          slots: [
            { unitId: "okcu", star: 1 },
            { unitId: "okcu", star: 1 },
            { unitId: "sovalye", star: 1 },
            null,
          ],
        },
        {
          slots: [
            { unitId: "sovalye", star: 2 },
            { unitId: "alev_topu", star: 2 },
            null,
            null,
          ],
        },
        500,
        cfg
      );
      const shifts = res.events.filter((e) => e.type === "shift" && e.tick > 0);
      expect(shifts.length).toBeGreaterThan(0);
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
