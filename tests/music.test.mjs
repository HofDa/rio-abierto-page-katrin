import assert from 'node:assert/strict';
import test from 'node:test';
import { SynchronizedGrooveEngine, PITCH_RANGE, ROLL_SIZES } from '../src/audio.ts';
import { drumSamples, GROOVES, RIVER_KIT } from '../src/drums.ts';
import { CRATE, TRACKS } from '../src/data/content.ts';
import { PAGE_RECORDS, RECORDS } from '../src/records.ts';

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

test('all records come from different corners, and every one of them waits in the crate', () => {
  const scores = Object.values(RECORDS).map(cut => cut.score);
  assert.equal(new Set(scores.map(score => score.title)).size, 8);
  assert.deepEqual(CRATE.map(({ id }) => id).sort(), Object.keys(RECORDS).sort());
  assert.equal(new Set(CRATE.map(({ style }) => style)).size, 8);
  // The other three are heavy, and only loaded when somebody puts them on.
  assert.deepEqual(PAGE_RECORDS, TRACKS.map(({ id }) => id));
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
  t.after(() => clearInterval(engine.drummer));
  const played = [], needle = [];
  // Stand in for the sound card, so that every sound can be read.
  Object.assign(engine, {
    soundOn: true, audioClock: true, waiting: false,
    ctx: { state: 'running', get currentTime() { return performance.now() / 1000; } },
    ensemble: {
      play: (note, at) => played.push({ ...note, at }), setBrightness() {}, setAudible() {}, fadeVoices() {}, click() {}, rest() {},
    },
    deck: {
      ready: true, load: async () => true, unload() {}, move() {}, brake() {}, setRate(rate) { this.rate = rate; },
      stop() { needle.push(['stop']); },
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

const onBeat = (beat, stride, within) => near(beat, Math.round(beat / stride) * stride, within);

test('a few beats can be caught and let go again without losing the count', t => {
  for (const cut of Object.values(RECORDS)) {
    for (const position of [.1, cut.loopStart + 3.3, cut.loopEnd - .2, cut.loopEnd + cut.span * 1.4]) {
      const caught = cut.caught(position, 2), at = cut.wrap(position);
      assert.ok(at >= caught.loopStart - .03 && at < caught.loopEnd, 'it goes on from where it is');
      assert.ok(caught.loopEnd <= cut.loopEnd);
      near(caught.beatAt(at + 6 * caught.span), caught.beatAt(at) + 12, .02);
      near(caught.wrap(at + 6 * caught.span), at, .03);
    }
    // Beats and positions lead to each other, on every round.
    for (const beat of [0, 7.25, 60.5, 260.75, 700]) near(cut.beatAt(cut.positionOf(beat)), beat, 1e-6);
  }
  const { engine, advance } = silentEngine(t);
  const before = advance(9000);
  engine.setTool('loop', true);
  const held = advance(4000);
  near(held.beatFloat, before.beatFloat + 4 / .78, .15);
  assert.ok(engine.cut.wrap(engine.position()) < RECORDS.home.positionOf(Math.floor(before.trackBeat) + 2));
  engine.setTool('loop', false);
  near(advance(20).beatFloat, held.beatFloat, .05);
  assert.ok(engine.position() < 9 + 2 * .8, 'the music goes on from the loop');
  assert.ok(!engine.uses('loop'));
});

test('the drums strike on the beats that were really played, and stop when they should', t => {
  const { engine, advance } = audibleEngine(t);
  const struck = [];
  engine.mixer = {
    hit: (drum, volume, at) => struck.push({ drum, volume, at }), hush() { struck.hushed = struck.length; },
    setFilter() {}, setBeat(back) { this.back = back; }, setEcho() {}, setPace() {}, rise() {}, landed() {},
  };
  for (const track of Object.keys(RECORDS)) {
    engine.setTrack(track);
    Object.assign(engine, { waiting: false });
    engine.setTool('beat', true);
    advance(300);
    struck.length = 0;
    advance(12000);
    // The records without a page have a strong bass drum of their own.
    const cut = RECORDS[track], own = GROOVES[track].kick === undefined;
    if (own) assert.ok(cut.hitsBetween(20, 30).filter(({ pulse }) => pulse === 'kick').length > 15);
    assert.equal(engine.mixer.back, !own);
    const kicks = struck.filter(({ drum }) => drum === (own ? 'clap' : 'kick'));
    assert.ok(kicks.length >= 6, track + ' has ' + kicks.length + ' kicks');
    for (const { at } of kicks) {
      const quarter = cut.beatAt(engine.positionAt(at) + .012) * 4;
      onBeat(quarter, 1, .01);
    }
    assert.ok(struck.some(({ drum }) => drum === 'clap') && struck.some(({ drum }) => drum === 'shaker'));
    struck.forEach(({ at }, i) => assert.ok(!i || at >= struck[i - 1].at - .1));
    engine.setTool('beat', false);
    struck.length = 0;
    advance(500);
    assert.equal(struck.length, 0);
  }
});

test('a rise lands on a beat with everything in place, and a hand on the record calls it off', t => {
  const { engine, advance } = audibleEngine(t);
  let rise;
  engine.mixer = { hit() {}, hush() {}, setFilter() {}, setBeat() {}, setEcho() {}, setPace() {}, rise: (gap, at) => { rise = { gap, at }; }, landed() {} };
  for (const track of Object.keys(RECORDS)) {
    engine.setTrack(track);
    Object.assign(engine, { waiting: false });
    advance(5000);
    engine.setFilter(-.5);
    const start = performance.now() / 1000;
    engine.setTool('drop', true);
    const { score } = RECORDS[track], beat = RECORDS[track].beatAt(engine.positionAt(rise.at) + .012);
    onBeat(beat, score.meter > 4 ? 2 : score.meter, .01);
    assert.ok(rise.at - start > 1.6 && rise.at - start < 4, track + ' takes ' + (rise.at - start));
    assert.ok(rise.gap < rise.at - .15);
    assert.equal(engine.getFilter(), 0);
    let landings = 0;
    for (let i = 0; i < 250; i++) if (advance(20).landed) landings++;
    assert.equal(landings, 1);
    assert.ok(engine.uses('beat') && !engine.uses('drop'));
    engine.setTool('drop', true);
    advance(200);
    engine.beginScratch();
    assert.ok(!engine.uses('drop'));
    engine.endScratch();
  }
});

test('the rewind comes out on an earlier beat and plays on', t => {
  const { engine, advance } = silentEngine(t);
  const before = advance(20000);
  engine.setTool('rewind', true);
  assert.ok(engine.uses('rewind'));
  let turned = 0, last = before.beatFloat;
  while (engine.uses('rewind')) {
    const { spun = 0, beatFloat } = advance(16);
    assert.ok(beatFloat >= last - 1e-9, 'waves only age forward');
    last = beatFloat;
    turned += spun;
  }
  assert.ok(turned < -1 && turned > -2.2, 'it turns back ' + turned);
  const landed = engine.position() + .03, beat = RECORDS.home.beatAt(landed);
  onBeat(beat, 2, .08);
  assert.ok(advance(1000).trackBeat > beat + 1);
  // A hand takes the record over in the middle of it.
  engine.setTool('rewind', true);
  advance(200);
  engine.beginScratch();
  assert.ok(!engine.uses('rewind'));
  const held = advance(500).trackBeat;
  near(advance(1500).trackBeat, held);
});

test('small speakers without any depth still play the low drum', () => {
  const rate = 24000, kick = drumSamples('kick', rate);
  const rest = kick.slice(), part = 1 - Math.exp(-2 * Math.PI * 350 / rate);
  for (let pass = 0; pass < 3; pass++) {
    let low = 0;
    for (let i = 0; i < rest.length; i++) rest[i] -= low += part * (rest[i] - low);
  }
  assert.ok(Math.max(...rest.map(Math.abs)) > .25);
});

test('silent navigation skips audio and rapid changes only load the final selection', async () => {
  const engine = new SynchronizedGrooveEngine();
  const loads = [];
  engine.deck.load = async id => { loads.push(id); return true; };
  engine.setTrack('contact');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(loads, []);
  engine.soundOn = true;
  engine.setTrack('method');
  engine.setTrack('sessions');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(loads, ['sessions']);
});

test('a failed download clears the loading indicator and releases the record for retry', async t => {
  const engine = new SynchronizedGrooveEngine();
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  for (let attempt = 1; attempt <= 2; attempt++) {
    engine.soundOn = true;
    assert.ok(engine.isLoading());
    await engine.loadSelected();
    assert.equal(fetch.mock.callCount(), attempt);
    assert.equal(engine.isLoading(), false);
    assert.equal(engine.soundOn, false);
    assert.equal(engine.deck.ready, false);
  }
});

test('switching records cancels an incomplete stream even after the opening has played', async t => {
  const { Deck } = await import('../src/deck.ts');
  const deck = new Deck();
  const heard = [];
  let signal;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    signal = options.signal;
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(150000));
        signal.addEventListener('abort', () => controller.error(new Error('aborted')));
      },
    }));
  });
  deck.decode = async () => ({ forward: {} });
  const done = deck.load('home', () => {
    heard.push('home');
    deck.unload();
  });
  assert.equal(await done, false);
  assert.ok(signal.aborted);
  assert.deepEqual(heard, ['home']);
  assert.equal(deck.ready, false);
});

