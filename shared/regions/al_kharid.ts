// Hand-Authored Kharidian Desert & Al Kharid Region (`shared/regions/al_kharid.ts`)
// Traced pixel-by-pixel off locked 10-tile grid crop `/tmp/osrs-refs/grid-crops/z12_alkharid_duel_abbey.png`
// (REF_PX_PER_TILE = 2.10, REF_OFFSET_X = 12, REF_OFFSET_Z = 10 -> bounds x: 495..765, z: 702..944).
// Wave 2B Proportions Locked:
//   - Cozy 5x5..7x7 notched/L-shaped desert bazaar shops & cottages (authentic narrow 2-tile alleys!)
//   - Pure white-plastered stucco U-shaped 2F Al Kharid Palace (open central sand courtyard + 3-tier fountain + 4 jackal_statues, ZERO domes on P1 carpet!)
//   - Organic U-shaped Sunken Sandstone Al Kharid Mining Canyon (+2.6m rim / -1.4m quarry floor, Scorpions, 32+ Copper..Adamantite veins)
//   - Shantay Pass (dark volcanic palisade, thatched shade pavilion, Shantay, whitewashed Ankh jail — ZERO fake oval oasis!)
//   - 6-Pit (3x2) Roman-Arched Sandstone Duel Arena w/ duel_arena_bleachers, Hospital & Bank
//   - White-Marble Mage Training Arena
//   - Citharede Abbey Coastal Cliff Cloister
//   - Fire Altar Mysterious Ruins NE of Al Kharid (ZERO fake Agility Pyramid!)

import {
  CollisionFlag,
  Plane,
  TileOverlay,
  TileOverlayId,
  TileUnderlay,
  WORLD_SIZE,
  ZoneDef,
} from '../types.js';
import { NpcSpawnDef } from '../npcs.js';
import { RegionModule, StructureShape, WorldBuilder } from '../worldBuilder.js';
import { ALTAR_PORTALS } from './dungeons.js';

export const AL_KHARID_PORTALS = {
  spawn: { plane: 0 as Plane, x: 526, z: 860 },
  tollGate: { plane: 0 as Plane, x: 499, z: 825 },
  fireAltarRuins: { plane: 0 as Plane, x: 562, z: 754 },
  shantayPassGate: { plane: 0 as Plane, x: 542, z: 934 },
  duelArenaLobby: { plane: 0 as Plane, x: 576, z: 810 },
  mageTrainingArena: { plane: 0 as Plane, x: 611, z: 740 },
  citharedeAbbey: { plane: 0 as Plane, x: 676, z: 882 },
} as const;

type DesertOre = 'copper' | 'tin' | 'iron' | 'silver' | 'coal' | 'gold' | 'mithril' | 'adamant';
const DESERT_ORE_META: Record<DesertOre, { modelId: string; name: string; examine: string }> = {
  copper: { modelId: 'rock_copper', name: 'Copper rocks', examine: 'Sun-baked desert copper ore.' },
  tin: { modelId: 'rock_tin', name: 'Tin rocks', examine: 'Silvery tin veins in sandstone.' },
  iron: { modelId: 'rock_iron', name: 'Iron rocks', examine: 'Rich rust-red iron ore.' },
  silver: { modelId: 'rock_silver', name: 'Silver rocks', examine: 'Gleaming Kharidian silver veins.' },
  coal: { modelId: 'rock_coal', name: 'Coal rocks', examine: 'Dark seams of coal.' },
  gold: { modelId: 'rock_gold', name: 'Gold rocks', examine: 'Glittering veins of desert gold.' },
  mithril: { modelId: 'rock_mithril', name: 'Mithril rocks', examine: 'Deep sapphire mithril veins.' },
  adamant: { modelId: 'rock_adamant', name: 'Adamantite rocks', examine: 'Tough green adamantite ore.' },
};

function placeDesertOre(wb: WorldBuilder, ore: DesertOre, x: number, z: number): void {
  const m = DESERT_ORE_META[ore];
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

/** Paints crisp authentic 2-tile wide OSRS dirt/sandstone lanes (never chunky 5-tile highways!). */
function paintNarrowLane(wb: WorldBuilder, waypoints: readonly [number, number][], overlay: TileOverlayId = TileOverlay.DIRT_PATH): void {
  for (let w = 0; w < waypoints.length - 1; w++) {
    const [x1, z1] = waypoints[w];
    const [x2, z2] = waypoints[w + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
    for (let i = 0; i <= steps; i++) {
      const cx = Math.round(x1 + ((x2 - x1) * i) / steps);
      const cz = Math.round(z1 + ((z2 - z1) * i) / steps);
      for (let dz = 0; dz <= 1; dz++) {
        for (let dx = 0; dx <= 1; dx++) {
          const tx = cx + dx;
          const tz = cz + dz;
          if (!wb.inBounds(tx, tz)) continue;
          const idx = tz * WORLD_SIZE + tx;
          if (wb.collision[idx] & (CollisionFlag.WATER | CollisionFlag.UNWALKABLE)) continue;
          if (wb.buildingIds[idx] !== 0) continue;
          wb.overlays[idx] = overlay;
          wb.overlayShapes[idx] = 1;
        }
      }
    }
  }
}

/** Smooth helper to carve the 6 Duel Arena interior sand pit floors gently below the +1.4m terrace. */
function recessDuelPit(wb: WorldBuilder, x1: number, z1: number, x2: number, z2: number): void {
  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const rx = Math.max(3, (x2 - x1) * 0.45);
  const rz = Math.max(3, (z2 - z1) * 0.45);
  wb.sculptValley(cx, cz, rx, rz, 0.75, { flatFloorRatio: 0.65, minFloorY: 0.65, falloff: 'steep' });
}

/** Helper to build a compact authentic 5x5..7x7 (or notched L-shaped) white-plastered Al Kharid shop/house. */
function buildDesertHouse(
  wb: WorldBuilder,
  opts: {
    name: string;
    shapes: readonly StructureShape[];
    door: { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W'; kind?: 'door_wood' | 'wall_archway' };
    floorOverlay?: typeof TileOverlay.SANDSTONE_TILE | typeof TileOverlay.TIMBER_PLANK | typeof TileOverlay.CASTLE_FLAGSTONE;
    props?: Parameters<WorldBuilder['buildCompositeStructure']>[0]['props'];
  }
): number {
  return wb.buildCompositeStructure({
    name: opts.name,
    wallKind: 'wall_alkharid_whitewash',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'flat_sandstone',
    roofColor: '#EFECE4',
    wallColor: '#F3F0E8',
    floors: [
      {
        plane: 0,
        shapes: opts.shapes,
        floorOverlay: opts.floorOverlay ?? TileOverlay.SANDSTONE_TILE,
      },
    ],
    doors: [
      {
        plane: 0,
        x: opts.door.x,
        z: opts.door.z,
        edge: opts.door.edge,
        kind: opts.door.kind ?? 'door_wood',
      },
    ],
    props: opts.props,
  });
}

/** 1. Al Kharid Border Wall & 10gp Toll Gatehouse (x = 499, z = 782..862 — strictly dry land, ZERO water walls!) */
function buildAlKharidTollGate(wb: WorldBuilder): void {
  for (let z = 782; z <= 862; z++) {
    if (z === 825) {
      wb.addWall(0, 499, z, 'E', 'toll_gate', 0, {
        interactive: true,
        openByDefault: false,
        name: 'Al Kharid Toll Gate',
        examine: 'Pay 10 coins to cross into Al Kharid (free after Prince Ali Rescue!).',
        tollCostGp: 10,
      });
    } else {
      // Never emit submerged border wall segments into the River Lum estuary!
      const cW = wb.collision[z * WORLD_SIZE + 499];
      const cE = wb.collision[z * WORLD_SIZE + 500];
      if ((cW & CollisionFlag.WATER) || (cE & CollisionFlag.WATER)) continue;
      // Authentic OSRS dark wrought-iron spiked border fence along Al Kharid ridge (osrs.world s18!)
      wb.addWall(0, 499, z, 'E', 'wall_iron_bars', 0);
    }
  }
  // Note: ArchitectureRenderer emits the dedicated toll_gate.glb arch directly on (499,825:E) — ZERO double-stacked alkharid_archway!
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Al Kharid Gatehouse Brazier', examine: 'Burns bright beside the Emir\'s border gate.', x: 501, z: 823, solid: true });
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Al Kharid Gatehouse Brazier', examine: 'Burns bright beside the Emir\'s border gate.', x: 501, z: 827, solid: true });
  wb.addProp({ modelId: 'signpost', category: 'scenery', name: 'Desert Signpost', examine: 'East: Al Kharid Bazaar & Palace | North: Scorpion Chasm | South: Shantay Pass.', x: 503, z: 824, solid: true });
}

/** 2. Jagged Horseshoe Sandstone Al Kharid Mining Canyon (`x: 508..578, z: 706..796`) + Desert Cliff Ridges + Oasis `(538, 790)` */
function buildScorpionMiningCanyon(wb: WorldBuilder): void {
  // Craggy multi-lobed sandstone cliff edges wrapping West, North, and East of the quarry (sharp natural crags, NO rounded sausages!)
  const paintCliffStrip = (pts: readonly [number, number][], halfW: number, underlay: typeof TileUnderlay.CANYON_SANDSTONE | typeof TileUnderlay.DIRT_EARTH) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
      for (let s = 0; s <= steps; s++) {
        const cx = x1 + ((x2 - x1) * s) / steps;
        const cz = z1 + ((z2 - z1) * s) / steps;
        const pad = Math.ceil(halfW) + 3;
        for (let dz = -pad; dz <= pad; dz++) {
          for (let dx = -pad; dx <= pad; dx++) {
            const tx = Math.round(cx + dx);
            const tz = Math.round(cz + dz);
            if (!wb.inBounds(tx, tz)) continue;
            const jag = Math.sin(tx * 0.45) * 1.4 + Math.cos(tz * 0.41) * 1.4 + Math.sin((tx + tz) * 0.22) * 1.0;
            if (Math.hypot(dx, dz) > halfW + jag * 0.48) continue;
            const idx = tz * WORLD_SIZE + tx;
            if (wb.collision[idx] & CollisionFlag.WATER) continue;
            if (wb.buildingIds[idx] !== 0) continue;
            wb.underlays[idx] = underlay;
            if (wb.overlays[idx] !== TileOverlay.DIRT_PATH && wb.overlays[idx] !== TileOverlay.COBBLESTONE) {
              wb.overlays[idx] = TileOverlay.NONE;
              wb.overlayShapes[idx] = 0;
            }
            wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
          }
        }
      }
    }
  };
  // Sunken rocky pit floor first (irregular quarry floor!)
  paintCliffStrip([[540, 782], [535, 756], [538, 728], [549, 723], [554, 754], [546, 780]], 10, TileUnderlay.DIRT_EARTH);
  // Crisp craggy sandstone horseshoe escarpment around West, North, East of the quarry!
  paintCliffStrip([[515, 784], [511, 758], [515, 730], [522, 712], [544, 709], [565, 715], [572, 736], [570, 764], [563, 774]], 3.6, TileUnderlay.CANYON_SANDSTONE);
  // Natural craggy coastal/desert bluffs framing East Duel Arena & Abbey approaches + winding desert ridge trail!
  paintCliffStrip([[643, 722], [651, 756], [655, 792], [652, 830], [642, 856]], 3.2, TileUnderlay.CANYON_SANDSTONE);
  paintCliffStrip([[586, 860], [614, 856], [642, 858], [662, 868]], 3.0, TileUnderlay.CANYON_SANDSTONE);
  paintNarrowLane(wb, [[542, 788], [542, 760], [536, 738], [548, 726]], TileOverlay.DIRT_PATH);
  // Winding 2-tile pale desert cliff trail wrapping east of Duel Arena down to Citharede Abbey (matches z12 left panel!)
  paintNarrowLane(wb, [[626, 762], [646, 770], [648, 804], [646, 840], [634, 858], [652, 868], [670, 882]], TileOverlay.DIRT_PATH);

  // Wave 10 Scorpion Mining Canyon: dramatic +4.4m northern horseshoe rim plunging steeply down into the quarry pit (`w10_01`!)
  wb.sculptRidge(
    [[514, 782], [512, 748], [516, 718], [542, 710], [566, 718], [570, 748], [566, 774]],
    10,
    4.4,
    { mode: 'max', flatCrestRatio: 0.3, falloff: 'steep' }
  );
  wb.sculptValley(542, 750, 20, 28, 4.8, { flatFloorRatio: 0.4, minFloorY: -1.4, falloff: 'steep' });

  for (const [bx, bz] of [
    [516, 720], [515, 734], [516, 750], [515, 766], [518, 778],
    [526, 714], [540, 713], [556, 714], [566, 722], [567, 738], [566, 756], [564, 770],
  ]) {
    wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Sandstone cliff crag', examine: 'Stratified ochre canyon rock.', x: bx, z: bz, solid: true });
  }

  const canyonOres: [DesertOre, number, number][] = [
    ['copper', 524, 768], ['copper', 527, 772], ['copper', 531, 774], ['copper', 525, 762],
    ['tin', 554, 768], ['tin', 557, 772], ['tin', 552, 764],
    ['iron', 524, 752], ['iron', 526, 748], ['iron', 528, 744], ['iron', 556, 754], ['iron', 558, 748], ['iron', 554, 744], ['iron', 536, 756], ['iron', 548, 756],
    ['silver', 525, 736], ['silver', 528, 732], ['silver', 555, 736], ['silver', 558, 732], ['silver', 542, 744],
    ['coal', 532, 726], ['coal', 536, 724], ['coal', 548, 724], ['coal', 552, 726],
    ['gold', 528, 722], ['gold', 556, 722],
    ['mithril', 538, 720], ['mithril', 544, 720], ['mithril', 550, 732],
    ['adamant', 541, 719], ['adamant', 546, 720],
  ];
  for (const [ore, rx, rz] of canyonOres) placeDesertOre(wb, ore, rx, rz);

  // Authentic Desert Oasis Watering Hole at `(538, 790)` + Iconic Twin Oasis Ponds NE of Toll Gate (`514..530, 796..812`, `w10_01`!)
  wb.setWaterEllipse(538, 790, 4.5, 3.2, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_MEADOW);
  wb.setWaterBasinHeight(532, 785, 544, 795, 1.45);
  wb.sculptValley(522, 803, 12, 10, 1.3, { minFloorY: 1.45 });
  wb.setWaterEllipse(518, 801, 3.1, 2.5, TileOverlay.WATER_RIVER, TileUnderlay.SAND_DESERT);
  wb.setWaterEllipse(526, 805, 2.7, 2.3, TileOverlay.WATER_RIVER, TileUnderlay.SAND_DESERT);
  wb.setWaterBasinHeight(513, 796, 531, 811, 1.25);
  wb.addTreeGrove([
    { x: 532, z: 787, kind: 'palm' }, { x: 544, z: 787, kind: 'palm' },
    { x: 533, z: 794, kind: 'palm' }, { x: 543, z: 794, kind: 'palm' },
    { x: 513, z: 801, kind: 'palm' }, { x: 522, z: 796, kind: 'palm' }, { x: 530, z: 801, kind: 'palm' },
  ]);
  for (const [rx, rz] of [[522, 809], [529, 809]]) {
    wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Oasis sandstone rock', examine: 'Sun-warmed stones ringing the twin desert ponds.', x: rx, z: rz, solid: true });
  }
  for (const [cx, cz] of [[511, 798], [552, 796], [566, 792], [522, 811], [562, 812]]) {
    wb.addProp({ modelId: 'cactus', category: 'scenery', name: 'Desert cactus', examine: 'Prickly Kharidian desert cactus.', x: cx, z: cz, solid: true });
  }
}

