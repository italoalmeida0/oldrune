// Hand-Authored Underground Realms & Elemental Runecrafting Altars (`shared/regions/dungeons.ts`)
// Wave 10 1:1 Sculpted 3D Underground Reconstruction — ALL 35 Realms!
// Strictly contained inside void-isolated CAVERN_REGION_BOUNDS (x: 815..1023, z: 4..1018)
// and Far-NW Deep-Void (x: 2..114, z: 2..392, wildernessLevel = 0) with ZERO overlaps!
// Includes ALL 35 authentic OSRS underground/subterranean realms:
//   P0 Core F2P (15): Tutorial Cave, Lumbridge Cellar, Stronghold F1-F4 (4 unique biomes!),
//      Edgeville Dungeon + Obor, Varrock Sewers + Bryophyta, Dwarven Mine + Mining Guild,
//      Asgarnian Ice Dungeon, Karamja Volcano + Crandor/Elvarg, Draynor 6-Lever Basement,
//      Count Draynor Crypt, Wizards' Tower Basement, Corsair Cove Ogress Dungeon,
//      Ruins of Camdozaal, Rune Essence Mine, and ALL 6 Bespoke Elemental RC Altars!
//   P1 New Wave 10 Realms (4, NW Deep-Void x: 2..114, z: 306..390):
//      Lumbridge Swamp Caves, Draynor Sewers, Melzar's Maze Basement, Mage Bank Cavern!
//   P2 Bonus & Endgame (8): KBD Lair, Giant Mole Lair, Zanaris Fairy City, Taverley Dungeon,
//      Barrows 6-Tomb Crypt, TzHaar Fight Cave, God Wars Dungeon (Bandos), Morytania Slayer Tower!

import {
  CollisionFlag,
  Plane,
  TileOverlay,
  TileOverlayId,
  TileRotation,
  TileUnderlay,
  TileUnderlayId,
  WallEdgeKind,
  ZoneDef,
} from '../types.js';
import { NpcSpawnDef } from '../npcs.js';
import { RegionModule, WorldBuilder } from '../worldBuilder.js';

export interface PortalAnchor {
  readonly plane: Plane;
  readonly x: number;
  readonly z: number;
}

/**
 * Canonical Dungeon Entry/Return Portal Coordinates inside CAVERN_REGION_BOUNDS (x: 815..1023, z: 4..1018).
 * Surface RegionModules & `server/systems/` import these constants so every trapdoor, ladder, rope,
 * teleport, and secret tunnel connects symmetrically with zero coordinate drift!
 */
export const DUNGEON_PORTALS = {
  tutorialCave: {
    entry: { plane: 0 as Plane, x: 846, z: 24 },
    ladderToQuestHouse: { plane: 0 as Plane, x: 846, z: 22 },
    ladderToBank: { plane: 0 as Plane, x: 878, z: 46 },
    surfaceQuestHouseExit: { plane: 0 as Plane, x: 732, z: 965 },
    surfaceBankExit: { plane: 0 as Plane, x: 747, z: 972 },
  },
  lumbridgeCellar: {
    entry: { plane: 0 as Plane, x: 942, z: 24 },
    ladderUp: { plane: 0 as Plane, x: 942, z: 22 },
    surfaceKitchenExit: { plane: 0 as Plane, x: 441, z: 834 },
  },
  strongholdF1: {
    entry: { plane: 0 as Plane, x: 832, z: 84 },
    ladderUp: { plane: 0 as Plane, x: 832, z: 82 },
    ladderDownToF2: { plane: 0 as Plane, x: 902, z: 138 },
    rewardChest: { plane: 0 as Plane, x: 896, z: 138 },
    surfaceBarbarianExit: { plane: 0 as Plane, x: 309, z: 601 },
  },
  strongholdF2: {
    entry: { plane: 0 as Plane, x: 936, z: 84 },
    ladderUpToF1: { plane: 0 as Plane, x: 936, z: 82 },
    ladderDownToF3: { plane: 0 as Plane, x: 1006, z: 138 },
    rewardChest: { plane: 0 as Plane, x: 1000, z: 138 },
  },
  strongholdF3: {
    entry: { plane: 0 as Plane, x: 832, z: 176 },
    ladderUpToF2: { plane: 0 as Plane, x: 832, z: 174 },
    ladderDownToF4: { plane: 0 as Plane, x: 902, z: 230 },
    rewardChest: { plane: 0 as Plane, x: 896, z: 230 },
  },
  strongholdF4: {
    entry: { plane: 0 as Plane, x: 936, z: 176 },
    ladderUpToF3: { plane: 0 as Plane, x: 936, z: 174 },
    cradleOfLife: { plane: 0 as Plane, x: 1000, z: 228 },
  },
  edgevilleDungeon: {
    entry: { plane: 0 as Plane, x: 836, z: 270 },
    ladderToEdgeville: { plane: 0 as Plane, x: 836, z: 268 },
    brassKeyLadderUp: { plane: 0 as Plane, x: 842, z: 336 },
    oborLairEntry: { plane: 0 as Plane, x: 892, z: 326 },
    surfaceEdgevilleExit: { plane: 0 as Plane, x: 317, z: 544 },
    surfaceBrassKeyHutExit: { plane: 0 as Plane, x: 381, z: 570 },
  },
  varrockSewers: {
    entry: { plane: 0 as Plane, x: 940, z: 270 },
    ladderToVarrock: { plane: 0 as Plane, x: 940, z: 268 },
    bryophytaLairEntry: { plane: 0 as Plane, x: 996, z: 324 },
    surfaceVarrockManholeExit: { plane: 0 as Plane, x: 468, z: 567 },
  },
  dwarvenMine: {
    entryIceMountain: { plane: 0 as Plane, x: 836, z: 378 },
    ladderToIceMountain: { plane: 0 as Plane, x: 836, z: 376 },
    stairsToFalador: { plane: 0 as Plane, x: 844, z: 452 },
    miningGuildLadder: { plane: 0 as Plane, x: 904, z: 450 },
    miningGuildEntry: { plane: 0 as Plane, x: 896, z: 412 },
    surfaceIceMountainExit: { plane: 0 as Plane, x: 235, z: 575 },
    surfaceFaladorMineExit: { plane: 0 as Plane, x: 222, z: 619 },
    surfaceMiningGuildExit: { plane: 0 as Plane, x: 244, z: 675 },
  },
  asgarnianIceDungeon: {
    entry: { plane: 0 as Plane, x: 940, z: 378 },
    ropeUp: { plane: 0 as Plane, x: 940, z: 376 },
    surfaceMudskipperExit: { plane: 0 as Plane, x: 212, z: 869 },
  },
  karamjaVolcano: {
    entry: { plane: 0 as Plane, x: 836, z: 492 },
    ropeUpToKaramja: { plane: 0 as Plane, x: 836, z: 490 },
    surfaceKaramjaExit: { plane: 0 as Plane, x: 54, z: 877 },
  },
  crandorCavern: {
    entry: { plane: 0 as Plane, x: 876, z: 492 },
    ropeUpToCrandor: { plane: 0 as Plane, x: 876, z: 490 },
    elvargLairEntry: { plane: 0 as Plane, x: 892, z: 548 },
    surfaceCrandorExit: { plane: 0 as Plane, x: 37, z: 779 },
  },
  draynorLevers: {
    entry: { plane: 0 as Plane, x: 938, z: 492 },
    ladderUp: { plane: 0 as Plane, x: 938, z: 490 },
    oilCanRoom: { plane: 0 as Plane, x: 964, z: 552 },
    surfaceManorExit: { plane: 0 as Plane, x: 314, z: 661 },
  },
  draynorCrypt: {
    entry: { plane: 0 as Plane, x: 998, z: 492 },
    stairsUp: { plane: 0 as Plane, x: 998, z: 490 },
    coffin: { plane: 0 as Plane, x: 998, z: 504 },
    surfaceManorExit: { plane: 0 as Plane, x: 329, z: 667 },
  },
  wizardsBasement: {
    entry: { plane: 0 as Plane, x: 852, z: 606 },
    ladderUp: { plane: 0 as Plane, x: 852, z: 604 },
    essencePortal: { plane: 0 as Plane, x: 868, z: 622 },
    muddySkullAltar: { plane: 0 as Plane, x: 834, z: 636 },
    surfaceWizardsTowerExit: { plane: 0 as Plane, x: 329, z: 889 },
  },
  corsairDungeon: {
    entry: { plane: 0 as Plane, x: 910, z: 608 },
    stairsUp: { plane: 0 as Plane, x: 910, z: 606 },
    resourceExit: { plane: 0 as Plane, x: 1004, z: 654 },
    surfaceCorsairExit: { plane: 0 as Plane, x: 42, z: 972 },
    surfaceResourceExit: { plane: 0 as Plane, x: 34, z: 968 },
  },
  camdozaal: {
    entry: { plane: 0 as Plane, x: 836, z: 700 },
    exitPortal: { plane: 0 as Plane, x: 836, z: 698 },
    surfaceIceMountainExit: { plane: 0 as Plane, x: 208, z: 527 },
  },
  runeEssenceMine: {
    entry: { plane: 0 as Plane, x: 972, z: 731 },
    returnWizardsBasement: { plane: 0 as Plane, x: 864, z: 622 },
    returnVarrockAubury: { plane: 0 as Plane, x: 476, z: 620 },
  },
  // === WAVE 4 FREE BONUS REALMS (strictly inside CAVERN_REGION_BOUNDS z: 942..1016, ZERO overlaps!) ===
  kbdLair: {
    entry: { plane: 0 as Plane, x: 841, z: 970 },
    leverOut: { plane: 0 as Plane, x: 841, z: 972 },
    bossPos: { plane: 0 as Plane, x: 841, z: 954 },
    surfaceLavaMazeExit: { plane: 0 as Plane, x: 310, z: 144 },
  },
  giantMoleLair: {
    entry: { plane: 0 as Plane, x: 907, z: 959 },
    ropeUp: { plane: 0 as Plane, x: 907, z: 957 },
    chambers: [
      { plane: 0 as Plane, x: 907, z: 949 },
      { plane: 0 as Plane, x: 882, z: 950 },
      { plane: 0 as Plane, x: 932, z: 950 },
      { plane: 0 as Plane, x: 882, z: 968 },
      { plane: 0 as Plane, x: 932, z: 968 },
    ] as readonly PortalAnchor[],
    surfaceFaladorParkExit: { plane: 0 as Plane, x: 222, z: 655 },
  },
  zanarisGlade: {
    entry: { plane: 0 as Plane, x: 960, z: 960 },
    shedExit: { plane: 0 as Plane, x: 958, z: 960 },
    fairyRingPos: { plane: 0 as Plane, x: 984, z: 958 },
    dramenTreePos: { plane: 0 as Plane, x: 1008, z: 951 },
    bankPos: { plane: 0 as Plane, x: 970, z: 948 },
    marketPos: { plane: 0 as Plane, x: 995, z: 966 },
    surfaceZanarisShedExit: { plane: 0 as Plane, x: 434, z: 897 },
  },
  taverleyDungeon: {
    entry: { plane: 0 as Plane, x: 828, z: 998 },
    ladderUp: { plane: 0 as Plane, x: 826, z: 998 },
    cauldronOfThunder: { plane: 0 as Plane, x: 836, z: 990 },
    surfaceTaverleyExit: { plane: 0 as Plane, x: 106, z: 636 },
  },
  barrowsCrypt: {
    entry: { plane: 0 as Plane, x: 942, z: 999 },
    stairsUp: { plane: 0 as Plane, x: 940, z: 999 },
    rewardChestPos: { plane: 0 as Plane, x: 978, z: 999 },
    surfacePaterdomusExit: { plane: 0 as Plane, x: 684, z: 535 },
  },
  // === WAVE 6 ULTIMATE FREE ENDGAME REALMS (Far-NW Deep Void x: 2..114, z: 2..300 — safe wildernessLevel=0, ZERO overlaps!) ===
  tzhaarFightCave: {
    entry: { plane: 0 as Plane, x: 56, z: 64 },
    exitPortal: { plane: 0 as Plane, x: 56, z: 68 },
    bossPos: { plane: 0 as Plane, x: 56, z: 36 },
    shopPos: { plane: 0 as Plane, x: 46, z: 65 },
    surfaceKaramjaVolcanoExit: { plane: 0 as Plane, x: 64, z: 881 },
  },
  godWarsDungeon: {
    entry: { plane: 0 as Plane, x: 32, z: 147 },
    ropeUp: { plane: 0 as Plane, x: 28, z: 147 },
    bossDoor: { plane: 0 as Plane, x: 48, z: 147 },
    bossPos: { plane: 0 as Plane, x: 68, z: 147 },
    altarPos: { plane: 0 as Plane, x: 82, z: 147 },
    surfaceIceMountainExit: { plane: 0 as Plane, x: 232, z: 516 },
  },
  slayerTower: {
    entry: { plane: 0 as Plane, x: 57, z: 272 },
    exitPortal: { plane: 0 as Plane, x: 57, z: 276 },
    vannakaPos: { plane: 0 as Plane, x: 57, z: 266 },
    gargoyleWing: { plane: 0 as Plane, x: 38, z: 244 },
    abyssalWing: { plane: 0 as Plane, x: 76, z: 244 },
    surfacePaterdomusExit: { plane: 0 as Plane, x: 687, z: 529 },
  },
  // === WAVE 10 NEW REAL OSRS UNDERGROUND REALMS (Safe NW Deep-Void x: 2..114, z: 306..390, wildernessLevel=0!) ===
  lumbridgeSwampCaves: {
    entry: { plane: 0 as Plane, x: 16, z: 320 },
    ropeUpToSwamp: { plane: 0 as Plane, x: 16, z: 318 },
    cellarBreachEntry: { plane: 0 as Plane, x: 56, z: 318 },
    cellarBreachPortal: { plane: 0 as Plane, x: 58, z: 318 },
    surfaceLumbridgeSwampExit: { plane: 0 as Plane, x: 438, z: 908 },
  },
  draynorSewers: {
    entry: { plane: 0 as Plane, x: 92, z: 316 },
    ladderUp: { plane: 0 as Plane, x: 92, z: 314 },
    surfaceDraynorExit: { plane: 0 as Plane, x: 316, z: 800 },
  },
  melzarsMazeBasement: {
    entry: { plane: 0 as Plane, x: 82, z: 374 },
    stairsUp: { plane: 0 as Plane, x: 80, z: 374 },
    mapChestPos: { plane: 0 as Plane, x: 98, z: 358 },
    surfaceMelzarsExit: { plane: 0 as Plane, x: 150, z: 788 },
  },
  mageBankCavern: {
    entry: { plane: 0 as Plane, x: 50, z: 375 },
    leverOut: { plane: 0 as Plane, x: 54, z: 375 },
    sparklingPoolEast: { plane: 0 as Plane, x: 56, z: 369 },
    westChamberArrival: { plane: 0 as Plane, x: 24, z: 375 },
    sparklingPoolWest: { plane: 0 as Plane, x: 28, z: 375 },
    surfaceMageArenaExit: { plane: 0 as Plane, x: 312, z: 50 },
  },
} as const;

/**
 * Canonical Elemental Runecrafting Altar Temple Coordinates (ALL 6 F2P Altars!).
 * Note: ZERO fake essence rocks inside any temple; players mine Rune Essence in Rune Essence Mine!
 */
export const ALTAR_PORTALS = {
  air: {
    entry: { plane: 0 as Plane, x: 852, z: 842 },
    altarPos: { plane: 0 as Plane, x: 852, z: 822 },
    exitPortalPos: { plane: 0 as Plane, x: 852, z: 846 },
    surfaceRuins: { plane: 0 as Plane, x: 204, z: 730 },
  },
  mind: {
    entry: { plane: 0 as Plane, x: 920, z: 842 },
    altarPos: { plane: 0 as Plane, x: 920, z: 822 },
    exitPortalPos: { plane: 0 as Plane, x: 920, z: 846 },
    surfaceRuins: { plane: 0 as Plane, x: 196, z: 607 },
  },
  water: {
    entry: { plane: 0 as Plane, x: 988, z: 842 },
    altarPos: { plane: 0 as Plane, x: 988, z: 822 },
    exitPortalPos: { plane: 0 as Plane, x: 988, z: 846 },
    surfaceRuins: { plane: 0 as Plane, x: 397, z: 914 },
  },
  earth: {
    entry: { plane: 0 as Plane, x: 852, z: 920 },
    altarPos: { plane: 0 as Plane, x: 852, z: 900 },
    exitPortalPos: { plane: 0 as Plane, x: 852, z: 924 },
    surfaceRuins: { plane: 0 as Plane, x: 526, z: 549 },
  },
  fire: {
    entry: { plane: 0 as Plane, x: 920, z: 920 },
    altarPos: { plane: 0 as Plane, x: 920, z: 900 },
    exitPortalPos: { plane: 0 as Plane, x: 920, z: 924 },
    surfaceRuins: { plane: 0 as Plane, x: 562, z: 755 },
  },
  body: {
    entry: { plane: 0 as Plane, x: 988, z: 920 },
    altarPos: { plane: 0 as Plane, x: 988, z: 900 },
    exitPortalPos: { plane: 0 as Plane, x: 988, z: 924 },
    surfaceRuins: { plane: 0 as Plane, x: 264, z: 575 },
  },
} as const;

// === Local Verified Ore Helper (uses exact GLB modelIds & MINING_ROCKS resourceTypes!) ===
type VerifiedOre =
  | 'clay'
  | 'copper'
  | 'tin'
  | 'blurite'
  | 'iron'
  | 'silver'
  | 'coal'
  | 'gold'
  | 'mithril'
  | 'adamant'
  | 'runite'
  | 'rune_essence'
  | 'barronite';

const VERIFIED_ORE_META: Record<VerifiedOre, { modelId: string; name: string; examine: string }> = {
  clay: { modelId: 'rock_clay', name: 'Clay rocks', examine: "Rich potter's clay veins." },
  copper: { modelId: 'rock_copper', name: 'Copper rocks', examine: 'Gleaming orange copper ore.' },
  tin: { modelId: 'rock_tin', name: 'Tin rocks', examine: 'Silvery veins of tin ore.' },
  blurite: { modelId: 'rock_mithril', name: 'Blurite rocks', examine: 'Rare frosty blue Imcando blurite ore.' },
  iron: { modelId: 'rock_iron', name: 'Iron rocks', examine: 'Rust-red iron ore veins.' },
  silver: { modelId: 'rock_silver', name: 'Silver rocks', examine: 'Shining veins of pure silver.' },
  coal: { modelId: 'rock_coal', name: 'Coal rocks', examine: 'Dense seams of black coal.' },
  gold: { modelId: 'rock_gold', name: 'Gold rocks', examine: 'Glittering veins of gold ore.' },
  mithril: { modelId: 'rock_mithril', name: 'Mithril rocks', examine: 'Deep sapphire mithril veins.' },
  adamant: { modelId: 'rock_adamant', name: 'Adamantite rocks', examine: 'Hard green adamantite veins.' },
  runite: { modelId: 'rock_runite', name: 'Runite rocks', examine: 'Legendary cyan runite ore!' },
  rune_essence: { modelId: 'rock_rune_essence', name: 'Rune Essence', examine: 'Pulsating raw runic stone ready to mine.' },
  barronite: { modelId: 'barronite_rock', name: 'Barronite vein', examine: 'Ancient glowing purple Camdozaal barronite.' },
};

function placeOre(wb: WorldBuilder, ore: VerifiedOre, x: number, z: number): void {
  const m = VERIFIED_ORE_META[ore];
  wb.addProp({
    modelId: m.modelId,
    category: 'rock',
    name: m.name,
    examine: m.examine,
    x,
    z,
    width: 1,
    depth: 1,
    solid: true,
    actions: ['Mine', 'Prospect', 'Examine'],
    resourceType: ore,
  });
}

// === WAVE 10 3D UNDERGROUND TOPOGRAPHY & RECESSED MASONRY SCULPTING ENGINE ===
const HEIGHT_STRIDE = 1025; // WORLD_SIZE + 1 (exact heightfield vertex stride!)

function getTileAvgHeight(wb: WorldBuilder, x: number, z: number): number {
  const r0 = z * HEIGHT_STRIDE + x;
  const r1 = (z + 1) * HEIGHT_STRIDE + x;
  return (wb.heights[r0] + wb.heights[r0 + 1] + wb.heights[r1] + wb.heights[r1 + 1]) * 0.25;
}

function clearVoidApron(wb: WorldBuilder, x1: number, z1: number, x2: number, z2: number): void {
  wb.registerUndergroundRect(x1, x2, z1, z2);
  wb.fillRect(0, x1, z1, x2, z2, TileUnderlay.VOID_BLACK, TileOverlay.NONE, false);
  for (let z = z1; z <= z2; z++) {
    const row = z * 1024;
    for (let x = x1; x <= x2; x++) {
      wb.collision[row + x] = (wb.collision[row + x] & ~CollisionFlag.WATER) | CollisionFlag.UNWALKABLE;
    }
  }
}

interface CavernChamberSpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  flat?: number;
  floorY?: number;
}

interface CavernCorridorSpec {
  points: readonly (readonly [number, number])[];
  halfW: number;
  chanW?: number;
  floorY?: number;
}

interface CavernPillarSpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  h?: number;
  flat?: number;
}

interface CavernRidgeSpec {
  points: readonly (readonly [number, number])[];
  halfW: number;
  h?: number;
  flat?: number;
}

interface SculptedCavernSpec {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  voidRect?: readonly [number, number, number, number];
  plateauH: number;
  rimUnderlay: TileUnderlayId;
  rimOverlay?: TileOverlayId;
  floorUnderlay: TileUnderlayId;
  floorOverlay?: TileOverlayId;
  cliffThreshold?: number;
  rimNoiseAmp?: number;
  chambers?: readonly CavernChamberSpec[];
  corridors?: readonly CavernCorridorSpec[];
  pillars?: readonly CavernPillarSpec[];
  ridges?: readonly CavernRidgeSpec[];
  guaranteedWalkable?: readonly (readonly [number, number, number?])[];
}

/**
 * Wave 10 Natural Sculpted 3D Cavern Builder:
 * Raises the entire rect to a `+4.5..6.0m` sculpted rock/ice/obsidian plateau, carves organic
 * multi-chamber valleys & curving corridors down to `0.0m`, adds central rock pillar/ridge
 * formations, applies subtle natural crag relief on cliff tops, and bakes tile materials +
 * `UNWALKABLE | PROJECTILE_BLOCK` collision directly from the 3D heightfield — ZERO `wall_cavern` boxes!
 */
function carveSculptedCavern(wb: WorldBuilder, spec: SculptedCavernSpec): void {
  const {
    x1,
    z1,
    x2,
    z2,
    plateauH,
    rimUnderlay,
    rimOverlay = TileOverlay.NONE,
    floorUnderlay,
    floorOverlay = TileOverlay.CAVE_FLOOR,
    cliffThreshold = 1.35,
    rimNoiseAmp = 0.42,
  } = spec;

  if (spec.voidRect) {
    clearVoidApron(wb, spec.voidRect[0], spec.voidRect[1], spec.voidRect[2], spec.voidRect[3]);
  } else {
    wb.registerUndergroundRect(x1, x2, z1, z2);
  }

  // 1. Raise full cavern rect to `plateauH` with exact zero-bleed apron (`apron: 1`)
  wb.sculptPlateau(x1, z1, x2, z2, plateauH, { apron: 1, mode: 'set' });

  // 2. Carve organic chambers & twisting cavern corridors down to walkable valley floor
  if (spec.chambers) {
    for (const c of spec.chambers) {
      const fy = c.floorY ?? 0.0;
      wb.sculptValley(c.cx, c.cz, c.rx, c.rz, Math.max(0.5, plateauH - fy), {
        flatFloorRatio: c.flat ?? 0.62,
        minFloorY: fy,
        falloff: 'steep',
      });
    }
  }
  if (spec.corridors) {
    for (const cor of spec.corridors) {
      const fy = cor.floorY ?? 0.0;
      wb.carveRiverValley(cor.points, cor.halfW, {
        channelHalfWidth: cor.chanW ?? Math.max(1.5, cor.halfW * 0.68),
        floorY: fy,
        falloff: 'steep',
      });
    }
  }

  // 3. Raise central sculpted rock pillar islands & ridge promontories
  if (spec.pillars) {
    for (const p of spec.pillars) {
      wb.sculptHill(p.cx, p.cz, p.rx, p.rz, p.h ?? plateauH, {
        mode: 'max',
        flatTopRatio: p.flat ?? 0.45,
        falloff: 'steep',
      });
    }
  }
  if (spec.ridges) {
    for (const r of spec.ridges) {
      wb.sculptRidge(r.points, r.halfW, r.h ?? plateauH, {
        mode: 'max',
        flatCrestRatio: r.flat ?? 0.35,
        falloff: 'steep',
      });
    }
  }

  // 4. Guarantee every portal, ladder, ore, chest, boss & NPC anchor sits on dead-level walkable floor (`y = 0.0m`)!
  if (spec.guaranteedWalkable) {
    for (const [gx, gz, rad = 2] of spec.guaranteedWalkable) {
      const r = Math.max(1.2, rad);
      wb.sculptValley(gx, gz, r + 2.2, r + 2.2, plateauH + 2.5, {
        flatFloorRatio: 0.72,
        minFloorY: 0.0,
        falloff: 'steep',
      });
    }
  }

  // 5. Add deterministic organic crag relief strictly on elevated cliff-rim vertices
  if (rimNoiseAmp > 0.01) {
    for (let vz = z1 + 1; vz <= z2; vz++) {
      const row = vz * HEIGHT_STRIDE;
      for (let vx = x1 + 1; vx <= x2; vx++) {
        const vi = row + vx;
        const h = wb.heights[vi];
        if (h > cliffThreshold + 0.85) {
          const wave = Math.sin(vx * 0.47 + vz * 0.31) * 0.6 + Math.cos(vx * 0.29 - vz * 0.53) * 0.4;
          wb.heights[vi] = h + wave * rimNoiseAmp;
        }
      }
    }
  }

  // 6. Bake tile materials + height-driven cliff collision (keeps 1-tile outer perimeter sealed)
  for (let z = z1; z <= z2; z++) {
    const row = z * 1024;
    const isOuterZ = z === z1 || z === z2;
    for (let x = x1; x <= x2; x++) {
      const idx = row + x;
      const isOuter = isOuterZ || x === x1 || x === x2;
      const avgH = getTileAvgHeight(wb, x, z);
      if (isOuter || avgH >= cliffThreshold) {
        wb.underlays[idx] = rimUnderlay;
        wb.overlays[idx] = rimOverlay;
        wb.overlayShapes[idx] = rimOverlay !== TileOverlay.NONE ? 1 : 0;
        wb.collision[idx] =
          (wb.collision[idx] & ~CollisionFlag.WATER) |
          CollisionFlag.UNWALKABLE |
          CollisionFlag.PROJECTILE_BLOCK;
      } else {
        wb.underlays[idx] = floorUnderlay;
        wb.overlays[idx] = floorOverlay;
        wb.overlayShapes[idx] = floorOverlay !== TileOverlay.NONE ? 1 : 0;
        wb.collision[idx] &= ~(
          CollisionFlag.WATER |
          CollisionFlag.UNWALKABLE |
          CollisionFlag.PROJECTILE_BLOCK |
          CollisionFlag.OBJECT_SOLID
        );
      }
    }
  }
}

interface RecessedRoomSpec {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  underlay?: TileUnderlayId;
  overlay?: TileOverlayId;
  wallKind?: WallEdgeKind;
  floorY?: number;
}

interface RecessedMasonrySpec {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  voidRect?: readonly [number, number, number, number];
  plateauH: number;
  plateauUnderlay: TileUnderlayId;
  plateauOverlay?: TileOverlayId;
  defaultUnderlay: TileUnderlayId;
  defaultOverlay: TileOverlayId;
  defaultWallKind: WallEdgeKind;
  rooms: readonly RecessedRoomSpec[];
  addPerimeterWalls?: boolean;
}

/**
 * Wave 10 Recessed Masonry Underground Dungeon Builder:
 * Embeds compact, authentic OSRS stone cellars, basements, crypts & vaulted sewer corridors
 * cleanly at `y = 0.0m` recessed inside a `+2.8..4.0m` surrounding earthen/rock/void plateau,
 * automatically emitting crisp masonry walls strictly along exterior room boundaries!
 */
function buildRecessedMasonryDungeon(wb: WorldBuilder, spec: RecessedMasonrySpec): void {
  const {
    x1,
    z1,
    x2,
    z2,
    plateauH,
    plateauUnderlay,
    plateauOverlay = TileOverlay.NONE,
    defaultUnderlay,
    defaultOverlay,
    defaultWallKind,
    rooms,
    addPerimeterWalls = true,
  } = spec;

  if (spec.voidRect) {
    clearVoidApron(wb, spec.voidRect[0], spec.voidRect[1], spec.voidRect[2], spec.voidRect[3]);
  } else {
    wb.registerUndergroundRect(x1, x2, z1, z2);
  }

  // Raise outer rect to plateauH & seal unwalkable
  wb.sculptPlateau(x1, z1, x2, z2, plateauH, { apron: 1, mode: 'set' });
  wb.fillRect(0, x1, z1, x2, z2, plateauUnderlay, plateauOverlay, false);
  for (let z = z1; z <= z2; z++) {
    const row = z * 1024;
    for (let x = x1; x <= x2; x++) {
      wb.collision[row + x] =
        (wb.collision[row + x] & ~CollisionFlag.WATER) |
        CollisionFlag.UNWALKABLE |
        CollisionFlag.PROJECTILE_BLOCK;
    }
  }

  const w = x2 - x1 + 1;
  const h = z2 - z1 + 1;
  const inRoom = new Uint8Array(w * h);
  const wallKinds: (WallEdgeKind | undefined)[] = new Array(w * h);

  for (const r of rooms) {
    const rx1 = Math.max(x1 + 1, Math.min(r.x1, r.x2));
    const rx2 = Math.min(x2 - 1, Math.max(r.x1, r.x2));
    const rz1 = Math.max(z1 + 1, Math.min(r.z1, r.z2));
    const rz2 = Math.min(z2 - 1, Math.max(r.z1, r.z2));
    const fy = r.floorY ?? 0.0;
    wb.sculptPlateau(rx1, rz1, rx2, rz2, fy, { apron: 1, mode: 'set' });
    const ul = r.underlay ?? defaultUnderlay;
    const ov = r.overlay ?? defaultOverlay;
    const wk = r.wallKind ?? defaultWallKind;
    for (let z = rz1; z <= rz2; z++) {
      const row = z * 1024;
      const mRow = (z - z1) * w;
      for (let x = rx1; x <= rx2; x++) {
        const idx = row + x;
        wb.underlays[idx] = ul;
        wb.overlays[idx] = ov;
        wb.overlayShapes[idx] = ov !== TileOverlay.NONE ? 1 : 0;
        wb.collision[idx] &= ~(
          CollisionFlag.WATER |
          CollisionFlag.UNWALKABLE |
          CollisionFlag.PROJECTILE_BLOCK |
          CollisionFlag.OBJECT_SOLID
        );
        const mi = mRow + (x - x1);
        inRoom[mi] = 1;
        wallKinds[mi] = wk;
      }
    }
  }

  if (addPerimeterWalls) {
    for (let lz = 0; lz < h; lz++) {
      const z = z1 + lz;
      const mRow = lz * w;
      for (let lx = 0; lx < w; lx++) {
        const mi = mRow + lx;
        if (!inRoom[mi]) continue;
        const x = x1 + lx;
        const wk = wallKinds[mi] ?? defaultWallKind;
        if (lz === 0 || !inRoom[mi - w]) wb.addWall(0, x, z, 'N', wk, 0);
        if (lz === h - 1 || !inRoom[mi + w]) wb.addWall(0, x, z, 'S', wk, 0);
        if (lx === 0 || !inRoom[mi - 1]) wb.addWall(0, x, z, 'W', wk, 0);
        if (lx === w - 1 || !inRoom[mi + 1]) wb.addWall(0, x, z, 'E', wk, 0);
      }
    }
  }
}

/** Paint a walkable floor material override STRICTLY onto already-walkable tiles (never erases sculpted cliffs!). */
function paintWalkableFloor(
  wb: WorldBuilder,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  underlay: TileUnderlayId,
  overlay: TileOverlayId = TileOverlay.NONE
): void {
  const bx1 = Math.min(x1, x2);
  const bx2 = Math.max(x1, x2);
  const bz1 = Math.min(z1, z2);
  const bz2 = Math.max(z1, z2);
  for (let z = bz1; z <= bz2; z++) {
    const row = z * 1024;
    for (let x = bx1; x <= bx2; x++) {
      const idx = row + x;
      if (wb.collision[idx] & (CollisionFlag.UNWALKABLE | CollisionFlag.WATER)) continue;
      wb.underlays[idx] = underlay;
      wb.overlays[idx] = overlay;
      wb.overlayShapes[idx] = overlay !== TileOverlay.NONE ? 1 : 0;
    }
  }
}

/** Paint a recessed molten lava pool (depresses terrain vertices to `-0.8..-1.2m` below the cavern floor!). */
function setRecessedLavaPool(wb: WorldBuilder, cx: number, cz: number, rx: number, rz: number, depthY = -0.95): void {
  wb.sculptValley(cx, cz, rx + 1.2, rz + 1.2, Math.abs(depthY) + 1.2, {
    flatFloorRatio: 0.65,
    minFloorY: depthY,
    falloff: 'steep',
  });
  setLavaPool(wb, cx, cz, rx, rz);
}

/** Carve an underground water stream along a polyline with recessed bed & explicit water surface height! */
function paintUndergroundStream(
  wb: WorldBuilder,
  points: readonly (readonly [number, number])[],
  halfW: number,
  overlay: TileOverlayId = TileOverlay.WATER_RIVER,
  waterY = -0.25
): void {
  let minX = 1023, maxX = 0, minZ = 1023, maxZ = 0;
  for (const [px, pz] of points) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  const pad = Math.ceil(halfW) + 2;
  wb.setWaterBasinHeight(minX - pad, minZ - pad, maxX + pad, maxZ + pad, waterY);
  const hwSq = halfW * halfW;
  for (let z = Math.max(1, Math.floor(minZ - pad)); z <= Math.min(1022, Math.ceil(maxZ + pad)); z++) {
    const row = z * 1024;
    for (let x = Math.max(1, Math.floor(minX - pad)); x <= Math.min(1022, Math.ceil(maxX + pad)); x++) {
      let bestSq = hwSq + 1;
      for (let i = 0; i < points.length - 1; i++) {
        const [ax, az] = points[i];
        const [bx, bz] = points[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
        const dSq = (x - (ax + dx * t)) ** 2 + (z - (az + dz * t)) ** 2;
        if (dSq < bestSq) bestSq = dSq;
      }
      if (bestSq <= hwSq) {
        const idx = row + x;
        wb.underlays[idx] = TileUnderlay.WATER_BED;
        wb.overlays[idx] = overlay;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] = (wb.collision[idx] & ~CollisionFlag.UNWALKABLE) | CollisionFlag.WATER;
      }
    }
  }
}

// === WAVE 10 ICONIC UNDERGROUND GLB PROP HELPERS (6 New Blender Models from #726!) ===
function addCaveColumn(wb: WorldBuilder, x: number, z: number, name = 'Cavern rock column'): void {
  safeDungeonProp(wb, {
    modelId: 'cave_column_tall',
    category: 'scenery',
    name,
    examine: 'A towering ribbed limestone stalagmite-stalactite column supporting the cavern roof.',
    x,
    z,
    width: 1,
    depth: 1,
    solid: true,
    blocksProjectiles: true,
  });
}

function addSewerDrainPipe(wb: WorldBuilder, x: number, z: number, rotation: TileRotation = 0, name = 'Sewer drain pipe'): void {
  safeDungeonProp(wb, {
    modelId: 'sewer_drain_pipe',
    category: 'scenery',
    name,
    examine: 'A protruding cylindrical masonry sewer pipe dripping murky subterranean runoff.',
    x,
    z,
    rotation,
    width: 1,
    depth: 1,
    solid: false,
  });
}

function addCrimsonDrape(wb: WorldBuilder, x: number, z: number, rotation: TileRotation = 0): void {
  safeDungeonProp(wb, {
    modelId: 'crimson_velvet_drape',
    category: 'scenery',
    name: 'Crimson velvet drape',
    examine: 'Tall blood-red pleated velvet drapery hung from wrought-iron crypt rods.',
    x,
    z,
    rotation,
    width: 1,
    depth: 1,
    solid: false,
  });
}

