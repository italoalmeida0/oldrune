// Hand-Authored Region Module: Zone 9 — Port Sarim (N-S Sheltered Bay w/ 4 Crisp 3-Tile
// EAST-Pointing Jetties & 14 Cozy Waterfront Buildings), Rimmington (9 Cozy 6x6 Horizontal-Log
// Cabins + Stepped Well + Mine), Y-Shaped Crafting Guild, 3F Melzar's Maze, Clan Camp,
// White Knight Camp, Asgarnian Ice Dungeon Trapdoor, Thurgo's Hut & Mudskipper Point!
//
// Locked 1:1.02 Reference Coordinates (`REF_PX_PER_TILE = 2.10, REF_OFFSET_X = 12, REF_OFFSET_Z = 10`):
//   Wave 2B Proportion & Route Tightening Pass (`#407`, `#410`, `#412`):
//   - Crisp 3-tile Port Sarim Jetties, 2-tile country roads & Mudskipper landbridge!
//   - Tightened all 23 secondary shops & log cabins to crisp 5x6–7x7 OSRS footprints!
//   - Wired DUNGEON_PORTALS.asgarnianIceDungeon.entry + authentic 229-NPC archetypes
//     (seagulls, Thurgo, Hetty, Redbeard Frank, Captain Tock, Veos, Wydin, Grum, Rommik,
//      Brian Archery, Melzar the Mad, Ghosts, Hobgoblins)!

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
import { DUNGEON_PORTALS } from './dungeons.js';

/** Exported exact anchor coordinates for quests, ship charters, dungeons & teleports */
export const ASGARNIA_SOUTH_ANCHORS = {
  portSarimQuay: { x: 242, z: 820, plane: 0 as Plane },
  karamjaCharterPier: { x: 266, z: 820, plane: 0 as Plane },
  corsairCharterPier: { x: 266, z: 838, plane: 0 as Plane },
  ladyLumbridgePier: { x: 264, z: 853, plane: 0 as Plane },
  rustyAnchorPub: { x: 239, z: 778, plane: 0 as Plane },
  wydinBackroomCrate: { x: 231, z: 814, plane: 0 as Plane },
  portSarimJail: { x: 231, z: 862, plane: 0 as Plane },
  rimmingtonWell: { x: 171, z: 826, plane: 0 as Plane },
  hettyCauldron: { x: 170, z: 814, plane: 0 as Plane },
  rimmingtonPohPortal: { x: 146, z: 823, plane: 0 as Plane },
  rimmingtonMine: { x: 184, z: 802, plane: 0 as Plane },
  craftingGuild: { x: 138, z: 754, plane: 0 as Plane },
  melzarsMazeEntrance: { x: 148, z: 788, plane: 0 as Plane },
  melzarsMazeBasementTrapdoor: { x: 150, z: 786, plane: 0 as Plane },
  melzarsMapChest: { x: 144, z: 792, plane: 2 as Plane },
  clanCamp: { x: 180, z: 748, plane: 0 as Plane },
  whiteKnightCamp: { x: 210, z: 800, plane: 0 as Plane },
  asgarnianIceTrapdoor: { x: 212, z: 868, plane: 0 as Plane },
  thurgoHut: { x: 227, z: 896, plane: 0 as Plane },
  mudskipperPoint: { x: 213, z: 932, plane: 0 as Plane },
} as const;

/** Exported coastal seagull wildlife anchors (synced with live seagull spawns in ASGARNIA_SOUTH_NPCS) */
export const ASGARNIA_SOUTH_WILDLIFE_ANCHORS = [
  { kind: 'seagull', x: 251, z: 800, plane: 0 as Plane },
  { kind: 'seagull', x: 270, z: 800, plane: 0 as Plane },
  { kind: 'seagull', x: 254, z: 820, plane: 0 as Plane },
  { kind: 'seagull', x: 271, z: 838, plane: 0 as Plane },
  { kind: 'seagull', x: 250, z: 853, plane: 0 as Plane },
  { kind: 'seagull', x: 206, z: 934, plane: 0 as Plane },
  { kind: 'seagull', x: 219, z: 930, plane: 0 as Plane },
] as const;

const ASGARNIA_SOUTH_ZONES: readonly ZoneDef[] = [
  {
    id: 'port_sarim',
    name: 'Port Sarim',
    minX: 212,
    maxX: 288,
    minZ: 766,
    maxZ: 874,
    biome: 'temperate',
    musicTrack: 'sea_shanty_2',
    skyHex: '#7CC0EE',
    fogStart: 85,
    fogEnd: 245,
  },
  {
    id: 'rimmington',
    name: 'Rimmington',
    minX: 135,
    maxX: 202,
    minZ: 792,
    maxZ: 860,
    biome: 'temperate',
    musicTrack: 'long_way_home',
    skyHex: '#8CC4EA',
    fogStart: 85,
    fogEnd: 240,
  },
  {
    id: 'rimmington_mine',
    name: 'Rimmington Mine',
    minX: 173,
    maxX: 198,
    minZ: 793,
    maxZ: 813,
    biome: 'temperate',
    musicTrack: 'long_way_home',
    skyHex: '#8CC4EA',
    fogStart: 85,
    fogEnd: 240,
  },
  {
    id: 'clan_camp',
    name: 'Clan Camp',
    minX: 160,
    maxX: 198,
    minZ: 735,
    maxZ: 762,
    biome: 'temperate',
    musicTrack: 'long_way_home',
    skyHex: '#8CC4EA',
    fogStart: 85,
    fogEnd: 240,
  },
  {
    id: 'mudskipper_point',
    name: 'Mudskipper Point',
    minX: 192,
    maxX: 242,
    minZ: 874,
    maxZ: 952,
    biome: 'island',
    musicTrack: 'sea_shanty_2',
    skyHex: '#80C4EE',
    fogStart: 85,
    fogEnd: 245,
  },
];

let nextAsgarniaNpcId = 21001;
function npc(typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): NpcSpawnDef {
  return { id: nextAsgarniaNpcId++, typeId, x, z, plane, facing };
}

const ASGARNIA_SOUTH_NPCS: readonly NpcSpawnDef[] = [
  // Port Sarim Waterfront Shops, Pub, Jetties & Jail (Authentic Named OSRS NPCs!)
  npc('shop_rusty_anchor', 239, 777, 0, 128), // The Rusty Anchor bartender
  npc('redbeard_frank', 242, 783, 0, 192), // *Pirate's Treasure* quest starter!
  npc('pirate', 239, 779, 0, 64),
  npc('customs_officer', 251, 784, 0, 128), // Port Sarim Charter/Customs
  npc('shop_port_sarim_fishing', 231, 788, 0, 64), // Gerrant's Fishy Business
  npc('shop_betty', 230, 799, 0, 64), // Betty's Magic Emporium
  npc('wydin', 230, 810, 0, 64), // Wydin's Food Store (*Pirate's Treasure*!)
  npc('grum', 230, 824, 0, 64), // Grum's Gold Exchange
  npc('shop_brian', 230, 834, 0, 64), // Brian's Battleaxe Bazaar
  npc('monk', 230, 846, 0, 64), // Port Sarim Chapel
  npc('monk', 258, 800, 0, 192), // Entrana Monk on Jetty 1
  npc('seaman_lorris', 258, 820, 0, 192), // Karamja Charter Seaman on Jetty 2
  npc('captain_tock', 256, 838, 0, 192), // *The Corsair Curse* Captain on Jetty 3!
  npc('veos', 252, 853, 0, 192), // *X Marks the Spot* dockside Jetty 4!
  npc('guard', 227, 864, 0, 0), // Port Sarim Jail Guards
  npc('guard', 235, 864, 0, 0),
  npc('wormbrain', 229, 858, 0, 128), // Wormbrain in Jail Cell 2!
  npc('pirate', 234, 858, 0, 128),
  npc('man', 242, 796, 0, 64),
  npc('woman', 242, 828, 0, 192),

  // Coastal Seagulls perched along all 4 Port Sarim jetties & Mudskipper Point!
  npc('seagull', 251, 800, 0, 64),
  npc('seagull', 270, 800, 0, 192),
  npc('seagull', 254, 820, 0, 128),
  npc('seagull', 271, 838, 0, 0),
  npc('seagull', 250, 853, 0, 64),
  npc('seagull', 206, 934, 0, 128),
  npc('seagull', 219, 930, 0, 192),

  // Rimmington Village (9 Horizontal-Log Cabins) & Rimmington Mine
  npc('shop_rimmington_general', 160, 819, 0, 64), // Rimmington General Store
  npc('hetty', 171, 815, 0, 128), // Hetty (*Witch's Potion*!)
  npc('wise_old_man', 146, 832, 0, 64), // Chemist's Laboratory
  npc('rommik', 160, 833, 0, 64), // Rommik's Crafty Supplies
  npc('brian_archery', 170, 836, 0, 0), // Brian's Archery Supplies
  npc('man', 174, 824, 0, 192),
  npc('woman', 167, 827, 0, 64),
  npc('man', 160, 846, 0, 0),
  npc('woman', 171, 846, 0, 128),
  npc('rat', 172, 804, 0, 64), // Rats for *Witch's Potion* rat's tail!
  npc('rat', 176, 807, 0, 192),

  // Crafting Guild & Hobgoblin Peninsula
  npc('guildmaster', 138, 753, 0, 128),
  npc('ellis_tanner', 138, 753, 1, 128),
  npc('cow', 154, 756, 0, 64),
  npc('cow', 155, 759, 0, 192),
  npc('dairy_cow', 152, 761, 0, 0),
  npc('hobgoblin', 127, 769, 0, 128),
  npc('hobgoblin', 131, 773, 0, 64),

  // 3F Melzar's Maze (Real Color-Key Guardians: Rats, Ghosts, Skeletons, Zombies, Melzar, Lesser Demon!)
  npc('giant_rat', 135, 784, 0, 64),
  npc('ghost', 143, 784, 0, 192), // Orange Key Ghost!
  npc('skeleton', 136, 792, 0, 0), // Yellow Key Skeleton!
  npc('skeleton', 144, 791, 0, 192),
  npc('zombie', 136, 784, 1, 64), // Blue Key Zombie!
  npc('zombie', 144, 785, 1, 192),
  npc('melzar_the_mad', 136, 788, 2, 64), // Magenta Key Boss!
  npc('lesser_demon', 144, 787, 2, 192), // Green Key Guardian!

  // Clan Camp & White Knight Camp
  npc('banker', 170, 740, 0, 128),
  npc('man', 180, 749, 0, 128),
  npc('woman', 168, 748, 0, 64),
  npc('white_knight', 206, 798, 0, 128),
  npc('white_knight', 214, 802, 0, 192),
  npc('guard', 208, 805, 0, 0),

  // Asgarnian Peninsula, Thurgo's Hut & Mudskipper Point
  npc('thurgo', 228, 896, 0, 192), // Imcando Dwarf (*The Knight's Sword*!)
  npc('pirate', 218, 875, 0, 64),
  npc('skeleton', 208, 872, 0, 192),
  npc('giant_rat', 214, 926, 0, 128),
  npc('imp', 210, 935, 0, 64),
];

function paintWaterRect(wb: WorldBuilder, x1: number, z1: number, x2: number, z2: number): void {
  for (let z = z1; z <= z2; z++) {
    for (let x = x1; x <= x2; x++) {
      if (!wb.inBounds(x, z)) continue;
      const idx = z * WORLD_SIZE + x;
      wb.underlays[idx] = TileUnderlay.WATER_BED;
      wb.overlays[idx] = TileOverlay.WATER_OCEAN;
      wb.overlayShapes[idx] = 1;
      wb.collision[idx] |= CollisionFlag.WATER;
    }
  }
}

