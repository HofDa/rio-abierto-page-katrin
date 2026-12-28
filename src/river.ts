import type { ChoreographyId } from './data/content';
import { FEELINGS, feltAfter } from './feelings.ts';
import { PICTURES, type Spot } from './pictures.ts';

/** All coordinates share the turntable SVG's 1200-unit viewBox. Angles are in turns. */
const TAU = 2 * Math.PI;
const INNER = 395;
const OUTER = 588;
const ROWS = [INNER, 406, 422, 438, 453, 467, 480, 492, 505, 519, 534, 551, 566, 577, OUTER];
const RIM = 406;
const BANK = 577;
const MIDDLE = (INNER + OUTER) / 2;
const COLUMNS = 180;
const RIPPLE_BEATS = 2.25;
const DROP_BEATS = 7;
const SHADES = 64;
const PLACES = 8;

/** Still pools beside the current: angle, radius, reach, and how tightly the courses curl. */
const EDDIES = [
  [.035, 497, 77, 1.9], [.158, 482, 72, -1.65], [.287, 499, 75, 2.0], [.412, 486, 79, -1.85],
  [.531, 495, 70, 1.7], [.652, 482, 74, -1.95], [.774, 497, 77, 1.85], [.902, 484, 76, -1.7],
];

/** The bed never moves. The water travels along it. */
function meander(turn: number) {
  const a = turn * TAU;
  return 22 * Math.sin(3 * a + .4) + 10 * Math.sin(5 * a + 2.1) + 5 * Math.sin(8 * a + 4);
}

export interface Mood {
  /** How far the current travels while the record makes one turn. */
  speed: number;
  /** Width of the bright current. */
  width: number;
  /** Height of the water, from deep and quiet to a bright crest. */
  crest: number;
  /** Long silky streaks against small choppy ones. */
  silk: number;
  chop: number;
  /** Broad waves of light, opening away from the record or gathering towards it. */
  surge: number;
  /** Rings sent out by the bass drum. Negative rings close in on the record. */
  rings: number;
  /** Two streams that travel in opposite directions and meet. */
  meet: number;
  sway: number;
}

const MOODS: Record<ChoreographyId, Mood & { colors: string[] }> = {
  // Everything opens away from the record, bar by bar.
  apertura: {
    speed: 1.1, width: .27, crest: .47, silk: .62, chop: .22, surge: .3, rings: .55, meet: 0, sway: 1,
    colors: ['#142c42', '#17566a', '#138a8b', '#4fc4ab', '#ffe9ae', '#ffb547', '#ff6a3d'],
  },
  // One long, fast current with silk-like streaks.
  corrente: {
    speed: 2.5, width: .33, crest: .45, silk: .88, chop: .3, surge: 0, rings: .3, meet: 0, sway: 1.25,
    colors: ['#122a48', '#125a7c', '#128fa0', '#5fd0bd', '#fff0b0', '#ffc637', '#f58a1f'],
  },
  // Quiet dusk water. The waves gather in towards the record.
  raccolta: {
    speed: .6, width: .24, crest: .43, silk: .5, chop: .1, surge: -.36, rings: -.42, meet: 0, sway: .7,
    colors: ['#1e2145', '#294a78', '#3f7f9c', '#8fb9bd', '#ffd9c4', '#fb8f97', '#e6426d'],
  },
  // Every drum sends a ring out, and the surface breaks into sparkling chop.
  pulsazione: {
    speed: 1.5, width: .3, crest: .44, silk: .42, chop: .62, surge: 0, rings: 1, meet: 0, sway: 1.15,
    colors: ['#0f3038', '#0d6155', '#17a07a', '#83d69b', '#fff0a0', '#ffb52e', '#f2553a'],
  },
  // A warm and a cool stream pass one another and light up where they meet.
  incontro: {
    speed: 1, width: .4, crest: .36, silk: .5, chop: .16, surge: 0, rings: .32, meet: 1, sway: .85,
    colors: ['#17304c', '#1a6078', '#279a99', '#7fcdb2', '#ffe6b0', '#ffa257', '#ec5a34'],
  },
  // Side B, tek: every kick shakes the whole river, under strobe light.
  scossa: {
    speed: 2.1, width: .26, crest: .46, silk: .3, chop: .8, surge: 0, rings: 1.25, meet: 0, sway: 1.1,
    colors: ['#141c26', '#16464a', '#138a5c', '#9ad62f', '#f6ffb0', '#ffd23f', '#ff4f7b'],
  },
  // Side B, psytrance: glowing streaks that run on and on, against each other.
  vortice: {
    speed: 2.7, width: .36, crest: .44, silk: .95, chop: .34, surge: .22, rings: .7, meet: .55, sway: 1.35,
    colors: ['#1c1046', '#4a1f96', '#8b35d6', '#22c3c9', '#e8ffd0', '#ff5fb0', '#ff8a2b'],
  },
  // Side B, rock: embers and sparks over dark water.
  scintille: {
    speed: 1.7, width: .31, crest: .43, silk: .5, chop: .55, surge: .3, rings: .85, meet: 0, sway: 1.2,
    colors: ['#241019', '#5c1322', '#a81f27', '#e8452b', '#ffe9b8', '#ffb52e', '#ff6a2a'],
  },
};

