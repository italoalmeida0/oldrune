// Deterministic 1024x1024x3 1:1.02 Isotropic Hand-Authored Authentic F2P Gielinor World Map
// Modularly assembled from native 1-tile pixel-exact terrain/roads/plazas (`shared/refTerrainMask.ts`)
// + all 11 hand-authored RegionModules (`shared/regions/*.ts`, 239+ composite buildings, 14 dungeons,
// 6 elemental Runecrafting altars, 800+ NPCs) + real OSRS tree canopy groves!
// Zero legacy procedural boxes (`populateWoodlandScatter` & `furnishAllUnderdressedBuildings` deleted!).
// Symmetric 32-Bit Collision Baker, Strict Corner-Clipping canStep(), and 16.16 Fixed-Point hasLineOfSight().

import {
  BridgeSpanDef,
  BuildingMeta,
  CAVERN_REGION_BOUNDS,
  CollisionFlag,
  FULL_WALK_BLOCK,
  PLANES,
  PLANE_TILE_COUNT,
  Plane,
  PlaneTransitionDef,
  RegionLabelDef,
  WORLD_SIZE,
  WallEdge,
  WallEdgeDef,
  WorldGroundSpawn,
  WorldObjectDef,
  ZoneDef,
} from './types.js';
import { REGION_MAP_LABELS, ZONES } from './continentLayout.js';
import { WorldBuilder } from './worldBuilder.js';
import {
  ALL_REGION_AGILITY_OBSTACLES,
  ALL_REGION_MODULES,
  ALL_REGION_NPC_SPAWNS,
} from './regions/index.js';

export { ZONES, REGION_MAP_LABELS };

export interface AgilityObstacleDef {
  id: string;
  course: 'lumbridge' | 'draynor';
  name: string;
  action: string;
  reqLevel: number;
  xp: number;
  ticks: number;
  startX: number;
  startZ: number;
  startPlane: Plane;
  endX: number;
  endZ: number;
  endPlane: Plane;
  isLapEnd?: boolean;
  canFail?: boolean;
}

export const AGILITY_OBSTACLES: readonly AgilityObstacleDef[] = ALL_REGION_AGILITY_OBSTACLES;

export const AGILITY_BY_ID: Record<string, AgilityObstacleDef> = Object.fromEntries(
  AGILITY_OBSTACLES.map((o) => [o.id, o])
);

export function getZoneAt(x: number, z: number): ZoneDef {
  for (const zone of ZONES) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone;
    }
  }
  return ZONES[ZONES.length - 1];
}

export const DEFAULT_WATER_SURFACE_Y = -0.18;

export interface WorldMapData {
  size: number;
  planes: number;
  heights: Float32Array; // (1025 * 1025) vertex heights
  waterHeights: Float32Array; // (1024 * 1024) Plane 0 per-tile water surface elevation (default -0.18m)
  underlays: Uint8Array; // (1024 * 1024 * 3)
  overlays: Uint8Array; // (1024 * 1024 * 3)
  overlayShapes: Uint8Array; // (1024 * 1024 * 3)
  overlayRotations: Uint8Array; // (1024 * 1024 * 3)
  buildingIds: Uint16Array; // (1024 * 1024 * 3)
  bridgeTiles: Uint8Array; // (1024 * 1024) Plane 0 canonical bridge deck mask (1 = bridge)
  collision: Uint32Array; // (1024 * 1024 * 3)
  buildings: BuildingMeta[];
  bridges: BridgeSpanDef[];
  walls: WallEdgeDef[];
  wallsById: Map<number, WallEdgeDef>;
  objects: WorldObjectDef[];
  objectsById: Map<number, WorldObjectDef>;
  transitions: PlaneTransitionDef[];
  groundSpawns: WorldGroundSpawn[];
  undergroundRects: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[];
  regionLabels: readonly RegionLabelDef[];
}

export function getTileIndex(plane: number, x: number, z: number): number {
  return plane * PLANE_TILE_COUNT + z * WORLD_SIZE + x;
}

