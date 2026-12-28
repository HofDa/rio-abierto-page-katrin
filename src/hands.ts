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
  reach: number; // radial inward shift (0..30)
  pairGapDeltaDeg: number; // narrows or widens pair separation
  swayDeg: number; // lateral circumferential drift
  wristTiltDeg: number; // rotation around wrist while still pointing inward (-18..+18)
  splay: number; // -0.25..+1.0 finger spread
  fingerBend: [number, number, number, number, number]; // pinky, ring, middle, index, thumb (radians)
  fingerExtend: [number, number, number, number, number]; // length scale 0.84..1.05
  pulseIntensity: number; // 0..1 for subtle vinyl energy rings
}

// Anatomical specifications for a graceful Right Hand (palm facing up, pointing -Y)
// Pinky is on -X (inner side of pair), Thumb is on +X (outer side of pair)
const FINGER_SPECS: readonly FingerSpec[] = [
  // 0: Pinky — slender, naturally curved
  { baseX: -18.5, baseY: -52.5, angleDeg: -96.5, len: 48, rBase: 4.3, rMid: 3.6, rTip: 2.7, splayWeight: -0.95 },
  // 1: Ring
  { baseX: -7.0, baseY: -59.2, angleDeg: -92.4, len: 64, rBase: 5.0, rMid: 4.2, rTip: 3.1, splayWeight: -0.35 },
  // 2: Middle — tallest, central anchor
  { baseX: 4.8, baseY: -61.8, angleDeg: -88.8, len: 71, rBase: 5.3, rMid: 4.5, rTip: 3.3, splayWeight: 0.1 },
  // 3: Index
  { baseX: 16.5, baseY: -57.2, angleDeg: -84.2, len: 63, rBase: 5.1, rMid: 4.3, rTip: 3.2, splayWeight: 0.72 },
  // 4: Thumb — fuller organic opposition from thenar mound
  { baseX: 22.8, baseY: -24.5, angleDeg: -45.5, len: 45, rBase: 6.7, rMid: 5.4, rTip: 3.9, splayWeight: 1.15 },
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
  const baseAngle = (spec.angleDeg + splay * spec.splayWeight * 6.0) * DEG2RAD;
  const len = spec.len * extend;

  const p0x = spec.baseX;
  const p0y = spec.baseY;

  const a1 = baseAngle + bendRad * 0.42;
  const p1x = p0x + Math.cos(a1) * (len * 0.54);
  const p1y = p0y + Math.sin(a1) * (len * 0.54);

  const a2 = baseAngle + bendRad;
  const p2x = p1x + Math.cos(a2) * (len * 0.46);
  const p2y = p1y + Math.sin(a2) * (len * 0.46);

  // Left normal = (sin a, -cos a), Right normal = (-sin a, cos a)
  const nl0x = Math.sin(baseAngle);
  const nl0y = -Math.cos(baseAngle);
  const nl1x = Math.sin(a1);
  const nl1y = -Math.cos(a1);
  const nl2x = Math.sin(a2);
  const nl2y = -Math.cos(a2);

  const tx2 = Math.cos(a2);
  const ty2 = Math.sin(a2);

  const l0 = { x: p0x + nl0x * spec.rBase, y: p0y + nl0y * spec.rBase };
  const l1 = { x: p1x + nl1x * spec.rMid, y: p1y + nl1y * spec.rMid };
  const l2 = { x: p2x + nl2x * spec.rTip, y: p2y + nl2y * spec.rTip };

  const r0 = { x: p0x - nl0x * spec.rBase, y: p0y - nl0y * spec.rBase };
  const r1 = { x: p1x - nl1x * spec.rMid, y: p1y - nl1y * spec.rMid };
  const r2 = { x: p2x - nl2x * spec.rTip, y: p2y - nl2y * spec.rTip };

  const tipPush = spec.rTip * 1.48;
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

  // Forearm cuff extends to y = +54 so it always stays cleanly tucked under the outer vinyl rim
  const silhouette = [
    // Start at left forearm edge & sweep gracefully through wrist & fuller hypothenar palm curve to pinky base
    `M -15.5 54`,
    `L -13.4 4`,
    `C -14.2 -13 -25.2 -29 -23.8 -46`,
    `Q -23.4 -50 ${fmt(pinky.l0.x)} ${fmt(pinky.l0.y)}`,

    // Pinky up -> rounded tip -> down
    `Q ${fmt(pinky.l1.x)} ${fmt(pinky.l1.y)} ${fmt(pinky.l2.x)} ${fmt(pinky.l2.y)}`,
    `C ${fmt(pinky.tipCtrlL.x)} ${fmt(pinky.tipCtrlL.y)} ${fmt(pinky.tipCtrlR.x)} ${fmt(pinky.tipCtrlR.y)} ${fmt(pinky.r2.x)} ${fmt(pinky.r2.y)}`,
    `Q ${fmt(pinky.r1.x)} ${fmt(pinky.r1.y)} ${fmt(pinky.r0.x)} ${fmt(pinky.r0.y)}`,

    // Webbing Pinky -> Ring
    `Q ${fmt(webPR.x)} ${fmt(webPR.y)} ${fmt(ring.l0.x)} ${fmt(ring.l0.y)}`,

    // Ring up -> rounded tip -> down
    `Q ${fmt(ring.l1.x)} ${fmt(ring.l1.y)} ${fmt(ring.l2.x)} ${fmt(ring.l2.y)}`,
    `C ${fmt(ring.tipCtrlL.x)} ${fmt(ring.tipCtrlL.y)} ${fmt(ring.tipCtrlR.x)} ${fmt(ring.tipCtrlR.y)} ${fmt(ring.r2.x)} ${fmt(ring.r2.y)}`,
    `Q ${fmt(ring.r1.x)} ${fmt(ring.r1.y)} ${fmt(ring.r0.x)} ${fmt(ring.r0.y)}`,

    // Webbing Ring -> Middle
    `Q ${fmt(webRM.x)} ${fmt(webRM.y)} ${fmt(middle.l0.x)} ${fmt(middle.l0.y)}`,

    // Middle up -> rounded tip -> down
    `Q ${fmt(middle.l1.x)} ${fmt(middle.l1.y)} ${fmt(middle.l2.x)} ${fmt(middle.l2.y)}`,
    `C ${fmt(middle.tipCtrlL.x)} ${fmt(middle.tipCtrlL.y)} ${fmt(middle.tipCtrlR.x)} ${fmt(middle.tipCtrlR.y)} ${fmt(middle.r2.x)} ${fmt(middle.r2.y)}`,
    `Q ${fmt(middle.r1.x)} ${fmt(middle.r1.y)} ${fmt(middle.r0.x)} ${fmt(middle.r0.y)}`,

    // Webbing Middle -> Index
    `Q ${fmt(webMI.x)} ${fmt(webMI.y)} ${fmt(index.l0.x)} ${fmt(index.l0.y)}`,

    // Index up -> rounded tip -> down
    `Q ${fmt(index.l1.x)} ${fmt(index.l1.y)} ${fmt(index.l2.x)} ${fmt(index.l2.y)}`,
    `C ${fmt(index.tipCtrlL.x)} ${fmt(index.tipCtrlL.y)} ${fmt(index.tipCtrlR.x)} ${fmt(index.tipCtrlR.y)} ${fmt(index.r2.x)} ${fmt(index.r2.y)}`,
    `Q ${fmt(index.r1.x)} ${fmt(index.r1.y)} ${fmt(index.r0.x)} ${fmt(index.r0.y)}`,

    // Deep curved thumb-index purlicue webbing
    `C 23.6 -48 22.8 -38 ${fmt(thumb.l0.x)} ${fmt(thumb.l0.y)}`,

    // Thumb up -> rounded tip -> down
    `Q ${fmt(thumb.l1.x)} ${fmt(thumb.l1.y)} ${fmt(thumb.l2.x)} ${fmt(thumb.l2.y)}`,
    `C ${fmt(thumb.tipCtrlL.x)} ${fmt(thumb.tipCtrlL.y)} ${fmt(thumb.tipCtrlR.x)} ${fmt(thumb.tipCtrlR.y)} ${fmt(thumb.r2.x)} ${fmt(thumb.r2.y)}`,
    `Q ${fmt(thumb.r1.x)} ${fmt(thumb.r1.y)} ${fmt(thumb.r0.x)} ${fmt(thumb.r0.y)}`,

    // Rounded thenar eminence (thumb mound) sweeping down to right wrist & forearm
    `C 30.2 -9 22.2 2 14.2 8`,
    `L 16.0 54`,
    `Z`,
  ].join(' ');

  // Editorial anatomical palm lines (thenar crease + transverse heart/head crease + subtle wrist line)
  const splayShift = k.splay * 2.2;
  const creases = [
    // Thenar life-line arc cradling the thumb mound
    `M ${fmt(14.5 + splayShift * 0.5)} -40.5 C 8.5 -32 6.5 -17 11.5 -5`,
    // Upper palm transverse curve beneath knuckles
    `M -16.5 -41.5 Q -1.5 -46.5 ${fmt(13.5 + splayShift * 0.4)} -41.8`,
    // Delicate secondary diagonal palm line
    `M -13.0 -31.5 Q -1.0 -35.0 7.5 -27.5`,
    // Subtle wrist fold accent
    `M -8.5 3.5 Q 0 5.5 8.8 3.2`,
  ].join(' ');

  return { silhouette, creases };
}

