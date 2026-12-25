// Starts a run. Everything that decides it is settled here: seed, heroes in the shop, opponents and
// balance. The plan is stored with the run, and verify-run replays the player's moves on it.

import {
  createAdminClient,
  getTodayUtcYmd,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";
import { secureRandom } from "../_shared/progress.ts";
import { RULES } from "../_shared/rules/index.ts";

interface StartRunBody {
  mode: "arena" | "daily";
  rulesVersion: number;
}

interface Ghost {
  round: number;
  nickname: string;
  slots: ({ unitId: string; star: number } | null)[];
}

const RUN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** Bots only in the first league. From the second on real teams join in, until they fill the third. */
async function pickArenaOpponents(
  admin: ReturnType<typeof createAdminClient>,
  // deno-lint-ignore no-explicit-any
  rules: any,
  userId: string,
  seed: number,
  trophies: number
) {
  const { units, merge, run } = rules.BALANCE;
  const [, second, third] = run.leagues.map((l: { minTrophies: number }) => l.minTrophies);
  const opponents = rules.pickBotOpponents(rules.BOTS, seed, trophies);
  if (trophies < second) return opponents;

  // Teams may come from newer rules, with heroes this app does not know
  const heroes = new Set(units.map((u: { id: string }) => u.id));
  const playable = (ghost: Ghost) =>
    ghost.slots.every((u) => u === null || (heroes.has(u.unitId) && u.star <= merge.maxStar));

  const { data } = await admin.rpc("svc_pick_ghosts", { p_user_id: userId, p_trophies: trophies });
  for (const ghost of (data ?? []) as Ghost[]) {
    const joins = secureRandom(third - second) <= trophies - second;
    if (joins && playable(ghost) && ghost.round <= opponents.length) {
      opponents[ghost.round - 1] = { nickname: ghost.nickname, slots: ghost.slots };
    }
  }
  return opponents;
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) return jsonResponse(req, { error: "Invalid session" }, 401);

    const body = await readJsonBody<StartRunBody>(req, 1024);
    if (!body || (body.mode !== "arena" && body.mode !== "daily")) {
      return jsonResponse(req, { error: "Invalid run mode" }, 400);
    }
    const rules = Number.isInteger(body.rulesVersion) ? RULES[body.rulesVersion] : undefined;
    if (!rules) return jsonResponse(req, { error: "update_required" }, 409);

    const admin = createAdminClient();
    const [profile, progress] = await Promise.all([
      admin.from("profiles").select("trophies").eq("id", user.id).single(),
      admin.from("player_progress").select("state").eq("player_id", user.id).maybeSingle(),
    ]);
    if (profile.error || progress.error) {
      return jsonResponse(req, { error: "Profile unavailable" }, 503);
    }

    const { BALANCE, BOTS } = rules;
    const { trophies } = profile.data;
    const daily = body.mode === "daily";
    const today = getTodayUtcYmd();
    const seed = daily ? rules.getDailyChallengeSeed(today) : secureRandom(2 ** 32);
    const bestTrophies = Math.max(trophies, progress.data?.state.bestTrophies ?? 0);

    // The daily challenge is a shared ranking: the same heroes and opponents for everyone
    const plan = {
      seed,
      units: daily
        ? BALANCE.units.map((u: { id: string }) => u.id)
        : rules.getUnlockedUnitIds(bestTrophies, BALANCE.run.leagues),
      opponents: daily
        ? rules.pickBotOpponents(BOTS, seed, null)
        : await pickArenaOpponents(admin, rules, user.id, seed, trophies),
      config: BALANCE,
    };

    // A new run replaces an unfinished one of the same kind. Runs that players never came back to go
    // along with it, because every plan takes up space in the database.
    const replaced = `and(player_id.eq.${user.id},mode.eq.${body.mode})`;
    await admin
      .from("runs")
      .update({ status: "expired", plan: null })
      .eq("status", "in_progress")
      .or(`${replaced},expires_at.lt.${new Date().toISOString()}`);

    const { data: run, error } = await admin
      .from("runs")
      .insert({
        player_id: user.id,
        mode: body.mode,
        daily_date: daily ? today : null,
        seed,
        rules_version: body.rulesVersion,
        plan,
        wins: 0,
        losses: 0,
        status: "in_progress",
        expires_at: new Date(Date.now() + RUN_LIFETIME_MS).toISOString(),
      })
      .select("id, expires_at")
      .single();
    if (error) return jsonResponse(req, { error: "Failed to initialize run" }, 500);

    return jsonResponse(req, { runId: run.id, expiresAt: run.expires_at, plan });
  } catch (err) {
    console.error("start-run failed", err);
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
