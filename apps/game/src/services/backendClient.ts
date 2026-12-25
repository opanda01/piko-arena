import {
  createClient,
  isAuthApiError,
  isAuthSessionMissingError,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import {
  ARENA_THEMES,
  selectOpponentLineup,
  type ArenaThemeId,
  type BoardLayout,
  type BotLineupEntry,
  type Claim,
  type ProgressState,
  type Rarity,
  type Reward,
  type RunHistoryEntry,
  type SlotUnit,
} from "@piko-arena/core";
import {
  clearPendingConflict,
  createAuthStorage,
  loadPendingConflict,
  savePendingConflict,
  type PendingConflictContext,
} from "./authStorage.js";
import {
  isNativeMobile,
  NATIVE_AUTH_REDIRECT_URL,
  openNativeOAuthBrowser,
  tryNativeSocialIdToken,
} from "./nativeAuth.js";

const AUTH_STORAGE_KEY = "piko_arena_sb_auth_v2";

export type AgeBracket = "unknown" | "under_13" | "13_plus";
export type AuthProviderName = "google" | "apple";
export type MergeRulePreset = "hybrid" | "classic" | "double";

export interface ServerProfile {
  id: string;
  nickname: string;
  trophies: number;
  league: string;
  coins: number;
  unlocked_themes: ArenaThemeId[];
  active_theme: ArenaThemeId;
  locale: "tr" | "en";
  board_layout: BoardLayout;
  merge_preset: MergeRulePreset;
  age_bracket: AgeBracket;
  age_gate_verified_at: string | null;
}

export interface ServerRunStart {
  runId: string;
  mode: "arena" | "daily";
  dailyDate: string | null;
  seed: number;
  balanceVersion: number;
  expiresAt: string;
}

export interface RemoteVerifyResponse {
  verified: boolean;
  runId: string;
  wins: number;
  losses: number;
  trophyDelta: number;
  previousTrophies: number;
  newTrophies: number;
  newLeague: string;
  coinsEarned: number;
  chestTier: "bronze" | "silver" | "gold";
  dailyBestWins: number;
  /** Missing while the server has no progress table yet. */
  progress?: unknown;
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

export interface ConflictPreview {
  provider: AuthProviderName;
  anonAccessToken: string;
  anonRefreshToken: string;
  local: ConflictProfileSummary;
  cloud: ConflictProfileSummary;
}

export type BootstrapResult =
  | { status: "ready"; profile: ServerProfile; todayDailyBest: number; linkedJustNow?: AuthProviderName }
  | { status: "needs_age_gate" }
  | { status: "conflict_needs_signin"; provider: AuthProviderName }
  | { status: "conflict_ready"; preview: ConflictPreview }
  | { status: "unconfigured" }
  | { status: "offline"; message: string };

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
  /** Sign-in providers that are switched on at the server; the others are not offered. */
  public providers: AuthProviderName[] = [];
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
          detectSessionInUrl: true,
          flowType: "pkce",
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

  public getLinkedProviders(): AuthProviderName[] {
    if (!this.user || this.user.is_anonymous === true) return [];
    const out: AuthProviderName[] = [];
    const identities = this.user.identities ?? [];
    for (const id of identities) {
      if (id.provider === "google" && !out.includes("google")) out.push("google");
      if (id.provider === "apple" && !out.includes("apple")) out.push("apple");
    }
    return out;
  }

  private getOAuthRedirectUrl(): string {
    if (isNativeMobile()) {
      return NATIVE_AUTH_REDIRECT_URL;
    }
    return `${window.location.origin}${window.location.pathname}`;
  }

  /** Handles `pikoarena://auth/callback?...` deep-link return on Capacitor iOS/Android. */
  public async handleNativeCallbackUrl(callbackUrl: string): Promise<{
    oauthError?: string;
    exchanged: boolean;
  }> {
    if (!this.client) return { exchanged: false };
    try {
      const parsed = new URL(callbackUrl);
      const errCode =
        parsed.searchParams.get("error_code") ??
        parsed.searchParams.get("error") ??
        new URLSearchParams(parsed.hash.replace(/^#/, "")).get("error_code") ??
        undefined;
      if (errCode) {
        return { oauthError: errCode, exchanged: false };
      }

      const code = parsed.searchParams.get("code");
      if (code) {
        const { data, error } = await this.client.auth.exchangeCodeForSession(code);
        if (!error && data.session) {
          this.session = data.session;
          this.user = data.session.user;
          this.notify();
          return { exchanged: true };
        }
      }
      return { exchanged: false };
    } catch {
      return { exchanged: false };
    }
  }

  private cleanOAuthUrlParams(): void {
    try {
      const url = new URL(window.location.href);
      const keys = ["code", "error", "error_code", "error_description", "state"];
      let changed = false;
      for (const k of keys) {
        if (url.searchParams.has(k)) {
          url.searchParams.delete(k);
          changed = true;
        }
      }
      if (changed || url.hash.includes("error=")) {
        window.history.replaceState({}, document.title, url.pathname + url.search);
      }
    } catch {
      // Ignore history API errors
    }
  }

  /** Answers from device storage only, so the first screen never waits for the network. */
  public async isReturningPlayer(): Promise<boolean> {
    const url = new URL(window.location.href);
    if (url.searchParams.has("code") || this.detectOAuthErrorCode() || loadPendingConflict()) {
      return true;
    }
    return (await createAuthStorage().getItem(AUTH_STORAGE_KEY)) !== null;
  }

  private detectOAuthErrorCode(): string | null {
    try {
      const search = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      return (
        search.get("error_code") ??
        hash.get("error_code") ??
        search.get("error") ??
        hash.get("error") ??
        null
      );
    } catch {
      return null;
    }
  }

  private async invokeFunction<T>(name: string, body: unknown): Promise<{ data: T | null; status: number; error?: string }> {
    if (!this.client) return { data: null, status: 0, error: "Not configured" };

    // Ensure token is fresh before invoking Edge Functions
    const { data: sessData } = await this.client.auth.getSession();
    let accessToken = sessData.session?.access_token;
    if (!accessToken) {
      const { data: refreshed } = await this.client.auth.refreshSession();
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

  /**
   * Boots authentication & verifies live server connectivity.
   * Handles:
   *  1. Web OAuth linkIdentity conflict (`identity_already_exists`)
   *  2. Returning from target sign-in to display the side-by-side Conflict Resolution Modal
   *  3. Refreshing an existing session & loading the authoritative `public.profiles` row
   *  4. Detecting brand-new devices that must pass the COPPA/13+ Age Gate first
   */
  public async bootstrap(todayYmd: string): Promise<BootstrapResult> {
    if (!this.client) {
      this.online = false;
      return { status: "unconfigured" };
    }

    try {
      // 1. Check live server connectivity
      this.online = await this.connect();
      if (!this.online) {
        this.notify();
        return { status: "offline", message: "Sunucuya bağlanılamadı." };
      }

      // 2. Inspect OAuth redirect outcome (if returning from Web Google/Apple OAuth)
      const oauthError = this.detectOAuthErrorCode();
      const pending = loadPendingConflict();

      // Let Supabase finish PKCE code exchange if present in URL
      const { data: sessionData, error: sessionErr } = await this.client.auth.getSession();
      this.cleanOAuthUrlParams();

      if (sessionErr) {
        return { status: "offline", message: "Oturum doğrulanamadı." };
      }

      this.session = sessionData.session;
      this.user = sessionData.session?.user ?? null;

      // Case A: linkIdentity returned `identity_already_exists` -> ask user to sign into existing cloud account to compare!
      if (
        pending &&
        pending.phase === "linking" &&
        oauthError &&
        (oauthError.includes("identity_already_exists") || oauthError.includes("already"))
      ) {
        this.notify();
        return { status: "conflict_needs_signin", provider: pending.provider };
      }

      // Case B: User just signed into their existing permanent cloud account while holding a pending anon session -> preview conflict!
      if (
        pending &&
        pending.phase === "signing_in_target" &&
        this.session &&
        this.user &&
        this.user.is_anonymous !== true &&
        this.user.id !== pending.anonUserId
      ) {
        const preview = await this.previewAccountConflict(pending);
        if (preview) {
          this.notify();
          return { status: "conflict_ready", preview };
        }
        // Fallback if anon token expired: clear pending and continue with cloud account
        clearPendingConflict();
      }

      // Case C: linkIdentity succeeded! User is no longer anonymous
      let linkedJustNow: AuthProviderName | undefined;
      if (pending && pending.phase === "linking" && this.user && this.user.is_anonymous !== true) {
        linkedJustNow = pending.provider;
        clearPendingConflict();
      } else if (oauthError) {
        clearPendingConflict();
      }

      // 3. No active session yet -> show Age Gate / Welcome before creating anonymous account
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
        return { status: "offline", message: "Oturum doğrulanamadı." };
      }
      if (isGone || !verifiedUser.user) {
        await this.client.auth.signOut({ scope: "local" }).catch(() => {});
        this.session = null;
        this.user = null;
        this.notify();
        return { status: "needs_age_gate" };
      }
      this.user = verifiedUser.user;

      // 4. Load authoritative profile from public.profiles
      const profile = await this.fetchProfile();
      if (!profile) {
        return { status: "offline", message: "Profil yüklenemedi." };
      }

      if (profile.age_bracket === "unknown") {
        this.notify();
        return { status: "needs_age_gate" };
      }

      const todayDailyBest = await this.fetchTodayDailyBest(todayYmd);
      this.notify();
      return { status: "ready", profile, todayDailyBest, linkedJustNow };
    } catch {
      this.online = false;
      this.notify();
      return { status: "offline", message: "Bağlantı hatası." };
    }
  }

  /** Reaches the server and learns which sign-in providers it offers. */
  private async connect(): Promise<boolean> {
    const res = await fetch(`${this.url}/auth/v1/settings`, {
      headers: { apikey: this.publishableKey },
    });
    if (!res.ok) return false;
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    this.providers = (["google", "apple"] as const).filter((p) => settings.external?.[p]);
    return true;
  }

  /** Completes the COPPA/13+ Age Gate: creates anonymous account if needed, then locks age_bracket on server. */
  public async completeAgeGate(
    bracket: "under_13" | "13_plus",
    initialNickname: string,
    todayYmd: string
  ): Promise<{ profile: ServerProfile; todayDailyBest: number } | null> {
    if (!this.client) return null;

    if (!this.session) {
      const { data, error } = await this.client.auth.signInAnonymously({
        options: { data: { nickname: initialNickname } },
      });
      if (error || !data.session || !data.user) return null;
      this.session = data.session;
      this.user = data.user;
    }

    const { data: profData, error: rpcErr } = await this.client.rpc("set_age_bracket", {
      p_bracket: bracket,
    });
    if (rpcErr || !profData) return null;

    const profile = this.normalizeProfile(profData as Record<string, unknown>);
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
      board_layout: row.board_layout === "1x4" ? "1x4" : "2x2",
      merge_preset:
        row.merge_preset === "classic" || row.merge_preset === "double" ? row.merge_preset : "hybrid",
      age_bracket:
        row.age_bracket === "under_13" || row.age_bracket === "13_plus" ? row.age_bracket : "unknown",
      age_gate_verified_at:
        typeof row.age_gate_verified_at === "string" ? row.age_gate_verified_at : null,
    };
  }

  public async updatePreferences(prefs: {
    nickname?: string;
    activeTheme?: ArenaThemeId;
    locale?: "tr" | "en";
    boardLayout?: BoardLayout;
    mergePreset?: MergeRulePreset;
  }): Promise<ServerProfile | null> {
    if (!this.client || !this.user) return null;
    const { data, error } = await this.client.rpc("update_player_preferences", {
      p_nickname: prefs.nickname ?? null,
      p_active_theme: prefs.activeTheme ?? null,
      p_locale: prefs.locale ?? null,
      p_board_layout: prefs.boardLayout ?? null,
      p_merge_preset: prefs.mergePreset ?? null,
    });
    if (error || !data) return null;
    return this.normalizeProfile(data as Record<string, unknown>);
  }

  public async startServerRun(mode: "arena" | "daily"): Promise<ServerRunStart | null> {
    const res = await this.invokeFunction<ServerRunStart>("start-run", { mode });
    return res.data;
  }

  public async matchOpponent(
    round: number,
    balanceVersion: number,
    fallbackBots: readonly BotLineupEntry[],
    seed: number,
    trophies: number
  ): Promise<BotLineupEntry> {
    if (this.client && this.online && this.user) {
      try {
        const { data, error } = await this.client.rpc("match_ghost_opponent", {
          p_round: round,
          p_balance_version: balanceVersion,
        });
        if (!error && Array.isArray(data) && data.length > 0) {
          const match = data[0] as {
            id: string;
            nickname: string;
            round: number;
            trophies: number;
            lineup: { slots: (SlotUnit | null)[] };
          };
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
        // Fallback to deterministic starter bots on transient RPC failure
      }
    }
    return selectOpponentLineup(fallbackBots, round, trophies, seed);
  }

  public async submitVerifiedRun(params: {
    runId: string;
    history: readonly RunHistoryEntry[];
  }): Promise<{ data: RemoteVerifyResponse | null; error?: string }> {
    const res = await this.invokeFunction<RemoteVerifyResponse>("verify-run", {
      runId: params.runId,
      rounds: params.history.map((h) => ({
        round: h.round,
        opponentName: h.opponentName,
        playerSlots: h.playerSlots,
        opponentSlots: h.opponentSlots,
        clientHash: h.hash,
      })),
    });
    return { data: res.data, error: res.error };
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
   * Starts Google / Apple account linking for a 13+ anonymous user (Web PKCE redirect).
   * Stores the current anonymous session in ephemeral sessionStorage so if the provider
   * already belongs to an existing cloud account, we can present the Conflict Resolution Modal.
   */
  public async linkOAuthProvider(provider: AuthProviderName): Promise<{
    ok: boolean;
    error?: string;
    conflictPreview?: ConflictPreview;
    linkedImmediately?: boolean;
  }> {
    if (!this.client || !this.session || !this.user) {
      return { ok: false, error: "Oturum bulunamadı." };
    }

    // 1. Prefer native ID token on Capacitor when SocialLogin plugin is bundled (zero browser hop)
    if (isNativeMobile()) {
      const nativeCred = await tryNativeSocialIdToken(provider);
      if (nativeCred) {
        const res = await this.linkWithNativeIdToken({
          provider,
          idToken: nativeCred.idToken,
          accessToken: nativeCred.accessToken,
          nonce: nativeCred.rawNonce,
        });
        if (res.status === "linked") {
          return { ok: true, linkedImmediately: true };
        }
        if (res.status === "conflict") {
          return { ok: true, conflictPreview: res.preview };
        }
        return { ok: false, error: res.message };
      }
    }

    // 2. PKCE OAuth redirect (Web browser or Capacitor system ASWebAuthenticationSession / Chrome Custom Tabs)
    if (this.user.is_anonymous === true) {
      savePendingConflict({
        provider,
        phase: "linking",
        anonAccessToken: this.session.access_token,
        anonRefreshToken: this.session.refresh_token,
        anonUserId: this.user.id,
        createdAt: Date.now(),
      });
    }

    const { data, error } = await this.client.auth.linkIdentity({
      provider,
      options: {
        redirectTo: this.getOAuthRedirectUrl(),
        skipBrowserRedirect: isNativeMobile(),
      },
    });

    if (error) {
      clearPendingConflict();
      return { ok: false, error: error.message };
    }

    if (isNativeMobile() && data?.url) {
      await openNativeOAuthBrowser(data.url);
    }
    return { ok: true };
  }

  /**
   * Native Capacitor ID Token linking flow (iOS Sign in with Apple / Android Google Sign-In).
   * Automatically handles `identity_already_exists` and returns a ConflictPreview for the modal!
   */
  public async linkWithNativeIdToken(params: {
    provider: AuthProviderName;
    idToken: string;
    accessToken?: string;
    nonce?: string;
  }): Promise<
    | { status: "linked"; profile: ServerProfile }
    | { status: "conflict"; preview: ConflictPreview }
    | { status: "error"; message: string }
  > {
    if (!this.client || !this.session || !this.user) {
      return { status: "error", message: "Oturum bulunamadı." };
    }

    const anonSnapshot: PendingConflictContext | null =
      this.user.is_anonymous === true
        ? {
            provider: params.provider,
            phase: "signing_in_target",
            anonAccessToken: this.session.access_token,
            anonRefreshToken: this.session.refresh_token,
            anonUserId: this.user.id,
            createdAt: Date.now(),
          }
        : null;

    const { error: linkErr } = await this.client.auth.linkIdentity({
      provider: params.provider,
      token: params.idToken,
      access_token: params.accessToken,
      nonce: params.nonce,
    } as Parameters<typeof this.client.auth.linkIdentity>[0]);

    if (!linkErr) {
      const profile = await this.fetchProfile();
      if (!profile) return { status: "error", message: "Profil yenilenemedi." };
      return { status: "linked", profile };
    }

    const isAlreadyExists =
      linkErr.code === "identity_already_exists" ||
      linkErr.message.toLowerCase().includes("already");

    if (!isAlreadyExists || !anonSnapshot) {
      return { status: "error", message: linkErr.message };
    }

    // Sign into the existing cloud account to compare both profiles side-by-side
    const { data: signInData, error: signInErr } = await this.client.auth.signInWithIdToken({
      provider: params.provider,
      token: params.idToken,
      access_token: params.accessToken,
      nonce: params.nonce,
    });

    if (signInErr || !signInData.session) {
      return { status: "error", message: signInErr?.message ?? "Giriş başarısız." };
    }

    this.session = signInData.session;
    this.user = signInData.session.user;
    savePendingConflict(anonSnapshot);

    const preview = await this.previewAccountConflict(anonSnapshot);
    if (!preview) {
      await this.cancelAccountConflict();
      return { status: "error", message: "Hesap karşılaştırması yüklenemedi." };
    }
    return { status: "conflict", preview };
  }

  /**
   * Signs into an existing permanent Google/Apple account (either from Welcome/Settings or after a linking conflict).
   */
  public async signInExistingProvider(
    provider: AuthProviderName,
    continueConflictFlow = false
  ): Promise<{ ok: boolean; error?: string; signedInImmediately?: boolean }> {
    if (!this.client) return { ok: false, error: "Supabase yapılandırılmamış." };

    if (continueConflictFlow) {
      const pending = loadPendingConflict();
      if (pending) {
        savePendingConflict({ ...pending, provider, phase: "signing_in_target" });
      }
    } else {
      clearPendingConflict();
    }

    if (isNativeMobile()) {
      const nativeCred = await tryNativeSocialIdToken(provider);
      if (nativeCred) {
        const { data, error } = await this.client.auth.signInWithIdToken({
          provider,
          token: nativeCred.idToken,
          access_token: nativeCred.accessToken,
          nonce: nativeCred.rawNonce,
        });
        if (error || !data.session) {
          return { ok: false, error: error?.message ?? "Giriş başarısız." };
        }
        this.session = data.session;
        this.user = data.session.user;
        this.notify();
        return { ok: true, signedInImmediately: true };
      }
    }

    const { data, error } = await this.client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: this.getOAuthRedirectUrl(),
        skipBrowserRedirect: isNativeMobile(),
      },
    });

    if (error) return { ok: false, error: error.message };
    if (isNativeMobile() && data?.url) {
      await openNativeOAuthBrowser(data.url);
    }
    return { ok: true };
  }

  private async previewAccountConflict(ctx: PendingConflictContext): Promise<ConflictPreview | null> {
    const res = await this.invokeFunction<{
      local: ConflictProfileSummary;
      cloud: ConflictProfileSummary;
    }>("resolve-account-conflict", {
      action: "preview",
      anonAccessToken: ctx.anonAccessToken,
    });
    if (!res.data) return null;
    return {
      provider: ctx.provider,
      anonAccessToken: ctx.anonAccessToken,
      anonRefreshToken: ctx.anonRefreshToken,
      local: res.data.local,
      cloud: res.data.cloud,
    };
  }

  public async resolveAccountConflict(
    choice: "keep_cloud" | "keep_local",
    anonAccessToken: string
  ): Promise<{ ok: boolean; profile?: ServerProfile; error?: string }> {
    const res = await this.invokeFunction<{ resolved: string; profile: Record<string, unknown> }>(
      "resolve-account-conflict",
      {
        action: choice,
        anonAccessToken,
        confirmOverwrite: choice === "keep_local",
      }
    );
    if (!res.data?.profile) {
      return { ok: false, error: res.error ?? "Çakışma çözülemedi." };
    }
    clearPendingConflict();
    return { ok: true, profile: this.normalizeProfile(res.data.profile) };
  }

  public async cancelAccountConflict(): Promise<boolean> {
    if (!this.client) return false;
    const pending = loadPendingConflict();
    clearPendingConflict();
    if (!pending) return false;

    const { data, error } = await this.client.auth.setSession({
      access_token: pending.anonAccessToken,
      refresh_token: pending.anonRefreshToken,
    });
    if (error || !data.session) return false;
    this.session = data.session;
    this.user = data.session.user;
    this.notify();
    return true;
  }

  public async signOut(): Promise<void> {
    clearPendingConflict();
    if (this.client) {
      await this.client.auth.signOut({ scope: "local" }).catch(() => {});
    }
    this.session = null;
    this.user = null;
    this.notify();
  }

  public async fetchTrophyLeaderboard(
    scope: "league" | "global",
    limit = 30
  ): Promise<TrophyLeaderboardEntry[]> {
    if (!this.client || !this.online) return [];
    const { data, error } = await this.client.rpc("get_trophy_leaderboard", {
      p_scope: scope,
      p_limit: limit,
    });
    if (error || !Array.isArray(data)) return [];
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
      return { ok: false, error: res.error ?? "Hesap silinemedi." };
    }
    await this.signOut();
    return { ok: true };
  }
}

export const backendClient = new BackendClient();
