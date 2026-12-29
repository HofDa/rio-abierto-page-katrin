import type { RecordId } from './data/content';
import type { Cut } from './record.ts';

// The record is cut at 33⅓ RPM. A given arc covers the same music at either speed.
export const SECONDS_PER_TURN = 1.8;
const REVERSE_RATE = 24000;
/** So many bytes of a file hold its first six seconds, enough to begin while the rest is on its way. */
const OPENING = 140_000;

// How quickly the playback rate follows the hand, and how softly it comes to rest.
const FOLLOW = .009;
const COAST = .02;
const REST_RATE = .02;
/** A short loop melts into itself for this long, in seconds, so that its seam cannot be heard. */
const SEAM = .012;

interface Sides {
  forward: AudioBuffer;
  reverse?: AudioBuffer;
}

interface Download {
  opening: Promise<Sides>;
  whole: Promise<ArrayBuffer>;
}

interface Sound {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface Stroke extends Sound {
  direction: number;
  /** Speed of the hand, averaged over a few events to even out their timing. */
  speed: number;
  /** Playhead and rate at the last pointer event, with the rate scheduled from there. */
  time: number;
  position: number;
  from: number;
  rate: number;
  hold: number;
}

/** Distance covered and rate reached after easing from one rate towards another. */
function ease(from: number, to: number, tau: number, dt: number) {
  const left = Math.exp(-dt / tau);
  return { distance: to * dt + (from - to) * tau * (1 - left), rate: to + (from - to) * left };
}

/** Where the scheduled automation has taken the playhead by now. */
function playhead({ time, position, from, rate, hold }: Stroke, now: number) {
  const dt = Math.max(0, now - time);
  const moving = ease(from, rate, FOLLOW, Math.min(dt, hold));
  const coasting = ease(moving.rate, REST_RATE, COAST, Math.max(0, dt - hold));
  return { position: position + moving.distance + coasting.distance, rate: coasting.rate };
}

/** Plays the recordings in assets/records, by motor or by hand, in either direction. */
export class Deck {
  private ctx?: AudioContext;
  private out?: AudioNode;
  private request?: AbortController;
  private current?: RecordId;
  private changes = 0;
  private record?: Sides;
  private groove?: Sound;
  private stroke?: Stroke;
  /** Typical time between pointer events. A busy phone may only manage ten a second. */
  private interval = .025;

  connect(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
  }

  /** Is the selected record on the platter, or still on its way? */
  get ready(): boolean {
    return this.record !== undefined;
  }

  private fetch(track: RecordId): Download {
    const request = new AbortController();
    this.request = request;
    let open!: (sides: Promise<Sides>) => void;
    let fail!: (error: unknown) => void;
    const opening = new Promise<Sides>((resolve, reject) => {
      open = resolve;
      fail = reject;
    });
    const read = async () => {
      const response = await fetch(new URL(`../assets/records/${track}.mp3`, import.meta.url), { signal: request.signal });
      if (!response.ok || !response.body) throw new Error(response.statusText);
      const reader = response.body.getReader();
      const parts: BlobPart[] = [];
      let size = 0, opened = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (value) {
          parts.push(value);
          size += value.length;
        }
        if (!opened && (done || size >= OPENING)) {
          opened = true;
          open(new Blob(parts).slice(0, OPENING).arrayBuffer().then(data => this.decode(data)));
        }
        if (done) return new Blob(parts).arrayBuffer();
      }
    };
    const whole = read();
    whole.catch(fail);
    opening.catch(() => undefined);
    return { opening, whole };
  }

  /** Decoding offline needs no user gesture, so even the first grab can be heard. */
  private async decode(data: ArrayBuffer): Promise<Sides> {
    const decoder = new OfflineAudioContext(2, 1, this.ctx?.sampleRate ?? 48000);
    const forward = await decoder.decodeAudioData(data);
    return { forward };
  }

