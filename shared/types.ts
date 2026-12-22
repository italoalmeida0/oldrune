// Core isomorphic types, constants, collision flags, HDOS materials, appearance & HUD contracts
// Full 1024x1024x3 True-Scale Authentic F2P Gielinor Continent (1,048,576 tiles/plane!)

export const WORLD_SIZE = 1024;
export const PLANES = 3;
export const PLANE_TILE_COUNT = WORLD_SIZE * WORLD_SIZE; // 1,048,576
export const CHUNK_SIZE = 32;
export const CHUNKS_PER_AXIS = WORLD_SIZE / CHUNK_SIZE; // 32
export const TICK_MS = 600;
export const TILE_SIZE = 1.0;
export const FLOOR_HEIGHT = 2.8;
export const INVENTORY_SIZE = 28;
export const BANK_SIZE = 400;
export const GE_SLOTS = 6;
export const MAX_SKILL_LEVEL = 99;
export const MAX_XP = 200_000_000;
export const MAX_RUN_ENERGY = 10_000;
export const MAX_SPEC_ENERGY = 100;
export const AOI_RADIUS = 24;

// === Canonical Named World Coordinates (1024x1024 1:1.02 Isotropic Hand-Authored F2P Gielinor!) ===
export const WILDERNESS_DITCH_Z = 494;
export const TUTORIAL_SPAWN = { x: 717, z: 968, plane: 0 } as const;
export const LUMBRIDGE_SPAWN = { x: 450, z: 825, plane: 0 } as const;
export const VARROCK_SPAWN = { x: 448, z: 589, plane: 0 } as const;
export const GRAND_EXCHANGE_SPAWN = { x: 395, z: 534, plane: 0 } as const;
export const FALADOR_SPAWN = { x: 184, z: 661, plane: 0 } as const;
export const EDGEVILLE_SPAWN = { x: 319, z: 522, plane: 0 } as const;
export const DRAYNOR_SPAWN = { x: 312, z: 792, plane: 0 } as const;
export const AL_KHARID_SPAWN = { x: 526, z: 860, plane: 0 } as const;
export const BARBARIAN_SPAWN = { x: 308, z: 595, plane: 0 } as const;
export const PORT_SARIM_DOCK = { x: 266, z: 820, plane: 0 } as const;
export const KARAMJA_DOCK = { x: 114, z: 856, plane: 0 } as const;
export const CRANDOR_DOCK = { x: 52, z: 800, plane: 0 } as const;
export const CORSAIR_DOCK = { x: 88, z: 981, plane: 0 } as const;
export const BURTHORPE_SPAWN = { x: 105, z: 452, plane: 0 } as const;
export const TAVERLEY_SPAWN = { x: 124, z: 547, plane: 0 } as const;
export const RIMMINGTON_SPAWN = { x: 171, z: 824, plane: 0 } as const;

// East void-isolated underground dungeons (14 realms) & 6 Elemental Runecrafting Altars (masked cleanly as ocean on Overworld Map!)
export const CAVERN_REGION_BOUNDS = {
  minX: 815,
  maxX: 1023,
  minZ: 4,
  maxZ: 1018,
} as const;

export function getWildernessLevel(x: number, z: number, plane = 0): number {
  if (plane !== 0) return 0;
  if (x < 142 || x >= CAVERN_REGION_BOUNDS.minX || z < 10 || z >= WILDERNESS_DITCH_Z) return 0;
  // Keep NW Asgarnia highlands (Burthorpe / Death Plateau / Goblin Village / Black Knights' Fortress) strictly safe!
  if (x < 286 && z >= 435) return 0;
  // Authentic Level 1 at z=493 climbing smoothly to Level 56+ at northern Rogues' Castle / Mage Arena!
  return Math.max(1, Math.floor((WILDERNESS_DITCH_Z - 1 - z) / 8.5) + 1);
}

export function isInsideCavernBounds(x: number, z: number): boolean {
  return (
    x >= CAVERN_REGION_BOUNDS.minX &&
    x <= CAVERN_REGION_BOUNDS.maxX &&
    z >= CAVERN_REGION_BOUNDS.minZ &&
    z <= CAVERN_REGION_BOUNDS.maxZ
  );
}

// === Graphics Quality Preset (HDOS PBR Default) ===
export type GraphicsQuality = 'hdos_ultra' | 'hdos_high' | 'classic_2007';

