import type { MusicSyncState } from './audio';
import type { ChoreographyId } from './data/content';

interface Vec2 {
  x: number;
  y: number;
}

interface FingerSpec {
  baseX: number;
  baseY: number;
  angleDeg: number; // -90 is straight up (-Y, toward center)
  len: number;
  rBase: number;
  rMid: number;
  rTip: number;
  splayWeight: number;
}

interface HandKinematics {
  reach: number; // radial beat pulse (4..24) while wrist stays anchored at outer ring
  pairGapDeltaDeg: number; // subtle breathing inside the pair
  wristTiltDeg: number; // expressive wrist dance sweep
  wristTwist: number; // 3D forearm pronation/supination illusion
  palmStretch: number; // subtle palm cupping vs lengthening
  splay: number; // finger opening/closing
  fingerBend: [number, number, number, number, number]; // pinky, ring, middle, index, thumb (radians)
  fingerExtend: [number, number, number, number, number]; // curl/unfurl foreshortening
}

interface MosaicPalette {
  grout: string;
  groutRim: string;
  primary: string;
  secondary: string;
  highlight: string;
  jewel: string;
}

// Anatomical specifications for a graceful Right Hand (palm facing up, pointing -Y)
// Pinky is on -X (inner side of pair), Thumb is on +X (outer side of pair)
const FINGER_SPECS: readonly FingerSpec[] = [
  { baseX: -18.5, baseY: -52.5, angleDeg: -96.5, len: 50, rBase: 4.5, rMid: 3.8, rTip: 2.9, splayWeight: -1.05 },
  { baseX: -7.0, baseY: -59.2, angleDeg: -92.4, len: 66, rBase: 5.2, rMid: 4.4, rTip: 3.3, splayWeight: -0.38 },
  { baseX: 4.8, baseY: -61.8, angleDeg: -88.8, len: 73, rBase: 5.5, rMid: 4.7, rTip: 3.5, splayWeight: 0.1 },
  { baseX: 16.5, baseY: -57.2, angleDeg: -84.2, len: 65, rBase: 5.3, rMid: 4.5, rTip: 3.4, splayWeight: 0.78 },
  { baseX: 22.8, baseY: -24.5, angleDeg: -45.5, len: 47, rBase: 6.9, rMid: 5.6, rTip: 4.1, splayWeight: 1.2 },
];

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

const PAIR_COUNT = 8;
const DEG2RAD = Math.PI / 180;
const SVG_NS = 'http://www.w3.org/2000/svg';

