import type { UnitDef } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { getLocale, t, toggleLocale } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { getRoleMeta, ICONS } from "./icons.js";
import { esc, unitAssetUrl } from "./domUtil.js";

export interface SettingsModalCallbacks {
  onStateChanged: () => void;
  onReturnToLobby?: () => void;
}

export class ModalController {
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public close(): void {
    this.root.classList.remove("active");
    this.root.innerHTML = "";
  }

  public openSettings(inMatch: boolean, cb: SettingsModalCallbacks): void {
    const render = () => {
      const lang = getLocale().toUpperCase();
      const soundText = sfx.muted ? t("settings.sound_off") : t("settings.sound_on");
      const layoutLabel = gameSession.config.board.layout.toUpperCase();
      const mergeLabel = gameSession.getMergePresetLabel();

      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop" data-close="backdrop">
          <div class="cartoon-modal">
            <div class="modal-head">
              <h2 class="modal-title text-stroke">${esc(t("settings.title"))}</h2>
              <button class="modal-close" data-action="close" aria-label="Close">${ICONS.close}</button>
            </div>
            <div class="modal-body">
              <div class="setting-row">
                <span class="setting-label">${esc(t("settings.sound"))}</span>
                <button class="btn-3d ${sfx.muted ? "btn-red" : "btn-green"} setting-toggle" data-action="sound">
                  ${sfx.muted ? ICONS.soundOff : ICONS.soundOn} ${esc(soundText)}
                </button>
              </div>
              <div class="setting-row">
                <span class="setting-label">${esc(t("settings.language"))}</span>
                <button class="btn-3d btn-blue setting-toggle" data-action="lang">${esc(lang)}</button>
              </div>
              <div class="setting-row">
                <span class="setting-label">${esc(t("settings.layout", { v: "" }).replace(":", "").trim())}</span>
                <button class="btn-3d btn-navy setting-toggle" data-action="layout">${esc(layoutLabel)}</button>
              </div>
              <div class="setting-row">
                <span class="setting-label">${esc(t("settings.merge", { v: "" }).replace(":", "").trim())}</span>
                <button class="btn-3d btn-purple setting-toggle" data-action="merge">${esc(mergeLabel)}</button>
              </div>
              ${
                inMatch && cb.onReturnToLobby
                  ? `<button class="btn-3d btn-red" style="height:46px;font-size:16px;" data-action="lobby">${esc(t("settings.lobby"))}</button>`
                  : ""
              }
              <button class="btn-3d btn-lime" style="height:46px;font-size:17px;" data-action="close">${esc(t("settings.close"))}</button>
            </div>
          </div>
        </div>
      `;

      const backdrop = this.root.querySelector<HTMLElement>(".modal-backdrop");
      backdrop?.addEventListener("click", (ev) => {
        if (ev.target === backdrop) {
          this.close();
        }
      });

      this.root.querySelectorAll<HTMLButtonElement>("[data-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const action = btn.dataset.action;
          if (action === "close") {
            sfx.playBuy();
            this.close();
          } else if (action === "sound") {
            sfx.toggleMute();
            sfx.playBuy();
            cb.onStateChanged();
            render();
          } else if (action === "lang") {
            toggleLocale();
            sfx.playBuy();
            cb.onStateChanged();
            render();
          } else if (action === "layout") {
            gameSession.toggleLayout();
            sfx.playBuy();
            cb.onStateChanged();
            render();
          } else if (action === "merge") {
            gameSession.cycleMergePreset();
            sfx.playBuy();
            cb.onStateChanged();
            render();
          } else if (action === "lobby") {
            sfx.playSell();
            this.close();
            cb.onReturnToLobby?.();
          }
        });
      });
    };

    render();
  }

  public openHeroDetail(unit: UnitDef): void {
    const roleMeta = getRoleMeta(unit.rol);
    const leagueDef = gameSession.config.run.leagues.find((l) => l.id === unit.minLeague);
    const leagueName = leagueDef ? t(leagueDef.nameKey) : t("league.bronz");
    const atkPerSec = (gameSession.config.battle.ticksPerSecond / unit.saldiriAraligiTick).toFixed(1);
    const rangeLabel = unit.menzil <= 1 ? t("heroes.range_melee") : `${t("heroes.range_ranged")} (${unit.menzil})`;

    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop sheet-mode">
        <div class="cartoon-sheet">
          <div class="modal-head" style="background: linear-gradient(180deg, ${roleMeta.color} 0%, ${roleMeta.dark} 100%);">
            <h2 class="modal-title text-stroke">${esc(t(unit.adAnahtari))}</h2>
            <button class="modal-close" data-action="close" aria-label="Close">${ICONS.close}</button>
          </div>
          <div class="modal-body">
            <div class="hero-detail-top">
              <div class="hero-detail-portrait" style="background:${roleMeta.bg};">
                <img src="${unitAssetUrl(unit.id)}" alt="${esc(t(unit.adAnahtari))}" />
              </div>
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="padding:3px 10px;border-radius:999px;background:${roleMeta.color};color:#fff;font-family:var(--font-display);font-size:12px;border:1.8px solid var(--ink);">
                    ${esc(t(`role.${unit.rol}`))}
                  </span>
                  <span style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;background:#1b355c;color:#fde047;font-family:var(--font-display);font-size:12px;border:1.8px solid var(--ink);">
                    ${ICONS.coin} ${unit.maliyet}
                  </span>
                </div>
                <div style="font-size:12.5px;font-weight:800;color:#574438;">
                  ${esc(t("heroes.unlock_league"))}: <strong>${esc(leagueName)}</strong>
                </div>
                <div style="font-size:12px;font-weight:800;color:#92400e;display:flex;align-items:center;gap:8px;">
                  <span class="stat-inline">${ICONS.star} 100%</span>
                  <span class="stat-inline">${ICONS.star}${ICONS.star} 180%</span>
                  <span class="stat-inline">${ICONS.star}${ICONS.star}${ICONS.star} 320%</span>
                </div>
              </div>
            </div>

            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-box-label">${esc(t("heroes.hp"))}</div>
                <div class="stat-box-val stat-inline" style="color:#dc2626;justify-content:center;">${ICONS.heartMini} ${unit.can}</div>
              </div>
              <div class="stat-box">
                <div class="stat-box-label">${esc(t("heroes.atk"))}</div>
                <div class="stat-box-val stat-inline" style="color:#d97706;justify-content:center;">${ICONS.swordMini} ${unit.hasar}</div>
              </div>
              <div class="stat-box">
                <div class="stat-box-label">${esc(t("heroes.speed"))}</div>
                <div class="stat-box-val">${atkPerSec}/s</div>
              </div>
              <div class="stat-box">
                <div class="stat-box-label">${esc(t("heroes.range"))}</div>
                <div class="stat-box-val" style="font-size:12.5px;">${esc(rangeLabel)}</div>
              </div>
            </div>

            <div class="ability-box">
              <div class="ability-box-title stat-inline" style="gap:4px;">${ICONS.sparkle} ${esc(t("heroes.ability"))}</div>
              <div class="ability-box-text">${esc(t(`unit.${unit.id}.desc`))}</div>
            </div>

            <button class="btn-3d btn-lime" style="height:46px;font-size:17px;" data-action="close">
              ${esc(t("settings.close"))}
            </button>
          </div>
        </div>
      </div>
    `;

    const backdrop = this.root.querySelector<HTMLElement>(".modal-backdrop");
    backdrop?.addEventListener("click", (ev) => {
      if (ev.target === backdrop) this.close();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-action='close']").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playBuy();
        this.close();
      });
    });
  }
}
