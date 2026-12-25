import {
  getDailyChallengeSeed,
  getUnlockedUnitIds,
  MAX_ROUNDS,
  MAX_RUN_ACTIONS,
  NICKNAME_WORDS,
  RULES_VERSION,
  type BalanceConfig,
  type RunAction,
  type RunPlan,
} from "@piko-arena/core";
import { beforeAll, describe, expect, it } from "vitest";
import balanceJson from "../../data/balance.json";
import botsJson from "../../data/bots.json";
import { recordRun } from "../../packages/core/test/recordedRun.js";
import { admin, callFunction, Player } from "./player.js";

const balance = balanceJson as unknown as BalanceConfig;
const botNames = botsJson.map((bot) => bot.nickname);

const today = () => new Date().toISOString().slice(0, 10);

const nicknames = (locale: "tr" | "en") => {
  const { adjectives, animals } = NICKNAME_WORDS[locale];
  return new RegExp(`^(${adjectives.join("|")})(${animals.join("|")})[1-9][0-9]$`);
};

async function start(player: Player, mode: "arena" | "daily" = "arena"): Promise<{ runId: string; plan: RunPlan }> {
  const { status, body } = await player.call("start-run", { mode, rulesVersion: RULES_VERSION });
  expect(status).toBe(200);
  return body;
}

/** Plays a whole run like the app does and hands it in. */
async function play(player: Player, mode: "arena" | "daily" = "arena") {
  const { runId, plan } = await start(player, mode);
  const { run, actions } = recordRun(plan);
  const { status, body } = await player.call("verify-run", { runId, actions });
  expect(status).toBe(200);
  return { runId, plan, run, actions, body };
}

describe("a new player", () => {
  it("starts with a profile that holds nothing personal", async () => {
    const profile = await (await Player.guest()).profile();
    expect(profile).toMatchObject({
      trophies: 0,
      coins: 0,
      league: "bronz",
      unlocked_themes: ["meadow"],
      age_bracket: "unknown",
    });
    expect(profile.nickname).toMatch(nicknames("tr"));
    expect(profile.locale).toBe("tr");
  });

  it("keeps the language of the phone and gets every nickname from the server", async () => {
    const player = await Player.guest({ locale: "en", nickname: "Free text" });
    const { nickname, locale } = await player.profile();
    expect(locale).toBe("en");

    const rolls = await Promise.all(Array.from({ length: 40 }, () => player.client.rpc("reroll_nickname")));
    for (const name of [nickname, ...rolls.map((r) => r.data)]) expect(name).toMatch(nicknames("en"));

    const { error } = await player.client.rpc("update_player_preferences", { p_nickname: "Free text" });
    expect(error).not.toBeNull();
    expect((await player.profile()).nickname).toMatch(nicknames("en"));
  });

  it("answers the age question once", async () => {
    const player = await Player.guest();
    const first = await player.client.rpc("set_age_bracket", { p_bracket: "under_13" });
    expect(first.data.age_bracket).toBe("under_13");
    const second = await player.client.rpc("set_age_bracket", { p_bracket: "13_plus" });
    expect(second.data.age_bracket).toBe("under_13");
  });
});