/** Water at rest, and the pool it belongs to. */
function makeVertex(x: number, y: number, mobility: number, phase: number): Vertex {
  const v: Vertex = { x, y, mobility, phase, eddy: -1, eddyPull: 0, dx: 0, dy: 0, light: 0, loose: 1 };
  if (mobility) EDDIES.forEach(([angle, radius, reach], i) => {
    const dx = x - radius * Math.cos(angle * TAU), dy = y - radius * Math.sin(angle * TAU);
    const pull = 1 - (dx * dx + dy * dy) / (reach * reach);
    if (pull > 0) Object.assign(v, { eddy: i, eddyPull: pull * pull });
  });
  return v;
}

const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;

/** Move every edge of a piece inwards by half a grout line. Returns the shift of each corner. */
function trim(corners: { x: number; y: number }[]): [number, number][] {
  const n = corners.length;
  const cx = mean(corners.map(p => p.x)), cy = mean(corners.map(p => p.y));
  const normals = corners.map((p, i) => {
    const q = corners[(i + 1) % n];
    const size = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = (p.y - q.y) / size, ny = (q.x - p.x) / size;
    const side = Math.sign((cx - p.x) * nx + (cy - p.y) * ny) || 1;
    return { x: nx * side, y: ny * side, gap: Math.abs((cx - p.x) * nx + (cy - p.y) * ny) };
  });
  const grout = Math.min(.82, Math.min(...normals.map(e => e.gap)) * .45);
  return corners.map((p, i) => {
    const a = normals[(i + n - 1) % n], b = normals[i];
    const k = grout / Math.max(.18, 1 + a.x * b.x + a.y * b.y);
    let dx = (a.x + b.x) * k, dy = (a.y + b.y) * k;
    const most = Math.hypot(cx - p.x, cy - p.y) * .6 / (Math.hypot(dx, dy) || 1);
    if (most < 1) { dx *= most; dy *= most; }
    return [dx, dy];
  });
}

/** Lamplight left behind by a hand. */
const LAMP = [[255, 251, 226], [255, 205, 84]];
const LAMP_RADIUS = 492;
const GOLD = ['#e19845', '#ffcd72', '#ffedb4', '#dc7738', '#f4a432'];

const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
/** Position between the two banks, from 0 beside the record to 1. */
const lane = (radius: number) => clamp((radius - RIM) / (BANK - RIM));
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (turn: number) => turn - Math.round(turn);
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** Bend straight courses into circles around the middle of a picture, less and less towards its border. */
function lay(turn: number, radius: number) {
  const { feeling, along, across } = findSpot(radius * Math.cos(turn * TAU), radius * Math.sin(turn * TAU));
  const size = Math.max(Math.abs(along), Math.abs(across)) / (MIDDLE - INNER);
  if (PICTURES[feeling].round && size > 0 && size < 1) {
    const pull = 1 + (size * (MIDDLE - INNER) / Math.hypot(along, across) - 1) * (1 - size ** 4);
    turn = FEELINGS[feeling].turn + along * pull / MIDDLE / TAU;
    radius = MIDDLE + across * pull;
  }
  return { x: radius * Math.cos(turn * TAU), y: radius * Math.sin(turn * TAU) };
}

/** Which picture a place on the ring belongs to, and where it lies in there. */
function findSpot(x: number, y: number): Spot {
  const from = FEELINGS.map(({ turn }) => wrap(Math.atan2(y, x) / TAU - turn));
  const feeling = from.reduce((best, away, i) => Math.abs(away) < Math.abs(from[best]) ? i : best, 0);
  const middle = FEELINGS[feeling].turn * TAU;
  const dx = x - MIDDLE * Math.cos(middle), dy = y - MIDDLE * Math.sin(middle);
  return {
    feeling, x: dx, y: dy, along: from[feeling] * TAU * MIDDLE, across: Math.hypot(x, y) - MIDDLE,
    distance: Math.hypot(dx, dy), angle: Math.atan2(dy, dx),
    edge: from[feeling] > .5 / FEELINGS.length - .8 / COLUMNS,
  };
}

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeRamp(colors: string[]): Float32Array {
  const stops = colors.map(rgb);
  const ramp = new Float32Array(SHADES * 3);
  for (let i = 0; i < SHADES; i++) {
    const at = i / (SHADES - 1) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(at));
    for (let c = 0; c < 3; c++) ramp[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * (at - k);
  }
  return ramp;
}
const EDGE = GOLD.map(rgb);
const RAMPS = Object.fromEntries(Object.entries(MOODS).map(([id, m]) => [id, makeRamp(m.colors)]));
const FELT = FEELINGS.map(f => makeRamp(f.colors));

