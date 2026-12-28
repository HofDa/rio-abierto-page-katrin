import { MosaicRing, type WaterFrame } from './mosaic';

type WaterMessage =
  | { surface: OffscreenCanvas; pairs: number }
  | { frame: WaterFrame }
  | { x: number; y: number };

let ctx: OffscreenCanvasRenderingContext2D;
let ring: MosaicRing;

self.onmessage = ({ data }: MessageEvent<WaterMessage>) => {
  if ('surface' in data) {
    ctx = data.surface.getContext('2d')!;
    ring = new MosaicRing(data.pairs);
  } else if ('frame' in data) {
    ring.render(ctx, data.frame);
    self.postMessage(data.frame.beat);
  } else {
    ring.splash(data.x, data.y);
  }
};