// === 32-Bit OSRS Tile-Edge Collision Bitmask ===
export const CollisionFlag = {
  // Movement-blocking tile-edge walls (bits 0..7)
  WALL_NORTH: 0x00000001,
  WALL_EAST: 0x00000002,
  WALL_SOUTH: 0x00000004,
  WALL_WEST: 0x00000008,
  WALL_NE: 0x00000010,
  WALL_SE: 0x00000020,
  WALL_SW: 0x00000040,
  WALL_NW: 0x00000080,

  // Full-tile movement blockers (bits 8..11)
  OBJECT_SOLID: 0x00000100,
  WATER: 0x00000200,
  UNWALKABLE: 0x00000400,
  FLOOR_DECOR: 0x00000800,

  // Projectile / Line-of-Sight wall blockers (bits 12..19)
  // Low fences & rat/demon cage bars set WALL_* only (allowing Ranged/Magic safespotting!)
  WALL_NORTH_PROJ: 0x00001000,
  WALL_EAST_PROJ: 0x00002000,
  WALL_SOUTH_PROJ: 0x00004000,
  WALL_WEST_PROJ: 0x00008000,
  WALL_NE_PROJ: 0x00010000,
  WALL_SE_PROJ: 0x00020000,
  WALL_SW_PROJ: 0x00040000,
  WALL_NW_PROJ: 0x00080000,

  // Full-tile projectile/LOS blocker (bit 20)
  PROJECTILE_BLOCK: 0x00100000,

  // Dynamic / special flags (bits 21..23)
  NPC_BLOCKED: 0x00200000,
  FIRE_OCCUPIED: 0x00400000,
  STAIRS_PORTAL: 0x00800000,
} as const;

export const FULL_WALK_BLOCK =
  CollisionFlag.OBJECT_SOLID | CollisionFlag.WATER | CollisionFlag.UNWALKABLE;

export type Plane = 0 | 1 | 2;
export type CardinalDir = 'N' | 'E' | 'S' | 'W';
export type WallEdge = CardinalDir | 'NW_DIAG' | 'NE_DIAG';
export type WallEdgeDir = WallEdge;
export type TileRotation = 0 | 1 | 2 | 3;

// Canonical 12 OSRS clipped terrain overlay shapes (0..11)
export type OverlayShape = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export const TileUnderlay = {
  GRASS_LUMBRIDGE: 0,
  GRASS_MEADOW: 1,
  GRASS_FOREST: 2,
  SAND_DESERT: 3,
  SWAMP_MUD: 4,
  DUNGEON_STONE: 5,
  WATER_BED: 6,
  DIRT_EARTH: 7,
  DARK_GRASS: 8,
  MOUNTAIN_ROCK: 9,
  VOID_BLACK: 10,
  WILDERNESS_ASH: 11,
  SOIL_FARM: 12,
  VOLCANO_ROCK: 13,
  JUNGLE_GRASS: 14,
  SNOW: 15,
  ICE_GROUND: 16,
  MORYTANIA_TURF: 17,
  ELVEN_GRASS: 18,
  JUNGLE_FLOOR: 19,
  SWAMP_MOSS: 20,
  CANYON_SANDSTONE: 21,
} as const;
export type TileUnderlayId = (typeof TileUnderlay)[keyof typeof TileUnderlay];

// Bright sunlit HDOS terrain palette (matched to HDOS & OSRS reference frames!)
export const UNDERLAY_COLORS: Record<TileUnderlayId, string> = {
  [TileUnderlay.GRASS_LUMBRIDGE]: '#688329',
  [TileUnderlay.GRASS_MEADOW]: '#789432',
  [TileUnderlay.GRASS_FOREST]: '#4E7228',
  [TileUnderlay.SAND_DESERT]: '#E0CB74',
  [TileUnderlay.SWAMP_MUD]: '#555E3F',
  [TileUnderlay.DUNGEON_STONE]: '#4C4A46',
  [TileUnderlay.WATER_BED]: '#2B5E8A',
  [TileUnderlay.DIRT_EARTH]: '#826743',
  [TileUnderlay.DARK_GRASS]: '#3F5233',
  [TileUnderlay.MOUNTAIN_ROCK]: '#696660',
  [TileUnderlay.VOID_BLACK]: '#0D0C10',
  [TileUnderlay.WILDERNESS_ASH]: '#4A4642',
  [TileUnderlay.SOIL_FARM]: '#664B2C',
  [TileUnderlay.VOLCANO_ROCK]: '#3A3432',
  [TileUnderlay.JUNGLE_GRASS]: '#3D7E28',
  [TileUnderlay.SNOW]: '#EEF3F7',
  [TileUnderlay.ICE_GROUND]: '#B6D9EE',
  [TileUnderlay.MORYTANIA_TURF]: '#47503C',
  [TileUnderlay.ELVEN_GRASS]: '#548E3A',
  [TileUnderlay.JUNGLE_FLOOR]: '#366824',
  [TileUnderlay.SWAMP_MOSS]: '#29694D',
  [TileUnderlay.CANYON_SANDSTONE]: '#B59461',
};

export const TileOverlay = {
  NONE: 0,
  DIRT_PATH: 1,
  COBBLESTONE: 2,
  CASTLE_FLAGSTONE: 3,
  TIMBER_PLANK: 4,
  SANDSTONE_TILE: 5,
  WATER_RIVER: 6,
  WATER_OCEAN: 7,
  MARBLE_GE: 8,
  RED_CARPET: 9,
  BLUE_CARPET: 10,
  CAVE_FLOOR: 11,
  SWAMP_WATER: 12,
  LAVA: 13,
  ALTAR_TILE: 14,
  WHITE_LIMESTONE: 15,
  CHECKER_MARBLE: 16,
  DOCK_WOOD: 17,
  CRYSTAL_FLOOR: 18,
  SNOW_PATH: 19,
} as const;
export type TileOverlayId = (typeof TileOverlay)[keyof typeof TileOverlay];