// Value noise that closes seamlessly after `period` cells around the ring.
const LATTICE = Float32Array.from({ length: 4096 }, makeRandom(4127));
function noise(turn: number, across: number, period: number): number {
  const u = (turn - Math.floor(turn)) * period;
  const i = Math.floor(u) % period, j = Math.floor(across);
  const s = smooth(u - Math.floor(u)), t = smooth(across - j);
  const next = i + 1 === period ? 0 : i + 1;
  const row = j * 97 + period * 13;
  const a = LATTICE[(i + row) & 4095], b = LATTICE[(next + row) & 4095];
  const c = LATTICE[(i + row + 97) & 4095], d = LATTICE[(next + row + 97) & 4095];
  return a + (b - a) * s + (c - a + (a - b - c + d) * s) * t;
}

interface Vertex {
  /** Resting place, shared by every piece that touches it. */
  x: number;
  y: number;
  mobility: number;
  phase: number;
  eddy: number;
  eddyPull: number;
  dx: number;
  dy: number;
  light: number;
  /** 0 while the piece lies in one of the pictures, 1 once it flows. */
  loose: number;
}

interface Tile {
  /** Place along and across the bed. The courses curl, so the current curls with them. */
  turn: number;
  across: number;
  radius: number;
  first: number;
  count: number;
  /** Differences between hand-cut pieces of the same glaze. */
  tint: number;
  tone: number;
  glint: number;
  gold?: number[];
}

interface Wave { x: number; y: number; beat: number; strength: number }
interface Drop { turn: number; across: number; beat: number; travelled: number; strength: number }
interface Ring { beat: number; strength: number }

export interface WaterFrame {
  size: number;
  /** Musical time. Always moves forward, so waves fade even while the record is pulled back. */
  beat: number;
  /** Turns made by the record, in either direction. The record drives the current. */
  spin: number;
  mood: ChoreographyId;
  breath: number;
  accent: number;
  pointer?: { x: number; y: number };
  /** From 0 while the music plays to 1 in the stillness after it, when the water only breathes. */
  rest: number;
  /** Nothing moves at all, so show every change at once. */
  still: boolean;
}

export class River {
  readonly tiles: Tile[] = [];
  /** Corner positions, and one colour per tile, ready for the painter. */
  readonly corners: Float32Array;
  readonly bevel: Float32Array;
  readonly colors: Uint8ClampedArray;

  private readonly vertices: Vertex[] = [];
  private readonly owner: Uint16Array;
  private readonly rest: Float32Array;
  /** The same pieces laid in straight courses, for the pictures of the feelings. */
  private readonly laid: Float32Array;
  private readonly spots: Spot[];
  private scene: 'pictures' | 'loosening' | 'river' = 'river';
  /** The picture under the visitor's hand, and how much every picture stands out. */
  private chosen = -1;
  private readonly presence = FEELINGS.map(() => .7);
  private freed = { x: 0, y: 0, beat: 0 };
  /** First piece in each cell of the bed, and the light that notes shed on every piece. */
  private readonly cells: number[] = [];
  private readonly glow: Float32Array;
  private waves: Wave[] = [];
  private drops: Drop[] = [];
  private rings: Ring[] = [];
  /** One lamp for each place around the ring that a hand has touched. */
  private readonly lamps = Array.from({ length: PLACES }, () => ({ lit: false, glow: 0 }));
  /** Distance from every piece to the middle of the nearest lamp. */
  private readonly lampDistance: Float32Array;
  private flash?: number;
  private feeling?: { index: number; beat: number };
  /** The river that breaks out of a picture has its colours from the first moment. */
  private sudden = false;
  private beat = 0;
  private spin?: number;
  private travelled = 0;
  private mood: Mood = { ...MOODS.apertura };
  private ramp = RAMPS.apertura.slice();
  private wake?: { x: number; y: number; dragX: number; dragY: number };

