// Hand-Authored Region Module [R02]: Lumbridge, River Lum, Farms, Mill Lane Mill,
// Champions' Guild & Emerald-Teal Lumbridge Swamp (`x: 377..499, z: 668..936`)
// Every landmark, river bend, road, field, pen & swamp pool traced directly off
// `/tmp/osrs-refs/grid-crops/z11_lumbridge_swamp_grid.png` (locked 2.10 px/tile +12,+10)!

import {
  CollisionFlag,
  FULL_WALK_BLOCK,
  Plane,
  TileOverlay,
  TileUnderlay,
  WORLD_SIZE,
  WallEdgeKind,
  ZoneDef,
} from '../types.js';
import { NpcSpawnDef } from '../npcs.js';
import { AgilityObstacleDef } from '../worldMap.js';
import { RegionModule, TreeSpec, WorldBuilder } from '../worldBuilder.js';
import { DUNGEON_PORTALS } from './dungeons.js';

/** Canonical Lumbridge anchors exported for server spawns, quests, canoes & dungeon return links. */
export const LUMBRIDGE_ANCHORS = {
  spawn: { x: 450, z: 825, plane: 0 as Plane },
  castleCourtyard: { x: 449, z: 825, plane: 0 as Plane },
  castleKitchenRange: { x: 437, z: 833, plane: 0 as Plane },
  castleCellarTrapdoor: { x: 442, z: 834, plane: 0 as Plane },
  castleCellarDest: { x: 942, z: 24, plane: 0 as Plane },
  castleBankBooth: { x: 439, z: 818, plane: 2 as Plane },
  lumbridgeChurchAltar: { x: 477, z: 830, plane: 0 as Plane },
  restlessGhostCoffin: { x: 474, z: 847, plane: 0 as Plane },
  deathsDomainPortal: { x: 467, z: 836, plane: 0 as Plane },
  deathNpc: { x: 468, z: 838, plane: 0 as Plane },
  shearedRamPub: { x: 445, z: 798, plane: 0 as Plane },
  generalStore: { x: 448, z: 785, plane: 0 as Plane },
  bobsAxes: { x: 456, z: 840, plane: 0 as Plane },
  lumbridgeBridge: { x: 474, z: 805, plane: 0 as Plane },
  millLaneMill: { x: 397, z: 727, plane: 0 as Plane },
  fredFarmhouse: { x: 414, z: 714, plane: 0 as Plane },
  championsGuild: { x: 428, z: 678, plane: 0 as Plane },
  waterAltarRuins: { x: 397, z: 914, plane: 0 as Plane },
  waterAltarDest: { x: 988, z: 842, plane: 0 as Plane },
  zanarisShed: { x: 435, z: 897, plane: 0 as Plane },
  zanarisShedPortal: { x: 438, z: 897, plane: 0 as Plane },
  swampCaveEntrance: { x: 438, z: 907, plane: 0 as Plane },
  swampCaveDest: {
    x: DUNGEON_PORTALS.lumbridgeSwampCaves.entry.x,
    z: DUNGEON_PORTALS.lumbridgeSwampCaves.entry.z,
    plane: 0 as Plane,
  },
  canoeLumbridge: { x: 469, z: 818, plane: 0 as Plane },
  canoeLumbridgeNorth: { x: 464, z: 788, plane: 0 as Plane },
  canoeFarmCrossing: { x: 452, z: 756, plane: 0 as Plane },
  canoeChampionsGuild: { x: 432, z: 696, plane: 0 as Plane },
} as const;

/**
 * Emits mathematically airtight 8-sided octagonal walls (4 flat cardinal faces + 4 smooth 45-degree
 * NW_DIAG / NE_DIAG chamfers) around an `OctagonFootprint(cx, cz, r, cut)`.
 */
function emitOctagonPerimeterWalls(
  wb: WorldBuilder,
  plane: Plane,
  cx: number,
  cz: number,
  r: number,
  cut: number,
  wallKind: WallEdgeKind,
  buildingId: number,
  opts?: {
    door?: { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W'; kind?: WallEdgeKind };
    windows?: readonly { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W' }[];
  }
): void {
  const h = r - cut;
  const winSet = new Set((opts?.windows ?? []).map((w) => `${w.x}:${w.z}:${w.edge}`));
  const placeCardinal = (x: number, z: number, edge: 'N' | 'S' | 'E' | 'W') => {
    if (opts?.door && opts.door.x === x && opts.door.z === z && opts.door.edge === edge) {
      wb.addWall(plane, x, z, edge, opts.door.kind ?? 'door_wood', buildingId, { interactive: true });
    } else if (winSet.has(`${x}:${z}:${edge}`)) {
      wb.addWall(plane, x, z, edge, 'wall_window', buildingId);
    } else {
      wb.addWall(plane, x, z, edge, wallKind, buildingId);
    }
  };
  for (let x = cx - h; x <= cx + h; x++) {
    placeCardinal(x, cz - r, 'N');
    placeCardinal(x, cz + r, 'S');
  }
  for (let z = cz - h; z <= cz + h; z++) {
    placeCardinal(cx - r, z, 'W');
    placeCardinal(cx + r, z, 'E');
  }
  for (let k = 0; k < cut; k++) {
    wb.addWall(plane, cx + h + 1 + k, cz - r + k, 'NE_DIAG', wallKind, buildingId);
    wb.addWall(plane, cx + r - k, cz + h + 1 + k, 'NW_DIAG', wallKind, buildingId);
    wb.addWall(plane, cx - h - 1 - k, cz + r - k, 'NE_DIAG', wallKind, buildingId);
    wb.addWall(plane, cx - r + k, cz - h - 1 - k, 'NW_DIAG', wallKind, buildingId);
  }
}

/** Carves a smooth organic winding River Lum channel along waypoints. */
function paintRiverPolyline(
  wb: WorldBuilder,
  waypoints: readonly [number, number, number][], // [x, z, halfWidth]
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
): void {
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x1, z1, r1] = waypoints[i];
    const [x2, z2, r2] = waypoints[i + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1) * 2;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x1 + (x2 - x1) * t;
      const cz = z1 + (z2 - z1) * t;
      const rad = r1 + (r2 - r1) * t;
      const ir = Math.ceil(rad + 1);
      for (let dz = -ir; dz <= ir; dz++) {
        for (let dx = -ir; dx <= ir; dx++) {
          const tx = Math.round(cx + dx);
          const tz = Math.round(cz + dz);
          if (tx < bounds.minX || tx > bounds.maxX || tz < bounds.minZ || tz > bounds.maxZ) continue;
          if (Math.hypot(tx - cx, tz - cz) <= rad) {
            const idx = tz * WORLD_SIZE + tx;
            wb.underlays[idx] = TileUnderlay.WATER_BED;
            wb.overlays[idx] = TileOverlay.WATER_RIVER;
            wb.overlayShapes[idx] = 1;
            wb.collision[idx] |= CollisionFlag.WATER;
          }
        }
      }
    }
  }
}

/** Paints a crisp 1-, 2-, or 3-tile-wide curved OSRS road/footpath without diagonal slab bloat. */
function paintCrispPath(
  wb: WorldBuilder,
  waypoints: readonly [number, number][],
  overlay: number,
  width: 1 | 2 | 3 = 2
): void {
  const shift = width === 2 ? 0.5 : 0;
  const rad = width === 1 ? 0.52 : width === 2 ? 0.78 : 1.22;
  const ceilR = Math.ceil(rad + 1);
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x1, z1] = waypoints[i];
    const [x2, z2] = waypoints[i + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1) * 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x1 + (x2 - x1) * t + shift;
      const cz = z1 + (z2 - z1) * t + shift;
      for (let dz = -ceilR; dz <= ceilR; dz++) {
        for (let dx = -ceilR; dx <= ceilR; dx++) {
          const tx = Math.round(cx + dx);
          const tz = Math.round(cz + dz);
          if (tx < 0 || tz < 0 || tx >= WORLD_SIZE || tz >= WORLD_SIZE) continue;
          if (Math.hypot(tx - cx, tz - cz) > rad) continue;
          const idx = tz * WORLD_SIZE + tx;
          if (wb.collision[idx] & CollisionFlag.WATER) continue;
          if (wb.buildingIds[idx] !== 0) continue;
          wb.overlays[idx] = overlay;
          wb.overlayShapes[idx] = 1;
        }
      }
    }
  }
}

const LUMBRIDGE_ZONES: readonly ZoneDef[] = [
  {
    id: 'champions_guild',
    name: "Champions' Guild",
    minX: 412,
    maxX: 462,
    minZ: 668,
    maxZ: 702,
    biome: 'temperate',
    musicTrack: 'medieval',
    skyHex: '#88BFE8',
    fogStart: 56,
    fogEnd: 140,
  },
  {
    id: 'lumbridge_swamp',
    name: 'Lumbridge Swamp',
    minX: 377,
    maxX: 484,
    minZ: 854,
    maxZ: 936,
    biome: 'swamp',
    musicTrack: 'swamp_song',
    skyHex: '#6A8B7A',
    fogStart: 42,
    fogEnd: 108,
  },
  {
    id: 'lumbridge',
    name: 'Lumbridge',
    minX: 377,
    maxX: 499,
    minZ: 668,
    maxZ: 853,
    biome: 'temperate',
    musicTrack: 'harmony',
    skyHex: '#86BFE9',
    fogStart: 58,
    fogEnd: 144,
  },
];

const LUMBRIDGE_AGILITY: readonly AgilityObstacleDef[] = [
  { id: 'lumb_log', course: 'lumbridge', name: 'Log balance', action: 'Walk-across', reqLevel: 1, xp: 10, ticks: 3, startX: 472, startZ: 811, startPlane: 0, endX: 472, endZ: 814, endPlane: 0 },
  { id: 'lumb_wall', course: 'lumbridge', name: 'Low wall', action: 'Climb-over', reqLevel: 1, xp: 10, ticks: 2, startX: 473, startZ: 816, startPlane: 0, endX: 475, endZ: 818, endPlane: 0 },
  { id: 'lumb_stones', course: 'lumbridge', name: 'Stepping stones', action: 'Cross', reqLevel: 1, xp: 15, ticks: 4, startX: 476, startZ: 819, startPlane: 0, endX: 477, endZ: 821, endPlane: 0 },
  { id: 'lumb_net', course: 'lumbridge', name: 'Cargo net', action: 'Climb-over', reqLevel: 1, xp: 30, ticks: 3, startX: 477, startZ: 823, startPlane: 0, endX: 474, endZ: 823, endPlane: 0, isLapEnd: true },
];

let nextLumbSpawnId = 1100;
function lsp(typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): NpcSpawnDef {
  return { id: nextLumbSpawnId++, typeId, x, z, plane, facing };
}

const LUMBRIDGE_NPC_SPAWNS: readonly NpcSpawnDef[] = [
  // Lumbridge Castle (P0 Kitchen, P1 Duke Horacio, P2 Rooftop Bank)
  lsp('lumbridge_cook', 439, 832, 0, 192),
  lsp('duke_horacio', 439, 825, 1, 192),
  lsp('banker', 438, 816, 2, 0),
  lsp('banker', 439, 816, 2, 0),
  lsp('banker', 440, 816, 2, 0),

  // Lumbridge Courtyard, Town Shops, Pub, Tutor Camp & Citizens
  lsp('guard', 454, 823, 0, 192),
  lsp('guard', 454, 827, 0, 192),
  lsp('man', 448, 827, 0, 0),
  lsp('woman', 455, 825, 0, 64),
  lsp('man', 458, 816, 0, 128),
  lsp('woman', 462, 822, 0, 0),
  lsp('man', 444, 808, 0, 192),
  lsp('shop_lumbridge_general', 448, 784, 0, 0),
  lsp('shop_bob', 456, 840, 0, 128),
  lsp('shop_sheared_ram', 445, 796, 0, 0),
  lsp('veos', 447, 799, 0, 64), // X Marks the Spot inside The Sheared Ram!
  lsp('melee_tutor', 428, 789, 0, 192),
  lsp('magic_tutor', 426, 792, 0, 192),
  lsp('ranged_tutor', 431, 792, 0, 64),

  // Lumbridge Church & Iron-Fenced Graveyard
  lsp('father_aereck', 474, 830, 0, 64),
  lsp('death_reaper', 468, 838, 0, 64), // Death (Grim Reaper) standing beside Death's Domain at Lumbridge Church Graveyard!
  lsp('count_check', 468, 844, 0, 192),
  lsp('restless_ghost', 474, 846, 0, 0),
  lsp('zombie', 469, 850, 0),
  lsp('zombie', 478, 850, 0),

  // Lumbridge Canoe Station (`Barfy Bill` beside River Lum!)
  lsp('barfy_bill', 468, 818, 0, 192),

  // Fred's Farmhouse, Sheep Pen (10 shearable sheep!) & Mill Lane Mill (`Millie Miller` + Farmers)
  lsp('fred_the_farmer', 414, 714, 0, 0),
  lsp('millie_miller', 397, 727, 0, 0),
  lsp('farmer', 397, 734, 0, 0),
  lsp('farmer', 406, 720, 0, 192),
  lsp('farmer', 448, 760, 0, 64),
  ...([
    [417, 725], [422, 725], [428, 726], [434, 726], [438, 729],
    [418, 733], [424, 735], [431, 736], [437, 738], [426, 741],
  ] as const).map(([sx, sz]) => lsp('sheep', sx, sz, 0)),

  // Champions' Guild (P0 Guildmaster + P1 Scavvo & Valaine) & West Chicken Garden
  lsp('guildmaster', 428, 677, 0, 0),
  lsp('scavvo', 429, 679, 1, 192),
  lsp('valaine', 425, 676, 1, 64),
  lsp('chicken', 418, 676, 0),
  lsp('chicken', 420, 678, 0),
  lsp('chicken', 418, 680, 0),

  // Stone Chicken Coop & Farmyard (East/North of River Lum, 454..468, 738..750)
  ...([
    [457, 741], [461, 741], [465, 742], [458, 745],
    [462, 746], [466, 747], [459, 748], [464, 749],
  ] as const).map(([cx, cz]) => lsp('chicken', cx, cz, 0)),

  // East River Cow Pasture (2 Milkable Dairy Cows + 9 Cows, 2x2 SW-anchored!)
  lsp('dairy_cow', 477, 746, 0),
  lsp('dairy_cow', 488, 748, 0),
  ...([
    [476, 740], [483, 740], [491, 741],
    [475, 754], [483, 756], [491, 756],
    [477, 764], [485, 765], [492, 766],
  ] as const).map(([cx, cz]) => lsp('cow', cx, cz, 0)),

  // Ruined Goblin House & East Meadow (478..495, 786..816) — incl. 4 prominent Wave 14 Level-5 Goblins along main road!
  ...([
    [480, 790, false], [487, 791, false], [492, 795, true], [484, 800, false],
    [490, 802, true], [481, 809, false], [488, 810, true], [494, 811, false],
    [487, 815, false], [492, 787, true],
    [482, 804, true], [485, 812, true], [489, 797, true], [483, 793, true],
  ] as const).map(([gx, gz, lv5]) => lsp(lv5 ? 'goblin_lvl5' : 'goblin', gx, gz, 0)),

  // Swimming Ducks along River Lum & West Lumbridge Pond (100% pure open WATER tiles w/ 4 adjacent pure-water neighbors!)
  lsp('duck', 475, 810, 0),
  lsp('duck', 471, 797, 0),
  lsp('duck', 451, 748, 0),
  lsp('duck', 431, 695, 0),
  lsp('duck', 395, 810, 0),
  lsp('duck', 404, 811, 0),

  // Emerald-Teal Lumbridge Swamp (Father Urhney, Abigale, Shamus & Warrior for Lost City, Frogs, Giant Rats, Spiders, Imps!)
  lsp('father_urhney', 396, 889, 0, 192),
  lsp('abigale', 468, 906, 0, 128), // Misthalin Mystery!
  lsp('shamus', 432, 897, 0, 192), // Lost City quest start beside Zanaris Shed!
  lsp('warrior_adventurer', 429, 892, 0, 128), // Lost City adventurers' camp in Lumbridge Swamp!
  ...([
    [392, 864], [412, 862], [430, 868], [448, 864], [462, 876],
  ] as const).map(([fx, fz]) => lsp('frog', fx, fz, 0)),
  ...([
    [398, 878], [414, 884], [440, 880], [458, 886], [424, 898],
  ] as const).map(([fx, fz]) => lsp('giant_frog', fx, fz, 0)),
  ...([
    [400, 876], [426, 872], [432, 886], [446, 892], [410, 896], [454, 880],
  ] as const).map(([rx, rz]) => lsp('giant_rat', rx, rz, 0)),
  ...([
    [383, 884], [418, 890], [448, 876], [430, 904],
  ] as const).map(([sx, sz]) => lsp('giant_spider', sx, sz, 0)),
  lsp('imp', 428, 842, 0),
  lsp('imp', 404, 774, 0),
];

