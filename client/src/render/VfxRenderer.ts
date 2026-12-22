// PixiJS 3D (@pixi/3d) Authentic 2007 OSRS 3D VFX Renderer:
// - Tutorial Island Bouncing Yellow 3D Hint Arrow (hint_arrow.glb)
// - Flying Arrows & Glowing Elemental Magic Strikes/Bolts (bloom-ready emissive!) + Magic Splash Smoke Clouds
// - Orbiting Golden Thieving Stun Stars above stunned players (focus-prioritized, cap 16)
// - Iconic OSRS Level-Up Fireworks! (cap 6, oldest evicted cleanly)

import {
  Container3D,
  FlatMaterial,
  Geometry3D,
  IcosahedronGeometry,
  Material3D,
  Mesh3D,
  Quaternion,
  Vector3,
} from '@pixi/3d';
import type { BaseMaterial3D } from '@pixi/3d';
import {
  GravestoneSummary,
  HintArrowState,
  Plane,
  ProjectileEvent,
  ProjectileKind,
  ProjectileKindCode,
  TICK_MS,
  WorldMapData,
  getTileHeight,
} from '../../../shared/index.js';
import { AssetLoader, WorldModelAsset } from './AssetLoader.js';
import type { TrackedPlayerVisual, HomeTeleportPhase } from './CharacterRenderer.js';
import type { TrackedNpcVisual } from './NpcRenderer.js';
import {
  RawMeshBuffers,
  buffersToGeometry3D,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  createUnlitMaterial,
  hexToLinearTuple,
  mergeRawBuffers,
} from './materials.js';

export type { HomeTeleportPhase };

interface ActiveProjectile {
  mesh: Mesh3D;
  start: Vector3;
  end: Vector3;
  arcHeight: number;
  elapsed: number;
  duration: number;
  kind: ProjectileKindCode;
  isArrow: boolean;
}

interface ActiveSplash {
  group: Container3D;
  material: Material3D;
  elapsed: number;
  duration: number;
}

interface FireworkBurst {
  group: Container3D;
  sparks: { mesh: Mesh3D; vel: Vector3 }[];
  materials: Material3D[];
  elapsed: number;
  duration: number;
}

interface StunStarRig {
  group: Container3D;
  stars: Mesh3D[];
  lastUsedFrame: number;
}

export type ActionVfxKind =
  | 'melee_slash'
  | 'melee_stab'
  | 'melee_crush'
  | 'spec_slash'
  | 'teleport'
  | 'woodcut'
  | 'mining'
  | 'fishing'
  | 'prayer'
  | 'heal'
  | 'craft';

export interface TileCoord3D {
  x: number;
  z: number;
  plane: Plane;
}

export interface GroundMarkerDef {
  x: number;
  z: number;
  plane: Plane;
  color: string;
  label?: string;
}

export interface QuestBeaconTarget {
  x: number;
  z: number;
  plane: Plane;
  label?: string;
  color?: 'cyan' | 'gold';
}

export interface HintArrowWorldTarget {
  x: number;
  y: number;
  z: number;
  plane: Plane;
  label?: string;
}

export interface TileIndicatorsConfig {
  enabled: boolean;
  trueTile: boolean;
  destinationTile: boolean;
  hoverTile: boolean;
}

interface TileOutlineVisual {
  mesh: Mesh3D | null;
  material: FlatMaterial;
  borderRgb: [number, number, number];
  borderAlpha: number;
  fillAlpha: number;
  yLift: number;
  lastKey: string;
}

interface ActiveActionBurst {
  group: Container3D;
  kind: ActionVfxKind;
  parts: { mesh: Mesh3D; vel: Vector3; spin: number }[];
  material: Material3D;
  baseAlpha: number;
  elapsed: number;
  duration: number;
  baseYaw: number;
}

interface HomeTeleportRitual {
  entityId: number;
  phase: 'draw' | 'read' | 'rise';
  wx: number;
  wy: number;
  wz: number;
  yaw: number;
  phaseElapsed: number;
  totalElapsed: number;
  startedAtMs: number;
  seenInPlayers: boolean;
  lastSyncFrame: number;
  root: Container3D;
  circleGroup: Container3D;
  outerRingGroup: Container3D;
  arcs: Mesh3D[];
  sigilMesh: Mesh3D;
  bookGroup: Container3D;
  beamGroup: Container3D;
  beamOuterMesh: Mesh3D;
  beamInnerMesh: Mesh3D;
  riseRings: Mesh3D[];
  sparks: Mesh3D[];
  arcMat: Material3D;
  sigilMat: Material3D;
  bookCoverMat: Material3D;
  bookPageMat: Material3D;
  beamOuterMat: Material3D;
  beamInnerMat: Material3D;
  ringMat: Material3D;
  sparkMat: Material3D;
}

const MAX_PROJECTILES = 64;
const MAX_SPLASHES = 24;
const MAX_FIREWORKS = 6;
const MAX_ACTION_BURSTS = 24;
const MAX_STUN_RIGS = 16;
const MAX_HOME_TELEPORTS = 16;
const HOME_TP_ARC_COUNT = 16;
const HOME_TP_SPARK_COUNT = 12;
const HOME_TP_DRAW_DURATION_SEC = 2.75;
const HOME_TP_BOOK_DISSOLVE_SEC = 0.42;

const HOME_TP_PHASE_BY_ANIM: Readonly<Record<string, 'draw' | 'read' | 'rise'>> = {
  home_tp_draw: 'draw',
  home_tp_read: 'read',
  home_tp_rise: 'rise',
};

const _lookTarget = new Vector3();
const _partPos = new Vector3();
const _partQuat = new Quaternion();
const _partScale = new Vector3();

function buildQuestBeaconGeometry(): Geometry3D {
  // Single merged pure-white vertex-alpha tile border + inner halo ring + vertical upward-fading guide beam (strictly 1 DC!)
  // Tinted dynamically via questBeaconMat.baseColor to crisp cyan (#00E5FF) or gold (#FFD54F) with zero rebuild!
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  const pushTri = (
    a: [number, number, number, number],
    b: [number, number, number, number],
    c: [number, number, number, number],
    tint = 1.0
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
    col.push(
      tint, tint, tint, a[3],
      tint, tint, tint, b[3],
      tint, tint, tint, c[3]
    );
    idx.push(vBase, vBase + 1, vBase + 2);
    vBase += 3;
  };

  const pushFlatQuad = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    alpha: number,
    tint = 1.0
  ) => {
    const p0: [number, number, number, number] = [x0, y, z0, alpha];
    const p1: [number, number, number, number] = [x0, y, z1, alpha];
    const p2: [number, number, number, number] = [x1, y, z1, alpha];
    const p3: [number, number, number, number] = [x1, y, z0, alpha];
    pushTri(p0, p1, p2, tint);
    pushTri(p0, p2, p3, tint);
  };

  // 1. Crisp square RuneLite tile border frame (-0.47..+0.47 outer, -0.38..+0.38 inner) + subtle inner tile fill
  const o = 0.47;
  const inn = 0.38;
  const by = 0.08;
  pushFlatQuad(-o, -o, o, -inn, by, 0.96, 1.0); // North
  pushFlatQuad(-o, inn, o, o, by, 0.96, 1.0); // South
  pushFlatQuad(-o, -inn, -inn, inn, by, 0.96, 1.0); // West
  pushFlatQuad(inn, -inn, o, inn, by, 0.96, 1.0); // East
  pushFlatQuad(-inn, -inn, inn, inn, by - 0.005, 0.14, 1.0); // Translucent inner tile fill

  // 2. Crisp inner beacon ring (innerR=0.26, outerR=0.33, y=0.092)
  const ringSegs = 20;
  for (let i = 0; i < ringSegs; i++) {
    const a0 = (i / ringSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const p0: [number, number, number, number] = [c0 * 0.26, 0.092, s0 * 0.26, 0.82];
    const p1: [number, number, number, number] = [c1 * 0.26, 0.092, s1 * 0.26, 0.82];
    const p2: [number, number, number, number] = [c1 * 0.33, 0.092, s1 * 0.33, 0.82];
    const p3: [number, number, number, number] = [c0 * 0.33, 0.092, s0 * 0.33, 0.82];
    pushTri(p0, p2, p1, 1.0);
    pushTri(p0, p3, p2, 1.0);
  }

  // 3. Subtle vertical upward-fading guide beam (3 stacked bands -> smooth fade to 0.0!)
  const beamSegs = 14;
  const levels: readonly [number, number, number][] = [
    [0.09, 0.27, 0.36],
    [1.45, 0.2, 0.22],
    [3.3, 0.13, 0.09],
    [5.4, 0.07, 0.0],
  ];
  for (let l = 0; l < levels.length - 1; l++) {
    const [y0, r0, al0] = levels[l];
    const [y1, r1, al1] = levels[l + 1];
    for (let i = 0; i < beamSegs; i++) {
      const a0 = (i / beamSegs) * Math.PI * 2;
      const a1 = ((i + 1) / beamSegs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0: [number, number, number, number] = [c0 * r0, y0, s0 * r0, al0];
      const b1: [number, number, number, number] = [c1 * r0, y0, s1 * r0, al0];
      const t1: [number, number, number, number] = [c1 * r1, y1, s1 * r1, al1];
      const t0: [number, number, number, number] = [c0 * r1, y1, s0 * r1, al1];
      pushTri(b0, b1, t1, 1.0);
      pushTri(b0, t1, t0, 1.0);
    }
  }

  return new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  });
}

/**
 * Sleek curved crescent sword-slash ribbon sweeping around +Z forward:
 * tapers cleanly to razor tips with soft per-vertex RGBA feathering (zero opaque rectangular bar!).
 */
function buildCrescentSlashGeometry(): Geometry3D {
  const segs = 16;
  const halfSpan = (64 * Math.PI) / 180; // 128 deg graceful curved sweep
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = -halfSpan + u * (halfSpan * 2);
    const tipEnv = Math.sin(u * Math.PI);
    const width = Math.pow(tipEnv, 0.78) * 0.16;
    const rOuter = 0.74 + tipEnv * 0.06;
    const rInner = Math.max(0.46, rOuter - width);
    const yTilt = (u - 0.5) * 0.16;
    const s = Math.sin(ang);
    const c = Math.cos(ang);

    // Outer leading blade edge (crisp translucent silver-white) & inner trailing wake (fades to 0 alpha!)
    const outerAlpha = Math.pow(tipEnv, 0.65) * 0.94;
    pos.push(s * rInner, yTilt, c * rInner, s * rOuter, yTilt, c * rOuter);
    norm.push(0, 1, 0, 0, 1, 0);
    uv.push(u, 0, u, 1);
    col.push(0.86, 0.92, 1.0, 0.0, 1.0, 1.0, 1.0, outerAlpha);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = (i + 1) * 2;
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }

  return new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  });
}

/**
 * Slender crossed-ribbon forward thrust streak for `attack_stab` (feathered tail -> needle point along +Z).
 */
function buildStabStreakGeometry(): Geometry3D {
  const segs = 10;
  const zStart = 0.26;
  const zEnd = 0.98;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  const pushBladeRibbon = (vertical: boolean) => {
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const z = zStart + (zEnd - zStart) * u;
      // Slender needle envelope peaking near front tip (u ~ 0.72), zero at both ends
      const env = u < 0.72 ? Math.pow(u / 0.72, 0.85) : Math.pow((1 - u) / 0.28, 0.75);
      const halfW = env * 0.072;
      const alpha = Math.pow(u, 0.7) * Math.sin(u * Math.PI) * 0.92;
      if (vertical) {
        pos.push(0, -halfW, z, 0, 0, z, 0, halfW, z);
        norm.push(1, 0, 0, 1, 0, 0, 1, 0, 0);
      } else {
        pos.push(-halfW, 0, z, 0, 0, z, halfW, 0, z);
        norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
      uv.push(u, 0, u, 0.5, u, 1);
      col.push(0.88, 0.94, 1.0, 0.0, 1.0, 1.0, 1.0, alpha, 0.88, 0.94, 1.0, 0.0);
    }
    for (let i = 0; i < segs; i++) {
      const a = vBase + i * 3;
      const b = vBase + (i + 1) * 3;
      idx.push(a, b, b + 1, a, b + 1, a + 1);
      idx.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
    }
    vBase += (segs + 1) * 3;
  };

  pushBladeRibbon(false);
  pushBladeRibbon(true);

  return new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  });
}

/**
 * Subtle radial shockwave ring on the XZ plane for `attack_crush` downward impacts (feathered inner/outer alpha).
 */
function buildCrushImpactGeometry(): Geometry3D {
  const segs = 20;
  const rInner = 0.18;
  const rMid = 0.36;
  const rOuter = 0.54;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = u * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    pos.push(c * rInner, 0, s * rInner, c * rMid, 0.015, s * rMid, c * rOuter, 0, s * rOuter);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uv.push(u, 0, u, 0.5, u, 1);
    col.push(0.92, 0.88, 0.78, 0.0, 1.0, 0.97, 0.9, 0.82, 0.88, 0.82, 0.72, 0.0);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
    idx.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
  }

  return new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  });
}

