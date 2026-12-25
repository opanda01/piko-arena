/** On/off preferences that belong to the device rather than the player's account. */
export type DevicePref = "sound" | "music" | "haptics" | "holdHint";

const key = (pref: DevicePref) => `piko.pref.${pref}`;

export function readPref(pref: DevicePref): boolean {
  try {
    return window.localStorage.getItem(key(pref)) !== "0";
  } catch {
    return true;
  }
}

export function writePref(pref: DevicePref, enabled: boolean): void {
  try {
    window.localStorage.setItem(key(pref), enabled ? "1" : "0");
  } catch {
    // Storage unavailable: the preference lasts for this session only
  }
}
