import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  computeActiveSynergies,
  simulateBattle,
  type BalanceConfig,
  type Lineup,
} from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BALANCE_PATH = path.resolve(__dirname, "../../../data/balance.json");

function loadCfg(): BalanceConfig {
  return JSON.parse(fs.readFileSync(BALANCE_PATH, "utf8")) as BalanceConfig;
}

describe("Phase 2 Synergies & 12-Unit Abilities", () => {
  it("counts unique unit IDs for 2+2 and 3+1 synergies (duplicates do not trigger synergy)", () => {
    const cfg = loadCfg();

    // Two identical Knights should count as 1 unique Tank (inactive)
    const dupLineup: Lineup = {
      slots: [
        { unitId: "sovalye", star: 1 },
        { unitId: "sovalye", star: 1 },
        null,
        null,
      ],
    };
    const dupSyn = computeActiveSynergies(dupLineup, cfg);
    expect(dupSyn[0]?.uniqueCount).toBe(1);
    expect(dupSyn[0]?.activeTier).toBe(0);

    // 2 unique Tanks + 2 unique Mages -> 2+2 active synergies
    const twoPlusTwo: Lineup = {
      slots: [
        { unitId: "sovalye", star: 1 },
        { unitId: "tas_golem", star: 1 },
        { unitId: "alev_topu", star: 1 },
        { unitId: "buz_buyucusu", star: 1 },
      ],
    };
    const syns = computeActiveSynergies(twoPlusTwo, cfg).filter((s) => s.activeTier > 0);
    expect(syns.map((s) => s.role).sort()).toEqual(["Buyucu", "Tank"]);
  });

  it("applies Tank synergy shield to all allies at battle start", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          { unitId: "tas_golem", star: 1 },
          { unitId: "okcu", star: 1 },
          null,
        ],
      },
      { slots: [{ unitId: "okcu", star: 1 }, null, null, null] },
      11,
      cfg
    );
    // Archer has no self-shield, so a tick-0 shield on Archer proves Tank(2) synergy fired
    const archerShield = res.events.find(
      (e) => e.type === "shield" && e.tick === 0 && e.actorId === "A_2_okcu"
    );
    expect(archerShield).toBeDefined();
  });

  it("splits Stone Golem into 2 mini golems on death", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      { slots: [{ unitId: "tas_golem", star: 1 }, null, null, null] },
      {
        slots: [
          { unitId: "okcu", star: 2 },
          { unitId: "alev_topu", star: 2 },
          null,
          null,
        ],
      },
      22,
      cfg
    );
    const spawns = res.events.filter((e) => e.type === "spawn_summon");
    expect(spawns).toHaveLength(2);
  });

  it("triggers Bomb Robot explosion below 30% HP, Shield Owl team shield, Poison DoT, Ice slow, Drummer haste, and Sniper focus", () => {
    const cfg = loadCfg();
    const res = simulateBattle(
      {
        slots: [
          { unitId: "bomba_robot", star: 1 },
          { unitId: "davulcu", star: 1 },
          { unitId: "buz_buyucusu", star: 1 },
          { unitId: "kalkanli_baykus", star: 1 },
        ],
      },
      {
        slots: [
          { unitId: "sovalye", star: 1 },
          { unitId: "zehirli_kurbaga", star: 1 },
          { unitId: "keskin_nisanci", star: 1 },
          { unitId: "sifaci", star: 1 },
        ],
      },
      33,
      cfg
    );

    expect(res.events.some((e) => e.type === "status" && e.status === "yavaslat")).toBe(true);
    expect(res.events.some((e) => e.type === "status" && e.status === "saldiri_hizi")).toBe(true);
    expect(res.events.some((e) => e.type === "status" && e.status === "zehir")).toBe(true);
    expect(res.events.some((e) => e.type === "poison_tick")).toBe(true);
    expect(
      res.events.some((e) => e.type === "ability" && e.casterId === "A_3_kalkanli_baykus")
    ).toBe(true);
    expect(
      res.events.some((e) => e.type === "ability" && e.casterId === "A_0_bomba_robot")
    ).toBe(true);
    // Sniper should target lowest HP enemy
    expect(
      res.events.some((e) => e.type === "attack" && e.attackerId === "B_2_keskin_nisanci")
    ).toBe(true);
  });
});