export const OVERLAY_COLORS: Record<TileOverlayId, string> = {
  [TileOverlay.NONE]: '#000000',
  [TileOverlay.DIRT_PATH]: '#969182',
  [TileOverlay.COBBLESTONE]: '#8F8E89',
  [TileOverlay.CASTLE_FLAGSTONE]: '#8A8B86',
  [TileOverlay.TIMBER_PLANK]: '#825936',
  [TileOverlay.SANDSTONE_TILE]: '#DFC98A',
  [TileOverlay.WATER_RIVER]: '#5E8EC2',
  [TileOverlay.WATER_OCEAN]: '#2E6FA3',
  [TileOverlay.MARBLE_GE]: '#C4C0B4',
  [TileOverlay.RED_CARPET]: '#9E2424',
  [TileOverlay.BLUE_CARPET]: '#2452A3',
  [TileOverlay.CAVE_FLOOR]: '#4E4C48',
  [TileOverlay.SWAMP_WATER]: '#3A5848',
  [TileOverlay.LAVA]: '#FF6A1A',
  [TileOverlay.ALTAR_TILE]: '#D2D4DC',
  [TileOverlay.WHITE_LIMESTONE]: '#DDD9CE',
  [TileOverlay.CHECKER_MARBLE]: '#D8D8D4',
  [TileOverlay.DOCK_WOOD]: '#785230',
  [TileOverlay.CRYSTAL_FLOOR]: '#D6F0F8',
  [TileOverlay.SNOW_PATH]: '#D8E3EC',
};

export type WallEdgeKind =
  | 'wall_stone'
  | 'wall_castle'
  | 'wall_tudor'
  | 'wall_sandstone'
  | 'wall_falador_white'
  | 'wall_alkharid_whitewash'
  | 'wall_palisade'
  | 'wall_gothic'
  | 'wall_black_knight'
  | 'wall_log_horizontal'
  | 'wall_cavern'
  | 'wall_window'
  | 'wall_stained_window'
  | 'wall_fence'
  | 'wall_hedge'
  | 'wall_low_stone'
  | 'wall_archway'
  | 'stile'
  | 'wall_iron_bars'
  | 'wall_battlement'
  | 'door_wood'
  | 'gate_wood'
  | 'gate_iron'
  | 'toll_gate'
  | 'portcullis';

export interface WallEdgeDef {
  id: number;
  plane: Plane;
  x: number;
  z: number;
  edge: WallEdge; // Wall placed on this edge (or diagonal chamfer) of (x, z)
  kind: WallEdgeKind;
  buildingId: number; // 0 = exterior wall/fence
  blocksMovement: boolean;
  blocksProjectiles: boolean;
  interactive?: boolean;
  openByDefault?: boolean;
  name?: string;
  examine?: string;
  tutorialGateStep?: number;
  tollCostGp?: number;
}

export type PlaneTransitionKind =
  | 'stairs_up'
  | 'stairs_down'
  | 'stairs_both'
  | 'ladder_up'
  | 'ladder_down'
  | 'ladder_both'
  | 'trapdoor'
  | 'portal'
  | 'wilderness_ditch'
  | 'ship_charter';

export interface PlaneTransitionDef {
  objectId: number;
  kind: PlaneTransitionKind;
  fromPlane: Plane;
  fromX: number;
  fromZ: number;
  upDest?: { plane: Plane; x: number; z: number };
  downDest?: { plane: Plane; x: number; z: number };
  portalDest?: { plane: Plane; x: number; z: number };
  reqQuestId?: string;
  reqItemId?: string;
  tutorialMinStep?: number;
  tollCostGp?: number;
}

export type BridgeStyle = 'stone' | 'wood' | 'white_stone' | 'sandstone';

export interface BridgeSpanDef {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  style: BridgeStyle;
  /** True when explicit region walls (`wall_low_stone`) already line the bridge edges */
  hasWalls?: boolean;
}

export type BuildingRoofStyle =
  | 'none'
  | 'thatch_gable'
  | 'slate_gable'
  | 'tile_gable'
  | 'hip_tile'
  | 'hip_slate'
  | 'battlement'
  | 'conical_slate'
  | 'conical_shingle'
  | 'octagonal_conical'
  | 'dome_teal'
  | 'dome_gold'
  | 'flat_sandstone'
  | 'gothic_steep'
  | 'ge_pavilion';

export type BuildingVisualStyle =
  | 'medieval_stone'
  | 'tudor'
  | 'falador_white'
  | 'alkharid_whitewash'
  | 'gothic'
  | 'black_knight'
  | 'barbarian_timber'
  | 'log_cabin'
  | 'wilderness_ruin';