function evaluateChoreography(
  choreo: ChoreographyId,
  pairIdx: number,
  isLeft: boolean,
  t: number,
): HandKinematics {
  const pairPhase = (pairIdx / PAIR_COUNT) * Math.PI * 2;
  const alt = pairIdx % 2 === 0 ? 1 : -1;

  switch (choreo) {
    case 'apertura': {
      // Cascading circular breathing tide: wrists stay grounded on the spot while hands blossom & sway expressively
      const wave = Math.sin(t * 1.15 - pairPhase);
      const breath = (wave + 1) * 0.5;
      const sideOffset = isLeft ? 0 : 0.24;
      const subtle = Math.sin(t * 1.15 - pairPhase - sideOffset);

      return {
        reach: 11 + breath * 8,
        pairGapDeltaDeg: -0.25 + breath * 0.6,
        swayDeg: 0,
        wristTiltDeg: subtle * 10.5,
        splay: -0.04 + breath * 0.88,
        fingerBend: [
          Math.sin(t * 1.45 - pairPhase + 0.0) * 0.22,
          Math.sin(t * 1.45 - pairPhase + 0.35) * 0.19,
          Math.sin(t * 1.45 - pairPhase + 0.7) * 0.16,
          Math.sin(t * 1.45 - pairPhase + 1.05) * 0.19,
          Math.sin(t * 1.45 - pairPhase + 1.4) * 0.16,
        ],
        fingerExtend: [
          0.9 + breath * 0.14,
          0.92 + breath * 0.12,
          0.93 + breath * 0.11,
          0.92 + breath * 0.12,
          0.93 + breath * 0.1,
        ],
        pulseIntensity: breath,
      };
    }

    case 'corrente': {
      // Open River: liquid finger-to-finger wave and expressive wrist flow right on the spot
      const pairLead = isLeft ? 0 : 0.65;
      const flow = Math.sin(t * 1.55 - pairPhase * 2 - pairLead);
      const flow01 = (flow + 1) * 0.5;

      return {
        reach: 11 + flow01 * 7,
        pairGapDeltaDeg: Math.sin(t * 1.55 - pairPhase) * 0.35,
        swayDeg: 0,
        wristTiltDeg: Math.sin(t * 1.55 - pairPhase - pairLead) * 12.5,
        splay: 0.08 + flow01 * 0.72,
        fingerBend: [
          Math.sin(t * 2.4 - pairPhase - pairLead + 0.0) * 0.32,
          Math.sin(t * 2.4 - pairPhase - pairLead + 0.55) * 0.28,
          Math.sin(t * 2.4 - pairPhase - pairLead + 1.1) * 0.25,
          Math.sin(t * 2.4 - pairPhase - pairLead + 1.65) * 0.28,
          Math.sin(t * 2.4 - pairPhase - pairLead + 2.2) * 0.22,
        ],
        fingerExtend: [
          0.89 + 0.14 * Math.sin(t * 2.4 - pairPhase - pairLead + 0.2),
          0.91 + 0.12 * Math.sin(t * 2.4 - pairPhase - pairLead + 0.7),
          0.93 + 0.11 * Math.sin(t * 2.4 - pairPhase - pairLead + 1.2),
          0.91 + 0.12 * Math.sin(t * 2.4 - pairPhase - pairLead + 1.7),
          0.93 + 0.1 * Math.sin(t * 2.4 - pairPhase - pairLead + 2.2),
        ],
        pulseIntensity: flow01,
      };
    }

    case 'raccolta': {
      // Heart Gathering: alternating pairs lean warmly toward each other in a 3/4 waltz cradle on the spot
      const waltz = Math.sin(t * 1.05 + (alt > 0 ? 0 : Math.PI));
      const waltz01 = (waltz + 1) * 0.5;
      const shimmer = Math.sin(t * 2.1 + pairPhase);

      return {
        reach: 11 + waltz01 * 7.5,
        pairGapDeltaDeg: 0.3 - waltz01 * 0.65,
        swayDeg: 0,
        wristTiltDeg: -1.5 - waltz01 * 8.5 + shimmer * 2.4,
        splay: 0.54 - waltz01 * 0.56,
        fingerBend: [
          -0.2 * waltz01 + shimmer * 0.08,
          -0.16 * waltz01 + shimmer * 0.07,
          -0.12 * waltz01 + shimmer * 0.06,
          -0.09 * waltz01 + shimmer * 0.07,
          0.11 * waltz01 + shimmer * 0.06,
        ],
        fingerExtend: [
          0.9 + waltz01 * 0.12,
          0.92 + waltz01 * 0.11,
          0.94 + waltz01 * 0.09,
          0.92 + waltz01 * 0.1,
          0.93 + waltz01 * 0.09,
        ],
        pulseIntensity: waltz01,
      };
    }

    case 'pulsazione': {
      // Joyful Rhythmic Pulse: lively percussive wrist & finger fanning dance on the spot
      const beatPhase = t * 2.15 - (pairIdx % 4) * (Math.PI * 0.5) - (isLeft ? 0 : 0.35);
      const rawPulse = Math.sin(beatPhase) + 0.42 * Math.sin(beatPhase * 2);
      const pulse01 = clamp((rawPulse + 1.35) / 2.7, 0, 1);
      const snap = Math.pow(pulse01, 1.35);

      return {
        reach: 9 + snap * 10,
        pairGapDeltaDeg: -0.25 + snap * 0.8,
        swayDeg: 0,
        wristTiltDeg: (snap - 0.38) * 16.5,
        splay: -0.14 + snap * 1.05,
        fingerBend: [
          Math.sin(beatPhase * 1.5) * 0.25,
          Math.sin(beatPhase * 1.5 + 0.4) * 0.21,
          Math.sin(beatPhase * 1.5 + 0.8) * 0.18,
          Math.sin(beatPhase * 1.5 + 1.2) * 0.21,
          Math.sin(beatPhase * 1.5 + 1.6) * 0.26,
        ],
        fingerExtend: [
          0.86 + snap * 0.19,
          0.89 + snap * 0.16,
          0.91 + snap * 0.15,
          0.89 + snap * 0.16,
          0.9 + snap * 0.15,
        ],
        pulseIntensity: snap,
      };
    }

    case 'incontro': {
      // Open Invitation: serene unified welcoming bloom & gentle fingertip shimmer on the spot
      const calm = Math.sin(t * 0.85 - pairPhase * 0.25);
      const calm01 = (calm + 1) * 0.5;
      const micro = Math.sin(t * 1.7 + pairPhase);

      return {
        reach: 12 + calm01 * 6.5,
        pairGapDeltaDeg: 0.1 + calm01 * 0.45,
        swayDeg: 0,
        wristTiltDeg: 2.0 + calm01 * 7.5,
        splay: 0.36 + calm01 * 0.56,
        fingerBend: [
          0.08 + micro * 0.11,
          0.05 + Math.sin(t * 1.7 + pairPhase + 0.4) * 0.09,
          0.02 + Math.sin(t * 1.7 + pairPhase + 0.8) * 0.08,
          -0.03 + Math.sin(t * 1.7 + pairPhase + 1.2) * 0.09,
          -0.06 + Math.sin(t * 1.7 + pairPhase + 1.6) * 0.1,
        ],
        fingerExtend: [
          0.94 + calm01 * 0.09,
          0.95 + calm01 * 0.09,
          0.97 + calm01 * 0.08,
          0.95 + calm01 * 0.09,
          0.96 + calm01 * 0.08,
        ],
        pulseIntensity: calm01 * 0.75 + 0.15,
      };
    }
  }
}

