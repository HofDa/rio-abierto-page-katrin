import { drumSamples, type Drum } from './drums.ts';

/** Volume of each drum at its loudest, and how much of it goes to the left or right. */
const LEVELS: Record<Drum, [volume: number, pan: number]> = {
  kick: [.36, 0], clap: [.34, .08], shaker: [.17, -.3], conga: [.3, .32], wave: [.24, 0],
};
/** The record steps back this far while the drums play along. */
const BACKING = .72;
const LOWEST = 10;
const HIGHEST = 20000;
/** Around its middle the filter lets everything through. */
export const DETENT = .07;

/** Between the record and the speakers: a filter, an echo and a box of drums. Untouched, it changes nothing. */
export class Mixer {
  /** The record comes in here. */
  readonly input: GainNode;
  private record: GainNode;
  private ctx: BaseAudioContext;
  private out: AudioNode;
  private low: BiquadFilterNode;
  private high: BiquadFilterNode;
  private send: GainNode;
  private delay: DelayNode;
  private drums: GainNode;
  private sounds = new Map<Drum, AudioBuffer>();
  private turned = 0;
  private rising?: { source: AudioScheduledSourceNode; stage: GainNode };

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    this.input = ctx.createGain();
    this.low = this.filter('lowpass', HIGHEST, -3);
    this.high = this.filter('highpass', LOWEST, -3);
    this.record = ctx.createGain();
    this.input.connect(this.record).connect(this.low).connect(this.high).connect(out);
    this.drums = this.bus();

    // Every echo comes back a little softer and duller than the one before.
    this.send = ctx.createGain();
    this.send.gain.value = 0;
    this.delay = ctx.createDelay(2);
    const again = ctx.createGain(), wet = ctx.createGain();
    again.gain.value = .56;
    wet.gain.value = .62;
    const thin = this.filter('highpass', 260, -3), dull = this.filter('lowpass', 2900, -3);
    this.high.connect(this.send).connect(this.delay).connect(thin).connect(dull);
    dull.connect(again).connect(this.delay);
    dull.connect(wet).connect(out);
  }

  private filter(type: BiquadFilterType, hz: number, q: number) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    return filter;
  }

  private bus() {
    const bus = this.ctx.createGain();
    bus.connect(this.low);
    return bus;
  }

  /** From -1, where only the depths are left, to 1, where only the heights are. */
  setFilter(turn: number) {
    this.turned = turn;
    if (this.rising) return;
    const now = this.ctx.currentTime, depth = Math.max(0, (Math.abs(turn) - DETENT) / (1 - DETENT));
    const low = turn < 0 ? HIGHEST * (170 / HIGHEST) ** depth : HIGHEST;
    const high = turn > 0 ? 30 * (2300 / 30) ** depth : 0;
    this.low.frequency.setTargetAtTime(low, now, .03);
    this.high.frequency.setTargetAtTime(depth && high ? high : LOWEST, now, .03);
    // The edge of the filter sings a little.
    this.low.Q.setTargetAtTime(turn < 0 ? -3 + 5 * Math.min(1, depth * 3) : -3, now, .03);
    this.high.Q.setTargetAtTime(turn > 0 ? -3 + 6 * Math.min(1, depth * 3) : -3, now, .03);
  }

  /** Makes room for a bass drum that is not on the record. */
  setBeat(on: boolean) {
    this.record.gain.setTargetAtTime(on ? BACKING : 1, this.ctx.currentTime, .06);
  }

  setEcho(on: boolean) {
    this.send.gain.setTargetAtTime(on ? .7 : 0, this.ctx.currentTime, .012);
  }

  /** The time from one echo to the next. */
  setPace(seconds: number) {
    this.delay.delayTime.setTargetAtTime(Math.min(1.9, seconds), this.ctx.currentTime, .08);
  }

  hit(drum: Drum, volume: number, at: number, out: AudioNode = this.drums) {
    let sound = this.sounds.get(drum);
    if (!sound) {
      const samples = drumSamples(drum, this.ctx.sampleRate);
      sound = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      sound.copyToChannel(samples, 0);
      this.sounds.set(drum, sound);
    }
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), side = this.ctx.createStereoPanner();
    source.buffer = sound;
    const [level, pan] = LEVELS[drum];
    gain.gain.value = level * volume;
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(out);
    source.start(at);
    if (drum !== 'kick') return;
    // The record makes room for the low drum and comes straight back.
    this.input.gain.setTargetAtTime(1 - .32 * volume, at, .004);
    this.input.gain.setTargetAtTime(1, at + .055, .075);
  }

  /** The music thins out and the wind rises, then nothing for a moment, and then all of it at once. */
  rise(gap: number, at: number) {
    const now = this.ctx.currentTime, wind = this.filter('bandpass', 500, 1.6);
    const level = this.ctx.createGain(), stage = this.ctx.createGain();
    this.setFilter(0);
    const { frequency } = this.high;
    frequency.cancelScheduledValues(now);
    frequency.setValueAtTime(30, now);
    frequency.exponentialRampToValueAtTime(1500, gap);
    frequency.setValueAtTime(1500, at - .004);
    frequency.exponentialRampToValueAtTime(LOWEST, at);
    this.input.gain.cancelScheduledValues(now);
    this.input.gain.setTargetAtTime(1, now, .01);
    this.input.gain.setTargetAtTime(0, gap, .012);
    this.input.gain.setTargetAtTime(1, at - .006, .002);

    const source = this.ctx.createBufferSource();
    const noise = this.ctx.createBuffer(1, 2 * this.ctx.sampleRate, this.ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    source.buffer = noise;
    source.loop = true;
    wind.frequency.setValueAtTime(500, now);
    wind.frequency.exponentialRampToValueAtTime(6500, gap);
    level.gain.setValueAtTime(.004, now);
    level.gain.exponentialRampToValueAtTime(.2, gap);
    level.gain.setTargetAtTime(0, gap, .02);
    source.connect(wind).connect(level).connect(stage).connect(this.out);
    source.start(now);
    source.stop(at);
    this.hit('wave', 1, at, stage);
    this.rising = { source, stage };
  }

  /** The tension is over, and the filter belongs to the hand again. */
  landed() {
    this.rising = undefined;
    this.setFilter(this.turned);
  }

  /** Forget everything that was still to come. */
  hush() {
    const now = this.ctx.currentTime, old = this.drums;
    old.gain.setTargetAtTime(0, now, .008);
    setTimeout(() => old.disconnect(), 200);
    this.drums = this.bus();
    this.input.gain.cancelScheduledValues(now);
    this.input.gain.setTargetAtTime(1, now, .01);
    if (!this.rising) return;
    this.rising.stage.gain.setTargetAtTime(0, now, .02);
    this.rising.source.stop(now + .15);
    this.high.frequency.cancelScheduledValues(now);
    this.landed();
  }
}