export interface BuildingRoofPart {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  plane?: Plane;
  roofStyle: BuildingRoofStyle;
  ridgeAxis?: 'x' | 'z';
  roofColor?: string;
  overhang?: number;
}

export interface BuildingTowerDef {
  x: number;
  z: number;
  radius: number;
  heightPlanes: number;
  shape: 'square' | 'octagon';
  capStyle: 'battlement' | 'conical_slate' | 'conical_shingle' | 'dome_teal' | 'dome_gold';
  wallStyle?: BuildingVisualStyle;
  capColor?: string;
  /** Set true only when this tower surrounds a genuine walkable keep interior room (skips masonry footing seal). */
  hasWalkableInterior?: boolean;
}

export interface BuildingMeta {
  id: number;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxPlane: Plane;
  roofPlane: number;
  roofStyle: BuildingRoofStyle;
  buildingStyle: BuildingVisualStyle;
  roofColor: string;
  wallColor: string;
  /** Optional multi-wing / L / U / H / courtyard composite roof sections (synced w/ ArchitectureRenderer!) */
  roofParts?: readonly BuildingRoofPart[];
  /** Optional explicit architectural turrets / bell towers / windmills / domed bastions */
  towers?: readonly BuildingTowerDef[];
}

export type WorldObjectCategory =
  | 'tree'
  | 'rock'
  | 'fishing_spot'
  | 'furnace'
  | 'anvil'
  | 'range'
  | 'spinning_wheel'
  | 'bank_booth'
  | 'bank_chest'
  | 'altar'
  | 'stairs'
  | 'ladder'
  | 'trapdoor'
  | 'portal'
  | 'wilderness_ditch'
  | 'ship_charter'
  | 'market_stall'
  | 'agility'
  | 'wheat'
  | 'crop_patch'
  | 'hopper'
  | 'hopper_controls'
  | 'flour_bin'
  | 'mill_stone'
  | 'coffin'
  | 'cupboard'
  | 'skull_altar'
  | 'fountain'
  | 'well'
  | 'sink'
  | 'ge_booth'
  | 'ge_pillar'
  | 'runecraft_altar'
  | 'campfire'
  | 'stile'
  | 'canoe_station'
  | 'lever'
  | 'drain_grate'
  | 'stronghold_gate'
  | 'stronghold_chest'
  | 'beehive'
  | 'sarcophagus'
  | 'barrows_chest'
  | 'mole_hill'
  | 'fairy_ring'
  | 'godsword_altar'
  | 'slayer_pillar'
  | 'tzhaar_vent'
  | 'scenery';

export interface WorldObjectDef {
  id: number;
  modelId: string; // Matches public/assets/models/world/<modelId>.glb
  category: WorldObjectCategory;
  name: string;
  examine: string;
  plane: Plane;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: TileRotation;
  buildingId: number;
  solid: boolean;
  blocksProjectiles: boolean;
  actions: string[];
  resourceType?: string;
  transition?: PlaneTransitionDef;
  agilityObstacleId?: string;
  questTag?: string;
  tutorialTag?: string;
}

export interface WorldGroundSpawn {
  id: number;
  itemId: string;
  qty: number;
  plane: Plane;
  x: number;
  z: number;
  respawnTicks: number;
}

export type ZoneId =
  | 'tutorial_island'
  | 'wilderness'
  | 'frozen_waste'
  | 'burthorpe'
  | 'taverley'
  | 'ice_mountain'
  | 'black_knights_fortress'
  | 'edgeville'
  | 'varrock'
  | 'grand_exchange'
  | 'digsite'
  | 'barbarian_village'
  | 'falador'
  | 'rimmington'
  | 'port_sarim'
  | 'mudskipper_point'
  | 'crandor'
  | 'karamja'
  | 'draynor_manor'
  | 'draynor_village'
  | 'wizards_tower'
  | 'lumbridge'
  | 'lumbridge_swamp'
  | 'al_kharid'
  | 'duel_arena'
  | 'goblin_camp'
  | 'cavern_tutorial'
  | 'air_altar'
  | 'water_altar'
  | 'earth_altar'
  | 'fire_altar'
  | 'body_altar'
  | 'wizards_basement'
  | 'draynor_crypt'
  | 'varrock_dungeon'
  | 'varrock_sewers'
  | 'dwarven_mine'
  | 'asgarnian_ice_dungeon'
  | 'karamja_dungeon'
  | 'stronghold_of_security'
  | 'corsair_cove'
  | 'corsair_dungeon'
  | 'mind_altar'
  | 'rune_essence_mine'
  | 'lumbridge_cellar'
  | 'lumbridge_swamp_caves'
  | 'camdozaal'
  | 'daemonheim'
  | 'shantay_pass'
  | 'citharede_abbey'
  | 'mage_training_arena'
  | 'clan_camp'
  | 'goblin_village'
  | 'falador_farm'
  | 'varrock_palace'
  | 'cooks_guild'
  | 'champions_guild'
  | 'lumber_yard'
  | 'paterdomus'
  | 'rimmington_mine'
  | 'kbd_lair'
  | 'giant_mole_lair'
  | 'taverley_dungeon'
  | 'barrows_crypt'
  | 'zanaris'
  | 'warriors_guild'
  | 'tzhaar_fight_cave'
  | 'god_wars_dungeon'
  | 'slayer_tower';

