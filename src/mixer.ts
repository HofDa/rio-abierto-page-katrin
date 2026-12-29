import { drumSamples, type Drum } from './drums.ts';

/** Volume of each drum at its loudest, and how much of it goes to the left or right. */
const LEVELS: Record<Drum, [volume: number, pan: number]> = {
  kick: [.36, 0],
  clap: [.34, .08],
  shaker: [.17, -.3],
  conga: [.3, .32],
  wave: [.24, 0],
  rim: [.28, -.18],
  hat: [.21, .24],
  crash: [.23, -.14],
  zap: [.25, .15],
};
/** The record steps back this far while the drums play along. */
const BACKING = .72;
const LOWEST = 10;
const HIGHEST = 20000;
/** Around its middle the filter lets everything through. */
export const DETENT = .07;

interface SirenVoice {
  osc: OscillatorNode;
  sub: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  tone: BiquadFilterNode;
  gain: GainNode;
  baseHz: number;
}

/**
 * Between the record and the speakers: a filter, a phaser, a trance gate,
 * a dub echo, an analog siren and a box of drums. Untouched, it changes nothing.
 */
export class Mixer {
  /** The record comes in here. */
  readonly input: GainNode;
  private record: GainNode;
  private ctx: BaseAudioContext;
  private out: AudioNode;
  private low: BiquadFilterNode;
  private high: BiquadFilterNode;
  private gate: GainNode;
  private phaserWet: GainNode;
  private phaserLfo: OscillatorNode;
  private phaserDepth: GainNode;
  private send: GainNode;
  private delay: DelayNode;
  private drums: GainNode;
  private sounds = new Map<Drum, AudioBuffer>();
  private turned = 0;
  private phaser = 0;
  private rising?: { source: AudioScheduledSourceNode; stage: GainNode };
  private siren?: SirenVoice;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    this.input = ctx.createGain();
    this.low = this.filter('lowpass', HIGHEST, -3);
    this.high = this.filter('highpass', LOWEST, -3);
    this.gate = ctx.createGain();
    this.record = ctx.createGain();

    // Four cascaded allpass stages give a lush psychedelic phaser when blended in.
    const stages = Array.from({ length: 4 }, () => {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = 920;
      ap.Q.value = 0.7;
      return ap;
    });
    for (let i = 0; i < stages.length - 1; i++) stages[i].connect(stages[i + 1]);
    this.phaserWet = ctx.createGain();
    this.phaserWet.gain.value = 0;
    this.phaserDepth = ctx.createGain();
    this.phaserDepth.gain.value = 0;
    this.phaserLfo = ctx.createOscillator();
    this.phaserLfo.type = 'sine';
    this.phaserLfo.frequency.value = 0.55;
    this.phaserLfo.connect(this.phaserDepth);
    for (const stage of stages) this.phaserDepth.connect(stage.frequency);
    this.phaserLfo.start();

    this.input.connect(this.record).connect(this.low).connect(this.high).connect(this.gate);
    this.gate.connect(out);
    this.gate.connect(stages[0]);
    stages[stages.length - 1].connect(this.phaserWet).connect(out);
    this.drums = this.bus();

    // Every echo comes back a little softer and duller than the one before.
    this.send = ctx.createGain();
    this.send.gain.value = 0;
    this.delay = ctx.createDelay(2);
    const again = ctx.createGain(), wet = ctx.createGain();
    again.gain.value = .56;
    wet.gain.value = .62;
    const thin = this.filter('highpass', 260, -3), dull = this.filter('lowpass', 2900, -3);
    this.gate.connect(this.send).connect(this.delay).connect(thin).connect(dull);
    this.phaserWet.connect(this.send);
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

  /** From 0 (off) to 1 (deep psychedelic sweep), or negative for a slower darker sweep. */
  setPhaser(turn: number) {
    this.phaser = turn;
    const now = this.ctx.currentTime;
    const depth = Math.max(0, (Math.abs(turn) - DETENT) / (1 - DETENT));
    this.phaserWet.gain.setTargetAtTime(depth ? .35 + .55 * depth : 0, now, .035);
    this.phaserDepth.gain.setTargetAtTime(depth ? 280 + 1350 * depth : 0, now, .04);
    const hz = turn < 0 ? .22 + .55 * depth : .55 + 1.85 * depth;
    this.phaserLfo.frequency.setTargetAtTime(hz, now, .05);
  }

