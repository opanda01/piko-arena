import {
  createClient,
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import {
  ARENA_THEMES,
  RULES_VERSION,
  type ArenaThemeId,
  type Claim,
  type ProgressState,
  type Rarity,
  type Reward,
  type RunAction,
  type RunPlan,
} from "@piko-arena/core";
import { createAuthStorage } from "./authStorage.js";
import {
  chooseGoogleAccount,
  forgetGoogleAccount,
  hasGoogleSignIn,
  SignInError,
} from "./googleSignIn.js";

const AUTH_STORAGE_KEY = "piko_arena_sb_auth_v2";

export type AgeBracket = "unknown" | "under_13" | "13_plus";

export interface ServerProfile {
  id: string;
  nickname: string;
  trophies: number;
  league: string;
  coins: number;
  unlocked_themes: ArenaThemeId[];
  active_theme: ArenaThemeId;
  locale: "tr" | "en";
  age_bracket: AgeBracket;
  age_gate_verified_at: string | null;
}

/** A run as the server has prepared it. */
export interface ServerRun {
  runId: string;
  expiresAt: string;
  plan: RunPlan;
}

/** What the server saw when it played the run again. */
export interface ServerRunResult {
  wins: number;
  losses: number;
  trophyDelta: number;
  previousTrophies: number;
  newTrophies: number;
  dailyBestWins: number;
  /** Null when it could not be saved; the trophies count all the same. */
  progress: unknown;
}

export interface ClaimRewardResponse {
  state: ProgressState;
  coins: number;
  unlockedThemes: ArenaThemeId[];
  rewards: Reward[];
  boxRarity: Rarity | null;
}

export interface ClaimChestResponse {
  alreadyClaimed: boolean;
  coinsAdded: number;
  newCoins: number;
}

export interface UnlockThemeResponse {
  outcome: "equipped" | "unlocked" | "insufficient_coins";
  coins: number;
  unlockedThemes: ArenaThemeId[];
  activeTheme: ArenaThemeId;
}

export interface TrophyLeaderboardEntry {
  rank: number;
  nickname: string;
  trophies: number;
  league: string;
  isSelf: boolean;
}

export interface ConflictProfileSummary {
  nickname: string;
  trophies: number;
  league: string;
  coins: number;
  unlockedThemesCount: number;
  verifiedRunsCount: number;
}

/** The guest's game on this phone next to the one the Google account already has. */
export interface ConflictPreview {
  local: ConflictProfileSummary;
  cloud: ConflictProfileSummary;
}

export interface LoadedAccount {
  profile: ServerProfile;
  todayDailyBest: number;
}

export type BootstrapResult =
  | ({ status: "ready" } & LoadedAccount)
  | { status: "needs_age_gate" }
  | { status: "unconfigured" }
  | { status: "offline" };

/**
 * Official `@supabase/supabase-js` client wrapper for Piko Arena.
 * - Uses modern Publishable Key (`VITE_SUPABASE_PUBLISHABLE_KEY`) with legacy `VITE_SUPABASE_ANON_KEY` fallback.
 * - Automatic refresh token rotation & Capacitor-ready secure session storage.
 * - Strictly server-authoritative: zero direct client writes to economy columns.
 */
class BackendClient {
  private readonly url: string;
  private readonly publishableKey: string;
  private readonly client: SupabaseClient | null;

  public online = false;
  /** Whether Sign in with Google is switched on at the server. */
  private googleEnabled = false;
  /**
   * Signed in to the Google account a guest wants to use although it has a game already. The guest
   * stays signed in on the main client until the player has chosen between the two games.
   */
  private otherAccount: SupabaseClient | null = null;
  public user: User | null = null;
  public session: Session | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    this.url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
    this.publishableKey =
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
      "";

    if (this.isConfigured()) {
      this.client = createClient(this.url, this.publishableKey, {
        auth: {
          storage: createAuthStorage(),
          storageKey: AUTH_STORAGE_KEY,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      });

      this.client.auth.onAuthStateChange((_event, nextSession) => {
        this.session = nextSession;
        this.user = nextSession?.user ?? null;
        this.notify();
      });
    } else {
      this.client = null;
    }
  }

  public isConfigured(): boolean {
    return this.url.length > 0 && this.publishableKey.length > 0;
  }

  public onStatusChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  public isAnonymous(): boolean {
    if (!this.user) return true;
    return this.user.is_anonymous === true;
  }

  /** The address of the Google account that keeps this game; null for guests. */
  public getGoogleEmail(): string | null {
    return this.isAnonymous() ? null : (this.user?.email ?? null);
  }

  public canUseGoogle(): boolean {
    return this.googleEnabled && hasGoogleSignIn();
  }

  /** Answers from device storage only, so the first screen never waits for the network. */
  public async isReturningPlayer(): Promise<boolean> {
    return (await createAuthStorage().getItem(AUTH_STORAGE_KEY)) !== null;
  }

  private async invokeFunction<T>(
    name: string,
    body: unknown,
    client = this.client
  ): Promise<{ data: T | null; status: number; error?: string }> {
    if (!client) return { data: null, status: 0, error: "Not configured" };

    // Ensure token is fresh before invoking Edge Functions
    const { data: sessData } = await client.auth.getSession();
    let accessToken = sessData.session?.access_token;
    if (!accessToken) {
      const { data: refreshed } = await client.auth.refreshSession();
      accessToken = refreshed.session?.access_token;
    }
    if (!accessToken) {
      return { data: null, status: 401, error: "Not authenticated" };
    }

    try {
      const res = await fetch(`${this.url}/functions/v1/${name}`, {
        method: "POST",
        headers: {
          apikey: this.publishableKey,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
      if (!res.ok) {
        return { data: null, status: res.status, error: json?.error ?? `HTTP ${res.status}` };
      }
      return { data: json as T, status: res.status };
    } catch {
      return { data: null, status: 0, error: "Network error" };
    }
  }

  /** Works without an account: the first battle comes before one exists. Returns false to retry later. */
  public async countPlayStat(stat: { installDay: string; event: string; value: string }): Promise<boolean> {
    if (!this.client) return false;
    try {
      const res = await fetch(`${this.url}/functions/v1/count-stat`, {
        method: "POST",
        headers: { apikey: this.publishableKey, "Content-Type": "application/json" },
        body: JSON.stringify(stat),
        keepalive: true,
      });
      return res.ok || res.status === 400;
    } catch {
      return false;
    }
  }

  /** Best effort: a failed report is dropped, never retried and never surfaced to the player. */
  public async reportClientError(payload: {
    appVersion: string;
    platform: string;
    message: string;
    stack: string;
  }): Promise<void> {
    if (!this.online || !this.session) return;
    try {
      await this.invokeFunction("report-client-error", payload);
    } catch {
      // Reporting must never raise another error
    }
  }

  /** Checks the connection, then loads the account of this phone if there is one. */
  public async bootstrap(todayYmd: string): Promise<BootstrapResult> {
    if (!this.client) {
      this.online = false;
      return { status: "unconfigured" };
    }

    try {
      this.online = await this.connect();
      if (!this.online) {
        this.notify();
        return { status: "offline" };
      }

      const { data: sessionData, error: sessionErr } = await this.client.auth.getSession();
      if (sessionErr) {
        return { status: "offline" };
      }

      this.session = sessionData.session;
      this.user = sessionData.session?.user ?? null;

      // A new phone: the welcome dialog comes before the account
      if (!this.session || !this.user) {
        this.notify();
        return { status: "needs_age_gate" };
      }

      // Verify user token against Supabase Auth server (handles deleted/revoked users!)
      const { data: verifiedUser, error: userErr } = await this.client.auth.getUser();
      // Only the server may say that an account is gone. Signing out because of a bad connection
      // would throw away a guest's progress for good.
      const isGone =
        isAuthSessionMissingError(userErr) ||
        (isAuthApiError(userErr) && [401, 403, 404].includes(userErr.status));
      if (userErr && !isGone) {
        return { status: "offline" };
      }
      if (isGone || !verifiedUser.user) {
        await this.client.auth.signOut({ scope: "local" }).catch(() => {});
        this.session = null;
        this.user = null;
        this.notify();
        return { status: "needs_age_gate" };
      }
      this.user = verifiedUser.user;

      const profile = await this.fetchProfile();
      if (!profile) {
        return { status: "offline" };
      }

      if (profile.age_bracket === "unknown") {
        this.notify();
        return { status: "needs_age_gate" };
      }

      const todayDailyBest = await this.fetchTodayDailyBest(todayYmd);
      this.notify();
      return { status: "ready", profile, todayDailyBest };
    } catch {
      this.online = false;
      this.notify();
      return { status: "offline" };
    }
  }

  /** Reaches the server and learns whether it offers Sign in with Google. */
  private async connect(): Promise<boolean> {
    const res = await fetch(`${this.url}/auth/v1/settings`, {
      headers: { apikey: this.publishableKey },
    });
    if (!res.ok) return false;
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    this.googleEnabled = settings.external?.google === true;
    return true;
  }

  /** The answer to the age question. Starts a guest account if there is none yet. */
  public async completeAgeGate(
    bracket: "under_13" | "13_plus",
    locale: "tr" | "en",
    todayYmd: string
  ): Promise<LoadedAccount | null> {
    if (!this.client) return null;

    if (!this.session) {
      const { data, error } = await this.client.auth.signInAnonymously({
        options: { data: { locale } },
      });
      if (error || !data.session || !data.user) return null;
      this.session = data.session;
      this.user = data.user;
    }

    const { data: profData, error: rpcErr } = await this.client.rpc("set_age_bracket", {
      p_bracket: bracket,
    });
    if (rpcErr || !profData) return null;

    let profile = this.normalizeProfile(profData as Record<string, unknown>);
    // Google does not tell the server which language the player speaks
    if (profile.locale !== locale && (await this.updatePreferences({ locale }))) {
      await this.rerollNickname();
      profile = (await this.fetchProfile()) ?? profile;
    }
    const todayDailyBest = await this.fetchTodayDailyBest(todayYmd);
    this.notify();
    return { profile, todayDailyBest };
  }

  public async fetchProfile(): Promise<ServerProfile | null> {
    if (!this.client || !this.user) return null;
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("id", this.user.id)
      .single();
    if (error || !data) return null;
    return this.normalizeProfile(data as Record<string, unknown>);
  }

  public async fetchTodayDailyBest(ymd: string): Promise<number> {
    if (!this.client || !this.user) return 0;
    const { data, error } = await this.client.rpc("get_my_daily_best", { p_date: ymd });
    if (error || typeof data !== "number") return 0;
    return data;
  }

  private normalizeProfile(row: Record<string, unknown>): ServerProfile {
    const validThemes: ArenaThemeId[] = ARENA_THEMES.map((theme) => theme.id);
    const rawThemes: ArenaThemeId[] = Array.isArray(row.unlocked_themes)
      ? row.unlocked_themes.filter(
          (item): item is ArenaThemeId =>
            typeof item === "string" && validThemes.includes(item as ArenaThemeId)
        )
      : ["meadow"];
    const unlocked: ArenaThemeId[] = rawThemes.length > 0 ? rawThemes : ["meadow"];
    const active: ArenaThemeId =
      typeof row.active_theme === "string" && unlocked.includes(row.active_theme as ArenaThemeId)
        ? (row.active_theme as ArenaThemeId)
        : "meadow";

    return {
      id: String(row.id),
      nickname: typeof row.nickname === "string" ? row.nickname : "Piko",
      trophies: typeof row.trophies === "number" ? row.trophies : 0,
      league: typeof row.league === "string" ? row.league : "bronz",
      coins: typeof row.coins === "number" ? row.coins : 0,
      unlocked_themes: unlocked,
      active_theme: active,
      locale: row.locale === "en" ? "en" : "tr",
      age_bracket:
        row.age_bracket === "under_13" || row.age_bracket === "13_plus" ? row.age_bracket : "unknown",
      age_gate_verified_at:
        typeof row.age_gate_verified_at === "string" ? row.age_gate_verified_at : null,
    };
  }

  public async updatePreferences(prefs: {
    activeTheme?: ArenaThemeId;
    locale?: "tr" | "en";
  }): Promise<ServerProfile | null> {
    if (!this.client || !this.user) return null;
    const { data, error } = await this.client.rpc("update_player_preferences", {
      p_active_theme: prefs.activeTheme ?? null,
      p_locale: prefs.locale ?? null,
    });
    if (error || !data) return null;
    return this.normalizeProfile(data as Record<string, unknown>);
  }

  /** The server picks the name, so nobody can put free text in front of other players. */
  public async rerollNickname(): Promise<string | null> {
    if (!this.client || !this.user) return null;
    const { data } = await this.client.rpc("reroll_nickname");
    return typeof data === "string" ? data : null;
  }

  public async startRun(
    mode: "arena" | "daily"
  ): Promise<{ run: ServerRun | null; updateRequired: boolean }> {
    const res = await this.invokeFunction<ServerRun>("start-run", {
      mode,
      rulesVersion: RULES_VERSION,
    });
    return { run: res.data, updateRequired: res.error === "update_required" };
  }

  /** Asking again is safe: the server counts a run once and then repeats its answer. */
  public async finishRun(
    runId: string,
    actions: readonly RunAction[]
  ): Promise<{ result: ServerRunResult | null; status: number }> {
    const res = await this.invokeFunction<ServerRunResult>("verify-run", { runId, actions });
    return { result: res.data, status: res.status };
  }

  /** Raw saved progress, or null for a new player. */
  public async fetchProgress(): Promise<unknown> {
    if (!this.client || !this.user) return null;
    const { data } = await this.client
      .from("player_progress")
      .select("state")
      .eq("player_id", this.user.id)
      .maybeSingle();
    return data?.state ?? null;
  }

  public async claimReward(claim: Claim): Promise<ClaimRewardResponse | null> {
    const res = await this.invokeFunction<ClaimRewardResponse>("claim-reward", { claim });
    return res.data;
  }

  public async claimRunChest(runId: string): Promise<ClaimChestResponse | null> {
    const res = await this.invokeFunction<ClaimChestResponse>("claim-chest", { runId });
    return res.data;
  }

  public async unlockTheme(themeId: ArenaThemeId): Promise<UnlockThemeResponse | null> {
    if (!this.client || !this.online) return null;
    const { data, error } = await this.client.rpc("unlock_or_equip_theme", {
      p_theme_id: themeId,
    });
    if (error || !Array.isArray(data) || data.length === 0) {
      return null;
    }
    const row = data[0] as {
      outcome: "equipped" | "unlocked" | "insufficient_coins";
      coins: number;
      unlocked_themes: ArenaThemeId[];
      active_theme: ArenaThemeId;
    };
    return {
      outcome: row.outcome,
      coins: Number(row.coins ?? 0),
      unlockedThemes: Array.isArray(row.unlocked_themes) ? row.unlocked_themes : ["meadow"],
      activeTheme: row.active_theme ?? "meadow",
    };
  }

  /**
   * Opens the game of a Google account, or starts one there. Comes after the age question, which
   * only lets players of 13 and older get this far.
   */
  public async signInWithGoogle(
    locale: "tr" | "en",
    todayYmd: string
  ): Promise<LoadedAccount & { isNew: boolean }> {
    if (!this.client) throw new SignInError("failed", "Not configured");
    const { data, error } = await this.client.auth.signInWithIdToken({
      provider: "google",
      ...(await chooseGoogleAccount()),
    });
    if (error) throw this.toSignInError(error);
    this.session = data.session;
    this.user = data.user;

    const profile = await this.fetchProfile();
    const isNew = profile?.age_bracket === "unknown";
    const account = isNew
      ? await this.completeAgeGate("13_plus", locale, todayYmd)
      : profile && { profile, todayDailyBest: await this.fetchTodayDailyBest(todayYmd) };
    if (!account) {
      // Half signed in, "Play as guest" would go on with the Google account
      await this.client.auth.signOut({ scope: "local" }).catch(() => {});
      throw new SignInError("offline", "Account not loaded");
    }
    return { ...account, isNew };
  }

  /** Null once the guest's game is saved; a comparison if the Google account has a game already. */
  public async linkGoogle(): Promise<ConflictPreview | null> {
    if (!this.client || !this.session) throw new SignInError("failed", "No session");
    const credential = { provider: "google", ...(await chooseGoogleAccount()) } as const;
    const { error } = await this.client.auth.linkIdentity(credential);
    if (!error) return null;
    if (error.code !== "identity_already_exists") throw this.toSignInError(error);

    const other = createClient(this.url, this.publishableKey, {
      auth: {
        storageKey: `${AUTH_STORAGE_KEY}_other`,
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error: otherError } = await other.auth.signInWithIdToken(credential);
    if (otherError) throw this.toSignInError(otherError);
    this.otherAccount = other;

    const res = await this.askAboutConflict<ConflictPreview>({ action: "preview" });
    if (!res.data) {
      this.cancelConflict();
      throw new SignInError(res.status === 0 ? "offline" : "failed", res.error ?? "No comparison");
    }
    return res.data;
  }

  private toSignInError(error: Error): SignInError {
    return new SignInError(isAuthRetryableFetchError(error) ? "offline" : "failed", error.message);
  }

  /** Speaks for the Google account and shows the guest's token as proof that both belong together. */
  private async askAboutConflict<T>(body: { action: string; confirmOverwrite?: boolean }) {
    const guest = await this.client?.auth.getSession();
    const anonAccessToken = guest?.data.session?.access_token;
    return this.invokeFunction<T>(
      "resolve-account-conflict",
      { ...body, anonAccessToken },
      this.otherAccount
    );
  }

  /** Keeps one of the two games and goes on with the Google account. */
  public async resolveConflict(
    choice: "keep_cloud" | "keep_local"
  ): Promise<{ profile: ServerProfile | null; error?: string }> {
    const other = this.otherAccount;
    if (!this.client || !other) return { profile: null, error: "No other account" };

    const res = await this.askAboutConflict<{ profile: Record<string, unknown> | null }>({
      action: choice,
      confirmOverwrite: choice === "keep_local",
    });
    // The server no longer knows the guest if an earlier try went through and its answer got lost
    if (!res.data && res.error !== "Invalid anonymous session") {
      return { profile: null, error: res.error };
    }

    const { data } = await other.auth.getSession();
    if (!data.session) return { profile: null, error: "The other session has ended" };
    const { error } = await this.client.auth.setSession(data.session);
    if (error) return { profile: null, error: error.message };
    this.otherAccount = null;
    const row = res.data?.profile;
    return { profile: row ? this.normalizeProfile(row) : await this.fetchProfile() };
  }

  public cancelConflict(): void {
    void this.otherAccount?.auth.signOut({ scope: "local" });
    this.otherAccount = null;
  }

  public async signOut(): Promise<void> {
    if (this.client) {
      await this.client.auth.signOut({ scope: "local" }).catch(() => {});
    }
    await forgetGoogleAccount();
    this.session = null;
    this.user = null;
    this.notify();
  }

  /** The best players in order and, if not among them, the player with the own rank at the end. */
  public async fetchTrophyLeaderboard(
    scope: "league" | "global"
  ): Promise<TrophyLeaderboardEntry[] | null> {
    if (!this.client || !this.online) return null;
    const { data, error } = await this.client.rpc("get_trophy_leaderboard", { p_scope: scope });
    if (error || !Array.isArray(data)) return null;
    return data.map((row: Record<string, unknown>, idx: number) => ({
      rank: Number(row.rank ?? idx + 1),
      nickname: String(row.nickname ?? "Arena Oyuncusu"),
      trophies: Number(row.trophies ?? 0),
      league: String(row.league ?? "bronz"),
      isSelf: Boolean(row.is_self),
    }));
  }

  public async deleteAccount(): Promise<{ ok: boolean; error?: string }> {
    const res = await this.invokeFunction<{ deleted: boolean }>("delete-account", {
      confirm: "DELETE",
    });
    if (!res.data?.deleted) {
      return { ok: false, error: res.error ?? "Account not deleted" };
    }
    await this.signOut();
    return { ok: true };
  }
}

export const backendClient = new BackendClient();
