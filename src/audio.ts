import type { TrackId } from './data/content';

export interface MusicSyncState {
  /** Continuous musical beat counter (1.0 = one quarter-note beat) */
  beatFloat: number;
  /** Position inside current musical bar (0..1) */
  barPhase: number;
  /** Position inside current single beat (0..1) */
  beatPhase: number;
  /** Decaying rhythmic envelope (0..1) peaking right on each bass/frame-drum hit */
  kickPulse: number;
  /** Decaying rhythmic envelope (0..1) peaking right on each conga/slap/accent hit */
  accentPulse: number;
  /** Decaying melodic envelope (0..1) peaking on each kalimba/marimba note */
  melodyPulse: number;
  /** Slow musical phrase breath across 2 bars (0..1) */
  phraseBreath: number;
  /** Per-pair (0..7) decaying sparkle energy synchronized to individual notes */
  pairGlow: [number, number, number, number, number, number, number, number];
  /** Current BPM (adjusted by 33/45 RPM) */
  bpm: number;
}

interface GroovePattern {
  bpm: number;
  stepsPerBar: number;
  stepsPerBeat: number;
  /** Bass / frame drum hit strength per step (0 = rest) */
  kick: number[];
  /** Conga / djembe / wood accent hit strength per step */
  accent: number[];
  /** Soft shaker hit strength per step */
  shaker: number[];
  /** Melody frequencies (Hz) per step (0 = rest) */
  melody: number[];
  /** Which hand pair (0..7) lights up on each melody step */
  melodyPair: number[];
  /** Warm pad chords played on step 0 of alternating bars */
  chords: [number[], number[]];
}

