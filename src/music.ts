import type { TrackId } from './data/content';

type Instrument = 'bass' | 'nylon' | 'keys' | 'flute' | 'marimba' | 'bell' | 'strings';
type Percussion = 'kick' | 'open' | 'slap' | 'rim' | 'shaker' | 'brush' | 'clap';

export interface Note {
  beat: number;
  voice: Instrument | Percussion;
  pitch: number; // MIDI note number, or 0 for untuned percussion
  length: number; // beats
  volume: number;
  pan: number;
  pulse?: 'kick' | 'accent' | 'melody';
  place?: number;
}

// One bass note and a four-part voicing. Melodies use the local subdivision
// (sixteenths, or triplets on Corrente) so the score stays on the dance grid.
type Chord = [number, number, number, number, number];
type Phrase = [step: number, pitch: number, length: number][];
interface Song {
  bpm: number;
  beats: number;
  division: number;
  swing: number;
  leads: [Instrument, Instrument, Instrument, Instrument];
  harmony: Chord[];
  tune: Phrase[];
  interlude: Phrase[];
  turnaround: Phrase;
  drums: Partial<Record<Percussion, [string, string]>>;
}

export const SONGS: Record<TrackId, Song> = {
  // Apertura — a relaxed, syncopated guitar under electric piano and flute.
  home: {
    bpm: 88, beats: 4, division: 4, swing: .085,
    leads: ['keys', 'flute', 'nylon', 'keys'],
    harmony: [
      [38, 54, 57, 61, 64], [35, 54, 57, 61, 62], [40, 55, 59, 62, 66], [33, 55, 59, 61, 66],
      [31, 54, 57, 59, 62], [42, 52, 57, 61, 64], [40, 55, 59, 62, 66], [33, 55, 57, 61, 64],
    ],
    tune: [
      [[0, 69, 2], [3, 73, 1], [4, 76, 4], [10, 73, 2], [12, 71, 3]],
      [[2, 69, 4], [7, 66, 2], [10, 62, 4], [15, 64, 1]],
      [[0, 67, 3], [3, 71, 2], [6, 74, 5], [12, 71, 2], [14, 69, 2]],
      [[0, 66, 5], [7, 64, 4], [14, 66, 2]],
      [[0, 71, 5], [6, 69, 2], [8, 67, 3], [11, 69, 4]],
      [[0, 66, 6], [8, 64, 2], [10, 66, 2], [12, 69, 4]],
      [[1, 67, 3], [4, 66, 2], [6, 64, 5], [12, 62, 2], [14, 64, 2]],
      [[0, 61, 5], [6, 64, 5], [14, 69, 1]],
    ],
    interlude: [
      [[2, 66, 4], [8, 64, 4], [14, 62, 2]],
      [[0, 61, 6], [7, 62, 2], [10, 66, 4]],
      [[0, 67, 4], [6, 71, 2], [8, 74, 6]],
      [[3, 73, 4], [8, 69, 6]],
    ],
    turnaround: [[0, 64, 3], [3, 69, 3], [6, 73, 4], [12, 71, 2], [14, 64, 2]],
    drums: {
      kick:   ['9.....5.7.....4.', '9......47....4..'],
      open:   ['...4......6...3.', '...4..6...5....4'],
      rim:    ['....7.......7...', '....6......3.6..'],
      shaker: ['3.524.523.624.52', '3.524.523.52..63'],
    },
  },
  // Corrente — interlocking triplets, rippling plucks and suspended chords.
  method: {
    bpm: 98, beats: 4, division: 3, swing: 0,
    leads: ['marimba', 'nylon', 'bell', 'marimba'],
    harmony: [
      [40, 55, 59, 62, 66], [36, 55, 59, 62, 64], [31, 54, 57, 59, 62], [38, 52, 54, 57, 62],
      [33, 55, 59, 60, 64], [40, 55, 59, 62, 64], [36, 55, 57, 62, 64], [38, 54, 57, 59, 64],
    ],
    tune: [
      [[0, 76, 2], [2, 71, 1], [3, 67, 2], [5, 69, 1], [6, 71, 3], [10, 66, 2]],
      [[0, 67, 3], [4, 64, 1], [5, 67, 1], [6, 71, 2], [8, 74, 3]],
      [[0, 69, 2], [2, 71, 1], [3, 74, 3], [8, 71, 1], [9, 69, 2]],
      [[0, 66, 3], [5, 64, 1], [6, 62, 3], [11, 64, 1]],
      [[0, 67, 4], [5, 69, 1], [6, 72, 2], [8, 71, 1], [9, 69, 3]],
      [[0, 71, 4], [5, 67, 1], [6, 64, 3], [9, 62, 2]],
      [[0, 64, 3], [3, 67, 2], [5, 69, 1], [6, 76, 4]],
      [[0, 74, 2], [2, 69, 1], [3, 71, 3], [8, 69, 2], [10, 66, 2]],
    ],
    interlude: [
      [[0, 71, 4], [5, 76, 6]],
      [[2, 74, 4], [6, 67, 4]],
      [[0, 66, 3], [5, 69, 3], [9, 71, 3]],
      [[0, 74, 5], [6, 69, 3], [10, 66, 2]],
    ],
    turnaround: [[0, 69, 3], [4, 66, 2], [6, 62, 2], [9, 66, 1], [10, 69, 1], [11, 74, 1]],
    drums: {
      kick:   ['9....47...3.', '9....57.....'],
      open:   ['..5.....6..3', '....5...5.4.'],
      slap:   ['...6.....7..', '..37.....6..'],
      shaker: ['425325425325', '425326425.25'],
    },
  },
  // Raccolta — three-beat waltz, brushed strokes and a breath between lines.
  about: {
    bpm: 82, beats: 3, division: 4, swing: .035,
    leads: ['flute', 'keys', 'nylon', 'flute'],
    harmony: [
      [41, 53, 57, 60, 64], [40, 52, 55, 60, 62], [38, 53, 57, 60, 64], [33, 52, 55, 60, 64],
      [34, 53, 57, 60, 62], [33, 53, 57, 60, 65], [31, 53, 57, 58, 62], [36, 52, 55, 58, 62],
    ],
    tune: [
      [[0, 69, 5], [6, 72, 2], [8, 76, 4]],
      [[0, 74, 6], [6, 72, 2], [8, 67, 3]],
      [[0, 65, 4], [4, 69, 6], [10, 67, 2]],
      [[0, 64, 7], [10, 65, 2]],
      [[0, 69, 3], [3, 70, 1], [4, 74, 6], [10, 72, 2]],
      [[0, 69, 5], [6, 65, 2], [8, 60, 3]],
      [[0, 62, 4], [4, 65, 3], [8, 69, 2], [10, 70, 2]],
      [[0, 67, 6], [6, 64, 4]],
    ],
    interlude: [
      [[0, 65, 6], [8, 60, 3]],
      [[0, 62, 4], [4, 64, 5]],
      [[0, 65, 4], [4, 69, 3], [8, 72, 4]],
      [[0, 67, 6], [6, 64, 4]],
    ],
    turnaround: [[0, 72, 5], [6, 70, 2], [8, 67, 3]],
    drums: {
      kick:  ['6...........', '6.......3...'],
      brush: ['....6...4...', '....5..3..4.'],
      rim:   ['........3...', '....3.......'],
    },
  },
  // Pulsazione — short piano answers, anticipated bass and a handclap break.
  sessions: {
    bpm: 114, beats: 4, division: 4, swing: .06,
    leads: ['marimba', 'keys', 'nylon', 'marimba'],
    harmony: [
      [31, 53, 57, 59, 64], [41, 53, 57, 60, 62], [36, 52, 55, 60, 62], [31, 53, 55, 59, 62],
      [33, 52, 55, 60, 64], [38, 54, 57, 60, 64], [36, 52, 55, 57, 62], [38, 54, 57, 60, 62],
    ],
    tune: [
      [[0, 71, 2], [3, 74, 2], [6, 76, 1], [7, 74, 3], [11, 67, 2], [14, 69, 2]],
      [[0, 72, 3], [4, 69, 2], [6, 67, 2], [10, 65, 2], [13, 69, 2]],
      [[0, 67, 2], [3, 64, 2], [6, 67, 3], [10, 72, 2], [12, 74, 1], [13, 76, 2]],
      [[0, 74, 3], [3, 71, 2], [6, 67, 4], [14, 67, 1], [15, 69, 1]],
      [[0, 72, 3], [4, 76, 1], [6, 72, 2], [9, 69, 2], [12, 67, 3]],
      [[0, 66, 2], [3, 69, 3], [7, 72, 2], [10, 74, 2], [14, 69, 2]],
      [[0, 67, 2], [3, 64, 1], [4, 67, 2], [6, 69, 3], [11, 72, 3]],
      [[0, 69, 2], [3, 66, 3], [6, 62, 3], [12, 66, 1], [14, 69, 1]],
    ],
    interlude: [
      [[0, 67, 3], [6, 62, 2], [8, 65, 4]],
      [[3, 65, 2], [6, 69, 3], [11, 72, 3]],
      [[0, 67, 4], [6, 72, 3], [10, 74, 2], [14, 72, 2]],
      [[0, 71, 2], [3, 67, 3], [6, 62, 4]],
    ],
    turnaround: [[0, 74, 3], [3, 72, 3], [6, 69, 3], [11, 66, 2], [14, 69, 2]],
    drums: {
      kick:   ['9..4..7.8....5..', '9.....6.8..4..5.'],
      open:   ['..5...4...7...5.', '..6....4.4....63'],
      slap:   ['....7..5....8...', '...37.....5.7...'],
      shaker: ['4263426342634263', '426342534263..63'],
      clap:   ['....6.......7...', '....6.......7...'],
    },
  },
  // Incontro — widely spaced bells over a slow swell and fingerpicked strings.
  contact: {
    bpm: 76, beats: 4, division: 4, swing: .045,
    leads: ['bell', 'nylon', 'keys', 'bell'],
    harmony: [
      [36, 52, 55, 59, 62], [41, 53, 57, 60, 64], [33, 52, 55, 59, 60], [31, 50, 55, 59, 64],
      [38, 53, 57, 60, 64], [40, 52, 55, 59, 62], [41, 53, 57, 60, 67], [31, 53, 55, 59, 64],
    ],
    tune: [
      [[0, 64, 5], [6, 67, 3], [10, 74, 6]],
      [[2, 72, 5], [8, 69, 5]],
      [[0, 71, 4], [6, 67, 5], [13, 64, 3]],
      [[0, 62, 8], [12, 67, 3]],
      [[0, 65, 5], [6, 69, 2], [8, 72, 6]],
      [[0, 71, 6], [10, 67, 4]],
      [[0, 69, 5], [6, 72, 4], [12, 67, 4]],
      [[0, 64, 6], [8, 62, 6]],
    ],
    interlude: [
      [[0, 67, 6], [8, 71, 6]],
      [[0, 69, 7], [10, 65, 4]],
      [[0, 64, 6], [8, 60, 5]],
      [[2, 59, 5], [8, 62, 6]],
    ],
    turnaround: [[0, 71, 6], [8, 67, 4], [12, 62, 3]],
    drums: {
      kick:   ['6.......4.......', '6.........4.....'],
      brush:  ['......4.....5...', '....4.......4...'],
      shaker: ['..2...3...2...3.', '..2...3...2.....'],
    },
  },
};

