import {
  applyTrophyDeltaWithFloor,
  ARENA_THEMES,
  buyFromRunShop,
  computeActiveSynergies,
  computeChestReward,
  createRunState,
  generateSafeNickname,
  getDailyChallengeSeed,
  getLeagueForTrophies,
  getTrophyDeltaForRun,
  hasAnyBoardUnit,
  moveRunUnit,
  rerollRunShop,
  resolveRunRound,
  selectOpponentLineup,
  sellRunUnit,
  type ActiveSynergy,
  type ArenaThemeId,
  type BalanceConfig,
  type BattleResult,
  type BoardLayout,
  type BotLineupEntry,
  type ChestReward,
  type LeagueDef,
  type RunState,
  type UnitDef,
  type ZoneRef,
} from "@piko-arena/core";
import rawBalance from "@data/balance.json";
import rawBots from "@data/bots.json";
import { backendClient } from "../services/backendClient.js";
import { getLocale } from "../i18n/index.js";

const STORAGE_KEY = "piko_arena_profile_v3";

export type MergeRulePreset = "hybrid" | "classic" | "double";
export type RunMode = "arena" | "daily";

interface SavedProfile {
  nickname: string;
  trophies: number;
  coins: number;
  unlockedThemes: ArenaThemeId[];
  activeTheme: ArenaThemeId;
  dailyBestByDate: Record<string, number>;
  layout: BoardLayout;
  mergePreset: MergeRulePreset;
}

export interface RunEndSummary {
  mode: RunMode;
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
  dailyBestWins: number;
}

export function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

class GameSession {
  public config: BalanceConfig;
  public bots: BotLineupEntry[];
  public run: RunState;
  public runMode: RunMode = "arena";
  public nickname: string;
  public trophies: number;
  public coins: number;
  public unlockedThemes: ArenaThemeId[];
  public activeTheme: ArenaThemeId;
  public dailyBestByDate: Record<string, number>;
  public mergePreset: MergeRulePreset = "hybrid";
  public battleSpeed: number = 1;
  public lastBattleResult: BattleResult | null = null;
  public lastOpponent: BotLineupEntry | null = null;
  public lastRunSummary: RunEndSummary | null = null;
  private cachedNextOpponent: { round: number; entry: BotLineupEntry } | null = null;
  private unitMap: Map<string, UnitDef>;

  constructor() {
    this.config = structuredClone(rawBalance) as BalanceConfig;
    this.bots = rawBots as BotLineupEntry[];
    this.unitMap = new Map(this.config.units.map((u) => [u.id, u]));

    const saved = this.loadProfile();
    this.nickname = saved.nickname;
    this.trophies = saved.trophies;
    this.coins = saved.coins;
    this.unlockedThemes = saved.unlockedThemes;
    this.activeTheme = saved.activeTheme;
    this.dailyBestByDate = saved.dailyBestByDate;
    this.config.board.layout = saved.layout;
    this.applyMergePreset(saved.mergePreset, false);

    this.run = createRunState(this.config, this.generateSeed());
    void backendClient.initAnonymousSession(this.nickname);
  }