function buildGravestoneMonumentGeometries(): {
  stoneGeo: Geometry3D;
  auraGeo: Geometry3D;
  wispsGeo: Geometry3D;
} {
  // 1. Compact Authentic OSRS Medieval Gravestone (~0.58x knee-to-waist proportions: ~0.54m x 0.36m plinth, ~0.845m tall!)
  const stoneParts: RawMeshBuffers[] = [
    // Lower weathered stone plinth with mossy footing tint (y = 0.000..0.085)
    createPrimitiveBuffers('cube', {
      width: 0.54,
      height: 0.085,
      depth: 0.36,
      ty: 0.0425,
      hex: '#4A5252',
      topLift: 0.08,
      bottomDarken: 0.2,
    }),
    // Upper stepped plinth (y = 0.085..0.160)
    createPrimitiveBuffers('cube', {
      width: 0.44,
      height: 0.075,
      depth: 0.27,
      ty: 0.1225,
      hex: '#5D646D',
      topLift: 0.1,
      bottomDarken: 0.16,
    }),
    // Main carved headstone slab (y = 0.160..0.660, subtle weathered graveyard lean)
    createPrimitiveBuffers('cube', {
      width: 0.35,
      height: 0.5,
      depth: 0.115,
      ty: 0.41,
      rz: 0.024,
      hex: '#6E7680',
      topLift: 0.14,
      bottomDarken: 0.16,
    }),
    // Gothic arched crown (beveled shoulder + pointed finial cap, peak ~0.845m)
    createPrimitiveBuffers('cube', {
      width: 0.26,
      height: 0.1,
      depth: 0.11,
      ty: 0.69,
      rz: 0.024,
      hex: '#78808A',
      topLift: 0.14,
      bottomDarken: 0.12,
    }),
    createPrimitiveBuffers('cone', {
      radius: 0.105,
      height: 0.12,
      radialSegments: 4,
      ty: 0.785,
      ry: Math.PI * 0.25,
      rz: 0.024,
      hex: '#828B96',
    }),
    // Side carved pilasters framing the tablet
    createPrimitiveBuffers('cube', {
      width: 0.048,
      height: 0.48,
      depth: 0.132,
      tx: -0.175,
      ty: 0.4,
      rz: 0.024,
      hex: '#596068',
    }),
    createPrimitiveBuffers('cube', {
      width: 0.048,
      height: 0.48,
      depth: 0.132,
      tx: 0.175,
      ty: 0.4,
      rz: 0.024,
      hex: '#596068',
    }),
    // Embossed Celtic Cross + Skull Crest relief on BOTH front (+Z) and back (-Z) faces
    createPrimitiveBuffers('cube', {
      width: 0.054,
      height: 0.27,
      depth: 0.142,
      ty: 0.5,
      rz: 0.024,
      hex: '#9BA4AE',
    }),
    createPrimitiveBuffers('cube', {
      width: 0.2,
      height: 0.052,
      depth: 0.142,
      ty: 0.56,
      rz: 0.024,
      hex: '#9BA4AE',
    }),
    // Central carved skull medallion
    createPrimitiveBuffers('icosahedron', {
      radius: 0.048,
      detail: 0,
      ty: 0.56,
      tz: 0.072,
      hex: '#B4BCC6',
    }),
    createPrimitiveBuffers('icosahedron', {
      radius: 0.048,
      detail: 0,
      ty: 0.56,
      tz: -0.072,
      hex: '#B4BCC6',
    }),
    // Decorative mossy stone corner block at plinth
    createPrimitiveBuffers('icosahedron', {
      radius: 0.065,
      detail: 0,
      tx: -0.2,
      ty: 0.105,
      tz: 0.13,
      hex: '#465A48',
    }),
  ];

  // 2. Compact luminous cyan/gold base rune ring (~0.38m radius) + subtle ethereal aura cone (~0.62m) (1 DC!)
  const auraPos: number[] = [];
  const auraNorm: number[] = [];
  const auraUv: number[] = [];
  const auraCol: number[] = [];
  const auraIdx: number[] = [];
  let aBase = 0;
  const cyanRgb: [number, number, number] = [0.25, 0.92, 1.0];
  const goldRgb: [number, number, number] = [1.0, 0.84, 0.31];
  hexToLinearTuple('#4CE8FF', cyanRgb);
  hexToLinearTuple('#FFD54F', goldRgb);

  const pushAuraTri = (
    a: [number, number, number, number],
    b: [number, number, number, number],
    c: [number, number, number, number],
    rgb: readonly [number, number, number]
  ) => {
    auraPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    auraNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    auraUv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
    auraCol.push(
      rgb[0], rgb[1], rgb[2], a[3],
      rgb[0], rgb[1], rgb[2], b[3],
      rgb[0], rgb[1], rgb[2], c[3]
    );
    auraIdx.push(aBase, aBase + 1, aBase + 2);
    aBase += 3;
  };

  // Compact golden-cyan ground halo ring hugging plinth (~0.32m..0.41m)
  const ringSegs = 20;
  for (let i = 0; i < ringSegs; i++) {
    const a0 = (i / ringSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const rgb = i % 2 === 0 ? cyanRgb : goldRgb;
    pushAuraTri(
      [c0 * 0.32, 0.045, s0 * 0.32, 0.78],
      [c1 * 0.41, 0.045, s1 * 0.41, 0.32],
      [c1 * 0.32, 0.045, s1 * 0.32, 0.78],
      rgb
    );
    pushAuraTri(
      [c0 * 0.32, 0.045, s0 * 0.32, 0.78],
      [c0 * 0.41, 0.045, s0 * 0.41, 0.32],
      [c1 * 0.41, 0.045, s1 * 0.41, 0.32],
      rgb
    );
  }

  // Subtle compact upward soul mist cone (~0.62m height: y = 0.08..0.68)
  const colSegs = 12;
  const colLevels: readonly [number, number, number][] = [
    [0.08, 0.28, 0.22],
    [0.38, 0.19, 0.12],
    [0.68, 0.09, 0.0],
  ];
  for (let l = 0; l < colLevels.length - 1; l++) {
    const [y0, r0, al0] = colLevels[l];
    const [y1, r1, al1] = colLevels[l + 1];
    for (let i = 0; i < colSegs; i++) {
      const a0 = (i / colSegs) * Math.PI * 2;
      const a1 = ((i + 1) / colSegs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      pushAuraTri(
        [c0 * r0, y0, s0 * r0, al0],
        [c1 * r0, y0, s1 * r0, al0],
        [c1 * r1, y1, s1 * r1, al1],
        cyanRgb
      );
      pushAuraTri(
        [c0 * r0, y0, s0 * r0, al0],
        [c1 * r1, y1, s1 * r1, al1],
        [c0 * r1, y1, s0 * r1, al1],
        cyanRgb
      );
    }
  }

  // 3. Delicate orbiting ring of 6 ethereal cyan/gold spirit motes (y = 0.22..0.76 + +-0.07 bob => 0.15..0.83m, 1 DC!)
  const wispParts: RawMeshBuffers[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const rad = 0.27 + (i % 2) * 0.08;
    wispParts.push(
      createPrimitiveBuffers('icosahedron', {
        radius: i % 2 === 0 ? 0.032 : 0.025,
        detail: 0,
        tx: Math.cos(ang) * rad,
        ty: 0.24 + (i % 3) * 0.24,
        tz: Math.sin(ang) * rad,
        hex: i % 2 === 0 ? '#68F4FF' : '#FFE066',
      })
    );
  }

  return {
    stoneGeo: buffersToGeometry3D(mergeRawBuffers(stoneParts), { quantizeNormals: false }),
    auraGeo: new Geometry3D({
      positions: new Float32Array(auraPos),
      normals: new Float32Array(auraNorm),
      uvs: new Float32Array(auraUv),
      colors: new Float32Array(auraCol),
      indices: new Uint16Array(auraIdx),
    }),
    wispsGeo: buffersToGeometry3D(mergeRawBuffers(wispParts), { quantizeNormals: false }),
  };
}

function getProjectileColor(kind: ProjectileKindCode): number {
  switch (kind) {
    case ProjectileKind.ARROW:
      return 0xb88b52;
    case ProjectileKind.WIND_STRIKE:
    case ProjectileKind.WIND_BOLT:
    case ProjectileKind.WIND_BLAST:
      return 0xeef5ff;
    case ProjectileKind.WATER_STRIKE:
    case ProjectileKind.WATER_BOLT:
    case ProjectileKind.WATER_BLAST:
      return 0x249eff;
    case ProjectileKind.EARTH_STRIKE:
    case ProjectileKind.EARTH_BOLT:
    case ProjectileKind.EARTH_BLAST:
      return 0x9b743c;
    case ProjectileKind.FIRE_STRIKE:
    case ProjectileKind.FIRE_BOLT:
    case ProjectileKind.FIRE_BLAST:
      return 0xff5214;
    case ProjectileKind.DRAGONFIRE:
      return 0xff3408;
    case ProjectileKind.CURSE:
    case ProjectileKind.TELE_BLOCK:
      return 0x9632f0;
    case ProjectileKind.BIND:
    case ProjectileKind.SNARE:
      return 0x28e26c;
    case ProjectileKind.CRUMBLE_UNDEAD:
    case ProjectileKind.TELEGRAB:
      return 0xffe248;
    case ProjectileKind.SPLASH:
      return 0x7ea8c9;
    default:
      return 0xffe600;
  }
}

function buildHollowRingBuffers(
  innerR: number,
  outerR: number,
  height: number,
  segments = 24
): RawMeshBuffers {
  const halfH = height * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number]
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let i = 0; i < 6; i++) {
      norm.push(n[0], n[1], n[2]);
      uv.push(0.5, 0.5);
      col.push(1, 1, 1, 1);
    }
  };
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const am = (a0 + a1) * 0.5;
    const cm = Math.cos(am);
    const sm = Math.sin(am);
    // Top face (+Y)
    pushQuad(
      [c0 * innerR, halfH, s0 * innerR],
      [c1 * innerR, halfH, s1 * innerR],
      [c1 * outerR, halfH, s1 * outerR],
      [c0 * outerR, halfH, s0 * outerR],
      [0, 1, 0]
    );
    // Outer band (+radial)
    pushQuad(
      [c0 * outerR, halfH, s0 * outerR],
      [c1 * outerR, halfH, s1 * outerR],
      [c1 * outerR, -halfH, s1 * outerR],
      [c0 * outerR, -halfH, s0 * outerR],
      [cm, 0, sm]
    );
    // Inner band (-radial)
    pushQuad(
      [c1 * innerR, halfH, s1 * innerR],
      [c0 * innerR, halfH, s0 * innerR],
      [c0 * innerR, -halfH, s0 * innerR],
      [c1 * innerR, -halfH, s1 * innerR],
      [-cm, 0, -sm]
    );
  }
  const vertCount = pos.length / 3;
  const indices = new Uint16Array(vertCount);
  for (let i = 0; i < vertCount; i++) indices[i] = i;
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices,
  };
}

function buildHollowRingGeometry(
  innerR: number,
  outerR: number,
  height: number,
  segments = 24
): Geometry3D {
  return buffersToGeometry3D(buildHollowRingBuffers(innerR, outerR, height, segments), {
    quantizeNormals: false,
  });
}

function buildArcSegmentGeometry(
  innerR: number,
  outerR: number,
  height: number,
  arcSpan: number,
  subSegs = 2
): Geometry3D {
  const halfH = height * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number]
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let i = 0; i < 6; i++) {
      norm.push(n[0], n[1], n[2]);
      uv.push(0.5, 0.5);
      col.push(1, 1, 1, 1);
    }
  };
  for (let i = 0; i < subSegs; i++) {
    const a0 = (i / subSegs) * arcSpan;
    const a1 = ((i + 1) / subSegs) * arcSpan;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const am = (a0 + a1) * 0.5;
    const cm = Math.cos(am);
    const sm = Math.sin(am);
    // Top face (+Y)
    pushQuad(
      [c0 * innerR, halfH, s0 * innerR],
      [c1 * innerR, halfH, s1 * innerR],
      [c1 * outerR, halfH, s1 * outerR],
      [c0 * outerR, halfH, s0 * outerR],
      [0, 1, 0]
    );
    // Outer curved face
    pushQuad(
      [c0 * outerR, halfH, s0 * outerR],
      [c1 * outerR, halfH, s1 * outerR],
      [c1 * outerR, -halfH, s1 * outerR],
      [c0 * outerR, -halfH, s0 * outerR],
      [cm, 0, sm]
    );
    // Inner curved face
    pushQuad(
      [c1 * innerR, halfH, s1 * innerR],
      [c0 * innerR, halfH, s0 * innerR],
      [c0 * innerR, -halfH, s0 * innerR],
      [c1 * innerR, -halfH, s1 * innerR],
      [-cm, 0, -sm]
    );
  }
  // Start cap (a = 0)
  pushQuad(
    [innerR, halfH, 0],
    [outerR, halfH, 0],
    [outerR, -halfH, 0],
    [innerR, -halfH, 0],
    [0, 0, -1]
  );
  // End cap (a = arcSpan)
  const ce = Math.cos(arcSpan);
  const se = Math.sin(arcSpan);
  pushQuad(
    [ce * outerR, halfH, se * outerR],
    [ce * innerR, halfH, se * innerR],
    [ce * innerR, -halfH, se * innerR],
    [ce * outerR, -halfH, se * outerR],
    [-se, 0, ce]
  );

  const vertCount = pos.length / 3;
  const indices = new Uint16Array(vertCount);
  for (let i = 0; i < vertCount; i++) indices[i] = i;
  return new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices,
    quantizeNormals: false,
  });
}

function buildHomeTpSigilGeometry(): Geometry3D {
  const parts: RawMeshBuffers[] = [];
  // Inner crisp hollow rune ring
  parts.push(buildHollowRingBuffers(0.43, 0.478, 0.018, 24));

  // Two interlocking equilateral arcane triangles forming a classic 6-point OSRS Home Teleport star
  const starR = 0.695;
  for (let tri = 0; tri < 2; tri++) {
    const baseAng = (tri * Math.PI) / 3;
    for (let e = 0; e < 3; e++) {
      const a0 = baseAng + (e * Math.PI * 2) / 3;
      const a1 = baseAng + ((e + 1) * Math.PI * 2) / 3;
      const x0 = Math.cos(a0) * starR;
      const z0 = Math.sin(a0) * starR;
      const x1 = Math.cos(a1) * starR;
      const z1 = Math.sin(a1) * starR;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      parts.push(
        createPrimitiveBuffers('cube', {
          width: len,
          height: 0.015,
          depth: 0.026,
          tx: (x0 + x1) * 0.5,
          ty: 0,
          tz: (z0 + z1) * 0.5,
          ry: Math.atan2(-dz, dx),
          hex: '#FFFFFF',
          topLift: 0,
          bottomDarken: 0,
        })
      );
    }
  }

  // 8 radial rune glyph ticks nestled between inner & outer rings
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * Math.PI) / 4;
    const r = 0.585;
    parts.push(
      createPrimitiveBuffers('cube', {
        width: 0.085,
        height: 0.014,
        depth: 0.024,
        tx: Math.cos(a) * r,
        ty: 0.002,
        tz: Math.sin(a) * r,
        ry: -a + Math.PI * 0.5,
        hex: '#FFFFFF',
        topLift: 0,
        bottomDarken: 0,
      })
    );
  }

  return buffersToGeometry3D(mergeRawBuffers(parts), { quantizeNormals: false });
}

function buildOpenSpellbookGeometries(): { coverGeo: Geometry3D; pagesGeo: Geometry3D } {
  const coverParts: RawMeshBuffers[] = [
    // Leather spine
    createPrimitiveBuffers('cube', {
      width: 0.044,
      height: 0.022,
      depth: 0.315,
      ty: 0,
      hex: '#26124E',
      topLift: 0.08,
      bottomDarken: 0.14,
    }),
    // Gold spine ribs
    createPrimitiveBuffers('cube', {
      width: 0.049,
      height: 0.026,
      depth: 0.018,
      ty: 0,
      tz: -0.095,
      hex: '#F6CA44',
      topLift: 0.1,
      bottomDarken: 0.1,
    }),
    createPrimitiveBuffers('cube', {
      width: 0.049,
      height: 0.026,
      depth: 0.018,
      ty: 0,
      tz: 0,
      hex: '#F6CA44',
      topLift: 0.1,
      bottomDarken: 0.1,
    }),
    createPrimitiveBuffers('cube', {
      width: 0.049,
      height: 0.026,
      depth: 0.018,
      ty: 0,
      tz: 0.095,
      hex: '#F6CA44',
      topLift: 0.1,
      bottomDarken: 0.1,
    }),
    // Left open cover board (tilted up outward: rz < 0 for x < 0)
    createPrimitiveBuffers('cube', {
      width: 0.215,
      height: 0.016,
      depth: 0.305,
      tx: -0.114,
      ty: 0.028,
      rz: -0.28,
      hex: '#3A1E7A',
      topLift: 0.08,
      bottomDarken: 0.16,
    }),
    // Right open cover board (tilted up outward: rz > 0 for x > 0)
    createPrimitiveBuffers('cube', {
      width: 0.215,
      height: 0.016,
      depth: 0.305,
      tx: 0.114,
      ty: 0.028,
      rz: 0.28,
      hex: '#3A1E7A',
      topLift: 0.08,
      bottomDarken: 0.16,
    }),
  ];
  // 4 ornate gold corner clasps
  const cornerSigns: [number, number][] = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  for (let i = 0; i < cornerSigns.length; i++) {
    const [sx, sz] = cornerSigns[i];
    coverParts.push(
      createPrimitiveBuffers('cube', {
        width: 0.032,
        height: 0.022,
        depth: 0.032,
        tx: sx * 0.205,
        ty: 0.056,
        tz: sz * 0.138,
        rz: sx * 0.28,
        hex: '#FFD85E',
        topLift: 0.1,
        bottomDarken: 0.1,
      })
    );
  }

  const pageParts: RawMeshBuffers[] = [
    // Center parchment gutter
    createPrimitiveBuffers('cube', {
      width: 0.038,
      height: 0.016,
      depth: 0.274,
      ty: 0.024,
      hex: '#DDD0FF',
      topLift: 0.05,
      bottomDarken: 0.08,
    }),
    // Left open glowing parchment stack
    createPrimitiveBuffers('cube', {
      width: 0.19,
      height: 0.022,
      depth: 0.276,
      tx: -0.104,
      ty: 0.044,
      rz: -0.25,
      hex: '#F6F1FF',
      topLift: 0.06,
      bottomDarken: 0.08,
    }),
    // Right open glowing parchment stack
    createPrimitiveBuffers('cube', {
      width: 0.19,
      height: 0.022,
      depth: 0.276,
      tx: 0.104,
      ty: 0.044,
      rz: 0.25,
      hex: '#F6F1FF',
      topLift: 0.06,
      bottomDarken: 0.08,
    }),
  ];
  // Glowing cyan & violet arcane rune text bands across both open pages
  const lineOffsetsZ = [-0.078, 0, 0.078];
  for (let side = -1; side <= 1; side += 2) {
    for (let li = 0; li < lineOffsetsZ.length; li++) {
      pageParts.push(
        createPrimitiveBuffers('cube', {
          width: li === 1 ? 0.125 : 0.105,
          height: 0.006,
          depth: 0.018,
          tx: side * 0.104,
          ty: 0.057,
          tz: lineOffsetsZ[li],
          rz: side * 0.25,
          hex: li === 1 ? '#7EEAFF' : '#C28CFF',
          topLift: 0,
          bottomDarken: 0,
        })
      );
    }
  }

  return {
    coverGeo: buffersToGeometry3D(mergeRawBuffers(coverParts), { quantizeNormals: false }),
    pagesGeo: buffersToGeometry3D(mergeRawBuffers(pageParts), { quantizeNormals: false }),
  };
}

function buildOpenBeamCylinderGeometry(
  rBottom: number,
  rTop: number,
  height: number,
  segments: number,
  bottomHex: number,
  topHex: number,
  alphaStops: readonly number[]
): Geometry3D {
  const rings = alphaStops.length;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const indices: number[] = [];

  const botRgb: [number, number, number] = [1, 1, 1];
  const topRgb: [number, number, number] = [1, 1, 1];
  hexToLinearTuple(bottomHex, botRgb);
  hexToLinearTuple(topHex, topRgb);

  for (let r = 0; r < rings; r++) {
    const v = r / (rings - 1);
    const y = v * height;
    const rad = rBottom + (rTop - rBottom) * v;
    const cr = botRgb[0] + (topRgb[0] - botRgb[0]) * v;
    const cg = botRgb[1] + (topRgb[1] - botRgb[1]) * v;
    const cb = botRgb[2] + (topRgb[2] - botRgb[2]) * v;
    const ca = alphaStops[r];

    for (let s = 0; s <= segments; s++) {
      const u = s / segments;
      const a = u * Math.PI * 2;
      const caCos = Math.cos(a);
      const caSin = Math.sin(a);
      pos.push(caCos * rad, y, caSin * rad);
      norm.push(caCos, 0, caSin);
      uv.push(u, v);
      col.push(cr, cg, cb, ca);
    }
  }

  const stride = segments + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < segments; s++) {
      const i0 = r * stride + s;
      const i1 = i0 + 1;
      const i2 = (r + 1) * stride + s;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  return new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(indices),
    quantizeNormals: false,
  });
}

