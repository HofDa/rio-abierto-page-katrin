import type { Note } from './music';

const PARTIALS = {
  bass: [1, .52, .31, .12, .085, .06, .04],
  nylon: [1, .55, .25, .075, -.09, -.12, -.07, -.04],
  keys: [1, .22, .095, .032, .01],
  flute: [1, .14, .065, .018, .013],
  strings: [1, .41, .18, .16, .08, .045, .032, .025, .02, .014],
  drum: [1, .18, .053],
};
type Color = keyof typeof PARTIALS;

/** All sources are finite. Only the shared room, compressor and output stay connected. */
export class Ensemble {
  private ctx: BaseAudioContext;
  private room: ConvolverNode;
  private live: GainNode;
  private tint: BiquadFilterNode;
  private mix: DynamicsCompressorNode;
  private output: GainNode;
  private dry: GainNode;
  private send: GainNode;
  private noise: AudioBuffer;
  private waves = new Map<Color, PeriodicWave>();

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const noise = this.noise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;

    // Stereo room with a short pre-delay, early reflections and a diffuse tail.
    const impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.65), ctx.sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = impulse.getChannelData(side);
      let filtered = 0;
      for (let i = Math.floor(.018 * ctx.sampleRate); i < data.length; i++) {
        const t = i / ctx.sampleRate;
        filtered += .32 * (Math.random() * 2 - 1 - filtered);
        data[i] = filtered * Math.exp(-4.4 * t);
      }
      for (const ms of [23, 39, 61, 93]) {
        data[Math.round((ms + side * 4) * .001 * ctx.sampleRate)] = 2.8 * Math.exp(-ms / 90);
      }
    }
    this.room = ctx.createConvolver();
    this.room.buffer = impulse;
    this.mix = ctx.createDynamicsCompressor();
    this.mix.threshold.value = -13;
    this.mix.knee.value = 12;
    this.mix.ratio.value = 4;
    this.mix.attack.value = .004;
    this.mix.release.value = .19;
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    this.live = ctx.createGain();
    this.tint = ctx.createBiquadFilter();
    this.tint.type = 'lowpass';
    this.tint.frequency.value = 20000;
    this.tint.Q.value = -3;
    this.live.connect(this.tint).connect(this.mix);
    this.room.connect(this.live);
    this.mix.connect(this.output).connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.connect(this.live);
    this.send = ctx.createGain();
    this.send.connect(this.room);
  }

  setAudible(enabled: boolean) {
    // Mute the complete mix, including the room tail and control sounds.
    this.output.gain.cancelScheduledValues(this.ctx.currentTime);
    this.output.gain.setTargetAtTime(enabled ? .76 : 0, this.ctx.currentTime, .012);
  }

  /** Let everything ring out into one long low tone, and only then close the output. */
  rest(pitch: number) {
    const now = this.ctx.currentTime;
    const out = this.channel(0, 1, .5);
    for (const [part, volume] of [[1, .1], [1.003, .022], [2, .03]]) {
      this.tone(out, now, 440 * 2 ** ((pitch - 69) / 12) * part, volume, 1.4, 5.4, 5, 3);
    }
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setTargetAtTime(0, now + 7.2, .3);
  }

  /** Darken the music for a heavy mood. 20 kHz leaves it untouched. */
  setBrightness(hz: number) {
    this.tint.frequency.setTargetAtTime(hz, this.ctx.currentTime, .25);
  }

  get scratchInput(): AudioNode {
    return this.mix;
  }

  holdRecord(held: boolean) {
    this.live.gain.setTargetAtTime(held ? 0 : 1, this.ctx.currentTime, .008);
    if (held) this.fadeVoices();
  }

  /** Fade out both playing and pre-scheduled voices on transport changes. */
  fadeVoices(seconds = .033) {
    for (const bus of [this.dry, this.send]) {
      bus.gain.setValueAtTime(1, this.ctx.currentTime);
      bus.gain.linearRampToValueAtTime(0, this.ctx.currentTime + seconds);
    }
    this.dry = this.ctx.createGain();
    this.dry.connect(this.live);
    this.send = this.ctx.createGain();
    this.send.connect(this.room);
  }

  private channel(pan: number, volume: number, room: number) {
    const level = this.ctx.createGain();
    level.gain.value = volume;
    const position = this.ctx.createStereoPanner();
    position.pan.value = pan;
    level.connect(position).connect(this.dry);
    if (room > 0) {
      const wet = this.ctx.createGain();
      wet.gain.value = room;
      position.connect(wet).connect(this.send);
    }
    return level;
  }

  // The key or finger lifts at "hold". The natural decay continues until then.
  private envelope(out: AudioNode, at: number, peak: number, attack: number,
                   hold: number, decay: number, release: number) {
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, at + attack);
    env.gain.exponentialRampToValueAtTime(peak * Math.exp(-(hold - attack) / decay), at + hold);
    env.gain.exponentialRampToValueAtTime(.00001, at + hold + release);
    env.connect(out);
    return env;
  }

  private tone(out: AudioNode, at: number, hz: number, peak: number, attack: number,
               hold: number, decay: number, release: number, color?: Color) {
    const osc = this.ctx.createOscillator();
    if (color) {
      let wave = this.waves.get(color);
      if (!wave) {
        const imag = [0, ...PARTIALS[color]];
        wave = this.ctx.createPeriodicWave(new Float32Array(imag.length), imag);
        this.waves.set(color, wave);
      }
      osc.setPeriodicWave(wave);
    }
    osc.frequency.value = hz;
    osc.connect(this.envelope(out, at, peak, attack, hold, decay, release));
    osc.start(at);
    osc.stop(at + hold + release + .005);
    return osc;
  }

  private air(out: AudioNode, at: number, hz: number, peak: number, attack: number,
              duration: number, q = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    src.connect(filter).connect(this.envelope(out, at, peak, attack, duration, duration * .5, .04));
    src.start(at, Math.random());
    src.stop(at + duration + .05);
  }

  play(note: Note, at: number, secondsPerBeat: number) {
    const { voice, volume, pan } = note;
    const hz = 440 * 2 ** ((note.pitch - 69) / 12);
    const length = secondsPerBeat * note.length;
    const channel = (room: number) => this.channel(pan, volume, room);

    switch (voice) {
      case 'bass': {
        const out = channel(0);
        const body = this.tone(out, at, hz, .215, .012, length, .76, .13, 'bass');
        body.detune.setValueAtTime(19, at);
        body.detune.exponentialRampToValueAtTime(.1, at + .07);
        this.tone(out, at, hz * 2, .052, .005, .12, .055, .04, 'nylon');
        break;
      }
      case 'nylon': {
        const out = channel(.4);
        const body = this.tone(out, at, hz, .138, .004, length, .42, .16, 'nylon');
        body.detune.setValueAtTime(10, at);
        body.detune.exponentialRampToValueAtTime(.1, at + .045);
        this.tone(out, at, hz * 2.003, .047 * volume, .003, .14, .06, .04, 'strings');
        this.air(out, at, 2350, .032, .002, .033);
        break;
      }
      case 'keys': {
        const out = channel(.35);
        this.tone(out, at, hz, .133, .009, length, .72, .24, 'keys');
        this.tone(out, at, hz * 1.002, .038, .017, length, .44, .26);
        this.tone(out, at, hz * 3.008, .041 * volume, .003, Math.min(.38, length), .095, .08);
        this.air(out, at, 860, .024, .003, .046);
        break;
      }
      case 'flute': {
        const out = channel(.69);
        const attack = Math.min(.095, length * .35);
        const pipe = this.tone(out, at, hz, .104, attack, length, 2.3, .15, 'flute');
        pipe.detune.setValueAtTime(-24, at);
        pipe.detune.linearRampToValueAtTime(0, at + attack);
        this.air(out, at, 3200, .031, attack * .5, length, 1.5);
        // Vibrato grows into sustained notes, leaving short pickups clean.
        if (length > .36) {
          const lfo = this.ctx.createOscillator();
          lfo.frequency.value = 4.9 + volume * .6;
          const depth = this.ctx.createGain();
          depth.gain.setValueAtTime(0, at + .14);
          depth.gain.linearRampToValueAtTime(13, at + length * .85);
          lfo.connect(depth).connect(pipe.detune);
          lfo.start(at);
          lfo.stop(at + length + .16);
        }
        break;
      }
      case 'strings': {
        const out = channel(.62);
        this.tone(out, at, hz * .997, .059, .38, length, 3.2, .64, 'strings');
        this.tone(out, at, hz * 1.003, .054, .49, length, 3.8, .72, 'strings');
        break;
      }
      case 'marimba': {
        const out = channel(.38);
        this.tone(out, at, hz, .174, .005, Math.min(.58, length + .09), .168, .17);
        this.tone(out, at, hz * 3.98, .061 * volume, .002, .1, .031, .05);
        this.air(out, at, 1300, .055, .002, .036);
        break;
      }
      case 'bell': {
        const out = channel(.82);
        this.tone(out, at, hz, .13, .011, length, .84, .71);
        this.tone(out, at, hz * 2.01, .046, .005, length * .68, .25, .26);
        this.tone(out, at, hz * 4.19, .023, .003, .17, .059, .09);
        break;
      }
      case 'kick': {
        const out = channel(.04);
        const drum = this.tone(out, at, 55, .34, .004, .29, .094, .09, 'drum');
        drum.frequency.setValueAtTime(126, at);
        drum.frequency.exponentialRampToValueAtTime(64, at + .032);
        drum.frequency.exponentialRampToValueAtTime(49, at + .19);
        this.air(out, at, 880, .12, .002, .045);
        break;
      }
      case 'open':
      case 'slap': {
        const open = voice === 'open';
        const out = channel(.24);
        const pitch = (open ? 176 : 263) + volume * 9;
        const skin = this.tone(out, at, pitch, .18, .002, open ? .24 : .095, open ? .086 : .036, .09, 'drum');
        skin.frequency.setValueAtTime(pitch * 1.32, at);
        skin.frequency.exponentialRampToValueAtTime(pitch, at + .028);
        this.tone(out, at, pitch * 1.59, .08, .002, .11, .047, .045);
        this.air(out, at, open ? 1300 : 2100, open ? .09 : .21, .002, .065);
        break;
      }
      case 'rim': {
        const out = channel(.29);
        this.tone(out, at, 484, .094, .001, .06, .022, .04);
        this.tone(out, at, 1220, .062, .001, .046, .012, .04);
        this.air(out, at, 1600, .14, .001, .044);
        break;
      }
      case 'clap': {
        const out = channel(.48);
        for (const delay of [0, .011, .023]) {
          this.air(out, at + delay, 1170 + delay * 31000, .24, .001, delay < .02 ? .014 : .112, .68);
        }
        break;
      }
      case 'shaker':
        this.air(channel(.1), at, 6300 + volume * 1700, .106, .014, .06 + volume * .073, .88);
        break;
      case 'brush':
        this.air(channel(.5), at, 3100 + volume * 800, .062, .08, .35, .9);
        break;
    }
  }

  click(pitch: number) {
    const at = this.ctx.currentTime;
    const out = this.channel(.55, 0, .08);
    this.air(out, at, 1860 * pitch, .13, .001, .018);
    this.tone(out, at, 389 * pitch, .077, .001, .035, .012, .03, 'drum');
  }
}