export type BiomeType =
  | 'temperate'
  | 'desert'
  | 'swamp'
  | 'spooky'
  | 'cavern'
  | 'altar'
  | 'island'
  | 'wilderness'
  | 'tropical'
  | 'falador'
  | 'snow';

export interface ClueScrollStep {
  id: string;
  tier: 'beginner';
  hint: string;
  targetX: number;
  targetZ: number;
  targetPlane: Plane;
  radius: number;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  biome: BiomeType;
  musicTrack: string;
  skyHex: string;
  fogStart: number;
  fogEnd: number;
  /** Authentic OSRS multi-way combat area (crossed-swords HUD badge!) */
  multiCombat?: boolean;
}

export interface RegionLabelDef {
  id: string;
  name: string;
  x: number;
  z: number;
  tier: 'city' | 'landmark' | 'region';
}

// === Character Appearance (Authentic OSRS Makeover) ===
export const SKIN_COLORS = [
  '#EBD0B8',
  '#DFB491',
  '#D49E76',
  '#BE845A',
  '#9C6740',
  '#7A4D2E',
  '#59351E',
  '#422616',
] as const;

export const HAIR_COLORS = [
  '#3B2614',
  '#6E4726',
  '#C9A44B',
  '#B55024',
  '#1A1A1D',
  '#8C8C92',
  '#E0DED8',
  '#2E6E3B',
  '#2C589C',
  '#8C287A',
] as const;

export const TORSO_COLORS = [
  '#3A6E2F',
  '#2D588F',
  '#8C2B2B',
  '#9C783A',
  '#5E432C',
  '#3D3B40',
  '#CFC9BC',
  '#6B3678',
] as const;

export const LEGS_COLORS = [
  '#7A6345',
  '#3D3730',
  '#2C4266',
  '#4F3824',
  '#3B5932',
  '#6E2D2D',
  '#8F887A',
  '#B8A882',
] as const;

export const FEET_COLORS = [
  '#4A3420',
  '#2A2420',
  '#6E4B2C',
  '#524C44',
  '#303847',
  '#7A2E24',
] as const;

export const HAIR_STYLE_NAMES = [
  'hair_short',
  'hair_long',
  'hair_spiky',
  'hair_ponytail',
  'hair_bald',
] as const;

export interface PlayerAppearance {
  gender: 0 | 1;
  hairStyle: number;
  beardStyle: number;
  torsoStyle: number;
  legsStyle: number;
  skinColor: number;
  hairColor: number;
  torsoColor: number;
  legsColor: number;
  feetColor: number;
}

export const DEFAULT_APPEARANCE: PlayerAppearance = {
  gender: 0,
  hairStyle: 0,
  beardStyle: 0,
  torsoStyle: 0,
  legsStyle: 0,
  skinColor: 2,
  hairColor: 0,
  torsoColor: 0,
  legsColor: 0,
  feetColor: 0,
};

// === All Canonical Tick-Synced Skeletal Animations (6-bit packed 0..63, zero extra wire bytes!) ===
export const ANIM_IDS = [
  'idle',
  'walk',
  'run',
  'attack_slash',
  'attack_stab',
  'attack_crush',
  'attack_bow',
  'attack_magic',
  'block',
  'death',
  'woodcut',
  'mine',
  'fish_net',
  'fish_rod',
  'cook',
  'smith',
  'firemake',
  'eat',
  'bury',
  'pray',
  'pickpocket',
  'stun',
  'emote_wave',
  'emote_dance',
  'emote_cheer',
  'emote_bow',
  'emote_clap',
  'emote_spin',
  'emote_jump',
  'dig_spade',
  'climb_ladder',
  'spin_wheel',
  // Wave 7 6-bit expansion (32..43): unlocks all 37 existing human_base.glb clips + 7 new action/emote clips!
  'emote_think',
  'emote_angry',
  'emote_laugh',
  'emote_cry',
  'emote_salute',
  'drink_potion',
  'teleport_cast',
  'spec_attack',
  'fletch_craft',
  'open_interact',
  'emote_yes',
  'emote_shrug',
  // Wave 11 (44..46): Authentic 16-tick (9.6s) 3-phase OSRS Home Teleport ritual!
  'home_tp_draw',
  'home_tp_read',
  'home_tp_rise',
] as const;

export type AnimId = (typeof ANIM_IDS)[number];

export interface F2pEmoteDef {
  id: string;
  name: string;
  animId: AnimId;
  unlockSource?: 'starter' | 'stronghold_1' | 'stronghold_2' | 'stronghold_3' | 'stronghold_4' | 'below_ice_mountain';
}

