import type { StarLevel, ZoneRef } from "@piko-arena/core";
import { t } from "../i18n/index.js";
import { ICONS } from "./icons.js";
import { esc, unitAssetUrl } from "./domUtil.js";

/** Where a player slot sits on the screen, in viewport pixels. */
export interface SlotSpot {
  x: number;
  y: number;
  /** Screen pixels per world unit, so sizes follow the camera zoom. */
  unit: number;
}

export interface CarriedHero {
  unitId: string;
  star: StarLevel;
}

export type DropTarget = { kind: "slot"; ref: ZoneRef } | { kind: "sell" };

export interface UnitDragHost {
  /** Dragging is only possible while the player is setting up the team. */
  canDrag(): boolean;
  heroAt(ref: ZoneRef): CarriedHero | null;
  slotSpot(slot: number): SlotSpot;
  sellValue(hero: CarriedHero): number;
  onPick(from: ZoneRef): void;
  /** The board slot under the finger changed; null when the finger left the board. */
  onAim(slot: number | null): void;
  /** Always follows onPick, before a possible onDrop, so the scene can show the hero again. */
  onRelease(from: ZoneRef): void;
  onDrop(from: ZoneRef, target: DropTarget): void;
  onSlotTap(slot: number): void;
}

/** Finger travel that turns a tap into a drag. */
const DRAG_START_PX = 8;
/** A board slot catches the hero within this many world units around its pad. */
const SLOT_REACH = 92;
/** The part of a slot that reacts to a tap: the hero's body and the pad below it. */
const TAP_HALF_WIDTH = 46;
const TAP_TOP = -52;
const TAP_BOTTOM = 46;
/** Hero size on the battlefield in world units, see UnitSprite. */
const HERO_SIZE = 100;
/** Feet of the hero below the slot centre in world units. */
const FEET_OFFSET = 34;

interface Press {
  pointerId: number;
  startX: number;
  startY: number;
  from: ZoneRef | null;
  tapSlot: number | null;
}

interface Carry {
  from: ZoneRef;
  hero: CarriedHero;
  ghost: HTMLElement;
  caption: HTMLElement;
  body: HTMLElement;
  zones: { target: DropTarget; el: HTMLElement; rect: DOMRect }[];
  aim: string;
  lastX: number;
  uprightTimer: number;
}

/**
 * Carries heroes between the board, the bench and the sell area with one finger.
 *
 * The board is drawn by Phaser and the bench by the DOM, so the drag lives above both: it listens on
 * the shared parent, draws the carried hero itself and only reports where the hero was let go.
 */
export class UnitDrag {
  private readonly layer = document.createElement("div");
  private press: Press | null = null;
  private carry: Carry | null = null;
  private returning: { done: () => void } | null = null;

  constructor(
    private readonly shell: HTMLElement,
    private readonly arenaLayer: HTMLElement,
    private readonly matchLayer: HTMLElement,
    private readonly host: UnitDragHost
  ) {
    this.layer.className = "drag-layer";
    this.layer.setAttribute("aria-hidden", "true");
    shell.append(this.layer);

    shell.addEventListener("pointerdown", (ev) => this.onDown(ev));
    window.addEventListener("pointermove", (ev) => this.onMove(ev), { passive: true });
    window.addEventListener("pointerup", (ev) => this.onUp(ev));
    window.addEventListener("pointercancel", (ev) => {
      if (ev.pointerId === this.press?.pointerId) this.cancel();
    });
    window.addEventListener("blur", () => this.cancel());
    // The browser would otherwise start its own picture drag on a long press
    shell.addEventListener("dragstart", (ev) => ev.preventDefault());
  }

  /** Puts a carried hero straight back, for example when the screen is redrawn underneath it. */
  public cancel(): void {
    this.press = null;
    this.returning?.done();
    const carry = this.carry;
    if (!carry) return;
    this.carry = null;
    this.clear();
    this.host.onRelease(carry.from);
  }

