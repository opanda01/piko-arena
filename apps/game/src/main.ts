import "./ui-dom/styles.css";
import Phaser from "phaser";
import { gameSession, type RunMode } from "./state/gameSession.js";
import { ArenaScene } from "./scenes/ArenaScene.js";
import { ModalController } from "./ui-dom/SettingsModal.js";
import { LobbyView } from "./ui-dom/LobbyView.js";
import { MatchView } from "./ui-dom/MatchView.js";

const shell = document.getElementById("shell")!;
const lobbyRoot = document.getElementById("lobby-layer")!;
const matchRoot = document.getElementById("match-layer")!;
const modalRoot = document.getElementById("modal-layer")!;
const splash = document.getElementById("splash-screen")!;

shell.dataset.theme = gameSession.activeTheme;

// Launch Phaser 3 silently in the background strictly for the 60fps ArenaScene
const arenaScene = new ArenaScene();
new Phaser.Game({
  type: Phaser.AUTO,
  parent: "phaser-layer",
  width: 480,
  height: 860,
  backgroundColor: "#7ac440",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [arenaScene],
});

const modals = new ModalController(modalRoot);

let currentScreen: "lobby" | "match" = "lobby";

const matchView = new MatchView(matchRoot, arenaScene, {
  onOpenSettings: () => {
    modals.openSettings(true, {
      onStateChanged: () => {
        matchView.refresh();
      },
      onReturnToLobby: () => {
        enterLobby();
      },
    });
  },
  onExitToLobby: () => {
    enterLobby();
  },
  onPlayAgain: () => {
    startRun(gameSession.runMode);
  },
});

const lobbyView = new LobbyView(lobbyRoot, modals, {
  onPlay: (mode) => startRun(mode),
  onThemeChanged: (theme) => {
    shell.dataset.theme = theme;
    arenaScene.setTheme(theme);
  },
  onOpenSettings: () => {
    modals.openSettings(false, {
      onStateChanged: () => {
        lobbyView.render();
      },
    });
  },
});

function enterLobby(): void {
  currentScreen = "lobby";
  shell.dataset.screen = "lobby";
  shell.dataset.theme = gameSession.activeTheme;
  matchView.hide();
  lobbyView.show();
}

function startRun(mode: RunMode): void {
  currentScreen = "match";
  shell.dataset.screen = "match";
  shell.dataset.theme = gameSession.activeTheme;
  gameSession.startNewRun(mode);
  lobbyView.hide();
  matchView.startShopPhase();
}

// Render Lobby immediately behind Splash so transition is silky-smooth (~400ms)
enterLobby();

window.setTimeout(() => {
  splash.classList.add("fade-out");
  window.setTimeout(() => {
    splash.remove();
  }, 380);
}, 380);

// Keep online indicator updated if Supabase anonymous auth resolves shortly after boot
window.setTimeout(() => {
  if (currentScreen === "lobby") {
    lobbyView.render();
  }
}, 1400);
