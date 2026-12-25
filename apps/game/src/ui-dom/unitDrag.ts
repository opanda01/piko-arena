import type { StarLevel, TeamSide, ZoneRef } from "@piko-arena/core";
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
  /** Gold it takes to buy, for a hero that is still in the shop. */
  cost?: number;
}

/** What the finger is on: a slot of the team, filled or empty, or a card in the shop. */
export type DragSource = { kind: "slot"; ref: ZoneRef } | { kind: "offer"; index: number };
export type DropTarget = { kind: "slot"; ref: ZoneRef } | { kind: "sell" };
/** Heroes of the rival can be looked at, but not carried. */
export type PressSource = DragSource | { kind: "rival"; index: number };

export interface UnitDragHost {
  /** Dragging is only possible while the player is setting up the team. */
  canDrag(): boolean;
  heroAt(ref: ZoneRef): CarriedHero | null;
  /** Null when the card is sold or too expensive. */
  offerAt(index: number): CarriedHero | null;
  slotSpot(slot: number, side?: TeamSide): SlotSpot;
  sellValue(hero: CarriedHero): number;
  onPick(source: DragSource): void;
  /** The board slot under the finger changed; null when the finger left the board. */
  onAim(slot: number | null): void;
  /** Always follows onPick, before a possible onDrop, so the scene can show the hero again. */
  onRelease(source: DragSource): void;
  onDrop(source: DragSource, target: DropTarget): void;
  /** A tap that the browser does not report as a click, on the board or with an unsteady finger. */
  onTap(source: PressSource): void;
  /** The finger rests on a hero or card. Returns false when there is nothing to show about it. */
  onHold(source: PressSource): boolean;
}

/** Finger travel that turns a tap into a drag. */
const DRAG_START_PX = 8;
/** A finger that rests this long wants to look, not to buy. */
const HOLD_MS = 480;
/** A bench slot or card must be left by this much before letting go counts as a drop. */
const HOME_MARGIN_PX = 10;
/** Where the hero stands on a shop card, below the top edge. */
const CARD_FEET_PX = 100;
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
  source: PressSource;
  /** The bench slot or card that was touched; the board has none. */
  home: DOMRect | null;
  /** The press has got its answer, so the rest of it means nothing. */
  answered?: boolean;
}

interface Carry {
  source: DragSource;
  home: DOMRect | null;
  hero: CarriedHero;
  /** True once the hero has left its bench slot or card; only then do the drop areas open. */
  armed: boolean;
  ghost: HTMLElement;
  caption: HTMLElement;
  body: HTMLElement;
  zones: { target: DropTarget; el: HTMLElement; rect: DOMRect }[];
  aim: string;
  lastX: number;
  uprightTimer: number;
}

/**
 * Carries heroes between the shop, the board, the bench and the sell area with one finger.
 *
 * The board is drawn by Phaser and everything else by the DOM, so the drag lives above both: it
 * listens on the shared parent, draws the carried hero itself and only reports where it was let go.
 */
