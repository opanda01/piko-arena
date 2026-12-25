import { gameSession, type AuthProviderName } from "../state/gameSession.js";
import type { ConflictPreview } from "../services/backendClient.js";
import { isNativeMobile } from "../services/nativeAuth.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { ICONS } from "./icons.js";
import { esc } from "./domUtil.js";

const STORE_URL = "https://play.google.com/store/apps/details?id=com.pikoarena.game";

function providerLabel(p: AuthProviderName): string {
  return p === "apple" ? "Apple" : "Google";
}

/** One button per provider the server offers; the click handlers go by `data-action`. */
export function renderProviderButtons(purpose: "link" | "signin", disabled: boolean): string {
  const buttons = gameSession.getSignInProviders().map(
    (p) => `
      <button class="btn-3d btn-${p}" data-action="${purpose}-${p}" ${disabled ? "disabled" : ""}>
        ${ICONS[p]} <span>${esc(t(`auth.${purpose}_${p}`))}</span>
      </button>`
  );
  return `<div class="auth-provider-row">${buttons.join("")}</div>`;
}

export class AuthModalController {
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public close(): void {
    this.root.classList.remove("active");
    this.root.innerHTML = "";
  }

  /** Online-only connection / config gate shown when Supabase cannot be reached at boot. */
  public openOfflineGate(opts: {
    unconfigured: boolean;
    /** Why the player ended up here, if not simply for lack of a connection. */
    message?: string;
    onRetry: () => void;
    onPractice: () => void;
    onDevPreview?: () => void;
  }): void {
    const desc =
      opts.message ?? t(opts.unconfigured ? "auth.unconfigured_desc" : "auth.offline_desc");

    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="cartoon-modal">
          <div class="modal-head" style="justify-content:center;">
            <h2 class="modal-title text-stroke">${ICONS.cloud} ${esc(t("auth.offline_title"))}</h2>
          </div>
          <div class="modal-body" style="text-align:center;">
            <p class="auth-desc">${esc(desc)}</p>
            <button class="btn-3d btn-primary" style="height:48px;font-size:17px;" data-action="retry">
              ${ICONS.refresh} ${esc(t("auth.retry"))}
            </button>
            <button class="btn-3d btn-navy" style="height:46px;font-size:15px;" data-action="practice">${ICONS.swords} ${esc(t("practice.play"))}</button>
            ${
              opts.onDevPreview
                ? `<button class="btn-3d btn-navy" style="height:42px;font-size:14px;" data-action="dev-preview">${esc(t("auth.dev_preview"))}</button>`
                : ""
            }
          </div>
        </div>
      </div>
    `;

    this.root.querySelector("[data-action='retry']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
      opts.onRetry();
    });

    this.root.querySelector("[data-action='practice']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
      opts.onPractice();
    });

    this.root.querySelector("[data-action='dev-preview']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
      opts.onDevPreview?.();
    });
  }

  /** The server has moved on to newer rules. On the web, loading the page again is the update. */
  public openUpdateRequired(opts: { onPractice: () => void }): void {
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="cartoon-modal">
          <div class="modal-head">
            <h2 class="modal-title text-stroke">${esc(t("update.title"))}</h2>
            <button class="modal-close" data-action="close" aria-label="${esc(t("settings.close"))}">${ICONS.close}</button>
          </div>
          <div class="modal-body" style="text-align:center;">
            <img class="update-icon" src="assets/icon.webp" alt="" />
            <p class="auth-desc">${esc(t("update.desc"))}</p>
            <a class="btn-3d btn-primary" style="height:48px;font-size:17px;" href="${isNativeMobile() ? STORE_URL : ""}">${esc(t("update.action"))}</a>
            <button class="btn-3d btn-navy" style="height:46px;font-size:15px;" data-action="practice">${ICONS.swords} ${esc(t("practice.play"))}</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector("[data-action='close']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
    });
    this.root.querySelector("[data-action='practice']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
      opts.onPractice();
    });
  }

  /**
   * Neutral COPPA / 13+ Age Gate modal (birth year selector; never stores birth year on server,
   * only locks `under_13` vs `13_plus`). Also lets returning 13+ users sign directly into an existing account.
   */
  public openAgeGate(opts: {
    onReady: () => void;
    onError: (msg: string) => void;
  }): void {
    const currentYear = new Date().getFullYear();
    const years: string[] = [];
    for (let y = currentYear; y >= 1925; y--) {
      years.push(`<option value="${y}">${y}</option>`);
    }

    let selectedYear = 0;
    let busy = false;
    let errorMsg = "";

    const render = () => {
      const canContinue = selectedYear >= 1925 && !busy;
      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="cartoon-modal">
            <div class="modal-head" style="justify-content:center;">
              <h2 class="modal-title text-stroke">${esc(t("auth.age_title"))}</h2>
            </div>
            <div class="modal-body">
              <p class="auth-desc">${esc(t("auth.age_desc"))}</p>
              <label class="auth-field">
                <span>${esc(t("auth.age_label"))}</span>
                <select id="age-year-select" class="auth-select" ${busy ? "disabled" : ""}>
                  <option value="">${esc(t("auth.age_placeholder"))}</option>
                  ${years.join("")}
                </select>
              </label>
              <p class="auth-note">${ICONS.lock} ${esc(t("auth.age_privacy_note"))}</p>
              ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
              <button class="btn-3d btn-primary" style="height:48px;font-size:17px;" data-action="continue" ${canContinue ? "" : "disabled"}>
                ${esc(t("auth.age_continue"))}
              </button>

              ${
                gameSession.getSignInProviders().length > 0
                  ? `<div class="auth-divider"><span>${esc(t("auth.age_have_account"))}</span></div>
                     ${renderProviderButtons("signin", busy)}`
                  : ""
              }
            </div>
          </div>
        </div>
      `;

      const select = this.root.querySelector<HTMLSelectElement>("#age-year-select");
      if (select && selectedYear) {
        select.value = String(selectedYear);
      }
      select?.addEventListener("change", () => {
        selectedYear = Number(select.value) || 0;
        errorMsg = "";
        render();
      });

      this.root.querySelector("[data-action='continue']")?.addEventListener("click", async () => {
        if (!selectedYear || busy) return;
        busy = true;
        errorMsg = "";
        render();

        const approxAge = currentYear - selectedYear;
        const bracket = approxAge < 13 ? "under_13" : "13_plus";
        const ok = await gameSession.completeAgeGate(bracket);
        busy = false;

        if (!ok) {
          errorMsg = t("auth.action_failed");
          opts.onError(errorMsg);
          render();
          return;
        }
        sfx.playVictory();
        this.close();
        opts.onReady();
      });

      const handleDirectSignIn = async (provider: AuthProviderName) => {
        if (busy) return;
        busy = true;
        errorMsg = "";
        render();
        const res = await gameSession.signInExistingProvider(provider, false);
        if (!res.ok) {
          busy = false;
          errorMsg = t("auth.action_failed");
          render();
        }
      };

      this.root.querySelector("[data-action='signin-google']")?.addEventListener("click", () => {
        sfx.playBuy();
        void handleDirectSignIn("google");
      });
      this.root.querySelector("[data-action='signin-apple']")?.addEventListener("click", () => {
        sfx.playBuy();
        void handleDirectSignIn("apple");
      });
    };