  private onDown(ev: PointerEvent): void {
    if (this.press || !ev.isPrimary || ev.button !== 0 || !this.host.canDrag()) return;
    this.returning?.done();

    const target = ev.target as HTMLElement;
    const benchSlot = target.closest<HTMLElement>("[data-bench]");
    let from: ZoneRef | null = null;
    let tapSlot: number | null = null;
    if (benchSlot && this.matchLayer.contains(benchSlot)) {
      from = { zone: "bench", index: Number(benchSlot.dataset.bench) };
    } else if (this.arenaLayer.contains(target)) {
      tapSlot = this.slotUnder(ev.clientX, ev.clientY);
      if (tapSlot === null) return;
      from = { zone: "board", index: tapSlot };
    } else {
      return;
    }

    this.press = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      from: this.host.heroAt(from) ? from : null,
      tapSlot,
    };
  }

  private onMove(ev: PointerEvent): void {
    const press = this.press;
    if (!press || ev.pointerId !== press.pointerId) return;
    if (!this.carry) {
      const travel = Math.hypot(ev.clientX - press.startX, ev.clientY - press.startY);
      if (!press.from || travel < DRAG_START_PX) return;
      this.pick(press.from);
    }
    this.follow(ev.clientX, ev.clientY);
  }

  private onUp(ev: PointerEvent): void {
    const press = this.press;
    if (!press || ev.pointerId !== press.pointerId) return;
    this.press = null;

    const carry = this.carry;
    if (!carry) {
      const travel = Math.hypot(ev.clientX - press.startX, ev.clientY - press.startY);
      if (press.tapSlot !== null && travel < DRAG_START_PX) this.host.onSlotTap(press.tapSlot);
      return;
    }

    swallowNextClick();
    this.carry = null;
    const zone = this.zoneUnder(carry, ev.clientX, ev.clientY);
    if (zone && !isSameSlot(zone, carry.from)) {
      this.clear();
      this.host.onRelease(carry.from);
      this.host.onDrop(carry.from, zone);
      return;
    }
    this.flyBack(carry);
  }

  private pick(from: ZoneRef): void {
    const hero = this.host.heroAt(from);
    if (!hero) return;
    this.host.onPick(from);

    const shellRect = this.shell.getBoundingClientRect();
    const drawer = this.matchLayer.querySelector(".shop-drawer")!.getBoundingClientRect();
    const box = (left: number, top: number, width: number, height: number) =>
      `left:${left - shellRect.left}px;top:${top - shellRect.top}px;width:${width}px;height:${height}px;`;

    const boardZones = [0, 1, 2, 3]
      .map((slot) => {
        const spot = this.host.slotSpot(slot);
        const taken = from.zone !== "board" || from.index !== slot ? this.host.heroAt({ zone: "board", index: slot }) : null;
        const w = 96 * spot.unit;
        return `
          <div class="drop-pad ${taken ? "taken" : ""}" data-drop="board:${slot}"
            style="${box(spot.x - w / 2, spot.y + FEET_OFFSET * spot.unit, w, 0)}">
            ${taken ? `<span class="drop-swap">${ICONS.swap}</span>` : ""}
          </div>
        `;
      })
      .join("");

    const benchZones = [0, 1]
      .map((slot) => {
        const isSource = from.zone === "bench" && from.index === slot;
        const taken = isSource ? null : this.host.heroAt({ zone: "bench", index: slot });
        return `
          <div class="drop-bench ${taken ? "taken" : ""}" data-drop="bench:${slot}">
            ${taken ? `<img src="${unitAssetUrl(taken.unitId)}" alt="" />` : ""}
            <span>${taken ? ICONS.swap : ICONS.bench} ${esc(t(taken ? "drag.swap" : isSource ? "drag.back" : "drag.bench"))}</span>
          </div>
        `;
      })
      .join("");

    const value = this.host.sellValue(hero);
    this.layer.innerHTML = `
      ${boardZones}
      <div class="drop-panel" style="${box(drawer.left, drawer.top, drawer.width, drawer.height)}">
        <div class="drop-bench-row">${benchZones}</div>
        <div class="drop-sell" data-drop="sell">
          ${ICONS.trash}<span>${esc(t("drag.sell"))}</span>
          <span class="drop-sell-value">+${value} ${ICONS.coin}</span>
        </div>
      </div>
      <div class="drag-ghost">
        <span class="drag-caption"></span>
        <div class="drag-ghost-body">
          ${hero.star >= 2 ? `<span class="drag-stars">${"★".repeat(hero.star)}</span>` : ""}
          <img src="${unitAssetUrl(hero.unitId)}" alt="" />
        </div>
      </div>
    `;
    const size = HERO_SIZE * this.host.slotSpot(0).unit;
    const ghost = this.layer.querySelector<HTMLElement>(".drag-ghost")!;
    ghost.style.setProperty("--size", `${Math.round(size)}px`);

    this.carry = {
      from,
      hero,
      ghost,
      caption: this.layer.querySelector<HTMLElement>(".drag-caption")!,
      body: this.layer.querySelector<HTMLElement>(".drag-ghost-body")!,
      zones: [...this.layer.querySelectorAll<HTMLElement>("[data-drop]")].map((el) => ({
        target: readTarget(el.dataset.drop!),
        el,
        rect: el.getBoundingClientRect(),
      })),
      aim: "",
      lastX: Number.NaN,
      uprightTimer: 0,
    };
    this.layer.classList.add("active");
    this.matchLayer.dataset.carrying = "true";
  }

  private follow(x: number, y: number): void {
    const carry = this.carry;
    if (!carry) return;
    const shellRect = this.shell.getBoundingClientRect();
    carry.ghost.style.transform = `translate3d(${x - shellRect.left}px, ${y - shellRect.top}px, 0)`;

    // The hero leans into the movement and straightens up again when the finger rests
    const dx = Number.isNaN(carry.lastX) ? 0 : x - carry.lastX;
    carry.lastX = x;
    carry.body.style.setProperty("--lean", `${Math.max(-14, Math.min(14, dx * 1.6))}deg`);
    window.clearTimeout(carry.uprightTimer);
    carry.uprightTimer = window.setTimeout(() => carry.body.style.setProperty("--lean", "0deg"), 90);

    const zone = this.zoneUnder(carry, x, y);
    const key = zone ? (zone.kind === "sell" ? "sell" : `${zone.ref.zone}:${zone.ref.index}`) : "";
    if (key === carry.aim) return;
    carry.aim = key;
    for (const z of carry.zones) z.el.classList.toggle("aimed", z.el.dataset.drop === key);
    carry.caption.innerHTML = this.captionFor(carry, zone);
    carry.caption.dataset.kind = zone?.kind ?? "";
    this.host.onAim(zone?.kind === "slot" && zone.ref.zone === "board" ? zone.ref.index : null);
  }

  private captionFor(carry: Carry, zone: DropTarget | null): string {
    if (!zone || isSameSlot(zone, carry.from)) return "";
    if (zone.kind === "sell") {
      return `${esc(t("drag.sell"))} +${this.host.sellValue(carry.hero)} ${ICONS.coin}`;
    }
    if (this.host.heroAt(zone.ref)) return `${ICONS.swap} ${esc(t("drag.swap"))}`;
    return esc(t(zone.ref.zone === "bench" ? "drag.bench" : zone.ref.index < 2 ? "drag.front" : "drag.back_row"));
  }

  private zoneUnder(carry: Carry, x: number, y: number): DropTarget | null {
    for (const { target, rect } of carry.zones) {
      if (target.kind === "slot" && target.ref.zone === "board") continue;
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return target;
    }
    let best: { slot: number; distance: number } | null = null;
    for (let slot = 0; slot < 4; slot++) {
      const spot = this.host.slotSpot(slot);
      const distance = Math.hypot(x - spot.x, y - spot.y) / spot.unit;
      if (distance < (best?.distance ?? SLOT_REACH)) best = { slot, distance };
    }
    return best ? { kind: "slot", ref: { zone: "board", index: best.slot } } : null;
  }

  private slotUnder(x: number, y: number): number | null {
    for (let slot = 0; slot < 4; slot++) {
      const spot = this.host.slotSpot(slot);
      const dx = (x - spot.x) / spot.unit;
      const dy = (y - spot.y) / spot.unit;
      if (Math.abs(dx) <= TAP_HALF_WIDTH && dy >= TAP_TOP && dy <= TAP_BOTTOM) return slot;
    }
    return null;
  }

  private flyBack(carry: Carry): void {
    const shellRect = this.shell.getBoundingClientRect();
    const { x, y } = this.homeOf(carry.from);
    this.layer.classList.remove("active");
    delete this.matchLayer.dataset.carrying;
    this.host.onAim(null);
    carry.caption.innerHTML = "";
    carry.body.style.setProperty("--lean", "0deg");
    carry.ghost.style.transition = "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)";
    carry.ghost.style.transform = `translate3d(${x - shellRect.left}px, ${y - shellRect.top}px, 0)`;

    const timer = window.setTimeout(() => this.returning?.done(), 180);
    this.returning = {
      done: () => {
        window.clearTimeout(timer);
        this.returning = null;
        this.clear();
        this.host.onRelease(carry.from);
      },
    };
  }

  private homeOf(ref: ZoneRef): { x: number; y: number } {
    if (ref.zone === "board") {
      const spot = this.host.slotSpot(ref.index);
      return { x: spot.x, y: spot.y + FEET_OFFSET * spot.unit };
    }
    const rect = this.matchLayer.querySelector(`[data-bench="${ref.index}"]`)!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.bottom };
  }

  private clear(): void {
    delete this.matchLayer.dataset.carrying;
    this.layer.classList.remove("active");
    this.layer.innerHTML = "";
  }
}

function readTarget(value: string): DropTarget {
  if (value === "sell") return { kind: "sell" };
  const [zone, index] = value.split(":");
  return { kind: "slot", ref: { zone: zone as ZoneRef["zone"], index: Number(index) } };
}

function isSameSlot(target: DropTarget, ref: ZoneRef): boolean {
  return target.kind === "slot" && target.ref.zone === ref.zone && target.ref.index === ref.index;
}

/** A drag that ends on the button it began on would otherwise also count as a tap on it. */
function swallowNextClick(): void {
  const stop = (ev: Event) => {
    ev.stopPropagation();
    ev.preventDefault();
  };
  window.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
}