function addTrilithon(wb: WorldBuilder, x: number, z: number, rotation: TileRotation = 0, name = 'Ancient Trilithon'): void {
  safeDungeonProp(wb, {
    modelId: 'stonehenge_trilithon',
    category: 'scenery',
    name,
    examine: 'A prehistoric rough-hewn stone trilithon arch humming with runic resonance.',
    x,
    z,
    rotation,
    width: 2,
    depth: 1,
    solid: true,
    blocksProjectiles: true,
  });
}

function addTzhaarVein(wb: WorldBuilder, x: number, z: number, rotation: TileRotation = 0): void {
  safeDungeonProp(wb, {
    modelId: 'tzhaar_obsidian_vein',
    category: 'scenery',
    name: 'Obsidian magma vein',
    examine: 'Towering black volcanic obsidian laced with glowing crimson-orange magma fissures.',
    x,
    z,
    rotation,
    width: 1,
    depth: 1,
    solid: true,
    blocksProjectiles: true,
  });
}

function addEssenceSpire(wb: WorldBuilder, x: number, z: number, name = 'Giant Rune Essence Spire'): void {
  wb.addProp({
    modelId: 'essence_spire_giant',
    category: 'scenery',
    name,
    examine: 'A colossal curving spire of raw crystalline Rune Essence piercing the glacial basin!',
    x,
    z,
    width: 2,
    depth: 2,
    solid: true,
    blocksProjectiles: true,
  });
}

/**
 * Carves a walled cavern room inside a void-isolated underground realm:
 * fills walkable floor, adds solid outer cavern walls around its bounding perimeter,
 * leaving explicit doorways/passages open!
 */
function carveCavernEnclosure(
  wb: WorldBuilder,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  underlay: TileUnderlayId,
  overlay: TileOverlayId,
  wallKind: WallEdgeKind = 'wall_cavern'
): void {
  wb.registerUndergroundRect(x1, x2, z1, z2);
  wb.fillRect(0, x1, z1, x2, z2, underlay, overlay, true);
  for (let x = x1; x <= x2; x++) {
    wb.addWall(0, x, z1, 'N', wallKind, 0);
    wb.addWall(0, x, z2, 'S', wallKind, 0);
  }
  for (let z = z1; z <= z2; z++) {
    wb.addWall(0, x1, z, 'W', wallKind, 0);
    wb.addWall(0, x2, z, 'E', wallKind, 0);
  }
}

/**
 * Carves an isolated endgame realm inside a deep pitch-black void apron outside CAVERN_REGION_BOUNDS:
 * clears any ocean water in `voidRect` to subterranean `VOID_BLACK` + `UNWALKABLE`, registers the entire
 * `voidRect` as an `undergroundRect` (so WorldMapModal ocean-masks it cleanly with zero black border!),
 * and builds the walled playable chamber inside `x1..x2, z1..z2`.
 */
function carveIsolatedEndgameRealm(
  wb: WorldBuilder,
  voidX1: number,
  voidZ1: number,
  voidX2: number,
  voidZ2: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  underlay: TileUnderlayId,
  overlay: TileOverlayId,
  wallKind: WallEdgeKind = 'wall_cavern'
): void {
  wb.registerUndergroundRect(voidX1, voidX2, voidZ1, voidZ2);
  wb.fillRect(0, voidX1, voidZ1, voidX2, voidZ2, TileUnderlay.VOID_BLACK, TileOverlay.NONE, false);
  for (let z = voidZ1; z <= voidZ2; z++) {
    const row = z * 1024;
    for (let x = voidX1; x <= voidX2; x++) {
      wb.collision[row + x] = (wb.collision[row + x] & ~CollisionFlag.WATER) | CollisionFlag.UNWALKABLE;
    }
  }
  wb.fillRect(0, x1, z1, x2, z2, underlay, overlay, true);
  for (let z = z1; z <= z2; z++) {
    const row = z * 1024;
    for (let x = x1; x <= x2; x++) {
      wb.collision[row + x] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE);
    }
  }
  for (let x = x1; x <= x2; x++) {
    wb.addWall(0, x, z1, 'N', wallKind, 0);
    wb.addWall(0, x, z2, 'S', wallKind, 0);
  }
  for (let z = z1; z <= z2; z++) {
    wb.addWall(0, x1, z, 'W', wallKind, 0);
    wb.addWall(0, x2, z, 'E', wallKind, 0);
  }
}

/** Helper to paint an impassable rock/void pillar block inside a dungeon to create organic multi-room corridors! */
function carveVoidBlock(wb: WorldBuilder, x1: number, z1: number, x2: number, z2: number, wallKind: WallEdgeKind = 'wall_cavern'): void {
  wb.fillRect(0, x1, z1, x2, z2, TileUnderlay.VOID_BLACK, TileOverlay.NONE, false);
  for (let z = z1; z <= z2; z++) {
    for (let x = x1; x <= x2; x++) {
      wb.collision[z * 1024 + x] |= CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK;
    }
  }
  for (let x = x1; x <= x2; x++) {
    wb.addWall(0, x, z1, 'N', wallKind, 0);
    wb.addWall(0, x, z2, 'S', wallKind, 0);
  }
  for (let z = z1; z <= z2; z++) {
    wb.addWall(0, x1, z, 'W', wallKind, 0);
    wb.addWall(0, x2, z, 'E', wallKind, 0);
  }
}

/**
 * Grounded Dungeon Lighting & Handcrafted Clutter Helpers (ZERO floating mid-air `torch_sconce`s!).
 * Every prop checks occupancy & reserved NPC/portal/door tiles so dense dungeon dressing NEVER blocks movement!
 */
const DUNGEON_RESERVED_TILES = new Set<string>();
const DUNGEON_SOLID_USED = new Set<string>();

function resetDungeonGuards(): void {
  DUNGEON_RESERVED_TILES.clear();
  DUNGEON_SOLID_USED.clear();
  // Reserve every dungeon NPC spawn tile (+1 cardinals only where tight) & every portal/entry/exit tile!
  for (const s of dungeonSpawns) {
    DUNGEON_RESERVED_TILES.add(`${s.x},${s.z}`);
  }
  const reservePt = (p: PortalAnchor, radius = 1) => {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        DUNGEON_RESERVED_TILES.add(`${p.x + dx},${p.z + dz}`);
      }
    }
  };
  for (const group of Object.values(DUNGEON_PORTALS)) {
    for (const v of Object.values(group)) {
      if (Array.isArray(v)) {
        for (const p of v) reservePt(p as PortalAnchor, 1);
      } else if (v && typeof v === 'object' && 'x' in v && 'z' in v) {
        reservePt(v as PortalAnchor, 1);
      }
    }
  }
  for (const group of Object.values(ALTAR_PORTALS)) {
    for (const v of Object.values(group)) reservePt(v as PortalAnchor, 1);
  }
  // Also reserve Stronghold inter-floor return landings, boss LOS corridors & surface drop landings!
  for (const [rx, rz] of [
    [900, 138], [1004, 138], [900, 230], // Stronghold up landings
    [877, 46], // Tutorial bank ladder stand tile
    [842, 334], // Brass Key Hut drop landing
    [844, 451], // Falador Dwarven Mine drop landing
    [998, 502], // Count Draynor boss spawn tile (coffin.z - 2)
    [68, 152], [68, 151], [68, 150], [68, 149], [68, 148], // General Graardor LOS lane
    [841, 959], [841, 958], [841, 957], [841, 956], [841, 955], // KBD LOS lane
    [56, 40], [56, 41], [56, 42], [56, 43], // TzTok-Jad LOS lane
  ]) {
    reservePt({ plane: 0 as Plane, x: rx, z: rz }, 1);
  }
}

function canPlaceDungeonProp(wb: WorldBuilder, x: number, z: number, width = 1, depth = 1, solid = true): boolean {
  for (let dz = 0; dz < depth; dz++) {
    for (let dx = 0; dx < width; dx++) {
      const tx = x + dx;
      const tz = z + dz;
      if (!wb.inBounds(tx, tz)) return false;
      const idx = tz * 1024 + tx;
      if (wb.collision[idx] & (CollisionFlag.UNWALKABLE | CollisionFlag.WATER | CollisionFlag.OBJECT_SOLID)) return false;
      if (solid && DUNGEON_RESERVED_TILES.has(`${tx},${tz}`)) return false;
      if (solid && DUNGEON_SOLID_USED.has(`${tx},${tz}`)) return false;
      if (solid) {
        for (let i = 0; i < wb.objects.length; i++) {
          const o = wb.objects[i];
          if (!o.solid || o.plane !== 0) continue;
          if (tx >= o.x && tx < o.x + o.width && tz >= o.z && tz < o.z + o.depth) return false;
        }
      }
    }
  }
  return true;
}

function markDungeonPropUsed(x: number, z: number, width = 1, depth = 1, solid = true): void {
  if (!solid) return;
  for (let dz = 0; dz < depth; dz++) {
    for (let dx = 0; dx < width; dx++) {
      DUNGEON_SOLID_USED.add(`${x + dx},${z + dz}`);
    }
  }
}

function safeDungeonProp(
  wb: WorldBuilder,
  spec: Parameters<WorldBuilder['addProp']>[0]
): boolean {
  const w = spec.width ?? 1;
  const d = spec.depth ?? 1;
  const solid = spec.solid ?? true;
  if (!canPlaceDungeonProp(wb, spec.x, spec.z, w, d, solid)) return false;
  wb.addProp(spec);
  markDungeonPropUsed(spec.x, spec.z, w, d, solid);
  return true;
}

/** Grounded 3-legged wrought-iron fire brazier (replaces ALL floating mid-air wall sconces!). */
function addTorch(wb: WorldBuilder, x: number, z: number, rotation: TileRotation = 0): void {
  safeDungeonProp(wb, {
    modelId: 'standing_brazier',
    category: 'scenery',
    name: 'Iron Fire Brazier',
    examine: 'A sturdy forged-iron brazier crackling with warm dungeon coals.',
    x,
    z,
    rotation,
    solid: true,
  });
}

function addCandelabra(wb: WorldBuilder, x: number, z: number, name = 'Standing Candelabra'): void {
  safeDungeonProp(wb, {
    modelId: 'candelabra_stand',
    category: 'scenery',
    name,
    examine: 'Tall forged-iron floor candelabra casting warm golden light.',
    x,
    z,
    solid: true,
  });
}

function addDungeonRubble(wb: WorldBuilder, x: number, z: number): void {
  safeDungeonProp(wb, {
    modelId: 'dungeon_rubble',
    category: 'scenery',
    name: 'Fallen dungeon rubble',
    examine: 'Cracked ancient stonework and fallen column fragments.',
    x,
    z,
    solid: true,
  });
}

function addBonePile(wb: WorldBuilder, x: number, z: number): void {
  safeDungeonProp(wb, {
    modelId: 'bone_pile',
    category: 'scenery',
    name: 'Pile of bones',
    examine: 'Weathered bones of less fortunate adventurers.',
    x,
    z,
    solid: false,
  });
}

function addBarricade(wb: WorldBuilder, x: number, z: number, rotation: TileRotation = 0): void {
  safeDungeonProp(wb, {
    modelId: 'wooden_barricade',
    category: 'scenery',
    name: 'Wooden barricade',
    examine: 'Sharpened defensive stakes lashed tightly with hemp rope.',
    x,
    z,
    width: 2,
    depth: 1,
    rotation,
    solid: true,
  });
}

function addStalagmiteCluster(wb: WorldBuilder, x: number, z: number, ice = false): void {
  safeDungeonProp(wb, {
    modelId: ice ? 'ice_crystal_rock' : 'stalagmite_cluster',
    category: 'scenery',
    name: ice ? 'Glacial crystal cluster' : 'Stalagmite cluster',
    examine: ice ? 'Jagged shimmering blue ice crystals.' : 'Clustered limestone cavern stalagmites.',
    x,
    z,
    solid: true,
    blocksProjectiles: false,
  });
}

/** Grounds a dungeon ladder against a stone backing wall edge so NO ladder ever floats freestanding in midair! */
function backLadderWithWall(wb: WorldBuilder, x: number, z: number, edge: 'N' | 'W' | 'E' | 'S' = 'N', wallKind: WallEdgeKind = 'wall_stone'): void {
  wb.addWall(0, x, z, edge, wallKind, 0);
}

/**
 * Handcrafted perimeter & interior chamber dresser: populates walls, corners, and focal pockets
 * strictly avoiding reserved NPCs, portals, doorways, and narrow corridor aisles!
 */
type DungeonTheme = 'war' | 'famine' | 'pestilence' | 'death' | 'sewer' | 'cavern' | 'mine' | 'ice' | 'volcano' | 'crypt' | 'library' | 'camdozaal' | 'zanaris' | 'bandos' | 'slayer';

function dressDungeonBox(
  wb: WorldBuilder,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  theme: DungeonTheme,
  step = 6
): void {
  // Walk perimeter inset by 1 tile (avoiding doorway midpoints!) + sparse interior accents
  const wallCandidates: [number, number][] = [];
  for (let x = x1 + 1; x <= x2 - 1; x += step) {
    wallCandidates.push([x, z1 + 1], [x, z2 - 1]);
  }
  for (let z = z1 + 1 + Math.floor(step / 2); z <= z2 - 1; z += step) {
    wallCandidates.push([x1 + 1, z], [x2 - 1, z]);
  }
  let idx = 0;
  for (const [px, pz] of wallCandidates) {
    // Keep any wall edge with a doorway/gate/archway completely unobstructed!
    const nearDoor = wb.walls.some(
      (w) =>
        w.plane === 0 &&
        Math.abs(w.x - px) <= 2 &&
        Math.abs(w.z - pz) <= 2 &&
        (w.kind === 'door_wood' || w.kind === 'gate_iron' || w.kind === 'wall_archway' || w.kind === 'gate_wood')
    );
    if (nearDoor) continue;
    idx++;
    const mod = idx % 6;
    if (mod === 0) {
      if (theme === 'death' || theme === 'crypt' || theme === 'library') addCandelabra(wb, px, pz);
      else if (theme === 'slayer') safeDungeonProp(wb, { modelId: 'slayer_chain_pillar', category: 'slayer_pillar', name: 'Slayer Chain Pillar', examine: 'Chains rattle in the dark hall.', x: px, z: pz, solid: true });
      else addTorch(wb, px, pz);
    } else if (mod === 1) {
      if (theme === 'war' || theme === 'bandos') addBarricade(wb, px, pz, (idx % 4) as TileRotation);
      else if (theme === 'pestilence' || theme === 'sewer') safeDungeonProp(wb, { modelId: 'fern_clump', category: 'scenery', name: 'Cave fern', examine: 'Damp mossy cavern fronds.', x: px, z: pz, solid: false });
      else if (theme === 'ice') addStalagmiteCluster(wb, px, pz, true);
      else if (theme === 'volcano') safeDungeonProp(wb, { modelId: 'volcano_crater_vent', category: 'scenery', name: 'Volcanic fissure', examine: 'Radiates intense subterranean heat.', x: px, z: pz, solid: true });
      else if (theme === 'library') safeDungeonProp(wb, { modelId: 'bookcase', category: 'scenery', name: 'Ancient bookcase', examine: 'Dusty arcane tomes.', x: px, z: pz, solid: true });
      else if (theme === 'zanaris') safeDungeonProp(wb, { modelId: 'flowerbed_ring', category: 'scenery', name: 'Moonlit flowers', examine: 'Softly glowing Zanaris blossoms.', x: px, z: pz, solid: false });
      else addStalagmiteCluster(wb, px, pz, false);
    } else if (mod === 2) {
      if (theme === 'war' || theme === 'bandos') safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'War weapon rack', examine: 'Iron blades and halberds.', x: px, z: pz, solid: true });
      else if (theme === 'famine' || theme === 'mine' || theme === 'sewer') safeDungeonProp(wb, { modelId: 'barrel', category: 'scenery', name: 'Supply barrel', examine: 'Weathered oak cask.', x: px, z: pz, solid: true });
      else if (theme === 'death' || theme === 'crypt' || theme === 'slayer') safeDungeonProp(wb, { modelId: 'tombstone', category: 'scenery', name: 'Crypt marker', examine: 'Chipped ancient stone tablet.', x: px, z: pz, solid: true });
      else if (theme === 'pestilence') safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Glowing cave toadstool', examine: 'Emits a sickly pale glow.', x: px, z: pz, solid: false });
      else if (theme === 'zanaris') safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Zanaris toadstool', examine: 'Luminously spotted.', x: px, z: pz, solid: false });
      else addDungeonRubble(wb, px, pz);
    } else if (mod === 3) {
      if (theme === 'zanaris') safeDungeonProp(wb, { modelId: 'fern_clump', category: 'scenery', name: 'Fairy fern', examine: 'Silver-tipped glade fronds.', x: px, z: pz, solid: false });
      else if (theme === 'library') safeDungeonProp(wb, { modelId: 'table', category: 'scenery', name: 'Study table', examine: 'Inkwells and rune notes.', x: px, z: pz, solid: true });
      else if (theme === 'mine' || theme === 'camdozaal') safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Ore crate', examine: 'Reinforced dwarven supply box.', x: px, z: pz, solid: true });
      else addBonePile(wb, px, pz);
    } else if (mod === 4) {
      if (theme === 'famine') safeDungeonProp(wb, { modelId: 'flour_sacks', category: 'scenery', name: 'Withered grain sacks', examine: 'Empty sacks in the Catacomb of Famine.', x: px, z: pz, solid: true });
      else if (theme === 'pestilence') safeDungeonProp(wb, { modelId: 'fallen_log', category: 'scenery', name: 'Rotting cavern root', examine: 'Damp mossy timber.', x: px, z: pz, solid: true });
      else if (theme === 'ice') addStalagmiteCluster(wb, px, pz, true);
      else if (theme === 'zanaris') safeDungeonProp(wb, { modelId: 'bench', category: 'scenery', name: 'Moonstone bench', examine: 'Carved for fairy travellers.', x: px, z: pz, solid: true });
      else safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Dungeon crate', examine: 'Battered ironbound crate.', x: px, z: pz, solid: true });
    } else {
      if (theme === 'camdozaal') addPillar(wb, px, pz, 'Carved Imcando column');
      else if (theme === 'zanaris') safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Lunar standing stone', examine: 'Hums softly in the starlight.', x: px, z: pz, solid: true });
      else addDungeonRubble(wb, px, pz);
    }
  }
}

function addPillar(wb: WorldBuilder, x: number, z: number, name = 'Cavern pillar'): void {
  safeDungeonProp(wb, {
    modelId: 'pillar_stone',
    category: 'scenery',
    name,
    examine: 'A weathered stone support column.',
    x,
    z,
    width: 1,
    depth: 1,
    solid: true,
    blocksProjectiles: true,
  });
}

function addStalagmite(wb: WorldBuilder, x: number, z: number, ice = false): void {
  addStalagmiteCluster(wb, x, z, ice);
}

function setLavaPool(wb: WorldBuilder, cx: number, cz: number, rx: number, rz: number): void {
  for (let z = Math.floor(cz - rz - 1); z <= Math.ceil(cz + rz + 1); z++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const d = Math.hypot((x - cx) / rx, (z - cz) / rz);
      if (d <= 1.0) {
        const idx = z * 1024 + x;
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.LAVA;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] |= CollisionFlag.UNWALKABLE;
      }
    }
  }
}

// === BUILD FUNCTIONS FOR ALL 35 WAVE 10 UNDERGROUND REALMS ===

/** 1. Tutorial Island Underground Cave (x: 824..892, z: 12..56) — Sculpted +5.0m Ochre Earthen Canyon! */
function buildTutorialCave(wb: WorldBuilder): void {
  // Replace boxy wall_cavern enclosure with sculpted +5.0m ochre sandstone canyon & narrow central rock throat!
  carveSculptedCavern(wb, {
    x1: 824,
    z1: 12,
    x2: 892,
    z2: 56,
    plateauH: 5.0,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorOverlay: TileOverlay.NONE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.45,
    chambers: [
      // West Chamber: Mining & Smithing Hall
      { cx: 846, cz: 31, rx: 19, rz: 15, flat: 0.72 },
      // East Chamber: Combat Hall & Rat Cage
      { cx: 874, cz: 35, rx: 16, rz: 16, flat: 0.72 },
    ],
    corridors: [
      // Narrow organic rock throat connecting West & East chambers through iron gate (861, 32)
      { points: [[846, 24], [852, 31], [861, 32], [870, 32], [878, 46]], halfW: 5.2, chanW: 3.4 },
    ],
    pillars: [
      // Sculpted central rock promontories pinching the gate throat N and S!
      { cx: 861, cz: 19, rx: 5.5, rz: 6.5, h: 5.2, flat: 0.4 },
      { cx: 861, cz: 46, rx: 5.5, rz: 7.0, h: 5.2, flat: 0.4 },
    ],
    guaranteedWalkable: [
      [846, 22, 1.4], [846, 24, 2.2], [848, 22, 1.2], [850, 26, 2.5],
      [845, 30, 2.0], [844, 32, 2.0], [840, 36, 2.0],
      [854, 30, 2.0], [855, 32, 2.0], [854, 26, 2.0],
      [849, 36, 3.0], [855, 36, 2.5],
      [861, 32, 2.5],
      [868, 28, 2.5], [871, 40, 5.5], [878, 46, 2.5],
    ],
  });

  // Smooth Tutorial Cavern cliff-to-floor transitions (eliminates razor-sharp 3.2m single-corner knife-edge
  // spikes behind the entry ladder `(846,22)` / barrel `(848,21)` and ensures 100% solid sculpted canyon walls!)
  const tutX1 = 824, tutZ1 = 12, tutX2 = 892, tutZ2 = 56;
  const tutAnchors: readonly [number, number, number][] = [
    [846, 22, 1.6], [846, 24, 2.2], [848, 21, 1.3], [842, 22, 1.4], [850, 22, 1.4], [850, 26, 2.4],
    [840, 23, 1.4], [842, 23, 1.4], [836, 26, 1.6],
    [845, 30, 1.8], [844, 32, 1.8], [840, 36, 1.8],
    [854, 30, 1.8], [855, 32, 1.8], [854, 26, 1.8],
    [849, 36, 2.8], [855, 36, 2.4],
    [861, 32, 2.4],
    [868, 28, 2.4], [871, 40, 5.4], [878, 46, 2.4],
  ];
  const isLockedFloorVert = (vx: number, vz: number): boolean => {
    for (let i = 0; i < tutAnchors.length; i++) {
      const [ax, az, r] = tutAnchors[i];
      if (Math.hypot(vx - (ax + 0.5), vz - (az + 0.5)) <= r) return true;
    }
    return false;
  };
  for (let pass = 0; pass < 4; pass++) {
    const snap = new Float32Array((tutZ2 - tutZ1 + 2) * (tutX2 - tutX1 + 2));
    const sw = tutX2 - tutX1 + 2;
    for (let vz = tutZ1; vz <= tutZ2 + 1; vz++) {
      for (let vx = tutX1; vx <= tutX2 + 1; vx++) {
        snap[(vz - tutZ1) * sw + (vx - tutX1)] = wb.heights[vz * HEIGHT_STRIDE + vx];
      }
    }
    for (let vz = tutZ1 + 2; vz <= tutZ2 - 1; vz++) {
      for (let vx = tutX1 + 2; vx <= tutX2 - 1; vx++) {
        if (isLockedFloorVert(vx, vz)) continue;
        const lx = vx - tutX1;
        const lz = vz - tutZ1;
        const cur = snap[lz * sw + lx];
        const n = snap[(lz - 1) * sw + lx];
        const s = snap[(lz + 1) * sw + lx];
        const w = snap[lz * sw + (lx - 1)];
        const e = snap[lz * sw + (lx + 1)];
        const maxDiff = Math.max(Math.abs(cur - n), Math.abs(cur - s), Math.abs(cur - w), Math.abs(cur - e));
        // Only relax abrupt cliff-base folds & single-vertex spikes (>1.35m jump); keep flat valley floor (0.0m) & solid rim (>=4.8m) crisp!
        if (maxDiff > 1.35 && (cur > 0.01 || Math.max(n, s, w, e) > 1.65)) {
          const avg4 = (n + s + w + e) * 0.25;
          const next = cur * 0.45 + avg4 * 0.55;
          wb.heights[vz * HEIGHT_STRIDE + vx] = cur < 0.01 && next < 0.25 ? 0 : next;
        }
      }
    }
  }
  // Re-bake Tutorial Cavern cliff collision so NO sloped wall tile (avgH >= 1.15 or corner span >= 0.85m)
  // is ever marked walkable or spawns mid-cliff ground pebbles!
  for (let z = tutZ1; z <= tutZ2; z++) {
    const row = z * 1024;
    const isOuterZ = z === tutZ1 || z === tutZ2;
    for (let x = tutX1; x <= tutX2; x++) {
      const idx = row + x;
      const isOuter = isOuterZ || x === tutX1 || x === tutX2;
      const h00 = wb.heights[z * HEIGHT_STRIDE + x];
      const h10 = wb.heights[z * HEIGHT_STRIDE + x + 1];
      const h01 = wb.heights[(z + 1) * HEIGHT_STRIDE + x];
      const h11 = wb.heights[(z + 1) * HEIGHT_STRIDE + x + 1];
      const avgH = (h00 + h10 + h01 + h11) * 0.25;
      const spanH = Math.max(h00, h10, h01, h11) - Math.min(h00, h10, h01, h11);
      if (isOuter || avgH >= 1.15 || spanH >= 0.85) {
        wb.underlays[idx] = TileUnderlay.CANYON_SANDSTONE;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.overlayShapes[idx] = 0;
        wb.collision[idx] =
          (wb.collision[idx] & ~CollisionFlag.WATER) |
          CollisionFlag.UNWALKABLE |
          CollisionFlag.PROJECTILE_BLOCK;
      } else {
        wb.underlays[idx] = TileUnderlay.CANYON_SANDSTONE;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.overlayShapes[idx] = 0;
        wb.collision[idx] &= ~(
          CollisionFlag.WATER |
          CollisionFlag.UNWALKABLE |
          CollisionFlag.PROJECTILE_BLOCK |
          CollisionFlag.OBJECT_SOLID
        );
      }
    }
  }

  // Warm compacted dirt cavern path linking ladders, furnace, central gate & combat pen
  wb.paintWindingRoad([[846, 24], [848, 32], [861, 32], [870, 32], [878, 45]], TileOverlay.DIRT_PATH, 3);
  paintWalkableFloor(wb, 847, 34, 858, 39, TileUnderlay.DIRT_EARTH, TileOverlay.CASTLE_FLAGSTONE);

  // Narrow stone-and-iron gate barrier ONLY across the rock throat (z = 26..38) — exact match to TUTORIAL_ANCHORS (x=861, z=32)!
  wb.addPartitionWall(
    {
      plane: 0,
      axis: 'V',
      fixed: 861,
      from: 25,
      to: 39,
      edge: 'E',
      wallKind: 'wall_stone',
      gaps: [{ at: 32, kind: 'gate_iron' }],
    },
    0,
    'wall_stone'
  );
  const gateWall = wb.walls.find((w) => w.x === 861 && w.z === 32 && w.kind === 'gate_iron');
  if (gateWall && gateWall.kind === 'gate_iron') {
    gateWall.tutorialGateStep = 17;
    gateWall.name = 'Gate';
    gateWall.examine = 'Leads to the Combat Instructor cavern.';
  }

  // Ladder back up to Quest Guide's House
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: "Climbs back up to the Quest Guide's house.",
    x: DUNGEON_PORTALS.tutorialCave.ladderToQuestHouse.x,
    z: DUNGEON_PORTALS.tutorialCave.ladderToQuestHouse.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.tutorialCave.ladderToQuestHouse.x,
      fromZ: DUNGEON_PORTALS.tutorialCave.ladderToQuestHouse.z,
      upDest: DUNGEON_PORTALS.tutorialCave.surfaceQuestHouseExit,
    },
  });

  // Mining Hall: Tin (NW/W cliff) & Copper (center-east) veins + Stone Furnace Nook + 2 Anvils (exact TUTORIAL_ANCHORS!)
  placeOre(wb, 'tin', 845, 30);
  placeOre(wb, 'tin', 844, 32);
  placeOre(wb, 'tin', 840, 36);
  placeOre(wb, 'copper', 854, 30);
  placeOre(wb, 'copper', 855, 32);
  placeOre(wb, 'copper', 854, 26);

  // Compact stone furnace shelter nook backing the tutorial furnace
  wb.addWall(0, 849, 37, 'S', 'wall_stone', 0);
  wb.addWall(0, 850, 37, 'S', 'wall_stone', 0);
  wb.addWall(0, 849, 36, 'W', 'wall_stone', 0);
  wb.addWall(0, 849, 37, 'W', 'wall_stone', 0);
  wb.addProp({
    modelId: 'furnace',
    category: 'furnace',
    name: 'Furnace',
    examine: 'Smelt copper and tin ore into a bronze bar.',
    x: 849,
    z: 36,
    width: 2,
    depth: 2,
    solid: true,
    blocksProjectiles: true,
    actions: ['Smelt', 'Examine'],
    tutorialTag: 'tutorial_furnace',
  });
  wb.addProp({
    modelId: 'anvil',
    category: 'anvil',
    name: 'Anvil',
    examine: 'Smith a bronze dagger from a bronze bar.',
    x: 854,
    z: 36,
    solid: true,
    actions: ['Smith', 'Examine'],
    tutorialTag: 'tutorial_anvil',
  });
  wb.addProp({
    modelId: 'anvil',
    category: 'anvil',
    name: 'Anvil',
    examine: 'Heavy dwarven-style tutorial smithing anvil.',
    x: 856,
    z: 36,
    solid: true,
    actions: ['Smith', 'Examine'],
    tutorialTag: 'tutorial_anvil',
  });
  safeDungeonProp(wb, {
    modelId: 'mining_cart_rails',
    category: 'scenery',
    name: 'Mining cart',
    examine: 'Iron cart on timber mine rails.',
    x: 836,
    z: 26,
    width: 2,
    depth: 1,
    solid: true,
  });

  // Combat Hall: Iron-barred Giant Rat pen (gate at x=870, z=36 matching TUTORIAL_ANCHORS; WALL_* low bars allow Ranged/Magic!)
  wb.addFencePen(866, 36, 876, 44, {
    kind: 'wall_iron_bars',
    gate: { x: 870, z: 36, edge: 'N', kind: 'gate_iron' },
  });
  safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'Training weapon rack', examine: 'Bronze swords, shields and shortbows.', x: 864, z: 25, solid: true });
  safeDungeonProp(wb, { modelId: 'combat_dummy', category: 'scenery', name: 'Combat dummy', examine: 'Battered straw combat practice dummy.', x: 872, z: 25, solid: true });
  safeDungeonProp(wb, { modelId: 'armor_stand', category: 'scenery', name: 'Training armour stand', examine: 'Bronze helm and wooden shield.', x: 874, z: 25, solid: true });

  // Ladder up to Tutorial Island Bank
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: 'Climbs up to the Tutorial Island Bank!',
    x: DUNGEON_PORTALS.tutorialCave.ladderToBank.x,
    z: DUNGEON_PORTALS.tutorialCave.ladderToBank.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    tutorialTag: 'tutorial_ladder_up',
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.tutorialCave.ladderToBank.x,
      fromZ: DUNGEON_PORTALS.tutorialCave.ladderToBank.z,
      upDest: DUNGEON_PORTALS.tutorialCave.surfaceBankExit,
      tutorialMinStep: 20,
    },
  });

  // 6 Towering Wave 10 Floor-to-Ceiling Stalagmite Columns + Warm Grounded Braziers & Mining Clutter!
  for (const [cx, cz] of [[834, 24], [835, 36], [857, 23], [858, 39], [883, 28], [883, 41]]) {
    addCaveColumn(wb, cx, cz, 'Tutorial cavern limestone column');
  }
  for (const [tx, tz] of [[842, 22], [850, 22], [858, 29], [864, 29], [876, 29], [875, 45], [844, 39]]) addTorch(wb, tx, tz);
  for (const [sx, sz] of [[833, 30], [846, 41], [856, 41], [866, 22], [884, 35]]) addStalagmite(wb, sx, sz);
  for (const [cx, cz] of [[840, 23], [842, 23], [858, 38], [864, 44]]) {
    safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Miner supply crate', examine: 'Pickaxes, torches and wedges.', x: cx, z: cz, solid: true });
  }
  for (const [bx, bz] of [[848, 21], [857, 26], [864, 34], [880, 38]]) {
    safeDungeonProp(wb, { modelId: 'barrel', category: 'scenery', name: 'Water cask', examine: 'For quenching forged bronze.', x: bx, z: bz, solid: true });
  }
  for (const [bx, bz] of [[868, 42], [874, 38], [868, 45]]) addBonePile(wb, bx, bz);
}

