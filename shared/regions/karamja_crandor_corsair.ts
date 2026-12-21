// Hand-Authored Karamja (Musa Point), Crandor Island & Corsair Cove (`shared/regions/karamja_crandor_corsair.ts`)
// Traced pixel-by-pixel off locked 10-tile grid crop `/tmp/osrs-refs/grid-crops/z13_crandor_karamja_grid.png`
// (Crandor x: 16..76, z: 724..815; Musa Point / Karamja x: 16..182, z: 838..918)
// PLUS authentic F2P Corsair Cove peninsula & harbor (`x: 20..110, z: 952..1014`)!
// Features:
//   - Musa Point: North Port Sarim Charter Pier (sailing_ship 100% over WATER!), East Lobster/Tuna/Swordfish Pier,
//     3 bamboo/thatch huts (Dead Man's Chest bar, Karamja General Store, Luthas's Plantation House + banana_crate),
//     fenced Banana Plantation (24 pickable banana trees!), jagged spiderweb-lava Karamja Volcano + Dungeon Rope (ZERO European wildflowers!)
//   - Crandor: Jagged volcanic crescent island + beached shipwrecked Lady Lumbridge (NO wooden pier!) + cracked stone ruins
//     + Crandor Mining Site + Crandor Dungeon Rope to Elvarg's Lair + Moss Giants/Lesser Demons/King Scorpions
//   - Corsair Cove: Curved golden cove peninsula, wooden pier + Mythic charter ship 100% over WATER, Bank, General Store,
//     Captain Tock's Tavern, Ithoi's Hut, Resource Area, and Corsair Cove Dungeon entrance (Ogress Warriors & Shamans!)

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

export const KARAMJA_CRANDOR_CORSAIR_PORTALS = {
  musaPointDock: { plane: 0 as Plane, x: 114, z: 856 },
  musaPointFishingPier: { plane: 0 as Plane, x: 167, z: 892 },
  karamjaVolcanoRope: { plane: 0 as Plane, x: 54, z: 875 },
  tzhaarFightCaveEntrance: { plane: 0 as Plane, x: 66, z: 882 },
  crandorShipwreck: { plane: 0 as Plane, x: 52, z: 800 },
  crandorDungeonHole: { plane: 0 as Plane, x: 37, z: 777 },
  corsairCoveDock: { plane: 0 as Plane, x: 88, z: 981 },
  corsairDungeonEntrance: { plane: 0 as Plane, x: 40, z: 970 },
  corsairResourceVine: { plane: 0 as Plane, x: 34, z: 966 },
  // Locked Port Sarim surface charter pier anchors (matching ASGARNIA_SOUTH_ANCHORS!)
  portSarimKaramjaPier: { plane: 0 as Plane, x: 264, z: 820 },
  portSarimCorsairPier: { plane: 0 as Plane, x: 264, z: 838 },
} as const;

type IslandOre = 'iron' | 'coal' | 'gold' | 'mithril' | 'adamant';
const ISLAND_ORE_META: Record<IslandOre, { modelId: string; name: string; examine: string }> = {
  iron: { modelId: 'rock_iron', name: 'Iron rocks', examine: 'Volcanic iron ore veins.' },
  coal: { modelId: 'rock_coal', name: 'Coal rocks', examine: 'Rich coal deposits.' },
  gold: { modelId: 'rock_gold', name: 'Gold rocks', examine: 'Glittering veins of island gold.' },
  mithril: { modelId: 'rock_mithril', name: 'Mithril rocks', examine: 'Deep blue mithril veins.' },
  adamant: { modelId: 'rock_adamant', name: 'Adamantite rocks', examine: 'Hard green adamantite veins.' },
};

function placeIslandOre(wb: WorldBuilder, ore: IslandOre, x: number, z: number): void {
  const m = ISLAND_ORE_META[ore];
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

/** Helper to paint a walkable wooden dock pier over ocean water cleanly. */
function buildWoodenPier(wb: WorldBuilder, x1: number, z1: number, x2: number, z2: number): void {
  wb.fillRect(0, x1, z1, x2, z2, TileUnderlay.WATER_BED, TileOverlay.DOCK_WOOD, true);
  // Explicitly clear WATER flag on pier deck so players & NPCs walk freely out to the ship!
  for (let z = z1; z <= z2; z++) {
    for (let x = x1; x <= x2; x++) {
      wb.collision[z * WORLD_SIZE + x] &= ~CollisionFlag.WATER;
      wb.collision[z * WORLD_SIZE + x] &= ~CollisionFlag.UNWALKABLE;
    }
  }
}

/** Helper to build an authentic tropical vertical-bamboo/timber thatched hut (`z13-karamja-general.png`). */
function buildTropicalHut(
  wb: WorldBuilder,
  opts: {
    name: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    door: { x: number; z: number; edge: 'N' | 'S' | 'E' | 'W' };
    props?: Parameters<WorldBuilder['buildCompositeStructure']>[0]['props'];
  }
): number {
  return wb.buildCompositeStructure({
    name: opts.name,
    wallKind: 'wall_log_horizontal',
    buildingStyle: 'log_cabin',
    roofStyle: 'thatch_gable',
    roofColor: '#7A5428',
    wallColor: '#B8985C',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: opts.minX, maxX: opts.maxX, minZ: opts.minZ, maxZ: opts.maxZ }],
        floorOverlay: TileOverlay.TIMBER_PLANK,
      },
    ],
    doors: [{ plane: 0, x: opts.door.x, z: opts.door.z, edge: opts.door.edge, kind: 'door_wood' }],
    props: opts.props,
  });
}

/** Paints crisp authentic 2-tile wide island trails (never wide highway slabs!). */
function paintIslandTrail(wb: WorldBuilder, waypoints: readonly [number, number][]): void {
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
          wb.overlays[idx] = TileOverlay.DIRT_PATH;
          wb.overlayShapes[idx] = 1;
        }
      }
    }
  }
}