test('sub-beat slip rolls tighten the loop and snap back onto the live beat on release', t => {
  const { engine, advance } = silentEngine(t);
  advance(8000);
  const startPos = engine.position();
  for (const beats of ROLL_SIZES.slice(1)) {
    engine.setRoll(beats);
    assert.ok(engine.uses('loop'));
    assert.equal(engine.getRollSize(), beats);
    const held = advance(600);
    assert.ok(Number.isFinite(held.beatFloat));
  }
  // Releasing a tight roll (< 2 beats) snaps forward onto the underlying slip timeline.
  engine.setTool('loop', false);
  assert.ok(!engine.uses('loop'));
  assert.equal(engine.getRollSize(), 2);
  const resumed = engine.position();
  assert.ok(resumed > startPos + 1.8, 'snapped forward along slip timeline: ' + resumed + ' vs ' + startPos);
});

test('slip-reverse spins the platter backwards and snaps back forward on release', t => {
  const { engine, advance } = audibleEngine(t);
  let reversed = false;
  engine.deck.playReverse = () => { reversed = true; };
  advance(10000);
  const before = engine.position();
  engine.setTool('rev', true);
  assert.ok(engine.uses('rev') && reversed);
  let backTurns = 0, lastBeat = engine.sampleSync().beatFloat;
  for (let i = 0; i < 40; i++) {
    const sync = advance(25, 25);
    assert.ok(sync.beatFloat >= lastBeat - 1e-9, 'water ripples always age forward');
    lastBeat = sync.beatFloat;
    backTurns += sync.spun ?? 0;
  }
  assert.ok(backTurns < -.4, 'platter spun backwards: ' + backTurns);
  engine.setTool('rev', false);
  assert.ok(!engine.uses('rev'));
  assert.ok(engine.position() > before + .8, 'snapped forward onto slip beat');
});

