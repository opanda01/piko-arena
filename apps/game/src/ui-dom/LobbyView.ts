import { ARENA_THEMES, type ArenaThemeId, type UnitRole } from "@piko-arena/core";
import { gameSession, type RunMode, type TrophyLeaderboardEntry } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { getRoleMeta, ICONS } from "./icons.js";
import { arenaAssetUrl, esc, unitAssetUrl } from "./domUtil.js";
import { Hero3DViewer } from "./Hero3DViewer.js";
import type { ModalController } from "./SettingsModal.js";

export type LobbyTab = "battle" | "heroes" | "themes" | "league";
type LeagueSubTab = "my_league" | "global" | "road";

export interface LobbyCallbacks {
  onPlay: (mode: RunMode) => void;
  onThemeChanged: (theme: ArenaThemeId) => void;
  onOpenSettings: () => void;
}

const ROLE_FILTERS: ReadonlyArray<"ALL" | UnitRole> = [
  "ALL",
  "Tank",
  "Menzilli",
  "Buyucu",
  "Destek",
  "Suikastci",
];

export class LobbyView {
  private root: HTMLElement;
  private modals: ModalController;
  private cb: LobbyCallbacks;
  private activeTab: LobbyTab = "battle";
  private leagueSubTab: LeagueSubTab = "my_league";
  private selectedMode: RunMode = "arena";
  private roleFilter: "ALL" | UnitRole = "ALL";
  private showcaseIndex = 0;
  private heroSpinDeg = -14;
  private heroTiltX = 4;
  private leaderboardCache: Partial<Record<"league" | "global", TrophyLeaderboardEntry[]>> = {};
  private leaderboardLoading = false;
  private hero3D = new Hero3DViewer();
  private toastTimer?: number;

  constructor(root: HTMLElement, modals: ModalController, cb: LobbyCallbacks) {
    this.root = root;
    this.modals = modals;
    this.cb = cb;
  }

  public show(): void {
    this.root.classList.remove("hidden");
    this.render();
  }

  public hide(): void {
    this.hero3D.pause();
    this.root.classList.add("hidden");
  }

  public handleBack(): boolean {
    if (this.activeTab !== "battle") {
      this.activeTab = "battle";
      sfx.playBuy();
      this.render();
      return true;
    }
    return false;
  }

  public render(): void {
    const soundIcon = sfx.muted ? ICONS.soundOff : ICONS.soundOn;

    this.root.innerHTML = `
      <header class="lobby-top">
        <div class="nick-pill">
          ${ICONS.fox}
          <span class="nick-name">${esc(gameSession.nickname)}</span>
          <button class="nick-reroll" data-action="reroll-nick" title="Yeni rumuz">${ICONS.refresh}</button>
        </div>
        <div class="lobby-top-right">
          <div class="coin-pill">${ICONS.coin} <span>${gameSession.coins}</span></div>
          <button class="btn-3d btn-blue icon-btn" data-action="sound" aria-label="Sound">${soundIcon}</button>
          <button class="btn-3d btn-navy icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
        </div>
      </header>

      <main class="lobby-body" id="lobby-body">
        ${this.renderTabContent()}
      </main>

      <div class="match-toast" id="lobby-toast"></div>

      <nav class="lobby-nav" aria-label="Main navigation">
        ${this.renderNavBtn("battle", ICONS.tabBattle, t("nav.battle"))}
        ${this.renderNavBtn("heroes", ICONS.tabHeroes, t("nav.heroes"))}
        ${this.renderNavBtn("themes", ICONS.tabThemes, t("nav.themes"))}
        ${this.renderNavBtn("league", ICONS.tabLeague, t("nav.league"))}
      </nav>
    `;

    this.bindEvents();
  }

  private renderNavBtn(tab: LobbyTab, icon: string, label: string): string {
    const active = this.activeTab === tab ? "active" : "";
    return `
      <button class="nav-tab ${active}" data-tab="${tab}">
        ${icon}
        <span>${esc(label)}</span>
      </button>
    `;
  }

