import type { RecordId } from './data/content';
import { Deck, SECONDS_PER_TURN } from './deck.ts';
import { GROOVES, RIVER_KIT, struckAt, type Drum } from './drums.ts';
import { FEELINGS, feltAfter } from './feelings.ts';
import { Ensemble, type Voice } from './instruments.ts';
import type { Mixer } from './mixer.ts';
import type { Cut, Hit } from './record.ts';
import { ensureRecord, getRecord, hasRecord } from './records.ts';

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
  /** The beat of the bar that is heard, counted from 0. */
  count: number;
  /** Turns that the record has just been spun by rewind, slip-reverse or brake. */
  spun?: number;
  /** Progress through a drop rise, from 0 to 1. */
  rise?: number;
  /** Everything has just fallen into place after a long rise. */
  landed: boolean;
  /** Active trance-gate strobe pulse (0..1) while Chop is engaged. */
  chopStrobe: number;
  /** Current groove position in seconds (wrapped to the record span), used for hot cue pins. */
  grooveSec: number;
}

/** All tools available across Side B's two performance banks. */
export type Tool = 'beat' | 'loop' | 'echo' | 'rewind' | 'drop' | 'rev' | 'chop' | 'brake' | 'siren' | 'rec';

/** Supported loop / slip-roll subdivisions in beats. */
export type RollSize = 2 | 1 | .5 | .25 | .125;
export const ROLL_SIZES: readonly RollSize[] = [2, 1, .5, .25, .125];

interface OverdubHit {
  drum: Drum;
  volume: number;
  rate: number;
  place: number;
}

type Answer = [voice: Voice, pitch: number, volume: number, beat: number];

const PLAIN = { pace: 1, brightness: 20000 };
/** How fast the pulse of each kind of hit fades again. */
const FADES = { kick: 5.4, accent: 6.8, melody: 4.2 };

/** Beats in a default loop. An even number keeps the clapping hands where they belong. */
const CAUGHT_BEATS: RollSize = 2;
/** Pitch fader maximum bend (+/- 16%) and center click detent. */
export const PITCH_RANGE = .16;
export const PITCH_DETENT = .008;
export const CUE_SLOTS = 3;
/** Drums are ordered so many seconds ahead. A page in the background is only woken once a second. */
const AHEAD = .16;
const FAR_AHEAD = 1.4;
/** The rewind: how long it takes, and how much music flies past. */
const REWIND = { seconds: .95, music: 2.5 };
const SHORTEST_RISE = 1.7;
/** The notes of all recordings begin this long before the beats in their scores, as measured. */
const EARLY = .012;

export class SynchronizedGrooveEngine {
  private ctx?: AudioContext;
  private ensemble?: Ensemble;
  private deck = new Deck();
  private track: RecordId = 'home';
  private playing = true;
  private speedMode: 33 | 45 = 33;
  private pitchBend = 0;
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

  private pulses = { kick: 0, accent: 0, melody: 0 };
  private lastSample = this.anchorTime;
  private lastPosition = 0;
  private lastRipple = -Infinity;
  private feeling?: { index: number; beat: number };
  private color = PLAIN;

  private mixer?: Mixer;
  private tools = new Set<Tool>();
  private filter = 0;
  private phaser = 0;
  private pace = 0;
  private onMix?: () => void;

  /** The few beats (or sub-beat roll) that go round while Loop/Roll is on. */
  private caught?: Cut;
  private rollSize: RollSize = CAUGHT_BEATS;
  /** Slip timeline anchor for tight Rolls (< 2 beats) and Slip-Reverse so releasing snaps back on-beat. */
  private slipOrigin?: { time: number; position: number };

  /** Performative vinyl brake state (decelerates to 0 while held, spins back up on release). */
  private brakeState?: { start: number; position: number; factor: number };
  /** Slip-reverse live position while running backwards. */
  private reversePos?: number;

  /** The next quarter of a beat for drums, overdubs and chop gate. */
  private step?: number;
  private drummer?: ReturnType<typeof setInterval>;
  /** Scheduled visual events (kicks, overdub hits, chop strobes). */
  private ordered: { at: number; strength: number; kind: 'kick' | 'accent' | 'chop'; place?: number }[] = [];
  private chopStrobe = 0;

