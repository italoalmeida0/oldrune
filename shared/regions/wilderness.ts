// Hand-Authored Wilderness (Levels 1-56) & Daemonheim Eastern Peninsula (`shared/regions/wilderness.ts`)
// Traced pixel-by-pixel off locked 10-tile grid crops:
//   - `/tmp/osrs-refs/grid-crops/z01_wildy_nw_grid.png` (x: 145..425, z: 10..230)
//   - `/tmp/osrs-refs/grid-crops/z02_wildy_ne_daemonheim.png` (x: 415..798, z: 10..460)
//   - `/tmp/osrs-refs/grid-crops/z03_wildy_mid_grid.png` (x: 145..650, z: 210..445)
// Features EVERY major F2P Wilderness landmark + accurate `multiCombat` zones + Daemonheim Peninsula:
//   Lava Maze, Red Dragon Isle + 120t Lava River, Wilderness Volcano Crater, Demonic Ruins, Rogues' Castle,
//   Mage Arena + Mage Bank, Deserted Keep + Lever, Scorpion Pit, Pirates' Hideout, Agility Training Area,
//   Frozen Waste Plateau, Forgotten Cemetery, Bandit Camp + Twin Lava Fissures, Dark Warriors' Fortress
//   (evil `black_knight` dark charcoal stone — ZERO White Knight stands / ZERO blue banners!),
//   Graveyard of Shadows, Boneyard, SE & SW Chaos Temples, Deep Wildy Rune Rocks, 6 Teleport Obelisks,
//   Wilderness Ditch, and 5-Tier Terraced Daemonheim Citadel!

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

export const WILDERNESS_PORTALS = {
  ditchZ: 494,
  mageBank: { plane: 0 as Plane, x: 311, z: 49 },
  mageBankCavernLever: { plane: 0 as Plane, x: 312, z: 52 },
  desertedKeepLever: { plane: 0 as Plane, x: 384, z: 58 },
  edgevilleLeverDest: { plane: 0 as Plane, x: 319, z: 523 },
  lavaMazeCenter: { plane: 0 as Plane, x: 308, z: 146 },
  kbdLever: { plane: 0 as Plane, x: 310, z: 145 },
  redDragonIsleBridge: { plane: 0 as Plane, x: 444, z: 190 },
  darkWarriorsFortress: { plane: 0 as Plane, x: 245, z: 380 },
  daemonheimBank: { plane: 0 as Plane, x: 698, z: 280 },
  obelisks: [
    { id: 'obelisk_nw_44', x: 183, z: 50 },
    { id: 'obelisk_w_35', x: 240, z: 118 },
    { id: 'obelisk_c_27', x: 320, z: 204 },
    { id: 'obelisk_e_27', x: 445, z: 228 },
    { id: 'obelisk_ne_50', x: 530, z: 175 },
    { id: 'obelisk_sw_13', x: 215, z: 386 },
  ] as readonly { id: string; x: number; z: number }[],
} as const;

type WildyOre = 'iron' | 'coal' | 'mithril' | 'adamant' | 'runite';
const WILDY_ORE_META: Record<WildyOre, { modelId: string; name: string; examine: string }> = {
  iron: { modelId: 'rock_iron', name: 'Iron rocks', examine: 'Scorched Wilderness iron ore.' },
  coal: { modelId: 'rock_coal', name: 'Coal rocks', examine: 'Black coal veins amid the ash.' },
  mithril: { modelId: 'rock_mithril', name: 'Mithril rocks', examine: 'Sapphire mithril veins in dangerous territory.' },
  adamant: { modelId: 'rock_adamant', name: 'Adamantite rocks', examine: 'Hard green adamantite ore.' },
  runite: { modelId: 'rock_runite', name: 'Runite rocks', examine: 'Legendary cyan Runite ore — beware PKers!' },
};

function placeWildyOre(wb: WorldBuilder, ore: WildyOre, x: number, z: number): void {
  const m = WILDY_ORE_META[ore];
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

/** Marks solid masonry tower footprints UNWALKABLE on Plane 0 so no player or patrolling NPC can ever clip inside a tower shaft. */
function sealTowerCollision(
  wb: WorldBuilder,
  towers: readonly { x: number; z: number; radius: number; shape: 'square' | 'octagon' }[]
): void {
  for (const t of towers) {
    const pad = Math.ceil(t.radius);
    for (let tz = Math.floor(t.z - pad); tz <= Math.ceil(t.z + pad); tz++) {
      for (let tx = Math.floor(t.x - pad); tx <= Math.ceil(t.x + pad); tx++) {
        if (!wb.inBounds(tx, tz)) continue;
        const dx = tx + 0.5 - t.x;
        const dz = tz + 0.5 - t.z;
        const inside =
          t.shape === 'octagon'
            ? Math.hypot(dx, dz) < t.radius - 0.15
            : Math.abs(dx) < t.radius - 0.15 && Math.abs(dz) < t.radius - 0.15;
        if (inside) {
          wb.collision[tz * WORLD_SIZE + tx] |= CollisionFlag.UNWALKABLE;
        }
      }
    }
  }
}

/** Places a verified HDOS snow_pine tree directly (exact GLB filename `snow_pine.glb`). */
function placeSnowPine(wb: WorldBuilder, x: number, z: number): void {
  const idx = z * WORLD_SIZE + x;
  if (wb.collision[idx] & (CollisionFlag.WATER | CollisionFlag.UNWALKABLE)) return;
  wb.addProp({
    modelId: 'snow_pine',
    category: 'tree',
    name: 'Evergreen',
    examine: 'A frost-dusted Wilderness highland evergreen.',
    x,
    z,
    width: 2,
    depth: 2,
    solid: true,
    blocksProjectiles: true,
    actions: ['Chop down', 'Examine'],
    resourceType: 'regular',
  });
}

/** Paints crisp continuous molten lava channel segments recessed in a sheer volcanic canyon trench without overwriting bridges or sanctuary floors. */
function paintLavaChannel(wb: WorldBuilder, pts: readonly [number, number][], radius = 1.4, lavaFloorY = 0.1): void {
  wb.carveRiverValley(pts, radius + 2.2, { channelHalfWidth: radius, floorY: lavaFloorY, falloff: 'steep' });
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1) * 2;
    for (let s = 0; s <= steps; s++) {
      const cx = x1 + ((x2 - x1) * s) / steps;
      const cz = z1 + ((z2 - z1) * s) / steps;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.hypot(dx, dz) > radius) continue;
          const tx = Math.round(cx + dx);
          const tz = Math.round(cz + dz);
          if (!wb.inBounds(tx, tz)) continue;
          const idx = tz * WORLD_SIZE + tx;
          if (wb.buildingIds[idx] !== 0) continue;
          if (wb.overlays[idx] === TileOverlay.CASTLE_FLAGSTONE || wb.overlays[idx] === TileOverlay.TIMBER_PLANK) continue;
          wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
          wb.overlays[idx] = TileOverlay.LAVA;
          wb.overlayShapes[idx] = 1;
          wb.collision[idx] |= CollisionFlag.UNWALKABLE;
        }
      }
    }
  }
}

/** Paints a crisp 2-tile wide walkable stone bridge crossing lava or water cleanly (optionally locking deck elevation above a sunken moat!). */
function buildLavaBridge(wb: WorldBuilder, x1: number, z1: number, x2: number, z2: number, deckY?: number): void {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
  const horiz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
  if (deckY !== undefined) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2) + (horiz ? 0 : 1);
    const minZ = Math.min(z1, z2);
    const maxZ = Math.max(z1, z2) + (horiz ? 1 : 0);
    wb.sculptPlateau(minX, minZ, maxX, maxZ, deckY, { apron: 1, mode: 'set' });
  }
  for (let i = 0; i <= steps; i++) {
    const cx = Math.round(x1 + ((x2 - x1) * i) / steps);
    const cz = Math.round(z1 + ((z2 - z1) * i) / steps);
    for (let o = 0; o <= 1; o++) {
      const tx = horiz ? cx : cx + o;
      const tz = horiz ? cz + o : cz;
      if (!wb.inBounds(tx, tz)) continue;
      const idx = tz * WORLD_SIZE + tx;
      wb.overlays[idx] = TileOverlay.CASTLE_FLAGSTONE;
      wb.overlayShapes[idx] = 1;
      wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE);
    }
  }
}

/** 0. Wave 10 Full 18/18 Wilderness 3D Macro Topography (Hills, Escarpments, Ridges, Badlands & Ditch — `w10_13`–`w10_30`!) */
function buildWildernessMacroTopography(wb: WorldBuilder): void {
  // Wildy Ditch (-1.6m rocky channel along z=494) & rolling South Badlands mounds (+2.2..+3.4m) + +5.4m conical grey volcanic hill (`w10_13`!)
  wb.carveRiverValley([[286, 494], [566, 494]], 3.2, { channelHalfWidth: 1.0, floorY: -1.6, falloff: 'steep' });
  for (const [hx, hz, rx, rz, h] of [
    [296, 470, 18, 14, 2.8], [326, 476, 16, 12, 2.4], [362, 468, 20, 14, 3.2], [404, 474, 18, 14, 2.6],
    [442, 464, 22, 16, 3.0], [486, 472, 20, 14, 2.8], [534, 466, 22, 16, 3.2], [310, 444, 16, 14, 2.6],
    [392, 442, 20, 16, 3.4], [434, 434, 18, 14, 2.6],
  ]) {
    wb.sculptHill(hx, hz, rx, rz, h, { mode: 'max' });
  }
  wb.sculptHill(340, 445, 18, 16, 5.4, { mode: 'max', flatTopRatio: 0.12, falloff: 'steep' });

  // SW Wildy sheer +6.2m western border escarpment cliff + rolling ochre mounds (`w10_14`!)
  wb.sculptRidge([[154, 488], [156, 420], [158, 355], [160, 295]], 12, 6.2, { mode: 'max', flatCrestRatio: 0.4, falloff: 'steep' });
  for (const [hx, hz, rx, rz, h] of [
    [186, 456, 16, 14, 2.6], [220, 444, 18, 14, 2.8], [248, 462, 16, 12, 2.2], [192, 414, 16, 14, 2.8],
  ]) {
    wb.sculptHill(hx, hz, rx, rz, h, { mode: 'max' });
  }

  // Dark Warriors' Fortress flanking ash/ochre hills (`w10_15`) & Obelisk knolls (`w10_17`/`w10_30`)
  wb.sculptHill(204, 380, 18, 22, 3.5, { mode: 'max' });
  wb.sculptHill(288, 382, 18, 22, 2.8, { mode: 'max' });
  wb.sculptHill(320, 204, 14, 14, 4.2, { mode: 'max', flatTopRatio: 0.35 });
  wb.sculptHill(240, 118, 14, 14, 3.8, { mode: 'max', flatTopRatio: 0.35 });
  wb.sculptHill(530, 175, 14, 14, 3.8, { mode: 'max', flatTopRatio: 0.35 });
  wb.sculptHill(560, 68, 14, 14, 3.8, { mode: 'max', flatTopRatio: 0.35 });

  // Continuous undulating +3.4m Deep Wilderness Level-50 Fence ridge (`w10_23`, `w10_24`!) + Conical Chaos Elemental Hillock (+4.8m)!
  wb.sculptRidge([[210, 86], [340, 82], [470, 84], [560, 88]], 10, 3.4, { mode: 'max', flatCrestRatio: 0.3 });
  wb.sculptHill(432, 108, 18, 16, 4.8, { mode: 'max', flatTopRatio: 0.15, falloff: 'steep' });

  // Sweeping diagonal +3.4..+3.8m Graveyard & Boneyard volcanic ridges (`w10_18`, `w10_19`!) + SE Chaos Temple flanking ash ridges (`w10_16`)
  wb.sculptRidge([[426, 344], [468, 312], [516, 296]], 12, 3.4, { mode: 'max', flatCrestRatio: 0.25 });
  wb.sculptRidge([[494, 354], [534, 330]], 12, 3.8, { mode: 'max', flatCrestRatio: 0.25 });
  wb.sculptRidge([[434, 294], [486, 286]], 10, 3.6, { mode: 'max', flatCrestRatio: 0.25 });
  wb.sculptHill(472, 366, 18, 14, 3.8, { mode: 'max' });
  wb.sculptHill(518, 392, 18, 18, 4.2, { mode: 'max' });
}

/** 1. Deep Wilderness Level-50 Iron Fence + 6 Iconic 4-Pillar Wilderness Teleport Obelisks */
function buildFenceAndObelisks(wb: WorldBuilder): void {
  // Continuous E-W Deep Wilderness Level-50 Fence (`z = 82, x: 196..594`) with 4 iron gates!
  const gateXs = new Set([240, 326, 446, 548]);
  for (let x = 196; x <= 594; x++) {
    const idx = 82 * WORLD_SIZE + x;
    if (wb.collision[idx] & (CollisionFlag.WATER | CollisionFlag.UNWALKABLE)) continue;
    if (gateXs.has(x)) {
      wb.addWall(0, x, 82, 'N', 'gate_iron', 0, {
        interactive: true,
        name: 'Deep Wilderness Gate',
        examine: 'Separates the farthest northern reaches of the Wilderness (Level 50+).',
      });
    } else {
      wb.addWall(0, x, 82, 'N', 'wall_iron_bars', 0);
    }
  }

  // 6 Iconic 4-Pillar Square Stone Wilderness Teleport Obelisks!
  for (const ob of WILDERNESS_PORTALS.obelisks) {
    wb.fillRect(0, ob.x - 2, ob.z - 2, ob.x + 2, ob.z + 2, TileUnderlay.VOLCANO_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      wb.addProp({
        modelId: 'runecraft_obelisk',
        category: 'portal',
        name: 'Wilderness Obelisk',
        examine: 'Activate to teleport randomly between the six ancient Wilderness Obelisks!',
        x: ob.x + dx,
        z: ob.z + dz,
        solid: true,
        actions: ['Activate', 'Examine'],
        questTag: ob.id,
      });
    }
  }
}

