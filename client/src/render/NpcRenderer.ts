// PixiJS 3D (@pixi/3d) Authentic 2007 OSRS Rigged & Animated NPC / Monster Renderer
// Auto-instanced BonePit Model3D rigs across all 33 sculpted Blender .glb NPCs & monsters
// (idle, walk, attack, death + 0.14s ClipCrossFader), dynamic sheep_woolly <-> sheep_sheared swap,
// SW-anchored 2x2 center positioning, translucent glowing restless_ghost, distinct boss tints/scales
// (elvarg_dragon, red_dragon, ice_giant, obor, bryophyta, delrith), and static fallback beyond 48 active nearby NPCs.

import { Container3D, FlatMaterial, Geometry3D, Material3D, Mesh3D, Model3D } from '@pixi/3d';
import type { BaseMaterial3D } from '@pixi/3d';
import {
  AnimId,
  NPC_ARCHETYPES,
  NpcArchetype,
  NpcPublicState,
  Plane,
  TICK_MS,
  WorldMapData,
  getNpcArchetype,
  getNpcArchetypeByIndex,
  getTileHeight,
} from '../../../shared/index.js';
import { AssetLoader, NpcModelAsset } from './AssetLoader.js';
import {
  ClipCrossFader,
  RawMeshBuffers,
  buffersToGeometry3D,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  createUnlitMaterial,
  getBlobShadowResources,
  hexToRgbNumber,
  mergeRawBuffers,
} from './materials.js';
import { TickFrameSource, osrsFacingToYaw } from './CharacterRenderer.js';

const MAX_RIGGED_NPCS = 96; // >= server MAX_VISIBLE_NPCS (64) so 100% of visible AOI NPCs stay skeletally animated!
const NPC_CROSSFADE_SEC = 0.14;
const NPC_WALK_GRACE_T = 1.42; // ~250ms grace past tick so walking NPCs never flap walk -> idle under 200-300ms RTT jitter!
const NPC_C0_CONTINUITY_MAX_DIST = 1.25;
const NPC_ERR_DECAY_RATE = 14;
const NPC_MAX_ABSORB_ERR_TILES = 2.4;
const NPC_VIS_DIST_SQ = 34 * 34; // Crisp 34m NPC visibility cull (slashes off-horizon town Main DE calls!)
const NPC_SHADOW_DIST_SQ = 13 * 13; // Tight 13m foreground NPC shadow ring!
const MAX_SHADOW_CASTING_NPCS = 4; // Cap simultaneous sun-shadow-casting rigged NPCs to closest 4 foreground NPCs!
const NPC_FOCUS_KEEP_DIST_SQ = 8 * 8; // Always keep NPCs within 8m of player focus even behind camera!
const NPC_BEHIND_CAM_PAD = 6; // Tight 6m behind-camera frustum bypass pad
const GOLDEN_RATIO = 1.618033988749895;
const SQRT5_FRAC_STEP = 2.23606797749979;

export interface NpcCameraFrustum2DLike {
  camX: number;
  camZ: number;
  fwdX: number;
  fwdZ: number;
  cosHalfFov: number;
  backPad: number;
}

function isNpcInFrustum2D(f: NpcCameraFrustum2DLike, cx: number, cz: number, radius: number): boolean {
  if (f.fwdX * f.fwdX + f.fwdZ * f.fwdZ < 1e-4) return true;
  const dx = cx - f.camX;
  const dz = cz - f.camZ;
  // Tight 6m behind-camera frustum bypass so behind-camera town NPCs never burn wasted DE calls!
  const backR = Math.min(f.backPad, NPC_BEHIND_CAM_PAD);
  if (dx * dx + dz * dz <= backR * backR) return true;
  const dot = dx * f.fwdX + dz * f.fwdZ;
  if (f.cosHalfFov >= 0 && dot < -backR) return false;
  const sinHalfFov = Math.sqrt(Math.max(0, 1 - f.cosHalfFov * f.cosHalfFov));
  const perp = Math.abs(dx * f.fwdZ - dz * f.fwdX);
  return perp * f.cosHalfFov - dot * sinHalfFov <= radius;
}

function npcPhaseUnit(id: number): number {
  const frac = (Math.abs(id) * GOLDEN_RATIO) % 1;
  return frac < 0 ? frac + 1 : frac;
}

function npcAnimSpeed(id: number): number {
  // Deterministic 0.86..1.14x per-entity tempo so herds (cows, sheep, chickens, goblins, guards) NEVER sync!
  const frac = (Math.abs(id) * SQRT5_FRAC_STEP) % 1;
  return 0.86 + (frac < 0 ? frac + 1 : frac) * 0.28;
}

const EXTRA_RIGGED_NPC_MODEL_IDS: readonly string[] = [
  'sheep_woolly',
  'sheep_sheared',
  'duck',
  'frog',
  'seagull',
  'unicorn',
  'bear',
  'minotaur',
  'wolf',
  'flesh_crawler',
  'catablepon',
  'ankou',
  'ghost',
  'hobgoblin',
  'black_knight',
  'ice_warrior',
  'ogress',
  // Wave 4 iconic bonus bosses & monsters
  'king_black_dragon',
  'blue_dragon',
  'giant_mole',
  'cyclops',
  'barrows_brother',
  'hellhound',
  'greater_demon',
  // Wave 6 legendary endgame bosses & slayer monsters (58/58 rigged GLBs!)
  'tztok_jad',
  'general_graardor',
  'abyssal_demon',
  'gargoyle',
  // Wave 14 armored Level-5 Goblin variant
  'goblin_lvl5',
];

function isDeathReaperNpc(typeId: string, modelId: string): boolean {
  return typeId === 'death_reaper' || modelId === 'death_reaper';
}

function isSwimmingDuckNpc(typeId: string, modelId: string): boolean {
  return modelId === 'duck' || typeId.includes('duck');
}

interface DuckRippleResources {
  geometry: Geometry3D;
  material: FlatMaterial;
}

/**
 * Shared lightweight concentric water-ripple ring for swimming ducks (1 shared Geometry3D + 1 shared unlit FlatMaterial!).
 * Smooth alpha taper to 0 at inner & outer radii produces delicate water wakes with zero hard polygon edges.
 */
function buildDuckRippleResources(): DuckRippleResources {
  const segs = 20;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  // Pale sky-tinted foam white in linear RGB (#DFF6FF)
  const rr = 0.74;
  const rg = 0.92;
  const rb = 1.0;

  const addRingBand = (rInner: number, rMid: number, rOuter: number, peakAlpha: number) => {
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const u = i / segs;

      // Inner edge (alpha 0), center ridge (peakAlpha), outer edge (alpha 0)
      pos.push(c * rInner, 0, s * rInner, c * rMid, 0, s * rMid, c * rOuter, 0, s * rOuter);
      norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      uv.push(u, 0, u, 0.5, u, 1);
      col.push(rr, rg, rb, 0.0, rr, rg, rb, peakAlpha, rr, rg, rb, 0.0);
    }
    for (let i = 0; i < segs; i++) {
      const a = vBase + i * 3;
      const b = vBase + (i + 1) * 3;
      // Inner half-band (a+0..a+1)
      idx.push(a, b, b + 1, a, b + 1, a + 1);
      // Outer half-band (a+1..a+2)
      idx.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
    }
    vBase += (segs + 1) * 3;
  };

  // Primary buoyant wake ring hugging duck hull + subtle secondary spreading ripple
  addRingBand(0.22, 0.285, 0.35, 0.64);
  addRingBand(0.36, 0.42, 0.48, 0.3);

  const geometry = new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  });
  const material = createUnlitMaterial({
    label: 'NPC_DuckWaterRippleMat',
    baseColor: 0xffffff,
    vertexColors: true,
    doubleSided: true,
    alphaMode: 'blend',
    alpha: 0.72,
    fog: true,
  });
  material.state.depthMask = false;
  return { geometry, material };
}

interface DeathReaperResources {
  bodyGeo: Geometry3D;
  glowGeo: Geometry3D;
  bodyMat: Material3D;
  glowMat: Material3D;
}