  private riseStart = 0;
  private landing?: number;
  private spin?: { start: number; travel: number; done: number };
  private spun?: number;

  /** Three hot cue pins per record (in wrapped groove seconds). */
  private cues = new Map<RecordId, (number | null)[]>();
  /** Per-record 1-bar live overdub pattern keyed by 16th-note step index. */
  private overdubs = new Map<RecordId, Map<number, OverdubHit[]>>();

  constructor(onSoundStateChange?: (active: boolean, armed: boolean) => void, onMix?: () => void) {
    this.onSoundStateChange = onSoundStateChange;
    this.onMix = onMix;
  }

  private now(): number {
    return this.audioClock && this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  private get cut(): Cut {
    return this.caught ?? getRecord(this.track);
  }

  /** Seconds on the record. Below zero the first sound is still to come. */
  private positionAt(time: number): number {
    if (this.needle !== null) return this.needle;
    if (this.brakeState) return this.brakeState.position;
    if (this.reversePos !== undefined) return this.reversePos;
    if (!this.playing) return this.anchorPosition;
    return this.anchorPosition + Math.max(0, time - this.anchorTime) * this.rate;
  }

  private position(): number {
    return this.positionAt(this.now());
  }

  /** Continue from this position. */
  private cueFrom(position: number, spinUp = false) {
    this.anchorTime = this.now() + .035;
    this.deck.stop();
    this.hush(true);
    if (this.isSoundActive() && this.playing && this.needle === null && !this.brakeState && this.reversePos === undefined) {
      this.lower(position, this.anchorTime, spinUp);
      this.waiting = !this.deck.ready;
      this.onSoundStateChange?.(this.isSoundActive(), this.soundArmed);
    }
    this.anchorPosition = position;
    this.lastPosition = position;
    this.lastSample = this.now();
  }

  private lower(position: number, at: number, spinUp = false) {
    this.deck.play(this.cut, position, this.rate, at, this.caught !== undefined, spinUp);
  }

  /** Play the record from its beginning. The water keeps the beat it had. */
  private begin() {
    this.previousBeats += this.cut.beatAt(this.position());
    this.cueFrom(0);
    this.previousBeats -= this.cut.beatAt(0);
  }

  isSoundActive(): boolean {
    return this.soundOn && this.ctx?.state === 'running';
  }

  isSoundArmed(): boolean {
    return this.soundArmed;
  }

  /** Sound has been asked for, and the recording is still on its way. */
  isLoading(): boolean {
    return this.soundOn && this.waiting && this.playing;
  }

  /** Let a visitor in a quiet room silence the page before entering, or arm sound again. */
  toggleArmed(): boolean {
    this.soundArmed = !this.soundArmed;
    this.onSoundStateChange?.(this.isSoundActive(), this.soundArmed);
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
        this.mixer = this.ensemble.mixer;
        this.mixer.setFilter(this.filter);
        this.mixer.setPhaser?.(this.phaser);
        this.makeRoom();
        this.mixer.setEcho(this.tools.has('echo'));
        this.mixer.setPace(this.pace);
        this.ctx.onstatechange = () => this.updateClock();
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => this.updateClock());
      if (this.audioClock) this.cueFrom(this.position());
      void this.loadSelected();
    } else {
      this.deck.stop(.012);
      this.hush();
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

  /** Wait until the gesture has selected its destination before requesting audio. */
  private async loadSelected() {
    const target = this.track;
    // Drop back to silent navigation on a broken connection. The sound button can retry.
    const failed = () => {
      if (this.track === target && this.soundOn) this.toggleSound();
    };
    try {
      await ensureRecord(target);
    } catch {
      failed();
      return;
    }
    if (this.track !== target || !this.soundOn) return;
    await this.deck.load(target, () => this.arrive(), failed);
  }

  /** The opening of the record has arrived, or all of it. */
  private arrive() {
    if (!this.isSoundActive() || !this.playing || this.needle !== null || this.brakeState || this.reversePos !== undefined) return;
    // Somebody has been listening to silence so far.
    if (this.waiting) {
      this.begin();
      this.onSoundStateChange?.(this.isSoundActive(), this.soundArmed);
      return;
    }
    const at = Math.max(this.now() + .05, this.anchorTime);
    this.lower(this.positionAt(at), at);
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

  /** Put on another record. With some patience, those that are only flipped past are never loaded. */
  setTrack(next: RecordId, patience = 0) {
    if (next === this.track) return;
    this.endScratch();
    this.release();
    this.stopReverse(false);
    this.stopBrake(false);
    this.setTool('siren', false);
    this.previousBeats += this.cut.beatAt(this.position());
    this.track = next;
    this.makeRoom();
    this.deck.stop(.07);
    this.deck.unload();
    this.ensemble?.fadeVoices(.3);
    this.waiting = true;
    this.ensureScheduler();
    if (hasRecord(next)) {
      this.cueFrom(0);
      this.previousBeats -= this.cut.beatAt(0);
    } else {
      void ensureRecord(next).then(() => {
        if (this.track !== next) return;
        this.cueFrom(0);
        this.previousBeats -= this.cut.beatAt(0);
      }, () => {
        // The animation can continue with the opening score while offline.
      });
    }
    const load = () => {
      if (this.track === next && this.soundOn) void this.loadSelected();
    };
    if (patience) setTimeout(load, patience);
    else load();
    this.playDetentClick(.95);
    this.onMix?.();
  }

  setPlaying(playing: boolean) {
    if (playing === this.playing) return;
    this.endScratch();
    this.stopReverse(false);
    this.stopBrake(false);
    this.setTool('siren', false);
    const position = this.position();
    this.playing = playing;
    if (!playing && this.isSoundActive()) {
      // Stillness is part of the music. It runs down into one long low tone.
      this.anchorPosition = position;
      this.deck.brake();
      this.hush();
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
    this.onMix?.();
  }

  getPitch(): number {
    return this.pitchBend;
  }

  /** Continuous Technics-style pitch bend (-16% to +16%) with a gentle zero center click. */
  setPitch(bend: number) {
    const clamped = Math.max(-PITCH_RANGE, Math.min(PITCH_RANGE, bend));
    const next = Math.abs(clamped) < PITCH_DETENT ? 0 : clamped;
    if (next === this.pitchBend) return;
    this.pitchBend = next;
    this.onMix?.();
  }

  getCurrentBpm(): number {
    return Math.round(this.cut.score.bpm * this.speed);
  }

  private get speed(): number {
    return (this.speedMode === 45 ? 1.24 : 1) * (1 + this.pitchBend);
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
    // Three quarters of a beat between two echoes let them dance around it.
    const pace = this.secondsPerBeat * .75;
    if (Math.abs(pace - this.pace) > .004) this.mixer?.setPace(this.pace = pace);
    const goal = this.speed * this.color.pace;
    // A rise has been timed to land on a beat, and must not be hurried.
    if (goal === this.rate || this.landing !== undefined) return;
    const next = this.rate + (goal - this.rate) * (1 - Math.exp(-dt / .12));
    if (!this.brakeState && this.reversePos === undefined) {
      this.anchorPosition = position;
      this.anchorTime = Math.max(now, this.anchorTime);
    }
    this.rate = Math.abs(goal - next) < .0005 ? goal : next;
    if (!this.brakeState) this.deck.setRate(this.rate);
  }

  /**
   * Take hold of the few beats (or sub-beat roll) that are playing now, or let the record go on.
   * For tight slip-rolls (< 2 beats), letting go snaps cleanly back to the underlying slip beat.
   */
  private catch(caught?: Cut, snapToSlip = false) {
    const at = Math.max(this.now() + .05, this.anchorTime);
    const old = this.cut, position = this.positionAt(at);
    let targetPos = old.wrap(position);
    if (!caught && snapToSlip && this.slipOrigin) {
      const full = getRecord(this.track);
      const elapsed = Math.max(0, at - this.slipOrigin.time);
      targetPos = full.wrap(this.slipOrigin.position + elapsed * this.rate);
    }
    if (!caught) this.slipOrigin = undefined;
    this.caught = caught;
    const beats = old.beatAt(position) - this.cut.beatAt(targetPos);
    this.previousBeats += beats;
    this.anchorPosition = targetPos - Math.max(0, at - this.anchorTime) * this.rate;
    this.lastPosition = targetPos;
    if (this.step !== undefined) this.step -= Math.round(beats * 4);
    if (this.needle === null && this.playing && this.isSoundActive() && !this.brakeState && this.reversePos === undefined) {
      this.lower(targetPos, at);
    }
  }

  private release() {
    if (!this.caught) return;
    const wasRoll = this.rollSize < CAUGHT_BEATS;
    this.rollSize = CAUGHT_BEATS;
    this.catch(undefined, wasRoll);
    this.mark('loop', false);
  }

  getRollSize(): RollSize {
    return this.rollSize;
  }

  /** Tighten or start a slip-roll subdivision (2, 1, 1/2, 1/4, 1/8 beats). */
  setRoll(beats: RollSize) {
    if (this.needle !== null || this.brakeState || this.reversePos !== undefined) return;
    if (this.isSoundActive() && this.waiting) return;
    const now = this.now();
    const at = Math.max(now + .05, this.anchorTime);
    if (!this.slipOrigin && beats < CAUGHT_BEATS) {
      this.slipOrigin = { time: at, position: getRecord(this.track).wrap(this.positionAt(at)) };
    }
    this.rollSize = beats;
    const full = getRecord(this.track);
    const sourcePos = this.caught ? this.caught.loopStart + .005 : this.positionAt(at);
    this.catch(full.caught(sourcePos, beats));
    this.mark('loop', true);
    this.onMix?.();
  }

  private mark(tool: Tool, on: boolean) {
    if (this.tools.has(tool) === on) return;
    if (on) this.tools.add(tool);
    else this.tools.delete(tool);
    this.onMix?.();
  }

  uses(tool: Tool): boolean {
    return this.tools.has(tool);
  }

  getFilter(): number {
    return this.filter;
  }

  /** From -1, only the depths, to 1, only the heights. */
  setFilter(turn: number) {
    this.filter = turn;
    this.mixer?.setFilter(turn);
    this.onMix?.();
  }

  getPhaser(): number {
    return this.phaser;
  }

  /** From -1 (slow deep sweep) through 0 (bypass) to +1 (fast bright jet sweep). */
  setPhaser(turn: number) {
    this.phaser = turn;
    this.mixer?.setPhaser?.(turn);
    this.onMix?.();
  }

  bendSiren(bend: number) {
    if (this.tools.has('siren')) this.mixer?.bendSiren?.(bend);
  }

  /** Hot cue pins (3 slots per record). */
  getCues(): (number | null)[] {
    let list = this.cues.get(this.track);
    if (!list) {
      list = Array(CUE_SLOTS).fill(null);
      this.cues.set(this.track, list);
    }
    return list;
  }

  /** Visual angles (0..360 deg) of any set cue pins on the current record. */
  getCueAngles(): (number | null)[] {
    return this.getCues().map((pos) => (pos === null ? null : ((pos / SECONDS_PER_TURN) * 360) % 360));
  }

  /** Tap an empty slot to drop a cue pin on the groove; tap a set slot to jump straight back to it. */
  triggerCue(slot: number): 'set' | 'jump' {
    const list = this.getCues();
    const index = Math.max(0, Math.min(CUE_SLOTS - 1, slot));
    const saved = list[index];
    if (saved === null) {
      list[index] = this.cut.wrap(Math.max(0, this.position()));
      this.playDetentClick(1.25 + index * .1);
      this.onMix?.();
      return 'set';
    }
    this.endScratch();
    this.release();
    this.stopReverse(false);
    this.stopBrake(false);
    const oldPos = this.position();
    const full = getRecord(this.track);
    this.previousBeats += full.beatAt(oldPos) - full.beatAt(saved);
    this.cueFrom(saved);
    this.pulses.accent = 1;
    this.onMix?.();
    return 'jump';
  }

  clearCue(slot: number) {
    const list = this.getCues();
    const index = Math.max(0, Math.min(CUE_SLOTS - 1, slot));
    if (list[index] === null) return;
    list[index] = null;
    this.playDetentClick(.78);
    this.onMix?.();
  }

  /** Is there a recorded 1-bar river drum overdub on the current record? */
  hasOverdub(): boolean {
    return (this.overdubs.get(this.track)?.size ?? 0) > 0;
  }

  clearOverdub() {
    const map = this.overdubs.get(this.track);
    if (!map?.size) return;
    map.clear();
    this.ensureScheduler();
    this.playDetentClick(.76);
    this.onMix?.();
  }

  /** Side B outer mosaic ring: 8-pad live drum & FX kit + optional 1-bar quantized overdub. */
  playDrumPad(place: number, depth: number): Drum {
    const idx = ((place % RIVER_KIT.length) + RIVER_KIT.length) % RIVER_KIT.length;
    const drum = RIVER_KIT[idx];
    const volume = .78 + depth * .12;
    const rate = .88 + depth * .13;
    if (this.isSoundActive() && this.ctx) {
      this.mixer?.hit(drum, volume, this.ctx.currentTime + .004, undefined, rate);
    }
    if (drum === 'kick') this.pulses.kick = Math.max(this.pulses.kick, volume);
    else if (drum === 'zap' || drum === 'crash') this.pulses.melody = 1;
    else this.pulses.accent = Math.max(this.pulses.accent, volume);

    if (this.tools.has('rec') && this.playing && this.needle === null) {
      const stepsPerBar = this.cut.score.meter * 4;
      const trackBeat = this.cut.beatAt(this.position());
      const stepInBar = ((Math.round(this.cut.heard(trackBeat) * 4) % stepsPerBar) + stepsPerBar) % stepsPerBar;
      let pattern = this.overdubs.get(this.track);
      if (!pattern) {
        pattern = new Map();
        this.overdubs.set(this.track, pattern);
      }
      const list = pattern.get(stepInBar) ?? [];
      if (!list.some((h) => h.drum === drum)) {
        list.push({ drum, volume: volume * .88, rate, place: idx });
        pattern.set(stepInBar, list);
      }
      this.ensureScheduler();
      this.onMix?.();
    }
    return drum;
  }

  /** Put away every active DJ tool, open Filter/Phaser, reset Pitch, and clear overdub. */
  resetMix() {
    this.setFilter(0);
    this.setPhaser(0);
    this.setPitch(0);
    this.clearOverdub();
    for (const tool of ['beat', 'loop', 'echo', 'rev', 'chop', 'brake', 'siren', 'rec'] as const) {
      this.setTool(tool, false);
    }
    if (this.landing !== undefined) this.hush();
    this.onMix?.();
  }

  /** Are any live DJ effects, filters, pitch bend, or overdubs active? */
  isMixing(): boolean {
    return this.filter !== 0 || this.phaser !== 0 || this.pitchBend !== 0 || this.hasOverdub()
      || (['beat', 'loop', 'echo', 'rev', 'chop', 'brake', 'siren', 'rec'] as const).some((tool) => this.tools.has(tool));
  }

  private needsScheduler(): boolean {
    return this.tools.has('beat') || this.tools.has('chop') || this.hasOverdub();
  }

  private ensureScheduler() {
    clearInterval(this.drummer);
    this.drummer = undefined;
    if (this.needsScheduler()) {
      this.step = undefined;
      this.drummer = setInterval(() => this.drum(), 45);
    }
  }

  /** Use a tool on the hidden side, or put it away. Rewind and drop end by themselves. */
  setTool(tool: Tool, on: boolean) {
    if (on === this.tools.has(tool)) return;
    // A hand on the record holds the music, so there is nothing to catch or to spin.
    if (on && this.needle !== null && tool !== 'beat' && tool !== 'echo' && tool !== 'siren' && tool !== 'rec') return;

    if (tool === 'loop') {
      if (on && this.isSoundActive() && this.waiting) return;
      if (on) {
        this.rollSize = CAUGHT_BEATS;
        this.slipOrigin = undefined;
        this.catch(this.cut.caught(this.positionAt(Math.max(this.now() + .05, this.anchorTime)), CAUGHT_BEATS));
      } else {
        const wasRoll = this.rollSize < CAUGHT_BEATS;
        this.rollSize = CAUGHT_BEATS;
        this.catch(undefined, wasRoll);
      }
    }
    if (tool === 'echo') this.mixer?.setEcho(on);
    if (tool === 'rewind') {
      if (!on || !this.playing) return;
      this.rewind();
    }
    if (tool === 'drop') {
      if (!on || !this.playing) return;
      this.rise();
    }
    if (tool === 'rev') {
      if (on) {
        if (!this.playing || (this.isSoundActive() && this.waiting)) return;
        this.startReverse();
      } else {
        this.stopReverse(true);
      }
    }
    if (tool === 'brake') {
      if (on) {
        if (!this.playing) return;
        this.startBrake();
      } else {
        this.stopBrake(true);
      }
    }
    if (tool === 'chop') {
      if (!on) {
        this.mixer?.clearChop?.();
        this.chopStrobe = 0;
      }
    }
    if (tool === 'siren') {
      if (on) {
        if (this.isSoundActive()) this.mixer?.startSiren?.(0);
        this.pulses.melody = 1;
      } else {
        this.mixer?.stopSiren?.();
      }
    }

    this.mark(tool, on);

    if (tool === 'beat' || tool === 'chop') {
      if (tool === 'beat') this.makeRoom();
      if (!this.needsScheduler()) {
        clearInterval(this.drummer);
        this.drummer = undefined;
        this.hush();
      } else {
        this.ensureScheduler();
      }
    }
  }

  private startReverse() {
    this.release();
    this.stopBrake(false);
    const now = this.now();
    const pos = this.cut.wrap(Math.max(0, this.positionAt(now)));
    this.slipOrigin = { time: now, position: pos };
    this.reversePos = pos;
    this.hush(true);
    if (this.isSoundActive()) this.deck.playReverse?.(pos, this.rate, now + .01);
  }

  private stopReverse(resume: boolean) {
    if (this.reversePos === undefined) return;
    const now = this.now();
    const full = getRecord(this.track);
    const fromPos = this.reversePos;
    const targetPos = this.slipOrigin
      ? full.wrap(this.slipOrigin.position + Math.max(0, now - this.slipOrigin.time) * this.rate)
      : fromPos;
    this.reversePos = undefined;
    this.slipOrigin = undefined;
    this.mark('rev', false);
    if (resume) {
      this.previousBeats += full.beatAt(fromPos) - full.beatAt(targetPos);
      this.cueFrom(targetPos);
    }
  }

  private startBrake() {
    this.release();
    this.stopReverse(false);
    const now = this.now();
    const pos = this.cut.wrap(Math.max(0, this.positionAt(now)));
    this.brakeState = { start: now, position: pos, factor: 1 };
    this.hush(true);
    if (this.isSoundActive()) {
      if (this.deck.brakeHold) this.deck.brakeHold();
      else this.deck.brake();
    }
  }

  private stopBrake(resume: boolean) {
    if (!this.brakeState) return;
    const pos = this.brakeState.position;
    this.brakeState = undefined;
    this.mark('brake', false);
    if (resume && this.playing) {
      this.cueFrom(pos, true);
    }
  }

  /** The record steps back for our bass drum. One that brings its own stays in front. */
  private makeRoom() {
    this.mixer?.setBeat(this.tools.has('beat') && GROOVES[this.track].kick !== undefined);
  }

  /** When the notes on this beat will begin, on the clock. */
  private timeOf(beat: number): number {
    return this.anchorTime + (this.cut.positionOf(beat) - EARLY - this.anchorPosition) / this.rate;
  }

  /** Order drums, live overdubs and trance-gate chops that are due next on the beat grid. */
  private drum() {
    if (!this.needsScheduler() || !this.playing || this.needle !== null || this.brakeState || this.reversePos !== undefined) return;
    const audible = this.isSoundActive(), { cut } = this, now = this.now();
    if (audible && this.waiting) return;
    const ahead = globalThis.document?.hidden ? FAR_AHEAD : AHEAD;
    const beatOn = this.tools.has('beat');
    const chopOn = this.tools.has('chop');
    const overdub = this.overdubs.get(this.track);
    const stepsPerBar = cut.score.meter * 4;
    const chopEvery = this.getCurrentBpm() >= 105 ? 1 : 2;
    this.step ??= Math.ceil(cut.beatAt(this.positionAt(now + .02)) * 4);
    for (;; this.step++) {
      // A page that slept too long leaves out what it has missed.
      const at = this.timeOf(this.step / 4);
      if (at > now + ahead) return;
      if (at < now) continue;
      const heard = Math.round(cut.heard(this.step / 4) * 4);
      const swing = heard % 4 === 2 ? this.timeOf(this.step / 4 + (GROOVES[this.track].swing ?? 0)) : at;
      if (beatOn) {
        for (const [drum, volume] of struckAt(this.track, heard)) this.strike(drum, volume, swing);
      }
      if (overdub?.size) {
        const stepInBar = ((heard % stepsPerBar) + stepsPerBar) % stepsPerBar;
        const hits = overdub.get(stepInBar);
        if (hits) {
          for (const h of hits) {
            if (audible) this.mixer?.hit(h.drum, h.volume, at, undefined, h.rate);
            this.ordered.push({ at, strength: h.volume, kind: h.drum === 'kick' ? 'kick' : 'accent', place: h.place });
          }
        }
      }
      if (chopOn && this.step % chopEvery === 0) {
        const dur = this.secondsPerBeat * (chopEvery / 4);
        if (audible) this.mixer?.chop?.(at, dur);
        this.ordered.push({ at, strength: 1, kind: 'chop' });
      }
    }
  }

  private strike(drum: Drum, volume: number, at: number) {
    if (this.isSoundActive()) this.mixer?.hit(drum, volume, at);
    if (drum === 'kick') this.ordered.push({ at, strength: volume, kind: 'kick' });
  }

  /** The tension grows until a coming downbeat. There everything falls into place, with the drums. */
  private rise() {
    const { cut } = this, now = this.now(), { meter } = this.cut.score;
    // The long bars of the Aria would take too much patience.
    const stride = meter > 4 ? 2 : meter;
    const beat = Math.ceil(cut.beatAt(this.positionAt(now + SHORTEST_RISE)) / stride) * stride;
    const first = Math.ceil(cut.beatAt(this.positionAt(now + .03)) * 4), last = beat * 4 - 2;
    const at = this.timeOf(beat);
    this.setTool('beat', true);
    this.hush();
    this.filter = 0;
    if (this.isSoundActive()) this.mixer?.rise(this.timeOf(last / 4), at);
    for (let step = first; step < last; step++) {
      const way = (step - first) / (last - first);
      if (step % 2 && way < .5) continue;
      this.strike('clap', .12 + .6 * way * way, this.timeOf(step / 4));
      this.ordered.push({ at: this.timeOf(step / 4), strength: .2 + .4 * way, kind: 'kick' });
    }
    this.step = beat * 4;
    this.riseStart = now;
    this.landing = at;
  }

  /** Spin the record backwards, like a hand would. */
  private rewind() {
    this.release();
    this.stopReverse(false);
    this.stopBrake(false);
    this.beginScratch();
    const needle = this.needle!, cut = this.cut;
    // Come out on a beat, so that the music goes on as if nothing had happened.
    const beat = Math.max(0, Math.round(cut.beatAt(needle - REWIND.music) / 2) * 2);
    this.spin = { start: this.now(), travel: Math.max(.3, needle - cut.positionOf(beat) + .03), done: 0 };
  }

  private advanceSpin(now: number, dt: number) {
    this.spun = undefined;
    if (this.brakeState) {
      const prev = this.brakeState.factor;
      this.brakeState.factor = prev * Math.exp(-dt / .22);
      const travel = this.rate * this.brakeState.factor * dt;
      this.brakeState.position = this.cut.wrap(this.brakeState.position + travel);
      this.spun = travel / SECONDS_PER_TURN;
      return;
    }
    if (this.reversePos !== undefined) {
      const travel = this.rate * dt;
      const before = this.cut.beatAt(this.reversePos);
      this.reversePos -= travel;
      if (this.reversePos < 0) this.reversePos += this.cut.span;
      const after = this.cut.beatAt(this.reversePos);
      // Waves on the river still age forward while the platter runs backwards!
      this.previousBeats += before + Math.abs(before - after) - after;
      this.spun = -travel / SECONDS_PER_TURN;
      return;
    }
    if (!this.spin) return;
    const { start, travel, done } = this.spin, way = Math.min(1, (now - start) / REWIND.seconds);
    const reached = travel * (1 - (1 - way) ** 1.8);
    this.spun = (done - reached) / SECONDS_PER_TURN;
    this.spin.done = reached;
    this.scratchBy(this.spun, Math.max(.004, dt));
    if (way === 1) this.endScratch();
  }

  /** Drop everything that was ordered ahead. */
  private hush(keepSiren = false) {
    if (!keepSiren) this.mark('siren', false);
    this.mixer?.hush();
    this.step = undefined;
    this.ordered = [];
    this.chopStrobe = 0;
    if (this.landing === undefined) return;
    this.landing = undefined;
    this.mark('drop', false);
  }

  beginScratch() {
    if (this.spin) {
      // A hand takes over from the rewind.
      this.spin = undefined;
      this.mark('rewind', false);
    }
    this.stopReverse(false);
    this.stopBrake(false);
    if (this.needle !== null) return;
    this.release();
    this.needle = Math.max(0, this.position());
    this.deck.stop();
    this.hush(true);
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
    this.spin = undefined;
    this.mark('rewind', false);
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
    this.advanceSpin(now, dt);
    this.drum();
    const position = this.positionAt(now);

    const { pulses } = this;
    for (const kind of ['kick', 'accent', 'melody'] as const) pulses[kind] *= Math.exp(-FADES[kind] * dt);
    this.chopStrobe *= Math.exp(-14 * dt);
    // Evaluate the envelope at the true age of each hit, even on a slow frame.
    const hits: Hit[] = [];
    const strike = (hit: Hit, age: number) => {
      hits.push(hit);
      pulses[hit.pulse] = Math.max(pulses[hit.pulse], hit.strength * Math.exp(-FADES[hit.pulse] * age));
    };
    if (this.needle === null && !this.brakeState && this.reversePos === undefined) {
      for (const hit of this.cut.hitsBetween(Math.max(this.lastPosition, position - .5), position)) {
        strike(hit, (position - hit.position) / this.rate);
      }
      this.lastPosition = Math.max(this.lastPosition, position);
    }
    this.ordered = this.ordered.filter(({ at, strength, kind, place }) => {
      if (at <= now) {
        if (kind === 'chop') {
          this.chopStrobe = 1;
          pulses.accent = Math.max(pulses.accent, .75);
        } else {
          strike({ pulse: kind, strength, pitch: 0, place }, now - at);
        }
      }
      return at > now;
    });
    const landed = this.landing !== undefined && now >= this.landing;
    const rise = !landed && this.landing !== undefined
      ? Math.min(1, Math.max(0, (now - this.riseStart) / Math.max(.001, this.landing - this.riseStart)))
      : undefined;
    if (landed) {
      this.landing = undefined;
      this.mixer?.landed();
      this.mark('drop', false);
    }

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
      count: Math.max(0, Math.floor(this.cut.heard(trackBeat))) % this.cut.score.meter,
      spun: this.spun,
      rise,
      landed,
      chopStrobe: this.chopStrobe,
      grooveSec: this.cut.wrap(Math.max(0, position)),
    };
  }
}