export class UnitDrag {
  private readonly layer = document.createElement("div");
  private press: Press | null = null;
  private holdTimer = 0;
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
    // The browser would otherwise start its own picture drag or open its menu on a long press
    shell.addEventListener("dragstart", (ev) => ev.preventDefault());
    for (const layer of [arenaLayer, matchLayer]) {
      layer.addEventListener("contextmenu", (ev) => ev.preventDefault());
    }
  }

  /** Puts a carried hero straight back, for example when the screen is redrawn underneath it. */
  public cancel(): void {
    window.clearTimeout(this.holdTimer);
    this.press = null;
    this.returning?.done();
    if (this.carry) this.letGo(this.carry);
  }

  private onDown(ev: PointerEvent): void {
    if (!ev.isPrimary || ev.button !== 0 || !this.host.canDrag()) return;
    this.cancel();

    const target = ev.target as HTMLElement;
    const element = target.closest<HTMLElement>("[data-bench], [data-buy]");
    let source: PressSource;
    if (element?.dataset.buy) {
      source = { kind: "offer", index: Number(element.dataset.buy) };
    } else if (element) {
      source = { kind: "slot", ref: { zone: "bench", index: Number(element.dataset.bench) } };
    } else if (this.arenaLayer.contains(target)) {
      const slot = this.slotUnder(ev.clientX, ev.clientY, "A");
      const rival = this.slotUnder(ev.clientX, ev.clientY, "B");
      if (slot !== null) source = { kind: "slot", ref: { zone: "board", index: slot } };
      else if (rival !== null) source = { kind: "rival", index: rival };
      else return;
    } else {
      return;
    }

    const press: Press = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      source,
      home: element?.getBoundingClientRect() ?? null,
    };
    this.press = press;
    this.holdTimer = window.setTimeout(() => {
      press.answered = this.host.onHold(source);
    }, HOLD_MS);
  }

  private onMove(ev: PointerEvent): void {
    const press = this.press;
    if (!press || ev.pointerId !== press.pointerId || press.answered) return;
    if (!this.carry) {
      if (this.travel(press, ev) < DRAG_START_PX) return;
      window.clearTimeout(this.holdTimer);
      const { source } = press;
      if (source.kind === "rival") return;
      const hero = source.kind === "slot" ? this.host.heroAt(source.ref) : this.host.offerAt(source.index);
      if (!hero) {
        // Trying to drag a card without the gold for it gets the same answer as tapping it
        press.answered = source.kind === "offer";
        if (press.answered) this.host.onTap(source);
        return;
      }
      this.pick(source, hero, press.home);
    }
    this.follow(ev.clientX, ev.clientY);
  }

  private onUp(ev: PointerEvent): void {
    const press = this.press;
    if (!press || ev.pointerId !== press.pointerId) return;
    window.clearTimeout(this.holdTimer);
    this.press = null;
    if (press.answered) {
      swallowNextClick();
      return;
    }

    const { carry } = this;
    if (!carry) {
      // Bench slots and cards are buttons and get their click from the browser
      if (!press.home && this.travel(press, ev) < DRAG_START_PX) this.host.onTap(press.source);
      return;
    }

    swallowNextClick();
    if (!carry.armed) {
      this.letGo(carry);
      this.host.onTap(carry.source);
      return;
    }
    const target = this.targetUnder(carry, ev.clientX, ev.clientY);
    if (target && !isHome(target, carry.source)) {
      this.letGo(carry);
      this.host.onDrop(carry.source, target);
      return;
    }
    this.flyBack(carry);
  }

  private travel(press: Press, ev: PointerEvent): number {
    return Math.hypot(ev.clientX - press.startX, ev.clientY - press.startY);
  }

  private pick(source: DragSource, hero: CarriedHero, home: DOMRect | null): void {
    this.host.onPick(source);

    const shellRect = this.shell.getBoundingClientRect();
    const drawer = this.matchLayer.querySelector(".shop-drawer")!.getBoundingClientRect();
    const place = (left: number, top: number, width: number) =>
      `left:${left - shellRect.left}px;top:${top - shellRect.top}px;width:${width}px;`;

    const boardZones = [0, 1, 2, 3]
      .map((index) => {
        const spot = this.host.slotSpot(index);
        const taken = this.otherHeroAt(source, { zone: "board", index });
        const width = 96 * spot.unit;
        return `
          <div class="drop-pad" data-drop="board:${index}"
            style="${place(spot.x - width / 2, spot.y + FEET_OFFSET * spot.unit, width)}">
            ${taken ? `<span class="drop-swap">${ICONS.swap}</span>` : ""}
          </div>
        `;
      })
      .join("");

    const benchZones = [0, 1]
      .map((index) => {
        const ref: ZoneRef = { zone: "bench", index };
        const taken = this.otherHeroAt(source, ref);
        const label = isHome({ kind: "slot", ref }, source)
          ? "drag.back"
          : taken
            ? "drag.swap"
            : "drag.bench";
        return `
          <div class="drop-bench" data-drop="bench:${index}">
            ${taken ? `<img src="${unitAssetUrl(taken.unitId)}" alt="" />` : ""}
            <span>${taken ? ICONS.swap : ICONS.bench} ${esc(t(label))}</span>
          </div>
        `;
      })
      .join("");

    this.layer.innerHTML = `
      ${boardZones}
      <div class="drop-panel" style="${place(drawer.left, drawer.top, drawer.width)}height:${drawer.height}px;">
        <div class="drop-bench-row">${benchZones}</div>
        ${
          source.kind === "slot"
            ? `<div class="drop-sell" data-drop="sell">
                 ${ICONS.trash}<span>${esc(t("drag.sell"))}</span>
                 <span class="drop-sell-value">+${this.host.sellValue(hero)} ${ICONS.coin}</span>
               </div>`
            : `<div class="drop-cancel">${esc(t("drag.back"))}</div>`
        }
      </div>
      <div class="drag-ghost" style="--size:${Math.round(HERO_SIZE * this.host.slotSpot(0).unit)}px;">
        <span class="drag-caption"></span>
        <div class="drag-ghost-body">
          ${hero.star >= 2 ? `<span class="drag-stars">${"★".repeat(hero.star)}</span>` : ""}
          <img src="${unitAssetUrl(hero.unitId)}" alt="" />
        </div>
      </div>
    `;

    this.carry = {
      source,
      home,
      hero,
      armed: false,
      ghost: this.layer.querySelector<HTMLElement>(".drag-ghost")!,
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
  }

  private follow(x: number, y: number): void {
    const { carry } = this;
    if (!carry) return;
    this.moveGhost(carry, x, y);

    // The hero leans into the movement and straightens up again when the finger rests
    const dx = Number.isNaN(carry.lastX) ? 0 : x - carry.lastX;
    carry.lastX = x;
    carry.body.style.setProperty("--lean", `${Math.max(-14, Math.min(14, dx * 1.6))}deg`);
    window.clearTimeout(carry.uprightTimer);
    carry.uprightTimer = window.setTimeout(() => carry.body.style.setProperty("--lean", "0deg"), 90);

    if (!carry.armed) {
      if (carry.home && isInside(carry.home, x, y, HOME_MARGIN_PX)) return;
      carry.armed = true;
      this.layer.classList.add("active");
      this.matchLayer.dataset.carrying = "true";
    }

    const target = this.targetUnder(carry, x, y);
    const key = target ? (target.kind === "sell" ? "sell" : `${target.ref.zone}:${target.ref.index}`) : "";
    if (key === carry.aim) return;
    carry.aim = key;
    for (const { el } of carry.zones) el.classList.toggle("aimed", el.dataset.drop === key);
    carry.caption.innerHTML = this.captionFor(carry, target);
    carry.caption.dataset.kind = target?.kind ?? "";
    this.host.onAim(target?.kind === "slot" && target.ref.zone === "board" ? target.ref.index : null);
  }

  private captionFor({ source, hero }: Carry, target: DropTarget | null): string {
    if (!target || isHome(target, source)) return "";
    if (target.kind === "sell") {
      return `${esc(t("drag.sell"))} +${this.host.sellValue(hero)} ${ICONS.coin}`;
    }
    const { ref } = target;
    const price = hero.cost ? ` <span class="drag-price">${hero.cost} ${ICONS.coin}</span>` : "";
    if (this.host.heroAt(ref)) return `${ICONS.swap} ${esc(t("drag.swap"))}${price}`;
    const place = ref.zone === "bench" ? "drag.bench" : ref.index < 2 ? "drag.front" : "drag.back_row";
    return `${esc(t(place))}${price}`;
  }

  private targetUnder(carry: Carry, x: number, y: number): DropTarget | null {
    for (const { target, rect } of carry.zones) {
      const onBoard = target.kind === "slot" && target.ref.zone === "board";
      if (!onBoard && isInside(rect, x, y)) return target;
    }
    let best: { index: number; distance: number } | null = null;
    for (let index = 0; index < 4; index++) {
      const spot = this.host.slotSpot(index);
      const distance = Math.hypot(x - spot.x, y - spot.y) / spot.unit;
      if (distance < (best?.distance ?? SLOT_REACH)) best = { index, distance };
    }
    return best ? { kind: "slot", ref: { zone: "board", index: best.index } } : null;
  }

  private slotUnder(x: number, y: number, side: TeamSide): number | null {
    for (let slot = 0; slot < 4; slot++) {
      const spot = this.host.slotSpot(slot, side);
      const dx = (x - spot.x) / spot.unit;
      const dy = (y - spot.y) / spot.unit;
      if (Math.abs(dx) <= TAP_HALF_WIDTH && dy >= TAP_TOP && dy <= TAP_BOTTOM) return slot;
    }
    return null;
  }

  private otherHeroAt(source: DragSource, ref: ZoneRef): CarriedHero | null {
    return isHome({ kind: "slot", ref }, source) ? null : this.host.heroAt(ref);
  }

  private moveGhost(carry: Carry, x: number, y: number): void {
    const { left, top } = this.shell.getBoundingClientRect();
    carry.ghost.style.transform = `translate3d(${x - left}px, ${y - top}px, 0)`;
  }

  private letGo(carry: Carry): void {
    this.carry = null;
    delete this.matchLayer.dataset.carrying;
    this.layer.classList.remove("active");
    this.layer.innerHTML = "";
    this.host.onRelease(carry.source);
  }

  private flyBack(carry: Carry): void {
    this.carry = null;
    this.layer.classList.remove("active");
    this.host.onAim(null);
    carry.caption.innerHTML = "";
    carry.body.style.setProperty("--lean", "0deg");
    carry.ghost.style.transition = "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)";
    if (carry.home) {
      const { left, top, width, height } = carry.home;
      this.moveGhost(carry, left + width / 2, top + Math.min(height, CARD_FEET_PX));
    } else if (carry.source.kind === "slot") {
      const spot = this.host.slotSpot(carry.source.ref.index);
      this.moveGhost(carry, spot.x, spot.y + FEET_OFFSET * spot.unit);
    }

    const timer = window.setTimeout(() => this.returning?.done(), 180);
    this.returning = {
      done: () => {
        window.clearTimeout(timer);
        this.returning = null;
        this.letGo(carry);
      },
    };
  }
}

function readTarget(value: string): DropTarget {
  if (value === "sell") return { kind: "sell" };
  const [zone, index] = value.split(":");
  return { kind: "slot", ref: { zone: zone as ZoneRef["zone"], index: Number(index) } };
}

function isHome(target: DropTarget, source: DragSource): boolean {
  return (
    target.kind === "slot" &&
    source.kind === "slot" &&
    target.ref.zone === source.ref.zone &&
    target.ref.index === source.ref.index
  );
}

function isInside(rect: DOMRect, x: number, y: number, margin = 0): boolean {
  return (
    x >= rect.left - margin &&
    x <= rect.right + margin &&
    y >= rect.top - margin &&
    y <= rect.bottom + margin
  );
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