    render();
  }

  /** Step 1 of Web OAuth conflict: linkIdentity hit `identity_already_exists`, ask user to sign into cloud account to compare. */
  public openConflictNeedsSignIn(opts: {
    provider: AuthProviderName;
    onCancelled: () => void;
  }): void {
    let busy = false;
    let errorMsg = "";

    const render = () => {
      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="cartoon-modal">
            <div class="modal-head" style="justify-content:center;">
              <h2 class="modal-title text-stroke">${esc(t("auth.conflict_signin_title"))}</h2>
            </div>
            <div class="modal-body">
              <p class="auth-desc">${esc(t("auth.conflict_signin_desc", { provider: providerLabel(opts.provider) }))}</p>
              ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
              <button class="btn-3d btn-blue" style="height:46px;font-size:16px;" data-action="proceed" ${busy ? "disabled" : ""}>
                ${esc(t("auth.conflict_signin_btn"))}
              </button>
              <button class="btn-3d btn-navy" style="height:42px;font-size:15px;" data-action="cancel" ${busy ? "disabled" : ""}>
                ${esc(t("auth.cancel"))}
              </button>
            </div>
          </div>
        </div>
      `;

      this.root.querySelector("[data-action='proceed']")?.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        render();
        const res = await gameSession.signInExistingProvider(opts.provider, true);
        if (!res.ok) {
          busy = false;
          errorMsg = t("auth.action_failed");
          render();
        }
      });

      this.root.querySelector("[data-action='cancel']")?.addEventListener("click", async () => {
        if (busy) return;
        sfx.playSell();
        await gameSession.cancelConflict();
        this.close();
        opts.onCancelled();
      });
    };

    render();
  }

  /** Step 2 of Conflict Resolution: Side-by-side comparison of This Device (Guest) vs Cloud Account. */
  public openConflictResolution(opts: {
    preview: ConflictPreview;
    onResolved: () => void;
    onCancelled: () => void;
  }): void {
    let confirmingOverwrite = false;
    let busy = false;
    let errorMsg = "";

    const renderCard = (title: string, badgeClass: string, data: ConflictPreview["local"]) => `
      <div class="conflict-card ${badgeClass}">
        <div class="conflict-card-head">${esc(title)}</div>
        <div class="conflict-nick">${esc(data.nickname)}</div>
        <div class="conflict-stats">
          <span>${ICONS.trophy} ${esc(t("auth.conflict_stat_trophies", { n: data.trophies }))}</span>
          <span>${ICONS.coin} ${esc(t("auth.conflict_stat_coins", { n: data.coins }))}</span>
          <span>${ICONS.sparkle} ${esc(t("auth.conflict_stat_themes", { n: data.unlockedThemesCount }))}</span>
          <span>${ICONS.swords} ${esc(t("auth.conflict_stat_runs", { n: data.verifiedRunsCount }))}</span>
        </div>
      </div>
    `;

    const render = () => {
      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="cartoon-modal">
            <div class="modal-head" style="justify-content:center;">
              <h2 class="modal-title text-stroke">${esc(t("auth.conflict_title"))}</h2>
            </div>
            <div class="modal-body">
              <p class="auth-desc">${esc(t("auth.conflict_desc"))}</p>
              <div class="conflict-grid">
                ${renderCard(t("auth.conflict_local_card"), "local", opts.preview.local)}
                ${renderCard(t("auth.conflict_cloud_card"), "cloud", opts.preview.cloud)}
              </div>
              ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
              ${
                confirmingOverwrite
                  ? `
                    <div class="auth-danger-box">${esc(t("auth.conflict_overwrite_warn"))}</div>
                    <button class="btn-3d btn-red" style="height:46px;font-size:15px;" data-action="confirm-local" ${busy ? "disabled" : ""}>
                      ${esc(t("auth.conflict_confirm_overwrite"))}
                    </button>
                    <button class="btn-3d btn-navy" style="height:42px;font-size:14px;" data-action="back" ${busy ? "disabled" : ""}>
                      ${esc(t("auth.cancel"))}
                    </button>
                  `
                  : `
                    <button class="btn-3d btn-primary" style="height:46px;font-size:15.5px;" data-action="keep-cloud" ${busy ? "disabled" : ""}>
                      ${esc(t("auth.conflict_keep_cloud"))}
                    </button>
                    <button class="btn-3d btn-gold" style="height:44px;font-size:15px;" data-action="ask-local" ${busy ? "disabled" : ""}>
                      ${esc(t("auth.conflict_keep_local"))}
                    </button>
                    <button class="btn-3d btn-navy" style="height:40px;font-size:14px;" data-action="cancel" ${busy ? "disabled" : ""}>
                      ${esc(t("auth.cancel"))}
                    </button>
                  `
              }
            </div>
          </div>
        </div>
      `;

      const applyChoice = async (choice: "keep_cloud" | "keep_local") => {
        if (busy) return;
        busy = true;
        errorMsg = "";
        render();
        const res = await gameSession.resolveConflict(choice, opts.preview.anonAccessToken);
        busy = false;
        if (!res.ok) {
          errorMsg = t("auth.action_failed");
          render();
          return;
        }
        sfx.playVictory();
        this.close();
        opts.onResolved();
      };

      this.root.querySelector("[data-action='keep-cloud']")?.addEventListener("click", () => {
        sfx.playBuy();
        void applyChoice("keep_cloud");
      });
      this.root.querySelector("[data-action='ask-local']")?.addEventListener("click", () => {
        sfx.playSell();
        confirmingOverwrite = true;
        render();
      });
      this.root.querySelector("[data-action='confirm-local']")?.addEventListener("click", () => {
        void applyChoice("keep_local");
      });
      this.root.querySelector("[data-action='back']")?.addEventListener("click", () => {
        sfx.playBuy();
        confirmingOverwrite = false;
        render();
      });
      this.root.querySelector("[data-action='cancel']")?.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        sfx.playSell();
        await gameSession.cancelConflict();
        this.close();
        opts.onCancelled();
      });
    };

    render();
  }

  /** Warning shown when an unlinked anonymous guest clicks Sign Out. */
  public openGuestSignOutWarning(opts: { onConfirm: () => void; onCancel: () => void }): void {
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="cartoon-modal">
          <div class="modal-head loss" style="justify-content:center;">
            <h2 class="modal-title text-stroke">${esc(t("auth.guest_signout_title"))}</h2>
          </div>
          <div class="modal-body">
            <div class="auth-danger-box">${esc(t("auth.guest_signout_desc"))}</div>
            <button class="btn-3d btn-red" style="height:46px;font-size:15.5px;" data-action="confirm">
              ${esc(t("auth.guest_signout_confirm"))}
            </button>
            <button class="btn-3d btn-navy" style="height:42px;font-size:15px;" data-action="cancel">
              ${esc(t("auth.cancel"))}
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector("[data-action='confirm']")?.addEventListener("click", () => {
      sfx.playSell();
      this.close();
      opts.onConfirm();
    });
    this.root.querySelector("[data-action='cancel']")?.addEventListener("click", () => {
      sfx.playBuy();
      this.close();
      opts.onCancel();
    });
  }

  /** App Store 5.1.1(v) & Google Play compliant permanent account deletion modal with typed confirmation. */
  public openDeleteAccountModal(opts: { onDeleted: () => void; onCancel: () => void }): void {
    const keyword = t("auth.delete_keyword");
    // "sil", "SIL" and "SİL" are all fine: which I a keyboard offers depends on its language
    const fold = (text: string) => text.trim().toUpperCase().replaceAll("İ", "I");
    const matches = () => fold(typed) === fold(keyword);
    let typed = "";
    let busy = false;
    let errorMsg = "";

    const render = () => {
      const canDelete = matches() && !busy;
      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="cartoon-modal">
            <div class="modal-head loss" style="justify-content:center;">
              <h2 class="modal-title text-stroke">${esc(t("auth.delete_title"))}</h2>
            </div>
            <div class="modal-body">
              <div class="auth-danger-box">${esc(t("auth.delete_desc"))}</div>
              <label class="auth-field">
                <span>${esc(t("auth.delete_prompt"))}</span>
                <input
                  id="delete-confirm-input"
                  class="auth-input"
                  type="text"
                  autocomplete="off"
                  placeholder="${esc(keyword)}"
                  value="${esc(typed)}"
                  ${busy ? "disabled" : ""}
                />
              </label>
              ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
              <button class="btn-3d btn-red" style="height:46px;font-size:15.5px;" data-action="confirm-delete" ${canDelete ? "" : "disabled"}>
                ${ICONS.trash} ${esc(t("auth.delete_confirm"))}
              </button>
              <button class="btn-3d btn-navy" style="height:42px;font-size:15px;" data-action="cancel" ${busy ? "disabled" : ""}>
                ${esc(t("auth.cancel"))}
              </button>
            </div>
          </div>
        </div>
      `;

      const input = this.root.querySelector<HTMLInputElement>("#delete-confirm-input");
      input?.addEventListener("input", () => {
        typed = input.value;
        const btn = this.root.querySelector<HTMLButtonElement>("[data-action='confirm-delete']");
        if (btn) {
          btn.disabled = !matches() || busy;
        }
      });

      this.root.querySelector("[data-action='confirm-delete']")?.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        errorMsg = "";
        render();

        const res = await gameSession.deleteAccount();
        busy = false;
        if (!res.ok) {
          errorMsg = t("auth.action_failed");
          render();
          return;
        }
        sfx.playSell();
        this.close();
        opts.onDeleted();
      });

      this.root.querySelector("[data-action='cancel']")?.addEventListener("click", () => {
        if (busy) return;
        sfx.playBuy();
        this.close();
        opts.onCancel();
      });
    };

    render();
  }
}
