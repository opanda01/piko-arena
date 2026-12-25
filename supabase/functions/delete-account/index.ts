// App Store Guideline 5.1.1(v) & Google Play compliant permanent account deletion.
// 1. Verifies caller JWT + explicit confirmation string
// 2. Revokes Apple Sign-In token via Apple REST API if configured & present
// 3. Signs out all active sessions globally
// 4. Anonymizes ghost_lineups & records zero-PII audit event
// 5. Permanently deletes auth.users row (cascades profiles & runs)
// 6. Clears the account from the log of the sign-in system, which names the email address

import {
  createAdminClient,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";

interface DeleteAccountPayload {
  confirm: string;
}

async function revokeAppleTokenIfPresent(
  admin: ReturnType<typeof createAdminClient>,
  userId: string
): Promise<void> {
  const clientId = Deno.env.get("APPLE_CLIENT_ID");
  const clientSecret = Deno.env.get("APPLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) return;

  // Query private.apple_tokens via schema option (service_role only)
  const { data } = await admin
    .schema("private")
    .from("apple_tokens")
    .select("encrypted_refresh_token")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data?.encrypted_refresh_token) return;

  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    token: data.encrypted_refresh_token,
    token_type_hint: "refresh_token",
  });

  await fetch("https://appleid.apple.com/auth/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  }).catch(() => {
    // Best-effort revocation; still proceed with account deletion
  });
}

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) {
      return jsonResponse(req, { error: "Invalid session" }, 401);
    }

    const body = await readJsonBody<DeleteAccountPayload>(req, 2048);
    if (!body || body.confirm !== "DELETE") {
      return jsonResponse(req, { error: "Deletion confirmation required" }, 400);
    }

    const admin = createAdminClient();

    // 1. Revoke Apple Sign-In token when applicable
    const hasApple = Array.isArray(user.identities)
      ? user.identities.some((id) => id.provider === "apple")
      : user.app_metadata?.provider === "apple";
    if (hasApple) {
      await revokeAppleTokenIfPresent(admin, user.id);
    }

    // 2. Anonymize ghost lineups so matchmaking pool remains healthy without user linkage
    await admin.rpc("svc_anonymize_user_ghosts", { p_user_id: user.id });

    // 3. Record zero-PII audit entry
    await admin.rpc("svc_record_audit", {
      p_actor_user_id: user.id,
      p_target_user_id: user.id,
      p_event_type: "account_deleted",
      p_metadata: { was_anonymous: user.is_anonymous === true },
    });

    // 4. Revoke all active sessions globally before deletion
    await admin.auth.admin.signOut(user.id, "global").catch(() => {});

    // 5. Permanently delete auth user (ON DELETE CASCADE removes profiles, runs, apple_tokens)
    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) {
      return jsonResponse(req, { error: "Failed to delete account" }, 500);
    }

    // 6. Last, because the deletion itself is logged too
    const { error: logErr } = await admin.rpc("svc_forget_sign_ins", { p_user_id: user.id });
    if (logErr) console.error(`Sign-in records of a deleted account remain: ${logErr.message}`);

    return jsonResponse(req, { deleted: true });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
