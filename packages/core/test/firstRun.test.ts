import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buyFromRunShop,
  createFirstRun,
  DeterministicRng,
  getFirstRunConfig,
  getFirstRunOpponent,
  hasAnyBoardUnit,
  resolveRunRound,
  type BalanceConfig,
} from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const base = JSON.parse(
  fs.readFileSync(path.resolve(here, "../../../data/balance.json"), "utf8")
) as BalanceConfig;
const cfg = getFirstRunConfig(base);

describe("First run", () => {
  it("offers a pair first and the merging copy in round two", () => {
    const run = createFirstRun(base);
    expect(run.shop.map((o) => o.unitId)).toEqual(["okcu", "sovalye", "okcu", "alev_topu"]);
    for (const offer of [0, 1, 2]) expect(buyFromRunShop(run, offer, cfg).ok).toBe(true);
    expect(resolveRunRound(run, getFirstRunOpponent(run), cfg).winner).toBe("A");

    expect(run.shop[1]!.unitId).toBe("okcu");
    expect(buyFromRunShop(run, 1, cfg).merges).toEqual([{ unitId: "okcu", newStar: 2 }]);
  });

  it("is won by players who ignore the guidance and buy at random", () => {
    for (let player = 1; player <= 60; player++) {
      const rng = new DeterministicRng(player * 7919);
      const run = createFirstRun(base);
      while (run.status === "shop") {
        for (;;) {
          const open = run.shop.flatMap((o, i) => (!o.purchased && run.gold >= o.cost ? [i] : []));
          if (open.length === 0 || !buyFromRunShop(run, rng.pick(open), cfg).ok) break;
        }
        expect(hasAnyBoardUnit(run)).toBe(true);
        resolveRunRound(run, getFirstRunOpponent(run), cfg);
      }
      expect(run.outcome).toBe("victory");
      expect(run.wins).toBe(3);
    }
  });

  it("leaves the normal run length untouched", () => {
    expect(base.run.targetWins).toBe(7);
  });
});
