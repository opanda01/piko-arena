import {
  buyFromRunShop,
  createPlannedRun,
  moveRunUnit,
  rerollRunShop,
  resolveRunRound,
  sellRunUnit,
  type RunAction,
  type RunPlan,
  type RunState,
} from "../src/index.js";

/** Plays a whole run the way the app does and records every move. Used by the server tests as well. */
export function recordRun(plan: RunPlan): { run: RunState; actions: RunAction[] } {
  const { config } = plan;
  const run = createPlannedRun(plan);
  const actions: RunAction[] = [];
  const act = (action: RunAction, done: boolean) => {
    if (done) actions.push(action);
  };
  const buyAll = () =>
    run.shop.forEach((_, offer) => act({ type: "buy", offer }, buyFromRunShop(run, offer, config).ok));

  while (run.status === "shop") {
    const to = { zone: "bench", index: run.round % 2 } as const;
    act({ type: "buy", offer: 3, to }, buyFromRunShop(run, 3, config, to).ok);
    buyAll();
    const from = { zone: "bench", index: 0 } as const;
    act({ type: "sell", from }, sellRunUnit(run, from, config));
    act({ type: "reroll" }, rerollRunShop(run, config));
    buyAll();
    const front = { zone: "board", index: 0 } as const;
    const back = { zone: "board", index: 3 } as const;
    act({ type: "move", from: front, to: back }, moveRunUnit(run, front, back));
    resolveRunRound(run, plan.opponents[run.round - 1]!, config);
    act({ type: "fight" }, true);
  }
  return { run, actions };
}