  constructor() {
    const random = makeRandom(127);
    // Lay out the grid of courses, then curl them around the pools.
    ROWS.forEach((radius, row) => {
      const border = row <= 1 || row >= ROWS.length - 2;
      // The gilded rims and the first course beside them hold still.
      const depth = border ? 0 : Math.sin(Math.PI * (radius - RIM) / (BANK - RIM));
      for (let col = 0; col < COLUMNS; col++) {
        const turn = (col + (row % 2 ? .26 : -.12) + (random() - .5) * .45) / COLUMNS;
        const r = radius + depth * meander(turn) + (border ? 0 : (random() - .5) * 4);
        const v = makeVertex(r * Math.cos(turn * TAU), r * Math.sin(turn * TAU), depth, turn * TAU * 4 + (r - 490) * .014);
        this.curl(v, v.eddy < 0 ? 0 : EDDIES[v.eddy][3]);
        v.x += v.dx;
        v.y += v.dy;
        this.vertices.push(v);
      }
    });

    const owner: number[] = [], rest: number[] = [], bevel: number[] = [], laid: number[] = [];
    const between = (a: number, b: number, t: number) => {
      if (t === 0 || t === 1) return t ? b : a;
      const v = this.vertices[a], w = this.vertices[b];
      const mix = (key: 'x' | 'y' | 'mobility') => v[key] + (w[key] - v[key]) * t;
      // Phases run around the ring and jump by whole circles at the seam.
      const step = (w.phase - v.phase) % TAU;
      const phase = v.phase + (step - TAU * Math.round(step / TAU)) * t;
      return this.vertices.push(makeVertex(mix('x'), mix('y'), mix('mobility'), phase)) - 1;
    };
    const length = (a: number, b: number) =>
      Math.hypot(this.vertices[a].x - this.vertices[b].x, this.vertices[a].y - this.vertices[b].y);

    for (let row = 0; row < ROWS.length - 1; row++) {
      const border = row === 0 || row === ROWS.length - 2;
      for (let col = 0; col < COLUMNS; col++) {
        const next = (col + 1) % COLUMNS;
        const a = row * COLUMNS + col, b = row * COLUMNS + next;
        const c = b + COLUMNS, d = a + COLUMNS;
        this.cells.push(this.tiles.length);
        // In a picture the pieces of one cell close up into a single straight block.
        const square = [[row, col], [row, col + 1], [row + 1, col + 1], [row + 1, col]].map(([j, i]) =>
          lay(i / COLUMNS, ROWS[j]));
        trim(square).forEach(([dx, dy], i) => { square[i].x += dx; square[i].y += dy; });
        type Corner = [vertex: number, along: number, over: number];
        const cut = (...points: Corner[]) => {
          const corners = points.map(([p]) => this.vertices[p]);
          const gilded = border || random() < .022;
          this.tiles.push({
            turn: (col + .5) / COLUMNS, across: lane((ROWS[row] + ROWS[row + 1]) / 2),
            radius: Math.hypot(mean(corners.map(v => v.x)), mean(corners.map(v => v.y))),
            first: owner.length, count: points.length,
            tint: (random() - .5) * .15, tone: (border ? .88 : .86) + .26 * random(), glint: random(),
            gold: gilded ? rgb(GOLD[Math.floor(random() * GOLD.length)]) : undefined,
          });
          // Trim the enamel once. The dark bed that stays visible forms the grout.
          trim(corners).forEach(([dx, dy], i) => {
            const [vertex, s, t] = points[i];
            owner.push(vertex);
            rest.push(dx, dy);
            const weights = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
            laid.push(weights.reduce((sum, w, k) => sum + w * square[k].x, 0),
              weights.reduce((sum, w, k) => sum + w * square[k].y, 0));
            // Light falls from the upper left across each slightly rounded piece.
            bevel.push(1 + .1 * (dx * .5 + dy * .86) / (Math.hypot(dx, dy) || 1));
          });
        };
        // Where a pool stretches the courses, use several short pieces instead of a long one.
        const long = Math.max(length(a, b), length(d, c)), tall = Math.max(length(a, d), length(b, c));
        const parts = Math.max(1, Math.round(Math.max(long, tall) / 19));
        for (let i = 0; i < parts; i++) {
          const s = i / parts, e = (i + 1) / parts;
          const [p, q, u, v]: Corner[] = long >= tall
            ? [[between(a, b, s), s, 0], [between(a, b, e), e, 0], [between(d, c, e), e, 1], [between(d, c, s), s, 1]]
            : [[between(a, d, s), 0, s], [between(b, c, s), 1, s], [between(b, c, e), 1, e], [between(a, d, e), 0, e]];
          if (random() < (border ? .46 : .1)) {
            cut(p, q, v);
            cut(q, u, v);
          } else {
            cut(p, q, u, v);
          }
        }
      }
    }
    this.cells.push(this.tiles.length);
    this.glow = new Float32Array(this.tiles.length);
    this.owner = Uint16Array.from(owner);
    this.rest = Float32Array.from(rest);
    this.laid = Float32Array.from(laid);
    this.spots = this.tiles.map(({ first, count }) => {
      const own = laid.slice(first * 2, (first + count) * 2);
      return findSpot(mean(own.filter((_, i) => i % 2 === 0)), mean(own.filter((_, i) => i % 2)));
    });
    this.lampDistance = Float32Array.from(this.tiles, ({ turn, first, count }) => {
      const angle = Math.round(turn * PLACES) / PLACES * TAU;
      const corners = owner.slice(first, first + count).map(v => this.vertices[v]);
      return Math.hypot(mean(corners.map(v => v.x)) - LAMP_RADIUS * Math.cos(angle),
        mean(corners.map(v => v.y)) - LAMP_RADIUS * Math.sin(angle));
    });
    this.bevel = Float32Array.from(bevel);
    this.corners = new Float32Array(owner.length * 2);
    this.colors = new Uint8ClampedArray(this.tiles.length * 3);
  }

