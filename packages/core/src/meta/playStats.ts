/**
 * Anonymous play counters. The device only remembers the day it first ran the game; the server adds
 * one to a daily total and never learns which player it came from.
 */
export type PlayEvent = "install" | "first_battle" | "first_run" | "return";

export interface PlayStat {
  event: PlayEvent;
  value: string;
}

export interface StatsRecord {
  /** All counts belong to this day, so "came back on day 1" divides directly by "installed". */
  installDay: string;
  /** Events already queued once on this device. */
  seen: string[];
  queue: PlayStat[];
}

const RETURN_DAYS = [1, 7];

/** Upper limits in seconds for the time from opening the app to the first battle. */
const FIRST_BATTLE_LIMITS = [5, 10, 20, 40] as const;

export function addStat(record: StatsRecord, event: PlayEvent, value: string): StatsRecord {
  const key = event === "return" ? `${event}:${value}` : event;
  if (record.seen.includes(key)) return record;
  return { ...record, seen: [...record.seen, key], queue: [...record.queue, { event, value }] };
}

export function trackInstall(today: string): StatsRecord {
  return addStat({ installDay: today, seen: [], queue: [] }, "install", "new");
}

export function trackReturn(record: StatsRecord, daysSinceInstall: number): StatsRecord {
  return RETURN_DAYS.includes(daysSinceInstall) ? addStat(record, "return", `d${daysSinceInstall}`) : record;
}

export function getFirstBattleBucket(seconds: number): string {
  const limit = FIRST_BATTLE_LIMITS.find((max) => seconds <= max);
  return limit ? `to_${limit}` : "over_40";
}
