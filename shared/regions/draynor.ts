// Hand-Authored Region Module [R03]: Draynor Manor, Draynor Village, Market, Jail
// & Wizards' Tower (`x: 288..376, z: 644..934`)
// Every landmark, coast bend, wheat field, manor wing & octagonal tower tier traced directly off
// `/tmp/osrs-refs/grid-crops/z10_draynor_manor_wizards.png` & real 3D structure photos
// (`z10-draynor-manor.png`, `z10-wizards-tower.png`, `ref-draynor.png`)!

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

/** Canonical Draynor & Wizards' Tower anchors exported for server quests, teleports & dungeon returns. */
export const DRAYNOR_ANCHORS = {
  spawn: { x: 312, z: 792, plane: 0 as Plane },
  draynorBank: { x: 317, z: 794, plane: 0 as Plane },
  draynorMarket: { x: 310, z: 790, plane: 0 as Plane },
  draynorJail: { x: 348, z: 795, plane: 0 as Plane },
  morganGarlicCupboard: { x: 316, z: 755, plane: 1 as Plane },
  manorFrontGate: { x: 326, z: 704, plane: 0 as Plane },
  manorFoyer: { x: 326, z: 668, plane: 0 as Plane },
  manorFountain: { x: 316, z: 684, plane: 0 as Plane },
  manorCryptStairs: { x: 329, z: 666, plane: 0 as Plane },
  manorCryptDest: { x: 998, z: 492, plane: 0 as Plane },
  manorBasementTrapdoor: { x: 313, z: 661, plane: 0 as Plane },
  manorBasementDest: { x: 938, z: 492, plane: 0 as Plane },
  wizardsTowerEntrance: { x: 327, z: 879, plane: 0 as Plane },
  wizardsBasementLadder: { x: 337, z: 889, plane: 0 as Plane },
  wizardsBasementDest: { x: 852, z: 606, plane: 0 as Plane },
  draynorSewersTrapdoor: { x: 315, z: 800, plane: 0 as Plane },
  draynorSewersDest: {
    x: DUNGEON_PORTALS.draynorSewers.entry.x,
    z: DUNGEON_PORTALS.draynorSewers.entry.z,
    plane: 0 as Plane,
  },
} as const;

/**
 * Emits mathematically seamless 8-sided octagonal walls (cardinal faces + exact 45-degree
 * NW_DIAG / NE_DIAG chamfers) around an `OctagonFootprint(cx, cz, r, cut)`.
 */