  /** Turn a piece around the centre of its pool, most of all in the middle. */
  private curl(v: Vertex, twist: number) {
    v.dx = v.dy = 0;
    if (v.eddy < 0) return;
    const [angle, radius] = EDDIES[v.eddy];
    const x = v.x - radius * Math.cos(angle * TAU), y = v.y - radius * Math.sin(angle * TAU);
    const cos = Math.cos(twist * v.eddyPull), sin = Math.sin(twist * v.eddyPull);
    v.dx = x * (cos - 1) - y * sin;
    v.dy = x * sin + y * (cos - 1);
  }

  /** Let a note fall into the water. High notes land further out. The current carries it away. */
  drop(turn: number, across: number, strength: number) {
    this.drops.push({ turn, across, strength, beat: this.beat, travelled: this.travelled });
    if (this.drops.length > 40) this.drops.shift();
  }

  ring(strength: number) {
    this.rings.push({ strength, beat: this.beat });
  }

  splash(x: number, y: number, strength = 1.7) {
    this.waves.push({ x, y, strength, beat: this.beat });
    this.drop(Math.atan2(y, x) / TAU, lane(Math.hypot(x, y)), strength * .7);
  }

  /** Before the river flows, its pieces show one picture for each feeling. */
  depict() {
    this.scene = 'pictures';
    this.chosen = -1;
    this.lamps.forEach(lamp => {
      lamp.lit = false;
      lamp.glow = 0;
    });
    for (const v of this.vertices) v.loose = 0;
  }

  /** A hand is over one of the pictures, or over none. */
  lean(feeling: number) {
    this.chosen = feeling;
  }

  /** A touch sets the pieces free. They come loose in a wave that starts there. */
  loosen(x: number, y: number) {
    if (this.scene !== 'pictures') return;
    this.scene = 'loosening';
    this.freed = { x, y, beat: this.beat };
  }

  /** A light that stays where a hand has been. */
  lamp(place: number) {
    this.lamps[place].lit = true;
  }

  /** All eight places glow: every one sends out a wave, and the lights float away together. */
  close() {
    this.lamps.forEach((lamp, place) => {
      lamp.lit = false;
      const angle = place / PLACES * TAU;
      this.waves.push({ x: LAMP_RADIUS * Math.cos(angle), y: LAMP_RADIUS * Math.sin(angle), strength: .55, beat: this.beat });
      this.drop(place / PLACES, .5, 1.4);
    });
    this.ring(1.4);
    this.flash = this.beat;
  }

  feel(index: number) {
    this.feeling = { index, beat: this.beat };
    this.sudden = this.scene !== 'river';
  }

  update({ beat, spin, mood, breath, accent, pointer, rest, still }: WaterFrame) {
    const elapsed = Math.max(0, beat - this.beat);
    this.beat = beat;
    this.settle(mood, still || this.sudden ? 1 : 1 - Math.exp(-elapsed * 1.15), still);
    this.sudden = false;
    this.kindle(still ? 1 : 1 - Math.exp(-elapsed * 1.6));
    if (this.scene === 'loosening') this.release(still);
    if (this.scene !== 'river') this.attend(still ? 1 : 1 - Math.exp(-elapsed * 3.4), still);
    this.travelled += (spin - (this.spin ?? spin)) * this.mood.speed;
    this.spin = spin;
    this.waves = this.waves.filter(w => beat - w.beat < RIPPLE_BEATS);
    this.drops = this.drops.filter(d => beat - d.beat < DROP_BEATS);
    this.rings = this.rings.filter(r => beat - r.beat < 2.4);

    this.stir(pointer, elapsed);
    this.move(beat, breath, rest);
    this.shade(beat, breath, accent, rest);

    for (let i = 0; i < this.owner.length; i++) {
      const v = this.vertices[this.owner[i]];
      this.corners[i * 2] = v.x + v.dx + this.rest[i * 2];
      this.corners[i * 2 + 1] = v.y + v.dy + this.rest[i * 2 + 1];
    }
    if (this.scene !== 'river') this.hold();
  }

  /** The pictures call out one after the other, until a hand is over one of them. */
  private attend(amount: number, still: boolean) {
    FEELINGS.forEach(({ turn }, i) => {
      let goal = this.chosen === i ? 1 : .12;
      if (this.chosen < 0) {
        const wait = this.beat / 14 - turn;
        goal = still ? .75 : .5 + .5 * smooth(clamp(1 - Math.abs(wait - Math.round(wait)) * 6));
      }
      this.presence[i] += (goal - this.presence[i]) * amount;
    });
  }