/** 2. Lumbridge Castle Cellar (x: 932..998, z: 12..56) — Compact 1:1 Recessed 18x16 Masonry Basement + Eastern Breach to Swamp Caves! */
function buildLumbridgeCellar(wb: WorldBuilder): void {
  buildRecessedMasonryDungeon(wb, {
    x1: 932,
    z1: 12,
    x2: 998,
    z2: 56,
    plateauH: 3.2,
    plateauUnderlay: TileUnderlay.VOLCANO_ROCK,
    defaultUnderlay: TileUnderlay.DUNGEON_STONE,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_stone',
    rooms: [
      // Main cozy 19x17 stone castle cellar (935..953, 18..34)
      { x1: 935, z1: 18, x2: 953, z2: 34 },
      // Stepped north checkered Culinaromancer's Chest alcove (935..941, 15..18)
      { x1: 935, z1: 15, x2: 941, z2: 18, overlay: TileOverlay.CHECKER_MARBLE },
      // Eastern crumbling breach tunnel leading straight to Lumbridge Swamp Caves (954..962, 24..27)
      { x1: 954, z1: 24, x2: 962, z2: 27, underlay: TileUnderlay.SWAMP_MUD, overlay: TileOverlay.CAVE_FLOOR, wallKind: 'wall_cavern' },
    ],
  });

  // Stepped north Culinaromancer's Chest alcove framing + SE wooden ladder closet partition
  wb.addWall(0, 940, 21, 'E', 'wall_tudor', 0);
  wb.addWall(0, 940, 22, 'E', 'wall_tudor', 0);
  wb.addWall(0, 944, 21, 'W', 'wall_tudor', 0);
  wb.addWall(0, 944, 22, 'W', 'wall_tudor', 0);
  wb.addWall(0, 942, 21, 'N', 'wall_tudor', 0);
  wb.addWall(0, 941, 21, 'N', 'wall_tudor', 0);
  wb.addWall(0, 943, 21, 'N', 'wall_tudor', 0);

  // Ladder back up into Lumbridge Castle Kitchen (exact invariant DUNGEON_PORTALS.lumbridgeCellar!)
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: 'Climbs back up into the Lumbridge Castle Kitchen.',
    x: DUNGEON_PORTALS.lumbridgeCellar.ladderUp.x,
    z: DUNGEON_PORTALS.lumbridgeCellar.ladderUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.lumbridgeCellar.ladderUp.x,
      fromZ: DUNGEON_PORTALS.lumbridgeCellar.ladderUp.z,
      upDest: DUNGEON_PORTALS.lumbridgeCellar.surfaceKitchenExit,
    },
  });

  // Iconic Culinaromancer's Chest on checkered stone alcove floor
  wb.addProp({
    modelId: 'bank_chest',
    category: 'bank_chest',
    name: "Culinaromancer's Chest",
    examine: 'A magical cellar chest stocked with provisions and bank access.',
    x: 936,
    z: 18,
    solid: true,
    actions: ['Bank', 'Examine'],
    questTag: 'culinaromancer_chest',
  });

  // Eastern Wall Breach Cave Portal -> Lumbridge Swamp Caves (`#16` NEW Wave 10 Realm — centered 2x2 pickable rift!)
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Swamp Cave Hole',
    examine: 'A crumbling breach in the eastern cellar wall leading down into Lumbridge Swamp Caves!',
    x: 959,
    z: 25,
    width: 2,
    depth: 2,
    solid: false,
    actions: ['Enter', 'Squeeze-through', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: 959,
      fromZ: 25,
      portalDest: DUNGEON_PORTALS.lumbridgeSwampCaves.cellarBreachEntry,
    },
  });

  // Cozy Stocked Larder Tables, Shelves, Wine Casks, Barrels, Crates & Grain Sacks inside compact cellar!
  for (const [tx, tz] of [[946, 21], [946, 29]]) {
    safeDungeonProp(wb, { modelId: 'dining_table_feast', category: 'scenery', name: 'Cellar table', examine: 'Long oak cellar larder table.', x: tx, z: tz, width: 2, depth: 1, solid: true });
  }
  for (const [sx, sz] of [[936, 24], [936, 28], [952, 20], [952, 31]]) {
    safeDungeonProp(wb, { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Larder shelves', examine: 'Jars, pickles, flour and cellar wines.', x: sx, z: sz, solid: true });
  }
  for (const [bx, bz] of [[936, 32], [938, 33], [950, 19], [952, 33]]) {
    safeDungeonProp(wb, { modelId: 'barrel', category: 'scenery', name: 'Cellar barrel', examine: 'Aged Lumbridge ale and cider.', x: bx, z: bz, solid: true });
  }
  for (const [cx, cz] of [[940, 33], [942, 33], [950, 33]]) {
    safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Storage crate', examine: 'Sturdy kitchen supply crate.', x: cx, z: cz, solid: true });
  }
  for (const [fx, fz] of [[944, 19], [948, 19], [936, 21]]) {
    safeDungeonProp(wb, { modelId: 'flour_sacks', category: 'scenery', name: 'Grain sacks', examine: 'Sacks of Mill Lane flour.', x: fx, z: fz, solid: true });
  }
  safeDungeonProp(wb, { modelId: 'beer_keg', category: 'scenery', name: 'Aged wine cask', examine: 'Fine Lumbridge castle vintage.', x: 936, z: 30, solid: true });
  safeDungeonProp(wb, { modelId: 'rug_woven_oval', category: 'scenery', name: 'Cellar runner rug', examine: 'Keeps the cold stone underfoot.', x: 942, z: 26, solid: false });
  for (const [cx, cz] of [[939, 16], [944, 24], [951, 24], [944, 32]]) addCandelabra(wb, cx, cz, 'Cellar candelabra');
  addTorch(wb, 956, 24);
  addDungeonRubble(wb, 955, 27);
  safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Swamp cave mushroom', examine: 'Glows faintly in the damp breach tunnel.', x: 958, z: 27, solid: false });

  // Authentic Ground Spawns kept cleanly inside the compact cellar!
  wb.addGroundSpawn('cabbage', 947, 23, 0, 1, 60);
  wb.addGroundSpawn('jug_of_wine', 949, 23, 0, 1, 80);
  wb.addGroundSpawn('knife', 947, 31, 0, 1, 60);
  wb.addGroundSpawn('bucket', 949, 31, 0, 1, 60);
  wb.addGroundSpawn('leather_boots', 940, 29, 0, 1, 90);
}

/**
 * 3. Stronghold of Security — ALL 4 DISTINCT BIOME-SCULPTED FLOORS!
 *   - Floor 1: Vault of War (`824..912, 74..148`) — Charcoal ribbed ridges (+3.2m), crimson ruby gates, checkered Gift of Peace!
 *   - Floor 2: Catacomb of Famine (`928..1016, 74..148`) — Puffy sandy-bone ridges (+3.2m), mustard floor, Grain of Plenty!
 *   - Floor 3: Pit of Pestilence (`824..912, 166..240`) — Toxic emerald mossy hills (+3.5m), glowing spores, mint-cyan Box of Health pool!
 *   - Floor 4: Sepulchre of Death (`928..1016, 166..240`) — Crimson-rimmed obsidian skull ridges (+3.5m), Cradle of Life!
 *   (Preserves 100% of DUNGEON_PORTALS.strongholdF1..F4 + prod account `italo (0, 832, 84)`!)
 */
function buildStrongholdFloor(
  wb: WorldBuilder,
  opts: {
    floorNum: 1 | 2 | 3 | 4;
    x1: number;
    z1: number;
    x2: number;
    z2: number;
    rimUnderlay: TileUnderlayId;
    floorUnderlay: TileUnderlayId;
    floorOverlay: TileOverlayId;
    sanctumOverlay: TileOverlayId;
    wallKind: WallEdgeKind;
    ridgeH: number;
    entryLadder: PortalAnchor;
    upDest: PortalAnchor;
    surfaceExit: PortalAnchor;
    downLadder?: PortalAnchor;
    downDest?: PortalAnchor;
    chestPos: PortalAnchor;
    chestName: string;
    chestExamine: string;
    chestTag: string;
    gateName: string;
    gateTag: string;
    npcAnchors: readonly (readonly [number, number])[];
  }
): void {
  const { x1, z1, x2, z2, rimUnderlay, floorUnderlay, floorOverlay, sanctumOverlay, wallKind, ridgeH } = opts;

  // Compute organic winding chambers & serpentine corridors connecting NW Entry -> 6 Combat Pockets -> SE Reward Sanctum
  const guaranteed: [number, number, number][] = [
    [opts.entryLadder.x, opts.entryLadder.z, 3.0],
    [opts.entryLadder.x, opts.entryLadder.z + 2, 3.5], // Entry & italo (832, 84) on F1!
    [opts.entryLadder.x + 4, opts.entryLadder.z + 2, 2.5], // Barbarian Village shortcut portal
    [opts.chestPos.x, opts.chestPos.z, 4.5],
    [opts.chestPos.x + 4, opts.chestPos.z, 3.0], // Inter-floor return landing
  ];
  if (opts.downLadder) guaranteed.push([opts.downLadder.x, opts.downLadder.z, 3.0]);
  for (const [nx, nz] of opts.npcAnchors) guaranteed.push([nx, nz, 2.6]);

  // 4 organic pinch-point airlock gate positions linking NW -> N-Mid -> Center -> S-Mid -> SE Sanctum
  const g1x = x1 + 29, g1z = z1 + 14;
  const g2x = x1 + 44, g2z = z1 + 27;
  const g3x = x1 + 59, g3z = z1 + 38;
  const g4x = x1 + 72, g4z = z1 + 53;
  guaranteed.push([g1x, g1z, 3.0], [g2x, g2z, 3.0], [g3x, g3z, 3.0], [g4x, g4z, 3.0]);

  carveSculptedCavern(wb, {
    x1,
    z1,
    x2,
    z2,
    plateauH: ridgeH,
    rimUnderlay,
    floorUnderlay,
    floorOverlay,
    cliffThreshold: 1.35,
    rimNoiseAmp: opts.floorNum === 3 ? 0.55 : 0.38,
    chambers: [
      // NW Entry Vestibule
      { cx: x1 + 14, cz: z1 + 14, rx: 12, rz: 10, flat: 0.72 },
      // N-Mid & NE Combat Pockets
      { cx: x1 + 45, cz: z1 + 14, rx: 13, rz: 10, flat: 0.68 },
      { cx: x1 + 72, cz: z1 + 15, rx: 11, rz: 10, flat: 0.68 },
      // West-Mid, Center, East-Mid Combat Pockets
      { cx: x1 + 17, cz: z1 + 37, rx: 12, rz: 10, flat: 0.68 },
      { cx: x1 + 48, cz: z1 + 37, rx: 12, rz: 10, flat: 0.68 },
      { cx: x1 + 74, cz: z1 + 39, rx: 11, rz: 10, flat: 0.68 },
      // SW & S-Mid Combat Pockets
      { cx: x1 + 16, cz: z1 + 59, rx: 12, rz: 10, flat: 0.68 },
      { cx: x1 + 47, cz: z1 + 60, rx: 13, rz: 10, flat: 0.68 },
      // SE Central-Sanctum Reward Vault (holds Gift of Peace / Grain of Plenty / Box of Health / Cradle of Life!)
      { cx: x1 + 74, cz: z1 + 62, rx: 12, rz: 10, flat: 0.78 },
    ],
    corridors: [
      // Serpentine main progression loop & side shortcuts weaving around sculpted biome ridges!
      { points: [[x1 + 10, z1 + 10], [g1x, g1z], [x1 + 45, z1 + 14], [x1 + 72, z1 + 16]], halfW: 5.5, chanW: 3.4 },
      { points: [[x1 + 14, z1 + 16], [x1 + 17, z1 + 37], [x1 + 16, z1 + 59], [x1 + 47, z1 + 60]], halfW: 5.2, chanW: 3.2 },
      { points: [[x1 + 45, z1 + 16], [g2x, g2z], [x1 + 48, z1 + 38], [g3x, g3z], [x1 + 74, z1 + 39]], halfW: 5.2, chanW: 3.2 },
      { points: [[x1 + 18, z1 + 37], [x1 + 48, z1 + 37]], halfW: 4.8, chanW: 3.0 },
      { points: [[x1 + 72, z1 + 18], [x1 + 74, z1 + 39], [g4x, g4z], [x1 + 74, z1 + 62]], halfW: 5.5, chanW: 3.4 },
      { points: [[x1 + 48, z1 + 40], [x1 + 48, z1 + 60], [x1 + 70, z1 + 63]], halfW: 5.2, chanW: 3.2 },
    ],
    pillars: [
      // Organic sculpted labyrinth ridge islands dividing the 9 pockets (offset per floor for unique silhouettes!)
      { cx: x1 + 30, cz: z1 + 26 + (opts.floorNum % 2) * 2, rx: 6.5, rz: 5.5, h: ridgeH + 0.3, flat: 0.45 },
      { cx: x1 + 60, cz: z1 + 25 - (opts.floorNum % 2) * 2, rx: 6.5, rz: 5.5, h: ridgeH + 0.3, flat: 0.45 },
      { cx: x1 + 31, cz: z1 + 49, rx: 6.5, rz: 5.5, h: ridgeH + 0.3, flat: 0.45 },
      { cx: x1 + 60, cz: z1 + 50, rx: 6.0, rz: 5.0, h: ridgeH + 0.3, flat: 0.45 },
    ],
    guaranteedWalkable: guaranteed,
  });

  // Biome-specific floor styling & radiant reward sanctum!
  if (opts.floorNum === 1) {
    // F1 Vault of War: dark stone flagstone paths, crimson carpet runners & checkered Gift of Peace light-cone sanctum!
    paintWalkableFloor(wb, x1 + 6, z1 + 8, x1 + 22, z1 + 18, TileUnderlay.DUNGEON_STONE, TileOverlay.CASTLE_FLAGSTONE);
    paintWalkableFloor(wb, x1 + 10, z1 + 13, x1 + 34, z1 + 15, TileUnderlay.DUNGEON_STONE, TileOverlay.RED_CARPET);
    paintWalkableFloor(wb, opts.chestPos.x - 7, opts.chestPos.z - 6, opts.chestPos.x + 8, opts.chestPos.z + 6, TileUnderlay.DUNGEON_STONE, sanctumOverlay);
  } else if (opts.floorNum === 2) {
    // F2 Catacomb of Famine: dusty ochre-sandstone rib corridors & warm olive-gold Grain of Plenty sanctum!
    paintWalkableFloor(wb, opts.chestPos.x - 7, opts.chestPos.z - 6, opts.chestPos.x + 8, opts.chestPos.z + 6, TileUnderlay.CANYON_SANDSTONE, sanctumOverlay);
  } else if (opts.floorNum === 3) {
    // F3 Pit of Pestilence: toxic emerald pools + bright mint-cyan Box of Health pool sanctum!
    wb.setWaterBasinHeight(x1, z1, x2, z2, -0.25);
    wb.setWaterEllipse(x1 + 22, z1 + 44, 3.0, 2.2, TileOverlay.SWAMP_WATER);
    wb.setWaterEllipse(x1 + 54, z1 + 19, 3.0, 2.2, TileOverlay.SWAMP_WATER);
    paintWalkableFloor(wb, opts.chestPos.x - 7, opts.chestPos.z - 6, opts.chestPos.x + 8, opts.chestPos.z + 6, TileUnderlay.ICE_GROUND, sanctumOverlay);
  } else {
    // F4 Sepulchre of Death: dramatic crimson blood-floor trails across all pockets + magma-rimmed obsidian islands + eerie Cradle of Life!
    paintWalkableFloor(wb, x1 + 10, z1 + 12, x1 + 78, z1 + 16, TileUnderlay.VOLCANO_ROCK, TileOverlay.RED_CARPET);
    paintWalkableFloor(wb, x1 + 14, z1 + 35, x1 + 76, z1 + 39, TileUnderlay.VOLCANO_ROCK, TileOverlay.RED_CARPET);
    paintWalkableFloor(wb, x1 + 14, z1 + 58, x1 + 72, z1 + 62, TileUnderlay.VOLCANO_ROCK, TileOverlay.RED_CARPET);
    paintWalkableFloor(wb, x1 + 45, z1 + 14, x1 + 50, z1 + 61, TileUnderlay.VOLCANO_ROCK, TileOverlay.RED_CARPET);
    setRecessedLavaPool(wb, x1 + 30, z1 + 26, 2.6, 2.4, -0.55);
    setRecessedLavaPool(wb, x1 + 60, z1 + 25, 2.6, 2.4, -0.55);
    setRecessedLavaPool(wb, x1 + 31, z1 + 49, 2.6, 2.4, -0.55);
    setRecessedLavaPool(wb, x1 + 60, z1 + 50, 2.4, 2.2, -0.55);
    paintWalkableFloor(wb, opts.chestPos.x - 7, opts.chestPos.z - 6, opts.chestPos.x + 8, opts.chestPos.z + 6, TileUnderlay.VOLCANO_ROCK, sanctumOverlay);
  }

  // 4 Authentic Stronghold Double Security Doors (`stronghold_gate_1..4`) framing the organic pinch points!
  const airlocks: { gx: number; gz: number; rot: TileRotation }[] = [
    { gx: g1x, gz: g1z, rot: 1 },
    { gx: g2x, gz: g2z, rot: 0 },
    { gx: g3x, gz: g3z, rot: 1 },
    { gx: g4x, gz: g4z, rot: 0 },
  ];
  for (const al of airlocks) {
    wb.addProp({
      modelId: 'stronghold_gate',
      category: 'stronghold_gate',
      name: opts.gateName,
      examine: 'An ancient talking security door — answer its account-safety question to pass!',
      x: al.gx,
      z: al.gz,
      rotation: al.rot,
      width: 1,
      depth: 1,
      solid: false,
      actions: ['Open', 'Examine'],
      questTag: opts.gateTag,
    });
    addTorch(wb, al.gx - 1, al.gz - 1);
    addTorch(wb, al.gx + 1, al.gz + 1);
  }

  // Entry Ladder UP backed cleanly by stone edge
  backLadderWithWall(wb, opts.entryLadder.x, opts.entryLadder.z, 'N', wallKind);
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: opts.floorNum === 1 ? 'Climbs back up to Barbarian Village.' : `Climbs up to Stronghold Floor ${opts.floorNum - 1}.`,
    x: opts.entryLadder.x,
    z: opts.entryLadder.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: opts.entryLadder.x,
      fromZ: opts.entryLadder.z,
      upDest: opts.upDest,
    },
  });

  // Glowing Teleport Portal back to Barbarian Village right beside entry
  wb.addProp({
    modelId: 'runecraft_obelisk',
    category: 'portal',
    name: 'Stronghold Portal',
    examine: 'A shimmering portal linking directly back to Barbarian Village.',
    x: opts.entryLadder.x + 4,
    z: opts.entryLadder.z + 2,
    solid: false,
    actions: ['Enter', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: opts.entryLadder.x + 4,
      fromZ: opts.entryLadder.z + 2,
      portalDest: opts.surfaceExit,
    },
  });

  // Floor Reward Chest (`stronghold_chest_1..4`) framed by 4 sanctum pillars & braziers!
  wb.addProp({
    modelId: 'stronghold_chest',
    category: 'stronghold_chest',
    name: opts.chestName,
    examine: opts.chestExamine,
    x: opts.chestPos.x,
    z: opts.chestPos.z,
    solid: true,
    actions: ['Open', 'Search', 'Examine'],
    questTag: opts.chestTag,
  });
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
    if (opts.floorNum === 2 || opts.floorNum === 3) addCaveColumn(wb, opts.chestPos.x + dx, opts.chestPos.z + dz, 'Sanctum ridge column');
    else addPillar(wb, opts.chestPos.x + dx, opts.chestPos.z + dz, 'Sanctum reward pillar');
  }
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    if (opts.floorNum === 4) addCandelabra(wb, opts.chestPos.x + dx, opts.chestPos.z + dz, 'Sepulchre candelabra');
    else addTorch(wb, opts.chestPos.x + dx, opts.chestPos.z + dz);
  }

  // Optional Descent Ladder to Next Floor
  if (opts.downLadder && opts.downDest) {
    backLadderWithWall(wb, opts.downLadder.x, opts.downLadder.z, 'E', wallKind);
    wb.addProp({
      modelId: 'ladder',
      category: 'ladder',
      name: 'Bony ladder',
      examine: `Descends deeper into Stronghold Floor ${opts.floorNum + 1}.`,
      x: opts.downLadder.x,
      z: opts.downLadder.z,
      solid: true,
      actions: ['Climb-down', 'Examine'],
      transition: {
        kind: 'ladder_down',
        fromPlane: 0,
        fromX: opts.downLadder.x,
        fromZ: opts.downLadder.z,
        downDest: opts.downDest,
      },
    });
  }

  // Hero Entry Vestibule & Biome-Unique Focal Dressing across all 9 sculpted chambers!
  addTorch(wb, opts.entryLadder.x - 2, opts.entryLadder.z + 1);
  addTorch(wb, opts.entryLadder.x + 2, opts.entryLadder.z + 1);
  safeDungeonProp(wb, { modelId: 'signpost', category: 'scenery', name: 'Stronghold Plaque', examine: `Welcome to Floor ${opts.floorNum} — answer the Security Doors to claim your reward!`, x: opts.entryLadder.x + 2, z: opts.entryLadder.z + 4, solid: true });

  const pocketCenters: [number, number][] = [
    [x1 + 14, z1 + 14], [x1 + 45, z1 + 14], [x1 + 72, z1 + 15],
    [x1 + 17, z1 + 37], [x1 + 48, z1 + 37], [x1 + 74, z1 + 39],
    [x1 + 16, z1 + 59], [x1 + 47, z1 + 60],
  ];
  for (let i = 0; i < pocketCenters.length; i++) {
    const [pcx, pcz] = pocketCenters[i];
    if (opts.floorNum === 1) {
      addTorch(wb, pcx - 4, pcz - 3);
      addTorch(wb, pcx + 4, pcz + 3);
      if (i % 2 === 0) addBarricade(wb, pcx + 5, pcz - 4, 1);
      safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'Vault weapon rack', examine: 'Weathered battleaxes and shields.', x: pcx - 5, z: pcz + 4, solid: true });
      addBonePile(wb, pcx + 2, pcz + 4);
      addDungeonRubble(wb, pcx - 5, pcz - 4);
    } else if (opts.floorNum === 2) {
      addCaveColumn(wb, pcx - 5, pcz - 4, 'Sandy catacomb rib column');
      addTorch(wb, pcx + 4, pcz - 3);
      safeDungeonProp(wb, { modelId: 'flour_sacks', category: 'scenery', name: 'Withered grain sacks', examine: 'Empty sacks in the Catacomb of Famine.', x: pcx + 5, z: pcz + 3, solid: true });
      safeDungeonProp(wb, { modelId: 'coffin', category: 'scenery', name: 'Dry sarcophagus', examine: 'Dusty sandstone tomb.', x: pcx - 5, z: pcz + 4, width: 2, depth: 1, solid: true });
      addBonePile(wb, pcx, pcz + 4);
      addBonePile(wb, pcx - 3, pcz - 3);
    } else if (opts.floorNum === 3) {
      addCaveColumn(wb, pcx + 5, pcz - 4, 'Moss-draped pestilence column');
      addTorch(wb, pcx - 4, pcz + 3);
      safeDungeonProp(wb, { modelId: 'cauldron_witch', category: 'scenery', name: 'Pestilence spore vat', examine: 'Bubbles with toxic emerald ooze.', x: pcx - 5, z: pcz - 4, solid: true });
      safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Glowing spore toadstool', examine: 'Pulses with amber-green spores.', x: pcx + 4, z: pcz + 4, solid: false });
      safeDungeonProp(wb, { modelId: 'jungle_fern_giant', category: 'scenery', name: 'Blight cave fern', examine: 'Damp glowing subterranean fern.', x: pcx - 3, z: pcz + 4, solid: false });
      addBonePile(wb, pcx + 3, pcz - 3);
    } else {
      addCandelabra(wb, pcx - 4, pcz - 3, 'Sepulchre iron candelabra');
      addCandelabra(wb, pcx + 4, pcz + 3, 'Sepulchre iron candelabra');
      addTzhaarVein(wb, pcx + 5, pcz - 4, (i % 4) as TileRotation);
      safeDungeonProp(wb, { modelId: 'coffin_open', category: 'scenery', name: 'Opened crypt coffin', examine: 'Something dark climbed out...', x: pcx - 5, z: pcz + 4, width: 2, depth: 1, solid: true });
      safeDungeonProp(wb, { modelId: 'gravestone_angel', category: 'scenery', name: 'Weeping crypt angel', examine: 'Watches over the Sepulchre of Death.', x: pcx + 5, z: pcz + 4, solid: true });
      addBonePile(wb, pcx, pcz + 4);
      addBonePile(wb, pcx - 2, pcz - 4);
    }
  }
}

function buildStrongholdOfSecurity(wb: WorldBuilder): void {
  buildStrongholdFloor(wb, {
    floorNum: 1,
    x1: 824, z1: 74, x2: 912, z2: 148,
    rimUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorUnderlay: TileUnderlay.DUNGEON_STONE,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    sanctumOverlay: TileOverlay.CHECKER_MARBLE,
    wallKind: 'wall_stone',
    ridgeH: 3.2,
    entryLadder: DUNGEON_PORTALS.strongholdF1.ladderUp,
    upDest: DUNGEON_PORTALS.strongholdF1.surfaceBarbarianExit,
    surfaceExit: DUNGEON_PORTALS.strongholdF1.surfaceBarbarianExit,
    downLadder: DUNGEON_PORTALS.strongholdF1.ladderDownToF2,
    downDest: DUNGEON_PORTALS.strongholdF2.entry,
    chestPos: DUNGEON_PORTALS.strongholdF1.rewardChest,
    chestName: 'Gift of Peace',
    chestExamine: 'Stronghold Floor 1 reward chest (2,000 gp + Flap emote!).',
    chestTag: 'stronghold_chest_1',
    gateName: 'Gate of War',
    gateTag: 'stronghold_gate_1',
    npcAnchors: [[838, 108], [848, 114], [866, 86], [876, 110], [892, 88], [896, 114], [838, 132], [864, 134], [876, 136], [836, 94], [846, 86]],
  });

  buildStrongholdFloor(wb, {
    floorNum: 2,
    x1: 928, z1: 74, x2: 1016, z2: 148,
    rimUnderlay: TileUnderlay.SAND_DESERT,
    floorUnderlay: TileUnderlay.DIRT_EARTH,
    floorOverlay: TileOverlay.DIRT_PATH,
    sanctumOverlay: TileOverlay.SANDSTONE_TILE,
    wallKind: 'wall_sandstone',
    ridgeH: 3.2,
    entryLadder: DUNGEON_PORTALS.strongholdF2.ladderUpToF1,
    upDest: { plane: 0, x: 900, z: 138 },
    surfaceExit: DUNGEON_PORTALS.strongholdF1.surfaceBarbarianExit,
    downLadder: DUNGEON_PORTALS.strongholdF2.ladderDownToF3,
    downDest: DUNGEON_PORTALS.strongholdF3.entry,
    chestPos: DUNGEON_PORTALS.strongholdF2.rewardChest,
    chestName: 'Grain of Plenty',
    chestExamine: 'Stronghold Floor 2 reward chest (3,000 gp + Slap Head emote!).',
    chestTag: 'stronghold_chest_2',
    gateName: 'Rickety Door',
    gateTag: 'stronghold_gate_2',
    npcAnchors: [[942, 108], [952, 114], [972, 86], [980, 112], [998, 90], [1002, 114], [942, 132], [968, 134], [982, 132], [946, 92], [966, 92]],
  });

  buildStrongholdFloor(wb, {
    floorNum: 3,
    x1: 824, z1: 166, x2: 912, z2: 240,
    rimUnderlay: TileUnderlay.SWAMP_MOSS,
    floorUnderlay: TileUnderlay.DARK_GRASS,
    floorOverlay: TileOverlay.NONE,
    sanctumOverlay: TileOverlay.CRYSTAL_FLOOR,
    wallKind: 'wall_cavern',
    ridgeH: 3.5,
    entryLadder: DUNGEON_PORTALS.strongholdF3.ladderUpToF2,
    upDest: { plane: 0, x: 1004, z: 138 },
    surfaceExit: DUNGEON_PORTALS.strongholdF1.surfaceBarbarianExit,
    downLadder: DUNGEON_PORTALS.strongholdF3.ladderDownToF4,
    downDest: DUNGEON_PORTALS.strongholdF4.entry,
    chestPos: DUNGEON_PORTALS.strongholdF3.rewardChest,
    chestName: 'Box of Health',
    chestExamine: 'Stronghold Floor 3 reward chest (5,000 gp + Idea emote!).',
    chestTag: 'stronghold_chest_3',
    gateName: 'Oozing Barrier',
    gateTag: 'stronghold_gate_3',
    npcAnchors: [[838, 200], [848, 206], [868, 180], [878, 204], [896, 182], [900, 206], [838, 224], [866, 226], [878, 224], [844, 182], [870, 196]],
  });

  buildStrongholdFloor(wb, {
    floorNum: 4,
    x1: 928, z1: 166, x2: 1016, z2: 240,
    rimUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorUnderlay: TileUnderlay.WILDERNESS_ASH,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    sanctumOverlay: TileOverlay.ALTAR_TILE,
    wallKind: 'wall_gothic',
    ridgeH: 3.5,
    entryLadder: DUNGEON_PORTALS.strongholdF4.ladderUpToF3,
    upDest: { plane: 0, x: 900, z: 230 },
    surfaceExit: DUNGEON_PORTALS.strongholdF1.surfaceBarbarianExit,
    chestPos: DUNGEON_PORTALS.strongholdF4.cradleOfLife,
    chestName: 'Cradle of Life',
    chestExamine: 'Stronghold Floor 4 reward — claim Fancy Boots or Fighting Boots + Stomp emote!',
    chestTag: 'stronghold_chest_4',
    gateName: 'Portal of Death',
    gateTag: 'stronghold_gate_4',
    npcAnchors: [[944, 200], [954, 206], [974, 180], [982, 204], [1000, 186], [1002, 206], [942, 224], [968, 226], [982, 224], [946, 184], [966, 194], [994, 196]],
  });
}

/** 4. Edgeville Dungeon + Obor's Key-Gated Lair (x: 824..914, z: 258..348) — Hybrid North Recessed Stone Corridors + South +5.0m Ochre Hill Giant Cavern! */
function buildEdgevilleDungeon(wb: WorldBuilder): void {
  // First carve South Sculpted +5.0m Ochre Hill Giant & Obor Cavern across full rect, then carve North Recessed Stone Vaults!
  carveSculptedCavern(wb, {
    x1: 824,
    z1: 258,
    x2: 914,
    z2: 348,
    plateauH: 5.0,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.DIRT_EARTH,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.48,
    chambers: [
      // South-West Hill Giants Cavern + Brass Key Ladder pocket
      { cx: 856, cz: 322, rx: 28, rz: 19, flat: 0.72 },
      // South-East Obor's Key-Gated Recessed Cavern Arena
      { cx: 899, cz: 326, rx: 12, rz: 16, flat: 0.72 },
    ],
    corridors: [
      // Connecting neck from North Stone Wing -> South Hill Giants -> Brass Key Ladder -> Obor Gate
      { points: [[846, 296], [846, 318], [842, 336]], halfW: 5.0, chanW: 3.2 },
      { points: [[832, 314], [846, 320], [872, 324], [890, 326], [902, 328]], halfW: 5.5, chanW: 3.5 },
    ],
    pillars: [
      // Natural ochre rock divider separating Hill Giants from Obor's Lair (except gate at z=326)
      { cx: 885, cz: 310, rx: 4.5, rz: 8.5, h: 5.2, flat: 0.5 },
      { cx: 885, cz: 342, rx: 4.5, rz: 8.5, h: 5.2, flat: 0.5 },
    ],
    guaranteedWalkable: [
      [842, 336, 3.0], [842, 334, 2.5], // Brass Key Ladder + surface drop tile
      [832, 314, 2.5], [842, 322, 2.5], [852, 312, 2.5], [862, 322, 2.5],
      [874, 324, 2.5], [856, 336, 2.5], [868, 338, 2.5],
      [885, 326, 2.5], [892, 326, 3.0], [902, 328, 3.5], // Obor Gate + Arena
    ],
  });

  // North Wing (z: 258..300): Recessed +3.5m Ochre Earth Plateau with Crisp Narrow Stone Masonry Corridors!
  buildRecessedMasonryDungeon(wb, {
    x1: 824,
    z1: 258,
    x2: 914,
    z2: 300,
    plateauH: 3.5,
    plateauUnderlay: TileUnderlay.CANYON_SANDSTONE,
    defaultUnderlay: TileUnderlay.DUNGEON_STONE,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_stone',
    rooms: [
      // NW Entry, Vannaka Slayer Outpost & Northern Skeleton Vault Hall (includes 858,274!)
      { x1: 833, z1: 266, x2: 862, z2: 277 },
      // Skeleton & Zombie Catacomb Loop
      { x1: 830, z1: 278, x2: 862, z2: 298 },
      // South exit corridor throat dropping straight into Hill Giants Cavern (x: 844..849, z: 297..300)
      { x1: 844, z1: 296, x2: 849, z2: 299 },
      // East bridge corridor through Wilderness Gate (x=866, z=276) -> Chaos Druids & Varrock Sewers Tunnel!
      { x1: 863, z1: 274, x2: 873, z2: 278 },
      // NE Wilderness Wing (Chaos Druids & Hobgoblins around water trench)
      { x1: 871, z1: 264, x2: 912, z2: 298, underlay: TileUnderlay.DUNGEON_STONE, overlay: TileOverlay.CAVE_FLOOR },
    ],
  });
  // Clear south wall on the Hill Giant throat (x=845..848, z=299) so North Stone Wing opens seamlessly into South Cavern!
  for (let i = wb.walls.length - 1; i >= 0; i--) {
    const w = wb.walls[i];
    if (w.plane === 0 && w.z === 299 && w.x >= 845 && w.x <= 848 && w.edge === 'S') {
      wb.walls.splice(i, 1);
    }
  }
  for (let x = 845; x <= 848; x++) {
    wb.collision[299 * 1024 + x] &= ~(CollisionFlag.WALL_SOUTH | CollisionFlag.WALL_SOUTH_PROJ);
    wb.collision[300 * 1024 + x] &= ~(CollisionFlag.WALL_NORTH | CollisionFlag.WALL_NORTH_PROJ | CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK);
    wb.sculptPlateau(x, 299, x, 301, 0.0, { apron: 1, mode: 'set' });
  }

  // Wilderness Gate (x=866, z=276) & Obor's Heavy Iron Boss Gate (x=885, z=326)
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 866, from: 274, to: 278, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 276, kind: 'gate_iron' }] },
    0,
    'wall_stone'
  );
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 885, from: 318, to: 334, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 326, kind: 'gate_iron' }] },
    0,
    'wall_stone'
  );
  const oborGate = wb.walls.find((w) => w.x === 885 && w.z === 326 && w.kind === 'gate_iron');
  if (oborGate) {
    oborGate.name = "Obor's Gate";
    oborGate.examine = 'Requires a Giant Key to challenge Obor, the Hill Giant King!';
  }

  // Entry Ladder back up to Edgeville Ruined House
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: 'Climbs back up to Edgeville.',
    x: DUNGEON_PORTALS.edgevilleDungeon.ladderToEdgeville.x,
    z: DUNGEON_PORTALS.edgevilleDungeon.ladderToEdgeville.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.edgevilleDungeon.ladderToEdgeville.x,
      fromZ: DUNGEON_PORTALS.edgevilleDungeon.ladderToEdgeville.z,
      upDest: DUNGEON_PORTALS.edgevilleDungeon.surfaceEdgevilleExit,
    },
  });

  // Brass Key Ladder up to West Varrock / Cooks' Guild Shed!
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Brass Key Ladder',
    examine: 'Climbs up into the locked shed west of Varrock.',
    x: DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.x,
    z: DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    questTag: 'brass_key_ladder',
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.x,
      fromZ: DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.z,
      upDest: DUNGEON_PORTALS.edgevilleDungeon.surfaceBrassKeyHutExit,
    },
  });

  // Direct Underground Connecting Tunnel -> Varrock Sewers!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Sewer Passage (Varrock Sewers)',
    examine: 'An ancient brick drainage archway connecting Edgeville Dungeon directly to Varrock Sewers!',
    x: 910,
    z: 272,
    solid: false,
    actions: ['Enter', 'Walk-through', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: 910,
      fromZ: 272,
      portalDest: { plane: 0, x: 933, z: 272 },
    },
  });

  // Underground water trench in NE Chaos Druid hall
  wb.setWaterBasinHeight(880, 276, 896, 288, -0.25);
  wb.setWaterEllipse(888, 282, 4.2, 3.2, TileOverlay.SWAMP_WATER);

  // Paved cobble dungeon trails + ochre Hill Giant dirt floor
  paintWalkableFloor(wb, 826, 304, 884, 346, TileUnderlay.DIRT_EARTH, TileOverlay.NONE);
  wb.paintWindingRoad([[836, 270], [844, 274], [846, 302], [846, 320], [842, 335]], TileOverlay.COBBLESTONE, 3);
  wb.paintWindingRoad([[846, 320], [866, 324], [886, 326], [898, 326]], TileOverlay.DIRT_PATH, 3);

  backLadderWithWall(wb, DUNGEON_PORTALS.edgevilleDungeon.ladderToEdgeville.x, DUNGEON_PORTALS.edgevilleDungeon.ladderToEdgeville.z, 'N', 'wall_stone');
  backLadderWithWall(wb, DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.x, DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.z, 'S', 'wall_stone');

  // Towering Wave 10 Limestone Columns in South Hill Giant & Obor Caverns!
  for (const [cx, cz] of [[838, 314], [849, 326], [860, 314], [870, 316], [876, 334], [864, 340], [894, 318], [906, 334]]) {
    addCaveColumn(wb, cx, cz, 'Edgeville cavern limestone column');
  }
  // Vannaka's Slayer Master Outpost + Crypt, Druid & Hill Giant Dressing
  safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: "Vannaka's Slayer Rack", examine: 'Blades, broad bolts and slayer gear.', x: 845, z: 268, solid: true });
  safeDungeonProp(wb, { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Slayer Assignment Desk', examine: 'Lists monsters across Gielinor.', x: 841, z: 267, solid: true });
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Hill Giant bonfire', examine: 'Roasts giant ribs over hot coals.', x: 856, z: 322, solid: true });
  safeDungeonProp(wb, { modelId: 'cauldron_witch', category: 'scenery', name: 'Chaos Druid cauldron', examine: 'Brews dark herblore mixtures.', x: 894, z: 266, solid: true });
  safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Dark Druid obelisk', examine: 'Hums with chaotic Wilderness energy.', x: 888, z: 266, solid: true });
  safeDungeonProp(wb, { modelId: 'coffin', category: 'scenery', name: 'Crypt coffin', examine: 'Old stone coffin in Edgeville Dungeon.', x: 856, z: 280, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'coffin_open', category: 'scenery', name: 'Disturbed crypt coffin', examine: 'Skeletons crawled out of this sarcophagus.', x: 856, z: 290, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'signpost', category: 'scenery', name: 'Wilderness Warning', examine: 'Beware! Beyond this gate lies the Wilderness Dungeon!', x: 864, z: 274, solid: true });
  for (const [tx, tz] of [[835, 267], [846, 267], [860, 282], [876, 266], [904, 266], [838, 318], [850, 314], [868, 318], [880, 324], [892, 322], [906, 316], [906, 336], [840, 334]]) addTorch(wb, tx, tz);
  for (const [bx, bz] of [[838, 282], [852, 282], [838, 326], [864, 318], [878, 330], [896, 326], [904, 322]]) addBonePile(wb, bx, bz);
  for (const [sx, sz] of [[846, 312], [866, 332], [896, 336], [908, 322]]) addStalagmite(wb, sx, sz);

  wb.addGroundSpawn('brass_key', 834, 294, 0, 1, 90);
  wb.addGroundSpawn('limpwurt_root', 862, 334, 0, 1, 90);
  wb.addGroundSpawn('big_bones', 898, 330, 0, 1, 100);
}

/** 5. Varrock Sewers + Bryophyta's Key-Gated Moss Grotto (x: 928..1016, z: 258..348) — Recessed +4.0m Ochre Vaults + Winding Turquoise River! */
function buildVarrockSewers(wb: WorldBuilder): void {
  // Recessed +4.0m ochre earthen plateau carving genuine vaulted brick-stone sewer galleries & corridors!
  buildRecessedMasonryDungeon(wb, {
    x1: 928,
    z1: 258,
    x2: 1016,
    z2: 348,
    plateauH: 4.0,
    plateauUnderlay: TileUnderlay.CANYON_SANDSTONE,
    defaultUnderlay: TileUnderlay.SWAMP_MUD,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_stone',
    rooms: [
      // North Sewer Vaults (Entry Manhole, Edgeville Passage, Zombies, Rats, Skeletons)
      { x1: 930, z1: 266, x2: 1012, z2: 285 },
      // Winding Central Sewer River Channel Basin (z=285..293)
      { x1: 930, z1: 285, x2: 988, z2: 294 },
      // West-South & Center-South Moss Giant & Deadly Red Spider Vaults
      { x1: 933, z1: 294, x2: 988, z2: 345 },
      // East Bryophyta Moss Grotto (overlaid below with sculpted emerald moss cavern!)
      { x1: 989, z1: 307, x2: 1014, z2: 345, underlay: TileUnderlay.SWAMP_MOSS, overlay: TileOverlay.NONE, wallKind: 'wall_cavern' },
    ],
  });

  // Sculpt central interior masonry vault piers so Varrock Sewers has genuine narrow winding vaulted tunnels!
  const vaultPiers: [number, number, number, number][] = [
    [956, 266, 965, 270],
    [996, 266, 1008, 270],
    [958, 314, 963, 321],
    [975, 298, 982, 305],
  ];
  for (const [px1, pz1, px2, pz2] of vaultPiers) {
    wb.sculptPlateau(px1, pz1, px2, pz2, 3.8, { apron: 1, mode: 'set' });
    wb.fillRect(0, px1, pz1, px2, pz2, TileUnderlay.CANYON_SANDSTONE, TileOverlay.NONE, false);
    for (let z = pz1; z <= pz2; z++) {
      for (let x = px1; x <= px2; x++) {
        wb.collision[z * 1024 + x] |= CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK;
      }
    }
  }

  // Winding Bright Turquoise Sewer River (`carveRiverValley` + `WATER_RIVER` + `setWaterBasinHeight(-0.25)`) + 3 Arched Stone Bridges!
  paintUndergroundStream(
    wb,
    [[931, 288], [946, 289], [962, 287], [978, 289], [983, 284], [982, 268]],
    2.2,
    TileOverlay.WATER_RIVER,
    -0.25
  );
  wb.paintBridge(944, 285, 944, 293, TileOverlay.CASTLE_FLAGSTONE, 3);
  wb.paintBridge(972, 285, 972, 293, TileOverlay.CASTLE_FLAGSTONE, 3);
  wb.paintBridge(979, 276, 986, 276, TileOverlay.CASTLE_FLAGSTONE, 3);

  // Bryophyta's Emerald Moss Grotto Gate (`x=989, z=324`)!
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 989, from: 307, to: 345, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 324, kind: 'gate_iron' }] },
    0,
    'wall_stone'
  );
  const bryoGate = wb.walls.find((w) => w.x === 989 && w.z === 324 && w.kind === 'gate_iron');
  if (bryoGate) {
    bryoGate.name = "Bryophyta's Gate";
    bryoGate.examine = "Requires a Mossy Key to enter Bryophyta the Moss Giant Queen's overgrown lair!";
  }

  // Entry Manhole Ladder back up to Varrock East
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Sewer Ladder',
    examine: 'Climbs back up through the Varrock East manhole.',
    x: DUNGEON_PORTALS.varrockSewers.ladderToVarrock.x,
    z: DUNGEON_PORTALS.varrockSewers.ladderToVarrock.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.varrockSewers.ladderToVarrock.x,
      fromZ: DUNGEON_PORTALS.varrockSewers.ladderToVarrock.z,
      upDest: DUNGEON_PORTALS.varrockSewers.surfaceVarrockManholeExit,
    },
  });

  // Western Secret Passage directly into Edgeville Dungeon!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Edgeville Tunnel',
    examine: 'A vaulted brick culvert leading straight into Edgeville Dungeon!',
    x: 931,
    z: 272,
    solid: false,
    actions: ['Enter', 'Walk-through', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: 931,
      fromZ: 272,
      portalDest: { plane: 0, x: 908, z: 272 },
    },
  });

  // Silverlight Drain Key Grate (`questTag: 'demon_slayer_sewer_drain'`) + 8 Protruding Wave 10 `sewer_drain_pipe`s!
  wb.addProp({
    modelId: 'drain_grate',
    category: 'drain_grate',
    name: 'Sewer Drain Pipe',
    examine: 'Water trickles down from Varrock Palace Kitchen — a silver key glints below!',
    x: 936,
    z: 280,
    solid: false,
    actions: ['Search', 'Examine'],
    questTag: 'demon_slayer_sewer_drain',
  });
  for (const [px, pz, rot] of [
    [934, 285, 2], [952, 285, 2], [966, 285, 2], [948, 293, 0],
    [966, 293, 0], [978, 285, 2], [980, 270, 3], [985, 272, 1],
  ] as [number, number, TileRotation][]) {
    addSewerDrainPipe(wb, px, pz, rot, 'Varrock sewer outlet pipe');
  }

  backLadderWithWall(wb, DUNGEON_PORTALS.varrockSewers.ladderToVarrock.x, DUNGEON_PORTALS.varrockSewers.ladderToVarrock.z, 'N', 'wall_stone');

  // Sewer Vault Pillars, Braziers, Coffins & Bryophyta's Lush Emerald Moss Grotto!
  for (const [px, pz] of [[938, 270], [952, 272], [972, 270], [990, 272], [942, 314], [968, 314], [978, 334], [954, 332]]) {
    addPillar(wb, px, pz, 'Sewer vault pillar');
  }
  for (const [tx, tz] of [
    [938, 267], [948, 267], [974, 267], [992, 274], [1004, 274],
    [942, 296], [964, 296], [948, 318], [974, 318], [984, 326], [956, 342],
    [994, 312], [1010, 312], [994, 342], [1010, 342],
  ]) addTorch(wb, tx, tz);
  for (const [bx, bz] of [[944, 276], [962, 276], [994, 280], [946, 312], [966, 322], [982, 336]]) addBonePile(wb, bx, bz);
  safeDungeonProp(wb, { modelId: 'coffin', category: 'scenery', name: 'Sewer crypt coffin', examine: 'Damp moss clings to the stone lid.', x: 992, z: 270, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'coffin_open', category: 'scenery', name: 'Broken sewer coffin', examine: 'Emptied long ago.', x: 1006, z: 278, width: 2, depth: 1, solid: true });

  // Bryophyta's Lush Subterranean Moss Grotto (turquoise rock pool, red spotted mushrooms, cave columns & giant ferns!)
  wb.setWaterBasinHeight(998, 330, 1014, 344, -0.25);
  wb.setWaterEllipse(1008, 338, 3.8, 2.8, TileOverlay.WATER_RIVER, TileUnderlay.SWAMP_MOSS);
  for (const [cx, cz] of [[993, 311], [1011, 311], [993, 341]]) addCaveColumn(wb, cx, cz, 'Moss-draped cavern column');
  for (const [rx, rz] of [[995, 314], [1008, 314], [998, 338], [1010, 332], [993, 328], [1002, 310]]) {
    safeDungeonProp(wb, { modelId: 'jungle_fern_giant', category: 'scenery', name: 'Giant cave fern', examine: "Thriving mossy flora inside Bryophyta's lair.", x: rx, z: rz, solid: false });
  }
  for (const [mx, mz] of [[995, 320], [1009, 322], [997, 334], [1004, 342], [942, 300], [964, 300]]) {
    safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Glowing moss toadstool', examine: 'Thrives in damp mossy vaults.', x: mx, z: mz, solid: false });
  }
  safeDungeonProp(wb, { modelId: 'fallen_log', category: 'scenery', name: 'Mossy giant root', examine: "Coils through Bryophyta's chamber.", x: 996, z: 318, solid: true });
  safeDungeonProp(wb, { modelId: 'fallen_log', category: 'scenery', name: 'Mossy giant root', examine: "Coils through Bryophyta's chamber.", x: 1008, z: 320, solid: true });
  wb.addGroundSpawn('silverlight_key_prysin', 937, 281, 0, 1, 100);
}

