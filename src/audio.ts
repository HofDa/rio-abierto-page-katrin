import type { TrackId } from './data/content';
import { FEELINGS, feltAfter } from './feelings.ts';
import { Ensemble } from './instruments.ts';
import { arrangeBar, chordAt, SONGS, type Note } from './music.ts';
import { ScratchPlayer, SECONDS_PER_TURN } from './scratch.ts';

export interface MusicSyncState {
  /** Continuous across song changes, so waves already in motion fade naturally. */
  beatFloat: number;
  /** Beat relative to the current track's first downbeat. */
  trackBeat: number;
  barPhase: number;
  beatPhase: number;
  kickPulse: number;
  accentPulse: number;
  melodyPulse: number;
  phraseBreath: number;
  /** Everything struck since the last sample. */
  hits: Hit[];
  bpm: number;
}

export interface Hit {
  pulse: NonNullable<Note['pulse']>;
  strength: number;
  pitch: number;
  place?: number;
}

interface Cue extends Hit {
  time: number;
}

type Answer = [voice: Note['voice'], pitch: number, volume: number, beat: number];

const PLAIN = { pace: 1, brightness: 20000, drums: 1 };

export class SynchronizedGrooveEngine {
  private ctx?: AudioContext;
  private ensemble?: Ensemble;
  private scratch = new ScratchPlayer();
  private needleSeconds: number | null = null;
  private track: TrackId = 'home';
  private playing = true;
  private speedMode: 33 | 45 = 33;
  private soundOn = false;
  private soundArmed = true;
  private onSoundStateChange?: (active: boolean, armed: boolean) => void;

  // Anchor the score to an absolute clock. Animation frames never advance the music.
  private audioClock = false;
  private firstDownbeat = true;
  private anchorTime = performance.now() / 1000;
  private anchorBeat = 0;
  private previousBeats = 0;
  private scheduledThrough = 0;
  private bar = -1;
  private notes: Note[] = [];
  private cues: Cue[] = [];
  private kick = 0;
  private accent = 0;
  private melody = 0;
  private lastSample = this.anchorTime;
  private lastRipple = -Infinity;
  private freedAt = -Infinity;
  private feeling?: { index: number; beat: number };
  private color = PLAIN;

  constructor(onSoundStateChange?: (active: boolean, armed: boolean) => void) {
    this.onSoundStateChange = onSoundStateChange;
    this.scheduleAhead();
    window.setInterval(() => this.scheduleAhead(), 25);
  }

