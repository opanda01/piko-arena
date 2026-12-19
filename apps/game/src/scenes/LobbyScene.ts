import Phaser from "phaser";
import { ARENA_THEMES, type ArenaThemeId } from "@piko-arena/core";
import { gameSession } from "../state/gameSession.js";
import { t, toggleLocale } from "../i18n/index.js";
import { sfx } from "../audio/sfx.js";
import { drawSunnyArenaBackdrop } from "../ui/arenaBackdrop.js";
import {
  createCartoonButton,
  createCornerIconButton,
  drawArenaPad,
  drawCartoonCoin,
  drawCartoonTrophy,
  FONT_MAIN,
  INK,
  INK_HEX,
} from "../ui/cartoonUi.js";
import { ROLE_COLORS, UnitSprite } from "../view/UnitSprite.js";
import { backendClient } from "../services/backendClient.js";

export class LobbyScene extends Phaser.Scene {
  private activeModal?: Phaser.GameObjects.Container;
  private toastText?: Phaser.GameObjects.Text;
  private collectionPage = 0;

  constructor() {
    super("LobbyScene");
  }

  create(): void {
    this.activeModal = undefined;
    drawSunnyArenaBackdrop(this);

    this.drawTopProfileBar();
    this.drawTitleAndLeagueCard();
    this.drawShowcaseHeroes();
    this.drawPlayButtons();
    this.drawBottomMetaBar();
  }

