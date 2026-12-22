// Hand-Authored Region Module: Varrock, Grand Exchange, Lumber Yard, Silvarea, Paterdomus & Digsite
// Locked 1:1 Isotropic Reference Coordinate System (`REF_PX_PER_TILE = 2.10, REF_OFFSET_X = 12, REF_OFFSET_Z = 10`)
// Traced directly off `/tmp/osrs-refs/grid-crops/z06_ge_barbarian_varrockN.png` & `z07_varrock_digsite_east.png`.
// Wave 2B Proportion Pass: Cozy 5x5-7x7 OSRS shops/houses, notched L/U landmarks, crisp 2-3 tile roads & bridges,
// clustered woodland groves, and 100% synced `DUNGEON_PORTALS` & `ALTAR_PORTALS` from `shared/regions/dungeons.ts`!
// Disjoint Bounds: GE (360..436, 500..558), Varrock West/City/NE/SE (376..595, 484..694), East Misthalin (550..692, 502..706)
// (Cleanly excludes Cooks' Guild pocket 356..375, 559..585 & Champions' Guild 412..446, 666..705!)

import {
  BuildingRoofStyle,
  BuildingVisualStyle,
  CardinalDir,
  CollisionFlag,
  FULL_WALK_BLOCK,
  Plane,
  TileOverlay,
  TileOverlayId,
  TileRotation,
  TileUnderlay,
  TileUnderlayId,
  WallEdgeKind,
  WORLD_SIZE,
  ZoneDef,
} from '../types.js';
import { NpcSpawnDef } from '../npcs.js';
import { PlaneFootprintSpec, PropPlacementSpec, RegionModule, TreeSpec, WorldBuilder } from '../worldBuilder.js';
import { ALTAR_PORTALS, DUNGEON_PORTALS } from './dungeons.js';

/** Named Varrock & East Misthalin surface coordinates for server quests, teleports & dungeon return ladders */
export const VARROCK_ANCHORS = {
  varrockSquare: { x: 448, z: 591, plane: 0 as Plane },
  grandExchange: { x: 395, z: 534, plane: 0 as Plane },
  varrockPalace: { x: 450, z: 547, plane: 0 as Plane },
  palaceDrain: { x: 465, z: 521, plane: 0 as Plane },
  varrockWestBank: { x: 420, z: 584, plane: 0 as Plane },
  varrockEastBank: { x: 488, z: 602, plane: 0 as Plane },
  sewersManhole: { x: 468, z: 566, plane: 0 as Plane },
  brassKeyLadder: { x: 381, z: 569, plane: 0 as Plane },
  auburyRuneShop: { x: 476, z: 620, plane: 0 as Plane },
  earthAltarRuins: { x: 526, z: 548, plane: 0 as Plane },
  darkWizardsCircle: { x: 464, z: 662, plane: 0 as Plane },
  julietBalcony: { x: 383, z: 585, plane: 1 as Plane },
  gertrudeHouse: { x: 381, z: 614, plane: 0 as Plane },
  blueMoonInn: { x: 452, z: 616, plane: 0 as Plane },
  lumberYard: { x: 548, z: 520, plane: 0 as Plane },
  paterdomusTemple: { x: 661, z: 535, plane: 0 as Plane },
  barrowsCryptEntrance: { x: 686, z: 535, plane: 0 as Plane },
  slayerTowerGate: { x: 687, z: 527, plane: 0 as Plane },
  digsiteCenter: { x: 604, z: 615, plane: 0 as Plane },
  examCentre: { x: 605, z: 687, plane: 0 as Plane },
} as const;

/** Paints grass base while preserving any pixel-exact roads/plazas extracted by refTerrainMask! */
function fillGrassPreservingRefRoads(
  wb: WorldBuilder,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  underlay: TileUnderlayId
): void {
  for (let z = Math.max(0, z1); z <= Math.min(WORLD_SIZE - 1, z2); z++) {
    for (let x = Math.max(0, x1); x <= Math.min(WORLD_SIZE - 1, x2); x++) {
      const idx = z * WORLD_SIZE + x;
      if (wb.collision[idx] & (CollisionFlag.WATER | CollisionFlag.UNWALKABLE)) continue;
      wb.underlays[idx] = underlay;
      if (wb.overlays[idx] !== TileOverlay.DIRT_PATH && wb.overlays[idx] !== TileOverlay.COBBLESTONE) {
        wb.overlays[idx] = TileOverlay.NONE;
        wb.overlayShapes[idx] = 0;
      }
      wb.collision[idx] &= ~FULL_WALK_BLOCK;
    }
  }
}

/** Crisp 2-tile or 3-tile wide OSRS road/alley (NEVER 5-8 tile highway slabs!) */
function paintCrispRoad(
  wb: WorldBuilder,
  waypoints: readonly [number, number][],
  overlay: TileOverlayId = TileOverlay.DIRT_PATH,
  width: 2 | 3 = 2
): void {
  const offsets: readonly number[] = width === 3 ? [-1, 0, 1] : [0, 1];
  for (let w = 0; w < waypoints.length - 1; w++) {
    const [x1, z1] = waypoints[w];
    const [x2, z2] = waypoints[w + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
    for (let i = 0; i <= steps; i++) {
      const cx = Math.round(x1 + ((x2 - x1) * i) / steps);
      const cz = Math.round(z1 + ((z2 - z1) * i) / steps);
      for (const dz of offsets) {
        for (const dx of offsets) {
          const tx = cx + dx;
          const tz = cz + dz;
          if (!wb.inBounds(tx, tz)) continue;
          const idx = tz * WORLD_SIZE + tx;
          if (wb.collision[idx] & (CollisionFlag.WATER | CollisionFlag.UNWALKABLE)) continue;
          if (wb.buildingIds[idx] !== 0) continue;
          if (wb.overlays[idx] === TileOverlay.DOCK_WOOD) continue;
          wb.overlays[idx] = overlay;
          wb.overlayShapes[idx] = 1;
          wb.overlayRotations[idx] = 0;
        }
      }
    }
  }
}

/** Crisp authentic 2-3 tile OSRS stone/wood bridge (clears water collision cleanly!) */
function paintCrispBridge(
  wb: WorldBuilder,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  overlay: TileOverlayId = TileOverlay.CASTLE_FLAGSTONE,
  width: 2 | 3 = 3
): void {
  const offsets: readonly number[] = width === 3 ? [-1, 0, 1] : [0, 1];
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
  const horiz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
  for (let i = 0; i <= steps; i++) {
    const cx = Math.round(x1 + ((x2 - x1) * i) / steps);
    const cz = Math.round(z1 + ((z2 - z1) * i) / steps);
    for (const off of offsets) {
      const tx = horiz ? cx : cx + off;
      const tz = horiz ? cz + off : cz;
      if (!wb.inBounds(tx, tz)) continue;
      const idx = tz * WORLD_SIZE + tx;
      wb.overlays[idx] = overlay;
      wb.overlayShapes[idx] = 1;
      wb.overlayRotations[idx] = 0;
      wb.collision[idx] &= ~FULL_WALK_BLOCK;
    }
  }
}

function fillOrganicEllipse(
  wb: WorldBuilder,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  underlay: TileUnderlayId,
  overlay: TileOverlayId = TileOverlay.NONE,
  seed = 1
): void {
  const x1 = Math.floor(cx - rx - 4);
  const x2 = Math.ceil(cx + rx + 4);
  const z1 = Math.floor(cz - rz - 4);
  const z2 = Math.ceil(cz + rz + 4);
  for (let z = z1; z <= z2; z++) {
    for (let x = x1; x <= x2; x++) {
      if (!wb.inBounds(x, z)) continue;
      const ang = Math.atan2(z - cz, x - cx);
      const wobble = 1 + 0.14 * Math.sin(ang * 3 + seed) + 0.08 * Math.cos(ang * 5 - seed * 2);
      const nx = (x - cx) / (rx * wobble);
      const nz = (z - cz) / (rz * wobble);
      if (nx * nx + nz * nz <= 1) {
        wb.fillRect(0, x, z, x, z, underlay, overlay, true);
        wb.markHandAuthored(x, z, x, z);
      }
    }
  }
}

function fillCircleOverlay(
  wb: WorldBuilder,
  cx: number,
  cz: number,
  radius: number,
  underlay: TileUnderlayId,
  overlay: TileOverlayId
): void {
  const r2 = radius * radius;
  for (let z = Math.floor(cz - radius); z <= Math.ceil(cz + radius); z++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      if (!wb.inBounds(x, z)) continue;
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz <= r2) {
        wb.fillRect(0, x, z, x, z, underlay, overlay, true);
        wb.markHandAuthored(x, z, x, z);
      }
    }
  }
}

interface CozyHouseSpec {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorEdge: CardinalDir;
  doorOffset?: number;
  notch?: { minX: number; maxX: number; minZ: number; maxZ: number };
  wallKind?: WallEdgeKind;
  buildingStyle?: BuildingVisualStyle;
  roofStyle?: BuildingRoofStyle;
  roofColor?: string;
  wallColor?: string;
  floorOverlay?: TileOverlayId;
  props: PropPlacementSpec[];
  secondFloor?: {
    floorOverlay?: TileOverlayId;
    stairsX: number;
    stairsZ: number;
    landingX: number;
    landingZ: number;
    props: PropPlacementSpec[];
  };
}

function buildCozyHouse(wb: WorldBuilder, spec: CozyHouseSpec): number {
  const midX = Math.floor((spec.minX + spec.maxX) / 2);
  const midZ = Math.floor((spec.minZ + spec.maxZ) / 2);
  const dx = spec.doorEdge === 'W' ? spec.minX : spec.doorEdge === 'E' ? spec.maxX : midX + (spec.doorOffset ?? 0);
  const dz = spec.doorEdge === 'N' ? spec.minZ : spec.doorEdge === 'S' ? spec.maxZ : midZ + (spec.doorOffset ?? 0);

  const wallKind = spec.wallKind ?? 'wall_stone';
  const buildingStyle = spec.buildingStyle ?? (wallKind === 'wall_tudor' ? 'tudor' : 'medieval_stone');
  const roofStyle = spec.roofStyle ?? 'hip_slate';
  const roofColor = spec.roofColor ?? '#555E6B';
  const wallColor = spec.wallColor ?? (buildingStyle === 'tudor' ? '#E8E0CC' : '#95948E');
  const floorOverlay = spec.floorOverlay ?? TileOverlay.TIMBER_PLANK;
  const cutouts = spec.notch ? [spec.notch] : undefined;

  const floors: PlaneFootprintSpec[] = [
    {
      plane: 0,
      shapes: [{ minX: spec.minX, maxX: spec.maxX, minZ: spec.minZ, maxZ: spec.maxZ }],
      cutouts,
      floorOverlay,
    },
  ];
  const allProps: PropPlacementSpec[] = [...spec.props];

  // Auto-dress cozy Varrock interiors so ZERO houses/shops feel bare (strictly collision-safe vs NPCs/doors/stairs!)
  const inNotch = (x: number, z: number) =>
    !!spec.notch && x >= spec.notch.minX && x <= spec.notch.maxX && z >= spec.notch.minZ && z <= spec.notch.maxZ;
  const occ0 = new Set<string>();
  const markOcc = (x: number, z: number) => occ0.add(`${x},${z}`);
  markOcc(dx, dz);
  markOcc(dx + (spec.doorEdge === 'W' ? 1 : spec.doorEdge === 'E' ? -1 : 0), dz + (spec.doorEdge === 'N' ? 1 : spec.doorEdge === 'S' ? -1 : 0));
  if (spec.secondFloor) {
    markOcc(spec.secondFloor.stairsX, spec.secondFloor.stairsZ);
    markOcc(spec.secondFloor.landingX, spec.secondFloor.landingZ);
  }
  for (const p of allProps) {
    if ((p.plane ?? 0) === 0 && p.solid !== false) {
      for (let ox = 0; ox < (p.width ?? 1); ox++) for (let oz = 0; oz < (p.depth ?? 1); oz++) markOcc(p.x + ox, p.z + oz);
    }
  }
  for (const sp of VARROCK_NPC_SPAWNS) {
    if ((sp.plane ?? 0) === 0 && sp.x >= spec.minX && sp.x <= spec.maxX && sp.z >= spec.minZ && sp.z <= spec.maxZ) {
      markOcc(sp.x, sp.z);
    }
  }
  // 1. Woven rug on walkable interior center (if none present)
  if (!allProps.some((p) => (p.plane ?? 0) === 0 && p.modelId?.includes('rug'))) {
    const rx = Math.max(spec.minX + 1, Math.min(spec.maxX - 1, midX));
    const rz = Math.max(spec.minZ + 1, Math.min(spec.maxZ - 1, midZ));
    if (!inNotch(rx, rz)) {
      allProps.push({ modelId: 'rug_woven_oval', name: 'Woven Rug', examine: 'Adds warmth to the wooden floor.', x: rx, z: rz, solid: false });
    }
  }
  // 2. Wall-snapped warm sconce flush on a real exterior wall tile (never on door/notch!)
  if (!allProps.some((p) => (p.plane ?? 0) === 0 && (p.modelId === 'torch_sconce' || p.modelId === 'fireplace'))) {
    const sconceCandidates: [number, number, TileRotation][] = [
      [midX, spec.minZ, 0],
      [spec.minX, midZ, 1],
      [spec.maxX, midZ, 3],
      [midX, spec.maxZ, 2],
    ];
    for (const [sx, sz, srot] of sconceCandidates) {
      if ((sx === dx && sz === dz) || inNotch(sx, sz) || occ0.has(`${sx},${sz}`)) continue;
      allProps.push({ modelId: 'torch_sconce', name: 'Wall Torch', examine: 'Casts warm amber indoor light.', x: sx, z: sz, rotation: srot, solid: false });
      break;
    }
  }
  // 3. Cozy corner accents on free wall-corner tiles (target >= 5 props per house!)
  const cozyCornerPalette: readonly { modelId: string; name: string; examine: string }[] = [
    { modelId: 'potted_plant', name: 'Potted Fern', examine: 'Brightens the room corner.' },
    { modelId: 'barrel', name: 'Oak Barrel', examine: 'Household provisions.' },
    { modelId: 'crate', name: 'Timber Crate', examine: 'Neatly packed goods.' },
    { modelId: 'bookcase', name: 'Small Bookcase', examine: 'Varrock almanacs and ledgers.' },
    { modelId: 'bench', name: 'Wooden Bench', examine: 'Simple carved seating.' },
  ];
  const cornerSpots: [number, number][] = [
    [spec.minX, spec.minZ],
    [spec.maxX, spec.minZ],
    [spec.minX, spec.maxZ],
    [spec.maxX, spec.maxZ],
    [spec.minX + 1, spec.minZ],
    [spec.maxX - 1, spec.maxZ],
  ];
  let addedCozy = 0;
  const seed = (spec.minX * 7 + spec.minZ * 13) % cozyCornerPalette.length;
  const targetAdd = spec.props.length < 4 ? 3 : 2;
  for (const [cx, cz] of cornerSpots) {
    if (addedCozy >= targetAdd) break;
    if (inNotch(cx, cz) || occ0.has(`${cx},${cz}`)) continue;
    // Never block the 1-tile perimeter around the door or stairs
    if (Math.abs(cx - dx) + Math.abs(cz - dz) <= 1) continue;
    const item = cozyCornerPalette[(seed + addedCozy) % cozyCornerPalette.length];
    allProps.push({ modelId: item.modelId, name: item.name, examine: item.examine, x: cx, z: cz });
    markOcc(cx, cz);
    addedCozy++;
  }

  if (spec.secondFloor) {
    const sf = spec.secondFloor;
    floors.push({
      plane: 1,
      shapes: [{ minX: spec.minX, maxX: spec.maxX, minZ: spec.minZ, maxZ: spec.maxZ }],
      cutouts,
      floorOverlay: sf.floorOverlay ?? TileOverlay.TIMBER_PLANK,
    });
    allProps.push(
      {
        modelId: 'spiral_stairs',
        category: 'stairs',
        name: 'Staircase',
        examine: `Climbs to the upper floor of ${spec.name}.`,
        plane: 0,
        x: sf.stairsX,
        z: sf.stairsZ,
        actions: ['Climb-up', 'Examine'],
        transition: { kind: 'stairs_up', fromPlane: 0, fromX: sf.stairsX, fromZ: sf.stairsZ, upDest: { plane: 1, x: sf.landingX, z: sf.landingZ } },
      },
      {
        modelId: 'spiral_stairs',
        category: 'stairs',
        name: 'Staircase',
        examine: `Descends to the ground floor of ${spec.name}.`,
        plane: 1,
        x: sf.stairsX,
        z: sf.stairsZ,
        actions: ['Climb-down', 'Examine'],
        transition: { kind: 'stairs_down', fromPlane: 1, fromX: sf.stairsX, fromZ: sf.stairsZ, downDest: { plane: 0, x: sf.landingX, z: sf.landingZ } },
      },
      ...sf.props.map((p) => ({ ...p, plane: (p.plane ?? 1) as Plane }))
    );
  }

  return wb.buildCompositeStructure({
    name: spec.name,
    wallKind,
    buildingStyle,
    roofStyle,
    roofColor,
    wallColor,
    floors,
    towers: [],
    doors: [{ plane: 0, x: dx, z: dz, edge: spec.doorEdge, kind: 'door_wood' }],
    props: allProps,
  });
}

// ============================================================================
// BUILD VARROCK, GRAND EXCHANGE, LUMBER YARD, SILVAREA, PATERDOMUS & DIGSITE
// ============================================================================

