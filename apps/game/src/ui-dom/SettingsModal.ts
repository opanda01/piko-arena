import type { StarLevel, UnitDef } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { getLocale, t } from "../i18n/index.js";
import { music } from "../audio/music.js";
import { sfx } from "../audio/sfx.js";
import { haptics } from "../services/haptics.js";
import { AuthModalController, renderGoogleButton } from "./AuthModals.js";
import { esc } from "./domUtil.js";
import { renderHeroBody, renderHeroHead } from "./heroSheet.js";
import { ICONS } from "./icons.js";

/** Published from the folder `site/`; opens in the browser of the phone. */
const PRIVACY_URL = "https://opanda01.github.io/piko-arena/privacy.html";

export interface SettingsModalCallbacks {
  onStateChanged: () => void;
  onReturnToLobby?: () => void;
  onAccountReset?: () => void;
  onSignedIn?: (returning: boolean) => void;
}

export class ModalController {
  private root: HTMLElement;
  public readonly auth: AuthModalController;

  constructor(root: HTMLElement) {
    this.root = root;
    this.auth = new AuthModalController(root);
  }

  public isOpen(): boolean {
    return this.root.classList.contains("active");
  }

  /** Presses the dialog's own way out. Returns false for one that needs an answer first. */
  public handleBack(): boolean {
    const exit = this.root.querySelector<HTMLElement>(".modal-close, [data-action='cancel'], [data-action='back']");
    exit?.click();
    return exit !== null;
  }

  public close(): void {
    this.root.classList.remove("active");
    this.root.innerHTML = "";
  }

