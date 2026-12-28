import type { TrackId } from './data/content';

// The record is cut at 33⅓ RPM. A given arc covers the same music at either speed.
export const SECONDS_PER_TURN = 1.8;
const RECORD_RATE = 24000;

// How quickly the playback rate follows the hand, and how softly it comes to rest.
const FOLLOW = .009;
const COAST = .02;
const REST_RATE = .02;

interface Stroke {
  source: AudioBufferSourceNode;
  gain: GainNode;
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

/**
 * The live oscillators cannot run backwards. While the record is held we read
 * the same 16-bar performance from a compact mono render in either direction.
 * Only the selected track is decoded. The normal mix remains fully live.
 * The renders in assets/records have to be cut again whenever music.ts or the
 * sound of an instrument changes.
 */
export class ScratchPlayer {
  private ctx?: AudioContext;
  private out?: AudioNode;
  private loading?: AbortController;
  private record?: { forward: AudioBuffer; reverse: AudioBuffer };
  private stroke?: Stroke;
  private groove?: { source: AudioBufferSourceNode; gain: GainNode };
  /** Typical time between pointer events. A busy phone may only manage ten a second. */
  private interval = .025;

  connect(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
  }

  /** Decoding offline needs no user gesture, so even the first grab can be heard. */
  async load(track: TrackId) {
    this.loading?.abort();
    const request = new AbortController();
    this.loading = request;
    this.record = undefined;
    try {
      const url = new URL(`../assets/records/${track}.mp3`, import.meta.url);
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) return;
      const decoder = new OfflineAudioContext(1, 1, RECORD_RATE);
      const forward = await decoder.decodeAudioData(await response.arrayBuffer());
      if (request.signal.aborted) return;
      // Negative playbackRate is not portable across audio implementations.
      const reverse = decoder.createBuffer(1, forward.length, forward.sampleRate);
      const data = reverse.getChannelData(0);
      data.set(forward.getChannelData(0));
      data.reverse();
      this.record = { forward, reverse };
    } catch {
      // A slow connection, superseded request or missing file must never stop the live synth.
    }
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
    const buffer = direction > 0 ? this.record.forward : this.record.reverse;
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

  /**
   * Play the same short groove a few times, the way a stuck record does.
   * Returns its length in seconds, or 0 when the record is not here yet.
   */
  stutter(at: number, position: number, length: number, times: number): number {
    if (!this.ctx || !this.out || !this.record) return 0;
    const source = this.ctx.createBufferSource();
    source.buffer = this.record.forward;
    source.loop = true;
    source.loopStart = position;
    source.loopEnd = position + length;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.out);
    // Every jump back lands with a small dip, so that it knocks but does not crack.
    for (let i = 0; i < times; i++) {
      gain.gain.setTargetAtTime(.95, at + i * length, .004);
      gain.gain.setTargetAtTime(0, at + (i + 1) * length - .03, .008);
    }
    source.start(at, position);
    source.stop(at + times * length + .03);
    this.groove = { source, gain };
    return times * length;
  }

  stop() {
    if (this.ctx && this.groove) {
      this.groove.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.groove.gain.gain.setTargetAtTime(0, this.ctx.currentTime, .006);
      this.groove = undefined;
    }
    if (!this.ctx || !this.stroke) return;
    const { source, gain } = this.stroke;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, .004);
    source.stop(now + .024);
    this.stroke = undefined;
  }
}
