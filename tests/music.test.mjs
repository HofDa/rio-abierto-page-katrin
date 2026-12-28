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
