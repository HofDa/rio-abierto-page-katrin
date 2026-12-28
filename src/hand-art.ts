import type { HandMotion } from './dance';

interface MosaicPalette {
  grout: string;
  groutRim: string;
  primary: string;
  secondary: string;
  highlight: string;
  jewel: string;
}

// Eight rich artisan Catalan / Mediterranean warm mosaic palettes (one signature palette per hand pair)
const MOSAIC_PALETTES: readonly MosaicPalette[] = [
  // 0: Vermilion Coral + Apricot + Cream Gold + Turquoise Jewel
  { grout: '#2C1018', groutRim: '#FFE0B8', primary: '#FF5E3A', secondary: '#FFA24C', highlight: '#FFE599', jewel: '#22B59B' },
  // 1: Marigold Saffron + Burnt Orange + Sun Cream + Hibiscus Jewel
  { grout: '#2D1214', groutRim: '#FFEBC0', primary: '#FFBA2E', secondary: '#F26F29', highlight: '#FFF1C2', jewel: '#EB4274' },
  // 2: Hibiscus Rose + Coral Peach + Blush Gold + Saffron Jewel
  { grout: '#2B0F1A', groutRim: '#FFD9C8', primary: '#F24D7A', secondary: '#FF8E66', highlight: '#FFE0BD', jewel: '#FFCA3A' },
  // 3: Deep Tangerine + Terracotta + Honey Gold + Mediterranean Teal
  { grout: '#2E1114', groutRim: '#FFE2B8', primary: '#FF7D2E', secondary: '#D94938', highlight: '#FFD36B', jewel: '#21A68C' },
  // 4: Sunlit Saffron + Coral Vermilion + Warm Ivory + Magenta Jewel
  { grout: '#2C1116', groutRim: '#FFF0C6', primary: '#FFD23F', secondary: '#FF6B4A', highlight: '#FFF4CE', jewel: '#DE3B6E' },
  // 5: Fiesta Crimson + Mango Orange + Apricot Glow + Jade Jewel
  { grout: '#2C0F17', groutRim: '#FFE0BE', primary: '#E84843', secondary: '#FF9E36', highlight: '#FFE3A8', jewel: '#28B584' },
  // 6: Rich Amber + Rose Coral + Cream Gold + Cerulean-Teal Jewel
  { grout: '#2D1115', groutRim: '#FFEAC2', primary: '#F59820', secondary: '#F56278', highlight: '#FFEDB8', jewel: '#289BB5' },
  // 7: Warm Rosewood + Golden Peach + Pearl Gold + Emerald-Teal Jewel
  { grout: '#2C1017', groutRim: '#FFE2C6', primary: '#F0635B', secondary: '#FFB24A', highlight: '#FFE8C7', jewel: '#1FA683' },
];

type TileBucket = 'primary' | 'secondary' | 'highlight' | 'jewel';

// Carefully balanced color rhythm across the 3 phalanges (proximal, middle, fingertip) of all 5 fingers
const FINGER_TILE_COLORS: readonly [TileBucket, TileBucket, TileBucket][] = [
  ['secondary', 'primary', 'highlight'], // Pinky
  ['primary', 'highlight', 'jewel'],     // Ring
  ['secondary', 'jewel', 'highlight'],   // Middle (central jewel phalanx)
  ['primary', 'secondary', 'highlight'], // Index
  ['highlight', 'primary', 'secondary'], // Thumb
];

const RAD = Math.PI / 180;
const fingerSpecs = [
  // knuckle X, Y, length, base radius, direction with fingers together, extra spread
  [-19, -51, 51, 5.3, -5, -24],
  [-7, -57, 66, 5.9, -2, -9],
  [5.4, -59, 73, 6, 1, 3],
  [17.6, -55, 66, 5.8, 4, 17],
  [22, -24, 50, 7.3, 24, 42],
];
const jointLength = [0.46, 0.30, 0.24];
const jointAngle = [0.62, 1.24, 1.93];
const widths = [1, 0.91, 0.8, 0.7];