function buildVarrockRegion(wb: WorldBuilder): void {
  // 1. Mark hand-authored domain cleanly (ZERO overlap with Cooks' Guild or Champions' Guild!)
  wb.markHandAuthored(360, 496, 436, 558); // Grand Exchange precinct
  wb.markHandAuthored(376, 559, 595, 652); // West suburbs, Varrock City, NE/Lumber Yard, Earth Altar
  wb.markHandAuthored(450, 653, 550, 694); // Dark Wizards Circle, Varrock East Mine, SE Unicorn/Bear Woods
  wb.markHandAuthored(392, 653, 411, 666); // Varrock West Mine
  wb.markHandAuthored(436, 484, 595, 558); // North Varrock border, Jolly Boar, Lumber Yard
  wb.markHandAuthored(550, 460, 745, 706); // Silvarea, King's Road, Paterdomus, Morytania Hills, Barrows, Digsite, Exam Centre

  // Eliminate fake ocean bay north & east of Paterdomus Temple (x=626..745, z=460..568 -> continuous Silvarea & Morytania hills!)
  wb.fillRect(0, 626, 460, 673, 568, TileUnderlay.GRASS_FOREST, TileOverlay.NONE, true);
  wb.fillRect(0, 678, 460, 745, 568, TileUnderlay.MORYTANIA_TURF, TileOverlay.NONE, true);
  // Carve ONLY the authentic narrow 5-tile winding River Salve channel strictly EAST of Paterdomus Temple!
  const salveNorthPts: readonly [number, number][] = [
    [675, 460], [676, 492], [676, 520], [676, 542], [672, 560], [666, 578],
  ];
  for (let i = 0; i < salveNorthPts.length - 1; i++) {
    const [x1, z1] = salveNorthPts[i];
    const [x2, z2] = salveNorthPts[i + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
    for (let s = 0; s <= steps; s++) {
      const cx = Math.round(x1 + ((x2 - x1) * s) / steps);
      const cz = Math.round(z1 + ((z2 - z1) * s) / steps);
      for (let ox = -2; ox <= 2; ox++) {
        const tx = cx + ox;
        if (!wb.inBounds(tx, cz)) continue;
        const idx = cz * WORLD_SIZE + tx;
        wb.underlays[idx] = TileUnderlay.WATER_BED;
        wb.overlays[idx] = TileOverlay.WATER_RIVER;
        wb.overlayShapes[idx] = 1;
        wb.collision[idx] |= CollisionFlag.WATER;
      }
    }
  }

  // Preserve pixel-exact reference roads while establishing lush regional turf!
  fillGrassPreservingRefRoads(wb, 362, 502, 434, 557, TileUnderlay.GRASS_MEADOW);
  fillGrassPreservingRefRoads(wb, 409, 558, 513, 649, TileUnderlay.GRASS_MEADOW);
  fillGrassPreservingRefRoads(wb, 434, 512, 486, 558, TileUnderlay.GRASS_MEADOW);
  fillGrassPreservingRefRoads(wb, 376, 560, 408, 652, TileUnderlay.GRASS_MEADOW);
  fillGrassPreservingRefRoads(wb, 515, 504, 578, 560, TileUnderlay.GRASS_FOREST);
  fillOrganicEllipse(wb, 550, 520, 17, 13, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, 3);
  fillOrganicEllipse(wb, 614, 550, 19, 13, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 7);
  fillOrganicEllipse(wb, 602, 612, 31, 31, TileUnderlay.CANYON_SANDSTONE, TileOverlay.NONE, 11);
  // Stepped golden-ochre Digsite upper embankment (authentic L-terrace on North & West!)
  wb.fillRect(0, 574, 583, 628, 588, TileUnderlay.SAND_DESERT, TileOverlay.NONE, true);
  wb.fillRect(0, 574, 588, 580, 636, TileUnderlay.SAND_DESERT, TileOverlay.NONE, true);
  fillGrassPreservingRefRoads(wb, 590, 676, 622, 702, TileUnderlay.GRASS_MEADOW);

  // 1B. WAVE 10 3D TOPOGRAPHY — VARROCK PLATEAUS, PALACE CITADEL, DIGSITE TIERED BLUFF & SILVAREA MOUNTAIN GORGE!
  // Broad elevated plateaus & ridges (mode: 'max') FIRST, followed by carved river valleys/quarries/ditch (mode: 'set')!
  wb.sculptPlateau(408, 554, 514, 650, 2.2, { apron: 10, mode: 'max' }); // Main Varrock City Plateau (+2.2m)
  wb.sculptPlateau(376, 562, 408, 636, 1.8, { apron: 7, mode: 'max' }); // West Suburbs (Juliet & Gertrude +1.8m)
  wb.sculptPlateau(430, 512, 474, 554, 3.0, { apron: 7, mode: 'max' }); // Varrock Palace Elevated Citadel (+3.0m)
  wb.sculptPlateau(472, 518, 498, 552, 2.4, { apron: 6, mode: 'max' }); // Palace Rose Gardens slope (+2.4m)
  wb.sculptPlateau(368, 504, 426, 554, 2.2, { apron: 8, mode: 'max' }); // Grand Exchange Walled Plateau (+2.2m)
  wb.sculptPlateau(424, 650, 516, 686, 1.5, { apron: 8, mode: 'max' }); // Varrock South Meadows (+1.5m)
  wb.sculptHill(464, 662, 13, 13, 1.8, { mode: 'max', flatTopRatio: 0.45 }); // Dark Wizards' Stone Circle Knoll (+1.8m)
  wb.sculptPlateau(502, 506, 574, 572, 2.2, { apron: 8, mode: 'max' }); // Jolly Boar & NE Woodland (+2.2m)
  wb.sculptPlateau(534, 508, 566, 536, 2.8, { apron: 6, mode: 'max' }); // Lumber Yard NE Rise (+2.8m)
  wb.sculptHill(526, 548, 16, 14, 3.4, { mode: 'max', flatTopRatio: 0.35 }); // Earth Altar Ridge (+3.4m)
  wb.sculptPlateau(574, 586, 636, 658, 3.8, { apron: 9, mode: 'max', falloff: 'steep' }); // Digsite Raised Golden-Ochre Plateau (+3.8m)
  wb.sculptRidge([[616, 582], [634, 594], [642, 622]], 11, 7.8, { mode: 'max', flatCrestRatio: 0.35, falloff: 'steep' }); // Digsite NE Limestone Bluff (+7.8m)
  wb.sculptPlateau(584, 668, 634, 702, 2.8, { apron: 7, mode: 'max' }); // Exam Centre Academic Campus (+2.8m)
  // Continuous dark Silvarea & Morytania mountain barrier hills framing Paterdomus & River Salve (ZERO ocean bay or blocky sea cubes!)
  wb.sculptPlateau(626, 460, 745, 518, 4.6, { apron: 12, mode: 'max', falloff: 'smooth' }); // Continuous northern Silvarea/Morytania highland backdrop
  wb.sculptPlateau(694, 518, 745, 566, 3.4, { apron: 10, mode: 'max', falloff: 'smooth' }); // Rolling Morytania eastern hills beyond Barrows/Slayer Gate
  wb.sculptRidge([[598, 504], [622, 512], [646, 514], [666, 504]], 15, 8.4, { mode: 'max', flatCrestRatio: 0.34, falloff: 'smooth' });
  wb.sculptRidge([[604, 576], [626, 572], [644, 562]], 13, 8.2, { mode: 'max', flatCrestRatio: 0.32, falloff: 'steep' });
  wb.sculptPlateau(644, 524, 694, 546, 2.4, { apron: 6, mode: 'max' }); // Paterdomus & Morytania Border Pass (+2.4m)

  // Carve River Lum & River Salve down to 0.0m valley floors + King's Road mountain pass!
  wb.carveRiverValley([[345, 498], [344, 545], [346, 595], [374, 650], [406, 686]], 13, { channelHalfWidth: 5, floorY: 0.0 });
  wb.carveRiverValley([[675, 460], [676, 510], [676, 546], [662, 596], [656, 646], [646, 698]], 10, { channelHalfWidth: 3.5, floorY: 0.0 });
  wb.carveRiverValley([[592, 562], [622, 560], [642, 546], [652, 535]], 7, { channelHalfWidth: 2.5, floorY: 2.4 });
  // East Morytania Northern Escarpment (+8.0m continuous mountain ridge east of River Salve backing Slayer Tower Gate!)
  wb.sculptRidge([[684, 496], [696, 506], [718, 510], [740, 504]], 14, 8.2, { mode: 'max', flatCrestRatio: 0.36, falloff: 'smooth' });

  // Dead-level multi-building & citadel terraces (0.000m tilt + grand Palace forecourt step ascent!)
  wb.setBuildingTerrace(436, 518, 464, 552, 3.0, 5); // Varrock Palace Keep (+3.0m)
  wb.setBuildingTerrace(438, 553, 462, 557, 2.4, 3); // Varrock Palace Twin-Fountain Forecourt (+2.4m)
  wb.setBuildingTerrace(374, 510, 418, 548, 2.2, 5); // Grand Exchange Marble Rotunda (+2.2m)
  wb.setBuildingTerrace(427, 544, 432, 549, 2.2, 2); // Palace Servants House dead-level w/ GE pad (+2.2m)
  wb.setBuildingTerrace(475, 570, 485, 582, 2.2, 4); // Varrock Museum (+2.2m)
  wb.setBuildingTerrace(595, 679, 615, 693, 2.8, 4); // Digsite Exam Centre (+2.8m)
  wb.setBuildingTerrace(653, 526, 669, 544, 2.4, 4); // Paterdomus Temple (+2.4m)

  // 2. WILDERNESS DITCH ALONG NORTH VARROCK / GE / LUMBER YARD BORDER (z = 494 — crisp -1.6m trench!)
  wb.sculptPlateau(368, 494, 566, 494, -1.6, { apron: 2, mode: 'set', falloff: 'steep' });
  for (let wx = 368; wx <= 566; wx++) {
    wb.fillRect(0, wx, 493, wx, 495, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, true);
    if (wx % 4 === 0) {
      wb.addProp({
        modelId: 'wilderness_ditch',
        category: 'wilderness_ditch',
        name: 'Wilderness Ditch',
        examine: 'Cross into the dangerous Wilderness at your own peril.',
        x: wx,
        z: 494,
        solid: false,
        actions: ['Cross', 'Examine'],
        transition: {
          kind: 'wilderness_ditch',
          fromPlane: 0,
          fromX: wx,
          fromZ: 494,
          upDest: { plane: 0, x: wx, z: 491 },
          downDest: { plane: 0, x: wx, z: 497 },
        },
      });
    }
  }

  // 3. GRAND EXCHANGE (z06 — centered at 395, 529 on +2.2m walled plateau — WIDE OPEN 9-TILE PROMENADES matching real osrs.world!)
  // Exact concentric GE silhouette: outer granite ring (r=17..21) -> green park ring (r=12.8..17) -> inner octagonal marble plaza (r<=12.8) + wide 5-tile cardinal walkways!
  fillCircleOverlay(wb, 395, 529, 21, TileUnderlay.GRASS_MEADOW, TileOverlay.CASTLE_FLAGSTONE);
  fillCircleOverlay(wb, 395, 529, 17, TileUnderlay.GRASS_MEADOW, TileOverlay.NONE);
  fillCircleOverlay(wb, 395, 529, 12.8, TileUnderlay.GRASS_MEADOW, TileOverlay.MARBLE_GE);
  wb.fillRect(0, 393, 508, 397, 558, TileUnderlay.GRASS_MEADOW, TileOverlay.MARBLE_GE, true);
  wb.fillRect(0, 374, 527, 416, 531, TileUnderlay.GRASS_MEADOW, TileOverlay.MARBLE_GE, true);
  fillCircleOverlay(wb, 395, 529, 6.2, TileUnderlay.SAND_DESERT, TileOverlay.SANDSTONE_TILE);

  // OCTAGONAL CHARCOAL-BLACK WALL (`wall_black_knight` + `NW_DIAG`/`NE_DIAG`) WITH 4 WIDE 5-TILE CARDINAL `ge_arch_gate` ARCHES!
  for (let z = 507; z <= 551; z++) {
    for (let x = 373; x <= 417; x++) {
      const dist = Math.hypot(x - 395, z - 529);
      if (dist >= 15.6 && dist <= 20.4) {
        wb.fillRect(0, x, z, x, z, TileUnderlay.GRASS_MEADOW, TileOverlay.DIRT_PATH, true);
      }
    }
  }
  // Exact 5-tile (5.0m) cardinal wall gaps (393..397 N/S, 527..531 W/E) tying dead-flush into widened `ge_arch_gate` piers!
  for (const x of [391, 392, 398, 399]) {
    wb.addWall(0, x, 517, 'N', 'wall_black_knight');
    wb.addWall(0, x, 541, 'S', 'wall_black_knight');
  }
  for (const z of [525, 526, 532, 533]) {
    wb.addWall(0, 383, z, 'W', 'wall_black_knight');
    wb.addWall(0, 407, z, 'E', 'wall_black_knight');
  }
  for (let i = 0; i < 7; i++) {
    wb.addWall(0, 384 + i, 523 - i, 'NW_DIAG', 'wall_black_knight');
    wb.addWall(0, 400 + i, 517 + i, 'NE_DIAG', 'wall_black_knight');
    wb.addWall(0, 384 + i, 535 + i, 'NE_DIAG', 'wall_black_knight');
    wb.addWall(0, 400 + i, 541 - i, 'NW_DIAG', 'wall_black_knight');
  }
  for (const [ax, az, rot] of [
    [395, 517, 0], [395, 541, 2], [407, 529, 1], [383, 529, 3],
  ] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'ge_arch_gate', category: 'scenery', name: 'Grand Exchange Arch', examine: 'Wide cream-white limestone arch framed in dark charcoal stone.', x: ax, z: az, rotation: rot, solid: false });
  }
  for (const [bx, bz, rot] of [
    [391, 517, 0], [399, 517, 0], [407, 525, 1], [407, 533, 1],
    [399, 541, 2], [391, 541, 2], [383, 533, 3], [383, 525, 3],
  ] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'banner_varrock', category: 'scenery', name: 'Grand Exchange Banner', examine: 'Heraldic trade banner of Varrock.', x: bx, z: bz, rotation: rot, solid: false });
  }
  // West Grand Exchange red-roofed merchant stalls matching real osrs.world c22!
  wb.addProp({ modelId: 'market_stall_silk', category: 'market_stall', name: 'GE Silk & Runes Stall', examine: 'Busy Grand Exchange merchant canopy.', x: 367, z: 525, rotation: 1, solid: true, actions: ['Examine'] });
  wb.addProp({ modelId: 'market_stall_bakery', category: 'market_stall', name: 'GE Trinket Stall', examine: 'Crimson-roofed market canopy along the west wall.', x: 367, z: 533, rotation: 1, solid: true, actions: ['Examine'] });

  wb.addProp({ modelId: 'ge_pavilion_canopy', category: 'ge_pillar', name: 'Grand Exchange Pavilion', examine: 'The iconic octagonal trading pavilion at the heart of Gielinor.', x: 395, z: 529, width: 1, depth: 1, solid: true, actions: ['Exchange', 'Examine'] });
  wb.addProp({ modelId: 'ge_grand_booth_ring', category: 'ge_pillar', name: 'Grand Exchange Desk', examine: 'Sandstone trading counter encircling the central black-stone column.', x: 395, z: 529, width: 1, depth: 1, solid: false, actions: ['Exchange', 'Examine'] });
  for (const [gx, gz, rot] of [[395, 525, 0], [399, 529, 1], [395, 533, 2], [391, 529, 3]] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'ge_booth', category: 'ge_booth', name: 'Grand Exchange Booth', examine: 'Buy and sell items with adventurers across Gielinor!', x: gx, z: gz, rotation: rot, solid: true, actions: ['Exchange', 'Collect', 'Examine'] });
  }
  for (const [bx, bz, rot] of [[392, 526, 0], [398, 526, 1], [398, 532, 2], [392, 532, 3]] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Grand Exchange Bank counter.', x: bx, z: bz, rotation: rot, solid: true, actions: ['Bank', 'Examine'] });
  }
  wb.addProp({ modelId: 'bank_chest', category: 'bank_chest', name: 'Grand Exchange Collection Box', examine: 'Collect completed trades quickly.', x: 395, z: 520, solid: true, actions: ['Collect', 'Bank', 'Examine'] });

  // NE GE Spirit Tree Park Grove (418, 514) + NW Stalls & Underwall Shortcut Tunnel!
  wb.addProp({ modelId: 'spirit_tree', category: 'portal', name: 'Spirit tree', examine: 'An ancient wise tree rooted in the Grand Exchange park.', x: 417, z: 513, solid: true, actions: ['Talk-to', 'Teleport', 'Examine'] });
  for (const [bx, bz, rot] of [[418, 510, 0], [422, 514, 1], [418, 518, 2], [414, 514, 3]] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'bench', name: 'Park bench', examine: 'Rest beneath the Spirit Tree.', x: bx, z: bz, rotation: rot, solid: true });
  }
  wb.addProp({ modelId: 'market_stall_silk', category: 'market_stall', name: 'Herb Decanter Stall', examine: 'Trade and decant potions.', x: 370, z: 510, rotation: 0, solid: true, actions: ['Examine'] });
  wb.addProp({ modelId: 'market_stall_bakery', category: 'market_stall', name: 'Armour Set Stall', examine: 'Pack and unpack armour sets.', x: 374, z: 510, rotation: 0, solid: true, actions: ['Examine'] });
  wb.addProp({ modelId: 'crate', name: 'Trade crates', examine: 'Imports from Falador and Al Kharid.', x: 368, z: 511, solid: true });
  wb.addProp({
    modelId: 'drain_grate', category: 'portal', name: 'Underwall tunnel (Edgeville Shortcut)', examine: 'Squeeze through the wall straight to Edgeville!',
    x: 362, z: 505, solid: false, actions: ['Climb-into', 'Examine'],
    transition: { kind: 'portal', fromPlane: 0, fromX: 362, fromZ: 505, portalDest: { plane: 0, x: 357, z: 505 } },
  });
  for (const [fx, fz] of [[370, 548], [418, 546], [372, 528], [420, 532]]) {
    wb.addProp({ modelId: 'flowerbed_ring', name: 'Grand Exchange flowerbed', examine: 'Manicured blossoms.', x: fx, z: fz, solid: false });
    wb.addProp({ modelId: 'lamp_post', name: 'Grand Exchange lamp', examine: 'Wrought-iron lantern.', x: fx + 2, z: fz, solid: true });
  }

  // 4. COMPLETE CRENELLATED VARROCK CITY WALLS & 5 WIDE 5-TILE (5.0m) GATEHOUSES framing widened `castle_gatehouse_arch` cleanly!
  wb.buildCityWallPolyline(0, [[368, 500], [424, 500], [434, 510]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[368, 500], [360, 508], [360, 552], [368, 558], [392, 558]], 'wall_battlement', {
    gates: [{ x: 362, z: 506, kind: 'wall_archway', openByDefault: true }],
  });
  wb.buildCityWallPolyline(0, [[398, 558], [430, 558]], 'wall_battlement'); // Wide 5-tile GE South Gatehouse (393..397 open!)
  wb.buildCityWallPolyline(0, [[434, 510], [465, 510]], 'wall_battlement'); // Wide 5-tile Varrock North Gate (466..470 open!)
  wb.buildCityWallPolyline(0, [[471, 510], [478, 510], [488, 520], [488, 540], [496, 548], [508, 560], [508, 588], [514, 588], [514, 590]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[514, 596], [514, 650]], 'wall_battlement'); // Wide 5-tile Varrock East Gate (591..595 open!)
  wb.buildCityWallPolyline(0, [[514, 650], [450, 650]], 'wall_battlement'); // Wide 5-tile Varrock South Gate (445..449 open!)
  wb.buildCityWallPolyline(0, [[444, 650], [408, 650]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[408, 650], [408, 596]], 'wall_battlement'); // Wide 5-tile Varrock West Gate (591..595 open!)
  wb.buildCityWallPolyline(0, [[408, 590], [408, 570], [426, 570], [430, 558]], 'wall_battlement');
  // 5 Wide 5-Tile Varrock & GE Gatehouses (widened `castle_gatehouse_arch` piers @ ±2.45m tie dead-flush into wall ends @ ±2.5m; banners outside @ ±4!)
  for (const gh of [
    { x: 408, z: 593, rot: 1 as TileRotation, name: 'Varrock West Gatehouse', b1: [408, 589], b2: [408, 597] },
    { x: 447, z: 650, rot: 0 as TileRotation, name: 'Varrock South Gatehouse', b1: [443, 650], b2: [451, 650] },
    { x: 514, z: 593, rot: 1 as TileRotation, name: 'Varrock East Gatehouse', b1: [514, 589], b2: [514, 597] },
    { x: 395, z: 558, rot: 0 as TileRotation, name: 'Grand Exchange Gatehouse', b1: [391, 558], b2: [399, 558] },
    { x: 468, z: 510, rot: 0 as TileRotation, name: 'Varrock North Gate', b1: [464, 510], b2: [472, 510] },
  ]) {
    wb.addProp({ modelId: 'castle_gatehouse_arch', category: 'scenery', name: gh.name, examine: 'Wide crenellated stone gatehouse guarding Varrock.', x: gh.x, z: gh.z, rotation: gh.rot, solid: false });
    wb.addProp({ modelId: 'banner_varrock', name: 'Varrock Banner', examine: 'Yellow-and-white heraldry of Misthalin.', x: gh.b1[0], z: gh.b1[1], rotation: gh.rot, solid: false });
    wb.addProp({ modelId: 'banner_varrock', name: 'Varrock Banner', examine: 'Yellow-and-white heraldry of Misthalin.', x: gh.b2[0], z: gh.b2[1], rotation: gh.rot, solid: false });
  }

  // 5. CRISP AUTHENTIC 2-3 TILE VARROCK STREETS, ALLEYS & WINDING HIGHWAYS (#410!)
  // Varrock Square cobblestone heart (440..456, 584..596)
  wb.fillRect(0, 440, 584, 456, 596, TileUnderlay.GRASS_MEADOW, TileOverlay.COBBLESTONE, true);
  paintCrispRoad(wb, [[450, 555], [448, 591], [447, 650], [447, 672]], TileOverlay.COBBLESTONE, 3); // Palace -> Square -> South Gate
  paintCrispRoad(wb, [[375, 593], [408, 593], [448, 591], [492, 593], [514, 593]], TileOverlay.COBBLESTONE, 3); // West Gate -> Square -> East Gate
  paintCrispRoad(wb, [[514, 593], [534, 580], [552, 566], [574, 558], [596, 566], [622, 564], [642, 548], [652, 535]], TileOverlay.DIRT_PATH, 2); // King's Road -> Paterdomus
  paintCrispRoad(wb, [[395, 558], [398, 574], [404, 586], [408, 593]], TileOverlay.COBBLESTONE, 2); // GE South -> West Gate
  paintCrispRoad(wb, [[430, 562], [430, 588], [448, 591]], TileOverlay.COBBLESTONE, 2);
  paintCrispRoad(wb, [[468, 555], [468, 510], [492, 514], [510, 526], [534, 534], [548, 538]], TileOverlay.DIRT_PATH, 2); // North Gate -> Jolly Boar -> Lumber Yard
  paintCrispRoad(wb, [[518, 588], [526, 564], [526, 552]], TileOverlay.DIRT_PATH, 2); // Earth Altar path
  paintCrispRoad(wb, [[538, 580], [566, 588], [572, 624], [586, 658], [604, 676]], TileOverlay.DIRT_PATH, 2); // Digsite -> Exam Centre
  paintCrispRoad(wb, [[447, 656], [464, 662]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[447, 656], [422, 654], [404, 650]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[514, 602], [524, 636], [522, 656]], TileOverlay.DIRT_PATH, 2);
  // Crisp narrow 2-tile Varrock inner alleys!
  paintCrispRoad(wb, [[424, 593], [424, 645], [447, 645]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[470, 562], [470, 645], [447, 645]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[494, 578], [494, 645], [470, 645]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[424, 607], [494, 607]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[424, 625], [494, 625]], TileOverlay.DIRT_PATH, 2);

  // 6. U-SHAPED 3-LEVEL (P0/P1/P2) VARROCK PALACE (x = 436..464, z = 518..552 — Citadel +3.0m w/ Wide 5-Tile Open Forecourt Gate!)
  // Clean 5-tile open entrance (448..452 — ZERO triple wall_archway divider pillars in the middle of the road!)
  wb.buildCityWallPolyline(0, [[436, 557], [447, 557]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[453, 557], [464, 557]], 'wall_battlement');
  wb.addProp({ modelId: 'pillar_stone', name: 'Palace Forecourt Gate Pier', examine: 'Flanks the wide grand entrance to Varrock Palace.', x: 447, z: 557, solid: false });
  wb.addProp({ modelId: 'pillar_stone', name: 'Palace Forecourt Gate Pier', examine: 'Flanks the wide grand entrance to Varrock Palace.', x: 453, z: 557, solid: false });
  wb.addProp({ modelId: 'banner_varrock', name: 'Palace Banner', examine: 'Royal banner of King Roald.', x: 446, z: 557, rotation: 0, solid: false });
  wb.addProp({ modelId: 'banner_varrock', name: 'Palace Banner', examine: 'Royal banner of King Roald.', x: 454, z: 557, rotation: 0, solid: false });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'West Palace Fountain', examine: 'Twin fountain flanking the Varrock Palace forecourt.', x: 441, z: 554, width: 1, depth: 1, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'East Palace Fountain', examine: 'Twin fountain flanking the Varrock Palace forecourt.', x: 459, z: 554, width: 1, depth: 1, actions: ['Fill-bucket', 'Examine'] });
  // Grand colonnade stone pillars set WIDE outside the 5-tile central Palace entrance (448..452!)
  for (const px of [442, 446, 454, 458]) {
    wb.addProp({ modelId: 'pillar_stone', name: 'Palace Forecourt Column', examine: 'Supports the grand Varrock Palace entrance colonnade.', x: px, z: 553 });
  }

  wb.buildCompositeStructure({
    name: 'Varrock Palace',
    wallKind: 'wall_castle',
    buildingStyle: 'medieval_stone',
    roofStyle: 'none',
    roofColor: '#76797E',
    wallColor: '#989993',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 436, maxX: 464, minZ: 518, maxZ: 552 }],
        cutouts: [{ minX: 444, maxX: 456, minZ: 527, maxZ: 540 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [
          { minX: 448, maxX: 452, minZ: 541, maxZ: 552, overlay: TileOverlay.RED_CARPET },
          { minX: 437, maxX: 442, minZ: 542, maxZ: 551, overlay: TileOverlay.BLUE_CARPET },
          { minX: 458, maxX: 463, minZ: 542, maxZ: 551, overlay: TileOverlay.RED_CARPET },
          { minX: 458, maxX: 463, minZ: 528, maxZ: 540, overlay: TileOverlay.RED_CARPET },
          { minX: 445, maxX: 455, minZ: 519, maxZ: 525, overlay: TileOverlay.BLUE_CARPET },
          { minX: 436, maxX: 443, minZ: 518, maxZ: 527, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 436, maxX: 443, minZ: 528, maxZ: 540, overlay: TileOverlay.TIMBER_PLANK },
        ],
      },
      {
        plane: 1,
        shapes: [{ minX: 436, maxX: 464, minZ: 518, maxZ: 552 }],
        cutouts: [{ minX: 444, maxX: 456, minZ: 527, maxZ: 540 }],
        floorOverlay: TileOverlay.TIMBER_PLANK,
        floorPatches: [
          { minX: 446, maxX: 454, minZ: 542, maxZ: 550, overlay: TileOverlay.RED_CARPET },
          { minX: 437, maxX: 442, minZ: 542, maxZ: 550, overlay: TileOverlay.CAVE_FLOOR },
          { minX: 458, maxX: 463, minZ: 529, maxZ: 539, overlay: TileOverlay.RED_CARPET },
        ],
      },
      {
        plane: 2,
        shapes: [{ minX: 436, maxX: 464, minZ: 518, maxZ: 552 }],
        cutouts: [{ minX: 444, maxX: 456, minZ: 527, maxZ: 540 }],
        wallKind: 'wall_battlement',
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [
          { minX: 458, maxX: 463, minZ: 542, maxZ: 549, overlay: TileOverlay.RED_CARPET },
          { minX: 437, maxX: 442, minZ: 542, maxZ: 549, overlay: TileOverlay.CAVE_FLOOR },
        ],
      },
    ],
    roofParts: [],
    towers: [
      { x: 436, z: 552, radius: 2, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', capColor: '#82868E' },
      { x: 464, z: 552, radius: 2, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', capColor: '#82868E' },
      { x: 445, z: 552, radius: 1, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', capColor: '#82868E' },
      { x: 455, z: 552, radius: 1, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', capColor: '#82868E' },
      { x: 436, z: 518, radius: 2, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', capColor: '#82868E' },
      { x: 464, z: 518, radius: 2, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', capColor: '#82868E' },
    ],
    openings: [
      { plane: 0, x: 448, z: 552, edge: 'S' },
      { plane: 0, x: 449, z: 552, edge: 'S' },
      { plane: 0, x: 450, z: 552, edge: 'S' },
      { plane: 0, x: 451, z: 552, edge: 'S' },
      { plane: 0, x: 452, z: 552, edge: 'S' },
    ],
    doors: [
      { plane: 0, x: 450, z: 541, edge: 'N', kind: 'wall_archway', openByDefault: true },
      { plane: 0, x: 443, z: 534, edge: 'E', kind: 'door_wood' },
      { plane: 0, x: 457, z: 534, edge: 'W', kind: 'door_wood' },
      { plane: 0, x: 450, z: 526, edge: 'S', kind: 'door_wood' },
      { plane: 0, x: 464, z: 534, edge: 'E', kind: 'door_wood' },
      { plane: 0, x: 450, z: 518, edge: 'N', kind: 'door_wood' },
    ],
    partitions: [
      { plane: 0, axis: 'V', fixed: 443, from: 541, to: 552, edge: 'E', gaps: [{ at: 547, kind: 'door_wood' }] },
      { plane: 0, axis: 'V', fixed: 457, from: 541, to: 552, edge: 'W', gaps: [{ at: 547, kind: 'door_wood' }] },
      { plane: 0, axis: 'H', fixed: 527, from: 436, to: 443, edge: 'S', gaps: [{ at: 440, kind: 'door_wood' }] },
      { plane: 0, axis: 'H', fixed: 527, from: 457, to: 464, edge: 'S', gaps: [{ at: 460, kind: 'door_wood' }] },
      { plane: 0, axis: 'H', fixed: 540, from: 436, to: 443, edge: 'S', gaps: [{ at: 440, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 540, from: 457, to: 464, edge: 'S', gaps: [{ at: 460, kind: 'wall_archway' }] },
      { plane: 1, axis: 'V', fixed: 443, from: 541, to: 552, edge: 'E', gaps: [{ at: 547, kind: 'door_wood' }] },
      { plane: 1, axis: 'V', fixed: 457, from: 541, to: 552, edge: 'W', gaps: [{ at: 547, kind: 'door_wood' }] },
      { plane: 1, axis: 'H', fixed: 527, from: 436, to: 443, edge: 'S', gaps: [{ at: 440, kind: 'door_wood' }] },
      { plane: 1, axis: 'H', fixed: 527, from: 457, to: 464, edge: 'S', gaps: [{ at: 460, kind: 'door_wood' }] },
      // P2 SE Captain Rovin's Quarters, SW Jail Turret Room & North Fenced Combat Dummy Pen!
      { plane: 2, axis: 'V', fixed: 443, from: 541, to: 552, edge: 'E', wallKind: 'wall_castle', gaps: [{ at: 547, kind: 'door_wood' }] },
      { plane: 2, axis: 'H', fixed: 540, from: 436, to: 443, edge: 'S', wallKind: 'wall_castle', gaps: [{ at: 440, kind: 'door_wood' }] },
      { plane: 2, axis: 'V', fixed: 457, from: 541, to: 552, edge: 'W', wallKind: 'wall_castle', gaps: [{ at: 547, kind: 'door_wood' }] },
      { plane: 2, axis: 'H', fixed: 540, from: 457, to: 464, edge: 'S', wallKind: 'wall_castle', gaps: [{ at: 460, kind: 'door_wood' }] },
      { plane: 2, axis: 'H', fixed: 522, from: 446, to: 454, edge: 'S', wallKind: 'wall_fence', gaps: [{ at: 450, kind: 'open' }] },
    ],
    props: [
      { modelId: 'throne', name: 'Throne of Misthalin', examine: 'Royal seat of King Roald.', x: 450, z: 543, rotation: 0 },
      { modelId: 'banner_varrock', name: 'Royal Standard', examine: 'Crest of Varrock.', x: 447, z: 541, solid: false },
      { modelId: 'banner_varrock', name: 'Royal Standard', examine: 'Crest of Varrock.', x: 453, z: 541, solid: false },
      { modelId: 'banner_varrock', name: 'Throne Hall Standard', examine: 'Gold-embroidered Misthalin crest.', x: 447, z: 552, solid: false },
      { modelId: 'banner_varrock', name: 'Throne Hall Standard', examine: 'Gold-embroidered Misthalin crest.', x: 453, z: 552, solid: false },
      { modelId: 'banner_varrock', name: 'Palace Parapet Banner', examine: 'Yellow-and-black banner flying from Varrock Palace battlements.', plane: 1, x: 440, z: 552, rotation: 2, solid: false },
      { modelId: 'banner_varrock', name: 'Palace Parapet Banner', examine: 'Yellow-and-black banner flying from Varrock Palace battlements.', plane: 1, x: 460, z: 552, rotation: 2, solid: false },
      { modelId: 'banner_varrock', name: 'Palace Parapet Banner', examine: 'Yellow-and-black banner flying from Varrock Palace battlements.', plane: 1, x: 442, z: 518, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Palace Parapet Banner', examine: 'Yellow-and-black banner flying from Varrock Palace battlements.', plane: 1, x: 458, z: 518, rotation: 0, solid: false },
      { modelId: 'pillar_stone', name: 'Colonnade pillar', examine: 'Supports the grand palace frontage.', x: 445, z: 550 },
      { modelId: 'pillar_stone', name: 'Colonnade pillar', examine: 'Supports the grand palace frontage.', x: 455, z: 550 },
      { modelId: 'pillar_stone', name: 'Throne Hall Pillar', examine: 'Carved marble column.', x: 445, z: 543 },
      { modelId: 'pillar_stone', name: 'Throne Hall Pillar', examine: 'Carved marble column.', x: 455, z: 543 },
      { modelId: 'armor_stand', name: 'Throne Guard Plate', examine: 'Gleaming gilded Varrock armour.', x: 446, z: 548 },
      { modelId: 'armor_stand', name: 'Throne Guard Plate', examine: 'Gleaming gilded Varrock armour.', x: 454, z: 548 },
      { modelId: 'bench', name: 'Royal Audience Bench', examine: 'Velvet-cushioned oak.', x: 446, z: 546 },
      { modelId: 'bench', name: 'Royal Audience Bench', examine: 'Velvet-cushioned oak.', x: 454, z: 546 },
      { modelId: 'candelabra_stand', name: 'Throne Hall Candelabra', examine: 'Tall gilded royal brass candelabrum.', x: 447, z: 543 },
      { modelId: 'candelabra_stand', name: 'Throne Hall Candelabra', examine: 'Tall gilded royal brass candelabrum.', x: 453, z: 543 },
      { modelId: 'royal_tapestry_banner', name: 'Misthalin Royal Tapestry', examine: 'Crimson-navy tapestry embroidered with a golden crown.', x: 449, z: 541, rotation: 0, solid: false },
      { modelId: 'royal_tapestry_banner', name: 'Misthalin Royal Tapestry', examine: 'Crimson-navy tapestry embroidered with a golden crown.', x: 451, z: 541, rotation: 0, solid: false },
      { modelId: 'armor_stand', name: 'Ceremonial Armour', examine: 'Polished silver-trimmed plate.', x: 438, z: 543 },
      { modelId: 'weapon_rack', name: 'Silverlight Rack', examine: 'Display rack once holding Silverlight.', x: 438, z: 549 },
      { modelId: 'study_desk_scrolls', name: "Sir Prysin's Desk", examine: 'Notes about the three Silverlight keys.', x: 441, z: 543 },
      { modelId: 'fireplace', name: 'Armory Hearth', examine: 'Warm stone hearth in Sir Prysin’s quarters.', x: 436, z: 546 },
      { modelId: 'rug_woven_oval', name: "Sir Prysin's Rug", examine: 'Embroidered knightly tapestry rug.', x: 440, z: 546, solid: false },
      { modelId: 'crate', name: 'Armory Munitions', examine: 'Polished sword oil and gauntlets.', x: 441, z: 551 },
      { modelId: 'bookcase', name: 'Palace Bookcase', examine: 'Contains the Shield of Arrav chronicle.', x: 437, z: 530 },
      { modelId: 'bookcase', name: 'Palace Bookcase', examine: 'Ancient histories of Misthalin & Imcando dwarves.', x: 437, z: 534 },
      { modelId: 'bookcase', name: 'Palace Bookcase', examine: 'Royal treaties and genealogies.', x: 437, z: 538 },
      { modelId: 'bookcase', name: 'East Library Shelf', examine: 'Volumes of Arrav and Varrock.', x: 442, z: 529 },
      { modelId: 'bookcase', name: 'East Library Shelf', examine: 'Illuminated Misthalin maps.', x: 442, z: 537 },
      { modelId: 'study_desk_scrolls', name: "Reldo's Study Desk", examine: 'Piled high with scrolls and inkpots.', x: 441, z: 531 },
      { modelId: 'table', name: 'Reading Table', examine: 'Open chronicles and brass inkwells.', x: 439, z: 535 },
      { modelId: 'bench', name: 'Scholar Bench', examine: 'Quiet library seating.', x: 439, z: 538 },
      { modelId: 'rug_woven_oval', name: 'Library Rug', examine: 'Woven royal crimson rug.', x: 440, z: 536, solid: false },
      { modelId: 'rug_woven_oval', name: 'North Library Rug', examine: 'Woven royal crimson rug.', x: 440, z: 531, solid: false },
      { modelId: 'potted_plant', name: 'Library Fern', examine: 'Carved stone planter.', x: 437, z: 528 },
      { modelId: 'torch_sconce', name: 'Library Wall Sconce', examine: 'Illuminates the royal archives.', x: 436, z: 532, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Library Wall Sconce', examine: 'Illuminates the royal archives.', x: 436, z: 537, rotation: 1, solid: false },
      { modelId: 'cooking_range', category: 'range', name: 'Palace Range', examine: 'Cooks royal banquets.', x: 438, z: 520, actions: ['Cook', 'Examine'] },
      { modelId: 'table', name: 'Kitchen Prep Table', examine: 'Filled with kitchenware.', x: 441, z: 520 },
      { modelId: 'barrel', name: 'Kitchen Barrel', examine: 'Contains flour and ale.', x: 437, z: 525 },
      { modelId: 'cupboard_wood', category: 'cupboard', name: 'Kitchen Cupboard', examine: 'Stocked with bowls and spices.', x: 441, z: 525, actions: ['Open', 'Examine'] },
      { modelId: 'flour_sacks', name: 'Royal Flour Sacks', examine: 'Freshly milled wheat.', x: 437, z: 523 },
      { modelId: 'dining_table_feast', name: 'Royal Banquet Table', examine: 'Set for Varrock nobles.', x: 459, z: 530 },
      { modelId: 'dining_table_feast', name: 'Royal Banquet Table', examine: 'Laden with goblets and roasts.', x: 459, z: 536 },
      { modelId: 'table', name: 'Banquet Serving Table', examine: 'Silver platters and decanters.', x: 462, z: 529 },
      { modelId: 'beer_keg', name: 'Royal Ale Cask', examine: 'Spiced palace ale.', x: 462, z: 539 },
      { modelId: 'bench', name: 'Banquet Bench', examine: 'Carved dark oak.', x: 458, z: 533 },
      { modelId: 'bench', name: 'Banquet Bench', examine: 'Carved dark oak.', x: 461, z: 533 },
      { modelId: 'fireplace', name: 'Palace Hearth', examine: 'Warm crackling stone hearth.', x: 463, z: 533 },
      { modelId: 'potted_plant', name: 'Banquet Palm', examine: 'Lush royal greenery.', x: 458, z: 528 },
      { modelId: 'potted_plant', name: 'Banquet Palm', examine: 'Lush royal greenery.', x: 458, z: 539 },
      { modelId: 'torch_sconce', name: 'Banquet Wall Sconce', examine: 'Warm torchlight over the feast.', x: 464, z: 530, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Banquet Wall Sconce', examine: 'Warm torchlight over the feast.', x: 464, z: 537, rotation: 3, solid: false },
      { modelId: 'weapon_rack', name: 'Palace Guard Rack', examine: 'Halberds and longswords.', x: 462, z: 544 },
      { modelId: 'armor_stand', name: 'Guard Plate', examine: 'Varrock Guard armour.', x: 462, z: 549 },
      { modelId: 'rug_woven_oval', name: 'Guardroom Rug', examine: 'Sturdy woven mat.', x: 460, z: 546, solid: false },
      { modelId: 'fireplace', name: 'East Guard Hearth', examine: 'Keeps night watches warm.', x: 463, z: 547 },
      { modelId: 'grandfather_clock', name: 'Royal Clock', examine: 'Chimes on the hour.', x: 459, z: 520 },
      { modelId: 'bookcase', name: 'East Gallery Shelf', examine: 'Royal proclamations.', x: 462, z: 520 },
      { modelId: 'study_desk_scrolls', name: 'Steward Desk', examine: 'Palace treasury accounts.', x: 462, z: 524 },
      { modelId: 'rug_woven_oval', name: 'North Gallery Rug', examine: 'Sapphire-blue royal runner.', x: 450, z: 522, solid: false },
      { modelId: 'statue_knight', name: 'King Arrav Statue', examine: 'Honors the legendary hero of Varrock.', x: 447, z: 521 },
      { modelId: 'statue_knight', name: 'Guard Statue', examine: 'Carved grey marble.', x: 453, z: 521 },
      { modelId: 'bench', name: 'Gallery Bench', examine: 'Overlooks the royal statues.', x: 447, z: 525 },
      { modelId: 'bench', name: 'Gallery Bench', examine: 'Overlooks the royal statues.', x: 453, z: 525 },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Palace Staircase', examine: 'Climbs to Varrock Palace upper floor.', plane: 0, x: 445, z: 524, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 445, fromZ: 524, upDest: { plane: 1, x: 446, z: 524 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Palace Staircase', examine: 'Climbs to the rooftop deck or descends to the ground floor.', plane: 1, x: 445, z: 524, actions: ['Climb-up', 'Climb-down', 'Examine'], transition: { kind: 'stairs_both', fromPlane: 1, fromX: 445, fromZ: 524, upDest: { plane: 2, x: 446, z: 524 }, downDest: { plane: 0, x: 446, z: 524 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Palace Staircase', examine: "Climbs toward Captain Rovin's tower.", plane: 0, x: 455, z: 524, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 455, fromZ: 524, upDest: { plane: 1, x: 454, z: 524 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Palace Staircase', examine: 'Climbs to the rooftop deck or descends to the ground floor.', plane: 1, x: 455, z: 524, actions: ['Climb-up', 'Climb-down', 'Examine'], transition: { kind: 'stairs_both', fromPlane: 1, fromX: 455, fromZ: 524, upDest: { plane: 2, x: 454, z: 524 }, downDest: { plane: 0, x: 454, z: 524 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: "Captain Rovin's Tower Stairs", examine: "Climbs up to Captain Rovin's 2nd-floor tower quarters!", plane: 1, x: 459, z: 543, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 1, fromX: 459, fromZ: 543, upDest: { plane: 2, x: 460, z: 543 } } },
      // P1 SW Iron-Barred Jail Cell (matching osrs.world c01-p1!)
      { modelId: 'prison_cell_bars', name: 'Palace Jail Bars', examine: 'Stout iron bars enclosing the palace holding cell.', plane: 1, x: 438, z: 546 },
      { modelId: 'prison_cell_bars', name: 'Palace Jail Bars', examine: 'Stout iron bars enclosing the palace holding cell.', plane: 1, x: 440, z: 546 },
      { modelId: 'barrel', name: 'Cell Water Barrel', examine: 'Prisoner rations.', plane: 1, x: 438, z: 543 },
      { modelId: 'bone_pile', name: 'Old Cell Bones', examine: 'Forgotten Misthalin outlaw.', plane: 1, x: 439, z: 548, solid: false },
      { modelId: 'table', name: 'Jailer Watch Table', examine: 'Cell keys and guard tally.', plane: 1, x: 441, z: 543 },
      { modelId: 'study_desk_scrolls', name: 'Royal Council Desk', examine: 'Maps of Misthalin and the Wilderness.', plane: 1, x: 450, z: 546 },
      { modelId: 'armor_stand', name: 'Upper Hall Plate', examine: 'Ceremonial knight armour.', plane: 1, x: 446, z: 543 },
      { modelId: 'armor_stand', name: 'Upper Hall Plate', examine: 'Ceremonial knight armour.', plane: 1, x: 454, z: 543 },
      // P1 West Guard Barracks (4 aligned guard beds matching c01-p1!)
      { modelId: 'bed_medieval', name: 'Guard Barracks Bed', examine: 'Neatly folded palace guard cot.', plane: 1, x: 437, z: 529 },
      { modelId: 'bed_medieval', name: 'Guard Barracks Bed', examine: 'Neatly folded palace guard cot.', plane: 1, x: 437, z: 532 },
      { modelId: 'bed_medieval', name: 'Guard Barracks Bed', examine: 'Neatly folded palace guard cot.', plane: 1, x: 437, z: 535 },
      { modelId: 'bed_medieval', name: 'Guard Barracks Bed', examine: 'Neatly folded palace guard cot.', plane: 1, x: 437, z: 538 },
      { modelId: 'study_desk_scrolls', name: 'Barracks Duty Desk', examine: 'Guard watch shifts.', plane: 1, x: 441, z: 534 },
      { modelId: 'rug_woven_oval', name: 'Upper West Carpet', examine: 'Plush crimson runner.', plane: 1, x: 440, z: 535, solid: false },
      { modelId: 'dining_table_feast', name: 'Royal Council Table', examine: 'Misthalin noble council.', plane: 1, x: 449, z: 521 },
      { modelId: 'rug_woven_oval', name: 'Council Carpet', examine: 'Embroidered silk.', plane: 1, x: 450, z: 548, solid: false },
      { modelId: 'weapon_rack', name: 'Officer Weapons Rack', examine: 'Polished Varrock halberds.', plane: 1, x: 461, z: 545 },
      { modelId: 'study_desk_scrolls', name: 'Officer Duty Desk', examine: 'Duty rosters and key ledger.', plane: 1, x: 460, z: 549 },
      { modelId: 'rug_woven_oval', name: 'Officer Rug', examine: 'Deep navy wool.', plane: 1, x: 460, z: 547, solid: false },
      // P1 SE Royal Bedroom w/ Four-Poster Bed & White Stone Royal Bath Basin (matching c01-p1!)
      { modelId: 'bed_wood', name: 'Royal Four-Poster Bed', examine: "King Roald's ornate crimson oak bed.", plane: 1, x: 460, z: 531 },
      { modelId: 'castle_fountain', name: 'Royal Bath Basin', examine: 'Carved white marble bath basin in the royal bedchamber.', plane: 1, x: 461, z: 538, width: 1, depth: 1 },
      { modelId: 'wardrobe', name: 'Royal Wardrobe', examine: 'Velvet cloaks and royal finery.', plane: 1, x: 463, z: 531 },
      { modelId: 'table', name: 'Bedchamber Table', examine: 'Silver mirror and goblets.', plane: 1, x: 458, z: 534 },
      { modelId: 'rug_woven_oval', name: 'Royal Bedchamber Rug', examine: 'Gold-trimmed crimson silk.', plane: 1, x: 460, z: 535, solid: false },
      { modelId: 'armor_stand', name: 'Officer Plate', examine: 'Ceremonial Varrock steel.', plane: 1, x: 462, z: 523 },
      { modelId: 'crate', name: 'Palace Stores', examine: 'Spare banners and candles.', plane: 1, x: 438, z: 521 },
      { modelId: 'barrel', name: 'Royal Wine Cask', examine: 'Fine Varrock vintage.', plane: 1, x: 441, z: 521 },
      { modelId: 'fireplace', name: 'Royal Hearth', examine: 'Warm marble fireplace.', plane: 1, x: 463, z: 534 },
      // NEW P2 OPEN-AIR CRENELLATED ROOFTOP TRAINING DECK (matching osrs.world c01-varrock-palace-p2!)
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Palace Rooftop Stairs', examine: 'Descends to the 1st floor.', plane: 2, x: 445, z: 524, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 445, fromZ: 524, downDest: { plane: 1, x: 446, z: 524 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Palace Rooftop Stairs', examine: 'Descends to the 1st floor.', plane: 2, x: 455, z: 524, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 455, fromZ: 524, downDest: { plane: 1, x: 454, z: 524 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: "Captain Rovin's Tower Stairs", examine: 'Descends to the 1st floor officer quarters.', plane: 2, x: 459, z: 543, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 459, fromZ: 543, downDest: { plane: 1, x: 460, z: 543 } } },
      // North Fenced Rooftop Archery & Combat Dummy Pen (6 dummies!)
      { modelId: 'combat_dummy', name: 'Palace Training Dummy', examine: 'Scarred by Varrock Guard sword drills.', plane: 2, x: 447, z: 520 },
      { modelId: 'combat_dummy', name: 'Palace Training Dummy', examine: 'Scarred by Varrock Guard sword drills.', plane: 2, x: 449, z: 520 },
      { modelId: 'combat_dummy', name: 'Palace Training Dummy', examine: 'Scarred by Varrock Guard sword drills.', plane: 2, x: 451, z: 520 },
      { modelId: 'combat_dummy', name: 'Palace Training Dummy', examine: 'Scarred by Varrock Guard sword drills.', plane: 2, x: 453, z: 520 },
      { modelId: 'combat_dummy', name: 'Palace Training Dummy', examine: 'Weighted pike-training dummy.', plane: 2, x: 448, z: 521 },
      { modelId: 'combat_dummy', name: 'Palace Training Dummy', examine: 'Weighted pike-training dummy.', plane: 2, x: 452, z: 521 },
      { modelId: 'archery_target', name: 'Rooftop Archery Target', examine: 'Bristling with Misthalin arrows.', plane: 2, x: 441, z: 520 },
      { modelId: 'archery_target', name: 'Rooftop Archery Target', examine: 'Bristling with Misthalin arrows.', plane: 2, x: 459, z: 520 },
      // SE Captain Rovin's Octagonal Tower Quarters (plane 2!)
      { modelId: 'study_desk_scrolls', name: "Captain Rovin's Desk", examine: 'Silverlight key ledger and palace patrol maps.', plane: 2, x: 461, z: 545 },
      { modelId: 'fireplace', name: "Captain Rovin's Hearth", examine: 'Warm crackling stone hearth atop the SE tower.', plane: 2, x: 463, z: 546 },
      { modelId: 'weapon_rack', name: "Captain Rovin's Arms", examine: 'Gilded captain broadswords.', plane: 2, x: 462, z: 542 },
      { modelId: 'armor_stand', name: "Captain's Ceremonial Plate", examine: 'Gleaming gold-trimmed Varrock plate.', plane: 2, x: 459, z: 549 },
      { modelId: 'bookcase', name: 'Guard Tactics Bookshelf', examine: 'Defence manuals of Misthalin.', plane: 2, x: 463, z: 543 },
      { modelId: 'rug_woven_oval', name: "Captain Rovin's Rug", examine: 'Crimson-and-gold heraldic weave.', plane: 2, x: 460, z: 546, solid: false },
      // SW Octagonal Jail Turret (plane 2!)
      { modelId: 'prison_cell_bars', name: 'Turret Cell Bars', examine: 'Heavy iron turret bars.', plane: 2, x: 439, z: 546 },
      { modelId: 'prison_cell_bars', name: 'Turret Cell Bars', examine: 'Heavy iron turret bars.', plane: 2, x: 441, z: 546 },
      { modelId: 'table', name: 'Turret Guard Desk', examine: 'Lantern and keyring.', plane: 2, x: 441, z: 543 },
      { modelId: 'barrel', name: 'Turret Water Cask', examine: 'Cold rainwater.', plane: 2, x: 438, z: 542 },
      { modelId: 'crate', name: 'Turret Munitions', examine: 'Spare crossbow bolts.', plane: 2, x: 440, z: 549 },
      // East Rooftop Combat Crate Pen & West Rampart Walk
      { modelId: 'crate', name: 'Rooftop Supply Crate', examine: 'Arrow bundles and shields.', plane: 2, x: 459, z: 530 },
      { modelId: 'crate', name: 'Rooftop Supply Crate', examine: 'Spare training spears.', plane: 2, x: 461, z: 530 },
      { modelId: 'crate', name: 'Rooftop Supply Crate', examine: 'Repaired training armour.', plane: 2, x: 461, z: 534 },
      { modelId: 'barrel', name: 'Rampart Oil Barrel', examine: 'Defensive rampart stores.', plane: 2, x: 459, z: 534 },
      { modelId: 'barrel', name: 'Rampart Water Barrel', examine: 'For dousing flaming arrows.', plane: 2, x: 462, z: 537 },
      { modelId: 'weapon_rack', name: 'East Rampart Arms', examine: 'Longbows and pikes.', plane: 2, x: 463, z: 532 },
      { modelId: 'standing_brazier', name: 'East Parapet Brazier', examine: 'Blazing palace beacon.', plane: 2, x: 458, z: 537 },
      { modelId: 'weapon_rack', name: 'West Rampart Arms', examine: 'Training swords.', plane: 2, x: 437, z: 532 },
      { modelId: 'crate', name: 'West Rampart Crates', examine: 'Stacked timber targets.', plane: 2, x: 437, z: 535 },
      { modelId: 'barrel', name: 'West Parapet Barrel', examine: 'Watchman provisions.', plane: 2, x: 437, z: 529 },
      { modelId: 'standing_brazier', name: 'West Parapet Brazier', examine: 'Blazing palace beacon.', plane: 2, x: 438, z: 537 },
      { modelId: 'standing_brazier', name: 'South Parapet Brazier', examine: 'Overlooks Varrock Square.', plane: 2, x: 448, z: 548 },
      { modelId: 'standing_brazier', name: 'South Parapet Brazier', examine: 'Overlooks Varrock Square.', plane: 2, x: 452, z: 548 },
      // Yellow-and-black Varrock banners lining BOTH outer battlements & inner courtyard parapet on P2!
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 441, z: 552, rotation: 2, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 450, z: 552, rotation: 2, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 459, z: 552, rotation: 2, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 442, z: 518, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 450, z: 518, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 458, z: 518, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 436, z: 534, rotation: 1, solid: false },
      { modelId: 'banner_varrock', name: 'Rooftop Parapet Banner', examine: 'Yellow-and-black Varrock banner.', plane: 2, x: 464, z: 534, rotation: 3, solid: false },
      { modelId: 'banner_varrock', name: 'Courtyard Parapet Banner', examine: 'Hangs above the palace garden courtyard.', plane: 2, x: 450, z: 526, rotation: 2, solid: false },
      { modelId: 'banner_varrock', name: 'Courtyard Parapet Banner', examine: 'Hangs above the palace garden courtyard.', plane: 2, x: 450, z: 541, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Courtyard Parapet Banner', examine: 'Hangs above the palace garden courtyard.', plane: 2, x: 443, z: 534, rotation: 3, solid: false },
      { modelId: 'banner_varrock', name: 'Courtyard Parapet Banner', examine: 'Hangs above the palace garden courtyard.', plane: 2, x: 457, z: 534, rotation: 1, solid: false },
      { modelId: 'table', name: 'Gallery Side Table', examine: 'Holds silver goblets.', plane: 0, x: 446, z: 545 },
      { modelId: 'table', name: 'Gallery Side Table', examine: 'Holds candelabra.', plane: 0, x: 454, z: 545 },
      { modelId: 'potted_plant', name: 'Palace Fern', examine: 'Ornamental stone urn.', plane: 0, x: 443, z: 551 },
      { modelId: 'potted_plant', name: 'Palace Fern', examine: 'Ornamental stone urn.', plane: 0, x: 457, z: 551 },
      { modelId: 'torch_sconce', name: 'Wall Sconce', examine: 'Warm palace torchlight.', plane: 0, x: 446, z: 518, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Wall Sconce', examine: 'Warm palace torchlight.', plane: 0, x: 454, z: 518, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Hall Sconce', examine: 'Warm palace torchlight.', plane: 1, x: 446, z: 518, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Hall Sconce', examine: 'Warm palace torchlight.', plane: 1, x: 454, z: 518, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Upper West Sconce', examine: 'Warm palace torchlight.', plane: 1, x: 436, z: 534, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Upper East Sconce', examine: 'Warm palace torchlight.', plane: 1, x: 464, z: 534, rotation: 3, solid: false },
      { modelId: 'crate', name: 'Kitchen Pantry Crate', examine: 'Fresh produce.', plane: 0, x: 439, z: 522 },
      { modelId: 'barrel', name: 'Guardroom Barrel', examine: 'Water cask.', plane: 0, x: 459, z: 549 },
      { modelId: 'table', name: 'Guard Table', examine: 'Dice and rations.', plane: 0, x: 459, z: 544 },
      { modelId: 'bed_medieval', name: 'Royal Guest Bed', examine: 'Silk pillows.', plane: 1, x: 440, z: 523 },
      { modelId: 'wardrobe', name: 'Guest Wardrobe', examine: 'Polished oak.', plane: 1, x: 437, z: 526 },
      { modelId: 'grandfather_clock', name: 'Upper Hall Clock', examine: 'Gold pendulum.', plane: 1, x: 458, z: 520 },
      { modelId: 'potted_plant', name: 'Upper Fern', examine: 'Decorates the balcony hall.', plane: 1, x: 448, z: 551 },
      { modelId: 'potted_plant', name: 'Upper Fern', examine: 'Decorates the balcony hall.', plane: 1, x: 452, z: 551 },
    ],
  });

  // Open Central Palace Courtyard Garden + North Archery Yard + NE Drain Grate + East Rose Garden!
  wb.fillRect(0, 444, 527, 456, 540, TileUnderlay.GRASS_MEADOW, TileOverlay.NONE, true);
  paintCrispRoad(wb, [[450, 527], [450, 540]], TileOverlay.CASTLE_FLAGSTONE, 2);
  paintCrispRoad(wb, [[444, 534], [456, 534]], TileOverlay.CASTLE_FLAGSTONE, 2);
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Palace Courtyard Fountain', examine: 'Tranquil marble fountain in the sunlit palace garden.', x: 449, z: 533, actions: ['Fill-bucket', 'Examine'] });
  wb.addTreeGrove([{ x: 453, z: 530, kind: 'regular' }]);
  for (const [fx, fz] of [[446, 529], [454, 529], [446, 538], [454, 538]]) {
    wb.addProp({ modelId: 'flowerbed_ring', name: 'Royal Flowerbed', examine: 'Blooming roses.', x: fx, z: fz, solid: false });
  }
  for (const [bx, bz, rot] of [[447, 532, 0], [453, 532, 0], [447, 536, 2], [453, 536, 2]] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'bench', name: 'Courtyard Marble Bench', examine: 'Overlooks the palace fountain.', x: bx, z: bz, rotation: rot });
  }
  for (const [lx, lz] of [[445, 528], [455, 528], [445, 539], [455, 539]]) {
    wb.addProp({ modelId: 'standing_brazier', name: 'Courtyard Royal Brazier', examine: 'Wrought-iron palace garden brazier.', x: lx, z: lz });
  }
  for (const [hx, hz] of [[448, 528], [452, 528], [448, 539], [452, 539]]) {
    wb.addProp({ modelId: 'hedge', name: 'Topiary Hedge', examine: 'Sculpted royal boxwood.', x: hx, z: hz });
  }
  wb.fillRect(0, 438, 512, 462, 517, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, true);
  for (const ax of [441, 445, 455, 459]) {
    wb.addProp({ modelId: 'archery_target', name: 'Archery target', examine: 'Used by Varrock Palace archers.', x: ax, z: 513 });
    wb.addProp({ modelId: 'combat_dummy', name: 'Training dummy', examine: 'Battered by palace guards.', x: ax, z: 516 });
  }
  wb.addProp({
    modelId: 'drain_grate', category: 'drain_grate', name: 'Drain',
    examine: 'A rusty iron drain beneath the palace kitchen pipe. Something glints below...',
    x: 465, z: 521, solid: false, actions: ['Search', 'Examine'], questTag: 'demon_slayer_drain',
  });
  wb.addFencePen(466, 524, 482, 546, { kind: 'wall_hedge', gate: { x: 466, z: 534, edge: 'W', kind: 'gate_iron' }, underlay: TileUnderlay.GRASS_MEADOW });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Rose Garden Fountain', examine: 'Ornate fountain of the Palace Rose Garden.', x: 473, z: 534, actions: ['Fill-bucket', 'Examine'] });
  for (const [fx, fz] of [[469, 527], [478, 527], [469, 541], [478, 541]]) {
    wb.addProp({ modelId: 'flowerbed_ring', name: 'Palace Rosebed', examine: 'Vibrant red and white Varrock roses.', x: fx, z: fz, solid: false });
  }
  wb.addProp({ modelId: 'bench', name: 'Garden bench', examine: 'Overlooks the palace roses.', x: 474, z: 529 });
  wb.addProp({ modelId: 'bench', name: 'Garden bench', examine: 'Overlooks the palace roses.', x: 474, z: 541, rotation: 2 });

  // 7. VARROCK SQUARE CENTERPIECE & SEWERS MANHOLE
  wb.addProp({ modelId: 'varrock_fountain', category: 'fountain', name: 'Varrock Fountain', examine: 'Quatrefoil stone fountain guarded by four statues of Varrock heroes.', x: 447, z: 590, actions: ['Fill-bucket', 'Examine'] });
  for (const [sx, sz, rot] of [[445, 588, 0], [451, 588, 1], [451, 594, 2], [445, 594, 3]] as [number, number, TileRotation][]) {
    wb.addProp({ modelId: 'statue_knight', name: 'Hero statue', examine: 'Honors the defenders of Varrock.', x: sx, z: sz, width: 1, depth: 1, rotation: rot });
  }
  wb.addProp({ modelId: 'bazaar_tent_striped', category: 'scenery', name: "Gypsy Aris's Tent", examine: 'Blue-and-white striped fortune-teller tent in Varrock Square.', x: 441, z: 585, width: 2, depth: 2, solid: true, actions: ['Examine'] });
  wb.addProp({ modelId: 'market_stall_silk', category: 'market_stall', name: "Baraek's Fur Stall", examine: 'Fine bear and wolf furs from across Gielinor.', x: 441, z: 594, width: 1, depth: 1, rotation: 1, actions: ['Steal-from', 'Examine'], resourceType: 'silk' });
  for (const [mx, nm, mid] of [
    [442, 'Varrock Silk Stall', 'market_stall_silk'], [445, 'Varrock Bakery Stall', 'market_stall_bakery'],
    [452, 'Varrock Spice Stall', 'market_stall_silk'], [455, 'Varrock Bread Stall', 'market_stall_bakery'],
  ] as [number, string, string][]) {
    wb.addProp({ modelId: mid, category: 'market_stall', name: nm, examine: 'Bustling Varrock Square market stall.', x: mx, z: 581, width: 1, depth: 1, actions: ['Examine'] });
  }
  wb.addProp({ modelId: 'wooden_cart', name: 'Merchant cart', examine: 'Laden with Varrock goods.', x: 438, z: 589 });
  for (const [lx, lz] of [[444, 584], [454, 584], [444, 596], [454, 596]]) wb.addProp({ modelId: 'lamp_post', name: 'Square lantern', examine: 'Wrought-iron lantern.', x: lx, z: lz });
  wb.addProp({
    modelId: 'trapdoor_open', category: 'trapdoor', name: 'Manhole (Varrock Sewers)',
    examine: 'Descends into the dank Varrock Sewers (Moss Giants & Bryophyta!).',
    x: 468, z: 566, solid: false, actions: ['Climb-down', 'Examine'],
    transition: { kind: 'trapdoor', fromPlane: 0, fromX: 468, fromZ: 566, downDest: { ...DUNGEON_PORTALS.varrockSewers.entry } },
  });

  // 8. COZY AUTHENTIC VARROCK BANKS, MUSEUM, CHURCH & SHOPS (5x5-7x7 SHOPS & NOTCHED LANDMARKS!)

  // [1] Varrock West Bank (415..424, 579..587 — Notched L-corner stone bank w/ 5 booths + Collection Box + Vault Stairs!)
  wb.buildCompositeStructure({
    name: 'Varrock West Bank',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'hip_slate',
    roofColor: '#4E5866',
    wallColor: '#989790',
    floors: [{
      plane: 0,
      shapes: [{ minX: 415, maxX: 424, minZ: 579, maxZ: 587 }],
      cutouts: [{ minX: 415, maxX: 416, minZ: 579, maxZ: 580 }],
      floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    }],
    towers: [],
    openings: [{ plane: 0, x: 419, z: 587, edge: 'S' }, { plane: 0, x: 420, z: 587, edge: 'S' }, { plane: 0, x: 424, z: 583, edge: 'E' }],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock West Bank teller booth.', x: 418, z: 582, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock West Bank teller booth.', x: 419, z: 582, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock West Bank teller booth.', x: 420, z: 582, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock West Bank teller booth.', x: 421, z: 582, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock West Bank teller booth.', x: 422, z: 582, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Grand Exchange Collection Box', examine: 'Collect GE offers right from Varrock West Bank.', x: 423, z: 586, actions: ['Collect', 'Bank', 'Examine'] },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Vault Stairs', examine: 'Descends to the locked Varrock West Bank basement vault.', x: 416, z: 586, actions: ['Examine'] },
      { modelId: 'rug_woven_oval', name: 'Bank Carpet', examine: 'Velvet runner.', x: 420, z: 584, solid: false },
      { modelId: 'study_desk_scrolls', name: 'Banker Ledger Desk', examine: 'Gold account ledgers.', x: 418, z: 580 },
      { modelId: 'stronghold_chest', category: 'scenery', name: 'Bullion Chest', examine: 'Overflowing with Varrock coins.', x: 423, z: 580 },
      { modelId: 'potted_plant', name: 'Bank Fern', examine: 'Trimmed marble planter.', x: 416, z: 584 },
      { modelId: 'torch_sconce', name: 'Bank Sconce', examine: 'Warm teller torchlight.', x: 415, z: 583, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Bank Sconce', examine: 'Warm teller torchlight.', x: 424, z: 580, rotation: 3, solid: false },
    ],
  });

  // [2] Varrock West Anvil Smithy (415..422, 598..604 — 8x7)
  wb.buildCompositeStructure({
    name: 'Varrock Smithy',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'slate_gable',
    roofColor: '#5E6168',
    wallColor: '#94928B',
    floors: [{ plane: 0, shapes: [{ minX: 415, maxX: 422, minZ: 598, maxZ: 604 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    towers: [],
    openings: [{ plane: 0, x: 418, z: 598, edge: 'N' }],
    props: [
      { modelId: 'anvil', category: 'anvil', name: 'Anvil', examine: 'Classic Varrock smithing anvil.', x: 416, z: 600, actions: ['Smith', 'Examine'] },
      { modelId: 'anvil', category: 'anvil', name: 'Anvil', examine: 'Classic Varrock smithing anvil.', x: 420, z: 600, actions: ['Smith', 'Examine'] },
      { modelId: 'forge_bellows', name: 'Smithy bellows', examine: 'Fans hot coals.', x: 418, z: 603 },
      { modelId: 'weapon_rack', name: 'Finished blades', examine: 'Freshly hammered steel.', x: 416, z: 603 },
      { modelId: 'barrel', name: 'Quench barrel', examine: 'Cool water for hot blades.', x: 421, z: 603 },
      { modelId: 'standing_brazier', name: 'Smithy Coal Brazier', examine: 'Glowing red-hot smithing coals.', x: 421, z: 599 },
      { modelId: 'crate', name: 'Iron Bar Crate', examine: 'Stacked bronze and iron ingots.', x: 415, z: 601 },
      { modelId: 'torch_sconce', name: 'Smithy Wall Torch', examine: 'Lights the anvils.', x: 415, z: 599, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Smithy Wall Torch', examine: 'Lights the anvils.', x: 422, z: 599, rotation: 3, solid: false },
    ],
  });

  // [3] Varrock East Bank (483..492, 598..605 — Notched 10x8 stone bank w/ 5 booths!)
  wb.buildCompositeStructure({
    name: 'Varrock East Bank',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'hip_slate',
    roofColor: '#4E5866',
    wallColor: '#989790',
    floors: [{
      plane: 0,
      shapes: [{ minX: 483, maxX: 492, minZ: 598, maxZ: 605 }],
      cutouts: [{ minX: 491, maxX: 492, minZ: 604, maxZ: 605 }],
      floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    }],
    towers: [],
    openings: [{ plane: 0, x: 487, z: 598, edge: 'N' }, { plane: 0, x: 488, z: 598, edge: 'N' }],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock East Bank.', x: 485, z: 602, rotation: 2, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock East Bank.', x: 486, z: 602, rotation: 2, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock East Bank.', x: 487, z: 602, rotation: 2, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock East Bank.', x: 488, z: 602, rotation: 2, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Varrock East Bank.', x: 489, z: 602, rotation: 2, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Collection Box', examine: 'Grand Exchange Collection Box.', x: 484, z: 599, actions: ['Collect', 'Bank', 'Examine'] },
      { modelId: 'rug_woven_oval', name: 'Bank Rug', examine: 'Red wool runner.', x: 487, z: 600, solid: false },
      { modelId: 'potted_plant', name: 'Potted fern', examine: 'Bank greenery.', x: 491, z: 599 },
      { modelId: 'stronghold_chest', category: 'scenery', name: 'Bank Vault Chest', examine: 'Iron-bound strongbox.', x: 484, z: 604 },
      { modelId: 'study_desk_scrolls', name: 'Teller Desk', examine: 'East Bank account books.', x: 489, z: 604 },
      { modelId: 'torch_sconce', name: 'Bank Wall Torch', examine: 'Warm teller glow.', x: 483, z: 600, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Bank Wall Torch', examine: 'Warm teller glow.', x: 492, z: 601, rotation: 3, solid: false },
    ],
  });

  // [4] Varrock Museum (475..485, 570..582 — Full 3-Level P0/P1/P2 History & Rare Relics Museum!)
  wb.buildCompositeStructure({
    name: 'Varrock Museum',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'hip_slate',
    roofColor: '#56606E',
    wallColor: '#A4A096',
    floors: [
      { plane: 0, shapes: [{ minX: 475, maxX: 485, minZ: 570, maxZ: 582 }], floorOverlay: TileOverlay.CHECKER_MARBLE, floorPatches: [{ minX: 478, maxX: 483, minZ: 581, maxZ: 582, overlay: TileOverlay.CASTLE_FLAGSTONE }] },
      { plane: 1, shapes: [{ minX: 475, maxX: 485, minZ: 570, maxZ: 582 }], floorOverlay: TileOverlay.CAVE_FLOOR },
      { plane: 2, shapes: [{ minX: 475, maxX: 485, minZ: 570, maxZ: 582 }], floorOverlay: TileOverlay.TIMBER_PLANK, floorPatches: [{ minX: 478, maxX: 482, minZ: 574, maxZ: 578, overlay: TileOverlay.RED_CARPET }] },
    ],
    roofParts: [{ minX: 475, maxX: 485, minZ: 570, maxZ: 582, plane: 2, roofStyle: 'hip_slate', roofColor: '#56606E' }],
    towers: [],
    doors: [{ plane: 0, x: 480, z: 582, edge: 'S', kind: 'door_wood' }, { plane: 0, x: 481, z: 582, edge: 'S', kind: 'door_wood' }],
    partitions: [
      { plane: 0, axis: 'H', fixed: 575, from: 475, to: 485, edge: 'S', gaps: [{ at: 480, kind: 'wall_archway' }] },
    ],
    props: [
      { modelId: 'shop_counter_wood', name: 'Curator Reception', examine: "Haig Halen's Museum desk.", x: 479, z: 580 },
      { modelId: 'study_desk_scrolls', name: 'Digsite Specimen Table', examine: 'Clean ancient finds here.', x: 477, z: 572 },
      { modelId: 'study_desk_scrolls', name: 'Display Case: Shield of Arrav', examine: 'Aims to display the legendary Shield of Arrav!', x: 483, z: 572 },
      { modelId: 'statue_knight', name: 'Ancient Arrav Exhibit', examine: 'Restored First Age relic.', x: 480, z: 573, width: 1, depth: 1 },
      { modelId: 'bookcase', name: 'Natural History Archives', examine: 'Catalogues of Gielinor fauna.', x: 476, z: 577 },
      { modelId: 'bookcase', name: 'Archaeology Scrolls', examine: 'Digsite research notes.', x: 484, z: 577 },
      { modelId: 'armor_stand', name: 'Historical Plate Exhibit', examine: 'Third Age display.', x: 476, z: 581 },
      { modelId: 'weapon_rack', name: 'Ancient Arms Exhibit', examine: 'Historic swords.', x: 484, z: 581 },
      { modelId: 'rug_woven_oval', name: 'Museum Foyer Carpet', examine: 'Velvet gallery carpet.', x: 480, z: 578, solid: false },
      { modelId: 'rug_woven_oval', name: 'North Exhibit Carpet', examine: 'Crimson gallery runner.', x: 480, z: 572, solid: false },
      { modelId: 'potted_plant', name: 'Museum Fern', examine: 'Decorative urn.', x: 476, z: 574 },
      { modelId: 'potted_plant', name: 'Museum Fern', examine: 'Decorative urn.', x: 484, z: 574 },
      { modelId: 'bench', name: 'Gallery Viewing Bench', examine: 'Rest while studying history.', x: 482, z: 579 },
      { modelId: 'torch_sconce', name: 'Gallery Torch', examine: 'Warm museum lighting.', x: 475, z: 579, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Gallery Torch', examine: 'Warm museum lighting.', x: 485, z: 579, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Exhibit Torch', examine: 'Warm museum lighting.', x: 480, z: 570, rotation: 0, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Museum Stairs', examine: 'Climbs to the 1st-floor History Gallery.', plane: 0, x: 476, z: 571, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 476, fromZ: 571, upDest: { plane: 1, x: 477, z: 571 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Museum Stairs', examine: 'Climbs to the Rare Relics Floor or descends to Ground Exhibition.', plane: 1, x: 476, z: 571, actions: ['Climb-up', 'Climb-down', 'Examine'], transition: { kind: 'stairs_both', fromPlane: 1, fromX: 476, fromZ: 571, upDest: { plane: 2, x: 477, z: 571 }, downDest: { plane: 0, x: 477, z: 571 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Museum Stairs', examine: 'Descends to the 1st-floor History Gallery.', plane: 2, x: 476, z: 571, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 476, fromZ: 571, downDest: { plane: 1, x: 477, z: 571 } } },
      // P1 History Gallery — Crisp 3x4 Grid of Pedestal Display Cases (matching osrs.world c02-varrock-museum-p1!)
      { modelId: 'study_desk_scrolls', name: 'Exhibit Case: First Age', examine: 'Illuminated First Age pottery and glyphs.', plane: 1, x: 477, z: 573 },
      { modelId: 'armor_stand', name: 'Exhibit Case: Ancient Bronze', examine: 'Restored First Age bronze plate.', plane: 1, x: 479, z: 573 },
      { modelId: 'statue_knight', name: 'Exhibit Case: Hero Arrav', examine: 'Marble bust of the defender of Varrock.', plane: 1, x: 481, z: 573, width: 1, depth: 1 },
      { modelId: 'study_desk_scrolls', name: 'Exhibit Case: Zarosian Seals', examine: 'Recovered from the Senntisten Digsite.', plane: 1, x: 483, z: 573 },
      { modelId: 'study_desk_scrolls', name: 'Exhibit Case: Kudos Plaque', examine: 'Records museum achievements.', plane: 1, x: 477, z: 576 },
      { modelId: 'study_desk_scrolls', name: 'Exhibit Case: Dragonkin Relics', examine: 'Ancient obsidian inscriptions.', plane: 1, x: 479, z: 576 },
      { modelId: 'statue_knight', name: 'Exhibit Case: Saradomin Paladin', examine: 'Second Age marble statuary.', plane: 1, x: 481, z: 576, width: 1, depth: 1 },
      { modelId: 'armor_stand', name: 'Exhibit Case: Third Age Plate', examine: 'Pristine white ceremonial plate.', plane: 1, x: 483, z: 576 },
      { modelId: 'armor_stand', name: 'Exhibit Case: Misthalin Mail', examine: 'Historic Varrock chainmail.', plane: 1, x: 477, z: 579 },
      { modelId: 'study_desk_scrolls', name: 'Exhibit Case: Runestone Tablets', examine: 'Early runecrafting discoveries.', plane: 1, x: 479, z: 579 },
      { modelId: 'study_desk_scrolls', name: 'Exhibit Case: Imcando Artifacts', examine: 'Forged beneath Ice Mountain.', plane: 1, x: 481, z: 579 },
      { modelId: 'weapon_rack', name: 'Exhibit Case: Historic Blades', examine: 'Ancient ceremonial longswords.', plane: 1, x: 483, z: 579 },
      { modelId: 'bookcase', name: 'Royal Archives', examine: 'Rare manuscripts.', plane: 1, x: 484, z: 571 },
      { modelId: 'torch_sconce', name: 'Upper Gallery Sconce', examine: 'Warm museum lighting.', plane: 1, x: 475, z: 576, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Gallery Sconce', examine: 'Warm museum lighting.', plane: 1, x: 485, z: 576, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Gallery Sconce', examine: 'Warm museum lighting.', plane: 1, x: 480, z: 570, rotation: 0, solid: false },
      // NEW P2 Rare Relics & Shield of Arrav Curator's Floor!
      { modelId: 'stronghold_chest', name: 'Shield of Arrav Ornate Showcase', examine: 'Velvet-lined reliquary celebrating the restored Shield of Arrav!', plane: 2, x: 480, z: 576 },
      { modelId: 'study_desk_scrolls', name: 'Dragonkin Codex Showcase', examine: 'Illuminated display case of rare Third Age relics.', plane: 2, x: 480, z: 574 },
      { modelId: 'candelabra_stand', name: 'Showcase Candelabra', examine: 'Illuminates the Shield of Arrav reliquary.', plane: 2, x: 479, z: 575 },
      { modelId: 'candelabra_stand', name: 'Showcase Candelabra', examine: 'Illuminates the Shield of Arrav reliquary.', plane: 2, x: 481, z: 575 },
      { modelId: 'statue_knight', name: 'East Marble Plinth (North)', examine: 'Spotlit marble monument of ancient Varrock kings.', plane: 2, x: 484, z: 574, width: 1, depth: 1 },
      { modelId: 'statue_knight', name: 'East Marble Plinth (South)', examine: 'Spotlit marble monument of First Age guardians.', plane: 2, x: 484, z: 578, width: 1, depth: 1 },
      { modelId: 'candelabra_stand', name: 'Plinth Lamp', examine: 'Gilded museum brass lamp.', plane: 2, x: 484, z: 576 },
      { modelId: 'study_desk_scrolls', name: "Curator's Archive Desk", examine: 'Rare relic appraisals and royal charters.', plane: 2, x: 480, z: 580 },
      { modelId: 'bookcase', name: 'Forbidden Chronicles', examine: 'Locked volumes of ancient Gielinor.', plane: 2, x: 484, z: 571 },
      { modelId: 'bookcase', name: 'Curator Vault Shelves', examine: 'Catalogues of priceless finds.', plane: 2, x: 476, z: 581 },
      { modelId: 'armor_stand', name: 'Ceremonial Guild Armour', examine: 'Museum masterwork exhibit.', plane: 2, x: 484, z: 581 },
      { modelId: 'royal_tapestry_banner', name: 'Curator Royal Portrait', examine: 'Tapestry of King Roald and Queen Ellamaria.', plane: 2, x: 480, z: 570, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Varrock Heritage Banner', examine: 'Heraldry of the Varrock Museum.', plane: 2, x: 478, z: 570, rotation: 0, solid: false },
      { modelId: 'banner_varrock', name: 'Varrock Heritage Banner', examine: 'Heraldry of the Varrock Museum.', plane: 2, x: 482, z: 570, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Relic Floor Sconce', examine: 'Warm golden light.', plane: 2, x: 475, z: 576, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Relic Floor Sconce', examine: 'Warm golden light.', plane: 2, x: 485, z: 576, rotation: 3, solid: false },
    ],
  });

  // [5] Varrock Church (493..503, 563..573 — T-shaped w/ `church_belltower` + 10 pews!)
  wb.buildCompositeStructure({
    name: 'Varrock Church',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'slate_gable',
    roofColor: '#485260',
    wallColor: '#8E8D86',
    floors: [{
      plane: 0,
      shapes: [
        { minX: 493, maxX: 503, minZ: 565, maxZ: 572 },
        { minX: 496, maxX: 500, minZ: 562, maxZ: 565 },
      ],
      floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
      floorPatches: [{ minX: 494, maxX: 501, minZ: 568, maxZ: 569, overlay: TileOverlay.BLUE_CARPET }],
    }],
    roofParts: [
      { minX: 493, maxX: 503, minZ: 565, maxZ: 572, roofStyle: 'slate_gable', ridgeAxis: 'x', roofColor: '#485260' },
      { minX: 496, maxX: 500, minZ: 562, maxZ: 565, roofStyle: 'slate_gable', ridgeAxis: 'z', roofColor: '#485260' },
    ],
    towers: [],
    doors: [{ plane: 0, x: 493, z: 568, edge: 'W', kind: 'door_wood' }],
    windows: [
      { plane: 0, x: 495, z: 572, edge: 'S', stained: true },
      { plane: 0, x: 499, z: 572, edge: 'S', stained: true },
      { plane: 0, x: 503, z: 568, edge: 'E', stained: true },
    ],
    props: [
      { modelId: 'church_belltower', name: 'Church Bell Tower', examine: 'Rings out across eastern Varrock.', x: 494, z: 566 },
      { modelId: 'church_altar', category: 'altar', name: 'Saradomin Altar', examine: 'Restore your Prayer points at Varrock Church.', x: 502, z: 568, rotation: 3, actions: ['Pray-at', 'Examine'] },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 495, z: 566, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 497, z: 566, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 499, z: 566, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 495, z: 567, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 497, z: 567, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 495, z: 570, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 497, z: 570, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 499, z: 570, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 495, z: 571, rotation: 1 },
      { modelId: 'pew', name: 'Wooden pew', examine: 'Church pew.', x: 497, z: 571, rotation: 1 },
      { modelId: 'bookcase', name: 'Hymnals', examine: 'Sermons of Saradomin.', x: 498, z: 563 },
      { modelId: 'study_desk_scrolls', name: 'Church Lectern', examine: 'Open Saradomin scripture.', x: 499, z: 564 },
      { modelId: 'rug_woven_oval', name: 'Sanctuary Rug', examine: 'Blue sacred runner.', x: 498, z: 568, solid: false },
      { modelId: 'potted_plant', name: 'Altar Lilies', examine: 'White sanctuary lilies.', x: 502, z: 566 },
      { modelId: 'potted_plant', name: 'Altar Lilies', examine: 'White sanctuary lilies.', x: 502, z: 571 },
      { modelId: 'torch_sconce', name: 'Sanctuary Torch', examine: 'Warm chapel candle-glow.', x: 495, z: 565, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Sanctuary Torch', examine: 'Warm chapel candle-glow.', x: 496, z: 572, rotation: 2, solid: false },
    ],
  });
  for (const [gx, gz] of [[497, 575], [500, 575], [503, 575], [498, 578], [502, 578]]) {
    wb.addProp({ modelId: 'tombstone', name: 'Gravestone', examine: 'Weathered Varrock memorial.', x: gx, z: gz });
  }

  // [6] Zaff's Superior Staffs (432..437, 576..582 — Cozy 6x7 weathered Varrock stone!)
  buildCozyHouse(wb, {
    name: "Zaff's Superior Staffs", minX: 432, maxX: 437, minZ: 576, maxZ: 582, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'hip_slate', roofColor: '#5E6168',
    props: [
      { modelId: 'shop_counter_wood', name: "Zaff's Counter", examine: 'Displays gleaming magical staves.', x: 433, z: 579, rotation: 1 },
      { modelId: 'shop_shelves_stocked', name: 'Staff Rack', examine: 'Air, water, earth and fire staves.', x: 433, z: 577 },
      { modelId: 'study_desk_scrolls', name: 'Arcane Workbench', examine: 'Carved runes and battlestaff orbs.', x: 436, z: 577 },
      { modelId: 'barrel', name: 'Orb barrel', examine: 'Packed with glass orbs.', x: 433, z: 581 },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_staff', name: "Zaff's Staffs Sign", examine: "Zaff's Superior Staffs.", x: 438, z: 577, solid: false });

  // [7] Thessalia's Fine Clothes (437..443, 599..604 — Cozy 7x6!)
  buildCozyHouse(wb, {
    name: "Thessalia's Fine Clothes", minX: 437, maxX: 443, minZ: 599, maxZ: 604, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A',
    props: [
      { modelId: 'shop_counter_wood', name: 'Tailor Counter', examine: 'Silks, tunics and capes.', x: 440, z: 603 },
      { modelId: 'wardrobe', name: 'Fine Wardrobe', examine: 'Varrock silk robes.', x: 438, z: 600 },
      { modelId: 'shop_shelves_stocked', name: 'Fabric Shelves', examine: 'Bolts of dyed cloth.', x: 442, z: 600 },
      { modelId: 'rug_woven_oval', name: 'Fitting Rug', examine: 'Plush velvet rug.', x: 440, z: 601, solid: false },
    ],
  });

  // [8] Varrock General Store (450..456, 599..604 — Cozy 7x6!)
  buildCozyHouse(wb, {
    name: 'Varrock General Store', minX: 450, maxX: 456, minZ: 599, maxZ: 604, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#5E6168',
    props: [
      { modelId: 'shop_counter_wood', name: 'Store Counter', examine: 'General supplies for travellers.', x: 452, z: 603 },
      { modelId: 'shop_shelves_stocked', name: 'Stocked Shelves', examine: 'Tinderboxes, buckets, pots and hammers.', x: 451, z: 600 },
      { modelId: 'shop_shelves_stocked', name: 'Stocked Shelves', examine: 'Ropes, knives and chisels.', x: 455, z: 600 },
      { modelId: 'crate', name: 'Supply Crate', examine: 'Fresh inventory.', x: 451, z: 603 },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_general', name: 'General Store Sign', examine: 'Varrock General Store.', x: 451, z: 598, solid: false });

  // [9] Lowe's Archery Emporium (459..466, 582..588 — Cozy 8x7 w/ `archery_target`!)
  buildCozyHouse(wb, {
    name: "Lowe's Archery Emporium", minX: 459, maxX: 466, minZ: 582, maxZ: 588, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A',
    props: [
      { modelId: 'shop_counter_wood', name: 'Bowyer Counter', examine: 'Bows, arrows and studded leather.', x: 462, z: 584 },
      { modelId: 'shop_shelves_stocked', name: 'Arrow Shelves', examine: 'Bundles of bronze to adamant arrows.', x: 460, z: 583 },
      { modelId: 'archery_target', name: 'Archery Target', examine: "Test your bow aim inside Lowe's!", x: 465, z: 583 },
      { modelId: 'archery_target', name: 'Archery Target', examine: 'Bristling with practice arrows.', x: 465, z: 587 },
    ],
  });

  // [10] Horvik's Armour Shop (460..467, 595..603 — Compact L-shaped w/ Anvil Courtyard!)
  wb.buildCompositeStructure({
    name: "Horvik's Armour Shop",
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'slate_gable',
    roofColor: '#5E6168',
    wallColor: '#94928B',
    floors: [{ plane: 0, shapes: [{ minX: 460, maxX: 467, minZ: 595, maxZ: 599 }, { minX: 464, maxX: 467, minZ: 599, maxZ: 603 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    roofParts: [
      { minX: 460, maxX: 467, minZ: 595, maxZ: 599, roofStyle: 'slate_gable', ridgeAxis: 'x', roofColor: '#5E6168' },
      { minX: 464, maxX: 467, minZ: 599, maxZ: 603, roofStyle: 'slate_gable', ridgeAxis: 'z', roofColor: '#5E6168' },
    ],
    towers: [],
    doors: [{ plane: 0, x: 460, z: 597, edge: 'W', kind: 'door_wood' }],
    props: [
      { modelId: 'shop_counter_wood', name: "Horvik's Counter", examine: 'Finest chainbodies and platebodies.', x: 464, z: 597 },
      { modelId: 'armor_stand', name: 'Steel Plate Display', examine: 'Gleaming Varrock steel.', x: 462, z: 596 },
      { modelId: 'armor_stand', name: 'Mithril Armour Stand', examine: 'Deep blue mithril mail.', x: 466, z: 601 },
      { modelId: 'anvil', category: 'anvil', name: "Horvik's Anvil", examine: 'Used to repair dented plate.', x: 465, z: 602, actions: ['Smith', 'Examine'] },
      { modelId: 'rug_woven_oval', name: 'Armoury Rug', examine: 'Heavy wool display runner.', x: 462, z: 597, solid: false },
      { modelId: 'standing_brazier', name: 'Armoury Brazier', examine: 'Warms the stone armoury.', x: 466, z: 596 },
      { modelId: 'weapon_rack', name: 'Shield & Mace Rack', examine: 'Freshly polished steel.', x: 461, z: 599 },
      { modelId: 'crate', name: 'Chainmail Crate', examine: 'Oiled steel links.', x: 467, z: 602 },
      { modelId: 'torch_sconce', name: 'Armoury Torch', examine: 'Illuminates the plate displays.', x: 463, z: 595, rotation: 0, solid: false },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_shield', name: "Horvik's Sign", examine: "Horvik's Armour Shop.", x: 459, z: 596, solid: false });

  // [11] Varrock Swordshop (436..442, 610..615 — Cozy 2F Swordshop w/ P0 BLUE_CARPET & P1 3-Bed Upstairs!)
  buildCozyHouse(wb, {
    name: 'Varrock Swordshop', minX: 436, maxX: 442, minZ: 610, maxZ: 615, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#5E6168', floorOverlay: TileOverlay.BLUE_CARPET,
    props: [
      { modelId: 'shop_counter_wood', name: 'Sword Counter', examine: 'Daggers, swords and longswords.', x: 437, z: 612, rotation: 1 },
      { modelId: 'weapon_rack', name: 'Sword Rack', examine: 'Bronze through adamant blades.', x: 437, z: 611 },
      { modelId: 'weapon_rack', name: 'Longsword Rack', examine: 'Razor-sharp Varrock steel.', x: 441, z: 611 },
      { modelId: 'anvil', category: 'anvil', name: 'Grindstone Anvil', examine: 'For honing sword edges.', x: 437, z: 614, actions: ['Smith', 'Examine'] },
    ],
    secondFloor: {
      floorOverlay: TileOverlay.BLUE_CARPET,
      stairsX: 441, stairsZ: 614, landingX: 440, landingZ: 614,
      props: [
        { modelId: 'bed_medieval', name: 'Swordsmith Bed', examine: 'Tidy blue-blanketed bunk.', x: 437, z: 611 },
        { modelId: 'bed_medieval', name: 'Apprentice Bed', examine: 'Cozy upstairs cot.', x: 437, z: 613 },
        { modelId: 'bed_medieval', name: 'Apprentice Bed', examine: 'Cozy upstairs cot.', x: 437, z: 615 },
        { modelId: 'wardrobe', name: 'Swordsmith Wardrobe', examine: 'Spare tunics and leather aprons.', x: 441, z: 611 },
        { modelId: 'rug_woven_oval', name: 'Upstairs Runner', examine: 'Soft woven blue runner.', x: 439, z: 612, solid: false },
        { modelId: 'torch_sconce', name: 'Upstairs Sconce', examine: 'Warm indoor flame.', x: 436, z: 612, rotation: 1, solid: false },
      ],
    },
  });
  wb.addProp({ modelId: 'shop_sign_sword', name: 'Swordshop Sign', examine: 'Varrock Swordshop.', x: 443, z: 611, solid: false });

  // [12] Varrock Apothecary (427..433, 611..617 — Cozy 7x7!)
  buildCozyHouse(wb, {
    name: 'Varrock Apothecary', minX: 427, maxX: 433, minZ: 611, maxZ: 617, doorEdge: 'W', wallKind: 'wall_tudor', roofStyle: 'slate_gable', roofColor: '#566270',
    props: [
      { modelId: 'shop_counter_wood', name: 'Apothecary Counter', examine: 'Brews Strength & Cadava potions.', x: 430, z: 614 },
      { modelId: 'witch_shelf_ingredients', name: 'Ingredient Shelves', examine: "Limpwurt roots, red spiders' eggs & vials.", x: 428, z: 612 },
      { modelId: 'cauldron_witch', name: 'Brewing Cauldron', examine: 'Bubbles with medicinal herbs.', x: 432, z: 612 },
      { modelId: 'study_desk_scrolls', name: 'Alchemy Desk', examine: "Recipes for Romeo & Juliet's Cadava potion.", x: 431, z: 616 },
    ],
  });

  // [13] Aubury's Rune Shop (473..480, 615..621 — Cozy 8x7 + Synced Rune Essence Portal!)
  buildCozyHouse(wb, {
    name: "Aubury's Rune Shop", minX: 473, maxX: 480, minZ: 615, maxZ: 621, doorEdge: 'W', wallKind: 'wall_tudor', roofStyle: 'slate_gable', roofColor: '#4E586B',
    props: [
      { modelId: 'shop_counter_wood', name: "Aubury's Counter", examine: 'Stocked with elemental and mind runes.', x: 477, z: 618 },
      { modelId: 'bookcase', name: 'Runecrafting Tomes', examine: 'Research notes on the Rune Essence Mine.', x: 474, z: 616 },
      { modelId: 'study_desk_scrolls', name: 'Runic Study Desk', examine: 'Glowing runestone diagrams.', x: 479, z: 616 },
      {
        modelId: 'mysterious_ruins', category: 'portal', name: 'Rune Essence Portal',
        examine: "Aubury's arcane portal to the Rune Essence Mine!",
        x: 475, z: 620, solid: false, actions: ['Teleport', 'Examine'],
        transition: { kind: 'portal', fromPlane: 0, fromX: 475, fromZ: 620, portalDest: { ...DUNGEON_PORTALS.runeEssenceMine.entry } },
      },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_staff', name: "Aubury's Sign", examine: "Aubury's Rune Shop.", x: 472, z: 616, solid: false });

  // [14] Blue Moon Inn (449..459, 611..621 — Compact L-shaped 2F Tavern!)
  wb.buildCompositeStructure({
    name: 'Blue Moon Inn',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'gothic_steep',
    roofColor: '#5B442A',
    wallColor: '#9A968E',
    floors: [
      { plane: 0, shapes: [{ minX: 449, maxX: 459, minZ: 611, maxZ: 617 }, { minX: 449, maxX: 455, minZ: 617, maxZ: 621 }], floorOverlay: TileOverlay.TIMBER_PLANK, floorPatches: [{ minX: 450, maxX: 455, minZ: 613, maxZ: 618, overlay: TileOverlay.RED_CARPET }] },
      { plane: 1, shapes: [{ minX: 449, maxX: 459, minZ: 611, maxZ: 617 }, { minX: 449, maxX: 455, minZ: 617, maxZ: 621 }], floorOverlay: TileOverlay.TIMBER_PLANK },
    ],
    roofParts: [
      { minX: 449, maxX: 459, minZ: 611, maxZ: 617, plane: 1, roofStyle: 'gothic_steep', ridgeAxis: 'x', roofColor: '#5B442A' },
      { minX: 449, maxX: 455, minZ: 617, maxZ: 621, plane: 1, roofStyle: 'gothic_steep', ridgeAxis: 'z', roofColor: '#5B442A' },
    ],
    towers: [],
    doors: [{ plane: 0, x: 449, z: 614, edge: 'W', kind: 'door_wood' }, { plane: 0, x: 452, z: 621, edge: 'S', kind: 'door_wood' }],
    partitions: [{ plane: 1, axis: 'V', fixed: 454, from: 611, to: 617, edge: 'E', gaps: [{ at: 614, kind: 'door_wood' }] }],
    props: [
      { modelId: 'bar_counter', name: 'Blue Moon Bar', examine: 'Cold Varrock ale served for 2gp.', x: 453, z: 613 },
      { modelId: 'beer_keg', name: 'Ale Keg', examine: 'Freshly tapped barrel.', x: 451, z: 612 },
      { modelId: 'fireplace', name: 'Tavern Hearth', examine: 'Warms weary adventurers.', x: 458, z: 614 },
      { modelId: 'dining_table_feast', name: 'Tavern Table', examine: "Dr Harlow's favourite booth.", x: 451, z: 618 },
      { modelId: 'dining_table_feast', name: 'Center Dining Table', examine: 'Set upon the iconic crimson Blue Moon carpet.', x: 451, z: 615 },
      { modelId: 'dining_table_feast', name: 'South Taproom Table', examine: 'Bustling Varrock tavern table.', x: 454, z: 618 },
      { modelId: 'bar_counter', name: 'East Bar Counter', examine: 'Polished oak bar serving Varrock ale.', x: 456, z: 613 },
      { modelId: 'fireplace', name: 'North Taproom Hearth', examine: 'Roaring brick tavern fireplace.', x: 455, z: 611 },
      { modelId: 'cooking_range', category: 'range', name: 'Inn Stove', examine: 'Roasts stew and pies.', x: 457, z: 612, actions: ['Cook', 'Examine'] },
      { modelId: 'dining_table_feast', name: 'East Taproom Table', examine: 'Spilled stout and dice.', x: 456, z: 616 },
      { modelId: 'barrel', name: 'Stout Barrel', examine: 'Rich Varrock dark ale.', x: 458, z: 616 },
      { modelId: 'rug_woven_oval', name: 'Taproom Rug', examine: 'Warm tavern rug.', x: 453, z: 616, solid: false },
      { modelId: 'torch_sconce', name: 'Tavern Wall Torch', examine: 'Flickering inn light.', x: 449, z: 612, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Tavern Wall Torch', examine: 'Flickering inn light.', x: 459, z: 612, rotation: 3, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Inn Stairs', examine: 'Climbs to the Blue Moon upstairs rooms.', plane: 0, x: 454, z: 620, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 454, fromZ: 620, upDest: { plane: 1, x: 453, z: 620 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Inn Stairs', examine: 'Descends to the Blue Moon taproom.', plane: 1, x: 454, z: 620, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 1, fromX: 454, fromZ: 620, downDest: { plane: 0, x: 453, z: 620 } } },
      { modelId: 'bed_medieval', name: 'Guest Bed', examine: 'Clean straw mattress.', plane: 1, x: 451, z: 613 },
      { modelId: 'bed_medieval', name: 'East Guest Bed', examine: 'Overlooks south Varrock.', plane: 1, x: 457, z: 613 },
      { modelId: 'wardrobe', name: 'Guest Wardrobe', examine: 'Spare cloaks and quilts.', plane: 1, x: 450, z: 616 },
      { modelId: 'table', name: 'Upstairs Table', examine: 'Brass candlestick.', plane: 1, x: 452, z: 618 },
      { modelId: 'rug_woven_oval', name: 'Upstairs Landing Rug', examine: 'Soft woven carpet.', plane: 1, x: 452, z: 616, solid: false },
      { modelId: 'torch_sconce', name: 'Upstairs Inn Torch', examine: 'Warm lantern glow.', plane: 1, x: 449, z: 614, rotation: 1, solid: false },
      { modelId: 'pirate_chest_buried', category: 'scenery', name: 'Blue Moon Chest', examine: "A locked wooden chest belonging to Redbeard Frank's mate!", plane: 1, x: 457, z: 616, width: 1, depth: 1, actions: ['Open', 'Examine'], questTag: 'pirates_treasure_chest' },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_inn', name: 'Blue Moon Inn Sign', examine: 'The famous Blue Moon Inn.', x: 448, z: 613, solid: false });

  // [15] Dancing Donkey Inn (SE Varrock: 498..506, 623..629 — Cozy 9x7 2F!)
  buildCozyHouse(wb, {
    name: 'Dancing Donkey Inn', minX: 498, maxX: 506, minZ: 623, maxZ: 629, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A',
    props: [
      { modelId: 'bar_counter', name: 'Inn Bar', examine: 'Serves East Varrock locals.', x: 502, z: 624 },
      { modelId: 'beer_keg', name: 'Cider Keg', examine: 'Sweet Misthalin cider.', x: 500, z: 624 },
      { modelId: 'fireplace', name: 'Inn Fireplace', examine: 'Crackling hearth.', x: 505, z: 626 },
      { modelId: 'dining_table_feast', name: 'Common Table', examine: 'Busy evening table.', x: 500, z: 627 },
    ],
    secondFloor: {
      stairsX: 505, stairsZ: 624, landingX: 504, landingZ: 624,
      props: [
        { modelId: 'bed_medieval', name: 'Inn Bed', examine: 'Warm wool blankets.', x: 500, z: 625 },
        { modelId: 'bed_medieval', name: 'Inn Bed', examine: "Traveler's bunk.", x: 500, z: 628 },
        { modelId: 'wardrobe', name: 'Oak Chest', examine: 'Guest storage.', x: 504, z: 628 },
      ],
    },
  });
  wb.addProp({ modelId: 'shop_sign_inn', name: 'Dancing Donkey Sign', examine: 'The Dancing Donkey Inn.', x: 497, z: 625, solid: false });

  // [16] Phoenix Gang Hideout (474..483, 633..642 — L-shaped Shield of Arrav Hideout!)
  wb.buildCompositeStructure({
    name: 'Phoenix Gang Hideout',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'slate_gable',
    roofColor: '#484E58',
    wallColor: '#84827C',
    floors: [{ plane: 0, shapes: [{ minX: 474, maxX: 483, minZ: 633, maxZ: 638 }, { minX: 478, maxX: 483, minZ: 638, maxZ: 642 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    roofParts: [
      { minX: 474, maxX: 483, minZ: 633, maxZ: 638, roofStyle: 'slate_gable', ridgeAxis: 'x', roofColor: '#484E58' },
      { minX: 478, maxX: 483, minZ: 638, maxZ: 642, roofStyle: 'slate_gable', ridgeAxis: 'z', roofColor: '#484E58' },
    ],
    towers: [],
    doors: [{ plane: 0, x: 474, z: 635, edge: 'W', kind: 'door_wood' }],
    partitions: [{ plane: 0, axis: 'H', fixed: 638, from: 478, to: 483, edge: 'S', gaps: [{ at: 480, kind: 'door_wood' }] }],
    props: [
      { modelId: 'weapon_rack', name: 'Phoenix Weapons Store', examine: 'Smuggled steel blades.', x: 481, z: 634 },
      { modelId: 'study_desk_scrolls', name: "Straven's Ledger", examine: 'Phoenix Gang secret roster.', x: 476, z: 634 },
      { modelId: 'stronghold_chest', category: 'scenery', name: 'Phoenix Vault Chest', examine: 'Holds the right half of the Shield of Arrav!', x: 481, z: 641, actions: ['Open', 'Examine'], questTag: 'phoenix_shield_chest' },
      { modelId: 'crate', name: 'Contraband Crate', examine: 'Stolen Varrock goods.', x: 479, z: 640 },
      { modelId: 'table', name: 'Heist Planning Table', examine: 'Varrock vault sketches.', x: 479, z: 636 },
      { modelId: 'barrel', name: 'Smuggled Rum Barrel', examine: 'Marked from Port Sarim.', x: 482, z: 637 },
      { modelId: 'rug_woven_oval', name: 'Hideout Rug', examine: 'Faded crimson rug.', x: 478, z: 636, solid: false },
      { modelId: 'torch_sconce', name: 'Hideout Torch', examine: 'Dim smoky flame.', x: 483, z: 635, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Vault Torch', examine: 'Flickers beside the chest.', x: 483, z: 640, rotation: 3, solid: false },
    ],
  });

  // [17] Black Arm Gang Hideout (427..434, 629..636 — Cozy 8x8!)
  buildCozyHouse(wb, {
    name: 'Black Arm Gang Hideout', minX: 427, maxX: 434, minZ: 629, maxZ: 636, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#3E424A',
    props: [
      { modelId: 'weapon_rack', name: 'Black Arm Rack', examine: 'Crossbows and daggers.', x: 428, z: 630 },
      { modelId: 'cupboard_wood', category: 'cupboard', name: 'Black Arm Cupboard', examine: 'Conceals the left half of the Shield of Arrav!', x: 433, z: 635, actions: ['Open', 'Search', 'Examine'], questTag: 'black_arm_shield_cupboard' },
      { modelId: 'table', name: "Katrine's Table", examine: 'Heist blueprints spread across the wood.', x: 430, z: 633 },
      { modelId: 'crate', name: 'Stolen Crates', examine: 'Loot from Varrock alleys.', x: 428, z: 635 },
    ],
  });

  // [18] SE Varrock Chaos Temple (488..495, 635..643 — Cozy 8x9 Gothic!)
  buildCozyHouse(wb, {
    name: 'Varrock Chaos Temple', minX: 488, maxX: 495, minZ: 635, maxZ: 643, doorEdge: 'N',
    wallKind: 'wall_gothic', buildingStyle: 'gothic', roofStyle: 'gothic_steep', roofColor: '#36323A', wallColor: '#5B5962', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      { modelId: 'chaos_altar_wildy', category: 'altar', name: 'Chaos Altar', examine: 'An unholy altar dedicated to Zamorak.', x: 491, z: 641, actions: ['Pray-at', 'Examine'] },
      { modelId: 'pew', name: 'Dark Pew', examine: 'Charred wooden bench.', x: 490, z: 638 },
      { modelId: 'pew', name: 'Dark Pew', examine: 'Charred wooden bench.', x: 493, z: 638 },
      { modelId: 'table', name: 'Offering Table', examine: 'Holds a jug of dark wine.', x: 490, z: 641 },
      { modelId: 'torch_sconce', name: 'Red Torch', examine: 'Flickers ominously.', x: 495, z: 641, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Red Torch', examine: 'Flickers ominously.', x: 488, z: 641, rotation: 1, solid: false },
    ],
  });

  // [19] East Gate Guardhouse (500..506, 582..587 — Cozy 7x6!) + Tea Stall!
  buildCozyHouse(wb, {
    name: 'East Gate Guardhouse', minX: 500, maxX: 506, minZ: 582, maxZ: 587, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'hip_slate',
    props: [
      { modelId: 'weapon_rack', name: 'Guard Halberds', examine: 'East Gate armament.', x: 501, z: 583 },
      { modelId: 'armor_stand', name: 'Guard Armour', examine: 'Polished iron chain.', x: 505, z: 583 },
      { modelId: 'table', name: 'Duty Table', examine: 'East gate logbook.', x: 503, z: 585 },
    ],
  });
  wb.addProp({ modelId: 'market_stall_tea', category: 'market_stall', name: 'Tea stall', examine: 'Steaming hot Varrock tea (Lvl 5 Thieving).', x: 503, z: 591, actions: ['Steal-from', 'Examine'], resourceType: 'tea' });

  // [20] Fancy Dress Shop (499..505, 610..615 — Cozy 7x6!)
  buildCozyHouse(wb, {
    name: 'Fancy Dress Shop', minX: 499, maxX: 505, minZ: 610, maxZ: 615, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'hip_slate', roofColor: '#5E6168',
    props: [
      { modelId: 'shop_counter_wood', name: 'Costume Counter', examine: 'Fur-trimmed outfits and costumes.', x: 502, z: 612 },
      { modelId: 'wardrobe', name: 'Costume Wardrobe', examine: 'Bears, frogs and noble tunics.', x: 501, z: 611 },
      { modelId: 'shop_shelves_stocked', name: 'Hat Shelves', examine: 'Feathered Varrock caps.', x: 504, z: 611 },
    ],
  });

  // [21]–[45] 25 Crisp Cozy 5x5–6x7 Varrock Townhouses, Workshops & Slums (True OSRS scale w/ gardens & narrow alleys!)
  const varrockTownhouses: CozyHouseSpec[] = [
    { name: 'Varrock Estate Agent', minX: 475, maxX: 481, minZ: 555, maxZ: 560, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'hip_slate', roofColor: '#5E6168', props: [{ modelId: 'study_desk_scrolls', name: 'Property Deeds Desk', examine: 'Deeds to player-owned houses.', x: 478, z: 556 }, { modelId: 'bookcase', name: 'Deed Registry', examine: 'House plans across Gielinor.', x: 480, z: 556 }, { modelId: 'table', name: 'Client Table', examine: 'Architectural sketches.', x: 478, z: 559 }] },
    { name: 'Varrock Scholar House', minX: 487, maxX: 492, minZ: 585, maxZ: 590, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'bookcase', name: 'Scholar Bookcase', examine: 'History of Varrock.', x: 488, z: 586 }, { modelId: 'study_desk_scrolls', name: 'Writing Desk', examine: 'Fresh quill and parchment.', x: 491, z: 586 }, { modelId: 'bed_medieval', name: 'Cot', examine: 'Simple bed.', x: 488, z: 588 }] },
    { name: 'Varrock Herald House', minX: 460, maxX: 465, minZ: 570, maxZ: 575, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A', props: [{ modelId: 'study_desk_scrolls', name: 'Printing Table', examine: 'Stacks of the Varrock Herald.', x: 461, z: 571 }, { modelId: 'crate', name: 'Newspaper Bundles', examine: 'Extra! Extra!', x: 464, z: 571 }, { modelId: 'table', name: 'Dining Table', examine: 'Oak table.', x: 464, z: 574 }] },
    { name: 'Varrock NW Guardhouse', minX: 416, maxX: 422, minZ: 564, maxZ: 569, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'weapon_rack', name: 'Guard Weapons', examine: 'Swords and shields.', x: 417, z: 565 }, { modelId: 'armor_stand', name: 'Guard Plate', examine: 'Ready for patrol.', x: 421, z: 565 }, { modelId: 'bed_medieval', name: 'Guard Bunk', examine: 'Off-duty rest.', x: 417, z: 568 }] },
    { name: 'Palace Servants House', minX: 427, maxX: 432, minZ: 544, maxZ: 549, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#5E6168', props: [{ modelId: 'bed_medieval', name: 'Servant Bed', examine: 'Tidy bed.', x: 428, z: 545 }, { modelId: 'table', name: 'Kitchen Table', examine: 'Bread and cheese.', x: 431, z: 545 }, { modelId: 'cupboard_wood', name: 'Linen Cupboard', examine: 'Clean aprons.', x: 428, z: 548 }] },
    { name: 'North Market Cottage', minX: 428, maxX: 433, minZ: 564, maxZ: 569, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'table', name: 'Oak Table', examine: 'Everyday Varrock home.', x: 429, z: 565 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Cozy quilt.', x: 431, z: 566 }] },
    { name: 'Staff Alley House', minX: 429, maxX: 434, minZ: 585, maxZ: 590, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A', props: [{ modelId: 'table', name: 'Merchant Table', examine: 'Ledger and candles.', x: 430, z: 586 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Warm wool blanket.', x: 432, z: 588 }] },
    { name: 'West Alley Townhouse', minX: 412, maxX: 418, minZ: 610, maxZ: 616, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'hip_slate', notch: { minX: 412, maxX: 413, minZ: 615, maxZ: 616 }, props: [{ modelId: 'fireplace', name: 'Stone Hearth', examine: 'Keeps out the chill.', x: 413, z: 613 }, { modelId: 'table', name: 'Family Table', examine: 'Set for supper.', x: 415, z: 612 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Quilted bed.', x: 415, z: 615 }] },
    { name: 'South-West Weaver House', minX: 412, maxX: 418, minZ: 621, maxZ: 627, doorEdge: 'E', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#B5A164', props: [{ modelId: 'spinning_wheel', category: 'spinning_wheel', name: 'Spinning wheel', examine: 'Spins wool into yarn.', x: 413, z: 622, actions: ['Spin', 'Examine'] }, { modelId: 'table', name: 'Loom Bench', examine: 'Spools of thread.', x: 416, z: 622 }, { modelId: 'bed_medieval', name: 'Cot', examine: 'Modest bed.', x: 414, z: 626 }] },
    { name: 'South-West Slum Cottage', minX: 412, maxX: 418, minZ: 634, maxZ: 640, doorEdge: 'E', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#9E8D5A', props: [{ modelId: 'cooking_range', category: 'range', name: 'Old Stove', examine: 'Rusty iron cookstove.', x: 413, z: 635, actions: ['Cook', 'Examine'] }, { modelId: 'table', name: 'Worn Table', examine: 'Scratched timber.', x: 415, z: 637 }, { modelId: 'bed_medieval', name: 'Straw Bed', examine: 'Patched blanket.', x: 413, z: 639 }] },
    { name: 'Blue Moon Lane House', minX: 436, maxX: 441, minZ: 620, maxZ: 625, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'table', name: 'Oak Table', examine: 'Warm Varrock home.', x: 437, z: 621 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Feather mattress.', x: 439, z: 621 }, { modelId: 'wardrobe', name: 'Wardrobe', examine: 'Neatly folded tunics.', x: 437, z: 624 }] },
    { name: 'South Gate West Guardhouse', minX: 436, maxX: 441, minZ: 641, maxZ: 646, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'weapon_rack', name: 'Gate Weapons', examine: 'Spears and iron swords.', x: 437, z: 643 }, { modelId: 'table', name: 'Guard Desk', examine: 'Toll and patrol ledger.', x: 440, z: 644 }] },
    { name: 'South Gate East Guardhouse', minX: 453, maxX: 458, minZ: 641, maxZ: 646, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'armor_stand', name: 'Guard Plate', examine: 'South Gate patrol armour.', x: 454, z: 643 }, { modelId: 'table', name: 'Watch Desk', examine: 'City notices.', x: 457, z: 644 }] },
    { name: 'South Alley Residence', minX: 460, maxX: 466, minZ: 629, maxZ: 635, doorEdge: 'W', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#A6965E', props: [{ modelId: 'bed_medieval', name: 'Bed', examine: 'Simple city bed.', x: 462, z: 630 }, { modelId: 'table', name: 'Kitchen Table', examine: 'Bowl and jug.', x: 465, z: 632 }, { modelId: 'crate', name: 'Storage Crate', examine: 'Packed with rags.', x: 462, z: 634 }] },
    { name: 'Aubury Lane Cottage', minX: 463, maxX: 468, minZ: 615, maxZ: 620, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#5E6168', props: [{ modelId: 'bookcase', name: 'Small Shelf', examine: 'Beginner magic books.', x: 464, z: 616 }, { modelId: 'table', name: 'Study Table', examine: 'Wax candle and notes.', x: 466, z: 618 }] },
    { name: 'East Varrock Artisan House', minX: 485, maxX: 490, minZ: 613, maxZ: 619, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A', props: [{ modelId: 'pottery_wheel', name: 'Craft Bench', examine: 'Woodcarving tools.', x: 486, z: 614 }, { modelId: 'table', name: 'Work Table', examine: 'Finished trinkets.', x: 489, z: 614 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Tidy bed.', x: 487, z: 618 }] },
    { name: 'East Gate South Quarters', minX: 500, maxX: 506, minZ: 599, maxZ: 604, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'bed_medieval', name: 'Guard Bed', examine: 'East gate garrison.', x: 501, z: 601 }, { modelId: 'weapon_rack', name: 'Sword Rack', examine: 'Polished swords.', x: 505, z: 601 }] },
    { name: 'Church Lane Cottage', minX: 493, maxX: 499, minZ: 553, maxZ: 558, doorEdge: 'W', wallKind: 'wall_tudor', roofStyle: 'slate_gable', props: [{ modelId: 'bed_medieval', name: 'Priest Bed', examine: 'Humble Saradominist cot.', x: 495, z: 554 }, { modelId: 'bookcase', name: 'Prayer Books', examine: 'Devotional scrolls.', x: 498, z: 554 }] },
    { name: 'Rose Garden Keeper House', minX: 485, maxX: 490, minZ: 543, maxZ: 548, doorEdge: 'S', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#B5A164', props: [{ modelId: 'crate', name: 'Seed Crates', examine: 'Rose bulbs and shears.', x: 486, z: 544 }, { modelId: 'bed_medieval', name: 'Gardener Bed', examine: 'Cozy cottage bed.', x: 488, z: 546 }] },
    { name: 'South Varrock Tannery Shed', minX: 462, maxX: 467, minZ: 640, maxZ: 645, doorEdge: 'N', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#A4925A', props: [{ modelId: 'table', name: 'Tanning Bench', examine: 'Cured hides and needles.', x: 463, z: 642 }, { modelId: 'barrel', name: 'Tanning Vat', examine: 'Strong oak bark brew.', x: 466, z: 642 }] },
    { name: 'East Bank Bakery', minX: 475, maxX: 480, minZ: 608, maxZ: 613, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#5E6168', props: [{ modelId: 'cooking_range', category: 'range', name: 'Baker Oven', examine: 'Warm bread and cakes.', x: 476, z: 609, actions: ['Cook', 'Examine'] }, { modelId: 'flour_sacks', name: 'Flour Sacks', examine: 'Milled at Mill Lane.', x: 479, z: 611 }] },
    { name: 'South-East Wall House', minX: 500, maxX: 506, minZ: 636, maxZ: 642, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'hip_slate', notch: { minX: 505, maxX: 506, minZ: 636, maxZ: 637 }, props: [{ modelId: 'fireplace', name: 'Stone Hearth', examine: 'Warm embers.', x: 505, z: 640 }, { modelId: 'table', name: 'Oak Table', examine: 'Evening meal.', x: 502, z: 638 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Thick woolen blanket.', x: 502, z: 641 }] },
    { name: 'South-West Watch Cottage', minX: 428, maxX: 433, minZ: 640, maxZ: 645, doorEdge: 'N', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#A8945C', props: [{ modelId: 'bed_medieval', name: 'Bed', examine: 'Narrow wooden cot.', x: 429, z: 643 }, { modelId: 'table', name: 'Table', examine: 'Simple stool and bowl.', x: 432, z: 642 }] },
    { name: 'West Gate Watchhouse', minX: 412, maxX: 417, minZ: 572, maxZ: 576, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'weapon_rack', name: 'Guard Rack', examine: 'West Gate swords.', x: 413, z: 573 }, { modelId: 'table', name: 'Checkpoint Desk', examine: 'Merchant passes.', x: 416, z: 573 }] },
    { name: 'Palace Avenue House', minX: 449, maxX: 454, minZ: 570, maxZ: 575, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'hip_slate', props: [{ modelId: 'table', name: 'Noble Table', examine: 'Fine Varrock dining.', x: 451, z: 571 }, { modelId: 'bookcase', name: 'Home Library', examine: 'Poetry and ballads.', x: 453, z: 571 }, { modelId: 'bed_medieval', name: 'Canopy Bed', examine: 'Comfortable bedding.', x: 451, z: 574 }] },
  ];
  for (const h of varrockTownhouses) buildCozyHouse(wb, h);

  wb.addProp({ modelId: 'stocks_pillory', name: 'Varrock Pillory', examine: 'For unruly Varrock pickpockets.', x: 433, z: 622 });
  wb.addProp({ modelId: 'well', category: 'well', name: 'Varrock Well', examine: 'Fresh underground spring water.', x: 470, z: 608, actions: ['Fill-bucket', 'Examine'] });

  // 9. OUTSIDE VARROCK WEST WALL: JULIET'S 2F MANSION, GERTRUDE'S HOUSE & BRASS KEY HUT!

  // [46] Juliet's 2F Mansion (379..392, 580..590 — Compact L-shaped 2F Tudor Mansion w/ Balcony!)
  wb.buildCompositeStructure({
    name: "Juliet's House",
    wallKind: 'wall_tudor',
    buildingStyle: 'tudor',
    roofStyle: 'tile_gable',
    roofColor: '#9C4634',
    wallColor: '#EFE7D6',
    floors: [
      { plane: 0, shapes: [{ minX: 379, maxX: 392, minZ: 580, maxZ: 586 }, { minX: 385, maxX: 392, minZ: 586, maxZ: 590 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      { plane: 1, shapes: [{ minX: 379, maxX: 392, minZ: 580, maxZ: 586 }, { minX: 385, maxX: 392, minZ: 586, maxZ: 590 }], floorOverlay: TileOverlay.TIMBER_PLANK, floorPatches: [{ minX: 380, maxX: 384, minZ: 581, maxZ: 585, overlay: TileOverlay.RED_CARPET }] },
    ],
    roofParts: [
      { minX: 379, maxX: 392, minZ: 580, maxZ: 586, plane: 1, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#9C4634' },
      { minX: 385, maxX: 392, minZ: 586, maxZ: 590, plane: 1, roofStyle: 'tile_gable', ridgeAxis: 'z', roofColor: '#9C4634' },
    ],
    towers: [],
    doors: [{ plane: 0, x: 388, z: 590, edge: 'S', kind: 'door_wood' }, { plane: 0, x: 392, z: 583, edge: 'E', kind: 'door_wood' }],
    partitions: [
      { plane: 0, axis: 'V', fixed: 384, from: 580, to: 586, edge: 'E', gaps: [{ at: 583, kind: 'door_wood' }] },
      { plane: 1, axis: 'V', fixed: 384, from: 580, to: 586, edge: 'E', gaps: [{ at: 583, kind: 'door_wood' }] },
    ],
    props: [
      { modelId: 'dining_table_feast', name: 'Family Dining Table', examine: 'Set with silverware.', x: 387, z: 582 },
      { modelId: 'fireplace', name: 'Manor Fireplace', examine: 'Marble mantelpiece.', x: 391, z: 588 },
      { modelId: 'grandfather_clock', name: 'Manor Clock', examine: 'Ticks steadily.', x: 386, z: 589 },
      { modelId: 'cooking_range', category: 'range', name: 'Manor Range', examine: 'For cooking family meals.', x: 380, z: 581, actions: ['Cook', 'Examine'] },
      { modelId: 'bookcase', name: 'Parlor Bookshelf', examine: 'Romantic sonnets.', x: 380, z: 585 },
      { modelId: 'cupboard_wood', name: 'Manor China Cabinet', examine: 'Fine porcelain plates.', x: 383, z: 581 },
      { modelId: 'rug_woven_oval', name: 'Parlor Rug', examine: 'Fine crimson Varrock carpet.', plane: 0, x: 381, z: 583, solid: false },
      { modelId: 'rug_woven_oval', name: 'Hallway Runner', examine: 'Embroidered burgundy runner.', plane: 0, x: 388, z: 587, solid: false },
      { modelId: 'candelabra_stand', name: 'Silver Candelabra', examine: 'Gleaming tall candlesticks.', plane: 0, x: 385, z: 581 },
      { modelId: 'potted_plant', name: 'Manor Fern', examine: 'Trimmed parlor fern.', plane: 0, x: 389, z: 589 },
      { modelId: 'torch_sconce', name: 'Manor Wall Sconce', examine: 'Warm beeswax candlelight.', plane: 0, x: 379, z: 583, rotation: 1, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Manor Staircase', examine: "Climbs to Juliet's upstairs chamber.", plane: 0, x: 391, z: 581, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 391, fromZ: 581, upDest: { plane: 1, x: 390, z: 581 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Manor Staircase', examine: 'Descends to the manor hall.', plane: 1, x: 391, z: 581, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 1, fromX: 391, fromZ: 581, downDest: { plane: 0, x: 390, z: 581 } } },
      { modelId: 'bed_medieval', name: "Juliet's Bed", examine: 'Draped in fine crimson silk.', plane: 1, x: 380, z: 581 },
      { modelId: 'study_desk_scrolls', name: 'Letter Desk', examine: 'Love letters addressed to Romeo.', plane: 1, x: 383, z: 581 },
      { modelId: 'wardrobe', name: "Juliet's Wardrobe", examine: 'Fine Varrock gowns.', plane: 1, x: 386, z: 581 },
      { modelId: 'rug_woven_oval', name: 'Chamber Rug', examine: 'Embroidered floral rug.', plane: 1, x: 388, z: 587, solid: false },
      { modelId: 'bookcase', name: 'Upstairs Poetry Shelf', examine: 'Plays and verse.', plane: 1, x: 391, z: 588 },
      { modelId: 'candelabra_stand', name: 'Bedroom Candelabra', examine: 'Tall silver candlesticks.', plane: 1, x: 385, z: 585 },
      { modelId: 'torch_sconce', name: 'Chamber Sconce', examine: 'Soft evening glow.', plane: 1, x: 379, z: 583, rotation: 1, solid: false },
    ],
  });
  wb.addProp({ modelId: 'flowerbed_ring', name: 'Manor Roses', examine: 'Fragrant blossoms.', x: 381, z: 588, solid: false });
  wb.addProp({ modelId: 'bush', name: 'Garden Hedge', examine: 'Trimmed neatly.', x: 379, z: 589 });

  // [47] Gertrude's House (378..384, 611..617 — Cozy 7x7!)
  buildCozyHouse(wb, {
    name: "Gertrude's House", minX: 378, maxX: 384, minZ: 611, maxZ: 617, doorEdge: 'N', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#B5A164',
    props: [
      { modelId: 'cooking_range', category: 'range', name: "Gertrude's Range", examine: 'Smells of seasoned sardines.', x: 379, z: 612, actions: ['Cook', 'Examine'] },
      { modelId: 'table', name: 'Kitchen Table', examine: 'Milk bowls for kittens.', x: 382, z: 613 },
      { modelId: 'bed_medieval', name: 'Cozy Bed', examine: 'Covered in cat fur.', x: 379, z: 616 },
      { modelId: 'bookcase', name: 'Recipe Shelf', examine: 'Cat care guides.', x: 383, z: 616 },
    ],
  });
  wb.addFencePen(378, 618, 384, 623, { gate: { x: 381, z: 618, edge: 'N' } });

  // [48] Brass Key Hut (378..384, 566..571 — Synced directly to DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp!)
  buildCozyHouse(wb, {
    name: 'Edgeville Dungeon Hut', minX: 378, maxX: 384, minZ: 566, maxZ: 571, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#505660', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      {
        modelId: 'ladder', category: 'ladder', name: 'Dungeon Ladder (Brass Key)',
        examine: 'Climbs straight down to the Hill Giants of Edgeville Dungeon!',
        x: 381, z: 569, actions: ['Climb-down', 'Examine'],
        transition: {
          kind: 'ladder_down', fromPlane: 0, fromX: 381, fromZ: 569,
          downDest: { plane: 0, x: DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.x, z: DUNGEON_PORTALS.edgevilleDungeon.brassKeyLadderUp.z - 2 },
          reqItemId: 'brass_key',
        },
      },
      { modelId: 'crate', name: 'Dusty Crate', examine: 'Old mining gear.', x: 379, z: 567 },
      { modelId: 'barrel', name: 'Rusty Barrel', examine: 'Smells damp.', x: 383, z: 567 },
    ],
  });
  wb.addWall(0, 381, 569, 'N', 'wall_stone', 0); // Stone shaft backing wall behind Brass Key ladder!

  // 10. NE VARROCK: JOLLY BOAR INN, LUMBER YARD + SAWMILL & EARTH ALTAR!

  // [49] Jolly Boar Inn (506..514, 516..523 — Cozy 9x8 2F Tavern!)
  buildCozyHouse(wb, {
    name: 'Jolly Boar Inn', minX: 506, maxX: 514, minZ: 516, maxZ: 523, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5B442A',
    props: [
      { modelId: 'bar_counter', name: 'Jolly Boar Bar', examine: 'Serves cold ale to Wilderness scouts.', x: 509, z: 518 },
      { modelId: 'beer_keg', name: 'Boar Ale Keg', examine: 'Strong north-border brew.', x: 507, z: 517 },
      { modelId: 'fireplace', name: 'Tavern Hearth', examine: 'Crackling oak logs.', x: 513, z: 519 },
      { modelId: 'dining_table_feast', name: 'Long Tavern Table', examine: "Carved with adventurers' names.", x: 508, z: 521 },
      { modelId: 'barrel', name: 'Cider Barrel', examine: 'North Varrock cider.', x: 513, z: 522 },
    ],
    secondFloor: {
      stairsX: 513, stairsZ: 517, landingX: 512, landingZ: 517,
      props: [
        { modelId: 'bed_medieval', name: 'Traveler Bed', examine: 'Soft straw mattress.', x: 507, z: 518 },
        { modelId: 'bed_medieval', name: 'Traveler Bed', examine: 'Looks out toward the Wilderness.', x: 507, z: 521 },
        { modelId: 'wardrobe', name: 'Oak Wardrobe', examine: 'Spare blankets.', x: 512, z: 521 },
      ],
    },
  });
  wb.addProp({ modelId: 'shop_sign_inn', name: 'Jolly Boar Sign', examine: 'The Jolly Boar Inn.', x: 509, z: 524, solid: false });

  // [50] & [51] Lumber Yard + Sawmill (532..568, 505..536 — rustic post-and-rail wood fence & dark-timber sawmill matching real osrs.world c24!)
  wb.addFencePen(532, 505, 568, 536, { kind: 'wall_fence', gate: { x: 548, z: 536, edge: 'S', kind: 'gate_wood' } });
  wb.addWall(0, 544, 505, 'N', 'gate_wood', 0, { openByDefault: true, blocksMovement: false, blocksProjectiles: false });
  buildCozyHouse(wb, {
    name: 'Varrock Sawmill', minX: 535, maxX: 543, minZ: 512, maxZ: 521, doorEdge: 'E', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#4D3D2A',
    props: [
      { modelId: 'shop_counter_wood', name: 'Sawmill Bench', examine: 'Converts logs into construction planks.', x: 538, z: 516 },
      { modelId: 'crate', name: 'Plank Stack', examine: 'Freshly cut oak planks.', x: 536, z: 513 },
      { modelId: 'crate', name: 'Teak Plank Stack', examine: 'Finely planed timber.', x: 536, z: 520 },
      { modelId: 'barrel', name: 'Sawdust Barrel', examine: 'Smells of fresh pine.', x: 542, z: 513 },
      { modelId: 'axe_in_stump', name: 'Chopping Block', examine: 'Heavy woodsman axe.', x: 542, z: 520 },
    ],
  });
  buildCozyHouse(wb, {
    name: 'Lumber Storage Shed', minX: 551, maxX: 559, minZ: 522, maxZ: 530, doorEdge: 'W', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#4D3D2A',
    props: [
      { modelId: 'crate', name: 'Timber Crates', examine: 'Bound for Varrock builders.', x: 553, z: 524 },
      { modelId: 'barrel', name: 'Nail Barrel', examine: 'Steel and iron nails.', x: 557, z: 524 },
      { modelId: 'table', name: 'Foreman Table', examine: 'Lumber tallies.', x: 556, z: 528 },
      { modelId: 'crate', name: 'Log Pile', examine: 'Seasoned oak logs.', x: 553, z: 529 },
    ],
  });
  wb.addProp({ modelId: 'wooden_cart', name: 'Lumber Cart', examine: 'Stacked with rough timber.', x: 548, z: 518 });
  wb.addProp({ modelId: 'wooden_cart', name: 'Plank Cart', examine: 'Ready for transport.', x: 558, z: 514 });
  wb.addProp({ modelId: 'crate', name: 'Cut Timber Stack', examine: 'Freshly sawn oak planks.', x: 546, z: 512 });
  wb.addProp({ modelId: 'crate', name: 'Cut Timber Stack', examine: 'Seasoned pine beams.', x: 546, z: 527 });
  wb.addProp({ modelId: 'fallen_log', name: 'Stacked Oak Logs', examine: 'Freshly felled trunks awaiting the sawpit.', x: 548, z: 523 });
  wb.addProp({ modelId: 'fallen_log', name: 'Timber Pile', examine: 'Rough-barked Misthalin oak logs.', x: 552, z: 515 });
  wb.addProp({ modelId: 'axe_in_stump', name: 'Lumberjack Block', examine: 'Heavy woodcutting axe wedged into seasoned timber.', x: 544, z: 532 });
  wb.addProp({ modelId: 'tree_stump', name: 'Cut Stump', examine: 'Recently felled oak.', x: 564, z: 526 });
  wb.addProp({ modelId: 'tree_stump', name: 'Sawn Stump', examine: 'Fresh rings of oak timber.', x: 539, z: 527 });
  wb.addTreeGrove([
    { x: 555, z: 509, kind: 'oak' }, { x: 563, z: 509, kind: 'regular' },
    { x: 564, z: 517, kind: 'oak' }, { x: 562, z: 532, kind: 'regular' },
    { x: 536, z: 531, kind: 'regular' }, { x: 543, z: 508, kind: 'oak' },
  ]);

  // Earth Altar Mysterious Ruins (526, 548 — Synced directly to ALTAR_PORTALS.earth.entry!)
  fillCircleOverlay(wb, 526, 548, 4.5, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE);
  wb.addProp({
    modelId: 'altar_earth', category: 'portal', name: 'Mysterious ruins (Earth)',
    examine: 'Ancient standing stone vibrating with deep Earth energy.',
    x: 526, z: 548, solid: true, actions: ['Enter', 'Examine'],
    transition: { kind: 'portal', fromPlane: 0, fromX: 526, fromZ: 548, portalDest: { ...ALTAR_PORTALS.earth.entry }, reqItemId: 'earth_talisman' },
  });
  for (const [ox, oz] of [[522, 546], [530, 546], [522, 550], [530, 550]]) {
    wb.addProp({ modelId: 'runecraft_obelisk', name: 'Earth Runestone', examine: 'Moss-covered arcane monolith.', x: ox, z: oz });
  }

  // 11. SOUTH VARROCK: DARK WIZARDS' STONE CIRCLE & EAST/WEST MINES!
  fillCircleOverlay(wb, 464, 662, 8, TileUnderlay.DARK_GRASS, TileOverlay.COBBLESTONE);
  wb.addProp({ modelId: 'runecraft_obelisk', name: 'Delrith Summoning Obelisk', examine: 'Dark wizards chant around this obsidian altar to summon Delrith!', x: 464, z: 662, questTag: 'demon_slayer_circle' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    wb.addProp({ modelId: 'runecraft_obelisk', name: 'Stone Circle Monolith', examine: 'Weathered dark stone humming with Zamorakian magic.', x: Math.round(464 + Math.cos(a) * 6.5), z: Math.round(662 + Math.sin(a) * 6.5) });
  }

  fillOrganicEllipse(wb, 400, 648, 7, 10, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 21);
  fillOrganicEllipse(wb, 524, 664, 10, 11, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 23);
  wb.sculptHill(400, 648, 10, 9, 0.4, { mode: 'set', flatTopRatio: 0.45, falloff: 'steep' });
  wb.sculptHill(524, 665, 12, 10, 0.4, { mode: 'set', flatTopRatio: 0.45, falloff: 'steep' });
  wb.addMiningRocks([
    { x: 397, z: 642, ore: 'clay' }, { x: 400, z: 642, ore: 'clay' },
    { x: 397, z: 646, ore: 'tin' }, { x: 401, z: 646, ore: 'tin' },
    { x: 398, z: 650, ore: 'iron' }, { x: 402, z: 650, ore: 'iron' }, { x: 404, z: 652, ore: 'iron' },
    { x: 399, z: 655, ore: 'silver' }, { x: 403, z: 655, ore: 'silver' },
    { x: 517, z: 658, ore: 'copper' }, { x: 521, z: 658, ore: 'copper' }, { x: 525, z: 658, ore: 'copper' },
    { x: 517, z: 663, ore: 'tin' }, { x: 521, z: 663, ore: 'tin' }, { x: 525, z: 663, ore: 'tin' },
    { x: 518, z: 669, ore: 'iron' }, { x: 522, z: 669, ore: 'iron' }, { x: 526, z: 669, ore: 'iron' }, { x: 530, z: 667, ore: 'iron' },
  ]);
  wb.addProp({ modelId: 'mining_cart_rails', name: 'Mine Cart', examine: 'Loaded with Varrock ore.', x: 404, z: 644 });
  wb.addProp({ modelId: 'mining_cart_rails', name: 'Mine Cart', examine: 'East Mine ore cart.', x: 528, z: 660 });

  // 12. SILVAREA LIMESTONE QUARRY, ROCKY PASS CLIFFS, PATERDOMUS TEMPLE (P0+P1!), DIGSITE & EXAM CENTRE!
  // Dramatic Silvarea & Morytania dark-grey rocky cliff faces framing King's Road & Paterdomus (osrs.world c10/c11!)
  fillOrganicEllipse(wb, 622, 512, 24, 12, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 29);
  fillOrganicEllipse(wb, 650, 508, 16, 10, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 30);
  fillOrganicEllipse(wb, 626, 574, 22, 11, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 31);
  fillOrganicEllipse(wb, 704, 504, 22, 11, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 33);
  wb.sculptPlateau(602, 543, 626, 556, 1.4, { apron: 3, mode: 'set' });
  for (const [rx, rz] of [
    [600, 542], [606, 541], [612, 542], [618, 541], [625, 543],
    [602, 550], [609, 549], [616, 550], [623, 551],
    [604, 556], [612, 557], [620, 556],
  ]) {
    wb.addProp({ modelId: 'rock_boulder', name: 'Limestone rock', examine: 'Pale Silvarea quarry limestone.', x: rx, z: rz });
  }
  wb.addProp({ modelId: 'mining_cart_rails', name: 'Quarry Cart', examine: 'Carries cut limestone blocks.', x: 614, z: 554 });
  wb.addProp({ modelId: 'crate', name: 'Quarried Limestone', examine: 'Hewn stone slabs bound for Varrock.', x: 626, z: 554 });

  // [52] Paterdomus Temple (P0 Sanctuary + P1 Drezel's Abbey Chamber!) — West Cobblestone Pass Road + East River Salve Bridge ONLY!
  wb.fillRect(0, 638, 524, 672, 546, TileUnderlay.GRASS_FOREST, TileOverlay.NONE, true);
  paintCrispRoad(wb, [[622, 560], [640, 548], [646, 535], [653, 535]], TileOverlay.COBBLESTONE, 3); // Clean west mountain pass road (NO buried bridge!)
  paintCrispBridge(wb, 669, 535, 684, 535, TileOverlay.CASTLE_FLAGSTONE, 3); // Authentic East River Salve Bridge!
  // Haunted Morytania woodland trees across continuous northern & eastern hills behind Paterdomus!
  wb.addTreeGrove([
    { x: 650, z: 518, kind: 'dead' }, { x: 660, z: 514, kind: 'evergreen' }, { x: 668, z: 518, kind: 'dead' },
    { x: 686, z: 516, kind: 'dead' }, { x: 696, z: 522, kind: 'dead' }, { x: 704, z: 530, kind: 'evergreen' },
    { x: 702, z: 542, kind: 'dead' }, { x: 712, z: 536, kind: 'dead' }, { x: 718, z: 524, kind: 'evergreen' },
    { x: 694, z: 548, kind: 'dead' }, { x: 708, z: 552, kind: 'evergreen' }, { x: 722, z: 546, kind: 'dead' },
  ]);
  wb.buildCompositeStructure({
    name: 'Paterdomus Temple',
    wallKind: 'wall_stone',
    buildingStyle: 'medieval_stone',
    roofStyle: 'gothic_steep',
    roofColor: '#3E4654',
    wallColor: '#C8C4BA',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 653, maxX: 669, minZ: 529, maxZ: 541 }, { minX: 657, maxX: 665, minZ: 526, maxZ: 544 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [{ minX: 659, maxX: 663, minZ: 528, maxZ: 542, overlay: TileOverlay.BLUE_CARPET }],
      },
      {
        plane: 1,
        shapes: [{ minX: 653, maxX: 669, minZ: 529, maxZ: 541 }, { minX: 657, maxX: 665, minZ: 526, maxZ: 544 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [{ minX: 659, maxX: 663, minZ: 533, maxZ: 537, overlay: TileOverlay.BLUE_CARPET }],
      },
    ],
    roofParts: [
      { minX: 653, maxX: 669, minZ: 529, maxZ: 541, plane: 1, roofStyle: 'gothic_steep', ridgeAxis: 'x', roofColor: '#3E4654' },
      { minX: 657, maxX: 665, minZ: 526, maxZ: 544, plane: 1, roofStyle: 'gothic_steep', ridgeAxis: 'z', roofColor: '#3E4654' },
    ],
    towers: [
      { x: 653, z: 529, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'conical_slate', capColor: '#3E4654' },
      { x: 669, z: 529, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'conical_slate', capColor: '#3E4654' },
    ],
    doors: [{ plane: 0, x: 653, z: 535, edge: 'W', kind: 'door_wood' }, { plane: 0, x: 669, z: 535, edge: 'E', kind: 'door_wood' }],
    windows: [
      { plane: 0, x: 656, z: 529, edge: 'N', stained: true }, { plane: 0, x: 666, z: 529, edge: 'N', stained: true },
      { plane: 0, x: 656, z: 541, edge: 'S', stained: true }, { plane: 0, x: 666, z: 541, edge: 'S', stained: true },
      { plane: 1, x: 656, z: 529, edge: 'N', stained: true }, { plane: 1, x: 666, z: 529, edge: 'N', stained: true },
      { plane: 1, x: 656, z: 541, edge: 'S', stained: true }, { plane: 1, x: 666, z: 541, edge: 'S', stained: true },
      { plane: 1, x: 661, z: 526, edge: 'N', stained: true }, { plane: 1, x: 661, z: 544, edge: 'S', stained: true },
    ],
    props: [
      { modelId: 'church_altar', category: 'altar', name: 'Salve Altar', examine: 'Blesses the holy waters of the River Salve.', x: 661, z: 528, actions: ['Pray-at', 'Examine'] },
      { modelId: 'pew', name: 'Cathedral Pew', examine: 'Dark carved oak.', x: 656, z: 532 },
      { modelId: 'pew', name: 'Cathedral Pew', examine: 'Dark carved oak.', x: 666, z: 532 },
      { modelId: 'pew', name: 'Cathedral Pew', examine: 'Dark carved oak.', x: 656, z: 537 },
      { modelId: 'pew', name: 'Cathedral Pew', examine: 'Dark carved oak.', x: 666, z: 537 },
      { modelId: 'pew', name: 'Cathedral Pew', examine: 'Dark carved oak.', x: 656, z: 539 },
      { modelId: 'pew', name: 'Cathedral Pew', examine: 'Dark carved oak.', x: 666, z: 539 },
      { modelId: 'bookcase', name: 'Sacred Chronicles', examine: 'Records of the River Salve barrier.', x: 659, z: 542 },
      { modelId: 'bookcase', name: 'Drezel Scripture Shelf', examine: 'Blessings against Morytania.', x: 663, z: 542 },
      { modelId: 'statue_knight', name: 'Saradomin Guardian', examine: 'Watches the Morytania border.', x: 655, z: 533, width: 1, depth: 1 },
      { modelId: 'statue_knight', name: 'Saradomin Guardian', examine: 'Carved stone paladin.', x: 667, z: 533, width: 1, depth: 1 },
      { modelId: 'study_desk_scrolls', name: 'Temple Lectern', examine: 'Ancient Saradomin hymns.', x: 661, z: 532 },
      { modelId: 'candelabra_stand', name: 'Cathedral Candelabra', examine: 'Tall ornate brass cathedral candelabrum.', x: 659, z: 528 },
      { modelId: 'candelabra_stand', name: 'Cathedral Candelabra', examine: 'Tall ornate brass cathedral candelabrum.', x: 663, z: 528 },
      { modelId: 'rug_woven_oval', name: 'Temple Sanctuary Rug', examine: 'Sacred embroidered tapestry.', x: 661, z: 536, solid: false },
      { modelId: 'potted_plant', name: 'Temple Urn', examine: 'Carved gothic stone urn.', x: 658, z: 528 },
      { modelId: 'potted_plant', name: 'Temple Urn', examine: 'Carved gothic stone urn.', x: 664, z: 528 },
      { modelId: 'bench', name: 'Choir Bench', examine: 'Dark cathedral timber.', x: 656, z: 534 },
      { modelId: 'bench', name: 'Choir Bench', examine: 'Dark cathedral timber.', x: 666, z: 534 },
      { modelId: 'torch_sconce', name: 'Cathedral Sconce', examine: 'Casts warm amber light over the pews.', x: 653, z: 533, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Cathedral Sconce', examine: 'Casts warm amber light over the pews.', x: 669, z: 533, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Cathedral Sconce', examine: 'Casts warm amber light over the pews.', x: 653, z: 539, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Cathedral Sconce', examine: 'Casts warm amber light over the pews.', x: 669, z: 539, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Altar Sconce', examine: 'Illuminates the Salve Altar.', x: 661, z: 526, rotation: 0, solid: false },
      // Twin Abbey Corner Ladders (P0 <-> P1 Drezel's Abbey Chamber!)
      { modelId: 'ladder', category: 'ladder', name: 'Abbey Ladder', examine: "Climbs up to Drezel's Abbey Chamber.", plane: 0, x: 654, z: 540, actions: ['Climb-up', 'Examine'], transition: { kind: 'ladder_up', fromPlane: 0, fromX: 654, fromZ: 540, upDest: { plane: 1, x: 655, z: 540 } } },
      { modelId: 'ladder', category: 'ladder', name: 'Abbey Ladder', examine: 'Descends to the Paterdomus Sanctuary.', plane: 1, x: 654, z: 540, actions: ['Climb-down', 'Examine'], transition: { kind: 'ladder_down', fromPlane: 1, fromX: 654, fromZ: 540, downDest: { plane: 0, x: 655, z: 540 } } },
      { modelId: 'ladder', category: 'ladder', name: 'East Abbey Ladder', examine: "Climbs up to Drezel's Abbey Chamber.", plane: 0, x: 668, z: 540, actions: ['Climb-up', 'Examine'], transition: { kind: 'ladder_up', fromPlane: 0, fromX: 668, fromZ: 540, upDest: { plane: 1, x: 667, z: 540 } } },
      { modelId: 'ladder', category: 'ladder', name: 'East Abbey Ladder', examine: 'Descends to the Paterdomus Sanctuary.', plane: 1, x: 668, z: 540, actions: ['Climb-down', 'Examine'], transition: { kind: 'ladder_down', fromPlane: 1, fromX: 668, fromZ: 540, downDest: { plane: 0, x: 667, z: 540 } } },
      // NEW P1 Drezel's Abbey Chamber (central iron-barred cell cage + north abbey bookcases matching c11-p1!)
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 660, z: 533 },
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 661, z: 533 },
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 662, z: 533 },
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 659, z: 535 },
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 663, z: 535 },
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 660, z: 537 },
      { modelId: 'prison_cell_bars', name: "Drezel's Abbey Cell", examine: 'Wrought-iron bars confining the Saradominist priest Drezel.', plane: 1, x: 662, z: 537 },
      { modelId: 'rug_woven_oval', name: 'Abbey Cell Carpet', examine: 'Woven sanctuary rug beneath the iron cell.', plane: 1, x: 661, z: 535, solid: false },
      { modelId: 'fern_clump', name: 'Abbey Moss Accent', examine: 'Verdant moss-green tapestry accent inside Drezel cell.', plane: 1, x: 660, z: 534, solid: false },
      { modelId: 'fern_clump', name: 'Abbey Moss Accent', examine: 'Verdant moss-green tapestry accent inside Drezel cell.', plane: 1, x: 662, z: 534, solid: false },
      { modelId: 'fern_clump', name: 'Abbey Moss Accent', examine: 'Verdant moss-green tapestry accent inside Drezel cell.', plane: 1, x: 660, z: 536, solid: false },
      { modelId: 'fern_clump', name: 'Abbey Moss Accent', examine: 'Verdant moss-green tapestry accent inside Drezel cell.', plane: 1, x: 662, z: 536, solid: false },
      { modelId: 'bookcase', name: 'Abbey Scripture Bookcase', examine: 'Ancient treatises on blessing the River Salve.', plane: 1, x: 659, z: 530 },
      { modelId: 'bookcase', name: 'Abbey Scripture Bookcase', examine: 'Scrolls of Saradomin and Morytania lore.', plane: 1, x: 663, z: 530 },
      { modelId: 'bookcase', name: 'North Alcove Bookcase', examine: 'Dusty monastic chronicles.', plane: 1, x: 659, z: 527 },
      { modelId: 'bookcase', name: 'North Alcove Bookcase', examine: 'Dusty monastic chronicles.', plane: 1, x: 663, z: 527 },
      { modelId: 'study_desk_scrolls', name: 'Abbey Study Desk', examine: 'Parchments stained with wax seals.', plane: 1, x: 666, z: 535 },
      { modelId: 'table', name: 'Monk Refectory Table', examine: 'Plain oak abbey table.', plane: 1, x: 656, z: 535 },
      { modelId: 'candelabra_stand', name: 'Abbey Candelabra', examine: 'Warm flickering tallow candles.', plane: 1, x: 658, z: 532 },
      { modelId: 'candelabra_stand', name: 'Abbey Candelabra', examine: 'Warm flickering tallow candles.', plane: 1, x: 664, z: 532 },
      { modelId: 'torch_sconce', name: 'Upper Abbey Sconce', examine: 'Illuminates the gothic stained glass.', plane: 1, x: 653, z: 535, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Abbey Sconce', examine: 'Illuminates the gothic stained glass.', plane: 1, x: 669, z: 535, rotation: 3, solid: false },
    ],
  });
  for (const [gx, gz] of [[651, 525], [655, 524], [667, 524], [671, 526]]) wb.addProp({ modelId: 'tombstone', name: 'Temple Grave', examine: 'Ancient Saradominist monk.', x: gx, z: gz });

  // Barrows Crypt Tomb Entrance East of Paterdomus Temple (686, 535 -> Synced to DUNGEON_PORTALS.barrowsCrypt.entry!)
  wb.fillRect(0, 681, 529, 692, 541, TileUnderlay.DARK_GRASS, TileOverlay.NONE, true);
  fillOrganicEllipse(wb, 687, 535, 4, 4, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 47);
  wb.fillRect(0, 682, 534, 687, 536, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
  wb.addProp({
    modelId: 'spiral_stairs', category: 'stairs', name: 'Barrows Crypt Entrance',
    examine: 'Mossy stone stairs descending beneath Morytania into the Barrows Brothers Crypt!',
    x: 686, z: 535, solid: true, actions: ['Climb-down', 'Examine'],
    transition: { kind: 'stairs_down', fromPlane: 0, fromX: 686, fromZ: 535, downDest: { ...DUNGEON_PORTALS.barrowsCrypt.entry } },
  });
  wb.addProp({ modelId: 'barrows_sarcophagus', category: 'scenery', name: 'Weathered Tomb', examine: 'Marks the resting place of the Barrows Brothers.', x: 688, z: 531 });
  wb.addProp({ modelId: 'barrows_sarcophagus', category: 'scenery', name: 'Weathered Tomb', examine: 'Eerie violet mist seeps from the stone lid.', x: 688, z: 539 });
  wb.addProp({ modelId: 'runecraft_obelisk', name: 'Morytania Waystone', examine: 'Carved with faded Saradominist warnings.', x: 690, z: 535 });
  for (const [tx, tz] of [[684, 531], [684, 539]]) wb.addProp({ modelId: 'tombstone', name: 'Barrows Marker', examine: 'Ancient Morytania grave.', x: tx, z: tz });
  wb.addTreeGrove([{ x: 682, z: 530, kind: 'dead' }, { x: 682, z: 540, kind: 'dead' }]);

  // Morytania Slayer Tower Gate North of Barrows Threshold (687, 527 -> Synced 1:1 to DUNGEON_PORTALS.slayerTower.entry!)
  wb.fillRect(0, 682, 523, 692, 530, TileUnderlay.DARK_GRASS, TileOverlay.NONE, true);
  wb.fillRect(0, 685, 526, 689, 530, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
  paintCrispRoad(wb, [[684, 534], [686, 531], [687, 529]], TileOverlay.CASTLE_FLAGSTONE, 2);
  wb.addProp({
    modelId: 'castle_gatehouse_arch', category: 'portal', name: 'Slayer Tower Gate',
    examine: 'Gothic Morytania archway leading to Slayer Tower (Vannaka, Gargoyles & Abyssal Demons!).',
    x: 687, z: 527, solid: false, actions: ['Enter', 'Examine'], questTag: 'slayer_tower_entrance',
    transition: { kind: 'portal', fromPlane: 0, fromX: 687, fromZ: 527, portalDest: { ...DUNGEON_PORTALS.slayerTower.entry } },
  });
  wb.addProp({ modelId: 'slayer_chain_pillar', category: 'slayer_pillar', name: 'Slayer Brazier Pillar', examine: 'Iron chains and crimson fire mark the Slayer Tower gate.', x: 683, z: 528 });
  wb.addProp({ modelId: 'slayer_chain_pillar', category: 'slayer_pillar', name: 'Slayer Brazier Pillar', examine: 'Iron chains and crimson fire mark the Slayer Tower gate.', x: 691, z: 528 });
  wb.addProp({ modelId: 'tombstone', name: 'Slayer Warning Stone', examine: 'Only seasoned Slayers dare enter.', x: 684, z: 525 });
  wb.addTreeGrove([{ x: 690, z: 525, kind: 'dead' }]);

  // [53] Digsite Authentic Stepped Excavation Trenches + Workman Shack + Panning Dock!
  // Rich golden-brown sandy archaeological excavation plateau + 10 deep (-1.35m) fenced dig trenches matching real osrs.world c08!
  wb.fillRect(0, 578, 588, 642, 651, TileUnderlay.SAND_DESERT, TileOverlay.NONE, true);
  const trenches: readonly [number, number, number, number][] = [
    [583, 591, 613, 597], // Long North Upper Trench
    [618, 590, 628, 602], // NE Winch Shaft Pit
    [583, 601, 591, 623], // Long West Upper Trench
    [596, 603, 610, 613], // Central Pit 1
    [615, 607, 626, 617], // East Winch Pit
    [597, 618, 609, 629], // Central Deep Pit 2
    [614, 622, 625, 634], // SE Deep Shaft Pit
    [585, 627, 593, 636], // SW Starter Trench
    [630, 625, 641, 636], // East Salve Overlook Dig Trench 1 (c08!)
    [630, 639, 641, 649], // East Salve Overlook Dig Trench 2 (c08!)
  ];
  // Timber walkways threading between the stepped pits (TIMBER_PLANK so they stay elevated at +3.8m, NOT DOCK_WOOD!)
  wb.fillRect(0, 592, 598, 614, 600, TileUnderlay.DIRT_EARTH, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 592, 614, 613, 616, TileUnderlay.DIRT_EARTH, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 611, 598, 613, 633, TileUnderlay.DIRT_EARTH, TileOverlay.TIMBER_PLANK, true);
  wb.fillRect(0, 626, 624, 629, 649, TileUnderlay.DIRT_EARTH, TileOverlay.TIMBER_PLANK, true);
  for (const [tx1, tz1, tx2, tz2] of trenches) {
    wb.fillRect(0, tx1, tz1, tx2, tz2, TileUnderlay.SOIL_FARM, TileOverlay.NONE, true);
    // Carve each tiered excavation pit cleanly to +1.8m (-2.0m below the +3.8m golden Digsite plateau!)
    wb.sculptPlateau(tx1 + 1, tz1 + 1, tx2 - 1, tz2 - 1, 1.8, { apron: 2, mode: 'set', falloff: 'steep' });
    wb.addFencePen(tx1, tz1, tx2, tz2, { kind: 'wall_fence', gate: { x: Math.floor((tx1 + tx2) / 2), z: tz2, edge: 'S', kind: 'gate_wood' } });
    wb.addProp({ modelId: 'rock_boulder', name: 'Excavation Mound', examine: 'Sifted Zarosian earth.', x: tx1 + 2, z: tz1 + 2 });
    wb.addProp({ modelId: 'crate', name: 'Specimen Tray', examine: 'Filled with pottery shards.', x: tx2 - 2, z: tz1 + 2 });
    wb.addProp({ modelId: 'barrel', name: 'Digsite Bucket Barrel', examine: 'Sifting tools and trowels.', x: tx1 + 2, z: tz2 - 2 });
  }
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Digsite Tent', examine: 'Archaeologists rest from the sun.', x: 571, z: 604, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Specimen Tent', examine: 'Sifting tables and brushes.', x: 632, z: 614, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Salve Excavation Canopy', examine: 'Shades ancient Zarosian sorting tables.', x: 622, z: 642, width: 2, depth: 2 });
  wb.addProp({ modelId: 'table', name: 'Specimen Sorting Table', examine: 'Brushes, sieves and ceramic shards.', x: 628, z: 638 });
  wb.addProp({ modelId: 'wooden_cart', name: 'Excavation Cart', examine: 'Carries urns and fossils.', x: 577, z: 614 });
  wb.addProp({ modelId: 'wooden_cart', name: 'Excavation Cart', examine: 'Filled with trowels.', x: 604, z: 635 });
  wb.addProp({ modelId: 'wooden_cart', name: 'Salve Relic Cart', examine: 'Loaded with excavated sandstone crates.', x: 628, z: 646 });
  buildCozyHouse(wb, {
    name: 'Digsite Workman Shack', minX: 570, maxX: 575, minZ: 641, maxZ: 646, doorEdge: 'E', wallKind: 'wall_tudor', roofStyle: 'thatch_gable', roofColor: '#B5A164',
    props: [
      { modelId: 'study_desk_scrolls', name: 'Site Ledger', examine: 'Tracks digsite passes.', x: 572, z: 642 },
      { modelId: 'crate', name: 'Trowel Crate', examine: 'Rock picks and trowels.', x: 572, z: 645 },
    ],
  });
  wb.fillRect(0, 636, 620, 644, 622, TileUnderlay.DIRT_EARTH, TileOverlay.DOCK_WOOD, true);
  wb.addProp({ modelId: 'fishing_crates', name: 'Panning Trays', examine: 'Pan for gold nuggets along the River Salve.', x: 639, z: 621 });

  // [54] Exam Centre (595..615, 679..693 — Academic Sandstone-Slate Hip Roof on +2.8m Campus Plateau matching surf-c09!)
  wb.buildCompositeStructure({
    name: 'Digsite Exam Centre',
    wallKind: 'wall_tudor',
    buildingStyle: 'tudor',
    roofStyle: 'hip_slate',
    roofColor: '#8A8476',
    wallColor: '#F0EAD8',
    floors: [{
      plane: 0,
      shapes: [
        { minX: 595, maxX: 615, minZ: 683, maxZ: 693 },
        { minX: 595, maxX: 601, minZ: 679, maxZ: 683 },
        { minX: 609, maxX: 615, minZ: 679, maxZ: 683 },
      ],
      floorOverlay: TileOverlay.CHECKER_MARBLE,
    }],
    roofParts: [
      { minX: 595, maxX: 615, minZ: 683, maxZ: 693, roofStyle: 'hip_slate', ridgeAxis: 'x', roofColor: '#8A8476' },
      { minX: 595, maxX: 601, minZ: 679, maxZ: 683, roofStyle: 'hip_slate', ridgeAxis: 'z', roofColor: '#8A8476' },
      { minX: 609, maxX: 615, minZ: 679, maxZ: 683, roofStyle: 'hip_slate', ridgeAxis: 'z', roofColor: '#8A8476' },
    ],
    towers: [],
    openings: [{ plane: 0, x: 605, z: 683, edge: 'N' }],
    partitions: [
      { plane: 0, axis: 'V', fixed: 601, from: 683, to: 693, edge: 'E', gaps: [{ at: 688, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 609, from: 683, to: 693, edge: 'W', gaps: [{ at: 688, kind: 'wall_archway' }] },
    ],
    props: [
      { modelId: 'study_desk_scrolls', name: 'Examiner Desk', examine: 'Earth Sciences certification exams.', x: 605, z: 685 },
      { modelId: 'study_desk_scrolls', name: 'Student Desk', examine: 'Fossil sketches and notes.', x: 598, z: 687 },
      { modelId: 'study_desk_scrolls', name: 'Student Desk', examine: 'Zarosian translations.', x: 612, z: 687 },
      { modelId: 'study_desk_scrolls', name: 'Specimen Sorting Bench', examine: 'Ancient coins and talismans.', x: 602, z: 687 },
      { modelId: 'study_desk_scrolls', name: 'Fossil Cleaning Bench', examine: 'Brushes and sifting pans.', x: 608, z: 687 },
      { modelId: 'bookcase', name: 'Archaeology Library', examine: 'Volumes on Senntisten.', x: 597, z: 691 },
      { modelId: 'bookcase', name: 'Archaeology Library', examine: 'Digsite excavation records.', x: 613, z: 691 },
      { modelId: 'bookcase', name: 'Geology Archives', examine: 'Strata diagrams.', x: 596, z: 682 },
      { modelId: 'bookcase', name: 'History Archives', examine: 'Zarosian empire treatises.', x: 614, z: 682 },
      { modelId: 'shop_shelves_stocked', name: 'Artifact Shelves', examine: 'Ancient ceramic urns.', x: 598, z: 681 },
      { modelId: 'shop_shelves_stocked', name: 'Tool Shelves', examine: 'Specimen brushes and trowels.', x: 612, z: 681 },
      { modelId: 'table', name: 'Lecture Table', examine: 'Maps of the Digsite.', x: 605, z: 691 },
      { modelId: 'bench', name: 'Lecture Bench', examine: 'Student exam seating.', x: 603, z: 689 },
      { modelId: 'bench', name: 'Lecture Bench', examine: 'Student exam seating.', x: 607, z: 689 },
      { modelId: 'rug_woven_oval', name: 'Hall Carpet', examine: 'Scholarly emerald rug.', x: 605, z: 688, solid: false },
      { modelId: 'potted_plant', name: 'Hall Fern', examine: 'Brightens the lecture hall.', x: 603, z: 684 },
      { modelId: 'potted_plant', name: 'Hall Fern', examine: 'Brightens the lecture hall.', x: 607, z: 684 },
      { modelId: 'crate', name: 'Artifact Crates', examine: 'Ready for Varrock Museum.', x: 597, z: 685 },
      { modelId: 'crate', name: 'Artifact Crates', examine: 'Packed with ceramic urns.', x: 613, z: 685 },
      { modelId: 'barrel', name: 'Specimen Wash Barrel', examine: 'Clean water for brushing relics.', x: 596, z: 689 },
      { modelId: 'barrel', name: 'Specimen Wash Barrel', examine: 'Clean water for brushing relics.', x: 614, z: 689 },
      { modelId: 'torch_sconce', name: 'Hall Torch', examine: 'Warm study lighting.', x: 595, z: 687, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Hall Torch', examine: 'Warm study lighting.', x: 615, z: 687, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Hall Torch', examine: 'Warm study lighting.', x: 605, z: 693, rotation: 2, solid: false },
    ],
  });
  wb.addProp({ modelId: 'flowerbed_ring', name: 'Exam Centre Courtyard', examine: 'Circular grass medallion.', x: 605, z: 680, solid: false });
  wb.addProp({ modelId: 'statue_knight', name: 'Archaeology Monument', examine: 'Weathered university plinth overlooking the Exam Centre quad.', x: 605, z: 677, width: 1, depth: 1 });
  for (const [hx, hz] of [[602, 677], [602, 679], [608, 677], [608, 679]]) {
    wb.addProp({ modelId: 'hedge', name: 'Exam Centre Hedge', examine: 'Neatly trimmed university courtyard hedge.', x: hx, z: hz });
  }

  // 13. CLUSTERED HAND-PLACED WOODLAND GROVES & VARROCK CITY GARDEN TREES!
  const trees: TreeSpec[] = [
    // Palace North/NE Iconic Yew Grove
    { x: 472, z: 515, kind: 'yew' }, { x: 478, z: 517, kind: 'yew' }, { x: 486, z: 514, kind: 'yew' }, { x: 494, z: 518, kind: 'yew' },
    { x: 496, z: 528, kind: 'oak' }, { x: 500, z: 534, kind: 'regular' }, { x: 498, z: 542, kind: 'oak' },
    // GE Parkland Groves
    { x: 410, z: 506, kind: 'oak' }, { x: 414, z: 508, kind: 'regular' }, { x: 422, z: 522, kind: 'regular' },
    { x: 374, z: 520, kind: 'regular' }, { x: 368, z: 538, kind: 'oak' }, { x: 372, z: 542, kind: 'regular' }, { x: 424, z: 540, kind: 'regular' },
    // Varrock Interior Pocket Garden Trees (just like real OSRS city courtyards!)
    { x: 432, z: 556, kind: 'regular' }, { x: 465, z: 556, kind: 'regular' }, { x: 486, z: 562, kind: 'regular' },
    { x: 426, z: 602, kind: 'regular' }, { x: 444, z: 632, kind: 'regular' }, { x: 476, z: 626, kind: 'regular' },
    { x: 506, z: 618, kind: 'regular' }, { x: 486, z: 628, kind: 'regular' },
    // West Suburbs (Juliet & Gertrude clusters)
    { x: 386, z: 568, kind: 'oak' }, { x: 390, z: 572, kind: 'regular' }, { x: 398, z: 572, kind: 'regular' },
    { x: 398, z: 604, kind: 'oak' }, { x: 402, z: 608, kind: 'regular' }, { x: 394, z: 618, kind: 'regular' },
    { x: 388, z: 628, kind: 'oak' }, { x: 380, z: 632, kind: 'regular' }, { x: 384, z: 636, kind: 'oak' },
    // Jolly Boar & Lumber Yard Forest Clusters
    { x: 518, z: 508, kind: 'oak' }, { x: 522, z: 512, kind: 'regular' }, { x: 524, z: 524, kind: 'regular' },
    { x: 520, z: 534, kind: 'oak' }, { x: 538, z: 544, kind: 'oak' }, { x: 544, z: 548, kind: 'regular' },
    { x: 552, z: 546, kind: 'oak' }, { x: 560, z: 544, kind: 'regular' }, { x: 574, z: 512, kind: 'oak' },
    { x: 578, z: 518, kind: 'regular' }, { x: 582, z: 526, kind: 'regular' }, { x: 578, z: 540, kind: 'oak' },
    // King's Road & Silvarea Clusters
    { x: 542, z: 560, kind: 'oak' }, { x: 548, z: 556, kind: 'regular' }, { x: 556, z: 572, kind: 'regular' },
    { x: 562, z: 568, kind: 'oak' }, { x: 572, z: 546, kind: 'oak' }, { x: 580, z: 548, kind: 'regular' },
    { x: 586, z: 552, kind: 'regular' }, { x: 638, z: 528, kind: 'dead' }, { x: 640, z: 558, kind: 'regular' },
    // SE Varrock Woodland Clusters (Unicorns & Bears!)
    { x: 484, z: 658, kind: 'oak' }, { x: 488, z: 662, kind: 'regular' }, { x: 494, z: 660, kind: 'oak' },
    { x: 504, z: 660, kind: 'oak' }, { x: 486, z: 672, kind: 'regular' }, { x: 492, z: 676, kind: 'oak' },
    { x: 500, z: 674, kind: 'oak' }, { x: 512, z: 682, kind: 'regular' }, { x: 516, z: 684, kind: 'oak' },
    { x: 536, z: 672, kind: 'oak' }, { x: 540, z: 664, kind: 'regular' }, { x: 540, z: 652, kind: 'regular' },
    { x: 528, z: 640, kind: 'oak' }, { x: 478, z: 684, kind: 'regular' }, { x: 494, z: 688, kind: 'oak' },
    // South Varrock & Digsite Fringe Clusters
    { x: 454, z: 674, kind: 'regular' }, { x: 472, z: 674, kind: 'oak' },
    { x: 552, z: 620, kind: 'oak' }, { x: 558, z: 628, kind: 'regular' }, { x: 554, z: 642, kind: 'oak' },
    { x: 582, z: 676, kind: 'oak' }, { x: 586, z: 682, kind: 'regular' }, { x: 612, z: 664, kind: 'regular' }, { x: 622, z: 664, kind: 'oak' },
    // Dense Wave 7 HDOS Layered Forest Clusters across Varrock East, King's Road, Silvarea, Lumber Yard & South Woods!
    { x: 526, z: 506, kind: 'oak' }, { x: 524, z: 516, kind: 'regular' }, { x: 572, z: 524, kind: 'oak' }, { x: 576, z: 532, kind: 'regular' },
    { x: 584, z: 516, kind: 'oak' }, { x: 590, z: 522, kind: 'regular' }, { x: 594, z: 530, kind: 'oak' }, { x: 586, z: 538, kind: 'regular' },
    { x: 534, z: 566, kind: 'oak' }, { x: 540, z: 572, kind: 'regular' }, { x: 526, z: 576, kind: 'oak' }, { x: 546, z: 584, kind: 'regular' },
    { x: 554, z: 588, kind: 'oak' }, { x: 560, z: 598, kind: 'regular' }, { x: 544, z: 602, kind: 'oak' }, { x: 550, z: 612, kind: 'regular' },
    { x: 538, z: 616, kind: 'oak' }, { x: 544, z: 628, kind: 'regular' }, { x: 534, z: 632, kind: 'oak' }, { x: 546, z: 644, kind: 'regular' },
    { x: 562, z: 650, kind: 'oak' }, { x: 556, z: 662, kind: 'regular' }, { x: 566, z: 668, kind: 'oak' }, { x: 574, z: 672, kind: 'regular' },
    { x: 548, z: 678, kind: 'oak' }, { x: 538, z: 682, kind: 'regular' }, { x: 526, z: 688, kind: 'oak' }, { x: 506, z: 686, kind: 'regular' },
    { x: 474, z: 666, kind: 'oak' }, { x: 480, z: 656, kind: 'regular' }, { x: 472, z: 682, kind: 'oak' }, { x: 462, z: 684, kind: 'regular' },
    { x: 452, z: 682, kind: 'oak' }, { x: 422, z: 662, kind: 'regular' }, { x: 416, z: 656, kind: 'oak' }, { x: 392, z: 636, kind: 'regular' },
    { x: 382, z: 602, kind: 'oak' }, { x: 396, z: 612, kind: 'regular' }, { x: 386, z: 622, kind: 'oak' }, { x: 394, z: 630, kind: 'regular' },
    { x: 634, z: 546, kind: 'dead' }, { x: 638, z: 538, kind: 'dead' }, { x: 644, z: 556, kind: 'oak' }, { x: 638, z: 572, kind: 'regular' },
    { x: 642, z: 584, kind: 'oak' }, { x: 642, z: 598, kind: 'regular' }, { x: 628, z: 644, kind: 'oak' }, { x: 624, z: 654, kind: 'regular' },
    { x: 614, z: 656, kind: 'oak' }, { x: 596, z: 660, kind: 'regular' }, { x: 586, z: 648, kind: 'oak' },
    { x: 476, z: 504, kind: 'yew' }, { x: 492, z: 504, kind: 'oak' }, { x: 502, z: 506, kind: 'regular' },
    { x: 634, z: 626, kind: 'willow' }, { x: 638, z: 636, kind: 'willow' },
  ];
  wb.addTreeGrove(trees);

  // 13B. WAVE 7 HDOS 3D ROADSIDE, AVENUE, RUIN & RIVERBANK SCENERY (Kills bare open-world expanses!)
  // Streetlamps lining Varrock Square, Palace Avenue, Gatehouses & Grand Exchange approach
  for (const [lx, lz] of [
    [445, 583], [451, 583], [445, 597], [451, 597], [444, 574], [450, 574],
    [444, 608], [444, 626], [444, 640], [450, 640], [432, 591], [418, 591],
    [462, 591], [478, 591], [496, 591], [508, 591], [404, 589], [404, 597],
    [518, 589], [518, 597], [443, 654], [451, 654], [390, 562], [400, 562],
    [464, 506], [472, 506], [510, 528], [602, 676], [608, 676], [648, 533],
  ]) {
    wb.addProp({ modelId: 'lamp_post', name: 'Varrock Streetlamp', examine: 'Warm wrought-iron city lantern.', x: lx, z: lz });
  }
  // Road Signposts at major intersections
  for (const [sx, sz, text] of [
    [403, 590, 'West: Barbarian Village & Edgeville | North: Grand Exchange | East: Varrock Square.'],
    [452, 656, 'North: Varrock | South: Champions Guild & Lumbridge | East: Varrock East Mine.'],
    [520, 589, 'West: Varrock East Gate | North: Lumber Yard & Earth Altar | East: Digsite & Paterdomus.'],
    [568, 584, 'North: Silvarea & Paterdomus | South: Digsite & Exam Centre | West: Varrock.'],
    [496, 518, 'West: Varrock Palace | East: Jolly Boar Inn & Lumber Yard | North: Wilderness Ditch.'],
  ] as [number, number, string][]) {
    wb.addProp({ modelId: 'signpost', name: 'Road Signpost', examine: text, x: sx, z: sz });
  }
  // Contiguous roadside wooden fences & low dry-stone walls framing Varrock approaches & highways (ZERO 1-tile hurdle gaps!)
  for (const [x1, z1, x2, z2, rot] of [
    [390, 595, 393, 595, 0], [454, 656, 457, 656, 0], [556, 562, 559, 562, 0],
    [568, 610, 568, 614, 1], [578, 654, 578, 657, 1],
  ] as [number, number, number, number, TileRotation][]) {
    for (let fx = x1; fx <= x2; fx++) {
      for (let fz = z1; fz <= z2; fz++) {
        wb.addProp({ modelId: 'fence_wood', name: 'Roadside Fence', examine: 'Weathered oak highway rail.', x: fx, z: fz, rotation: rot });
      }
    }
  }
  for (const [x1, z1, x2, z2, rot] of [
    [528, 596, 532, 596, 0], [590, 678, 593, 678, 0], [594, 676, 597, 676, 0],
  ] as [number, number, number, number, TileRotation][]) {
    for (let wx = x1; wx <= x2; wx++) {
      for (let wz = z1; wz <= z2; wz++) {
        wb.addProp({ modelId: 'stone_wall_low', name: 'Low Stone Wall', examine: 'Mossy dry-stone border wall.', x: wx, z: wz, rotation: rot });
      }
    }
  }
  // Roadside carts, hay bales, chopped stumps, weathered stone ruins & forest understory bushes/boulders
  for (const [cx, cz] of [[400, 598], [455, 658], [530, 584], [556, 540], [594, 672]]) {
    wb.addProp({ modelId: 'wooden_cart', name: 'Merchant Cart', examine: 'Laden with Varrock trade crates.', x: cx, z: cz });
  }
  for (const [hx, hz] of [[402, 598], [552, 540], [385, 625], [532, 586]]) {
    wb.addProp({ modelId: 'hay_bale', name: 'Hay Bale', examine: 'Golden tied straw.', x: hx, z: hz });
  }
  for (const [rx, rz] of [[548, 592], [588, 574], [558, 656], [480, 674], [522, 634]]) {
    wb.addProp({ modelId: 'stone_ruin_arch', name: 'Weathered Stone Arch', examine: 'Crumbling First Age Misthalin masonry arch.', x: rx, z: rz, solid: false });
  }
  for (const [cx, cz] of [[530, 558], [550, 576], [584, 564], [550, 634], [486, 668], [568, 534], [626, 650]]) {
    wb.addProp({ modelId: 'cliff_rock_outcrop', name: 'Mossy Rock Outcrop', examine: 'Multi-tiered mossy fieldstone outcrop.', x: cx, z: cz });
  }
  for (const [ex, ez] of [[484, 504], [516, 504], [574, 506], [586, 510], [534, 678], [478, 688]]) {
    wb.addProp({ modelId: 'tree_evergreen', category: 'tree', name: 'Evergreen', examine: 'Tall northern Misthalin spruce.', x: ex, z: ez, width: 2, depth: 2, solid: true, blocksProjectiles: true, actions: ['Chop down', 'Examine'], resourceType: 'regular' });
  }
  for (const [ux, uz] of [
    [522, 530], [538, 552], [560, 554], [576, 554], [546, 616], [562, 638],
    [482, 662], [506, 678], [468, 676], [390, 610], [428, 656], [592, 668],
    [618, 668], [492, 524], [576, 522], [536, 598],
  ]) {
    wb.addProp({ modelId: 'fern_clump', name: 'Woodland Ferns', examine: 'Lush arching forest fern fronds.', x: ux, z: uz, solid: false });
  }
  for (const [lx, lz] of [[542, 538], [562, 540], [518, 520], [496, 654], [564, 612]]) {
    wb.addProp({ modelId: 'fallen_log', name: 'Mossy Fallen Log', examine: 'Hollow oak log dotted with fungi.', x: lx, z: lz });
  }
  wb.addProp({ modelId: 'axe_in_stump', name: 'Chopping Stump', examine: 'Woodsman hatchet buried in oak.', x: 530, z: 534 });
  // Dry-bank River Salve cattails, moored rowboat & dock bollards at Digsite Panning Dock
  for (const [rx, rz] of [[636, 616], [636, 626], [648, 540], [648, 529], [644, 610], [642, 632]]) {
    wb.addProp({ modelId: 'river_cattails', name: 'River Salve Cattails', examine: 'Swaying cattails along mossy bank stones.', x: rx, z: rz, solid: false });
  }
  wb.addProp({ modelId: 'dock_bollard', name: 'Panning Dock Bollard', examine: 'Coiled mooring rope.', x: 637, z: 622 });
  wb.addProp({ modelId: 'rowboat', name: 'Digsite Rowboat', examine: 'Moored beside the panning jetty.', x: 643, z: 624, solid: true });

  // 14. ICONIC GROUND SPAWNS
  wb.addGroundSpawn('jug_of_wine', 490, 641, 0, 1, 60);
  wb.addGroundSpawn('coins', 448, 588, 0, 5, 50);
  wb.addGroundSpawn('brass_key', 380, 570, 0, 1, 80);
  wb.addGroundSpawn('pot', 440, 521, 0, 1, 60);
  wb.addGroundSpawn('bucket', 439, 524, 0, 1, 60);
  wb.addGroundSpawn('cadava_berries', 496, 668, 0, 1, 50);
  wb.addGroundSpawn('cadava_berries', 502, 672, 0, 1, 50);
  wb.addGroundSpawn('bones', 466, 664, 0, 1, 50);
  wb.addGroundSpawn('plank', 546, 514, 0, 1, 60);
  wb.addGroundSpawn('plank', 554, 518, 0, 1, 60);
  wb.addGroundSpawn('spade', 573, 644, 0, 1, 70);
}

// ============================================================================
// VARROCK, GE, LUMBER YARD, SILVAREA & DIGSITE NPC SPAWNS
// ============================================================================

let _vNpcId = 4000;
const vsp = (typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): NpcSpawnDef => ({
  id: _vNpcId++,
  typeId,
  x,
  z,
  plane,
  facing,
});

const VARROCK_NPC_SPAWNS: readonly NpcSpawnDef[] = [
  // Grand Exchange: 4 Outward-Facing GE Clerks + 4 Bankers (aligned cleanly behind spacious r=4 booths!)
  vsp('ge_clerk', 395, 526, 0, 128), vsp('ge_clerk', 398, 529, 0, 192), vsp('ge_clerk', 395, 532, 0, 0), vsp('ge_clerk', 392, 529, 0, 64),
  vsp('banker', 393, 527, 0, 128), vsp('banker', 397, 527, 0, 192), vsp('banker', 397, 531, 0, 0), vsp('banker', 393, 531, 0, 64),
  vsp('man', 387, 531, 0, 192), vsp('woman', 403, 531, 0, 64),

  // Varrock West Bank (5 Bankers behind booths)
  vsp('banker', 418, 581, 0, 0), vsp('banker', 419, 581, 0, 0), vsp('banker', 420, 581, 0, 0), vsp('banker', 421, 581, 0, 0), vsp('banker', 422, 581, 0, 0),

  // Varrock East Bank (5 Bankers behind booths)
  vsp('banker', 485, 603, 0, 128), vsp('banker', 486, 603, 0, 128), vsp('banker', 487, 603, 0, 128), vsp('banker', 488, 603, 0, 128), vsp('banker', 489, 603, 0, 128),

  // Varrock Palace Royalty, Officers & Guards (P0 + P1 + NEW P2 Rooftop Deck & Captain Rovin!)
  vsp('king_roald', 450, 545, 0, 0),
  vsp('reldo', 440, 533, 0, 192),
  vsp('sir_prysin', 440, 547, 0, 192),
  vsp('captain_rovin', 460, 547, 2, 64),
  vsp('guard', 446, 555, 0, 0), vsp('guard', 454, 555, 0, 0), vsp('guard', 450, 531, 0, 0),
  vsp('guard', 460, 534, 0, 64), vsp('guard', 450, 514, 0, 128), vsp('guard', 448, 549, 1, 0),
  vsp('guard', 450, 524, 2, 0), vsp('guard', 450, 547, 2, 128),

  // Varrock Square, Shops, Church & Inns
  vsp('romeo', 449, 587, 0, 0),
  vsp('marley', 448, 594, 0, 0),
  vsp('gypsy_aris', 442, 587, 0, 192),
  vsp('baraek', 442, 594, 0, 192),
  vsp('stray_dog', 444, 591, 0, 0),
  vsp('stray_dog', 422, 590, 0, 192),
  vsp('shop_zaff', 435, 579, 0, 192),
  vsp('shop_thessalia', 440, 602, 0, 128),
  vsp('shop_lowe', 463, 586, 0, 64),
  vsp('shop_varrock_general', 453, 601, 0, 128),
  vsp('shop_varrock_swords', 439, 613, 0, 192),
  vsp('shop_horvik', 465, 599, 0, 64),
  vsp('shop_apothecary', 430, 615, 0, 64),
  vsp('shop_aubury', 477, 619, 0, 64),
  vsp('father_lawrence', 500, 568, 0, 64),
  vsp('shop_bartender', 453, 614, 0, 0),
  vsp('dr_harlow', 452, 619, 0, 192),
  vsp('jonny_the_beard', 453, 617, 0, 128),
  vsp('curator_haig_halen', 481, 580, 0, 0),
  vsp('straven', 477, 635, 0, 64),
  vsp('katrine', 431, 632, 0, 128),
  vsp('shop_dancing_donkey', 502, 625, 0, 0),
  vsp('shop_jolly_boar', 509, 519, 0, 0),
  vsp('sawmill_operator', 539, 517, 0, 192),
  vsp('man', 540, 515, 0, 0),

  // Juliet's Mansion & Gertrude's House
  vsp('juliet', 382, 583, 1, 0),
  vsp('gertrude', 381, 614, 0, 128),

  // Varrock City Gates Guards & Citizens (positioned cleanly outside wide 5–7 tile gateways!)
  vsp('guard', 404, 588, 0, 64), vsp('guard', 405, 598, 0, 64),
  vsp('guard', 442, 646, 0, 0), vsp('guard', 452, 646, 0, 0),
  vsp('guard', 517, 588, 0, 192), vsp('guard', 517, 598, 0, 192),
  vsp('guard', 390, 554, 0, 0), vsp('guard', 400, 554, 0, 0),
  vsp('guard', 442, 592, 0, 0), vsp('guard', 456, 592, 0, 64),
  vsp('man', 446, 595, 0, 0), vsp('woman', 452, 595, 0, 128),
  vsp('man', 426, 594, 0, 192), vsp('woman', 472, 594, 0, 64),
  vsp('man', 480, 578, 0, 0), vsp('woman', 478, 575, 0, 192), vsp('man', 480, 577, 2, 0),
  vsp('man', 476, 636, 0, 64), vsp('woman', 430, 631, 0, 128),
  vsp('dark_wizard_lvl7', 491, 639, 0, 128),

  // Dark Wizards' Stone Circle South of Varrock (Delrith + Dark Wizards!)
  vsp('delrith', 464, 660, 0, 0),
  vsp('dark_wizard_lvl7', 460, 660, 0, 0), vsp('dark_wizard_lvl7', 468, 660, 0, 0),
  vsp('dark_wizard_lvl7', 460, 665, 0, 128), vsp('dark_wizard_lvl20', 468, 665, 0, 128), vsp('dark_wizard_lvl20', 464, 667, 0, 128),

  // SE Varrock Woodland: Unicorns, Bears, Grizzly Bear & Imp!
  vsp('unicorn', 492, 666, 0, 0), vsp('unicorn', 502, 670, 0, 192), vsp('unicorn', 496, 672, 0, 64),
  vsp('bear', 514, 676, 0, 0), vsp('bear', 524, 682, 0, 64), vsp('bear', 484, 678, 0, 192),
  vsp('grizzly_bear', 506, 678, 0, 128),
  vsp('imp', 456, 676, 0, 0),

  // East Misthalin: Paterdomus Monks (P0 + P1 Drezel's Abbey Cell!), Digsite Workmen & Exam Centre Scholars
  vsp('monk', 661, 535, 0, 0), vsp('monk', 658, 537, 0, 192), vsp('monk', 661, 535, 1, 0),
  vsp('man', 590, 600, 0, 0), vsp('woman', 606, 612, 0, 192), vsp('man', 620, 622, 0, 64),
  vsp('man', 605, 687, 0, 128), vsp('woman', 600, 689, 0, 0),
];

const VARROCK_ZONES: readonly ZoneDef[] = [
  { id: 'grand_exchange', name: 'Grand Exchange', minX: 360, maxX: 436, minZ: 500, maxZ: 558, biome: 'temperate', musicTrack: 'grand_exchange', skyHex: '#8CC4EE', fogStart: 60, fogEnd: 146 },
  { id: 'varrock_palace', name: 'Varrock Palace', minX: 434, maxX: 484, minZ: 510, maxZ: 558, biome: 'temperate', musicTrack: 'medieval', skyHex: '#8AC2EA', fogStart: 58, fogEnd: 142 },
  { id: 'lumber_yard', name: 'Lumber Yard', minX: 528, maxX: 574, minZ: 502, maxZ: 540, biome: 'temperate', musicTrack: 'autumn_voyage', skyHex: '#86BCE6', fogStart: 54, fogEnd: 136 },
  { id: 'paterdomus', name: 'Paterdomus & Silvarea', minX: 590, maxX: 696, minZ: 510, maxZ: 575, biome: 'spooky', musicTrack: 'morytania', skyHex: '#7A96B4', fogStart: 48, fogEnd: 122 },
  { id: 'digsite', name: 'Digsite & Exam Centre', minX: 564, maxX: 650, minZ: 576, maxZ: 706, biome: 'temperate', musicTrack: 'autumn_voyage', skyHex: '#8EC0E6', fogStart: 56, fogEnd: 138 },
  { id: 'varrock', name: 'Varrock', minX: 376, maxX: 556, minZ: 496, maxZ: 694, biome: 'temperate', musicTrack: 'medieval', skyHex: '#88BFE8', fogStart: 56, fogEnd: 140 },
];

export const varrockRegion: RegionModule = {
  id: 'varrock',
  name: 'Varrock, Grand Exchange, Lumber Yard & Digsite',
  bounds: { minX: 360, maxX: 696, minZ: 484, maxZ: 706 },
  build: buildVarrockRegion,
  npcSpawns: VARROCK_NPC_SPAWNS,
  zones: VARROCK_ZONES,
};
