import type { MusicSyncState } from './audio';
import type { ChoreographyId } from './data/content';
import { Water } from './water';

const PLACES = 8;
/** Depths of the water: beside the record, in the middle and at the far bank. */
const DEPTHS = 3;
/** The stuck record plays this long before the needle jumps back. */
const LOOP_SECONDS = 1.1;
/** Nobody has to solve a riddle. After a while the record gets going by itself. */
const LOOSEN_AFTER = 14;
const NEEDLE = { x: 358, y: -112 };
/** After the music stops the water takes three slow breaths and then lies still. */
const BREATH_SECONDS = 10.5;
const REST_SECONDS = 3 * BREATH_SECONDS;
const DEG2RAD = Math.PI / 180;
const SVG_NS = 'http://www.w3.org/2000/svg';

function fmt(n: number): string {
  return n.toFixed(1);
}

export interface TurntableCallbacks {
  sampleSync: () => MusicSyncState;
  onPulse?: (sync: MusicSyncState) => void;
  /** A hand reached one of the places, at one of three depths. */
  onSplash?: (place: number, depth: number) => void;
  /** All eight places around the ring have been touched. */
  onCircle?: () => void;
  onGrab: () => void;
  onScratch: (turns: number, elapsed: number) => void;
  onRelease: () => void;
}

export class Turntable {
  private svg: SVGSVGElement;
  private platterGroup: SVGGElement;
  private pulseRingOuter: SVGCircleElement;
  private pulseRingInner: SVGCircleElement;
  private arm: SVGGElement | null;
  private water: Water;
  private size = 0;
  private callbacks: TurntableCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;

  private isPlaying = true;
  private speedMode: 33 | 45 = 33;
  private reducedMotion = false;

  private platterDeg = -12;
  /** Every turn the record has made, forwards or backwards. It drives the river. */
  private spin = 0;
  private spinBoostVel = 0;
  private currentChoreo: ChoreographyId = 'apertura';

  private wake?: { x: number; y: number };
  private waterPointer: number | null = null;
  private lastPlace = -1;
  private lit = new Set<number>();
  private closedAt = -Infinity;

  /** Seconds since the page opened with a stuck record. */
  private stuckFor?: number;
  /** How much of its speed the platter has, from standing still to 1. */
  private drive = 1;
  private restFor = 0;
  private rest = 0;
  private lastBeat?: number;
  /** Musical time that also runs on while the music rests, so that every wave can finish. */
  private waterBeat = 0;
  private dragPointer: number | null = null;
  private dragTime = 0;
  private dragLastAngleRad = 0;
  private dragVelocityDeg = 0;

  constructor(svg: SVGSVGElement, callbacks: TurntableCallbacks) {
    this.svg = svg;
    this.callbacks = callbacks;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.reducedMotion) {
      this.isPlaying = false;
      this.drive = 0;
    } else {
      this.stuckFor = 0;
    }

    const platter = svg.querySelector<SVGGElement>('#turntable-platter-rotator');
    const pOuter = svg.querySelector<SVGCircleElement>('#vinyl-pulse-outer');
    const pInner = svg.querySelector<SVGCircleElement>('#vinyl-pulse-inner');
    const water = svg.parentElement?.querySelector<HTMLCanvasElement>('.mosaic-ring');
    if (!water || !platter || !pOuter || !pInner) {
      throw new Error('Missing required turntable SVG layers');
    }

    this.water = new Water(water);
    if (this.stuckFor !== undefined) this.water.send(['stick']);
    this.platterGroup = platter;
    this.pulseRingOuter = pOuter;
    this.pulseRingInner = pInner;
    this.arm = svg.querySelector('.svg-tonearm-rig');

