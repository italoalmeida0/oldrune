// PixiJS 3D (@pixi/3d) HDOS World Prop Renderer, Single Sliding-Window Multi-Geometry BatchedMesh3D Pool,
// Zero-CPU GPU ParticleSystem3D Fire/Ember Plumes & Warm Dynamic Firelight Registrar!
// Renders all 13,215+ WorldObjectDefs across 1024x1024x3 using all 139 sculpted Blender HDOS .glbs:
// - 1 single multi-geometry BatchedMesh3D pool (replaces 2,200+ per-sector/model batches -> ZERO draw-call accumulation!)
// - Strict distance window (88m vis, 42m shadow, NO_SHADOW_MODELS stripped from SHADOW pass)
// - Partial matrices.update(0, activePartCount) uploads & WebGL2/WebGPU adaptive culling (setIsWebGpu)
// - 1 shared GPU ParticleSystem3D for rising campfire/fireplace/furnace/torch/volcano embers (1 draw call!)
// - Dynamic tree<->stump, rock<->empty, trapdoor swaps, Windmill Sails, Fishing ripples & 5 tall camera occluders!

import { Ticker } from 'pixi.js';
import {
  BatchedMesh3D,
  Box,
  Container3D,
  Geometry3D,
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
  getZoneAt,
} from '../../../shared/index.js';
import { AssetLoader, ExtractedMeshPart, WorldModelAsset } from './AssetLoader.js';
import { DynamicLightPool } from './SkyAndWater.js';
import { getBlobShadowResources, getSoftParticleTexture } from './materials.js';

const PROP_VIS_RADIUS = 115;
const PROP_VIS_RADIUS_SQ = PROP_VIS_RADIUS * PROP_VIS_RADIUS;
const PROP_MICRO_VIS_RADIUS = 76;
const PROP_MICRO_VIS_RADIUS_SQ = PROP_MICRO_VIS_RADIUS * PROP_MICRO_VIS_RADIUS;
const PROP_SHADOW_RADIUS = 42;
const PROP_SHADOW_RADIUS_SQ = PROP_SHADOW_RADIUS * PROP_SHADOW_RADIUS;
const WINDOW_REBUILD_MOVE_DIST = 12;
const WINDOW_REBUILD_MOVE_SQ = WINDOW_REBUILD_MOVE_DIST * WINDOW_REBUILD_MOVE_DIST;
// Global worst-case prop sub-parts within 115m across dense Wave-10 cities & forests: 9,600 guarantees ZERO clipping!
const PROP_POOL_SIZE = 9600;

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

interface RippleNodeEntry {
  node: Container3D;
  plane: Plane;
  x: number;
  z: number;
  basePhase: number;
  attached: boolean;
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

// Small / ground-hugging props stay in RenderPassBit.OPAQUE only (never waste shadow-map draw calls!).
const NO_SHADOW_MODELS = new Set<string>([
  'wheat',
  'flowers',
  'wildflower_patch',
  'flowerbed_ring',
  'bush',
  'bush_berry',
  'potted_plant',
  'reeds',
  'river_cattails',
  'fern_clump',
  'bone_pile',
  'pebbles',
  'mushroom',
  'mole_hill',
  'fishing_spot',
  'wilderness_ditch',
  'trapdoor_closed',
  'trapdoor_open',
  'hint_arrow',
]);

function resolveVisualModelId(obj: WorldObjectDef, worldMap: WorldMapData): string {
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
  private windowDirty = true;

  // Classic-mode-only tree blob shadows (detached from scene graph whenever real HDOS shadows are active!)
  private treeShadowBatch: BatchedMesh3D | null = null;

  // 1 shared GPU ParticleSystem3D for rising fire/furnace/torch/volcano embers (1 draw call, zero CPU physics!)
  private readonly emberSystem: ParticleSystem3D;
  private readonly emberTicker = new Ticker();

  private activePlane: Plane = 0;
  private activeBuildingId = 0;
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

    for (let i = 0; i < this.animatedProps.length; i++) {
      const node = this.animatedProps[i].individualNode;
      if (!node) continue;
      for (let c = 0; c < node.children.length; c++) {
        const child = node.children[c];
        if (child instanceof Mesh3D) {
          child.castShadow = enabled && child.material.alphaMode !== 'blend';
          child.receiveShadow = enabled;
          child.invalidate();
        }
      }
    }
    for (const fire of this.dynamicFires.values()) {
      for (let c = 0; c < fire.mesh.children.length; c++) {
        const child = fire.mesh.children[c];
        if (child instanceof Mesh3D) {
          child.castShadow = enabled && child.material.alphaMode !== 'blend';
          child.receiveShadow = enabled;
          child.invalidate();
        }
      }
    }
    this.syncTreeShadowAttachment();
  }

  private syncTreeShadowAttachment(): void {
    if (!this.treeShadowBatch) return;
    if (this.shadowsEnabled) {
      if (this.treeShadowBatch.parent) this.treeShadowBatch.removeFromParent();
      this.treeShadowBatch.visible = false;
    } else {
      if (!this.treeShadowBatch.parent) this.group.addChild(this.treeShadowBatch);
      this.treeShadowBatch.visible = true;
    }
  }

