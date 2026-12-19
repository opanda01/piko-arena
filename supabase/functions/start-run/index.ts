// Server-authoritative run starter: issues a unique runId + seed so verify-run prevents replay attacks.

import {
  computeDailySeed,
  createAdminClient,
  getTodayUtcYmd,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";

interface StartRunPayload {
  mode: "arena" | "daily";
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) {
      return jsonResponse(req, { error: "Invalid session" }, 401);
    }

    const body = await readJsonBody<StartRunPayload>(req, 4096);
    if (!body || (body.mode !== "arena" && body.mode !== "daily")) {
      return jsonResponse(req, { error: "Invalid run mode" }, 400);
    }

    const admin = createAdminClient();

    // Load active balance version from authoritative DB
    const { data: balRow, error: balErr } = await admin
      .from("balance_config")
      .select("version")
      .eq("active", true)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (balErr || !balRow) {
      return jsonResponse(req, { error: "Active balance config unavailable" }, 503);
    }

    // Expire any stale in-progress runs for this player
    await admin
      .from("runs")
      .update({ status: "expired" })
      .eq("player_id", user.id)
      .eq("status", "in_progress");

    const today = getTodayUtcYmd();
    const randomBytes = new Uint32Array(1);
    crypto.getRandomValues(randomBytes);
    const seed = body.mode === "daily" ? computeDailySeed(today) : randomBytes[0]!;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { data: created, error: insertErr } = await admin
      .from("runs")
      .insert({
        player_id: user.id,
        mode: body.mode,
        daily_date: body.mode === "daily" ? today : null,
        seed,
        balance_version: balRow.version,
        wins: 0,
        losses: 0,
        trophy_delta: 0,
        coins_earned: 0,
        verified: false,
        status: "in_progress",
        chest_claimed: false,
        expires_at: expiresAt,
      })
      .select("id, mode, daily_date, seed, balance_version, expires_at")
      .single();

    if (insertErr || !created) {
      return jsonResponse(req, { error: "Failed to initialize run" }, 500);
    }

    return jsonResponse(req, {
      runId: created.id,
      mode: created.mode,
      dailyDate: created.daily_date,
      seed: Number(created.seed),
      balanceVersion: created.balance_version,
      expiresAt: created.expires_at,
    });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