function buildDeathReaperResources(): DeathReaperResources {
  const bodyParts: RawMeshBuffers[] = [
    // Flowing dark flared reaper cloak skirt
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.25,
      radiusBottom: 0.46,
      height: 1.05,
      radialSegments: 9,
      ty: 0.56,
      hex: '#14161E',
      topLift: 0.08,
      bottomDarken: 0.22,
    }),
    // Tattered lower cloak hem pleats (4 subtle uneven fringes)
    createPrimitiveBuffers('cone', {
      radius: 0.17,
      height: 0.34,
      radialSegments: 5,
      tx: 0.28,
      ty: 0.19,
      tz: 0.18,
      rx: 0.12,
      hex: '#0E1016',
    }),
    createPrimitiveBuffers('cone', {
      radius: 0.17,
      height: 0.34,
      radialSegments: 5,
      tx: -0.28,
      ty: 0.19,
      tz: -0.18,
      rx: -0.12,
      hex: '#0E1016',
    }),
    // Torso tunic & draped gothic shoulder mantle
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.31,
      radiusBottom: 0.24,
      height: 0.56,
      radialSegments: 8,
      ty: 1.28,
      hex: '#1A1D27',
      topLift: 0.1,
      bottomDarken: 0.15,
    }),
    // Broad hooded shoulder cowl / mantle
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.26,
      radiusBottom: 0.42,
      height: 0.28,
      radialSegments: 8,
      ty: 1.54,
      hex: '#1E222E',
      topLift: 0.12,
      bottomDarken: 0.18,
    }),
    // Weathered bone-rope waist sash
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.27,
      radiusBottom: 0.27,
      height: 0.075,
      radialSegments: 8,
      ty: 1.04,
      hex: '#B4AA94',
    }),
    // Shadowed inner void face under the hood
    createPrimitiveBuffers('icosahedron', {
      radius: 0.16,
      detail: 0,
      ty: 1.72,
      tz: 0.04,
      hex: '#050608',
    }),
    // Deep pointed Grim Reaper hood (back + brow overhang + rear tip)
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.21,
      radiusBottom: 0.25,
      height: 0.34,
      radialSegments: 8,
      ty: 1.78,
      tz: -0.02,
      hex: '#161922',
      topLift: 0.08,
      bottomDarken: 0.2,
    }),
    createPrimitiveBuffers('cone', {
      radius: 0.22,
      height: 0.36,
      radialSegments: 7,
      ty: 2.02,
      tz: -0.08,
      rx: -0.42,
      hex: '#161922',
      topLift: 0.06,
      bottomDarken: 0.18,
    }),
    // Hood overhanging brow visor casting shadow over eyes
    createPrimitiveBuffers('cube', {
      width: 0.36,
      height: 0.08,
      depth: 0.2,
      ty: 1.88,
      tz: 0.13,
      rx: 0.22,
      hex: '#1C202B',
    }),
    // Draped flowing sleeves (left & right)
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.1,
      radiusBottom: 0.15,
      height: 0.52,
      radialSegments: 6,
      tx: -0.34,
      ty: 1.24,
      tz: 0.08,
      rz: 0.26,
      rx: 0.22,
      hex: '#161922',
    }),
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.1,
      radiusBottom: 0.15,
      height: 0.52,
      radialSegments: 6,
      tx: 0.34,
      ty: 1.28,
      tz: 0.14,
      rz: -0.28,
      rx: 0.42,
      hex: '#161922',
    }),
    // Skeletal hands gripping the scythe & gesturing
    createPrimitiveBuffers('icosahedron', {
      radius: 0.075,
      detail: 0,
      tx: -0.38,
      ty: 1.0,
      tz: 0.16,
      hex: '#CFC7B5',
    }),
    createPrimitiveBuffers('icosahedron', {
      radius: 0.078,
      detail: 0,
      tx: 0.42,
      ty: 1.12,
      tz: 0.25,
      hex: '#CFC7B5',
    }),
    // Iconic Grim Reaper Scythe — gnarled dark hardwood shaft
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.032,
      radiusBottom: 0.036,
      height: 2.15,
      radialSegments: 6,
      tx: 0.46,
      ty: 1.12,
      tz: 0.24,
      rz: 0.07,
      rx: 0.04,
      hex: '#3A2517',
    }),
    // Iron collar binding blade to shaft
    createPrimitiveBuffers('cylinder', {
      radiusTop: 0.056,
      radiusBottom: 0.052,
      height: 0.12,
      radialSegments: 6,
      tx: 0.39,
      ty: 2.14,
      tz: 0.28,
      rz: 0.07,
      hex: '#4A525C',
    }),
    // Sweeping wickedly curved crescent scythe blade (continuous tapered silver-steel arc sweeping cleanly downward!)
    createPrimitiveBuffers('cube', {
      width: 0.36,
      height: 0.13,
      depth: 0.032,
      tx: 0.24,
      ty: 2.18,
      tz: 0.28,
      rz: 0.08,
      hex: '#AAB8C4',
      topLift: 0.14,
      bottomDarken: 0.12,
    }),
    createPrimitiveBuffers('cube', {
      width: 0.34,
      height: 0.105,
      depth: 0.028,
      tx: -0.04,
      ty: 2.12,
      tz: 0.28,
      rz: 0.34,
      hex: '#C4D2DE',
      topLift: 0.16,
      bottomDarken: 0.1,
    }),
    createPrimitiveBuffers('cone', {
      radius: 0.055,
      height: 0.36,
      radialSegments: 4,
      tx: -0.29,
      ty: 1.94,
      tz: 0.28,
      rz: 2.28,
      hex: '#DCE8F2',
    }),
  ];

  const glowParts: RawMeshBuffers[] = [
    // Two piercing glowing pale-cyan eyes recessed inside Death's dark hood!
    createPrimitiveBuffers('icosahedron', {
      radius: 0.034,
      detail: 0,
      tx: -0.068,
      ty: 1.75,
      tz: 0.185,
      hex: '#84FAFF',
    }),
    createPrimitiveBuffers('icosahedron', {
      radius: 0.034,
      detail: 0,
      tx: 0.068,
      ty: 1.75,
      tz: 0.185,
      hex: '#84FAFF',
    }),
    // Subtle spectral cyan sheen nestled right along inner crescent scythe edge
    createPrimitiveBuffers('cube', {
      width: 0.32,
      height: 0.022,
      depth: 0.036,
      tx: -0.02,
      ty: 2.07,
      tz: 0.28,
      rz: 0.34,
      hex: '#64EEFF',
    }),
  ];

  const bodyMat = createHdosPbrMaterial({
    label: 'NPC_DeathReaper_BodyMat',
    baseColor: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metallic: 0.16,
  });
  const glowMat = createHdosPbrMaterial({
    label: 'NPC_DeathReaper_GlowMat',
    baseColor: 0x8afaff,
    vertexColors: true,
    roughness: 0.2,
    emissiveColor: 0x56f0ff,
    emissiveStrength: 3.4,
    fog: false,
  });

  return {
    bodyGeo: buffersToGeometry3D(mergeRawBuffers(bodyParts), { quantizeNormals: false }),
    glowGeo: buffersToGeometry3D(mergeRawBuffers(glowParts), { quantizeNormals: false }),
    bodyMat,
    glowMat,
  };
}

function isSpectralGhostNpc(typeId: string, modelId: string): boolean {
  return typeId === 'restless_ghost' || typeId === 'ghost' || modelId === 'ghost';
}

function isTranslucentNpc(typeId: string, modelId: string): boolean {
  if (isSpectralGhostNpc(typeId, modelId)) return true;
  const v = getBossVariantVisual(typeId);
  return v.alpha !== undefined && v.alpha < 1;
}

