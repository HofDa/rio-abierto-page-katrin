import type { RecordId } from './data/content';

export type Drum = 'kick' | 'clap' | 'shaker' | 'conga' | 'wave' | 'rim' | 'hat' | 'crash' | 'zap';

/** The eight live drum and sound-system voices mapped around the outer mosaic ring on Side B. */
export const RIVER_KIT: readonly Drum[] = ['kick', 'rim', 'clap', 'hat', 'conga', 'shaker', 'crash', 'zap'];

/**
 * What the drums play along with each record. A digit is a volume from 1 to 9.
 * Four of them make a beat, and a line is as long as one or two bars.
 */
interface Groove extends Partial<Record<Drum, string>> {
  /** How much later than halfway the second half of a beat comes, in beats. */
  swing?: number;
}

export const GROOVES: Record<RecordId, Groove> = {
  // Bossa at a walking pace: a relaxed beat to nod along.
  home: {
    kick: '9..4....9.....5.',
    clap: '....6.......6...',
    shaker: '3.6.3.6.3.6.3.65',
  },
  // The jazz quartet goes to the club, and keeps its swing.
  method: {
    swing: .17,
    kick: '9...9...9...9...',
    clap: '....6.......6...',
    shaker: '3.7.3.7.3.7.3.7.',
  },
  // Bach after midnight: soft, and slow enough to breathe with the piano.
  about: {
    kick: '7.......7.......7.....3.',
    clap: '....8.......8.......8...',
    shaker: '3.6.3.6.3.6.3.6.3.6.3.64',
  },
  sessions: {
    kick: '9...9...9...9...',
    clap: '....9.......9...',
    conga: '..5..8....6..8.5',
    shaker: '6374637463746374',
  },
  // Klezmer needs no more than boom and clap.
  contact: {
    kick: '9.......9.......',
    clap: '....7.......7...',
    shaker: '..6...6...6...6.',
  },
  // These three bring a bass drum that is hard to beat. We add claps, a shaker and rolling hands.
  tek: {
    clap: '....8.......8.......8.......8.66',
    shaker: '..8...8...8...8...8...8...8.6.8.',
    conga: '...5..6....5..6....5..6..5.5.7..',
  },
  psytrance: {
    clap: '....7.......7..4',
    shaker: '4.8.4.8.4.8.4.86',
    conga: '......6..5....6.....6.6..5.5..7.',
  },
  rock: {
    clap: '....9.......9..6',
    shaker: '9.7.9.7.9.7.9.7.',
    conga: '......8..6....68',
  },
};

/** The drums struck at this quarter of a beat, counted from the start of the record. */
export function struckAt(track: RecordId, step: number): [drum: Drum, volume: number][] {
  const struck: [Drum, number][] = [];
  for (const drum of ['kick', 'clap', 'shaker', 'conga'] as const) {
    const line = GROOVES[track][drum];
    const volume = Number(line?.[step % line.length]);
    if (volume) struck.push([drum, volume / 9]);
  }
  return struck;
}

const SECONDS: Record<Drum, number> = {
  kick: .42, clap: .3, shaker: .12, conga: .34, wave: 2.4,
  rim: .11, hat: .24, crash: 1.35, zap: .34,
};

/** Always the same noise, so that the drums sound the same on every visit. */
function hiss(seed: number) {
  let state = seed;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0;
    return ((state ^ (state >>> 13)) >>> 0) / 2 ** 31 - 1;
  };
}

/** Keeps only what lies around one frequency, or everything above it. */
function sieve(rate: number, hz: number, q: number, kind: 'band' | 'high') {
  const f = 2 * Math.sin(Math.PI * Math.min(hz, rate / 6.5) / rate), damp = 1 / q;
  let low = 0, band = 0;
  return (x: number) => {
    low += f * band;
    const high = x - low - damp * band;
    band += f * high;
    return kind === 'band' ? band * damp : high;
  };
}

