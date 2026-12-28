import type { MusicSyncState, Tool } from './audio';
import { DETENT } from './mixer';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A finger that stays longer than this lets go of the tool again when it lifts. */
const HOLD_MS = 320;
/** The filter turns this far to either side, in degrees. */
const SWEEP = 135;
const TRACK_RADIUS = 43;

interface Pad { tool?: Tool; name: string; turn: number; ink: string; icon: string }

/** Five tools and the way back, around the filter. The names are the same in every language. */
const PADS: Pad[] = [
  { tool: 'beat', name: 'Beat', turn: 270, ink: '#ff7a55', icon: 'M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M-2.4 0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0' },
  { tool: 'drop', name: 'Drop', turn: 330, ink: '#ffc83d', icon: 'M0-8V4M-6-1.5L0 4.5L6-1.5M-8 9H8' },
  { tool: 'rewind', name: 'Rewind', turn: 30, ink: '#ff8fb0', icon: 'M0-6.5L-8 0L0 6.5ZM8-6.5L0 0L8 6.5Z' },
  { name: 'A', turn: 90, ink: '#fff1d6', icon: 'M-7-3H4a5 5 0 0 1 0 10H-3M-2.5-7.5L-7-3L-2.5 1.5' },
  { tool: 'echo', name: 'Echo', turn: 150, ink: '#4fd0ae', icon: 'M-7-2.5V2.5M-3.5-4.8A8 8 0 0 1-3.5 4.8M1-7A11 11 0 0 1 1 7M5.5-9A14 14 0 0 1 5.5 9' },
  { tool: 'loop', name: 'Loop', turn: 210, ink: '#7cc4ff', icon: 'M6.8-4A8 8 0 1 0 8 1.5M7.6-9V-3.6H2.2' },
];

export interface SideBCallbacks {
  onTool: (tool: Tool, on: boolean) => void;
  onFilter: (turn: number) => void;
  onReset: () => void;
  onBack: () => void;
}

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function at(radius: number, degrees: number) {
  const angle = degrees * Math.PI / 180;
  return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
}

function arc(radius: number, from: number, to: number) {
  return `M${at(radius, from)}A${radius} ${radius} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${at(radius, to)}`;
}

function wedge(inner: number, outer: number, turn: number) {
  // The gaps between the pads are as wide inside as outside.
  const half = (radius: number) => 30 - 4 / radius * 180 / Math.PI;
  const [a, b] = [half(inner), half(outer)];
  return `M${at(inner, turn - a)}L${at(outer, turn - b)}A${outer} ${outer} 0 0 1 ${at(outer, turn + b)}`
    + `L${at(inner, turn + a)}A${inner} ${inner} 0 0 0 ${at(inner, turn - a)}Z`;
}

/** The hidden side of the record: tools to mix the music with. */
export class SideB {
  private callbacks: SideBCallbacks;
  private svg = shape('svg', { viewBox: '-100 -100 200 200' });
  private pads = new Map<Tool, SVGGElement>();
  private back?: SVGGElement;
  private backName?: SVGTextPathElement;
  private knob = shape('g', { class: 'knob', role: 'slider', tabindex: 0, 'aria-valuemin': -100, 'aria-valuemax': 100 });
  private knobFace = shape('g', { class: 'knob-face' });
  private knobState = shape('text', { class: 'knob-state', y: 15.5, 'text-anchor': 'middle' });
  private swing = shape('path', { class: 'knob-swing' });
  private riseArc = shape('path', { class: 'drop-rise' });
  private counts = shape('g', { class: 'counts' });
  private resetBtn = document.createElement('button');
  private filter = 0;
  private active = new Set<Tool>();

  constructor(host: HTMLElement, callbacks: SideBCallbacks) {
    this.callbacks = callbacks;
    for (const pad of PADS) this.buildPad(pad);
    this.buildKnob();
    this.resetBtn.type = 'button';
    this.resetBtn.className = 'mix-reset';
    this.resetBtn.addEventListener('click', () => this.callbacks.onReset());
    host.append(this.svg, this.resetBtn);
  }