function emitOctagonWalls(
  wb: WorldBuilder,
  plane: Plane,
  cx: number,
  cz: number,
  r: number,
  cut: number,
  wallKind: WallEdgeKind,
  buildingId: number,
  opts?: {
    door?: { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W'; kind?: WallEdgeKind; openByDefault?: boolean };
    openings?: readonly { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W' }[];
    windows?: readonly { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W' }[];
  }
): void {
  const h = r - cut;
  const openSet = new Set((opts?.openings ?? []).map((o) => `${o.x}:${o.z}:${o.edge}`));
  const winSet = new Set((opts?.windows ?? []).map((w) => `${w.x}:${w.z}:${w.edge}`));
  const placeCardinal = (x: number, z: number, edge: 'N' | 'S' | 'E' | 'W') => {
    const key = `${x}:${z}:${edge}`;
    if (openSet.has(key)) {
      wb.reserveTile(plane, x, z, 0);
      return;
    }
    if (opts?.door && opts.door.x === x && opts.door.z === z && opts.door.edge === edge) {
      const dk = opts.door.kind ?? 'door_wood';
      wb.addWall(plane, x, z, edge, dk, buildingId, {
        interactive: dk !== 'wall_archway',
        openByDefault: opts.door.openByDefault ?? dk === 'wall_archway',
      });
    } else if (winSet.has(key)) {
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

/**
 * Paints a crisp 1-, 2-, or 3-tile-wide curved OSRS road/trail without diagonal slab bloat.
 */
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

const DRAYNOR_ZONES: readonly ZoneDef[] = [
  {
    id: 'draynor_manor',
    name: 'Draynor Manor',
    minX: 294,
    maxX: 362,
    minZ: 644,
    maxZ: 716,
    biome: 'spooky',
    musicTrack: 'spooky',
    skyHex: '#566476',
    fogStart: 40,
    fogEnd: 106,
  },
  {
    id: 'wizards_tower',
    name: "Wizards' Tower",
    minX: 290,
    maxX: 362,
    minZ: 830,
    maxZ: 932,
    biome: 'spooky',
    musicTrack: 'spooky',
    skyHex: '#7CAED8',
    fogStart: 52,
    fogEnd: 132,
  },
  {
    id: 'draynor_village',
    name: 'Draynor Village',
    minX: 288,
    maxX: 376,
    minZ: 717,
    maxZ: 829,
    biome: 'temperate',
    musicTrack: 'flute_salad',
    skyHex: '#84BCE6',
    fogStart: 54,
    fogEnd: 136,
  },
];

// Authentic Draynor Village Rooftop Agility Course (Lvl 10+, 120 XP/lap)
// EVERY Plane 1 tile rests solidly atop real 2F Draynor Village buildings!
const DRAYNOR_AGILITY: readonly AgilityObstacleDef[] = [
  { id: 'dray_rough_wall', course: 'draynor', name: 'Rough wall', action: 'Climb', reqLevel: 10, xp: 5, ticks: 3, startX: 319, startZ: 756, startPlane: 0, endX: 317, endZ: 756, endPlane: 1 },
  { id: 'dray_rope_1', course: 'draynor', name: 'Tightrope', action: 'Cross', reqLevel: 10, xp: 8, ticks: 5, startX: 316, startZ: 759, startPlane: 1, endX: 316, endZ: 767, endPlane: 1, canFail: true },
  { id: 'dray_rope_2', course: 'draynor', name: 'Tightrope', action: 'Cross', reqLevel: 10, xp: 7, ticks: 5, startX: 316, startZ: 773, startPlane: 1, endX: 316, endZ: 780, endPlane: 1, canFail: true },
  { id: 'dray_narrow_wall', course: 'draynor', name: 'Narrow wall', action: 'Balance', reqLevel: 10, xp: 7, ticks: 4, startX: 313, startZ: 782, startPlane: 1, endX: 308, endZ: 778, endPlane: 1, canFail: true },
  { id: 'dray_jump_wall', course: 'draynor', name: 'Wall', action: 'Jump-up', reqLevel: 10, xp: 10, ticks: 3, startX: 304, startZ: 781, startPlane: 1, endX: 303, endZ: 786, endPlane: 1 },
  { id: 'dray_gap', course: 'draynor', name: 'Gap', action: 'Jump', reqLevel: 10, xp: 4, ticks: 3, startX: 305, startZ: 790, startPlane: 1, endX: 314, endZ: 792, endPlane: 1, canFail: true },
  { id: 'dray_crate', course: 'draynor', name: 'Crate', action: 'Climb-down', reqLevel: 10, xp: 79, ticks: 3, startX: 320, startZ: 795, startPlane: 1, endX: 323, endZ: 795, endPlane: 0, isLapEnd: true },
];

let nextDraySpawnId = 1400;
function dsp(typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): NpcSpawnDef {
  return { id: nextDraySpawnId++, typeId, x, z, plane, facing };
}

const DRAYNOR_NPC_SPAWNS: readonly NpcSpawnDef[] = [
  // --- DRAYNOR MANOR & HAUNTED ESTATE ---
  dsp('veronica', 326, 707, 0, 0),
  dsp('professor_oddenstein', 326, 664, 2, 0),
  dsp('chicken', 328, 665, 2, 64), // Ernest the Chicken inside Oddenstein's 3F attic lab!
  dsp('skeleton', 310, 682, 0),
  dsp('skeleton', 342, 682, 0),
  dsp('zombie', 314, 696, 0),
  dsp('zombie', 338, 696, 0),

  // --- DRAYNOR VILLAGE: BANK, MARKET, COTTAGES & JAIL ---
  dsp('banker', 314, 793, 0, 192),
  dsp('banker', 314, 794, 0, 192),
  dsp('banker', 314, 795, 0, 192),
  dsp('wise_old_man', 316, 782, 0, 128),
  dsp('shop_aggie', 306, 777, 0, 192),
  dsp('captain_ned', 316, 769, 0, 64),
  dsp('morgan', 315, 756, 0, 192),
  // Draynor Market Stalls (Olivia, Fortunato, Diango, Martin the Master Gardener!)
  dsp('shop_olivia', 308, 788, 0, 0),
  dsp('shop_fortunato', 311, 788, 0, 0),
  dsp('shop_diango', 308, 792, 0, 128),
  dsp('martin_master_gardener', 314, 787, 0, 0),
  dsp('guard', 312, 790, 0, 0),
  dsp('man', 309, 795, 0),
  dsp('woman', 314, 789, 0),
  dsp('farmer', 330, 764, 0),
  dsp('farmer', 346, 778, 0),
  // Draynor Jail (Prince Ali cell, Lady Keli & Jail Guards!)
  dsp('prince_ali', 352, 795, 0, 64),
  dsp('lady_keli', 348, 795, 0, 192),
  dsp('guard_joe', 343, 795, 0, 64),
  dsp('guard', 347, 794, 0, 0),
  // Western Road Highwayman & Inland Pond Ducks (bankside walkable tiles!)
  dsp('highwayman', 294, 766, 0),
  dsp('duck', 367, 767, 0),
  dsp('duck', 373, 772, 0),

  // --- WIZARDS' TOWER (P0, P1 Traiborn, P2 Mizgog + Caged Lesser Demon!) ---
  dsp('dark_wizard_lvl7', 332, 875, 0),
  dsp('wizard_traiborn', 328, 889, 1, 64),
  dsp('wizard_mizgog', 325, 886, 2, 0),
  // 2x2 SW-anchored Lesser Demon safely inside Plane 2 iron-bar cage (328..331, 887..891)!
  dsp('lesser_demon', 329, 890, 2, 64),
];

export const draynorRegion: RegionModule = {
  id: 'draynor',
  name: 'Draynor & Wizards\' Tower',
  bounds: { minX: 288, maxX: 376, minZ: 644, maxZ: 934 },
  zones: DRAYNOR_ZONES,
  npcSpawns: DRAYNOR_NPC_SPAWNS,
  agilityObstacles: DRAYNOR_AGILITY,

  build(wb: WorldBuilder): void {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    wb.markHandAuthored(minX, minZ, maxX, maxZ);

    // ------------------------------------------------------------------------
    // 1. INLAND DRAYNOR POND (`370, 767`) & WINDING VILLAGE ROADS
    // ------------------------------------------------------------------------
    wb.setWaterEllipse(370, 767, 4.2, 6.2, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_FOREST);
    wb.addProp({ modelId: 'lily_pad', name: 'Pond lily pad', examine: 'Floating pink lotus.', x: 370, z: 765, solid: false });
    wb.addProp({ modelId: 'lily_pad', name: 'Pond lily pad', examine: 'Floating lotus pad.', x: 371, z: 769, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Pond reeds', examine: 'Cattails along Draynor Pond.', x: 366, z: 767, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Pond reeds', examine: 'Cattails along Draynor Pond.', x: 374, z: 767, solid: false });

    // Preserve pixel-exact curved roads seeded by `refTerrainMask.ts`, adding ONLY clean village
    // connectors into Draynor Market, Bank, Jail, East Border & Causeway Head (ZERO double roads!)
    paintCrispPath(
      wb,
      [
        [306, 788],
        [318, 790],
        [330, 794],
        [345, 795],
        [360, 796],
        [376, 796],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    paintCrispPath(
      wb,
      [
        [324, 792],
        [324, 756],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    paintCrispPath(
      wb,
      [
        [327, 820],
        [327, 830],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Draynor Market Square Open Packed-Dirt Plaza (matching real `osrs.world` Draynor Market!)
    wb.fillRect(0, 306, 785, 312, 796, TileUnderlay.GRASS_MEADOW, TileOverlay.DIRT_PATH, true);

    // ------------------------------------------------------------------------
    // 1B. WAVE 10 3D TOPOGRAPHY — DRAYNOR MANOR HILL, VILLAGE SLOPE, JAIL BLUFF,
    //     ELEVATED INLAND DUCK POND & WIZARDS' TOWER ISLAND MOUND (`v04`–`v06`)!
    // ------------------------------------------------------------------------
    // Smooth coastal climb: Market & Bank (`+1.6m`) -> North Village & Wheat Field (`+2.2m`) -> East Woodland (`+1.7m`)
    wb.sculptPlateau(298, 782, 328, 799, 1.6, { apron: 6, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(296, 745, 358, 781, 2.2, { apron: 8, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(330, 782, 376, 814, 1.7, { apron: 8, mode: 'max', falloff: 'gentle' });

    // Draynor Jail Raised Bluff (`+2.8m`) overlooking East Road & South Coast
    wb.sculptHill(348, 795, 14, 12, 2.8, { mode: 'max', flatTopRatio: 0.35, falloff: 'smooth' });

    // Draynor Inland Duck Pond (`(370, 767)`): Recessed Woodland Bowl (`+2.3m` rim -> `waterY = +1.45m`!)
    wb.sculptPlateau(358, 756, 382, 780, 2.3, { apron: 6, mode: 'max', falloff: 'smooth' });
    wb.sculptValley(370, 767, 10, 11, 1.1, { flatFloorRatio: 0.5, minFloorY: 1.25, falloff: 'smooth' });
    wb.setWaterBasinHeight(360, 758, 380, 778, 1.45);

    // Draynor Manor Haunted Hill (`+3.2m` elevated dark-turf estate crest!)
    wb.sculptHill(326, 666, 36, 28, 3.2, { mode: 'max', flatTopRatio: 0.45, falloff: 'smooth' });

    // Wizards' Tower Island Mound (`+2.2m` crown rising cleanly from southern sea & causeway!)
    wb.sculptHill(327, 889, 20, 20, 2.2, { mode: 'max', flatTopRatio: 0.55, falloff: 'smooth' });

    // Dead-Level Building Terraces (ZERO tilted walls, ZERO foundation gaps!)
    wb.setBuildingTerrace(306, 656, 346, 676, 3.2, 6); // Draynor Manor
    wb.setBuildingTerrace(313, 791, 320, 798, 1.8, 3); // Draynor Bank
    wb.setBuildingTerrace(313, 779, 319, 785, 2.1, 3); // Wise Old Man's House
    wb.setBuildingTerrace(303, 775, 309, 781, 2.0, 3); // Aggie's House
    wb.setBuildingTerrace(313, 767, 319, 773, 2.2, 3); // Ned's House
    wb.setBuildingTerrace(312, 753, 318, 759, 2.4, 3); // Morgan's House
    wb.setBuildingTerrace(299, 785, 305, 791, 1.6, 3); // Draynor West Cottage
    wb.setBuildingTerrace(321, 756, 326, 761, 2.3, 3); // Draynor North Cottage
    wb.setBuildingTerrace(345, 793, 353, 798, 2.8, 4); // Draynor Jail
    wb.setBuildingTerrace(316, 878, 338, 900, 2.2, 4); // Wizards' Tower

    // ------------------------------------------------------------------------
    // 2. COMPACT U-SHAPED 3F GOTHIC DRAYNOR MANOR (`307..345, 657..675`)
    //    NOT a 53x49 hangar! Uses composite `roofParts` + 4 octagonal bay-window `towers`
    //    + colonnaded front portico + blue-slate roofs + 3F Oddenstein attic cupola
    //    + Count Draynor Crypt stairs + 6-lever Basement trapdoor! (`z10-draynor-manor.png`)
    // ------------------------------------------------------------------------
    // Haunted estate turf (`DARK_GRASS`) strictly shaped inside the octagonal iron fence!
    // Also clears stray `refTerrainMask` map-icon overlays so haunted grounds stay crisp dark turf.
    for (let z = 648; z <= 704; z++) {
      for (let x = 298; x <= 356; x++) {
        const dx = Math.abs(x - 327);
        const dz = Math.abs(z - 676);
        if (dx <= 29 && dz <= 28 && dx + dz <= 49) {
          const idx = z * WORLD_SIZE + x;
          wb.underlays[idx] = TileUnderlay.DARK_GRASS;
          if (!(wb.collision[idx] & CollisionFlag.WATER)) {
            wb.overlays[idx] = TileOverlay.NONE;
            wb.overlayShapes[idx] = 0;
          }
        }
      }
    }
    // Re-paint crisp 2-tile dark gravel driveway inside estate
    paintCrispPath(wb, [[326, 706], [326, 688], [326, 676]], TileOverlay.COBBLESTONE, 2);

    wb.buildCompositeStructure({
      name: 'Draynor Manor',
      wallKind: 'wall_gothic',
      buildingStyle: 'gothic',
      roofStyle: 'hip_slate',
      roofColor: '#687482',
      wallColor: '#6E695C',
      floors: [
        {
          plane: 0,
          // Authentic U-shaped gothic manor + colonnaded South front portico (322..330, 673..675)
          shapes: [
            { minX: 307, maxX: 317, minZ: 657, maxZ: 674 }, // West Wing (Dining, Kitchen, Basement Trapdoor)
            { minX: 318, maxX: 334, minZ: 658, maxZ: 672 }, // Central Great Foyer & Crypt Stairs
            { minX: 335, maxX: 345, minZ: 657, maxZ: 674 }, // East Wing (Gothic Library & Study)
            { minX: 322, maxX: 330, minZ: 673, maxZ: 675 }, // Front Colonnaded Entry Portico
          ],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [
            { minX: 324, maxX: 328, minZ: 663, maxZ: 675, overlay: TileOverlay.RED_CARPET },
            { minX: 308, maxX: 316, minZ: 658, maxZ: 664, overlay: TileOverlay.CHECKER_MARBLE },
          ],
        },
        {
          plane: 1,
          // 2nd Floor Gothic Gallery & Haunted Bedrooms
          shapes: [
            { minX: 308, maxX: 317, minZ: 658, maxZ: 673 },
            { minX: 318, maxX: 334, minZ: 658, maxZ: 672 },
            { minX: 335, maxX: 344, minZ: 658, maxZ: 673 },
          ],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 320, maxX: 332, minZ: 662, maxZ: 668, overlay: TileOverlay.RED_CARPET }],
        },
        {
          plane: 2,
          // Iconic Elevated 3F Central Attic Cupola — Professor Oddenstein's Lab (`z10-draynor-manor.png`)!
          shapes: [{ minX: 320, maxX: 332, minZ: 660, maxZ: 668 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        },
      ],
      roofParts: [
        { minX: 307, maxX: 317, minZ: 657, maxZ: 674, plane: 1, roofStyle: 'hip_slate', ridgeAxis: 'z', roofColor: '#687482' },
        { minX: 335, maxX: 345, minZ: 657, maxZ: 674, plane: 1, roofStyle: 'hip_slate', ridgeAxis: 'z', roofColor: '#687482' },
        { minX: 318, maxX: 334, minZ: 658, maxZ: 672, plane: 1, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#687482' },
        { minX: 322, maxX: 330, minZ: 673, maxZ: 675, plane: 0, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#687482' },
        { minX: 320, maxX: 332, minZ: 660, maxZ: 668, plane: 2, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#687482' },
      ],
      // 4 Iconic Protruding Octagonal Bay Window Turrets along the South Facade (flush outside z=674 & collision-sealed!)
      towers: [
        { x: 310.0, z: 675.5, radius: 0.95, heightPlanes: 1, shape: 'octagon', capStyle: 'conical_slate', wallStyle: 'gothic', capColor: '#687482' },
        { x: 315.0, z: 675.5, radius: 0.95, heightPlanes: 1, shape: 'octagon', capStyle: 'conical_slate', wallStyle: 'gothic', capColor: '#687482' },
        { x: 337.0, z: 675.5, radius: 0.95, heightPlanes: 1, shape: 'octagon', capStyle: 'conical_slate', wallStyle: 'gothic', capColor: '#687482' },
        { x: 342.0, z: 675.5, radius: 0.95, heightPlanes: 1, shape: 'octagon', capStyle: 'conical_slate', wallStyle: 'gothic', capColor: '#687482' },
      ],
      doors: [
        { plane: 0, x: 326, z: 675, edge: 'S', kind: 'door_wood', name: 'Large manor doors', examine: 'Creaking heavy gothic double doors.' },
        { plane: 0, x: 326, z: 658, edge: 'N', kind: 'door_wood', name: 'Rear garden door', examine: 'Leads out to the manor compost garden.' },
      ],
      openings: [
        { plane: 0, x: 324, z: 675, edge: 'S' },
        { plane: 0, x: 328, z: 675, edge: 'S' },
      ],
      partitions: [
        // P0 Wings & Rooms (subdivided gothic chambers + grand foyer colonnade archway!)
        { plane: 0, axis: 'V', fixed: 317, from: 658, to: 672, edge: 'E', wallKind: 'wall_gothic', gaps: [{ at: 666, kind: 'door_wood' }] },
        { plane: 0, axis: 'V', fixed: 334, from: 658, to: 672, edge: 'E', wallKind: 'wall_gothic', gaps: [{ at: 666, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 665, from: 307, to: 317, edge: 'N', wallKind: 'wall_gothic', gaps: [{ at: 312, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 665, from: 335, to: 345, edge: 'N', wallKind: 'wall_gothic', gaps: [{ at: 340, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 664, from: 318, to: 334, edge: 'N', wallKind: 'wall_gothic', gaps: [{ at: 325, kind: 'wall_archway' }, { at: 326, kind: 'wall_archway' }, { at: 327, kind: 'wall_archway' }] },
        // P1 Bedrooms & Upper Gallery
        { plane: 1, axis: 'V', fixed: 317, from: 658, to: 672, edge: 'E', wallKind: 'wall_gothic', gaps: [{ at: 665, kind: 'door_wood' }] },
        { plane: 1, axis: 'V', fixed: 334, from: 658, to: 672, edge: 'E', wallKind: 'wall_gothic', gaps: [{ at: 665, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 666, from: 308, to: 317, edge: 'N', wallKind: 'wall_gothic', gaps: [{ at: 312, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 666, from: 335, to: 344, edge: 'N', wallKind: 'wall_gothic', gaps: [{ at: 340, kind: 'door_wood' }] },
      ],
      props: [
        // --- P0 GREAT HALL, CRYPT STAIRS & PORTICO (lush gothic foyer, zero empty voids!) ---
        { modelId: 'grandfather_clock', name: 'Haunted grandfather clock', examine: 'Chimes thirteen at midnight.', plane: 0, x: 321, z: 670 },
        { modelId: 'pillar_stone', name: 'Portico column', examine: 'Weathered mossy stone pillar.', plane: 0, x: 323, z: 674 },
        { modelId: 'pillar_stone', name: 'Portico column', examine: 'Weathered mossy stone pillar.', plane: 0, x: 329, z: 674 },
        { modelId: 'pillar_stone', name: 'Foyer column', examine: 'Cobwebbed gothic pillar.', plane: 0, x: 321, z: 665 },
        { modelId: 'pillar_stone', name: 'Foyer column', examine: 'Cobwebbed gothic pillar.', plane: 0, x: 331, z: 665 },
        { modelId: 'statue_knight', name: 'Weeping knight', examine: 'Blackened Draynor crest statue.', plane: 0, x: 322, z: 668 },
        { modelId: 'statue_knight', name: 'Weeping knight', examine: 'Blackened Draynor crest statue.', plane: 0, x: 330, z: 668 },
        { modelId: 'candelabra_stand', name: 'Gothic candelabrum', examine: 'Tall tarnished brass candles flickering eerily.', plane: 0, x: 324, z: 666 },
        { modelId: 'candelabra_stand', name: 'Gothic candelabrum', examine: 'Tall tarnished brass candles flickering eerily.', plane: 0, x: 328, z: 669 },
        { modelId: 'standing_brazier', name: 'Foyer brazier', examine: 'Smouldering iron bowl beside the crypt stairs.', plane: 0, x: 328, z: 665 },
        { modelId: 'royal_tapestry_banner', name: 'Draynor Tapestry', examine: 'Faded crimson-navy manor crest.', plane: 0, x: 326, z: 658, solid: false },
        { modelId: 'armor_stand', name: 'Haunted suit of armour', examine: 'Its eyes seem to follow you...', plane: 0, x: 320, z: 662 },
        { modelId: 'armor_stand', name: 'Haunted suit of armour', examine: 'Cold blackened steel.', plane: 0, x: 332, z: 662 },
        { modelId: 'weapon_rack', name: 'Rusty arms rack', examine: 'Ancient Draynor halberds.', plane: 0, x: 333, z: 669 },
        { modelId: 'bookcase', name: 'Hall archive', examine: 'Cobwebbed manor deeds.', plane: 0, x: 318, z: 662 },
        { modelId: 'bookcase', name: 'Hall archive', examine: 'Ancient family registries.', plane: 0, x: 334, z: 662 },
        { modelId: 'table', name: 'Foyer side table', examine: 'Covered in cobwebs.', plane: 0, x: 331, z: 670 },
        { modelId: 'table', name: 'North hall table', examine: 'Holds melted black candles.', plane: 0, x: 327, z: 660 },
        { modelId: 'chair', name: 'Dusty hall chair', examine: 'Creaks ominously.', plane: 0, x: 320, z: 668 },
        { modelId: 'chair', name: 'North hall chair', examine: 'Moth-eaten upholstery.', plane: 0, x: 328, z: 660 },
        { modelId: 'bench', name: 'Gothic bench', examine: 'Carved black oak.', plane: 0, x: 319, z: 671 },
        { modelId: 'bench', name: 'Gothic bench', examine: 'Carved black oak.', plane: 0, x: 333, z: 671 },
        { modelId: 'potted_plant', name: 'Withered fern', examine: 'Long dead in its urn.', plane: 0, x: 323, z: 659 },
        { modelId: 'potted_plant', name: 'Withered fern', examine: 'Long dead in its urn.', plane: 0, x: 329, z: 659 },
        { modelId: 'rug_woven_oval', name: 'Moth-eaten rug', examine: 'Faded crimson tapestry.', plane: 0, x: 326, z: 668, solid: false },
        { modelId: 'rug_woven_oval', name: 'Gallery rug', examine: 'Dusty red velvet runner.', plane: 0, x: 326, z: 664, solid: false },
        { modelId: 'rug_woven_oval', name: 'Foyer runner', examine: 'Torn crimson weave.', plane: 0, x: 326, z: 671, solid: false },
        { modelId: 'rug_woven_oval', name: 'Portico mat', examine: 'Torn welcome runner.', plane: 0, x: 326, z: 674, solid: false },
        { modelId: 'banner_wall', name: 'Manor tapestry', examine: 'Torn crimson Draynor crest.', plane: 0, x: 324, z: 658, solid: false },
        { modelId: 'banner_wall', name: 'Manor tapestry', examine: 'Torn crimson Draynor crest.', plane: 0, x: 328, z: 658, solid: false },
        { modelId: 'torch_sconce', name: 'Manor sconce', examine: 'Eerie dim flame.', plane: 0, x: 322, z: 673, solid: false },
        { modelId: 'torch_sconce', name: 'Manor sconce', examine: 'Eerie dim flame.', plane: 0, x: 330, z: 673, solid: false },
        { modelId: 'torch_sconce', name: 'Manor sconce', examine: 'Eerie dim flame.', plane: 0, x: 319, z: 658, solid: false },
        { modelId: 'torch_sconce', name: 'Manor sconce', examine: 'Eerie dim flame.', plane: 0, x: 333, z: 658, solid: false },
        // Count Draynor Crypt Stairs Down!
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Crypt stairs', examine: "Descends into Count Draynor's crypt.",
          plane: 0, x: 329, z: 666, actions: ['Climb-down', 'Examine'],
          transition: {
            kind: 'stairs_down',
            fromPlane: 0,
            fromX: 329,
            fromZ: 666,
            downDest: { plane: 0, x: DRAYNOR_ANCHORS.manorCryptDest.x, z: DRAYNOR_ANCHORS.manorCryptDest.z },
          },
        },
        // Main Grand Staircase P0 <-> P1 <-> P2 (strictly aligned & never clipping P1 carpet!)
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Manor staircase', examine: 'Climbs to the upper floor.',
          plane: 0, x: 323, z: 662, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 323, fromZ: 662, upDest: { plane: 1, x: 324, z: 662 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Manor staircase', examine: "Climbs up to Professor Oddenstein's attic or down.",
          plane: 1, x: 323, z: 662, actions: ['Climb', 'Climb-up', 'Climb-down', 'Examine'],
          transition: {
            kind: 'stairs_both',
            fromPlane: 1,
            fromX: 323,
            fromZ: 662,
            upDest: { plane: 2, x: 324, z: 662 },
            downDest: { plane: 0, x: 324, z: 662 },
          },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Attic staircase', examine: 'Descends to the 1st floor.',
          plane: 2, x: 323, z: 662, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 2, fromX: 323, fromZ: 662, downDest: { plane: 1, x: 324, z: 662 } },
        },

        // --- P0 WEST WING: DINING ROOM, KITCHEN & 6-LEVER BASEMENT TRAPDOOR ---
        {
          modelId: 'trapdoor_open', category: 'trapdoor', name: 'Basement trapdoor', examine: 'Descends into the 6-lever Draynor Manor Basement.',
          plane: 0, x: 313, z: 661, actions: ['Climb-down', 'Examine'],
          transition: {
            kind: 'trapdoor',
            fromPlane: 0,
            fromX: 313,
            fromZ: 661,
            downDest: { plane: 0, x: DRAYNOR_ANCHORS.manorBasementDest.x, z: DRAYNOR_ANCHORS.manorBasementDest.z },
          },
        },
        { modelId: 'wall_lever', category: 'lever', name: 'Lever A', examine: 'Connected to the Manor basement doors.', plane: 0, x: 307, z: 659, actions: ['Pull', 'Examine'], questTag: 'manor_lever_a' },
        { modelId: 'cooking_range', category: 'range', name: 'Dusty range', examine: 'Cold cast-iron stove.', plane: 0, x: 308, z: 662, actions: ['Cook', 'Examine'] },
        { modelId: 'barrel', name: 'Pantry barrel', examine: 'Smells faintly of fish food.', plane: 0, x: 315, z: 659 },
        { modelId: 'crate', name: 'Pantry crate', examine: 'Empty wine bottles.', plane: 0, x: 316, z: 661 },
        { modelId: 'cupboard_wood', name: 'Kitchen larder', examine: 'Cobwebbed shelves.', plane: 0, x: 308, z: 664 },
        { modelId: 'table', name: 'Prep table', examine: 'Dusty cutting board.', plane: 0, x: 310, z: 663 },
        { modelId: 'flour_sacks', name: 'Mouldy sacks', examine: 'Long-expired flour.', plane: 0, x: 316, z: 663 },
        { modelId: 'rug_woven_oval', name: 'Kitchen mat', examine: 'Worn hearth rug.', plane: 0, x: 311, z: 661, solid: false },
        { modelId: 'dining_table_feast', name: 'Haunted Dining Table', examine: 'Set with cobwebbed silverware.', plane: 0, x: 311, z: 669 },
        { modelId: 'dining_table_feast', name: 'Sideboard table', examine: 'Tarnished silver platters.', plane: 0, x: 314, z: 672 },
        { modelId: 'table', name: 'Serving trolley', examine: 'Dusty pewter goblets.', plane: 0, x: 315, z: 667 },
        { modelId: 'chair', name: 'Cursed chair', examine: 'Creaks softly on its own!', plane: 0, x: 311, z: 668 },
        { modelId: 'chair', name: 'Cursed chair', examine: 'Creaks softly on its own!', plane: 0, x: 312, z: 670 },
        { modelId: 'chair', name: 'Cursed chair', examine: 'Creaks softly on its own!', plane: 0, x: 312, z: 668 },
        { modelId: 'chair', name: 'Dining chair', examine: 'High-backed gothic chair.', plane: 0, x: 315, z: 668 },
        { modelId: 'bench', name: 'Dining bench', examine: 'Carved dark oak.', plane: 0, x: 308, z: 670 },
        { modelId: 'barrel', name: 'Wine cask', examine: 'Century-old Draynor vintage.', plane: 0, x: 310, z: 673 },
        { modelId: 'crate', name: 'Silverware chest', examine: 'Tarnished spoons and forks.', plane: 0, x: 316, z: 673 },
        { modelId: 'fireplace', name: 'Cold hearth', examine: 'Ashen blackened bricks.', plane: 0, x: 308, z: 672 },
        { modelId: 'bookcase', name: 'Dining cabinet', examine: 'Cracked crystal goblets.', plane: 0, x: 308, z: 667 },
        { modelId: 'rug_woven_oval', name: 'Dining rug', examine: 'Tattered banquet rug.', plane: 0, x: 312, z: 671, solid: false },
        { modelId: 'torch_sconce', name: 'Dining sconce', examine: 'Flickering iron torch.', plane: 0, x: 307, z: 669, solid: false },
        { modelId: 'torch_sconce', name: 'Kitchen sconce', examine: 'Smoky candle bracket.', plane: 0, x: 307, z: 658, solid: false },

        // --- P0 EAST WING: GOTHIC LIBRARY & SECRET BOOKCASE STUDY ---
        { modelId: 'bookcase', name: 'Secret bookcase', examine: 'One of the candlesticks looks loose...', plane: 0, x: 336, z: 659 },
        { modelId: 'bookcase', name: 'Manor Library', examine: 'Ancient vampyric chronicles.', plane: 0, x: 343, z: 659 },
        { modelId: 'bookcase', name: 'Manor Library', examine: 'Forbidden occult treatises.', plane: 0, x: 339, z: 658 },
        { modelId: 'bookcase', name: 'Manor Library', examine: 'Dusty leather tomes.', plane: 0, x: 343, z: 668 },
        { modelId: 'bookcase', name: 'Manor Library', examine: 'Genealogy of Draynor.', plane: 0, x: 336, z: 668 },
        { modelId: 'bookcase', name: 'East stack', examine: 'Rotting scrolls.', plane: 0, x: 344, z: 666 },
        { modelId: 'study_desk_scrolls', name: 'Gothic desk', examine: 'Cryptic schematics.', plane: 0, x: 340, z: 661 },
        { modelId: 'study_desk_scrolls', name: 'Reading lectern', examine: 'Candle-stained manuscript.', plane: 0, x: 338, z: 660 },
        { modelId: 'chair', name: 'Library chair', examine: 'High-backed oak chair.', plane: 0, x: 340, z: 662 },
        { modelId: 'table', name: 'Parlour table', examine: 'Holds a dusty candelabra.', plane: 0, x: 339, z: 670 },
        { modelId: 'table', name: 'Corner table', examine: 'Covered in wax drips.', plane: 0, x: 342, z: 673 },
        { modelId: 'chair', name: 'Parlour chair', examine: 'Faded velvet upholstery.', plane: 0, x: 338, z: 670 },
        { modelId: 'chair', name: 'Parlour chair', examine: 'Faded velvet upholstery.', plane: 0, x: 341, z: 670 },
        { modelId: 'bench', name: 'Library bench', examine: 'Dusty mahogany bench.', plane: 0, x: 337, z: 671 },
        { modelId: 'candelabra_stand', name: 'Study candelabrum', examine: 'Tall tarnished brass candles.', plane: 0, x: 342, z: 666 },
        { modelId: 'potted_plant', name: 'Withered urn', examine: 'Dry twisted stems.', plane: 0, x: 335, z: 661 },
        { modelId: 'cupboard_wood', name: 'Parlour cupboard', examine: 'Full of cobwebs.', plane: 0, x: 336, z: 673 },
        { modelId: 'crate', name: 'Storage box', examine: 'Old family portraits.', plane: 0, x: 344, z: 663 },
        { modelId: 'barrel', name: 'Dusty barrel', examine: 'Sour antique vintage.', plane: 0, x: 336, z: 663 },
        { modelId: 'fireplace', name: 'Study hearth', examine: 'Cold stone grate.', plane: 0, x: 344, z: 672 },
        { modelId: 'rug_woven_oval', name: 'Library rug', examine: 'Faded indigo tapestry.', plane: 0, x: 340, z: 669, solid: false },
        { modelId: 'rug_woven_oval', name: 'Study rug', examine: 'Threadbare wool rug.', plane: 0, x: 340, z: 663, solid: false },
        { modelId: 'rug_woven_oval', name: 'Reading mat', examine: 'Dusty patterned runner.', plane: 0, x: 341, z: 666, solid: false },
        { modelId: 'torch_sconce', name: 'Library sconce', examine: 'Flickers dimly.', plane: 0, x: 345, z: 660, solid: false },
        { modelId: 'torch_sconce', name: 'Parlour sconce', examine: 'Flickers dimly.', plane: 0, x: 345, z: 669, solid: false },

        // --- P1 UPPER GALLERY & HAUNTED BEDROOMS (rich gothic furnishings!) ---
        // West Master Bedroom (`308..317, 658..673`)
        { modelId: 'bed_wood', name: 'Master Manor Bed', examine: 'Gothic four-poster bed draped in crimson velvet.', plane: 1, x: 310, z: 660 },
        { modelId: 'candelabra_stand', name: 'Bedroom candelabrum', examine: 'Five flickering wax tapers.', plane: 1, x: 313, z: 660 },
        { modelId: 'candelabra_stand', name: 'Gallery candelabrum', examine: 'Casts eerie shadows down the upper hall.', plane: 1, x: 324, z: 664 },
        { modelId: 'candelabra_stand', name: 'Gallery candelabrum', examine: 'Casts eerie shadows down the upper hall.', plane: 1, x: 328, z: 664 },
        { modelId: 'wardrobe', name: 'Gothic wardrobe', examine: 'Smells of mothballs.', plane: 1, x: 309, z: 668 },
        { modelId: 'fireplace', name: 'Bedroom hearth', examine: 'Chilly draft blows down the flue.', plane: 1, x: 315, z: 671 },
        { modelId: 'table', name: 'Vanity table', examine: 'Cracked silver mirror.', plane: 1, x: 309, z: 664 },
        { modelId: 'chair', name: 'Dressing chair', examine: 'Carved mahogany chair.', plane: 1, x: 310, z: 664 },
        { modelId: 'bookcase', name: 'Bedroom shelf', examine: 'Gothic novels.', plane: 1, x: 315, z: 659 },
        { modelId: 'cupboard_wood', name: 'Linen press', examine: 'Dusty sheets.', plane: 1, x: 309, z: 672 },
        { modelId: 'study_desk_scrolls', name: 'Writing desk', examine: 'Unsent letters.', plane: 1, x: 314, z: 664 },
        { modelId: 'chair', name: 'Desk chair', examine: 'Creaking wooden chair.', plane: 1, x: 314, z: 665 },
        { modelId: 'crate', name: 'Dusty trunk', examine: 'Old travel trunks.', plane: 1, x: 312, z: 672 },
        { modelId: 'potted_plant', name: 'Dead fern', examine: 'Wilted long ago.', plane: 1, x: 316, z: 669 },
        { modelId: 'rug_woven_oval', name: 'Master bedroom rug', examine: 'Faded crimson rug.', plane: 1, x: 312, z: 666, solid: false },
        { modelId: 'rug_woven_oval', name: 'Hearth rug', examine: 'Scorched wool rug.', plane: 1, x: 313, z: 670, solid: false },
        { modelId: 'torch_sconce', name: 'Bedroom sconce', examine: 'Dim wall candle.', plane: 1, x: 308, z: 661, solid: false },
        { modelId: 'torch_sconce', name: 'Bedroom sconce', examine: 'Dim wall candle.', plane: 1, x: 317, z: 661, solid: false },
        { modelId: 'bench', name: 'Bedroom bench', examine: 'Velvet-cushioned dark oak bench.', plane: 1, x: 311, z: 668 },
        { modelId: 'barrel', name: 'Washroom barrel', examine: 'Stagnant rainwater cask.', plane: 1, x: 309, z: 670 },
        { modelId: 'potted_plant', name: 'Withered fern', examine: 'Dry brittle fronds.', plane: 1, x: 308, z: 659 },
        { modelId: 'royal_tapestry_banner', name: 'West wing tapestry', examine: 'Faded crimson Manor banner.', plane: 1, x: 308, z: 667, solid: false },
        { modelId: 'candelabra_stand', name: 'Hearth candelabrum', examine: 'Flickering gothic brass stand.', plane: 1, x: 316, z: 668 },
        { modelId: 'rug_woven_oval', name: 'Bedside runner', examine: 'Moth-eaten wool runner.', plane: 1, x: 311, z: 662, solid: false },
        // Central Upper Gallery (`318..334, 658..672`)
        { modelId: 'bookcase', name: 'Upper archive', examine: 'Manor family lineages.', plane: 1, x: 328, z: 659 },
        { modelId: 'bookcase', name: 'Upper archive', examine: 'Old tax deeds.', plane: 1, x: 332, z: 659 },
        { modelId: 'grandfather_clock', name: 'Gallery clock', examine: 'Stopped at midnight.', plane: 1, x: 332, z: 669 },
        { modelId: 'armor_stand', name: 'Gallery armour', examine: 'Rusted knight plate.', plane: 1, x: 320, z: 659 },
        { modelId: 'armor_stand', name: 'Gallery armour', examine: 'Rusted knight plate.', plane: 1, x: 320, z: 670 },
        { modelId: 'weapon_rack', name: 'Ceremonial blades', examine: 'Dusty swords.', plane: 1, x: 329, z: 671 },
        { modelId: 'table', name: 'Gallery table', examine: 'Holds an antique hourglass.', plane: 1, x: 326, z: 669 },
        { modelId: 'chair', name: 'Gallery bench', examine: 'High-backed chair.', plane: 1, x: 324, z: 670 },
        { modelId: 'pillar_stone', name: 'Gallery column', examine: 'Carved stone.', plane: 1, x: 321, z: 666 },
        { modelId: 'pillar_stone', name: 'Gallery column', examine: 'Carved stone.', plane: 1, x: 330, z: 666 },
        { modelId: 'potted_plant', name: 'Urn', examine: 'Cracked marble planter.', plane: 1, x: 325, z: 659 },
        { modelId: 'crate', name: 'Attic supplies', examine: 'Marked for Oddenstein.', plane: 1, x: 319, z: 663 },
        { modelId: 'rug_woven_oval', name: 'Gallery runner', examine: 'Dusty crimson carpet.', plane: 1, x: 326, z: 665, solid: false },
        { modelId: 'rug_woven_oval', name: 'Landing rug', examine: 'Worn wool rug.', plane: 1, x: 326, z: 661, solid: false },
        { modelId: 'torch_sconce', name: 'Gallery sconce', examine: 'Flickers in the draft.', plane: 1, x: 322, z: 672, solid: false },
        { modelId: 'torch_sconce', name: 'Gallery sconce', examine: 'Flickers in the draft.', plane: 1, x: 330, z: 672, solid: false },
        { modelId: 'bench', name: 'Portrait bench', examine: 'Carved gothic hall bench.', plane: 1, x: 322, z: 669 },
        { modelId: 'bench', name: 'Portrait bench', examine: 'Carved gothic hall bench.', plane: 1, x: 328, z: 669 },
        { modelId: 'royal_tapestry_banner', name: 'Upper crest tapestry', examine: 'Weathered crimson banner.', plane: 1, x: 326, z: 658, solid: false },
        { modelId: 'crate', name: 'Portrait crate', examine: 'Cobbled with dust and cobwebs.', plane: 1, x: 332, z: 663 },
        { modelId: 'barrel', name: 'Oil cask', examine: 'Lamp oil for gallery torches.', plane: 1, x: 319, z: 667 },
        { modelId: 'potted_plant', name: 'Gallery urn', examine: 'Cracked dark stone planter.', plane: 1, x: 332, z: 671 },
        { modelId: 'rug_woven_oval', name: 'Side gallery rug', examine: 'Torn indigo carpet.', plane: 1, x: 322, z: 665, solid: false },
        // East Guest Wing & Alchemy Study (`335..344, 658..673`)
        { modelId: 'study_desk_scrolls', name: 'East study desk', examine: 'Covered in poison formulas.', plane: 1, x: 339, z: 660 },
        { modelId: 'chair', name: 'Study chair', examine: 'Creaking wooden chair.', plane: 1, x: 339, z: 661 },
        { modelId: 'bookcase', name: 'Alchemy shelves', examine: 'Notes on piranha poison.', plane: 1, x: 343, z: 659 },
        { modelId: 'bookcase', name: 'Rare grimoires', examine: 'Leather-bound journals.', plane: 1, x: 336, z: 659 },
        { modelId: 'cupboard_wood', name: 'Storage cupboard', examine: 'Jars and empty vials.', plane: 1, x: 343, z: 671 },
        { modelId: 'bed_medieval', name: 'Guest bed', examine: 'Dusty sheets.', plane: 1, x: 337, z: 670 },
        { modelId: 'wardrobe', name: 'Guest wardrobe', examine: 'Empty hangers.', plane: 1, x: 343, z: 664 },
        { modelId: 'table', name: 'Fish food table', examine: 'Odd boxes of fish food.', plane: 1, x: 338, z: 665 },
        { modelId: 'barrel', name: 'Chemical cask', examine: 'Smells pungent.', plane: 1, x: 336, z: 663 },
        { modelId: 'crate', name: 'Glassware crate', examine: 'Packed with alchemical flasks.', plane: 1, x: 342, z: 668 },
        { modelId: 'fireplace', name: 'Guest hearth', examine: 'Cold grey ash.', plane: 1, x: 340, z: 672 },
        { modelId: 'potted_plant', name: 'Withered plant', examine: 'Dry thorny stems.', plane: 1, x: 336, z: 672 },
        { modelId: 'rug_woven_oval', name: 'Guest rug', examine: 'Moth-eaten tapestry.', plane: 1, x: 340, z: 667, solid: false },
        { modelId: 'rug_woven_oval', name: 'Study rug', examine: 'Faded green carpet.', plane: 1, x: 340, z: 662, solid: false },
        { modelId: 'torch_sconce', name: 'East wing sconce', examine: 'Flickering candle.', plane: 1, x: 344, z: 661, solid: false },
        { modelId: 'torch_sconce', name: 'East wing sconce', examine: 'Flickering candle.', plane: 1, x: 344, z: 669, solid: false },
        { modelId: 'candelabra_stand', name: 'Alchemy candelabrum', examine: 'Tall tarnished brass stand.', plane: 1, x: 341, z: 664 },
        { modelId: 'bench', name: 'Guest room bench', examine: 'Dusty mahogany bench.', plane: 1, x: 338, z: 668 },
        { modelId: 'royal_tapestry_banner', name: 'East wing tapestry', examine: 'Torn gothic crest.', plane: 1, x: 344, z: 665, solid: false },
        { modelId: 'crate', name: 'Herb crate', examine: 'Dried nightshade roots.', plane: 1, x: 336, z: 668 },
        { modelId: 'barrel', name: 'Distillate barrel', examine: 'Cloudy alchemical brine.', plane: 1, x: 343, z: 667 },
        { modelId: 'rug_woven_oval', name: 'Bedside mat', examine: 'Faded wool rug.', plane: 1, x: 338, z: 671, solid: false },

        // --- P2 ELEVATED 3F ATTIC: PROFESSOR ODDENSTEIN'S LABORATORY! ---
        { modelId: 'cauldron_witch', name: "Oddenstein's Apparatus", examine: 'Hums and sparks with bizarre chicken-transmutation rays!', plane: 2, x: 326, z: 662 },
        { modelId: 'wall_lever', category: 'lever', name: 'Machine lever', examine: 'Do not pull unless Ernest is ready!', plane: 2, x: 329, z: 660, actions: ['Pull', 'Examine'] },
        { modelId: 'study_desk_scrolls', name: 'Lab workbench', examine: 'Blueprints for the transmogrifier.', plane: 2, x: 329, z: 666 },
        { modelId: 'bookcase', name: 'Mad science notes', examine: 'Diagrams of pressure gauges and oil cans.', plane: 2, x: 321, z: 666 },
        { modelId: 'crate', name: 'Spare parts crate', examine: 'Coils, springs and wires.', plane: 2, x: 331, z: 664 },
        { modelId: 'barrel', name: 'Oil barrel', examine: 'Empty — needs an Oil Can!', plane: 2, x: 321, z: 661 },
        { modelId: 'table', name: 'Gadget table', examine: 'Rubber tubes and copper wire.', plane: 2, x: 325, z: 667 },
        { modelId: 'chair', name: 'Lab stool', examine: 'Wobbly wooden stool.', plane: 2, x: 324, z: 667 },
        { modelId: 'rug_woven_oval', name: 'Lab mat', examine: 'Scorched by electric arcs!', plane: 2, x: 326, z: 664, solid: false },
        { modelId: 'torch_sconce', name: 'Attic lamp', examine: 'Illuminates the laboratory.', plane: 2, x: 320, z: 664, solid: false },
        { modelId: 'torch_sconce', name: 'Attic lamp', examine: 'Illuminates the laboratory.', plane: 2, x: 331, z: 660, solid: false },
        { modelId: 'candelabra_stand', name: 'Lab candelabrum', examine: 'Flickering brass tapers beside Oddenstein.', plane: 2, x: 322, z: 661 },
        { modelId: 'cupboard_wood', name: 'Parts cupboard', examine: 'Copper coils and odd gauges.', plane: 2, x: 331, z: 666 },
        { modelId: 'rug_woven_oval', name: 'Attic rug', examine: 'Faded patchwork rug.', plane: 2, x: 328, z: 664, solid: false },
      ],
    });
    // Classic Ernest the Chicken ground spawns inside Manor!
    wb.addGroundSpawn('spade', 311, 660, 0, 1, 50);
    wb.addGroundSpawn('bucket', 315, 663, 0, 1, 50);
    // Collision-seal the 4 exterior south bay-turret footprints so ZERO NPCs or players clip inside them!
    for (const [tx, tz] of [
      [309, 675], [310, 675], [314, 675], [315, 675],
      [336, 675], [337, 675], [341, 675], [342, 675],
    ] as const) {
      const idx = tz * WORLD_SIZE + tx;
      wb.collision[idx] |= CollisionFlag.OBJECT_SOLID | CollisionFlag.PROJECTILE_BLOCK;
      wb.occupiedPropTiles[idx] = 1;
      wb.reserveTile(0, tx, tz, 0);
    }

    // Octagonal Wrought-Iron Manor Estate Fence (`298..356, 648..704`) w/ Front Iron Double Gates!
    wb.buildCityWallPolyline(
      0,
      [
        [306, 648], [348, 648],
        [356, 656], [356, 696],
        [348, 704], [306, 704],
        [298, 696], [298, 656],
        [306, 648],
      ],
      'wall_iron_bars',
      {
        gates: [
          { x: 325, z: 704, kind: 'gate_iron', openByDefault: false },
          { x: 326, z: 704, kind: 'gate_iron', openByDefault: false },
          { x: 327, z: 704, kind: 'gate_iron', openByDefault: false },
        ],
      }
    );
    // Haunted Manor Fountain (`draynor_manor_fountain` — Ernest the Chicken Pressure Gauge!), Monuments & Lamps
    wb.addProp({
      modelId: 'draynor_manor_fountain',
      category: 'fountain',
      name: 'Draynor Manor fountain',
      examine: 'Cracked gothic fountain swarming with vicious piranhas!',
      x: 316,
      z: 684,
      actions: ['Search', 'Examine'],
      questTag: 'manor_fountain',
    });
    wb.reserveTile(0, 316, 684, 2);
    wb.addProp({ modelId: 'gravestone_angel', name: 'Weeping angel', examine: 'Guards the haunted estate.', x: 336, z: 684 });
    wb.addProp({ modelId: 'lamp_post', name: 'Portico streetlamp', examine: 'Flickers beside the gothic manor doors.', x: 322, z: 676 });
    wb.addProp({ modelId: 'lamp_post', name: 'Portico streetlamp', examine: 'Flickers beside the gothic manor doors.', x: 330, z: 676 });
    wb.addProp({ modelId: 'lamp_post', name: 'Crooked streetlamp', examine: 'Flickers dimly along the drive.', x: 323, z: 696 });
    wb.addProp({ modelId: 'lamp_post', name: 'Crooked streetlamp', examine: 'Flickers dimly along the drive.', x: 329, z: 686 });
    wb.addProp({ modelId: 'lamp_post', name: 'Crooked streetlamp', examine: 'Flickers dimly by the gates.', x: 322, z: 702 });
    wb.addProp({ modelId: 'lamp_post', name: 'Crooked streetlamp', examine: 'Flickers dimly by the gates.', x: 330, z: 702 });

    // Dense Haunted Dead-Tree Forest (`68` gnarled dead trees choking the Manor grounds — `z10-draynor-manor.png`!)
    const manorDeadTrees: readonly TreeSpec[] = [
      { x: 302, z: 658, kind: 'dead' }, { x: 302, z: 666, kind: 'dead_morytania' }, { x: 302, z: 676, kind: 'dead' },
      { x: 304, z: 684, kind: 'dead_morytania' }, { x: 302, z: 692, kind: 'dead' }, { x: 308, z: 679, kind: 'dead' },
      { x: 308, z: 690, kind: 'dead_morytania' }, { x: 308, z: 698, kind: 'dead' }, { x: 314, z: 692, kind: 'dead' },
      { x: 316, z: 699, kind: 'dead_morytania' }, { x: 320, z: 679, kind: 'dead' }, { x: 320, z: 689, kind: 'dead_morytania' },
      { x: 320, z: 697, kind: 'dead' }, { x: 312, z: 680, kind: 'dead' }, { x: 306, z: 688, kind: 'dead' },
      { x: 332, z: 679, kind: 'dead_morytania' }, { x: 332, z: 690, kind: 'dead' }, { x: 332, z: 698, kind: 'dead_morytania' },
      { x: 338, z: 679, kind: 'dead' }, { x: 338, z: 690, kind: 'dead_morytania' }, { x: 338, z: 700, kind: 'dead' },
      { x: 344, z: 679, kind: 'dead_morytania' }, { x: 344, z: 688, kind: 'dead' }, { x: 344, z: 696, kind: 'dead_morytania' },
      { x: 350, z: 660, kind: 'dead' }, { x: 350, z: 670, kind: 'dead_morytania' }, { x: 350, z: 680, kind: 'dead' },
      { x: 350, z: 690, kind: 'dead_morytania' }, { x: 348, z: 698, kind: 'dead' }, { x: 314, z: 652, kind: 'dead' },
      { x: 322, z: 652, kind: 'dead_morytania' }, { x: 332, z: 652, kind: 'dead' }, { x: 342, z: 652, kind: 'dead_morytania' },
      { x: 306, z: 653, kind: 'dead' }, { x: 346, z: 654, kind: 'dead' }, { x: 321, z: 684, kind: 'dead' },
      // Extra gnarled clusters packing the Manor south/west/east haunted woods!
      { x: 300, z: 662, kind: 'dead_morytania' }, { x: 300, z: 672, kind: 'dead' }, { x: 300, z: 682, kind: 'dead_morytania' },
      { x: 304, z: 669, kind: 'dead' }, { x: 304, z: 678, kind: 'dead_morytania' }, { x: 305, z: 694, kind: 'dead' },
      { x: 311, z: 686, kind: 'dead_morytania' }, { x: 311, z: 694, kind: 'dead' }, { x: 312, z: 700, kind: 'dead_morytania' },
      { x: 317, z: 695, kind: 'dead' }, { x: 318, z: 701, kind: 'dead_morytania' }, { x: 322, z: 693, kind: 'dead' },
      { x: 323, z: 700, kind: 'dead_morytania' }, { x: 330, z: 694, kind: 'dead' }, { x: 331, z: 701, kind: 'dead_morytania' },
      { x: 335, z: 693, kind: 'dead' }, { x: 335, z: 699, kind: 'dead_morytania' }, { x: 341, z: 687, kind: 'dead' },
      { x: 341, z: 695, kind: 'dead_morytania' }, { x: 342, z: 701, kind: 'dead' }, { x: 347, z: 683, kind: 'dead_morytania' },
      { x: 347, z: 692, kind: 'dead' }, { x: 352, z: 665, kind: 'dead_morytania' }, { x: 353, z: 675, kind: 'dead' },
      { x: 353, z: 685, kind: 'dead_morytania' }, { x: 348, z: 664, kind: 'dead' }, { x: 348, z: 674, kind: 'dead_morytania' },
      { x: 310, z: 651, kind: 'dead_morytania' }, { x: 318, z: 651, kind: 'dead' }, { x: 327, z: 651, kind: 'dead_morytania' },
      { x: 337, z: 651, kind: 'dead' }, { x: 344, z: 651, kind: 'dead_morytania' },
    ];
    wb.addTreeGrove(manorDeadTrees);
    for (const [mx, mz] of [[318, 692], [334, 687], [342, 692], [309, 685], [330, 682]] as const) {
      wb.addProp({ modelId: 'mushroom', name: 'Manor mushrooms', examine: 'Yellow-green haunted fungi.', x: mx, z: mz, solid: false });
    }

    // ------------------------------------------------------------------------
    // 3. DRAYNOR VILLAGE: WHEAT FIELD, PIG PEN, MARKET, COTTAGES, BANK & JAIL!
    //    All 2F village houses carry solid Plane 1 floors for Draynor Rooftop Agility!
    // ------------------------------------------------------------------------
    // Fenced North-East Golden Wheat Field (`332..351, 746..773`, exact match to `z10_draynor_manor_wizards.png`!)
    wb.addCropPatch(332, 746, 351, 773, 'wheat', {
      fenced: true,
      gate: { x: 332, z: 760, edge: 'W' },
      stile: { x: 342, z: 773, edge: 'S' },
    });
    wb.addProp({ modelId: 'stile_wood', category: 'stile', name: 'Draynor wheat stile', examine: 'Climb over into the Draynor wheat field.', x: 342, z: 773, solid: false, actions: ['Climb-over', 'Examine'] });
    wb.addProp({ modelId: 'scarecrow', name: 'Draynor scarecrow', examine: 'Watches over Draynor Village wheat.', x: 342, z: 759 });

    // Cozy 8x8 Draynor Bank (`313..320, 791..798`, 2F — warm rusty terracotta roof matching `osrs.world`!)
    wb.buildCompositeStructure({
      name: 'Draynor Bank',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#8E4432',
      wallColor: '#7F7869',
      floors: [
        { plane: 0, shapes: [{ minX: 313, maxX: 320, minZ: 791, maxZ: 798 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
        { plane: 1, shapes: [{ minX: 313, maxX: 320, minZ: 791, maxZ: 798 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      ],
      doors: [{ plane: 0, x: 317, z: 791, edge: 'N', kind: 'wall_archway', openByDefault: true }],
      props: [
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Draynor Village Bank.', x: 315, z: 793, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Draynor Village Bank.', x: 315, z: 794, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Draynor Village Bank.', x: 315, z: 795, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Draynor Village Bank.', x: 315, z: 796, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'pillar_stone', name: 'Bank column', examine: 'Cracked slightly from a famous robbery.', x: 319, z: 792 },
        { modelId: 'potted_plant', name: 'Bank plant', examine: 'Potted village fern.', x: 319, z: 797 },
        { modelId: 'crate', name: 'Safe deposit boxes', examine: 'Guarded bank vaults.', x: 314, z: 797 },
        { modelId: 'study_desk_scrolls', name: 'Ledger desk', examine: 'Draynor account books.', x: 318, z: 797 },
        { modelId: 'crate', name: 'Rooftop crates', examine: 'Stored above Draynor Bank.', plane: 1, x: 316, z: 794 },
        { modelId: 'barrel', name: 'Rooftop barrel', examine: 'Weathered oak cask.', plane: 1, x: 318, z: 796 },
        { modelId: 'bookcase', name: 'Bank records', examine: 'Old bank ledgers.', plane: 1, x: 315, z: 792 },
        { modelId: 'study_desk_scrolls', name: 'Manager desk', examine: 'Audited Draynor accounts.', plane: 1, x: 318, z: 792 },
        { modelId: 'chair', name: 'Manager chair', examine: 'Leather-backed oak chair.', plane: 1, x: 318, z: 793 },
        { modelId: 'cupboard_wood', name: 'Archive cupboard', examine: 'Locked strongboxes.', plane: 1, x: 314, z: 797 },
        { modelId: 'candelabra_stand', name: 'Vault candelabrum', examine: 'Lights the upstairs bank archive.', plane: 1, x: 314, z: 794 },
        { modelId: 'rug_woven_oval', name: 'Upstairs rug', examine: 'Woven wool rug.', plane: 1, x: 317, z: 795, solid: false },
      ],
    });

    // Draynor Sewers Surface Trapdoor (`315, 800` -> `DUNGEON_PORTALS.draynorSewers`, return ladder lands at `(316, 800)`!)
    wb.reserveTile(
      0,
      DUNGEON_PORTALS.draynorSewers.surfaceDraynorExit.x,
      DUNGEON_PORTALS.draynorSewers.surfaceDraynorExit.z,
      0
    );
    wb.addProp({
      modelId: 'trapdoor_open',
      category: 'trapdoor',
      name: 'Trapdoor',
      examine: 'An iron sewer grate descending into the damp Draynor Sewers.',
      x: 315,
      z: 800,
      actions: ['Climb-down', 'Examine'],
      transition: {
        kind: 'trapdoor',
        fromPlane: 0,
        fromX: 315,
        fromZ: 800,
        downDest: {
          plane: DUNGEON_PORTALS.draynorSewers.entry.plane,
          x: DUNGEON_PORTALS.draynorSewers.entry.x,
          z: DUNGEON_PORTALS.draynorSewers.entry.z,
        },
      },
    });

    // Wise Old Man's Cozy 7x7 Cottage (`313..319, 779..785`, 2F — warm terracotta roof matching `osrs.world`!)
    wb.buildCompositeStructure({
      name: "Wise Old Man's House",
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#8E4432',
      wallColor: '#827B6C',
      floors: [
        { plane: 0, shapes: [{ minX: 313, maxX: 319, minZ: 779, maxZ: 785 }], floorOverlay: TileOverlay.TIMBER_PLANK },
        { plane: 1, shapes: [{ minX: 313, maxX: 319, minZ: 779, maxZ: 785 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      ],
      doors: [{ plane: 0, x: 316, z: 785, edge: 'S' }],
      props: [
        { modelId: 'bookcase', name: 'Ancient library', examine: 'Tomes of legendary quests.', x: 314, z: 780 },
        { modelId: 'bookcase', name: 'Ancient library', examine: 'Dusty blue partyhat sketches...', x: 318, z: 780 },
        { modelId: 'grandfather_clock', name: 'Study clock', examine: 'Ticks steadily.', x: 314, z: 783 },
        { modelId: 'study_desk_scrolls', name: 'Telescope & notes', examine: 'Aimed suspiciously toward Draynor Bank!', x: 317, z: 783 },
        { modelId: 'rug_woven_oval', name: 'Blue study rug', examine: 'Worn Saradomin rug.', x: 316, z: 782, solid: false },
        { modelId: 'chair', name: 'Armchair', examine: 'Retired adventurer chair.', x: 315, z: 781 },
        { modelId: 'bed_medieval', name: 'Attic cot', examine: 'Simple loft bed.', plane: 1, x: 315, z: 781 },
        { modelId: 'bookcase', name: 'Attic books', examine: 'Stacked high.', plane: 1, x: 318, z: 783 },
        { modelId: 'wardrobe', name: 'Robes chest', examine: 'Blue partyhat box.', plane: 1, x: 314, z: 784 },
        { modelId: 'table', name: 'Loft table', examine: 'Candle and quill.', plane: 1, x: 318, z: 780 },
        { modelId: 'candelabra_stand', name: 'Attic candelabrum', examine: 'Lights the Wise Old Man\'s dusty loft.', plane: 1, x: 314, z: 780 },
        { modelId: 'rug_woven_oval', name: 'Loft rug', examine: 'Cozy attic rug.', plane: 1, x: 316, z: 782, solid: false },
      ],
    });

    // Aggie's Cozy 7x7 Witch House (`303..309, 775..781`, 2F — weathered dark Draynor roof!)
    wb.buildCompositeStructure({
      name: "Aggie's House",
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'gothic_steep',
      roofColor: '#564538',
      wallColor: '#DCD4C0',
      floors: [
        { plane: 0, shapes: [{ minX: 303, maxX: 309, minZ: 775, maxZ: 781 }], floorOverlay: TileOverlay.TIMBER_PLANK },
        { plane: 1, shapes: [{ minX: 303, maxX: 309, minZ: 775, maxZ: 781 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      ],
      doors: [{ plane: 0, x: 309, z: 778, edge: 'E' }],
      props: [
        { modelId: 'cauldron_witch', name: "Aggie's cauldron", examine: 'Bubbles with vivid red, yellow, and blue dyes!', x: 304, z: 777 },
        { modelId: 'witch_shelf_ingredients', name: 'Dye ingredients shelf', examine: 'Redberries, onions, woad leaves, and potions.', x: 304, z: 776 },
        { modelId: 'shop_counter_wood', name: 'Dye counter', examine: 'Order custom dyes and skin paste here.', x: 306, z: 776 },
        { modelId: 'barrel', name: 'Dye barrel', examine: 'Stained bright indigo.', x: 304, z: 780 },
        { modelId: 'table', name: 'Herb table', examine: 'Crushed petals and jars.', x: 307, z: 780 },
        { modelId: 'rug_woven_oval', name: 'Witch rug', examine: 'Splattered with vibrant dyes.', x: 306, z: 778, solid: false },
        { modelId: 'crate', name: 'Herb loft crate', examine: 'Dried herbs.', plane: 1, x: 305, z: 777 },
        { modelId: 'barrel', name: 'Loft cask', examine: 'Aged dye base.', plane: 1, x: 307, z: 779 },
        { modelId: 'bed_medieval', name: "Aggie's bed", examine: 'Purple quilted bed.', plane: 1, x: 304, z: 776 },
        { modelId: 'witch_shelf_ingredients', name: 'Attic potions', examine: 'Rare dye extracts.', plane: 1, x: 308, z: 776 },
        { modelId: 'table', name: 'Drying table', examine: 'Pressed flowers.', plane: 1, x: 305, z: 780 },
        { modelId: 'rug_woven_oval', name: 'Woven rug', examine: 'Dyed bright magenta.', plane: 1, x: 306, z: 778, solid: false },
      ],
    });
    // Onion patch outside Aggie's House (classic F2P Onion spawn for Yellow Dye & Witch's Potion!)
    wb.addCropPatch(297, 775, 301, 780, 'onion', { fenced: false });

    // Ned's Cozy 7x7 Rope House (`313..319, 767..773`, 2F — weathered dark Draynor roof!)
    wb.buildCompositeStructure({
      name: "Ned's House",
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'gothic_steep',
      roofColor: '#564538',
      wallColor: '#DCD4C0',
      floors: [
        { plane: 0, shapes: [{ minX: 313, maxX: 319, minZ: 767, maxZ: 773 }], floorOverlay: TileOverlay.TIMBER_PLANK },
        { plane: 1, shapes: [{ minX: 313, maxX: 319, minZ: 767, maxZ: 773 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      ],
      doors: [{ plane: 0, x: 313, z: 770, edge: 'W' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Rope workbench', examine: 'Ned weaves sturdy rope and blonde wigs here.', x: 316, z: 768 },
        { modelId: 'shop_shelves_stocked', name: 'Nautical shelves', examine: 'Coils of hemp rope and sea charts.', x: 318, z: 768 },
        { modelId: 'bed_medieval', name: "Ned's hammock bed", examine: 'Smells faintly of sea salt.', x: 318, z: 771 },
        { modelId: 'barrel', name: 'Tar barrel', examine: 'Used to waterproof ship hulls.', x: 314, z: 772 },
        { modelId: 'chair', name: 'Captain chair', examine: 'Carved from ship oak.', x: 315, z: 771 },
        { modelId: 'rug_woven_oval', name: 'Rope rug', examine: 'Coiled sisal mat.', x: 316, z: 770, solid: false },
        { modelId: 'crate', name: 'Ship supplies', examine: 'Rigging and canvas.', plane: 1, x: 315, z: 769 },
        { modelId: 'barrel', name: 'Old rum cask', examine: 'Empty.', plane: 1, x: 318, z: 771 },
        { modelId: 'flour_sacks', name: 'Hemp bales', examine: 'Raw rope fibres.', plane: 1, x: 314, z: 768 },
        { modelId: 'table', name: 'Chart table', examine: 'Routes to Crandor.', plane: 1, x: 318, z: 768 },
        { modelId: 'candelabra_stand', name: 'Sailor lantern', examine: 'Warm brass nautical candelabrum.', plane: 1, x: 314, z: 772 },
        { modelId: 'rug_woven_oval', name: 'Loft mat', examine: 'Braided rope mat.', plane: 1, x: 316, z: 770, solid: false },
      ],
    });

    // Morgan's Cozy 7x7 2F House (`312..318, 753..759`, Garlic Cupboard upstairs!)
    wb.buildCompositeStructure({
      name: "Morgan's House",
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'gothic_steep',
      roofColor: '#564538',
      wallColor: '#DCD4C0',
      floors: [
        { plane: 0, shapes: [{ minX: 312, maxX: 318, minZ: 753, maxZ: 759 }], floorOverlay: TileOverlay.TIMBER_PLANK },
        { plane: 1, shapes: [{ minX: 312, maxX: 318, minZ: 753, maxZ: 759 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      ],
      doors: [{ plane: 0, x: 318, z: 756, edge: 'E' }],
      props: [
        { modelId: 'fireplace', name: 'Cottage hearth', examine: 'Strings of garlic hang above the mantel.', plane: 0, x: 313, z: 754 },
        { modelId: 'table', name: 'Oak table', examine: 'Weathered wooden table.', plane: 0, x: 315, z: 754 },
        { modelId: 'chair', name: 'Chair', examine: 'Simple village chair.', plane: 0, x: 316, z: 754 },
        { modelId: 'bookcase', name: 'Vampyre lore', examine: 'Warnings about Count Draynor.', plane: 0, x: 313, z: 758 },
        { modelId: 'rug_woven_oval', name: 'Cottage rug', examine: 'Warm wool rug.', plane: 0, x: 315, z: 756, solid: false },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: "Climbs to Morgan's upstairs bedroom.",
          plane: 0, x: 313, z: 756, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 313, fromZ: 756, upDest: { plane: 1, x: 314, z: 756 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: "Descends to Morgan's ground floor.",
          plane: 1, x: 313, z: 756, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 313, fromZ: 756, downDest: { plane: 0, x: 314, z: 756 } },
        },
        // Upstairs Vampyre Slayer Garlic Cupboard!
        {
          modelId: 'cupboard_wood',
          category: 'cupboard',
          name: 'Cupboard',
          examine: 'Smells strongly of fresh garlic!',
          plane: 1,
          x: 316,
          z: 755,
          actions: ['Search', 'Examine'],
          questTag: 'garlic_cupboard',
        },
        { modelId: 'bed_medieval', name: "Morgan's bed", examine: 'Surrounded by garlic cloves.', plane: 1, x: 315, z: 758 },
        { modelId: 'wardrobe', name: 'Wardrobe', examine: 'Simple villager robes.', plane: 1, x: 313, z: 754 },
        { modelId: 'table', name: 'Bedside table', examine: 'Holds silver candlesticks.', plane: 1, x: 317, z: 754 },
        { modelId: 'rug_woven_oval', name: 'Bedroom rug', examine: 'Warm wool rug.', plane: 1, x: 315, z: 756, solid: false },
      ],
    });
    wb.addGroundSpawn('garlic', 316, 754, 1, 1, 45);

    // Supporting Cozy 7x7 2F Draynor Cottages (West Market Cottage `299..305, 785..791` & NE Cottage `321..326, 756..761`)
    wb.buildCompositeStructure({
      name: 'Draynor West Cottage',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable',
      roofColor: '#4E5560',
      wallColor: '#7F7869',
      floors: [
        { plane: 0, shapes: [{ minX: 299, maxX: 305, minZ: 785, maxZ: 791 }], floorOverlay: TileOverlay.TIMBER_PLANK },
        { plane: 1, shapes: [{ minX: 299, maxX: 305, minZ: 785, maxZ: 791 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      ],
      doors: [{ plane: 0, x: 305, z: 788, edge: 'E' }],
      props: [
        { modelId: 'bed_medieval', name: 'Cottage bed', examine: 'Cozy village bed.', x: 300, z: 786 },
        { modelId: 'fireplace', name: 'Hearth', examine: 'Warm stone hearth.', x: 300, z: 790 },
        { modelId: 'table', name: 'Village table', examine: 'Set with bread and cheese.', x: 302, z: 788 },
        { modelId: 'chair', name: 'Chair', examine: 'Oak chair.', x: 303, z: 788 },
        { modelId: 'cupboard_wood', name: 'Cupboard', examine: 'Household supplies.', x: 304, z: 786 },
        { modelId: 'rug_woven_oval', name: 'Cottage rug', examine: 'Warm wool rug.', x: 302, z: 789, solid: false },
        { modelId: 'crate', name: 'Attic box', examine: 'Rooftop clutter.', plane: 1, x: 301, z: 788 },
        { modelId: 'barrel', name: 'Attic barrel', examine: 'Stored grain.', plane: 1, x: 303, z: 789 },
        { modelId: 'bed_medieval', name: 'Loft bed', examine: 'Cozy attic bed.', plane: 1, x: 300, z: 786 },
        { modelId: 'cupboard_wood', name: 'Loft chest', examine: 'Winter cloaks.', plane: 1, x: 304, z: 786 },
        { modelId: 'table', name: 'Loft table', examine: 'Old lamp and books.', plane: 1, x: 300, z: 790 },
        { modelId: 'rug_woven_oval', name: 'Loft rug', examine: 'Woven rag rug.', plane: 1, x: 302, z: 788, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Draynor North Cottage',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable',
      roofColor: '#4E5560',
      wallColor: '#7F7869',
      floors: [{ plane: 0, shapes: [{ minX: 321, maxX: 326, minZ: 756, maxZ: 761 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ plane: 0, x: 324, z: 761, edge: 'S' }],
      props: [
        { modelId: 'bed_medieval', name: 'Bed', examine: 'Neatly made.', x: 322, z: 757 },
        { modelId: 'table', name: 'Table', examine: 'Small kitchen table.', x: 324, z: 758 },
        { modelId: 'chair', name: 'Chair', examine: 'Wooden stool.', x: 325, z: 758 },
        { modelId: 'barrel', name: 'Cider cask', examine: 'Local Draynor cider.', x: 322, z: 760 },
        { modelId: 'cupboard_wood', name: 'Cupboard', examine: 'Cups and plates.', x: 325, z: 757 },
      ],
    });

    // Draynor Market Stalls (Olivia's Seed Stall, Fortunato's Wine Stall, Diango's Toy Stall, Well, Pillory!)
    wb.addProp({ modelId: 'market_stall_bakery', category: 'market_stall', name: "Olivia's Seed Stall", examine: 'Seeds and market produce (Thieving).', x: 307, z: 786, actions: ['Steal-from', 'Examine'], resourceType: 'bakery' });
    wb.addProp({ modelId: 'market_stall_tea', category: 'market_stall', name: "Fortunato's Wine Stall", examine: 'Fine jugs of Draynor wine.', x: 310, z: 786, actions: ['Steal-from', 'Examine'], resourceType: 'tea' });
    wb.addProp({ modelId: 'market_stall_silk', category: 'market_stall', name: "Diango's Toy Stall", examine: 'Chronicles, holiday toys & curiosities!', x: 307, z: 793, actions: ['Steal-from', 'Examine'], resourceType: 'silk' });
    wb.addProp({ modelId: 'well', category: 'well', name: 'Draynor well', examine: 'Old stone village well.', x: 311, z: 792, actions: ['Fill-bucket', 'Examine'] });
    wb.addProp({ modelId: 'stocks_pillory', name: 'Draynor Pillory', examine: 'Don\'t get caught pickpocketing in the market!', x: 311, z: 795 });
    wb.addProp({ modelId: 'wooden_cart', name: 'Market cart', examine: 'Piled with Draynor wheat and cabbages.', x: 324, z: 786 });
    wb.addProp({ modelId: 'bench', name: 'Market bench', examine: 'Rest under the Draynor willows.', x: 312, z: 797 });
    wb.addProp({ modelId: 'signpost', name: 'Draynor Signpost', examine: 'North: Draynor Manor | East: Lumbridge | South: Wizards\' Tower.', x: 325, z: 792 });

    // Draynor Pig Pen (`317..324, 802..808` — X Marks the Spot clue!)
    wb.addFencePen(317, 802, 324, 808, {
      kind: 'wall_fence',
      gate: { x: 320, z: 802, edge: 'N', kind: 'gate_wood' },
      underlay: TileUnderlay.SOIL_FARM,
    });
    wb.addProp({ modelId: 'wood_trough', name: 'Pig trough', examine: 'Filled with kitchen slops.', x: 318, z: 807 });
    wb.addProp({ modelId: 'hay_bale', name: 'Pig straw', examine: 'Muddy straw pile.', x: 323, z: 807 });

    // Draynor Jail (`345..353, 793..798` — crisp compact 9x6 prison w/ `prison_cell_bars` & Prince Ali cell!)
    wb.buildCompositeStructure({
      name: 'Draynor Jail',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable',
      roofColor: '#4A5058',
      wallColor: '#7F7B72',
      floors: [{ plane: 0, shapes: [{ minX: 345, maxX: 353, minZ: 793, maxZ: 798 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ plane: 0, x: 345, z: 795, edge: 'W', kind: 'door_wood', name: 'Jail door' }],
      partitions: [
        // Iron-barred prison cellblock dividing Guardroom from Prince Ali's Cell (`350..353`)!
        { plane: 0, axis: 'V', fixed: 349, from: 793, to: 798, edge: 'E', wallKind: 'wall_iron_bars', gaps: [{ at: 795, kind: 'gate_iron' }] },
        { plane: 0, axis: 'H', fixed: 796, from: 350, to: 353, edge: 'N', wallKind: 'wall_stone', gaps: [{ at: 352, kind: 'open' }] },
      ],
      props: [
        { modelId: 'prison_cell_bars', name: 'Cell bars', examine: 'Heavy forged iron jail bars holding Prince Ali!', x: 350, z: 794, rotation: 1, solid: false },
        { modelId: 'prison_cell_bars', name: 'Cell bars', examine: 'Heavy forged iron jail bars.', x: 350, z: 797, rotation: 1, solid: false },
        { modelId: 'study_desk_scrolls', name: 'Jailer desk', examine: 'Prisoner manifests and empty beer mugs.', x: 346, z: 794 },
        { modelId: 'weapon_rack', name: 'Guard spears', examine: 'Draynor jailer halberds.', x: 346, z: 797 },
        { modelId: 'barrel', name: "Joe's beer cask", examine: 'Guard Joe is rather fond of beer...', x: 348, z: 797 },
        { modelId: 'bed_medieval', name: "Prince Ali's cot", examine: 'Hard straw prisoner cot.', x: 352, z: 794 },
        { modelId: 'crate', name: 'Cell bucket & crate', examine: 'Sparse prisoner rations.', x: 352, z: 797 },
        { modelId: 'torch_sconce', name: 'Jail torch', examine: 'Smoky dungeon sconce.', x: 345, z: 794, solid: false },
      ],
    });

    // Draynor Rooftop Agility Course props (`agilityObstacles` — all Plane 1 tiles rest on real 2F roofs!)
    for (const ag of DRAYNOR_AGILITY) {
      wb.addProp({
        modelId: ag.name.includes('Crate') ? 'crate' : ag.name.includes('Wall') || ag.name.includes('wall') ? 'stone_wall_low' : 'log_balance',
        category: 'agility',
        name: ag.name,
        examine: `Draynor Rooftop Agility (Lvl ${ag.reqLevel}, ${ag.xp} XP).`,
        plane: ag.startPlane,
        x: ag.startX,
        z: ag.startZ,
        solid: false,
        actions: [ag.action, 'Examine'],
        resourceType: ag.id,
      });
    }

    // Curved West Draynor Willow Coastline + Coastal Fishing Spots + Rowboat (`302..326, 798..830`)
    wb.addTreeGrove([
      { x: 306, z: 798, kind: 'willow' },
      { x: 309, z: 804, kind: 'willow' },
      { x: 311, z: 811, kind: 'willow' },
      { x: 314, z: 817, kind: 'willow' },
      { x: 318, z: 823, kind: 'willow' },
      { x: 322, z: 826, kind: 'willow' },
      { x: 315, z: 808, kind: 'willow' },
      { x: 319, z: 816, kind: 'willow' },
    ]);
    wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Draynor Willow Shrimps & Anchovies.', x: 306, z: 804, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'net' });
    wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Calm shore for Sardines & Herring.', x: 313, z: 816, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'net' });
    wb.addProp({ modelId: 'fishing_crates', name: 'Fishing crates', examine: 'Stacked shrimp baskets.', x: 312, z: 803 });
    wb.addProp({ modelId: 'rowboat', name: 'Moored skiff', examine: 'Bobbing gently by the Draynor willows.', x: 304, z: 806, solid: false });

    // ------------------------------------------------------------------------
    // 4. WIZARDS' TOWER — 3-TIER STEPPED OCTAGONAL FLAT-ROOFED STONE TOWER!
    //    `NW_DIAG`/`NE_DIAG` chamfer walls, 8 shore torches, outer octagonal garden wall,
    //    3-tier fountain, long crenellated stone causeway bridge, Basement ladder to Sedridor,
    //    P0 Reception/Library, P1 Traiborn, P2 Mizgog + Caged Lesser Demon!
    //    Matches `z10-wizards-tower.png` & `z10_draynor_manor_wizards.png`!
    // ------------------------------------------------------------------------
    // Ensure solid walkable island core & clear stale ref-map stone blobs inside the island garden
    // so there is ZERO double-ring overlap — only ONE crisp 2-tile outer cobblestone octagon!
    for (let z = 856; z <= 924; z++) {
      for (let x = 294; x <= 360; x++) {
        const d = Math.hypot((x - 327) / 30, (z - 889) / 31);
        const idx = z * WORLD_SIZE + x;
        if (d <= 0.96) {
          if (wb.collision[idx] & CollisionFlag.WATER) {
            wb.underlays[idx] = TileUnderlay.GRASS_FOREST;
            wb.overlays[idx] = TileOverlay.NONE;
            wb.overlayShapes[idx] = 0;
            wb.collision[idx] &= ~FULL_WALK_BLOCK;
          } else if (d <= 0.92) {
            wb.overlays[idx] = TileOverlay.NONE;
            wb.overlayShapes[idx] = 0;
          }
        }
      }
    }
    // Crisp 3-Tile Crenellated Stone Causeway Bridge (`x: 326..328, z: 830..864` — real OSRS proportion!)
    wb.paintBridge(327, 830, 327, 864, TileOverlay.COBBLESTONE, 3);
    for (let cz = 832; cz <= 862; cz++) {
      wb.addWall(0, 326, cz, 'W', 'wall_low_stone', 0);
      wb.addWall(0, 328, cz, 'E', 'wall_low_stone', 0);
    }
    wb.addProp({ modelId: 'lamp_post', name: 'Causeway torch', examine: 'Lights the stone bridge approach.', x: 325, z: 829 });
    wb.addProp({ modelId: 'lamp_post', name: 'Causeway torch', examine: 'Lights the stone bridge approach.', x: 329, z: 829 });
    wb.addProp({ modelId: 'lamp_post', name: 'Causeway torch', examine: 'Lights the island causeway.', x: 325, z: 865 });
    wb.addProp({ modelId: 'lamp_post', name: 'Causeway torch', examine: 'Lights the island causeway.', x: 329, z: 865 });

    // SINGLE Crisp 2-Tile Outer Octagonal Cobblestone Ring Promenade (`r: 19..20`) + Low Garden Wall (`r: 21, cut: 8`)
    // Matching the iconic slender pale-stone outer ring & 4 diagonal spokes in `z10_draynor_manor_wizards.png`!
    for (let z = 868; z <= 910; z++) {
      for (let x = 306; x <= 348; x++) {
        const dx = Math.abs(x - 327);
        const dz = Math.abs(z - 889);
        const inOuter = dx <= 20 && dz <= 20 && dx + dz <= 32;
        const inInner = dx <= 18 && dz <= 18 && dx + dz <= 29;
        if (inOuter && !inInner) {
          const idx = z * WORLD_SIZE + x;
          if (!(wb.collision[idx] & CollisionFlag.WATER)) {
            wb.overlays[idx] = TileOverlay.COBBLESTONE;
            wb.overlayShapes[idx] = 1;
          }
        }
      }
    }
    // Crisp 3-tile north approach & 2-tile radial spoke garden paths (`z10_draynor_manor_wizards.png`)!
    paintCrispPath(wb, [[327, 864], [327, 878]], TileOverlay.COBBLESTONE, 3);
    paintCrispPath(wb, [[313, 875], [321, 883]], TileOverlay.COBBLESTONE, 2); // NW spoke
    paintCrispPath(wb, [[341, 875], [333, 883]], TileOverlay.COBBLESTONE, 2); // NE spoke
    paintCrispPath(wb, [[313, 903], [321, 895]], TileOverlay.COBBLESTONE, 2); // SW spoke
    paintCrispPath(wb, [[341, 903], [333, 895]], TileOverlay.COBBLESTONE, 2); // SE spoke
    // Outer Octagonal Low Garden Wall Ring (`cx: 327, cz: 889, r: 21, cut: 8`, open North for 3-tile causeway!)
    emitOctagonWalls(wb, 0, 327, 889, 21, 8, 'wall_low_stone', 0, {
      openings: [
        { x: 326, z: 868, edge: 'N' },
        { x: 327, z: 868, edge: 'N' },
        { x: 328, z: 868, edge: 'N' },
      ],
    });

    // 8 Burning Perimeter Island Torches ringing Wizards' Tower (`z10-wizards-tower.png`!)
    for (const [tx, tz] of [
      [317, 869], [337, 869],
      [307, 880], [347, 880],
      [307, 898], [347, 898],
      [317, 909], [337, 909],
    ] as const) {
      wb.addProp({ modelId: 'lamp_post', name: 'Arcane shore torch', examine: 'Burns with an everlasting wizard flame.', x: tx, z: tz });
    }
    // 3-Tier Courtyard Fountain & Bench right outside the Tower entrance (`z10-wizards-tower.png`!)
    wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: "Wizards' Tower Fountain", examine: 'Three-tier stone basin fed by arcane springs.', x: 320, z: 874, actions: ['Fill-bucket', 'Examine'] });
    wb.addProp({ modelId: 'bench', name: 'Stone garden bench', examine: 'A quiet spot overlooking the sea.', x: 318, z: 873, rotation: 1 });

    // 3-Tier Stepped Octagonal Flat-Roofed Pale-Stone Wizards' Tower (`cx: 327, cz: 889`)
    const wizTowerId = wb.buildCompositeStructure({
      name: "Wizards' Tower",
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'battlement',
      roofColor: '#AEB4BC',
      wallColor: '#A6ACB5',
      floors: [
        {
          // Plane 0: Broad Octagonal Ground Hall (r = 10, cut = 4)
          plane: 0,
          shapes: [{ kind: 'octagon', cx: 327, cz: 889, radius: 10, cutCorner: 4 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [{ minX: 323, maxX: 331, minZ: 885, maxZ: 893, overlay: TileOverlay.BLUE_CARPET }],
          emitPerimeterWalls: false,
        },
        {
          // Plane 1: Stepped-In Mid Octagonal Tier (r = 8, cut = 3)
          plane: 1,
          shapes: [{ kind: 'octagon', cx: 327, cz: 889, radius: 8, cutCorner: 3 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 324, maxX: 330, minZ: 886, maxZ: 892, overlay: TileOverlay.BLUE_CARPET }],
          emitPerimeterWalls: false,
        },
        {
          // Plane 2: Stepped-In Upper Octagonal Observatory Tier (r = 6, cut = 2)
          plane: 2,
          shapes: [{ kind: 'octagon', cx: 327, cz: 889, radius: 6, cutCorner: 2 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [{ minX: 324, maxX: 330, minZ: 886, maxZ: 892, overlay: TileOverlay.BLUE_CARPET }],
          emitPerimeterWalls: false,
        },
      ],
      // Authentic FLAT CRENELATED BATTLEMENT ROOF (NOT a blue pointy spire — matching `z10-wizards-tower.png`!)
      roofParts: [
        { minX: 322, maxX: 332, minZ: 884, maxZ: 894, plane: 2, roofStyle: 'battlement', roofColor: '#AEB4BC' },
      ],
      props: [
        // --- P0 ARCANE RECEPTION, LIBRARY & BASEMENT LADDER FLUSH ON EAST STONE WALL (ZERO mid-carpet floating ladder!) ---
        {
          modelId: 'ladder', category: 'ladder', name: 'Basement ladder', examine: "Descends to Archmage Sedridor's subterranean research chamber.",
          plane: 0, x: 337, z: 889, rotation: 1, actions: ['Climb-down', 'Examine'],
          transition: {
            kind: 'ladder_down',
            fromPlane: 0,
            fromX: 337,
            fromZ: 889,
            downDest: { plane: 0, x: DRAYNOR_ANCHORS.wizardsBasementDest.x, z: DRAYNOR_ANCHORS.wizardsBasementDest.z },
          },
        },
        { modelId: 'bookcase', name: 'Arcane library', examine: 'Treatises on Rune Essence.', plane: 0, x: 320, z: 886 },
        { modelId: 'bookcase', name: 'Arcane library', examine: 'Elemental spellcraft tomes.', plane: 0, x: 320, z: 892 },
        { modelId: 'bookcase', name: 'Arcane library', examine: 'History of the Runecrafting altars.', plane: 0, x: 334, z: 886 },
        { modelId: 'bookcase', name: 'Arcane library', examine: 'Ancient Saradomin grimoires.', plane: 0, x: 334, z: 892 },
        { modelId: 'bookcase', name: 'Arcane archive', examine: 'Runecrafting talisman indexes.', plane: 0, x: 324, z: 881 },
        { modelId: 'bookcase', name: 'Arcane archive', examine: 'Elemental staff manuals.', plane: 0, x: 330, z: 881 },
        { modelId: 'study_desk_scrolls', name: 'Research desk', examine: 'Cluttered with rune notes and quills.', plane: 0, x: 323, z: 883 },
        { modelId: 'study_desk_scrolls', name: 'Research desk', examine: 'Star charts and talisman sketches.', plane: 0, x: 331, z: 883 },
        { modelId: 'study_desk_scrolls', name: 'Apprentice desk', examine: 'Practice Air Strike diagrams.', plane: 0, x: 321, z: 895 },
        { modelId: 'study_desk_scrolls', name: 'Apprentice desk', examine: 'Practice Water Strike diagrams.', plane: 0, x: 333, z: 895 },
        { modelId: 'pillar_stone', name: 'Tower pillar', examine: 'Supports the upper octagons.', plane: 0, x: 323, z: 886 },
        { modelId: 'pillar_stone', name: 'Tower pillar', examine: 'Supports the upper octagons.', plane: 0, x: 331, z: 886 },
        { modelId: 'pillar_stone', name: 'Tower pillar', examine: 'Supports the upper octagons.', plane: 0, x: 323, z: 893 },
        { modelId: 'pillar_stone', name: 'Tower pillar', examine: 'Supports the upper octagons.', plane: 0, x: 331, z: 893 },
        { modelId: 'table', name: 'Central rune table', examine: 'Etched with cosmic circles.', plane: 0, x: 327, z: 895 },
        { modelId: 'table', name: 'West reading table', examine: 'Stacked with arcane parchment.', plane: 0, x: 321, z: 890 },
        { modelId: 'table', name: 'East reading table', examine: 'Stacked with talisman diagrams.', plane: 0, x: 333, z: 890 },
        { modelId: 'bench', name: 'Library bench', examine: 'Carved oak wizard bench.', plane: 0, x: 325, z: 883 },
        { modelId: 'bench', name: 'Library bench', examine: 'Carved oak wizard bench.', plane: 0, x: 329, z: 883 },
        { modelId: 'cauldron_witch', name: 'Arcane focus basin', examine: 'Glows softly with blue sparks.', plane: 0, x: 327, z: 885 },
        { modelId: 'candelabra_stand', name: 'Arcane candelabrum', examine: 'Ornate brass tapers lighting the wizard library.', plane: 0, x: 324, z: 887 },
        { modelId: 'candelabra_stand', name: 'Arcane candelabrum', examine: 'Ornate brass tapers lighting the wizard library.', plane: 0, x: 330, z: 887 },
        { modelId: 'candelabra_stand', name: 'Arcane candelabrum', examine: 'Ornate brass tapers lighting the south hall.', plane: 0, x: 323, z: 891 },
        { modelId: 'candelabra_stand', name: 'Arcane candelabrum', examine: 'Ornate brass tapers lighting the south hall.', plane: 0, x: 331, z: 891 },
        { modelId: 'standing_brazier', name: 'Entry arcane brazier', examine: 'Warm iron bowl greeting visiting mages.', plane: 0, x: 325, z: 881 },
        { modelId: 'standing_brazier', name: 'Entry arcane brazier', examine: 'Warm iron bowl greeting visiting mages.', plane: 0, x: 329, z: 881 },
        { modelId: 'statue_knight', name: 'Saradomin wizard statue', examine: 'Honors the founders of the Tower.', plane: 0, x: 325, z: 892 },
        { modelId: 'statue_knight', name: 'Arcane guardian statue', examine: 'Wards the ground hall.', plane: 0, x: 329, z: 892 },
        { modelId: 'chair', name: 'Study chair', examine: 'Oak wizard chair.', plane: 0, x: 327, z: 894 },
        { modelId: 'chair', name: 'Reading chair', examine: 'Cushioned blue chair.', plane: 0, x: 321, z: 887 },
        { modelId: 'chair', name: 'Reading chair', examine: 'Cushioned blue chair.', plane: 0, x: 333, z: 887 },
        { modelId: 'cupboard_wood', name: 'Reagent cupboard', examine: 'Bottled eye of newt and runes.', plane: 0, x: 319, z: 889 },
        { modelId: 'cupboard_wood', name: 'Robes cupboard', examine: 'Blue wizard hats.', plane: 0, x: 335, z: 892 },
        { modelId: 'potted_plant', name: 'Tower fern', examine: 'Glowing softly.', plane: 0, x: 325, z: 880 },
        { modelId: 'potted_plant', name: 'Tower fern', examine: 'Glowing softly.', plane: 0, x: 329, z: 880 },
        { modelId: 'potted_plant', name: 'Tower fern', examine: 'Lush foliage.', plane: 0, x: 325, z: 897 },
        { modelId: 'potted_plant', name: 'Tower fern', examine: 'Lush foliage.', plane: 0, x: 329, z: 897 },
        { modelId: 'barrel', name: 'Rune water cask', examine: 'Pure tower spring water.', plane: 0, x: 318, z: 891 },
        { modelId: 'crate', name: 'Scroll crate', examine: 'Freshly delivered parchment.', plane: 0, x: 336, z: 891 },
        { modelId: 'rug_woven_oval', name: 'Arcane rug', examine: 'Embroidered with four elemental runes.', plane: 0, x: 327, z: 889, solid: false },
        { modelId: 'rug_woven_oval', name: 'Entry carpet', examine: 'Blue starlight runner.', plane: 0, x: 327, z: 884, solid: false },
        { modelId: 'rug_woven_oval', name: 'South carpet', examine: 'Blue starlight runner.', plane: 0, x: 327, z: 893, solid: false },
        { modelId: 'torch_sconce', name: 'Tower sconce', examine: 'Warm flickering torch.', plane: 0, x: 322, z: 879, solid: false },
        { modelId: 'torch_sconce', name: 'Tower sconce', examine: 'Warm flickering torch.', plane: 0, x: 332, z: 879, solid: false },
        { modelId: 'torch_sconce', name: 'Tower sconce', examine: 'Warm flickering torch.', plane: 0, x: 322, z: 899, solid: false },
        { modelId: 'torch_sconce', name: 'Tower sconce', examine: 'Warm flickering torch.', plane: 0, x: 332, z: 899, solid: false },
        { modelId: 'torch_sconce', name: 'Tower sconce', examine: 'Warm flickering torch.', plane: 0, x: 317, z: 888, solid: false },
        { modelId: 'torch_sconce', name: 'Tower sconce', examine: 'Warm flickering torch.', plane: 0, x: 337, z: 888, solid: false },

        // --- CENTRAL SPIRAL STAIRCASE CONNECTING P0 <-> P1 <-> P2 ---
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Tower staircase', examine: "Climbs to Wizard Traiborn's floor.",
          plane: 0, x: 324, z: 889, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 324, fromZ: 889, upDest: { plane: 1, x: 325, z: 889 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Tower staircase', examine: "Climbs to Wizard Mizgog's floor or descends.",
          plane: 1, x: 324, z: 889, actions: ['Climb', 'Climb-up', 'Climb-down', 'Examine'],
          transition: {
            kind: 'stairs_both',
            fromPlane: 1,
            fromX: 324,
            fromZ: 889,
            upDest: { plane: 2, x: 325, z: 889 },
            downDest: { plane: 0, x: 325, z: 889 },
          },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Tower staircase', examine: "Descends to Wizard Traiborn's floor.",
          plane: 2, x: 324, z: 889, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 2, fromX: 324, fromZ: 889, downDest: { plane: 1, x: 325, z: 889 } },
        },

        // --- P1 WIZARD TRAIBORN'S STUDY ---
        { modelId: 'bookcase', name: "Traiborn's shelves", examine: 'Notes on the mysterious Thingummywut.', plane: 1, x: 323, z: 883 },
        { modelId: 'bookcase', name: 'Demonology scrolls', examine: 'Notes on Silverlight keys.', plane: 1, x: 331, z: 883 },
        { modelId: 'bookcase', name: 'Spell archive', examine: 'Dusty arcane compendiums.', plane: 1, x: 327, z: 882 },
        { modelId: 'bookcase', name: 'Dormitory shelves', examine: 'Apprentice spellbooks.', plane: 1, x: 320, z: 889 },
        { modelId: 'study_desk_scrolls', name: "Traiborn's desk", examine: 'Stacks of bone-counting ledgers.', plane: 1, x: 331, z: 887 },
        { modelId: 'study_desk_scrolls', name: 'Apprentice desk', examine: 'Rune charts and candles.', plane: 1, x: 323, z: 886 },
        { modelId: 'cauldron_witch', name: 'Simmering alembic', examine: 'Bubbles with indigo vapour.', plane: 1, x: 331, z: 892 },
        { modelId: 'witch_shelf_ingredients', name: 'Potion shelf', examine: 'Glowing blue and violet phials.', plane: 1, x: 333, z: 889 },
        { modelId: 'bed_medieval', name: 'Wizard quarters', examine: 'Star-embroidered quilt.', plane: 1, x: 322, z: 893 },
        { modelId: 'bed_medieval', name: 'Apprentice bed', examine: 'Neat blue blanket.', plane: 1, x: 330, z: 894 },
        { modelId: 'wardrobe', name: 'Robe closet', examine: 'Blue wizard hats and robes.', plane: 1, x: 327, z: 896 },
        { modelId: 'table', name: 'Tea table', examine: 'Wizard mind bombs and mugs.', plane: 1, x: 326, z: 892 },
        { modelId: 'chair', name: 'Study chair', examine: 'Carved wooden chair.', plane: 1, x: 326, z: 891 },
        { modelId: 'chair', name: 'Desk chair', examine: 'Carved wooden chair.', plane: 1, x: 331, z: 888 },
        { modelId: 'cupboard_wood', name: 'Tower cupboard', examine: 'Spare staves and runes.', plane: 1, x: 321, z: 886 },
        { modelId: 'potted_plant', name: 'Study plant', examine: 'Thrives in tower light.', plane: 1, x: 325, z: 883 },
        { modelId: 'potted_plant', name: 'Study plant', examine: 'Thrives in tower light.', plane: 1, x: 329, z: 883 },
        { modelId: 'crate', name: 'Bone crate', examine: '25 bones needed for the Thingummywut!', plane: 1, x: 333, z: 891 },
        { modelId: 'rug_woven_oval', name: 'Star rug', examine: 'Woven with silver stars.', plane: 1, x: 327, z: 889, solid: false },
        { modelId: 'rug_woven_oval', name: 'Study rug', examine: 'Deep sapphire wool.', plane: 1, x: 327, z: 885, solid: false },
        { modelId: 'torch_sconce', name: 'Study torch', examine: 'Warm glowing bracket.', plane: 1, x: 324, z: 881, solid: false },
        { modelId: 'torch_sconce', name: 'Study torch', examine: 'Warm glowing bracket.', plane: 1, x: 330, z: 881, solid: false },
        { modelId: 'torch_sconce', name: 'Study torch', examine: 'Warm glowing bracket.', plane: 1, x: 324, z: 897, solid: false },
        { modelId: 'torch_sconce', name: 'Study torch', examine: 'Warm glowing bracket.', plane: 1, x: 330, z: 897, solid: false },
        { modelId: 'candelabra_stand', name: 'Study candelabrum', examine: 'Tall golden brass tapers.', plane: 1, x: 322, z: 889 },
        { modelId: 'candelabra_stand', name: 'Study candelabrum', examine: 'Tall golden brass tapers.', plane: 1, x: 332, z: 886 },
        { modelId: 'bench', name: 'Library bench', examine: 'Oak bench for spell study.', plane: 1, x: 328, z: 895 },
        { modelId: 'barrel', name: 'Ink cask', examine: 'Deep indigo scroll ink.', plane: 1, x: 321, z: 891 },
        { modelId: 'crate', name: 'Tome crate', examine: 'Freshly bound spellbooks.', plane: 1, x: 332, z: 894 },
        { modelId: 'table', name: 'Rune table', examine: 'Scattered air and water runes.', plane: 1, x: 324, z: 895 },
        { modelId: 'rug_woven_oval', name: 'Dormitory rug', examine: 'Embroidered blue rug.', plane: 1, x: 324, z: 892, solid: false },
        { modelId: 'rug_woven_oval', name: 'Alchemy rug', examine: 'Woven sapphire wool.', plane: 1, x: 330, z: 890, solid: false },

        // --- P2 WIZARD MIZGOG'S OBSERVATORY + CAGED LESSER DEMON! ---
        { modelId: 'bookcase', name: "Mizgog's library", examine: 'Bead alchemy and imp studies.', plane: 2, x: 323, z: 885 },
        { modelId: 'bookcase', name: 'Planar grimoires', examine: 'Demon containment wards.', plane: 2, x: 329, z: 884 },
        { modelId: 'study_desk_scrolls', name: "Mizgog's desk", examine: 'Notes on Red, Yellow, Black, and White beads.', plane: 2, x: 323, z: 887 },
        { modelId: 'witch_shelf_ingredients', name: 'Bead rack', examine: 'Waiting for Mizgog\'s four magical beads.', plane: 2, x: 322, z: 890 },
        { modelId: 'table', name: 'Observatory table', examine: 'Brass astrolabe and rune charts.', plane: 2, x: 325, z: 893 },
        { modelId: 'chair', name: 'Observatory chair', examine: 'Star-gazing chair.', plane: 2, x: 324, z: 893 },
        { modelId: 'cupboard_wood', name: 'Amulet cupboard', examine: 'Holds an Amulet of Accuracy.', plane: 2, x: 323, z: 892 },
        { modelId: 'cauldron_witch', name: 'Bead cauldron', examine: 'Hums softly.', plane: 2, x: 327, z: 894 },
        { modelId: 'potted_plant', name: 'Tower fern', examine: 'Sunlit top-floor greenery.', plane: 2, x: 327, z: 884 },
        { modelId: 'rug_woven_oval', name: 'Observatory rug', examine: 'Embroidered with constellations.', plane: 2, x: 326, z: 889, solid: false },
        { modelId: 'torch_sconce', name: 'Observatory torch', examine: 'Flickers beside the demon cage.', plane: 2, x: 327, z: 895, solid: false },
        { modelId: 'torch_sconce', name: 'Observatory torch', examine: 'Warm starlight torch.', plane: 2, x: 323, z: 883, solid: false },
        { modelId: 'torch_sconce', name: 'Observatory torch', examine: 'Warm starlight torch.', plane: 2, x: 333, z: 888, solid: false },
        { modelId: 'torch_sconce', name: 'Observatory torch', examine: 'Warm starlight torch.', plane: 2, x: 321, z: 888, solid: false },
        { modelId: 'candelabra_stand', name: 'Observatory candelabrum', examine: 'Tall brass candles lighting Mizgog\'s study.', plane: 2, x: 326, z: 885 },
        { modelId: 'candelabra_stand', name: 'Observatory candelabrum', examine: 'Tall brass candles.', plane: 2, x: 325, z: 891 },
        { modelId: 'bench', name: 'Observatory bench', examine: 'Sturdy oak study bench.', plane: 2, x: 323, z: 894 },
        { modelId: 'crate', name: 'Bead crate', examine: 'Labeled for imp-hunting studies.', plane: 2, x: 322, z: 887 },
        { modelId: 'rug_woven_oval', name: 'Sanctum rug', examine: 'Deep indigo constellation rug.', plane: 2, x: 326, z: 892, solid: false },
        // Sculpted forged-iron `prison_cell_bars` framing the P2 Caged Lesser Demon (`f05-wizards-tower-p2.png`!)
        { modelId: 'prison_cell_bars', name: 'Demon cage bars', examine: 'Warded forged-iron bars containing the Lesser Demon.', plane: 2, x: 328, z: 888, rotation: 1, solid: false },
        { modelId: 'prison_cell_bars', name: 'Demon cage bars', examine: 'Warded forged-iron bars containing the Lesser Demon.', plane: 2, x: 328, z: 889, rotation: 1, solid: false },
        { modelId: 'prison_cell_bars', name: 'Demon cage bars', examine: 'Warded forged-iron bars containing the Lesser Demon.', plane: 2, x: 328, z: 890, rotation: 1, solid: false },
        { modelId: 'prison_cell_bars', name: 'Demon cage bars', examine: 'Warded forged-iron bars containing the Lesser Demon.', plane: 2, x: 329, z: 887, rotation: 0, solid: false },
        { modelId: 'prison_cell_bars', name: 'Demon cage bars', examine: 'Warded forged-iron bars containing the Lesser Demon.', plane: 2, x: 330, z: 887, rotation: 0, solid: false },
      ],
    });
    // Emit mathematically seamless 45-degree NW_DIAG/NE_DIAG octagonal walls on ALL 3 stepped tiers!
    emitOctagonWalls(wb, 0, 327, 889, 10, 4, 'wall_stone', wizTowerId, {
      door: { x: 327, z: 879, edge: 'N', kind: 'door_wood' },
      windows: [
        { x: 323, z: 879, edge: 'N' }, { x: 331, z: 879, edge: 'N' },
        { x: 323, z: 899, edge: 'S' }, { x: 331, z: 899, edge: 'S' },
        { x: 317, z: 887, edge: 'W' }, { x: 317, z: 891, edge: 'W' },
        { x: 337, z: 887, edge: 'E' }, { x: 337, z: 891, edge: 'E' },
      ],
    });
    emitOctagonWalls(wb, 1, 327, 889, 8, 3, 'wall_stone', wizTowerId, {
      windows: [
        { x: 325, z: 881, edge: 'N' }, { x: 329, z: 881, edge: 'N' },
        { x: 325, z: 897, edge: 'S' }, { x: 329, z: 897, edge: 'S' },
        { x: 319, z: 889, edge: 'W' }, { x: 335, z: 889, edge: 'E' },
      ],
    });
    emitOctagonWalls(wb, 2, 327, 889, 6, 2, 'wall_stone', wizTowerId, {
      windows: [
        { x: 327, z: 883, edge: 'N' }, { x: 327, z: 895, edge: 'S' },
        { x: 321, z: 889, edge: 'W' }, { x: 333, z: 889, edge: 'E' },
      ],
    });

    // Plane 2 Iron-Barred Lesser Demon Cage (`328..331, 887..891` — blocks movement, allows Magic/Ranged safespotting!)
    for (let x = 328; x <= 331; x++) {
      wb.addWall(2, x, 887, 'N', 'wall_iron_bars', wizTowerId, { blocksProjectiles: false });
      wb.addWall(2, x, 891, 'S', 'wall_iron_bars', wizTowerId, { blocksProjectiles: false });
    }
    for (let z = 887; z <= 891; z++) {
      wb.addWall(2, 328, z, 'W', 'wall_iron_bars', wizTowerId, { blocksProjectiles: false });
      wb.addWall(2, 331, z, 'E', 'wall_iron_bars', wizTowerId, { blocksProjectiles: false });
    }

    // ------------------------------------------------------------------------
    // 5. DENSE CLUSTERED HAND-PLACED DRAYNOR WOODLANDS & WIZARDS' ISLAND TREES
    // ------------------------------------------------------------------------
    const draynorTrees: readonly TreeSpec[] = [
      // South Draynor Clustered Forest (between Draynor Village, Jail & Lumbridge Swamp)
      { x: 334, z: 808, kind: 'oak' }, { x: 337, z: 811, kind: 'regular' }, { x: 342, z: 813, kind: 'oak' },
      { x: 346, z: 809, kind: 'regular' }, { x: 350, z: 812, kind: 'oak' }, { x: 355, z: 810, kind: 'regular' },
      { x: 358, z: 816, kind: 'regular' }, { x: 363, z: 807, kind: 'oak' }, { x: 367, z: 812, kind: 'regular' },
      { x: 340, z: 821, kind: 'regular' }, { x: 344, z: 824, kind: 'oak' }, { x: 349, z: 822, kind: 'regular' },
      { x: 354, z: 826, kind: 'oak' }, { x: 360, z: 824, kind: 'regular' }, { x: 366, z: 822, kind: 'oak' },
      { x: 335, z: 820, kind: 'oak' }, { x: 338, z: 828, kind: 'regular' }, { x: 345, z: 832, kind: 'oak' },
      { x: 356, z: 833, kind: 'regular' }, { x: 364, z: 834, kind: 'oak' }, { x: 370, z: 838, kind: 'oak' },
      { x: 366, z: 846, kind: 'regular' }, { x: 372, z: 828, kind: 'regular' }, { x: 371, z: 816, kind: 'oak' },
      // East & North Draynor Woodland Groves (around Wheat Field, Pond & Approach to Manor!)
      { x: 356, z: 750, kind: 'oak' }, { x: 360, z: 752, kind: 'regular' }, { x: 357, z: 758, kind: 'oak' },
      { x: 359, z: 765, kind: 'regular' }, { x: 356, z: 774, kind: 'oak' }, { x: 360, z: 780, kind: 'oak' },
      { x: 366, z: 784, kind: 'regular' }, { x: 371, z: 786, kind: 'oak' }, { x: 365, z: 752, kind: 'regular' },
      { x: 358, z: 734, kind: 'oak' }, { x: 362, z: 738, kind: 'regular' }, { x: 353, z: 729, kind: 'oak' },
      { x: 346, z: 726, kind: 'regular' }, { x: 342, z: 732, kind: 'oak' }, { x: 338, z: 738, kind: 'regular' },
      { x: 310, z: 734, kind: 'oak' }, { x: 305, z: 737, kind: 'regular' }, { x: 314, z: 740, kind: 'oak' },
      { x: 298, z: 744, kind: 'regular' }, { x: 294, z: 749, kind: 'oak' }, { x: 294, z: 756, kind: 'oak' },
      { x: 302, z: 752, kind: 'regular' }, { x: 306, z: 758, kind: 'oak' }, { x: 298, z: 762, kind: 'regular' },
      { x: 296, z: 720, kind: 'oak' }, { x: 301, z: 724, kind: 'regular' }, { x: 307, z: 718, kind: 'oak' },
      { x: 312, z: 716, kind: 'regular' }, { x: 317, z: 722, kind: 'oak' }, { x: 320, z: 728, kind: 'regular' },
      { x: 338, z: 716, kind: 'regular' }, { x: 343, z: 719, kind: 'oak' }, { x: 350, z: 716, kind: 'oak' },
      { x: 356, z: 719, kind: 'regular' }, { x: 362, z: 714, kind: 'oak' }, { x: 368, z: 720, kind: 'regular' },
      { x: 368, z: 726, kind: 'oak' }, { x: 364, z: 731, kind: 'regular' }, { x: 368, z: 742, kind: 'regular' },
      { x: 292, z: 706, kind: 'oak' }, { x: 292, z: 686, kind: 'regular' },
      { x: 362, z: 686, kind: 'oak' }, { x: 364, z: 670, kind: 'regular' },
      { x: 364, z: 698, kind: 'oak' }, { x: 361, z: 706, kind: 'regular' },
      { x: 332, z: 782, kind: 'regular' }, { x: 336, z: 784, kind: 'oak' }, { x: 342, z: 781, kind: 'regular' },
      { x: 350, z: 783, kind: 'oak' }, { x: 354, z: 781, kind: 'regular' },
      // Wizards' Tower Island Lush Perimeter Groves (outside the `r = 19` low garden wall!)
      { x: 300, z: 882, kind: 'oak' }, { x: 302, z: 888, kind: 'regular' }, { x: 301, z: 896, kind: 'oak' },
      { x: 305, z: 904, kind: 'regular' }, { x: 312, z: 911, kind: 'oak' }, { x: 320, z: 914, kind: 'regular' },
      { x: 327, z: 916, kind: 'oak' }, { x: 334, z: 914, kind: 'regular' }, { x: 342, z: 911, kind: 'oak' },
      { x: 349, z: 904, kind: 'regular' }, { x: 353, z: 896, kind: 'oak' }, { x: 354, z: 888, kind: 'regular' },
      { x: 352, z: 880, kind: 'oak' }, { x: 348, z: 873, kind: 'regular' }, { x: 342, z: 868, kind: 'oak' },
      { x: 312, z: 868, kind: 'regular' }, { x: 306, z: 873, kind: 'oak' },
    ];
    wb.addTreeGrove(draynorTrees);
    wb.addProp({ modelId: 'bee_swarm_flowers', name: 'Draynor wildflowers', examine: 'Bees gather pollen near the wheat field.', x: 330, z: 774, solid: false });

    // ------------------------------------------------------------------------
    // 6. RICH HDOS 3D COUNTRYSIDE, VILLAGE LANES, WILLOW SHORE & ISLAND GARDENS
    //    Collision-safe deterministic dressing: ZERO blocked NPCs, roads, doors, or water!
    // ------------------------------------------------------------------------
    const drayNpcBlocked = new Set<number>();
    for (const n of DRAYNOR_NPC_SPAWNS) {
      if (n.plane !== 0) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        drayNpcBlocked.add((n.z + dz) * WORLD_SIZE + (n.x + dx));
      }
    }
    const drayWallNear = new Set<number>();
    for (const w of wb.walls) {
      if (w.plane !== 0) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        drayWallNear.add((w.z + dz) * WORLD_SIZE + (w.x + dx));
      }
    }
    const canPlaceDray = (x: number, z: number, solid: boolean, allowNearRoad = false, footprint2x2 = false): boolean => {
      const checkTiles: [number, number][] = [];
      if (footprint2x2) {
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
            if (drayNpcBlocked.has(idx) || drayWallNear.has(idx)) return false;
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

    // Handcrafted Draynor Village streetlamps, hedges, fences, market crates, willow shore & Wizards' gardens
    const drayScenery: readonly { x: number; z: number; modelId: string; name: string; examine: string; solid?: boolean; nearRoad?: boolean }[] = [
      // Village Streetlamps & Crossroads Life
      { x: 306, z: 783, modelId: 'lamp_post', name: 'Market lantern', examine: 'Wrought-iron Draynor lamp.', nearRoad: true },
      { x: 312, z: 784, modelId: 'lamp_post', name: 'Market lantern', examine: 'Wrought-iron Draynor lamp.', nearRoad: true },
      { x: 322, z: 787, modelId: 'lamp_post', name: 'Crossroads lamp', examine: 'Lights the lane to Draynor Manor.', nearRoad: true },
      { x: 322, z: 774, modelId: 'lamp_post', name: 'Village lamp', examine: 'Lights Ned and Morgan lane.', nearRoad: true },
      { x: 322, z: 750, modelId: 'lamp_post', name: 'North road lamp', examine: 'Guides travelers to Draynor Manor.', nearRoad: true },
      { x: 336, z: 793, modelId: 'lamp_post', name: 'Jail road lamp', examine: 'Lights the road past Draynor Jail.', nearRoad: true },
      { x: 356, z: 793, modelId: 'lamp_post', name: 'East road lamp', examine: 'Lights the highway to Lumbridge.', nearRoad: true },
      { x: 370, z: 793, modelId: 'lamp_post', name: 'Border lamp', examine: 'Marks the border to Lumbridge.', nearRoad: true },
      { x: 325, z: 814, modelId: 'lamp_post', name: 'Causeway road lamp', examine: 'Guides wizards south to the sea.', nearRoad: true },
      { x: 294, z: 778, modelId: 'lamp_post', name: 'West road lamp', examine: 'Lights the road to Port Sarim.', nearRoad: true },
      // Village Hedges, Flowerbeds, Market Crates & Fences
      { x: 312, z: 782, modelId: 'hedge', name: 'Trimmed hedge', examine: 'Frames Wise Old Man cottage.' },
      { x: 320, z: 782, modelId: 'hedge', name: 'Trimmed hedge', examine: 'Frames Wise Old Man cottage.' },
      { x: 312, z: 791, modelId: 'flowerbed_ring', name: 'Bank flowerbed', examine: 'Bright marigolds outside Draynor Bank.' },
      { x: 307, z: 795, modelId: 'barrel', name: 'Wine barrel', examine: "Fortunato's spare Draynor wine casks." },
      { x: 306, z: 793, modelId: 'crate', name: 'Market crate', examine: "Diango's curiosities." },
      { x: 313, z: 763, modelId: 'hay_bale', name: 'Village hay', examine: 'Baled wheat from Draynor field.' },
      { x: 329, z: 766, modelId: 'wooden_cart', name: 'Wheat wagon', examine: 'Loaded with golden Draynor wheat.', nearRoad: true },
      { x: 330, z: 750, modelId: 'hay_bale', name: 'Hay stack', examine: 'Freshly harvested grain.' },
      { x: 330, z: 752, modelId: 'barrel', name: 'Farm barrel', examine: 'Rainwater barrel.' },
      // Willow Coastline Dock Bollards, Crates, Benches & Boulders
      { x: 308, z: 801, modelId: 'dock_bollard', name: 'Shore mooring post', examine: 'Weathered oak bollard.' },
      { x: 313, z: 814, modelId: 'dock_bollard', name: 'Shore mooring post', examine: 'Weathered oak bollard.' },
      { x: 317, z: 818, modelId: 'bench', name: 'Willow shore bench', examine: 'Quiet spot under swaying Draynor willows.' },
      { x: 315, z: 805, modelId: 'barrel', name: 'Bait barrel', examine: 'Smells of shrimp and sardines.' },
      { x: 321, z: 821, modelId: 'fishing_crates', name: 'Angler crates', examine: 'Nets and willow baskets.' },
      { x: 363, z: 764, modelId: 'bench', name: 'Pondside bench', examine: 'Watch ducks paddle across Draynor Pond.' },
      { x: 364, z: 771, modelId: 'rock_boulder', name: 'Pond boulder', examine: 'Mossy lakeside granite.' },
      // Draynor Manor Haunted Estate Tombs, Ruins, Gibbet & Boulders
      { x: 311, z: 688, modelId: 'tombstone', name: 'Weathered gravestone', examine: 'Inscribed with an ancient Draynor name.' },
      { x: 313, z: 691, modelId: 'bone_pile', name: 'Haunted bones', examine: 'Bleached bones beneath dead trees.' },
      { x: 339, z: 686, modelId: 'stone_ruin_arch', name: 'Manor garden ruin', examine: 'Crumbling gothic stone archway.' },
      { x: 342, z: 689, modelId: 'tombstone', name: 'Weathered gravestone', examine: 'Overgrown with ivy.' },
      { x: 306, z: 674, modelId: 'cliff_rock_outcrop', name: 'Mossy stone', examine: 'Dark haunted estate outcrop.' },
      { x: 348, z: 676, modelId: 'dungeon_rubble', name: 'Manor rubble', examine: 'Fallen gothic masonry.' },
      { x: 342, z: 799, modelId: 'dungeon_iron_cage', name: 'Jail gibbet', examine: 'Forged-iron hanging cage outside Draynor Jail.' },
      { x: 325, z: 877, modelId: 'standing_brazier', name: 'Tower gate brazier', examine: 'Blazing wrought-iron brazier outside Wizards Tower.' },
      { x: 329, z: 877, modelId: 'standing_brazier', name: 'Tower gate brazier', examine: 'Blazing wrought-iron brazier outside Wizards Tower.' },
      // Wizards' Tower Formal Courtyard Gardens (`r = 11..16` quadrants!)
      { x: 320, z: 878, modelId: 'flowerbed_ring', name: 'Arcane flowerbed', examine: 'Blue starlight blossoms.' },
      { x: 334, z: 878, modelId: 'flowerbed_ring', name: 'Arcane flowerbed', examine: 'Blue starlight blossoms.' },
      { x: 320, z: 900, modelId: 'flowerbed_ring', name: 'Arcane flowerbed', examine: 'Blue starlight blossoms.' },
      { x: 334, z: 900, modelId: 'flowerbed_ring', name: 'Arcane flowerbed', examine: 'Blue starlight blossoms.' },
      { x: 314, z: 887, modelId: 'hedge', name: 'Garden hedge', examine: 'Neatly clipped tower shrubbery.' },
      { x: 314, z: 891, modelId: 'hedge', name: 'Garden hedge', examine: 'Neatly clipped tower shrubbery.' },
      { x: 340, z: 887, modelId: 'hedge', name: 'Garden hedge', examine: 'Neatly clipped tower shrubbery.' },
      { x: 340, z: 891, modelId: 'hedge', name: 'Garden hedge', examine: 'Neatly clipped tower shrubbery.' },
      { x: 327, z: 904, modelId: 'bench', name: 'South garden bench', examine: 'Overlooks the southern sea.' },
      { x: 336, z: 874, modelId: 'bench', name: 'East garden bench', examine: 'Quiet study bench.' },
    ];
    for (const s of drayScenery) {
      if (canPlaceDray(s.x, s.z, s.solid !== false, Boolean(s.nearRoad))) {
        wb.addProp({ modelId: s.modelId, name: s.name, examine: s.examine, x: s.x, z: s.z, solid: s.solid ?? true });
      }
    }

    // Continuous Connected Roadside Fences & Drystone Walls framing Draynor Roads (step=1 contiguous runs >=3 tiles!)
    const addDrayConnectedLine = (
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
        if (drayNpcBlocked.has(idx) || drayWallNear.has(idx)) return false;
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
    addDrayConnectedLine(334, 791, 340, 791, 'fence_wood', 'Roadside rail', 'Connected wooden fence lining Draynor Road.');
    addDrayConnectedLine(356, 791, 366, 791, 'fence_wood', 'Roadside rail', 'Connected wooden fence lining Draynor Road.');
    addDrayConnectedLine(334, 799, 339, 799, 'stone_wall_low', 'Drystone wall', 'Connected Misthalin roadside wall.');
    addDrayConnectedLine(358, 799, 365, 799, 'stone_wall_low', 'Drystone wall', 'Connected Misthalin roadside wall.');
    addDrayConnectedLine(321, 724, 321, 736, 'stone_wall_low', 'Manor road wall', 'Weathered stone boundary wall.');

    // Layered Dense Draynor Woodland Forest + Wave 7 HDOS Understory (strictly 2x2 overlap-free!)
    const drayForestZones: readonly [number, number, number, number, ('oak' | 'regular' | 'willow' | 'dead')[]][] = [
      [291, 706, 318, 744, ['oak', 'regular', 'regular']],       // NW Manor Approach Woods
      [335, 706, 373, 744, ['oak', 'regular', 'oak']],           // NE Manor -> Lumbridge Woods
      [355, 746, 373, 790, ['oak', 'regular']],                  // East Wheat & Pond Woods
      [332, 804, 373, 854, ['oak', 'regular', 'oak']],           // South Draynor -> Swamp Forest
      [291, 746, 304, 772, ['oak', 'regular']],                  // West Draynor -> Port Sarim Woods
      [296, 864, 358, 922, ['oak', 'regular', 'willow']],        // Wizards' Island Perimeter Forest
    ];
    for (const [x1, z1, x2, z2, kinds] of drayForestZones) {
      for (let z = z1; z <= z2; z += 4) {
        for (let x = x1; x <= x2; x += 4) {
          const h = (((x * 374761393) ^ (z * 668265263)) >>> 0);
          const tx = x + (h % 3);
          const tz = z + ((h >>> 3) % 3);
          // Keep Wizards' Tower manicured inner stone garden (`r <= 20.5`) open formal courtyard!
          if (Math.hypot(tx - 327, tz - 889) <= 20.5) continue;
          const roll = (h >>> 6) % 100;
          if (roll < 42) {
            if (canPlaceDray(tx, tz, true, false, true)) {
              if (((h >>> 16) % 5) === 0) {
                wb.addProp({ modelId: 'tree_evergreen', category: 'tree', name: 'Evergreen', examine: 'Tall Draynor woodland spruce.', x: tx, z: tz, width: 2, depth: 2, solid: true, blocksProjectiles: true, actions: ['Chop down', 'Examine'], resourceType: 'regular' });
              } else {
                wb.addTreeGrove([{ x: tx, z: tz, kind: kinds[(h >>> 12) % kinds.length] }]);
              }
            }
          } else if (roll < 58) {
            if (canPlaceDray(tx, tz, false, false)) {
              wb.addProp({ modelId: (h & 1) ? 'fern_clump' : 'bush', name: (h & 1) ? 'Forest ferns' : 'Forest shrub', examine: 'Lush arching Draynor undergrowth.', x: tx, z: tz, solid: false });
            }
          } else if (roll < 68) {
            if (canPlaceDray(tx, tz, true, false)) {
              const pick = (h >>> 10) % 3;
              const mid = pick === 0 ? 'fallen_log' : pick === 1 ? 'cliff_rock_outcrop' : 'tree_stump';
              wb.addProp({ modelId: mid, name: pick === 0 ? 'Fallen oak log' : pick === 1 ? 'Mossy rock outcrop' : 'Woodland stump', examine: 'Natural Draynor forest scenery.', x: tx, z: tz, solid: true });
            }
          } else if (roll < 78) {
            if (canPlaceDray(tx, tz, false, false)) {
              wb.addProp({ modelId: (h & 1) ? 'flowers' : 'mushroom', name: (h & 1) ? 'Woodland wildflowers' : 'Forest mushrooms', examine: 'Grows beneath the oak canopy.', x: tx, z: tz, solid: false });
            }
          }
        }
      }
    }
    // Dry-bank coastal cattails & reeds along Draynor Willow Coast, Inland Pond & Wizards' Island shore!
    for (let z = 755; z <= 924; z += 3) {
      for (let x = 292; x <= 374; x += 3) {
        const idx = z * WORLD_SIZE + x;
        if ((wb.collision[idx] & FULL_WALK_BLOCK) || wb.buildingIds[idx] !== 0 || wb.overlays[idx] !== TileOverlay.NONE) continue;
        const adjWater =
          (wb.collision[(z - 1) * WORLD_SIZE + x] & CollisionFlag.WATER) ||
          (wb.collision[(z + 1) * WORLD_SIZE + x] & CollisionFlag.WATER) ||
          (wb.collision[z * WORLD_SIZE + (x - 1)] & CollisionFlag.WATER) ||
          (wb.collision[z * WORLD_SIZE + (x + 1)] & CollisionFlag.WATER);
        if (adjWater && !wb.occupiedPropTiles[idx]) {
          const useCat = ((x + z) & 1) === 0;
          wb.addProp({ modelId: useCat ? 'river_cattails' : 'reeds', name: useCat ? 'Coastal cattails' : 'Shoreline reeds', examine: 'Swaying coastal cattails.', x, z, solid: false });
        }
      }
    }
    // Second moored rowboat off Wizards' Island east cove!
    if (wb.collision[898 * WORLD_SIZE + 360] & CollisionFlag.WATER) {
      wb.addProp({ modelId: 'rowboat', name: 'Wizard skiff', examine: 'Moored off Wizards\' Tower Island.', x: 360, z: 898, solid: false });
    }

    // Reserve Draynor Manor's dead-tree haunted grounds, Wizards' Tower manicured inner courtyard, and Pig Pen
    // so post-region reference forest scatter never drops bright-green live evergreens inside them!
    for (let z = 640; z <= 696; z++) for (let x = 298; x <= 355; x++) wb.reserveTile(0, x, z, 0);
    for (let z = 869; z <= 909; z++) {
      for (let x = 307; x <= 347; x++) {
        if (Math.hypot(x - 327, z - 889) <= 19.5) wb.reserveTile(0, x, z, 0);
      }
    }
    for (let z = 779; z <= 795; z++) for (let x = 298; x <= 313; x++) wb.reserveTile(0, x, z, 0);
  },
};
