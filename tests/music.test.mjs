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
    const pairs = new Set();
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
        if (note.pulse === 'melody') pairs.add(note.pair);
      }
    }
    assert.deepEqual([...pairs].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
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
