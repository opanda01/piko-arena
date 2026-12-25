// Adds one to an anonymous daily total. It takes no session on purpose: the first battle comes before any
// account exists, and players who leave during it are exactly the ones worth counting.

import { createAdminClient, handlePreflight, jsonResponse, readJsonBody } from "../_shared/auth.ts";

interface StatBody {
  installDay: string;
  event: string;
  value: string;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

Deno.serve(async (req: Request) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  try {
    const body = await readJsonBody<StatBody>(req, 256);
    if (
      !body ||
      typeof body.installDay !== "string" ||
      !DAY_RE.test(body.installDay) ||
      typeof body.event !== "string" ||
      typeof body.value !== "string"
    ) {
      return jsonResponse(req, { error: "Invalid stat" }, 400);
    }
    const { data, error } = await createAdminClient().rpc("count_play_stat", {
      p_install_day: body.installDay,
      p_event: body.event,
      p_value: body.value,
    });
    if (error) return jsonResponse(req, { error: "Could not count" }, 500);
    return jsonResponse(req, { counted: data === true });
  } catch {
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
