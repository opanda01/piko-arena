import type { BattleResult, SlotUnit } from "@piko-arena/core";
import { t } from "../i18n/index.js";
import { esc, unitAssetUrl } from "./domUtil.js";
import { ICONS } from "./icons.js";

/** What each of the player's heroes did in a battle, best first. Mini golems count for their golem. */
export function renderBattleReport(
  team: readonly (SlotUnit | null)[],
  { summary }: BattleResult
): string {
  const heroes = team.flatMap((unit, slot) =>
    unit ? [{ ...unit, actor: `A_${slot}_${unit.unitId}`, damage: 0, healing: 0 }] : []
  );
  for (const [actor, damage] of Object.entries(summary.damageDealtByActor)) {
    const hero =
      heroes.find((h) => h.actor === actor) ??
      heroes.find((h) => actor.startsWith("A_s") && actor.endsWith(`_${h.unitId}`));
    if (!hero) continue;
    hero.damage += damage;
    hero.healing += summary.healingDoneByActor[actor] ?? 0;
  }
  heroes.sort((a, b) => b.damage + b.healing - a.damage - a.healing);
  const most = Math.max(1, ...heroes.map((h) => h.damage + h.healing));

  const rows = heroes.map(
    ({ unitId, damage, healing }, i) => `
      <div class="report-row" style="--i:${i}">
        <img src="${unitAssetUrl(unitId)}" alt="${esc(t(`unit.${unitId}.name`))}" />
        <span class="report-bar">
          <i style="width:${(damage / most) * 100}%"></i>
          <i class="healing" style="width:${(healing / most) * 100}%"></i>
        </span>
        <span class="report-sum">
          ${healing > 0 ? `<b class="healing">+${healing}</b>` : ""}
          <b>${ICONS.swordMini}${damage}</b>
        </span>
      </div>`
  );
  return `<div class="battle-report">${rows.join("")}</div>`;
}