// Five distinct organic Rio Abierto musical grooves (pentatonic / modal acoustic tunings)
const GROOVES: Record<TrackId, GroovePattern> = {
  // 01 Start — Apertura (88 BPM, warm breathing 4/4 Afro-Latin heart groove in D major pentatonic)
  home: {
    bpm: 88,
    stepsPerBar: 16,
    stepsPerBeat: 4,
    kick:   [1.0, 0, 0, 0, 0, 0, 0.55, 0, 0.85, 0, 0, 0, 0, 0, 0.45, 0],
    accent: [0, 0, 0, 0.4, 0.85, 0, 0, 0.35, 0, 0, 0.55, 0, 0.9, 0, 0.3, 0],
    shaker: [0.35, 0, 0.5, 0.25, 0.35, 0, 0.55, 0.25, 0.35, 0, 0.5, 0.25, 0.35, 0, 0.55, 0.3],
    melody: [293.66, 0, 369.99, 0, 440.0, 0, 587.33, 0, 493.88, 0, 440.0, 0, 369.99, 0, 329.63, 0],
    melodyPair: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
    chords: [
      [146.83, 220.0, 293.66, 369.99], // Dmaj
      [123.47, 220.0, 293.66, 329.63], // Bm7 / sus warmth
    ],
  },

  // 02 Method — Corrente (98 BPM, liquid 6/8 flowing river groove in E minor / G major pentatonic)
  method: {
    bpm: 98,
    stepsPerBar: 12,
    stepsPerBeat: 3,
    kick:   [1.0, 0, 0, 0, 0, 0.45, 0.82, 0, 0, 0, 0.4, 0],
    accent: [0, 0, 0.45, 0.8, 0, 0.3, 0, 0, 0.5, 0.85, 0, 0.35],
    shaker: [0.4, 0.2, 0.45, 0.35, 0.2, 0.5, 0.4, 0.2, 0.45, 0.35, 0.25, 0.5],
    melody: [329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 440.0, 523.25, 659.25, 587.33, 493.88, 392.0],
    melodyPair: [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 4, 6],
    chords: [
      [164.81, 246.94, 329.63, 392.0], // Em7
      [196.0, 246.94, 329.63, 440.0],  // G6 / Cmaj9 glow
    ],
  },

  // 03 Katrin — Raccolta (82 BPM, tender 3/4 acoustic waltz in F major)
  about: {
    bpm: 82,
    stepsPerBar: 12,
    stepsPerBeat: 4,
    kick:   [1.0, 0, 0, 0, 0, 0, 0, 0, 0.48, 0, 0, 0],
    accent: [0, 0, 0, 0, 0.78, 0, 0.32, 0, 0.72, 0, 0.35, 0],
    shaker: [0.3, 0, 0.35, 0, 0.5, 0, 0.35, 0, 0.48, 0, 0.35, 0],
    melody: [349.23, 0, 440.0, 0, 523.25, 0, 440.0, 0, 587.33, 0, 523.25, 440.0],
    melodyPair: [0, 0, 2, 2, 4, 4, 6, 6, 1, 1, 3, 5],
    chords: [
      [174.61, 261.63, 349.23, 440.0], // Fmaj
      [146.83, 220.0, 349.23, 392.0],  // Dm7add11
    ],
  },

  // 04 Sessions — Pulsazione (114 BPM, joyful celebratory circle dance in G major / Mixolydian)
  sessions: {
    bpm: 114,
    stepsPerBar: 16,
    stepsPerBeat: 4,
    kick:   [1.0, 0, 0, 0.55, 0, 0, 0.8, 0, 0.95, 0, 0, 0.45, 0, 0.65, 0, 0],
    accent: [0, 0, 0.5, 0, 0.95, 0, 0.45, 0.65, 0, 0.4, 0.65, 0, 0.95, 0, 0.6, 0.35],
    shaker: [0.45, 0.25, 0.55, 0.3, 0.45, 0.25, 0.6, 0.35, 0.45, 0.25, 0.55, 0.3, 0.45, 0.3, 0.6, 0.4],
    melody: [392.0, 0, 493.88, 587.33, 0, 659.25, 587.33, 0, 783.99, 0, 659.25, 587.33, 493.88, 0, 587.33, 440.0],
    melodyPair: [0, 0, 1, 2, 2, 3, 4, 4, 5, 5, 6, 7, 0, 1, 3, 6],
    chords: [
      [196.0, 293.66, 392.0, 493.88], // Gmaj
      [174.61, 261.63, 349.23, 440.0], // Fmaj joyful lift
    ],
  },

  // 05 Contact — Incontro (76 BPM, serene warm welcoming groove in C major pentatonic)
  contact: {
    bpm: 76,
    stepsPerBar: 16,
    stepsPerBeat: 4,
    kick:   [0.9, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0.35, 0],
    accent: [0, 0, 0, 0, 0.65, 0, 0, 0.3, 0, 0, 0.45, 0, 0.7, 0, 0, 0],
    shaker: [0.25, 0, 0.32, 0, 0.28, 0, 0.35, 0, 0.25, 0, 0.32, 0, 0.28, 0, 0.36, 0],
    melody: [261.63, 0, 0, 329.63, 392.0, 0, 523.25, 0, 440.0, 0, 392.0, 0, 329.63, 0, 293.66, 0],
    melodyPair: [0, 0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
    chords: [
      [130.81, 196.0, 261.63, 329.63], // Cmaj
      [174.61, 220.0, 261.63, 392.0],  // Fmaj9
    ],
  },
};

interface ScheduledEvent {
  timeSec: number;
  kind: 'kick' | 'accent' | 'melody';
  strength: number;
  pairIdx?: number;
}

/**
 * Sample-accurate Web Audio Rio Abierto groove synthesizer + shared musical clock
 * so the dancing hands move in tight synchronization with every drumbeat and note.
 */
export class SynchronizedGrooveEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private track: TrackId = 'home';
  private playing = true;
  private speedMode: 33 | 45 = 33;
  private soundOn = false;
  private soundArmed = true; // Auto-unlock sound cleanly on the visitor's very first interaction

  // Shared monotonic clock in seconds (uses AudioContext.currentTime when running, else performance.now)
  private clockOffsetSec = 0;
  private stepIndex = 0;
  private barIndex = 0;
  private nextStepTimeSec = 0;
  private beatCounter = 0;
  private lastClockSec = 0;

  private schedulerTimer: number | null = null;
  private events: ScheduledEvent[] = [];

  // Smooth decayed visual envelopes
  private kickEnv = 0;
  private accentEnv = 0;
  private melodyEnv = 0;
  private pairGlow: [number, number, number, number, number, number, number, number] = [
    0, 0, 0, 0, 0, 0, 0, 0,
  ];
  private lastSampleSec = 0;

  private onSoundStateChange?: (active: boolean, armed: boolean) => void;

  constructor(onSoundStateChange?: (active: boolean, armed: boolean) => void) {
    this.onSoundStateChange = onSoundStateChange;
    const now = this.nowSec();
    this.lastClockSec = now;
    this.lastSampleSec = now;
    this.nextStepTimeSec = now + 0.05;
    this.startScheduler();
  }

  public isSoundActive(): boolean {
    return this.soundOn && this.ctx?.state === 'running';
  }

  public isSoundArmed(): boolean {
    return this.soundArmed && !this.isSoundActive();
  }

  /** Called on any user gesture to seamlessly unlock Web Audio if sound is armed */
  public unlockIfArmed(): boolean {
    if (!this.soundArmed) return false;
    this.soundOn = true;
    this.soundArmed = false;
    this.ensureAudioGraph();
    this.syncMasterGain();
    this.onSoundStateChange?.(this.isSoundActive(), this.isSoundArmed());
    return true;
  }

  public toggleSound(): boolean {
    if (this.soundOn) {
      this.soundOn = false;
      this.soundArmed = false;
      this.syncMasterGain();
      this.onSoundStateChange?.(false, false);
      return false;
    }

    this.soundOn = true;
    this.soundArmed = false;
    this.ensureAudioGraph();
    this.syncMasterGain();
    this.playDetentClick(1.1);
    this.onSoundStateChange?.(true, false);
    return true;
  }

  public setTrack(next: TrackId): void {
    if (next === this.track) return;
    this.track = next;
    // Align cleanly onto the next downbeat/step without harsh jumps
    const now = this.nowSec();
    this.stepIndex = 0;
    this.barIndex = 0;
    this.nextStepTimeSec = now + 0.04;
    this.events = this.events.filter((e) => e.timeSec <= now);

    // Subtle harmonic downbeat bloom on channel switch
    if (this.soundOn) {
      this.playDetentClick(0.95);
    }
  }

  public setPlaying(playing: boolean): void {
    if (playing === this.playing) return;
    this.playing = playing;
    const now = this.nowSec();
    this.lastClockSec = now;
    if (playing) {
      this.nextStepTimeSec = now + 0.04;
    } else {
      this.events = [];
    }
    this.syncMasterGain();
  }

  public setSpeed(rpm: 33 | 45): void {
    this.speedMode = rpm;
  }

  public getCurrentBpm(): number {
    const base = GROOVES[this.track].bpm;
    return Math.round(base * (this.speedMode === 45 ? 1.24 : 1.0));
  }

  private nowSec(): number {
    if (this.ctx && this.ctx.state === 'running') {
      return this.ctx.currentTime + this.clockOffsetSec;
    }
    return performance.now() / 1000;
  }

  private toAudioTime(sharedSec: number): number {
    if (!this.ctx) return 0;
    return Math.max(this.ctx.currentTime + 0.005, sharedSec - this.clockOffsetSec);
  }

  private ensureAudioGraph(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const perfNow = performance.now() / 1000;
      const ctx = new AudioCtx();
      this.ctx = ctx;
      this.clockOffsetSec = perfNow - ctx.currentTime;

      // Warm analog studio bus: lowpass warmth + gentle room echo + soft limiter
      const master = ctx.createGain();
      master.gain.value = 0.0001;

      const warmthFilter = ctx.createBiquadFilter();
      warmthFilter.type = 'lowpass';
      warmthFilter.frequency.value = 6400;
      warmthFilter.Q.value = 0.5;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.16;

      // Subtle warm acoustic studio delay
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.27;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.22;
      const delayTone = ctx.createBiquadFilter();
      delayTone.type = 'lowpass';
      delayTone.frequency.value = 2100;
      const delaySend = ctx.createGain();
      delaySend.gain.value = 0.22;

      delaySend.connect(delay);
      delay.connect(delayTone);
      delayTone.connect(delayFeedback);
      delayFeedback.connect(delay);
      delayTone.connect(warmthFilter);

      master.connect(warmthFilter);
      warmthFilter.connect(compressor);
      compressor.connect(ctx.destination);

      this.masterGain = master;
      this.delaySend = delaySend;

      // Reusable filtered noise buffer for soft maraca / hand-skin transients
      const len = Math.floor(ctx.sampleRate * 0.25);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (!this.ctx) return;
        const perfNow = performance.now() / 1000;
        this.clockOffsetSec = perfNow - this.ctx.currentTime;
        this.syncMasterGain();
        this.onSoundStateChange?.(this.isSoundActive(), this.isSoundArmed());
      });
    }
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.soundOn && this.playing ? 0.68 : 0.0001;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  private startScheduler(): void {
    if (this.schedulerTimer !== null) return;
    this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 25);
  }

  private scheduleAhead(): void {
    const now = this.nowSec();
    if (!this.playing) return;

    // Guard against tab-backgrounding catch-up floods
    if (this.nextStepTimeSec < now - 0.25) {
      this.nextStepTimeSec = now + 0.03;
    }

    const groove = GROOVES[this.track];
    const effectiveBpm = groove.bpm * (this.speedMode === 45 ? 1.24 : 1.0);
    const stepDurSec = 60 / effectiveBpm / groove.stepsPerBeat;
    const lookaheadSec = 0.12;

    while (this.nextStepTimeSec < now + lookaheadSec) {
      const t = this.nextStepTimeSec;
      const s = this.stepIndex % groove.stepsPerBar;

      const kickVal = groove.kick[s] ?? 0;
      const accentVal = groove.accent[s] ?? 0;
      const shakerVal = groove.shaker[s] ?? 0;
      const melodyFreq = groove.melody[s] ?? 0;
      const melodyPair = groove.melodyPair[s] ?? (s % 8);

      // Push exact event timings for visual choreography sync
      if (kickVal > 0) {
        this.events.push({ timeSec: t, kind: 'kick', strength: kickVal });
      }
      if (accentVal > 0) {
        this.events.push({ timeSec: t, kind: 'accent', strength: accentVal });
      }
      if (melodyFreq > 0) {
        this.events.push({ timeSec: t, kind: 'melody', strength: 0.85, pairIdx: melodyPair });
      }

      // Schedule acoustic audio voices if Web Audio is active
      if (this.soundOn && this.ctx && this.ctx.state === 'running' && this.masterGain) {
        const at = this.toAudioTime(t);
        if (kickVal > 0) {
          this.playFrameDrum(at, kickVal);
        }
        if (accentVal > 0) {
          this.playConga(at, accentVal, s % 2 === 0);
        }
        if (shakerVal > 0) {
          this.playShaker(at, shakerVal);
        }
        if (melodyFreq > 0) {
          // Subtle octave warmth variation on alternating bars
          const oct = this.barIndex % 2 === 1 && s % 4 === 0 ? 1.0 : 1.0;
          this.playMarimba(at, melodyFreq * oct, 0.72);
        }
        if (s === 0) {
          const chord = groove.chords[this.barIndex % groove.chords.length];
          this.playWarmPad(at, chord, stepDurSec * groove.stepsPerBar * 0.92);
        }
      }

      this.stepIndex += 1;
      if (this.stepIndex % groove.stepsPerBar === 0) {
        this.barIndex += 1;
      }
      this.nextStepTimeSec += stepDurSec;
    }
  }

  /** Called every animation frame (~60fps) by the dancing hands engine */
  public sampleSync(): MusicSyncState {
    const now = this.nowSec();
    const dt = Math.min(Math.max(now - this.lastSampleSec, 0), 0.05);
    this.lastSampleSec = now;

    const groove = GROOVES[this.track];
    const effectiveBpm = groove.bpm * (this.speedMode === 45 ? 1.24 : 1.0);

    if (this.playing) {
      // Use elapsed musical time even below 20 fps. Match the scheduler's background-tab guard.
      const clockDt = Math.min(Math.max(now - this.lastClockSec, 0), 0.25);
      this.beatCounter += (clockDt * effectiveBpm) / 60;
    }
    this.lastClockSec = now;

    // Trigger any scheduled musical events whose timestamp has arrived
    let writeIdx = 0;
    for (let i = 0; i < this.events.length; i++) {
      const ev = this.events[i];
      if (ev.timeSec <= now) {
        if (ev.kind === 'kick') {
          this.kickEnv = Math.max(this.kickEnv, ev.strength);
        } else if (ev.kind === 'accent') {
          this.accentEnv = Math.max(this.accentEnv, ev.strength);
        } else if (ev.kind === 'melody') {
          this.melodyEnv = Math.max(this.melodyEnv, ev.strength);
          if (ev.pairIdx !== undefined) {
            this.pairGlow[ev.pairIdx % 8] = 1.0;
          }
        }
      } else {
        this.events[writeIdx++] = ev;
      }
    }
    this.events.length = writeIdx;

    // Musical exponential decay curves (feels bouncy, alive, never twitchy)
    this.kickEnv *= Math.exp(-5.4 * dt);
    this.accentEnv *= Math.exp(-6.8 * dt);
    this.melodyEnv *= Math.exp(-4.2 * dt);
    for (let i = 0; i < 8; i++) {
      this.pairGlow[i] *= Math.exp(-3.4 * dt);
      if (this.pairGlow[i] < 0.005) this.pairGlow[i] = 0;
    }

    const beatsPerBar = groove.stepsPerBar / groove.stepsPerBeat;
    const barPhase = (this.beatCounter % beatsPerBar) / beatsPerBar;
    const beatPhase = this.beatCounter % 1;
    const phraseBreath = (Math.sin((this.beatCounter / (beatsPerBar * 2)) * Math.PI * 2 - Math.PI / 2) + 1) * 0.5;

    return {
      beatFloat: this.beatCounter,
      barPhase,
      beatPhase,
      kickPulse: this.kickEnv,
      accentPulse: this.accentEnv,
      melodyPulse: this.melodyEnv,
      phraseBreath,
      pairGlow: [
        this.pairGlow[0],
        this.pairGlow[1],
        this.pairGlow[2],
        this.pairGlow[3],
        this.pairGlow[4],
        this.pairGlow[5],
        this.pairGlow[6],
        this.pairGlow[7],
      ],
      bpm: Math.round(effectiveBpm),
    };
  }

  /* =========================================================
     Warm Organic Acoustic Web Audio Voices
     ========================================================= */

  /** Deep warm frame-drum / surdo heartbeat */
  private playFrameDrum(at: number, velocity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, at);
    osc.frequency.exponentialRampToValueAtTime(54, at + 0.11);

    const amp = 0.28 * velocity;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(amp, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + 0.36);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(at);
    osc.stop(at + 0.39);
  }

  /** Warm hand conga / djembe open tone or soft slap */
  private playConga(at: number, velocity: number, isOpen: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const startFreq = isOpen ? 235 : 365;
    const endFreq = isOpen ? 182 : 275;
    osc.frequency.setValueAtTime(startFreq, at);
    osc.frequency.exponentialRampToValueAtTime(endFreq, at + 0.055);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isOpen ? 920 : 1650, at);

    const amp = 0.13 * velocity;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(amp, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + (isOpen ? 0.18 : 0.11));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.delaySend) gain.connect(this.delaySend);

    osc.start(at);
    osc.stop(at + 0.22);
  }

  /** Gentle wooden cabasa / maraca groove whisper */
  private playShaker(at: number, velocity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(5400, at);
    filter.Q.setValueAtTime(1.8, at);

    const gain = this.ctx.createGain();
    const amp = 0.045 * velocity;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(amp, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0004, at + 0.048);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(at);
    src.stop(at + 0.055);
  }

  /** Warm rosewood marimba / African kalimba note */
  private playMarimba(at: number, freq: number, velocity: number): void {
    if (!this.ctx || !this.masterGain) return;

    // Fundamental warm wooden body
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);

    const amp = 0.125 * velocity;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(amp, at + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + 0.56);

    osc.connect(gain);
    gain.connect(this.masterGain);
    if (this.delaySend) gain.connect(this.delaySend);

    // Quick wooden mallet overtone (~4th harmonic)
    const overtone = this.ctx.createOscillator();
    const overGain = this.ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 3.98, at);

    overGain.gain.setValueAtTime(0.0001, at);
    overGain.gain.linearRampToValueAtTime(amp * 0.24, at + 0.003);
    overGain.gain.exponentialRampToValueAtTime(0.0003, at + 0.055);

    overtone.connect(overGain);
    overGain.connect(this.masterGain);

    osc.start(at);
    osc.stop(at + 0.6);
    overtone.start(at);
    overtone.stop(at + 0.065);
  }

  /** Breathy warm harmonic singing-bowl pad underneath each bar */
  private playWarmPad(at: number, freqs: number[], durSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, at);
    filter.connect(this.masterGain);

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, at);

      const peak = idx === 0 ? 0.042 : 0.022;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.28);
      g.gain.exponentialRampToValueAtTime(0.0004, at + durSec);

      osc.connect(g);
      g.connect(filter);
      osc.start(at);
      osc.stop(at + durSec + 0.04);
    });
  }

  /** Crisp analog hardware button detent click */
  public playDetentClick(pitch = 1.0): void {
    if (!this.soundOn || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pitch, now + 0.03);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980 * pitch, now);
    filter.Q.setValueAtTime(1.6, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.04);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.045);
  }
}
