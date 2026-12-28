import type { Painter } from './painter';
import type { River, WaterFrame } from './river';

export type WaterEvent =
  | [kind: 'drop', turn: number, across: number, strength: number]
  | [kind: 'ring', strength: number]
  | [kind: 'splash', x: number, y: number, strength: number]
  | [kind: 'depict']
  | [kind: 'lean', feeling: number]
  | [kind: 'loosen', x: number, y: number]
  | [kind: 'lamp', place: number]
  | [kind: 'close']
  | [kind: 'feel', index: number];

// Keep just the newest pending frame. A slow tile renderer must never build up
// a queue of old frames or hold up input, the record or the audio clock.
export class Water {
  private canvas: HTMLCanvasElement;
  private worker?: Worker;
  private river?: River;
  private paint?: Painter;
  private queued: WaterEvent[] = [];
  private latest?: WaterFrame;
  private inFlight?: WaterFrame;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    if (typeof Worker !== 'undefined' && canvas.transferControlToOffscreen) {
      try {
        this.worker = new Worker(new URL('./water.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = () => {
          this.canvas.classList.add('is-painted');
          const finished = this.inFlight;
          this.inFlight = undefined;
          if (this.latest && this.latest !== finished) this.draw(this.latest);
        };
        this.worker.onerror = () => this.fallback();
        const surface = canvas.transferControlToOffscreen();
        this.worker.postMessage({ surface }, [surface]);
        return;
      } catch {
        // Some embedded browsers expose the API but block worker creation.
      }
    }
    this.fallback();
  }

  private fallback(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = undefined;
      // A transferred canvas cannot be reused on the main thread.
      const replacement = this.canvas.cloneNode() as HTMLCanvasElement;
      this.canvas.replaceWith(replacement);
      this.canvas = replacement;
    }
    // Load the main-thread renderer only when OffscreenCanvas/Worker is unavailable.
    void Promise.all([import('./river'), import('./painter')]).then(([{ River }, { createPainter }]) => {
      if (this.river) return;
      this.river = new River();
      this.paint = createPainter(this.canvas, this.river);
      for (const event of this.queued) this.apply(event);
      this.queued = [];
      if (this.latest) this.draw(this.latest);
    });
  }

  private apply([kind, ...values]: WaterEvent): void {
    if (this.river) (this.river[kind] as (...args: number[]) => void)(...values);
  }

  draw(frame: WaterFrame): void {
    this.latest = frame;
    if (this.worker) {
      if (!this.inFlight) {
        this.inFlight = frame;
        this.worker.postMessage({ frame });
      }
    } else if (this.river && this.paint) {
      this.river.update(frame);
      this.paint(frame.size);
      this.canvas.classList.add('is-painted');
    }
  }

  send(event: WaterEvent): void {
    if (this.worker) this.worker.postMessage({ event });
    else if (this.river) this.apply(event);
    else this.queued.push(event);
  }
}
