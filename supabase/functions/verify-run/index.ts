// Supabase Edge Function (Deno): Server-side deterministic run verification.
// Replays the entire run using the exact same @piko-arena/core TypeScript simulator!

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  applyTrophyDeltaWithFloor,
  computeChestReward,
  getTrophyDeltaForRun,
  simulateBattle,
  type BalanceConfig,
  type SlotUnit,
} from "../../../packages/core/src/index.ts";

interface RoundSubmission {
  round: number;
  opponentName: string;
  playerSlots: (SlotUnit | null)[];
  opponentSlots: (SlotUnit | null)[];
  clientHash: string;
}

interface VerifyRunPayload {
  mode: "arena" | "daily";
  dailyDate?: string;
  seed: number;
  balanceVersion: number;
  nickname: string;
  rounds: RoundSubmission[];
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller JWT via anon client
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const payload = (await req.json()) as VerifyRunPayload;

    // Load authoritative balance config from DB
    const { data: balRow, error: balErr } = await admin
      .from("balance_config")
      .select("data")
      .eq("version", payload.balanceVersion)
      .single();

    if (balErr || !balRow) {
      return new Response(JSON.stringify({ error: "Unknown balance version" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const cfg = balRow.data as BalanceConfig;

    // Deterministically replay every round on the server
    let wins = 0;
    let losses = 0;
    let hashMismatches = 0;

    for (const r of payload.rounds) {
      const battleSeed = (payload.seed ^ Math.imul(r.round, 0x27d4eb2d)) >>> 0;
      const res = simulateBattle(
        { slots: r.playerSlots },
        { slots: r.opponentSlots },
        battleSeed,
        cfg
      );
      if (res.hash !== r.clientHash) {
        hashMismatches += 1;
      }
      if (res.winner === "A") wins += 1;
      else if (res.winner === "B") losses += 1;
    }

    const verified = hashMismatches === 0;
    if (!verified) {
      return new Response(
        JSON.stringify({ verified: false, error: "Battle hash verification failed" }),
        {
          status: 422,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    // Load or initialize profile
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    const currentTrophies = existingProfile?.trophies ?? 0;
    const currentCoins = existingProfile?.coins ?? 0;
    const delta = payload.mode === "arena" ? getTrophyDeltaForRun(wins, cfg) : 0;
    const applied = applyTrophyDeltaWithFloor(currentTrophies, delta, cfg.run.leagues);
    const chest = computeChestReward(wins);

    await admin.from("profiles").upsert({
      id: user.id,
      nickname: payload.nickname,
      trophies: applied.newTrophies,
      league: applied.newLeague.id,
      coins: currentCoins + chest.coins,
      updated_at: new Date().toISOString(),
    });

    await admin.from("runs").insert({
      player_id: user.id,
      mode: payload.mode,
      daily_date: payload.mode === "daily" ? payload.dailyDate : null,
      seed: payload.seed,
      balance_version: payload.balanceVersion,
      wins,
      losses,
      trophy_delta: delta,
      coins_earned: chest.coins,
      verified: true,
    });

    // Save verified player lineups into async PvP ghost pool!
    if (payload.mode === "arena" && payload.rounds.length > 0) {
      const ghostRows = payload.rounds.map((r) => ({
        player_id: user.id,
        nickname: payload.nickname,
        round: r.round,
        trophies: applied.newTrophies,
        balance_version: payload.balanceVersion,
        is_bot: false,
        lineup: { slots: r.playerSlots },
      }));
      await admin.from("ghost_lineups").insert(ghostRows);
    }

    return new Response(
      JSON.stringify({
        verified: true,
        wins,
        losses,
        trophyDelta: delta,
        newTrophies: applied.newTrophies,
        newLeague: applied.newLeague.id,
        coinsEarned: chest.coins,
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
