// Multi-Plane (WORLD_SIZE x WORLD_SIZE x PLANES) 16x16 Flat-Array Zero-Alloc Spatial Hash
// + Bounded O(1) Hotspot Capped Sampling + O(1) Tile Occupancy Counter for 10,000-Player Scale.

import { PLANE_TILE_COUNT, PLANES, Plane, WORLD_SIZE } from '../shared/types.js';

export interface SpatialEntity {
  readonly id: number;
  plane: Plane;
  x: number;
  z: number;
}

export const SECTOR_SIZE = 16;
export const SECTOR_SHIFT = 4; // 16x16 tiles per sector
export const SECTORS_PER_AXIS = WORLD_SIZE >> SECTOR_SHIFT; // 64 for 1024x1024
export const SECTORS_PER_PLANE = SECTORS_PER_AXIS * SECTORS_PER_AXIS; // 4096
export const TOTAL_SECTORS = PLANES * SECTORS_PER_PLANE; // 12288

// Precomputed topic strings ("sec:<p>:<sx>:<sz>") for zero-alloc Bun pub/sub subscriptions
const SECTOR_TOPICS: string[] = new Array(TOTAL_SECTORS);
for (let p = 0; p < PLANES; p++) {
  for (let sz = 0; sz < SECTORS_PER_AXIS; sz++) {
    for (let sx = 0; sx < SECTORS_PER_AXIS; sx++) {
      const key = p * SECTORS_PER_PLANE + sz * SECTORS_PER_AXIS + sx;
      SECTOR_TOPICS[key] = `sec:${p}:${sx}:${sz}`;
    }
  }
}

export function getSectorKey(plane: number, x: number, z: number): number {
  const p = plane < 0 ? 0 : plane >= PLANES ? PLANES - 1 : plane;
  const sx = x < 0 ? 0 : x >= WORLD_SIZE ? SECTORS_PER_AXIS - 1 : x >> SECTOR_SHIFT;
  const sz = z < 0 ? 0 : z >= WORLD_SIZE ? SECTORS_PER_AXIS - 1 : z >> SECTOR_SHIFT;
  return p * SECTORS_PER_PLANE + sz * SECTORS_PER_AXIS + sx;
}

export function getSectorTopic(sectorKey: number): string {
  return SECTOR_TOPICS[sectorKey] ?? 'sec:0:0:0';
}

export function decodeSectorCenter(sectorKey: number): { plane: Plane; cx: number; cz: number } {
  const plane = Math.floor(sectorKey / SECTORS_PER_PLANE) as Plane;
  const rem = sectorKey - plane * SECTORS_PER_PLANE;
  const sz = Math.floor(rem / SECTORS_PER_AXIS);
  const sx = rem - sz * SECTORS_PER_AXIS;
  return {
    plane,
    cx: (sx << SECTOR_SHIFT) + (SECTOR_SIZE >> 1),
    cz: (sz << SECTOR_SHIFT) + (SECTOR_SIZE >> 1),
  };
}

export class SpatialHash<T extends SpatialEntity> {
  private readonly buckets: T[][];
  // Flat Int32Array indexed by entity.id storing (sectorIdx << 16) | slotIdx, or -1 if absent.
  // Avoids JS Map hashing overhead on 10,000+ moving entities per tick!
  private locById: Int32Array;
  private count = 0;

  constructor(initialIdCapacity = 32768) {
    this.buckets = new Array(TOTAL_SECTORS);
    for (let i = 0; i < TOTAL_SECTORS; i++) {
      this.buckets[i] = [];
    }
    this.locById = new Int32Array(initialIdCapacity);
    this.locById.fill(-1);
  }

  private ensureCapacity(id: number): void {
    if (id < this.locById.length) return;
    let nextLen = this.locById.length;
    while (nextLen <= id) nextLen <<= 1;
    const next = new Int32Array(nextLen);
    next.fill(-1);
    next.set(this.locById);
    this.locById = next;
  }

  insert(entity: T): void {
    const id = entity.id;
    this.ensureCapacity(id);
    if (this.locById[id] !== -1) {
      this.update(entity);
      return;
    }
    const cIdx = getSectorKey(entity.plane, entity.x, entity.z);
    const bucket = this.buckets[cIdx];
    const slot = bucket.length;
    bucket.push(entity);
    this.locById[id] = (cIdx << 16) | slot;
    this.count++;
  }

