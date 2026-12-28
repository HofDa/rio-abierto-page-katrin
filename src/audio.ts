import type { TrackId } from './data/content';
import { Ensemble } from './instruments.ts';
import { arrangeBar, chordAt, SONGS, type Note } from './music.ts';
import { ScratchPlayer, SECONDS_PER_TURN } from './scratch.ts';

export interface MusicSyncState {
  /** Continuous across song changes, so gestures already in progress finish naturally. */
  beatFloat: number;
  /** Beat relative to the current track's first downbeat. */
  trackBeat: number;
  barPhase: number;
  beatPhase: number;
  kickPulse: number;
  accentPulse: number;
  melodyPulse: number;
  phraseBreath: number;
  pairGlow: [number, number, number, number, number, number, number, number];
  bpm: number;
}

interface Cue {
  time: number;
  pulse: NonNullable<Note['pulse']>;
  strength: number;
  pair?: number;
}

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
  private glow: MusicSyncState['pairGlow'] = [0, 0, 0, 0, 0, 0, 0, 0];
  private lastSample = this.anchorTime;
  private lastRipple = -Infinity;

  constructor(onSoundStateChange?: (active: boolean, armed: boolean) => void) {
    this.onSoundStateChange = onSoundStateChange;
    this.scheduleAhead();
    window.setInterval(() => this.scheduleAhead(), 25);
  }

  private now(): number {
    return this.audioClock && this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  private get secondsPerBeat(): number {
    return 60 / (SONGS[this.track].bpm * (this.speedMode === 45 ? 1.24 : 1));
  }

  private beatAt(time: number): number {
    if (!this.playing || this.needleSeconds !== null) return this.anchorBeat;
    return this.anchorBeat + Math.max(0, time - this.anchorTime) / this.secondsPerBeat;
  }

  private cueFrom(beat: number) {
    this.anchorTime = this.now() + .035;
    this.anchorBeat = beat;
    this.scheduledThrough = beat;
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

  /** Fetch the current record ahead of the first gesture. */
  preload() {
    void this.scratch.load(this.track);
  }

  /** A paused record is silent until somebody turns it by hand. */
  private syncOutput() {
    this.ensemble?.setAudible(this.soundOn && (this.playing || this.needleSeconds !== null));
  }

  private updateClock() {
    // When the device suspends audio, keep the silent choreography moving.
    const running = this.ctx?.state === 'running';
    if (running !== this.audioClock) {
      const beat = this.beatAt(this.now());
      this.audioClock = running;
      if (running && this.firstDownbeat) {
        // Wait for the audio device before scheduling the very first chord.
        this.firstDownbeat = false;
        if (this.needleSeconds === null) {
          this.previousBeats += beat;
          this.cueFrom(0);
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
    this.ensemble?.fadeVoices();
    this.cueFrom(0);
    this.playDetentClick(.95);
  }

  setPlaying(playing: boolean) {
    if (playing === this.playing) return;
    this.endScratch();
    const beat = this.beatAt(this.now());
    this.playing = playing;
    if (!playing) this.ensemble?.fadeVoices();
    this.syncOutput();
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
    return Math.round(60 / this.secondsPerBeat);
  }

  beginScratch() {
    if (this.needleSeconds !== null) return;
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
    // Choreography follows the needle, but water ripples must always age forward.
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
    const now = this.now();
    const { beats } = SONGS[this.track];
    const start = Math.max(this.scheduledThrough, this.beatAt(now - .025));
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
          this.cues.push({ time, pulse: note.pulse, strength: note.volume, pair: note.pair });
        }
        if (this.audioClock && this.isSoundActive()) this.ensemble?.play(note, time, seconds);
      }
    }
    this.scheduledThrough = end;
  }

  /** Play a little two-hand answer in the current harmony, panned around the ring. */
  playRipple(pair: number) {
    if (!this.playing || !this.soundOn || !this.ctx || !this.ensemble) return;
    const time = this.ctx.currentTime;
    if (time - this.lastRipple < .065) return;
    this.lastRipple = time;
    const bar = Math.floor(this.beatAt(this.now()) / SONGS[this.track].beats);
    const chord = chordAt(this.track, bar);
    const pan = Math.cos(pair * Math.PI / 4) * .68;
    const seconds = this.secondsPerBeat;
    const index = pair % 4;
    for (let hand = 0; hand < 2; hand++) {
      const pitch = chord[1 + (index + hand) % 4] + (pair < 4 ? 12 : 24);
      const note: Note = {
        voice: hand ? 'marimba' : 'bell', pitch, beat: hand * .22, length: .88,
        volume: hand ? .42 : .8, pan,
      };
      this.ensemble.play(note, time + .006 + note.beat * seconds, seconds);
    }
    this.glow[pair] = 1;
    this.melody = 1;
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
    for (let i = 0; i < this.glow.length; i++) this.glow[i] *= Math.exp(-3.4 * dt);

    // Evaluate the envelope at the true age of each hit, even on a slow frame.
    while (this.cues.length && this.cues[0].time <= now) {
      const { time, pulse, strength, pair } = this.cues.shift()!;
      const age = now - time;
      if (pulse === 'kick') this.kick = Math.max(this.kick, strength * Math.exp(-5.4 * age));
      if (pulse === 'accent') this.accent = Math.max(this.accent, strength * Math.exp(-6.8 * age));
      if (pulse === 'melody') this.melody = Math.max(this.melody, strength * Math.exp(-4.2 * age));
      if (pair !== undefined) this.glow[pair] = Math.max(this.glow[pair], Math.exp(-3.4 * age));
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
      pairGlow: [...this.glow],
      bpm: this.getCurrentBpm(),
    };
  }
}
