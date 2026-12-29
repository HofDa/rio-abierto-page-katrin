import { CUE_SLOTS, PITCH_RANGE, ROLL_SIZES, type MusicSyncState, type RollSize, type Tool } from './audio';
import { DETENT } from './mixer';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A finger that stays longer than this lets go of the tool again when it lifts. */
const HOLD_MS = 320;
/** Holding a Hot Cue or Rec pad this long clears it. */
const CLEAR_MS = 520;
/** The filter/phaser knob turns this far to either side, in degrees. */
const SWEEP = 135;
const TRACK_RADIUS = 43;
const CUE_COLORS = ['#ff6b4a', '#ffca3a', '#3ed9b2'] as const;
const ROLL_LABELS: Record<RollSize, string> = { 2: 'Loop', 1: '1', .5: '½', .25: '¼', .125: '⅛' };

export type Bank = 0 | 1;
export type KnobMode = 'filter' | 'phaser';

interface Pad {
  tool?: Tool;
  name: string;
  turn: number;
  ink: string;
  icon: string;
  bank: Bank;
}

/** Two banks of five tools + the way back around the dual-mode center knob. */
const PADS: Pad[] = [
  // Bank I — Groove, Loop/Roll & Transitions
  { bank: 0, tool: 'beat', name: 'Beat', turn: 270, ink: '#ff7a55', icon: 'M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M-2.4 0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0' },
  { bank: 0, tool: 'drop', name: 'Drop', turn: 330, ink: '#ffc83d', icon: 'M0-8V4M-6-1.5L0 4.5L6-1.5M-8 9H8' },
  { bank: 0, tool: 'rewind', name: 'Rewind', turn: 30, ink: '#ff8fb0', icon: 'M0-6.5L-8 0L0 6.5ZM8-6.5L0 0L8 6.5Z' },
  { bank: 0, name: 'A', turn: 90, ink: '#fff1d6', icon: 'M-7-3H4a5 5 0 0 1 0 10H-3M-2.5-7.5L-7-3L-2.5 1.5' },
  { bank: 0, tool: 'echo', name: 'Echo', turn: 150, ink: '#4fd0ae', icon: 'M-7-2.5V2.5M-3.5-4.8A8 8 0 0 1-3.5 4.8M1-7A11 11 0 0 1 1 7M5.5-9A14 14 0 0 1 5.5 9' },
  { bank: 0, tool: 'loop', name: 'Loop', turn: 210, ink: '#7cc4ff', icon: 'M6.8-4A8 8 0 1 0 8 1.5M7.6-9V-3.6H2.2' },

  // Bank II — Live Performance FX & River Overdub
  { bank: 1, tool: 'rev', name: 'Rev', turn: 270, ink: '#c87dff', icon: 'M7 0H-7M-1.5-6L-7.5 0L-1.5 6' },
  { bank: 1, tool: 'chop', name: 'Chop', turn: 330, ink: '#ff6b8b', icon: 'M-9 5V-5H-4V5H1V-5H6V5H9' },
  { bank: 1, tool: 'brake', name: 'Brake', turn: 30, ink: '#ffb347', icon: 'M-6-6H6V6H-6ZM-9 0H-11M9 0H11' },
  { bank: 1, name: 'A', turn: 90, ink: '#fff1d6', icon: 'M-7-3H4a5 5 0 0 1 0 10H-3M-2.5-7.5L-7-3L-2.5 1.5' },
  { bank: 1, tool: 'siren', name: 'Siren', turn: 150, ink: '#4fe3c1', icon: 'M-8 4C-5-8 -1 8 2-6C5 6 7-3 9 2' },
  { bank: 1, tool: 'rec', name: 'Rec', turn: 210, ink: '#ff5c5c', icon: 'M-5.5 0a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0' },
];

const BANK_TOOLS: readonly [readonly Tool[], readonly Tool[]] = [
  ['beat', 'drop', 'rewind', 'echo', 'loop'],
  ['rev', 'chop', 'brake', 'siren', 'rec'],
];