export function getWaterSurfaceY(map: WorldMapData, x: number, z: number): number {
  const cx = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(x)));
  const cz = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(z)));
  return map.waterHeights ? map.waterHeights[cz * WORLD_SIZE + cx] : DEFAULT_WATER_SURFACE_Y;
}

export function getTerrainSlope(map: WorldMapData, x: number, z: number): number {
  const cx = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(x)));
  const cz = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(z)));
  const s = WORLD_SIZE + 1;
  const h00 = map.heights[cz * s + cx];
  const h10 = map.heights[cz * s + cx + 1];
  const h01 = map.heights[(cz + 1) * s + cx];
  const h11 = map.heights[(cz + 1) * s + cx + 1];
  return Math.max(h00, h10, h01, h11) - Math.min(h00, h10, h01, h11);
}

export function getTileHeight(map: WorldMapData, plane: number, x: number, z: number): number {
  const cx = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(x)));
  const cz = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(z)));
  const s = WORLD_SIZE + 1;
  const h00 = map.heights[cz * s + cx];
  const h10 = map.heights[cz * s + cx + 1];
  const h01 = map.heights[(cz + 1) * s + cx];
  const h11 = map.heights[(cz + 1) * s + cx + 1];
  const fx = Math.max(0, Math.min(1, x - cx));
  const fz = Math.max(0, Math.min(1, z - cz));
  const top = h00 + (h10 - h00) * fx;
  const bot = h01 + (h11 - h01) * fx;
  return top + (bot - top) * fz + plane * 2.8;
}

export function isWalkableTile(map: WorldMapData, plane: number, x: number, z: number): boolean {
  if (plane < 0 || plane >= PLANES || x < 0 || x >= WORLD_SIZE || z < 0 || z >= WORLD_SIZE) {
    return false;
  }
  return (map.collision[getTileIndex(plane, x, z)] & FULL_WALK_BLOCK) === 0;
}

export function canStep(
  map: WorldMapData,
  plane: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  if (Math.abs(dx) > 1 || Math.abs(dz) > 1 || (dx === 0 && dz === 0)) return false;
  if (x2 < 0 || x2 >= WORLD_SIZE || z2 < 0 || z2 >= WORLD_SIZE) return false;
  const grid = map.collision;
  const base = plane * PLANE_TILE_COUNT;
  const fSrc = grid[base + z1 * WORLD_SIZE + x1];
  const fDst = grid[base + z2 * WORLD_SIZE + x2];
  if (fDst & FULL_WALK_BLOCK) return false;

  if (dx === -1 && dz === 0) return !(fSrc & CollisionFlag.WALL_WEST) && !(fDst & CollisionFlag.WALL_EAST);
  if (dx === 1 && dz === 0) return !(fSrc & CollisionFlag.WALL_EAST) && !(fDst & CollisionFlag.WALL_WEST);
  if (dx === 0 && dz === -1) return !(fSrc & CollisionFlag.WALL_NORTH) && !(fDst & CollisionFlag.WALL_SOUTH);
  if (dx === 0 && dz === 1) return !(fSrc & CollisionFlag.WALL_SOUTH) && !(fDst & CollisionFlag.WALL_NORTH);

  if (!canStep(map, plane, x1, z1, x1 + dx, z1)) return false;
  if (!canStep(map, plane, x1, z1, x1, z1 + dz)) return false;
  if (!canStep(map, plane, x1 + dx, z1, x2, z2)) return false;
  if (!canStep(map, plane, x1, z1 + dz, x2, z2)) return false;
  return true;
}

export function canNpcStep(
  map: WorldMapData,
  plane: number,
  x: number,
  z: number,
  dx: number,
  dz: number,
  size: number
): boolean {
  for (let ox = 0; ox < size; ox++) {
    for (let oz = 0; oz < size; oz++) {
      const tx = x + ox;
      const tz = z - oz;
      if (!canStep(map, plane, tx, tz, tx + dx, tz + dz)) return false;
    }
  }
  return true;
}

const SCALE = 0x10000;
const HALF = 0x08000;