// The fixed pieces are cut just once. The joints below add the moving pieces in
// the same local coordinates before the whole palm turns at the wrist.
const palm = new Path2D('M0 19 L-15 12 C-14 -14 -29 -32 -24 -52 Q-5 -68 22 -57 L24 -41 Q38 -14 15 6 L14 13 Z');
const inlay = {
  primary: new Path2D('M-22 -48 L-9 -55 -4 -39 -21 -34 Z M9 -37 L22 -35 25 -17 12 -23 Z M-18 -14 L-9 -13 -2 -10 -13 -2 Z'),
  secondary: new Path2D('M9 -56 L21 -52 21 -37 11 -39 Z M-22 -32 L-12 -27 -11 -16 -18 -16 Z M6 -6 L13 1 11 11 6 13 Z'),
  highlight: new Path2D('M-7 -55 L7 -57 9 -40 -2 -38 Z M12 -21 L25 -15 20 -4 3 -10 Z M-12 0 L-6 -6 -6 13 -12 11 Z'),
  jewel: new Path2D('M0 -37 L10 -25 0 -12 -10 -25 Z M0 -8 L4.5 3 0 15 -4.5 3 Z'),
};
const glint = new Path2D('M0 -35 L-1 -25 -8 -25 Z M0 -6 L0 9 -3 3 Z');
const colors = Object.keys(inlay) as TileBucket[];

interface Point { x: number; y: number }
interface Joint extends Point { nx: number; ny: number; radius: number }

function edge(p: Joint, side: number, inset = 0, cut = 0): Point {
  const offset = (p.radius - inset) * side;
  return { x: p.x + p.nx * offset + p.ny * cut, y: p.y + p.ny * offset - p.nx * cut };
}

function addFinger(outline: Path2D, tiles: typeof inlay, motion: HandMotion, i: number): Point {
  const [x, y, length, width, angle, spread] = fingerSpecs[i];
  const { fan, roll } = motion.pose;
  const curl = motion.fingers[i];
  const thumb = i === 4;
  const direction = (angle + spread * fan) * RAD;
  const joints: Joint[] = [{ x, y, nx: Math.cos(direction), ny: Math.sin(direction), radius: width }];
  for (let j = 0; j < 3; j++) {
    // Each joint curls out of the picture plane. Rolling the palm projects part
    // of that depth sideways, so the fingertip describes an arc as it folds.
    const pitch = curl * jointAngle[j] * (thumb ? 0.64 : 1);
    const bend = thumb ? -0.29 * curl : (1.5 - i) * curl * 0.06 + motion.flex;
    const yaw = direction + j * bend;
    const span = length * jointLength[j];
    const along = Math.max(0.13, Math.cos(pitch));
    const dx = Math.sin(yaw) * along + Math.sin(pitch) * roll * 0.36;
    const dy = -Math.cos(yaw) * along;
    const scale = 1 / Math.sqrt(dx * dx + dy * dy);
    const p = joints[j];
    joints.push({ x: p.x + dx * span, y: p.y + dy * span,
      nx: -dy * scale, ny: dx * scale, radius: width * widths[j + 1] });
  }
  const tip = joints[3];
  const cap = edge(tip, 0, tip.radius, tip.radius * 1.65);
  const a = edge(joints[0], -1);
  outline.moveTo(a.x, a.y);
  for (let j = 1; j <= 3; j++) {
    const p = edge(joints[j], -1);
    outline.lineTo(p.x, p.y);
  }
  const b = edge(tip, 1);
  outline.quadraticCurveTo(cap.x, cap.y, b.x, b.y);
  for (let j = 2; j >= 0; j--) {
    const p = edge(joints[j], 1);
    outline.lineTo(p.x, p.y);
  }
  outline.closePath();

  for (let j = 0; j < 3; j++) {
    const tile = tiles[FINGER_TILE_COLORS[i][j]];
    const start = joints[j], end = joints[j + 1];
    const slant = (i + j) % 2 ? 0.68 : -0.68;
    const l0 = edge(start, -1, 1.15, 1 + slant);
    const r0 = edge(start, 1, 1.15, 1 - slant);
    const l1 = edge(end, -1, 1.05, j === 2 ? 0 : -1 - slant);
    const r1 = edge(end, 1, 1.05, j === 2 ? 0 : -1 + slant);
    tile.moveTo(l0.x, l0.y);
    tile.lineTo(l1.x, l1.y);
    if (j === 2) {
      const jewelTip = edge(tip, 0, tip.radius, (tip.radius - 1) * 1.65);
      tile.quadraticCurveTo(jewelTip.x, jewelTip.y, r1.x, r1.y);
    } else tile.lineTo(r1.x, r1.y);
    tile.lineTo(r0.x, r0.y);
    tile.closePath();
  }
  return tip;
}