function blendKinematics(a: HandKinematics, b: HandKinematics, t: number): HandKinematics {
  const ease = t * t * (3 - 2 * t);
  return {
    reach: lerp(a.reach, b.reach, ease),
    pairGapDeltaDeg: lerp(a.pairGapDeltaDeg, b.pairGapDeltaDeg, ease),
    swayDeg: lerp(a.swayDeg, b.swayDeg, ease),
    wristTiltDeg: lerp(a.wristTiltDeg, b.wristTiltDeg, ease),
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
    pulseIntensity: lerp(a.pulseIntensity, b.pulseIntensity, ease),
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
  onPulse?: (energy: number) => void;
}

export class TurntableHandsEngine {
  private svg: SVGSVGElement;
  private platterGroup: SVGGElement;
  private handsLayer: SVGGElement;
  private pulseRingOuter: SVGCircleElement;
  private pulseRingInner: SVGCircleElement;
  private callbacks: TurntableCallbacks;

  private hands: HandDomEntry[] = [];
  private rafId: number | null = null;
  private lastTs = 0;

  private isPlaying = true;
  private speedMode: 33 | 45 = 33;
  private reducedMotion = false;

  // Rotation & choreo state
  private platterDeg = -12;
  private spinBoostVel = 0; // deg/s impulse when switching channels or nudging
  private danceTime = 0;

  private currentChoreo: ChoreographyId = 'apertura';
  private prevChoreo: ChoreographyId = 'apertura';
  private choreoBlend = 1; // 0..1 transition progress

  // Pointer interactivity (hover proximity & turntable drag scrub)
  private pointerActive = false;
  private pointerAngleRad = 0;
  private isDragging = false;
  private dragLastAngleRad = 0;
  private dragVelocityDeg = 0;

  constructor(svg: SVGSVGElement, callbacks: TurntableCallbacks = {}) {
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

    // Render initial pose immediately (even if reduced motion is active)
    this.renderFrame(0.016);
  }

  private buildStaticVinylDetails(): void {
    const groovesLayer = this.svg.querySelector<SVGGElement>('#vinyl-grooves-layer');
    const strobeLayer = this.svg.querySelector<SVGGElement>('#strobe-dots-layer');

    if (groovesLayer) {
      const frag = document.createDocumentFragment();
      // Fine concentric vinyl record grooves across the outer vinyl dance ring (R = 270..474)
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

      // Subtle warm golden groove glint arcs that rotate visibly beneath the stationary hands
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
          arc.setAttribute('stroke', 'rgba(255, 214, 145, 0.22)');
          arc.setAttribute('stroke-width', '1.4');
          arc.setAttribute('stroke-linecap', 'round');
          frag.appendChild(arc);
        }
      });
      groovesLayer.appendChild(frag);
    }

    if (strobeLayer) {
      const frag = document.createDocumentFragment();
      // Classic precision stroboscopic platter rim dots (72 primary dots + 72 subtle inner ticks)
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

      // Subtle paired connection arc near the outer rim anchoring the handpair as one dancer
      const pairBaseDeg = pairIdx * (360 / PAIR_COUNT);
      const aStart = (pairBaseDeg - 9.5) * DEG2RAD;
      const aEnd = (pairBaseDeg + 9.5) * DEG2RAD;
      const arcR = 469;
      const pairArc = document.createElementNS(SVG_NS, 'path');
      pairArc.setAttribute(
        'd',
        `M ${fmt(Math.cos(aStart) * arcR)} ${fmt(Math.sin(aStart) * arcR)} A ${arcR} ${arcR} 0 0 1 ${fmt(Math.cos(aEnd) * arcR)} ${fmt(Math.sin(aEnd) * arcR)}`,
      );
      pairArc.setAttribute('fill', 'none');
      pairArc.setAttribute('stroke', palette.arc);
      pairArc.setAttribute('stroke-opacity', '0.68');
      pairArc.setAttribute('stroke-width', '3');
      pairArc.setAttribute('stroke-linecap', 'round');
      pairGroup.appendChild(pairArc);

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
      // Smooth tactile vinyl cue nudge when switching mixer track
      this.spinBoostVel = Math.min(this.spinBoostVel + 46, 72);
    }
    if (!this.isPlaying) {
      // Render immediately so static mode still reflects the new choreographic shape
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
    const speedFactor = this.speedMode === 45 ? 1.42 : 1.0;

    if (this.isPlaying && !this.isDragging) {
      // Gentle hypnotic turntable rotation (~1.25 RPM at 33, ~1.8 RPM at 45)
      const baseDegPerSec = this.speedMode === 45 ? 10.8 : 7.4;
      this.platterDeg = (this.platterDeg + (baseDegPerSec + this.spinBoostVel) * dt) % 360;
      this.danceTime += dt * speedFactor;
    } else if (!this.isDragging && Math.abs(this.spinBoostVel) > 0.05) {
      this.platterDeg = (this.platterDeg + this.spinBoostVel * dt) % 360;
    }

    // Smooth decay of cue-spin / scrub momentum
    this.spinBoostVel *= Math.exp(-3.4 * dt);
    if (Math.abs(this.spinBoostVel) < 0.02) this.spinBoostVel = 0;

    // Smooth cross-fade between choreographies (~0.85s)
    if (this.choreoBlend < 1) {
      this.choreoBlend = Math.min(1, this.choreoBlend + dt * 1.25);
    }

    // Apply turntable rotation to the vinyl platter & strobe rim (hands stay anchored on the spot above it)
    this.platterGroup.setAttribute('transform', `rotate(${this.platterDeg.toFixed(2)})`);

    let avgEnergy = 0;

    for (const entry of this.hands) {
      const { pairIdx, isLeft, group, silhouette, creases } = entry;
      const targetK = evaluateChoreography(this.currentChoreo, pairIdx, isLeft, this.danceTime);
      const k =
        this.choreoBlend < 1
          ? blendKinematics(
              evaluateChoreography(this.prevChoreo, pairIdx, isLeft, this.danceTime),
              targetK,
              this.choreoBlend,
            )
          : targetK;

      // Stationary pair station around the outer ring; hands dance expressively on the spot
      const pairBaseDeg = pairIdx * (360 / PAIR_COUNT);
      const halfPairSepDeg = 8.4 + k.pairGapDeltaDeg * 0.5;
      // Left hand is at +sep, Right hand is at -sep (verified polar math for inward-facing dancer)
      const localThetaDeg = pairBaseDeg + (isLeft ? halfPairSepDeg : -halfPairSepDeg) + k.swayDeg;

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
        k.reach += proximityBoost * 6.5;
        k.splay = clamp(k.splay + proximityBoost * 0.4, -0.3, 1.15);
      }

      avgEnergy += k.pulseIntensity;

      const thetaRad = localThetaDeg * DEG2RAD;
      const wristR = 468 - k.reach;
      const wx = Math.cos(thetaRad) * wristR;
      const wy = Math.sin(thetaRad) * wristR;

      // Inward pointing rotation: local -Y maps to (-cos θ, -sin θ) at rotDeg = θ - 90°
      // Mirror wristTilt for left hand so positive tilt turns both hands symmetrically outward/inward
      const mirrorTilt = isLeft ? -k.wristTiltDeg : k.wristTiltDeg;
      const rotDeg = localThetaDeg - 90 + mirrorTilt;
      const scaleX = isLeft ? -0.98 : 0.98;
      const scaleY = 0.98;

      group.setAttribute(
        'transform',
        `translate(${fmt(wx)}, ${fmt(wy)}) rotate(${fmt(rotDeg)}) scale(${scaleX}, ${scaleY})`,
      );

      const { silhouette: silPath, creases: creasePath } = buildHandPaths(k);
      silhouette.setAttribute('d', silPath);
      creases.setAttribute('d', creasePath);
    }

    avgEnergy /= this.hands.length;

    // Subtle rhythmic aura rings inside the vinyl dance floor responding to the choreography
    const outerR = 304 + avgEnergy * 10;
    const innerR = 278 + avgEnergy * 6;
    this.pulseRingOuter.setAttribute('r', fmt(outerR));
    this.pulseRingOuter.setAttribute('stroke-opacity', (0.26 + avgEnergy * 0.34).toFixed(2));
    this.pulseRingInner.setAttribute('r', fmt(innerR));
    this.pulseRingInner.setAttribute('stroke-opacity', (0.3 + avgEnergy * 0.38).toFixed(2));

    this.callbacks.onPulse?.(avgEnergy);
  }
}
