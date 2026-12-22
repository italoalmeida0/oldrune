// Hand-Authored Region Module: Barbarian Village (Gunnarsgrunn), Cooks' Guild, Edgeville,
// Edgeville Monastery, Body Altar, Ice Mountain, Camdozaal, Dwarven Mine Surface,
// Black Knights' Fortress, Goblin Village, Burthorpe, Death Plateau, Warriors' Guild, Heroes' Guild & Taverley!
// Locked 1:1 Isotropic Reference Coordinate System (`REF_PX_PER_TILE = 2.10, REF_OFFSET_X = 12, REF_OFFSET_Z = 10`)
// Wave 2B Proportion Pass: Cozy 5x5-7x6 cottages, authentic slender Black Knights' Fortress, compact Monastery/Guilds,
// crisp 2-3 tile roads & bridges, clustered woodland groves, and 100% synced `DUNGEON_PORTALS` & `ALTAR_PORTALS`!
// Disjoint Bounds: x 14..358, z 384..638 + Cooks' Guild pocket x 358..374, z 559..584 (ZERO overlap with varrock.ts, falador.ts, draynor.ts or wilderness.ts!)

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

/** Named Northwest Asgarnia & Edgeville/Barbarian surface coordinates for quests, teleports & dungeons */
export const BARBARIAN_EDGEVILLE_ANCHORS = {
  edgevilleBank: { x: 319, z: 521, plane: 0 as Plane },
  edgevilleDungeonTrapdoor: { x: 317, z: 543, plane: 0 as Plane },
  edgevilleMonastery: { x: 272, z: 538, plane: 0 as Plane },
  prayerGuildAltar: { x: 272, z: 516, plane: 1 as Plane },
  barbarianVillage: { x: 308, z: 595, plane: 0 as Plane },
  strongholdEntrance: { x: 309, z: 600, plane: 0 as Plane },
  cooksGuild: { x: 366, z: 575, plane: 0 as Plane },
  bodyAltarRuins: { x: 264, z: 574, plane: 0 as Plane },
  iceMountainOracle: { x: 229, z: 528, plane: 0 as Plane },
  godWarsCrevice: { x: 232, z: 514, plane: 0 as Plane },
  camdozaalEntrance: { x: 208, z: 526, plane: 0 as Plane },
  dwarvenMineLadder: { x: 235, z: 574, plane: 0 as Plane },
  blackKnightsFortress: { x: 236, z: 472, plane: 0 as Plane },
  goblinVillage: { x: 174, z: 516, plane: 0 as Plane },
  burthorpeCastle: { x: 100, z: 451, plane: 0 as Plane },
  warriorsGuild: { x: 64, z: 470, plane: 0 as Plane },
  heroesGuild: { x: 123, z: 501, plane: 0 as Plane },
  druidsCircle: { x: 118, z: 518, plane: 0 as Plane },
  taverleyPlaza: { x: 124, z: 547, plane: 0 as Plane },
  taverleyGate: { x: 152, z: 586, plane: 0 as Plane },
  taverleyDungeonLadder: { x: 106, z: 637, plane: 0 as Plane },
  edgevilleCanoe: { x: 339, z: 518, plane: 0 as Plane },
  barbarianCanoe: { x: 330, z: 593, plane: 0 as Plane },
} as const;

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
    }
  }
}

/** Crisp 2-tile or 3-tile wide OSRS road/path (NEVER chunky 5+ tile highway slabs!) */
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