/** 1. Musa Point & Karamja Volcano (`x: 16..182, z: 838..918`, traced off `z13_crandor_karamja_grid.png`) */
function buildMusaPointAndVolcano(wb: WorldBuilder): void {
  // Carve clean open ocean water around BOTH sides of the North Charter Pier (`112..114, 848..870`) so NO green grass juts alongside the dock (`osrs.world` s02!)
  for (let z = 846; z <= 865; z++) {
    for (let x = 102; x <= 122; x++) {
      if (x >= 112 && x <= 114) continue;
      const idx = z * WORLD_SIZE + x;
      wb.underlays[idx] = TileUnderlay.WATER_BED;
      wb.overlays[idx] = TileOverlay.WATER_OCEAN;
      wb.overlayShapes[idx] = 1;
      wb.collision[idx] |= CollisionFlag.WATER;
      wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
    }
  }
  // Sweep curved golden sandy beaches behind the North Pier (`z=866..873`) & East Fishing Pier (`x=154..165`) matching `osrs.world` s02!
  for (let z = 866; z <= 875; z++) {
    for (let x = 94; x <= 140; x++) {
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & CollisionFlag.WATER) continue;
      const curve = 872 + Math.sin((x - 94) * 0.14) * 2.2;
      if (z <= curve) wb.underlays[idx] = TileUnderlay.SAND_DESERT;
    }
  }
  for (let z = 878; z <= 905; z++) {
    for (let x = 154; x <= 165; x++) {
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & CollisionFlag.WATER) continue;
      const curve = 157 + Math.cos((z - 890) * 0.16) * 2.2;
      if (x >= curve) wb.underlays[idx] = TileUnderlay.SAND_DESERT;
    }
  }

  // Wave 10 Musa Point +2.4m Jungle Terrace stepping smoothly down to golden shore & piers + West jungle foothills (`w10_09`!)
  wb.sculptPlateau(76, 872, 152, 914, 2.4, { apron: 6, mode: 'max' });
  wb.sculptHill(84, 888, 18, 20, 3.2, { mode: 'max' });
  wb.setBuildingTerrace(108, 892, 145, 904, 2.4, 4);

  // Crisp 2-tile golden-ochre island paths linking North Charter Pier -> Town Huts -> Banana Plantation -> East Fishing Pier -> Volcano!
  paintIslandTrail(wb, [[113, 870], [113, 890], [120, 895], [148, 898], [166, 901]]);
  paintIslandTrail(wb, [[110, 894], [92, 886], [76, 880], [54, 876]]);

  // A. North Port Sarim Charter Pier (`x: 112..114, z: 848..870` = crisp 3-tile OSRS jetty!) — Ship 100% over WATER at (106, 853)!
  buildWoodenPier(wb, 112, 848, 114, 870);
  wb.addProp({
    modelId: 'sailing_ship',
    category: 'ship_charter',
    name: 'Karamja Charter Ship',
    examine: 'Sail back north across the bay to Port Sarim (30 gp fare).',
    x: 106,
    z: 853,
    rotation: 0,
    width: 3,
    depth: 5,
    solid: true,
    actions: ['Board', 'Cross-gangplank', 'Examine'],
    transition: {
      kind: 'ship_charter',
      fromPlane: 0,
      fromX: 112,
      fromZ: 855,
      portalDest: KARAMJA_CRANDOR_CORSAIR_PORTALS.portSarimKaramjaPier,
      tollCostGp: 30,
    },
  });
  // Interactive gangplank boarding bollard right on the pier edge so players can click directly from the dock!
  wb.addProp({
    modelId: 'dock_bollard',
    category: 'ship_charter',
    name: 'Ship Gangplank',
    examine: 'Board the charter vessel bound for Port Sarim.',
    x: 112,
    z: 855,
    solid: false,
    actions: ['Cross', 'Board', 'Examine'],
    transition: {
      kind: 'ship_charter',
      fromPlane: 0,
      fromX: 112,
      fromZ: 855,
      portalDest: KARAMJA_CRANDOR_CORSAIR_PORTALS.portSarimKaramjaPier,
      tollCostGp: 30,
    },
  });
  wb.addProp({ modelId: 'dock_bollard', category: 'scenery', name: 'Dock bollard', examine: 'Thick hemp mooring rope coiled around timber.', x: 114, z: 850, solid: true });
  wb.addProp({ modelId: 'dock_bollard', category: 'scenery', name: 'Dock bollard', examine: 'Weathered pier piling.', x: 114, z: 862, solid: true });
  wb.addProp({ modelId: 'fishing_crates', category: 'scenery', name: 'Cargo crates', examine: 'Rum barrels and banana shipments bound for Port Sarim.', x: 114, z: 866, solid: true });
  wb.addProp({ modelId: 'anchor_iron', category: 'scenery', name: 'Ship anchor', examine: 'Rusted sea anchor.', x: 112, z: 868, solid: true });

  // B. East Musa Point Lobster / Tuna / Swordfish Fishing Pier (`x: 166..168, z: 882..904` = crisp 3-tile OSRS pier!)
  buildWoodenPier(wb, 166, 882, 168, 904);
  wb.addProp({ modelId: 'dock_bollard', category: 'scenery', name: 'Pier piling', examine: 'Salt-bleached oak mooring post.', x: 166, z: 883, solid: true });
  wb.addProp({ modelId: 'dock_bollard', category: 'scenery', name: 'Pier piling', examine: 'Salt-bleached oak mooring post.', x: 168, z: 883, solid: true });
  wb.addProp({ modelId: 'fishing_crates', category: 'scenery', name: 'Lobster pots & crates', examine: 'Stacked wooden lobster cages.', x: 168, z: 896, solid: true });
  wb.addProp({ modelId: 'signpost', category: 'scenery', name: 'Pier Sign', examine: 'Musa Point Fishing Pier — Finest Lobsters, Tuna & Swordfish in F2P!', x: 164, z: 902, solid: true });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Fishing spot', examine: 'Catch Lobsters (Cage) or Tuna & Swordfish (Harpoon)!', x: 165, z: 886, solid: false, actions: ['Cage', 'Harpoon', 'Examine'], resourceType: 'cage' });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Fishing spot', examine: 'Catch Lobsters (Cage) or Tuna & Swordfish (Harpoon)!', x: 169, z: 888, solid: false, actions: ['Cage', 'Harpoon', 'Examine'], resourceType: 'cage' });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Fishing spot', examine: 'Catch Shrimps, Anchovies, Sardines & Herring!', x: 165, z: 894, solid: false, actions: ['Net', 'Bait', 'Examine'], resourceType: 'net' });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Fishing spot', examine: 'Catch Lobsters (Cage) or Tuna & Swordfish (Harpoon)!', x: 167, z: 881, solid: false, actions: ['Cage', 'Harpoon', 'Examine'], resourceType: 'cage' });

  // C. ALL 3 Cozy Authentic 7x6 Bamboo/Thatch Musa Point Buildings (matched to z13 scale!)
  // 1. The Dead Man's Chest Pub (`110..116, 893..898`) — Zambo selling Karamjan Rum!
  buildTropicalHut(wb, {
    name: "Dead Man's Chest",
    minX: 110, maxX: 116, minZ: 893, maxZ: 898,
    door: { x: 113, z: 893, edge: 'N' },
    props: [
      { modelId: 'bar_counter', category: 'scenery', name: "Zambo's Bar", examine: 'Finest Karamjan Rum (30 gp a bottle!).', x: 111, z: 897, width: 2, depth: 1, solid: true },
      { modelId: 'beer_keg', category: 'scenery', name: 'Karamjan Rum Cask', examine: 'Potent tropical rum.', x: 115, z: 897, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Tavern table', examine: 'Scarred by pirate daggers.', x: 115, z: 895, solid: true },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_inn', category: 'scenery', name: "Dead Man's Chest Sign", examine: 'Swinging wooden skull-and-tankard signboard.', x: 111, z: 892, solid: false });

  // 2. Karamja General Store (`124..130, 898..903`)
  buildTropicalHut(wb, {
    name: 'Karamja General Store',
    minX: 124, maxX: 130, minZ: 898, maxZ: 903,
    door: { x: 127, z: 898, edge: 'N' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'General Store counter', examine: 'Slatted tropical wood counter.', x: 126, z: 901, width: 2, depth: 1, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Bamboo shelves', examine: 'Fishing bait, pots, ropes and tinderboxes.', x: 125, z: 902, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Salt barrel', examine: 'For preserving Musa Point fish.', x: 129, z: 902, solid: true },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_general', category: 'scenery', name: 'General Store Sign', examine: 'Karamja General Store.', x: 125, z: 897, solid: false });

  // 3. Luthas's Plantation House (`137..143, 897..902`) + Iconic Banana Packing Crate outside!
  buildTropicalHut(wb, {
    name: "Luthas's Plantation House",
    minX: 137, maxX: 143, minZ: 897, maxZ: 902,
    door: { x: 140, z: 897, edge: 'N' },
    props: [
      { modelId: 'study_desk_scrolls', category: 'scenery', name: 'Plantation Ledger Desk', examine: 'Tracks banana crate exports to Wydin in Port Sarim.', x: 138, z: 900, solid: true },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Plantation cot', examine: 'Simple bamboo-framed bed.', x: 141, z: 901, width: 2, depth: 1, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Empty shipping crates', examine: 'Ready for packing ripe bananas.', x: 138, z: 898, solid: true },
    ],
  });
  wb.addProp({
    modelId: 'banana_crate', category: 'scenery', name: 'Banana Crate',
    examine: 'Fill with 10 Karamjan bananas for Luthas — or stash a bottle of Karamjan Rum inside!',
    x: 142, z: 896, solid: true, actions: ['Fill', 'Search', 'Examine'], questTag: 'luthas_banana_crate',
  });

  // D. Organic Lush Musa Point Banana Plantation (`120..156, 872..892`) — Soft borders + dense clustered banana palms (NO rigid box!)
  wb.buildCityWallPolyline(0, [[120, 892], [154, 892]], 'wall_fence', { gates: [{ x: 138, z: 892, kind: 'gate_wood' }] });
  wb.buildCityWallPolyline(0, [[120, 874], [120, 892]], 'wall_fence');
  const bananaCoords: [number, number][] = [];
  for (let bz = 874; bz <= 890; bz += 3) {
    for (let bx = 122; bx <= 154; bx += 4) {
      const jitterX = ((bx * 7 + bz * 3) % 3) - 1;
      const jitterZ = ((bx * 5 + bz * 11) % 3) - 1;
      bananaCoords.push([bx + jitterX, bz + jitterZ]);
    }
  }
  wb.addTreeGrove(bananaCoords.map(([x, z]) => ({ x, z, kind: 'banana' })));

  // Lush Tropical Palms, Jungle Trees & Giant Ferns across Musa Point (ZERO European wildflowers!)
  wb.addTreeGrove([
    { x: 96, z: 874, kind: 'palm' }, { x: 104, z: 882, kind: 'palm' }, { x: 98, z: 896, kind: 'palm' },
    { x: 102, z: 904, kind: 'palm' }, { x: 120, z: 906, kind: 'palm' }, { x: 134, z: 907, kind: 'palm' },
    { x: 150, z: 904, kind: 'palm' }, { x: 158, z: 896, kind: 'palm' }, { x: 86, z: 892, kind: 'palm' },
    { x: 88, z: 874, kind: 'palm' }, { x: 148, z: 868, kind: 'palm' }, { x: 132, z: 868, kind: 'palm' },
    { x: 82, z: 864, kind: 'palm' }, { x: 76, z: 872, kind: 'palm' }, { x: 74, z: 894, kind: 'palm' },
    { x: 82, z: 904, kind: 'palm' }, { x: 92, z: 906, kind: 'palm' }, { x: 108, z: 874, kind: 'palm' },
    { x: 124, z: 869, kind: 'palm' }, { x: 142, z: 870, kind: 'palm' }, { x: 158, z: 882, kind: 'palm' },
  ]);
  for (const [fx, fz] of [
    [94, 882], [104, 892], [118, 898], [134, 894], [150, 894], [84, 878], [78, 892], [90, 902], [158, 902],
  ]) {
    wb.addProp({ modelId: 'jungle_fern_giant', category: 'scenery', name: 'Tropical fern', examine: 'Lush Karamjan jungle foliage.', x: fx, z: fz, solid: false });
  }

  // E. Jagged Spiderweb-Lava Karamja Volcano (`x: 20..82, z: 842..910`) + Dungeon Rope at `(54, 875)`!
  // Paint full blackened volcanic ash cone covering the entire mountain (`r ~ 22`, tapering cleanly into dirt -> jungle — ZERO green grass touching lava, matches osrs.world s01!)
  for (let z = 844; z <= 904; z++) {
    for (let x = 24; x <= 80; x++) {
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & CollisionFlag.WATER) continue;
      const d = Math.hypot((x - 52) / 23, (z - 874) / 21) + Math.sin(x * 0.23) * 0.07 + Math.cos(z * 0.27) * 0.07;
      if (d < 0.88) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        if (wb.overlays[idx] !== TileOverlay.LAVA) wb.overlays[idx] = TileOverlay.NONE;
      } else if (d < 1.04) {
        wb.underlays[idx] = TileUnderlay.DIRT_EARTH;
      }
    }
  }
  // Wave 10 Towering +8.8m Karamja Volcano rust-brown & blackened caldera cone over +2.4m jungle terrace (`w10_10`!)
  wb.sculptHill(52, 874, 31, 31, 8.8, { mode: 'max', flatTopRatio: 0.44, falloff: 'steep' });
  wb.sculptHill(52, 874, 10, 9, 5.2, { mode: 'set', flatTopRatio: 0.45, falloff: 'steep' });
  const paintLavaVein = (pts: readonly [number, number][], radius = 1.4) => {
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
            if (Math.hypot(tx - 54, tz - 875) < 4.5) continue; // Keep crater rope entrance safe & walkable!
            const idx = tz * WORLD_SIZE + tx;
            if (wb.collision[idx] & CollisionFlag.WATER) continue;
            wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
            wb.overlays[idx] = TileOverlay.LAVA;
            wb.overlayShapes[idx] = 1;
            wb.collision[idx] |= CollisionFlag.UNWALKABLE;
          }
        }
      }
    }
  };
  // Branching spiderweb lava arms radiating N, W, SW, E around the Karamja Volcano crater rim!
  paintLavaVein([[46, 850], [45, 860], [49, 866], [42, 870], [42, 882], [38, 888]], 1.4);
  paintLavaVein([[49, 866], [58, 868], [67, 871], [72, 868]], 1.3);
  paintLavaVein([[42, 876], [48, 882], [58, 881], [63, 876]], 1.2);
  paintLavaVein([[45, 860], [50, 855]], 1.1);
  // Ensure crisp 2-tile walkable summit rim trail + basalt rock causeway directly to BOTH the volcano rope `(54, 875)` & TzHaar Fight Cave Rift `(66, 882)`!
  paintIslandTrail(wb, [[82, 884], [68, 880], [54, 875]]);
  // Clear a crisp 2-tile walkable volcanic basalt bridge across the SE lava loop so players walk cleanly from Musa Point -> Fight Cave -> Volcano Rope!
  for (let s = 0; s <= 14; s++) {
    const cx = Math.round(64 + ((54 - 64) * s) / 14);
    const cz = Math.round(880 + ((875 - 880) * s) / 14);
    for (let dz = 0; dz <= 1; dz++) {
      for (let dx = 0; dx <= 1; dx++) {
        const idx = (cz + dz) * WORLD_SIZE + (cx + dx);
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.CAVE_FLOOR;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] &= ~CollisionFlag.UNWALKABLE;
      }
    }
  }
  wb.fillRect(0, 52, 873, 56, 877, TileUnderlay.VOLCANO_ROCK, TileOverlay.CAVE_FLOOR, true);
  wb.fillRect(0, 63, 879, 69, 884, TileUnderlay.VOLCANO_ROCK, TileOverlay.CAVE_FLOOR, true);
  // Frame the Volcano Dungeon descent ladder against a dark volcanic basalt rim so it NEVER stands freestanding in midair!
  wb.addWall(0, 54, 875, 'N', 'wall_cavern', 0);
  wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Volcanic Crater Rim', examine: 'Jagged basalt spire framing the volcano dungeon shaft.', x: 53, z: 874, solid: true });
  wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Volcanic Crater Rim', examine: 'Dark obsidian stones bracing the descent shaft.', x: 54, z: 874, solid: true });
  wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Volcanic Crater Rim', examine: 'Jagged basalt spire framing the volcano dungeon shaft.', x: 55, z: 874, solid: true });
  wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Scorched crater stones', examine: 'Cracked volcanic stone lining the shaft.', x: 53, z: 875, solid: true });
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Volcano Dungeon Rocks',
    examine: 'Descend down a rope into the fiery Karamja Volcano Dungeon!',
    x: KARAMJA_CRANDOR_CORSAIR_PORTALS.karamjaVolcanoRope.x,
    z: KARAMJA_CRANDOR_CORSAIR_PORTALS.karamjaVolcanoRope.z,
    solid: true,
    actions: ['Climb-down', 'Examine'],
    transition: {
      kind: 'ladder_down',
      fromPlane: 0,
      fromX: KARAMJA_CRANDOR_CORSAIR_PORTALS.karamjaVolcanoRope.x,
      fromZ: KARAMJA_CRANDOR_CORSAIR_PORTALS.karamjaVolcanoRope.z,
      downDest: DUNGEON_PORTALS.karamjaVolcano.entry,
    },
  });
  wb.addProp({
    modelId: 'tzhaar_lava_vent',
    category: 'portal',
    name: 'TzHaar Fight Cave Entrance',
    examine: 'Enter the volcanic obsidian caldera of TzTok-Jad (Level 702) and the TzHaar Obsidian Shop!',
    x: KARAMJA_CRANDOR_CORSAIR_PORTALS.tzhaarFightCaveEntrance.x,
    z: KARAMJA_CRANDOR_CORSAIR_PORTALS.tzhaarFightCaveEntrance.z,
    width: 2,
    depth: 2,
    solid: true,
    actions: ['Enter', 'Examine'],
    questTag: 'tzhaar_fight_cave_entrance',
    transition: {
      kind: 'portal',
      fromPlane: 0,
      fromX: KARAMJA_CRANDOR_CORSAIR_PORTALS.tzhaarFightCaveEntrance.x,
      fromZ: KARAMJA_CRANDOR_CORSAIR_PORTALS.tzhaarFightCaveEntrance.z,
      portalDest: DUNGEON_PORTALS.tzhaarFightCave.entry,
    },
  });
  for (const [vx, vz] of [[42, 862], [44, 880], [64, 872], [38, 872], [50, 858]]) {
    wb.addProp({ modelId: 'volcano_crater_vent', category: 'scenery', name: 'Volcanic fissure', examine: 'Glows with molten Karamjan magma.', x: vx, z: vz, solid: true });
  }
  for (const [bx, bz] of [[32, 854], [62, 858], [68, 886], [34, 894], [52, 896], [28, 874]]) {
    wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Obsidian crag', examine: 'Jagged volcanic basalt.', x: bx, z: bz, solid: true });
  }
}

