import type { MusicSyncState } from './audio';
import type { ChoreographyId } from './data/content';
import { FEELINGS } from './feelings';
import { Water } from './water';

const PLACES = 8;
/** Depths of the water: beside the record, in the middle and at the far bank. */
const DEPTHS = 3;
/** Where the needle comes down. */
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
  /** A new bar of the music begins. */
  onBar?: () => void;
  /** Once for every frame, with what is sounding in it and the stillness breath (0 while playing). */
  onFrame?: (sync: MusicSyncState, restBreath: number) => void;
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
  private rim: SVGGElement;
  private vinylSpin: SVGGElement | null;
  private cuePinsLayer: SVGGElement | null = null;
  private water: Water;
  private size = 0;
  private callbacks: TurntableCallbacks;

  private rafId: number | null = null;
  private stillTimer: ReturnType<typeof setInterval> | null = null;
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

  /** The ring shows the pictures of the feelings, and the record waits for an answer. */
  private asking = true;
  /** How much of its speed the platter has, from standing still to 1. */
  private drive = 1;
  private restFor = 0;
  private rest = 0;
  private lastBeat?: number;
  private lastBar = 0;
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
    this.drive = 0;

    const rim = svg.querySelector<SVGGElement>('#strobe-dots-layer');
    const water = svg.parentElement?.querySelector<HTMLCanvasElement>('.mosaic-ring');
    if (!water || !rim) {
      throw new Error('Missing required turntable SVG layers');
    }

    this.water = new Water(water);
    this.water.send(['depict']);
    this.rim = rim;
    this.vinylSpin = svg.querySelector<SVGGElement>('#vinyl-spin-layer');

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
      groovesLayer.appendChild(frag);
    }

    const dots = document.createDocumentFragment();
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
      dots.appendChild(dot);
    }
    this.rim.appendChild(dots);

    // Subtle specular arcs and index marks on the vinyl itself so hand-turning feels physical.
    if (this.vinylSpin) {
      const spinFrag = document.createDocumentFragment();
      for (const [r, startDeg, spanDeg, opacity, width] of [
        [338, -28, 34, 0.16, 18],
        [338, 152, 34, 0.14, 18],
        [356, 36, 18, 0.11, 5],
        [318, 216, 18, 0.1, 5],
      ] as const) {
        const a0 = startDeg * DEG2RAD, a1 = (startDeg + spanDeg) * DEG2RAD;
        const arc = document.createElementNS(SVG_NS, 'path');
        arc.setAttribute(
          'd',
          `M ${fmt(Math.cos(a0) * r)} ${fmt(Math.sin(a0) * r)} A ${r} ${r} 0 0 1 ${fmt(Math.cos(a1) * r)} ${fmt(Math.sin(a1) * r)}`,
        );
        arc.setAttribute('fill', 'none');
        arc.setAttribute('stroke', `rgba(255, 224, 174, ${opacity})`);
        arc.setAttribute('stroke-width', String(width));
        arc.setAttribute('stroke-linecap', 'round');
        spinFrag.appendChild(arc);
      }
      for (const deg of [0, 180]) {
        const a = deg * DEG2RAD;
        const tick = document.createElementNS(SVG_NS, 'line');
        tick.setAttribute('x1', fmt(Math.cos(a) * 314));
        tick.setAttribute('y1', fmt(Math.sin(a) * 314));
        tick.setAttribute('x2', fmt(Math.cos(a) * 366));
        tick.setAttribute('y2', fmt(Math.sin(a) * 366));
        tick.setAttribute('stroke', 'rgba(255, 224, 174, 0.22)');
        tick.setAttribute('stroke-width', '1.4');
        spinFrag.appendChild(tick);
      }
      this.vinylSpin.appendChild(spinFrag);
      this.cuePinsLayer = document.createElementNS(SVG_NS, 'g');
      this.cuePinsLayer.setAttribute('class', 'cue-pins');
      this.vinylSpin.appendChild(this.cuePinsLayer);
    }
  }

  /** Show colored brass cue pinheads directly on the spinning vinyl groove. */
  public setCuePins(angles: (number | null)[]): void {
    if (!this.cuePinsLayer) return;
    const colors = ['#ff6b4a', '#ffca3a', '#3ed9b2'];
    const radii = [322, 340, 358];
    const frag = document.createDocumentFragment();
    angles.forEach((deg, i) => {
      if (deg === null) return;
      const a = deg * DEG2RAD;
      const x = Math.cos(a) * radii[i], y = Math.sin(a) * radii[i];
      const pin = document.createElementNS(SVG_NS, 'circle');
      pin.setAttribute('cx', fmt(x));
      pin.setAttribute('cy', fmt(y));
      pin.setAttribute('r', '7.5');
      pin.setAttribute('fill', colors[i]);
      pin.setAttribute('stroke', '#fff3d6');
      pin.setAttribute('stroke-width', '2.4');
      frag.appendChild(pin);
    });
    this.cuePinsLayer.replaceChildren(frag);
    this.refresh();
  }

  /** Throw a vivid radial shockwave across the mosaic ring (e.g., Siren, Hot Cue, Drum Pad). */
  public shockwave(strength = 1.15): void {
    this.water.send(['ring', strength]);
    if (this.rafId === null) this.refresh();
  }

  /** Where a hand is. The record ends at its rim, or further out where that would be too narrow for a finger. */
  private getPointerPolar(ev: PointerEvent): { r: number; angleRad: number; rim: number } {
    const rect = this.svg.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = ev.clientX - cx;
    const dy = ev.clientY - cy;
    const scale = 1200 / Math.min(rect.width, rect.height);
    return {
      r: Math.hypot(dx, dy) * scale,
      angleRad: Math.atan2(dy, dx),
      rim: Math.max(394, 304 + 40 * scale),
    };
  }

  private bindPointerInteractions(): void {
    this.svg.addEventListener('pointermove', (ev) => {
      const { r, angleRad, rim } = this.getPointerPolar(ev);
      const onWater = r > rim && r <= 588;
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
      const { r, angleRad, rim } = this.getPointerPolar(ev);
      this.stirRest();
      if (r > rim && r <= 588 && this.waterPointer === null) {
        this.waterPointer = ev.pointerId;
        this.lastPlace = -1;
        this.svg.setPointerCapture(ev.pointerId);
        this.touchWater(r, angleRad);
      }
      if (r >= 258 && r <= rim) {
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
    if (this.rafId === null) this.refresh();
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

  /** A hand is over the picture of this feeling, or over none of them. */
  public lean(feeling: number): void {
    this.water.send(['lean', feeling]);
    this.refresh();
  }

  /** Bring the five feeling medallions back onto the ring. */
  public depict(): void {
    this.releaseRecord();
    this.asking = true;
    this.lit.clear();
    this.water.send(['depict']);
    this.refresh();
  }

  /** The pictures come loose, turn into the river and take the record along. */
  public open({ x, y } = NEEDLE): void {
    if (!this.asking) return;
    this.asking = false;
    this.water.send(['loosen', x, y]);
    this.stirRest();
    this.refresh();
  }

  /** The visitor's feeling breaks out of its picture and fills the whole river for a while. */
  public feel(feeling: number): void {
    const angle = FEELINGS[feeling].turn * 2 * Math.PI;
    const place = { x: 492 * Math.cos(angle), y: 492 * Math.sin(angle) };
    this.water.send(['feel', feeling]);
    this.open(place);
    this.water.send(['splash', place.x, place.y, 2]);
  }

  /** Any touch on the resting water is worth one more breath. */
  private stirRest(): void {
    if (this.isPlaying || this.reducedMotion) return;
    if (this.restFor > REST_SECONDS - BREATH_SECONDS) this.restFor -= BREATH_SECONDS;
    this.run();
  }

  /** Turning to another card gives the record a little push, forwards or backwards. */
  public nudge(direction: number): void {
    if (this.isPlaying && !this.reducedMotion) this.spinBoostVel = direction > 0 ? 46 : -70;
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
    if (this.reducedMotion) {
      this.refresh();
      this.syncStillAudio();
      return;
    }
    if (this.isPlaying) this.run();
  }

  /** Keep the audio sync clock ticking quietly when reduced motion skips continuous canvas frames. */
  private syncStillAudio(): void {
    if (!this.reducedMotion) return;
    if (this.isPlaying && this.stillTimer === null) {
      this.stillTimer = setInterval(() => {
        const sync = this.callbacks.sampleSync();
        this.callbacks.onFrame?.(sync, 0);
      }, 90);
    } else if (!this.isPlaying && this.stillTimer !== null) {
      clearInterval(this.stillTimer);
      this.stillTimer = null;
    }
  }

  /** Repaint after a change while no animation is running. */
  private refresh(): void {
    if (this.rafId === null) this.renderFrame(0);
  }

  private run(): void {
    if (this.reducedMotion) {
      this.refresh();
      return;
    }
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
    if (this.reducedMotion) {
      this.syncStillAudio();
      this.refresh();
      return;
    }
    this.run();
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
    if (this.lastBar - sync.barPhase > .5 && this.isPlaying && this.dragPointer === null && !this.reducedMotion) this.callbacks.onBar?.();
    this.lastBar = sync.barPhase;

    // The platter coasts to a stop and picks up speed again. It never freezes in place.
    const turning = this.isPlaying && !this.asking && !this.reducedMotion;
    this.drive += ((turning ? 1 : 0) - this.drive) * (1 - Math.exp(-dt / (turning ? .3 : .7)));
    if (sync.spun !== undefined) this.turn(sync.spun * 360);
    else if (this.dragPointer === null) {
      const baseDegPerSec = (sync.bpm / 88) * 11.5;
      this.turn((baseDegPerSec * this.drive + this.spinBoostVel) * dt);
    }
    const breath = this.breathe(dt, sync);
    this.callbacks.onFrame?.(sync, this.rest > 0.02 ? breath * this.rest : 0);
    if (sync.landed) {
      this.water.send(['close']);
      if (!this.reducedMotion) this.spinBoostVel = 120;
    }

    this.spinBoostVel *= Math.exp(-3.4 * dt);
    if (Math.abs(this.spinBoostVel) < 0.02) this.spinBoostVel = 0;

    const rot = `rotate(${this.platterDeg.toFixed(2)})`;
    this.rim.setAttribute('transform', rot);
    this.vinylSpin?.setAttribute('transform', rot);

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
      breath, accent: Math.max(sync.accentPulse, sync.chopStrobe * .95), rest: this.rest,
      pointer: this.rafId === null ? undefined : this.wake, still: this.rafId === null,
    });
  }
}
