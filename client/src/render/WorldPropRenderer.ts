// PixiJS 3D (@pixi/3d) HDOS World Prop Renderer, Single Sliding-Window Multi-Geometry BatchedMesh3D Pool,
// Zero-CPU GPU ParticleSystem3D Fire/Ember Plumes & Warm Dynamic Firelight Registrar!
// Renders all 13,215+ WorldObjectDefs across 1024x1024x3 using all 139 sculpted Blender HDOS .glbs:
// - 1 single multi-geometry BatchedMesh3D pool (replaces 2,200+ per-sector/model batches -> ZERO draw-call accumulation!)
// - Strict distance + 2D frustum window (54m vis, 26m micro/ripple, 20m iconic-only shadow whitelist)
// - Partial matrices.update(0, activePartCount) uploads & WebGL2/WebGPU adaptive culling (setIsWebGpu)
// - 1 shared GPU ParticleSystem3D for rising campfire/fireplace/furnace/torch/volcano embers (1 draw call!)
// - Dynamic tree<->stump, rock<->empty, trapdoor swaps, Windmill Sails, Fishing ripples & 5 tall camera occluders!

import { Ticker } from 'pixi.js';
import {
  BatchedMesh3D,
  Box,
  Container3D,
  Geometry3D,
  Material3D,
  Matrix4,
  Mesh3D,
  Quaternion,
  Ray,
  RenderPassBit,
  Vector3,
} from '@pixi/3d';
import type { BaseMaterial3D, PointData3D } from '@pixi/3d';
import { ConeShape, ParticleSystem3D } from '@pixi/3d/extras';
import {
  ObjectDeltaEvent,
  ObjectDeltaState,
  Plane,
  TileUnderlay,
  WorldMapData,
  WorldObjectDef,
  getTileHeight,
  getTileIndex,
  getZoneAt,
} from '../../../shared/index.js';
import { AssetLoader, ExtractedMeshPart, WorldModelAsset } from './AssetLoader.js';
import { DynamicLightPool } from './SkyAndWater.js';
import {
  RawMeshBuffers,
  buffersToGeometry3D,
  createUnlitMaterial,
  extractRawBuffers,
  getBlobShadowResources,
  getSoftParticleTexture,
  hexToLinearTuple,
} from './materials.js';

const PROP_VIS_RADIUS = 86; // Full high-detail GLB trees, fences, lamps, flora & scenery out to 86m (clean handoff to DH at 82m!)
const PROP_VIS_RADIUS_SQ = PROP_VIS_RADIUS * PROP_VIS_RADIUS;
const PROP_MICRO_VIS_RADIUS = 46; // Rich outdoor micro-props (crates, barrels, benches, carts, signposts) visible out to 46m!
const PROP_MICRO_VIS_RADIUS_SQ = PROP_MICRO_VIS_RADIUS * PROP_MICRO_VIS_RADIUS;
const PROP_OPEN_INTERIOR_RADIUS_SQ = 30 * 30; // Open-veranda interiors stay richly furnished up to 30m!
const PROP_SIGHTLINE_OCCLUDE_RADIUS_SQ = 16 * 16; // Outdoor sightline-occluded single-story cottages only reveal interiors within 16m!
const PROP_SHADOW_RADIUS = 22; // Crisp 22m iconic-only foreground prop shadow ring (zero wasted shadow passes 30..86m away!)
const PROP_SHADOW_RADIUS_SQ = PROP_SHADOW_RADIUS * PROP_SHADOW_RADIUS;
const PROP_RIPPLE_VIS_RADIUS_SQ = 36 * 36;
const PROP_FRUSTUM_LARGE_PAD = 10; // Generous +10m side/back pad for large trees & shadow-casting landmarks
const PROP_FRUSTUM_SMALL_PAD = 4.5; // Tight +4.5m side pad for non-shadow small props (cuts off-edge unique DC!)
const PROP_FRUSTUM_SMALL_BACK_PAD = 2.5; // Non-shadow clutter never casts shadows from behind camera
const PROP_CELL_HALF_DIAG = 11.32; // sqrt(8^2 + 8^2) for 16x16 prop cells
const PROP_FOCUS_KEEP_RADIUS_SQ = 6 * 6; // Immediate player-adjacent safety ring
const PROP_CELL_FOCUS_KEEP_SQ = (6 + PROP_CELL_HALF_DIAG) * (6 + PROP_CELL_HALF_DIAG);
const WINDOW_REBUILD_MOVE_DIST = 6; // Refresh frustum window whenever player moves >= 6m
const WINDOW_REBUILD_MOVE_SQ = WINDOW_REBUILD_MOVE_DIST * WINDOW_REBUILD_MOVE_DIST;
const WINDOW_REBUILD_YAW_RAD = 0.22; // Refresh WebGL2 frustum window whenever camera yaw rotates >= 0.22 rad
const WINDOW_TELEPORT_CLEAR_SQ = 48 * 48;
const PROP_REBUILD_BUDGET_MS = 3.0; // Strict <= 3.0ms/frame budget for hitch-free 86m prop streaming!
const MAX_MODEL_REGISTRATIONS_PER_FRAME = 3; // Pace brand-new GLB registrations cleanly
const GLB_REFRESH_COALESCE_MS = 90; // Coalesce async GLB asset completions into smooth budgeted passes
// Global worst-case coalesced prop sub-parts within 86m across dense cities & forests: 8,192
const PROP_POOL_SIZE = 8192;

export interface CameraFrustum2DLike {
  camX: number;
  camZ: number;
  fwdX: number;
  fwdZ: number;
  cosHalfFov: number;
  backPad: number;
}

function isSphereInFrustum2D(
  f: CameraFrustum2DLike,
  cx: number,
  cz: number,
  sidePad: number,
  backPad: number
): boolean {
  if (f.fwdX * f.fwdX + f.fwdZ * f.fwdZ < 1e-4) return true;
  const dx = cx - f.camX;
  const dz = cz - f.camZ;
  if (dx * dx + dz * dz <= backPad * backPad) return true;
  const dot = dx * f.fwdX + dz * f.fwdZ;
  if (f.cosHalfFov >= 0 && dot < -backPad) return false;
  const sinHalfFov = Math.sqrt(Math.max(0, 1 - f.cosHalfFov * f.cosHalfFov));
  const perp = Math.abs(dx * f.fwdZ - dz * f.fwdX);
  return perp * f.cosHalfFov - dot * sinHalfFov <= sidePad;
}