/** 2. Crandor Island (`x: 16..76, z: 724..815`, traced off `z13_crandor_karamja_grid.png`) — Scorched Charcoal Volcanic Ridge + Shipwrecked Lady Lumbridge! */
function buildCrandorIsland(wb: WorldBuilder): void {
  // Paint dramatic scorched blackened volcanic ridge across Crandor's interior AND dry up any stray tiny 2x2 inland puddle (`osrs.world` s11!)
  for (let z = 732; z <= 804; z++) {
    for (let x = 22; x <= 66; x++) {
      const idx = z * WORLD_SIZE + x;
      const dInner = Math.hypot((x - 44) / 18, (z - 766) / 28) + Math.sin(x * 0.25) * 0.06 + Math.cos(z * 0.21) * 0.06;
      if (dInner < 0.92) {
        wb.underlays[idx] = TileUnderlay.VOLCANO_ROCK;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.overlayShapes[idx] = 0;
        wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE);
      } else if (!(wb.collision[idx] & CollisionFlag.WATER) && dInner < 1.15) {
        wb.underlays[idx] = TileUnderlay.SAND_DESERT;
      }
    }
  }
  // Wave 10 Crandor 2-Tier Volcanic Island: +3.4m ruined-city terrace -> +7.2m scorched crater rim plunging to +3.6m summit pit (`w10_11`!)
  wb.sculptPlateau(22, 738, 66, 796, 3.4, { apron: 4, mode: 'max', falloff: 'steep' });
  wb.sculptHill(44, 762, 20, 24, 7.2, { mode: 'max', flatTopRatio: 0.48, falloff: 'steep' });
  wb.sculptHill(44, 762, 8, 8, 3.6, { mode: 'set', flatTopRatio: 0.4, falloff: 'steep' });
  paintIslandTrail(wb, [[50, 800], [44, 788], [38, 778], [46, 764], [48, 744]]);

  // Crandor Dungeon Hole / Rope at `(37, 777)` backed by dark basalt crater rim (ZERO flat grey 8x8 flagstone square & ZERO freestanding ladder!)
  wb.addWall(0, 37, 777, 'N', 'wall_cavern', 0);
  wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Crandor Crater Rim', examine: 'Scorched basalt spire bracing the cave descent.', x: 36, z: 776, solid: true });
  wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Crandor Crater Rim', examine: 'Charred volcanic stones behind the cave hole.', x: 37, z: 776, solid: true });
  wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Crandor Crater Rim', examine: 'Scorched basalt spire bracing the cave descent.', x: 38, z: 776, solid: true });
  wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Shattered volcanic rock', examine: 'Cracked obsidian stones lining the descent hole.', x: 36, z: 777, solid: true });
  wb.addProp({
    modelId: 'ladder',
    category: 'ladder',
    name: 'Crandor Cave Hole',
    examine: "Descends into the Crandor tunnels leading to Elvarg's fiery volcanic lair!",
    x: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorDungeonHole.x,
    z: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorDungeonHole.z,
    solid: true,
    actions: ['Climb-down', 'Examine'],
    transition: {
      kind: 'ladder_down',
      fromPlane: 0,
      fromX: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorDungeonHole.x,
      fromZ: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorDungeonHole.z,
      downDest: DUNGEON_PORTALS.crandorCavern.entry,
    },
  });

  // Beached Shipwrecked `Lady Lumbridge` crashed onto the rocky southern cove shore `(52, 804)` — ZERO wooden pier!
  wb.addProp({
    modelId: 'sailing_ship',
    category: 'scenery',
    name: 'Wreck of the Lady Lumbridge',
    examine: 'Smashed onto Crandor\'s jagged southern rocks by Elvarg\'s dragonfire!',
    x: 52,
    z: 804,
    rotation: 1,
    width: 4,
    depth: 3,
    solid: true,
    actions: ['Inspect', 'Examine'],
    questTag: 'lady_lumbridge_wreck',
  });
  wb.addProp({ modelId: 'anchor_iron', category: 'scenery', name: 'Shattered anchor', examine: 'Snapped iron anchor from the Lady Lumbridge.', x: 49, z: 802, solid: true });
  wb.addProp({ modelId: 'crate', category: 'scenery', name: 'Splintered cargo', examine: 'Washed ashore from the wreck.', x: 50, z: 800, solid: true });
  wb.addProp({ modelId: 'barrel', category: 'scenery', name: 'Broken cask', examine: 'Smells of brine and singed oak.', x: 48, z: 804, solid: true });

  // Cracked Stone Ruins of Destroyed Crandor City (broken low walls + scattered cracked flagstones — NO solid boxes on ruined Crandor!)
  for (const [fx, fz] of [[41, 747], [43, 748], [45, 750], [53, 755], [56, 757], [55, 760], [35, 762], [37, 766], [39, 767]]) {
    wb.overlays[fz * WORLD_SIZE + fx] = TileOverlay.COBBLESTONE;
    wb.overlayShapes[fz * WORLD_SIZE + fx] = 1;
  }
  wb.buildCityWallPolyline(0, [[40, 746], [46, 746], [46, 751]], 'wall_low_stone');
  wb.buildCityWallPolyline(0, [[52, 754], [58, 754], [58, 760]], 'wall_low_stone');
  wb.buildCityWallPolyline(0, [[34, 760], [34, 767], [39, 767]], 'wall_low_stone');
  for (const [px, pz] of [[42, 750], [55, 758], [46, 762], [38, 764], [48, 740]]) {
    wb.addProp({ modelId: 'pillar_stone', category: 'scenery', name: 'Cracked Crandor column', examine: 'Scorched ruins of the once-prosperous island of Crandor.', x: px, z: pz, solid: true });
  }
  for (const [tx, tz] of [[42, 756], [44, 758], [50, 752]]) {
    wb.addProp({ modelId: 'tombstone', category: 'scenery', name: 'Crandor memorial', examine: 'In memory of the fallen citizens of Crandor.', x: tx, z: tz, solid: true });
  }

  // Authentic Crandor Mining Site (7 Coal, 3 Gold, 3 Mithril, 3 Adamantite!)
  const crandorOres: [IslandOre, number, number][] = [
    ['coal', 34, 736], ['coal', 37, 738], ['coal', 40, 735], ['coal', 44, 734], ['coal', 60, 746], ['coal', 62, 750], ['coal', 60, 754],
    ['gold', 30, 754], ['gold', 32, 758], ['gold', 30, 762],
    ['mithril', 28, 782], ['mithril', 30, 786], ['mithril', 32, 790],
    ['adamant', 26, 774], ['adamant', 28, 776], ['adamant', 62, 764],
  ];
  for (const [ore, rx, rz] of crandorOres) placeIslandOre(wb, ore, rx, rz);

  // Dense Scorched Crandor Ruins, Volcanic Crags, Fallen Bones & Deadwood (ZERO flowers!)
  wb.addTreeGrove([
    { x: 36, z: 744, kind: 'dead_morytania' }, { x: 52, z: 740, kind: 'dead' },
    { x: 60, z: 770, kind: 'dead_morytania' }, { x: 42, z: 794, kind: 'dead' },
    { x: 30, z: 794, kind: 'dead_morytania' }, { x: 58, z: 786, kind: 'dead' },
    { x: 32, z: 748, kind: 'dead' }, { x: 56, z: 744, kind: 'dead_morytania' },
  ]);
  const crandorCrags: [number, number][] = [[48, 732], [26, 766], [58, 774], [38, 798], [58, 796], [26, 748], [60, 744], [28, 786], [58, 784]];
  for (let i = 0; i < crandorCrags.length; i++) {
    const [bx, bz] = crandorCrags[i];
    wb.addProp({
      modelId: i % 2 === 0 ? 'stalagmite_cluster' : 'dungeon_rubble',
      category: 'scenery',
      name: 'Scorched volcanic outcrop',
      examine: 'Blackened grassless basalt crag scarred by dragonfire.',
      x: bx,
      z: bz,
      solid: true,
    });
  }
  // Scorched Crandor ruin pillars & rubble (ZERO green-moss-capped arches on dragonfire-scorched Crandor!)
  const crandorRuins: [number, number][] = [[42, 746], [54, 754], [36, 762]];
  for (let i = 0; i < crandorRuins.length; i++) {
    const [ax, az] = crandorRuins[i];
    wb.addProp({
      modelId: i % 2 === 0 ? 'pillar_stone' : 'dungeon_rubble',
      category: 'scenery',
      name: 'Shattered Crandor Ruin',
      examine: 'Dragonfire-blackened remains of once-grand Crandor.',
      x: ax,
      z: az,
      solid: true,
    });
  }
  for (const [rx, rz] of [[44, 752], [52, 762], [38, 770], [48, 786]]) {
    wb.addProp({ modelId: 'dungeon_rubble', category: 'scenery', name: 'Dragonfire rubble', examine: 'Charred stone blocks from Crandor city.', x: rx, z: rz, solid: true });
  }
  for (const [bx, bz] of [[44, 776], [50, 778], [40, 786], [54, 790]]) {
    wb.addProp({ modelId: 'bone_pile', category: 'scenery', name: 'Charred bones', examine: 'Remains of Elvarg\'s victims.', x: bx, z: bz, solid: false });
  }
}