  remove(entityId: number): void {
    if (entityId < 0 || entityId >= this.locById.length) return;
    const packed = this.locById[entityId];
    if (packed === -1) return;
    const cIdx = packed >>> 16;
    const slot = packed & 0xffff;
    const bucket = this.buckets[cIdx];
    const lastIdx = bucket.length - 1;
    if (slot !== lastIdx) {
      const moved = bucket[lastIdx];
      bucket[slot] = moved;
      this.locById[moved.id] = (cIdx << 16) | slot;
    }
    bucket.pop();
    this.locById[entityId] = -1;
    this.count--;
  }

  update(entity: T): void {
    const id = entity.id;
    this.ensureCapacity(id);
    const nextChunk = getSectorKey(entity.plane, entity.x, entity.z);
    const packed = this.locById[id];
    if (packed === -1) {
      const bucket = this.buckets[nextChunk];
      const slot = bucket.length;
      bucket.push(entity);
      this.locById[id] = (nextChunk << 16) | slot;
      this.count++;
      return;
    }
    const prevChunk = packed >>> 16;
    if (prevChunk === nextChunk) return;

    // O(1) swap-remove from previous bucket
    const prevSlot = packed & 0xffff;
    const prevBucket = this.buckets[prevChunk];
    const lastIdx = prevBucket.length - 1;
    if (prevSlot !== lastIdx) {
      const moved = prevBucket[lastIdx];
      prevBucket[prevSlot] = moved;
      this.locById[moved.id] = (prevChunk << 16) | prevSlot;
    }
    prevBucket.pop();

    // O(1) push into new bucket
    const nextBucket = this.buckets[nextChunk];
    const nextSlot = nextBucket.length;
    nextBucket.push(entity);
    this.locById[id] = (nextChunk << 16) | nextSlot;
  }