/** 6. Dwarven Mine + Level-60 Mining Guild (x: 824..914, z: 366..462) — Warm +5.5m Sandstone Canyon + Kidney-Shaped Mining Guild! */
function buildDwarvenMineAndGuild(wb: WorldBuilder): void {
  const dwarvenRocks: [VerifiedOre, number, number][] = [
    ['copper', 828, 384], ['copper', 831, 386], ['copper', 834, 384],
    ['tin', 842, 382], ['tin', 846, 384], ['clay', 828, 394], ['clay', 831, 396],
    ['iron', 846, 408], ['iron', 850, 410], ['iron', 854, 408], ['iron', 858, 420],
    ['coal', 870, 392], ['coal', 874, 394], ['coal', 878, 392], ['coal', 872, 402],
    ['gold', 872, 374], ['gold', 876, 376], ['gold', 880, 374],
    ['mithril', 872, 424], ['mithril', 876, 428], ['mithril', 872, 434],
    ['adamant', 876, 444], ['adamant', 880, 448], ['adamant', 874, 452],
    ['coal', 890, 374], ['coal', 894, 374], ['coal', 898, 374], ['coal', 902, 374], ['coal', 906, 376],
    ['coal', 890, 384], ['coal', 894, 386], ['coal', 898, 384], ['coal', 904, 386], ['coal', 908, 386],
    ['coal', 890, 396], ['coal', 895, 398], ['coal', 902, 396], ['coal', 908, 398],
    ['mithril', 904, 410], ['mithril', 908, 412], ['mithril', 904, 418], ['mithril', 908, 420], ['mithril', 904, 426],
    ['adamant', 906, 436], ['adamant', 908, 440],
  ];

  const guaranteed: [number, number, number][] = [
    [836, 376, 3.0], [836, 378, 3.0], // Ice Mountain Ladder
    [844, 452, 3.0], [844, 451, 2.5], // Falador Stairs + drop tile
    [904, 450, 3.0], [896, 412, 3.0], [890, 448, 3.0], // Mining Guild Ladder, Entry, Bank Chest
    [884, 412, 3.0], // Mining Guild double iron door
    [833, 415, 3.5], [833, 431, 3.5], [850, 432, 3.5], // Nurmof, Drogo, Anvil/Furnace
    [836, 416, 2.5], [836, 432, 2.5], [848, 390, 2.5], [854, 422, 2.5], [866, 404, 2.5],
    [896, 406, 2.5], [896, 436, 2.5], [866, 428, 2.5], [872, 438, 2.5], [864, 438, 2.5], [878, 434, 2.5],
  ];
  for (const [, rx, rz] of dwarvenRocks) guaranteed.push([rx, rz, 2.2]);

  carveSculptedCavern(wb, {
    x1: 824,
    z1: 366,
    x2: 914,
    z2: 462,
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.DIRT_EARTH,
    floorOverlay: TileOverlay.NONE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.45,
    chambers: [
      // West Main Dwarven Mine (Copper/Tin/Iron/Shops/Anvil)
      { cx: 844, cz: 412, rx: 20, rz: 36, flat: 0.72 },
      // East Main Mine Ore Alcoves (Gold/Coal/Mithril/Adamant/Scorpions)
      { cx: 874, cz: 414, rx: 12, rz: 42, flat: 0.72 },
      // Organic Kidney-Shaped Level-60 Mining Guild (Coal/Mithril/Adamant/Bank)
      { cx: 899, cz: 392, rx: 14, rz: 24, flat: 0.72 },
      { cx: 899, cz: 432, rx: 14, rz: 24, flat: 0.72 },
    ],
    corridors: [
      { points: [[836, 376], [842, 412], [844, 452]], halfW: 6.5, chanW: 4.5 },
      { points: [[842, 412], [874, 412], [898, 412], [904, 450]], halfW: 6.0, chanW: 4.0 },
    ],
    pillars: [
      // Central ochre sandstone rock spine dividing NW & NE galleries + Mining Guild rock divider
      { cx: 861, cz: 376, rx: 5.5, rz: 9.0, h: 5.8, flat: 0.45 },
      { cx: 861, cz: 452, rx: 5.5, rz: 9.0, h: 5.8, flat: 0.45 },
      { cx: 884, cz: 386, rx: 3.5, rz: 16.0, h: 5.5, flat: 0.5 },
      { cx: 884, cz: 438, rx: 3.5, rz: 16.0, h: 5.5, flat: 0.5 },
    ],
    guaranteedWalkable: guaranteed,
  });

  // Mining Guild Stone Threshold Partition at x = 884 with double iron doors at z = 412..413
  wb.addPartitionWall(
    {
      plane: 0,
      axis: 'V',
      fixed: 884,
      from: 404,
      to: 420,
      edge: 'E',
      wallKind: 'wall_stone',
      gaps: [{ at: 412, kind: 'gate_iron' }, { at: 413, kind: 'gate_iron' }],
    },
    0,
    'wall_stone'
  );
  const guildDoor = wb.walls.find((w) => w.x === 884 && w.z === 412 && w.kind === 'gate_iron');
  if (guildDoor) {
    guildDoor.name = 'Mining Guild Door';
    guildDoor.examine = 'Entrance to the Level-60 Mining Guild!';
  }

  // Polished stone floor inside Mining Guild + cobble haulage tracks
  paintWalkableFloor(wb, 885, 370, 912, 458, TileUnderlay.DUNGEON_STONE, TileOverlay.CASTLE_FLAGSTONE);
  wb.paintWindingRoad([[836, 378], [840, 412], [844, 448]], TileOverlay.COBBLESTONE, 3);
  wb.paintWindingRoad([[840, 412], [886, 412], [898, 412]], TileOverlay.COBBLESTONE, 3);

  // All 3 Surface Exits preserved 100% invariant!
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: 'Climbs back up to the Dwarven Mine shed at Ice Mountain.',
    x: DUNGEON_PORTALS.dwarvenMine.ladderToIceMountain.x,
    z: DUNGEON_PORTALS.dwarvenMine.ladderToIceMountain.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.dwarvenMine.ladderToIceMountain.x,
      fromZ: DUNGEON_PORTALS.dwarvenMine.ladderToIceMountain.z,
      upDest: DUNGEON_PORTALS.dwarvenMine.surfaceIceMountainExit,
    },
  });
  wb.addProp({
    modelId: 'spiral_stairs',
    category: 'stairs',
    name: 'Stairs',
    examine: 'Climbs up into North-East Falador.',
    x: DUNGEON_PORTALS.dwarvenMine.stairsToFalador.x,
    z: DUNGEON_PORTALS.dwarvenMine.stairsToFalador.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'stairs_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.dwarvenMine.stairsToFalador.x,
      fromZ: DUNGEON_PORTALS.dwarvenMine.stairsToFalador.z,
      upDest: DUNGEON_PORTALS.dwarvenMine.surfaceFaladorMineExit,
    },
  });
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Mining Guild Ladder',
    examine: 'Climbs up to Falador East Bank / Mining Guild House.',
    x: DUNGEON_PORTALS.dwarvenMine.miningGuildLadder.x,
    z: DUNGEON_PORTALS.dwarvenMine.miningGuildLadder.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.dwarvenMine.miningGuildLadder.x,
      fromZ: DUNGEON_PORTALS.dwarvenMine.miningGuildLadder.z,
      upDest: DUNGEON_PORTALS.dwarvenMine.surfaceMiningGuildExit,
    },
  });

  // Curved Mining Cart Rails + Dwarven Shop Alcoves + Forge + Guild Bank Chest
  for (const [rx, rz] of [[842, 398], [846, 398], [850, 398], [854, 398], [860, 412], [866, 412], [872, 412], [892, 428], [896, 428]]) {
    safeDungeonProp(wb, { modelId: 'mining_cart_rails', category: 'scenery', name: 'Mining cart & rails', examine: 'Dwarven ore haulage rails.', x: rx, z: rz, width: 2, depth: 1, solid: true });
  }
  safeDungeonProp(wb, { modelId: 'shop_counter_wood', category: 'scenery', name: "Nurmof's Pickaxe Counter", examine: 'Finest dwarven pickaxes from Bronze to Rune.', x: 832, z: 416, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Pickaxe rack', examine: 'Rows of gleaming mining pickaxes.', x: 830, z: 414, solid: true });
  safeDungeonProp(wb, { modelId: 'shop_counter_wood', category: 'scenery', name: "Drogo's Ore Counter", examine: 'Buys and sells freshly mined ores.', x: 832, z: 432, width: 2, depth: 1, solid: true });
  wb.addProp({ modelId: 'anvil', category: 'anvil', name: 'Dwarven Anvil', examine: 'Forged in deep mountain stone.', x: 850, z: 432, solid: true, actions: ['Smith', 'Examine'] });
  safeDungeonProp(wb, { modelId: 'furnace', category: 'furnace', name: 'Dwarven Smelting Furnace', examine: 'Roars with white-hot mountain coals.', x: 848, z: 426, width: 2, depth: 2, solid: true, actions: ['Smelt', 'Examine'] });
  wb.addProp({ modelId: 'bank_chest', category: 'bank_chest', name: 'Mining Guild Bank Chest', examine: 'Deposit ores right inside the Mining Guild!', x: 890, z: 448, solid: true, actions: ['Bank', 'Examine'] });

  for (const [ore, rx, rz] of dwarvenRocks) placeOre(wb, ore, rx, rz);

  // 14 Towering Wave 10 Limestone Floor-to-Ceiling Cave Columns + Warm Braziers!
  for (const [cx, cz] of [
    [838, 392], [846, 396], [856, 394], [840, 405], [840, 424], [858, 404], [858, 424],
    [868, 386], [868, 418], [878, 408], [888, 390], [888, 422], [900, 390], [900, 422],
  ]) addCaveColumn(wb, cx, cz, 'Dwarven cavern limestone column');
  for (const [tx, tz] of [[834, 375], [850, 390], [876, 386], [842, 416], [842, 432], [844, 446], [874, 438], [888, 378], [888, 410], [898, 424], [898, 446], [908, 446]]) addTorch(wb, tx, tz);
  safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'Dwarven pickaxe rack', examine: 'Freshly forged steel and mithril pickaxes.', x: 828, z: 416, solid: true });
  safeDungeonProp(wb, { modelId: 'flour_sacks', category: 'scenery', name: 'Ore sacks', examine: 'Bursting with unsmelted iron ore.', x: 828, z: 432, solid: true });
}

/** 7. Asgarnian Ice Dungeon (x: 928..1016, z: 366..456) — 3 Seamless Curving Valleys: Ochre Pirates/Hobgoblins -> Snowy Ice Cavern -> Cyan Wyvern Grotto! */
function buildAsgarnianIceDungeon(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 928,
    z1: 366,
    x2: 1016,
    z2: 456,
    plateauH: 5.0,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.DIRT_EARTH,
    floorOverlay: TileOverlay.NONE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.45,
    chambers: [
      // NW Ochre Pirate Smuggler Canyon
      { cx: 948, cz: 388, rx: 18, rz: 16, flat: 0.72 },
      // SW Ochre Hobgoblin Grotto
      { cx: 948, cz: 430, rx: 18, rz: 18, flat: 0.72 },
      // East Snowy-White Glacial Cavern (Ice Warriors, Ice Giants, Blurite!)
      { cx: 994, cz: 412, rx: 19, rz: 36, flat: 0.72 },
    ],
    corridors: [
      // Curving organic transition canyons (ZERO straight partition walls!)
      { points: [[940, 376], [950, 396], [950, 428]], halfW: 6.0, chanW: 3.8 },
      { points: [[954, 412], [972, 411], [992, 412]], halfW: 6.0, chanW: 3.8 },
      // Southern Glacial Blurite Gallery connecting East Ice Cavern seamlessly to all 5 Blurite veins!
      { points: [[992, 414], [992, 444], [978, 444]], halfW: 5.5, chanW: 3.5 },
      { points: [[992, 444], [1008, 444]], halfW: 5.5, chanW: 3.5 },
    ],
    pillars: [
      // Organic rock-to-glacier promontories separating West Canyon & East Frost Cavern
      { cx: 970, cz: 388, rx: 6.0, rz: 14.0, h: 5.2, flat: 0.45 },
      { cx: 970, cz: 434, rx: 6.0, rz: 14.0, h: 5.2, flat: 0.45 },
      { cx: 936, cz: 408, rx: 7.0, rz: 4.0, h: 5.0, flat: 0.45 },
    ],
    guaranteedWalkable: [
      [940, 376, 3.0], [940, 378, 3.0],
      [936, 384, 2.5], [946, 382, 2.5], [956, 392, 2.5], [940, 398, 2.5],
      [936, 420, 2.5], [948, 428, 2.5], [958, 436, 2.5], [942, 444, 2.5],
      [980, 392, 2.5], [992, 396, 2.5], [1004, 386, 2.5], [982, 412, 2.5],
      [994, 414, 2.5], [1006, 412, 2.5], [986, 432, 2.5], [1002, 434, 2.5], [978, 436, 2.5],
      [978, 444, 2.5], [984, 446, 2.5], [992, 448, 2.5], [1000, 446, 2.5], [1008, 444, 2.5],
    ],
  });

  // Repaint East Frost Cavern cliffs & floor into dazzling Snowy-White & Glacial-Cyan ice!
  for (let z = 366; z <= 456; z++) {
    const row = z * 1024;
    for (let x = 971; x <= 1016; x++) {
      const idx = row + x;
      if (wb.collision[idx] & CollisionFlag.UNWALKABLE) {
        wb.underlays[idx] = TileUnderlay.SNOW;
      } else {
        wb.underlays[idx] = x >= 996 && z <= 394 ? TileUnderlay.ICE_GROUND : TileUnderlay.SNOW;
        wb.overlays[idx] = x >= 996 && z <= 394 ? TileOverlay.CRYSTAL_FLOOR : TileOverlay.SNOW_PATH;
        wb.overlayShapes[idx] = 1;
      }
    }
  }

  // Glacial water pools with crisp water height
  wb.setWaterBasinHeight(984, 370, 1004, 430, -0.25);
  wb.setWaterEllipse(994, 376, 4.5, 2.8, TileOverlay.WATER_RIVER, TileUnderlay.ICE_GROUND);
  wb.setWaterEllipse(994, 424, 3.6, 2.5, TileOverlay.WATER_RIVER, TileUnderlay.ICE_GROUND);

  // Rope back up to Mudskipper Point
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Rope',
    examine: 'Climbs back out onto Mudskipper Point.',
    x: DUNGEON_PORTALS.asgarnianIceDungeon.ropeUp.x,
    z: DUNGEON_PORTALS.asgarnianIceDungeon.ropeUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.asgarnianIceDungeon.ropeUp.x,
      fromZ: DUNGEON_PORTALS.asgarnianIceDungeon.ropeUp.z,
      upDest: DUNGEON_PORTALS.asgarnianIceDungeon.surfaceMudskipperExit,
    },
  });

  // Authentic Blurite Ore Veins along the south glacial wall
  for (const [bx, bz] of [[978, 444], [984, 446], [992, 448], [1000, 446], [1008, 444]]) placeOre(wb, 'blurite', bx, bz);

  // Glacial Ice Spires, Cave Columns, Pirate Smuggler Camp & Hobgoblin Grotto Dressing
  for (const [cx, cz] of [[936, 392], [958, 384], [938, 432], [958, 426], [984, 400], [1006, 400], [990, 436]]) addCaveColumn(wb, cx, cz, 'Cavern column');
  for (const [ix, iz] of [[980, 380], [996, 384], [1008, 394], [984, 422], [1002, 428], [992, 404], [1006, 376], [1010, 422]]) addStalagmiteCluster(wb, ix, iz, true);
  for (const [cx, cz] of [[936, 390], [960, 380], [944, 376], [954, 386]]) {
    safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Smuggler crate', examine: 'Stolen Port Sarim cargo.', x: cx, z: cz, solid: true });
  }
  for (const [bx, bz] of [[934, 388], [950, 380], [962, 388]]) {
    safeDungeonProp(wb, { modelId: 'beer_keg', category: 'scenery', name: 'Smuggled rum cask', examine: 'Stolen Karamjan rum.', x: bx, z: bz, solid: true });
  }
  safeDungeonProp(wb, { modelId: 'anchor_iron', category: 'scenery', name: 'Shipwreck anchor', examine: 'Dragged inside by pirates.', x: 946, z: 396, solid: true });
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Pirate campfire', examine: 'Warms the damp cavern entrance.', x: 948, z: 390, solid: true });
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Hobgoblin firepit', examine: 'Smoldering bones and ash.', x: 950, z: 426, solid: true });
  for (const [bx, bz] of [[940, 418], [954, 434], [986, 404], [1002, 418]]) addBonePile(wb, bx, bz);
  for (const [tx, tz] of [[936, 374], [952, 376], [964, 382], [936, 416], [962, 416], [950, 442], [978, 408], [988, 388], [1008, 390], [984, 438], [1008, 438]]) addTorch(wb, tx, tz);
}

/** 8. Karamja Volcano Dungeon + Crandor Tunnel + Elvarg's Fiery Lair (x: 824..914, z: 480..576) — +5.5m Ochre Ridges over Recessed -1.2m Molten Lava Sea! */
function buildKaramjaAndElvargDungeon(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 824,
    z1: 480,
    x2: 914,
    z2: 576,
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.55,
    chambers: [
      // West Karamja Volcano Cavern (Red Spiders, Skeletons, Lesser Demons)
      { cx: 846, cz: 526, rx: 22, rz: 38, flat: 0.70 },
      // Central Crandor Tunnel Approach
      { cx: 877, cz: 524, rx: 10, rz: 38, flat: 0.72 },
      // SE Elvarg's Scorched Lava-Moated Arena (18x18 dark scorched ash floor!)
      { cx: 900, cz: 550, rx: 13, rz: 19, flat: 0.75 },
    ],
    corridors: [
      { points: [[836, 490], [846, 504], [860, 526], [876, 526], [876, 490]], halfW: 6.0, chanW: 3.8 },
      { points: [[846, 504], [856, 496]], halfW: 5.0, chanW: 3.2 },
      { points: [[858, 536], [860, 554]], halfW: 5.0, chanW: 3.2 },
      { points: [[876, 526], [878, 548], [898, 548]], halfW: 5.5, chanW: 3.5 },
      { points: [[878, 548], [874, 562]], halfW: 5.0, chanW: 3.2 },
    ],
    pillars: [
      // Natural volcanic rock walls dividing Karamja / Crandor / Elvarg (leaving secret wall & climb-over barricade!)
      { cx: 868, cz: 498, rx: 3.8, rz: 16.0, h: 5.6, flat: 0.5 },
      { cx: 868, cz: 556, rx: 3.8, rz: 16.0, h: 5.6, flat: 0.5 },
      { cx: 900, cz: 502, rx: 14.0, rz: 20.0, h: 5.8, flat: 0.55 },
    ],
    guaranteedWalkable: [
      [836, 490, 3.0], [836, 492, 3.0], [876, 490, 3.0], [876, 492, 3.0],
      [868, 526, 2.5], [886, 548, 2.5], [892, 548, 3.5], [900, 548, 4.0],
      [864, 540, 2.5], // TzHaar Magma Rift portal
      [834, 504, 2.5], [844, 510, 2.5], [832, 526, 2.5], [840, 548, 2.5],
      [856, 496, 2.5], [862, 512, 2.5], [858, 536, 2.5], [860, 554, 2.5],
      [876, 526, 2.5], [878, 544, 2.5], [876, 504, 2.5], [880, 514, 2.5], [874, 562, 2.5],
    ],
  });

  // Dramatic Recessed -1.2m Molten Lava Sea Pockets + Elvarg's Jagged Golden-Orange Lava Moat!
  setRecessedLavaPool(wb, 848, 528, 5.2, 4.2, -1.2);
  setRecessedLavaPool(wb, 850, 562, 6.5, 4.0, -1.2);
  setRecessedLavaPool(wb, 907, 566, 5.0, 4.0, -1.2);
  setRecessedLavaPool(wb, 908, 534, 4.2, 3.2, -1.2);

  // Iconic Secret Crumbling Brick Wall separating Karamja Volcano from Crandor Tunnel (`x=868, z=526`)
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 868, from: 516, to: 536, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 526, kind: 'door_wood' }] },
    0,
    'wall_stone'
  );
  const secretWall = wb.walls.find((w) => w.x === 868 && w.z === 526 && w.kind === 'door_wood');
  if (secretWall) {
    secretWall.name = 'Secret wall';
    secretWall.examine = 'A hidden ancient crumbling brick wall linking Karamja Volcano to Crandor!';
  }

  // Iconic Long Straight N-S Climb-Over Stone Barricade enclosing Elvarg's Lava-Moated Arena (`x=886, z=532..566`)!
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 886, from: 532, to: 566, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 548, kind: 'gate_iron' }] },
    0,
    'wall_stone'
  );
  const elvargGate = wb.walls.find((w) => w.x === 886 && w.z === 548 && w.kind === 'gate_iron');
  if (elvargGate) {
    elvargGate.name = "Elvarg's Lair Gate";
    elvargGate.examine = 'Climb over the crumbling barricade into the lair of Elvarg the Green Dragon! Bring an Anti-dragon shield!';
  }

  // Rope up to Karamja Volcano Crater & Rope up to Crandor Island Surface
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Rope',
    examine: 'Climbs back out onto Karamja Volcano.',
    x: DUNGEON_PORTALS.karamjaVolcano.ropeUpToKaramja.x,
    z: DUNGEON_PORTALS.karamjaVolcano.ropeUpToKaramja.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.karamjaVolcano.ropeUpToKaramja.x,
      fromZ: DUNGEON_PORTALS.karamjaVolcano.ropeUpToKaramja.z,
      upDest: DUNGEON_PORTALS.karamjaVolcano.surfaceKaramjaExit,
    },
  });
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Crandor Rope',
    examine: 'Climbs up onto the volcanic surface of Crandor Island.',
    x: DUNGEON_PORTALS.crandorCavern.ropeUpToCrandor.x,
    z: DUNGEON_PORTALS.crandorCavern.ropeUpToCrandor.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.crandorCavern.ropeUpToCrandor.x,
      fromZ: DUNGEON_PORTALS.crandorCavern.ropeUpToCrandor.z,
      upDest: DUNGEON_PORTALS.crandorCavern.surfaceCrandorExit,
    },
  });

  // Eastern Magma Fissure Portal linking Karamja Volcano directly into TzHaar Fight Cave (`#33`)!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'TzHaar Magma Rift',
    examine: 'A glowing jagged volcanic cleft descending directly into TzHaar City & the Fight Cave!',
    x: 864,
    z: 540,
    solid: false,
    actions: ['Enter', 'Climb-through', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: 864,
      fromZ: 540,
      portalDest: DUNGEON_PORTALS.tzhaarFightCave.entry,
    },
  });

  // Scorched Volcanic Columns, Obsidian Veins, Magma Vents, Dragon Hoard & Braziers!
  for (const [cx, cz] of [[842, 514], [858, 504], [872, 514], [874, 554], [892, 538], [892, 560]]) addCaveColumn(wb, cx, cz, 'Volcanic basalt column');
  for (const [vx, vz] of [[842, 540], [860, 544], [890, 534], [906, 542], [892, 564]]) {
    safeDungeonProp(wb, { modelId: 'volcano_crater_vent', category: 'scenery', name: 'Magma vent', examine: 'Spews sulfurous heat.', x: vx, z: vz, solid: true });
  }
  for (const [ox, oz] of [[862, 538], [865, 542], [904, 556]]) addTzhaarVein(wb, ox, oz);
  for (const [bx, bz] of [[838, 506], [854, 518], [874, 520], [894, 544], [904, 548], [896, 560]]) addBonePile(wb, bx, bz);
  safeDungeonProp(wb, { modelId: 'armor_stand', category: 'scenery', name: 'Fallen dragonslayer armour', examine: 'Melted steel plate — bring an Anti-dragon shield!', x: 890, z: 542, solid: true });
  for (const [tx, tz] of [[834, 490], [844, 494], [862, 524], [874, 490], [882, 524], [882, 546], [890, 546], [902, 544], [896, 566]]) addTorch(wb, tx, tz);
  wb.addGroundSpawn('dragon_bones', 900, 556, 0, 1, 200);
  wb.addGroundSpawn('coins', 904, 542, 0, 250, 120);
}

