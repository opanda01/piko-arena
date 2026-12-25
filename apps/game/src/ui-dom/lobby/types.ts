import type { ArenaThemeId, Claim } from "@piko-arena/core";
import type { RunMode } from "../../state/gameSession.js";
import type { RevealContainer } from "../RewardReveal.js";
import type { ModalController } from "../SettingsModal.js";

export type LobbyTab = "store" | "heroes" | "battle" | "road" | "rank";

export interface LobbyCallbacks {
  onPlay: (mode: RunMode) => void;
  onThemeChanged: (theme: ArenaThemeId) => void;
  onOpenSettings: () => void;
  onSaveProgress: () => void;
  onReconnect: () => void;
}

/** What a tab may ask of the surrounding lobby. */
export interface LobbyHost {
  readonly modals: ModalController;
  readonly cb: LobbyCallbacks;
  render(): void;
  goTo(tab: LobbyTab): void;
  showToast(message: string): void;
  /** Claims a reward, reveals it full screen and redraws the tab. */
  collect(claim: Claim, title: string, container?: RevealContainer["kind"]): Promise<void>;
}

export interface LobbyTabView {
  render(): string;
  bind(root: HTMLElement): void;
  /** Runs once when the player opens the tab, after it was drawn. */
  onOpen?(root: HTMLElement): void;
}
