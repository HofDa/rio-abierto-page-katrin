export type Direction = 1 | -1;
/** The next card, and what happens once it is on its way. */
export interface Step { card: HTMLElement; arrive: () => void }
type Next = (direction: Direction) => Step | undefined;

/** Neighbouring cards lie this far apart on the arc that carries them. */
const ARC = 46;
const GLIDE_MS = 560;

/** Cards on the round label. A hand or an arrow brings the next one in along an arc. */
export class Cards {
  private disc: HTMLElement;
  private next: Next;
  private current?: HTMLElement;
  private hand?: {
    id: number; x: number; y: number; at: number; time: number; speed: number;
    direction?: Direction; step?: Step;
  };
  private swiped = false;

  constructor(disc: HTMLElement, next: Next) {
    this.disc = disc;
    this.next = next;
    new ResizeObserver(() => this.current && this.fit(this.current)).observe(disc);
    document.fonts.addEventListener('loadingdone', () => this.current && this.fit(this.current));
    disc.addEventListener('pointerdown', (ev) => {
      this.swiped = false;
      if (ev.button !== 0 || this.hand) return;
      this.hand = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, at: ev.clientX, time: ev.timeStamp, speed: 0 };
    });
    disc.addEventListener('pointermove', (ev) => this.drag(ev));
    for (const type of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(type, (ev) => this.release(ev));
    }
    // A finger first belongs to the word it touched. Only losing it afterwards ends the swipe.
    disc.addEventListener('lostpointercapture', (ev) => {
      if (ev.target === disc) this.release(ev);
    });
    // The end of a swipe is no click on whatever lies under the finger.
    disc.addEventListener('click', (ev) => {
      if (this.swiped) ev.stopPropagation();
    }, true);
  }

  get busy(): boolean {
    return this.hand !== undefined;
  }

  /** Lay down a card where it is. */
  show(card: HTMLElement): void {
    this.hand = undefined;
    this.disc.querySelectorAll('.card').forEach((old) => old.remove());
    if (this.current) card.classList.add('is-appearing');
    this.current = card;
    this.place(card);
  }

  turn(direction: Direction, step = this.next(direction)): void {
    if (!step || this.hand?.step) return;
    this.place(step.card);
    this.move(step.card, direction);
    step.card.getBoundingClientRect();
    this.glide(direction, step);
  }

  private drag(ev: PointerEvent): void {
    const { hand, current } = this;
    if (!hand || !current || ev.pointerId !== hand.id) return;
    const dx = ev.clientX - hand.x;
    if (!hand.step && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(ev.clientY - hand.y))) return;
    const direction = dx < 0 ? 1 : -1;
    if (hand.direction !== direction) {
      hand.step?.card.remove();
      hand.direction = direction;
      hand.step = this.next(direction);
      if (!hand.step) return;
      this.place(hand.step.card);
      this.disc.setPointerCapture(ev.pointerId);
      this.swiped = true;
      current.classList.remove('is-gliding', 'is-appearing');
    }
    if (!hand.step) return;
    hand.speed = (ev.clientX - hand.at) / Math.max(1, ev.timeStamp - hand.time);
    hand.at = ev.clientX;
    hand.time = ev.timeStamp;
    const way = Math.max(-1, Math.min(1, dx / this.disc.clientWidth));
    this.move(current, way);
    this.move(hand.step.card, way + direction);
  }

  private release(ev: PointerEvent): void {
    const { hand, current } = this;
    if (!hand || ev.pointerId !== hand.id) return;
    this.hand = undefined;
    const { step, direction } = hand;
    if (!step || !direction || !current) return;
    const way = (hand.x - hand.at) / this.disc.clientWidth * direction;
    const flung = ev.timeStamp - hand.time < 90 && -hand.speed * direction > .35;
    if (ev.type !== 'pointercancel' && (way > .24 || flung)) {
      this.glide(direction, step);
      return;
    }
    current.classList.add('is-gliding');
    this.move(current, 0);
    this.leave(step.card, direction);
  }

  private glide(direction: Direction, step: Step): void {
    const old = this.current;
    this.current = step.card;
    step.card.classList.add('is-gliding');
    this.move(step.card, 0);
    if (old) this.leave(old, -direction);
    step.arrive();
  }

  private leave(card: HTMLElement, way: number): void {
    card.inert = true;
    card.classList.remove('is-appearing');
    card.classList.add('is-gliding');
    this.move(card, way);
    window.setTimeout(() => card.remove(), GLIDE_MS);
  }

  private move(card: HTMLElement, way: number): void {
    card.style.transform = `rotate(${(way * ARC).toFixed(2)}deg)`;
    card.style.opacity = String(1 - Math.min(1, Math.abs(way)) * .7);
  }

  private place(card: HTMLElement): void {
    this.disc.prepend(card);
    this.fit(card);
  }

  /** The words shrink until every line lies within the round label. */
  private fit(card: HTMLElement): void {
    const { transform } = card.style;
    card.style.transform = 'none';
    const disc = this.disc.getBoundingClientRect();
    const { top: ceiling, bottom: floor } = card.getBoundingClientRect();
    const middle = { x: disc.x + disc.width / 2, y: disc.y + disc.height / 2 };
    const lines = () => [...card.children].flatMap((part) => {
      if (part.matches('.card-go')) {
        // The round ends of a button leave a little more room.
        const { x, y, width, height } = part.getBoundingClientRect();
        return [new DOMRect(x + height * .1, y, width - height * .2, height)];
      }
      const range = document.createRange();
      range.selectNodeContents(part);
      return [...range.getClientRects()];
    });
    const fits = () => lines().every(({ left, right, top, bottom, height }) =>
      top >= ceiling - 2 && bottom <= floor + 2
      && [left, right].every((x) => [top + height * .2, bottom - height * .2].every((y) =>
        Math.hypot(x - middle.x, y - middle.y) < disc.width * .474)));
    for (let size = 100; size >= 60; size -= 3) {
      card.style.setProperty('--fit', String(size / 100));
      if (fits()) break;
    }
    card.style.transform = transform;
  }
}