export interface SideBCallbacks {
  onTool: (tool: Tool, on: boolean) => void;
  onRoll: (beats: RollSize) => void;
  onSirenBend: (bend: number) => void;
  onFilter: (turn: number) => void;
  onPhaser: (turn: number) => void;
  onPitch: (bend: number) => void;
  onCue: (slot: number) => void;
  onCueClear: (slot: number) => void;
  onOverdubClear: () => void;
  onKnobMode: () => void;
  onBank: (bank: Bank) => void;
  onReset: () => void;
  onBack: () => void;
}

export interface SideBState {
  uses: (tool: Tool) => boolean;
  filter: number;
  phaser: number;
  pitch: number;
  rollSize: RollSize;
  cues: (number | null)[];
  hasOverdub: boolean;
  isMixing: boolean;
}

export interface SideBWords {
  back: string;
  low: string;
  high: string;
  open: string;
  phaserSlow: string;
  phaserFast: string;
  phaserOff: string;
  pitchLabel: string;
  bankLabel: string;
  cueLabel: string;
  reset: string;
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
  const half = (radius: number) => 30 - 4 / radius * 180 / Math.PI;
  const [a, b] = [half(inner), half(outer)];
  return `M${at(inner, turn - a)}L${at(outer, turn - b)}A${outer} ${outer} 0 0 1 ${at(outer, turn + b)}`
    + `L${at(inner, turn + a)}A${inner} ${inner} 0 0 0 ${at(inner, turn - a)}Z`;
}

/** The hidden side of the record: two performance banks, dual-mode knob, hot cues & pitch fader. */
export class SideB {
  private callbacks: SideBCallbacks;
  private svg = shape('svg', { viewBox: '-100 -100 200 200' });
  private bankGroups: [SVGGElement, SVGGElement] = [
    shape('g', { class: 'bank-layer is-active' }),
    shape('g', { class: 'bank-layer' }),
  ];
  private pads = new Map<Tool, SVGGElement>();
  private loopLabel?: SVGTextPathElement;
  private recDot?: SVGCircleElement;
  private backs: { pad: SVGGElement; text: SVGTextPathElement }[] = [];

  private knob = shape('g', { class: 'knob', role: 'slider', tabindex: 0, 'aria-valuemin': -100, 'aria-valuemax': 100 });
  private knobFace = shape('g', { class: 'knob-face' });
  private knobName = shape('text', { class: 'knob-name', y: 1.5, 'text-anchor': 'middle' });
  private knobState = shape('text', { class: 'knob-state', y: 15.5, 'text-anchor': 'middle' });
  private knobPips: [SVGCircleElement, SVGCircleElement] = [
    shape('circle', { class: 'knob-mode-pip is-active', cx: -3.2, cy: -13.5, r: 1.7 }),
    shape('circle', { class: 'knob-mode-pip', cx: 3.2, cy: -13.5, r: 1.7 }),
  ];
  private swing = shape('path', { class: 'knob-swing' });
  private otherSwing = shape('path', { class: 'knob-other-swing' });
  private riseArc = shape('path', { class: 'drop-rise' });
  private counts = shape('g', { class: 'counts' });

  private cueButtons: HTMLButtonElement[] = [];
  private bankButtons: [HTMLButtonElement, HTMLButtonElement];
  private resetBtn = document.createElement('button');
  private resetLabel = document.createElement('span');

  // Unified DJ control strip below the turntable (Speed/Pitch, Bank I/II, Hot Cues 1/2/3, Reset)
  private consoleEl = document.createElement('div');
  private pitchEl = document.createElement('div');
  private pitchSlider = document.createElement('div');
  private pitchTrack = document.createElement('div');
  private pitchThumb = document.createElement('div');
  private pitchReadout = document.createElement('button');

  private bank: Bank = 0;
  private knobMode: KnobMode = 'filter';
  private filter = 0;
  private phaser = 0;
  private pitch = 0;
  private active = new Set<Tool>();
  private hasOverdub = false;
  private words: SideBWords = {
    back: 'Side A', low: 'Lows', high: 'Highs', open: 'open',
    phaserSlow: 'Deep', phaserFast: 'Jet', phaserOff: 'off',
    pitchLabel: 'Pitch', bankLabel: 'FX bank', cueLabel: 'Hot cue', reset: 'Reset mix',
  };