test('performative vinyl brake winds down while held and spins back up on release', t => {
  const { engine, advance } = audibleEngine(t);
  let braked = false, spunUp = false;
  engine.deck.brakeHold = () => { braked = true; };
  engine.deck.play = (_cut, _pos, _rate, _at, _caught, spinUp) => { spunUp = Boolean(spinUp); };
  advance(6000);
  engine.setTool('brake', true);
  assert.ok(engine.uses('brake') && braked);
  const firstSpin = advance(30).spun ?? 0;
  const laterSpin = advance(900).spun ?? 0;
  assert.ok(Math.abs(laterSpin) < Math.abs(firstSpin) * .2, 'platter decelerates to near standstill');
  engine.setTool('brake', false);
  assert.ok(!engine.uses('brake') && spunUp);
});

test('chop gate schedules slices with visual strobe, siren bends, and phaser resets cleanly', t => {
  const { engine, advance } = audibleEngine(t);
  let chops = 0, cleared = 0, sirenState = 'off', sirenBend = 0, phaserVal = 0;
  engine.mixer = {
    hit() {}, hush() {}, setFilter() {}, setBeat() {}, setEcho() {}, setPace() {}, rise() {}, landed() {},
    setPhaser(v) { phaserVal = v; },
    chop() { chops++; },
    clearChop() { cleared++; },
    startSiren() { sirenState = 'on'; },
    bendSiren(v) { sirenBend = v; },
    stopSiren() { sirenState = 'off'; },
  };
  engine.setTrack('tek');
  Object.assign(engine, { waiting: false });
  engine.setTool('chop', true);
  let peakStrobe = 0;
  for (let i = 0; i < 60; i++) peakStrobe = Math.max(peakStrobe, advance(25).chopStrobe);
  assert.ok(chops >= 6 && peakStrobe > .5, 'chop fired ' + chops + ' slices');
  engine.setTool('chop', false);
  assert.ok(cleared >= 1);

  engine.setTool('siren', true);
  assert.equal(sirenState, 'on');
  engine.bendSiren(.65);
  assert.equal(sirenBend, .65);
  engine.setTool('siren', false);
  assert.equal(sirenState, 'off');

  engine.setPhaser(.8);
  assert.equal(engine.getPhaser(), .8);
  assert.equal(phaserVal, .8);
  engine.resetMix();
  assert.equal(engine.getPhaser(), 0);
});