  /** Build the reversed scratch buffer only if somebody actually pulls the record backwards. */
  private reverseOf(sides: Sides): AudioBuffer {
    if (sides.reverse) return sides.reverse;
    const { forward } = sides;
    const step = Math.max(1, Math.floor(forward.sampleRate / REVERSE_RATE));
    const length = Math.floor(forward.length / step);
    const rate = forward.sampleRate / step;
    const reverse = this.ctx
      ? this.ctx.createBuffer(1, length, rate)
      : new OfflineAudioContext(1, 1, rate).createBuffer(1, length, rate);
    const back = reverse.getChannelData(0);
    const channels = Array.from({ length: forward.numberOfChannels }, (_, i) => forward.getChannelData(i));
    for (let i = 0; i < back.length; i++) {
      let sum = 0;
      for (const ch of channels) for (let j = 0; j < step; j++) sum += ch[i * step + j];
      back[back.length - 1 - i] = sum / step / channels.length;
    }
    sides.reverse = reverse;
    return reverse;
  }

  /** Change the record. Tells when its opening can be heard, and again when all of it is there. */
  async load(track: RecordId, heard: () => void, failed?: () => void): Promise<boolean> {
    if (track === this.current) return this.ready;
    this.unload();
    this.current = track;
    const change = this.changes;
    const { opening, whole } = this.fetch(track);
    const put = (record?: Sides) => {
      if (change !== this.changes) return false;
      if (record) {
        this.record = record;
        heard();
      }
      return true;
    };
    try {
      if (!put(await opening.catch(() => undefined))) return false;
      const data = await whole;
      return change === this.changes && put(await this.decode(data));
    } catch {
      if (change === this.changes) {
        this.current = undefined;
        this.record = undefined;
        failed?.();
      }
      return false;
    } finally {
      if (change === this.changes) this.request = undefined;
    }
  }

  /** Release decoded audio and cancel stale work. HTTP caching handles return visits. */
  unload() {
    this.changes++;
    this.request?.abort();
    this.request = undefined;
    this.current = undefined;
    this.record = undefined;
  }

  /** A few beats (or a tight sub-beat roll) cut out of the record with a seamless crossfade. */
  private piece({ loopStart, loopEnd }: Cut, { forward }: Sides): AudioBuffer {
    const { sampleRate, numberOfChannels } = forward;
    const first = Math.min(forward.length - 2, Math.max(0, Math.round(loopStart * sampleRate)));
    const end = Math.min(forward.length, Math.max(first + 64, Math.round(loopEnd * sampleRate)));
    const length = end - first;
    const piece = this.ctx!.createBuffer(numberOfChannels, length, sampleRate);
    const seam = Math.min(first, Math.floor(length * .18), Math.round(SEAM * sampleRate));
    for (let side = 0; side < numberOfChannels; side++) {
      const from = forward.getChannelData(side), to = piece.getChannelData(side);
      to.set(from.subarray(first, first + length));
      for (let i = 0; i < seam; i++) {
        const turn = (i + .5) / seam * Math.PI / 2, at = length - seam + i;
        to[at] = to[at] * Math.cos(turn) + from[first - seam + i] * Math.sin(turn);
      }
    }
    return piece;
  }