export const F2P_EMOTES: readonly F2pEmoteDef[] = [
  { id: 'yes', name: 'Yes', animId: 'emote_yes', unlockSource: 'starter' },
  { id: 'no', name: 'No', animId: 'emote_wave', unlockSource: 'starter' },
  { id: 'bow', name: 'Bow', animId: 'emote_bow', unlockSource: 'starter' },
  { id: 'angry', name: 'Angry', animId: 'emote_angry', unlockSource: 'starter' },
  { id: 'think', name: 'Think', animId: 'emote_think', unlockSource: 'starter' },
  { id: 'wave', name: 'Wave', animId: 'emote_wave', unlockSource: 'starter' },
  { id: 'shrug', name: 'Shrug', animId: 'emote_shrug', unlockSource: 'starter' },
  { id: 'cheer', name: 'Cheer', animId: 'emote_cheer', unlockSource: 'starter' },
  { id: 'beckon', name: 'Beckon', animId: 'emote_wave', unlockSource: 'starter' },
  { id: 'laugh', name: 'Laugh', animId: 'emote_laugh', unlockSource: 'starter' },
  { id: 'jump_for_joy', name: 'Jump for Joy', animId: 'emote_jump', unlockSource: 'starter' },
  { id: 'yawn', name: 'Yawn', animId: 'emote_think', unlockSource: 'starter' },
  { id: 'dance', name: 'Dance', animId: 'emote_dance', unlockSource: 'starter' },
  { id: 'jig', name: 'Jig', animId: 'emote_dance', unlockSource: 'starter' },
  { id: 'spin', name: 'Spin', animId: 'emote_spin', unlockSource: 'starter' },
  { id: 'headbang', name: 'Headbang', animId: 'emote_dance', unlockSource: 'starter' },
  { id: 'cry', name: 'Cry', animId: 'emote_cry', unlockSource: 'starter' },
  { id: 'blow_kiss', name: 'Blow Kiss', animId: 'emote_wave', unlockSource: 'starter' },
  { id: 'panic', name: 'Panic', animId: 'emote_cry', unlockSource: 'starter' },
  { id: 'raspberry', name: 'Raspberry', animId: 'emote_laugh', unlockSource: 'starter' },
  { id: 'clap', name: 'Clap', animId: 'emote_clap', unlockSource: 'starter' },
  { id: 'salute', name: 'Salute', animId: 'emote_salute', unlockSource: 'starter' },
  { id: 'flap', name: 'Flap', animId: 'emote_jump', unlockSource: 'stronghold_1' },
  { id: 'slap_head', name: 'Slap Head', animId: 'emote_clap', unlockSource: 'stronghold_2' },
  { id: 'idea', name: 'Idea', animId: 'emote_think', unlockSource: 'stronghold_3' },
  { id: 'stomp', name: 'Stomp', animId: 'emote_angry', unlockSource: 'stronghold_4' },
  { id: 'flex', name: 'Flex', animId: 'emote_salute', unlockSource: 'below_ice_mountain' },
] as const;

export const ANIM_TO_INDEX: Record<AnimId, number> = Object.fromEntries(
  ANIM_IDS.map((id, idx) => [id, idx])
) as Record<AnimId, number>;

export function animIdFromIndex(idx: number): AnimId {
  return ANIM_IDS[idx] ?? 'idle';
}

// === Equipment, Items & Combat Types ===
export const EQUIPMENT_SLOTS = [
  'head',
  'cape',
  'neck',
  'ammo',
  'weapon',
  'body',
  'shield',
  'legs',
  'hands',
  'feet',
  'ring',
] as const;

export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

export const VISIBLE_EQUIP_SLOTS: readonly EquipmentSlot[] = [
  'head',
  'cape',
  'neck',
  'weapon',
  'body',
  'shield',
  'legs',
  'hands',
  'feet',
] as const;

export type MetalTier =
  | 'none'
  | 'bronze'
  | 'iron'
  | 'steel'
  | 'black'
  | 'mithril'
  | 'adamant'
  | 'rune'
  | 'dragon'
  | 'gold'
  | 'silver'
  | 'leather'
  | 'hard_leather'
  | 'dhide_green'
  | 'dhide_blue'
  | 'dhide_red'
  | 'dhide_black'
  | 'barrows'
  | 'obsidian'
  | 'granite'
  | 'bandos'
  | 'godsword'
  | 'tzhaar'
  | 'wizard_blue'
  | 'wizard_black'
  | 'monk'
  | 'wood';

export const METAL_TIER_COLORS: Record<MetalTier, string> = {
  none: '#8A8478',
  bronze: '#8B5A2B',
  iron: '#5D6268',
  steel: '#8E98A4',
  black: '#212226',
  mithril: '#3A4070',
  adamant: '#39694B',
  rune: '#397E9E',
  dragon: '#8C1D1D',
  gold: '#D9A426',
  silver: '#BDC4C9',
  leather: '#7A532E',
  hard_leather: '#5E3E22',
  dhide_green: '#2E6E3B',
  dhide_blue: '#2C5C9E',
  dhide_red: '#8C2A2A',
  dhide_black: '#2A282D',
  barrows: '#5D5648',
  obsidian: '#2B1F26',
  granite: '#7B746A',
  bandos: '#6B6A5A',
  godsword: '#C8CED6',
  tzhaar: '#2B1B1E',
  wizard_blue: '#20458C',
  wizard_black: '#1E1D24',
  monk: '#7D5D3B',
  wood: '#7A522C',
};

