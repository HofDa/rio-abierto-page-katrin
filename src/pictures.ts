/** Where a piece lies within the picture of a feeling, measured from the middle of the picture. */
export interface Spot {
  feeling: number;
  /** As seen on the screen, so that the moon stands upright wherever it lies on the ring. */
  x: number;
  y: number;
  /** Along the ring and out from the record. */
  along: number;
  across: number;
  distance: number;
  angle: number;
  /** The gilded line between two pictures. */
  edge: boolean;
}

interface Picture {
  /** Whether the courses run in circles around the middle, like in a medallion. */
  round: boolean;
  /** The shade of a piece within the feeling's own colours, from 0 to 1. */
  shade(spot: Spot, beat: number): number;
}

const zigzag = (at: number) => Math.abs(at - 2 * Math.floor(at / 2) - 1);
const fade = (from: number, to: number, at: number) => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** One moving mosaic for each feeling, in the order of FEELINGS. */
export const PICTURES: Picture[] = [
  // Tired: a crescent moon over slow, dark water.
  {
    round: true,
    shade({ x, y, along, across, distance }, beat) {
      const water = .19 + .14 * Math.sin(across / 14 + 1.3 * Math.sin(along / 58 + beat * .3) - beat * .55);
      if (distance > 72) return water + .24 * (1 - fade(72, 118, distance)) * (.7 + .3 * Math.sin(beat * .8));
      return Math.hypot(x - 32, y + 16) > 58 ? .68 : .07 + .05 * Math.sin(beat * .8);
    },
  },
  // Restless: jagged stripes that cannot keep still.
  {
    round: false,
    shade({ along, across }, beat) {
      const push = beat * .62 + .22 * Math.sin(beat * 5);
      const stripe = (across + 52 * zigzag(along / 70)) / 98 - push;
      const at = stripe - Math.floor(stripe);
      return at < .3 ? 1 : at < .52 ? .84 : at < .68 ? .67 : at < .86 ? .08 : .32;
    },
  },
  // Curious: a spiral that draws the eye in.
  {
    round: true,
    shade({ distance, angle }, beat) {
      if (distance < 17) return .98;
      const arms = Math.cos(2 * angle + distance / 15.5 - beat * 1.25);
      return .48 + .38 * Math.sign(arms) * Math.abs(arms) ** .6 - .12 * fade(90, 280, distance);
    },
  },
  // Happy: a sun whose rays turn and stretch.
  {
    round: true,
    shade({ distance, angle }, beat) {
      if (distance < 34) return .85;
      if (distance < 48) return .7;
      if (distance < 63) return 1;
      const reach = 205 + 50 * Math.sin(beat * 1.1 + Math.cos(angle) * 2);
      if (Math.cos(10 * angle - beat * .45) > -.05) {
        return distance < reach ? .72 + .12 * fade(70, 130, distance) : distance < reach + 34 ? 1 : .34;
      }
      return .17 + .2 * fade(80, 290, distance);
    },
  },
  // Calm: rings that open from a single drop.
  {
    round: true,
    shade({ distance }, beat) {
      if (distance < 17) return .72;
      return .38 + (.32 * Math.cos(distance / 13.5 - beat * .95) + .03) * (1 - .7 * fade(80, 300, distance));
    },
  },
];
