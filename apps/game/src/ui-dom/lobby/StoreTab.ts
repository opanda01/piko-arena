import { ARENA_THEMES, type ArenaThemeId } from "@piko-arena/core";
import { sfx } from "../../audio/sfx.js";
import { t } from "../../i18n/index.js";
import { gameSession } from "../../state/gameSession.js";
import { paintArena } from "../../ui/arenaBackdrop.js";
import { createCanvas } from "../../view/canvasKit.js";
import { esc } from "../domUtil.js";
import { ICONS } from "../icons.js";
import type { LobbyHost, LobbyTabView } from "./types.js";

export class StoreTab implements LobbyTabView {
  private readonly themePreviews = new Map<ArenaThemeId, string>();

  constructor(private readonly host: LobbyHost) {}

  /** Real strip of the painted battlefield (river and bridges), rendered once per theme. */
  private themePreviewUrl(theme: ArenaThemeId): string {
    let url = this.themePreviews.get(theme);
    if (!url) {
      const arena = paintArena(theme, "banner_star", 1);
      const { canvas, ctx } = createCanvas(480, 170);
      ctx.drawImage(arena, 110, 512, 480, 170, 0, 0, 480, 170);
      url = canvas.toDataURL("image/jpeg", 0.86);
      this.themePreviews.set(theme, url);
    }
    return url;
  }

  public render(): string {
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
          <div class="theme-preview">
            <img class="theme-preview-img" src="${this.themePreviewUrl(theme.id)}" alt="" />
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

  public bind(root: HTMLElement): void {
    root.querySelectorAll<HTMLButtonElement>("[data-theme-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const themeId = btn.dataset.themeAction as ArenaThemeId;
        btn.disabled = true;
        const outcome = await gameSession.unlockOrEquipTheme(themeId);
        if (outcome === "error") {
          btn.disabled = false;
          sfx.playSell();
          this.host.showToast(t("auth.action_failed"));
          return;
        }
        if (outcome === "insufficient_coins") {
          btn.disabled = false;
          sfx.playSell();
          this.host.showToast(t("theme.no_coins"));
          return;
        }
        if (outcome === "unlocked") {
          sfx.playMerge(2);
        } else {
          sfx.playBuy();
        }
        this.host.cb.onThemeChanged(themeId);
        this.host.render();
      });
    });
  }
}
