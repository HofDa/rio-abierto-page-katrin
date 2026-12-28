import { Water } from './water';
import type { MusicSyncState } from './audio';
import type { ChoreographyId } from './data/content';
import { dance, greeting, moveHand, type HandMotion } from './dance';
import { makeHand, drawHand } from './hand-art';

const PAIR_COUNT = 8;
const DEG2RAD = Math.PI / 180;
const SVG_NS = 'http://www.w3.org/2000/svg';

function fmt(n: number): string {
  return n.toFixed(1);
}

export interface TurntableCallbacks {
  sampleSync: () => MusicSyncState;
  onPulse?: (sync: MusicSyncState) => void;
  onSplash?: (pair: number) => void;
  onGrab: () => void;
  onScratch: (turns: number, elapsed: number) => void;
  onRelease: () => void;
}

export class TurntableHandsEngine {
  private svg: SVGSVGElement;
  private platterGroup: SVGGElement;
  private ctx: CanvasRenderingContext2D;
  private pulseRingOuter: SVGCircleElement;
  private pulseRingInner: SVGCircleElement;
  private ring: Water;
  private beat = 0;
  private callbacks: TurntableCallbacks;

  private motion: HandMotion[] = [];
  private hands: ReturnType<typeof makeHand>[] = [];
  private rafId: number | null = null;
  private lastTs = 0;

  private isPlaying = true;
  private speedMode: 33 | 45 = 33;
  private reducedMotion = false;

  private platterDeg = -12;
  private spinBoostVel = 0;
  private currentChoreo: ChoreographyId = 'apertura';
  private transition = 1;

  private greetings: number[] = [];
  private pointerActive = false;
  private pointerAngleRad = 0;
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
    }

    const platter = svg.querySelector<SVGGElement>('#turntable-platter-rotator');
    const pOuter = svg.querySelector<SVGCircleElement>('#vinyl-pulse-outer');
    const pInner = svg.querySelector<SVGCircleElement>('#vinyl-pulse-inner');
    const water = svg.parentElement?.querySelector<HTMLCanvasElement>('.mosaic-ring');
    const canvas = svg.parentElement?.querySelector<HTMLCanvasElement>('.dancing-hands');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !water || !ctx || !platter || !pOuter || !pInner) {
      throw new Error('Missing required turntable SVG layers');
    }

    this.ring = new Water(water, PAIR_COUNT);
    this.platterGroup = platter;
    this.ctx = ctx;
    this.pulseRingOuter = pOuter;
    this.pulseRingInner = pInner;

    this.buildStaticVinylDetails();
    const resize = () => {
      const size = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio));
      if (canvas.width === size && canvas.height === size) return;
      canvas.width = canvas.height = size;
      ctx.setTransform(size / 1200, 0, 0, size / 1200, size / 2, size / 2);
      if (this.hands.length) this.paint();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
    this.bindPointerInteractions();

    this.renderFrame(0.016);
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

  private paint(): void {
    this.ring.draw({
      size: this.ctx.canvas.width,
      beat: this.beat,
      tips: this.isPlaying ? this.hands.map(h => ({ x: h.tipX, y: h.tipY, glow: h.glow })) : [],
    });
    this.ctx.clearRect(-600, -600, 1200, 1200);
    for (const hand of this.hands) drawHand(this.ctx, hand);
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
      this.pointerAngleRad = angleRad;
      this.pointerActive = r > 360 && r < 625;

      if (ev.pointerId === this.dragPointer) {
        const elapsed = Math.max(.001, (ev.timeStamp - this.dragTime) / 1000);
        this.dragTime = ev.timeStamp;
        let delta = angleRad - this.dragLastAngleRad;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        // A stroke passing through the spindle has no meaningful angle.
        if (r < 90) delta = 0;
        const deltaDeg = delta / DEG2RAD;
        this.platterDeg = (this.platterDeg + deltaDeg) % 360;
        if (!this.isPlaying) this.platterGroup.setAttribute('transform', `rotate(${this.platterDeg})`);
        this.dragVelocityDeg = Math.max(-140, Math.min(140, deltaDeg / elapsed));
        this.dragLastAngleRad = angleRad;
        this.callbacks.onScratch(delta / (2 * Math.PI), elapsed);
      }
    });

    this.svg.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || this.dragPointer !== null) return;
      const { r, angleRad } = this.getPointerPolar(ev);
      if (this.isPlaying && r > 394 && r <= 588) {
        this.ring.splash(Math.cos(angleRad) * r, Math.sin(angleRad) * r);
        const pair = (Math.round(angleRad * PAIR_COUNT / (2 * Math.PI)) + PAIR_COUNT) % PAIR_COUNT;
        this.greetings[pair] = this.beat;
        this.callbacks.onSplash?.(pair);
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
    };

    this.svg.addEventListener('pointerup', endDrag);
    this.svg.addEventListener('pointercancel', endDrag);
    this.svg.addEventListener('lostpointercapture', endDrag);
    window.addEventListener('blur', () => this.releaseRecord());
    this.svg.addEventListener('pointerleave', () => {
      this.pointerActive = false;
    });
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
    if (!this.isPlaying || this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min((now - this.lastTs) / 1000, 0.25));
      this.lastTs = now;
      this.renderFrame(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public setChoreography(next: ChoreographyId, withCueImpulse = true): void {
    this.releaseRecord();
    if (next !== this.currentChoreo) {
      this.currentChoreo = next;
      this.transition = 0;
    }
    if (this.isPlaying && withCueImpulse && !this.reducedMotion) {
      this.spinBoostVel = Math.min(this.spinBoostVel + 52, 78);
    }
    if (!this.isPlaying) {
      this.transition = 1;
      this.renderFrame(0);
    }
  }

  public setPlaying(playing: boolean): void {
    this.releaseRecord();
    this.isPlaying = playing;
    if (playing) {
      this.start();
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.spinBoostVel = 0;
    }
  }

  public getPlaying(): boolean {
    return this.isPlaying;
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

  private renderFrame(dt: number): void {
    const sync = this.callbacks.sampleSync();

    if (this.isPlaying && this.dragPointer === null) {
      const baseDegPerSec = (sync.bpm / 88) * 11.5;
      this.platterDeg = (this.platterDeg + (baseDegPerSec + this.spinBoostVel) * dt) % 360;
    }

    this.spinBoostVel *= Math.exp(-3.4 * dt);
    if (Math.abs(this.spinBoostVel) < 0.02) this.spinBoostVel = 0;

    this.platterGroup.setAttribute('transform', `rotate(${this.platterDeg.toFixed(2)})`);

    // Bring a new phrase in from the actual pose, even after rapid channel changes.
    this.transition = Math.min(1, this.transition + dt * 2);
    const step = dt * (0.18 + this.transition * 0.82);
    for (let index = 0; index < PAIR_COUNT * 2; index++) {
      const pair = Math.floor(index / 2);
      const side = index % 2 === 0 ? 1 : -1;
      const gesture = dance(this.currentChoreo, pair, side, sync);
      const target = greeting(gesture, sync.beatFloat - (this.greetings[pair] ?? -Infinity), side);
      const angle = pair * 2 * Math.PI / PAIR_COUNT + side * target.gap * DEG2RAD;
      const proximity = this.pointerActive ? Math.max(0, Math.cos(angle - this.pointerAngleRad)) ** 24 : 0;
      const motion = moveHand(this.isPlaying ? this.motion[index] : undefined, target, pair, side, sync, proximity, step);
      const hand = makeHand(motion, pair, side);
      this.motion[index] = motion;
      this.hands[index] = hand;
    }
    this.beat = sync.beatFloat;
    this.paint();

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
