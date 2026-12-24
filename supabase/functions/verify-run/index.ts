// Supabase Edge Function (Deno): Server-side deterministic run verification (v2).
// Requires a server-issued in-progress runId (prevents replay attacks) and separates chest claim for atomic idempotency.

import {
  applyRunToProgress,
  applyTrophyDeltaWithFloor,
  computeChestReward,
  getTrophyDeltaForRun,
  simulateBattle,
} from "./core.js";
import {
  createAdminClient,
  getTodayUtcYmd,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";
import { updateProgress } from "../_shared/progress.ts";

interface SlotUnit {
  unitId: string;
  star: 1 | 2 | 3;
}

interface RoundSubmission {
  round: number;
  opponentName: string;
  playerSlots: (SlotUnit | null)[];
  opponentSlots: (SlotUnit | null)[];
  clientHash: string;
}

interface VerifyRunPayload {
  runId: string;
  rounds: RoundSubmission[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) {
      return jsonResponse(req, { error: "Invalid session" }, 401);
    }

    const payload = await readJsonBody<VerifyRunPayload>(req, 65536);
    if (
      !payload ||
      typeof payload.runId !== "string" ||
      !UUID_RE.test(payload.runId) ||
      !Array.isArray(payload.rounds) ||
      payload.rounds.length === 0 ||
      payload.rounds.length > 20
    ) {
      return jsonResponse(req, { error: "Invalid verification payload" }, 400);
    }

    const admin = createAdminClient();

    // Load server-issued run row owned by caller
    const { data: runRow, error: runErr } = await admin
      .from("runs")
      .select("id, player_id, mode, daily_date, seed, balance_version, status, expires_at")
      .eq("id", payload.runId)
      .eq("player_id", user.id)
      .maybeSingle();

    if (runErr || !runRow) {
      return jsonResponse(req, { error: "Run not found" }, 404);
    }

    if (runRow.status !== "in_progress") {
      return jsonResponse(req, { error: "Run already verified or expired" }, 409);
    }

    if (runRow.expires_at && new Date(runRow.expires_at).getTime() < Date.now()) {
      await admin.from("runs").update({ status: "expired" }).eq("id", runRow.id);
      return jsonResponse(req, { error: "Run expired" }, 410);
    }

    // Load authoritative balance config from DB
    const { data: balRow, error: balErr } = await admin
      .from("balance_config")
      .select("data")
      .eq("version", runRow.balance_version)
      .single();

    if (balErr || !balRow) {
      return jsonResponse(req, { error: "Unknown balance version" }, 400);
    }

    const cfg = balRow.data;
    const seed = Number(runRow.seed) >>> 0;

    // Deterministically replay every round on the server with sequential round numbering check
    let wins = 0;
    let losses = 0;
    let hashMismatches = 0;
    const played: { won: boolean; slots: (SlotUnit | null)[] }[] = [];

    for (let i = 0; i < payload.rounds.length; i++) {
      const r = payload.rounds[i]!;
      if (r.round !== i + 1) {
        return jsonResponse(req, { error: "Invalid round sequence" }, 400);
      }
      const battleSeed = (seed ^ Math.imul(r.round, 0x27d4eb2d)) >>> 0;
      const res = simulateBattle(
        { slots: r.playerSlots },
        { slots: r.opponentSlots },
        battleSeed,
        cfg
      );
      if (res.hash !== r.clientHash) {
        hashMismatches += 1;
      }
      played.push({ won: res.winner === "A", slots: r.playerSlots });
      if (res.winner === "A") wins += 1;
      else if (res.winner === "B") losses += 1;
    }

    if (hashMismatches > 0) {
      return jsonResponse(
        req,
        { verified: false, error: "Battle hash verification failed" },
        422
      );
    }

    // Validate run end condition (targetWins or startingLives lost)
    const targetWins = Number(cfg.run?.targetWins ?? 7);
    const startingLives = Number(cfg.run?.startingLives ?? 3);
    if (wins < targetWins && losses < startingLives) {
      return jsonResponse(req, { error: "Run is not finished yet" }, 400);
    }

    // Load authoritative profile
    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .select("id, nickname, trophies, coins, league")
      .eq("id", user.id)
      .single();

    if (profErr || !profile) {
      return jsonResponse(req, { error: "Profile not found" }, 404);
    }

    const currentTrophies = profile.trophies ?? 0;
    const delta = runRow.mode === "arena" ? getTrophyDeltaForRun(wins, cfg) : 0;
    const applied = applyTrophyDeltaWithFloor(currentTrophies, delta, cfg.run.leagues);
    const chest = computeChestReward(wins);

    // Atomic state transition: only transition from in_progress -> completed once (prevents concurrent replay)
    const { data: finalizedRun, error: finErr } = await admin
      .from("runs")
      .update({
        wins,
        losses,
        trophy_delta: delta,
        coins_earned: chest.coins,
        verified: true,
        status: "completed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", runRow.id)
      .eq("status", "in_progress")
      .select("id")
      .maybeSingle();

    if (finErr || !finalizedRun) {
      return jsonResponse(req, { error: "Run already finalized" }, 409);
    }

    // Update authoritative trophies & league (chest coins are granted atomically via claim-chest!)
    await admin
      .from("profiles")
      .update({
        trophies: applied.newTrophies,
        league: applied.newLeague.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    // Trophy road, mastery, quests and boxes. The run itself is already final, so a failure here
    // must not make the client believe that its trophies were lost.
    let progress: unknown = null;
    try {
      const saved = await updateProgress(admin, user.id, ({ state }) => ({
        state: applyRunToProgress(state, played, applied.newTrophies, getTodayUtcYmd(), cfg),
      }));
      progress = saved?.state ?? null;
    } catch (err) {
      console.error("Progress update failed", err);
    }

    // Save verified Arena lineups into async PvP ghost pool
    if (runRow.mode === "arena" && payload.rounds.length > 0) {
      const ghostRows = payload.rounds.map((r) => ({
        player_id: user.id,
        nickname: profile.nickname,
        round: r.round,
        trophies: applied.newTrophies,
        balance_version: runRow.balance_version,
        is_bot: false,
        lineup: { slots: r.playerSlots },
      }));
      await admin.from("ghost_lineups").insert(ghostRows);
    }

    // Query authoritative daily best if daily mode
    let dailyBestWins = wins;
    if (runRow.mode === "daily" && runRow.daily_date) {
      const { data: bestRow } = await admin
        .from("runs")
        .select("wins")
        .eq("player_id", user.id)
        .eq("mode", "daily")
        .eq("daily_date", runRow.daily_date)
        .eq("verified", true)
        .order("wins", { ascending: false })
        .limit(1)
        .maybeSingle();
      dailyBestWins = bestRow?.wins ?? wins;
    }

    return jsonResponse(req, {
      verified: true,
      runId: runRow.id,
      wins,
      losses,
      trophyDelta: delta,
      previousTrophies: currentTrophies,
      newTrophies: applied.newTrophies,
      newLeague: applied.newLeague.id,
      coinsEarned: chest.coins,
      chestTier: chest.tier,
      dailyBestWins,
      progress,
    });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
