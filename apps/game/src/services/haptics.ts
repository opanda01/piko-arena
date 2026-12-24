import { readPref, writePref } from "../state/devicePrefs.js";

const PATTERNS = {
  tap: 12,
  merge: [18, 40, 28],
  towerHit: 45,
  towerFall: [70, 50, 130],
} as const;

/** Vibration feedback; silently does nothing on devices without a vibration motor. */
class Haptics {
  public enabled = readPref("haptics");

  public toggle(): boolean {
    this.enabled = !this.enabled;
    writePref("haptics", this.enabled);
    return this.enabled;
  }

  public play(pattern: keyof typeof PATTERNS): void {
    if (!this.enabled || typeof navigator.vibrate !== "function") return;
    const p = PATTERNS[pattern];
    navigator.vibrate(typeof p === "number" ? p : [...p]);
  }
}

export const haptics = new Haptics();