  private now(): number {
    return this.audioClock && this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  /** Tempo of the record as it is cut, without the passing influence of a feeling. */
  private get bpm(): number {
    return SONGS[this.track].bpm * (this.speedMode === 45 ? 1.24 : 1);
  }

  private get secondsPerBeat(): number {
    return 60 / (this.bpm * this.color.pace);
  }

  private beatAt(time: number): number {
    if (!this.playing || this.needleSeconds !== null) return this.anchorBeat;
    return this.anchorBeat + Math.max(0, time - this.anchorTime) / this.secondsPerBeat;
  }

  /** Beats below zero count in to the first downbeat. */
  private cueFrom(beat: number) {
    this.anchorTime = this.now() + .035;
    this.anchorBeat = beat;
    this.scheduledThrough = Math.max(0, beat);
    this.cues.length = 0;
    this.lastSample = this.now();
    this.scheduleAhead();
  }

  isSoundActive(): boolean {
    return this.soundOn && this.ctx?.state === 'running';
  }

  isSoundArmed(): boolean {
    return this.soundArmed;
  }

  unlockIfArmed(): boolean {
    if (!this.soundArmed) return false;
    return this.toggleSound();
  }

  toggleSound(): boolean {
    this.soundArmed = false;
    this.soundOn = !this.soundOn;
    if (this.soundOn) {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) {
          this.soundOn = false;
          return false;
        }
        this.ctx = new AudioCtx();
        this.ensemble = new Ensemble(this.ctx);
        this.scratch.connect(this.ctx, this.ensemble.scratchInput);
        this.ctx.onstatechange = () => this.updateClock();
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => this.updateClock());
      if (this.audioClock) this.cueFrom(this.beatAt(this.now()));
    } else {
      this.scratch.stop();
      this.ensemble?.fadeVoices();
    }
    this.syncOutput();
    this.updateClock();
    return this.soundOn;
  }

  /** Phones only start audio when the finger lifts, so try again after every gesture. */
  wake() {
    if (this.soundOn && this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  /** The stuck record has just been set free. It skips a few more times before the music begins. */
  free() {
    this.freedAt = performance.now();
  }

  /** Fetch the current record ahead of the first gesture. */
  preload() {
    void this.scratch.load(this.track);
  }

  /** A paused record is silent until somebody turns it by hand. */
  private syncOutput() {
    this.ensemble?.setAudible(this.soundOn && (this.playing || this.needleSeconds !== null));
  }

  private updateClock() {
    // When the device suspends audio, keep the silent river moving.
    const running = this.ctx?.state === 'running';
    if (running !== this.audioClock) {
      const beat = this.beatAt(this.now());
      this.audioClock = running;
      if (running && this.firstDownbeat) {
        // Wait for the audio device before scheduling the very first chord.
        this.firstDownbeat = false;
        if (this.needleSeconds === null) {
          const half = 30 / SONGS[this.track].bpm;
          const skips = performance.now() - this.freedAt < 1500
            ? this.scratch.stutter(this.now() + .035, 2 * half, half, 3) : 0;
          const lead = skips / this.secondsPerBeat;
          this.previousBeats += beat + lead;
          this.cueFrom(-lead);
        }
      } else {
        this.ensemble?.fadeVoices();
        this.cueFrom(beat);
      }
    }
    this.onSoundStateChange?.(this.isSoundActive(), this.soundArmed);
  }

  setTrack(next: TrackId) {
    if (next === this.track) return;
    this.endScratch();
    this.previousBeats += this.beatAt(this.now());
    this.track = next;
    this.preload();
    this.bar = -1;
    this.scratch.stop();
    this.ensemble?.fadeVoices();
    this.cueFrom(0);
    this.playDetentClick(.95);
  }

  setPlaying(playing: boolean) {
    if (playing === this.playing) return;
    this.endScratch();
    const beat = this.beatAt(this.now());
    this.playing = playing;
    this.scratch.stop();
    if (!playing && this.isSoundActive()) {
      // Stillness is part of the music. The last notes ring out over the root of the chord.
      const [root] = chordAt(this.track, this.barAt(beat));
      this.ensemble?.rest(root < 36 ? root + 12 : root);
    } else {
      this.ensemble?.fadeVoices(.5);
      this.syncOutput();
    }
    this.cueFrom(beat);
  }

  setSpeed(rpm: 33 | 45) {
    if (this.speedMode === rpm) return;
    const now = this.now();
    this.anchorBeat = this.beatAt(now);
    this.anchorTime = now;
    this.speedMode = rpm;
    // Keep notes already in the short playback buffer and retime the rest.
    this.scheduleAhead();
  }

  getCurrentBpm(): number {
    return Math.round(this.bpm);
  }

  /** Let the music pick up a visitor where they are, and lead them back over the next bars. */
  feel(index: number) {
    this.feeling = { index, beat: this.previousBeats + this.beatAt(this.now()) };
  }

  private followFeeling() {
    if (!this.feeling) return;
    const now = this.now();
    const age = this.previousBeats + this.beatAt(now) - this.feeling.beat;
    const { pace, brightness, drums } = FEELINGS[this.feeling.index].music;
    const felt = feltAfter(age);
    const weight = Math.min(1, age / 1.5) * felt;
    // Change the tempo in tiny steps from wherever the music is right now.
    this.anchorBeat = this.beatAt(now);
    this.anchorTime = Math.max(now, this.anchorTime);
    this.color = !felt ? PLAIN : {
      pace: 1 + (pace - 1) * weight,
      brightness: PLAIN.brightness * (brightness / PLAIN.brightness) ** weight,
      drums: 1 + (drums - 1) * weight,
    };
    if (this.color === PLAIN) this.feeling = undefined;
    this.ensemble?.setBrightness(this.color.brightness);
  }

  private barAt(beat: number): number {
    return Math.max(0, Math.floor(beat / SONGS[this.track].beats));
  }

  beginScratch() {
    if (this.needleSeconds !== null) return;
    this.scratch.stop();
    this.anchorBeat = this.beatAt(this.now());
    this.needleSeconds = this.anchorBeat * 60 / SONGS[this.track].bpm;
    this.ensemble?.holdRecord(true);
    this.syncOutput();
    this.cues.length = 0;
  }

  scratchBy(turns: number, elapsed: number) {
    if (this.needleSeconds === null) return;
    const song = SONGS[this.track];
    const travel = turns * SECONDS_PER_TURN;
    this.needleSeconds += travel;
    const delta = travel * song.bpm / 60;
    let beat = this.anchorBeat + delta;
    if (beat < 0) beat += 16 * song.beats;
    // The score follows the needle, but waves on the water must always age forward.
    this.previousBeats += this.anchorBeat + Math.abs(delta) - beat;
    this.anchorBeat = beat;
    this.accent = Math.max(this.accent, Math.min(1, Math.abs(travel) * 25));
    if (this.soundOn) this.scratch.move(this.needleSeconds, travel, elapsed);
  }

  endScratch() {
    if (this.needleSeconds === null) return;
    this.needleSeconds = null;
    this.scratch.stop();
    this.ensemble?.holdRecord(false);
    this.syncOutput();
    this.cueFrom(this.anchorBeat);
  }

  private scheduleAhead() {
    if (!this.playing || this.needleSeconds !== null) return;
    this.followFeeling();
    const now = this.now();
    const { beats } = SONGS[this.track];
    const start = Math.max(0, this.scheduledThrough, this.beatAt(now - .025));
    const end = this.beatAt(now + .15);
    if (end <= start) return;
    // Skip missed bars after a background tab wakes up.
    if (this.cues.length && this.cues[0].time < now - 1) {
      this.cues = this.cues.filter(cue => cue.time >= now - 1);
    }
    const seconds = this.secondsPerBeat;
    for (let bar = Math.floor(start / beats); bar * beats < end; bar++) {
      if (bar !== this.bar) {
        this.notes = arrangeBar(this.track, bar);
        this.bar = bar;
      }
      for (const note of this.notes) {
        const beat = bar * beats + note.beat;
        if (beat < start || beat >= end) continue;
        const time = Math.max(now + .004, this.anchorTime + (beat - this.anchorBeat) * seconds);
        if (note.pulse) {
          this.cues.push({
            time, pulse: note.pulse, strength: note.volume, pitch: note.pitch, place: note.place,
          });
        }
        if (this.audioClock && this.isSoundActive()) {
          const drum = note.pitch ? note : { ...note, volume: note.volume * this.color.drums };
          this.ensemble?.play(drum, time, seconds);
        }
      }
    }
    this.scheduledThrough = end;
  }

  /**
   * Answer a touch in the current harmony, panned around the ring. Beside the
   * record it sounds from the earth, further out from the chest and the head.
   */
  playRipple(place: number, depth: number) {
    if (!this.playing || !this.soundOn || !this.ctx || !this.ensemble) return;
    const time = this.ctx.currentTime;
    if (time - this.lastRipple < .065) return;
    this.lastRipple = time;
    const chord = chordAt(this.track, this.barAt(this.beatAt(this.now())));
    const [root] = chord;
    const upper = (step: number) => chord[1 + (place + step) % 4];
    const answers: Answer[] = [
      [['bass', place % 2 ? root + 7 : root < 36 ? root + 12 : root, 1.1, 0], ['open', 0, .9, 0]],
      [['nylon', upper(0) + (place < 4 ? 0 : 12), 1, 0], ['keys', upper(1), .55, .22]],
      [['bell', upper(0) + (place < 4 ? 12 : 24), .8, 0], ['flute', upper(1) + 12, .4, .22]],
    ][depth] as Answer[];
    for (const [voice, pitch, volume, beat] of answers) this.touch(voice, pitch, volume, beat, place, time);
    this.melody = 1;
  }

  /** The circle is complete: eight voices around the ring climb into one chord. */
  playCircle() {
    if (!this.playing || !this.soundOn || !this.ctx || !this.ensemble) return;
    const time = this.ctx.currentTime;
    const [root, ...upper] = chordAt(this.track, this.barAt(this.beatAt(this.now())));
    const climb = [root < 36 ? root + 12 : root, ...upper, ...upper.slice(0, 3).map(pitch => pitch + 12)];
    climb.forEach((pitch, place) => {
      this.touch(place ? 'marimba' : 'bass', pitch, .8, place * .17, place, time);
      this.touch('bell', pitch + (place < 3 ? 24 : 12), .42, place * .17 + .08, place, time, 3);
      if (place && place < 5) this.touch('strings', pitch, .6, .9, place * 2, time, 5);
    });
    this.melody = this.accent = 1;
  }

  private touch(voice: Note['voice'], pitch: number, volume: number, beat: number, place: number, time: number, length = .88) {
    const pan = voice === 'bass' ? 0 : Math.cos(place * Math.PI / 4) * .68;
    const seconds = this.secondsPerBeat;
    this.ensemble?.play({ voice, pitch, volume, beat, length, pan }, time + .006 + beat * seconds, seconds);
  }

  playDetentClick(pitch = 1) {
    if (this.playing && this.isSoundActive()) this.ensemble?.click(pitch);
  }

  sampleSync(): MusicSyncState {
    const now = this.now();
    const dt = Math.max(0, now - this.lastSample);
    this.lastSample = now;
    this.kick *= Math.exp(-5.4 * dt);
    this.accent *= Math.exp(-6.8 * dt);
    this.melody *= Math.exp(-4.2 * dt);

    const hits: Hit[] = [];
    // Evaluate the envelope at the true age of each hit, even on a slow frame.
    while (this.cues.length && this.cues[0].time <= now) {
      const cue = this.cues.shift()!;
      const { time, pulse, strength } = cue;
      const age = now - time;
      if (pulse === 'kick') this.kick = Math.max(this.kick, strength * Math.exp(-5.4 * age));
      if (pulse === 'accent') this.accent = Math.max(this.accent, strength * Math.exp(-6.8 * age));
      if (pulse === 'melody') this.melody = Math.max(this.melody, strength * Math.exp(-4.2 * age));
      if (age < .5) hits.push(cue);
    }

    const trackBeat = this.beatAt(now);
    const bars = trackBeat / SONGS[this.track].beats;
    return {
      beatFloat: this.previousBeats + trackBeat,
      trackBeat,
      barPhase: bars % 1,
      beatPhase: trackBeat % 1,
      kickPulse: this.kick,
      accentPulse: this.accent,
      melodyPulse: this.melody,
      phraseBreath: (1 - Math.cos(bars * Math.PI)) * .5,
      hits,
      bpm: this.getCurrentBpm(),
    };
  }
}