/** 3. Pure White-Plastered Stucco Al Kharid Palace (`x: 522..546, z: 868..898`) — Compact authentic U-shape! */
function buildAlKharidPalace(wb: WorldBuilder): void {
  wb.fillRect(0, 522, 868, 546, 898, TileUnderlay.SAND_DESERT, TileOverlay.SANDSTONE_TILE, true);
  wb.fillRect(0, 530, 871, 538, 883, TileUnderlay.SAND_DESERT, TileOverlay.NONE, true);

  wb.buildCompositeStructure({
    name: 'Al Kharid Palace',
    wallKind: 'wall_alkharid_whitewash',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'flat_sandstone',
    roofColor: '#EFECE4',
    wallColor: '#F3F0E8',
    floors: [
      {
        plane: 0,
        shapes: [
          { minX: 522, maxX: 528, minZ: 870, maxZ: 897 }, // West Guard Wing
          { minX: 522, maxX: 546, minZ: 886, maxZ: 897 }, // South Emir Throne Wing
          { minX: 540, maxX: 546, minZ: 870, maxZ: 897 }, // East Vizier Wing
        ],
        floorOverlay: TileOverlay.SANDSTONE_TILE,
        floorPatches: [
          { minX: 529, maxX: 539, minZ: 888, maxZ: 895, overlay: TileOverlay.CHECKER_MARBLE },
        ],
      },
      {
        plane: 1,
        shapes: [
          { minX: 522, maxX: 527, minZ: 872, maxZ: 897 },
          { minX: 522, maxX: 546, minZ: 888, maxZ: 897 },
          { minX: 541, maxX: 546, minZ: 872, maxZ: 897 },
        ],
        floorOverlay: TileOverlay.SANDSTONE_TILE,
        floorPatches: [
          { minX: 529, maxX: 539, minZ: 891, maxZ: 895, overlay: TileOverlay.RED_CARPET },
        ],
      },
    ],
    roofParts: [
      { minX: 522, maxX: 527, minZ: 872, maxZ: 897, plane: 1, roofStyle: 'flat_sandstone', roofColor: '#EFECE4' },
      { minX: 522, maxX: 546, minZ: 888, maxZ: 897, plane: 1, roofStyle: 'flat_sandstone', roofColor: '#EFECE4' },
      { minX: 541, maxX: 546, minZ: 872, maxZ: 897, plane: 1, roofStyle: 'flat_sandstone', roofColor: '#EFECE4' },
    ],
    doors: [
      { plane: 0, x: 534, z: 886, edge: 'N', kind: 'wall_archway' },
      { plane: 0, x: 533, z: 886, edge: 'N', kind: 'wall_archway' },
      { plane: 0, x: 535, z: 886, edge: 'N', kind: 'wall_archway' },
      { plane: 0, x: 528, z: 878, edge: 'E', kind: 'door_wood' },
      { plane: 0, x: 540, z: 878, edge: 'W', kind: 'door_wood' },
      { plane: 0, x: 534, z: 897, edge: 'S', kind: 'door_wood' },
    ],
    partitions: [
      { plane: 0, axis: 'V', fixed: 528, from: 886, to: 896, edge: 'E', gaps: [{ at: 891, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 540, from: 886, to: 896, edge: 'W', gaps: [{ at: 891, kind: 'wall_archway' }] },
      { plane: 1, axis: 'V', fixed: 528, from: 888, to: 896, edge: 'E', gaps: [{ at: 892, kind: 'door_wood' }] },
      { plane: 1, axis: 'V', fixed: 540, from: 888, to: 896, edge: 'W', gaps: [{ at: 892, kind: 'door_wood' }] },
    ],
    props: [
      // P0 Throne Room, West Guard Wing & East Vizier Wing (richly dressed <= 10 t/p, ZERO floating banners!)
      { modelId: 'throne', category: 'scenery', name: "Emir's Throne", examine: 'The gilded throne of Al Kharid.', plane: 0, x: 534, z: 894, rotation: 2, solid: true },
      { modelId: 'banner_alkharid', category: 'scenery', name: 'Royal Palace Standard', examine: 'Embroidered with the gold crescent of Al Kharid.', plane: 0, x: 530, z: 897, solid: true },
      { modelId: 'banner_alkharid', category: 'scenery', name: 'Royal Palace Standard', examine: 'Embroidered with the gold crescent of Al Kharid.', plane: 0, x: 538, z: 897, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Gilded Throne Candelabra', examine: 'Illuminates the Emir\'s court.', plane: 0, x: 531, z: 894, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Gilded Throne Candelabra', examine: 'Illuminates the Emir\'s court.', plane: 0, x: 537, z: 894, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Palace Brass Brazier', examine: 'Scented with desert cedar incense.', plane: 0, x: 531, z: 887, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Palace Brass Brazier', examine: 'Scented with desert cedar incense.', plane: 0, x: 537, z: 887, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Stucco colonnade pillar', examine: 'Supports the palace gallery.', plane: 0, x: 530, z: 889, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Stucco colonnade pillar', examine: 'Supports the palace gallery.', plane: 0, x: 538, z: 889, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Stucco colonnade pillar', examine: 'Supports the palace gallery.', plane: 0, x: 530, z: 893, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Stucco colonnade pillar', examine: 'Supports the palace gallery.', plane: 0, x: 538, z: 893, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Silk throne rug', examine: 'Woven crimson and turquoise wool.', plane: 0, x: 534, z: 890, solid: false },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Palace guard bed', examine: 'Cool linen desert quarters.', plane: 0, x: 523, z: 875, width: 2, depth: 1, rotation: 0, solid: true },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Palace guard bed', examine: 'Cool linen desert quarters.', plane: 0, x: 523, z: 882, width: 2, depth: 1, rotation: 0, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Scimitar rack', examine: 'Razor-sharp Al Kharid warrior scimitars.', plane: 0, x: 523, z: 873, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Palace guard spears', examine: 'Polished bronze-tipped pikes.', plane: 0, x: 523, z: 880, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Palace Guard Armour', examine: 'Burnished bronze-and-silk guard plate.', plane: 0, x: 527, z: 874, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Palace Guard Armour', examine: 'Polished scimitar guard mail.', plane: 0, x: 527, z: 882, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Guard Wing Candelabra', examine: 'Warm golden brass stand.', plane: 0, x: 525, z: 872, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Guard mess table', examine: 'Dates, flatbread and mint tea.', plane: 0, x: 524, z: 890, width: 2, depth: 1, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Guard bench', examine: 'Carved cedar bench.', plane: 0, x: 524, z: 892, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Water cask', examine: 'Cool oasis spring water.', plane: 0, x: 523, z: 895, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Palace spice crate', examine: 'Saffron, cinnamon and dates.', plane: 0, x: 526, z: 895, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Guard hall carpet', examine: 'Patterned desert wool.', plane: 0, x: 525, z: 884, solid: false },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Vizier chamber bed', examine: 'Draped in finely woven Kharidian silk.', plane: 0, x: 544, z: 875, width: 2, depth: 1, rotation: 2, solid: true },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Vizier chamber bed', examine: 'Draped in finely woven Kharidian silk.', plane: 0, x: 544, z: 880, width: 2, depth: 1, rotation: 2, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Kharidian Treaties', examine: 'Scrolls of desert diplomacy.', plane: 0, x: 545, z: 873, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Royal Tax Ledgers', examine: 'Al Kharid Silk & Toll Gate accounts.', plane: 0, x: 545, z: 882, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: "Osman's Desk", examine: 'Encoded spy reports from Draynor Jail.', plane: 0, x: 544, z: 878, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Vizier Candelabra', examine: 'Brass lamp stand.', plane: 0, x: 541, z: 873, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Tea service table', examine: 'Brass teapot and mint leaves.', plane: 0, x: 542, z: 888, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Royal treasury crate', examine: 'Sealed with the Emir\'s signet.', plane: 0, x: 542, z: 895, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Silk desert rug', examine: 'Intricately woven Kharidian carpet.', plane: 0, x: 543, z: 883, solid: false },
      {
        modelId: 'spiral_stairs',
        category: 'stairs',
        name: 'Staircase',
        examine: 'Climbs up to the upper palace gallery.',
        plane: 0,
        x: 544,
        z: 892,
        solid: true,
        actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 544, fromZ: 892, upDest: { plane: 1, x: 543, z: 892 } },
      },
      {
        modelId: 'spiral_stairs',
        category: 'stairs',
        name: 'Staircase',
        examine: 'Descends to the Palace Ground Floor.',
        plane: 1,
        x: 544,
        z: 892,
        solid: true,
        actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 544, fromZ: 892, downDest: { plane: 0, x: 543, z: 892 } },
      },
      // P1 Royal Apartments, NW Pillared Dining Alcove & South Council Library (`f02` — ZERO exterior domes on P1 carpet!)
      { modelId: 'bed_wood', category: 'scenery', name: "Prince Ali's Bed", examine: 'Draped in cool white silk.', plane: 1, x: 523, z: 875, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Royal Guest Bed', examine: 'Plush desert canopy bed.', plane: 1, x: 523, z: 890, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Royal wardrobe', examine: 'Silken robes and gold-trimmed tunics.', plane: 1, x: 523, z: 883, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Royal Pillared Dining Table', examine: 'Framed by stucco pillars overlooking the desert courtyard.', plane: 1, x: 524, z: 887, width: 2, depth: 1, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Dining alcove pillar', examine: 'Carved plaster column.', plane: 1, x: 523, z: 885, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Dining alcove pillar', examine: 'Carved plaster column.', plane: 1, x: 526, z: 885, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Dining alcove pillar', examine: 'Carved plaster column.', plane: 1, x: 523, z: 889, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Dining alcove pillar', examine: 'Carved plaster column.', plane: 1, x: 526, z: 889, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Royal Chamber Candelabra', examine: 'Warm evening candle glow.', plane: 1, x: 526, z: 874, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Council Chamber Candelabra', examine: 'Gilded brass candelabrum.', plane: 1, x: 530, z: 890, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Council Chamber Candelabra', examine: 'Gilded brass candelabrum.', plane: 1, x: 538, z: 890, solid: true },
      { modelId: 'table', category: 'scenery', name: 'West Council Table', examine: 'Kharidian trade treaties.', plane: 1, x: 530, z: 893, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Emir Council Table', examine: 'Maps of the Kharidian Desert.', plane: 1, x: 534, z: 893, solid: true },
      { modelId: 'table', category: 'scenery', name: 'East Council Table', examine: 'Royal border dispatches.', plane: 1, x: 538, z: 893, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Palace South Library', examine: 'Scrolls of the Emirate.', plane: 1, x: 530, z: 896, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Palace South Library', examine: 'Chronicles of Al Kharid.', plane: 1, x: 532, z: 896, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Palace South Library', examine: 'Desert cartography.', plane: 1, x: 536, z: 896, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Palace South Library', examine: 'Kharidian law codices.', plane: 1, x: 538, z: 896, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Palace archive', examine: 'Ancient Kharidian chronicles.', plane: 1, x: 545, z: 875, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Astronomer shelves', examine: 'Star charts of the Kharidian skies.', plane: 1, x: 545, z: 881, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Reading table', examine: 'Brass astrolabe and inkwell.', plane: 1, x: 542, z: 878, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Silk bolt chest', examine: 'Fine royal fabrics.', plane: 1, x: 542, z: 886, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Royal Persian rug', examine: 'Rich crimson and gold weave.', plane: 1, x: 534, z: 890, solid: false },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Apartment rug', examine: 'Soft woven carpet.', plane: 1, x: 525, z: 882, solid: false },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Library rug', examine: 'Turquoise silk runner.', plane: 1, x: 543, z: 880, solid: false },
    ],
  });

  // Sculpted North Courtyard Whitewashed Stucco Wall (`z = 868`) + Wide 5-Tile Opening (`532..536`) framed by Widened `alkharid_archway`!
  for (let x = 522; x <= 546; x++) {
    if (x >= 532 && x <= 536) continue;
    wb.addWall(0, x, 868, 'N', 'wall_alkharid_whitewash', 0);
  }
  wb.addProp({ modelId: 'alkharid_archway', category: 'scenery', name: 'Palace Courtyard Arch', examine: 'Grand Moorish sculpted archway opening into the sunlit courtyard.', x: 534, z: 868, rotation: 0, solid: false });
  wb.addProp({ modelId: 'banner_alkharid', category: 'scenery', name: 'Palace Entry Banner', examine: 'Flutters in the desert breeze.', x: 530, z: 868, solid: true });
  wb.addProp({ modelId: 'banner_alkharid', category: 'scenery', name: 'Palace Entry Banner', examine: 'Flutters in the desert breeze.', x: 538, z: 868, solid: true });

  // Open Central Sand Courtyard: 3-Tier Fountain (`castle_fountain`) ringed by 4 `jackal_statue`s!
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Palace Courtyard Fountain', examine: 'A cool 3-tier marble fountain ringed by four desert jackal statues.', x: 533, z: 876, width: 3, depth: 3, solid: true, actions: ['Fill-bucket', 'Examine'] });
  for (const [jx, jz, rot] of [
    [531, 874, 0], [537, 874, 0], [531, 880, 2], [537, 880, 2],
  ] as [number, number, 0 | 1 | 2 | 3][]) {
    wb.addProp({ modelId: 'jackal_statue', category: 'scenery', name: 'Jackal Statue', examine: 'Carved stone jackal guarding the Al Kharid Palace courtyard.', x: jx, z: jz, rotation: rot, solid: true, blocksProjectiles: true });
  }
}