describe("what a player may not do", () => {
  let player: Player;
  let other: Player;

  beforeAll(async () => {
    [player, other] = await Promise.all([Player.guest(), Player.guest()]);
  });

  it("write to any table", async () => {
    const { client, id } = player;
    const attempts = await Promise.all([
      client.from("profiles").update({ coins: 99999, trophies: 5000 }).eq("id", id),
      client.from("profiles").upsert({ id, nickname: "Hile", coins: 99999 }),
      client.from("player_progress").insert({ player_id: id, state: { boxes: 99 } }),
      client.from("runs").insert({ player_id: id, seed: 1, wins: 7, losses: 0, verified: true }),
      client.from("runs").update({ verified: true, wins: 7 }).eq("player_id", id),
      client.from("ghost_lineups").insert({ nickname: "Hile", round: 1, lineup: {} }),
      client.from("client_errors").insert({ app_version: "1", platform: "web", message: "spam" }),
      client.from("play_stats").insert({ install_day: today(), event: "install", value: "new" }),
    ]);
    expect(attempts.map((a) => a.error?.code)).toEqual(attempts.map(() => "42501"));
    expect(await player.profile()).toMatchObject({ coins: 0, trophies: 0 });
  });

  it("read internal tables", async () => {
    const tables = ["ghost_lineups", "client_errors", "play_stats", "play_stats_report"];
    const reads = await Promise.all(tables.map((t) => player.client.from(t).select("*").limit(1)));
    expect(reads.map((r) => r.error?.code)).toEqual(tables.map(() => "42501"));
  });

  it("see another player's rows", async () => {
    const [profiles, runs, progress] = await Promise.all([
      player.client.from("profiles").select("id"),
      player.client.from("runs").select("id").eq("player_id", other.id),
      player.client.from("player_progress").select("player_id").eq("player_id", other.id),
    ]);
    expect(profiles.data).toEqual([{ id: player.id }]);
    expect(runs.data).toEqual([]);
    expect(progress.data).toEqual([]);
  });

  it("call the functions that only the server may call", async () => {
    const nobody = "00000000-0000-0000-0000-000000000000";
    const calls: [string, Record<string, unknown>][] = [
      ["svc_save_progress", { p_user_id: player.id, p_expected_version: 0, p_state: {}, p_coins_delta: 9999 }],
      ["svc_claim_run_chest", { p_user_id: player.id, p_run_id: nobody }],
      ["svc_finish_run", { p_user_id: player.id, p_run_id: nobody, p_result: { wins: 7, newTrophies: 5000 } }],
      ["svc_pick_ghosts", { p_user_id: player.id, p_trophies: 0 }],
      ["svc_transfer_anon_to_target", { p_anon_user_id: other.id, p_target_user_id: player.id }],
      ["svc_transfer_progress", { p_anon_user_id: other.id, p_target_user_id: player.id }],
      ["svc_anonymize_user_ghosts", { p_user_id: other.id }],
      ["svc_forget_sign_ins", { p_user_id: other.id }],
      ["svc_record_audit", { p_actor_user_id: player.id, p_target_user_id: other.id, p_event_type: "account_deleted" }],
      ["record_client_error", { p_app_version: "1", p_platform: "web", p_message: "spam", p_stack: "" }],
      ["count_play_stat", { p_install_day: today(), p_event: "install", p_value: "new" }],
    ];
    const results = await Promise.all(calls.map(([name, args]) => player.client.rpc(name, args)));
    expect(results.map((r) => r.error?.code)).toEqual(calls.map(() => "42501"));
  });

  it("use a function without a session", async () => {
    const names = ["start-run", "verify-run", "claim-chest", "claim-reward", "delete-account", "report-client-error"];
    const replies = await Promise.all(names.map((name) => callFunction(name, {})));
    expect(replies.map((r) => r.status)).toEqual(names.map(() => 401));
  });
});

describe("an arena run", () => {
  it("is played again by the server, counted and paid exactly once", async () => {
    const [player, stranger] = await Promise.all([Player.guest(), Player.guest()]);
    const { runId, run, actions, body } = await play(player);
    expect(body).toMatchObject({ wins: run.wins, losses: run.losses, previousTrophies: 0 });
    expect(body.progress.daily.wins).toBe(run.wins);
    expect((await player.profile()).trophies).toBe(body.newTrophies);

    // The answer got lost on the way, so the app asks again
    const again = await player.call("verify-run", { runId, actions });
    expect(again).toEqual({ status: 200, body });
    expect((await player.profile()).trophies).toBe(body.newTrophies);

    const stolen = await stranger.call("claim-chest", { runId });
    expect(stolen.status).toBe(404);

    // A double tap must not pay twice
    const taps = await Promise.all([1, 2, 3].map(() => player.call("claim-chest", { runId })));
    expect(taps.filter((t) => t.body.alreadyClaimed === false)).toHaveLength(1);
    expect((await player.profile()).coins).toBe(body.coinsEarned);
  });

  it("counts once, even when it is handed in several times at once", async () => {
    const player = await Player.guest();
    await player.give({ trophies: 100 });
    const { runId, plan } = await start(player);
    const { run, actions } = recordRun(plan);
    const replies = await Promise.all([1, 2, 3].map(() => player.call("verify-run", { runId, actions })));
    expect(replies.some((r) => r.status === 200)).toBe(true);
    const { body } = await player.call("verify-run", { runId, actions });
    expect((await player.profile()).trophies).toBe(body.newTrophies);
    expect(body.progress.daily.wins).toBe(run.wins);
  });

  it("is refused when the moves were not possible, incomplete or someone else's", async () => {
    const [player, stranger] = await Promise.all([Player.guest(), Player.guest()]);
    const { runId, plan } = await start(player);
    const { actions } = recordRun(plan);
    const free: RunAction[] = [0, 1, 2, 3].map((offer) => ({ type: "buy", offer }));
    const status = async (from: Player, moves: unknown) =>
      (await from.call("verify-run", { runId, actions: moves })).status;

    expect(await status(player, [...free, ...actions])).toBe(422);
    expect(await status(player, [{ type: "win" }])).toBe(422);
    expect(await status(player, [])).toBe(400);
    expect(await status(player, actions.slice(0, -1))).toBe(400);
    expect(await status(player, Array(MAX_RUN_ACTIONS + 1).fill({ type: "reroll" }))).toBe(400);
    expect(await status(player, "7 wins")).toBe(400);
    expect(await status(stranger, actions)).toBe(404);
    expect((await player.profile()).trophies).toBe(0);

    // None of that costs the honest player the run
    expect(await status(player, actions)).toBe(200);
  });

  it("ends when a newer one starts or after a week, but the daily challenge stays open", async () => {
    const player = await Player.guest();
    const first = await start(player);
    const daily = await start(player, "daily");
    const second = await start(player);
    const hand = ({ runId, plan }: { runId: string; plan: RunPlan }) =>
      player.call("verify-run", { runId, actions: recordRun(plan).actions });

    expect(await hand(first)).toEqual({ status: 410, body: { error: "run_expired" } });
    expect((await hand(daily)).status).toBe(200);
    await admin.from("runs").update({ expires_at: "2020-01-01" }).eq("id", second.runId);
    expect((await hand(second)).status).toBe(410);

    // Whoever plays next clears away the plans nobody will come back to
    await start(await Player.guest());
    const { data } = await admin.from("runs").select("status, plan").eq("id", second.runId).single();
    expect(data).toEqual({ status: "expired", plan: null });
  });

  it("asks outdated apps to update", async () => {
    const player = await Player.guest();
    const versions = [undefined, RULES_VERSION - 1, String(RULES_VERSION)];
    const replies = await Promise.all(
      versions.map((rulesVersion) => player.call("start-run", { mode: "arena", rulesVersion }))
    );
    expect(replies).toEqual(versions.map(() => ({ status: 409, body: { error: "update_required" } })));
  });
});

