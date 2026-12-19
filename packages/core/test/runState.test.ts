import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applyTrophyDeltaWithFloor,
  buyFromRunShop,
  createRunState,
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
  it("merges copies properly under both 3-copy and 2-copy rules, including chain merges", () => {
    const cfg3 = loadCfg();
    cfg3.merge.copiesPerStar = 3;
    const board3: (SlotUnit | null)[] = [
      { unitId: "sovalye", star: 1 },
      { unitId: "sovalye", star: 1 },
      null,
      null,
    ];
    const bench3: (SlotUnit | null)[] = [{ unitId: "sovalye", star: 1 }, null];
    const res3 = resolveAutoMerges(board3, bench3, cfg3);
    expect(res3.merged).toBe(true);
    expect(board3[0]).toEqual({ unitId: "sovalye", star: 2 });
    expect(board3[1]).toBeNull();
    expect(bench3[0]).toBeNull();

    // 2-copy chain merge: 2x 1★ + 1x 2★ -> 3★
    const cfg2 = loadCfg();
    cfg2.merge.copiesPerStar = 2;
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
    cfg.merge.copiesPerStar = 2;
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
});