  private buildPad({ tool, name, turn, ink, icon }: Pad) {
    const pad = shape('g', { class: 'pad', role: 'button', tabindex: 0 });
    pad.style.setProperty('--ink', ink);
    const id = `pad-${tool ?? 'back'}`, below = turn === 90, middle = turn * Math.PI / 180;
    const word = shape('text', { class: 'pad-name' });
    const along = shape('textPath', { href: `#${id}`, startOffset: '50%', 'text-anchor': 'middle' });
    along.textContent = name;
    word.append(along);
    pad.append(
      shape('path', { class: 'pad-face', d: wedge(51, 94, turn) }),
      shape('path', { id, fill: 'none', d: below ? arc(89, turn + 40, turn - 40) : arc(79, turn - 40, turn + 40) }),
      word,
      shape('path', {
        class: 'pad-icon', d: icon,
        transform: `translate(${(64 * Math.cos(middle)).toFixed(1)} ${(64 * Math.sin(middle)).toFixed(1)}) scale(.86)`,
      }),
    );
    this.svg.append(pad);
    if (!tool) {
      this.back = pad;
      this.backName = along;
      this.press(pad, () => this.callbacks.onBack());
      return;
    }
    this.pads.set(tool, pad);
    pad.setAttribute('aria-label', name);
    pad.setAttribute('aria-pressed', 'false');
    const once = tool === 'rewind' || tool === 'drop';
    if (!once) {
      const [cx, cy] = at(86, turn + 19).split(' ');
      pad.append(shape('circle', { class: 'pad-led', cx, cy, r: 2.3 }));
    }
    if (tool === 'drop') pad.append(this.riseArc);
    this.press(pad, () => {
      const was = this.active.has(tool);
      this.callbacks.onTool(tool, once || !was);
      return was || once ? undefined : () => this.callbacks.onTool(tool, false);
    });
  }

