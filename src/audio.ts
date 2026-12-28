import type { TrackId } from './data/content';
import { Deck, SECONDS_PER_TURN } from './deck.ts';
import { FEELINGS, feltAfter } from './feelings.ts';
import { Ensemble, type Voice } from './instruments.ts';
import type { Hit } from './record.ts';
import { RECORDS } from './records.ts';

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

type Answer = [voice: Voice, pitch: number, volume: number, beat: number];

const PLAIN = { pace: 1, brightness: 20000 };
/** How fast the pulse of each kind of hit fades again. */
const FADES = { kick: 5.4, accent: 6.8, melody: 4.2 };

export class SynchronizedGrooveEngine {
  private ctx?: AudioContext;
  private ensemble?: Ensemble;
  private deck = new Deck();
  private track: TrackId = 'home';
  private playing = true;
  private speedMode: 33 | 45 = 33;
  private soundOn = false;
  private soundArmed = true;
  private onSoundStateChange?: (active: boolean, armed: boolean) => void;

  // The needle moves with an absolute clock. Animation frames never advance the music.
  private audioClock = false;
  private anchorTime = performance.now() / 1000;
  private anchorPosition = 0;
  private rate = 1;
  /** Seconds on the record while it is held by hand. */
  private needle: number | null = null;
  private previousBeats = 0;
  /** The visitor is listening, but the record has not begun yet. */
  private waiting = true;
  private freedAt = -Infinity;

  private pulses = { kick: 0, accent: 0, melody: 0 };
  private lastSample = this.anchorTime;
  private lastPosition = 0;
  private lastRipple = -Infinity;
  private feeling?: { index: number; beat: number };
  private color = PLAIN;

  constructor(onSoundStateChange?: (active: boolean, armed: boolean) => void) {
    this.onSoundStateChange = onSoundStateChange;
  }