// Round off the end of a reach rather than stopping abruptly at the record.
function softMax(a: number, b: number, width: number) {
  const overlap = Math.max(0, width - Math.abs(a - b));
  return Math.max(a, b) + overlap * overlap / (4 * width);
}

export function makeHand(motion: HandMotion, pair: number, side: number) {
  const { pose, glow } = motion;
  const outline = new Path2D(palm);
  const tiles = { primary: new Path2D(inlay.primary), secondary: new Path2D(inlay.secondary),
    highlight: new Path2D(inlay.highlight), jewel: new Path2D(inlay.jewel) };
  const tips = fingerSpecs.map((_, i) => addFinger(outline, tiles, motion, i));
  const tilt = pose.tilt * RAD;
  const sx = 1.17 * Math.cos(pose.roll * 0.91);
  const sy = 1.035 - 0.10 * pose.reach;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const projected = tips.map(p => ({
    x: p.x * sx * cos - p.y * sy * sin,
    y: p.x * sx * sin + p.y * sy * cos,
  }));
  // Limit travel by the *current* silhouette, so curled hands can dip farther
  // into the ring and extended fingers can come close without crossing.
  let radius = 562 - pose.reach * 61;
  for (const p of projected) {
    radius = softMax(radius, 404 - p.y, 8);
    // A wide, tilted fan can take the thumb past the cuff on its way out.
    const outer = Math.sqrt(575 ** 2 - p.x ** 2) - p.y;
    radius = -softMax(-radius, -outer, 8);
  }
  let gap = pose.gap * RAD;
  for (const p of projected) {
    const angle = Math.atan2(p.x, radius + p.y);
    gap = softMax(gap, 0.019 - angle, 0.025);
    gap = -softMax(-gap, angle - Math.PI / 8 + 0.022, 0.025);
  }
  const theta = pair * Math.PI / 4 + side * gap;
  const nx = Math.cos(theta), ny = Math.sin(theta);
  const x = nx * radius, y = ny * radius;
  const angle = theta - side * tilt;
  const u = Math.cos(angle), v = Math.sin(angle);
  const trace = 0.22 + 0.78 * pose.point;
  const tip = {
    x: projected[2].x * (1 - trace) + projected[3].x * trace,
    y: projected[2].y * (1 - trace) + projected[3].y * trace,
  };
  return {
    x, y, a: -side * v * sx, b: side * u * sx, c: u * sy, d: v * sy,
    tipX: x + tip.y * nx - side * tip.x * ny,
    tipY: y + tip.y * ny + side * tip.x * nx,
    outline, tiles, glow, palette: MOSAIC_PALETTES[pair],
  };
}

export function drawHand(ctx: CanvasRenderingContext2D, hand: ReturnType<typeof makeHand>) {
  const { a, b, c, d, x, y, outline, tiles, palette, glow } = hand;
  ctx.save();
  ctx.transform(a, b, c, d, x, y);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#091929';
  ctx.lineWidth = 6;
  ctx.stroke(outline);
  ctx.strokeStyle = palette.groutRim;
  ctx.lineWidth = 2.25;
  ctx.stroke(outline);
  ctx.fillStyle = palette.grout;
  ctx.fill(outline);
  for (const color of colors) {
    ctx.fillStyle = palette[color];
    ctx.fill(tiles[color]);
  }
  // Catch the warm light on the little pieces as each palm turns.
  ctx.fillStyle = '#fff8c4';
  ctx.globalAlpha = glow * 0.36;
  ctx.fill(tiles.highlight);
  ctx.fill(tiles.jewel);
  ctx.globalAlpha = 0.42 + glow * 0.55;
  ctx.fill(glint);
  ctx.restore();
}