export const asgarniaSouthRegion: RegionModule = {
  id: 'asgarnia_south',
  name: 'Port Sarim, Rimmington, Crafting Guild, Melzars Maze & Mudskipper Point',
  bounds: { minX: 112, maxX: 295, minZ: 735, maxZ: 955 },
  zones: ASGARNIA_SOUTH_ZONES,
  npcSpawns: ASGARNIA_SOUTH_NPCS,

  build(wb: WorldBuilder): void {
    // =========================================================================
    // 1. PORT SARIM SHELTERED N-S HARBOR BAY & 4 CRISP 3-TILE EAST JETTIES (#410!)
    // =========================================================================
    // Mark strictly urban town centers + harbor + guild + maze as authored (so ref canopy groves fill rural woods!)
    wb.markHandAuthored(214, 768, 286, 872);
    wb.markHandAuthored(138, 795, 197, 853);
    wb.markHandAuthored(124, 737, 170, 798);
    wb.markHandAuthored(162, 736, 222, 811);
    wb.markHandAuthored(192, 864, 248, 950);

    wb.fillRect(0, 214, 768, 244, 868, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.fillRect(0, 245, 770, 279, 791, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);

    // Guarantee crisp open WATER_OCEAN across Port Sarim's N-S Harbor Bay (x: 246..288, z: 793..870)
    paintWaterRect(wb, 246, 793, 288, 870);
    // Crisp 4-tile stone Harbor Quay Promenade (x: 241..244, z: 786..856)
    wb.fillRect(0, 241, 786, 244, 856, TileUnderlay.DIRT_EARTH, TileOverlay.COBBLESTONE, true);

    // 4 Authentic CRISP 3-TILE EAST-POINTING Harbor Jetties (exact z09_rimmington_portsarim.png!)
    wb.paintBridge(244, 800, 275, 800, TileOverlay.CASTLE_FLAGSTONE, 3);
    wb.paintBridge(244, 820, 275, 820, TileOverlay.DOCK_WOOD, 3);
    wb.paintBridge(244, 838, 275, 838, TileOverlay.DOCK_WOOD, 3);
    wb.paintBridge(244, 853, 273, 853, TileOverlay.DOCK_WOOD, 3);

    // 5 Moored Sailing Ships floating 100% over WATER_OCEAN across the busy Port Sarim jetties!
    wb.addProp({
      modelId: 'sailing_ship', category: 'ship_charter', name: 'Port Sarim Merchant Vessel',
      examine: 'Unloading Falador wool and Asgarnian timber at the north quay.',
      x: 263, z: 795, width: 3, depth: 2, rotation: 1, actions: ['Examine'],
    });
    wb.addProp({
      modelId: 'sailing_ship', category: 'ship_charter', name: 'Monk Ship to Entrana',
      examine: 'Bound for the peaceful isle of Entrana (no weapons allowed!).',
      x: 262, z: 809, width: 3, depth: 2, rotation: 1, actions: ['Board', 'Examine'],
    });
    wb.addProp({
      modelId: 'sailing_ship', category: 'ship_charter', name: 'Karamja Charter Ship',
      examine: 'Sails across the bay to Musa Point on Karamja (30 gp).',
      x: 262, z: 829, width: 3, depth: 2, rotation: 1, actions: ['Sail-Karamja', 'Examine'],
      transition: { kind: 'ship_charter', fromPlane: 0, fromX: 262, fromZ: 829, portalDest: { plane: 0, x: 145, z: 885 }, tollCostGp: 30 },
    });
    wb.addProp({
      modelId: 'sailing_ship', category: 'ship_charter', name: 'Corsair Cove Vessel',
      examine: 'Captain Tock sails to Corsair Cove from this berth.',
      x: 262, z: 845, width: 3, depth: 2, rotation: 1, actions: ['Board', 'Examine'],
      transition: { kind: 'ship_charter', fromPlane: 0, fromX: 262, fromZ: 845, portalDest: { plane: 0, x: 74, z: 974 } },
    });
    wb.addProp({
      modelId: 'sailing_ship', category: 'ship_charter', name: 'The Lady Lumbridge',
      examine: 'A weathered crandorian ship awaiting repair for Dragon Slayer.',
      x: 260, z: 861, width: 3, depth: 2, rotation: 1, actions: ['Board', 'Examine'], questTag: 'dragon_slayer_ship',
    });

    for (const pz of [800, 820, 838, 853]) {
      wb.addProp({ modelId: 'dock_bollard', name: 'Mooring bollard', examine: 'Heavy timber rope post.', x: 248, z: pz - 1 });
      wb.addProp({ modelId: 'dock_bollard', name: 'Mooring bollard', examine: 'Heavy timber rope post.', x: 264, z: pz - 1 });
      wb.addProp({ modelId: 'dock_bollard', name: 'Mooring bollard', examine: 'Heavy timber rope post.', x: 272, z: pz + 1 });
      wb.addProp({ modelId: 'fishing_crates', name: 'Harbor crates', examine: 'Smells strongly of sardines and herring.', x: 253, z: pz + 1 });
      wb.addProp({ modelId: 'barrel', name: 'Tar barrel', examine: 'Seals wooden ship hulls.', x: 266, z: pz + 1 });
      wb.addProp({ modelId: 'lamp_post', name: 'Pier lantern', examine: 'Guides ships through harbor fog.', x: 243, z: pz - 1 });
    }
    wb.addProp({ modelId: 'anchor_iron', name: 'Ship anchor', examine: 'Rusty forged iron harbor anchor.', x: 243, z: 814 });
    wb.addProp({ modelId: 'anchor_iron', name: 'Ship anchor', examine: 'Rusty forged iron harbor anchor.', x: 243, z: 844 });
    wb.addProp({ modelId: 'wooden_cart', name: 'Cargo wagon', examine: 'Hauls crates along the Port Sarim quay.', x: 241, z: 806 });
    wb.addProp({ modelId: 'wooden_cart', name: 'Fish cart', examine: 'Loaded with salted Port Sarim herring.', x: 241, z: 833 });
    wb.addProp({ modelId: 'signpost', name: 'Port Sarim Harbor Sign', examine: 'North: Falador | West: Rimmington | East: Entrana, Karamja & Corsair Cove.', x: 241, z: 790 });
    wb.addProp({ modelId: 'rowboat', name: 'Harbor skiff', examine: 'A small wooden rowboat.', x: 248, z: 858 });
    wb.addProp({ modelId: 'rowboat', name: 'Fishing dinghy', examine: 'Tethered along the north harbor wall.', x: 252, z: 795 });
    wb.addProp({ modelId: 'rowboat', name: 'Moored rowboat', examine: 'Gently bobs beside the stone pier.', x: 249, z: 811 });
    wb.addProp({
      modelId: 'fishing_spot', category: 'fishing_spot', name: 'Fishing spot',
      examine: 'Herring and sardines dart beneath the jetties.',
      x: 275, z: 821, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'herring',
    });
    wb.addProp({
      modelId: 'fishing_spot', category: 'fishing_spot', name: 'Fishing spot',
      examine: 'Shimmering harbor shoal.',
      x: 275, z: 839, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'sardine',
    });

    // =========================================================================
    // 2. PRESERVE EXACT ORGANIC REFERENCE COASTLINES + NARROW 2-TILE LANDBRIDGE!
    // =========================================================================
    for (let z = 736; z <= 948; z++) {
      for (let x = 120; x <= 244; x++) {
        if (!wb.inBounds(x, z)) continue;
        const idx = z * WORLD_SIZE + x;
        if (wb.overlays[idx] === TileOverlay.WATER_RIVER) {
          wb.underlays[idx] = TileUnderlay.GRASS_LUMBRIDGE;
          wb.overlays[idx] = TileOverlay.NONE;
          wb.overlayShapes[idx] = 0;
          wb.collision[idx] &= ~CollisionFlag.WATER;
        }
      }
    }
    // Sweeping golden coastal beaches around Asgarnian Peninsula, Thurgo's Cove & Mudskipper Point (`osrs.world` cmp-s03!)
    for (let z = 876; z <= 912; z++) {
      for (let x = 198; x <= 238; x++) {
        if (!wb.inBounds(x, z)) continue;
        const idx = z * WORLD_SIZE + x;
        if (wb.collision[idx] & CollisionFlag.WATER) continue;
        let distWater = 9;
        for (let r = 1; r <= 5 && distWater > r; r++) {
          for (const [dx, dz] of [[r,0],[-r,0],[0,r],[0,-r],[r,r],[-r,r],[r,-r],[-r,-r]]) {
            const nx = x + dx, nz = z + dz;
            if (wb.inBounds(nx, nz) && (wb.collision[nz * WORLD_SIZE + nx] & CollisionFlag.WATER)) {
              distWater = r;
              break;
            }
          }
        }
        if (distWater <= 4 || (z >= 890 && x >= 216)) {
          wb.underlays[idx] = TileUnderlay.SAND_DESERT;
        }
      }
    }
    // Crisp 3-tile golden coastal sandbar landbridge (x: 214..216, z: 906..922) to Mudskipper Point!
    wb.fillRect(0, 214, 906, 216, 922, TileUnderlay.SAND_DESERT, TileOverlay.DIRT_PATH, true);
    for (let z = 922; z <= 948; z++) {
      for (let x = 194; x <= 228; x++) {
        if (!wb.inBounds(x, z)) continue;
        const idx = z * WORLD_SIZE + x;
        if (wb.collision[idx] & CollisionFlag.WATER) continue;
        // Wide golden sandy beaches ringing a lush central grassy dune crest (`osrs.world` cmp-s03!)
        let distWater = 9;
        for (let r = 1; r <= 4 && distWater > r; r++) {
          for (const [dx, dz] of [[r,0],[-r,0],[0,r],[0,-r]]) {
            const nx = x + dx, nz = z + dz;
            if (wb.inBounds(nx, nz) && (wb.collision[nz * WORLD_SIZE + nx] & CollisionFlag.WATER)) {
              distWater = r;
              break;
            }
          }
        }
        wb.underlays[idx] = distWater <= 3 ? TileUnderlay.SAND_DESERT : TileUnderlay.GRASS_MEADOW;
      }
    }

    // =========================================================================
    // 2b. WAVE 10 1:1 3D TOPOGRAPHY — PORT SARIM BLUFF, RIMMINGTON HILLS,
    //     SUNKEN MINE QUARRY, MELZAR BLUFF, CRAFTING TERRACE & MUDSKIPPER CHALK BLUFF!
    // =========================================================================
    // 1) Port Sarim Coastal Bluff (+1.8m) stepping gently down across the Quay (+0.85m) to +0.55m piers!
    wb.sculptPlateau(216, 768, 238, 868, 1.8, { apron: 5, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(245, 770, 276, 790, 1.6, { apron: 5, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(239, 786, 245, 858, 0.85, { apron: 4, mode: 'set', falloff: 'smooth' });
    // 2) Rimmington Coastal Hills (+2.4m, fixing SW Cabin -1.48m sinkhole!) + Sunken Ochre Mine Quarry (+0.35m)!
    wb.sculptPlateau(140, 804, 194, 854, 2.4, { apron: 8, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(178, 798, 193, 809, 0.35, { apron: 4, mode: 'set', falloff: 'steep' });
    // 3) Melzar's Maze Bluff (+3.2m) & Crafting Guild Terrace (+2.8m) + Clan/White Knight rolling hills!
    // Push west/SW ocean bay 4 tiles W/S away from Crafting Guild walls so 0 water tiles slice under SW/NW corners!
    wb.fillRect(0, 120, 746, 131, 756, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.fillRect(0, 120, 757, 127, 762, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.fillRect(0, 122, 763, 130, 765, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.sculptHill(140, 788, 18, 16, 3.2, { mode: 'max', flatTopRatio: 0.45 });
    wb.setBuildingTerrace(132, 781, 148, 795, 3.2, 4);
    wb.sculptPlateau(124, 738, 152, 763, 2.8, { apron: 5, mode: 'max', falloff: 'smooth' });
    wb.setBuildingTerrace(126, 748, 152, 762, 2.8, 4);
    wb.sculptHill(178, 748, 20, 16, 2.6, { mode: 'max', flatTopRatio: 0.4 });
    wb.sculptHill(209, 800, 18, 18, 2.3, { mode: 'max', flatTopRatio: 0.4 });
    // 4) Mudskipper Point White Chalk Bluff (+3.0m) -> Thurgo's Cove (+1.0m) -> Sandbar (+0.3m)!
    wb.sculptHill(218, 884, 14, 12, 3.0, { mode: 'max', falloff: 'steep' });
    wb.setBuildingTerrace(225, 893, 230, 898, 1.0, 3);
    // White chalk/limestone cliff face on the south-west bluff above Thurgo's sandy cove (`osrs.world` s18!)
    for (let z = 886; z <= 894; z++) {
      for (let x = 212; x <= 223; x++) {
        const idx = z * WORLD_SIZE + x;
        if ((wb.collision[idx] & CollisionFlag.WATER) === 0 && wb.overlays[idx] === TileOverlay.NONE) {
          wb.underlays[idx] = TileUnderlay.MOUNTAIN_ROCK;
        }
      }
    }

    // =========================================================================
    // 3. CRISP 2-TILE COUNTRY ROADS & RUSTIC RIMMINGTON CROSSROADS (`osrs.world` cmp-s13!)
    // =========================================================================
    wb.paintWindingRoad([[244, 759], [239, 772], [239, 786], [239, 854], [231, 868]], TileOverlay.COBBLESTONE, 2);
    wb.paintWindingRoad([[226, 826], [202, 826], [171, 826], [150, 826]], TileOverlay.DIRT_PATH, 2);
    // Rustic packed-dirt Rimmington crossroads with cozy 3x3 cobble apron around the village well!
    wb.fillRect(0, 166, 822, 175, 830, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.DIRT_PATH, true);
    wb.fillRect(0, 170, 825, 172, 827, TileUnderlay.DIRT_EARTH, TileOverlay.COBBLESTONE, true);
    wb.paintWindingRoad([[171, 821], [180, 808], [198, 802], [210, 798], [218, 768], [220, 740]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[196, 796], [182, 764], [180, 748], [192, 740]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[154, 818], [151, 792], [146, 766], [140, 736]], TileOverlay.DIRT_PATH, 2);
    wb.paintWindingRoad([[230, 868], [216, 874], [222, 896], [215, 910], [215, 926], [213, 932]], TileOverlay.DIRT_PATH, 2);

    // =========================================================================
    // 4. ALL 14 PORT SARIM WATERFRONT BUILDINGS (Authentic Cream Harbor Tudor & Brown Roofs — cmp-s14!)
    // =========================================================================
    const psRoof = '#5C432A';
    const psWall = '#E4DCC6';

    // [1] The Rusty Anchor Pub (cozy 8x7: 235..242, 774..780)
    wb.buildCompositeStructure({
      name: 'The Rusty Anchor',
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 235, maxX: 242, minZ: 774, maxZ: 780 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 239, z: 780, edge: 'S' }, { x: 235, z: 777, edge: 'W' }],
      props: [
        { modelId: 'bar_counter', name: 'Rusty Anchor bar', examine: 'Serves grog and Asgarnian Ale.', x: 238, z: 775 },
        { modelId: 'beer_keg', name: 'Rum barrel', examine: 'Smuggled straight from Karamja?', x: 236, z: 775 },
        { modelId: 'fireplace', name: 'Pub hearth', examine: 'Dries salt-soaked cloaks.', x: 241, z: 775 },
        { modelId: 'table', name: 'Sailor table', examine: 'Carved with anchor marks.', x: 237, z: 779 },
        { modelId: 'table', name: 'Sailor table', examine: 'Spilled grog.', x: 241, z: 779 },
        { modelId: 'chair', name: 'Tavern stool', examine: 'Sturdy weathered stool.', x: 236, z: 779 },
        { modelId: 'chair', name: 'Tavern stool', examine: 'Sturdy weathered stool.', x: 241, z: 777 },
        { modelId: 'candelabra_stand', name: 'Pub candelabra', examine: 'Flickers warmly through sea mist.', x: 236, z: 777 },
        { modelId: 'rug_woven_oval', name: 'Tavern rug', examine: 'Salt-stained woven carpet.', x: 239, z: 778, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_inn', name: 'Rusty Anchor sign', examine: 'The Rusty Anchor Inn.', x: 240, z: 781, solid: false });

    // [2] Port Sarim Charter & Customs Office (cozy 7x6: 248..254, 781..786)
    wb.buildCompositeStructure({
      name: 'Port Sarim Charter Office',
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 248, maxX: 254, minZ: 781, maxZ: 786 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 251, z: 786, edge: 'S' }],
      props: [
        { modelId: 'study_desk_scrolls', name: 'Shipping manifest desk', examine: 'Logs every vessel docking in Port Sarim.', x: 251, z: 782 },
        { modelId: 'crate', name: 'Customs crate', examine: 'Confiscated Karamjan rum.', x: 249, z: 784 },
        { modelId: 'bookcase', name: 'Port ledgers', examine: 'Tariffs and ship registries.', x: 253, z: 782 },
        { modelId: 'barrel', name: 'Seized cargo', examine: 'Marked for customs inspection.', x: 253, z: 785 },
        { modelId: 'candelabra_stand', name: 'Office candelabra', examine: 'Lights the harbor charts.', x: 249, z: 782 },
        { modelId: 'rug_woven_oval', name: 'Office rug', examine: 'Navy-blue harbor office rug.', x: 251, z: 784, solid: false },
      ],
    });

    // [3] North Docks Warehouse (cozy 7x6: 258..264, 775..780)
    wb.buildCompositeStructure({
      name: 'Port Sarim Warehouse',
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 258, maxX: 264, minZ: 775, maxZ: 780 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 261, z: 780, edge: 'S' }],
      props: [
        { modelId: 'fishing_crates', name: 'Cargo crates', examine: 'Export timber and ores.', x: 259, z: 776 },
        { modelId: 'barrel', name: 'Salt pork barrel', examine: 'Ship rations.', x: 263, z: 776 },
        { modelId: 'wooden_cart', name: 'Hand cart', examine: 'Hauls crates to the piers.', x: 262, z: 779 },
        { modelId: 'crate', name: 'Spice crates', examine: 'Imported from Karamja.', x: 259, z: 779 },
        { modelId: 'flour_sacks', name: 'Grain sacks', examine: 'Stacked export sacks.', x: 261, z: 776 },
        { modelId: 'standing_brazier', name: 'Warehouse brazier', examine: 'Keeps the damp sea chill out.', x: 263, z: 778 },
      ],
    });

    // [4] East Pierhouse (cozy 6x6: 269..274, 778..783) + Spirit Tree Patch (262, 787)!
    wb.buildCompositeStructure({
      name: 'East Pierhouse',
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'thatch_gable', roofColor: '#967A44', wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 269, maxX: 274, minZ: 778, maxZ: 783 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 269, z: 781, edge: 'W' }],
      props: [
        { modelId: 'table', name: 'Harbormaster table', examine: 'Nautical charts.', x: 272, z: 780 },
        { modelId: 'barrel', name: 'Rope barrel', examine: 'Coiled hemp mooring rope.', x: 273, z: 782 },
        { modelId: 'bed_wood', name: 'Watchman bunk', examine: 'Cozy harbor watch bed.', x: 272, z: 779 },
        { modelId: 'crate', name: 'Lantern oil crate', examine: 'Spares for the pier lamps.', x: 270, z: 779 },
        { modelId: 'candelabra_stand', name: 'Pierhouse candelabra', examine: 'Warm glow visible from the bay.', x: 270, z: 782 },
        { modelId: 'rug_woven_oval', name: 'Pierhouse rug', examine: 'Woven wool floor mat.', x: 271, z: 781, solid: false },
      ],
    });
    wb.addProp({ modelId: 'spirit_tree', name: 'Spirit Tree Patch', examine: 'A sacred farming patch by the Port Sarim docks.', x: 262, z: 787 });

    // [5] Gerrant's Fishy Business (cozy 6x6: 229..234, 785..790)
    wb.buildCompositeStructure({
      name: "Gerrant's Fishy Business",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 229, maxX: 234, minZ: 785, maxZ: 790 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 234, z: 788, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Tackle counter', examine: 'Lobster pots, harpoons, nets and bait.', x: 230, z: 786 },
        { modelId: 'fishing_crates', name: 'Fish barrels', examine: 'Packed on crushed ice.', x: 230, z: 789 },
        { modelId: 'shop_shelves_stocked', name: 'Bait & rod shelf', examine: 'Feathers, rods and harpoons.', x: 233, z: 786 },
        { modelId: 'barrel', name: 'Brine barrel', examine: 'Salted Port Sarim sardines.', x: 232, z: 789 },
        { modelId: 'candelabra_stand', name: 'Shop candelabra', examine: 'Brightens the tackle shop.', x: 233, z: 789 },
        { modelId: 'rug_woven_oval', name: 'Shop mat', examine: 'Smells faintly of lobster.', x: 232, z: 788, solid: false },
      ],
    });

    // [6] Betty's Magic Emporium (cozy 6x6: 228..233, 796..801)
    wb.buildCompositeStructure({
      name: "Betty's Magic Emporium",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: '#563D26', wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 228, maxX: 233, minZ: 796, maxZ: 801 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ x: 233, z: 799, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Rune counter', examine: 'Elemental runes and wizard hats.', x: 229, z: 797 },
        { modelId: 'cauldron_witch', name: "Betty's cauldron", examine: 'Bubbles softly.', x: 229, z: 800 },
        { modelId: 'witch_shelf_ingredients', name: 'Magic shelf', examine: 'Glowing jars of eye of newt.', x: 232, z: 797 },
        { modelId: 'bookcase', name: 'Spellbook shelf', examine: 'Arcane treatises on elemental runes.', x: 232, z: 800 },
        { modelId: 'candelabra_stand', name: 'Mystic candelabra', examine: 'Casts warm blue-gold light.', x: 229, z: 798 },
        { modelId: 'rug_woven_oval', name: 'Arcane rug', examine: 'Embroidered with runes.', x: 231, z: 799, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_staff', name: 'Magic Shop sign', examine: "Betty's Magic Emporium.", x: 234, z: 798, solid: false });

    // [7] Wydin's Food Store + Partitioned Backroom (cozy 7x8: 228..234, 808..815)
    wb.buildCompositeStructure({
      name: "Wydin's Food Store",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 228, maxX: 234, minZ: 808, maxZ: 815 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 234, z: 810, edge: 'E' }],
      partitions: [
        { plane: 0, axis: 'H', fixed: 812, from: 228, to: 234, edge: 'S', gaps: [{ at: 231, kind: 'door_wood' }] },
      ],
      props: [
        { modelId: 'shop_counter_wood', name: 'Food counter', examine: 'Fresh Port Sarim groceries.', x: 229, z: 809 },
        { modelId: 'shop_shelves_stocked', name: 'Grocery shelves', examine: 'Bread, cheese, bananas and spices.', x: 232, z: 809 },
        { modelId: 'barrel', name: 'Apple barrel', examine: 'Crisp orchard apples.', x: 229, z: 811 },
        { modelId: 'candelabra_stand', name: 'Grocery candelabra', examine: 'Warms the front store.', x: 233, z: 811 },
        { modelId: 'rug_woven_oval', name: 'Shop mat', examine: 'Tidy woven entry mat.', x: 232, z: 810, solid: false },
        {
          modelId: 'banana_crate', name: 'Karamjan banana crate',
          examine: 'Shipped from Luthas on Karamja — search carefully for smuggled rum!',
          x: 232, z: 814, actions: ['Search', 'Examine'], questTag: 'pirates_treasure_crate',
        },
        { modelId: 'crate', name: 'Storage crate', examine: 'Flour and apples.', x: 229, z: 814 },
        { modelId: 'flour_sacks', name: 'Backroom sacks', examine: 'Sacks of grain and sugar.', x: 230, z: 814 },
        { modelId: 'barrel', name: 'Vinegar cask', examine: 'Backroom pantry barrel.', x: 233, z: 814 },
      ],
    });

    // [8] Grum's Gold Exchange (cozy 6x6: 228..233, 821..826)
    wb.buildCompositeStructure({
      name: "Grum's Gold Exchange",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 228, maxX: 233, minZ: 821, maxZ: 826 }], floorOverlay: TileOverlay.WHITE_LIMESTONE }],
      doors: [{ x: 233, z: 824, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Jewellery counter', examine: 'Gold rings, necklaces and amulets.', x: 229, z: 822 },
        { modelId: 'shop_shelves_stocked', name: 'Gold display', examine: 'Gleaming gold jewellery.', x: 229, z: 825 },
        { modelId: 'stronghold_chest', name: 'Gold safebox', examine: 'Locked bullion strongbox.', x: 232, z: 822 },
        { modelId: 'candelabra_stand', name: 'Exchange candelabra', examine: 'Makes the gold shine.', x: 232, z: 825 },
        { modelId: 'rug_woven_oval', name: 'Showroom rug', examine: 'Gold-trimmed merchant rug.', x: 231, z: 824, solid: false },
      ],
    });

    // [9] Brian's Battleaxe Bazaar (cozy 6x6: 228..233, 831..836)
    wb.buildCompositeStructure({
      name: "Brian's Battleaxe Bazaar",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'hip_slate', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 228, maxX: 233, minZ: 831, maxZ: 836 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 233, z: 834, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Battleaxe counter', examine: 'Heavy bronze through adamant battleaxes.', x: 229, z: 832 },
        { modelId: 'weapon_rack', name: 'Axe rack', examine: 'Freshly sharpened steel axes.', x: 229, z: 835 },
        { modelId: 'armor_stand', name: 'Display armour', examine: 'Battle-tested warrior plate.', x: 232, z: 832 },
        { modelId: 'crate', name: 'Haft crate', examine: 'Ashwood battleaxe handles.', x: 232, z: 835 },
        { modelId: 'candelabra_stand', name: 'Bazaar light', examine: 'Warm wrought-iron stand.', x: 231, z: 832 },
        { modelId: 'rug_woven_oval', name: 'Bazaar rug', examine: 'Heavy woven floor rug.', x: 231, z: 834, solid: false },
      ],
    });
    wb.addProp({ modelId: 'shop_sign_sword', name: 'Battleaxe sign', examine: "Brian's Battleaxe Bazaar.", x: 234, z: 833, solid: false });

    // [10] Port Sarim Chapel (cozy 7x6: 227..233, 843..848)
    wb.buildCompositeStructure({
      name: 'Port Sarim Chapel',
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 227, maxX: 233, minZ: 843, maxZ: 848 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
      doors: [{ x: 233, z: 846, edge: 'E' }],
      windows: [{ x: 230, z: 843, edge: 'N', stained: true }, { x: 230, z: 848, edge: 'S', stained: true }],
      props: [
        { modelId: 'church_altar', category: 'altar', name: 'Saradomin Altar', examine: 'Sailors pray here for calm seas.', x: 228, z: 846, actions: ['Pray-at', 'Examine'] },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Weathered oak seating.', x: 231, z: 844 },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Weathered oak seating.', x: 231, z: 847 },
        { modelId: 'candelabra_stand', name: 'Altar candelabra', examine: 'Warm votive candles for sailors.', x: 228, z: 844 },
        { modelId: 'candelabra_stand', name: 'Altar candelabra', examine: 'Warm votive candles for sailors.', x: 228, z: 847 },
        { modelId: 'rug_woven_oval', name: 'Chapel runner', examine: 'Ceremonial sapphire rug.', x: 230, z: 846, solid: false },
      ],
    });

    // [11] Port Sarim Jail (223..238, 855..866 — 4 Cells + Guardhouse P0 + Warden's Upper Chamber P1 — f11-p1!)
    wb.buildCompositeStructure({
      name: 'Port Sarim Jail',
      wallKind: 'wall_castle', buildingStyle: 'medieval_stone',
      roofStyle: 'battlement', roofColor: '#5C5B58', wallColor: '#8B8780',
      floors: [
        { plane: 0, shapes: [{ minX: 223, maxX: 238, minZ: 855, maxZ: 866 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
        {
          plane: 1,
          shapes: [{ minX: 223, maxX: 238, minZ: 855, maxZ: 866 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 227, maxX: 234, minZ: 858, maxZ: 863, overlay: TileOverlay.RED_CARPET }],
        },
      ],
      doors: [{ plane: 0, x: 231, z: 866, edge: 'S' }],
      partitions: [
        {
          plane: 0, axis: 'H', fixed: 860, from: 223, to: 238, edge: 'S', wallKind: 'wall_iron_bars',
          gaps: [
            { at: 225, kind: 'gate_iron' },
            { at: 229, kind: 'gate_iron' },
            { at: 233, kind: 'gate_iron' },
            { at: 237, kind: 'gate_iron' },
          ],
        },
        { plane: 0, axis: 'V', fixed: 227, from: 855, to: 860, edge: 'E' },
        { plane: 0, axis: 'V', fixed: 231, from: 855, to: 860, edge: 'E' },
        { plane: 0, axis: 'V', fixed: 235, from: 855, to: 860, edge: 'E' },
        { plane: 1, axis: 'V', fixed: 226, from: 855, to: 866, edge: 'E', gaps: [{ at: 861, kind: 'door_wood' }] },
      ],
      props: [
        { modelId: 'prison_cell_bars', name: 'Iron cell grille', examine: 'Keeps Wormbrain securely behind bars.', x: 229, z: 860, solid: false },
        { modelId: 'prison_cell_bars', name: 'Iron cell grille', examine: 'Heavy forged bars.', x: 233, z: 860, solid: false },
        // Cell 1 (223..227, 855..860)
        { modelId: 'bed_wood', name: 'Prisoner bunk', examine: 'Hard oak plank cot.', x: 224, z: 856 },
        { modelId: 'barrel', name: 'Cell water bucket', examine: 'Stale prison water.', x: 226, z: 856 },
        { modelId: 'bone_pile', name: 'Gnawed bones', examine: 'Leftover prisoner scraps.', x: 224, z: 859 },
        // Cell 2 — Wormbrain's Cell (228..231, 855..860 — Wormbrain at 229,858!)
        { modelId: 'bed_wood', name: "Wormbrain's cot", examine: 'Goblin bedding covered in crumbs.', x: 228, z: 856 },
        { modelId: 'crate', name: 'Cell crate', examine: 'Wormbrain keeps stolen trinkets here.', x: 231, z: 856 },
        // Cell 3 — Pirate's Cell (232..235, 855..860 — Pirate at 234,858!)
        { modelId: 'bed_wood', name: 'Pirate bunk', examine: 'Carved with tallies of days served.', x: 232, z: 856 },
        { modelId: 'barrel', name: 'Empty rum cask', examine: 'Long since drunk dry.', x: 235, z: 856 },
        // Cell 4 (236..238, 855..860)
        { modelId: 'bed_wood', name: 'Cell cot', examine: 'Waiting for the next ruffian.', x: 236, z: 856 },
        { modelId: 'dungeon_iron_cage', name: 'Iron gibbet cage', examine: 'Grim warning to smugglers.', x: 238, z: 856 },
        // Guardhouse Hall (223..238, 861..866 — Guards at 227,864 & 235,864!)
        { modelId: 'study_desk_scrolls', name: 'Jailer desk', examine: 'Prisoner manifests and cell keys.', x: 224, z: 863 },
        { modelId: 'chair', name: 'Jailer chair', examine: 'Worn guard seat.', x: 225, z: 865 },
        { modelId: 'bookcase', name: 'Bounty archive', examine: 'Wanted posters of Port Sarim pirates.', x: 224, z: 865 },
        { modelId: 'weapon_rack', name: 'Jailer weapons', examine: 'Clubs and shackles.', x: 237, z: 863 },
        { modelId: 'armor_stand', name: 'Guard armour', examine: 'Spare Port Sarim watch plate.', x: 237, z: 865 },
        { modelId: 'table', name: 'Guard mess table', examine: 'Bread, stew and keyrings.', x: 233, z: 863 },
        { modelId: 'standing_brazier', name: 'Jail brazier', examine: 'Warms the cold stone cellblock.', x: 227, z: 862 },
        { modelId: 'standing_brazier', name: 'Jail brazier', examine: 'Warms the cold stone cellblock.', x: 235, z: 862 },
        { modelId: 'barrel', name: 'Guard supply cask', examine: 'Torch pitch and iron chains.', x: 229, z: 865 },
        { modelId: 'rug_woven_oval', name: 'Guardroom rug', examine: 'Worn wool floor runner.', x: 231, z: 863, solid: false },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Jail staircase', examine: 'Climbs to the Warden upper quarters.',
          plane: 0, x: 238, z: 862, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 238, fromZ: 862, upDest: { plane: 1, x: 237, z: 862 } },
        },
        // Plane 1: Port Sarim Jail Warden's Upper Chamber (`osrs.world` f11-p1!)
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Jail staircase', examine: 'Descends back to the cellblock.',
          plane: 1, x: 238, z: 862, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 238, fromZ: 862, downDest: { plane: 0, x: 237, z: 862 } },
        },
        { modelId: 'dining_table_feast', name: 'Warden feast table', examine: 'Set on a rich crimson rug.', plane: 1, x: 230, z: 860 },
        { modelId: 'chair', name: 'Warden chair', examine: 'Carved harbor oak chair.', plane: 1, x: 229, z: 862 },
        { modelId: 'chair', name: 'Warden chair', examine: 'Carved harbor oak chair.', plane: 1, x: 232, z: 862 },
        { modelId: 'bed_wood', name: "Warden's four-poster bed", examine: 'Crimson quilted warden bed.', plane: 1, x: 224, z: 857 },
        { modelId: 'wardrobe', name: 'Warden wardrobe', examine: 'Presses of clean navy uniforms.', plane: 1, x: 224, z: 864 },
        { modelId: 'study_desk_scrolls', name: 'Warden ledger desk', examine: 'Bounties and Asgarnian warrants.', plane: 1, x: 228, z: 856 },
        { modelId: 'bookcase', name: 'Maritime law shelf', examine: 'Statutes of Port Sarim.', plane: 1, x: 235, z: 856 },
        { modelId: 'stronghold_chest', name: 'Bail strongbox', examine: 'Confiscated pirate gold.', plane: 1, x: 237, z: 856 },
        { modelId: 'armor_stand', name: 'Ceremonial Warden plate', examine: 'Gleaming steel captain armour.', plane: 1, x: 237, z: 865 },
        { modelId: 'candelabra_stand', name: 'Warden candelabra', examine: 'Warm golden glow over the red rug.', plane: 1, x: 228, z: 864 },
        { modelId: 'candelabra_stand', name: 'Warden candelabra', examine: 'Warm golden glow over the red rug.', plane: 1, x: 234, z: 864 },
      ],
    });
    wb.addProp({ modelId: 'stocks_pillory', name: 'Port Sarim Pillory', examine: 'Public punishment outside the jail.', x: 240, z: 863 });

    // [12..14] Cozy 5x6 West Harbor Cottages (Richly Furnished!)
    wb.buildCompositeStructure({
      name: 'West Harbor Cottage',
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'thatch_gable', roofColor: '#967A44', wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 217, maxX: 222, minZ: 783, maxZ: 788 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 222, z: 786, edge: 'E' }],
      props: [
        { modelId: 'bed_wood', name: 'Sailor bunk', examine: 'Smells of sea air.', x: 218, z: 784 },
        { modelId: 'fireplace', name: 'Cottage hearth', examine: 'Driftwood fire.', x: 218, z: 787 },
        { modelId: 'table', name: 'Sailor table', examine: 'Compass and hardtack.', x: 221, z: 784 },
        { modelId: 'barrel', name: 'Water cask', examine: 'Fresh drinking water.', x: 221, z: 787 },
        { modelId: 'rug_woven_oval', name: 'Sailor rug', examine: 'Braided rope mat.', x: 220, z: 786, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: "Dockmaster's Shed",
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 217, maxX: 222, minZ: 815, maxZ: 820 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 222, z: 818, edge: 'E' }],
      props: [
        { modelId: 'crate', name: 'Sailcloth crate', examine: 'Spare canvas sails.', x: 218, z: 816 },
        { modelId: 'fishing_crates', name: 'Net crates', examine: 'Mended trawl nets.', x: 218, z: 819 },
        { modelId: 'barrel', name: 'Pitch barrel', examine: 'Caulking tar for ship hulls.', x: 221, z: 816 },
        { modelId: 'table', name: 'Tally bench', examine: 'Harbor shipping tallies.', x: 221, z: 819 },
        { modelId: 'standing_brazier', name: 'Shed brazier', examine: 'Lights the dockmaster store.', x: 219, z: 817 },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Harbor Repair Shed',
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'slate_gable', roofColor: psRoof, wallColor: psWall,
      floors: [{ plane: 0, shapes: [{ minX: 217, maxX: 222, minZ: 837, maxZ: 842 }], floorOverlay: TileOverlay.COBBLESTONE }],
      doors: [{ x: 222, z: 840, edge: 'E' }],
      props: [
        { modelId: 'anvil', category: 'anvil', name: 'Harbor anvil', examine: 'Forges iron ship nails.', x: 219, z: 838, actions: ['Smith', 'Examine'] },
        { modelId: 'forge_bellows', name: 'Repair bellows', examine: 'Heats iron ship brackets.', x: 218, z: 841 },
        { modelId: 'crate', name: 'Shipwright planks', examine: 'Seasoned oak hull boards.', x: 221, z: 838 },
        { modelId: 'barrel', name: 'Quench barrel', examine: 'Saltwater cooling cask.', x: 221, z: 841 },
        { modelId: 'weapon_rack', name: 'Shipwright tools', examine: 'Saws, mallets and caulking irons.', x: 218, z: 839 },
      ],
    });

    // =========================================================================
    // 5. RIMMINGTON — 9 COZY CABINS (Authentic Brown Thatch/Shingle Roofs; Red on Chemist ONLY — cmp-s13!)
    // =========================================================================
    const logRoof = '#6A5233';
    const strawRoof = '#8E7546';
    const logWall = '#8B7249';

    wb.addProp({
      modelId: 'well', category: 'well', name: 'Rimmington Village Well',
      examine: 'A stepped stone well at the heart of Rimmington.',
      x: 171, z: 826, actions: ['Fill', 'Examine'],
    });
    wb.addProp({ modelId: 'bench', name: 'Village bench', examine: 'Rustic log bench.', x: 168, z: 822 });
    wb.addProp({ modelId: 'bench', name: 'Village bench', examine: 'Rustic log bench.', x: 174, z: 829 });
    wb.addProp({ modelId: 'lamp_post', name: 'Rimmington lamp', examine: 'Warm timber village lantern.', x: 166, z: 827 });

    // [1] Rimmington General Store (cozy 6x6: 157..162, 816..821)
    wb.buildCompositeStructure({
      name: 'Rimmington General Store',
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: strawRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 157, maxX: 162, minZ: 816, maxZ: 821 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 162, z: 819, edge: 'E' }, { x: 160, z: 821, edge: 'S' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'General Store counter', examine: 'Local Rimmington supplies.', x: 158, z: 817 },
        { modelId: 'barrel', name: 'Pickle barrel', examine: 'Country provisions.', x: 158, z: 820 },
        { modelId: 'shop_shelves_stocked', name: 'Village shelves', examine: 'Ropes, hammers and bronze hatchets.', x: 161, z: 817 },
        { modelId: 'crate', name: 'Dry goods crate', examine: 'Pots and tinderboxes.', x: 161, z: 820 },
        { modelId: 'candelabra_stand', name: 'Store candelabra', examine: 'Warm timber cabin light.', x: 158, z: 818 },
        { modelId: 'rug_woven_oval', name: 'Store mat', examine: 'Homespun rag rug.', x: 160, z: 819, solid: false },
      ],
    });

    // [2] Hetty's Witch House (cozy 7x6: 167..173, 812..817 — *Witch's Potion*!)
    wb.buildCompositeStructure({
      name: "Hetty's House",
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: logRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 167, maxX: 173, minZ: 812, maxZ: 817 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 170, z: 817, edge: 'S' }],
      props: [
        {
          modelId: 'cauldron_witch', name: "Hetty's Cauldron",
          examine: 'Simmers with dark purple witch potion!',
          x: 170, z: 814, actions: ['Drink-from', 'Examine'], questTag: 'witchs_potion_cauldron',
        },
        { modelId: 'witch_shelf_ingredients', name: 'Witch ingredients', examine: 'Eyes of newt, burnt meat, onions & rat tails.', x: 168, z: 813 },
        { modelId: 'bookcase', name: 'Potion grimoires', examine: 'Recipes for dark elixirs.', x: 172, z: 813 },
        { modelId: 'candelabra_stand', name: 'Witch candelabra', examine: 'Melted tallow candles.', x: 168, z: 816 },
        { modelId: 'table', name: 'Brewing table', examine: 'Mortar, pestle and onions.', x: 172, z: 816 },
        { modelId: 'rug_woven_oval', name: 'Witch rug', examine: 'Woven with arcane symbols.', x: 170, z: 816, solid: false },
      ],
    });

    // [3] Chemist's L-Shaped Laboratory (cozy notched L: 142..150, 829..836 — iconic red tile roof!)
    wb.buildCompositeStructure({
      name: "Chemist's House",
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'tile_gable', roofColor: '#8A4030', wallColor: '#DFDAC8',
      floors: [{
        plane: 0,
        shapes: [
          { minX: 142, maxX: 150, minZ: 829, maxZ: 833 },
          { minX: 142, maxX: 146, minZ: 834, maxZ: 836 },
        ],
        floorOverlay: TileOverlay.COBBLESTONE,
      }],
      roofParts: [
        { minX: 142, maxX: 150, minZ: 829, maxZ: 833, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#8A4030' },
        { minX: 142, maxX: 146, minZ: 834, maxZ: 836, roofStyle: 'tile_gable', ridgeAxis: 'z', roofColor: '#8A4030' },
      ],
      doors: [{ x: 150, z: 831, edge: 'E' }],
      props: [
        { modelId: 'witch_shelf_ingredients', name: 'Alchemical vials', examine: 'Distilling apparatus and potions.', x: 143, z: 830 },
        { modelId: 'study_desk_scrolls', name: 'Chemistry bench', examine: 'Beakers and notes on lamp oil.', x: 147, z: 830 },
        { modelId: 'cauldron_witch', name: 'Still', examine: 'Refines swamp tar into lamp oil.', x: 144, z: 835 },
        { modelId: 'bookcase', name: 'Alchemy journals', examine: 'Formulas for nitroglycerin and lamp oil.', x: 149, z: 830 },
        { modelId: 'barrel', name: 'Swamp tar barrel', examine: 'Pungent crude tar.', x: 143, z: 833 },
        { modelId: 'crate', name: 'Glassware crate', examine: 'Empty glass vials and retorts.', x: 145, z: 835 },
        { modelId: 'candelabra_stand', name: 'Lab candelabra', examine: 'Careful near the lamp oil!', x: 148, z: 832 },
        { modelId: 'rug_woven_oval', name: 'Lab rug', examine: 'Singed by past experiments.', x: 146, z: 831, solid: false },
      ],
    });
    wb.addFencePen(147, 834, 150, 836, { gate: { x: 150, z: 835, edge: 'E' } });

    // [4] Rommik's Crafty Supplies (cozy 6x6: 157..162, 830..835)
    wb.buildCompositeStructure({
      name: "Rommik's Crafty Supplies",
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: strawRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 157, maxX: 162, minZ: 830, maxZ: 835 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 162, z: 833, edge: 'E' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Crafting counter', examine: 'Chisels, ring moulds, needles and thread.', x: 158, z: 831 },
        { modelId: 'pottery_wheel', name: 'Craft wheel', examine: 'Rommik tests his clay here.', x: 158, z: 834 },
        { modelId: 'shop_shelves_stocked', name: 'Moulds & thread shelf', examine: 'Amulet moulds and spools of thread.', x: 161, z: 831 },
        { modelId: 'crate', name: 'Clay crate', examine: 'Fresh soft clay from Rimmington Mine.', x: 161, z: 834 },
        { modelId: 'candelabra_stand', name: 'Workshop light', examine: 'Warm brass candle stand.', x: 158, z: 832 },
        { modelId: 'rug_woven_oval', name: 'Craft rug', examine: 'Dusted with clay.', x: 160, z: 833, solid: false },
      ],
    });

    // [5] Brian's Archery Supplies (cozy 6x6: 167..172, 834..839)
    wb.buildCompositeStructure({
      name: "Brian's Archery Supplies",
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: logRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 167, maxX: 172, minZ: 834, maxZ: 839 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 170, z: 834, edge: 'N' }],
      props: [
        { modelId: 'shop_counter_wood', name: 'Archery counter', examine: 'Shortbows, longbows and steel arrows.', x: 168, z: 838 },
        { modelId: 'weapon_rack', name: 'Bow rack', examine: 'Oak and willow bows.', x: 171, z: 838 },
        { modelId: 'shop_shelves_stocked', name: 'Fletching shelves', examine: 'Bundles of arrow shafts and feathers.', x: 168, z: 835 },
        { modelId: 'barrel', name: 'Quiver barrel', examine: 'Filled with iron arrows.', x: 171, z: 835 },
        { modelId: 'candelabra_stand', name: 'Archery candelabra', examine: 'Lights the fletching counter.', x: 168, z: 836 },
        { modelId: 'rug_woven_oval', name: 'Archery rug', examine: 'Forest-green wool rug.', x: 170, z: 836, solid: false },
      ],
    });
    wb.addProp({ modelId: 'archery_target', name: 'Archery target', examine: 'Bullseye practice behind Brian shop.', x: 174, z: 837 });

    // [6..9] Remaining 4 Cozy 6x6 Horizontal-Log Cabins (Richly Furnished — Authentic Brown Thatch Roofs!)
    wb.buildCompositeStructure({
      name: 'Rimmington East Cabin',
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: strawRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 178, maxX: 183, minZ: 821, maxZ: 826 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 178, z: 824, edge: 'W' }],
      props: [
        { modelId: 'cooking_range', category: 'range', name: 'Cabin range', examine: 'Warm timber hearth.', x: 182, z: 822, actions: ['Cook', 'Examine'] },
        { modelId: 'table', name: 'Oak table', examine: 'Simple log furniture.', x: 180, z: 825 },
        { modelId: 'bed_wood', name: 'Timber bed', examine: 'Warm woollen quilt.', x: 182, z: 825 },
        { modelId: 'chair', name: 'Log chair', examine: 'Hand-carved pine seat.', x: 179, z: 822 },
        { modelId: 'barrel', name: 'Flour barrel', examine: 'Stored cabin rations.', x: 180, z: 822 },
        { modelId: 'rug_woven_oval', name: 'Cabin rug', examine: 'Woven hearth mat.', x: 180, z: 824, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Rimmington South-West Cabin',
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: logRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 157, maxX: 162, minZ: 843, maxZ: 848 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 160, z: 843, edge: 'N' }],
      props: [
        { modelId: 'fireplace', name: 'Stone hearth', examine: 'Crackling oak logs.', x: 158, z: 847 },
        { modelId: 'table', name: 'Table', examine: 'Miner supper.', x: 161, z: 846 },
        { modelId: 'bed_wood', name: 'Miner bed', examine: 'Sturdy timber bunk.', x: 158, z: 844 },
        { modelId: 'crate', name: 'Pickaxe crate', examine: 'Tools for Rimmington Mine.', x: 161, z: 844 },
        { modelId: 'rug_woven_oval', name: 'Cabin rug', examine: 'Warms the timber floor.', x: 160, z: 846, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Rimmington South-East Cabin',
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: strawRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 168, maxX: 173, minZ: 843, maxZ: 848 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 171, z: 843, edge: 'N' }],
      props: [
        { modelId: 'bed_wood', name: 'Bed', examine: 'Cozy cabin bed.', x: 169, z: 847 },
        { modelId: 'bookcase', name: 'Bookshelf', examine: 'Woodcraft manuals.', x: 172, z: 845 },
        { modelId: 'fireplace', name: 'Cabin hearth', examine: 'Warm glowing embers.', x: 169, z: 844 },
        { modelId: 'table', name: 'Tea table', examine: 'Clay mug and scones.', x: 172, z: 847 },
        { modelId: 'rug_woven_oval', name: 'Cabin rug', examine: 'Braided oval rug.', x: 171, z: 846, solid: false },
      ],
    });
    wb.buildCompositeStructure({
      name: 'Rimmington Portal Lodge',
      wallKind: 'wall_log_horizontal', buildingStyle: 'log_cabin',
      roofStyle: 'thatch_gable', roofColor: logRoof, wallColor: logWall,
      floors: [{ plane: 0, shapes: [{ minX: 146, maxX: 151, minZ: 812, maxZ: 817 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 151, z: 815, edge: 'E' }],
      props: [
        { modelId: 'study_desk_scrolls', name: 'Builder desk', examine: 'Plank orders from Phials.', x: 147, z: 813 },
        { modelId: 'crate', name: 'Plank crate', examine: 'Oak and teak construction planks.', x: 147, z: 816 },
        { modelId: 'barrel', name: 'Nail barrel', examine: 'Steel construction nails.', x: 150, z: 813 },
        { modelId: 'candelabra_stand', name: 'Lodge candelabra', examine: 'Lights the builder blueprints.', x: 150, z: 816 },
        { modelId: 'rug_woven_oval', name: 'Lodge rug', examine: 'Clean woven mat.', x: 149, z: 815, solid: false },
      ],
    });
    wb.addProp({
      modelId: 'mysterious_ruins', category: 'portal', name: 'House Portal',
      examine: 'Shimmering violet gateway to player-owned houses.',
      x: 146, z: 823, actions: ['Enter', 'Examine'],
    });

    // Rimmington Wheat Patch & Authentic Sunken Ochre Rimmington Mine Quarry (`osrs.world` v08 — carved via #717 API above!)
    wb.addCropPatch(188, 822, 196, 831, 'wheat', { fenced: true, gate: { x: 188, z: 827, edge: 'W' } });
    wb.fillRect(0, 175, 795, 196, 811, TileUnderlay.SOIL_FARM, TileOverlay.NONE, true);
    wb.addMiningRocks([
      { x: 177, z: 798, ore: 'clay' }, { x: 179, z: 797, ore: 'clay' },
      { x: 178, z: 800, ore: 'clay' }, { x: 181, z: 798, ore: 'clay' },
      { x: 184, z: 797, ore: 'copper' }, { x: 186, z: 798, ore: 'copper' },
      { x: 185, z: 800, ore: 'copper' }, { x: 188, z: 797, ore: 'copper' },
      { x: 191, z: 798, ore: 'tin' }, { x: 193, z: 799, ore: 'tin' },
      { x: 192, z: 801, ore: 'tin' }, { x: 194, z: 802, ore: 'tin' },
      { x: 179, z: 804, ore: 'iron' }, { x: 181, z: 806, ore: 'iron' },
      { x: 184, z: 806, ore: 'iron' }, { x: 187, z: 805, ore: 'iron' },
      { x: 189, z: 808, ore: 'iron' }, { x: 186, z: 809, ore: 'iron' },
      { x: 192, z: 806, ore: 'gold' }, { x: 194, z: 807, ore: 'gold' },
      { x: 191, z: 809, ore: 'gold' },
    ]);
    wb.addProp({ modelId: 'mining_cart_rails', name: 'Quarry cart', examine: 'Rimmington ore cart.', x: 184, z: 802 });

    // =========================================================================
    // 6. Y-SHAPED CRAFTING GUILD (Warm Brown Workshop Roof — `osrs.world` cmp-s19!) + REAR MINE YARD
    // =========================================================================
    wb.buildCompositeStructure({
      name: 'Crafting Guild',
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'hip_slate', roofColor: '#664B2C', wallColor: '#A6A298',
      floors: [
        {
          plane: 0,
          shapes: [
            { minX: 132, maxX: 145, minZ: 748, maxZ: 757 },
            { minX: 126, maxX: 134, minZ: 755, maxZ: 762 },
            { minX: 143, maxX: 150, minZ: 755, maxZ: 762 },
            { minX: 145, maxX: 151, minZ: 749, maxZ: 755 },
          ],
          floorOverlay: TileOverlay.CHECKER_MARBLE,
        },
        {
          plane: 1,
          shapes: [{ minX: 132, maxX: 145, minZ: 748, maxZ: 757 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
        },
      ],
      roofParts: [
        { minX: 132, maxX: 145, minZ: 748, maxZ: 757, plane: 1, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#664B2C' },
        { minX: 126, maxX: 134, minZ: 755, maxZ: 762, plane: 0, roofStyle: 'hip_slate', ridgeAxis: 'z', roofColor: '#664B2C' },
        { minX: 143, maxX: 150, minZ: 755, maxZ: 762, plane: 0, roofStyle: 'hip_slate', ridgeAxis: 'z', roofColor: '#664B2C' },
        { minX: 145, maxX: 151, minZ: 749, maxZ: 755, plane: 0, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#664B2C' },
      ],
      doors: [
        { plane: 0, x: 138, z: 757, edge: 'S' },
        { plane: 0, x: 138, z: 748, edge: 'N' },
      ],
      props: [
        // P0 West Pottery Wing (126..134, 755..762)
        { modelId: 'pottery_wheel', name: 'Pottery wheel', examine: 'Spin soft clay into pots and bowls.', x: 128, z: 757, actions: ['Form', 'Examine'] },
        { modelId: 'pottery_wheel', name: 'Pottery wheel', examine: 'Spin soft clay into pots and bowls.', x: 131, z: 760, actions: ['Form', 'Examine'] },
        { modelId: 'flour_sacks', name: 'Soft clay sacks', examine: 'Damp Rimmington potter clay.', x: 127, z: 760 },
        { modelId: 'shop_shelves_stocked', name: 'Pottery display', examine: 'Glazed bowls, pie dishes and urns.', x: 127, z: 756 },
        { modelId: 'table', name: 'Clay shaping table', examine: 'Wire cutters and glaze brushes.', x: 132, z: 757 },
        { modelId: 'candelabra_stand', name: 'Pottery candelabra', examine: 'Lights the spinning wheels.', x: 127, z: 758 },
        // P0 East Kiln & Goldsmith Wings (143..151, 749..762)
        { modelId: 'pottery_oven', name: 'Pottery oven', examine: 'Fires unfired pottery.', x: 146, z: 758, actions: ['Fire', 'Examine'] },
        { modelId: 'pottery_oven', name: 'Pottery oven', examine: 'Fires unfired pottery.', x: 148, z: 752, actions: ['Fire', 'Examine'] },
        { modelId: 'crate', name: 'Fired urn crate', examine: 'Finished guild pottery.', x: 149, z: 760 },
        { modelId: 'barrel', name: 'Glaze barrel', examine: 'Terracotta slip and water.', x: 144, z: 760 },
        { modelId: 'table', name: 'Gem cutting table', examine: 'Chisels for sapphires and diamonds.', x: 148, z: 750 },
        { modelId: 'standing_brazier', name: 'Kiln brazier', examine: 'Warm embers beside the pottery ovens.', x: 144, z: 756 },
        { modelId: 'shop_shelves_stocked', name: 'Goldsmith shelf', examine: 'Moulds and silver tiaras.', x: 150, z: 754 },
        // P0 Main Guild Hall (132..145, 748..757 — guildmaster at 138,753!)
        { modelId: 'well', category: 'sink', name: 'Guild sink', examine: 'Soften clay with fresh water.', x: 134, z: 750, actions: ['Fill', 'Examine'] },
        { modelId: 'spinning_wheel', category: 'spinning_wheel', name: 'Spinning wheel', examine: 'Master guild wheel.', x: 143, z: 750, actions: ['Spin', 'Examine'] },
        { modelId: 'bank_chest', category: 'bank_chest', name: 'Crafting Guild Bank Chest', examine: 'Convenient bank for master crafters.', x: 140, z: 750, actions: ['Bank', 'Examine'] },
        { modelId: 'bookcase', name: 'Mastercraft manuals', examine: 'Guild leatherwork and glassblowing texts.', x: 136, z: 749 },
        { modelId: 'study_desk_scrolls', name: 'Guildmaster desk', examine: 'Brown apron membership registry.', x: 141, z: 755 },
        { modelId: 'candelabra_stand', name: 'Guild candelabra', examine: 'Warm golden guild lighting.', x: 136, z: 755 },
        { modelId: 'candelabra_stand', name: 'Guild candelabra', examine: 'Warm golden guild lighting.', x: 144, z: 753 },
        { modelId: 'rug_woven_oval', name: 'Guild hall rug', examine: 'Woven amber-and-brown artisan carpet.', x: 138, z: 753, solid: false },
        { modelId: 'potted_plant', name: 'Guild planter', examine: 'Freshly potted ferns.', x: 133, z: 750 },
        { modelId: 'potted_plant', name: 'Guild planter', examine: 'Freshly potted ferns.', x: 144, z: 749 },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Guild stairs', examine: 'Ascends to the tanning loft.',
          plane: 0, x: 133, z: 754, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 133, fromZ: 754, upDest: { plane: 1, x: 134, z: 754 } },
        },
        {
          modelId: 'spiral_stairs', category: 'stairs', name: 'Guild stairs', examine: 'Descends to the guild floor.',
          plane: 1, x: 133, z: 754, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 133, fromZ: 754, downDest: { plane: 0, x: 134, z: 754 } },
        },
        // P1 Master Tanning & Leathercraft Loft (132..145, 748..757 — ellis_tanner at 138,753!)
        { modelId: 'shop_counter_wood', name: 'Tanner bench', examine: 'Tan cowhides into soft and hard leather.', plane: 1, x: 140, z: 751 },
        { modelId: 'crate', name: 'Hide crate', examine: 'Bundles of cowhide.', plane: 1, x: 143, z: 755 },
        { modelId: 'barrel', name: 'Tanning vat', examine: 'Oak-bark leather tanning solution.', plane: 1, x: 135, z: 750 },
        { modelId: 'barrel', name: 'Tanning vat', examine: 'Green dragonhide curing brine.', plane: 1, x: 137, z: 750 },
        { modelId: 'armor_stand', name: 'Master dhide display', examine: 'Stitched green and blue dragonhide.', plane: 1, x: 143, z: 750 },
        { modelId: 'shop_shelves_stocked', name: 'Leather rolls', examine: 'Soft leather, hard leather and thread.', plane: 1, x: 133, z: 750 },
        { modelId: 'table', name: 'Stitching table', examine: 'Needles, awls and chaps patterns.', plane: 1, x: 137, z: 755 },
        { modelId: 'chair', name: 'Artisan stool', examine: 'Leathercraft seating.', plane: 1, x: 139, z: 755 },
        { modelId: 'candelabra_stand', name: 'Loft candelabra', examine: 'Warm golden light for fine stitching.', plane: 1, x: 134, z: 756 },
        { modelId: 'candelabra_stand', name: 'Loft candelabra', examine: 'Warm golden light for fine stitching.', plane: 1, x: 144, z: 752 },
        { modelId: 'rug_woven_oval', name: 'Loft rug', examine: 'Tanned hide floor rug.', plane: 1, x: 138, z: 753, solid: false },
      ],
    });
    wb.addFencePen(125, 738, 148, 747, { kind: 'wall_stone', underlay: TileUnderlay.MOUNTAIN_ROCK });
    wb.addMiningRocks([
      { x: 128, z: 741, ore: 'clay' }, { x: 130, z: 740, ore: 'clay' },
      { x: 128, z: 744, ore: 'clay' }, { x: 131, z: 744, ore: 'clay' },
      { x: 134, z: 740, ore: 'silver' }, { x: 136, z: 741, ore: 'silver' },
      { x: 138, z: 740, ore: 'silver' }, { x: 135, z: 744, ore: 'silver' },
      { x: 141, z: 740, ore: 'gold' }, { x: 143, z: 741, ore: 'gold' },
      { x: 145, z: 740, ore: 'gold' }, { x: 144, z: 744, ore: 'gold' },
    ]);
    wb.addFencePen(150, 753, 158, 764, { gate: { x: 154, z: 764, edge: 'S' } });
    wb.addProp({ modelId: 'hay_bale', name: 'Hay bale', examine: 'Cattle feed.', x: 152, z: 755 });

    // =========================================================================
    // 7. 3-STORY MELZAR'S MAZE (Full-Coverage Dark Weathered Brown Wood Roof — Fixes `cmp-s12` Gap!)
    // =========================================================================
    wb.buildCompositeStructure({
      name: "Melzar's Maze",
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'hip_slate', roofColor: '#563F28', wallColor: '#807E76',
      floors: [
        { plane: 0, shapes: [{ minX: 132, maxX: 148, minZ: 781, maxZ: 795 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
        { plane: 1, shapes: [{ minX: 132, maxX: 148, minZ: 781, maxZ: 795 }], floorOverlay: TileOverlay.TIMBER_PLANK },
        { plane: 2, shapes: [{ minX: 132, maxX: 148, minZ: 781, maxZ: 795 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE },
      ],
      roofParts: [
        { minX: 132, maxX: 148, minZ: 781, maxZ: 795, plane: 2, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#563F28' },
      ],
      doors: [
        { plane: 0, x: 148, z: 788, edge: 'E', name: "Melzar's Maze Door", examine: 'Requires the Maze Key from Guildmaster.' },
      ],
      partitions: [
        { plane: 0, axis: 'V', fixed: 140, from: 781, to: 795, edge: 'E', gaps: [{ at: 784, kind: 'door_wood' }, { at: 792, kind: 'door_wood' }] },
        { plane: 0, axis: 'H', fixed: 788, from: 132, to: 148, edge: 'S', gaps: [{ at: 136, kind: 'door_wood' }, { at: 145, kind: 'door_wood' }] },
        { plane: 1, axis: 'V', fixed: 140, from: 781, to: 795, edge: 'E', gaps: [{ at: 785, kind: 'door_wood' }, { at: 792, kind: 'door_wood' }] },
        { plane: 1, axis: 'H', fixed: 788, from: 132, to: 148, edge: 'S', gaps: [{ at: 135, kind: 'door_wood' }, { at: 145, kind: 'door_wood' }] },
        { plane: 2, axis: 'V', fixed: 140, from: 781, to: 795, edge: 'E', gaps: [{ at: 788, kind: 'door_wood' }] },
      ],
      props: [
        {
          modelId: 'ladder', category: 'ladder', name: 'Maze ladder', examine: 'Climbs to the first floor of the maze.',
          plane: 0, x: 133, z: 794, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'ladder_up', fromPlane: 0, fromX: 133, fromZ: 794, upDest: { plane: 1, x: 134, z: 794 } },
        },
        {
          modelId: 'ladder', category: 'ladder', name: 'Maze ladder', examine: 'Returns to the ground floor.',
          plane: 1, x: 133, z: 794, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'ladder_down', fromPlane: 1, fromX: 133, fromZ: 794, downDest: { plane: 0, x: 134, z: 794 } },
        },
        {
          modelId: 'ladder', category: 'ladder', name: 'Upper maze ladder', examine: 'Ascends to Melzar the Mad.',
          plane: 1, x: 146, z: 783, actions: ['Climb-up', 'Examine'],
          transition: { kind: 'ladder_up', fromPlane: 1, fromX: 146, fromZ: 783, upDest: { plane: 2, x: 145, z: 783 } },
        },
        {
          modelId: 'ladder', category: 'ladder', name: 'Upper maze ladder', examine: 'Descends to the first floor.',
          plane: 2, x: 146, z: 783, actions: ['Climb-down', 'Examine'],
          transition: { kind: 'ladder_down', fromPlane: 2, fromX: 146, fromZ: 783, downDest: { plane: 1, x: 145, z: 783 } },
        },
        { modelId: 'crate', name: 'Dusty crate', examine: 'Cabbages and old bones.', plane: 0, x: 133, z: 782 },
        { modelId: 'table', name: 'Guardroom table', examine: 'Moldy scraps and keys.', plane: 0, x: 138, z: 786 },
        { modelId: 'crate', name: 'Rat-chewed crate', examine: 'Full of rotten cabbages.', plane: 0, x: 147, z: 782 },
        { modelId: 'barrel', name: 'Moldy barrel', examine: 'Smells terrible.', plane: 0, x: 147, z: 794 },
        { modelId: 'standing_brazier', name: 'Maze brazier', examine: 'Casts eerie shadows through the labyrinth.', plane: 0, x: 142, z: 782 },
        { modelId: 'standing_brazier', name: 'Maze brazier', examine: 'Flickering orange firelight.', plane: 0, x: 138, z: 793 },
        { modelId: 'standing_brazier', name: 'Maze brazier', examine: 'Lights the maze entry hall.', plane: 0, x: 146, z: 786 },
        { modelId: 'bone_pile', name: 'Adventurer bones', examine: 'Never found the right colored key.', plane: 0, x: 134, z: 790 },
        { modelId: 'bone_pile', name: 'Old bones', examine: 'Gnawed by giant rats.', plane: 0, x: 138, z: 783 },
        { modelId: 'dungeon_rubble', name: 'Crumbled stone', examine: 'Fallen ceiling masonry.', plane: 0, x: 146, z: 792 },
        { modelId: 'dungeon_iron_cage', name: 'Rusty cage', examine: 'A grim relic of Melzar madness.', plane: 0, x: 142, z: 794 },
        { modelId: 'bookcase', name: 'Madman notes', examine: 'Ramblings about cabbages and Crandor.', plane: 1, x: 133, z: 782 },
        { modelId: 'standing_brazier', name: 'Upper maze brazier', examine: 'Illuminates the zombie chambers.', plane: 1, x: 138, z: 786 },
        { modelId: 'standing_brazier', name: 'Upper maze brazier', examine: 'Lights the east landing.', plane: 1, x: 144, z: 793 },
        { modelId: 'weapon_rack', name: 'Rusted weapons', examine: 'Dull iron swords and shields.', plane: 1, x: 147, z: 790 },
        { modelId: 'crate', name: 'Cabbage crate', examine: 'Overflowing with cabbages.', plane: 1, x: 134, z: 791 },
        { modelId: 'barrel', name: 'Labyrinth cask', examine: 'Dusty pickled cabbages.', plane: 1, x: 133, z: 787 },
        { modelId: 'crate', name: 'Keymaster crate', examine: 'Broken colored padlocks.', plane: 1, x: 142, z: 794 },
        { modelId: 'bone_pile', name: 'Maze remains', examine: 'Scattered yellow skulls.', plane: 1, x: 142, z: 782 },
        { modelId: 'table', name: 'Madman table', examine: 'Covered in torn Crandor maps.', plane: 1, x: 138, z: 792 },
        { modelId: 'cauldron_witch', name: 'Melzar brew', examine: 'Cabbage-scented cauldron.', plane: 2, x: 134, z: 785 },
        { modelId: 'throne', name: "Melzar's chair", examine: 'Melzar the Mad broods here.', plane: 2, x: 134, z: 792 },
        { modelId: 'candelabra_stand', name: 'Sanctum candelabra', examine: 'Flickering wax tapers.', plane: 2, x: 134, z: 783 },
        { modelId: 'candelabra_stand', name: 'Sanctum candelabra', examine: 'Guards the Crandor chest.', plane: 2, x: 146, z: 792 },
        { modelId: 'bookcase', name: 'Crandor lore', examine: 'Torn maps of Elvarg island.', plane: 2, x: 138, z: 783 },
        { modelId: 'table', name: 'Warlock desk', examine: 'Mad notes on dragons and cabbages.', plane: 2, x: 138, z: 793 },
        { modelId: 'barrel', name: 'Sanctum cask', examine: 'Suspiciously glowing brew.', plane: 2, x: 142, z: 794 },
        { modelId: 'crate', name: 'Relic crate', examine: 'Salvaged ship charts.', plane: 2, x: 142, z: 782 },
        { modelId: 'bone_pile', name: 'Demon offering', examine: 'Charred bones beside the lesser demon.', plane: 2, x: 146, z: 789 },
        // Signature 6 crimson wall tapestries around Melzar's Maze P2 (`osrs.world` f09-p2 — wall-flush rotations!)
        { modelId: 'royal_tapestry_banner', name: 'Crimson Maze Tapestry', examine: 'A macabre crimson skull banner.', plane: 2, x: 136, z: 781, rotation: 0, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Crimson Maze Tapestry', examine: 'A macabre crimson skull banner.', plane: 2, x: 143, z: 781, rotation: 0, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Crimson Maze Tapestry', examine: 'A macabre crimson skull banner.', plane: 2, x: 136, z: 795, rotation: 2, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Crimson Maze Tapestry', examine: 'A macabre crimson skull banner.', plane: 2, x: 145, z: 795, rotation: 2, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Crimson Maze Tapestry', examine: 'A macabre crimson skull banner.', plane: 2, x: 132, z: 788, rotation: 3, solid: false },
        { modelId: 'royal_tapestry_banner', name: 'Crimson Maze Tapestry', examine: 'A macabre crimson skull banner.', plane: 2, x: 148, z: 788, rotation: 1, solid: false },
        { modelId: 'rug_woven_oval', name: 'Melzar carpet', examine: 'Faded crimson floor rug.', plane: 2, x: 136, z: 788, solid: false },
        {
          modelId: 'stronghold_chest', category: 'stronghold_chest', name: 'Crandor Map Chest',
          examine: 'Holds a torn map piece leading to Crandor!',
          plane: 2, x: 144, z: 792, actions: ['Open', 'Search', 'Examine'], questTag: 'dragon_slayer_melzar_chest',
        },
      ],
    });
    // Melzar's Maze Basement surface entrance (`#736` #2 -> DUNGEON_PORTALS.melzarsMazeBasement!)
    // Placed at (150, 786) beside the exit landing (150, 788) & East door (148, 788) so both remain 100% clear!
    wb.fillRect(0, 149, 785, 151, 787, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
    wb.addProp({
      modelId: 'trapdoor_open', category: 'trapdoor', name: "Melzar's Maze Basement Trapdoor",
      examine: "Descends into Melzar's Maze Basement (Magenta & Green doors, Lesser Demon & Crandor Map Chest!).",
      x: 150, z: 786, actions: ['Climb-down', 'Examine'],
      transition: {
        kind: 'trapdoor', fromPlane: 0, fromX: 150, fromZ: 786,
        portalDest: DUNGEON_PORTALS.melzarsMazeBasement.entry,
      },
    });
    wb.addCropPatch(156, 777, 168, 792, 'cabbage', { fenced: true, gate: { x: 156, z: 785, edge: 'W' } });
    wb.addProp({ modelId: 'scarecrow', name: 'Melzar Scarecrow', examine: 'Guards the cabbages outside the maze.', x: 162, z: 785 });

    // =========================================================================
    // 8. CLAN CAMP & WHITE KNIGHT CAMP + NORTH STONE CRATER
    // =========================================================================
    wb.buildCompositeStructure({
      name: 'Clan Camp Scribe Lodge',
      wallKind: 'wall_tudor', buildingStyle: 'tudor',
      roofStyle: 'thatch_gable', roofColor: '#8E7340', wallColor: '#DFDAC8',
      floors: [{ plane: 0, shapes: [{ minX: 165, maxX: 170, minZ: 745, maxZ: 750 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 170, z: 748, edge: 'E' }],
      props: [
        { modelId: 'study_desk_scrolls', name: 'Clan charter desk', examine: 'Register a Gielinor clan.', x: 167, z: 746 },
        { modelId: 'bookcase', name: 'Clan registry', examine: 'Lists of noble clans.', x: 166, z: 749 },
        { modelId: 'table', name: 'Banner table', examine: 'Freshly painted clan emblems.', x: 169, z: 746 },
        { modelId: 'candelabra_stand', name: 'Lodge candelabra', examine: 'Warm brass light.', x: 166, z: 746 },
        { modelId: 'crate', name: 'Vexillum crate', examine: 'Spare clan standards.', x: 169, z: 749 },
        { modelId: 'rug_woven_oval', name: 'Clan rug', examine: 'Woven ceremonial carpet.', x: 168, z: 748, solid: false },
      ],
    });
    wb.fillRect(0, 177, 743, 184, 750, TileUnderlay.GRASS_MEADOW, TileOverlay.WHITE_LIMESTONE, true);
    wb.addProp({ modelId: 'bank_chest', category: 'bank_chest', name: 'Clan Camp Bank Chest', examine: 'Access your bank at Clan Camp.', x: 170, z: 738, actions: ['Bank', 'Examine'] });
    wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Clan Pavilion', examine: 'Colorful clan recruitment awning.', x: 186, z: 745 });
    wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Clan campfire', examine: 'Roasting trout by the clan circle.', x: 180, z: 747, actions: ['Cook', 'Examine'] });
    wb.addProp({ modelId: 'bench', name: 'Camp bench', examine: 'Gather around the fire.', x: 178, z: 750 });
    wb.addProp({ modelId: 'castle_tower_flag', name: 'Clan Vexillum', examine: 'Stands tall above Clan Camp.', x: 182, z: 744, solid: false });

    wb.addFencePen(199, 793, 220, 808, {
      kind: 'wall_palisade',
      gate: { x: 209, z: 808, edge: 'S', kind: 'gate_wood' },
    });
    wb.addProp({ modelId: 'bazaar_tent_striped', name: 'White Knight Command Tent', examine: 'Forward command post watching Port Sarim.', x: 202, z: 795 });
    wb.addProp({ modelId: 'bazaar_tent_striped', name: 'White Knight Supply Tent', examine: 'Rations and spare armour.', x: 214, z: 795 });
    wb.addProp({ modelId: 'combat_dummy', name: 'Camp training dummy', examine: 'Squires drill here daily.', x: 204, z: 804 });
    wb.addProp({ modelId: 'archery_target', name: 'Camp target', examine: 'Crossbow practice.', x: 216, z: 804 });
    wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Campfire', examine: 'Warm garrison fire.', x: 209, z: 801, actions: ['Cook', 'Examine'] });
    wb.addProp({ modelId: 'banner_falador', name: 'White Knight standard', examine: 'Saradomin starburst flag.', x: 207, z: 807, solid: false });
    wb.addProp({ modelId: 'banner_falador', name: 'White Knight standard', examine: 'Saradomin starburst flag.', x: 211, z: 807, solid: false });
    wb.fillRect(0, 202, 766, 210, 774, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.COBBLESTONE, true);
    wb.addProp({ modelId: 'rock_boulder', name: 'Crater boulder', examine: 'Ancient weathered impact stone.', x: 206, z: 770 });

    // =========================================================================
    // 9. ASGARNIAN ICE DUNGEON TRAPDOOR, THURGO'S HUT & MUDSKIPPER POINT!
    // =========================================================================
    wb.fillRect(0, 211, 867, 213, 869, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.DIRT_PATH, true);
    wb.addProp({
      modelId: 'trapdoor_open', category: 'trapdoor', name: 'Asgarnian Ice Dungeon Trapdoor',
      examine: 'Cold frosty air rises from the ice cavern below (Blurite rocks, Ice Warriors & Ice Giants!).',
      x: 212, z: 868, actions: ['Climb-down', 'Examine'],
      transition: {
        kind: 'trapdoor', fromPlane: 0, fromX: 212, fromZ: 868,
        portalDest: DUNGEON_PORTALS.asgarnianIceDungeon.entry,
      },
    });
    wb.addProp({ modelId: 'signpost', name: 'Warning Sign', examine: 'Danger: Asgarnian Ice Dungeon below!', x: 215, z: 869 });

    // Thurgo's Cozy 6x6 Stone-and-Thatch Hut (225..230, 893..898)
    wb.buildCompositeStructure({
      name: "Thurgo's Hut",
      wallKind: 'wall_stone', buildingStyle: 'medieval_stone',
      roofStyle: 'thatch_gable', roofColor: '#967A44', wallColor: '#A6A092',
      floors: [{ plane: 0, shapes: [{ minX: 225, maxX: 230, minZ: 893, maxZ: 898 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
      doors: [{ x: 225, z: 896, edge: 'W' }],
      props: [
        { modelId: 'anvil', category: 'anvil', name: "Thurgo's anvil", examine: 'Capable of forging legendary Imcando Blurite swords.', x: 229, z: 894, actions: ['Smith', 'Examine'] },
        { modelId: 'fireplace', name: 'Cozy hearth', examine: 'Smells faintly of redberry pie!', x: 229, z: 897 },
        { modelId: 'table', name: 'Pie table', examine: 'Crumbs of Thurgo favourite redberry pie.', x: 226, z: 894 },
        { modelId: 'bed_wood', name: "Thurgo's bunk", examine: 'Short, sturdy dwarven bed.', x: 226, z: 897 },
        { modelId: 'barrel', name: 'Dwarven Stout cask', examine: 'Aged Imcando brew.', x: 228, z: 897 },
        { modelId: 'rug_woven_oval', name: 'Hut rug', examine: 'Sooty hearthside rug.', x: 227, z: 896, solid: false },
      ],
    });

    // Mudskipper Point (palms, marram grass, sculpted Fairy Ring A·I·Q & coastal fishing!)
    wb.addTreeGrove([
      { x: 204, z: 928, kind: 'palm' }, { x: 219, z: 926, kind: 'palm' },
      { x: 210, z: 940, kind: 'palm' }, { x: 226, z: 902, kind: 'palm' },
      { x: 200, z: 932, kind: 'palm' }, { x: 222, z: 936, kind: 'palm' },
    ]);
    wb.addProp({ modelId: 'fairy_mushroom_ring', name: 'Fairy Ring (A·I·Q)', examine: 'A mystical ring of glowing toadstools on Mudskipper Point.', x: 213, z: 932, solid: false });
    for (const [rx, rz] of [[203, 934], [206, 938], [220, 934], [216, 941], [215, 916]]) {
      wb.addProp({ modelId: 'river_cattails', name: 'Marram grass', examine: 'Tall coastal sea grass and cattails.', x: rx, z: rz, solid: false });
    }
    wb.addProp({
      modelId: 'fishing_spot', category: 'fishing_spot', name: 'Coastal Fishing Spot',
      examine: 'Ominous splashes near the Mudskipper Point surf.',
      x: 202, z: 936, solid: false, actions: ['Bait', 'Net', 'Examine'], resourceType: 'sardine',
    });
    wb.addProp({ modelId: 'pirate_chest_buried', name: 'Washed-up chest', examine: 'Half-buried in the Mudskipper sands.', x: 220, z: 938 });

    // =========================================================================
    // 10. LUSH CLUSTERED ASGARNIA SOUTH WOODS, ROADS & COASTAL HDOS DRESSING!
    // =========================================================================
    wb.addTreeGrove([
      // Forest south of Clan Camp & east of Melzar's Maze
      { x: 164, z: 762, kind: 'oak' }, { x: 174, z: 766, kind: 'regular' },
      { x: 184, z: 774, kind: 'oak' }, { x: 192, z: 768, kind: 'regular' },
      { x: 178, z: 784, kind: 'oak' }, { x: 192, z: 784, kind: 'regular' },
      { x: 198, z: 762, kind: 'oak' }, { x: 210, z: 762, kind: 'regular' },
      { x: 216, z: 774, kind: 'oak' }, { x: 204, z: 782, kind: 'regular' },
      // Woods around cozy Rimmington cabins (oaks, regulars, yews, willows)
      { x: 136, z: 812, kind: 'oak' }, { x: 138, z: 822, kind: 'regular' },
      { x: 146, z: 844, kind: 'yew' }, { x: 182, z: 842, kind: 'yew' },
      { x: 190, z: 840, kind: 'oak' }, { x: 204, z: 834, kind: 'regular' },
      { x: 206, z: 816, kind: 'oak' }, { x: 204, z: 846, kind: 'willow' },
      { x: 164, z: 812, kind: 'regular' }, { x: 178, z: 836, kind: 'oak' },
      { x: 186, z: 815, kind: 'regular' }, { x: 209, z: 828, kind: 'oak' },
      { x: 128, z: 808, kind: 'oak' }, { x: 132, z: 828, kind: 'regular' },
      { x: 192, z: 852, kind: 'oak' }, { x: 200, z: 858, kind: 'regular' },
      // Peninsula woods & Port Sarim shade trees
      { x: 214, z: 882, kind: 'oak' }, { x: 222, z: 880, kind: 'regular' },
      { x: 210, z: 888, kind: 'regular' }, { x: 230, z: 878, kind: 'oak' },
      { x: 225, z: 874, kind: 'regular' }, { x: 222, z: 796, kind: 'oak' },
      { x: 222, z: 828, kind: 'regular' }, { x: 256, z: 766, kind: 'regular' },
      { x: 270, z: 764, kind: 'willow' }, { x: 282, z: 766, kind: 'oak' },
      { x: 288, z: 774, kind: 'regular' }, { x: 204, z: 882, kind: 'oak' },
      { x: 218, z: 900, kind: 'oak' }, { x: 234, z: 888, kind: 'willow' },
    ]);

    const npcTiles = new Set<number>(ASGARNIA_SOUTH_NPCS.filter(n => n.plane === 0).map(n => n.z * WORLD_SIZE + n.x));
    const safeCoast = (
      modelId: string,
      name: string,
      examine: string,
      x: number,
      z: number,
      opts?: { solid?: boolean; rotation?: 0 | 1 | 2 | 3 }
    ) => {
      if (!wb.inBounds(x, z)) return;
      const idx = z * WORLD_SIZE + x;
      if ((wb.collision[idx] & CollisionFlag.WATER) !== 0) return;
      if (wb.buildingIds[idx] !== 0 || wb.occupiedPropTiles[idx] !== 0 || wb.reservedTiles[idx] !== 0) return;
      if (wb.overlays[idx] !== TileOverlay.NONE) return;
      if (npcTiles.has(idx)) return;
      wb.addProp({ modelId, name, examine, x, z, solid: opts?.solid ?? true, rotation: opts?.rotation ?? 0 });
    };

    // Northern evergreens strictly in upland Rimmington/Port Sarim woods (NEVER on sandy Mudskipper beach — cmp-s03!)
    for (const [ex, ez] of [
      [130, 816], [132, 836], [126, 824], [134, 830], [186, 766], [200, 766], [212, 770], [284, 762], [290, 770],
      [196, 848],
    ]) {
      safeCoast('tree_evergreen', 'Coastal pine', 'Salt-hardy evergreen overlooking the bay.', ex, ez);
    }
    // Authentic windswept palms & coastal beach flora along Thurgo's Cove & Mudskipper sandy headland (`osrs.world` cmp-s03!)
    for (const [px, pz] of [
      [204, 892], [212, 896], [220, 888], [234, 880], [228, 908], [208, 904], [206, 942], [214, 944],
    ]) {
      safeCoast('tree_palm', 'Coastal palm', 'Swaying seaside palm on the sandy peninsula.', px, pz);
    }
    for (const [fx, fz] of [
      [130, 804], [134, 822], [154, 770], [176, 776], [188, 764], [202, 776], [214, 782],
      [184, 846], [198, 842], [206, 854], [206, 876], [220, 884], [232, 884], [284, 770],
      [212, 922], [218, 928], [206, 936], [222, 904],
    ]) {
      safeCoast('fern_clump', 'Coastal fern', 'Lush green woodland fern clump.', fx, fz, { solid: false });
    }
    for (const [bx, bz] of [
      [134, 810], [182, 770], [196, 778], [210, 778], [190, 848], [204, 868], [224, 886],
      [286, 766], [278, 774], [208, 928], [216, 936],
    ]) {
      safeCoast('bush', 'Coastal shrubbery', 'Thick salt-sprayed bramble bush.', bx, bz, { solid: false });
    }
    for (const [lx, lz, rot] of [
      [180, 778, 0], [200, 772, 1], [194, 850, 0], [212, 884, 1], [282, 774, 0], [132, 832, 1],
    ] as [number, number, 0 | 1 | 2 | 3][]) {
      safeCoast('fallen_log', 'Fallen log', 'Weathered mossy timber.', lx, lz, { rotation: rot });
    }
    for (const [rx, rz] of [
      [124, 776], [126, 804], [130, 838], [140, 848], [186, 854], [204, 888], [224, 906],
      [234, 896], [202, 924], [222, 932], [210, 944], [278, 768], [290, 778],
    ]) {
      safeCoast('cliff_rock_outcrop', 'Coastal cliff rock', 'Wave-carved Asgarnian coastal crag.', rx, rz);
    }
    for (const [rx, rz] of [
      [128, 766], [136, 806], [174, 772], [198, 782], [214, 766], [196, 834], [210, 862],
      [216, 892], [230, 886], [208, 912], [218, 916], [204, 940], [224, 934], [286, 774],
    ]) {
      safeCoast('rock_boulder', 'Sea boulder', 'Salt-weathered coastal stone.', rx, rz);
    }
    safeCoast('stone_ruin_arch', 'Old Coastal Ruin', 'Weathered stonework overlooking Rimmington Bay.', 190, 856);
    safeCoast('stone_ruin_arch', 'Asgarnian Waystone Arch', 'Ancient ruin on the road to Port Sarim.', 214, 762, { rotation: 1 });

    // Roadside fences, lanterns, signposts, wagons, hay & coastal cattails/rowboats!
    for (let x = 180; x <= 220; x += 5) {
      safeCoast('fence_wood', 'Country rail', 'Timber fence bordering the Rimmington–Port Sarim road.', x, 829);
    }
    for (let z = 764; z <= 792; z += 5) {
      safeCoast('stone_wall_low', 'Roadside stone wall', 'Low fieldstone wall lining the Falador–Port Sarim highway.', 234, z, { rotation: 1 });
    }
    for (const [lx, lz] of [
      [236, 770], [236, 784], [236, 816], [236, 842], [234, 866],
      [212, 824], [192, 824], [154, 824], [152, 790], [182, 754], [220, 892],
    ]) {
      safeCoast('lamp_post', 'Roadside lamp', 'Warm wrought-iron lantern.', lx, lz);
    }
    safeCoast('signpost', 'Rimmington Crossroads', 'East: Port Sarim | North: Clan Camp & Falador | West: House Portal.', 177, 822);
    safeCoast('wooden_cart', 'Mining wagon', 'Loaded with Rimmington copper and iron.', 174, 805);
    safeCoast('wooden_cart', 'Supply cart', 'Outside the White Knight Camp.', 206, 810);
    safeCoast('hay_bale', 'Pasture hay', 'Stacked beside the Crafting Guild cow pen.', 156, 766);
    safeCoast('rowboat', 'Beached dinghy', 'Pulled up onto Thurgo sandy cove.', 231, 902, { rotation: 1 });
    safeCoast('rowboat', 'Mudskipper skiff', 'Weathered wooden boat on the point.', 200, 938);
    for (const [cx, cz] of [
      [134, 846], [148, 850], [184, 852], [202, 892], [233, 898], [212, 914], [218, 914],
    ]) {
      safeCoast('river_cattails', 'Shoreline cattails', 'Coastal sedge reeds growing along the dry shore.', cx, cz, { solid: false });
    }

    wb.addGroundSpawn('bronze_pickaxe', 180, 801, 0, 1, 60);
    wb.addGroundSpawn('cabbage', 160, 785, 0, 1, 40);
    wb.addGroundSpawn('garlic', 230, 811, 0, 1, 50);
    wb.addGroundSpawn('eye_of_newt', 172, 815, 0, 1, 60);
    wb.addGroundSpawn('white_apron', 233, 787, 0, 1, 60);
  },
};
