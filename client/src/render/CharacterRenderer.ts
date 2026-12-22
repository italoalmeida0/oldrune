// PixiJS 3D (@pixi/3d) HDOS PBR + 2007 OSRS Rigged Character Renderer, Equipment Bone-Socketing,
// 29-Clip Animation Cross-Fader, 256-Player Hybrid 60 FPS LOD
// (18 Tier-1 BonePit Auto-Instanced Model3D Rigs + 256x7 Tier-2 GPU-Culled BatchedMesh3D w/ osrsInstanceTintBit),
// 2-Tile L-Curve 600ms Run Interpolation & Single-Renderer Offscreen View3D Makeover Preview Controller!

import {
  AmbientLight,
  BatchedMesh3D,
  Container3D,
  CylinderGeometry,
  DirectionalLight,
  Geometry3D,
  Material3D,
  Matrix4,
  Mesh3D,
  Model3D,
  Quaternion,
  RenderPassBit,
  Vector3,
} from '@pixi/3d';
import type { ShaderBit } from '@pixi/3d';
import {
  AnimId,
  DEFAULT_APPEARANCE,
  EquipmentSlot,
  FEET_COLORS,
  HAIR_COLORS,
  HAIR_STYLE_NAMES,
  LEGS_COLORS,
  METAL_TIER_COLORS,
  Plane,
  PlayerAppearance,
  PlayerPublicState,
  SKIN_COLORS,
  TICK_MS,
  TORSO_COLORS,
  VISIBLE_EQUIP_SLOTS,
  WorldMapData,
  canStep,
  getItemByNumericId,
  getTileHeight,
} from '../../../shared/index.js';
import { AssetLoader, EquipmentMeshAsset } from './AssetLoader.js';
import type { SceneManager } from './SceneManager.js';
import {
  BoneSocketRig,
  ClipCrossFader,
  buffersToGeometry3D,
  createBoneSocketRig,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  getBlobShadowResources,
  hexToLinearTuple,
  hexToRgbNumber,
  mergeRawBuffers,
  syncBoneSockets,
  transformRawBuffers,
} from './materials.js';

const MAX_TIER1_PLAYERS = 18;
const MAX_TIER1_SWAPS_PER_FRAME = 3;
const MAX_TIER2_PLAYERS = 256;
const MAX_TRACKED_PLAYERS = 256;
const MAX_EQUIP_MAT_CACHE = 512;
const MAX_BODY_MAT_CACHE = 1024;
const CROSSFADE_SEC = 0.12;
const WALK_START_CROSSFADE_SEC = 0.06;
const WEAPON_RESET_CROSSFADE_SEC = 0.1;
const WALK_ANIM_SPEED = 1.05; // Stride-matched upright relaxed walk tempo (1 tile / 0.6s; NEVER slowed-down run!)
const RUN_ANIM_SPEED = 1.0; // Energetic 2-tile/tick sprint tempo!
const WALK_ANIM_GRACE_T = 1.42; // ~250ms jitter grace past tick so 200-300ms RTT + ±50ms jitter never flaps walk/run -> idle
const C0_CONTINUITY_MAX_DIST = 1.25;
const ANTICIPATION_MAX_LEAD_TILES = 0.65;
const ANTICIPATION_EXPIRE_MS = 1250; // Covers 300ms RTT + 600ms server tick + ±50ms jitter cleanly!
const ERR_DECAY_RATE = 14; // Exponential residual error decay (~140ms half-life -> zero hard snaps!)
const MAX_ABSORB_ERR_TILES = 2.4;
const TIER2_PARTS_PER_PLAYER = 7; // 0:Body, 1:Limbs, 2:Cape, 3:Helm, 4:Weapon, 5:Shield, 6:BlobShadow
const SPECTATOR_GHOST_ALPHA = 0.36;
const SPECTATOR_HOVER_OFFSET_Y = 0.35;
const SPECTATOR_MAX_FLY_Y_CLAMP = 45;

type SpectatorPlayerState = PlayerPublicState & { spectator?: boolean; flyY?: number };

const TORSO_STYLE_MESHES: readonly (string | null)[] = [
  null, // 0: Tunic (base Body_Torso + Body_Arms)
  'torso_vest', // 1: Vest (sleeveless doublet + bare skin Body_Arms)
  'torso_shirt', // 2: Shirt (collared tunic-shirt + lighter sleeves)
  'torso_jerkin', // 3: Jerkin (belted adventurer jerkin + darker leather sleeves)
];

const LEGS_STYLE_MESHES: readonly (string | null)[] = [
  null, // 0: Trousers (base Body_Legs)
  'legs_flared', // 1: Flared trousers
  'legs_breeches', // 2: Renaissance breeches
  'legs_skirt', // 3: Knee-length pleated medieval skirt/kilt
];

// Wave 20/21: 17 armature-skinned Wear_* sub-meshes built directly inside human_base.glb!
const BODY_WEAR_MESH: Readonly<Record<string, string>> = {
  armor_platebody: 'Wear_Platebody',
  armor_chainbody: 'Wear_Chainbody',
  armor_dhide: 'Wear_Dhide',
  armor_leather_body: 'Wear_Dhide',
  robe_top: 'Wear_RobeTop',
  torso_vest: 'Wear_TorsoVest',
  torso_shirt: 'Wear_TorsoShirt',
  torso_jerkin: 'Wear_TorsoJerkin',
};

const LEGS_WEAR_MESH: Readonly<Record<string, string>> = {
  armor_platelegs: 'Wear_Platelegs',
  armor_leather_chaps: 'Wear_Platelegs',
  robe_bottom: 'Wear_RobeBottom',
  legs_skirt: 'Wear_LegsSkirt',
  legs_flared: 'Wear_LegsFlared',
  legs_breeches: 'Wear_LegsBreeches',
};

const FEET_WEAR_MESH: Readonly<Record<string, string>> = {
  boots_fancy: 'Wear_BootsFancy',
  boots_fighting: 'Wear_BootsFighting',
};

const CAPE_WEAR_MESH: Readonly<Record<string, string>> = {
  cape_classic: 'Wear_CapeClassic',
  cape_skill: 'Wear_CapeSkill',
  cape_fire: 'Wear_CapeFire',
};

// Sleeveless torso garments keep bare skin Body_Arms visible (zero floating hands!)
const SLEEVELESS_BODY_WEAR = new Set<string>(['Wear_TorsoVest']);

// Knee-length skirts keep bare lower-leg Body_Legs visible below the hem
const SHIN_EXPOSED_LEGS_WEAR = new Set<string>(['Wear_LegsSkirt']);

// Vertex-colored wearables (Stronghold boots + molten Fire Cape) whose multi-color vertex paint must NOT be flat-tinted over
const VERTEX_COLORED_WEAR = new Set<string>(['Wear_BootsFancy', 'Wear_BootsFighting', 'Wear_CapeFire']);

