// Finishes a run. The server plays the player's moves again on the plan from start-run and books the
// result it sees itself, so a manipulated app gains nothing. Asking again gives the same answer: a
// phone that lost its connection does not lose the run.

import {
  createAdminClient,
  getTodayUtcYmd,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";
import { updateProgress } from "../_shared/progress.ts";
import { applyRunToProgress, MAX_RUN_ACTIONS, RULES } from "../_shared/rules/index.ts";

interface VerifyRunBody {
  runId: string;
  actions: unknown[];
}

interface PlayedRound {
  round: number;
  winner: string;
  playerSlots: unknown[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = MAX_RUN_ACTIONS * 100;

/** Returns null for moves that are not possible. A crash counts as one, or the app would ask forever. */
// deno-lint-ignore no-explicit-any
function replay(rules: any, plan: unknown, actions: unknown[]) {
  try {
    return rules.replayRun(plan, actions);
  } catch (err) {
    console.error("Replay failed", err);
    return null;
  }
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) return jsonResponse(req, { error: "Invalid session" }, 401);

    const body = await readJsonBody<VerifyRunBody>(req, MAX_BODY_BYTES);
    if (
      typeof body?.runId !== "string" ||
      !UUID_RE.test(body.runId) ||
      !Array.isArray(body.actions) ||
      body.actions.length > MAX_RUN_ACTIONS
    ) {
      return jsonResponse(req, { error: "Invalid verification payload" }, 400);
    }

    const admin = createAdminClient();
    const { data: row } = await admin
      .from("runs")
      .select("id, mode, daily_date, rules_version, plan, status, expires_at, result")
      .eq("id", body.runId)
      .eq("player_id", user.id)
      .maybeSingle();
    if (!row) return jsonResponse(req, { error: "Run not found" }, 404);

    const rules = RULES[row.rules_version];
    const open =
      row.status === "in_progress" && rules && new Date(row.expires_at).getTime() > Date.now();
    if (!open && !row.result) return jsonResponse(req, { error: "run_expired" }, 410);

    let { result } = row;
    const run = open ? replay(rules, row.plan, body.actions) : null;

    if (open) {
      if (!run) return jsonResponse(req, { error: "impossible_move" }, 422);
      if (run.status !== "finished") {
        return jsonResponse(req, { error: "Run is not finished yet" }, 400);
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("nickname, trophies")
        .eq("id", user.id)
        .single();
      if (!profile) return jsonResponse(req, { error: "Profile not found" }, 404);

      const { config } = row.plan;
      const delta = row.mode === "arena" ? rules.getTrophyDeltaForRun(run.wins, config) : 0;
      const trophies = rules.applyTrophyDeltaWithFloor(profile.trophies, delta, config.run.leagues);
      const chest = rules.computeChestReward(run.wins);
      result = {
        wins: run.wins,
        losses: run.losses,
        trophyDelta: delta,
        previousTrophies: profile.trophies,
        newTrophies: trophies.newTrophies,
        newLeague: trophies.newLeague.id,
        coinsEarned: chest.coins,
        chestTier: chest.tier,
      };

      // The chest coins follow when the player opens it, see claim-chest
      const { data: booked } = await admin.rpc("svc_finish_run", {
        p_user_id: user.id,
        p_run_id: row.id,
        p_result: result,
      });
      if (!booked) return jsonResponse(req, { error: "Run is being finished" }, 409);

      if (row.mode === "arena") {
        // Every player keeps one team per round for others to meet: the latest
        const rounds = run.history.length;
        await admin.from("ghost_lineups").delete().eq("player_id", user.id).lte("round", rounds);
        await admin.from("ghost_lineups").insert(
          run.history.map((h: PlayedRound) => ({
            player_id: user.id,
            nickname: profile.nickname,
            round: h.round,
            trophies: result.newTrophies,
            lineup: { slots: h.playerSlots },
          }))
        );
      }
    }

    // Trophy road, mastery, quests and boxes. The run itself is already booked, so a failure here
    // must not make the player believe that the trophies were lost.
    let progress: unknown = null;
    try {
      const saved = await updateProgress(admin, user.id, ({ state }) => {
        if (!run) return { state };
        const played = run.history.map((h: PlayedRound) => ({
          won: h.winner === "A",
          slots: h.playerSlots,
        }));
        const today = getTodayUtcYmd();
        return {
          state: applyRunToProgress(state, played, result.newTrophies, today, row.plan.config),
        };
      });
      progress = saved?.state ?? null;
    } catch (err) {
      console.error("Progress update failed", err);
    }

    let dailyBestWins = result.wins;
    if (row.mode === "daily") {
      const { data: best } = await admin
        .from("runs")
        .select("wins")
        .eq("player_id", user.id)
        .eq("mode", "daily")
        .eq("daily_date", row.daily_date)
        .eq("verified", true)
        .order("wins", { ascending: false })
        .limit(1)
        .single();
      dailyBestWins = best?.wins ?? result.wins;
    }

    return jsonResponse(req, { runId: row.id, ...result, dailyBestWins, progress });
  } catch (err) {
    console.error("verify-run failed", err);
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