  /** Keep every piece in its picture, as far as it has not come loose yet. */
  private hold() {
    const { corners, laid } = this;
    this.tiles.forEach(({ first, count, across }, index) => {
      const { feeling, x, y, distance } = this.spots[index];
      // The picture under the hand ripples as if it could not wait to flow.
      const push = Math.sin(Math.PI * across) * 5 * this.presence[feeling] ** 2
        * Math.sin(distance / 19 - this.beat * 2.4) / Math.max(distance, 20);
      for (let i = first; i < first + count; i++) {
        const stuck = 1 - this.vertices[this.owner[i]].loose;
        if (!stuck) continue;
        corners[i * 2] += (laid[i * 2] + x * push - corners[i * 2]) * stuck;
        corners[i * 2 + 1] += (laid[i * 2 + 1] + y * push - corners[i * 2 + 1]) * stuck;
      }
    });
  }

  private release(still: boolean) {
    const { x, y, beat } = this.freed;
    const front = (this.beat - beat) * 400;
    let stuck = false;
    for (const v of this.vertices) {
      v.loose = still ? 1 : smooth(clamp((front - Math.hypot(v.x - x, v.y - y)) / 250));
      if (v.loose < 1) stuck = true;
    }
    if (!stuck) this.scene = 'river';
  }

  /** Lit places glow. As soon as there is one, the others start to shimmer and invite a hand. */
  private kindle(amount: number) {
    const invite = this.lamps.some(lamp => lamp.lit);
    this.lamps.forEach((lamp, i) => {
      const goal = lamp.lit ? .86 + .14 * Math.sin(this.beat * TAU / 4 + i)
        : invite ? .13 + .09 * Math.sin(this.beat * TAU / 3 + i * TAU / 3) : 0;
      lamp.glow += (goal - lamp.glow) * amount;
    });
  }

  private settle(id: ChoreographyId, amount: number, still: boolean) {
    const target = MOODS[id], ramp = RAMPS[id];
    // A feeling fills the water quickly, stays for a while and then drifts off.
    let felt = 0;
    if (this.feeling) {
      felt = still ? 1 : feltAfter(this.beat - this.feeling.beat);
      if (!felt) this.feeling = undefined;
    }
    const feeling = this.feeling && FEELINGS[this.feeling.index];
    const tones = this.feeling ? FELT[this.feeling.index] : ramp;
    for (const k of Object.keys(this.mood) as (keyof Mood)[]) {
      const goal = target[k] + ((feeling?.water[k] ?? target[k]) - target[k]) * felt;
      this.mood[k] += (goal - this.mood[k]) * amount;
    }
    for (let i = 0; i < ramp.length; i++) {
      const goal = ramp[i] + (tones[i] - ramp[i]) * felt;
      this.ramp[i] += (goal - this.ramp[i]) * amount;
    }
  }

  /** A hand resting on the water pulls the nearest pieces along with it. */
  private stir(pointer: WaterFrame['pointer'], elapsed: number) {
    if (!pointer) {
      this.wake = undefined;
      return;
    }
    const last = this.wake ?? { ...pointer, dragX: 0, dragY: 0 };
    const drag = Math.exp(-4.4 * elapsed);
    this.wake = {
      ...pointer, dragX: last.dragX * drag + pointer.x - last.x, dragY: last.dragY * drag + pointer.y - last.y,
    };
  }

  private ringRadius(age: number) {
    return this.mood.rings < 0 ? OUTER + 10 - age * 92 : INNER - 12 + age * 128;
  }