function adjustHexLuminance(hex: string, scale: number, add: number): string {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return hex;
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return hex;
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 0xff) * scale + add)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 0xff) * scale + add)));
  const b = Math.max(0, Math.min(255, Math.round((n & 0xff) * scale + add)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export type TickFrameSource = 'self' | 'sector' | 'full';
export type HomeTeleportPhase = 'draw' | 'read' | 'rise' | 'clear';
export type HomeTeleportPhaseCallback = (
  entityId: number,
  wx: number,
  wy: number,
  wz: number,
  phase: HomeTeleportPhase,
  yaw?: number
) => void;

const HOME_TP_PHASE_BY_ANIM: Readonly<Record<string, 'draw' | 'read' | 'rise'>> = {
  home_tp_draw: 'draw',
  home_tp_read: 'read',
  home_tp_rise: 'rise',
};

/**
 * Dual-backend (WGSL + GLSL ES 3.0) per-instance PBR tint + metallic-mask ShaderBit for Tier-2 crowds!
 * Fixes HDR IBL white-wash by recomputing `fresnelF0` AFTER tinting `albedo`, and packs per-slot
 * metallicness into `instance.tint.a` (1.0 = gleaming metal Bronze..Dragon, 0.0 = matte cloth/wood/leather!).
 */
const tier2PbrInstanceTintBit: ShaderBit = {
  name: 'osrsTier2PbrInstanceTint',
  bindings: { instance: { tint: 'vec4<f32>' } },
  gpu: {
    fragment: {
      material: /* wgsl */ `{
  albedo *= instance.tint.rgb;
  let metalMask = clamp(instance.tint.a, 0.0, 1.0);
  metallic *= metalMask;
  roughness = mix(0.84, roughness, metalMask);
  fresnelF0 = mix(vec3<f32>(0.04), albedo, metallic);
}`,
    },
  },
  gl: {
    fragment: {
      material: /* glsl */ `{
  albedo *= instance.tint.rgb;
  float metalMask = clamp(instance.tint.a, 0.0, 1.0);
  metallic *= metalMask;
  roughness = mix(0.84, roughness, metalMask);
  fresnelF0 = mix(vec3(0.04), albedo, metallic);
}`,
    },
  },
};

const LOOPING_ANIMS = new Set<string>([
  'idle',
  'walk',
  'run',
  'woodcut',
  'mine',
  'fish_net',
  'fish_rod',
  'cook',
  'smith',
  'firemake',
  'stun',
  'climb_ladder',
  'spin_wheel',
  'fletch_craft',
]);

const CLIP_FALLBACKS: Record<string, string> = {
  drink_potion: 'eat',
  teleport_cast: 'attack_magic',
  spec_attack: 'attack_slash',
  fletch_craft: 'cook',
  open_interact: 'pickpocket',
  emote_yes: 'emote_bow',
  emote_shrug: 'emote_wave',
  emote_think: 'emote_bow',
  emote_angry: 'emote_jump',
  emote_laugh: 'emote_cheer',
  emote_cry: 'emote_bow',
  emote_salute: 'emote_cheer',
  home_tp_draw: 'pray',
  home_tp_read: 'pray',
  home_tp_rise: 'teleport_cast',
};

const TWO_HANDED_WEAPON_MESHES = new Set<string>([
  'wpn_2h',
  'wpn_godsword',
  'wpn_dharok_axe',
  'wpn_granite_maul',
]);

const HIGH_PRIORITY_ONESHOT_PREFIXES = [
  'attack_',
  'spec_',
  'eat',
  'drink_',
  'bury',
  'dig_',
  'pray',
  'teleport_',
  'emote_',
];

function isHighPriorityOneShot(clip: string): boolean {
  for (let i = 0; i < HIGH_PRIORITY_ONESHOT_PREFIXES.length; i++) {
    if (clip.startsWith(HIGH_PRIORITY_ONESHOT_PREFIXES[i])) return true;
  }
  return false;
}

const SKILLING_TEMP_TOOL: Record<string, string> = {
  woodcut: 'wpn_axe',
  mine: 'wpn_pickaxe',
  smith: 'wpn_hammer',
  fish_net: 'wpn_net',
  fish_rod: 'wpn_rod',
  dig_spade: 'wpn_spade',
  fletch_craft: 'wpn_knife',
};

const TOOL_METAL_TIER_HEX: Readonly<Record<string, string>> = {
  bronze: '#B0743A',
  iron: '#8E98A4',
  steel: '#BCC4CE',
  black: '#3C3E44',
  mithril: '#5668A6',
  adamant: '#4A8054',
  rune: '#43A6B8',
  dragon: '#A62020',
};

const TEMP_TOOL_VISUALS: Record<string, { hex: string; metallic: boolean; metalTier?: string }> = {
  wpn_axe: { hex: '#B0743A', metallic: true, metalTier: 'bronze' }, // Starter/Tutorial Bronze axe default!
  wpn_pickaxe: { hex: '#B0743A', metallic: true, metalTier: 'bronze' }, // Starter/Tutorial Bronze pickaxe default!
  wpn_hammer: { hex: '#7A828C', metallic: true, metalTier: 'iron' },
  wpn_knife: { hex: '#98A2AE', metallic: true, metalTier: 'iron' },
  wpn_dagger: { hex: '#98A2AE', metallic: true, metalTier: 'iron' },
  wpn_spade: { hex: '#9BA4B0', metallic: true, metalTier: 'iron' },
  wpn_rod: { hex: '#8B5A2B', metallic: false },
  wpn_net: { hex: '#C6B38E', metallic: false },
};

const _tmpPos = new Vector3();
const _tmpQuat = new Quaternion();
const _tmpQuatTilt = new Quaternion();
const _tmpScale = new Vector3();
const _tmpMat = new Matrix4();
const _upAxis = new Vector3(0, 1, 0);
const _rightAxis = new Vector3(1, 0, 0);
const _linTint: [number, number, number] = [1, 1, 1];

/** Shortest-path angle lerp in radians */
function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/** Map OSRS 0..255 quantized facing (0=S/+Z, 64=W/-X, 128=N/-Z, 192=E/+X) to right-handed Y-up rotation.y */
export function osrsFacingToYaw(facing: number): number {
  return -((facing & 0xff) / 256) * Math.PI * 2;
}

function appearanceKey(a: PlayerAppearance): string {
  return `${a.gender}:${a.hairStyle}:${a.beardStyle}:${a.torsoStyle}:${a.legsStyle}:${a.skinColor}:${a.hairColor}:${a.torsoColor}:${a.legsColor}:${a.feetColor}`;
}

function equipKey(eq: Partial<Record<EquipmentSlot, number>>, tempTool: string, tempToolTint = ''): string {
  return `${eq.head ?? 0}:${eq.cape ?? 0}:${eq.neck ?? 0}:${eq.weapon ?? 0}:${eq.body ?? 0}:${eq.shield ?? 0}:${eq.legs ?? 0}:${eq.hands ?? 0}:${eq.feet ?? 0}:${tempTool}:${tempToolTint}`;
}

const EQUIP_MESH_ALIASES: Record<string, string> = {
  wpn_2h_sword: 'wpn_2h',
  helm_cowl: 'coif_leather',
  armor_leather_body: 'armor_dhide',
  armor_leather_chaps: 'armor_platelegs',
};

function resolveEquipMeshId(meshId?: string): string | undefined {
  if (!meshId) return undefined;
  return EQUIP_MESH_ALIASES[meshId] ?? meshId;
}

function isMetallicEquipment(metalTier: string, meshId?: string, itemId?: string): boolean {
  const resolved = resolveEquipMeshId(meshId);
  if (
    resolved === 'tiara_rc' ||
    resolved === 'boots_fighting' ||
    resolved === 'wpn_skull_sceptre' ||
    resolved === 'wpn_dds' ||
    resolved === 'wpn_dharok_axe' ||
    resolved === 'wpn_godsword' ||
    resolved === 'wpn_dragon_claws' ||
    resolved === 'wpn_dragon_claws_l' ||
    resolved === 'wpn_dark_bow' ||
    resolved === 'helm_slayer' ||
    resolved === 'shield_defender' ||
    resolved === 'shield_dfs' ||
    resolved === 'shield_obsidian' ||
    (resolved === 'helm_barrows' && metalTier !== 'wood') ||
    resolved === 'amulet'
  ) {
    return true;
  }
  if (
    resolved &&
    (resolved.startsWith('cape_') ||
      resolved.startsWith('hat_') ||
      resolved.startsWith('coif_') ||
      resolved.startsWith('robe_') ||
      resolved.startsWith('armor_dhide') ||
      resolved.startsWith('boots_fancy') ||
      resolved.startsWith('wpn_bow') ||
      resolved.startsWith('wpn_shortbow') ||
      resolved.startsWith('wpn_longbow') ||
      resolved.startsWith('wpn_staff') ||
      resolved.startsWith('wpn_club') ||
      resolved === 'wpn_abyssal_whip' ||
      resolved === 'wpn_granite_maul')
  ) {
    return false;
  }
  // Ahrim's robes & Karil's studded leathers share the 'barrows' tier but are cloth/leather (matte!)
  if (itemId && (itemId.startsWith('ahrims_') || itemId.startsWith('karils_'))) {
    return false;
  }
  const isMetalTier =
    metalTier === 'bronze' ||
    metalTier === 'iron' ||
    metalTier === 'steel' ||
    metalTier === 'black' ||
    metalTier === 'mithril' ||
    metalTier === 'adamant' ||
    metalTier === 'rune' ||
    metalTier === 'dragon' ||
    metalTier === 'gold' ||
    metalTier === 'silver' ||
    metalTier === 'barrows' ||
    metalTier === 'bandos' ||
    metalTier === 'godsword' ||
    metalTier === 'tzhaar' ||
    metalTier === 'obsidian';
  return isMetalTier;
}

interface Tier2EquipVisual {
  hex: string;
  metallic: boolean;
}

function resolveEquipVisual(numId?: number): Tier2EquipVisual | null {
  if (!numId) return null;
  const it = getItemByNumericId(numId);
  if (!it) return null;
  const hex = it.colorHex ?? METAL_TIER_COLORS[it.metalTier] ?? '#7D8490';
  return {
    hex,
    metallic: isMetallicEquipment(it.metalTier, it.equipMeshId, it.id),
  };
}

function isBowWeaponNumId(numId?: number): boolean {
  if (!numId) return false;
  const it = getItemByNumericId(numId);
  const meshId = resolveEquipMeshId(it?.equipMeshId);
  return meshId === 'wpn_shortbow' || meshId === 'wpn_longbow' || meshId === 'wpn_dark_bow';
}

interface VisibleCandidateSlot {
  tracked: TrackedPlayerVisual;
  sortMetric: number;
}

function compareVisibleCandidates(a: VisibleCandidateSlot, b: VisibleCandidateSlot): number {
  return a.sortMetric - b.sortMetric;
}

interface AttachedEquipEntry {
  mesh: Mesh3D;
  equipId: string;
  sharedMat: boolean;
  opaqueMat: Material3D;
}

interface Tier1RigInstance {
  container: Container3D;
  modelRoot: Container3D;
  model: Model3D | null;
  shadowMesh: Mesh3D | null;
  fader: ClipCrossFader | null;
  boneSockets: BoneSocketRig | null;
  bodyMeshes: Map<string, Mesh3D>;
  baseBodyMaterials: Map<string, Material3D>;
  opaqueBodyMaterials: Map<string, Material3D>;
  wearMeshes: Map<string, Mesh3D>;
  baseWearMaterials: Map<string, Material3D>;
  opaqueWearMaterials: Map<string, Material3D>;
  attachedMeshes: Map<string, AttachedEquipEntry>;
  currentAnim: string;
  oneShotPlaying: boolean;
  oneShotRemaining: number;
  oneShotDuration: number;
  twoHandCarryBlend: number;
  capeBillowAngle: number;
  capeClearanceExtra: boolean;
  lastAppearanceKey: string;
  lastEquipKey: string;
  spectatorGhostApplied: boolean;
  assignedPlayerId: number | null;
}

export interface TrackedPlayerVisual {
  state: PlayerPublicState;
  // Interpolation state
  prevX: number;
  prevZ: number;
  midX: number;
  midZ: number;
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
  ran: boolean;
  plane: Plane;
  tickStartMs: number;
  // Interpolated world coordinates
  worldX: number;
  worldY: number;
  worldZ: number;
  currentYaw: number;
  targetYaw: number;
  isMoving: boolean;
  lastAnimSeq: number;
  lastAnimId: AnimId;
  pendingOneShot: AnimId | null;
  activeHomeTpPhase: 'draw' | 'read' | 'rise' | null;
  pendingHomeTpRestart: boolean;
  lastWeaponId: number;
  lastShieldId: number;
  pendingWeaponReset: boolean;
  lastSeenTick: number;
  lastHp: number;
  hitFlinchTimer: number;
  // LOD tier
  tier: 0 | 1 | 2; // 0 = hidden (other plane / offscreen), 1 = rigged, 2 = instanced
  rig: Tier1RigInstance | null;
  torsoTintHex: string;
  torsoIsMetal: boolean;
  capeTintHex: string | null;
  helmTintHex: string | null;
  helmIsMetal: boolean;
  weaponTintHex: string | null;
  weaponIsMetal: boolean;
  shieldTintHex: string | null;
  shieldIsMetal: boolean;
  // Known tool metal tiers remembered when wielding an axe/pickaxe (so inventory skilling preserves real tier!)
  knownAxeTier?: { hex: string; tier: string };
  knownPickaxeTier?: { hex: string; tier: string };
  // Combat HP bar persistence
  lastCombatMs: number;
}

interface LocalWalkAnticipation {
  originTileX: number;
  originTileZ: number;
  startVisX: number;
  startVisZ: number;
  stepTileX: number;
  stepTileZ: number;
  destTileX: number;
  destTileZ: number;
  startedMs: number;
  preferRun: boolean;
  canAdvancePos: boolean;
}

export interface MakeoverPreviewController {
  updateAppearance(appearance: PlayerAppearance): void;
  setYaw(yawRad: number): void;
  rotateBy(deltaRad: number): void;
  setAutoRotate(enabled: boolean): void;
  resize(width?: number, height?: number): void;
  dispose(): void;
}

export class CharacterRenderer {
  public readonly group = new Container3D({ label: 'HDOS_Players' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;
  private readonly sceneManager?: SceneManager;

  private readonly players = new Map<number, TrackedPlayerVisual>();
  private readonly rigPool: Tier1RigInstance[] = [];
  private readonly bodyMatCache = new Map<string, Material3D>();
  private readonly equipMatCache = new Map<string, Material3D>();
  private readonly spectatorGhostMatCache = new Map<Material3D, Material3D>();
  private readonly visibleCandidatesBuf: VisibleCandidateSlot[] = [];
  private readonly candidateSlotPool: VisibleCandidateSlot[] = [];
  private selfId = 0;
  private activePlane: Plane = 0;
  private lastFrameTier1Swaps = 0;
  private lastSelfRan = true;
  private localAnticipation: LocalWalkAnticipation | null = null;
  // Admin Spectator translucent ghost-fly override (synced from GameRenderer or self tick payload!)
  private selfSpectatorOverride: boolean | null = null;
  private selfSpectatorFlyY = 0;
  private selfSpectatorPose: { worldX: number; worldZ: number; yaw?: number } | null = null;
  // Optional self inventory skilling tool tiers (e.g. Bronze..Dragon axe/pickaxe when not wielded in hand)
  private selfAxeTier: { hex: string; tier: string } | null = null;
  private selfPickaxeTier: { hex: string; tier: string } | null = null;
  // Adaptive server tick cadence & jitter EMA (silky movement at 200-300ms RTT + ±50ms jitter!)
  private lastCadenceTick = -1;
  private lastCadenceMs = 0;
  private emaTickMs = TICK_MS;
  private emaJitterMs = 0;

  // Tier-2 GPU-culled BatchedMesh3D for 256-player massive crowds (all 7 gear layers in ONE batch!)
  private readonly tier2Batch: BatchedMesh3D;
  private readonly tier2SlotVisible = new Uint8Array(MAX_TIER2_PLAYERS * TIER2_PARTS_PER_PLAYER);
  private readonly tier2BodyMat: Material3D;
  private readonly tier2LimbsMat: Material3D;
  private readonly tier2CapeMat: Material3D;
  private readonly tier2MetalMat: Material3D;
  private readonly tier2CapeGeo: Geometry3D;
  private readonly tier2HelmGeo: Geometry3D;
  private readonly tier2WeaponGeo: Geometry3D;
  private readonly tier2ShieldGeo: Geometry3D;
  private readonly proceduralSpadeAsset: EquipmentMeshAsset;

  private fireCapeMaterial: Material3D | null = null;
  private fireCapeWearMaterial: Material3D | null = null;
  public onHomeTeleportPhase: HomeTeleportPhaseCallback | null = null;
  private tier1Count = 0;
  private tier2Count = 0;
  private shadowsEnabled = true;
  private hideOtherPlayers = false;
  private disposed = false;
  private unsubAssets: (() => void) | null = null;

  constructor(worldMap: WorldMapData, assets: AssetLoader, sceneManager?: SceneManager) {
    this.worldMap = worldMap;
    this.assets = assets;
    this.sceneManager = sceneManager;

    const human = this.assets.getHumanBase();
    const shadowRes = getBlobShadowResources();

    // Tier-2 crowd PBR materials with per-instance tinted fresnelF0 & per-slot metallic mask!
    this.tier2BodyMat = createHdosPbrMaterial({
      label: 'Players_Tier2_Body',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metallic: 0.5,
      extraBits: [tier2PbrInstanceTintBit],
    });
    this.tier2LimbsMat = createHdosPbrMaterial({
      label: 'Players_Tier2_Limbs',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.84,
      metallic: 0.0,
    });
    this.tier2CapeMat = createHdosPbrMaterial({
      label: 'Players_Tier2_Cape',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.86,
      metallic: 0.0,
      doubleSided: true,
      extraBits: [tier2PbrInstanceTintBit],
    });
    this.tier2MetalMat = createHdosPbrMaterial({
      label: 'Players_Tier2_Gear',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.4,
      metallic: 0.54,
      extraBits: [tier2PbrInstanceTintBit],
    });

    // Sleek pre-baked Tier-2 silhouette parity gear geometries with vertical AO shading!
    // 1. Draped flared cape (trailing gently backward from shoulders, never a flat vertical board)
    this.tier2CapeGeo = buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.16,
        radiusBottom: 0.23,
        height: 0.82,
        radialSegments: 6,
        sx: 1.0,
        sy: 1.0,
        sz: 0.14,
        rx: 0.12,
        ty: 0.96,
        tz: -0.22,
        hex: '#E2E2E2',
        topLift: 0.08,
        bottomDarken: 0.26,
      })
    );

    // 2. Rounded medieval full-helm dome + visor + subtle crest (never a flat marshmallow cylinder)
    const helmCrown = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.085,
      radiusBottom: 0.146,
      height: 0.11,
      radialSegments: 8,
      ty: 1.66,
      hex: '#E4E4E4',
      topLift: 0.08,
      bottomDarken: 0.14,
    });
    const helmVisor = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.146,
      radiusBottom: 0.13,
      height: 0.15,
      radialSegments: 8,
      ty: 1.535,
      hex: '#D4D4D4',
      topLift: 0.05,
      bottomDarken: 0.24,
    });
    const helmCrest = createPrimitiveBuffers('cube', {
      width: 0.032,
      height: 0.048,
      depth: 0.18,
      ty: 1.71,
      hex: '#CCCCCC',
      topLift: 0.08,
      bottomDarken: 0.2,
    });
    this.tier2HelmGeo = buffersToGeometry3D(mergeRawBuffers([helmCrown, helmVisor, helmCrest]));

    // 3. Sleek tapered sword blade + crossguard + dark grip (never a boxy popsicle stick)
    const wpnBlade = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.008,
      radiusBottom: 0.036,
      height: 0.56,
      radialSegments: 4,
      sx: 0.62,
      sy: 1.0,
      sz: 1.32,
      ty: 0.32,
      hex: '#E0E0E0',
      topLift: 0.1,
      bottomDarken: 0.18,
    });
    const wpnGuard = createPrimitiveBuffers('cube', {
      width: 0.034,
      height: 0.03,
      depth: 0.135,
      ty: 0.04,
      hex: '#B4B4B4',
      topLift: 0.05,
      bottomDarken: 0.2,
    });
    const wpnGrip = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.016,
      radiusBottom: 0.019,
      height: 0.14,
      radialSegments: 5,
      ty: -0.04,
      hex: '#6A5846',
      topLift: 0.04,
      bottomDarken: 0.2,
    });
    const wpnMerged = mergeRawBuffers([wpnBlade, wpnGuard, wpnGrip]);
    transformRawBuffers(wpnMerged, { rx: 0.44, tx: -0.3, ty: 0.96, tz: 0.2 });
    this.tier2WeaponGeo = buffersToGeometry3D(wpnMerged);

    // 4. Tapered medieval kiteshield (angled upper body + pointed kite base, never a thick slab)
    const shdUpper = createPrimitiveBuffers('cube', {
      width: 0.044,
      height: 0.23,
      depth: 0.29,
      ty: 0.0,
      hex: '#DEDEDE',
      topLift: 0.08,
      bottomDarken: 0.14,
    });
    const shdLower = createPrimitiveBuffers('cone', {
      radius: 0.15,
      height: 0.25,
      radialSegments: 4,
      sx: 0.21,
      sy: 1.0,
      sz: 0.95,
      rx: Math.PI,
      ry: Math.PI * 0.25,
      ty: -0.235,
      hex: '#CECECE',
      topLift: 0.08,
      bottomDarken: 0.24,
    });
    const shdMerged = mergeRawBuffers([shdUpper, shdLower]);
    transformRawBuffers(shdMerged, { ry: -0.32, rz: 0.06, tx: 0.3, ty: 1.09, tz: 0.12 });
    this.tier2ShieldGeo = buffersToGeometry3D(shdMerged);

    // Sculpted procedural HDOS 3D Spade (oak T-handle + shaft + beveled steel blade pointing down along -Y!)
    const spadeCrossbar = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.022,
      radiusBottom: 0.022,
      height: 0.22,
      radialSegments: 6,
      rz: Math.PI * 0.5,
      ty: 0.54,
      hex: '#7A5029',
      topLift: 0.06,
      bottomDarken: 0.18,
    });
    const spadeShaft = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.021,
      radiusBottom: 0.024,
      height: 0.9,
      radialSegments: 6,
      ty: 0.09,
      hex: '#8C5E34',
      topLift: 0.05,
      bottomDarken: 0.16,
    });
    const spadeCollar = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.032,
      radiusBottom: 0.038,
      height: 0.1,
      radialSegments: 6,
      ty: -0.37,
      hex: '#8C96A2',
      topLift: 0.08,
      bottomDarken: 0.2,
    });
    const spadeBladeUpper = createPrimitiveBuffers('cube', {
      width: 0.24,
      height: 0.28,
      depth: 0.026,
      ty: -0.54,
      hex: '#A4AEB8',
      topLift: 0.08,
      bottomDarken: 0.22,
    });
    const spadeBladeTip = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.125,
      radiusBottom: 0.015,
      height: 0.16,
      radialSegments: 4,
      sx: 1.0,
      sy: 1.0,
      sz: 0.16,
      ry: Math.PI * 0.25,
      ty: -0.75,
      hex: '#929CA6',
      topLift: 0.06,
      bottomDarken: 0.24,
    });
    const spadeGeo = buffersToGeometry3D(
      mergeRawBuffers([spadeCrossbar, spadeShaft, spadeCollar, spadeBladeUpper, spadeBladeTip])
    );
    const spadeMat = createHdosPbrMaterial({
      label: 'Equip_Procedural_Spade',
      baseColor: 0xffffff,
      vertexColors: true,
      metallic: 0.22,
      roughness: 0.56,
      doubleSided: true,
    });
    this.proceduralSpadeAsset = {
      id: 'wpn_spade',
      geometry: spadeGeo,
      baseMaterial: spadeMat,
      socket: 'Weapon_R',
      tintable: false,
    };

    // Single BatchedMesh3D holding all 256 x 7 = 1,792 Tier-2 crowd slots!
    // Uses GPU compute culling on WebGPU and skips per-slot JS frustum checks on WebGL2!
    this.tier2Batch = new BatchedMesh3D({
      label: 'Players_Tier2_CrowdBatch',
      size: MAX_TIER2_PLAYERS * TIER2_PARTS_PER_PLAYER,
      cull: sceneManager?.isWebGPU ? 'gpu' : 'off',
      instanceData: {
        tint: { value: [1, 1, 1, 1], type: 'vec4<f32>' },
      },
      parent: this.group,
    });
    this.tier2Batch.visible = false;

    if (sceneManager) {
      void sceneManager.ready.then(() => {
        if (!this.disposed) {
          this.tier2Batch.cull = sceneManager.isWebGPU ? 'gpu' : 'off';
        }
      });
    }

    const bodyPassMask = this.shadowsEnabled ? RenderPassBit.OPAQUE | RenderPassBit.SHADOW : RenderPassBit.OPAQUE;
    const shadowPassMask = this.shadowsEnabled ? 0 : RenderPassBit.TRANSPARENT;

    for (let i = 0; i < MAX_TIER2_PLAYERS; i++) {
      const base = i * TIER2_PARTS_PER_PLAYER;

      // +0: Body
      this.tier2Batch.setGeometryAt(base + 0, human.tier2BodyGeometry);
      this.tier2Batch.setMaterialAt(base + 0, this.tier2BodyMat);
      this.tier2Batch.setPassesAt(base + 0, bodyPassMask);
      this.tier2Batch.items[base + 0].receiveShadow = this.shadowsEnabled;
      this.tier2Batch.setVisibleAt(base + 0, false);

      // +1: Limbs
      this.tier2Batch.setGeometryAt(base + 1, human.tier2HeadSkinGeometry);
      this.tier2Batch.setMaterialAt(base + 1, this.tier2LimbsMat);
      this.tier2Batch.setPassesAt(base + 1, bodyPassMask);
      this.tier2Batch.items[base + 1].receiveShadow = this.shadowsEnabled;
      this.tier2Batch.setVisibleAt(base + 1, false);

      // +2: Cape
      this.tier2Batch.setGeometryAt(base + 2, this.tier2CapeGeo);
      this.tier2Batch.setMaterialAt(base + 2, this.tier2CapeMat);
      this.tier2Batch.setPassesAt(base + 2, RenderPassBit.OPAQUE);
      this.tier2Batch.items[base + 2].receiveShadow = this.shadowsEnabled;
      this.tier2Batch.setVisibleAt(base + 2, false);

      // +3: Helm
      this.tier2Batch.setGeometryAt(base + 3, this.tier2HelmGeo);
      this.tier2Batch.setMaterialAt(base + 3, this.tier2MetalMat);
      this.tier2Batch.setPassesAt(base + 3, RenderPassBit.OPAQUE);
      this.tier2Batch.items[base + 3].receiveShadow = this.shadowsEnabled;
      this.tier2Batch.setVisibleAt(base + 3, false);

      // +4: Weapon
      this.tier2Batch.setGeometryAt(base + 4, this.tier2WeaponGeo);
      this.tier2Batch.setMaterialAt(base + 4, this.tier2MetalMat);
      this.tier2Batch.setPassesAt(base + 4, RenderPassBit.OPAQUE);
      this.tier2Batch.items[base + 4].receiveShadow = this.shadowsEnabled;
      this.tier2Batch.setVisibleAt(base + 4, false);

      // +5: Shield
      this.tier2Batch.setGeometryAt(base + 5, this.tier2ShieldGeo);
      this.tier2Batch.setMaterialAt(base + 5, this.tier2MetalMat);
      this.tier2Batch.setPassesAt(base + 5, RenderPassBit.OPAQUE);
      this.tier2Batch.items[base + 5].receiveShadow = this.shadowsEnabled;
      this.tier2Batch.setVisibleAt(base + 5, false);

      // +6: Blob Shadow (active only in classic_2007 when real directional shadows are off)
      this.tier2Batch.setGeometryAt(base + 6, shadowRes.geometry);
      this.tier2Batch.setMaterialAt(base + 6, shadowRes.material);
      this.tier2Batch.setPassesAt(base + 6, shadowPassMask);
      this.tier2Batch.items[base + 6].receiveShadow = false;
      this.tier2Batch.setVisibleAt(base + 6, false);
    }

    this.unsubAssets = this.assets.onCharacterAssetsLoaded(() => {
      this.rebuildRigPoolFromRealAssets();
    });
  }

  private setTier2SlotVisible(slot: number, visible: boolean): void {
    const flag = visible ? 1 : 0;
    if (this.tier2SlotVisible[slot] !== flag) {
      this.tier2SlotVisible[slot] = flag;
      this.tier2Batch.setVisibleAt(slot, visible);
    }
  }

  /**
   * When human_base.glb or equipment_pack.glb finishes async loading, hot-swap all Tier-1 rigs
   * and Tier-2 instanced geometries cleanly with ZERO visible pop or crash!
   */
  private rebuildRigPoolFromRealAssets(): void {
    const human = this.assets.getHumanBase();

    // Upgrade Tier-2 Body & Limbs geometries across all 256 crowd slots
    for (let i = 0; i < MAX_TIER2_PLAYERS; i++) {
      const base = i * TIER2_PARTS_PER_PLAYER;
      this.tier2Batch.setGeometryAt(base + 0, human.tier2BodyGeometry);
      this.tier2Batch.setGeometryAt(base + 1, human.tier2HeadSkinGeometry);
    }

    // Clear & destroy old cached body/equipment/ghost materials (real GLB PBR materials replace fallbacks)
    for (const mat of this.spectatorGhostMatCache.values()) {
      mat.destroy();
    }
    this.spectatorGhostMatCache.clear();
    for (const mat of this.bodyMatCache.values()) {
      mat.destroy();
    }
    this.bodyMatCache.clear();
    for (const mat of this.equipMatCache.values()) {
      mat.destroy();
    }
    this.equipMatCache.clear();
    this.fireCapeMaterial = null;
    this.fireCapeWearMaterial = null;

    // Upgrade existing pooled Tier-1 rigs
    for (let i = 0; i < this.rigPool.length; i++) {
      const oldRig = this.rigPool[i];
      const assignedId = oldRig.assignedPlayerId;
      this.destroyTier1Rig(oldRig, this.group);

      const fresh = this.createTier1Rig(this.group, true);
      fresh.assignedPlayerId = assignedId;
      this.rigPool[i] = fresh;

      if (assignedId !== null) {
        const tracked = this.players.get(assignedId);
        if (tracked) {
          tracked.rig = fresh;
          fresh.container.visible = tracked.tier === 1 && (!this.hideOtherPlayers || assignedId === this.selfId);
          fresh.container.position.set(tracked.worldX, tracked.worldY, tracked.worldZ);
          fresh.modelRoot.rotation.y = tracked.currentYaw;
          const isSpectatingSelf =
            assignedId === this.selfId &&
            (this.selfSpectatorOverride ?? Boolean((tracked.state as SpectatorPlayerState).spectator));
          this.syncRigAppearanceAndEquipment(fresh, tracked, isSpectatingSelf);
          this.playRigAnim(fresh, isSpectatingSelf ? 'idle' : tracked.state.dead ? 'death' : tracked.lastAnimId || 'idle', true);
          if (fresh.boneSockets) syncBoneSockets(fresh.boneSockets);
        }
      }
    }
  }

  private createTier1Rig(parent: Container3D, includeBlobShadow: boolean): Tier1RigInstance {
    const human = this.assets.getHumanBase();
    const container = new Container3D({ label: 'Tier1PlayerRig', visible: false, parent });

    let shadowMesh: Mesh3D | null = null;
    if (includeBlobShadow) {
      const shadowRes = getBlobShadowResources();
      shadowMesh = new Mesh3D({
        label: 'Player_BlobShadow',
        geometry: shadowRes.geometry,
        material: shadowRes.material,
        castShadow: false,
        receiveShadow: false,
        parent: container,
      });
      shadowMesh.position.y = 0.03;
      shadowMesh.scale.set(0.82, 1, 0.82);
      shadowMesh.visible = !this.shadowsEnabled;
    }

    const bodyMeshes = new Map<string, Mesh3D>();
    const baseBodyMaterials = new Map<string, Material3D>();
    const wearMeshes = new Map<string, Mesh3D>();
    const baseWearMaterials = new Map<string, Material3D>();
    let modelRoot: Container3D;
    let model: Model3D | null = null;
    let fader: ClipCrossFader | null = null;
    let boneSockets: BoneSocketRig | null = null;
    const initialShadows = includeBlobShadow && this.shadowsEnabled;

    if (human.source) {
      // Auto-instanced BonePit Model3D with all clips, 6 bone sockets & 14 skinned Wear_* meshes!
      model = new Model3D({
        label: 'HumanBaseModel',
        source: human.source,
        autoUpdate: false,
        castShadow: initialShadows,
        receiveShadow: initialShadows,
        parent: container,
      });
      modelRoot = model;
      boneSockets = createBoneSocketRig(model);
      fader = model.player ? new ClipCrossFader(model.player) : null;

      model.traverse((node) => {
        const lbl = node.label;
        if (!(node instanceof Mesh3D) || !lbl) return;
        if (lbl.startsWith('Body_')) {
          bodyMeshes.set(lbl, node);
          if (node.material instanceof Material3D) {
            baseBodyMaterials.set(lbl, node.material);
          }
        } else if (lbl.startsWith('Wear_')) {
          // Hidden by default -> 0 extra draw calls until equipped or selected in Makeover!
          node.visible = false;
          wearMeshes.set(lbl, node);
          if (node.material instanceof Material3D) {
            baseWearMaterials.set(lbl, node.material);
          }
        }
      });
    } else {
      // Instant procedural fallback until human_base.glb finishes loading
      const fbRoot = new Container3D({ label: 'HumanFallbackRoot', parent: container });
      const torsoMat = createHdosPbrMaterial({
        label: 'Fb_Body_Torso',
        baseColor: '#3A6E2F',
        vertexColors: true,
        roughness: 0.84,
      });
      const skinMat = createHdosPbrMaterial({
        label: 'Fb_Body_Skin',
        baseColor: '#FFFFFF',
        vertexColors: true,
        roughness: 0.84,
      });
      const torsoMesh = new Mesh3D({
        label: 'Body_Torso',
        geometry: human.tier2BodyGeometry,
        material: torsoMat,
        castShadow: initialShadows,
        receiveShadow: initialShadows,
        parent: fbRoot,
      });
      new Mesh3D({
        label: 'Fallback_HeadSkin',
        geometry: human.tier2HeadSkinGeometry,
        material: skinMat,
        castShadow: initialShadows,
        receiveShadow: initialShadows,
        parent: fbRoot,
      });
      bodyMeshes.set('Body_Torso', torsoMesh);
      baseBodyMaterials.set('Body_Torso', torsoMat);
      baseBodyMaterials.set('Fallback_HeadSkin', skinMat);
      modelRoot = fbRoot;
    }

    const rig: Tier1RigInstance = {
      container,
      modelRoot,
      model,
      shadowMesh,
      fader,
      boneSockets,
      bodyMeshes,
      baseBodyMaterials,
      opaqueBodyMaterials: new Map(baseBodyMaterials),
      wearMeshes,
      baseWearMaterials,
      opaqueWearMaterials: new Map(baseWearMaterials),
      attachedMeshes: new Map(),
      currentAnim: '',
      oneShotPlaying: false,
      oneShotRemaining: 0,
      oneShotDuration: 0.6,
      twoHandCarryBlend: 0,
      capeBillowAngle: 0.11,
      capeClearanceExtra: false,
      lastAppearanceKey: '',
      lastEquipKey: '',
      spectatorGhostApplied: false,
      assignedPlayerId: null,
    };

    if (fader && model?.player) {
      this.playRigAnim(rig, 'idle', true);
      fader.update(0);
      if (boneSockets) syncBoneSockets(boneSockets);
    }

    return rig;
  }

  private destroyTier1Rig(rig: Tier1RigInstance, parent: Container3D): void {
    rig.fader?.stopAll();
    for (const entry of rig.attachedMeshes.values()) {
      if (!entry.sharedMat) {
        entry.opaqueMat.destroy();
      }
    }
    rig.attachedMeshes.clear();

    // If fallback rig owned private initial materials, clean them up safely if not in bodyMatCache
    if (!rig.model) {
      for (const mat of rig.baseBodyMaterials.values()) {
        mat.destroy();
      }
    }
    rig.baseBodyMaterials.clear();
    rig.opaqueBodyMaterials.clear();
    rig.bodyMeshes.clear();
    rig.baseWearMaterials.clear();
    rig.opaqueWearMaterials.clear();
    rig.wearMeshes.clear();

    parent.removeChild(rig.container);
    // Destroy ONLY wrappers + Model3D skeletons/player; NEVER shared geometries or cached materials!
    rig.container.destroy({ children: true });
  }

  private acquireRig(playerId: number): Tier1RigInstance | null {
    for (let i = 0; i < this.rigPool.length; i++) {
      if (this.rigPool[i].assignedPlayerId === null) {
        const rig = this.rigPool[i];
        rig.assignedPlayerId = playerId;
        rig.lastAppearanceKey = '';
        rig.lastEquipKey = '';
        rig.oneShotPlaying = false;
        rig.oneShotRemaining = 0;
        rig.oneShotDuration = 0.6;
        rig.twoHandCarryBlend = 0;
        rig.capeBillowAngle = 0.11;
        rig.capeClearanceExtra = false;
        rig.container.visible = true;
        return rig;
      }
    }
    if (this.rigPool.length < MAX_TIER1_PLAYERS) {
      const rig = this.createTier1Rig(this.group, true);
      rig.assignedPlayerId = playerId;
      rig.container.visible = true;
      this.rigPool.push(rig);
      return rig;
    }
    return null;
  }

  private releaseRig(tracked: TrackedPlayerVisual): void {
    if (!tracked.rig) return;
    if (tracked.rig.spectatorGhostApplied) {
      this.applyRigSpectatorGhostState(tracked.rig, false);
    }
    tracked.rig.assignedPlayerId = null;
    tracked.rig.container.visible = false;
    tracked.rig = null;
  }

  public setSelfId(id: number): void {
    if (this.selfId !== id) {
      this.localAnticipation = null;
    }
    this.selfId = id;
  }

  public setHomeTeleportPhaseHandler(cb: HomeTeleportPhaseCallback | null): void {
    this.onHomeTeleportPhase = cb;
  }

  public setActivePlane(plane: Plane): void {
    if (this.activePlane !== plane) {
      this.localAnticipation = null;
      const self = this.players.get(this.selfId);
      if (self) self.lastCombatMs = 0;
    }
    this.activePlane = plane;
  }

  /**
   * RuneLite Entity Hider: hide all remote players (Tier-1 + Tier-2 + overlays) while keeping selfId visible!
   */
  public setHideOtherPlayers(hide: boolean): void {
    const next = Boolean(hide);
    if (this.hideOtherPlayers === next) return;
    this.hideOtherPlayers = next;
    if (next) {
      for (const tracked of this.players.values()) {
        if (tracked.state.id === this.selfId) continue;
        if (tracked.activeHomeTpPhase !== null) {
          tracked.activeHomeTpPhase = null;
          this.onHomeTeleportPhase?.(
            tracked.state.id,
            tracked.worldX,
            tracked.worldY,
            tracked.worldZ,
            'clear',
            tracked.currentYaw
          );
        }
        if (tracked.rig) this.releaseRig(tracked);
        tracked.tier = 0;
      }
      for (let i = 0; i < this.tier2Count; i++) {
        const base = i * TIER2_PARTS_PER_PLAYER;
        for (let p = 0; p < TIER2_PARTS_PER_PLAYER; p++) {
          this.setTier2SlotVisible(base + p, false);
        }
      }
      this.tier2Batch.visible = false;
      this.tier2Count = 0;
    }
  }

  public isHideOtherPlayers(): boolean {
    return this.hideOtherPlayers;
  }

  /**
   * Admin Spectator Ghost Fly hook (called by GameRenderer.setSpectatorState or inferred from self tick payload).
   */
  public setSelfSpectatorState(enabled: boolean, flyY = 0): void {
    this.setSelfSpectatorPose(enabled, flyY);
  }

  /**
   * 60 FPS client-predicted free-fly pose & state hook while Admin Spectator Mode is active (#922).
   */
  public setSelfSpectatorPose(
    enabled: boolean,
    flyY = 0,
    worldX?: number,
    worldZ?: number,
    yaw?: number
  ): void {
    const next = Boolean(enabled);
    this.selfSpectatorOverride = next;
    if (next) {
      this.localAnticipation = null;
      if (Number.isFinite(flyY)) {
        this.selfSpectatorFlyY = Math.max(0, Math.min(SPECTATOR_MAX_FLY_Y_CLAMP, flyY));
      }
      if (worldX !== undefined && worldZ !== undefined && Number.isFinite(worldX) && Number.isFinite(worldZ)) {
        this.selfSpectatorPose = {
          worldX,
          worldZ,
          yaw: yaw !== undefined && Number.isFinite(yaw) ? yaw : undefined,
        };
      }
    } else {
      this.selfSpectatorFlyY = 0;
      this.selfSpectatorPose = null;
    }
  }

  /**
   * Optional hook to set the local player's best inventory axe/pickaxe metal tier (bronze..dragon)
   * so unequipped skilling tools honor real metal tier tint instead of defaulting to starter bronze!
   */
  public setSelfSkillingToolTier(tool: 'axe' | 'pickaxe', metalTier: string | null, hexOverride?: string): void {
    const tierKey = metalTier ?? '';
    const resolved =
      metalTier || hexOverride
        ? {
            tier: metalTier ?? 'bronze',
            hex:
              hexOverride ??
              TOOL_METAL_TIER_HEX[tierKey] ??
              (METAL_TIER_COLORS as Readonly<Record<string, string>>)[tierKey] ??
              '#B0743A',
          }
        : null;
    if (tool === 'axe') {
      this.selfAxeTier = resolved;
      if (resolved === null) {
        const self = this.players.get(this.selfId);
        if (self) self.knownAxeTier = undefined;
      }
    } else {
      this.selfPickaxeTier = resolved;
      if (resolved === null) {
        const self = this.players.get(this.selfId);
        if (self) self.knownPickaxeTier = undefined;
      }
    }
  }

  public isSelfSpectatorGhostActive(): boolean {
    if (this.selfSpectatorOverride !== null) return this.selfSpectatorOverride;
    const self = this.players.get(this.selfId);
    return Boolean(self && (self.state as SpectatorPlayerState).spectator);
  }

  private getSpectatorGhostMaterial(srcMat: Material3D): Material3D {
    const cached = this.spectatorGhostMatCache.get(srcMat);
    if (cached && !cached.destroyed) return cached;
    const ghost = srcMat.clone({
      alphaMode: 'blend',
      alpha: SPECTATOR_GHOST_ALPHA,
    });
    this.spectatorGhostMatCache.set(srcMat, ghost);
    return ghost;
  }

  private applyRigSpectatorGhostState(rig: Tier1RigInstance, ghost: boolean): void {
    const allowShadow = !ghost && rig.assignedPlayerId !== -1 && this.shadowsEnabled;
    if (rig.shadowMesh) {
      rig.shadowMesh.visible = !ghost && !this.shadowsEnabled;
    }
    for (const [partName, mesh] of rig.bodyMeshes) {
      const opaque = rig.opaqueBodyMaterials.get(partName) ?? rig.baseBodyMaterials.get(partName);
      if (opaque) {
        mesh.material = ghost ? this.getSpectatorGhostMaterial(opaque) : opaque;
      }
      mesh.castShadow = allowShadow;
      mesh.receiveShadow = allowShadow;
      mesh.invalidate();
    }
    for (const [wearName, mesh] of rig.wearMeshes) {
      const opaque = rig.opaqueWearMaterials.get(wearName) ?? rig.baseWearMaterials.get(wearName);
      if (opaque) {
        mesh.material = ghost ? this.getSpectatorGhostMaterial(opaque) : opaque;
      }
      mesh.castShadow = allowShadow;
      mesh.receiveShadow = allowShadow;
      mesh.invalidate();
    }
    for (const entry of rig.attachedMeshes.values()) {
      entry.mesh.material = ghost ? this.getSpectatorGhostMaterial(entry.opaqueMat) : entry.opaqueMat;
      entry.mesh.castShadow = allowShadow;
      entry.mesh.receiveShadow = allowShadow;
      entry.mesh.invalidate();
    }
    rig.spectatorGhostApplied = ghost;
  }

  /**
   * Resolve the exact first walkable 1-tile step toward (destX, destZ) matching server/pathfinding.ts
   * greedy diagonal -> cardinal order against the shared worldMap.collision grid.
   */
  private resolveFirstWalkableStep(
    plane: Plane,
    ox: number,
    oz: number,
    destX: number,
    destZ: number
  ): { stepX: number; stepZ: number; canAdvance: boolean } {
    const dx = destX - ox;
    const dz = destZ - oz;
    const sx = Math.sign(dx);
    const sz = Math.sign(dz);
    if (sx === 0 && sz === 0) {
      return { stepX: ox, stepZ: oz, canAdvance: false };
    }

    if (sx !== 0 && sz !== 0) {
      if (canStep(this.worldMap, plane, ox, oz, ox + sx, oz + sz)) {
        return { stepX: ox + sx, stepZ: oz + sz, canAdvance: true };
      }
      if (Math.abs(dx) >= Math.abs(dz)) {
        if (canStep(this.worldMap, plane, ox, oz, ox + sx, oz)) {
          return { stepX: ox + sx, stepZ: oz, canAdvance: true };
        }
        if (canStep(this.worldMap, plane, ox, oz, ox, oz + sz)) {
          return { stepX: ox, stepZ: oz + sz, canAdvance: true };
        }
      } else {
        if (canStep(this.worldMap, plane, ox, oz, ox, oz + sz)) {
          return { stepX: ox, stepZ: oz + sz, canAdvance: true };
        }
        if (canStep(this.worldMap, plane, ox, oz, ox + sx, oz)) {
          return { stepX: ox + sx, stepZ: oz, canAdvance: true };
        }
      }
      return { stepX: ox, stepZ: oz, canAdvance: false };
    }

    if (canStep(this.worldMap, plane, ox, oz, ox + sx, oz + sz)) {
      return { stepX: ox + sx, stepZ: oz + sz, canAdvance: true };
    }
    return { stepX: ox, stepZ: oz, canAdvance: false };
  }

  /**
   * Instant <17ms client-side walk/run visual anticipation on pointerdown:
   * rotates self immediately toward clicked tile and begins a bounded <=0.65-tile stride lead-in
   * validated against worldMap.canStep(), reconciling C0-continuously when authoritative v4 arrives.
   */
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
        // Reconnect / server-restart epoch reset or tab background resume
        this.lastCadenceTick = tick;
        this.lastCadenceMs = now;
      }
    } else {
      this.lastCadenceTick = tick;
      this.lastCadenceMs = now;
    }
  }

  private getAdaptiveStepDurationMs(): number {
    // Smooth velocity-matched duration + adaptive jitter cushion (~25ms at ±50ms jitter, 0ms on LAN!)
    const jitterCushion = Math.min(36, Math.max(0, this.emaJitterMs * 0.5));
    return Math.max(540, Math.min(730, this.emaTickMs + jitterCushion));
  }

  public notifyLocalWalkClick(tileX: number, tileZ: number, runHint?: boolean): void {
    if (!Number.isFinite(tileX) || !Number.isFinite(tileZ)) return;
    const self = this.players.get(this.selfId);
    if (!self || self.state.dead || self.state.stunned) return;

    const now = performance.now();
    const originX = self.currX;
    const originZ = self.currZ;
    const dx = tileX - originX;
    const dz = tileZ - originZ;
    if (dx === 0 && dz === 0) return;

    // Never fight an in-flight server movement step mid-tick; engage lead-in when idle or in final tail of step
    const rawT = (now - self.tickStartMs) / Math.max(1, self.interpDurationMs);
    const inFlightServerMove = self.wasMovingStep && rawT < 0.82;
    if (inFlightServerMove) return;

    const step = this.resolveFirstWalkableStep(self.plane, originX, originZ, tileX, tileZ);
    const distCheb = Math.max(Math.abs(dx), Math.abs(dz));
    const preferRun = distCheb >= 2 && (runHint ?? this.lastSelfRan);

    const visX = self.worldX - 0.5;
    const visZ = self.worldZ - 0.5;
    // Start smoothly from current live visual position (never snap back if clicking rapidly!)
    const useLiveVis = Math.hypot(visX - originX, visZ - originZ) <= C0_CONTINUITY_MAX_DIST;
    const startVisX = useLiveVis ? visX : originX;
    const startVisZ = useLiveVis ? visZ : originZ;
    if (useLiveVis) {
      self.errX = 0;
      self.errZ = 0;
    }

    this.localAnticipation = {
      originTileX: originX,
      originTileZ: originZ,
      startVisX,
      startVisZ,
      stepTileX: step.stepX,
      stepTileZ: step.stepZ,
      destTileX: tileX,
      destTileZ: tileZ,
      startedMs: now,
      preferRun,
      canAdvancePos: step.canAdvance,
    };

    const aimDx = step.canAdvance ? step.stepX - originX : dx;
    const aimDz = step.canAdvance ? step.stepZ - originZ : dz;
    if (aimDx !== 0 || aimDz !== 0) {
      self.targetYaw = Math.atan2(aimDx, aimDz);
    }

    // Cancel playing emotes immediately on walk click just like OSRS
    if (self.rig && self.rig.oneShotPlaying && self.rig.currentAnim.startsWith('emote_')) {
      self.rig.oneShotPlaying = false;
      self.rig.oneShotRemaining = 0;
    }
  }

  public cancelLocalWalkAnticipation(): void {
    this.localAnticipation = null;
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;

    // Update Tier-2 crowd batch shadow casting, shadow receiving & classic blob shadow visibility
    const bodyPassMask = enabled ? RenderPassBit.OPAQUE | RenderPassBit.SHADOW : RenderPassBit.OPAQUE;
    const shadowPassMask = enabled ? 0 : RenderPassBit.TRANSPARENT;
    for (let i = 0; i < MAX_TIER2_PLAYERS; i++) {
      const base = i * TIER2_PARTS_PER_PLAYER;
      this.tier2Batch.setPassesAt(base + 0, bodyPassMask);
      this.tier2Batch.items[base + 0].receiveShadow = enabled;
      this.tier2Batch.invalidate(base + 0);

      this.tier2Batch.setPassesAt(base + 1, bodyPassMask);
      this.tier2Batch.items[base + 1].receiveShadow = enabled;
      this.tier2Batch.invalidate(base + 1);

      for (let p = 2; p <= 5; p++) {
        this.tier2Batch.items[base + p].receiveShadow = enabled;
        this.tier2Batch.invalidate(base + p);
      }

      this.tier2Batch.setPassesAt(base + 6, shadowPassMask);
      if (enabled) {
        this.setTier2SlotVisible(base + 6, false);
      }
    }

    // Update Tier-1 rigs (call mesh.invalidate() when changing receiveShadow per @pixi/3d docs!)
    for (let i = 0; i < this.rigPool.length; i++) {
      const rig = this.rigPool[i];
      const allowShadow = enabled && !rig.spectatorGhostApplied;
      if (rig.shadowMesh) {
        rig.shadowMesh.visible = !enabled && !rig.spectatorGhostApplied;
      }
      rig.modelRoot.traverse((node) => {
        if (node instanceof Mesh3D) {
          node.castShadow = allowShadow;
          node.receiveShadow = allowShadow;
          node.invalidate();
        }
      });
    }
  }

  /**
   * Ingest server tick players list with strict TickFrame.source & per-entity monotonic lastMoveTick
   * deduplication (eliminating 100% of v4/v3 double-tick tickStartMs resets & stale T-1 replays),
   * C0-continuous live visual anchoring, 2-tile L-curve run transitions, and AOI cleanup.
   */
  public applyTickPlayers(
    tick: number,
    selfId: number,
    activePlane: Plane,
    players: readonly PlayerPublicState[],
    source: TickFrameSource = 'full'
  ): void {
    this.selfId = selfId;
    if (this.activePlane !== activePlane) {
      this.localAnticipation = null;
    }
    this.activePlane = activePlane;
    const now = performance.now();
    if (source === 'self' || source === 'full') {
      this.recordTickCadence(tick, now);
    }
    const adaptiveStepMs = this.getAdaptiveStepDurationMs();
    let nonSelfIngested = 0;
    const maxNonSelf = MAX_TRACKED_PLAYERS - 1;

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const isSelf = p.id === selfId;

      // On v4 S2C_SELF_TICK frames, ONLY ingest self (never re-apply stale T-1 other players!)
      if (source === 'self' && !isSelf) continue;

      if (!isSelf) {
        if (nonSelfIngested >= maxNonSelf) continue;
        nonSelfIngested++;
      }

      let tracked = this.players.get(p.id);
      const destWorldX = p.x + 0.5;
      const destWorldZ = p.z + 0.5;
      const destWorldY = getTileHeight(this.worldMap, p.plane, destWorldX, destWorldZ);

      // Determine representative equipment tints & metallic flags for Tier-2 instanced crowd silhouette parity!
      const bodyVis = resolveEquipVisual(p.visibleEquip.body);
      const torsoHex = bodyVis?.hex ?? TORSO_COLORS[p.appearance.torsoColor] ?? TORSO_COLORS[0];
      const torsoIsMetal = bodyVis?.metallic ?? false;
      const capeVis = resolveEquipVisual(p.visibleEquip.cape);
      const helmVis = resolveEquipVisual(p.visibleEquip.head);
      const weaponVis = resolveEquipVisual(p.visibleEquip.weapon);
      const shieldVis = resolveEquipVisual(p.visibleEquip.shield);
      const nextWeaponId = p.visibleEquip.weapon ?? 0;
      const nextShieldId = p.visibleEquip.shield ?? 0;
      const holdingBow = isBowWeaponNumId(nextWeaponId);
      const equippedWpnItem = nextWeaponId ? getItemByNumericId(nextWeaponId) : undefined;
      const equippedWpnMesh = resolveEquipMeshId(equippedWpnItem?.equipMeshId);
      const equippedToolTier =
        equippedWpnItem && (equippedWpnMesh === 'wpn_axe' || equippedWpnMesh === 'wpn_pickaxe')
          ? {
              tier: equippedWpnItem.metalTier || 'bronze',
              hex:
                equippedWpnItem.colorHex ??
                TOOL_METAL_TIER_HEX[equippedWpnItem.metalTier] ??
                METAL_TIER_COLORS[equippedWpnItem.metalTier] ??
                '#B0743A',
            }
          : null;

      if (!tracked) {
        const yaw = osrsFacingToYaw(p.facing);
        const initialOneShot =
          !LOOPING_ANIMS.has(p.animId) &&
          p.animId !== 'death' &&
          !(p.animId in HOME_TP_PHASE_BY_ANIM) &&
          !(p.animId === 'attack_bow' && !holdingBow)
            ? p.animId
            : null;
        const movingStep = p.prevX !== p.x || p.prevZ !== p.z;
        const initialRan =
          movingStep &&
          p.ran &&
          (((p.midX !== p.prevX || p.midZ !== p.prevZ) && (p.x !== p.midX || p.z !== p.midZ)) ||
            Math.max(Math.abs(p.x - p.prevX), Math.abs(p.z - p.prevZ)) >= 2);
        if (isSelf && movingStep) {
          this.lastSelfRan = initialRan;
        }
        tracked = {
          state: p,
          prevX: p.prevX,
          prevZ: p.prevZ,
          midX: p.midX,
          midZ: p.midZ,
          currX: p.x,
          currZ: p.z,
          interpStartX: p.x,
          interpStartZ: p.z,
          interpDurationMs: adaptiveStepMs,
          errX: 0,
          errZ: 0,
          lastMoveTick: tick,
          serverPrevX: p.prevX,
          serverPrevZ: p.prevZ,
          serverCurrX: p.x,
          serverCurrZ: p.z,
          wasMovingStep: false,
          ran: initialRan,
          plane: p.plane,
          tickStartMs: now,
          worldX: destWorldX,
          worldY: destWorldY,
          worldZ: destWorldZ,
          currentYaw: yaw,
          targetYaw: yaw,
          isMoving: false,
          lastAnimSeq: p.animSeq,
          lastAnimId: p.animId,
          pendingOneShot: initialOneShot,
          activeHomeTpPhase: null,
          pendingHomeTpRestart: false,
          lastWeaponId: nextWeaponId,
          lastShieldId: nextShieldId,
          pendingWeaponReset: false,
          lastSeenTick: tick,
          lastHp: p.hp,
          hitFlinchTimer: 0,
          tier: 0,
          rig: null,
          torsoTintHex: torsoHex,
          torsoIsMetal,
          capeTintHex: capeVis?.hex ?? null,
          helmTintHex: helmVis?.hex ?? null,
          helmIsMetal: helmVis?.metallic ?? false,
          weaponTintHex: weaponVis?.hex ?? null,
          weaponIsMetal: weaponVis?.metallic ?? false,
          shieldTintHex: shieldVis?.hex ?? null,
          shieldIsMetal: shieldVis?.metallic ?? false,
          knownAxeTier: equippedWpnMesh === 'wpn_axe' && equippedToolTier ? equippedToolTier : undefined,
          knownPickaxeTier: equippedWpnMesh === 'wpn_pickaxe' && equippedToolTier ? equippedToolTier : undefined,
          lastCombatMs: p.inCombat || p.hp < p.maxHp ? now : 0,
        };
        this.players.set(p.id, tracked);
      } else {
        // Never allow a stale v3 sector frame to overwrite self's fresher v4 state/animId/animSeq or active spectator ghost!
        // Epoch-safe: if tick jumped backward by >50 (e.g. server restart/reconnect), allow new epoch through!
        const prevSpectatorState = tracked.state as SpectatorPlayerState;
        const selfSpectatorActive =
          isSelf && (this.selfSpectatorOverride === true || this.selfSpectatorPose !== null || Boolean(prevSpectatorState.spectator));
        const selfSectorTickLag = tracked.lastMoveTick - tick;
        if (isSelf && source === 'sector' && (selfSpectatorActive || (selfSectorTickLag >= 0 && selfSectorTickLag <= 50))) {
          tracked.lastSeenTick = tick;
          continue;
        }

        // Trigger crisp procedural hit-flinch recoil whenever HP drops while alive!
        if (p.hp < tracked.lastHp && !p.dead) {
          tracked.hitFlinchTimer = 0.22;
        }
        tracked.lastHp = p.hp;

        // Preserve previously known name, appearance, admin badge & active spectator flags if delta/sector packet omitted them
        const mergedAppearance = p.name.length > 0 ? p.appearance : tracked.state.appearance;
        const mergedName = p.name.length > 0 ? p.name : tracked.state.name;
        const mergedIsAdmin = p.isAdmin ?? tracked.state.isAdmin;
        const incomingSpec = p as SpectatorPlayerState;
        const preserveSpectator =
          isSelf &&
          incomingSpec.spectator === undefined &&
          (source === 'sector' || this.selfSpectatorOverride === true || this.selfSpectatorPose !== null) &&
          (this.selfSpectatorOverride === true || Boolean(prevSpectatorState.spectator));
        const mergedState: SpectatorPlayerState =
          p.name.length > 0 && p.isAdmin !== undefined && !preserveSpectator
            ? p
            : {
                ...p,
                name: mergedName,
                appearance: mergedAppearance,
                isAdmin: mergedIsAdmin,
                ...(preserveSpectator
                  ? {
                      spectator: true,
                      flyY: this.selfSpectatorOverride === true ? this.selfSpectatorFlyY : prevSpectatorState.flyY,
                    }
                  : {}),
              };

        if (equippedWpnMesh === 'wpn_axe' && equippedToolTier) {
          tracked.knownAxeTier = equippedToolTier;
        } else if (equippedWpnMesh === 'wpn_pickaxe' && equippedToolTier) {
          tracked.knownPickaxeTier = equippedToolTier;
        }

        const weaponOrShieldChanged =
          nextWeaponId !== tracked.lastWeaponId || nextShieldId !== tracked.lastShieldId;
        tracked.lastWeaponId = nextWeaponId;
        tracked.lastShieldId = nextShieldId;

        tracked.state = mergedState;
        tracked.torsoTintHex = torsoHex;
        tracked.torsoIsMetal = torsoIsMetal;
        tracked.capeTintHex = capeVis?.hex ?? null;
        tracked.helmTintHex = helmVis?.hex ?? null;
        tracked.helmIsMetal = helmVis?.metallic ?? false;
        tracked.weaponTintHex = weaponVis?.hex ?? null;
        tracked.weaponIsMetal = weaponVis?.metallic ?? false;
        tracked.shieldTintHex = shieldVis?.hex ?? null;
        tracked.shieldIsMetal = shieldVis?.metallic ?? false;
        tracked.lastSeenTick = tick;

        const planeChanged = tracked.plane !== p.plane;
        const teleportedFar =
          Math.hypot(p.x - tracked.currX, p.z - tracked.currZ) > 20 ||
          Math.hypot(p.x - p.prevX, p.z - p.prevZ) > 20;
        if (isSelf && (planeChanged || teleportedFar)) {
          // Immediately clear lingering overhead HP bar on ladder/stair/dungeon/spell transitions (#968)!
          tracked.lastCombatMs = 0;
        } else if (p.inCombat || p.hp < p.maxHp) {
          tracked.lastCombatMs = now;
        }

        // Defense-in-depth motion deduplication:
        // 1. Never reset tickStartMs / interpolation when tick lags lastMoveTick within same epoch (0..50 ticks),
        //    while allowing server-restart / reconnect tick-epoch resets (>50 ticks backward) to resume immediately!
        // 2. Never replay a stale T-1 movement step (prev->curr identical to prior tick while prev!=curr)
        const serverMoved = p.prevX !== p.x || p.prevZ !== p.z;
        const tickLag = tracked.lastMoveTick - tick;
        const isDuplicateTick = tickLag >= 0 && tickLag <= 50;
        const tickDiff = tick - tracked.lastMoveTick;
        const isStaleReplay =
          !isSelf &&
          serverMoved &&
          tickDiff >= 0 &&
          tickDiff <= 1 &&
          p.prevX === tracked.serverPrevX &&
          p.prevZ === tracked.serverPrevZ &&
          p.x === tracked.serverCurrX &&
          p.z === tracked.serverCurrZ;

        if (!isDuplicateTick && !isStaleReplay) {
          const jumped =
            tracked.plane !== p.plane ||
            Math.hypot(p.x - p.prevX, p.z - p.prevZ) > 3.2 ||
            Math.hypot(p.x - tracked.currX, p.z - tracked.currZ) > 3.2;

          tracked.plane = p.plane;
          tracked.lastMoveTick = tick;
          tracked.serverPrevX = p.prevX;
          tracked.serverPrevZ = p.prevZ;
          tracked.serverCurrX = p.x;
          tracked.serverCurrZ = p.z;

          const isTwoTileSprint =
            serverMoved &&
            p.ran &&
            (((p.midX !== p.prevX || p.midZ !== p.prevZ) && (p.x !== p.midX || p.z !== p.midZ)) ||
              Math.max(Math.abs(p.x - p.prevX), Math.abs(p.z - p.prevZ)) >= 2);

          if (isSelf && serverMoved) {
            this.lastSelfRan = isTwoTileSprint;
          }

          // If local walk anticipation is active on self and this tick is still stationary at the click origin
          // (computed on server before the click crossed the network), keep anticipation gliding smoothly!
          const ant = isSelf ? this.localAnticipation : null;
          const keepAnticipation =
            ant !== null &&
            !jumped &&
            !serverMoved &&
            !p.dead &&
            !p.stunned &&
            p.x === ant.originTileX &&
            p.z === ant.originTileZ &&
            now - ant.startedMs < ANTICIPATION_EXPIRE_MS;

          if (!keepAnticipation) {
            const hadAnticipation = isSelf && this.localAnticipation !== null;
            if (isSelf && this.localAnticipation) {
              this.localAnticipation = null;
            }

            if (jumped) {
              tracked.prevX = p.x;
              tracked.prevZ = p.z;
              tracked.midX = p.x;
              tracked.midZ = p.z;
              tracked.currX = p.x;
              tracked.currZ = p.z;
              tracked.interpStartX = p.x;
              tracked.interpStartZ = p.z;
              tracked.interpDurationMs = adaptiveStepMs;
              tracked.errX = 0;
              tracked.errZ = 0;
              tracked.wasMovingStep = false;
              tracked.ran = false;
              tracked.worldX = destWorldX;
              tracked.worldY = destWorldY;
              tracked.worldZ = destWorldZ;
              tracked.targetYaw = osrsFacingToYaw(p.facing);
              tracked.currentYaw = tracked.targetYaw;
              tracked.isMoving = false;
              tracked.hitFlinchTimer = 0;
              if (tracked.activeHomeTpPhase !== null) {
                tracked.activeHomeTpPhase = null;
                this.onHomeTeleportPhase?.(
                  tracked.state.id,
                  tracked.worldX,
                  tracked.worldY,
                  tracked.worldZ,
                  'clear',
                  tracked.currentYaw
                );
              }
              // Clear any lingering non-teleport skilling/emote one-shot on instant teleport (NEVER cancel teleport_cast!)
              if (
                p.animId === 'idle' &&
                tracked.rig?.oneShotPlaying &&
                tracked.rig.currentAnim !== 'teleport_cast'
              ) {
                tracked.pendingOneShot = null;
                tracked.pendingWeaponReset = true;
              }
              tracked.tickStartMs = now;
            } else {
              // C0-continuous anchor + smooth exponential residual error decay (ZERO backward flicks / hard snaps at 200-300ms RTT!)
              const visTileX = tracked.worldX - 0.5;
              const visTileZ = tracked.worldZ - 0.5;
              const distToPrev = Math.hypot(visTileX - p.prevX, visTileZ - p.prevZ);

              tracked.prevX = p.prevX;
              tracked.prevZ = p.prevZ;
              tracked.midX = p.midX;
              tracked.midZ = p.midZ;
              tracked.currX = p.x;
              tracked.currZ = p.z;
              // Strictly run ONLY on true 2-tile sprint ticks; 1-tile walk & final 1-tile step play crisp relaxed 'walk'!
              tracked.ran = isTwoTileSprint;
              tracked.wasMovingStep = serverMoved;

              if (serverMoved) {
                const stepDx = p.x - p.prevX;
                const stepDz = p.z - p.prevZ;
                const leadDx = visTileX - p.prevX;
                const leadDz = visTileZ - p.prevZ;
                const alignedWithStep = leadDx * stepDx + leadDz * stepDz >= -0.05;

                if (distToPrev <= C0_CONTINUITY_MAX_DIST && alignedWithStep) {
                  tracked.interpStartX = visTileX;
                  tracked.interpStartZ = visTileZ;
                  tracked.errX = 0;
                  tracked.errZ = 0;

                  // Velocity-match remaining path when anticipation already advanced partway into the step!
                  let stepDur = adaptiveStepMs;
                  if (hadAnticipation) {
                    const hasMid =
                      p.ran &&
                      (p.midX !== p.prevX || p.midZ !== p.prevZ) &&
                      (p.midX !== p.x || p.midZ !== p.z);
                    const fullLen = hasMid
                      ? Math.hypot(p.midX - p.prevX, p.midZ - p.prevZ) + Math.hypot(p.x - p.midX, p.z - p.midZ)
                      : Math.hypot(stepDx, stepDz);
                    const remLen = hasMid
                      ? Math.hypot(p.midX - visTileX, p.midZ - visTileZ) + Math.hypot(p.x - p.midX, p.z - p.midZ)
                      : Math.hypot(p.x - visTileX, p.z - visTileZ);
                    if (fullLen > 0.1) {
                      const remFrac = Math.max(0.38, Math.min(1.12, remLen / fullLen));
                      stepDur = Math.max(220, Math.min(adaptiveStepMs, adaptiveStepMs * remFrac));
                    }
                  }
                  tracked.interpDurationMs = stepDur;
                } else {
                  // Lag-spike or A* corner divergence: anchor at authoritative prev and melt residual offset smoothly!
                  tracked.interpStartX = p.prevX;
                  tracked.interpStartZ = p.prevZ;
                  tracked.errX = Math.max(-MAX_ABSORB_ERR_TILES, Math.min(MAX_ABSORB_ERR_TILES, visTileX - p.prevX));
                  tracked.errZ = Math.max(-MAX_ABSORB_ERR_TILES, Math.min(MAX_ABSORB_ERR_TILES, visTileZ - p.prevZ));
                  tracked.interpDurationMs = adaptiveStepMs;
                }
                tracked.isMoving = true;
              } else {
                // Stationary tick: settle any sub-tile remainder swiftly, or melt larger lag-spike error exponentially!
                const distToCurr = Math.hypot(visTileX - p.x, visTileZ - p.z);
                if (distToCurr > 0.008 && distToCurr <= C0_CONTINUITY_MAX_DIST) {
                  tracked.interpStartX = visTileX;
                  tracked.interpStartZ = visTileZ;
                  tracked.errX = 0;
                  tracked.errZ = 0;
                  tracked.interpDurationMs = Math.max(85, Math.min(280, distToCurr * adaptiveStepMs));
                } else if (distToCurr > C0_CONTINUITY_MAX_DIST) {
                  tracked.interpStartX = p.x;
                  tracked.interpStartZ = p.z;
                  tracked.errX = Math.max(-MAX_ABSORB_ERR_TILES, Math.min(MAX_ABSORB_ERR_TILES, visTileX - p.x));
                  tracked.errZ = Math.max(-MAX_ABSORB_ERR_TILES, Math.min(MAX_ABSORB_ERR_TILES, visTileZ - p.z));
                  tracked.interpDurationMs = adaptiveStepMs;
                } else {
                  tracked.interpStartX = p.x;
                  tracked.interpStartZ = p.z;
                  tracked.errX = 0;
                  tracked.errZ = 0;
                  tracked.interpDurationMs = adaptiveStepMs;
                  tracked.worldX = destWorldX;
                  tracked.worldY = destWorldY;
                  tracked.worldZ = destWorldZ;
                }
                tracked.isMoving = false;
              }
              tracked.targetYaw = osrsFacingToYaw(p.facing);
              tracked.tickStartMs = now;
            }
          }
        } else {
          tracked.plane = p.plane;
        }

        // Detect weapon/shield hot-swaps & one-shot animation triggers (combat swings, specs, eat, drink, bury, dig, pray, emotes)
        const animSeqChanged = p.animSeq !== tracked.lastAnimSeq;
        const isHomeTp = p.animId in HOME_TP_PHASE_BY_ANIM;
        const isOneShot = !LOOPING_ANIMS.has(p.animId) && p.animId !== 'death' && !isHomeTp;
        const staleBowAnim = p.animId === 'attack_bow' && !holdingBow;
        const blockWouldCancelSwing =
          p.animId === 'block' &&
          tracked.rig !== null &&
          tracked.rig.oneShotPlaying &&
          tracked.rig.oneShotRemaining > 0.14 &&
          isHighPriorityOneShot(tracked.rig.currentAnim);

        if (isHomeTp) {
          tracked.pendingOneShot = null;
          tracked.pendingWeaponReset = false;
          if (animSeqChanged || p.animId !== tracked.lastAnimId) {
            tracked.pendingHomeTpRestart = true;
          }
        } else if (weaponOrShieldChanged) {
          if (p.animId === 'teleport_cast') {
            if (animSeqChanged || p.animId !== tracked.lastAnimId) {
              tracked.pendingOneShot = 'teleport_cast';
            }
            tracked.pendingWeaponReset = false;
          } else if (!animSeqChanged || staleBowAnim) {
            // Immediately clear stale prior combat pose (e.g. Shortbow -> Staff of fire!)
            tracked.pendingOneShot = null;
            tracked.pendingWeaponReset = true;
          } else if (isOneShot && !blockWouldCancelSwing) {
            tracked.pendingOneShot = p.animId;
            tracked.pendingWeaponReset = false;
          }
        } else if (isOneShot && (animSeqChanged || p.animId !== tracked.lastAnimId)) {
          if (staleBowAnim) {
            tracked.pendingOneShot = null;
            tracked.pendingWeaponReset = true;
          } else if (blockWouldCancelSwing) {
            // Preserve the active weapon swing and show procedural recoil instead of erasing the attack!
            tracked.hitFlinchTimer = Math.max(tracked.hitFlinchTimer, 0.2);
          } else {
            tracked.pendingOneShot = p.animId;
          }
        }
        tracked.lastAnimSeq = p.animSeq;
        tracked.lastAnimId = p.animId;
      }
    }

    // Remove non-self players no longer in AOI (ONLY on authoritative sector/full frames, NEVER on self-only v4!)
    if (source !== 'self') {
      for (const [id, tracked] of this.players) {
        if (id === selfId) continue;
        if (tracked.lastSeenTick !== tick) {
          if (tracked.activeHomeTpPhase !== null) {
            tracked.activeHomeTpPhase = null;
            this.onHomeTeleportPhase?.(
              id,
              tracked.worldX,
              tracked.worldY,
              tracked.worldZ,
              'clear',
              tracked.currentYaw
            );
          }
          this.releaseRig(tracked);
          this.players.delete(id);
        }
      }
    }
  }

  private getSharedBodyMaterial(
    partName: string,
    baseMat: Material3D,
    hex: string,
    metallic: boolean,
    metalTier?: string,
    preserveVertexColor = false
  ): Material3D {
    const colorTag = preserveVertexColor ? 'VTX' : hex;
    const tierTag = metalTier ?? '';
    const key =
      partName === 'Wear_CapeFire' ? 'Wear_CapeFire:VTX' : `${partName}:${colorTag}:${metallic ? 1 : 0}:${tierTag}`;
    const cached = this.bodyMatCache.get(key);
    if (cached) return cached;
    if (this.bodyMatCache.size >= MAX_BODY_MAT_CACHE) {
      // Never allocate an uncached, untracked Material3D that would leak on GPU!
      return baseMat;
    }

    if (partName === 'Wear_CapeFire') {
      // Vivid glowing molten lava Fire Cape preserving 14x14 multi-tone magma vertex colors (pulsed per frame!)
      const mat = baseMat.clone({
        baseColor: 0xffffff,
        metallic: 0.04,
        roughness: 0.52,
        emissive: { color: 0xcc2c06, strength: 0.56 },
      });
      this.bodyMatCache.set(key, mat);
      this.fireCapeWearMaterial = mat;
      return mat;
    }

    let pbrMetallic = metallic ? 0.62 : 0.0;
    let pbrRoughness = metallic ? 0.34 : 0.84;
    if (metalTier === 'granite') {
      pbrMetallic = 0.0;
      pbrRoughness = 0.88;
    } else if (metalTier === 'tzhaar' || metalTier === 'obsidian') {
      pbrMetallic = metallic ? 0.44 : 0.08;
      pbrRoughness = metallic ? 0.34 : 0.78;
    } else if (metalTier === 'bandos') {
      pbrMetallic = metallic ? 0.56 : 0.0;
      pbrRoughness = metallic ? 0.4 : 0.84;
    } else if (metallic && metalTier === 'barrows') {
      pbrMetallic = 0.54;
      pbrRoughness = 0.44;
    } else if (preserveVertexColor) {
      pbrMetallic = metallic ? 0.58 : 0.0;
      pbrRoughness = metallic ? 0.34 : 0.82;
    }

    const mat = baseMat.clone({
      baseColor: preserveVertexColor ? 0xffffff : hexToRgbNumber(hex),
      metallic: pbrMetallic,
      roughness: pbrRoughness,
    });
    this.bodyMatCache.set(key, mat);
    return mat;
  }

  /**
   * Apply Makeover appearance colors + armature-skinned Wear_* clothing/armor/boots +
   * glove-tinted Body_Hands + bone-attached headgear/weapons/shields/capes/amulets to a Tier-1 rig.
   */
  private syncRigAppearanceAndEquipment(
    rig: Tier1RigInstance,
    tracked: TrackedPlayerVisual,
    spectatorGhost = false
  ): void {
    const app = tracked.state.appearance ?? DEFAULT_APPEARANCE;
    const equip = tracked.state.visibleEquip ?? {};
    const tempTool = this.resolveTempSkillingTool(tracked, rig);
    const tempToolVisual = tempTool ? this.resolveTempToolVisual(tempTool, tracked) : null;
    const aKey = appearanceKey(app);
    const eKey = equipKey(equip, tempTool, tempToolVisual ? `${tempToolVisual.meshId}:${tempToolVisual.hex}` : '');

    const equipChanged = rig.lastEquipKey !== eKey;
    const appChanged = rig.lastAppearanceKey !== aKey;
    const ghostChanged = rig.spectatorGhostApplied !== spectatorGhost;
    if (!appChanged && !equipChanged && !ghostChanged) return;

    if (appChanged || equipChanged) {
      const skinHex = SKIN_COLORS[app.skinColor] ?? SKIN_COLORS[2];
      const hairHex = HAIR_COLORS[app.hairColor] ?? HAIR_COLORS[0];
      const torsoHex = TORSO_COLORS[app.torsoColor] ?? TORSO_COLORS[0];
      const legsHex = LEGS_COLORS[app.legsColor] ?? LEGS_COLORS[0];
      const feetHex = FEET_COLORS[app.feetColor] ?? FEET_COLORS[0];
      const tierColors = METAL_TIER_COLORS as Readonly<Record<string, string>>;

      const setBodyPart = (
        name: string,
        hex: string,
        metallic = false,
        visible = true,
        metalTier?: string
      ) => {
        const m = rig.bodyMeshes.get(name);
        if (!m) return;
        m.visible = visible;
        if (!visible) return;
        const baseMat = rig.baseBodyMaterials.get(name);
        if (!baseMat) return;
        const opaque = this.getSharedBodyMaterial(name, baseMat, hex, metallic, metalTier, false);
        rig.opaqueBodyMaterials.set(name, opaque);
        m.material = spectatorGhost ? this.getSpectatorGhostMaterial(opaque) : opaque;
      };

      const setWearPart = (
        wearName: string,
        hex: string,
        metallic: boolean,
        metalTier?: string,
        preserveVertexColor = false
      ) => {
        const m = rig.wearMeshes.get(wearName);
        const baseMat = rig.baseWearMaterials.get(wearName);
        if (!m || !baseMat) return;
        const opaque = this.getSharedBodyMaterial(
          wearName,
          baseMat,
          hex,
          metallic,
          metalTier,
          preserveVertexColor
        );
        rig.opaqueWearMaterials.set(wearName, opaque);
        m.material = spectatorGhost ? this.getSpectatorGhostMaterial(opaque) : opaque;
        m.visible = true;
      };

      // Reset all 17 skinned Wear_* sub-meshes hidden first (0 extra draw calls for inactive garments!)
      for (const wearMesh of rig.wearMeshes.values()) {
        wearMesh.visible = false;
      }

      // 1a. Torso & Arms: resolve equipped body armor/robes OR Makeover torsoStyle via skinned Wear_*!
      const bodyItem = equip.body ? getItemByNumericId(equip.body) : undefined;
      const bodyMeshId = resolveEquipMeshId(bodyItem?.equipMeshId);
      const torsoStyleIdx = Math.max(0, Math.min(TORSO_STYLE_MESHES.length - 1, app.torsoStyle | 0));
      const torsoStyleMesh = TORSO_STYLE_MESHES[torsoStyleIdx];

      const targetBodyMeshId = bodyItem ? (bodyMeshId ?? null) : torsoStyleMesh;
      const bodyTint = bodyItem
        ? (bodyItem.colorHex ?? tierColors[bodyItem.metalTier] ?? torsoHex)
        : torsoHex;
      const bodyMetal = bodyItem ? isMetallicEquipment(bodyItem.metalTier, bodyMeshId, bodyItem.id) : false;
      const bodyMetalTier = bodyItem?.metalTier;

      const activeBodyWear = targetBodyMeshId ? BODY_WEAR_MESH[targetBodyMeshId] : undefined;
      const hasSkinnedBodyWear = Boolean(activeBodyWear && rig.wearMeshes.has(activeBodyWear));

      if (hasSkinnedBodyWear && activeBodyWear) {
        setWearPart(activeBodyWear, bodyTint, bodyMetal, bodyMetalTier, false);
        setBodyPart('Body_Torso', bodyTint, bodyMetal, false, bodyMetalTier);
        if (SLEEVELESS_BODY_WEAR.has(activeBodyWear)) {
          setBodyPart('Body_Arms', skinHex, false, true);
        } else {
          setBodyPart('Body_Arms', bodyTint, bodyMetal, false, bodyMetalTier);
        }
        this.clearSlotAttachment(rig, 'body');
        this.clearSlotAttachment(rig, 'torsoStyle');
      } else {
        // Bare Tunic (torsoStyle === 0), untagged body item, or transitional fallback GLB without Wear_*
        setBodyPart('Body_Torso', bodyTint, bodyMetal, true, bodyMetalTier);
        let armsTint = bodyTint;
        if (!bodyItem) {
          if (torsoStyleIdx === 1) {
            armsTint = skinHex;
          } else if (torsoStyleIdx === 2) {
            armsTint = adjustHexLuminance(torsoHex, 1.24, 24);
          } else if (torsoStyleIdx === 3) {
            armsTint = adjustHexLuminance(torsoHex, 0.68, -8);
          }
        }
        setBodyPart('Body_Arms', armsTint, bodyItem ? bodyMetal : false, true, bodyMetalTier);

        if (bodyItem && bodyMeshId && this.getResolvedEquipAsset(bodyMeshId)) {
          this.setSlotAttachment(rig, 'body', bodyMeshId, bodyTint, bodyMetal, bodyMetalTier, bodyItem.id);
          this.clearSlotAttachment(rig, 'torsoStyle');
        } else if (!bodyItem && torsoStyleMesh && this.assets.isEquipmentLoaded() && this.getResolvedEquipAsset(torsoStyleMesh)) {
          this.setSlotAttachment(rig, 'torsoStyle', torsoStyleMesh, torsoHex, false, undefined, undefined, 'Chest');
          this.clearSlotAttachment(rig, 'body');
        } else {
          this.clearSlotAttachment(rig, 'body');
          this.clearSlotAttachment(rig, 'torsoStyle');
        }
      }

      // 1b. Legs: resolve equipped platelegs/plateskirts/robes/chaps OR Makeover legsStyle via skinned Wear_*!
      const legsItem = equip.legs ? getItemByNumericId(equip.legs) : undefined;
      const legsMeshId = resolveEquipMeshId(legsItem?.equipMeshId);
      const legsStyleIdx = Math.max(0, Math.min(LEGS_STYLE_MESHES.length - 1, app.legsStyle | 0));
      const legsStyleMesh = LEGS_STYLE_MESHES[legsStyleIdx];

      const targetLegsMeshId = legsItem ? (legsMeshId ?? null) : legsStyleMesh;
      const legsTint = legsItem
        ? (legsItem.colorHex ?? tierColors[legsItem.metalTier] ?? legsHex)
        : legsHex;
      const legsMetal = legsItem ? isMetallicEquipment(legsItem.metalTier, legsMeshId, legsItem.id) : false;
      const legsMetalTier = legsItem?.metalTier;

      const activeLegsWear = targetLegsMeshId ? LEGS_WEAR_MESH[targetLegsMeshId] : undefined;
      const hasSkinnedLegsWear = Boolean(activeLegsWear && rig.wearMeshes.has(activeLegsWear));

      if (hasSkinnedLegsWear && activeLegsWear) {
        setWearPart(activeLegsWear, legsTint, legsMetal, legsMetalTier, false);
        if (SHIN_EXPOSED_LEGS_WEAR.has(activeLegsWear)) {
          // Knee-length skirt/plateskirt leaves shins visible between hem and boots
          setBodyPart('Body_Legs', skinHex, false, true);
        } else {
          setBodyPart('Body_Legs', legsTint, legsMetal, false, legsMetalTier);
        }
        this.clearSlotAttachment(rig, 'legs');
        this.clearSlotAttachment(rig, 'legsStyle');
      } else {
        setBodyPart('Body_Legs', legsTint, legsMetal, true, legsMetalTier);
        if (legsItem && legsMeshId && this.getResolvedEquipAsset(legsMeshId)) {
          this.setSlotAttachment(rig, 'legs', legsMeshId, legsTint, legsMetal, legsMetalTier, legsItem.id);
          this.clearSlotAttachment(rig, 'legsStyle');
        } else if (!legsItem && legsStyleMesh && this.assets.isEquipmentLoaded() && this.getResolvedEquipAsset(legsStyleMesh)) {
          this.setSlotAttachment(rig, 'legsStyle', legsStyleMesh, legsHex, false, undefined, undefined, 'Pelvis');
          this.clearSlotAttachment(rig, 'legs');
        } else {
          this.clearSlotAttachment(rig, 'legs');
          this.clearSlotAttachment(rig, 'legsStyle');
        }
      }

      // 1c. Boots: Stronghold Fancy/Fighting boots via skinned Wear_* (preserving vertex colors!); all other boots tint Body_Boots!
      const feetItem = equip.feet ? getItemByNumericId(equip.feet) : undefined;
      const feetMeshId = resolveEquipMeshId(feetItem?.equipMeshId);
      const bootTint = feetItem
        ? (feetItem.colorHex ?? tierColors[feetItem.metalTier] ?? feetHex)
        : feetHex;
      const bootMetal = feetItem ? isMetallicEquipment(feetItem.metalTier, feetMeshId, feetItem.id) : false;
      const bootMetalTier = feetItem?.metalTier;

      const activeFeetWear = feetMeshId ? FEET_WEAR_MESH[feetMeshId] : undefined;
      const hasSkinnedFeetWear = Boolean(activeFeetWear && rig.wearMeshes.has(activeFeetWear));

      if (hasSkinnedFeetWear && activeFeetWear) {
        const preserveVtx = VERTEX_COLORED_WEAR.has(activeFeetWear);
        setWearPart(activeFeetWear, bootTint, bootMetal, bootMetalTier, preserveVtx);
        setBodyPart('Body_Boots', bootTint, bootMetal, false, bootMetalTier);
        this.clearSlotAttachment(rig, 'feet');
      } else {
        setBodyPart('Body_Boots', bootTint, bootMetal, true, bootMetalTier);
        if (feetItem && feetMeshId && this.assets.getEquipmentMesh(feetMeshId)) {
          this.setSlotAttachment(rig, 'feet', feetMeshId, bootTint, bootMetal, bootMetalTier, feetItem.id);
        } else {
          this.clearSlotAttachment(rig, 'feet');
        }
      }

      // 1d. Cape: multi-bone armature-skinned flowing capes (Chest -> Cape_Back -> Cape_Mid -> Cape_Hem)!
      const capeItem = equip.cape ? getItemByNumericId(equip.cape) : undefined;
      const capeMeshId = resolveEquipMeshId(capeItem?.equipMeshId);
      const activeCapeWear = capeMeshId ? CAPE_WEAR_MESH[capeMeshId] : undefined;
      const hasSkinnedCapeWear = Boolean(activeCapeWear && rig.wearMeshes.has(activeCapeWear));

      if (hasSkinnedCapeWear && activeCapeWear && capeItem) {
        const capeTint = capeItem.colorHex ?? tierColors[capeItem.metalTier] ?? '#FFFFFF';
        const preserveVtx = VERTEX_COLORED_WEAR.has(activeCapeWear);
        setWearPart(activeCapeWear, capeTint, false, capeItem.metalTier, preserveVtx);
        this.clearSlotAttachment(rig, 'cape');
      } else if (!capeItem || !capeMeshId) {
        this.clearSlotAttachment(rig, 'cape');
      }

      // 1e. Hands: tint skinned Body_Hands with equipped gloves/vambraces (reverting to bare skinHex when unequipped!)
      const handsItem = equip.hands ? getItemByNumericId(equip.hands) : undefined;
      const handsMeshId = resolveEquipMeshId(handsItem?.equipMeshId);
      const handsTint = handsItem
        ? (handsItem.colorHex ?? tierColors[handsItem.metalTier] ?? skinHex)
        : skinHex;
      const handsMetal = handsItem ? isMetallicEquipment(handsItem.metalTier, handsMeshId, handsItem.id) : false;
      setBodyPart('Body_Hands', handsTint, handsMetal, true, handsItem?.metalTier);
      this.clearSlotAttachment(rig, 'hands');

      // 1f. Skin & Base Hair
      setBodyPart('Body_Skin', skinHex, false, true);
      setBodyPart('Body_Hair', hairHex, false, true);

      // Track extra cape backward clearance when wearing armored platebody, pleated skirt, or robe bottom
      rig.capeClearanceExtra = Boolean(
        activeBodyWear === 'Wear_Platebody' ||
          activeLegsWear === 'Wear_LegsSkirt' ||
          activeLegsWear === 'Wear_RobeBottom'
      );

      // Distinct graceful female silhouette proportions (synced with applyTier1ProceduralPolish!)
      if (app.gender === 1) {
        rig.modelRoot.scale.set(0.89, 0.97, 0.91);
      } else {
        rig.modelRoot.scale.set(1, 1, 1);
      }

      // 2. Resolve equipped headgear / hair / beard / cape / amulet / weapon / shield
      const headItem = equip.head ? getItemByNumericId(equip.head) : undefined;
      const headMeshId = resolveEquipMeshId(headItem?.equipMeshId);
      const hidesHair = Boolean(
        headMeshId === 'helm_full' ||
          headMeshId === 'helm_med' ||
          headMeshId === 'helm_barrows' ||
          headMeshId === 'helm_slayer' ||
          headMeshId === 'hat_wizard' ||
          headMeshId === 'hat_chef' ||
          headMeshId === 'coif_leather'
      );
      const hidesBeard = headMeshId === 'helm_full' || headMeshId === 'helm_barrows' || headMeshId === 'helm_slayer';

      // Hair style: hairStyle === 4 ('hair_bald') genuinely hides BOTH Body_Hair & 'hair' slot attachment!
      const hairId = HAIR_STYLE_NAMES[app.hairStyle] ?? 'hair_short';
      const isBald = app.hairStyle === 4 || hairId === 'hair_bald';
      const baseHairMesh = rig.bodyMeshes.get('Body_Hair');
      if (baseHairMesh) {
        baseHairMesh.visible = !hidesHair && !isBald && !this.assets.isEquipmentLoaded();
      }

      if (!hidesHair && !isBald && this.assets.isEquipmentLoaded()) {
        this.setSlotAttachment(rig, 'hair', hairId, hairHex, false, undefined, undefined, 'Head');
      } else {
        this.clearSlotAttachment(rig, 'hair');
      }

      // Beard attachment (male only; 0=Clean, 1=beard_full, 2=beard_trimmed w/ scaled beard_full fallback)
      if (app.gender === 0 && app.beardStyle > 0 && !hidesBeard && this.assets.isEquipmentLoaded()) {
        const wantTrimmed = app.beardStyle === 2;
        const hasTrimmedMesh = wantTrimmed && Boolean(this.getResolvedEquipAsset('beard_trimmed'));
        const beardMeshId = hasTrimmedMesh ? 'beard_trimmed' : 'beard_full';
        const beardMesh = this.setSlotAttachment(
          rig,
          'beard',
          beardMeshId,
          hairHex,
          false,
          undefined,
          undefined,
          'Head'
        );
        if (beardMesh) {
          if (wantTrimmed && !hasTrimmedMesh) {
            beardMesh.scale.set(0.9, 0.55, 0.9);
          } else {
            beardMesh.scale.set(1, 1, 1);
          }
        }
      } else {
        this.clearSlotAttachment(rig, 'beard');
      }

      const validTempTool = tempToolVisual && this.getResolvedEquipAsset(tempToolVisual.meshId) ? tempToolVisual : null;
      const weaponItemObj = equip.weapon ? getItemByNumericId(equip.weapon) : undefined;
      const equippedWeaponMeshId = resolveEquipMeshId(weaponItemObj?.equipMeshId);
      const usingTempSkillingOverride =
        validTempTool !== null &&
        (!equippedWeaponMeshId || !this.matchesSkillingTool(equippedWeaponMeshId, tempTool));

      // Rigid bone-socket equipment slots (head, neck, weapon, shield, plus legacy cape fallback when Wear_Cape* absent)
      let handledNeckInLoop = false;
      for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
        const slot = VISIBLE_EQUIP_SLOTS[s];
        if (
          slot === 'body' ||
          slot === 'legs' ||
          slot === 'hands' ||
          slot === 'feet' ||
          (slot === 'cape' && hasSkinnedCapeWear)
        ) {
          continue;
        }
        if (slot === 'neck') handledNeckInLoop = true;

        const numId = equip[slot];

        // During skilling (dig_spade, mine, woodcut, fish, smith, fletch_craft):
        // ALWAYS hide Shield_L (incl. twin Dragon Claws & shields) and swap Weapon_R to the clean tool!
        if (validTempTool && slot === 'shield') {
          this.clearSlotAttachment(rig, 'shield');
          continue;
        }
        if (slot === 'weapon' && usingTempSkillingOverride && validTempTool) {
          const toolMesh = this.setSlotAttachment(
            rig,
            'weapon',
            validTempTool.meshId,
            validTempTool.hex,
            validTempTool.metallic,
            validTempTool.metalTier,
            undefined,
            'Weapon_R'
          );
          if (toolMesh) {
            const sc = validTempTool.scale;
            toolMesh.scale.set(sc, sc, sc);
          }
          continue;
        }

        // Twin Dragon Claws: attach matching left-hand claw on Shield_L whenever wielding Dragon Claws!
        if (slot === 'shield' && !numId && equippedWeaponMeshId === 'wpn_dragon_claws' && weaponItemObj) {
          const leftClawId = this.getResolvedEquipAsset('wpn_dragon_claws_l')
            ? 'wpn_dragon_claws_l'
            : 'wpn_dragon_claws';
          const tintHex = weaponItemObj.colorHex ?? tierColors[weaponItemObj.metalTier] ?? '#8C1D1D';
          const leftMesh = this.setSlotAttachment(
            rig,
            'shield',
            leftClawId,
            tintHex,
            true,
            weaponItemObj.metalTier,
            weaponItemObj.id,
            'Shield_L'
          );
          if (leftMesh && leftClawId === 'wpn_dragon_claws') {
            // Graceful mirror fallback if wpn_dragon_claws_l isn't loaded yet
            leftMesh.scale.set(-1, 1, 1);
            leftMesh.rotation.set(-0.3, 0, 0);
          }
          continue;
        }
        if (!numId) {
          this.clearSlotAttachment(rig, slot);
          continue;
        }
        const item = getItemByNumericId(numId);
        const meshId = resolveEquipMeshId(item?.equipMeshId);
        if (!item || !meshId) {
          this.clearSlotAttachment(rig, slot);
          continue;
        }
        const tintHex = item.colorHex ?? tierColors[item.metalTier] ?? '#FFFFFF';
        const isMetallicGear = isMetallicEquipment(item.metalTier, meshId, item.id);
        const attached = this.setSlotAttachment(rig, slot, meshId, tintHex, isMetallicGear, item.metalTier, item.id);
        if (attached && slot === 'weapon') {
          attached.scale.set(1, 1, 1);
        }
      }

      // Backwards-compatible neck (amulet) attachment if VISIBLE_EQUIP_SLOTS has not yet added 'neck'
      if (!handledNeckInLoop) {
        const neckItem = equip.neck ? getItemByNumericId(equip.neck) : undefined;
        const neckMeshId = resolveEquipMeshId(neckItem?.equipMeshId);
        if (neckItem && neckMeshId && this.assets.getEquipmentMesh(neckMeshId)) {
          const tintHex = neckItem.colorHex ?? tierColors[neckItem.metalTier] ?? '#FFFFFF';
          this.setSlotAttachment(
            rig,
            'neck',
            neckMeshId,
            tintHex,
            isMetallicEquipment(neckItem.metalTier, neckMeshId, neckItem.id),
            neckItem.metalTier,
            neckItem.id
          );
        } else {
          this.clearSlotAttachment(rig, 'neck');
        }
      }

      rig.lastAppearanceKey = aKey;
      rig.lastEquipKey = eKey;
    }

    if (ghostChanged || spectatorGhost) {
      this.applyRigSpectatorGhostState(rig, spectatorGhost);
    }
  }

  private getResolvedEquipAsset(equipId: string): EquipmentMeshAsset | undefined {
    const loaded = this.assets.getEquipmentMesh(equipId);
    if (loaded) return loaded;
    if (equipId === 'wpn_spade') return this.proceduralSpadeAsset;
    return undefined;
  }

  private matchesSkillingTool(equippedMeshId: string, requiredTool: string): boolean {
    return equippedMeshId === requiredTool;
  }

  private resolveTempSkillingTool(tracked: TrackedPlayerVisual, rig: Tier1RigInstance): string {
    if (tracked.state.dead) return '';
    // Check live rig one-shot/active clip first so dig_spade/mine/woodcut/etc. swap on frame 0!
    const liveAnim = tracked.pendingOneShot ?? (rig.oneShotPlaying ? rig.currentAnim : tracked.state.animId);
    if (SKILLING_TEMP_TOOL[liveAnim]) return SKILLING_TEMP_TOOL[liveAnim];
    if (!tracked.isMoving && SKILLING_TEMP_TOOL[rig.currentAnim]) return SKILLING_TEMP_TOOL[rig.currentAnim];
    return '';
  }

  private resolveTempToolVisual(
    tempTool: string,
    tracked: TrackedPlayerVisual
  ): { meshId: string; hex: string; metallic: boolean; metalTier?: string; scale: number } {
    // Compact whittling knife for fletch_craft: use sculpted wpn_knife (or 0.62x wpn_dagger fallback!)
    if (tempTool === 'wpn_knife') {
      const hasKnife = Boolean(this.getResolvedEquipAsset('wpn_knife'));
      const base = TEMP_TOOL_VISUALS.wpn_knife;
      return {
        meshId: hasKnife ? 'wpn_knife' : 'wpn_dagger',
        hex: base.hex,
        metallic: base.metallic,
        metalTier: base.metalTier,
        scale: hasKnife ? 1.0 : 0.62,
      };
    }

    // Honor real axe/pickaxe metal tier (equipped/known/inventory tier), defaulting to starter Bronze #B0743A!
    if (tempTool === 'wpn_axe' || tempTool === 'wpn_pickaxe') {
      const isSelf = tracked.state.id === this.selfId;
      const tierInfo =
        tempTool === 'wpn_axe'
          ? (isSelf ? this.selfAxeTier : null) ?? tracked.knownAxeTier
          : (isSelf ? this.selfPickaxeTier : null) ?? tracked.knownPickaxeTier;
      const base = TEMP_TOOL_VISUALS[tempTool];
      return {
        meshId: tempTool,
        hex: tierInfo?.hex ?? base.hex,
        metallic: base.metallic,
        metalTier: tierInfo?.tier ?? base.metalTier,
        scale: 1.0,
      };
    }

    const base = TEMP_TOOL_VISUALS[tempTool] ?? { hex: '#B0743A', metallic: true, metalTier: 'bronze' };
    return {
      meshId: tempTool,
      hex: base.hex,
      metallic: base.metallic,
      metalTier: base.metalTier,
      scale: 1.0,
    };
  }

  private getSharedEquipMaterial(
    key: string,
    asset: EquipmentMeshAsset,
    tintHex: string,
    metallic: boolean,
    metalTier?: string,
    itemId?: string
  ): { mat: Material3D; isCached: boolean } {
    const cached = this.equipMatCache.get(key);
    if (cached) return { mat: cached, isCached: true };

    let mat: Material3D;
    if (asset.id === 'cape_fire') {
      // Vivid glowing molten lava Fire Cape without HDR white blowout (pulsed dynamically per frame!)
      mat = asset.baseMaterial.clone({
        metallic: 0.04,
        roughness: 0.52,
        emissive: { color: 0xcc2c06, strength: 0.56 },
      });
    } else if (asset.id === 'wpn_abyssal_whip') {
      // Sleek dark crimson Abyssal Whip OR deep kraken-violet Abyssal Tentacle!
      if (itemId === 'abyssal_tentacle') {
        mat = asset.baseMaterial.clone({
          baseColor: 0x7c4cb0,
          metallic: 0.16,
          roughness: 0.42,
          emissive: { color: 0x341452, strength: 0.28 },
        });
      } else {
        mat = asset.baseMaterial.clone({
          metallic: 0.14,
          roughness: 0.46,
        });
      }
    } else if (asset.id === 'wpn_godsword' || metalTier === 'godsword') {
      // Gleaming legendary Godsword greatsword (AGS/BGS/SGS/ZGS tint!)
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: 0.72,
        roughness: 0.24,
      });
    } else if (asset.id === 'wpn_granite_maul' && metalTier !== 'tzhaar') {
      // Chiseled matte granite stone
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: 0.0,
        roughness: 0.88,
      });
    } else if (metalTier === 'granite') {
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: 0.0,
        roughness: 0.88,
      });
    } else if (metalTier === 'tzhaar' || asset.id === 'shield_obsidian') {
      // Glossy volcanic obsidian glass (Toktz-ket-xil, Tzhaar-ket-om, Dark Bow, Obsidian plate)
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: 0.44,
        roughness: 0.34,
      });
    } else if (metalTier === 'bandos') {
      // Forged battle-worn Bandos Ourg steel
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: 0.56,
        roughness: 0.4,
      });
    } else if (
      metallic &&
      (metalTier === 'barrows' || asset.id === 'helm_barrows' || asset.id === 'wpn_dharok_axe')
    ) {
      // Oxidized weathered Barrows plate steel
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: 0.54,
        roughness: 0.44,
      });
    } else {
      mat = asset.baseMaterial.clone({
        baseColor: asset.tintable ? hexToRgbNumber(tintHex) : undefined,
        metallic: metallic ? Math.max(asset.baseMaterial.metallic, 0.58) : Math.min(asset.baseMaterial.metallic, 0.08),
        roughness: metallic ? Math.min(asset.baseMaterial.roughness, 0.34) : Math.max(asset.baseMaterial.roughness, 0.78),
      });
    }

    if (this.equipMatCache.size < MAX_EQUIP_MAT_CACHE) {
      this.equipMatCache.set(key, mat);
      if (asset.id === 'cape_fire') {
        this.fireCapeMaterial = mat;
      }
      return { mat, isCached: true };
    }
    return { mat, isCached: false };
  }

  private setSlotAttachment(
    rig: Tier1RigInstance,
    slotKey: string,
    equipId: string,
    tintHex: string,
    metallic = false,
    metalTier?: string,
    itemId?: string,
    socketOverride?: 'Head' | 'Chest' | 'Pelvis' | 'Weapon_R' | 'Shield_L' | 'Cape_Back'
  ): Mesh3D | null {
    const resolvedId = resolveEquipMeshId(equipId) ?? equipId;
    const asset: EquipmentMeshAsset | undefined = this.getResolvedEquipAsset(resolvedId);
    if (!asset) {
      this.clearSlotAttachment(rig, slotKey);
      return null;
    }
    const socket = rig.boneSockets?.containers[socketOverride ?? asset.socket];
    if (!socket) return null;

    const existing = rig.attachedMeshes.get(slotKey);
    const variantTag = itemId === 'abyssal_tentacle' ? itemId : '';
    const cacheKey = `${resolvedId}:${asset.tintable ? tintHex : '_'}:${metallic ? 1 : 0}:${metalTier ?? ''}:${variantTag}`;
    const { mat: sharedMat, isCached } = this.getSharedEquipMaterial(
      cacheKey,
      asset,
      tintHex,
      metallic,
      metalTier,
      itemId
    );

    if (existing && existing.equipId === resolvedId) {
      if (!existing.sharedMat && existing.opaqueMat !== sharedMat) {
        existing.opaqueMat.destroy();
      }
      existing.opaqueMat = sharedMat;
      existing.mesh.material = rig.spectatorGhostApplied ? this.getSpectatorGhostMaterial(sharedMat) : sharedMat;
      existing.sharedMat = isCached;
      existing.mesh.visible = true;
      return existing.mesh;
    }

    this.clearSlotAttachment(rig, slotKey);

    const cast = !rig.spectatorGhostApplied && rig.assignedPlayerId !== -1 && this.shadowsEnabled;
    const mesh = new Mesh3D({
      label: `Equip_${slotKey}_${resolvedId}`,
      geometry: asset.geometry,
      material: rig.spectatorGhostApplied ? this.getSpectatorGhostMaterial(sharedMat) : sharedMat,
      castShadow: cast,
      receiveShadow: cast,
      parent: socket,
    });
    // All equipment_pack.glb meshes are authored at exact identity origin of their socket bone!
    rig.attachedMeshes.set(slotKey, { mesh, equipId: resolvedId, sharedMat: isCached, opaqueMat: sharedMat });
    return mesh;
  }

  private clearSlotAttachment(rig: Tier1RigInstance, slotKey: string): void {
    const existing = rig.attachedMeshes.get(slotKey);
    if (!existing) return;
    existing.mesh.parent?.removeChild(existing.mesh);
    if (!existing.sharedMat) {
      existing.opaqueMat.destroy();
    }
    existing.mesh.destroy();
    rig.attachedMeshes.delete(slotKey);
  }

  private playRigAnim(
    rig: Tier1RigInstance,
    clipName: string,
    forceRestart = false,
    fadeSec = CROSSFADE_SEC
  ): void {
    const player = rig.model?.player;
    const fader = rig.fader;
    if (!player || !fader) return;

    const fallbackName = CLIP_FALLBACKS[clipName];
    const targetName = player.getAnimation(clipName)
      ? clipName
      : fallbackName && player.getAnimation(fallbackName)
        ? fallbackName
        : player.getAnimation('idle')
          ? 'idle'
          : player.animationLabels[0];
    if (!targetName) return;

    const desiredSpeed =
      targetName === 'walk' ? WALK_ANIM_SPEED : targetName === 'run' ? RUN_ANIM_SPEED : 1.0;

    if (!forceRestart && rig.currentAnim === targetName) {
      if (fader.current) fader.current.animationSpeed = desiredSpeed;
      return;
    }

    const isDeath = targetName === 'death';
    const isHomeTp = targetName in HOME_TP_PHASE_BY_ANIM;
    const isHoldPose = isDeath || isHomeTp;
    const isLooping = !isHoldPose && LOOPING_ANIMS.has(targetName);
    fader.transitionTo(targetName, fadeSec, isLooping, forceRestart);
    if (fader.current) {
      fader.current.animationSpeed = desiredSpeed;
    }

    rig.currentAnim = targetName;
    if (!isLooping && !isHoldPose) {
      const dur = player.getAnimation(targetName)?.duration ?? 0.6;
      rig.oneShotPlaying = true;
      rig.oneShotDuration = dur;
      rig.oneShotRemaining = dur;
    } else {
      rig.oneShotPlaying = false;
      rig.oneShotRemaining = 0;
    }
  }

  /**
   * Apply lively procedural secondary animation to Tier-1 characters:
   * - Visible breathing & weight shift on idle (eliminates frozen-mannequin stiffness!)
   * - Authentic diagonal two-handed torso/shoulder carry on Godswords, 2H swords, Dharok's Greataxe & Granite Maul!
   * - Alert combat-ready 1H weapon angle + gentle sway
   * - Running cape billow & idle breeze on Cape_Back
   * - Visceral hit-flinch recoil on damage, Special Attack spin/lunge flair & Teleport swirl!
   */
  private applyTier1ProceduralPolish(
    rig: Tier1RigInstance,
    tr: TrackedPlayerVisual,
    clampedDt: number,
    elapsedSec: number
  ): void {
    const baseScaleX = tr.state.appearance.gender === 1 ? 0.89 : 1.0;
    const baseScaleY = tr.state.appearance.gender === 1 ? 0.97 : 1.0;
    const baseScaleZ = tr.state.appearance.gender === 1 ? 0.91 : 1.0;

    let pitchX = 0;
    let rollZ = 0;
    let offsetY = 0;
    let breathScaleY = 1.0;
    let scaleXZ = 1.0;

    const phase = elapsedSec * 2.5 + tr.state.id * 1.37;
    const isDead = tr.state.dead;
    const isIdle = !isDead && !tr.isMoving && !rig.oneShotPlaying && rig.currentAnim === 'idle';
    const isAttacking =
      rig.oneShotPlaying &&
      (rig.currentAnim.startsWith('attack_') || rig.currentAnim === 'spec_attack');

    // 1. Subtle breathing & weight-shift enhancement complementing human_base.glb's 14.5° idle clip
    if (isIdle) {
      const breath = Math.sin(phase);
      breathScaleY = 1.0 + breath * 0.008;
      rollZ += Math.sin(phase * 0.5) * 0.012;
      offsetY += Math.max(0, breath) * 0.006;
    }

    // 2. Visceral damage hit-flinch recoil
    if (tr.hitFlinchTimer > 0 && !isDead) {
      tr.hitFlinchTimer = Math.max(0, tr.hitFlinchTimer - clampedDt);
      const u = 1 - tr.hitFlinchTimer / 0.22;
      const pulse = Math.sin(u * Math.PI);
      pitchX -= 0.16 * pulse;
      offsetY -= 0.035 * pulse;
    }

    // 3. Weapon-tailored Special Attack & Teleport procedural accents (layered cleanly over baked GLB clips!)
    const weaponEntry = rig.attachedMeshes.get('weapon');
    const weaponMeshId = weaponEntry?.equipId ?? '';
    if (rig.oneShotPlaying && rig.oneShotDuration > 0.05 && !isDead) {
      const p = Math.max(0, Math.min(1, 1 - rig.oneShotRemaining / rig.oneShotDuration));
      if (rig.currentAnim === 'spec_attack' || (tr.state.animId as string) === 'spec_attack') {
        if (TWO_HANDED_WEAPON_MESHES.has(weaponMeshId)) {
          // Dramatic Godsword / 2H / Dharok leaping power-cleave accent
          const jump = Math.sin(p * Math.PI);
          offsetY += jump * 0.18;
          pitchX += Math.sin(p * Math.PI * 2) * 0.1;
        } else if (weaponMeshId === 'wpn_dragon_claws') {
          // Rapid twin Dragon Claws forward slash flurry!
          const lunge = Math.sin(p * Math.PI);
          pitchX += 0.18 * lunge;
          rollZ += Math.sin(p * Math.PI * 4) * 0.14 * lunge;
          offsetY += Math.abs(Math.sin(p * Math.PI * 2)) * 0.07;
        } else {
          const burst = Math.sin(p * Math.PI);
          pitchX += 0.12 * burst;
          offsetY += burst * 0.08;
        }
      }
      // NOTE: teleport_cast plays its clean sculpted human_base.glb clip 1:1 with ZERO procedural
      // squash/stretch/double-lift distortion across all magic teleports!
    }

    rig.modelRoot.position.set(0, offsetY, 0);
    rig.modelRoot.rotation.set(pitchX, tr.currentYaw, rollZ);
    rig.modelRoot.scale.set(baseScaleX * scaleXZ, baseScaleY * breathScaleY, baseScaleZ * scaleXZ);

    // 4. Two-Handed Diagonal Torso/Shoulder Carry (Godswords, 2H Swords, Dharok Greataxe, Granite Maul)
    //    + Alert 1H Weapon Combat Guard Angle!
    const isTwoHanded = TWO_HANDED_WEAPON_MESHES.has(weaponMeshId);
    const isHomeTpRig = rig.currentAnim in HOME_TP_PHASE_BY_ANIM;
    const isSkillingRig = Boolean(SKILLING_TEMP_TOOL[rig.currentAnim]);
    const wantCarry = isTwoHanded && !isDead && !isAttacking && !isHomeTpRig && !isSkillingRig ? 1 : 0;
    rig.twoHandCarryBlend += (wantCarry - rig.twoHandCarryBlend) * (1 - Math.exp(-14 * clampedDt));

    if (weaponEntry) {
      const m = weaponEntry.mesh;
      if (isTwoHanded && rig.twoHandCarryBlend > 0.005) {
        const b = rig.twoHandCarryBlend;
        const sway = isIdle ? Math.sin(phase) * 0.035 : tr.isMoving ? Math.sin(elapsedSec * 9) * 0.045 : 0;
        const isGraniteMaul = weaponMeshId === 'wpn_granite_maul';
        // Keep grip locked flush in Hand_R and carry upright & slightly outward/forward away from chest, pauldron & helmet! (#1218)
        const carryPitchX = isGraniteMaul ? -0.92 : -0.98;
        const carryRollZ = isGraniteMaul ? 0.3 : 0.24;
        m.position.set(0, 0, 0);
        m.rotation.set((carryPitchX + sway) * b, 0, carryRollZ * b);
      } else if (
        !isTwoHanded &&
        !isDead &&
        !isAttacking &&
        !isSkillingRig &&
        weaponMeshId !== 'wpn_net' &&
        weaponMeshId !== 'wpn_rod' &&
        weaponMeshId !== 'wpn_dragon_claws' &&
        !weaponMeshId.startsWith('wpn_shortbow') &&
        !weaponMeshId.startsWith('wpn_longbow') &&
        weaponMeshId !== 'wpn_dark_bow'
      ) {
        // Alert combat-ready 1H sword / scimitar / whip / staff slight elevation & breathing sway
        const readyAngle = tr.state.inCombat ? -0.34 : -0.16;
        const sway = isIdle ? Math.sin(phase) * 0.045 : 0;
        m.position.set(0, 0, 0);
        m.rotation.set(readyAngle + sway, 0, 0);
      } else if (weaponMeshId === 'wpn_dragon_claws') {
        // Seat right-hand Dragon Claw snugly over Hand_R fist (zero floating wrist gap!)
        m.position.set(0, -0.045, -0.015);
        m.rotation.set(0, 0, 0);
      } else {
        m.position.set(0, 0, 0);
        m.rotation.set(0, 0, 0);
      }
    }

    // 4b. Tighten left-hand twin Dragon Claw (Shield_L) flush onto Hand_L fist (incl. during emote_shrug!)
    const shieldEntry = rig.attachedMeshes.get('shield');
    if (shieldEntry && shieldEntry.equipId === 'wpn_dragon_claws_l') {
      const lm = shieldEntry.mesh;
      if (rig.currentAnim === 'emote_shrug') {
        lm.position.set(0.035, 0.075, -0.145);
        lm.rotation.set(-0.22, 0, 0);
        lm.scale.set(0.92, 0.92, 0.9);
      } else {
        lm.position.set(0.02, 0.045, -0.085);
        lm.rotation.set(0, 0, 0);
        lm.scale.set(0.94, 0.94, 0.92);
      }
    }

    // 5. Flowing Cape Billow (capes are sculpted flush at shoulder clasp & sweeping clear behind armor/skirts!)
    const capeEntry = rig.attachedMeshes.get('cape');
    if (capeEntry) {
      const isActionClip =
        !isDead &&
        !tr.isMoving &&
        (isSkillingRig || rig.currentAnim.startsWith('emote_') || isAttacking);
      const minClearAngle = rig.capeClearanceExtra ? 0.11 : 0.07;
      const targetAngle = isDead
        ? 0
        : tr.isMoving
          ? tr.ran
            ? 0.42 + Math.sin(elapsedSec * 12 + tr.state.id) * 0.06
            : 0.2 + Math.sin(elapsedSec * 7 + tr.state.id) * 0.04
          : isActionClip
            ? minClearAngle + 0.04 + Math.sin(elapsedSec * 4.5 + tr.state.id) * 0.03
            : minClearAngle + Math.sin(elapsedSec * 2.8 + tr.state.id) * 0.03;
      rig.capeBillowAngle += (targetAngle - rig.capeBillowAngle) * (1 - Math.exp(-10 * clampedDt));
      const safeAngle = isDead ? 0 : Math.max(0.06, rig.capeBillowAngle);
      capeEntry.mesh.position.set(0, 0, 0);
      capeEntry.mesh.rotation.set(
        safeAngle,
        0,
        isDead ? 0 : Math.sin(elapsedSec * 3.6 + tr.state.id) * (tr.isMoving ? 0.05 : 0.022)
      );
    }
  }

  /**
   * Frame update:
   * 1. Smooth 2-tile L-Curve 600ms Run interpolation & yaw rotation for all players
   * 2. Distance-based Hybrid LOD promotion/demotion with ±3.5m hysteresis & max 3 swaps/frame (selfId immediate!)
   * 3. Update Tier-1 BonePit Model3Ds + syncBoneSockets AND bulk-write Tier-2 BatchedMesh3D matrices & tints!
   */
  public update(dt: number, elapsedSec: number, focusX: number, focusZ: number): void {
    const now = performance.now();
    const clampedDt = Math.min(dt, 0.1);

    // Animate pulsing molten lava emissive on shared Fire Cape materials (skinned Wear_CapeFire + legacy fallback!)
    const fireCapeEmissive = 0.46 + 0.22 * Math.sin(elapsedSec * 3.8);
    if (this.fireCapeMaterial && !this.fireCapeMaterial.destroyed && this.fireCapeMaterial.emissive) {
      this.fireCapeMaterial.emissive.strength = fireCapeEmissive;
    }
    if (this.fireCapeWearMaterial && !this.fireCapeWearMaterial.destroyed && this.fireCapeWearMaterial.emissive) {
      this.fireCapeWearMaterial.emissive.strength = fireCapeEmissive;
    }

    // Step 1: Interpolate positions & gather visible candidates sorted by distance to focus (zero per-frame allocs!)
    let candCount = 0;

    for (const tracked of this.players.values()) {
      const isSelf = tracked.state.id === this.selfId;

      // Visibility across planes + RuneLite Entity Hider (hide remote players while keeping selfId visible!)
      if (tracked.plane > this.activePlane || (this.hideOtherPlayers && !isSelf)) {
        if (tracked.activeHomeTpPhase !== null) {
          tracked.activeHomeTpPhase = null;
          this.onHomeTeleportPhase?.(
            tracked.state.id,
            tracked.worldX,
            tracked.worldY,
            tracked.worldZ,
            'clear',
            tracked.currentYaw
          );
        }
        if (tracked.rig) this.releaseRig(tracked);
        tracked.tier = 0;
        continue;
      }

      // C0-Continuous 2-tile L-Curve Run Interpolation + Instant Local Click Anticipation!
      let tileX: number;
      let tileZ: number;
      let moveDx = 0;
      let moveDz = 0;
      let usingAnticipation = false;

      if (isSelf && this.localAnticipation) {
        const ant = this.localAnticipation;
        const antElapsedMs = now - ant.startedMs;
        if (antElapsedMs >= ANTICIPATION_EXPIRE_MS || tracked.state.dead || tracked.state.stunned) {
          // Server never moved off origin within grace window -> ease smoothly back to authoritative tile
          this.localAnticipation = null;
          const curVisX = tracked.worldX - 0.5;
          const curVisZ = tracked.worldZ - 0.5;
          const backDist = Math.hypot(curVisX - tracked.currX, curVisZ - tracked.currZ);
          if (backDist > 0.008) {
            tracked.interpStartX = curVisX;
            tracked.interpStartZ = curVisZ;
            tracked.interpDurationMs = Math.max(100, Math.min(240, backDist * TICK_MS));
            tracked.tickStartMs = now;
            tracked.wasMovingStep = false;
          }
        } else {
          usingAnticipation = true;
          if (ant.canAdvancePos) {
            const elapsedAntSec = Math.max(0, antElapsedMs / 1000);
            const speedTps = ant.preferRun ? 3.2 : 1.75;
            const dirX = ant.stepTileX - ant.startVisX;
            const dirZ = ant.stepTileZ - ant.startVisZ;
            const stepLen = Math.hypot(dirX, dirZ);
            // Clamp total lead-in strictly <= ANTICIPATION_MAX_LEAD_TILES (0.65t) from origin
            const maxDist = Math.min(ANTICIPATION_MAX_LEAD_TILES, stepLen);
            const leadDist =
              maxDist > 1e-4
                ? maxDist * (1 - Math.exp((-speedTps * elapsedAntSec) / Math.max(0.05, maxDist)))
                : 0;
            const frac = stepLen > 1e-4 ? leadDist / stepLen : 0;
            tileX = ant.startVisX + dirX * frac;
            tileZ = ant.startVisZ + dirZ * frac;
            moveDx = ant.stepTileX - ant.originTileX;
            moveDz = ant.stepTileZ - ant.originTileZ;
            tracked.isMoving = true;
            tracked.ran = ant.preferRun;
          } else {
            // Immediate tile blocked (wall/obstacle): rotate cleanly toward destination without advancing
            tileX = tracked.worldX - 0.5;
            tileZ = tracked.worldZ - 0.5;
            moveDx = ant.destTileX - ant.originTileX;
            moveDz = ant.destTileZ - ant.originTileZ;
            tracked.isMoving = false;
          }
        }
      }

      if (!usingAnticipation) {
        const dur = Math.max(1, tracked.interpDurationMs);
        const rawT = (now - tracked.tickStartMs) / dur;
        const t = Math.max(0, Math.min(1, rawT));

        const hasDistinctMid =
          tracked.wasMovingStep &&
          tracked.ran &&
          (tracked.midX !== tracked.prevX || tracked.midZ !== tracked.prevZ) &&
          (tracked.midX !== tracked.currX || tracked.midZ !== tracked.currZ);

        if (hasDistinctMid) {
          // Arc-length parameterized 2-tile L-curve from live C0 interpStart -> mid -> curr!
          const len1 = Math.hypot(tracked.midX - tracked.interpStartX, tracked.midZ - tracked.interpStartZ);
          const len2 = Math.hypot(tracked.currX - tracked.midX, tracked.currZ - tracked.midZ);
          const totalLen = len1 + len2;
          const midSplit = totalLen > 1e-4 ? Math.max(0.05, Math.min(0.95, len1 / totalLen)) : 0.5;

          if (t < midSplit) {
            const u = t / midSplit;
            tileX = tracked.interpStartX + (tracked.midX - tracked.interpStartX) * u;
            tileZ = tracked.interpStartZ + (tracked.midZ - tracked.interpStartZ) * u;
            moveDx = tracked.midX - tracked.prevX;
            moveDz = tracked.midZ - tracked.prevZ;
          } else {
            const u = (t - midSplit) / Math.max(1e-4, 1 - midSplit);
            tileX = tracked.midX + (tracked.currX - tracked.midX) * u;
            tileZ = tracked.midZ + (tracked.currZ - tracked.midZ) * u;
            moveDx = tracked.currX - tracked.midX;
            moveDz = tracked.currZ - tracked.midZ;
          }
        } else {
          tileX = tracked.interpStartX + (tracked.currX - tracked.interpStartX) * t;
          tileZ = tracked.interpStartZ + (tracked.currZ - tracked.interpStartZ) * t;
          moveDx = tracked.wasMovingStep
            ? tracked.currX - tracked.prevX
            : tracked.currX - tracked.interpStartX;
          moveDz = tracked.wasMovingStep
            ? tracked.currZ - tracked.prevZ
            : tracked.currZ - tracked.interpStartZ;
        }

        // 180ms walk/run jitter grace (rawT < 1.30) keeps continuous run/walk in-phase across WAN jitter!
        const settlingRemainder =
          !tracked.wasMovingStep &&
          t < 0.96 &&
          Math.hypot(tracked.currX - tracked.interpStartX, tracked.currZ - tracked.interpStartZ) > 0.04;
        tracked.isMoving =
          (tracked.wasMovingStep && rawT < WALK_ANIM_GRACE_T) || settlingRemainder;
      }

      // Exponential residual error decay (melts any lag-spike offset smoothly without popping!)
      if (tracked.errX !== 0 || tracked.errZ !== 0) {
        const errDecay = Math.exp(-ERR_DECAY_RATE * clampedDt);
        tracked.errX *= errDecay;
        tracked.errZ *= errDecay;
        if (Math.abs(tracked.errX) < 1e-4) tracked.errX = 0;
        if (Math.abs(tracked.errZ) < 1e-4) tracked.errZ = 0;
      }

      const sState = tracked.state as SpectatorPlayerState;
      const isSpectatingSelf =
        isSelf &&
        (this.selfSpectatorOverride !== null
          ? this.selfSpectatorOverride
          : this.selfSpectatorPose !== null || Boolean(sState.spectator));
      const spectatorFlyY = isSpectatingSelf
        ? Math.max(
            0,
            Math.min(
              SPECTATOR_MAX_FLY_Y_CLAMP,
              this.selfSpectatorOverride !== null ? this.selfSpectatorFlyY : (sState.flyY ?? 0)
            )
          )
        : 0;

      if (isSpectatingSelf && this.selfSpectatorPose) {
        tracked.worldX = this.selfSpectatorPose.worldX;
        tracked.worldZ = this.selfSpectatorPose.worldZ;
        const groundY = getTileHeight(this.worldMap, tracked.plane, tracked.worldX, tracked.worldZ);
        tracked.worldY = groundY + spectatorFlyY + SPECTATOR_HOVER_OFFSET_Y + Math.sin(elapsedSec * 2.4) * 0.09;
        tracked.isMoving = false;
        tracked.ran = false;
        if (this.selfSpectatorPose.yaw !== undefined) {
          tracked.targetYaw = this.selfSpectatorPose.yaw;
        }
        tracked.currentYaw = lerpAngle(tracked.currentYaw, tracked.targetYaw, 1 - Math.exp(-18 * clampedDt));
      } else {
        tracked.worldX = tileX! + tracked.errX + 0.5;
        tracked.worldZ = tileZ! + tracked.errZ + 0.5;
        const groundY = getTileHeight(this.worldMap, tracked.plane, tracked.worldX, tracked.worldZ);
        tracked.worldY = isSpectatingSelf
          ? groundY + spectatorFlyY + SPECTATOR_HOVER_OFFSET_Y + Math.sin(elapsedSec * 2.4) * 0.09
          : groundY;

        if ((tracked.isMoving || usingAnticipation) && (moveDx !== 0 || moveDz !== 0)) {
          // Compute yaw pointing along live L-curve motion segment (+Z is yaw 0, +X is +PI/2)
          tracked.targetYaw = Math.atan2(moveDx, moveDz);
        } else {
          tracked.targetYaw = osrsFacingToYaw(tracked.state.facing);
        }
        const turnSpeed = usingAnticipation ? 24 : 18;
        tracked.currentYaw = lerpAngle(
          tracked.currentYaw,
          tracked.targetYaw,
          1 - Math.exp(-turnSpeed * clampedDt)
        );
      }

      // Sync 3-phase Home Teleport ritual VFX ('draw' -> 'read' -> 'rise' -> 'clear') across Tier-1 & Tier-2!
      const desiredHomeTpPhase: 'draw' | 'read' | 'rise' | null =
        tracked.state.dead || tracked.isMoving || tracked.state.stunned
          ? null
          : (HOME_TP_PHASE_BY_ANIM[tracked.state.animId] ?? null);
      if (desiredHomeTpPhase !== tracked.activeHomeTpPhase) {
        tracked.activeHomeTpPhase = desiredHomeTpPhase;
        this.onHomeTeleportPhase?.(
          tracked.state.id,
          tracked.worldX,
          tracked.worldY,
          tracked.worldZ,
          desiredHomeTpPhase ?? 'clear',
          tracked.currentYaw
        );
      }

      const dx = tracked.worldX - focusX;
      const dz = tracked.worldZ - focusZ;
      // Local player always sorts first (-100), and existing Tier-1 players get ±3.5m hysteresis to prevent crowd LOD flicker!
      let sortMetric: number;
      if (tracked.state.id === this.selfId) {
        sortMetric = -100;
      } else {
        const dist = Math.hypot(dx, dz);
        sortMetric = Math.max(0, dist - (tracked.tier === 1 ? 3.5 : 0));
      }

      let slot = this.candidateSlotPool[candCount];
      if (!slot) {
        slot = { tracked, sortMetric };
        this.candidateSlotPool[candCount] = slot;
      } else {
        slot.tracked = tracked;
        slot.sortMetric = sortMetric;
      }
      this.visibleCandidatesBuf[candCount] = slot;
      candCount++;
    }

    this.visibleCandidatesBuf.length = candCount;
    this.visibleCandidatesBuf.sort(compareVisibleCandidates);

    // Step 2: Assign Tier 1 (up to MAX_TIER1_PLAYERS, staggered max 3 rig swaps/frame; selfId immediate!) vs Tier 2
    const tier1Limit = Math.min(MAX_TIER1_PLAYERS, candCount);

    // Release rigs from anyone demoted out of Tier 1 first
    for (let i = tier1Limit; i < candCount; i++) {
      const tr = this.visibleCandidatesBuf[i].tracked;
      if (tr.rig) this.releaseRig(tr);
    }

    let t1 = 0;
    let t2 = 0;
    let swapsThisFrame = 0;

    // Direct typed-array handles for zero-copy Tier-2 BatchedMesh3D writes!
    const matView = this.tier2Batch.matrices;
    const matData = matView.data;
    const matStride = matView.stride;
    const matOffset = matView.offset;

    const instView = this.tier2Batch.instanceData;
    const tintData = instView.data;
    const tintStride = instView.stride;
    const tintOffset = instView.offset + instView.fields.tint;

    const writeSlotMat = (slotIdx: number, elems: ArrayLike<number>): void => {
      const o = matOffset + slotIdx * matStride;
      for (let k = 0; k < 16; k++) {
        matData[o + k] = elems[k];
      }
    };

    const writeSlotTint = (slotIdx: number, hex: string, isMetal = false): void => {
      hexToLinearTuple(hex, _linTint);
      const o = tintOffset + slotIdx * tintStride;
      tintData[o] = _linTint[0];
      tintData[o + 1] = _linTint[1];
      tintData[o + 2] = _linTint[2];
      tintData[o + 3] = isMetal ? 1.0 : 0.0;
    };

    for (let i = 0; i < candCount; i++) {
      const tr = this.visibleCandidatesBuf[i].tracked;
      const wantsTier1 = i < tier1Limit;
      if (wantsTier1 && !tr.rig) {
        const isSelf = tr.state.id === this.selfId;
        if (isSelf) {
          tr.rig = this.acquireRig(tr.state.id);
        } else if (swapsThisFrame < MAX_TIER1_SWAPS_PER_FRAME) {
          tr.rig = this.acquireRig(tr.state.id);
          if (tr.rig) swapsThisFrame++;
        }
      }

      if (wantsTier1 && tr.rig) {
        tr.tier = 1;
        const rig = tr.rig;
        t1++;
        rig.container.visible = true;
        rig.container.position.set(tr.worldX, tr.worldY, tr.worldZ);
        rig.modelRoot.rotation.y = tr.currentYaw;

        // Resolve animation state machine BEFORE equipment sync so skilling temp tools swap on frame 0!
        const sState = tr.state as SpectatorPlayerState;
        const isSpectatingSelf =
          tr.state.id === this.selfId &&
          (this.selfSpectatorOverride !== null
            ? this.selfSpectatorOverride
            : this.selfSpectatorPose !== null || Boolean(sState.spectator));
        const holdingBow = isBowWeaponNumId(tr.state.visibleEquip.weapon);
        const staleBowPose = rig.currentAnim === 'attack_bow' && !holdingBow;

        if (isSpectatingSelf) {
          tr.pendingOneShot = null;
          tr.pendingWeaponReset = false;
          rig.oneShotPlaying = false;
          rig.oneShotRemaining = 0;
          this.playRigAnim(rig, 'idle', false, CROSSFADE_SEC);
        } else if (tr.state.dead) {
          tr.pendingWeaponReset = false;
          tr.pendingHomeTpRestart = false;
          this.playRigAnim(rig, 'death', false);
        } else if (tr.pendingWeaponReset || staleBowPose) {
          tr.pendingWeaponReset = false;
          rig.oneShotPlaying = false;
          rig.oneShotRemaining = 0;
          const resetClip = tr.isMoving ? (tr.ran ? 'run' : 'walk') : 'idle';
          this.playRigAnim(rig, resetClip, true, WEAPON_RESET_CROSSFADE_SEC);
        } else if (tr.state.animId in HOME_TP_PHASE_BY_ANIM && !tr.isMoving && !tr.state.stunned) {
          // 16-tick (9.6s) 3-phase OSRS Home Teleport ritual: play & hold final pose until next phase/landing!
          const restartPhase = tr.pendingHomeTpRestart;
          tr.pendingHomeTpRestart = false;
          tr.pendingOneShot = null;
          rig.oneShotPlaying = false;
          rig.oneShotRemaining = 0;
          this.playRigAnim(rig, tr.state.animId, restartPhase, 0.14);
        } else if (tr.pendingOneShot) {
          this.playRigAnim(rig, tr.pendingOneShot, true);
          tr.pendingOneShot = null;
        } else if (rig.oneShotPlaying) {
          rig.oneShotRemaining -= clampedDt;
          const finishedInPlayer = Boolean(rig.fader?.current && !rig.fader.current.playing);
          const cancelledEmoteByMove = tr.isMoving && rig.currentAnim.startsWith('emote_');
          if (rig.oneShotRemaining <= 0.04 || finishedInPlayer || cancelledEmoteByMove) {
            rig.oneShotPlaying = false;
            rig.oneShotRemaining = 0;
            const fallbackClip = tr.isMoving ? (tr.ran ? 'run' : 'walk') : 'idle';
            this.playRigAnim(
              rig,
              fallbackClip,
              false,
              cancelledEmoteByMove ? WALK_START_CROSSFADE_SEC : CROSSFADE_SEC
            );
          }
        } else if (tr.state.stunned) {
          this.playRigAnim(rig, 'stun', false);
        } else if (tr.isMoving) {
          const fromIdle = rig.currentAnim === 'idle' || rig.currentAnim === '';
          this.playRigAnim(rig, tr.ran ? 'run' : 'walk', false, fromIdle ? WALK_START_CROSSFADE_SEC : CROSSFADE_SEC);
        } else if (LOOPING_ANIMS.has(tr.state.animId) && tr.state.animId !== 'walk' && tr.state.animId !== 'run') {
          this.playRigAnim(rig, tr.state.animId, false);
        } else {
          this.playRigAnim(rig, 'idle', false);
        }

        // Sync appearance & bone-attached equipment AFTER state machine so temp skilling tools match live clip!
        this.syncRigAppearanceAndEquipment(rig, tr, isSpectatingSelf);

        // Hide equipped main-hand (weapon) and off-hand (shield / twin off-hand claw) during emotes,
        // Home Teleport ritual (reading spellbook!), and kneeling bone burial! (#862, #1218)
        const hideHandsForAction =
          rig.currentAnim.startsWith('emote_') ||
          rig.currentAnim in HOME_TP_PHASE_BY_ANIM ||
          rig.currentAnim === 'bury';
        const wpnEntry = rig.attachedMeshes.get('weapon');
        if (wpnEntry) wpnEntry.mesh.visible = !hideHandsForAction;
        const shdEntry = rig.attachedMeshes.get('shield');
        if (shdEntry) shdEntry.mesh.visible = !hideHandsForAction;

        // Advance animation player and IMMEDIATELY sync all 6 bone socket containers (0-frame lag!)
        if (rig.fader) {
          rig.fader.update(clampedDt);
        }
        if (rig.boneSockets) {
          syncBoneSockets(rig.boneSockets);
        }
        // Apply procedural 2H weapon carry, lively breathing, cape billow, hit-flinch & spec/teleport flourishes!
        this.applyTier1ProceduralPolish(rig, tr, clampedDt, elapsedSec);
      } else if (t2 < MAX_TIER2_PLAYERS) {
        // Tier-2 GPU-Instanced BatchedMesh3D crowd player with animated stride, combat lunge & PBR gear parity!
        tr.tier = 2;
        const base = t2 * TIER2_PARTS_PER_PLAYER;
        const stridePhase = elapsedSec * (tr.ran ? 14 : 7.5) + tr.state.id;
        const bob = tr.isMoving
          ? Math.abs(Math.sin(stridePhase)) * (tr.ran ? 0.085 : 0.025)
          : !tr.state.dead
            ? Math.sin(elapsedSec * 2.4 + tr.state.id) * 0.012
            : 0;
        const scaleY = tr.state.dead ? 0.25 : tr.state.appearance.gender === 1 ? 0.97 : 1.0;
        const strideYaw = tr.isMoving ? Math.sin(stridePhase) * (tr.ran ? 0.1 : 0.04) : 0;
        const leanPitch = tr.state.dead
          ? 0
          : tr.isMoving
            ? tr.ran
              ? 0.14
              : 0.0
            : tr.state.animId.startsWith('attack_')
              ? Math.sin(elapsedSec * 12 + tr.state.id) * 0.16
              : 0;

        _tmpPos.set(tr.worldX, tr.worldY + bob, tr.worldZ);
        _tmpQuat.setFromAxisAngle(_upAxis, tr.currentYaw + strideYaw);
        if (leanPitch !== 0) {
          _tmpQuatTilt.setFromAxisAngle(_rightAxis, leanPitch);
          _tmpQuat.multiply(_tmpQuatTilt);
        }
        _tmpScale.set(1, scaleY, 1);
        _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
        const elems = _tmpMat.elements;

        // +0: Body
        writeSlotMat(base + 0, elems);
        writeSlotTint(base + 0, tr.torsoTintHex, tr.torsoIsMetal);
        this.setTier2SlotVisible(base + 0, true);

        // +1: Limbs
        writeSlotMat(base + 1, elems);
        this.setTier2SlotVisible(base + 1, true);

        // +2: Cape (always matte cloth)
        if (tr.capeTintHex && !tr.state.dead) {
          writeSlotMat(base + 2, elems);
          writeSlotTint(base + 2, tr.capeTintHex, false);
          this.setTier2SlotVisible(base + 2, true);
        } else {
          this.setTier2SlotVisible(base + 2, false);
        }

        // +3: Helm (gleaming metal for helms, matte cloth/leather for wizard hats & coifs!)
        if (tr.helmTintHex && !tr.state.dead) {
          writeSlotMat(base + 3, elems);
          writeSlotTint(base + 3, tr.helmTintHex, tr.helmIsMetal);
          this.setTier2SlotVisible(base + 3, true);
        } else {
          this.setTier2SlotVisible(base + 3, false);
        }

        // +4: Weapon (gleaming metal for swords/scimitars, matte wood for bows/staves; hidden during emotes/home_tp/bury!)
        const tier2HideHands =
          !tr.isMoving &&
          (tr.state.animId.startsWith('emote_') ||
            tr.state.animId in HOME_TP_PHASE_BY_ANIM ||
            tr.state.animId === 'bury');
        if (tr.weaponTintHex && !tr.state.dead && !tier2HideHands) {
          writeSlotMat(base + 4, elems);
          writeSlotTint(base + 4, tr.weaponTintHex, tr.weaponIsMetal);
          this.setTier2SlotVisible(base + 4, true);
        } else {
          this.setTier2SlotVisible(base + 4, false);
        }

        // +5: Shield (gleaming metal for kite/sq shields, matte wood for wooden shields; hidden during emotes/home_tp/bury!)
        if (tr.shieldTintHex && !tr.state.dead && !tier2HideHands) {
          writeSlotMat(base + 5, elems);
          writeSlotTint(base + 5, tr.shieldTintHex, tr.shieldIsMetal);
          this.setTier2SlotVisible(base + 5, true);
        } else {
          this.setTier2SlotVisible(base + 5, false);
        }

        // +6: Classic Blob Shadow (only when directional shadows are disabled)
        if (!this.shadowsEnabled) {
          _tmpPos.set(tr.worldX, tr.worldY + 0.03, tr.worldZ);
          _tmpQuat.identity();
          _tmpScale.set(0.82, 1, 0.82);
          _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
          writeSlotMat(base + 6, _tmpMat.elements);
          this.setTier2SlotVisible(base + 6, true);
        } else {
          this.setTier2SlotVisible(base + 6, false);
        }

        t2++;
      } else {
        tr.tier = 0;
      }
    }

    // Hide any newly unused Tier-2 slots
    for (let i = t2; i < this.tier2Count; i++) {
      const base = i * TIER2_PARTS_PER_PLAYER;
      for (let p = 0; p < TIER2_PARTS_PER_PLAYER; p++) {
        this.setTier2SlotVisible(base + p, false);
      }
    }

    this.tier2Batch.visible = t2 > 0;
    if (t2 > 0) {
      const uploadSlots = t2 * TIER2_PARTS_PER_PLAYER;
      matView.update(0, uploadSlots);
      instView.update(0, uploadSlots);
    }

    this.tier1Count = t1;
    this.tier2Count = t2;
    this.lastFrameTier1Swaps = swapsThisFrame;
  }

  public getTrackedPlayers(): IterableIterator<TrackedPlayerVisual> {
    return this.players.values();
  }

  public getPlayer(id: number): TrackedPlayerVisual | undefined {
    return this.players.get(id);
  }

  public getSelfPlayer(): TrackedPlayerVisual | undefined {
    return this.players.get(this.selfId);
  }

  public getStats(): { total: number; tier1: number; tier2: number } {
    return {
      total: this.tier1Count + this.tier2Count,
      tier1: this.tier1Count,
      tier2: this.tier2Count,
    };
  }

  public getCrowdMetrics(): { tracked: number; equipMatCacheSize: number; lastTier1Swaps: number } {
    return {
      tracked: this.players.size,
      equipMatCacheSize: this.equipMatCache.size,
      lastTier1Swaps: this.lastFrameTier1Swaps,
    };
  }

  /**
   * Create a live rotating 3D Blender Character Makeover preview directly inside MakeoverModal's <canvas>
   * using @pixi/3d's single-renderer offscreen View3D + RenderTexture + guarded extract.canvas blit!
   * (Shares the exact GPU GeometryAtlas with the world renderer — ZERO extra WebGL/WebGPU context!)
   */
  public createMakeoverPreview(
    canvas: HTMLCanvasElement,
    initialAppearance: PlayerAppearance = DEFAULT_APPEARANCE
  ): MakeoverPreviewController {
    const sm = this.sceneManager;
    if (!sm || this.disposed) {
      return {
        updateAppearance() {},
        setYaw() {},
        rotateBy() {},
        setAutoRotate() {},
        resize() {},
        dispose() {},
      };
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rawInitW = canvas.clientWidth || canvas.width || 180;
    const rawInitH = canvas.clientHeight || canvas.height || 240;
    const initW = Math.max(1, Math.round(Number.isFinite(rawInitW) && rawInitW > 0 ? rawInitW : 180));
    const initH = Math.max(1, Math.round(Number.isFinite(rawInitH) && rawInitH > 0 ? rawInitH : 240));
    canvas.width = Math.round(initW * dpr);
    canvas.height = Math.round(initH * dpr);

    const { previewView, renderTexture } = sm.createOffscreenPreviewView(initW, initH);
    previewView.camera.position.set(0, 1.15, 3.35);
    previewView.camera.lookAt({ x: 0, y: 0.92, z: 0 });

    const previewRoot = new Container3D({ label: 'MakeoverPreviewRoot', parent: previewView.root });

    const keyLight = new DirectionalLight({
      label: 'MakeoverKeyLight',
      color: 0xfff3d8,
      intensity: 1.9,
      castShadow: false,
      parent: previewRoot,
    });
    keyLight.position.set(-2.5, 4.2, 3.0);
    keyLight.lookAt({ x: 0, y: 0.92, z: 0 });

    const rimLight = new DirectionalLight({
      label: 'MakeoverRimLight',
      color: 0xb8d8f8,
      intensity: 0.55,
      castShadow: false,
      parent: previewRoot,
    });
    rimLight.position.set(2.8, 2.2, -2.6);
    rimLight.lookAt({ x: 0, y: 0.92, z: 0 });

    new AmbientLight({
      label: 'MakeoverAmbient',
      color: 0xfff9ee,
      intensity: 0.2,
      parent: previewRoot,
    });

    // HDOS beveled carved stone pedestal disc
    const pedGeo = new CylinderGeometry({
      radiusTop: 0.56,
      radiusBottom: 0.64,
      height: 0.12,
      radialSegments: 12,
    });
    const pedMat = createHdosPbrMaterial({
      label: 'MakeoverPedestalMat',
      baseColor: '#6B6256',
      vertexColors: false,
      roughness: 0.86,
      metallic: 0.06,
    });
    const pedestal = new Mesh3D({
      label: 'MakeoverPedestal',
      geometry: pedGeo,
      material: pedMat,
      castShadow: false,
      receiveShadow: false,
      parent: previewRoot,
    });
    pedestal.position.y = -0.06;

    let currentApp: PlayerAppearance = { ...initialAppearance };
    let yaw = 0.25;
    let autoRotate = true;
    let disposed = false;
    let gpuCleaned = false;
    let extracting = false;
    let pendingResize: { w: number; h: number } | null = null;
    let rafId = 0;

    let previewRig: Tier1RigInstance | null = null;

    const cleanupGpu = () => {
      if (gpuCleaned) return;
      gpuCleaned = true;
      if (previewRig) {
        this.destroyTier1Rig(previewRig, previewRoot);
        previewRig = null;
      }
      pedGeo.destroy(true);
      pedMat.destroy();
      renderTexture.destroy(true);
      previewView.destroy({ children: true });
    };

    const applyAppearanceToPreview = () => {
      if (!previewRig) return;
      const fakeTracked: TrackedPlayerVisual = {
        state: {
          id: -1,
          name: 'Preview',
          plane: 0,
          prevX: 0,
          prevZ: 0,
          midX: 0,
          midZ: 0,
          x: 0,
          z: 0,
          ran: false,
          facing: 0,
          animId: 'idle',
          animSeq: 0,
          combatLevel: 3,
          hp: 10,
          maxHp: 10,
          inCombat: false,
          stunned: false,
          dead: false,
          overheadPrayer: 0,
          appearance: currentApp,
          visibleEquip: {},
        },
        prevX: 0,
        prevZ: 0,
        midX: 0,
        midZ: 0,
        currX: 0,
        currZ: 0,
        interpStartX: 0,
        interpStartZ: 0,
        interpDurationMs: TICK_MS,
        errX: 0,
        errZ: 0,
        lastMoveTick: 0,
        serverPrevX: 0,
        serverPrevZ: 0,
        serverCurrX: 0,
        serverCurrZ: 0,
        wasMovingStep: false,
        ran: false,
        plane: 0,
        tickStartMs: 0,
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        currentYaw: yaw,
        targetYaw: yaw,
        isMoving: false,
        lastAnimSeq: 0,
        lastAnimId: 'idle',
        pendingOneShot: null,
        activeHomeTpPhase: null,
        pendingHomeTpRestart: false,
        lastWeaponId: 0,
        lastShieldId: 0,
        pendingWeaponReset: false,
        lastSeenTick: 0,
        lastHp: 10,
        hitFlinchTimer: 0,
        tier: 1,
        rig: previewRig,
        torsoTintHex: TORSO_COLORS[currentApp.torsoColor] ?? TORSO_COLORS[0],
        torsoIsMetal: false,
        capeTintHex: null,
        helmTintHex: null,
        helmIsMetal: false,
        weaponTintHex: null,
        weaponIsMetal: false,
        shieldTintHex: null,
        shieldIsMetal: false,
        lastCombatMs: 0,
      };
      this.syncRigAppearanceAndEquipment(previewRig, fakeTracked);
      if (previewRig.boneSockets) syncBoneSockets(previewRig.boneSockets);
    };

    const renderer = this;
    const applyResizeNow = (rw: number, rh: number) => {
      if (disposed || renderer.disposed || gpuCleaned) return;
      const curDpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rw * curDpr));
      canvas.height = Math.max(1, Math.round(rh * curDpr));
      previewView.setSize(rw, rh);
      renderTexture.resize(rw, rh);
    };

    const mountRig = () => {
      if (disposed || this.disposed) return;
      if (previewRig) {
        this.destroyTier1Rig(previewRig, previewRoot);
        previewRig = null;
      }
      previewRig = this.createTier1Rig(previewRoot, false);
      previewRig.assignedPlayerId = -1;
      previewRig.container.visible = true;
      previewRig.modelRoot.rotation.y = yaw;
      this.playRigAnim(previewRig, 'idle', true);
      applyAppearanceToPreview();
    };

    mountRig();
    const unsub = this.assets.onCharacterAssetsLoaded(() => {
      mountRig();
    });
    void this.assets.loadHumanBase();
    void this.assets.loadEquipmentPack();

    let lastTime = performance.now();
    const tick = (now: number) => {
      if (disposed || this.disposed) {
        if (!extracting) cleanupGpu();
        return;
      }
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      if (autoRotate) yaw += dt * 0.65;
      if (previewRig) {
        previewRig.modelRoot.rotation.y = yaw;
        if (previewRig.fader) {
          previewRig.fader.update(dt);
        }
        if (previewRig.boneSockets) {
          syncBoneSockets(previewRig.boneSockets);
        }
      }

      if (sm.initialized && !extracting && canvas.width > 0 && canvas.height > 0) {
        extracting = true;
        sm.renderOffscreenView(previewView, renderTexture);
        void sm
          .extractRenderTextureToCanvas(renderTexture, canvas)
          .catch(() => {
            // Ignore transient extract errors during teardown/resize
          })
          .finally(() => {
            extracting = false;
            if (disposed || this.disposed) {
              cleanupGpu();
            } else if (pendingResize) {
              const next = pendingResize;
              pendingResize = null;
              applyResizeNow(next.w, next.h);
            }
          });
      }
    };
    rafId = requestAnimationFrame(tick);

    return {
      updateAppearance(appearance: PlayerAppearance) {
        if (disposed || renderer.disposed) return;
        currentApp = { ...appearance };
        applyAppearanceToPreview();
      },
      setYaw(yawRad: number) {
        if (!Number.isFinite(yawRad)) return;
        yaw = yawRad;
        if (previewRig) previewRig.modelRoot.rotation.y = yaw;
      },
      rotateBy(deltaRad: number) {
        if (!Number.isFinite(deltaRad)) return;
        yaw += deltaRad;
        if (previewRig) previewRig.modelRoot.rotation.y = yaw;
      },
      setAutoRotate(enabled: boolean) {
        autoRotate = enabled;
      },
      resize(width?: number, height?: number) {
        if (disposed || renderer.disposed) return;
        const rawW = width ?? (canvas.clientWidth || 180);
        const rawH = height ?? (canvas.clientHeight || 240);
        if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) return;
        const rw = Math.max(1, Math.round(rawW));
        const rh = Math.max(1, Math.round(rawH));
        if (extracting) {
          // Defer framebuffer/canvas resize until in-flight GPU extract completes (mobile orientation flip safety!)
          pendingResize = { w: rw, h: rh };
          return;
        }
        pendingResize = null;
        applyResizeNow(rw, rh);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        pendingResize = null;
        cancelAnimationFrame(rafId);
        unsub();
        if (!extracting) {
          cleanupGpu();
        }
      },
    };
  }

  /**
   * One-shot helper for rendering a single appearance snapshot into a canvas.
   */
  public async renderCharacterPreview(
    canvas: HTMLCanvasElement,
    appearance: PlayerAppearance,
    yawRad = 0.3
  ): Promise<void> {
    if (!this.sceneManager || this.disposed) return;
    await Promise.all([this.sceneManager.ready, this.assets.loadHumanBase(), this.assets.loadEquipmentPack()]);
    if (this.disposed) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rawW = canvas.clientWidth || canvas.width || 180;
    const rawH = canvas.clientHeight || canvas.height || 240;
    const w = Math.max(1, Math.round(Number.isFinite(rawW) && rawW > 0 ? rawW : 180));
    const h = Math.max(1, Math.round(Number.isFinite(rawH) && rawH > 0 ? rawH : 240));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const { previewView, renderTexture } = this.sceneManager.createOffscreenPreviewView(w, h);
    previewView.camera.position.set(0, 1.15, 3.35);
    previewView.camera.lookAt({ x: 0, y: 0.92, z: 0 });

    const previewRoot = new Container3D({ label: 'SnapshotPreviewRoot', parent: previewView.root });
    const keyLight = new DirectionalLight({ color: 0xfff3d8, intensity: 1.9, castShadow: false, parent: previewRoot });
    keyLight.position.set(-2.5, 4.2, 3.0);
    keyLight.lookAt({ x: 0, y: 0.92, z: 0 });
    const rimLight = new DirectionalLight({ color: 0xb8d8f8, intensity: 0.55, castShadow: false, parent: previewRoot });
    rimLight.position.set(2.8, 2.2, -2.6);
    rimLight.lookAt({ x: 0, y: 0.92, z: 0 });
    new AmbientLight({ color: 0xfff9ee, intensity: 0.2, parent: previewRoot });

    const rig = this.createTier1Rig(previewRoot, false);
    rig.assignedPlayerId = -1;
    rig.container.visible = true;
    rig.modelRoot.rotation.y = yawRad;
    this.syncRigAppearanceAndEquipment(rig, {
      state: {
        id: -1,
        name: 'Preview',
        plane: 0,
        prevX: 0,
        prevZ: 0,
        midX: 0,
        midZ: 0,
        x: 0,
        z: 0,
        ran: false,
        facing: 0,
        animId: 'idle',
        animSeq: 0,
        combatLevel: 3,
        hp: 10,
        maxHp: 10,
        inCombat: false,
        stunned: false,
        dead: false,
        overheadPrayer: 0,
        appearance,
        visibleEquip: {},
      },
      prevX: 0,
      prevZ: 0,
      midX: 0,
      midZ: 0,
      currX: 0,
      currZ: 0,
      interpStartX: 0,
      interpStartZ: 0,
      interpDurationMs: TICK_MS,
      errX: 0,
      errZ: 0,
      lastMoveTick: 0,
      serverPrevX: 0,
      serverPrevZ: 0,
      serverCurrX: 0,
      serverCurrZ: 0,
      wasMovingStep: false,
      ran: false,
      plane: 0,
      tickStartMs: 0,
      worldX: 0,
      worldY: 0,
      worldZ: 0,
      currentYaw: yawRad,
      targetYaw: yawRad,
      isMoving: false,
      lastAnimSeq: 0,
      lastAnimId: 'idle',
      pendingOneShot: null,
      activeHomeTpPhase: null,
      pendingHomeTpRestart: false,
      lastWeaponId: 0,
      lastShieldId: 0,
      pendingWeaponReset: false,
      lastSeenTick: 0,
      lastHp: 10,
      hitFlinchTimer: 0,
      tier: 1,
      rig,
      torsoTintHex: TORSO_COLORS[appearance.torsoColor] ?? TORSO_COLORS[0],
      torsoIsMetal: false,
      capeTintHex: null,
      helmTintHex: null,
      helmIsMetal: false,
      weaponTintHex: null,
      weaponIsMetal: false,
      shieldTintHex: null,
      shieldIsMetal: false,
      lastCombatMs: 0,
    });
    this.playRigAnim(rig, 'idle', true);
    rig.fader?.update(0);
    if (rig.boneSockets) syncBoneSockets(rig.boneSockets);

    try {
      this.sceneManager.renderOffscreenView(previewView, renderTexture);
      await this.sceneManager.extractRenderTextureToCanvas(renderTexture, canvas);
    } finally {
      this.destroyTier1Rig(rig, previewRoot);
      renderTexture.destroy(true);
      previewView.destroy({ children: true });
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.unsubAssets?.();
    for (let i = 0; i < this.rigPool.length; i++) {
      this.destroyTier1Rig(this.rigPool[i], this.group);
    }
    this.rigPool.length = 0;

    for (const mat of this.spectatorGhostMatCache.values()) {
      mat.destroy();
    }
    this.spectatorGhostMatCache.clear();
    for (const mat of this.bodyMatCache.values()) {
      mat.destroy();
    }
    this.bodyMatCache.clear();
    for (const mat of this.equipMatCache.values()) {
      mat.destroy();
    }
    this.equipMatCache.clear();
    this.fireCapeMaterial = null;
    this.fireCapeWearMaterial = null;
    this.localAnticipation = null;

    this.visibleCandidatesBuf.length = 0;
    this.candidateSlotPool.length = 0;
    if (this.onHomeTeleportPhase) {
      for (const tracked of this.players.values()) {
        if (tracked.activeHomeTpPhase !== null) {
          tracked.activeHomeTpPhase = null;
          this.onHomeTeleportPhase(
            tracked.state.id,
            tracked.worldX,
            tracked.worldY,
            tracked.worldZ,
            'clear',
            tracked.currentYaw
          );
        }
      }
      this.onHomeTeleportPhase = null;
    }
    this.players.clear();

    this.group.removeChild(this.tier2Batch);
    this.tier2Batch.destroy();
    this.tier2BodyMat.destroy();
    this.tier2LimbsMat.destroy();
    this.tier2CapeMat.destroy();
    this.tier2MetalMat.destroy();
    this.tier2CapeGeo.destroy(true);
    this.tier2HelmGeo.destroy(true);
    this.tier2WeaponGeo.destroy(true);
    this.tier2ShieldGeo.destroy(true);
    this.proceduralSpadeAsset.geometry.destroy(true);
    this.proceduralSpadeAsset.baseMaterial.destroy();
  }
}
