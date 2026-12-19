import {
  applyTrophyDeltaWithFloor,
  buyFromRunShop,
  computeActiveSynergies,
  createRunState,
  getLeagueForTrophies,
  getTrophyDeltaForRun,
  hasAnyBoardUnit,
  moveRunUnit,
  rerollRunShop,
  resolveRunRound,
  selectOpponentLineup,
  sellRunUnit,
  type ActiveSynergy,
  type BalanceConfig,
  type BattleResult,
  type BoardLayout,
  type BotLineupEntry,
  type LeagueDef,
  type RunState,
  type UnitDef,
  type ZoneRef,
} from "@piko-arena/core";
import rawBalance from "@data/balance.json";
import rawBots from "@data/bots.json";

const STORAGE_KEY = "piko_arena_profile_v2";

export type MergeRulePreset = "hybrid" | "classic" | "double";

interface SavedProfile {
  trophies: number;
  layout: BoardLayout;
  mergePreset: MergeRulePreset;
}

export interface RunEndSummary {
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
}

class GameSession {
  public config: BalanceConfig;
  public bots: BotLineupEntry[];
  public run: RunState;
  public trophies: number;
  public mergePreset: MergeRulePreset = "hybrid";
  public battleSpeed: number = 1;
  public lastBattleResult: BattleResult | null = null;
  public lastOpponent: BotLineupEntry | null = null;
  public lastRunSummary: RunEndSummary | null = null;
  private unitMap: Map<string, UnitDef>;

  constructor() {
    this.config = structuredClone(rawBalance) as BalanceConfig;
    this.bots = rawBots as BotLineupEntry[];
    this.unitMap = new Map(this.config.units.map((u) => [u.id, u]));

    const saved = this.loadProfile();
    this.trophies = saved.trophies;
    this.config.board.layout = saved.layout;
    this.applyMergePreset(saved.mergePreset, false);

    this.run = createRunState(this.config, this.generateSeed());
  }

  private loadProfile(): SavedProfile {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedProfile>;
        const preset: MergeRulePreset =
          parsed.mergePreset === "classic" || parsed.mergePreset === "double"
            ? parsed.mergePreset
            : "hybrid";
        return {
          trophies: typeof parsed.trophies === "number" ? parsed.trophies : 0,
          layout: parsed.layout === "2x2" ? "2x2" : "1x4",
          mergePreset: preset,
        };
      }
    } catch {
      // Ignore storage failures
    }
    return {
      trophies: 0,
      layout: this.config.board.layout,
      mergePreset: "hybrid",
    };
  }

  private saveProfile(): void {
    try {
      const data: SavedProfile = {
        trophies: this.trophies,
        layout: this.config.board.layout,
        mergePreset: this.mergePreset,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage failures
    }
  }

  private generateSeed(): number {
    return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  public getUnitDef(id: string): UnitDef {
    const def = this.unitMap.get(id);
    if (!def) throw new Error(`Unknown unit ${id}`);
    return def;
  }

  public getCurrentLeague(): LeagueDef {
    return getLeagueForTrophies(this.trophies, this.config.run.leagues);
  }

  public getActiveSynergies(): ActiveSynergy[] {
    return computeActiveSynergies({ slots: this.run.board }, this.config);
  }

  public getNextOpponent(): BotLineupEntry {
    return selectOpponentLineup(this.bots, this.run.round, this.trophies, this.run.seed);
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
    const result = resolveRunRound(
      this.run,
      { slots: opp.slots, nickname: opp.nickname },
      this.config
    );
    this.lastBattleResult = result;

    if (this.run.status === "finished") {
      const delta = getTrophyDeltaForRun(this.run.wins, this.config);
      const prev = this.trophies;
      const applied = applyTrophyDeltaWithFloor(prev, delta, this.config.run.leagues);
      this.trophies = applied.newTrophies;
      this.saveProfile();

      this.lastRunSummary = {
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
      };
    }

    return result;
  }

  public startNewRun(): void {
    this.lastBattleResult = null;
    this.lastOpponent = null;
    this.lastRunSummary = null;
    this.run = createRunState(this.config, this.generateSeed());
  }
}

export const gameSession = new GameSession();