/** Crisp authentic 2-3 tile OSRS stone/wood bridge (clears water collision & registers explicit bridge arch cleanly!) */
function paintCrispBridge(
  wb: WorldBuilder,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  overlay: TileOverlayId = TileOverlay.TIMBER_PLANK,
  width: 2 | 3 = 3
): void {
  const offsets: readonly number[] = width === 3 ? [-1, 0, 1] : [0, 1];
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1);
  const horiz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
  let minX = WORLD_SIZE;
  let maxX = 0;
  let minZ = WORLD_SIZE;
  let maxZ = 0;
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
      if (tx < minX) minX = tx;
      if (tx > maxX) maxX = tx;
      if (tz < minZ) minZ = tz;
      if (tz > maxZ) maxZ = tz;
    }
  }
  if (minX <= maxX && minZ <= maxZ && overlay !== TileOverlay.DOCK_WOOD) {
    const style =
      overlay === TileOverlay.TIMBER_PLANK
        ? 'wood'
        : overlay === TileOverlay.WHITE_LIMESTONE
          ? 'white_stone'
          : overlay === TileOverlay.SANDSTONE_TILE
            ? 'sandstone'
            : 'stone';
    wb.registerExplicitBridgeSpan(minX, maxX, minZ, maxZ, horiz ? 'x' : 'z', style);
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

function paintRiverRibbon(wb: WorldBuilder, waypoints: readonly [number, number][], halfWidth = 1.6): void {
  const r = Math.ceil(halfWidth);
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x1, z1] = waypoints[i];
    const [x2, z2] = waypoints[i + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1) * 2;
    for (let s = 0; s <= steps; s++) {
      const cx = x1 + ((x2 - x1) * s) / steps;
      const cz = z1 + ((z2 - z1) * s) / steps;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = Math.round(cx + dx);
          const tz = Math.round(cz + dz);
          if (!wb.inBounds(tx, tz)) continue;
          if (Math.hypot(tx - cx, tz - cz) > halfWidth) continue;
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

interface CottageSpec {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorEdge: CardinalDir;
  notch?: { minX: number; maxX: number; minZ: number; maxZ: number };
  wallKind?: WallEdgeKind;
  buildingStyle?: BuildingVisualStyle;
  roofStyle?: BuildingRoofStyle;
  roofColor?: string;
  wallColor?: string;
  floorOverlay?: TileOverlayId;
  props: PropPlacementSpec[];
  secondFloor?: {
    stairsX: number;
    stairsZ: number;
    landingX: number;
    landingZ: number;
    props: PropPlacementSpec[];
  };
}

function buildCottage(wb: WorldBuilder, spec: CottageSpec): number {
  const midX = Math.floor((spec.minX + spec.maxX) / 2);
  const midZ = Math.floor((spec.minZ + spec.maxZ) / 2);
  const dx = spec.doorEdge === 'W' ? spec.minX : spec.doorEdge === 'E' ? spec.maxX : midX;
  const dz = spec.doorEdge === 'N' ? spec.minZ : spec.doorEdge === 'S' ? spec.maxZ : midZ;

  const wallKind = spec.wallKind ?? 'wall_stone';
  const buildingStyle =
    spec.buildingStyle ??
    (wallKind === 'wall_tudor' ? 'tudor' : wallKind === 'wall_palisade' ? 'barbarian_timber' : 'medieval_stone');
  const roofStyle = spec.roofStyle ?? 'thatch_gable';
  const roofColor = spec.roofColor ?? '#B49F5E';
  const wallColor = spec.wallColor ?? (buildingStyle === 'tudor' ? '#EFE8D8' : '#8A8882');
  const cutouts = spec.notch ? [spec.notch] : undefined;

  const floors: PlaneFootprintSpec[] = [
    { plane: 0, shapes: [{ minX: spec.minX, maxX: spec.maxX, minZ: spec.minZ, maxZ: spec.maxZ }], cutouts, floorOverlay: spec.floorOverlay ?? TileOverlay.TIMBER_PLANK },
  ];
  const allProps: PropPlacementSpec[] = [...spec.props];

  // Auto-dress cozy cottages/shops so ZERO buildings feel sparse (strictly collision-safe vs NPCs/doors/stairs!)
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
  for (const sp of BARBARIAN_EDGEVILLE_NPC_SPAWNS) {
    if ((sp.plane ?? 0) === 0 && sp.x >= spec.minX && sp.x <= spec.maxX && sp.z >= spec.minZ && sp.z <= spec.maxZ) {
      markOcc(sp.x, sp.z);
    }
  }
  if (!allProps.some((p) => (p.plane ?? 0) === 0 && p.modelId?.includes('rug'))) {
    const rx = Math.max(spec.minX + 1, Math.min(spec.maxX - 1, midX));
    const rz = Math.max(spec.minZ + 1, Math.min(spec.maxZ - 1, midZ));
    if (!inNotch(rx, rz)) {
      allProps.push({ modelId: 'rug_woven_oval', name: 'Woven Rug', examine: 'Adds rustic warmth to the floor.', x: rx, z: rz, solid: false });
    }
  }
  if (!allProps.some((p) => (p.plane ?? 0) === 0 && (p.modelId === 'torch_sconce' || p.modelId === 'fireplace' || p.modelId === 'campfire' || p.modelId === 'candelabra_stand'))) {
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
  const cozyPalette: readonly { modelId: string; name: string; examine: string }[] = [
    { modelId: 'potted_plant', name: 'Potted Fern', examine: 'Fresh cottage greenery.' },
    { modelId: 'barrel', name: 'Storage Barrel', examine: 'Provisions and ale.' },
    { modelId: 'crate', name: 'Wooden Crate', examine: 'Packed household supplies.' },
    { modelId: 'bookcase', name: 'Cottage Shelf', examine: 'Books and jars.' },
    { modelId: 'bench', name: 'Oak Bench', examine: 'Simple timber seating.' },
  ];
  const corners: [number, number][] = [
    [spec.minX, spec.minZ],
    [spec.maxX, spec.minZ],
    [spec.minX, spec.maxZ],
    [spec.maxX, spec.maxZ],
    [spec.minX + 1, spec.minZ],
    [spec.maxX - 1, spec.maxZ],
  ];
  let added = 0;
  const seed = (spec.minX * 5 + spec.minZ * 11) % cozyPalette.length;
  const targetAdd = spec.props.length < 4 ? 3 : 2;
  for (const [cx, cz] of corners) {
    if (added >= targetAdd) break;
    if (inNotch(cx, cz) || occ0.has(`${cx},${cz}`)) continue;
    if (Math.abs(cx - dx) + Math.abs(cz - dz) <= 1) continue;
    const item = cozyPalette[(seed + added) % cozyPalette.length];
    allProps.push({ modelId: item.modelId, name: item.name, examine: item.examine, x: cx, z: cz });
    markOcc(cx, cz);
    added++;
  }

  if (spec.secondFloor) {
    const sf = spec.secondFloor;
    floors.push({ plane: 1, shapes: [{ minX: spec.minX, maxX: spec.maxX, minZ: spec.minZ, maxZ: spec.maxZ }], cutouts, floorOverlay: TileOverlay.TIMBER_PLANK });
    allProps.push(
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Stairs', examine: `Climbs to upper floor of ${spec.name}.`, plane: 0, x: sf.stairsX, z: sf.stairsZ, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: sf.stairsX, fromZ: sf.stairsZ, upDest: { plane: 1, x: sf.landingX, z: sf.landingZ } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Stairs', examine: `Descends to ground floor of ${spec.name}.`, plane: 1, x: sf.stairsX, z: sf.stairsZ, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 1, fromX: sf.stairsX, fromZ: sf.stairsZ, downDest: { plane: 0, x: sf.landingX, z: sf.landingZ } } },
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

function buildRoundHut(
  wb: WorldBuilder,
  name: string,
  cx: number,
  cz: number,
  radius: number,
  doorEdge: CardinalDir,
  style: 'barbarian' | 'taverley' | 'goblin',
  props: PropPlacementSpec[]
): number {
  const dx = doorEdge === 'W' ? cx - radius : doorEdge === 'E' ? cx + radius : cx;
  const dz = doorEdge === 'N' ? cz - radius : doorEdge === 'S' ? cz + radius : cz;
  const hutProps: PropPlacementSpec[] = [...props];
  if (!hutProps.some((p) => p.modelId?.includes('rug'))) {
    hutProps.push({ modelId: 'rug_woven_oval', name: 'Woven Hut Rug', examine: 'Warm hand-woven fur rug.', x: cx, z: cz, solid: false });
  }
  const sconceX = doorEdge === 'N' ? cx : doorEdge === 'S' ? cx : doorEdge === 'W' ? cx + radius : cx - radius;
  const sconceZ = doorEdge === 'N' ? cz + radius : doorEdge === 'S' ? cz - radius : cz;
  if (!hutProps.some((p) => p.x === sconceX && p.z === sconceZ)) {
    hutProps.push({ modelId: 'torch_sconce', name: 'Hut Wall Torch', examine: 'Warm firelight inside the timber hut.', x: sconceX, z: sconceZ, solid: false });
  }
  return wb.buildCompositeStructure({
    name,
    wallKind: style === 'taverley' ? 'wall_falador_white' : 'wall_palisade',
    buildingStyle: style === 'taverley' ? 'falador_white' : 'barbarian_timber',
    roofStyle: style === 'barbarian' ? 'conical_shingle' : 'octagonal_conical',
    roofColor: style === 'goblin' ? '#5A432C' : style === 'barbarian' ? '#C4B88A' : '#5C3E1E',
    wallColor: style === 'taverley' ? '#EFECE2' : '#7A5E3E',
    floors: [{ plane: 0, shapes: [{ kind: 'octagon', cx, cz, radius, cutCorner: Math.max(1, Math.floor(radius * 0.45)) }], floorOverlay: style === 'goblin' ? TileOverlay.DIRT_PATH : TileOverlay.TIMBER_PLANK }],
    towers: [],
    ...(style === 'taverley'
      ? { doors: [{ plane: 0, x: dx, z: dz, edge: doorEdge, kind: 'door_wood' as WallEdgeKind }] }
      : { openings: [{ plane: 0, x: dx, z: dz, edge: doorEdge }] }),
    props: hutProps,
  });
}

// ============================================================================
// BUILD BARBARIAN VILLAGE, COOKS' GUILD, EDGEVILLE, MONASTERY, ICE MOUNTAIN,
// BLACK KNIGHTS' FORTRESS, GOBLIN VILLAGE, BURTHORPE & TAVERLEY!
// ============================================================================

function buildBarbarianEdgevilleRegion(wb: WorldBuilder): void {
  // 1. Mark disjoint hand-authored domain cleanly (stopping north of Falador at z<=598 west of Barbarian!)
  wb.markHandAuthored(14, 384, 152, 638);
  wb.markHandAuthored(153, 430, 285, 598);
  wb.markHandAuthored(286, 492, 356, 628);
  wb.markHandAuthored(358, 559, 374, 584);

  // Restore Western Mountain Range (White Wolf / Trollheim cliffs) organically (ZERO fake ocean sliver!)
  for (let z = 386; z <= 610; z++) {
    const ridgeX = Math.round(40 + Math.sin(z * 0.042) * 7 + Math.cos(z * 0.11) * 3 + (z > 495 ? 7 : 0));
    wb.fillRect(0, 14, z, ridgeX, z, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, true);
    if (z >= 492 && z <= 604) {
      wb.fillRect(0, ridgeX + 1, z, ridgeX + 9, z, TileUnderlay.GRASS_FOREST, TileOverlay.NONE, true);
    }
  }
  // Authentic Craggy Terraced Death Plateau (x: 18..146, z: 386..430 — towering +11.5m vertical sandstone cliff!)
  fillOrganicEllipse(wb, 58, 408, 22, 13, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 5);
  fillOrganicEllipse(wb, 72, 424, 18, 12, TileUnderlay.CANYON_SANDSTONE, TileOverlay.NONE, 9);
  fillOrganicEllipse(wb, 50, 426, 15, 11, TileUnderlay.CANYON_SANDSTONE, TileOverlay.NONE, 11);
  fillOrganicEllipse(wb, 64, 400, 18, 8, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, 14);
  // Craggy northern & western escarpment rims + narrow 2-tile winding switchback trail!
  wb.buildCityWallPolyline(0, [[38, 416], [42, 404], [54, 396], [76, 396], [88, 404]], 'wall_low_stone');
  wb.buildCityWallPolyline(0, [[44, 414], [62, 414], [74, 410]], 'wall_low_stone');
  paintCrispRoad(wb, [[88, 452], [80, 438], [64, 432], [46, 428], [44, 418], [66, 418], [80, 408], [64, 401], [48, 402]], TileOverlay.DIRT_PATH, 2);

  // Restore continuous River Lum & meandering Burthorpe -> Taverley Valley Stream!
  paintRiverRibbon(wb, [[340, 464], [348, 480], [355, 496], [354, 510], [344, 524], [330, 538], [327, 558], [330, 576], [337, 594], [332, 608], [338, 624], [345, 634]], 1.8);
  paintRiverRibbon(wb, [[113, 456], [116, 472], [112, 492], [110, 512], [114, 532], [117, 550], [116, 566]], 1.4);

  // Preserve ref roads inside Edgeville/Monastery/Cooks' Guild + organic Barbarian soil
  fillGrassPreservingRefRoads(wb, 294, 496, 346, 564, TileUnderlay.GRASS_MEADOW);
  fillOrganicEllipse(wb, 309, 598, 20, 24, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, 9);
  fillGrassPreservingRefRoads(wb, 258, 512, 286, 546, TileUnderlay.GRASS_MEADOW);
  fillGrassPreservingRefRoads(wb, 358, 568, 374, 584, TileUnderlay.GRASS_MEADOW);

  // 1B. WAVE 10 3D TOPOGRAPHY — ICE MOUNTAIN (+11.5m), DEATH PLATEAU (+11.5m), MONASTERY (+4.4m), BKF (+5.6m),
  //     WHITE WOLF MTN (+10.5m), HEROES' GUILD (+2.2m), BURTHORPE (+2.6..3.0m), BARBARIAN (+2.8m) & TAVERLEY!
  // Broad elevated plateaus, hills & mountain ridges (mode: 'max') FIRST!
  wb.sculptHill(366, 575, 16, 15, 2.0, { mode: 'max', flatTopRatio: 0.45 }); // Cooks' Guild Rise (+2.0m)
  wb.sculptPlateau(288, 570, 328, 624, 2.8, { apron: 8, mode: 'max' }); // Barbarian Village Hillside (+2.8m)
  wb.sculptRidge([[272, 560], [276, 594], [282, 622]], 10, 5.8, { mode: 'max', flatCrestRatio: 0.35, falloff: 'steep' }); // West Rocky Escarpment (+5.8m)
  wb.sculptPlateau(294, 498, 340, 556, 2.2, { apron: 7, mode: 'max' }); // Edgeville Town Bluff (+2.2m)
  wb.sculptPlateau(258, 510, 286, 544, 4.4, { apron: 6, mode: 'max', falloff: 'steep' }); // Edgeville Monastery Steep Flat-Topped Plateau (+4.4m)
  wb.sculptHill(264, 574, 12, 12, 3.6, { mode: 'max', flatTopRatio: 0.45 }); // Body Altar Knoll (+3.6m)
  // Snow-capped Ice Mountain Summit (+11.5m main peak + +9.2m west crag + +11.0m Oracle cap + +8.8m BKF snow shoulder!)
  wb.sculptHill(226, 526, 28, 28, 11.5, { mode: 'max', flatTopRatio: 0.25, falloff: 'steep' });
  wb.sculptHill(212, 530, 16, 16, 9.2, { mode: 'max', flatTopRatio: 0.25, falloff: 'steep' });
  wb.sculptHill(229, 528, 10, 10, 11.0, { mode: 'max', flatTopRatio: 0.45, falloff: 'steep' });
  wb.sculptHill(232, 514, 11, 9, 8.2, { mode: 'max', flatTopRatio: 0.45, falloff: 'smooth' }); // Frozen God Wars Crevice glacial ledge (+8.2m)
  wb.sculptHill(210, 484, 15, 16, 8.8, { mode: 'max', flatTopRatio: 0.40, falloff: 'smooth' });
  wb.sculptPlateau(194, 562, 246, 616, 5.4, { apron: 10, mode: 'max' }); // Dwarven Mine Surface & Camdozaal Escarpment (+5.4m)
  wb.sculptPlateau(218, 432, 250, 482, 5.6, { apron: 7, mode: 'max', falloff: 'steep' }); // Black Knights' Fortress Mountain Spur (+5.6m)
  wb.sculptRidge([[154, 486], [154, 536], [176, 544], [198, 530], [196, 490]], 11, 5.6, { mode: 'max', flatCrestRatio: 0.35, falloff: 'steep' }); // Goblin Village Mountain Rim (+5.6m)
  // Death Plateau Sheer +11.5m Northern Cliff Wall & +12.2m Western Highland Crag backing Burthorpe & Warriors' Guild!
  wb.sculptPlateau(18, 386, 146, 428, 11.5, { apron: 7, mode: 'max', falloff: 'steep' });
  wb.sculptHill(42, 412, 24, 22, 12.2, { mode: 'max', flatTopRatio: 0.25, falloff: 'steep' });
  wb.sculptPlateau(44, 434, 146, 494, 2.6, { apron: 8, mode: 'max' }); // Burthorpe & Warriors' Guild Military Plateau (+2.6m)
  wb.sculptRidge([[26, 472], [32, 520], [38, 568], [34, 618]], 22, 10.5, { mode: 'max', flatCrestRatio: 0.35, falloff: 'steep' }); // Snowy White Wolf Mountain (+10.5m)
  wb.sculptPlateau(82, 492, 148, 558, 2.2, { apron: 9, mode: 'max' }); // Heroes' Guild & Druids' Foothill Terrace (+2.2m — fixes -0.58m!)
  wb.sculptHill(118, 518, 10, 10, 2.4, { mode: 'max', flatTopRatio: 0.45 }); // Druids' Circle Knoll (+2.4m)
  wb.sculptPlateau(64, 556, 148, 636, 1.6, { apron: 8, mode: 'max' }); // Taverley Rolling Emerald Pastures (+1.6m)

  // Carve sheltered bowls, pits, rivers, Taverley Lake & Wilderness Ditch cleanly (mode: 'set')!
  wb.sculptHill(309, 600, 6.5, 6.5, 1.4, { mode: 'set', flatTopRatio: 0.45, falloff: 'steep' }); // Stronghold of Security Crater (+1.4m)
  wb.sculptPlateau(162, 498, 186, 526, 1.6, { apron: 5, mode: 'set' }); // Goblin Village Sheltered Canyon Bowl (+1.6m)
  wb.carveRiverValley([[340, 464], [348, 480], [355, 496], [354, 510], [344, 524], [330, 538], [327, 558], [330, 576], [337, 594], [332, 608], [338, 624], [345, 634]], 10, { channelHalfWidth: 3.5, floorY: 0.0 });
  wb.carveRiverValley([[113, 456], [116, 472], [112, 492], [110, 512], [114, 532], [117, 550], [116, 575], [114, 608]], 4.5, { channelHalfWidth: 1.8, floorY: 0.2 });
  wb.sculptPlateau(56, 610, 142, 632, 0.0, { apron: 5, mode: 'set' }); // Taverley Lake Basin (0.0m, waterY = -0.18m)
  wb.sculptHill(106, 637, 6, 4, 1.4, { mode: 'max', flatTopRatio: 0.5 }); // Taverley Dungeon Headland (+1.4m)

  // Dead-level multi-building & citadel terraces (0.000m floor tilt!)
  wb.setBuildingTerrace(362, 571, 370, 579, 2.0, 4); // Cooks' Guild (+2.0m)
  wb.setBuildingTerrace(262, 514, 282, 540, 4.4, 4); // Edgeville Monastery (+4.4m)
  wb.setBuildingTerrace(231, 570, 240, 577, 5.4, 4); // Dwarven Mine Entrance (+5.4m)
  wb.setBuildingTerrace(222, 436, 246, 478, 5.6, 4); // Black Knights' Fortress (+5.6m)
  wb.setBuildingTerrace(50, 460, 78, 480, 2.8, 4); // Warriors' Guild (+2.8m)
  wb.setBuildingTerrace(88, 435, 112, 456, 3.0, 4); // Burthorpe Castle & Octagonal Curtain Wall (+3.0m)
  wb.setBuildingTerrace(116, 495, 130, 506, 2.2, 4); // Heroes' Guild (+2.2m)
  wb.setBuildingTerrace(121, 541, 129, 553, 2.2, 3); // Taverley Twin Fountains Plaza flush w/ North Bridge landing (+2.2m)!
  wb.setBuildingTerrace(66, 613, 73, 618, 0.22, 2); // Taverley Lake Dockhouse flush w/ 0.22m lakeside dock!

  // CRISP 2-3 TILE AUTHENTIC BRIDGES (#410 & Wave 14 — explicit arched TIMBER_PLANK spans flush w/ elevated banks!)
  paintCrispBridge(wb, 344, 507, 360, 507, TileOverlay.CASTLE_FLAGSTONE, 3); // Edgeville -> GE Bridge
  paintCrispBridge(wb, 326, 603, 344, 603, TileOverlay.TIMBER_PLANK, 3); // Barbarian -> Varrock Bridge
  paintCrispBridge(wb, 108, 472, 118, 472, TileOverlay.TIMBER_PLANK, 2); // Burthorpe Bridge
  paintCrispBridge(wb, 110, 548, 121, 548, TileOverlay.TIMBER_PLANK, 2); // Taverley North Bridge (flush w/ 2.2m Fountain Plaza!)
  paintCrispBridge(wb, 106, 610, 116, 610, TileOverlay.TIMBER_PLANK, 2); // Taverley South Bridge

  // 2. WILDERNESS DITCH ALONG EDGEVILLE NORTHERN BORDER (z = 494, x = 286..367 -> crisp -1.6m trench!)
  wb.sculptPlateau(286, 494, 350, 494, -1.6, { apron: 2, mode: 'set', falloff: 'steep' });
  wb.sculptPlateau(359, 494, 367, 494, -1.6, { apron: 2, mode: 'set', falloff: 'steep' });
  for (let wx = 286; wx <= 367; wx++) {
    if (wx >= 352 && wx <= 357) continue;
    wb.fillRect(0, wx, 493, wx, 495, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, true);
    if (wx % 4 === 0) {
      wb.addProp({
        modelId: 'wilderness_ditch', category: 'wilderness_ditch', name: 'Wilderness Ditch',
        examine: 'Cross into the Wilderness at your own peril.', x: wx, z: 494, solid: false, actions: ['Cross', 'Examine'],
        transition: { kind: 'wilderness_ditch', fromPlane: 0, fromX: wx, fromZ: 494, upDest: { plane: 0, x: wx, z: 491 }, downDest: { plane: 0, x: wx === 360 ? 362 : wx, z: 497 } },
      });
    }
  }

  // 3. CONTINUOUS TAVERLEY MEMBERS' STONE WALL & WIDE 5-TILE ARCHED GATEHOUSE (x = 152, z = 496..612 — 584..588 open, flush w/ widened `castle_gatehouse_arch`!)
  wb.buildCityWallPolyline(0, [[152, 496], [152, 583]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[152, 589], [152, 612]], 'wall_battlement');
  wb.addProp({ modelId: 'castle_gatehouse_arch', category: 'scenery', name: 'Taverley Gate', examine: 'The grand wide-arched border gate between Asgarnia and Taverley.', x: 152, z: 586, rotation: 1, solid: false });
  wb.addProp({ modelId: 'pillar_stone', name: 'Lake Border Buttress', examine: 'Anchors the Taverley border wall at the lakeshore.', x: 152, z: 612 });
  wb.addProp({ modelId: 'lamp_post', name: 'Taverley Gate Lantern', examine: 'Lights the border crossing.', x: 150, z: 590 });
  wb.addProp({ modelId: 'lamp_post', name: 'Taverley Gate Lantern', examine: 'Lights the border crossing.', x: 154, z: 590 });

  // 4. CRISP 2-TILE REGIONAL ROADS & WINDING TRAILS (#410!)
  paintCrispRoad(wb, [[124, 548], [134, 586], [152, 586], [186, 588], [224, 586], [260, 594], [290, 600]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[328, 603], [352, 596], [375, 593]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[352, 596], [366, 582]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[310, 508], [310, 526], [310, 558], [309, 574]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[310, 526], [326, 518], [344, 507], [362, 507]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[310, 526], [292, 542], [272, 554], [252, 558], [235, 580]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[272, 508], [256, 488], [237, 482]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[200, 556], [176, 534], [174, 526]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[64, 422], [86, 456], [104, 472], [116, 496], [124, 524], [124, 552], [124, 586], [104, 610], [74, 614]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[79, 471], [106, 472]], TileOverlay.COBBLESTONE, 2);
  paintCrispRoad(wb, [[118, 472], [130, 472]], TileOverlay.DIRT_PATH, 2);

  // ============================================================================
  // 5. BARBARIAN VILLAGE / GUNNARSGRUNN (x: 290..326, z: 574..624 — 100% dry bank, ZERO water palisades, ZERO white stone arches!)
  // ============================================================================
  // 4 clean timber palisade corner-segments leaving wide open 5-tile wooden gateways (East z=601..605 sits 100% flush with Barbarian 3D Timber Bridge!)
  wb.buildCityWallPolyline(0, [[290, 597], [290, 578], [294, 574], [306, 574]], 'wall_palisade');
  wb.buildCityWallPolyline(0, [[312, 574], [322, 574], [326, 578], [326, 600]], 'wall_palisade');
  wb.buildCityWallPolyline(0, [[326, 606], [326, 620], [322, 624], [312, 624]], 'wall_palisade');
  wb.buildCityWallPolyline(0, [[306, 624], [294, 624], [290, 620], [290, 603]], 'wall_palisade');
  // Smooth dirt approach connecting Barbarian interior directly onto the 3-tile Timber Bridge deck (z=602..604)
  wb.fillRect(0, 322, 602, 325, 604, TileUnderlay.DIRT_EARTH, TileOverlay.DIRT_PATH, true);
  wb.addProp({ modelId: 'wooden_barricade', name: 'Barbarian Gate Stakes', examine: 'Sharpened oak defensive stakes flanking the village gate.', x: 289, z: 595, rotation: 1 });
  wb.addProp({ modelId: 'wooden_barricade', name: 'Barbarian Gate Stakes', examine: 'Sharpened oak defensive stakes flanking the village gate.', x: 289, z: 605, rotation: 1 });
  wb.addProp({ modelId: 'standing_brazier', name: 'Stronghold Watch Brazier', examine: 'Blazing iron brazier guarding the Stronghold crater.', x: 306, z: 599 });
  wb.addProp({ modelId: 'standing_brazier', name: 'Stronghold Watch Brazier', examine: 'Blazing iron brazier guarding the Stronghold crater.', x: 312, z: 599 });

  // [1] Barbarian Longhall (295..308, 584..590 — Compact 14x7 Horned-Gable Hall!)
  buildCottage(wb, {
    name: 'Barbarian Longhall', minX: 295, maxX: 308, minZ: 584, maxZ: 590, doorEdge: 'S',
    wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'thatch_gable', roofColor: '#B8A266', wallColor: '#7A5D3B',
    props: [
      { modelId: 'dining_table_feast', name: 'Longhall Feast Table', examine: 'Laden with cooked meat and barbarian beer.', x: 298, z: 586 },
      { modelId: 'dining_table_feast', name: 'Longhall Feast Table', examine: 'Scarred by battleaxe blades.', x: 305, z: 586 },
      { modelId: 'campfire', category: 'campfire', name: 'Longhall Firepit', examine: 'Roaring hearth in the center of the hall.', x: 302, z: 587, actions: ['Cook', 'Examine'] },
      { modelId: 'beer_keg', name: 'Barbarian Mead Keg', examine: 'Potent Gunnarsgrunn ale.', x: 296, z: 585 },
      { modelId: 'beer_keg', name: 'Barbarian Ale Keg', examine: 'Foaming dark stout.', x: 296, z: 588 },
      { modelId: 'weapon_rack', name: 'Chieftain Axe Rack', examine: 'Heavy iron battleaxes.', x: 307, z: 585 },
      { modelId: 'armor_stand', name: 'Chieftain War Trophy', examine: 'Battle-scarred chainmail.', x: 307, z: 588 },
      { modelId: 'bench', name: 'Feast Bench', examine: 'Rough-hewn oak.', x: 298, z: 588 },
      { modelId: 'bench', name: 'Feast Bench', examine: 'Rough-hewn oak.', x: 305, z: 588 },
      { modelId: 'standing_brazier', name: 'Longhall Brazier', examine: 'Cast-iron hall fire bowl.', x: 300, z: 585 },
      { modelId: 'torch_sconce', name: 'Longhall Sconce', examine: 'Crackling pine torch.', x: 295, z: 587, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Longhall Sconce', examine: 'Crackling pine torch.', x: 308, z: 587, rotation: 3, solid: false },
    ],
  });
  // [2] Peksa's Helmet Shop (295..301, 576..581 — Cozy 7x6 2F Watchtower!)
  buildCottage(wb, {
    name: "Peksa's Helmet Shop", minX: 295, maxX: 301, minZ: 576, maxZ: 581, doorEdge: 'E',
    wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'thatch_gable', roofColor: '#BCA76A',
    props: [
      { modelId: 'shop_counter_wood', name: "Peksa's Counter", examine: 'Medium helms from bronze to adamant!', x: 297, z: 578 },
      { modelId: 'armor_stand', name: 'Steel Helm Stand', examine: 'Sturdy Gunnarsgrunn helmets.', x: 296, z: 577 },
      { modelId: 'shop_shelves_stocked', name: 'Helmet Racks', examine: 'Rows of polished helms.', x: 296, z: 580 },
    ],
    secondFloor: {
      stairsX: 300, stairsZ: 577, landingX: 299, landingZ: 577,
      props: [{ modelId: 'weapon_rack', name: 'Lookout Rack', examine: 'Guards the northern palisade.', x: 296, z: 578 }, { modelId: 'crate', name: 'Helm Crates', examine: 'Freshly forged iron helms.', x: 298, z: 580 }],
    },
  });
  // [3] Barbarian Pottery House (294..300, 609..615 — Cozy 7x7!)
  buildCottage(wb, {
    name: 'Barbarian Pottery House', minX: 294, maxX: 300, minZ: 609, maxZ: 615, doorEdge: 'E',
    wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'thatch_gable', roofColor: '#B8A266',
    props: [
      { modelId: 'pottery_wheel', name: "Potter's wheel", examine: 'Spin soft clay into pots, bowls and pie dishes.', x: 295, z: 610, actions: ['Spin', 'Examine'] },
      { modelId: 'pottery_oven', name: 'Pottery oven', examine: 'Fire unfired clay vessels here.', x: 298, z: 610, actions: ['Fire', 'Examine'] },
      { modelId: 'barrel', name: 'Wet Clay Barrel', examine: "Freshly dug potter's clay.", x: 295, z: 614 },
    ],
  });
  // [4]–[8] Compact Round/Octagonal Vertical-Log Thatched Huts!
  buildRoundHut(wb, 'Barbarian Spinning Hut', 319, 586, 3, 'S', 'barbarian', [
    { modelId: 'spinning_wheel', category: 'spinning_wheel', name: 'Spinning wheel', examine: 'Spin flax and wool.', x: 318, z: 585, actions: ['Spin', 'Examine'] },
    { modelId: 'barrel', name: 'Wool Basket', examine: 'Freshly sheared fleeces.', x: 321, z: 585 },
  ]);
  buildCottage(wb, {
    name: 'Barbarian Smithy Hut', minX: 319, maxX: 325, minZ: 593, maxZ: 598, doorEdge: 'W',
    wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'thatch_gable', roofColor: '#BCA76A',
    props: [
      { modelId: 'anvil', category: 'anvil', name: 'Barbarian Anvil', examine: 'Forge iron axes and helms.', x: 321, z: 595, actions: ['Smith', 'Examine'] },
      { modelId: 'weapon_rack', name: 'Axe Rack', examine: 'Hand-forged iron.', x: 324, z: 595 },
      { modelId: 'barrel', name: 'Quench Tub', examine: 'Steaming water.', x: 324, z: 597 },
    ],
  });
  buildRoundHut(wb, 'Barbarian East Round Hut', 320, 610, 3, 'N', 'barbarian', [
    { modelId: 'bed_medieval', name: 'Fur Cot', examine: 'Wolf-pelt bedding.', x: 319, z: 611 },
    { modelId: 'crate', name: 'Supply Crate', examine: 'Dried rations.', x: 321, z: 609 },
  ]);
  buildRoundHut(wb, 'Barbarian South Round Hut', 307, 618, 3, 'N', 'barbarian', [
    { modelId: 'bed_medieval', name: 'Warrior Bed', examine: 'Rough timber frame.', x: 306, z: 619 },
    { modelId: 'barrel', name: 'Ale Cask', examine: 'Hearty brew.', x: 309, z: 618 },
  ]);
  buildRoundHut(wb, 'Barbarian West Round Hut', 296, 599, 3, 'E', 'barbarian', [
    { modelId: 'weapon_rack', name: 'Guard Rack', examine: 'Shields and spears.', x: 295, z: 598 },
    { modelId: 'table', name: 'Timber Table', examine: 'Carved runes.', x: 296, z: 600 },
  ]);

  // DEAD-CENTER JAGGED ROCKY STRONGHOLD OF SECURITY CRATER (309, 600 -> Synced to DUNGEON_PORTALS.strongholdF1.entry!)
  wb.fillRect(0, 305, 596, 313, 604, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, true);
  wb.fillRect(0, 307, 598, 311, 602, TileUnderlay.VOLCANO_ROCK, TileOverlay.NONE, true);
  for (const [rx, rz] of [[305, 597], [307, 596], [311, 596], [313, 597], [305, 603], [307, 604], [311, 604], [313, 603]]) {
    wb.addProp({ modelId: 'rock_boulder', name: 'Jagged Crater Rock', examine: 'Dark volcanic stones ringing the ancient Stronghold pit.', x: rx, z: rz });
  }
  wb.addProp({
    modelId: 'trapdoor_open', category: 'trapdoor', name: 'Entrance (Stronghold of Security)',
    examine: 'A deep dark crevice descending into the 4 floors of the Stronghold of Security!',
    x: 309, z: 600, solid: false, actions: ['Climb-down', 'Examine'],
    transition: { kind: 'trapdoor', fromPlane: 0, fromX: 309, fromZ: 600, downDest: { ...DUNGEON_PORTALS.strongholdF1.entry } },
  });
  wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Village Torch Fire', examine: 'Warm barbarian cooking fire.', x: 304, z: 608, actions: ['Cook', 'Examine'] });

  // Barbarian Village Tin & Coal Mining Pit + Canoe Station + Fly-Fishing!
  fillOrganicEllipse(wb, 308, 568, 9, 4, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 31);
  wb.addMiningRocks([
    { x: 301, z: 567, ore: 'tin' }, { x: 304, z: 569, ore: 'tin' }, { x: 307, z: 567, ore: 'tin' },
    { x: 311, z: 568, ore: 'coal' }, { x: 314, z: 567, ore: 'coal' }, { x: 316, z: 570, ore: 'coal' },
  ]);
  wb.addProp({ modelId: 'canoe_station', category: 'canoe_station', name: 'Canoe Station (Barbarian Village)', examine: 'Shape and paddle a wooden canoe up or down the River Lum!', x: 331, z: 593, rotation: 1, actions: ['Chop-canoe', 'Examine'] });
  wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Famous Barbarian Village Trout & Salmon fly-fishing!', x: 330, z: 586, solid: false, actions: ['Lure', 'Bait', 'Examine'], resourceType: 'lure' });
  wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Leaping Trout & Salmon!', x: 334, z: 597, solid: false, actions: ['Lure', 'Bait', 'Examine'], resourceType: 'lure' });
  wb.addProp({ modelId: 'reeds', category: 'fishing_spot', name: 'Fishing spot', examine: 'Peaceful River Lum fishing bank.', x: 330, z: 608, solid: false, actions: ['Lure', 'Bait', 'Examine'], resourceType: 'lure' });

  // ============================================================================
  // 6. COOKS' GUILD (358..374, 560..582 — Full-footprint 3F Cream Bakehouse capped 100%, ZERO exposed roof trench!)
  // ============================================================================
  wb.addCropPatch(359, 560, 371, 566, 'wheat', { fenced: true, gate: { x: 365, z: 566, edge: 'S' }, stile: { x: 359, z: 563, edge: 'W' } });
  wb.buildCompositeStructure({
    name: "Cooks' Guild",
    wallKind: 'wall_tudor',
    buildingStyle: 'tudor',
    roofStyle: 'conical_shingle',
    roofColor: '#8F8B7E',
    wallColor: '#F2ECE0',
    floors: [
      { plane: 0, shapes: [{ kind: 'octagon', cx: 366, cz: 575, radius: 4, cutCorner: 2 }], floorOverlay: TileOverlay.CHECKER_MARBLE },
      { plane: 1, shapes: [{ kind: 'octagon', cx: 366, cz: 575, radius: 4, cutCorner: 2 }], floorOverlay: TileOverlay.TIMBER_PLANK },
      { plane: 2, shapes: [{ kind: 'octagon', cx: 366, cz: 575, radius: 4, cutCorner: 2 }], floorOverlay: TileOverlay.TIMBER_PLANK },
    ],
    towers: [],
    doors: [{ plane: 0, x: 366, z: 579, edge: 'S', kind: 'door_wood', name: "Cooks' Guild Door", examine: "Wear a Chef's Hat to enter the Cooks' Guild." }],
    props: [
      { modelId: 'cooking_range', category: 'range', name: 'Guild Cooking Range', examine: 'Master-grade culinary range.', x: 363, z: 574, actions: ['Cook', 'Examine'] },
      { modelId: 'flour_bin', category: 'flour_bin', name: 'Flour bin', examine: 'Collect freshly milled flour.', x: 366, z: 572, actions: ['Empty', 'Examine'] },
      { modelId: 'wood_trough', name: 'Guild Kitchen Sink', examine: 'Fresh running water for kneading dough.', x: 364, z: 572 },
      { modelId: 'shop_counter_wood', name: 'Guild Bank & Counter', examine: 'East niche guild counter for master chefs.', x: 369, z: 575 },
      { modelId: 'table', name: 'Pie Prep Table', examine: 'Apple and redberry pie tins.', x: 369, z: 574 },
      { modelId: 'cupboard_wood', name: 'Pantry Cupboard', examine: 'Spices, pots and cake tins.', x: 364, z: 577 },
      { modelId: 'rug_woven_oval', name: 'Guild Kitchen Rug', examine: 'Sturdy woven chef rug.', plane: 0, x: 366, z: 575, solid: false },
      { modelId: 'candelabra_stand', name: 'Brass Candelabra', examine: 'Warm culinary kitchen light.', plane: 0, x: 369, z: 576 },
      { modelId: 'barrel', name: 'Apple Barrel', examine: 'Crisp baking apples.', plane: 0, x: 363, z: 576 },
      { modelId: 'torch_sconce', name: 'Guild Wall Torch', examine: 'Lights the cooking range.', plane: 0, x: 362, z: 575, rotation: 1, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Climbs to the millstone floor.', plane: 0, x: 368, z: 577, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 368, fromZ: 577, upDest: { plane: 1, x: 367, z: 577 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Climbs up or down.', plane: 1, x: 368, z: 577, actions: ['Climb-up', 'Climb-down', 'Examine'], transition: { kind: 'stairs_both', fromPlane: 1, fromX: 368, fromZ: 577, upDest: { plane: 2, x: 367, z: 577 }, downDest: { plane: 0, x: 367, z: 577 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Descends to the millstone floor.', plane: 2, x: 368, z: 577, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 368, fromZ: 577, downDest: { plane: 1, x: 367, z: 577 } } },
      // P1 Millstone & Pie-Dish Floor (8+ rich culinary props!)
      { modelId: 'flour_sacks', category: 'mill_stone', name: 'Guild Millstones', examine: 'Grinds wheat from the hopper above.', plane: 1, x: 366, z: 575 },
      { modelId: 'flour_sacks', name: 'Flour Sacks', examine: 'Fine guild-milled flour.', plane: 1, x: 364, z: 574 },
      { modelId: 'flour_sacks', name: 'Pastry Flour Sacks', examine: 'Extra-fine milled grain.', plane: 1, x: 367, z: 572 },
      { modelId: 'table', name: 'Pie Dish Table', examine: 'Stacked with ceramic pie dishes.', plane: 1, x: 364, z: 576 },
      { modelId: 'table', name: 'Cake Tin Table', examine: 'Rolling pins and cake tins.', plane: 1, x: 368, z: 573 },
      { modelId: 'barrel', name: 'Grain Barrel', examine: 'Dry golden grain.', plane: 1, x: 369, z: 574 },
      { modelId: 'candelabra_stand', name: 'Millstone Candelabra', examine: 'Lights the grinding floor.', plane: 1, x: 369, z: 575 },
      { modelId: 'rug_woven_oval', name: 'Millstone Floor Rug', examine: 'Dusted lightly with white flour.', plane: 1, x: 366, z: 576, solid: false },
      { modelId: 'torch_sconce', name: 'Millstone Torch', examine: 'Warm timber mill light.', plane: 1, x: 362, z: 575, rotation: 1, solid: false },
      // P2 Grain Hopper & Windmill Loft (6+ rich props!)
      { modelId: 'grain_hopper', category: 'hopper', name: 'Hopper', examine: 'Fill with wheat to grind flour.', plane: 2, x: 366, z: 575, actions: ['Fill', 'Examine'] },
      { modelId: 'flour_sacks', name: 'Loft Grain Sacks', examine: 'Ready for the hopper chute.', plane: 2, x: 365, z: 573 },
      { modelId: 'flour_sacks', name: 'Loft Flour Sacks', examine: 'Fresh harvest sacks.', plane: 2, x: 367, z: 573 },
      { modelId: 'barrel', name: 'Wheat Barrel', examine: 'Stored golden grain.', plane: 2, x: 364, z: 575 },
      { modelId: 'crate', name: 'Mill Gear Crate', examine: 'Spare timber cogs and sailcloth.', plane: 2, x: 369, z: 575 },
      { modelId: 'rug_woven_oval', name: 'Loft Runner', examine: 'Sturdy hemp weave.', plane: 2, x: 366, z: 576, solid: false },
      { modelId: 'torch_sconce', name: 'Windmill Loft Torch', examine: 'Illuminates the grain hopper.', plane: 2, x: 362, z: 575, rotation: 1, solid: false },
    ],
  });
  // Windmill sails mounted on the iconic WEST face of Cooks' Guild (matching osrs.world c04-cooks-guild-p2!)
  wb.addProp({ modelId: 'windmill_sails', name: "Cooks' Guild Sails", examine: 'Turns the guild millstones.', x: 361, z: 575, rotation: 3, solid: false });

  // ============================================================================
  // 7. EDGEVILLE (14 COZY AUTHENTIC 5x5-8x6 RUGGED FRONTIER BUILDINGS — dark weathered roofs matching osrs.world c21!)
  // ============================================================================
  // [1] Edgeville Bank (315..323, 517..522 — Crisp 9x6!)
  wb.buildCompositeStructure({
    name: 'Edgeville Bank', wallKind: 'wall_stone', buildingStyle: 'medieval_stone', roofStyle: 'gothic_steep', roofColor: '#634624', wallColor: '#8A8B88',
    floors: [{ plane: 0, shapes: [{ minX: 315, maxX: 323, minZ: 517, maxZ: 522 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    towers: [],
    openings: [{ plane: 0, x: 319, z: 522, edge: 'S' }, { plane: 0, x: 315, z: 519, edge: 'W' }],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Edgeville Bank booth.', x: 317, z: 519, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Edgeville Bank booth.', x: 318, z: 519, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Edgeville Bank booth.', x: 319, z: 519, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Edgeville Bank booth.', x: 320, z: 519, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Collection Box', examine: 'Grand Exchange Collection Box.', x: 322, z: 521, actions: ['Collect', 'Bank', 'Examine'] },
      { modelId: 'rug_woven_oval', name: 'Bank Rug', examine: 'Woven hearth rug.', x: 319, z: 521, solid: false },
      { modelId: 'candelabra_stand', name: 'Bank Candelabra', examine: 'Warm iron candlestick.', x: 316, z: 521 },
      { modelId: 'stronghold_chest', name: 'Frontier Vault Chest', examine: 'Banded with dark iron.', x: 322, z: 518 },
      { modelId: 'torch_sconce', name: 'Bank Torch', examine: 'Lights the teller booths.', x: 315, z: 517, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Bank Torch', examine: 'Lights the teller booths.', x: 323, z: 517, rotation: 0, solid: false },
    ],
  });
  // [2] Edgeville Furnace (327..332, 510..515 — Cozy 6x6!)
  wb.buildCompositeStructure({
    name: 'Edgeville Furnace', wallKind: 'wall_stone', buildingStyle: 'medieval_stone', roofStyle: 'gothic_steep', roofColor: '#634624', wallColor: '#8A8A86',
    floors: [{ plane: 0, shapes: [{ minX: 327, maxX: 332, minZ: 510, maxZ: 515 }], floorOverlay: TileOverlay.CASTLE_FLAGSTONE }],
    towers: [],
    openings: [{ plane: 0, x: 327, z: 513, edge: 'W' }, { plane: 0, x: 329, z: 515, edge: 'S' }],
    props: [
      { modelId: 'furnace', category: 'furnace', name: 'Furnace', examine: 'Roaring Edgeville smelting furnace.', x: 329, z: 511, actions: ['Smelt', 'Examine'] },
      { modelId: 'forge_bellows', name: 'Forge bellows', examine: 'Stokes the smelting coals.', x: 331, z: 511 },
      { modelId: 'anvil', category: 'anvil', name: 'Small Anvil', examine: 'Handy smithing anvil.', x: 331, z: 514, actions: ['Smith', 'Examine'] },
      { modelId: 'standing_brazier', name: 'Smelting Brazier', examine: 'Heats iron tongs.', x: 328, z: 511 },
      { modelId: 'crate', name: 'Ore Crate', examine: 'Stacked gold and steel bars.', x: 331, z: 513 },
      { modelId: 'barrel', name: 'Quench Barrel', examine: 'Steaming cooling water.', x: 328, z: 514 },
      { modelId: 'torch_sconce', name: 'Smeltery Torch', examine: 'Glows against soot-darkened stone.', x: 332, z: 512, rotation: 3, solid: false },
    ],
  });
  // [3] Edgeville General Store (302..307, 515..520 — Cozy 6x6!)
  buildCottage(wb, {
    name: 'Edgeville General Store', minX: 302, maxX: 307, minZ: 515, maxZ: 520, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624',
    props: [
      { modelId: 'shop_counter_wood', name: 'Store Counter', examine: 'Frontier supplies for Wilderness explorers.', x: 304, z: 517 },
      { modelId: 'shop_shelves_stocked', name: 'Supply Shelves', examine: 'Torches, ropes, chisels and hammers.', x: 303, z: 516 },
      { modelId: 'barrel', name: 'Provision Barrel', examine: 'Dry rations.', x: 306, z: 519 },
    ],
  });
  wb.addProp({ modelId: 'shop_sign_general', name: 'Edgeville Store Sign', examine: 'Edgeville General Store.', x: 308, z: 516, solid: false });
  // [4] Oziach's Hut (296..302, 500..505 — Cozy 7x6!)
  buildCottage(wb, {
    name: "Oziach's Hut", minX: 296, maxX: 302, minZ: 500, maxZ: 505, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624',
    props: [
      { modelId: 'armor_stand', name: 'Rune Platebody Display', examine: 'Only worthy Dragon Slayers may wear it!', x: 297, z: 501 },
      { modelId: 'shop_counter_wood', name: "Oziach's Counter", examine: 'Finest rune plate and green dragonhide.', x: 300, z: 502 },
      { modelId: 'anvil', category: 'anvil', name: "Oziach's Anvil", examine: 'Forged legendary platebodies.', x: 297, z: 504, actions: ['Smith', 'Examine'] },
    ],
  });
  // [5] Edgeville Ruined Dungeon House (314..320, 540..545) wrapped by Dry-Stone Low Wall (`wall_low_stone`) + Synced Trapdoor!
  wb.addFencePen(312, 538, 322, 547, { kind: 'wall_low_stone', gate: { x: 312, z: 543, edge: 'W', kind: 'gate_wood' } });
  buildCottage(wb, {
    name: 'Edgeville Dungeon Ruins', minX: 314, maxX: 320, minZ: 540, maxZ: 545, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#4E545C', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      {
        modelId: 'trapdoor_open', category: 'trapdoor', name: 'Trapdoor (Edgeville Dungeon)',
        examine: 'Descends into the vast Edgeville Dungeon (Hill Giants, Skeletons & Obor!).',
        x: 317, z: 543, solid: false, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'trapdoor', fromPlane: 0, fromX: 317, fromZ: 543, downDest: { ...DUNGEON_PORTALS.edgevilleDungeon.entry } },
      },
      { modelId: 'crate', name: 'Mossy Crate', examine: 'Left behind by dungeon delvers.', x: 315, z: 541 },
      { modelId: 'barrel', name: 'Old Barrel', examine: 'Rotting oak staves.', x: 319, z: 541 },
    ],
  });
  // [6]–[14] Remaining 9 Crisp Cozy 5x5–9x6 Edgeville Village Cottages (rugged dark frontier roofs matching osrs.world c21!)
  const edgevilleHouses: CottageSpec[] = [
    {
      name: 'Edgeville Longhouse', minX: 310, maxX: 319, minZ: 502, maxZ: 507, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624',
      props: [{ modelId: 'dining_table_feast', name: 'Common Table', examine: 'Edgeville citizens gather here.', x: 313, z: 504 }, { modelId: 'fireplace', name: 'Stone Hearth', examine: 'Warm coals.', x: 318, z: 504 }, { modelId: 'barrel', name: 'Ale Barrel', examine: 'Local brew.', x: 311, z: 503 }],
      secondFloor: { stairsX: 317, stairsZ: 503, landingX: 316, landingZ: 503, props: [{ modelId: 'bed_medieval', name: 'Townsman Bed', examine: 'Wool blanket.', x: 312, z: 503 }, { modelId: 'bed_medieval', name: 'Townsman Bed', examine: 'Clean straw mattress.', x: 312, z: 506 }] },
    },
    { name: 'Edgeville Jail', minX: 326, maxX: 332, minZ: 522, maxZ: 527, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'battlement', roofColor: '#525862', floorOverlay: TileOverlay.CASTLE_FLAGSTONE, props: [{ modelId: 'prison_cell_bars', name: 'Cell Bars', examine: 'Holds rowdy outlaws.', x: 330, z: 523 }, { modelId: 'table', name: 'Guard Desk', examine: 'Wanted posters.', x: 328, z: 526 }] },
    { name: 'North Border Watchhouse', minX: 324, maxX: 329, minZ: 499, maxZ: 504, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'battlement', roofColor: '#4E5258', floorOverlay: TileOverlay.CASTLE_FLAGSTONE, props: [{ modelId: 'weapon_rack', name: 'Border Arms', examine: 'Watches the Wilderness ditch.', x: 325, z: 500 }, { modelId: 'crate', name: 'Arrow Crate', examine: 'Wilderness patrol stock.', x: 328, z: 500 }] },
    { name: 'River Lum Cottage', minX: 336, maxX: 341, minZ: 500, maxZ: 505, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624', props: [{ modelId: 'bed_medieval', name: 'Bed', examine: 'Overlooks River Lum.', x: 338, z: 502 }, { modelId: 'table', name: 'Fishing Table', examine: 'Nets and tackle.', x: 340, z: 502 }] },
    { name: 'Monastery Road Cottage', minX: 297, maxX: 303, minZ: 526, maxZ: 531, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624', props: [{ modelId: 'cooking_range', category: 'range', name: 'Cottage Stove', examine: 'Bakes fresh loaves.', x: 298, z: 527, actions: ['Cook', 'Examine'] }, { modelId: 'table', name: 'Dining Table', examine: 'Simple meal.', x: 301, z: 528 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Cozy quilt.', x: 298, z: 530 }] },
    { name: 'Edgeville South-West House', minX: 299, maxX: 305, minZ: 538, maxZ: 543, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624', props: [{ modelId: 'bed_medieval', name: 'Bed', examine: 'Straw mattress.', x: 300, z: 539 }, { modelId: 'table', name: 'Oak Table', examine: 'Lantern and mug.', x: 303, z: 542 }] },
    { name: 'Edgeville Green Cottage', minX: 315, maxX: 321, minZ: 529, maxZ: 534, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624', props: [{ modelId: 'fireplace', name: 'Hearth', examine: 'Warm glowing embers.', x: 320, z: 531 }, { modelId: 'table', name: 'Table', examine: 'Village home.', x: 317, z: 532 }, { modelId: 'bed_medieval', name: 'Bed', examine: 'Soft wool blanket.', x: 316, z: 533 }] },
    { name: 'Edgeville Barn', minX: 299, maxX: 305, minZ: 549, maxZ: 554, doorEdge: 'E', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#5A4024', props: [{ modelId: 'hay_bale', name: 'Hay Bale', examine: 'Golden straw.', x: 300, z: 550 }, { modelId: 'wooden_cart', name: 'Farm Cart', examine: 'Two-wheeled timber cart.', x: 302, z: 552 }] },
    { name: 'Riverbank Guard Shack', minX: 326, maxX: 331, minZ: 547, maxZ: 551, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#634624', props: [{ modelId: 'table', name: 'Watch Table', examine: 'River patrol notes.', x: 328, z: 548 }, { modelId: 'weapon_rack', name: 'Spear Rack', examine: 'Guard spears.', x: 330, z: 550 }] },
  ];
  for (const h of edgevilleHouses) buildCottage(wb, h);

  wb.addProp({ modelId: 'well', category: 'well', name: 'Edgeville Well', examine: 'A-frame roofed stone wishing well on Edgeville green.', x: 310, z: 525, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'signpost', name: 'Edgeville Signpost', examine: 'North: Wilderness | East: Grand Exchange | West: Monastery | South: Barbarian Village.', x: 308, z: 528 });
  wb.addProp({ modelId: 'canoe_station', category: 'canoe_station', name: 'Canoe Station (Edgeville)', examine: 'Carve and launch a canoe down the River Lum to Barbarian Village or Lumbridge!', x: 339, z: 518, rotation: 1, actions: ['Chop-canoe', 'Examine'] });

  // ============================================================================
  // 8. 2F EDGEVILLE MONASTERY (262..282, 514..540 — Steep +4.4m Flat-Topped Plateau + Twin-Flight South Stairs!)
  // ============================================================================
  // Steep earthen embankments along west & east Monastery plateau flanks (matching osrs.world c06-edgeville-monast-p0!)
  wb.fillRect(0, 254, 510, 258, 544, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, true);
  wb.fillRect(0, 286, 510, 290, 544, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, true);
  // Clean open 3-tile Monastery stairway top (271..273 — ZERO triple wall_archway divider pillars!)
  wb.buildCityWallPolyline(0, [[270, 542], [260, 542], [260, 512], [284, 512], [284, 542], [274, 542]], 'wall_low_stone');

  wb.buildCompositeStructure({
    name: 'Edgeville Monastery',
    wallKind: 'wall_falador_white',
    buildingStyle: 'falador_white',
    roofStyle: 'thatch_gable',
    roofColor: '#B6B08A',
    wallColor: '#F4F2EC',
    floors: [
      { plane: 0, shapes: [{ minX: 262, maxX: 282, minZ: 514, maxZ: 540 }], cutouts: [{ minX: 267, maxX: 277, minZ: 520, maxZ: 534 }], floorOverlay: TileOverlay.WHITE_LIMESTONE, floorPatches: [{ minX: 269, maxX: 275, minZ: 514, maxZ: 519, overlay: TileOverlay.BLUE_CARPET }] },
      { plane: 1, shapes: [{ minX: 262, maxX: 282, minZ: 514, maxZ: 540 }], cutouts: [{ minX: 267, maxX: 277, minZ: 520, maxZ: 534 }], floorOverlay: TileOverlay.TIMBER_PLANK, floorPatches: [{ minX: 269, maxX: 275, minZ: 514, maxZ: 519, overlay: TileOverlay.BLUE_CARPET }] },
    ],
    roofParts: [
      { minX: 262, maxX: 282, minZ: 514, maxZ: 519, plane: 1, roofStyle: 'thatch_gable', ridgeAxis: 'x', roofColor: '#B6B08A' },
      { minX: 262, maxX: 282, minZ: 535, maxZ: 540, plane: 1, roofStyle: 'thatch_gable', ridgeAxis: 'x', roofColor: '#B6B08A' },
      { minX: 262, maxX: 266, minZ: 520, maxZ: 534, plane: 1, roofStyle: 'thatch_gable', ridgeAxis: 'z', roofColor: '#B6B08A' },
      { minX: 278, maxX: 282, minZ: 520, maxZ: 534, plane: 1, roofStyle: 'thatch_gable', ridgeAxis: 'z', roofColor: '#B6B08A' },
    ],
    towers: [],
    openings: [{ plane: 0, x: 272, z: 540, edge: 'S' }, { plane: 0, x: 272, z: 535, edge: 'N' }, { plane: 0, x: 272, z: 519, edge: 'S' }],
    doors: [{ plane: 0, x: 266, z: 527, edge: 'E', kind: 'door_wood' }, { plane: 0, x: 278, z: 527, edge: 'W', kind: 'door_wood' }],
    partitions: [
      { plane: 0, axis: 'H', fixed: 519, from: 262, to: 266, edge: 'S', gaps: [{ at: 264, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 519, from: 278, to: 282, edge: 'S', gaps: [{ at: 280, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 534, from: 262, to: 266, edge: 'S', gaps: [{ at: 264, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 534, from: 278, to: 282, edge: 'S', gaps: [{ at: 280, kind: 'wall_archway' }] },
    ],
    windows: [{ plane: 0, x: 264, z: 540, edge: 'S', stained: true }, { plane: 0, x: 280, z: 540, edge: 'S', stained: true }, { plane: 0, x: 272, z: 514, edge: 'N', stained: true }, { plane: 1, x: 272, z: 514, edge: 'N', stained: true }],
    props: [
      { modelId: 'church_altar', category: 'altar', name: 'Monastery Altar', examine: 'Altar of Saradomin.', x: 272, z: 516, actions: ['Pray-at', 'Examine'] },
      { modelId: 'candelabra_stand', name: 'Sanctuary Candelabra', examine: 'Ornate brass candelabrum flanking the altar.', x: 270, z: 515 },
      { modelId: 'candelabra_stand', name: 'Sanctuary Candelabra', examine: 'Ornate brass candelabrum flanking the altar.', x: 274, z: 515 },
      { modelId: 'pew', name: 'Monastery Pew', examine: 'Simple wooden bench.', x: 268, z: 517 },
      { modelId: 'pew', name: 'Monastery Pew', examine: 'Simple wooden bench.', x: 276, z: 517 },
      { modelId: 'pew', name: 'Monastery Pew', examine: 'Simple wooden bench.', x: 268, z: 515 },
      { modelId: 'pew', name: 'Monastery Pew', examine: 'Simple wooden bench.', x: 276, z: 515 },
      { modelId: 'rug_woven_oval', name: 'Chapel Rug', examine: 'Sacred blue weave.', x: 272, z: 518, solid: false },
      { modelId: 'bookcase', name: 'Sacred Scriptures', examine: 'Devotions of Saradomin.', x: 263, z: 516 },
      { modelId: 'bookcase', name: 'Abbey Library', examine: 'Illuminated Saradominist manuscripts.', x: 263, z: 518 },
      { modelId: 'study_desk_scrolls', name: "Abbot Langley's Desk", examine: 'Monastery records and healing notes.', x: 280, z: 516 },
      { modelId: 'bookcase', name: 'Abbot Bookcase', examine: 'Herbal cures and prayers.', x: 281, z: 518 },
      { modelId: 'dining_table_feast', name: 'Refectory Table', examine: 'Monks share bread and cabbage here.', x: 264, z: 527 },
      { modelId: 'bench', name: 'Refectory Bench', examine: 'Plain oak bench.', x: 263, z: 525 },
      { modelId: 'bench', name: 'Refectory Bench', examine: 'Plain oak bench.', x: 263, z: 530 },
      { modelId: 'barrel', name: 'Monastery Cider Barrel', examine: 'Pressed orchard apples.', x: 263, z: 532 },
      { modelId: 'bed_wood', name: 'Monk Bed', examine: 'Humble oak monastic bed.', x: 279, z: 523 },
      { modelId: 'bed_wood', name: 'Monk Bed', examine: 'Humble oak monastic bed.', x: 279, z: 527 },
      { modelId: 'bed_wood', name: 'Monk Bed', examine: 'Humble oak monastic bed.', x: 279, z: 531 },
      { modelId: 'wardrobe', name: 'Robe Wardrobe', examine: 'Brown monastic habits.', x: 281, z: 525 },
      { modelId: 'bookcase', name: 'South Cloister Shelf', examine: 'Ancient prayer scrolls.', x: 264, z: 538 },
      { modelId: 'table', name: 'Donation Table', examine: 'Offering box.', x: 280, z: 538 },
      { modelId: 'fireplace', name: 'Cloister Hearth', examine: 'Warm monastery fire.', x: 278, z: 539 },
      { modelId: 'rug_woven_oval', name: 'South Hall Rug', examine: 'Simple woven runner.', x: 272, z: 537, solid: false },
      { modelId: 'cooking_range', category: 'range', name: 'Monastery Range', examine: 'Bakes monastery bread.', x: 263, z: 535, actions: ['Cook', 'Examine'] },
      { modelId: 'flour_sacks', name: 'Monastery Flour', examine: 'For daily bread.', x: 266, z: 536 },
      { modelId: 'potted_plant', name: 'Monastery Fern', examine: 'Calm greenery.', x: 269, z: 539 },
      { modelId: 'potted_plant', name: 'Monastery Fern', examine: 'Calm greenery.', x: 275, z: 539 },
      { modelId: 'torch_sconce', name: 'Chapel Torch', examine: 'Warm monastery candlelight.', x: 266, z: 514, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Chapel Torch', examine: 'Warm monastery candlelight.', x: 278, z: 514, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Refectory Torch', examine: 'Warm monastery candlelight.', x: 262, z: 528, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Dormitory Torch', examine: 'Warm monastery candlelight.', x: 282, z: 528, rotation: 3, solid: false },
      { modelId: 'ladder', category: 'ladder', name: 'Prayer Guild Ladder', examine: "Climbs to the 2F Prayer Guild (31 Prayer required for Abbot's blessing!).", plane: 0, x: 262, z: 521, actions: ['Climb-up', 'Examine'], transition: { kind: 'ladder_up', fromPlane: 0, fromX: 262, fromZ: 521, upDest: { plane: 1, x: 263, z: 521 } } },
      { modelId: 'ladder', category: 'ladder', name: 'Prayer Guild Ladder', examine: 'Descends to the Monastery ground floor.', plane: 1, x: 262, z: 521, actions: ['Climb-down', 'Examine'], transition: { kind: 'ladder_down', fromPlane: 1, fromX: 262, fromZ: 521, downDest: { plane: 0, x: 263, z: 521 } } },
      { modelId: 'ladder', category: 'ladder', name: 'East Monastery Ladder', examine: 'Climbs to the 2F Prayer Guild.', plane: 0, x: 282, z: 521, actions: ['Climb-up', 'Examine'], transition: { kind: 'ladder_up', fromPlane: 0, fromX: 282, fromZ: 521, upDest: { plane: 1, x: 281, z: 521 } } },
      { modelId: 'ladder', category: 'ladder', name: 'East Monastery Ladder', examine: 'Descends to the ground floor.', plane: 1, x: 282, z: 521, actions: ['Climb-down', 'Examine'], transition: { kind: 'ladder_down', fromPlane: 1, fromX: 282, fromZ: 521, downDest: { plane: 0, x: 281, z: 521 } } },
      { modelId: 'church_altar', category: 'altar', name: 'Prayer Guild Altar (+2 Prayer)', examine: 'Blessed altar of the Monastery Prayer Guild — boosts Prayer by +2!', plane: 1, x: 272, z: 516, actions: ['Pray-at', 'Examine'], questTag: 'prayer_guild_altar' },
      { modelId: 'candelabra_stand', name: 'Prayer Guild Candelabra', examine: 'Five-branch blessed brass candelabrum.', plane: 1, x: 270, z: 515 },
      { modelId: 'candelabra_stand', name: 'Prayer Guild Candelabra', examine: 'Five-branch blessed brass candelabrum.', plane: 1, x: 274, z: 515 },
      { modelId: 'pew', name: 'Guild Pew', examine: 'Carved white oak.', plane: 1, x: 268, z: 517 },
      { modelId: 'pew', name: 'Guild Pew', examine: 'Carved white oak.', plane: 1, x: 276, z: 517 },
      { modelId: 'study_desk_scrolls', name: "Brother Jered's Desk", examine: 'Blesses unblessed Symbols of Saradomin.', plane: 1, x: 264, z: 528 },
      { modelId: 'bed_wood', name: 'West Monk Dorm Bed', examine: 'Humble upstairs monastery bunk.', plane: 1, x: 263, z: 524 },
      { modelId: 'bed_wood', name: 'West Monk Dorm Bed', examine: 'Humble upstairs monastery bunk.', plane: 1, x: 263, z: 530 },
      { modelId: 'bed_wood', name: 'West Monk Dorm Bed', examine: 'Humble upstairs monastery bunk.', plane: 1, x: 263, z: 534 },
      { modelId: 'bed_wood', name: 'East Monk Dorm Bed', examine: 'Humble upstairs monastery bunk.', plane: 1, x: 281, z: 524 },
      { modelId: 'bed_wood', name: 'East Monk Dorm Bed', examine: 'Humble upstairs monastery bunk.', plane: 1, x: 281, z: 530 },
      { modelId: 'bed_wood', name: 'East Monk Dorm Bed', examine: 'Humble upstairs monastery bunk.', plane: 1, x: 281, z: 534 },
      { modelId: 'bookcase', name: 'Prayer Guild Tomes', examine: 'High liturgy texts.', plane: 1, x: 280, z: 528 },
      { modelId: 'bookcase', name: 'Scripture Library', examine: 'Hymns and psalms.', plane: 1, x: 265, z: 533 },
      { modelId: 'bookcase', name: 'Prayer Scrolls', examine: 'Ancient Saradomin hymns.', plane: 1, x: 279, z: 523 },
      { modelId: 'table', name: 'Robe Table', examine: "Folded Monk's robes rest here.", plane: 1, x: 272, z: 538 },
      { modelId: 'bed_wood', name: 'Senior Monk Bed', examine: 'Tidy upstairs oak bed.', plane: 1, x: 265, z: 537 },
      { modelId: 'bed_wood', name: 'Senior Monk Bed', examine: 'Tidy upstairs oak bed.', plane: 1, x: 278, z: 537 },
      { modelId: 'potted_plant', name: 'Prayer Guild Fern', examine: 'Serene sanctuary greenery.', plane: 1, x: 269, z: 515 },
      { modelId: 'potted_plant', name: 'Prayer Guild Fern', examine: 'Serene sanctuary greenery.', plane: 1, x: 275, z: 515 },
      { modelId: 'torch_sconce', name: 'Guild Sconce', examine: 'Warm candle glow.', plane: 1, x: 262, z: 528, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Guild Sconce', examine: 'Warm candle glow.', plane: 1, x: 282, z: 528, rotation: 3, solid: false },
      { modelId: 'rug_woven_oval', name: 'Prayer Rug', examine: 'Blue Saradominist runner.', plane: 1, x: 272, z: 518, solid: false },
    ],
  });
  wb.fillRect(0, 267, 520, 277, 534, TileUnderlay.GRASS_MEADOW, TileOverlay.NONE, true);
  // 4 symmetrical Monastery courtyard fountains (2 north + 2 south matching osrs.world c06!)
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'NW Monastery Fountain', examine: 'Tranquil tiered monastery fountain.', x: 269, z: 523, width: 1, depth: 1, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'NE Monastery Fountain', examine: 'Tranquil tiered monastery fountain.', x: 275, z: 523, width: 1, depth: 1, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'SW Monastery Fountain', examine: 'Tranquil tiered monastery fountain.', x: 269, z: 530, width: 1, depth: 1, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'SE Monastery Fountain', examine: 'Tranquil tiered monastery fountain.', x: 275, z: 530, width: 1, depth: 1, actions: ['Fill-bucket', 'Examine'] });
  for (const [fx, fz] of [[272, 521], [272, 533], [268, 527], [276, 527]]) wb.addProp({ modelId: 'flowerbed_ring', name: 'Monastery Roses', examine: 'Red and white Saradomin roses.', x: fx, z: fz, solid: false });
  // Monastery rear north hedged rose-and-cabbage garden & grand two-flight south stone stairway (osrs.world c06!)
  wb.addFencePen(266, 505, 278, 511, { kind: 'wall_hedge', gate: { x: 272, z: 511, edge: 'S', kind: 'gate_iron' }, underlay: TileUnderlay.GRASS_MEADOW });
  for (const [rx, rz] of [[268, 507], [272, 507], [276, 507]]) wb.addProp({ modelId: 'flowerbed_ring', name: 'Abbey Rose Bed', examine: 'Fragrant white and crimson monastery roses.', x: rx, z: rz, solid: false });
  for (const [cx, cz] of [[268, 509], [271, 509], [274, 509], [276, 509]]) wb.addProp({ modelId: 'cabbage_patch', name: 'Monastery Cabbage', examine: 'Plump green abbey cabbages.', x: cx, z: cz, solid: false });
  wb.fillRect(0, 271, 541, 273, 553, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
  for (let sz = 544; sz <= 551; sz++) {
    wb.addProp({ modelId: 'stone_wall_low', name: 'Monastery Stair Parapet', examine: 'Carved stone balustrade flanking the south Monastery stairway.', x: 270, z: sz, rotation: 1 });
    wb.addProp({ modelId: 'stone_wall_low', name: 'Monastery Stair Parapet', examine: 'Carved stone balustrade flanking the south Monastery stairway.', x: 274, z: sz, rotation: 1 });
  }

  // Body Altar Mysterious Ruins (264, 574 — Synced directly to ALTAR_PORTALS.body.entry!)
  wb.fillRect(0, 260, 570, 268, 578, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
  wb.addProp({
    modelId: 'altar_body', category: 'portal', name: 'Mysterious ruins (Body)',
    examine: 'Ancient carved stone pulsing with Body Runecrafting power.',
    x: 264, z: 574, solid: true, actions: ['Enter', 'Examine'],
    transition: { kind: 'portal', fromPlane: 0, fromX: 264, fromZ: 574, portalDest: { ...ALTAR_PORTALS.body.entry }, reqItemId: 'body_talisman' },
  });
  for (const [ox, oz] of [[261, 571], [267, 571], [261, 577], [267, 577]]) wb.addProp({ modelId: 'runecraft_obelisk', name: 'Body Runestone', examine: 'Weathered arcane pillar.', x: ox, z: oz });

  // ============================================================================
  // 9. ICE MOUNTAIN (+11.5m SNOW SUMMIT, ZERO PATCHY FLAT-GRASS SNOW!), ORACLE TENTS, CAMDOZAAL & DWARVEN MINE!
  // ============================================================================
  // Scrub ALL stray refTerrainMask white map-label SNOW pixels across entire NW region before painting crisp peak snow caps!
  for (let sz = 384; sz <= 638; sz++) {
    for (let sx = 14; sx <= 374; sx++) {
      const idx = sz * WORLD_SIZE + sx;
      if (wb.underlays[idx] === TileUnderlay.SNOW) {
        wb.underlays[idx] = TileUnderlay.GRASS_MEADOW;
      }
    }
  }
  fillOrganicEllipse(wb, 226, 528, 22, 20, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 2);
  // Crisp snow strictly atop the elevated rocky Ice Mountain summit (h >= 6.2m — ZERO snow squares on flat grass!)
  fillOrganicEllipse(wb, 227, 526, 10, 11, TileUnderlay.SNOW, TileOverlay.NONE, 4);
  fillOrganicEllipse(wb, 235, 520, 5, 6, TileUnderlay.SNOW, TileOverlay.NONE, 6);
  // Snowy mountain shoulder flanking west wall of Black Knights' Fortress (+8.8m!)
  fillOrganicEllipse(wb, 210, 484, 9, 12, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 8);
  fillOrganicEllipse(wb, 210, 484, 4, 5, TileUnderlay.SNOW, TileOverlay.NONE, 10);
  // Winding mountain approach: dirt lower slopes transitioning to snow path on the white summit!
  paintCrispRoad(wb, [[235, 568], [238, 556], [233, 545]], TileOverlay.DIRT_PATH, 2);
  paintCrispRoad(wb, [[233, 545], [228, 532], [220, 526], [208, 526]], TileOverlay.SNOW_PATH, 2);

  wb.addProp({ modelId: 'bazaar_tent_striped', name: "Oracle's Tent", examine: 'Red-and-black prophetic tent atop snowy Ice Mountain.', x: 225, z: 525, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Camp Tent', examine: 'Weathered summit canvas.', x: 233, z: 530, width: 2, depth: 2 });
  wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Summit Campfire', examine: 'Keeps the mountain chill at bay.', x: 230, z: 529, actions: ['Cook', 'Examine'] });
  for (const [ix, iz] of [[218, 516], [236, 517], [218, 544], [240, 542]]) wb.addProp({ modelId: 'ice_crystal_rock', name: 'Ice Mountain Crag', examine: 'Frost-rimmed mountain boulder.', x: ix, z: iz });

  // God Wars Dungeon Icy Crevice on NE Ice Mountain Peak (232, 514 -> Synced 1:1 to DUNGEON_PORTALS.godWarsDungeon.entry!)
  fillOrganicEllipse(wb, 232, 514, 5, 4, TileUnderlay.SNOW, TileOverlay.NONE, 53);
  paintCrispRoad(wb, [[228, 526], [232, 521], [232, 516]], TileOverlay.SNOW_PATH, 2);
  wb.addProp({
    modelId: 'trapdoor_open', category: 'trapdoor', name: 'Crevice (God Wars Dungeon)',
    examine: 'A glacial fissure descending into the frozen God Wars Dungeon (General Graardor!).',
    x: 232, z: 514, solid: false, actions: ['Climb-down', 'Examine'], questTag: 'god_wars_crevice',
    transition: { kind: 'trapdoor', fromPlane: 0, fromX: 232, fromZ: 514, downDest: { ...DUNGEON_PORTALS.godWarsDungeon.entry } },
  });
  for (const [gx, gz] of [[229, 513], [235, 513], [232, 511]]) {
    wb.addProp({ modelId: 'ice_crystal_rock', name: 'Frozen Bandos Crag', examine: 'Frost-encrusted stones ringing the God Wars crevice.', x: gx, z: gz });
  }
  wb.addProp({ modelId: 'runecraft_obelisk', name: 'God Wars Marker', examine: 'Ancient weathered pillar scarred by forgotten wars.', x: 230, z: 515 });

  // Ruins of Camdozaal Entrance (208, 526 -> Synced directly to DUNGEON_PORTALS.camdozaal.entry!)
  wb.addProp({
    modelId: 'mysterious_ruins', category: 'portal', name: 'Ruins of Camdozaal',
    examine: 'Ancient Imcando dwarven vault sealed inside Ice Mountain (Below Ice Mountain!).',
    x: 208, z: 526, solid: true, actions: ['Enter', 'Examine'],
    transition: { kind: 'portal', fromPlane: 0, fromX: 208, fromZ: 526, portalDest: { ...DUNGEON_PORTALS.camdozaal.entry } },
  });
  wb.addMiningRocks([{ x: 205, z: 523, ore: 'barronite' }, { x: 206, z: 529, ore: 'barronite' }, { x: 211, z: 522, ore: 'barronite' }]);

  // Dwarven Mine Surface Entrance House (231..240, 570..577 — Warm dark brown timber matching osrs.world c10!)
  buildCottage(wb, {
    name: 'Dwarven Mine Entrance', minX: 231, maxX: 240, minZ: 570, maxZ: 577, doorEdge: 'S', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#5A4024', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      {
        modelId: 'ladder', category: 'ladder', name: 'Dwarven Mine Ladder',
        examine: 'Climbs down into the vast Dwarven Mines & Mining Guild!',
        x: 235, z: 574, actions: ['Climb-down', 'Examine'],
        transition: { kind: 'ladder_down', fromPlane: 0, fromX: 235, fromZ: 574, downDest: { ...DUNGEON_PORTALS.dwarvenMine.entryIceMountain } },
      },
      { modelId: 'mining_cart_rails', name: 'Ore Cart', examine: 'Dwarven mine cart.', x: 232, z: 571 },
      { modelId: 'crate', name: 'Pickaxe Crate', examine: 'Sturdy dwarven picks.', x: 238, z: 571 },
      { modelId: 'barrel', name: 'Dwarven Stout Barrel', examine: 'Boosts Mining & Smithing!', x: 238, z: 575 },
      { modelId: 'anvil', category: 'anvil', name: 'Minehouse Anvil', examine: 'For sharpening picks.', x: 232, z: 575, actions: ['Smith', 'Examine'] },
    ],
  });
  wb.addWall(0, 235, 574, 'N', 'wall_stone', 0); // Stone shaft backing wall behind Dwarven Mine Ladder!
  wb.addMiningRocks([{ x: 244, z: 572, ore: 'copper' }, { x: 246, z: 576, ore: 'tin' }, { x: 243, z: 580, ore: 'iron' }]);
  buildCottage(wb, {
    name: 'Dwarven Surface Smithy', minX: 198, maxX: 205, minZ: 573, maxZ: 579, doorEdge: 'S', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#5A4024', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      { modelId: 'anvil', category: 'anvil', name: 'Dwarven Anvil', examine: 'Finely honed dwarven whetstone anvil.', x: 200, z: 575, actions: ['Smith', 'Examine'] },
      { modelId: 'anvil', category: 'anvil', name: 'Dwarven Anvil', examine: 'Finely honed dwarven anvil.', x: 203, z: 575, actions: ['Smith', 'Examine'] },
      { modelId: 'barrel', name: 'Clay Barrel', examine: 'Soft dwarven clay.', x: 199, z: 578 },
    ],
  });
  buildCottage(wb, {
    name: 'Mining Guild Annex', minX: 212, maxX: 220, minZ: 570, maxZ: 576, doorEdge: 'S', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#5A4024', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      { modelId: 'study_desk_scrolls', name: 'Surveyor Desk', examine: 'Maps of Dwarven Mine seams.', x: 214, z: 571 },
      { modelId: 'mining_cart_rails', name: 'Sample Cart', examine: 'Coal and mithril chunks.', x: 218, z: 572 },
      { modelId: 'crate', name: 'Lantern Crate', examine: 'Bullseye mining lanterns.', x: 213, z: 575 },
    ],
  });

  // ============================================================================
  // 10. DARK CHARCOAL L-SHAPED 3-LEVEL BLACK KNIGHTS' FORTRESS (+5.6m Cliff Spur + NEW P2 Parapet Deck & Cannon!)
  // ZERO White Knight Armor Stands! ZERO Blue Falador Banners!
  // ============================================================================
  fillOrganicEllipse(wb, 236, 456, 22, 26, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 13);

  wb.buildCompositeStructure({
    name: "Black Knights' Fortress",
    wallKind: 'wall_black_knight',
    buildingStyle: 'black_knight',
    roofStyle: 'none',
    roofColor: '#1E2026',
    wallColor: '#343740',
    floors: [
      { plane: 0, shapes: [{ minX: 222, maxX: 246, minZ: 436, maxZ: 452 }, { minX: 230, maxX: 244, minZ: 452, maxZ: 478 }], cutouts: [{ minX: 234, maxX: 240, minZ: 456, maxZ: 466 }], floorOverlay: TileOverlay.CAVE_FLOOR, floorPatches: [{ minX: 234, maxX: 240, minZ: 438, maxZ: 450, overlay: TileOverlay.RED_CARPET }] },
      { plane: 1, shapes: [{ minX: 222, maxX: 246, minZ: 436, maxZ: 452 }, { minX: 230, maxX: 244, minZ: 452, maxZ: 478 }], cutouts: [{ minX: 234, maxX: 240, minZ: 456, maxZ: 466 }], floorOverlay: TileOverlay.CAVE_FLOOR, floorPatches: [{ minX: 234, maxX: 240, minZ: 438, maxZ: 450, overlay: TileOverlay.RED_CARPET }] },
      { plane: 2, shapes: [{ minX: 222, maxX: 246, minZ: 436, maxZ: 452 }, { minX: 230, maxX: 244, minZ: 452, maxZ: 478 }], cutouts: [{ minX: 234, maxX: 240, minZ: 456, maxZ: 466 }], wallKind: 'wall_battlement', floorOverlay: TileOverlay.CAVE_FLOOR },
    ],
    roofParts: [],
    towers: [
      { x: 222, z: 436, radius: 3, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', wallStyle: 'black_knight', capColor: '#1E2026' },
      { x: 246, z: 436, radius: 2, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', wallStyle: 'black_knight', capColor: '#1E2026' },
      { x: 230, z: 478, radius: 2, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', wallStyle: 'black_knight', capColor: '#1E2026' },
      { x: 244, z: 478, radius: 3, heightPlanes: 3, shape: 'octagon', capStyle: 'battlement', wallStyle: 'black_knight', capColor: '#1E2026' },
    ],
    doors: [
      { plane: 0, x: 237, z: 478, edge: 'S', kind: 'door_wood', name: 'Fortress Entrance', examine: 'Sturdy iron-bound Kinshra gate.' },
      { plane: 0, x: 237, z: 467, edge: 'N', kind: 'wall_archway', openByDefault: true },
      { plane: 0, x: 237, z: 452, edge: 'S', kind: 'door_wood' },
    ],
    partitions: [
      { plane: 0, axis: 'V', fixed: 232, from: 436, to: 452, edge: 'E', wallKind: 'wall_black_knight', gaps: [{ at: 444, kind: 'door_wood' }] },
      { plane: 0, axis: 'V', fixed: 241, from: 436, to: 452, edge: 'W', wallKind: 'wall_black_knight', gaps: [{ at: 444, kind: 'door_wood' }] },
      { plane: 0, axis: 'H', fixed: 472, from: 230, to: 244, edge: 'S', wallKind: 'wall_black_knight', gaps: [{ at: 237, kind: 'door_wood' }] },
      { plane: 0, axis: 'H', fixed: 462, from: 230, to: 233, edge: 'S', wallKind: 'wall_black_knight', gaps: [{ at: 232, kind: 'wall_archway' }] },
      { plane: 0, axis: 'H', fixed: 462, from: 241, to: 244, edge: 'S', wallKind: 'wall_black_knight', gaps: [{ at: 242, kind: 'wall_archway' }] },
      { plane: 1, axis: 'V', fixed: 232, from: 436, to: 452, edge: 'E', wallKind: 'wall_black_knight', gaps: [{ at: 444, kind: 'door_wood' }] },
      { plane: 1, axis: 'V', fixed: 241, from: 436, to: 452, edge: 'W', wallKind: 'wall_black_knight', gaps: [{ at: 444, kind: 'door_wood' }] },
    ],
    props: [
      { modelId: 'cauldron_witch', name: "Witch's Cauldron", examine: 'Bubbling with invincibility potion — drop a normal cabbage from the grill above!', x: 226, z: 442, questTag: 'bkf_cauldron' },
      { modelId: 'witch_shelf_ingredients', name: 'Dark Reagent Shelves', examine: 'Kinshra alchemical brews.', x: 223, z: 441 },
      { modelId: 'witch_shelf_ingredients', name: 'Alchemy Rack', examine: 'Bottles of dark venom.', x: 223, z: 444 },
      { modelId: 'crate', name: 'Kinshra Supply Crate', examine: 'Stamped with the Black Knight emblem.', x: 223, z: 448 },
      { modelId: 'crate', name: 'Obsidian Ingot Crate', examine: 'Black armour plates.', x: 229, z: 448 },
      { modelId: 'barrel', name: 'Reagent Barrel', examine: 'Smells acrid.', x: 226, z: 448 },
      { modelId: 'cooking_range', category: 'range', name: 'Fortress Kitchen Range', examine: 'Roasts rations for Kinshra troops.', x: 227, z: 437, actions: ['Cook', 'Examine'] },
      { modelId: 'table', name: 'Alchemist Bench', examine: 'Mortar, pestle and black herbs.', x: 229, z: 440 },
      { modelId: 'bookcase', name: 'Dark Grimoires', examine: 'Zamorakian war doctrines.', x: 230, z: 437 },
      { modelId: 'dining_table_feast', name: 'Kinshra War Table', examine: 'Battle maps against Falador.', x: 236, z: 443 },
      { modelId: 'standing_brazier', name: 'Kinshra Iron Brazier', examine: 'Blazing black-iron fire bowl.', x: 234, z: 441 },
      { modelId: 'standing_brazier', name: 'Kinshra Iron Brazier', examine: 'Blazing black-iron fire bowl.', x: 239, z: 441 },
      { modelId: 'bench', name: 'War Council Bench', examine: 'Dark iron-bound oak.', x: 234, z: 444 },
      { modelId: 'bench', name: 'War Council Bench', examine: 'Dark iron-bound oak.', x: 238, z: 444 },
      { modelId: 'weapon_rack', name: 'Black Sword Rack', examine: 'Forged in obsidian-dark steel.', x: 235, z: 438 },
      { modelId: 'weapon_rack', name: 'Kinshra Halberds', examine: 'Dark battle halberds.', x: 239, z: 438 },
      { modelId: 'fireplace', name: 'Obsidian Hearth', examine: 'Crackling dark coals.', x: 237, z: 437 },
      { modelId: 'rug_woven_oval', name: 'Kinshra War Rug', examine: 'Scorched crimson battle rug.', x: 237, z: 448, solid: false },
      { modelId: 'study_desk_scrolls', name: 'Tactics Desk', examine: 'Orders from Lord Daquarius.', x: 234, z: 449 },
      { modelId: 'prison_cell_bars', name: 'Fortress Cell', examine: 'Holds captured scouts.', x: 244, z: 440 },
      { modelId: 'dungeon_iron_cage', name: 'Prisoner Gibbet Cage', examine: 'Forged-iron Kinshra cage.', x: 245, z: 443 },
      { modelId: 'bone_pile', name: 'Prisoner Bones', examine: 'Bleached remains of an unlucky spy.', x: 242, z: 440, solid: false },
      { modelId: 'bed_wood', name: 'Kinshra Bunk', examine: 'Black wool blanket.', x: 243, z: 448 },
      { modelId: 'bed_wood', name: 'Kinshra Bunk', examine: 'Black wool blanket.', x: 243, z: 451 },
      { modelId: 'table', name: 'Barracks Mess Table', examine: 'Steel mugs and dark bread.', x: 245, z: 446 },
      { modelId: 'barrel', name: 'Pitch Barrel', examine: 'For castle defences.', x: 231, z: 455 },
      { modelId: 'barrel', name: 'Oil Barrel', examine: 'Boiling siege oil.', x: 231, z: 460 },
      { modelId: 'crate', name: 'West Armory Crate', examine: 'Black chainbodies.', x: 231, z: 465 },
      { modelId: 'weapon_rack', name: 'West Wing Arms', examine: 'Black kiteshields and maces.', x: 231, z: 468 },
      { modelId: 'crate', name: 'Siege Crates', examine: 'Heavy iron bolts.', x: 243, z: 455 },
      { modelId: 'crate', name: 'Siege Crates', examine: 'Heavy iron bolts.', x: 243, z: 460 },
      { modelId: 'barrel', name: 'East Wing Barrel', examine: 'Fortress rations.', x: 243, z: 465 },
      { modelId: 'weapon_rack', name: 'East Wing Arms', examine: 'Black battleaxes.', x: 243, z: 468 },
      { modelId: 'table', name: 'Gatehouse Desk', examine: 'Disguise check logbook.', x: 232, z: 475 },
      { modelId: 'weapon_rack', name: 'Gatehouse Pikes', examine: 'Guarding the south entrance.', x: 233, z: 477 },
      { modelId: 'table', name: 'East Gatehouse Table', examine: 'Iron keys and lanterns.', x: 242, z: 475 },
      { modelId: 'weapon_rack', name: 'Gatehouse Halberds', examine: 'Dark iron shafts.', x: 239, z: 477 },
      { modelId: 'standing_brazier', name: 'Gatehouse Brazier', examine: 'Blazing wrought-iron gate brazier.', x: 234, z: 476 },
      { modelId: 'standing_brazier', name: 'Gatehouse Brazier', examine: 'Blazing wrought-iron gate brazier.', x: 240, z: 476 },
      { modelId: 'dining_table_feast', name: 'Guardroom Table', examine: 'Rations for the watch.', x: 234, z: 470 },
      { modelId: 'dining_table_feast', name: 'Guardroom Table', examine: 'Rations for the watch.', x: 240, z: 470 },
      { modelId: 'torch_sconce', name: 'Fortress Torch', examine: 'Eerie crimson flame.', x: 222, z: 444, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Fortress Torch', examine: 'Eerie crimson flame.', x: 246, z: 444, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Fortress Torch', examine: 'Eerie crimson flame.', x: 230, z: 458, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Fortress Torch', examine: 'Eerie crimson flame.', x: 244, z: 458, rotation: 3, solid: false },
      { modelId: 'dungeon_rubble', name: 'Fallen Masonry', examine: 'Crumbling dark fortress stone.', x: 223, z: 451, solid: false },
      { modelId: 'bone_pile', name: 'Dungeon Remains', examine: 'Warning to White Knight spies.', x: 244, z: 439, solid: false },
      { modelId: 'candelabra_stand', name: 'Iron Candelabra', examine: 'Black wrought-iron candlestick.', x: 225, z: 446 },
      { modelId: 'candelabra_stand', name: 'Iron Candelabra', examine: 'Black wrought-iron candlestick.', x: 242, z: 449 },
      { modelId: 'barrel', name: 'Kinshra Ale Keg', examine: 'Bitter dark brew.', x: 231, z: 470 },
      { modelId: 'crate', name: 'Arrow Crate', examine: 'Black-fletched crossbow bolts.', x: 243, z: 470 },
      { modelId: 'rug_woven_oval', name: 'Gatehouse Rug', examine: 'Torn black-and-crimson banner rug.', x: 237, z: 475, solid: false },
      { modelId: 'standing_brazier', name: 'West Hall Brazier', examine: 'Smoldering dark coals.', x: 231, z: 458 },
      { modelId: 'standing_brazier', name: 'East Hall Brazier', examine: 'Smoldering dark coals.', x: 243, z: 458 },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Fortress Stairs', examine: 'Climbs to the upper battlements and cabbage grill.', plane: 0, x: 231, z: 450, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 231, fromZ: 450, upDest: { plane: 1, x: 232, z: 450 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Fortress Stairs', examine: 'Climbs to the P2 siege parapet deck or descends to ground floor.', plane: 1, x: 231, z: 450, actions: ['Climb-up', 'Climb-down', 'Examine'], transition: { kind: 'stairs_both', fromPlane: 1, fromX: 231, fromZ: 450, upDest: { plane: 2, x: 232, z: 450 }, downDest: { plane: 0, x: 232, z: 450 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'SE Tower Spiral Stairs', examine: 'Climbs up to the P2 siege battlements.', plane: 1, x: 242, z: 472, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 1, fromX: 242, fromZ: 472, upDest: { plane: 2, x: 241, z: 472 } } },
      { modelId: 'drain_grate', category: 'drain_grate', name: 'Hole (Grill over Cauldron)', examine: "Peers straight down into the Witch's cauldron below! Use a cabbage here.", plane: 1, x: 226, z: 442, solid: false, actions: ['Look-through', 'Examine'], questTag: 'bkf_cabbage_hole' },
      { modelId: 'study_desk_scrolls', name: 'Commander Council Desk', examine: 'Secret invasion plans of Asgarnia.', plane: 1, x: 237, z: 441 },
      { modelId: 'dining_table_feast', name: 'War Council Table', examine: 'Greldo and the Witch conspire here.', plane: 1, x: 237, z: 447 },
      { modelId: 'standing_brazier', name: 'Council Brazier', examine: 'Warm ember light over war maps.', plane: 1, x: 234, z: 441 },
      { modelId: 'standing_brazier', name: 'Council Brazier', examine: 'Warm ember light over war maps.', plane: 1, x: 240, z: 441 },
      { modelId: 'bookcase', name: 'Kinshra Intelligence', examine: 'Spy reports from Falador.', plane: 1, x: 225, z: 438 },
      { modelId: 'weapon_rack', name: 'Upper West Arms', examine: 'Black 2h swords.', plane: 1, x: 223, z: 443 },
      { modelId: 'crate', name: 'Upper Rampart Crates', examine: 'Arrows and oil.', plane: 1, x: 223, z: 448 },
      { modelId: 'barrel', name: 'Black Powder Barrel', examine: 'Volatile Kinshra supply.', plane: 1, x: 231, z: 462 },
      { modelId: 'weapon_rack', name: 'Upper West Battlements', examine: 'Crossbows and bolts.', plane: 1, x: 231, z: 472 },
      { modelId: 'weapon_rack', name: 'Upper Armory', examine: 'Black longswords.', plane: 1, x: 243, z: 472 },
      { modelId: 'bed_wood', name: 'Captain Quarters Bed', examine: 'Black-draped four-poster.', plane: 1, x: 243, z: 446 },
      { modelId: 'crate', name: 'Battlement Crates', examine: 'Heavy iron bolts.', plane: 1, x: 243, z: 462 },
      { modelId: 'table', name: 'South Rampart Desk', examine: 'Watch log.', plane: 1, x: 237, z: 472 },
      { modelId: 'wardrobe', name: 'Commander Wardrobe', examine: 'Black plate and cloaks.', plane: 1, x: 244, z: 438 },
      { modelId: 'rug_woven_oval', name: 'War Room Carpet', examine: 'Dark crimson battle runner.', plane: 1, x: 237, z: 444, solid: false },
      { modelId: 'candelabra_stand', name: 'Council Candelabra', examine: 'Tall obsidian-iron candles.', plane: 1, x: 234, z: 449 },
      { modelId: 'candelabra_stand', name: 'Council Candelabra', examine: 'Tall obsidian-iron candles.', plane: 1, x: 240, z: 449 },
      { modelId: 'table', name: 'Alchemy Spy Table', examine: 'Notes on Falador guard shifts.', plane: 1, x: 228, z: 439 },
      { modelId: 'barrel', name: 'Upper Pitch Keg', examine: 'Boiling cauldron reserve.', plane: 1, x: 228, z: 449 },
      { modelId: 'crate', name: 'Battlement Provisions', examine: 'Dry rations and bolts.', plane: 1, x: 231, z: 456 },
      { modelId: 'crate', name: 'Battlement Provisions', examine: 'Dry rations and bolts.', plane: 1, x: 243, z: 456 },
      { modelId: 'standing_brazier', name: 'South Battlement Brazier', examine: 'Signals Kinshra patrols on Ice Mountain.', plane: 1, x: 234, z: 476 },
      { modelId: 'standing_brazier', name: 'South Battlement Brazier', examine: 'Signals Kinshra patrols on Ice Mountain.', plane: 1, x: 240, z: 476 },
      { modelId: 'torch_sconce', name: 'Upper Fortress Torch', examine: 'Lights the dark stone corridor.', plane: 1, x: 222, z: 444, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Fortress Torch', examine: 'Lights the dark stone corridor.', plane: 1, x: 246, z: 444, rotation: 3, solid: false },
      // NEW P2 DARK-CHARCOAL CRENELLATED PARAPET DECK & ICONIC BLACK IRON CANNON (matching c07-black-knights-f-p2!)
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Fortress Battlement Stairs', examine: 'Descends to the 1st-floor war room.', plane: 2, x: 231, z: 450, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 231, fromZ: 450, downDest: { plane: 1, x: 232, z: 450 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'SE Tower Spiral Stairs', examine: 'Descends to the 1st-floor ramparts.', plane: 2, x: 242, z: 472, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 242, fromZ: 472, downDest: { plane: 1, x: 241, z: 472 } } },
      { modelId: 'cannon', name: 'Kinshra Siege Cannon', examine: 'A menacing black-iron siege cannon trained down Ice Mountain pass!', plane: 2, x: 243, z: 458, rotation: 1 },
      { modelId: 'crate', name: 'Cannonball Crate', examine: 'Heavy forged black-iron cannonballs.', plane: 2, x: 243, z: 455 },
      { modelId: 'crate', name: 'Siege Shot Crate', examine: 'Iron grape-shot and wadding.', plane: 2, x: 243, z: 461 },
      { modelId: 'barrel', name: 'Black Powder Keg', examine: 'Handle with extreme caution!', plane: 2, x: 242, z: 459 },
      { modelId: 'crate', name: 'West Rampart Crates', examine: 'Crossbow bolts and pitch.', plane: 2, x: 231, z: 458 },
      { modelId: 'barrel', name: 'Boiling Oil Keg', examine: 'Ready to pour over attackers.', plane: 2, x: 231, z: 462 },
      { modelId: 'crate', name: 'South Rampart Crates', examine: 'Spare black-iron shields.', plane: 2, x: 231, z: 466 },
      { modelId: 'crate', name: 'North Parapet Munitions', examine: 'Kinshra war stores.', plane: 2, x: 235, z: 438 },
      { modelId: 'barrel', name: 'North Parapet Pitch', examine: 'Dark tar keg.', plane: 2, x: 239, z: 438 },
      { modelId: 'weapon_rack', name: 'Parapet Black Arms', examine: 'Obsidian-dark spears and halberds.', plane: 2, x: 228, z: 449 },
      { modelId: 'weapon_rack', name: 'East Parapet Arms', examine: 'Black longswords and maces.', plane: 2, x: 242, z: 448 },
      { modelId: 'weapon_rack', name: 'South Parapet Arms', examine: 'Heavy Kinshra crossbows.', plane: 2, x: 237, z: 475 },
      { modelId: 'wooden_barricade', name: 'Rampart Spikes', examine: 'Reinforces the north battlement wall.', plane: 2, x: 237, z: 438 },
      { modelId: 'standing_brazier', name: 'Parapet War Brazier', examine: 'Blazing black-iron beacon atop the fortress.', plane: 2, x: 234, z: 444 },
      { modelId: 'standing_brazier', name: 'Parapet War Brazier', examine: 'Blazing black-iron beacon atop the fortress.', plane: 2, x: 240, z: 444 },
      { modelId: 'standing_brazier', name: 'South Parapet Brazier', examine: 'Visible across Ice Mountain.', plane: 2, x: 234, z: 470 },
      { modelId: 'standing_brazier', name: 'South Parapet Brazier', examine: 'Visible across Ice Mountain.', plane: 2, x: 240, z: 470 },
      { modelId: 'standing_brazier', name: 'West Parapet Brazier', examine: 'Casts crimson sparks across the snow.', plane: 2, x: 227, z: 442 },
    ],
  });
  wb.fillRect(0, 234, 456, 240, 466, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CAVE_FLOOR, true);
  wb.addProp({ modelId: 'standing_brazier', name: 'Fortress Courtyard Brazier', examine: 'Smoldering iron firepit.', x: 237, z: 461 });
  wb.addProp({ modelId: 'wooden_barricade', name: 'Fortress Spikes', examine: 'Defensive spikes outside the dark walls.', x: 233, z: 480 });
  wb.addProp({ modelId: 'wooden_barricade', name: 'Fortress Spikes', examine: 'Defensive spikes outside the dark walls.', x: 241, z: 480 });

  buildCottage(wb, {
    name: 'Chaos Temple Ruins', minX: 267, maxX: 273, minZ: 459, maxZ: 465, doorEdge: 'S', wallKind: 'wall_gothic', buildingStyle: 'wilderness_ruin', roofStyle: 'none', floorOverlay: TileOverlay.CAVE_FLOOR,
    props: [{ modelId: 'chaos_altar_wildy', category: 'altar', name: 'Chaos Altar', examine: 'Dark altar of Zamorak.', x: 270, z: 460, actions: ['Pray-at', 'Examine'] }, { modelId: 'tombstone', name: 'Ruined Pillar', examine: 'Cracked ancient stone.', x: 268, z: 463 }, { modelId: 'tombstone', name: 'Fallen Column', examine: 'Weathered grey stone.', x: 272, z: 463 }],
  });

  // ============================================================================
  // 11. GOBLIN VILLAGE (Sheltered +1.6m Canyon Bowl inside +5.6m Mountain Rim + 5 Crooked Huts!) & CAPTURED TEMPLE!
  // ============================================================================
  fillOrganicEllipse(wb, 174, 515, 17, 16, TileUnderlay.DIRT_EARTH, TileOverlay.NONE, 17);
  wb.buildCityWallPolyline(0, [[165, 529], [171, 529]], 'wall_palisade');
  wb.buildCityWallPolyline(0, [[176, 529], [183, 529]], 'wall_palisade');
  buildCottage(wb, {
    name: "Goblin Generals' Hall", minX: 175, maxX: 185, minZ: 504, maxZ: 510, doorEdge: 'S',
    wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'gothic_steep', roofColor: '#4D3D2A', wallColor: '#6C5638', floorOverlay: TileOverlay.DIRT_PATH,
    props: [
      { modelId: 'table', name: 'War Argument Table', examine: 'Piled with red and green dyed goblin mail!', x: 180, z: 506 },
      { modelId: 'crate', name: 'Goblin Mail Crate', examine: 'Tattered mail tunics.', x: 176, z: 505 },
      { modelId: 'crate', name: 'Stolen Junk Crate', examine: 'Shiny trinkets.', x: 184, z: 505 },
      { modelId: 'barrel', name: 'Suspicious Barrel', examine: 'Smells awful.', x: 176, z: 509 },
    ],
  });
  buildRoundHut(wb, 'West Goblin Hut', 165, 509, 2, 'E', 'goblin', [{ modelId: 'crate', name: 'Goblin Crates', examine: 'Rusty spears.', x: 164, z: 508 }]);
  buildRoundHut(wb, 'South-West Goblin Hut', 165, 520, 2, 'E', 'goblin', [{ modelId: 'crate', name: 'Goblin Mail Box', examine: 'Contains goblin mail.', x: 164, z: 520 }]);
  buildRoundHut(wb, 'Smashed-Roof Goblin Hut', 180, 520, 2, 'W', 'goblin', [{ modelId: 'crate', name: 'Smashed Crate', examine: 'Broken planks from the hole in the roof.', x: 181, z: 520 }]);
  buildRoundHut(wb, 'North Goblin Lookout Hut', 169, 501, 2, 'S', 'goblin', [{ modelId: 'crate', name: 'Lookout Crate', examine: 'Stolen arrows.', x: 169, z: 500 }]);
  wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Goblin Campfire', examine: 'Smoky goblin cooking fire.', x: 173, z: 516, actions: ['Cook', 'Examine'] });

  buildCottage(wb, {
    name: 'Captured Temple', minX: 163, maxX: 172, minZ: 549, maxZ: 556, doorEdge: 'E', wallKind: 'wall_gothic', buildingStyle: 'gothic', roofStyle: 'slate_gable', roofColor: '#484C54', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [
      { modelId: 'chaos_altar_wildy', category: 'altar', name: 'Zamorak Altar', examine: 'Guarded by dark monks.', x: 165, z: 552, actions: ['Pray-at', 'Examine'] },
      { modelId: 'table', name: 'Wine of Zamorak Table', examine: 'Holds rare Zamorak wine.', x: 168, z: 550 },
      { modelId: 'pew', name: 'Broken Pew', examine: 'Splintered wood.', x: 169, z: 554 },
      { modelId: 'bookcase', name: 'Dark Scrolls', examine: 'Zamorakian chants.', x: 164, z: 555 },
    ],
  });
  wb.addCropPatch(162, 566, 172, 574, 'wheat', { fenced: true, gate: { x: 167, z: 566, edge: 'N' } });

  // ============================================================================
  // 12. DEATH PLATEAU (+11.5m SHEER CLIFFS!), WARRIORS' GUILD (P0/P1/P2 CYCLOPS ARENA!), BURTHORPE, HEROES' GUILD & TAVERLEY!
  // ============================================================================
  // Dramatic rocky Death Plateau cliffs rising behind Burthorpe Castle & Warriors' Guild + snowy White Wolf Mountain west ridge!
  fillOrganicEllipse(wb, 96, 412, 46, 17, TileUnderlay.CANYON_SANDSTONE, TileOverlay.NONE, 33);
  fillOrganicEllipse(wb, 36, 536, 16, 46, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 37);
  // Crisp snow strictly on upper White Wolf Mountain peaks (h >= 6.5m — ZERO flat-grass snow!)
  fillOrganicEllipse(wb, 29, 534, 7, 26, TileUnderlay.SNOW, TileOverlay.NONE, 39);
  for (const [rx, rz] of [
    [40, 408], [46, 400], [56, 398], [68, 398], [78, 400], [84, 406],
    [42, 424], [78, 422], [86, 416], [56, 412], [68, 412], [74, 424],
  ]) {
    wb.addProp({ modelId: 'rock_boulder', name: 'Death Plateau Crag', examine: 'Jagged Trollheim mountain boulders.', x: rx, z: rz });
  }
  buildCottage(wb, {
    name: "Tenzing's Climbing Hut", minX: 50, maxX: 55, minZ: 421, maxZ: 426, doorEdge: 'S', wallKind: 'wall_palisade', buildingStyle: 'barbarian_timber', roofStyle: 'thatch_gable', roofColor: '#8B7952',
    props: [
      { modelId: 'bed_medieval', name: "Tenzing's Cot", examine: 'Mountain sherpa bedding.', x: 51, z: 422 },
      { modelId: 'crate', name: 'Climbing Boots Crate', examine: 'Spiked boots for Death Plateau rocks.', x: 54, z: 422 },
      { modelId: 'table', name: 'Route Map Table', examine: 'Secret mountain trail sketch.', x: 53, z: 424 },
    ],
  });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Imperial Guard Checkpoint', examine: 'Guards the Trollheim pass.', x: 60, z: 422, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Supply Tent', examine: 'Death Plateau rations.', x: 70, z: 424, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Highland Scout Tent', examine: 'Watches the northern Troll pass.', x: 56, z: 403, width: 2, depth: 2 });
  wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Guard Campfire', examine: 'Mountain watch fire.', x: 66, z: 426 });
  wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Plateau Watch Fire', examine: 'Signals warnings from Trollheim.', x: 64, z: 404 });

  // Warriors' Guild (50..78, 460..480 — Full 3-Level P0/P1/P2 Fortress w/ NEW P2 Cyclops Defender Arena!)
  wb.buildCompositeStructure({
    name: "Warriors' Guild", wallKind: 'wall_castle', buildingStyle: 'medieval_stone', roofStyle: 'none', roofColor: '#766E66', wallColor: '#98958E',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 50, maxX: 78, minZ: 460, maxZ: 480 }],
        cutouts: [{ minX: 58, maxX: 70, minZ: 465, maxZ: 475 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [
          { minX: 58, maxX: 70, minZ: 460, maxZ: 464, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 58, maxX: 70, minZ: 476, maxZ: 480, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 51, maxX: 56, minZ: 466, maxZ: 479, overlay: TileOverlay.RED_CARPET },
          { minX: 72, maxX: 77, minZ: 467, maxZ: 469, overlay: TileOverlay.BLUE_CARPET },
          { minX: 72, maxX: 77, minZ: 472, maxZ: 474, overlay: TileOverlay.BLUE_CARPET },
        ],
      },
      {
        plane: 1,
        shapes: [{ minX: 50, maxX: 78, minZ: 460, maxZ: 480 }],
        cutouts: [{ minX: 58, maxX: 70, minZ: 465, maxZ: 475 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [
          { minX: 58, maxX: 70, minZ: 460, maxZ: 464, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 58, maxX: 70, minZ: 476, maxZ: 480, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 51, maxX: 56, minZ: 466, maxZ: 476, overlay: TileOverlay.RED_CARPET },
        ],
      },
      {
        plane: 2,
        shapes: [{ minX: 50, maxX: 78, minZ: 460, maxZ: 480 }],
        wallKind: 'wall_battlement',
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [
          { minX: 50, maxX: 56, minZ: 460, maxZ: 480, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 60, maxX: 74, minZ: 464, maxZ: 476, overlay: TileOverlay.CAVE_FLOOR },
        ],
      },
    ],
    roofParts: [],
    towers: [
      { x: 50, z: 460, radius: 1, heightPlanes: 3, shape: 'square', capStyle: 'battlement', capColor: '#76787C' },
      { x: 78, z: 460, radius: 1, heightPlanes: 3, shape: 'square', capStyle: 'battlement', capColor: '#76787C' },
      { x: 50, z: 480, radius: 1, heightPlanes: 3, shape: 'square', capStyle: 'battlement', capColor: '#76787C' },
      { x: 78, z: 480, radius: 1, heightPlanes: 3, shape: 'square', capStyle: 'battlement', capColor: '#76787C' },
    ],
    openings: [{ plane: 0, x: 78, z: 470, edge: 'E' }, { plane: 0, x: 78, z: 471, edge: 'E' }, { plane: 0, x: 71, z: 470, edge: 'W' }],
    partitions: [
      { plane: 0, axis: 'V', fixed: 57, from: 460, to: 464, edge: 'E', gaps: [{ at: 462, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 71, from: 460, to: 464, edge: 'W', gaps: [{ at: 462, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 57, from: 476, to: 480, edge: 'E', gaps: [{ at: 478, kind: 'wall_archway' }] },
      // P2 West Kamfreena Entry Chamber partition & gated door into the Cyclops Defender Arena!
      { plane: 2, axis: 'V', fixed: 56, from: 460, to: 480, edge: 'E', wallKind: 'wall_castle', gaps: [{ at: 470, kind: 'door_wood' }] },
    ],
    props: [
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Guild Bank Booth', examine: "Warriors' Guild Bank.", x: 52, z: 478, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_booth', category: 'bank_booth', name: 'Guild Bank Booth', examine: "Warriors' Guild Bank.", x: 53, z: 478, actions: ['Bank', 'Examine'] },
      { modelId: 'bank_chest', category: 'bank_chest', name: 'Guild Supply Chest', examine: 'Quick armour banking.', x: 55, z: 479, actions: ['Collect', 'Bank', 'Examine'] },
      { modelId: 'rug_woven_oval', name: 'Bank Hall Rug', examine: 'Crimson guild wool.', x: 53, z: 476, solid: false },
      { modelId: 'armor_stand', name: 'Animated Armour Stand', examine: 'Bring mithril or rune armour sets to earn tokens!', x: 52, z: 467 },
      { modelId: 'armor_stand', name: 'Animated Armour Stand', examine: 'Shimmers with martial energy.', x: 52, z: 472 },
      { modelId: 'weapon_rack', name: 'West Hall Arms', examine: 'Rune and adamant longswords.', x: 51, z: 469 },
      { modelId: 'bench', name: 'Armoury Bench', examine: 'Sturdy oak.', x: 55, z: 470 },
      { modelId: 'weapon_rack', name: 'Guild Weapons', examine: 'Two-handed swords and defenders.', x: 75, z: 462 },
      { modelId: 'weapon_rack', name: 'Halberd Rack', examine: 'Tempered guild halberds.', x: 76, z: 468 },
      { modelId: 'armor_stand', name: 'East Hall Plate', examine: 'Polished rune armour.', x: 76, z: 474 },
      { modelId: 'dining_table_feast', name: 'Warriors Feast Table', examine: 'Stew and potatoes with cheese.', x: 64, z: 461 },
      { modelId: 'dining_table_feast', name: 'Champions Table', examine: 'Hearty guild meals.', x: 60, z: 461 },
      { modelId: 'candelabra_stand', name: 'Guild Hall Candelabra', examine: 'Tall brass warrior hall candelabra.', x: 62, z: 461 },
      { modelId: 'candelabra_stand', name: 'Guild Hall Candelabra', examine: 'Tall brass warrior hall candelabra.', x: 66, z: 461 },
      { modelId: 'bench', name: 'Feast Bench', examine: 'Oak hall bench.', x: 62, z: 463 },
      { modelId: 'cooking_range', category: 'range', name: 'Guild Kitchen Range', examine: 'Cooks hearty warrior rations.', x: 52, z: 461, actions: ['Cook', 'Examine'] },
      { modelId: 'barrel', name: 'Guild Ale Barrel', examine: 'Strength-boosting stout.', x: 55, z: 461 },
      { modelId: 'crate', name: 'Food Hall Crates', examine: 'Fresh cheese potatoes and stew.', x: 51, z: 463 },
      { modelId: 'shop_counter_wood', name: 'Armour Shop Counter', examine: "Anton's guild armoury.", x: 70, z: 461 },
      { modelId: 'fireplace', name: 'Guild Great Hearth', examine: 'Roaring stone fireplace.', x: 64, z: 480 },
      { modelId: 'statue_knight', name: 'Champion Statue', examine: 'Honors masters of Attack and Strength.', x: 74, z: 478, width: 1, depth: 1 },
      { modelId: 'combat_dummy', name: 'Attack Style Dummy', examine: 'Trains accurate strikes.', x: 59, z: 478 },
      { modelId: 'combat_dummy', name: 'Strength Style Dummy', examine: 'Trains aggressive blows.', x: 69, z: 478 },
      { modelId: 'potted_plant', name: 'Guild Urn', examine: 'Carved stone fern.', x: 77, z: 469 },
      { modelId: 'potted_plant', name: 'Guild Urn', examine: 'Carved stone fern.', x: 77, z: 472 },
      { modelId: 'royal_tapestry_banner', name: 'Guild Heraldic Tapestry', examine: 'Crimson banner of martial mastery.', x: 50, z: 470, rotation: 1, solid: false },
      { modelId: 'royal_tapestry_banner', name: 'Guild Heraldic Tapestry', examine: 'Crimson banner of martial mastery.', x: 78, z: 465, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Guild Hall Torch', examine: 'Warm martial torchlight.', x: 64, z: 460, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Guild Hall Torch', examine: 'Warm martial torchlight.', x: 58, z: 480, rotation: 2, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Climbs to the 1st-floor training galleries.', plane: 0, x: 73, z: 466, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 73, fromZ: 466, upDest: { plane: 1, x: 74, z: 466 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Climbs to the P2 Cyclops Defender Arena or descends to ground floor.', plane: 1, x: 73, z: 466, actions: ['Climb-up', 'Climb-down', 'Examine'], transition: { kind: 'stairs_both', fromPlane: 1, fromX: 73, fromZ: 466, upDest: { plane: 2, x: 74, z: 466 }, downDest: { plane: 0, x: 74, z: 466 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: "Kamfreena's Staircase", examine: 'Climbs straight up into Kamfreena’s P2 Cyclops lobby!', plane: 1, x: 53, z: 464, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 1, fromX: 53, fromZ: 464, upDest: { plane: 2, x: 54, z: 464 } } },
      // P1 West Crimson-Oval Dummy Ring + East Shotput/Catapult Lanes (matching osrs.world c08-warriors-guild-p1!)
      { modelId: 'combat_dummy', name: 'West Oval Training Dummy', examine: 'Practice accurate melee strikes.', plane: 1, x: 52, z: 468 },
      { modelId: 'combat_dummy', name: 'West Oval Training Dummy', examine: 'Practice slash melee strikes.', plane: 1, x: 52, z: 472 },
      { modelId: 'combat_dummy', name: 'West Oval Training Dummy', examine: 'Practice crush melee strikes.', plane: 1, x: 55, z: 470 },
      { modelId: 'crate', name: 'Shotput Lane Iron Weights', examine: '18lb and 22lb shotput balls.', plane: 1, x: 75, z: 468 },
      { modelId: 'crate', name: 'Shotput Lane Iron Weights', examine: 'Heavy iron strength spheres.', plane: 1, x: 75, z: 472 },
      { modelId: 'barrel', name: 'Catapult Lane Keg', examine: 'Shield-defence drill projectiles.', plane: 1, x: 76, z: 465 },
      { modelId: 'barrel', name: 'Catapult Lane Keg', examine: 'Heavy target ballast.', plane: 1, x: 76, z: 475 },
      { modelId: 'weapon_rack', name: 'Defender Display', examine: 'Bronze through Dragon Defenders.', plane: 1, x: 64, z: 478 },
      { modelId: 'armor_stand', name: 'Cyclops Trophy Plate', examine: 'Dented by giant clubs.', plane: 1, x: 70, z: 478 },
      { modelId: 'barrel', name: 'Balancing Keg', examine: 'Strength balance training.', plane: 1, x: 57, z: 461 },
      { modelId: 'crate', name: 'Shot Put Balls', examine: '18lb and 22lb iron weights.', plane: 1, x: 69, z: 461 },
      { modelId: 'study_desk_scrolls', name: 'Training Hall Ledger', examine: 'Records token scores.', plane: 1, x: 75, z: 462 },
      { modelId: 'bookcase', name: 'Martial Library', examine: 'History of melee masters.', plane: 1, x: 76, z: 474 },
      { modelId: 'bed_wood', name: 'Guild Barracks Cot', examine: 'For resting champions.', plane: 1, x: 53, z: 478 },
      { modelId: 'weapon_rack', name: 'Upper West Rack', examine: 'Heavy battleaxes.', plane: 1, x: 51, z: 473 },
      { modelId: 'standing_brazier', name: 'Training Hall Brazier', examine: 'Warm crackling brazier.', plane: 1, x: 72, z: 461 },
      { modelId: 'rug_woven_oval', name: 'Gallery Runner', examine: 'Torn crimson war carpet.', plane: 1, x: 74, z: 470, solid: false },
      { modelId: 'torch_sconce', name: 'Arena Wall Torch', examine: 'Lights the training gallery.', plane: 1, x: 50, z: 470, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Arena Wall Torch', examine: 'Lights the training gallery.', plane: 1, x: 78, z: 470, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Arena Wall Torch', examine: 'Lights the training gallery.', plane: 1, x: 64, z: 460, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Arena Wall Torch', examine: 'Lights the training gallery.', plane: 1, x: 64, z: 480, rotation: 2, solid: false },
      // NEW P2 CYCLOPS DEFENDER ARENA & WEST KAMFREENA ENTRY LOBBY (matching osrs.world c08-warriors-guild-p2!)
      { modelId: 'spiral_stairs', category: 'stairs', name: "Kamfreena's Staircase", examine: 'Descends to the 1st-floor dummy ring.', plane: 2, x: 53, z: 464, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 53, fromZ: 464, downDest: { plane: 1, x: 54, z: 464 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Arena East Stairs', examine: 'Descends to the 1st-floor shotput gallery.', plane: 2, x: 73, z: 466, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 2, fromX: 73, fromZ: 466, downDest: { plane: 1, x: 74, z: 466 } } },
      { modelId: 'study_desk_scrolls', name: "Kamfreena's Token Desk", examine: 'Present Warrior Guild Tokens to challenge the Cyclopes for Defenders!', plane: 2, x: 52, z: 469 },
      { modelId: 'weapon_rack', name: 'Defender Showcase Rack', examine: 'Gleaming Bronze through Dragon Defenders.', plane: 2, x: 52, z: 474 },
      { modelId: 'armor_stand', name: 'Champion Defender Plate', examine: 'Battered by Cyclops clubs.', plane: 2, x: 52, z: 466 },
      { modelId: 'rug_woven_oval', name: 'Kamfreena Lobby Carpet', examine: 'Crimson guild entry carpet.', plane: 2, x: 54, z: 470, solid: false },
      { modelId: 'standing_brazier', name: 'Lobby Brazier', examine: 'Blazing iron brazier beside the arena door.', plane: 2, x: 55, z: 468 },
      { modelId: 'standing_brazier', name: 'Lobby Brazier', examine: 'Blazing iron brazier beside the arena door.', plane: 2, x: 55, z: 472 },
      { modelId: 'royal_tapestry_banner', name: 'Cyclops Arena Banner', examine: 'Crimson crest of the Warriors Guild.', plane: 2, x: 56, z: 467, rotation: 3, solid: false },
      { modelId: 'royal_tapestry_banner', name: 'Cyclops Arena Banner', examine: 'Crimson crest of the Warriors Guild.', plane: 2, x: 56, z: 473, rotation: 3, solid: false },
      { modelId: 'pillar_stone', name: 'Central Cyclops Arena Plinth', examine: 'Weathered grey stone plinth marking the heart of the Cyclops Arena.', plane: 2, x: 67, z: 470 },
      { modelId: 'standing_brazier', name: 'Arena Corner Brazier', examine: 'Illuminates the Cyclops combat ring.', plane: 2, x: 63, z: 466 },
      { modelId: 'standing_brazier', name: 'Arena Corner Brazier', examine: 'Illuminates the Cyclops combat ring.', plane: 2, x: 71, z: 466 },
      { modelId: 'standing_brazier', name: 'Arena Corner Brazier', examine: 'Illuminates the Cyclops combat ring.', plane: 2, x: 63, z: 474 },
      { modelId: 'standing_brazier', name: 'Arena Corner Brazier', examine: 'Illuminates the Cyclops combat ring.', plane: 2, x: 71, z: 474 },
      { modelId: 'bone_pile', name: 'Giant Bones', examine: 'gnawed remains scattered by Cyclopes.', plane: 2, x: 61, z: 463, solid: false },
      { modelId: 'bone_pile', name: 'Giant Bones', examine: 'gnawed remains scattered by Cyclopes.', plane: 2, x: 73, z: 476, solid: false },
      { modelId: 'crate', name: 'Arena Supply Crate', examine: 'Heavy wooden crates stacked against the battlements.', plane: 2, x: 59, z: 461 },
      { modelId: 'barrel', name: 'Cyclops Rations Barrel', examine: 'Smells of raw meat and ale.', plane: 2, x: 67, z: 461 },
      { modelId: 'crate', name: 'Arena Supply Crate', examine: 'Reinforced timber crates.', plane: 2, x: 75, z: 462 },
      { modelId: 'crate', name: 'Arena Supply Crate', examine: 'Reinforced timber crates.', plane: 2, x: 59, z: 479 },
      { modelId: 'barrel', name: 'Cyclops Water Barrel', examine: 'Sloshes with rain water.', plane: 2, x: 67, z: 479 },
      { modelId: 'crate', name: 'Arena Supply Crate', examine: 'Reinforced timber crates.', plane: 2, x: 75, z: 478 },
    ],
  });
  wb.fillRect(0, 58, 465, 70, 475, TileUnderlay.DIRT_EARTH, TileOverlay.CASTLE_FLAGSTONE, true);
  wb.addProp({ modelId: 'combat_dummy', name: 'Combat Dummy', examine: 'Test your strikes.', x: 61, z: 470 });
  wb.addProp({ modelId: 'combat_dummy', name: 'Combat Dummy', examine: 'Test your strikes.', x: 67, z: 470 });
  wb.addProp({ modelId: 'statue_knight', name: 'Courtyard Champion', examine: 'Carved stone warrior.', x: 64, z: 470, width: 1, depth: 1 });
  for (const [lx, lz] of [[59, 466], [69, 466], [59, 474], [69, 474]]) {
    wb.addProp({ modelId: 'standing_brazier', name: 'Courtyard Brazier', examine: 'Blazing iron courtyard brazier.', x: lx, z: lz });
  }
  wb.addProp({ modelId: 'weapon_rack', name: 'Sparring Rack', examine: 'Practice wooden swords.', x: 64, z: 466 });

  // Burthorpe Castle (92..108, 439..452 — Terracotta Keep Roof + Octagonal Outer Stone Curtain Wall + P1 Crimson Cross War Room!)
  // Iconic octagonal grey-stone outer curtain wall & wide 5-tile south entry ramp (98..102 open — matching osrs.world c09!)
  wb.buildCityWallPolyline(0, [[93, 456], [97, 456]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[103, 456], [107, 456]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[93, 435], [107, 435]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[88, 440], [88, 451]], 'wall_battlement');
  wb.buildCityWallPolyline(0, [[112, 440], [112, 451]], 'wall_battlement');
  for (let i = 0; i < 5; i++) {
    wb.addWall(0, 88 + i, 439 - i, 'NW_DIAG', 'wall_battlement');
    wb.addWall(0, 108 + i, 435 + i, 'NE_DIAG', 'wall_battlement');
    wb.addWall(0, 88 + i, 452 + i, 'NE_DIAG', 'wall_battlement');
    wb.addWall(0, 108 + i, 456 - i, 'NW_DIAG', 'wall_battlement');
  }
  wb.fillRect(0, 99, 453, 101, 459, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
  wb.addProp({ modelId: 'banner_wall', name: 'Imperial Gate Banner', examine: 'Blue-and-silver crest of Burthorpe.', x: 97, z: 456, rotation: 2, solid: false });
  wb.addProp({ modelId: 'banner_wall', name: 'Imperial Gate Banner', examine: 'Blue-and-silver crest of Burthorpe.', x: 103, z: 456, rotation: 2, solid: false });
  wb.addProp({ modelId: 'standing_brazier', name: 'Castle Gate Brazier', examine: 'Flanks the grand Burthorpe Castle staircase.', x: 97, z: 455 });
  wb.addProp({ modelId: 'standing_brazier', name: 'Castle Gate Brazier', examine: 'Flanks the grand Burthorpe Castle staircase.', x: 103, z: 455 });

  wb.buildCompositeStructure({
    name: 'Burthorpe Castle', wallKind: 'wall_castle', buildingStyle: 'medieval_stone', roofStyle: 'hip_tile', roofColor: '#8B3E2F', wallColor: '#8E8B84',
    floors: [
      {
        plane: 0,
        shapes: [{ minX: 92, maxX: 108, minZ: 439, maxZ: 452 }],
        cutouts: [{ minX: 97, maxX: 103, minZ: 444, maxZ: 449 }],
        floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
        floorPatches: [
          { minX: 94, maxX: 106, minZ: 439, maxZ: 443, overlay: TileOverlay.CHECKER_MARBLE },
          { minX: 97, maxX: 103, minZ: 450, maxZ: 452, overlay: TileOverlay.CHECKER_MARBLE },
        ],
      },
      {
        plane: 1,
        shapes: [{ minX: 92, maxX: 108, minZ: 439, maxZ: 452 }],
        cutouts: [{ minX: 97, maxX: 103, minZ: 444, maxZ: 449 }],
        floorOverlay: TileOverlay.TIMBER_PLANK,
        floorPatches: [
          // Iconic Cross-Shaped Crimson War Council Room Carpet (matching osrs.world c09-burthorpe-castle-p1!)
          { minX: 94, maxX: 106, minZ: 440, maxZ: 442, overlay: TileOverlay.RED_CARPET },
          { minX: 98, maxX: 102, minZ: 439, maxZ: 443, overlay: TileOverlay.RED_CARPET },
        ],
      },
    ],
    roofParts: [
      { minX: 92, maxX: 108, minZ: 439, maxZ: 443, plane: 1, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: '#8B3E2F' },
      { minX: 92, maxX: 96, minZ: 444, maxZ: 452, plane: 1, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: '#8B3E2F' },
      { minX: 104, maxX: 108, minZ: 444, maxZ: 452, plane: 1, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: '#8B3E2F' },
      { minX: 97, maxX: 103, minZ: 450, maxZ: 452, plane: 1, roofStyle: 'battlement', roofColor: '#6C7076' },
    ],
    towers: [
      { x: 92, z: 439, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'battlement', capColor: '#6C7076' },
      { x: 108, z: 439, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'battlement', capColor: '#6C7076' },
      { x: 92, z: 452, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'battlement', capColor: '#6C7076' },
      { x: 108, z: 452, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'battlement', capColor: '#6C7076' },
    ],
    openings: [{ plane: 0, x: 100, z: 452, edge: 'S' }, { plane: 0, x: 100, z: 450, edge: 'N' }],
    props: [
      { modelId: 'throne', name: 'Prince Anlaf Seat', examine: 'Command throne of Burthorpe.', x: 100, z: 440 },
      { modelId: 'candelabra_stand', name: 'Throne Candelabra', examine: 'Gilded brass royal candelabrum.', x: 98, z: 440 },
      { modelId: 'candelabra_stand', name: 'Throne Candelabra', examine: 'Gilded brass royal candelabrum.', x: 102, z: 440 },
      { modelId: 'rug_woven_oval', name: 'Throne Carpet', examine: 'Royal highland wool.', x: 100, z: 442, solid: false },
      { modelId: 'armor_stand', name: 'Royal Guard Plate', examine: 'Imperial ceremonial steel.', x: 97, z: 440 },
      { modelId: 'armor_stand', name: 'Royal Guard Plate', examine: 'Imperial ceremonial steel.', x: 103, z: 440 },
      { modelId: 'weapon_rack', name: 'Imperial Guard Rack', examine: 'Polished halberds.', x: 93, z: 446 },
      { modelId: 'armor_stand', name: 'Guard Plate', examine: 'Imperial Guard armour.', x: 93, z: 450 },
      { modelId: 'fireplace', name: 'Castle Hearth', examine: 'Warms the cold highland stone.', x: 92, z: 443 },
      { modelId: 'bed_wood', name: 'Barracks Bunk', examine: 'Imperial Guard oak cot.', x: 105, z: 446 },
      { modelId: 'bed_wood', name: 'Barracks Bunk', examine: 'Imperial Guard oak cot.', x: 105, z: 450 },
      { modelId: 'barrel', name: 'Garrison Barrel', examine: 'Salted mountain beef.', x: 107, z: 444 },
      { modelId: 'crate', name: 'Arrow Supply Crate', examine: 'Trollheim patrol arrows.', x: 107, z: 448 },
      { modelId: 'dining_table_feast', name: 'Mess Table', examine: 'Guard rations.', x: 94, z: 440 },
      { modelId: 'study_desk_scrolls', name: 'War Map Desk', examine: 'Troll invasion charts.', x: 105, z: 440 },
      { modelId: 'bookcase', name: 'Castle Ledger Shelf', examine: 'Imperial Guard chronicles.', x: 107, z: 441 },
      { modelId: 'potted_plant', name: 'Castle Urn', examine: 'Highland heather.', x: 98, z: 451 },
      { modelId: 'potted_plant', name: 'Castle Urn', examine: 'Highland heather.', x: 102, z: 451 },
      { modelId: 'royal_tapestry_banner', name: 'Burthorpe Royal Tapestry', examine: 'Embroidered crest of Prince Anlaf.', x: 100, z: 439, rotation: 0, solid: false },
      { modelId: 'torch_sconce', name: 'Castle Torch', examine: 'Crackling torchlight.', x: 92, z: 448, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Castle Torch', examine: 'Crackling torchlight.', x: 108, z: 448, rotation: 3, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Castle Stairs', examine: 'Climbs to the P1 War Council Room.', plane: 0, x: 95, z: 451, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 95, fromZ: 451, upDest: { plane: 1, x: 96, z: 451 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Castle Stairs', examine: 'Descends to courtyard.', plane: 1, x: 95, z: 451, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 1, fromX: 95, fromZ: 451, downDest: { plane: 0, x: 96, z: 451 } } },
      // P1 War Council Room centerpiece: white-draped tactical war table on cross-shaped crimson carpet!
      { modelId: 'dining_table_feast', name: 'Tactical War Council Table', examine: 'White-draped command table covered with Death Plateau troop figurines.', plane: 1, x: 100, z: 441 },
      { modelId: 'candelabra_stand', name: 'War Room Candelabra', examine: 'Illuminates tactical Death Plateau maps.', plane: 1, x: 98, z: 441 },
      { modelId: 'candelabra_stand', name: 'War Room Candelabra', examine: 'Illuminates tactical Death Plateau maps.', plane: 1, x: 102, z: 441 },
      { modelId: 'bench', name: 'War Council Bench', examine: 'Commander seating.', plane: 1, x: 100, z: 443 },
      { modelId: 'bed_wood', name: 'Officer Bed', examine: "Commander Denulth's oak bed.", plane: 1, x: 106, z: 449 },
      { modelId: 'wardrobe', name: 'Commander Wardrobe', examine: 'Ceremonial Imperial cloaks.', plane: 1, x: 104, z: 440 },
      { modelId: 'bookcase', name: 'Tactics Shelf', examine: 'Manuals of war.', plane: 1, x: 106, z: 445 },
      { modelId: 'study_desk_scrolls', name: 'Command Desk', examine: 'Dispatches from Death Plateau.', plane: 1, x: 94, z: 440 },
      { modelId: 'weapon_rack', name: 'Rampart Arms', examine: 'Crossbows and spears.', plane: 1, x: 93, z: 447 },
      { modelId: 'crate', name: 'Rampart Supply', examine: 'Torches and rope.', plane: 1, x: 105, z: 451 },
      { modelId: 'rug_woven_oval', name: 'Officer Carpet', examine: 'Woven highland tartan.', plane: 1, x: 100, z: 442, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Rampart Torch', examine: 'Warm watch light.', plane: 1, x: 92, z: 444, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Rampart Torch', examine: 'Warm watch light.', plane: 1, x: 108, z: 444, rotation: 3, solid: false },
    ],
  });
  wb.fillRect(0, 97, 444, 103, 449, TileUnderlay.DIRT_EARTH, TileOverlay.CASTLE_FLAGSTONE, true);
  wb.addProp({ modelId: 'standing_brazier', name: 'Castle Yard Brazier', examine: 'Wrought-iron watch brazier.', x: 98, z: 445 });
  wb.addProp({ modelId: 'standing_brazier', name: 'Castle Yard Brazier', examine: 'Wrought-iron watch brazier.', x: 102, z: 445 });
  wb.addProp({ modelId: 'bench', name: 'Courtyard Bench', examine: 'Carved stone bench.', x: 102, z: 448 });

  // Cozy Burthorpe Village Buildings + Imperial Guard Parade Ground Camp (osrs.world c17!)
  buildCottage(wb, {
    name: 'The Toad and Chicken', minX: 90, maxX: 98, minZ: 473, maxZ: 479, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'tile_gable', roofColor: '#7B3D29',
    props: [
      { modelId: 'bar_counter', name: 'Pub Bar', examine: "Burthorpe's famous tavern & Games Room.", x: 93, z: 474 },
      { modelId: 'beer_keg', name: 'Ale Keg', examine: 'Hearty Asgarnian ale.', x: 91, z: 474 },
      { modelId: 'dining_table_feast', name: 'Pub Table', examine: 'Draughts and Runelink boards.', x: 93, z: 477 },
      { modelId: 'fireplace', name: 'Tavern Hearth', examine: 'Warm timber fire.', x: 91, z: 477 },
    ],
  });
  wb.addProp({ modelId: 'bank_chest', category: 'bank_chest', name: 'Burthorpe Bank Chest', examine: 'Convenient Imperial Guard camp bank chest.', x: 94, z: 484, actions: ['Bank', 'Examine'] });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Imperial Guard Tent', examine: 'Black-and-red trimmed army tent.', x: 124, z: 464, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Quartermaster Tent', examine: 'Imperial Guard supplies.', x: 134, z: 464, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Parade Ground Tent', examine: 'Burthorpe military field tent.', x: 96, z: 460, width: 2, depth: 2 });
  wb.addProp({ modelId: 'bazaar_tent_striped', name: 'Imperial Command Tent', examine: 'Drill sergeant quarters overlooking the parade ground.', x: 105, z: 460, width: 2, depth: 2 });
  wb.addProp({ modelId: 'campfire', category: 'campfire', name: 'Parade Campfire', examine: 'Warms Burthorpe recruits between drills.', x: 101, z: 463, actions: ['Cook', 'Examine'] });
  wb.addProp({ modelId: 'weapon_rack', name: 'Parade Spear Rack', examine: 'Imperial training halberds.', x: 102, z: 458 });
  wb.addProp({ modelId: 'archery_target', name: 'Burthorpe Archery Target', examine: 'Imperial Guard archery drills.', x: 126, z: 474 });
  wb.addProp({ modelId: 'combat_dummy', name: 'Drilling Dummy', examine: 'Recruit combat training.', x: 132, z: 474 });
  buildCottage(wb, {
    name: 'Burthorpe Smithy', minX: 122, maxX: 128, minZ: 443, maxZ: 448, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'tile_gable', roofColor: '#7B3D29', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [{ modelId: 'furnace', category: 'furnace', name: 'Burthorpe Furnace', examine: 'Smelts mountain ore.', x: 124, z: 444, actions: ['Smelt', 'Examine'] }, { modelId: 'anvil', category: 'anvil', name: 'Burthorpe Anvil', examine: 'Repairs guard armour.', x: 127, z: 445, actions: ['Smith', 'Examine'] }, { modelId: 'forge_bellows', name: 'Forge Bellows', examine: 'Fans the fire.', x: 126, z: 444 }],
  });
  buildCottage(wb, {
    name: 'Burthorpe Guard Barracks', minX: 135, maxX: 142, minZ: 447, maxZ: 453, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'tile_gable', roofColor: '#7B3D29',
    props: [{ modelId: 'bed_medieval', name: 'Guard Cot', examine: 'Neatly folded blanket.', x: 138, z: 448 }, { modelId: 'bed_medieval', name: 'Guard Cot', examine: 'Neatly folded blanket.', x: 138, z: 451 }, { modelId: 'weapon_rack', name: 'Spear Rack', examine: 'Guard spears.', x: 141, z: 450 }],
  });
  // Additional Cozy 5x6-6x6 Burthorpe Village Cottages & Shops!
  buildCottage(wb, {
    name: 'Burthorpe General Store', minX: 90, maxX: 95, minZ: 490, maxZ: 495, doorEdge: 'E', wallKind: 'wall_stone', roofStyle: 'gothic_steep', roofColor: '#5C3E1E',
    props: [{ modelId: 'shop_counter_wood', name: 'Store Counter', examine: 'Highland provisions and tinderboxes.', x: 92, z: 491 }, { modelId: 'shop_shelves_stocked', name: 'Supply Shelves', examine: 'Ropes, pots and lanterns.', x: 91, z: 494 }],
  });
  buildCottage(wb, {
    name: 'Burthorpe Archery Shop', minX: 120, maxX: 125, minZ: 476, maxZ: 481, doorEdge: 'N', wallKind: 'wall_stone', roofStyle: 'tile_gable', roofColor: '#7B3D29',
    props: [{ modelId: 'shop_counter_wood', name: 'Bowyer Counter', examine: 'Oak and willow bows.', x: 123, z: 479 }, { modelId: 'weapon_rack', name: 'Crossbow Rack', examine: 'Imperial guard crossbows.', x: 124, z: 477 }],
  });
  buildCottage(wb, {
    name: 'Burthorpe North Lodge', minX: 126, maxX: 131, minZ: 456, maxZ: 461, doorEdge: 'S', wallKind: 'wall_stone', roofStyle: 'tile_gable', roofColor: '#7B3D29',
    props: [{ modelId: 'bed_medieval', name: 'Lodge Bed', examine: 'Warm woollen blankets.', x: 127, z: 457 }, { modelId: 'table', name: 'Mess Table', examine: 'Stew bowls and tankards.', x: 130, z: 458 }],
  });
  buildCottage(wb, {
    name: 'Burthorpe Training Hall', minX: 134, maxX: 140, minZ: 478, maxZ: 483, doorEdge: 'W', wallKind: 'wall_stone', roofStyle: 'slate_gable', roofColor: '#565E68', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [{ modelId: 'weapon_rack', name: 'Training Swords', examine: 'Blunted practice steel.', x: 138, z: 479 }, { modelId: 'combat_dummy', name: 'Indoor Dummy', examine: 'Scarred by wooden swords.', x: 138, z: 482 }],
  });

  // Heroes' Guild (116..130, 495..506 — Crisp 15x12 2F Stone Guildhall + 2 Corner Towers!)
  wb.buildCompositeStructure({
    name: "Heroes' Guild", wallKind: 'wall_stone', buildingStyle: 'medieval_stone', roofStyle: 'hip_slate', roofColor: '#6C5A44', wallColor: '#9A9892',
    floors: [
      { plane: 0, shapes: [{ minX: 116, maxX: 130, minZ: 495, maxZ: 506 }], floorOverlay: TileOverlay.CHECKER_MARBLE, floorPatches: [{ minX: 121, maxX: 125, minZ: 497, maxZ: 505, overlay: TileOverlay.BLUE_CARPET }] },
      { plane: 1, shapes: [{ minX: 116, maxX: 130, minZ: 495, maxZ: 506 }], floorOverlay: TileOverlay.TIMBER_PLANK },
    ],
    towers: [
      { x: 116, z: 495, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'conical_shingle', capColor: '#6C5A44' },
      { x: 130, z: 495, radius: 1, heightPlanes: 2, shape: 'square', capStyle: 'conical_shingle', capColor: '#6C5A44' },
    ],
    doors: [{ plane: 0, x: 123, z: 506, edge: 'S', kind: 'door_wood', name: "Heroes' Guild Door" }],
    partitions: [
      { plane: 0, axis: 'V', fixed: 120, from: 495, to: 503, edge: 'E', gaps: [{ at: 500, kind: 'wall_archway' }] },
      { plane: 0, axis: 'V', fixed: 126, from: 495, to: 503, edge: 'W', gaps: [{ at: 500, kind: 'wall_archway' }] },
    ],
    props: [
      { modelId: 'statue_knight', name: 'Hero Monument', examine: 'Honors champions of Gielinor.', x: 123, z: 499, width: 1, depth: 1 },
      { modelId: 'candelabra_stand', name: 'Hero Hall Candelabra', examine: 'Gleaming 5-branch brass candelabrum.', x: 121, z: 499 },
      { modelId: 'candelabra_stand', name: 'Hero Hall Candelabra', examine: 'Gleaming 5-branch brass candelabrum.', x: 125, z: 499 },
      { modelId: 'dining_table_feast', name: 'Guild Banquet Table', examine: 'Fine feasts for heroes.', x: 118, z: 498 },
      { modelId: 'bench', name: 'Banquet Bench', examine: 'Polished oak.', x: 118, z: 501 },
      { modelId: 'weapon_rack', name: 'Dragon Battleaxe Display', examine: 'Legendary guild arms.', x: 128, z: 497 },
      { modelId: 'weapon_rack', name: 'Dragon Mace Display', examine: 'Gleaming ceremonial mace.', x: 128, z: 500 },
      { modelId: 'armor_stand', name: 'Hero Plate Display', examine: 'Gleaming trophy armour.', x: 118, z: 496 },
      { modelId: 'armor_stand', name: 'Dragonfire Shield Display', examine: 'Guild trophy.', x: 127, z: 496 },
      { modelId: 'bookcase', name: 'Heroic Chronicles', examine: 'Deeds of great adventurers.', x: 118, z: 504 },
      { modelId: 'grandfather_clock', name: 'Guild Hall Clock', examine: 'Ornate oak clock.', x: 121, z: 496 },
      { modelId: 'potted_plant', name: 'Guild Fern', examine: 'Ornate stone urn.', x: 121, z: 505 },
      { modelId: 'potted_plant', name: 'Guild Fern', examine: 'Ornate stone urn.', x: 125, z: 505 },
      { modelId: 'rug_woven_oval', name: 'Hero Hall Rug', examine: 'Royal sapphire weave.', x: 123, z: 503, solid: false },
      { modelId: 'fireplace', name: 'Guild Hearth', examine: 'Warm crackling stone hearth.', x: 123, z: 496 },
      { modelId: 'royal_tapestry_banner', name: 'Guild Crest Tapestry', examine: 'Crimson-navy heroes tapestry.', x: 116, z: 500, rotation: 1, solid: false },
      { modelId: 'royal_tapestry_banner', name: 'Guild Crest Tapestry', examine: 'Crimson-navy heroes tapestry.', x: 130, z: 500, rotation: 3, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Guild Sconce', examine: 'Warm upper hall light.', plane: 1, x: 116, z: 500, rotation: 1, solid: false },
      { modelId: 'torch_sconce', name: 'Upper Guild Sconce', examine: 'Warm upper hall light.', plane: 1, x: 130, z: 500, rotation: 3, solid: false },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Climbs to the upper hall.', plane: 0, x: 129, z: 504, actions: ['Climb-up', 'Examine'], transition: { kind: 'stairs_up', fromPlane: 0, fromX: 129, fromZ: 504, upDest: { plane: 1, x: 128, z: 504 } } },
      { modelId: 'spiral_stairs', category: 'stairs', name: 'Guild Stairs', examine: 'Descends to ground floor.', plane: 1, x: 129, z: 504, actions: ['Climb-down', 'Examine'], transition: { kind: 'stairs_down', fromPlane: 1, fromX: 129, fromZ: 504, downDest: { plane: 0, x: 128, z: 504 } } },
      { modelId: 'study_desk_scrolls', name: 'Guildmaster Desk', examine: "Achietties' notes.", plane: 1, x: 123, z: 497 },
      { modelId: 'armor_stand', name: 'Ceremonial Plate', examine: 'Guild trophy.', plane: 1, x: 118, z: 498 },
      { modelId: 'weapon_rack', name: 'Dragon Mace Rack', examine: 'Masterwork guild weapons.', plane: 1, x: 128, z: 498 },
      { modelId: 'bookcase', name: 'Upper Library', examine: 'Tomes of glory.', plane: 1, x: 118, z: 504 },
      { modelId: 'table', name: 'Trophy Table', examine: 'Ice Queen crown replica.', plane: 1, x: 123, z: 503 },
      { modelId: 'rug_woven_oval', name: 'Upper Hall Carpet', examine: 'Deep crimson rug.', plane: 1, x: 123, z: 500, solid: false },
    ],
  });

  // Druids' Circle / Taverley Stone Circle (119, 518)
  wb.fillRect(0, 113, 513, 125, 523, TileUnderlay.GRASS_MEADOW, TileOverlay.NONE, true);
  wb.addProp({ modelId: 'church_altar', category: 'altar', name: 'Guthix Stone Altar', examine: 'Ancient druidic altar of balance.', x: 119, z: 518, actions: ['Pray-at', 'Examine'] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    wb.addProp({ modelId: 'runecraft_obelisk', name: 'Druidic Standing Stone', examine: 'Carved with ancient symbols of Guthix.', x: Math.round(119 + Math.cos(a) * 5), z: Math.round(518 + Math.sin(a) * 5) });
  }

  // Taverley Twin Tiered Fountains Plaza & 14 Cozy 5x5–7x7 Tudor/Octagonal Cottages!
  wb.fillRect(0, 122, 541, 128, 553, TileUnderlay.GRASS_MEADOW, TileOverlay.DIRT_PATH, true);
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'North Taverley Fountain', examine: 'Tiered stone fountain ringed with bluebells.', x: 124, z: 543, width: 2, depth: 2, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'South Taverley Fountain', examine: 'Tiered stone fountain ringed with bluebells.', x: 124, z: 550, width: 2, depth: 2, actions: ['Fill-bucket', 'Examine'] });
  wb.addProp({ modelId: 'flowerbed_ring', name: 'Bluebell Bed', examine: 'Vibrant Taverley wildflowers.', x: 122, z: 546, solid: false });
  wb.addProp({ modelId: 'flowerbed_ring', name: 'Bluebell Bed', examine: 'Vibrant Taverley wildflowers.', x: 127, z: 547, solid: false });
  wb.addProp({ modelId: 'bench', name: 'Taverley Bench', examine: 'Overlooks the fountains.', x: 122, z: 544 });
  wb.addProp({ modelId: 'bench', name: 'Taverley Bench', examine: 'Overlooks the fountains.', x: 128, z: 544 });

  buildRoundHut(wb, "Jatix's Herblore Shop", 131, 532, 3, 'W', 'taverley', [
    { modelId: 'shop_counter_wood', name: 'Herblore Counter', examine: 'Vials, pestles and eyes of newt.', x: 131, z: 531 },
    { modelId: 'witch_shelf_ingredients', name: 'Herb Shelves', examine: 'Fragrant Guam and Marrentill.', x: 133, z: 533 },
    { modelId: 'cauldron_witch', name: 'Distillery Pot', examine: 'Simmers clean herbs.', x: 129, z: 533 },
  ]);
  buildCottage(wb, {
    name: 'Crystal Chest House', minX: 135, maxX: 141, minZ: 541, maxZ: 546, doorEdge: 'W', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'stronghold_chest', category: 'scenery', name: 'Crystal Chest', examine: 'Requires a Crystal Key to open.', x: 139, z: 544 }, { modelId: 'table', name: 'Oak Table', examine: 'Neatly carved.', x: 137, z: 542 }, { modelId: 'bookcase', name: 'Taverley Bookshelf', examine: 'Lore of the Crystal Key.', x: 140, z: 542 }],
  });
  buildCottage(wb, {
    name: "Witch's House", minX: 129, maxX: 137, minZ: 565, maxZ: 571, doorEdge: 'W', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'cauldron_witch', name: "Nora's Cauldron", examine: 'Bubbles with purple mist.', x: 133, z: 566 }, { modelId: 'witch_shelf_ingredients', name: 'Witch Ingredients', examine: 'Jars of strange curios.', x: 136, z: 566 }, { modelId: 'study_desk_scrolls', name: "Witch's Diary Desk", examine: "Mentions a lost boy's ball in the garden.", x: 132, z: 570 }, { modelId: 'bed_medieval', name: 'Witch Bed', examine: 'Dark patchwork quilt.', x: 136, z: 570 }],
  });
  wb.addFencePen(129, 573, 139, 579, { kind: 'wall_hedge', gate: { x: 134, z: 573, edge: 'N', kind: 'gate_iron' } });
  wb.addProp({ modelId: 'castle_fountain', category: 'fountain', name: 'Garden Fountain', examine: 'Key hidden near the front door pot!', x: 134, z: 575, width: 1, depth: 1 });
  buildCottage(wb, {
    name: "Gaius's Two-Handed Shop", minX: 137, maxX: 144, minZ: 584, maxZ: 589, doorEdge: 'W', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'shop_counter_wood', name: '2H Sword Counter', examine: 'Massive two-handed blades!', x: 140, z: 586 }, { modelId: 'weapon_rack', name: '2H Sword Rack', examine: 'Bronze through Adamant 2H swords.', x: 143, z: 585 }, { modelId: 'anvil', category: 'anvil', name: 'Weapon Anvil', examine: 'Keeps massive blades sharp.', x: 143, z: 588, actions: ['Smith', 'Examine'] }],
  });
  buildCottage(wb, {
    name: "Rogues' Den Tavern", minX: 94, maxX: 103, minZ: 573, maxZ: 581, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'bar_counter', name: 'Tavern Bar', examine: 'Quiet Taverley alehouse.', x: 96, z: 575 }, { modelId: 'beer_keg', name: 'Cask of Ale', examine: 'Rich Taverley brew.', x: 95, z: 574 }, { modelId: 'dining_table_feast', name: 'Tavern Table', examine: 'Shady figures swap tales here.', x: 99, z: 578 }, { modelId: 'fireplace', name: 'Tavern Hearth', examine: 'Warm timber fire.', x: 95, z: 578 }, { modelId: 'trapdoor_closed', name: "Rogues' Den Trapdoor", examine: 'Leads beneath the tavern floor.', x: 96, z: 580 }],
  });
  buildRoundHut(wb, 'Taverley Balcony Tower', 94, 540, 3, 'E', 'taverley', [{ modelId: 'bookcase', name: 'Druid Archives', examine: 'Ancient Taverley herbalism.', x: 93, z: 539 }, { modelId: 'study_desk_scrolls', name: 'Astrology Desk', examine: 'Star charts.', x: 95, z: 541 }]);
  buildRoundHut(wb, 'Taverley North Cottage', 95, 514, 3, 'E', 'taverley', [{ modelId: 'bed_medieval', name: 'Cottage Bed', examine: 'Warm quilt.', x: 94, z: 513 }, { modelId: 'table', name: 'Oak Table', examine: 'Fresh herbs drying.', x: 96, z: 515 }]);
  buildCottage(wb, {
    name: 'Taverley Bank', minX: 75, maxX: 82, minZ: 599, maxZ: 605, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634', floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
    props: [{ modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Taverley Bank.', x: 77, z: 601, actions: ['Bank', 'Examine'] }, { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Taverley Bank.', x: 78, z: 601, actions: ['Bank', 'Examine'] }, { modelId: 'bank_booth', category: 'bank_booth', name: 'Bank booth', examine: 'Taverley Bank.', x: 79, z: 601, actions: ['Bank', 'Examine'] }, { modelId: 'rug_woven_oval', name: 'Bank Rug', examine: 'Warm wool mat.', x: 78, z: 603, solid: false }],
  });
  buildCottage(wb, {
    name: 'Taverley Obelisk House', minX: 129, maxX: 135, minZ: 595, maxZ: 600, doorEdge: 'W', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'study_desk_scrolls', name: 'Pikkupstix Desk', examine: 'Pouches and spirit shards.', x: 132, z: 596 }, { modelId: 'bookcase', name: 'Summoning Lore', examine: 'Spirit familiar guides.', x: 134, z: 599 }],
  });
  wb.addProp({ modelId: 'runecraft_obelisk', name: 'Taverley Obelisk', examine: 'Hums with spirit energy.', x: 126, z: 598 });
  buildCottage(wb, {
    name: 'Taverley West Hill Cottage', minX: 81, maxX: 87, minZ: 557, maxZ: 562, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'bed_medieval', name: 'Bed', examine: 'Cozy cottage bed.', x: 82, z: 558 }, { modelId: 'cooking_range', category: 'range', name: 'Stove', examine: 'Simple cooking stove.', x: 82, z: 561, actions: ['Cook', 'Examine'] }, { modelId: 'table', name: 'Table', examine: 'Wooden table.', x: 85, z: 559 }],
  });
  buildCottage(wb, {
    name: 'Taverley Riverbank Hut', minX: 99, maxX: 105, minZ: 555, maxZ: 560, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'spinning_wheel', category: 'spinning_wheel', name: 'Spinning wheel', examine: 'Spins wool.', x: 100, z: 556, actions: ['Spin', 'Examine'] }, { modelId: 'table', name: 'Craft Table', examine: 'Baskets and yarn.', x: 103, z: 559 }],
  });
  buildCottage(wb, {
    name: 'Taverley Lake Dockhouse', minX: 66, maxX: 73, minZ: 613, maxZ: 618, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'fishing_crates', name: 'Bait Crates', examine: 'Lake fishing supplies.', x: 67, z: 615 }, { modelId: 'barrel', name: 'Tar Barrel', examine: 'For sealing rowboats.', x: 71, z: 615 }, { modelId: 'table', name: 'Harbor Desk', examine: 'Boat logs.', x: 69, z: 617 }],
  });
  // Additional Cozy 5x6-6x6 Taverley Riverside & Lakeside Cottages (warm whitewash + cozy warm brown thatch roofs matching surf-c21!)
  buildCottage(wb, {
    name: "Sanfew's Herb House", minX: 100, maxX: 105, minZ: 525, maxZ: 530, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'cauldron_witch', name: 'Sanfew Cauldron', examine: 'Steeps enchanted raw meats for Druidic Ritual.', x: 101, z: 526 }, { modelId: 'witch_shelf_ingredients', name: 'Druid Herb Shelf', examine: 'Clean Marrentill and Harralander.', x: 101, z: 529 }, { modelId: 'table', name: 'Ritual Table', examine: 'Notes on Guthix.', x: 104, z: 527 }],
  });
  buildCottage(wb, {
    name: 'Taverley West Cottage', minX: 82, maxX: 87, minZ: 526, maxZ: 531, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'bed_medieval', name: 'Cottage Bed', examine: 'Neat patchwork quilt.', x: 83, z: 527 }, { modelId: 'table', name: 'Oak Table', examine: 'Freshly picked bluebells.', x: 86, z: 529 }],
  });
  buildCottage(wb, {
    name: 'Taverley East Gate Cottage', minX: 139, maxX: 144, minZ: 556, maxZ: 561, doorEdge: 'W', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'bed_medieval', name: 'Warden Bed', examine: 'Gatekeeper quarters.', x: 142, z: 557 }, { modelId: 'crate', name: 'Toll Ledger Crate', examine: 'Border pass tallies.', x: 143, z: 560 }],
  });
  buildCottage(wb, {
    name: 'Taverley Lakeside Cottage', minX: 86, maxX: 91, minZ: 595, maxZ: 600, doorEdge: 'S', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'cooking_range', category: 'range', name: 'Cottage Stove', examine: 'Smells of grilled trout.', x: 87, z: 596, actions: ['Cook', 'Examine'] }, { modelId: 'table', name: 'Dining Table', examine: 'Overlooks Taverley Lake.', x: 90, z: 597 }],
  });
  buildCottage(wb, {
    name: 'Taverley South Shore Hut', minX: 100, maxX: 105, minZ: 592, maxZ: 597, doorEdge: 'E', wallKind: 'wall_falador_white', buildingStyle: 'falador_white', roofStyle: 'thatch_gable', roofColor: '#6E5634',
    props: [{ modelId: 'fishing_crates', name: 'Angler Tackle', examine: 'Fly-fishing feathers and rods.', x: 101, z: 593 }, { modelId: 'bed_medieval', name: 'Angler Cot', examine: 'Cozy lakeside bunk.', x: 101, z: 596 }],
  });
  wb.fillRect(0, 56, 616, 65, 618, TileUnderlay.WATER_BED, TileOverlay.DOCK_WOOD, true);
  wb.addProp({ modelId: 'rowboat', name: 'Taverley Rowboat', examine: 'Moored beside the dock.', x: 54, z: 617, solid: true });
  wb.addCropPatch(98, 622, 111, 634, 'wheat', { fenced: true, gate: { x: 104, z: 634, edge: 'S' } });

  // Taverley Dungeon Surface Entrance Headland (106, 637 — SW of Taverley Lake -> Synced to DUNGEON_PORTALS.taverleyDungeon.entry!)
  fillOrganicEllipse(wb, 106, 637, 5, 3, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.NONE, 41);
  wb.fillRect(0, 105, 635, 107, 638, TileUnderlay.MOUNTAIN_ROCK, TileOverlay.CASTLE_FLAGSTONE, true);
  paintCrispRoad(wb, [[113, 620], [114, 634], [106, 636]], TileOverlay.DIRT_PATH, 2);
  wb.addProp({
    modelId: 'ladder', category: 'ladder', name: 'Ladder (Taverley Dungeon)',
    examine: 'Descends deep into Taverley Dungeon (Cauldron of Thunder, Blue Dragons, Hellhounds & Black Demons!).',
    x: 106, z: 637, solid: true, actions: ['Climb-down', 'Examine'],
    transition: { kind: 'ladder_down', fromPlane: 0, fromX: 106, fromZ: 637, downDest: { ...DUNGEON_PORTALS.taverleyDungeon.entry } },
  });
  for (const [rx, rz] of [[103, 637], [109, 637], [104, 639], [108, 639]]) {
    wb.addProp({ modelId: 'rock_boulder', name: 'Dungeon Entrance Crag', examine: 'Weathered limestone surrounding the Taverley Dungeon shaft.', x: rx, z: rz });
  }
  wb.addProp({ modelId: 'standing_brazier', name: 'Dungeon Entrance Brazier', examine: 'Flickering iron brazier marks the cavern entrance.', x: 104, z: 636 });
  wb.addWall(0, 106, 637, 'S', 'wall_stone', 0); // Stone shaft backing wall behind Taverley Dungeon Ladder!

  // ============================================================================
  // 13. CLUSTERED HAND-PLACED REGIONAL TREE GROVES (Iconic Yews, Snow Pines, Taverley Woods!)
  // ============================================================================
  const trees: TreeSpec[] = [
    // Iconic Edgeville Yews + River Lum Willows & Oak Clusters
    { x: 313, z: 553, kind: 'yew' }, { x: 321, z: 555, kind: 'yew' }, { x: 308, z: 560, kind: 'yew' }, { x: 326, z: 536, kind: 'yew' },
    { x: 330, z: 532, kind: 'willow' }, { x: 334, z: 556, kind: 'willow' }, { x: 342, z: 536, kind: 'oak' },
    { x: 291, z: 512, kind: 'oak' }, { x: 294, z: 516, kind: 'regular' }, { x: 291, z: 544, kind: 'regular' }, { x: 288, z: 558, kind: 'oak' },
    { x: 292, z: 562, kind: 'regular' }, { x: 338, z: 548, kind: 'oak' }, { x: 342, z: 552, kind: 'regular' },
    // Barbarian Village & Cooks' Guild Clusters
    { x: 284, z: 582, kind: 'oak' }, { x: 280, z: 586, kind: 'regular' }, { x: 284, z: 604, kind: 'regular' }, { x: 286, z: 616, kind: 'oak' },
    { x: 346, z: 576, kind: 'oak' }, { x: 350, z: 584, kind: 'regular' }, { x: 346, z: 614, kind: 'willow' }, { x: 354, z: 566, kind: 'regular' },
    // Monastery & Body Altar Woods Clusters
    { x: 254, z: 526, kind: 'oak' }, { x: 250, z: 530, kind: 'regular' }, { x: 254, z: 542, kind: 'regular' }, { x: 256, z: 564, kind: 'oak' },
    { x: 274, z: 562, kind: 'regular' }, { x: 278, z: 566, kind: 'oak' }, { x: 278, z: 576, kind: 'oak' }, { x: 266, z: 588, kind: 'regular' },
    // Ice Mountain Summit Dead Tree + Goblin & Black Knights Dead Timber
    { x: 224, z: 520, kind: 'dead' },
    { x: 160, z: 514, kind: 'dead' }, { x: 188, z: 514, kind: 'dead' }, { x: 186, z: 528, kind: 'dead' },
    { x: 196, z: 536, kind: 'oak' }, { x: 184, z: 556, kind: 'regular' }, { x: 188, z: 560, kind: 'oak' }, { x: 192, z: 564, kind: 'oak' },
    { x: 210, z: 456, kind: 'dead' }, { x: 212, z: 478, kind: 'dead' }, { x: 260, z: 446, kind: 'dead' }, { x: 262, z: 478, kind: 'dead' },
    // Burthorpe & Taverley Lush Clustered Woodlands (Dense valley, riverbanks & Taverley Lake groves!)
    { x: 120, z: 458, kind: 'oak' }, { x: 124, z: 454, kind: 'regular' }, { x: 142, z: 468, kind: 'regular' }, { x: 146, z: 474, kind: 'oak' },
    { x: 144, z: 458, kind: 'oak' }, { x: 147, z: 462, kind: 'regular' }, { x: 134, z: 492, kind: 'oak' }, { x: 140, z: 490, kind: 'regular' },
    { x: 144, z: 496, kind: 'oak' }, { x: 146, z: 504, kind: 'regular' }, { x: 110, z: 462, kind: 'willow' }, { x: 104, z: 464, kind: 'oak' },
    { x: 108, z: 482, kind: 'willow' }, { x: 102, z: 486, kind: 'regular' }, { x: 84, z: 486, kind: 'oak' }, { x: 78, z: 492, kind: 'regular' },
    { x: 72, z: 496, kind: 'oak' }, { x: 82, z: 504, kind: 'regular' }, { x: 88, z: 506, kind: 'oak' },
    { x: 102, z: 500, kind: 'oak' }, { x: 106, z: 504, kind: 'regular' }, { x: 138, z: 514, kind: 'regular' }, { x: 142, z: 520, kind: 'oak' },
    { x: 144, z: 528, kind: 'oak' }, { x: 146, z: 536, kind: 'regular' }, { x: 145, z: 548, kind: 'oak' },
    { x: 76, z: 534, kind: 'oak' }, { x: 72, z: 538, kind: 'regular' }, { x: 68, z: 546, kind: 'oak' }, { x: 74, z: 550, kind: 'regular' },
    { x: 82, z: 544, kind: 'oak' }, { x: 86, z: 548, kind: 'regular' }, { x: 104, z: 544, kind: 'willow' }, { x: 108, z: 538, kind: 'willow' },
    { x: 74, z: 574, kind: 'regular' }, { x: 78, z: 578, kind: 'oak' }, { x: 86, z: 584, kind: 'oak' }, { x: 82, z: 588, kind: 'regular' },
    { x: 70, z: 584, kind: 'oak' }, { x: 66, z: 590, kind: 'regular' }, { x: 108, z: 574, kind: 'willow' }, { x: 108, z: 586, kind: 'willow' },
    { x: 138, z: 604, kind: 'regular' }, { x: 136, z: 604, kind: 'oak' }, { x: 140, z: 614, kind: 'regular' }, { x: 134, z: 606, kind: 'oak' },
    { x: 122, z: 606, kind: 'willow' }, { x: 120, z: 608, kind: 'willow' }, { x: 94, z: 608, kind: 'willow' }, { x: 84, z: 610, kind: 'oak' },
    { x: 94, z: 630, kind: 'oak' }, { x: 92, z: 634, kind: 'regular' }, { x: 92, z: 632, kind: 'oak' }, { x: 64, z: 504, kind: 'oak' }, { x: 68, z: 510, kind: 'regular' },
    { x: 60, z: 520, kind: 'oak' }, { x: 64, z: 528, kind: 'regular' }, { x: 60, z: 560, kind: 'oak' }, { x: 64, z: 568, kind: 'regular' },
    // Dense Wave 7 HDOS Layered Woodlands across Edgeville, Monastery, Ice Mountain, Goblin Hills & Taverley Valley!
    { x: 286, z: 502, kind: 'oak' }, { x: 282, z: 508, kind: 'regular' }, { x: 256, z: 502, kind: 'oak' }, { x: 252, z: 510, kind: 'regular' },
    { x: 250, z: 548, kind: 'oak' }, { x: 256, z: 554, kind: 'regular' }, { x: 248, z: 566, kind: 'oak' }, { x: 274, z: 552, kind: 'regular' },
    { x: 282, z: 566, kind: 'oak' }, { x: 294, z: 566, kind: 'regular' }, { x: 344, z: 526, kind: 'willow' }, { x: 348, z: 544, kind: 'oak' },
    { x: 352, z: 554, kind: 'regular' }, { x: 342, z: 566, kind: 'willow' }, { x: 348, z: 590, kind: 'oak' }, { x: 354, z: 608, kind: 'regular' },
    { x: 350, z: 618, kind: 'oak' }, { x: 360, z: 610, kind: 'regular' }, { x: 366, z: 604, kind: 'oak' }, { x: 274, z: 608, kind: 'regular' },
    { x: 278, z: 618, kind: 'oak' }, { x: 268, z: 614, kind: 'regular' }, { x: 254, z: 582, kind: 'oak' }, { x: 244, z: 588, kind: 'regular' },
    { x: 224, z: 564, kind: 'oak' }, { x: 210, z: 560, kind: 'regular' }, { x: 196, z: 556, kind: 'oak' }, { x: 186, z: 542, kind: 'regular' },
    { x: 178, z: 546, kind: 'oak' }, { x: 162, z: 536, kind: 'regular' }, { x: 160, z: 544, kind: 'oak' }, { x: 184, z: 576, kind: 'regular' },
    { x: 194, z: 590, kind: 'oak' }, { x: 174, z: 592, kind: 'regular' }, { x: 162, z: 594, kind: 'oak' }, { x: 178, z: 486, kind: 'dead' },
    { x: 188, z: 480, kind: 'dead' }, { x: 198, z: 472, kind: 'dead' }, { x: 204, z: 492, kind: 'oak' }, { x: 256, z: 494, kind: 'oak' },
    { x: 266, z: 490, kind: 'regular' }, { x: 274, z: 484, kind: 'dead' }, { x: 254, z: 462, kind: 'dead' },
    { x: 86, z: 462, kind: 'oak' }, { x: 82, z: 478, kind: 'regular' }, { x: 118, z: 438, kind: 'oak' }, { x: 132, z: 438, kind: 'regular' },
    { x: 146, z: 444, kind: 'oak' }, { x: 108, z: 492, kind: 'willow' }, { x: 106, z: 518, kind: 'willow' }, { x: 106, z: 562, kind: 'willow' },
    { x: 90, z: 548, kind: 'oak' }, { x: 74, z: 520, kind: 'regular' }, { x: 66, z: 538, kind: 'oak' }, { x: 62, z: 582, kind: 'regular' },
    { x: 66, z: 602, kind: 'oak' }, { x: 120, z: 580, kind: 'willow' }, { x: 126, z: 574, kind: 'oak' }, { x: 138, z: 596, kind: 'regular' },
    { x: 116, z: 602, kind: 'willow' }, { x: 96, z: 616, kind: 'oak' }, { x: 86, z: 618, kind: 'regular' },
  ];
  wb.addTreeGrove(trees);

  for (const [px, pz] of [[210, 510], [244, 512], [212, 542], [244, 544], [204, 550], [84, 448], [46, 434], [76, 438], [220, 504], [238, 504], [206, 534], [246, 530]]) {
    wb.addProp({ modelId: 'snow_pine', category: 'tree', name: 'Evergreen', examine: 'A snow-dusted highland evergreen.', x: px, z: pz, width: 2, depth: 2, solid: true, blocksProjectiles: true, actions: ['Chop down', 'Examine'], resourceType: 'regular' });
  }
  // Tall 4-tier northern spruce evergreens (`tree_evergreen`) framing Burthorpe, Ice Mountain foothills & Edgeville north!
  for (const [ex, ez] of [
    [194, 504], [198, 520], [250, 502], [262, 504], [286, 498], [134, 436],
    [115, 436], [76, 448], [60, 492], [68, 530], [248, 556], [284, 560],
    [206, 554], [214, 558], [224, 558], [242, 554], [252, 546], [202, 542],
    [216, 548], [230, 552], [248, 536], [200, 510], [244, 502], [226, 498],
  ]) {
    wb.addProp({ modelId: 'tree_evergreen', category: 'tree', name: 'Evergreen', examine: 'A tall northern spruce conifer.', x: ex, z: ez, width: 2, depth: 2, solid: true, blocksProjectiles: true, actions: ['Chop down', 'Examine'], resourceType: 'regular' });
  }

  // 13B. WAVE 7 HDOS 3D ROADSIDE, VILLAGE, RUIN & RIVERBANK SCENERY (Kills bare open fields!)
  for (const [lx, lz] of [
    [313, 524], [307, 514], [313, 538], [313, 550], [326, 519], [342, 505],
    [342, 509], [328, 601], [328, 605], [344, 601], [344, 605], [307, 572],
    [312, 572], [269, 543], [275, 543], [268, 524], [276, 524], [268, 530], [276, 530],
    [82, 470], [82, 474], [105, 470], [120, 470], [120, 508], [126, 508],
    [122, 542], [128, 546], [122, 552], [128, 552], [84, 602], [104, 608], [74, 612],
  ]) {
    wb.addProp({ modelId: 'lamp_post', name: 'Roadside Lantern', examine: 'Warm iron village lamp.', x: lx, z: lz });
  }
  wb.addProp({ modelId: 'bench', name: 'Cloister Bench', examine: 'Quiet meditation bench.', x: 272, z: 522 });
  wb.addProp({ modelId: 'bench', name: 'Cloister Bench', examine: 'Quiet meditation bench.', x: 272, z: 532, rotation: 2 });
  for (const [sx, sz, text] of [
    [288, 598, 'East: Barbarian Village & Varrock | West: Dwarven Mine & Taverley | North: Monastery.'],
    [348, 593, 'West: Barbarian Village | North-East: Cooks Guild | East: Varrock West Gate.'],
    [256, 588, 'North: Ice Mountain & Body Altar | West: Dwarven Mine | East: Barbarian Village.'],
    [156, 584, 'West: Taverley | North: Goblin Village | East: Dwarven Mine & Barbarian Village.'],
    [104, 468, 'West: Warriors Guild | North: Burthorpe Castle & Death Plateau | South: Taverley.'],
    [128, 556, 'North: Heroes Guild & Druids Circle | East: Taverley Gate | South: Taverley Lake.'],
  ] as [number, number, string][]) {
    wb.addProp({ modelId: 'signpost', name: 'Road Signpost', examine: text, x: sx, z: sz });
  }
  // Contiguous roadside wooden fences & low dry-stone walls (ZERO 1-tile hurdle gaps!)
  for (const [x1, z1, x2, z2, rot] of [
    [276, 596, 280, 596, 0], [180, 584, 184, 584, 0], [350, 600, 355, 600, 0],
    [306, 558, 306, 562, 1], [128, 520, 128, 523, 1], [88, 468, 92, 468, 0],
  ] as [number, number, number, number, TileRotation][]) {
    for (let fx = x1; fx <= x2; fx++) {
      for (let fz = z1; fz <= z2; fz++) {
        wb.addProp({ modelId: 'fence_wood', name: 'Roadside Fence', examine: 'Sturdy timber fence rail.', x: fx, z: fz, rotation: rot });
      }
    }
  }
  for (const [x1, z1, x2, z2, rot] of [
    [252, 540, 256, 540, 0], [246, 484, 249, 484, 0], [164, 580, 167, 580, 0], [116, 484, 119, 484, 0],
  ] as [number, number, number, number, TileRotation][]) {
    for (let wx = x1; wx <= x2; wx++) {
      for (let wz = z1; wz <= z2; wz++) {
        wb.addProp({ modelId: 'stone_wall_low', name: 'Low Stone Wall', examine: 'Weathered dry-stone wall.', x: wx, z: wz, rotation: rot });
      }
    }
  }
  for (const [cx, cz] of [[292, 560], [356, 588], [248, 578], [132, 468], [132, 560], [92, 612]]) {
    wb.addProp({ modelId: 'wooden_cart', name: 'Village Cart', examine: 'Loaded with supplies and timber.', x: cx, z: cz });
  }
  for (const [hx, hz] of [[294, 560], [360, 558], [164, 577], [108, 620], [90, 612]]) {
    wb.addProp({ modelId: 'hay_bale', name: 'Hay Bale', examine: 'Stacked golden straw.', x: hx, z: hz });
  }
  // Crumbling mossy gothic stone ruin arches & craggy cliff outcrops!
  for (const [rx, rz] of [[262, 498], [194, 542], [186, 492], [252, 574], [352, 614], [78, 546]]) {
    wb.addProp({ modelId: 'stone_ruin_arch', name: 'Weathered Stone Arch', examine: 'Crumbling mossy Asgarnian archway.', x: rx, z: rz, solid: false });
  }
  for (const [cx, cz] of [[202, 536], [248, 526], [214, 484], [258, 474], [62, 434], [70, 548], [276, 590]]) {
    wb.addProp({ modelId: 'cliff_rock_outcrop', name: 'Highland Rock Outcrop', examine: 'Moss-capped craggy granite ledge.', x: cx, z: cz });
  }
  for (const [fx, fz] of [
    [288, 536], [290, 550], [260, 550], [276, 558], [250, 584], [348, 570],
    [356, 604], [192, 578], [166, 542], [136, 506], [136, 524], [86, 540],
    [76, 566], [92, 588], [132, 608], [106, 488], [136, 460], [66, 574],
  ]) {
    wb.addProp({ modelId: 'fern_clump', name: 'Woodland Ferns', examine: 'Lush arching forest fronds.', x: fx, z: fz, solid: false });
  }
  for (const [lx, lz] of [[282, 572], [348, 550], [182, 550], [140, 486], [78, 552], [256, 568]]) {
    wb.addProp({ modelId: 'fallen_log', name: 'Mossy Fallen Log', examine: 'Hollow oak log dotted with shelf mushrooms.', x: lx, z: lz });
  }
  wb.addProp({ modelId: 'axe_in_stump', name: 'Woodsman Stump', examine: 'An axe wedged in seasoned oak.', x: 286, z: 576 });
  wb.addProp({ modelId: 'wooden_barricade', name: 'Goblin Stakes', examine: 'Crooked sharpened goblin timber stakes.', x: 170, z: 530 });
  wb.addProp({ modelId: 'wooden_barricade', name: 'Goblin Stakes', examine: 'Crooked sharpened goblin timber stakes.', x: 178, z: 530 });
  // Dry-bank cattails, water lily pads, dock bollards & moored rowboats!
  for (const [rx, rz] of [
    [331, 528], [326, 546], [326, 564], [342, 540], [340, 564], [344, 588],
    [340, 616], [109, 480], [118, 524], [108, 556], [107, 594], [132, 622],
  ]) {
    wb.addProp({ modelId: 'river_cattails', name: 'Riverbank Cattails', examine: 'Tall swaying cattails along mossy bank stones.', x: rx, z: rz, solid: false });
  }
  for (const [lx, lz] of [
    [335, 586], [336, 594], [335, 614], [122, 624], [126, 628], [116, 574], [117, 582],
  ]) {
    wb.addProp({ modelId: 'lily_pad', name: 'Water Lilies', examine: 'Floating green lily pads.', x: lx, z: lz, solid: false });
  }
  wb.addProp({ modelId: 'dock_bollard', name: 'Canoe Mooring Post', examine: 'Tied with hemp rope.', x: 337, z: 519 });
  wb.addProp({ modelId: 'dock_bollard', name: 'Barbarian Mooring Post', examine: 'Rough timber mooring post.', x: 329, z: 593 });
  wb.addProp({ modelId: 'dock_bollard', name: 'Taverley Dock Bollard', examine: 'Lake mooring post.', x: 63, z: 616 });
  wb.addProp({ modelId: 'fishing_crates', name: 'River Fishing Crates', examine: 'Feathers and fly-fishing rods.', x: 329, z: 595 });
  wb.addProp({ modelId: 'rowboat', name: 'River Lum Rowboat', examine: 'Pulled ashore beside Edgeville.', x: 336, z: 522, solid: true });
  wb.addProp({ modelId: 'rowboat', name: 'Taverley Skiff', examine: 'Small wooden lake skiff.', x: 118, z: 618, solid: true });

  // 14. ICONIC GROUND SPAWNS
  wb.addGroundSpawn('goblin_mail', 176, 514, 0, 1, 60);
  wb.addGroundSpawn('goblin_mail', 182, 516, 0, 1, 60);
  wb.addGroundSpawn('goblin_mail', 168, 524, 0, 1, 60);
  wb.addGroundSpawn('monks_robe_top', 271, 538, 1, 1, 70);
  wb.addGroundSpawn('monks_robe_bottom', 273, 538, 1, 1, 70);
  wb.addGroundSpawn('cooked_meat', 299, 586, 0, 1, 50);
  wb.addGroundSpawn('beer', 306, 586, 0, 1, 50);
  wb.addGroundSpawn('jug_of_wine', 168, 550, 0, 1, 80);
  wb.addGroundSpawn('chefs_hat', 368, 574, 0, 1, 90);
  wb.addGroundSpawn('pot', 364, 572, 0, 1, 60);
  wb.addGroundSpawn('hammer', 201, 576, 0, 1, 70);
}

// ============================================================================
// BARBARIAN VILLAGE, EDGEVILLE, ICE MTN, BLACK KNIGHTS, GOBLINS, BURTHORPE & TAVERLEY NPCS
// ============================================================================

let _beNpcId = 5000;
const bsp = (typeId: string, x: number, z: number, plane: Plane = 0, facing = 0): NpcSpawnDef => ({
  id: _beNpcId++,
  typeId,
  x,
  z,
  plane,
  facing,
});

const BARBARIAN_EDGEVILLE_NPC_SPAWNS: readonly NpcSpawnDef[] = [
  // Edgeville Bankers, Oziach, Shopkeeper, Guards & Citizens
  bsp('banker', 317, 518, 0, 0), bsp('banker', 318, 518, 0, 0), bsp('banker', 319, 518, 0, 0), bsp('banker', 320, 518, 0, 0),
  bsp('oziach', 299, 503, 0, 192),
  bsp('shop_edgeville_general', 304, 518, 0, 192),
  bsp('man', 313, 505, 0, 0), bsp('man', 315, 505, 0, 128), bsp('woman', 310, 522, 0, 64),
  bsp('guard', 328, 525, 0, 64), bsp('guard', 326, 501, 0, 0),

  // Edgeville Monastery Monks, Abbot Langley & Brother Jered (P0 + 2F Prayer Guild!)
  bsp('abbot_langley', 272, 537, 0, 0),
  bsp('brother_jered', 265, 528, 1, 192),
  bsp('monk', 272, 518, 0, 0), bsp('monk', 271, 529, 0, 192), bsp('monk', 274, 524, 0, 64),
  bsp('monk', 272, 518, 1, 0), bsp('monk', 279, 527, 1, 64),

  // Barbarian Village: Peksa, Checkal, Warriors & Swimming Ducks in River Lum!
  bsp('peksa', 298, 579, 0, 192),
  bsp('checkal', 307, 594, 0, 0),
  bsp('barbarian', 302, 588, 0, 0), bsp('barbarian', 306, 588, 0, 128),
  bsp('barbarian', 304, 596, 0, 0), bsp('barbarian', 314, 598, 0, 64),
  bsp('barbarian', 310, 608, 0, 128), bsp('barbarian', 302, 604, 0, 192),
  bsp('barbarian', 315, 588, 0, 0), bsp('barbarian', 315, 610, 0, 64),
  bsp('duck', 334, 588, 0, 0), bsp('duck', 336, 599, 0, 128), bsp('duck', 334, 612, 0, 64),

  // Cooks' Guild Head Chef & Varrock-Barbarian Woodland Grizzly Bears
  bsp('head_chef', 366, 576, 0, 0),
  bsp('master_chef', 366, 577, 0, 0),
  bsp('grizzly_bear', 356, 602, 0, 64), bsp('grizzly_bear', 368, 610, 0, 192),

  // Ice Mountain Oracle, Willow (Camdozaal) & Dwarven Miners!
  bsp('oracle', 228, 528, 0, 0),
  bsp('willow', 209, 528, 0, 64),
  bsp('dwarf', 201, 576, 0, 0),
  bsp('dwarf', 234, 575, 0, 0), bsp('dwarf', 237, 574, 0, 64), bsp('dwarf', 216, 574, 0, 0), bsp('dwarf', 243, 575, 0, 192),

  // Black Knights' Fortress Garrison (100% Black Knights across P0 + P1 + NEW P2 Siege Battlements!)
  bsp('black_knight', 237, 474, 0, 0), bsp('black_knight', 237, 463, 0, 0),
  bsp('black_knight', 237, 447, 0, 0), bsp('black_knight', 227, 445, 0, 192), bsp('black_knight', 243, 445, 0, 64),
  bsp('black_knight', 237, 445, 1, 0), bsp('black_knight', 229, 444, 1, 192), bsp('black_knight', 243, 449, 1, 64),
  bsp('black_knight', 237, 445, 2, 0), bsp('black_knight', 242, 463, 2, 64),
  bsp('dark_wizard_lvl7', 270, 462, 0, 0),
  bsp('monk_of_zamorak', 269, 461, 0, 128),

  // Goblin Village: General Bentnoze, General Wartface, Goblins & Captured Zamorak Temple Monks
  bsp('general_wartface', 178, 507, 0, 192), bsp('general_bentnoze', 182, 507, 0, 64),
  bsp('goblin', 171, 514, 0, 0), bsp('goblin', 176, 517, 0, 128),
  bsp('goblin_lvl5', 168, 519, 0, 192), bsp('goblin_lvl5', 178, 524, 0, 64),
  bsp('goblin', 172, 526, 0, 0), bsp('goblin', 168, 512, 0, 192),
  bsp('dark_wizard_lvl7', 168, 552, 0, 192),
  bsp('monk_of_zamorak', 167, 551, 0, 64), bsp('monk_of_zamorak', 170, 552, 0, 192),

  // Burthorpe, Warriors' Guild (P0 + P1 + NEW P2 Cyclops Defender Arena!), Heroes' Guild, Druids' Circle & Taverley!
  bsp('banker', 52, 477, 0, 0), bsp('banker', 53, 477, 0, 0),
  bsp('lidio', 68, 462, 0, 0),
  bsp('guard', 64, 473, 0, 0),
  bsp('kamfreena', 54, 470, 2, 192),
  bsp('cyclops', 61, 465, 2, 0), bsp('cyclops', 67, 464, 2, 128), bsp('cyclops', 72, 469, 2, 64),
  bsp('cyclops', 69, 475, 2, 128), bsp('cyclops', 61, 476, 2, 192), bsp('cyclops', 60, 470, 2, 192),
  bsp('cyclops', 65, 469, 2, 0),
  bsp('guard', 100, 454, 0, 0), bsp('guard', 99, 446, 0, 192),
  bsp('guard', 128, 468, 0, 0), bsp('guard', 62, 424, 0, 0),
  bsp('shop_bartender', 93, 475, 0, 0),
  bsp('guard', 123, 502, 0, 0),
  bsp('kaqemeex', 119, 520, 0, 0),
  bsp('sanfew', 102, 528, 0, 192),
  bsp('chaos_druid', 117, 516, 0, 0), bsp('chaos_druid', 121, 520, 0, 128), bsp('chaos_druid', 116, 521, 0, 64),
  bsp('banker', 77, 600, 0, 0), bsp('banker', 78, 600, 0, 0), bsp('banker', 79, 600, 0, 0),
  bsp('jatix', 131, 532, 0, 64),
  bsp('shop_varrock_swords', 140, 587, 0, 64),
  bsp('shop_bartender', 97, 576, 0, 0),
  bsp('man', 123, 547, 0, 0), bsp('woman', 126, 549, 0, 128),
  bsp('guard', 149, 582, 0, 192),
  bsp('duck', 116, 578, 0, 0), bsp('duck', 124, 626, 0, 128),
];

const BARBARIAN_EDGEVILLE_ZONES: readonly ZoneDef[] = [
  { id: 'warriors_guild', name: "Warriors' Guild", minX: 48, maxX: 80, minZ: 458, maxZ: 482, biome: 'temperate', musicTrack: 'camelot', skyHex: '#8BBEE6', fogStart: 54, fogEnd: 136 },
  { id: 'burthorpe', name: 'Burthorpe & Death Plateau', minX: 16, maxX: 152, minZ: 384, maxZ: 508, biome: 'temperate', musicTrack: 'camelot', skyHex: '#8BBEE6', fogStart: 54, fogEnd: 134 },
  { id: 'taverley', name: 'Taverley', minX: 52, maxX: 152, minZ: 509, maxZ: 641, biome: 'temperate', musicTrack: 'flute_salad', skyHex: '#84BEE8', fogStart: 56, fogEnd: 138 },
  { id: 'black_knights_fortress', name: "Black Knights' Fortress", minX: 212, maxX: 264, minZ: 430, maxZ: 492, biome: 'spooky', musicTrack: 'battle_fanfare', skyHex: '#5E6670', fogStart: 44, fogEnd: 112 },
  { id: 'goblin_village', name: 'Goblin Village', minX: 154, maxX: 202, minZ: 496, maxZ: 576, biome: 'temperate', musicTrack: 'flute_salad', skyHex: '#86BCE6', fogStart: 54, fogEnd: 136 },
  { id: 'ice_mountain', name: 'Ice Mountain & Dwarven Mine', minX: 196, maxX: 256, minZ: 496, maxZ: 588, biome: 'snow', musicTrack: 'medieval', skyHex: '#B6D0E6', fogStart: 50, fogEnd: 126 },
  { id: 'edgeville', name: 'Edgeville & Monastery', minX: 254, maxX: 356, minZ: 494, maxZ: 566, biome: 'temperate', musicTrack: 'medieval', skyHex: '#86B8E2', fogStart: 54, fogEnd: 134 },
  { id: 'cooks_guild', name: "Cooks' Guild", minX: 358, maxX: 374, minZ: 559, maxZ: 584, biome: 'temperate', musicTrack: 'medieval', skyHex: '#88BFE8', fogStart: 56, fogEnd: 140 },
  { id: 'barbarian_village', name: 'Barbarian Village (Gunnarsgrunn)', minX: 256, maxX: 356, minZ: 567, maxZ: 634, biome: 'temperate', musicTrack: 'barbarianism', skyHex: '#86B6DE', fogStart: 54, fogEnd: 134 },
];

export const barbarianEdgevilleRegion: RegionModule = {
  id: 'barbarian_edgeville',
  name: 'Barbarian Village, Edgeville, Ice Mountain, Burthorpe & Taverley',
  bounds: { minX: 14, maxX: 374, minZ: 384, maxZ: 638 },
  build: buildBarbarianEdgevilleRegion,
  npcSpawns: BARBARIAN_EDGEVILLE_NPC_SPAWNS,
  zones: BARBARIAN_EDGEVILLE_ZONES,
};
