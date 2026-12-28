import assert from 'node:assert/strict';
import test from 'node:test';
import { SynchronizedGrooveEngine } from '../src/audio.ts';
import { arrangeBar, SONGS } from '../src/music.ts';

for (const [id, song] of Object.entries(SONGS)) {
  test(id + ' keeps every note and gesture inside its bar', () => {
    for (const patterns of Object.values(song.drums)) {
      for (const pattern of patterns) {
        assert.match(pattern, /^[.1-9]+$/);
        assert.equal(pattern.length, song.beats * song.division);
      }
    }
    const places = new Set();
    // Play beyond the first cycle since human timing varies on each pass.
    for (let bar = 0; bar < 64; bar++) {
      const notes = arrangeBar(id, bar);
      assert.ok(notes.some(n => n.pulse === 'kick' && n.beat === 0));
      let previous = 0;
      for (const note of notes) {
        assert.ok(note.beat >= previous && note.beat < song.beats,
          'Invalid onset in bar ' + bar + ' for ' + note.voice);
        previous = note.beat;
        assert.ok(note.volume > 0 && note.volume <= 1.05);
        assert.ok(note.length > 0 && Math.abs(note.pan) <= 1);
        assert.ok(Number.isInteger(note.pitch) && note.pitch >= 0 && note.pitch <= 127);
        if (note.pulse === 'melody') places.add(note.place);
      }
    }
    assert.deepEqual([...places].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  });
}

test('the silent clock preserves gestures across RPM, pause and song changes', t => {
  let ms = 0;
  let tick;
  t.mock.method(performance, 'now', () => ms);
  globalThis.window = { setInterval(fn) { tick = fn; } };
  t.after(() => { delete globalThis.window; });
  const engine = new SynchronizedGrooveEngine();
  const advance = elapsed => {
    ms += elapsed;
    tick();
    return engine.sampleSync();
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' should equal ' + b);

  near(advance(3000).beatFloat, 88 / 20);
  engine.setSpeed(45);
  const fast = advance(1000);
  near(fast.beatFloat, 88 / 20 + 88 * 1.24 / 60);
  engine.setPlaying(false);
  near(advance(5000).beatFloat, fast.beatFloat);
  engine.setTrack('about');
  near(advance(300).trackBeat, 0);
  engine.setPlaying(true);
  const start = advance(45);
  assert.ok(start.kickPulse > .5);
  near(start.beatFloat - start.trackBeat, fast.beatFloat);
  const later = advance(60000);
  near(later.trackBeat - start.trackBeat, 82 * 1.24);
  near(later.barPhase, (later.trackBeat / 3) % 1);
});

test('scratching moves the needle both ways and resumes where it was released', t => {
  let ms = 0;
  let tick;
  t.mock.method(performance, 'now', () => ms);
  globalThis.window = { setInterval(fn) { tick = fn; } };
  t.after(() => { delete globalThis.window; });
  const engine = new SynchronizedGrooveEngine();
  const advance = elapsed => {
    ms += elapsed;
    tick();
    return engine.sampleSync();
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' should equal ' + b);
  // One turn at 33 1/3 RPM lasts 1.8 seconds, whichever speed is selected.
  const turn = 1.8 * SONGS.home.bpm / 60;

  const grabbed = advance(6000);
  engine.beginScratch();
  near(advance(2000).trackBeat, grabbed.trackBeat);
  engine.scratchBy(.5, .1);
  const forward = advance(16);
  near(forward.trackBeat, grabbed.trackBeat + turn / 2);
  engine.scratchBy(-1, .1);
  const back = advance(16);
  near(back.trackBeat, grabbed.trackBeat - turn / 2);
  // Ripples age with the total distance travelled, never backwards.
  near(back.beatFloat, forward.beatFloat + turn);

  engine.setSpeed(45);
  near(advance(500).trackBeat, back.trackBeat);
  engine.endScratch();
  near(advance(1035).trackBeat, back.trackBeat + SONGS.home.bpm * 1.24 / 60);

  // Pulling back past the opening continues from the end of the 16-bar form.
  engine.setTrack('about');
  engine.beginScratch();
  engine.scratchBy(-.25, .1);
  near(advance(16).trackBeat, 48 - .45 * SONGS.about.bpm / 60);
  // Changing the record or stopping the motor lets go of it.
  engine.setTrack('contact');
  assert.ok(advance(1000).trackBeat > 1);
});

function audibleEngine(t) {
  let ms = 0, tick;
  t.mock.method(performance, 'now', () => ms);
  globalThis.window = { setInterval(fn) { tick = fn; } };
  t.after(() => { delete globalThis.window; });
  const engine = new SynchronizedGrooveEngine();
  const played = [];
  // Stand in for the sound card, so that every note can be read.
  Object.assign(engine, {
    soundOn: true, audioClock: true, ctx: { state: 'running', get currentTime() { return ms / 1000; } },
    ensemble: {
      play: (note, at) => played.push({ ...note, at }), setBrightness() {}, setAudible() {}, fadeVoices() {}, click() {},
    },
  });
  const advance = (elapsed, step = 25) => {
    for (const end = ms + elapsed; ms < end;) { ms += step; tick(); }
    return engine.sampleSync();
  };
  return { engine, played, advance };
}

test('the river sounds from the earth beside the record up to the head at the bank', t => {
  const { engine, played, advance } = audibleEngine(t);
  for (const track of Object.keys(SONGS)) {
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

test('the closing circle gives all eight places a voice, rising in one chord', t => {
  const { engine, played, advance } = audibleEngine(t);
  advance(500);
  played.length = 0;
  engine.playCircle();
  const climb = played.filter(n => n.voice === 'bass' || n.voice === 'marimba');
  assert.equal(climb.length, 8);
  for (let i = 1; i < 8; i++) assert.ok(climb[i].pitch > climb[i - 1].pitch && climb[i].at > climb[i - 1].at);
});

test('a feeling bends the tempo and the music finds its way back', t => {
  const { engine, played, advance } = audibleEngine(t);
  const tempo = () => {
    const from = advance(25).beatFloat;
    return (advance(1000).beatFloat - from) * 60;
  };
  // Start the song again now that somebody is listening.
  engine.setTrack('method');
  played.length = 0;
  engine.setTrack('home');
  advance(100);
  assert.ok(Math.abs(tempo() - 88) < .01);
  engine.feel(0);
  advance(2500);
  assert.ok(Math.abs(tempo() - 88 * .85) < .8, 'slower for the tired');
  assert.equal(engine.getCurrentBpm(), 88);
  advance(30000);
  assert.ok(Math.abs(tempo() - 88) < .01, 'back at full pace');
  // Not a single note is lost or doubled while the tempo moves.
  const beats = engine.sampleSync().trackBeat;
  const expected = [];
  for (let bar = 0; bar * 4 < beats - 1; bar++) for (const n of arrangeBar('home', bar)) if (bar * 4 + n.beat < beats - 1) expected.push(n.voice + n.pitch);
  const heard = played.slice(0, expected.length).map(n => n.voice + n.pitch);
  assert.deepEqual(heard.sort(), expected.sort());
});
