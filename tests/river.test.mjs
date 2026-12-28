import assert from 'node:assert/strict';
import test from 'node:test';
import { River } from '../src/river.ts';

const MOODS = ['apertura', 'corrente', 'raccolta', 'pulsazione', 'incontro'];
const frame = values => ({
  size: 800, beat: 0, spin: 0, mood: 'apertura', breath: .4, accent: .2, rest: 0, still: false, ...values,
});
const difference = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

test('every mood keeps the water between two still rims', () => {
  const river = new River();
  river.update(frame({ still: true }));
  const rest = river.corners.slice();
  const rims = river.tiles.filter(t => t.across === 0 || t.across === 1);
  let beat = 0;
  for (const mood of MOODS) {
    for (let i = 0; i < 60; i++) {
      beat += .1;
      if (i % 5 === 0) river.drop(Math.random() * 3 - 1, Math.random(), 1);
      if (i % 10 === 0) river.ring(1);
      if (i % 20 === 0) river.splash(0, 490);
      river.update(frame({ beat, spin: beat / 30, mood, pointer: { x: 480 - i * 3, y: i * 3 } }));
    }
    assert.ok(river.corners.every(Number.isFinite));
    for (let i = 0; i < river.corners.length; i += 2) {
      const radius = Math.hypot(river.corners[i], river.corners[i + 1]);
      assert.ok(radius > 394 && radius < 589, mood + ' leaves the ring at ' + radius);
    }
    for (const { first, count } of rims.filter(t => t.radius < 400 || t.radius > 580)) {
      for (let i = first * 2; i < (first + count) * 2; i++) assert.equal(river.corners[i], rest[i]);
    }
  }
});

test('pulling the record back brings the water back', () => {
  for (const mood of MOODS) {
    const river = new River();
    // Hold the musical time still so that only the record moves the water.
    const at = spin => {
      river.update(frame({ spin, mood, still: true }));
      return river.colors.slice();
    };
    const start = at(0);
    const forward = at(.12);
    assert.ok(difference(forward, start) > 8, mood + ' hardly moves');
    assert.ok(difference(at(0), start) < .01, mood + ' does not return');
  }
});

test('notes drift downstream and fade', () => {
  const brightest = beat => {
    const [plain, lit] = [false, true].map(note => {
      const river = new River();
      river.update(frame({ still: true }));
      if (note) river.drop(.25, .5, 1);
      river.update(frame({ beat, spin: beat / 20, still: true }));
      return river;
    });
    let turn = 0, weight = 0;
    lit.tiles.forEach((tile, i) => {
      const gain = [0, 1, 2].reduce((sum, c) => sum + Math.abs(lit.colors[i * 3 + c] - plain.colors[i * 3 + c]), 0);
      turn += tile.turn * gain;
      weight += gain;
    });
    return { turn: turn / weight, weight };
  };
  const early = brightest(.5), later = brightest(3);
  assert.ok(Math.abs(early.turn - .28) < .03);
  assert.ok(later.turn > early.turn + .1);
  assert.equal(brightest(8).weight, 0);
});

test('a stuck record holds the pieces in a rigid grid until a touch sets them free', () => {
  const river = new River(), free = new River();
  river.stick();
  river.update(frame());
  free.update(frame());
  const strayed = () => {
    let near = 0, far = 0;
    for (let i = 0; i < river.corners.length; i += 2) {
      const off = Math.hypot(river.corners[i] - free.corners[i], river.corners[i + 1] - free.corners[i + 1]);
      if (river.corners[i] > 420) near = Math.max(near, off);
      if (river.corners[i] < -420) far = Math.max(far, off);
    }
    return { near, far };
  };
  assert.ok(strayed().near > 15 && strayed().far > 15);
  // It waits as long as nobody touches it.
  for (const r of [river, free]) r.update(frame({ beat: 30, spin: .01 }));
  assert.ok(strayed().near > 15);

  river.loosen(492, 0);
  for (const r of [river, free]) r.update(frame({ beat: 31.9, spin: .05 }));
  assert.ok(strayed().near < 1e-3, 'free where it was touched');
  assert.ok(strayed().far > 15, 'still stuck on the other side');
  for (const r of [river, free]) r.update(frame({ beat: 35, spin: .1 }));
  assert.deepEqual(river.corners, free.corners);
  assert.deepEqual(river.colors, free.colors);
});

test('a feeling colours the water at once and drifts off again', () => {
  for (let index = 0; index < 5; index++) {
    const felt = new River(), plain = new River();
    for (const r of [felt, plain]) r.update(frame());
    felt.feel(index);
    const apart = beat => {
      for (const r of [felt, plain]) r.update(frame({ beat }));
      return difference(felt.colors, plain.colors);
    };
    let strongest = 0;
    for (let beat = .25; beat < 9; beat += .25) strongest = Math.max(strongest, apart(beat));
    assert.ok(strongest > 12, 'feeling ' + index + ' shows');
    let rest = 0;
    for (let beat = 9; beat < 44; beat += .25) rest = apart(beat);
    assert.ok(rest < .5, 'feeling ' + index + ' leaves ' + rest);
  }
});

test('touched places stay lit until the circle closes', () => {
  const brightness = (river, place) => {
    let sum = 0, n = 0;
    river.tiles.forEach((tile, i) => {
      if (Math.abs(tile.turn - place / 8) > .008 || Math.abs(tile.across - .5) > .1) return;
      sum += river.colors[i * 3] + river.colors[i * 3 + 1];
      n++;
    });
    return sum / n;
  };
  const river = new River(), dark = new River();
  let beat = 0;
  const run = beats => {
    for (const end = beat + beats; beat < end; beat += .1) for (const r of [river, dark]) r.update(frame({ beat }));
  };
  run(.5);
  river.lamp(2);
  river.lamp(5);
  run(12);
  for (const place of [2, 5]) assert.ok(brightness(river, place) > 400, 'place ' + place + ' glows');
  river.close();
  run(20);
  assert.ok(difference(river.colors, dark.colors) < .5, 'all lights have drifted off');
});
