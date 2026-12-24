// Stores anonymous client crash reports. Requires a valid session to deter spam, but never stores who sent it.

import {
  createAdminClient,
  handlePreflight,
  jsonResponse,
  readJsonBody,
  verifyBearerToken,
} from "../_shared/auth.ts";

interface ErrorReport {
  appVersion: string;
  platform: string;
  message: string;
  stack: string;
}

const PLATFORMS = ["android", "ios", "web"];
const clip = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const user = await verifyBearerToken(req.headers.get("Authorization"));
    if (!user) return jsonResponse(req, { error: "Invalid session" }, 401);

    const body = await readJsonBody<ErrorReport>(req, 8192);
    const message = clip(body?.message, 300);
    if (!body || !message || !PLATFORMS.includes(body.platform)) {
      return jsonResponse(req, { error: "Invalid report" }, 400);
    }

    const { data: stored, error } = await createAdminClient().rpc("record_client_error", {
      p_app_version: clip(body.appVersion, 32) || "unknown",
      p_platform: body.platform,
      p_message: message,
      p_stack: clip(body.stack, 2000),
    });
    if (error) return jsonResponse(req, { error: "Could not store report" }, 500);
    return jsonResponse(req, { stored: stored === true });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
