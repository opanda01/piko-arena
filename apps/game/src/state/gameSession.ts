import {
  applyClaim,
  applyRunToProgress,
  applyTrophyDeltaWithFloor,
  ARENA_THEMES,
  buyFromRunShop,
  computeActiveSynergies,
  computeChestReward,
  createFirstRun,
  createProgress,
  createRunState,
  generateSafeNickname,
  getDailyChallengeSeed,
  getFirstRunConfig,
  getFirstRunOpponent,
  getLeagueForTrophies,
  getMastery,
  getTrophyDeltaForRun,
  getUnlockedUnitIds,
  hasAnyBoardUnit,
  moveRunUnit,
  normalizeProgress,
  rerollRunShop,
  resolveRunRound,
  rollDay,
  selectOpponentLineup,
  sellRunUnit,
  type ActiveSynergy,
  type ArenaThemeId,
  type BalanceConfig,
  type BattleResult,
  type BoardLayout,
  type BotLineupEntry,
  type ChestReward,
  type Claim,
  type LeagueDef,
  type MasteryTier,
  type ProgressState,
  type Rarity,
  type Reward,
  type RunState,
  type SlotUnit,
  type UnitDef,
  type ZoneRef,
} from "@piko-arena/core";
import rawBalance from "@data/balance.json";
import rawBots from "@data/bots.json";
import {
  backendClient,
  type AgeBracket,
  type AuthProviderName,
  type BootstrapResult,
  type MergeRulePreset,
  type ServerProfile,
  type TrophyLeaderboardEntry,
} from "../services/backendClient.js";
import { loadLastTeam, saveLastTeam } from "./lastTeam.js";
import { getLocale, setLocale, toggleLocale, type Locale } from "../i18n/index.js";

export type { AgeBracket, AuthProviderName, MergeRulePreset, TrophyLeaderboardEntry };
export type RunMode = "arena" | "daily";

export interface MasteryUp {
  unitId: string;
  tier: MasteryTier;
}

export interface RunEndSummary {
  runId: string | null;
  mode: RunMode;
  /** Offline practice: no trophies, coins or chest are at stake. */
  practice: boolean;
  outcome: "victory" | "defeat";
  wins: number;
  losses: number;
  rounds: number;
  trophyDelta: number;
  previousTrophies: number;
  newTrophies: number;
  previousLeague: LeagueDef;
  newLeague: LeagueDef;
  promoted: boolean;
  floorSaved: boolean;
  chest: ChestReward;
  chestOpened: boolean;
  /** Heroes that reached a new mastery frame in this run. */
  masteryUps: MasteryUp[];
  dailyBestWins: number;
  verificationStatus: "verifying" | "verified" | "failed";
  verificationError?: string;
}

function findMasteryUps(before: ProgressState, after: ProgressState): MasteryUp[] {
  return Object.entries(after.mastery).flatMap(([unitId, wins]) => {
    const { tier } = getMastery(wins);
    return tier > getMastery(before.mastery[unitId] ?? 0).tier ? [{ unitId, tier }] : [];
  });
}

export interface ClaimedRewards {
  rewards: Reward[];
  boxRarity: Rarity | null;
}