/** Works out a drum sample by sample. Playing it afterwards costs next to nothing. */
export function drumSamples(drum: Drum, rate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.ceil(SECONDS[drum] * rate));
  const noise = hiss(drum.charCodeAt(0) * 1009 + drum.length * 7919);
  const snap = sieve(rate, 1350, .9, 'band');
  const air = sieve(rate, 4800, .7, 'high');
  const bright = sieve(rate, 7400, .8, 'high');
  const foam = sieve(rate, 2600, .5, 'band');
  const wood = sieve(rate, 1780, 2.2, 'band');
  let phase = 0, knock = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    let sound = 0;
    if (drum === 'kick') {
      // The skin gives way and swings back to its low note. Small speakers only play the knock of the beater.
      phase += 2 * Math.PI * (50 + 130 * Math.exp(-t / .021)) / rate;
      knock += 2 * Math.PI * (430 + 700 * Math.exp(-t / .009)) / rate;
      sound = Math.tanh(1.9 * Math.sin(phase) * Math.exp(-t / .13)) + .75 * Math.sin(knock) * Math.exp(-t / .026)
        + .5 * snap(noise()) * Math.exp(-t / .006);
    } else if (drum === 'clap') {
      // Several hands never meet at quite the same moment.
      let hands = t > .029 ? .8 * Math.exp(-(t - .029) / .055) : 0;
      for (const late of [0, .011, .021]) if (t >= late) hands += Math.exp(-(t - late) / .0035);
      sound = snap(noise()) * hands;
    } else if (drum === 'shaker') {
      sound = air(noise()) * Math.min(1, t / .009) * Math.exp(-Math.max(0, t - .009) / .02);
    } else if (drum === 'conga') {
      phase += 2 * Math.PI * (196 + 45 * Math.exp(-t / .012)) / rate;
      sound = Math.sin(phase) * Math.exp(-t / .085) + .3 * Math.sin(phase * 1.51) * Math.exp(-t / .035)
        + .5 * snap(noise()) * Math.exp(-t / .006);
    } else if (drum === 'rim') {
      // Crisp woody rimshot / clave knock.
      phase += 2 * Math.PI * (840 + 420 * Math.exp(-t / .004)) / rate;
      knock += 2 * Math.PI * 1680 / rate;
      sound = (Math.sin(phase) * .7 + Math.sin(knock) * .4) * Math.exp(-t / .016)
        + .65 * wood(noise()) * Math.exp(-t / .011);
    } else if (drum === 'hat') {
      // Tight metallic open/closed hi-hat.
      const metal = Math.sin(2 * Math.PI * 3140 * t) + Math.sin(2 * Math.PI * 4280 * t) + Math.sin(2 * Math.PI * 5620 * t);
      sound = (bright(noise()) * .85 + metal * .09) * Math.min(1, t / .002) * Math.exp(-t / .055);
    } else if (drum === 'crash') {
      // Shimmering cymbal wash for transitions and fills.
      const ring = Math.sin(2 * Math.PI * 2410 * t) + Math.sin(2 * Math.PI * 3690 * t) + Math.sin(2 * Math.PI * 5180 * t);
      sound = (bright(noise()) * .75 + foam(noise()) * .35 + ring * .06) * Math.min(1, t / .004)
        * (.55 * Math.exp(-t / .16) + .45 * Math.exp(-t / .48));
    } else if (drum === 'zap') {
      // Classic dub / psytrance laser sweep.
      phase += 2 * Math.PI * (92 + 1780 * Math.exp(-t / .042)) / rate;
      sound = Math.tanh(1.5 * Math.sin(phase)) * Math.min(1, t / .003) * Math.exp(-t / .11);
    } else {
      // A wave breaks and runs out over the sand.
      sound = (foam(noise()) + .5 * air(noise())) * Math.min(1, t / .004) * (.7 * Math.exp(-t / .12) + .3 * Math.exp(-t / .6));
    }
    samples[i] = sound * Math.min(1, i / 24, (samples.length - 1 - i) / (.02 * rate));
  }
  const peak = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0) || 1;
  return samples.map(x => x / peak);
}
