export type TutorialStep = "buy" | "place" | "fight";

const STORAGE_KEY = "piko.tutorial.done.v1";
const ORDER: readonly TutorialStep[] = ["buy", "place", "fight"];

/** First-run coach marks. Progress is per device and never affects the run itself. */
class Tutorial {
  private index = 0;
  private finished: boolean;

  constructor() {
    try {
      this.finished = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      this.finished = false;
    }
  }

  public get step(): TutorialStep | null {
    return this.finished ? null : (ORDER[this.index] ?? null);
  }

  public get position(): { current: number; total: number } {
    return { current: this.index + 1, total: ORDER.length };
  }

  /** Advances only when the player completes the step currently being taught. */
  public complete(step: TutorialStep): void {
    if (this.step !== step) return;
    this.index += 1;
    if (this.index >= ORDER.length) this.finish();
  }

  public finish(): void {
    this.finished = true;
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Private mode: the coach marks simply show again next time
    }
  }
}

export const tutorial = new Tutorial();