function getNpcBlobShadowScale(modelId: string, size: 1 | 2, scale = 1.0): number {
  const sc = Math.max(0.45, Math.min(1.5, scale));
  if (modelId === 'king_black_dragon') return 2.75;
  if (modelId === 'tztok_jad') return 2.65;
  if (modelId === 'elvarg_dragon' || modelId === 'red_dragon' || modelId === 'blue_dragon') return 2.35;
  if (modelId === 'giant_mole' || modelId === 'general_graardor') return 2.08;
  if (
    modelId === 'greater_demon' ||
    modelId === 'moss_giant' ||
    modelId === 'hill_giant' ||
    modelId === 'ice_giant' ||
    modelId === 'ogress' ||
    modelId === 'cyclops'
  ) {
    return 1.9 * (sc < 0.9 ? sc : 1);
  }
  if (size === 2 || modelId === 'bear' || modelId === 'unicorn' || modelId === 'catablepon' || modelId === 'gargoyle') {
    return 1.65 * (sc !== 1 ? Math.min(1.25, sc) : 1);
  }
  if (
    modelId === 'minotaur' ||
    modelId === 'wolf' ||
    modelId === 'flesh_crawler' ||
    modelId === 'hellhound' ||
    modelId === 'abyssal_demon'
  ) {
    return 1.18 * sc;
  }
  if (modelId === 'barrows_brother') return 0.95;
  if (modelId === 'giant_spider') return 0.95 * sc;
  if (modelId === 'sheep_woolly' || modelId === 'sheep_sheared' || modelId === 'scorpion') return 0.76 * sc;
  if (modelId === 'giant_rat') return 0.58 * sc;
  if (
    modelId === 'chicken' ||
    modelId === 'imp' ||
    modelId === 'duck' ||
    modelId === 'frog' ||
    modelId === 'seagull' ||
    modelId === 'rat'
  ) {
    return 0.48 * sc;
  }
  return 0.85 * sc;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function isNpcAttackAnim(animId: AnimId): boolean {
  return (
    animId === 'attack_slash' ||
    animId === 'attack_stab' ||
    animId === 'attack_crush' ||
    animId === 'attack_bow' ||
    animId === 'attack_magic' ||
    (animId as string) === 'spec_attack'
  );
}

function mapServerAnimToNpcClip(animId: AnimId, isMoving: boolean, dead: boolean): 'idle' | 'walk' | 'attack' | 'death' {
  if (dead || animId === 'death') return 'death';
  if (isNpcAttackAnim(animId)) return 'attack';
  if (isMoving || animId === 'walk' || animId === 'run') return 'walk';
  return 'idle';
}

const COLOSSAL_BOSS_MODELS = new Set<string>([
  'tztok_jad',
  'general_graardor',
  'king_black_dragon',
  'elvarg_dragon',
  'blue_dragon',
  'giant_mole',
  'greater_demon',
  'moss_giant',
  'hill_giant',
]);

interface BossVariantVisual {
  scaleMult: number;
  tintHex?: string;
  emissiveHex?: string;
  emissiveIntensity?: number;
  alpha?: number;
}

function getBossVariantVisual(typeId: string): BossVariantVisual {
  switch (typeId) {
    case 'red_dragon':
      return { scaleMult: 1.05, tintHex: '#E04238', emissiveHex: '#50120C', emissiveIntensity: 0.2 };
    case 'elvarg_dragon':
      return { scaleMult: 1.08 };
    case 'ice_giant':
      return { scaleMult: 1.04, tintHex: '#9CD8FA', emissiveHex: '#184466', emissiveIntensity: 0.22 };
    case 'obor':
      return { scaleMult: 1.18, tintHex: '#D8BC98' };
    case 'bryophyta':
      return { scaleMult: 1.16, tintHex: '#A2E88E', emissiveHex: '#1E6424', emissiveIntensity: 0.24 };
    case 'delrith':
      return { scaleMult: 1.14, tintHex: '#B82824', emissiveHex: '#681410', emissiveIntensity: 0.28 };
    // Wave 4 & Wave 6 iconic bosses & monsters (bespoke GLBs preserve exact sculpted materials & emissives!)
    case 'king_black_dragon':
    case 'blue_dragon':
    case 'giant_mole':
    case 'cyclops':
    case 'hellhound':
    case 'tztok_jad':
    case 'general_graardor':
    case 'abyssal_demon':
    case 'gargoyle':
      return { scaleMult: 1.0 };
    case 'vannaka':
      // Towering steel-clad Slayer Master distinct from white Falador knights
      return { scaleMult: 1.06, tintHex: '#969EA8' };
    case 'tzhaar_shopkeeper':
      // Volcanic obsidian TzHaar merchant w/ warm magma fissures
      return { scaleMult: 1.0, tintHex: '#3A2C2E', emissiveHex: '#9E2A08', emissiveIntensity: 0.28 };
    case 'black_demon':
      // Remapped to greater_demon.glb with obsidian-crimson demon aura
      return { scaleMult: 0.92, tintHex: '#3A3442', emissiveHex: '#7A161A', emissiveIntensity: 0.28 };
    case 'tree_spirit':
      // Luminous emerald Dramen bark/leaf spirit
      return { scaleMult: 1.02, tintHex: '#8AE8B6', emissiveHex: '#1F7A54', emissiveIntensity: 0.3 };
    // 6 Spectral Barrows Brothers sharing barrows_brother.glb w/ distinct translucent wight auras!
    case 'dharok':
      return { scaleMult: 1.02, tintHex: '#C69C96', emissiveHex: '#4E1E24', emissiveIntensity: 0.24, alpha: 0.82 };
    case 'ahrim':
      return { scaleMult: 1.0, tintHex: '#ACA0DE', emissiveHex: '#3A2874', emissiveIntensity: 0.28, alpha: 0.78 };
    case 'karil':
      return { scaleMult: 0.98, tintHex: '#A4BC98', emissiveHex: '#284C30', emissiveIntensity: 0.22, alpha: 0.8 };
    case 'verac':
      return { scaleMult: 1.02, tintHex: '#CCE0EE', emissiveHex: '#2E5872', emissiveIntensity: 0.24, alpha: 0.8 };
    case 'torag':
      return { scaleMult: 1.03, tintHex: '#A8B6C8', emissiveHex: '#243448', emissiveIntensity: 0.2, alpha: 0.82 };
    case 'guthan':
      return { scaleMult: 1.01, tintHex: '#96D8B8', emissiveHex: '#1E6648', emissiveIntensity: 0.26, alpha: 0.8 };
    // Humanoid Wave 4 quest & Zanaris NPCs
    case 'kaqemeex':
    case 'sanfew':
      return { scaleMult: 1.0, tintHex: '#E8F2EC' };
    case 'shamus':
      return { scaleMult: 1.0, tintHex: '#68D27A' };
    case 'fairy_shopkeeper':
      return { scaleMult: 1.0, tintHex: '#F4C6EE', emissiveHex: '#5E2A64', emissiveIntensity: 0.18 };
    case 'kamfreena':
      return { scaleMult: 1.02, tintHex: '#D8E6F8' };
    default:
      return { scaleMult: 1.0 };
  }
}

interface VisibleNpcSlot {
  tracked: TrackedNpcVisual;
  distSq: number;
}

function compareVisibleNpcs(a: VisibleNpcSlot, b: VisibleNpcSlot): number {
  return a.distSq - b.distSq;
}

export interface TrackedNpcVisual {
  state: NpcPublicState;
  archetype: NpcArchetype;
  resolvedModelId: string;
  prevX: number;
  prevZ: number;
  currX: number;
  currZ: number;
  interpStartX: number;
  interpStartZ: number;
  interpDurationMs: number;
  errX: number;
  errZ: number;
  lastMoveTick: number;
  serverPrevX: number;
  serverPrevZ: number;
  serverCurrX: number;
  serverCurrZ: number;
  wasMovingStep: boolean;
  plane: Plane;
  tickStartMs: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  currentYaw: number;
  targetYaw: number;
  isMoving: boolean;
  lastSeenTick: number;
  lastCombatMs: number;
  lastHp: number;
  hitFlinchTimer: number;
  lastAnimId: AnimId;
  attackTriggeredTick: number;
  pendingAttack: boolean;
  baseScale: number;
  visible: boolean;

  // Pixi3D rigged / static visual
  container: Container3D | null;
  modelRoot: Container3D | null;
  model: Model3D | null;
  shadowMesh: Mesh3D | null;
  rippleMesh: Mesh3D | null;
  fader: ClipCrossFader | null;
  currentClip: string;
  mountedModelId: string;
  mountedIsFallback: boolean;
  isRigged: boolean;
  shadowCasting: boolean;
  staticFallbackMesh: Mesh3D | null;
}

export class NpcRenderer {
  public readonly group = new Container3D({ label: 'HDOS_NPCs' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;
  private readonly getWaterSurfaceY: (wx: number, wz: number) => number;
  private readonly npcs = new Map<number, TrackedNpcVisual>();

  // Shared cached variant material lists so identical bosses / ghosts auto-instance via BonePit with zero leaks!
  private readonly variantMatCache = new Map<string, BaseMaterial3D[]>();
  private readonly staticVariantMatCache = new Map<string, BaseMaterial3D>();
  private deathReaperRes: DeathReaperResources | null = null;
  private duckRippleRes: DuckRippleResources | null = null;

  // Reused per-frame sort buffers (zero GC churn!)
  private readonly visibleListBuf: VisibleNpcSlot[] = [];
  private readonly visibleSlotPool: VisibleNpcSlot[] = [];

  private activePlane: Plane = 0;
  private visibleCount = 0;
  private shadowsEnabled = true;
  private hideNpcs = false;
  private animElapsedSec = 0;
  private disposed = false;
  private unsubAssets: (() => void) | null = null;
  // Adaptive server tick cadence & jitter EMA for silky NPC locomotion under 200-300ms RTT + ±50ms jitter
  private lastCadenceTick = -1;
  private lastCadenceMs = 0;
  private emaTickMs = TICK_MS;
  private emaJitterMs = 0;

  constructor(
    worldMap: WorldMapData,
    assets: AssetLoader,
    getWaterSurfaceY?: (wx: number, wz: number) => number
  ) {
    this.worldMap = worldMap;
    this.assets = assets;
    this.getWaterSurfaceY = getWaterSurfaceY ?? (() => -0.18);

    this.unsubAssets = this.assets.onNpcModelLoaded((modelId, asset) => {
      this.onNpcAssetLoaded(modelId, asset);
    });
  }

  private sampleNpcHeight(arch: NpcArchetype, plane: Plane, wx: number, wz: number): number {
    const wy = getTileHeight(this.worldMap, plane, wx, wz);
    if (plane === 0 && isSwimmingDuckNpc(arch.typeId, arch.modelId)) {
      // Seat swimming river/pond ducks cleanly IN the local water surface (River Lum, Lumbridge/Draynor/Falador ponds)
      return Math.max(wy, this.getWaterSurfaceY(wx, wz) - 0.015);
    }
    return wy;
  }

  private applyNpcShadowFlags(tracked: TrackedNpcVisual, castShadow: boolean, receiveShadow: boolean): void {
    tracked.shadowCasting = castShadow;
    if (!tracked.modelRoot) return;
    tracked.modelRoot.traverse((node) => {
      if (node instanceof Mesh3D) {
        const isEmissiveEye = node.label === 'DeathReaper_GlowingEyes';
        node.castShadow = isEmissiveEye ? false : castShadow;
        node.receiveShadow = isEmissiveEye ? false : receiveShadow;
        node.invalidate();
      }
    });
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;
    for (const tracked of this.npcs.values()) {
      const isDuck = isSwimmingDuckNpc(tracked.archetype.typeId, tracked.resolvedModelId);
      const noShadow = isTranslucentNpc(tracked.archetype.typeId, tracked.resolvedModelId) || isDuck;
      if (tracked.shadowMesh) {
        // Use crisp directional shadow map in HDOS modes; keep blob shadow in Classic 2007 (never on swimming ducks!)
        tracked.shadowMesh.visible = !enabled && !isDuck;
      }
      this.applyNpcShadowFlags(tracked, enabled && !noShadow, enabled);
    }
  }

  /**
   * RuneLite Entity Hider: hide all NPC visuals & overlays cleanly with zero draw calls or bone updates!
   */
  public setHideNpcs(hide: boolean): void {
    const next = Boolean(hide);
    if (this.hideNpcs === next) return;
    this.hideNpcs = next;
    this.group.visible = !next;
    if (next) {
      this.visibleCount = 0;
      for (const tracked of this.npcs.values()) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
      }
    }
  }

  public isHideNpcs(): boolean {
    return this.hideNpcs;
  }

  public getRequiredModelIds(): string[] {
    const ids = new Set<string>(EXTRA_RIGGED_NPC_MODEL_IDS);
    for (let i = 0; i < NPC_ARCHETYPES.length; i++) {
      ids.add(NPC_ARCHETYPES[i].modelId);
    }
    ids.delete('death_reaper'); // Procedural sculpted Grim Reaper built directly in NpcRenderer.ts!
    return Array.from(ids);
  }

  private resolveModelId(arch: NpcArchetype, sheared: boolean): string {
    if (arch.isShearableSheep || arch.modelId === 'sheep_woolly') {
      return sheared ? 'sheep_sheared' : 'sheep_woolly';
    }
    if (arch.typeId === 'black_demon') {
      return 'greater_demon';
    }
    return arch.modelId;
  }

  /**
   * Compute center world position for 1x1 or 2x2 SW-anchored OSRS NPCs.
   * Per shared/worldMap.ts: tx in [x..x+size-1], tz in [z-size+1..z].
   */
  private tileToNpcWorldCenter(tx: number, tz: number, size: 1 | 2): [number, number] {
    return [tx + size * 0.5, tz + 1.0 - size * 0.5];
  }

  private recordTickCadence(tick: number, now: number): void {
    if (this.lastCadenceTick >= 0) {
      const tickDelta = tick - this.lastCadenceTick;
      if (tickDelta > 0 && tickDelta <= 3) {
        const perTickMs = (now - this.lastCadenceMs) / tickDelta;
        if (perTickMs >= 320 && perTickMs <= 1050) {
          const absErr = Math.abs(perTickMs - this.emaTickMs);
          this.emaJitterMs = Math.min(90, this.emaJitterMs * 0.8 + absErr * 0.2);
          const clampedSample = Math.max(520, Math.min(680, perTickMs));
          this.emaTickMs = Math.max(520, Math.min(680, this.emaTickMs * 0.82 + clampedSample * 0.18));
        }
        this.lastCadenceTick = tick;
        this.lastCadenceMs = now;
      } else if (tickDelta < -50 || tickDelta > 3) {
        this.lastCadenceTick = tick;
        this.lastCadenceMs = now;
      }
    } else {
      this.lastCadenceTick = tick;
      this.lastCadenceMs = now;
    }
  }

  private getAdaptiveStepDurationMs(): number {
    const jitterCushion = Math.min(36, Math.max(0, this.emaJitterMs * 0.5));
    return Math.max(540, Math.min(730, this.emaTickMs + jitterCushion));
  }

  public applyTickNpcs(
    tick: number,
    activePlane: Plane,
    npcs: readonly NpcPublicState[],
    source: TickFrameSource = 'full'
  ): void {
    this.activePlane = activePlane;
    // v4 S2C_SELF_TICK frames carry stale T-1 sector NPC snapshots — never re-tick or rewind NPCs on 'self'!
    if (source === 'self') return;

    const now = performance.now();
    this.recordTickCadence(tick, now);
    const adaptiveStepMs = this.getAdaptiveStepDurationMs();

    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      const arch = getNpcArchetype(n.typeId) ?? getNpcArchetypeByIndex(n.typeIndex) ?? NPC_ARCHETYPES[0];
      const resolvedModelId = this.resolveModelId(arch, n.sheared);
      const [wx, wz] = this.tileToNpcWorldCenter(n.x, n.z, arch.size);
      const wy = this.sampleNpcHeight(arch, n.plane, wx, wz);

      let tracked = this.npcs.get(n.id);
      if (!tracked) {
        const yaw = osrsFacingToYaw(n.facing);
        const initialMoved =
          (n.prevX !== n.x || n.prevZ !== n.z) && Math.hypot(n.x - n.prevX, n.z - n.prevZ) <= 3;
        const [startWx, startWz] = initialMoved ? this.tileToNpcWorldCenter(n.prevX, n.prevZ, arch.size) : [wx, wz];
        const startWy = initialMoved ? this.sampleNpcHeight(arch, n.plane, startWx, startWz) : wy;
        tracked = {
          state: n,
          archetype: arch,
          resolvedModelId,
          prevX: n.prevX,
          prevZ: n.prevZ,
          currX: n.x,
          currZ: n.z,
          interpStartX: initialMoved ? n.prevX : n.x,
          interpStartZ: initialMoved ? n.prevZ : n.z,
          interpDurationMs: adaptiveStepMs,
          errX: 0,
          errZ: 0,
          lastMoveTick: tick,
          serverPrevX: n.prevX,
          serverPrevZ: n.prevZ,
          serverCurrX: n.x,
          serverCurrZ: n.z,
          wasMovingStep: initialMoved,
          plane: n.plane,
          tickStartMs: now,
          worldX: startWx,
          worldY: startWy,
          worldZ: startWz,
          currentYaw: yaw,
          targetYaw: yaw,
          isMoving: initialMoved,
          lastSeenTick: tick,
          lastCombatMs: n.inCombat || n.hp < n.maxHp ? now : 0,
          lastHp: n.hp,
          hitFlinchTimer: 0,
          lastAnimId: n.animId,
          attackTriggeredTick: isNpcAttackAnim(n.animId) ? tick : -999,
          pendingAttack: isNpcAttackAnim(n.animId),
          baseScale: (arch.scale ?? 1.0) * getBossVariantVisual(arch.typeId).scaleMult,
          visible: false,
          container: null,
          modelRoot: null,
          model: null,
          shadowMesh: null,
          rippleMesh: null,
          fader: null,
          currentClip: '',
          mountedModelId: '',
          mountedIsFallback: true,
          isRigged: false,
          shadowCasting: false,
          staticFallbackMesh: null,
        };
        this.npcs.set(n.id, tracked);
      } else {
        tracked.state = n;
        tracked.archetype = arch;
        tracked.resolvedModelId = resolvedModelId;
        tracked.lastSeenTick = tick;
        if (n.inCombat || n.hp < n.maxHp) {
          tracked.lastCombatMs = now;
        }
        // Trigger visceral damage hit-flinch recoil whenever HP drops!
        if (n.hp < tracked.lastHp && !n.dead) {
          tracked.hitFlinchTimer = 0.22;
        }
        tracked.lastHp = n.hp;

        // Edge-triggered attack detection (1 server attack cycle = 1 crisp swing; covers 2t monsters & 3t Jad telegraph!)
        const isAtk = isNpcAttackAnim(n.animId);
        const wasAtk = isNpcAttackAnim(tracked.lastAnimId);
        if (n.dead) {
          tracked.pendingAttack = false;
          tracked.hitFlinchTimer = 0;
        } else if (isAtk && (!wasAtk || tick < tracked.attackTriggeredTick || tick >= tracked.attackTriggeredTick + 3)) {
          tracked.pendingAttack = true;
          tracked.attackTriggeredTick = tick;
        }
        tracked.lastAnimId = n.animId;

        const serverMoved = n.prevX !== n.x || n.prevZ !== n.z;
        const tickLag = tracked.lastMoveTick - tick;
        const isDuplicateTick = tickLag >= 0 && tickLag <= 50;
        const isStaleReplay =
          serverMoved &&
          tick - tracked.lastMoveTick >= 0 &&
          tick - tracked.lastMoveTick <= 1 &&
          n.prevX === tracked.serverPrevX &&
          n.prevZ === tracked.serverPrevZ &&
          n.x === tracked.serverCurrX &&
          n.z === tracked.serverCurrZ;

        if (!isDuplicateTick && !isStaleReplay) {
          const jumped =
            tracked.plane !== n.plane ||
            Math.hypot(n.x - n.prevX, n.z - n.prevZ) > 3 ||
            Math.hypot(n.x - tracked.currX, n.z - tracked.currZ) > 3;

          tracked.plane = n.plane;
          tracked.lastMoveTick = tick;
          tracked.serverPrevX = n.prevX;
          tracked.serverPrevZ = n.prevZ;
          tracked.serverCurrX = n.x;
          tracked.serverCurrZ = n.z;

          if (jumped) {
            tracked.prevX = n.x;
            tracked.prevZ = n.z;
            tracked.currX = n.x;
            tracked.currZ = n.z;
            tracked.interpStartX = n.x;
            tracked.interpStartZ = n.z;
            tracked.interpDurationMs = adaptiveStepMs;
            tracked.errX = 0;
            tracked.errZ = 0;
            tracked.wasMovingStep = false;
            tracked.worldX = wx;
            tracked.worldY = wy;
            tracked.worldZ = wz;
            tracked.targetYaw = osrsFacingToYaw(n.facing);
            tracked.currentYaw = tracked.targetYaw;
            tracked.isMoving = false;
            tracked.hitFlinchTimer = 0;
          } else {
            // Invert SW-anchored tileToNpcWorldCenter for C0-continuous live visual anchor + smooth error decay!
            const visTileX = tracked.worldX - arch.size * 0.5;
            const visTileZ = tracked.worldZ - (1.0 - arch.size * 0.5);
            const distToPrev = Math.hypot(visTileX - n.prevX, visTileZ - n.prevZ);

            tracked.prevX = n.prevX;
            tracked.prevZ = n.prevZ;
            tracked.currX = n.x;
            tracked.currZ = n.z;
            tracked.wasMovingStep = serverMoved;

            if (serverMoved) {
              if (distToPrev <= NPC_C0_CONTINUITY_MAX_DIST) {
                tracked.interpStartX = visTileX;
                tracked.interpStartZ = visTileZ;
                tracked.errX = 0;
                tracked.errZ = 0;
              } else {
                tracked.interpStartX = n.prevX;
                tracked.interpStartZ = n.prevZ;
                tracked.errX = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileX - n.prevX));
                tracked.errZ = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileZ - n.prevZ));
              }
              tracked.interpDurationMs = adaptiveStepMs;
              tracked.isMoving = true;
            } else {
              const distToCurr = Math.hypot(visTileX - n.x, visTileZ - n.z);
              if (distToCurr > 0.008 && distToCurr <= NPC_C0_CONTINUITY_MAX_DIST) {
                tracked.interpStartX = visTileX;
                tracked.interpStartZ = visTileZ;
                tracked.errX = 0;
                tracked.errZ = 0;
                tracked.interpDurationMs = Math.max(85, Math.min(280, distToCurr * adaptiveStepMs));
              } else if (distToCurr > NPC_C0_CONTINUITY_MAX_DIST) {
                tracked.interpStartX = n.x;
                tracked.interpStartZ = n.z;
                tracked.errX = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileX - n.x));
                tracked.errZ = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileZ - n.z));
                tracked.interpDurationMs = adaptiveStepMs;
              } else {
                tracked.interpStartX = n.x;
                tracked.interpStartZ = n.z;
                tracked.errX = 0;
                tracked.errZ = 0;
                tracked.interpDurationMs = adaptiveStepMs;
                tracked.worldX = wx;
                tracked.worldY = wy;
                tracked.worldZ = wz;
              }
              tracked.isMoving = false;
            }
            tracked.targetYaw = osrsFacingToYaw(n.facing);
          }
          tracked.tickStartMs = now;
        } else {
          tracked.plane = n.plane;
        }
      }
    }

    // Despawn NPCs no longer in AOI
    for (const [id, tracked] of this.npcs) {
      if (tracked.lastSeenTick !== tick) {
        this.destroyNpcVisual(tracked);
        this.npcs.delete(id);
      }
    }
  }

  private onNpcAssetLoaded(modelId: string, _asset: NpcModelAsset): void {
    if (this.disposed) return;

    // Collect & detach active visuals referencing this modelId BEFORE destroying old variant materials!
    const toRemount: Array<{ tracked: TrackedNpcVisual; wantRigged: boolean; wasVisible: boolean }> = [];
    for (const tracked of this.npcs.values()) {
      if (tracked.resolvedModelId === modelId && tracked.container) {
        toRemount.push({
          tracked,
          wantRigged: tracked.isRigged || tracked.mountedIsFallback,
          wasVisible: tracked.visible,
        });
        this.destroyNpcVisual(tracked);
      }
    }

    // Drop any cached variant materials built against fallback materials for this modelId
    for (const [k, mats] of this.variantMatCache) {
      if (k.startsWith(`${modelId}:`)) {
        for (let i = 0; i < mats.length; i++) mats[i].destroy();
        this.variantMatCache.delete(k);
      }
    }
    for (const [k, mat] of this.staticVariantMatCache) {
      if (k.startsWith(`${modelId}:`)) {
        mat.destroy();
        this.staticVariantMatCache.delete(k);
      }
    }

    for (let i = 0; i < toRemount.length; i++) {
      const { tracked, wantRigged, wasVisible } = toRemount[i];
      this.mountNpcVisual(tracked, wantRigged);
      if (!wasVisible || this.hideNpcs) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
      }
    }
  }

  private cloneMaterialForVariant(
    src: BaseMaterial3D,
    isGhost: boolean,
    variant: BossVariantVisual
  ): BaseMaterial3D {
    if (isGhost) {
      if (src instanceof Material3D) {
        return src.clone({
          baseColor: 0xc8f4fc,
          alphaMode: 'blend',
          alpha: 0.64,
          roughness: 0.35,
          emissive: { color: 0x44a8c8, strength: 0.42 },
        });
      }
      return src.clone({
        baseColor: 0xc4f0f8,
        alphaMode: 'blend',
        alpha: 0.64,
      });
    }

    if (variant.tintHex || variant.alpha !== undefined) {
      const tint = variant.tintHex ? hexToRgbNumber(variant.tintHex) : undefined;
      const alphaOpts =
        variant.alpha !== undefined && variant.alpha < 1
          ? { alphaMode: 'blend' as const, alpha: variant.alpha }
          : {};
      if (src instanceof Material3D) {
        return src.clone({
          ...(tint !== undefined ? { baseColor: tint } : {}),
          ...alphaOpts,
          emissive:
            variant.emissiveHex && variant.emissiveIntensity
              ? { color: hexToRgbNumber(variant.emissiveHex), strength: variant.emissiveIntensity }
              : undefined,
        });
      }
      return src.clone({
        ...(tint !== undefined ? { baseColor: tint } : {}),
        ...alphaOpts,
      });
    }

    return src;
  }

  private getOrCreateVariantMaterials(
    modelId: string,
    typeId: string,
    sourceMaterials: readonly BaseMaterial3D[],
    isGhost: boolean,
    variant: BossVariantVisual
  ): BaseMaterial3D[] | undefined {
    if (!isGhost && !variant.tintHex && variant.alpha === undefined) return undefined;
    const key = `${modelId}:${typeId}`;
    const cached = this.variantMatCache.get(key);
    if (cached && cached.length === sourceMaterials.length) return cached;
    if (cached) {
      for (let i = 0; i < cached.length; i++) cached[i].destroy();
    }
    const created: BaseMaterial3D[] = new Array(sourceMaterials.length);
    for (let i = 0; i < sourceMaterials.length; i++) {
      created[i] = this.cloneMaterialForVariant(sourceMaterials[i], isGhost, variant);
    }
    this.variantMatCache.set(key, created);
    return created;
  }

  private getOrCreateStaticVariantMaterial(
    modelId: string,
    typeId: string,
    baseMat: Material3D,
    isGhost: boolean,
    variant: BossVariantVisual
  ): BaseMaterial3D {
    if (!isGhost && !variant.tintHex && variant.alpha === undefined) return baseMat;
    const key = `${modelId}:${typeId}:static`;
    const cached = this.staticVariantMatCache.get(key);
    if (cached) return cached;
    const created = this.cloneMaterialForVariant(baseMat, isGhost, variant);
    this.staticVariantMatCache.set(key, created);
    return created;
  }

  private mountNpcVisual(tracked: TrackedNpcVisual, rigged: boolean, castSunShadowOverride?: boolean): void {
    this.destroyNpcVisual(tracked);

    const modelId = tracked.resolvedModelId;
    const isReaper = isDeathReaperNpc(tracked.archetype.typeId, modelId);
    const isDuck = isSwimmingDuckNpc(tracked.archetype.typeId, modelId);
    // Procedural-only NPC models (e.g. death_reaper) have no .glb on disk -> never query AssetLoader (0 404 errors!).
    const asset = isReaper ? null : this.assets.getNpcModelSync(modelId);
    const isGhost = isSpectralGhostNpc(tracked.archetype.typeId, modelId);
    const variant = getBossVariantVisual(tracked.archetype.typeId);
    const scale = (tracked.archetype.scale ?? 1.0) * variant.scaleMult;
    tracked.baseScale = scale;

    const container = new Container3D({ label: `NPC_${tracked.state.id}_${modelId}` });

    const shadowRes = getBlobShadowResources();
    const shadowMesh = new Mesh3D({
      label: 'NPC_BlobShadow',
      geometry: shadowRes.geometry,
      material: shadowRes.material,
      castShadow: false,
      receiveShadow: false,
    });
    const shScale = getNpcBlobShadowScale(modelId, tracked.archetype.size, scale);
    shadowMesh.position.y = 0.03;
    shadowMesh.scale.set(shScale, 1, shScale);
    shadowMesh.visible = !this.shadowsEnabled && !isDuck;
    container.addChild(shadowMesh);

    let rippleMesh: Mesh3D | null = null;
    if (isDuck) {
      if (!this.duckRippleRes) {
        this.duckRippleRes = buildDuckRippleResources();
      }
      rippleMesh = new Mesh3D({
        label: 'NPC_DuckWaterRipple',
        geometry: this.duckRippleRes.geometry,
        material: this.duckRippleRes.material,
        castShadow: false,
        receiveShadow: false,
      });
      // Container rests at waterY - 0.015 -> +0.032 sits cleanly at waterY + 0.017 (zero z-fighting!)
      rippleMesh.position.y = 0.032;
      container.addChild(rippleMesh);
    }

    const allowSunShadow = this.shadowsEnabled && !isGhost && !isDuck && !(variant.alpha !== undefined && variant.alpha < 1);
    const castSunShadow = castSunShadowOverride !== undefined ? castSunShadowOverride && allowSunShadow : allowSunShadow;

    if (isReaper) {
      if (!this.deathReaperRes) {
        this.deathReaperRes = buildDeathReaperResources();
      }
      const res = this.deathReaperRes;
      const reaperRoot = new Container3D({ label: `NpcDeathReaper_${tracked.state.id}` });
      new Mesh3D({
        label: 'DeathReaper_CloakAndScythe',
        geometry: res.bodyGeo,
        material: res.bodyMat,
        castShadow: castSunShadow,
        receiveShadow: this.shadowsEnabled,
        parent: reaperRoot,
      });
      new Mesh3D({
        label: 'DeathReaper_GlowingEyes',
        geometry: res.glowGeo,
        material: res.glowMat,
        castShadow: false,
        receiveShadow: false,
        parent: reaperRoot,
      });
      reaperRoot.scale.set(scale, scale, scale);
      container.addChild(reaperRoot);

      tracked.container = container;
      tracked.modelRoot = reaperRoot;
      tracked.model = null;
      tracked.staticFallbackMesh = null;
      tracked.shadowMesh = shadowMesh;
      tracked.rippleMesh = rippleMesh;
      tracked.fader = null;
      tracked.currentClip = '';
      tracked.mountedModelId = modelId;
      tracked.mountedIsFallback = false;
      tracked.isRigged = false;
      tracked.shadowCasting = castSunShadow;
    } else if (rigged && asset?.source) {
      // Auto-instanced BonePit animated Model3D!
      const useCoalesced = Boolean(asset.skinnedParts && asset.skinnedParts.length > 0);
      const variantMats = useCoalesced
        ? undefined
        : this.getOrCreateVariantMaterials(
            modelId,
            tracked.archetype.typeId,
            asset.source.materials,
            isGhost,
            variant
          );
      const model = new Model3D({
        label: `NpcModel_${modelId}`,
        source: asset.source,
        autoUpdate: false,
        castShadow: castSunShadow,
        receiveShadow: this.shadowsEnabled,
        materials: variantMats,
      });

      // Wave 16H Skinned NPC Coalescing: replaces 6-7 individual body/gear SkinnedMeshes with 1-2
      // coalesced skinned Mesh3Ds bound to the exact same model.skeletons[0] (-70 to -105 city DE calls!)
      if (useCoalesced && asset.skinnedParts && model.skeletons.length === 1) {
        const rawMeshes: Mesh3D[] = [];
        model.traverse((node) => {
          if (node instanceof Mesh3D) rawMeshes.push(node);
        });
        for (let i = 0; i < rawMeshes.length; i++) {
          rawMeshes[i].visible = false;
          rawMeshes[i].castShadow = false;
          rawMeshes[i].parent?.removeChild(rawMeshes[i]);
        }
        const coalBaseMats = asset.skinnedParts.map((p) => p.material);
        const coalVariantMats = this.getOrCreateVariantMaterials(
          `${modelId}:coal`,
          tracked.archetype.typeId,
          coalBaseMats,
          isGhost,
          variant
        );
        const skel = model.skeletons[0];
        for (let i = 0; i < asset.skinnedParts.length; i++) {
          const part = asset.skinnedParts[i];
          const coalMesh = new Mesh3D({
            label: `NpcCoal_${modelId}_${i}`,
            geometry: part.geometry,
            material: coalVariantMats ? coalVariantMats[i] : part.material,
            skeleton: skel,
            castShadow: castSunShadow,
            receiveShadow: this.shadowsEnabled,
          });
          model.addChild(coalMesh);
        }
      }

      model.scale.set(scale, scale, scale);
      container.addChild(model);

      const fader = model.player ? new ClipCrossFader(model.player) : null;

      tracked.container = container;
      tracked.modelRoot = model;
      tracked.model = model;
      tracked.shadowMesh = shadowMesh;
      tracked.rippleMesh = rippleMesh;
      tracked.fader = fader;
      tracked.currentClip = '';
      tracked.mountedModelId = modelId;
      tracked.mountedIsFallback = asset.isFallback;
      tracked.isRigged = true;
      tracked.shadowCasting = castSunShadow;
      tracked.staticFallbackMesh = null;

      this.playNpcClip(tracked, mapServerAnimToNpcClip(tracked.state.animId, tracked.isMoving, tracked.state.dead));
      // Apply initial desynchronized pose immediately on frame 0 so spawning herds never flash in lockstep!
      if (fader) {
        fader.update(0);
      }
    } else if (asset) {
      const staticMat = this.getOrCreateStaticVariantMaterial(
        modelId,
        tracked.archetype.typeId,
        asset.staticMaterial,
        isGhost,
        variant
      );
      const mesh = new Mesh3D({
        label: `NpcStatic_${modelId}`,
        geometry: asset.staticGeometry,
        material: staticMat,
        castShadow: castSunShadow,
        receiveShadow: this.shadowsEnabled,
      });
      mesh.scale.set(scale, scale, scale);
      container.addChild(mesh);

      tracked.container = container;
      tracked.modelRoot = mesh;
      tracked.model = null;
      tracked.staticFallbackMesh = mesh;
      tracked.shadowMesh = shadowMesh;
      tracked.rippleMesh = rippleMesh;
      tracked.fader = null;
      tracked.currentClip = '';
      tracked.mountedModelId = modelId;
      tracked.mountedIsFallback = asset.isFallback;
      tracked.isRigged = false;
      tracked.shadowCasting = castSunShadow;
    }

    container.position.set(tracked.worldX, tracked.worldY, tracked.worldZ);
    if (tracked.modelRoot) tracked.modelRoot.rotation.y = tracked.currentYaw;
    tracked.visible = true;
    this.group.addChild(container);
  }

  private destroyNpcVisual(tracked: TrackedNpcVisual): void {
    if (tracked.fader) {
      tracked.fader.stopAll();
      tracked.fader = null;
    }
    if (tracked.container) {
      this.group.removeChild(tracked.container);
      // Destroy ONLY node wrappers + Model3D skeletons/player; NEVER shared geometries or materials!
      tracked.container.destroy({ children: true });
      tracked.container = null;
    }
    tracked.modelRoot = null;
    tracked.model = null;
    tracked.shadowMesh = null;
    tracked.rippleMesh = null;
    tracked.staticFallbackMesh = null;
    tracked.currentClip = '';
    tracked.mountedModelId = '';
    tracked.visible = false;
  }

  private playNpcClip(tracked: TrackedNpcVisual, clipName: 'idle' | 'walk' | 'attack' | 'death'): void {
    const player = tracked.model?.player;
    const fader = tracked.fader;
    if (!player || !fader) return;

    let resolved = player.getAnimation(clipName)
      ? clipName
      : player.getAnimation('idle')
        ? 'idle'
        : player.animationLabels[0];
    if (!resolved) return;

    if (resolved === 'attack') {
      // Only fire a fresh attack swing when edge-triggered by a new server attack cycle (kills double-firing!)
      if (tracked.pendingAttack) {
        tracked.pendingAttack = false;
        fader.transitionTo('attack', NPC_CROSSFADE_SEC, false, true);
        if (fader.current) fader.current.animationSpeed = 1.0;
        tracked.currentClip = 'attack';
        return;
      }
      // Let active attack swing finish cleanly; once finished during server animUntilTick tail, blend back to walk/idle!
      if (tracked.currentClip === 'attack' && fader.current?.playing) return;
      const postAttack = tracked.isMoving && player.getAnimation('walk') ? 'walk' : 'idle';
      resolved = player.getAnimation(postAttack) ? postAttack : player.animationLabels[0];
      if (!resolved) return;
    }

    // Never interrupt an active death clip; let a triggered attack swing finish before returning to idle
    if (tracked.currentClip === 'death' && tracked.state.dead) return;
    if (tracked.currentClip === 'attack' && resolved === 'idle' && fader.current?.playing) return;
    if (tracked.currentClip === resolved) return;

    const loop = resolved !== 'death';
    fader.transitionTo(resolved, NPC_CROSSFADE_SEC, loop, false);
    if (fader.current) {
      if (loop) {
        // Desynchronize phase & tempo (0.86..1.14x) on EVERY idle/walk transition so herds NEVER sync into clones!
        fader.current.animationSpeed = npcAnimSpeed(tracked.state.id);
        const dur = fader.current.animation.duration;
        if (dur > 0.05) {
          fader.current.time = npcPhaseUnit(tracked.state.id) * dur;
        }
      } else {
        fader.current.animationSpeed = 1.0;
      }
    }
    tracked.currentClip = resolved;
  }

  /**
   * Layer unmistakable procedural wildlife, boss & monster life onto every NPC:
   * - Rhythmic spider breathing/rock, paddling water ducks, hopping swamp frogs, bobbing coastal seagulls
   * - Eerie floating ghosts & Barrows wights, heavy boss chest-heave & attack lunge
   * - Visible idle breathing on ALL 58 NPCs + visceral damage hit-flinch recoil!
   */
  private applyNpcProceduralLife(tracked: TrackedNpcVisual, clampedDt: number, elapsedSec: number): void {
    const root = tracked.modelRoot;
    if (!root) return;

    const base = tracked.baseScale;
    if (tracked.state.dead) {
      root.position.set(0, 0, 0);
      root.rotation.set(0, tracked.currentYaw, 0);
      root.scale.set(base, base, base);
      if (tracked.rippleMesh) tracked.rippleMesh.visible = false;
      return;
    }

    const speedMult = npcAnimSpeed(tracked.state.id);
    const phaseOff = npcPhaseUnit(tracked.state.id) * Math.PI * 2;
    const tInd = elapsedSec * speedMult;
    const phase = tInd * 2.4 + phaseOff;
    const mid = tracked.resolvedModelId;
    const typeId = tracked.archetype.typeId;

    let offsetY = 0;
    let pitchX = 0;
    let rollZ = 0;
    let syMult = 1.0;

    if (mid === 'duck') {
      // Gentle buoyant water bob (<= +/-0.015m so duck stays seated IN water, never popping above!)
      offsetY += Math.sin(tInd * 3.2 + phaseOff) * 0.015;
      pitchX += Math.sin(tInd * 3.2 + phaseOff) * 0.042;
      rollZ += Math.cos(tInd * 2.3 + phaseOff * 1.3) * 0.048;
      if (tracked.rippleMesh) {
        tracked.rippleMesh.visible = true;
        const ripFreq = tracked.isMoving ? 3.8 : 2.3;
        const pulse = 0.88 + 0.18 * (0.5 + 0.5 * Math.sin(tInd * ripFreq + phaseOff));
        const wakeStretch = tracked.isMoving ? 1.18 : 1.0;
        tracked.rippleMesh.rotation.y = tracked.currentYaw;
        tracked.rippleMesh.scale.set(pulse, 1, pulse * wakeStretch);
      }
    } else if (mid === 'frog') {
      // Rhythmic swamp frog hop-bob + throat puff!
      const rawHop = Math.max(0, Math.sin(tInd * 3.1 + phaseOff));
      const hop = rawHop * rawHop * rawHop;
      offsetY += hop * 0.17;
      syMult += hop * 0.12 - (1 - hop) * 0.035;
      pitchX -= hop * 0.14;
    } else if (mid === 'seagull') {
      // Grounded coastal dock stance: alert head/wing sway with feet firmly planted on pier/shore!
      const sway = Math.sin(tInd * 2.6 + phaseOff);
      rollZ += sway * 0.05;
      syMult += Math.sin(tInd * 2.9 + phaseOff) * 0.02;
    } else if (isDeathReaperNpc(typeId, mid)) {
      // Ominous slow Grim Reaper levitation + gentle cloak sway!
      offsetY += 0.08 + Math.sin(tInd * 2.0 + phaseOff) * 0.06;
      rollZ += Math.sin(tInd * 1.25 + phaseOff * 0.6) * 0.032;
      pitchX += Math.sin(tInd * 1.6 + phaseOff) * 0.025;
    } else if (isTranslucentNpc(typeId, mid)) {
      // Eerie levitating hover for Ghosts & all 6 Barrows Brothers!
      offsetY += 0.12 + Math.sin(tInd * 2.2 + phaseOff) * 0.085;
      rollZ += Math.sin(tInd * 1.4 + phaseOff * 0.7) * 0.04;
    } else if (mid === 'giant_spider' || mid === 'spider' || typeId.includes('spider')) {
      // Grounded arachnid breathing pulse with all 8 legs planted on terrain!
      const pulse = Math.sin(tInd * 2.8 + phaseOff);
      syMult += pulse * 0.022;
      rollZ += Math.sin(tInd * 1.9 + phaseOff * 1.1) * 0.022;
    } else if (COLOSSAL_BOSS_MODELS.has(mid)) {
      // Heavy menacing boss chest heave + attack lunge
      const heave = Math.sin(tInd * 2.0 + phaseOff);
      syMult += heave * 0.018;
      rollZ += Math.sin(tInd * 1.1 + phaseOff * 0.8) * 0.018;
      if (tracked.currentClip === 'attack' && tracked.fader?.current?.playing) {
        pitchX += 0.08;
      }
    } else if (!tracked.isMoving) {
      // Grounded breathing micro-accent (zero vertical foot lift!) complementing skeletal idle clips
      const breath = Math.sin(phase);
      syMult += breath * 0.012;
      rollZ += Math.sin(phase * 0.5) * 0.014;
    }

    // Visceral damage hit-flinch recoil on every player hit!
    if (tracked.hitFlinchTimer > 0) {
      tracked.hitFlinchTimer = Math.max(0, tracked.hitFlinchTimer - clampedDt);
      const u = 1 - tracked.hitFlinchTimer / 0.22;
      const recoil = Math.sin(u * Math.PI);
      pitchX -= 0.2 * recoil;
      syMult *= 1 - 0.075 * recoil;
    }

    root.position.set(0, offsetY, 0);
    root.rotation.set(pitchX, tracked.currentYaw, rollZ);
    root.scale.set(base, base * syMult, base);
  }

  public update(
    dt: number,
    focusX: number,
    focusZ: number,
    frustum?: NpcCameraFrustum2DLike | null
  ): void {
    const now = performance.now();
    const clampedDt = Math.min(dt, 0.1);
    this.animElapsedSec += clampedDt;

    if (this.hideNpcs) {
      this.group.visible = false;
      this.visibleCount = 0;
      for (const tracked of this.npcs.values()) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
      }
      return;
    }
    this.group.visible = true;

    let visCount = 0;

    for (const tracked of this.npcs.values()) {
      // Hide NPCs on planes above the player's active plane
      if (tracked.plane > this.activePlane) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
        continue;
      }

      if (tracked.errX !== 0 || tracked.errZ !== 0) {
        const errDecay = Math.exp(-NPC_ERR_DECAY_RATE * clampedDt);
        tracked.errX *= errDecay;
        tracked.errZ *= errDecay;
        if (Math.abs(tracked.errX) < 1e-4) tracked.errX = 0;
        if (Math.abs(tracked.errZ) < 1e-4) tracked.errZ = 0;
      }
      const dur = Math.max(1, tracked.interpDurationMs);
      const rawT = (now - tracked.tickStartMs) / dur;
      const t = Math.max(0, Math.min(1, rawT));
      const tileX = tracked.interpStartX + (tracked.currX - tracked.interpStartX) * t + tracked.errX;
      const tileZ = tracked.interpStartZ + (tracked.currZ - tracked.interpStartZ) * t + tracked.errZ;
      const [wx, wz] = this.tileToNpcWorldCenter(tileX, tileZ, tracked.archetype.size);
      const dxFocus = wx - focusX;
      const dzFocus = wz - focusZ;
      const distSq = dxFocus * dxFocus + dzFocus * dzFocus;
      if (distSq > NPC_VIS_DIST_SQ) {
        tracked.worldX = wx;
        tracked.worldZ = wz;
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
        continue;
      }
      if (frustum && distSq > NPC_FOCUS_KEEP_DIST_SQ) {
        const npcRadius =
          tracked.archetype.size === 2 || COLOSSAL_BOSS_MODELS.has(tracked.resolvedModelId) ? 4.5 : 2.5;
        if (!isNpcInFrustum2D(frustum, wx, wz, npcRadius)) {
          tracked.worldX = wx;
          tracked.worldZ = wz;
          tracked.visible = false;
          if (tracked.container) tracked.container.visible = false;
          continue;
        }
      }

      const wy = this.sampleNpcHeight(tracked.archetype, tracked.plane, wx, wz);

      const prevWx = tracked.worldX;
      const prevWz = tracked.worldZ;
      tracked.worldX = wx;
      tracked.worldY = wy;
      tracked.worldZ = wz;
      const frameMoved = Math.hypot(wx - prevWx, wz - prevWz) > 0.002;
      const settlingRemainder =
        !tracked.wasMovingStep &&
        t < 0.96 &&
        Math.hypot(tracked.currX - tracked.interpStartX, tracked.currZ - tracked.interpStartZ) > 0.04;
      tracked.isMoving = (tracked.wasMovingStep && rawT < NPC_WALK_GRACE_T) || settlingRemainder || frameMoved;

      if (tracked.isMoving) {
        const dx = tracked.wasMovingStep
          ? tracked.currX - tracked.prevX
          : tracked.currX - tracked.interpStartX;
        const dz = tracked.wasMovingStep
          ? tracked.currZ - tracked.prevZ
          : tracked.currZ - tracked.interpStartZ;
        if (dx !== 0 || dz !== 0) {
          tracked.targetYaw = Math.atan2(dx, dz);
        }
      } else {
        tracked.targetYaw = osrsFacingToYaw(tracked.state.facing);
      }
      tracked.currentYaw = lerpAngle(tracked.currentYaw, tracked.targetYaw, 1 - Math.exp(-14 * clampedDt));

      let slot = this.visibleSlotPool[visCount];
      if (!slot) {
        slot = { tracked, distSq };
        this.visibleSlotPool[visCount] = slot;
      } else {
        slot.tracked = tracked;
        slot.distSq = distSq;
      }
      this.visibleListBuf[visCount] = slot;
      visCount++;
    }

    this.visibleListBuf.length = visCount;
    this.visibleListBuf.sort(compareVisibleNpcs);
    this.visibleCount = visCount;

    let shadowCastersUsed = 0;

    for (let i = 0; i < visCount; i++) {
      const entry = this.visibleListBuf[i];
      const tracked = entry.tracked;
      const wantRigged = i < MAX_RIGGED_NPCS;
      const isDuck = isSwimmingDuckNpc(tracked.archetype.typeId, tracked.resolvedModelId);
      const noShadow = isTranslucentNpc(tracked.archetype.typeId, tracked.resolvedModelId) || isDuck;
      const wantCastShadow =
        this.shadowsEnabled &&
        !noShadow &&
        entry.distSq <= NPC_SHADOW_DIST_SQ &&
        shadowCastersUsed < MAX_SHADOW_CASTING_NPCS;
      if (wantCastShadow) {
        shadowCastersUsed++;
      }

      // Mount or swap model (e.g. sheep_woolly <-> sheep_sheared OR LOD switch OR fallback -> loaded GLB)
      const isProceduralReaper = isDeathReaperNpc(tracked.archetype.typeId, tracked.resolvedModelId);
      const latestAsset = isProceduralReaper ? null : this.assets.getNpcModelSync(tracked.resolvedModelId);
      const canUpgradeRig = !isProceduralReaper && wantRigged && !tracked.isRigged && latestAsset?.source !== null;
      const canUpgradeFallback = !isProceduralReaper && tracked.mountedIsFallback && latestAsset !== null && !latestAsset.isFallback;
      const shouldDemoteRig = !isProceduralReaper && !wantRigged && tracked.isRigged;
      if (
        !tracked.container ||
        tracked.mountedModelId !== tracked.resolvedModelId ||
        canUpgradeRig ||
        canUpgradeFallback ||
        shouldDemoteRig
      ) {
        this.mountNpcVisual(tracked, wantRigged, wantCastShadow);
      }

      if (tracked.shadowCasting !== wantCastShadow) {
        this.applyNpcShadowFlags(tracked, wantCastShadow, this.shadowsEnabled);
      }

      tracked.visible = true;
      if (tracked.container) {
        tracked.container.visible = true;
        tracked.container.position.set(tracked.worldX, tracked.worldY, tracked.worldZ);
        if (tracked.modelRoot) {
          tracked.modelRoot.rotation.y = tracked.currentYaw;
        }
      }

      if (tracked.fader) {
        const clip = mapServerAnimToNpcClip(tracked.state.animId, tracked.isMoving, tracked.state.dead);
        this.playNpcClip(tracked, clip);
        tracked.fader.update(clampedDt);
      }
      this.applyNpcProceduralLife(tracked, clampedDt, this.animElapsedSec);
    }
  }

  public getTrackedNpcs(): IterableIterator<TrackedNpcVisual> {
    return this.npcs.values();
  }

  public getNpc(id: number): TrackedNpcVisual | undefined {
    return this.npcs.get(id);
  }

  public getVisibleCount(): number {
    return this.visibleCount;
  }

  public dispose(): void {
    this.disposed = true;
    this.unsubAssets?.();
    for (const tracked of this.npcs.values()) {
      this.destroyNpcVisual(tracked);
    }
    this.npcs.clear();
    for (const mats of this.variantMatCache.values()) {
      for (let i = 0; i < mats.length; i++) mats[i].destroy();
    }
    this.variantMatCache.clear();
    for (const mat of this.staticVariantMatCache.values()) {
      mat.destroy();
    }
    this.staticVariantMatCache.clear();
    if (this.deathReaperRes) {
      this.deathReaperRes.bodyGeo.destroy(true);
      this.deathReaperRes.glowGeo.destroy(true);
      this.deathReaperRes.bodyMat.destroy();
      this.deathReaperRes.glowMat.destroy();
      this.deathReaperRes = null;
    }
    if (this.duckRippleRes) {
      this.duckRippleRes.geometry.destroy(true);
      this.duckRippleRes.material.destroy();
      this.duckRippleRes = null;
    }
    this.visibleListBuf.length = 0;
    this.visibleSlotPool.length = 0;
  }
}