  /** A tap switches. What a longer touch has switched on ends when the finger lifts. */
  private press(pad: SVGGElement, act: () => (() => void) | void) {
    let touch: { id: number; time: number; letGo: (() => void) | void } | undefined;
    let touched = -Infinity;
    pad.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || touch) return;
      touched = ev.timeStamp;
      pad.classList.add('is-down');
      if (ev.pointerType !== 'mouse') pad.setPointerCapture(ev.pointerId);
      touch = { id: ev.pointerId, time: ev.timeStamp, letGo: undefined };
      touch.letGo = act();
    });
    const lift = (ev: PointerEvent) => {
      if (ev.pointerId !== touch?.id) return;
      const { time, letGo } = touch;
      touch = undefined;
      touched = ev.timeStamp;
      pad.classList.remove('is-down');
      if (ev.timeStamp - time > HOLD_MS) letGo?.();
    };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    // Screen readers click without touching.
    pad.addEventListener('click', (ev) => {
      if (ev.timeStamp - touched > 600) act();
    });
    pad.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      if (!ev.repeat) act();
    });
  }

  private buildKnob() {
    const grip = shape('g');
    for (let i = 0; i < 40; i++) {
      grip.append(shape('path', { d: `M${at(32.6, i * 9)}L${at(35.4, i * 9)}` }));
    }
    this.knobFace.append(
      shape('circle', { r: 36, class: 'knob-rim' }), grip, shape('circle', { r: 30, class: 'knob-top' }),
      shape('path', { class: 'knob-mark', d: 'M0-33V-22' }),
    );
    const name = shape('text', { class: 'knob-name', y: 1.5, 'text-anchor': 'middle' });
    name.textContent = 'Filter';
    const [lowX, lowY] = at(TRACK_RADIUS, -90 - SWEEP).split(' ');
    const [highX, highY] = at(TRACK_RADIUS, -90 + SWEEP).split(' ');
    this.knob.append(
      shape('circle', { r: 47, fill: 'transparent' }),
      shape('path', { class: 'knob-track', d: arc(TRACK_RADIUS, -90 - SWEEP, -90 + SWEEP) }),
      this.swing,
      shape('circle', { class: 'knob-end', cx: lowX, cy: lowY, r: 2 }),
      shape('circle', { class: 'knob-end', cx: highX, cy: highY, r: 2 }),
      shape('circle', { class: 'knob-middle', cy: -TRACK_RADIUS, r: 2.2 }),
      this.knobFace, name, this.knobState,
    );
    this.knob.setAttribute('aria-label', 'Filter');
    this.svg.append(this.knob, this.counts);

    // Drag up or right for highs, down or left for lows, with a smooth pull across the centre.
    let hand: { id: number; x: number; y: number; start: number } | undefined;
    this.knob.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || hand) return;
      hand = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, start: this.filter };
      this.knob.setPointerCapture(ev.pointerId);
      this.knob.classList.add('is-down');
    });
    this.knob.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== hand?.id) return;
      const throwPx = Math.max(96, Math.min(150, this.svg.getBoundingClientRect().width * .45));
      const delta = ((ev.clientX - hand.x) - (ev.clientY - hand.y)) / throwPx;
      this.turnTo(hand.start + delta);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.knob.addEventListener(type, (ev) => {
        if (ev.pointerId !== hand?.id) return;
        hand = undefined;
        this.knob.classList.remove('is-down');
      });
    }
    this.knob.addEventListener('dblclick', () => this.turnTo(0));
    this.knob.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      this.turnTo(this.filter - Math.sign(ev.deltaY) * .08);
    }, { passive: false });
    this.knob.addEventListener('keydown', (ev) => {
      const step = { ArrowRight: .1, ArrowUp: .1, ArrowLeft: -.1, ArrowDown: -.1 }[ev.key];
      if (step === undefined && ev.key !== 'Home') return;
      ev.preventDefault();
      ev.stopPropagation();
      this.turnTo(step ? Math.round((this.filter + step) * 10) / 10 : 0);
    });
  }

  private turnTo(turn: number) {
    const next = Math.abs(turn) < DETENT ? 0 : Math.max(-1, Math.min(1, turn));
    if (next !== this.filter) this.callbacks.onFilter(next);
  }

  /** The names of what is not the same in every language. */
  translate(back: string, low: string, high: string, open: string, reset: string) {
    this.backName!.textContent = back;
    this.back!.setAttribute('aria-label', back);
    this.resetBtn.textContent = reset;
    this.words = { low, high, open };
    this.describe();
  }

  private words = { low: '', high: '', open: '' };

  private describe() {
    const { low, high, open } = this.words, percent = Math.round(this.filter * 100);
    this.knob.setAttribute('aria-valuenow', String(percent));
    this.knob.setAttribute('aria-valuetext', percent ? `${percent < 0 ? low : high} ${Math.abs(percent)} %` : open);
    this.knobState.textContent = percent ? (percent < 0 ? low : high) : open;
    this.knobState.classList.toggle('is-turned', percent !== 0);
  }

  /** Show which tools are in use, and where the filter stands. */
  show(uses: (tool: Tool) => boolean, filter: number) {
    for (const [tool, pad] of this.pads) {
      const on = uses(tool);
      if (on) this.active.add(tool);
      else this.active.delete(tool);
      pad.setAttribute('aria-pressed', String(on));
    }
    this.filter = filter;
    this.knobFace.style.transform = `rotate(${(filter * SWEEP).toFixed(1)}deg)`;
    this.swing.setAttribute('d', filter ? arc(TRACK_RADIUS, -90, -90 + filter * SWEEP) : '');
    this.describe();
  }

  /** Small lamps under the filter count the beats of the bar, and the Drop pad fills while it rises. */
  count({ count, rise }: MusicSyncState, meter: number) {
    if (this.counts.childElementCount !== meter) {
      this.counts.replaceChildren(...Array.from({ length: meter }, (_, i) => {
        const [cx, cy] = at(TRACK_RADIUS, 90 - (i - (meter - 1) / 2) * 13).split(' ');
        return shape('circle', { cx, cy, r: i ? 2 : 2.8 });
      }));
    }
    [...this.counts.children].forEach((lamp, i) => {
      if (lamp.classList.contains('is-lit') !== (i === count)) lamp.classList.toggle('is-lit', i === count);
    });
    if (rise !== undefined && rise > 0) {
      const span = 53 * rise;
      this.riseArc.setAttribute('d', arc(94, 330 - span / 2, 330 + span / 2));
    } else if (this.riseArc.hasAttribute('d')) {
      this.riseArc.removeAttribute('d');
    }
  }
}