  /** Let the needle down. The record then goes round until it is stopped. Takes over from what is playing. */
  play(cut: Cut, position: number, rate: number, at: number, caught = false, spinUp = false) {
    if (!this.ctx || !this.out || !this.record) return;
    const source = this.ctx.createBufferSource();
    source.buffer = caught ? this.piece(cut, this.record) : this.record.forward;
    source.loop = caught || source.buffer.duration > cut.loopEnd;
    if (!caught) {
      source.loopStart = cut.loopStart;
      source.loopEnd = cut.loopEnd;
    }
    if (spinUp) {
      source.playbackRate.setValueAtTime(Math.max(.08, rate * .14), at);
      source.playbackRate.setTargetAtTime(rate, at, .075);
    } else {
      source.playbackRate.value = rate;
    }
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, at, .006);
    source.connect(gain).connect(this.out);
    // A negative position is still in front of the first sound.
    const start = cut.wrap(Math.max(0, position));
    source.start(at + Math.max(0, -position) / rate, caught ? Math.max(0, start - cut.loopStart) : start);
    if (this.groove) {
      this.groove.gain.gain.setTargetAtTime(0, at, .006);
      this.groove.source.stop(at + .06);
    }
    this.groove = { source, gain };
  }

  /** Play the record backwards smoothly at -1x speed for slip-reverse performance. */
  playReverse(position: number, rate: number, at: number) {
    if (!this.ctx || !this.out || !this.record) return;
    const rev = this.reverseOf(this.record);
    const source = this.ctx.createBufferSource();
    source.buffer = rev;
    source.loop = true;
    source.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, at, .008);
    source.connect(gain).connect(this.out);
    const offset = ((rev.duration - position) % rev.duration + rev.duration) % rev.duration;
    source.start(at, offset);
    if (this.groove) {
      this.groove.gain.gain.setTargetAtTime(0, at, .008);
      this.groove.source.stop(at + .07);
    }
    this.groove = { source, gain };
  }

  setRate(rate: number) {
    if (this.groove && this.ctx) this.groove.source.playbackRate.setValueAtTime(rate, this.ctx.currentTime);
  }

  /** The motor stops and the platter runs down, pulling the pitch with it. */
  brake() {
    if (!this.groove || !this.ctx) return;
    const { source, gain } = this.groove;
    const now = this.ctx.currentTime;
    source.playbackRate.setTargetAtTime(0, now, .28);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now + .16, .13);
    source.stop(now + 1.1);
    this.groove = undefined;
  }

  /** Performative vinyl power-down brake: dramatic syrupy pitch dive while held. */
  brakeHold() {
    if (!this.groove || !this.ctx) return;
    const { source, gain } = this.groove;
    const now = this.ctx.currentTime;
    source.playbackRate.cancelScheduledValues(now);
    source.playbackRate.setTargetAtTime(.001, now, .22);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now + .48, .12);
    source.stop(now + 1.25);
    this.groove = undefined;
  }

  move(position: number, travel: number, elapsed: number) {
    if (!this.ctx || !this.out || !this.record || Math.abs(travel) < .0001) return;
    const now = this.ctx.currentTime;
    // A longer gap means that the hand was resting, not that it moved slowly.
    if (elapsed < .16) this.interval += (elapsed - this.interval) * .3;
    const seconds = Math.max(.008, Math.min(elapsed, this.interval * 1.6));
    const hold = Math.max(.034, Math.min(.16, this.interval * 1.8));
    const direction = Math.sign(travel);
    let speed = Math.min(5, Math.abs(travel) / seconds);
    const buffer = direction > 0 ? this.record.forward : this.reverseOf(this.record);
    // Play the arc that the hand has just covered while it covers the next one.
    const offset = direction * (position - travel);
    let stroke = this.stroke;
    if (stroke) {
      const head = playhead(stroke, now);
      const slack = .09 + speed * this.interval;
      if (direction !== stroke.direction || now - stroke.time > hold + COAST * 3 ||
          Math.abs(offset - head.position) > slack) {
        this.stop();
        stroke = undefined;
      } else {
        stroke.position = head.position;
        stroke.from = head.rate;
        stroke.speed += (speed - stroke.speed) * (1 - Math.exp(-seconds / .03));
        speed = stroke.speed;
      }
    }
    if (!stroke) {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = speed;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.out);
      source.start(now, ((offset % buffer.duration) + buffer.duration) % buffer.duration);
      stroke = { source, gain, direction, speed, position: offset, from: speed, rate: speed, hold, time: now };
      this.stroke = stroke;
    }

    // Follow the finger smoothly between pointer events. Every update also
    // schedules a soft stop so a stationary hand holds the record silent.
    const { source, gain } = stroke;
    const rate = Math.max(.04, Math.min(5, speed + (offset - stroke.position) * 6));
    source.playbackRate.cancelScheduledValues(now);
    source.playbackRate.setValueAtTime(stroke.from, now);
    source.playbackRate.setTargetAtTime(rate, now, FOLLOW);
    source.playbackRate.setTargetAtTime(REST_RATE, now + hold, COAST);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(1.15 * Math.min(1, speed * 5), now, .004);
    gain.gain.setTargetAtTime(0, now + hold, .015);
    source.stop(now + hold + .1);
    stroke.rate = rate;
    stroke.hold = hold;
    stroke.time = now;
  }

  /** Lift the needle. */
  stop(fade = .006) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const sound of [this.groove, this.stroke]) {
      if (!sound) continue;
      sound.gain.gain.cancelScheduledValues(now);
      sound.gain.gain.setTargetAtTime(0, now, fade);
      sound.source.stop(now + fade * 6);
    }
    this.groove = this.stroke = undefined;
  }
}
