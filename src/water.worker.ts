import { createPainter, type Painter } from './painter';
import { River, type WaterFrame } from './river';
import type { WaterEvent } from './water';

type WaterMessage = { surface: OffscreenCanvas } | { frame: WaterFrame } | { event: WaterEvent };

const river = new River();
let paint: Painter;

self.onmessage = ({ data }: MessageEvent<WaterMessage>) => {
  if ('surface' in data) {
    paint = createPainter(data.surface, river);
  } else if ('frame' in data) {
    river.update(data.frame);
    paint(data.frame.size);
    self.postMessage(data.frame.beat);
  } else {
    const [kind, ...values] = data.event;
    (river[kind] as (...args: number[]) => void)(...values);
  }
};