/** 4. 18+ Tight Cozy 5x5..7x7 Notched/L-Shaped Sandstone Bazaar Buildings & Striped Tents (`x: 502..566, z: 818..906`) */
function buildAlKharidBazaarTown(wb: WorldBuilder): void {
  // Authentic crisp 2-tile sandy bazaar alleys!
  paintNarrowLane(wb, [[500, 825], [516, 831], [534, 831], [548, 831], [568, 816]], TileOverlay.DIRT_PATH);
  paintNarrowLane(wb, [[520, 832], [520, 864], [534, 866]], TileOverlay.SANDSTONE_TILE);
  paintNarrowLane(wb, [[513, 864], [513, 886], [519, 904], [541, 915]], TileOverlay.DIRT_PATH);
  paintNarrowLane(wb, [[547, 832], [547, 874], [547, 904]], TileOverlay.DIRT_PATH);

  // 1. Al Kharid Bank (`503..510, 865..880`, notched L-shaped riverside bank!)
  wb.buildCompositeStructure({
    name: 'Al Kharid Bank',
    wallKind: 'wall_alkharid_whitewash',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'flat_sandstone',
    roofColor: '#EFECE4',
    wallColor: '#F3F0E8',
    floors: [
      {
        plane: 0,
        shapes: [
          { minX: 503, maxX: 510, minZ: 866, maxZ: 879 },
          { minX: 505, maxX: 510, minZ: 864, maxZ: 866 },
        ],
        floorOverlay: TileOverlay.SANDSTONE_TILE,
      },
    ],
    doors: [
      { plane: 0, x: 510, z: 872, edge: 'E', kind: 'wall_archway' },
      { plane: 0, x: 510, z: 873, edge: 'E', kind: 'wall_archway' },
      { plane: 0, x: 507, z: 864, edge: 'N', kind: 'wall_archway' },
    ],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Al Kharid.', x: 505, z: 869, rotation: 1, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Al Kharid.', x: 505, z: 871, rotation: 1, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Al Kharid.', x: 505, z: 873, rotation: 1, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Bank of Al Kharid.', x: 505, z: 875, rotation: 1, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'potted_plant', category: 'scenery', name: 'Bank palm', examine: 'Potted oasis palm.', x: 509, z: 866, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Bank palm', examine: 'Potted oasis palm.', x: 509, z: 878, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Brass Bank Candelabra', examine: 'Illuminates the teller counter.', x: 509, z: 869, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Brass Bank Candelabra', examine: 'Illuminates the teller counter.', x: 509, z: 875, solid: true },
      { modelId: 'stronghold_chest', category: 'scenery', name: 'Vault Bullion Chest', examine: 'Locked Kharidian gold reserves.', x: 504, z: 866, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Coin ledger crate', examine: 'Sealed bullion ledgers.', x: 504, z: 878, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Bank carpet', examine: 'Woven sandstone-and-gold runner.', x: 508, z: 872, solid: false },
    ],
  });

  // 2. Al Kharid Furnace (`511..517, 835..841` — compact 7x7 smithy!)
  buildDesertHouse(wb, {
    name: 'Al Kharid Furnace',
    shapes: [{ minX: 511, maxX: 517, minZ: 835, maxZ: 841 }],
    door: { x: 517, z: 838, edge: 'E', kind: 'wall_archway' },
    props: [
      { modelId: 'furnace', category: 'furnace', name: 'Furnace', examine: 'Roaring desert smelting furnace.', x: 512, z: 837, width: 2, depth: 2, solid: true, blocksProjectiles: true, actions: ['Smelt', 'Examine'] },
      { modelId: 'forge_bellows', category: 'scenery', name: 'Forge bellows', examine: 'Keeps the desert furnace white-hot.', x: 512, z: 836, solid: true },
      { modelId: 'anvil', category: 'anvil', name: 'Anvil', examine: 'Heavy iron desert anvil.', x: 515, z: 836, solid: true, actions: ['Smith', 'Examine'] },
      { modelId: 'crate', category: 'scenery', name: 'Coal bin', examine: 'Piled high with smelting coal.', x: 512, z: 840, solid: true },
    ],
  });

  // 3. Ellis's Tannery (`511..517, 845..851` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: "Ellis's Tannery",
    shapes: [{ minX: 511, maxX: 517, minZ: 845, maxZ: 851 }],
    door: { x: 517, z: 848, edge: 'E' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'Tanning workbench', examine: 'Cowhides stretched for leather tanning.', x: 512, z: 847, width: 2, depth: 1, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Tanning vat', examine: 'Steeps raw hides in oak-bark liquor.', x: 512, z: 850, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Cowhide crate', examine: 'Fresh hides from Lumbridge pastures.', x: 515, z: 846, solid: true },
    ],
  });

  // 4. Al Kharid Range / Cooking House (`503..509, 853..859` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: 'Al Kharid Cooking House',
    shapes: [{ minX: 503, maxX: 509, minZ: 853, maxZ: 859 }],
    door: { x: 509, z: 856, edge: 'E' },
    props: [
      { modelId: 'cooking_range', category: 'range', name: 'Cooking range', examine: 'Warm brick desert cooking stove.', x: 504, z: 855, solid: true, actions: ['Cook', 'Examine'] },
      { modelId: 'table', category: 'scenery', name: 'Kitchen table', examine: 'Spices and flat loaves.', x: 506, z: 858, solid: true },
      { modelId: 'flour_sacks', category: 'scenery', name: 'Flour sacks', examine: 'Fine milled flour.', x: 504, z: 858, solid: true },
    ],
  });

  // 5. Zeke's Superior Scimitars (`523..530, 822..828` — notched L-shaped 8x7!)
  buildDesertHouse(wb, {
    name: "Zeke's Superior Scimitars",
    shapes: [{ minX: 523, maxX: 530, minZ: 823, maxZ: 828 }, { minX: 523, maxX: 527, minZ: 821, maxZ: 823 }],
    door: { x: 526, z: 828, edge: 'S' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: "Zeke's Counter", examine: 'Finest curved blades in Gielinor!', x: 525, z: 825, width: 2, depth: 1, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Scimitar display', examine: 'Bronze, Iron, Steel and Mithril scimitars.', x: 524, z: 822, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Scimitar display', examine: 'Curved desert blades.', x: 529, z: 824, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Shop Candelabra', examine: 'Glints off polished steel blades.', x: 529, z: 827, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Blade oil crate', examine: 'Whetstones and scabbard leather.', x: 524, z: 827, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Shop runner', examine: 'Scarlet desert rug.', x: 527, z: 827, solid: false },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_sword', category: 'scenery', name: "Zeke's Scimitars sign", examine: "Marks Zeke's Superior Scimitars.", x: 528, z: 829, solid: false });

  // 6. Karim's Kebab Shop (`523..529, 850..855` — cozy 7x6!)
  buildDesertHouse(wb, {
    name: "Karim's Kebab Shop",
    shapes: [{ minX: 523, maxX: 529, minZ: 850, maxZ: 855 }],
    door: { x: 526, z: 850, edge: 'N' },
    props: [
      { modelId: 'cooking_range', category: 'range', name: 'Kebab grill', examine: 'Sizzling spiced desert kebabs — only 1 gp!', x: 524, z: 854, solid: true, actions: ['Cook', 'Examine'] },
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'Kebab counter', examine: 'Fresh warm kebabs.', x: 525, z: 852, width: 2, depth: 1, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Spice barrel', examine: 'Secret kebab seasoning.', x: 528, z: 854, solid: true },
    ],
  });

  // 7. Al Kharid General Store (`549..555, 839..845` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: 'Al Kharid General Store',
    shapes: [{ minX: 549, maxX: 555, minZ: 839, maxZ: 845 }],
    door: { x: 549, z: 842, edge: 'W' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'General Store counter', examine: 'Desert supplies and everyday goods.', x: 552, z: 841, width: 2, depth: 1, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Store shelves', examine: 'Pots, buckets, waterskins and tinderboxes.', x: 554, z: 840, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Goods crate', examine: 'Packed caravan merchandise.', x: 554, z: 844, solid: true },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_general', category: 'scenery', name: 'General Store sign', examine: 'Al Kharid General Store.', x: 548, z: 840, solid: false });

  // 8. Louie's Armoured Legs Bazaar (`550..556, 851..857` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: "Louie's Armoured Legs Bazaar",
    shapes: [{ minX: 550, maxX: 556, minZ: 851, maxZ: 857 }],
    door: { x: 550, z: 854, edge: 'W' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: "Louie's Counter", examine: 'Bronze through Adamant platelegs!', x: 553, z: 853, width: 2, depth: 1, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Platelegs display', examine: 'Polished metal leg armour.', x: 555, z: 852, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Armour shelves', examine: 'Greaves and leather straps.', x: 555, z: 856, solid: true },
    ],
  });

  // 9. Ranael's Super Skirt Store (`551..557, 864..870` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: "Ranael's Super Skirt Store",
    shapes: [{ minX: 551, maxX: 557, minZ: 864, maxZ: 870 }],
    door: { x: 551, z: 867, edge: 'W' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: "Ranael's Counter", examine: 'Bronze through Adamant plateskirts!', x: 554, z: 866, width: 2, depth: 1, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Plateskirt display', examine: 'Finely forged metal plateskirts.', x: 556, z: 865, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Shop rug', examine: 'Turquoise desert carpet.', x: 553, z: 868, solid: false },
    ],
  });

  // 10. Dommik's Crafting Store (`552..559, 877..884` — notched L-shaped 8x8!)
  buildDesertHouse(wb, {
    name: "Dommik's Crafting Store",
    shapes: [{ minX: 552, maxX: 558, minZ: 877, maxZ: 883 }, { minX: 555, maxX: 559, minZ: 881, maxZ: 884 }],
    door: { x: 552, z: 880, edge: 'W' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: "Dommik's Counter", examine: 'Chisels, ring moulds, needles and thread.', x: 555, z: 879, width: 2, depth: 1, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Crafting shelves', examine: 'Neat rows of jewellery moulds.', x: 557, z: 878, solid: true },
      { modelId: 'spinning_wheel', category: 'spinning_wheel', name: 'Spinning wheel', examine: 'Spin wool into ball of wool.', x: 558, z: 883, solid: true, actions: ['Spin', 'Examine'] },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Craftsman lantern', examine: 'Bright light for delicate gem cutting.', x: 553, z: 878, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Clay & thread crate', examine: 'Fresh balls of wool and moulds.', x: 553, z: 882, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Workshop rug', examine: 'Woven geometric carpet.', x: 555, z: 881, solid: false },
    ],
  });

  // 11. Toll Gate Guard Post (`503..508, 820..824` — crisp 6x5!)
  buildDesertHouse(wb, {
    name: 'Al Kharid Gatehouse Guard Post',
    shapes: [{ minX: 503, maxX: 508, minZ: 820, maxZ: 824 }],
    door: { x: 506, z: 824, edge: 'S' },
    props: [
      { modelId: 'weapon_rack', category: 'scenery', name: 'Guard weapon rack', examine: 'Border guard spears.', x: 504, z: 821, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Toll ledger table', examine: 'Counts every 10-coin crossing.', x: 507, z: 822, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Toll coin chest', examine: 'Stacks of 10-gp tolls.', x: 507, z: 821, solid: true },
    ],
  });

  // 12. North Bazaar House (`513..518, 822..827` — crisp 6x6!)
  buildDesertHouse(wb, {
    name: 'North Bazaar House',
    shapes: [{ minX: 513, maxX: 518, minZ: 822, maxZ: 827 }],
    door: { x: 515, z: 827, edge: 'S' },
    props: [
      { modelId: 'bed_medieval', category: 'scenery', name: 'Desert cot', examine: 'Cool linen bedding.', x: 514, z: 823, width: 2, depth: 1, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Dining table', examine: 'Clay bowls and dates.', x: 517, z: 825, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Brass floor lamp', examine: 'Warm cottage light.', x: 517, z: 823, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Woven rug', examine: 'Warm desert hues.', x: 515, z: 825, solid: false },
    ],
  });

  // 13. Gem Trader's Shop (`535..541, 822..828` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: "Gem Trader's Shop",
    shapes: [{ minX: 535, maxX: 541, minZ: 822, maxZ: 828 }],
    door: { x: 538, z: 828, edge: 'S' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'Gem display counter', examine: 'Uncut sapphires, emeralds, rubies and diamonds.', x: 537, z: 824, width: 2, depth: 1, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Jeweller scale desk', examine: 'Fine brass balance scales.', x: 540, z: 826, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Jeweller lamp', examine: 'Illuminates sparkling facets.', x: 536, z: 823, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Gemstone cases', examine: 'Locked velvet display cases.', x: 540, z: 823, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Velvet rug', examine: 'Deep sapphire weave.', x: 538, z: 826, solid: false },
    ],
  });

  // 14. Silk Merchant House (`523..529, 836..842` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: 'Silk Merchant House',
    shapes: [{ minX: 523, maxX: 529, minZ: 836, maxZ: 842 }],
    door: { x: 529, z: 839, edge: 'E' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'Silk bolt counter', examine: 'Bolts of dyed Al Kharid silk.', x: 525, z: 838, width: 2, depth: 1, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Silk carpet', examine: 'Bright scarlet and gold weave.', x: 526, z: 840, solid: false },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Dyed silk bolts', examine: 'Crimson, saffron and indigo silk.', x: 524, z: 837, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Silk shipping crate', examine: 'Bound for Ardougne.', x: 524, z: 841, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Silk shop lamp', examine: 'Warm brass lamp stand.', x: 528, z: 837, solid: true },
    ],
  });

  // 15. Ali Morrisane's House (`537..543, 851..857` — cozy 7x7!)
  buildDesertHouse(wb, {
    name: "Ali Morrisane's House",
    shapes: [{ minX: 537, maxX: 543, minZ: 851, maxZ: 857 }],
    door: { x: 540, z: 851, edge: 'N' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: "Ali's Stall Counter", examine: 'Exotic Kharidian curios and runes.', x: 539, z: 854, width: 2, depth: 1, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Flying carpet prototype', examine: 'Ali swears it almost hovered once.', x: 540, z: 852, solid: false },
      { modelId: 'bookcase', category: 'scenery', name: 'Merchant ledgers', examine: 'Accounts from across the Kharidian Desert.', x: 538, z: 856, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Exotic rune casket', examine: 'Sealed desert imports.', x: 542, z: 856, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Brass floor lamp', examine: 'Shines on Ali\'s curios.', x: 542, z: 853, solid: true },
    ],
  });

  // 16. East Bazaar Cottage (`558..563, 839..844` — crisp 6x6!)
  buildDesertHouse(wb, {
    name: 'East Bazaar Cottage',
    shapes: [{ minX: 558, maxX: 563, minZ: 839, maxZ: 844 }],
    door: { x: 560, z: 844, edge: 'S' },
    props: [
      { modelId: 'bed_medieval', category: 'scenery', name: 'Cottage bed', examine: 'Simple desert mattress.', x: 559, z: 840, width: 2, depth: 1, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Side table', examine: 'Pitcher of cool water.', x: 562, z: 842, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Linen chest', examine: 'Folded desert robes.', x: 559, z: 843, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Cottage mat', examine: 'Woven reed floor mat.', x: 560, z: 842, solid: false },
    ],
  });

  // 17. South Bazaar Glider Cottage (`553..559, 895..901` — crisp 7x7!)
  buildDesertHouse(wb, {
    name: 'South Bazaar Cottage',
    shapes: [{ minX: 553, maxX: 559, minZ: 895, maxZ: 901 }],
    door: { x: 553, z: 898, edge: 'W' },
    props: [
      { modelId: 'bed_medieval', category: 'scenery', name: 'Desert bed', examine: 'Cozy whitewashed alcove.', x: 556, z: 896, width: 2, depth: 1, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Work table', examine: 'Canvas and bamboo repairs.', x: 556, z: 899, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Brass lantern stand', examine: 'Lights the repair table.', x: 558, z: 899, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Glider canvas crate', examine: 'Extra linen and twine.', x: 554, z: 900, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Cottage carpet', examine: 'Sand-coloured weave.', x: 555, z: 898, solid: false },
    ],
  });

  // 18. South-West Estuary House (`504..510, 886..892` — crisp 7x7!)
  buildDesertHouse(wb, {
    name: 'Estuary House',
    shapes: [{ minX: 504, maxX: 510, minZ: 886, maxZ: 892 }],
    door: { x: 510, z: 889, edge: 'E' },
    props: [
      { modelId: 'bed_medieval', category: 'scenery', name: 'Fisherman cot', examine: 'Smells faintly of sea salt.', x: 505, z: 887, width: 2, depth: 1, solid: true },
      { modelId: 'fishing_crates', category: 'scenery', name: 'Fishing nets & crates', examine: 'Small nets for shrimp and anchovies.', x: 506, z: 890, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Salted anchovy cask', examine: 'Fresh estuary catch.', x: 505, z: 891, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Cottage lamp', examine: 'Warm harbour light.', x: 509, z: 887, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Braided mat', examine: 'Woven river-reed mat.', x: 508, z: 889, solid: false },
    ],
  });

  // 19. Central Bazaar Striped Tents (`bazaar_tent_striped` x 4) & Market Stalls!
  for (const [tx, tz, name] of [
    [532, 835, 'Silk Bazaar Canopy'], [539, 835, 'Spice Bazaar Canopy'],
    [532, 843, 'Carpet Bazaar Canopy'], [539, 843, 'Tea Bazaar Canopy'],
  ] as [number, number, string][]) {
    wb.addProp({ modelId: 'bazaar_tent_striped', category: 'scenery', name, examine: 'Sun-shaded striped Al Kharid bazaar pavilion.', x: tx, z: tz, width: 3, depth: 3, solid: true });
  }
  wb.addProp({ modelId: 'market_stall_silk', category: 'market_stall', name: 'Silk stall', examine: 'Fine colourful Al Kharid silk.', x: 525, z: 861, width: 2, depth: 2, solid: true, actions: ['Steal-from', 'Examine'], resourceType: 'silk' });
  wb.addProp({ modelId: 'market_stall_bakery', category: 'market_stall', name: 'Spice stall', examine: 'Aromatic desert spices and dates.', x: 540, z: 861, width: 2, depth: 2, solid: true, actions: ['Steal-from', 'Examine'], resourceType: 'bakery' });
  wb.addProp({ modelId: 'market_stall_tea', category: 'market_stall', name: 'Mint tea stall', examine: 'Steaming sweet Kharidian mint tea.', x: 515, z: 857, width: 2, depth: 2, solid: true, actions: ['Steal-from', 'Examine'], resourceType: 'tea' });
  wb.addProp({ modelId: 'well', category: 'well', name: 'Al Kharid Well', examine: 'Draw cool water from beneath the sands.', x: 516, z: 874, solid: true, actions: ['Fill-bucket', 'Examine'] });
  for (const [lx, lz] of [[519, 832], [530, 864], [546, 848], [514, 864]]) {
    wb.addProp({ modelId: 'lamp_post', category: 'scenery', name: 'Desert lantern', examine: 'Brass street lantern.', x: lx, z: lz, solid: true });
  }
}

/** 5. Shantay Pass (`x: 522..562, z: 912..940`) — Volcanic palisade, thatched shade pavilion, Ankh jail, ZERO fake oasis! */
function buildShantayPass(wb: WorldBuilder): void {
  wb.fillRect(0, 522, 912, 562, 940, TileUnderlay.SAND_DESERT, TileOverlay.NONE, true);
  paintNarrowLane(wb, [[541, 906], [541, 938]], TileOverlay.DIRT_PATH);

  for (let x = 524; x <= 560; x++) {
    if (x >= 540 && x <= 544) {
      if (x === 542) {
        wb.addWall(0, x, 934, 'S', 'gate_iron', 0, {
          interactive: true,
          name: 'Shantay Pass',
          examine: 'Gateway into the scorching Kharidian Desert — bring waterskins and a Shantay pass!',
        });
      }
      continue;
    }
    const cS = wb.collision[934 * WORLD_SIZE + x];
    const cNext = wb.collision[935 * WORLD_SIZE + x];
    if ((cS & CollisionFlag.WATER) || (cNext & CollisionFlag.WATER)) continue;
    wb.addWall(0, x, 934, 'S', 'wall_sandstone', 0);
  }
  for (const [bx, bz] of [[524, 932], [530, 933], [536, 933], [548, 933], [554, 933], [560, 932]]) {
    wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Volcanic barrier crag', examine: 'Jagged obsidian rocks sealing the southern pass.', x: bx, z: bz, solid: true });
  }

  // Sculpt dramatic twin +5.8m rounded sandstone gorge bluffs strictly on dry desert shoulders pinching Shantay Pass (`w10_03`!) + rolling southern dunes!
  wb.sculptHill(525, 932, 12, 10, 5.8, { mode: 'max', flatTopRatio: 0.3, falloff: 'steep' });
  wb.sculptHill(557, 932, 12, 10, 5.8, { mode: 'max', flatTopRatio: 0.3, falloff: 'steep' });
  wb.sculptPlateau(536, 912, 546, 940, 2.4, { apron: 4, mode: 'set', falloff: 'steep' });
  wb.setBuildingTerrace(534, 916, 556, 927, 2.4, 3);
  wb.sculptHill(528, 954, 16, 10, 2.8, { mode: 'max' });
  wb.sculptHill(552, 960, 18, 10, 3.2, { mode: 'max' });
  wb.sculptHill(540, 974, 18, 10, 2.4, { mode: 'max' });

  // Central Open-Air Flat-Canopy Desert Shade Pavilion (`535..544, 920..926` — NO giant European yellow straw barn roof!)
  wb.buildCompositeStructure({
    name: 'Shantay Pass Shade Pavilion',
    wallKind: 'wall_palisade',
    buildingStyle: 'barbarian_timber',
    roofStyle: 'flat_sandstone',
    roofColor: '#B8945A',
    wallColor: '#8B6D42',
    floors: [
      { plane: 0, shapes: [{ minX: 535, maxX: 544, minZ: 920, maxZ: 926 }], floorOverlay: TileOverlay.DIRT_PATH, emitPerimeterWalls: false },
    ],
    props: [
      { modelId: 'pillar_stone', category: 'scenery', name: 'Pavilion timber post', examine: 'Supports the woven shade canopy.', x: 535, z: 920, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Pavilion timber post', examine: 'Supports the woven shade canopy.', x: 544, z: 920, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Pavilion timber post', examine: 'Supports the woven shade canopy.', x: 535, z: 926, solid: true },
      { modelId: 'pillar_stone', category: 'scenery', name: 'Pavilion timber post', examine: 'Supports the woven shade canopy.', x: 544, z: 926, solid: true },
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Shantay Bank Chest', examine: 'Bank your desert supplies before entering the deep desert.', x: 537, z: 923, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'crate', category: 'scenery', name: 'Waterskin crate', examine: 'Full of cool water skins.', x: 543, z: 922, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Supply cask', examine: 'Shantay Pass provisions.', x: 543, z: 925, solid: true },
    ],
  });

  // Compact Whitewashed Flat-Parapet Shantay Ankh Jail (`549..556, 917..924` — matches osrs.world s09!)
  wb.buildCompositeStructure({
    name: 'Shantay Pass Jail',
    wallKind: 'wall_alkharid_whitewash',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'flat_sandstone',
    roofColor: '#EFECE4',
    wallColor: '#F3F0E8',
    floors: [{ plane: 0, shapes: [{ minX: 549, maxX: 556, minZ: 917, maxZ: 924 }], floorOverlay: TileOverlay.SANDSTONE_TILE }],
    doors: [{ plane: 0, x: 549, z: 921, edge: 'W', kind: 'gate_iron', name: 'Shantay Jail Cell', examine: 'For outlaws who refuse to pay Shantay!' }],
    partitions: [
      { plane: 0, axis: 'V', fixed: 552, from: 918, to: 923, edge: 'E', wallKind: 'wall_iron_bars', gaps: [{ at: 921, kind: 'gate_iron' }] },
    ],
    props: [
      { modelId: 'prison_cell_bars', category: 'scenery', name: 'Ankh Jail Bars', examine: 'Heavy iron bars framed by ancient black Ankh emblems.', x: 553, z: 919, rotation: 1, solid: true },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Prison cot', examine: 'Uncomfortable desert jail bed.', x: 554, z: 922, width: 2, depth: 1, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Guard desk', examine: 'Shantay Pass arrest warrants.', x: 550, z: 918, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Jail lantern stand', examine: 'Lights the desert holding cell.', x: 550, z: 923, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Prison water cask', examine: 'Warm stale water.', x: 555, z: 918, solid: true },
    ],
  });

  wb.addProp({ modelId: 'desert_obelisk', category: 'scenery', name: 'Shantay Pass Obelisk', examine: 'Marks the border of the Kharidian Desert.', x: 529, z: 924, solid: true });
  wb.addProp({ modelId: 'rug_woven_oval', category: 'scenery', name: 'Magic Carpet Pad', examine: 'Carpet rides south to Pollnivneach.', x: 529, z: 918, solid: false });
  wb.addProp({ modelId: 'signpost', category: 'scenery', name: 'Desert Warning', examine: 'WARNING: The desert heat can be deadly! Bring waterskins!', x: 538, z: 932, solid: true });
}

