import type { ChoreographyId } from './data/content';
import type { MusicSyncState } from './audio';

const TAU = Math.PI * 2;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Poses are relative to the pair. Tilt turns the wrist outward, roll turns the palm
// toward its edge. Fan and curl are independent so the fingers can open in sequence.
function pose(reach: number, gap: number, tilt: number, roll: number, fan: number, curl: number, flutter = 0, point = 0) {
  return { reach, gap, tilt, roll, fan, curl, flutter, point };
}
export type Pose = ReturnType<typeof pose>;

const rest    = pose(0.23, 7.0,   5,  0.14, 0.35, 0.28);
const gather  = pose(0.70, 5.0, -16, -0.75, 0.12, 0.90);
const meet    = pose(0.39, 3.9,  -8, -0.57, 0.02, 0.12);
const cradle  = pose(0.44, 8.6, -27, -0.48, 0.18, 0.58);
const offer   = pose(0.94, 6.2,   1,  0.04, 0.64, 0.08);
const bloom   = pose(0.90, 8.7,  23,  0.08, 1.00, 0.01, 0.40);
const cheer   = pose(0.12, 9.5,  35,  0.21, 0.97, 0.05, 1.00);
const spring  = pose(0.02, 6.3,   8, -0.31, 0.75, 0.16, 0.82);
const scoop   = pose(0.82, 9.5,  31,  0.83, 0.27, 0.71);
const sweep   = pose(0.50, 9.1,  38,  0.52, 0.59, 0.10);
const trace   = pose(0.74, 6.8, -14, -0.40, 0.32, 0.64, 0.12, 1);
const beckon  = pose(0.34, 6.2,  17,  0.60, 0.34, 0.98, 0.20);
const sparkle = pose(0.54, 7.3,  11, -0.08, 1.00, 0.03, 1.00);

type Key = [beat: number, pose: Pose];
interface Score {
  length: number;
  delay: number;
  echo: number;
  gestures: Key[];
}

// Leave time to hold a gesture. A short preparation before a fast opening and a
// long floating release convey a different feeling from a steady pendulum.
const SCORES: Record<ChoreographyId, Score> = {
  apertura: {
    length: 16, delay: 0.46, echo: 0.26,
    gestures: [
      [0, bloom], [0.85, cheer], [1.65, spring], [2.8, cradle], [3.55, gather],
      [4.1, sparkle], [4.95, offer], [6.25, sweep], [7, scoop], [7.75, trace],
      [8.8, meet], [9.18, meet], [10, cheer], [10.85, sparkle], [11.65, rest],
      [12.5, beckon], [13.35, spring], [14.55, cradle], [15.25, gather],
    ],
  },
  corrente: {
    length: 12, delay: 0.5, echo: 0.8,
    gestures: [
      [0, sweep], [1.45, scoop], [2.75, trace], [4, cradle], [5, offer],
      [6.5, cheer], [7.65, spring], [9.2, meet], [10.55, gather], [11.25, bloom],
    ],
  },
  raccolta: {
    length: 12, delay: 0.24, echo: 0.13,
    gestures: [
      [0, offer], [1.8, rest], [3, cradle], [4.4, meet], [5, meet], [6.5, gather],
      [8.1, scoop], [9.5, bloom], [10.6, rest],
    ],
  },
  pulsazione: {
    length: 16, delay: 0.25, echo: 0.93,
    gestures: [
      [0, cheer], [0.85, trace], [1.48, gather], [2, bloom], [2.92, spring],
      [3.5, scoop], [4.2, sparkle], [5.1, meet], [5.6, meet], [6.2, cheer],
      [7, offer], [7.6, beckon], [8, spring], [9, sweep], [10.1, trace],
      [11.5, gather], [12.1, bloom], [13, sparkle], [14, spring], [15.35, cradle],
    ],
  },
  incontro: {
    length: 16, delay: 0.32, echo: 0.52,
    gestures: [
      [0, bloom], [1.8, offer], [3, beckon], [3.95, rest], [5, beckon],
      [6, offer], [7.6, meet], [8.4, meet], [10, cradle], [11.2, trace],
      [12.65, sweep], [14, spring], [15.1, gather],
    ],
  },
};

const properties = Object.keys(rest) as (keyof Pose)[];

function blend(a: Pose, b: Pose, t: number): Pose {
  const result = { ...a };
  for (const k of properties) result[k] += (b[k] - a[k]) * t;
  return result;
}

// Monotone cubic interpolation through the score. Continue through passing poses,
// slow down at changes of direction, and match velocity across the loop seam.
function tangent(a: number, b: number) {
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}

function sample({ gestures, length }: Score, time: number): Pose {
  const beat = ((time % length) + length) % length;
  const n = gestures.length;
  let i = n - 1;
  while (gestures[i][0] > beat) i--;
  const [ta, a] = gestures[(i + n - 1) % n];
  const [tb, b] = gestures[i];
  const [tc, c] = gestures[(i + 1) % n];
  const [td, d] = gestures[(i + 2) % n];
  const before = tb - ta + (i === 0 ? length : 0);
  const duration = tc - tb + (i === n - 1 ? length : 0);
  const after = td - tc + (i === n - 2 ? length : 0);
  const t = (beat - tb) / duration;
  const p = blend(b, c, t * t * (3 - 2 * t));
  for (const k of properties) {
    const slope = (c[k] - b[k]) / duration;
    const enter = tangent((b[k] - a[k]) / before, slope);
    const leave = tangent(slope, (d[k] - c[k]) / after);
    p[k] += duration * t * (1 - t) * (enter * (1 - t) - leave * t);
  }
  return p;
}

