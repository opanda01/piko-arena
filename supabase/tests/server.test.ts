import {
  buyFromRunShop,
  createRunState,
  getDailyChallengeSeed,
  resolveRunRound,
  selectOpponentLineup,
  type BalanceConfig,
  type BotLineupEntry,
  type RunState,
} from "@piko-arena/core";
import { beforeAll, describe, expect, it } from "vitest";
import balanceJson from "../../data/balance.json";
import botsJson from "../../data/bots.json";
import { admin, callFunction, Player, preflight } from "./player.js";

const balance = balanceJson as unknown as BalanceConfig;
const bots = botsJson as unknown as BotLineupEntry[];

/** Buys whatever it can afford, like a hurried player, until the run is over. */
function playOut(seed: number, unlocked?: string[]): RunState {
  const run = createRunState(balance, seed, unlocked);
  while (run.status === "shop") {
    for (let offer = 0; offer < run.shop.length; offer++) buyFromRunShop(run, offer, balance);
    const opponent = selectOpponentLineup(bots, run.round, 0, seed);
    resolveRunRound(run, opponent, balance);
  }
  return run;
}

const submission = (runId: string, run: RunState) => ({
  runId,
  rounds: run.history.map((h) => ({
    round: h.round,
    opponentName: h.opponentName,
    playerSlots: h.playerSlots,
    opponentSlots: h.opponentSlots,
    clientHash: h.hash,
  })),
});

const today = () => new Date().toISOString().slice(0, 10);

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
    expect(profile.nickname).toMatch(/^Piko#[0-9A-F]{6}$/);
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
      client.from("runs").insert({ player_id: id, seed: 1, balance_version: 2, wins: 7, losses: 0, verified: true }),
      client.from("runs").update({ verified: true, wins: 7 }).eq("player_id", id),
      client.from("ghost_lineups").insert({ nickname: "Hile", round: 1, lineup: {} }),
      client.from("balance_config").update({ active: false }).eq("version", 2),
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
      ["svc_transfer_anon_to_target", { p_anon_user_id: other.id, p_target_user_id: player.id }],
      ["svc_transfer_progress", { p_anon_user_id: other.id, p_target_user_id: player.id }],
      ["svc_anonymize_user_ghosts", { p_user_id: other.id }],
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
  it("is checked, counted and paid exactly once", async () => {
    const [player, stranger] = await Promise.all([Player.guest(), Player.guest()]);
    const started = await player.call("start-run", { mode: "arena" });
    expect(started.status).toBe(200);
    const run = playOut(started.body.seed);

    const checked = await player.call("verify-run", submission(started.body.runId, run));
    expect(checked.body).toMatchObject({ verified: true, wins: run.wins, losses: run.losses });
    expect(checked.status).toBe(200);
    expect(checked.body.progress.daily.wins).toBe(run.wins);
    expect((await player.profile()).trophies).toBe(checked.body.newTrophies);

    const again = await player.call("verify-run", submission(started.body.runId, run));
    expect(again.status).toBe(409);

    const stolen = await stranger.call("claim-chest", { runId: started.body.runId });
    expect(stolen.status).toBe(404);

    // A double tap must not pay twice
    const taps = await Promise.all([1, 2, 3].map(() => player.call("claim-chest", { runId: started.body.runId })));
    expect(taps.filter((t) => t.body.alreadyClaimed === false)).toHaveLength(1);
    expect((await player.profile()).coins).toBe(checked.body.coinsEarned);

    const { count } = await admin
      .from("ghost_lineups")
      .select("id", { count: "exact", head: true })
      .eq("player_id", player.id);
    expect(count).toBe(run.history.length);
  });

  it("is refused when it was tampered with, cut short or belongs to someone else", async () => {
    const [player, stranger] = await Promise.all([Player.guest(), Player.guest()]);
    const { body } = await player.call("start-run", { mode: "arena" });
    const honest = submission(body.runId, playOut(body.seed));

    const wrongHash = structuredClone(honest);
    wrongHash.rounds[0]!.clientHash = "0";
    const cutShort = { ...honest, rounds: honest.rounds.slice(0, 1) };

    expect((await player.call("verify-run", wrongHash)).status).toBe(422);
    expect((await player.call("verify-run", cutShort)).status).toBe(400);
    expect((await stranger.call("verify-run", honest)).status).toBe(404);
    expect((await player.profile()).trophies).toBe(0);
  });
});

describe("the daily challenge", () => {
  it("gives everyone the same seed, counts the best result and no trophies", async () => {
    const [a, b] = await Promise.all([Player.guest(), Player.guest()]);
    const [runA, runB] = await Promise.all([a, b].map((p) => p.call("start-run", { mode: "daily" })));
    expect(runA!.body.seed).toBe(getDailyChallengeSeed(today()));
    expect(runB!.body.seed).toBe(runA!.body.seed);

    const run = playOut(runA!.body.seed);
    const checked = await a.call("verify-run", submission(runA!.body.runId, run));
    expect(checked.body).toMatchObject({ verified: true, trophyDelta: 0, dailyBestWins: run.wins });

    const best = await a.client.rpc("get_my_daily_best", { p_date: today() });
    expect(best.data).toBe(run.wins);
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
    const kept = await target.call("resolve-account-conflict", {
      action: "keep_cloud",
      anonAccessToken: guest.token,
    });
    expect(kept.status).toBe(200);
    expect(await target.profile()).toMatchObject({ trophies: 300, coins: 50 });
    expect((await admin.auth.admin.getUserById(guest.id)).data.user).toBeNull();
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

describe("the deployed state", () => {
  it("uses the balance data of this commit", async () => {
    const { data } = await admin.from("balance_config").select("version, data").eq("active", true);
    expect(data).toEqual([{ version: balance.version, data: balanceJson }]);
  });

  it("lets the app call the functions and no other website", async () => {
    const [app, website] = await Promise.all([
      preflight("claim-reward", "https://localhost"),
      preflight("claim-reward", "https://example.com"),
    ]);
    expect(app.headers.get("access-control-allow-origin")).toBe("https://localhost");
    expect(website.headers.get("access-control-allow-origin")).not.toBe("https://example.com");
  });
});