export const lumbridgeRegion: RegionModule = {
  id: 'lumbridge',
  name: 'Lumbridge & Swamp',
  bounds: { minX: 377, maxX: 499, minZ: 668, maxZ: 936 },
  zones: LUMBRIDGE_ZONES,
  npcSpawns: LUMBRIDGE_NPC_SPAWNS,
  agilityObstacles: LUMBRIDGE_AGILITY,

  build(wb: WorldBuilder): void {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    wb.markHandAuthored(minX, minZ, maxX, maxZ);

    // ------------------------------------------------------------------------
    // 1. CONTINUOUS S-CURVED RIVER LUM, WEST POND & 3 AUTHENTIC BRIDGES
    // ------------------------------------------------------------------------
    // Re-enforce continuous River Lum where text labels interrupted `refTerrainMask`
    paintRiverPolyline(
      wb,
      [
        [382, 670, 2.5],
        [394, 678, 2.5],
        [406, 679, 2.5],
        [424, 686, 2.5],
        [440, 696, 2.6],
        [446, 712, 2.6],
        [446, 732, 2.6],
        [452, 748, 2.6],
        [462, 764, 2.7],
        [470, 782, 2.7],
        [474, 804, 2.8],
        [482, 822, 2.9],
        [490, 838, 3.0],
        [492, 858, 3.2],
        [486, 878, 4.0],
        [484, 900, 6.0],
        [484, 914, 8.0],
      ],
      this.bounds
    );

    // West Lumbridge Circular Pond (`(398, 810)` directly off `z11_lumbridge_swamp_grid.png`!)
    wb.setWaterEllipse(398, 810, 5.2, 4.4, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_LUMBRIDGE);
    wb.addProp({ modelId: 'lily_pad', name: 'Lily pad', examine: 'Floating pond lotus.', x: 397, z: 809, solid: false });
    wb.addProp({ modelId: 'lily_pad', name: 'Lily pad', examine: 'Floating pond lotus.', x: 400, z: 811, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Pond reeds', examine: 'Cattails along the pond edge.', x: 393, z: 810, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Pond reeds', examine: 'Cattails along the pond edge.', x: 403, z: 810, solid: false });

    // 3 Bridges across River Lum (crisp 2–3 tile OSRS widths, clearing water collision!)
    // 1) Main Lumbridge Arched Stone Bridge (`468..480, 805`, exact 3 tiles wide!)
    wb.paintBridge(468, 805, 480, 805, TileOverlay.CASTLE_FLAGSTONE, 3);
    for (let bx = 470; bx <= 478; bx++) {
      wb.addWall(0, bx, 804, 'N', 'wall_low_stone', 0);
      wb.addWall(0, bx, 806, 'S', 'wall_low_stone', 0);
    }
    // 2) North Farm Wooden Footbridge (`464..474, 778..779`, crisp 2 tiles wide — south of Cottage z<=776, north of Furnace z>=781, both abutments on dry land!)
    wb.paintBridge(464, 778, 473, 778, TileOverlay.TIMBER_PLANK, 2);
    // 3) Champions' Guild / River Lum North Footbridge (`406, 674..686`, crisp 2 tiles wide — registered first-class 3D bridge!)
    wb.paintBridge(406, 674, 406, 686, TileOverlay.TIMBER_PLANK, 2);

    // ------------------------------------------------------------------------
    // 1B. WAVE 10 3D TOPOGRAPHY — LUMBRIDGE VALLEY, HILLTOPS & RIVER LUM
    //     Matched 1:1 to `docs/WAVE10_SOUTH_OBLIQUE_AND_FLOORS.md` (`v01`–`v03`)!
    // ------------------------------------------------------------------------
    // Rolling West Terrace, Sheep Farm, Mill Lane Hilltop, H.A.M. Hill, Castle Mound, East Bank & Champions' Guild
    wb.sculptPlateau(440, 778, 476, 848, 1.4, { apron: 7, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(382, 705, 425, 760, 2.5, { apron: 8, mode: 'max', falloff: 'smooth' });
    wb.sculptHill(492, 785, 22, 42, 2.4, { mode: 'max', falloff: 'gentle' });
    wb.sculptHill(397, 727, 26, 24, 4.0, { mode: 'max', flatTopRatio: 0.35, falloff: 'smooth' });
    wb.sculptHill(378, 792, 16, 14, 3.4, { mode: 'max', falloff: 'steep' });
    wb.sculptPlateau(414, 670, 458, 698, 1.8, { apron: 6, mode: 'max', falloff: 'smooth' });
    wb.sculptHill(438, 825, 18, 18, 3.4, { mode: 'max', flatTopRatio: 0.45, falloff: 'smooth' });

    // Lumbridge Swamp SE Cliff Quarry Rim + Sunken Mining Crater (`453..469, 893..907`)
    wb.sculptHill(461, 900, 15, 13, 1.9, { mode: 'max', flatTopRatio: 0.5, falloff: 'smooth' });
    wb.sculptPlateau(456, 896, 466, 904, 0.45, { apron: 3, mode: 'set', falloff: 'steep' });

    // Carve Continuous S-Curved River Lum Valley AFTER hills/plateaus so river stays recessed at 0.0m (`waterY = -0.18m`)
    wb.carveRiverValley(
      [
        [382, 670],
        [394, 678],
        [406, 679],
        [424, 686],
        [440, 696],
        [446, 712],
        [446, 732],
        [452, 748],
        [462, 764],
        [470, 782],
        [474, 804],
        [482, 822],
        [490, 838],
        [492, 858],
        [486, 878],
        [484, 900],
        [484, 914],
      ],
      14,
      { channelHalfWidth: 5, floorY: 0.0, falloff: 'smooth' }
    );

    // West Lumbridge Recessed Duck Pond (`(398, 810)`, elevated water surface `+0.55m` inside `+1.6m` meadow bowl)
    wb.sculptPlateau(386, 798, 412, 824, 1.6, { apron: 7, mode: 'max', falloff: 'smooth' });
    wb.sculptValley(398, 810, 11, 10, 1.25, { flatFloorRatio: 0.5, minFloorY: 0.35, falloff: 'smooth' });
    wb.setWaterBasinHeight(388, 800, 410, 820, 0.55);

    // Dead-Level Building & Courtyard Terraces (Keep `+3.4m` stepping cleanly across `x=445..446` to Courtyard `+1.8m`!)
    wb.setBuildingTerrace(431, 814, 444, 836, 3.4, 4); // Lumbridge Castle Keep
    wb.setBuildingTerrace(447, 817, 454, 833, 1.8, 3); // Lumbridge Castle Courtyard & Gatehouse
    wb.setBuildingTerrace(393, 723, 401, 731, 4.0, 5); // Mill Lane Mill Hilltop
    wb.setBuildingTerrace(410, 710, 418, 717, 2.5, 4); // Fred's Farmhouse
    wb.setBuildingTerrace(445, 782, 451, 787, 1.4, 4); // Lumbridge General Store
    wb.setBuildingTerrace(460, 781, 466, 786, 1.2, 3); // Lumbridge Furnace
    wb.setBuildingTerrace(442, 795, 449, 801, 1.4, 4); // The Sheared Ram
    wb.setBuildingTerrace(455, 797, 460, 802, 1.4, 3); // Lumbridge Town Cottage
    wb.setBuildingTerrace(459, 813, 463, 817, 1.3, 3); // Lumbridge Castle NE Cottage
    wb.setBuildingTerrace(464, 826, 478, 838, 1.4, 4); // Lumbridge Church
    wb.setBuildingTerrace(472, 845, 476, 849, 1.2, 3); // Lumbridge Graveyard Crypt
    wb.setBuildingTerrace(453, 837, 459, 842, 1.4, 4); // Bob's Brilliant Axes
    wb.setBuildingTerrace(476, 782, 480, 786, 1.2, 3); // Lumbridge East Bank Cottage
    wb.setBuildingTerrace(455, 731, 460, 736, 1.4, 4); // Lumbridge East Farmhouse
    wb.setBuildingTerrace(422, 672, 433, 682, 1.8, 4); // Champions' Guild
    wb.setBuildingTerrace(393, 887, 398, 892, 0.75, 3); // Father Urhney's Shack
    wb.setBuildingTerrace(435, 895, 439, 899, 0.75, 3); // Zanaris Shed

    // ------------------------------------------------------------------------
    // 2. PRESERVE PIXEL-EXACT REF ROADS + CRISP 2-TILE BRIDGE & VILLAGE SPURS
    // ------------------------------------------------------------------------
    // Clean village hub links & bridge connectors (preserving `refTerrainMask.ts` curved rural lanes!)
    paintCrispPath(
      wb,
      [
        [377, 796],
        [398, 798],
        [418, 804],
        [436, 808],
        [456, 808],
        [467, 805],
        [481, 805],
        [490, 816],
        [499, 825],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Castle Courtyard front cobblestone plaza & Church / Bob's Axes lane
    wb.fillRect(0, 453, 823, 458, 827, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.COBBLESTONE, true);
    paintCrispPath(
      wb,
      [
        [455, 808],
        [455, 825],
        [450, 825],
      ],
      TileOverlay.COBBLESTONE,
      2
    );
    paintCrispPath(
      wb,
      [
        [456, 825],
        [460, 830],
        [463, 830],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Short clean North Bridge -> Champions' Guild spur (`406, 672..686 -> 428, 684`)
    paintCrispPath(
      wb,
      [
        [406, 686],
        [406, 672],
        [416, 672],
        [428, 684],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Short clean village spine connecting Pub / General Store / North Bridge (`452, 778..808`) + East Bank Cow Pasture spur!
    paintCrispPath(
      wb,
      [
        [455, 808],
        [453, 792],
        [453, 778],
        [464, 778],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    paintCrispPath(
      wb,
      [
        [474, 778],
        [483, 778],
        [484, 774],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Subtle 1-tile muddy trail from Father Urhney -> Water Altar north gate (ZERO highway across Swamp!)
    paintCrispPath(
      wb,
      [
        [400, 889],
        [399, 898],
        [397, 905],
      ],
      TileOverlay.DIRT_PATH,
      1
    );

    // ------------------------------------------------------------------------
    // 3. LUMBRIDGE CASTLE (`432..452, 814..836` — COMPACT ~21x23 COMPOSITE!)
    //    NOT a giant 31x33 rectangle: 13x21 Keep (3F) + Walled Sunlit East Courtyard
    //    + Twin Gatehouse Arches + NW/SW Spiral Stair Turrets + P0 Cellar Trapdoor!
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: 'Lumbridge Castle',
      wallKind: 'wall_castle',
      buildingStyle: 'medieval_stone',
      roofStyle: 'battlement',
      roofColor: '#72757A',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          shapes: [{ minX: 432, maxX: 444, minZ: 815, maxZ: 835 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [
            // Grand Foyer Red Carpet Runner
            { minX: 436, maxX: 444, minZ: 824, maxZ: 826, overlay: TileOverlay.RED_CARPET },
            // North Dining Hall Royal Banquet Carpet (matching `osrs.world` L0 cutaway!)
            { minX: 437, maxX: 441, minZ: 817, maxZ: 819, overlay: TileOverlay.RED_CARPET },
            // South Kitchen Checkered Marble Floor!
            { minX: 435, maxX: 443, minZ: 829, maxZ: 835, overlay: TileOverlay.CHECKER_MARBLE },
          ],
        },
        {
          plane: 1,
          shapes: [{ minX: 432, maxX: 444, minZ: 815, maxZ: 835 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [
            // Duke Horacio's Royal Chamber Red Carpet
            { minX: 436, maxX: 443, minZ: 822, maxZ: 828, overlay: TileOverlay.RED_CARPET },
          ],
        },
        {
          plane: 2,
          shapes: [{ minX: 432, maxX: 444, minZ: 815, maxZ: 835 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [
            // Rooftop Bank Hall Wood & Royal-Blue Star Carpet!
            { minX: 435, maxX: 442, minZ: 815, maxZ: 823, overlay: TileOverlay.TIMBER_PLANK },
            { minX: 437, maxX: 441, minZ: 819, maxZ: 822, overlay: TileOverlay.BLUE_CARPET },
          ],
        },
      ],
      roofParts: [
        // Authentic 3-tier crenellated grey stone Lumbridge Castle Keep battlements (matching `osrs.world`!)
        { minX: 435, maxX: 442, minZ: 815, maxZ: 823, plane: 2, roofStyle: 'battlement', roofColor: '#72757A' },
        { minX: 435, maxX: 444, minZ: 824, maxZ: 835, plane: 2, roofStyle: 'battlement', roofColor: '#72757A' },
      ],
      towers: [
        // NW & SW Exterior Keep Corner Turrets (strictly outside interior stairwell rooms & collision-sealed!)
        { x: 431.0, z: 815.0, radius: 1.1, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'medieval_stone' },
        { x: 431.0, z: 836.0, radius: 1.1, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'medieval_stone' },
        // Twin East Outer Gatehouse Octagonal Turrets cleanly flanking the curtain wall & gatehouse arch (ZERO overlap!)
        { x: 453.0, z: 820.0, radius: 1.25, heightPlanes: 2, shape: 'octagon', capStyle: 'battlement', wallStyle: 'medieval_stone' },
        { x: 453.0, z: 831.0, radius: 1.25, heightPlanes: 2, shape: 'octagon', capStyle: 'battlement', wallStyle: 'medieval_stone' },
      ],
      openings: [
        // Grand East Castle Entrance from Courtyard into Foyer
        { plane: 0, x: 444, z: 824, edge: 'E' },
        { plane: 0, x: 444, z: 825, edge: 'E' },
        { plane: 0, x: 444, z: 826, edge: 'E' },
      ],
      doors: [
        // Back Kitchen Postern Door West (to Lumbridge Tree Patch!)
        { plane: 0, x: 432, z: 825, edge: 'W', kind: 'door_wood', name: 'Castle rear door' },
      ],
      partitions: [
        // --- PLANE 0: Kitchen (South), Grand Foyer (Center), Dining Hall (North), Stairwells (NW/SW) ---
        { plane: 0, axis: 'H', fixed: 829, from: 435, to: 444, edge: 'N', gaps: [{ at: 440, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 821, from: 435, to: 444, edge: 'S', gaps: [{ at: 440, kind: 'door_wood' }] },
        { plane: 0, axis: 'V', fixed: 434, from: 815, to: 819, edge: 'E', gaps: [{ at: 818, kind: 'wall_archway' }] },
        { plane: 0, axis: 'V', fixed: 434, from: 831, to: 835, edge: 'E', gaps: [{ at: 832, kind: 'wall_archway' }] },
        // --- PLANE 1: North Royal Bedrooms, Center Duke Horacio Chamber, South Spinning Wheel Room ---
        { plane: 1, axis: 'H', fixed: 821, from: 435, to: 444, edge: 'S', gaps: [{ at: 440, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 829, from: 435, to: 444, edge: 'N', gaps: [{ at: 440, kind: 'door_wood' }] },
        { plane: 1, axis: 'V', fixed: 434, from: 815, to: 835, edge: 'E', gaps: [{ at: 818, kind: 'wall_archway' }, { at: 825, kind: 'door_wood' }, { at: 832, kind: 'wall_archway' }] },
        // --- PLANE 2: North Enclosed Rooftop Bank Hall & Open South Battlements ---
        { plane: 2, axis: 'H', fixed: 823, from: 435, to: 442, edge: 'S', gaps: [{ at: 438, kind: 'wall_archway' }, { at: 439, kind: 'wall_archway' }] },
        { plane: 2, axis: 'V', fixed: 442, from: 815, to: 823, edge: 'E', gaps: [{ at: 820, kind: 'door_wood' }] },
        { plane: 2, axis: 'V', fixed: 434, from: 815, to: 823, edge: 'E', gaps: [{ at: 818, kind: 'wall_archway' }] },
      ],
      props: [
        // --- P0 KITCHEN (435..444, 829..835) ---
        {
          modelId: 'cooking_range',
          category: 'range',
          name: 'Cooking range',
          examine: "The Cook-o-matic 100! Reduces burn rate after Cook's Assistant.",
          plane: 0,
          x: 437,
          z: 833,
          rotation: 0,
          actions: ['Cook', 'Examine'],
          questTag: 'lumbridge_range',
        },
        {
          modelId: 'trapdoor_open',
          category: 'trapdoor',
          name: 'Trapdoor',
          examine: 'Descends into the Lumbridge Castle Cellar.',
          plane: 0,
          x: 442,
          z: 834,
          actions: ['Climb-down', 'Examine'],
          transition: {
            kind: 'trapdoor',
            fromPlane: 0,
            fromX: 442,
            fromZ: 834,
            downDest: { plane: 0, x: LUMBRIDGE_ANCHORS.castleCellarDest.x, z: LUMBRIDGE_ANCHORS.castleCellarDest.z },
          },
        },
        { modelId: 'table', name: 'Kitchen prep table', examine: 'Covered in baking bowls and flour.', plane: 0, x: 440, z: 831 },
        { modelId: 'chair', name: 'Kitchen stool', examine: 'Flour-dusted oak stool.', plane: 0, x: 440, z: 832 },
        { modelId: 'cupboard_wood', name: 'Glass larder cupboard', examine: 'Neatly stacked kitchenware.', plane: 0, x: 436, z: 830 },
        { modelId: 'flour_sacks', name: 'Flour sacks', examine: 'Fresh from Mill Lane Mill.', plane: 0, x: 443, z: 830 },
        { modelId: 'barrel', name: 'Larder barrel', examine: 'Salted Lumbridge provisions.', plane: 0, x: 436, z: 834 },
        { modelId: 'barrel', name: 'Milk churn', examine: 'Fresh Lumbridge cream.', plane: 0, x: 443, z: 832 },
        { modelId: 'crate', name: 'Kitchen crate', examine: 'Fresh apples and spices.', plane: 0, x: 439, z: 834 },
        { modelId: 'torch_sconce', name: 'Kitchen sconce', examine: 'Warm flickering wall torch.', plane: 0, x: 444, z: 831, solid: false },
        { modelId: 'torch_sconce', name: 'Kitchen sconce', examine: 'Warm flickering wall torch.', plane: 0, x: 435, z: 833, solid: false },

        // --- P0 GRAND FOYER (435..444, 822..828) ---
        { modelId: 'pillar_stone', name: 'Foyer pillar', examine: 'Supports the castle vaults.', plane: 0, x: 437, z: 823 },
        { modelId: 'pillar_stone', name: 'Foyer pillar', examine: 'Supports the castle vaults.', plane: 0, x: 437, z: 827 },
        { modelId: 'statue_knight', name: 'Royal guard statue', examine: 'Carved stone knight of Lumbridge.', plane: 0, x: 440, z: 823 },
        { modelId: 'statue_knight', name: 'Royal guard statue', examine: 'Carved stone knight of Lumbridge.', plane: 0, x: 440, z: 826 },
        { modelId: 'candelabra_stand', name: 'Royal candelabrum', examine: 'Ornate five-branch brass floor candelabrum.', plane: 0, x: 435, z: 823 },
        { modelId: 'candelabra_stand', name: 'Royal candelabrum', examine: 'Ornate five-branch brass floor candelabrum.', plane: 0, x: 435, z: 827 },
        { modelId: 'candelabra_stand', name: 'Foyer candelabrum', examine: 'Casts a warm golden light over the red carpet.', plane: 0, x: 442, z: 822 },
        { modelId: 'candelabra_stand', name: 'Foyer candelabrum', examine: 'Casts a warm golden light over the red carpet.', plane: 0, x: 442, z: 828 },
        { modelId: 'royal_tapestry_banner', name: 'Crown Tapestry', examine: 'Crimson-navy royal Misthalin wall tapestry.', plane: 0, x: 439, z: 822, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Crown Tapestry', examine: 'Crimson-navy royal Misthalin wall tapestry.', plane: 0, x: 439, z: 828, solid: false },
        { modelId: 'bench', name: 'Foyer bench', examine: 'Polished castle oak.', plane: 0, x: 438, z: 822 },
        { modelId: 'bench', name: 'Foyer bench', examine: 'Polished castle oak.', plane: 0, x: 438, z: 828 },
        { modelId: 'potted_plant', name: 'Foyer fern', examine: 'Royal brass planter.', plane: 0, x: 443, z: 822 },
        { modelId: 'potted_plant', name: 'Foyer fern', examine: 'Royal brass planter.', plane: 0, x: 443, z: 828 },
        { modelId: 'weapon_rack', name: 'Guard weapon rack', examine: 'Polished halberds and longswords.', plane: 0, x: 442, z: 823 },
        { modelId: 'armor_stand', name: 'Castle plate stand', examine: 'Ceremonial Lumbridge steel.', plane: 0, x: 442, z: 827 },
        { modelId: 'torch_sconce', name: 'Wall torch', examine: 'Warm flickering castle sconce.', plane: 0, x: 444, z: 823, solid: false },
        { modelId: 'torch_sconce', name: 'Wall torch', examine: 'Warm flickering castle sconce.', plane: 0, x: 444, z: 827, solid: false },
        { modelId: 'rug_woven_oval', name: 'Foyer rug', examine: 'Woven castle carpet.', plane: 0, x: 440, z: 825, solid: false },
        { modelId: 'rug_woven_oval', name: 'Entry runner', examine: 'Gold-trimmed crimson runner.', plane: 0, x: 438, z: 825, solid: false },

        // --- P0 NORTH DINING HALL (435..444, 815..821) ---
        { modelId: 'dining_table_feast', name: 'Castle Banquet Table', examine: "Set for Duke Horacio's feast.", plane: 0, x: 438, z: 818 },
        { modelId: 'chair', name: 'Oak banquet chair', examine: 'Carved wooden chair.', plane: 0, x: 438, z: 817 },
        { modelId: 'chair', name: 'Oak banquet chair', examine: 'Carved wooden chair.', plane: 0, x: 439, z: 817 },
        { modelId: 'chair', name: 'Oak banquet chair', examine: 'Carved wooden chair.', plane: 0, x: 439, z: 819 },
        { modelId: 'chair', name: 'Oak banquet chair', examine: 'Carved wooden chair.', plane: 0, x: 438, z: 819 },
        { modelId: 'fireplace', name: 'Great hearth', examine: 'Warms the entire dining hall.', plane: 0, x: 436, z: 816 },
        { modelId: 'grandfather_clock', name: 'Hall grandfather clock', examine: 'Chimes the hour across Lumbridge.', plane: 0, x: 442, z: 816 },
        { modelId: 'bookcase', name: 'Heraldry shelves', examine: 'Chronicles of Lumbridge.', plane: 0, x: 443, z: 819 },
        { modelId: 'banner_wall', name: 'Royal feast banner', examine: 'Blue and gold crest of Lumbridge.', plane: 0, x: 440, z: 815, solid: false },
        { modelId: 'torch_sconce', name: 'Dining sconce', examine: 'Warm castle torch.', plane: 0, x: 444, z: 817, solid: false },
        { modelId: 'torch_sconce', name: 'Dining sconce', examine: 'Warm castle torch.', plane: 0, x: 435, z: 815, solid: false },

        // --- P1 DUKE HORACIO'S CHAMBER, SPINNING WHEEL ROOM & BEDROOMS ---
        { modelId: 'throne', name: "Duke's Throne", examine: 'The noble seat of Duke Horacio.', plane: 1, x: 436, z: 825, rotation: 1 },
        { modelId: 'bed_medieval', name: "Duke's Royal Bed", examine: 'Draped in royal crimson silk.', plane: 1, x: 441, z: 823 },
        { modelId: 'study_desk_scrolls', name: "Duke's desk", examine: 'Royal Misthalin correspondence.', plane: 1, x: 442, z: 827, rotation: 2 },
        { modelId: 'wardrobe', name: 'Royal wardrobe', examine: "Duke Horacio's fine attire.", plane: 1, x: 436, z: 828 },
        { modelId: 'fireplace', name: 'Royal hearth', examine: 'Warm embers.', plane: 1, x: 436, z: 822 },
        { modelId: 'rug_woven_oval', name: 'Royal chamber rug', examine: 'Gold-trimmed crimson carpet.', plane: 1, x: 439, z: 825, solid: false },
        { modelId: 'potted_plant', name: 'Royal fern', examine: 'Tended by castle servants.', plane: 1, x: 443, z: 825 },
        { modelId: 'banner_lumbridge', name: 'Duke banner', examine: 'Crest of Lumbridge.', plane: 1, x: 438, z: 822, solid: false },
        { modelId: 'torch_sconce', name: 'Chamber sconce', examine: 'Flickering bronze torch.', plane: 1, x: 443, z: 822, solid: false },
        { modelId: 'torch_sconce', name: 'Chamber sconce', examine: 'Flickering bronze torch.', plane: 1, x: 443, z: 828, solid: false },
        // Spinning Wheel Room (South P1)
        {
          modelId: 'spinning_wheel',
          category: 'spinning_wheel',
          name: 'Spinning wheel',
          examine: 'Spin sheared Wool into Balls of Wool.',
          plane: 1,
          x: 439,
          z: 832,
          actions: ['Spin', 'Examine'],
        },
        { modelId: 'flour_sacks', name: 'Wool bales', examine: 'Fresh fleece from Fred the Farmer.', plane: 1, x: 436, z: 834 },
        { modelId: 'crate', name: 'Crafting crate', examine: 'Spindles and thread.', plane: 1, x: 442, z: 834 },
        { modelId: 'table', name: 'Worktable', examine: 'Sturdy oak worktable.', plane: 1, x: 442, z: 831 },
        { modelId: 'chair', name: 'Spinning stool', examine: 'Craftsman oak stool.', plane: 1, x: 438, z: 832 },
        { modelId: 'cupboard_wood', name: 'Linen cupboard', examine: 'Woven cloth bolts.', plane: 1, x: 436, z: 831 },
        { modelId: 'rug_woven_oval', name: 'Craft room rug', examine: 'Braided wool rug.', plane: 1, x: 439, z: 833, solid: false },
        // North P1 Bedrooms & Library
        { modelId: 'bed_wood', name: 'Guest four-poster bed', examine: 'Cozy oak four-poster bed with crimson quilt.', plane: 1, x: 436, z: 816 },
        { modelId: 'bed_wood', name: 'Steward oak bed', examine: 'Neat castle quarters.', plane: 1, x: 441, z: 816 },
        { modelId: 'candelabra_stand', name: 'Chamber candelabrum', examine: 'Warm golden brass tapers.', plane: 1, x: 438, z: 824 },
        { modelId: 'candelabra_stand', name: 'Chamber candelabrum', examine: 'Warm golden brass tapers.', plane: 1, x: 442, z: 825 },
        { modelId: 'royal_tapestry_banner', name: 'Royal Duke Tapestry', examine: 'Crimson-navy crest of Duke Horacio.', plane: 1, x: 440, z: 822, solid: false },
        { modelId: 'bookcase', name: 'Royal Library', examine: 'Tax ledgers of Misthalin.', plane: 1, x: 436, z: 819 },
        { modelId: 'grandfather_clock', name: 'Castle clock', examine: 'Marks the Lumbridge hours.', plane: 1, x: 443, z: 819 },
        { modelId: 'table', name: 'Writing table', examine: 'Inkwell and parchment.', plane: 1, x: 439, z: 818 },
        { modelId: 'chair', name: 'Study chair', examine: 'Oak library chair.', plane: 1, x: 439, z: 819 },
        { modelId: 'rug_woven_oval', name: 'Library rug', examine: 'Warm patterned rug.', plane: 1, x: 439, z: 817, solid: false },
        { modelId: 'bench', name: 'Gallery bench', examine: 'Oak bench overlooking the castle stairwell.', plane: 1, x: 438, z: 827 },
        { modelId: 'potted_plant', name: 'Duke chamber fern', examine: 'Fresh indoor Lumbridge greenery.', plane: 1, x: 443, z: 827 },
        { modelId: 'barrel', name: 'Flax barrel', examine: 'Stored spinning supplies.', plane: 1, x: 443, z: 834 },
        { modelId: 'bench', name: 'Craft bench', examine: 'Wooden weaving bench.', plane: 1, x: 441, z: 834 },
        { modelId: 'candelabra_stand', name: 'North hall candelabrum', examine: 'Warm flickering brass tapers.', plane: 1, x: 438, z: 816 },
        { modelId: 'rug_woven_oval', name: 'Stairway runner', examine: 'Blue-gold wool runner.', plane: 1, x: 437, z: 826, solid: false },

        // --- P2 ROOFTOP BANK & BATTLEMENT CANNONS ---
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Lumbridge Castle rooftop bank.', plane: 2, x: 438, z: 818, rotation: 0, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Lumbridge Castle rooftop bank.', plane: 2, x: 439, z: 818, rotation: 0, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Lumbridge Castle rooftop bank.', plane: 2, x: 440, z: 818, rotation: 0, actions: ['Bank', 'Examine'] },
        { modelId: 'pillar_stone', name: 'Bank column', examine: 'Carved stone column.', plane: 2, x: 436, z: 822 },
        { modelId: 'potted_plant', name: 'Bank fern', examine: 'Brightens the rooftop bank.', plane: 2, x: 441, z: 822 },
        { modelId: 'crate', name: 'Treasury chest', examine: 'Lumbridge royal reserves.', plane: 2, x: 436, z: 816 },
        { modelId: 'study_desk_scrolls', name: 'Bank clerk desk', examine: 'Daily gold tallies.', plane: 2, x: 441, z: 816 },
        { modelId: 'rug_woven_oval', name: 'Bank carpet', examine: 'Royal blue star rug.', plane: 2, x: 439, z: 820, solid: false },
        { modelId: 'torch_sconce', name: 'Bank lantern', examine: 'Warm golden light.', plane: 2, x: 435, z: 820, solid: false },
        { modelId: 'torch_sconce', name: 'Bank lantern', examine: 'Warm golden light.', plane: 2, x: 442, z: 820, solid: false },
        { modelId: 'cannon', name: 'Parapet cannon', examine: 'Guards Lumbridge North-East!', plane: 2, x: 443, z: 824, rotation: 1 },
        { modelId: 'cannon', name: 'Parapet cannon', examine: 'Defends Lumbridge East!', plane: 2, x: 443, z: 826, rotation: 1 },
        { modelId: 'cannon', name: 'Parapet cannon', examine: 'Defends Lumbridge South-East!', plane: 2, x: 443, z: 831, rotation: 1 },
        { modelId: 'castle_tower_flag', name: 'Lumbridge pennant', examine: 'Flies high over the keep.', plane: 2, x: 443, z: 816 },
        { modelId: 'castle_tower_flag', name: 'Lumbridge pennant', examine: 'Flies high over the keep.', plane: 2, x: 443, z: 834 },
        { modelId: 'weapon_rack', name: 'Rooftop armoury', examine: 'Crossbows and bolts.', plane: 2, x: 436, z: 833 },
        { modelId: 'armor_stand', name: 'Guard armour', examine: 'Defenders of Lumbridge.', plane: 2, x: 438, z: 833 },
        { modelId: 'barrel', name: 'Powder keg', examine: 'Cannon gunpowder supplies.', plane: 2, x: 441, z: 826 },
        { modelId: 'crate', name: 'Cannonball crate', examine: 'Heavy iron shot.', plane: 2, x: 441, z: 831 },
        { modelId: 'banner_lumbridge', name: 'Battlement banner', examine: 'Snaps briskly in the castle breeze.', plane: 2, x: 432, z: 825, solid: false },
        { modelId: 'banner_lumbridge', name: 'Battlement banner', examine: 'Snaps briskly in the castle breeze.', plane: 2, x: 432, z: 829, solid: false },
        { modelId: 'table', name: 'Watch table', examine: 'Lookout spyglass and logs.', plane: 2, x: 439, z: 828 },
        { modelId: 'chair', name: 'Watch stool', examine: 'Guard lookout stool.', plane: 2, x: 438, z: 828 },
        { modelId: 'bench', name: 'Banker bench', examine: 'Oak bench overlooking the rooftop bank.', plane: 2, x: 436, z: 821 },
        { modelId: 'barrel', name: 'Watch barrel', examine: 'Spare lantern oil.', plane: 2, x: 436, z: 826 },
        { modelId: 'crate', name: 'Signal flare crate', examine: 'Emergency Lumbridge watch supplies.', plane: 2, x: 436, z: 830 },
        { modelId: 'cannon', name: 'Parapet cannon', examine: 'Guards Lumbridge East.', plane: 2, x: 443, z: 828, rotation: 1 },
        { modelId: 'rug_woven_oval', name: 'Watch mat', examine: 'Heavy wool floor mat.', plane: 2, x: 439, z: 828, solid: false },
        { modelId: 'torch_sconce', name: 'Battlement sconce', examine: 'Burns brightly in the breeze.', plane: 2, x: 444, z: 824, solid: false },
        { modelId: 'torch_sconce', name: 'Battlement sconce', examine: 'Burns brightly in the breeze.', plane: 2, x: 444, z: 833, solid: false },
        { modelId: 'candelabra_stand', name: 'Bank candelabrum', examine: 'Warm brass bank lantern.', plane: 2, x: 442, z: 822 },
        { modelId: 'standing_brazier', name: 'Battlement signal brazier', examine: 'Lit to warn Lumbridge of goblin raids.', plane: 2, x: 442, z: 833 },
        { modelId: 'crate', name: 'Bank vault crate', examine: 'Iron-bound strongbox.', plane: 2, x: 436, z: 823 },
        { modelId: 'rug_woven_oval', name: 'Battlement mat', examine: 'Weathered wool runner.', plane: 2, x: 438, z: 824, solid: false },

        // --- NORTH & SOUTH SPIRAL STAIRCASES (P0 <-> P1 <-> P2) ---
        ...[817, 833].flatMap((sz) => [
          {
            modelId: 'spiral_stairs',
            category: 'stairs' as const,
            name: 'Staircase',
            examine: 'Stone spiral stairs leading up.',
            plane: 0 as Plane,
            x: 433,
            z: sz,
            actions: ['Climb-up', 'Examine'],
            transition: { kind: 'stairs_up' as const, fromPlane: 0 as Plane, fromX: 433, fromZ: sz, upDest: { plane: 1 as Plane, x: 434, z: sz } },
          },
          {
            modelId: 'spiral_stairs',
            category: 'stairs' as const,
            name: 'Staircase',
            examine: 'Stone spiral stairs going up and down.',
            plane: 1 as Plane,
            x: 433,
            z: sz,
            actions: ['Climb', 'Climb-up', 'Climb-down', 'Examine'],
            transition: {
              kind: 'stairs_both' as const,
              fromPlane: 1 as Plane,
              fromX: 433,
              fromZ: sz,
              upDest: { plane: 2 as Plane, x: 434, z: sz },
              downDest: { plane: 0 as Plane, x: 434, z: sz },
            },
          },
          {
            modelId: 'spiral_stairs',
            category: 'stairs' as const,
            name: 'Staircase',
            examine: 'Stone spiral stairs leading down.',
            plane: 2 as Plane,
            x: 433,
            z: sz,
            actions: ['Climb-down', 'Examine'],
            transition: { kind: 'stairs_down' as const, fromPlane: 2 as Plane, fromX: 433, fromZ: sz, downDest: { plane: 1 as Plane, x: 434, z: sz } },
          },
        ]),
      ],
    });
    // Authentic Kitchen Ground Spawns (Pot, Bucket, Egg!)
    wb.addGroundSpawn('pot', 441, 832, 0, 1, 35);
    wb.addGroundSpawn('bucket', 438, 831, 0, 1, 35);
    wb.addGroundSpawn('egg', 441, 833, 0, 1, 45);

    // Walled Open-Air Outer East Courtyard (`445..452, 817..833`) with 45-degree beveled corners
    // & Twin East Gatehouse Arches (`castle_gatehouse_arch` + `banner_lumbridge`!)
    wb.fillRect(0, 445, 817, 452, 833, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.COBBLESTONE, true);
    // North curtain wall + NE diagonal bevel
    for (let cx = 445; cx <= 450; cx++) wb.addWall(0, cx, 817, 'N', 'wall_castle', 0);
    wb.addWall(0, 451, 817, 'NE_DIAG', 'wall_castle', 0);
    wb.addWall(0, 452, 818, 'NE_DIAG', 'wall_castle', 0);
    // South curtain wall + SE diagonal bevel
    for (let cx = 445; cx <= 450; cx++) wb.addWall(0, cx, 833, 'S', 'wall_castle', 0);
    wb.addWall(0, 452, 832, 'NW_DIAG', 'wall_castle', 0);
    wb.addWall(0, 451, 833, 'NW_DIAG', 'wall_castle', 0);
    // East curtain wall joining both octagonal gatehouse towers (z=820 & z=831) cleanly into the widened 5-tile gatehouse arch (z=823..827 open!)
    for (const cz of [821, 822, 828, 829]) {
      wb.addWall(0, 452, cz, 'E', 'wall_castle', 0);
    }
    // Collision-seal ALL solid Castle Tower footprints so ZERO NPCs or players ever walk inside a tower (widened arch opening z=823..827 stays 5 tiles wide & 100% open!)
    const castleSealedTiles: readonly [number, number][] = [
      // NW & SW exterior keep corner turrets
      [430, 814], [431, 814], [430, 815], [431, 815],
      [430, 835], [431, 835], [430, 836], [431, 836],
      // North & South East Gatehouse octagonal towers (`453.0, 820.0` & `453.0, 831.0`)
      [452, 819], [453, 819], [452, 820], [453, 820],
      [452, 830], [453, 830], [452, 831], [453, 831],
    ];
    for (const [sx, sz] of castleSealedTiles) {
      const idx = sz * WORLD_SIZE + sx;
      wb.collision[idx] |= CollisionFlag.OBJECT_SOLID | CollisionFlag.PROJECTILE_BLOCK;
      wb.occupiedPropTiles[idx] = 1;
      wb.reserveTile(0, sx, sz, 0);
    }
    // Wave-1 East Gatehouse Arch & Authentic Royal-Blue Lumbridge Banners (strictly clear of both towers + front Keep facade!)
    wb.addProp({ modelId: 'castle_gatehouse_arch', name: 'Lumbridge Gatehouse Arch', examine: 'Crenellated twin gatehouse entrance.', x: 452, z: 825, rotation: 1, solid: false });
    wb.addProp({ modelId: 'banner_lumbridge', name: 'Lumbridge Banner', examine: 'Blue-and-gold tower crest of Lumbridge.', x: 453, z: 822, rotation: 1, solid: false });
    wb.addProp({ modelId: 'banner_lumbridge', name: 'Lumbridge Banner', examine: 'Blue-and-gold tower crest of Lumbridge.', x: 453, z: 828, rotation: 1, solid: false });
    wb.addProp({ modelId: 'banner_lumbridge', name: 'Keep Royal Banner', examine: 'Royal blue-and-gold standard hanging on Lumbridge Keep.', x: 445, z: 823, rotation: 1, solid: false });
    wb.addProp({ modelId: 'banner_lumbridge', name: 'Keep Royal Banner', examine: 'Royal blue-and-gold standard hanging on Lumbridge Keep.', x: 445, z: 827, rotation: 1, solid: false });
    // Iconic Twin Symmetrical Courtyard Fountains (`3x3` North & South, seated level on +1.8m Courtyard pad, clear of spawn `(450, 825)`!), Bushes, Braziers & Lamps
    wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Lumbridge North Fountain', examine: 'Sparkling northern courtyard fountain.', x: 448, z: 819, actions: ['Fill-bucket', 'Examine'] });
    wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Lumbridge South Fountain', examine: 'Sparkling southern courtyard fountain.', x: 448, z: 830, actions: ['Fill-bucket', 'Examine'] });
    wb.addProp({ modelId: 'bush', name: 'Trimmed bush', examine: 'Neatly clipped courtyard shrub.', x: 454, z: 822 });
    wb.addProp({ modelId: 'bush', name: 'Trimmed bush', examine: 'Neatly clipped courtyard shrub.', x: 454, z: 828 });
    wb.addProp({ modelId: 'lamp_post', name: 'Courtyard lantern', examine: 'Warm wrought-iron lamp.', x: 450, z: 829 });
    wb.addProp({ modelId: 'lamp_post', name: 'Courtyard lantern', examine: 'Warm wrought-iron lamp.', x: 450, z: 822 });
    wb.addProp({ modelId: 'standing_brazier', name: 'Gatehouse brazier', examine: 'Crackling wrought-iron fire bowl welcoming adventurers.', x: 450, z: 828 });
    wb.addProp({ modelId: 'standing_brazier', name: 'Courtyard brazier', examine: 'Warm iron castle brazier.', x: 447, z: 822 });
    wb.reserveTile(0, LUMBRIDGE_ANCHORS.spawn.x, LUMBRIDGE_ANCHORS.spawn.z, 1);

    // Lumbridge Tree Patch west of Castle (`427, 822`)
    wb.fillRect(0, 426, 821, 428, 823, TileUnderlay.SOIL_FARM, TileOverlay.NONE, true);
    wb.addProp({ modelId: 'bush', name: 'Tree patch sapling', examine: 'Lumbridge farming tree patch.', x: 427, z: 822 });

    // ------------------------------------------------------------------------
    // 4. T-SHAPED LUMBRIDGE CHURCH (RED CLAY TILE ROOF + BELL TOWER + STAINED GLASS!)
    //    & IRON-FENCED GRAVEYARD (`464..482, 824..854`, matching `z11-lumbridge-church.png`!)
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: 'Lumbridge Church',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#86857E',
      floors: [
        {
          plane: 0,
          // Authentic T-shape / cruciform: Main Nave (466..478, 826..834) + West Porch (464..465, 828..832)
          // + South Vestry Transept (471..476, 835..838)
          shapes: [
            { minX: 466, maxX: 478, minZ: 826, maxZ: 834 },
            { minX: 464, maxX: 465, minZ: 828, maxZ: 832 },
            { minX: 471, maxX: 476, minZ: 835, maxZ: 838 },
          ],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [
            // Center Nave Red Carpet Pew Aisle + Wide East Altar Sanctuary Carpet (matching `osrs.world` L0 cutaway!)
            { minX: 465, maxX: 475, minZ: 830, maxZ: 830, overlay: TileOverlay.RED_CARPET },
            { minX: 475, maxX: 478, minZ: 828, maxZ: 832, overlay: TileOverlay.RED_CARPET },
          ],
        },
      ],
      roofParts: [
        // Warm red-brown terracotta clay tiles over both wings (`z11-lumbridge-church.png`)!
        { minX: 464, maxX: 478, minZ: 826, maxZ: 834, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#9A4634' },
        { minX: 471, maxX: 476, minZ: 835, maxZ: 838, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'z', roofColor: '#9A4634' },
      ],
      doors: [
        { plane: 0, x: 464, z: 830, edge: 'W', kind: 'door_wood', name: 'Church doors', examine: 'Double oak doors with golden rings.' },
        { plane: 0, x: 473, z: 838, edge: 'S', kind: 'door_wood', name: 'Graveyard door', examine: 'Leads out to Lumbridge Graveyard.' },
      ],
      windows: [
        // 3 Iconic Gothic Stained-Glass Windows along North wall + South & East Altar windows!
        { plane: 0, x: 468, z: 826, edge: 'N', stained: true },
        { plane: 0, x: 472, z: 826, edge: 'N', stained: true },
        { plane: 0, x: 476, z: 826, edge: 'N', stained: true },
        { plane: 0, x: 468, z: 834, edge: 'S', stained: true },
        { plane: 0, x: 478, z: 830, edge: 'E', stained: true },
      ],
      autoWindows: false,
      props: [
        {
          modelId: 'church_altar',
          category: 'altar',
          name: 'Altar',
          examine: 'Sacred Saradomin Altar (+2 Prayer bonus!).',
          x: 477,
          z: 830,
          rotation: 3,
          actions: ['Pray-at', 'Examine'],
        },
        // Two neat symmetrical pew rows facing East toward the altar (6 pews, ZERO overlap!)
        { modelId: 'pew', name: 'Church pew', examine: 'Polished oak pew.', x: 468, z: 828, rotation: 1 },
        { modelId: 'pew', name: 'Church pew', examine: 'Polished oak pew.', x: 470, z: 828, rotation: 1 },
        { modelId: 'pew', name: 'Church pew', examine: 'Polished oak pew.', x: 472, z: 828, rotation: 1 },
        { modelId: 'pew', name: 'Church pew', examine: 'Polished oak pew.', x: 468, z: 832, rotation: 1 },
        { modelId: 'pew', name: 'Church pew', examine: 'Polished oak pew.', x: 470, z: 832, rotation: 1 },
        { modelId: 'pew', name: 'Church pew', examine: 'Polished oak pew.', x: 472, z: 832, rotation: 1 },
        { modelId: 'bookcase', name: 'Vestry hymns', examine: 'Prayer books and scrolls.', x: 475, z: 837 },
        { modelId: 'study_desk_scrolls', name: "Aereck's pulpit", examine: 'Sermons of Saradomin.', x: 472, z: 837 },
        { modelId: 'potted_plant', name: 'Altar lilies', examine: 'Peaceful white flowers.', x: 477, z: 827 },
        { modelId: 'potted_plant', name: 'Altar lilies', examine: 'Peaceful white flowers.', x: 477, z: 833 },
        { modelId: 'candelabra_stand', name: 'Sanctuary candelabrum', examine: 'Tall gleaming five-branch altar candelabrum.', x: 475, z: 828 },
        { modelId: 'candelabra_stand', name: 'Sanctuary candelabrum', examine: 'Tall gleaming five-branch altar candelabrum.', x: 475, z: 832 },
        { modelId: 'rug_woven_oval', name: 'Sanctuary runner', examine: 'Woven Saradomin runner.', x: 470, z: 830, solid: false },
        { modelId: 'rug_woven_oval', name: 'Altar carpet', examine: 'Gold-trimmed crimson rug.', x: 474, z: 830, solid: false },
        { modelId: 'banner_wall', name: 'Saradomin tapestry', examine: 'Azure and gold Saradomin star.', x: 478, z: 829, solid: false },
        { modelId: 'banner_wall', name: 'Saradomin tapestry', examine: 'Azure and gold Saradomin star.', x: 478, z: 831, solid: false },
        { modelId: 'torch_sconce', name: 'Sanctuary candle', examine: 'Warm flickering candlelight.', x: 478, z: 828, solid: false },
        { modelId: 'torch_sconce', name: 'Sanctuary candle', examine: 'Warm flickering candlelight.', x: 478, z: 832, solid: false },
        { modelId: 'torch_sconce', name: 'Nave sconce', examine: 'Warm flickering candlelight.', x: 467, z: 826, solid: false },
        { modelId: 'torch_sconce', name: 'Nave sconce', examine: 'Warm flickering candlelight.', x: 467, z: 834, solid: false },
      ],
    });
    // Wave-1 Iconic Church Belltower standing cleanly beside the West Nave gable (exact 2x2 solid footprint!)
    wb.addProp({
      modelId: 'church_belltower',
      name: 'Lumbridge Belltower',
      examine: 'Open bronze belfry topped with a red-clay spire.',
      x: 464,
      z: 826,
      width: 2,
      depth: 2,
      solid: true,
      blocksProjectiles: true,
    });

    // Death's Domain Archway Portal & Grim Reaper Alcove right beside Lumbridge Church Graveyard (open SW church courtyard: 466..469, 836..838)
    wb.fillRect(0, 466, 836, 469, 838, TileUnderlay.DARK_GRASS, TileOverlay.NONE, true);
    wb.fillRect(0, 467, 836, 468, 837, TileUnderlay.DARK_GRASS, TileOverlay.CASTLE_FLAGSTONE, true);
    wb.addProp({
      modelId: 'stone_ruin_arch',
      category: 'portal',
      name: "Death's Domain",
      examine: "An eerie threshold leading to Death's Office where expired gravestone items are kept safe.",
      x: 467,
      z: 836,
      width: 2,
      depth: 1,
      rotation: 0,
      solid: true,
      blocksProjectiles: false,
      actions: ['Enter', 'Reclaim', 'Examine'],
      questTag: 'deaths_domain_portal',
      resourceType: 'deaths_domain_portal',
    });
    wb.reserveTile(0, 467, 837, 2);
    wb.reserveTile(0, 468, 838, 1);

    // Iron-Fenced Lumbridge Graveyard (`464..482, 840..854`) + Restless Ghost Crypt Shed!
    wb.fillRect(0, 464, 840, 482, 854, TileUnderlay.DARK_GRASS, TileOverlay.NONE, true);
    wb.addFencePen(464, 840, 482, 854, {
      kind: 'wall_iron_bars',
      gate: { x: 473, z: 840, edge: 'N', kind: 'gate_iron' },
      underlay: TileUnderlay.DARK_GRASS,
    });
    wb.buildCompositeStructure({
      name: 'Lumbridge Graveyard Crypt',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#7A7972',
      floors: [{ plane: 0, shapes: [{ minX: 472, maxX: 476, minZ: 845, maxZ: 849 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ plane: 0, x: 474, z: 845, edge: 'N', kind: 'door_wood', name: 'Crypt door' }],
      autoWindows: false,
      props: [
        {
          modelId: 'coffin',
          category: 'coffin',
          name: 'Coffin',
          examine: 'A weathered stone coffin where a restless spirit lingers.',
          x: 473,
          z: 847,
          rotation: 0,
          actions: ['Open', 'Search', 'Examine'],
          questTag: 'restless_ghost_coffin',
        },
        { modelId: 'torch_sconce', name: 'Crypt torch', examine: 'Flickers dimly in the tomb.', x: 472, z: 846, solid: false },
        { modelId: 'torch_sconce', name: 'Crypt torch', examine: 'Flickers dimly in the tomb.', x: 476, z: 846, solid: false },
      ],
    });
    wb.addProp({ modelId: 'gravestone_angel', name: 'Graveyard angel', examine: 'Watches over Lumbridge Graveyard.', x: 468, z: 842 });
    for (const [tx, tz] of [
      [466, 843], [466, 847], [466, 851], [470, 852],
      [479, 842], [480, 846], [479, 851], [475, 852],
    ] as const) {
      wb.addProp({ modelId: 'tombstone', name: 'Gravestone', examine: 'Here lies a forgotten Lumbridge citizen.', x: tx, z: tz });
    }
    wb.addTreeGrove([{ x: 479, z: 848, kind: 'dead' }]);

    // ------------------------------------------------------------------------
    // 5. COZY PACKED LUMBRIDGE TOWN BUILDINGS (TIGHT 5x5–7x7 & NOTCHED L-SHAPES!)
    // ------------------------------------------------------------------------
    // Bob's Brilliant Axes (`453..459, 837..842` — authentic weathered grey stone + rusty terracotta tile roof!)
    wb.buildCompositeStructure({
      name: "Bob's Brilliant Axes",
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#8B8F94',
      floors: [{ plane: 0, shapes: [{ minX: 453, maxX: 459, minZ: 837, maxZ: 842 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 456, z: 837, edge: 'N' }],
      props: [
        { modelId: 'shop_counter_wood', name: "Bob's counter", examine: 'Axes repaired and sold here.', x: 455, z: 839 },
        { modelId: 'shop_shelves_stocked', name: 'Axe shelves', examine: 'Gleaming bronze and iron hatchets.', x: 454, z: 841 },
        { modelId: 'weapon_rack', name: 'Axe rack', examine: 'Finest woodcutting axes in Lumbridge.', x: 458, z: 838 },
        { modelId: 'anvil', category: 'anvil', name: 'Repair anvil', examine: 'Used by Bob to repair axes.', x: 458, z: 841, actions: ['Smith', 'Examine'] },
        { modelId: 'barrel', name: 'Whetstone barrel', examine: 'Grinding stones and oil.', x: 454, z: 838 },
        { modelId: 'rug_woven_oval', name: 'Shop rug', examine: 'Warm woven rug.', x: 456, z: 838, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_sword', name: "Bob's Axes sign", examine: "Marks Bob's Brilliant Axes.", x: 454, z: 836, solid: false });

    // The Sheared Ram Pub (`442..449, 795..801` — notched L-shaped tavern matching `z11-sheared-ram.png`!)
    wb.buildCompositeStructure({
      name: 'The Sheared Ram',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          shapes: [
            { minX: 442, maxX: 448, minZ: 795, maxZ: 800 },
            { minX: 445, maxX: 449, minZ: 798, maxZ: 801 },
          ],
          floorOverlay: TileOverlay.TIMBER_PLANK,
        },
      ],
      roofParts: [
        { minX: 442, maxX: 448, minZ: 795, maxZ: 800, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#9A4634' },
        { minX: 445, maxX: 449, minZ: 798, maxZ: 801, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'z', roofColor: '#9A4634' },
      ],
      doors: [
        { plane: 0, x: 446, z: 801, edge: 'S' },
        { plane: 0, x: 449, z: 799, edge: 'E' },
      ],
      props: [
        { modelId: 'bar_counter', name: 'Pub bar', examine: 'Cold Lumbridge ales served fresh.', x: 444, z: 797 },
        { modelId: 'beer_keg', name: 'Ale keg', examine: 'Stout oak ale cask.', x: 443, z: 796 },
        { modelId: 'fireplace', name: 'Tavern hearth', examine: 'Crackling pub fire.', x: 447, z: 796 },
        { modelId: 'table', name: 'Pub table', examine: 'Sticky with spilled ale.', x: 443, z: 799 },
        { modelId: 'chair', name: 'Red pub stool', examine: 'Cushioned red tavern stool.', x: 444, z: 799 },
        { modelId: 'table', name: 'Pub table', examine: 'Corner tavern table.', x: 448, z: 800 },
        { modelId: 'chair', name: 'Red pub stool', examine: 'Cushioned red tavern stool.', x: 447, z: 800 },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_inn', name: 'The Sheared Ram sign', examine: 'Welcome to The Sheared Ram pub!', x: 444, z: 802, solid: false });

    // Lumbridge General Store (`445..451, 782..787` — weathered medieval stone + warm rusty terracotta roof!)
    wb.buildCompositeStructure({
      name: 'Lumbridge General Store',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#8B8F94',
      floors: [{ plane: 0, shapes: [{ minX: 445, maxX: 451, minZ: 782, maxZ: 787 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 451, z: 785, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'General store counter', examine: 'Pots, tinderboxes, hammers & buckets!', x: 447, z: 785 },
        { modelId: 'shop_shelves_stocked', name: 'Store shelves', examine: 'Packed with adventuring basics.', x: 446, z: 783 },
        { modelId: 'barrel', name: 'Supply barrel', examine: 'General store stock.', x: 446, z: 786 },
        { modelId: 'crate', name: 'Merchandise crate', examine: 'Freshly delivered goods.', x: 449, z: 783 },
        { modelId: 'rug_woven_oval', name: 'Woven runner', examine: 'Green-and-gold store runner.', x: 449, z: 785, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_general', name: 'General Store sign', examine: 'Lumbridge General Store.', x: 452, z: 783, solid: false });

    // Lumbridge Furnace & Smithy (`460..466, 781..786` — tight 7x6 stone smithy!)
    wb.buildCompositeStructure({
      name: 'Lumbridge Furnace',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#8B8F94',
      floors: [{ plane: 0, shapes: [{ minX: 460, maxX: 466, minZ: 781, maxZ: 786 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      openings: [
        { plane: 0, x: 463, z: 786, edge: 'S' },
        { plane: 0, x: 464, z: 786, edge: 'S' },
      ],
      props: [
        { modelId: 'furnace', category: 'furnace', name: 'Furnace', examine: 'Smelt metal ores into bars.', x: 462, z: 782, actions: ['Smelt', 'Examine'] },
        { modelId: 'forge_bellows', name: 'Forge bellows', examine: 'Stokes the smelting fire.', x: 461, z: 782 },
        { modelId: 'anvil', category: 'anvil', name: 'Smithy anvil', examine: 'Smith bronze bars here.', x: 465, z: 784, actions: ['Smith', 'Examine'] },
        { modelId: 'barrel', name: 'Quench barrel', examine: 'Steaming cooling water.', x: 465, z: 782 },
        { modelId: 'crate', name: 'Coal crate', examine: 'Fuel for the smithy.', x: 461, z: 785 },
      ],
    });

    // Lumbridge Combat/Guide Stone House north of Courtyard (`455..460, 797..802` — authentic weathered stone + terracotta!)
    wb.buildCompositeStructure({
      name: 'Lumbridge Town Cottage',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#8B8F94',
      floors: [{ plane: 0, shapes: [{ minX: 455, maxX: 460, minZ: 797, maxZ: 802 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 458, z: 802, edge: 'S' }],
      props: [
        { modelId: 'fireplace', name: 'Cottage hearth', examine: 'Warm wood fire.', x: 456, z: 798 },
        { modelId: 'bed_medieval', name: 'Cottage bed', examine: 'Quilted oak bed.', x: 458, z: 798 },
        { modelId: 'table', name: 'Oak table', examine: 'Set for dinner.', x: 456, z: 800 },
        { modelId: 'bookcase', name: 'Shelf', examine: 'Lumbridge almanacs.', x: 459, z: 801 },
        { modelId: 'rug_woven_oval', name: 'Cottage rug', examine: 'Hand-loomed wool rug.', x: 458, z: 800, solid: false },
      ],
    });
    // 2 Cozy 5x5 Riverside Cottages NE of Lumbridge Castle (`459..463, 813..817`) & East Riverbank (`476..480, 782..786`)
    wb.buildCompositeStructure({
      name: 'Lumbridge Castle North-East Cottage',
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'tile_gable',
      roofColor: '#9A4634',
      wallColor: '#ECE5D4',
      floors: [{ plane: 0, shapes: [{ minX: 459, maxX: 463, minZ: 813, maxZ: 817 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 459, z: 815, edge: 'W' }],
      props: [
        { modelId: 'bed_medieval', name: 'Villager bed', examine: 'Cozy timber bed.', x: 462, z: 814 },
        { modelId: 'table', name: 'Oak table', examine: 'Fresh loaf of bread.', x: 460, z: 814 },
        { modelId: 'barrel', name: 'River cask', examine: 'Fresh River Lum spring water.', x: 462, z: 816 },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Lumbridge East Bank Cottage',
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'thatch_gable',
      roofColor: '#9C864A',
      wallColor: '#ECE5D4',
      floors: [{ plane: 0, shapes: [{ minX: 476, maxX: 480, minZ: 782, maxZ: 786 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 478, z: 786, edge: 'S' }],
      props: [
        { modelId: 'fireplace', name: 'Stone hearth', examine: 'Crackling birch firewood.', x: 477, z: 783 },
        { modelId: 'bed_medieval', name: 'Farmhand cot', examine: 'Simple straw mattress.', x: 479, z: 783 },
        { modelId: 'crate', name: 'Farm supplies', examine: 'Milk pails and rope.', x: 477, z: 785 },
      ],
    });

    // Combat / Magic / Ranged Tutor Camp (`424..434, 786..796`)
    wb.fillRect(0, 424, 786, 434, 796, TileUnderlay.GRASS_MEADOW, TileOverlay.DIRT_PATH, true);
    wb.buildCityWallPolyline(0, [[424, 786], [434, 786], [434, 796]], 'wall_fence');
    wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Tutor campfire', examine: 'Warm training camp fire.', x: 429, z: 791 });
    wb.addProp({ modelId: 'combat_dummy', name: 'Combat dummy', examine: 'Practice melee strikes here.', x: 426, z: 788 });
    wb.addProp({ modelId: 'archery_target', name: 'Archery target', examine: 'Practice ranged accuracy here.', x: 432, z: 788 });
    wb.addProp({ modelId: 'weapon_rack', name: 'Training rack', examine: 'Bronze swords and wooden shields.', x: 432, z: 794 });
    wb.addProp({ modelId: 'banner_lumbridge', name: 'Tutor banner', examine: 'Crest of Lumbridge trainers.', x: 433, z: 787, solid: false });
    wb.addProp({ modelId: 'crate', name: 'Training runes crate', examine: 'Starter training supplies.', x: 427, z: 794 });
    wb.addProp({ modelId: 'lamp_post', name: 'Camp lantern', examine: 'Lights the Lumbridge Tutor Camp.', x: 425, z: 795 });

    // ------------------------------------------------------------------------
    // 6. 3-TIER OCTAGONAL HALF-TIMBERED MILL LANE MILL + WHEAT FIELD + FRED'S FARM
    // ------------------------------------------------------------------------
    const millId = wb.buildCompositeStructure({
      name: 'Mill Lane Mill',
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'octagonal_conical',
      roofColor: '#7A5838',
      wallColor: '#EAE4D2',
      floors: [
        {
          plane: 0,
          shapes: [{ kind: 'octagon', cx: 397, cz: 727, radius: 3, cutCorner: 1 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          emitPerimeterWalls: false,
        },
        {
          plane: 1,
          shapes: [{ kind: 'octagon', cx: 397, cz: 727, radius: 3, cutCorner: 1 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          emitPerimeterWalls: false,
        },
        {
          plane: 2,
          shapes: [{ kind: 'octagon', cx: 397, cz: 727, radius: 3, cutCorner: 1 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          emitPerimeterWalls: false,
        },
      ],
      roofParts: [
        { minX: 394, maxX: 400, minZ: 724, maxZ: 730, plane: 2, roofStyle: 'conical_shingle', roofColor: '#C8B078' },
      ],
      props: [
        // P0: Flour Bin + Sacks + Cozy Mill Furnishings + Ladder Up
        { modelId: 'flour_bin', category: 'flour_bin', name: 'Flour bin', examine: 'Empty this with an empty Pot to collect flour.', plane: 0, x: 396, z: 726, actions: ['Empty', 'Examine'] },
        { modelId: 'flour_sacks', name: 'Flour sacks', examine: 'Freshly milled Lumbridge flour.', plane: 0, x: 395, z: 728 },
        { modelId: 'barrel', name: 'Grain barrel', examine: 'Stored golden wheat.', plane: 0, x: 399, z: 725 },
        { modelId: 'table', name: 'Miller table', examine: 'Dusted with white flour.', plane: 0, x: 396, z: 729 },
        { modelId: 'candelabra_stand', name: 'Mill lamp', examine: 'Lights the lower milling floor.', plane: 0, x: 398, z: 725 },
        { modelId: 'rug_woven_oval', name: 'Mill mat', examine: 'Flour-dusted woven mat.', plane: 0, x: 397, z: 728, solid: false },
        // P1: Turning Millstones + Sacks
        { modelId: 'rock_boulder', category: 'mill_stone', name: 'Millstones', examine: 'Heavy grinding stones powered by the sails.', plane: 1, x: 396, z: 727, actions: ['Examine'] },
        { modelId: 'flour_sacks', name: 'Mill sacks', examine: 'Waiting to be sifted.', plane: 1, x: 395, z: 725 },
        { modelId: 'crate', name: 'Spare gears', examine: 'Wooden cogs and grease.', plane: 1, x: 398, z: 729 },
        { modelId: 'barrel', name: 'Chaff barrel', examine: 'Sifted golden wheat husks.', plane: 1, x: 395, z: 729 },
        { modelId: 'rug_woven_oval', name: 'Millstone mat', examine: 'Dusted with fresh flour.', plane: 1, x: 397, z: 727, solid: false },
        // P2: Grain Hopper + Lever Controls + Rotating Windmill Sails!
        { modelId: 'grain_hopper', category: 'hopper', name: 'Hopper', examine: 'Fill with Grain to grind into flour.', plane: 2, x: 396, z: 726, actions: ['Fill', 'Examine'] },
        { modelId: 'wall_lever', category: 'hopper_controls', name: 'Hopper controls', examine: 'Operate to grind grain down to the flour bin!', plane: 2, x: 394, z: 728, actions: ['Operate', 'Examine'] },
        { modelId: 'flour_sacks', name: 'Wheat sacks', examine: 'Harvested from Mill Lane.', plane: 2, x: 397, z: 729 },
        { modelId: 'barrel', name: 'Grain cask', examine: 'Overflow wheat awaiting the hopper.', plane: 2, x: 398, z: 725 },
        // Windmill Sails mounted cleanly on P2 South Facade!
        { modelId: 'windmill_sails', name: 'Windmill sails', examine: 'Open-lattice wooden sails turning in the breeze.', plane: 2, x: 397, z: 731, solid: false },
        // Mill Ladders connecting P0 <-> P1 <-> P2 cleanly
        {
          modelId: 'ladder', category: 'ladder', name: 'Ladder', examine: 'Climbs up to the millstones.',
          plane: 0, x: 399, z: 727, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'ladder_up', fromPlane: 0, fromX: 399, fromZ: 727, upDest: { plane: 1, x: 398, z: 727 } },
        },
        {
          modelId: 'ladder', category: 'ladder', name: 'Ladder', examine: 'Climbs up to the grain hopper or down.',
          plane: 1, x: 399, z: 727, actions: ['Climb', 'Climb-up', 'Climb-down', 'Examine'],
          transition: { kind: 'ladder_both', fromPlane: 1, fromX: 399, fromZ: 727, upDest: { plane: 2, x: 398, z: 727 }, downDest: { plane: 0, x: 398, z: 727 } },
        },
        {
          modelId: 'ladder', category: 'ladder', name: 'Ladder', examine: 'Climbs down to the millstones.',
          plane: 2, x: 399, z: 727, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'ladder_down', fromPlane: 2, fromX: 399, fromZ: 727, downDest: { plane: 1, x: 398, z: 727 } },
        },
      ],
    });
    // Emit seamless 45-degree octagonal walls across all 3 tiers of Mill Lane Mill!
    emitOctagonPerimeterWalls(wb, 0, 397, 727, 3, 1, 'wall_tudor', millId, {
      door: { x: 397, z: 730, edge: 'S' },
      windows: [{ x: 397, z: 724, edge: 'N' }, { x: 394, z: 727, edge: 'W' }, { x: 400, z: 727, edge: 'E' }],
    });
    emitOctagonPerimeterWalls(wb, 1, 397, 727, 3, 1, 'wall_tudor', millId, {
      windows: [{ x: 397, z: 724, edge: 'N' }, { x: 397, z: 730, edge: 'S' }, { x: 394, z: 727, edge: 'W' }, { x: 400, z: 727, edge: 'E' }],
    });
    emitOctagonPerimeterWalls(wb, 2, 397, 727, 3, 1, 'wall_tudor', millId, {
      windows: [{ x: 397, z: 724, edge: 'N' }, { x: 394, z: 727, edge: 'W' }, { x: 400, z: 727, edge: 'E' }],
    });

    // Fenced Golden Wheat Field SW of Mill Lane Mill (`380..392, 728..746`) + Stile + Scarecrow!
    wb.addCropPatch(380, 728, 392, 746, 'wheat', {
      fenced: true,
      gate: { x: 392, z: 736, edge: 'E' },
      stile: { x: 386, z: 728, edge: 'N' },
    });
    wb.addProp({ modelId: 'stile_wood', category: 'stile', name: 'Wooden stile', examine: 'Climb over into the wheat field.', x: 386, z: 728, solid: false, actions: ['Climb-over', 'Examine'] });
    wb.addProp({ modelId: 'scarecrow', name: 'Mill Lane scarecrow', examine: 'Guards the golden wheat.', x: 386, z: 737 });
    wb.addProp({ modelId: 'wooden_cart', name: 'Grain cart', examine: 'Hauls wheat up to Mill Lane Mill.', x: 394, z: 733 });

    // Fred the Farmer's House (`411..417, 711..716` — tight 7x6 farmhouse!) + Beehives + Shears Spawn!
    wb.buildCompositeStructure({
      name: "Fred's Farmhouse",
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'thatch_gable',
      roofColor: '#9C864A',
      wallColor: '#ECE5D4',
      floors: [{ plane: 0, shapes: [{ minX: 411, maxX: 417, minZ: 711, maxZ: 716 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 414, z: 716, edge: 'S' }],
      props: [
        { modelId: 'fireplace', name: 'Farm hearth', examine: 'Keeps the farmhouse cozy.', x: 412, z: 712 },
        { modelId: 'bed_medieval', name: "Fred's bed", examine: 'Stuffed with fresh Lumbridge wool.', x: 415, z: 712 },
        { modelId: 'table', name: 'Farm table', examine: 'Shears rest on this table.', x: 412, z: 714 },
        { modelId: 'cupboard_wood', name: 'Cupboard', examine: 'Wool skeins and shears.', x: 416, z: 715 },
        { modelId: 'flour_sacks', name: 'Wool sacks', examine: 'Ready for spinning.', x: 412, z: 715 },
      ],
    });
    wb.addGroundSpawn('shears', 413, 714, 0, 1, 30);
    wb.addProp({ modelId: 'beehive', category: 'beehive', name: "Fred's beehive", examine: 'Buzzing with Lumbridge honeybees.', x: 408, z: 713 });
    wb.addProp({ modelId: 'bee_swarm_flowers', name: 'Wildflower patch', examine: 'Bees hover above bright clover.', x: 408, z: 715, solid: false });

    // Fred's Fenced Sheep Pen (`414..440, 722..744`) with Wooden Stile (`stile_wood`) & Gate!
    wb.fillRect(0, 414, 722, 440, 744, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.addFencePen(414, 722, 440, 744, {
      kind: 'wall_fence',
      gate: { x: 426, z: 744, edge: 'S', kind: 'gate_wood' },
      stile: { x: 414, z: 732, edge: 'W' },
    });
    wb.addProp({ modelId: 'stile_wood', category: 'stile', name: 'Sheep pen stile', examine: 'Climb over into Fred the Farmer\'s sheep pen.', x: 414, z: 732, solid: false, actions: ['Climb-over', 'Examine'] });
    wb.addProp({ modelId: 'wood_trough', name: 'Water trough', examine: 'Fresh drinking water for sheep.', x: 416, z: 724 });
    wb.addProp({ modelId: 'hay_bale', name: 'Hay bale', examine: 'Golden Lumbridge straw.', x: 438, z: 724 });
    wb.addProp({ modelId: 'hay_bale', name: 'Hay bale', examine: 'Golden Lumbridge straw.', x: 438, z: 742 });

    // ------------------------------------------------------------------------
    // 7. STONE CHICKEN COOP, EAST COW PASTURE & RUINED GOBLIN HOUSE
    // ------------------------------------------------------------------------
    // Farmstead House north of Stone Chicken Coop (`455..460, 731..736` — crisp 6x6 farm cottage!)
    wb.buildCompositeStructure({
      name: 'Lumbridge East Farmhouse',
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'thatch_gable',
      roofColor: '#9C864A',
      wallColor: '#ECE5D4',
      floors: [{ plane: 0, shapes: [{ minX: 455, maxX: 460, minZ: 731, maxZ: 736 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 458, z: 736, edge: 'S' }],
      props: [
        { modelId: 'bed_medieval', name: 'Farm bed', examine: 'Simple straw mattress.', x: 456, z: 732 },
        { modelId: 'table', name: 'Egg sorting table', examine: 'Baskets of fresh eggs.', x: 459, z: 732 },
        { modelId: 'fireplace', name: 'Hearth', examine: 'Warm brick hearth.', x: 459, z: 735 },
        { modelId: 'flour_sacks', name: 'Chicken feed', examine: 'Cracked corn and grain.', x: 456, z: 735 },
        { modelId: 'rug_woven_oval', name: 'Farmhouse rug', examine: 'Cozy braided rug.', x: 457, z: 734, solid: false },
      ],
    });
    // Low Drystone-Walled Stone Chicken Coop (`455..467, 739..750`) w/ Nesting Boxes & Egg Spawns!
    wb.addFencePen(455, 739, 467, 750, {
      kind: 'wall_low_stone',
      gate: { x: 467, z: 744, edge: 'E', kind: 'gate_wood' },
      underlay: TileUnderlay.SOIL_FARM,
    });
    wb.addProp({ modelId: 'crate', name: 'Chicken nesting box', examine: 'Warm straw-lined nesting box.', x: 456, z: 740 });
    wb.addProp({ modelId: 'crate', name: 'Chicken nesting box', examine: 'Warm straw-lined nesting box.', x: 456, z: 743 });
    wb.addProp({ modelId: 'crate', name: 'Chicken nesting box', examine: 'Warm straw-lined nesting box.', x: 456, z: 746 });
    wb.addProp({ modelId: 'hay_bale', name: 'Straw nest', examine: 'Fresh straw.', x: 465, z: 740 });
    wb.addProp({ modelId: 'flour_sacks', name: 'Feed sacks', examine: 'Poultry grain.', x: 465, z: 749 });
    wb.addGroundSpawn('egg', 459, 742, 0, 1, 25);
    wb.addGroundSpawn('egg', 463, 744, 0, 1, 25);
    wb.addGroundSpawn('egg', 460, 748, 0, 1, 25);

    // East River Cow Pasture (`472..496, 736..772`) — Dairy Cows + Milkable Cows + Gates!
    wb.fillRect(0, 472, 736, 496, 772, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.addFencePen(472, 736, 496, 772, {
      kind: 'wall_fence',
      gate: { x: 472, z: 756, edge: 'W', kind: 'gate_wood' },
      stile: { x: 484, z: 772, edge: 'S' },
    });
    wb.addProp({ modelId: 'stile_wood', category: 'stile', name: 'Cow pasture stile', examine: 'Climb into the Lumbridge Cow Pasture.', x: 484, z: 772, solid: false, actions: ['Climb-over', 'Examine'] });
    wb.addProp({ modelId: 'wood_trough', name: 'Cattle trough', examine: 'Clean spring water for dairy cows.', x: 474, z: 738 });
    wb.addProp({ modelId: 'wood_trough', name: 'Cattle trough', examine: 'Clean spring water for cattle.', x: 493, z: 770 });
    wb.addProp({ modelId: 'hay_bale', name: 'Hay bale', examine: 'Sweet meadow hay.', x: 494, z: 738 });
    wb.addProp({ modelId: 'bee_swarm_flowers', name: 'Meadow clover', examine: 'Bees buzz over cow-pasture daisies.', x: 482, z: 752, solid: false });

    // Ruined Goblin Hut & East Crossroads (`478..495, 786..816`)
    wb.addProp({ modelId: 'goblin_hut', name: 'Ruined Goblin House', examine: 'A ramshackle goblin hideout east of River Lum.', x: 481, z: 794, width: 2, depth: 2, solid: true });
    wb.reserveTile(0, 481, 794, 2);
    wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Goblin campfire', examine: 'Smoky cooking fire.', x: 485, z: 796 });
    wb.addProp({ modelId: 'barrel', name: 'Looted barrel', examine: 'Full of goblin junk.', x: 480, z: 797 });
    wb.addProp({ modelId: 'crate', name: 'Goblin crate', examine: 'Chewed-up planks.', x: 484, z: 793 });
    wb.addProp({ modelId: 'lumbridge_signpost', name: 'Lumbridge Crossroads', examine: 'West: Lumbridge Castle | East: Al Kharid Toll Gate | North: Cows & Varrock.', x: 482, z: 803 });
    wb.addProp({ modelId: 'lamp_post', name: 'Crossroads lantern', examine: 'Lights the eastern road to Al Kharid.', x: 494, z: 808 });
    wb.addProp({ modelId: 'lamp_post', name: 'Crossroads lantern', examine: 'Lights the eastern road to Al Kharid.', x: 494, z: 814 });

    // ------------------------------------------------------------------------
    // 8. RIVER LUM ICONIC PROPS, AXE-IN-STUMP, 4 CANOE STATIONS & FISHING SPOTS
    // ------------------------------------------------------------------------
    wb.addProp({ modelId: 'axe_in_stump', name: 'Bronze axe in stump', examine: 'A classic bronze axe embedded in a riverbank stump!', x: 468, z: 814 });
    wb.addGroundSpawn('bronze_axe', 467, 814, 0, 1, 60);

    // 4 Authentic River Lum Canoe Stations along Lumbridge -> Champions' Guild!
    const canoeDefs: readonly { x: number; z: number; id: string; label: string }[] = [
      { x: 469, z: 818, id: 'lumbridge', label: 'Lumbridge Canoe Station' },
      { x: 464, z: 788, id: 'lumbridge_north', label: 'Lumbridge North Canoe Landing' },
      { x: 452, z: 756, id: 'lumbridge_farm', label: 'River Lum Farm Canoe Station' },
      { x: 432, z: 696, id: 'champions_guild', label: "Champions' Guild Canoe Station" },
    ];
    for (const c of canoeDefs) {
      wb.addProp({
        modelId: 'canoe_station',
        category: 'canoe_station',
        name: c.label,
        examine: 'Shape a log, dugout, stable, or waka canoe to travel River Lum!',
        x: c.x,
        z: c.z,
        width: 2,
        depth: 1,
        solid: true,
        actions: ['Chop-canoe', 'Examine'],
        resourceType: c.id,
      });
    }

    // River Lum Fly-Fishing & Bait Spots
    wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Trout and salmon leap in River Lum.', x: 468, z: 811, solid: false, actions: ['Lure', 'Bait', 'Examine'], resourceType: 'lure' });
    wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Calm eddy rich with pike and trout.', x: 465, z: 794, solid: false, actions: ['Bait', 'Lure', 'Examine'], resourceType: 'bait' });

    // Beginner Lumbridge River Agility Course props (`agilityObstacles`)
    for (const ag of LUMBRIDGE_AGILITY) {
      wb.addProp({
        modelId: ag.name.includes('wall') || ag.name.includes('Wall') ? 'stile_wood' : ag.name.includes('net') ? 'crate' : 'log_balance',
        category: 'agility',
        name: ag.name,
        examine: `Lumbridge Agility obstacle (Lvl ${ag.reqLevel}, ${ag.xp} XP).`,
        plane: ag.startPlane,
        x: ag.startX,
        z: ag.startZ,
        solid: false,
        actions: [ag.action, 'Examine'],
        resourceType: ag.id,
      });
    }

    // ------------------------------------------------------------------------
    // 9. COMPACT 2F DARK-STONE CHAMPIONS' GUILD + WEST CHICKEN GARDEN + WHEAT FIELD
    //    (`416..458, 670..698`, matching `z11-champions-guild.png` & `z11_lumbridge_swamp_grid.png`!)
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: "Champions' Guild",
      wallKind: 'wall_castle',
      buildingStyle: 'medieval_stone',
      roofStyle: 'battlement',
      roofColor: '#5C6066',
      wallColor: '#6D7178',
      floors: [
        {
          plane: 0,
          shapes: [{ minX: 422, maxX: 433, minZ: 672, maxZ: 682 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [{ minX: 425, maxX: 430, minZ: 675, maxZ: 681, overlay: TileOverlay.RED_CARPET }],
        },
        {
          plane: 1,
          shapes: [{ minX: 422, maxX: 433, minZ: 672, maxZ: 682 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 425, maxX: 430, minZ: 674, maxZ: 680, overlay: TileOverlay.BLUE_CARPET }],
        },
      ],
      roofParts: [
        { minX: 422, maxX: 433, minZ: 672, maxZ: 682, plane: 1, roofStyle: 'battlement', roofColor: '#5C6066' },
      ],
      doors: [
        { plane: 0, x: 428, z: 682, edge: 'S', kind: 'door_wood', name: "Champions' Guild door", examine: 'Entry for proven champions of Gielinor.' },
        { plane: 0, x: 422, z: 677, edge: 'W', kind: 'door_wood', name: 'Garden door', examine: 'Opens into the Guild chicken garden.' },
      ],
      partitions: [
        // Authentic Champions' Guild interior archways separating lobby/shop from war hall & P1 Scavvo armoury!
        { plane: 0, axis: 'H', fixed: 679, from: 422, to: 433, edge: 'N', wallKind: 'wall_castle', gaps: [{ at: 427, kind: 'wall_archway' }, { at: 428, kind: 'wall_archway' }] },
        { plane: 1, axis: 'H', fixed: 678, from: 422, to: 433, edge: 'N', wallKind: 'wall_castle', gaps: [{ at: 426, kind: 'wall_archway' }, { at: 427, kind: 'wall_archway' }] },
      ],
      props: [
        // P0 Guild Hall
        { modelId: 'dining_table_feast', name: 'Champions table', examine: 'Maps of Crandor and Elvarg.', plane: 0, x: 426, z: 675 },
        { modelId: 'chair', name: 'Guild chair', examine: 'Carved oak chair.', plane: 0, x: 426, z: 674 },
        { modelId: 'chair', name: 'Guild chair', examine: 'Carved oak chair.', plane: 0, x: 427, z: 676 },
        { modelId: 'weapon_rack', name: 'Champion arms', examine: 'Rune and adamantite blades.', plane: 0, x: 423, z: 673 },
        { modelId: 'armor_stand', name: 'Champion plate', examine: 'Gleaming rune armour display.', plane: 0, x: 432, z: 673 },
        { modelId: 'statue_knight', name: 'Hero statue', examine: 'Honors legendary quest heroes.', plane: 0, x: 430, z: 678 },
        { modelId: 'shop_counter_wood', name: "Valaine's display counter", examine: 'Fine blue dragonhide and runeware.', plane: 0, x: 424, z: 680 },
        { modelId: 'shop_shelves_stocked', name: 'Guild provisions', examine: 'Champion cloaks and armour oil.', plane: 0, x: 423, z: 679 },
        { modelId: 'bench', name: 'Lobby bench', examine: 'Carved oak champion bench.', plane: 0, x: 431, z: 681 },
        { modelId: 'potted_plant', name: 'Guild fern', examine: 'Brass guild planter.', plane: 0, x: 432, z: 680 },
        { modelId: 'bookcase', name: 'Dragon chronicles', examine: 'Tales of Elvarg.', plane: 0, x: 430, z: 673 },
        { modelId: 'rug_woven_oval', name: 'Guild rug', examine: 'Crimson hero rug.', plane: 0, x: 428, z: 678, solid: false },
        { modelId: 'rug_woven_oval', name: 'Entry rug', examine: 'Royal Misthalin welcome mat.', plane: 0, x: 428, z: 681, solid: false },
        { modelId: 'banner_wall', name: 'Champions crest', examine: 'Gold-embroidered sword tapestry.', plane: 0, x: 428, z: 672, solid: false },
        { modelId: 'torch_sconce', name: 'Guild torch', examine: 'Flames beside the guild door.', plane: 0, x: 427, z: 682, solid: false },
        { modelId: 'torch_sconce', name: 'Guild torch', examine: 'Flames beside the guild door.', plane: 0, x: 429, z: 682, solid: false },
        { modelId: 'torch_sconce', name: 'Hall sconce', examine: 'Warm iron wall bracket.', plane: 0, x: 422, z: 675, solid: false },
        { modelId: 'torch_sconce', name: 'Hall sconce', examine: 'Warm iron wall bracket.', plane: 0, x: 433, z: 675, solid: false },
        // Stairs P0 <-> P1
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Guild staircase', examine: 'Climbs to the upper Champions Hall.',
          plane: 0, x: 423, z: 681, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 423, fromZ: 681, upDest: { plane: 1, x: 424, z: 681 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Guild staircase', examine: 'Descends to the main Champions Hall.',
          plane: 1, x: 423, z: 681, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 423, fromZ: 681, downDest: { plane: 0, x: 424, z: 681 } },
        },
        // P1 Upper Champions Chamber (Valaine's Gallery + Scavvo's Rune Armoury!)
        { modelId: 'throne', name: 'Guildmaster seat', examine: 'Reserved for the Champions Guildmaster.', plane: 1, x: 428, z: 673 },
        { modelId: 'armor_stand', name: 'Champion armour', examine: 'Polished dragon-slayer plate.', plane: 1, x: 422, z: 674 },
        { modelId: 'candelabra_stand', name: 'Guild candelabrum', examine: 'Gleaming golden hall candles.', plane: 1, x: 426, z: 673 },
        { modelId: 'candelabra_stand', name: 'Guild candelabrum', examine: 'Gleaming golden hall candles.', plane: 1, x: 431, z: 673 },
        { modelId: 'royal_tapestry_banner', name: 'Champions Royal Tapestry', examine: 'Heraldry of the Champions Guild.', plane: 1, x: 429, z: 672, solid: false },
        { modelId: 'bookcase', name: 'Dragon lore', examine: 'Records of Crandor Island.', plane: 1, x: 424, z: 673 },
        { modelId: 'study_desk_scrolls', name: 'Quest ledger', examine: 'Lists every F2P champion.', plane: 1, x: 430, z: 674 },
        { modelId: 'cupboard_wood', name: 'Trophy cupboard', examine: 'Guild relics.', plane: 1, x: 432, z: 680 },
        { modelId: 'shop_counter_wood', name: "Scavvo's rune counter", examine: 'Finest Rune platelegs and green dragonhide.', plane: 1, x: 430, z: 680 },
        { modelId: 'shop_shelves_stocked', name: "Valaine's showcase", examine: 'Champion capes and dragonhide armour.', plane: 1, x: 423, z: 676 },
        { modelId: 'armor_stand', name: 'Gold-trim plate', examine: 'Masterwork guild armour.', plane: 1, x: 424, z: 679 },
        { modelId: 'weapon_rack', name: 'Rune arms rack', examine: 'Battleaxes and longswords.', plane: 1, x: 428, z: 681 },
        { modelId: 'bench', name: 'Armoury bench', examine: 'Sturdy oak bench.', plane: 1, x: 426, z: 681 },
        { modelId: 'table', name: 'Strategy table', examine: 'Battle maps of Misthalin.', plane: 1, x: 427, z: 676 },
        { modelId: 'chair', name: 'Guildmaster chair', examine: 'Carved oak chair.', plane: 1, x: 428, z: 676 },
        { modelId: 'rug_woven_oval', name: 'Upper guild rug', examine: 'Blue-and-gold tapestry.', plane: 1, x: 428, z: 675, solid: false },
        { modelId: 'rug_woven_oval', name: 'Armoury rug', examine: 'Woven sapphire carpet.', plane: 1, x: 428, z: 679, solid: false },
        { modelId: 'banner_lumbridge', name: 'Misthalin crest', examine: 'Banner of Misthalin champions.', plane: 1, x: 433, z: 676, solid: false },
        { modelId: 'torch_sconce', name: 'Upper torch', examine: 'Warm iron wall torch.', plane: 1, x: 422, z: 675, solid: false },
        { modelId: 'torch_sconce', name: 'Upper torch', examine: 'Warm iron wall torch.', plane: 1, x: 433, z: 674, solid: false },
        { modelId: 'torch_sconce', name: 'Armoury torch', examine: 'Warm iron wall torch.', plane: 1, x: 422, z: 680, solid: false },
      ],
    });
    // Attached Low-Stone-Walled West Chicken Garden (`416..421, 674..681`, straight from `z11-champions-guild.png`!)
    wb.addFencePen(416, 674, 421, 681, {
      kind: 'wall_low_stone',
      underlay: TileUnderlay.GRASS_MEADOW,
    });
    wb.addProp({ modelId: 'cabbage_patch', category: 'crop_patch', name: 'Garden greens', examine: 'Pecked at by Guild chickens.', x: 418, z: 677, solid: false, actions: ['Pick', 'Examine'], resourceType: 'cabbage' });
    wb.addProp({ modelId: 'cabbage_patch', category: 'crop_patch', name: 'Garden greens', examine: 'Fresh leafy greens.', x: 419, z: 679, solid: false, actions: ['Pick', 'Examine'], resourceType: 'cabbage' });

    // Large Fenced Champions' Guild Wheat Field immediately east (`438..458, 678..696`)
    wb.addCropPatch(438, 678, 458, 696, 'wheat', {
      fenced: true,
      gate: { x: 438, z: 686, edge: 'W' },
      stile: { x: 448, z: 696, edge: 'S' },
    });
    wb.addProp({ modelId: 'stile_wood', category: 'stile', name: 'Wheat field stile', examine: 'Climb into the Champions wheat field.', x: 448, z: 696, solid: false, actions: ['Climb-over', 'Examine'] });
    wb.addProp({ modelId: 'scarecrow', name: 'Field scarecrow', examine: 'Keeps crows off the golden grain.', x: 448, z: 687 });

    // ------------------------------------------------------------------------
    // 10. EMERALD-TEAL (`SWAMP_MOSS`) LUMBRIDGE SWAMP (`377..482, 854..932`)
    //     Father Urhney's Shack, Zanaris Shed, 6 Shallow Pools + Lily Pads,
    //     Swamp Cave Hole, Cliff Mine, Circular Water Altar Ruins!
    //     ZERO fake mud church altar! ZERO fake coastal lobster pier!
    // ------------------------------------------------------------------------
    // Organic emerald-teal swamp border (curved naturally instead of a straight horizontal line!)
    for (let z = 850; z <= 912; z++) {
      for (let x = 377; x <= 474; x++) {
        const northEdge = 855 + Math.round(3.5 * Math.sin(x * 0.085) + 2.0 * Math.cos(x * 0.16));
        if (z < northEdge) continue;
        const idx = z * WORLD_SIZE + x;
        if (wb.collision[idx] & CollisionFlag.WATER) continue;
        if (wb.overlays[idx] === TileOverlay.DIRT_PATH) continue;
        if (wb.buildingIds[idx] !== 0) continue;
        wb.underlays[idx] = TileUnderlay.SWAMP_MOSS;
      }
    }

    // 9 Irregular Murky Shallow Swamp Pools (matching `z11_lumbridge_swamp_grid.png`!) + Lily Pads & Reeds
    const swampPools: readonly [number, number, number, number][] = [
      [386, 868, 4.0, 3.0],
      [405, 865, 3.8, 2.8],
      [418, 876, 4.5, 3.2],
      [442, 872, 3.4, 2.6],
      [460, 867, 3.6, 3.0],
      [428, 886, 3.2, 2.4],
      [389, 881, 2.8, 2.2],
      [405, 894, 2.8, 2.0],
      [448, 884, 2.8, 2.0],
    ];
    for (const [px, pz, rx, rz] of swampPools) {
      wb.setWaterEllipse(px, pz, rx, rz, TileOverlay.SWAMP_WATER, TileUnderlay.SWAMP_MOSS);
      wb.addProp({ modelId: 'lily_pad', name: 'Swamp lily pad', examine: 'Floating pink-blossomed lotus pad.', x: px, z: pz, solid: false });
      wb.addProp({ modelId: 'lily_pad', name: 'Swamp lily pad', examine: 'Floating swamp pad.', x: px + 1, z: pz - 1, solid: false });
      wb.addProp({ modelId: 'reeds', name: 'Swamp reeds', examine: 'Tall swaying cattails.', x: Math.round(px - rx), z: pz, solid: false });
      wb.addProp({ modelId: 'reeds', name: 'Swamp reeds', examine: 'Tall swaying cattails.', x: Math.round(px + rx), z: pz, solid: false });
    }

    // Father Urhney's Swamp Shack (`393..398, 887..892` — dark rustic weathered timber hermit cabin!)
    wb.buildCompositeStructure({
      name: "Father Urhney's Shack",
      wallKind: 'wall_log_horizontal',
      buildingStyle: 'log_cabin',
      roofStyle: 'gothic_steep',
      roofColor: '#523D2B',
      wallColor: '#665238',
      floors: [{ plane: 0, shapes: [{ minX: 393, maxX: 398, minZ: 887, maxZ: 892 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 398, z: 889, edge: 'E' }],
      props: [
        { modelId: 'bed_medieval', name: "Urhney's cot", examine: 'A spartan hermit bed.', x: 394, z: 888 },
        { modelId: 'fireplace', name: 'Smoky hearth', examine: 'Wards off the swamp damp.', x: 394, z: 891 },
        { modelId: 'table', name: 'Hermit table', examine: 'Holds meditation notes.', x: 397, z: 888 },
        { modelId: 'bookcase', name: 'Old scriptures', examine: 'Dusty Saradomin texts.', x: 397, z: 891 },
        { modelId: 'rug_woven_oval', name: 'Hermit mat', examine: 'Worn woven rush mat.', x: 396, z: 890, solid: false },
      ],
    });

    // Zanaris Wooden Plank Shed (`435..439, 895..899` — dark rustic bog-timber Lost City shed!)
    wb.buildCompositeStructure({
      name: 'Zanaris Shed',
      wallKind: 'wall_log_horizontal',
      buildingStyle: 'log_cabin',
      roofStyle: 'gothic_steep',
      roofColor: '#4E3A28',
      wallColor: '#645036',
      floors: [{ plane: 0, shapes: [{ minX: 435, maxX: 439, minZ: 895, maxZ: 899 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 435, z: 897, edge: 'W', name: 'Shed door', examine: 'An oddly shimmering swamp shed door — wield a Dramen staff to enter Zanaris!' }],
      props: [
        {
          modelId: 'fairy_mushroom_ring',
          category: 'portal',
          name: 'Zanaris Shed Portal',
          examine: 'Hums with Dramen fairy magic — step inside while wielding a Dramen staff to reach Zanaris!',
          x: 438,
          z: 897,
          actions: ['Enter', 'Examine'],
          questTag: 'zanaris_shed_door',
        },
        { modelId: 'barrel', name: 'Mossy barrel', examine: 'Covered in glowing spores.', x: 436, z: 896 },
        { modelId: 'crate', name: 'Old crate', examine: 'Weathered timber crate.', x: 438, z: 899 },
      ],
    });

    // Lumbridge Swamp Caves Surface Entrance (`438, 907` -> `DUNGEON_PORTALS.lumbridgeSwampCaves`, return rope lands at `(438, 908)`!)
    wb.reserveTile(
      0,
      DUNGEON_PORTALS.lumbridgeSwampCaves.surfaceLumbridgeSwampExit.x,
      DUNGEON_PORTALS.lumbridgeSwampCaves.surfaceLumbridgeSwampExit.z,
      1
    );
    wb.addProp({
      modelId: 'trapdoor_open',
      category: 'trapdoor',
      name: 'Dark hole',
      examine: 'A rocky sinkhole descending into the glowing Lumbridge Swamp Caves.',
      x: 438,
      z: 907,
      actions: ['Climb-down', 'Examine'],
      transition: {
        kind: 'trapdoor',
        fromPlane: 0,
        fromX: 438,
        fromZ: 907,
        downDest: {
          plane: DUNGEON_PORTALS.lumbridgeSwampCaves.entry.plane,
          x: DUNGEON_PORTALS.lumbridgeSwampCaves.entry.x,
          z: DUNGEON_PORTALS.lumbridgeSwampCaves.entry.z,
        },
      },
    });

    // Lumbridge Swamp Cliff Mining Site (`453..469, 893..907` — jagged rocky crag w/ Copper, Tin, Coal, Mithril, Adamantite!)
    for (let z = 892; z <= 908; z++) {
      for (let x = 452; x <= 470; x++) {
        const dx = (x - 461) / 8.0;
        const dz = (z - 900) / 6.6;
        const ang = Math.atan2(dz, dx);
        const crag = 1.0 + 0.14 * Math.sin(ang * 3 + 0.5) + 0.08 * Math.cos(ang * 5);
        if (Math.hypot(dx, dz) <= crag) {
          const idx = z * WORLD_SIZE + x;
          if (!(wb.collision[idx] & CollisionFlag.WATER)) {
            wb.underlays[idx] = TileUnderlay.MOUNTAIN_ROCK;
            wb.overlays[idx] = TileOverlay.NONE;
            wb.collision[idx] &= ~FULL_WALK_BLOCK;
          }
        }
      }
    }
    wb.addMiningRocks([
      { x: 454, z: 894, ore: 'copper' },
      { x: 457, z: 895, ore: 'copper' },
      { x: 460, z: 894, ore: 'tin' },
      { x: 463, z: 895, ore: 'tin' },
      { x: 455, z: 900, ore: 'coal' },
      { x: 459, z: 901, ore: 'coal' },
      { x: 463, z: 900, ore: 'coal' },
      { x: 458, z: 905, ore: 'mithril' },
      { x: 462, z: 906, ore: 'mithril' },
    ]);
    // Adamantite veins using verified on-disk `rock_adamant.glb`!
    for (const [ax, az] of [[466, 903], [468, 900]] as const) {
      wb.addProp({
        modelId: 'rock_adamant',
        category: 'rock',
        name: 'Adamantite rocks',
        examine: 'Hard green adamantite veins.',
        x: ax,
        z: az,
        solid: true,
        actions: ['Mine', 'Prospect', 'Examine'],
        resourceType: 'adamant',
      });
    }

    // Circular Dark-Basalt Water Altar Ruins (`cx=397, cz=913` — dramatic dark obsidian ring + basalt sanctum matching `z11`!)
    // Sculpt walkable dark-stone headland & causeway bridge from `(397, 901)` into the darkened stone circle!
    for (let z = 902; z <= 924; z++) {
      for (let x = 386; x <= 408; x++) {
        const d = Math.hypot(x - 397, z - 913);
        const isNorthGate = Math.abs(x - 397) <= 1 && z >= 902 && z <= 908;
        if (d <= 9.5 || isNorthGate) {
          const idx = z * WORLD_SIZE + x;
          const isOuterRing = !isNorthGate && d >= 5.2 && d <= 8.8;
          wb.underlays[idx] = isOuterRing
            ? TileUnderlay.VOID_BLACK
            : d <= 5.2
              ? TileUnderlay.VOLCANO_ROCK
              : TileUnderlay.DUNGEON_STONE;
          wb.overlays[idx] = TileOverlay.NONE;
          wb.overlayShapes[idx] = 0;
          wb.collision[idx] &= ~FULL_WALK_BLOCK;
        }
      }
    }
    // Octagonal weathered dark-stone ring framing the Water Altar Ruins (open North entry!)
    emitOctagonPerimeterWalls(wb, 0, 397, 913, 7, 3, 'wall_low_stone', 0, {
      door: { x: 397, z: 906, edge: 'N', kind: 'wall_archway' },
    });
    wb.addProp({
      modelId: 'altar_water',
      category: 'portal',
      name: 'Mysterious ruins (Water)',
      examine: 'Ancient circular ruins pulsing with cerulean Water runic energy!',
      x: 396,
      z: 912,
      width: 2,
      depth: 2,
      solid: true,
      actions: ['Enter', 'Examine'],
      transition: {
        kind: 'portal',
        fromPlane: 0,
        fromX: 396,
        fromZ: 912,
        portalDest: { plane: 0, x: LUMBRIDGE_ANCHORS.waterAltarDest.x, z: LUMBRIDGE_ANCHORS.waterAltarDest.z },
        reqItemId: 'water_talisman',
      },
    });
    for (const [ox, oz] of [[393, 910], [402, 910], [393, 917], [402, 917]] as const) {
      wb.addProp({ modelId: 'runecraft_obelisk', name: 'Water obelisk', examine: 'Carved with ancient wave runes.', x: ox, z: oz });
    }

    // ------------------------------------------------------------------------
    // 11. DENSE CLUSTERED HAND-PLACED WOODLANDS, SWAMP MANGROVES & ROADSIDE LIFE
    // ------------------------------------------------------------------------
    const lumbridgeTrees: readonly TreeSpec[] = [
      // Dense West Lumbridge Clustered Oak & Regular Woods (matching `z11_lumbridge_swamp_grid.png`!)
      { x: 416, z: 814, kind: 'oak' }, { x: 410, z: 818, kind: 'oak' }, { x: 414, z: 822, kind: 'regular' },
      { x: 420, z: 826, kind: 'regular' }, { x: 414, z: 832, kind: 'oak' }, { x: 419, z: 834, kind: 'regular' },
      { x: 424, z: 836, kind: 'regular' }, { x: 432, z: 842, kind: 'yew' }, { x: 436, z: 845, kind: 'oak' },
      { x: 404, z: 826, kind: 'regular' }, { x: 398, z: 823, kind: 'oak' }, { x: 386, z: 818, kind: 'oak' },
      { x: 382, z: 813, kind: 'regular' }, { x: 384, z: 804, kind: 'regular' }, { x: 380, z: 821, kind: 'oak' },
      { x: 381, z: 828, kind: 'regular' }, { x: 387, z: 832, kind: 'oak' }, { x: 392, z: 830, kind: 'oak' },
      { x: 399, z: 838, kind: 'regular' }, { x: 393, z: 840, kind: 'regular' }, { x: 388, z: 842, kind: 'oak' },
      { x: 382, z: 846, kind: 'regular' }, { x: 404, z: 845, kind: 'oak' }, { x: 408, z: 844, kind: 'regular' },
      { x: 414, z: 848, kind: 'regular' }, { x: 418, z: 846, kind: 'oak' }, { x: 423, z: 847, kind: 'regular' },
      { x: 426, z: 812, kind: 'regular' }, { x: 421, z: 810, kind: 'oak' }, { x: 412, z: 808, kind: 'regular' },
      { x: 406, z: 817, kind: 'regular' }, { x: 424, z: 831, kind: 'oak' },
      // North Lumbridge, Mill Lane & Fred's Farm Clustered Groves
      { x: 384, z: 760, kind: 'oak' }, { x: 388, z: 764, kind: 'regular' }, { x: 392, z: 768, kind: 'regular' },
      { x: 398, z: 762, kind: 'oak' }, { x: 404, z: 764, kind: 'oak' }, { x: 409, z: 768, kind: 'regular' },
      { x: 414, z: 770, kind: 'regular' }, { x: 420, z: 765, kind: 'oak' }, { x: 424, z: 762, kind: 'oak' },
      { x: 430, z: 764, kind: 'regular' }, { x: 434, z: 766, kind: 'regular' }, { x: 438, z: 772, kind: 'oak' },
      { x: 418, z: 780, kind: 'regular' }, { x: 413, z: 782, kind: 'oak' }, { x: 388, z: 786, kind: 'oak' },
      { x: 383, z: 789, kind: 'regular' }, { x: 394, z: 788, kind: 'regular' }, { x: 402, z: 702, kind: 'oak' },
      { x: 396, z: 706, kind: 'regular' }, { x: 388, z: 710, kind: 'regular' }, { x: 382, z: 706, kind: 'oak' },
      { x: 380, z: 696, kind: 'oak' }, { x: 386, z: 693, kind: 'regular' }, { x: 392, z: 696, kind: 'regular' },
      { x: 381, z: 718, kind: 'regular' }, { x: 387, z: 721, kind: 'oak' }, { x: 412, z: 696, kind: 'oak' },
      { x: 418, z: 701, kind: 'regular' }, { x: 424, z: 708, kind: 'regular' }, { x: 430, z: 711, kind: 'oak' },
      { x: 434, z: 708, kind: 'oak' }, { x: 438, z: 714, kind: 'regular' }, { x: 402, z: 754, kind: 'regular' },
      { x: 408, z: 756, kind: 'oak' }, { x: 414, z: 754, kind: 'oak' }, { x: 422, z: 755, kind: 'regular' },
      { x: 382, z: 776, kind: 'regular' }, { x: 390, z: 778, kind: 'oak' }, { x: 396, z: 780, kind: 'oak' },
      { x: 408, z: 786, kind: 'regular' }, { x: 432, z: 776, kind: 'oak' }, { x: 440, z: 780, kind: 'regular' },
      // East of River Lum (North of Cows & Goblin Meadow Clustered Woods)
      { x: 468, z: 698, kind: 'regular' }, { x: 472, z: 702, kind: 'oak' }, { x: 477, z: 704, kind: 'regular' },
      { x: 482, z: 706, kind: 'regular' }, { x: 487, z: 703, kind: 'oak' }, { x: 491, z: 710, kind: 'oak' },
      { x: 495, z: 716, kind: 'regular' }, { x: 468, z: 716, kind: 'regular' }, { x: 473, z: 722, kind: 'oak' },
      { x: 478, z: 720, kind: 'oak' }, { x: 484, z: 725, kind: 'regular' }, { x: 488, z: 724, kind: 'regular' },
      { x: 493, z: 728, kind: 'oak' }, { x: 462, z: 708, kind: 'regular' }, { x: 464, z: 724, kind: 'oak' },
      { x: 484, z: 778, kind: 'regular' }, { x: 488, z: 778, kind: 'oak' }, { x: 494, z: 782, kind: 'regular' },
      { x: 478, z: 826, kind: 'oak' }, { x: 484, z: 822, kind: 'regular' }, { x: 494, z: 830, kind: 'regular' },
      { x: 495, z: 837, kind: 'oak' }, { x: 494, z: 842, kind: 'oak' },
      // Riverbank Willows
      { x: 464, z: 820, kind: 'willow' }, { x: 478, z: 814, kind: 'willow' },
      { x: 460, z: 768, kind: 'willow' }, { x: 444, z: 720, kind: 'willow' },
      { x: 454, z: 762, kind: 'willow' }, { x: 470, z: 824, kind: 'willow' },
      // Lumbridge Swamp Gnarled Dead Trees & Bog Willows (ZERO tropical coconut palms — matching `osrs.world`!)
      { x: 384, z: 860, kind: 'dead_morytania' }, { x: 390, z: 861, kind: 'dead' }, { x: 398, z: 860, kind: 'willow' },
      { x: 412, z: 870, kind: 'dead_morytania' }, { x: 426, z: 864, kind: 'dead_morytania' }, { x: 432, z: 864, kind: 'dead' },
      { x: 446, z: 860, kind: 'willow' }, { x: 452, z: 862, kind: 'dead_morytania' }, { x: 384, z: 890, kind: 'dead' },
      { x: 380, z: 896, kind: 'dead_morytania' }, { x: 387, z: 897, kind: 'dead' }, { x: 408, z: 890, kind: 'dead_morytania' },
      { x: 418, z: 894, kind: 'dead' }, { x: 426, z: 896, kind: 'willow' }, { x: 432, z: 901, kind: 'dead_morytania' },
      { x: 442, z: 888, kind: 'dead' }, { x: 446, z: 886, kind: 'dead_morytania' }, { x: 464, z: 882, kind: 'willow' },
      { x: 468, z: 876, kind: 'dead_morytania' }, { x: 414, z: 904, kind: 'dead_morytania' }, { x: 444, z: 904, kind: 'dead' },
      { x: 380, z: 874, kind: 'dead' }, { x: 395, z: 874, kind: 'dead_morytania' }, { x: 428, z: 874, kind: 'dead_morytania' },
      { x: 452, z: 874, kind: 'dead' }, { x: 468, z: 868, kind: 'dead_morytania' }, { x: 420, z: 906, kind: 'dead' },
      { x: 436, z: 906, kind: 'dead_morytania' }, { x: 408, z: 878, kind: 'willow' }, { x: 436, z: 878, kind: 'dead_morytania' },
    ];
    wb.addTreeGrove(lumbridgeTrees);

    // Swamp mushrooms & intentional Lumbridge flowerbeds/benches
    for (const [mx, mz] of [
      [396, 872], [416, 882], [434, 878], [450, 884], [404, 898],
    ] as const) {
      wb.addProp({ modelId: 'mushroom', name: 'Swamp mushrooms', examine: 'Damp mossy fungi.', x: mx, z: mz, solid: false });
    }
    wb.addProp({ modelId: 'flowerbed_ring', name: 'Lumbridge flowerbed', examine: 'Bright castle courtyard blooms.', x: 457, z: 820 });
    wb.addProp({ modelId: 'bench', name: 'Riverbank bench', examine: 'Rest beside River Lum.', x: 468, z: 808 });
    wb.addProp({ modelId: 'lamp_post', name: 'Street lantern', examine: 'Lights the road to Lumbridge Bridge.', x: 463, z: 806 });
    wb.addProp({ modelId: 'lamp_post', name: 'Street lantern', examine: 'Lights Lumbridge square.', x: 454, z: 808 });
    wb.addProp({ modelId: 'wooden_cart', name: 'Lumbridge cart', examine: 'Loaded with flour and wool.', x: 451, z: 814 });

    // ------------------------------------------------------------------------
    // 12. RICH HDOS 3D LUMBRIDGE COUNTRYSIDE, ROADSIDE, RIVER LUM & SWAMP DRESSING
    //     Deterministic collision-safe dressing: ZERO blocked NPCs, roads, doors, or water!
    // ------------------------------------------------------------------------
    const lumbNpcBlocked = new Set<number>();
    for (const n of LUMBRIDGE_NPC_SPAWNS) {
      if (n.plane !== 0) continue;
      const r = n.typeId === 'cow' || n.typeId === 'dairy_cow' ? 2 : 1;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        lumbNpcBlocked.add((n.z + dz) * WORLD_SIZE + (n.x + dx));
      }
    }
    const lumbWallNear = new Set<number>();
    for (const w of wb.walls) {
      if (w.plane !== 0) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        lumbWallNear.add((w.z + dz) * WORLD_SIZE + (w.x + dx));
      }
    }
    const canPlaceLumb = (x: number, z: number, solid: boolean, allowNearRoad = false, footprint2x2 = false): boolean => {
      const checkTiles: [number, number][] = [];
      if (footprint2x2) {
        // Strict 1-tile clearance around both +z and -z 2x2 bounds so zero trees/logs/rocks ever clip!
        for (let dz = -2; dz <= 1; dz++) for (let dx = -1; dx <= 2; dx++) checkTiles.push([x + dx, z + dz]);
      } else if (solid) {
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) checkTiles.push([x + dx, z + dz]);
      } else {
        checkTiles.push([x, z]);
      }
      for (const [cx, cz] of checkTiles) {
        if (cx < minX + 1 || cx > maxX - 1 || cz < minZ + 1 || cz > maxZ - 1) return false;
        const idx = cz * WORLD_SIZE + cx;
        const isCore = footprint2x2
          ? cx >= x && cx <= x + 1 && cz >= z - 1 && cz <= z
          : cx === x && cz === z;
        if (wb.occupiedPropTiles[idx] !== 0) return false;
        if (solid && (wb.collision[idx] & CollisionFlag.OBJECT_SOLID)) return false;
        if (isCore) {
          if (wb.collision[idx] & FULL_WALK_BLOCK) return false;
          if (wb.buildingIds[idx] !== 0 || wb.reservedTiles[idx] !== 0) return false;
          if (solid) {
            if (wb.overlays[idx] !== TileOverlay.NONE) return false;
            if (lumbNpcBlocked.has(idx) || lumbWallNear.has(idx)) return false;
          } else {
            if (wb.overlays[idx] === TileOverlay.DIRT_PATH || wb.overlays[idx] === TileOverlay.COBBLESTONE) return false;
          }
        } else if (solid && !allowNearRoad) {
          if (wb.buildingIds[idx] !== 0) return false;
          if (wb.overlays[idx] === TileOverlay.DIRT_PATH || wb.overlays[idx] === TileOverlay.COBBLESTONE) return false;
        }
      }
      return true;
    };

    // Handcrafted Lumbridge roadside lamps, fences, hedges, town carts, Adventurers' Camp, ruins & docks
    const lumbScenery: readonly { x: number; z: number; modelId: string; name: string; examine: string; solid?: boolean; nearRoad?: boolean }[] = [
      // Highway & Town Streetlamps
      { x: 386, z: 794, modelId: 'lamp_post', name: 'Draynor highway lamp', examine: 'Wrought-iron Misthalin road lantern.', nearRoad: true },
      { x: 404, z: 795, modelId: 'lamp_post', name: 'West road lamp', examine: 'Lights the road past Lumbridge Pond.', nearRoad: true },
      { x: 422, z: 801, modelId: 'lamp_post', name: 'Tutor road lamp', examine: 'Lights the western approach to Lumbridge.', nearRoad: true },
      { x: 440, z: 805, modelId: 'lamp_post', name: 'Pub lane lamp', examine: 'Glows outside The Sheared Ram.', nearRoad: true },
      { x: 454, z: 788, modelId: 'lamp_post', name: 'Store lantern', examine: 'Lights Lumbridge General Store.', nearRoad: true },
      { x: 462, z: 777, modelId: 'lamp_post', name: 'Bridge lantern', examine: 'Marks the North Farm wooden footbridge.', nearRoad: true },
      { x: 460, z: 834, modelId: 'lamp_post', name: 'Church lantern', examine: 'Lights the lane to Lumbridge Church.', nearRoad: true },
      { x: 484, z: 802, modelId: 'lamp_post', name: 'East bridge lamp', examine: 'Guides travelers over River Lum.', nearRoad: true },
      { x: 410, z: 718, modelId: 'lamp_post', name: 'Farm lane lamp', examine: 'Lights Fred the Farmer\'s yard.', nearRoad: true },
      { x: 403, z: 688, modelId: 'lamp_post', name: 'Guild road lamp', examine: 'Marks the crossing to Champions\' Guild.', nearRoad: true },
      { x: 426, z: 685, modelId: 'lamp_post', name: 'Guild gate lamp', examine: 'Flanks the Champions\' Guild entrance.', nearRoad: true },
      { x: 430, z: 685, modelId: 'lamp_post', name: 'Guild gate lamp', examine: 'Flanks the Champions\' Guild entrance.', nearRoad: true },
      // Town Square Hedges, Flowerbeds, Benches, Barrels & Crates
      { x: 457, z: 829, modelId: 'flowerbed_ring', name: 'Church flowerbed', examine: 'White and golden church blooms.' },
      { x: 454, z: 817, modelId: 'hedge', name: 'Castle hedge', examine: 'Neatly trimmed courtyard hedge.' },
      { x: 454, z: 819, modelId: 'hedge', name: 'Castle hedge', examine: 'Neatly trimmed courtyard hedge.' },
      { x: 446, z: 831, modelId: 'flowerbed_ring', name: 'Courtyard garden', examine: 'Bright castle blooms.' },
      { x: 449, z: 818, modelId: 'bench', name: 'Courtyard bench', examine: 'Rest inside Lumbridge Castle courtyard.' },
      { x: 449, z: 832, modelId: 'bench', name: 'Courtyard bench', examine: 'Rest inside Lumbridge Castle courtyard.' },
      { x: 452, z: 787, modelId: 'barrel', name: 'Store barrel', examine: 'Fresh pots and buckets.' },
      { x: 452, z: 788, modelId: 'crate', name: 'Store crate', examine: 'General store deliveries.' },
      { x: 441, z: 794, modelId: 'beer_keg', name: 'Pub cask', examine: 'Freshly delivered Lumbridge ale.' },
      { x: 460, z: 842, modelId: 'barrel', name: 'Axe smith barrel', examine: 'Freshly carved ash wood handles.' },
      // Farmyards, Mill Lane & Goblin Meadow Life
      { x: 408, z: 718, modelId: 'wooden_cart', name: 'Wool cart', examine: "Fred's sheared Lumbridge wool wagon." },
      { x: 409, z: 716, modelId: 'hay_bale', name: 'Farm hay', examine: 'Golden meadow straw.' },
      { x: 393, z: 726, modelId: 'flour_sacks', name: 'Milled flour', examine: 'Stacked outside Mill Lane Mill.' },
      { x: 401, z: 729, modelId: 'hay_bale', name: 'Mill hay', examine: 'Golden wheat sheaves.' },
      { x: 401, z: 731, modelId: 'bench', name: 'Mill bench', examine: 'Rest under the turning windmill sails.' },
      { x: 479, z: 750, modelId: 'hay_bale', name: 'Pasture hay', examine: 'Sweet meadow grass.' },
      { x: 492, z: 752, modelId: 'hay_bale', name: 'Pasture hay', examine: 'Sweet meadow grass.' },
      { x: 490, z: 792, modelId: 'goblin_hut', name: 'East Goblin shack', examine: 'Another ramshackle goblin tent!' },
      { x: 486, z: 798, modelId: 'wooden_cart', name: 'Raided cart', examine: 'Overturned by mischievous goblins.' },
      // River Lum Dock Bollards, Fishing Crates & Pond Benches
      { x: 467, z: 817, modelId: 'dock_bollard', name: 'Canoe bollard', examine: 'Tie-off post for Lumbridge canoes.' },
      { x: 463, z: 787, modelId: 'dock_bollard', name: 'River bollard', examine: 'Weathered oak mooring post.' },
      { x: 467, z: 812, modelId: 'fishing_crates', name: 'Trout baskets', examine: 'Woven willow angler baskets.' },
      { x: 392, z: 806, modelId: 'bench', name: 'Pond bench', examine: 'Peaceful seat by West Lumbridge Pond.' },
      { x: 404, z: 813, modelId: 'rock_boulder', name: 'Pond boulder', examine: 'Sun-warmed granite.' },
      // Lost City Adventurers' Camp (beside `warrior_adventurer@(429,892)` & `shamus@(432,897)`) + Swamp Ruins
      { x: 427, z: 893, modelId: 'campfire', name: 'Adventurers campfire', examine: 'Crackling camp fire in Lumbridge Swamp.' },
      { x: 427, z: 891, modelId: 'crate', name: 'Expedition crate', examine: 'Maps searching for the Lost City of Zanaris.' },
      { x: 430, z: 891, modelId: 'barrel', name: 'Camp barrel', examine: 'Dried rations and swamp water.' },
      { x: 428, z: 894, modelId: 'bench', name: 'Camp log bench', examine: 'Rough-hewn log seat.' },
      { x: 399, z: 887, modelId: 'campfire', name: "Urhney's fire", examine: 'Wards off the cold swamp mist.' },
      { x: 395, z: 894, modelId: 'barrel', name: 'Hermit barrel', examine: 'Collected rainwater.' },
      { x: 394, z: 902, modelId: 'stone_ruin_arch', name: 'Ancient ruin arch', examine: 'Crumbling mossy gothic arch guarding the Water Altar.', solid: false },
      { x: 400, z: 902, modelId: 'standing_brazier', name: 'Altar brazier', examine: 'Burns brightly before the obsidian Water Altar.' },
      { x: 391, z: 900, modelId: 'cliff_rock_outcrop', name: 'Mossy monolith', examine: 'Carved with faint wave runes.' },
      { x: 403, z: 900, modelId: 'dungeon_rubble', name: 'Fallen temple blocks', examine: 'Toppled altar stonework.' },
      { x: 472, z: 851, modelId: 'bone_pile', name: 'Graveyard bones', examine: 'Sun-bleached bones by the iron crypt fence.' },
      { x: 484, z: 793, modelId: 'wooden_barricade', name: 'Goblin spikes', examine: 'Ramshackle sharpened wooden stakes.' },
      { x: 424, z: 686, modelId: 'standing_brazier', name: 'Guild brazier', examine: 'Burns fiercely outside Champions Guild.' },
      { x: 432, z: 686, modelId: 'standing_brazier', name: 'Guild brazier', examine: 'Burns fiercely outside Champions Guild.' },
    ];
    for (const s of lumbScenery) {
      if (canPlaceLumb(s.x, s.z, s.solid !== false, Boolean(s.nearRoad))) {
        wb.addProp({ modelId: s.modelId, name: s.name, examine: s.examine, x: s.x, z: s.z, solid: s.solid ?? true });
      }
    }

    // Continuous Connected Roadside Split-Rail Fences & Drystone Walls (step=1 contiguous runs >=3 tiles, ZERO gapped hurdles!)
    const addLumbConnectedLine = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      modelId: 'fence_wood' | 'stone_wall_low',
      name: string,
      examine: string
    ) => {
      const vertical = x1 === x2;
      const rot = vertical ? 1 : 0;
      const pts: [number, number][] = [];
      if (vertical) {
        for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) pts.push([x1, z]);
      } else {
        for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) pts.push([x, z1]);
      }
      const isTileClear = (tx: number, tz: number): boolean => {
        if (tx < minX + 1 || tx > maxX - 1 || tz < minZ + 1 || tz > maxZ - 1) return false;
        const idx = tz * WORLD_SIZE + tx;
        if (wb.occupiedPropTiles[idx] !== 0 || wb.buildingIds[idx] !== 0 || wb.reservedTiles[idx] !== 0) return false;
        if (wb.collision[idx] & (FULL_WALK_BLOCK | CollisionFlag.OBJECT_SOLID)) return false;
        if (wb.overlays[idx] !== TileOverlay.NONE) return false;
        if (lumbNpcBlocked.has(idx) || lumbWallNear.has(idx)) return false;
        return true;
      };
      let run: [number, number][] = [];
      const flush = () => {
        if (run.length >= 3) {
          for (const [rx, rz] of run) {
            wb.addProp({ modelId, name, examine, x: rx, z: rz, rotation: rot, solid: true });
          }
        }
        run = [];
      };
      for (const [px, pz] of pts) {
        if (isTileClear(px, pz)) run.push([px, pz]);
        else flush();
      }
      flush();
    };
    addLumbConnectedLine(382, 793, 390, 793, 'fence_wood', 'Roadside fence', 'Connected Lumbridge split-rail fence.');
    addLumbConnectedLine(412, 793, 422, 793, 'fence_wood', 'Roadside fence', 'Connected Lumbridge split-rail fence.');
    addLumbConnectedLine(382, 802, 388, 802, 'stone_wall_low', 'Drystone wall', 'Mossy Lumbridge roadside drystone wall.');
    addLumbConnectedLine(412, 802, 420, 802, 'stone_wall_low', 'Drystone wall', 'Mossy Lumbridge roadside drystone wall.');
    addLumbConnectedLine(447, 752, 447, 764, 'fence_wood', 'Farm lane rail', 'Connected wooden lane fence.');
    addLumbConnectedLine(408, 700, 408, 709, 'fence_wood', 'North lane fence', 'Connected timber pasture fence.');
    addLumbConnectedLine(483, 808, 487, 808, 'stone_wall_low', 'Pasture stone wall', 'Mossy drystone pasture wall.');

    // Layered Dense Lumbridge Woodlands & Swamp Gnarled Groves + Wave 7 HDOS Understory (strictly 2x2 overlap-free!)
    const lumbForestZones: readonly [number, number, number, number, ('oak' | 'regular' | 'willow' | 'yew' | 'dead' | 'dead_morytania')[]][] = [
      [379, 804, 428, 850, ['oak', 'regular', 'regular', 'yew']],       // West Lumbridge Woods
      [379, 750, 444, 792, ['oak', 'regular', 'regular']],              // North-West Mill & Farm Hills
      [379, 686, 412, 724, ['oak', 'regular', 'willow']],               // Champions' Guild Approach Woods
      [460, 696, 497, 733, ['oak', 'regular', 'oak']],                  // North-East River Woods (above Cows)
      [478, 775, 497, 848, ['oak', 'regular', 'willow']],               // East River & Goblin Woods
      [379, 856, 474, 908, ['dead_morytania', 'dead', 'dead_morytania']], // Emerald Lumbridge Swamp Groves (ZERO palms!)
    ];
    for (const [x1, z1, x2, z2, kinds] of lumbForestZones) {
      for (let z = z1; z <= z2; z += 4) {
        for (let x = x1; x <= x2; x += 4) {
          const h = (((x * 374761393) ^ (z * 668265263)) >>> 0);
          const tx = x + (h % 3);
          const tz = z + ((h >>> 3) % 3);
          const roll = (h >>> 6) % 100;
          const isSwamp = tz >= 855;
          if (roll < 42) {
            if (canPlaceLumb(tx, tz, true, false, true)) {
              if (!isSwamp && ((h >>> 16) % 5) === 0) {
                wb.addProp({ modelId: 'tree_evergreen', category: 'tree', name: 'Evergreen', examine: 'Tall scalloped spruce conifer.', x: tx, z: tz, width: 2, depth: 2, solid: true, blocksProjectiles: true, actions: ['Chop down', 'Examine'], resourceType: 'regular' });
              } else {
                wb.addTreeGrove([{ x: tx, z: tz, kind: kinds[(h >>> 12) % kinds.length] }]);
              }
            }
          } else if (roll < 58) {
            if (canPlaceLumb(tx, tz, false, false)) {
              wb.addProp({
                modelId: isSwamp ? 'mushroom' : (h & 1) ? 'fern_clump' : 'bush',
                name: isSwamp ? 'Swamp toadstools' : (h & 1) ? 'Forest ferns' : 'Meadow bush',
                examine: isSwamp ? 'Glowing damp moss fungi.' : 'Lush arching Lumbridge woodland foliage.',
                x: tx,
                z: tz,
                solid: false,
              });
            }
          } else if (roll < 68) {
            if (canPlaceLumb(tx, tz, true, false)) {
              const pick = (h >>> 10) % 3;
              const mid = pick === 0 ? 'fallen_log' : pick === 1 ? 'cliff_rock_outcrop' : 'tree_stump';
              wb.addProp({
                modelId: mid,
                name: pick === 0 ? 'Fallen oak log' : pick === 1 ? 'Mossy rock outcrop' : 'Woodland stump',
                examine: isSwamp ? 'Sunken mossy swamp scenery.' : 'Natural Lumbridge woodland scenery.',
                x: tx,
                z: tz,
                solid: true,
              });
            }
          } else if (roll < 78) {
            if (canPlaceLumb(tx, tz, false, false)) {
              wb.addProp({
                modelId: isSwamp ? 'river_cattails' : (h & 1) ? 'flowers' : 'mushroom',
                name: isSwamp ? 'Swamp cattails' : 'Countryside wildflowers',
                examine: isSwamp ? 'Mossy wetland cattails.' : 'Bright Misthalin blooms.',
                x: tx,
                z: tz,
                solid: false,
              });
            }
          }
        }
      }
    }

    // Lush Dry-Bank River Lum Cattails & Reeds + Moored Rowboats!
    for (let z = 670; z <= 916; z += 3) {
      for (let x = 382; x <= 496; x += 3) {
        const idx = z * WORLD_SIZE + x;
        if ((wb.collision[idx] & FULL_WALK_BLOCK) || wb.buildingIds[idx] !== 0 || wb.overlays[idx] !== TileOverlay.NONE) continue;
        const adjWater =
          (wb.collision[(z - 1) * WORLD_SIZE + x] & CollisionFlag.WATER) ||
          (wb.collision[(z + 1) * WORLD_SIZE + x] & CollisionFlag.WATER) ||
          (wb.collision[z * WORLD_SIZE + (x - 1)] & CollisionFlag.WATER) ||
          (wb.collision[z * WORLD_SIZE + (x + 1)] & CollisionFlag.WATER);
        if (adjWater && !wb.occupiedPropTiles[idx]) {
          const useCat = ((x + z) & 1) === 0;
          wb.addProp({ modelId: useCat ? 'river_cattails' : 'reeds', name: useCat ? 'Riverbank cattails' : 'Riverbank reeds', examine: 'Tall mossy cattails along River Lum.', x, z, solid: false });
        }
      }
    }
    for (const [rx, rz] of [[473, 816], [456, 761], [435, 694]] as const) {
      const idx = rz * WORLD_SIZE + rx;
      if ((wb.collision[idx] & CollisionFlag.WATER) && wb.overlays[idx] === TileOverlay.WATER_RIVER) {
        wb.addProp({ modelId: 'rowboat', name: 'River Lum skiff', examine: 'A weathered wooden rowboat moored along River Lum.', x: rx, z: rz, solid: false });
      }
    }

    // Reserve fenced grazing pastures, Graveyard & Castle Courtyard so post-region forest scatter
    // keeps Fred's Sheep Pen, Cow Pasture, Chicken Coop, and Castle grounds open & authentic!
    const openPastureRects: readonly [number, number, number, number][] = [
      [414, 722, 440, 744], // Fred's Sheep Pen
      [472, 736, 496, 772], // East River Cow Pasture
      [455, 739, 467, 750], // Stone Chicken Coop
      [464, 840, 482, 854], // Lumbridge Graveyard
      [465, 835, 470, 839], // Death's Domain & Grim Reaper Alcove beside Lumbridge Church Graveyard
      [432, 804, 460, 836], // Lumbridge Castle Courtyard
    ];
    for (const [rx1, rz1, rx2, rz2] of openPastureRects) {
      for (let z = rz1; z <= rz2; z++) {
        for (let x = rx1; x <= rx2; x++) {
          wb.reserveTile(0, x, z, 0);
        }
      }
    }
  },
};
