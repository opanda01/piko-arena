import { getHeroUnlockTrophies, getMastery, MASTERY_WINS, type UnitDef } from "@piko-arena/core";
import { gameSession, type AuthProviderName } from "../state/gameSession.js";
import { getLocale, t } from "../i18n/index.js";
import { music } from "../audio/music.js";
import { sfx } from "../audio/sfx.js";
import { haptics } from "../services/haptics.js";
import { getRoleMeta, ICONS } from "./icons.js";
import { esc, unitAssetUrl } from "./domUtil.js";
import { AuthModalController } from "./AuthModals.js";

export interface SettingsModalCallbacks {
  onStateChanged: () => void;
  onReturnToLobby?: () => void;
  onAccountReset?: () => void;
}

export class ModalController {
  private root: HTMLElement;
  public readonly auth: AuthModalController;
  private backHandler: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.auth = new AuthModalController(root);
  }

  public isOpen(): boolean {
    return this.root.classList.contains("active");
  }

  public handleBack(): boolean {
    if (!this.isOpen()) return false;
    if (this.backHandler) {
      const fn = this.backHandler;
      this.backHandler = null;
      fn();
      return true;
    }
    this.close();
    return true;
  }

  public close(): void {
    this.backHandler = null;
    this.root.classList.remove("active");
    this.root.innerHTML = "";
  }

  public openSettings(inMatch: boolean, cb: SettingsModalCallbacks): void {
    let authError = "";
    let busy = false;

    // Build modal shell ONCE so toggling settings updates in-place without closing/reopening
    this.backHandler = () => this.close();
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop" data-close="backdrop">
        <div class="cartoon-modal">
          <div class="modal-head">
            <h2 class="modal-title text-stroke" data-role="settings-title">${esc(t("settings.title"))}</h2>
            <button class="modal-close" data-close="x" aria-label="Close">${ICONS.close}</button>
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
      const lang = getLocale().toUpperCase();
      const soundText = sfx.muted ? t("settings.sound_off") : t("settings.sound_on");
      const layoutLabel = gameSession.config.board.layout.toUpperCase();
      const mergeLabel = gameSession.getMergePresetLabel();

      const linked = gameSession.getLinkedProviders();
      const isAnon = gameSession.isAnonymous();
      const canLink = gameSession.canLinkAccount();
      const isUnder13 = gameSession.ageBracket === "under_13";
      const showAccountSection = !inMatch && gameSession.isOnline();

      const statusLabel = isAnon
        ? t("auth.guest_badge")
        : t("auth.linked_badge", {
            providers: linked.map((p) => (p === "apple" ? "Apple" : "Google")).join(", ") || "Cloud",
          });

      const accountHtml = showAccountSection
        ? `
          <div class="account-box">
            <div class="account-box-head">
              <span class="setting-label stat-inline" style="gap:6px;">${ICONS.cloud} ${esc(t("auth.account_title"))}</span>
              <span class="account-badge ${isAnon ? "guest" : "linked"}">${esc(statusLabel)}</span>
            </div>
            ${
              isUnder13
                ? `<p class="auth-note" style="margin:0;">${ICONS.lock} ${esc(t("auth.under13_note"))}</p>`
                : ""
            }
            ${
              canLink
                ? `
                  <div class="auth-provider-row">
                    <button class="btn-3d btn-google" data-action="link-google" ${busy ? "disabled" : ""}>
                      ${ICONS.google} <span>${esc(t("auth.link_google"))}</span>
                    </button>
                    <button class="btn-3d btn-apple" data-action="link-apple" ${busy ? "disabled" : ""}>
                      ${ICONS.apple} <span>${esc(t("auth.link_apple"))}</span>
                    </button>
                  </div>
                `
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
        <div class="setting-row">
          <span class="setting-label">${esc(t("settings.layout", { v: "" }).replace(":", "").trim())}</span>
          <button class="btn-3d btn-navy setting-toggle" data-action="layout" ${busy ? "disabled" : ""}>${esc(layoutLabel)}</button>
        </div>
        <div class="setting-row">
          <span class="setting-label">${esc(t("settings.merge", { v: "" }).replace(":", "").trim())}</span>
          <button class="btn-3d btn-purple setting-toggle" data-action="merge" ${busy ? "disabled" : ""}>${esc(mergeLabel)}</button>
        </div>
        ${accountHtml}
        ${
          inMatch && cb.onReturnToLobby
            ? `<button class="btn-3d btn-red" style="height:46px;font-size:16px;" data-action="lobby">${ICONS.home} ${esc(t("settings.lobby"))}</button>`
            : ""
        }
        <button class="btn-3d btn-primary" style="height:46px;font-size:17px;" data-action="close">${esc(t("settings.close"))}</button>
        <div style="text-align:center;margin-top:2px;">
          <button type="button" class="auth-privacy-link-btn" data-action="privacy">${esc(t("auth.privacy_policy"))}</button>
        </div>
      `;

      const handleLink = async (provider: AuthProviderName) => {
        if (busy) return;
        busy = true;
        authError = "";
        render();
        const res = await gameSession.linkProvider(provider);
        if (!res.ok) {
          busy = false;
          authError = res.error ?? t("auth.action_failed");
          render();
          return;
        }
        if (res.conflictPreview) {
          busy = false;
          this.auth.openConflictResolution({
            preview: res.conflictPreview,
            onResolved: () => {
              cb.onStateChanged();
              this.close();
            },
            onCancelled: () => {
              cb.onStateChanged();
              this.openSettings(inMatch, cb);
            },
          });
          return;
        }
        if (res.linkedImmediately) {
          busy = false;
          cb.onStateChanged();
          render();
        }
      };

      bodyEl.querySelectorAll<HTMLButtonElement>("[data-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const action = btn.dataset.action;
          if (action === "close") {
            sfx.playBuy();
            this.close();
          } else if (action === "sound") {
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
          } else if (action === "layout") {
            sfx.playBuy();
            await gameSession.toggleLayout();
            cb.onStateChanged();
            render();
          } else if (action === "merge") {
            sfx.playBuy();
            await gameSession.cycleMergePreset();
            cb.onStateChanged();
            render();
          } else if (action === "lobby") {
            sfx.playSell();
            this.close();
            cb.onReturnToLobby?.();
          } else if (action === "link-google") {
            sfx.playBuy();
            await handleLink("google");
          } else if (action === "link-apple") {
            sfx.playBuy();
            await handleLink("apple");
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
          } else if (action === "privacy") {
            sfx.playBuy();
            this.openPrivacyPolicy(() => this.openSettings(inMatch, cb));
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

  public openPrivacyPolicy(onBack: () => void): void {
    const isTr = getLocale() === "tr";
    this.backHandler = onBack;
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop" data-close="backdrop">
        <div class="cartoon-modal">
          <div class="modal-head">
            <button class="modal-close" data-action="back" aria-label="Back">${ICONS.chevronLeft}</button>
            <h2 class="modal-title text-stroke" style="font-size:18px;">${esc(t("auth.privacy_policy"))}</h2>
            <button class="modal-close" data-action="back" aria-label="Close">${ICONS.close}</button>
          </div>
          <div class="modal-body privacy-modal-body">
            ${
              isTr
                ? `
                  <p><strong>Son Güncelleme:</strong> 2026 • COPPA / GDPR-K / KVKK Uyumlu Minimal Veri Mimarisi</p>
                  <h4>1. Topladığımız Veriler</h4>
                  <p>• <strong>Anonim Oyun Hesabı:</strong> Rastgele kullanıcı kimliği (UUID), güvenli rumuz, kupa/lig, kozmetik sikke, açılan eşyalar, görev ve ödül ilerlemesi ve sunucu doğrulamalı maç sonuçları.</p>
                  <p>• <strong>13 Yaş Altı Koruması:</strong> Doğum yılınız asla sunucuda saklanmaz; 13 yaş altı modda sosyal giriş kapalıdır ve hiçbir kişisel veri toplanmaz.</p>
                  <p>• <strong>İsteğe Bağlı 13+ Hesap Bağlama:</strong> Google/Apple girişi yalnızca bulut yedekleme için Supabase Auth üzerinde tutulur.</p>
                  <p>• <strong>Anonim Hata Raporları:</strong> Oyun hata verirse yalnızca hata metni, uygulama sürümü ve platform (Android/iOS/web) gönderilir. Kullanıcı kimliğiyle ilişkilendirilmez; eski raporlar düzenli olarak silinir.</p>
                  <p>• <strong>Anonim Sayaçlar:</strong> Oyunu iyileştirmek için yalnızca toplam sayılar tutulur: kaç kurulum olduğu, ilk savaşa ne kadar sürede geçildiği, ilk koşunun bitirilip bitirilmediği ve 1. ile 7. gün geri dönülüp dönülmediği. Sayılar kurulum gününe göre toplanır; oyuncu veya cihaz kimliği gönderilmez.</p>
                  <h4>2. Toplamadığımız Veriler</h4>
                  <p>Serbest metin sohbeti, üçüncü taraf reklam takip SDK'sı, konum takibi veya gerçek ad/adres/telefon toplama yoktur.</p>
                  <h4>3. Hesap Silme</h4>
                  <p>Hesabınızı ve tüm verilerinizi istediğiniz zaman <em>Ayarlar → Hesabımı Sil</em> bölümünden kalıcı olarak silebilirsiniz.</p>
                `
                : `
                  <p><strong>Last Updated:</strong> 2026 • COPPA / GDPR-K Minimal-Data Architecture</p>
                  <h4>1. Data We Collect</h4>
                  <p>• <strong>Anonymous Account:</strong> Random UUID, safe generated nickname, trophies/league, cosmetic coins, unlocked items, quest and reward progress, and verified match results.</p>
                  <p>• <strong>Under-13 Protection:</strong> Your birth year is never stored. Under-13 players stay strictly anonymous with zero PII collected.</p>
                  <p>• <strong>Optional 13+ Cloud Backup:</strong> Google/Apple sign-in is handled solely by Supabase Auth for cross-device backup.</p>
                  <p>• <strong>Anonymous Error Reports:</strong> If the game crashes, only the error text, app version and platform (Android/iOS/web) are sent. Reports are not linked to your player ID, and old reports are deleted regularly.</p>
                  <p>• <strong>Anonymous Counters:</strong> To improve the game we only keep totals: how many installs there were, how long the first battle took to reach, whether the first run was finished, and whether players came back on day 1 and day 7. Counts are grouped by install day; no player or device ID is sent.</p>
                  <h4>2. What We Do Not Collect</h4>
                  <p>No free-text chat, no third-party ad tracking SDKs, no location tracking, and no real names, phone numbers, or addresses.</p>
                  <h4>3. Account Deletion</h4>
                  <p>You may permanently delete your account and all data at any time via <em>Settings → Delete Account</em>.</p>
                `
            }
            <button class="btn-3d btn-blue" style="height:44px;font-size:15px;margin-top:4px;" data-action="back">
              ${ICONS.chevronLeft} ${esc(isTr ? "Ayarlara Dön" : "Back to Settings")}
            </button>
          </div>
        </div>
      </div>
    `;

    const backdrop = this.root.querySelector<HTMLElement>(".modal-backdrop");
    backdrop?.addEventListener("click", (ev) => {
      if (ev.target === backdrop) {
        sfx.playBuy();
        onBack();
      }
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-action='back']").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playBuy();
        onBack();
      });
    });
  }

  /** Bottom sheet with a title and free content; returns its body so the caller can bind buttons. */
  public openSheet(title: string, bodyHtml: string): HTMLElement {
    this.root.classList.add("active");
    this.root.innerHTML = `
      <div class="modal-backdrop sheet-mode">
        <div class="cartoon-sheet">
          <div class="modal-head">
            <h2 class="modal-title text-stroke">${esc(title)}</h2>
            <button class="modal-close" data-action="close" aria-label="Close">${ICONS.close}</button>
          </div>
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

  public openHeroDetail(unit: UnitDef): void {
    const roleMeta = getRoleMeta(unit.rol);
    const unlockTrophies = getHeroUnlockTrophies(unit.id, gameSession.config.run.leagues);
    const locked = !gameSession.isUnitUnlocked(unit.id);
    const wins = gameSession.progress.mastery[unit.id] ?? 0;
    const { tier, next } = getMastery(wins);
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
              <div class="hero-detail-portrait mastery-frame" data-tier="${tier}" style="background:${roleMeta.bg};">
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
                ${
                  locked
                    ? `<div class="stat-inline" style="font-size:13px;font-weight:800;color:#574438;gap:5px;">${ICONS.trophy} ${esc(t("heroes.unlock_at", { n: unlockTrophies }))}</div>`
                    : ""
                }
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

            ${
              locked
                ? ""
                : `<div class="mastery-box">
              <div class="ability-box-title">${esc(t("mastery.title"))}</div>
              <div class="ability-box-text">${esc(next ? t("mastery.hint", { n: next - wins }) : t("mastery.done"))}</div>
              <div class="mastery-steps">
                ${MASTERY_WINS.map((need, i) => `<span class="mastery-frame ${wins >= need ? "won" : ""}" data-tier="${i + 1}">${need}</span>`).join("")}
              </div>
            </div>`
            }

            <div class="ability-box">
              <div class="ability-box-title stat-inline" style="gap:4px;">${ICONS.sparkle} ${esc(t("heroes.ability"))}</div>
              <div class="ability-box-text">${esc(t(`unit.${unit.id}.desc`))}</div>
            </div>

            <button class="btn-3d btn-primary" style="height:46px;font-size:17px;" data-action="close">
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