export function dance(id: ChoreographyId, pair: number, side: number, sync: MusicSyncState): Pose {
  const score = SCORES[id];
  const b = sync.trackBeat;
  const phase = TAU * pair / 8;
  // Trade the lead every other phrase. Partners come together periodically,
  // then separate into a call and response, without changing stations.
  const lead = Math.cos(TAU * b / (2 * score.length) + phase);
  const local = b - score.delay * pair - score.echo * (0.5 + side * lead * 0.5);
  const p = sample(score, local);
  const gentle = id === 'raccolta' || id === 'incontro';
  const rhythm = id === 'raccolta' ? 3 : 4;
  const sway = TAU * local / rhythm;
  const swing = Math.sin(sway + phase * 2);
  const answer = Math.sin(sway * 0.5 + phase);
  // A pair sweeps sideways as a unit while the two wrists can still mirror each other.
  p.gap += side * swing * (id === 'corrente' ? 2.9 : 1.35);
  p.tilt += side * (gentle ? 6 : 12) * Math.sin(sway - 0.65) + answer * 3;
  p.roll += 0.16 * Math.sin(sway + 0.6);
  p.reach += 0.09 * Math.cos(sway - 0.3) + side * 0.08 * answer;
  // An extra wrist flick at the top of a joyful gesture. Quiet poses settle.
  p.tilt += 9 * p.flutter * Math.sin(TAU * local * 1.28);
  p.roll += 0.32 * p.flutter * Math.sin(TAU * local * 1.28 - 0.8);
  if (id === 'apertura' || id === 'pulsazione') {
    // All eight pairs gather, then burst open together at the phrase boundary.
    const anticipation = Math.max(0, Math.cos(TAU * (b + 0.65) / score.length)) ** 86;
    const finale = Math.max(0, Math.cos(TAU * (b - 0.26) / score.length)) ** 32;
    return blend(blend(p, gather, anticipation * 0.85), sparkle, finale * 0.84);
  }
  return p;
}

// Tapping the water invites the nearest pair to wave back, one hand after the other.
export function greeting(p: Pose, elapsed: number, side: number): Pose {
  const age = elapsed - (side > 0 ? 0 : 0.22);
  if (age <= 0 || age >= 2.6) return p;
  const weight = Math.sin(Math.PI * clamp(age / 0.45) / 2) ** 2
    * Math.sin(Math.PI * clamp((2.6 - age) / 0.8) / 2) ** 2;
  const arc = TAU * age;
  const wave = { ...sparkle, reach: 0.5 - 0.36 * Math.cos(arc),
    tilt: 12 + side * 27 * Math.sin(arc), roll: 0.44 * Math.sin(arc - 0.6) };
  return blend(p, wave, weight);
}

export interface HandMotion {
  pose: Pose;
  glow: number;
  fingers: number[];
  flex: number;
}

export function moveHand(previous: HandMotion | undefined, target: Pose, pair: number, side: number,
  sync: MusicSyncState, proximity: number, dt: number): HandMotion {
  // Musical impulses ease into the wrists, then travel out through the fingers.
  // Time constants are in seconds, independent of the display refresh rate.
  const pulse = sync.pairGlow[pair];
  const lift = sync.kickPulse * 0.14 + pulse * 0.18 + proximity * 0.3;
  target.reach = clamp(target.reach + lift * (1 - target.reach));
  target.fan = clamp(target.fan + lift + sync.accentPulse * 0.09);
  target.tilt += lift * 14 + side * sync.accentPulse * 4;
  target.curl = clamp(target.curl - lift * 0.35);
  const pose = previous ? blend(previous.pose, target, 1 - Math.exp(-dt * 17)) : target;
  const glow = previous ? previous.glow + (pulse - previous.glow) * (1 - Math.exp(-dt * 17)) : pulse;
  const fingers = previous?.fingers ?? [];
  for (let i = 0; i < 5; i++) {
    // The little finger folds first. The index leads the opening and can trace
    // a line in the water while its three neighbors remain curled.
    const ripple = Math.sin(sync.beatFloat * TAU * 1.36 - pair * 0.74 + i * 0.94 + side * 0.48);
    const curl = pose.curl * (1.09 - 0.055 * i) + (i === 3 ? -0.74 : 0.26) * pose.point;
    const goal = clamp(curl + (0.5 + 0.5 * ripple) * (0.06 + pose.flutter * 0.43));
    const rate = i === 4 ? 12 : 8 + (goal > fingers[i] ? 3 - i : i) * 5;
    fingers[i] = previous ? fingers[i] + (goal - fingers[i]) * (1 - Math.exp(-rate * dt)) : goal;
  }
  // The tips trail the wrist during a turn, then uncurl as the wrist slows.
  const turn = previous ? pose.tilt - previous.pose.tilt : 0;
  const flex = ((previous?.flex ?? 0) - turn * 0.012) * Math.exp(-dt * 10);
  return { pose, glow, fingers, flex };
}