  private renderTabContent(): string {
    if (this.activeTab === "battle") return this.renderBattleTab();
    if (this.activeTab === "heroes") return this.renderHeroesTab();
    if (this.activeTab === "themes") return this.renderThemesTab();
    return this.renderLeagueTab();
  }

  private renderBattleTab(): string {
    const curLeague = gameSession.getCurrentLeague();
    const nextLeague = gameSession.getNextLeague();
    const pct = nextLeague
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((gameSession.trophies - curLeague.minTrophies) /
                Math.max(1, nextLeague.minTrophies - curLeague.minTrophies)) *
                100
            )
          )
        )
      : 100;

    const leagueProgressText = nextLeague
      ? `${t(curLeague.nameKey)} • ${gameSession.trophies}/${nextLeague.minTrophies}`
      : `${t(curLeague.nameKey)} • ${gameSession.trophies}`;

    const online = gameSession.isOnline();
    const units = gameSession.config.units;
    const hero = units[this.showcaseIndex % units.length] ?? units[0]!;
    const roleMeta = getRoleMeta(hero.rol);
    const dailyBest = gameSession.getTodayDailyBest();

    const playBtnClass = this.selectedMode === "daily" ? "btn-purple" : "btn-lime";

    return `
      <div class="battle-tab">
        <div class="league-banner-pill">
          <div class="league-chip" data-action="go-league">
            ${ICONS.trophy}
            <span class="league-chip-title">${esc(leagueProgressText)}</span>
            <div class="league-mini-bar"><div class="league-mini-fill" style="width:${pct}%"></div></div>
          </div>
          <div class="status-dot ${online ? "online" : "offline"}">
            ${esc(online ? t("lobby.online") : t("lobby.offline"))}
          </div>
          ${
            gameSession.canLinkAccount()
              ? `<button class="save-progress-chip" data-action="save-progress">${ICONS.cloud} ${esc(t("auth.save_progress_cta"))}</button>`
              : ""
          }
        </div>

        <div class="showcase-stage">
          <div class="showcase-sunburst" style="--hero-glow:${roleMeta.color};"></div>
          <div class="showcase-controls-wrap">
            <button class="showcase-arrow" data-action="prev-hero" aria-label="Previous hero">${ICONS.chevronLeft}</button>
            <div class="showcase-figure" id="showcase-turntable">
              <div class="showcase-pedestal-3d" style="--role-color:${roleMeta.color};--role-dark:${roleMeta.dark};">
                <div class="pedestal-ring"></div>
                <div class="pedestal-shadow"></div>
              </div>
              <div class="hero-3d-host hidden" id="hero-3d-host"></div>
              <div
                class="showcase-hero-3d"
                id="showcase-hero-3d"
                style="transform: perspective(760px) rotateX(${this.heroTiltX}deg) rotateY(${this.heroSpinDeg}deg);"
              >
                <img class="showcase-hero hero-layer-back" src="${unitAssetUrl(hero.id)}" alt="" draggable="false" aria-hidden="true" />
                <img class="showcase-hero hero-layer-depth d2" src="${unitAssetUrl(hero.id)}" alt="" draggable="false" aria-hidden="true" />
                <img class="showcase-hero hero-layer-depth d1" src="${unitAssetUrl(hero.id)}" alt="" draggable="false" aria-hidden="true" />
                <img class="showcase-hero hero-layer-front" src="${unitAssetUrl(hero.id)}" alt="${esc(t(hero.adAnahtari))}" draggable="false" />
              </div>
            </div>
            <button class="showcase-arrow" data-action="next-hero" aria-label="Next hero">${ICONS.chevronRight}</button>
          </div>
          <div class="showcase-meta">
            <div class="showcase-name">
              <span class="showcase-role-dot" style="background:${roleMeta.color};"></span>
              <span>${esc(t(hero.adAnahtari))}</span>
              <span class="showcase-spin-badge">${ICONS.rotate}</span>
            </div>
            <div class="showcase-hint">${esc(t("lobby.tap_showcase"))}</div>
          </div>
        </div>

        <div class="play-cluster">
          <div class="mode-switcher">
            <button class="mode-btn ${this.selectedMode === "arena" ? "active-arena" : ""}" data-mode="arena">
              <span>${ICONS.swords} ${esc(t("lobby.mode_arena"))}</span>
              <small>3 ${ICONS.heartMini} &bull; 7 ${ICONS.trophy}</small>
            </button>
            <button class="mode-btn ${this.selectedMode === "daily" ? "active-daily" : ""}" data-mode="daily">
              <span>${ICONS.bolt} ${esc(t("lobby.mode_daily"))}</span>
              <small>${esc(t("hud.wins", { n: dailyBest, max: 7 }))}</small>
            </button>
          </div>
          <button class="btn-3d ${playBtnClass} btn-play-giant" data-action="play">
            ${esc(t("lobby.play"))}
          </button>
        </div>
      </div>
    `;
  }

  private renderHeroesTab(): string {
    const units =
      this.roleFilter === "ALL"
        ? gameSession.config.units
        : gameSession.config.units.filter((u) => u.rol === this.roleFilter);

    const chips = ROLE_FILTERS.map((role) => {
      const label = role === "ALL" ? t("heroes.all") : t(`role.${role}`);
      const active = this.roleFilter === role ? "active" : "";
      return `<button class="filter-chip ${active}" data-filter="${role}">${esc(label)}</button>`;
    }).join("");

    const cards = units
      .map((u) => {
        const meta = getRoleMeta(u.rol);
        return `
          <div class="hero-card" data-hero-id="${esc(u.id)}">
            <div class="hero-card-strip" style="background:${meta.color};">${esc(t(`role.${u.rol}`))}</div>
            <span class="hero-card-cost">${u.maliyet}</span>
            <img class="hero-card-img" src="${unitAssetUrl(u.id)}" alt="${esc(t(u.adAnahtari))}" loading="lazy" />
            <div class="hero-card-name">${esc(t(u.adAnahtari))}</div>
            <div class="hero-card-stats">
              <span class="stat-inline" style="color:#dc2626;">${ICONS.heartMini}${u.can}</span>
              <span class="stat-inline" style="color:#d97706;">${ICONS.swordMini}${u.hasar}</span>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="tab-header">
        <h2 class="tab-title text-stroke">${esc(t("lobby.collection"))} (${units.length})</h2>
      </div>
      <div class="filter-row">${chips}</div>
      <div class="heroes-grid">${cards}</div>
    `;
  }

  private renderThemesTab(): string {
    const cards = ARENA_THEMES.map((theme) => {
      const unlocked = gameSession.unlockedThemes.includes(theme.id);
      const equipped = gameSession.activeTheme === theme.id;

      let btnHtml: string;
      if (equipped) {
        btnHtml = `<button class="btn-3d btn-green theme-action-btn" disabled>${esc(t("theme.equipped"))}</button>`;
      } else if (unlocked) {
        btnHtml = `<button class="btn-3d btn-blue theme-action-btn" data-theme-action="${theme.id}">${esc(t("theme.equip"))}</button>`;
      } else {
        btnHtml = `<button class="btn-3d btn-gold theme-action-btn" data-theme-action="${theme.id}">${ICONS.coin} ${theme.costCoins}</button>`;
      }

      return `
        <div class="theme-card ${equipped ? "active" : ""}">
          <div class="theme-preview theme-preview-${theme.id}">
            <img
              class="theme-preview-img"
              src="${arenaAssetUrl(theme.id)}"
              alt=""
              onerror="this.style.display='none'"
            />
            <span class="theme-preview-badge">${esc(t(theme.nameKey))}</span>
          </div>
          <div class="theme-footer">
            <span class="theme-status-text stat-inline" style="gap:5px;">
              ${equipped ? ICONS.sparkle + " " + esc(t("theme.equipped")) : unlocked ? ICONS.check + " " + esc(t("theme.equip")) : esc(t("theme.unlock", { cost: theme.costCoins }))}
            </span>
            ${btnHtml}
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="tab-header">
        <h2 class="tab-title text-stroke">${esc(t("lobby.cosmetics"))}</h2>
      </div>
      <div class="cosmetic-note">${esc(t("themes.cosmetic_note"))}</div>
      <div class="themes-list">${cards}</div>
    `;
  }

  private getAvatarForName(name: string): string {
    const units = gameSession.config.units;
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    const unit = units[hash % units.length] ?? units[0]!;
    return unitAssetUrl(unit.id);
  }

  private async ensureLeaderboardLoaded(scope: "league" | "global"): Promise<void> {
    if (this.leaderboardLoading) return;
    this.leaderboardLoading = true;
    const rows = await gameSession.fetchLeaderboard(scope);
    this.leaderboardCache[scope] = rows;
    this.leaderboardLoading = false;
    if (this.activeTab === "league") {
      this.render();
    }
  }

  private renderPodiumAndList(entries: TrophyLeaderboardEntry[]): string {
    if (entries.length === 0) {
      return `<div class="lb-loading">${esc(t("league.loading"))}</div>`;
    }

    const top3 = [entries[1], entries[0], entries[2]]; // visual order: 2nd (left), 1st (center), 3rd (right)
    const podiumSlots = top3
      .map((entry, visIdx) => {
        if (!entry) return `<div class="podium-col empty"></div>`;
        const place = visIdx === 1 ? 1 : visIdx === 0 ? 2 : 3;
        const avatar = this.getAvatarForName(entry.nickname);
        const leagueLabel = t(`league.${entry.league}`);
        return `
          <div class="podium-col place-${place} ${entry.isSelf ? "is-self" : ""}">
            <div class="podium-avatar-wrap">
              ${place === 1 ? `<div class="podium-crown">${ICONS.crown}</div>` : ""}
              <img class="podium-avatar" src="${avatar}" alt="" />
              <span class="podium-rank-pill">#${place}</span>
            </div>
            <div class="podium-nick">${esc(entry.nickname)}${entry.isSelf ? ` <span class="you-tag">${esc(t("league.you_badge"))}</span>` : ""}</div>
            <div class="podium-block">
              <div class="podium-trophies">${ICONS.trophy} ${entry.trophies}</div>
              <div class="podium-league-tag">${esc(leagueLabel)}</div>
            </div>
          </div>
        `;
      })
      .join("");

    const rest = entries.slice(3);
    const listHtml = rest
      .map((entry) => {
        const avatar = this.getAvatarForName(entry.nickname);
        return `
          <div class="lb-row ${entry.isSelf ? "is-self" : ""}">
            <span class="lb-rank">#${entry.rank}</span>
            <img class="lb-avatar" src="${avatar}" alt="" loading="lazy" />
            <div class="lb-name-col">
              <div class="lb-name">
                ${esc(entry.nickname)}
                ${entry.isSelf ? `<span class="you-tag">${esc(t("league.you_badge"))}</span>` : ""}
              </div>
              <div class="lb-league-sub">${esc(t(`league.${entry.league}`))}</div>
            </div>
            <div class="lb-trophies">${ICONS.trophy} <span>${entry.trophies}</span></div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="podium-stage">${podiumSlots}</div>
      <div class="lb-list">${listHtml}</div>
    `;
  }

  private renderLeagueTab(): string {
    const curLeague = gameSession.getCurrentLeague();

    const subTabsHtml = `
      <div class="league-subtabs">
        <button class="league-subtab ${this.leagueSubTab === "my_league" ? "active" : ""}" data-league-sub="my_league">
          ${ICONS.trophy} <span>${esc(t("league.tab_my_league"))}</span>
        </button>
        <button class="league-subtab ${this.leagueSubTab === "global" ? "active" : ""}" data-league-sub="global">
          ${ICONS.globe} <span>${esc(t("league.tab_global"))}</span>
        </button>
        <button class="league-subtab ${this.leagueSubTab === "road" ? "active" : ""}" data-league-sub="road">
          ${ICONS.shield} <span>${esc(t("league.tab_road"))}</span>
        </button>
      </div>
    `;

    let bodyHtml = "";
    if (this.leagueSubTab === "my_league" || this.leagueSubTab === "global") {
      const scope = this.leagueSubTab === "global" ? "global" : "league";
      const cached = this.leaderboardCache[scope];
      if (!cached && !this.leaderboardLoading) {
        void this.ensureLeaderboardLoaded(scope);
      }
      bodyHtml = this.renderPodiumAndList(cached ?? []);
    } else {
      const leagues = [...gameSession.config.run.leagues].reverse();
      const rows = leagues
        .map((l) => {
          const isCurrent = l.id === curLeague.id;
          const reached = gameSession.trophies >= l.minTrophies;
          const unlockedUnits = gameSession.config.units.filter((u) => u.minLeague === l.id);

          const unitsHtml =
            unlockedUnits.length > 0
              ? unlockedUnits
                  .map(
                    (u) => `
                    <span class="league-unit-chip">
                      <img src="${unitAssetUrl(u.id)}" alt="" />
                      ${esc(t(u.adAnahtari))}
                    </span>`
                  )
                  .join("")
              : `<span class="league-unit-chip">${esc(t("league.all_starter"))}</span>`;

          return `
            <div class="league-step ${isCurrent ? "current" : ""} ${!reached ? "locked" : ""}">
              <div class="league-crest ${esc(l.id)}">
                ${ICONS.trophy}
                <span>${l.minTrophies}</span>
              </div>
              <div class="league-info">
                <div class="league-row-head">
                  <span class="league-row-name">${esc(t(l.nameKey))}</span>
                  ${isCurrent ? `<span class="league-current-badge">${esc(t("league.current"))}</span>` : ""}
                </div>
                <div class="league-unlock-row">${unitsHtml}</div>
              </div>
            </div>
          `;
        })
        .join("");

      bodyHtml = `
        <div class="floor-callout">
          ${ICONS.shield}
          <span>${esc(t("league.floor_note"))}</span>
        </div>
        <div class="league-road">${rows}</div>
      `;
    }

    return `
      <div class="tab-header">
        <h2 class="tab-title text-stroke">${esc(t("league.road_title"))}</h2>
        <span class="coin-pill">${ICONS.trophy} ${gameSession.trophies}</span>
      </div>
      ${subTabsHtml}
      ${bodyHtml}
    `;
  }

  public showToast(msg: string): void {
    const el = this.root.querySelector<HTMLElement>("#lobby-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove("show");
    }, 2200);
  }

  private bindEvents(): void {
    // Bottom Tabs
    this.root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab as LobbyTab;
        if (tab && tab !== this.activeTab) {
          this.activeTab = tab;
          sfx.playBuy();
          this.render();
        }
      });
    });

    // Top bar actions
    this.root.querySelector("[data-action='reroll-nick']")?.addEventListener("click", async () => {
      const next = await gameSession.rerollSafeNickname();
      sfx.playReroll();
      this.render();
      this.showToast(t("lobby.new_nick", { name: next }));
    });

    this.root.querySelector("[data-action='save-progress']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.cb.onOpenSettings();
    });

    this.root.querySelector("[data-action='sound']")?.addEventListener("click", () => {
      sfx.toggleMute();
      sfx.playBuy();
      this.render();
    });

    this.root.querySelector("[data-action='settings']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.cb.onOpenSettings();
    });

    // Battle tab actions
    this.root.querySelector("[data-action='go-league']")?.addEventListener("click", () => {
      this.activeTab = "league";
      sfx.playBuy();
      this.render();
    });

    this.root.querySelector("[data-action='prev-hero']")?.addEventListener("click", () => {
      const len = gameSession.config.units.length;
      this.showcaseIndex = (this.showcaseIndex - 1 + len) % len;
      this.heroSpinDeg = -14;
      this.heroTiltX = 4;
      sfx.playBuy();
      this.render();
    });

    this.root.querySelector("[data-action='next-hero']")?.addEventListener("click", () => {
      this.showcaseIndex = (this.showcaseIndex + 1) % gameSession.config.units.length;
      this.heroSpinDeg = -14;
      this.heroTiltX = 4;
      sfx.playBuy();
      this.render();
    });

    // Mount real Three.js 3D `.glb` viewer if model exists; otherwise fall back to 2.5D figurine
    const host3d = this.root.querySelector<HTMLElement>("#hero-3d-host");
    const hero3d = this.root.querySelector<HTMLElement>("#showcase-hero-3d");
    const units = gameSession.config.units;
    const currentHero = units[this.showcaseIndex % units.length] ?? units[0];
    if (this.activeTab === "battle" && host3d && currentHero) {
      this.hero3D.mount(host3d, currentHero.id, (has3D) => {
        if (has3D) {
          host3d.classList.remove("hidden");
          hero3d?.classList.add("hidden");
        } else {
          host3d.classList.add("hidden");
          hero3d?.classList.remove("hidden");
        }
      });
    } else {
      this.hero3D.pause();
    }

    // Interactive 2-axis 3D figurine turntable (fallback when no .glb is loaded)
    const turntable = this.root.querySelector<HTMLElement>("#showcase-turntable");
    if (turntable && hero3d) {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let startDeg = this.heroSpinDeg;
      let startTilt = this.heroTiltX;
      let moved = false;

      const applyTransform = () => {
        hero3d.style.transform = `perspective(760px) rotateX(${this.heroTiltX}deg) rotateY(${this.heroSpinDeg}deg)`;
      };

      turntable.addEventListener("pointerdown", (ev) => {
        dragging = true;
        moved = false;
        startX = ev.clientX;
        startY = ev.clientY;
        startDeg = this.heroSpinDeg;
        startTilt = this.heroTiltX;
        hero3d.classList.remove("twirling");
        turntable.setPointerCapture(ev.pointerId);
      });

      turntable.addEventListener("pointermove", (ev) => {
        if (!dragging) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
        this.heroSpinDeg = startDeg + dx * 1.45;
        this.heroTiltX = Math.max(-18, Math.min(20, startTilt - dy * 0.25));
        applyTransform();
        if (Math.abs(dx) > 18) sfx.playSpin();
      });

      const endSpin = () => {
        if (!dragging) return;
        dragging = false;
        hero3d.classList.add("twirling");
        this.heroTiltX = 4;
        if (!moved) {
          this.heroSpinDeg += 360;
          sfx.playSpin();
        }
        applyTransform();
      };

      turntable.addEventListener("pointerup", endSpin);
      turntable.addEventListener("pointercancel", endSpin);
    }

    // League sub-tabs (My League / Global / Trophy Road)
    this.root.querySelectorAll<HTMLButtonElement>("[data-league-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sub = btn.dataset.leagueSub as LeagueSubTab;
        if (sub && sub !== this.leagueSubTab) {
          this.leagueSubTab = sub;
          sfx.playBuy();
          if (sub === "my_league") {
            void this.ensureLeaderboardLoaded("league");
          } else if (sub === "global") {
            void this.ensureLeaderboardLoaded("global");
          }
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode as RunMode;
        if (mode !== this.selectedMode) {
          this.selectedMode = mode;
          sfx.playBuy();
          this.render();
        }
      });
    });

    this.root.querySelector("[data-action='play']")?.addEventListener("click", () => {
      sfx.playBattleStart();
      this.cb.onPlay(this.selectedMode);
    });

    // Heroes tab actions
    this.root.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.roleFilter = btn.dataset.filter as "ALL" | UnitRole;
        sfx.playBuy();
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>("[data-hero-id]").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.heroId;
        if (!id) return;
        const unit = gameSession.getUnitDef(id);
        sfx.playBuy();
        this.modals.openHeroDetail(unit);
      });
    });

    // Themes tab actions
    this.root.querySelectorAll<HTMLButtonElement>("[data-theme-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const themeId = btn.dataset.themeAction as ArenaThemeId;
        btn.disabled = true;
        const outcome = await gameSession.unlockOrEquipTheme(themeId);
        if (outcome === "error") {
          btn.disabled = false;
          sfx.playSell();
          this.showToast(t("auth.action_failed"));
          return;
        }
        if (outcome === "insufficient_coins") {
          btn.disabled = false;
          sfx.playSell();
          this.showToast(t("theme.no_coins"));
          return;
        }
        if (outcome === "unlocked") {
          sfx.playMerge(2);
        } else {
          sfx.playBuy();
        }
        this.cb.onThemeChanged(themeId);
        this.render();
      });
    });
  }
}