/** 9. Draynor Manor Compact Chamfered 6-Lever Basement (`wall_lever` A–F + Oil Can Room) + Intimate Crimson-Draped Count Draynor Crypt! */
function buildDraynorManorSubterranean(wb: WorldBuilder): void {
  // 9a. Compact Chamfered Ernest the Chicken 6-Lever Puzzle Basement (`928..976, 480..566`) recessed into +3.0m earthen plateau!
  buildRecessedMasonryDungeon(wb, {
    x1: 928,
    z1: 480,
    x2: 976,
    z2: 566,
    plateauH: 3.0,
    plateauUnderlay: TileUnderlay.DIRT_EARTH,
    defaultUnderlay: TileUnderlay.DUNGEON_STONE,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_gothic',
    rooms: [
      // North Entry & Lever A/B Vestibule (chamfered!)
      { x1: 935, z1: 488, x2: 965, z2: 505 },
      // Central 6-Lever Maze Core (tight 3..6 tile puzzle rooms, Lever C/D/E/F!)
      { x1: 934, z1: 506, x2: 968, z2: 531 },
      // Narrow Eastern Spur Corridor dropping into the secluded Oil Can Workshop (`958..970, 544..558`)!
      { x1: 959, z1: 532, x2: 963, z2: 545 },
      { x1: 956, z1: 545, x2: 970, z2: 558 },
    ],
  });

  // Compact internal stone puzzle room partitions (3..5 tile rooms w/ locked doors!)
  wb.addPartitionWall(
    { plane: 0, axis: 'H', fixed: 505, from: 935, to: 965, edge: 'S', wallKind: 'wall_gothic', gaps: [{ at: 941, kind: 'door_wood' }, { at: 958, kind: 'door_wood' }] },
    0,
    'wall_gothic'
  );
  wb.addPartitionWall(
    { plane: 0, axis: 'H', fixed: 518, from: 934, to: 968, edge: 'S', wallKind: 'wall_gothic', gaps: [{ at: 942, kind: 'door_wood' }, { at: 956, kind: 'door_wood' }] },
    0,
    'wall_gothic'
  );
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 949, from: 488, to: 531, edge: 'E', wallKind: 'wall_gothic', gaps: [{ at: 496, kind: 'door_wood' }, { at: 512, kind: 'door_wood' }, { at: 525, kind: 'door_wood' }] },
    0,
    'wall_gothic'
  );
  wb.addPartitionWall(
    { plane: 0, axis: 'H', fixed: 545, from: 956, to: 970, edge: 'S', wallKind: 'wall_gothic', gaps: [{ at: 961, kind: 'door_wood' }] },
    0,
    'wall_gothic'
  );

  // Ladder up to Draynor Manor Secret Bookcase
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: 'Climbs back up behind the Draynor Manor bookcase.',
    x: DUNGEON_PORTALS.draynorLevers.ladderUp.x,
    z: DUNGEON_PORTALS.draynorLevers.ladderUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.draynorLevers.ladderUp.x,
      fromZ: DUNGEON_PORTALS.draynorLevers.ladderUp.z,
      upDest: DUNGEON_PORTALS.draynorLevers.surfaceManorExit,
    },
  });

  // ALL 6 Labeled Wall Levers (`ernest_lever_a..f`) mounted strictly on masonry wall-bearing tiles!
  const levers: [string, number, number, TileRotation][] = [
    ['A', 935, 496, 3],
    ['B', 949, 492, 1],
    ['C', 934, 513, 3],
    ['D', 949, 524, 1],
    ['E', 950, 512, 3],
    ['F', 968, 524, 1],
  ];
  for (const [lbl, lx, lz, rot] of levers) {
    wb.addProp({
      modelId: 'wall_lever',
      category: 'lever',
      name: `Lever ${lbl}`,
      examine: `A rusted iron wall lever marked '${lbl}'. Pulling it shifts the cellar puzzle doors.`,
      x: lx,
      z: lz,
      rotation: rot,
      solid: false,
      actions: ['Pull', 'Inspect', 'Examine'],
      questTag: `ernest_lever_${lbl.toLowerCase()}`,
    });
  }

  // Oil Can Workshop (`956..970, 545..558`) + Compact Gothic Cellar Columns & Candelabras!
  safeDungeonProp(wb, { modelId: 'table', category: 'scenery', name: 'Workshop bench', examine: "Professor Oddenstein's old oil can sits nearby.", x: 964, z: 549, solid: true });
  safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Dusty crate', examine: 'Filled with spare clockwork gears.', x: 968, z: 555, solid: true });
  safeDungeonProp(wb, { modelId: 'cauldron_witch', category: 'scenery', name: 'Oddenstein alembic', examine: 'Bubbles with machine oil and strange chemicals.', x: 958, z: 548, solid: true });
  safeDungeonProp(wb, { modelId: 'witch_shelf_ingredients', category: 'scenery', name: 'Clockwork shelf', examine: 'Gears, rubber tubes and copper coils.', x: 969, z: 548, solid: true });
  wb.addGroundSpawn('oil_can', DUNGEON_PORTALS.draynorLevers.oilCanRoom.x, DUNGEON_PORTALS.draynorLevers.oilCanRoom.z, 0, 1, 30);
  for (const [px, pz] of [[943, 496], [958, 496], [943, 524], [958, 524]]) addPillar(wb, px, pz, 'Manor cellar stone column');
  for (const [tx, tz] of [[936, 492], [962, 492], [936, 516], [964, 514], [958, 554], [968, 552]]) addCandelabra(wb, tx, tz, 'Manor cellar candelabra');

  // 9b. Count Draynor's Compact Gothic Crimson-Draped Crypt (`993..1003, 489..508`, authentic 11x20 vault — ZERO 52-tile corridor!)
  buildRecessedMasonryDungeon(wb, {
    x1: 982,
    z1: 480,
    x2: 1016,
    z2: 566,
    plateauH: 3.0,
    plateauUnderlay: TileUnderlay.DIRT_EARTH,
    defaultUnderlay: TileUnderlay.DUNGEON_STONE,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_gothic',
    rooms: [
      // Single authentic intimate 11x20 gothic crimson-draped coffin chamber spanning stairsUp (998,490) -> entry (998,492) -> coffin (998,504)!
      { x1: 993, z1: 489, x2: 1003, z2: 508 },
    ],
  });

  // Crimson carpet runner from entry stairs directly to stepped coffin plinth (+0.35m dais under coffin, keeping 998,502 clear for Count Draynor!)
  paintWalkableFloor(wb, 997, 491, 999, 502, TileUnderlay.DUNGEON_STONE, TileOverlay.RED_CARPET);
  wb.sculptPlateau(997, 503, 1000, 505, 0.35, { apron: 1, mode: 'set' });
  paintWalkableFloor(wb, 997, 503, 1000, 505, TileUnderlay.DUNGEON_STONE, TileOverlay.MARBLE_GE);

  wb.addProp({
    modelId: 'spiral_stairs',
    category: 'stairs',
    name: 'Stairs',
    examine: 'Climbs back up into Draynor Manor.',
    x: DUNGEON_PORTALS.draynorCrypt.stairsUp.x,
    z: DUNGEON_PORTALS.draynorCrypt.stairsUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'stairs_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.draynorCrypt.stairsUp.x,
      fromZ: DUNGEON_PORTALS.draynorCrypt.stairsUp.z,
      upDest: DUNGEON_PORTALS.draynorCrypt.surfaceManorExit,
    },
  });

  wb.addProp({
    modelId: 'coffin',
    category: 'coffin',
    name: 'Coffin',
    examine: 'Count Draynor sleeps within. Open at your peril — bring garlic and a wooden stake!',
    x: DUNGEON_PORTALS.draynorCrypt.coffin.x,
    z: DUNGEON_PORTALS.draynorCrypt.coffin.z,
    width: 2,
    depth: 1,
    solid: true,
    actions: ['Open', 'Examine'],
    questTag: 'count_draynor_coffin',
  });

  // Iconic 8 Tall Wave 10 `crimson_velvet_drape`s lining East & West stone walls + 4 Floor Candelabras flanking the stepped coffin plinth!
  for (const dz of [493, 497, 501, 505]) {
    addCrimsonDrape(wb, 993, dz, 1); // West wall facing East
    addCrimsonDrape(wb, 1003, dz, 3); // East wall facing West
  }
  for (const [cx, cz] of [[995, 501], [1002, 501], [995, 506], [1002, 506], [995, 493], [1001, 493]]) {
    addCandelabra(wb, cx, cz, 'Vampire crypt candelabra');
  }
  addBonePile(wb, 995, 496);
  addBonePile(wb, 1001, 496);
}

/** 10. Wizards' Tower Basement (x: 824..882, z: 594..648) — Compact 4-Room Recessed Earthen Basement (NW Study, Central Hall, East Library/Portal, SW Crypt)! */
function buildWizardsTowerBasement(wb: WorldBuilder): void {
  buildRecessedMasonryDungeon(wb, {
    x1: 824,
    z1: 594,
    x2: 882,
    z2: 648,
    plateauH: 3.0,
    plateauUnderlay: TileUnderlay.DIRT_EARTH,
    defaultUnderlay: TileUnderlay.DUNGEON_STONE,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_stone',
    rooms: [
      // Room 1 (North Ladder & Library Foyer: 847..859, 603..615)
      { x1: 847, z1: 603, x2: 859, z2: 615 },
      // Room 2 (Central Torch-Lit Corridor & Sedridor's Cozy Study: 845..859, 616..629)
      { x1: 845, z1: 616, x2: 859, z2: 629 },
      // Room 3 (East Rune Essence Portal & Alchemical Chamber: 860..872, 616..628)
      { x1: 860, z1: 616, x2: 872, z2: 628 },
      // Narrow Connecting Passage West -> SW Crypt Alcove
      { x1: 840, z1: 621, x2: 845, z2: 625 },
      // Room 4 (SW Dark Undead Crypt & Muddy Skull Altar Alcove: 830..841, 614..639)
      { x1: 830, z1: 614, x2: 841, z2: 639, underlay: TileUnderlay.MORYTANIA_TURF, overlay: TileOverlay.CAVE_FLOOR, wallKind: 'wall_gothic' },
    ],
  });

  // Cozy blue carpet in Sedridor's Study + internal door partitions
  paintWalkableFloor(wb, 847, 618, 857, 627, TileUnderlay.DUNGEON_STONE, TileOverlay.BLUE_CARPET);
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 841, from: 621, to: 625, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 623, kind: 'door_wood' }] },
    0,
    'wall_stone'
  );
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 859, from: 616, to: 628, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 622, kind: 'wall_archway' }, { at: 623, kind: 'wall_archway' }] },
    0,
    'wall_stone'
  );

  // Ladder up to Wizards' Tower Ground Floor
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Ladder',
    examine: "Climbs back up into the Wizards' Tower.",
    x: DUNGEON_PORTALS.wizardsBasement.ladderUp.x,
    z: DUNGEON_PORTALS.wizardsBasement.ladderUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.wizardsBasement.ladderUp.x,
      fromZ: DUNGEON_PORTALS.wizardsBasement.ladderUp.z,
      upDest: DUNGEON_PORTALS.wizardsBasement.surfaceWizardsTowerExit,
    },
  });

  // Rune Essence Mine Teleport Portal (East Arcane Chamber)
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Rune Essence Portal',
    examine: 'Teleports you straight into the Rune Essence Mine!',
    x: DUNGEON_PORTALS.wizardsBasement.essencePortal.x,
    z: DUNGEON_PORTALS.wizardsBasement.essencePortal.z,
    solid: false,
    actions: ['Enter', 'Teleport', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.wizardsBasement.essencePortal.x,
      fromZ: DUNGEON_PORTALS.wizardsBasement.essencePortal.z,
      portalDest: DUNGEON_PORTALS.runeEssenceMine.entry,
    },
  });

  // Muddy Skull Altar (`questTag: 'muddy_skull_altar'` — The Restless Ghost!)
  wb.addProp({
    modelId: 'church_altar',
    category: 'skull_altar',
    name: 'Altar',
    examine: 'A strange muddy skull rests upon this shadowed altar...',
    x: DUNGEON_PORTALS.wizardsBasement.muddySkullAltar.x,
    z: DUNGEON_PORTALS.wizardsBasement.muddySkullAltar.z,
    width: 2,
    depth: 1,
    solid: true,
    actions: ['Search', 'Examine'],
    questTag: 'muddy_skull_altar',
  });

  // Cozy Wizard Study Furnishings (canopy bed, rugs, banquet table, bookcases, Sedridor's desk, alchemical cauldron!)
  safeDungeonProp(wb, { modelId: 'bed_medieval', category: 'scenery', name: "Sedridor's Canopy Bed", examine: 'Red velvet wizard canopy bed.', x: 847, z: 617, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'rug_woven_oval', category: 'scenery', name: 'Arcane study rug', examine: 'Warm woven rug beside the desk.', x: 851, z: 620, solid: false });
  safeDungeonProp(wb, { modelId: 'study_desk_scrolls', category: 'scenery', name: "Sedridor's Desk", examine: 'Covered in talisman sketches and glowing dust.', x: 852, z: 626, solid: true });
  safeDungeonProp(wb, { modelId: 'dining_table_feast', category: 'scenery', name: 'Research banquet table', examine: 'Stacks of rune essence ledgers.', x: 855, z: 608, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'witch_shelf_ingredients', category: 'scenery', name: 'Alchemical shelf', examine: 'Glowing vials of runic reagents.', x: 864, z: 617, solid: true });
  safeDungeonProp(wb, { modelId: 'cauldron_witch', category: 'scenery', name: 'Runic cauldron', examine: 'Steams with azure essence.', x: 870, z: 618, solid: true });
  safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Essence Focus Pillar', examine: 'Hums with arcane resonance.', x: 871, z: 624, solid: true });
  for (const [bx, bz] of [[848, 604], [856, 604], [846, 628], [857, 628], [862, 627], [868, 627]]) {
    safeDungeonProp(wb, { modelId: 'bookcase', category: 'scenery', name: 'Arcane bookcase', examine: 'Ancient treatises on Runecrafting.', x: bx, z: bz, solid: true });
  }
  for (const [tx, tz] of [[849, 606], [856, 606], [848, 624], [856, 624], [863, 622], [832, 620], [832, 634], [839, 636]]) {
    addCandelabra(wb, tx, tz, 'Arcane library candelabra');
  }
  safeDungeonProp(wb, { modelId: 'dungeon_iron_cage', category: 'scenery', name: 'Undead holding cage', examine: 'Rusted crypt cage in the cellar.', x: 831, z: 615, solid: true });
  addBonePile(wb, 836, 632);
}

/** 11. Corsair Cove Ogress Dungeon (x: 898..1014, z: 594..668) — +5.0m Serrated Ochre Cliffs, Moss Floor, Central Bone-Pit Ring & Recessed -3.5m Chasm Bridge! */
function buildCorsairOgressDungeon(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 898,
    z1: 594,
    x2: 1014,
    z2: 668,
    plateauH: 5.0,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.SWAMP_MOSS,
    floorOverlay: TileOverlay.NONE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.55,
    chambers: [
      // West Entry Sea-Cave Pocket (Stairs up to Corsair Cove + Ogress western ledge)
      { cx: 920, cz: 626, rx: 18, rz: 24, flat: 0.72 },
      // Grand Central Ogress Sanctuary & Circular Bone-Pit Altar Ring
      { cx: 970, cz: 630, rx: 22, rz: 24, flat: 0.72 },
      // East Ogress Shaman Grotto & SE Campfire / Resource Shortcut Neck
      { cx: 998, cz: 632, rx: 14, rz: 26, flat: 0.70 },
    ],
    corridors: [
      { points: [[910, 608], [924, 628], [942, 628], [964, 630], [992, 634], [1004, 654]], halfW: 6.0, chanW: 3.8 },
      { points: [[976, 622], [984, 608], [992, 620]], halfW: 5.0, chanW: 3.2 },
    ],
    pillars: [
      // Serrated rock necks pinching the central chasm & resource exit passage
      { cx: 942, cz: 604, rx: 6.5, rz: 10.0, h: 5.2, flat: 0.45 },
      { cx: 942, cz: 656, rx: 6.5, rz: 10.0, h: 5.2, flat: 0.45 },
      { cx: 988, cz: 656, rx: 5.0, rz: 5.0, h: 5.0, flat: 0.4 },
    ],
    guaranteedWalkable: [
      [910, 606, 3.0], [910, 608, 3.0], [1004, 654, 3.5],
      [922, 616, 2.5], [930, 628, 2.5], [924, 646, 2.5], [946, 630, 2.5],
      [958, 614, 2.5], [962, 636, 2.5], [972, 650, 2.5], [984, 608, 2.5],
      [990, 620, 2.5], [996, 636, 2.5], [1002, 616, 2.5], [988, 648, 2.5],
    ],
  });

  // Olive-green mossy / dark-grass floor blending + dirt combat trails
  paintWalkableFloor(wb, 902, 600, 936, 660, TileUnderlay.DARK_GRASS, TileOverlay.NONE);
  wb.paintWindingRoad([[910, 610], [928, 628], [942, 628], [966, 630], [992, 634], [1002, 652]], TileOverlay.DIRT_PATH, 3);

  // Recessed -3.5m Dark Chasm (`VOID_BLACK`, x=939..945, z=615..644) spanned by Wide Wooden Plank Bridge (`TIMBER_PLANK`)!
  wb.sculptPlateau(939, 616, 945, 643, -3.5, { apron: 1, mode: 'set' });
  wb.fillRect(0, 939, 616, 945, 643, TileUnderlay.VOID_BLACK, TileOverlay.NONE, false);
  for (let z = 616; z <= 643; z++) {
    for (let x = 939; x <= 945; x++) {
      wb.collision[z * 1024 + x] |= CollisionFlag.UNWALKABLE;
    }
  }
  // Wide 4-tile arched wooden plank bridge crossing straight over the -3.5m chasm (x=937..947, z=627..630)!
  wb.paintBridge(937, 629, 947, 629, TileOverlay.TIMBER_PLANK, 4);

  // Iconic Central Circular Stone Bone-Pit / Ritual Altar Ring (`cx=966, cz=628`) for iconic Ogress safespotting!
  paintWalkableFloor(wb, 962, 624, 970, 632, TileUnderlay.DUNGEON_STONE, TileOverlay.COBBLESTONE);
  wb.sculptPlateau(965, 627, 967, 629, 0.45, { apron: 1, mode: 'set' });
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Ogress Ritual Bone-Pit Fire', examine: 'Smoldering bone-ringed shamanic altar fire.', x: 966, z: 628, solid: true });
  for (const [bx, bz] of [[964, 626], [968, 626], [964, 630], [968, 630], [966, 625], [966, 631]]) addBonePile(wb, bx, bz);
  for (const [sx, sz] of [[963, 628], [969, 628]]) addStalagmite(wb, sx, sz);

  // Entrance Stairs back up to Corsair Cove + Resource Area Shortcut Vine
  wb.addProp({
    modelId: 'spiral_stairs',
    category: 'stairs',
    name: 'Cave Stairs',
    examine: 'Climbs back out to Corsair Cove.',
    x: DUNGEON_PORTALS.corsairDungeon.stairsUp.x,
    z: DUNGEON_PORTALS.corsairDungeon.stairsUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'stairs_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.corsairDungeon.stairsUp.x,
      fromZ: DUNGEON_PORTALS.corsairDungeon.stairsUp.z,
      upDest: DUNGEON_PORTALS.corsairDungeon.surfaceCorsairExit,
    },
  });
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Resource Area Vine',
    examine: 'Climbs up to the Corsair Cove Resource Area.',
    x: DUNGEON_PORTALS.corsairDungeon.resourceExit.x,
    z: DUNGEON_PORTALS.corsairDungeon.resourceExit.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.corsairDungeon.resourceExit.x,
      fromZ: DUNGEON_PORTALS.corsairDungeon.resourceExit.z,
      upDest: DUNGEON_PORTALS.corsairDungeon.surfaceResourceExit,
    },
  });

  // 10 Tall Limestone Cave Columns, SE Campfire Nook, Shipwreck Debris & Safespot Stalagmites!
  for (const [cx, cz] of [[916, 620], [928, 616], [932, 640], [954, 622], [956, 640], [976, 618], [978, 642], [992, 612], [1004, 628], [996, 646]]) {
    addCaveColumn(wb, cx, cz, 'Corsair cavern column');
  }
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Ogress firepit', examine: 'Charred bones ring the embers in the SE nook.', x: 996, z: 644, solid: true });
  safeDungeonProp(wb, { modelId: 'anchor_iron', category: 'scenery', name: 'Rusted ship anchor', examine: 'Washed deep into the sea cavern.', x: 916, z: 636, solid: true });
  for (const [cx, cz] of [[912, 632], [916, 634], [922, 606]]) {
    safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Corsair crate', examine: 'Waterlogged pirate supply crate.', x: cx, z: cz, solid: true });
  }
  for (const [sx, sz] of [[924, 622], [958, 626], [964, 644], [988, 614], [998, 638], [974, 650]]) addStalagmite(wb, sx, sz);
  for (const [tx, tz] of [[908, 606], [934, 626], [949, 626], [958, 610], [984, 612], [998, 622], [1004, 648], [986, 652]]) addTorch(wb, tx, tz);
  for (const [fx, fz] of [[956, 632], [978, 626], [974, 638], [986, 636], [920, 638]]) {
    safeDungeonProp(wb, { modelId: 'fern_clump', category: 'scenery', name: 'Sea-cave fern', examine: 'Fed by misty cavern air.', x: fx, z: fz, solid: false });
  }
  wb.addGroundSpawn('big_bones', 986, 624, 0, 1, 90);
}

/** 12. Ruins of Camdozaal (x: 824..914, z: 686..776) — +5.5m 2-Tier Stepped Terraced Slate Cliffs, 4 Dwarven Town Halls, Turquoise Fishing Waterfall, Vault & Barronite Mine! */
function buildRuinsOfCamdozaal(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 824,
    z1: 686,
    x2: 914,
    z2: 776,
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.MOUNTAIN_ROCK,
    floorUnderlay: TileUnderlay.DUNGEON_STONE,
    floorOverlay: TileOverlay.MARBLE_GE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.25,
    chambers: [
      // Central Imcando Town Plaza + Sacred Forge + Bank/Altar + Exit
      { cx: 860, cz: 716, rx: 32, rz: 26, flat: 0.78 },
      // NE Turquoise Fishing Cavern & Subterranean Waterfall Lake
      { cx: 894, cz: 708, rx: 16, rz: 16, flat: 0.72 },
      // SW Glowing Barronite Crystal Mine Alcoves
      { cx: 846, cz: 752, rx: 18, rz: 20, flat: 0.74 },
      // SE Gridded Marble Vault of Golems
      { cx: 890, cz: 752, rx: 20, rz: 20, flat: 0.78 },
    ],
    corridors: [
      { points: [[836, 698], [854, 714], [872, 722], [892, 710]], halfW: 6.5, chanW: 4.5 },
      { points: [[854, 722], [848, 750], [888, 750]], halfW: 6.5, chanW: 4.5 },
    ],
    guaranteedWalkable: [
      [836, 698, 3.0], [836, 700, 3.0], [848, 702, 3.5], [852, 706, 3.0],
      [860, 722, 3.5], [874, 722, 3.5], [846, 706, 2.5], [864, 722, 2.5],
      [882, 710, 2.5], [896, 715, 2.5],
      [830, 738, 2.5], [834, 740, 2.5], [838, 738, 2.5], [830, 750, 2.5], [836, 754, 2.5],
      [844, 760, 2.5], [852, 764, 2.5], [858, 760, 2.5], [848, 746, 2.5], [856, 744, 2.5],
      [874, 740, 2.5], [884, 744, 2.5], [894, 740, 2.5], [904, 748, 2.5],
      [876, 760, 2.5], [890, 762, 2.5], [902, 766, 2.5], [882, 752, 2.5], [896, 754, 2.5],
    ],
  });

  // Add iconic 2-tier stepped terraced strata shelf (+2.8m) around the outer cliff rim!
  for (let z = 687; z <= 775; z++) {
    for (let x = 825; x <= 913; x++) {
      const vi = z * HEIGHT_STRIDE + x;
      const h = wb.heights[vi];
      if (h >= 2.0 && h <= 4.1) wb.heights[vi] = 2.75; // Crisp stepped horizontal dwarven rock stratum!
    }
  }

  // Wing-specific floor styling: Cobble town plaza, rough Barronite mine, gridded marble Vault of Golems!
  paintWalkableFloor(wb, 840, 700, 882, 730, TileUnderlay.DUNGEON_STONE, TileOverlay.COBBLESTONE);
  paintWalkableFloor(wb, 826, 731, 864, 773, TileUnderlay.DUNGEON_STONE, TileOverlay.CAVE_FLOOR);
  paintWalkableFloor(wb, 866, 731, 912, 773, TileUnderlay.VOLCANO_ROCK, TileOverlay.CHECKER_MARBLE);

  // Turquoise Subterranean Fishing Lake + Cascade (`WATER_RIVER`, waterY = -0.25)
  wb.setWaterBasinHeight(878, 694, 910, 720, -0.25);
  wb.setWaterEllipse(894, 706, 9.5, 6.8, TileOverlay.WATER_RIVER);

  // 4 Compact Terraced Dark-Stone Dwarven Town Structures framing the Plaza + North Pillared Vault Facade!
  // (1) Ramarno's Sacred Forge Pavilion (`845..854, 700..708`, open south/east)
  for (let x = 845; x <= 854; x++) wb.addWall(0, x, 700, 'N', 'wall_stone', 0);
  for (let z = 700; z <= 708; z++) wb.addWall(0, 845, z, 'W', 'wall_stone', 0);
  // (2) Central Bank & Ancestral Shrine Hall (`857..877, 717..725`, grand north/south colonnade)
  for (let x = 857; x <= 877; x++) {
    if (x !== 866 && x !== 867) wb.addWall(0, x, 717, 'N', 'wall_stone', 0);
  }
  wb.addWall(0, 866, 717, 'N', 'wall_archway', 0);
  wb.addWall(0, 867, 717, 'N', 'wall_archway', 0);
  // (3) Partition separating Barronite Mine & Gridded Vault of Golems (`x=865`)
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 865, from: 731, to: 772, edge: 'E', wallKind: 'wall_stone', gaps: [{ at: 750, kind: 'wall_archway' }, { at: 751, kind: 'wall_archway' }] },
    0,
    'wall_stone'
  );
  // (4) North Pillared Vault Facade (`858..878, 693`)
  for (const px of [858, 862, 866, 870, 874, 878]) addPillar(wb, px, 694, 'Vault of Camdozaal facade column');

  // Entrance Archway back out to Ice Mountain West Face
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Camdozaal Exit',
    examine: 'Returns to the western snowy face of Ice Mountain.',
    x: DUNGEON_PORTALS.camdozaal.exitPortal.x,
    z: DUNGEON_PORTALS.camdozaal.exitPortal.z,
    solid: false,
    actions: ['Exit', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.camdozaal.exitPortal.x,
      fromZ: DUNGEON_PORTALS.camdozaal.exitPortal.z,
      portalDest: DUNGEON_PORTALS.camdozaal.surfaceIceMountainExit,
    },
  });

  // Sacred Forge, Anvil, Bank Chest, Altar, Cave Fishing Spots & Glowing Barronite Crystal Veins!
  wb.addProp({ modelId: 'furnace', category: 'furnace', name: 'Sacred Forge', examine: 'Ancient Imcando dwarven forge.', x: 848, z: 702, width: 2, depth: 2, solid: true, actions: ['Smelt', 'Examine'] });
  wb.addProp({ modelId: 'anvil', category: 'anvil', name: 'Imcando Anvil', examine: 'Forge the legendary Barronite Mace here.', x: 852, z: 706, solid: true, actions: ['Smith', 'Examine'] });
  wb.addProp({ modelId: 'bank_chest', category: 'bank_chest', name: 'Camdozaal Bank Chest', examine: 'Bank your barronite deposits and relics.', x: 860, z: 722, solid: true, actions: ['Bank', 'Examine'] });
  wb.addProp({ modelId: 'church_altar', category: 'altar', name: 'Altar of Camdozaal', examine: 'Ancient dwarven shrine — restores Prayer points.', x: 874, z: 722, width: 2, depth: 1, solid: true, actions: ['Pray-at', 'Examine'] });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Cave fishing spot', examine: 'Catch cave guppies and tetra.', x: 882, z: 710, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'net' });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Cave fishing spot', examine: 'Catch cave fish for offerings.', x: 896, z: 715, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'net' });

  for (const [bx, bz] of [[830, 738], [834, 740], [838, 738], [830, 750], [836, 754], [844, 760], [852, 764], [858, 760], [848, 746], [856, 744]]) {
    placeOre(wb, 'barronite', bx, bz);
  }
  safeDungeonProp(wb, { modelId: 'mining_cart_rails', category: 'scenery', name: 'Imcando mine cart', examine: 'Ancient rail cart laden with purple ore.', x: 842, z: 734, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'mining_cart_rails', category: 'scenery', name: 'Barronite ore rails', examine: 'Leads from the barronite mine to the Sacred Forge.', x: 846, z: 734, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'statue_knight', category: 'scenery', name: 'Imcando Ancestor Statue', examine: 'Carved tribute to ancient Imcando smiths.', x: 854, z: 712, width: 2, depth: 2, solid: true });
  safeDungeonProp(wb, { modelId: 'statue_knight', category: 'scenery', name: 'Imcando Ancestor Statue', examine: 'Carved tribute to ancient Imcando smiths.', x: 878, z: 712, width: 2, depth: 2, solid: true });
  for (const [px, pz] of [[856, 718], [880, 718], [856, 728], [880, 728], [876, 746], [902, 746], [876, 764], [902, 764]]) {
    addPillar(wb, px, pz, 'Camdozaal carved pillar');
    addTorch(wb, px + 2, pz);
  }
  for (const [cx, cz] of [[844, 708], [856, 708], [868, 712], [878, 726], [860, 728], [876, 756], [900, 756]]) addCandelabra(wb, cx, cz, 'Imcando brass candelabra');
  for (const [fx, fz] of [[880, 700], [892, 696], [904, 706], [886, 716]]) safeDungeonProp(wb, { modelId: 'river_cattails', category: 'scenery', name: 'Subterranean reeds', examine: 'Ring the Imcando cave lake.', x: fx, z: fz, solid: false });
}

/** 13. Rune Essence Mine (x: 928..1016, z: 686..776) — +5.5m Snow-White Glacial X-Basin, Central Wooden Hub & 4 Giant `essence_spire_giant` Mountains (ZERO box walls!) */
function buildRuneEssenceMine(wb: WorldBuilder): void {
  const essenceCenters: [number, number][] = [
    [946, 704],
    [998, 704],
    [946, 758],
    [998, 758],
  ];
  const guaranteed: [number, number, number][] = [
    [972, 731, 6.0], // Central wooden plank arrival hub!
    [934, 692, 3.0], [934, 770, 3.0], [1010, 692, 3.0], [1010, 770, 3.0], // 4 corner exit portals!
  ];
  for (const [cx, cz] of essenceCenters) {
    guaranteed.push([cx, cz, 6.5]);
  }

  // Pure +5.5m Snow-White Crystalline Glacial Mountain Basin carved in a crisp X-shape — ZERO wall_cavern!
  carveSculptedCavern(wb, {
    x1: 928,
    z1: 686,
    x2: 1016,
    z2: 776,
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.SNOW,
    floorUnderlay: TileUnderlay.SNOW,
    floorOverlay: TileOverlay.CRYSTAL_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.48,
    chambers: [
      { cx: 972, cz: 731, rx: 13, rz: 13, flat: 0.78 }, // Central wooden hub
      { cx: 946, cz: 704, rx: 15, rz: 15, flat: 0.72 }, // NW Essence Alcove
      { cx: 998, cz: 704, rx: 15, rz: 15, flat: 0.72 }, // NE Essence Alcove
      { cx: 946, cz: 758, rx: 15, rz: 15, flat: 0.72 }, // SW Essence Alcove
      { cx: 998, cz: 758, rx: 15, rz: 15, flat: 0.72 }, // SE Essence Alcove
    ],
    corridors: [
      // Crisp diagonal X-shaped glacial valleys connecting central hub to all 4 Essence mountains!
      { points: [[934, 692], [946, 704], [972, 731], [998, 758], [1010, 770]], halfW: 7.0, chanW: 4.5 },
      { points: [[1010, 692], [998, 704], [972, 731], [946, 758], [934, 770]], halfW: 7.0, chanW: 4.5 },
    ],
    pillars: [
      // 4 Towering glacial mountain wedges pinching the N, S, E, W sides of the X-basin!
      { cx: 972, cz: 697, rx: 12, rz: 9, h: 6.2, flat: 0.45 },
      { cx: 972, cz: 765, rx: 12, rz: 9, h: 6.2, flat: 0.45 },
      { cx: 937, cz: 731, rx: 9, rz: 12, h: 6.2, flat: 0.45 },
      { cx: 1007, cz: 731, rx: 9, rz: 12, h: 6.2, flat: 0.45 },
    ],
    guaranteedWalkable: guaranteed,
  });

  // Central Wooden-Plank Platform Hub + 4 Diagonal Wooden Walkway Tracks radiating to the 4 Essence Spires!
  paintWalkableFloor(wb, 967, 726, 977, 736, TileUnderlay.ICE_GROUND, TileOverlay.TIMBER_PLANK);
  wb.paintWindingRoad([[972, 731], [958, 717], [950, 708]], TileOverlay.TIMBER_PLANK, 2);
  wb.paintWindingRoad([[972, 731], [986, 717], [994, 708]], TileOverlay.TIMBER_PLANK, 2);
  wb.paintWindingRoad([[972, 731], [958, 745], [950, 754]], TileOverlay.TIMBER_PLANK, 2);
  wb.paintWindingRoad([[972, 731], [986, 745], [994, 754]], TileOverlay.TIMBER_PLANK, 2);

  // Central Runic Spire at north edge of wooden hub
  wb.addProp({ modelId: 'runecraft_obelisk', category: 'scenery', name: 'Central Runic Spire', examine: 'Anchors the teleportation weave to Gielinor.', x: 972, z: 726, solid: true });

  // 4 Massive Sculpted Wave 10 `essence_spire_giant` Mountains wrapped by 32 mineable `rock_rune_essence` veins!
  for (const [cx, cz] of essenceCenters) {
    addEssenceSpire(wb, cx, cz, 'Giant Rune Essence Spire');
    for (const [dx, dz] of [[-3, -2], [0, -3], [3, -2], [-3, 2], [3, 2], [-2, 3], [2, 3], [0, 4]]) {
      placeOre(wb, 'rune_essence', cx + dx, cz + dz);
    }
  }

  // 4 Corner Exit Portals returning to Sedridor (West) or Aubury (East)!
  const portals: [number, number, PortalAnchor, string][] = [
    [934, 692, DUNGEON_PORTALS.runeEssenceMine.returnWizardsBasement, "Portal (Wizards' Tower)"],
    [934, 770, DUNGEON_PORTALS.runeEssenceMine.returnWizardsBasement, "Portal (Wizards' Tower)"],
    [1010, 692, DUNGEON_PORTALS.runeEssenceMine.returnVarrockAubury, 'Portal (Varrock Rune Shop)'],
    [1010, 770, DUNGEON_PORTALS.runeEssenceMine.returnVarrockAubury, 'Portal (Varrock Rune Shop)'],
  ];
  for (const [px, pz, dest, label] of portals) {
    wb.addProp({
      modelId: 'mysterious_ruins',
      category: 'portal',
      name: label,
      examine: 'Steps back through the rift to Gielinor.',
      x: px,
      z: pz,
      solid: false,
      actions: ['Use', 'Enter', 'Examine'],
      transition: { kind: 'portal', fromPlane: 0, fromX: px, fromZ: pz, portalDest: dest },
    });
  }

  // Crystalline Frost Accents & Astral Lanterns along the wooden hub!
  for (const [ox, oz] of [[966, 725], [978, 725], [966, 737], [978, 737]]) {
    safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Astral Conduit Obelisk', examine: 'Channels raw essence energy across the mine.', x: ox, z: oz, solid: true });
  }
  for (const [cx, cz] of [[960, 718], [984, 718], [960, 744], [984, 744], [940, 712], [1004, 712], [940, 750], [1004, 750]]) {
    addStalagmiteCluster(wb, cx, cz, true);
  }
}

/**
 * 14. ALL 6 BESPOKE ELEMENTAL RUNECRAFTING ALTARS (Wave 10 — 6 Completely Unique Pocket Dimensions!)
 *   - Air: Sunlit Emerald Woodland Island & +7.0m Ochre-Cliff Mountain Mesa
 *   - Mind: Monochrome Grey Slate Terrace & Sunken Checkered Keyhole Crater
 *   - Water: Flooded Cerulean Lagoon Archipelago + 12 Organic Grassy Islets
 *   - Earth: Deep +5.0m Golden-Ochre Quarry Crater & +2.2m Central Earthen Dome
 *   - Fire: Blistering Molten Lava Sea + +5.5m Jagged Obsidian Crags & Causeway
 *   - Body: Veined Anatomical Heart-Shaped Crimson Crater
 *   (ALL 6 crowned by 4 Wave 10 `stonehenge_trilithon` arches + 100% invariant `ALTAR_PORTALS`, ZERO fake essence rocks!)
 */
function placeRunecraftAltarCore(
  wb: WorldBuilder,
  id: keyof typeof ALTAR_PORTALS,
  name: string,
  modelId: string
): void {
  const portalSpec = ALTAR_PORTALS[id];
  const cx = portalSpec.altarPos.x;
  const cz = portalSpec.altarPos.z;

  // Sculpted HDOS Elemental Runecrafting Altar (2x2 footprint centered cleanly!)
  wb.addProp({
    modelId,
    category: 'runecraft_altar',
    name,
    examine: `Bind Rune Essence into pure ${id[0].toUpperCase()}${id.slice(1)} Runes!`,
    x: cx,
    z: cz,
    width: 2,
    depth: 2,
    solid: true,
    actions: ['Craft-rune', 'Examine'],
    resourceType: id,
  });

  // 4 Iconic Wave 10 `stonehenge_trilithon` Prehistoric Standing Stone Arches framing every altar!
  addTrilithon(wb, cx - 1, cz - 5, 0, `${name} North Trilithon`);
  addTrilithon(wb, cx - 1, cz + 6, 0, `${name} South Trilithon`);
  addTrilithon(wb, cx - 6, cz, 1, `${name} West Trilithon`);
  addTrilithon(wb, cx + 6, cz, 1, `${name} East Trilithon`);

  // 4 Glowing Elemental Corner Obelisks
  for (const [dx, dz] of [[-5, -4], [6, -4], [-5, 5], [6, 5]]) {
    safeDungeonProp(wb, {
      modelId: 'runecraft_obelisk',
      category: 'scenery',
      name: `${name} Obelisk`,
      examine: 'Crackles with pure elemental energy.',
      x: cx + dx,
      z: cz + dz,
      solid: true,
    });
  }

  // Exit Portal back to exact Surface Mysterious Ruins!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Exit Portal',
    examine: 'Returns to the Gielinor surface.',
    x: portalSpec.exitPortalPos.x,
    z: portalSpec.exitPortalPos.z,
    solid: false,
    actions: ['Use', 'Enter', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: portalSpec.exitPortalPos.x,
      fromZ: portalSpec.exitPortalPos.z,
      portalDest: portalSpec.surfaceRuins,
    },
  });
}

