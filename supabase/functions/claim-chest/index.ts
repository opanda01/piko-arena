// Atomic chest reward claim for a verified run (idempotent via FOR UPDATE row lock).

import {
  createAdminClient,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";

interface ClaimChestPayload {
  runId: string;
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

    const body = await readJsonBody<ClaimChestPayload>(req, 2048);
    if (!body || typeof body.runId !== "string" || !UUID_RE.test(body.runId)) {
      return jsonResponse(req, { error: "Invalid runId" }, 400);
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("svc_claim_run_chest", {
      p_user_id: user.id,
      p_run_id: body.runId,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      return jsonResponse(req, { error: "Verified run not found" }, 404);
    }

    const row = data[0] as {
      already_claimed: boolean;
      coins_added: number;
      new_coins: number;
    };

    return jsonResponse(req, {
      alreadyClaimed: row.already_claimed,
      coinsAdded: row.coins_added,
      newCoins: row.new_coins,
    });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