/** 3. Authentic F2P Corsair Cove (`x: 20..110, z: 952..1014`) — Hand-carved organic peninsula + harbor bay + dungeon entrance! */
function buildCorsairCove(wb: WorldBuilder): void {
  // Carve organic curved peninsula wrapping an eastern deep-water harbor bay (`x: 82..108, z: 966..1000`)!
  for (let z = 954; z <= 1012; z++) {
    for (let x = 22; x <= 108; x++) {
      // Main western & southern island crescent
      const dMain = Math.hypot((x - 56) / 34, (z - 984) / 26);
      const dNorthArm = Math.hypot((x - 74) / 24, (z - 962) / 9);
      const dSouthArm = Math.hypot((x - 78) / 24, (z - 1004) / 8);
      const dHarborBay = Math.hypot((x - 95) / 18, (z - 982) / 15);
      const wobble = Math.sin(x * 0.19) * 0.06 + Math.cos(z * 0.23) * 0.06;
      const onLand = (dMain + wobble < 1.0 || dNorthArm + wobble < 1.0 || dSouthArm + wobble < 1.0) && dHarborBay > 0.92;
      const idx = z * WORLD_SIZE + x;
      if (onLand) {
        const edgeDist = Math.max(1.0 - dMain, 1.0 - dNorthArm, 1.0 - dSouthArm);
        wb.underlays[idx] =
          x < 46 && z < 982
            ? TileUnderlay.MOUNTAIN_ROCK
            : edgeDist < 0.14 || dHarborBay < 1.12
              ? TileUnderlay.SAND_DESERT
              : TileUnderlay.JUNGLE_GRASS;
        wb.overlays[idx] = TileOverlay.NONE;
        wb.overlayShapes[idx] = 0;
        wb.collision[idx] &= ~(CollisionFlag.WATER | CollisionFlag.UNWALKABLE);
      } else {
        wb.underlays[idx] = TileUnderlay.WATER_BED;
        wb.overlays[idx] = TileOverlay.WATER_OCEAN;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] |= CollisionFlag.WATER;
      }
    }
  }

  // Wave 10 Corsair Cove: Low +0.5..+1.2m sandy harbor cove backed by sheer +4.2m grey-rock amphitheatre cliff -> +4.6m jungle plateau (`w10_12`!)
  wb.sculptPlateau(64, 968, 77, 994, 1.2, { apron: 4, mode: 'max' });
  wb.sculptPlateau(24, 956, 56, 1006, 4.2, { apron: 4, mode: 'max', falloff: 'steep' });
  wb.sculptHill(38, 976, 14, 16, 0.5, { mode: 'add' });
  wb.setBuildingTerrace(34, 992, 42, 1000, 4.2, 3);
  wb.setBuildingTerrace(54, 985, 62, 993, 2.2, 3);
  wb.setBuildingTerrace(65, 968, 75, 995, 1.2, 3);

  // Winding crisp 2-tile ochre Corsair Cove village lanes
  paintIslandTrail(wb, [[80, 981], [68, 982], [56, 982], [44, 976], [40, 970]]);
  paintIslandTrail(wb, [[60, 982], [50, 994], [40, 996]]);

  // Corsair Cove Wooden Harbor Pier (`78..93, 980..982` = crisp 3-tile pier!) + Mythic Charter Ship 100% over WATER at `(95, 974)`!
  buildWoodenPier(wb, 78, 980, 93, 982);
  wb.addProp({
    modelId: 'sailing_ship',
    category: 'ship_charter',
    name: 'The Corsair Charter Ship',
    examine: "Captain Tock's stout F2P vessel — sail back to Port Sarim / Rimmington!",
    x: 95,
    z: 974,
    rotation: 0,
    width: 3,
    depth: 5,
    solid: true,
    actions: ['Board', 'Cross-gangplank', 'Examine'],
    transition: {
      kind: 'ship_charter',
      fromPlane: 0,
      fromX: 92,
      fromZ: 980,
      portalDest: KARAMJA_CRANDOR_CORSAIR_PORTALS.portSarimCorsairPier,
    },
  });
  wb.addProp({
    modelId: 'dock_bollard',
    category: 'ship_charter',
    name: 'Corsair Gangplank',
    examine: 'Sail back to Port Sarim.',
    x: 92,
    z: 980,
    solid: false,
    actions: ['Cross', 'Board', 'Examine'],
    transition: {
      kind: 'ship_charter',
      fromPlane: 0,
      fromX: 92,
      fromZ: 980,
      portalDest: KARAMJA_CRANDOR_CORSAIR_PORTALS.portSarimCorsairPier,
    },
  });
  wb.addProp({ modelId: 'dock_bollard', category: 'scenery', name: 'Mooring post', examine: 'Sturdy timber bollard.', x: 84, z: 980, solid: true });
  wb.addProp({ modelId: 'fishing_crates', category: 'scenery', name: 'Corsair cargo', examine: 'Crates of Feldip spices and rum.', x: 82, z: 982, solid: true });
  wb.addProp({ modelId: 'anchor_iron', category: 'scenery', name: 'Iron anchor', examine: 'Heavy corsair ship anchor.', x: 78, z: 980, solid: true });

  // 1. Cozy Corsair Cove Bank (`66..73, 969..975`)
  buildTropicalHut(wb, {
    name: 'Corsair Cove Bank',
    minX: 66, maxX: 73, minZ: 969, maxZ: 975,
    door: { x: 69, z: 975, edge: 'S' },
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Corsair Cove Bank.', x: 68, z: 971, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Corsair Cove Bank.', x: 70, z: 971, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Corsair Cove Bank.', x: 72, z: 971, solid: true, actions: ['Bank', 'Examine'] },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Harbor bank lantern', examine: 'Warm brass candelabrum.', x: 67, z: 973, solid: true },
      { modelId: 'crate', category: 'scenery', name: 'Gold bullion chest', examine: 'Secured Corsair deposits.', x: 72, z: 973, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Woven mat', examine: 'Seagrass carpet.', x: 70, z: 973, solid: false },
    ],
  });

  // 2. Cozy Corsair Cove General Store (`55..61, 986..992`)
  buildTropicalHut(wb, {
    name: 'Corsair Cove General Store',
    minX: 55, maxX: 61, minZ: 986, maxZ: 992,
    door: { x: 58, z: 986, edge: 'N' },
    props: [
      { modelId: 'shop_counter_wood', category: 'scenery', name: 'Corsair Store Counter', examine: 'Supplies for seafarers and dungeon delvers.', x: 57, z: 989, width: 2, depth: 1, solid: true },
      { modelId: 'shop_shelves_stocked', category: 'scenery', name: 'Store shelves', examine: 'Ropes, lobster pots, axes and pickaxes.', x: 56, z: 991, solid: true },
      { modelId: 'barrel', category: 'scenery', name: 'Provision barrel', examine: 'Salted provisions.', x: 60, z: 991, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Store candelabrum', examine: 'Lights the shop counter.', x: 60, z: 988, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Seagrass mat', examine: 'Sand-dusted shop rug.', x: 58, z: 988, solid: false },
    ],
  });

  // 3. Cozy Captain Tock's Wharf Tavern (`67..74, 988..994`)
  buildTropicalHut(wb, {
    name: "Captain Tock's Tavern",
    minX: 67, maxX: 74, minZ: 988, maxZ: 994,
    door: { x: 70, z: 988, edge: 'N' },
    props: [
      { modelId: 'bar_counter', category: 'scenery', name: 'Corsair Bar', examine: 'Rum and sea shanties.', x: 69, z: 992, width: 2, depth: 1, solid: true },
      { modelId: 'beer_keg', category: 'scenery', name: 'Grog keg', examine: 'Brimming with spiced grog.', x: 68, z: 993, solid: true },
      { modelId: 'table', category: 'scenery', name: 'Crew table', examine: 'Charts of the southern seas.', x: 73, z: 990, solid: true },
      { modelId: 'candelabra_stand', category: 'scenery', name: 'Tavern candelabra', examine: 'Warm candlelight for sailors.', x: 73, z: 993, solid: true },
      { modelId: 'rug_woven_oval', category: 'scenery', name: 'Tavern mat', examine: 'Stained with rum and salt.', x: 70, z: 990, solid: false },
    ],
  });

  // 4. Cozy Ithoi the Navigator's Hut (`35..41, 993..999` — The Corsair Curse!)
  buildTropicalHut(wb, {
    name: "Ithoi's Hut",
    minX: 35, maxX: 41, minZ: 993, maxZ: 999,
    door: { x: 41, z: 996, edge: 'E' },
    props: [
      { modelId: 'study_desk_scrolls', category: 'scenery', name: "Ithoi's Navigation Desk", examine: 'Strange nautical charts and a spyglass.', x: 36, z: 995, solid: true },
      { modelId: 'bed_medieval', category: 'scenery', name: 'Hammock cot', examine: 'Smells of bitter herbs.', x: 36, z: 998, width: 2, depth: 1, solid: true },
      { modelId: 'bookcase', category: 'scenery', name: 'Curse lore shelf', examine: 'Weathered logs of the Corsair fleet.', x: 40, z: 994, solid: true },
    ],
  });

  // 5. Corsair Cove Dungeon Entrance (`(40, 970)`) -> Ogress Warriors & Ogress Shamans!
  wb.addProp({
    modelId: 'spiral_stairs',
    category: 'stairs',
    name: 'Corsair Cove Dungeon Entrance',
    examine: 'Descends into the sea caverns inhabited by Ogress Warriors & Shamans!',
    x: KARAMJA_CRANDOR_CORSAIR_PORTALS.corsairDungeonEntrance.x,
    z: KARAMJA_CRANDOR_CORSAIR_PORTALS.corsairDungeonEntrance.z,
    solid: true,
    actions: ['Enter', 'Climb-down', 'Examine'],
    transition: {
      kind: 'stairs_down',
      fromPlane: 0,
      fromX: KARAMJA_CRANDOR_CORSAIR_PORTALS.corsairDungeonEntrance.x,
      fromZ: KARAMJA_CRANDOR_CORSAIR_PORTALS.corsairDungeonEntrance.z,
      downDest: DUNGEON_PORTALS.corsairDungeon.entry,
    },
  });
  wb.addProp({ modelId: 'signpost', category: 'scenery', name: 'Dungeon Sign', examine: 'Corsair Cove Dungeon — Beware Ogress Warriors & Shamans!', x: 43, z: 971, solid: true });

  // 6. Corsair Cove Resource Area & Lush Tropical Jungle / Harbor Scenery (ferns, fallen logs, lanterns, rowboats, palms!)
  wb.addTreeGrove([
    { x: 30, z: 966, kind: 'oak' }, { x: 34, z: 962, kind: 'oak' },
    { x: 44, z: 960, kind: 'yew' }, { x: 52, z: 962, kind: 'yew' },
    { x: 76, z: 960, kind: 'palm' }, { x: 84, z: 962, kind: 'palm' },
    { x: 80, z: 1004, kind: 'palm' }, { x: 50, z: 1004, kind: 'palm' },
    { x: 64, z: 1002, kind: 'palm' }, { x: 48, z: 984, kind: 'dead' },
    { x: 60, z: 964, kind: 'palm' }, { x: 54, z: 974, kind: 'palm' },
    { x: 74, z: 998, kind: 'palm' }, { x: 42, z: 988, kind: 'palm' },
  ]);
  for (const [fx, fz] of [
    [62, 976], [52, 982], [62, 996], [46, 992], [72, 962],
    [86, 892], [96, 886], [102, 896], [118, 886], [148, 892], [154, 896], [78, 896], [90, 902],
  ]) {
    wb.addProp({ modelId: 'fern_clump', category: 'scenery', name: 'Tropical jungle fern', examine: 'Lush arching island fronds.', x: fx, z: fz, solid: false });
  }
  for (const [lx, lz] of [[84, 896], [96, 898], [46, 978], [58, 998]]) {
    wb.addProp({ modelId: 'fallen_log', category: 'scenery', name: 'Mossy jungle log', examine: 'Weathered tropical timber.', x: lx, z: lz, solid: true });
  }
  for (const [rx, rz] of [[32, 862], [68, 864], [30, 888], [34, 974]]) {
    wb.addProp({ modelId: 'stalagmite_cluster', category: 'scenery', name: 'Volcanic basalt outcrop', examine: 'Jagged coastal lava rock.', x: rx, z: rz, solid: true });
  }
  for (const [lx, lz] of [[116, 892], [134, 896], [156, 900], [64, 980], [76, 982], [54, 986]]) {
    wb.addProp({ modelId: 'lamp_post', category: 'scenery', name: 'Harbor lantern', examine: 'Guides ships into the bay.', x: lx, z: lz, solid: true });
  }
  for (const [bx, bz] of [[120, 890], [158, 898], [76, 976]]) {
    wb.addProp({ modelId: 'wooden_cart', category: 'scenery', name: 'Island cargo cart', examine: 'Hauls bananas, fish and rum.', x: bx, z: bz, width: 2, depth: 1, solid: true });
  }
  for (const [rx, rz] of [[118, 872], [152, 904], [80, 968], [80, 994]]) {
    wb.addProp({ modelId: 'rowboat', category: 'scenery', name: 'Moored coastal skiff', examine: 'Bobbing gently by the sandy cove.', x: rx, z: rz, solid: true });
  }
  for (const [cx, cz] of [[108, 874], [122, 876], [154, 892], [78, 964], [78, 996]]) {
    wb.addProp({ modelId: 'river_cattails', category: 'scenery', name: 'Coastal reeds', examine: 'Swaying in the salty ocean breeze.', x: cx, z: cz, solid: false });
  }
  placeIslandOre(wb, 'coal', 32, 976);
  placeIslandOre(wb, 'coal', 34, 979);
  placeIslandOre(wb, 'iron', 30, 982);
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Corsair Fishing Spot', examine: 'Lobsters, Tuna & Swordfish off Corsair Cove!', x: 86, z: 966, solid: false, actions: ['Cage', 'Harpoon', 'Examine'], resourceType: 'cage' });
  wb.addProp({ modelId: 'fishing_spot', category: 'fishing_spot', name: 'Corsair Fishing Spot', examine: 'Lobsters, Tuna & Swordfish!', x: 88, z: 998, solid: false, actions: ['Cage', 'Harpoon', 'Examine'], resourceType: 'cage' });
}