describe("the plan of a run", () => {
  it("offers only heroes the player has unlocked, with the balance of this commit", async () => {
    const [beginner, veteran] = await Promise.all([Player.guest(), Player.guest()]);
    await veteran.give({ trophies: 20 });
    await veteran.claim({ type: "welcome" });
    const { data } = await admin.from("player_progress").select("state").eq("player_id", veteran.id).single();
    await admin
      .from("player_progress")
      .update({ state: { ...data!.state, bestTrophies: 1500 } })
      .eq("player_id", veteran.id);

    const [a, b] = await Promise.all([start(beginner), start(veteran)]);
    expect(a.plan.config).toEqual(balanceJson);
    expect(a.plan.units).toEqual(getUnlockedUnitIds(0, balance.run.leagues));
    // Heroes stay unlocked after losing trophies
    expect(b.plan.units).toEqual(getUnlockedUnitIds(1500, balance.run.leagues));
  });

  it("sends real teams against strong players and leaves beginners to the bots", async () => {
    const [author, rival, beginner] = await Promise.all([Player.guest(), Player.guest(), Player.guest()]);
    await Promise.all([author.give({ trophies: 5000 }), rival.give({ trophies: 5000 })]);
    const { nickname } = await author.profile();
    const { run } = await play(author);
    // The second run replaces the teams of the first
    const later = await play(author);
    const rounds = Math.max(run.history.length, later.run.history.length);
    const { data } = await admin.from("ghost_lineups").select("round").eq("player_id", author.id);
    expect(data!.map((g) => g.round).sort((a, b) => a - b)).toEqual(Array.from({ length: rounds }, (_, i) => i + 1));

    const [hard, easy] = await Promise.all([start(rival), start(beginner)]);
    expect(hard.plan.opponents.slice(0, rounds).map((o) => o.nickname)).toEqual(Array(rounds).fill(nickname));
    expect(hard.plan.opponents[0]!.slots).toEqual(later.run.history[0]!.playerSlots);
    expect(easy.plan.opponents).toHaveLength(MAX_ROUNDS);
    for (const opponent of easy.plan.opponents) expect(botNames).toContain(opponent.nickname);
  });
});