  private move(beat: number, breath: number, rest: number) {
    const { sway } = this.mood;
    // In the stillness the whole ring widens and narrows like a chest.
    const chest = rest * (breath - .5) * 13 / 490;
    const tide = beat * TAU / 6;
    const drift = this.travelled * TAU;
    for (const v of this.vertices) {
      v.light = 0;
      if (!v.mobility) continue;
      // The pools roll as the current passes them, and unwind when it is pulled back.
      this.curl(v, .34 * Math.sin(drift * 2 + v.eddy * 1.9) + .1 * breath);
      const flow = Math.sin(v.phase - tide * .5 - drift * 4);
      const swell = Math.cos(2 * v.phase + tide * .71);
      const along = (flow * 9 + swell * 3) * sway / 490;
      const across = (swell * 5 - flow * 3) * sway / 490 + chest;
      v.dx += (v.x * across - v.y * along) * v.mobility;
      v.dy += (v.y * across + v.x * along) * v.mobility;
      v.light = .2 * flow + .12 * swell;
    }
    if (this.wake) {
      const { x, y, dragX, dragY } = this.wake;
      const force = .36 / Math.sqrt(1 + (dragX ** 2 + dragY ** 2) / 1444);
      for (const v of this.vertices) {
        const dx = v.x - x, dy = v.y - y;
        const weight = 1 - (dx * dx + dy * dy) / (94 * 94);
        if (weight <= 0) continue;
        const pull = weight * weight * v.mobility * force;
        v.dx += dragX * pull;
        v.dy += dragY * pull;
        v.light += (dragX * dx + dragY * dy) * pull / 640 + weight * .1;
      }
    }
    for (const wave of this.waves) {
      const age = beat - wave.beat;
      const radius = age * 160;
      const amplitude = wave.strength * (1 - age / RIPPLE_BEATS) ** 1.4 * smooth(clamp(age / .24));
      const limit = radius + 64;
      for (const v of this.vertices) {
        const x = v.x - wave.x, y = v.y - wave.y;
        if (Math.abs(x) > limit || Math.abs(y) > limit) continue;
        const distance = Math.sqrt(x * x + y * y);
        const phase = (distance - radius) / 64;
        if (phase > 1 || phase < -2) continue;
        const envelope = amplitude * (1 - (phase / (phase < 0 ? 2 : 1)) ** 2) ** 2;
        const shift = 8 * Math.sin(phase * Math.PI) * envelope * v.mobility / Math.max(distance, 1);
        v.dx += x * shift;
        v.dy += y * shift;
        v.light += Math.cos(phase * Math.PI) * envelope;
      }
    }
    // The bass drum lifts the water in a ring around the whole record.
    for (const ring of this.rings) {
      const age = beat - ring.beat;
      const radius = this.ringRadius(age);
      const lift = 7 * this.mood.rings * ring.strength * (1 - age / 2.4) / 490;
      for (const v of this.vertices) {
        const near = 1 - ((Math.sqrt(v.x * v.x + v.y * v.y) - radius) / 46) ** 2;
        if (near <= 0) continue;
        v.dx += v.x * lift * near * v.mobility;
        v.dy += v.y * lift * near * v.mobility;
      }
    }
  }

  /** Light the pieces around a note, wherever the current has carried it by now. */
  private light(drop: Drop, beat: number) {
    const age = beat - drop.beat;
    const centre = drop.turn + (this.travelled - drop.travelled) * 1.12;
    // The light stretches out along the way.
    const long = .013 + .0075 * age, wide = .15 + .02 * age;
    const strength = drop.strength * smooth(clamp(age / .3)) * (1 - age / DROP_BEATS) ** 1.6;
    const reach = Math.ceil(2.4 * long * COLUMNS);
    const middle = Math.floor((centre - Math.floor(centre)) * COLUMNS);
    for (let row = 1; row < ROWS.length - 2; row++) {
      for (let step = -reach; step <= reach; step++) {
        const cell = row * COLUMNS + (middle + step + COLUMNS) % COLUMNS;
        for (let i = this.cells[cell]; i < this.cells[cell + 1]; i++) {
          const along = wrap(this.tiles[i].turn - centre) / long;
          const side = (this.tiles[i].across - drop.across) / wide;
          this.glow[i] += strength * Math.exp(-along * along - side * side);
        }
      }
    }
  }

