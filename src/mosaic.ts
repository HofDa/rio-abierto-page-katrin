/** All coordinates share the turntable SVG's 1200-unit viewBox. */
const TAU = 2 * Math.PI;
const INNER = 395;
const OUTER = 588;
const ROWS = [INNER, 406, 422, 441, 457, 472, 485, 497, 510, 526, 544, 560, 574, OUTER];
const COLUMNS = 176;
const RIPPLE_BEATS = 2.25;

// The narrow, pale course winds through progressively deeper water on either side.
const GLAZES = [
  ['#e19845', '#ffcd72', '#ffedb4', '#b95032'],
  ['#214257', '#193344', '#225361', '#132d41'],
  ['#215665', '#196575', '#185161', '#1d495e'],
  ['#128281', '#197577', '#216775', '#2a9386'],
  ['#26a99a', '#25988d', '#36b59f', '#218b88'],
  ['#5fc9ae', '#48bfa8', '#95d5bb', '#52c6b8'],
  ['#ffda88', '#fff0bd', '#ffbe50', '#fff1c8'],
  ['#218889', '#157b84', '#219b95', '#158989'],
  ['#18616f', '#185369', '#156272', '#157777'],
  ['#1a3f59', '#154955', '#18546a', '#143e56'],
  ['#183644', '#172943', '#1f4257', '#123955'],
  ['#0f6170', '#19616a', '#155466', '#167779'],
  ['#dc7738', '#f4a432', '#ffca69', '#ffea99'],
];

interface Point {
  x: number;
  y: number;
}

interface Vertex extends Point {
  // Adjacent pieces share their displaced edges, including at the wraparound seam.
  dx: number;
  dy: number;
  light: number;
  mobility: number;
  phase: number;
}

interface Tile {
  corners: (Point & { vertex: Vertex })[];
  shades: string[];
}

interface Ripple extends Point {
  beat: number;
  strength: number;
}

interface Contact extends Point {
  beat: number;
  glow: number;
  dragX: number;
  dragY: number;
  travel: number;
}

function shades(hex: string, value: number): string[] {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) * value);
  // Let the light slide from peacock blue to sea glass. Keep the gold inlay warm.
  const gleam = rgb[0] > rgb[1] ? [99, 67, 29] : [94, 148, 129];
  return Array.from({ length: 65 }, (_, i) => {
    const h = (i - 32) / 32;
    const c = rgb.map((v, j) => Math.min(255, Math.round(v * (1 + h * 0.42) + Math.max(0, h) ** 2 * gleam[j])));
    return '#' + c.map(n => n.toString(16).padStart(2, '0')).join('');
  });
}

function makeRing(pairCount: number): { vertices: Vertex[]; tiles: Tile[] } {
  // Seed the cuts once so that the same pieces survive rotation, resizing and pausing.
  let seed = 127;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rows = ROWS.map((radius, row) => {
    const border = row <= 1 || row >= ROWS.length - 2;
    const depth = Math.sin(Math.PI * (radius - INNER) / (OUTER - INNER));
    return Array.from({ length: COLUMNS }, (_, col): Vertex => {
      const offset = (row % 2 ? 0.26 : -0.12) + (random() - 0.5) * 0.45;
      let angle = (col + offset) * TAU / COLUMNS;
      let r = radius;
      if (!border) {
        // Lay the courses along an S-curve and curl the crest in each gap between pairs.
        const phase = angle * pairCount;
        r += depth * (28 * Math.sin(phase) - 7 * Math.sin(2 * phase)) + (random() - 0.5) * 5;
        const x = (phase % TAU - Math.PI) * 490 / pairCount;
        const y = r - 490;
        const twist = -2.35 * Math.max(0, 1 - (x * x + y * y) / (83 * 83)) ** 2;
        angle += (x * (Math.cos(twist) - 1) - y * Math.sin(twist)) / 490;
        r = 490 + x * Math.sin(twist) + y * Math.cos(twist);
      }
      return {
        x: r * Math.cos(angle), y: r * Math.sin(angle),
        dx: 0, dy: 0, light: 0, mobility: depth, phase: angle * 4 + (r - 490) * 0.014,
      };
    });
  });
  // Share the precomputed light levels between pieces of the same glaze and tone.
  const palettes = new Map<string, string[]>();
  const tiles: Tile[] = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let col = 0; col < COLUMNS; col++) {
      const next = (col + 1) % COLUMNS;
      const a = rows[row][col], b = rows[row][next];
      const c = rows[row + 1][next], d = rows[row + 1][col];
      const border = row === 0 || row === rows.length - 2;
      const gap = Math.sin((col + 0.5) * Math.PI * pairCount / COLUMNS) ** 4;
      const tone = Math.round(12 * (border ? 1 : 0.57 + 0.45 * gap) * (0.89 + 0.2 * random()));
      let glaze = GLAZES[row];
      if (row === 6 && gap < 0.25) glaze = GLAZES[5];
      if (!border && random() < 0.026) glaze = ['#ffaf41', '#ea5d3b', '#ffdf95'];
      const cut = (...points: Vertex[]) => {
        const color = glaze[Math.floor(random() * glaze.length)];
        const key = color + tone;
        let palette = palettes.get(key);
        if (!palette) {
          palette = shades(color, tone / 12);
          palettes.set(key, palette);
        }
        // Inset the enamel once. The exposed dark bed forms the grout without
        // painting a separate stroke around every moving piece on every frame.
        const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
        const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
        const corners = points.map(vertex => {
          const dx = cx - vertex.x, dy = cy - vertex.y;
          const inset = Math.min(0.24, 1.24 / Math.hypot(dx, dy));
          return { x: vertex.x + dx * inset, y: vertex.y + dy * inset, vertex };
        });
        tiles.push({ corners, shades: palette });
      };
      if (random() < (border ? 0.46 : 0.12)) {
        cut(a, b, d);
        cut(b, c, d);
      } else {
        cut(a, b, c, d);
      }
    }
  }
  return { vertices: rows.flat(), tiles };
}

type PaintContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface WaterFrame {
  size: number;
  beat: number;
  tips: { x: number; y: number; glow: number }[];
}

export class MosaicRing {
  private readonly vertices: Vertex[];
  private readonly tiles: Tile[];
  private readonly ripples: Ripple[] = [];
  private readonly lastTouch: Contact[] = [];
  private beat = 0;

  constructor(pairCount: number) {
    const mesh = makeRing(pairCount);
    this.vertices = mesh.vertices;
    this.tiles = mesh.tiles;
  }

  render(ctx: PaintContext, { size, beat, tips }: WaterFrame): void {
    if (ctx.canvas.width !== size || ctx.canvas.height !== size) {
      ctx.canvas.width = ctx.canvas.height = size;
    }
    ctx.setTransform(size / 1200, 0, 0, size / 1200, size / 2, size / 2);
    tips.forEach((tip, index) => this.stir(index, tip.x, tip.y, beat, tip.glow));
    this.update(beat);
    this.paint(ctx);
  }

  // Keep the small local wake attached to a moving fingertip. Larger waves
  // detach at a musical accent or after the hand has travelled a full stroke.
  stir(hand: number, x: number, y: number, beat: number, glow: number): void {
    const p = this.lastTouch[hand];
    if (!p) {
      this.lastTouch[hand] = { x, y, beat, glow, dragX: 0, dragY: 0, travel: 0 };
      return;
    }
    const dx = x - p.x, dy = y - p.y;
    const drag = Math.exp(-5.4 * (beat - this.beat));
    p.dragX = p.dragX * drag + dx;
    p.dragY = p.dragY * drag + dy;
    p.travel += Math.hypot(dx, dy);
    const accent = glow > 0.28 && p.glow <= 0.28;
    if (accent || (beat - p.beat > 0.6 && p.travel > 64)) {
      this.ripples.push({ x, y, beat, strength: accent ? 1.06 : Math.min(0.59, p.travel / 155) });
      p.travel = 0;
      p.beat = beat;
    }
    p.x = x;
    p.y = y;
    p.glow = glow;
  }

  splash(x: number, y: number): void {
    this.ripples.push({ x, y, beat: this.beat, strength: 1.7 });
  }

  update(beat: number): void {
    this.beat = beat;
    while (this.ripples.length && beat - this.ripples[0].beat > RIPPLE_BEATS) this.ripples.shift();
    // Two crossing currents roll the spirals around their centers. The edge
    // courses have zero mobility so both circular rims stay perfectly still.
    const tide = beat * TAU / 6;
    for (const v of this.vertices) {
      const flow = Math.sin(v.phase - tide);
      const swell = Math.cos(2 * v.phase + tide * 0.71);
      const along = (flow * 12 + swell * 4) / 490;
      const across = (swell * 6 - flow * 3) / 490;
      v.dx = (v.x * across - v.y * along) * v.mobility;
      v.dy = (v.y * across + v.x * along) * v.mobility;
      v.light = 0.11 * flow + 0.085 * swell;
    }
    for (const p of this.lastTouch) {
      const force = 0.32 / Math.sqrt(1 + (p.dragX ** 2 + p.dragY ** 2) / 1444);
      for (const v of this.vertices) {
        const dx = v.x - p.x, dy = v.y - p.y;
        const weight = 1 - (dx * dx + dy * dy) / (94 * 94);
        if (weight <= 0) continue;
        const pull = weight * weight * v.mobility * force;
        v.dx += p.dragX * pull;
        v.dy += p.dragY * pull;
        v.light += (p.dragX * dx + p.dragY * dy) * pull / 880;
      }
    }
    for (const ripple of this.ripples) {
      const age = beat - ripple.beat;
      const radius = age * 160;
      const attack = Math.min(1, age / 0.24);
      const amplitude = ripple.strength * (1 - age / RIPPLE_BEATS) ** 1.4 * attack * attack * (3 - 2 * attack);
      const limit = radius + 64;
      for (const v of this.vertices) {
        const x = v.x - ripple.x, y = v.y - ripple.y;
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
  }

  paint(ctx: PaintContext): void {
    ctx.clearRect(-600, -600, 1200, 1200);
    for (const { corners, shades } of this.tiles) {
      ctx.beginPath();
      let light = 0;
      for (const { x, y, vertex } of corners) {
        ctx.lineTo(x + vertex.dx, y + vertex.dy);
        light += vertex.light;
      }
      const shade = Math.round(32 + 32 * light / corners.length);
      ctx.fillStyle = shades[Math.max(0, Math.min(64, shade))];
      ctx.fill();
    }
  }
}
