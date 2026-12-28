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
  reach: number; // radial beat pulse (5..26) while wrist stays anchored at rim
  pairGapDeltaDeg: number; // subtle breathing inside the pair (-1.2..+1.8)
  wristTiltDeg: number; // expressive wrist dance sweep (-24..+28)
  wristTwist: number; // 3D pronation/supination illusion (0.78..1.08)
  palmStretch: number; // subtle palm cupping vs lengthening (0.90..1.08)
  splay: number; // -0.45..+1.35 finger opening/closing
  fingerBend: [number, number, number, number, number]; // pinky, ring, middle, index, thumb (radians)
  fingerExtend: [number, number, number, number, number]; // curl/unfurl foreshortening (0.58..1.12)
}

// Anatomical specifications for a graceful Right Hand (palm facing up, pointing -Y)
// Pinky is on -X (inner side of pair), Thumb is on +X (outer side of pair)
const FINGER_SPECS: readonly FingerSpec[] = [
  // 0: Pinky — slender, naturally curved
  { baseX: -18.5, baseY: -52.5, angleDeg: -96.5, len: 49, rBase: 4.3, rMid: 3.6, rTip: 2.7, splayWeight: -1.05 },
  // 1: Ring
  { baseX: -7.0, baseY: -59.2, angleDeg: -92.4, len: 65, rBase: 5.0, rMid: 4.2, rTip: 3.1, splayWeight: -0.38 },
  // 2: Middle — tallest, central anchor
  { baseX: 4.8, baseY: -61.8, angleDeg: -88.8, len: 72, rBase: 5.3, rMid: 4.5, rTip: 3.3, splayWeight: 0.1 },
  // 3: Index
  { baseX: 16.5, baseY: -57.2, angleDeg: -84.2, len: 64, rBase: 5.1, rMid: 4.3, rTip: 3.2, splayWeight: 0.78 },
  // 4: Thumb — fuller organic opposition from thenar mound
  { baseX: 22.8, baseY: -24.5, angleDeg: -45.5, len: 46, rBase: 6.7, rMid: 5.4, rTip: 3.9, splayWeight: 1.2 },
];