function buildSixRunecraftingAltars(wb: WorldBuilder): void {
  // === 14a. AIR ALTAR (`[824..880, 796..856]`): Sunlit Emerald Woodland Island & +7.0m Mountain Mesa Peak! ===
  {
    const x1 = 824, z1 = 796, x2 = 880, z2 = 856;
    const cx = ALTAR_PORTALS.air.altarPos.x; // 852
    const cz = ALTAR_PORTALS.air.altarPos.z; // 822
    clearVoidApron(wb, x1, z1, x2, z2);
    wb.sculptPlateau(x1, z1, x2, z2, 0.0, { apron: 1, mode: 'set' });
    // Sculpt sunlit woodland base (+1.4m) rising smoothly to a steep +7.0m ochre-cliff / grassy-summit mountain mesa!
    wb.sculptHill(cx, cz + 8, 25, 26, 1.4, { mode: 'set', flatTopRatio: 0.65, falloff: 'smooth' });
    wb.sculptHill(cx, cz + 2, 16, 17, 7.0, { mode: 'max', flatTopRatio: 0.48, falloff: 'steep' });
    // Smooth southern crest ramp descending cleanly from summit (+7m) to arrival/exit portal (+2.2m)!
    wb.sculptRidge([[cx, cz + 6], [cx, cz + 24]], 6.5, 4.2, { mode: 'max', flatCrestRatio: 0.45, falloff: 'smooth' });

    for (let z = z1 + 2; z <= z2 - 2; z++) {
      const row = z * 1024;
      for (let x = x1 + 2; x <= x2 - 2; x++) {
        const d = Math.hypot((x - cx) / 24, (z - (cz + 8)) / 25);
        if (d > 1.0) continue;
        const idx = row + x;
        const avgH = getTileAvgHeight(wb, x, z);
        const onSummit = Math.hypot(x - cx, z - cz) <= 9.5;
        const onRamp = Math.abs(x - cx) <= 4 && z >= cz + 4 && z <= cz + 26;
        const isSteepCliff = !onSummit && !onRamp && avgH >= 2.2 && avgH <= 6.2;
        wb.underlays[idx] = isSteepCliff ? TileUnderlay.CANYON_SANDSTONE : TileUnderlay.GRASS_MEADOW;
        wb.overlays[idx] = onRamp ? TileOverlay.DIRT_PATH : onSummit ? TileOverlay.ALTAR_TILE : TileOverlay.NONE;
        wb.overlayShapes[idx] = wb.overlays[idx] !== TileOverlay.NONE ? 1 : 0;
        if (isSteepCliff) {
          wb.collision[idx] |= CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK;
        } else {
          wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK);
        }
      }
    }
    placeRunecraftAltarCore(wb, 'air', 'Air Altar', 'air_altar');
    // Woodland ring of sunlit pines & oaks encircling the base of the Air Mesa!
    for (const [tx, tz] of [
      [832, 814], [830, 828], [834, 842], [842, 848], [864, 848], [872, 840], [874, 826], [870, 812], [842, 804], [862, 804],
    ]) {
      safeDungeonProp(wb, { modelId: 'tree_evergreen', category: 'scenery', name: 'Skyward Pine', examine: 'Sways gently in the pure winds of the Air Temple.', x: tx, z: tz, width: 2, depth: 2, solid: true });
    }
    for (const [fx, fz] of [[846, 836], [858, 836], [846, 816], [858, 816]]) {
      safeDungeonProp(wb, { modelId: 'wildflower_patch', category: 'scenery', name: 'Meadow flowers', examine: 'Sunlit highland blooms.', x: fx, z: fz, solid: false });
    }
  }

  // === 14b. MIND ALTAR (`[892..948, 796..856]`): Monochrome Grey Terrace & Sunken Checkered Keyhole Crater! ===
  {
    const x1 = 892, z1 = 796, x2 = 948, z2 = 856;
    const cx = ALTAR_PORTALS.mind.altarPos.x; // 920
    const cz = ALTAR_PORTALS.mind.altarPos.z; // 822
    carveSculptedCavern(wb, {
      x1, z1, x2, z2,
      plateauH: 3.5,
      rimUnderlay: TileUnderlay.MOUNTAIN_ROCK,
      floorUnderlay: TileUnderlay.DUNGEON_STONE,
      floorOverlay: TileOverlay.CHECKER_MARBLE,
      cliffThreshold: 1.35,
      rimNoiseAmp: 0.22,
      chambers: [
        // Main upper circular Mind Crater
        { cx, cz, rx: 14, rz: 13, flat: 0.72 },
        // Southern keyhole entry crater pocket
        { cx, cz: cz + 21, rx: 9, rz: 9, flat: 0.72 },
      ],
      corridors: [
        { points: [[cx, cz], [cx, cz + 24]], halfW: 5.5, chanW: 3.8 },
      ],
      guaranteedWalkable: [[cx, cz, 5.0], [cx, cz + 20, 3.5], [cx, cz + 24, 3.5]],
    });
    placeRunecraftAltarCore(wb, 'mind', 'Mind Altar', 'altar_mind');
    // Extra monolithic standing obelisk ring & broken stone ruins around the monochrome crater rim!
    for (const [dx, dz] of [[-9, 0], [10, 0], [-7, -8], [8, -8], [-7, 9], [8, 9], [-4, 17], [5, 17]]) {
      safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Mind Monolith', examine: 'Resonates with silent psychic geometry.', x: cx + dx, z: cz + dz, solid: true });
    }
    for (const [dx, dz] of [[-9, 6], [10, 6], [-5, 22], [6, 22]]) addDungeonRubble(wb, cx + dx, cz + dz);
  }

  // === 14c. WATER ALTAR (`[960..1016, 796..856]`): Tranquil Cerulean Lagoon Archipelago + 12 Grassy Islets! ===
  {
    const x1 = 960, z1 = 796, x2 = 1016, z2 = 856;
    const cx = ALTAR_PORTALS.water.altarPos.x; // 988
    const cz = ALTAR_PORTALS.water.altarPos.z; // 822
    wb.registerUndergroundRect(x1, x2, z1, z2);
    wb.setWaterBasinHeight(x1, z1, x2, z2, -0.20);
    wb.sculptPlateau(x1, z1, x2, z2, -0.8, { apron: 1, mode: 'set' });
    // Flood entire 57x61 pocket dimension in tranquil cerulean WATER_RIVER!
    for (let z = z1; z <= z2; z++) {
      const row = z * 1024;
      for (let x = x1; x <= x2; x++) {
        const idx = row + x;
        wb.underlays[idx] = TileUnderlay.WATER_BED;
        wb.overlays[idx] = TileOverlay.WATER_RIVER;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] = (wb.collision[idx] & ~CollisionFlag.UNWALKABLE) | CollisionFlag.WATER;
      }
    }
    // Sculpt central star-shaped emerald altar hill (+1.6m) + southern portal islet + mossy causeway + 10 scenic archipelago islets!
    wb.sculptHill(cx, cz, 11.5, 11.5, 1.8, { mode: 'max', flatTopRatio: 0.65, falloff: 'steep' });
    wb.sculptHill(cx, cz + 22, 8.0, 7.5, 1.5, { mode: 'max', flatTopRatio: 0.65, falloff: 'steep' });
    wb.sculptRidge([[cx, cz + 5], [cx, cz + 22]], 4.0, 1.2, { mode: 'max', flatCrestRatio: 0.55, falloff: 'steep' });
    const scenicIslets: [number, number, number, number, number][] = [
      [cx - 19, cz - 14, 5.5, 4.5, 1.6], [cx + 19, cz - 14, 5.5, 4.5, 1.8],
      [cx - 21, cz + 2, 5.0, 5.5, 1.5], [cx + 21, cz + 2, 5.0, 5.5, 1.7],
      [cx - 18, cz + 17, 5.5, 4.5, 1.4], [cx + 18, cz + 17, 5.5, 4.5, 1.6],
      [cx - 12, cz - 18, 4.5, 4.0, 1.5], [cx + 12, cz - 18, 4.5, 4.0, 1.5],
      [cx - 13, cz + 25, 4.5, 4.0, 1.3], [cx + 13, cz + 25, 4.5, 4.0, 1.3],
    ];
    for (const [ix, iz, rx, rz, h] of scenicIslets) {
      wb.sculptHill(ix, iz, rx, rz, h, { mode: 'max', flatTopRatio: 0.5, falloff: 'smooth' });
    }
    // Convert every emergent dry hill tile (avgH >= 0.15m) into lush bright-green GRASS_MEADOW!
    for (let z = z1 + 1; z <= z2 - 1; z++) {
      const row = z * 1024;
      for (let x = x1 + 1; x <= x2 - 1; x++) {
        const avgH = getTileAvgHeight(wb, x, z);
        if (avgH >= 0.15) {
          const idx = row + x;
          wb.underlays[idx] = TileUnderlay.GRASS_MEADOW;
          wb.overlays[idx] = Math.hypot(x - cx, z - cz) <= 5.5 ? TileOverlay.CRYSTAL_FLOOR : TileOverlay.NONE;
          wb.overlayShapes[idx] = wb.overlays[idx] !== TileOverlay.NONE ? 1 : 0;
          wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK);
        }
      }
    }
    placeRunecraftAltarCore(wb, 'water', 'Water Altar', 'altar_water');
    // Reeds, water blooms & scenic islet trees/shrubs
    for (const [ix, iz] of scenicIslets) {
      safeDungeonProp(wb, { modelId: 'river_cattails', category: 'scenery', name: 'Lagoon reeds', examine: 'Sway gently above the cerulean water.', x: Math.round(ix), z: Math.round(iz), solid: false });
    }
    for (const [fx, fz] of [[cx - 3, cz + 14], [cx + 3, cz + 14], [cx - 7, cz + 2], [cx + 8, cz + 2]]) {
      safeDungeonProp(wb, { modelId: 'flowerbed_ring', category: 'scenery', name: 'Water-lily bloom', examine: 'Radiates tranquil hydro-magic.', x: fx, z: fz, solid: false });
    }
  }

  // === 14d. EARTH ALTAR (`[824..880, 874..934]`): Deep +5.0m Golden-Ochre Quarry Crater & +2.2m Central Earthen Dome! ===
  {
    const x1 = 824, z1 = 874, x2 = 880, z2 = 934;
    const cx = ALTAR_PORTALS.earth.altarPos.x; // 852
    const cz = ALTAR_PORTALS.earth.altarPos.z; // 900
    carveSculptedCavern(wb, {
      x1, z1, x2, z2,
      plateauH: 5.0,
      rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
      floorUnderlay: TileUnderlay.DIRT_EARTH,
      floorOverlay: TileOverlay.NONE,
      cliffThreshold: 2.6, // Allow smooth +2.2m central earthen dome mound to remain 100% walkable!
      rimNoiseAmp: 0.45,
      chambers: [
        { cx, cz: cz + 8, rx: 22, rz: 24, flat: 0.68 },
      ],
      pillars: [
        // Smooth +2.2m Central Earthen Dome Mound crowning the Earth Altar!
        { cx, cz, rx: 10.5, rz: 10.5, h: 2.2, flat: 0.55 },
      ],
      guaranteedWalkable: [[cx, cz + 20, 3.5], [cx, cz + 24, 3.5]],
    });
    // Guarantee central altar dome top & ramp are smoothly walkable and dressed with warm sandstone pavers!
    paintWalkableFloor(wb, cx - 4, cz - 4, cx + 5, cz + 5, TileUnderlay.CANYON_SANDSTONE, TileOverlay.SANDSTONE_TILE);
    wb.paintWindingRoad([[cx, cz + 5], [cx, cz + 24]], TileOverlay.DIRT_PATH, 3);
    placeRunecraftAltarCore(wb, 'earth', 'Earth Altar', 'altar_earth');
    for (const [dx, dz] of [[-12, -8], [13, -8], [-14, 4], [15, 4], [-11, 16], [12, 16]]) {
      addCaveColumn(wb, cx + dx, cz + dz, 'Monolithic ochre stone');
    }
    for (const [dx, dz] of [[-8, 12], [9, 12], [-9, -10], [10, -10]]) addStalagmite(wb, cx + dx, cz + dz);
  }

  // === 14e. FIRE ALTAR (`[892..948, 874..934]`): Blistering Molten Lava Sea + +5.5m Obsidian Crags & Causeway! ===
  {
    const x1 = 892, z1 = 874, x2 = 948, z2 = 934;
    const cx = ALTAR_PORTALS.fire.altarPos.x; // 920
    const cz = ALTAR_PORTALS.fire.altarPos.z; // 900
    wb.registerUndergroundRect(x1, x2, z1, z2);
    wb.sculptPlateau(x1, z1, x2, z2, -0.8, { apron: 1, mode: 'set' });
    // Flood entire rect in recessed glowing molten LAVA!
    for (let z = z1; z <= z2; z++) {
      const row = z * 1024;
      for (let x = x1; x <= x2; x++) {
        const idx = row + x;
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.LAVA;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] = (wb.collision[idx] & ~CollisionFlag.WATER) | CollisionFlag.UNWALKABLE;
      }
    }
    // Sculpt outer jagged +5.5m volcanic obsidian crag peaks surrounding the molten caldera!
    for (const [px, pz, rx, rz] of [
      [x1 + 7, z1 + 8, 8, 8], [x2 - 7, z1 + 8, 8, 8],
      [x1 + 6, cz + 6, 7, 10], [x2 - 6, cz + 6, 7, 10],
      [x1 + 8, z2 - 8, 9, 8], [x2 - 8, z2 - 8, 9, 8],
      [cx, z1 + 6, 10, 6],
    ]) {
      wb.sculptHill(px, pz, rx, rz, 5.5, { mode: 'max', flatTopRatio: 0.3, falloff: 'steep' });
    }
    // Raise central volcanic mesa (+1.2m), southern arrival islet (+0.8m) & narrow basalt causeway!
    wb.sculptHill(cx, cz, 10.5, 10.5, 1.2, { mode: 'max', flatTopRatio: 0.68, falloff: 'steep' });
    wb.sculptHill(cx, cz + 22, 6.8, 6.5, 0.9, { mode: 'max', flatTopRatio: 0.65, falloff: 'steep' });
    wb.sculptRidge([[cx, cz + 4], [cx, cz + 22]], 3.6, 0.85, { mode: 'max', flatCrestRatio: 0.55, falloff: 'steep' });
    for (let z = z1 + 1; z <= z2 - 1; z++) {
      const row = z * 1024;
      for (let x = x1 + 1; x <= x2 - 1; x++) {
        const avgH = getTileAvgHeight(wb, x, z);
        const idx = row + x;
        if (avgH >= 2.2) {
          // Outer impassable volcanic obsidian crags
          wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
          wb.overlays[idx] = TileOverlay.NONE;
          wb.overlayShapes[idx] = 0;
          wb.collision[idx] |= CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK;
        } else if (avgH >= 0.25) {
          // Walkable central basalt altar mesa & causeway
          wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
          wb.overlays[idx] = TileOverlay.CAVE_FLOOR;
          wb.overlayShapes[idx] = 1;
          wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE | CollisionFlag.PROJECTILE_BLOCK);
        }
      }
    }
    placeRunecraftAltarCore(wb, 'fire', 'Fire Altar', 'altar_fire');
    for (const [dx, dz] of [[-7, -2], [8, -2], [-7, 4], [8, 4]]) {
      addTzhaarVein(wb, cx + dx, cz + dz);
    }
    for (const [dx, dz] of [[-3, 13], [4, 13], [-4, 21], [5, 21]]) {
      safeDungeonProp(wb, { modelId: 'volcano_crater_vent', category: 'scenery', name: 'Molten fire vent', examine: 'Radiates blistering volcanic heat.', x: cx + dx, z: cz + dz, solid: true });
    }
    for (const [dx, dz] of [[-6, 19], [7, 19], [-6, -7], [7, -7]]) {
      safeDungeonProp(wb, { modelId: 'tree_dead', category: 'scenery', name: 'Charred volcanic tree', examine: 'Twisted blackened timber scorched by magma.', x: cx + dx, z: cz + dz, solid: true });
    }
  }

  // === 14f. BODY ALTAR (`[960..1016, 874..934]`): Anatomical Heart-Shaped Veined Crimson Crater! ===
  {
    const x1 = 960, z1 = 874, x2 = 1016, z2 = 934;
    const cx = ALTAR_PORTALS.body.altarPos.x; // 988
    const cz = ALTAR_PORTALS.body.altarPos.z; // 900
    // Carve unmistakable stylized HEART silhouette (twin rounded upper lobes + tapered lower heart apex!)
    carveSculptedCavern(wb, {
      x1, z1, x2, z2,
      plateauH: 4.0,
      rimUnderlay: TileUnderlay.MORYTANIA_TURF,
      floorUnderlay: TileUnderlay.VOLCANO_ROCK,
      floorOverlay: TileOverlay.CAVE_FLOOR,
      cliffThreshold: 1.35,
      rimNoiseAmp: 0.30,
      chambers: [
        // Twin upper lobes of the heart
        { cx: cx - 8, cz: cz - 1, rx: 11.5, rz: 11.5, flat: 0.65 },
        { cx: cx + 8, cz: cz - 1, rx: 11.5, rz: 11.5, flat: 0.65 },
        // Central ventricular basin
        { cx, cz: cz + 7, rx: 13.5, rz: 11.0, flat: 0.68 },
        // Tapered southern apex of the heart holding the arrival/exit portal!
        { cx, cz: cz + 19, rx: 8.5, rz: 9.5, flat: 0.68 },
      ],
      pillars: [
        // Iconic top-center cleft notch defining the twin heart lobes!
        { cx, cz: cz - 13, rx: 4.5, rz: 5.5, h: 4.4, flat: 0.4 },
      ],
      guaranteedWalkable: [[cx, cz, 5.5], [cx, cz + 20, 3.5], [cx, cz + 24, 3.5]],
    });
    // Branching crimson blood-vessel veins radiating across the heart floor!
    wb.paintWindingRoad([[cx, cz + 24], [cx, cz + 6], [cx - 9, cz - 1]], TileOverlay.RED_CARPET, 2);
    wb.paintWindingRoad([[cx, cz + 6], [cx + 9, cz - 1]], TileOverlay.RED_CARPET, 2);
    wb.paintWindingRoad([[cx - 10, cz + 7], [cx, cz + 11], [cx + 10, cz + 7]], TileOverlay.RED_CARPET, 1);
    placeRunecraftAltarCore(wb, 'body', 'Body Altar', 'altar_body');
    for (const [dx, dz] of [[-12, -2], [13, -2], [-9, 10], [10, 10]]) {
      addCandelabra(wb, cx + dx, cz + dz, 'Pulse resonance brazier');
    }
  }
}

/** 15. Wave 4 Bonus Realm 1: King Black Dragon Lair (`x: 820..862, z: 942..976`) — Intimate 26x26 Recessed -5.0m Scorched Crater Bowl + 4 Corner Lava Pockets (ZERO box walls!) */
function buildKbdLair(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 820,
    z1: 942,
    x2: 862,
    z2: 976,
    plateauH: 5.0,
    rimUnderlay: TileUnderlay.DIRT_EARTH,
    floorUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.45,
    chambers: [
      // Intimate 26x26 scorched dark-ochre crater bowl!
      { cx: 841, cz: 959, rx: 16.5, rz: 15.5, flat: 0.72 },
    ],
    guaranteedWalkable: [
      [841, 954, 4.0], // KBD center + clear LOS lane down to 841,959
      [841, 959, 4.0],
      [841, 970, 3.0], [841, 972, 3.0], // Entry & Escape Lever!
    ],
  });

  // ONLY 4 small bubbling corner lava pockets (~40 tiles total — NOT an oversized moat!)
  setRecessedLavaPool(wb, 829, 949, 2.2, 2.0, -0.8);
  setRecessedLavaPool(wb, 853, 949, 2.2, 2.0, -0.8);
  setRecessedLavaPool(wb, 829, 969, 2.2, 2.0, -0.8);
  setRecessedLavaPool(wb, 853, 969, 2.2, 2.0, -0.8);

  // Entry stone threshold + Escape Lever back to Wilderness Lava Maze
  paintWalkableFloor(wb, 839, 969, 843, 973, TileUnderlay.VOLCANO_ROCK, TileOverlay.CASTLE_FLAGSTONE);
  wb.addProp({
    modelId: 'kbd_lever',
    category: 'lever',
    name: 'King Black Dragon Lever',
    examine: 'Pull to escape back to the Wilderness Lava Maze!',
    x: DUNGEON_PORTALS.kbdLair.leverOut.x,
    z: DUNGEON_PORTALS.kbdLair.leverOut.z,
    solid: false,
    actions: ['Pull', 'Examine'],
    questTag: 'kbd_lever_out',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.kbdLair.leverOut.x,
      fromZ: DUNGEON_PORTALS.kbdLair.leverOut.z,
      portalDest: DUNGEON_PORTALS.kbdLair.surfaceLavaMazeExit,
    },
  });

  // Scorched bone clusters, volcanic fumaroles & subtle ember torches (keeping central KBD LOS 100% open!)
  for (const [vx, vz] of [[832, 954], [850, 954], [832, 964], [850, 964]]) {
    safeDungeonProp(wb, { modelId: 'volcano_crater_vent', category: 'scenery', name: 'Dragonfire fumarole', examine: 'Billows acrid sulfurous heat.', x: vx, z: vz, solid: true });
  }
  for (const [tx, tz] of [[838, 972], [844, 972], [829, 959], [853, 959], [841, 946]]) addTorch(wb, tx, tz);
  for (const [bx, bz] of [[836, 952], [846, 952], [836, 964], [846, 964], [833, 959], [849, 959]]) addBonePile(wb, bx, bz);
  wb.addGroundSpawn('dragon_bones', 837, 959, 0, 1, 180);
  wb.addGroundSpawn('coins', 845, 960, 0, 500, 150);
  wb.addGroundSpawn('bones', 841, 963, 0, 1, 90);
}

/** 16. Wave 4 Bonus Realm 2: Falador Giant Mole Lair (`x: 870..944, z: 942..976`) — +4.5m Sculpted Olive-Tan Earthen Burrow Labyrinth! */
function buildGiantMoleLair(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 870,
    z1: 942,
    x2: 944,
    z2: 976,
    plateauH: 4.5,
    rimUnderlay: TileUnderlay.DIRT_EARTH,
    floorUnderlay: TileUnderlay.DIRT_EARTH,
    floorOverlay: TileOverlay.DIRT_PATH,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.40,
    chambers: [
      // All 5 Iconic Giant Mole Burrow Chambers!
      { cx: 907, cz: 954, rx: 13, rz: 10, flat: 0.72 }, // Center + Rope
      { cx: 882, cz: 950, rx: 10, rz: 7, flat: 0.72 },  // NW Chamber
      { cx: 932, cz: 950, rx: 10, rz: 7, flat: 0.72 },  // NE Chamber
      { cx: 882, cz: 968, rx: 10, rz: 7, flat: 0.72 },  // SW Chamber
      { cx: 932, cz: 968, rx: 10, rz: 7, flat: 0.72 },  // SE Chamber
    ],
    corridors: [
      // Organic looping subterranean dirt tunnels encircling central earthen burrow islands!
      { points: [[882, 950], [907, 949], [932, 950], [932, 968], [907, 968], [882, 968], [882, 950]], halfW: 5.0, chanW: 3.2 },
      { points: [[907, 949], [907, 968]], halfW: 5.2, chanW: 3.4 },
    ],
    pillars: [
      // 4 Organic Earthen Burrow Islands separating the loops!
      { cx: 894, cz: 958, rx: 4.2, rz: 4.2, h: 4.6, flat: 0.4 },
      { cx: 920, cz: 958, rx: 4.2, rz: 4.2, h: 4.6, flat: 0.4 },
    ],
    guaranteedWalkable: [
      [907, 959, 3.0], [907, 957, 3.0],
      [907, 949, 3.5], [882, 950, 3.5], [932, 950, 3.5], [882, 968, 3.5], [932, 968, 3.5],
      [878, 966, 2.5], [936, 952, 2.5],
    ],
  });

  // Central Entry Chamber Rope Exit back up to Falador Park!
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Exit Rope',
    examine: 'Climb back up into sunny Falador Park!',
    x: DUNGEON_PORTALS.giantMoleLair.ropeUp.x,
    z: DUNGEON_PORTALS.giantMoleLair.ropeUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.giantMoleLair.ropeUp.x,
      fromZ: DUNGEON_PORTALS.giantMoleLair.ropeUp.z,
      upDest: DUNGEON_PORTALS.giantMoleLair.surfaceFaladorParkExit,
    },
  });

  // Lantern fires, scattered Mole Burrow Mounds, Falador Park Oak Roots & Cave Toadstools!
  for (const [lx, lz] of [[903, 957], [911, 957], [880, 947], [934, 947], [880, 971], [934, 971]]) {
    safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Cavern lantern brazier', examine: 'Casts warm golden light across the mole tunnels.', x: lx, z: lz, solid: true });
  }
  for (const [mx, mz] of [[885, 948], [929, 948], [885, 970], [929, 970], [901, 952], [913, 952]]) {
    wb.addProp({ modelId: 'mole_hill', category: 'mole_hill', name: 'Mole burrow', examine: 'Freshly clawed earth — the Giant Mole burrows between these tunnels!', x: mx, z: mz, solid: false, actions: ['Examine'] });
  }
  for (const [rx, rz] of [[882, 956], [932, 956], [882, 962], [932, 962]]) {
    safeDungeonProp(wb, { modelId: 'fallen_log', category: 'scenery', name: 'Subterranean Falador oak root', examine: 'Thick root piercing down from Falador Park above.', x: rx, z: rz, solid: true });
  }
  for (const [fx, fz] of [[877, 952], [937, 952], [877, 966], [937, 966], [901, 968], [913, 968]]) {
    safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Cave toadstool', examine: 'Thrives in damp subterranean soil.', x: fx, z: fz, solid: false });
  }
  for (const [tx, tz] of [[888, 952], [926, 952], [888, 966], [926, 966], [902, 965], [912, 965]]) addTorch(wb, tx, tz);
}

/** 17. Wave 4 Bonus Realm 3: Zanaris — Moonlit Cyan-Teal Fairy City (`x: 952..1018, z: 942..976`) — +4.5m Glowing Lunar Hills, Cosmic Crop Circle & Fairy Ring! */
function buildZanarisGlade(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 952,
    z1: 942,
    x2: 1018,
    z2: 976,
    plateauH: 4.5,
    rimUnderlay: TileUnderlay.ICE_GROUND,
    floorUnderlay: TileUnderlay.ELVEN_GRASS,
    floorOverlay: TileOverlay.NONE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.35,
    chambers: [
      { cx: 985, cz: 959, rx: 31, rz: 15.5, flat: 0.78 },
    ],
    guaranteedWalkable: [
      [960, 960, 3.0], [958, 960, 3.0], [984, 958, 4.0],
      [970, 948, 3.5], [969, 946, 2.5], [971, 946, 2.5],
      [995, 966, 4.0], [1008, 951, 4.0], [1004, 954, 3.0],
    ],
  });

  // Winding warm brown dirt fairy lanes + silver-marble terrace under White-Stucco Bank & Fairy Ring!
  wb.paintWindingRoad([[958, 960], [972, 958], [984, 958], [996, 964], [1006, 953]], TileOverlay.DIRT_PATH, 3);
  wb.paintWindingRoad([[970, 958], [970, 948]], TileOverlay.DIRT_PATH, 3);
  paintWalkableFloor(wb, 966, 945, 974, 950, TileUnderlay.ELVEN_GRASS, TileOverlay.WHITE_LIMESTONE);
  paintWalkableFloor(wb, 981, 955, 987, 961, TileUnderlay.ICE_GROUND, TileOverlay.CRYSTAL_FLOOR);

  // Shimmering Moonlit Pool in South-West Glade
  wb.setWaterBasinHeight(962, 965, 974, 974, -0.25);
  wb.setWaterEllipse(967, 969, 3.8, 2.6, TileOverlay.WATER_RIVER, TileUnderlay.ELVEN_GRASS);

  // Iconic Central Oval Fenced Cosmic Wheat-Field (Puro-Puro Crop Circle: 976..982, 964..968)!
  paintWalkableFloor(wb, 976, 964, 982, 968, TileUnderlay.SOIL_FARM, TileOverlay.NONE);
  wb.addFencePen(976, 964, 982, 968, {
    kind: 'wall_fence',
    gate: { x: 979, z: 964, edge: 'N', kind: 'gate_wood' },
  });
  for (const [wx, wz] of [[977, 965], [979, 966], [981, 965], [977, 967], [981, 967]]) {
    safeDungeonProp(wb, { modelId: 'wheat', category: 'scenery', name: 'Cosmic Zanaris wheat', examine: 'Sways in mysterious Puro-Puro crop circles!', x: wx, z: wz, solid: false });
  }

  // White-Stucco Bank Wall Backing behind Zanaris Bank Booths (`968..972, 945`)
  for (let x = 968; x <= 972; x++) wb.addWall(0, x, 945, 'N', 'wall_falador_white', 0);
  wb.addWall(0, 968, 945, 'W', 'wall_falador_white', 0);
  wb.addWall(0, 968, 946, 'W', 'wall_falador_white', 0);
  wb.addWall(0, 972, 945, 'E', 'wall_falador_white', 0);
  wb.addWall(0, 972, 946, 'E', 'wall_falador_white', 0);

  // Return Portal back to Lumbridge Swamp Zanaris Shed!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Zanaris Portal Shed',
    examine: 'Step through the shimmering rift back to Lumbridge Swamp.',
    x: DUNGEON_PORTALS.zanarisGlade.shedExit.x,
    z: DUNGEON_PORTALS.zanarisGlade.shedExit.z,
    solid: false,
    actions: ['Enter', 'Use', 'Examine'],
    questTag: 'zanaris_exit_portal',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.zanarisGlade.shedExit.x,
      fromZ: DUNGEON_PORTALS.zanarisGlade.shedExit.z,
      portalDest: DUNGEON_PORTALS.zanarisGlade.surfaceZanarisShedExit,
    },
  });

  // Glowing Centerpiece Fairy Mushroom Ring!
  wb.addProp({
    modelId: 'fairy_mushroom_ring',
    category: 'fairy_ring',
    name: 'Fairy Ring (Zanaris)',
    examine: 'An ancient luminous circle of moonlit toadstools pulsing with fairy magic!',
    x: 983,
    z: 957,
    width: 3,
    depth: 3,
    solid: false,
    actions: ['Use', 'Configure', 'Examine'],
    questTag: 'zanaris_fairy_ring',
  });

  // Zanaris Bank Booths, Moonlit Fountain, Dragon Market & Sacred Dramen Tree!
  wb.addProp({ modelId: 'bank_booth', category: 'bank_booth', name: 'Zanaris Bank Booth', examine: 'Managed by cheerful lunar bankers.', x: 969, z: 947, solid: true, actions: ['Bank', 'Examine'] });
  wb.addProp({ modelId: 'bank_booth', category: 'bank_booth', name: 'Zanaris Bank Booth', examine: 'Managed by cheerful lunar bankers.', x: 971, z: 947, solid: true, actions: ['Bank', 'Examine'] });
  safeDungeonProp(wb, { modelId: 'castle_fountain', category: 'fountain', name: 'Moonlit Fairy Fountain', examine: 'Sparkles with starlight.', x: 958, z: 948, width: 3, depth: 3, solid: true, actions: ['Fill-bucket', 'Examine'] });
  safeDungeonProp(wb, { modelId: 'bazaar_tent_striped', category: 'scenery', name: 'Zanaris Dragon Market Pavilion', examine: 'Rare Dragon weapons forged on the moon of Zanaris!', x: 999, z: 967, width: 3, depth: 3, solid: true });
  wb.addProp({ modelId: 'shop_counter_wood', category: 'scenery', name: 'Dragon Weaponry Counter', examine: 'Displays gleaming crimson Dragon Longswords, Daggers and Battleaxes.', x: 995, z: 968, width: 2, depth: 1, solid: true });
  wb.addProp({
    modelId: 'dramen_tree',
    category: 'tree',
    name: 'Dramen Tree',
    examine: 'A pale, gnarled spirit tree — chop a Dramen branch to carve a Dramen Staff!',
    x: DUNGEON_PORTALS.zanarisGlade.dramenTreePos.x,
    z: DUNGEON_PORTALS.zanarisGlade.dramenTreePos.z,
    width: 2,
    depth: 2,
    solid: true,
    actions: ['Chop-down', 'Examine'],
    questTag: 'dramen_tree',
  });

  // Gnarled Fairy Trees, Red-Spotted Toadstools, Lunar Obelisks & Moonpetal Blooms!
  for (const [tx, tz] of [[958, 966], [984, 947], [998, 947], [1011, 962], [990, 970]]) {
    safeDungeonProp(wb, { modelId: 'tree_dead', category: 'scenery', name: 'Gnarled Fairy Tree', examine: 'Twisted dark timber draped in lunar toadstools.', x: tx, z: tz, solid: true });
  }
  for (const [ox, oz] of [[978, 953], [990, 953], [978, 962], [990, 962]]) {
    safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Lunar Obelisk', examine: 'Radiates cool silvery moonlight.', x: ox, z: oz, solid: true });
  }
  for (const [mx, mz] of [[962, 954], [964, 964], [982, 948], [994, 948], [1006, 947], [1012, 958], [986, 970], [974, 961]]) {
    safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Glowing Zanaris toadstool', examine: 'Softly luminescent.', x: mx, z: mz, solid: false });
  }
  for (const [cx, cz] of [[966, 952], [974, 952], [979, 957], [989, 957], [994, 962], [1003, 962]]) addCandelabra(wb, cx, cz, 'Silver Fairy Lantern');
}

/** 18. Wave 4 Bonus Realm 4: Taverley Dungeon (`x: 820..926, z: 982..1016`) — +5.5m Ochre Sandstone Canyon, Chaos Druid Oval, Curving Blue Dragon Island & SE Lava Bridge! */
function buildTaverleyDungeon(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 820,
    z1: 982,
    x2: 926,
    z2: 1016,
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.CANYON_SANDSTONE,
    floorUnderlay: TileUnderlay.DIRT_EARTH,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.45,
    chambers: [
      // Wing 1: West Chaos Druids & Cauldron of Thunder Stone Oval
      { cx: 834, cz: 999, rx: 12, rz: 14, flat: 0.75 },
      // Wing 2: Curving Blue Dragons Canyon around Central Sandstone Island!
      { cx: 861, cz: 999, rx: 14, rz: 14, flat: 0.72 },
      // Wing 3: Hellhounds Cavern
      { cx: 888, cz: 999, rx: 13, rz: 14, flat: 0.72 },
      // Wing 4: SE Black Demons Volcanic Lava Lake Chamber
      { cx: 913, cz: 999, rx: 11, rz: 14, flat: 0.72 },
    ],
    corridors: [
      { points: [[826, 998], [848, 999], [875, 999], [901, 999], [918, 999]], halfW: 5.0, chanW: 3.4 },
    ],
    pillars: [
      // Iconic Central Sandstone Ridge Island inside Blue Dragons Canyon (`859..863, 996..1000`)!
      { cx: 861, cz: 998, rx: 3.2, rz: 3.2, h: 5.2, flat: 0.4 },
      // Organic rock necks separating wings
      { cx: 847, cz: 988, rx: 3.0, rz: 6.5, h: 5.4, flat: 0.4 },
      { cx: 847, cz: 1010, rx: 3.0, rz: 6.5, h: 5.4, flat: 0.4 },
      { cx: 875, cz: 988, rx: 3.0, rz: 6.5, h: 5.4, flat: 0.4 },
      { cx: 875, cz: 1010, rx: 3.0, rz: 6.5, h: 5.4, flat: 0.4 },
    ],
    guaranteedWalkable: [
      [826, 998, 3.0], [828, 998, 3.0], [836, 990, 3.5],
      [834, 994, 2.5], [840, 994, 2.5], [832, 1006, 2.5], [842, 1008, 2.5],
      [854, 988, 2.5], [866, 988, 2.5], [854, 1004, 2.5], [866, 1008, 2.5],
      [882, 994, 2.5], [892, 990, 2.5], [884, 1006, 2.5], [894, 1004, 2.5],
      [901, 999, 3.5], [912, 990, 2.5], [918, 999, 3.0], [912, 1008, 2.5],
    ],
  });

  // Wing-specific floors: West stone brick oval, Blue Dragon slate/ochre, SE Recessed Lava Lake + Arched Iron/Stone Bridge!
  paintWalkableFloor(wb, 823, 986, 845, 1012, TileUnderlay.DUNGEON_STONE, TileOverlay.CASTLE_FLAGSTONE);
  paintWalkableFloor(wb, 850, 986, 872, 1012, TileUnderlay.DIRT_EARTH, TileOverlay.NONE);
  paintWalkableFloor(wb, 877, 986, 899, 1012, TileUnderlay.VOLCANO_ROCK, TileOverlay.CAVE_FLOOR);
  paintWalkableFloor(wb, 902, 986, 923, 1012, TileUnderlay.VOLCANO_ROCK, TileOverlay.CASTLE_FLAGSTONE);

  // Iconic SE Lava Lake at x=898..905 bridged by an Arched Stone/Iron Bridge (`paintBridge`) into Black Demons!
  setRecessedLavaPool(wb, 902, 991, 3.0, 4.2, -1.0);
  setRecessedLavaPool(wb, 902, 1007, 3.0, 4.2, -1.0);
  wb.paintBridge(898, 999, 906, 999, TileOverlay.CASTLE_FLAGSTONE, 3);
  setRecessedLavaPool(wb, 921, 987, 2.2, 2.2, -1.0);
  setRecessedLavaPool(wb, 921, 1011, 2.2, 2.2, -1.0);

  // Wing 1: Ladder back up to Taverley + Cauldron of Thunder (`Druidic Ritual`!)
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Taverley Dungeon Ladder',
    examine: 'Climbs back up to the Taverley lake shore.',
    x: DUNGEON_PORTALS.taverleyDungeon.ladderUp.x,
    z: DUNGEON_PORTALS.taverleyDungeon.ladderUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.taverleyDungeon.ladderUp.x,
      fromZ: DUNGEON_PORTALS.taverleyDungeon.ladderUp.z,
      upDest: DUNGEON_PORTALS.taverleyDungeon.surfaceTaverleyExit,
    },
  });
  wb.addProp({
    modelId: 'cauldron_witch',
    category: 'scenery',
    name: 'Cauldron of Thunder',
    examine: 'Crackles with Druidic lightning — dip raw meats here for Druidic Ritual!',
    x: DUNGEON_PORTALS.taverleyDungeon.cauldronOfThunder.x,
    z: DUNGEON_PORTALS.taverleyDungeon.cauldronOfThunder.z,
    solid: true,
    actions: ['Dip', 'Examine'],
    questTag: 'cauldron_of_thunder',
  });
  safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Druidic Conduit', examine: 'Channels storm energy into the Cauldron of Thunder.', x: 833, z: 988, solid: true });
  safeDungeonProp(wb, { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Druidic Conduit', examine: 'Channels storm energy into the Cauldron of Thunder.', x: 839, z: 988, solid: true });

  // Tall Cave Columns, Blue Dragon Safespots, Hellhound Vents & Demon Braziers!
  for (const [cx, cz] of [[830, 992], [842, 1002], [852, 994], [870, 1002], [880, 990], [894, 1008], [908, 992], [908, 1006]]) {
    addCaveColumn(wb, cx, cz, 'Taverley cavern column');
  }
  wb.addGroundSpawn('dragon_bones', 861, 1003, 0, 1, 180);
  safeDungeonProp(wb, { modelId: 'volcano_crater_vent', category: 'scenery', name: 'Hellhound vent', examine: 'Smells of brimstone and singed fur.', x: 882, z: 987, solid: true });
  safeDungeonProp(wb, { modelId: 'volcano_crater_vent', category: 'scenery', name: 'Hellhound vent', examine: 'Smells of brimstone and singed fur.', x: 894, z: 1011, solid: true });
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'Demonic brazier', examine: 'Burns with unnatural crimson flame.', x: 914, z: 999, solid: true });
  for (const [bx, bz] of [[880, 998], [890, 996], [888, 1008], [856, 996], [868, 994], [910, 996], [916, 1006]]) addBonePile(wb, bx, bz);
  for (const [tx, tz] of [[825, 995], [844, 996], [853, 996], [871, 996], [880, 996], [896, 996], [907, 996], [834, 1002], [862, 1006]]) addTorch(wb, tx, tz);
}

