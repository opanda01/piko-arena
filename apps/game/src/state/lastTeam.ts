import type { SlotUnit } from "@piko-arena/core";

const KEY = "piko.lastTeam.v1";

const DEFAULT_TEAM: (SlotUnit | null)[] = [
  { unitId: "sovalye", star: 1 },
  { unitId: "golge_kedi", star: 1 },
  { unitId: "okcu", star: 1 },
  { unitId: "alev_topu", star: 1 },
];

/** Decoration only, so it stays on the device instead of the server. */
export function loadLastTeam(): (SlotUnit | null)[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as unknown;
    return Array.isArray(saved) && saved.length === 4 ? saved : DEFAULT_TEAM;
  } catch {
    return DEFAULT_TEAM;
  }
}

export function saveLastTeam(team: readonly (SlotUnit | null)[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(team));
  } catch {
    // Storage may be blocked; the island then shows the default team next time
  }
}