  private shade(beat: number, breath: number, accent: number, rest: number) {
    const { mood, ramp, travelled, colors } = this;
    const chest = rest * (breath - .5);
    const flash = this.flash === undefined ? 0 : Math.min(1, 1.3 * Math.exp(-(beat - this.flash) * .55)) * clamp((beat - this.flash) / .4);
    if (this.flash !== undefined && beat - this.flash > 9) this.flash = undefined;
    const width = mood.width * (1 + .3 * breath);
    const rings = this.rings.map(r => {
      const age = beat - r.beat;
      return { radius: this.ringRadius(age), light: Math.abs(mood.rings) * r.strength * (1 - age / 2.4) ** 1.3 };
    });
    this.glow.fill(0);
    for (const drop of this.drops) this.light(drop, beat);
    this.tiles.forEach((tile, index) => {
      const { turn, across } = tile;
      let light = 0;
      for (let i = 0; i < tile.count; i++) light += this.vertices[this.owner[tile.first + i]].light;
      light /= tile.count;

      const glow = this.glow[index];
      let circle = 0;
      for (const ring of rings) {
        const near = (tile.radius - ring.radius) / 23;
        if (near < 3 && near > -3) circle += ring.light * Math.exp(-near * near);
      }

      let r: number, g: number, b: number;
      if (tile.gold) {
        [r, g, b] = tile.gold;
        light = light * .6 + circle * .4 + glow * .3 - .06;
      } else {
        const body = Math.exp(-(((across - .5) / width) ** 2));
        const silk = noise(turn - travelled, across * 2.6 + 1, 13) - .5;
        const streak = noise(turn - travelled * 1.35, across * 6 + 9, 34) - .5;
        const chop = noise(turn - travelled * 1.8, across * 12 + 23, 88) - .5;
        let height = .1 + mood.crest * body + mood.silk * silk * (.5 + .7 * body)
          + .34 * streak + mood.chop * chop + tile.tint;
        if (mood.surge) {
          const front = Math.cos(TAU * (across * .75 - Math.sign(mood.surge) * beat / 8 + .08 * silk));
          height += Math.abs(mood.surge) * (front > 0 ? front * front * front : front * .18);
        }
        if (mood.meet > .01) {
          // Two lights go downstream near the record and two come back along the far bank.
          const back = noise(turn + travelled, across * 2.6 + 17, 13) - .5;
          const inner = Math.exp(-(((across - .29) / .2) ** 2)), outer = Math.exp(-(((across - .71) / .2) ** 2));
          const down = Math.exp(7 * (Math.cos(TAU * 2 * (turn - travelled)) - 1));
          const up = Math.exp(7 * (Math.cos(TAU * 2 * (turn + travelled + .13)) - 1));
          height += mood.meet * (.5 * down * inner + .5 * up * outer + .72 * down * up
            + .5 * back * outer + .16 * (inner + outer) - .1);
        }
        height = clamp(height * (1 - .16 * rest) + chest * (.12 + .3 * body) + glow * .62 + circle * .3 + light * .1);
        // The closing circle turns the whole river to its own gold.
        height += (.66 + .16 * body - height) * flash;
        const at = Math.min(SHADES - 2, Math.floor(height * (SHADES - 1)));
        const mix = height * (SHADES - 1) - at;
        r = ramp[at * 3] + (ramp[at * 3 + 3] - ramp[at * 3]) * mix;
        g = ramp[at * 3 + 1] + (ramp[at * 3 + 4] - ramp[at * 3 + 1]) * mix;
        b = ramp[at * 3 + 2] + (ramp[at * 3 + 5] - ramp[at * 3 + 2]) * mix;
        light += circle * .22 + glow * .18;
      }
      if (light < 0) light *= 1 - flash;
      const distance = this.lampDistance[index];
      if (distance < 76) {
        // A pale flame in a golden rim, set into a darker hollow so that it stands out on bright water.
        const { glow: lamp } = this.lamps[Math.round(turn * PLACES) % PLACES];
        const [heart, rim] = LAMP;
        const inside = lamp * smooth(clamp((48 - distance) / 12)), warm = smooth(clamp((distance - 14) / 20));
        const hollow = 1 - .5 * Math.min(1, lamp * 1.2) * smooth(clamp((76 - distance) / 20));
        r = r * hollow + (heart[0] + (rim[0] - heart[0]) * warm - r * hollow) * inside;
        g = g * hollow + (heart[1] + (rim[1] - heart[1]) * warm - g * hollow) * inside;
        b = b * hollow + (heart[2] + (rim[2] - heart[2]) * warm - b * hollow) * inside;
        light += (.24 - light) * inside;
      }
      // A few pieces catch the sun as the surface tilts. More of them on an accent.
      const tilt = Math.sin(TAU * (tile.glint + beat * .09 + travelled * 3));
      const gleam = Math.max(0, light) ** 2 * 60 + (tilt > .9 ? (tilt - .9) * 10 : 0) ** 2 * (16 + 86 * accent);
      const level = tile.tone * (1 + .42 * Math.max(-1, light)) * (1 - .1 * rest + .16 * chest);
      colors[index * 3] = r * level + gleam;
      colors[index * 3 + 1] = g * level + gleam;
      colors[index * 3 + 2] = b * level + gleam * .8;
      if (this.scene !== 'river') this.paint(tile, index);
    });
  }

  /** The piece's part in its picture, and a bright edge as it comes loose. */
  private paint(tile: Tile, index: number) {
    if (tile.across === 0 || tile.across === 1) return;
    let loose = 0;
    for (let i = 0; i < tile.count; i++) loose += this.vertices[this.owner[tile.first + i]].loose;
    loose /= tile.count;
    if (loose === 1) return;
    const spot = this.spots[index], presence = this.presence[spot.feeling];
    const ramp = FELT[spot.feeling], { colors } = this;
    const at = Math.round(clamp(PICTURES[spot.feeling].shade(spot, this.beat) + tile.tint * .4) * (SHADES - 1)) * 3;
    const level = tile.tone * (.72 + .38 * presence);
    const line = EDGE[Math.floor(tile.glint * EDGE.length)];
    const shine = 1 + 2.6 * loose * (1 - loose);
    for (let c = 0; c < 3; c++) {
      const shade = spot.edge ? line[c] * tile.tone : ramp[at + c] * level;
      colors[index * 3 + c] = (shade + (colors[index * 3 + c] - shade) * loose) * shine;
    }
  }
}