describe("the daily challenge", () => {
  it("is the same for everyone, counts the best result and no trophies", async () => {
    const [a, b] = await Promise.all([Player.guest(), Player.guest()]);
    await b.give({ trophies: 2000 });
    const { plan, run, body } = await play(a, "daily");
    expect(plan.seed).toBe(getDailyChallengeSeed(today()));
    expect((await start(b, "daily")).plan).toEqual(plan);
    expect(plan.units).toHaveLength(balance.units.length);
    expect(body).toMatchObject({ trophyDelta: 0, dailyBestWins: run.wins });

    const best = await a.client.rpc("get_my_daily_best", { p_date: today() });
    expect(best.data).toBe(run.wins);
  });
});

describe("the ranking", () => {
  it("lists the best players and tells everybody else their own place", async () => {
    const players = await Promise.all(Array.from({ length: 4 }, () => Player.guest()));
    // More than any other test hands out, so these four lead the ranking
    await Promise.all(players.map((p, i) => p.give({ trophies: 90_000 - i, league: i === 1 ? "altin" : "elmas" })));
    const names = await Promise.all(players.map(async (p) => (await p.profile()).nickname));
    const ranking = async (player: Player, p_scope: string) => {
      const { data } = await player.client.rpc("get_trophy_leaderboard", { p_scope, p_limit: 2 });
      return data!.map((row: { rank: number; nickname: string; is_self: boolean }) => [
        row.rank,
        row.nickname,
        row.is_self,
      ]);
    };

    const top = [
      [1, names[0], false],
      [2, names[1], false],
    ];
    expect(await ranking(players[3]!, "global")).toEqual([...top, [4, names[3], true]]);
    expect(await ranking(players[1]!, "global")).toEqual([top[0], [2, names[1], true]]);
    // Only players of the own league count here
    expect(await ranking(players[3]!, "league")).toEqual([
      [1, names[0], false],
      [2, names[2], false],
      [3, names[3], true],
    ]);
  });
});

describe("rewards", () => {
  it("hands out the welcome gift and the daily gift once", async () => {
    const player = await Player.guest();
    const taps = await Promise.all([1, 2, 3].map(() => player.claim({ type: "welcome" })));
    expect(taps.filter((t) => t.status === 200)).toHaveLength(1);
    expect((await player.profile()).coins).toBe(100);

    expect((await player.claim({ type: "gift" })).status).toBe(200);
    expect((await player.claim({ type: "gift" })).body.error).toBe("already_claimed");
    expect((await player.profile()).coins).toBe(125);
  });

  it("refuses what was not earned or cannot be paid", async () => {
    const player = await Player.guest();
    const refused = await Promise.all([
      player.claim({ type: "box" }),
      player.claim({ type: "collection" }),
      player.claim({ type: "road", id: "no-such-step" }),
      player.claim({ type: "buy", id: "emote_crown" }),
      player.claim({ type: "equip", id: "emote_crown" }),
      player.claim({ type: "free-money" }),
    ]);
    expect(refused.map((r) => r.status)).toEqual(refused.map(() => 409));
    expect((await player.profile()).coins).toBe(0);
  });

  it("starts the trophy road with the trophies a player already has", async () => {
    const player = await Player.guest();
    await player.give({ trophies: 400, league: "gumus" });
    const { body } = await player.claim({ type: "welcome" });
    expect(body.state.bestTrophies).toBe(400);
  });

  it("sells an arena once, even on a double tap, and never below zero coins", async () => {
    const player = await Player.guest();
    const buy = () => player.client.rpc("unlock_or_equip_theme", { p_theme_id: "autumn" });
    expect((await buy()).data[0].outcome).toBe("insufficient_coins");

    await player.give({ coins: 200 });
    const outcomes = (await Promise.all([buy(), buy(), buy()])).map((r) => r.data[0].outcome);
    expect(outcomes.sort()).toEqual(["equipped", "equipped", "unlocked"]);
    expect(await player.profile()).toMatchObject({
      coins: 20,
      active_theme: "autumn",
      unlocked_themes: ["meadow", "autumn"],
    });
  });

  it("only lets players use arenas they own", async () => {
    const player = await Player.guest();
    const { error } = await player.client.rpc("update_player_preferences", { p_active_theme: "galaxy" });
    expect(error?.code).toBe("42501");
  });
});

describe("the ranking", () => {
  it("shows names and trophies but no ids", async () => {
    const player = await Player.guest();
    const { data } = await player.client.rpc("get_trophy_leaderboard", { p_scope: "global", p_limit: 5 });
    expect(Object.keys(data[0]).sort()).toEqual(["is_self", "league", "nickname", "rank", "trophies"]);
  });
});

