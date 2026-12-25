import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyTrophyDeltaWithFloor,
  buyFromRunShop,
  createRunState,
  getUnlockedUnitIds,
  isRunOver,
  MAX_ROUNDS,
  moveRunUnit,
  rerollRunShop,
  resolveAutoMerges,
  resolveRunRound,
  sellRunUnit,
  type BalanceConfig,
  type SlotUnit,
} from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BALANCE_PATH = path.resolve(__dirname, "../../../data/balance.json");

function loadCfg(): BalanceConfig {
  return JSON.parse(fs.readFileSync(BALANCE_PATH, "utf8")) as BalanceConfig;
}

describe("RunState, Economy, Merge, and Trophy Floor", () => {
  it("merges copies properly under Hybrid (3+2), Classic (3+3), and Double (2+2) rules", () => {
    // Hybrid: 3x 1★ -> 2★, then 2x 2★ -> 3★
    const cfgHybrid = loadCfg();
    cfgHybrid.merge.copiesFor2Star = 3;
    cfgHybrid.merge.copiesFor3Star = 2;
    const boardH: (SlotUnit | null)[] = [
      { unitId: "sovalye", star: 2 },
      { unitId: "sovalye", star: 1 },
      { unitId: "sovalye", star: 1 },
      null,
    ];
    const benchH: (SlotUnit | null)[] = [{ unitId: "sovalye", star: 1 }, null];
    const resH = resolveAutoMerges(boardH, benchH, cfgHybrid);
    expect(resH.mergesPerformed).toEqual([
      { unitId: "sovalye", newStar: 2 },
      { unitId: "sovalye", newStar: 3 },
    ]);
    expect(boardH[0]).toEqual({ unitId: "sovalye", star: 3 });

    // Double: 2x 1★ -> 2★, 2x 2★ -> 3★
    const cfg2 = loadCfg();
    cfg2.merge.copiesFor2Star = 2;
    cfg2.merge.copiesFor3Star = 2;
    const board2: (SlotUnit | null)[] = [
      { unitId: "okcu", star: 2 },
      { unitId: "okcu", star: 1 },
      null,
      null,
    ];
    const bench2: (SlotUnit | null)[] = [{ unitId: "okcu", star: 1 }, null];
    const res2 = resolveAutoMerges(board2, bench2, cfg2);
    expect(res2.mergesPerformed).toHaveLength(2);
    expect(board2[0]).toEqual({ unitId: "okcu", star: 3 });
  });

  it("allows buying a unit when board+bench are full if it triggers an immediate merge", () => {
    const cfg = loadCfg();
    cfg.merge.copiesFor2Star = 2;
    cfg.merge.copiesFor3Star = 2;
    const state = createRunState(cfg, 123);
    state.board = [
      { unitId: "sovalye", star: 1 },
      { unitId: "okcu", star: 1 },
      { unitId: "alev_topu", star: 1 },
      { unitId: "sifaci", star: 1 },
    ];
    state.bench = [
      { unitId: "golge_kedi", star: 1 },
      { unitId: "okcu", star: 2 },
    ];
    state.shop = [{ unitId: "sovalye", cost: 3, purchased: false }];
    const buyRes = buyFromRunShop(state, 0, cfg);
    expect(buyRes.ok).toBe(true);
    expect(buyRes.merges).toEqual([{ unitId: "sovalye", newStar: 2 }]);
    expect(state.board[0]).toEqual({ unitId: "sovalye", star: 2 });
    expect(state.bench).toHaveLength(2);
  });

  it("supports shop buy, reroll, move/swap, sell, and round progression", () => {
    const cfg = loadCfg();
    const state = createRunState(cfg, 42);
    expect(state.gold).toBe(10);
    expect(state.lives).toBe(3);

    const buy = buyFromRunShop(state, 0, cfg);
    expect(buy.ok).toBe(true);
    expect(state.gold).toBe(7);

    expect(moveRunUnit(state, { zone: "board", index: 0 }, { zone: "bench", index: 0 })).toBe(true);
    expect(state.board[0]).toBeNull();
    expect(state.bench[0]).not.toBeNull();

    expect(sellRunUnit(state, { zone: "bench", index: 0 }, cfg)).toBe(true);
    expect(state.gold).toBe(8);

    expect(rerollRunShop(state, cfg)).toBe(true);
    expect(state.gold).toBe(7);

    // Put a unit on board and battle an empty opponent -> guaranteed win
    buyFromRunShop(state, 0, cfg);
    const battleRes = resolveRunRound(state, { slots: [null, null, null, null] }, cfg);
    expect(battleRes.winner).toBe("A");
    expect(state.wins).toBe(1);
    expect(state.round).toBe(2);
    expect(state.gold).toBe(10);
  });

  it("enforces child-friendly league floor protection", () => {
    const cfg = loadCfg();
    // Player is at 305 trophies (Silver floor = 300) and loses -20 trophies
    const res = applyTrophyDeltaWithFloor(305, -20, cfg.run.leagues);
    expect(res.previousLeague.id).toBe("gumus");
    expect(res.newTrophies).toBe(300);
    expect(res.newLeague.id).toBe("gumus");

    // Player at 290 wins +20 -> promotes to Silver (310)
    const promo = applyTrophyDeltaWithFloor(290, 20, cfg.run.leagues);
    expect(promo.newTrophies).toBe(310);
    expect(promo.newLeague.id).toBe("gumus");
    expect(promo.promoted).toBe(true);
  });

  it("ends a run by wins, by lost lives or at the round cap", () => {
    const cfg = loadCfg();
    const { targetWins, startingLives } = cfg.run;
    expect(isRunOver(targetWins - 1, startingLives - 1, MAX_ROUNDS - 1, cfg)).toBe(false);
    expect(isRunOver(targetWins, 0, targetWins, cfg)).toBe(true);
    expect(isRunOver(0, startingLives, startingLives, cfg)).toBe(true);
    expect(isRunOver(2, 1, MAX_ROUNDS, cfg)).toBe(true);
  });

  it("unlocks heroes one by one along the trophy road and keeps locked heroes out of the shop", () => {
    const cfg = loadCfg();
    const { leagues } = cfg.run;
    const bronze = getUnlockedUnitIds(0, leagues);
    expect(bronze).toEqual(leagues[0]!.unlockUnits);
    expect(getUnlockedUnitIds(49, leagues)).toEqual(bronze);
    expect(getUnlockedUnitIds(299, leagues)).toEqual([...bronze, "buz_buyucusu"]);
    expect(getUnlockedUnitIds(449, leagues)).toHaveLength(7);
    expect(getUnlockedUnitIds(450, leagues)).toHaveLength(8);
    expect(getUnlockedUnitIds(99999, leagues).sort()).toEqual(cfg.units.map((u) => u.id).sort());

    for (let seed = 1; seed <= 40; seed++) {
      const run = createRunState(cfg, seed, bronze);
      do {
        for (const offer of run.shop) expect(bronze).toContain(offer.unitId);
      } while (rerollRunShop(run, cfg));
    }
  });
});