function fmt(n: number): string {
  return n.toFixed(1);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function polyPath(pts: Vec2[]): string {
  if (pts.length === 0) return '';
  let d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${fmt(pts[i].x)} ${fmt(pts[i].y)}`;
  }
  return d + ' Z';
}

interface FingerComputed {
  l0: Vec2;
  l1: Vec2;
  l2: Vec2;
  r0: Vec2;
  r1: Vec2;
  r2: Vec2;
  tipCtrlL: Vec2;
  tipCtrlR: Vec2;
  tiles: [string, string, string]; // 3 hand-cut phalanx mosaic tiles (proximal, middle, fingertip gem)
}

function computeMosaicFinger(
  spec: FingerSpec,
  splay: number,
  bendRad: number,
  extend: number,
  slantSign: number,
): FingerComputed {
  const baseAngle = (spec.angleDeg + splay * spec.splayWeight * 7.2) * DEG2RAD;
  const len = spec.len * extend;

  const p0x = spec.baseX;
  const p0y = spec.baseY;

  const a1 = baseAngle + bendRad * 0.36;
  const p1x = p0x + Math.cos(a1) * (len * 0.53);
  const p1y = p0y + Math.sin(a1) * (len * 0.53);

  const a2 = baseAngle + bendRad;
  const p2x = p1x + Math.cos(a2) * (len * 0.47);
  const p2y = p1y + Math.sin(a2) * (len * 0.47);

  // Evaluate smooth quadratic Bézier spine & normal at any t in [0, 1] for crisp faceted tile cuts
  const sampleSpine = (t: number): { x: number; y: number; nlx: number; nly: number; tx: number; ty: number; r: number } => {
    const mt = 1 - t;
    const x = mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x;
    const y = mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y;
    const dx = 2 * mt * (p1x - p0x) + 2 * t * (p2x - p1x);
    const dy = 2 * mt * (p1y - p0y) + 2 * t * (p2y - p1y);
    const mag = Math.hypot(dx, dy) || 1;
    const tx = dx / mag;
    const ty = dy / mag;
    // Left normal = (-ty, tx) -> check: if T = (0, -1), (-ty, tx) = (1, 0)? Wait:
    // For T = (0, -1), left (-X) is (ty, -tx) = (-1, 0)! Let's verify: (cos a, sin a) -> (sin a, -cos a) = (ty, -tx).
    const nlx = ty;
    const nly = -tx;
    const curlFull = 1 + Math.max(0, 0.9 - extend) * 0.42;
    const r =
      t < 0.5
        ? lerp(spec.rBase, spec.rMid, t * 2)
        : lerp(spec.rMid, spec.rTip * curlFull, (t - 0.5) * 2);
    return { x, y, nlx, nly, tx, ty, r };
  };

  // Outer grout silhouette points
  const nl0x = Math.sin(baseAngle);
  const nl0y = -Math.cos(baseAngle);
  const nl1x = Math.sin(a1);
  const nl1y = -Math.cos(a1);
  const nl2x = Math.sin(a2);
  const nl2y = -Math.cos(a2);
  const tx2 = Math.cos(a2);
  const ty2 = Math.sin(a2);
  const curlFullness = 1 + Math.max(0, 0.9 - extend) * 0.45;

  const l0 = { x: p0x + nl0x * spec.rBase, y: p0y + nl0y * spec.rBase };
  const l1 = { x: p1x + nl1x * spec.rMid, y: p1y + nl1y * spec.rMid };
  const l2 = { x: p2x + nl2x * spec.rTip * curlFullness, y: p2y + nl2y * spec.rTip * curlFullness };

  const r0 = { x: p0x - nl0x * spec.rBase, y: p0y - nl0y * spec.rBase };
  const r1 = { x: p1x - nl1x * spec.rMid, y: p1y - nl1y * spec.rMid };
  const r2 = { x: p2x - nl2x * spec.rTip * curlFullness, y: p2y - nl2y * spec.rTip * curlFullness };

  const tipPush = spec.rTip * 1.52 * curlFullness;
  const tipCtrlL = { x: l2.x + tx2 * tipPush, y: l2.y + ty2 * tipPush };
  const tipCtrlR = { x: r2.x + tx2 * tipPush, y: r2.y + ty2 * tipPush };

  // Helper to build a hand-cut mosaic trapezoid tile inset neatly inside the dark grout border
  const mortar = 1.15;
  const slant = 0.032 * slantSign;
  const makeSegmentTile = (tStart: number, tEnd: number): string => {
    const sL0 = sampleSpine(clamp(tStart + slant, 0.02, 0.96));
    const sR0 = sampleSpine(clamp(tStart - slant, 0.02, 0.96));
    const sL1 = sampleSpine(clamp(tEnd - slant, 0.04, 0.98));
    const sR1 = sampleSpine(clamp(tEnd + slant, 0.04, 0.98));

    const w0L = Math.max(1.2, sL0.r - mortar);
    const w0R = Math.max(1.2, sR0.r - mortar);
    const w1L = Math.max(1.1, sL1.r - mortar);
    const w1R = Math.max(1.1, sR1.r - mortar);

    return polyPath([
      { x: sL0.x + sL0.nlx * w0L, y: sL0.y + sL0.nly * w0L },
      { x: sL1.x + sL1.nlx * w1L, y: sL1.y + sL1.nly * w1L },
      { x: sR1.x - sR1.nlx * w1R, y: sR1.y - sR1.nly * w1R },
      { x: sR0.x - sR0.nlx * w0R, y: sR0.y - sR0.nly * w0R },
    ]);
  };

  // Fingertip mosaic jewel tile (faceted gem base + rounded glowing petal tip)
  const tipBaseL = sampleSpine(0.79 - slant);
  const tipBaseR = sampleSpine(0.79 + slant);
  const tipEnd = sampleSpine(1.0);
  const wBL = Math.max(1.1, tipBaseL.r - mortar);
  const wBR = Math.max(1.1, tipBaseR.r - mortar);
  const wTop = Math.max(1.0, tipEnd.r - mortar * 0.95);

  const bLx = tipBaseL.x + tipBaseL.nlx * wBL;
  const bLy = tipBaseL.y + tipBaseL.nly * wBL;
  const bRx = tipBaseR.x - tipBaseR.nlx * wBR;
  const bRy = tipBaseR.y - tipBaseR.nly * wBR;
  const tLx = tipEnd.x + tipEnd.nlx * wTop;
  const tLy = tipEnd.y + tipEnd.nly * wTop;
  const tRx = tipEnd.x - tipEnd.nlx * wTop;
  const tRy = tipEnd.y - tipEnd.nly * wTop;
  const capPush = wTop * 1.42;

  const tipTile = [
    `M ${fmt(bLx)} ${fmt(bLy)}`,
    `L ${fmt(tLx)} ${fmt(tLy)}`,
    `C ${fmt(tLx + tipEnd.tx * capPush)} ${fmt(tLy + tipEnd.ty * capPush)} ${fmt(tRx + tipEnd.tx * capPush)} ${fmt(tRy + tipEnd.ty * capPush)} ${fmt(tRx)} ${fmt(tRy)}`,
    `L ${fmt(bRx)} ${fmt(bRy)}`,
    `Z`,
  ].join(' ');

  return {
    l0,
    l1,
    l2,
    r0,
    r1,
    r2,
    tipCtrlL,
    tipCtrlR,
    tiles: [makeSegmentTile(0.03, 0.39), makeSegmentTile(0.45, 0.74), tipTile],
  };
}

interface MosaicHandPaths {
  grout: string;
  primary: string;
  secondary: string;
  highlight: string;
  jewel: string;
}

/**
 * Generates a rich, hand-cut faceted mosaic hand (grout silhouette + 4 color-grouped tile paths)
 * with 15 articulated phalanx tiles + 11 sculpted palm & mosaic wrist-cuff tesserae.
 */
function buildMosaicHandPaths(k: HandKinematics): MosaicHandPaths {
  const fingers = FINGER_SPECS.map((spec, idx) =>
    computeMosaicFinger(
      spec,
      k.splay,
      k.fingerBend[idx],
      k.fingerExtend[idx],
      idx % 2 === 0 ? 1 : -1,
    ),
  );

  const [pinky, ring, middle, index, thumb] = fingers;

  const webPR = {
    x: (pinky.r0.x + ring.l0.x) * 0.5,
    y: Math.max(pinky.r0.y, ring.l0.y) + 4.5,
  };
  const webRM = {
    x: (ring.r0.x + middle.l0.x) * 0.5,
    y: Math.max(ring.r0.y, middle.l0.y) + 4.0,
  };
  const webMI = {
    x: (middle.r0.x + index.l0.x) * 0.5,
    y: Math.max(middle.r0.y, index.l0.y) + 4.2,
  };

  // Complete floating hand silhouette with sculpted chevron ceramic bracelet cuff at the wrist (y = +19)
  const grout = [
    `M 0 19.5`,
    `L -12.8 13.8`,
    `L -13.6 3.5`,
    `C -14.8 -13 -25.4 -29 -23.8 -46.5`,
    `Q -23.4 -50.5 ${fmt(pinky.l0.x)} ${fmt(pinky.l0.y)}`,

    // Pinky
    `Q ${fmt(pinky.l1.x)} ${fmt(pinky.l1.y)} ${fmt(pinky.l2.x)} ${fmt(pinky.l2.y)}`,
    `C ${fmt(pinky.tipCtrlL.x)} ${fmt(pinky.tipCtrlL.y)} ${fmt(pinky.tipCtrlR.x)} ${fmt(pinky.tipCtrlR.y)} ${fmt(pinky.r2.x)} ${fmt(pinky.r2.y)}`,
    `Q ${fmt(pinky.r1.x)} ${fmt(pinky.r1.y)} ${fmt(pinky.r0.x)} ${fmt(pinky.r0.y)}`,

    `Q ${fmt(webPR.x)} ${fmt(webPR.y)} ${fmt(ring.l0.x)} ${fmt(ring.l0.y)}`,

    // Ring
    `Q ${fmt(ring.l1.x)} ${fmt(ring.l1.y)} ${fmt(ring.l2.x)} ${fmt(ring.l2.y)}`,
    `C ${fmt(ring.tipCtrlL.x)} ${fmt(ring.tipCtrlL.y)} ${fmt(ring.tipCtrlR.x)} ${fmt(ring.tipCtrlR.y)} ${fmt(ring.r2.x)} ${fmt(ring.r2.y)}`,
    `Q ${fmt(ring.r1.x)} ${fmt(ring.r1.y)} ${fmt(ring.r0.x)} ${fmt(ring.r0.y)}`,

    `Q ${fmt(webRM.x)} ${fmt(webRM.y)} ${fmt(middle.l0.x)} ${fmt(middle.l0.y)}`,

    // Middle
    `Q ${fmt(middle.l1.x)} ${fmt(middle.l1.y)} ${fmt(middle.l2.x)} ${fmt(middle.l2.y)}`,
    `C ${fmt(middle.tipCtrlL.x)} ${fmt(middle.tipCtrlL.y)} ${fmt(middle.tipCtrlR.x)} ${fmt(middle.tipCtrlR.y)} ${fmt(middle.r2.x)} ${fmt(middle.r2.y)}`,
    `Q ${fmt(middle.r1.x)} ${fmt(middle.r1.y)} ${fmt(middle.r0.x)} ${fmt(middle.r0.y)}`,

    `Q ${fmt(webMI.x)} ${fmt(webMI.y)} ${fmt(index.l0.x)} ${fmt(index.l0.y)}`,

    // Index
    `Q ${fmt(index.l1.x)} ${fmt(index.l1.y)} ${fmt(index.l2.x)} ${fmt(index.l2.y)}`,
    `C ${fmt(index.tipCtrlL.x)} ${fmt(index.tipCtrlL.y)} ${fmt(index.tipCtrlR.x)} ${fmt(index.tipCtrlR.y)} ${fmt(index.r2.x)} ${fmt(index.r2.y)}`,
    `Q ${fmt(index.r1.x)} ${fmt(index.r1.y)} ${fmt(index.r0.x)} ${fmt(index.r0.y)}`,

    // Thumb-index purlicue
    `C 23.8 -48 23.0 -38 ${fmt(thumb.l0.x)} ${fmt(thumb.l0.y)}`,

    // Thumb
    `Q ${fmt(thumb.l1.x)} ${fmt(thumb.l1.y)} ${fmt(thumb.l2.x)} ${fmt(thumb.l2.y)}`,
    `C ${fmt(thumb.tipCtrlL.x)} ${fmt(thumb.tipCtrlL.y)} ${fmt(thumb.tipCtrlR.x)} ${fmt(thumb.tipCtrlR.y)} ${fmt(thumb.r2.x)} ${fmt(thumb.r2.y)}`,
    `Q ${fmt(thumb.r1.x)} ${fmt(thumb.r1.y)} ${fmt(thumb.r0.x)} ${fmt(thumb.r0.y)}`,

    // Lush thenar mound sweeping smoothly into the sculpted mosaic bracelet cuff
    `C 30.6 -9 22.8 2 14.2 6.8`,
    `L 13.0 13.8`,
    `Z`,
  ].join(' ');

  const buckets: Record<TileBucket, string[]> = {
    primary: [],
    secondary: [],
    highlight: [],
    jewel: [],
  };

  // Add all 15 articulated phalanx mosaic tiles
  fingers.forEach((f, fIdx) => {
    const colors = FINGER_TILE_COLORS[fIdx];
    buckets[colors[0]].push(f.tiles[0]);
    buckets[colors[1]].push(f.tiles[1]);
    buckets[colors[2]].push(f.tiles[2]);
  });

  // Subtle organic flexing of palm facets with finger splay & cupping
  const sx = k.splay * 1.1;
  const cup = (1 - k.fingerExtend[2]) * 2.2;

  // 11 interlocking hand-cut Catalan / Klimt palm & mosaic wrist-cuff tesserae
  // Central radiant palm heart diamond (jewel)
  buckets.jewel.push(
    polyPath([
      { x: 0, y: -37.5 + cup },
      { x: 9.2 + sx * 0.5, y: -25.2 },
      { x: 0, y: -13.2 - cup * 0.4 },
      { x: -9.2 - sx * 0.5, y: -25.2 },
    ]),
  );

  // Upper knuckle arch facets (3 angled shards hugging Pinky -> Ring -> Middle -> Index)
  buckets.primary.push(
    polyPath([
      { x: -20.5, y: -48.5 },
      { x: -8.5, y: -56.0 },
      { x: -3.2, y: -40.5 + cup * 0.5 },
      { x: -19.2, y: -35.8 },
    ]),
  );
  buckets.highlight.push(
    polyPath([
      { x: -6.0, y: -56.5 },
      { x: 6.8, y: -58.2 },
      { x: 8.6, y: -41.2 + cup * 0.5 },
      { x: -0.8, y: -39.8 + cup * 0.5 },
    ]),
  );
  buckets.secondary.push(
    polyPath([
      { x: 9.2, y: -57.0 },
      { x: 19.6, y: -52.8 },
      { x: 19.5, y: -36.8 },
      { x: 10.8, y: -39.5 + cup * 0.5 },
    ]),
  );

  // Mid-left hypothenar flank shard
  buckets.secondary.push(
    polyPath([
      { x: -21.8, y: -33.2 },
      { x: -11.5 - sx * 0.4, y: -27.5 },
      { x: -11.8, y: -16.2 },
      { x: -19.5, y: -15.0 },
    ]),
  );

  // Mid-right thenar-upper shard (framing thumb opposition)
  buckets.primary.push(
    polyPath([
      { x: 11.5 + sx * 0.4, y: -36.5 },
      { x: 20.6, y: -33.5 },
      { x: 23.8, y: -17.8 },
      { x: 11.8 + sx * 0.4, y: -23.0 },
    ]),
  );

  // Lower-left palm shard
  buckets.primary.push(
    polyPath([
      { x: -18.2, y: -12.4 },
      { x: -11.0, y: -13.6 },
      { x: -2.4, y: -10.4 },
      { x: -12.0, y: -1.0 },
    ]),
  );

  // Lower-right lush thenar curve shard
  buckets.highlight.push(
    polyPath([
      { x: 11.5, y: -20.5 },
      { x: 24.8, y: -14.8 },
      { x: 20.4, y: -3.2 },
      { x: 2.6, y: -10.4 },
    ]),
  );

  // Sculptural 3-piece mosaic wrist cuff (left slant, center diamond clasp, right slant)
  buckets.highlight.push(
    polyPath([
      { x: -11.6, y: 1.8 },
      { x: -5.4, y: -5.2 },
      { x: -6.0, y: 12.2 },
      { x: -10.8, y: 11.4 },
    ]),
  );
  buckets.jewel.push(
    polyPath([
      { x: 0, y: -8.2 },
      { x: 4.8, y: 3.0 },
      { x: 0, y: 16.0 },
      { x: -4.8, y: 3.0 },
    ]),
  );
  buckets.secondary.push(
    polyPath([
      { x: 5.4, y: -5.2 },
      { x: 12.4, y: 1.8 },
      { x: 11.0, y: 11.4 },
      { x: 6.0, y: 12.2 },
    ]),
  );

  return {
    grout,
    primary: buckets.primary.join(' '),
    secondary: buckets.secondary.join(' '),
    highlight: buckets.highlight.join(' '),
    jewel: buckets.jewel.join(' '),
  };
}

/**
 * Five deeply expressive, beat-synchronized Rio Abierto hand-pair dance choreographies.
 * Positioned outside the turntable, anchored on the spot, pointing generally toward the center.
 */
function evaluateChoreography(
  choreo: ChoreographyId,
  pairIdx: number,
  isLeft: boolean,
  sync: MusicSyncState,
): HandKinematics {
  const b = sync.beatFloat;
  const pairPhase = (pairIdx / PAIR_COUNT) * Math.PI * 2;
  const alt = pairIdx % 2 === 0 ? 1 : -1;
  const kick = sync.kickPulse;
  const accent = sync.accentPulse;
  const glow = sync.pairGlow[pairIdx] ?? 0;

  switch (choreo) {
    case 'apertura': {
      const wavePhase = b * Math.PI * 0.5 - pairPhase;
      const tide = (Math.sin(wavePhase) + 1) * 0.5;
      const lrLead = isLeft ? 0 : 0.45;
      const sway = Math.sin(b * Math.PI * 0.5 - pairPhase - lrLead);

      const bloom = clamp(tide * 0.48 + kick * 0.52 + glow * 0.35, 0, 1.15);
      const flare = accent * (isLeft ? 1 : -0.7);
      const fWave = (idx: number) =>
        Math.sin(b * Math.PI - pairPhase - lrLead + idx * 0.65) * 0.34 + flare * 0.14;
      const ext = (idx: number, curlDepth: number) =>
        clamp(1 - curlDepth * (1 - bloom) + glow * 0.08 + Math.sin(b * Math.PI + idx * 0.7 - pairPhase) * 0.07, 0.62, 1.1);

      return {
        reach: 4 + bloom * 13 + kick * 5,
        pairGapDeltaDeg: -0.5 + bloom * 1.4,
        wristTiltDeg: clamp(sway * 17 + kick * 9 - (1 - tide) * 6 + flare * 8, -16, 26),
        wristTwist: clamp(0.84 + bloom * 0.21 - Math.abs(sway) * 0.07, 0.78, 1.07),
        palmStretch: 0.94 + bloom * 0.11,
        splay: -0.32 + bloom * 1.45,
        fingerBend: [
          fWave(0) - (1 - bloom) * 0.2,
          fWave(1) - (1 - bloom) * 0.12,
          fWave(2),
          fWave(3) + (1 - bloom) * 0.12,
          fWave(4) + (1 - bloom) * 0.24,
        ],
        fingerExtend: [
          ext(0, 0.22),
          ext(1, 0.34),
          ext(2, 0.32),
          ext(3, 0.2),
          ext(4, 0.18),
        ],
      };
    }

    case 'corrente': {
      const phase = b * Math.PI * 0.667 - pairPhase * 1.5 - (isLeft ? 0 : Math.PI * 0.55);
      const spiral = Math.sin(phase);
      const spiralCos = Math.cos(phase);
      const flow01 = (spiral + 1) * 0.5;
      const ripple = (idx: number) =>
        Math.sin(b * Math.PI * 1.333 - pairPhase - (isLeft ? 0 : 0.9) + idx * 0.85);

      return {
        reach: 5 + flow01 * 10 + kick * 5.5 + glow * 3.5,
        pairGapDeltaDeg: spiralCos * 0.75,
        wristTiltDeg: clamp(spiral * 22 + accent * (isLeft ? 8 : -8), -18, 28),
        wristTwist: clamp(0.92 + spiralCos * 0.14 + glow * 0.05, 0.77, 1.08),
        palmStretch: 0.95 + flow01 * 0.09,
        splay: -0.1 + flow01 * 1.05 + accent * 0.32,
        fingerBend: [
          ripple(0) * 0.44,
          ripple(1) * 0.38,
          ripple(2) * 0.34,
          ripple(3) * 0.38,
          ripple(4) * 0.3,
        ],
        fingerExtend: [
          clamp(0.84 + ripple(0) * 0.2 + glow * 0.08, 0.62, 1.1),
          clamp(0.76 + ripple(1) * 0.24 + kick * 0.12, 0.58, 1.08),
          clamp(0.78 + ripple(2) * 0.23 + kick * 0.12, 0.6, 1.09),
          clamp(0.86 + ripple(3) * 0.19 + accent * 0.1, 0.64, 1.1),
          clamp(0.88 + ripple(4) * 0.14, 0.7, 1.06),
        ],
      };
    }

    case 'raccolta': {
      const barRad = sync.barPhase * Math.PI * 2;
      const waltzWave = Math.sin(barRad + (alt > 0 ? 0 : Math.PI));
      const embrace = (waltzWave + 1) * 0.5;
      const lift = accent * 0.85;
      const sideBreath = Math.sin(barRad * 2 + (isLeft ? 0 : 0.45));
      const mudra = embrace * (1 - lift * 0.55);

      return {
        reach: 5 + embrace * 9 + kick * 6 + glow * 3,
        pairGapDeltaDeg: 0.6 - mudra * 1.3 + lift * 0.7,
        wristTiltDeg: clamp(10 - mudra * 24 + lift * 14 + sideBreath * 4, -17, 24),
        wristTwist: clamp(0.98 - mudra * 0.16 + lift * 0.1, 0.78, 1.06),
        palmStretch: 0.93 + (1 - mudra) * 0.11 + kick * 0.05,
        splay: 0.92 - mudra * 1.18 + lift * 0.55,
        fingerBend: [
          -0.36 * mudra + lift * 0.22 + sideBreath * 0.08,
          -0.28 * mudra + lift * 0.15 + sideBreath * 0.07,
          -0.2 * mudra + lift * 0.1 + sideBreath * 0.06,
          -0.12 * mudra + lift * 0.14 + sideBreath * 0.07,
          0.32 * mudra - lift * 0.18,
        ],
        fingerExtend: [
          clamp(0.96 - mudra * 0.16 + lift * 0.1, 0.7, 1.1),
          clamp(0.96 - mudra * 0.34 + lift * 0.14, 0.6, 1.09),
          clamp(0.98 - mudra * 0.32 + lift * 0.14, 0.62, 1.1),
          clamp(0.97 - mudra * 0.2 + lift * 0.12, 0.68, 1.1),
          clamp(0.95 - mudra * 0.16 + glow * 0.08, 0.74, 1.06),
        ],
      };
    }

    case 'pulsazione': {
      const isLeftTurn = Math.floor(b) % 2 === 0;
      const myAnswer = (isLeft ? isLeftTurn : !isLeftTurn) ? accent : accent * 0.35;
      const partnerAnswer = (isLeft ? !isLeftTurn : isLeftTurn) ? accent : 0;

      const bounce = clamp(kick * 0.95 + myAnswer * 0.75 + glow * 0.4, 0, 1.25);
      const grooveSwing = Math.sin(b * Math.PI - (pairIdx % 4) * (Math.PI * 0.5) - (isLeft ? 0 : 0.7));
      const fPulse = (offset: number) =>
        Math.sin(b * Math.PI * 2 + offset - pairPhase) * 0.28 + (myAnswer - partnerAnswer) * 0.26;

      return {
        reach: 4 + kick * 12 + myAnswer * 7 + glow * 3,
        pairGapDeltaDeg: -0.6 + kick * 1.2 + myAnswer * 1.0,
        wristTiltDeg: clamp(grooveSwing * 14 + myAnswer * 20 - partnerAnswer * 10 + kick * 6, -16, 29),
        wristTwist: clamp(0.86 + kick * 0.16 + (isLeft ? grooveSwing : -grooveSwing) * 0.1, 0.78, 1.08),
        palmStretch: 0.92 + bounce * 0.13,
        splay: clamp(-0.38 + kick * 1.25 + myAnswer * 0.95, -0.42, 1.38),
        fingerBend: [
          fPulse(0.0),
          fPulse(0.45),
          fPulse(0.9),
          fPulse(1.35),
          fPulse(1.8) + myAnswer * 0.24,
        ],
        fingerExtend: [
          clamp(0.74 + bounce * 0.32, 0.64, 1.11),
          clamp(0.62 + bounce * 0.42, 0.58, 1.1),
          clamp(0.65 + bounce * 0.4, 0.6, 1.11),
          clamp(0.75 + bounce * 0.32, 0.65, 1.11),
          clamp(0.78 + bounce * 0.26, 0.68, 1.08),
        ],
      };
    }

    case 'incontro': {
      const phrase = sync.phraseBreath;
      const sway = Math.sin(b * Math.PI * 0.5 - pairPhase * 0.35 - (isLeft ? 0 : 0.3));
      const shimmer = (idx: number) => Math.sin(b * Math.PI + pairPhase + idx * 0.7);
      const open = clamp(phrase * 0.72 + kick * 0.34 + glow * 0.38, 0, 1.12);

      return {
        reach: 6 + open * 10 + kick * 4,
        pairGapDeltaDeg: -0.25 + open * 1.1,
        wristTiltDeg: clamp(sway * 14 + open * 10 - 3, -15, 24),
        wristTwist: clamp(0.86 + open * 0.18 + sway * 0.05, 0.8, 1.07),
        palmStretch: 0.95 + open * 0.1,
        splay: -0.08 + open * 1.15,
        fingerBend: [
          shimmer(0) * 0.26 + (1 - open) * -0.18,
          shimmer(1) * 0.22 + (1 - open) * -0.14,
          shimmer(2) * 0.19,
          shimmer(3) * 0.22 + (1 - open) * 0.12,
          shimmer(4) * 0.24 + (1 - open) * 0.2,
        ],
        fingerExtend: [
          clamp(0.82 + open * 0.22 + glow * 0.08, 0.7, 1.1),
          clamp(0.72 + open * 0.32 + glow * 0.08, 0.62, 1.1),
          clamp(0.75 + open * 0.3 + glow * 0.08, 0.65, 1.1),
          clamp(0.84 + open * 0.22 + glow * 0.08, 0.72, 1.1),
          clamp(0.86 + open * 0.18, 0.74, 1.07),
        ],
      };
    }
  }
}

function blendKinematics(a: HandKinematics, b: HandKinematics, t: number): HandKinematics {
  const ease = t * t * (3 - 2 * t);
  return {
    reach: lerp(a.reach, b.reach, ease),
    pairGapDeltaDeg: lerp(a.pairGapDeltaDeg, b.pairGapDeltaDeg, ease),
    wristTiltDeg: lerp(a.wristTiltDeg, b.wristTiltDeg, ease),
    wristTwist: lerp(a.wristTwist, b.wristTwist, ease),
    palmStretch: lerp(a.palmStretch, b.palmStretch, ease),
    splay: lerp(a.splay, b.splay, ease),
    fingerBend: [
      lerp(a.fingerBend[0], b.fingerBend[0], ease),
      lerp(a.fingerBend[1], b.fingerBend[1], ease),
      lerp(a.fingerBend[2], b.fingerBend[2], ease),
      lerp(a.fingerBend[3], b.fingerBend[3], ease),
      lerp(a.fingerBend[4], b.fingerBend[4], ease),
    ],
    fingerExtend: [
      lerp(a.fingerExtend[0], b.fingerExtend[0], ease),
      lerp(a.fingerExtend[1], b.fingerExtend[1], ease),
      lerp(a.fingerExtend[2], b.fingerExtend[2], ease),
      lerp(a.fingerExtend[3], b.fingerExtend[3], ease),
      lerp(a.fingerExtend[4], b.fingerExtend[4], ease),
    ],
  };
}

interface HandDomEntry {
  pairIdx: number;
  isLeft: boolean;
  group: SVGGElement;
  grout: SVGPathElement;
  primary: SVGPathElement;
  secondary: SVGPathElement;
  highlight: SVGPathElement;
  jewel: SVGPathElement;
}

export interface TurntableCallbacks {
  sampleSync: () => MusicSyncState;
  onPulse?: (sync: MusicSyncState) => void;
}

export class TurntableHandsEngine {
  private svg: SVGSVGElement;
  private platterGroup: SVGGElement;
  private handsLayer: SVGGElement;
  private pulseRingOuter: SVGCircleElement;
  private pulseRingInner: SVGCircleElement;
  private outerHalo: SVGCircleElement | null;
  private callbacks: TurntableCallbacks;

  private hands: HandDomEntry[] = [];
  private pairBeadGroups: SVGGElement[] = [];
  private rafId: number | null = null;
  private lastTs = 0;

  private isPlaying = true;
  private speedMode: 33 | 45 = 33;
  private reducedMotion = false;

  private platterDeg = -12;
  private spinBoostVel = 0;
  private currentChoreo: ChoreographyId = 'apertura';
  private prevChoreo: ChoreographyId = 'apertura';
  private choreoBlend = 1;

  private pointerActive = false;
  private pointerAngleRad = 0;
  private isDragging = false;
  private dragLastAngleRad = 0;
  private dragVelocityDeg = 0;

  constructor(svg: SVGSVGElement, callbacks: TurntableCallbacks) {
    this.svg = svg;
    this.callbacks = callbacks;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.reducedMotion) {
      this.isPlaying = false;
    }

    const platter = svg.querySelector<SVGGElement>('#turntable-platter-rotator');
    const handsLayer = svg.querySelector<SVGGElement>('#dancing-hands-layer');
    const pOuter = svg.querySelector<SVGCircleElement>('#vinyl-pulse-outer');
    const pInner = svg.querySelector<SVGCircleElement>('#vinyl-pulse-inner');
    this.outerHalo = svg.querySelector<SVGCircleElement>('#outer-dance-halo');

    if (!platter || !handsLayer || !pOuter || !pInner) {
      throw new Error('Missing required turntable SVG layers');
    }

    this.platterGroup = platter;
    this.handsLayer = handsLayer;
    this.pulseRingOuter = pOuter;
    this.pulseRingInner = pInner;

    this.buildStaticVinylDetails();
    this.buildMosaicHandNodes();
    this.bindPointerInteractions();

    this.renderFrame(0.016);
  }

  private buildStaticVinylDetails(): void {
    const groovesLayer = this.svg.querySelector<SVGGElement>('#vinyl-grooves-layer');
    const strobeLayer = this.svg.querySelector<SVGGElement>('#strobe-dots-layer');

    if (groovesLayer) {
      const frag = document.createDocumentFragment();
      // Crisp concentric vinyl micro-grooves inside the turntable platter (R = 264..368)
      for (let r = 265; r <= 368; r += 4.5) {
        const isTrackDivider = Math.abs(r - 287.5) < 1 || Math.abs(r - 310) < 1 || Math.abs(r - 332.5) < 1 || Math.abs(r - 355) < 1;
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', '0');
        circle.setAttribute('cy', '0');
        circle.setAttribute('r', fmt(r));
        circle.setAttribute('fill', 'none');
        circle.setAttribute(
          'stroke',
          isTrackDivider ? 'rgba(255, 204, 128, 0.34)' : 'rgba(255, 198, 136, 0.1)',
        );
        circle.setAttribute('stroke-width', isTrackDivider ? '1.4' : '0.75');
        frag.appendChild(circle);
      }

      // Rotating warm golden groove glint arcs so platter rotation reads cleanly & tangibly
      const glintRadii = [278, 300, 322, 344, 362];
      glintRadii.forEach((r, idx) => {
        for (let k = 0; k < 2; k++) {
          const startDeg = idx * 42 + k * 180;
          const endDeg = startDeg + 28;
          const a0 = startDeg * DEG2RAD;
          const a1 = endDeg * DEG2RAD;
          const arc = document.createElementNS(SVG_NS, 'path');
          arc.setAttribute(
            'd',
            `M ${fmt(Math.cos(a0) * r)} ${fmt(Math.sin(a0) * r)} A ${r} ${r} 0 0 1 ${fmt(Math.cos(a1) * r)} ${fmt(Math.sin(a1) * r)}`,
          );
          arc.setAttribute('fill', 'none');
          arc.setAttribute('stroke', 'rgba(255, 222, 156, 0.32)');
          arc.setAttribute('stroke-width', '1.6');
          arc.setAttribute('stroke-linecap', 'round');
          frag.appendChild(arc);
        }
      });
      groovesLayer.appendChild(frag);
    }

    if (strobeLayer) {
      const frag = document.createDocumentFragment();
      const count = 90;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const isMajor = i % 3 === 0;
        const r = 381;
        const cx = Math.cos(angle) * r;
        const cy = Math.sin(angle) * r;
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', fmt(cx));
        dot.setAttribute('cy', fmt(cy));
        dot.setAttribute('r', isMajor ? '2.2' : '1.25');
        dot.setAttribute(
          'fill',
          isMajor ? 'rgba(72, 26, 20, 0.82)' : 'rgba(72, 26, 20, 0.44)',
        );
        frag.appendChild(dot);
      }
      strobeLayer.appendChild(frag);
    }
  }

  private buildMosaicHandNodes(): void {
    const frag = document.createDocumentFragment();

    for (let pairIdx = 0; pairIdx < PAIR_COUNT; pairIdx++) {
      const palette = MOSAIC_PALETTES[pairIdx % MOSAIC_PALETTES.length];
      const pairGroup = document.createElementNS(SVG_NS, 'g');
      pairGroup.setAttribute('class', 'hand-pair-group');
      pairGroup.dataset.pair = String(pairIdx);

      // Decorative mosaic ceramic tesserae beads arching behind each handpair's wrists
      const pairBaseDeg = pairIdx * (360 / PAIR_COUNT);
      const beadGroup = document.createElementNS(SVG_NS, 'g');
      const beadOffsets = [-5.4, -2.7, 0, 2.7, 5.4];
      const beadColors = [palette.secondary, palette.highlight, palette.jewel, palette.highlight, palette.secondary];
      beadOffsets.forEach((offDeg, bIdx) => {
        const a = (pairBaseDeg + offDeg) * DEG2RAD;
        const r = 579;
        const bx = Math.cos(a) * r;
        const by = Math.sin(a) * r;
        const size = bIdx === 2 ? 7.2 : bIdx % 2 === 1 ? 5.2 : 4.4;
        const diamond = document.createElementNS(SVG_NS, 'polygon');
        diamond.setAttribute(
          'points',
          `0,${-size} ${size * 0.85},0 0,${size} ${-size * 0.85},0`,
        );
        diamond.setAttribute('transform', `translate(${fmt(bx)}, ${fmt(by)}) rotate(${fmt(pairBaseDeg + offDeg - 90)})`);
        diamond.setAttribute('fill', beadColors[bIdx]);
        diamond.setAttribute('stroke', palette.grout);
        diamond.setAttribute('stroke-width', '1.4');
        beadGroup.appendChild(diamond);
      });
      pairGroup.appendChild(beadGroup);
      this.pairBeadGroups.push(beadGroup);

      for (const isLeft of [true, false]) {
        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', isLeft ? 'dancing-hand hand-left' : 'dancing-hand hand-right');

        // Dark ceramic mortar bed silhouette framing every hand clearly on the sunlit plinth
        const grout = document.createElementNS(SVG_NS, 'path');
        grout.setAttribute('fill', palette.grout);
        grout.setAttribute('stroke', palette.groutRim);
        grout.setAttribute('stroke-width', '1.15');
        grout.setAttribute('stroke-linejoin', 'round');
        grout.setAttribute('filter', 'url(#hand-shadow)');

        const makeTileLayer = (color: string) => {
          const p = document.createElementNS(SVG_NS, 'path');
          p.setAttribute('fill', color);
          p.setAttribute('stroke', palette.grout);
          p.setAttribute('stroke-width', '0.55');
          p.setAttribute('stroke-linejoin', 'round');
          return p;
        };

        const primary = makeTileLayer(palette.primary);
        const secondary = makeTileLayer(palette.secondary);
        const highlight = makeTileLayer(palette.highlight);
        const jewel = makeTileLayer(palette.jewel);

        g.append(grout, primary, secondary, highlight, jewel);
        pairGroup.appendChild(g);

        this.hands.push({
          pairIdx,
          isLeft,
          group: g,
          grout,
          primary,
          secondary,
          highlight,
          jewel,
        });
      }

      frag.appendChild(pairGroup);
    }

    this.handsLayer.appendChild(frag);
  }

  private getPointerPolar(ev: PointerEvent): { r: number; angleRad: number } {
    const rect = this.svg.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = ev.clientX - cx;
    const dy = ev.clientY - cy;
    const scale = 1200 / Math.min(rect.width, rect.height);
    return {
      r: Math.hypot(dx, dy) * scale,
      angleRad: Math.atan2(dy, dx),
    };
  }

  private bindPointerInteractions(): void {
    this.svg.addEventListener('pointermove', (ev) => {
      const { r, angleRad } = this.getPointerPolar(ev);
      this.pointerAngleRad = angleRad;
      this.pointerActive = r > 360 && r < 625;

      if (this.isDragging) {
        let delta = angleRad - this.dragLastAngleRad;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        const deltaDeg = delta / DEG2RAD;
        this.platterDeg = (this.platterDeg + deltaDeg) % 360;
        this.dragVelocityDeg = clamp(deltaDeg * 40, -140, 140);
        this.dragLastAngleRad = angleRad;
      }
    });

    this.svg.addEventListener('pointerdown', (ev) => {
      const { r, angleRad } = this.getPointerPolar(ev);
      // Direct turntable vinyl platter scrub inside the turntable rim (R = 258..392)
      if (r >= 258 && r <= 394) {
        this.isDragging = true;
        this.dragLastAngleRad = angleRad;
        this.dragVelocityDeg = 0;
        this.svg.setPointerCapture(ev.pointerId);
        this.svg.classList.add('is-scrubbing');
      }
    });

    const endDrag = (ev: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.spinBoostVel = this.dragVelocityDeg * 0.55;
      this.svg.classList.remove('is-scrubbing');
      if (this.svg.hasPointerCapture(ev.pointerId)) {
        this.svg.releasePointerCapture(ev.pointerId);
      }
    };

    this.svg.addEventListener('pointerup', endDrag);
    this.svg.addEventListener('pointercancel', endDrag);
    this.svg.addEventListener('pointerleave', () => {
      this.pointerActive = false;
    });
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - this.lastTs) / 1000, 0.05);
      this.lastTs = now;
      this.renderFrame(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public setChoreography(next: ChoreographyId, withCueImpulse = true): void {
    if (next !== this.currentChoreo) {
      this.prevChoreo = this.currentChoreo;
      this.currentChoreo = next;
      this.choreoBlend = 0;
    }
    if (withCueImpulse && !this.reducedMotion) {
      this.spinBoostVel = Math.min(this.spinBoostVel + 52, 78);
    }
    if (!this.isPlaying) {
      this.choreoBlend = 1;
      this.renderFrame(0);
    }
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  public setSpeed(rpm: 33 | 45): void {
    this.speedMode = rpm;
    if (!this.reducedMotion) {
      this.spinBoostVel += rpm === 45 ? 18 : -10;
    }
  }

  public getSpeed(): 33 | 45 {
    return this.speedMode;
  }

  private renderFrame(dt: number): void {
    const sync = this.callbacks.sampleSync();

    if (this.isPlaying && !this.isDragging) {
      const baseDegPerSec = (sync.bpm / 88) * 11.5;
      this.platterDeg = (this.platterDeg + (baseDegPerSec + this.spinBoostVel) * dt) % 360;
    } else if (!this.isDragging && Math.abs(this.spinBoostVel) > 0.05) {
      this.platterDeg = (this.platterDeg + this.spinBoostVel * dt) % 360;
    }

    this.spinBoostVel *= Math.exp(-3.4 * dt);
    if (Math.abs(this.spinBoostVel) < 0.02) this.spinBoostVel = 0;

    if (this.choreoBlend < 1) {
      this.choreoBlend = Math.min(1, this.choreoBlend + dt * 1.35);
    }

    // Rotate inner turntable vinyl platter & strobe rim
    this.platterGroup.setAttribute('transform', `rotate(${this.platterDeg.toFixed(2)})`);

    // Pulse each outer pair's mosaic tesserae beads on melodic chimes
    for (let i = 0; i < this.pairBeadGroups.length; i++) {
      const g = sync.pairGlow[i] ?? 0;
      const beadGroup = this.pairBeadGroups[i];
      beadGroup.setAttribute('opacity', (0.7 + g * 0.3).toFixed(2));
    }

    for (const entry of this.hands) {
      const { pairIdx, isLeft, group, grout, primary, secondary, highlight, jewel } = entry;
      const targetK = evaluateChoreography(this.currentChoreo, pairIdx, isLeft, sync);
      const k =
        this.choreoBlend < 1
          ? blendKinematics(
              evaluateChoreography(this.prevChoreo, pairIdx, isLeft, sync),
              targetK,
              this.choreoBlend,
            )
          : targetK;

      // Stationary pair station OUTSIDE the turntable (R = 562 -> fingertips around R = 418..438)
      const pairBaseDeg = pairIdx * (360 / PAIR_COUNT);
      const halfPairSepDeg = 7.4 + k.pairGapDeltaDeg * 0.45;
      const localThetaDeg = pairBaseDeg + (isLeft ? halfPairSepDeg : -halfPairSepDeg);

      let proximityBoost = 0;
      if (this.pointerActive) {
        const worldThetaRad = localThetaDeg * DEG2RAD;
        let diff = Math.abs(worldThetaRad - this.pointerAngleRad) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.58) {
          proximityBoost = Math.pow(1 - diff / 0.58, 2);
        }
      }

      if (proximityBoost > 0.01) {
        k.reach += proximityBoost * 7;
        k.splay = clamp(k.splay + proximityBoost * 0.42, -0.45, 1.45);
        k.wristTwist = clamp(k.wristTwist + proximityBoost * 0.08, 0.78, 1.09);
      }

      const thetaRad = localThetaDeg * DEG2RAD;
      // Anchored OUTSIDE the R=390 turntable rim so fingertips dance right around R=412..442!
      const wristR = 562 - k.reach;
      const wx = Math.cos(thetaRad) * wristR;
      const wy = Math.sin(thetaRad) * wristR;

      const mirrorTilt = isLeft ? -k.wristTiltDeg : k.wristTiltDeg;
      const rotDeg = localThetaDeg - 90 + mirrorTilt;
      const baseScale = 1.02;
      const scaleX = (isLeft ? -1 : 1) * baseScale * k.wristTwist;
      const scaleY = baseScale * k.palmStretch;

      group.setAttribute(
        'transform',
        `translate(${fmt(wx)}, ${fmt(wy)}) rotate(${fmt(rotDeg)}) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
      );

      const mosaic = buildMosaicHandPaths(k);
      grout.setAttribute('d', mosaic.grout);
      primary.setAttribute('d', mosaic.primary);
      secondary.setAttribute('d', mosaic.secondary);
      highlight.setAttribute('d', mosaic.highlight);
      jewel.setAttribute('d', mosaic.jewel);

      // Jewel center diamond & ring fingertip shimmer subtly on musical melody chimes
      const glow = sync.pairGlow[pairIdx] ?? 0;
      jewel.style.filter = glow > 0.15 ? `brightness(${(1 + glow * 0.28).toFixed(2)})` : '';
    }

    // Beat-synchronized vinyl rings inside the turntable platter + subtle outer dance halo
    const outerR = 340 + sync.kickPulse * 10 + sync.melodyPulse * 4;
    const innerR = 280 + sync.kickPulse * 7 + sync.accentPulse * 4;
    this.pulseRingOuter.setAttribute('r', fmt(outerR));
    this.pulseRingOuter.setAttribute(
      'stroke-opacity',
      (0.28 + sync.kickPulse * 0.45 + sync.melodyPulse * 0.16).toFixed(2),
    );
    this.pulseRingInner.setAttribute('r', fmt(innerR));
    this.pulseRingInner.setAttribute(
      'stroke-opacity',
      (0.28 + sync.accentPulse * 0.42 + sync.kickPulse * 0.2).toFixed(2),
    );

    if (this.outerHalo) {
      this.outerHalo.setAttribute('r', fmt(404 + sync.kickPulse * 7));
      this.outerHalo.setAttribute('stroke-opacity', (0.22 + sync.kickPulse * 0.34).toFixed(2));
    }

    this.callbacks.onPulse?.(sync);
  }
}