  public openSettings(inMatch: boolean, cb: SettingsModalCallbacks): void {
    let authError = "";
    let busy = false;

    // Build modal shell ONCE so toggling settings updates in-place without closing/reopening
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop" data-close="backdrop">
        <div class="cartoon-modal">
          <div class="modal-head">
            <h2 class="modal-title text-stroke" data-role="settings-title">${esc(t("settings.title"))}</h2>
            <button class="modal-close" data-close="x" aria-label="${esc(t("settings.close"))}">${ICONS.close}</button>
          </div>
          <div class="modal-body" data-role="settings-body"></div>
        </div>
      </div>
    `;

    const backdrop = this.root.querySelector<HTMLElement>(".modal-backdrop");
    backdrop?.addEventListener("click", (ev) => {
      if (ev.target === backdrop && !busy) {
        this.close();
      }
    });
    this.root.querySelector<HTMLButtonElement>("[data-close='x']")?.addEventListener("click", () => {
      if (!busy) {
        sfx.playBuy();
        this.close();
      }
    });

    const titleEl = this.root.querySelector<HTMLElement>("[data-role='settings-title']");
    const bodyEl = this.root.querySelector<HTMLElement>("[data-role='settings-body']");
    if (!bodyEl) return;

    const render = () => {
      const lang = getLocale() === "tr" ? "Türkçe" : "English";
      const soundText = sfx.muted ? t("settings.sound_off") : t("settings.sound_on");

      const isAnon = gameSession.isAnonymous();
      const email = gameSession.getGoogleEmail();
      const isUnder13 = gameSession.ageBracket === "under_13";
      const showAccountSection = !inMatch && gameSession.isOnline();

      const accountHtml = showAccountSection
        ? `
          <div class="account-box">
            <div class="account-box-head">
              <span class="setting-label stat-inline" style="gap:6px;">${ICONS.cloud} ${esc(t("auth.account_title"))}</span>
              <span class="account-badge ${isAnon ? "guest" : "linked"}">${esc(t(isAnon ? "auth.guest_badge" : "auth.linked_badge"))}</span>
            </div>
            ${email ? `<p class="auth-small">${esc(email)}</p>` : ""}
            ${
              isUnder13
                ? `<p class="auth-note" style="margin:0;">${ICONS.lock} ${esc(t("auth.under13_note"))}</p>`
                : ""
            }
            ${
              gameSession.canLinkAccount()
                ? `<p class="auth-small">${esc(t("auth.save_desc"))}</p>${renderGoogleButton(busy)}`
                : ""
            }
            ${authError ? `<div class="auth-error">${esc(authError)}</div>` : ""}
            <div class="account-actions-row">
              <button class="btn-3d btn-navy setting-toggle" data-action="sign-out" ${busy ? "disabled" : ""}>
                ${esc(t("auth.sign_out"))}
              </button>
              <button class="btn-3d btn-red setting-toggle" data-action="delete-account" ${busy ? "disabled" : ""}>
                ${ICONS.trash} ${esc(t("auth.delete_account"))}
              </button>
            </div>
          </div>
        `
        : "";

      if (titleEl) {
        titleEl.textContent = t("settings.title");
      }

      bodyEl.innerHTML = `
        <div class="setting-row">
          <span class="setting-label">${esc(t("settings.sound"))}</span>
          <button class="btn-3d ${sfx.muted ? "btn-red" : "btn-green"} setting-toggle" data-action="sound">
            ${sfx.muted ? ICONS.soundOff : ICONS.soundOn} ${esc(soundText)}
          </button>
        </div>
        <div class="setting-row">
          <span class="setting-label">${esc(t("settings.music"))}</span>
          <button class="btn-3d ${music.enabled ? "btn-green" : "btn-red"} setting-toggle" data-action="music">
            ${esc(t(music.enabled ? "settings.sound_on" : "settings.sound_off"))}
          </button>
        </div>
        <div class="setting-row">
          <span class="setting-label">${esc(t("settings.haptics"))}</span>
          <button class="btn-3d ${haptics.enabled ? "btn-green" : "btn-red"} setting-toggle" data-action="haptics">
            ${esc(t(haptics.enabled ? "settings.sound_on" : "settings.sound_off"))}
          </button>
        </div>
        <div class="setting-row">
          <span class="setting-label">${esc(t("settings.language"))}</span>
          <button class="btn-3d btn-blue setting-toggle" data-action="lang" ${busy ? "disabled" : ""}>${esc(lang)}</button>
        </div>
        ${accountHtml}
        ${
          inMatch && cb.onReturnToLobby
            ? `<button class="btn-3d btn-red" style="height:46px;font-size:16px;" data-action="lobby">${ICONS.home} ${esc(t("settings.lobby"))}</button>`
            : ""
        }
        <div style="text-align:center;">
          <a class="auth-privacy-link" href="${PRIVACY_URL}#${getLocale()}" target="_blank" rel="noopener">${esc(t("auth.privacy_policy"))}</a>
        </div>
      `;

      bodyEl.querySelectorAll<HTMLButtonElement>("[data-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const action = btn.dataset.action;
          if (action === "sound") {
            sfx.toggleMute();
            sfx.playBuy();
            cb.onStateChanged();
            render();
          } else if (action === "music") {
            music.toggle();
            sfx.playBuy();
            render();
          } else if (action === "haptics") {
            haptics.toggle();
            haptics.play("tap");
            sfx.playBuy();
            render();
          } else if (action === "lang") {
            sfx.playBuy();
            await gameSession.toggleLocaleAndSync();
            cb.onStateChanged();
            render();
          } else if (action === "lobby") {
            sfx.playSell();
            this.close();
            cb.onReturnToLobby?.();
          } else if (action === "google") {
            sfx.playBuy();
            busy = true;
            authError = "";
            render();
            authError = await this.saveWithGoogle(cb, () => this.openSettings(inMatch, cb));
            busy = false;
            if (authError) render();
          } else if (action === "sign-out") {
            sfx.playSell();
            if (gameSession.isAnonymous()) {
              this.auth.openGuestSignOutWarning({
                onConfirm: async () => {
                  await gameSession.signOut();
                  cb.onAccountReset?.();
                },
                onCancel: () => this.openSettings(inMatch, cb),
              });
            } else {
              busy = true;
              render();
              await gameSession.signOut();
              this.close();
              cb.onAccountReset?.();
            }
          } else if (action === "delete-account") {
            sfx.playSell();
            this.auth.openDeleteAccountModal({
              onDeleted: () => {
                cb.onAccountReset?.();
              },
              onCancel: () => this.openSettings(inMatch, cb),
            });
          }
        });
      });
    };

    render();
  }

  /** Offered on the home page to guests: one tap to keep their game. */
  public openSaveProgress(cb: SettingsModalCallbacks): void {
    const body = this.openSheet(t("auth.save_progress_cta"), "");
    const render = (busy: boolean, error: string) => {
      body.innerHTML = `
        <p class="auth-desc">${esc(t("auth.save_desc"))}</p>
        ${error ? `<div class="auth-error">${esc(error)}</div>` : ""}
        ${renderGoogleButton(busy)}`;
      body.querySelector("[data-action='google']")!.addEventListener("click", async () => {
        sfx.playBuy();
        render(true, "");
        const problem = await this.saveWithGoogle(cb, () => this.openSaveProgress(cb));
        if (problem) render(false, problem);
      });
    };
    render(false, "");
  }

  /** Returns what went wrong in the player's words; empty when the dialog has moved on. */
  private async saveWithGoogle(cb: SettingsModalCallbacks, reopen: () => void): Promise<string> {
    const res = await gameSession.linkGoogle();
    if (res.status === "failed") return t(`auth.problem_${res.problem}`);
    if (res.status === "conflict") {
      this.auth.openConflictResolution({
        preview: res.preview,
        onResolved: (kept) => cb.onSignedIn?.(kept === "keep_cloud"),
        onCancelled: reopen,
      });
      return "";
    }
    sfx.playVictory();
    this.close();
    cb.onSignedIn?.(res.returning);
    return "";
  }

  /** Bottom sheet with a title and free content; returns its body so the caller can bind buttons. */
  public openSheet(title: string, bodyHtml: string): HTMLElement {
    const head = `<div class="modal-head"><h2 class="modal-title text-stroke">${esc(title)}</h2></div>`;
    return this.showSheet(head, bodyHtml);
  }

  public openHeroDetail(unit: UnitDef, star?: StarLevel): void {
    this.showSheet(renderHeroHead(unit), renderHeroBody(unit, star));
  }

  private showSheet(headHtml: string, bodyHtml: string): HTMLElement {
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop sheet-mode">
        <div class="cartoon-sheet">
          ${headHtml}
          <button class="modal-close" data-action="close" aria-label="${esc(t("settings.close"))}">${ICONS.close}</button>
          <div class="modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;
    const backdrop = this.root.querySelector<HTMLElement>(".modal-backdrop")!;
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) this.close();
    });
    backdrop.querySelector("[data-action='close']")!.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
    });
    return backdrop.querySelector<HTMLElement>(".modal-body")!;
  }
}
