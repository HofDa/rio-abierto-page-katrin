import assert from 'node:assert/strict';
import test from 'node:test';
import { SynchronizedGrooveEngine } from '../src/audio.ts';
import { RECORDS } from '../src/records.ts';

const near = (a, b, within = 1e-6) => assert.ok(Math.abs(a - b) < within, a + ' should equal ' + b);

for (const [id, cut] of Object.entries(RECORDS)) {
  const { score } = cut;

  test(id + ' has a score that fits its recording', () => {
    for (let i = 1; i < score.beats.length; i++) {
      const gap = score.beats[i] - score.beats[i - 1];
      assert.ok(gap > .2 && gap < 1.6, 'beat ' + i + ' lasts ' + gap + ' s');
    }
    // The loop leads from one downbeat to another, whole bars apart.
    assert.equal(score.loopFrom % score.meter, 0);
    assert.equal((score.beats.length - 1) % score.meter, 0);
    assert.ok(cut.span > 45, 'it takes a while before anything repeats');
    assert.ok(score.chords.length >= Math.floor((score.beats.length - 1) / 2));
    for (const [root, ...upper] of score.chords) {
      assert.ok(root >= 33 && root < 45);
      assert.equal(upper.length, 4);
      upper.forEach((pitch, i) => assert.ok(pitch >= 53 && pitch < 72 && (!i || pitch > upper[i - 1])));
    }
    const places = new Set();
    for (const hit of cut.hitsBetween(-1, cut.loopEnd)) {
      assert.ok(hit.strength > 0 && hit.strength <= 1);
      if (hit.pulse === 'melody') places.add(hit.place);
    }
    assert.equal(places.size, 8, 'the melody reaches every place on the ring');
  });

  test(id + ' says who plays it and under which licence', () => {
    assert.ok(score.title && score.artist);
    assert.match(score.source, /^https:/);
    // Only licences that allow a professional page, and cutting the recording to length.
    assert.match(score.licenceUrl, /^https:\/\/creativecommons\.org\/(licenses\/by|publicdomain\/(zero|mark))\/[1-4]\.0\//);
  });

  test(id + ' goes round without losing a beat or a hit', () => {
    const round = score.beats.length - 1 - score.loopFrom;
    near(cut.beatAt(score.beats[5]), 5);
    near(cut.beatAt(cut.loopEnd), score.beats.length - 1);
    near(cut.wrap(cut.loopEnd), cut.loopStart);
    const inside = cut.loopStart + cut.span * .37;
    near(cut.beatAt(inside + 3 * cut.span), cut.beatAt(inside) + 3 * round);
    assert.deepEqual(cut.chordAt(inside + cut.span), cut.chordAt(inside));
    const lap = cut.hitsBetween(cut.loopEnd - .001, cut.loopEnd + cut.span - .001);
    assert.equal(lap.length, score.hits.filter(([time]) => time >= cut.loopStart).length);
    // Looking in small steps finds the same as looking once.
    let stepped = 0;
    for (let at = cut.loopStart; at < cut.loopEnd + 5; at += .017) stepped += cut.hitsBetween(at, at + .017).length;
    const from = cut.loopStart;
    const steps = Math.ceil((cut.loopEnd + 5 - from) / .017);
    near(stepped, cut.hitsBetween(from, from + steps * .017).length, 1.5);
  });
}

test('the five records come from different corners', () => {
  const scores = Object.values(RECORDS).map(cut => cut.score);
  assert.equal(new Set(scores.map(score => score.title)).size, 5);
});

function silentEngine(t) {
  let ms = 0;
  t.mock.method(performance, 'now', () => ms);
  const engine = new SynchronizedGrooveEngine();
  const advance = (elapsed, step = 20) => {
    let sync;
    for (const end = ms + elapsed; ms < end - 1e-6;) {
      ms += Math.min(step, end - ms);
      sync = engine.sampleSync();
    }
    return sync ?? engine.sampleSync();
  };
  return { engine, advance };
}

test('the silent clock preserves the music across RPM, pause and song changes', t => {
  const { engine, advance } = silentEngine(t);
  const { home, about } = RECORDS;
  near(advance(3000).beatFloat, home.beatAt(3));
  engine.setSpeed(45);
  const fast = advance(2000);
  // The motor takes a moment to reach the new speed.
  const lost = home.beatAt(3 + 2 * 1.24) - fast.beatFloat;
  assert.ok(lost > 0 && lost < .15, 'lost ' + lost);
  engine.setPlaying(false);
  near(advance(5000).beatFloat, fast.beatFloat);
  engine.setTrack('about');
  const held = advance(300);
  near(held.trackBeat, about.beatAt(0));
  near(held.beatFloat, fast.beatFloat);
  engine.setPlaying(true);
  const start = advance(400);
  const later = advance(120000);
  near(later.trackBeat, about.beatAt((120.4 - .035) * 1.24), 1e-4);
  near(later.beatFloat - later.trackBeat, start.beatFloat - start.trackBeat, 1e-6);
  near(later.barPhase, (later.trackBeat / about.score.meter) % 1);
});

test('the pulses follow what is struck in the recording', t => {
  const { engine, advance } = silentEngine(t);
  engine.setTrack('sessions');
  const struck = [];
  for (let i = 0; i < 1000; i++) struck.push(...advance(20).hits);
  const expected = RECORDS.sessions.hitsBetween(0, 20 - .035);
  assert.equal(struck.length, expected.length);
  const strong = expected.find(hit => hit.pulse === 'kick' && hit.position > 1);
  engine.setTrack('home');
  engine.setTrack('sessions');
  const before = advance(strong.position * 1000 + 35 - 5).kickPulse;
  const after = advance(10).kickPulse;
  assert.ok(after > before && after > strong.strength * .9);
});

test('scratching moves the needle both ways and resumes where it was released', t => {
  const { engine, advance } = silentEngine(t);
  const { home, about } = RECORDS;
  advance(6000);
  engine.beginScratch();
  near(advance(2000).trackBeat, home.beatAt(6));
  engine.scratchBy(.5, .1);
  // One turn at 33 1/3 RPM lasts 1.8 seconds, whichever speed is selected.
  const forward = advance(16);
  near(forward.trackBeat, home.beatAt(6.9));
  engine.scratchBy(-1, .1);
  const back = advance(16);
  near(back.trackBeat, home.beatAt(5.1));
  // Ripples age with the total distance travelled, never backwards.
  near(back.beatFloat - forward.beatFloat, home.beatAt(6.9) - home.beatAt(5.1));
  engine.endScratch();
  near(advance(1035).trackBeat, home.beatAt(6.1));

  // Pulling back past the opening comes round from the end of the record.
  engine.setTrack('about');
  engine.beginScratch();
  engine.scratchBy(-.25, .1);
  near(advance(16).trackBeat, about.beatAt(about.span - .45));
  // Changing the record or stopping the motor lets go of it.
  engine.setTrack('contact');
  assert.ok(advance(1000).trackBeat > 1);
});

function audibleEngine(t) {
  const { engine, advance } = silentEngine(t);
  const played = [], needle = [];
  // Stand in for the sound card, so that every sound can be read.
  Object.assign(engine, {
    soundOn: true, audioClock: true, waiting: false,
    ctx: { state: 'running', get currentTime() { return performance.now() / 1000; } },
    ensemble: {
      play: (note, at) => played.push({ ...note, at }), setBrightness() {}, setAudible() {}, fadeVoices() {}, click() {}, rest() {},
    },
    deck: {
      ready: true, load: async () => true, fetchAll() {}, move() {}, brake() {}, setRate(rate) { this.rate = rate; },
      stop() { needle.push(['stop']); }, stutter: (...a) => needle.push(['stutter', ...a]),
      play(cut, position, rate, at) { this.rate = rate; needle.push(['play', position, rate, at]); },
    },
  });
  return { engine, played, needle, advance };
}

test('the river sounds from the earth beside the record up to the head at the bank', t => {
  const { engine, played, advance } = audibleEngine(t);
  for (const track of Object.keys(RECORDS)) {
    engine.setTrack(track);
    const pitches = [0, 1, 2].map(depth => Array.from({ length: 8 }, (_, place) => {
      advance(100);
      played.length = 0;
      engine.playRipple(place, depth);
      assert.equal(played.length, 2, 'two notes answer');
      assert.ok(played.every(n => n.pitch < 104 && Math.abs(n.pan) <= .69));
      return played.map(n => n.pitch).filter(Boolean);
    }).flat());
    const mean = values => values.reduce((a, b) => a + b) / values.length;
    assert.ok(Math.max(...pitches[0]) < Math.min(...pitches[1]), track + ' keeps the lowest voice below');
    assert.ok(mean(pitches[2]) > mean(pitches[1]) + 8, track + ' rises towards the bank');
  }
});

test('touches stay in tune with the recording at any speed', t => {
  const { engine, played, advance } = audibleEngine(t);
  engine.setSpeed(45);
  advance(2000);
  played.length = 0;
  engine.playRipple(0, 1);
  const { tuning } = RECORDS.home.score;
  const written = RECORDS.home.chordAt(engine.position())[1];
  near(played[0].pitch, written + tuning + 12 * Math.log2(1.24));
});

test('the closing circle gives all eight places a voice, rising in one chord', t => {
  const { engine, played, advance } = audibleEngine(t);
  advance(500);
  played.length = 0;
  engine.playCircle();
  const climb = played.filter(n => n.voice === 'bass' || n.voice === 'marimba');
  assert.equal(climb.length, 8);
  for (let i = 1; i < 8; i++) assert.ok(climb[i].pitch > climb[i - 1].pitch && climb[i].at > climb[i - 1].at);
});

test('a feeling bends the speed and the music finds its way back', t => {
  const { engine, advance } = audibleEngine(t);
  advance(100);
  const speed = () => {
    const from = engine.position();
    advance(1000);
    return engine.position() - from;
  };
  near(speed(), 1);
  engine.feel(0);
  advance(4000);
  near(speed(), .93, .003);
  assert.equal(engine.deck.rate, engine.rate, 'the sound and the river turn at the same speed');
  assert.equal(engine.getCurrentBpm(), RECORDS.home.score.bpm);
  advance(60000);
  near(speed(), 1);
  assert.equal(engine.deck.rate, 1);
});

test('a freed record skips three times before the music begins', t => {
  const { engine, needle, advance } = audibleEngine(t);
  Object.assign(engine, { waiting: true, audioClock: false });
  const { beats } = RECORDS.home.score;
  const groove = (beats[2] - beats[1]) / 2;
  const before = advance(4000).beatFloat;
  engine.free();
  needle.length = 0;
  engine.updateClock();
  const [[, from, length, times, at]] = needle.filter(([what]) => what === 'stutter');
  const [[, position, rate, start]] = needle.filter(([what]) => what === 'play');
  assert.deepEqual([from, length, times, rate, start], [beats[1], groove, 3, 1, at]);
  near(position, -3 * groove);
  // The water never jumps, and the opening bar comes right after the last skip.
  near(advance(0).beatFloat, before, .01);
  near(advance(3 * groove * 1000 + 35).trackBeat, RECORDS.home.beatAt(0), .05);
});