  private loadProfile(): SavedProfile {
    const defaultNick = generateSafeNickname(this.generateSeed(), getLocale());
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedProfile>;
        const preset: MergeRulePreset =
          parsed.mergePreset === "classic" || parsed.mergePreset === "double"
            ? parsed.mergePreset
            : "hybrid";
        const unlocked: ArenaThemeId[] =
          Array.isArray(parsed.unlockedThemes) && parsed.unlockedThemes.length > 0
            ? (parsed.unlockedThemes as ArenaThemeId[])
            : ["meadow"];
        const active: ArenaThemeId =
          parsed.activeTheme && unlocked.includes(parsed.activeTheme)
            ? parsed.activeTheme
            : "meadow";

        return {
          nickname: typeof parsed.nickname === "string" && parsed.nickname.length >= 3 ? parsed.nickname : defaultNick,
          trophies: typeof parsed.trophies === "number" ? parsed.trophies : 0,
          coins: typeof parsed.coins === "number" ? parsed.coins : 0,
          unlockedThemes: unlocked,
          activeTheme: active,
          dailyBestByDate: parsed.dailyBestByDate ?? {},
          layout: parsed.layout === "1x4" ? "1x4" : "2x2",
          mergePreset: preset,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return {
      nickname: defaultNick,
      trophies: 0,
      coins: 0,
      unlockedThemes: ["meadow"],
      activeTheme: "meadow",
      dailyBestByDate: {},
      layout: "2x2",
      mergePreset: "hybrid",
    };
  }

  private saveProfile(): void {
    try {
      const data: SavedProfile = {
        nickname: this.nickname,
        trophies: this.trophies,
        coins: this.coins,
        unlockedThemes: this.unlockedThemes,
        activeTheme: this.activeTheme,
        dailyBestByDate: this.dailyBestByDate,
        layout: this.config.board.layout,
        mergePreset: this.mergePreset,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }

  private generateSeed(): number {
    return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  public isOnline(): boolean {
    return backendClient.online;
  }

  public rerollSafeNickname(): string {
    this.nickname = generateSafeNickname(this.generateSeed(), getLocale());
    this.saveProfile();
    return this.nickname;
  }

  public getTodayDailyBest(): number {
    return this.dailyBestByDate[getTodayYmd()] ?? 0;
  }

  public unlockOrEquipTheme(themeId: ArenaThemeId): "equipped" | "unlocked" | "insufficient_coins" {
    if (this.unlockedThemes.includes(themeId)) {
      this.activeTheme = themeId;
      this.saveProfile();
      return "equipped";
    }
    const def = ARENA_THEMES.find((x) => x.id === themeId);
    if (!def) return "insufficient_coins";
    if (this.coins < def.costCoins) return "insufficient_coins";

    this.coins -= def.costCoins;
    this.unlockedThemes.push(themeId);
    this.activeTheme = themeId;
    this.saveProfile();
    return "unlocked";
  }

  public getUnitDef(id: string): UnitDef {
    const def = this.unitMap.get(id);
    if (!def) throw new Error(`Unknown unit ${id}`);
    return def;
  }

  public getCurrentLeague(): LeagueDef {
    return getLeagueForTrophies(this.trophies, this.config.run.leagues);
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
    if (this.cachedNextOpponent && this.cachedNextOpponent.round === this.run.round) {
      return this.cachedNextOpponent.entry;
    }
    const local = selectOpponentLineup(this.bots, this.run.round, this.trophies, this.run.seed);
    this.cachedNextOpponent = { round: this.run.round, entry: local };

    // Fire background online match lookup if Supabase is connected (for next round/refresh)
    if (backendClient.online && this.runMode === "arena") {
      const targetRound = this.run.round;
      void backendClient
        .matchOpponent(targetRound, this.trophies, this.config.version, this.bots, this.run.seed)
        .then((remote) => {
          if (this.run.round === targetRound) {
            this.cachedNextOpponent = { round: targetRound, entry: remote };
          }
        });
    }
    return local;
  }

  public toggleLayout(): BoardLayout {
    this.config.board.layout = this.config.board.layout === "1x4" ? "2x2" : "1x4";
    this.saveProfile();
    return this.config.board.layout;
  }

  public getMergePresetLabel(): string {
    if (this.mergePreset === "hybrid") return "3+2";
    if (this.mergePreset === "classic") return "3+3";
    return "2+2";
  }

  public applyMergePreset(preset: MergeRulePreset, save = true): void {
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
    if (save) this.saveProfile();
  }

  public cycleMergePreset(): MergeRulePreset {
    const order: MergeRulePreset[] = ["hybrid", "classic", "double"];
    const next = order[(order.indexOf(this.mergePreset) + 1) % order.length] ?? "hybrid";
    this.applyMergePreset(next, true);
    return next;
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
      this.config
    );
    this.lastBattleResult = result;

    if (this.run.status === "finished") {
      const chest = computeChestReward(this.run.wins);
      const today = getTodayYmd();

      let delta = 0;
      const prev = this.trophies;
      let applied = applyTrophyDeltaWithFloor(prev, 0, this.config.run.leagues);

      if (this.runMode === "arena") {
        delta = getTrophyDeltaForRun(this.run.wins, this.config);
        applied = applyTrophyDeltaWithFloor(prev, delta, this.config.run.leagues);
        this.trophies = applied.newTrophies;
      } else {
        const prevBest = this.dailyBestByDate[today] ?? 0;
        if (this.run.wins > prevBest) {
          this.dailyBestByDate[today] = this.run.wins;
        }
      }

      this.saveProfile();

      this.lastRunSummary = {
        mode: this.runMode,
        outcome: this.run.outcome === "victory" ? "victory" : "defeat",
        wins: this.run.wins,
        losses: this.run.losses,
        rounds: this.run.history.length,
        trophyDelta: delta,
        previousTrophies: prev,
        newTrophies: applied.newTrophies,
        previousLeague: applied.previousLeague,
        newLeague: applied.newLeague,
        promoted: applied.promoted,
        floorSaved: delta < 0 && applied.newTrophies > prev + delta,
        chest,
        chestOpened: false,
        dailyBestWins: this.dailyBestByDate[today] ?? this.run.wins,
      };

      // Submit to Supabase verify-run asynchronously if online
      void backendClient.submitVerifiedRun({
        mode: this.runMode,
        dailyDate: this.runMode === "daily" ? today : undefined,
        seed: this.run.seed,
        balanceVersion: this.config.version,
        nickname: this.nickname,
        history: this.run.history,
      });
    }

    return result;
  }

  public openPendingChest(): number {
    if (!this.lastRunSummary || this.lastRunSummary.chestOpened) return 0;
    this.lastRunSummary.chestOpened = true;
    const reward = this.lastRunSummary.chest.coins;
    this.coins += reward;
    this.saveProfile();
    return reward;
  }

  public startNewRun(mode: RunMode = "arena"): void {
    this.runMode = mode;
    this.lastBattleResult = null;
    this.lastOpponent = null;
    this.lastRunSummary = null;
    this.cachedNextOpponent = null;

    const seed =
      mode === "daily" ? getDailyChallengeSeed(getTodayYmd()) : this.generateSeed();
    this.run = createRunState(this.config, seed);
  }
}

export const gameSession = new GameSession();
