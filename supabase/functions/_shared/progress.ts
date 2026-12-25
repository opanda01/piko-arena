import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { normalizeProgress } from "../verify-run/core.js";

export interface LoadedProgress {
  // deno-lint-ignore no-explicit-any
  state: any;
  coins: number;
  themes: string[];
}

export interface ProgressChange {
  state: unknown;
  coinsDelta?: number;
  newThemes?: string[];
}

const MAX_ATTEMPTS = 4;

/**
 * Reads, changes and saves a player's progress. `change` returns null to stop without saving, and
 * may run more than once because it is repeated when another request saved first.
 */
export async function updateProgress(
  admin: SupabaseClient,
  userId: string,
  change: (current: LoadedProgress) => ProgressChange | null
): Promise<{ state: unknown; coins: number; themes: string[] } | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const [profileRes, progressRes] = await Promise.all([
      admin.from("profiles").select("coins, trophies, unlocked_themes").eq("id", userId).single(),
      admin.from("player_progress").select("state, version").eq("player_id", userId).maybeSingle(),
    ]);
    if (profileRes.error || progressRes.error) throw new Error("Progress could not be loaded");

    const profile = profileRes.data;
    const state = normalizeProgress(progressRes.data?.state);
    // Players from before the trophy road start with the trophies they already have
    state.bestTrophies = Math.max(state.bestTrophies, profile.trophies);

    const next = change({ state, coins: profile.coins, themes: profile.unlocked_themes });
    if (!next) return null;

    const { data, error } = await admin.rpc("svc_save_progress", {
      p_user_id: userId,
      p_expected_version: progressRes.data?.version ?? 0,
      p_state: next.state,
      p_coins_delta: next.coinsDelta ?? 0,
      p_new_themes: next.newThemes ?? [],
    });
    if (error) throw new Error("Progress could not be saved");
    const row = data?.[0];
    if (row?.saved) return { state: next.state, coins: row.coins, themes: row.unlocked_themes };
  }
  throw new Error("Progress is busy");
}

/** Unbiased random integer in [0, max). */
export function secureRandom(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0]! >= limit);
  return buf[0]! % max;
}
