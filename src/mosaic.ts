/** All coordinates share the turntable SVG's 1200-unit viewBox. */
const TAU = 2 * Math.PI;
const INNER = 395;
const OUTER = 588;
const ROWS = [INNER, 406, 422, 441, 457, 472, 485, 497, 510, 526, 544, 560, 574, OUTER];
const COLUMNS = 176;
const RIPPLE_BEATS = 1.8;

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
}

interface Tile {
  points: Vertex[];
  shades: string[];
}

interface Ripple extends Point {
  beat: number;
  strength: number;
}

interface Contact extends Point {
  beat: number;
  glow: number;
}

function shades(hex: string, value: number): string[] {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) * value);
  // A turquoise reflection on the crest, followed by a much darker trough.
  return Array.from({ length: 33 }, (_, i) => {
    const h = (i - 16) / 16;
    const c = rgb.map((v, j) => Math.round(v * (1 + h * 0.48) + Math.max(0, h) ** 2 * [92, 163, 152][j]));
    return `rgb(${c.join(',')})`;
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
      return { x: r * Math.cos(angle), y: r * Math.sin(angle), dx: 0, dy: 0, light: 0, mobility: depth };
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
        tiles.push({ points, shades: palette });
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

export class MosaicRing {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly vertices: Vertex[];
  private readonly tiles: Tile[];
  private readonly ripples: Ripple[] = [];
  private readonly lastTouch: Contact[] = [];
  private beat = 0;

  constructor(canvas: HTMLCanvasElement, pairCount: number) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to paint the mosaic');
    this.ctx = ctx;
    const mesh = makeRing(pairCount);
    this.vertices = mesh.vertices;
    this.tiles = mesh.tiles;
    const resize = () => {
      const size = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio));
      if (canvas.width === size && canvas.height === size) return;
      canvas.width = canvas.height = size;
      this.ctx.setTransform(size / 1200, 0, 0, size / 1200, size / 2, size / 2);
      this.paint();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
  }

  // A sweep leaves a wave at the actual finger position. A melodic accent makes a larger splash.
  stir(hand: number, x: number, y: number, beat: number, glow: number): void {
    const prev = this.lastTouch[hand];
    const travel = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
    const accent = prev && glow > prev.glow + 0.25;
    if (!prev || accent || (beat - prev.beat > 0.45 && travel > 38)) {
      if (prev) this.ripples.push({ x, y, beat, strength: accent ? 1.15 : Math.min(0.65, travel / 110) });
      this.lastTouch[hand] = { x, y, beat, glow };
    } else {
      prev.glow = glow;
    }
  }

  splash(x: number, y: number): void {
    this.ripples.push({ x, y, beat: this.beat, strength: 1.7 });
  }

  update(beat: number): void {
    this.beat = beat;
    while (this.ripples.length && beat - this.ripples[0].beat > RIPPLE_BEATS) this.ripples.shift();
    for (const v of this.vertices) {
      v.dx = v.dy = v.light = 0;
    }
    // Add each expanding crest and its trailing trough to the shared mesh.
    // Motion tapers to zero at both edges so the inlaid borders stay circular.
    for (const ripple of this.ripples) {
      const age = beat - ripple.beat;
      const radius = age * 195;
      const amplitude = ripple.strength * (1 - age / RIPPLE_BEATS) * Math.min(1, age * 9);
      const limit = radius + 50;
      for (const v of this.vertices) {
        const x = v.x - ripple.x, y = v.y - ripple.y;
        if (Math.abs(x) > limit || Math.abs(y) > limit) continue;
        const distance = Math.sqrt(x * x + y * y);
        const phase = (distance - radius) / 50;
        if (phase > 1 || phase < -2) continue;
        const envelope = amplitude * (1 - (phase / (phase < 0 ? 2 : 1)) ** 2) ** 2;
        const shift = 7 * Math.sin(phase * Math.PI) * envelope * v.mobility / Math.max(distance, 1);
        v.dx += x * shift;
        v.dy += y * shift;
        v.light += Math.cos(phase * Math.PI) * envelope;
      }
    }
    this.paint();
  }

  private paint(): void {
    const ctx = this.ctx;
    ctx.clearRect(-600, -600, 1200, 1200);
    ctx.strokeStyle = '#142333';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.65;
    for (const tile of this.tiles) {
      ctx.beginPath();
      let light = 0;
      for (const v of tile.points) {
        ctx.lineTo(v.x + v.dx, v.y + v.dy);
        light += v.light;
      }
      ctx.closePath();
      const shade = Math.round(16 + 16 * light / tile.points.length);
      ctx.fillStyle = tile.shades[Math.max(0, Math.min(32, shade))];
      ctx.fill();
      ctx.stroke();
    }
  }
}