  /** Slice a crisp rhythmic trance gate dip on the beat grid. */
  chop(at: number, duration: number) {
    const { gain } = this.gate;
    const dip = Math.max(.016, duration * .46);
    gain.setValueAtTime(1, at);
    gain.linearRampToValueAtTime(.09, at + .007);
    gain.setValueAtTime(.09, at + dip);
    gain.linearRampToValueAtTime(1, at + dip + .009);
  }

  /** Clear any scheduled gate slices and restore full level. */
  clearChop() {
    const now = this.ctx.currentTime;
    this.gate.gain.cancelScheduledValues(now);
    this.gate.gain.setTargetAtTime(1, now, .012);
  }

  /** Classic analog dub siren routed directly into the dub echo for big trailing tails. */
  startSiren(bend = 0) {
    this.stopSiren();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const tone = this.filter('lowpass', 2400, 1.4);
    const gain = this.ctx.createGain();
    const echoFeed = this.ctx.createGain();

    const baseHz = 560 * 2 ** (bend * .75);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseHz, now);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(baseHz * .5, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.2 + Math.max(0, bend) * 3.8, now);
    lfoGain.gain.setValueAtTime(175, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfoGain.connect(sub.frequency);

    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(.14, now + .022);
    echoFeed.gain.value = .85;

    osc.connect(tone);
    sub.connect(tone);
    tone.connect(gain);
    gain.connect(this.out);
    gain.connect(echoFeed).connect(this.delay);

    osc.start(now);
    sub.start(now);
    lfo.start(now);
    this.siren = { osc, sub, lfo, lfoGain, tone, gain, baseHz };
  }

  /** Drag while holding Siren to bend its pitch and wobble speed. */
  bendSiren(bend: number) {
    if (!this.siren) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(-1, Math.min(1, bend));
    const hz = 560 * 2 ** (clamped * .75);
    this.siren.osc.frequency.setTargetAtTime(hz, now, .025);
    this.siren.sub.frequency.setTargetAtTime(hz * .5, now, .025);
    this.siren.lfo.frequency.setTargetAtTime(4.5 + (clamped + 1) * 3.2, now, .03);
  }

  stopSiren() {
    if (!this.siren) return;
    const { osc, sub, lfo, gain } = this.siren;
    this.siren = undefined;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(.0001, now, .035);
    osc.stop(now + .22);
    sub.stop(now + .22);
    lfo.stop(now + .22);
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

  hit(drum: Drum, volume: number, at: number, out: AudioNode = this.drums, rate = 1) {
    let sound = this.sounds.get(drum);
    if (!sound) {
      const samples = drumSamples(drum, this.ctx.sampleRate);
      sound = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      sound.copyToChannel(samples, 0);
      this.sounds.set(drum, sound);
    }
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), side = this.ctx.createStereoPanner();
    source.buffer = sound;
    source.playbackRate.value = rate;
    const [level, pan] = LEVELS[drum];
    gain.gain.value = level * volume;
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(out);
    if (drum === 'zap' || drum === 'crash') side.connect(this.delay);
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
    this.setPhaser(this.phaser);
  }

  /** Forget everything that was still to come. */
  hush() {
    const now = this.ctx.currentTime, old = this.drums;
    old.gain.setTargetAtTime(0, now, .008);
    setTimeout(() => old.disconnect(), 200);
    this.drums = this.bus();
    this.clearChop();
    this.stopSiren();
    this.input.gain.cancelScheduledValues(now);
    this.input.gain.setTargetAtTime(1, now, .01);
    if (!this.rising) return;
    this.rising.stage.gain.setTargetAtTime(0, now, .02);
    this.rising.source.stop(now + .15);
    this.high.frequency.cancelScheduledValues(now);
    this.landed();
  }
}