// === KARAMJA, CRANDOR & CORSAIR COVE NPC SPAWNS (Disjoint ID Range: 9001..9999) ===
let nextKccNpcId = 9001;
const kccSpawns: NpcSpawnDef[] = [];
function ksp(typeId: string, x: number, z: number, facing = 0): void {
  kccSpawns.push({ id: nextKccNpcId++, typeId, x, z, plane: 0, facing });
}

// Musa Point / Karamja Town & Docks
ksp('customs_officer', 113, 862, 0);
ksp('zambo', 113, 895, 128); // Zambo at Dead Man's Chest (karamja_wines / Karamjan Rum!)
ksp('shop_karamja_general', 127, 900, 128);
ksp('luthas', 140, 899, 128);
ksp('man', 118, 894, 0);
ksp('woman', 132, 894, 64);
// Perched & coastal Seagulls at Musa Point piers!
for (const [gx, gz] of [[113, 852], [113, 866], [167, 886], [167, 898]]) ksp('seagull', gx, gz);
// Karamja Volcano slopes & jungle monsters
for (const [sx, sz] of [[68, 866], [62, 884], [74, 886], [80, 874], [48, 892]]) ksp('scorpion', sx, sz);
for (const [sx, sz] of [[88, 896], [94, 888], [82, 900], [98, 904]]) ksp('giant_spider', sx, sz);
ksp('imp', 104, 888, 0); // Classic Karamja Imp for Imp Catcher!