/** 6. 6-Pit (3×2) Roman-Arched Sandstone Duel Arena (`x: 570..640, z: 775..844`) — Wave 10 Terraced +1.4m Basin, Sunken +0.65m Pits & 2-Story Hospital (`w10_04`, `f03`–`f04`)! */
function buildDuelArena(wb: WorldBuilder): void {
  // West spectator sand bluff (+3.8m) & East/North sandstone cliffs (+4.8m) overlooking the +1.4m Duel Arena basin!
  wb.sculptRidge([[562, 766], [562, 805], [564, 845]], 8, 3.8, { mode: 'max', flatCrestRatio: 0.25 });
  wb.sculptRidge([[646, 762], [652, 800], [648, 842]], 10, 4.8, { mode: 'max', flatCrestRatio: 0.3, falloff: 'steep' });
  wb.sculptPlateau(570, 760, 642, 844, 1.4, { apron: 5, mode: 'set' });
  wb.setBuildingTerrace(570, 800, 597, 819, 1.4, 3);
  wb.setBuildingTerrace(618, 761, 628, 771, 1.4, 3);

  wb.fillRect(0, 570, 775, 640, 844, TileUnderlay.SAND_DESERT, TileOverlay.SANDSTONE_TILE, true);

  const pits: readonly { x1: number; z1: number; x2: number; z2: number; obstacle: boolean; gateEdge: 'N' | 'S' | 'W' }[] = [
    { x1: 574, z1: 777, x2: 601, z2: 795, obstacle: true, gateEdge: 'S' },
    { x1: 607, z1: 777, x2: 636, z2: 795, obstacle: false, gateEdge: 'S' },
    { x1: 601, z1: 801, x2: 617, z2: 818, obstacle: false, gateEdge: 'W' },
    { x1: 621, z1: 801, x2: 636, z2: 818, obstacle: false, gateEdge: 'N' },
    { x1: 574, z1: 824, x2: 601, z2: 842, obstacle: false, gateEdge: 'N' },
    { x1: 607, z1: 824, x2: 636, z2: 842, obstacle: true, gateEdge: 'N' },
  ];

  for (const p of pits) {
    wb.fillRect(0, p.x1 + 1, p.z1 + 1, p.x2 - 1, p.z2 - 1, TileUnderlay.SAND_DESERT, TileOverlay.NONE, true);
    recessDuelPit(wb, p.x1 + 1, p.z1 + 1, p.x2 - 1, p.z2 - 1);
    // Reserve all 6 dueling pits so auto-populated desert boulders never spawn on the sand combat floors!
    for (let pz = p.z1; pz <= p.z2; pz++) {
      for (let px = p.x1; px <= p.x2; px++) {
        wb.reservedTiles[pz * WORLD_SIZE + px] = 1;
      }
    }
    const gx = Math.floor((p.x1 + p.x2) / 2);
    const gz = Math.floor((p.z1 + p.z2) / 2);
    wb.addFencePen(p.x1, p.z1, p.x2, p.z2, {
      kind: 'wall_sandstone',
      gate:
        p.gateEdge === 'N'
          ? { x: gx, z: p.z1, edge: 'N', kind: 'gate_iron' }
          : p.gateEdge === 'S'
            ? { x: gx, z: p.z2, edge: 'S', kind: 'gate_iron' }
            : { x: p.x1, z: gz, edge: 'W', kind: 'gate_iron' },
    });
    if (p.obstacle) {
      for (let ox = p.x1 + 6; ox <= p.x1 + 11; ox++) wb.addWall(0, ox, p.z1 + 6, 'S', 'wall_sandstone', 0);
      for (let ox = p.x2 - 11; ox <= p.x2 - 6; ox++) wb.addWall(0, ox, p.z2 - 6, 'N', 'wall_sandstone', 0);
      wb.addProp({ modelId: 'pillar_stone', category: 'scenery', name: 'Ruined arena column', examine: 'Sandstone cover obstacle.', x: gx, z: gz, solid: true, blocksProjectiles: true });
    }
  }

  for (const [bx, bz, rot] of [
    [584, 797, 0], [596, 797, 0], [616, 797, 0], [628, 797, 0],
    [584, 821, 2], [596, 821, 2], [616, 821, 2], [628, 821, 2],
  ] as [number, number, 0 | 1 | 2 | 3][]) {
    wb.addProp({ modelId: 'duel_arena_bleachers', category: 'scenery', name: 'Duel Arena Bleachers', examine: 'Roman-arched sandstone spectator gallery overlooking the duelling pits.', x: bx, z: bz, rotation: rot, width: 3, depth: 2, solid: true });
  }
  for (const [sx, sz] of [[574, 798], [604, 798], [636, 798], [574, 821], [604, 821], [636, 821]]) {
    wb.addProp({ modelId: 'jackal_statue', category: 'scenery', name: 'Arena alcove statue', examine: 'Carved warrior guardian.', x: sx, z: sz, solid: true });
    wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Duel Arena Brazier', examine: 'Flaming iron brazier marking the champion\'s pits!', x: sx + 1, z: sz, solid: true });
  }

  // Mid-West 2-Story Duel Arena Terracotta Sandstone Hospital & Bank Lobby (`570..597, 800..819` — matches `f03`/`f04`!)
  wb.buildCompositeStructure({
    name: 'Duel Arena Hospital & Lobby',
    wallKind: 'wall_sandstone',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'flat_sandstone',
    roofColor: '#C8A56E',
    wallColor: '#D6B682',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 570, maxX: 597, minZ: 800, maxZ: 819 }],
        floorOverlay: TileOverlay.SANDSTONE_TILE,
        floorPatches: [
          { minX: 570, maxX: 584, minZ: 808, maxZ: 812, overlay: TileOverlay.RED_CARPET },
          { minX: 588, maxX: 596, minZ: 801, maxZ: 804, overlay: TileOverlay.CHECKER_MARBLE },
        ],
      },
      {
        plane: 1,
        shapes: [{ minX: 570, maxX: 597, minZ: 800, maxZ: 819 }],
        cutouts: [{ minX: 580, maxX: 584, minZ: 807, maxZ: 813 }],
        floorOverlay: TileOverlay.SANDSTONE_TILE,
        floorPatches: [
          { minX: 572, maxX: 578, minZ: 804, maxZ: 815, overlay: TileOverlay.RED_CARPET },
          { minX: 586, maxX: 595, minZ: 804, maxZ: 815, overlay: TileOverlay.RED_CARPET },
        ],
      },
    ],
    roofParts: [
      { minX: 570, maxX: 597, minZ: 800, maxZ: 819, plane: 1, roofStyle: 'flat_sandstone', roofColor: '#C8A56E' },
    ],
    doors: [
      // Wide 5-tile west entry gap (`z = 808..812`) cleanly framed by the widened `alkharid_archway` (wall_archway segments stripped below to prevent double-stacking!)
      { plane: 0, x: 570, z: 808, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 570, z: 809, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 570, z: 810, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 570, z: 811, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 570, z: 812, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 597, z: 810, edge: 'E', kind: 'wall_archway' },
      { plane: 0, x: 584, z: 800, edge: 'N', kind: 'wall_archway' },
      { plane: 0, x: 584, z: 819, edge: 'S', kind: 'wall_archway' },
    ],
    partitions: [
      { plane: 0, axis: 'V', fixed: 577, from: 801, to: 818, edge: 'E', gaps: [{ at: 810, kind: 'wall_archway' }, { at: 811, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 586, from: 801, to: 818, edge: 'W', gaps: [{ at: 810, kind: 'wall_archway' }, { at: 811, kind: 'wall_archway' }] },
    ],
    props: [
      // P0 West Surgeon Wing & Bank Lobby (`570..577`)
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Duel Arena Bank Chest', examine: 'Bank your combat gear right inside the Duel Arena.', plane: 0, x: 575, z: 804, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'alkharid_archway', category: 'scenery', name: 'Grand Arena Arch', examine: 'Welcomes duelists from Al Kharid.', plane: 0, x: 570, z: 810, rotation: 1, solid: false },
      { modelId: 'table', category: 'scenery', name: 'Surgeon Examination Table', examine: 'Stained with desert bandages and herbs.', plane: 0, x: 572, z: 806, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Surgeon Examination Table', examine: 'Splints, stitches and tonic vials.', plane: 0, x: 572, z: 813, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Surgeon Examination Table', examine: 'Fresh aloe salves and clean linen.', plane: 0, x: 572, z: 816, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Surgeon Medicine Shelves', examine: 'Jars of restore potions and poultices.', plane: 0, x: 572, z: 802, solid: true },
      { modelId: 'weapon_rack', category: 'scenery', name: 'Gladiator weapon rack', examine: 'Practice swords and spears.', plane: 0, x: 575, z: 817, solid: true },
      { modelId: 'armor_stand', category: 'scenery', name: 'Champion plate display', examine: 'Polished tournament armour.', plane: 0, x: 576, z: 802, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Duelist bench', examine: 'Wait here for your challenger.', plane: 0, x: 575, z: 807, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Duelist bench', examine: 'Carved sandstone seating.', plane: 0, x: 575, z: 814, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Arena Lobby Brazier', examine: 'Crackling brass fire bowl.', plane: 0, x: 572, z: 808, solid: true },
      // P0 Central Foyer (`578..585`): Iconic Central Circular Statue Fountain flanked by Twin Stone Staircases (`f03`!)
      { modelId: 'castle_fountain', category: 'fountain', name: 'Hospital Statue Fountain', examine: 'Cool desert oasis fountain centered between twin staircases.', plane: 0, x: 581, z: 803, width: 3, depth: 3, solid: true, actions: ['Fill-bucket', 'Examine'] },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'West Hospital Staircase', examine: 'Climbs to the upper hospital viewing gallery.',
        plane: 0, x: 579, z: 805, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 579, fromZ: 805, upDest: { plane: 1, x: 578, z: 805 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'East Hospital Staircase', examine: 'Climbs to the upper hospital viewing gallery.',
        plane: 0, x: 585, z: 805, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 585, fromZ: 805, upDest: { plane: 1, x: 586, z: 805 } },
      },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Foyer Candelabra', examine: 'Warm gilded lamp stand.', plane: 0, x: 579, z: 816, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Foyer Candelabra', examine: 'Warm gilded lamp stand.', plane: 0, x: 585, z: 816, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Arena supplies', examine: 'Extra arrows and water skins.', plane: 0, x: 580, z: 818, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Water barrel', examine: 'Cool water for tired duelists.', plane: 0, x: 584, z: 818, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Lobby mat', examine: 'Gold-bordered arena rug.', plane: 0, x: 582, z: 810, solid: false },
      // P0 East 8-Bed Infirmary Wing + North Checkered Healer Shrine (`587..596`, `f03`!)
      { modelId: 'church_altar', category: 'altar', name: 'Healer Sanctuary Altar', examine: 'Blessed healing shrine in the north infirmary alcove.', plane: 0, x: 591, z: 802, width: 2, depth: 1, solid: true, actions: ['Pray-at', 'Examine'] },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Shrine Candelabra', examine: 'Gentle amber ward glow.', plane: 0, x: 589, z: 802, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Shrine Candelabra', examine: 'Gentle amber ward glow.', plane: 0, x: 594, z: 802, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Clean white linen recovery bed.', plane: 0, x: 588, z: 806, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Clean white linen recovery bed.', plane: 0, x: 588, z: 809, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Fresh herbal salves nearby.', plane: 0, x: 588, z: 813, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'For resting after fierce duels.', plane: 0, x: 588, z: 816, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Clean white linen recovery bed.', plane: 0, x: 595, z: 806, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Clean white linen recovery bed.', plane: 0, x: 595, z: 809, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Fresh bandages and poultices.', plane: 0, x: 595, z: 813, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Infirmary cot', examine: 'Soft recovery cot.', plane: 0, x: 595, z: 816, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Privacy screen bench', examine: 'Separates hospital cots.', plane: 0, x: 588, z: 807, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Privacy screen bench', examine: 'Separates hospital cots.', plane: 0, x: 588, z: 815, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Privacy screen bench', examine: 'Separates hospital cots.', plane: 0, x: 595, z: 807, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Privacy screen bench', examine: 'Separates hospital cots.', plane: 0, x: 595, z: 815, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Apothecary cabinet', examine: 'Bandages and healing herbs.', plane: 0, x: 596, z: 808, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Medicine shelves', examine: 'Jars of aloe and bandages.', plane: 0, x: 596, z: 812, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Healer dressing table', examine: 'Bandages, splints and poultices.', plane: 0, x: 592, z: 807, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Apothecary tray', examine: 'Vials of restorative desert herbs.', plane: 0, x: 592, z: 813, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Clean Linen Cabinet', examine: 'Fresh bandages and robes.', plane: 0, x: 590, z: 818, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Apothecary Press', examine: 'Dried desert herbs.', plane: 0, x: 593, z: 818, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Infirmary runner', examine: 'Clean woven corridor mat.', plane: 0, x: 592, z: 810, solid: false },
      // P1 Open Upper Mosaic Viewing Terrace wrapping the central stairwell (`f04`!)
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'West Hospital Staircase', examine: 'Descends to the Duel Arena Hospital foyer.',
        plane: 1, x: 579, z: 805, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 579, fromZ: 805, downDest: { plane: 0, x: 578, z: 805 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'East Hospital Staircase', examine: 'Descends to the Duel Arena Hospital foyer.',
        plane: 1, x: 585, z: 805, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 585, fromZ: 805, downDest: { plane: 0, x: 586, z: 805 } },
      },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Giant Crimson Persian Rug', examine: 'Sumptuous Kharidian woven rug on the upper gallery.', plane: 1, x: 575, z: 810, solid: false },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Giant Crimson Persian Rug', examine: 'Sumptuous Kharidian woven rug on the upper gallery.', plane: 1, x: 591, z: 810, solid: false },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace Oasis Palm', examine: 'Frames the sunlit upper balcony.', plane: 1, x: 572, z: 802, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace Oasis Palm', examine: 'Frames the sunlit upper balcony.', plane: 1, x: 572, z: 817, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace Oasis Palm', examine: 'Frames the sunlit upper balcony.', plane: 1, x: 595, z: 802, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace Oasis Palm', examine: 'Frames the sunlit upper balcony.', plane: 1, x: 595, z: 817, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Gallery Brass Brazier', examine: 'Warm evening light over the arena pits.', plane: 1, x: 582, z: 802, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Gallery Brass Brazier', examine: 'Warm evening light over the arena pits.', plane: 1, x: 582, z: 817, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Upper Viewing Bench', examine: 'Overlooks the Duel Arena colosseum.', plane: 1, x: 575, z: 806, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Upper Viewing Bench', examine: 'Overlooks the Duel Arena colosseum.', plane: 1, x: 575, z: 814, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Upper Viewing Bench', examine: 'Overlooks the Duel Arena colosseum.', plane: 1, x: 590, z: 806, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Upper Viewing Bench', examine: 'Overlooks the Duel Arena colosseum.', plane: 1, x: 590, z: 814, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Tournament Champion Logs', examine: 'Records of legendary Al Kharid duelists.', plane: 1, x: 589, z: 801, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Healer Compendium', examine: 'Restorative desert herb lore.', plane: 1, x: 593, z: 801, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Gallery Candelabra', examine: 'Gilded brass lamp stand.', plane: 1, x: 577, z: 802, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Gallery Candelabra', examine: 'Gilded brass lamp stand.', plane: 1, x: 587, z: 817, solid: true },
    ],
  });
  // Strip redundant wall_archway segments on the Duel Arena West Gate (`570, 808..812:W`) so ONLY the single widened `alkharid_archway` renders!
  for (let i = wb.walls.length - 1; i >= 0; i--) {
    const w = wb.walls[i];
    if (w.plane === 0 && w.x === 570 && w.edge === 'W' && w.z >= 808 && w.z <= 812 && w.kind === 'wall_archway') {
      wb.walls.splice(i, 1);
    }
  }

  // Terracotta Sandstone Duel Arena North Bank Colosseum Gatehouse (`620..626, 762..768`) + Arena Banners & Braziers!
  wb.buildCompositeStructure({
    name: 'Duel Arena North Bank',
    wallKind: 'wall_sandstone',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'flat_sandstone',
    roofColor: '#C8A56E',
    wallColor: '#D6B682',
    floors: [{ plane: 0, shapes: [{ minX: 620, maxX: 626, minZ: 762, maxZ: 768 }], floorOverlay: TileOverlay.SANDSTONE_TILE }],
    doors: [{ plane: 0, x: 623, z: 768, edge: 'S', kind: 'wall_archway' }],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Duel Arena Northern Bank.', x: 622, z: 764, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Duel Arena Northern Bank.', x: 624, z: 764, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'stronghold_chest', category: 'scenery', name: 'Tournament Stake Chest', examine: 'Holds duelist wagers and gold bullion.', x: 621, z: 767, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Vault chest', examine: 'Secured coin storage.', x: 625, z: 767, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Arena Bank Candelabra', examine: 'Gilded desert lamp stand.', x: 621, z: 763, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Arena Bank Candelabra', examine: 'Gilded desert lamp stand.', x: 625, z: 763, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Crimson Arena Runner', examine: 'Gold-embroidered Duel Arena carpet.', x: 623, z: 766, solid: false },
    ],
  });
  // Colosseum North Approach & Spectator Timber Walkways BETWEEN pits (routed cleanly around Pit 3, NEVER cutting over combat sand!)
  wb.fillRect(0, 617, 769, 629, 774, TileUnderlay.SAND_DESERT, TileOverlay.SANDSTONE_TILE, true);
  wb.fillRect(0, 603, 775, 605, 799, TileUnderlay.SAND_DESERT, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 598, 799, 605, 799, TileUnderlay.SAND_DESERT, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 598, 799, 600, 820, TileUnderlay.SAND_DESERT, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 598, 820, 605, 820, TileUnderlay.SAND_DESERT, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 603, 820, 605, 842, TileUnderlay.SAND_DESERT, TileOverlay.TIMBER_PLANK, true);
  for (const [bx, bz] of [[588, 777], [622, 777], [588, 842], [622, 842]]) {
    wb.addProp({ modelId: 'banner_alkharid', category: 'scenery', name: 'Colosseum War Standard', examine: 'Crimson & gold banner of the Duel Arena.', x: bx, z: bz, solid: true });
  }
  wb.addProp({ modelId: 'banner_alkharid', category: 'scenery', name: 'Duel Arena Standard', examine: 'Flies high above the terracotta colosseum.', x: 621, z: 768, solid: true });
  wb.addProp({ modelId: 'banner_alkharid', category: 'scenery', name: 'Duel Arena Standard', examine: 'Flies high above the terracotta colosseum.', x: 625, z: 768, solid: true });
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Colosseum Approach Brazier', examine: 'Crackling fire welcoming challengers.', x: 620, z: 770, solid: true });
  wb.addProp({ modelId: 'standing_brazier', category: 'scenery', name: 'Colosseum Approach Brazier', examine: 'Crackling fire welcoming challengers.', x: 626, z: 770, solid: true });
  wb.addProp({ modelId: 'pillar_stone', category: 'scenery', name: 'Sandstone Colosseum Pillar', examine: 'Carved arena archway column.', x: 618, z: 772, solid: true });
  wb.addProp({ modelId: 'pillar_stone', category: 'scenery', name: 'Sandstone Colosseum Pillar', examine: 'Carved arena archway column.', x: 628, z: 772, solid: true });
  wb.addProp({ modelId: 'jackal_statue', category: 'scenery', name: 'North Gate Jackal Statue', examine: 'Guards the Duel Arena northern plaza.', x: 618, z: 765, solid: true });
  wb.addProp({ modelId: 'jackal_statue', category: 'scenery', name: 'North Gate Jackal Statue', examine: 'Guards the Duel Arena northern plaza.', x: 628, z: 765, solid: true });
}