// Eight warm vibrant painterly palettes — one distinct luminous hue per hand pair
const HAND_PALETTES = [
  { fill: '#FF7857', stroke: '#FFD0B8', line: '#6D1D11', arc: '#FF8566' }, // Sunlit Coral-Vermilion
  { fill: '#FFC247', stroke: '#FFE9B0', line: '#6F3F08', arc: '#FFCC5C' }, // Radiant Marigold Gold
  { fill: '#F76B8E', stroke: '#FFC7D6', line: '#6A162D', arc: '#FA7F9E' }, // Hibiscus Rose
  { fill: '#FF9844', stroke: '#FFD9B3', line: '#6E2E0A', arc: '#FFA75E' }, // Warm Tangerine
  { fill: '#FFE08A', stroke: '#FFF4D1', line: '#69440D', arc: '#FFE59E' }, // Sunlit Saffron Cream
  { fill: '#F05E50', stroke: '#FFC4BD', line: '#661812', arc: '#F57467' }, // Fiesta Terracotta
  { fill: '#FFAF38', stroke: '#FFE2AD', line: '#6B3B09', arc: '#FFBE57' }, // Golden Mango
  { fill: '#F57B72', stroke: '#FFCBC7', line: '#681D1B', arc: '#F79088' }, // Coral Blush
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

function computeFingerContour(
  spec: FingerSpec,
  splay: number,
  bendRad: number,
  extend: number,
): {
  l0: Vec2;
  l1: Vec2;
  l2: Vec2;
  r0: Vec2;
  r1: Vec2;
  r2: Vec2;
  tipCtrlL: Vec2;
  tipCtrlR: Vec2;
} {
  const baseAngle = (spec.angleDeg + splay * spec.splayWeight * 7.2) * DEG2RAD;
  const len = spec.len * extend;

  const p0x = spec.baseX;
  const p0y = spec.baseY;

  // Expressive two-joint curvature: proximal bends gently, distal curls dramatically like real fingers
  const a1 = baseAngle + bendRad * 0.36;
  const p1x = p0x + Math.cos(a1) * (len * 0.53);
  const p1y = p0y + Math.sin(a1) * (len * 0.53);

  const a2 = baseAngle + bendRad;
  const p2x = p1x + Math.cos(a2) * (len * 0.47);
  const p2y = p1y + Math.sin(a2) * (len * 0.47);

  // Left normal = (sin a, -cos a), Right normal = (-sin a, cos a)
  const nl0x = Math.sin(baseAngle);
  const nl0y = -Math.cos(baseAngle);
  const nl1x = Math.sin(a1);
  const nl1y = -Math.cos(a1);
  const nl2x = Math.sin(a2);
  const nl2y = -Math.cos(a2);

  const tx2 = Math.cos(a2);
  const ty2 = Math.sin(a2);

  // Slightly fuller rounded tip when foreshortened/curled toward the viewer
  const curlFullness = 1 + Math.max(0, 0.9 - extend) * 0.45;

  const l0 = { x: p0x + nl0x * spec.rBase, y: p0y + nl0y * spec.rBase };
  const l1 = { x: p1x + nl1x * spec.rMid, y: p1y + nl1y * spec.rMid };
  const l2 = { x: p2x + nl2x * spec.rTip * curlFullness, y: p2y + nl2y * spec.rTip * curlFullness };

  const r0 = { x: p0x - nl0x * spec.rBase, y: p0y - nl0y * spec.rBase };
  const r1 = { x: p1x - nl1x * spec.rMid, y: p1y - nl1y * spec.rMid };
  const r2 = { x: p2x - nl2x * spec.rTip * curlFullness, y: p2y - nl2y * spec.rTip * curlFullness };

  const tipPush = spec.rTip * 1.5 * curlFullness;
  const tipCtrlL = { x: l2.x + tx2 * tipPush, y: l2.y + ty2 * tipPush };
  const tipCtrlR = { x: r2.x + tx2 * tipPush, y: r2.y + ty2 * tipPush };

  return { l0, l1, l2, r0, r1, r2, tipCtrlL, tipCtrlR };
}

/**
 * Generates a single seamless closed anatomical Bézier silhouette for a hand
 * plus delicate editorial palm crease lines.
 */
function buildHandPaths(k: HandKinematics): { silhouette: string; creases: string } {
  const f = FINGER_SPECS.map((spec, idx) =>
    computeFingerContour(spec, k.splay, k.fingerBend[idx], k.fingerExtend[idx]),
  );

  const [pinky, ring, middle, index, thumb] = f;

  // Webbing control points between adjacent fingers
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

  // Forearm cuff extends to y = +58 so it always stays cleanly tucked under the outer vinyl rim
  const silhouette = [
    `M -15.5 58`,
    `L -13.4 4`,
    `C -14.2 -13 -25.2 -29 -23.8 -46`,
    `Q -23.4 -50 ${fmt(pinky.l0.x)} ${fmt(pinky.l0.y)}`,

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

    // Deep curved thumb-index purlicue webbing
    `C 23.6 -48 22.8 -38 ${fmt(thumb.l0.x)} ${fmt(thumb.l0.y)}`,

    // Thumb
    `Q ${fmt(thumb.l1.x)} ${fmt(thumb.l1.y)} ${fmt(thumb.l2.x)} ${fmt(thumb.l2.y)}`,
    `C ${fmt(thumb.tipCtrlL.x)} ${fmt(thumb.tipCtrlL.y)} ${fmt(thumb.tipCtrlR.x)} ${fmt(thumb.tipCtrlR.y)} ${fmt(thumb.r2.x)} ${fmt(thumb.r2.y)}`,
    `Q ${fmt(thumb.r1.x)} ${fmt(thumb.r1.y)} ${fmt(thumb.r0.x)} ${fmt(thumb.r0.y)}`,

    // Rounded thenar eminence sweeping to right wrist & forearm
    `C 30.2 -9 22.2 2 14.2 8`,
    `L 16.0 58`,
    `Z`,
  ].join(' ');

  const splayShift = k.splay * 2.4;
  const cupBend = (1 - k.fingerExtend[2]) * 9;
  const creases = [
    `M ${fmt(14.5 + splayShift * 0.5)} -40.5 C ${fmt(8.2 - cupBend * 0.4)} -32 6.5 -17 11.5 -5`,
    `M -16.5 -41.5 Q -1.5 ${fmt(-46.5 - cupBend * 0.5)} ${fmt(13.5 + splayShift * 0.4)} -41.8`,
    `M -13.0 -31.5 Q -1.0 ${fmt(-35.0 - cupBend * 0.4)} 7.5 -27.5`,
    `M -8.5 3.5 Q 0 5.5 8.8 3.2`,
  ].join(' ');

  return { silhouette, creases };
}

/**
 * Five deeply expressive, beat-synchronized Rio Abierto hand-pair dance choreographies.
 * Every hand stays grounded at its fixed station on the outer ring, pointing generally toward
 * the middle, while dancing expressively with wrist flourishes, 3/4 turns, lotus curls/blooms,
 * mudra ripples, and Left/Right dialogue in tight lockstep with the music.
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
      // 01 Opening Lotus — breathes in a circular tide, bursts open on every frame-drum kick,
      // and ripples delicately on every kalimba chime!
      const wavePhase = b * Math.PI * 0.5 - pairPhase;
      const tide = (Math.sin(wavePhase) + 1) * 0.5;
      const lrLead = isLeft ? 0 : 0.45;
      const sway = Math.sin(b * Math.PI * 0.5 - pairPhase - lrLead);

      // Dramatic lotus bud <-> radiant open blossom on the beat
      const bloom = clamp(tide * 0.48 + kick * 0.52 + glow * 0.35, 0, 1.15);
      const flare = accent * (isLeft ? 1 : -0.7);

      // Expressive flamenco-somatic finger cascade (pinky -> thumb)
      const fWave = (idx: number) =>
        Math.sin(b * Math.PI - pairPhase - lrLead + idx * 0.65) * 0.34 + flare * 0.14;

      // Middle & ring curl deeper between beats for an authentic graceful dancer hand silhouette
      const ext = (idx: number, curlDepth: number) =>
        clamp(1 - curlDepth * (1 - bloom) + glow * 0.08 + Math.sin(b * Math.PI + idx * 0.7 - pairPhase) * 0.07, 0.62, 1.1);

      return {
        reach: 7 + bloom * 15 + kick * 5,
        pairGapDeltaDeg: -0.6 + bloom * 1.6,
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
          ext(0, 0.22), // Pinky stays gracefully lifted
          ext(1, 0.34), // Ring curls tender
          ext(2, 0.32), // Middle curls tender
          ext(3, 0.2),  // Index leads gracefully
          ext(4, 0.18), // Thumb opposes softly
        ],
      };
    }

    case 'corrente': {
      // 02 Open River (6/8 Flamenco Floreo) — continuous liquid wrist spiral + dramatic S-curve
      // abanico finger wave with Left-Right call-and-response flowing around the circle!
      const phase = b * Math.PI * 0.667 - pairPhase * 1.5 - (isLeft ? 0 : Math.PI * 0.55);
      const spiral = Math.sin(phase);
      const spiralCos = Math.cos(phase);
      const flow01 = (spiral + 1) * 0.5;

      // Iconic undulating mudra ripple traveling from pinky through thumb
      const ripple = (idx: number) => Math.sin(b * Math.PI * 1.333 - pairPhase - (isLeft ? 0 : 0.9) + idx * 0.85);

      return {
        reach: 8 + flow01 * 11 + kick * 6 + glow * 4,
        pairGapDeltaDeg: spiralCos * 0.85,
        wristTiltDeg: clamp(spiral * 22 + accent * (isLeft ? 8 : -8), -18, 28),
        // Pronounced 3/4 forearm turn illusion as the hand spirals like water!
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
      // 03 Heart Gathering (3/4 Waltz) — alternating pairs embrace inward on beat 1 (cradling warmth)
      // then lift and blossom outward on beats 2 & 3 with lyrical thumb-middle mudra curves!
      const barRad = sync.barPhase * Math.PI * 2;
      const waltzWave = Math.sin(barRad + (alt > 0 ? 0 : Math.PI));
      const embrace = (waltzWave + 1) * 0.5;
      const lift = accent * 0.85;
      const sideBreath = Math.sin(barRad * 2 + (isLeft ? 0 : 0.45));

      // Cupped heart mudra during embrace, graceful floral release on waltz lift
      const mudra = embrace * (1 - lift * 0.55);

      return {
        reach: 8 + embrace * 10 + kick * 6.5 + glow * 3.5,
        pairGapDeltaDeg: 0.7 - mudra * 1.5 + lift * 0.8,
        // Cradles gently toward pair centerline on embrace, opens gracefully on beat 2 & 3!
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
      // 04 Joyful Circle Pulse (114 BPM) — infectious celebratory percussion dance!
      // Hands bounce boldly on the bass drum, answer Left-vs-Right on every conga slap,
      // and snap between tight rhythmic curls and sunburst jazz-hand flourishes!
      const isLeftTurn = Math.floor(b) % 2 === 0;
      const myAnswer = (isLeft ? isLeftTurn : !isLeftTurn) ? accent : accent * 0.35;
      const partnerAnswer = (isLeft ? !isLeftTurn : isLeftTurn) ? accent : 0;

      const bounce = clamp(kick * 0.95 + myAnswer * 0.75 + glow * 0.4, 0, 1.25);
      const grooveSwing = Math.sin(b * Math.PI - (pairIdx % 4) * (Math.PI * 0.5) - (isLeft ? 0 : 0.7));

      // Dynamic expressive finger snapping: curl tight between hits, explode wide on every beat!
      const fPulse = (offset: number) =>
        Math.sin(b * Math.PI * 2 + offset - pairPhase) * 0.28 + (myAnswer - partnerAnswer) * 0.26;

      return {
        reach: 6 + kick * 13 + myAnswer * 8 + glow * 3,
        pairGapDeltaDeg: -0.7 + kick * 1.4 + myAnswer * 1.1,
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
          clamp(0.74 + bounce * 0.32, 0.64, 1.11), // Pinky pops bright on beats
          clamp(0.62 + bounce * 0.42, 0.58, 1.1),
          clamp(0.65 + bounce * 0.4, 0.6, 1.11),
          clamp(0.75 + bounce * 0.32, 0.65, 1.11), // Index pops bright
          clamp(0.78 + bounce * 0.26, 0.68, 1.08),
        ],
      };
    }

    case 'incontro': {
      // 05 Open Invitation (76 BPM) — deeply expressive slow somatic dance:
      // All 8 pairs breathe together in a sweeping 2-bar opening gesture, with tender mudra
      // waves and luminous individual fingertip ripples following every marimba note.
      const phrase = sync.phraseBreath;
      const sway = Math.sin(b * Math.PI * 0.5 - pairPhase * 0.35 - (isLeft ? 0 : 0.3));
      const shimmer = (idx: number) => Math.sin(b * Math.PI + pairPhase + idx * 0.7);
      const open = clamp(phrase * 0.72 + kick * 0.34 + glow * 0.38, 0, 1.12);

      return {
        reach: 9 + open * 11 + kick * 4,
        pairGapDeltaDeg: -0.3 + open * 1.2,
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
  silhouette: SVGPathElement;
  creases: SVGPathElement;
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
  private callbacks: TurntableCallbacks;

  private hands: HandDomEntry[] = [];
  private pairArcs: SVGPathElement[] = [];
  private rafId: number | null = null;
  private lastTs = 0;

  private isPlaying = true;
  private speedMode: 33 | 45 = 33;
  private reducedMotion = false;

  // Rotation & choreo transition state
  private platterDeg = -12;
  private spinBoostVel = 0;
  private currentChoreo: ChoreographyId = 'apertura';
  private prevChoreo: ChoreographyId = 'apertura';
  private choreoBlend = 1;

  // Pointer interactivity (hover proximity & turntable drag scrub)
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

    if (!platter || !handsLayer || !pOuter || !pInner) {
      throw new Error('Missing required turntable SVG layers');
    }

    this.platterGroup = platter;
    this.handsLayer = handsLayer;
    this.pulseRingOuter = pOuter;
    this.pulseRingInner = pInner;

    this.buildStaticVinylDetails();
    this.buildHandNodes();
    this.bindPointerInteractions();

    // Render initial pose immediately
    this.renderFrame(0.016);
  }

  private buildStaticVinylDetails(): void {
    const groovesLayer = this.svg.querySelector<SVGGElement>('#vinyl-grooves-layer');
    const strobeLayer = this.svg.querySelector<SVGGElement>('#strobe-dots-layer');

    if (groovesLayer) {
      const frag = document.createDocumentFragment();
      for (let r = 272; r <= 472; r += 5) {
        const isTrackDivider = r === 312 || r === 352 || r === 392 || r === 432;
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', '0');
        circle.setAttribute('cy', '0');
        circle.setAttribute('r', String(r));
        circle.setAttribute('fill', 'none');
        circle.setAttribute(
          'stroke',
          isTrackDivider ? 'rgba(255, 198, 122, 0.28)' : 'rgba(255, 194, 130, 0.085)',
        );
        circle.setAttribute('stroke-width', isTrackDivider ? '1.45' : '0.8');
        frag.appendChild(circle);
      }

      // Subtle warm golden groove glint arcs rotating visibly beneath the stationary hands
      const glintRadii = [295, 336, 378, 418, 452];
      glintRadii.forEach((r, idx) => {
        for (let k = 0; k < 2; k++) {
          const startDeg = idx * 38 + k * 180;
          const endDeg = startDeg + 26;
          const a0 = startDeg * DEG2RAD;
          const a1 = endDeg * DEG2RAD;
          const arc = document.createElementNS(SVG_NS, 'path');
          arc.setAttribute(
            'd',
            `M ${fmt(Math.cos(a0) * r)} ${fmt(Math.sin(a0) * r)} A ${r} ${r} 0 0 1 ${fmt(Math.cos(a1) * r)} ${fmt(Math.sin(a1) * r)}`,
          );
          arc.setAttribute('fill', 'none');
          arc.setAttribute('stroke', 'rgba(255, 214, 145, 0.24)');
          arc.setAttribute('stroke-width', '1.4');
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
        const r = 486.5;
        const cx = Math.cos(angle) * r;
        const cy = Math.sin(angle) * r;
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', fmt(cx));
        dot.setAttribute('cy', fmt(cy));
        dot.setAttribute('r', isMajor ? '2.2' : '1.25');
        dot.setAttribute(
          'fill',
          isMajor ? 'rgba(72, 26, 20, 0.78)' : 'rgba(72, 26, 20, 0.42)',
        );
        frag.appendChild(dot);
      }
      strobeLayer.appendChild(frag);
    }
  }

  private buildHandNodes(): void {
    const frag = document.createDocumentFragment();

    for (let pairIdx = 0; pairIdx < PAIR_COUNT; pairIdx++) {
      const palette = HAND_PALETTES[pairIdx % HAND_PALETTES.length];
      const pairGroup = document.createElementNS(SVG_NS, 'g');
      pairGroup.setAttribute('class', 'hand-pair-group');
      pairGroup.dataset.pair = String(pairIdx);

      // Matching luminous pair anchor arc that lights up in sync with melodic notes
      const pairBaseDeg = pairIdx * (360 / PAIR_COUNT);
      const aStart = (pairBaseDeg - 9.8) * DEG2RAD;
      const aEnd = (pairBaseDeg + 9.8) * DEG2RAD;
      const arcR = 468.5;
      const pairArc = document.createElementNS(SVG_NS, 'path');
      pairArc.setAttribute(
        'd',
        `M ${fmt(Math.cos(aStart) * arcR)} ${fmt(Math.sin(aStart) * arcR)} A ${arcR} ${arcR} 0 0 1 ${fmt(Math.cos(aEnd) * arcR)} ${fmt(Math.sin(aEnd) * arcR)}`,
      );
      pairArc.setAttribute('fill', 'none');
      pairArc.setAttribute('stroke', palette.arc);
      pairArc.setAttribute('stroke-opacity', '0.58');
      pairArc.setAttribute('stroke-width', '3');
      pairArc.setAttribute('stroke-linecap', 'round');
      pairGroup.appendChild(pairArc);
      this.pairArcs.push(pairArc);

      for (const isLeft of [true, false]) {
        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', isLeft ? 'dancing-hand hand-left' : 'dancing-hand hand-right');

        const silhouette = document.createElementNS(SVG_NS, 'path');
        silhouette.setAttribute('fill', palette.fill);
        silhouette.setAttribute('stroke', palette.stroke);
        silhouette.setAttribute('stroke-width', '1.45');
        silhouette.setAttribute('stroke-linejoin', 'round');
        silhouette.setAttribute('filter', 'url(#hand-shadow)');

        const creases = document.createElementNS(SVG_NS, 'path');
        creases.setAttribute('fill', 'none');
        creases.setAttribute('stroke', palette.line);
        creases.setAttribute('stroke-width', '1.15');
        creases.setAttribute('stroke-linecap', 'round');
        creases.setAttribute('opacity', '0.46');

        g.appendChild(silhouette);
        g.appendChild(creases);
        pairGroup.appendChild(g);

        this.hands.push({
          pairIdx,
          isLeft,
          group: g,
          silhouette,
          creases,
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
    const scale = 1000 / Math.min(rect.width, rect.height);
    return {
      r: Math.hypot(dx, dy) * scale,
      angleRad: Math.atan2(dy, dx),
    };
  }

  private bindPointerInteractions(): void {
    this.svg.addEventListener('pointermove', (ev) => {
      const { r, angleRad } = this.getPointerPolar(ev);
      this.pointerAngleRad = angleRad;
      this.pointerActive = r > 250 && r < 515;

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
      if (r >= 268 && r <= 496) {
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
      this.spinBoostVel = Math.min(this.spinBoostVel + 46, 72);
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
      // Vinyl platter spins smoothly in subtle groove tempo beneath the stationary dancing hands
      const baseDegPerSec = (sync.bpm / 88) * 9.5;
      this.platterDeg = (this.platterDeg + (baseDegPerSec + this.spinBoostVel) * dt) % 360;
    } else if (!this.isDragging && Math.abs(this.spinBoostVel) > 0.05) {
      this.platterDeg = (this.platterDeg + this.spinBoostVel * dt) % 360;
    }

    this.spinBoostVel *= Math.exp(-3.4 * dt);
    if (Math.abs(this.spinBoostVel) < 0.02) this.spinBoostVel = 0;

    if (this.choreoBlend < 1) {
      this.choreoBlend = Math.min(1, this.choreoBlend + dt * 1.35);
    }

    // Rotate vinyl platter & strobe dots beneath the stationary hands
    this.platterGroup.setAttribute('transform', `rotate(${this.platterDeg.toFixed(2)})`);

    // Pulse each hand pair's outer wrist anchor arc in sync with melodic kalimba/marimba chimes
    for (let i = 0; i < this.pairArcs.length; i++) {
      const g = sync.pairGlow[i] ?? 0;
      const arc = this.pairArcs[i];
      arc.setAttribute('stroke-width', (2.8 + g * 3.8 + sync.kickPulse * 1.1).toFixed(1));
      arc.setAttribute('stroke-opacity', (0.52 + g * 0.48).toFixed(2));
    }

    for (const entry of this.hands) {
      const { pairIdx, isLeft, group, silhouette, creases } = entry;
      const targetK = evaluateChoreography(this.currentChoreo, pairIdx, isLeft, sync);
      const k =
        this.choreoBlend < 1
          ? blendKinematics(
              evaluateChoreography(this.prevChoreo, pairIdx, isLeft, sync),
              targetK,
              this.choreoBlend,
            )
          : targetK;

      // Stationary pair station around the outer ring; hands dance expressively on the spot
      const pairBaseDeg = pairIdx * (360 / PAIR_COUNT);
      const halfPairSepDeg = 8.6 + k.pairGapDeltaDeg * 0.5;
      const localThetaDeg = pairBaseDeg + (isLeft ? halfPairSepDeg : -halfPairSepDeg);

      // Hover bloom: nearby hands respond expressively toward the pointer
      let proximityBoost = 0;
      if (this.pointerActive) {
        const worldThetaRad = localThetaDeg * DEG2RAD;
        let diff = Math.abs(worldThetaRad - this.pointerAngleRad) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.65) {
          proximityBoost = Math.pow(1 - diff / 0.65, 2);
        }
      }

      if (proximityBoost > 0.01) {
        k.reach += proximityBoost * 6;
        k.splay = clamp(k.splay + proximityBoost * 0.45, -0.45, 1.45);
        k.wristTwist = clamp(k.wristTwist + proximityBoost * 0.08, 0.78, 1.09);
      }

      const thetaRad = localThetaDeg * DEG2RAD;
      const wristR = 470 - k.reach;
      const wx = Math.cos(thetaRad) * wristR;
      const wy = Math.sin(thetaRad) * wristR;

      // Inward pointing rotation: local -Y maps to (-cos θ, -sin θ) at rotDeg = θ - 90°
      // Mirror wristTilt for left hand so both hands dance symmetrically or in choreographed dialogue
      const mirrorTilt = isLeft ? -k.wristTiltDeg : k.wristTiltDeg;
      const rotDeg = localThetaDeg - 90 + mirrorTilt;
      const scaleX = (isLeft ? -1 : 1) * 0.98 * k.wristTwist;
      const scaleY = 0.98 * k.palmStretch;

      group.setAttribute(
        'transform',
        `translate(${fmt(wx)}, ${fmt(wy)}) rotate(${fmt(rotDeg)}) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
      );

      const { silhouette: silPath, creases: creasePath } = buildHandPaths(k);
      silhouette.setAttribute('d', silPath);
      creases.setAttribute('d', creasePath);
    }

    // Beat-synchronized vinyl energy rings thump crisply on every frame-drum kick & melody note
    const outerR = 300 + sync.kickPulse * 14 + sync.melodyPulse * 5;
    const innerR = 276 + sync.kickPulse * 8 + sync.accentPulse * 4;
    this.pulseRingOuter.setAttribute('r', fmt(outerR));
    this.pulseRingOuter.setAttribute(
      'stroke-opacity',
      (0.24 + sync.kickPulse * 0.44 + sync.melodyPulse * 0.16).toFixed(2),
    );
    this.pulseRingInner.setAttribute('r', fmt(innerR));
    this.pulseRingInner.setAttribute(
      'stroke-opacity',
      (0.26 + sync.accentPulse * 0.42 + sync.kickPulse * 0.18).toFixed(2),
    );

    this.callbacks.onPulse?.(sync);
  }
}