function wrapAngleDiff(diff: number): number {
  let d = diff % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const EMBER_RADIUS_SQ = 36 * 36;
const MAX_ACTIVE_EMBER_EMITTERS = 18;

export interface PropSlot {
  obj: WorldObjectDef;
  baseModelId: string;
  activeModelId: string;
  batchKey: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  scaleXZ: number;
  scaleY: number;
  tintR: number;
  tintG: number;
  tintB: number;
  tintA: number;
  depleted: boolean;
  open: boolean;
  visible: boolean;
  occludedByCamera: boolean;
  isAnimatedIndividual: boolean;
  individualNode?: Container3D;
  extraRippleNode?: Container3D;
  batchIndex: number;
  poolStart: number;
  poolParts: number;
}

export interface DynamicFireVisual {
  id: number;
  plane: Plane;
  x: number;
  z: number;
  mesh: Container3D;
  baseY: number;
  phase: number;
  visible: boolean;
}

interface FireEmberSource {
  x: number;
  y: number;
  z: number;
  plane: Plane;
  rate: number;
  color: number;
  accum: number;
}

interface RebuildCellEntry {
  key: number;
  distSq: number;
}

function compareRebuildCells(a: RebuildCellEntry, b: RebuildCellEntry): number {
  return a.distSq - b.distSq;
}

interface RippleNodeEntry {
  node: Container3D;
  plane: Plane;
  x: number;
  z: number;
  basePhase: number;
  attached: boolean;
}

interface StaticPartMeta {
  hasOrganicTint: boolean;
  useVertexColors: boolean;
  rLin: number;
  gLin: number;
  bLin: number;
  isMetal: number;
  isGloss: number;
  doubleSided: number;
}

interface StagedStaticPropPart {
  geometry: Geometry3D;
  meta: StaticPartMeta;
  matOffset: number;
  tintR: number;
  tintG: number;
  tintB: number;
  tintA: number;
  castShadow: boolean;
}

const _staticPartMetaCache = new WeakMap<BaseMaterial3D, StaticPartMeta | null>();
const _staticRawBufCache = new WeakMap<Geometry3D, RawMeshBuffers>();
const _linTmpProp: [number, number, number] = [1, 1, 1];

function classifyStaticMergePart(mat: BaseMaterial3D): StaticPartMeta | null {
  const cached = _staticPartMetaCache.get(mat);
  if (cached !== undefined) return cached;
  if (!(mat instanceof Material3D)) {
    _staticPartMetaCache.set(mat, null);
    return null;
  }
  const matLabel = (mat.label || '').toLowerCase();
  if (matLabel.includes('emit_') || Boolean(mat.emissive)) {
    _staticPartMetaCache.set(mat, null);
    return null;
  }
  const isOpaque = (!mat.alphaMode || mat.alphaMode === 'opaque') && (mat.alpha ?? 1) >= 0.99;
  if (!isOpaque) {
    _staticPartMetaCache.set(mat, null);
    return null;
  }
  const texSlots = mat.textures as unknown as Record<string, { width?: number; height?: number; label?: string } | undefined> | undefined;
  if (texSlots) {
    const tKeys = ['baseColor', 'normal', 'metallicRoughness', 'occlusion', 'emissive'] as const;
    for (let i = 0; i < tKeys.length; i++) {
      const tex = texSlots[tKeys[i]];
      if (!tex || tex.label === 'WHITE' || tex.label === 'NORMAL' || tex.label === 'BLACK') continue;
      if ((tex.width ?? 0) > 1 || (tex.height ?? 0) > 1) {
        _staticPartMetaCache.set(mat, null);
        return null;
      }
    }
  }
  let hasOrganicTint = false;
  const bits = mat.extraBits ?? [];
  for (let i = 0; i < bits.length; i++) {
    const bName = bits[i]?.name ?? '';
    if (bName === 'osrsPropInstanceTint') {
      hasOrganicTint = true;
    } else {
      // Keep sway/banner/flame animated ShaderBit parts inside BatchedMesh3D so GPU vertex animation stays alive!
      _staticPartMetaCache.set(mat, null);
      return null;
    }
  }
  hexToLinearTuple(mat.baseColor, _linTmpProp);
  const isMetal = (mat.metallic ?? 0) >= 0.35 ? 1 : 0;
  const isGloss = !isMetal && (mat.roughness ?? 0.9) < 0.45 ? 1 : 0;
  const res: StaticPartMeta = {
    hasOrganicTint,
    useVertexColors: Boolean(mat.vertexColors),
    rLin: _linTmpProp[0],
    gLin: _linTmpProp[1],
    bLin: _linTmpProp[2],
    isMetal,
    isGloss,
    doubleSided: mat.doubleSided ? 1 : 0,
  };
  _staticPartMetaCache.set(mat, res);
  return res;
}

function getCachedPropRawBuffers(geo: Geometry3D): RawMeshBuffers {
  let raw = _staticRawBufCache.get(geo);
  if (!raw) {
    raw = extractRawBuffers(geo);
    _staticRawBufCache.set(geo, raw);
  }
  return raw;
}

const _pos = new Vector3();
const _quat = new Quaternion();
const _quatTiltX = new Quaternion();
const _quatTiltZ = new Quaternion();
const _scale = new Vector3();
const _propMat = new Matrix4();
const _slotMat = new Matrix4();
const _partPos = new Vector3();
const _partQuat = new Quaternion();
const _partScale = new Vector3();
const _upAxis: PointData3D = { x: 0, y: 1, z: 0 };
const _xAxis: PointData3D = { x: 1, y: 0, z: 0 };
const _zAxis: PointData3D = { x: 0, y: 0, z: 1 };

function propHash(x: number, z: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function isOrganicVariationModel(modelId: string): boolean {
  return (
    modelId.startsWith('tree_') ||
    modelId === 'dramen_tree' ||
    modelId === 'spirit_tree' ||
    modelId === 'snow_pine' ||
    modelId === 'bush' ||
    modelId === 'bush_berry' ||
    modelId === 'fern_clump' ||
    modelId === 'jungle_fern_giant' ||
    modelId === 'wildflower_patch' ||
    modelId === 'mossy_boulder_fern' ||
    modelId === 'river_cattails' ||
    modelId === 'reeds' ||
    modelId === 'flowers' ||
    modelId === 'fallen_log' ||
    modelId === 'rock_boulder' ||
    modelId === 'cliff_rock_outcrop' ||
    modelId === 'dungeon_rubble'
  );
}

function computeOrganicTint(
  worldMap: WorldMapData,
  modelId: string,
  tx: number,
  tz: number
): [number, number, number, number] {
  const h1 = propHash(tx, tz, 613);
  const h2 = propHash(tx, tz, 739);
  const size = worldMap.size;
  const cx = Math.max(0, Math.min(size - 1, Math.floor(tx)));
  const cz = Math.max(0, Math.min(size - 1, Math.floor(tz)));
  const uId = worldMap.underlays[cz * size + cx];
  const zoneId = getZoneAt(cx, cz).id;

  // Biome-accurate boulders, cliff outcrops, ruins & rubble (#688/#690/#711):
  // - Wilderness / Volcanic ash / Black Knights' Fortress: desaturated (`tintA = 0`) scorched basalt charcoal
  //   so HDOS_Foliage moss caps turn into neutral volcanic ash instead of olive-green patches!
  // - Desert / Sandstone / Duel Arena: desaturated (`tintA = 0`) warm sunlit desert sandstone (zero green moss dots!)
  // - Snow / Ice peaks: desaturated (`tintA = 0`) frosty alpine slate
  // - Temperate/forest: full-hue natural granite/limestone value shift (`tintA = 1`)
  if (
    modelId === 'rock_boulder' ||
    modelId === 'cliff_rock_outcrop' ||
    modelId === 'dungeon_rubble' ||
    modelId === 'stone_ruin_arch' ||
    modelId === 'fallen_log'
  ) {
    if (
      modelId !== 'fallen_log' &&
      (uId === TileUnderlay.WILDERNESS_ASH ||
        uId === TileUnderlay.VOLCANO_ROCK ||
        zoneId === 'wilderness' ||
        zoneId === 'black_knights_fortress' ||
        (tz < 460 &&
          zoneId !== 'burthorpe' &&
          uId !== TileUnderlay.SNOW &&
          uId !== TileUnderlay.ICE_GROUND) ||
        (tz < 494 &&
          tx >= 180 &&
          tx <= 780 &&
          uId !== TileUnderlay.SNOW &&
          uId !== TileUnderlay.ICE_GROUND))
    ) {
      if (uId === TileUnderlay.CANYON_SANDSTONE) {
        const s = 0.94 + h1 * 0.14;
        return [s, s * 0.94, s * 0.84, 0.0];
      }
      // Fully desaturated scorched basalt charcoal (tintA = 0 eliminates 100% of green/olive moss caps!)
      return [0.26 + h1 * 0.08, 0.23 + h2 * 0.06, 0.25 + h1 * 0.07, 0.0];
    }
    if (modelId !== 'fallen_log' && (uId === TileUnderlay.SAND_DESERT || uId === TileUnderlay.CANYON_SANDSTONE)) {
      return [1.08 + h1 * 0.1, 0.9 + h2 * 0.08, 0.62 + h1 * 0.07, 0.0];
    }
    if (
      modelId !== 'fallen_log' &&
      (uId === TileUnderlay.SNOW || uId === TileUnderlay.ICE_GROUND || zoneId === 'frozen_waste')
    ) {
      return [0.76 + h1 * 0.1, 0.8 + h2 * 0.1, 0.88 + h1 * 0.1, 0.0];
    }
    if (modelId === 'stone_ruin_arch') {
      return [1, 1, 1, 1];
    }
    const v = 0.84 + h1 * 0.28;
    const warm = (h2 - 0.5) * 0.1;
    return [v + warm, v, v - warm * 0.6, 1.0];
  }

  // Mossy boulders & fern clusters: natural neutral-moss value shift (toadstools stay pure via !polished!)
  if (modelId === 'mossy_boulder_fern') {
    const v = 0.88 + h1 * 0.22;
    return [v * (0.96 + h2 * 0.08), v * (1.0 + h2 * 0.08), v * (0.94 + h1 * 0.08), 1.0];
  }

  // Multi-colored wildflower meadows: crisp sunlit brightness/warmth without washing out petals
  if (modelId === 'wildflower_patch' || modelId === 'flowers') {
    return [0.92 + h1 * 0.16, 0.92 + h2 * 0.15, 0.91 + h1 * 0.15, 1.0];
  }

  // Distinct golden-chartreuse sunlit birch leaves
  if (modelId === 'tree_birch') {
    return [1.06 + h1 * 0.14, 1.08 + h2 * 0.1, 0.78 + h1 * 0.12, 1.0];
  }

  // Frosty blue-spruce in snow / northern mountains
  if (
    uId === TileUnderlay.SNOW ||
    uId === TileUnderlay.ICE_GROUND ||
    modelId === 'snow_pine' ||
    zoneId.includes('ice') ||
    zoneId.includes('frozen')
  ) {
    return [0.8 + h1 * 0.14, 0.98 + h2 * 0.12, 1.1 + h1 * 0.12, 1.0];
  }

  // Rich emerald-teal jade in Lumbridge Swamp
  if (uId === TileUnderlay.SWAMP_MUD || uId === TileUnderlay.SWAMP_MOSS || zoneId === 'lumbridge_swamp') {
    return [0.72 + h1 * 0.16, 0.96 + h2 * 0.14, 0.8 + h1 * 0.14, 1.0];
  }

  // Vibrant tropical lime-emerald in Karamja & Crandor
  if (uId === TileUnderlay.JUNGLE_GRASS || uId === TileUnderlay.JUNGLE_FLOOR || zoneId === 'karamja') {
    return [0.92 + h1 * 0.18, 1.1 + h2 * 0.14, 0.72 + h1 * 0.12, 1.0];
  }

  // Brooding desaturated olive-ash in Morytania / Draynor Manor / Wilderness
  if (
    uId === TileUnderlay.MORYTANIA_TURF ||
    uId === TileUnderlay.WILDERNESS_ASH ||
    zoneId === 'wilderness' ||
    zoneId === 'draynor_manor' ||
    zoneId === 'paterdomus'
  ) {
    return [0.84 + h1 * 0.16, 0.84 + h2 * 0.14, 0.76 + h1 * 0.12, 1.0];
  }

  // Temperate Misthalin / Asgarnia forests: rich palette mixing spring-green, deep emerald, olive-gold
  // & occasional warm russet-amber autumn touches in Varrock/Draynor/Barbarian woods!
  if (
    (zoneId === 'varrock' || zoneId === 'draynor_village' || zoneId === 'barbarian_village' || zoneId === 'falador') &&
    h1 > 0.86 &&
    (modelId.startsWith('tree_regular') || modelId.startsWith('tree_oak'))
  ) {
    return [1.22 + (h2 - 0.5) * 0.12, 0.92 + (h2 - 0.5) * 0.12, 0.58 + h2 * 0.1, 1.0];
  }

  const palettes: readonly [number, number, number][] = [
    [1.06, 1.12, 0.84], // sunlit spring green
    [0.84, 0.98, 0.80], // deep woodland emerald
    [1.14, 1.05, 0.74], // warm olive-gold
    [0.90, 1.08, 0.86], // lush jade canopy
    [0.96, 1.02, 0.82], // natural meadow green
  ];
  const base = palettes[Math.floor(h1 * palettes.length) % palettes.length];
  const jit = 0.94 + h2 * 0.14;
  return [base[0] * jit, base[1] * jit, base[2] * jit, 1.0];
}

/**
 * Regional architectural stone tinting for fixed-orientation masonry props (castle_gatehouse_arch, stone_ruin_arch)
 * without introducing organic rotation/scale jitter! (#711)
 */
function computeArchitecturePropTint(
  worldMap: WorldMapData,
  modelId: string,
  tx: number,
  tz: number
): [number, number, number, number] {
  if (modelId === 'castle_gatehouse_arch') {
    const size = worldMap.size;
    const cx = Math.max(0, Math.min(size - 1, Math.floor(tx)));
    const cz = Math.max(0, Math.min(size - 1, Math.floor(tz)));
    const zoneId = getZoneAt(cx, cz).id;
    if (zoneId === 'falador') {
      // Warm Falador ivory limestone matching stone_white_falador city walls
      return [0.96, 0.9, 0.78, 0.0];
    }
    if (zoneId === 'paterdomus') {
      // Brooding dark gothic stone matching Slayer Tower / Morytania walls
      return [0.36, 0.37, 0.41, 0.0];
    }
    // Weathered castle stone grey (~#8F9296) harmonizing seamlessly with Lumbridge/Varrock/GE/Taverley stone_castle towers!
    return [0.54, 0.55, 0.57, 0.0];
  }
  if (modelId === 'stone_ruin_arch') {
    return computeOrganicTint(worldMap, modelId, tx, tz);
  }
  return [1, 1, 1, 1];
}
const _occRay = new Ray();
const _occOrigin = new Vector3();
const _occDir = new Vector3();
const _occBox = new Box();
const _emberPos = { x: 0, y: 0, z: 0 };

const TALL_OCCLUDER_MODELS = new Set<string>([
  'lumbridge_gatehouse_tower',
  'goblin_hut',
  'wizards_tower_spire',
  'gnome_grand_tree',
  'agility_pyramid',
  'tree_palm',
  'cave_column_tall',
  'essence_spire_giant',
]);

// Wave 13D Shadow Caster Whitelist: ONLY major outdoor silhouette landmarks & trees cast shadows within 20m!
// Small/multi-subpart/indoor props (well, cart, pillar, gate, banner, sign, tables, chairs, crates, barrels,
// beds, candles, torches, lamps, rocks, bushes, fences, ladders, anvils, chests, counters, shelves, rugs) stay OPAQUE-only!
const SHADOW_CASTER_MODELS = new Set<string>([
  'dramen_tree',
  'spirit_tree',
  'gnome_grand_tree',
  'dead_morytania_tree',
  'snow_pine',
  'tree_magic',
  'magic_tree',
  'tree_maple',
  'dead_tree',
  'market_stall_bakery',
  'market_stall_silk',
  'market_stall_tea',
  'bazaar_tent_striped',
  'ge_pavilion_canopy',
  'ge_grand_booth_ring',
  'statue_knight',
  'jackal_statue',
  'desert_obelisk',
  'runecraft_obelisk',
  'crystal_spire_prif',
  'alkharid_dome_spire',
  'wizards_tower_spire',
  'essence_spire_giant',
  'agility_pyramid',
  'alkharid_archway',
  'castle_gatehouse_arch',
  'ge_arch_gate',
  'lumbridge_gatehouse_tower',
  'church_belltower',
  'goblin_hut',
  'windmill_sails',
  'sailing_ship',
  'ship_wooden',
  'castle_fountain',
  'varrock_fountain',
  'falador_knight_fountain',
  'draynor_manor_fountain',
]);

function isShadowCasterProp(modelId: string): boolean {
  return (modelId.startsWith('tree_') && modelId !== 'tree_stump') || SHADOW_CASTER_MODELS.has(modelId);
}

/** Facade/rooftop-mounted landmarks that remain visible even when tagged with a closed buildingId. */
function isBuildingExteriorMount(modelId: string): boolean {
  return (
    modelId === 'banner_lumbridge' ||
    modelId === 'banner_varrock' ||
    modelId === 'banner_falador' ||
    modelId === 'banner_alkharid' ||
    modelId === 'castle_tower_flag' ||
    modelId === 'windmill_sails' ||
    modelId === 'church_belltower' ||
    modelId === 'alkharid_archway' ||
    modelId === 'castle_fountain' ||
    modelId === 'stained_window' ||
    modelId === 'hint_arrow' ||
    TALL_OCCLUDER_MODELS.has(modelId)
  );
}

function isExteriorVisibleProp(modelId: string): boolean {
  return (
    isShadowCasterProp(modelId) ||
    isBuildingExteriorMount(modelId) ||
    modelId.startsWith('banner_') ||
    modelId.startsWith('fence_') ||
    modelId === 'fern_clump' ||
    modelId === 'jungle_fern_giant' ||
    modelId === 'flowers' ||
    modelId === 'wildflower_patch' ||
    modelId === 'flowerbed_ring' ||
    modelId === 'reeds' ||
    modelId === 'river_cattails' ||
    modelId === 'bush' ||
    modelId === 'bush_berry' ||
    modelId === 'hedge' ||
    modelId === 'wheat' ||
    modelId === 'lily_pad' ||
    modelId === 'mushroom' ||
    modelId === 'mossy_boulder_fern' ||
    modelId === 'stone_wall_low' ||
    modelId === 'wooden_cart' ||
    modelId === 'lamp_post' ||
    modelId === 'signpost'
  );
}

function isDeathsDomainPortal(obj: WorldObjectDef): boolean {
  return (
    obj.modelId === 'deaths_domain_portal' ||
    obj.questTag === 'deaths_domain_portal' ||
    obj.resourceType === 'deaths_domain_portal' ||
    /death'?s\s*domain/i.test(obj.name)
  );
}

function buildDeathsDomainPortalVeilGeometry(): Geometry3D {
  // Single merged dark abyssal obsidian-violet portal rift + eerie glowing pale-cyan rim & hollow ground threshold ring (1 DC!)
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  const coreRgb: [number, number, number] = [0.02, 0.02, 0.06];
  const midRgb: [number, number, number] = [0.06, 0.16, 0.24];
  const rimRgb: [number, number, number] = [0.24, 0.88, 0.96];
  hexToLinearTuple('#070712', coreRgb);
  hexToLinearTuple('#102A3C', midRgb);
  hexToLinearTuple('#48E6FA', rimRgb);

  // Arched portal rift nestled snugly inside stone_ruin_arch (radiusX = 0.64m, radiusY = 1.06m, centerY = 1.16m)
  const segs = 20;
  const cx = 0;
  const cy = 1.16;
  const rx = 0.64;
  const ry = 1.06;

  // Deep dark underworld center vertex
  pos.push(cx, cy, 0);
  norm.push(0, 0, 1);
  uv.push(0.5, 0.5);
  col.push(coreRgb[0], coreRgb[1], coreRgb[2], 0.95);
  const centerIdx = vBase++;

  // Mid swirling dark indigo-teal ring
  const midStart = vBase;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    pos.push(cx + ca * rx * 0.68, cy + sa * ry * 0.68, Math.sin(a * 3) * 0.035);
    norm.push(0, 0, 1);
    uv.push(0.5 + ca * 0.34, 0.5 + sa * 0.34);
    col.push(midRgb[0], midRgb[1], midRgb[2], 0.88);
    vBase++;
  }

  // Crisp glowing spectral cyan edge
  const outStart = vBase;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    pos.push(cx + ca * rx, cy + sa * ry, 0);
    norm.push(0, 0, 1);
    uv.push(0.5 + ca * 0.5, 0.5 + sa * 0.5);
    col.push(rimRgb[0], rimRgb[1], rimRgb[2], 0.52);
    vBase++;
  }

  for (let i = 0; i < segs; i++) {
    idx.push(centerIdx, midStart + i, midStart + i + 1);
    idx.push(midStart + i, outStart + i, outStart + i + 1);
    idx.push(midStart + i, outStart + i + 1, midStart + i + 1);
  }

  // Sleek hollow dark-cyan spectral threshold ring on ground (zero opaque solid disc!)
  const ringSegs = 20;
  for (let i = 0; i < ringSegs; i++) {
    const a0 = (i / ringSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const b0 = vBase;
    pos.push(
      c0 * 0.66, 0.055, s0 * 0.56,
      c1 * 0.66, 0.055, s1 * 0.56,
      c1 * 0.84, 0.055, s1 * 0.72,
      c0 * 0.84, 0.055, s0 * 0.72
    );
    for (let k = 0; k < 4; k++) {
      norm.push(0, 1, 0);
      uv.push(0.5, 0.5);
    }
    col.push(
      rimRgb[0], rimRgb[1], rimRgb[2], 0.58,
      rimRgb[0], rimRgb[1], rimRgb[2], 0.58,
      midRgb[0], midRgb[1], midRgb[2], 0.06,
      midRgb[0], midRgb[1], midRgb[2], 0.06
    );
    idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
    vBase += 4;
  }

  return buffersToGeometry3D(
    {
      positions: new Float32Array(pos),
      normals: new Float32Array(norm),
      uvs: new Float32Array(uv),
      colors: new Float32Array(col),
      indices: new Uint16Array(idx),
    },
    { quantizeNormals: false }
  );
}

function resolveVisualModelId(obj: WorldObjectDef, worldMap: WorldMapData): string {
  if (isDeathsDomainPortal(obj) && obj.modelId === 'deaths_domain_portal') return 'stone_ruin_arch';
  if (obj.category === 'flour_bin') return 'flour_bin';
  if (obj.category === 'hopper') return 'grain_hopper';
  if (obj.category === 'coffin') return 'coffin';
  if (obj.category === 'sarcophagus') return obj.modelId || 'barrows_sarcophagus';
  if (obj.category === 'barrows_chest') return obj.modelId || 'stronghold_chest';
  if (obj.category === 'mole_hill') return obj.modelId || 'mole_hill';
  if (obj.category === 'fairy_ring') return obj.modelId || 'fairy_mushroom_ring';
  if (obj.category === 'tzhaar_vent') return obj.modelId || 'tzhaar_lava_vent';
  if (obj.category === 'godsword_altar') return obj.modelId || 'godwars_altar';
  if (obj.category === 'slayer_pillar') return obj.modelId || 'slayer_chain_pillar';

  if (obj.modelId === 'tree_snow_pine') return 'snow_pine';

  // Deterministic biome-aware organic botanical diversity: automatically vary hand-placed
  // town/roadside trees, bushes & woodland boulders across sculpted Wave 7 variants
  // without touching gameplay stats, chopping, or resourceType! (#579)
  const size = worldMap.size;
  const tx = Math.max(0, Math.min(size - 1, Math.floor(obj.x)));
  const tz = Math.max(0, Math.min(size - 1, Math.floor(obj.z)));
  const uId = worldMap.underlays[tz * size + tx];
  const isTemperateGrass =
    obj.plane === 0 &&
    (uId === TileUnderlay.GRASS_LUMBRIDGE ||
      uId === TileUnderlay.GRASS_MEADOW ||
      uId === TileUnderlay.GRASS_FOREST ||
      uId === TileUnderlay.ELVEN_GRASS);
  const isLushGround =
    isTemperateGrass ||
    (obj.plane === 0 &&
      (uId === TileUnderlay.DARK_GRASS ||
        uId === TileUnderlay.SWAMP_MOSS ||
        uId === TileUnderlay.JUNGLE_GRASS ||
        uId === TileUnderlay.JUNGLE_FLOOR));

  const h = propHash(obj.x, obj.z, 919);
  if (obj.modelId === 'tree_regular') {
    if (h < 0.38) return 'tree_regular_v2';
    if (h > 0.87 && isTemperateGrass) return 'tree_birch';
    return 'tree_regular';
  }
  if (obj.modelId === 'tree_oak') {
    return h < 0.45 ? 'tree_oak_gnarled' : 'tree_oak';
  }
  if (obj.modelId === 'bush') {
    return h < 0.46 && isLushGround ? 'bush_berry' : 'bush';
  }
  if (obj.modelId === 'rock_boulder' && obj.category === 'scenery' && isLushGround && obj.z >= 460 && h < 0.36) {
    return 'mossy_boulder_fern';
  }
  return obj.modelId;
}

function resolvePartPassBits(part: ExtractedMeshPart, castShadow: boolean): number {
  if (part.material.alphaMode === 'blend') {
    return RenderPassBit.TRANSPARENT;
  }
  return castShadow ? RenderPassBit.OPAQUE | RenderPassBit.SHADOW : RenderPassBit.OPAQUE;
}

function buildContainerFromAsset(
  asset: WorldModelAsset,
  label: string,
  castShadow: boolean,
  receiveShadow: boolean
): Container3D {
  const container = new Container3D({ label });
  populateContainerFromAsset(container, asset, castShadow, receiveShadow);
  return container;
}

function populateContainerFromAsset(
  container: Container3D,
  asset: WorldModelAsset,
  castShadow: boolean,
  receiveShadow: boolean
): void {
  const oldChildren = container.removeChildren();
  for (let i = 0; i < oldChildren.length; i++) {
    oldChildren[i].destroy({ children: true });
  }
  for (let i = 0; i < asset.parts.length; i++) {
    const part = asset.parts[i];
    part.localMatrix.decompose(_partPos, _partQuat, _partScale);
    const isBlended = part.material.alphaMode === 'blend';
    const mesh = new Mesh3D({
      label: `${asset.id}_p${i}`,
      geometry: part.geometry,
      material: part.material,
      position: _partPos,
      quaternion: _partQuat,
      scale: _partScale,
      castShadow: castShadow && !isBlended,
      receiveShadow,
    });
    container.addChild(mesh);
  }
}

export class WorldPropRenderer {
  public readonly group = new Container3D({ label: 'HDOS_WorldProps' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;
  private readonly lightPool: DynamicLightPool | null;
  private readonly getWaterSurfaceY: (wx: number, wz: number) => number;

  private readonly propById = new Map<number, PropSlot>();
  private readonly allProps: PropSlot[] = [];
  private readonly propsByCell = new Map<number, PropSlot[]>();
  private readonly walledBuildingIds = new Set<number>();
  private readonly occluderProps: PropSlot[] = [];
  private readonly dynamicFires = new Map<number, DynamicFireVisual>();
  private readonly animatedProps: PropSlot[] = [];
  private readonly rippleNodes: RippleNodeEntry[] = [];
  private readonly staticEmberSources: FireEmberSource[] = [];
  private readonly dynamicEmberAccum = new Map<number, number>();

  // Single sliding-window multi-geometry BatchedMesh3D for ALL nearby static world props!
  private readonly propBatch: BatchedMesh3D;
  private readonly slotGeo: (Geometry3D | null)[] = new Array(PROP_POOL_SIZE).fill(null);
  private readonly slotMat: (BaseMaterial3D | null)[] = new Array(PROP_POOL_SIZE).fill(null);
  private readonly slotPasses = new Uint16Array(PROP_POOL_SIZE);
  private readonly slotRecvShadow = new Uint8Array(PROP_POOL_SIZE);
  private readonly activeWindowSlots: PropSlot[] = [];
  private readonly activeModelIds = new Set<string>();
  private activePartCount = 0;
  private windowCenterX = -99999;
  private windowCenterZ = -99999;
  private windowFwdYaw = 0;
  private hasWindowFrustum = false;
  private windowDirty = true;
  private assetRefreshAtMs = 0;
  private rebuilding = false;
  private pendingWindowRefresh = false;
  private rebuildFocusX = 0;
  private rebuildFocusZ = 0;
  private rebuildUseFrustum = false;
  private readonly rebuildFrustum: CameraFrustum2DLike = {
    camX: 0,
    camZ: 0,
    fwdX: 0,
    fwdZ: -1,
    cosHalfFov: 0.5,
    backPad: 10,
  };
  private rebuildPrevActive = 0;
  private rebuildCursor = 0;
  private rebuildCellIdx = 0;
  private rebuildSlotIdx = 0;
  private readonly rebuildCellQueue: RebuildCellEntry[] = [];
  private readonly rebuildCellPool: RebuildCellEntry[] = [];
  // Paced GLB registration queue: admits strictly <= 2 newly-loaded GLB models/frame (<= 2.5ms) into propBatch/GeometryAtlas!
  private readonly registeredModelAssets = new Map<string, WorldModelAsset>();
  private readonly batchAdmittedModels = new Set<WorldModelAsset>();
  private readonly pendingModelRegistrations: Array<{ modelId: string; asset: WorldModelAsset }> = [];
  private readonly pendingModelIds = new Set<string>();

  // Classic-mode-only tree blob shadows (lazy-built ONLY when shadowsEnabled === false -> zero HDOS boot cost!)
  private treeShadowBatch: BatchedMesh3D | null = null;

  // Wave 16H Static World-Prop Active-Window Mega-Batch: merges 40+ static non-swaying scenery GLB models
  // (fences, stalls, benches, crates, fountains, statues, tombstones, boulders, altars, etc.) out to 86m
  // into <= 6 shader-bucketed Mesh3Ds (-85 to -110 DE/DEI draw calls across all 5 cities w/ ZERO visual loss!)
  private readonly staticMegaGroup = new Container3D({ label: 'HDOS_StaticProps_MegaBatch' });
  private readonly staticMegaMeshes: Array<{ mesh: Mesh3D; castShadow: boolean }> = [];
  private readonly staticMegaMaterials = new Map<number, Material3D>();
  private readonly stagingStaticItems: StagedStaticPropPart[] = [];
  private readonly stagingStaticMats: number[] = [];

  // 1 shared GPU ParticleSystem3D for rising fire/furnace/torch/volcano embers (1 draw call, zero CPU physics!)
  private readonly emberSystem: ParticleSystem3D;
  private readonly emberTicker = new Ticker();

  private activePlane: Plane = 0;
  private activeBuildingId = 0;
  private hideRoofs = false;
  private readonly openVerandaBuildingIds = new Set<number>();
  private readonly multiStoryWalledBuildingIds = new Set<number>();
  private hiddenRoofBuildingIds: ReadonlySet<number> = new Set<number>();
  private occludedBuildingIds: ReadonlySet<number> = new Set<number>();
  private focusBuildingIds: ReadonlySet<number> = new Set<number>();
  private lastHiddenRoofRev = -1;
  private readonly deathsDomainPortals: Array<{
    node: Container3D;
    veil: Mesh3D;
    mat: BaseMaterial3D;
    x: number;
    z: number;
    plane: Plane;
    attached: boolean;
    phase: number;
  }> = [];
  private deathsDomainPortalGeo: Geometry3D | null = null;
  private shadowsEnabled = true;
  private isWebGpu = false;
  private unsubAssets: (() => void) | null = null;

  constructor(
    worldMap: WorldMapData,
    assets: AssetLoader,
    lightPool?: DynamicLightPool,
    getWaterSurfaceY?: (wx: number, wz: number) => number
  ) {
    this.worldMap = worldMap;
    this.assets = assets;
    this.lightPool = lightPool ?? null;
    this.getWaterSurfaceY = getWaterSurfaceY ?? (() => -0.18);

    // Default cull: 'off' on WebGL2 (avoids per-slot CPU sphere tests on an already 88m-culled window);
    // upgraded to 'gpu' on WebGPU via setIsWebGpu(true)!
    this.propBatch = new BatchedMesh3D({
      label: 'HDOS_WorldProps_ActivePool',
      size: PROP_POOL_SIZE,
      cull: 'off',
      visible: false,
      instanceData: { tint: { value: [1, 1, 1, 1], type: 'vec4<f32>' } },
      parent: this.group,
    });
    for (let i = 0; i < PROP_POOL_SIZE; i++) {
      this.propBatch.setVisibleAt(i, false);
      this.slotRecvShadow[i] = 1; // BatchedMesh3D slots default to receiveShadow = true
    }

    this.group.addChild(this.staticMegaGroup);

    this.emberSystem = new ParticleSystem3D({
      label: 'HDOS_FireEmbers',
      texture: getSoftParticleTexture(),
      capacity: 320,
      emitRate: 0,
      autoUpdate: false,
      blendMode: 'add',
      shape: new ConeShape({ angle: 26, radius: 0.14 }),
      life: [0.55, 1.15],
      speed: [0.75, 1.45],
      size: [0.055, 0.115],
      sizeEnd: 0.014,
      alpha: [0.75, 0.95],
      alphaEnd: 0,
      color: 0xffb838,
      colorEnd: 0xff2c06,
      // Positive Y gravity vector acts as warm thermal updraft so embers float skyward!
      gravity: { x: 0, y: 0.55, z: 0 },
      drag: 0.8,
      parent: this.group,
    });

    const p0WallEdges = new Set<string>();
    for (let i = 0; i < worldMap.walls.length; i++) {
      const w = worldMap.walls[i];
      if (w.plane !== 0) continue;
      p0WallEdges.add(`${w.x},${w.z},${w.edge}`);
      if (w.edge === 'N') p0WallEdges.add(`${w.x},${w.z - 1},S`);
      else if (w.edge === 'S') p0WallEdges.add(`${w.x},${w.z + 1},N`);
      else if (w.edge === 'E') p0WallEdges.add(`${w.x + 1},${w.z},W`);
      else if (w.edge === 'W') p0WallEdges.add(`${w.x - 1},${w.z},E`);
    }
    const mapSize = worldMap.size;
    const bIdsGrid = worldMap.buildingIds;

    for (let i = 0; i < worldMap.buildings.length; i++) {
      const b = worldMap.buildings[i];
      if (b.roofStyle !== 'none') {
        this.walledBuildingIds.add(b.id);
        if (b.maxPlane >= 1) {
          this.multiStoryWalledBuildingIds.add(b.id);
        }
      } else {
        this.openVerandaBuildingIds.add(b.id);
      }
      // Detect open-veranda / open-archway buildings (e.g. Tutorial Bank b4, Magic Instructor b6,
      // Lumbridge Furnace b13, open smithies/stables) while keeping closed castles (battlement) culled outdoors!
      if (b.roofStyle !== 'none' && b.roofStyle !== 'battlement') {
        let openPerim = 0;
        const x0 = Math.max(0, b.minX);
        const x1 = Math.min(mapSize - 1, b.maxX);
        const z0 = Math.max(0, b.minZ);
        const z1 = Math.min(mapSize - 1, b.maxZ);
        for (let z = z0; z <= z1 && openPerim < 2; z++) {
          for (let x = x0; x <= x1 && openPerim < 2; x++) {
            if (bIdsGrid[getTileIndex(0, x, z)] !== b.id) continue;
            if ((z === 0 || bIdsGrid[getTileIndex(0, x, z - 1)] !== b.id) && !p0WallEdges.has(`${x},${z},N`)) {
              openPerim++;
            }
            if ((z === mapSize - 1 || bIdsGrid[getTileIndex(0, x, z + 1)] !== b.id) && !p0WallEdges.has(`${x},${z},S`)) {
              openPerim++;
            }
            if ((x === mapSize - 1 || bIdsGrid[getTileIndex(0, x + 1, z)] !== b.id) && !p0WallEdges.has(`${x},${z},E`)) {
              openPerim++;
            }
            if ((x === 0 || bIdsGrid[getTileIndex(0, x - 1, z)] !== b.id) && !p0WallEdges.has(`${x},${z},W`)) {
              openPerim++;
            }
          }
        }
        if (openPerim >= 2) {
          this.openVerandaBuildingIds.add(b.id);
        }
      }
    }

    this.buildProps();
    this.unsubAssets = this.assets.onWorldModelLoaded((modelId, asset) => {
      this.onModelAssetReady(modelId, asset);
    });
  }

  public setIsWebGpu(isWebGpu: boolean): void {
    this.isWebGpu = isWebGpu;
    const mode = isWebGpu ? 'gpu' : 'off';
    this.propBatch.cull = mode;
    if (this.treeShadowBatch) {
      this.treeShadowBatch.cull = mode;
    }
  }

  public getRequiredModelIds(): string[] {
    const ids = new Set<string>([
      'tree_stump',
      'rock_empty',
      'trapdoor_closed',
      'trapdoor_open',
      'campfire',
      'fishing_spot',
      'door_wood',
      'gate_wood',
      'gate_iron',
      'toll_gate',
      'hint_arrow',
      'barrows_sarcophagus',
      'dramen_tree',
      'kbd_lever',
      'fairy_mushroom_ring',
      'mole_hill',
      'tzhaar_lava_vent',
      'godwars_altar',
      'slayer_chain_pillar',
      'standing_brazier',
      'weapon_rack',
      'bone_pile',
      'dungeon_rubble',
      'stalagmite_cluster',
      'wooden_barricade',
      'bed_wood',
      'candelabra_stand',
      'dungeon_iron_cage',
      'royal_tapestry_banner',
      'tree_evergreen',
      'fern_clump',
      'fallen_log',
      'stone_ruin_arch',
      'cliff_rock_outcrop',
      'river_cattails',
      'tree_regular_v2',
      'tree_oak_gnarled',
      'tree_birch',
      'bush_berry',
      'wildflower_patch',
      'mossy_boulder_fern',
      'cave_column_tall',
      'sewer_drain_pipe',
      'crimson_velvet_drape',
      'stonehenge_trilithon',
      'tzhaar_obsidian_vein',
      'essence_spire_giant',
    ]);
    for (let i = 0; i < this.worldMap.objects.length; i++) {
      ids.add(resolveVisualModelId(this.worldMap.objects[i], this.worldMap));
    }
    return Array.from(ids);
  }

  public setShadowsEnabled(enabled: boolean): void {
    if (this.shadowsEnabled === enabled) return;
    this.shadowsEnabled = enabled;
    this.windowDirty = true;
    this.emberSystem.visible = enabled;
    for (let i = 0; i < this.staticMegaMeshes.length; i++) {
      const m = this.staticMegaMeshes[i];
      m.mesh.castShadow = enabled && m.castShadow;
      m.mesh.receiveShadow = enabled;
    }

    for (let i = 0; i < this.animatedProps.length; i++) {
      const slot = this.animatedProps[i];
      const node = slot.individualNode;
      if (!node) continue;
      const allowCast = enabled && isShadowCasterProp(slot.baseModelId);
      for (let c = 0; c < node.children.length; c++) {
        const child = node.children[c];
        if (child instanceof Mesh3D) {
          child.castShadow = allowCast && child.material.alphaMode !== 'blend';
          child.receiveShadow = enabled;
          child.invalidate();
        }
      }
    }
    for (const fire of this.dynamicFires.values()) {
      for (let c = 0; c < fire.mesh.children.length; c++) {
        const child = fire.mesh.children[c];
        if (child instanceof Mesh3D) {
          child.castShadow = false;
          child.receiveShadow = enabled;
          child.invalidate();
        }
      }
    }
    this.syncTreeShadowAttachment();
  }

  private syncTreeShadowAttachment(): void {
    if (this.shadowsEnabled) {
      if (this.treeShadowBatch) {
        if (this.treeShadowBatch.parent) this.treeShadowBatch.removeFromParent();
        this.treeShadowBatch.visible = false;
      }
      return;
    }
    if (!this.treeShadowBatch) {
      this.buildClassicTreeShadowBatch();
    }
    if (!this.treeShadowBatch) return;
    if (!this.treeShadowBatch.parent) this.group.addChild(this.treeShadowBatch);
    this.treeShadowBatch.visible = true;
  }

  private buildClassicTreeShadowBatch(): void {
    const shadowRes = getBlobShadowResources();
    const treeShadows: Matrix4[] = [];
    for (let i = 0; i < this.allProps.length; i++) {
      const slot = this.allProps[i];
      const baseModelId = slot.baseModelId;
      if ((baseModelId.startsWith('tree_') && baseModelId !== 'tree_stump') || baseModelId === 'dramen_tree') {
        const s =
          baseModelId === 'tree_yew'
            ? 3.2
            : baseModelId === 'tree_oak' || baseModelId === 'dramen_tree'
              ? 2.8
              : 2.3;
        _pos.set(slot.x, slot.y + 0.03, slot.z);
        _quat.identity();
        _scale.set(s, 1, s);
        treeShadows.push(new Matrix4().compose(_pos, _quat, _scale));
      }
    }
    if (treeShadows.length === 0) return;
    const sh = new BatchedMesh3D({
      label: 'Tree_BlobShadows_Classic',
      size: treeShadows.length,
      cull: this.isWebGpu ? 'gpu' : 'off',
      visible: false,
    });
    for (let i = 0; i < treeShadows.length; i++) {
      sh.setGeometryAt(i, shadowRes.geometry);
      sh.setMaterialAt(i, shadowRes.material);
      sh.setMatrixAt(i, treeShadows[i]);
      sh.setPassesAt(i, RenderPassBit.TRANSPARENT);
      sh.items[i].receiveShadow = false;
    }
    this.treeShadowBatch = sh;
  }

  private buildProps(): void {

    for (let i = 0; i < this.worldMap.objects.length; i++) {
      const obj = this.worldMap.objects[i];
      const baseModelId = resolveVisualModelId(obj, this.worldMap);
      const cx = obj.x + obj.width * 0.5;
      const cz = obj.z + obj.depth * 0.5;
      let y = getTileHeight(this.worldMap, obj.plane, cx, cz);
      const rotY = -(obj.rotation * Math.PI) * 0.5;

      // Mount Windmill Sails cleanly high on Mill Lane Mill's upper face, and float nautical/water props ON the local basin/river water surface! (#625/#716)
      const waterSurfaceY = this.getWaterSurfaceY(cx, cz);
      if (baseModelId === 'windmill_sails') {
        y += obj.plane <= 1 ? 3.2 : 0.75;
      } else if (baseModelId === 'spiral_stairs' || baseModelId === 'ladder') {
        y += 0.01;
      } else if (obj.plane === 0) {
        if (baseModelId === 'sailing_ship' || baseModelId === 'ship_wooden') {
          // Keep keel naturally tucked into ocean water while deck floats dry beside wooden piers (beached ships stay on dry sand!)
          y = Math.max(y, waterSurfaceY - 0.12);
        } else if (baseModelId === 'rowboat') {
          y = Math.max(y, waterSurfaceY - 0.06);
        } else if (baseModelId === 'lily_pad') {
          y = Math.max(y, waterSurfaceY + 0.015);
        } else if (baseModelId === 'canoe_station') {
          y = Math.max(y, waterSurfaceY + 0.02);
        } else if (baseModelId === 'fishing_spot') {
          y = Math.max(y, waterSurfaceY + 0.03);
        } else if (baseModelId === 'reeds' || baseModelId === 'river_cattails') {
          y = Math.max(y, waterSurfaceY - 0.12);
        }
      }

      // Register warm/arcane HDOS fire/brazier/candelabra/lantern/furnace/torch/cauldron/fountain dynamic point lights
      // + GPU ember/sparkle/water-mist particle sources!
      if (
        baseModelId === 'campfire' ||
        baseModelId === 'standing_brazier' ||
        baseModelId === 'candelabra_stand' ||
        baseModelId === 'fireplace' ||
        baseModelId === 'furnace' ||
        baseModelId === 'cooking_range' ||
        baseModelId === 'pottery_oven' ||
        baseModelId === 'goblin_hut' ||
        baseModelId === 'volcano_crater_vent' ||
        baseModelId === 'tzhaar_lava_vent' ||
        baseModelId === 'tzhaar_obsidian_vein' ||
        baseModelId === 'slayer_chain_pillar' ||
        baseModelId === 'kbd_lever' ||
        baseModelId === 'torch_sconce' ||
        baseModelId === 'lamp_post'
      ) {
        const isWarmLamp = baseModelId === 'lamp_post' || baseModelId === 'torch_sconce';
        const isBrazier = baseModelId === 'standing_brazier';
        const isCandelabra = baseModelId === 'candelabra_stand';
        const isVolcano =
          baseModelId === 'volcano_crater_vent' ||
          baseModelId === 'tzhaar_lava_vent' ||
          baseModelId === 'tzhaar_obsidian_vein';
        const isObsidianVein = baseModelId === 'tzhaar_obsidian_vein';
        const isSlayerPillar = baseModelId === 'slayer_chain_pillar';
        const isKbdLever = baseModelId === 'kbd_lever';
        if (this.lightPool) {
          this.lightPool.addStaticEmitter({
            x: cx,
            y:
              y +
              (isSlayerPillar
                ? 2.45
                : isWarmLamp
                  ? 2.1
                  : isCandelabra
                    ? 1.72
                    : isVolcano
                      ? 1.65
                      : isBrazier
                        ? 1.38
                        : isKbdLever
                          ? 1.35
                          : 1.05),
            z: cz,
            plane: obj.plane,
            color: isSlayerPillar
              ? 0xff3628
              : isCandelabra
                ? 0xffd278
                : isWarmLamp
                  ? 0xffbc62
                  : isVolcano
                    ? 0xff5414
                    : isBrazier
                      ? 0xff8c28
                      : isKbdLever
                        ? 0xff5a1e
                        : 0xff8a2c,
            intensity: isBrazier
              ? 6.8
              : isSlayerPillar
                ? 5.6
                : isCandelabra
                  ? 5.2
                  : baseModelId === 'torch_sconce'
                    ? 5.8
                    : baseModelId === 'lamp_post'
                      ? 4.8
                      : isVolcano
                        ? isObsidianVein
                          ? 4.8
                          : 6.6
                        : isKbdLever
                          ? 4.8
                          : 6.2,
            distance: isBrazier
              ? 19
              : baseModelId === 'torch_sconce'
                ? 17
                : isVolcano || baseModelId === 'campfire'
                  ? isObsidianVein
                    ? 13
                    : 16
                  : isCandelabra || baseModelId === 'lamp_post'
                    ? 14.5
                    : isSlayerPillar
                      ? 14
                      : 12,
            phase: (obj.id * 1.618) % 6.28,
          });
        }
        if (
          baseModelId === 'campfire' ||
          baseModelId === 'standing_brazier' ||
          baseModelId === 'candelabra_stand' ||
          baseModelId === 'fireplace' ||
          baseModelId === 'furnace' ||
          baseModelId === 'volcano_crater_vent' ||
          baseModelId === 'tzhaar_lava_vent' ||
          baseModelId === 'tzhaar_obsidian_vein' ||
          baseModelId === 'slayer_chain_pillar' ||
          baseModelId === 'kbd_lever' ||
          baseModelId === 'torch_sconce'
        ) {
          this.staticEmberSources.push({
            x: cx,
            y:
              y +
              (isSlayerPillar
                ? 2.38
                : baseModelId === 'torch_sconce'
                  ? 1.95
                  : isCandelabra
                    ? 1.68
                    : isBrazier
                      ? 1.32
                      : isVolcano
                        ? isObsidianVein
                          ? 1.7
                          : 1.38
                        : isKbdLever
                          ? 1.3
                          : baseModelId === 'furnace'
                            ? 1.15
                            : 0.62),
            z: cz,
            plane: obj.plane,
            rate: isVolcano
              ? isObsidianVein
                ? 7
                : 17
              : isBrazier
                ? 15
                : isCandelabra
                  ? 5
                  : isSlayerPillar
                    ? 8
                    : baseModelId === 'torch_sconce' || isKbdLever
                      ? 7
                      : 13,
            color: isSlayerPillar
              ? 0xff3e24
              : isCandelabra
                ? 0xffe48c
                : isVolcano || isKbdLever
                  ? 0xff5c14
                  : baseModelId === 'torch_sconce'
                    ? 0xffcf58
                    : 0xffa832,
            accum: (obj.id * 0.37) % 1,
          });
        }
      } else {
        if (isDeathsDomainPortal(obj)) {
          // Dark ethereal Death's Domain threshold VFX: cyan spectral wisps + dynamic light + swirling portal veil!
          this.staticEmberSources.push({
            x: cx,
            y: y + 1.15,
            z: cz,
            plane: obj.plane,
            rate: 12,
            color: 0x62f4ff,
            accum: (obj.id * 0.61) % 1,
          });
          if (this.lightPool) {
            this.lightPool.addStaticEmitter({
              x: cx,
              y: y + 1.55,
              z: cz,
              plane: obj.plane,
              color: 0x3ce0f0,
              intensity: 5.4,
              distance: 14,
              phase: (obj.id * 1.618) % 6.28,
            });
          }
          if (!this.deathsDomainPortalGeo) {
            this.deathsDomainPortalGeo = buildDeathsDomainPortalVeilGeometry();
          }
          const portalMat = createUnlitMaterial({
            label: `HDOS_DeathsDomainPortal_${obj.id}`,
            baseColor: 0xffffff,
            vertexColors: true,
            doubleSided: true,
            alphaMode: 'blend',
            alpha: 0.9,
            fog: true,
          });
          portalMat.state.depthMask = false;
          const portalNode = new Container3D({
            label: `DeathsDomainPortalVfx_${obj.id}`,
            position: { x: cx, y, z: cz },
            visible: false,
          });
          portalNode.rotation.y = rotY;
          const veil = new Mesh3D({
            label: `DeathsDomainVeil_${obj.id}`,
            geometry: this.deathsDomainPortalGeo,
            material: portalMat,
            castShadow: false,
            receiveShadow: false,
            parent: portalNode,
          });
          this.deathsDomainPortals.push({
            node: portalNode,
            veil,
            mat: portalMat,
            x: cx,
            z: cz,
            plane: obj.plane,
            attached: false,
            phase: (obj.id * 1.13) % (Math.PI * 2),
          });
        }
        if (baseModelId === 'castle_fountain') {
          // Animated sparkling water jet spray rising continuously from every stone fountain!
          this.staticEmberSources.push({
            x: cx,
            y: y + 1.85,
            z: cz,
            plane: obj.plane,
            rate: 16,
            color: 0x8be4ff,
            accum: (obj.id * 0.41) % 1,
          });
        }
        if (baseModelId === 'cauldron_witch') {
          // Bubbling emerald witch-potion fumes!
          this.staticEmberSources.push({
            x: cx,
            y: y + 0.92,
            z: cz,
            plane: obj.plane,
            rate: 11,
            color: 0x4eff7a,
            accum: (obj.id * 0.53) % 1,
          });
        }
        if (
          baseModelId === 'fairy_mushroom_ring' ||
          baseModelId === 'godwars_altar' ||
          baseModelId === 'air_altar' ||
          baseModelId === 'essence_spire_giant'
        ) {
          // Rising shimmering arcane fairy dust / divine altar / Rune Essence motes!
          this.staticEmberSources.push({
            x: cx,
            y:
              y +
              (baseModelId === 'fairy_mushroom_ring'
                ? 0.55
                : baseModelId === 'essence_spire_giant'
                  ? 2.65
                  : 1.75),
            z: cz,
            plane: obj.plane,
            rate: baseModelId === 'fairy_mushroom_ring' ? 15 : baseModelId === 'essence_spire_giant' ? 9 : 8,
            color:
              baseModelId === 'godwars_altar'
                ? 0xa8ecff
                : baseModelId === 'essence_spire_giant'
                  ? 0x72f0ff
                  : 0x62f4ff,
            accum: (obj.id * 0.67) % 1,
          });
        }
        if (this.lightPool) {
          if (
            baseModelId === 'cauldron_witch' ||
            baseModelId === 'ectofuntus' ||
            baseModelId === 'barrows_mound' ||
            baseModelId === 'barrows_sarcophagus' ||
            obj.category === 'barrows_chest'
          ) {
            const isBarrowsChest = obj.category === 'barrows_chest';
            this.lightPool.addStaticEmitter({
              x: cx,
              y: y + (baseModelId === 'ectofuntus' ? 1.9 : baseModelId === 'barrows_sarcophagus' ? 1.15 : 1.05),
              z: cz,
              plane: obj.plane,
              color: isBarrowsChest ? 0x82ff66 : 0x3cff7a,
              intensity: baseModelId === 'ectofuntus' ? 5.8 : isBarrowsChest ? 5.2 : 4.8,
              distance: baseModelId === 'ectofuntus' ? 14 : isBarrowsChest ? 13 : 12,
              phase: (obj.id * 1.618) % 6.28,
            });
          } else if (
            baseModelId === 'wizards_tower_spire' ||
            baseModelId === 'air_altar' ||
            baseModelId === 'crystal_spire_prif' ||
            baseModelId === 'ice_crystal_rock' ||
            baseModelId === 'runecraft_obelisk' ||
            baseModelId === 'fairy_mushroom_ring' ||
            baseModelId === 'dramen_tree' ||
            baseModelId === 'godwars_altar' ||
            baseModelId === 'essence_spire_giant' ||
            obj.category === 'godsword_altar'
          ) {
            const isFairyRing = baseModelId === 'fairy_mushroom_ring';
            const isDramen = baseModelId === 'dramen_tree';
            const isEssenceSpire = baseModelId === 'essence_spire_giant';
            const isGwdAltar = baseModelId === 'godwars_altar' || obj.category === 'godsword_altar';
            this.lightPool.addStaticEmitter({
              x: cx,
              y:
                y +
                (baseModelId === 'crystal_spire_prif'
                  ? 3.2
                  : isEssenceSpire
                    ? 2.85
                    : isGwdAltar
                      ? 1.85
                      : isFairyRing
                        ? 1.1
                        : isDramen
                          ? 2.2
                          : 2.4),
              z: cz,
              plane: obj.plane,
              color: isGwdAltar
                ? 0x98e6ff
                : isEssenceSpire
                  ? 0x52e4ff
                  : isDramen
                    ? 0x62f2e8
                    : isFairyRing
                      ? 0x4ef0ff
                      : 0x48d8ff,
              intensity: isGwdAltar || isFairyRing ? 5.8 : isEssenceSpire ? 5.2 : isDramen ? 4.8 : 5.0,
              distance: isGwdAltar || isFairyRing || isEssenceSpire ? 15 : 14,
              phase: (obj.id * 1.618) % 6.28,
            });
          } else if (baseModelId === 'clue_casket' || baseModelId === 'agility_pyramid') {
            this.lightPool.addStaticEmitter({
              x: cx,
              y: y + (baseModelId === 'agility_pyramid' ? 4.4 : 0.9),
              z: cz,
              plane: obj.plane,
              color: 0xffd24c,
              intensity: 4.0,
              distance: 11,
              phase: (obj.id * 1.618) % 6.28,
            });
          } else if (baseModelId === 'chaos_altar_wildy') {
            this.lightPool.addStaticEmitter({
              x: cx,
              y: y + 1.35,
              z: cz,
              plane: obj.plane,
              color: 0xff2c24,
              intensity: 5.2,
              distance: 12,
              phase: (obj.id * 1.618) % 6.28,
            });
          }
        }
      }

      const isAnimatedIndividual = baseModelId === 'windmill_sails' || baseModelId === 'spinning_wheel';
      const initialVis =
        obj.plane <= this.activePlane || baseModelId === 'windmill_sails' || obj.category === 'agility';

      // Per-instance organic botanical variation (free 360° yaw, independent height/width, +/-3.5° trunk tilt, biome canopy tint!)
      const organic = isOrganicVariationModel(baseModelId);
      let finalRotY = rotY;
      let tiltX = 0;
      let tiltZ = 0;
      let scaleXZ = 1.0;
      let scaleY = 1.0;
      let tintR = 1.0;
      let tintG = 1.0;
      let tintB = 1.0;
      let tintA = 1.0;

      if (organic) {
        const hYaw = propHash(obj.x, obj.z, 101);
        const hSY = propHash(obj.x, obj.z, 211);
        const hSXZ = propHash(obj.x, obj.z, 307);
        const hTX = propHash(obj.x, obj.z, 409);
        const hTZ = propHash(obj.x, obj.z, 521);
        finalRotY = hYaw * Math.PI * 2;
        const isTree =
          (baseModelId.startsWith('tree_') && baseModelId !== 'tree_stump') ||
          baseModelId === 'dramen_tree' ||
          baseModelId === 'spirit_tree' ||
          baseModelId === 'snow_pine';
        if (isTree) {
          scaleY = 0.78 + hSY * 0.5;
          scaleXZ = 0.84 + hSXZ * 0.38;
          tiltX = (hTX - 0.5) * 0.122; // +/- 3.5 deg natural lean
          tiltZ = (hTZ - 0.5) * 0.122;
        } else {
          scaleY = 0.78 + hSY * 0.44;
          scaleXZ = 0.82 + hSXZ * 0.4;
          tiltX = (hTX - 0.5) * 0.08;
          tiltZ = (hTZ - 0.5) * 0.08;
        }
        const [tr, tg, tb, ta] = computeOrganicTint(this.worldMap, baseModelId, obj.x, obj.z);
        tintR = tr;
        tintG = tg;
        tintB = tb;
        tintA = ta;
      } else if (baseModelId === 'castle_gatehouse_arch' || baseModelId === 'stone_ruin_arch') {
        const [tr, tg, tb, ta] = computeArchitecturePropTint(this.worldMap, baseModelId, obj.x, obj.z);
        tintR = tr;
        tintG = tg;
        tintB = tb;
        tintA = ta;
      }

      const slot: PropSlot = {
        obj,
        baseModelId,
        activeModelId: baseModelId,
        batchKey: 'pool',
        x: cx,
        y,
        z: cz,
        rotY: finalRotY,
        tiltX,
        tiltZ,
        scaleXZ,
        scaleY,
        tintR,
        tintG,
        tintB,
        tintA,
        depleted: false,
        open: baseModelId === 'trapdoor_open',
        visible: initialVis,
        occludedByCamera: false,
        isAnimatedIndividual,
        batchIndex: -1,
        poolStart: -1,
        poolParts: 0,
      };

      if (isAnimatedIndividual) {
        const asset = this.assets.getWorldModelSync(baseModelId);
        const node = buildContainerFromAsset(
          asset,
          `AnimProp_${obj.id}_${baseModelId}`,
          this.shadowsEnabled && isShadowCasterProp(baseModelId),
          this.shadowsEnabled
        );
        node.position.set(cx, y, cz);
        node.rotation.set(0, rotY, 0);
        node.visible = false;
        // Attached lazily inside update() only when within PROP_VIS_RADIUS!
        slot.individualNode = node;
        this.animatedProps.push(slot);
      }

      if (obj.category === 'fishing_spot') {
        const rippleAsset = this.assets.getWorldModelSync('fishing_spot');
        const rNode = buildContainerFromAsset(rippleAsset, `FishingRipple_${obj.id}`, false, false);
        rNode.position.set(cx, waterSurfaceY + 0.03, cz);
        rNode.visible = false;
        slot.extraRippleNode = rNode;
        this.rippleNodes.push({
          node: rNode,
          plane: obj.plane,
          x: cx,
          z: cz,
          basePhase: (obj.x * 1.7 + obj.z * 0.9) % 6.28,
          attached: false,
        });
      }

      this.propById.set(obj.id, slot);
      this.allProps.push(slot);
      const cellKey = ((obj.z >> 4) << 10) | (obj.x >> 4);
      let cellList = this.propsByCell.get(cellKey);
      if (!cellList) {
        cellList = [];
        this.propsByCell.set(cellKey, cellList);
      }
      cellList.push(slot);
      if (TALL_OCCLUDER_MODELS.has(baseModelId)) {
        this.occluderProps.push(slot);
      }
    }

    // Classic blob-shadow batch is lazy-built on demand only when shadowsEnabled === false!
    this.syncTreeShadowAttachment();
  }

  /**
   * Synchronously flushes pending GLB registrations & rebuilds the full 360-degree sliding-window BatchedMesh3D pool
   * around (focusX, focusZ) (used by QA camera overrides & immediate teleports).
   */
  public forceRebuildWindow(
    focusX: number,
    focusZ: number,
    frustum: CameraFrustum2DLike | null = null
  ): void {
    this.drainPendingModelRegistrations(Infinity, Infinity);
    this.startIncrementalRebuild(focusX, focusZ, true, frustum);
    this.stepIncrementalRebuild(Infinity, Infinity);
  }

  private applyRegisteredModelToDynamicNodes(modelId: string, asset: WorldModelAsset): void {
    const allowCast = this.shadowsEnabled && isShadowCasterProp(modelId);
    for (let i = 0; i < this.animatedProps.length; i++) {
      const slot = this.animatedProps[i];
      if (slot.activeModelId === modelId && slot.individualNode) {
        populateContainerFromAsset(slot.individualNode, asset, allowCast, this.shadowsEnabled);
      }
    }
    if (modelId === 'fishing_spot') {
      for (let i = 0; i < this.rippleNodes.length; i++) {
        populateContainerFromAsset(this.rippleNodes[i].node, asset, false, false);
      }
    }
    if (modelId === 'campfire') {
      for (const fire of this.dynamicFires.values()) {
        populateContainerFromAsset(fire.mesh, asset, false, this.shadowsEnabled);
      }
    }
  }

  /**
   * Drain queued GLB model arrivals strictly <= maxModels (2/frame) within budgetMs (<= 2.5ms),
   * preventing 60+ GLBs from hitting GeometryAtlas._ensureVertexCapacity in a single frame!
   */
  private drainPendingModelRegistrations(maxModels: number, budgetMs: number): number {
    if (this.pendingModelRegistrations.length === 0) return 0;
    const startMs = budgetMs < Infinity ? performance.now() : 0;
    let processed = 0;
    let anyActiveUpgraded = false;

    while (this.pendingModelRegistrations.length > 0 && processed < maxModels) {
      const next = this.pendingModelRegistrations.shift()!;
      this.pendingModelIds.delete(next.modelId);
      this.registeredModelAssets.set(next.modelId, next.asset);
      this.applyRegisteredModelToDynamicNodes(next.modelId, next.asset);
      if (this.activeModelIds.has(next.modelId)) {
        anyActiveUpgraded = true;
      }
      processed++;
      if (budgetMs < Infinity && performance.now() - startMs >= budgetMs) {
        break;
      }
    }

    if (anyActiveUpgraded) {
      if (this.rebuilding) {
        this.pendingWindowRefresh = true;
      } else if (this.assetRefreshAtMs === 0) {
        this.assetRefreshAtMs = performance.now() + GLB_REFRESH_COALESCE_MS;
      }
    }
    return processed;
  }

  /**
   * Begins a ring-sorted (closest cells first) incremental window rebuild around (focusX, focusZ).
   * On WebGL2 with an active 2D camera frustum, completely out-of-frustum 16x16 cells & props are skipped
   * so unused geometries are dropped from DrawLists and emit ZERO wasted DEI draw calls!
   */
  private startIncrementalRebuild(
    focusX: number,
    focusZ: number,
    clearOldImmediately: boolean,
    frustum?: CameraFrustum2DLike | null
  ): void {
    this.windowCenterX = focusX;
    this.windowCenterZ = focusZ;
    this.windowDirty = false;
    this.assetRefreshAtMs = 0;
    this.pendingWindowRefresh = false;
    this.rebuilding = true;
    this.rebuildFocusX = focusX;
    this.rebuildFocusZ = focusZ;
    if (!this.isWebGpu && frustum) {
      this.rebuildUseFrustum = true;
      this.rebuildFrustum.camX = frustum.camX;
      this.rebuildFrustum.camZ = frustum.camZ;
      this.rebuildFrustum.fwdX = frustum.fwdX;
      this.rebuildFrustum.fwdZ = frustum.fwdZ;
      this.rebuildFrustum.cosHalfFov = frustum.cosHalfFov;
      this.rebuildFrustum.backPad = frustum.backPad;
      this.windowFwdYaw = Math.atan2(frustum.fwdX, frustum.fwdZ);
      this.hasWindowFrustum = true;
    } else {
      this.rebuildUseFrustum = false;
      this.hasWindowFrustum = false;
    }
    this.rebuildPrevActive = Math.max(this.activePartCount, this.rebuildCursor);
    this.rebuildCursor = 0;
    this.rebuildCellIdx = 0;
    this.rebuildSlotIdx = 0;

    for (let i = 0; i < this.activeWindowSlots.length; i++) {
      const prev = this.activeWindowSlots[i];
      prev.poolStart = -1;
      prev.poolParts = 0;
      prev.batchIndex = -1;
    }
    this.activeWindowSlots.length = 0;
    this.activeModelIds.clear();
    this.stagingStaticItems.length = 0;
    this.stagingStaticMats.length = 0;

    if (clearOldImmediately) {
      this.clearStaticMegaMeshes();
    }
    if (clearOldImmediately && this.rebuildPrevActive > 0) {
      const batch = this.propBatch;
      for (let idx = 0; idx < this.rebuildPrevActive; idx++) {
        if (this.slotPasses[idx] !== 0) {
          batch.setPassesAt(idx, 0);
          this.slotPasses[idx] = 0;
        }
        batch.setVisibleAt(idx, false);
      }
      this.rebuildPrevActive = 0;
      this.activePartCount = 0;
    }

    const minCX = Math.max(0, Math.floor((focusX - PROP_VIS_RADIUS) / 16));
    const maxCX = Math.floor((focusX + PROP_VIS_RADIUS) / 16);
    const minCZ = Math.max(0, Math.floor((focusZ - PROP_VIS_RADIUS) / 16));
    const maxCZ = Math.floor((focusZ + PROP_VIS_RADIUS) / 16);
    const useFrustum = this.rebuildUseFrustum;
    const f = this.rebuildFrustum;
    const cellFrustumSide = PROP_CELL_HALF_DIAG + PROP_FRUSTUM_LARGE_PAD;
    const cellFrustumBack = PROP_CELL_HALF_DIAG + Math.max(f.backPad, PROP_FRUSTUM_LARGE_PAD);

    let qCount = 0;
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      const cellMidZ = cz * 16 + 8;
      const dz = cellMidZ - focusZ;
      for (let cx = minCX; cx <= maxCX; cx++) {
        const key = (cz << 10) | cx;
        if (!this.propsByCell.has(key)) continue;
        const cellMidX = cx * 16 + 8;
        const dx = cellMidX - focusX;
        const distSq = dx * dx + dz * dz;
        if (
          useFrustum &&
          distSq > PROP_CELL_FOCUS_KEEP_SQ &&
          !isSphereInFrustum2D(f, cellMidX, cellMidZ, cellFrustumSide, cellFrustumBack)
        ) {
          continue;
        }
        let entry = this.rebuildCellPool[qCount];
        if (!entry) {
          entry = { key, distSq };
          this.rebuildCellPool[qCount] = entry;
        } else {
          entry.key = key;
          entry.distSq = distSq;
        }
        this.rebuildCellQueue[qCount++] = entry;
      }
    }
    this.rebuildCellQueue.length = qCount;
    this.rebuildCellQueue.sort(compareRebuildCells);
  }

  /**
   * Advances the ring-sorted prop window rebuild within `budgetMs` (<= 2.5ms during live frames,
   * Infinity for synchronous forceRebuildWindow), pacing brand-new GLB geometry uploads to
   * <= maxNewModels/frame so GeometryAtlas never triggers a 1s multi-growth freeze!
   */
  private stepIncrementalRebuild(budgetMs: number, maxNewModels: number): void {
    if (!this.rebuilding) return;

    const startMs = budgetMs < Infinity ? performance.now() : 0;
    const batch = this.propBatch;
    const { data: matData, stride: matStride, offset: matOffset } = batch.matrices;
    const { data: instData, stride: instStride, offset: instOffset, fields: instFields } = batch.instanceData;
    const tintFieldOff = instFields.tint;
    const wantRecv = this.shadowsEnabled;
    const recvByte = wantRecv ? 1 : 0;
    const focusX = this.rebuildFocusX;
    const focusZ = this.rebuildFocusZ;

    const frameStartCursor = this.rebuildCursor;
    let cursor = frameStartCursor;
    let cellsDoneThisFrame = 0;
    let newModelsAdmitted = 0;

    while (this.rebuildCellIdx < this.rebuildCellQueue.length) {
      const cellKey = this.rebuildCellQueue[this.rebuildCellIdx].key;
      const cellList = this.propsByCell.get(cellKey);
      let pausedMidCell = false;

      if (cellList) {
        for (let i = this.rebuildSlotIdx; i < cellList.length; i++) {
          const slot = cellList[i];
          if (slot.isAnimatedIndividual || !slot.visible) continue;

          const dx = slot.x - focusX;
          const dz = slot.z - focusZ;
          const dSq = dx * dx + dz * dz;
          if (dSq > PROP_VIS_RADIUS_SQ) continue;

          const modelId = slot.activeModelId;
          const isIconicShadowCaster = isShadowCasterProp(modelId);
          if (this.rebuildUseFrustum && dSq > PROP_FOCUS_KEEP_RADIUS_SQ) {
            const sidePad = isIconicShadowCaster ? PROP_FRUSTUM_LARGE_PAD : PROP_FRUSTUM_SMALL_PAD;
            const backPad = isIconicShadowCaster
              ? Math.max(this.rebuildFrustum.backPad, PROP_FRUSTUM_LARGE_PAD)
              : Math.min(this.rebuildFrustum.backPad, PROP_FRUSTUM_SMALL_BACK_PAD);
            if (!isSphereInFrustum2D(this.rebuildFrustum, slot.x, slot.z, sidePad, backPad)) {
              continue;
            }
          }

          // Keep interior furnishings visible whenever roofs are hidden (Hide Roofs toggle, player inside,
          // camera sightline roof fade, L-shaped nooks) OR for nearby open-veranda buildings (<= 28m, e.g. Tutorial b4/b6),
          // while keeping closed/unseen interiors (like Lumbridge Castle outdoors) culled for locked 60 FPS!
          const bId = slot.obj.buildingId;
          const isFocused = bId > 0 && this.focusBuildingIds.has(bId);
          // Match ArchitectureRenderer upper-floor slicing 1:1: hide upper-floor props whenever inside bId, focused, or sightline-occluded!
          if (
            bId > 0 &&
            slot.obj.plane > this.activePlane &&
            (!this.hideRoofs || bId === this.activeBuildingId || isFocused || this.occludedBuildingIds.has(bId))
          ) {
            continue;
          }
          const sightlineRevealAllowed =
            this.hiddenRoofBuildingIds.has(bId) &&
            (!this.occludedBuildingIds.has(bId) ||
              (!this.multiStoryWalledBuildingIds.has(bId) && dSq <= PROP_SIGHTLINE_OCCLUDE_RADIUS_SQ));
          const isInteriorRevealed =
            bId > 0 &&
            (this.hideRoofs ||
              bId === this.activeBuildingId ||
              isFocused ||
              sightlineRevealAllowed ||
              (dSq <= PROP_OPEN_INTERIOR_RADIUS_SQ && this.openVerandaBuildingIds.has(bId)));

          if (
            bId > 0 &&
            !isInteriorRevealed &&
            this.walledBuildingIds.has(bId) &&
            !isBuildingExteriorMount(modelId)
          ) {
            continue;
          }
          // Smart vista LOD: tiny outdoor clutter culls past 22m; open/revealed interiors stay furnished to 28m;
          // ALL iconic trees, arches, fountains, towers, stalls, statues, obelisks & ships render cleanly to 52m!
          if (dSq > PROP_MICRO_VIS_RADIUS_SQ) {
            if (isInteriorRevealed && dSq <= PROP_OPEN_INTERIOR_RADIUS_SQ) {
              // Keep revealed building furnishings visible cleanly up to 28m!
            } else {
              if (!isExteriorVisibleProp(modelId)) continue;
              if (bId > 0 && !isInteriorRevealed && !isBuildingExteriorMount(modelId)) {
                continue;
              }
            }
          }

          let asset = this.registeredModelAssets.get(modelId);
          if (!asset) {
            asset = this.assets.getWorldModelSync(modelId);
            if (!asset.isFallback) {
              this.registeredModelAssets.set(modelId, asset);
              this.pendingModelIds.delete(modelId);
            }
          }

          // Strictly gate brand-new non-fallback GLB admissions into propBatch/GeometryAtlas (<= 2 models/frame)!
          if (!asset.isFallback && !this.batchAdmittedModels.has(asset)) {
            if (newModelsAdmitted >= maxNewModels) {
              this.rebuildSlotIdx = i;
              pausedMidCell = true;
              break;
            }
            this.batchAdmittedModels.add(asset);
            newModelsAdmitted++;
          }

          const pCount = asset.parts.length;
          if (pCount === 0 || cursor + pCount > PROP_POOL_SIZE) continue;

          this.activeModelIds.add(modelId);
          this.activeWindowSlots.push(slot);

          const castShadow =
            this.shadowsEnabled && slot.obj.buildingId === 0 && dSq <= PROP_SHADOW_RADIUS_SQ && isIconicShadowCaster;
          const showSlot = !slot.occludedByCamera;
          const canStaticSlot =
            showSlot &&
            slot.obj.category !== 'tree' &&
            slot.obj.category !== 'rock' &&
            slot.obj.category !== 'trapdoor' &&
            !TALL_OCCLUDER_MODELS.has(slot.baseModelId);

          _pos.set(slot.x, slot.y, slot.z);
          _quat.setFromAxisAngle(_upAxis, slot.rotY);
          if (slot.tiltX !== 0 || slot.tiltZ !== 0) {
            _quatTiltX.setFromAxisAngle(_xAxis, slot.tiltX);
            _quatTiltZ.setFromAxisAngle(_zAxis, slot.tiltZ);
            _quat.multiply(_quatTiltX).multiply(_quatTiltZ);
          }
          _scale.set(slot.scaleXZ, slot.scaleY, slot.scaleXZ);
          _propMat.compose(_pos, _quat, _scale);

          let dynStart = -1;
          let dynParts = 0;

          for (let p = 0; p < pCount; p++) {
            const part = asset.parts[p];
            _propMat.multiply(part.localMatrix, _slotMat);

            if (canStaticSlot) {
              const staticMeta = classifyStaticMergePart(part.material);
              if (staticMeta) {
                const matOff = this.stagingStaticMats.length;
                const el = _slotMat.elements;
                for (let k = 0; k < 16; k++) this.stagingStaticMats.push(el[k]);
                this.stagingStaticItems.push({
                  geometry: part.geometry,
                  meta: staticMeta,
                  matOffset: matOff,
                  tintR: slot.tintR,
                  tintG: slot.tintG,
                  tintB: slot.tintB,
                  tintA: slot.tintA,
                  castShadow,
                });
                continue;
              }
            }

            const idx = cursor++;
            if (dynStart < 0) dynStart = idx;
            dynParts++;
            const passBits = resolvePartPassBits(part, castShadow);

            if (this.slotGeo[idx] !== part.geometry) {
              batch.setGeometryAt(idx, part.geometry);
              this.slotGeo[idx] = part.geometry;
            }
            if (this.slotMat[idx] !== part.material) {
              batch.setMaterialAt(idx, part.material);
              this.slotMat[idx] = part.material;
            }
            if (this.slotPasses[idx] !== passBits) {
              batch.setPassesAt(idx, passBits);
              this.slotPasses[idx] = passBits;
            }
            if (this.slotRecvShadow[idx] !== recvByte) {
              batch.items[idx].receiveShadow = wantRecv;
              batch.invalidate(idx);
              this.slotRecvShadow[idx] = recvByte;
            }
            const io = instOffset + idx * instStride + tintFieldOff;
            instData[io] = slot.tintR;
            instData[io + 1] = slot.tintG;
            instData[io + 2] = slot.tintB;
            instData[io + 3] = slot.tintA;

            const m = _slotMat.elements;
            const o = matOffset + idx * matStride;
            matData[o] = m[0];
            matData[o + 1] = m[1];
            matData[o + 2] = m[2];
            matData[o + 3] = m[3];
            matData[o + 4] = m[4];
            matData[o + 5] = m[5];
            matData[o + 6] = m[6];
            matData[o + 7] = m[7];
            matData[o + 8] = m[8];
            matData[o + 9] = m[9];
            matData[o + 10] = m[10];
            matData[o + 11] = m[11];
            matData[o + 12] = m[12];
            matData[o + 13] = m[13];
            matData[o + 14] = m[14];
            matData[o + 15] = m[15];

            batch.setVisibleAt(idx, showSlot);
          }

          slot.poolStart = dynStart;
          slot.poolParts = dynParts;
          slot.batchIndex = dynStart;

          // Check mid-cell time budget every 8 props so dense city cells stay strictly <= 2.5ms/frame!
          if (
            budgetMs < Infinity &&
            (i & 7) === 7 &&
            i + 1 < cellList.length &&
            performance.now() - startMs >= budgetMs
          ) {
            this.rebuildSlotIdx = i + 1;
            pausedMidCell = true;
            break;
          }
        }
      }
      if (pausedMidCell) break;
      this.rebuildCellIdx++;
      this.rebuildSlotIdx = 0;
      cellsDoneThisFrame++;
      if (budgetMs < Infinity && cellsDoneThisFrame >= 1 && performance.now() - startMs >= budgetMs) {
        break;
      }
    }

    this.rebuildCursor = cursor;
    const writtenCount = cursor - frameStartCursor;
    if (writtenCount > 0) {
      batch.matrices.update(frameStartCursor, writtenCount);
      batch.instanceData.update(frameStartCursor, writtenCount);
      batch.visible = true;
    }

    if (this.rebuildCellIdx >= this.rebuildCellQueue.length) {
      // Final frame of pass: clear any unused tail slots so draw calls & triangles drop immediately!
      for (let idx = cursor; idx < this.rebuildPrevActive; idx++) {
        if (this.slotPasses[idx] !== 0) {
          batch.setPassesAt(idx, 0);
          this.slotPasses[idx] = 0;
        }
        batch.setVisibleAt(idx, false);
      }
      this.activePartCount = cursor;
      batch.visible = cursor > 0;
      this.commitStaticMegaBatch();
      this.rebuilding = false;
      if (this.pendingWindowRefresh) {
        this.pendingWindowRefresh = false;
        this.windowDirty = true;
      }
    } else {
      this.activePartCount = Math.max(this.activePartCount, cursor);
    }
  }

  private clearStaticMegaMeshes(): void {
    for (let i = 0; i < this.staticMegaMeshes.length; i++) {
      this.staticMegaGroup.removeChild(this.staticMegaMeshes[i].mesh);
      this.staticMegaMeshes[i].mesh.destroy({ geometry: true });
    }
    this.staticMegaMeshes.length = 0;
  }

  private getStaticMegaMaterial(matKey: number, isMetal: number, isGloss: number, doubleSided: number): Material3D {
    let mat = this.staticMegaMaterials.get(matKey);
    if (!mat) {
      mat = new Material3D({
        label: `HDOS_StaticPropMega_${matKey}`,
        baseColor: 0xffffff,
        vertexColors: true,
        roughness: isMetal ? 0.38 : isGloss ? 0.28 : 0.92,
        metallic: isMetal ? 0.72 : 0.0,
        specular: { factor: isMetal || isGloss ? 0.28 : 0.04 },
        doubleSided: doubleSided !== 0,
      });
      this.staticMegaMaterials.set(matKey, mat);
    }
    return mat;
  }

  private commitStaticMegaBatch(): void {
    this.clearStaticMegaMeshes();
    const items = this.stagingStaticItems;
    const mats = this.stagingStaticMats;
    if (items.length === 0) return;

    const buckets = new Map<
      number,
      {
        isMetal: number;
        isGloss: number;
        doubleSided: number;
        castShadow: boolean;
        totalVerts: number;
        totalIdx: number;
        entries: StagedStaticPropPart[];
      }
    >();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const raw = getCachedPropRawBuffers(it.geometry);
      const vCount = raw.positions.length / 3;
      if (vCount === 0 || raw.indices.length === 0) continue;
      const bKey =
        (it.meta.isMetal ? 1 : 0) |
        (it.meta.isGloss ? 2 : 0) |
        (it.meta.doubleSided ? 4 : 0) |
        (it.castShadow ? 8 : 0);
      let b = buckets.get(bKey);
      if (!b) {
        b = {
          isMetal: it.meta.isMetal,
          isGloss: it.meta.isGloss,
          doubleSided: it.meta.doubleSided,
          castShadow: it.castShadow,
          totalVerts: 0,
          totalIdx: 0,
          entries: [],
        };
        buckets.set(bKey, b);
      }
      b.totalVerts += vCount;
      b.totalIdx += raw.indices.length;
      b.entries.push(it);
    }

    for (const [bKey, b] of buckets) {
      if (b.totalVerts === 0 || b.totalIdx === 0) continue;
      const positions = new Float32Array(b.totalVerts * 3);
      const normals = new Float32Array(b.totalVerts * 3);
      const uvs = new Float32Array(b.totalVerts * 2);
      const colors = new Float32Array(b.totalVerts * 4);
      const indices = b.totalVerts > 65535 ? new Uint32Array(b.totalIdx) : new Uint16Array(b.totalIdx);

      let vOff = 0;
      let iOff = 0;
      for (let eIdx = 0; eIdx < b.entries.length; eIdx++) {
        const it = b.entries[eIdx];
        const raw = getCachedPropRawBuffers(it.geometry);
        const sPos = raw.positions;
        const sNorm = raw.normals;
        const sUv = raw.uvs;
        const sCol = raw.colors;
        const sIdx = raw.indices;
        const vCount = sPos.length / 3;

        const mo = it.matOffset;
        const a00 = mats[mo], a01 = mats[mo + 4], a02 = mats[mo + 8];
        const a10 = mats[mo + 1], a11 = mats[mo + 5], a12 = mats[mo + 9];
        const a20 = mats[mo + 2], a21 = mats[mo + 6], a22 = mats[mo + 10];
        const m12 = mats[mo + 12], m13 = mats[mo + 13], m14 = mats[mo + 14];

        // Exact inverse-transpose upper-3x3 cofactor matrix (matching materials.ts:transformRawBuffers)
        const c00 = a11 * a22 - a12 * a21;
        const c01 = -(a10 * a22 - a12 * a20);
        const c02 = a10 * a21 - a11 * a20;
        const c10 = -(a01 * a22 - a02 * a21);
        const c11 = a00 * a22 - a02 * a20;
        const c12 = -(a00 * a21 - a01 * a20);
        const c20 = a01 * a12 - a02 * a11;
        const c21 = -(a00 * a12 - a02 * a10);
        const c22 = a00 * a11 - a01 * a10;
        const det = a00 * c00 + a01 * c01 + a02 * c02;
        const useInv = Math.abs(det) > 1e-8;
        const invDet = useInv ? 1 / det : 1;

        const { rLin, gLin, bLin, useVertexColors, hasOrganicTint } = it.meta;
        const tR = it.tintR;
        const tG = it.tintG;
        const tB = it.tintB;
        const tA = it.tintA;

        for (let v = 0; v < vCount; v++) {
          const s3 = v * 3;
          const d3 = (vOff + v) * 3;
          const px = sPos[s3];
          const py = sPos[s3 + 1];
          const pz = sPos[s3 + 2];
          positions[d3] = a00 * px + a01 * py + a02 * pz + m12;
          positions[d3 + 1] = a10 * px + a11 * py + a12 * pz + m13;
          positions[d3 + 2] = a20 * px + a21 * py + a22 * pz + m14;

          const nx = sNorm[s3];
          const ny = sNorm[s3 + 1];
          const nz = sNorm[s3 + 2];
          let tnx: number;
          let tny: number;
          let tnz: number;
          if (useInv) {
            tnx = (c00 * nx + c01 * ny + c02 * nz) * invDet;
            tny = (c10 * nx + c11 * ny + c12 * nz) * invDet;
            tnz = (c20 * nx + c21 * ny + c22 * nz) * invDet;
          } else {
            tnx = a00 * nx + a01 * ny + a02 * nz;
            tny = a10 * nx + a11 * ny + a12 * nz;
            tnz = a20 * nx + a21 * ny + a22 * nz;
          }
          const nLen = Math.hypot(tnx, tny, tnz) || 1;
          normals[d3] = tnx / nLen;
          normals[d3 + 1] = tny / nLen;
          normals[d3 + 2] = tnz / nLen;

          const s2 = v * 2;
          const d2 = (vOff + v) * 2;
          uvs[d2] = sUv[s2];
          uvs[d2 + 1] = sUv[s2 + 1];

          const s4 = v * 4;
          const d4 = (vOff + v) * 4;
          let cr = (useVertexColors ? sCol[s4] : 1) * rLin;
          let cg = (useVertexColors ? sCol[s4 + 1] : 1) * gLin;
          let cb = (useVertexColors ? sCol[s4 + 2] : 1) * bLin;
          if (hasOrganicTint) {
            const luma = cr * 0.2126 + cg * 0.7152 + cb * 0.0722;
            cr = (luma + (cr - luma) * tA) * tR;
            cg = (luma + (cg - luma) * tA) * tG;
            cb = (luma + (cb - luma) * tA) * tB;
          }
          colors[d4] = cr;
          colors[d4 + 1] = cg;
          colors[d4 + 2] = cb;
          colors[d4 + 3] = 1;
        }

        for (let k = 0; k < sIdx.length; k++) {
          indices[iOff + k] = sIdx[k] + vOff;
        }
        vOff += vCount;
        iOff += sIdx.length;
      }

      const geo = new Geometry3D({
        positions,
        normals,
        uvs,
        colors,
        indices,
        quantizeNormals: true,
      });
      const mat = this.getStaticMegaMaterial(bKey & 7, b.isMetal, b.isGloss, b.doubleSided);
      const mesh = new Mesh3D({
        label: `StaticPropsMega_${bKey}`,
        geometry: geo,
        material: mat,
        castShadow: this.shadowsEnabled && b.castShadow,
        receiveShadow: this.shadowsEnabled,
      });
      this.staticMegaGroup.addChild(mesh);
      this.staticMegaMeshes.push({ mesh, castShadow: b.castShadow });
    }
    this.stagingStaticItems.length = 0;
    this.stagingStaticMats.length = 0;
  }

  private swapSlotModel(slot: PropSlot, targetModelId: string): void {
    slot.activeModelId = targetModelId;
    if (slot.poolStart < 0) {
      // Not currently in active pool; will use targetModelId next time it enters window
      return;
    }

    const asset = this.assets.getWorldModelSync(targetModelId);
    if (!asset.isFallback) {
      this.registeredModelAssets.set(targetModelId, asset);
      this.batchAdmittedModels.add(asset);
    }
    if (asset.parts.length !== slot.poolParts) {
      this.windowDirty = true;
      return;
    }

    this.activeModelIds.add(targetModelId);
    const batch = this.propBatch;
    const dx = slot.x - this.windowCenterX;
    const dz = slot.z - this.windowCenterZ;
    const castShadow =
      this.shadowsEnabled &&
      slot.obj.buildingId === 0 &&
      dx * dx + dz * dz <= PROP_SHADOW_RADIUS_SQ &&
      isShadowCasterProp(targetModelId);
    const showSlot = slot.visible && !slot.occludedByCamera;

    _pos.set(slot.x, slot.y, slot.z);
    _quat.setFromAxisAngle(_upAxis, slot.rotY);
    if (slot.tiltX !== 0 || slot.tiltZ !== 0) {
      _quatTiltX.setFromAxisAngle(_xAxis, slot.tiltX);
      _quatTiltZ.setFromAxisAngle(_zAxis, slot.tiltZ);
      _quat.multiply(_quatTiltX).multiply(_quatTiltZ);
    }
    _scale.set(slot.scaleXZ, slot.scaleY, slot.scaleXZ);
    _propMat.compose(_pos, _quat, _scale);

    for (let p = 0; p < slot.poolParts; p++) {
      const idx = slot.poolStart + p;
      const part = asset.parts[p];
      const passBits = resolvePartPassBits(part, castShadow);

      if (this.slotGeo[idx] !== part.geometry) {
        batch.setGeometryAt(idx, part.geometry);
        this.slotGeo[idx] = part.geometry;
      }
      if (this.slotMat[idx] !== part.material) {
        batch.setMaterialAt(idx, part.material);
        this.slotMat[idx] = part.material;
      }
      if (this.slotPasses[idx] !== passBits) {
        batch.setPassesAt(idx, passBits);
        this.slotPasses[idx] = passBits;
      }
      batch.setInstanceDataAt(idx, 'tint', slot.tintR, slot.tintG, slot.tintB, slot.tintA);
      _propMat.multiply(part.localMatrix, _slotMat);
      batch.setMatrixAt(idx, _slotMat);
      batch.setVisibleAt(idx, showSlot);
    }
  }

  private onModelAssetReady(modelId: string, asset: WorldModelAsset): void {
    // Never slam 60+ GLBs into propBatch/GeometryAtlas synchronously on preload completion!
    // Queue into pendingModelRegistrations[] (prioritizing active visible models first) and drain <= 2/frame inside update()!
    if (!this.pendingModelIds.has(modelId)) {
      this.pendingModelIds.add(modelId);
      if (this.activeModelIds.has(modelId)) {
        this.pendingModelRegistrations.unshift({ modelId, asset });
      } else {
        this.pendingModelRegistrations.push({ modelId, asset });
      }
    }
  }

  public applyObjectDeltas(deltas: readonly ObjectDeltaEvent[]): void {
    for (let i = 0; i < deltas.length; i++) {
      const d = deltas[i];

      if (d.state === ObjectDeltaState.FIRE_SPAWN) {
        this.spawnFire(d.objectId, d.plane, d.x, d.z);
        continue;
      }
      if (d.state === ObjectDeltaState.FIRE_DESPAWN) {
        this.despawnFire(d.objectId);
        continue;
      }

      const slot = this.propById.get(d.objectId);
      if (!slot) continue;

      if (slot.obj.category === 'tree') {
        const wantDepleted = d.state === ObjectDeltaState.DEPLETED;
        if (slot.depleted !== wantDepleted) {
          slot.depleted = wantDepleted;
          this.swapSlotModel(slot, wantDepleted ? 'tree_stump' : slot.baseModelId);
        }
      } else if (slot.obj.category === 'rock') {
        const wantDepleted = d.state === ObjectDeltaState.DEPLETED;
        if (slot.depleted !== wantDepleted) {
          slot.depleted = wantDepleted;
          this.swapSlotModel(slot, wantDepleted ? 'rock_empty' : slot.baseModelId);
        }
      } else if (slot.obj.category === 'trapdoor') {
        const wantOpen = d.state === ObjectDeltaState.OPEN;
        if (slot.open !== wantOpen) {
          slot.open = wantOpen;
          this.swapSlotModel(slot, wantOpen ? 'trapdoor_open' : 'trapdoor_closed');
        }
      }
    }
  }

  private spawnFire(id: number, plane: Plane, tx: number, tz: number): void {
    if (this.dynamicFires.has(id)) return;
    const asset = this.assets.getWorldModelSync('campfire');
    const wx = tx + 0.5;
    const wz = tz + 0.5;
    const wy = getTileHeight(this.worldMap, plane, wx, wz);
    const node = buildContainerFromAsset(asset, `Fire_${id}`, false, this.shadowsEnabled);
    const vis = plane <= this.activePlane;
    node.position.set(wx, wy, wz);
    node.visible = vis;
    this.group.addChild(node);

    this.dynamicFires.set(id, {
      id,
      plane,
      x: tx,
      z: tz,
      mesh: node,
      baseY: wy,
      phase: (id * 1.37) % 6.28,
      visible: vis,
    });
    this.dynamicEmberAccum.set(id, 0);

    this.lightPool?.setDynamicEmitter(id, {
      x: wx,
      y: wy + 0.9,
      z: wz,
      plane,
      color: 0xff8c2b,
      intensity: 5.5,
      distance: 11,
      phase: (id * 1.37) % 6.28,
    });
  }

  private despawnFire(id: number): void {
    const fire = this.dynamicFires.get(id);
    if (!fire) return;
    fire.mesh.destroy({ children: true });
    this.dynamicFires.delete(id);
    this.dynamicEmberAccum.delete(id);
    this.lightPool?.removeDynamicEmitter(id);
  }

  public setHiddenRoofBuildingIds(
    ids: ReadonlySet<number>,
    revision: number,
    occludedIds?: ReadonlySet<number>
  ): void {
    if (revision === this.lastHiddenRoofRev) return;
    this.lastHiddenRoofRev = revision;
    this.hiddenRoofBuildingIds = ids;
    if (occludedIds) this.occludedBuildingIds = occludedIds;
    this.windowDirty = true;
  }

  /**
   * Wave 18 Smart Auto-Roof Hiding: keeps active-plane interior furnishings visible
   * and slices upper-floor props cleanly whenever a building is focused for dialogue/tutorial/quest.
   */
  public setFocusBuildingIds(ids: ReadonlySet<number>): void {
    if (ids.size === this.focusBuildingIds.size) {
      let same = true;
      for (const id of ids) {
        if (!this.focusBuildingIds.has(id)) {
          same = false;
          break;
        }
      }
      if (same) return;
    }
    const next = new Set<number>();
    for (const id of ids) {
      if (id > 0) next.add(id);
    }
    this.focusBuildingIds = next;
    for (let i = 0; i < this.allProps.length; i++) {
      const slot = this.allProps[i];
      const bId = slot.obj.buildingId;
      if (bId <= 0) continue;
      const revealThis =
        (this.activeBuildingId !== 0 && bId === this.activeBuildingId) || this.focusBuildingIds.has(bId);
      const vis = slot.obj.plane <= this.activePlane || (this.hideRoofs && !revealThis);
      if (slot.visible !== vis) slot.visible = vis;
    }
    this.windowDirty = true;
  }

  public updateVisibility(activePlane: Plane, activeBuildingId: number, hideRoofs = false): void {
    if (
      this.activePlane === activePlane &&
      this.activeBuildingId === activeBuildingId &&
      this.hideRoofs === hideRoofs
    ) {
      return;
    }
    const buildingOrRoofChanged = this.activeBuildingId !== activeBuildingId || this.hideRoofs !== hideRoofs;
    this.activePlane = activePlane;
    this.activeBuildingId = activeBuildingId;
    this.hideRoofs = hideRoofs;

    let changed = buildingOrRoofChanged;
    for (let i = 0; i < this.allProps.length; i++) {
      const slot = this.allProps[i];
      const p = slot.obj.plane;
      const bId = slot.obj.buildingId;
      let vis: boolean;
      if (bId > 0) {
        // When Hide Roofs is ON and player is outside bId, ArchitectureRenderer exposes bId's upper floors (F1/F2)
        // so keep upper-floor furnishings visible too (still sliced to p <= activePlane when inside bId, focused, or sightline-occluded!).
        const isInsideOrFocused =
          (activeBuildingId !== 0 && bId === activeBuildingId) || this.focusBuildingIds.has(bId);
        vis = p <= activePlane || (hideRoofs && !isInsideOrFocused);
      } else {
        vis = p <= activePlane || slot.baseModelId === 'windmill_sails' || slot.obj.category === 'agility';
      }
      if (slot.visible !== vis) {
        slot.visible = vis;
        changed = true;
      }
    }

    for (const fire of this.dynamicFires.values()) {
      const vis = fire.plane <= activePlane;
      fire.visible = vis;
      fire.mesh.visible = vis;
    }

    if (changed) this.windowDirty = true;
  }

  public update(
    elapsedSec: number,
    dt: number,
    focusX?: number,
    focusZ?: number,
    cameraPos?: PointData3D,
    focusPoint?: PointData3D,
    frustum?: CameraFrustum2DLike | null
  ): void {
    const clampedDt = Math.min(dt, 0.1);
    const hasFocus = focusX !== undefined && focusZ !== undefined;
    const useFrustum = !this.isWebGpu && frustum != null;

    // 0. Drain queued async GLB arrivals (<= 2/frame) within shared 2.5ms frame budget
    const frameBudgetStart = performance.now();
    this.drainPendingModelRegistrations(
      MAX_MODEL_REGISTRATIONS_PER_FRAME,
      PROP_REBUILD_BUDGET_MS * 0.4
    );
    const remainingBudgetMs = Math.max(0.5, PROP_REBUILD_BUDGET_MS - (performance.now() - frameBudgetStart));

    // 1. Stream frustum-culled sliding-window BatchedMesh3D pool under strict <= 2.5ms/frame & <= 2 new GLBs/frame!
    if (hasFocus) {
      const moveDx = focusX - this.windowCenterX;
      const moveDz = focusZ - this.windowCenterZ;
      const moveDistSq = moveDx * moveDx + moveDz * moveDz;
      const assetDue = this.assetRefreshAtMs > 0 && performance.now() >= this.assetRefreshAtMs;
      let yawChanged = false;
      if (useFrustum) {
        const curYaw = Math.atan2(frustum.fwdX, frustum.fwdZ);
        yawChanged = !this.hasWindowFrustum || Math.abs(wrapAngleDiff(curYaw - this.windowFwdYaw)) >= WINDOW_REBUILD_YAW_RAD;
      }

      if (moveDistSq >= WINDOW_TELEPORT_CLEAR_SQ) {
        // Large teleport: drop stale city props immediately and stream new city closest-first!
        this.startIncrementalRebuild(focusX, focusZ, true, frustum);
      } else if (this.rebuilding) {
        if (this.windowDirty || moveDistSq >= WINDOW_REBUILD_MOVE_SQ || yawChanged) {
          this.pendingWindowRefresh = true;
        }
      } else if (this.windowDirty || assetDue || moveDistSq >= WINDOW_REBUILD_MOVE_SQ || yawChanged) {
        this.startIncrementalRebuild(focusX, focusZ, false, frustum);
      }

      if (this.rebuilding) {
        this.stepIncrementalRebuild(remainingBudgetMs, MAX_MODEL_REGISTRATIONS_PER_FRAME);
      }
    }

    // 2. Animated individual props (Windmill Sails, Spinning Wheel) — attach ONLY within 54m & frustum!
    for (let i = 0; i < this.animatedProps.length; i++) {
      const slot = this.animatedProps[i];
      const node = slot.individualNode;
      if (!node) continue;
      let near = slot.visible && !slot.occludedByCamera;
      if (near && hasFocus) {
        const dx = slot.x - focusX;
        const dz = slot.z - focusZ;
        const dSq = dx * dx + dz * dz;
        near =
          dSq <= PROP_VIS_RADIUS_SQ &&
          (!useFrustum ||
            dSq <= PROP_FOCUS_KEEP_RADIUS_SQ ||
            isSphereInFrustum2D(
              frustum,
              slot.x,
              slot.z,
              PROP_FRUSTUM_LARGE_PAD,
              Math.max(frustum.backPad, PROP_FRUSTUM_LARGE_PAD)
            ));
      }
      if (!near) {
        if (node.parent) node.removeFromParent();
        node.visible = false;
        continue;
      }
      if (!node.parent) this.group.addChild(node);
      node.visible = true;
      if (slot.baseModelId === 'windmill_sails') {
        node.rotation.set(0, slot.rotY, -elapsedSec * 0.88);
      } else if (slot.baseModelId === 'spinning_wheel') {
        node.rotation.set(Math.sin(elapsedSec * 3.8) * 0.04, slot.rotY + Math.sin(elapsedSec * 2.2) * 0.12, 0);
      }
    }

    // 3. Fishing spot pulsing water ripples — attach ONLY within 26m & frustum!
    for (let i = 0; i < this.rippleNodes.length; i++) {
      const r = this.rippleNodes[i];
      let show = r.plane <= this.activePlane;
      if (show && hasFocus) {
        const dx = r.x - focusX;
        const dz = r.z - focusZ;
        const dSq = dx * dx + dz * dz;
        show =
          dSq <= PROP_RIPPLE_VIS_RADIUS_SQ &&
          (!useFrustum ||
            dSq <= PROP_FOCUS_KEEP_RADIUS_SQ ||
            isSphereInFrustum2D(frustum, r.x, r.z, 4, PROP_FRUSTUM_SMALL_BACK_PAD));
      }
      if (!show) {
        if (r.attached) {
          r.node.removeFromParent();
          r.attached = false;
        }
        r.node.visible = false;
        continue;
      }
      if (!r.attached) {
        this.group.addChild(r.node);
        r.attached = true;
      }
      r.node.visible = true;
      r.node.rotation.y = elapsedSec * 0.65 + r.basePhase;
      const pulse = 0.92 + Math.sin(elapsedSec * 2.8 + r.basePhase) * 0.12;
      r.node.scale.set(pulse, 1, pulse);
    }

    // 3b. Dark ethereal shimmering vortex veil for Death's Domain portals (<= 42m & frustum -> 0 DC elsewhere!)
    for (let i = 0; i < this.deathsDomainPortals.length; i++) {
      const p = this.deathsDomainPortals[i];
      let show = p.plane <= this.activePlane;
      if (show && hasFocus) {
        const dx = p.x - focusX;
        const dz = p.z - focusZ;
        const dSq = dx * dx + dz * dz;
        show =
          dSq <= 42 * 42 &&
          (!useFrustum ||
            dSq <= PROP_FOCUS_KEEP_RADIUS_SQ ||
            isSphereInFrustum2D(frustum, p.x, p.z, 3.5, PROP_FRUSTUM_SMALL_BACK_PAD));
      }
      if (!show) {
        if (p.attached) {
          p.node.removeFromParent();
          p.attached = false;
        }
        p.node.visible = false;
        continue;
      }
      if (!p.attached) {
        this.group.addChild(p.node);
        p.attached = true;
      }
      p.node.visible = true;
      const pulse = 0.96 + Math.sin(elapsedSec * 2.6 + p.phase) * 0.05;
      p.veil.scale.set(pulse, 0.98 + Math.cos(elapsedSec * 2.1 + p.phase) * 0.03, 1);
      p.mat.alpha = 0.76 + Math.sin(elapsedSec * 3.2 + p.phase) * 0.12;
    }

    // 4. Flicker dynamic Firemaking campfires + spawn GPU ParticleSystem3D embers around active fires!
    let activeEmberEmitters = 0;
    const emitEmbers = this.shadowsEnabled && hasFocus;

    for (const fire of this.dynamicFires.values()) {
      if (!fire.mesh.visible) continue;
      const flicker = 0.94 + Math.sin(elapsedSec * 14 + fire.phase) * 0.08;
      fire.mesh.scale.set(1.0, flicker, 1.0);

      if (emitEmbers && activeEmberEmitters < MAX_ACTIVE_EMBER_EMITTERS) {
        const wx = fire.x + 0.5;
        const wz = fire.z + 0.5;
        const dx = wx - focusX;
        const dz = wz - focusZ;
        if (dx * dx + dz * dz <= EMBER_RADIUS_SQ) {
          activeEmberEmitters++;
          let acc = (this.dynamicEmberAccum.get(fire.id) ?? 0) + clampedDt * 18;
          const due = acc | 0;
          if (due > 0) {
            acc -= due;
            _emberPos.x = wx;
            _emberPos.y = fire.baseY + 0.58;
            _emberPos.z = wz;
            this.emberSystem.spawn(Math.min(due, 4), { position: _emberPos, color: 0xffb838 });
          }
          this.dynamicEmberAccum.set(fire.id, acc);
        }
      }
    }

    if (emitEmbers) {
      for (let i = 0; i < this.staticEmberSources.length && activeEmberEmitters < MAX_ACTIVE_EMBER_EMITTERS; i++) {
        const src = this.staticEmberSources[i];
        if (src.plane > this.activePlane) continue;
        const dx = src.x - focusX;
        const dz = src.z - focusZ;
        if (dx * dx + dz * dz > EMBER_RADIUS_SQ) continue;
        activeEmberEmitters++;
        src.accum += clampedDt * src.rate;
        const due = src.accum | 0;
        if (due > 0) {
          src.accum -= due;
          _emberPos.x = src.x;
          _emberPos.y = src.y;
          _emberPos.z = src.z;
          this.emberSystem.spawn(Math.min(due, 4), { position: _emberPos, color: src.color });
        }
      }
      this.emberTicker.deltaMS = clampedDt * 1000;
      this.emberSystem.update(this.emberTicker);
    }

    // 5. Hide tall standalone landmark occluders blocking camera->player sightline (O(parts) in-place toggle!)
    if (hasFocus && cameraPos && focusPoint && this.occluderProps.length > 0) {
      _occOrigin.set(cameraPos.x, cameraPos.y, cameraPos.z);
      _occDir.set(focusPoint.x - cameraPos.x, focusPoint.y - cameraPos.y, focusPoint.z - cameraPos.z);
      const camDist = _occDir.magnitude();
      if (camDist > 0.5) {
        _occDir.multiplyScalar(1 / camDist);
        _occRay.set(_occOrigin, _occDir);
        for (let i = 0; i < this.occluderProps.length; i++) {
          const slot = this.occluderProps[i];
          let wantOcc = false;
          if (slot.visible) {
            const dx = slot.x - focusX;
            const dz = slot.z - focusZ;
            if (dx * dx + dz * dz < 26 * 26) {
              const hw = Math.max(1.4, slot.obj.width * 0.55);
              const hd = Math.max(1.4, slot.obj.depth * 0.55);
              const hh = slot.baseModelId === 'goblin_hut' ? 3.2 : 6.8;
              _occBox.min.set(slot.x - hw, slot.y + 0.2, slot.z - hd);
              _occBox.max.set(slot.x + hw, slot.y + hh, slot.z + hd);
              if (_occBox.containsPoint(_occOrigin)) {
                wantOcc = true;
              } else {
                const hitT = _occRay.intersectBoxT(_occBox);
                if (hitT >= 0 && hitT < camDist - 0.45) {
                  wantOcc = true;
                }
              }
            }
          }
          if (slot.occludedByCamera !== wantOcc) {
            slot.occludedByCamera = wantOcc;
            if (slot.poolStart >= 0) {
              const show = slot.visible && !wantOcc;
              for (let p = 0; p < slot.poolParts; p++) {
                this.propBatch.setVisibleAt(slot.poolStart + p, show);
              }
            }
          }
        }
      }
    }
  }

  public getVisiblePropSlots(): readonly PropSlot[] {
    return this.allProps;
  }

  /** Fast spatial 16x16 cell query for hover/click picking — O(nearby) instead of scanning 13,215+ props! */
  public getPropSlotsNear(x: number, z: number, radius: number, out: PropSlot[] = []): PropSlot[] {
    out.length = 0;
    const minCX = Math.max(0, Math.floor((x - radius) / 16));
    const maxCX = Math.floor((x + radius) / 16);
    const minCZ = Math.max(0, Math.floor((z - radius) / 16));
    const maxCZ = Math.floor((z + radius) / 16);
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const list = this.propsByCell.get((cz << 10) | cx);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      }
    }
    return out;
  }

  public getPropSlot(objectId: number): PropSlot | undefined {
    return this.propById.get(objectId);
  }

  public getDynamicFires(): IterableIterator<DynamicFireVisual> {
    return this.dynamicFires.values();
  }

  public isPropDepleted(objectId: number): boolean {
    return this.propById.get(objectId)?.depleted ?? false;
  }

  public dispose(): void {
    this.unsubAssets?.();
    this.unsubAssets = null;
    this.clearStaticMegaMeshes();
    for (const mat of this.staticMegaMaterials.values()) {
      mat.destroy();
    }
    this.staticMegaMaterials.clear();
    this.stagingStaticItems.length = 0;
    this.stagingStaticMats.length = 0;
    this.propBatch.destroy();
    this.emberSystem.destroy();
    for (const fire of this.dynamicFires.values()) {
      fire.mesh.destroy({ children: true });
    }
    this.dynamicFires.clear();
    this.dynamicEmberAccum.clear();
    for (let i = 0; i < this.animatedProps.length; i++) {
      this.animatedProps[i].individualNode?.destroy({ children: true });
    }
    this.animatedProps.length = 0;
    for (let i = 0; i < this.rippleNodes.length; i++) {
      this.rippleNodes[i].node.destroy({ children: true });
    }
    this.rippleNodes.length = 0;
    for (let i = 0; i < this.deathsDomainPortals.length; i++) {
      this.deathsDomainPortals[i].node.destroy({ children: true });
      this.deathsDomainPortals[i].mat.destroy();
    }
    this.deathsDomainPortals.length = 0;
    this.deathsDomainPortalGeo?.destroy(true);
    this.deathsDomainPortalGeo = null;
    this.treeShadowBatch?.destroy();
    this.treeShadowBatch = null;
    this.rebuildCellQueue.length = 0;
    this.rebuildCellPool.length = 0;
    this.pendingModelRegistrations.length = 0;
    this.pendingModelIds.clear();
    this.registeredModelAssets.clear();
    this.batchAdmittedModels.clear();
    this.rebuilding = false;
    this.group.destroy({ children: true });
  }
}