export class VfxRenderer {
  public readonly group = new Container3D({ label: 'OSRS_VFX' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;

  // Tutorial Island / Quest Bouncing Yellow 3D Hint Arrow (always-visible depth-piercing xray pass + gold tile halo!)
  private hintState: HintArrowState | null = null;
  private hintResolvedTarget: HintArrowWorldTarget | null = null;
  private readonly hintNode: Container3D;
  private readonly hintMat: FlatMaterial;
  private readonly hintXrayMat: FlatMaterial;
  private readonly hintHaloMat: FlatMaterial;
  private readonly hintHaloMesh: Mesh3D;

  // Wave 18 3D Sculpted Medieval Gravestone Monument (lazy-built, 0 DC when player has no gravestone!)
  private gravestoneState: GravestoneSummary | null = null;
  private gravestoneSyncedAtMs = 0;
  private gravestoneNode: Container3D | null = null;
  private gravestoneWispsMesh: Mesh3D | null = null;
  private gravestoneStoneGeo: Geometry3D | null = null;
  private gravestoneAuraGeo: Geometry3D | null = null;
  private gravestoneWispsGeo: Geometry3D | null = null;
  private gravestoneStoneMat: Material3D | null = null;
  private gravestoneAuraMat: FlatMaterial | null = null;
  private gravestoneWispsMat: Material3D | null = null;

  // Shared VFX geometries & cached materials (zero per-projectile / per-stun-rig material churn!)
  private readonly arrowGeo: Geometry3D;
  private readonly orbGeo: Geometry3D;
  private readonly puffGeo: Geometry3D;
  private readonly starGeo: Geometry3D;
  private readonly sparkGeo: Geometry3D;
  private readonly slashGeo: Geometry3D;
  private readonly stabGeo: Geometry3D;
  private readonly crushRingGeo: Geometry3D;
  private readonly ringGeo: Geometry3D;
  private readonly homeTpArcGeo: Geometry3D;
  private readonly homeTpSigilGeo: Geometry3D;
  private readonly homeTpBookCoverGeo: Geometry3D;
  private readonly homeTpBookPagesGeo: Geometry3D;
  private readonly homeTpBeamOuterGeo: Geometry3D;
  private readonly homeTpBeamInnerGeo: Geometry3D;
  private readonly projMatCache = new Map<ProjectileKindCode, BaseMaterial3D>();
  private readonly stunStarMat: Material3D;

  private readonly projectiles: ActiveProjectile[] = [];
  private readonly splashes: ActiveSplash[] = [];
  private readonly fireworks: FireworkBurst[] = [];
  private readonly actionBursts: ActiveActionBurst[] = [];
  private readonly stunRigs = new Map<number, StunStarRig>();
  private readonly homeTeleports = new Map<number, HomeTeleportRitual>();
  private readonly lastPlayerAnimKey = new Map<number, string>();
  private readonly lastPlayerPos = new Map<number, { x: number; z: number; plane: number }>();
  private readonly recentTeleportCastMs = new Map<number, number>();
  private readonly recentHomeTpRiseMs = new Map<number, number>();
  private readonly seenPlayerIds = new Set<number>();
  // RuneLite 3D Terrain-Conforming Tile Outline Indicators (True Tile cyan, Destination gold, Hover subtle white)
  private tileIndConfig: TileIndicatorsConfig = {
    enabled: true,
    trueTile: true,
    destinationTile: true,
    hoverTile: true,
  };
  private readonly trueTileOutline: TileOutlineVisual;
  private readonly destTileOutline: TileOutlineVisual;
  private readonly hoverTileOutline: TileOutlineVisual;

  // Wave 15 RuneLite 3D Plugins (0 DC when idle, strictly <= 3 DC total when ALL 3 active!)
  private groundMarkers: readonly GroundMarkerDef[] = [];
  private groundMarkerBorderWidthPx = 2; // 1..4 px-equivalent (default 2 -> 0.075m)
  private groundMarkerFillOpacity = 0.16; // 0.0..0.50 (default 16%)
  private groundMarkersDirty = false;
  private groundMarkersLastFocusX = -9999;
  private groundMarkersLastFocusZ = -9999;
  private groundMarkersMesh: Mesh3D | null = null;
  private readonly groundMarkersMat: FlatMaterial;

  private shortestPathTiles: readonly TileCoord3D[] = [];
  private shortestPathShow3d = true;
  private shortestPathColorHex = '#00E5FF';
  private shortestPathDirty = false;
  private shortestPathLastFocusX = -9999;
  private shortestPathLastFocusZ = -9999;
  private shortestPathMesh: Mesh3D | null = null;
  private readonly shortestPathMat: FlatMaterial;

  private questBeaconTarget: QuestBeaconTarget | null = null;
  private readonly questBeaconGeo: Geometry3D;
  private readonly questBeaconMat: FlatMaterial;
  private readonly questBeaconMesh: Mesh3D;

  private frameCounter = 0;
  private lastElapsedSec = 0;
  private activePlane: Plane = 0;
  private disposed = false;
  private unsubAssets: (() => void) | null = null;

  constructor(worldMap: WorldMapData, assets: AssetLoader) {
    this.worldMap = worldMap;
    this.assets = assets;

    // Hint arrow container: solid faceted golden arrow + depth-piercing xray pass so roofs/walls/trees NEVER clip it!
    this.hintMat = createUnlitMaterial({
      label: 'VFX_HintArrowMat',
      baseColor: 0xffe600,
      vertexColors: true,
      fog: false,
    });
    this.hintXrayMat = createUnlitMaterial({
      label: 'VFX_HintArrowXrayMat',
      baseColor: 0xffe600,
      vertexColors: true,
      alphaMode: 'blend',
      alpha: 0.8,
      fog: false,
    });
    this.hintXrayMat.state.depthTest = false;
    this.hintXrayMat.state.depthMask = false;

    this.hintNode = new Container3D({ label: 'Tutorial_HintArrow', visible: false, parent: this.group });
    this.populateHintArrow(this.assets.getWorldModelSync('hint_arrow'));

    // Subtle glowing golden halo ring on the Hint Arrow target tile (depth-piercing, 0 DC when idle!)
    this.hintHaloMat = createUnlitMaterial({
      label: 'VFX_HintHaloMat',
      baseColor: 0xffe042,
      vertexColors: false,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.72,
      fog: false,
    });
    this.hintHaloMat.state.depthTest = false;
    this.hintHaloMat.state.depthMask = false;
    this.ringGeo = buildHollowRingGeometry(0.46, 0.53, 0.032, 24);
    this.hintHaloMesh = new Mesh3D({
      label: 'Tutorial_HintHalo',
      geometry: this.ringGeo,
      material: this.hintHaloMat,
      castShadow: false,
      receiveShadow: false,
      visible: false,
      parent: this.group,
    });
    this.hintHaloMesh.renderOrder = 940;

    const makeTileOutline = (
      label: string,
      hex: string,
      borderAlpha: number,
      fillAlpha: number,
      yLift: number
    ): TileOutlineVisual => {
      const mat = createUnlitMaterial({
        label,
        baseColor: 0xffffff,
        vertexColors: true,
        doubleSided: true,
        alphaMode: 'blend',
        alpha: 1.0,
        fog: true,
      });
      mat.state.depthMask = false;
      const rgb: [number, number, number] = [1, 1, 1];
      hexToLinearTuple(hex, rgb);
      return {
        mesh: null,
        material: mat,
        borderRgb: rgb,
        borderAlpha,
        fillAlpha,
        yLift,
        lastKey: '',
      };
    };
    // Flush terrain-conforming hollow RuneLite tile borders (interior fill 0.0 -> zero boot-sole clipping/tinting!).
    this.trueTileOutline = makeTileOutline('RL_TrueTileMat', '#00E5FF', 0.94, 0.0, 0.014);
    this.destTileOutline = makeTileOutline('RL_DestTileMat', '#FFD54F', 0.94, 0.0, 0.016);
    this.hoverTileOutline = makeTileOutline('RL_HoverTileMat', '#FFFFFF', 0.58, 0.0, 0.012);

    // Wave 15 RuneLite Ground Markers (1 DC), Shortest Path Trail (1 DC) & Quest Helper Beacon (1 DC)
    this.groundMarkersMat = createUnlitMaterial({
      label: 'RL_GroundMarkersMat',
      baseColor: 0xffffff,
      vertexColors: true,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 1.0,
      fog: true,
    });
    this.groundMarkersMat.state.depthMask = false;

    this.shortestPathMat = createUnlitMaterial({
      label: 'RL_ShortestPathMat',
      baseColor: 0xffffff,
      vertexColors: true,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 1.0,
      fog: true,
    });
    this.shortestPathMat.state.depthMask = false;

    this.questBeaconMat = createUnlitMaterial({
      label: 'RL_QuestBeaconMat',
      baseColor: 0xffd54f,
      vertexColors: true,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 1.0,
      fog: false,
    });
    this.questBeaconMat.state.depthTest = false;
    this.questBeaconMat.state.depthMask = false;
    this.questBeaconGeo = buildQuestBeaconGeometry();
    this.questBeaconMesh = new Mesh3D({
      label: 'RL_QuestBeacon',
      geometry: this.questBeaconGeo,
      material: this.questBeaconMat,
      castShadow: false,
      receiveShadow: false,
      visible: false,
      parent: this.group,
    });
    this.questBeaconMesh.renderOrder = 930;

    this.unsubAssets = this.assets.onWorldModelLoaded((modelId, asset) => {
      if (modelId === 'hint_arrow') this.populateHintArrow(asset);
    });

    // Shared projectile & particle geometries (arrow aligned along +Z so lookAt points the tip!)
    this.arrowGeo = buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.022,
        radiusBottom: 0.028,
        height: 0.68,
        radialSegments: 5,
        rx: Math.PI * 0.5,
      })
    );
    this.orbGeo = new IcosahedronGeometry({ radius: 0.18, detail: 0 });
    this.puffGeo = new IcosahedronGeometry({ radius: 0.14, detail: 0 });
    this.starGeo = new IcosahedronGeometry({ radius: 0.085, detail: 0 });
    this.sparkGeo = new IcosahedronGeometry({ radius: 0.075, detail: 0 });
    // Sleek curved crescent slash ribbon, slender thrust streak & radial crush impact ring (zero rectangular plank!)
    this.slashGeo = buildCrescentSlashGeometry();
    this.stabGeo = buildStabStreakGeometry();
    this.crushRingGeo = buildCrushImpactGeometry();

    // Authentic 3-phase OSRS Home Teleport Ritual shared procedural geometries (shared across all players, zero leak!)
    const arcStep = (Math.PI * 2) / HOME_TP_ARC_COUNT;
    this.homeTpArcGeo = buildArcSegmentGeometry(0.72, 0.835, 0.022, arcStep - 0.042, 2);
    this.homeTpSigilGeo = buildHomeTpSigilGeometry();
    const bookGeos = buildOpenSpellbookGeometries();
    this.homeTpBookCoverGeo = bookGeos.coverGeo;
    this.homeTpBookPagesGeo = bookGeos.pagesGeo;
    this.homeTpBeamOuterGeo = buildOpenBeamCylinderGeometry(
      0.66,
      0.56,
      4.65,
      20,
      0xb678ff,
      0xe6d4ff,
      [0.85, 1.0, 0.62, 0.24, 0.0]
    );
    this.homeTpBeamInnerGeo = buildOpenBeamCylinderGeometry(
      0.34,
      0.24,
      4.45,
      16,
      0xf4ecff,
      0xffffff,
      [0.92, 1.0, 0.68, 0.25, 0.0]
    );