export type WeaponStyle =
  | 'unarmed'
  | 'dagger'
  | 'sword'
  | 'longsword'
  | 'scimitar'
  | 'mace'
  | 'axe'
  | 'pickaxe'
  | 'battleaxe'
  | 'two_handed'
  | 'shortbow'
  | 'longbow'
  | 'staff';

export type CombatStyle =
  | 'accurate'
  | 'aggressive'
  | 'defensive'
  | 'controlled'
  | 'rapid'
  | 'longrange'
  | 'autocast'
  | 'defensive_autocast';

export type AttackType = 'stab' | 'slash' | 'crush' | 'ranged' | 'magic';

export interface ItemStack {
  itemId: string;
  qty: number;
  noted?: boolean;
}

export type EquipmentMap = Partial<Record<EquipmentSlot, ItemStack>>;

// === HUD Tabs, Tutorial & Interactive UI States ===
export const HUD_TABS = [
  'combat',
  'skills',
  'quests',
  'inventory',
  'equipment',
  'prayer',
  'magic',
  'clan',
  'friends',
  'account',
  'logout',
  'settings',
  'emotes',
  'music',
] as const;
export type HudTabId = (typeof HUD_TABS)[number];

export type TutorialStep =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19
  | 20 | 21 | 22 | 23 | 24 | 25;

export interface HintArrowState {
  type: 'none' | 'npc' | 'object' | 'tile' | 'tab';
  npcTypeId?: string;
  npcId?: number;
  objectId?: number;
  x?: number;
  z?: number;
  plane?: Plane;
  tab?: HudTabId;
  title: string;
  instruction: string;
  step: TutorialStep;
  progressPct: number;
  highlightItems?: string[];
  highlightSpell?: string;
  highlightPrayer?: string;
  focusNpcTypeId?: string;
  focusX?: number;
  focusZ?: number;
}

export interface MakeXOption {
  recipeId: string;
  itemId: string;
  name: string;
  levelReq: number;
  canMake: boolean;
  maxQty: number;
}

export interface MakeXPrompt {
  kind: 'cook' | 'smelt' | 'spin' | 'leather' | 'gem' | 'fletch';
  title: string;
  options: MakeXOption[];
}

export interface BankTabState {
  items: (ItemStack & { tab: number })[];
  tabCount: number;
  activeTab: number;
  withdrawAsNote: boolean;
  rearrangeMode: 'swap' | 'insert';
  defaultQty: 1 | 5 | 10 | 'X' | 'all';
  customX: number;
  maxSlots: number;
}

export interface TradeScreenState {
  tradeId: string;
  partnerId: number;
  partnerName: string;
  partnerFreeSlots: number;
  stage: 1 | 2;
  myOffer: ItemStack[];
  partnerOffer: ItemStack[];
  myValueGp: number;
  partnerValueGp: number;
  myAccepted: boolean;
  partnerAccepted: boolean;
  modifiedLockTicks: number;
  modifiedWarning: boolean;
  modifiedSlots: number[];
}

export type GeOfferSide = 'BUY' | 'SELL';
export type GeOfferStatus = 'EMPTY' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface GeOfferState {
  slot: number;
  offerId?: number;
  side: GeOfferSide;
  status: GeOfferStatus;
  itemId: string;
  qtyTotal: number;
  qtyFilled: number;
  limitPrice: number;
  coinsEscrowed: number;
  collectItemId: string | null;
  collectItemQty: number;
  collectCoins: number;
}

export interface ClimbChoicePrompt {
  objectId: number;
  title: string;
  upLabel: string;
  downLabel: string;
}

export interface DialogueOption {
  id: string;
  label: string;
}

export interface DialogueState {
  npcId?: number;
  npcName: string;
  npcModelId?: string;
  lines: string[];
  options?: DialogueOption[];
  canContinue: boolean;
}

export interface ShopItemEntry {
  itemId: string;
  stock: number;
  maxStock: number;
  buyPrice: number;
  sellPrice: number;
}

export interface ShopViewState {
  shopId: string;
  name: string;
  isGeneralStore: boolean;
  items: ShopItemEntry[];
}

// === Wave 18: Death, Gravestone & Death's Office Contracts ===
export interface GravestoneItem {
  itemId: string;
  qty: number;
  noted?: boolean;
  reclaimFeeGp: number;
  unitValueGp: number;
}

export interface GravestoneSummary {
  id: string;
  ownerId: number;
  ownerName: string;
  plane: Plane;
  x: number;
  z: number;
  regionName: string;
  remainingSeconds: number;
  maxSeconds: number;
  totalFeeGp: number;
  itemCount: number;
  items: GravestoneItem[];
}

