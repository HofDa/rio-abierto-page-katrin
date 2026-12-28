/** One bass note and four notes above it, as MIDI numbers. */
export type Chord = [number, number, number, number, number];

export interface Hit {
  pulse: 'kick' | 'accent' | 'melody';
  strength: number;
  /** MIDI number, or 0 for a drum. */
  pitch: number;
  /** One of the eight places around the ring. */
  place?: number;
}

/**
 * What can be heard in a recording, written down by tools/cut_record.py.
 * All times are seconds on the record at its own speed.
 */
export interface Score {
  title: string;
  artist: string;
  /** The page where the musicians offer the recording under this licence. */
  source: string;
  licence: string;
  licenceUrl: string;
  bpm: number;
  /** Beats per bar. */
  meter: number;
  /** How far the instruments are tuned from 440 Hz, in semitones. */
  tuning: number;
  /** Every beat, beginning with a downbeat. The last one leads back to beat number `loopFrom`. */
  beats: number[];
  loopFrom: number;
  /** The harmony changes at most every two beats. */
  chords: number[][];
  /** [time, kick 0 / accent 1 / melody 2, strength 0–1, pitch] */
  hits: number[][];
}

const PULSES = ['kick', 'accent', 'melody'] as const;

/**
 * A recording and its score. Positions run on without end, although the
 * record itself goes round and round between two bars.
 */
export class Cut {
  readonly score: Score;
  readonly loopStart: number;
  readonly loopEnd: number;

  constructor(score: Score) {
    this.score = score;
    this.loopStart = score.beats[score.loopFrom];
    this.loopEnd = score.beats[score.beats.length - 1];
  }

  get span(): number {
    return this.loopEnd - this.loopStart;
  }

  private laps(position: number): number {
    return position < this.loopEnd ? 0 : Math.floor((position - this.loopStart) / this.span);
  }

  /** The place in the recording where this position is heard. */
  wrap(position: number): number {
    return position - this.laps(position) * this.span;
  }

  /** Musicians breathe, so beats are counted along the ones they really played. */
  beatAt(position: number): number {
    const { beats, loopFrom } = this.score;
    const laps = this.laps(position);
    const at = position - laps * this.span;
    let low = 0;
    let high = beats.length - 2;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (beats[middle] <= at) low = middle;
      else high = middle - 1;
    }
    return low + (at - beats[low]) / (beats[low + 1] - beats[low]) + laps * (beats.length - 1 - loopFrom);
  }

  chordAt(position: number): Chord {
    const { chords } = this.score;
    const beat = this.beatAt(this.wrap(position));
    return chords[Math.min(chords.length - 1, Math.max(0, Math.floor(beat / 2)))] as Chord;
  }

  /** Everything struck after one position, up to and including another. */
  hitsBetween(from: number, to: number): (Hit & { position: number })[] {
    const { hits } = this.score;
    const found: (Hit & { position: number })[] = [];
    for (let lap = this.laps(from); lap <= this.laps(to); lap++) {
      hits.forEach(([time, pulse, strength, pitch], i) => {
        const position = time + lap * this.span;
        if (position <= from || position > to || (lap && time < this.loopStart)) return;
        found.push({
          position, pulse: PULSES[pulse], strength, pitch, place: pulse === 2 ? (i * 3 + pitch) % 8 : undefined,
        });
      });
    }
    return found;
  }
}