    this.buildStaticVinylDetails();
    // Measure the drawing above the water, since the water may replace its canvas.
    const measure = () =>
      Math.round(svg.getBoundingClientRect().width * Math.min(2, window.devicePixelRatio));
    this.size = measure();
    new ResizeObserver(() => {
      if (this.size === measure()) return;
      this.size = measure();
      this.refresh();
    }).observe(svg);
    this.bindPointerInteractions();
  }

  private buildStaticVinylDetails(): void {
    const groovesLayer = this.svg.querySelector<SVGGElement>('#vinyl-grooves-layer');
    const strobeLayer = this.svg.querySelector<SVGGElement>('#strobe-dots-layer');

    if (groovesLayer) {
      const frag = document.createDocumentFragment();
      // Crisp concentric vinyl micro-grooves inside the turntable platter (R = 264..368)
      for (let r = 265; r <= 368; r += 4.5) {
        const isTrackDivider = Math.abs(r - 287.5) < 1 || Math.abs(r - 310) < 1 || Math.abs(r - 332.5) < 1 || Math.abs(r - 355) < 1;
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', '0');
        circle.setAttribute('cy', '0');
        circle.setAttribute('r', fmt(r));
        circle.setAttribute('fill', 'none');
        circle.setAttribute(
          'stroke',
          isTrackDivider ? 'rgba(255, 204, 128, 0.34)' : 'rgba(255, 198, 136, 0.1)',
        );
        circle.setAttribute('stroke-width', isTrackDivider ? '1.4' : '0.75');
        frag.appendChild(circle);
      }

      // Rotating warm golden groove glint arcs so platter rotation reads cleanly & tangibly
      const glintRadii = [278, 300, 322, 344, 362];
      glintRadii.forEach((r, idx) => {
        for (let k = 0; k < 2; k++) {
          const startDeg = idx * 42 + k * 180;
          const endDeg = startDeg + 28;
          const a0 = startDeg * DEG2RAD;
          const a1 = endDeg * DEG2RAD;
          const arc = document.createElementNS(SVG_NS, 'path');
          arc.setAttribute(
            'd',
            `M ${fmt(Math.cos(a0) * r)} ${fmt(Math.sin(a0) * r)} A ${r} ${r} 0 0 1 ${fmt(Math.cos(a1) * r)} ${fmt(Math.sin(a1) * r)}`,
          );
          arc.setAttribute('fill', 'none');
          arc.setAttribute('stroke', 'rgba(255, 222, 156, 0.32)');
          arc.setAttribute('stroke-width', '1.6');
          arc.setAttribute('stroke-linecap', 'round');
          frag.appendChild(arc);
        }
      });
      groovesLayer.appendChild(frag);
    }

    if (strobeLayer) {
      const frag = document.createDocumentFragment();
      const count = 90;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const isMajor = i % 3 === 0;
        const r = 381;
        const cx = Math.cos(angle) * r;
        const cy = Math.sin(angle) * r;
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', fmt(cx));
        dot.setAttribute('cy', fmt(cy));
        dot.setAttribute('r', isMajor ? '2.2' : '1.25');
        dot.setAttribute(
          'fill',
          isMajor ? 'rgba(72, 26, 20, 0.82)' : 'rgba(72, 26, 20, 0.44)',
        );
        frag.appendChild(dot);
      }
      strobeLayer.appendChild(frag);
    }
  }

  private getPointerPolar(ev: PointerEvent): { r: number; angleRad: number } {
    const rect = this.svg.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = ev.clientX - cx;
    const dy = ev.clientY - cy;
    const scale = 1200 / Math.min(rect.width, rect.height);
    return {
      r: Math.hypot(dx, dy) * scale,
      angleRad: Math.atan2(dy, dx),
    };
  }

  private bindPointerInteractions(): void {
    this.svg.addEventListener('pointermove', (ev) => {
      const { r, angleRad } = this.getPointerPolar(ev);
      const onWater = r > 394 && r <= 588;
      this.wake = onWater ? { x: Math.cos(angleRad) * r, y: Math.sin(angleRad) * r } : undefined;
      if (onWater && ev.pointerId === this.waterPointer) this.touchWater(r, angleRad);

      if (ev.pointerId === this.dragPointer) {
        const elapsed = Math.max(.001, (ev.timeStamp - this.dragTime) / 1000);
        this.dragTime = ev.timeStamp;
        let delta = angleRad - this.dragLastAngleRad;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        // A stroke passing through the spindle has no meaningful angle.
        if (r < 90) delta = 0;
        const deltaDeg = delta / DEG2RAD;
        this.turn(deltaDeg);
        this.dragVelocityDeg = Math.max(-140, Math.min(140, deltaDeg / elapsed));
        this.dragLastAngleRad = angleRad;
        this.callbacks.onScratch(delta / (2 * Math.PI), elapsed);
        this.refresh();
      }
    });

    this.svg.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || this.dragPointer !== null) return;
      const { r, angleRad } = this.getPointerPolar(ev);
      this.stirRest();
      if (this.rafId !== null && r > 394 && r <= 588 && this.waterPointer === null) {
        this.waterPointer = ev.pointerId;
        this.lastPlace = -1;
        this.svg.setPointerCapture(ev.pointerId);
        this.touchWater(r, angleRad);
      }
      // Direct turntable vinyl platter scrub inside the turntable rim (R = 258..392)
      if (r >= 258 && r <= 394) {
        this.dragPointer = ev.pointerId;
        this.dragTime = ev.timeStamp;
        this.dragLastAngleRad = angleRad;
        this.dragVelocityDeg = 0;
        this.svg.setPointerCapture(ev.pointerId);
        this.svg.classList.add('is-scrubbing');
        this.callbacks.onGrab();
      }
    });

    const endDrag = (ev: PointerEvent) => {
      if (this.dragPointer === ev.pointerId) this.releaseRecord();
      if (this.waterPointer === ev.pointerId) this.waterPointer = null;
      // A finger leaves the water when it lifts. A mouse still hovers there.
      if (ev.pointerType !== 'mouse') this.wake = undefined;
    };

    this.svg.addEventListener('pointerup', endDrag);
    this.svg.addEventListener('pointercancel', endDrag);
    this.svg.addEventListener('lostpointercapture', endDrag);
    window.addEventListener('blur', () => this.releaseRecord());
    this.svg.addEventListener('pointerleave', () => {
      this.wake = undefined;
    });
  }

  /** Each of the eight places around the ring answers with its own note, deep beside the record and high at the bank. */
  private touchWater(r: number, angleRad: number) {
    const place = (Math.round(angleRad * PLACES / (2 * Math.PI)) + PLACES) % PLACES;
    const depth = Math.max(0, Math.min(DEPTHS - 1, Math.floor((r - 394) / 194 * DEPTHS)));
    const spot = place * DEPTHS + depth;
    if (spot === this.lastPlace) return;
    const first = this.lastPlace < 0;
    this.lastPlace = spot;
    this.water.send(['splash', Math.cos(angleRad) * r, Math.sin(angleRad) * r, first ? 1.7 : 1]);
    if (!this.isPlaying) return;
    this.callbacks.onSplash?.(place, depth);
    this.light(place);
  }

  /** Touched places keep glowing. Eight of them close the circle, and then it starts again. */
  private light(place: number) {
    if (this.lit.has(place) || this.waterBeat - this.closedAt < 6) return;
    this.lit.add(place);
    this.water.send(['lamp', place]);
    if (this.lit.size < PLACES) return;
    this.lit.clear();
    this.closedAt = this.waterBeat;
    this.water.send(['close']);
    this.callbacks.onCircle?.();
  }

  /** Free the stuck record, starting where it was touched. Returns whether it was stuck at all. */
  public loosen(ev?: PointerEvent): boolean {
    if (this.stuckFor === undefined) return false;
    this.stuckFor = undefined;
    const { r, angleRad } = ev ? this.getPointerPolar(ev) : { r: 0, angleRad: 0 };
    // A touch elsewhere on the page frees the nearest edge of the ring.
    const reach = Math.min(r, 588);
    this.water.send(ev
      ? ['loosen', Math.cos(angleRad) * reach, Math.sin(angleRad) * reach]
      : ['loosen', NEEDLE.x, NEEDLE.y]);
    return true;
  }

  /** Let the river take on a feeling for a while, starting where the word fell in. */
  public feel(index: number, x: number, y: number): void {
    this.water.send(['feel', index]);
    this.water.send(['splash', x, y, 2]);
    this.stirRest();
    this.refresh();
  }

  /** Any touch on the resting water is worth one more breath. */
  private stirRest(): void {
    if (this.isPlaying || this.reducedMotion) return;
    if (this.restFor > REST_SECONDS - BREATH_SECONDS) this.restFor -= BREATH_SECONDS;
    this.run();
  }

  private turn(degrees: number) {
    this.platterDeg = (this.platterDeg + degrees) % 360;
    this.spin += degrees / 360;
  }

  private releaseRecord() {
    const pointer = this.dragPointer;
    if (pointer === null) return;
    this.dragPointer = null;
    this.spinBoostVel = this.isPlaying && performance.now() - this.dragTime < 85
      ? this.dragVelocityDeg * .55 : 0;
    this.svg.classList.remove('is-scrubbing');
    if (this.svg.hasPointerCapture(pointer)) this.svg.releasePointerCapture(pointer);
    this.callbacks.onRelease();
  }

  public start(): void {
    if (this.isPlaying) this.run();
  }

  /** Repaint after a change while no animation is running. */
  private refresh(): void {
    if (this.rafId === null) this.renderFrame(0);
  }

  private run(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min((now - this.lastTs) / 1000, 0.25));
      this.lastTs = now;
      this.renderFrame(dt);
      const resting = !this.isPlaying && this.restFor >= REST_SECONDS;
      this.rafId = resting ? null : requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public setChoreography(next: ChoreographyId, withCueImpulse = true): void {
    this.releaseRecord();
    this.currentChoreo = next;
    if (this.isPlaying && withCueImpulse && !this.reducedMotion) {
      this.spinBoostVel = Math.min(this.spinBoostVel + 52, 78);
    }
    this.stirRest();
    this.refresh();
  }

  public setPlaying(playing: boolean): void {
    this.releaseRecord();
    this.isPlaying = playing;
    this.restFor = 0;
    if (!playing) this.spinBoostVel = 0;
    if (playing || !this.reducedMotion) {
      this.run();
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  /** The music has stopped and the water breathes. */
  public isResting(): boolean {
    return !this.isPlaying && !this.reducedMotion;
  }

  public setSpeed(rpm: 33 | 45): void {
    this.speedMode = rpm;
    if (this.isPlaying && !this.reducedMotion) {
      this.spinBoostVel += rpm === 45 ? 18 : -10;
    }
  }

  public getSpeed(): 33 | 45 {
    return this.speedMode;
  }

  /** While the record is stuck it turns a little and falls back into the same groove. */
  private skip(dt: number, bpm: number) {
    if (this.stuckFor === undefined || !this.isPlaying || this.dragPointer !== null) return;
    const loops = Math.floor(this.stuckFor / LOOP_SECONDS);
    this.stuckFor += dt;
    if (this.stuckFor > LOOSEN_AFTER) this.loosen();
    else if (Math.floor(this.stuckFor / LOOP_SECONDS) > loops) {
      this.turn(-bpm / 88 * 11.5 * LOOP_SECONDS);
      this.arm?.animate([{ translate: '0 0' }, { translate: '7px -6px' }, { translate: '0 0' }], 190);
    }
  }

  /** Follow the music while it plays. Without it the water breathes on its own, slower and slower. */
  private breathe(dt: number, sync: MusicSyncState): number {
    this.waterBeat += sync.beatFloat - (this.lastBeat ?? sync.beatFloat);
    this.lastBeat = sync.beatFloat;
    const resting = !this.isPlaying && !this.reducedMotion;
    this.rest += ((resting ? 1 : 0) - this.rest) * (1 - Math.exp(-dt / (resting ? 1.6 : .5)));
    if (resting) {
      this.restFor += dt;
      const calm = Math.min(1, (REST_SECONDS - this.restFor) / 6);
      this.waterBeat += dt * sync.bpm / 60 * (.28 + .72 * Math.exp(-this.restFor / 1.2)) * Math.max(0, calm);
    }
    const chest = (1 - Math.cos(this.restFor / BREATH_SECONDS * 2 * Math.PI)) / 2;
    return sync.phraseBreath + (chest - sync.phraseBreath) * this.rest;
  }

  private renderFrame(dt: number): void {
    const sync = this.callbacks.sampleSync();

    // The platter coasts to a stop and picks up speed again. It never freezes in place.
    this.drive += ((this.isPlaying ? 1 : 0) - this.drive) * (1 - Math.exp(-dt / (this.isPlaying ? .3 : .7)));
    if (this.dragPointer === null) {
      const baseDegPerSec = (sync.bpm / 88) * 11.5;
      this.turn((baseDegPerSec * this.drive + this.spinBoostVel) * dt);
    }
    this.skip(dt, sync.bpm);
    const breath = this.breathe(dt, sync);

    this.spinBoostVel *= Math.exp(-3.4 * dt);
    if (Math.abs(this.spinBoostVel) < 0.02) this.spinBoostVel = 0;

    this.platterGroup.setAttribute('transform', `rotate(${this.platterDeg.toFixed(2)})`);

    for (const { pulse, strength, place = 0, pitch } of sync.hits) {
      if (pulse === 'kick') this.water.send(['ring', strength]);
      if (pulse === 'melody') {
        // High notes fall into the water further from the record.
        const across = Math.min(.88, Math.max(.12, (pitch - 52) / 36));
        this.water.send(['drop', (place + (pitch % 5 - 2) * .09) / PLACES, across, strength]);
      }
    }
    this.water.draw({
      size: this.size, beat: this.waterBeat, spin: this.spin, mood: this.currentChoreo,
      breath, accent: sync.accentPulse, rest: this.rest,
      pointer: this.rafId === null ? undefined : this.wake, still: this.rafId === null,
    });

    // Beat-synchronized vinyl rings inside the turntable platter
    const outerR = 340 + sync.kickPulse * 10 + sync.melodyPulse * 4;
    const innerR = 280 + sync.kickPulse * 7 + sync.accentPulse * 4;
    this.pulseRingOuter.setAttribute('r', fmt(outerR));
    this.pulseRingOuter.setAttribute(
      'stroke-opacity',
      (0.28 + sync.kickPulse * 0.45 + sync.melodyPulse * 0.16).toFixed(2),
    );
    this.pulseRingInner.setAttribute('r', fmt(innerR));
    this.pulseRingInner.setAttribute(
      'stroke-opacity',
      (0.28 + sync.accentPulse * 0.42 + sync.kickPulse * 0.2).toFixed(2),
    );

    this.callbacks.onPulse?.(sync);
  }
}