export function hasLineOfSight(
  map: WorldMapData,
  plane: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number
): boolean {
  if (x0 === x1 && z0 === z1) return true;
  if (x0 < 0 || x0 >= WORLD_SIZE || z0 < 0 || z0 >= WORLD_SIZE) return false;
  if (x1 < 0 || x1 >= WORLD_SIZE || z1 < 0 || z1 >= WORLD_SIZE) return false;

  const grid = map.collision;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const absDx = Math.abs(dx);
  const absDz = Math.abs(dz);
  const base = plane * PLANE_TILE_COUNT;

  const xWallExit = dx > 0 ? CollisionFlag.WALL_EAST_PROJ : CollisionFlag.WALL_WEST_PROJ;
  const xWallEnter = dx > 0 ? CollisionFlag.WALL_WEST_PROJ : CollisionFlag.WALL_EAST_PROJ;
  const zWallExit = dz > 0 ? CollisionFlag.WALL_SOUTH_PROJ : CollisionFlag.WALL_NORTH_PROJ;
  const zWallEnter = dz > 0 ? CollisionFlag.WALL_NORTH_PROJ : CollisionFlag.WALL_SOUTH_PROJ;

  if (absDx >= absDz) {
    const stepX = dx > 0 ? 1 : -1;
    const slopeZ = Math.trunc((dz * SCALE) / absDx);
    let zFp = z0 * SCALE + HALF;
    if (dz < 0) zFp -= 1;

    let cx = x0;
    let cz = z0;
    while (cx !== x1) {
      const nextX = cx + stepX;
      if (grid[base + cz * WORLD_SIZE + cx] & xWallExit) return false;
      const fNextX = grid[base + cz * WORLD_SIZE + nextX];
      if (fNextX & (CollisionFlag.PROJECTILE_BLOCK | xWallEnter)) return false;

      zFp += slopeZ;
      const nextZ = zFp >> 16;
      if (nextZ !== cz) {
        if (grid[base + cz * WORLD_SIZE + nextX] & zWallExit) return false;
        const fNextXZ = grid[base + nextZ * WORLD_SIZE + nextX];
        if (fNextXZ & (CollisionFlag.PROJECTILE_BLOCK | zWallEnter)) return false;
        cz = nextZ;
      }
      cx = nextX;
    }
  } else {
    const stepZ = dz > 0 ? 1 : -1;
    const slopeX = Math.trunc((dx * SCALE) / absDz);
    let xFp = x0 * SCALE + HALF;
    if (dx < 0) xFp -= 1;

    let cx = x0;
    let cz = z0;
    while (cz !== z1) {
      const nextZ = cz + stepZ;
      if (grid[base + cz * WORLD_SIZE + cx] & zWallExit) return false;
      const fNextZ = grid[base + nextZ * WORLD_SIZE + cx];
      if (fNextZ & (CollisionFlag.PROJECTILE_BLOCK | zWallEnter)) return false;

      xFp += slopeX;
      const nextX = xFp >> 16;
      if (nextX !== cx) {
        if (grid[base + nextZ * WORLD_SIZE + cx] & xWallExit) return false;
        const fNextXZ = grid[base + nextZ * WORLD_SIZE + nextX];
        if (fNextXZ & (CollisionFlag.PROJECTILE_BLOCK | xWallEnter)) return false;
        cx = nextX;
      }
      cz = nextZ;
    }
  }
  return true;
}

