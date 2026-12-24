// Dual-JWT verified account conflict resolver for Guest (Anonymous) -> Existing Permanent Account (Google/Apple).
// Supports:
//  - action: "preview"    -> returns side-by-side summary of both verified profiles
//  - action: "keep_cloud" -> keeps permanent account as-is, cleans up orphan anonymous user
//  - action: "keep_local" -> atomically transfers anonymous account's verified progress onto permanent account & deletes anon user

import {
  createAdminClient,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";

interface ConflictPayload {
  action: "preview" | "keep_cloud" | "keep_local";
  anonAccessToken: string;
  confirmOverwrite?: boolean;
}

interface ProfileSummary {
  nickname: string;
  trophies: number;
  league: string;
  coins: number;
  unlockedThemesCount: number;
  verifiedRunsCount: number;
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    // 1. Verify BOTH JWTs independently via Supabase Auth (never trust client-provided IDs or stats!)
    const targetUser = await verifyBearerToken(req.headers.get("Authorization"));
    if (!targetUser) {
      return jsonResponse(req, { error: "Invalid permanent session" }, 401);
    }

    const body = await readJsonBody<ConflictPayload>(req, 8192);
    if (
      !body ||
      (body.action !== "preview" && body.action !== "keep_cloud" && body.action !== "keep_local") ||
      typeof body.anonAccessToken !== "string" ||
      body.anonAccessToken.length < 20
    ) {
      return jsonResponse(req, { error: "Invalid conflict payload" }, 400);
    }

    const anonUser = await verifyBearerToken(body.anonAccessToken);
    if (!anonUser) {
      return jsonResponse(req, { error: "Invalid anonymous session" }, 401);
    }

    if (anonUser.id === targetUser.id) {
      return jsonResponse(req, { error: "Sessions refer to the same user" }, 400);
    }

    if (anonUser.is_anonymous !== true) {
      return jsonResponse(req, { error: "Source account must be anonymous" }, 403);
    }

    if (targetUser.is_anonymous === true) {
      return jsonResponse(req, { error: "Target account must be permanent" }, 403);
    }

    const admin = createAdminClient();

    if (body.action === "preview") {
      const [{ data: anonProf }, { data: targetProf }, { count: anonRuns }, { count: targetRuns }] =
        await Promise.all([
          admin
            .from("profiles")
            .select("nickname, trophies, league, coins, unlocked_themes")
            .eq("id", anonUser.id)
            .single(),
          admin
            .from("profiles")
            .select("nickname, trophies, league, coins, unlocked_themes")
            .eq("id", targetUser.id)
            .single(),
          admin
            .from("runs")
            .select("id", { count: "exact", head: true })
            .eq("player_id", anonUser.id)
            .eq("verified", true),
          admin
            .from("runs")
            .select("id", { count: "exact", head: true })
            .eq("player_id", targetUser.id)
            .eq("verified", true),
        ]);

      if (!anonProf || !targetProf) {
        return jsonResponse(req, { error: "Profiles not found" }, 404);
      }

      const localSummary: ProfileSummary = {
        nickname: anonProf.nickname,
        trophies: anonProf.trophies,
        league: anonProf.league,
        coins: anonProf.coins,
        unlockedThemesCount: Array.isArray(anonProf.unlocked_themes)
          ? anonProf.unlocked_themes.length
          : 1,
        verifiedRunsCount: anonRuns ?? 0,
      };

      const cloudSummary: ProfileSummary = {
        nickname: targetProf.nickname,
        trophies: targetProf.trophies,
        league: targetProf.league,
        coins: targetProf.coins,
        unlockedThemesCount: Array.isArray(targetProf.unlocked_themes)
          ? targetProf.unlocked_themes.length
          : 1,
        verifiedRunsCount: targetRuns ?? 0,
      };

      return jsonResponse(req, { local: localSummary, cloud: cloudSummary });
    }

    if (body.action === "keep_cloud") {
      await admin.rpc("svc_anonymize_user_ghosts", { p_user_id: anonUser.id });
      await admin.rpc("svc_record_audit", {
        p_actor_user_id: anonUser.id,
        p_target_user_id: targetUser.id,
        p_event_type: "conflict_kept_cloud",
        p_metadata: {},
      });

      // Sign out and delete orphan anonymous user cleanly
      await admin.auth.admin.signOut(anonUser.id, "global").catch(() => {});
      await admin.auth.admin.deleteUser(anonUser.id).catch(() => {});

      const { data: cloudProfile } = await admin
        .from("profiles")
        .select("*")
        .eq("id", targetUser.id)
        .single();

      return jsonResponse(req, { resolved: "keep_cloud", profile: cloudProfile });
    }

    // action === "keep_local"
    if (body.confirmOverwrite !== true) {
      return jsonResponse(req, { error: "Explicit overwrite confirmation required" }, 400);
    }

    const { data: transferred, error: transferErr } = await admin.rpc(
      "svc_transfer_anon_to_target",
      {
        p_anon_user_id: anonUser.id,
        p_target_user_id: targetUser.id,
      }
    );

    if (transferErr || !transferred) {
      return jsonResponse(req, { error: "Failed to transfer progress" }, 500);
    }

    // Runs before the guest account is deleted: its collection would be deleted with it
    const { error: progressErr } = await admin.rpc("svc_transfer_progress", {
      p_anon_user_id: anonUser.id,
      p_target_user_id: targetUser.id,
    });
    if (progressErr) {
      return jsonResponse(req, { error: "Failed to transfer progress" }, 500);
    }

    // Revoke & remove the orphan anonymous account
    await admin.auth.admin.signOut(anonUser.id, "global").catch(() => {});
    await admin.auth.admin.deleteUser(anonUser.id).catch(() => {});

    return jsonResponse(req, { resolved: "keep_local", profile: transferred });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
