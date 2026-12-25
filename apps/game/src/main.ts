import "./ui-dom/fonts.css";
import "./ui-dom/styles.css";
import "./ui-dom/home.css";
import "./ui-dom/celebrate.css";
import { WELCOME_REWARDS } from "@piko-arena/core";
import Phaser from "phaser";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { gameSession, type RunMode } from "./state/gameSession.js";
import { isFirstRunDone, markFirstRunDone } from "./state/firstRun.js";
import { ArenaScene } from "./scenes/ArenaScene.js";
import { islandUrl } from "./ui-dom/cosmeticArt.js";
import { ModalController } from "./ui-dom/SettingsModal.js";
import { LobbyView } from "./ui-dom/LobbyView.js";
import { isRevealOpen, revealRewards } from "./ui-dom/RewardReveal.js";
import { MatchView } from "./ui-dom/MatchView.js";
import { DEFAULT_WORLD_HEIGHT, RENDER_SCALE, WORLD_WIDTH } from "./view/viewport.js";
import { music } from "./audio/music.js";
import { t } from "./i18n/index.js";
import { registerNativeAuthDeepLink } from "./services/nativeAuth.js";
import { installErrorReporter } from "./services/errorReporter.js";
import { backendClient, type BootstrapResult } from "./services/backendClient.js";
import { playStats } from "./services/playStats.js";
import { loadPendingConflict } from "./services/authStorage.js";

installErrorReporter();

const shell = document.getElementById("shell")!;
const lobbyRoot = document.getElementById("lobby-layer")!;
const matchRoot = document.getElementById("match-layer")!;
const modalRoot = document.getElementById("modal-layer")!;
const splash = document.getElementById("splash-screen");

shell.dataset.theme = gameSession.activeTheme;
// Loaded behind the splash so the home page never appears without its island
new Image().src = islandUrl(gameSession.activeTheme);

// Launch Phaser 3 strictly for the 60fps ArenaScene; sleep its loop in Lobby to save mobile GPU/battery
const arenaScene = new ArenaScene();
const phaserGame = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "phaser-layer",
  width: WORLD_WIDTH * RENDER_SCALE,
  height: DEFAULT_WORLD_HEIGHT * RENDER_SCALE,
  backgroundColor: "#7ac440",
  antialias: true,
  powerPreference: "high-performance",
  scale: {
    mode: Phaser.Scale.NONE,
  },
  scene: [arenaScene],
});

// Match the canvas aspect ratio to the visible frame so nothing is stretched on tall phones
const phaserLayer = document.getElementById("phaser-layer")!;
new ResizeObserver(() => {
  const { width, height } = phaserLayer.getBoundingClientRect();
  if (width < 1 || height < 1) return;
  const canvasWidth = WORLD_WIDTH * RENDER_SCALE;
  phaserGame.scale.resize(canvasWidth, Math.round((canvasWidth * height) / width));
  matchView.syncInsets(0);
}).observe(phaserLayer);

const modals = new ModalController(modalRoot);

let currentScreen: "lobby" | "match" = "lobby";
let startingRun = false;
/** Connection check that runs behind the guided first run instead of in front of it. */
let pendingBootstrap: Promise<BootstrapResult> | null = null;
/** The gift was already shown at the end of the first run, before there was an account to hold it. */
let welcomeShown = false;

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
  onInspect: (unit, star) => modals.openHeroDetail(unit, star),
  onExitToLobby: () => {
    enterLobby();
  },
  onPlayAgain: () => {
    void startRun(gameSession.runMode);
  },
  onFirstRunEnd: (reason) => {
    void finishFirstRun(reason);
  },
});

const lobbyView = new LobbyView(lobbyRoot, modals, {
  onPlay: (mode) => {
    void startRun(mode);
  },
  onThemeChanged: (theme) => {
    shell.dataset.theme = theme;
    arenaScene.setTheme(theme);
  },
  onReconnect: () => {
    void bootAuthFlow();
  },
  onOpenSettings: () => {
    modals.openSettings(false, {
      onStateChanged: () => {
        shell.dataset.theme = gameSession.activeTheme;
        lobbyView.render();
      },
      onAccountReset: () => {
        void bootAuthFlow();
      },
    });
  },
});

function enterLobby(): void {
  music.setMood("lobby");
  currentScreen = "lobby";
  shell.dataset.screen = "lobby";
  shell.dataset.theme = gameSession.activeTheme;
  arenaScene.setTheme(gameSession.activeTheme);
  matchView.hide();
  // Sleep Phaser WebGL loop while in Lobby so mobile DOM stays buttery 60fps
  phaserGame.loop.sleep();
  lobbyView.show();
}

async function startRun(mode: RunMode): Promise<void> {
  if (startingRun) return;
  startingRun = true;
  const started = await gameSession.enterRun(mode);
  startingRun = false;

  if (started === "started") return showMatch();

  if (currentScreen !== "lobby") enterLobby();
  const onPractice = () => {
    gameSession.enterPracticeMode();
    void startRun(mode);
  };
  if (started === "update_required") {
    modals.auth.openUpdateRequired({ onPractice });
  } else {
    modals.auth.openOfflineGate({
      unconfigured: false,
      message: t("auth.run_start_failed"),
      onRetry: () => void startRun(mode),
      onPractice,
    });
  }
}

function showMatch(): void {
  currentScreen = "match";
  shell.dataset.screen = "match";
  shell.dataset.theme = gameSession.activeTheme;
  phaserGame.loop.wake();
  music.setMood("battle");
  lobbyView.hide();
  matchView.open();
}