  constructor(host: HTMLElement, deckHost: HTMLElement, callbacks: SideBCallbacks) {
    this.callbacks = callbacks;
    this.svg.append(this.bankGroups[0], this.bankGroups[1]);
    for (const pad of PADS) this.buildPad(pad);
    this.buildKnob();
    host.append(this.svg);

    // Unified hardware DJ control strip directly below the turntable on Side B:
    // Row 1 (or left): Speed (Pitch fader + 0% snap readout)
    // Row 2 (or right): Bank (I / II) · Hot Cues (1 2 3) · Reset
    this.consoleEl.className = 'dj-console';
    this.buildPitchFader(this.consoleEl);

    const padsRow = document.createElement('div');
    padsRow.className = 'dj-pads';

    const bankWrap = document.createElement('div');
    bankWrap.className = 'bank-switch';
    const b0 = this.buildBankButton(0, 'I');
    const b1 = this.buildBankButton(1, 'II');
    this.bankButtons = [b0, b1];
    bankWrap.append(b0, b1);

    const cueBar = document.createElement('div');
    cueBar.className = 'cue-bar';
    for (let slot = 0; slot < CUE_SLOTS; slot++) {
      const btn = this.buildCueButton(slot);
      this.cueButtons.push(btn);
      cueBar.append(btn);
    }

    this.resetBtn.type = 'button';
    this.resetBtn.className = 'mix-reset';
    this.resetBtn.disabled = true;
    const resetIcon = shape('svg', { viewBox: '-10 -10 20 20', 'aria-hidden': 'true' });
    resetIcon.append(shape('path', { d: 'M-6.5 -1.5A6.8 6.8 0 1 1 -4.8 5.2M-6.8 -6.5V-1.2H-1.5' }));
    this.resetLabel.className = 'mix-reset-label';
    this.resetBtn.append(resetIcon, this.resetLabel);
    this.resetBtn.addEventListener('click', () => this.callbacks.onReset());

    padsRow.append(bankWrap, cueBar, this.resetBtn);
    this.consoleEl.append(padsRow);
    deckHost.append(this.consoleEl);

    this.setBank(0, false);
  }

  public getBank(): Bank {
    return this.bank;
  }

  public setBank(next: Bank, notify = true) {
    this.bank = next;
    this.bankGroups[0].classList.toggle('is-active', next === 0);
    this.bankGroups[1].classList.toggle('is-active', next === 1);
    this.bankButtons[0].classList.toggle('is-active', next === 0);
    this.bankButtons[1].classList.toggle('is-active', next === 1);
    this.bankButtons[0].setAttribute('aria-pressed', String(next === 0));
    this.bankButtons[1].setAttribute('aria-pressed', String(next === 1));
    if (notify) this.callbacks.onBank(next);
  }

  public toggleKnobMode() {
    this.knobMode = this.knobMode === 'filter' ? 'phaser' : 'filter';
    this.knobPips[0].classList.toggle('is-active', this.knobMode === 'filter');
    this.knobPips[1].classList.toggle('is-active', this.knobMode === 'phaser');
    this.knob.classList.toggle('is-phaser', this.knobMode === 'phaser');
    this.callbacks.onKnobMode();
    this.renderKnob();
  }

  private buildBankButton(bank: Bank, label: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bank-btn';
    btn.textContent = label;
    const dot = document.createElement('span');
    dot.className = 'bank-dot';
    btn.append(dot);
    btn.addEventListener('click', () => {
      if (this.bank !== bank) this.setBank(bank);
    });
    return btn;
  }

  private buildCueButton(slot: number): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cue-btn';
    btn.style.setProperty('--cue', CUE_COLORS[slot]);
    btn.textContent = String(slot + 1);
    let pointer: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cleared = false;
    let touched = -Infinity;

    const cleanup = () => {
      clearTimeout(timer);
      timer = undefined;
      pointer = null;
      btn.classList.remove('is-down', 'is-clearing');
    };