// Crandor Island Monsters (Moss Giants, Lesser Demons, King Scorpions, Hobgoblins, Skeletons — Elvarg is underground!)
for (const [mx, mz] of [[44, 742], [54, 748], [38, 754]]) ksp('moss_giant', mx, mz);
for (const [lx, lz] of [[42, 766], [54, 770], [46, 782]]) ksp('lesser_demon', lx, lz);
for (const [sx, sz] of [[34, 768], [36, 788], [56, 788]]) ksp('scorpion', sx, sz);
for (const [hx, hz] of [[48, 758], [34, 746]]) ksp('hobgoblin', hx, hz);
for (const [kx, kz] of [[46, 792], [56, 760]]) ksp('skeleton', kx, kz);

// Corsair Cove Town, Bank, Tavern, Ithoi, Corsair Curse Crew & Docks
for (const bx of [68, 70, 72]) ksp('banker', bx, 970, 0);
ksp('shop_corsair_general', 58, 990, 128);
ksp('captain_tock', 70, 990, 128);
ksp('ithoi', 38, 996, 192);
ksp('arsen', 66, 977, 128); // Arsen the Thief outside Corsair Cove Bank (The Corsair Curse)
ksp('colin', 76, 981, 64); // Cabin Boy Colin keeping watch by the Corsair Harbor Pier (The Corsair Curse)
ksp('gnocci', 68, 986, 0); // Gnocci the Cook outside Captain Tock's Tavern (The Corsair Curse)
ksp('man', 64, 982, 0);
ksp('woman', 74, 982, 64);
ksp('seagull', 86, 981, 0);
ksp('seagull', 90, 981, 128);