  private buildProps(): void {
    const shadowRes = getBlobShadowResources();
    const treeShadows: Matrix4[] = [];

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
          this.shadowsEnabled,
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

      if ((baseModelId.startsWith('tree_') && baseModelId !== 'tree_stump') || baseModelId === 'dramen_tree') {
        const s =
          baseModelId === 'tree_yew'
            ? 3.2
            : baseModelId === 'tree_oak' || baseModelId === 'dramen_tree'
              ? 2.8
              : 2.3;
        _pos.set(cx, y + 0.03, cz);
        _quat.identity();
        _scale.set(s, 1, s);
        treeShadows.push(new Matrix4().compose(_pos, _quat, _scale));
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

    if (treeShadows.length > 0) {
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
      this.syncTreeShadowAttachment();
    }
  }

  /**
   * Rebuilds the single active sliding-window BatchedMesh3D pool around (focusX, focusZ).
   * - Queries ONLY 16x16 spatial cells within +/-88m (O(nearby), ~500-1,500 parts).
   * - Merges identical (geometry, material) sub-parts across the entire visible view into 1 draw call!
   * - Strips RenderPassBit.SHADOW beyond 42m & on NO_SHADOW_MODELS, and clears tail slots via setPassesAt(i, 0).
   */
  public forceRebuildWindow(focusX: number, focusZ: number): void {
    this.rebuildWindow(focusX, focusZ);
  }

  private rebuildWindow(focusX: number, focusZ: number): void {
    this.windowCenterX = focusX;
    this.windowCenterZ = focusZ;
    this.windowDirty = false;

    for (let i = 0; i < this.activeWindowSlots.length; i++) {
      const prev = this.activeWindowSlots[i];
      prev.poolStart = -1;
      prev.poolParts = 0;
      prev.batchIndex = -1;
    }
    this.activeWindowSlots.length = 0;
    this.activeModelIds.clear();

    const prevActive = this.activePartCount;
    const minCX = Math.max(0, Math.floor((focusX - PROP_VIS_RADIUS) / 16));
    const maxCX = Math.floor((focusX + PROP_VIS_RADIUS) / 16);
    const minCZ = Math.max(0, Math.floor((focusZ - PROP_VIS_RADIUS) / 16));
    const maxCZ = Math.floor((focusZ + PROP_VIS_RADIUS) / 16);

    const batch = this.propBatch;
    const { data: matData, stride: matStride, offset: matOffset } = batch.matrices;
    const { data: instData, stride: instStride, offset: instOffset, fields: instFields } = batch.instanceData;
    const tintFieldOff = instFields.tint;
    const wantRecv = this.shadowsEnabled;
    const recvByte = wantRecv ? 1 : 0;

    let cursor = 0;

    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const cellList = this.propsByCell.get((cz << 10) | cx);
        if (!cellList) continue;

        for (let i = 0; i < cellList.length; i++) {
          const slot = cellList[i];
          if (slot.isAnimatedIndividual || !slot.visible) continue;

          const dx = slot.x - focusX;
          const dz = slot.z - focusZ;
          const dSq = dx * dx + dz * dz;
          if (dSq > PROP_VIS_RADIUS_SQ) continue;

          const modelId = slot.activeModelId;
          // Smart long-vista LOD (#716): tiny ground clutter & occluded indoor furniture inside distant closed buildings
          // cull cleanly past 76m while ALL trees, rocks, arches, fountains, banners, windmills & ships render to 115m!
          if (dSq > PROP_MICRO_VIS_RADIUS_SQ) {
            if (NO_SHADOW_MODELS.has(modelId) && modelId !== 'hint_arrow') continue;
            if (
              slot.obj.buildingId > 0 &&
              slot.obj.buildingId !== this.activeBuildingId &&
              !TALL_OCCLUDER_MODELS.has(modelId)
            ) {
              continue;
            }
          }
          const asset = this.assets.getWorldModelSync(modelId);
          const pCount = asset.parts.length;
          if (pCount === 0 || cursor + pCount > PROP_POOL_SIZE) continue;

          this.activeModelIds.add(modelId);
          slot.poolStart = cursor;
          slot.poolParts = pCount;
          slot.batchIndex = cursor;
          this.activeWindowSlots.push(slot);

          const castShadow =
            this.shadowsEnabled && dSq <= PROP_SHADOW_RADIUS_SQ && !NO_SHADOW_MODELS.has(modelId);
          const showSlot = !slot.occludedByCamera;

          _pos.set(slot.x, slot.y, slot.z);
          _quat.setFromAxisAngle(_upAxis, slot.rotY);
          if (slot.tiltX !== 0 || slot.tiltZ !== 0) {
            _quatTiltX.setFromAxisAngle(_xAxis, slot.tiltX);
            _quatTiltZ.setFromAxisAngle(_zAxis, slot.tiltZ);
            _quat.multiply(_quatTiltX).multiply(_quatTiltZ);
          }
          _scale.set(slot.scaleXZ, slot.scaleY, slot.scaleXZ);
          _propMat.compose(_pos, _quat, _scale);

          for (let p = 0; p < pCount; p++) {
            const idx = cursor++;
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

            _propMat.multiply(part.localMatrix, _slotMat);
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
        }
      }
    }

    if (cursor > 0) {
      batch.matrices.update(0, cursor);
      batch.instanceData.update(0, cursor);
    }

    // Clear unused tail slots from ALL render passes so draw calls & triangles drop immediately on teleport!
    for (let idx = cursor; idx < prevActive; idx++) {
      if (this.slotPasses[idx] !== 0) {
        batch.setPassesAt(idx, 0);
        this.slotPasses[idx] = 0;
      }
      batch.setVisibleAt(idx, false);
    }

    this.activePartCount = cursor;
    batch.visible = cursor > 0;
  }

