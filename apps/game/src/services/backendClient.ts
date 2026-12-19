import {
  selectOpponentLineup,
  type BotLineupEntry,
  type RunHistoryEntry,
  type SlotUnit,
} from "@piko-arena/core";

const AUTH_STORAGE_KEY = "piko_arena_sb_session_v1";

interface StoredSession {
  accessToken: string;
  userId: string;
}

export interface RemoteVerifyResponse {
  verified: boolean;
  trophyDelta: number;
  newTrophies: number;
  coinsEarned: number;
}

/**
 * Lightweight Supabase REST/Auth/Edge client with zero extra bundle bloat.
 * - Uses modern Supabase publishable key (`sb_publishable_...`) via `apikey` header.
 * - Connects live `match_ghost_opponent` RPC immediately once URL + key are set.
 * - Enables anonymous session & server-side `verify-run` automatically when Anonymous Sign-Ins is enabled.
 */
class BackendClient {
  private readonly url: string;
  private readonly anonKey: string;
  private session: StoredSession | null = null;
  public online = false;
  public authenticated = false;
  private listeners = new Set<() => void>();

  constructor() {
    this.url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
    this.anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";
    this.loadStoredSession();
  }

  public onStatusChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  public isConfigured(): boolean {
    return this.url.length > 0 && this.anonKey.length > 0;
  }

  private loadStoredSession(): void {
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        this.session = JSON.parse(raw) as StoredSession;
        this.authenticated = true;
      }
    } catch {
      this.session = null;
    }
  }

  private saveSession(s: StoredSession): void {
    this.session = s;
    this.authenticated = true;
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Ignore storage errors
    }
  }

  public async initAnonymousSession(nickname: string): Promise<boolean> {
    if (!this.isConfigured()) {
      this.online = false;
      return false;
    }
    try {
      // 1. Verify live REST connectivity via public read-only balance_config
      const ping = await fetch(`${this.url}/rest/v1/balance_config?select=version&active=eq.true`, {
        headers: { apikey: this.anonKey },
      });
      this.online = ping.ok;

      // 2. Attempt Supabase Anonymous Sign-In (requires Anonymous Sign-Ins enabled in Dashboard)
      if (this.online && !this.session) {
        const res = await fetch(`${this.url}/auth/v1/signup`, {
          method: "POST",
          headers: {
            apikey: this.anonKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ data: { nickname } }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            access_token?: string;
            user?: { id?: string };
          };
          if (json.access_token && json.user?.id) {
            this.saveSession({ accessToken: json.access_token, userId: json.user.id });
          }
        }
      }
      this.notify();
      return this.online;
    } catch {
      this.online = false;
      this.notify();
      return false;
    }
  }

  /** Fetches a real player ghost or seeded bot from live Supabase RPC if online, otherwise local bots. */
  public async matchOpponent(
    round: number,
    trophies: number,
    balanceVersion: number,
    fallbackBots: readonly BotLineupEntry[],
    seed: number
  ): Promise<BotLineupEntry> {
    if (this.online) {
      try {
        const headers: Record<string, string> = {
          apikey: this.anonKey,
          "Content-Type": "application/json",
        };
        if (this.session?.accessToken) {
          headers.Authorization = `Bearer ${this.session.accessToken}`;
        }
        const res = await fetch(`${this.url}/rest/v1/rpc/match_ghost_opponent`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            p_round: round,
            p_trophies: trophies,
            p_balance_version: balanceVersion,
            p_exclude_player: this.session?.userId ?? null,
          }),
        });
        if (res.ok) {
          const rows = (await res.json()) as Array<{
            id: string;
            nickname: string;
            round: number;
            trophies: number;
            lineup: { slots: (SlotUnit | null)[] };
          }>;
          const match = rows[0];
          if (match && Array.isArray(match.lineup?.slots)) {
            return {
              id: match.id,
              round: match.round,
              trophies: match.trophies,
              nickname: match.nickname,
              slots: match.lineup.slots,
            };
          }
        }
      } catch {
        // Fallback silently to local bots
      }
    }
    return selectOpponentLineup(fallbackBots, round, trophies, seed);
  }

  /** Submits a finished run to `verify-run` Edge Function for deterministic anti-cheat validation. */
  public async submitVerifiedRun(params: {
    mode: "arena" | "daily";
    dailyDate?: string;
    seed: number;
    balanceVersion: number;
    nickname: string;
    history: readonly RunHistoryEntry[];
  }): Promise<RemoteVerifyResponse | null> {
    if (!this.online || !this.session) return null;
    try {
      const res = await fetch(`${this.url}/functions/v1/verify-run`, {
        method: "POST",
        headers: {
          apikey: this.anonKey,
          Authorization: `Bearer ${this.session.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: params.mode,
          dailyDate: params.dailyDate,
          seed: params.seed,
          balanceVersion: params.balanceVersion,
          nickname: params.nickname,
          rounds: params.history.map((h) => ({
            round: h.round,
            opponentName: h.opponentName,
            playerSlots: h.playerSlots,
            opponentSlots: h.opponentSlots,
            clientHash: h.hash,
          })),
        }),
      });
      if (!res.ok) return null;
      return (await res.json()) as RemoteVerifyResponse;
    } catch {
      return null;
    }
  }
}

export const backendClient = new BackendClient();