describe("accounts", () => {
  it("moves a guest's progress to an existing account", async () => {
    const [guest, target] = await Promise.all([Player.guest(), Player.permanent()]);
    await Promise.all([guest.give({ trophies: 120 }), target.give({ trophies: 30, coins: 7 })]);
    await guest.claim({ type: "welcome" });
    const request = { action: "preview", anonAccessToken: guest.token };

    const preview = await target.call("resolve-account-conflict", request);
    expect(preview.body).toMatchObject({ local: { trophies: 120 }, cloud: { trophies: 30, coins: 7 } });

    const unconfirmed = await target.call("resolve-account-conflict", { ...request, action: "keep_local" });
    expect(unconfirmed.status).toBe(400);

    const moved = await target.call("resolve-account-conflict", {
      ...request,
      action: "keep_local",
      confirmOverwrite: true,
    });
    expect(moved.status).toBe(200);
    expect(await target.profile()).toMatchObject({ trophies: 120, coins: 100 });
    const { data } = await target.client.from("player_progress").select("state").single();
    expect(data!.state.welcomeClaimed).toBe(true);
    expect((await admin.auth.admin.getUserById(guest.id)).data.user).toBeNull();
  });

  it("keeps the existing account when the player prefers it", async () => {
    const [guest, target] = await Promise.all([Player.guest(), Player.permanent()]);
    await target.give({ trophies: 300, coins: 50 });
    const choice = { action: "keep_cloud", anonAccessToken: guest.token };
    const kept = await target.call("resolve-account-conflict", choice);
    expect(kept.status).toBe(200);
    expect(await target.profile()).toMatchObject({ trophies: 300, coins: 50 });
    expect((await admin.auth.admin.getUserById(guest.id)).data.user).toBeNull();

    // If the answer got lost, the app asks again and takes these words for "already done"
    const again = await target.call("resolve-account-conflict", choice);
    expect(again).toMatchObject({ status: 401, body: { error: "Invalid anonymous session" } });
  });

  it("never takes over an account that is not a guest", async () => {
    const [victim, attacker] = await Promise.all([Player.permanent(), Player.permanent()]);
    const reply = await attacker.call("resolve-account-conflict", {
      action: "keep_local",
      anonAccessToken: victim.token,
      confirmOverwrite: true,
    });
    expect(reply.status).toBe(403);
  });

  it("deletes everything on request", async () => {
    const player = await Player.guest();
    await player.claim({ type: "welcome" });
    expect((await player.call("delete-account", { confirm: "yes" })).status).toBe(400);
    expect((await player.call("delete-account", { confirm: "DELETE" })).body).toEqual({ deleted: true });

    const [user, profiles, progress] = await Promise.all([
      admin.auth.admin.getUserById(player.id),
      admin.from("profiles").select("id").eq("id", player.id),
      admin.from("player_progress").select("player_id").eq("player_id", player.id),
    ]);
    expect(user.data.user).toBeNull();
    expect(profiles.data).toEqual([]);
    expect(progress.data).toEqual([]);
    expect((await player.call("start-run", { mode: "arena" })).status).toBe(401);
  });

  it("clears a deleted account from the log of the sign-in system", async () => {
    const [stays, leaves] = await Promise.all([Player.permanent(), Player.permanent()]);
    await leaves.call("delete-account", { confirm: "DELETE" });

    // Answers with the number of entries it found
    const forget = (id: string) => admin.rpc("svc_forget_sign_ins", { p_user_id: id });
    expect((await forget(stays.id)).data).toBeGreaterThan(0);
    expect((await forget(leaves.id)).data).toBe(0);
  });
});

describe("reports without personal data", () => {
  it("stores crash reports without saying who sent them", async () => {
    const player = await Player.guest();
    const message = `Test ${crypto.randomUUID()}`;
    const reply = await player.call("report-client-error", {
      appVersion: "1.0.0",
      platform: "android",
      message,
      stack: "at test",
    });
    expect(reply.body).toEqual({ stored: true });
    const { data } = await admin.from("client_errors").select("*").eq("message", message).single();
    expect(Object.keys(data).sort()).toEqual(["app_version", "created_at", "id", "message", "platform", "stack"]);
  });

  it("counts play statistics and ignores made-up ones", async () => {
    const stat = { installDay: today(), event: "first_run", value: "won" };
    expect((await callFunction("count-stat", stat)).body).toEqual({ counted: true });
    expect((await callFunction("count-stat", { ...stat, value: "cheated" })).body).toEqual({ counted: false });
    expect((await callFunction("count-stat", { ...stat, installDay: "2020-01-01" })).body).toEqual({ counted: false });
    expect((await callFunction("count-stat", { nonsense: true })).status).toBe(400);
  });
});
