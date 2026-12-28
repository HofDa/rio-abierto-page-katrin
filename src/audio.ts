import type { TrackId } from './data/content';

// Warm acoustic pentatonic chords (F major / D minor resonance) per mixer track
const TRACK_CHORDS: Record<TrackId, number[]> = {
  home: [293.66, 349.23, 440.0], // Dm / warm grounded fifth
  method: [329.63, 392.0, 493.88], // Em airy flow
  about: [349.23, 440.0, 523.25], // F warm embrace
  sessions: [392.0, 493.88, 587.33], // G lively lift
  contact: [261.63, 329.63, 392.0], // C open welcome
};

/**
 * Tactile Web Audio synthesizer for physical mixer switches and gentle acoustic track chimes.
 * Off by default so the page never surprises visitors with autoplay sound.
 */
export class MixerAudio {
  private ctx: AudioContext | null = null;
  private enabled = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      this.playDetentClick(1.1);
    }
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** Crisp analog hardware button detent click */
  public playDetentClick(pitch = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pitch, now + 0.032);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950 * pitch, now);
    filter.Q.setValueAtTime(1.6, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Warm muted wooden-marimba harmonic cue when changing tracks */
  public playTrackCue(track: TrackId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.playDetentClick(0.95);
    const freqs = TRACK_CHORDS[track];
    const now = ctx.currentTime;

    freqs.forEach((freq, i) => {
      const start = now + i * 0.032;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.038 / (1 + i * 0.25), start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.68);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.72);
    });
  }
}