  private now(): number {
    return this.audioClock && this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  private get cut() {
    return RECORDS[this.track];
  }

  /** Seconds on the record. Below zero the first sound is still to come. */
  private positionAt(time: number): number {
    if (this.needle !== null) return this.needle;
    if (!this.playing) return this.anchorPosition;
    return this.anchorPosition + Math.max(0, time - this.anchorTime) * this.rate;
  }

  private position(): number {
    return this.positionAt(this.now());
  }

  /** Continue from this position, first skipping over a stuck groove if the record was just freed. */
  private cueFrom(position: number, skipping = false) {
    this.anchorTime = this.now() + .035;
    this.deck.stop();
    if (this.isSoundActive() && this.playing && this.needle === null) {
      if (skipping) {
        const { beats } = this.cut.score;
        const groove = (beats[2] - beats[1]) / 2;
        this.deck.stutter(beats[1], groove, 3, this.anchorTime);
        position -= 3 * groove * this.rate;
      }
      this.deck.play(this.cut, position, this.rate, this.anchorTime);
      this.waiting = !this.deck.ready;
    }
    this.anchorPosition = position;
    this.lastPosition = position;
    this.lastSample = this.now();
  }

  /** Play the record from its beginning. The water keeps the beat it had. */
  private begin() {
    this.previousBeats += this.cut.beatAt(this.position());
    this.cueFrom(0, performance.now() - this.freedAt < 1500);
    this.previousBeats -= this.cut.beatAt(this.anchorPosition);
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
        this.deck.connect(this.ctx, this.ensemble.recordInput);
        this.ctx.onstatechange = () => this.updateClock();
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => this.updateClock());
      if (this.audioClock) this.cueFrom(this.position());
    } else {
      this.deck.stop(.012);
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

  /** Fetch the current record ahead of the first gesture, and the others behind it. */
  async preload() {
    if (await this.deck.load(this.track, () => this.arrive())) {
      void this.deck.fetchAll(Object.keys(RECORDS) as TrackId[]);
    }
  }

  /** The opening of the record has arrived, or all of it. */
  private arrive() {
    if (!this.isSoundActive() || !this.playing || this.needle !== null) return;
    // Somebody has been listening to silence so far.
    if (this.waiting) return this.begin();
    const at = Math.max(this.now() + .05, this.anchorTime);
    this.deck.play(this.cut, this.positionAt(at), this.rate, at);
  }

  /** A paused record is silent until somebody turns it by hand. */
  private syncOutput() {
    this.ensemble?.setAudible(this.soundOn && (this.playing || this.needle !== null));
  }

  private updateClock() {
    // When the device suspends audio, keep the silent river moving.
    const running = this.ctx?.state === 'running';
    if (running !== this.audioClock) {
      const position = this.position();
      this.anchorPosition = position;
      this.audioClock = running;
      this.anchorTime = this.now();
      // Wait for the audio device before the needle goes down for the first time.
      if (running && this.waiting && this.playing && this.needle === null) this.begin();
      else this.cueFrom(position);
    }
    this.onSoundStateChange?.(this.isSoundActive(), this.soundArmed);
  }

  setTrack(next: TrackId) {
    if (next === this.track) return;
    this.endScratch();
    this.previousBeats += this.cut.beatAt(this.position());
    this.track = next;
    this.deck.stop(.07);
    this.ensemble?.fadeVoices(.3);
    this.waiting = true;
    void this.preload();
    this.cueFrom(0);
    this.previousBeats -= this.cut.beatAt(0);
    this.playDetentClick(.95);
  }

  setPlaying(playing: boolean) {
    if (playing === this.playing) return;
    this.endScratch();
    const position = this.position();
    this.playing = playing;
    if (!playing && this.isSoundActive()) {
      // Stillness is part of the music. It runs down into one long low tone.
      this.anchorPosition = position;
      this.deck.brake();
      const [root] = this.cut.chordAt(position);
      this.ensemble?.rest(this.tuned(root < 36 ? root + 12 : root));
      return;
    }
    this.ensemble?.fadeVoices(.5);
    this.syncOutput();
    if (playing && this.waiting && this.isSoundActive()) this.begin();
    else this.cueFrom(position);
  }

  setSpeed(rpm: 33 | 45) {
    this.speedMode = rpm;
  }

  getCurrentBpm(): number {
    return Math.round(this.cut.score.bpm * this.speed);
  }

  private get speed(): number {
    return this.speedMode === 45 ? 1.24 : 1;
  }

  /** Let the music pick up a visitor where they are, and lead them back over the next bars. */
  feel(index: number) {
    this.feeling = { index, beat: this.previousBeats + this.cut.beatAt(this.position()) };
  }

  /** The motor changes its speed smoothly. A feeling bends it a little for a while. */
  private steer(now: number, dt: number) {
    const position = this.positionAt(now);
    if (this.feeling) {
      const age = this.previousBeats + this.cut.beatAt(position) - this.feeling.beat;
      const { pace, brightness } = FEELINGS[this.feeling.index].music;
      const felt = feltAfter(age);
      const weight = Math.min(1, age / 1.5) * felt;
      this.color = !felt ? PLAIN : {
        pace: 1 + (pace - 1) * weight,
        brightness: PLAIN.brightness * (brightness / PLAIN.brightness) ** weight,
      };
      if (!felt) this.feeling = undefined;
      this.ensemble?.setBrightness(this.color.brightness);
    }
    const goal = this.speed * this.color.pace;
    if (goal === this.rate) return;
    const next = this.rate + (goal - this.rate) * (1 - Math.exp(-dt / .12));
    this.anchorPosition = position;
    this.anchorTime = Math.max(now, this.anchorTime);
    this.rate = Math.abs(goal - next) < .0005 ? goal : next;
    this.deck.setRate(this.rate);
  }

  beginScratch() {
    if (this.needle !== null) return;
    this.needle = Math.max(0, this.position());
    this.deck.stop();
    this.syncOutput();
  }

  scratchBy(turns: number, elapsed: number) {
    if (this.needle === null) return;
    const { cut } = this;
    const travel = turns * SECONDS_PER_TURN;
    const before = cut.beatAt(this.needle);
    const beats = Math.abs(cut.beatAt(Math.max(0, this.needle + travel)) - before);
    this.needle += travel;
    // In front of the opening groove the record comes round from its end.
    if (this.needle < 0) this.needle += cut.span;
    // The music follows the needle, but waves on the water must always age forward.
    this.previousBeats += before + beats - cut.beatAt(this.needle);
    this.lastPosition = this.needle;
    this.pulses.accent = Math.max(this.pulses.accent, Math.min(1, Math.abs(travel) * 25));
    if (this.soundOn) this.deck.move(cut.wrap(this.needle), travel, elapsed);
  }

  endScratch() {
    if (this.needle === null) return;
    const position = this.needle;
    this.needle = null;
    this.syncOutput();
    this.cueFrom(position);
  }

  /** Everything played along with a recording has to follow its tuning and its speed. */
  private tuned(pitch: number): number {
    return pitch + this.cut.score.tuning + 12 * Math.log2(this.rate);
  }

  private get secondsPerBeat(): number {
    return 60 / (this.cut.score.bpm * this.rate);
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
    const chord = this.cut.chordAt(this.position());
    const [root] = chord;
    const upper = (step: number) => chord[1 + (place + step) % 4];
    const answers: Answer[] = [
      [['bass', place % 2 ? root + 7 : root < 36 ? root + 12 : root, .72, 0], ['open', 0, .6, 0]],
      [['nylon', upper(0) + (place < 4 ? 0 : 12), 1, 0], ['keys', upper(1), .55, .22]],
      [['bell', upper(0) + (place < 4 ? 12 : 24), .8, 0], ['flute', upper(1) + 12, .4, .22]],
    ][depth] as Answer[];
    for (const [voice, pitch, volume, beat] of answers) this.touch(voice, pitch, volume, beat, place, time);
    this.pulses.melody = 1;
  }

  /** The circle is complete: eight voices around the ring climb into one chord. */
  playCircle() {
    if (!this.playing || !this.soundOn || !this.ctx || !this.ensemble) return;
    const time = this.ctx.currentTime;
    const [root, ...upper] = this.cut.chordAt(this.position());
    // A widely spread chord has notes an octave apart already.
    const steps = [...new Set([0, 12, 24].flatMap(octave => upper.map(pitch => pitch + octave)))].sort((a, b) => a - b);
    const climb = [root < 36 ? root + 12 : root, ...steps.slice(0, 7)];
    climb.forEach((pitch, place) => {
      this.touch(place ? 'marimba' : 'bass', pitch, .8, place * .17, place, time);
      this.touch('bell', pitch + (place < 3 ? 24 : 12), .42, place * .17 + .08, place, time, 3);
      if (place && place < 5) this.touch('strings', pitch, .6, .9, place * 2, time, 5);
    });
    this.pulses.melody = this.pulses.accent = 1;
  }

  private touch(voice: Voice, pitch: number, volume: number, beat: number, place: number, time: number, length = .88) {
    const pan = voice === 'bass' ? 0 : Math.cos(place * Math.PI / 4) * .68;
    const seconds = this.secondsPerBeat;
    this.ensemble?.play(
      { voice, pitch: pitch && this.tuned(pitch), volume, length: length * seconds, pan }, time + .006 + beat * seconds,
    );
  }

  playDetentClick(pitch = 1) {
    if (this.playing && this.isSoundActive()) this.ensemble?.click(pitch);
  }

  sampleSync(): MusicSyncState {
    const now = this.now();
    const dt = Math.max(0, now - this.lastSample);
    this.lastSample = now;
    this.steer(now, dt);
    const position = this.positionAt(now);

    const { pulses } = this;
    for (const kind of ['kick', 'accent', 'melody'] as const) pulses[kind] *= Math.exp(-FADES[kind] * dt);
    // Evaluate the envelope at the true age of each hit, even on a slow frame.
    const hits = this.needle === null
      ? this.cut.hitsBetween(Math.max(this.lastPosition, position - .5), position) : [];
    for (const { pulse, strength, position: struck } of hits) {
      const age = (position - struck) / this.rate;
      pulses[pulse] = Math.max(pulses[pulse], strength * Math.exp(-FADES[pulse] * age));
    }
    this.lastPosition = Math.max(this.lastPosition, position);

    const trackBeat = this.cut.beatAt(position);
    const bars = trackBeat / this.cut.score.meter;
    return {
      beatFloat: this.previousBeats + trackBeat,
      trackBeat,
      barPhase: bars - Math.floor(bars),
      beatPhase: trackBeat - Math.floor(trackBeat),
      kickPulse: pulses.kick,
      accentPulse: pulses.accent,
      melodyPulse: pulses.melody,
      phraseBreath: (1 - Math.cos(bars * Math.PI)) * .5,
      hits,
      bpm: this.getCurrentBpm(),
    };
  }
}
