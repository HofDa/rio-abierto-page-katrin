import { MosaicRing, type WaterFrame } from './mosaic';

// Keep just the newest pending frame. A slow tile renderer must never build up
// a queue of old gestures or hold up input, hand animation or the audio clock.
export class Water {
  private worker?: Worker;
  private ring?: MosaicRing;
  private latest?: WaterFrame;
  private inFlight?: WaterFrame;

  constructor(private canvas: HTMLCanvasElement, private pairs: number) {
    if (typeof Worker !== 'undefined' && canvas.transferControlToOffscreen) {
      try {
        this.worker = new Worker(new URL('./water.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = () => {
          const finished = this.inFlight;
          this.inFlight = undefined;
          if (this.latest && this.latest !== finished) this.draw(this.latest);
        };
        this.worker.onerror = () => this.fallback();
        const surface = canvas.transferControlToOffscreen();
        this.worker.postMessage({ surface, pairs }, [surface]);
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
    this.ring = new MosaicRing(this.pairs);
    if (this.latest) this.draw(this.latest);
  }

  draw(frame: WaterFrame): void {
    this.latest = frame;
    if (this.worker) {
      if (!this.inFlight) {
        this.inFlight = frame;
        this.worker.postMessage({ frame });
      }
    } else {
      this.ring?.render(this.canvas.getContext('2d')!, frame);
    }
  }

  splash(x: number, y: number): void {
    if (this.worker) this.worker.postMessage({ x, y });
    else this.ring?.splash(x, y);
  }
}
