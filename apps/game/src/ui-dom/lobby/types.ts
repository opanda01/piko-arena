import type { ArenaThemeId } from "@piko-arena/core";
import type { RunMode } from "../../state/gameSession.js";
import type { ModalController } from "../SettingsModal.js";

export type LobbyTab = "store" | "heroes" | "battle" | "road" | "rank";

export interface LobbyCallbacks {
  onPlay: (mode: RunMode) => void;
  onThemeChanged: (theme: ArenaThemeId) => void;
  onOpenSettings: () => void;
  onReconnect: () => void;
}

/** What a tab may ask of the surrounding lobby. */
export interface LobbyHost {
  readonly modals: ModalController;
  readonly cb: LobbyCallbacks;
  render(): void;
  goTo(tab: LobbyTab): void;
  showToast(message: string): void;
}

export interface LobbyTabView {
  render(): string;
  bind(root: HTMLElement): void;
}