/** 7. White-Marble Mage Training Arena (`x: 596..626, z: 708..746`) atop `+5.8m` Cliff Plateau + Fire Altar Ruins (`(562, 754)`) */
function buildMageTrainingArenaAndFireAltar(wb: WorldBuilder): void {
  // Dramatic +5.8m MTA high cliff plateau overlooking the +1.4m Duel Arena + eastern escarpment drop (`w10_05`!)
  wb.sculptPlateau(590, 704, 634, 748, 5.8, { apron: 7, mode: 'max', falloff: 'steep' });
  wb.setBuildingTerrace(596, 708, 626, 746, 5.8, 4);
  wb.sculptValley(648, 730, 12, 22, 4.0, { minFloorY: 0.6, falloff: 'steep' });
  // Grand stepped stone approach ramp descending from MTA down toward Duel Arena
  wb.fillRect(0, 609, 745, 613, 760, TileUnderlay.SAND_DESERT, TileOverlay.CASTLE_FLAGSTONE, true);

  // Natural green arcane meadow courtyard framed by white-marble gothic perimeter (NO oversized flat grey slab!)
  wb.fillRect(0, 598, 709, 624, 744, TileUnderlay.GRASS_FOREST, TileOverlay.NONE, true);
  wb.fillRect(0, 608, 734, 614, 744, TileUnderlay.SAND_DESERT, TileOverlay.MARBLE_GE, true);
  wb.addFencePen(598, 709, 624, 744, { kind: 'wall_falador_white', gate: { x: 611, z: 744, edge: 'S', kind: 'wall_archway' } });

  wb.buildCompositeStructure({
    name: 'Mage Training Arena',
    wallKind: 'wall_falador_white',
    buildingStyle: 'falador_white',
    roofStyle: 'hip_slate',
    roofColor: '#3B4456',
    wallColor: '#F4F4F0',
    floors: [
      { plane: 0, shapes: [{ minX: 602, maxX: 620, minZ: 712, maxZ: 734 }], floorOverlay: TileOverlay.CHECKER_MARBLE },
      {
        plane: 1,
        shapes: [{ minX: 604, maxX: 618, minZ: 714, maxZ: 732 }],
        floorOverlay: TileOverlay.MARBLE_GE,
        floorPatches: [{ minX: 609, maxX: 613, minZ: 716, maxZ: 730, overlay: TileOverlay.RED_CARPET }],
      },
    ],
    doors: [
      { plane: 0, x: 611, z: 734, edge: 'S', kind: 'wall_archway' },
      { plane: 0, x: 610, z: 734, edge: 'S', kind: 'wall_archway' },
      { plane: 0, x: 612, z: 734, edge: 'S', kind: 'wall_archway' },
    ],
    props: [
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Telekinetic Obelisk', examine: 'Crackles with golden arcane rings.', plane: 0, x: 605, z: 716, solid: true },
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Alchemist Obelisk', examine: 'Hums with transmutation magic.', plane: 0, x: 617, z: 716, solid: true },
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Enchantment Obelisk', examine: 'Pulses with azure runes.', plane: 0, x: 605, z: 728, solid: true },
      { modelId: 'runecraft_obelisk', category: 'scenery', name: 'Graveyard Obelisk', examine: 'Smells of ancient parchment and bones.', plane: 0, x: 617, z: 728, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Progress Hat Desk', examine: 'Tracks pizzazz points across all four chambers.', plane: 0, x: 611, z: 722, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Arcane Tome Shelf', examine: 'Spellbooks of the Mage Training Arena.', plane: 0, x: 608, z: 713, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Arcane Tome Shelf', examine: 'Enchantment theory.', plane: 0, x: 614, z: 713, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Alchemy Archives', examine: 'Golden transmutation treatises.', plane: 0, x: 603, z: 720, solid: true },
      { modelId: 'witch_shelf_ingredients', category: 'scenery', name: 'Rune Reagent Rack', examine: 'Crystal vials of elemental dust.', plane: 0, x: 603, z: 725, solid: true },
      { modelId: 'cauldron_witch', category: 'scenery', name: 'Alchemist Cauldron', examine: 'Simmers with liquid gold magic.', plane: 0, x: 611, z: 715, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Arcane Candelabra', examine: 'Floating blue-gold candle glow.', plane: 0, x: 608, z: 720, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Arcane Candelabra', examine: 'Floating blue-gold candle glow.', plane: 0, x: 614, z: 720, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Arcane Candelabra', examine: 'Warm marble sanctuary light.', plane: 0, x: 608, z: 731, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Arcane Candelabra', examine: 'Warm marble sanctuary light.', plane: 0, x: 614, z: 731, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Enchanting bench', examine: 'Scattered sapphires and dragonstones.', plane: 0, x: 607, z: 724, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Telekinetic slate', examine: 'Maze diagrams etched in marble.', plane: 0, x: 615, z: 724, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Arcane lobby rug', examine: 'Embroidered with runic sigils.', plane: 0, x: 611, z: 729, solid: false },
      // Twin Grand Marble Staircases climbing to P1 Upper Rewards Guardian Gallery (`f06`!)
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'West Marble Staircase', examine: 'Climbs to the upper Rewards Guardian Gallery.',
        plane: 0, x: 604, z: 722, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 604, fromZ: 722, upDest: { plane: 1, x: 606, z: 722 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'West Marble Staircase', examine: 'Descends to the Mage Training Arena lobby.',
        plane: 1, x: 604, z: 722, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 604, fromZ: 722, downDest: { plane: 0, x: 606, z: 722 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'East Marble Staircase', examine: 'Climbs to the upper Rewards Guardian Gallery.',
        plane: 0, x: 618, z: 722, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: 618, fromZ: 722, upDest: { plane: 1, x: 616, z: 722 } },
      },
      {
        modelId: 'spiral_stairs', category: 'stairs', name: 'East Marble Staircase', examine: 'Descends to the Mage Training Arena lobby.',
        plane: 1, x: 618, z: 722, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: 618, fromZ: 722, downDest: { plane: 0, x: 616, z: 722 } },
      },
      // P1 Upper Rewards Guardian Gallery (`f06`: central golden Rewards Guardian + 6 arcane bookcases + scroll tables!)
      { modelId: 'statue_knight', category: 'scenery', name: 'Rewards Guardian Statue', examine: 'Exchanges Pizzazz Points for Infinity robes, Master Wands & Mage\'s Books!', plane: 1, x: 610, z: 717, width: 2, depth: 2, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Observatory desk', examine: 'Star charts and runic lenses.', plane: 1, x: 611, z: 723, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Infinity Robe Lore', examine: 'Patterns of the Infinity Robes.', plane: 1, x: 605, z: 715, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Master Wand Scrollcase', examine: 'Notes on arcane focus wands.', plane: 1, x: 617, z: 715, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Mage Book Grimoires', examine: 'Ancient runic bindings.', plane: 1, x: 605, z: 719, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Telekinetic Treatises', examine: 'Kinetic spell scrolls.', plane: 1, x: 617, z: 719, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Bones to Peaches Codex', examine: 'Transmutation spells.', plane: 1, x: 605, z: 728, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Alchemist Ledger Shelf', examine: 'Golden point records.', plane: 1, x: 617, z: 728, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Pizzazz Scroll Table', examine: 'Stacked arcane scrolls.', plane: 1, x: 607, z: 725, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Pizzazz Scroll Table', examine: 'Runic wax seals.', plane: 1, x: 615, z: 725, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Observatory Candelabra', examine: 'Lights the Rewards Guardian Gallery.', plane: 1, x: 608, z: 720, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Observatory Candelabra', examine: 'Lights the Rewards Guardian Gallery.', plane: 1, x: 614, z: 720, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Celestial rug', examine: 'Woven in indigo and silver thread.', plane: 1, x: 611, z: 727, solid: false },
    ],
  });

  wb.addProp({ modelId: 'statue_knight', category: 'scenery', name: 'Robed Mage Statue', examine: 'White marble statue of an ancient archmage.', x: 605, z: 738, width: 2, depth: 2, solid: true });
  wb.addProp({ modelId: 'statue_knight', category: 'scenery', name: 'Robed Mage Statue', examine: 'White marble statue of an ancient archmage.', x: 616, z: 738, width: 2, depth: 2, solid: true });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Arcane Rune Fountain', examine: 'Glowing water ripples over white marble.', x: 599, z: 718, width: 3, depth: 3, solid: true, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Arcane Rune Fountain', examine: 'Glowing water ripples over white marble.', x: 621, z: 718, width: 3, depth: 3, solid: true, actions: ['Fill-bucket', 'Examine'] });

  // Fire Altar Mysterious Ruins NE of Al Kharid (`(562, 754)`)
  wb.fillRect(0, 557, 749, 567, 759, TileUnderlay.VOLCANO_ROCK, TileOverlay.COBBLESTONE, true);
  wb.addProp({
    modelId: 'mysterious_ruins', category: 'portal', name: 'Mysterious ruins (Fire)', examine: 'Blazes with ancient Fire energy! Bring a Fire Talisman or Fire Tiara.',
    x: AL_KHARID_PORTALS.fireAltarRuins.x, z: AL_KHARID_PORTALS.fireAltarRuins.z, solid: true, actions: ['Enter', 'Examine'],
    transition: { kind: 'portal', fromPlane: 0, fromX: AL_KHARID_PORTALS.fireAltarRuins.x, fromZ: AL_KHARID_PORTALS.fireAltarRuins.z, portalDest: ALTAR_PORTALS.fire.entry, reqItemId: 'fire_talisman' },
  });
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
    wb.addProp({ modelId: 'runecraft_obelisk', category: 'scenery', name: 'Fire standing stone', examine: 'Warm to the touch.', x: 562 + dx, z: 754 + dz, solid: true });
  }
}