  /**
   * Returns all entities on `plane` within Chebyshev distance <= `radius` of `(x, z)`.
   */
  queryRadius(plane: Plane, x: number, z: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const minCx = Math.max(0, (x - radius) >> SECTOR_SHIFT);
    const maxCx = Math.min(SECTORS_PER_AXIS - 1, (x + radius) >> SECTOR_SHIFT);
    const minCz = Math.max(0, (z - radius) >> SECTOR_SHIFT);
    const maxCz = Math.min(SECTORS_PER_AXIS - 1, (z + radius) >> SECTOR_SHIFT);
    const planeBase = plane * SECTORS_PER_PLANE;

    for (let cz = minCz; cz <= maxCz; cz++) {
      const rowBase = planeBase + cz * SECTORS_PER_AXIS;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.buckets[rowBase + cx];
        const len = bucket.length;
        for (let i = 0; i < len; i++) {
          const ent = bucket[i];
          const dx = ent.x - x;
          const dz = ent.z - z;
          if (dx >= -radius && dx <= radius && dz >= -radius && dz <= radius) {
            out.push(ent);
          }
        }
      }
    }
    return out;
  }

  /**
   * Bounded O(1) spatial query: stops immediately once `maxCount` matching entities are found.
   * Scans the center sector FIRST (closest entities prioritized!), then expands outward,
   * using an optional rotating offset so 10,000-entity hotspot buckets never cause O(K) scans!
   */
  queryRadiusCapped(
    plane: Plane,
    x: number,
    z: number,
    radius: number,
    maxCount: number,
    out: T[] = [],
    rotateSeed = 0
  ): T[] {
    out.length = 0;
    if (maxCount <= 0) return out;

    const minCx = Math.max(0, (x - radius) >> SECTOR_SHIFT);
    const maxCx = Math.min(SECTORS_PER_AXIS - 1, (x + radius) >> SECTOR_SHIFT);
    const minCz = Math.max(0, (z - radius) >> SECTOR_SHIFT);
    const maxCz = Math.min(SECTORS_PER_AXIS - 1, (z + radius) >> SECTOR_SHIFT);
    const centerCx = Math.max(0, Math.min(SECTORS_PER_AXIS - 1, x >> SECTOR_SHIFT));
    const centerCz = Math.max(0, Math.min(SECTORS_PER_AXIS - 1, z >> SECTOR_SHIFT));
    const planeBase = plane * SECTORS_PER_PLANE;

    // 1. Scan center sector first so entities closest to the viewer/sector center fill first
    const centerBucket = this.buckets[planeBase + centerCz * SECTORS_PER_AXIS + centerCx];
    const centerLen = centerBucket.length;
    if (centerLen > 0) {
      const start = centerLen > maxCount && rotateSeed > 0 ? rotateSeed % centerLen : 0;
      // Bounded inspection budget prevents pathological misses inside a giant bucket
      const inspectLimit = Math.min(centerLen, maxCount * 3);
      for (let step = 0; step < inspectLimit; step++) {
        const idx = start + step < centerLen ? start + step : start + step - centerLen;
        const ent = centerBucket[idx];
        const dx = ent.x - x;
        const dz = ent.z - z;
        if (dx >= -radius && dx <= radius && dz >= -radius && dz <= radius) {
          out.push(ent);
          if (out.length >= maxCount) return out;
        }
      }
    }

    // 2. Scan remaining buckets in Chebyshev window
    for (let cz = minCz; cz <= maxCz; cz++) {
      const rowBase = planeBase + cz * SECTORS_PER_AXIS;
      for (let cx = minCx; cx <= maxCx; cx++) {
        if (cx === centerCx && cz === centerCz) continue;
        const bucket = this.buckets[rowBase + cx];
        const len = bucket.length;
        if (len === 0) continue;
        const start = len > maxCount && rotateSeed > 0 ? rotateSeed % len : 0;
        const inspectLimit = Math.min(len, maxCount * 2);
        for (let step = 0; step < inspectLimit; step++) {
          const idx = start + step < len ? start + step : start + step - len;
          const ent = bucket[idx];
          const dx = ent.x - x;
          const dz = ent.z - z;
          if (dx >= -radius && dx <= radius && dz >= -radius && dz <= radius) {
            out.push(ent);
            if (out.length >= maxCount) return out;
          }
        }
      }
    }
    return out;
  }

  getBucket(sectorKey: number): readonly T[] {
    return this.buckets[sectorKey];
  }

  clear(): void {
    for (let i = 0; i < TOTAL_SECTORS; i++) {
      this.buckets[i].length = 0;
    }
    this.locById.fill(-1);
    this.count = 0;
  }

  get size(): number {
    return this.count;
  }

  static readonly CHUNK_TILES = SECTOR_SIZE;
}

/**
 * O(1) flat Uint16Array tile occupancy counter across all 3 planes (1024x1024x3 = 6 MB).
 * Lets wandering NPCs check `hasLivingPlayerAt(plane, x, z)` in a single memory load
 * even when 10,000 players stand on the same square!
 */
export class TileOccupancyCounter {
  private readonly counts = new Uint16Array(PLANES * PLANE_TILE_COUNT);

  private tileIndex(plane: Plane, x: number, z: number): number {
    if (plane < 0 || plane >= PLANES || x < 0 || x >= WORLD_SIZE || z < 0 || z >= WORLD_SIZE) {
      return -1;
    }
    return plane * PLANE_TILE_COUNT + z * WORLD_SIZE + x;
  }

  increment(plane: Plane, x: number, z: number): void {
    const idx = this.tileIndex(plane, x, z);
    if (idx >= 0 && this.counts[idx] < 65535) {
      this.counts[idx]++;
    }
  }

  decrement(plane: Plane, x: number, z: number): void {
    const idx = this.tileIndex(plane, x, z);
    if (idx >= 0 && this.counts[idx] > 0) {
      this.counts[idx]--;
    }
  }

  move(
    prevPlane: Plane,
    prevX: number,
    prevZ: number,
    nextPlane: Plane,
    nextX: number,
    nextZ: number
  ): void {
    if (prevPlane === nextPlane && prevX === nextX && prevZ === nextZ) return;
    this.decrement(prevPlane, prevX, prevZ);
    this.increment(nextPlane, nextX, nextZ);
  }

  hasAny(plane: Plane, x: number, z: number): boolean {
    const idx = this.tileIndex(plane, x, z);
    return idx >= 0 && this.counts[idx] > 0;
  }

  clear(): void {
    this.counts.fill(0);
  }
}