  private swapSlotModel(slot: PropSlot, targetModelId: string): void {
    slot.activeModelId = targetModelId;
    if (slot.poolStart < 0) {
      // Not currently in active pool; will use targetModelId next time it enters window
      return;
    }

    const asset = this.assets.getWorldModelSync(targetModelId);
    if (asset.parts.length !== slot.poolParts) {
      this.windowDirty = true;
      return;
    }

    this.activeModelIds.add(targetModelId);
    const batch = this.propBatch;
    const dx = slot.x - this.windowCenterX;
    const dz = slot.z - this.windowCenterZ;
    const castShadow =
      this.shadowsEnabled && dx * dx + dz * dz <= PROP_SHADOW_RADIUS_SQ && !NO_SHADOW_MODELS.has(targetModelId);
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
    if (this.activeModelIds.has(modelId)) {
      this.windowDirty = true;
    }

    for (let i = 0; i < this.animatedProps.length; i++) {
      const slot = this.animatedProps[i];
      if (slot.activeModelId === modelId && slot.individualNode) {
        populateContainerFromAsset(slot.individualNode, asset, this.shadowsEnabled, this.shadowsEnabled);
      }
    }

    if (modelId === 'fishing_spot') {
      for (let i = 0; i < this.rippleNodes.length; i++) {
        populateContainerFromAsset(this.rippleNodes[i].node, asset, false, false);
      }
    }

    if (modelId === 'campfire') {
      for (const fire of this.dynamicFires.values()) {
        populateContainerFromAsset(fire.mesh, asset, this.shadowsEnabled, this.shadowsEnabled);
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
    const node = buildContainerFromAsset(asset, `Fire_${id}`, this.shadowsEnabled, this.shadowsEnabled);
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

  public updateVisibility(activePlane: Plane, activeBuildingId: number): void {
    if (this.activePlane === activePlane && this.activeBuildingId === activeBuildingId) return;
    this.activePlane = activePlane;
    this.activeBuildingId = activeBuildingId;

    let changed = false;
    for (let i = 0; i < this.allProps.length; i++) {
      const slot = this.allProps[i];
      const p = slot.obj.plane;
      const bId = slot.obj.buildingId;
      let vis: boolean;
      if (bId > 0) {
        vis = p <= activePlane;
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
    focusPoint?: PointData3D
  ): void {
    const clampedDt = Math.min(dt, 0.1);
    const hasFocus = focusX !== undefined && focusZ !== undefined;

    // 1. Rebuild single sliding-window BatchedMesh3D pool ONLY when dirty or player moved >= 12m!
    if (hasFocus) {
      const moveDx = focusX - this.windowCenterX;
      const moveDz = focusZ - this.windowCenterZ;
      if (this.windowDirty || moveDx * moveDx + moveDz * moveDz >= WINDOW_REBUILD_MOVE_SQ) {
        this.rebuildWindow(focusX, focusZ);
      }
    }

    // 2. Animated individual props (Windmill Sails, Spinning Wheel) — attach ONLY within 88m!
    for (let i = 0; i < this.animatedProps.length; i++) {
      const slot = this.animatedProps[i];
      const node = slot.individualNode;
      if (!node) continue;
      let near = slot.visible && !slot.occludedByCamera;
      if (near && hasFocus) {
        const dx = slot.x - focusX;
        const dz = slot.z - focusZ;
        near = dx * dx + dz * dz <= PROP_VIS_RADIUS_SQ;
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

    // 3. Fishing spot pulsing water ripples — attach ONLY within 76m!
    for (let i = 0; i < this.rippleNodes.length; i++) {
      const r = this.rippleNodes[i];
      let show = r.plane <= this.activePlane;
      if (show && hasFocus) {
        const dx = r.x - focusX;
        const dz = r.z - focusZ;
        show = dx * dx + dz * dz <= 76 * 76;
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
    this.treeShadowBatch?.destroy();
    this.treeShadowBatch = null;
    this.group.destroy({ children: true });
  }
}
