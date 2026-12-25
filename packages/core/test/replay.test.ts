import { describe, expect, it } from "vitest";
import balanceJson from "../../../data/balance.json";
import botsJson from "../../../data/bots.json";
import {
  fnv1aHex,
  MAX_ROUNDS,
  pickBotOpponents,
  replayRun,
  RULES_VERSION,
  type BalanceConfig,
  type BotLineupEntry,
  type RunAction,
  type RunPlan,
  type StarLevel,
} from "../src/index.js";
import frozenBalance from "./fixtures/balance-rules-1.json";
import { recordRun } from "./recordedRun.js";

const config = balanceJson as unknown as BalanceConfig;
const bots = botsJson as unknown as BotLineupEntry[];

const botPlan = (seed: number): RunPlan => ({
  seed,
  units: config.units.map((u) => u.id),
  opponents: pickBotOpponents(bots, seed, 0),
  config,
});

describe("replaying a run", () => {
  it("ends exactly like the run that was played", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { run, actions } = recordRun(botPlan(seed));
      // The list travels to the server as JSON
      expect(replayRun(botPlan(seed), JSON.parse(JSON.stringify(actions)))).toEqual(run);
    }
  });

  it("refuses moves that were not possible", () => {
    const plan = botPlan(7);
    const { run, actions } = recordRun(plan);
    const buy = (offer: number): RunAction => ({ type: "buy", offer });
    const fight: RunAction = { type: "fight" };
    const cheats: Record<string, RunAction[]> = {
      "more heroes than the gold allows": [buy(0), buy(1), buy(2), buy(3), fight],
      "the same offer twice": [buy(0), buy(0), fight],
      "an offer that does not exist": [buy(4), fight],
      "a fight without heroes": [fight],
      "a hero sold twice": [
        buy(0),
        { type: "sell", from: { zone: "board", index: 0 } },
        { type: "sell", from: { zone: "board", index: 0 } },
      ],
      "a hero moved off the board": [
        buy(0),
        { type: "move", from: { zone: "board", index: 0 }, to: { zone: "board", index: 4 } },
      ],
      "endless new offers": Array.from({ length: 11 }, () => ({ type: "reroll" as const })),
      "another fight after the run is over": [...actions, fight],
    };
    expect(run.status).toBe("finished");
    for (const [name, moves] of Object.entries(cheats)) {
      expect(replayRun(plan, moves), name).toBeNull();
    }
  });

  it("does not trip over junk", () => {
    const junk = [
      null,
      42,
      "fight",
      [],
      {},
      { type: "win" },
      { type: "buy" },
      { type: "buy", offer: "0" },
      { type: "buy", offer: "map" },
      { type: "buy", offer: 0.5 },
      { type: "buy", offer: 0, to: null },
      { type: "buy", offer: 0, to: { zone: "__proto__", index: 0 } },
      { type: "move", from: { zone: "board", index: 0 } },
      { type: "sell", from: { zone: "board", index: "length" } },
    ] as unknown as RunAction[];
    const plan = botPlan(3);
    for (const action of junk) {
      expect(replayRun(plan, [{ type: "buy", offer: 1 }, action]), JSON.stringify(action)).toBeNull();
    }
  });

  it("ends the same way in every app with these rules", () => {
    // Recorded with a frozen balance. If this fails, installed apps and the server would disagree about
    // a run: raise RULES_VERSION, then record the new values. See "Kuralları değiştirmek" in the README.
    const frozen = frozenBalance as unknown as BalanceConfig;
    const results = [11, 22, 33, 44].map((seed) => {
      const opponents = Array.from({ length: MAX_ROUNDS }, (_, round) => ({
        nickname: "Recorded",
        slots: [0, 1, 2, 3].map((i) =>
          i > round / 2
            ? null
            : {
                unitId: frozen.units[(seed + round * 5 + i * 7) % frozen.units.length]!.id,
                star: (round < 6 ? 1 : 2) as StarLevel,
              }
        ),
      }));
      const { run } = recordRun({ seed, units: frozen.units.map((u) => u.id), opponents, config: frozen });
      return `${run.wins}-${run.losses} ${fnv1aHex(JSON.stringify(run))}`;
    });
    expect({ version: RULES_VERSION, results }).toEqual({
      version: 1,
      results: ["6-3 98daf487", "7-0 f7db7136", "6-3 df6c755c", "6-3 e9832366"],
    });
  });
});

describe("starter bots", () => {
  it("fill every round with opponents close to the player's trophies", () => {
    const byName = new Map(bots.map((b) => [b.nickname, b]));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const opponents = pickBotOpponents(bots, seed, 0);
      expect(opponents).toHaveLength(MAX_ROUNDS);
      seen.add(opponents[2]!.nickname);
      expect(byName.get(opponents[2]!.nickname)).toMatchObject({ round: 3 });
    }
    // Round three has five bots; a new player meets the three with the fewest trophies
    expect([...seen].map((n) => byName.get(n)!.trophies).sort((a, b) => a - b)).toEqual([130, 170, 210]);
  });

  it("are the same for everyone when only the seed counts", () => {
    expect(pickBotOpponents(bots, 99, null)).toEqual(pickBotOpponents(bots, 99, null));
  });
});
