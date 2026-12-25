import {
  applyClaim,
  applyRunToProgress,
  applyTrophyDeltaWithFloor,
  ARENA_THEMES,
  buyFromRunShop,
  computeActiveSynergies,
  computeChestReward,
  createFirstRun,
  createPlannedRun,
  createProgress,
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
  pickBotOpponents,
  replayRun,
  rerollRunShop,
  resolveRunRound,
  rollDay,
  sellRunUnit,
  type ActiveSynergy,
  type ArenaThemeId,
  type BalanceConfig,
  type BattleResult,
  type BotLineupEntry,
  type ChestReward,
  type Claim,
  type LeagueDef,
  type MasteryTier,
  type ProgressState,
  type Rarity,
  type Reward,
  type RunAction,
  type RunOpponent,
  type RunPlan,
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
  type BootstrapResult,
  type ConflictPreview,
  type LoadedAccount,
  type ServerProfile,
  type TrophyLeaderboardEntry,
} from "../services/backendClient.js";
import { reportError } from "../services/errorReporter.js";
import { SignInError, type SignInProblem } from "../services/googleSignIn.js";
import { loadLastTeam, saveLastTeam } from "./lastTeam.js";
import {
  forgetAllRuns,
  forgetRun,
  handOverRuns,
  loadRun,
  saveRun,
  type RunRecord,
  type RunSlot,
  type SavedRun,
} from "./savedRuns.js";
import { getLocale, setLocale, toggleLocale, type Locale } from "../i18n/index.js";

export type { AgeBracket, ConflictPreview, SignInProblem, TrophyLeaderboardEntry };
export type RunMode = "arena" | "daily";

