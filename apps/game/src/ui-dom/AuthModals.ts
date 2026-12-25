import { Capacitor } from "@capacitor/core";
import { gameSession, type ConflictPreview } from "../state/gameSession.js";
import { t } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { ICONS } from "./icons.js";
import { esc } from "./domUtil.js";

const STORE_URL = "https://play.google.com/store/apps/details?id=com.pikoarena.game";

/** Colours, logo and wording follow Google's rules, so it is not one of our cartoon buttons. */
export function renderGoogleButton(busy: boolean): string {
  return `
    <button class="btn-google" data-action="google" ${busy ? "disabled" : ""}>
      ${busy ? `<i class="btn-google-wait"></i>` : ICONS.google}
      <span>${esc(t("auth.google"))}</span>
    </button>`;
}

/** Lets a name like "KıvılcımBaykuş19" wrap between its words instead of in the middle of one. */
const breakable = (name: string) => esc(name).replace(/(?<=\p{Ll})(?=[\p{Lu}\d])/gu, "<wbr>");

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
            <a class="btn-3d btn-primary" style="height:48px;font-size:17px;" href="${Capacitor.isNativePlatform() ? STORE_URL : ""}">${esc(t("update.action"))}</a>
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
   * Welcomes a phone without an account: the age first, then how to keep the game. Google comes
   * second because it hands over an email address, which players under 13 are never asked for.
   */
  public openWelcome(opts: { onReady: (returning: boolean) => void }): void {
    const currentYear = new Date().getFullYear();
    const years = Array.from({ length: currentYear - 1924 }, (_, i) => currentYear - i);

    let selectedYear = 0;
    let step: "age" | "account" = "age";
    let busy: "guest" | "google" | null = null;
    let errorMsg = "";

    const renderAge = () => `
      <p class="auth-desc">${esc(t("auth.age_desc"))}</p>
      <label class="auth-field">
        <span>${esc(t("auth.age_label"))}</span>
        <select id="age-year-select" class="auth-select" ${busy ? "disabled" : ""}>
          <option value="">${esc(t("auth.age_placeholder"))}</option>
          ${years.map((y) => `<option value="${y}" ${y === selectedYear ? "selected" : ""}>${y}</option>`).join("")}
        </select>
      </label>
      <p class="auth-note">${ICONS.lock} ${esc(t("auth.age_privacy_note"))}</p>
      ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
      <button class="btn-3d btn-primary" style="height:48px;font-size:17px;" data-action="continue" ${selectedYear && !busy ? "" : "disabled"}>
        ${esc(t("auth.age_continue"))}
      </button>`;

    const renderAccount = () => `
      <p class="auth-desc">${esc(t("auth.account_desc"))}</p>
      ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
      ${renderGoogleButton(busy === "google")}
      <div class="auth-divider"><span>${esc(t("auth.or"))}</span></div>
      <button class="btn-3d btn-navy" style="height:46px;font-size:16px;" data-action="guest" ${busy ? "disabled" : ""}>
        ${esc(t("auth.play_as_guest"))}
      </button>
      <p class="auth-small">${esc(t("auth.guest_note"))}</p>`;

    const finish = (returning: boolean) => {
      sfx.playVictory();
      this.close();
      opts.onReady(returning);
    };
    const fail = (message: string) => {
      busy = null;
      errorMsg = message;
      render();
    };

    const startGuest = async (bracket: "under_13" | "13_plus") => {
      busy = "guest";
      errorMsg = "";
      render();
      if (await gameSession.completeAgeGate(bracket)) finish(false);
      else fail(t("auth.action_failed"));
    };

    const startGoogle = async () => {
      busy = "google";
      errorMsg = "";
      render();
      const res = await gameSession.signInWithGoogle();
      if (res.status === "done") finish(res.returning);
      else fail(t(`auth.problem_${res.status === "failed" ? res.problem : "failed"}`));
    };

    const render = () => {
      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="cartoon-modal">
            <div class="modal-head" style="justify-content:center;">
              <h2 class="modal-title text-stroke">${esc(t(step === "age" ? "auth.age_title" : "auth.account_choice_title"))}</h2>
            </div>
            <div class="modal-body">${step === "age" ? renderAge() : renderAccount()}</div>
          </div>
        </div>
      `;

      const select = this.root.querySelector<HTMLSelectElement>("#age-year-select");
      select?.addEventListener("change", () => {
        selectedYear = Number(select.value);
        errorMsg = "";
        render();
      });

      this.root.querySelector("[data-action='continue']")?.addEventListener("click", () => {
        sfx.playBuy();
        const bracket = currentYear - selectedYear < 13 ? "under_13" : "13_plus";
        // An account whose age is still missing has been started already
        if (bracket === "under_13" || gameSession.hasAccount() || !gameSession.canUseGoogle()) {
          void startGuest(bracket);
          return;
        }
        step = "account";
        errorMsg = "";
        render();
      });
      this.root.querySelector("[data-action='guest']")?.addEventListener("click", () => {
        sfx.playBuy();
        void startGuest("13_plus");
      });
      this.root.querySelector("[data-action='google']")?.addEventListener("click", () => {
        sfx.playBuy();
        void startGoogle();
      });
    };

    render();
  }

  /** The Google account has a game already. Nothing changes until the player has confirmed a choice. */
  public openConflictResolution(opts: {
    preview: ConflictPreview;
    onResolved: (kept: "keep_cloud" | "keep_local") => void;
    onCancelled: () => void;
  }): void {
    type Choice = "keep_cloud" | "keep_local";
    let choice: Choice | null = null;
    let busy = false;
    let errorMsg = "";

    const renderCard = (keep: Choice, title: string, data: ConflictPreview["local"]) => `
      <div class="conflict-card ${choice === null ? "" : choice === keep ? "kept" : "erased"}">
        <div class="conflict-card-head">${esc(title)}</div>
        <div class="conflict-nick">${breakable(data.nickname)}</div>
        <div class="conflict-stats">
          <span>${ICONS.trophy} ${esc(t("auth.conflict_stat_trophies", { n: data.trophies }))}</span>
          <span>${ICONS.coin} ${esc(t("auth.conflict_stat_coins", { n: data.coins }))}</span>
          <span>${ICONS.swords} ${esc(t("auth.conflict_stat_runs", { n: data.verifiedRunsCount }))}</span>
        </div>
        ${
          choice === null
            ? `<button class="btn-3d btn-blue" style="height:42px;font-size:15px;" data-keep="${keep}">${esc(t("auth.conflict_choose"))}</button>`
            : ""
        }
      </div>
    `;

    const renderConfirm = () => `
      <div class="auth-danger-box">${esc(t(choice === "keep_cloud" ? "auth.conflict_erase_local" : "auth.conflict_erase_cloud"))}</div>
      <button class="btn-3d btn-red" style="height:46px;font-size:16px;" data-action="confirm" ${busy ? "disabled" : ""}>
        ${esc(t("auth.conflict_confirm"))}
      </button>
      <button class="btn-3d btn-navy" style="height:42px;font-size:15px;" data-action="back" ${busy ? "disabled" : ""}>
        ${esc(t("auth.back"))}
      </button>`;

    const render = () => {
      this.root.classList.add("active");
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="cartoon-modal">
            <div class="modal-head" style="justify-content:center;">
              <h2 class="modal-title text-stroke">${esc(t("auth.conflict_title"))}</h2>
            </div>
            <div class="modal-body">
              ${choice === null ? `<p class="auth-desc">${esc(t("auth.conflict_desc"))}</p>` : ""}
              <div class="conflict-grid">
                ${renderCard("keep_local", t("auth.conflict_local_card"), opts.preview.local)}
                ${renderCard("keep_cloud", t("auth.conflict_cloud_card"), opts.preview.cloud)}
              </div>
              ${errorMsg ? `<div class="auth-error">${esc(errorMsg)}</div>` : ""}
              ${
                choice === null
                  ? `<button class="btn-3d btn-navy" style="height:42px;font-size:15px;" data-action="cancel">${esc(t("auth.cancel"))}</button>`
                  : renderConfirm()
              }
            </div>
          </div>
        </div>
      `;

      this.root.querySelectorAll<HTMLButtonElement>("[data-keep]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.playBuy();
          choice = btn.dataset.keep as Choice;
          render();
        });
      });
      this.root.querySelector("[data-action='back']")?.addEventListener("click", () => {
        sfx.playBuy();
        choice = null;
        errorMsg = "";
        render();
      });
      this.root.querySelector("[data-action='confirm']")?.addEventListener("click", async () => {
        const kept = choice!;
        busy = true;
        errorMsg = "";
        render();
        const done = await gameSession.resolveConflict(kept);
        busy = false;
        if (!done) {
          errorMsg = t("auth.action_failed");
          render();
          return;
        }
        sfx.playVictory();
        this.close();
        opts.onResolved(kept);
      });
      this.root.querySelector("[data-action='cancel']")?.addEventListener("click", () => {
        sfx.playSell();
        gameSession.cancelConflict();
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