test('continuous pitch fader bends BPM cleanly with center detent and resets with mix', t => {
  const { engine, advance } = silentEngine(t);
  const baseBpm = RECORDS.home.score.bpm;
  engine.setPitch(.004);
  assert.equal(engine.getPitch(), 0, 'center detent snaps small drift to zero');
  engine.setPitch(.25);
  assert.equal(engine.getPitch(), PITCH_RANGE, 'clamped to +16%');
  assert.equal(engine.getCurrentBpm(), Math.round(baseBpm * (1 + PITCH_RANGE)));
  advance(1000);
  engine.setPitch(-.12);
  assert.equal(engine.getCurrentBpm(), Math.round(baseBpm * .88));
  engine.resetMix();
  assert.equal(engine.getPitch(), 0);
  assert.equal(engine.getCurrentBpm(), baseBpm);
});

test('hot cue pins save per record, jump back accurately, and clear individually', t => {
  const { engine, advance } = silentEngine(t);
  advance(12000);
  const savedPos = engine.position();
  assert.equal(engine.triggerCue(0), 'set');
  assert.ok(engine.getCues()[0] !== null && engine.getCueAngles()[0] !== null);
  advance(6000);
  assert.ok(engine.position() > savedPos + 5);
  assert.equal(engine.triggerCue(0), 'jump');
  near(engine.position(), savedPos, .05);
  // Switching records keeps separate cue banks.
  engine.setTrack('rock');
  assert.deepEqual(engine.getCues(), [null, null, null]);
  engine.setTrack('home');
  assert.ok(engine.getCues()[0] !== null);
  engine.clearCue(0);
  assert.equal(engine.getCues()[0], null);
});

test('side B mosaic river drum kit synthesizes all 8 voices and records a looping 1-bar overdub', t => {
  assert.equal(RIVER_KIT.length, 8);
  for (const drum of RIVER_KIT) {
    const buf = drumSamples(drum, 24000);
    assert.ok(buf.length > 1000 && buf.every(Number.isFinite));
  }
  const { engine, advance } = audibleEngine(t);
  const hits = [];
  engine.mixer = {
    hit(drum, volume, at, _out, rate) { hits.push({ drum, volume, at, rate }); },
    hush() {}, setFilter() {}, setPhaser() {}, setBeat() {}, setEcho() {}, setPace() {}, rise() {}, landed() {},
    chop() {}, clearChop() {}, startSiren() {}, bendSiren() {}, stopSiren() {},
  };
  Object.assign(engine, { waiting: false });
  advance(2000);
  engine.setTool('rec', true);
  assert.equal(engine.playDrumPad(0, 1), 'kick');
  assert.equal(engine.playDrumPad(7, 2), 'zap');
  assert.ok(engine.hasOverdub());
  engine.setTool('rec', false);
  hits.length = 0;
  // Advance two full bars and confirm the recorded overdub replays automatically!
  advance(7000);
  assert.ok(hits.some((h) => h.drum === 'kick') && hits.some((h) => h.drum === 'zap'), 'recorded overdub looped back');
  engine.clearOverdub();
  assert.equal(engine.hasOverdub(), false);
});