    // Glowing golden stun stars (vivid HDR bloom-ready emissive!)
    this.stunStarMat = createHdosPbrMaterial({
      label: 'VFX_StunStarMat',
      baseColor: 0xffe820,
      vertexColors: false,
      roughness: 0.3,
      emissiveColor: 0xffe820,
      emissiveStrength: 2.4,
    });
  }

  private populateHintArrow(asset: WorldModelAsset): void {
    const old = this.hintNode.removeChildren();
    for (let i = 0; i < old.length; i++) {
      old[i].destroy({ children: true });
    }
    for (let i = 0; i < asset.parts.length; i++) {
      const part = asset.parts[i];
      part.localMatrix.decompose(_partPos, _partQuat, _partScale);
      const solidMesh = new Mesh3D({
        label: `Tutorial_HintArrow_Solid_${i}`,
        geometry: part.geometry,
        material: this.hintMat,
        position: _partPos,
        quaternion: _partQuat,
        scale: _partScale,
        castShadow: false,
        receiveShadow: false,
      });
      this.hintNode.addChild(solidMesh);

      // Depth-piercing xray pass so roofs, walls, doors, fences, trees, or NPCs NEVER half-occlude the Hint Arrow!
      const xrayMesh = new Mesh3D({
        label: `Tutorial_HintArrow_Xray_${i}`,
        geometry: part.geometry,
        material: this.hintXrayMat,
        position: _partPos,
        quaternion: _partQuat,
        scale: _partScale,
        castShadow: false,
        receiveShadow: false,
      });
      xrayMesh.renderOrder = 950;
      this.hintNode.addChild(xrayMesh);
    }
  }

  private getProjectileMaterial(kind: ProjectileKindCode): BaseMaterial3D {
    let mat = this.projMatCache.get(kind);
    if (!mat) {
      const col = getProjectileColor(kind);
      if (kind === ProjectileKind.ARROW) {
        mat = createUnlitMaterial({
          label: `VFX_Proj_${kind}`,
          baseColor: col,
          vertexColors: false,
        });
      } else {
        // Vivid HDR emissive (3.2–4.8) clears BloomEffect threshold cleanly for crisp arcane spell halos & dragonfire!
        const isBlast =
          kind === ProjectileKind.WIND_BLAST ||
          kind === ProjectileKind.WATER_BLAST ||
          kind === ProjectileKind.EARTH_BLAST ||
          kind === ProjectileKind.FIRE_BLAST ||
          kind === ProjectileKind.TELE_BLOCK ||
          kind === ProjectileKind.DRAGONFIRE;
        const isBolt =
          kind === ProjectileKind.WIND_BOLT ||
          kind === ProjectileKind.WATER_BOLT ||
          kind === ProjectileKind.EARTH_BOLT ||
          kind === ProjectileKind.FIRE_BOLT ||
          kind === ProjectileKind.SNARE;
        const isFire =
          kind === ProjectileKind.FIRE_STRIKE ||
          kind === ProjectileKind.FIRE_BOLT ||
          kind === ProjectileKind.FIRE_BLAST ||
          kind === ProjectileKind.DRAGONFIRE;
        mat = createHdosPbrMaterial({
          label: `VFX_Proj_${kind}`,
          baseColor: isFire ? 0xff8c2c : col,
          vertexColors: false,
          roughness: 0.25,
          emissiveColor: isFire ? 0xff5a14 : col,
          emissiveStrength: isBlast ? 4.6 : isBolt ? 4.0 : 3.2,
          fog: false,
        });
      }
      this.projMatCache.set(kind, mat);
    }
    return mat;
  }

  public getVfxStats(): {
    projectiles: number;
    splashes: number;
    fireworks: number;
    stunRigs: number;
    homeTeleports: number;
    cachedProjMaterials: number;
  } {
    return {
      projectiles: this.projectiles.length,
      splashes: this.splashes.length,
      fireworks: this.fireworks.length,
      stunRigs: this.stunRigs.size,
      homeTeleports: this.homeTeleports.size,
      cachedProjMaterials: this.projMatCache.size,
    };
  }

  /**
   * Authentic 3-phase 16-tick (9.6s) OSRS Home Teleport Ritual VFX attached per entity:
   * - 'draw'  (Ticks 0–4,  3.0s): Luminous violet-white rune circle drawing clockwise around player's feet + ground spark tracer
   * - 'read'  (Ticks 5–11, 4.2s): Full pulsing rune circle + hovering open glowing mystical spellbook facing player + rising violet/cyan sparkles
   * - 'rise'  (Ticks 12–15,2.4s): Spellbook dissolves -> blazing vertical translucent violet-white ascension beam + spiraling energy rings
   * - 'clear'                   : Instant zero-leak teardown (and crisp arrival flash when arriving at destination after 'rise')
   */
  public setHomeTeleportPhase(
    entityId: number,
    wx: number,
    wy: number,
    wz: number,
    phase: HomeTeleportPhase,
    yaw?: number
  ): void {
    if (this.disposed) return;

    if (phase === 'clear') {
      const existing = this.homeTeleports.get(entityId);
      if (existing) {
        const jumpDist =
          Math.hypot(wx - existing.wx, wz - existing.wz) + Math.abs(wy - existing.wy) * 2;
        if (existing.phase === 'rise' && jumpDist > 2.5) {
          this.triggerActionVfx('teleport', wx, wy, wz, yaw ?? existing.yaw);
          this.recentHomeTpRiseMs.delete(entityId);
          this.recentTeleportCastMs.delete(entityId);
        }
        this.destroyHomeTeleportRitual(entityId);
      }
      return;
    }

    let ritual = this.homeTeleports.get(entityId);
    if (!ritual) {
      // Enforce MAX_HOME_TELEPORTS cap cleanly by evicting oldest ritual
      if (this.homeTeleports.size >= MAX_HOME_TELEPORTS) {
        let oldestId: number | null = null;
        let oldestMs = Infinity;
        for (const [id, r] of this.homeTeleports) {
          if (r.startedAtMs < oldestMs) {
            oldestMs = r.startedAtMs;
            oldestId = id;
          }
        }
        if (oldestId !== null) {
          this.destroyHomeTeleportRitual(oldestId);
        }
      }
      ritual = this.createHomeTeleportRitual(entityId, wx, wy, wz, phase, yaw ?? 0);
      this.homeTeleports.set(entityId, ritual);
    } else {
      ritual.wx = wx;
      ritual.wy = wy;
      ritual.wz = wz;
      if (yaw !== undefined) ritual.yaw = yaw;
      if (ritual.phase !== phase) {
        const wasRead = ritual.phase === 'read';
        ritual.phase = phase;
        ritual.phaseElapsed = 0;
        // Preserve visible spellbook for smooth dissolve only when transitioning out of 'read' -> 'rise'
        ritual.bookGroup.visible = phase === 'read' || (phase === 'rise' && wasRead);
      }
    }

    if (phase === 'rise') {
      this.recentHomeTpRiseMs.set(entityId, performance.now());
    }

    this.applyHomeTeleportVisuals(ritual, 0, this.lastElapsedSec);
  }

  private createHomeTeleportRitual(
    entityId: number,
    wx: number,
    wy: number,
    wz: number,
    phase: 'draw' | 'read' | 'rise',
    yaw: number
  ): HomeTeleportRitual {
    const arcMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_Arc_${entityId}`,
      baseColor: 0xd8b8ff,
      vertexColors: false,
      roughness: 0.25,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.92,
      emissiveColor: 0xba7eff,
      emissiveStrength: 2.8,
      fog: false,
    });
    arcMat.state.depthMask = false;

    const sigilMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_Sigil_${entityId}`,
      baseColor: 0xf0e4ff,
      vertexColors: false,
      roughness: 0.25,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.85,
      emissiveColor: 0xc896ff,
      emissiveStrength: 2.5,
      fog: false,
    });
    sigilMat.state.depthMask = false;

    const bookCoverMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_BookCover_${entityId}`,
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metallic: 0.15,
      alphaMode: 'blend',
      alpha: 1.0,
      emissiveColor: 0x6234cc,
      emissiveStrength: 0.65,
      fog: false,
    });

    const bookPageMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_BookPages_${entityId}`,
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.3,
      alphaMode: 'blend',
      alpha: 1.0,
      emissiveColor: 0xbda8ff,
      emissiveStrength: 2.25,
      fog: false,
    });

    const beamOuterMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_BeamOuter_${entityId}`,
      baseColor: 0xc28cff,
      vertexColors: true,
      roughness: 0.25,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.0,
      emissiveColor: 0xa45eff,
      emissiveStrength: 2.8,
      fog: false,
    });
    beamOuterMat.state.depthMask = false;

    const beamInnerMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_BeamInner_${entityId}`,
      baseColor: 0xf6f0ff,
      vertexColors: true,
      roughness: 0.22,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.0,
      emissiveColor: 0xeadcff,
      emissiveStrength: 3.6,
      fog: false,
    });
    beamInnerMat.state.depthMask = false;

    const ringMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_RiseRing_${entityId}`,
      baseColor: 0xecd8ff,
      vertexColors: false,
      roughness: 0.22,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.0,
      emissiveColor: 0xc688ff,
      emissiveStrength: 3.1,
      fog: false,
    });
    ringMat.state.depthMask = false;

    const sparkMat = createHdosPbrMaterial({
      label: `VFX_HomeTp_Spark_${entityId}`,
      baseColor: 0xe2f6ff,
      vertexColors: false,
      roughness: 0.22,
      alphaMode: 'blend',
      alpha: 0.95,
      emissiveColor: 0xaee8ff,
      emissiveStrength: 3.4,
      fog: false,
    });
    sparkMat.state.depthMask = false;

    const root = new Container3D({
      label: `VFX_HomeTp_${entityId}`,
      position: { x: wx, y: wy, z: wz },
      parent: this.group,
    });

    // 1. Ground Magical Rune Circle (16 clockwise arc wedges + inner 6-point rune star sigil)
    const circleGroup = new Container3D({
      position: { x: 0, y: 0.065, z: 0 },
      parent: root,
    });
    const outerRingGroup = new Container3D({ parent: circleGroup });
    const arcs: Mesh3D[] = [];
    const arcStep = (Math.PI * 2) / HOME_TP_ARC_COUNT;
    for (let i = 0; i < HOME_TP_ARC_COUNT; i++) {
      const m = new Mesh3D({
        geometry: this.homeTpArcGeo,
        material: arcMat,
        visible: phase !== 'draw',
        castShadow: false,
        receiveShadow: false,
        parent: outerRingGroup,
      });
      // Clockwise placement (East -> South -> West -> North) matching tracer angle!
      m.rotation.y = -i * arcStep;
      arcs.push(m);
    }

    const sigilMesh = new Mesh3D({
      geometry: this.homeTpSigilGeo,
      material: sigilMat,
      visible: phase !== 'draw',
      castShadow: false,
      receiveShadow: false,
      parent: circleGroup,
    });

    // 2. Hovering Open Glowing Mystical Spellbook (shown during 'read', dissolves cleanly in 'rise')
    const bookGroup = new Container3D({
      visible: phase === 'read',
      parent: root,
    });
    new Mesh3D({
      geometry: this.homeTpBookCoverGeo,
      material: bookCoverMat,
      castShadow: false,
      receiveShadow: false,
      parent: bookGroup,
    });
    new Mesh3D({
      geometry: this.homeTpBookPagesGeo,
      material: bookPageMat,
      castShadow: false,
      receiveShadow: false,
      parent: bookGroup,
    });

    // 3. Blazing Translucent Vertical Ascension Beam + 3 Climbing Spiraling Energy Rings (shown during 'rise')
    const beamGroup = new Container3D({
      visible: phase === 'rise',
      parent: root,
    });
    const beamOuterMesh = new Mesh3D({
      geometry: this.homeTpBeamOuterGeo,
      material: beamOuterMat,
      position: { x: 0, y: 0.04, z: 0 },
      castShadow: false,
      receiveShadow: false,
      parent: beamGroup,
    });
    const beamInnerMesh = new Mesh3D({
      geometry: this.homeTpBeamInnerGeo,
      material: beamInnerMat,
      position: { x: 0, y: 0.04, z: 0 },
      castShadow: false,
      receiveShadow: false,
      parent: beamGroup,
    });

    const riseRings: Mesh3D[] = [];
    for (let r = 0; r < 3; r++) {
      const ring = new Mesh3D({
        geometry: this.ringGeo,
        material: ringMat,
        position: { x: 0, y: 0.14 + r * 0.85, z: 0 },
        castShadow: false,
        receiveShadow: false,
        parent: beamGroup,
      });
      riseRings.push(ring);
    }

    // 4. Reusable Arcane Sparkles (ground chalk-spark tracer in 'draw', rising cyan/violet motes in 'read', vortex in 'rise')
    const sparks: Mesh3D[] = [];
    for (let s = 0; s < HOME_TP_SPARK_COUNT; s++) {
      const sp = new Mesh3D({
        geometry: this.sparkGeo,
        material: sparkMat,
        castShadow: false,
        receiveShadow: false,
        parent: root,
      });
      sparks.push(sp);
    }

    return {
      entityId,
      phase,
      wx,
      wy,
      wz,
      yaw,
      phaseElapsed: 0,
      totalElapsed: 0,
      startedAtMs: performance.now(),
      seenInPlayers: false,
      lastSyncFrame: this.frameCounter,
      root,
      circleGroup,
      outerRingGroup,
      arcs,
      sigilMesh,
      bookGroup,
      beamGroup,
      beamOuterMesh,
      beamInnerMesh,
      riseRings,
      sparks,
      arcMat,
      sigilMat,
      bookCoverMat,
      bookPageMat,
      beamOuterMat,
      beamInnerMat,
      ringMat,
      sparkMat,
    };
  }

  private destroyHomeTeleportRitual(entityId: number): void {
    const ritual = this.homeTeleports.get(entityId);
    if (!ritual) return;
    this.homeTeleports.delete(entityId);
    ritual.root.destroy({ children: true });
    ritual.arcMat.destroy();
    ritual.sigilMat.destroy();
    ritual.bookCoverMat.destroy();
    ritual.bookPageMat.destroy();
    ritual.beamOuterMat.destroy();
    ritual.beamInnerMat.destroy();
    ritual.ringMat.destroy();
    ritual.sparkMat.destroy();
  }

  private applyHomeTeleportVisuals(ritual: HomeTeleportRitual, dt: number, elapsedSec: number): void {
    ritual.phaseElapsed += dt;
    ritual.totalElapsed += dt;
    ritual.root.position.set(ritual.wx, ritual.wy, ritual.wz);

    const tPhase = ritual.phaseElapsed;
    const tAll = elapsedSec + ritual.entityId * 0.37;

    if (ritual.phase === 'draw') {
      const progress = Math.min(1, tPhase / HOME_TP_DRAW_DURATION_SEC);
      const exactIdx = progress * HOME_TP_ARC_COUNT;
      // Align arc #0 and tracer start angle directly in front of the kneeling character's sweeping right hand!
      // Front vector = (sin(yaw), cos(yaw)) => theta0 = PI/2 - yaw; sweeps clockwise (front -> right -> back -> left -> close).
      const startTheta = Math.PI * 0.5 - ritual.yaw;

      ritual.circleGroup.scale.set(1, 1, 1);
      ritual.outerRingGroup.rotation.y = ritual.yaw - Math.PI * 0.5;
      ritual.arcMat.alpha = 0.86 + Math.sin(tAll * 8.0) * 0.08;

      for (let i = 0; i < HOME_TP_ARC_COUNT; i++) {
        const seg = ritual.arcs[i];
        const segT = exactIdx - i;
        if (segT <= 0) {
          seg.visible = false;
        } else {
          seg.visible = true;
          const pop = Math.min(1, segT * 1.4);
          const ease = 1 - (1 - pop) * (1 - pop);
          const s = 0.25 + 0.75 * ease;
          seg.scale.set(s, 0.5 + 0.5 * ease, s);
        }
      }

      // Inner 6-point rune star sigil fades & scales in smoothly during the second half of drawing
      const sigilT = Math.max(0, Math.min(1, (progress - 0.28) / 0.72));
      ritual.sigilMesh.visible = sigilT > 0.01;
      const sigilEase = sigilT * (2 - sigilT);
      ritual.sigilMesh.scale.set(0.35 + 0.65 * sigilEase, 1, 0.35 + 0.65 * sigilEase);
      ritual.sigilMesh.rotation.y = ritual.yaw - tPhase * 0.35;
      ritual.sigilMat.alpha = sigilEase * 0.82;

      ritual.bookGroup.visible = false;
      ritual.beamGroup.visible = false;

      // Ground spark tracer circling clockwise at the drawing tip + sizzling chalk embers!
      ritual.sparkMat.alpha = 0.96;
      const sweepRad = progress * Math.PI * 2;
      const tracerAngle = startTheta + sweepRad;
      for (let s = 0; s < HOME_TP_SPARK_COUNT; s++) {
        const sp = ritual.sparks[s];
        if (s === 0) {
          // Bright leading tracer orb at tip of circle drawing
          const rad = 0.775;
          sp.visible = true;
          sp.position.set(
            Math.cos(tracerAngle) * rad,
            0.10 + Math.sin(tAll * 22) * 0.025,
            Math.sin(tracerAngle) * rad
          );
          const sc = 1.25 + Math.sin(tAll * 26) * 0.28;
          sp.scale.set(sc, sc, sc);
          sp.rotation.y = tAll * 10;
        } else if (s <= 5) {
          // Trailing spark embers hopping off the freshly inscribed rune arc
          const trailSweep = sweepRad - s * 0.13;
          if (trailSweep < 0) {
            sp.visible = false;
          } else {
            sp.visible = true;
            const trailAng = startTheta + trailSweep;
            const hop = ((tPhase * 3.8 + s * 0.23) % 1.0);
            const rad = 0.775 + Math.sin(s * 2.1 + tAll * 6) * 0.06;
            sp.position.set(
              Math.cos(trailAng) * rad,
              0.08 + hop * 0.26 * (1 - s * 0.11),
              Math.sin(trailAng) * rad
            );
            const sc = (0.72 - s * 0.08) * (1 - hop * 0.65);
            sp.scale.set(sc, sc, sc);
            sp.rotation.y = tAll * 8 + s;
          }
        } else {
          // Gentle rising shimmer motes along already-drawn perimeter
          const segSweep = ((s - 6) / 6) * Math.PI * 2;
          if (segSweep > sweepRad) {
            sp.visible = false;
          } else {
            sp.visible = true;
            const segAng = startTheta + segSweep;
            const rise = ((tPhase * 0.75 + s * 0.19) % 1.0);
            const rad = 0.76;
            sp.position.set(Math.cos(segAng) * rad, 0.08 + rise * 0.65, Math.sin(segAng) * rad);
            const sc = 0.42 * Math.sin(rise * Math.PI);
            sp.scale.set(sc, sc, sc);
            sp.rotation.y = tAll * 5 + s;
          }
        }
      }
      return;
    }

    if (ritual.phase === 'read') {
      // Full glowing rune circle pulsing & counter-rotating smoothly on the ground
      const pulse = 0.86 + 0.14 * Math.sin(tAll * 4.5);
      ritual.circleGroup.scale.set(1, 1, 1);
      ritual.outerRingGroup.rotation.y += dt * 0.34;
      ritual.arcMat.alpha = 0.90 * pulse;
      for (let i = 0; i < HOME_TP_ARC_COUNT; i++) {
        const seg = ritual.arcs[i];
        seg.visible = true;
        seg.scale.set(1, 1, 1);
      }

      ritual.sigilMesh.visible = true;
      ritual.sigilMesh.scale.set(1, 1, 1);
      ritual.sigilMesh.rotation.y -= dt * 0.48;
      ritual.sigilMat.alpha = 0.86 * (0.88 + 0.12 * Math.cos(tAll * 5.2));

      // Hovering open glowing mystical spellbook aligned to Blender home_tp_read hand cradle (y≈0.91m, fwd=+0.52m)
      // with subtle mystical flutter synced to right-hand page-turn gestures (t≈1.20–1.55s & t≈3.05–3.40s)!
      ritual.bookGroup.visible = true;
      const inT = Math.min(1, tPhase / 0.34);
      const bookScale = 1 - Math.pow(1 - inT, 3);
      const pageTurnPulse =
        (tPhase > 1.18 && tPhase < 1.56
          ? Math.sin(((tPhase - 1.18) / 0.38) * Math.PI)
          : 0) +
        (tPhase > 3.04 && tPhase < 3.42
          ? Math.sin(((tPhase - 3.04) / 0.38) * Math.PI)
          : 0);
      const bookDist = 0.52;
      const bookHoverY = 0.91 + Math.sin(tAll * 2.9) * 0.03 + pageTurnPulse * 0.025;
      ritual.bookGroup.position.set(
        Math.sin(ritual.yaw) * bookDist,
        bookHoverY,
        Math.cos(ritual.yaw) * bookDist
      );
      // Negative rx tilts the open +Y pages toward -Z (facing the player's eyes!)
      ritual.bookGroup.rotation.set(
        -0.54 + Math.sin(tAll * 2.2) * 0.04,
        ritual.yaw,
        Math.sin(tAll * 1.8) * 0.035 + pageTurnPulse * 0.08
      );
      const pageScaleBoost = 1 + pageTurnPulse * 0.045;
      ritual.bookGroup.scale.set(
        bookScale * pageScaleBoost,
        bookScale * pageScaleBoost,
        bookScale * pageScaleBoost
      );
      ritual.bookCoverMat.alpha = bookScale;
      ritual.bookPageMat.alpha = Math.min(1, bookScale * (0.9 + 0.1 * Math.sin(tAll * 7.5) + pageTurnPulse * 0.1));

      ritual.beamGroup.visible = false;

      // Rising violet & cyan arcane sparkles drifting upward from the rune circle and hovering spellbook
      ritual.sparkMat.alpha = 0.92;
      for (let s = 0; s < HOME_TP_SPARK_COUNT; s++) {
        const sp = ritual.sparks[s];
        sp.visible = true;
        const cycle = (tPhase * 0.58 + s / HOME_TP_SPARK_COUNT) % 1.0;
        const isBookSpark = s < 4;
        if (isBookSpark) {
          const ang = tAll * 2.1 + s * (Math.PI * 0.5);
          const rad = 0.16 + cycle * 0.16;
          sp.position.set(
            Math.sin(ritual.yaw) * bookDist + Math.cos(ang) * rad,
            bookHoverY + 0.06 + cycle * 0.78,
            Math.cos(ritual.yaw) * bookDist + Math.sin(ang) * rad
          );
        } else {
          const ang = (s / HOME_TP_SPARK_COUNT) * Math.PI * 2 + tAll * 0.95;
          const rad = 0.48 + 0.28 * Math.sin(s * 1.7 + cycle * Math.PI);
          sp.position.set(
            Math.cos(ang) * rad,
            0.12 + cycle * 2.05,
            Math.sin(ang) * rad
          );
        }
        const sc = 0.58 * Math.sin(cycle * Math.PI) * (0.85 + 0.15 * Math.sin(tAll * 12 + s));
        sp.scale.set(sc, sc, sc);
        sp.rotation.y = tAll * 6 + s;
        sp.rotation.x = tAll * 4 + s;
      }
      return;
    }

    // phase === 'rise' (Ticks 12–15, 2.4s):
    // Spellbook dissolves -> blazing vertical translucent violet-white ascension beam + spiraling energy rings!
    const flareIn = Math.min(1, tPhase / 0.28);
    const climax = Math.min(1, tPhase / 2.4);
    const fastPulse = 0.88 + 0.12 * Math.sin(tAll * 18.0);

    // Accelerating ground rune circle concentrating energy into the ascension pillar
    const circleTighten = 1.0 - climax * 0.14;
    ritual.circleGroup.scale.set(circleTighten, 1, circleTighten);
    ritual.outerRingGroup.rotation.y += dt * (1.45 + climax * 1.8);
    ritual.arcMat.alpha = Math.min(1, 0.95 * fastPulse);
    for (let i = 0; i < HOME_TP_ARC_COUNT; i++) {
      const seg = ritual.arcs[i];
      seg.visible = true;
      seg.scale.set(1, 1, 1);
    }
    ritual.sigilMesh.visible = true;
    ritual.sigilMesh.scale.set(1, 1, 1);
    ritual.sigilMesh.rotation.y -= dt * (1.9 + climax * 2.2);
    ritual.sigilMat.alpha = Math.min(1, 0.94 * fastPulse);

    // Smooth spellbook dissolve over first 0.42s when coming from 'read'
    if (ritual.bookGroup.visible) {
      const disT = Math.min(1, tPhase / HOME_TP_BOOK_DISSOLVE_SEC);
      if (disT >= 1) {
        ritual.bookGroup.visible = false;
      } else {
        const fade = 1 - disT * disT;
        const bookDist = 0.52 * (1 - disT * 0.25);
        ritual.bookGroup.position.set(
          Math.sin(ritual.yaw) * bookDist,
          0.91 + disT * 0.58,
          Math.cos(ritual.yaw) * bookDist
        );
        ritual.bookGroup.rotation.set(-0.54 - disT * 0.4, ritual.yaw + disT * 1.8, 0);
        const s = 1 + disT * 0.28;
        ritual.bookGroup.scale.set(s, s * (1 + disT * 0.35), s);
        ritual.bookCoverMat.alpha = fade;
        ritual.bookPageMat.alpha = fade;
      }
    }

    // Blazing dual-layer vertical translucent violet-white ascension beam
    ritual.beamGroup.visible = true;
    const beamH = 0.35 + 0.65 * flareIn;
    const outerW = 0.88 + 0.16 * flareIn + 0.06 * Math.sin(tAll * 10.5) - climax * 0.12;
    const innerW = 0.78 + 0.34 * climax + 0.05 * Math.cos(tAll * 14.0);
    ritual.beamOuterMesh.scale.set(outerW, beamH, outerW);
    ritual.beamOuterMesh.rotation.y += dt * 1.9;
    ritual.beamOuterMat.alpha = Math.min(0.72, 0.46 * flareIn * fastPulse * (0.85 + 0.4 * climax));

    ritual.beamInnerMesh.scale.set(innerW, beamH, innerW);
    ritual.beamInnerMesh.rotation.y -= dt * 2.8;
    ritual.beamInnerMat.alpha = Math.min(0.85, 0.58 * flareIn * fastPulse * (0.85 + 0.45 * climax));

    // 3 spiraling hollow energy rings climbing continuously around the levitating player
    ritual.ringMat.alpha = Math.min(0.95, 0.82 * flareIn * fastPulse);
    for (let r = 0; r < ritual.riseRings.length; r++) {
      const ring = ritual.riseRings[r];
      const u = (tPhase * 0.92 + r / ritual.riseRings.length) % 1.0;
      ring.position.set(0, 0.14 + u * 2.65, 0);
      const radScale = (1.14 + Math.sin(u * Math.PI) * 0.24 - u * 0.22) * (1.0 - climax * 0.12);
      ring.scale.set(radScale, 1.0 + u * 0.4, radScale);
      ring.rotation.set(
        Math.sin(tAll * 3.8 + r * 2.1) * 0.13,
        tAll * (r % 2 === 0 ? 5.8 : -6.4) + r * 2.1,
        Math.cos(tAll * 3.1 + r * 1.7) * 0.11
      );
    }

    // Tight ascending vortex of luminous violet-white sparks swirling upward around the pillar
    ritual.sparkMat.alpha = 0.98;
    for (let s = 0; s < HOME_TP_SPARK_COUNT; s++) {
      const sp = ritual.sparks[s];
      sp.visible = true;
      const u = (tPhase * 1.15 + s / HOME_TP_SPARK_COUNT) % 1.0;
      const ang = (s / HOME_TP_SPARK_COUNT) * Math.PI * 2 + u * Math.PI * 4.5 + tAll * 2.8;
      const rad = (0.64 - u * 0.26) * (1.0 - climax * 0.18);
      sp.position.set(Math.cos(ang) * rad, 0.12 + u * 3.45, Math.sin(ang) * rad);
      const sc = 0.68 * Math.sin(u * Math.PI) * (0.9 + 0.2 * climax);
      sp.scale.set(sc, sc * 1.45, sc);
      sp.rotation.y = ang * 2;
    }
  }

  public setActivePlane(plane: Plane): void {
    if (this.activePlane !== plane) {
      this.activePlane = plane;
      this.groundMarkersDirty = true;
      this.shortestPathDirty = true;
    }
  }

  public setHintArrow(hint: HintArrowState | null): void {
    this.hintState = hint;
    if (!hint || hint.type === 'none' || hint.type === 'tab') {
      this.hintNode.visible = false;
      this.hintHaloMesh.visible = false;
      this.hintResolvedTarget = null;
    }
  }

  public getHintArrowWorldTarget(): HintArrowWorldTarget | null {
    return this.hintResolvedTarget;
  }

  /**
   * Wave 18 3D Sculpted Medieval Gravestone Monument (0 DC when null, <= 3 DC when active!).
   */
  public setGravestone(gravestone: GravestoneSummary | null): void {
    this.gravestoneState = gravestone;
    this.gravestoneSyncedAtMs = performance.now();
    if (!gravestone) {
      if (this.gravestoneNode) this.gravestoneNode.visible = false;
      return;
    }
    this.ensureGravestoneVisual();
  }

  public getActiveGravestone(): GravestoneSummary | null {
    return this.gravestoneState;
  }

  public getGravestoneRemainingSeconds(): number {
    if (!this.gravestoneState) return 0;
    const elapsedSec = Math.max(0, (performance.now() - this.gravestoneSyncedAtMs) / 1000);
    return Math.max(0, Math.floor(this.gravestoneState.remainingSeconds - elapsedSec));
  }

  public getGravestoneWorldPos(): { x: number; y: number; z: number; plane: Plane } | null {
    const g = this.gravestoneState;
    if (!g) return null;
    const wx = g.x + 0.5;
    const wz = g.z + 0.5;
    const wy = getTileHeight(this.worldMap, g.plane, wx, wz);
    return { x: wx, y: wy, z: wz, plane: g.plane };
  }

  private ensureGravestoneVisual(): void {
    if (this.gravestoneNode || this.disposed) return;
    const geos = buildGravestoneMonumentGeometries();
    this.gravestoneStoneGeo = geos.stoneGeo;
    this.gravestoneAuraGeo = geos.auraGeo;
    this.gravestoneWispsGeo = geos.wispsGeo;

    this.gravestoneStoneMat = createHdosPbrMaterial({
      label: 'VFX_Gravestone_StoneMat',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.84,
      metallic: 0.08,
    });
    this.gravestoneAuraMat = createUnlitMaterial({
      label: 'VFX_Gravestone_AuraMat',
      baseColor: 0xffffff,
      vertexColors: true,
      doubleSided: true,
      alphaMode: 'blend',
      alpha: 0.85,
      fog: true,
    });
    this.gravestoneAuraMat.state.depthMask = false;
    this.gravestoneWispsMat = createHdosPbrMaterial({
      label: 'VFX_Gravestone_WispsMat',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.2,
      alphaMode: 'blend',
      alpha: 0.9,
      emissiveColor: 0x62f0ff,
      emissiveStrength: 2.8,
      fog: false,
    });
    this.gravestoneWispsMat.state.depthMask = false;

    const root = new Container3D({
      label: 'VFX_PlayerGravestone',
      visible: false,
      parent: this.group,
    });
    new Mesh3D({
      label: 'Gravestone_Monument',
      geometry: this.gravestoneStoneGeo,
      material: this.gravestoneStoneMat,
      castShadow: true,
      receiveShadow: true,
      parent: root,
    });
    new Mesh3D({
      label: 'Gravestone_Aura',
      geometry: this.gravestoneAuraGeo,
      material: this.gravestoneAuraMat,
      castShadow: false,
      receiveShadow: false,
      parent: root,
    });
    this.gravestoneWispsMesh = new Mesh3D({
      label: 'Gravestone_Wisps',
      geometry: this.gravestoneWispsGeo,
      material: this.gravestoneWispsMat,
      castShadow: false,
      receiveShadow: false,
      parent: root,
    });
    this.gravestoneNode = root;
  }

  private updateGravestone(focusX: number, focusZ: number, elapsedSec: number): void {
    const g = this.gravestoneState;
    if (!g || !this.gravestoneNode) {
      if (this.gravestoneNode) this.gravestoneNode.visible = false;
      return;
    }
    if (g.plane > this.activePlane) {
      this.gravestoneNode.visible = false;
      return;
    }
    const wx = g.x + 0.5;
    const wz = g.z + 0.5;
    const dx = wx - focusX;
    const dz = wz - focusZ;
    if (dx * dx + dz * dz > 68 * 68) {
      this.gravestoneNode.visible = false;
      return;
    }
    const wy = getTileHeight(this.worldMap, g.plane, wx, wz);
    this.gravestoneNode.visible = true;
    this.gravestoneNode.position.set(wx, wy, wz);
    if (this.gravestoneAuraMat) {
      this.gravestoneAuraMat.alpha = 0.72 + Math.sin(elapsedSec * 2.8) * 0.16;
    }
    if (this.gravestoneWispsMesh) {
      this.gravestoneWispsMesh.rotation.y = elapsedSec * 1.15;
      this.gravestoneWispsMesh.position.y = Math.sin(elapsedSec * 2.4) * 0.07;
    }
  }

  public spawnProjectiles(events: readonly ProjectileEvent[]): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.plane > this.activePlane) continue;

      const sx = ev.srcX + 0.5;
      const sz = ev.srcZ + 0.5;
      const dx = ev.dstX + 0.5;
      const dz = ev.dstZ + 0.5;
      const sy = getTileHeight(this.worldMap, ev.plane, sx, sz) + 1.15;
      const dy = getTileHeight(this.worldMap, ev.plane, dx, dz) + 0.95;

      if (ev.kind === ProjectileKind.SPLASH) {
        this.spawnMagicSplash(dx, dy, dz);
        continue;
      }

      if (this.projectiles.length >= MAX_PROJECTILES) continue;

      const isArrow = ev.kind === ProjectileKind.ARROW;
      const isDragonfire = ev.kind === ProjectileKind.DRAGONFIRE;
      const isBlast =
        ev.kind === ProjectileKind.WIND_BLAST ||
        ev.kind === ProjectileKind.WATER_BLAST ||
        ev.kind === ProjectileKind.EARTH_BLAST ||
        ev.kind === ProjectileKind.FIRE_BLAST ||
        ev.kind === ProjectileKind.TELE_BLOCK;
      const isBolt =
        ev.kind === ProjectileKind.WIND_BOLT ||
        ev.kind === ProjectileKind.WATER_BOLT ||
        ev.kind === ProjectileKind.EARTH_BOLT ||
        ev.kind === ProjectileKind.FIRE_BOLT ||
        ev.kind === ProjectileKind.SNARE;

      const mat = this.getProjectileMaterial(ev.kind);
      const mesh = new Mesh3D({
        geometry: isArrow ? this.arrowGeo : this.orbGeo,
        material: mat,
        position: { x: sx, y: sy, z: sz },
        scale: isDragonfire ? 1.72 : isBlast ? 1.48 : isBolt ? 1.32 : 1,
        castShadow: false,
        receiveShadow: false,
        parent: this.group,
      });

      const dist = Math.hypot(dx - sx, dz - sz);
      const duration = Math.max(0.26, Math.min(1.8, (ev.ticks > 0 ? ev.ticks : 1) * (TICK_MS / 1000) * 0.72));

      this.projectiles.push({
        mesh,
        start: new Vector3(sx, sy, sz),
        end: new Vector3(dx, dy, dz),
        arcHeight: isArrow ? Math.min(1.6, 0.35 + dist * 0.11) : 0.28,
        elapsed: 0,
        duration,
        kind: ev.kind,
        isArrow,
      });
    }
  }

  /**
   * Classic OSRS fizzle smoke cloud when a magic spell splashes!
   */
  public spawnMagicSplash(x: number, y: number, z: number): void {
    if (this.splashes.length >= MAX_SPLASHES) return;
    const g = new Container3D({ position: { x, y, z }, parent: this.group });
    const mat = createHdosPbrMaterial({
      label: 'VFX_MagicSplash',
      baseColor: 0x9ec4de,
      vertexColors: false,
      roughness: 0.5,
      alphaMode: 'blend',
      alpha: 0.85,
      emissiveColor: 0x76c2ff,
      emissiveStrength: 2.2,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      new Mesh3D({
        geometry: this.puffGeo,
        material: mat,
        position: { x: Math.cos(a) * 0.22, y: ((i % 3) - 1) * 0.14, z: Math.sin(a) * 0.22 },
        castShadow: false,
        receiveShadow: false,
        parent: g,
      });
    }
    this.splashes.push({ group: g, material: mat, elapsed: 0, duration: 0.65 });
  }

  /**
   * Iconic OSRS Level-Up Celebration Fireworks bursting above a player's head!
   */
  public triggerLevelUpFireworks(x: number, y: number, z: number): void {
    // Hard cap MAX_FIREWORKS (6): evict oldest burst so new level-up celebrations still display cleanly!
    while (this.fireworks.length >= MAX_FIREWORKS) {
      const oldest = this.fireworks.shift();
      if (!oldest) break;
      oldest.group.destroy({ children: true });
      for (let m = 0; m < oldest.materials.length; m++) {
        oldest.materials[m].destroy();
      }
    }

    const g = new Container3D({ position: { x, y: y + 1.9, z }, parent: this.group });
    const palette = [0xffe620, 0xff5a18, 0x38b6ff, 0x54ff48, 0xff3894];
    const materials = palette.map((color) =>
      createHdosPbrMaterial({
        label: 'VFX_FireworkSpark',
        baseColor: color,
        vertexColors: false,
        roughness: 0.3,
        alphaMode: 'blend',
        alpha: 1,
        emissiveColor: color,
        emissiveStrength: 3.0,
        fog: false,
      })
    );
    const sparks: { mesh: Mesh3D; vel: Vector3 }[] = [];

    for (let i = 0; i < 24; i++) {
      const mat = materials[i % materials.length];
      const m = new Mesh3D({
        geometry: this.sparkGeo,
        material: mat,
        castShadow: false,
        receiveShadow: false,
        parent: g,
      });
      const theta = (i / 24) * Math.PI * 2 + (i % 3) * 0.2;
      const phi = 0.35 + (i % 5) * 0.26;
      const speed = 1.6 + (i % 4) * 0.45;
      const vel = new Vector3(
        Math.cos(theta) * Math.sin(phi) * speed,
        Math.cos(phi) * speed + 1.4,
        Math.sin(theta) * Math.sin(phi) * speed
      );
      sparks.push({ mesh: m, vel });
    }

    this.fireworks.push({ group: g, sparks, materials, elapsed: 0, duration: 1.55 });
  }

  /**
   * Vivid 3D Action VFX Bursts: melee/special slash arcs, teleport swirl pillars,
   * woodcut chips, mining sparks, fishing water splashes, prayer beams, heal & craft sparkles!
   */
  public triggerActionVfx(kind: ActionVfxKind, x: number, y: number, z: number, yaw = 0): void {
    while (this.actionBursts.length >= MAX_ACTION_BURSTS) {
      const oldest = this.actionBursts.shift();
      if (!oldest) break;
      oldest.group.destroy({ children: true });
      oldest.material.destroy();
    }

    const color =
      kind === 'spec_slash'
        ? 0xff7a24
        : kind === 'melee_slash'
          ? 0xe8f2fc
          : kind === 'melee_stab'
            ? 0xf0f6ff
            : kind === 'melee_crush'
              ? 0xe4d6ba
              : kind === 'teleport'
                ? 0x8e54ff
                : kind === 'woodcut'
                  ? 0xc68a44
                  : kind === 'mining'
                    ? 0xffcf44
                    : kind === 'fishing'
                      ? 0x6cd8ff
                      : kind === 'prayer'
                        ? 0xffe868
                        : kind === 'heal'
                          ? 0x4eff7a
                          : 0xffb838;

    const isMelee =
      kind === 'melee_slash' || kind === 'melee_stab' || kind === 'melee_crush' || kind === 'spec_slash';
    const isEmissive = kind !== 'woodcut';
    const isHalo = kind === 'teleport' || kind === 'prayer';
    const baseAlpha =
      kind === 'teleport'
        ? 0.48
        : kind === 'prayer'
          ? 0.38
          : kind === 'spec_slash'
            ? 0.64
            : kind === 'melee_slash'
              ? 0.42
              : kind === 'melee_stab'
                ? 0.48
                : kind === 'melee_crush'
                  ? 0.46
                  : 0.88;
    // Keep normal melee emissive strictly below BloomEffect threshold (1.02) so slashes look sleek & metallic, NEVER neon white!
    const emissiveStrength =
      kind === 'spec_slash'
        ? 1.15
        : kind === 'melee_slash' || kind === 'melee_stab'
          ? 0.35
          : kind === 'melee_crush'
            ? 0.3
            : kind === 'teleport'
              ? 1.75
              : kind === 'prayer'
                ? 1.45
                : 1.65;
    const mat = createHdosPbrMaterial({
      label: `VFX_Act_${kind}`,
      baseColor: color,
      vertexColors: isMelee,
      roughness: isMelee ? 0.35 : 0.25,
      alphaMode: 'blend',
      alpha: baseAlpha,
      doubleSided: isHalo || isMelee,
      ...(isEmissive
        ? {
            emissiveColor: color,
            emissiveStrength,
          }
        : {}),
      fog: false,
    });
    if (isHalo || isMelee) {
      mat.state.depthMask = false;
    }

    const g = new Container3D({ position: { x, y, z }, parent: this.group });
    const parts: { mesh: Mesh3D; vel: Vector3; spin: number }[] = [];

    if (kind === 'melee_slash' || kind === 'spec_slash') {
      const arcs = kind === 'spec_slash' ? 2 : 1;
      for (let a = 0; a < arcs; a++) {
        const m = new Mesh3D({
          geometry: this.slashGeo,
          material: mat,
          position: { x: 0, y: 1.06 + a * 0.2, z: 0 },
          scale: kind === 'spec_slash' ? 1.18 : 0.94,
          castShadow: false,
          receiveShadow: false,
          parent: g,
        });
        m.rotation.set(a === 0 ? 0.22 : -0.32, yaw - 0.55, a === 0 ? -0.14 : 0.2);
        parts.push({ mesh: m, vel: new Vector3(0, 0, 0), spin: kind === 'spec_slash' ? 6.8 : 4.8 });
      }
      if (kind === 'spec_slash') {
        for (let i = 0; i < 5; i++) {
          const ang = yaw + (i - 2) * 0.32;
          const m = new Mesh3D({
            geometry: this.sparkGeo,
            material: mat,
            position: { x: Math.sin(ang) * 0.58, y: 1.12, z: Math.cos(ang) * 0.58 },
            scale: 0.48,
            castShadow: false,
            receiveShadow: false,
            parent: g,
          });
          parts.push({ mesh: m, vel: new Vector3(Math.sin(ang) * 1.9, 1.15 + (i % 3) * 0.3, Math.cos(ang) * 1.9), spin: 7 });
        }
      }
      this.actionBursts.push({ group: g, kind, parts, material: mat, baseAlpha, elapsed: 0, duration: kind === 'spec_slash' ? 0.34 : 0.22, baseYaw: yaw });
      return;
    }

    if (kind === 'melee_stab') {
      const m = new Mesh3D({
        geometry: this.stabGeo,
        material: mat,
        position: { x: 0, y: 1.08, z: 0 },
        scale: 1.0,
        castShadow: false,
        receiveShadow: false,
        parent: g,
      });
      m.rotation.set(0, yaw, 0);
      parts.push({
        mesh: m,
        vel: new Vector3(Math.sin(yaw) * 1.35, 0, Math.cos(yaw) * 1.35),
        spin: 0,
      });
      this.actionBursts.push({ group: g, kind, parts, material: mat, baseAlpha, elapsed: 0, duration: 0.22, baseYaw: yaw });
      return;
    }

    if (kind === 'melee_crush') {
      const fx = Math.sin(yaw) * 0.62;
      const fz = Math.cos(yaw) * 0.62;
      const ring = new Mesh3D({
        geometry: this.crushRingGeo,
        material: mat,
        position: { x: fx, y: 0.12, z: fz },
        scale: 0.52,
        castShadow: false,
        receiveShadow: false,
        parent: g,
      });
      parts.push({ mesh: ring, vel: new Vector3(0, 0.08, 0), spin: 1.4 });
      for (let i = 0; i < 4; i++) {
        const ang = yaw + (i / 4) * Math.PI * 2 + 0.35;
        const dust = new Mesh3D({
          geometry: this.puffGeo,
          material: mat,
          position: { x: fx + Math.cos(ang) * 0.16, y: 0.14, z: fz + Math.sin(ang) * 0.16 },
          scale: 0.28,
          castShadow: false,
          receiveShadow: false,
          parent: g,
        });
        parts.push({
          mesh: dust,
          vel: new Vector3(Math.cos(ang) * 0.85, 0.95 + (i % 2) * 0.25, Math.sin(ang) * 0.85),
          spin: 4.5,
        });
      }
      this.actionBursts.push({ group: g, kind, parts, material: mat, baseAlpha, elapsed: 0, duration: 0.28, baseYaw: yaw });
      return;
    }

    if (kind === 'teleport' || kind === 'prayer') {
      const ringCount = kind === 'teleport' ? 2 : 1;
      for (let r = 0; r < ringCount; r++) {
        const ring = new Mesh3D({
          geometry: this.ringGeo,
          material: mat,
          position: { x: 0, y: 0.14 + r * 0.44, z: 0 },
          scale: kind === 'teleport' ? 0.94 + r * 0.12 : 0.86,
          castShadow: false,
          receiveShadow: false,
          parent: g,
        });
        parts.push({
          mesh: ring,
          vel: new Vector3(0, kind === 'teleport' ? 1.15 : 1.05, 0),
          spin: kind === 'teleport' ? (r === 0 ? 3.8 : -3.4) : 2.2,
        });
      }
      const sparkCount = kind === 'teleport' ? 10 : 6;
      for (let i = 0; i < sparkCount; i++) {
        const ang = (i / sparkCount) * Math.PI * 2;
        const rad = kind === 'teleport' ? 0.48 : 0.38;
        const m = new Mesh3D({
          geometry: this.sparkGeo,
          material: mat,
          position: { x: Math.cos(ang) * rad, y: 0.18 + (i % 4) * 0.24, z: Math.sin(ang) * rad },
          scale: kind === 'teleport' ? 0.42 : 0.38,
          castShadow: false,
          receiveShadow: false,
          parent: g,
        });
        parts.push({
          mesh: m,
          vel: new Vector3(Math.cos(ang) * 0.2, kind === 'teleport' ? 1.55 : 1.35 + (i % 2) * 0.35, Math.sin(ang) * 0.2),
          spin: 5.5,
        });
      }
      this.actionBursts.push({ group: g, kind, parts, material: mat, baseAlpha, elapsed: 0, duration: kind === 'teleport' ? 1.05 : 0.58, baseYaw: yaw });
      return;
    }

    // Directional particle bursts: woodcut chips, mining sparks, fishing splash, heal motes, craft shimmer!
    const fx = Math.sin(yaw) * 0.65;
    const fz = Math.cos(yaw) * 0.65;
    const baseY = kind === 'fishing' ? 0.12 : kind === 'heal' ? 0.9 : 1.05;
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + yaw;
      const spread = kind === 'heal' ? 0.38 : 0.22;
      const m = new Mesh3D({
        geometry: this.sparkGeo,
        material: mat,
        position: {
          x: (kind === 'heal' ? 0 : fx) + Math.cos(ang) * spread,
          y: baseY,
          z: (kind === 'heal' ? 0 : fz) + Math.sin(ang) * spread,
        },
        scale: kind === 'woodcut' ? 0.9 : 0.8,
        castShadow: false,
        receiveShadow: false,
        parent: g,
      });
      const outSpd = kind === 'heal' ? 0.45 : kind === 'mining' ? 2.1 : 1.45;
      const upSpd = kind === 'heal' ? 1.65 : kind === 'fishing' ? 2.15 : 1.55 + (i % 3) * 0.35;
      parts.push({
        mesh: m,
        vel: new Vector3(Math.cos(ang) * outSpd, upSpd, Math.sin(ang) * outSpd),
        spin: 7,
      });
    }
    this.actionBursts.push({ group: g, kind, parts, material: mat, baseAlpha, elapsed: 0, duration: 0.48, baseYaw: yaw });
  }

  public update(
    dt: number,
    elapsedSec: number,
    players: Iterable<TrackedPlayerVisual>,
    npcs: Iterable<TrackedNpcVisual>,
    selfX: number,
    selfZ: number
  ): void {
    const clampedDt = Math.max(0, Math.min(dt, 0.1));
    this.frameCounter++;
    this.lastElapsedSec = elapsedSec;

    // 1. Update Tutorial Island Bouncing Yellow 3D Hint Arrow, 3D Gravestone & Wave 15 RuneLite 3D Plugins
    this.updateHintArrow(elapsedSec, npcs, selfX, selfZ);
    this.updateGravestone(selfX, selfZ, elapsedSec);
    this.syncGroundMarkers(selfX, selfZ);
    this.syncShortestPath(selfX, selfZ, elapsedSec);
    this.updateQuestBeacon(selfX, selfZ, elapsedSec);

    // 2. Update Flying Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += clampedDt;
      const t = Math.min(1, p.elapsed / p.duration);

      const x = p.start.x + (p.end.x - p.start.x) * t;
      const z = p.start.z + (p.end.z - p.start.z) * t;
      const y = p.start.y + (p.end.y - p.start.y) * t + Math.sin(t * Math.PI) * p.arcHeight;
      p.mesh.position.set(x, y, z);

      if (p.isArrow) {
        const nextT = Math.min(1, t + 0.05);
        const nx = p.start.x + (p.end.x - p.start.x) * nextT;
        const nz = p.start.z + (p.end.z - p.start.z) * nextT;
        const ny = p.start.y + (p.end.y - p.start.y) * nextT + Math.sin(nextT * Math.PI) * p.arcHeight;
        p.mesh.lookAt(_lookTarget.set(nx, ny, nz));
      } else {
        p.mesh.rotation.y += clampedDt * 8;
        p.mesh.rotation.x += clampedDt * 6;
      }

      if (t >= 1) {
        // Projectile material is shared in projMatCache -> NEVER destroy on projectile expiry!
        p.mesh.destroy();
        this.projectiles.splice(i, 1);
      }
    }

    // 3. Update Magic Splash Smoke Clouds
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.elapsed += clampedDt;
      const t = Math.min(1, sp.elapsed / sp.duration);
      const scale = 0.7 + t * 1.15;
      sp.group.scale.set(scale);
      sp.group.rotation.y += clampedDt * 2.4;
      sp.material.alpha = (1 - t) * 0.85;

      if (t >= 1) {
        sp.group.destroy({ children: true });
        sp.material.destroy();
        this.splashes.splice(i, 1);
      }
    }

    // 4. Update Level-Up Fireworks
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.elapsed += clampedDt;
      const t = Math.min(1, fw.elapsed / fw.duration);
      const alpha = Math.max(0, 1 - t * t);
      for (let m = 0; m < fw.materials.length; m++) {
        fw.materials[m].alpha = alpha;
      }
      for (let k = 0; k < fw.sparks.length; k++) {
        const s = fw.sparks[k];
        s.mesh.position.addScaledVector(s.vel, clampedDt);
        s.vel.y -= 2.6 * clampedDt;
        s.mesh.rotation.y += clampedDt * 7;
      }
      if (t >= 1) {
        fw.group.destroy({ children: true });
        for (let m = 0; m < fw.materials.length; m++) {
          fw.materials[m].destroy();
        }
        this.fireworks.splice(i, 1);
      }
    }

    // 4b. Update 3D Action VFX Bursts (slash arcs, teleport rings, woodcut chips, mining sparks, splashes, prayer/heal!)
    for (let i = this.actionBursts.length - 1; i >= 0; i--) {
      const b = this.actionBursts[i];
      b.elapsed += clampedDt;
      const t = Math.min(1, b.elapsed / b.duration);
      b.material.alpha = Math.max(0, (1 - t * t) * b.baseAlpha);
      const gravity =
        b.kind === 'teleport' ||
        b.kind === 'prayer' ||
        b.kind === 'heal' ||
        b.kind === 'melee_slash' ||
        b.kind === 'melee_stab' ||
        b.kind === 'spec_slash'
          ? 0
          : b.kind === 'melee_crush'
            ? 3.6
            : 5.2;
      for (let k = 0; k < b.parts.length; k++) {
        const pt = b.parts[k];
        pt.mesh.position.addScaledVector(pt.vel, clampedDt);
        if (gravity > 0 && !(b.kind === 'melee_crush' && k === 0)) pt.vel.y -= gravity * clampedDt;
        pt.mesh.rotation.y += pt.spin * clampedDt;
        if (b.kind === 'teleport' && k < 2) {
          const s = 0.88 + t * 0.34;
          pt.mesh.scale.set(s, 1, s);
        } else if (b.kind === 'prayer' && k === 0) {
          const s = 0.82 + t * 0.28;
          pt.mesh.scale.set(s, 1, s);
        } else if (b.kind === 'melee_crush' && k === 0) {
          const s = 0.52 + t * 0.82;
          pt.mesh.scale.set(s, 1, s);
        } else if (b.kind === 'melee_slash' && k === 0) {
          const s = 0.88 + t * 0.16;
          pt.mesh.scale.set(s, 1, s);
        }
      }
      if (t >= 1) {
        b.group.destroy({ children: true });
        b.material.destroy();
        this.actionBursts.splice(i, 1);
      }
    }

    // 4c. Auto-detect live player actions & magic teleports within 24m to trigger crisp 3D Action VFX!
    const nowMs = performance.now();
    const shouldPruneVfxTrackers = (this.frameCounter & 63) === 0;
    if (shouldPruneVfxTrackers) this.seenPlayerIds.clear();
    for (const p of players) {
      if (p.tier === 0 || p.plane !== this.activePlane) continue;
      const dx = p.worldX - selfX;
      const dz = p.worldZ - selfZ;
      if (dx * dx + dz * dz > 24 * 24) continue;
      if (shouldPruneVfxTrackers) this.seenPlayerIds.add(p.state.id);

      const aid = p.state.animId as string;
      const animKey = `${aid}:${p.state.animSeq}`;
      const prevAnim = this.lastPlayerAnimKey.get(p.state.id);
      let firedTeleportVfx = false;

      // Keep active Home Teleport ritual synced seamlessly to live player world coords, yaw, and anim phase
      const homeTpPhase: 'draw' | 'read' | 'rise' | undefined =
        p.state.dead || p.isMoving || p.state.stunned ? undefined : HOME_TP_PHASE_BY_ANIM[aid];
      const existingHomeTp = this.homeTeleports.get(p.state.id);
      if (homeTpPhase !== undefined) {
        if (!existingHomeTp || existingHomeTp.phase !== homeTpPhase) {
          this.setHomeTeleportPhase(p.state.id, p.worldX, p.worldY, p.worldZ, homeTpPhase, p.currentYaw);
        } else {
          existingHomeTp.wx = p.worldX;
          existingHomeTp.wy = p.worldY;
          existingHomeTp.wz = p.worldZ;
          existingHomeTp.yaw = p.currentYaw;
        }
        const synced = this.homeTeleports.get(p.state.id);
        if (synced) {
          synced.seenInPlayers = true;
          synced.lastSyncFrame = this.frameCounter;
        }
        if (homeTpPhase === 'rise') {
          this.recentHomeTpRiseMs.set(p.state.id, nowMs);
        }
      } else if (existingHomeTp) {
        // Player left Home Teleport animation (cancelled, moved, combat, or landed!)
        const jumpDist =
          Math.hypot(p.worldX - existingHomeTp.wx, p.worldZ - existingHomeTp.wz) +
          Math.abs(p.worldY - existingHomeTp.wy) * 2;
        if (existingHomeTp.phase === 'rise' && jumpDist > 2.5) {
          firedTeleportVfx = true;
        }
        this.setHomeTeleportPhase(p.state.id, p.worldX, p.worldY, p.worldZ, 'clear', p.currentYaw);
      }

      if (prevAnim !== undefined && prevAnim !== animKey) {
        if (aid === 'spec_attack') {
          this.triggerActionVfx('spec_slash', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'attack_slash') {
          this.triggerActionVfx('melee_slash', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'attack_stab') {
          this.triggerActionVfx('melee_stab', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'attack_crush') {
          this.triggerActionVfx('melee_crush', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'teleport_cast') {
          this.recentTeleportCastMs.set(p.state.id, nowMs);
          this.triggerActionVfx('teleport', p.worldX, p.worldY, p.worldZ, p.currentYaw);
          firedTeleportVfx = true;
        } else if (aid === 'woodcut') {
          this.triggerActionVfx('woodcut', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'mine') {
          this.triggerActionVfx('mining', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'fish_net' || aid === 'fish_rod') {
          this.triggerActionVfx('fishing', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'pray' || aid === 'bury') {
          this.triggerActionVfx('prayer', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'eat' || aid === 'drink_potion') {
          this.triggerActionVfx('heal', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        } else if (aid === 'smith' || aid === 'fletch_craft' || aid === 'firemake') {
          this.triggerActionVfx('craft', p.worldX, p.worldY, p.worldZ, p.currentYaw);
        }
      }
      this.lastPlayerAnimKey.set(p.state.id, animKey);

      // Arrival magic teleport rings: ONLY fire for genuine magic teleports (active/recent teleport_cast or home_tp_rise)
      // and NEVER double-fire on same-tick instant teleports or non-magic ladders/levers/respawns! (#666 #4)
      const prevPos = this.lastPlayerPos.get(p.state.id);
      if (!firedTeleportVfx && prevPos && prevPos.plane === p.plane) {
        const jumpDist = Math.hypot(p.state.x - prevPos.x, p.state.z - prevPos.z);
        const lastCast = this.recentTeleportCastMs.get(p.state.id) ?? 0;
        const lastHomeRise = this.recentHomeTpRiseMs.get(p.state.id) ?? 0;
        if (
          jumpDist > 12 &&
          (aid === 'teleport_cast' || nowMs - lastCast < 2800 || nowMs - lastHomeRise < 3200)
        ) {
          this.triggerActionVfx('teleport', p.worldX, p.worldY, p.worldZ, p.currentYaw);
          this.recentTeleportCastMs.delete(p.state.id);
          this.recentHomeTpRiseMs.delete(p.state.id);
        }
      }
      this.lastPlayerPos.set(p.state.id, { x: p.state.x, z: p.state.z, plane: p.plane });
    }
    if (shouldPruneVfxTrackers && this.lastPlayerPos.size > this.seenPlayerIds.size) {
      for (const id of this.lastPlayerPos.keys()) {
        if (!this.seenPlayerIds.has(id)) {
          this.lastPlayerPos.delete(id);
          this.lastPlayerAnimKey.delete(id);
          this.recentTeleportCastMs.delete(id);
          this.recentHomeTpRiseMs.delete(id);
        }
      }
    }

    // 4d. Animate all active 3-phase Home Teleport rituals & auto-clear disconnected/out-of-range player rituals
    if (this.homeTeleports.size > 0) {
      for (const [id, ritual] of this.homeTeleports) {
        if (ritual.seenInPlayers && ritual.lastSyncFrame !== this.frameCounter) {
          this.destroyHomeTeleportRitual(id);
          continue;
        }
        this.applyHomeTeleportVisuals(ritual, clampedDt, elapsedSec);
      }
    }

    // 5. Update Orbiting Golden Thieving Stun Stars (capped at MAX_STUN_RIGS = 16, shared material, focus prioritized!)
    let activeStunCount = 0;
    const baseAngle = elapsedSec * Math.PI * 2 * 2.5; // 2.5 rev/sec per spec!
    for (const p of players) {
      if (!p.state.stunned || p.tier === 0) continue;
      const isFocus = (p.worldX - selfX) ** 2 + (p.worldZ - selfZ) ** 2 < 1.25;
      if (activeStunCount >= MAX_STUN_RIGS) {
        if (!isFocus) continue;
        // Evict one non-focus active rig from this frame so local player always gets stun stars within MAX_STUN_RIGS!
        for (const [evictId, evictRig] of this.stunRigs) {
          if (evictId !== p.state.id && evictRig.lastUsedFrame === this.frameCounter) {
            evictRig.lastUsedFrame = this.frameCounter - 1;
            activeStunCount--;
            break;
          }
        }
      }
      let rig = this.stunRigs.get(p.state.id);
      if (!rig) {
        const g = new Container3D({ parent: this.group });
        const stars: Mesh3D[] = [];
        for (let s = 0; s < 3; s++) {
          const m = new Mesh3D({
            geometry: this.starGeo,
            material: this.stunStarMat,
            castShadow: false,
            receiveShadow: false,
            parent: g,
          });
          stars.push(m);
        }
        rig = { group: g, stars, lastUsedFrame: this.frameCounter };
        this.stunRigs.set(p.state.id, rig);
      }
      activeStunCount++;
      rig.lastUsedFrame = this.frameCounter;
      rig.group.visible = true;
      rig.group.position.set(p.worldX, p.worldY + 2.02, p.worldZ);
      for (let s = 0; s < 3; s++) {
        const a = baseAngle + (s * Math.PI * 2) / 3;
        rig.stars[s].position.set(Math.cos(a) * 0.28, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.28);
        rig.stars[s].rotation.y = a * 2;
      }
    }

    for (const [id, rig] of this.stunRigs) {
      if (rig.lastUsedFrame !== this.frameCounter) {
        rig.group.destroy({ children: true });
        this.stunRigs.delete(id);
      }
    }
  }

  private updateHintArrow(
    elapsedSec: number,
    npcs: Iterable<TrackedNpcVisual>,
    selfX: number,
    selfZ: number
  ): void {
    const h = this.hintState;
    if (!h || h.type === 'none' || h.type === 'tab') {
      this.hintNode.visible = false;
      this.hintHaloMesh.visible = false;
      this.hintResolvedTarget = null;
      return;
    }

    let tx: number | null = null;
    let ty = 0;
    let tz: number | null = null;
    let targetPlane: Plane = h.plane ?? 0;
    let hoverOffset = 0.85;

    if (h.type === 'npc') {
      let bestDistSq = Infinity;
      const matchTypeId = h.npcTypeId ?? h.focusNpcTypeId;
      for (const n of npcs) {
        if (n.state.dead) continue;
        const match =
          (h.npcId !== undefined && n.state.id === h.npcId) ||
          (matchTypeId !== undefined && n.archetype.typeId === matchTypeId);
        if (!match) continue;
        const dSq = (n.worldX - selfX) ** 2 + (n.worldZ - selfZ) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          tx = n.worldX;
          ty = n.worldY;
          tz = n.worldZ;
          targetPlane = n.plane;
          hoverOffset =
            n.archetype.modelId === 'chicken' || n.archetype.modelId === 'rat' || n.archetype.modelId === 'frog'
              ? 1.32
              : n.archetype.size === 2
                ? 2.85
                : 2.48;
        }
      }
      // Fallback to hint coordinates if target NPC isn't currently in AOI
      const fx = h.x ?? h.focusX;
      const fz = h.z ?? h.focusZ;
      if (tx === null && fx !== undefined && fz !== undefined) {
        tx = fx + 0.5;
        tz = fz + 0.5;
        targetPlane = h.plane ?? 0;
        ty = getTileHeight(this.worldMap, targetPlane, tx, tz);
        hoverOffset = 2.45;
      }
    } else if (h.type === 'object') {
      if (h.objectId !== undefined) {
        const obj = this.worldMap.objectsById.get(h.objectId);
        if (obj) {
          tx = obj.x + obj.width * 0.5;
          tz = obj.z + obj.depth * 0.5;
          targetPlane = obj.plane;
          ty = getTileHeight(this.worldMap, obj.plane, tx, tz);
          hoverOffset =
            obj.category === 'tree'
              ? 4.35
              : obj.category === 'fishing_spot'
                ? 1.35
                : obj.category === 'mole_hill'
                  ? 1.25
                  : obj.category === 'fairy_ring'
                    ? 1.55
                    : obj.category === 'sarcophagus' || obj.category === 'barrows_chest'
                      ? 1.95
                      : obj.category === 'tzhaar_vent'
                        ? 2.15
                        : obj.category === 'godsword_altar'
                          ? 2.35
                          : obj.category === 'slayer_pillar'
                            ? 3.25
                            : 2.45;
        }
      }
      const fx = h.x ?? h.focusX;
      const fz = h.z ?? h.focusZ;
      if (tx === null && fx !== undefined && fz !== undefined) {
        tx = fx + 0.5;
        tz = fz + 0.5;
        targetPlane = h.plane ?? 0;
        ty = getTileHeight(this.worldMap, targetPlane, tx, tz);
        hoverOffset = 2.35;
      }
    } else if (h.type === 'tile') {
      const fx = h.x ?? h.focusX;
      const fz = h.z ?? h.focusZ;
      if (fx !== undefined && fz !== undefined) {
        tx = fx + 0.5;
        tz = fz + 0.5;
        targetPlane = h.plane ?? 0;
        ty = getTileHeight(this.worldMap, targetPlane, tx, tz);
        hoverOffset = 1.55;
      }
    }

    if (tx === null || tz === null) {
      this.hintNode.visible = false;
      this.hintHaloMesh.visible = false;
      this.hintResolvedTarget = null;
      return;
    }

    // Track live world coordinates for OverlayCanvas off-screen golden badge & smart auto-roof hiding!
    if (!this.hintResolvedTarget) {
      this.hintResolvedTarget = { x: tx, y: ty, z: tz, plane: targetPlane, label: h.title };
    } else {
      this.hintResolvedTarget.x = tx;
      this.hintResolvedTarget.y = ty;
      this.hintResolvedTarget.z = tz;
      this.hintResolvedTarget.plane = targetPlane;
      this.hintResolvedTarget.label = h.title;
    }

    // Bob +/-0.18m @ 2.0 Hz and spin 45 deg/s per OSRS_VISUAL_HUD_SPEC.md!
    const bob = Math.sin(elapsedSec * Math.PI * 2 * 2.0) * 0.18;
    const onVisiblePlane = targetPlane <= this.activePlane;
    this.hintNode.visible = onVisiblePlane;
    this.hintNode.position.set(tx, ty + hoverOffset + bob, tz);
    this.hintNode.rotation.y = elapsedSec * ((45 * Math.PI) / 180);

    // Subtle pulsing gold ground halo ring on the target tile (depth-piercing so fences/walls never cut it off!)
    const haloScale = 1.0 + Math.sin(elapsedSec * 3.6) * 0.11;
    this.hintHaloMesh.visible = onVisiblePlane;
    this.hintHaloMesh.position.set(tx, ty + 0.08, tz);
    this.hintHaloMesh.scale.set(haloScale, 1, haloScale);
    this.hintHaloMesh.rotation.y = -elapsedSec * 0.6;
    this.hintHaloMat.alpha = 0.62 + Math.sin(elapsedSec * 3.6) * 0.18;
  }

  public setTileIndicatorsConfig(cfg: Partial<TileIndicatorsConfig>): void {
    this.tileIndConfig = { ...this.tileIndConfig, ...cfg };
    if (!this.tileIndConfig.enabled || !this.tileIndConfig.trueTile) {
      if (this.trueTileOutline.mesh) this.trueTileOutline.mesh.visible = false;
    }
    if (!this.tileIndConfig.enabled || !this.tileIndConfig.destinationTile) {
      if (this.destTileOutline.mesh) this.destTileOutline.mesh.visible = false;
    }
    if (!this.tileIndConfig.enabled || !this.tileIndConfig.hoverTile) {
      if (this.hoverTileOutline.mesh) this.hoverTileOutline.mesh.visible = false;
    }
  }

  private buildTileOutlineGeometry(
    tx: number,
    tz: number,
    plane: Plane,
    rgb: readonly [number, number, number],
    borderAlpha: number,
    fillAlpha: number,
    yLift: number
  ): Geometry3D {
    const pad = 0.028;
    const bw = 0.056; // Sleek 5.6cm hollow RuneLite border ribbon (leaves generous 0.83m clear interior for boots!)
    const o0 = pad;
    const o1 = 1 - pad;
    const i0 = pad + bw;
    const i1 = 1 - pad - bw;

    // Sample the exact 4 terrain corner heights matching terrainChunk.worker.ts (safe even on world border!).
    const stride = this.worldMap.size + 1;
    const planeOffsetY = getTileHeight(this.worldMap, plane, tx, tz) - this.worldMap.heights[tz * stride + tx];
    const h00 = this.worldMap.heights[tz * stride + tx] + planeOffsetY;
    const h10 = this.worldMap.heights[tz * stride + tx + 1] + planeOffsetY;
    const h01 = this.worldMap.heights[(tz + 1) * stride + tx] + planeOffsetY;
    const h11 = this.worldMap.heights[(tz + 1) * stride + tx + 1] + planeOffsetY;
    const sampleY = (u: number, v: number) => {
      const top = h00 + (h10 - h00) * u;
      const bot = h01 + (h11 - h01) * u;
      return top + (bot - top) * v + yLift;
    };

    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    let vBase = 0;

    const pushQuad = (
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      u2: number,
      v2: number,
      u3: number,
      v3: number,
      alpha: number
    ) => {
      const p0x = tx + u0, p0z = tz + v0, p0y = sampleY(u0, v0);
      const p1x = tx + u1, p1z = tz + v1, p1y = sampleY(u1, v1);
      const p2x = tx + u2, p2z = tz + v2, p2y = sampleY(u2, v2);
      const p3x = tx + u3, p3z = tz + v3, p3y = sampleY(u3, v3);
      pos.push(p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z);
      for (let k = 0; k < 4; k++) {
        norm.push(0, 1, 0);
        uv.push(0.5, 0.5);
        col.push(rgb[0], rgb[1], rgb[2], alpha);
      }
      idx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
      vBase += 4;
    };

    // 4 crisp terrain-conforming outer border ribbons (N, S, W, E), subdivided 2x along each edge for ridges/twists.
    const segs = 2;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const uA = o0 + (o1 - o0) * t0;
      const uB = o0 + (o1 - o0) * t1;
      pushQuad(uA, o0, uA, i0, uB, i0, uB, o0, borderAlpha); // North
      pushQuad(uA, i1, uA, o1, uB, o1, uB, i1, borderAlpha); // South
      const vA = i0 + (i1 - i0) * t0;
      const vB = i0 + (i1 - i0) * t1;
      pushQuad(o0, vA, o0, vB, i0, vB, i0, vA, borderAlpha); // West
      pushQuad(i1, vA, i1, vB, o1, vB, o1, vA, borderAlpha); // East
    }
    if (fillAlpha > 0.001) {
      pushQuad(i0, i0, i0, i1, i1, i1, i1, i0, fillAlpha);
    }

    return new Geometry3D({
      positions: new Float32Array(pos),
      normals: new Float32Array(norm),
      uvs: new Float32Array(uv),
      colors: new Float32Array(col),
      indices: new Uint16Array(idx),
    });
  }

  private syncTileOutline(slot: TileOutlineVisual, label: string, tile: TileCoord3D | null, show: boolean): void {
    if (!show || !tile || tile.plane !== this.activePlane) {
      if (slot.mesh) slot.mesh.visible = false;
      return;
    }
    const size = this.worldMap.size;
    if (tile.x < 0 || tile.z < 0 || tile.x >= size || tile.z >= size) {
      if (slot.mesh) slot.mesh.visible = false;
      return;
    }
    const key = `${tile.plane}:${tile.x}:${tile.z}`;
    if (!slot.mesh || slot.lastKey !== key) {
      if (slot.mesh) {
        this.group.removeChild(slot.mesh);
        slot.mesh.destroy({ geometry: true });
      }
      const geo = this.buildTileOutlineGeometry(
        tile.x,
        tile.z,
        tile.plane,
        slot.borderRgb,
        slot.borderAlpha,
        slot.fillAlpha,
        slot.yLift
      );
      slot.mesh = new Mesh3D({
        label,
        geometry: geo,
        material: slot.material,
        castShadow: false,
        receiveShadow: false,
        visible: true,
      });
      this.group.addChild(slot.mesh);
      slot.lastKey = key;
    } else {
      slot.mesh.visible = true;
    }
  }

  public updateTileIndicators(
    trueTile: TileCoord3D | null,
    destTile: TileCoord3D | null,
    hoverTile: TileCoord3D | null
  ): void {
    const en = this.tileIndConfig.enabled;
    const hideDest =
      !destTile ||
      (trueTile !== null &&
        destTile.x === trueTile.x &&
        destTile.z === trueTile.z &&
        destTile.plane === trueTile.plane);
    this.syncTileOutline(this.trueTileOutline, 'RL_TrueTile', trueTile, en && this.tileIndConfig.trueTile);
    this.syncTileOutline(
      this.destTileOutline,
      'RL_DestTile',
      hideDest ? null : destTile,
      en && this.tileIndConfig.destinationTile && !hideDest
    );
    this.syncTileOutline(this.hoverTileOutline, 'RL_HoverTile', hoverTile, en && this.tileIndConfig.hoverTile);
  }

  // --- Wave 15 RuneLite 3D Plugins: Ground Markers (<=1 DC), Shortest Path (<=1 DC), Quest Beacon (<=1 DC) ---

  public setGroundMarkers(markers: readonly GroundMarkerDef[]): void {
    this.groundMarkers = markers;
    this.groundMarkersDirty = true;
    if (markers.length === 0 && this.groundMarkersMesh) {
      this.groundMarkersMesh.visible = false;
    }
  }

  /**
   * Official `GroundMarkerPlugin.java` parity: configurable border width (`1..4` px-equivalent)
   * and interior fill opacity (`0..0.50`, or `0..50` percentage). Rebuilds single merged `RL_GroundMarkers` mesh (<= 1 DC).
   */
  public setGroundMarkerOptions(opts: { borderWidth?: number; fillOpacity?: number }): void {
    if (opts.borderWidth !== undefined && Number.isFinite(opts.borderWidth)) {
      const clampedBw = Math.max(1, Math.min(4, opts.borderWidth));
      if (Math.abs(clampedBw - this.groundMarkerBorderWidthPx) > 1e-4) {
        this.groundMarkerBorderWidthPx = clampedBw;
        this.groundMarkersDirty = true;
      }
    }
    if (opts.fillOpacity !== undefined && Number.isFinite(opts.fillOpacity)) {
      const normalized = opts.fillOpacity > 1 ? opts.fillOpacity / 100 : opts.fillOpacity;
      const clampedAlpha = Math.max(0, Math.min(0.5, normalized));
      if (Math.abs(clampedAlpha - this.groundMarkerFillOpacity) > 1e-4) {
        this.groundMarkerFillOpacity = clampedAlpha;
        this.groundMarkersDirty = true;
      }
    }
  }

  public setShortestPath(tiles: readonly TileCoord3D[] | null): void {
    this.shortestPathTiles = tiles ?? [];
    this.shortestPathDirty = true;
    if (this.shortestPathTiles.length === 0 && this.shortestPathMesh) {
      this.shortestPathMesh.visible = false;
    }
  }

  public setShortestPathOptions(opts: { show3d?: boolean; color?: string }): void {
    if (opts.show3d !== undefined && this.shortestPathShow3d !== opts.show3d) {
      this.shortestPathShow3d = opts.show3d;
      if (!opts.show3d && this.shortestPathMesh) {
        this.shortestPathMesh.visible = false;
      } else if (opts.show3d) {
        this.shortestPathDirty = true;
      }
    }
    if (opts.color && opts.color !== this.shortestPathColorHex) {
      this.shortestPathColorHex = opts.color;
      this.shortestPathDirty = true;
    }
  }

  public setQuestHelperTarget(target: QuestBeaconTarget | null): void {
    this.questBeaconTarget = target;
    if (!target) {
      this.questBeaconMesh.visible = false;
      return;
    }
    // Crisp cyan (#00E5FF) or gold (#FFD54F) tint with zero geometry rebuild!
    this.questBeaconMat.baseColor = target.color === 'cyan' ? 0x00e5ff : 0xffd54f;
  }

  /** Returns active draw-call count across Ground Markers + Shortest Path + Quest Beacon (0 when idle, strictly <= 3). */
  public getRuneLitePluginDrawCalls(): number {
    return (
      (this.groundMarkersMesh?.visible ? 1 : 0) +
      (this.shortestPathMesh?.visible ? 1 : 0) +
      (this.questBeaconMesh.visible ? 1 : 0)
    );
  }

  private syncGroundMarkers(focusX: number, focusZ: number): void {
    if (this.groundMarkers.length === 0) {
      if (this.groundMarkersMesh) this.groundMarkersMesh.visible = false;
      this.groundMarkersDirty = false;
      return;
    }
    const moveSq = (focusX - this.groundMarkersLastFocusX) ** 2 + (focusZ - this.groundMarkersLastFocusZ) ** 2;
    if (!this.groundMarkersDirty && moveSq < 12 * 12) return;

    this.groundMarkersDirty = false;
    this.groundMarkersLastFocusX = focusX;
    this.groundMarkersLastFocusZ = focusZ;

    const maxDistSq = 56 * 56;
    const plane = this.activePlane;
    const size = this.worldMap.size;
    const pad = 0.035;
    // Map RuneLite 1..4px border width cleanly onto tile meters: 1->0.045m, 2->0.075m (default), 3->0.105m, 4->0.135m
    const bw = 0.015 + this.groundMarkerBorderWidthPx * 0.03;
    const fillAlpha = this.groundMarkerFillOpacity;
    const o0 = pad;
    const o1 = 1 - pad;
    const i0 = pad + bw;
    const i1 = 1 - pad - bw;
    const yLift = 0.052;

    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const rgb: [number, number, number] = [1, 1, 1];
    let vBase = 0;
    let builtCount = 0;

    const pushTileQuad = (
      tx: number,
      tz: number,
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      u2: number,
      v2: number,
      u3: number,
      v3: number,
      alpha: number
    ) => {
      const p0x = tx + u0, p0z = tz + v0, p0y = getTileHeight(this.worldMap, plane, p0x, p0z) + yLift;
      const p1x = tx + u1, p1z = tz + v1, p1y = getTileHeight(this.worldMap, plane, p1x, p1z) + yLift;
      const p2x = tx + u2, p2z = tz + v2, p2y = getTileHeight(this.worldMap, plane, p2x, p2z) + yLift;
      const p3x = tx + u3, p3z = tz + v3, p3y = getTileHeight(this.worldMap, plane, p3x, p3z) + yLift;
      pos.push(p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z);
      for (let k = 0; k < 4; k++) {
        norm.push(0, 1, 0);
        uv.push(0.5, 0.5);
        col.push(rgb[0], rgb[1], rgb[2], alpha);
      }
      idx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
      vBase += 4;
    };

    for (let i = 0; i < this.groundMarkers.length && builtCount < 512; i++) {
      const m = this.groundMarkers[i];
      if (m.plane !== plane) continue;
      if (m.x < 0 || m.z < 0 || m.x >= size || m.z >= size) continue;
      const dx = m.x + 0.5 - focusX;
      const dz = m.z + 0.5 - focusZ;
      if (dx * dx + dz * dz > maxDistSq) continue;

      hexToLinearTuple(m.color || '#FFD54F', rgb);
      pushTileQuad(m.x, m.z, o0, o0, o0, i0, o1, i0, o1, o0, 0.92);
      pushTileQuad(m.x, m.z, o0, i1, o0, o1, o1, o1, o1, i1, 0.92);
      pushTileQuad(m.x, m.z, o0, i0, o0, i1, i0, i1, i0, i0, 0.92);
      pushTileQuad(m.x, m.z, i1, i0, i1, i1, o1, i1, o1, i0, 0.92);
      if (fillAlpha > 0.001) {
        pushTileQuad(m.x, m.z, i0, i0, i0, i1, i1, i1, i1, i0, fillAlpha);
      }
      builtCount++;
    }

    if (builtCount === 0) {
      if (this.groundMarkersMesh) this.groundMarkersMesh.visible = false;
      return;
    }

    if (this.groundMarkersMesh) {
      this.group.removeChild(this.groundMarkersMesh);
      this.groundMarkersMesh.destroy({ geometry: true });
      this.groundMarkersMesh = null;
    }
    const geo = new Geometry3D({
      positions: new Float32Array(pos),
      normals: new Float32Array(norm),
      uvs: new Float32Array(uv),
      colors: new Float32Array(col),
      indices: vBase > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    });
    this.groundMarkersMesh = new Mesh3D({
      label: 'RL_GroundMarkers',
      geometry: geo,
      material: this.groundMarkersMat,
      castShadow: false,
      receiveShadow: false,
      visible: true,
      parent: this.group,
    });
  }

  private syncShortestPath(focusX: number, focusZ: number, elapsedSec: number): void {
    const tiles = this.shortestPathTiles;
    if (!this.shortestPathShow3d || tiles.length === 0) {
      if (this.shortestPathMesh) this.shortestPathMesh.visible = false;
      this.shortestPathDirty = false;
      return;
    }

    if (this.shortestPathMesh && this.shortestPathMesh.visible) {
      this.shortestPathMat.alpha = 0.86 + Math.sin(elapsedSec * 3.8) * 0.12;
    }

    const moveSq = (focusX - this.shortestPathLastFocusX) ** 2 + (focusZ - this.shortestPathLastFocusZ) ** 2;
    if (!this.shortestPathDirty && moveSq < 6 * 6) return;

    this.shortestPathDirty = false;
    this.shortestPathLastFocusX = focusX;
    this.shortestPathLastFocusZ = focusZ;

    const plane = this.activePlane;
    const size = this.worldMap.size;
    const maxDistSq = 48 * 48;
    const destDistSq = 54 * 54;
    const yLift = 0.062;

    const cyanRgb: [number, number, number] = [0, 0.9, 1];
    const goldRgb: [number, number, number] = [1, 0.84, 0.31];
    hexToLinearTuple(this.shortestPathColorHex || '#00E5FF', cyanRgb);
    hexToLinearTuple('#FFD54F', goldRgb);

    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    let vBase = 0;

    const pushWorldQuad = (
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      x3: number,
      z3: number,
      r: number,
      g: number,
      b: number,
      alpha: number
    ) => {
      const y0 = getTileHeight(this.worldMap, plane, x0, z0) + yLift;
      const y1 = getTileHeight(this.worldMap, plane, x1, z1) + yLift;
      const y2 = getTileHeight(this.worldMap, plane, x2, z2) + yLift;
      const y3 = getTileHeight(this.worldMap, plane, x3, z3) + yLift;
      pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
      for (let k = 0; k < 4; k++) {
        norm.push(0, 1, 0);
        uv.push(0.5, 0.5);
        col.push(r, g, b, alpha);
      }
      idx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
      vBase += 4;
    };

    const lastIdx = tiles.length - 1;
    let builtTiles = 0;

    for (let i = 0; i < tiles.length && builtTiles < 360; i++) {
      const t = tiles[i];
      if (t.plane !== plane) continue;
      if (t.x < 0 || t.z < 0 || t.x >= size || t.z >= size) continue;
      const cx = t.x + 0.5;
      const cz = t.z + 0.5;
      const dx = cx - focusX;
      const dz = cz - focusZ;
      const dSq = dx * dx + dz * dz;
      const isDest = i === lastIdx;
      if (dSq > (isDest ? destDistSq : maxDistSq)) continue;

      const frac = lastIdx > 0 ? i / lastIdx : 1;
      const blendGold = Math.pow(frac, 1.8);
      const r = cyanRgb[0] + (goldRgb[0] - cyanRgb[0]) * blendGold;
      const g = cyanRgb[1] + (goldRgb[1] - cyanRgb[1]) * blendGold;
      const b = cyanRgb[2] + (goldRgb[2] - cyanRgb[2]) * blendGold;

      if (isDest) {
        // Bold golden-cyan destination target frame + inner core diamond inside the SAME single mesh!
        const o0 = t.x + 0.04, o1 = t.x + 0.96, i0 = t.x + 0.14, i1 = t.x + 0.86;
        const zo0 = t.z + 0.04, zo1 = t.z + 0.96, zi0 = t.z + 0.14, zi1 = t.z + 0.86;
        pushWorldQuad(o0, zo0, o0, zi0, o1, zi0, o1, zo0, goldRgb[0], goldRgb[1], goldRgb[2], 0.95);
        pushWorldQuad(o0, zi1, o0, zo1, o1, zo1, o1, zi1, goldRgb[0], goldRgb[1], goldRgb[2], 0.95);
        pushWorldQuad(o0, zi0, o0, zi1, i0, zi1, i0, zi0, goldRgb[0], goldRgb[1], goldRgb[2], 0.95);
        pushWorldQuad(i1, zi0, i1, zi1, o1, zi1, o1, zi0, goldRgb[0], goldRgb[1], goldRgb[2], 0.95);
        pushWorldQuad(cx, cz - 0.24, cx - 0.24, cz, cx, cz + 0.24, cx + 0.24, cz, cyanRgb[0], cyanRgb[1], cyanRgb[2], 0.65);
      } else {
        // Sleek glowing diamond breadcrumb stepping pad
        const rad = 0.21;
        pushWorldQuad(cx, cz - rad, cx - rad, cz, cx, cz + rad, cx + rad, cz, r, g, b, 0.84);

        // Subtle connecting ribbon segment to next tile on same plane
        if (i + 1 < tiles.length && tiles[i + 1].plane === plane) {
          const nx = tiles[i + 1].x + 0.5;
          const nz = tiles[i + 1].z + 0.5;
          const segDx = nx - cx;
          const segDz = nz - cz;
          const segLen = Math.hypot(segDx, segDz);
          if (segLen > 0.1 && segLen < 2.2) {
            const px = (-segDz / segLen) * 0.065;
            const pz = (segDx / segLen) * 0.065;
            pushWorldQuad(
              cx - px, cz - pz,
              cx + px, cz + pz,
              nx + px, nz + pz,
              nx - px, nz - pz,
              r, g, b, 0.36
            );
          }
        }
      }
      builtTiles++;
    }

    if (builtTiles === 0) {
      if (this.shortestPathMesh) this.shortestPathMesh.visible = false;
      return;
    }

    if (this.shortestPathMesh) {
      this.group.removeChild(this.shortestPathMesh);
      this.shortestPathMesh.destroy({ geometry: true });
      this.shortestPathMesh = null;
    }
    const geo = new Geometry3D({
      positions: new Float32Array(pos),
      normals: new Float32Array(norm),
      uvs: new Float32Array(uv),
      colors: new Float32Array(col),
      indices: vBase > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    });
    this.shortestPathMesh = new Mesh3D({
      label: 'RL_ShortestPath',
      geometry: geo,
      material: this.shortestPathMat,
      castShadow: false,
      receiveShadow: false,
      visible: true,
      parent: this.group,
    });
  }

  private updateQuestBeacon(focusX: number, focusZ: number, elapsedSec: number): void {
    const t = this.questBeaconTarget;
    if (!t || t.plane !== this.activePlane) {
      this.questBeaconMesh.visible = false;
      return;
    }
    const wx = t.x + 0.5;
    const wz = t.z + 0.5;
    const dx = wx - focusX;
    const dz = wz - focusZ;
    if (dx * dx + dz * dz > 56 * 56) {
      this.questBeaconMesh.visible = false;
      return;
    }
    const wy = getTileHeight(this.worldMap, t.plane, wx, wz);
    const pulse = 0.98 + Math.sin(elapsedSec * 3.4) * 0.035;
    this.questBeaconMesh.visible = true;
    this.questBeaconMesh.position.set(wx, wy, wz);
    this.questBeaconMesh.scale.set(pulse, 1, pulse);
    // Keep square RuneLite tile border pixel-aligned to the OSRS tile grid!
    this.questBeaconMesh.rotation.y = 0;
    this.questBeaconMat.alpha = 0.86 + Math.sin(elapsedSec * 3.4) * 0.14;
  }

  public dispose(): void {
    this.disposed = true;
    this.unsubAssets?.();
    this.unsubAssets = null;
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].mesh.destroy();
    }
    this.projectiles.length = 0;
    for (let i = 0; i < this.splashes.length; i++) {
      this.splashes[i].group.destroy({ children: true });
      this.splashes[i].material.destroy();
    }
    this.splashes.length = 0;
    for (let i = 0; i < this.fireworks.length; i++) {
      this.fireworks[i].group.destroy({ children: true });
      for (let m = 0; m < this.fireworks[i].materials.length; m++) {
        this.fireworks[i].materials[m].destroy();
      }
    }
    this.fireworks.length = 0;
    for (let i = 0; i < this.actionBursts.length; i++) {
      this.actionBursts[i].group.destroy({ children: true });
      this.actionBursts[i].material.destroy();
    }
    this.actionBursts.length = 0;
    for (const id of Array.from(this.homeTeleports.keys())) {
      this.destroyHomeTeleportRitual(id);
    }
    this.lastPlayerAnimKey.clear();
    this.lastPlayerPos.clear();
    this.recentTeleportCastMs.clear();
    this.recentHomeTpRiseMs.clear();
    for (const rig of this.stunRigs.values()) {
      rig.group.destroy({ children: true });
    }
    this.stunRigs.clear();
    for (const mat of this.projMatCache.values()) {
      mat.destroy();
    }
    this.projMatCache.clear();
    const destroyOutline = (slot: TileOutlineVisual) => {
      if (slot.mesh) {
        this.group.removeChild(slot.mesh);
        slot.mesh.destroy({ geometry: true });
        slot.mesh = null;
      }
      slot.material.destroy();
    };
    destroyOutline(this.trueTileOutline);
    destroyOutline(this.destTileOutline);
    destroyOutline(this.hoverTileOutline);
    if (this.groundMarkersMesh) {
      this.group.removeChild(this.groundMarkersMesh);
      this.groundMarkersMesh.destroy({ geometry: true });
      this.groundMarkersMesh = null;
    }
    this.groundMarkersMat.destroy();
    if (this.shortestPathMesh) {
      this.group.removeChild(this.shortestPathMesh);
      this.shortestPathMesh.destroy({ geometry: true });
      this.shortestPathMesh = null;
    }
    this.shortestPathMat.destroy();
    this.group.removeChild(this.questBeaconMesh);
    this.questBeaconMesh.destroy();
    this.questBeaconGeo.destroy(true);
    this.questBeaconMat.destroy();
    this.group.removeChild(this.hintHaloMesh);
    this.hintHaloMesh.destroy();
    this.hintHaloMat.destroy();
    this.hintXrayMat.destroy();
    if (this.gravestoneNode) {
      this.group.removeChild(this.gravestoneNode);
      this.gravestoneNode.destroy({ children: true });
      this.gravestoneNode = null;
      this.gravestoneWispsMesh = null;
    }
    this.gravestoneStoneGeo?.destroy(true);
    this.gravestoneAuraGeo?.destroy(true);
    this.gravestoneWispsGeo?.destroy(true);
    this.gravestoneStoneMat?.destroy();
    this.gravestoneAuraMat?.destroy();
    this.gravestoneWispsMat?.destroy();
    this.gravestoneStoneGeo = null;
    this.gravestoneAuraGeo = null;
    this.gravestoneWispsGeo = null;
    this.gravestoneStoneMat = null;
    this.gravestoneAuraMat = null;
    this.gravestoneWispsMat = null;
    this.stunStarMat.destroy();
    this.hintMat.destroy();
    this.arrowGeo.destroy(true);
    this.orbGeo.destroy(true);
    this.puffGeo.destroy(true);
    this.starGeo.destroy(true);
    this.sparkGeo.destroy(true);
    this.slashGeo.destroy(true);
    this.stabGeo.destroy(true);
    this.crushRingGeo.destroy(true);
    this.ringGeo.destroy(true);
    this.homeTpArcGeo.destroy(true);
    this.homeTpSigilGeo.destroy(true);
    this.homeTpBookCoverGeo.destroy(true);
    this.homeTpBookPagesGeo.destroy(true);
    this.homeTpBeamOuterGeo.destroy(true);
    this.homeTpBeamInnerGeo.destroy(true);
    this.group.destroy({ children: true });
  }
}