export type SignInResult =
  /** `returning` is a player whose game from before has been loaded. */
  | { status: "done"; returning: boolean }
  | { status: "conflict"; preview: ConflictPreview }
  | { status: "failed"; problem: SignInProblem };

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
  /** `failed` can be sent again, `lost` cannot. */
  verificationStatus: "verifying" | "verified" | "failed" | "lost";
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
  /** Bundled numbers at first, then the ones the server hands out with every run. */
  public config = structuredClone(rawBalance) as BalanceConfig;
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
  public devPreviewMode = false;
  /** Offline runs against local bots; never touches server-owned progress. */
  public practiceMode = false;
  /** Guided three-win run played before any account exists; it stays on the device. */
  public firstRunActive = false;

  // Ephemeral match / UI state
  public battleSpeed = 1;
  public lastBattleResult: BattleResult | null = null;
  public lastOpponent: RunOpponent | null = null;
  public lastRunSummary: RunEndSummary | null = null;

  /** The plan and the player's moves; the server plays the run again from them. */
  private record: RunRecord;
  private stateListeners = new Set<() => void>();

  constructor() {
    this.nickname = generateSafeNickname(this.generateSeed(), getLocale());
    this.record = this.createLocalRecord("arena");
    this.run = createPlannedRun(this.record.plan);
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
    if (res.status === "ready") await this.loadAccount(res);
    return res;
  }

  public async completeAgeGate(bracket: "under_13" | "13_plus"): Promise<boolean> {
    const res = await backendClient.completeAgeGate(bracket, getLocale(), getTodayYmd());
    if (!res) return false;
    await this.loadAccount(res);
    return true;
  }

  private async loadAccount({ profile, todayDailyBest }: LoadedAccount): Promise<void> {
    this.applyServerProfile(profile, todayDailyBest);
    await this.loadProgress();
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

  public hasAccount(): boolean {
    return backendClient.session !== null;
  }

  public getGoogleEmail(): string | null {
    return backendClient.getGoogleEmail();
  }

  public canUseGoogle(): boolean {
    return backendClient.canUseGoogle();
  }

  /** Only guests of 13 and older are asked for a Google account. */
  public canLinkAccount(): boolean {
    return (
      this.ageBracket === "13_plus" && this.isAnonymous() && this.isOnline() && this.canUseGoogle()
    );
  }

  public getTodayDailyBest(): number {
    return this.todayDailyBest;
  }

  public async rerollNickname(): Promise<string | null> {
    const name = this.localOnly
      ? generateSafeNickname(this.generateSeed(), getLocale())
      : await backendClient.rerollNickname();
    if (name) {
      this.nickname = name;
      this.notifyState();
    }
    return name;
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
    const def = this.config.units.find((u) => u.id === id);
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

  /** The same kind of plan the server makes, for practice and the developer preview. */
  private createLocalRecord(mode: RunMode): RunRecord {
    const daily = mode === "daily";
    const seed = daily ? getDailyChallengeSeed(getTodayYmd()) : this.generateSeed();
    const plan: RunPlan = {
      seed,
      units: daily ? this.config.units.map((u) => u.id) : this.getUnlockedUnits(),
      opponents: pickBotOpponents(rawBots as BotLineupEntry[], seed, daily ? null : this.trophies),
      config: this.config,
    };
    return { runId: null, playerId: null, expiresAt: null, plan, actions: [] };
  }

  private slotOf(mode: RunMode): RunSlot {
    return this.practiceMode ? "practice" : mode;
  }

  /** A run of this mode that is not over, or whose chest is still closed. */
  public getOpenRun(mode: RunMode): SavedRun | null {
    const saved = loadRun(this.slotOf(mode));
    if (!saved || saved.playerId !== (this.localOnly ? null : backendClient.user?.id)) return null;
    if (saved.expiresAt && Date.parse(saved.expiresAt) < Date.now()) return null;
    // Yesterday's challenge ends with the day
    if (mode === "daily" && saved.plan.seed !== getDailyChallengeSeed(getTodayYmd())) return null;
    return saved;
  }

  /** Replays the moves made so far, so a fresh run and one that was left half-way start alike. */
  private beginRun(mode: RunMode, record: RunRecord): boolean {
    const run = replayRun(record.plan, record.actions);
    if (!run) return false;
    this.resetRunState(mode);
    this.record = record;
    this.config = record.plan.config;
    this.run = run;
    if (run.status === "finished") this.endRun();
    else saveRun(this.slotOf(mode), record, run);
    return true;
  }

  private note(action: RunAction): void {
    if (this.firstRunActive) return;
    this.record.actions.push(action);
    saveRun(this.slotOf(this.runMode), this.record, this.run);
  }

  public getNextLeague(): LeagueDef | null {
    const cur = this.getCurrentLeague();
    const idx = this.config.run.leagues.findIndex((l) => l.id === cur.id);
    return this.config.run.leagues[idx + 1] ?? null;
  }

  public getActiveSynergies(): ActiveSynergy[] {
    return computeActiveSynergies({ slots: this.run.board }, this.config);
  }

  public getNextOpponent(): RunOpponent {
    if (this.firstRunActive) return getFirstRunOpponent(this.run);
    return this.record.plan.opponents[this.run.round - 1]!;
  }

  public cycleSpeed(): number {
    const speeds = [0.5, 1, 2, 4];
    const idx = speeds.indexOf(this.battleSpeed);
    this.battleSpeed = speeds[(idx + 1) % speeds.length] ?? 1;
    return this.battleSpeed;
  }

  public buy(offer: number, to?: ZoneRef) {
    const result = buyFromRunShop(this.run, offer, this.config, to);
    if (result.ok) this.note({ type: "buy", offer, to });
    return result;
  }

  public reroll(): boolean {
    const done = rerollRunShop(this.run, this.config);
    if (done) this.note({ type: "reroll" });
    return done;
  }

  public move(from: ZoneRef, to: ZoneRef): boolean {
    const done = moveRunUnit(this.run, from, to);
    if (done) this.note({ type: "move", from, to });
    return done;
  }

  public sell(from: ZoneRef): boolean {
    const done = sellRunUnit(this.run, from, this.config);
    if (done) this.note({ type: "sell", from });
    return done;
  }

  public canFight(): boolean {
    return hasAnyBoardUnit(this.run);
  }

  public startBattle(): BattleResult {
    const opp = this.getNextOpponent();
    this.lastOpponent = opp;
    const result = resolveRunRound(this.run, opp, this.runConfig);
    this.note({ type: "fight" });
    this.lastBattleResult = result;
    if (result.winner === "A") {
      this.lastTeam = this.run.board.map((u) => (u ? { ...u } : null));
      saveLastTeam(this.lastTeam);
    }

    if (this.run.status === "finished" && !this.firstRunActive) this.endRun();
    return result;
  }

  private endRun(): void {
    const { wins, losses, history } = this.run;
    const counts = this.runMode === "arena" && !this.practiceMode;
    const delta = counts ? getTrophyDeltaForRun(wins, this.config) : 0;
    const applied = applyTrophyDeltaWithFloor(this.trophies, delta, this.config.run.leagues);
    const summary: RunEndSummary = {
      runId: this.record.runId,
      mode: this.runMode,
      practice: this.practiceMode,
      outcome: this.run.outcome === "victory" ? "victory" : "defeat",
      wins,
      losses,
      trophyDelta: delta,
      previousTrophies: this.trophies,
      ...applied,
      floorSaved: delta < 0 && applied.newTrophies > this.trophies + delta,
      chest: computeChestReward(wins),
      chestOpened: false,
      masteryUps: [],
      dailyBestWins: Math.max(this.todayDailyBest, wins),
      verificationStatus: this.localOnly ? "verified" : "verifying",
    };
    this.lastRunSummary = summary;

    if (!this.localOnly) {
      // Strictly server-authoritative: trophies and coins wait for the server's own result
      void this.verifyFinishedRun();
      return;
    }
    this.settleRun();
    if (this.practiceMode) return;

    const before = this.progress;
    const played = history.map((h) => ({ won: h.winner === "A", slots: h.playerSlots }));
    this.trophies = applied.newTrophies;
    if (this.runMode === "daily") this.todayDailyBest = summary.dailyBestWins;
    this.setProgress(
      applyRunToProgress(this.progress, played, this.trophies, getTodayYmd(), this.config)
    );
    summary.masteryUps = findMasteryUps(before, this.progress);
  }

  /** The result has arrived and nothing is left to collect, so the next run can start. */
  private settleRun(): void {
    forgetRun(this.slotOf(this.runMode));
  }

  public async verifyFinishedRun(): Promise<void> {
    const summary = this.lastRunSummary;
    if (!summary?.runId || summary.verificationStatus === "verified") return;

    summary.verificationStatus = "verifying";
    this.notifyState();

    const { result, status } = await backendClient.finishRun(summary.runId, this.record.actions);
    if (!result) {
      // Unknown, expired or impossible runs stay refused, however often the app asks
      const refused = [400, 404, 410, 422].includes(status);
      summary.verificationStatus = refused ? "lost" : "failed";
      if (refused) {
        this.settleRun();
        reportError(new Error(`The server refused a run (${status})`));
      }
      this.notifyState();
      return;
    }
    if (result.wins !== summary.wins || result.losses !== summary.losses) {
      reportError(new Error("The server saw a different result for a run"));
    }

    const { leagues } = this.config.run;
    const previousLeague = getLeagueForTrophies(result.previousTrophies, leagues);
    const newLeague = getLeagueForTrophies(result.newTrophies, leagues);

    // A daily result can be older than the latest arena run and leaves the trophies alone
    if (summary.mode === "daily") this.todayDailyBest = result.dailyBestWins;
    else this.trophies = result.newTrophies;
    const before = this.progress;
    this.setProgress(result.progress ? normalizeProgress(result.progress) : this.progress);

    Object.assign(summary, {
      wins: result.wins,
      losses: result.losses,
      trophyDelta: result.trophyDelta,
      previousTrophies: result.previousTrophies,
      newTrophies: result.newTrophies,
      previousLeague,
      newLeague,
      promoted: newLeague.minTrophies > previousLeague.minTrophies,
      floorSaved:
        result.trophyDelta < 0 && result.newTrophies > result.previousTrophies + result.trophyDelta,
      chest: computeChestReward(result.wins),
      masteryUps: findMasteryUps(before, this.progress),
      dailyBestWins: result.dailyBestWins,
      verificationStatus: "verified",
    } satisfies Partial<RunEndSummary>);
    this.notifyState();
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
    this.settleRun();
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
  }

  /** Goes on with the open run of this mode, or starts a new one. */
  public async enterRun(
    requestedMode: RunMode
  ): Promise<"started" | "unavailable" | "update_required"> {
    // The daily challenge is a shared ranking, so practice always plays an arena run
    const mode: RunMode = this.practiceMode ? "arena" : requestedMode;
    const open = this.getOpenRun(mode);
    if (open && this.beginRun(mode, open)) return "started";

    if (this.localOnly) {
      this.beginRun(mode, this.createLocalRecord(mode));
      return "started";
    }

    const { run, updateRequired } = await backendClient.startRun(mode);
    if (!run) return updateRequired ? "update_required" : "unavailable";
    this.beginRun(mode, { ...run, playerId: backendClient.user?.id ?? null, actions: [] });
    return "started";
  }

  private signInFailure(error: unknown): SignInResult {
    const problem = error instanceof SignInError ? error.problem : "failed";
    // Google also calls it cancelled when the app is not set up right in its console
    const isSetup = error instanceof Error && error.message.includes("reauth");
    if (problem === "failed" || isSetup) reportError(error);
    return { status: "failed", problem };
  }

  /** From the welcome dialog, when the phone has no account yet. */
  public async signInWithGoogle(): Promise<SignInResult> {
    try {
      const account = await backendClient.signInWithGoogle(getLocale(), getTodayYmd());
      await this.loadAccount(account);
      return { status: "done", returning: !account.isNew };
    } catch (error) {
      return this.signInFailure(error);
    }
  }

  /** Saves the game of a guest with a Google account. */
  public async linkGoogle(): Promise<SignInResult> {
    try {
      const preview = await backendClient.linkGoogle();
      if (!preview) {
        this.notifyState();
        return { status: "done", returning: false };
      }
      // Nothing has been played on this phone, so there is nothing to choose
      if (preview.local.verifiedRunsCount === 0 && (await this.resolveConflict("keep_cloud"))) {
        return { status: "done", returning: true };
      }
      return { status: "conflict", preview };
    } catch (error) {
      return this.signInFailure(error);
    }
  }

  public async resolveConflict(choice: "keep_cloud" | "keep_local"): Promise<boolean> {
    const guestId = backendClient.user?.id;
    const { profile, error } = await backendClient.resolveConflict(choice);
    if (!profile) {
      reportError(new Error(`Choosing a game failed: ${error}`));
      return false;
    }
    if (choice === "keep_local" && guestId) handOverRuns(guestId, profile.id);
    const todayDailyBest = await backendClient.fetchTodayDailyBest(getTodayYmd());
    await this.loadAccount({ profile, todayDailyBest });
    return true;
  }

  public cancelConflict(): void {
    backendClient.cancelConflict();
  }

  public async fetchLeaderboard(
    scope: "league" | "global"
  ): Promise<TrophyLeaderboardEntry[] | null> {
    if (!this.localOnly) return backendClient.fetchTrophyLeaderboard(scope);
    const { nickname, trophies } = this;
    return [{ rank: 1, nickname, trophies, league: this.getCurrentLeague().id, isSelf: true }];
  }

  public async signOut(): Promise<void> {
    await backendClient.signOut();
    this.resetLocalSessionMemory();
  }

  public async deleteAccount(): Promise<{ ok: boolean }> {
    const res = await backendClient.deleteAccount();
    if (res.ok) this.resetLocalSessionMemory();
    else reportError(new Error(`Deleting an account failed: ${res.error}`));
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
    forgetAllRuns();
    this.lastRunSummary = null;
    this.lastBattleResult = null;
    this.lastOpponent = null;
    this.notifyState();
  }
}

export const gameSession = new GameSession();