    btn.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || pointer !== null) return;
      pointer = ev.pointerId;
      touched = ev.timeStamp;
      cleared = false;
      btn.classList.add('is-down');
      if (ev.pointerType !== 'mouse') btn.setPointerCapture(ev.pointerId);
      // Only arm hold-to-clear when a pin is actually set so setting an empty cue never misfires.
      if (btn.classList.contains('is-set')) {
        btn.classList.add('is-clearing');
        timer = setTimeout(() => {
          cleared = true;
          btn.classList.remove('is-clearing');
          this.callbacks.onCueClear(slot);
        }, CLEAR_MS);
      }
    });
    btn.addEventListener('pointerup', (ev) => {
      if (ev.pointerId !== pointer) return;
      const wasCleared = cleared;
      touched = ev.timeStamp;
      const rect = btn.getBoundingClientRect();
      const inside = ev.clientX >= rect.left - 20 && ev.clientX <= rect.right + 20
        && ev.clientY >= rect.top - 20 && ev.clientY <= rect.bottom + 20;
      cleanup();
      if (!wasCleared && inside) this.callbacks.onCue(slot);
    });
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      btn.addEventListener(type, (ev) => {
        if (ev.pointerId !== pointer) return;
        cleanup();
      });
    }
    btn.addEventListener('click', (ev) => {
      // Keyboard activation (Enter / Space) or screen-reader click without preceding pointer event.
      if (ev.timeStamp - touched > 600) this.callbacks.onCue(slot);
    });
    btn.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      this.callbacks.onCueClear(slot);
    });
    return btn;
  }

  private buildPitchFader(deckHost: HTMLElement) {
    this.pitchEl.className = 'pitch-fader';

    this.pitchSlider.className = 'pitch-slider';
    this.pitchSlider.setAttribute('role', 'slider');
    this.pitchSlider.tabIndex = 0;
    this.pitchSlider.setAttribute('aria-valuemin', '-16');
    this.pitchSlider.setAttribute('aria-valuemax', '16');
    this.pitchSlider.setAttribute('aria-valuenow', '0');

    this.pitchTrack.className = 'pitch-track';
    const minus = document.createElement('span');
    minus.className = 'pitch-tick pitch-tick-minus';
    const zero = document.createElement('span');
    zero.className = 'pitch-zero';
    const plus = document.createElement('span');
    plus.className = 'pitch-tick pitch-tick-plus';
    this.pitchThumb.className = 'pitch-thumb';
    this.pitchTrack.append(minus, zero, plus, this.pitchThumb);
    this.pitchSlider.append(this.pitchTrack);

    this.pitchReadout.type = 'button';
    this.pitchReadout.className = 'pitch-readout';
    this.pitchReadout.textContent = '0%';
    this.pitchReadout.addEventListener('click', () => {
      if (this.pitch !== 0) this.callbacks.onPitch(0);
    });

    this.pitchEl.append(this.pitchSlider, this.pitchReadout);
    deckHost.append(this.pitchEl);

    let pointer: number | null = null;
    const setFromEvent = (ev: PointerEvent) => {
      const rect = this.pitchTrack.getBoundingClientRect();
      const horizontal = rect.width > rect.height;
      const ratio = horizontal
        ? (ev.clientX - rect.left) / Math.max(1, rect.width) * 2 - 1
        : (rect.bottom - ev.clientY) / Math.max(1, rect.height) * 2 - 1;
      const bend = Math.max(-PITCH_RANGE, Math.min(PITCH_RANGE, ratio * PITCH_RANGE));
      this.callbacks.onPitch(bend);
    };

    this.pitchSlider.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      pointer = ev.pointerId;
      this.pitchSlider.setPointerCapture(ev.pointerId);
      this.pitchEl.classList.add('is-down');
      setFromEvent(ev);
    });
    this.pitchSlider.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== pointer) return;
      setFromEvent(ev);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.pitchSlider.addEventListener(type, (ev) => {
        if (ev.pointerId !== pointer) return;
        pointer = null;
        this.pitchEl.classList.remove('is-down');
      });
    }
    this.pitchSlider.addEventListener('dblclick', () => this.callbacks.onPitch(0));
    this.pitchSlider.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      this.callbacks.onPitch(this.pitch - Math.sign(ev.deltaY) * .01);
    }, { passive: false });
    this.pitchSlider.addEventListener('keydown', (ev) => {
      const step = { ArrowRight: .01, ArrowUp: .01, ArrowLeft: -.01, ArrowDown: -.01 }[ev.key];
      if (step === undefined && ev.key !== 'Home') return;
      ev.preventDefault();
      ev.stopPropagation();
      this.callbacks.onPitch(step ? this.pitch + step : 0);
    });
  }

  private buildPad({ bank, tool, name, turn, ink, icon }: Pad) {
    const pad = shape('g', { class: 'pad', role: 'button', tabindex: 0 });
    pad.style.setProperty('--ink', ink);
    const id = `pad-b${bank}-${tool ?? 'back'}`, below = turn === 90, middle = turn * Math.PI / 180;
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
    this.bankGroups[bank].append(pad);

    if (!tool) {
      this.backs.push({ pad, text: along });
      this.bindStandardPad(pad, () => this.callbacks.onBack());
      return;
    }

    this.pads.set(tool, pad);
    pad.setAttribute('aria-label', name);
    pad.setAttribute('aria-pressed', 'false');

    const once = tool === 'rewind' || tool === 'drop';
    if (!once) {
      const [cx, cy] = at(86, turn + 19).split(' ');
      const led = shape('circle', { class: 'pad-led', cx, cy, r: 2.3 });
      pad.append(led);
      if (tool === 'rec') this.recDot = led;
    }
    if (tool === 'drop') pad.append(this.riseArc);
    if (tool === 'loop') {
      this.loopLabel = along;
      this.bindLoopRollPad(pad);
      return;
    }
    if (tool === 'siren') {
      this.bindSirenPad(pad);
      return;
    }
    if (tool === 'rec') {
      this.bindRecPad(pad);
      return;
    }

    this.bindStandardPad(pad, () => {
      const was = this.active.has(tool);
      this.callbacks.onTool(tool, once || !was);
      return was || once ? undefined : () => this.callbacks.onTool(tool, false);
    });
  }

  /** Loop pad: tap toggles 2-beat loop; drag while holding tightens 2 → 1 → ½ → ¼ → ⅛ slip-roll! */
  private bindLoopRollPad(pad: SVGGElement) {
    let touch: { id: number; x: number; y: number; time: number; was: boolean; rolled: boolean; lastIdx: number } | undefined;
    let touched = -Infinity;

    pad.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || touch) return;
      touched = ev.timeStamp;
      pad.classList.add('is-down');
      pad.setPointerCapture(ev.pointerId);
      const was = this.active.has('loop');
      touch = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, time: ev.timeStamp, was, rolled: false, lastIdx: 0 };
      if (!was) this.callbacks.onTool('loop', true);
    });

    pad.addEventListener('pointermove', (ev) => {
      if (!touch || ev.pointerId !== touch.id) return;
      const dist = Math.hypot(ev.clientX - touch.x, ev.clientY - touch.y);
      if (dist < 14) return;
      touch.rolled = true;
      // Drag further from press point to tighten roll subdivision: 1 -> 1/2 -> 1/4 -> 1/8
      const idx = Math.min(ROLL_SIZES.length - 1, Math.max(1, Math.floor((dist - 10) / 22) + 1));
      if (idx !== touch.lastIdx) {
        touch.lastIdx = idx;
        this.callbacks.onRoll(ROLL_SIZES[idx]);
      }
    });

    const lift = (ev: PointerEvent) => {
      if (!touch || ev.pointerId !== touch.id) return;
      const { time, was, rolled } = touch;
      touch = undefined;
      touched = ev.timeStamp;
      pad.classList.remove('is-down');
      if (rolled || (!was && ev.timeStamp - time > HOLD_MS)) {
        this.callbacks.onTool('loop', false);
      } else if (was) {
        this.callbacks.onTool('loop', false);
      }
    };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);

    pad.addEventListener('click', (ev) => {
      if (ev.timeStamp - touched > 600) this.callbacks.onTool('loop', !this.active.has('loop'));
    });
    pad.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      if (!ev.repeat) this.callbacks.onTool('loop', !this.active.has('loop'));
    });
  }

  /** Siren pad: always momentary — hold to wail into Echo, drag to bend pitch & wobble speed! */
  private bindSirenPad(pad: SVGGElement) {
    let touch: { id: number; x: number; y: number } | undefined;
    pad.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || touch) return;
      touch = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      pad.classList.add('is-down');
      pad.setPointerCapture(ev.pointerId);
      this.callbacks.onTool('siren', true);
    });
    pad.addEventListener('pointermove', (ev) => {
      if (!touch || ev.pointerId !== touch.id) return;
      const bend = Math.max(-1, Math.min(1, ((touch.y - ev.clientY) + (ev.clientX - touch.x) * .5) / 70));
      this.callbacks.onSirenBend(bend);
    });
    const lift = (ev: PointerEvent) => {
      if (!touch || ev.pointerId !== touch.id) return;
      touch = undefined;
      pad.classList.remove('is-down');
      this.callbacks.onTool('siren', false);
    };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    pad.addEventListener('keydown', (ev) => {
      if ((ev.key === 'Enter' || ev.key === ' ') && !ev.repeat) {
        ev.preventDefault();
        this.callbacks.onTool('siren', true);
      }
    });
    pad.addEventListener('keyup', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') this.callbacks.onTool('siren', false);
    });
  }

  /** Rec pad: tap toggles 1-bar mosaic river drum overdub; hold >520ms or double-click clears loop. */
  private bindRecPad(pad: SVGGElement) {
    let touch: { id: number; timer?: ReturnType<typeof setTimeout>; cleared: boolean } | undefined;
    let touched = -Infinity;

    pad.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || touch) return;
      touched = ev.timeStamp;
      pad.classList.add('is-down');
      if (ev.pointerType !== 'mouse') pad.setPointerCapture(ev.pointerId);
      const entry = { id: ev.pointerId, cleared: false, timer: undefined as ReturnType<typeof setTimeout> | undefined };
      entry.timer = setTimeout(() => {
        entry.cleared = true;
        this.callbacks.onOverdubClear();
      }, CLEAR_MS);
      touch = entry;
    });
    const lift = (ev: PointerEvent) => {
      if (!touch || ev.pointerId !== touch.id) return;
      clearTimeout(touch.timer);
      const cleared = touch.cleared;
      touch = undefined;
      touched = ev.timeStamp;
      pad.classList.remove('is-down');
      if (!cleared) this.callbacks.onTool('rec', !this.active.has('rec'));
    };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    pad.addEventListener('dblclick', () => this.callbacks.onOverdubClear());
    pad.addEventListener('click', (ev) => {
      if (ev.timeStamp - touched > 600) this.callbacks.onTool('rec', !this.active.has('rec'));
    });
    pad.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      if (!ev.repeat) this.callbacks.onTool('rec', !this.active.has('rec'));
    });
  }

  /** A tap switches. What a longer touch has switched on ends when the finger lifts. */
  private bindStandardPad(pad: SVGGElement, act: () => (() => void) | void) {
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
    this.knobName.textContent = 'Filter';
    const [lowX, lowY] = at(TRACK_RADIUS, -90 - SWEEP).split(' ');
    const [highX, highY] = at(TRACK_RADIUS, -90 + SWEEP).split(' ');
    this.knob.append(
      shape('circle', { r: 47, fill: 'transparent' }),
      shape('path', { class: 'knob-track', d: arc(TRACK_RADIUS, -90 - SWEEP, -90 + SWEEP) }),
      this.otherSwing,
      this.swing,
      shape('circle', { class: 'knob-end', cx: lowX, cy: lowY, r: 2 }),
      shape('circle', { class: 'knob-end', cx: highX, cy: highY, r: 2 }),
      shape('circle', { class: 'knob-middle', cy: -TRACK_RADIUS, r: 2.2 }),
      this.knobFace,
      this.knobPips[0],
      this.knobPips[1],
      this.knobName,
      this.knobState,
    );
    this.knob.setAttribute('aria-label', 'Filter / Phaser');
    this.svg.append(this.knob, this.counts);

    const sweepRad = SWEEP * Math.PI / 180;
    let hand: { id: number; x: number; y: number; cx: number; cy: number; lastAngle: number; accum: number; moved: boolean; armed: boolean } | undefined;
    let lastTap = 0;
    this.knob.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || hand) return;
      const rect = this.svg.getBoundingClientRect();
      const cx = rect.left + rect.width * .5;
      const cy = rect.top + rect.height * .5;
      const start = this.knobMode === 'filter' ? this.filter : this.phaser;
      const r = Math.hypot(ev.clientX - cx, ev.clientY - cy);
      hand = {
        id: ev.pointerId,
        x: ev.clientX,
        y: ev.clientY,
        cx,
        cy,
        lastAngle: Math.atan2(ev.clientY - cy, ev.clientX - cx),
        accum: start * sweepRad,
        moved: false,
        armed: r >= 8,
      };
      this.knob.setPointerCapture(ev.pointerId);
      this.knob.classList.add('is-down');
    });
    this.knob.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== hand?.id) return;
      const dist = Math.hypot(ev.clientX - hand.x, ev.clientY - hand.y);
      if (dist > 6) hand.moved = true;
      if (!hand.moved) return;
      const dx = ev.clientX - hand.cx, dy = ev.clientY - hand.cy;
      if (Math.hypot(dx, dy) < 8) {
        hand.armed = false;
        return;
      }
      const angle = Math.atan2(dy, dx);
      if (!hand.armed) {
        hand.lastAngle = angle;
        hand.armed = true;
        return;
      }
      let delta = angle - hand.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      hand.lastAngle = angle;
      hand.accum = Math.max(-sweepRad, Math.min(sweepRad, hand.accum + delta));
      this.turnTo(hand.accum / sweepRad);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.knob.addEventListener(type, (ev) => {
        if (ev.pointerId !== hand?.id) return;
        const wasTap = type === 'pointerup' && !hand.moved;
        hand = undefined;
        this.knob.classList.remove('is-down');
        if (wasTap) {
          const now = ev.timeStamp;
          if (now - lastTap < 300) {
            // Double-tap resets current knob value to 0
            this.turnTo(0);
            lastTap = 0;
          } else {
            lastTap = now;
            this.toggleKnobMode();
          }
        }
      });
    }
    this.knob.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const cur = this.knobMode === 'filter' ? this.filter : this.phaser;
      this.turnTo(cur - Math.sign(ev.deltaY) * .08);
    }, { passive: false });
    this.knob.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        this.toggleKnobMode();
        return;
      }
      const step = { ArrowRight: .1, ArrowUp: .1, ArrowLeft: -.1, ArrowDown: -.1 }[ev.key];
      if (step === undefined && ev.key !== 'Home') return;
      ev.preventDefault();
      ev.stopPropagation();
      const cur = this.knobMode === 'filter' ? this.filter : this.phaser;
      this.turnTo(step ? Math.round((cur + step) * 10) / 10 : 0);
    });
  }

  private turnTo(turn: number) {
    const next = Math.abs(turn) < DETENT ? 0 : Math.max(-1, Math.min(1, turn));
    if (this.knobMode === 'filter') {
      if (next !== this.filter) this.callbacks.onFilter(next);
    } else if (next !== this.phaser) {
      this.callbacks.onPhaser(next);
    }
  }

  translate(words: SideBWords) {
    this.words = words;
    for (const { pad, text } of this.backs) {
      text.textContent = words.back;
      pad.setAttribute('aria-label', words.back);
    }
    this.resetLabel.textContent = words.reset;
    this.resetBtn.setAttribute('aria-label', words.reset);
    this.resetBtn.title = words.reset;
    this.pitchSlider.setAttribute('aria-label', words.pitchLabel);
    this.pitchReadout.setAttribute('aria-label', `${words.pitchLabel} 0%`);
    this.pitchReadout.title = `${words.pitchLabel} → 0%`;
    this.bankButtons[0].setAttribute('aria-label', `${words.bankLabel} I`);
    this.bankButtons[1].setAttribute('aria-label', `${words.bankLabel} II`);
    this.cueButtons.forEach((btn, i) => {
      btn.setAttribute('aria-label', `${words.cueLabel} ${i + 1}`);
    });
    this.renderKnob();
  }

  private renderKnob() {
    const isFilter = this.knobMode === 'filter';
    const val = isFilter ? this.filter : this.phaser;
    const otherVal = isFilter ? this.phaser : this.filter;
    const percent = Math.round(val * 100);

    this.knobName.textContent = isFilter ? 'Filter' : 'Phaser';
    this.knobFace.style.transform = `rotate(${(val * SWEEP).toFixed(1)}deg)`;
    this.swing.setAttribute('d', val ? arc(TRACK_RADIUS, -90, -90 + val * SWEEP) : '');
    this.otherSwing.setAttribute('d', otherVal ? arc(TRACK_RADIUS + 3.6, -90, -90 + otherVal * SWEEP) : '');

    const { low, high, open, phaserSlow, phaserFast, phaserOff } = this.words;
    const neg = isFilter ? low : phaserSlow;
    const pos = isFilter ? high : phaserFast;
    const zero = isFilter ? open : phaserOff;

    this.knob.setAttribute('aria-valuenow', String(percent));
    this.knob.setAttribute('aria-valuetext', `${this.knobName.textContent}: ${percent ? `${percent < 0 ? neg : pos} ${Math.abs(percent)}%` : zero}`);
    this.knobState.textContent = percent ? (percent < 0 ? neg : pos) : zero;
    this.knobState.classList.toggle('is-turned', percent !== 0);
  }

  /** Sync every pad, bank indicator, knob arc, hot cue pin, and pitch fader thumb. */
  show(state: SideBState) {
    for (const [tool, pad] of this.pads) {
      const on = state.uses(tool);
      if (on) this.active.add(tool);
      else this.active.delete(tool);
      pad.setAttribute('aria-pressed', String(on));
    }

    if (this.loopLabel) {
      this.loopLabel.textContent = state.uses('loop') ? ROLL_LABELS[state.rollSize] : 'Loop';
    }

    this.hasOverdub = state.hasOverdub;
    this.pads.get('rec')?.classList.toggle('has-overdub', this.hasOverdub);
    if (this.recDot) this.recDot.classList.toggle('is-recorded', this.hasOverdub);

    // Show lit indicator dots on whichever bank has active FX or overdub
    const b0Active = BANK_TOOLS[0].some((t) => state.uses(t));
    const b1Active = BANK_TOOLS[1].some((t) => state.uses(t)) || state.hasOverdub;
    this.bankButtons[0].classList.toggle('has-active', b0Active);
    this.bankButtons[1].classList.toggle('has-active', b1Active);

    // Hot cues
    this.cueButtons.forEach((btn, i) => {
      const set = state.cues[i] !== null;
      btn.classList.toggle('is-set', set);
      btn.setAttribute('aria-pressed', String(set));
    });

    // Pitch fader
    this.pitch = state.pitch;
    const pct = Math.round(state.pitch * 100);
    const norm = (state.pitch / PITCH_RANGE + 1) * 50; // 0..100
    this.pitchEl.style.setProperty('--pitch-pos', `${norm.toFixed(1)}%`);
    this.pitchEl.classList.toggle('is-bent', state.pitch !== 0);
    this.pitchSlider.setAttribute('aria-valuenow', String(pct));
    this.pitchReadout.textContent = pct === 0 ? '0%' : `${pct > 0 ? '+' : ''}${pct}%`;
    this.pitchReadout.disabled = state.pitch === 0;

    // Reset button stays mounted (no layout shift under a sliding finger), lit when mixing
    this.resetBtn.disabled = !state.isMixing;
    this.resetBtn.classList.toggle('is-active', state.isMixing);

    // Dual-mode knob
    this.filter = state.filter;
    this.phaser = state.phaser;
    this.renderKnob();
  }

  /** Small lamps under the knob count the beats of the bar, and Drop fills while rising. */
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