/** 2. Zone 1 NW Wilderness: Frozen Waste Plateau, Agility Area, Pirates' Hideout, Mage Arena, Deserted Keep & Lava Maze */
function buildZone1NW(wb: WorldBuilder): void {
  // A. Frozen Waste Plateau (`150..215, 20..180`) — Towering +6.2m Snowy Plateau + 100% Frost-Capped Snow Pines (`w10_25`!)
  wb.sculptPlateau(148, 22, 198, 176, 6.2, { apron: 8, mode: 'max', falloff: 'steep' });
  // Reserve snowy Frozen Waste plateau so WorldBuilder never auto-spawns unfrosted bright-green tree_evergreen on snow!
  for (let rz = 20; rz <= 176; rz++) {
    for (let rx = 148; rx <= 204; rx++) {
      wb.reservedTiles[rz * WORLD_SIZE + rx] = 1;
    }
  }
  for (const [ix, iz] of [[168, 42], [192, 62], [164, 90], [186, 108], [162, 134], [178, 152]]) {
    wb.addProp({ modelId: 'ice_crystal_rock', category: 'scenery', name: 'Glacial outcrop', examine: 'Jagged snow-dusted Wilderness frost rock.', x: ix, z: iz, solid: true });
  }
  for (const [sx, sz] of [
    [154, 34], [162, 54], [174, 36], [188, 34], [196, 48], [199, 60], [184, 62],
    [154, 68], [170, 78], [188, 68], [198, 84], [156, 98], [159, 81], [182, 80],
    [176, 106], [194, 104], [154, 126], [172, 130], [192, 128],
    [158, 152], [174, 158], [192, 154], [162, 26], [182, 24],
  ]) {
    placeSnowPine(wb, sx, sz);
  }
  wb.addTreeGrove([
    { x: 158, z: 106, kind: 'dead' },
    { x: 184, z: 138, kind: 'dead_morytania' }, { x: 168, z: 162, kind: 'dead' },
  ]);
  // 2 West-Edge Ruined Dark Stone Compounds (`178..190, 114..124` & `154..168, 166..176`)
  wb.buildCityWallPolyline(0, [[178, 114], [190, 114], [190, 124], [178, 124], [178, 114]], 'wall_gothic', { gates: [{ x: 184, z: 124, kind: 'wall_archway' }] });
  wb.buildCityWallPolyline(0, [[154, 166], [168, 166], [168, 176], [154, 176], [154, 166]], 'wall_gothic', { gates: [{ x: 168, z: 171, kind: 'wall_archway' }] });

  // B. Wilderness Agility Training Area (`204..228, 14..48`) — Towering +5.2m Coastal Hilltop Iron-Bar Pen + Sunken Lava Pit (`w10_25`!)
  wb.sculptPlateau(206, 16, 226, 46, 5.2, { apron: 6, mode: 'max', falloff: 'steep' });
  wb.sculptValley(216, 24, 5.5, 5.5, 2.6, { flatFloorRatio: 0.45, minFloorY: 2.4, falloff: 'steep' });
  wb.fillRect(0, 206, 16, 226, 46, TileUnderlay.VOLCANO_ROCK, TileOverlay.NONE, true);
  wb.addFencePen(206, 16, 226, 46, { kind: 'wall_iron_bars', gate: { x: 216, z: 46, edge: 'S', kind: 'gate_iron' } });
  // Narrow fenced entry corridor + sunken glowing circular lava pit w/ basalt stepping stones (ZERO bright grey checkerboard patio!)
  wb.buildCityWallPolyline(0, [[214, 41], [214, 46]], 'wall_iron_bars');
  wb.buildCityWallPolyline(0, [[218, 41], [218, 46]], 'wall_iron_bars');
  for (let z = 19; z <= 29; z++) {
    for (let x = 211; x <= 221; x++) {
      if (Math.hypot(x - 216, z - 24) <= 4.3) {
        const idx = z * WORLD_SIZE + x;
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.LAVA;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] |= CollisionFlag.UNWALKABLE;
      }
    }
  }
  for (let sz = 19; sz <= 29; sz++) {
    const idx = sz * WORLD_SIZE + 216;
    wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
    wb.overlays[idx] = TileOverlay.CAVE_FLOOR;
    wb.overlayShapes[idx] = 1;
    wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
  }
  wb.addProp({ modelId: 'log_balance', category: 'agility', name: 'Wilderness Log Balance', examine: 'Cross over the jagged pit without slipping!', x: 214, z: 32, solid: false, actions: ['Walk-across', 'Examine'] });
  wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Agility Climbing Crag', examine: 'Scale the steep charred stone cliff.', x: 222, z: 24, solid: true });
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Course brazier', examine: 'Lights the hilltop agility arena.', x: 210, z: 42, solid: true });

  // C. Pirates' Hideout (`252..270, 22..44`) — +4.8m Dark Volcanic Coastal Headland + Horizontal Split Mess Hall + NW +0.5m Shipwreck Cove (`w10_26`, `f15`!)
  wb.sculptPlateau(250, 20, 274, 44, 4.8, { apron: 5, mode: 'max', falloff: 'steep' });
  wb.setBuildingTerrace(252, 23, 270, 41, 4.8, 3);
  wb.sculptPlateau(236, 22, 248, 36, 0.5, { apron: 3, mode: 'set' });
  wb.buildCompositeStructure({
    name: "Pirates' Hideout",
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'battlement',
    roofColor: '#36383E',
    wallColor: '#484B52',
    floors: [
      { plane: 0, shapes: [{ minX: 253, maxX: 269, minZ: 24, maxZ: 40 }], floorOverlay: TileOverlay.TIMBER_PLANK },
    ],
    doors: [{ plane: 0, x: 261, z: 40, edge: 'S', kind: 'gate_iron', name: 'Hideout Gate', examine: 'Locked hideout of deep-Wilderness pirates.' }],
    partitions: [
      { plane: 0, axis: 'H', fixed: 32, from: 254, to: 268, edge: 'S', gaps: [{ at: 261, kind: 'door_wood' }] },
    ],
    props: [
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Pirate feast table', examine: 'Scattered grog mugs and plunder charts.', x: 255, z: 28, width: 2, depth: 1, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'South mess table', examine: 'Stained with rum and sea salt.', x: 263, z: 35, width: 2, depth: 1, solid: true },
      { modelId: 'clue_casket', category: 'scenery', name: 'Pirate Treasure Chest', examine: 'Ironbound chest of stolen Wilderness loot.', x: 266, z: 27, solid: true },
      { modelId: 'clue_casket', category: 'scenery', name: 'Captain\'s Strongbox', examine: 'Brimming with dubloons and cut rubies.', x: 267, z: 26, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Cutlass rack', examine: 'Notched pirate scimitars.', x: 267, z: 35, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Boarding pike rack', examine: 'Rusted ship boarding weapons.', x: 254, z: 26, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Rum barrel', examine: 'Smuggled Karamjan rum.', x: 255, z: 36, solid: true },
      { modelId: 'beer_keg', category: 'scenery', name: 'Spiced grog keg', examine: 'Pirate crew ration.', x: 254, z: 38, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Loot crate', examine: 'Stamped with Port Sarim markings.', x: 257, z: 36, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Plundered silk crate', examine: 'Stolen off an Al Kharid merchant.', x: 264, z: 38, solid: true },
      { modelId: 'fishing_crates', category: 'scenery', name: 'Smuggled cargo', examine: 'Salt-caked barrels and ropes.', x: 267, z: 38, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Pirate bunk', examine: 'Rough timber sailor cot.', x: 254, z: 30, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Pirate bunk', examine: 'Rough timber sailor cot.', x: 254, z: 34, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Captain\'s cot', examine: 'Draped in stolen velvet.', x: 267, z: 30, solid: true },
      { modelId: 'anchor_iron', category: 'scenery', name: 'Trophy ship anchor', examine: 'Salvaged from a sunken brig.', x: 263, z: 26, solid: true },
      { modelId: 'dungeon_iron_cage', category: 'scenery', name: 'Hostage cage', examine: 'Holds unlucky Deep-Wildy travellers.', x: 258, z: 26, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Hideout brazier', examine: 'Warms the pirate hall.', x: 259, z: 30, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Hideout brazier', examine: 'Lights the treasure vault.', x: 263, z: 30, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Tarnished candelabra', examine: 'Looted from a Falador manor.', x: 259, z: 37, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Tarnished candelabra', examine: 'Looted from a Varrock church.', x: 265, z: 33, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Navigation chart table', examine: 'Sea charts marked with X.', x: 264, z: 28, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Mess bench', examine: 'Scarred by pirate daggers.', x: 256, z: 30, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Stolen palace rug', examine: 'Muddy footprints over fine silk.', x: 258, z: 34, solid: false },
      { modelId: 'bone_pile', category: 'scenery', name: 'Mutineer bones', examine: 'A warning to disloyal crew.', x: 258, z: 38, solid: false },
    ],
  });
  wb.addProp({ modelId: 'anchor_iron', category: 'scenery', name: 'Hideout Doorstep Anchor', examine: 'Heavy iron anchor planted outside the pirate bunker.', x: 259, z: 41, solid: true });
  // Iconic beached frozen northern shipwreck in the low +0.5m cove west of Pirates' Hideout (`w10_26`!)
  wb.addProp({ modelId: 'sailing_ship', category: 'scenery', name: 'Northern Shipwreck', examine: 'A battered pirate brig frozen onto the deep-Wilderness shore.', x: 244, z: 28, rotation: 1, width: 4, depth: 3, solid: true });

  // D. SHOWSTOPPER — Mage Arena Elevated +5.2m Volcanic Mesa Tabletop Bowl inside +6.4m Octagonal Rim & +0.4m Lava Moat (`w10_27`!)
  for (let z = 24; z <= 76; z++) {
    for (let x = 304; x <= 360; x++) {
      const d = Math.hypot(x - 332, z - 50);
      const idx = z * WORLD_SIZE + x;
      if (d <= 24 && d >= 17.3) {
        wb.underlays[idx] = TileUnderlay.MOUNTAIN_ROCK;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
      } else if (d < 17.3 && d >= 13.5) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.LAVA;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] |= CollisionFlag.UNWALKABLE;
      } else if (d < 13.5) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.overlayShapes[idx] = 0;
        wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
      }
    }
  }
  wb.sculptHill(332, 50, 32, 32, 6.4, { mode: 'max', flatTopRatio: 0.78, falloff: 'steep' });
  wb.sculptHill(332, 50, 21.0, 21.0, 0.4, { mode: 'set', flatTopRatio: 0.85, falloff: 'steep' });
  wb.sculptHill(332, 50, 13.5, 13.5, 5.2, { mode: 'set', flatTopRatio: 0.85, falloff: 'steep' });
  wb.setBuildingTerrace(308, 46, 315, 52, 5.2, 4);
  wb.setBuildingTerrace(315, 49, 323, 50, 5.2, 1);
  // Iconic 8-sided octagonal stone amphitheatre rampart ring around Mage Arena (opening cleanly on the West to Mage Bank!)
  wb.buildCityWallPolyline(
    0,
    [[323, 29], [341, 29], [353, 41], [353, 59], [341, 71], [323, 71], [312, 59], [312, 52]],
    'wall_black_knight'
  );
  wb.buildCityWallPolyline(0, [[312, 46], [312, 41], [323, 29]], 'wall_black_knight');
  // Crisp narrow West stone entry bridge spanning at +5.2m straight across the +0.4m circular molten lava moat onto the +5.2m volcanic mesa!
  buildLavaBridge(wb, 315, 49, 323, 49, 5.2);
  // Smoldering dark battle braziers inside the dark-ash Mage Arena (ZERO cyan sci-fi obelisks!)
  for (const [ox, oz] of [[325, 43], [339, 43], [325, 57], [339, 57]]) {
    wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Mage Arena Brazier', examine: 'Burns fiercely over the god-spell battleground.', x: ox, z: oz, solid: true });
  }
  // West Mage Bank Hut (`308..315, 46..52` — compact authentic 8x7 safe hut!)
  wb.buildCompositeStructure({
    name: 'Mage Arena Bank',
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'battlement',
    roofColor: '#2B2F3A',
    wallColor: '#484A52',
    floors: [{ plane: 0, shapes: [{ minX: 308, maxX: 315, minZ: 46, maxZ: 52 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    doors: [
      { plane: 0, x: 308, z: 49, edge: 'W', kind: 'gate_iron', name: 'Mage Bank Gate', examine: 'Slash cobwebs to reach the hidden Mage Bank.' },
      { plane: 0, x: 315, z: 49, edge: 'E', kind: 'door_wood' },
    ],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Mage Bank Booth', examine: 'Safe deep-Wilderness bank!', x: 311, z: 48, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Mage Bank Booth', examine: 'Safe deep-Wilderness bank!', x: 313, z: 48, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bookcase', category: 'scenery', name: 'God Spell Archive', examine: 'Saradomin Strike, Claws of Guthix, Flames of Zamorak.', x: 309, z: 51, solid: true },
      { modelId: 'campfire', category: 'scenery', name: 'Arcane Brazier', examine: 'Burns with violet flames.', x: 314, z: 51, solid: true },
      {
        modelId: 'kbd_lever',
        category: 'lever',
        name: 'Mage Bank Cavern Lever',
        examine: 'Pull to teleport down into the hidden underground Mage Bank & Chamber of the Three Gods!',
        x: WILDERNESS_PORTALS.mageBankCavernLever.x,
        z: WILDERNESS_PORTALS.mageBankCavernLever.z,
        solid: false,
        actions: ['Pull', 'Examine'],
        questTag: 'mage_bank_lever_in',
        transition: {
          kind: 'portal',
          fromPlane: 0,
          fromX: WILDERNESS_PORTALS.mageBankCavernLever.x,
          fromZ: WILDERNESS_PORTALS.mageBankCavernLever.z,
          portalDest: DUNGEON_PORTALS.mageBankCavern.entry,
        },
      },
    ],
  });

  // E. Deserted Keep (`374..398, 28..74`) — UNROOFED +2.2m dark-stone keep ruin inside a sunken 0.0m teardrop lava moat (`w10_28`!)
  wb.sculptHill(366, 36, 16, 14, 3.6, { mode: 'max' });
  wb.sculptHill(412, 58, 18, 16, 3.6, { mode: 'max' });
  wb.sculptPlateau(375, 42, 394, 65, 2.2, { apron: 4, mode: 'max' });
  paintLavaChannel(
    wb,
    [[373, 50], [373, 41], [381, 36], [391, 38], [397, 46], [397, 63], [391, 69], [378, 68], [373, 60]],
    1.5,
    0.0
  );
  wb.setBuildingTerrace(377, 45, 392, 64, 2.2, 3);
  buildLavaBridge(wb, 369, 54, 379, 54, 2.2);
  wb.buildCompositeStructure({
    name: 'Deserted Keep',
    wallKind: 'wall_gothic',
    buildingStyle: 'wilderness_ruin',
    roofStyle: 'none',
    roofColor: '#36383E',
    wallColor: '#484A50',
    floors: [{ plane: 0, shapes: [{ minX: 378, maxX: 391, minZ: 46, maxZ: 63 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    doors: [{ plane: 0, x: 378, z: 54, edge: 'W', kind: 'gate_iron' }],
    partitions: [
      { plane: 0, axis: 'V', fixed: 384, from: 47, to: 62, edge: 'E', gaps: [{ at: 54, kind: 'wall_archway' }] },
    ],
    props: [
      {
        modelId: 'wall_lever',
        category: 'lever',
        name: 'Wilderness Teleport Lever',
        examine: 'Pull to teleport back to Edgeville (or Ardougne)!',
        x: WILDERNESS_PORTALS.desertedKeepLever.x,
        z: WILDERNESS_PORTALS.desertedKeepLever.z,
        rotation: 1,
        solid: false,
        actions: ['Pull', 'Examine'],
        transition: {
          kind: 'portal',
          fromPlane: 0,
          fromX: WILDERNESS_PORTALS.desertedKeepLever.x,
          fromZ: WILDERNESS_PORTALS.desertedKeepLever.z,
          portalDest: WILDERNESS_PORTALS.edgevilleLeverDest,
        },
      },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Keep iron brazier', examine: 'Flickers dimly in the abandoned keep.', x: 381, z: 51, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Keep iron brazier', examine: 'Flickers dimly in the abandoned keep.', x: 388, z: 58, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Rotted crate', examine: 'Abandoned supplies.', x: 388, z: 50, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Cracked cask', examine: 'Dry and splintered.', x: 389, z: 52, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Rusted keep armoury', examine: 'Notched iron longswords.', x: 380, z: 48, solid: true },
      { modelId: 'dungeon_rubble', category: 'scenery', name: 'Fallen masonry', examine: 'Crumbling keep ceiling blocks.', x: 389, z: 61, solid: true },
      { modelId: 'dungeon_iron_cage', category: 'scenery', name: 'Rusted keep cage', examine: 'Dangles empty in the deep Wilderness.', x: 380, z: 61, solid: true },
      { modelId: 'bone_pile', category: 'scenery', name: 'PKer remains', examine: 'Weathered bones near the teleport lever.', x: 382, z: 56, solid: false },
      { modelId: 'coffin', category: 'scenery', name: 'Stone sarcophagus', examine: 'Dust-choked keep tomb.', x: 386, z: 48, width: 2, depth: 1, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Broken table', examine: 'Carved with adventurer initials.', x: 387, z: 55, solid: true },
      { modelId: 'tombstone', category: 'scenery', name: 'Fallen knight stone', examine: 'A warning to deep-Wilderness travellers.', x: 382, z: 60, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Keep candelabra', examine: 'Melted tallow candles.', x: 386, z: 52, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Keep candelabra', examine: 'Flickering iron stand.', x: 382, z: 49, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Rusted black plate', examine: 'Dented by ancient spells.', x: 389, z: 56, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Abandoned cot', examine: 'Rotted mattress frame.', x: 380, z: 58, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Shattered cask', examine: 'Smells of ash and damp.', x: 386, z: 61, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Weathered chest', examine: 'Empty supply crate.', x: 383, z: 52, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Tattered rug', examine: 'Frayed dark wool runner.', x: 386, z: 58, solid: false },
    ],
  });

  // F. Lava Maze (`242..354, 106..174`) — +2.6m Obsidian Hummock Plateau sliced by sheer +0.2m Sunken Lava Canyons (`w10_22`!)
  wb.sculptPlateau(242, 106, 354, 174, 2.6, { apron: 7, mode: 'max' });
  wb.sculptHill(276, 134, 18, 14, 1.0, { mode: 'add' });
  wb.sculptHill(326, 124, 16, 14, 1.2, { mode: 'add' });
  wb.sculptHill(320, 160, 18, 12, 1.0, { mode: 'add' });
  // West Gated Courtyard Entry (`228..242, 134..150`) + stone bridge into the labyrinth (east gate at (242,142) opens straight onto bridge!)
  wb.addFencePen(228, 134, 242, 150, {
    kind: 'wall_iron_bars',
    gate: { x: 228, z: 142, edge: 'W', kind: 'gate_iron' },
  });
  // Replace east fence segment on `(242, 142)` with interactive iron gate onto the Lava Maze bridge!
  const lmEastIdx = wb.walls.findIndex((w) => w.plane === 0 && w.x === 242 && w.z === 142 && w.edge === 'E');
  if (lmEastIdx >= 0) wb.walls.splice(lmEastIdx, 1);
  wb.addWall(0, 242, 142, 'E', 'gate_iron', 0, { interactive: true, name: 'Lava Maze Gate', examine: 'Opens onto the molten stone bridge into the Lava Maze.' });
  // Continuous jagged outer & inner lava labyrinth canyons carved cleanly down to +0.2m (2.4m canyon walls!)
  paintLavaChannel(wb, [[242, 136], [268, 124], [282, 114], [326, 107], [344, 118], [348, 138], [340, 164], [312, 172], [286, 162], [264, 165], [244, 150]], 1.5, 0.2);
  paintLavaChannel(wb, [[284, 130], [322, 126], [332, 144], [324, 158], [292, 156]], 1.2, 0.2);
  buildLavaBridge(wb, 240, 142, 254, 142, 2.6);
  // Central Steel-Plate & Muddy Chest Sanctuary inside the Lava Maze (`304..316, 140..150` — dark volcanic rock, NO grey square!)
  wb.fillRect(0, 304, 140, 316, 150, TileUnderlay.VOLCANO_ROCK, TileOverlay.NONE, true);
  wb.sculptPlateau(304, 140, 316, 150, 2.6, { apron: 2, mode: 'set' });
  wb.buildCityWallPolyline(0, [[305, 141], [315, 141]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[305, 149], [312, 149]], 'wall_gothic');
  wb.addProp({ modelId: 'clue_casket', category: 'scenery', name: 'Muddy Chest', examine: 'Unlock with a Muddy Key for rubies, mithril gear & law runes!', x: 308, z: 146, solid: true, actions: ['Open', 'Examine'], questTag: 'muddy_chest' });
  wb.addProp({
    modelId: 'kbd_lever',
    category: 'lever',
    name: 'King Black Dragon Lever',
    examine: 'Pull to teleport straight into the fiery lair of the three-headed King Black Dragon!',
    x: WILDERNESS_PORTALS.kbdLever.x,
    z: WILDERNESS_PORTALS.kbdLever.z,
    solid: false,
    actions: ['Pull', 'Examine'],
    questTag: 'kbd_lever_in',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: WILDERNESS_PORTALS.kbdLever.x,
      fromZ: WILDERNESS_PORTALS.kbdLever.z,
      portalDest: DUNGEON_PORTALS.kbdLair.entry,
    },
  });
  wb.addProp({ modelId: 'volcano_crater_vent', category: 'scenery', name: 'Lava vent', examine: 'Crackles with superheated volcanic gas.', x: 314, z: 142, solid: true });
  wb.addGroundSpawn('coins', 312, 144, 0, 500, 150);
  wb.addGroundSpawn('death_rune', 306, 148, 0, 3, 120);

  // North Lava Maze Runite Ore Veins (`244..250, 92..96`)!
  placeWildyOre(wb, 'runite', 244, 92);
  placeWildyOre(wb, 'runite', 249, 95);
  placeWildyOre(wb, 'adamant', 238, 96);
  placeWildyOre(wb, 'mithril', 234, 92);
}

/** 3. Zone 2 NE Wilderness & Daemonheim Peninsula: Scorpion Pit, Rogues' Castle, Volcano Island, Demonic Ruins, Red Dragon Isle, Daemonheim! */
function buildZone2NEAndDaemonheim(wb: WorldBuilder): void {
  // A. Scorpion Pit (`446..502, 22..48`) — Dramatic `-4.2m` sunken pale chalk-limestone cliff canyon + NW Magic Axe Hut (`osrs.world` s3_17!)
  for (let z = 20; z <= 49; z++) {
    for (let x = 445; x <= 502; x++) {
      const d = Math.hypot((x - 473) / 24, (z - 34) / 11) + Math.sin(x * 0.21) * 0.08 + Math.cos(z * 0.25) * 0.08;
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & CollisionFlag.WATER) continue;
      if (d < 0.85) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
      } else if (d <= 1.15) {
        // Pale chalk-limestone cliff rim walls matching osrs.world s3_17!
        wb.underlays[idx] = TileUnderlay.SNOW;
        wb.overlays[idx] = TileOverlay.NONE;
      }
    }
  }
  // Wave 10 Scorpion Pit +5.2m Chalk Rim plunging straight down to +0.4m Sheer Canyon Floor + Rolling Southern Foothills (`w10_29`!)
  wb.sculptPlateau(448, 18, 504, 52, 5.2, { apron: 7, mode: 'max', falloff: 'steep' });
  wb.sculptHill(462, 66, 18, 12, 4.2, { mode: 'max' });
  wb.sculptHill(492, 68, 18, 12, 3.8, { mode: 'max' });
  wb.sculptHill(474, 35, 22, 10, 0.4, { mode: 'set', flatTopRatio: 0.65, falloff: 'steep' });
  for (const [bx, bz] of [[448, 28], [462, 24], [474, 24], [486, 24], [500, 34], [464, 46], [488, 46]]) {
    wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Chalk canyon crag', examine: 'Pale weathered limestone edge of the Scorpion Pit.', x: bx, z: bz, solid: true });
  }
  // Compact NW Magic Axe Hut perched atop a steep +5.8m coastal peak above the Scorpion Pit (`439..445, 20..26`, `w10_28`!)
  wb.sculptPlateau(437, 18, 447, 28, 5.8, { apron: 5, mode: 'max', falloff: 'steep' });
  wb.setBuildingTerrace(438, 19, 446, 27, 5.8, 3);
  wb.buildCompositeStructure({
    name: 'Magic Axe Hut',
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'battlement',
    roofColor: '#36383E',
    wallColor: '#484A52',
    floors: [{ plane: 0, shapes: [{ minX: 439, maxX: 445, minZ: 20, maxZ: 26 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    doors: [{ plane: 0, x: 442, z: 26, edge: 'S', kind: 'gate_iron' }],
    props: [
      { modelId: 'weapon_rack', category: 'scenery', name: 'Enchanted Axe Rack', examine: 'Floating steel battleaxes hum inside.', x: 440, z: 21, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Hut brazier', examine: 'Cast cold sparks over the pit.', x: 444, z: 22, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Lockpick crate', examine: 'Scratched iron lockpicks.', x: 444, z: 25, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Whetstone cask', examine: 'Iron filings.', x: 440, z: 25, solid: true },
    ],
  });

  // B. Rogues' Castle (`512..546, 36..66`) — Wave 10 +4.4m Coastal Cliff Citadel w/ 3-Tier `P0/P1/P2` Central Octagonal Rogue Keep (`w10_30`, `f12`–`f14`!)
  wb.sculptPlateau(510, 32, 550, 68, 4.4, { apron: 6, mode: 'max' });
  wb.setBuildingTerrace(514, 38, 544, 64, 4.4, 4);
  wb.buildCityWallPolyline(
    0,
    [[512, 42], [518, 36], [544, 36], [548, 46], [546, 64], [520, 64], [512, 58], [512, 42]],
    'wall_gothic',
    { gates: [{ x: 529, z: 64, kind: 'portcullis' }, { x: 516, z: 61, kind: 'wall_archway' }] }
  );
  wb.addProp({ modelId: 'clue_casket', category: 'scenery', name: 'North Bailey Chest', examine: 'Locked rogue strongbox in the outer yard.', x: 525, z: 39, solid: true });
  wb.addProp({ modelId: 'clue_casket', category: 'scenery', name: 'North Bailey Chest', examine: 'Locked rogue strongbox in the outer yard.', x: 533, z: 39, solid: true });
  const roguesTowers = [
    { x: 518, z: 42, radius: 2.0, heightPlanes: 3, shape: 'octagon' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 541, z: 42, radius: 2.0, heightPlanes: 3, shape: 'octagon' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 518, z: 61, radius: 1.6, heightPlanes: 2, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 541, z: 61, radius: 2.0, heightPlanes: 3, shape: 'octagon' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
  ];
  wb.buildCompositeStructure({
    name: "Rogues' Castle",
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'none',
    roofColor: '#2B2D33',
    wallColor: '#42454D',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 518, maxX: 540, minZ: 42, maxZ: 60 }],
        cutouts: [{ minX: 525, maxX: 533, minZ: 48, maxZ: 54 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
      {
        plane: 1,
        shapes: [{ minX: 518, maxX: 540, minZ: 42, maxZ: 60 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
      {
        plane: 2,
        shapes: [
          { kind: 'octagon', cx: 529, cz: 51, radius: 5, cutCorner: 2 }, // Walkable P2 Octagonal Keep Battlement Deck (`f14`!)
          { minX: 519, maxX: 525, minZ: 43, maxZ: 47 }, // NW Watchtower Deck
          { minX: 524, maxX: 527, minZ: 46, maxZ: 48 }, // Battlement Bridge between NW Tower & Keep
        ],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
    ],
    towers: roguesTowers,
    doors: [
      { plane: 0, x: 529, z: 60, edge: 'S', kind: 'portcullis', name: "Rogues' Castle Portcullis", examine: 'Heavy iron portcullis.' },
      { plane: 0, x: 529, z: 55, edge: 'N', kind: 'wall_archway' },
      { plane: 0, x: 529, z: 47, edge: 'S', kind: 'wall_archway' },
    ],
    partitions: [
      // P1 Enclosed Central Rogue Chest Keep (`526..532, 48..54`, `f13`–`f14`!)
      { plane: 1, axis: 'H', fixed: 48, from: 526, to: 532, edge: 'N', gaps: [] },
      { plane: 1, axis: 'H', fixed: 54, from: 526, to: 532, edge: 'S', gaps: [] },
      { plane: 1, axis: 'V', fixed: 526, from: 48, to: 54, edge: 'W', gaps: [] },
      { plane: 1, axis: 'V', fixed: 532, from: 48, to: 54, edge: 'E', gaps: [{ at: 51, kind: 'wall_archway' }] },
    ],
    props: [
      // P0 Outlaw Hall & SW Smithy Furnace (`f12`!)
      { modelId: 'clue_casket', category: 'scenery', name: 'Rogue Treasure Chest', examine: 'Rich loot guarded by Rogues — beware PKers!', plane: 0, x: 522, z: 46, solid: true },
      { modelId: 'clue_casket', category: 'scenery', name: 'Rogue Treasure Chest', examine: 'Brimming with dragonstones and runes!', plane: 0, x: 536, z: 46, solid: true },
      { modelId: 'furnace', category: 'furnace', name: 'Rogue Smithy Furnace', examine: 'Smelts stolen Wilderness ore in the SW hall.', plane: 0, x: 520, z: 56, solid: true, actions: ['Smelt', 'Examine'] },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Outlaw armoury', examine: 'Black daggers and scimitars.', plane: 0, x: 522, z: 56, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Rogue crossbows', examine: 'Strung with dark sinew.', plane: 0, x: 520, z: 51, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Black iron rogue mail', examine: 'Scratched dark armour.', plane: 0, x: 538, z: 51, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Rogue castle brazier', examine: 'Crackles against the northern chill.', plane: 0, x: 522, z: 44, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Rogue castle brazier', examine: 'Crackles against the northern chill.', plane: 0, x: 536, z: 44, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Gatehouse brazier', examine: 'Lights the portcullis entry.', plane: 0, x: 525, z: 58, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Gatehouse brazier', examine: 'Lights the portcullis entry.', plane: 0, x: 533, z: 58, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Outlaw mess table', examine: 'Stolen mugs and salted pork.', plane: 0, x: 528, z: 45, width: 2, depth: 1, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Rogue bunk', examine: 'Rough wolf-pelt cot.', plane: 0, x: 520, z: 48, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Rogue bunk', examine: 'Rough wolf-pelt cot.', plane: 0, x: 538, z: 48, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Plundered crate', examine: 'Marked with Varrock merchant seals.', plane: 0, x: 520, z: 58, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Grog barrel', examine: 'Stolen tavern ale.', plane: 0, x: 522, z: 58, solid: true },
      { modelId: 'dungeon_rubble', category: 'scenery', name: 'Collapsed rampart stone', examine: 'Scarred by ancient magic.', plane: 0, x: 538, z: 54, solid: true },
      { modelId: 'bone_pile', category: 'scenery', name: 'Fallen adventurer bones', examine: 'Deep Wilderness warning.', plane: 0, x: 534, z: 56, solid: false },
      { modelId: 'dungeon_iron_cage', category: 'scenery', name: 'Castle gibbet', examine: 'Rusted prisoner cage.', plane: 0, x: 520, z: 54, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Castle Runner', examine: 'Frayed crimson carpet.', plane: 0, x: 529, z: 58, solid: false },
      // P1 Open Battlement Terrace (2 South Cannons + Mantlets) & Central Rogue Chest Keep (`3` Rogue Treasure Chests, `f13`!)
      { modelId: 'clue_casket', category: 'scenery', name: 'Rogue Keep Chest', examine: 'Thieving lvl 84 treasure chest!', plane: 1, x: 528, z: 49, solid: true },
      { modelId: 'clue_casket', category: 'scenery', name: 'Rogue Keep Chest', examine: 'Dragonstones, law runes & coins!', plane: 1, x: 530, z: 49, solid: true },
      { modelId: 'clue_casket', category: 'scenery', name: 'Rogue Keep Chest', examine: 'Guarded by Chaos Elemental & Rogues!', plane: 1, x: 529, z: 53, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'South Rampart Cannon', examine: 'Heavy iron castle cannon overlooking Level 54 Wilderness.', plane: 1, x: 525, z: 58, rotation: 2, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'South Rampart Cannon', examine: 'Heavy iron castle cannon overlooking Level 54 Wilderness.', plane: 1, x: 533, z: 58, rotation: 2, solid: true },
      { modelId: 'wooden_barricade', category: 'scenery', name: 'South Cannon Mantlet', examine: 'Timber shield defending the rampart gunners.', plane: 1, x: 527, z: 59, solid: true },
      { modelId: 'wooden_barricade', category: 'scenery', name: 'South Cannon Mantlet', examine: 'Timber shield defending the rampart gunners.', plane: 1, x: 531, z: 59, solid: true },
      { modelId: 'wooden_barricade', category: 'scenery', name: 'Battlement barricade', examine: 'Defensive parapet stakes.', plane: 1, x: 529, z: 44, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Watchfire brazier', examine: 'Warns scouts of approaching clans.', plane: 1, x: 520, z: 51, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Watchfire brazier', examine: 'Warns scouts of approaching clans.', plane: 1, x: 538, z: 51, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Cannonball crate', examine: 'Heavy iron shot.', plane: 1, x: 524, z: 46, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Gunpowder keg', examine: 'Handle with extreme caution.', plane: 1, x: 534, z: 46, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Battlement rack', examine: 'Extra halberds and arrows.', plane: 1, x: 520, z: 47, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Battlement rack', examine: 'Extra bows and swords.', plane: 1, x: 538, z: 47, solid: true },
      // P2 Crenellated Octagonal Keep Roof & NW Watchtower Deck (`f14`!)
      { modelId: 'standing_brazier', category: 'scenery', name: 'Summit Watchfire', examine: 'Blazes atop Rogues\' Castle overlooking the freezing northern sea.', plane: 2, x: 529, z: 51, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Lookout Arrows', examine: 'Barbed black arrows for coastal sentries.', plane: 2, x: 527, z: 53, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Signal Pitch Barrel', examine: 'Fuel for the high keep beacon.', plane: 2, x: 531, z: 49, solid: true },
      // Multi-Floor Spiral Staircases (`P0 <-> P1` East & NW, `P1 <-> P2` NW Tower!)
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'Castle Stairs', examine: 'Climbs to the upper battlements.',
        plane: 0, x: 537, z: 56, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 537, fromZ: 56, upDest: { plane: 1, x: 536, z: 56 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'Castle Stairs', examine: 'Descends to the ground floor.',
        plane: 1, x: 537, z: 56, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 537, fromZ: 56, downDest: { plane: 0, x: 536, z: 56 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'NW Tower Stairs', examine: 'Climbs to the P1 battlements.',
        plane: 0, x: 521, z: 45, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 521, fromZ: 45, upDest: { plane: 1, x: 522, z: 45 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'NW Tower Stairs', examine: 'Descends to the P0 castle hall.',
        plane: 1, x: 521, z: 45, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 521, fromZ: 45, downDest: { plane: 0, x: 522, z: 45 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'Keep Roof Stairs', examine: 'Climbs to the P2 octagonal keep roof deck!',
        plane: 1, x: 523, z: 44, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 1, fromX: 523, fromZ: 44, upDest: { plane: 2, x: 523, z: 45 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'Keep Roof Stairs', examine: 'Descends to the P1 battlements.',
        plane: 2, x: 523, z: 44, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 2, fromX: 523, fromZ: 44, downDest: { plane: 1, x: 523, z: 45 } },
      },
    ],
  });
  sealTowerCollision(wb, roguesTowers);

  // C. NE Volcano Island (`594..632, 24..66`) & Ruined Coastal Fort (`604..626, 90..112`)
  wb.sculptHill(610, 46, 16, 16, 3.8, { mode: 'max', falloff: 'steep' });
  for (const [vx, vz] of [[606, 42], [614, 48], [610, 54]]) {
    wb.addProp({ modelId: 'volcano_crater_vent', category: 'scenery', name: 'Volcano Island Vent', examine: 'Spews ash over the NE sea.', x: vx, z: vz, solid: true });
  }
  wb.buildCityWallPolyline(0, [[604, 92], [624, 92], [624, 110], [604, 110], [604, 92]], 'wall_gothic', { gates: [{ x: 604, z: 101, kind: 'wall_archway' }] });

  // D. Demonic Ruins (`520..548, 96..118`) — Open dark volcanic sanctuary framed by blackened gothic ruin walls + iron braziers (`osrs.world` s3_12 — ZERO beige walls or cyan obelisks!)
  wb.fillRect(0, 524, 100, 544, 114, TileUnderlay.VOLCANO_ROCK, TileOverlay.NONE, true);
  wb.buildCityWallPolyline(0, [[524, 100], [532, 100]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[538, 100], [544, 100], [544, 106]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[524, 108], [524, 114], [531, 114]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[538, 114], [544, 114], [544, 110]], 'wall_gothic');
  wb.addProp({ modelId: 'chaos_altar_wildy', category: 'altar', name: 'Demonic Altar', examine: 'Pulses with sinister Zamorakian power.', x: 534, z: 106, width: 2, depth: 1, solid: true, actions: ['Pray-at', 'Examine'] });
  for (const [ox, oz] of [[528, 102], [540, 102], [528, 111], [540, 111]]) {
    wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Demonic Fire Brazier', examine: 'Smolders with infernal coals.', x: ox, z: oz, solid: true });
  }
  wb.addGroundSpawn('big_bones', 531, 108, 0, 1, 90);
  wb.addGroundSpawn('chaos_rune', 538, 109, 0, 4, 100);
  // Deep Wildy Runite Rocks (between Red Dragon Isle & Demonic Ruins!)
  placeWildyOre(wb, 'runite', 470, 120);
  placeWildyOre(wb, 'runite', 475, 122);
  placeWildyOre(wb, 'adamant', 480, 120);

  // E. Red Dragon Isle (`415..470, 130..195`) — Wave 10 Raised +2.2m Basalt Island over Sunken 0.0m Molten Lava Moat (`w10_23`!)
  wb.sculptHill(442, 165, 22, 21, 0.0, { mode: 'set', flatTopRatio: 0.72, falloff: 'steep' });
  wb.sculptHill(442, 165, 14.5, 13.5, 2.2, { mode: 'set', flatTopRatio: 0.78, falloff: 'steep' });
  for (let z = 144; z <= 186; z++) {
    for (let x = 420; x <= 464; x++) {
      const d = Math.hypot((x - 442) / 18, (z - 165) / 17);
      const idx = z * WORLD_SIZE + x;
      if (d <= 1.0 && d >= 0.78) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.LAVA;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] |= CollisionFlag.UNWALKABLE;
      } else if (d < 0.78) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
      }
    }
  }
  buildLavaBridge(wb, 444, 177, 444, 196, 2.2); // South Entry Bridge
  buildLavaBridge(wb, 448, 132, 448, 154, 2.2); // North Entry Bridge
  wb.addProp({ modelId: 'volcano_crater_vent', category: 'scenery', name: 'Dragonfire Vent', examine: 'Smells of brimstone and dragon scale.', x: 438, z: 160, solid: true });
  wb.addProp({ modelId: 'volcano_crater_vent', category: 'scenery', name: 'Lava Cauldron Vent', examine: 'End of the 120-tile eastern lava river.', x: 553, z: 134, solid: true });
  wb.addGroundSpawn('dragon_bones', 444, 166, 0, 1, 180);
  // Reinforce the 120-tile eastern lava river snaking from Red Dragon Isle to the eastern cauldron `(553, 134)`!
  paintLavaChannel(wb, [[460, 152], [486, 144], [512, 136], [534, 122], [548, 128]], 1.4, 0.1);
  // 2 Crumbling Dark Charcoal Ruined Compounds south of the Eastern Lava River
  wb.buildCityWallPolyline(0, [[516, 158], [527, 158]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[534, 160], [534, 174]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[516, 166], [516, 180], [524, 180]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[529, 180], [534, 180]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[496, 218], [504, 218]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[509, 218], [514, 218], [514, 228]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[496, 224], [496, 232], [508, 232]], 'wall_gothic');

  // F. Daemonheim Eastern Peninsula & Citadel (`x: 632..792, z: 200..428`, center `(704, 270)`)!
  // 5-tier organic stepped rocky cliff plateau rising to a soft oval snowy caldera summit + mountain terraces!
  wb.sculptHill(704, 286, 66, 78, 1.4, { mode: 'max' });
  wb.sculptHill(704, 280, 52, 60, 2.8, { mode: 'max' });
  wb.sculptHill(704, 274, 38, 44, 4.2, { mode: 'max' });
  wb.sculptHill(704, 270, 26, 30, 5.4, { mode: 'max', flatTopRatio: 0.5 });
  wb.setBuildingTerrace(682, 247, 725, 287, 5.4, 4);
  // Natural soft oval snowy summit + stepped concentric mountain terrace contours matching z02_compare.png!
  for (let z = 204; z <= 372; z++) {
    for (let x = 636; x <= 776; x++) {
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & CollisionFlag.WATER) continue;
      if (wb.overlays[idx] === TileOverlay.WATER_OCEAN || wb.overlays[idx] === TileOverlay.WATER_RIVER || wb.overlays[idx] === TileOverlay.LAVA) continue;
      const dx = x - 704;
      const dz = z - 270;
      const ang = Math.atan2(dz, dx);
      const softJag = 0.045 * Math.sin(ang * 3 + 0.5) + 0.03 * Math.cos(ang * 5 - 0.8) + 0.02 * Math.sin((x + z) * 0.22);
      const dSnow = Math.hypot(dx / 27, dz / 29) + softJag;
      if (dSnow <= 0.92) {
        wb.underlays[idx] = TileUnderlay.SNOW;
        wb.overlays[idx] = TileOverlay.NONE;
      } else if (dSnow <= 1.04) {
        wb.underlays[idx] = TileUnderlay.MOUNTAIN_ROCK;
        wb.overlays[idx] = TileOverlay.NONE;
      } else {
        // Subtle rocky mountain terrace contour rings descending the volcanic peninsula
        const rMtn = Math.hypot(dx / 1.0, (z - 282) / 1.15) + Math.sin(ang * 4 + 0.3) * 2.4 + Math.cos(ang * 7) * 1.3;
        if (Math.abs(rMtn - 37) < 1.1 || Math.abs(rMtn - 49) < 1.1 || Math.abs(rMtn - 61) < 1.1) {
          wb.underlays[idx] = TileUnderlay.MOUNTAIN_ROCK;
        }
      }
    }
  }
  // Notched Stepped Multi-Wing Dark Blue-Slate Daemonheim Citadel (`682..725, 248..286`)!
  const daemonheimTowers = [
    { x: 682, z: 260, radius: 1.6, heightPlanes: 2, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 726, z: 260, radius: 1.6, heightPlanes: 2, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 682, z: 279, radius: 1.6, heightPlanes: 2, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 726, z: 279, radius: 1.6, heightPlanes: 2, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 703.5, z: 245, radius: 2.3, heightPlanes: 2, shape: 'octagon' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
  ];
  wb.buildCompositeStructure({
    name: 'Daemonheim Citadel',
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'battlement',
    roofColor: '#2C3340',
    wallColor: '#3E4654',
    floors: [
      {
        plane: 0,
        shapes: [
          { minX: 682, maxX: 725, minZ: 260, maxZ: 278 }, // Wide E-W Fortress Wing
          { minX: 690, maxX: 717, minZ: 252, maxZ: 284 }, // Inner Bastion Core
          { minX: 697, maxX: 710, minZ: 247, maxZ: 287 }, // North Keep & South Gatehouse Spur
        ],
        cutouts: [{ minX: 698, maxX: 709, minZ: 264, maxZ: 274 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
    ],
    towers: daemonheimTowers,
    doors: [
      { plane: 0, x: 703, z: 287, edge: 'S', kind: 'wall_archway' },
      { plane: 0, x: 704, z: 287, edge: 'S', kind: 'wall_archway' },
      { plane: 0, x: 703, z: 274, edge: 'N', kind: 'wall_archway' },
    ],
    partitions: [
      { plane: 0, axis: 'V', fixed: 694, from: 253, to: 283, edge: 'E', gaps: [{ at: 268, kind: 'wall_archway' }, { at: 280, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 713, from: 253, to: 283, edge: 'W', gaps: [{ at: 268, kind: 'wall_archway' }, { at: 280, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 260, from: 695, to: 712, edge: 'S', gaps: [{ at: 703, kind: 'wall_archway' }] },
    ],
    props: [
      // Richly furnished Daemonheim Citadel Halls (Bank, Expedition Command, Barracks, Archives, Armoury — <= 15 t/p!)
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Daemonheim Banker Booth', examine: 'Access your bank at the Daemonheim camp.', x: 698, z: 280, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'statue_knight', category: 'scenery', name: 'Ancient Dragonkin Statue', examine: 'Weathered guardian of Daemonheim.', x: 698, z: 284, width: 2, depth: 2, solid: true },
      { modelId: 'statue_knight', category: 'scenery', name: 'Ancient Dragonkin Statue', examine: 'Weathered guardian of Daemonheim.', x: 707, z: 284, width: 2, depth: 2, solid: true },
      { modelId: 'campfire', category: 'scenery', name: 'Expedition Campfire', examine: 'Warms Fremennik scouts.', x: 703, z: 269, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Citadel War Brazier', examine: 'Blazes against the arctic sea wind.', x: 686, z: 264, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Citadel War Brazier', examine: 'Blazes against the arctic sea wind.', x: 686, z: 274, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Citadel War Brazier', examine: 'Blazes against the arctic sea wind.', x: 721, z: 264, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Citadel War Brazier', examine: 'Blazes against the arctic sea wind.', x: 721, z: 274, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Keep Entry Brazier', examine: 'Frames the central portal gate.', x: 700, z: 277, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Keep Entry Brazier', examine: 'Frames the central portal gate.', x: 707, z: 277, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Archive Candelabra', examine: 'Lights ancient Fremennik expedition charts.', x: 700, z: 254, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Archive Candelabra', examine: 'Lights ancient Fremennik expedition charts.', x: 707, z: 254, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Fremennik War Table', examine: 'Dungeon floor maps pinned with daggers.', x: 702, z: 256, width: 2, depth: 1, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Thok Expedition Desk', examine: 'Dungeoneering journals and ring telemetry.', x: 703, z: 250, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Bilrach Chronicles', examine: 'Forbidden lore of the deep floors.', x: 698, z: 253, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Fremennik Bestiary', examine: 'Weaknesses of Forgotten Warriors.', x: 709, z: 253, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Primal Weapon Rack', examine: 'Heavy battleaxes, mauls and spears.', x: 685, z: 268, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Gorgonite Blade Rack', examine: 'Gleaming forged blades.', x: 691, z: 262, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Promethium Plate Stand', examine: 'Heavy expedition armour.', x: 691, z: 275, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Fremennik Helm Stand', examine: 'Horned iron war-helms.', x: 716, z: 262, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 718, z: 268, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 718, z: 272, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 723, z: 268, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Mess Hall Table', examine: 'Steaming fish stew and mead.', x: 715, z: 276, width: 2, depth: 1, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Expedition supplies', examine: 'Ropes, torches and rations.', x: 688, z: 272, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Mining supply crate', examine: 'Pickaxes and lantern oil.', x: 688, z: 266, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Mead cask', examine: 'Strong Fremennik honey mead.', x: 692, z: 272, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Salted fish cask', examine: 'Provisions for long delves.', x: 715, z: 266, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Bastion pillar', examine: 'Massive dark blue-slate column.', x: 696, z: 264, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Bastion pillar', examine: 'Massive dark blue-slate column.', x: 711, z: 264, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Bastion pillar', examine: 'Massive dark blue-slate column.', x: 696, z: 276, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Bastion pillar', examine: 'Massive dark blue-slate column.', x: 711, z: 276, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Fremennik hide rug', examine: 'Keeps out the citadel chill.', x: 703, z: 281, solid: false },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Command hall rug', examine: 'Woven dark wool.', x: 703, z: 258, solid: false },
      { modelId: 'anvil', category: 'anvil', name: 'Citadel Field Anvil', examine: 'Forges expedition weapons.', x: 692, z: 258, solid: true, actions: ['Smith', 'Examine'] },
      { modelId: 'table', category: 'scenery', name: 'Quartermaster table', examine: 'Inventory logs.', x: 715, z: 258, solid: true },
      // Dense Daemonheim Citadel Wing Furnishings (West Armoury & Smithy, East Barracks & Mess, North Bastion Archive, South Foyer & Courtyard — <= 13.8 t/p!)
      // West Wing (`683..693, 261..277`)
      { modelId: 'weapon_rack', category: 'scenery', name: 'Novite Blade Rack', examine: 'Beginner dungeoneering swords.', x: 684, z: 262, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Bathus Halberd Rack', examine: 'Gleaming forged halberds.', x: 684, z: 276, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Marmaros Spear Rack', examine: 'Balanced throwing spears.', x: 688, z: 262, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Kratonite Axe Rack', examine: 'Twin-bladed war axes.', x: 688, z: 276, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Fractite Plate Stand', examine: 'Heavy blue-grey alloy.', x: 684, z: 266, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Zephyrium Mail Stand', examine: 'Shimmers faintly with frost.', x: 684, z: 272, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Argonite Shield Stand', examine: 'Reinforced kite shields.', x: 691, z: 266, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Katagon Plate Stand', examine: 'Forged in the deep floors.', x: 691, z: 270, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Armoury Candelabra', examine: 'Lights the west wing.', x: 686, z: 269, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Armoury Candelabra', examine: 'Lights the west wing.', x: 690, z: 268, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Weapon repair bench', examine: 'Whetstones and oil rags.', x: 688, z: 264, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Fletching bench', examine: 'Feathers and arrow shafts.', x: 688, z: 274, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Ore shipment crate', examine: 'Promethium bars.', x: 686, z: 262, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Torch supply crate', examine: 'Pitch-soaked dungeon torches.', x: 686, z: 276, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Quenching barrel', examine: 'Steaming smithing water.', x: 690, z: 264, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Weapon oil cask', examine: 'Keeps iron rust-free.', x: 690, z: 274, solid: true },
      { modelId: 'forge_bellows', category: 'scenery', name: 'Citadel Bellows', examine: 'Stokes the expedition forge.', x: 692, z: 256, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Coal bunker', examine: 'Fuel for smithing weapons.', x: 692, z: 260, solid: true },
      { modelId: 'wooden_barricade', category: 'scenery', name: 'Training barricade', examine: 'Used for combat drills.', x: 684, z: 270, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Armoury hide mat', examine: 'Thick elk pelt.', x: 688, z: 269, solid: false },
      { modelId: 'standing_brazier', category: 'scenery', name: 'South-West Bastion Brazier', examine: 'Warms the west hall.', x: 692, z: 280, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Bastion supply crate', examine: 'Winter cloaks and rations.', x: 692, z: 282, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Provision cask', examine: 'Dried venison and mead.', x: 692, z: 278, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Smithing Schematics', examine: 'Primal forging notes.', x: 691, z: 254, solid: true },
      // East Wing (`714..724, 261..277`)
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 723, z: 272, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 723, z: 264, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 722, z: 275, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Scout cot', examine: 'Thick bear-fur blankets.', x: 718, z: 264, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Expedition locker', examine: 'Thick Fremennik winter cloaks.', x: 720, z: 262, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Expedition locker', examine: 'Spare boots and ropes.', x: 720, z: 276, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Scout Mess Table', examine: 'Roast elk and warm bread.', x: 715, z: 271, width: 2, depth: 1, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Mess bench', examine: 'Heavy timber seat.', x: 715, z: 273, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Mess bench', examine: 'Heavy timber seat.', x: 715, z: 278, solid: true },
      { modelId: 'beer_keg', category: 'scenery', name: 'Fremennik Mead Keg', examine: 'Keeps the frostbite away.', x: 718, z: 276, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Ale cask', examine: 'Spiced winter ale.', x: 716, z: 264, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Ration crate', examine: 'Salted cave moray.', x: 716, z: 268, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Rope & lantern crate', examine: 'Delving gear.', x: 721, z: 268, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Barracks Candelabra', examine: 'Warm golden hearth glow.', x: 720, z: 266, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Barracks Candelabra', examine: 'Warm golden hearth glow.', x: 720, z: 272, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Dice & strategy table', examine: 'Scouts unwind between floors.', x: 716, z: 280, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'South-East Bastion Brazier', examine: 'Warms the east barracks.', x: 715, z: 282, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Scout Field Manuals', examine: 'Survival notes for frozen floors.', x: 716, z: 254, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Scout bow rack', examine: 'Strung maple and yew longbows.', x: 716, z: 256, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Barracks hide rug', examine: 'Warm wolf-pelt rug.', x: 720, z: 270, solid: false },
      // North Command Bastion & Archives (`695..712, 249..259`)
      { modelId: 'bookcase', category: 'scenery', name: 'Occult Floor Tomes', examine: 'Notes on Necrolords and demons.', x: 696, z: 253, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Warped Floor Codex', examine: 'Strange Dragonkin glyphs.', x: 711, z: 253, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Runecrafting Notes', examine: 'Altar bindings inside Daemonheim.', x: 699, z: 249, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Fremennik Sagas', examine: 'Tales of Three\'s Company and Thok.', x: 708, z: 249, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Cartographer Desk', examine: 'Maps of sixty subterranean floors.', x: 697, z: 256, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Arcane Research Desk', examine: 'Glowing runic shards.', x: 709, z: 256, solid: true },
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Kinship Binding Pillar', examine: 'Resonates with Rings of Kinship.', x: 700, z: 250, solid: true },
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Kinship Binding Pillar', examine: 'Resonates with Rings of Kinship.', x: 707, z: 250, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'North Sanctum Brazier', examine: 'Warm orange flame.', x: 696, z: 258, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'North Sanctum Brazier', examine: 'Warm orange flame.', x: 711, z: 258, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Sagittarian Display', examine: 'Masterwork explorer leather.', x: 698, z: 258, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Celestial Robe Stand', examine: 'Runic mage vestments.', x: 709, z: 258, solid: true },
      { modelId: 'clue_casket', category: 'scenery', name: 'Reward Token Chest', examine: 'Holds Chaotic weapon blueprints.', x: 705, z: 250, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Council bench', examine: 'Fremennik war council seating.', x: 702, z: 254, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Council bench', examine: 'Fremennik war council seating.', x: 705, z: 254, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Throne Candelabra', examine: 'Lights the north tower.', x: 702, z: 249, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Throne Candelabra', examine: 'Lights the north tower.', x: 705, z: 249, solid: true },
      // South Gatehouse Foyer (`695..712, 275..286`, keeping banker `698,279` & doors `703..704,287` & `703,274` clear!)
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Expedition Vault Chest', examine: 'Quick-deposit your Daemonheim loot.', x: 709, z: 280, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Foyer Candelabra', examine: 'Welcomes delvers from the snow.', x: 700, z: 282, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Foyer Candelabra', examine: 'Welcomes delvers from the snow.', x: 707, z: 282, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Foyer Weapon Rack', examine: 'Loaned starter tools.', x: 696, z: 282, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Foyer Staff Rack', examine: 'Elemental delving staves.', x: 711, z: 282, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Smuggler Supply Crate', examine: 'Rusty coins and feathers.', x: 696, z: 278, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Smuggler Supply Crate', examine: 'Vials and clean herbs.', x: 711, z: 278, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Foyer Water Barrel', examine: 'Fresh melted glacier water.', x: 699, z: 276, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Foyer Provision Cask', examine: 'Salted provisions.', x: 708, z: 276, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Party Waiting Bench', examine: 'Recruit your 5-player floor team here.', x: 701, z: 279, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Party Waiting Bench', examine: 'Recruit your 5-player floor team here.', x: 706, z: 279, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Party Ledger Table', examine: 'Floor complexity settings.', x: 701, z: 283, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Smuggler Counter', examine: 'Trade rusty coins.', x: 706, z: 283, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Gatehouse runner', examine: 'Thick insulated wool rug.', x: 703, z: 285, solid: false },
      // Central Open Snow Courtyard (`698..709, 264..274`, fire at `703,269`)
      { modelId: 'standing_brazier', category: 'scenery', name: 'Courtyard Brazier', examine: 'Melts drifting snow.', x: 700, z: 266, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Courtyard Brazier', examine: 'Melts drifting snow.', x: 707, z: 266, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Courtyard Brazier', examine: 'Melts drifting snow.', x: 700, z: 272, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Courtyard Brazier', examine: 'Melts drifting snow.', x: 707, z: 272, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Campfire log bench', examine: 'Warm your hands by the fire.', x: 701, z: 269, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Campfire log bench', examine: 'Warm your hands by the fire.', x: 705, z: 269, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Courtyard supply crate', examine: 'Ropes and torches.', x: 699, z: 269, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Courtyard firewood cask', examine: 'Dry pine logs.', x: 708, z: 269, solid: true },
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Dungeon Entrance Obelisk', examine: 'Hums with ancient abyssal power.', x: 703, z: 265, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Courtyard Training Rack', examine: 'Practice blades.', x: 705, z: 265, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Courtyard Armour Dummy', examine: 'Battered by scouts.', x: 701, z: 265, solid: true },
      { modelId: 'dungeon_rubble', category: 'scenery', name: 'Weathered Dragonkin Stone', examine: 'Ancient carved masonry.', x: 699, z: 265, solid: true },
      { modelId: 'dungeon_rubble', category: 'scenery', name: 'Weathered Dragonkin Stone', examine: 'Ancient carved masonry.', x: 708, z: 265, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Courtyard map table', examine: 'Marks active delve floors.', x: 705, z: 272, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Campfire ration table', examine: 'Warm stew bowls.', x: 701, z: 272, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'North Bastion Column', examine: 'Massive dark slate pillar.', x: 696, z: 262, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'North Bastion Column', examine: 'Massive dark slate pillar.', x: 711, z: 262, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Inner Bastion Column', examine: 'Massive dark slate pillar.', x: 696, z: 270, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Inner Bastion Column', examine: 'Massive dark slate pillar.', x: 711, z: 270, solid: true },
    ],
  });
  sealTowerCollision(wb, daemonheimTowers);
  // Broken Ruined Encampment Walls (`678..728, 308..338`) + gentle curving 2-tile mountain descent path (NO straight stick!)
  wb.buildCityWallPolyline(0, [[678, 312], [696, 312], [696, 326]], 'wall_low_stone');
  wb.buildCityWallPolyline(0, [[712, 312], [728, 312], [728, 334], [716, 334]], 'wall_low_stone');
  wb.buildCityWallPolyline(0, [[684, 336], [704, 336]], 'wall_low_stone');
  wb.paintWindingRoad([[703, 288], [701, 297], [696, 304], [702, 314], [708, 324], [705, 338]], TileOverlay.DIRT_PATH, 2);
  placeSnowPine(wb, 752, 384);
  placeSnowPine(wb, 758, 394);
  wb.addTreeGrove([
    { x: 750, z: 404, kind: 'regular' }, { x: 760, z: 410, kind: 'oak' },
  ]);
}

/** 4. Zone 3 Mid & South Wilderness: Volcano Crater, Forgotten Cemetery, Bandit Camp, Dark Warriors' Fortress, Graveyard of Shadows, Boneyard, Chaos Temple & Ditch! */
function buildZone3MidAndSouth(wb: WorldBuilder): void {
  // A. Forgotten Cemetery (`168..214, 224..262`) under Towering +7.0m Snowy Frozen Waste Western Cliff (`w10_20`!)
  wb.sculptPlateau(148, 174, 170, 264, 7.0, { apron: 6, mode: 'max', falloff: 'steep' });
  wb.sculptPlateau(172, 226, 212, 260, 1.4, { apron: 4, mode: 'set' });
  for (let z = 224; z <= 260; z++) {
    for (let x = 152; x <= 167; x++) {
      const idx = z * WORLD_SIZE + x;
      if (!(wb.collision[idx] & CollisionFlag.WATER)) wb.underlays[idx] = TileUnderlay.SNOW;
    }
  }
  wb.addFencePen(170, 226, 212, 260, { kind: 'wall_iron_bars', gate: { x: 192, z: 260, edge: 'S', kind: 'gate_iron' } });
  wb.buildCityWallPolyline(0, [[184, 234], [198, 234], [198, 244], [184, 244]], 'wall_gothic', { gates: [{ x: 191, z: 244, kind: 'wall_archway' }] });
  wb.addProp({ modelId: 'coffin', category: 'scenery', name: 'Forgotten Crypt Coffin', examine: 'Weathered stone sarcophagus.', x: 190, z: 237, width: 2, depth: 1, solid: true });
  for (const [gx, gz, angel] of [
    [174, 231, false], [179, 233, true], [175, 242, false], [181, 251, false], [174, 256, true],
    [188, 252, false], [196, 254, false], [204, 230, true], [208, 238, false], [205, 247, false], [208, 256, true],
  ] as [number, number, boolean][]) {
    wb.addProp({ modelId: angel ? 'gravestone_angel' : 'tombstone', category: 'scenery', name: 'Tombstone', examine: 'An illegible weathered epitaph.', x: gx, z: gz, solid: true });
  }
  wb.addTreeGrove([
    { x: 174, z: 246, kind: 'dead_morytania' }, { x: 204, z: 234, kind: 'dead_morytania' },
    { x: 206, z: 252, kind: 'dead' }, { x: 178, z: 228, kind: 'dead' },
  ]);

  // B. Wilderness Volcano / Steep Obsidian Caldera + Glowing Branching Magma Fissures (`310..418, 248..354`, `osrs.world` s3_09!)
  for (let z = 250; z <= 352; z++) {
    for (let x = 312; x <= 416; x++) {
      const d = Math.hypot((x - 364) / 48, (z - 300) / 46);
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & CollisionFlag.WATER) continue;
      if (d <= 0.72) wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
      else if (d <= 1.0) wb.underlays[idx] = TileUnderlay.CANYON_SANDSTONE; // Sulfur-ochre volcanic slopes!
    }
  }
  // Wave 10 Wilderness Volcano: +5.2m Obsidian Caldera Rim, +0.2m Jagged Inner Floor & +4.2m SW Sulfur Ridge (`w10_21`!)
  wb.sculptHill(364, 300, 52, 50, 5.2, { mode: 'max', flatTopRatio: 0.72, falloff: 'steep' });
  wb.sculptHill(334, 344, 22, 16, 4.2, { mode: 'max', flatTopRatio: 0.25 });
  wb.sculptHill(364, 300, 30, 28, 0.2, { mode: 'set', flatTopRatio: 0.62, falloff: 'steep' });
  for (const [px, pz] of [[364, 256], [334, 328], [394, 328]]) {
    wb.sculptHill(px, pz, 8, 8, 1.8, { mode: 'set', flatTopRatio: 0.3 });
  }
  // Dramatic branching glowing magma fissures inside the caldera (strictly clear of all 6 Demon spawns & 3 ash passes!)
  paintLavaChannel(wb, [[340, 276], [350, 284], [362, 282], [376, 284], [386, 278]], 1.4, -0.3);
  paintLavaChannel(wb, [[338, 300], [346, 298], [350, 314], [342, 322]], 1.3, -0.3);
  paintLavaChannel(wb, [[388, 298], [382, 306], [380, 320], [372, 324]], 1.3, -0.3);
  wb.addProp({ modelId: 'volcano_crater_vent', category: 'scenery', name: 'Crater Monolith Vent', examine: 'Smoldering heart of the Wilderness Volcano.', x: 364, z: 300, solid: true });
  for (const [bx, bz] of [[336, 274], [392, 274], [334, 316], [394, 316], [364, 266], [364, 330]]) {
    wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Basalt crater spire', examine: 'Jagged blackened volcanic rock.', x: bx, z: bz, solid: true });
  }

  // C. Bandit Camp (`234..274, 288..356`) — Sheltered +1.4m Volcanic Bowl under +3.4m Curved North Ridge + Elevated +1.05m Pond (`w10_17`!)
  wb.sculptRidge([[224, 282], [254, 276], [282, 284]], 10, 3.4, { mode: 'max', flatCrestRatio: 0.25 });
  wb.sculptPlateau(234, 290, 278, 318, 1.4, { apron: 5, mode: 'max' });
  wb.setBuildingTerrace(236, 292, 268, 316, 1.4, 3);
  wb.setWaterEllipse(272, 298, 8, 5, TileOverlay.SWAMP_WATER);
  wb.setWaterBasinHeight(262, 291, 282, 305, 1.05);
  // 1. Cozy Bandit Camp General Store (`238..244, 294..300`)
  wb.buildCompositeStructure({
    name: 'Bandit Camp General Store',
    wallKind: 'wall_stone',
    buildingStyle: 'wilderness_ruin',
    roofStyle: 'slate_gable',
    roofColor: '#48484A',
    wallColor: '#76746E',
    floors: [{ plane: 0, shapes: [{ minX: 238, maxX: 244, minZ: 294, maxZ: 300 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
    doors: [{ plane: 0, x: 241, z: 300, edge: 'S' }],
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'Noterazzo Counter', examine: 'Buys Wilderness loot at high-alch prices!', x: 240, z: 296, width: 2, depth: 1, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Bandit shelves', examine: 'Stolen supplies.', x: 243, z: 295, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Contraband crate', examine: 'Duty-free Wilderness goods.', x: 239, z: 299, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Bandit grog barrel', examine: 'Smuggled Varrock ale.', x: 243, z: 299, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Shop lamp stand', examine: 'Dim tallow candles.', x: 239, z: 295, solid: true },
    ],
  });
  // 2. Cozy Bandit Pizza & Cooking Hall (`250..257, 294..300`)
  wb.buildCompositeStructure({
    name: 'Bandit Camp Pizza Hall',
    wallKind: 'wall_stone',
    buildingStyle: 'wilderness_ruin',
    roofStyle: 'slate_gable',
    roofColor: '#48484A',
    wallColor: '#76746E',
    floors: [{ plane: 0, shapes: [{ minX: 250, maxX: 257, minZ: 294, maxZ: 300 }], floorOverlay: TileOverlay.TIMBER_PLANK }],
    doors: [{ plane: 0, x: 253, z: 300, edge: 'S' }],
    props: [
      { modelId: 'cooking_range', category: 'range', name: 'Bandit Oven', examine: 'Bakes anchovy & meat pizzas.', x: 251, z: 296, solid: true, actions: ['Cook', 'Examine'] },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Pizza table', examine: 'Cheese, tomatoes and pizza bases!', x: 254, z: 297, width: 2, depth: 1, solid: true },
      { modelId: 'flour_sacks', category: 'scenery', name: 'Pizza flour sacks', examine: 'For rolling fresh dough.', x: 251, z: 299, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Tomato & cheese cask', examine: 'Essential Bandit Camp rations.', x: 256, z: 295, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Kitchen candelabra', examine: 'Warms the pizza hall.', x: 252, z: 295, solid: true },
    ],
  });
  // 3. Cozy Bandit Anvil Smithy (`262..267, 306..311`)
  wb.buildCompositeStructure({
    name: 'Bandit Camp Smithy',
    wallKind: 'wall_stone',
    buildingStyle: 'wilderness_ruin',
    roofStyle: 'slate_gable',
    roofColor: '#48484A',
    wallColor: '#76746E',
    floors: [{ plane: 0, shapes: [{ minX: 262, maxX: 267, minZ: 306, maxZ: 311 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    doors: [{ plane: 0, x: 262, z: 309, edge: 'W' }],
    props: [
      { modelId: 'anvil', category: 'anvil', name: 'Bandit Anvil', examine: 'Hammer out weapons in the middle of the Wilderness.', x: 265, z: 308, solid: true, actions: ['Smith', 'Examine'] },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Bandit weapons', examine: 'Iron and steel blades.', x: 266, z: 310, solid: true },
      { modelId: 'forge_bellows', category: 'scenery', name: 'Field bellows', examine: 'Keeps the outlaw forge hot.', x: 263, z: 307, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Iron bar crate', examine: 'Stolen mining bars.', x: 266, z: 307, solid: true },
    ],
  });
  // 4-6. Ruined Dark Bandit Sleeping Huts & Wooden Spike Barricades
  wb.buildCityWallPolyline(0, [[236, 308], [244, 308], [244, 315], [236, 315]], 'wall_gothic', { gates: [{ x: 244, z: 311, kind: 'wall_archway' }] });
  wb.buildCityWallPolyline(0, [[248, 308], [257, 308], [257, 316], [248, 316]], 'wall_gothic', { gates: [{ x: 252, z: 308, kind: 'wall_archway' }] });
  wb.buildCityWallPolyline(0, [[235, 290], [268, 290]], 'wall_palisade', { gates: [{ x: 250, z: 290, kind: 'wall_archway' }] });
  wb.addProp({ modelId: 'campfire', category: 'scenery', name: 'Bandit Campfire', examine: 'Crackling outlaw fire.', x: 248, z: 304, solid: true });
  wb.addGroundSpawn('plain_pizza', 255, 299, 0, 1, 90);

  // Twin Jagged Sunken Molten Lava Fissures between Bandit Camp & Dark Warriors' Fortress (`w10_15`, `w10_17`!)
  paintLavaChannel(wb, [[238, 342], [240, 350], [242, 358]], 1.4, 0.0);
  paintLavaChannel(wb, [[254, 342], [251, 350], [249, 358]], 1.4, 0.0);

  // D. Dark Warriors' Fortress (`227..263, 363..397`) — +2.0m Island over Carved +0.85m Turquoise Moat + 7 P1 Cannons & 4 P2 Watchtowers (`w10_15`, `f10`–`f11`!)
  wb.sculptPlateau(226, 362, 264, 398, 1.1, { apron: 4, mode: 'set' });
  wb.setBuildingTerrace(232, 368, 258, 392, 2.0, 3);
  wb.setWaterBasinHeight(225, 361, 265, 399, 0.85);
  for (let z = 364; z <= 396; z++) {
    for (let x = 228; x <= 262; x++) {
      const insideFort = x >= 232 && x <= 258 && z >= 368 && z <= 392;
      if (insideFort) continue;
      const idx = z * WORLD_SIZE + x;
      wb.underlays[idx] = TileUnderlay.WATER_BED;
      wb.overlays[idx] = TileOverlay.SWAMP_WATER;
      wb.overlayShapes[idx] = 1;
      wb.collision[idx] |= CollisionFlag.WATER;
      wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
    }
  }
  // West Wooden Drawbridge (`226..233, 379..381`) & South Wooden Drawbridge (`244..246, 391..397`) spanning smoothly at +2.0m over the +0.85m turquoise moat!
  wb.sculptPlateau(226, 379, 233, 381, 2.0, { apron: 2, mode: 'set' });
  wb.sculptPlateau(244, 391, 246, 397, 2.0, { apron: 2, mode: 'set' });
  wb.fillRect(0, 226, 379, 233, 381, TileUnderlay.DIRT_EARTH, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 244, 391, 246, 397, TileUnderlay.DIRT_EARTH, TileOverlay.TIMBER_PLANK, true);
  const dwfTowers = [
    { x: 233, z: 369, radius: 1.9, heightPlanes: 3, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 258, z: 369, radius: 1.9, heightPlanes: 3, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 233, z: 392, radius: 1.9, heightPlanes: 3, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
    { x: 258, z: 392, radius: 1.9, heightPlanes: 3, shape: 'square' as const, capStyle: 'battlement' as const, wallStyle: 'black_knight' as const },
  ];
  wb.buildCompositeStructure({
    name: "Dark Warriors' Fortress",
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'none',
    roofColor: '#25272C',
    wallColor: '#353840',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 233, maxX: 257, minZ: 369, maxZ: 391 }],
        cutouts: [{ minX: 240, maxX: 250, minZ: 375, maxZ: 385 }], // Open central crate courtyard!
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
      {
        plane: 1,
        shapes: [{ minX: 233, maxX: 257, minZ: 369, maxZ: 391 }],
        cutouts: [{ minX: 240, maxX: 250, minZ: 375, maxZ: 385 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
      {
        plane: 2,
        shapes: [
          { minX: 233, maxX: 238, minZ: 369, maxZ: 374 }, // NW Watchtower Deck (`f11`!)
          { minX: 252, maxX: 257, minZ: 369, maxZ: 374 }, // NE Watchtower Deck
          { minX: 233, maxX: 238, minZ: 386, maxZ: 391 }, // SW Watchtower Deck
          { minX: 252, maxX: 257, minZ: 386, maxZ: 391 }, // SE Watchtower Deck
        ],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      },
    ],
    towers: dwfTowers,
    doors: [
      { plane: 0, x: 233, z: 380, edge: 'W', kind: 'gate_iron', name: 'Fortress West Drawbridge Gate', examine: 'Main iron drawbridge gate of the Dark Warriors.' },
      { plane: 0, x: 245, z: 391, edge: 'S', kind: 'gate_iron', name: 'Fortress South Gate', examine: 'Spiked iron double gate of the Dark Warriors.' },
      { plane: 0, x: 245, z: 386, edge: 'N', kind: 'wall_archway' },
      { plane: 0, x: 239, z: 380, edge: 'E', kind: 'door_wood' },
      { plane: 0, x: 251, z: 380, edge: 'W', kind: 'door_wood' },
    ],
    props: [
      // Ground Floor Barracks & Armoury (ZERO White Knight stands or blue banners — richly dressed <= 11 t/p!)
      { modelId: 'weapon_rack', category: 'scenery', name: 'Dark Warrior weapon rack', examine: 'Jagged black iron blades.', plane: 0, x: 236, z: 373, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Dark halberd rack', examine: 'Cruel black polearms.', plane: 0, x: 254, z: 373, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'War supplies', examine: 'Iron rations and arrows.', plane: 0, x: 236, z: 382, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Black arrow crates', examine: 'Fletched with raven feathers.', plane: 0, x: 236, z: 388, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Pitch barrel', examine: 'Flammable oil for fortress defences.', plane: 0, x: 254, z: 382, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Water cask', examine: 'Garrison drinking water.', plane: 0, x: 252, z: 371, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Dark Warrior cot', examine: 'Spartan iron-framed bunk.', plane: 0, x: 236, z: 377, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Dark Warrior cot', examine: 'Spartan iron-framed bunk.', plane: 0, x: 254, z: 377, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Fortress iron brazier', examine: 'Crackles with dark smoke.', plane: 0, x: 241, z: 372, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Fortress iron brazier', examine: 'Crackles with dark smoke.', plane: 0, x: 249, z: 372, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Fortress gate brazier', examine: 'Lights the iron portcullis.', plane: 0, x: 242, z: 389, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Fortress gate brazier', examine: 'Lights the iron portcullis.', plane: 0, x: 248, z: 389, solid: true },
      { modelId: 'dungeon_iron_cage', category: 'scenery', name: 'Fortress prisoner cage', examine: 'Rusted iron holding cage.', plane: 0, x: 237, z: 386, solid: true },
      { modelId: 'bone_pile', category: 'scenery', name: 'Fortress remains', examine: 'Fallen trespassers.', plane: 0, x: 239, z: 388, solid: false },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'War table', examine: 'Raid plans against Edgeville.', plane: 0, x: 244, z: 371, width: 2, depth: 1, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Armourer bench', examine: 'Whetstones and black iron ingots.', plane: 0, x: 250, z: 389, solid: true },
      // P1 Open Rampart Battlements: Iconic 7 Cannons (`3` South, `2` West, `2` East) + 4 Corner Watchtower Ladders (`f11`!)
      { modelId: 'cannon', category: 'scenery', name: 'South Rampart Cannon', examine: 'Black iron siege cannon aimed south.', plane: 1, x: 242, z: 389, rotation: 2, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'South Rampart Cannon', examine: 'Black iron siege cannon aimed south.', plane: 1, x: 245, z: 389, rotation: 2, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'South Rampart Cannon', examine: 'Black iron siege cannon aimed south.', plane: 1, x: 248, z: 389, rotation: 2, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'West Rampart Cannon', examine: 'Black iron siege cannon covering the west drawbridge.', plane: 1, x: 235, z: 378, rotation: 3, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'West Rampart Cannon', examine: 'Black iron siege cannon covering the west drawbridge.', plane: 1, x: 235, z: 383, rotation: 3, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'East Rampart Cannon', examine: 'Black iron siege cannon facing east.', plane: 1, x: 255, z: 378, rotation: 1, solid: true },
      { modelId: 'cannon', category: 'scenery', name: 'East Rampart Cannon', examine: 'Black iron siege cannon facing east.', plane: 1, x: 255, z: 383, rotation: 1, solid: true },
      { modelId: 'wooden_barricade', category: 'scenery', name: 'Rampart spikes', examine: 'Reinforces the parapet.', plane: 1, x: 245, z: 371, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Battlement watchfire', examine: 'Visible across Level 15 Wilderness.', plane: 1, x: 237, z: 380, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Battlement watchfire', examine: 'Visible across Level 15 Wilderness.', plane: 1, x: 253, z: 380, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Siege shot crate', examine: 'Black iron cannonballs.', plane: 1, x: 239, z: 372, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Powder barrel', examine: 'Dry black powder.', plane: 1, x: 251, z: 372, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Archer rack', examine: 'Longbows for rampart defenders.', plane: 1, x: 235, z: 375, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Archer rack', examine: 'Longbows for rampart defenders.', plane: 1, x: 255, z: 375, solid: true },
      // 4 Interactive Watchtower Ladders (`P1 <-> P2` in NW, NE, SW, SE corner towers!) + P2 Watchtower Props (`f11`!)
      {
        modelId: 'ladder', category: 'ladder', name: 'NW Watchtower Ladder', examine: 'Climbs to the NW corner watchtower.',
        plane: 1, x: 236, z: 372, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'ladder_up', fromPlane: 1, fromX: 236, fromZ: 372, upDest: { plane: 2, x: 236, z: 373 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'NW Watchtower Ladder', examine: 'Descends to the P1 ramparts.',
        plane: 2, x: 236, z: 372, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'ladder_down', fromPlane: 2, fromX: 236, fromZ: 372, downDest: { plane: 1, x: 236, z: 373 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'NE Watchtower Ladder', examine: 'Climbs to the NE corner watchtower.',
        plane: 1, x: 254, z: 372, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'ladder_up', fromPlane: 1, fromX: 254, fromZ: 372, upDest: { plane: 2, x: 254, z: 373 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'NE Watchtower Ladder', examine: 'Descends to the P1 ramparts.',
        plane: 2, x: 254, z: 372, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'ladder_down', fromPlane: 2, fromX: 254, fromZ: 372, downDest: { plane: 1, x: 254, z: 373 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'SW Watchtower Ladder', examine: 'Climbs to the SW corner watchtower.',
        plane: 1, x: 236, z: 388, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'ladder_up', fromPlane: 1, fromX: 236, fromZ: 388, upDest: { plane: 2, x: 236, z: 387 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'SW Watchtower Ladder', examine: 'Descends to the P1 ramparts.',
        plane: 2, x: 236, z: 388, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'ladder_down', fromPlane: 2, fromX: 236, fromZ: 388, downDest: { plane: 1, x: 236, z: 387 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'SE Watchtower Ladder', examine: 'Climbs to the SE corner watchtower.',
        plane: 1, x: 254, z: 386, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'ladder_up', fromPlane: 1, fromX: 254, fromZ: 386, upDest: { plane: 2, x: 254, z: 387 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'SE Watchtower Ladder', examine: 'Descends to the P1 ramparts.',
        plane: 2, x: 254, z: 386, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'ladder_down', fromPlane: 2, fromX: 254, fromZ: 386, downDest: { plane: 1, x: 254, z: 387 } },
      },
      { modelId: 'standing_brazier', category: 'scenery', name: 'NW Tower Beacon', examine: 'Watches over Level 15 Wilderness.', plane: 2, x: 235, z: 370, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'NE Tower Beacon', examine: 'Watches over the twin lava fissures.', plane: 2, x: 255, z: 370, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'SW Tower Beacon', examine: 'Watches over the southern badlands.', plane: 2, x: 235, z: 390, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'SE Tower Beacon', examine: 'Watches over the southern drawbridge.', plane: 2, x: 255, z: 390, solid: true },
      {
        modelId: 'spiral_stairs',
        category: 'stairs',
        name: 'Fortress Stairs',
        examine: 'Climbs to the Dark Warriors battlements.',
        plane: 0,
        x: 254,
        z: 388,
        solid: true,
        actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 254, fromZ: 388, upDest: { plane: 1, x: 253, z: 388 } },
      },
      {
        modelId: 'spiral_stairs',
        category: 'stairs',
        name: 'Fortress Stairs',
        examine: 'Descends to the courtyard hall.',
        plane: 1,
        x: 254,
        z: 388,
        solid: true,
        actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 254, fromZ: 388, downDest: { plane: 0, x: 253, z: 388 } },
      },
    ],
  });
  sealTowerCollision(wb, dwfTowers);
  // Open central courtyard crates & campfire inside Dark Warriors' Fortress
  wb.fillRect(0, 240, 375, 250, 385, TileUnderlay.WILDERNESS_ASH, TileOverlay.DIRT_PATH, true);
  wb.addProp({ modelId: 'campfire', category: 'scenery', name: 'Courtyard firepit', examine: 'Smoldering coals.', x: 245, z: 380, solid: true });
  wb.addProp({ modelId: 'crate', category: 'scenery', name: 'Courtyard crates', examine: 'Black iron bolts.', x: 242, z: 378, solid: true });
  wb.addProp({ modelId: 'barrel', category: 'scenery', name: 'Courtyard barrel', examine: 'Tar and oil.', x: 248, z: 382, solid: true });
  wb.addGroundSpawn('earth_rune', 245, 376, 0, 5, 90);
  wb.addGroundSpawn('body_rune', 243, 383, 0, 5, 90);

  // E. Crumbling Dark Gothic West Ruins (`168..214, 294..324`), East-Central Fort Ruins (`440..486, 248..276`), Hobgoblin Mine & Skeleton Coal Mine!
  wb.buildCityWallPolyline(0, [[172, 296], [190, 296]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[198, 296], [210, 296], [210, 310]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[172, 302], [172, 320], [186, 320]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[196, 320], [210, 320]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[184, 304], [196, 304], [196, 312]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[442, 250], [458, 250]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[466, 250], [484, 250], [484, 266]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[442, 256], [442, 274], [456, 274]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[468, 274], [484, 274]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[452, 258], [464, 258], [464, 266]], 'wall_gothic');
  wb.buildCityWallPolyline(0, [[472, 260], [478, 260], [478, 268]], 'wall_gothic');
  // Hobgoblin Mine (`250..272, 250..268` — Coal, Mithril, Adamantite!)
  for (const [ore, rx, rz] of [
    ['coal', 252, 254], ['coal', 256, 256], ['coal', 260, 254], ['coal', 264, 258],
    ['mithril', 254, 262], ['mithril', 258, 264], ['mithril', 262, 264],
    ['adamant', 266, 262], ['adamant', 270, 260],
  ] as [WildyOre, number, number][]) placeWildyOre(wb, ore, rx, rz);
  // Skeleton Coal Mine (`334..352, 372..386`)
  for (const [rx, rz] of [[336, 374], [340, 376], [344, 374], [348, 378], [338, 382], [344, 382], [350, 384]]) {
    placeWildyOre(wb, 'coal', rx, rz);
  }

  // F. Graveyard of Shadows (`444..484, 304..342`) Sloped Hollow & Boneyard (`492..534, 314..352`) Rolling Ridges (`w10_18`–`w10_19`!)
  wb.sculptValley(464, 322, 16, 15, 1.6, { minFloorY: 1.2 });
  wb.addFencePen(446, 306, 482, 340, { kind: 'wall_fence', gate: { x: 464, z: 340, edge: 'S', kind: 'gate_wood' } });
  // SW Dark Ruined Shadow Crypt Shack (`449..455, 331..337`)
  wb.buildCompositeStructure({
    name: 'Shadow Crypt Ruin',
    wallKind: 'wall_gothic',
    buildingStyle: 'wilderness_ruin',
    roofStyle: 'none',
    roofColor: '#2C2A2E',
    wallColor: '#48454A',
    floors: [{ plane: 0, shapes: [{ minX: 449, maxX: 455, minZ: 331, maxZ: 337 }], floorOverlay: TileOverlay.CAVE_FLOOR }],
    doors: [{ plane: 0, x: 455, z: 334, edge: 'E', kind: 'wall_archway' }],
    props: [
      { modelId: 'coffin_open', category: 'scenery', name: 'Opened Shadow Coffin', examine: 'Fresh claw marks line the lid.', x: 451, z: 333, width: 2, depth: 1, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Crypt candelabra', examine: 'Flickers dimly in the graveyard fog.', x: 450, z: 336, solid: true },
      { modelId: 'bone_pile', category: 'scenery', name: 'Crypt bones', examine: 'Ancient remains.', x: 453, z: 335, solid: false },
    ],
  });
  for (const [gx, gz, kind] of [
    [450, 311, 'tombstone'], [456, 312, 'gravestone_angel'], [462, 310, 'tombstone'], [473, 312, 'tombstone'], [478, 316, 'gravestone_angel'],
    [451, 321, 'tombstone'], [460, 319, 'tombstone'], [469, 320, 'tombstone'], [477, 326, 'tombstone'], [461, 329, 'gravestone_angel'],
    [468, 332, 'tombstone'], [475, 335, 'tombstone'], [458, 336, 'tombstone'],
  ] as [number, number, string][]) {
    wb.addProp({ modelId: kind, category: 'scenery', name: 'Shadow Grave', examine: 'Freshly disturbed dark earth.', x: gx, z: gz, solid: true });
  }
  for (const [bx, bz] of [[454, 317], [466, 316], [474, 329], [462, 335]]) {
    wb.addProp({ modelId: 'bone_pile', category: 'scenery', name: 'Graveyard bones', examine: 'Disturbed skeletal remains.', x: bx, z: bz, solid: false });
  }
  // Boneyard (`492..534, 314..352`) — Famous F2P Big Bones Prayer Ground (removed fake beige wall, rolling volcanic bone hills!)
  wb.sculptHill(512, 332, 18, 14, 2.8, { mode: 'max' });
  for (const [bx, bz] of [[500, 322], [508, 326], [516, 320], [504, 332], [514, 332], [524, 326]]) {
    wb.addGroundSpawn('big_bones', bx, bz, 0, 1, 70);
  }
  for (const [bx, bz] of [[496, 328], [510, 340], [520, 336], [528, 332]]) {
    wb.addGroundSpawn('bones', bx, bz, 0, 1, 50);
  }
  for (const [bx, bz] of [[498, 320], [506, 336], [516, 342], [526, 324], [514, 328], [502, 342]]) {
    wb.addProp({ modelId: 'bone_pile', category: 'scenery', name: 'Boneyard Skull Mound', examine: 'Heaped giant bones of the God Wars.', x: bx, z: bz, solid: false });
  }

  // G. SE Chaos Temple on +2.0m Volcanic Shelf over Deep -0.4m Crescent Lava Chasm (`454..490, 382..416`, `w10_16`!)
  wb.sculptPlateau(456, 384, 488, 414, 2.0, { apron: 5, mode: 'max' });
  wb.setBuildingTerrace(464, 390, 480, 406, 2.0, 4);
  for (let z = 406; z <= 422; z++) {
    for (let x = 471; x <= 473; x++) {
      const idx = z * WORLD_SIZE + x;
      wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
      wb.overlays[idx] = TileOverlay.CAVE_FLOOR;
      wb.overlayShapes[idx] = 1;
      wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE);
    }
  }
  paintLavaChannel(wb, [[486, 396], [500, 380], [516, 370], [520, 354], [532, 344], [530, 328]], 1.4, -0.4);
  wb.buildCompositeStructure({
    name: 'Wilderness Chaos Temple',
    wallKind: 'wall_gothic',
    buildingStyle: 'wilderness_ruin',
    roofStyle: 'none',
    roofColor: '#2E2B2D',
    wallColor: '#545052',
    floors: [
      { plane: 0, shapes: [{ kind: 'octagon', cx: 472, cz: 398, radius: 7, cutCorner: 3 }], floorOverlay: TileOverlay.CAVE_FLOOR },
    ],
    doors: [{ plane: 0, x: 472, z: 405, edge: 'S', kind: 'wall_archway' }],
    props: [
      { modelId: 'chaos_altar_wildy', category: 'altar', name: 'Chaos Altar', examine: 'Dark altar of Zamorak — restores Prayer inside the Wilderness!', x: 471, z: 396, width: 2, depth: 1, solid: true, actions: ['Pray-at', 'Examine'] },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Chaos Fire Brazier', examine: 'Smolders with Zamorakian flame.', x: 468, z: 398, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Chaos Fire Brazier', examine: 'Smolders with Zamorakian flame.', x: 476, z: 398, solid: true },
    ],
  });
  wb.addGroundSpawn('wine_of_zamorak', 472, 399, 0, 1, 100);

  // SW Low-Level Chaos Temple (`262..272, 422..432` — dark weathered ruin stone, cleanly north of Black Knights' Fortress!)
  wb.buildCityWallPolyline(0, [[262, 422], [272, 422], [272, 432], [262, 432]], 'wall_gothic', { gates: [{ x: 267, z: 432, kind: 'wall_archway' }] });
  wb.addProp({ modelId: 'chaos_altar_wildy', category: 'altar', name: 'West Chaos Altar', examine: 'Weathered Zamorakian prayer stone.', x: 266, z: 426, width: 2, depth: 1, solid: true, actions: ['Pray-at', 'Examine'] });
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'West Chaos Brazier', examine: 'Burns dimly beside the dark altar.', x: 264, z: 428, solid: true });
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'West Chaos Brazier', examine: 'Burns dimly beside the dark altar.', x: 270, z: 428, solid: true });

  // H. Rich Wilderness HDOS 3D Atmosphere: Deadwood, Crumbling Stone Ruin Arches, Bone Piles, Volcanic Crags, Barricades & Frozen Pines!
  wb.addTreeGrove([
    { x: 422, z: 368, kind: 'dead_morytania' }, { x: 430, z: 374, kind: 'dead' }, { x: 438, z: 362, kind: 'dead_morytania' },
    { x: 540, z: 374, kind: 'dead_morytania' }, { x: 548, z: 382, kind: 'dead' }, { x: 556, z: 372, kind: 'dead_morytania' },
    { x: 564, z: 384, kind: 'dead' }, { x: 552, z: 394, kind: 'dead_morytania' }, { x: 536, z: 392, kind: 'dead' },
    { x: 454, z: 314, kind: 'dead_morytania' }, { x: 474, z: 330, kind: 'dead' }, { x: 500, z: 316, kind: 'dead_morytania' },
    { x: 282, z: 368, kind: 'dead_morytania' }, { x: 294, z: 376, kind: 'dead' }, { x: 214, z: 344, kind: 'dead_morytania' },
    { x: 222, z: 356, kind: 'dead' }, { x: 316, z: 224, kind: 'dead_morytania' }, { x: 396, z: 226, kind: 'dead' },
    { x: 492, z: 266, kind: 'dead_morytania' }, { x: 544, z: 244, kind: 'dead' },
    { x: 368, z: 404, kind: 'dead_morytania' }, { x: 382, z: 412, kind: 'dead' }, { x: 408, z: 398, kind: 'dead_morytania' },
    { x: 312, z: 394, kind: 'dead' }, { x: 326, z: 410, kind: 'dead_morytania' }, { x: 288, z: 416, kind: 'dead' },
  ]);
  // Crumbling Barren Wilderness Ruin Pillars & Fallen Rubble across Demonic Ruins, West/East Ruins & Cemeteries (ZERO green-moss arches in scorched Wilderness!)
  const wildyRuins: [number, number][] = [[534, 100], [462, 250], [190, 296], [524, 160], [504, 218], [464, 336], [192, 256], [352, 412]];
  for (let i = 0; i < wildyRuins.length; i++) {
    const [ax, az] = wildyRuins[i];
    wb.addProp({
      modelId: i % 2 === 0 ? 'pillar_stone' : 'dungeon_rubble',
      category: 'scenery',
      name: 'Crumbling Wilderness Ruin',
      examine: 'Barren scorched relic of the God Wars.',
      x: ax,
      z: az,
      solid: true,
    });
  }
  for (const [rx, rz] of [[528, 110], [448, 256], [478, 268], [180, 304], [202, 314], [520, 174], [344, 398], [420, 386]]) {
    wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Scorched God Wars rubble', examine: 'Shattered masonry from the Third Age.', x: rx, z: rz, solid: true });
  }
  // Boneyard, Red Dragon Isle & Wilderness Volcano Bone Piles!
  for (const [bx, bz] of [[502, 324], [512, 326], [520, 322], [508, 336], [522, 338], [438, 166], [450, 168], [358, 290], [370, 304]]) {
    wb.addProp({ modelId: 'bone_pile', category: 'scenery', name: 'Wilderness bone pile', examine: 'Bleached bones scattered across the ash.', x: bx, z: bz, solid: false });
  }
  // Volcanic Basalt Outcrops, Bandit Barricades, Fallen Logs & Frozen Waste Pines/Crystals!
  const wildyCrags: [number, number][] = [[322, 276], [404, 276], [322, 326], [404, 326], [458, 28], [490, 28], [270, 186], [412, 214]];
  for (let i = 0; i < wildyCrags.length; i++) {
    const [cx, cz] = wildyCrags[i];
    wb.addProp({
      modelId: i % 2 === 0 ? 'stalagmite_cluster' : 'dungeon_rubble',
      category: 'scenery',
      name: 'Basalt volcanic outcrop',
      examine: 'Jagged barren dark Wilderness crag.',
      x: cx,
      z: cz,
      solid: true,
    });
  }
  // Extra dense skeletal dead-tree thickets & subtle ochre-ash ridges across mid-Wilderness (`osrs.world` s3_01..s3_12!)
  wb.addTreeGrove([
    { x: 280, z: 320, kind: 'dead_morytania' }, { x: 292, z: 334, kind: 'dead' }, { x: 304, z: 318, kind: 'dead_morytania' },
    { x: 324, z: 364, kind: 'dead' }, { x: 336, z: 356, kind: 'dead_morytania' }, { x: 386, z: 362, kind: 'dead' },
    { x: 406, z: 348, kind: 'dead_morytania' }, { x: 432, z: 312, kind: 'dead' }, { x: 486, z: 296, kind: 'dead_morytania' },
    { x: 526, z: 286, kind: 'dead' }, { x: 268, z: 224, kind: 'dead_morytania' }, { x: 338, z: 212, kind: 'dead' },
    { x: 422, z: 218, kind: 'dead_morytania' }, { x: 472, z: 196, kind: 'dead' }, { x: 544, z: 184, kind: 'dead_morytania' },
    { x: 204, z: 382, kind: 'dead' }, { x: 214, z: 398, kind: 'dead_morytania' }, { x: 286, z: 404, kind: 'dead' },
  ]);
  for (const [bx, bz] of [[234, 302], [262, 302], [225, 376], [225, 384], [241, 399], [249, 399]]) {
    wb.addProp({ modelId: 'wooden_barricade', category: 'scenery', name: 'Bandit spike barricade', examine: 'Sharpened stakes defending outlaw turf.', x: bx, z: bz, solid: true });
  }
  for (const [lx, lz] of [[304, 360], [398, 376], [432, 334], [546, 360], [278, 278]]) {
    wb.addProp({ modelId: 'fallen_log', category: 'scenery', name: 'Charred fallen log', examine: 'Blackened deadwood.', x: lx, z: lz, solid: true });
  }
  for (const [tx, tz] of [[160, 50], [166, 72], [186, 56], [164, 110], [188, 134], [674, 260], [734, 260], [674, 300], [734, 300]]) {
    wb.addProp({ modelId: 'snow_pine', category: 'scenery', name: 'Northern frost spruce', examine: 'Snow-dusted spruce clinging to frozen Wilderness cliffs.', x: tx, z: tz, solid: true });
  }
  for (const [ix, iz] of [[172, 48], [184, 88], [168, 132], [682, 294], [724, 294]]) {
    wb.addProp({ modelId: 'ice_crystal_rock', category: 'scenery', name: 'Glacial ice formation', examine: 'Jagged frost crystal.', x: ix, z: iz, solid: true });
  }
  // Note: Continuous Wilderness Ditch along z = 494 (x: 286..566) is authored cleanly by barbarian_edgeville.ts & varrock.ts!
}

// === WILDERNESS & DAEMONHEIM NPC SPAWNS (Disjoint ID Range: 10001..10999) ===
let nextWildyNpcId = 10001;
const wildySpawns: NpcSpawnDef[] = [];
function wsp(typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): void {
  wildySpawns.push({ id: nextWildyNpcId++, typeId, x, z, plane, facing });
}

// Frozen Waste Plateau (Ice Giants & Ice Warriors)
for (const [x, z] of [[170, 62], [182, 74], [174, 96], [193, 120]]) wsp('ice_giant', x, z);
for (const [x, z] of [[176, 44], [168, 82], [180, 146]]) wsp('ice_warrior', x, z);

// Pirates' Hideout & Rogues' Castle
for (const [x, z] of [[257, 31], [264, 36], [260, 56], [524, 52], [534, 52], [528, 44]]) wsp('pirate', x, z);

// Mage Arena & Mage Bank
wsp('banker', 311, 47, 0, 0);
wsp('banker', 313, 47, 0, 0);
wsp('lundail', 311, 51, 0, 128); // Lundail's Arena-side Rune Shop
for (const [x, z] of [[328, 48], [336, 48], [332, 54]]) wsp('dark_wizard_lvl20', x, z);

// Scorpion Pit
for (const [x, z] of [[462, 34], [474, 32], [486, 36], [470, 40], [480, 38]]) wsp('scorpion', x, z);

// Lava Maze, Demonic Ruins & Wilderness Volcano (Lesser & Greater Demons!)
for (const [x, z] of [[283, 143], [312, 144], [334, 133], [356, 294], [372, 294], [364, 312]]) wsp('lesser_demon', x, z);
for (const [x, z] of [[304, 134], [528, 106], [540, 106], [534, 110], [354, 308], [374, 308]]) wsp('greater_demon', x, z);

// Red Dragon Isle
for (const [x, z] of [[436, 158], [448, 162], [436, 172], [449, 172]]) wsp('red_dragon', x, z);

// Forgotten Cemetery, Graveyard of Shadows & Boneyard
for (const [x, z] of [[182, 248], [198, 250], [454, 326], [472, 324], [504, 326], [516, 328], [522, 336], [342, 380]]) wsp('skeleton', x, z);
for (const [x, z] of [[178, 236], [202, 238], [458, 314], [470, 332]]) wsp('zombie', x, z);
for (const [x, z] of [[190, 246], [464, 328]]) wsp('ghost', x, z);

// Bandit Camp, Dark Warriors' Fortress, Hobgoblin Mine & Chaos Temples!
wsp('noterazzo', 240, 295, 0, 0); // Noterazzo's Bandit Camp Duty-Free General Store
for (const [x, z] of [[246, 304], [256, 306], [242, 312], [238, 376], [252, 376], [238, 386], [252, 386], [245, 384]]) wsp('black_knight', x, z);
for (const [x, z] of [[256, 260], [266, 256], [190, 308], [200, 312]]) wsp('hobgoblin', x, z);
for (const [x, z] of [[468, 396], [476, 396], [267, 428]]) wsp('dark_wizard_lvl20', x, z);
for (const [x, z] of [[456, 262], [472, 262], [300, 254], [412, 254]]) wsp('hill_giant', x, z);
for (const [x, z] of [[370, 200], [382, 204], [520, 170], [504, 224]]) wsp('moss_giant', x, z);

// Daemonheim Expedition Camp & Banker
wsp('banker', 698, 279, 0, 0);
wsp('guard', 696, 288, 0, 0);
wsp('guard', 710, 288, 0, 0);
wsp('man', 704, 318, 0);
wsp('woman', 712, 322, 0);

// === WILDERNESS & DAEMONHEIM ZONES (Accurately Tagged `multiCombat` Hotspots!) ===
const WILDERNESS_ZONES: readonly ZoneDef[] = [
  // Multi-combat Wilderness hotspots (crossed-swords HUD badge!)
  { id: 'wilderness', name: 'Demonic Ruins & Lava River (Multi)', minX: 414, maxX: 576, minZ: 92, maxZ: 204, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#42302C', fogStart: 38, fogEnd: 100, multiCombat: true },
  { id: 'wilderness', name: "Rogues' Castle (Multi)", minX: 508, maxX: 552, minZ: 30, maxZ: 72, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#3C3638', fogStart: 38, fogEnd: 100, multiCombat: true },
  { id: 'wilderness', name: 'Lava Maze (Multi)', minX: 236, maxX: 358, minZ: 102, maxZ: 178, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#4C2E24', fogStart: 38, fogEnd: 98, multiCombat: true },
  { id: 'wilderness', name: 'Wilderness Volcano (Multi)', minX: 310, maxX: 420, minZ: 244, maxZ: 356, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#4A322C', fogStart: 38, fogEnd: 100, multiCombat: true },
  { id: 'wilderness', name: "Dark Warriors' Fortress (Multi)", minX: 226, maxX: 264, minZ: 362, maxZ: 398, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#3A3438', fogStart: 38, fogEnd: 100, multiCombat: true },
  { id: 'wilderness', name: 'Boneyard & Chaos Temple (Multi)', minX: 444, maxX: 540, minZ: 302, maxZ: 424, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#46322E', fogStart: 38, fogEnd: 100, multiCombat: true },
  // Daemonheim Eastern Peninsula (Safe Camp!)
  { id: 'daemonheim', name: 'Daemonheim', minX: 628, maxX: 798, minZ: 194, maxZ: 444, biome: 'snow', musicTrack: 'spooky', skyHex: '#768CA2', fogStart: 46, fogEnd: 120 },
  // Frozen Waste Plateau
  { id: 'frozen_waste', name: 'Frozen Waste Plateau', minX: 145, maxX: 218, minZ: 14, maxZ: 184, biome: 'snow', musicTrack: 'battle_fanfare', skyHex: '#B8CCE0', fogStart: 44, fogEnd: 112 },
  // General Single-Way Wilderness (runs right up to the real z = 494 Wilderness Ditch!)
  { id: 'wilderness', name: 'The Wilderness', minX: 145, maxX: 632, minZ: 10, maxZ: 493, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#463C38', fogStart: 40, fogEnd: 104 },
];

export const wildernessRegion: RegionModule = {
  id: 'wilderness',
  name: 'The Wilderness (Levels 1-56) & Daemonheim',
  bounds: { minX: 145, maxX: 798, minZ: 10, maxZ: 434 },
  npcSpawns: wildySpawns,
  zones: WILDERNESS_ZONES,
  build(wb: WorldBuilder): void {
    wb.markHandAuthored(145, 10, 798, 434);

    buildWildernessMacroTopography(wb);
    buildFenceAndObelisks(wb);
    buildZone1NW(wb);
    buildZone2NEAndDaemonheim(wb);
    buildZone3MidAndSouth(wb);
  },
};
