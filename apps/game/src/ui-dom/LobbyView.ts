import { getClaimableRoadSteps, getCollectionLevel, type Claim } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { shade } from "../view/canvasKit.js";
import { SCENERY } from "../view/scenery.js";
import { ICONS } from "./icons.js";
import { esc } from "./domUtil.js";
import { revealRewards, type RevealContainer } from "./RewardReveal.js";
import { BattleTab } from "./lobby/BattleTab.js";
import { HeroesTab } from "./lobby/HeroesTab.js";
import { RankTab } from "./lobby/RankTab.js";
import { RoadTab } from "./lobby/RoadTab.js";
import { StoreTab } from "./lobby/StoreTab.js";
import type { LobbyCallbacks, LobbyHost, LobbyTab, LobbyTabView } from "./lobby/types.js";
import type { ModalController } from "./SettingsModal.js";

const NAV: ReadonlyArray<readonly [tab: LobbyTab, icon: string]> = [
  ["store", ICONS.tabStore],
  ["heroes", ICONS.tabHeroes],
  ["battle", ICONS.tabBattle],
  ["road", ICONS.tabRoad],
  ["rank", ICONS.tabLeague],
];

/** Frame around the home tabs: background, top bar, navigation and toasts. */
export class LobbyView implements LobbyHost {
  private activeTab: LobbyTab = "battle";
  private readonly rank = new RankTab(this);
  private readonly tabs: Record<LobbyTab, LobbyTabView> = {
    store: new StoreTab(this),
    heroes: new HeroesTab(this),
    battle: new BattleTab(this),
    road: new RoadTab(this),
    rank: this.rank,
  };
  private toastTimer?: number;
  private collecting = false;

  constructor(
    private readonly root: HTMLElement,
    public readonly modals: ModalController,
    public readonly cb: LobbyCallbacks
  ) {}

  public show(): void {
    this.root.classList.remove("hidden");
    this.rank.invalidate();
    gameSession.refreshDay();
    this.render();
  }

  public hide(): void {
    this.root.classList.add("hidden");
  }

  public goTo(tab: LobbyTab): void {
    if (tab === this.activeTab) return;
    this.activeTab = tab;
    sfx.playBuy();
    this.render();
    const body = this.root.querySelector<HTMLElement>("#lobby-body")!;
    body.scrollTo(0, 0);
    this.tabs[tab].onOpen?.(body);
  }

  public async collect(claim: Claim, title: string, container?: RevealContainer["kind"]): Promise<void> {
    if (this.collecting) return;
    this.collecting = true;
    const result = await gameSession.claim(claim);
    if (result) {
      await revealRewards({
        title,
        rewards: result.rewards,
        container:
          container === "box"
            ? { kind: "box", rarity: result.boxRarity ?? "common" }
            : container && { kind: "chest", tier: "gold" },
      });
      this.render();
    } else {
      sfx.playSell();
      this.showToast(t(gameSession.practiceMode ? "reward.offline" : "auth.action_failed"));
    }
    this.collecting = false;
  }

  /** Number on a tab: how many things can be collected there right now. */
  private badge(tab: LobbyTab): number {
    const { progress } = gameSession;
    if (tab === "road") return getClaimableRoadSteps(progress).length;
    if (tab === "store") return progress.daily.giftClaimed || gameSession.practiceMode ? 0 : 1;
    if (tab === "heroes") return getCollectionLevel(progress) - progress.collectionClaimed;
    return 0;
  }

  public handleBack(): boolean {
    if (this.activeTab === "battle") return false;
    this.goTo("battle");
    return true;
  }

  public render(): void {
    const scroll = this.root.querySelector("#lobby-body")?.scrollTop ?? 0;
    const sky = (SCENERY[gameSession.activeTheme] ?? SCENERY.meadow).skyTop;
    this.root.style.setProperty("--home-glow", shade(sky, 0.08));
    this.root.style.setProperty("--home-base", shade(sky, -0.62));
    this.root.dataset.tab = this.activeTab;

    this.root.innerHTML = `
      <header class="lobby-top">
        <button class="level-badge" data-go="heroes" aria-label="${esc(t("home.level"))}">
          ${ICONS.levelStar}<span>${getCollectionLevel(gameSession.progress)}</span>
        </button>
        <button class="top-pill" data-go="road">${ICONS.trophy} <span>${gameSession.trophies}</span></button>
        <button class="top-pill" data-go="store">${ICONS.coin} <span>${gameSession.coins}</span></button>
        <button class="btn-3d btn-navy icon-btn" data-action="settings" aria-label="${esc(t("settings.title"))}">${ICONS.menu}</button>
      </header>

      <main class="lobby-body" id="lobby-body">${this.tabs[this.activeTab].render()}</main>

      <div class="match-toast" id="lobby-toast"></div>

      <nav class="lobby-nav">
        ${NAV.map(([tab, icon]) => {
          const count = this.badge(tab);
          return `
          <button class="nav-tab ${tab === "battle" ? "nav-main" : ""} ${this.activeTab === tab ? "active" : ""}" data-go="${tab}">
            ${icon}<span>${esc(t(`nav.${tab}`))}</span>
            ${count > 0 ? `<em class="badge">${count}</em>` : ""}
          </button>`;
        }).join("")}
      </nav>
    `;

    const body = this.root.querySelector<HTMLElement>("#lobby-body")!;
    body.scrollTop = scroll;
    this.tabs[this.activeTab].bind(body);

    this.root.querySelectorAll<HTMLButtonElement>("[data-go]").forEach((btn) => {
      btn.addEventListener("click", () => this.goTo(btn.dataset.go as LobbyTab));
    });
    this.root.querySelector("[data-action='settings']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.cb.onOpenSettings();
    });
  }

  public showToast(message: string): void {
    const el = this.root.querySelector<HTMLElement>("#lobby-toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove("show"), 2200);
  }
}