const KCC_ZONES: readonly ZoneDef[] = [
  { id: 'crandor', name: 'Crandor Island', minX: 12, maxX: 82, minZ: 722, maxZ: 818, biome: 'wilderness', musicTrack: 'battle_fanfare', skyHex: '#524240', fogStart: 42, fogEnd: 108 },
  { id: 'karamja', name: 'Musa Point & Karamja', minX: 12, maxX: 190, minZ: 836, maxZ: 924, biome: 'tropical', musicTrack: 'sea_shanty', skyHex: '#6EC8F2', fogStart: 56, fogEnd: 140 },
  { id: 'corsair_cove', name: 'Corsair Cove', minX: 16, maxX: 114, minZ: 948, maxZ: 1018, biome: 'tropical', musicTrack: 'sea_shanty', skyHex: '#72C4EB', fogStart: 56, fogEnd: 140 },
];

export const karamjaCrandorCorsairRegion: RegionModule = {
  id: 'karamja_crandor_corsair',
  name: 'Karamja (Musa Point), Crandor Island & Corsair Cove',
  bounds: { minX: 12, maxX: 190, minZ: 722, maxZ: 1018 },
  npcSpawns: kccSpawns,
  zones: KCC_ZONES,
  build(wb: WorldBuilder): void {
    wb.markHandAuthored(12, 722, 190, 1018);

    buildMusaPointAndVolcano(wb);
    buildCrandorIsland(wb);
    buildCorsairCove(wb);
  },
};