export function getTodayYmd(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

class GameSession {
  public config: BalanceConfig;
  public bots: BotLineupEntry[];
  public run: RunState;
  public runMode: RunMode = "arena";

  // Server-authoritative player state (NEVER persisted to localStorage as source of truth)
  public nickname: string;
  public trophies = 0;
  public coins = 0;
  public unlockedThemes: ArenaThemeId[] = ["meadow"];
  public activeTheme: ArenaThemeId = "meadow";
  public ageBracket: AgeBracket = "unknown";
  public todayDailyBest = 0;
  public progress: ProgressState = createProgress();
  /** Lineup of the latest won battle; it stands on the home page island. */
  public lastTeam: (SlotUnit | null)[] = loadLastTeam();
  public mergePreset: MergeRulePreset = "hybrid";
  public devPreviewMode = false;
  /** Offline runs against local bots; never touches server-owned progress. */
  public practiceMode = false;
  /** Guided three-win run played before any account exists; it stays on the device. */
  public firstRunActive = false;

  // Ephemeral match / UI state
  public battleSpeed = 1;
  public activeServerRunId: string | null = null;
  public lastBattleResult: BattleResult | null = null;
  public lastOpponent: BotLineupEntry | null = null;
  public lastRunSummary: RunEndSummary | null = null;

  private cachedNextOpponent: { round: number; entry: BotLineupEntry } | null = null;
  private unitMap: Map<string, UnitDef>;
  private stateListeners = new Set<() => void>();

  constructor() {
    this.config = structuredClone(rawBalance) as BalanceConfig;
    this.bots = rawBots as BotLineupEntry[];
    this.unitMap = new Map(this.config.units.map((u) => [u.id, u]));
    this.nickname = generateSafeNickname(this.generateSeed(), getLocale());
    this.config.board.layout = "2x2";
    this.applyMergePreset("hybrid");
    this.run = createRunState(this.config, this.generateSeed());
  }

  public onStateChange(cb: () => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  private notifyState(): void {
    for (const cb of this.stateListeners) cb();
  }

  private generateSeed(): number {
    return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  public applyServerProfile(profile: ServerProfile, todayDailyBest?: number): void {
    this.devPreviewMode = false;
    this.practiceMode = false;
    this.nickname = profile.nickname;
    this.trophies = profile.trophies;
    this.coins = profile.coins;
    this.unlockedThemes = profile.unlocked_themes;
    this.activeTheme = profile.active_theme;
    this.ageBracket = profile.age_bracket;
    this.config.board.layout = profile.board_layout;
    this.applyMergePreset(profile.merge_preset);
    setLocale(profile.locale);
    if (typeof todayDailyBest === "number") {
      this.todayDailyBest = todayDailyBest;
    }
    this.notifyState();
  }

  /** Development-only fallback when `.env` is intentionally unset during local UI work. Disabled in production builds. */
  public enterDevPreviewMode(bracket: "under_13" | "13_plus" = "13_plus"): void {
    if (!import.meta.env.DEV) return;
    this.devPreviewMode = true;
    this.ageBracket = bracket;
    this.nickname = generateSafeNickname(this.generateSeed(), getLocale());
    this.trophies = 0;
    this.coins = 0;
    this.unlockedThemes = ["meadow"];
    this.activeTheme = "meadow";
    this.todayDailyBest = 0;
    this.setProgress(createProgress());
    this.notifyState();
  }

  public enterPracticeMode(): void {
    this.practiceMode = true;
    this.notifyState();
  }

  /** True when runs and preferences are handled on the device instead of the server. */
  private get localOnly(): boolean {
    return this.devPreviewMode || this.practiceMode;
  }

  public async bootstrap(): Promise<BootstrapResult> {
    const res = await backendClient.bootstrap(getTodayYmd());
    if (res.status === "ready") {
      this.applyServerProfile(res.profile, res.todayDailyBest);
      await this.loadProgress();
    }
    return res;
  }

  public async completeAgeGate(bracket: "under_13" | "13_plus"): Promise<boolean> {
    const initialNick = generateSafeNickname(this.generateSeed(), getLocale());
    const res = await backendClient.completeAgeGate(bracket, initialNick, getTodayYmd());
    if (!res) return false;
    this.applyServerProfile(res.profile, res.todayDailyBest);
    await this.loadProgress();
    return true;
  }

  private async loadProgress(): Promise<void> {
    this.setProgress(normalizeProgress(await backendClient.fetchProgress()));
    this.notifyState();
  }

  private setProgress(next: ProgressState): void {
    this.progress = rollDay(
      { ...next, bestTrophies: Math.max(next.bestTrophies, this.trophies) },
      getTodayYmd()
    );
  }

  /** Called when the home page opens, so quests and boxes follow a date change. */
  public refreshDay(): void {
    this.setProgress(this.progress);
  }

  /** Collects, buys or equips something. Returns null when the server refused or is unreachable. */
  public async claim(claim: Claim): Promise<ClaimedRewards | null> {
    if (this.devPreviewMode) {
      const outcome = applyClaim(this.progress, claim, {
        ymd: getTodayYmd(),
        coins: this.coins,
        themes: this.unlockedThemes,
        random: (max) => Math.floor(Math.random() * max),
      });
      if (!outcome.ok) return null;
      this.setProgress(outcome.state);
      this.coins += outcome.coinsDelta;
      this.unlockedThemes = [...this.unlockedThemes, ...outcome.newThemes];
      this.notifyState();
      return { rewards: outcome.rewards, boxRarity: outcome.boxRarity ?? null };
    }

    if (!this.isOnline()) return null;
    const res = await backendClient.claimReward(claim);
    if (!res) return null;
    this.setProgress(normalizeProgress(res.state));
    this.coins = res.coins;
    this.unlockedThemes = res.unlockedThemes;
    this.notifyState();
    return { rewards: res.rewards, boxRarity: res.boxRarity };
  }

  public isOnline(): boolean {
    return backendClient.online && !this.localOnly;
  }

  public isAnonymous(): boolean {
    return backendClient.isAnonymous();
  }

  public getLinkedProviders(): AuthProviderName[] {
    return backendClient.getLinkedProviders();
  }

  public getSignInProviders(): readonly AuthProviderName[] {
    return backendClient.providers;
  }

  /** COPPA / 13+ guard: social linking is strictly hidden & disabled for under_13 users. */
  public canLinkAccount(): boolean {
    return (
      this.ageBracket === "13_plus" &&
      this.isAnonymous() &&
      this.isOnline() &&
      this.getSignInProviders().length > 0
    );
  }

  public getTodayDailyBest(): number {
    return this.todayDailyBest;
  }

  public async rerollSafeNickname(): Promise<string> {
    const next = generateSafeNickname(this.generateSeed(), getLocale());
    if (this.localOnly) {
      this.nickname = next;
      this.notifyState();
      return this.nickname;
    }
    const updated = await backendClient.updatePreferences({ nickname: next });
    if (updated) {
      this.applyServerProfile(updated);
    }
    return this.nickname;
  }

  public async toggleLocaleAndSync(): Promise<Locale> {
    const next = toggleLocale();
    if (this.isOnline()) {
      const updated = await backendClient.updatePreferences({ locale: next });
      if (updated) this.applyServerProfile(updated);
    }
    this.notifyState();
    return next;
  }

  public async toggleLayout(): Promise<BoardLayout> {
    const next: BoardLayout = this.config.board.layout === "1x4" ? "2x2" : "1x4";
    if (this.localOnly) {
      this.config.board.layout = next;
      this.notifyState();
      return next;
    }
    const updated = await backendClient.updatePreferences({ boardLayout: next });
    if (updated) {
      this.applyServerProfile(updated);
    }
    return this.config.board.layout;
  }

  public getMergePresetLabel(): string {
    if (this.mergePreset === "hybrid") return "3+2";
    if (this.mergePreset === "classic") return "3+3";
    return "2+2";
  }

  public applyMergePreset(preset: MergeRulePreset): void {
    this.mergePreset = preset;
    if (preset === "hybrid") {
      this.config.merge.copiesFor2Star = 3;
      this.config.merge.copiesFor3Star = 2;
    } else if (preset === "classic") {
      this.config.merge.copiesFor2Star = 3;
      this.config.merge.copiesFor3Star = 3;
    } else {
      this.config.merge.copiesFor2Star = 2;
      this.config.merge.copiesFor3Star = 2;
    }
  }

  public async cycleMergePreset(): Promise<MergeRulePreset> {
    const order: MergeRulePreset[] = ["hybrid", "classic", "double"];
    const next = order[(order.indexOf(this.mergePreset) + 1) % order.length] ?? "hybrid";
    if (this.localOnly) {
      this.applyMergePreset(next);
      this.notifyState();
      return next;
    }
    const updated = await backendClient.updatePreferences({ mergePreset: next });
    if (updated) {
      this.applyServerProfile(updated);
    }
    return this.mergePreset;
  }

  public async unlockOrEquipTheme(
    themeId: ArenaThemeId
  ): Promise<"equipped" | "unlocked" | "insufficient_coins" | "error"> {
    if (this.devPreviewMode) {
      if (this.unlockedThemes.includes(themeId)) {
        this.activeTheme = themeId;
        this.notifyState();
        return "equipped";
      }
      const def = ARENA_THEMES.find((x) => x.id === themeId);
      if (!def || this.coins < def.costCoins) return "insufficient_coins";
      this.coins -= def.costCoins;
      this.unlockedThemes.push(themeId);
      this.activeTheme = themeId;
      this.notifyState();
      return "unlocked";
    }

    if (this.unlockedThemes.includes(themeId)) {
      const updated = await backendClient.updatePreferences({ activeTheme: themeId });
      if (!updated) return "error";
      this.applyServerProfile(updated);
      return "equipped";
    }

    const res = await backendClient.unlockTheme(themeId);
    if (!res) return "error";
    this.coins = res.coins;
    this.unlockedThemes = res.unlockedThemes;
    this.activeTheme = res.activeTheme;
    this.notifyState();
    return res.outcome;
  }

  /** Rules of the run being played: the guided first run is shorter than a normal one. */
  public get runConfig(): BalanceConfig {
    return this.firstRunActive ? getFirstRunConfig(this.config) : this.config;
  }

  public getUnitDef(id: string): UnitDef {
    const def = this.unitMap.get(id);
    if (!def) throw new Error(`Unknown unit ${id}`);
    return def;
  }

  public getCurrentLeague(): LeagueDef {
    return getLeagueForTrophies(this.trophies, this.config.run.leagues);
  }

  public isUnitUnlocked(unitId: string): boolean {
    return this.getUnlockedUnits().includes(unitId);
  }

  private getUnlockedUnits(): string[] {
    const best = Math.max(this.progress.bestTrophies, this.trophies);
    return getUnlockedUnitIds(best, this.config.run.leagues);
  }

  /** Arena shops follow trophy road unlocks; the daily challenge gives everyone the same full pool. */
  private createRun(mode: RunMode, seed: number): RunState {
    return createRunState(this.config, seed, mode === "daily" ? undefined : this.getUnlockedUnits());
  }

  public getNextLeague(): LeagueDef | null {
    const cur = this.getCurrentLeague();
    const idx = this.config.run.leagues.findIndex((l) => l.id === cur.id);
    return this.config.run.leagues[idx + 1] ?? null;
  }

  public getActiveSynergies(): ActiveSynergy[] {
    return computeActiveSynergies({ slots: this.run.board }, this.config);
  }

  public getNextOpponent(): BotLineupEntry {
    if (this.firstRunActive) return getFirstRunOpponent(this.run);
    if (this.cachedNextOpponent && this.cachedNextOpponent.round === this.run.round) {
      return this.cachedNextOpponent.entry;
    }
    const local = selectOpponentLineup(this.bots, this.run.round, this.trophies, this.run.seed);
    this.cachedNextOpponent = { round: this.run.round, entry: local };

    if (this.isOnline() && this.runMode === "arena") {
      const targetRound = this.run.round;
      void backendClient
        .matchOpponent(targetRound, this.config.version, this.bots, this.run.seed, this.trophies)
        .then((remote) => {
          if (this.run.round === targetRound) {
            this.cachedNextOpponent = { round: targetRound, entry: remote };
          }
        });
    }
    return local;
  }

  public cycleSpeed(): number {
    const speeds = [0.5, 1, 2, 4];
    const idx = speeds.indexOf(this.battleSpeed);
    this.battleSpeed = speeds[(idx + 1) % speeds.length] ?? 1;
    return this.battleSpeed;
  }

  public buy(offerIndex: number, target?: ZoneRef) {
    return buyFromRunShop(this.run, offerIndex, this.config, target);
  }

  public reroll(): boolean {
    return rerollRunShop(this.run, this.config);
  }

  public move(from: ZoneRef, to: ZoneRef): boolean {
    return moveRunUnit(this.run, from, to);
  }

  public sell(target: ZoneRef): boolean {
    return sellRunUnit(this.run, target, this.config);
  }

  public canFight(): boolean {
    return hasAnyBoardUnit(this.run);
  }

  public startBattle(): BattleResult {
    const opp = this.getNextOpponent();
    this.lastOpponent = opp;
    this.cachedNextOpponent = null;
    const result = resolveRunRound(
      this.run,
      { slots: opp.slots, nickname: opp.nickname },
      this.runConfig
    );
    this.lastBattleResult = result;
    if (result.winner === "A") {
      this.lastTeam = this.run.board.map((u) => (u ? { ...u } : null));
      saveLastTeam(this.lastTeam);
    }

    if (this.run.status === "finished" && !this.firstRunActive) {
      const chest = computeChestReward(this.run.wins);
      const prev = this.trophies;
      const previewDelta =
        this.runMode === "arena" && !this.practiceMode
          ? getTrophyDeltaForRun(this.run.wins, this.config)
          : 0;
      const applied = applyTrophyDeltaWithFloor(prev, previewDelta, this.config.run.leagues);

      if (this.localOnly) {
        if (this.runMode === "arena") {
          this.trophies = applied.newTrophies;
        } else if (this.run.wins > this.todayDailyBest) {
          this.todayDailyBest = this.run.wins;
        }
        const before = this.progress;
        if (this.devPreviewMode) {
          this.setProgress(
            applyRunToProgress(
              this.progress,
              this.run.history.map((h) => ({ won: h.winner === "A", slots: h.playerSlots })),
              this.trophies,
              getTodayYmd(),
              this.config
            )
          );
        }
        this.lastRunSummary = {
          runId: null,
          mode: this.runMode,
          practice: this.practiceMode,
          outcome: this.run.outcome === "victory" ? "victory" : "defeat",
          wins: this.run.wins,
          losses: this.run.losses,
          rounds: this.run.history.length,
          trophyDelta: previewDelta,
          previousTrophies: prev,
          newTrophies: applied.newTrophies,
          previousLeague: applied.previousLeague,
          newLeague: applied.newLeague,
          promoted: applied.promoted,
          floorSaved: previewDelta < 0 && applied.newTrophies > prev + previewDelta,
          chest,
          chestOpened: false,
          masteryUps: findMasteryUps(before, this.progress),
          dailyBestWins: this.todayDailyBest,
          verificationStatus: "verified",
        };
      } else {
        // Strictly server-authoritative: wait for verify-run before crediting trophies/coins!
        this.lastRunSummary = {
          runId: this.activeServerRunId,
          mode: this.runMode,
          practice: false,
          outcome: this.run.outcome === "victory" ? "victory" : "defeat",
          wins: this.run.wins,
          losses: this.run.losses,
          rounds: this.run.history.length,
          trophyDelta: previewDelta,
          previousTrophies: prev,
          newTrophies: applied.newTrophies,
          previousLeague: applied.previousLeague,
          newLeague: applied.newLeague,
          promoted: applied.promoted,
          floorSaved: previewDelta < 0 && applied.newTrophies > prev + previewDelta,
          chest,
          chestOpened: false,
          masteryUps: [],
          dailyBestWins: Math.max(this.todayDailyBest, this.run.wins),
          verificationStatus: "verifying",
        };
        void this.verifyFinishedRun();
      }
    }

    return result;
  }

  public async verifyFinishedRun(): Promise<boolean> {
    const summary = this.lastRunSummary;
    if (!summary || !summary.runId || this.devPreviewMode) return false;
    if (summary.verificationStatus === "verified") return true;

    summary.verificationStatus = "verifying";
    summary.verificationError = undefined;
    this.notifyState();

    const { data, error } = await backendClient.submitVerifiedRun({
      runId: summary.runId,
      history: this.run.history,
    });

    if (!data || !data.verified) {
      summary.verificationStatus = "failed";
      summary.verificationError = error ?? "Sunucu doğrulaması başarısız.";
      this.notifyState();
      return false;
    }

    const prevLeague = getLeagueForTrophies(data.previousTrophies, this.config.run.leagues);
    const nextLeague = getLeagueForTrophies(data.newTrophies, this.config.run.leagues);

    this.trophies = data.newTrophies;
    const before = this.progress;
    this.setProgress(data.progress ? normalizeProgress(data.progress) : this.progress);
    summary.masteryUps = findMasteryUps(before, this.progress);
    if (summary.mode === "daily") {
      this.todayDailyBest = data.dailyBestWins;
    }

    summary.wins = data.wins;
    summary.losses = data.losses;
    summary.trophyDelta = data.trophyDelta;
    summary.previousTrophies = data.previousTrophies;
    summary.newTrophies = data.newTrophies;
    summary.previousLeague = prevLeague;
    summary.newLeague = nextLeague;
    summary.promoted = nextLeague.minTrophies > prevLeague.minTrophies;
    summary.floorSaved =
      data.trophyDelta < 0 && data.newTrophies > data.previousTrophies + data.trophyDelta;
    summary.chest = computeChestReward(data.wins);
    summary.dailyBestWins = data.dailyBestWins;
    summary.verificationStatus = "verified";
    this.notifyState();
    return true;
  }

  public async openPendingChest(): Promise<number> {
    const summary = this.lastRunSummary;
    if (!summary || summary.chestOpened) return 0;

    if (this.devPreviewMode) {
      summary.chestOpened = true;
      this.coins += summary.chest.coins;
      this.notifyState();
      return summary.chest.coins;
    }

    if (summary.verificationStatus !== "verified" || !summary.runId) {
      return 0;
    }

    const res = await backendClient.claimRunChest(summary.runId);
    if (!res) return 0;

    summary.chestOpened = true;
    this.coins = res.newCoins;
    this.notifyState();
    return res.coinsAdded;
  }

  public startFirstRun(): void {
    this.resetRunState("arena");
    this.firstRunActive = true;
    this.run = createFirstRun(this.config);
  }

  private resetRunState(mode: RunMode): void {
    this.runMode = mode;
    this.firstRunActive = false;
    this.lastBattleResult = null;
    this.lastOpponent = null;
    this.lastRunSummary = null;
    this.cachedNextOpponent = null;
    this.activeServerRunId = null;
  }

  public async startNewRun(
    requestedMode: RunMode = "arena"
  ): Promise<{ ok: boolean; error?: string }> {
    // The daily challenge is a shared ranking, so practice always plays an arena run
    const mode: RunMode = this.practiceMode ? "arena" : requestedMode;
    this.resetRunState(mode);

    if (this.localOnly) {
      const seed = mode === "daily" ? getDailyChallengeSeed(getTodayYmd()) : this.generateSeed();
      this.run = this.createRun(mode, seed);
      return { ok: true };
    }

    const started = await backendClient.startServerRun(mode);
    if (!started) {
      return { ok: false };
    }

    this.activeServerRunId = started.runId;
    this.run = this.createRun(mode, started.seed);
    return { ok: true };
  }

  public async linkProvider(provider: AuthProviderName) {
    if (!this.canLinkAccount()) {
      return { ok: false, error: "Hesap bağlama şu an kullanılamıyor." };
    }
    const res = await backendClient.linkOAuthProvider(provider);
    if (res.linkedImmediately) {
      const profile = await backendClient.fetchProfile();
      if (profile) this.applyServerProfile(profile);
    }
    return res;
  }

  public async signInExistingProvider(
    provider: AuthProviderName,
    continueConflict = false
  ) {
    return backendClient.signInExistingProvider(provider, continueConflict);
  }

  public async resolveConflict(
    choice: "keep_cloud" | "keep_local",
    anonAccessToken: string
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await backendClient.resolveAccountConflict(choice, anonAccessToken);
    if (!res.ok || !res.profile) {
      return { ok: false, error: res.error };
    }
    const dailyBest = await backendClient.fetchTodayDailyBest(getTodayYmd());
    this.applyServerProfile(res.profile, dailyBest);
    await this.loadProgress();
    return { ok: true };
  }

  public async cancelConflict(): Promise<boolean> {
    const restored = await backendClient.cancelAccountConflict();
    if (restored) {
      const profile = await backendClient.fetchProfile();
      if (profile) {
        const dailyBest = await backendClient.fetchTodayDailyBest(getTodayYmd());
        this.applyServerProfile(profile, dailyBest);
        await this.loadProgress();
      }
    }
    return restored;
  }

  public async fetchLeaderboard(scope: "league" | "global"): Promise<TrophyLeaderboardEntry[]> {
    const live = await backendClient.fetchTrophyLeaderboard(scope, 30);
    const curLeague = this.getCurrentLeague();

    // Always include the player, with the trophy count the rest of the screen shows
    const entries = live.map((e) => (e.isSelf ? { ...e, trophies: this.trophies } : { ...e }));
    if (!entries.some((e) => e.isSelf)) {
      entries.push({
        rank: 0,
        nickname: this.nickname,
        trophies: this.trophies,
        league: curLeague.id,
        isSelf: true,
      });
    }

    entries.sort((a, b) => b.trophies - a.trophies || (a.isSelf ? -1 : 1));
    return entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
  }

  public async signOut(): Promise<void> {
    await backendClient.signOut();
    this.resetLocalSessionMemory();
  }

  public async deleteAccount(): Promise<{ ok: boolean; error?: string }> {
    const res = await backendClient.deleteAccount();
    if (res.ok) {
      this.resetLocalSessionMemory();
    }
    return res;
  }

  private resetLocalSessionMemory(): void {
    this.devPreviewMode = false;
    this.practiceMode = false;
    this.trophies = 0;
    this.coins = 0;
    this.unlockedThemes = ["meadow"];
    this.activeTheme = "meadow";
    this.ageBracket = "unknown";
    this.todayDailyBest = 0;
    this.setProgress(createProgress());
    this.activeServerRunId = null;
    this.lastRunSummary = null;
    this.lastBattleResult = null;
    this.lastOpponent = null;
    this.cachedNextOpponent = null;
    this.notifyState();
  }
}

export const gameSession = new GameSession();