export interface DeathOfficeSummary {
  itemCount: number;
  totalFeeGp: number;
  cofferGp: number;
  items: GravestoneItem[];
  hasActiveGravestone: boolean;
  gravestoneSummonFeeGp: number;
}

// === Runtime Entity & Tick Event States ===
export interface PlayerPublicState {
  id: number;
  name: string;
  plane: Plane;
  prevX: number;
  prevZ: number;
  midX: number;
  midZ: number;
  x: number;
  z: number;
  ran: boolean;
  facing: number;
  animId: AnimId;
  animSeq: number;
  combatLevel: number;
  hp: number;
  maxHp: number;
  inCombat: boolean;
  stunned: boolean;
  dead: boolean;
  overheadPrayer: number;
  appearance: PlayerAppearance;
  visibleEquip: Partial<Record<EquipmentSlot, number>>;
  /** Optional 16-bit appearance+name+equip version stamp used by 10k-scale v3/v5 delta meta cache */
  metaVersion?: number;
  /** Wilderness PK Skull indicator (20-minute skull -> keep 0 items / +1 with Protect Item) */
  skulled?: boolean;
  /** Official Open OldRune Administrator flag (renders visible Golden J-Mod Crown everywhere!) */
  isAdmin?: boolean;
}

/** Optional Wave 6 Slayer Task & TzHaar Fight Cave progress state */
export interface SlayerTaskState {
  slayerTask?: string;
  slayerRemaining?: number;
  slayerPoints?: number;
  fightCaveWave?: number;
}

// === 10k-Player Sector Broadcast Hard Caps ===
export const MAX_SECTOR_PLAYERS = 96;
export const MAX_SECTOR_NPCS = 64;
export const MAX_SECTOR_GROUND = 48;
export const MAX_SECTOR_HITSPLATS = 48;
export const MAX_SECTOR_PROJECTILES = 32;
export const MAX_SECTOR_OVERHEADS = 24;
export const SPECTATOR_MAX_FLY_Y = 45;
export const SPECTATOR_MIN_SPEED = 1;
export const SPECTATOR_MAX_SPEED = 5;
export const SPECTATOR_DEFAULT_SPEED = 2;

export interface NpcPublicState {
  id: number;
  typeIndex: number;
  typeId: string;
  plane: Plane;
  prevX: number;
  prevZ: number;
  x: number;
  z: number;
  facing: number;
  animId: AnimId;
  hp: number;
  maxHp: number;
  inCombat: boolean;
  sheared: boolean;
  dead: boolean;
}

export interface GroundItemState {
  id: number;
  itemNumericId: number;
  itemId: string;
  qty: number;
  plane: Plane;
  x: number;
  z: number;
  noted: boolean;
}

export const ObjectDeltaState = {
  NORMAL: 0,
  DEPLETED: 1,
  OPEN: 2,
  CLOSED: 3,
  FIRE_SPAWN: 4,
  FIRE_DESPAWN: 5,
} as const;
export type ObjectDeltaStateCode =
  (typeof ObjectDeltaState)[keyof typeof ObjectDeltaState];

export interface ObjectDeltaEvent {
  objectId: number;
  state: ObjectDeltaStateCode;
  plane: Plane;
  x: number;
  z: number;
}

export const HitsplatKind = {
  MISS: 0,
  DAMAGE: 1,
  POISON: 2,
  HEAL: 3,
  MAX: 4,
} as const;
export type HitsplatType = (typeof HitsplatKind)[keyof typeof HitsplatKind];

export interface HitsplatEvent {
  targetKind: 0 | 1;
  targetId: number;
  damage: number;
  hitType: HitsplatType;
}

export const ProjectileKind = {
  ARROW: 0,
  WIND_STRIKE: 1,
  WATER_STRIKE: 2,
  EARTH_STRIKE: 3,
  FIRE_STRIKE: 4,
  WIND_BOLT: 5,
  WATER_BOLT: 6,
  EARTH_BOLT: 7,
  FIRE_BOLT: 8,
  CURSE: 9,
  BIND: 10,
  CRUMBLE_UNDEAD: 11,
  SPLASH: 12,
  WIND_BLAST: 13,
  WATER_BLAST: 14,
  EARTH_BLAST: 15,
  FIRE_BLAST: 16,
  SNARE: 17,
  TELE_BLOCK: 18,
  TELEGRAB: 19,
  DRAGONFIRE: 20,
} as const;
export type ProjectileKindCode =
  (typeof ProjectileKind)[keyof typeof ProjectileKind];

export interface ProjectileEvent {
  srcX: number;
  srcZ: number;
  dstX: number;
  dstZ: number;
  plane: Plane;
  kind: ProjectileKindCode;
  ticks: number;
}

export interface OverheadChat {
  entityKind: 0 | 1;
  entityId: number;
  color: number;
  effect: number;
  text: string;
}

export interface XpDropEvent {
  skillIndex: number;
  xpTenths: number;
}