function dismissSplash(): void {
  if (!splash || !splash.isConnected) return;
  splash.classList.add("fade-out");
  window.setTimeout(() => {
    splash.remove();
  }, 360);
}

/** New devices go straight into the first battle; everything else can wait until it is won. */
async function boot(): Promise<void> {
  // Words in the arena are painted once and would keep a stand-in font; "aş" is in both font files
  await document.fonts.load('800 1em "Baloo 2"', "aş").catch(() => []);
  const returning = isFirstRunDone() || (await backendClient.isReturningPlayer());
  playStats.launch(!returning);
  if (returning) {
    markFirstRunDone();
    return bootAuthFlow();
  }
  pendingBootstrap = gameSession.bootstrap();
  gameSession.startFirstRun();
  showMatch();
  dismissSplash();
}

async function finishFirstRun(reason: "won" | "skipped" | "sign_in"): Promise<void> {
  markFirstRunDone();
  playStats.firstRun(reason === "won" ? "won" : "left");
  if (reason === "won") {
    welcomeShown = true;
    await revealRewards({
      title: t("first_run.gift"),
      container: { kind: "chest", tier: "gold" },
      rewards: WELCOME_REWARDS,
    });
  }
  gameSession.firstRunActive = false;
  enterLobby();
  const bootstrap = pendingBootstrap ?? undefined;
  pendingBootstrap = null;
  await bootAuthFlow(bootstrap);
}

/** Home page of a player whose account is ready; hands over the welcome gift once per account. */
async function enterHome(): Promise<void> {
  enterLobby();
  if (gameSession.progress.welcomeClaimed) return;
  const gift = await gameSession.claim({ type: "welcome" });
  if (!gift) return;
  if (!welcomeShown) {
    await revealRewards({
      title: t("first_run.gift"),
      container: { kind: "chest", tier: "gold" },
      rewards: gift.rewards,
    });
  }
  welcomeShown = true;
  if (currentScreen === "lobby") lobbyView.render();
}

/**
 * Online-only Auth & Profile Bootstrap Gate:
 * Ensures server session & authoritative profile are verified before entering Lobby.
 */
async function bootAuthFlow(started?: Promise<BootstrapResult>): Promise<void> {
  const res = await (started ?? gameSession.bootstrap());
  dismissSplash();

  if (res.status === "ready") {
    void enterHome();
    if (res.linkedJustNow) {
      const label = res.linkedJustNow === "apple" ? "Apple" : "Google";
      lobbyView.showToast(t("auth.linked_success", { provider: label }));
    }
    return;
  }

  if (res.status === "needs_age_gate") {
    enterLobby();
    modals.auth.openAgeGate({
      onReady: () => {
        void enterHome();
      },
      onError: (msg) => {
        lobbyView.showToast(msg);
      },
    });
    return;
  }

  if (res.status === "conflict_needs_signin") {
    enterLobby();
    modals.auth.openConflictNeedsSignIn({
      provider: res.provider,
      onCancelled: () => {
        void bootAuthFlow();
      },
    });
    return;
  }

  if (res.status === "conflict_ready") {
    enterLobby();
    modals.auth.openConflictResolution({
      preview: res.preview,
      onResolved: () => {
        enterLobby();
      },
      onCancelled: () => {
        enterLobby();
      },
    });
    return;
  }

  // Offline or unconfigured Supabase project
  enterLobby();
  modals.auth.openOfflineGate({
    unconfigured: res.status === "unconfigured",
    onRetry: () => {
      void bootAuthFlow();
    },
    onPractice: () => {
      gameSession.enterPracticeMode();
      enterLobby();
    },
    onDevPreview:
      import.meta.env.DEV && res.status === "unconfigured"
        ? () => {
            gameSession.enterDevPreviewMode("13_plus");
            void enterHome();
          }
        : undefined,
  });
}

// Register Capacitor deep-link listener for pikoarena://auth/callback OAuth returns
registerNativeAuthDeepLink((url) => {
  void backendClient.handleNativeCallbackUrl(url).then((result) => {
    if (result.oauthError && result.oauthError.includes("already")) {
      const pending = loadPendingConflict();
      if (pending) {
        modals.auth.openConflictNeedsSignIn({
          provider: pending.provider,
          onCancelled: () => {
            void bootAuthFlow();
          },
        });
        return;
      }
    }
    void bootAuthFlow();
  });
});

// Soft keyboard overlap protection: track visualViewport height & scroll focused inputs into view
if (typeof window !== "undefined") {
  const vv = window.visualViewport;
  const syncKeyboardInset = () => {
    if (!vv) return;
    const kbHeight = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty("--kb-inset", `${kbHeight}px`);
  };
  vv?.addEventListener("resize", syncKeyboardInset);
  vv?.addEventListener("scroll", syncKeyboardInset);

  document.addEventListener("focusin", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT")
    ) {
      window.setTimeout(() => {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 180);
    }
  });
}

// Android hardware Back button: step back through modals/tabs cleanly instead of resetting the app
if (Capacitor.isNativePlatform()) {
  void App.addListener("backButton", () => {
    if (isRevealOpen()) return;
    const view = modals.isOpen() ? modals : currentScreen === "match" ? matchView : lobbyView;
    if (!view.handleBack()) void App.minimizeApp();
  });
}

music.install();
void boot();
