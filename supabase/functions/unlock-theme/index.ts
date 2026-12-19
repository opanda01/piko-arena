// Server-authoritative cosmetic theme unlock & equip (ACID FOR UPDATE row lock prevents double spend).

import {
  createAdminClient,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";

// Authoritative server-side price table matching @piko-arena/core ARENA_THEMES
const THEME_COSTS: Record<string, number> = {
  meadow: 0,
  autumn: 180,
  frost: 360,
  volcano: 450,
  sakura: 520,
  galaxy: 680,
};

interface UnlockThemePayload {
  themeId: string;
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) {
      return jsonResponse(req, { error: "Invalid session" }, 401);
    }

    const body = await readJsonBody<UnlockThemePayload>(req, 2048);
    if (!body || typeof body.themeId !== "string" || !(body.themeId in THEME_COSTS)) {
      return jsonResponse(req, { error: "Unknown themeId" }, 400);
    }

    const cost = THEME_COSTS[body.themeId]!;
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("svc_unlock_player_theme", {
      p_user_id: user.id,
      p_theme_id: body.themeId,
      p_cost: cost,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      return jsonResponse(req, { error: "Failed to process theme unlock" }, 500);
    }

    const row = data[0] as {
      outcome: "equipped" | "unlocked" | "insufficient_coins";
      new_coins: number;
      unlocked_themes: string[];
      active_theme: string;
    };

    return jsonResponse(req, {
      outcome: row.outcome,
      coins: row.new_coins,
      unlockedThemes: row.unlocked_themes,
      activeTheme: row.active_theme,
    });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