const PAN: Record<Percussion, number> = {
  kick: 0, open: -.28, slap: .27, rim: -.32, shaker: .46, brush: .34, clap: .06,
};

export function chordAt(track: TrackId, bar: number): Chord {
  const { harmony } = SONGS[track];
  return harmony[bar % harmony.length];
}

// Four 4-bar phrases: theme, reply, a sparse interlude, then a fuller return.
// Write in beats so speed changes and the river share the same performance.
export function arrangeBar(track: TrackId, bar: number): Note[] {
  const song = SONGS[track];
  const { division, beats } = song;
  const end = division * beats;
  const phrase = Math.floor(bar / 4) % 4;
  const sparse = phrase === 2;
  const finale = phrase === 3;
  const odd = bar % 2;
  const turn = bar % 4 === 3;
  const chord = chordAt(track, bar);
  const root = chord[0];
  const nextRoot = chordAt(track, bar + 1)[0];
  const notes: Note[] = [];

  function add(voice: Note['voice'], step: number, pitch: number, length: number,
               volume: number, pan = 0, pulse?: Note['pulse'], roll = 0) {
    const swing = step % 2 === 1 ? song.swing : 0;
    // Small repeatable variations in touch. Leave the downbeat and bass drum locked.
    const touch = Math.sin(bar * 12.3 + step * 7.7 + pitch + pan * 5);
    const lag = step === 0 || voice === 'kick' || roll > 0 ? 0 : .016 * touch;
    const place = pulse === 'melody' ? (bar * 3 + Math.round(step / 2)) % 8 : undefined;
    notes.push({
      beat: (step + swing + roll) / division + lag, voice, pitch, length: length / division,
      volume: volume * (.96 + .055 * touch), pan, pulse, place,
    });
  }

  for (const [instrument, pattern] of Object.entries(song.drums)) {
    const voice = instrument as Percussion;
    if (sparse && (voice === 'slap' || voice === 'shaker' || voice === 'rim')) continue;
    if (voice === 'clap' && phrase === 0 && !odd) continue;
    const pulse = voice === 'kick' ? 'kick' : voice === 'shaker' ? undefined : 'accent';
    const rhythm = pattern[odd];
    for (let i = 0; i < rhythm.length; i++) {
      if (rhythm[i] === '.' || (turn && i >= end - division)) continue;
      if (sparse && voice === 'kick' && i !== 0) continue;
      add(voice, i, 0, 1, Number(rhythm[i]) / 9 * (sparse ? .78 : 1), PAN[voice], pulse);
    }
  }
  if (turn && track !== 'contact' && track !== 'about') {
    // A little space before the reprise, with an answering hand drum fill.
    if (!finale) add('open', end - division, 0, 1, .7, -.3, 'accent');
    if (!sparse) add('slap', end - 2, 0, 1, .5, .25, 'accent');
    if (track === 'sessions' || finale) add('open', end - 1, 0, 1, .45, -.1, 'accent');
  }

  const bass = (step: number, pitch: number, length: number, volume = .8) =>
    add('bass', step, pitch, length, volume);
  bass(0, root, sparse || track === 'contact' ? end * .7 : division * 1.4, .94);
  if (!sparse) {
    if (track === 'sessions') {
      bass(6, root + 7, 2.7);
      bass(odd ? 10 : 11, root + 12, 1.8, .68);
      bass(14, nextRoot, 1.8, .83);
    } else if (track === 'home') {
      bass(8, odd ? root + 12 : root + 7, 4.5);
      if (odd) bass(14, nextRoot - 1, 1.6, .54);
    } else if (track === 'method') {
      bass(6, root + 7, 3.8);
      if (odd) bass(11, nextRoot + 2, .85, .5);
    } else if (odd) {
      bass(end - 4, nextRoot + 2, 3.5, .55);
    }
  }

  // Roll the chord across the stereo field in playing order.
  function strum(voice: Instrument, start: number, length: number, volume: number, reverse = false) {
    for (let i = 0; i < 4; i++) {
      const index = reverse ? 4 - i : i + 1;
      const offset = i * (voice === 'nylon' ? .067 : .036);
      add(voice, start, chord[index], length, volume, -.46 + index * .085, undefined, offset);
    }
  }
  if (track === 'contact' || track === 'method' || (finale && track !== 'sessions')) {
    strum('strings', 0, end * .94, track === 'contact' ? .56 : .33);
  }
  if (sparse) {
    // Drop the chord section and let the bass and solo line breathe.
    add('keys', division, chord[2], division * 1.7, .42, -.34);
    add('keys', division * 2, chord[4], division, .37, -.22, 'melody');
  } else if (track === 'home') {
    strum('nylon', 0, 2.6, .58);
    strum('nylon', 3, 1.5, .38, true);
    strum('nylon', odd ? 7 : 6, 3, .53);
    strum('nylon', odd ? 12 : 11, 2.4, .46, true);
  } else if (track === 'method') {
    const pattern = odd ? [2, 4, 3, 1] : [1, 3, 2, 4];
    pattern.forEach((index, i) => add(phrase === 1 ? 'keys' : 'nylon',
      [0, 2, 5, 9][i], chord[index], 4, .62, -.42 + i * .12, 'melody'));
  } else if (track === 'about') {
    add('keys', 0, chord[1], 6, .6, -.35);
    strum(phrase === 1 ? 'nylon' : 'keys', 4, 3.6, .39);
    add('keys', 8, chord[3], 3, .43, -.2, 'melody');
    if (!turn) add('nylon', 10, chord[2], 2.5, .38, -.12);
  } else if (track === 'sessions') {
    const rhythm = odd ? [2, 5, 8, 11] : [0, 3, 6, 10, 14];
    rhythm.forEach((step, i) =>
      strum(phrase === 1 ? 'nylon' : 'keys', step, i % 2 ? 1.2 : 1.8, i % 2 ? .4 : .54));
  } else {
    [1, 3, 2, 4].forEach((index, i) => add(phrase === 1 ? 'keys' : 'nylon',
      [0, 4, 7, 12][i], chord[index], 5.5, .53, -.36 + .11 * i, 'melody'));
  }

  const line = sparse ? song.interlude[bar % 4]
    : finale && turn ? song.turnaround : song.tune[bar % song.tune.length];
  const lead = song.leads[phrase];
  line.forEach(([step, pitch, length], i) => {
    const volume = length <= 1 ? .57 : i === 0 ? .92 : .79;
    add(lead, step, pitch, length, volume, .16, 'melody');
    // Let long bell notes ripple back from the other side on a dotted eighth.
    if (lead === 'bell' && length >= 4 && step + division * .75 < end) {
      add('bell', step + division * .75, pitch, length * .65, .21, -.54);
    }
    if (finale && length >= 3 && !turn) {
      add('nylon', step, pitch - 12, length, .46, -.15);
    }
  });
  if (odd && !turn && track !== 'sessions') {
    add('marimba', end - 3, chord[3] + 12, 2, .42, -.42, 'melody');
    add('marimba', end - 1, chord[1] + 12, 2, .35, -.28, 'melody');
  }
  return notes.sort((a, b) => a.beat - b.beat);
}