/** 19. Wave 4 Bonus Realm 5: Ancient 6-Tomb Barrows Crypt & Reward Tunnel (`x: 934..1018, z: 982..1016`) — 6 Separated Recessed Burgundy Tombs + Stepped Plinths! */
function buildBarrowsCrypt(wb: WorldBuilder): void {
  // 6 compact separated sunken tombs buffered by +3.0m VOID_BLACK dividers + tight 3-tile subterranean crypt passages!
  buildRecessedMasonryDungeon(wb, {
    x1: 934,
    z1: 982,
    x2: 1018,
    z2: 1016,
    plateauH: 3.0,
    plateauUnderlay: TileUnderlay.VOID_BLACK,
    defaultUnderlay: TileUnderlay.MORYTANIA_TURF,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_gothic',
    rooms: [
      // West Entry Stair Landing (`938..946, 996..1002`)
      { x1: 938, z1: 996, x2: 946, z2: 1002 },
      // Narrow Vaulted East-West Catacomb Spine linking Entry -> 6 Tombs -> Central Reward Chest Room!
      { x1: 946, z1: 998, x2: 1002, z2: 1000 },
      // Central Reward Chest Vault (`972..984, 995..1003`)
      { x1: 972, z1: 995, x2: 984, z2: 1003, overlay: TileOverlay.RED_CARPET },
      // 3 Compact Separated North Tombs (Dharok, Ahrim, Karil) + 2-tile entry throats
      { x1: 951, z1: 984, x2: 963, z2: 992 }, { x1: 956, z1: 992, x2: 958, z2: 998 },
      { x1: 972, z1: 984, x2: 984, z2: 992 }, { x1: 977, z1: 992, x2: 979, z2: 995 },
      { x1: 993, z1: 984, x2: 1005, z2: 992 }, { x1: 998, z1: 992, x2: 1000, z2: 998 },
      // 3 Compact Separated South Tombs (Verac, Torag, Guthan) + 2-tile entry throats
      { x1: 951, z1: 1006, x2: 963, z2: 1014 }, { x1: 956, z1: 1000, x2: 958, z2: 1006 },
      { x1: 972, z1: 1006, x2: 984, z2: 1014 }, { x1: 977, z1: 1003, x2: 979, z2: 1006 },
      { x1: 993, z1: 1006, x2: 1005, z2: 1014 }, { x1: 998, z1: 1000, x2: 1000, z2: 1006 },
    ],
  });

  // Entry Stairs back up to Paterdomus / Morytania border
  wb.addProp({
    modelId: 'spiral_stairs',
    category: 'stairs',
    name: 'Crypt Exit Stairs',
    examine: 'Ascends back up to the Paterdomus River Salve bridge.',
    x: DUNGEON_PORTALS.barrowsCrypt.stairsUp.x,
    z: DUNGEON_PORTALS.barrowsCrypt.stairsUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'stairs_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.barrowsCrypt.stairsUp.x,
      fromZ: DUNGEON_PORTALS.barrowsCrypt.stairsUp.z,
      upDest: DUNGEON_PORTALS.barrowsCrypt.surfacePaterdomusExit,
    },
  });

  // Central Barrows Reward Chest (`978, 999`) framed by gothic columns & eerie braziers!
  wb.addProp({
    modelId: 'stronghold_chest',
    category: 'barrows_chest',
    name: 'Barrows Reward Chest',
    examine: 'Defeat the six Barrows Brothers and search this chest for legendary Barrows armour & weapons!',
    x: DUNGEON_PORTALS.barrowsCrypt.rewardChestPos.x,
    z: DUNGEON_PORTALS.barrowsCrypt.rewardChestPos.z,
    solid: true,
    actions: ['Search', 'Open', 'Examine'],
    questTag: 'barrows_reward_chest',
  });
  for (const [px, pz] of [[974, 996], [982, 996], [974, 1002], [982, 1002]]) addPillar(wb, px, pz, 'Barrows vault pillar');
  addCandelabra(wb, 974, 999, 'Barrows reward candelabra');
  addCandelabra(wb, 982, 999, 'Barrows reward candelabra');

  // All 6 Barrows Sarcophagi atop Stepped +0.35m Stone Plinths + Crimson Crypt Drapes & Candelabras!
  const tombs: readonly { id: string; label: string; x: number; z: number }[] = [
    { id: 'dharok', label: "Dharok's Sarcophagus", x: 957, z: 986 },
    { id: 'ahrim', label: "Ahrim's Sarcophagus", x: 978, z: 986 },
    { id: 'karil', label: "Karil's Sarcophagus", x: 999, z: 986 },
    { id: 'verac', label: "Verac's Sarcophagus", x: 957, z: 1012 },
    { id: 'torag', label: "Torag's Sarcophagus", x: 978, z: 1012 },
    { id: 'guthan', label: "Guthan's Sarcophagus", x: 999, z: 1012 },
  ];
  for (const t of tombs) {
    // Stepped +0.35m stone sarcophagus plinth (keeping brother NPC spawn tile at z=989 / 1009 flat 0.0m!)
    wb.sculptPlateau(t.x - 1, t.z - 1, t.x + 2, t.z + 1, 0.35, { apron: 1, mode: 'set' });
    paintWalkableFloor(wb, t.x - 1, t.z - 1, t.x + 2, t.z + 1, TileUnderlay.DUNGEON_STONE, TileOverlay.MARBLE_GE);
    wb.addProp({
      modelId: 'barrows_sarcophagus',
      category: 'sarcophagus',
      name: t.label,
      examine: `Ancient stone tomb of ${t.label.split("'")[0]} the Barrows Brother.`,
      x: t.x,
      z: t.z,
      width: 2,
      depth: 1,
      solid: true,
      actions: ['Search', 'Examine'],
      questTag: `barrows_sarcophagus_${t.id}`,
    });
    // Burgundy/crimson tomb wall drapes & eerie crypt candelabras
    addCrimsonDrape(wb, t.x - 6, t.z, 1);
    addCrimsonDrape(wb, t.x + 6, t.z, 3);
    addCandelabra(wb, t.x - 3, t.z < 995 ? 985 : 1013, 'Barrows tomb candelabra');
    addCandelabra(wb, t.x + 4, t.z < 995 ? 985 : 1013, 'Barrows tomb candelabra');
    addBonePile(wb, t.x - 4, t.z < 995 ? 990 : 1008);
  }
  wb.addGroundSpawn('death_rune', 976, 999, 0, 12, 180);
  wb.addGroundSpawn('chaos_rune', 980, 999, 0, 25, 180);
}

/** 20. Wave 6 Endgame Realm 1: TzHaar Fight Cave (`x: 24..88, z: 18..72`, void `2..114, 2..94`) — +5.5m Obsidian Magma-Vein Cliffs + Boot-Shaped Italy Rock! */
function buildTzhaarFightCave(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 24,
    z1: 18,
    x2: 88,
    z2: 72,
    voidRect: [2, 2, 114, 94],
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.55,
    chambers: [
      // Open Crescent Fight Cave Boss Arena + South TzHaar Obsidian Plaza
      { cx: 56, cz: 42, rx: 28, rz: 21, flat: 0.76 },
      { cx: 56, cz: 64, rx: 18, rz: 8, flat: 0.78 },
    ],
    corridors: [
      { points: [[56, 36], [56, 68]], halfW: 8.5, chanW: 6.0 },
    ],
    pillars: [
      // Sculpted +5.0m Boot-Shaped "Italy Rock" (SE-mid) & "Long Rock" (West-mid) obsidian safespots!
      { cx: 70, cz: 46, rx: 3.6, rz: 4.2, h: 5.0, flat: 0.45 },
      { cx: 66, cz: 49, rx: 3.0, rz: 2.8, h: 4.8, flat: 0.40 },
      { cx: 41, cz: 46, rx: 3.5, rz: 3.5, h: 5.0, flat: 0.45 },
    ],
    guaranteedWalkable: [
      [56, 36, 5.0], [56, 42, 5.0], // TzTok-Jad boss & clear LOS corridor!
      [56, 64, 4.0], [56, 68, 3.5], [46, 65, 4.0],
    ],
  });

  // Recessed Glowing Magma Caldera Pools rimming the Obsidian Fight Cave walls!
  setRecessedLavaPool(wb, 31, 25, 4.2, 4.0, -1.0);
  setRecessedLavaPool(wb, 81, 25, 4.2, 4.0, -1.0);
  setRecessedLavaPool(wb, 31, 63, 4.0, 3.5, -1.0);
  setRecessedLavaPool(wb, 81, 63, 4.0, 3.5, -1.0);

  // South Entry Obsidian Plaza + Exit Rift back to Karamja Volcano!
  paintWalkableFloor(wb, 44, 61, 66, 69, TileUnderlay.VOLCANO_ROCK, TileOverlay.CASTLE_FLAGSTONE);
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'TzHaar Fight Cave Exit',
    examine: 'Step through the volcanic rift back up to Karamja Volcano.',
    x: DUNGEON_PORTALS.tzhaarFightCave.exitPortal.x,
    z: DUNGEON_PORTALS.tzhaarFightCave.exitPortal.z,
    solid: false,
    actions: ['Exit', 'Use', 'Examine'],
    questTag: 'tzhaar_fight_cave_exit',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.tzhaarFightCave.exitPortal.x,
      fromZ: DUNGEON_PORTALS.tzhaarFightCave.exitPortal.z,
      portalDest: DUNGEON_PORTALS.tzhaarFightCave.surfaceKaramjaVolcanoExit,
    },
  });

  // TzHaar Obsidian Market Alcove
  safeDungeonProp(wb, { modelId: 'shop_counter_wood', category: 'scenery', name: 'TzHaar Obsidian Counter', examine: 'Trades volcanic Obsidian weaponry and Onyx gems for Tokkul or coins!', x: 46, z: 67, width: 2, depth: 1, solid: true });
  safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'Obsidian Weapon Rack', examine: 'Razor-sharp volcanic black glass blades and shields.', x: 44, z: 65, solid: true });
  safeDungeonProp(wb, { modelId: 'campfire', category: 'scenery', name: 'TzHaar Forge Brazier', examine: 'Molten volcanic coals glow fiercely.', x: 50, z: 67, solid: true });

  // 12 Iconic Wave 10 Glowing `tzhaar_obsidian_vein` Magma-Cracked Crags + 6 Sculpted `tzhaar_lava_vent` Fumaroles!
  for (const [ox, oz] of [
    [36, 36], [76, 36], [36, 52], [76, 52], [44, 24], [68, 24],
    [38, 44], [74, 44], [48, 56], [64, 56], [42, 62], [70, 62],
  ]) addTzhaarVein(wb, ox, oz);
  for (const [vx, vz] of [[34, 30], [77, 30], [34, 56], [77, 56], [46, 22], [66, 22]]) {
    safeDungeonProp(wb, { modelId: 'tzhaar_lava_vent', category: 'tzhaar_vent', name: 'TzHaar Lava Vent', examine: 'Cracked obsidian fumarole glowing with superheated Karamjan magma!', x: vx, z: vz, width: 2, depth: 2, solid: true });
  }
  for (const [tx, tz] of [[52, 68], [60, 68], [46, 58], [66, 58], [56, 22], [38, 40], [74, 40]]) addTorch(wb, tx, tz);
  for (const [bx, bz] of [[48, 38], [64, 38], [52, 54], [60, 54]]) addBonePile(wb, bx, bz);
  wb.addGroundSpawn('death_rune', 56, 52, 0, 10, 180);
}

/** 21. Wave 6 Endgame Realm 2: God Wars Dungeon — Bandos Stronghold (`x: 24..88, z: 120..174`, void `2..114, 95..198`) — +6.0m White-Ice Stratified Cliffs + SE Frozen Lake + Ice-Walled Boss Room! */
function buildGodWarsDungeon(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 24,
    z1: 120,
    x2: 88,
    z2: 174,
    voidRect: [2, 95, 114, 198],
    plateauH: 6.0,
    rimUnderlay: TileUnderlay.SNOW,
    floorUnderlay: TileUnderlay.SNOW,
    floorOverlay: TileOverlay.NONE,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.48,
    chambers: [
      // West Frozen God Wars Battlefield Staging Canyon
      { cx: 36, cz: 147, rx: 12, rz: 24, flat: 0.78 },
      // East Crisp Recessed Ice-Walled Bandos Boss Room (General Graardor + 3 Bodyguards + Altar!)
      { cx: 68, cz: 147, rx: 19, rz: 22, flat: 0.82 },
    ],
    corridors: [
      { points: [[28, 147], [48, 147], [68, 147], [82, 147]], halfW: 6.0, chanW: 4.5 },
    ],
    guaranteedWalkable: [
      [28, 147, 3.0], [32, 147, 3.5], [48, 147, 3.5],
      [68, 147, 6.0], [68, 152, 4.0], // Graardor & LOS lane 100% open!
      [64, 138, 3.0], [72, 139, 3.0], [66, 156, 3.0], // 3 Bandos sergeants!
      [82, 147, 4.0], // Bandos Altar dais!
    ],
  });

  // Crisp Ice-Stratified Cliffs + Recessed Bandos Stronghold Flagstone Arena + Marble Altar Dais!
  paintWalkableFloor(wb, 28, 144, 48, 150, TileUnderlay.ICE_GROUND, TileOverlay.CASTLE_FLAGSTONE);
  paintWalkableFloor(wb, 49, 126, 86, 168, TileUnderlay.ICE_GROUND, TileOverlay.CASTLE_FLAGSTONE);
  paintWalkableFloor(wb, 79, 142, 85, 152, TileUnderlay.SNOW, TileOverlay.MARBLE_GE);

  // SE Bright Cyan Frozen Lake + Jagged Broken Ice Pier!
  wb.setWaterBasinHeight(26, 156, 46, 172, -0.25);
  wb.setWaterEllipse(35, 164, 6.5, 4.5, TileOverlay.WATER_RIVER, TileUnderlay.ICE_GROUND);
  wb.paintBridge(34, 158, 34, 162, TileOverlay.TIMBER_PLANK, 2); // Broken frozen pier jutting into lake!
  wb.setWaterBasinHeight(28, 122, 42, 135, -0.25);
  wb.setWaterEllipse(35, 128, 4.5, 3.2, TileOverlay.WATER_RIVER, TileUnderlay.ICE_GROUND);

  // Fortified Bandos Stronghold Boss Door Partition (`x = 48`, triple iron war-gate at `z = 146..148`!)
  wb.addPartitionWall(
    {
      plane: 0,
      axis: 'V',
      fixed: 48,
      from: 126,
      to: 168,
      edge: 'E',
      wallKind: 'wall_black_knight',
      gaps: [{ at: 146, kind: 'gate_iron' }, { at: 147, kind: 'gate_iron' }, { at: 148, kind: 'gate_iron' }],
    },
    0,
    'wall_black_knight'
  );
  const bandosDoor = wb.walls.find((w) => w.x === 48 && w.z === 147 && w.kind === 'gate_iron');
  if (bandosDoor) {
    bandosDoor.name = 'Bandos Stronghold Door';
    bandosDoor.examine = 'Heavy iron war-door guarding General Graardor, Mightiest of Bandos!';
  }

  // Exit Rope back up to snowy Ice Mountain God Wars Crevice!
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'God Wars Exit Rope',
    examine: 'Climb back up through the icy crevice onto Ice Mountain.',
    x: DUNGEON_PORTALS.godWarsDungeon.ropeUp.x,
    z: DUNGEON_PORTALS.godWarsDungeon.ropeUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.godWarsDungeon.ropeUp.x,
      fromZ: DUNGEON_PORTALS.godWarsDungeon.ropeUp.z,
      upDest: DUNGEON_PORTALS.godWarsDungeon.surfaceIceMountainExit,
    },
  });

  // Sculpted Hero `godwars_altar` on the East Dais (`(82, 147)`)
  wb.addProp({
    modelId: 'godwars_altar',
    category: 'godsword_altar',
    name: 'Bandos Altar',
    examine: 'Frosted battle altar of Bandos — pray to restore Prayer & Hitpoints!',
    x: DUNGEON_PORTALS.godWarsDungeon.altarPos.x,
    z: DUNGEON_PORTALS.godWarsDungeon.altarPos.z,
    width: 2,
    depth: 1,
    solid: true,
    actions: ['Pray-at', 'Teleport', 'Examine'],
    questTag: 'godwars_altar',
  });

  // Frozen War Barricades, Ancient Stone Arches, Glacial Spires & Bandos Columns (keeping 68,147..152 100% open!)
  for (const [px, pz] of [[55, 132], [55, 162], [77, 132], [77, 162], [40, 140], [40, 154]]) addPillar(wb, px, pz, 'Frosted Bandos pillar');
  for (const [fx, fz] of [[44, 144], [44, 150], [52, 142], [52, 152], [80, 142], [80, 152], [60, 134], [60, 160], [74, 134], [74, 160]]) addTorch(wb, fx, fz);
  for (const [bx, bz] of [[36, 142], [36, 152], [44, 136], [44, 156], [54, 129], [54, 165]]) addBarricade(wb, bx, bz, 1);
  safeDungeonProp(wb, { modelId: 'stone_ruin_arch', category: 'scenery', name: 'Frozen Battlefield Arch', examine: 'Weathered archway from the ancient God Wars.', x: 38, z: 147, solid: false });
  for (const [ix, iz] of [[30, 135], [42, 130], [30, 156], [52, 128], [82, 130], [82, 164]]) addStalagmiteCluster(wb, ix, iz, true);
  safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'Goblin war-axe rack', examine: 'Heavy iron cleavers of the Bandos vanguard.', x: 30, z: 142, solid: true });
  safeDungeonProp(wb, { modelId: 'armor_stand', category: 'scenery', name: 'Bandos war trophy', examine: 'Battered steel armour from ancient God Wars.', x: 52, z: 136, solid: true });
  wb.addGroundSpawn('big_bones', 64, 147, 0, 1, 150);
}

/** 22. Wave 6 Endgame Realm 3: Morytania Slayer Tower (`x: 2..114, z: 199..300`) — Authentic Open-Air Twilight +4.5m Morytania Hilltop Fortress + South Staircase Ramp! */
function buildSlayerTower(wb: WorldBuilder): void {
  // Open-air twilight Morytania swamp valley surrounding a steep +4.5m hilltop crowned by the mossy dark-brick Slayer Tower!
  clearVoidApron(wb, 2, 199, 114, 300);
  wb.sculptPlateau(2, 199, 114, 300, 0.0, { apron: 1, mode: 'set' });

  // Surrounding gloomy Morytania marsh & dark swamp moat around the base of the hill
  wb.fillRect(0, 8, 205, 108, 294, TileUnderlay.MORYTANIA_TURF, TileOverlay.NONE, true);
  wb.setWaterBasinHeight(6, 203, 110, 296, -0.25);
  for (const [wx, wz, rx, rz] of [
    [16, 248, 8, 26], [98, 248, 8, 26], [57, 211, 34, 7], [30, 286, 18, 6], [84, 286, 18, 6],
  ]) {
    wb.setWaterEllipse(wx, wz, rx, rz, TileOverlay.SWAMP_WATER, TileUnderlay.SWAMP_MUD);
  }

  // Sculpt majestic +4.5m Morytania Hilltop Plateau supporting the Curved-Bastion Slayer Tower Fortress!
  wb.sculptPlateau(22, 224, 92, 269, 4.5, { apron: 10, mode: 'set', falloff: 'smooth' });
  wb.setBuildingTerrace(22, 224, 92, 269, 4.5, 4);

  // Iconic Long South Grey Stone Staircase Ramp climbing cleanly from exitPortal (57, 276) -> entry (57, 272) -> Vannaka's Foyer (57, 266)!
  for (let z = 269; z <= 278; z++) {
    const t = Math.max(0, Math.min(1, (278 - z) / 9));
    const h = 4.5 * t;
    wb.sculptPlateau(54, z, 60, z, h, { apron: 1, mode: 'set' });
  }
  wb.fillRect(0, 54, 268, 60, 278, TileUnderlay.MORYTANIA_TURF, TileOverlay.CASTLE_FLAGSTONE, true);

  // Fortress Interior Floors & Partitioned Gothic Brick Halls (`24..90, 226..269` at +4.5m!)
  wb.fillRect(0, 24, 226, 90, 269, TileUnderlay.MORYTANIA_TURF, TileOverlay.CASTLE_FLAGSTONE, true);
  wb.fillRect(0, 58, 227, 89, 258, TileUnderlay.VOLCANO_ROCK, TileOverlay.CAVE_FLOOR, true);
  wb.fillRect(0, 55, 260, 59, 276, TileUnderlay.MORYTANIA_TURF, TileOverlay.RED_CARPET, true);

  // Mossy Dark-Brick Fortress Outer Perimeter Walls (leaving grand south entrance archway open at x=55..59, z=269!)
  for (let x = 24; x <= 90; x++) {
    wb.addWall(0, x, 226, 'N', 'wall_gothic', 0);
    if (x < 55 || x > 59) wb.addWall(0, x, 269, 'S', 'wall_gothic', 0);
  }
  for (let z = 226; z <= 269; z++) {
    wb.addWall(0, 24, z, 'W', 'wall_gothic', 0);
    wb.addWall(0, 90, z, 'E', 'wall_gothic', 0);
  }
  // Low stone ramp parapets flanking the south stone staircase ramp!
  for (let z = 270; z <= 277; z++) {
    wb.addWall(0, 54, z, 'W', 'wall_low_stone', 0);
    wb.addWall(0, 60, z, 'E', 'wall_low_stone', 0);
  }

  // Horizontal Gothic Partition (`z = 259`) dividing Vannaka's Foyer from Gargoyles (W) & Abyssal Demons (E)!
  wb.addPartitionWall(
    {
      plane: 0,
      axis: 'H',
      fixed: 259,
      from: 24,
      to: 90,
      edge: 'S',
      wallKind: 'wall_gothic',
      gaps: [{ at: 38, kind: 'wall_archway' }, { at: 39, kind: 'wall_archway' }, { at: 75, kind: 'wall_archway' }, { at: 76, kind: 'wall_archway' }],
    },
    0,
    'wall_gothic'
  );
  wb.addPartitionWall(
    {
      plane: 0,
      axis: 'V',
      fixed: 57,
      from: 226,
      to: 259,
      edge: 'E',
      wallKind: 'wall_gothic',
      gaps: [{ at: 242, kind: 'wall_archway' }, { at: 243, kind: 'wall_archway' }],
    },
    0,
    'wall_gothic'
  );

  // South Exit Gate at foot of the staircase ramp back to Paterdomus East Morytania Headland!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Slayer Tower Gate',
    examine: 'Returns to the Paterdomus Morytania headland.',
    x: DUNGEON_PORTALS.slayerTower.exitPortal.x,
    z: DUNGEON_PORTALS.slayerTower.exitPortal.z,
    solid: false,
    actions: ['Exit', 'Use', 'Examine'],
    questTag: 'slayer_tower_exit',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.slayerTower.exitPortal.x,
      fromZ: DUNGEON_PORTALS.slayerTower.exitPortal.z,
      portalDest: DUNGEON_PORTALS.slayerTower.surfacePaterdomusExit,
    },
  });

  // Vannaka's Slayer Master Outpost + 10 Sculpted `slayer_chain_pillar` Columns + Exterior Dead Morytania Trees!
  safeDungeonProp(wb, { modelId: 'weapon_rack', category: 'scenery', name: 'Slayer Equipment Rack', examine: 'Broad bolts, leaf-bladed spears and rock hammers.', x: 51, z: 266, solid: true });
  safeDungeonProp(wb, { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Slayer Bestiary Desk', examine: 'Detailed notes on Gargoyles and Abyssal Demons.', x: 63, z: 266, solid: true });
  safeDungeonProp(wb, { modelId: 'bookcase', category: 'scenery', name: 'Morytania Lore Tome', examine: 'Chronicles of Slayer Masters across Gielinor.', x: 47, z: 262, solid: true });
  safeDungeonProp(wb, { modelId: 'bookcase', category: 'scenery', name: 'Morytania Lore Tome', examine: 'Weaknesses of demonic creatures.', x: 67, z: 262, solid: true });
  for (const [px, pz] of [[53, 268], [61, 268], [30, 234], [46, 234], [30, 250], [46, 250], [66, 234], [84, 234], [66, 250], [84, 250]]) {
    wb.addProp({ modelId: 'slayer_chain_pillar', category: 'slayer_pillar', name: 'Slayer Chain Pillar', examine: 'Gothic Morytania column wrapped in iron chains and crimson brazier flame.', x: px, z: pz, solid: true });
  }
  for (const [bx, bz] of [[38, 229], [76, 229], [28, 242], [86, 242], [38, 265], [76, 265], [53, 274], [61, 274]]) addTorch(wb, bx, bz);
  for (const [tx, tz] of [[42, 276], [48, 280], [66, 280], [72, 276], [28, 276], [86, 276], [22, 218], [92, 218]]) {
    safeDungeonProp(wb, { modelId: 'dead_morytania_tree', category: 'scenery', name: 'Dead Morytania Tree', examine: 'Gnarled grey swamp tree ringing the Slayer Tower hill.', x: tx, z: tz, solid: true });
  }
  for (const [bx, bz] of [[39, 242], [75, 242], [44, 267], [70, 267]]) addBonePile(wb, bx, bz);
  wb.addGroundSpawn('death_rune', 76, 242, 0, 10, 180);
  wb.addGroundSpawn('chaos_rune', 38, 242, 0, 15, 150);
}

// === WAVE 10 P1 — 4 NEW REAL OSRS UNDERGROUND REALMS (Safe NW Deep-Void x: 2..114, z: 304..392, wildernessLevel=0!) ===

/** 23. [NEW] Lumbridge Swamp Caves (`[4..66, 308..356]`) — +5.5m Charcoal Mountain-Ridge Cavern, Turquoise Pools & Bidirectional Lumbridge Cellar Breach! */
function buildLumbridgeSwampCaves(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 4,
    z1: 308,
    x2: 66,
    z2: 356,
    voidRect: [2, 304, 68, 358],
    plateauH: 5.5,
    rimUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorUnderlay: TileUnderlay.SWAMP_MUD,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.55,
    chambers: [
      { cx: 17, cz: 322, rx: 11, rz: 10, flat: 0.72 }, // NW Swamp Rope Entry Chamber
      { cx: 54, cz: 320, rx: 10, rz: 9, flat: 0.72 },  // NE Lumbridge Cellar Breach Alcove
      { cx: 35, cz: 332, rx: 14, rz: 10, flat: 0.70 }, // Central Turquoise Cascade Cavern
      { cx: 20, cz: 344, rx: 12, rz: 9, flat: 0.70 },  // SW Cave Crawler & Frog Grotto
      { cx: 51, cz: 344, rx: 12, rz: 9, flat: 0.70 },  // SE Giant Spider & Zombie Hollow
    ],
    corridors: [
      { points: [[16, 318], [26, 326], [35, 332], [46, 324], [58, 318]], halfW: 5.0, chanW: 3.2 },
      { points: [[18, 324], [20, 344], [35, 336], [51, 344], [54, 324]], halfW: 4.8, chanW: 3.0 },
    ],
    pillars: [
      { cx: 35, cz: 317, rx: 6.5, rz: 4.5, h: 5.6, flat: 0.4 },
      { cx: 35, cz: 347, rx: 6.0, rz: 4.5, h: 5.6, flat: 0.4 },
    ],
    guaranteedWalkable: [
      [16, 318, 3.0], [16, 320, 3.0], [56, 318, 3.0], [58, 318, 3.0],
      [22, 324, 2.5], [26, 342, 2.5], [16, 344, 2.5], [34, 332, 2.5],
      [42, 334, 2.5], [48, 344, 2.5], [54, 340, 2.5], [48, 322, 2.5], [32, 326, 2.5], [24, 336, 2.5],
    ],
  });

  // Murky Bog-Teal Subterranean Swamp Pools (`SWAMP_WATER`) & Glowing Swamp Mushrooms!
  wb.setWaterBasinHeight(26, 328, 44, 342, -0.25);
  wb.setWaterEllipse(37, 336, 3.8, 2.6, TileOverlay.SWAMP_WATER, TileUnderlay.SWAMP_MOSS);
  wb.setWaterBasinHeight(8, 336, 18, 350, -0.25);
  wb.setWaterEllipse(12, 343, 3.0, 2.4, TileOverlay.SWAMP_WATER, TileUnderlay.SWAMP_MOSS);

  // Rope back up to Lumbridge Swamp Dark Cave Entrance (`438, 908`)
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Swamp Cave Rope',
    examine: 'Climbs back out into Lumbridge Swamp.',
    x: DUNGEON_PORTALS.lumbridgeSwampCaves.ropeUpToSwamp.x,
    z: DUNGEON_PORTALS.lumbridgeSwampCaves.ropeUpToSwamp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.lumbridgeSwampCaves.ropeUpToSwamp.x,
      fromZ: DUNGEON_PORTALS.lumbridgeSwampCaves.ropeUpToSwamp.z,
      upDest: DUNGEON_PORTALS.lumbridgeSwampCaves.surfaceLumbridgeSwampExit,
    },
  });

  // NE Breach Tunnel Portal back into Lumbridge Castle Cellar (`958, 25`)!
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Lumbridge Cellar Breach',
    examine: 'Squeeze through the dark tunnel back into Lumbridge Castle Cellar!',
    x: DUNGEON_PORTALS.lumbridgeSwampCaves.cellarBreachPortal.x,
    z: DUNGEON_PORTALS.lumbridgeSwampCaves.cellarBreachPortal.z,
    solid: false,
    actions: ['Enter', 'Squeeze-through', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.lumbridgeSwampCaves.cellarBreachPortal.x,
      fromZ: DUNGEON_PORTALS.lumbridgeSwampCaves.cellarBreachPortal.z,
      portalDest: { plane: 0, x: 958, z: 25 },
    },
  });

  for (const [cx, cz] of [[12, 326], [24, 318], [44, 328], [52, 328], [28, 346], [56, 344]]) addCaveColumn(wb, cx, cz, 'Charcoal swamp cavern column');
  for (const [mx, mz] of [[18, 328], [30, 334], [40, 330], [22, 346], [46, 342], [54, 326], [34, 324]]) {
    safeDungeonProp(wb, { modelId: 'mushroom', category: 'scenery', name: 'Glowing swamp mushroom', examine: 'Bioluminescent fungus lighting the damp caves.', x: mx, z: mz, solid: false });
  }
  for (const [tx, tz] of [[14, 320], [34, 328], [54, 318], [22, 340], [50, 346]]) addTorch(wb, tx, tz);
  for (const [fx, fz] of [[32, 336], [42, 336], [16, 339]]) safeDungeonProp(wb, { modelId: 'fern_clump', category: 'scenery', name: 'Swamp cave fern', examine: 'Thrives beside subterranean cascades.', x: fx, z: fz, solid: false });
}

/** 24. [NEW] Draynor Sewers (`[72..112, 308..342]`) — Compact L-Shaped Recessed Brown-Stone Sewer w/ 8 `sewer_drain_pipe`s & Muddy Stream! */
function buildDraynorSewers(wb: WorldBuilder): void {
  buildRecessedMasonryDungeon(wb, {
    x1: 72,
    z1: 308,
    x2: 112,
    z2: 342,
    voidRect: [69, 304, 114, 345],
    plateauH: 3.0,
    plateauUnderlay: TileUnderlay.DIRT_EARTH,
    defaultUnderlay: TileUnderlay.SWAMP_MUD,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_stone',
    rooms: [
      // North Ladder Alcove + N-S Vaulted Sewer Leg (`86..97, 313..334`)
      { x1: 86, z1: 313, x2: 97, z2: 334 },
      // East L-Shaped Sewer Leg (`97..107, 326..334`)
      { x1: 97, z1: 326, x2: 107, z2: 334 },
    ],
  });

  // Muddy central drainage runnel + short stone footbridge!
  paintUndergroundStream(wb, [[91, 321], [91, 330], [103, 330]], 1.1, TileOverlay.SWAMP_WATER, -0.25);
  wb.paintBridge(89, 324, 93, 324, TileOverlay.CASTLE_FLAGSTONE, 2);

  // North Ladder back up to Draynor Village (`316, 800`)
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Sewer Ladder',
    examine: 'Climbs back up through the Draynor Village trapdoor.',
    x: DUNGEON_PORTALS.draynorSewers.ladderUp.x,
    z: DUNGEON_PORTALS.draynorSewers.ladderUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'ladder_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.draynorSewers.ladderUp.x,
      fromZ: DUNGEON_PORTALS.draynorSewers.ladderUp.z,
      upDest: DUNGEON_PORTALS.draynorSewers.surfaceDraynorExit,
    },
  });

  // 8 Protruding Wave 10 Cylindrical `sewer_drain_pipe`s lining both sewer walls!
  for (const [px, pz, rot] of [
    [86, 318, 1], [86, 324, 1], [86, 331, 1],
    [97, 318, 3], [97, 323, 3],
    [100, 326, 2], [104, 326, 2], [102, 334, 0],
  ] as [number, number, TileRotation][]) {
    addSewerDrainPipe(wb, px, pz, rot, 'Draynor sewer drain pipe');
  }
  for (const [tx, tz] of [[88, 315], [96, 315], [88, 332], [105, 328], [105, 333]]) addTorch(wb, tx, tz);
  for (const [rx, rz] of [[87, 328], [99, 333], [95, 320]]) addDungeonRubble(wb, rx, rz);
  addBonePile(wb, 102, 328);
  addBonePile(wb, 88, 321);
}