/** 8. Citharede Abbey Sheer `+6.8m` Coastal Sandstone Cliff Cloister (`x: 666..714, z: 862..904`) + Perched `+4.25m` Oasis Lagoon (`w10_06`, `f07`–`f08`)! */
function buildCitharedeAbbey(wb: WorldBuilder): void {
  paintNarrowLane(wb, [[562, 888], [600, 876], [642, 872], [670, 882]], TileOverlay.DIRT_PATH);
  // Towering sheer +6.8m pale sandstone coastal cliff plunging onto golden beach cove & blue sea (`w10_06`!)
  wb.sculptPlateau(668, 862, 718, 904, 6.8, { apron: 5, mode: 'max', falloff: 'steep' });
  wb.setBuildingTerrace(672, 865, 713, 899, 6.8, 3);
  wb.fillRect(0, 682, 875, 695, 888, TileUnderlay.GRASS_MEADOW, TileOverlay.NONE, true);

  // Iconic Perched Citharede Desert Oasis Lagoon SW of the Abbey (`(648, 898)` — `+4.6m` terrace basin, `waterY = +4.25m`!)
  wb.sculptPlateau(636, 886, 660, 910, 4.6, { apron: 6, mode: 'max' });
  wb.setWaterEllipse(648, 898, 5.2, 3.6, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_MEADOW);
  wb.setWaterBasinHeight(640, 890, 656, 906, 4.25);
  wb.addTreeGrove([
    { x: 641, z: 894, kind: 'palm' }, { x: 655, z: 894, kind: 'palm' },
    { x: 643, z: 903, kind: 'palm' }, { x: 654, z: 902, kind: 'palm' },
  ]);
  for (const [rx, rz] of [[644, 895], [652, 895], [645, 901], [652, 901]]) {
    wb.addProp({ modelId: 'river_cattails', category: 'scenery', name: 'Abbey Oasis Reeds', examine: 'Lush desert reeds around the Citharede spring.', x: rx, z: rz, solid: false });
  }

  // Authentic Open-Air Ruined Sandstone Cloister + 2-Story NW Bell-Tower Lookout (`w10_06`, `f07`–`f08`!)
  wb.buildCompositeStructure({
    name: 'Citharede Abbey',
    wallKind: 'wall_sandstone',
    buildingStyle: 'alkharid_whitewash',
    roofStyle: 'none',
    roofColor: '#C9AA72',
    wallColor: '#D6B882',
    floors: [
      {
        plane: 0,
        shapes: [
          { minX: 672, maxX: 681, minZ: 868, maxZ: 896 }, // West Chapel Nave Wing
          { minX: 678, maxX: 704, minZ: 868, maxZ: 874 }, // North Scriptorium Wing
          { minX: 696, maxX: 706, minZ: 868, maxZ: 899 }, // East Dormitory Wing
          { minX: 706, maxX: 713, minZ: 865, maxZ: 896 }, // Far-East Cliff Bell/Overlook Wing
          { minX: 674, maxX: 706, minZ: 889, maxZ: 899 }, // South Refectory & Cloister Wing
        ],
        cutouts: [{ minX: 682, maxX: 695, minZ: 875, maxZ: 888 }],
        floorOverlay: TileOverlay.SANDSTONE_TILE,
        floorPatches: [{ minX: 673, maxX: 681, minZ: 874, maxZ: 889, overlay: TileOverlay.CHECKER_MARBLE }],
      },
      {
        plane: 1,
        shapes: [{ minX: 672, maxX: 678, minZ: 868, maxZ: 874 }], // 2-Story NW Ruined Bell-Tower Shell (`f08`!)
        floorOverlay: TileOverlay.SANDSTONE_TILE,
      },
    ],
    roofParts: [
      { minX: 696, maxX: 706, minZ: 868, maxZ: 899, plane: 0, roofStyle: 'flat_sandstone', roofColor: '#D6CCB6' },
      { minX: 674, maxX: 696, minZ: 889, maxZ: 899, plane: 0, roofStyle: 'flat_sandstone', roofColor: '#CFC5B0' },
    ],
    doors: [
      { plane: 0, x: 672, z: 882, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 681, z: 882, edge: 'E', kind: 'wall_archway' },
      { plane: 0, x: 696, z: 882, edge: 'W', kind: 'wall_archway' },
      { plane: 0, x: 689, z: 874, edge: 'S', kind: 'wall_archway' },
      { plane: 0, x: 689, z: 889, edge: 'N', kind: 'wall_archway' },
    ],
    partitions: [
      { plane: 0, axis: 'V', fixed: 681, from: 869, to: 895, edge: 'E', gaps: [{ at: 882, kind: 'wall_archway' }, { at: 871, kind: 'wall_archway' }, { at: 892, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 696, from: 869, to: 898, edge: 'W', gaps: [{ at: 882, kind: 'wall_archway' }, { at: 871, kind: 'wall_archway' }, { at: 893, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 877, from: 697, to: 705, edge: 'S', gaps: [{ at: 700, kind: 'door_wood' }] },
      { plane: 0, axis: 'H', fixed: 887, from: 697, to: 705, edge: 'S', gaps: [{ at: 700, kind: 'door_wood' }] },
      { plane: 0, axis: 'V', fixed: 706, from: 869, to: 895, edge: 'E', gaps: [{ at: 882, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 690, from: 890, to: 898, edge: 'E', gaps: [{ at: 892, kind: 'door_wood' }] },
    ],
    props: [
      { modelId: 'church_altar', category: 'altar', name: 'Abbey Altar', examine: 'Serene desert Saradomin chapel altar.', plane: 0, x: 676, z: 870, width: 2, depth: 1, solid: true, actions: ['Pray-at', 'Examine'] },
      // NW 2-Story Ruined Bell-Tower Shell Ladder (`P0 <-> P1`) + Upper Bell Lookout (`f08`!)
      {
        modelId: 'ladder', category: 'ladder', name: 'Bell-Tower Ladder', examine: 'Climbs into the ruined NW Abbey bell-tower.',
        plane: 0, x: 673, z: 872, solid: true, actions: ['Climb-up', 'Examine'],
        transition: { kind: 'ladder_up', fromPlane: 0, fromX: 673, fromZ: 872, upDest: { plane: 1, x: 674, z: 872 } },
      },
      {
        modelId: 'ladder', category: 'ladder', name: 'Bell-Tower Ladder', examine: 'Descends into the Abbey chapel.',
        plane: 1, x: 673, z: 872, solid: true, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'ladder_down', fromPlane: 1, fromX: 673, fromZ: 872, downDest: { plane: 0, x: 674, z: 872 } },
      },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Bell-Tower Lookout Brazier', examine: 'Guides desert travelers along the Citharede cliffs.', plane: 1, x: 676, z: 870, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Choir Scaffolding Crate', examine: 'Sandstone repair tools.', plane: 1, x: 676, z: 873, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Mortar Cask', examine: 'Lime plaster for the bell-tower.', plane: 1, x: 673, z: 869, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Sanctuary Candelabra', examine: 'Golden chapel altar candles.', x: 674, z: 870, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Sanctuary Candelabra', examine: 'Golden chapel altar candles.', x: 679, z: 870, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 875, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 879, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 885, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 889, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 679, z: 875, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 679, z: 885, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Chapel runner rug', examine: 'Woven cream and gold carpet.', x: 677, z: 882, solid: false },
      { modelId: 'bookcase', category: 'scenery', name: 'Abbey library', examine: 'Illuminated manuscripts of Saint Elspeth.', x: 684, z: 870, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Abbey library', examine: 'Hymnals and sacred music.', x: 692, z: 870, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Scriptorium shelves', examine: 'Ancient Saradominist liturgies.', x: 684, z: 873, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Scriptorium desk', examine: 'Fresh quill ink and parchment.', x: 688, z: 870, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Library Candelabra', examine: 'Lights the scriptorium.', x: 694, z: 872, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 871, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 881, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 892, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Monk robe press', examine: 'Clean brown abbey habits.', x: 698, z: 871, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Monk robe press', examine: 'Neatly folded vestments.', x: 698, z: 885, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Dormitory table', examine: 'Prayer beads and beeswax candle.', x: 704, z: 875, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Dormitory Candelabra', examine: 'Warm evening light.', x: 698, z: 880, solid: true },
      { modelId: 'church_belltower', category: 'scenery', name: 'Abbey Cliff Belltower', examine: 'Chimes across the Kharidian coastline.', x: 709, z: 880, width: 2, depth: 2, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cliff overlook bench', examine: 'Overlooks the turquoise desert sea.', x: 709, z: 872, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cliff overlook bench', examine: 'Peaceful meditation seat.', x: 709, z: 888, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Cloister Candelabra', examine: 'Warm golden light.', x: 709, z: 893, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Refectory table', examine: 'Bread, olives and spring water.', x: 684, z: 894, width: 2, depth: 1, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Refectory bench', examine: 'Long wooden abbey bench.', x: 684, z: 896, solid: true },
      { modelId: 'cooking_range', category: 'range', name: 'Abbey hearth', examine: 'Bakes daily loaves for the abbey.', x: 694, z: 895, solid: true, actions: ['Cook', 'Examine'] },
      { modelId: 'flour_sacks', category: 'scenery', name: 'Abbey flour sacks', examine: 'For daily bread.', x: 692, z: 897, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Olive oil cask', examine: 'Pressed from cliffside groves.', x: 696, z: 897, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Pantry crate', examine: 'Dried figs and herbs.', x: 678, z: 896, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Refectory mat', examine: 'Woven reed runner.', x: 688, z: 892, solid: false },
      // Extra rich Abbey cloister, chapel, scriptorium, dormitory, refectory & cliff terrace furnishings (<= 14 t/p!)
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 873, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 877, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 887, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 675, z: 891, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 679, z: 873, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 679, z: 877, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 679, z: 887, solid: true },
      { modelId: 'pew', category: 'scenery', name: 'Abbey pew', examine: 'Polished cedar prayer bench.', x: 679, z: 891, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Nave Candelabra', examine: 'Warm golden beeswax glow.', x: 673, z: 874, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Nave Candelabra', examine: 'Warm golden beeswax glow.', x: 673, z: 886, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Nave Candelabra', examine: 'Warm golden beeswax glow.', x: 673, z: 894, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Chapel potted palm', examine: 'Tended abbey greenery.', x: 673, z: 870, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Chapel potted palm', examine: 'Tended abbey greenery.', x: 680, z: 870, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Altar carpet', examine: 'Cream and sapphire weave.', x: 677, z: 873, solid: false },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Nave runner', examine: 'Cream and sapphire weave.', x: 677, z: 890, solid: false },
      { modelId: 'bookcase', category: 'scenery', name: 'Scriptorium bookcase', examine: 'Illuminated choir hymnals.', x: 686, z: 869, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Scriptorium bookcase', examine: 'Desert monastery chronicles.', x: 690, z: 869, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Scriptorium bookcase', examine: 'Ancient Saradomin scrolls.', x: 694, z: 869, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Scribe desk', examine: 'Fresh gold leaf and parchment.', x: 686, z: 873, solid: true },
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Scribe desk', examine: 'Quill ink and abbey music sheets.', x: 692, z: 873, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Scriptorium Candelabra', examine: 'Steady illumination for scribes.', x: 683, z: 872, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Library carpet', examine: 'Warm sandstone weave.', x: 689, z: 871, solid: false },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 873, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 879, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 885, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 890, solid: true },
      { modelId: 'bed_wood', category: 'scenery', name: 'Monastic cot', examine: 'Simple linen bed.', x: 702, z: 895, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Linen cabinet', examine: 'Clean monk habits.', x: 698, z: 874, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Linen cabinet', examine: 'Clean monk habits.', x: 698, z: 890, solid: true },
      { modelId: 'wardrobe', category: 'scenery', name: 'Linen cabinet', examine: 'Clean monk habits.', x: 698, z: 895, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Prayer table', examine: 'Beeswax candles and psalter.', x: 704, z: 881, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Prayer table', examine: 'Beeswax candles and psalter.', x: 704, z: 892, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Dormitory Candelabra', examine: 'Soft candlelight.', x: 704, z: 870, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Dormitory Candelabra', examine: 'Soft candlelight.', x: 704, z: 886, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Dormitory Candelabra', examine: 'Soft candlelight.', x: 704, z: 897, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Dormitory rug', examine: 'Woven wool runner.', x: 700, z: 873, solid: false },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Dormitory rug', examine: 'Woven wool runner.', x: 700, z: 892, solid: false },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace palm', examine: 'Sun-warmed coastal palm.', x: 708, z: 867, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace palm', examine: 'Sun-warmed coastal palm.', x: 712, z: 867, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace palm', examine: 'Sun-warmed coastal palm.', x: 708, z: 894, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Terrace palm', examine: 'Sun-warmed coastal palm.', x: 712, z: 894, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cliff overlook bench', examine: 'Breathtaking sea view.', x: 711, z: 870, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cliff overlook bench', examine: 'Breathtaking sea view.', x: 711, z: 875, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cliff overlook bench', examine: 'Breathtaking sea view.', x: 711, z: 885, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cliff overlook bench', examine: 'Breathtaking sea view.', x: 711, z: 891, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Cliffside Beacon Brazier', examine: 'Guides desert ships along the cliffs.', x: 712, z: 878, solid: true },
      { modelId: 'standing_brazier', category: 'scenery', name: 'Cliffside Beacon Brazier', examine: 'Guides desert ships along the cliffs.', x: 712, z: 883, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Belltower Candelabra', examine: 'Warm golden light.', x: 708, z: 876, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Belltower Candelabra', examine: 'Warm golden light.', x: 708, z: 886, solid: true },
      { modelId: 'dining_table_feast', category: 'scenery', name: 'Refectory table', examine: 'Fresh flatbreads and olives.', x: 678, z: 892, width: 2, depth: 1, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Refectory bench', examine: 'Long cedar dining bench.', x: 678, z: 894, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Refectory bench', examine: 'Long cedar dining bench.', x: 684, z: 891, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Kitchen prep table', examine: 'Fresh herbs and dough.', x: 692, z: 891, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Date & fig crate', examine: 'Harvested from oasis palms.', x: 682, z: 897, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Spring water cask', examine: 'Cool cistern water.', x: 686, z: 897, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Abbey cider cask', examine: 'Brewed by the monks.', x: 694, z: 897, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Refectory Candelabra', examine: 'Warms the evening meal.', x: 681, z: 895, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Refectory Candelabra', examine: 'Warms the evening meal.', x: 695, z: 891, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Abbey larder shelves', examine: 'Jars of honey, figs and spices.', x: 696, z: 895, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Cloister potted palm', examine: 'Frames the cloister archway.', x: 683, z: 876, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Cloister potted palm', examine: 'Frames the cloister archway.', x: 694, z: 876, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Cloister potted palm', examine: 'Frames the cloister archway.', x: 683, z: 887, solid: true },
      { modelId: 'potted_plant', category: 'scenery', name: 'Cloister potted palm', examine: 'Frames the cloister archway.', x: 694, z: 887, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cloister garden bench', examine: 'Peaceful seat by the well.', x: 688, z: 877, solid: true },
      { modelId: 'bench', category: 'scenery', name: 'Cloister garden bench', examine: 'Peaceful seat by the well.', x: 688, z: 886, solid: true },
    ],
  });

  wb.addProp({ modelId: 'well', category: 'well', name: 'Cloister well', examine: 'Deep freshwater spring atop the sea cliff.', x: 688, z: 882, solid: true, actions: ['Fill-bucket', 'Examine'] });
  for (const [fx, fz] of [[685, 878], [692, 878], [685, 885], [692, 885]]) {
    wb.addProp({ modelId: 'flowerbed_ring', category: 'scenery', name: 'Cloister garden bed', examine: 'Tended desert rosemary and lilies.', x: fx, z: fz, solid: false });
  }
  wb.addTreeGrove([
    { x: 684, z: 882, kind: 'palm' }, { x: 693, z: 882, kind: 'palm' },
    { x: 668, z: 874, kind: 'palm' }, { x: 716, z: 878, kind: 'palm' },
  ]);
}

// === AL KHARID NPC SPAWNS (Disjoint ID Range: 8001..8999) ===
let nextAkNpcId = 8001;
const alKharidSpawns: NpcSpawnDef[] = [];
function aksp(typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): void {
  alKharidSpawns.push({ id: nextAkNpcId++, typeId, x, z, plane, facing });
}

aksp('border_guard', 498, 824, 0, 64);
aksp('border_guard', 501, 824, 0, 192);

for (const bz of [869, 871, 873, 875]) aksp('banker', 504, bz, 0, 192);
aksp('banker', 622, 763, 0, 0);
aksp('banker', 624, 763, 0, 0);

aksp('ellis_tanner', 514, 849, 0, 0);
aksp('shop_zeke', 526, 826, 0, 0);
aksp('shop_silk_trader', 526, 839, 0, 192);
aksp('shop_gem_trader', 538, 826, 0, 0);
aksp('shop_shantay', 540, 923, 0, 128);
aksp('shop_karim', 526, 853, 0, 128);
aksp('shop_al_kharid_general', 553, 842, 0, 64);
aksp('shop_louie_legs', 554, 855, 0, 64);
aksp('shop_ranael', 555, 868, 0, 64);
aksp('shop_dommik', 556, 881, 0, 64);
aksp('ali_morrisane', 540, 855, 0, 128);

aksp('hassan', 534, 891, 0, 128);
aksp('osman', 543, 879, 0, 64);
aksp('prince_ali', 524, 879, 1, 192);
for (const [wx, wz] of [
  [525, 878], [525, 886], [532, 889], [536, 889],
  [543, 886], [530, 871], [538, 871], [534, 883],
]) {
  aksp('al_kharid_warrior', wx, wz, 0);
}

for (const [cx, cz, isW] of [
  [519, 836, false], [530, 846, true], [536, 863, false],
  [546, 864, true], [520, 868, false], [548, 886, true],
] as [number, number, boolean][]) {
  aksp(isW ? 'woman' : 'man', cx, cz, 0);
}

for (const [sx, sz] of [
  [530, 730], [542, 728], [552, 738], [532, 746], [546, 748],
  [530, 760], [548, 762], [538, 772], [550, 776], [526, 776],
]) {
  aksp('scorpion', sx, sz, 0);
}

for (const [dx, dz] of [[586, 786], [620, 786], [588, 833], [620, 833], [578, 810], [608, 810]]) {
  aksp('al_kharid_warrior', dx, dz, 0);
}
aksp('woman', 590, 810, 0, 64);
aksp('wizard_traiborn', 611, 726, 0, 0);
aksp('monk', 608, 738, 0, 0);
for (const [mx, mz] of [[678, 878], [688, 872], [700, 882], [688, 894]]) aksp('monk', mx, mz, 0);

const AL_KHARID_ZONES: readonly ZoneDef[] = [
  { id: 'mage_training_arena', name: 'Mage Training Arena', minX: 594, maxX: 630, minZ: 706, maxZ: 750, biome: 'desert', musicTrack: 'al_kharid', skyHex: '#F2C97D', fogStart: 58, fogEnd: 144 },
  { id: 'duel_arena', name: 'Duel Arena', minX: 568, maxX: 644, minZ: 758, maxZ: 848, biome: 'desert', musicTrack: 'al_kharid', skyHex: '#F2C97D', fogStart: 58, fogEnd: 144 },
  { id: 'citharede_abbey', name: 'Citharede Abbey', minX: 658, maxX: 726, minZ: 856, maxZ: 916, biome: 'desert', musicTrack: 'al_kharid', skyHex: '#F2C97D', fogStart: 58, fogEnd: 144 },
  { id: 'shantay_pass', name: 'Shantay Pass', minX: 520, maxX: 566, minZ: 910, maxZ: 944, biome: 'desert', musicTrack: 'al_kharid', skyHex: '#F2C97D', fogStart: 58, fogEnd: 144 },
  { id: 'al_kharid', name: 'Al Kharid', minX: 495, maxX: 765, minZ: 702, maxZ: 944, biome: 'desert', musicTrack: 'al_kharid', skyHex: '#F2C97D', fogStart: 58, fogEnd: 144 },
];

export const alKharidRegion: RegionModule = {
  id: 'al_kharid',
  name: 'Al Kharid, Mining Canyon, Duel Arena, MTA, Citharede Abbey & Shantay Pass',
  bounds: { minX: 495, maxX: 765, minZ: 702, maxZ: 944 },
  npcSpawns: alKharidSpawns,
  zones: AL_KHARID_ZONES,
  build(wb: WorldBuilder): void {
    wb.markHandAuthored(495, 702, 765, 944);

    // Wave 10 Al Kharid Border Escarpment (+3.6m overlooking River Lum) & Town/Palace Coastal Plateau (+2.8m) (`w10_01`–`w10_02`!)
    wb.sculptRidge([[506, 818], [508, 785], [512, 745], [514, 705]], 10, 3.6, { mode: 'max', flatCrestRatio: 0.35 });
    wb.sculptPlateau(502, 822, 558, 906, 2.8, { apron: 8, mode: 'max' });
    wb.setBuildingTerrace(502, 824, 556, 904, 2.8, 5);

    buildAlKharidTollGate(wb);
    buildScorpionMiningCanyon(wb);
    buildAlKharidPalace(wb);
    buildAlKharidBazaarTown(wb);
    buildShantayPass(wb);
    buildDuelArena(wb);
    buildMageTrainingArenaAndFireAltar(wb);
    buildCitharedeAbbey(wb);

    // Rich HDOS Kharidian Desert Scenery (rolling Wave 10 dunes, oasis reeds, palm clusters, crags, ruins, spice caravans & lanterns!)
    wb.sculptHill(608, 868, 28, 16, 2.8, { mode: 'max' });
    wb.sculptHill(584, 882, 18, 14, 2.6, { mode: 'max' });
    wb.sculptHill(586, 738, 16, 22, 2.4, { mode: 'max' });
    wb.addTreeGrove([
      { x: 506, z: 902, kind: 'palm' }, { x: 511, z: 905, kind: 'palm' }, { x: 515, z: 908, kind: 'palm' },
      { x: 506, z: 816, kind: 'palm' }, { x: 512, z: 818, kind: 'palm' }, { x: 520, z: 814, kind: 'palm' },
      { x: 564, z: 866, kind: 'palm' }, { x: 568, z: 872, kind: 'palm' }, { x: 572, z: 884, kind: 'palm' },
      { x: 564, z: 896, kind: 'palm' }, { x: 556, z: 904, kind: 'palm' }, { x: 574, z: 902, kind: 'palm' },
      { x: 642, z: 866, kind: 'palm' }, { x: 646, z: 874, kind: 'palm' }, { x: 650, z: 896, kind: 'palm' },
      { x: 626, z: 896, kind: 'palm' }, { x: 616, z: 882, kind: 'palm' }, { x: 602, z: 888, kind: 'palm' },
      { x: 566, z: 822, kind: 'palm' }, { x: 566, z: 834, kind: 'palm' }, { x: 584, z: 764, kind: 'palm' },
      { x: 590, z: 756, kind: 'palm' }, { x: 634, z: 742, kind: 'palm' }, { x: 642, z: 734, kind: 'palm' },
      { x: 530, z: 794, kind: 'palm' }, { x: 546, z: 792, kind: 'palm' }, { x: 522, z: 924, kind: 'palm' },
    ]);
    for (const [cx, cz] of [
      [582, 868], [608, 866], [632, 876], [588, 764], [574, 728], [564, 854], [616, 892], [638, 896],
      [512, 808], [534, 804], [558, 802], [586, 886], [600, 868], [648, 846], [652, 774], [576, 750], [526, 916],
    ]) {
      wb.addProp({ modelId: 'cactus', category: 'scenery', name: 'Kharidian cactus', examine: 'Thrive in the dry eastern dunes.', x: cx, z: cz, solid: true });
    }
    // Dry sun-baked Kharidian boulders, weathered ruins & arches across dunes & bluffs (ZERO green-capped moss/grass rocks on desert sand!)
    const desertCrags: [number, number][] = [
      [512, 738], [512, 764], [574, 734], [574, 762], [652, 756], [654, 788], [652, 822], [646, 852],
      [592, 860], [620, 858], [656, 866], [578, 890], [632, 902], [584, 746],
    ];
    for (let i = 0; i < desertCrags.length; i++) {
      const [rx, rz] = desertCrags[i];
      wb.addProp({
        modelId: i % 2 === 0 ? 'dungeon_rubble' : 'stalagmite_cluster',
        category: 'scenery',
        name: i % 2 === 0 ? 'Sun-baked desert boulder' : 'Weathered sandstone crag',
        examine: 'Dry wind-carved Kharidian desert rock.',
        x: rx,
        z: rz,
        solid: true,
      });
    }
    // Arid sandstone ruin pillars & obelisks (ZERO green-moss-capped arches in the desert!)
    const desertRuins: [number, number][] = [[574, 882], [624, 872], [658, 880], [586, 760], [556, 766]];
    for (let i = 0; i < desertRuins.length; i++) {
      const [ax, az] = desertRuins[i];
      wb.addProp({
        modelId: i % 2 === 0 ? 'desert_obelisk' : 'pillar_stone',
        category: 'scenery',
        name: i % 2 === 0 ? 'Ancient Kharidian Obelisk' : 'Weathered Sandstone Column',
        examine: 'Sun-bleached desert ruin free of moss.',
        x: ax,
        z: az,
        solid: true,
      });
    }
    for (const [rx, rz] of [[578, 880], [628, 870], [568, 768], [654, 876], [510, 812]]) {
      wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Weathered sandstone rubble', examine: 'Fallen stones from an ancient caravan waystation.', x: rx, z: rz, solid: true });
    }
    // Bazaar street spice wagons, barrels, lanterns, carpets, Oasis cattails & coastal rowboats!
    for (const [wx, wz] of [[519, 825], [546, 830], [550, 892], [566, 812], [534, 916]]) {
      wb.addProp({ modelId: 'wooden_cart', category: 'scenery', name: 'Desert spice cart', examine: 'Laden with Kharidian silk, spices and clay jugs.', x: wx, z: wz, width: 2, depth: 1, solid: true });
    }
    for (const [lx, lz] of [[508, 825], [532, 825], [554, 825], [548, 858], [548, 878], [560, 816], [596, 878], [638, 874], [648, 804]]) {
      wb.addProp({ modelId: 'lamp_post', category: 'scenery', name: 'Kharidian brass lantern', examine: 'Guides desert caravans after dusk.', x: lx, z: lz, solid: true });
    }
    for (const [rx, rz] of [[534, 788], [542, 788], [535, 793], [541, 793]]) {
      wb.addProp({ modelId: 'river_cattails', category: 'scenery', name: 'Oasis reeds', examine: 'Lush reeds ringing the Al Kharid Oasis.', x: rx, z: rz, solid: false });
    }
    for (const [bx, bz] of [[508, 896], [516, 902], [574, 908]]) {
      wb.addProp({ modelId: 'rowboat', category: 'scenery', name: 'Desert fishing skiff', examine: 'Pulled up onto the warm southern sand.', x: bx, z: bz, solid: true });
    }
    for (const [cx, cz] of [[512, 832], [520, 846], [548, 840], [548, 868], [518, 892], [550, 898]]) {
      wb.addProp({ modelId: 'crate', category: 'scenery', name: 'Bazaar spice crate', examine: 'Smells of cardamom and dates.', x: cx, z: cz, solid: true });
      wb.addProp({ modelId: 'barrel', category: 'scenery', name: 'Oasis water cask', examine: 'Fresh drinking water.', x: cx + 1, z: cz, solid: true });
    }
  },
};
