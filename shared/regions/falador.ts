// Hand-Authored Region Module: Zone 8 — Falador City, White Knights' Castle, Falador Park,
// Party Room, Artisans' Workshop, Mining Guild Entrance, Dark Wizards' Tower, Doric's Hut,
// Dwarven Mine Surface, Air & Mind Runecrafting Altars, Makeover Mage & Falador South Farm.
//
// Locked 1:1.02 Reference Coordinates (`REF_PX_PER_TILE = 2.10, REF_OFFSET_X = 12, REF_OFFSET_Z = 10`):
//   Wave 2B Proportion & Route Tightening Pass (`#407`, `#410`, `#412`):
//   - Crisp 2-tile Castle Bridge & city avenues; native 1-tile refTerrainMask curved trails preserved!
//   - Cozy 5x5–7x7 notched/L-shaped OSRS cottages & shops; notched Party Room & Artisans' Workshop!
//   - Live DUNGEON_PORTALS & ALTAR_PORTALS wiring + authentic 229-NPC expansion archetypes (ducks,
//     Sir Amik Varze, Squire, Wyson, Hairdresser, Makeover Mage, Flynn, Wayne, Herquin, Gardener)!

import {
  CollisionFlag,
  Plane,
  TileOverlay,
  TileUnderlay,
  WORLD_SIZE,
  ZoneDef,
} from '../types.js';
import { NpcSpawnDef } from '../npcs.js';
import { RegionModule, WorldBuilder } from '../worldBuilder.js';
import { ALTAR_PORTALS, DUNGEON_PORTALS } from './dungeons.js';

/** Exported exact anchor coordinates for quests, teleports, dungeons & cross-region roads */
export const FALADOR_ANCHORS = {
  square: { x: 184, z: 663, plane: 0 as Plane },
  northGate: { x: 178, z: 635, plane: 0 as Plane },
  southGate: { x: 220, z: 715, plane: 0 as Plane },
  westCrumblingWall: { x: 147, z: 675, plane: 0 as Plane },
  eastCrumblingWall: { x: 281, z: 671, plane: 0 as Plane },
  castleEntrance: { x: 177, z: 682, plane: 0 as Plane },
  castleCourtyard: { x: 186, z: 694, plane: 0 as Plane },
  sirVyvinCupboard: { x: 199, z: 694, plane: 1 as Plane },
  sirAmikChamber: { x: 172, z: 694, plane: 2 as Plane },
  westBank: { x: 158, z: 660, plane: 0 as Plane },
  eastBank: { x: 234, z: 672, plane: 0 as Plane },
  miningGuildLadder: { x: 244, z: 674, plane: 0 as Plane },
  partyRoomChest: { x: 268, z: 649, plane: 0 as Plane },
  faladorParkCenter: { x: 222, z: 655, plane: 0 as Plane },
  giantMoleHill: { x: 211, z: 649, plane: 0 as Plane },
  pirateTreasureDig: { x: 223, z: 656, plane: 0 as Plane },
  darkWizardsTower: { x: 135, z: 696, plane: 0 as Plane },
  doricHut: { x: 178, z: 616, plane: 0 as Plane },
  dwarvenMineLadder: { x: 222, z: 618, plane: 0 as Plane },
  mindAltarRuins: { x: 196, z: 606, plane: 0 as Plane },
  airAltarRuins: { x: 204, z: 729, plane: 0 as Plane },
  southFarmShop: { x: 252, z: 741, plane: 0 as Plane },
  cabbagePatch: { x: 272, z: 745, plane: 0 as Plane },
  makeoverMage: { x: 139, z: 728, plane: 0 as Plane },
} as const;

/** Exported wildlife anchors (synced with live duck spawns in FALADOR_NPCS — deep +2.95m Park Pond water!) */
export const FALADOR_WILDLIFE_ANCHORS = [
  { kind: 'duck', x: 233, z: 649, plane: 0 as Plane },
  { kind: 'duck', x: 235, z: 653, plane: 0 as Plane },
  { kind: 'duck', x: 238, z: 651, plane: 0 as Plane },
] as const;

/**
 * Exported Falador Park Mole Hill coordinates (100% single source of truth with world `mole_hill` props).
 * Digging with a Spade on or beside ANY Falador Park mole hill drops straight into `DUNGEON_PORTALS.giantMoleLair.entry`!
 */
export const FALADOR_MOLE_HILLS: readonly { readonly x: number; readonly z: number; readonly plane: Plane }[] = [
  { x: 211, z: 649, plane: 0 as Plane },
  { x: 227, z: 647, plane: 0 as Plane },
  { x: 241, z: 660, plane: 0 as Plane },
  { x: 218, z: 658, plane: 0 as Plane },
  { x: 231, z: 659, plane: 0 as Plane },
] as const;

/** Returns true if `(plane, x, z)` is on or within `radius` (Chebyshev) of any Falador Park Mole Hill. */
export function isFaladorMoleHill(plane: Plane, x: number, z: number, radius = 1): boolean {
  if (plane !== 0) return false;
  for (const h of FALADOR_MOLE_HILLS) {
    if (Math.abs(x - h.x) <= radius && Math.abs(z - h.z) <= radius) return true;
  }
  return false;
}

const FALADOR_ZONES: readonly ZoneDef[] = [
  {
    id: 'falador',
    name: 'Falador',
    minX: 145,
    maxX: 292,
    minZ: 632,
    maxZ: 728,
    biome: 'falador',
    musicTrack: 'fanfare',
    skyHex: '#8CC4EE',
    fogStart: 85,
    fogEnd: 240,
  },
  {
    id: 'falador_farm',
    name: 'Falador South Farm',
    minX: 228,
    maxX: 295,
    minZ: 724,
    maxZ: 760,
    biome: 'temperate',
    musicTrack: 'autumn_voyage',
    skyHex: '#8EC4EA',
    fogStart: 85,
    fogEnd: 240,
  },
  {
    id: 'falador',
    name: "Dark Wizards' Tower",
    minX: 118,
    maxX: 146,
    minZ: 682,
    maxZ: 714,
    biome: 'spooky',
    musicTrack: 'spooky',
    skyHex: '#6F7D8C',
    fogStart: 65,
    fogEnd: 195,
    multiCombat: true,
  },
];

let nextFaladorNpcId = 20001;
function npc(typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): NpcSpawnDef {
  return { id: nextFaladorNpcId++, typeId, x, z, plane, facing };
}

const FALADOR_NPCS: readonly NpcSpawnDef[] = [
  // Falador West Bank (4 bankers)
  npc('banker', 153, 658, 0, 64),
  npc('banker', 153, 660, 0, 64),
  npc('banker', 157, 666, 0, 64),
  npc('banker', 157, 668, 0, 64),

  // Falador East Bank (4 bankers)
  npc('banker', 231, 670, 0, 128),
  npc('banker', 234, 670, 0, 128),
  npc('banker', 237, 670, 0, 128),
  npc('banker', 240, 670, 0, 128),

  // White Knights' Castle (Squire in Courtyard, White Knights, Sir Vyvin P1, Sir Amik Varze P2!)
  npc('squire', 184, 695, 0, 0), // *The Knight's Sword* quest starter!
  npc('white_knight', 180, 686, 0, 128),
  npc('white_knight', 192, 686, 0, 128),
  npc('white_knight', 173, 695, 0, 64),
  npc('white_knight', 199, 692, 0, 192),
  npc('white_knight', 208, 694, 0, 192),
  npc('white_knight', 173, 691, 1, 64),
  npc('white_knight', 198, 693, 1, 192), // Sir Vyvin's Chamber
  npc('white_knight', 184, 703, 1, 0),
  npc('sir_amik_varze', 173, 694, 2, 64), // *Black Knights' Fortress* Commander!
  npc('white_knight', 208, 694, 2, 192),

  // Falador City Guards (Gates, Square & East Ave)
  npc('guard', 176, 638, 0, 0),
  npc('guard', 180, 638, 0, 0),
  npc('guard', 218, 712, 0, 128),
  npc('guard', 223, 712, 0, 128),
  npc('guard', 182, 660, 0, 128),
  npc('guard', 190, 667, 0, 192),
  npc('guard', 248, 668, 0, 64),
  npc('guard', 162, 678, 0, 64),
  npc('guard', 214, 674, 0, 0),

  // Authentic Named Shopkeepers & Falador Civic NPCs
  npc('shop_rising_sun', 170, 659, 0, 128), // Emily / Kaylee at Rising Sun Inn
  npc('burntof', 171, 661, 0, 192), // Burntof (*Below Ice Mountain* crew recruit at Rising Sun Inn!)
  npc('man', 167, 662, 0, 0),
  npc('woman', 173, 662, 0, 192),
  npc('shop_falador_armour', 177, 645, 0, 128), // Cassie's Shield Shop
  npc('flynn', 199, 645, 0, 128), // Flynn's Mace Market
  npc('wayne', 231, 688, 0, 64), // Wayne's Chains
  npc('shop_falador_general', 189, 656, 0, 128), // Falador General Store
  npc('herquin', 272, 669, 0, 192), // Herquin's Gems
  npc('hairdresser', 155, 647, 0, 64), // Falador Hairdresser Salon!
  npc('man', 258, 668, 0, 128), // Estate Agent
  npc('man', 268, 653, 0, 128), // Party Pete (Party Room)
  npc('woman', 264, 655, 0, 64),
  npc('man', 272, 655, 0, 192),
  npc('dwarf', 263, 695, 0, 128), // Artisans' Workshop dwarves
  npc('dwarf', 270, 695, 0, 192),
  npc('dwarf', 276, 696, 0, 0),
  npc('wyson_the_gardener', 220, 652, 0, 128), // Wyson the Gardener (Falador Park!)
  npc('gardener', 224, 656, 0, 192), // *Pirate's Treasure* Park Gardener!
  npc('man', 188, 664, 0, 192),
  npc('woman', 208, 658, 0, 64),
  npc('woman', 252, 677, 0, 128),
  npc('man', 185, 717, 0, 0),

  // Authentic Living Falador Park Pond Wildlife (swimming in elevated +2.95m pure pond water!)
  npc('duck', 233, 649, 0, 64),
  npc('duck', 235, 653, 0, 192),
  npc('duck', 238, 651, 0, 128),

  // Doric's Hut & Dwarven Mine Surface
  npc('doric', 178, 616, 0, 128),
  npc('dwarf', 220, 617, 0, 128),
  npc('dwarf', 225, 622, 0, 192),

  // Dark Wizards' Tower (P0, P1, P2)
  npc('dark_wizard_lvl7', 135, 703, 0, 128),
  npc('dark_wizard_lvl7', 132, 695, 0, 64),
  npc('dark_wizard_lvl7', 138, 696, 0, 192),
  npc('dark_wizard_lvl20', 135, 695, 1, 128),
  npc('dark_wizard_lvl20', 133, 697, 1, 64),
  npc('dark_wizard_lvl20', 135, 696, 2, 128),

  // Makeover Mage & South-West Road
  npc('makeover_mage', 139, 728, 0, 64),
  npc('highwayman', 212, 728, 0, 128),
  npc('imp', 194, 732, 0, 64),

  // Falador South Farm & Cabbage Patch
  npc('farmer', 252, 741, 0, 128), // Sarah's Farming Shop
  npc('farmer', 239, 738, 0, 64),
  npc('cow', 237, 726, 0, 64),
  npc('cow', 243, 725, 0, 192),
  npc('dairy_cow', 238, 729, 0, 0),
  npc('dairy_cow', 244, 729, 0, 128),
  npc('chicken', 248, 734, 0, 64),
  npc('chicken', 251, 735, 0, 192),
];

