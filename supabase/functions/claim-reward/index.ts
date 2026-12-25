// Collects a trophy road step, quest, box, gift or level reward, and buys or equips cosmetics.
// All rules come from packages/core; this function only supplies trusted inputs and saves.

import { applyClaim } from "../_shared/rules/index.ts";
import {
  createAdminClient,
  getTodayUtcYmd,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";
import { secureRandom, updateProgress } from "../_shared/progress.ts";

interface ClaimBody {
  claim?: { type?: unknown; id?: unknown; slot?: unknown };
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) return jsonResponse(req, { error: "Invalid session" }, 401);

    const claim = (await readJsonBody<ClaimBody>(req, 1024))?.claim;
    if (!claim || typeof claim.type !== "string") {
      return jsonResponse(req, { error: "Invalid claim" }, 400);
    }
    const request = {
      type: claim.type,
      id: String(claim.id ?? ""),
      slot: Number(claim.slot ?? 0),
    };

    // deno-lint-ignore no-explicit-any
    let outcome: any = null;
    const saved = await updateProgress(createAdminClient(), user.id, ({ state, coins, themes }) => {
      outcome = applyClaim(state, request, {
        ymd: getTodayUtcYmd(),
        coins,
        themes,
        random: secureRandom,
      });
      return outcome.ok ? outcome : null;
    });

    if (!saved) return jsonResponse(req, { error: outcome.reason }, 409);
    return jsonResponse(req, {
      state: saved.state,
      coins: saved.coins,
      unlockedThemes: saved.themes,
      rewards: outcome.rewards,
      boxRarity: outcome.boxRarity ?? null,
    });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