/** 25. [NEW] Melzar's Maze Basement (`[72..112, 348..384]`) — Compact L-Shaped Recessed Stone Maze, Magenta/Green Quest Doors, Lesser Demon & Map Chest! */
function buildMelzarsMazeBasement(wb: WorldBuilder): void {
  buildRecessedMasonryDungeon(wb, {
    x1: 72,
    z1: 348,
    x2: 112,
    z2: 384,
    voidRect: [69, 346, 114, 392],
    plateauH: 2.8,
    plateauUnderlay: TileUnderlay.VOID_BLACK,
    defaultUnderlay: TileUnderlay.DUNGEON_STONE,
    defaultOverlay: TileOverlay.CASTLE_FLAGSTONE,
    defaultWallKind: 'wall_gothic',
    rooms: [
      // SW Entry & Winding Maze Corridor (`78..94, 368..378`)
      { x1: 78, z1: 368, x2: 94, z2: 378 },
      // West-North Corridor to Lesser Demon Chamber (`78..91, 354..367`)
      { x1: 78, z1: 354, x2: 91, z2: 367 },
      // NE Dragon Slayer Map Piece Chest Sanctum (`92..104, 354..367`)
      { x1: 92, z1: 354, x2: 104, z2: 367, overlay: TileOverlay.CHECKER_MARBLE },
    ],
  });

  // Magenta Key Door -> Lesser Demon Chamber (`z=367`) & Green Key Door -> Map Piece Chest Room (`x=91`)!
  wb.addPartitionWall(
    { plane: 0, axis: 'H', fixed: 367, from: 78, to: 91, edge: 'S', wallKind: 'wall_gothic', gaps: [{ at: 84, kind: 'door_wood' }] },
    0,
    'wall_gothic'
  );
  const magDoor = wb.walls.find((w) => w.x === 84 && w.z === 367 && w.kind === 'door_wood');
  if (magDoor) {
    magDoor.name = 'Magenta Door';
    magDoor.examine = 'Leads into the Lesser Demon chamber deep beneath Melzar the Mad\'s maze!';
  }
  wb.addPartitionWall(
    { plane: 0, axis: 'V', fixed: 91, from: 354, to: 367, edge: 'E', wallKind: 'wall_gothic', gaps: [{ at: 360, kind: 'door_wood' }] },
    0,
    'wall_gothic'
  );
  const grnDoor = wb.walls.find((w) => w.x === 91 && w.z === 360 && w.kind === 'door_wood');
  if (grnDoor) {
    grnDoor.name = 'Green Door';
    grnDoor.examine = 'Guards Melzar\'s Dragon Slayer map piece chest!';
  }

  // Wooden Stairs back up to Melzar's Maze Courtyard (`150, 788`)
  wb.addProp({
    modelId: 'spiral_stairs',
    category: 'stairs',
    name: 'Maze Exit Stairs',
    examine: "Ascends back out to Melzar's Maze outside Rimmington.",
    x: DUNGEON_PORTALS.melzarsMazeBasement.stairsUp.x,
    z: DUNGEON_PORTALS.melzarsMazeBasement.stairsUp.z,
    solid: true,
    actions: ['Climb-up', 'Examine'],
    transition: {
      kind: 'stairs_up',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.melzarsMazeBasement.stairsUp.x,
      fromZ: DUNGEON_PORTALS.melzarsMazeBasement.stairsUp.z,
      upDest: DUNGEON_PORTALS.melzarsMazeBasement.surfaceMelzarsExit,
    },
  });

  // Iconic Dragon Slayer I Map Piece Chest (`98, 358`)!
  wb.addProp({
    modelId: 'stronghold_chest',
    category: 'scenery',
    name: 'Melzar Map Chest',
    examine: 'An ancient iron-bound chest safeguarding a torn piece of the Crandor map!',
    x: DUNGEON_PORTALS.melzarsMazeBasement.mapChestPos.x,
    z: DUNGEON_PORTALS.melzarsMazeBasement.mapChestPos.z,
    solid: true,
    actions: ['Search', 'Open', 'Examine'],
    questTag: 'melzars_map_chest',
  });

  for (const [cx, cz] of [[80, 370], [92, 376], [80, 356], [96, 356], [102, 365]]) addCandelabra(wb, cx, cz, 'Maze cellar candelabra');
  for (const [bx, bz] of [[92, 370], [93, 372], [80, 364]]) safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Maze supply crate', examine: 'Weathered wooden crate.', x: bx, z: bz, solid: true });
  safeDungeonProp(wb, { modelId: 'barrel', category: 'scenery', name: 'Old cask', examine: 'Smells of cabbages.', x: 92, z: 374, solid: true });
  addBonePile(wb, 86, 360);
  addBonePile(wb, 88, 372);
}

/** 26. [NEW] Mage Bank Underground Cavern (`[4..66, 360..390]`) — Dual +5.0m Dark-Slate Caverns: East Safe Bank (Gundai/Lundail/Pool) <-> West God Statues Grotto! */
function buildMageBankCavern(wb: WorldBuilder): void {
  carveSculptedCavern(wb, {
    x1: 4,
    z1: 360,
    x2: 66,
    z2: 390,
    voidRect: [2, 359, 68, 392],
    plateauH: 5.0,
    rimUnderlay: TileUnderlay.MOUNTAIN_ROCK,
    floorUnderlay: TileUnderlay.VOLCANO_ROCK,
    floorOverlay: TileOverlay.CAVE_FLOOR,
    cliffThreshold: 1.35,
    rimNoiseAmp: 0.38,
    chambers: [
      // West Cavern: Oval Dark-Slate God Statues Grotto (Saradomin, Guthix, Zamorak!)
      { cx: 20, cz: 375, rx: 12, rz: 10, flat: 0.75 },
      // East Cavern: Safe Mage Bank (Banker Gundai, Kolodion, Lundail, Sparkling Blue Pool!)
      { cx: 50, cz: 375, rx: 11, rz: 10, flat: 0.78 },
    ],
    guaranteedWalkable: [
      [50, 375, 4.0], [54, 375, 3.0], [56, 369, 3.0], // East Bank entry, Lever Out, Sparkling Pool
      [44, 371, 3.0], [44, 375, 3.0], [50, 380, 3.0], // Gundai, Lundail, Kolodion
      [24, 375, 3.5], [28, 375, 3.0], [16, 370, 3.0], [14, 375, 3.0], [16, 380, 3.0], // West God Statues Grotto!
    ],
  });

  // East Mage Bank Furnishings: NW Bank Booths (Banker Gundai), Crates/Barrels, Rune Counter, Pull-Lever Exit!
  paintWalkableFloor(wb, 43, 369, 55, 381, TileUnderlay.DUNGEON_STONE, TileOverlay.CASTLE_FLAGSTONE);
  wb.addProp({ modelId: 'bank_booth', category: 'bank_booth', name: 'Mage Bank Booth', examine: 'Managed by Banker Gundai — 100% safe underground vault beneath deep Wilderness!', x: 45, z: 370, solid: true, actions: ['Bank', 'Examine'] });
  wb.addProp({ modelId: 'bank_booth', category: 'bank_booth', name: 'Mage Bank Booth', examine: 'Managed by Banker Gundai — 100% safe underground vault beneath deep Wilderness!', x: 45, z: 372, solid: true, actions: ['Bank', 'Examine'] });
  safeDungeonProp(wb, { modelId: 'shop_counter_wood', category: 'scenery', name: "Lundail's Rune Counter", examine: 'Stocks battle runes for Wilderness mages.', x: 49, z: 381, width: 2, depth: 1, solid: true });
  for (const [cx, cz] of [[42, 370], [42, 373], [43, 379]]) {
    safeDungeonProp(wb, { modelId: 'crate', category: 'scenery', name: 'Mage Bank crate', examine: 'Reinforced arcane vault supplies.', x: cx, z: cz, solid: true });
  }
  safeDungeonProp(wb, { modelId: 'barrel', category: 'scenery', name: 'Mage Bank barrel', examine: 'Weathered supply cask.', x: 42, z: 376, solid: true });

  // Pull-Lever Exit back to Wilderness Mage Arena (`312, 50`)
  wb.addProp({
    modelId: 'kbd_lever',
    category: 'lever',
    name: 'Mage Bank Lever',
    examine: 'Pull to teleport back up to the Wilderness Mage Arena!',
    x: DUNGEON_PORTALS.mageBankCavern.leverOut.x,
    z: DUNGEON_PORTALS.mageBankCavern.leverOut.z,
    solid: false,
    actions: ['Pull', 'Examine'],
    questTag: 'mage_bank_lever_out',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.mageBankCavern.leverOut.x,
      fromZ: DUNGEON_PORTALS.mageBankCavern.leverOut.z,
      portalDest: DUNGEON_PORTALS.mageBankCavern.surfaceMageArenaExit,
    },
  });

  // NE Sparkling Blue Teleportation Pool -> West God Statues Grotto!
  paintWalkableFloor(wb, 55, 368, 57, 370, TileUnderlay.ICE_GROUND, TileOverlay.CRYSTAL_FLOOR);
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Sparkling Pool',
    examine: 'Step into the shimmering azure pool to visit the Chamber of the Three Gods!',
    x: DUNGEON_PORTALS.mageBankCavern.sparklingPoolEast.x,
    z: DUNGEON_PORTALS.mageBankCavern.sparklingPoolEast.z,
    solid: false,
    actions: ['Enter', 'Step-into', 'Examine'],
    questTag: 'mage_bank_sparkling_pool',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.mageBankCavern.sparklingPoolEast.x,
      fromZ: DUNGEON_PORTALS.mageBankCavern.sparklingPoolEast.z,
      portalDest: DUNGEON_PORTALS.mageBankCavern.westChamberArrival,
    },
  });

  // West Oval God Statues Grotto: Return Sparkling Pool + 3 Iconic God Statues (Saradomin, Guthix, Zamorak)!
  paintWalkableFloor(wb, 27, 374, 29, 376, TileUnderlay.ICE_GROUND, TileOverlay.CRYSTAL_FLOOR);
  wb.addProp({
    modelId: 'mysterious_ruins',
    category: 'portal',
    name: 'Sparkling Pool',
    examine: 'Step back into the shimmering pool to return to Mage Bank!',
    x: DUNGEON_PORTALS.mageBankCavern.sparklingPoolWest.x,
    z: DUNGEON_PORTALS.mageBankCavern.sparklingPoolWest.z,
    solid: false,
    actions: ['Enter', 'Step-into', 'Examine'],
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: DUNGEON_PORTALS.mageBankCavern.sparklingPoolWest.x,
      fromZ: DUNGEON_PORTALS.mageBankCavern.sparklingPoolWest.z,
      portalDest: DUNGEON_PORTALS.mageBankCavern.entry,
    },
  });
  safeDungeonProp(wb, { modelId: 'statue_knight', category: 'scenery', name: 'Statue of Saradomin', examine: 'A luminous marble statue of Saradomin — pray to receive a Saradomin Cape.', x: 15, z: 368, width: 2, depth: 2, solid: true, actions: ['Pray-at', 'Examine'], questTag: 'mage_bank_statue_saradomin' });
  safeDungeonProp(wb, { modelId: 'gravestone_angel', category: 'scenery', name: 'Statue of Guthix', examine: 'An emerald-veined statue of Guthix — pray to receive a Guthix Cape.', x: 12, z: 374, width: 1, depth: 1, solid: true, actions: ['Pray-at', 'Examine'], questTag: 'mage_bank_statue_guthix' });
  safeDungeonProp(wb, { modelId: 'jackal_statue', category: 'scenery', name: 'Statue of Zamorak', examine: 'A crimson obsidian statue of Zamorak — pray to receive a Zamorak Cape.', x: 15, z: 380, width: 1, depth: 1, solid: true, actions: ['Pray-at', 'Examine'], questTag: 'mage_bank_statue_zamorak' });

  // Tapered Floor-to-Ceiling Cave Columns & Warm Arcane Candelabras in both caverns!
  for (const [cx, cz] of [[47, 368], [55, 379], [46, 381], [57, 374], [22, 368], [22, 382], [18, 375], [26, 371]]) {
    addCaveColumn(wb, cx, cz, 'Dark-slate cavern column');
  }
  for (const [lx, lz] of [[48, 372], [53, 372], [48, 378], [18, 371], [18, 379], [25, 377]]) addCandelabra(wb, lx, lz, 'Mage Bank candelabra');
}

// === ALL UNDERGROUND NPC SPAWNS (Disjoint ID Range: 11001..11999) ===
let nextDungeonNpcId = 11001;
const dungeonSpawns: NpcSpawnDef[] = [];
function dsp(typeId: string, x: number, z: number, facing = 0, tutorialTag?: string): void {
  dungeonSpawns.push({ id: nextDungeonNpcId++, typeId, x, z, plane: 0, facing, tutorialTag });
}

// 1. Tutorial Island Cavern (exact match to TUTORIAL_ANCHORS!)
dsp('mining_instructor', 850, 26, 0, 'stage5');
dsp('combat_instructor', 868, 28, 0, 'stage6');
dsp('giant_rat', 868, 39, 128, 'tutorial_rat');
dsp('giant_rat', 872, 40, 128, 'tutorial_rat');
dsp('giant_rat', 870, 43, 128, 'tutorial_rat');

// 2. Lumbridge Castle Cellar (re-anchored cleanly inside compact 18x16 cellar + eastern breach!)
for (const [x, z] of [[940, 26], [946, 26], [956, 25]]) dsp('giant_rat', x, z);
for (const [x, z] of [[943, 31], [950, 28]]) dsp('giant_spider', x, z);

// 3a. Stronghold Floor 1 — Vault of War (Minotaurs, Wolves, Goblins)
for (const [x, z] of [[838, 108], [848, 114], [866, 86], [876, 110], [892, 88], [896, 114]]) dsp('minotaur', x, z);
for (const [x, z] of [[838, 132], [864, 134], [876, 136]]) dsp('wolf', x, z);
for (const [x, z] of [[836, 94], [846, 86]]) dsp('goblin_lvl5', x, z);

// 3b. Stronghold Floor 2 — Catacomb of Famine (Flesh Crawlers, Zombies, Giant Rats)
for (const [x, z] of [[942, 108], [952, 114], [972, 86], [980, 112], [998, 90], [1002, 114]]) dsp('flesh_crawler', x, z);
for (const [x, z] of [[942, 132], [968, 134], [982, 132]]) dsp('zombie', x, z);
for (const [x, z] of [[946, 92], [966, 92]]) dsp('giant_rat', x, z);

// 3c. Stronghold Floor 3 — Pit of Pestilence (Catablepons, Giant Spiders, Scorpions)
for (const [x, z] of [[838, 200], [848, 206], [868, 180], [878, 204], [896, 182], [900, 206]]) dsp('catablepon', x, z);
for (const [x, z] of [[838, 224], [866, 226], [878, 224]]) dsp('giant_spider', x, z);
for (const [x, z] of [[844, 182], [870, 196]]) dsp('scorpion', x, z);

// 3d. Stronghold Floor 4 — Sepulchre of Death (Ankous, Shades, Ghosts, Skeletons)
for (const [x, z] of [[944, 200], [954, 206], [974, 180], [982, 204], [1000, 186], [1002, 206]]) dsp('ankou', x, z);
for (const [x, z] of [[942, 224], [968, 226], [982, 224]]) dsp('ghost', x, z);
for (const [x, z] of [[954, 224], [976, 222], [988, 226]]) dsp('shade', x, z);
for (const [x, z] of [[946, 184], [966, 194], [994, 196]]) dsp('skeleton', x, z);

// 4. Edgeville Dungeon + Obor's Lair + Vannaka Slayer Master!
dsp('vannaka', 842, 270, 0); // Classic OSRS Edgeville Dungeon Slayer Master outpost!
for (const [x, z] of [[832, 314], [842, 322], [852, 312], [862, 322], [874, 324], [856, 336], [868, 338]]) dsp('hill_giant', x, z);
for (const [x, z] of [[840, 278], [850, 286], [858, 274]]) dsp('skeleton', x, z);
for (const [x, z] of [[832, 288], [846, 296]]) dsp('zombie', x, z);
for (const [x, z] of [[874, 268], [886, 268], [898, 274], [896, 286]]) dsp('chaos_druid', x, z);
for (const [x, z] of [[892, 266], [902, 276], [902, 288]]) dsp('earth_warrior', x, z);
for (const [x, z] of [[874, 292], [880, 296]]) dsp('hobgoblin', x, z);
dsp('obor', 902, 328, 64); // OBOR THE HILL GIANT KING!

// 5. Varrock Sewers + Bryophyta's Lair
for (const [x, z] of [[942, 304], [956, 306], [970, 308], [950, 324], [966, 328], [980, 316]]) dsp('moss_giant', x, z);
for (const [x, z] of [[936, 332], [950, 338], [964, 340], [978, 340]]) dsp('giant_spider', x, z);
for (const [x, z] of [[942, 336], [972, 336]]) dsp('deadly_red_spider', x, z);
for (const [x, z] of [[948, 270], [960, 274], [974, 272]]) dsp('zombie', x, z);
for (const [x, z] of [[986, 270], [998, 276], [1006, 284]]) dsp('skeleton', x, z);
for (const [x, z] of [[934, 274], [954, 280]]) dsp('giant_rat', x, z);
dsp('bryophyta', 1004, 326, 64); // BRYOPHYTA THE MOSS GIANT BOSS!

// 6. Dwarven Mine + Level-60 Mining Guild
dsp('nurmof', 833, 415, 0); // Nurmof's Pickaxe Shop (Bronze..Rune Pickaxes)
dsp('drogo', 833, 431, 0); // Drogo's Mining Emporium
for (const [x, z] of [[836, 416], [836, 432], [848, 390], [854, 422], [866, 404], [896, 406], [896, 436]]) dsp('dwarf', x, z);
for (const [x, z] of [[866, 428], [872, 438], [864, 438], [878, 434]]) dsp('scorpion', x, z);
for (const [x, z] of [[870, 432], [876, 440]]) dsp('king_scorpion', x, z);

// 7. Asgarnian Ice Dungeon
for (const [x, z] of [[936, 384], [946, 382], [956, 392], [940, 398]]) dsp('pirate', x, z);
for (const [x, z] of [[936, 420], [948, 428], [958, 436], [942, 444]]) dsp('hobgoblin', x, z);
for (const [x, z] of [[980, 392], [992, 396], [1004, 386], [982, 412]]) dsp('ice_warrior', x, z);
for (const [x, z] of [[994, 414], [1006, 412], [986, 432], [1002, 434], [978, 436]]) dsp('ice_giant', x, z);

// 8. Karamja Volcano Dungeon + Crandor Tunnel + Elvarg's Lair!
for (const [x, z] of [[834, 504], [844, 510], [832, 526], [840, 548]]) dsp('giant_spider', x, z);
for (const [x, z] of [[838, 516], [836, 538], [848, 540]]) dsp('deadly_red_spider', x, z);
for (const [x, z] of [[856, 496], [862, 512], [858, 536], [860, 554], [876, 526], [878, 544]]) dsp('lesser_demon', x, z);
for (const [x, z] of [[876, 504], [880, 514], [874, 562]]) dsp('skeleton', x, z);
dsp('elvarg_dragon', 900, 548, 64); // ELVARG THE GREEN DRAGON (True Underground Volcanic Lair!)

// 9. Draynor Manor 6-Lever Basement & Count Draynor Crypt (re-anchored cleanly inside compact rooms!)
dsp('skeleton', 940, 520);
dsp('giant_spider', 962, 522);
// Note: Count Draynor spawns via coffin quest interaction (`count_draynor_coffin`) at (998, 502) — ambient crypt guardians:
dsp('giant_rat', 995, 498);
dsp('giant_rat', 1001, 498);

// 10. Wizards' Tower Basement (re-anchored cleanly inside 4-room compact basement!)
dsp('archmage_sedridor', 852, 622, 128);
dsp('skeleton_warlock', 834, 628, 192);
dsp('zombie', 834, 618);

// 11. Corsair Cove Ogress Dungeon
for (const [x, z] of [[922, 616], [930, 628], [924, 646], [958, 614], [962, 636], [972, 650], [990, 620], [996, 636], [1002, 616], [988, 648]]) {
  dsp('ogress', x, z);
}
for (const [x, z] of [[978, 622], [992, 632], [998, 626]]) dsp('ogress_shaman', x, z);
for (const [x, z] of [[946, 630], [984, 608]]) dsp('hill_giant', x, z);

// 12. Ruins of Camdozaal
dsp('dwarf', 846, 706, 128); // Ramarno by the Sacred Forge
dsp('dwarf', 864, 722, 0);
for (const [x, z] of [[866, 750], [872, 748], [878, 754]]) dsp('flawed_golem', x, z);
for (const [x, z] of [[888, 740], [888, 748], [898, 744]]) dsp('mind_golem', x, z);
for (const [x, z] of [[886, 756], [894, 760], [898, 764]]) dsp('body_golem', x, z);
for (const [x, z] of [[874, 740], [884, 744], [894, 740], [904, 748], [876, 760], [890, 762], [902, 766]]) {
  dsp('chaos_golem', x, z);
}
// Existing-archetype stone guardians so Camdozaal Vault is always active in combat
for (const [x, z] of [[882, 752], [896, 754]]) dsp('skeleton', x, z);

// === WAVE 4 FREE BONUS REALM NPC SPAWNS ===
// 15. King Black Dragon Lair (3-Headed Boss!)
dsp('king_black_dragon', 841, 954, 0);

// 16. Giant Mole Lair (Burrowing Boss + Ambient Tunnel Rats)
dsp('giant_mole', 907, 949, 0);
dsp('giant_rat', 878, 966, 64);
dsp('giant_rat', 936, 952, 192);

// 17. Zanaris — Fairy City (Lunar Bankers, Fairy Dragon Shopkeeper & Dramen Tree Spirit!)
dsp('banker', 969, 946, 0);
dsp('banker', 971, 946, 0);
dsp('fairy_shopkeeper', 995, 966, 0); // Zanaris Dragon Market (`zanaris_dragon_market`)
dsp('tree_spirit', 1004, 954, 192);   // Guardian of the Sacred Dramen Tree!

// 18. Taverley Dungeon (Chaos Druids, Blue Dragons, Hellhounds & Black Demons!)
for (const [x, z] of [[834, 994], [840, 994], [832, 1006], [842, 1008]]) dsp('chaos_druid', x, z);
for (const [x, z] of [[854, 988], [866, 988], [854, 1004], [866, 1008]]) dsp('blue_dragon', x, z);
for (const [x, z] of [[882, 994], [892, 990], [884, 1006], [894, 1004]]) dsp('hellhound', x, z);
for (const [x, z] of [[912, 990], [918, 999], [912, 1008]]) dsp('black_demon', x, z);

// 19. Barrows Crypt (ALL 6 Legendary Spectral Barrows Brothers!)
dsp('dharok', 957, 989, 0);
dsp('ahrim', 978, 989, 0);
dsp('karil', 999, 989, 0);
dsp('verac', 957, 1009, 128);
dsp('torag', 978, 1009, 128);
dsp('guthan', 999, 1009, 128);

// === WAVE 6 ULTIMATE FREE ENDGAME REALM NPC SPAWNS ===
// 20. TzHaar Fight Cave (TzTok-Jad Lv 702 Boss + TzHaar Obsidian Shopkeeper!)
dsp('tztok_jad', 56, 36, 0);
dsp('tzhaar_shopkeeper', 46, 65, 0); // TzHaar Obsidian Shop (`tzhaar_obsidian_shop`)

// 21. God Wars Dungeon — Bandos Stronghold (General Graardor Lv 624 + 3 Loyal Sergeants!)
dsp('general_graardor', 68, 147, 192);
dsp('ogress', 64, 138, 192);      // Sergeant Strongstack
dsp('goblin_lvl5', 72, 139, 192); // Sergeant Steelwill
dsp('goblin_lvl5', 66, 156, 192); // Sergeant Grimspike

// 22. Morytania Slayer Tower (Vannaka Slayer Master + 4 Gargoyles + 4 Abyssal Demons!)
dsp('vannaka', 57, 266, 0); // Slayer Tower Outpost (`slayer_rewards_shop` + Slayer Tasks!)
for (const [x, z] of [[34, 238], [44, 238], [34, 248], [44, 248]]) dsp('gargoyle', x, z);
for (const [x, z] of [[70, 238], [80, 238], [70, 248], [80, 248]]) dsp('abyssal_demon', x, z);

// === WAVE 10 NEW UNDERGROUND REALM NPC SPAWNS (Strictly reusing verified 256-cap NPC archetypes!) ===
// 23. [NEW] Lumbridge Swamp Caves (`[4..66, 308..356]`)
for (const [x, z] of [[22, 324], [16, 344], [26, 342]]) dsp('giant_frog', x, z);
for (const [x, z] of [[34, 332], [42, 334], [32, 326]]) dsp('flesh_crawler', x, z);
for (const [x, z] of [[48, 344], [54, 340]]) dsp('giant_spider', x, z);
for (const [x, z] of [[24, 336], [48, 322]]) dsp('scorpion', x, z);

// 24. [NEW] Draynor Sewers (`[72..112, 308..342]`)
for (const [x, z] of [[89, 321], [94, 327], [102, 328]]) dsp('zombie', x, z);
for (const [x, z] of [[95, 318], [100, 328]]) dsp('skeleton', x, z);
for (const [x, z] of [[88, 329], [95, 333]]) dsp('giant_rat', x, z);

// 25. [NEW] Melzar's Maze Basement (`[72..112, 348..384]`)
dsp('lesser_demon', 84, 360, 0); // Lesser Demon guarding the Green Key!
for (const [x, z] of [[86, 372], [90, 375]]) dsp('zombie', x, z);
for (const [x, z] of [[82, 370], [88, 369]]) dsp('skeleton', x, z);
dsp('ghost', 96, 362, 192);

// 26. [NEW] Mage Bank Underground Cavern (`[4..66, 360..390]` — 100% SAFE BANK!)
dsp('banker', 44, 371, 64);        // Banker Gundai
dsp('lundail', 50, 380, 128);      // Lundail's Arena-side Rune Shop
dsp('wizard_traiborn', 48, 373, 0); // Kolodion / Arcane Mage Bank Guardian

// === UNDERGROUND ZONES ===
const DUNGEON_ZONES: readonly ZoneDef[] = [
  { id: 'cavern_tutorial', name: 'Tutorial Island Cavern', minX: 820, maxX: 896, minZ: 8, maxZ: 60, biome: 'cavern', musicTrack: 'newbie_melody', skyHex: '#181410', fogStart: 22, fogEnd: 58 },
  { id: 'lumbridge_cellar', name: 'Lumbridge Castle Cellar', minX: 928, maxX: 1002, minZ: 8, maxZ: 60, biome: 'cavern', musicTrack: 'harmony', skyHex: '#141312', fogStart: 22, fogEnd: 56 },
  { id: 'stronghold_of_security', name: 'Stronghold of Security', minX: 820, maxX: 1020, minZ: 70, maxZ: 244, biome: 'cavern', musicTrack: 'battle_fanfare', skyHex: '#181214', fogStart: 22, fogEnd: 58 },
  { id: 'varrock_dungeon', name: 'Edgeville Dungeon', minX: 820, maxX: 918, minZ: 254, maxZ: 352, biome: 'cavern', musicTrack: 'battle_fanfare', skyHex: '#121318', fogStart: 22, fogEnd: 58 },
  { id: 'varrock_sewers', name: 'Varrock Sewers', minX: 924, maxX: 1020, minZ: 254, maxZ: 352, biome: 'cavern', musicTrack: 'spooky', skyHex: '#101614', fogStart: 22, fogEnd: 56 },
  { id: 'dwarven_mine', name: 'Dwarven Mine & Mining Guild', minX: 820, maxX: 918, minZ: 362, maxZ: 466, biome: 'cavern', musicTrack: 'barbarianism', skyHex: '#181614', fogStart: 24, fogEnd: 60 },
  { id: 'asgarnian_ice_dungeon', name: 'Asgarnian Ice Dungeon', minX: 924, maxX: 1020, minZ: 362, maxZ: 460, biome: 'snow', musicTrack: 'battle_fanfare', skyHex: '#1A2838', fogStart: 24, fogEnd: 62 },
  { id: 'karamja_dungeon', name: 'Karamja Volcano & Crandor Cavern', minX: 820, maxX: 918, minZ: 476, maxZ: 580, biome: 'cavern', musicTrack: 'battle_fanfare', skyHex: '#2A120E', fogStart: 24, fogEnd: 60 },
  { id: 'draynor_crypt', name: 'Draynor Manor Basement & Crypt', minX: 924, maxX: 1020, minZ: 476, maxZ: 570, biome: 'spooky', musicTrack: 'spooky', skyHex: '#100E16', fogStart: 20, fogEnd: 52 },
  { id: 'wizards_basement', name: "Wizards' Tower Basement", minX: 820, maxX: 886, minZ: 590, maxZ: 652, biome: 'cavern', musicTrack: 'spooky', skyHex: '#141620', fogStart: 22, fogEnd: 56 },
  { id: 'corsair_dungeon', name: 'Corsair Cove Dungeon', minX: 894, maxX: 1018, minZ: 590, maxZ: 672, biome: 'cavern', musicTrack: 'battle_fanfare', skyHex: '#141A1E', fogStart: 24, fogEnd: 60 },
  { id: 'camdozaal', name: 'Ruins of Camdozaal', minX: 820, maxX: 918, minZ: 682, maxZ: 780, biome: 'cavern', musicTrack: 'spooky', skyHex: '#181422', fogStart: 24, fogEnd: 62 },
  { id: 'rune_essence_mine', name: 'Rune Essence Mine', minX: 924, maxX: 1020, minZ: 682, maxZ: 780, biome: 'altar', musicTrack: 'spooky', skyHex: '#B8D4EA', fogStart: 32, fogEnd: 88 },
  { id: 'air_altar', name: 'Air Altar Temple', minX: 820, maxX: 884, minZ: 792, maxZ: 860, biome: 'altar', musicTrack: 'spooky', skyHex: '#C8DCF2', fogStart: 36, fogEnd: 92 },
  { id: 'mind_altar', name: 'Mind Altar Temple', minX: 888, maxX: 952, minZ: 792, maxZ: 860, biome: 'altar', musicTrack: 'spooky', skyHex: '#D8C89C', fogStart: 36, fogEnd: 92 },
  { id: 'water_altar', name: 'Water Altar Temple', minX: 956, maxX: 1020, minZ: 792, maxZ: 860, biome: 'altar', musicTrack: 'sea_shanty', skyHex: '#8EC2E8', fogStart: 36, fogEnd: 92 },
  { id: 'earth_altar', name: 'Earth Altar Temple', minX: 820, maxX: 884, minZ: 870, maxZ: 938, biome: 'altar', musicTrack: 'yesteryear', skyHex: '#B8A682', fogStart: 36, fogEnd: 92 },
  { id: 'fire_altar', name: 'Fire Altar Temple', minX: 888, maxX: 952, minZ: 870, maxZ: 938, biome: 'altar', musicTrack: 'battle_fanfare', skyHex: '#4A1E14', fogStart: 32, fogEnd: 82 },
  { id: 'body_altar', name: 'Body Altar Temple', minX: 956, maxX: 1020, minZ: 870, maxZ: 938, biome: 'altar', musicTrack: 'spooky', skyHex: '#A6A2C4', fogStart: 36, fogEnd: 92 },
  // Wave 4 Free Bonus Realms!
  { id: 'kbd_lair', name: 'King Black Dragon Lair', minX: 818, maxX: 864, minZ: 940, maxZ: 978, biome: 'cavern', musicTrack: 'kbd_lair', skyHex: '#280C0A', fogStart: 22, fogEnd: 62, multiCombat: true },
  { id: 'giant_mole_lair', name: 'Falador Mole Lair', minX: 868, maxX: 946, minZ: 940, maxZ: 978, biome: 'cavern', musicTrack: 'spooky', skyHex: '#181410', fogStart: 20, fogEnd: 56, multiCombat: true },
  { id: 'zanaris', name: 'Zanaris — Fairy City', minX: 950, maxX: 1020, minZ: 940, maxZ: 978, biome: 'altar', musicTrack: 'zanaris', skyHex: '#283654', fogStart: 28, fogEnd: 80 },
  { id: 'taverley_dungeon', name: 'Taverley Dungeon', minX: 818, maxX: 928, minZ: 980, maxZ: 1018, biome: 'cavern', musicTrack: 'kbd_lair', skyHex: '#141620', fogStart: 22, fogEnd: 60 },
  { id: 'barrows_crypt', name: 'Barrows Crypt', minX: 932, maxX: 1020, minZ: 980, maxZ: 1018, biome: 'spooky', musicTrack: 'morytania', skyHex: '#121814', fogStart: 18, fogEnd: 52 },
  // Wave 6 Ultimate Free Endgame Realms (NW Deep-Void x: 2..114, z: 2..300 — non-Wilderness!)
  { id: 'tzhaar_fight_cave', name: 'TzHaar Fight Cave', minX: 20, maxX: 92, minZ: 14, maxZ: 76, biome: 'cavern', musicTrack: 'tzhaar_fight_cave', skyHex: '#2C0A06', fogStart: 22, fogEnd: 60, multiCombat: true },
  { id: 'god_wars_dungeon', name: 'God Wars Dungeon (Bandos)', minX: 20, maxX: 92, minZ: 116, maxZ: 178, biome: 'snow', musicTrack: 'god_wars', skyHex: '#18283A', fogStart: 24, fogEnd: 64, multiCombat: true },
  { id: 'slayer_tower', name: 'Morytania Slayer Tower', minX: 18, maxX: 96, minZ: 222, maxZ: 284, biome: 'spooky', musicTrack: 'morytania', skyHex: '#16121C', fogStart: 20, fogEnd: 56 },
  // Wave 10 New Real OSRS Underground Realms (NW Deep-Void x: 2..114, z: 304..392, wildernessLevel=0!)
  { id: 'lumbridge_swamp_caves', name: 'Lumbridge Swamp Caves', minX: 2, maxX: 68, minZ: 304, maxZ: 358, biome: 'cavern', musicTrack: 'spooky', skyHex: '#0F1618', fogStart: 20, fogEnd: 54 },
  { id: 'draynor_crypt', name: 'Draynor Sewers', minX: 69, maxX: 114, minZ: 304, maxZ: 345, biome: 'cavern', musicTrack: 'spooky', skyHex: '#141512', fogStart: 18, fogEnd: 50 },
  { id: 'draynor_crypt', name: "Melzar's Maze Basement", minX: 69, maxX: 114, minZ: 346, maxZ: 392, biome: 'spooky', musicTrack: 'spooky', skyHex: '#121016', fogStart: 18, fogEnd: 50 },
  { id: 'wizards_basement', name: 'Mage Bank Cavern', minX: 2, maxX: 68, minZ: 359, maxZ: 392, biome: 'cavern', musicTrack: 'spooky', skyHex: '#141220', fogStart: 22, fogEnd: 58 },
];

export const dungeonsRegion: RegionModule = {
  id: 'dungeons',
  name: 'Underground Dungeons & Elemental Runecrafting Altars',
  bounds: { minX: 815, maxX: 1023, minZ: 4, maxZ: 1018 },
  npcSpawns: dungeonSpawns,
  zones: DUNGEON_ZONES,
  build(wb: WorldBuilder): void {
    resetDungeonGuards();
    // Ensure entire cavern strip is clean void-black & unwalkable before carving our realms
    wb.fillRect(0, 815, 4, 1023, 1018, TileUnderlay.VOID_BLACK, TileOverlay.NONE, false);
    for (let z = 4; z <= 1018; z++) {
      const row = z * 1024;
      for (let x = 815; x <= 1023; x++) {
        wb.collision[row + x] |= CollisionFlag.UNWALKABLE;
      }
    }
    wb.markHandAuthored(815, 4, 1023, 1018);

    buildTutorialCave(wb);
    buildLumbridgeCellar(wb);
    buildStrongholdOfSecurity(wb);
    buildEdgevilleDungeon(wb);
    buildVarrockSewers(wb);
    buildDwarvenMineAndGuild(wb);
    buildAsgarnianIceDungeon(wb);
    buildKaramjaAndElvargDungeon(wb);
    buildDraynorManorSubterranean(wb);
    buildWizardsTowerBasement(wb);
    buildCorsairOgressDungeon(wb);
    buildRuinsOfCamdozaal(wb);
    buildRuneEssenceMine(wb);
    buildSixRunecraftingAltars(wb);
    // Wave 4 Free Bonus Realms!
    buildKbdLair(wb);
    buildGiantMoleLair(wb);
    buildZanarisGlade(wb);
    buildTaverleyDungeon(wb);
    buildBarrowsCrypt(wb);
    // Wave 6 Ultimate Free Endgame Realms + Wave 10 4 New Underground Realms (NW Deep-Void, wildernessLevel=0!)
    wb.markHandAuthored(2, 2, 114, 392);
    buildTzhaarFightCave(wb);
    buildGodWarsDungeon(wb);
    buildSlayerTower(wb);
    buildLumbridgeSwampCaves(wb);
    buildDraynorSewers(wb);
    buildMelzarsMazeBasement(wb);
    buildMageBankCavern(wb);
  },
};