export const faladorRegion: RegionModule = {
  id: 'falador',
  name: 'Falador, White Knights Castle & North-Central Asgarnia',
  bounds: { minX: 118, maxX: 300, minZ: 600, maxZ: 760 },
  zones: FALADOR_ZONES,
  npcSpawns: FALADOR_NPCS,

  build(wb: WorldBuilder): void {
    // =========================================================================
    // 1. CLEAN BASE TERRAIN (Preserve 1-Tile refTerrainMask Curved External Trails!)
    // =========================================================================
    // Inside Falador walls only: clean Falador manicured lawn while preserving outside curved ref roads & Taverley Lake!
    const scrubInsideCity = (x1: number, z1: number, x2: number, z2: number, clearAllOverlays: boolean) => {
      for (let z = z1; z <= z2; z++) {
        for (let x = x1; x <= x2; x++) {
          if (!wb.inBounds(x, z)) continue;
          const idx = z * WORLD_SIZE + x;
          if (wb.overlays[idx] === TileOverlay.WATER_OCEAN) continue;
          if (wb.overlays[idx] === TileOverlay.WATER_RIVER || clearAllOverlays) {
            wb.underlays[idx] = TileUnderlay.GRASS_LUMBRIDGE;
            wb.overlays[idx] = TileOverlay.NONE;
            wb.overlayShapes[idx] = 0;
            wb.collision[idx] &= ~CollisionFlag.WATER;
          }
        }
      }
    };
    scrubInsideCity(148, 636, 287, 723, true);
    scrubInsideCity(156, 602, 294, 635, false);
    scrubInsideCity(228, 724, 294, 758, false);
    scrubInsideCity(122, 682, 146, 736, false);
    // Mark strictly city interior + farms + DWT as hand-authored (so ref canopy groves still populate outer woodland naturally!)
    wb.markHandAuthored(147, 635, 288, 724);
    wb.markHandAuthored(230, 722, 290, 758);
    wb.markHandAuthored(124, 684, 145, 734);
    wb.markHandAuthored(172, 602, 232, 625);

    // Organic Falador White Knights' Castle Horseshoe / Kidney Moat (exact z08_falador_grid contour!)
    wb.setWaterEllipse(190, 693, 28, 20, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_LUMBRIDGE);
    wb.setWaterEllipse(174, 696, 15, 16, TileOverlay.WATER_RIVER);
    wb.setWaterEllipse(207, 691, 13, 16, TileOverlay.WATER_RIVER);
    wb.setWaterEllipse(176, 683, 14, 11, TileOverlay.WATER_RIVER);

    // Raised green Castle Bluff Island inside the horseshoe moat (x: 168..216, z: 681..706 — crisp 2-tile east grass bank!)
    wb.fillRect(0, 168, 681, 205, 706, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.fillRect(0, 205, 687, 216, 700, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    for (const [mx, mz] of [
      [168, 681], [169, 681], [168, 682],
      [168, 706], [169, 706], [168, 705],
      [205, 681], [204, 681], [205, 682],
      [205, 706], [204, 706], [205, 705],
      [216, 687], [216, 688], [216, 699], [216, 700],
    ]) {
      const idx = mz * WORLD_SIZE + mx;
      wb.underlays[idx] = TileUnderlay.WATER_BED;
      wb.overlays[idx] = TileOverlay.WATER_RIVER;
      wb.overlayShapes[idx] = 1;
      wb.collision[idx] |= CollisionFlag.WATER;
    }
    // =========================================================================
    // 1b. WAVE 10 1:1 3D TOPOGRAPHY — FALADOR PLATEAU, ELEVATED MOAT & NORTH CLIFF!
    // =========================================================================
    // 1) Falador Elevated Limestone Plateau (+3.8m) fixing West Bank (-0.45m) & Party Room (-0.24m)!
    wb.sculptPlateau(148, 634, 286, 722, 3.8, { apron: 12, mode: 'max', falloff: 'smooth' });
    // 2) Falador Park Gentle Bowl (+3.3m) + Elevated Park Duck Pond (+2.95m)!
    wb.sculptPlateau(203, 642, 246, 665, 3.3, { apron: 4, mode: 'set', falloff: 'smooth' });
    wb.setWaterBasinHeight(227, 644, 243, 658, 2.95);
    // 3) Elevated Sunlit Castle Moat Basin (+3.20m water, smooth 0.33m doorstep pads!) + Dramatic White Knights' Castle Mound (+4.4m!)
    wb.sculptPlateau(162, 674, 221, 712, 3.30, { apron: 4, mode: 'set', falloff: 'steep' });
    wb.setWaterBasinHeight(160, 672, 223, 714, 3.20);
    wb.sculptPlateau(169, 682, 215, 705, 4.4, { apron: 3, mode: 'set', falloff: 'steep' });
    wb.setBuildingTerrace(169, 682, 214, 705, 4.4, 3);
    // 4) Falador North Sandstone Escarpment (+6.2m cliff ridge behind North Wall -> Dwarven Mine & Ice Mountain!)
    wb.sculptRidge(
      [[155, 610], [210, 608], [268, 612], [298, 620]],
      11,
      6.2,
      { mode: 'max', flatCrestRatio: 0.35, falloff: 'steep' }
    );
    // 5) Dark Wizards' Tower West Slope (+2.2m) & Falador South Cabbage Farm Rolling Terrace (+2.5m)
    wb.sculptHill(135, 696, 16, 16, 2.2, { mode: 'max', flatTopRatio: 0.45 });
    wb.setBuildingTerrace(129, 690, 141, 702, 2.2, 4);
    wb.sculptPlateau(234, 724, 288, 756, 2.5, { apron: 8, mode: 'max', falloff: 'gentle' });

    // Authentic SLENDER 2-Tile Castle Bridge spanning the +1.95m moat from Falador Square (+3.8m) to Castle (+4.4m)!
    wb.paintBridge(177, 670, 177, 682, TileOverlay.WHITE_LIMESTONE, 2);

    // Organic Falador Park Duck Pond (x: 230..240, z: 647..655)
    wb.setWaterEllipse(235, 651, 5.0, 4.0, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_MEADOW);
    wb.setWaterEllipse(237, 648, 2.8, 2.2, TileOverlay.WATER_RIVER);

    // =========================================================================
    // 2. CRISP 2-TILE AUTHENTIC FALADOR STREETS & COZY SQUARE PLAZA (#410!)
    // =========================================================================
    // Central Falador Knight Fountain Plaza (cozy authentic 16x11 limestone plaza)
    wb.fillRect(0, 177, 658, 192, 668, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.WHITE_LIMESTONE, true);

    // Crisp 2-tile avenues (NEVER 4-tile highway slabs!)
    wb.paintWindingRoad([[178, 633], [178, 649], [178, 658], [178, 670]], TileOverlay.WHITE_LIMESTONE, 2);
    wb.paintWindingRoad([[177, 653], [164, 653], [159, 651]], TileOverlay.WHITE_LIMESTONE, 2);
    wb.paintWindingRoad([[164, 653], [164, 667], [177, 667]], TileOverlay.WHITE_LIMESTONE, 2);
    // East Avenue: Square -> East Bank -> Party Room / Herquin's / Artisans' Workshop (width 2!)
    wb.paintWindingRoad(
      [[192, 666], [214, 666], [223, 666], [248, 664], [250, 654], [254, 654]],
      TileOverlay.WHITE_LIMESTONE,
      2
    );
    wb.paintWindingRoad([[248, 664], [248, 683], [267, 683]], TileOverlay.WHITE_LIMESTONE, 2);
    // South Avenue: East Bank -> Wayne's Chains -> South Gatehouse (220, 715) (width 2!)
    wb.paintWindingRoad(
      [[222, 666], [222, 686], [221, 704], [220, 715], [220, 722]],
      TileOverlay.WHITE_LIMESTONE,
      2
    );
    // South-West Moat Path (winding dirt path around south of moat)
    wb.paintWindingRoad(
      [[219, 713], [198, 711], [174, 711], [161, 706], [158, 688], [163, 670]],
      TileOverlay.DIRT_PATH,
      2
    );
    // Winding Falador Park Gravel Paths (width 2)
    wb.paintWindingRoad(
      [[204, 664], [211, 656], [223, 656], [227, 647], [242, 647], [244, 661], [225, 663]],
      TileOverlay.DIRT_PATH,
      2
    );
    // Narrow 2-tile connectors into external refTerrainMask curved trails (Doric, DWT, South Farm)
    wb.paintWindingRoad([[178, 634], [178, 621], [196, 611]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[180, 624], [202, 624], [222, 622]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[145, 675], [136, 680], [135, 689]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[135, 703], [139, 725]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[220, 722], [234, 734], [246, 748], [244, 759]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[220, 722], [206, 733], [192, 742]], TileOverlay.DIRT_PATH, 2);

    // =========================================================================
    // 3. COMPLETE CRENELLATED IVORY-LIMESTONE FALADOR CITY WALLS + 3 GATES!
    // =========================================================================
    wb.buildCityWallPolyline(0, [[153, 635], [175, 635]], 'wall_falador_white');
    wb.buildCityWallPolyline(
      0,
      [[181, 635], [225, 635], [232, 641], [282, 641], [288, 647]],
      'wall_falador_white'
    );
    wb.buildCityWallPolyline(
      0,
      [[288, 647], [288, 666], [281, 671], [281, 690], [288, 696], [288, 708]],
      'wall_falador_white',
      { gates: [{ x: 281, z: 671, kind: 'stile', openByDefault: false }] }
    );
    wb.buildCityWallPolyline(0, [[288, 708], [240, 708], [230, 715], [223, 715]], 'wall_falador_white');
    wb.buildCityWallPolyline(
      0,
      [[217, 715], [210, 715], [198, 724], [153, 724], [147, 716]],
      'wall_falador_white'
    );
    wb.buildCityWallPolyline(
      0,
      [[147, 716], [147, 642], [153, 635]],
      'wall_falador_white',
      { gates: [{ x: 147, z: 675, kind: 'stile', openByDefault: false }] }
    );

    wb.addProp({
      modelId: 'castle_gatehouse_arch',
      name: 'Falador North Gatehouse',
      examine: 'The grand limestone north gateway into Falador.',
      x: 178, z: 635, width: 1, depth: 1, solid: false, rotation: 0,
    });
    wb.addProp({
      modelId: 'castle_gatehouse_arch',
      name: 'Falador South Gatehouse',
      examine: 'The main south entrance to the White Knights city.',
      x: 220, z: 715, width: 1, depth: 1, solid: false, rotation: 2,
    });
    // Widened 5-tile Falador North (176..180, 635) & South (218..222, 715) city wall openings match
    // the widened castle_gatehouse_arch.glb (outerW ~5.4m, piers flush with wall ends x=175/181 & 217/223)!
    for (const [bx, bz, rot] of [
      [175, 636, 0], [181, 636, 0],
      [217, 714, 2], [223, 714, 2],
      [148, 643, 1], [287, 648, 3],
      [287, 706, 3], [148, 715, 1],
    ] as [number, number, 0 | 1 | 2 | 3][]) {
      wb.addProp({
        modelId: 'banner_falador',
        name: 'Falador banner',
        examine: 'Ivory and royal blue Saradomin star heraldry of Falador.',
        x: bx, z: bz, rotation: rot, solid: false,
      });
    }
    // Crisp city-gate torches/lanterns flanking the widened 5-tile North & South Falador Gatehouses
    for (const [lx, lz] of [[175, 633], [181, 633], [217, 717], [223, 717], [176, 670], [180, 670]]) {
      wb.addProp({ modelId: 'lamp_post', name: 'Falador gate lantern', examine: 'Warm wrought-iron city gate lamp.', x: lx, z: lz });
    }

    // =========================================================================
    // 4. WHITE KNIGHTS' CASTLE (3-Story Composite Courtyard Fortress!)
    // =========================================================================
    wb.buildCompositeStructure({
      name: "White Knights' Castle",
      wallKind: 'wall_falador_white',
      buildingStyle: 'falador_white',
      roofStyle: 'battlement',
      roofColor: '#7E3E2A',
      wallColor: '#E3DFD0',
      floors: [
        {
          plane: 0,
          shapes: [
            { minX: 169, maxX: 204, minZ: 682, maxZ: 705 },
            { kind: 'octagon', cx: 209, cz: 694, radius: 5, cutCorner: 2 },
          ],
          cutouts: [{ minX: 177, maxX: 195, minZ: 690, maxZ: 699 }],
          floorOverlay: TileOverlay.WHITE_LIMESTONE,
          floorPatches: [
            { minX: 176, maxX: 180, minZ: 682, maxZ: 689, overlay: TileOverlay.BLUE_CARPET },
            { minX: 170, maxX: 175, minZ: 690, maxZ: 704, overlay: TileOverlay.CASTLE_FLAGSTONE },
            { minX: 197, maxX: 203, minZ: 690, maxZ: 704, overlay: TileOverlay.TIMBER_PLANK },
          ],
        },
        {
          plane: 1,
          shapes: [
            { minX: 169, maxX: 204, minZ: 682, maxZ: 705 },
            { kind: 'octagon', cx: 209, cz: 694, radius: 5, cutCorner: 2 },
          ],
          cutouts: [{ minX: 177, maxX: 195, minZ: 690, maxZ: 699 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 179, maxX: 193, minZ: 700, maxZ: 704, overlay: TileOverlay.BLUE_CARPET }],
        },
        {
          plane: 2,
          shapes: [
            { minX: 169, maxX: 176, minZ: 682, maxZ: 705 },
            { minX: 196, maxX: 204, minZ: 682, maxZ: 705 },
            { kind: 'octagon', cx: 209, cz: 694, radius: 5, cutCorner: 2 },
          ],
          floorOverlay: TileOverlay.WHITE_LIMESTONE,
          floorPatches: [{ minX: 170, maxX: 175, minZ: 690, maxZ: 698, overlay: TileOverlay.BLUE_CARPET }],
        },
      ],
      roofParts: [
        { minX: 169, maxX: 176, minZ: 682, maxZ: 705, plane: 2, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: '#7E3E2A' },
        { minX: 177, maxX: 195, minZ: 682, maxZ: 689, plane: 1, roofStyle: 'battlement', roofColor: '#E3DFD0' },
        { minX: 177, maxX: 195, minZ: 700, maxZ: 705, plane: 1, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: '#7E3E2A' },
        { minX: 196, maxX: 204, minZ: 682, maxZ: 705, plane: 2, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: '#7E3E2A' },
      ],
      // Exterior corner & north-gate flanking turrets strictly OUTSIDE walkable interior rooms
      // (Note: the East Octagonal Keep at cx=209,cz=694 is a real 3F walkable room, NEVER covered by a solid prism!)
      towers: [
        { x: 168.3, z: 681.3, radius: 1.0, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'falador_white' },
        { x: 168.3, z: 706.7, radius: 1.0, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'falador_white' },
        { x: 205.7, z: 681.3, radius: 1.0, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'falador_white' },
        { x: 205.7, z: 706.7, radius: 1.0, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'falador_white' },
        { x: 175.0, z: 681.0, radius: 0.95, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'falador_white' },
        { x: 181.0, z: 681.0, radius: 0.95, heightPlanes: 3, shape: 'square', capStyle: 'battlement', wallStyle: 'falador_white' },
      ],
      doors: [
        { plane: 0, x: 177, z: 682, edge: 'N', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 178, z: 682, edge: 'N', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 185, z: 689, edge: 'S', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 186, z: 689, edge: 'S', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 176, z: 694, edge: 'E', kind: 'door_wood' },
        { plane: 0, x: 196, z: 694, edge: 'W', kind: 'door_wood' },
        { plane: 0, x: 186, z: 700, edge: 'N', kind: 'door_wood' },
      ],
      partitions: [
        // Plane 0: Guardrooms, North Entry Lobby, Royal Chapel, Banquet Hall & Castle Kitchen!
        { plane: 0, axis: 'H', fixed: 689, from: 169, to: 176, edge: 'S', gaps: [{ at: 173, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 689, from: 196, to: 204, edge: 'S', gaps: [{ at: 200, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 699, from: 169, to: 176, edge: 'S', gaps: [{ at: 173, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 699, from: 196, to: 204, edge: 'S', gaps: [{ at: 200, kind: 'door_wood' }] },
        { plane: 0, axis: 'V', fixed: 175, from: 682, to: 689, edge: 'E', gaps: [{ at: 686, kind: 'door_wood' }] },
        { plane: 0, axis: 'V', fixed: 181, from: 682, to: 689, edge: 'E', gaps: [{ at: 686, kind: 'wall_archway' }] },
        { plane: 0, axis: 'V', fixed: 190, from: 700, to: 705, edge: 'E', gaps: [{ at: 702, kind: 'door_wood' }] },
        // Plane 1: Tactics Library, Knights' Quarters, Officers' Mess & Sir Vyvin's Chamber!
        { plane: 1, axis: 'H', fixed: 689, from: 169, to: 176, edge: 'S', gaps: [{ at: 173, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 689, from: 196, to: 204, edge: 'S', gaps: [{ at: 200, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 699, from: 169, to: 176, edge: 'S', gaps: [{ at: 173, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 699, from: 196, to: 204, edge: 'S', gaps: [{ at: 200, kind: 'door_wood' }] },
        { plane: 1, axis: 'V', fixed: 176, from: 682, to: 689, edge: 'E', gaps: [{ at: 686, kind: 'wall_archway' }] },
        { plane: 1, axis: 'V', fixed: 195, from: 682, to: 689, edge: 'E', gaps: [{ at: 686, kind: 'wall_archway' }] },
        { plane: 1, axis: 'V', fixed: 176, from: 700, to: 705, edge: 'E', gaps: [{ at: 702, kind: 'wall_archway' }] },
        { plane: 1, axis: 'V', fixed: 195, from: 700, to: 705, edge: 'E', gaps: [{ at: 702, kind: 'wall_archway' }] },
        // Plane 1 South-Central Twin Iron-Barred Prison Cells (`osrs.world` f06-p1! Leaving z=702..703 central aisle open!)
        { plane: 1, axis: 'H', fixed: 701, from: 178, to: 182, edge: 'S', wallKind: 'wall_iron_bars', gaps: [{ at: 180, kind: 'gate_iron' }] },
        { plane: 1, axis: 'H', fixed: 704, from: 178, to: 182, edge: 'N', wallKind: 'wall_iron_bars', gaps: [{ at: 180, kind: 'gate_iron' }] },
        { plane: 1, axis: 'V', fixed: 177, from: 700, to: 701, edge: 'E', wallKind: 'wall_iron_bars' },
        { plane: 1, axis: 'V', fixed: 182, from: 700, to: 701, edge: 'E', wallKind: 'wall_iron_bars' },
        { plane: 1, axis: 'V', fixed: 177, from: 704, to: 705, edge: 'E', wallKind: 'wall_iron_bars' },
        { plane: 1, axis: 'V', fixed: 182, from: 704, to: 705, edge: 'E', wallKind: 'wall_iron_bars' },
        // Plane 2: Sir Amik Varze's Council Antechamber & East War Room!
        { plane: 2, axis: 'H', fixed: 689, from: 169, to: 176, edge: 'S', gaps: [{ at: 173, kind: 'door_wood' }] },
        { plane: 2, axis: 'H', fixed: 689, from: 196, to: 204, edge: 'S', gaps: [{ at: 200, kind: 'door_wood' }] },
      ],
      props: [
        // === PLANE 0: Stairs, Grand Entry Lobby, Royal Chapel, Armory, Barracks, Banquet Hall, Kitchen & Archive ===
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: 'Ascends to the castle upper floor.',
          plane: 0, x: 171, z: 685, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 171, fromZ: 685, upDest: { plane: 1, x: 172, z: 685 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: 'Ascends to the east wing.',
          plane: 0, x: 201, z: 685, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 201, fromZ: 685, upDest: { plane: 1, x: 200, z: 685 } },
        },
        // P0 North-West Stair Guardroom (169..175, 682..689)
        { modelId: 'weapon_rack', name: 'Guard halberd rack', examine: 'White Knight polearms.', plane: 0, x: 170, z: 683 },
        { modelId: 'armor_stand', name: 'Ceremonial white plate', examine: 'Mirrored White Knight armour.', plane: 0, x: 174, z: 683 },
        { modelId: 'candelabra_stand', name: 'Castle candelabra', examine: 'Warm golden candlelight.', plane: 0, x: 170, z: 688 },
        { modelId: 'table', name: 'Watch table', examine: 'Gate logs and dispatches.', plane: 0, x: 174, z: 688 },
        // P0 North Entry Lobby (176..181, 682..689)
        { modelId: 'banner_falador', name: 'White Knight standard', examine: 'Royal Saradomin star.', plane: 0, x: 176, z: 683, solid: false },
        { modelId: 'banner_falador', name: 'White Knight standard', examine: 'Royal Saradomin star.', plane: 0, x: 180, z: 683, solid: false },
        { modelId: 'candelabra_stand', name: 'Entry candelabra', examine: 'Illuminates the royal entry hall.', plane: 0, x: 176, z: 688 },
        { modelId: 'candelabra_stand', name: 'Entry candelabra', examine: 'Illuminates the royal entry hall.', plane: 0, x: 180, z: 688 },
        { modelId: 'potted_plant', name: 'Royal fern', examine: 'Trimmed limestone urn.', plane: 0, x: 176, z: 684 },
        // P0 North-East Royal Chapel & Reception Hall (182..195, 682..689)
        { modelId: 'church_altar', category: 'altar', name: 'White Knights Altar', examine: 'Sacred Saradomin altar of the White Knights.', plane: 0, x: 188, z: 683, actions: ['Pray-at', 'Examine'] },
        { modelId: 'candelabra_stand', name: 'Chapel candelabra', examine: 'Flickering beeswax candles.', plane: 0, x: 185, z: 683 },
        { modelId: 'candelabra_stand', name: 'Chapel candelabra', examine: 'Flickering beeswax candles.', plane: 0, x: 192, z: 683 },
        { modelId: 'pew', name: 'Knights pew', examine: 'Carved white oak pew.', plane: 0, x: 185, z: 687 },
        { modelId: 'pew', name: 'Knights pew', examine: 'Carved white oak pew.', plane: 0, x: 191, z: 687 },
        { modelId: 'rug_woven_oval', name: 'Chapel runner', examine: 'Royal sapphire woven rug.', plane: 0, x: 188, z: 686, solid: false },
        { modelId: 'bookcase', name: 'Hymnal shelves', examine: 'Saradomin liturgies.', plane: 0, x: 195, z: 683 },
        // P0 North-East Stair Foyer (196..204, 682..689)
        { modelId: 'armor_stand', name: 'Knight armour', examine: 'Polished white chain and plate.', plane: 0, x: 197, z: 683 },
        { modelId: 'weapon_rack', name: 'Sword rack', examine: 'Tempered White Knight blades.', plane: 0, x: 203, z: 683 },
        { modelId: 'candelabra_stand', name: 'Foyer candelabra', examine: 'Brightens the east stairs.', plane: 0, x: 203, z: 688 },
        { modelId: 'barrel', name: 'Oil barrel', examine: 'Armour polish and lantern oil.', plane: 0, x: 197, z: 688 },
        // P0 West Wing Armory (169..176, 690..699) & Barracks (169..176, 700..705)
        { modelId: 'weapon_rack', name: 'White Knight weapon rack', examine: 'Polished longswords and maces.', plane: 0, x: 170, z: 692 },
        { modelId: 'armor_stand', name: 'White plate armour', examine: 'Gleaming White Knight plate.', plane: 0, x: 170, z: 696 },
        { modelId: 'combat_dummy', name: 'Squire training dummy', examine: 'Battered by white broadswords.', plane: 0, x: 175, z: 691 },
        { modelId: 'candelabra_stand', name: 'Armory candelabra', examine: 'Warms the stone armory.', plane: 0, x: 175, z: 698 },
        { modelId: 'crate', name: 'Arrow crate', examine: 'Feathered steel bolts.', plane: 0, x: 170, z: 698 },
        { modelId: 'rug_woven_oval', name: 'Armory rug', examine: 'Worn woven floor mat.', plane: 0, x: 173, z: 694, solid: false },
        { modelId: 'bed_medieval', name: 'Knight bunk', examine: 'Crisp blue woollen blanket.', plane: 0, x: 170, z: 701 },
        { modelId: 'bed_medieval', name: 'Knight bunk', examine: 'Crisp blue woollen blanket.', plane: 0, x: 170, z: 704 },
        { modelId: 'wardrobe', name: 'Barracks locker', examine: 'Spare tabards and cloaks.', plane: 0, x: 175, z: 701 },
        { modelId: 'table', name: 'Barracks table', examine: 'Dice and rations.', plane: 0, x: 175, z: 704 },
        { modelId: 'candelabra_stand', name: 'Barracks light', examine: 'Warm standing candelabrum.', plane: 0, x: 173, z: 704 },
        // P0 South Wing: Great Banquet Hall (177..184, 700..705), Knights' Dormitory (185..190, 700..705) & Kitchen (191..195)!
        { modelId: 'dining_table_feast', name: 'Banquet table', examine: 'Set for the White Knights of Falador.', plane: 0, x: 180, z: 702 },
        { modelId: 'chair', name: 'Oak chair', examine: 'Carved with a star emblem.', plane: 0, x: 180, z: 704 },
        { modelId: 'chair', name: 'Oak chair', examine: 'Carved with a star emblem.', plane: 0, x: 183, z: 704 },
        { modelId: 'fireplace', name: 'Great Hall Hearth', examine: 'Roaring limestone hearth warming the banquet hall.', plane: 0, x: 177, z: 703 },
        { modelId: 'candelabra_stand', name: 'Banquet candelabra', examine: 'Casts a golden banquet glow.', plane: 0, x: 178, z: 701 },
        { modelId: 'armor_stand', name: 'Ceremonial guard plate', examine: 'Flanks the banquet hall.', plane: 0, x: 183, z: 701 },
        { modelId: 'royal_tapestry_banner', name: 'Royal Falador tapestry', examine: 'Woven royal navy-and-gold Saradomin crest.', plane: 0, x: 181, z: 705, solid: false },
        { modelId: 'rug_woven_oval', name: 'Great Hall rug', examine: 'Rich cobalt-and-gold rug.', plane: 0, x: 181, z: 702, solid: false },
        // Knights' South-Central Dormitory (4 facing P0 dorm beds framing a 2-tile central aisle beside the Kitchen — `osrs.world` i03!)
        { modelId: 'bed_medieval', name: 'White Knight dorm bed', examine: 'Neatly made blue-and-white castle bunk.', plane: 0, x: 184, z: 701 },
        { modelId: 'bed_medieval', name: 'White Knight dorm bed', examine: 'Neatly made blue-and-white castle bunk.', plane: 0, x: 184, z: 704 },
        { modelId: 'bed_medieval', name: 'White Knight dorm bed', examine: 'Neatly made blue-and-white castle bunk.', plane: 0, x: 188, z: 701 },
        { modelId: 'bed_medieval', name: 'White Knight dorm bed', examine: 'Neatly made blue-and-white castle bunk.', plane: 0, x: 188, z: 704 },
        { modelId: 'candelabra_stand', name: 'Dormitory candelabra', examine: 'Warms the knights sleeping quarters.', plane: 0, x: 187, z: 705 },
        { modelId: 'banner_falador', name: 'Dormitory banner', examine: 'Star of Saradomin.', plane: 0, x: 186, z: 705, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Royal Falador tapestry', examine: 'Woven royal navy-and-gold Saradomin crest.', plane: 0, x: 189, z: 705, solid: false },
        { modelId: 'cooking_range', category: 'range', name: 'Castle kitchen range', examine: 'Prepares feasts for the knights.', plane: 0, x: 194, z: 701, actions: ['Cook', 'Examine'] },
        { modelId: 'table', name: 'Prep table', examine: 'Loaves, cheese and herbs.', plane: 0, x: 192, z: 704 },
        { modelId: 'barrel', name: 'Ale cask', examine: 'Asgarnian Ale for the feast.', plane: 0, x: 194, z: 704 },
        { modelId: 'flour_sacks', name: 'Pantry sacks', examine: 'Fine white flour.', plane: 0, x: 191, z: 701 },
        // P0 East Wing Archive (196..204, 690..699), Treasury (196..204, 700..705) & Octagon Keep (209, 694)
        { modelId: 'bookcase', name: 'Knight archive', examine: 'Chronicles of Saradomin and Asgarnia.', plane: 0, x: 203, z: 691 },
        { modelId: 'bookcase', name: 'Treaty shelves', examine: 'Ancient royal charters.', plane: 0, x: 203, z: 697 },
        { modelId: 'study_desk_scrolls', name: 'Scribe desk', examine: 'Royal dispatches and battle maps.', plane: 0, x: 199, z: 696 },
        { modelId: 'grandfather_clock', name: 'Archive clock', examine: 'Ticks steadily in the study.', plane: 0, x: 197, z: 691 },
        { modelId: 'candelabra_stand', name: 'Archive candelabra', examine: 'Lights the royal scrolls.', plane: 0, x: 197, z: 698 },
        { modelId: 'rug_woven_oval', name: 'Archive rug', examine: 'Woven royal wool rug.', plane: 0, x: 200, z: 694, solid: false },
        { modelId: 'stronghold_chest', name: 'Castle supply chest', examine: 'Locked steel-banded chest.', plane: 0, x: 203, z: 701 },
        { modelId: 'crate', name: 'Supply crates', examine: 'Rations and horse tack.', plane: 0, x: 197, z: 704 },
        { modelId: 'barrel', name: 'Water barrel', examine: 'Cool Falador well water.', plane: 0, x: 203, z: 704 },
        { modelId: 'candelabra_stand', name: 'Vault candelabra', examine: 'Lights the castle storeroom.', plane: 0, x: 197, z: 701 },
        { modelId: 'table', name: 'Strategy table', examine: 'Maps of the Black Knights border.', plane: 0, x: 209, z: 694 },
        { modelId: 'chair', name: 'Tactics chair', examine: 'Carved knight seat.', plane: 0, x: 209, z: 692 },
        { modelId: 'chair', name: 'Tactics chair', examine: 'Carved knight seat.', plane: 0, x: 209, z: 696 },
        { modelId: 'armor_stand', name: 'Keep armour', examine: 'Gilded White Knight plate.', plane: 0, x: 212, z: 694 },
        { modelId: 'candelabra_stand', name: 'Keep candelabra', examine: 'Brightens the octagonal keep.', plane: 0, x: 206, z: 691 },
        // === PLANE 1: Stairs, North Gallery, Tactics Library, Officers' Mess Hall, Sir Vyvin's Chamber & Loft ===
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: 'Leads down or up to Sir Amik Varze.',
          plane: 1, x: 171, z: 685, actions: ['Climb-up', 'Climb-down', 'Examine'],
          transition: {
            kind: 'stairs_both', fromPlane: 1, fromX: 171, fromZ: 685,
            downDest: { plane: 0, x: 172, z: 685 },
            upDest: { plane: 2, x: 172, z: 685 },
          },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: 'Leads to the east battlements or ground floor.',
          plane: 1, x: 201, z: 685, actions: ['Climb-up', 'Climb-down', 'Examine'],
          transition: {
            kind: 'stairs_both', fromPlane: 1, fromX: 201, fromZ: 685,
            downDest: { plane: 0, x: 200, z: 685 },
            upDest: { plane: 2, x: 200, z: 685 },
          },
        },
        // P1 North Portrait Gallery (177..195, 682..689)
        { modelId: 'armor_stand', name: 'Gallery plate', examine: 'Historic Falador battle armour.', plane: 1, x: 180, z: 683 },
        { modelId: 'armor_stand', name: 'Gallery plate', examine: 'Historic Falador battle armour.', plane: 1, x: 192, z: 683 },
        { modelId: 'royal_tapestry_banner', name: 'Gallery tapestry', examine: 'Depicts the founding of White Knights Castle.', plane: 1, x: 183, z: 682, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Gallery tapestry', examine: 'Depicts the Siege of Falador.', plane: 1, x: 189, z: 682, solid: false },
        { modelId: 'candelabra_stand', name: 'Gallery candelabra', examine: 'Warm candlelight along the gallery.', plane: 1, x: 186, z: 683 },
        { modelId: 'bench', name: 'Gallery bench', examine: 'Overlooks the sunlit courtyard.', plane: 1, x: 183, z: 688 },
        { modelId: 'bench', name: 'Gallery bench', examine: 'Overlooks the sunlit courtyard.', plane: 1, x: 189, z: 688 },
        { modelId: 'rug_woven_oval', name: 'Gallery rug', examine: 'Royal woven blue runner.', plane: 1, x: 186, z: 686, solid: false },
        { modelId: 'potted_plant', name: 'Gallery fern', examine: 'Manicured castle foliage.', plane: 1, x: 178, z: 688 },
        { modelId: 'potted_plant', name: 'Gallery fern', examine: 'Manicured castle foliage.', plane: 1, x: 194, z: 688 },
        // P1 West Wing: Tactics Library & Quarters (169..176, 682..705)
        { modelId: 'grandfather_clock', name: 'Castle clock', examine: 'Keeps exact Falador time.', plane: 1, x: 170, z: 693 },
        { modelId: 'bookcase', name: 'Tactics library', examine: 'Manuals on siegecraft.', plane: 1, x: 170, z: 697 },
        { modelId: 'study_desk_scrolls', name: 'Tactics desk', examine: 'Maps of Ice Mountain and Kinshra.', plane: 1, x: 174, z: 695 },
        { modelId: 'candelabra_stand', name: 'Library candelabra', examine: 'Lights the tactics charts.', plane: 1, x: 170, z: 691 },
        { modelId: 'rug_woven_oval', name: 'Study rug', examine: 'Plush sapphire carpet.', plane: 1, x: 173, z: 695, solid: false },
        { modelId: 'bed_medieval', name: 'Officer bed', examine: 'Fine royal blue linens.', plane: 1, x: 170, z: 702 },
        { modelId: 'wardrobe', name: 'Officer wardrobe', examine: 'Crisp ceremonial capes.', plane: 1, x: 174, z: 701 },
        { modelId: 'table', name: 'Bedside table', examine: 'Silver goblet and candle.', plane: 1, x: 174, z: 704 },
        // P1 South Wing: Twin Iron-Barred Castle Prison Cells (178..182) + Officers' Mess Hall (184..195, blue carpet — f06-p1!)
        { modelId: 'prison_cell_bars', name: 'Castle cell bars', examine: 'Holds captured Black Knight spies.', plane: 1, x: 180, z: 701, solid: false },
        { modelId: 'prison_cell_bars', name: 'Castle cell bars', examine: 'Forged iron bars of the White Knights.', plane: 1, x: 180, z: 704, solid: false },
        { modelId: 'bed_wood', name: 'Prisoner cot', examine: 'Spartan cell bunk.', plane: 1, x: 178, z: 700 },
        { modelId: 'barrel', name: 'Cell water cask', examine: 'Stale castle prison rations.', plane: 1, x: 182, z: 700 },
        { modelId: 'bed_wood', name: 'Prisoner cot', examine: 'Spartan cell bunk.', plane: 1, x: 178, z: 705 },
        { modelId: 'crate', name: 'Prisoner crate', examine: 'Confiscated Kinshra gear.', plane: 1, x: 182, z: 705 },
        { modelId: 'dining_table_feast', name: 'Officers table', examine: 'Set with silver platters.', plane: 1, x: 189, z: 702 },
        { modelId: 'chair', name: 'Officer chair', examine: 'High-backed oak chair.', plane: 1, x: 189, z: 704 },
        { modelId: 'chair', name: 'Officer chair', examine: 'High-backed oak chair.', plane: 1, x: 191, z: 704 },
        { modelId: 'fireplace', name: 'Mess fireplace', examine: 'Crackling cedar wood fire.', plane: 1, x: 186, z: 705 },
        { modelId: 'candelabra_stand', name: 'Jailer candelabra', examine: 'Warm light along the cellblock aisle.', plane: 1, x: 183, z: 701 },
        { modelId: 'candelabra_stand', name: 'Mess candelabra', examine: 'Warm light over the blue carpet.', plane: 1, x: 193, z: 701 },
        { modelId: 'beer_keg', name: 'Officers ale cask', examine: 'Reserved Falador stout.', plane: 1, x: 194, z: 704 },
        { modelId: 'bookcase', name: 'Mess bookcase', examine: 'Histories of the White Knights.', plane: 1, x: 185, z: 700 },
        // P1 East Wing: Sir Vyvin's Chamber (196..204, 690..699) + Guest Chambers!
        {
          modelId: 'cupboard_wood', category: 'cupboard', name: "Sir Vyvin's cupboard",
          examine: 'A sturdy oak cupboard — a royal portrait might be hidden inside.',
          plane: 1, x: 199, z: 694, actions: ['Search', 'Open', 'Examine'], questTag: 'knights_sword_portrait',
        },
        { modelId: 'bed_medieval', name: "Sir Vyvin's bed", examine: 'Neatly made with royal blue linens.', plane: 1, x: 202, z: 697 },
        { modelId: 'wardrobe', name: "Sir Vyvin's wardrobe", examine: 'Finely tailored velvet cloaks.', plane: 1, x: 203, z: 691 },
        { modelId: 'study_desk_scrolls', name: 'Knight writing desk', examine: 'Personal correspondence of Sir Vyvin.', plane: 1, x: 197, z: 696 },
        { modelId: 'candelabra_stand', name: 'Chamber candelabra', examine: 'Soft warm chamber lighting.', plane: 1, x: 197, z: 691 },
        { modelId: 'rug_woven_oval', name: 'Royal chamber rug', examine: 'Soft woven tapestry rug.', plane: 1, x: 200, z: 695, solid: false },
        { modelId: 'bed_medieval', name: 'Guest bed', examine: 'For visiting dignitaries.', plane: 1, x: 202, z: 702 },
        { modelId: 'table', name: 'Guest table', examine: 'Fresh flowers and tea.', plane: 1, x: 197, z: 704 },
        { modelId: 'bookcase', name: 'Guest bookshelf', examine: 'Volumes on Asgarnian law.', plane: 1, x: 203, z: 683 },
        // P1 Octagon Loft (209, 694)
        { modelId: 'weapon_rack', name: 'Armoury rack', examine: 'Ceremonial white halberds.', plane: 1, x: 209, z: 691 },
        { modelId: 'armor_stand', name: 'Loft armour', examine: 'Gilded tournament plate.', plane: 1, x: 212, z: 694 },
        { modelId: 'table', name: 'Fletching bench', examine: 'Crossbow maintenance.', plane: 1, x: 209, z: 697 },
        { modelId: 'candelabra_stand', name: 'Loft candelabra', examine: 'Brightens the east tower loft.', plane: 1, x: 206, z: 692 },
        // === PLANE 2: Stairs, Sir Amik Varze's Council Hall, War Room & East Cannon Battlements ===
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: 'Descends to the first floor.',
          plane: 2, x: 171, z: 685, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 2, fromX: 171, fromZ: 685, downDest: { plane: 1, x: 172, z: 685 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Staircase', examine: 'Descends to the east wing.',
          plane: 2, x: 201, z: 685, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 2, fromX: 201, fromZ: 685, downDest: { plane: 1, x: 200, z: 685 } },
        },
        // P2 West Wing: Sir Amik Varze's Council Chamber (169..176, 682..705)
        { modelId: 'throne', name: 'Council Chair', examine: "Sir Amik Varze's seat of command.", plane: 2, x: 172, z: 696 },
        { modelId: 'study_desk_scrolls', name: 'Commander desk', examine: 'White Knight orders and treaties.', plane: 2, x: 174, z: 691 },
        { modelId: 'banner_falador', name: 'Council banner', examine: 'Star of Saradomin.', plane: 2, x: 170, z: 696, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Royal Council tapestry', examine: 'Gilded crest of the White Knights Council.', plane: 2, x: 170, z: 694, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Royal Council tapestry', examine: 'Gilded crest of the White Knights Council.', plane: 2, x: 175, z: 694, solid: false },
        { modelId: 'bookcase', name: 'Command archive', examine: 'Secret Kinshra intelligence.', plane: 2, x: 170, z: 691 },
        { modelId: 'candelabra_stand', name: 'Council candelabra', examine: 'Gilded five-candle stand.', plane: 2, x: 170, z: 699 },
        { modelId: 'candelabra_stand', name: 'Council candelabra', examine: 'Gilded five-candle stand.', plane: 2, x: 175, z: 699 },
        { modelId: 'dining_table_feast', name: 'War Council Table', examine: 'Where White Knight commanders convene.', plane: 2, x: 172, z: 702 },
        { modelId: 'chair', name: 'Council seat', examine: 'Reserved for senior commanders.', plane: 2, x: 170, z: 704 },
        { modelId: 'chair', name: 'Council seat', examine: 'Reserved for senior commanders.', plane: 2, x: 175, z: 704 },
        { modelId: 'armor_stand', name: 'Honour guard plate', examine: 'Polished to mirror sheen.', plane: 2, x: 175, z: 683 },
        { modelId: 'grandfather_clock', name: 'Council clock', examine: 'Tall mahogany timepiece.', plane: 2, x: 170, z: 683 },
        // P2 West Keep Rooftop Cannons (`osrs.world` f06-p2 — aimed West over moat & North over Castle Bridge!)
        { modelId: 'cannon', name: 'West Keep cannon', examine: 'Guards the western castle moat.', plane: 2, x: 170, z: 687, rotation: 2 },
        { modelId: 'cannon', name: 'North Gate cannon', examine: 'Watches over the White Knights bridge.', plane: 2, x: 175, z: 687, rotation: 3 },
        { modelId: 'crate', name: 'Cannonball supply', examine: 'Stacked cast-iron shot.', plane: 2, x: 170, z: 688 },
        { modelId: 'barrel', name: 'Powder cask', examine: 'Keep open flames away!', plane: 2, x: 175, z: 688 },
        // P2 East Wing War Room & Treasury (196..204, 682..705)
        { modelId: 'study_desk_scrolls', name: 'Strategy desk', examine: 'Fortification blueprints.', plane: 2, x: 198, z: 692 },
        { modelId: 'bookcase', name: 'War library', examine: 'Campaign records.', plane: 2, x: 203, z: 692 },
        { modelId: 'weapon_rack', name: 'Battlement weapons', examine: 'Ready for castle defence.', plane: 2, x: 197, z: 683 },
        { modelId: 'armor_stand', name: 'Commander plate', examine: 'Ceremonial white armour.', plane: 2, x: 203, z: 683 },
        { modelId: 'stronghold_chest', name: 'Royal war chest', examine: 'Pay chest for the Falador garrison.', plane: 2, x: 203, z: 702 },
        { modelId: 'table', name: 'Map table', examine: 'Charts of Asgarnia.', plane: 2, x: 199, z: 702 },
        { modelId: 'candelabra_stand', name: 'War room candelabra', examine: 'Warm golden torchlight.', plane: 2, x: 197, z: 699 },
        { modelId: 'rug_woven_oval', name: 'War room rug', examine: 'Royal blue wool rug.', plane: 2, x: 200, z: 697, solid: false },
        // P2 East Octagon Cannon Battlements (209, 694)
        { modelId: 'cannon', name: 'Castle cannon', examine: 'Defends the eastern ramparts.', plane: 2, x: 209, z: 694 },
        { modelId: 'barrel', name: 'Black powder keg', examine: 'Keep sparks away!', plane: 2, x: 207, z: 691 },
        { modelId: 'crate', name: 'Cannonball crate', examine: 'Heavy forged iron shot.', plane: 2, x: 211, z: 696 },
        { modelId: 'standing_brazier', name: 'Rampart brazier', examine: 'Watchfire lighting the battlements.', plane: 2, x: 211, z: 692 },
      ],
    });

    // Rich Sunlit Castle Inner Courtyard (177..195, 690..699) + Twin Bridge Knight Statues!
    wb.fillRect(0, 177, 690, 195, 699, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.CASTLE_FLAGSTONE, true);
    wb.addProp({ modelId: 'well', category: 'well', name: 'Courtyard well', examine: 'Fresh limestone spring water.', x: 186, z: 694, actions: ['Fill', 'Examine'] });
    for (const [fx, fz] of [[180, 692], [192, 692], [180, 697], [192, 697]]) {
      wb.addProp({ modelId: 'flowerbed_ring', name: 'Royal lily bed', examine: 'White and sapphire Falador lilies.', x: fx, z: fz, solid: false });
    }
    // Rich courtyard dressing (leaving center path & Squire (184,695) 100% open!)
    for (const [lx, lz] of [[178, 691], [194, 691], [178, 698], [194, 698]]) {
      wb.addProp({ modelId: 'standing_brazier', name: 'Courtyard brazier', examine: 'Warm wrought-iron fire bowl lighting the castle court.', x: lx, z: lz });
    }
    for (const [bx, bz] of [[182, 691], [190, 691], [182, 698], [190, 698]]) {
      wb.addProp({ modelId: 'bench', name: 'Courtyard bench', examine: 'Carved white marble garden bench.', x: bx, z: bz });
    }
    wb.addProp({ modelId: 'hedge', name: 'Courtyard hedge', examine: 'Crisply manicured royal boxwood.', x: 178, z: 696 });
    wb.addProp({ modelId: 'hedge', name: 'Courtyard hedge', examine: 'Crisply manicured royal boxwood.', x: 194, z: 696 });
    wb.addProp({ modelId: 'combat_dummy', name: 'Courtyard sparring dummy', examine: 'Where new squires train with wooden swords.', x: 179, z: 694 });
    wb.addProp({ modelId: 'potted_plant', name: 'Courtyard urn', examine: 'Limestone planter.', x: 184, z: 691 });
    wb.addProp({ modelId: 'potted_plant', name: 'Courtyard urn', examine: 'Limestone planter.', x: 188, z: 691 });
    wb.addProp({ modelId: 'barrel', name: 'Courtyard water cask', examine: 'Fresh spring water for passing knights.', x: 194, z: 693 });
    wb.addProp({ modelId: 'crate', name: 'Supply crate', examine: 'Deliveries for the castle kitchen.', x: 193, z: 695 });
    // Twin White Knight statues on symmetrical dry white-limestone plinths flanking the north approach to White Knights' Castle Bridge!
    wb.fillRect(0, 174, 669, 175, 670, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.WHITE_LIMESTONE, false);
    wb.fillRect(0, 181, 669, 182, 670, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.WHITE_LIMESTONE, false);
    wb.addProp({ modelId: 'statue_knight', name: 'White Knight statue', examine: 'Carved marble champion flanking the bridge.', x: 174, z: 669, rotation: 2 });
    wb.addProp({ modelId: 'statue_knight', name: 'White Knight statue', examine: 'Carved marble champion flanking the bridge.', x: 181, z: 669, rotation: 2 });
    // Block solid footing tiles under exterior Castle North-Gate turrets (174.5,681) & (180.5,681) so ZERO NPCs/players clip inside!
    for (const [tx, tz] of [[174, 681], [175, 681], [180, 681], [181, 681]]) {
      wb.collision[tz * WORLD_SIZE + tx] |= CollisionFlag.OBJECT_SOLID | CollisionFlag.PROJECTILE_BLOCK;
      wb.occupiedPropTiles[tz * WORLD_SIZE + tx] = 1;
    }
    // Flush castle north-gate wall banners (replaced old floating over-moat banners!)
    wb.addProp({ modelId: 'banner_falador', name: 'Castle gate banner', examine: 'Starburst heraldry of the White Knights.', x: 176, z: 681, solid: false });
    wb.addProp({ modelId: 'banner_falador', name: 'Castle gate banner', examine: 'Starburst heraldry of the White Knights.', x: 179, z: 681, solid: false });

    // =========================================================================
    // 5. FALADOR SQUARE FOUNTAIN & CIVIC PROPS
    // =========================================================================
    wb.addProp({
      modelId: 'falador_knight_fountain', category: 'fountain', name: 'Falador Knight Fountain',
      examine: 'An ornate limestone fountain crowned by a White Knight.',
      x: 183, z: 662, actions: ['Fill', 'Examine'],
    });
    wb.addProp({ modelId: 'bench', name: 'Limestone bench', examine: 'Rest in Falador Square.', x: 180, z: 666 });
    wb.addProp({ modelId: 'bench', name: 'Limestone bench', examine: 'Rest in Falador Square.', x: 188, z: 666 });
    wb.addProp({ modelId: 'lamp_post', name: 'Falador lamp', examine: 'Warm wrought-iron street lantern.', x: 180, z: 659 });
    wb.addProp({ modelId: 'lamp_post', name: 'Falador lamp', examine: 'Warm wrought-iron street lantern.', x: 190, z: 659 });
    wb.addProp({ modelId: 'signpost', name: 'Falador Signpost', examine: 'North: Dwarven Mine | East: Park & Party Room | South: Castle & Port Sarim.', x: 181, z: 656 });

    // =========================================================================
    // 6. ALL 25 COZY AUTHENTIC FALADOR BUILDINGS (Deep Russet-Terracotta Roofs & Ivory Stone — `osrs.world` c02/c03!)
    // =========================================================================
    const fallyRoof = '#7E3E2A';
    const fallyWall = '#E6E1D3';

    // [1] Hairdresser's Salon (cozy 7x7 notched: 152..158, 644..650 + barber_pole!)
    wb.buildCompositeStructure({
      name: "Falador Hairdresser's Salon",
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 152, maxX: 158, minZ: 644, maxZ: 650 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 158, z: 647, edge: 'E' }],
      props: [
        { modelId: 'chair', name: 'Barber chair', examine: 'Sit here for a fresh trim.', x: 154, z: 646 },
        { modelId: 'chair', name: 'Barber chair', examine: 'Sit here for a fresh trim.', x: 154, z: 649 },
        { modelId: 'shop_counter_wood', name: 'Salon counter', examine: 'Scissors, combs and dyes.', x: 153, z: 645 },
        { modelId: 'wardrobe', name: 'Style cabinet', examine: 'Hair tonic and linen towels.', x: 157, z: 645 },
        { modelId: 'candelabra_stand', name: 'Salon candelabra', examine: 'Bright warm mirror lighting.', x: 157, z: 649 },
        { modelId: 'potted_plant', name: 'Salon fern', examine: 'Freshly misted parlor fern.', x: 153, z: 649 },
        { modelId: 'rug_woven_oval', name: 'Salon rug', examine: 'Neatly brushed floor rug.', x: 156, z: 647, solid: false },
      ],
    });
    wb.addProp({ modelId: 'barber_pole', name: 'Barber pole', examine: 'Red-and-white striped sign of the Falador Hairdresser.', x: 159, z: 648 });

    // [2] West Smithing House (cozy 6x5: 157..162, 638..642)
    wb.buildCompositeStructure({
      name: 'West Falador Workshop',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 157, maxX: 162, minZ: 638, maxZ: 642 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 160, z: 642, edge: 'S' }],
      props: [
        { modelId: 'anvil', category: 'anvil', name: 'Anvil', examine: 'A sturdy Falador anvil.', x: 158, z: 639, actions: ['Smith', 'Examine'] },
        { modelId: 'forge_bellows', name: 'Smithing bellows', examine: 'Fans the workshop coals.', x: 160, z: 639 },
        { modelId: 'crate', name: 'Ore crate', examine: 'Packed with iron ingots.', x: 161, z: 639 },
        { modelId: 'barrel', name: 'Quench barrel', examine: 'Cools glowing blades.', x: 158, z: 641 },
        { modelId: 'weapon_rack', name: 'Tool rack', examine: 'Hammers, tongs and moulds.', x: 161, z: 641 },
      ],
    });

    // [3] North-West Guardhouse (cozy 6x5: 166..171, 638..642)
    wb.buildCompositeStructure({
      name: 'North-West Guardhouse',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 166, maxX: 171, minZ: 638, maxZ: 642 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ x: 169, z: 642, edge: 'S' }],
      props: [
        { modelId: 'weapon_rack', name: 'Guard halberds', examine: 'Issued to Falador watchmen.', x: 167, z: 639 },
        { modelId: 'table', name: 'Watch desk', examine: 'Duty roster.', x: 170, z: 639 },
        { modelId: 'armor_stand', name: 'Guard chainmail', examine: 'Polished Falador mail.', x: 167, z: 641 },
        { modelId: 'candelabra_stand', name: 'Guardhouse light', examine: 'Warm lantern light.', x: 170, z: 641 },
        { modelId: 'rug_woven_oval', name: 'Watchhouse rug', examine: 'Woven wool runner.', x: 169, z: 640, solid: false },
      ],
    });

    // [4] Cassie's Shield Shop (cozy 6x6: 174..179, 642..647)
    wb.buildCompositeStructure({
      name: "Cassie's Shield Shop",
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 174, maxX: 179, minZ: 642, maxZ: 647 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 177, z: 647, edge: 'S' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Shield counter', examine: 'Wooden to steel shields on sale.', x: 176, z: 643 },
        { modelId: 'armor_stand', name: 'Display armour', examine: 'Steel kiteshield display.', x: 175, z: 646 },
        { modelId: 'weapon_rack', name: 'Shield rack', examine: 'Oak, iron and mithril bucklers.', x: 178, z: 643 },
        { modelId: 'crate', name: 'Shield shipment', examine: 'Freshly forged square shields.', x: 175, z: 643 },
        { modelId: 'candelabra_stand', name: 'Shop candelabra', examine: 'Brightens the polished shields.', x: 178, z: 646 },
        { modelId: 'rug_woven_oval', name: 'Shop rug', examine: 'Crisp Falador blue rug.', x: 177, z: 645, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_shield', name: 'Shield Shop sign', examine: "Cassie's Shield Shop.", x: 178, z: 648, solid: false });

    // [5] North Guard Barracks (cozy 6x6: 186..191, 641..646)
    wb.buildCompositeStructure({
      name: 'Falador North Barracks',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 186, maxX: 191, minZ: 641, maxZ: 646 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ x: 189, z: 646, edge: 'S' }],
      props: [
        { modelId: 'combat_dummy', name: 'Training dummy', examine: 'Battered by Falador guards.', x: 187, z: 642 },
        { modelId: 'weapon_rack', name: 'Spear rack', examine: 'Well-oiled iron spears.', x: 190, z: 642 },
        { modelId: 'table', name: 'Mess table', examine: 'Mugs and bread crumbs.', x: 190, z: 645 },
        { modelId: 'bed_medieval', name: 'Guard cot', examine: 'Neatly folded barracks cot.', x: 187, z: 645 },
        { modelId: 'candelabra_stand', name: 'Barracks light', examine: 'Warm iron candelabra.', x: 190, z: 643 },
        { modelId: 'rug_woven_oval', name: 'Barracks rug', examine: 'Worn wool mat.', x: 189, z: 644, solid: false },
      ],
    });

    // [6] Flynn's Mace Market (cozy 6x6: 196..201, 642..647)
    wb.buildCompositeStructure({
      name: "Flynn's Mace Market",
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 196, maxX: 201, minZ: 642, maxZ: 647 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 199, z: 647, edge: 'S' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Mace counter', examine: 'Bronze through adamant maces.', x: 198, z: 643 },
        { modelId: 'weapon_rack', name: 'Mace rack', examine: 'Heavy flanged maces.', x: 200, z: 646 },
        { modelId: 'shop_shelves_stocked', name: 'Weaponry shelves', examine: 'Spiked warhammers and maces.', x: 197, z: 643 },
        { modelId: 'crate', name: 'Iron crate', examine: 'Mace heads awaiting shafts.', x: 197, z: 646 },
        { modelId: 'candelabra_stand', name: 'Market candelabra', examine: 'Warm shop lighting.', x: 200, z: 643 },
        { modelId: 'rug_woven_oval', name: 'Shop rug', examine: 'Woven entry rug.', x: 199, z: 645, solid: false },
      ],
    });

    // [7] Falador West Bank (notched L-shaped bank: 152..161, 656..671 — Rich Lobby + Vault!)
    wb.buildCompositeStructure({
      name: 'Falador West Bank',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{
        plane: 0,
        shapes: [
          { minX: 152, maxX: 161, minZ: 656, maxZ: 662 },
          { minX: 156, maxX: 161, minZ: 663, maxZ: 671 },
        ],
        floorOverlay: TileOverlay.WHITE_LIMESTONE,
        floorPatches: [{ minX: 156, maxX: 160, minZ: 657, maxZ: 669, overlay: TileOverlay.BLUE_CARPET }],
      }],
      roofParts: [
        { minX: 152, maxX: 161, minZ: 656, maxZ: 662, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: fallyRoof },
        { minX: 156, maxX: 161, minZ: 663, maxZ: 671, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: fallyRoof },
      ],
      doors: [
        { x: 158, z: 656, edge: 'N' },
        { x: 161, z: 660, edge: 'E' },
        { x: 161, z: 667, edge: 'E' },
      ],
      props: [
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Access your Bank of Gielinor vault.', x: 154, z: 658, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Access your Bank of Gielinor vault.', x: 154, z: 660, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Access your Bank of Gielinor vault.', x: 158, z: 666, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Access your Bank of Gielinor vault.', x: 158, z: 668, rotation: 1, actions: ['Bank', 'Examine'] },
        { modelId: 'stronghold_chest', name: 'Bank bullion chest', examine: 'Brimming with Falador gold.', x: 153, z: 657 },
        { modelId: 'stronghold_chest', name: 'Bank bullion chest', examine: 'Heavy iron-banded treasury chest.', x: 153, z: 661 },
        { modelId: 'stronghold_chest', name: 'Vault safebox', examine: 'Customer strongboxes.', x: 157, z: 670 },
        { modelId: 'study_desk_scrolls', name: 'Ledger desk', examine: 'Banker accounting books.', x: 157, z: 664 },
        { modelId: 'bookcase', name: 'Bank archive', examine: 'Deeds and bullion ledgers.', x: 156, z: 657 },
        { modelId: 'candelabra_stand', name: 'Bank candelabra', examine: 'Polished brass candle stand.', x: 160, z: 658 },
        { modelId: 'candelabra_stand', name: 'Bank candelabra', examine: 'Polished brass candle stand.', x: 160, z: 664 },
        { modelId: 'candelabra_stand', name: 'Bank candelabra', examine: 'Polished brass candle stand.', x: 160, z: 669 },
        { modelId: 'bench', name: 'Waiting bench', examine: 'Customer seating.', x: 159, z: 662 },
        { modelId: 'potted_plant', name: 'Bank fern', examine: 'Decorates the bank lobby.', x: 160, z: 657 },
        { modelId: 'potted_plant', name: 'Bank fern', examine: 'Decorates the bank lobby.', x: 160, z: 670 },
      ],
    });

    // [8] Rising Sun Inn (notched L-shaped 2F pub: 166..174, 655..664 w/ central oak pub bar!)
    wb.buildCompositeStructure({
      name: 'Rising Sun Inn',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [
        {
          plane: 0,
          shapes: [
            { minX: 166, maxX: 174, minZ: 656, maxZ: 664 },
            { minX: 168, maxX: 174, minZ: 655, maxZ: 656 },
          ],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 168, maxX: 173, minZ: 657, maxZ: 662, overlay: TileOverlay.RED_CARPET }],
        },
        {
          plane: 1,
          shapes: [{ minX: 166, maxX: 174, minZ: 656, maxZ: 664 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
        },
      ],
      doors: [
        { plane: 0, x: 170, z: 655, edge: 'N' },
        { plane: 0, x: 174, z: 660, edge: 'E' },
      ],
      partitions: [
        { plane: 1, axis: 'V', fixed: 170, from: 656, to: 664, edge: 'E', gaps: [{ at: 660, kind: 'door_wood' }] },
      ],
      props: [
        { modelId: 'bar_counter', name: 'Rising Sun Bar', examine: 'Asgarnian Ale, Dwarven Stout & Wizard Mind Bomb on tap!', x: 169, z: 658 },
        { modelId: 'bar_counter', name: 'Rising Sun Bar', examine: 'Polished oak pub counter.', x: 169, z: 660 },
        { modelId: 'beer_keg', name: 'Asgarnian Ale keg', examine: 'Freshly tapped Falador ale.', x: 167, z: 657 },
        { modelId: 'beer_keg', name: 'Dwarven Stout keg', examine: 'Dark dwarven brew.', x: 171, z: 656 },
        { modelId: 'fireplace', name: 'Tavern hearth', examine: 'Crackling inn fire.', x: 166, z: 660 },
        { modelId: 'table', name: 'Pub table', examine: 'Tankards and coasters.', x: 167, z: 663 },
        { modelId: 'table', name: 'Pub table', examine: 'Tankards and coasters.', x: 172, z: 663 },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Inn stairs', examine: 'Leads up to the inn bedrooms.',
          plane: 0, x: 173, z: 657, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 173, fromZ: 657, upDest: { plane: 1, x: 172, z: 657 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Inn stairs', examine: 'Descends to the taproom.',
          plane: 1, x: 173, z: 657, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 173, fromZ: 657, downDest: { plane: 0, x: 172, z: 657 } },
        },
        { modelId: 'bed_medieval', name: 'Guest bed', examine: 'Soft feather mattress.', plane: 1, x: 167, z: 658 },
        { modelId: 'bed_medieval', name: 'Guest bed', examine: 'Soft feather mattress.', plane: 1, x: 167, z: 662 },
        { modelId: 'wardrobe', name: 'Guest wardrobe', examine: 'Stores traveller cloaks.', plane: 1, x: 173, z: 662 },
        { modelId: 'bed_medieval', name: 'Traveller bed', examine: 'Clean white Falador linens.', plane: 1, x: 172, z: 659 },
        { modelId: 'table', name: 'Inn bedside table', examine: 'Pitcher of water and candlestick.', plane: 1, x: 172, z: 663 },
        { modelId: 'chair', name: 'Guest chair', examine: 'Carved oak chair.', plane: 1, x: 169, z: 660 },
        { modelId: 'candelabra_stand', name: 'Upstairs candelabra', examine: 'Warm golden inn hallway glow.', plane: 1, x: 171, z: 657 },
        { modelId: 'rug_woven_oval', name: 'Guestroom rug', examine: 'Plush crimson wool rug.', plane: 1, x: 168, z: 660, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_inn', name: 'Rising Sun Inn sign', examine: 'The famous Rising Sun Inn of Falador.', x: 172, z: 654, solid: false });

    // [9] Falador General Store (cozy 7x6: 186..192, 654..659)
    wb.buildCompositeStructure({
      name: 'Falador General Store',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 186, maxX: 192, minZ: 654, maxZ: 659 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 189, z: 659, edge: 'S' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'General Store counter', examine: 'Everyday adventuring supplies.', x: 188, z: 655 },
        { modelId: 'shop_shelves_stocked', name: 'Supply shelves', examine: 'Pots, jugs, tinderboxes and ropes.', x: 191, z: 655 },
        { modelId: 'barrel', name: 'Apple barrel', examine: 'Fresh Asgarnian apples.', x: 187, z: 658 },
        { modelId: 'crate', name: 'Provisions crate', examine: 'Tools and lanterns.', x: 191, z: 658 },
        { modelId: 'candelabra_stand', name: 'Store candelabra', examine: 'Brightens the general store.', x: 187, z: 655 },
        { modelId: 'rug_woven_oval', name: 'Store rug', examine: 'Welcomes weary travellers.', x: 189, z: 657, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_general', name: 'General Store sign', examine: 'Falador General Store.', x: 191, z: 660, solid: false });

    // [10] Falador Furnace / Smelter (cozy 6x6: 197..202, 657..662)
    wb.buildCompositeStructure({
      name: 'Falador Furnace',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 197, maxX: 202, minZ: 657, maxZ: 662 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 197, z: 660, edge: 'W' }, { x: 200, z: 662, edge: 'S' }],
      props: [
        { modelId: 'furnace', category: 'furnace', name: 'Furnace', examine: 'Roaring white-hot Falador smelting furnace.', x: 199, z: 658, actions: ['Smelt', 'Examine'] },
        { modelId: 'anvil', category: 'anvil', name: 'Anvil', examine: 'Heavy iron smithing anvil.', x: 198, z: 661, actions: ['Smith', 'Examine'] },
        { modelId: 'forge_bellows', name: 'Smelter bellows', examine: 'Feeds the furnace blast.', x: 201, z: 658 },
        { modelId: 'barrel', name: 'Water quench barrel', examine: 'Hisses when hot steel dips in.', x: 201, z: 661 },
        { modelId: 'flour_sacks', name: 'Coal sacks', examine: 'Fine Dwarven Mine coal.', x: 198, z: 658 },
      ],
    });

    // [11] Falador Park — Wyson's Gardener Shed (cozy 5x5: 218..222, 649..653) + Park Gardens & Mole Hills!
    wb.buildCompositeStructure({
      name: "Wyson's Gardener Shed",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'thatch_gable', roofColor: '#9C8244', wallColor: '#DFDAC8',
      floors: [{ plane: 0, shapes: [{ minX: 218, maxX: 222, minZ: 649, maxZ: 653 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 220, z: 653, edge: 'S' }],
      props: [
        { modelId: 'table', name: 'Potting bench', examine: 'Woad leaves and flower seeds.', x: 219, z: 650 },
        { modelId: 'crate', name: 'Seed crate', examine: 'Packed with woad leaf bundles.', x: 221, z: 650 },
        { modelId: 'barrel', name: 'Compost barrel', examine: 'Rich Falador garden mulch.', x: 219, z: 652 },
        { modelId: 'potted_plant', name: 'Woad seedling', examine: 'Bright blue dye blooms.', x: 221, z: 651 },
      ],
    });
    for (let hx = 204; hx <= 244; hx += 3) {
      if (Math.abs(hx - 224) > 3) wb.addProp({ modelId: 'hedge', name: 'Park hedge', examine: 'Trimmed royal Falador hedge.', x: hx, z: 643 });
      if (Math.abs(hx - 224) > 3) wb.addProp({ modelId: 'hedge', name: 'Park hedge', examine: 'Trimmed royal Falador hedge.', x: hx, z: 664 });
    }
    for (const [fx, fz] of [[208, 648], [212, 660], [226, 659], [242, 658], [216, 648], [222, 646], [233, 661]]) {
      wb.addProp({ modelId: 'flowerbed_ring', name: 'Falador rose bed', examine: 'Manicured royal park blooms.', x: fx, z: fz, solid: false });
    }
    wb.addProp({ modelId: 'bee_swarm_flowers', name: 'Park wildflowers', examine: 'Bumblebees hover gently over the blooms.', x: 214, z: 657, solid: false });
    wb.addProp({ modelId: 'statue_knight', name: 'Park hero statue', examine: 'Tribute to the founders of Falador.', x: 223, z: 657 });
    wb.addProp({ modelId: 'bench', name: 'Park bench', examine: 'Overlooks Falador Park pond.', x: 228, z: 655 });
    wb.addProp({ modelId: 'bench', name: 'Park bench', examine: 'Shaded garden seating.', x: 210, z: 654 });
    for (const hill of FALADOR_MOLE_HILLS) {
      wb.addProp({
        modelId: 'mole_hill',
        name: 'Mole hill',
        examine: 'A freshly dug mound from the Giant Mole below! Dig here with a spade to enter.',
        plane: hill.plane,
        x: hill.x,
        z: hill.z,
        solid: false,
        actions: ['Look-inside', 'Examine'],
        questTag: 'falador_mole_hill',
      });
    }
    wb.addProp({ modelId: 'lily_pad', name: 'Water lily', examine: 'Floating gently on Falador Park pond.', x: 234, z: 651, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Pond reeds', examine: 'Swaying cattail reeds.', x: 230, z: 652, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Pond reeds', examine: 'Swaying cattail reeds.', x: 240, z: 650, solid: false });

    // [12] Falador Party Room (Notched 18x12 2F Crenellated White-Stone Hall — `osrs.world` c03!)
    wb.buildCompositeStructure({
      name: 'Falador Party Room',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'battlement', roofColor: '#DFDAC8', wallColor: fallyWall,
      floors: [
        {
          plane: 0,
          shapes: [
            { minX: 261, maxX: 274, minZ: 647, maxZ: 658 }, // Main continuous checkered dance hall
            { minX: 259, maxX: 276, minZ: 649, maxZ: 656 }, // East-West side bays (notched corners!)
          ],
          floorOverlay: TileOverlay.CHECKER_MARBLE,
        },
        {
          plane: 1,
          shapes: [
            { minX: 261, maxX: 274, minZ: 647, maxZ: 658 },
            { minX: 259, maxX: 276, minZ: 649, maxZ: 656 },
          ],
          cutouts: [{ minX: 263, maxX: 272, minZ: 650, maxZ: 655 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
        },
      ],
      doors: [
        { plane: 0, x: 259, z: 652, edge: 'W', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 259, z: 653, edge: 'W', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 268, z: 658, edge: 'S' },
      ],
      partitions: [
        // Iconic P1 hollow central mezzanine wooden viewing balcony railings (`osrs.world` f07-p1!)
        { plane: 1, axis: 'H', fixed: 649, from: 263, to: 272, edge: 'S', wallKind: 'wall_fence' },
        { plane: 1, axis: 'H', fixed: 656, from: 263, to: 272, edge: 'N', wallKind: 'wall_fence' },
        { plane: 1, axis: 'V', fixed: 262, from: 650, to: 655, edge: 'E', wallKind: 'wall_fence' },
        { plane: 1, axis: 'V', fixed: 273, from: 650, to: 655, edge: 'W', wallKind: 'wall_fence' },
      ],
      props: [
        {
          modelId: 'falador_party_chest', category: 'bank_chest', name: 'Party Drop Chest',
          examine: 'Drop treasure for a grand Falador balloon party!',
          plane: 0, x: 268, z: 649, actions: ['Deposit', 'Examine'],
        },
        // Iconic central Party Room Knight-Dance stage table in front of Drop Chest (`osrs.world` i03b!)
        { modelId: 'dining_table_feast', name: 'Party Dance Table', examine: 'Where the Falador Knights perform their famous dance!', plane: 0, x: 266, z: 651 },
        { modelId: 'dining_table_feast', name: 'Party Dance Table', examine: 'Where the Falador Knights perform their famous dance!', plane: 0, x: 268, z: 651 },
        { modelId: 'banner_falador', name: 'Party banner', examine: 'Festive royal Falador drapery.', plane: 0, x: 264, z: 648, solid: false },
        { modelId: 'banner_falador', name: 'Party banner', examine: 'Festive royal Falador drapery.', plane: 0, x: 271, z: 648, solid: false },
        { modelId: 'candelabra_stand', name: 'Party candelabra', examine: 'Festive gilded candle stand.', plane: 0, x: 262, z: 648 },
        { modelId: 'candelabra_stand', name: 'Party candelabra', examine: 'Festive gilded candle stand.', plane: 0, x: 273, z: 648 },
        { modelId: 'candelabra_stand', name: 'Party candelabra', examine: 'Festive gilded candle stand.', plane: 0, x: 260, z: 655 },
        { modelId: 'candelabra_stand', name: 'Party candelabra', examine: 'Festive gilded candle stand.', plane: 0, x: 275, z: 655 },
        { modelId: 'dining_table_feast', name: 'Banquet table', examine: 'Cakes, pies and party hats!', plane: 0, x: 262, z: 657 },
        { modelId: 'dining_table_feast', name: 'Banquet table', examine: 'Party refreshments.', plane: 0, x: 272, z: 657 },
        { modelId: 'bench', name: 'Party bench', examine: 'Watch the Knight Dance.', plane: 0, x: 265, z: 657 },
        { modelId: 'bench', name: 'Party bench', examine: 'Watch the Knight Dance.', plane: 0, x: 270, z: 657 },
        { modelId: 'beer_keg', name: 'Party cider cask', examine: 'Free cider for partygoers.', plane: 0, x: 275, z: 650 },
        { modelId: 'beer_keg', name: 'Party ale cask', examine: 'Frothy Asgarnian ale.', plane: 0, x: 275, z: 652 },
        { modelId: 'potted_plant', name: 'Festive planter', examine: 'Trimmed royal laurel.', plane: 0, x: 260, z: 650 },
        { modelId: 'potted_plant', name: 'Festive planter', examine: 'Trimmed royal laurel.', plane: 0, x: 275, z: 656 },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Mezzanine stairs', examine: 'Leads up to the Party Room balcony.',
          plane: 0, x: 261, z: 649, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 261, fromZ: 649, upDest: { plane: 1, x: 262, z: 649 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Mezzanine stairs', examine: 'Leads back down to the dance floor.',
          plane: 1, x: 261, z: 649, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 261, fromZ: 649, downDest: { plane: 0, x: 262, z: 649 } },
        },
        { modelId: 'bar_counter', name: 'Balcony bar', examine: 'Upstairs party refreshments.', plane: 1, x: 274, z: 652 },
        { modelId: 'beer_keg', name: 'Party keg', examine: 'Chilled cider and ale.', plane: 1, x: 275, z: 650 },
        { modelId: 'barrel', name: 'Reserve cask', examine: 'More party refreshments.', plane: 1, x: 275, z: 655 },
        { modelId: 'dining_table_feast', name: 'Balcony feast table', examine: 'Great view of the balloons!', plane: 1, x: 266, z: 657 },
        { modelId: 'dining_table_feast', name: 'North balcony banquet', examine: 'Overlooks the Party Drop Chest.', plane: 1, x: 265, z: 648 },
        { modelId: 'dining_table_feast', name: 'North balcony banquet', examine: 'Overlooks the Party Drop Chest.', plane: 1, x: 269, z: 648 },
        { modelId: 'chair', name: 'Balcony seat', examine: 'Front-row party seat.', plane: 1, x: 264, z: 657 },
        { modelId: 'chair', name: 'Balcony seat', examine: 'Front-row party seat.', plane: 1, x: 270, z: 657 },
        { modelId: 'bench', name: 'West balcony bench', examine: 'Cozy wooden viewing bench.', plane: 1, x: 260, z: 653 },
        { modelId: 'candelabra_stand', name: 'Balcony candelabra', examine: 'Warm golden balcony glow.', plane: 1, x: 262, z: 657 },
        { modelId: 'candelabra_stand', name: 'Balcony candelabra', examine: 'Warm golden balcony glow.', plane: 1, x: 273, z: 657 },
        { modelId: 'bookcase', name: 'Songbook shelf', examine: 'Lyrics to Knightly Dances.', plane: 1, x: 273, z: 648 },
      ],
    });

    // [13] Estate Agent (cozy notched 7x6: 255..261, 665..670)
    wb.buildCompositeStructure({
      name: 'Falador Estate Agent',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 255, maxX: 261, minZ: 665, maxZ: 670 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 255, z: 668, edge: 'W' }],
      props: [
        { modelId: 'study_desk_scrolls', name: 'Deed desk', examine: 'House deeds for Rimmington and beyond.', x: 259, z: 666 },
        { modelId: 'bookcase', name: 'Property ledger', examine: 'Blueprints of Gielinor estates.', x: 260, z: 669 },
        { modelId: 'chair', name: 'Client chair', examine: 'Sit while picking your house style.', x: 257, z: 666 },
        { modelId: 'candelabra_stand', name: 'Office candelabra', examine: 'Lights the house blueprints.', x: 256, z: 666 },
        { modelId: 'potted_plant', name: 'Estate fern', examine: 'Tidy office plant.', x: 256, z: 669 },
        { modelId: 'rug_woven_oval', name: 'Office rug', examine: 'Crisp blue-trimmed rug.', x: 258, z: 668, solid: false },
      ],
    });

    // [14] Herquin's Gems (cozy 7x7: 269..275, 666..672)
    wb.buildCompositeStructure({
      name: "Herquin's Gems",
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 269, maxX: 275, minZ: 666, maxZ: 672 }], floorOverlay: TileOverlay.WHITE_LIMESTONE }],
      doors: [{ x: 269, z: 669, edge: 'W' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Gem counter', examine: 'Uncut sapphires, emeralds, rubies & diamonds.', x: 273, z: 668 },
        { modelId: 'shop_shelves_stocked', name: 'Jewellery display', examine: 'Sparkling cut gemstones.', x: 274, z: 671 },
        { modelId: 'stronghold_chest', name: 'Gem vault', examine: 'Secured dragonstones and diamonds.', x: 270, z: 667 },
        { modelId: 'table', name: 'Jeweller bench', examine: 'Chisels and magnifying lenses.', x: 270, z: 671 },
        { modelId: 'candelabra_stand', name: 'Jeweller candelabra', examine: 'Makes the gems glitter.', x: 274, z: 667 },
        { modelId: 'rug_woven_oval', name: 'Showroom rug', examine: 'Velvet-trimmed floor rug.', x: 271, z: 669, solid: false },
      ],
    });

    // [15] Falador East Bank (L-shaped: 227..242, 668..678 — Rich Lobby + Vault!)
    wb.buildCompositeStructure({
      name: 'Falador East Bank',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{
        plane: 0,
        shapes: [
          { minX: 227, maxX: 242, minZ: 668, maxZ: 674 },
          { minX: 227, maxX: 234, minZ: 675, maxZ: 678 },
        ],
        floorOverlay: TileOverlay.WHITE_LIMESTONE,
        floorPatches: [{ minX: 229, maxX: 240, minZ: 672, maxZ: 673, overlay: TileOverlay.BLUE_CARPET }],
      }],
      roofParts: [
        { minX: 227, maxX: 242, minZ: 668, maxZ: 674, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: fallyRoof },
        { minX: 227, maxX: 234, minZ: 675, maxZ: 678, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: fallyRoof },
      ],
      doors: [
        { x: 235, z: 668, edge: 'N' },
        { x: 242, z: 672, edge: 'E' },
        { x: 230, z: 678, edge: 'S' },
      ],
      props: [
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Gielinor — Falador East.', x: 231, z: 671, rotation: 2, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Gielinor — Falador East.', x: 234, z: 671, rotation: 2, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Gielinor — Falador East.', x: 237, z: 671, rotation: 2, actions: ['Bank', 'Examine'] },
        { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Gielinor — Falador East.', x: 240, z: 671, rotation: 2, actions: ['Bank', 'Examine'] },
        { modelId: 'stronghold_chest', name: 'Treasury chest', examine: 'Heavy iron bullion vault.', x: 228, z: 670 },
        { modelId: 'stronghold_chest', name: 'Treasury chest', examine: 'Falador Merchant Guild deposits.', x: 228, z: 676 },
        { modelId: 'study_desk_scrolls', name: 'Head Teller desk', examine: 'Trade ledgers and deposit slips.', x: 232, z: 669 },
        { modelId: 'bookcase', name: 'Vault records', examine: 'Account registers.', x: 239, z: 669 },
        { modelId: 'bench', name: 'Lobby bench', examine: 'Wait your turn for a banker.', x: 233, z: 676 },
        { modelId: 'candelabra_stand', name: 'Bank candelabra', examine: 'Polished gilded candle stand.', x: 228, z: 673 },
        { modelId: 'candelabra_stand', name: 'Bank candelabra', examine: 'Polished gilded candle stand.', x: 241, z: 673 },
        { modelId: 'candelabra_stand', name: 'Bank candelabra', examine: 'Polished gilded candle stand.', x: 233, z: 674 },
        { modelId: 'table', name: 'Coin counting table', examine: 'Brass scales and coin trays.', x: 236, z: 669 },
        { modelId: 'crate', name: 'Minting crates', examine: 'Sealed royal Falador gold bars.', x: 229, z: 677 },
        { modelId: 'rug_woven_oval', name: 'Bank vault rug', examine: 'Heavy royal blue vault runner.', x: 231, z: 675, solid: false },
        { modelId: 'potted_plant', name: 'Bank planter', examine: 'Crisp indoor foliage.', x: 228, z: 669 },
        { modelId: 'potted_plant', name: 'Bank planter', examine: 'Crisp indoor foliage.', x: 241, z: 669 },
      ],
    });

    // [15b] Mining Guild Surface Entrance Shack (cozy 4x4 beside East Bank -> Mining Guild Ladder!)
    wb.buildCompositeStructure({
      name: 'Mining Guild Entrance',
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: '#585652', wallColor: '#8B8780',
      floors: [{ plane: 0, shapes: [{ minX: 243, maxX: 246, minZ: 672, maxZ: 676 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 244, z: 676, edge: 'S' }],
      props: [
        {
          modelId: 'ladder', category: 'ladder', name: 'Mining Guild Ladder',
          examine: 'Descends directly into the Level-60 Mining Guild!',
          x: 244, z: 674, actions: ['Climb-down', 'Examine'],
          transition: {
            kind: 'ladder_down', fromPlane: 0, fromX: 244, fromZ: 674,
            portalDest: DUNGEON_PORTALS.dwarvenMine.miningGuildEntry,
          },
        },
        { modelId: 'crate', name: 'Miner ore crate', examine: 'Coal and mithril samples.', x: 246, z: 673 },
        { modelId: 'barrel', name: 'Pickaxe barrel', examine: 'Spare dwarven picks.', x: 243, z: 673 },
        { modelId: 'standing_brazier', name: 'Shaft brazier', examine: 'Lights the mining entrance.', x: 246, z: 675 },
      ],
    });

    // [16] East Residential Cottage (cozy 6x5: 250..255, 675..679)
    wb.buildCompositeStructure({
      name: 'Falador East Cottage',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 250, maxX: 255, minZ: 675, maxZ: 679 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 252, z: 679, edge: 'S' }],
      props: [
        { modelId: 'fireplace', name: 'Hearth', examine: 'Warm cottage fire.', x: 251, z: 676 },
        { modelId: 'table', name: 'Dining table', examine: 'Neat Falador home.', x: 254, z: 677 },
        { modelId: 'bed_medieval', name: 'Cottage bed', examine: 'Quilted feather bed.', x: 253, z: 676 },
        { modelId: 'chair', name: 'Wooden chair', examine: 'Cozy oak seat.', x: 254, z: 678 },
        { modelId: 'rug_woven_oval', name: 'Cottage rug', examine: 'Braided hearth rug.', x: 252, z: 677, solid: false },
      ],
    });

    // [17] East Spinning House (cozy 7x5: 265..271, 676..680)
    wb.buildCompositeStructure({
      name: 'Falador Spinning House',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 265, maxX: 271, minZ: 676, maxZ: 680 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 268, z: 680, edge: 'S' }],
      props: [
        { modelId: 'spinning_wheel', category: 'spinning_wheel', name: 'Spinning wheel', examine: 'Spin wool or flax into thread.', x: 266, z: 678, actions: ['Spin', 'Examine'] },
        { modelId: 'shop_shelves_stocked', name: 'Cloth shelves', examine: 'Bolts of dyed Falador wool.', x: 270, z: 677 },
        { modelId: 'flour_sacks', name: 'Wool sacks', examine: 'Freshly sheared fleece.', x: 266, z: 677 },
        { modelId: 'table', name: 'Tailor table', examine: 'Shears, needles and linen.', x: 270, z: 679 },
        { modelId: 'candelabra_stand', name: 'Workshop light', examine: 'Warm weaving light.', x: 268, z: 677 },
        { modelId: 'rug_woven_oval', name: 'Woven rug', examine: 'Hand-spun Falador wool.', x: 268, z: 679, solid: false },
      ],
    });

    // [18] Wayne's Chains & Armoury Courtyard (L-shaped: 227..245, 685..700 — Partitioned Showroom + Forge!)
    wb.buildCompositeStructure({
      name: "Wayne's Chains",
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{
        plane: 0,
        shapes: [
          { minX: 227, maxX: 245, minZ: 685, maxZ: 691 },
          { minX: 227, maxX: 233, minZ: 692, maxZ: 700 },
        ],
        floorOverlay: TileOverlay.COBBLESTONE,
        floorPatches: [{ minX: 229, maxX: 238, minZ: 687, maxZ: 690, overlay: TileOverlay.TIMBER_PLANK }],
      }],
      roofParts: [
        { minX: 227, maxX: 245, minZ: 685, maxZ: 691, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: fallyRoof },
        { minX: 227, maxX: 233, minZ: 692, maxZ: 700, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: fallyRoof },
      ],
      doors: [
        { x: 227, z: 688, edge: 'W' },
        { x: 233, z: 696, edge: 'E' },
        { x: 240, z: 691, edge: 'S' },
      ],
      partitions: [
        { plane: 0, axis: 'V', fixed: 237, from: 685, to: 691, edge: 'E', gaps: [{ at: 688, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 691, from: 227, to: 233, edge: 'S', gaps: [{ at: 230, kind: 'wall_archway' }] },
      ],
      props: [
        { modelId: 'shop_counter_wood', name: 'Chainmail counter', examine: 'Fine bronze to rune chainbodies.', x: 230, z: 686 },
        { modelId: 'armor_stand', name: 'Chainmail stand', examine: 'Riveted steel links.', x: 235, z: 686 },
        { modelId: 'armor_stand', name: 'Chainmail stand', examine: 'Mithril chainbody display.', x: 242, z: 686 },
        { modelId: 'armor_stand', name: 'Chainmail stand', examine: 'Black chainbody display.', x: 244, z: 689 },
        { modelId: 'weapon_rack', name: 'Armourer rack', examine: 'Hammers, pliers and mail rings.', x: 239, z: 686 },
        { modelId: 'shop_shelves_stocked', name: 'Mail links shelf', examine: 'Coils of iron and mithril wire.', x: 234, z: 690 },
        { modelId: 'candelabra_stand', name: 'Showroom candelabra', examine: 'Gleams on polished chainmail.', x: 228, z: 686 },
        { modelId: 'candelabra_stand', name: 'Armoury candelabra', examine: 'Warm golden shop light.', x: 244, z: 686 },
        { modelId: 'rug_woven_oval', name: 'Showroom rug', examine: 'Royal blue display carpet.', x: 232, z: 688, solid: false },
        { modelId: 'table', name: 'Armourer bench', examine: 'Riveting tools and leather backing.', x: 241, z: 689 },
        { modelId: 'anvil', category: 'anvil', name: 'Anvil', examine: 'For riveting chain links.', x: 229, z: 696, actions: ['Smith', 'Examine'] },
        { modelId: 'forge_bellows', name: 'Workshop bellows', examine: 'Keeps the coal brazier hot.', x: 228, z: 693 },
        { modelId: 'standing_brazier', name: 'Link forge brazier', examine: 'Glowing charcoal for steel rivets.', x: 231, z: 693 },
        { modelId: 'crate', name: 'Steel ingot crate', examine: 'Stacked Falador iron bars.', x: 228, z: 699 },
        { modelId: 'barrel', name: 'Oil quench barrel', examine: 'Prevents chainmail rust.', x: 232, z: 699 },
        { modelId: 'flour_sacks', name: 'Charcoal sacks', examine: 'Fuel for link forging.', x: 230, z: 699 },
        { modelId: 'armor_stand', name: 'Workshop mail frame', examine: 'Half-finished rune chainbody.', x: 232, z: 694 },
        { modelId: 'weapon_rack', name: 'Rivet tool rack', examine: 'Pincers, punches and steel wire.', x: 228, z: 695 },
        { modelId: 'table', name: 'Link bench', examine: 'Piles of freshly stamped iron rings.', x: 231, z: 697 },
        { modelId: 'chair', name: 'Armourer stool', examine: 'Low oak workshop stool.', x: 239, z: 689 },
        { modelId: 'bookcase', name: 'Armourer ledger', examine: 'White Knight sizing charts.', x: 236, z: 690 },
        { modelId: 'rug_woven_oval', name: 'Fitting rug', examine: 'Try on chainbodies here.', x: 241, z: 688, solid: false },
      ],
    });
    wb.addFencePen(234, 692, 244, 699, { kind: 'wall_low_stone', gate: { x: 239, z: 699, edge: 'S', kind: 'gate_iron' } });
    wb.addProp({ modelId: 'barrel', name: 'Oil barrel', examine: 'Prevents chainmail rust.', x: 242, z: 695 });
    wb.addProp({ modelId: 'crate', name: 'Armoury delivery', examine: 'Bound for White Knights Castle.', x: 236, z: 695 });
    wb.addProp({ modelId: 'combat_dummy', name: 'Chainmail test dummy', examine: 'Tests new steel links against sword strikes.', x: 242, z: 697 });

    // [19] Artisans' Workshop (Stepped 22x14 Dwarven Smelter Hall: 258..279, 689..702 — Packed Dwarven Forge!)
    wb.buildCompositeStructure({
      name: "Artisans' Workshop",
      wallKind: 'wall_castle', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: '#5A5550', wallColor: '#8B8780',
      floors: [{
        plane: 0,
        shapes: [
          { minX: 258, maxX: 279, minZ: 691, maxZ: 702 },
          { minX: 263, maxX: 274, minZ: 689, maxZ: 691 }, // Stepped north portico arch!
        ],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [{ minX: 262, maxX: 275, minZ: 693, maxZ: 699, overlay: TileOverlay.COBBLESTONE }],
      }],
      doors: [
        { x: 268, z: 689, edge: 'N', kind: 'wall_archway', openByDefault: true },
        { x: 269, z: 689, edge: 'N', kind: 'wall_archway', openByDefault: true },
        { x: 258, z: 696, edge: 'W' },
      ],
      props: [
        { modelId: 'furnace', category: 'furnace', name: 'Artisan Smelter', examine: 'High-efficiency dwarven ore smelter.', x: 260, z: 692, actions: ['Smelt', 'Examine'] },
        { modelId: 'furnace', category: 'furnace', name: 'Artisan Smelter', examine: 'High-efficiency dwarven ore smelter.', x: 276, z: 692, actions: ['Smelt', 'Examine'] },
        { modelId: 'forge_bellows', name: 'Dwarven bellows', examine: 'Pumps scorching air into the west smelter.', x: 263, z: 692 },
        { modelId: 'forge_bellows', name: 'Dwarven bellows', examine: 'Pumps scorching air into the east smelter.', x: 274, z: 692 },
        { modelId: 'anvil', category: 'anvil', name: 'Burial anvil', examine: 'Precision dwarven ceremonial anvil.', x: 264, z: 696, actions: ['Smith', 'Examine'] },
        { modelId: 'anvil', category: 'anvil', name: 'Burial anvil', examine: 'Precision dwarven ceremonial anvil.', x: 268, z: 696, actions: ['Smith', 'Examine'] },
        { modelId: 'anvil', category: 'anvil', name: 'Burial anvil', examine: 'Precision dwarven ceremonial anvil.', x: 272, z: 696, actions: ['Smith', 'Examine'] },
        { modelId: 'mining_cart_rails', name: 'Ore minecart', examine: 'Delivers coal and iron from the Dwarven Mine.', x: 265, z: 700 },
        { modelId: 'mining_cart_rails', name: 'Ore minecart', examine: 'Filled with refined ingots.', x: 272, z: 700 },
        { modelId: 'shop_counter_wood', name: 'Suak desk', examine: 'Artisan honour and ceremonial blueprints.', x: 260, z: 699 },
        { modelId: 'armor_stand', name: 'Ceremonial Burial Armour', examine: 'Masterwork dwarven plate.', x: 265, z: 690 },
        { modelId: 'armor_stand', name: 'Ceremonial Burial Armour', examine: 'Masterwork dwarven plate.', x: 272, z: 690 },
        { modelId: 'weapon_rack', name: 'Smithing tool rack', examine: 'Dwarven tongs, sledges and hammers.', x: 259, z: 695 },
        { modelId: 'weapon_rack', name: 'Ceremonial swords', examine: 'Tempered artisan blades.', x: 278, z: 696 },
        { modelId: 'standing_brazier', name: 'Forge brazier', examine: 'Warm embers lighting the workshop floor.', x: 266, z: 693 },
        { modelId: 'standing_brazier', name: 'Forge brazier', examine: 'Warm embers lighting the workshop floor.', x: 271, z: 693 },
        { modelId: 'standing_brazier', name: 'Forge brazier', examine: 'Warm embers lighting the workshop floor.', x: 262, z: 701 },
        { modelId: 'standing_brazier', name: 'Forge brazier', examine: 'Warm embers lighting the workshop floor.', x: 277, z: 701 },
        { modelId: 'wood_trough', name: 'Quenching trough', examine: 'Steaming water for hot steel.', x: 268, z: 693 },
        { modelId: 'crate', name: 'Ingot crate', examine: 'Stacked mithril and adamant bars.', x: 278, z: 699 },
        { modelId: 'barrel', name: 'Dwarven Stout barrel', examine: 'Keeps the smiths hydrated.', x: 259, z: 701 },
        { modelId: 'flour_sacks', name: 'Coal pile', examine: 'High-grade dwarven coal.', x: 275, z: 700 },
        { modelId: 'bookcase', name: 'Blueprints shelf', examine: 'Ancient Keldagrim forging scrolls.', x: 260, z: 698 },
        { modelId: 'table', name: 'Inspection bench', examine: 'Inspect finished burial plates here.', x: 275, z: 697 },
        { modelId: 'crate', name: 'Ore hopper crate', examine: 'Sorted coal and iron ore.', x: 264, z: 690 },
        { modelId: 'barrel', name: 'Tempering oil cask', examine: 'Dark dwarven quenching oil.', x: 273, z: 690 },
        { modelId: 'armor_stand', name: 'Adamant ceremonial set', examine: 'Gleaming ceremonial dwarven plate.', x: 259, z: 693 },
        { modelId: 'armor_stand', name: 'Mithril ceremonial set', examine: 'Masterwork mithril burial plate.', x: 278, z: 693 },
      ],
    });

    // [20..24] Cozy 6x6 West & South-Gate Falador Cottages (Warm Furnished Interiors!)
    wb.buildCompositeStructure({
      name: 'Falador West Townhouse',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 152, maxX: 157, minZ: 677, maxZ: 682 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 157, z: 680, edge: 'E' }],
      props: [
        { modelId: 'cooking_range', category: 'range', name: 'Range', examine: 'Warm home kitchen stove.', x: 153, z: 678, actions: ['Cook', 'Examine'] },
        { modelId: 'table', name: 'Kitchen table', examine: 'Bread and cheese.', x: 155, z: 680 },
        { modelId: 'bed_medieval', name: 'Townhouse bed', examine: 'Soft woollen blankets.', x: 155, z: 678 },
        { modelId: 'chair', name: 'Kitchen chair', examine: 'Sturdy oak chair.', x: 154, z: 681 },
        { modelId: 'barrel', name: 'Pantry barrel', examine: 'Cider and grain.', x: 153, z: 681 },
        { modelId: 'rug_woven_oval', name: 'Townhouse rug', examine: 'Warm home floor rug.', x: 155, z: 679, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'West Moat Guardhouse',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 152, maxX: 157, minZ: 691, maxZ: 696 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ x: 155, z: 696, edge: 'S' }],
      props: [
        { modelId: 'weapon_rack', name: 'Guard rack', examine: 'Shields and swords.', x: 153, z: 692 },
        { modelId: 'armor_stand', name: 'Guard armour', examine: 'Polished chainmail.', x: 156, z: 692 },
        { modelId: 'table', name: 'Watch desk', examine: 'West moat patrol log.', x: 153, z: 695 },
        { modelId: 'candelabra_stand', name: 'Guard light', examine: 'Warm watchfire stand.', x: 156, z: 694 },
        { modelId: 'barrel', name: 'Ration cask', examine: 'Guard supplies.', x: 153, z: 694 },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Falador South-West Cottage',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'tile_gable', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 154, maxX: 160, minZ: 713, maxZ: 719 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 157, z: 713, edge: 'N' }],
      props: [
        { modelId: 'fireplace', name: 'Hearth', examine: 'Cozy stone hearth.', x: 155, z: 718 },
        { modelId: 'bed_medieval', name: 'Bed', examine: 'Tidy bed.', x: 158, z: 717 },
        { modelId: 'table', name: 'Cottage table', examine: 'Teapot and scones.', x: 155, z: 715 },
        { modelId: 'chair', name: 'Oak chair', examine: 'Fireside chair.', x: 156, z: 716 },
        { modelId: 'bookcase', name: 'Home shelf', examine: 'Cookbooks and stories.', x: 159, z: 714 },
        { modelId: 'rug_woven_oval', name: 'Parlour rug', examine: 'Woven wool rug.', x: 157, z: 716, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'South Gate Cottage West',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 182, maxX: 188, minZ: 714, maxZ: 720 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 185, z: 714, edge: 'N' }],
      props: [
        { modelId: 'cooking_range', category: 'range', name: 'Cooking range', examine: 'Smells of baking pies.', x: 183, z: 719, actions: ['Cook', 'Examine'] },
        { modelId: 'table', name: 'Oak table', examine: 'Dinner plates.', x: 186, z: 717 },
        { modelId: 'bed_medieval', name: 'Bed', examine: 'Quilted cottage bed.', x: 186, z: 719 },
        { modelId: 'wardrobe', name: 'Oak wardrobe', examine: 'Winter cloaks.', x: 183, z: 715 },
        { modelId: 'candelabra_stand', name: 'Home candelabra', examine: 'Warm evening glow.', x: 187, z: 715 },
        { modelId: 'rug_woven_oval', name: 'Home rug', examine: 'Cozy hearth carpet.', x: 185, z: 717, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'South Gate Cottage East',
      wallKind: 'wall_falador_white', buildingStyle: 'falador_white',
      roofStyle: 'hip_tile', roofColor: fallyRoof, wallColor: fallyWall,
      floors: [{ plane: 0, shapes: [{ minX: 193, maxX: 199, minZ: 714, maxZ: 720 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 196, z: 714, edge: 'N' }],
      props: [
        { modelId: 'study_desk_scrolls', name: 'Study desk', examine: 'Letters and parchment.', x: 194, z: 718 },
        { modelId: 'bookcase', name: 'Bookshelf', examine: 'Histories of Asgarnia.', x: 198, z: 716 },
        { modelId: 'fireplace', name: 'Parlour hearth', examine: 'Crackling oak logs.', x: 198, z: 719 },
        { modelId: 'chair', name: 'Reading chair', examine: 'Well-cushioned oak chair.', x: 196, z: 718 },
        { modelId: 'candelabra_stand', name: 'Study candelabra', examine: 'Lights the desk scrolls.', x: 194, z: 715 },
        { modelId: 'rug_woven_oval', name: 'Study rug', examine: 'Woven wool rug.', x: 196, z: 717, solid: false },
      ],
    });

    // =========================================================================
    // 7. DARK WIZARDS' TOWER (Octagonal 3F Charcoal-Stone Tower + Brambles & Dead Trees!)
    // =========================================================================
    wb.buildCompositeStructure({
      name: "Dark Wizards' Tower",
      wallKind: 'wall_black_knight', buildingStyle: 'black_knight',
      roofStyle: 'battlement', roofColor: '#2E2E32', wallColor: '#3C3D42',
      floors: [
        { plane: 0, shapes: [{ kind: 'octagon', cx: 135, cz: 696, radius: 5, cutCorner: 2 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
        { plane: 1, shapes: [{ kind: 'octagon', cx: 135, cz: 696, radius: 5, cutCorner: 2 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
        { plane: 2, shapes: [{ kind: 'octagon', cx: 135, cz: 696, radius: 5, cutCorner: 2 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
      ],
      doors: [
        { plane: 0, x: 135, z: 691, edge: 'N', kind: 'wall_archway', openByDefault: true },
        { plane: 0, x: 135, z: 701, edge: 'S' },
      ],
      props: [
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Dark staircase', examine: 'Climbs higher into the dark wizards tower.',
          plane: 0, x: 135, z: 693, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 135, fromZ: 693, upDest: { plane: 1, x: 135, z: 695 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Dark staircase', examine: 'Leads up to the roof or back down.',
          plane: 1, x: 135, z: 693, actions: ['Climb-up', 'Climb-down', 'Examine'],
          transition: {
            kind: 'stairs_both', fromPlane: 1, fromX: 135, fromZ: 693,
            downDest: { plane: 0, x: 135, z: 695 },
            upDest: { plane: 2, x: 135, z: 695 },
          },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Dark staircase', examine: 'Descends from the summit.',
          plane: 2, x: 135, z: 693, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 2, fromX: 135, fromZ: 693, downDest: { plane: 1, x: 135, z: 695 } },
        },
        { modelId: 'cauldron_witch', name: 'Shadow cauldron', examine: 'Simmers with dark runic brew.', plane: 0, x: 132, z: 698 },
        { modelId: 'bookcase', name: 'Forbidden tomes', examine: 'Zamorakian spellbooks.', plane: 0, x: 138, z: 698 },
        { modelId: 'standing_brazier', name: 'Tower brazier', examine: 'Casts crimson shadows on dark stone.', plane: 0, x: 132, z: 693 },
        { modelId: 'standing_brazier', name: 'Tower brazier', examine: 'Casts crimson shadows on dark stone.', plane: 0, x: 138, z: 693 },
        { modelId: 'bone_pile', name: 'Ritual bones', examine: 'Unfortunate trespassers.', plane: 0, x: 137, z: 699 },
        { modelId: 'study_desk_scrolls', name: 'Arcane lectern', examine: 'Notes on dark summoning.', plane: 1, x: 132, z: 698 },
        { modelId: 'witch_shelf_ingredients', name: 'Reagent shelf', examine: 'Eyes of newt and dark ashes.', plane: 1, x: 138, z: 698 },
        { modelId: 'candelabra_stand', name: 'Arcane candelabra', examine: 'Black wax candles.', plane: 1, x: 138, z: 694 },
        { modelId: 'rug_woven_oval', name: 'Ritual carpet', examine: 'Deep crimson Zamorakian weave.', plane: 1, x: 135, z: 697, solid: false },
        { modelId: 'chaos_altar_wildy', category: 'altar', name: 'Dark ritual altar', examine: 'Radiates an ominous hum.', plane: 2, x: 135, z: 699, actions: ['Pray-at', 'Examine'] },
        { modelId: 'standing_brazier', name: 'Summit brazier', examine: 'Burns with unholy fire.', plane: 2, x: 132, z: 697 },
        { modelId: 'standing_brazier', name: 'Summit brazier', examine: 'Burns with unholy fire.', plane: 2, x: 138, z: 697 },
      ],
    });
    wb.addProp({ modelId: 'runecraft_obelisk', name: 'Dark tower sentinel', examine: 'Ominous carved obsidian pillar flanking the doorway.', x: 133, z: 690 });
    wb.addProp({ modelId: 'runecraft_obelisk', name: 'Dark tower sentinel', examine: 'Ominous carved obsidian pillar flanking the doorway.', x: 137, z: 690 });
    // Grounded standing_braziers instead of floating outdoor torch_sconce!
    for (const [tx, tz] of [[129, 692], [129, 700], [141, 692], [141, 700], [131, 703], [139, 703]]) {
      wb.addProp({ modelId: 'standing_brazier', name: 'Dark brazier', examine: 'Flickers with eerie orange flames.', x: tx, z: tz });
      wb.addProp({ modelId: 'bush', name: 'Thorny brambles', examine: 'Twisted briars guarding the tower.', x: tx + (tx < 135 ? -2 : 2), z: tz });
    }
    wb.addProp({ modelId: 'bone_pile', name: 'Weathered bones', examine: 'Warning to stay clear of the Dark Wizards.', x: 131, z: 690 });
    wb.addProp({ modelId: 'stone_ruin_arch', name: 'Crumbling tower arch', examine: 'Mossy dark stonework.', x: 135, z: 686 });
    wb.addTreeGrove([
      { x: 124, z: 688, kind: 'dead' }, { x: 125, z: 696, kind: 'dead' }, { x: 126, z: 704, kind: 'dead' },
      { x: 143, z: 688, kind: 'dead' }, { x: 144, z: 697, kind: 'dead' }, { x: 143, z: 705, kind: 'dead' },
    ]);

    // =========================================================================
    // 8. DORIC'S HUT, DWARVEN MINE SURFACE, MAKEOVER MAGE, MIND & AIR ALTARS
    // =========================================================================
    wb.buildCompositeStructure({
      name: "Doric's Hut",
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: '#5C5B58', wallColor: '#8A8780',
      floors: [{ plane: 0, shapes: [{ minX: 175, maxX: 181, minZ: 614, maxZ: 619 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 178, z: 619, edge: 'S' }],
      props: [
        { modelId: 'anvil', category: 'anvil', name: "Doric's anvil", examine: 'Whetstone-sharp dwarven anvil.', x: 176, z: 615, actions: ['Smith', 'Examine'] },
        { modelId: 'anvil', category: 'anvil', name: "Doric's anvil", examine: 'Whetstone-sharp dwarven anvil.', x: 180, z: 615, actions: ['Smith', 'Examine'] },
        { modelId: 'fireplace', name: "Doric's hearth", examine: 'Heats iron bars nicely.', x: 176, z: 618 },
        { modelId: 'barrel', name: 'Dwarven Stout barrel', examine: 'Doric keeps it chilled.', x: 180, z: 618 },
        { modelId: 'crate', name: 'Clay & ore crate', examine: 'Clay, copper and iron ores.', x: 178, z: 615 },
        { modelId: 'standing_brazier', name: 'Forge brazier', examine: 'Keeps the hut bright and toasty.', x: 176, z: 617 },
      ],
    });

    wb.buildCompositeStructure({
      name: 'Dwarven Mine Entrance',
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: '#585652', wallColor: '#84807A',
      floors: [{ plane: 0, shapes: [{ minX: 219, maxX: 225, minZ: 615, maxZ: 620 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 222, z: 620, edge: 'S' }],
      props: [
        {
          modelId: 'ladder', category: 'ladder', name: 'Dwarven Mine Ladder',
          examine: 'Descends deep into the vast Dwarven Mines & Mining Guild!',
          x: 222, z: 618, actions: ['Climb-down', 'Examine'],
          transition: {
            kind: 'ladder_down', fromPlane: 0, fromX: 222, fromZ: 618,
            portalDest: {
              plane: 0,
              x: DUNGEON_PORTALS.dwarvenMine.stairsToFalador.x,
              z: DUNGEON_PORTALS.dwarvenMine.stairsToFalador.z - 1,
            },
          },
        },
        { modelId: 'mining_cart_rails', name: 'Minecart', examine: 'Hauls ore from the deep shafts.', x: 220, z: 616 },
        { modelId: 'crate', name: 'Ore shipment', examine: 'Coal and iron ready for Falador.', x: 224, z: 616 },
        { modelId: 'barrel', name: 'Miner supplies', examine: 'Lantern oil and pickaxe handles.', x: 224, z: 619 },
        { modelId: 'standing_brazier', name: 'Minehead brazier', examine: 'Warms returning miners.', x: 220, z: 619 },
      ],
    });
    wb.addMiningRocks([
      { x: 212, z: 615, ore: 'clay' }, { x: 214, z: 614, ore: 'clay' },
      { x: 210, z: 619, ore: 'copper' }, { x: 212, z: 620, ore: 'copper' },
      { x: 229, z: 617, ore: 'tin' }, { x: 231, z: 619, ore: 'tin' },
      { x: 230, z: 623, ore: 'iron' },
    ]);

    // Mind Altar Mysterious Ruins — NORTH of Falador (196, 606), wired to ALTAR_PORTALS.mind!
    wb.fillRect(0, 192, 602, 200, 610, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.ALTAR_TILE, true);
    wb.addProp({
      modelId: 'altar_mind', category: 'runecraft_altar', name: 'Mind Altar Ruins',
      examine: 'Mysterious standing stones humming with Mind energy (north of Falador).',
      x: 196, z: 606, actions: ['Enter', 'Craft-rune', 'Examine'], resourceType: 'mind',
      transition: { kind: 'portal', fromPlane: 0, fromX: 196, fromZ: 606, portalDest: ALTAR_PORTALS.mind.entry },
    });
    wb.addProp({ modelId: 'mysterious_ruins', name: 'Ancient pillar', examine: 'Carved with a Mind rune.', x: 193, z: 604 });
    wb.addProp({ modelId: 'mysterious_ruins', name: 'Ancient pillar', examine: 'Carved with a Mind rune.', x: 199, z: 604 });
    wb.addProp({ modelId: 'stone_ruin_arch', name: 'Weathered Mind Arch', examine: 'Moss-draped runic gateway.', x: 196, z: 602 });

    // Air Altar Mysterious Ruins — SOUTH of Falador (204, 729), wired to ALTAR_PORTALS.air!
    wb.fillRect(0, 200, 725, 208, 733, TileUnderlay.GRASS_MEADOW, TileOverlay.ALTAR_TILE, true);
    wb.addProp({
      modelId: 'air_altar', category: 'runecraft_altar', name: 'Air Altar Ruins',
      examine: 'Mysterious standing stones whispering with Air energy (south of Falador).',
      x: 204, z: 729, actions: ['Enter', 'Craft-rune', 'Examine'], resourceType: 'air',
      transition: { kind: 'portal', fromPlane: 0, fromX: 204, fromZ: 729, portalDest: ALTAR_PORTALS.air.entry },
    });
    wb.addProp({ modelId: 'mysterious_ruins', name: 'Ancient pillar', examine: 'Carved with an Air rune.', x: 201, z: 727 });
    wb.addProp({ modelId: 'mysterious_ruins', name: 'Ancient pillar', examine: 'Carved with an Air rune.', x: 207, z: 727 });
    wb.addProp({ modelId: 'stone_ruin_arch', name: 'Whispering Air Arch', examine: 'Carved stone ring humming in the breeze.', x: 204, z: 725 });

    // Makeover Mage Cottage (cozy 6x6: 136..141, 725..730)
    wb.buildCompositeStructure({
      name: "Makeover Mage's Cottage",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'conical_slate', roofColor: '#485A7A', wallColor: '#E4DEC8',
      floors: [{ plane: 0, shapes: [{ minX: 136, maxX: 141, minZ: 725, maxZ: 730 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 141, z: 728, edge: 'E' }],
      props: [
        { modelId: 'cauldron_witch', name: 'Glamour cauldron', examine: 'Shimmers with changing colours.', x: 137, z: 726 },
        { modelId: 'wardrobe', name: 'Appearance mirror', examine: 'Alter your look with magic.', x: 137, z: 729 },
        { modelId: 'witch_shelf_ingredients', name: 'Glamour elixirs', examine: 'Bottled starlight and hair dyes.', x: 140, z: 726 },
        { modelId: 'candelabra_stand', name: 'Arcane candelabra', examine: 'Glows warmly beside the mirror.', x: 140, z: 729 },
        { modelId: 'rug_woven_oval', name: 'Glamour rug', examine: 'Iridescent velvet carpet.', x: 139, z: 728, solid: false },
      ],
    });

    // =========================================================================
    // 9. FALADOR SOUTH FARM & ICONIC FENCED CABBAGE PATCH (x: 232..290, z: 722..758)
    // =========================================================================
    wb.buildCompositeStructure({
      name: 'Falador South Farmhouse',
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'thatch_gable', roofColor: '#9C8244', wallColor: '#DFDAC8',
      floors: [{ plane: 0, shapes: [{ minX: 235, maxX: 242, minZ: 735, maxZ: 741 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 242, z: 738, edge: 'E' }],
      props: [
        { modelId: 'cooking_range', category: 'range', name: 'Farm range', examine: 'Cooks cabbage stew.', x: 236, z: 736, actions: ['Cook', 'Examine'] },
        { modelId: 'table', name: 'Farmhouse table', examine: 'Hearty rustic fare.', x: 240, z: 739 },
        { modelId: 'bed_medieval', name: 'Farmhouse bed', examine: 'Patchwork wool quilt.', x: 237, z: 740 },
        { modelId: 'chair', name: 'Kitchen chair', examine: 'Rough-hewn oak.', x: 240, z: 737 },
        { modelId: 'barrel', name: 'Cider barrel', examine: 'Home-pressed apple cider.', x: 241, z: 736 },
        { modelId: 'flour_sacks', name: 'Grain sacks', examine: 'Freshly threshed wheat.', x: 236, z: 739 },
        { modelId: 'rug_woven_oval', name: 'Farm rug', examine: 'Homespun wool rug.', x: 239, z: 738, solid: false },
      ],
    });
    wb.addProp({ modelId: 'well', category: 'well', name: 'Farm well', examine: 'Cool farmyard well.', x: 245, z: 736, actions: ['Fill', 'Examine'] });

    wb.buildCompositeStructure({
      name: "Sarah's Farming Shop",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'thatch_gable', roofColor: '#9C8244', wallColor: '#DFDAC8',
      floors: [{ plane: 0, shapes: [{ minX: 249, maxX: 256, minZ: 738, maxZ: 744 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 249, z: 741, edge: 'W' }, { x: 256, z: 741, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Farming counter', examine: 'Rakes, spades, watering cans and compost.', x: 252, z: 739 },
        { modelId: 'shop_shelves_stocked', name: 'Seed shelves', examine: 'Cabbage, onion and potato seeds.', x: 255, z: 739 },
        { modelId: 'flour_sacks', name: 'Seed sacks', examine: 'Stacked burlap grain sacks.', x: 254, z: 743 },
        { modelId: 'crate', name: 'Farming tools', examine: 'Secateurs, trowels and buckets.', x: 250, z: 743 },
        { modelId: 'barrel', name: 'Compost bin', examine: 'Supercompost for allotment patches.', x: 250, z: 739 },
        { modelId: 'potted_plant', name: 'Marigold pot', examine: 'Protects nearby onions.', x: 255, z: 743 },
        { modelId: 'rug_woven_oval', name: 'Shop mat', examine: 'Muddy boot mat.', x: 252, z: 741, solid: false },
      ],
    });

    wb.addFencePen(234, 722, 248, 732, {
      gate: { x: 241, z: 732, edge: 'S', kind: 'gate_wood' },
      stile: { x: 248, z: 727, edge: 'E' },
    });
    wb.addProp({ modelId: 'hay_bale', name: 'Hay bale', examine: 'Fresh cut pasture hay.', x: 236, z: 724 });
    wb.addProp({ modelId: 'wood_trough', name: 'Water trough', examine: 'Keeps the dairy cows hydrated.', x: 245, z: 724 });

    wb.addCropPatch(260, 736, 286, 748, 'cabbage', {
      fenced: true,
      gate: { x: 260, z: 742, edge: 'W' },
      stile: { x: 273, z: 736, edge: 'N' },
    });
    wb.addProp({ modelId: 'scarecrow', name: 'Scarecrow', examine: 'Guards the famous Falador cabbage patch.', x: 273, z: 742 });
    wb.addCropPatch(262, 750, 273, 756, 'onion', { fenced: true, gate: { x: 262, z: 753, edge: 'W' } });
    wb.addCropPatch(275, 750, 286, 756, 'potato', { fenced: true, gate: { x: 275, z: 753, edge: 'W' } });
    wb.addProp({ modelId: 'wooden_cart', name: 'Cabbage cart', examine: 'Loaded with fresh green cabbages.', x: 256, z: 751 });

    // =========================================================================
    // 10. LUSH CLUSTERED FALADOR PARK, COURTYARD & PERIMETER TREE GROVES!
    // =========================================================================
    wb.addTreeGrove([
      // Lush Falador Park groves (oaks, regulars, willows hugging pond)
      { x: 205, z: 646, kind: 'oak' }, { x: 210, z: 645, kind: 'regular' }, { x: 215, z: 646, kind: 'oak' },
      { x: 204, z: 654, kind: 'regular' }, { x: 206, z: 660, kind: 'oak' }, { x: 215, z: 660, kind: 'regular' },
      { x: 221, z: 661, kind: 'oak' }, { x: 229, z: 645, kind: 'willow' }, { x: 242, z: 646, kind: 'willow' },
      { x: 243, z: 654, kind: 'oak' }, { x: 234, z: 660, kind: 'regular' }, { x: 247, z: 646, kind: 'oak' },
      // Cozy city courtyard & wall-side shade trees (matches z08_falador_grid green clusters!)
      { x: 164, z: 646, kind: 'regular' }, { x: 183, z: 647, kind: 'regular' },
      { x: 193, z: 649, kind: 'oak' }, { x: 212, z: 672, kind: 'oak' },
      { x: 164, z: 716, kind: 'oak' }, { x: 171, z: 718, kind: 'regular' },
      { x: 206, z: 716, kind: 'oak' }, { x: 249, z: 688, kind: 'regular' },
      { x: 279, z: 666, kind: 'oak' }, { x: 278, z: 678, kind: 'regular' },
      // South-of-Falador Yew Grove (classic F2P woodcutting spot!)
      { x: 252, z: 714, kind: 'yew' }, { x: 263, z: 715, kind: 'yew' }, { x: 276, z: 714, kind: 'yew' },
      // Perimeter clusters & lush North/East/West/South Asgarnian forests!
      { x: 158, z: 626, kind: 'oak' }, { x: 165, z: 622, kind: 'regular' },
      { x: 242, z: 626, kind: 'oak' }, { x: 254, z: 632, kind: 'regular' },
      { x: 139, z: 656, kind: 'oak' }, { x: 136, z: 668, kind: 'regular' },
      { x: 158, z: 730, kind: 'oak' }, { x: 174, z: 730, kind: 'regular' },
      // North Falador / Ice Mountain foothill woodland (240..298, 602..638)
      { x: 244, z: 608, kind: 'oak' }, { x: 252, z: 612, kind: 'regular' }, { x: 262, z: 606, kind: 'oak' },
      { x: 274, z: 610, kind: 'regular' }, { x: 286, z: 608, kind: 'oak' }, { x: 248, z: 622, kind: 'regular' },
      { x: 264, z: 624, kind: 'oak' }, { x: 276, z: 628, kind: 'regular' }, { x: 290, z: 624, kind: 'oak' },
      { x: 188, z: 629, kind: 'oak' }, { x: 198, z: 628, kind: 'regular' }, { x: 210, z: 629, kind: 'oak' },
      // East Falador -> Barbarian / Draynor highway woodland (284..298, 642..724)
      { x: 292, z: 644, kind: 'oak' }, { x: 294, z: 656, kind: 'regular' }, { x: 292, z: 668, kind: 'oak' },
      { x: 294, z: 682, kind: 'regular' }, { x: 292, z: 696, kind: 'oak' }, { x: 294, z: 710, kind: 'regular' },
      { x: 284, z: 636, kind: 'regular' }, { x: 286, z: 718, kind: 'oak' },
      // West Falador woods (124..144, 642..680)
      { x: 126, z: 648, kind: 'oak' }, { x: 134, z: 646, kind: 'regular' }, { x: 128, z: 662, kind: 'oak' },
      { x: 130, z: 676, kind: 'regular' }, { x: 140, z: 678, kind: 'oak' },
      // South-West Falador / Air Altar / South Road meadows (156..226, 725..756)
      { x: 164, z: 738, kind: 'oak' }, { x: 172, z: 746, kind: 'regular' }, { x: 184, z: 734, kind: 'oak' },
      { x: 186, z: 748, kind: 'regular' }, { x: 196, z: 746, kind: 'oak' }, { x: 212, z: 738, kind: 'regular' },
      { x: 214, z: 748, kind: 'oak' }, { x: 224, z: 744, kind: 'regular' }, { x: 228, z: 752, kind: 'oak' },
    ]);

    // =========================================================================
    // 11. HDOS 3D COUNTRYSIDE, ROADSIDE, EVERGREEN & SHORELINE DRESSING!
    // =========================================================================
    const npcTiles = new Set<number>(FALADOR_NPCS.filter(n => n.plane === 0).map(n => n.z * WORLD_SIZE + n.x));
    const safeRural = (
      modelId: string,
      name: string,
      examine: string,
      x: number,
      z: number,
      opts?: { solid?: boolean; rotation?: 0 | 1 | 2 | 3; allowWater?: boolean }
    ) => {
      if (!wb.inBounds(x, z)) return;
      const idx = z * WORLD_SIZE + x;
      const isWater = (wb.collision[idx] & CollisionFlag.WATER) !== 0;
      if (opts?.allowWater ? !isWater : isWater) return;
      if (wb.buildingIds[idx] !== 0 || wb.occupiedPropTiles[idx] !== 0 || wb.reservedTiles[idx] !== 0) return;
      if (!opts?.allowWater && wb.overlays[idx] !== TileOverlay.NONE) return;
      if (npcTiles.has(idx)) return;
      wb.addProp({ modelId, name, examine, x, z, solid: opts?.solid ?? true, rotation: opts?.rotation ?? 0 });
    };

    // Tall layered northern Evergreens along Doric's Hills, Dwarven foothills & West Falador
    for (const [ex, ez] of [
      [162, 608], [168, 612], [172, 606], [186, 610], [204, 608], [236, 606], [248, 604], [258, 616],
      [268, 608], [280, 614], [288, 618], [294, 632], [146, 608], [148, 618], [154, 606], [156, 614], [144, 616], [126, 642], [134, 654],
      [126, 670], [292, 650], [290, 676], [292, 704], [166, 728], [180, 738], [214, 724], [224, 734],
    ]) {
      safeRural('tree_evergreen', 'Evergreen', 'A tall northern spruce swaying in the breeze.', ex, ez, { solid: true });
    }

    // Lush woodland ferns, bushes, fallen logs, stumps & rocky cliff outcrops across ALL bare 20x20 zones
    for (const [fx, fz] of [
      [148, 612], [164, 616], [188, 624], [206, 626], [244, 614], [256, 608], [268, 618], [282, 622],
      [288, 634], [290, 660], [290, 688], [288, 712], [128, 654], [136, 664], [134, 676], [162, 734],
      [178, 744], [190, 740], [206, 744], [218, 748], [226, 740], [206, 650], [218, 659], [242, 650],
    ]) {
      safeRural('fern_clump', 'Woodland ferns', 'Lush arching forest ferns.', fx, fz, { solid: false });
    }
    for (const [bx, bz] of [
      [246, 618], [260, 612], [274, 620], [286, 614], [292, 662], [290, 692], [186, 632], [204, 630],
      [168, 732], [192, 750], [208, 752], [222, 746], [132, 646], [138, 670], [156, 726],
    ]) {
      safeRural('bush', 'Hedgerow bush', 'Thick green Asgarnian shrubbery.', bx, bz, { solid: false });
    }
    for (const [lx, lz, rot] of [
      [250, 610, 0], [270, 614, 1], [290, 654, 1], [290, 700, 0], [176, 744, 0], [210, 746, 1], [132, 660, 1], [246, 628, 0],
    ] as [number, number, 0 | 1 | 2 | 3][]) {
      safeRural('fallen_log', 'Fallen oak log', 'Moss-covered timber resting in the ferns.', lx, lz, { solid: true, rotation: rot });
    }
    for (const [sx, sz] of [[160, 622], [254, 624], [284, 644], [286, 686], [188, 744], [216, 736], [134, 680]]) {
      safeRural('tree_stump', 'Tree stump', 'Felled for Falador timber.', sx, sz, { solid: true });
    }
    safeRural('axe_in_stump', 'Woodcutter stump', 'A rusty bronze hatchet wedged in an oak stump.', 256, 630, { solid: true });
    safeRural('axe_in_stump', 'Woodcutter stump', 'A sturdy chopping block outside the south farm.', 232, 738, { solid: true });

    // Rocky outcrops, boulders & weathered ancient stone ruins
    for (const [rx, rz] of [
      [144, 606], [184, 608], [206, 610], [236, 612], [262, 604], [278, 606], [286, 626],
      [294, 672], [292, 716], [128, 682], [148, 728], [194, 728], [212, 754], [228, 756],
    ]) {
      safeRural('cliff_rock_outcrop', 'Limestone outcrop', 'Weathered grey Asgarnian crag.', rx, rz, { solid: true });
    }
    for (const [rx, rz] of [
      [152, 614], [190, 618], [238, 620], [266, 620], [284, 632], [290, 642], [288, 678],
      [170, 726], [198, 736], [206, 750], [226, 728], [138, 648], [132, 718],
    ]) {
      safeRural('rock_boulder', 'Field boulder', 'Moss-speckled limestone boulder.', rx, rz, { solid: true });
    }
    safeRural('stone_ruin_arch', 'Ancient Asgarnian Ruin', 'Mossy medieval stone archway.', 266, 612, { solid: true });
    safeRural('stone_ruin_arch', 'Weathered Waystone Arch', 'Stands beside the old eastern highway.', 289, 666, { solid: true, rotation: 1 });
    safeRural('stone_ruin_arch', 'Old Meadow Ruin', 'Crumbling limestone blocks near the Air Altar.', 188, 738, { solid: true });

    // Roadside wooden fences, low stone walls, streetlamps, signposts, wagons & hay bales!
    for (let x = 182; x <= 216; x += 4) {
      safeRural('fence_wood', 'Roadside fence', 'Marks the northern road to Dwarven Mine.', x, 627, { solid: true });
    }
    for (let z = 648; z <= 706; z += 5) {
      safeRural('stone_wall_low', 'Highway wall', 'Low mossy fieldstone border outside Falador.', 291, z, { solid: true, rotation: 1 });
    }
    for (let x = 224; x <= 244; x += 4) {
      safeRural('fence_wood', 'Pasture rail', 'Timber rail lining the South Farm lane.', x, 720, { solid: true });
    }
    for (const [lx, lz] of [
      [176, 624], [196, 622], [218, 622], [222, 724], [234, 732], [244, 744], [202, 734],
      [212, 664], [246, 662], [250, 676], [224, 686], [223, 704], [162, 666], [164, 646],
    ]) {
      safeRural('lamp_post', 'Roadside lantern', 'Warm iron lantern lighting the way.', lx, lz, { solid: true });
    }
    safeRural('signpost', 'Northern Crossroads Sign', 'North: Mind Altar & Ice Mountain | East: Dwarven Mine | South: Falador.', 181, 622, { solid: true });
    safeRural('signpost', 'South Gate Crossroads', 'North: Falador | East: Cabbage Farm | South: Port Sarim & Rimmington.', 223, 721, { solid: true });
    safeRural('wooden_cart', 'Farm wagon', 'Loaded with Falador market produce.', 231, 734, { solid: true });
    safeRural('wooden_cart', 'Ore cart', 'Waiting for dwarven shipments.', 216, 622, { solid: true, rotation: 1 });
    safeRural('hay_bale', 'Meadow hay', 'Golden bales near the cow pasture.', 232, 728, { solid: true });
    safeRural('beehive', 'Farm beehive', 'Humming with Falador honeybees.', 258, 734, { solid: true });

    // Dry-bank river_cattails around White Knights' Castle Moat & Falador Park Pond + water lily pads!
    for (const [cx, cz] of [
      [165, 684], [163, 694], [165, 704], [174, 708], [186, 709], [202, 708], [216, 700], [216, 686],
      [229, 649], [229, 654], [241, 649], [241, 654], [235, 656],
    ]) {
      safeRural('river_cattails', 'Moat cattails', 'Tall lakeside cattails on the bank.', cx, cz, { solid: false });
    }
    for (const [lx, lz] of [
      [168, 678], [182, 678], [198, 678], [212, 684], [212, 703], [166, 698], [192, 707],
      [232, 650], [237, 653], [238, 649],
    ]) {
      safeRural('lily_pad', 'Water lily', 'Floating calmly on the moat and pond.', lx, lz, { solid: false, allowWater: true });
    }

    wb.addGroundSpawn('bronze_med_helm', 188, 643, 0, 1, 60);
    wb.addGroundSpawn('cabbage', 270, 742, 0, 1, 40);
    wb.addGroundSpawn('beer', 171, 661, 0, 1, 50);
    wb.addGroundSpawn('mind_rune', 196, 609, 0, 2, 60);
    wb.addGroundSpawn('air_rune', 204, 732, 0, 2, 60);
    wb.addGroundSpawn('spade', 221, 652, 0, 1, 60); // Wyson's Gardener Shed spade for Falador Park mole hills!
  },
};