export function applyWallCollision(
  collision: Uint32Array,
  plane: number,
  x: number,
  z: number,
  edge: WallEdge,
  blocksMove: boolean,
  blocksProj: boolean,
  add: boolean
): void {
  const setFlag = (tx: number, tz: number, mask: number) => {
    if (tx < 0 || tx >= WORLD_SIZE || tz < 0 || tz >= WORLD_SIZE) return;
    const idx = getTileIndex(plane, tx, tz);
    if (add) collision[idx] |= mask;
    else collision[idx] &= ~mask;
  };
  if (edge === 'NW_DIAG' || edge === 'NE_DIAG') {
    let diagMask = 0;
    if (blocksMove) diagMask |= CollisionFlag.OBJECT_SOLID;
    if (blocksProj) diagMask |= CollisionFlag.PROJECTILE_BLOCK;
    if (diagMask !== 0) setFlag(x, z, diagMask);
    return;
  }
  let m1 = 0;
  let m2 = 0;
  let ox = x;
  let oz = z;
  if (edge === 'N') {
    if (blocksMove) { m1 |= CollisionFlag.WALL_NORTH; m2 |= CollisionFlag.WALL_SOUTH; }
    if (blocksProj) { m1 |= CollisionFlag.WALL_NORTH_PROJ; m2 |= CollisionFlag.WALL_SOUTH_PROJ; }
    oz = z - 1;
  } else if (edge === 'S') {
    if (blocksMove) { m1 |= CollisionFlag.WALL_SOUTH; m2 |= CollisionFlag.WALL_NORTH; }
    if (blocksProj) { m1 |= CollisionFlag.WALL_SOUTH_PROJ; m2 |= CollisionFlag.WALL_NORTH_PROJ; }
    oz = z + 1;
  } else if (edge === 'E') {
    if (blocksMove) { m1 |= CollisionFlag.WALL_EAST; m2 |= CollisionFlag.WALL_WEST; }
    if (blocksProj) { m1 |= CollisionFlag.WALL_EAST_PROJ; m2 |= CollisionFlag.WALL_WEST_PROJ; }
    ox = x + 1;
  } else {
    if (blocksMove) { m1 |= CollisionFlag.WALL_WEST; m2 |= CollisionFlag.WALL_EAST; }
    if (blocksProj) { m1 |= CollisionFlag.WALL_WEST_PROJ; m2 |= CollisionFlag.WALL_EAST_PROJ; }
    ox = x - 1;
  }
  setFlag(x, z, m1);
  setFlag(ox, oz, m2);
}

export function applyDoorState(map: WorldMapData, wall: WallEdgeDef, open: boolean): void {
  applyWallCollision(
    map.collision,
    wall.plane,
    wall.x,
    wall.z,
    wall.edge,
    wall.blocksMovement,
    wall.blocksProjectiles,
    !open
  );
}

export function setTileFire(map: WorldMapData, plane: number, x: number, z: number, active: boolean): void {
  const idx = getTileIndex(plane, x, z);
  if (active) map.collision[idx] |= CollisionFlag.FIRE_OCCUPIED;
  else map.collision[idx] &= ~CollisionFlag.FIRE_OCCUPIED;
}

/**
 * Builds the complete deterministic 1024x1024x3 authentic F2P Gielinor world:
 *   1. Native 1-tile pixel-exact coastlines, water, moats, rivers, lava, biomes & curved roads/plazas
 *   2. All 11 hand-authored `shared/regions/*.ts` RegionModules (239+ composite buildings, 14 dungeons, 6 RC altars)
 *   3. Real OSRS clustered tree groves strictly from reference canopy pixels (skipping buildings/roads/walls/NPCs)
 */
export function buildWorldMap(): WorldMapData {
  const wb = new WorldBuilder();

  // 1. Pixel-exact 1:1.02 reference base terrain + curved 2-3 tile dirt paths & cobblestone plazas
  wb.applyReferenceBaseTerrain(CAVERN_REGION_BOUNDS.minX);

  // 2. Run all 11 hand-authored RegionModules in deterministic order
  for (const region of ALL_REGION_MODULES) {
    region.build(wb);
  }

  // 3. Deterministic Wave 7+ Finalization: prune submerged water-walls, seal solid tower footings,
  //    detect & register all bridges, bake sunken riverbeds + rolling 3D terrain relief + arched
  //    bridges, and populate 2,500+ real OSRS forests!
  const npcTileSet = new Set<number>();
  for (const sp of ALL_REGION_NPC_SPAWNS) {
    npcTileSet.add(getTileIndex(sp.plane, sp.x, sp.z));
  }
  wb.finalizeWorld(CAVERN_REGION_BOUNDS.minX, npcTileSet);

  return wb.toWorldMapData(REGION_MAP_LABELS);
}
