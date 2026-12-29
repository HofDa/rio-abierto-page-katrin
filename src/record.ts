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

/** Interpolate a beat position (integer or fractional) into recording seconds. */
function beatTime(beats: number[], beat: number): number {
  const clamped = Math.max(0, Math.min(beats.length - 1, beat));
  const i = Math.min(beats.length - 2, Math.floor(clamped));
  return beats[i] + (clamped - i) * (beats[i + 1] - beats[i]);
}

/**
 * A recording and its score. Positions run on without end, although the
 * record itself goes round and round between two bars.
 */
export class Cut {
  readonly score: Score;
  readonly loopStart: number;
  readonly loopEnd: number;
  /** The beats it goes round between (may be fractional for tight beat rolls). */
  private from: number;
  private to: number;

  constructor(score: Score, from = score.loopFrom, to = score.beats.length - 1, early = 0) {
    this.score = score;
    this.from = from;
    this.to = to;
    const startSec = beatTime(score.beats, from);
    const endSec = beatTime(score.beats, to);
    this.loopStart = Math.max(0, startSec - early);
    this.loopEnd = this.loopStart + Math.max(.04, endSec - startSec);
  }

  /** The same record, caught in the few beats (or sub-beat roll) around this position. */
  caught(position: number, beats: number): Cut {
    const last = this.score.beats.length - 1;
    const current = this.beatAt(this.wrap(position));
    const grid = beats >= 1 ? 1 : beats;
    const snapped = Math.floor(current / grid) * grid;
    const from = Math.min(last - beats, Math.max(0, snapped));
    const early = beats >= 1 ? .025 : Math.min(.012, beats * .02);
    return new Cut(this.score, from, from + beats, early);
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
    const { beats } = this.score;
    const laps = this.laps(position);
    const at = position - laps * this.span;
    let low = 0;
    let high = beats.length - 2;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (beats[middle] <= at) low = middle;
      else high = middle - 1;
    }
    return low + (at - beats[low]) / (beats[low + 1] - beats[low]) + laps * (this.to - this.from);
  }

  /** The beat of the recording that is heard at this beat, however often it went round before. */
  heard(beat: number): number {
    return beat < this.to ? beat : this.from + (beat - this.from) % (this.to - this.from);
  }

  /** Where a beat, or something in between two of them, is found. */
  positionOf(beat: number): number {
    const { beats } = this.score;
    const heard = this.heard(beat), before = Math.max(0, Math.min(beats.length - 2, Math.floor(heard)));
    const laps = Math.round((beat - heard) / (this.to - this.from));
    return beats[before] + (heard - before) * (beats[before + 1] - beats[before]) + laps * this.span;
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
        if (position <= from || position > to || time >= this.loopEnd || (lap && time < this.loopStart)) return;
        found.push({
          position, pulse: PULSES[pulse], strength, pitch, place: pulse === 2 ? (i * 3 + pitch) % 8 : undefined,
        });
      });
    }
    return found;
  }
}
