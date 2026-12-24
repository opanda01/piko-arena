import { addStat, getFirstBattleBucket, trackInstall, trackReturn, type StatsRecord } from "@piko-arena/core";
import { getTodayYmd } from "../state/gameSession.js";
import { backendClient } from "./backendClient.js";

const KEY = "piko.stats.v1";

let record: StatsRecord | null = null;
let sending = false;

function load(): StatsRecord | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as StatsRecord | null;
    return saved && Array.isArray(saved.seen) && Array.isArray(saved.queue) ? saved : null;
  } catch {
    return null;
  }
}

function save(next: StatsRecord): void {
  record = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: nothing is remembered, so nothing is counted twice either
  }
}

/** Sends what is waiting. Anything that fails stays queued for the next launch. */
async function flush(): Promise<void> {
  if (sending || import.meta.env.DEV) return;
  sending = true;
  while (record?.queue[0]) {
    const { installDay, queue } = record;
    if (!(await backendClient.countPlayStat({ installDay, ...queue[0]! }))) break;
    save({ ...record, queue: record.queue.slice(1) });
  }
  sending = false;
}

export const playStats = {
  /** `isNew` is false for players from before counting started; they are never counted. */
  launch(isNew: boolean): void {
    const saved = load();
    if (!saved && !isNew) return;
    const today = getTodayYmd();
    const days = saved ? Math.round((Date.parse(today) - Date.parse(saved.installDay)) / 86_400_000) : 0;
    save(saved ? trackReturn(saved, days) : trackInstall(today));
    void flush();
  },

  firstBattle(): void {
    if (!record || record.seen.includes("first_battle")) return;
    save(addStat(record, "first_battle", getFirstBattleBucket(performance.now() / 1000)));
    void flush();
  },

  firstRun(result: "won" | "left"): void {
    if (!record) return;
    save(addStat(record, "first_run", result));
    void flush();
  },
};
