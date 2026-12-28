import type { Mood } from './river';

interface Feeling {
  water: Partial<Mood>;
  colors: string[];
  /** Pace against the usual tempo, brightness in Hz, and the weight of the drums. */
  music: { pace: number; brightness: number; drums: number };
}

const BEATS = 34;

/**
 * How strongly a feeling still shows after so many beats. It fills the river
 * at once, stays for a while, and then the current carries it away.
 */
export function feltAfter(beats: number): number {
  const gone = Math.min(1, Math.max(0, (beats / BEATS - .3) / .7));
  return 1 - gone * gone * (3 - 2 * gone);
}

/** How water and music meet a visitor. Everyone is picked up where they are. */
export const FEELINGS: Feeling[] = [
  // Tired: slow, heavy dusk water under a muffled guitar.
  {
    water: { speed: .5, width: .2, crest: .38, silk: .42, chop: .05, surge: -.2, rings: -.2, meet: 0, sway: .6 },
    colors: ['#1a2140', '#2b3d68', '#506a94', '#8b9dba', '#dccfda', '#c9a2ba', '#97769f'],
    music: { pace: .85, brightness: 1300, drums: .3 },
  },
  // Restless: short, choppy waves and strong drums.
  {
    water: { speed: 2.3, width: .36, crest: .4, silk: .3, chop: 1.05, surge: .16, rings: 1, meet: .35, sway: 1.5 },
    colors: ['#0e1c30', '#173d55', '#2a717c', '#7cb09f', '#f5e2a4', '#f27a35', '#c6322d'],
    music: { pace: 1.12, brightness: 9000, drums: 1.35 },
  },
  // Curious: streams that branch off and look around.
  {
    water: { speed: 1.4, width: .34, crest: .42, silk: .7, chop: .42, surge: 0, rings: .4, meet: .8, sway: 1.1 },
    colors: ['#142e4a', '#126a78', '#1da78a', '#a8d977', '#fff2a0', '#ffbe45', '#b35fa9'],
    music: { pace: 1.04, brightness: 14000, drums: .8 },
  },
  // Happy: bright and wide, opening with every bar.
  {
    water: { speed: 1.7, width: .4, crest: .6, silk: .6, chop: .3, surge: .46, rings: .9, meet: 0, sway: 1.3 },
    colors: ['#0f4a5e', '#118882', '#38c2a0', '#bbe69c', '#fff4ac', '#ffc02e', '#ff6546'],
    music: { pace: 1.07, brightness: 19000, drums: 1.15 },
  },
  // Calm: hardly a ripple.
  {
    water: { speed: .5, width: .3, crest: .42, silk: .5, chop: .02, surge: 0, rings: .12, meet: 0, sway: .5 },
    colors: ['#113044', '#1b5b6f', '#3a9199', '#88c6ba', '#eaeed0', '#bcdcc2', '#7dbab2'],
    music: { pace: .9, brightness: 2400, drums: .35 },
  },
];