  private drawTopProfileBar(): void {
    const g = this.add.graphics();
    g.fillStyle(0x2c1e16, 0.16);
    g.fillRect(0, 0, 480, 62);

    // Player Safe Nickname Pill (click to re-roll a new child-safe nickname!)
    const nickBox = this.add.container(118, 31);
    const ng = this.add.graphics();
    ng.fillStyle(0xf5b82e, 1);
    ng.fillRoundedRect(-108, -20, 216, 40, 14);
    ng.lineStyle(2.8, INK, 1);
    ng.strokeRoundedRect(-108, -20, 216, 40, 14);
    ng.fillStyle(0x2b6cb0, 1);
    ng.fillRoundedRect(-104, -16, 208, 32, 10);
    ng.fillStyle(0x93c5fd, 0.28);
    ng.fillRoundedRect(-102, -15, 204, 12, 6);
    nickBox.add(ng);

    const nickTxt = this.add
      .text(-12, 0, gameSession.nickname, {
        fontFamily: FONT_MAIN,
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);
    const diceIcon = this.add
      .text(84, 0, "🎲", { fontSize: "16px" })
      .setOrigin(0.5);
    nickBox.add([nickTxt, diceIcon]);
    nickBox.setSize(216, 40);
    nickBox.setInteractive({ useHandCursor: true });
    nickBox.on("pointerdown", () => {
      sfx.playReroll();
      const next = gameSession.rerollSafeNickname();
      nickTxt.setText(next);
      this.showToast(t("lobby.new_nick", { name: next }));
    });

    // Meta Coins Pill
    const cg = this.add.graphics();
    cg.fillStyle(0x2c476b, 1);
    cg.fillRoundedRect(238, 12, 114, 38, 13);
    cg.lineStyle(2.8, INK, 1);
    cg.strokeRoundedRect(238, 12, 114, 38, 13);
    drawCartoonCoin(this, 260, 31, 10);
    this.add
      .text(306, 31, String(gameSession.coins), {
        fontFamily: FONT_MAIN,
        fontSize: "17px",
        fontStyle: "bold",
        color: "#fde047",
        stroke: INK_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    // Language quick button
    createCartoonButton(this, 384, 31, 44, 38, {
      fill: 0x10b981,
      bevel: 0x047857,
      highlight: 0x6ee7b7,
      label: t("settings.lang"),
      fontSize: "13px",
      radius: 10,
      onClick: () => {
        toggleLocale();
        this.scene.restart();
      },
    });

    // Sound toggle
    createCornerIconButton(this, 444, 31, sfx.muted ? "sound_off" : "sound_on", () => {
      sfx.toggleMute();
      this.scene.restart();
    });
  }

  private drawTitleAndLeagueCard(): void {
    // Big cartoon logo
    this.add
      .text(240, 124, t("app.title"), {
        fontFamily: FONT_MAIN,
        fontSize: "44px",
        fontStyle: "bold",
        color: "#fde047",
        stroke: INK_HEX,
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    // Online/Offline pill (updates live once async Supabase ping resolves!)
    const statusText = this.add
      .text(240, 162, t(gameSession.isOnline() ? "lobby.online" : "lobby.offline"), {
        fontFamily: FONT_MAIN,
        fontSize: "12px",
        fontStyle: "bold",
        color: gameSession.isOnline() ? "#86efac" : "#fef9c3",
        stroke: INK_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    const unsub = backendClient.onStatusChange(() => {
      if (!statusText.scene) return;
      const online = gameSession.isOnline();
      statusText.setText(t(online ? "lobby.online" : "lobby.offline"));
      statusText.setColor(online ? "#86efac" : "#fef9c3");
    });
    this.events.once("shutdown", unsub);

    // League & Trophy Progress Card
    const league = gameSession.getCurrentLeague();
    const nextLeague = gameSession.getNextLeague();

    const g = this.add.graphics();
    g.fillStyle(0x2c476b, 0.96);
    g.fillRoundedRect(42, 184, 396, 84, 18);
    g.lineStyle(3, INK, 1);
    g.strokeRoundedRect(42, 184, 396, 84, 18);

    drawCartoonTrophy(this, 82, 226, gameSession.trophies).setScale(1.15);

    this.add.text(
      118,
      198,
      t("lobby.league_progress", {
        league: t(league.nameKey),
        trophies: gameSession.trophies,
      }),
      {
        fontFamily: FONT_MAIN,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: INK_HEX,
        strokeThickness: 3.5,
      }
    );

    const progressLabel = nextLeague
      ? t("lobby.next_league", {
          next: t(nextLeague.nameKey),
          target: nextLeague.minTrophies,
        })
      : t("lobby.max_league");

    this.add.text(118, 222, progressLabel, {
      fontFamily: FONT_MAIN,
      fontSize: "12px",
      color: "#cbd5e1",
    });

    // Progress bar
    const ratio = nextLeague
      ? Phaser.Math.Clamp(
          (gameSession.trophies - league.minTrophies) /
            Math.max(1, nextLeague.minTrophies - league.minTrophies),
          0,
          1
        )
      : 1;
    g.fillStyle(0x0f172a, 1);
    g.fillRoundedRect(118, 244, 296, 12, 6);
    g.fillStyle(0xfacc15, 1);
    g.fillRoundedRect(120, 246, Math.max(10, Math.round(292 * ratio)), 8, 4);
  }

  private drawShowcaseHeroes(): void {
    // 3 lively transparent heroes standing proudly on the sunlit arena!
    const trio: Array<{ id: string; x: number; y: number; star: 1 | 2 | 3; size: number }> = [
      { id: "alev_topu", x: 118, y: 382, star: 2, size: 96 },
      { id: "sovalye", x: 240, y: 398, star: 3, size: 112 },
      { id: "golge_kedi", x: 362, y: 382, star: 2, size: 96 },
    ];

    for (const h of trio) {
      drawArenaPad(this, h.x, h.y + 8, 92, 74, "A");
      const def = gameSession.getUnitDef(h.id);
      const sp = new UnitSprite(this, h.x, h.y, {
        unitDef: def,
        star: h.star,
        team: "A",
        showBars: false,
        showName: true,
        size: h.size,
      });
      sp.setDepth(Math.round(h.y / 10));
    }
  }

  private drawPlayButtons(): void {
    // Main Arena Run Button
    const arenaBtn = createCartoonButton(this, 240, 536, 360, 74, {
      fill: 0xcfe81d,
      bevel: 0x8da60b,
      highlight: 0xf7ff9e,
      radius: 20,
      onClick: () => {
        sfx.playBattleStart();
        gameSession.startNewRun("arena");
        this.scene.start("ShopScene");
      },
    });
    arenaBtn.add(
      this.add
        .text(0, -11, t("lobby.arena_btn"), {
          fontFamily: FONT_MAIN,
          fontSize: "26px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 5,
        })
        .setOrigin(0.5)
    );
    arenaBtn.add(
      this.add
        .text(0, 16, t("lobby.arena_sub"), {
          fontFamily: FONT_MAIN,
          fontSize: "12px",
          fontStyle: "bold",
          color: "#365314",
        })
        .setOrigin(0.5)
    );

    // Daily Challenge Button
    const dailyBtn = createCartoonButton(this, 240, 628, 360, 66, {
      fill: 0x9333ea,
      bevel: 0x581c87,
      highlight: 0xd8b4fe,
      radius: 18,
      onClick: () => {
        sfx.playBattleStart();
        gameSession.startNewRun("daily");
        this.scene.start("ShopScene");
      },
    });
    dailyBtn.add(
      this.add
        .text(0, -10, t("lobby.daily_btn"), {
          fontFamily: FONT_MAIN,
          fontSize: "20px",
          fontStyle: "bold",
          color: "#fde047",
          stroke: INK_HEX,
          strokeThickness: 4.5,
        })
        .setOrigin(0.5)
    );
    dailyBtn.add(
      this.add
        .text(0, 14, t("lobby.daily_sub", { best: gameSession.getTodayDailyBest() }), {
          fontFamily: FONT_MAIN,
          fontSize: "11px",
          fontStyle: "bold",
          color: "#f3e8ff",
        })
        .setOrigin(0.5)
    );
  }

  private drawBottomMetaBar(): void {
    const g = this.add.graphics();
    g.fillStyle(0x2a4569, 1);
    g.fillRect(0, 756, 480, 104);
    g.fillStyle(0x395b87, 1);
    g.fillRect(0, 756, 480, 7);
    g.lineStyle(3, INK, 1);
    g.lineBetween(0, 756, 480, 756);

    createCartoonButton(this, 130, 810, 200, 56, {
      fill: 0x3b82f6,
      bevel: 0x1d4ed8,
      highlight: 0x93c5fd,
      label: `${t("lobby.collection")} (12)`,
      fontSize: "16px",
      onClick: () => {
        sfx.playBuy();
        this.openCollectionModal();
      },
    });

    createCartoonButton(this, 350, 810, 200, 56, {
      fill: 0xf59e0b,
      bevel: 0xb45309,
      highlight: 0xfde68a,
      label: t("lobby.cosmetics"),
      fontSize: "16px",
      onClick: () => {
        sfx.playBuy();
        this.openCosmeticsModal();
      },
    });
  }

  private closeModal(): void {
    this.activeModal?.destroy();
    this.activeModal = undefined;
  }

  private openCollectionModal(): void {
    this.closeModal();
    const m = this.add.container(0, 0).setDepth(200);
    const dim = this.add.rectangle(240, 430, 480, 860, 0x000000, 0.58).setInteractive();
    dim.on("pointerdown", () => this.closeModal());
    m.add(dim);

    const panel = this.add.graphics();
    panel.fillStyle(0x2c476b, 1);
    panel.fillRoundedRect(24, 90, 432, 668, 22);
    panel.fillStyle(0xfff8e7, 1);
    panel.fillRoundedRect(36, 148, 408, 594, 16);
    panel.lineStyle(3.5, INK, 1);
    panel.strokeRoundedRect(24, 90, 432, 668, 22);
    panel.strokeRoundedRect(36, 148, 408, 594, 16);
    m.add(panel);

    m.add(
      this.add
        .text(240, 120, `${t("lobby.collection")} (${this.collectionPage + 1}/2)`, {
          fontFamily: FONT_MAIN,
          fontSize: "21px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 4,
        })
        .setOrigin(0.5)
    );

    // 6 units per page (2 cols x 3 rows)
    const slice = gameSession.config.units.slice(
      this.collectionPage * 6,
      this.collectionPage * 6 + 6
    );

    slice.forEach((u, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = col === 0 ? 140 : 340;
      const cy = 232 + row * 162;
      const pal = ROLE_COLORS[u.rol] ?? ROLE_COLORS.Tank!;

      const cg = this.add.graphics();
      cg.fillStyle(0xffffff, 1);
      cg.fillRoundedRect(cx - 90, cy - 72, 180, 146, 14);
      cg.lineStyle(2.5, pal.fill, 1);
      cg.strokeRoundedRect(cx - 90, cy - 72, 180, 146, 14);
      m.add(cg);

      const texKey = `unit_${u.id}`;
      if (this.textures.exists(texKey)) {
        m.add(this.add.image(cx - 48, cy - 20, texKey).setDisplaySize(66, 66));
      }

      m.add(
        this.add.text(cx - 8, cy - 54, t(u.adAnahtari), {
          fontFamily: FONT_MAIN,
          fontSize: "14px",
          fontStyle: "bold",
          color: "#2c1e16",
        })
      );
      m.add(
        this.add.text(cx - 8, cy - 34, `${t(`role.${u.rol}`)} • ${t(`league.${u.minLeague}`)}`, {
          fontFamily: FONT_MAIN,
          fontSize: "10px",
          fontStyle: "bold",
          color: pal.badge,
        })
      );
      m.add(
        this.add.text(cx - 8, cy - 16, `♥${u.can}  ⚔${u.hasar}`, {
          fontFamily: FONT_MAIN,
          fontSize: "12px",
          fontStyle: "bold",
          color: "#475569",
        })
      );
      m.add(
        this.add
          .text(cx, cy + 40, t(`unit.${u.id}.desc`), {
            fontFamily: FONT_MAIN,
            fontSize: "10px",
            color: "#473830",
            align: "center",
            wordWrap: { width: 164 },
          })
          .setOrigin(0.5)
      );
    });

    m.add(
      createCartoonButton(this, 118, 704, 114, 42, {
        fill: 0x3b82f6,
        bevel: 0x1d4ed8,
        highlight: 0x93c5fd,
        label: this.collectionPage === 0 ? "Sonraki →" : "← Önceki",
        fontSize: "14px",
        onClick: () => {
          this.collectionPage = this.collectionPage === 0 ? 1 : 0;
          this.openCollectionModal();
        },
      })
    );

    m.add(
      createCartoonButton(this, 344, 704, 130, 42, {
        fill: 0xef4444,
        bevel: 0xb91c1c,
        highlight: 0xfca5a5,
        label: "Kapat",
        fontSize: "15px",
        onClick: () => this.closeModal(),
      })
    );

    this.activeModal = m;
  }

  private openCosmeticsModal(): void {
    this.closeModal();
    const m = this.add.container(0, 0).setDepth(200);
    const dim = this.add.rectangle(240, 430, 480, 860, 0x000000, 0.58).setInteractive();
    dim.on("pointerdown", () => this.closeModal());
    m.add(dim);

    const panel = this.add.graphics();
    panel.fillStyle(0x2c476b, 1);
    panel.fillRoundedRect(46, 178, 388, 456, 22);
    panel.fillStyle(0xfff8e7, 1);
    panel.fillRoundedRect(58, 236, 364, 382, 16);
    panel.lineStyle(3.5, INK, 1);
    panel.strokeRoundedRect(46, 178, 388, 456, 22);
    panel.strokeRoundedRect(58, 236, 364, 382, 16);
    m.add(panel);

    m.add(
      this.add
        .text(240, 208, t("lobby.cosmetics"), {
          fontFamily: FONT_MAIN,
          fontSize: "22px",
          fontStyle: "bold",
          color: "#ffffff",
          stroke: INK_HEX,
          strokeThickness: 4,
        })
        .setOrigin(0.5)
    );

    ARENA_THEMES.forEach((theme, idx) => {
      const ry = 294 + idx * 94;
      const unlocked = gameSession.unlockedThemes.includes(theme.id);
      const equipped = gameSession.activeTheme === theme.id;

      const rowG = this.add.graphics();
      rowG.fillStyle(0xffffff, 1);
      rowG.fillRoundedRect(74, ry - 36, 332, 74, 14);
      rowG.lineStyle(2.5, equipped ? 0x22c55e : INK, 1);
      rowG.strokeRoundedRect(74, ry - 36, 332, 74, 14);
      // Color swatch preview
      rowG.fillStyle(theme.previewColor, 1);
      rowG.fillRoundedRect(86, ry - 24, 48, 48, 10);
      rowG.lineStyle(2, INK, 1);
      rowG.strokeRoundedRect(86, ry - 24, 48, 48, 10);
      m.add(rowG);

      m.add(
        this.add.text(148, ry - 12, t(theme.nameKey), {
          fontFamily: FONT_MAIN,
          fontSize: "16px",
          fontStyle: "bold",
          color: "#2c1e16",
        })
      );

      const btnLabel = equipped
        ? t("theme.equipped")
        : unlocked
          ? t("theme.equip")
          : t("theme.unlock", { cost: theme.costCoins });

      m.add(
        createCartoonButton(this, 344, ry, 108, 40, {
          fill: equipped ? 0x22c55e : unlocked ? 0x3b82f6 : 0xf59e0b,
          bevel: equipped ? 0x15803d : unlocked ? 0x1d4ed8 : 0xb45309,
          highlight: equipped ? 0x86efac : unlocked ? 0x93c5fd : 0xfde68a,
          label: btnLabel,
          fontSize: "12px",
          onClick: () => {
            const res = gameSession.unlockOrEquipTheme(theme.id as ArenaThemeId);
            if (res === "insufficient_coins") {
              this.showToast(t("theme.no_coins"), "#fca5a5");
            } else {
              sfx.playMerge(3);
              this.scene.restart();
            }
          },
        })
      );
    });

    m.add(
      createCartoonButton(this, 240, 576, 160, 44, {
        fill: 0xef4444,
        bevel: 0xb91c1c,
        highlight: 0xfca5a5,
        label: "Kapat",
        fontSize: "16px",
        onClick: () => this.closeModal(),
      })
    );

    this.activeModal = m;
  }

  private showToast(msg: string, color = "#fef08a"): void {
    if (this.toastText) this.toastText.destroy();
    this.toastText = this.add
      .text(240, 466, msg, {
        fontFamily: FONT_MAIN,
        fontSize: "15px",
        fontStyle: "bold",
        color,
        stroke: INK_HEX,
        strokeThickness: 4,
        backgroundColor: "#2c1e16dd",
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(260);

    this.time.delayedCall(1800, () => this.toastText?.destroy());
  }
}
