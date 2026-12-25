import {
  getHeroUnlockTrophies,
  getMastery,
  MASTERY_WINS,
  mulBp,
  type StarLevel,
  type UnitDef,
} from "@piko-arena/core";
import { getLocale, t } from "../i18n/index.js";
import { gameSession } from "../state/gameSession.js";
import { esc, unitAssetUrl } from "./domUtil.js";
import { getRoleMeta, ICONS } from "./icons.js";

/** Abilities that grow with the stars of a hero, like in the battle simulation. */
const GROWING_EFFECTS = ["hasar", "kalkan", "iyilestir", "zehir"];

const number = (value: number) => value.toLocaleString(getLocale(), { maximumFractionDigits: 1 });

/** Takes its numbers from the balance, so a new balance also changes what players read. */
function abilityText({ id, yetenek }: UnitDef): string {
  const { tetik, tetikParam, deger, sureTick } = yetenek;
  const { ticksPerSecond } = gameSession.config.battle;
  return t(`unit.${id}.desc`, {
    n: tetikParam,
    value: deger,
    percent: number((tetik === "can_esik_alti" ? tetikParam : deger) / 100),
    seconds: number((tetik === "her_n_tick" ? tetikParam : sureTick) / ticksPerSecond),
  });
}

/**
 * What the hero is worth with one, two and three stars, and how many cards that takes.
 * In a match `current` marks the stars the hero has right now.
 */
function renderStarTable({ can, hasar, yetenek }: UnitDef, current?: StarLevel): string {
  const { starMultBp, copiesFor2Star, copiesFor3Star } = gameSession.config.merge;
  const grown = (value: number) => starMultBp.map((bp) => mulBp(value, bp));
  const rows: [string, number[]][] = [
    [esc(t("heroes.cards")), [1, copiesFor2Star, copiesFor2Star * copiesFor3Star]],
    [`${ICONS.heartMini} ${esc(t("heroes.hp"))}`, grown(can)],
    [`${ICONS.swordMini} ${esc(t("heroes.atk"))}`, grown(hasar)],
  ];
  if (GROWING_EFFECTS.includes(yetenek.etki)) {
    rows.push([`${ICONS.sparkle} ${esc(t(`heroes.effect_${yetenek.etki}`))}`, grown(yetenek.deger)]);
  }
  const cells = (values: (number | string)[]) =>
    values.map((v, i) => `<th${i + 1 === current ? ' class="now"' : ""}>${v}</th>`).join("");
  return `
    <table class="star-table">
      <tr><td></td>${cells([1, 2, 3].map((n) => `<span role="img" aria-label="${n}">${ICONS.star.repeat(n)}</span>`))}</tr>
      ${rows.map(([label, values]) => `<tr><td>${label}</td>${cells(values)}</tr>`).join("")}
    </table>`;
}

function renderMastery(wins: number): string {
  const { next } = getMastery(wins);
  return `
    <section>
      <h3>${esc(t("mastery.title"))}</h3>
      <p>${esc(next ? t("mastery.hint", { n: next - wins }) : t("mastery.done"))}</p>
      <div class="mastery-steps">
        ${MASTERY_WINS.map((need, i) => `<span class="mastery-frame ${wins >= need ? "won" : ""}" data-tier="${i + 1}">${need}</span>`).join("")}
      </div>
    </section>`;
}

export function renderHeroHead(unit: UnitDef): string {
  const role = getRoleMeta(unit.rol);
  const { battle, run } = gameSession.config;
  const facts = [
    esc(t(`role.${unit.rol}`)),
    `${ICONS.coin} ${unit.maliyet}`,
    esc(t("heroes.hits", { n: number(battle.ticksPerSecond / unit.saldiriAraligiTick) })),
    esc(t(unit.menzil <= 1 ? "heroes.range_melee" : "heroes.range_ranged")),
  ];
  if (!gameSession.isUnitUnlocked(unit.id)) {
    const n = getHeroUnlockTrophies(unit.id, run.leagues);
    facts.push(`${ICONS.trophy} ${esc(t("heroes.unlock_at", { n }))}`);
  }
  return `
    <div class="hero-sheet-head" style="--role:${role.color};--shade:${role.dark}">
      <img src="${unitAssetUrl(unit.id)}" alt="" />
      <div>
        <h2>${esc(t(unit.adAnahtari))}</h2>
        ${facts.map((fact) => `<span>${fact}</span>`).join("")}
      </div>
    </div>`;
}

export function renderHeroBody(unit: UnitDef, current?: StarLevel): string {
  return `
    <div class="hero-sheet">
      <section class="ability">
        <h3>${ICONS.sparkle} ${esc(t("heroes.ability"))}</h3>
        <p>${esc(abilityText(unit))}</p>
      </section>
      ${renderStarTable(unit, current)}
      ${gameSession.isUnitUnlocked(unit.id) ? renderMastery(gameSession.progress.mastery[unit.id] ?? 0) : ""}
    </div>`;
}
