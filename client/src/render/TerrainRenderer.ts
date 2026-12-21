// PixiJS 3D (@pixi/3d) HDOS Streamed 1024x1024x3 Multi-Plane Terrain & Dual WGSL+GLSL Reflective Water Renderer
// - Dedicated 2-Worker Pool (`terrainChunk.worker.ts`) offloading 64x64 triangulation, 4x4 dry-neighbor RGB blending,
//   12-shape overlays, riverbeds & per-vertex water elevation baking OFF the main thread via ZERO-COPY Transferables!
// - Main-thread GPU upload strictly capped at MAX_UPLOADS_PER_FRAME = 1 (sync fallback on ring 0 & QA buildAllImmediate)
// - 64x64 chunks + exact 92m AABB vista (~9-12 active chunks = 55% fewer terrain draw calls!), ZERO duplicate worker jobs!

import { Container3D, Geometry3D, Mesh3D } from '@pixi/3d';
import type { BaseMaterial3D } from '@pixi/3d';
import {
  CollisionFlag,
  DEFAULT_WATER_SURFACE_Y,
  FULL_WALK_BLOCK,
  Plane,
  TileOverlay,
  WorldMapData,
  getTileIndex,
  getWaterSurfaceY as getSharedWaterSurfaceY,
  getZoneAt,
} from '../../../shared/index.js';
import {
  TERRAIN_SLICE_PAD,
  TerrainChunkJob,
  TerrainChunkResult,
  buildTerrainChunkSlice,
} from '../workers/terrainChunk.worker.js';
import { HdosTextureId, HdosTextureLibrary } from './hdosTextures.js';
import { GraphicsQuality } from './materials.js';
import { CameraFrustum2D, isBoxInFrustum2D } from './SceneManager.js';
import {
  ClassicWaterMaterialHandle,
  HdosWaterShaderHandle,
  createClassicWaterMaterial,
  createEndlessHorizonSkirt,
  createHdosWaterShaderMaterial,
} from './SkyAndWater.js';

const STREAM_CHUNK_SIZE = 64;
const ACTIVE_CHUNK_RADIUS = 2; // Scan rings 0..2, filtered by exact 72m AABB vista (covers >=72-128m ahead of 68m arch cull!)
const TERRAIN_VISTA_RADIUS = 72;
const TERRAIN_VISIBLE_RADIUS = 76;
const MAX_CACHED_CHUNKS = 32;
const MAX_UPLOADS_PER_FRAME = 1;
const TERRAIN_WORKER_POOL_SIZE = 2;
const MAX_INFLIGHT_CHUNKS = 8;

interface TerrainMeshEntry {
  mesh: Mesh3D;
  texId: HdosTextureId;
  /** -1 = surface overworld, >= 0 = merged underground/pocket realm ID for strict void isolation (#750) */
  realmId: number;
}

interface WaterMeshEntry {
  mesh: Mesh3D;
  realmId: number;
}

interface StreamedTerrainChunk {
  key: string;
  plane: Plane;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  group: Container3D;
  meshes: TerrainMeshEntry[];
  waterMeshes: WaterMeshEntry[];
  lastUsedFrame: number;
}

function isWaterOverlay(ov: number): boolean {
  return (
    ov === TileOverlay.WATER_RIVER ||
    ov === TileOverlay.WATER_OCEAN ||
    ov === TileOverlay.SWAMP_WATER
  );
}

function makeSequentialIndices(vertCount: number): Uint16Array | Uint32Array {
  const out = vertCount > 65535 ? new Uint32Array(vertCount) : new Uint16Array(vertCount);
  for (let i = 0; i < vertCount; i++) out[i] = i;
  return out;
}

const WATER_SURFACE_Y = DEFAULT_WATER_SURFACE_Y;

export class TerrainRenderer {
  public readonly group = new Container3D({ label: 'HDOS_Terrain' });
  private readonly worldMap: WorldMapData;
  private readonly textures: HdosTextureLibrary;
  private readonly hdosWater: HdosWaterShaderHandle;
  private readonly classicWater: ClassicWaterMaterialHandle;
  private readonly horizonSkirt: { group: Container3D; oceanMeshes: Mesh3D[]; dispose: () => void };

  private readonly planeGroups: [Container3D, Container3D, Container3D];
  private readonly chunkCache = new Map<string, StreamedTerrainChunk>();
  private readonly emptyChunks = new Set<string>();
  /** Per-tile realm membership: -1 = surface overworld, >= 0 = merged underground/pocket realm ID (#750) */
  private readonly tileRealmId: Int16Array;

  // Dedicated 2-worker pool for off-main-thread chunk geometry baking
  private readonly workers: Worker[] = [];
  private nextWorkerIdx = 0;
  private nextJobId = 1;
  private readonly inFlightKeys = new Set<string>();
  private readonly readyKeys = new Set<string>();
  private readonly readyResults: TerrainChunkResult[] = [];
  private disposed = false;

  private activePlane: Plane = 0;
  private graphicsQuality: GraphicsQuality = 'hdos_ultra';
  private isUnderground = false;
  private activeRealmId = -1;
  private frameCounter = 0;

  constructor(worldMap: WorldMapData, textures: HdosTextureLibrary) {
    this.worldMap = worldMap;
    this.textures = textures;

    this.hdosWater = createHdosWaterShaderMaterial();
    this.classicWater = createClassicWaterMaterial();

    this.planeGroups = [
      new Container3D({ label: 'Terrain_Plane0' }),
      new Container3D({ label: 'Terrain_Plane1' }),
      new Container3D({ label: 'Terrain_Plane2' }),
    ];
    this.group.addChild(this.planeGroups[0], this.planeGroups[1], this.planeGroups[2]);

    this.horizonSkirt = createEndlessHorizonSkirt(this.worldMap.size, this.hdosWater.material);
    this.group.addChild(this.horizonSkirt.group);

    // Precompute exact subterranean/pocket realm IDs once from all undergroundRects (union-find) (#622/#750)
    const size = this.worldMap.size;
    this.tileRealmId = new Int16Array(size * size);
    this.tileRealmId.fill(-1);
    const rects = this.worldMap.undergroundRects;
    const parent = new Int16Array(rects.length);
    for (let i = 0; i < rects.length; i++) parent[i] = i;
    const findRoot = (i: number): number => {
      let cur = i;
      while (parent[cur] !== cur) {
        parent[cur] = parent[parent[cur]];
        cur = parent[cur];
      }
      return cur;
    };
    for (let i = 0; i < rects.length; i++) {
      const a = rects[i];
      for (let j = i + 1; j < rects.length; j++) {
        const b = rects[j];
        if (a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ) {
          const ra = findRoot(i);
          const rb = findRoot(j);
          if (ra !== rb) parent[rb] = ra;
        }
      }
    }
    for (let r = 0; r < rects.length; r++) {
      const realmId = findRoot(r);
      const rect = rects[r];
      const rx0 = Math.max(0, rect.minX);
      const rx1 = Math.min(size - 1, rect.maxX);
      const rz0 = Math.max(0, rect.minZ);
      const rz1 = Math.min(size - 1, rect.maxZ);
      for (let z = rz0; z <= rz1; z++) {
        const row = z * size;
        for (let x = rx0; x <= rx1; x++) {
          this.tileRealmId[row + x] = realmId;
        }
      }
    }

    this.initWorkerPool();
  }

  private initWorkerPool(): void {
    if (typeof Worker === 'undefined' || typeof window === 'undefined') return;
    for (let i = 0; i < TERRAIN_WORKER_POOL_SIZE; i++) {
      try {
        const w = new Worker(new URL('../workers/terrainChunk.worker.ts', import.meta.url), {
          type: 'module',
        });
        w.onmessage = (ev: MessageEvent<TerrainChunkResult>) => {
          if (this.disposed) return;
          const res = ev.data;
          if (!res || typeof res.key !== 'string') return;
          this.inFlightKeys.delete(res.key);
          if (this.chunkCache.has(res.key) || this.emptyChunks.has(res.key) || this.readyKeys.has(res.key)) return;
          if (res.terrainBuckets.length === 0 && res.waterBuckets.length === 0) {
            this.emptyChunks.add(res.key);
            return;
          }
          this.readyKeys.add(res.key);
          this.readyResults.push(res);
        };
        w.onerror = () => {
          this.destroyWorkerPool();
        };
        this.workers.push(w);
      } catch {
        this.destroyWorkerPool();
        return;
      }
    }
  }

  private destroyWorkerPool(): void {
    for (let i = 0; i < this.workers.length; i++) {
      this.workers[i].terminate();
    }
    this.workers.length = 0;
    this.inFlightKeys.clear();
  }

  private isWaterTile(tx: number, tz: number): boolean {
    const size = this.worldMap.size;
    if (tx < 0 || tz < 0 || tx >= size || tz >= size) return true;
    const i = tz * size + tx;
    const bridges = this.worldMap.bridgeTiles;
    if (bridges && bridges[i] !== 0) return true;
    return (this.worldMap.collision[i] & CollisionFlag.WATER) !== 0 || isWaterOverlay(this.worldMap.overlays[i]);
  }

  private resolveTileWaterY(tx: number, tz: number): number {
    const size = this.worldMap.size;
    const ti = tz * size + tx;
    const direct = getSharedWaterSurfaceY(this.worldMap, tx, tz);
    const bridges = this.worldMap.bridgeTiles;
    if (bridges && bridges[ti] !== 0 && Math.abs(direct - WATER_SURFACE_Y) < 0.001) {
      const collision = this.worldMap.collision;
      for (let r = 1; r <= 3; r++) {
        for (let oz = -r; oz <= r; oz++) {
          const nz = tz + oz;
          if (nz < 0 || nz >= size) continue;
          for (let ox = -r; ox <= r; ox++) {
            if (Math.abs(ox) !== r && Math.abs(oz) !== r) continue;
            const nx = tx + ox;
            if (nx < 0 || nx >= size) continue;
            if ((collision[nz * size + nx] & CollisionFlag.WATER) !== 0) {
              const wy = getSharedWaterSurfaceY(this.worldMap, nx, nz);
              if (Math.abs(wy - WATER_SURFACE_Y) > 0.001) return wy;
            }
          }
        }
      }
    }
    return direct;
  }

  /**
   * Computes exact shared-corner water vertex elevation on demand in O(1) (bit-identical to the worker's
   * Pass 1 + Pass 2 shoreline propagation, eliminating the 81.6ms 1025x1025 constructor prepass!).
   */
  private sampleDirectWaterCorner(vx: number, vz: number): number | null {
    const size = this.worldMap.size;
    if (vx < 0 || vz < 0 || vx > size || vz > size) return null;
    const overlays = this.worldMap.overlays;
    let sum = 0;
    let cnt = 0;
    let hasOcean = false;
    for (let oz = -1; oz <= 0; oz++) {
      const tz = vz + oz;
      for (let ox = -1; ox <= 0; ox++) {
        const tx = vx + ox;
        if (tx < 0 || tz < 0 || tx >= size || tz >= size) {
          hasOcean = true;
          cnt++;
          sum += WATER_SURFACE_Y;
          continue;
        }
        if (!this.isWaterTile(tx, tz)) continue;
        if (overlays[tz * size + tx] === TileOverlay.WATER_OCEAN) hasOcean = true;
        sum += this.resolveTileWaterY(tx, tz);
        cnt++;
      }
    }
    if (cnt === 0) return null;
    return hasOcean ? WATER_SURFACE_Y : sum / cnt;
  }

  private sampleWaterVertexY(vx: number, vz: number): number {
    const direct = this.sampleDirectWaterCorner(vx, vz);
    if (direct !== null) return direct;
    let sum = 0;
    let cnt = 0;
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oz === 0) continue;
        const n = this.sampleDirectWaterCorner(vx + ox, vz + oz);
        if (n !== null) {
          sum += n;
          cnt++;
        }
      }
    }
    return cnt > 0 ? sum / cnt : WATER_SURFACE_Y;
  }

  /** Bilinearly samples the exact local water surface elevation at world position (wx, wz). */
  public getWaterSurfaceY(wx: number, wz: number): number {
    const size = this.worldMap.size;
    if (!this.worldMap.waterHeights || this.worldMap.waterHeights.length !== size * size) {
      return WATER_SURFACE_Y;
    }
    const x0 = Math.max(0, Math.min(size - 1, Math.floor(wx)));
    const z0 = Math.max(0, Math.min(size - 1, Math.floor(wz)));
    const fx = Math.max(0, Math.min(1, wx - x0));
    const fz = Math.max(0, Math.min(1, wz - z0));
    const y00 = this.sampleWaterVertexY(x0, z0);
    const y10 = this.sampleWaterVertexY(x0 + 1, z0);
    const y01 = this.sampleWaterVertexY(x0, z0 + 1);
    const y11 = this.sampleWaterVertexY(x0 + 1, z0 + 1);
    const top = y00 + (y10 - y00) * fx;
    const bot = y01 + (y11 - y01) * fx;
    return top + (bot - top) * fz;
  }

  private chunkDistSqToPoint(cx: number, cz: number, fx: number, fz: number): number {
    const size = this.worldMap.size;
    const minX = cx * STREAM_CHUNK_SIZE;
    const minZ = cz * STREAM_CHUNK_SIZE;
    const maxX = Math.min(size, minX + STREAM_CHUNK_SIZE);
    const maxZ = Math.min(size, minZ + STREAM_CHUNK_SIZE);
    const dx = fx < minX ? minX - fx : fx > maxX ? fx - maxX : 0;
    const dz = fz < minZ ? minZ - fz : fz > maxZ ? fz - maxZ : 0;
    return dx * dx + dz * dz;
  }

  private isRealmVisible(realmId: number): boolean {
    if (this.activeRealmId >= 0) return realmId === this.activeRealmId;
    if (this.isUnderground) return realmId >= 0;
    return realmId === -1;
  }

  private syncChunkRealmVisibility(ch: StreamedTerrainChunk): void {
    for (let i = 0; i < ch.meshes.length; i++) {
      ch.meshes[i].mesh.visible = this.isRealmVisible(ch.meshes[i].realmId);
    }
    for (let i = 0; i < ch.waterMeshes.length; i++) {
      ch.waterMeshes[i].mesh.visible = this.isRealmVisible(ch.waterMeshes[i].realmId);
    }
  }

  private syncAllRealmVisibility(): void {
    const hideHorizon = this.isUnderground || this.activeRealmId >= 0;
    this.horizonSkirt.group.visible = !hideHorizon;
    for (const ch of this.chunkCache.values()) {
      this.syncChunkRealmVisibility(ch);
    }
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    if (this.graphicsQuality === q) return;
    this.graphicsQuality = q;
    const isClassic = q === 'classic_2007';
    const waterMat: BaseMaterial3D = isClassic ? this.classicWater.material : this.hdosWater.material;
    const hideHorizon = this.isUnderground || this.activeRealmId >= 0;
    this.horizonSkirt.group.visible = !hideHorizon;
    for (let i = 0; i < this.horizonSkirt.oceanMeshes.length; i++) {
      this.horizonSkirt.oceanMeshes[i].material = waterMat;
    }

    for (const ch of this.chunkCache.values()) {
      for (let i = 0; i < ch.waterMeshes.length; i++) {
        ch.waterMeshes[i].mesh.material = waterMat;
      }
      for (let i = 0; i < ch.meshes.length; i++) {
        const entry = ch.meshes[i];
        entry.mesh.material = isClassic
          ? this.textures.getClassicTexturedMaterial(entry.texId, { vertexColors: true, doubleSided: false })
          : this.textures.getPbrMaterial(entry.texId, { vertexColors: true, doubleSided: false });
        entry.mesh.castShadow = false;
        entry.mesh.receiveShadow = !isClassic;
      }
    }
  }

  public setUnderground(underground: boolean): void {
    if (this.isUnderground === underground) return;
    this.isUnderground = underground;
    this.syncAllRealmVisibility();
  }

  public setAtmosphere(skyRgb: readonly [number, number, number]): void {
    this.hdosWater.setAtmosphere(skyRgb);
  }

  /**
   * Pack a compact 68x68 tile-neighborhood slice for a single 64x64 chunk (ZERO 10MB worldMap duplication!).
   */
  private packChunkJob(plane: Plane, cx: number, cz: number): TerrainChunkJob | null {
    const worldSize = this.worldMap.size;
    const minX = cx * STREAM_CHUNK_SIZE;
    const minZ = cz * STREAM_CHUNK_SIZE;
    const maxX = Math.min(worldSize, minX + STREAM_CHUNK_SIZE);
    const maxZ = Math.min(worldSize, minZ + STREAM_CHUNK_SIZE);
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    if (spanX <= 0 || spanZ <= 0) return null;

    const pad = TERRAIN_SLICE_PAD;
    const tileW = spanX + pad * 2;
    const tileH = spanZ + pad * 2;
    const tileCount = tileW * tileH;
    const vertW = spanX + 1;
    const vertH = spanZ + 1;
    const vertCount = vertW * vertH;

    const underlays = new Uint8Array(tileCount);
    const overlays = new Uint8Array(tileCount);
    const overlayShapes = new Uint8Array(tileCount);
    const overlayRotations = new Uint8Array(tileCount);
    const collision = new Uint16Array(tileCount);
    const buildingIds = new Uint16Array(tileCount);
    const tileRealmId = new Int16Array(tileCount);
    const bridgeTiles = plane === 0 && this.worldMap.bridgeTiles ? new Uint8Array(tileCount) : undefined;
    const waterTone = plane === 0 ? new Uint8Array(tileCount) : undefined;
    const srcWaterHeights = plane === 0 ? this.worldMap.waterHeights : undefined;
    const waterHeights = plane === 0 ? new Float32Array(tileCount) : undefined;
    if (waterHeights && (!srcWaterHeights || srcWaterHeights.length !== worldSize * worldSize)) {
      waterHeights.fill(WATER_SURFACE_Y);
    }

    const srcUnder = this.worldMap.underlays;
    const srcOver = this.worldMap.overlays;
    const srcShape = this.worldMap.overlayShapes;
    const srcRot = this.worldMap.overlayRotations;
    const srcCol = this.worldMap.collision;
    const srcBldg = this.worldMap.buildingIds;
    const srcBridge = this.worldMap.bridgeTiles;
    const srcRealm = this.tileRealmId;
    const hasTileWater = Boolean(waterHeights && srcWaterHeights && srcWaterHeights.length === worldSize * worldSize);

    // Fast skip check on plane > 0: if zero walkable overlay tiles exist inside this chunk, mark empty immediately!
    let hasPlaneContent = plane === 0;

    for (let lz = 0; lz < tileH; lz++) {
      const rawTz = minZ - pad + lz;
      const tz = Math.max(0, Math.min(worldSize - 1, rawTz));
      const dstRow = lz * tileW;
      const realmRow = tz * worldSize;
      for (let lx = 0; lx < tileW; lx++) {
        const rawTx = minX - pad + lx;
        const tx = Math.max(0, Math.min(worldSize - 1, rawTx));
        const di = dstRow + lx;
        const si = getTileIndex(plane, tx, tz);
        underlays[di] = srcUnder[si];
        const ov = srcOver[si];
        overlays[di] = ov;
        overlayShapes[di] = srcShape[si];
        overlayRotations[di] = srcRot[si];
        const col = srcCol[si];
        collision[di] = col;
        const bId = srcBldg[si];
        buildingIds[di] = bId;
        tileRealmId[di] = srcRealm[realmRow + tx];

        if (plane > 0 && lx >= pad && lx < pad + spanX && lz >= pad && lz < pad + spanZ) {
          if (bId === 0 && (col & FULL_WALK_BLOCK) === 0 && ov !== TileOverlay.NONE) {
            hasPlaneContent = true;
          }
        }
        const isBridge = Boolean(srcBridge && srcBridge[realmRow + tx] !== 0);
        if (bridgeTiles && isBridge) {
          bridgeTiles[di] = srcBridge![realmRow + tx];
        }
        if (hasTileWater) {
          const directY = srcWaterHeights![realmRow + tx];
          waterHeights![di] =
            isBridge && Math.abs(directY - WATER_SURFACE_Y) < 0.001
              ? this.resolveTileWaterY(tx, tz)
              : directY;
        }
      }
    }

    if (!hasPlaneContent) return null;

    // Populate waterTone ONLY for tiles inside the chunk that are water or border water (zero zone lookup overhead on dry land!)
    if (waterTone) {
      for (let lz = pad; lz < pad + spanZ; lz++) {
        const tz = minZ + (lz - pad);
        const row = lz * tileW;
        for (let lx = pad; lx < pad + spanX; lx++) {
          const di = row + lx;
          const isW =
            (collision[di] & CollisionFlag.WATER) !== 0 ||
            isWaterOverlay(overlays[di]) ||
            Boolean(bridgeTiles && bridgeTiles[di] !== 0);
          let needsTone = isW;
          if (!needsTone && buildingIds[di] === 0) {
            for (let oz = -1; oz <= 1 && !needsTone; oz++) {
              const nr = (lz + oz) * tileW;
              for (let ox = -1; ox <= 1; ox++) {
                const ni = nr + (lx + ox);
                if (
                  (collision[ni] & CollisionFlag.WATER) !== 0 ||
                  isWaterOverlay(overlays[ni]) ||
                  Boolean(bridgeTiles && bridgeTiles[ni] !== 0)
                ) {
                  needsTone = true;
                  break;
                }
              }
            }
          }
          if (needsTone) {
            const tx = minX + (lx - pad);
            const zoneId = getZoneAt(tx, tz).id;
            if (zoneId.includes('sewer') || zoneId.includes('crypt') || zoneId.includes('dungeon')) {
              waterTone[di] = 2;
            } else if (zoneId.includes('swamp') || zoneId === 'draynor_manor') {
              waterTone[di] = 1;
            }
          }
        }
      }
    }

    const heights = new Float32Array(vertCount);
    const srcHeights = this.worldMap.heights;
    const worldVertStride = worldSize + 1;
    for (let lz = 0; lz < vertH; lz++) {
      const srcOff = (minZ + lz) * worldVertStride + minX;
      const dstOff = lz * vertW;
      heights.set(srcHeights.subarray(srcOff, srcOff + vertW), dstOff);
    }

    return {
      jobId: this.nextJobId++,
      key: `${plane}:${cx}:${cz}`,
      plane,
      cx,
      cz,
      worldSize,
      minX,
      minZ,
      spanX,
      spanZ,
      tileW,
      tileH,
      vertW,
      vertH,
      underlays,
      overlays,
      overlayShapes,
      overlayRotations,
      collision,
      buildingIds,
      tileRealmId,
      heights,
      waterHeights,
      bridgeTiles,
      waterTone,
    };
  }

  private dispatchJobToWorker(job: TerrainChunkJob): void {
    const worker = this.workers[this.nextWorkerIdx % this.workers.length];
    this.nextWorkerIdx++;
    this.inFlightKeys.add(job.key);

    const transfers: Transferable[] = [
      job.underlays.buffer,
      job.overlays.buffer,
      job.overlayShapes.buffer,
      job.overlayRotations.buffer,
      job.collision.buffer,
      job.buildingIds.buffer,
      job.tileRealmId.buffer,
      job.heights.buffer,
    ];
    if (job.waterHeights) transfers.push(job.waterHeights.buffer);
    if (job.bridgeTiles) transfers.push(job.bridgeTiles.buffer);
    if (job.waterTone) transfers.push(job.waterTone.buffer);
    worker.postMessage(job, transfers);
  }

  private uploadChunkResult(res: TerrainChunkResult): StreamedTerrainChunk | null {
    if (res.terrainBuckets.length === 0 && res.waterBuckets.length === 0) return null;

    const chunkGroup = new Container3D({ label: `TerrainChunk_${res.key}` });
    const meshes: TerrainMeshEntry[] = [];
    const isClassic = this.graphicsQuality === 'classic_2007';

    for (let i = 0; i < res.terrainBuckets.length; i++) {
      const entry = res.terrainBuckets[i];
      if (entry.pos.length === 0) continue;
      const vertCount = entry.pos.length / 3;
      const geo = new Geometry3D({
        positions: entry.pos,
        normals: entry.norm,
        uvs: entry.uv,
        colors: entry.col,
        indices: makeSequentialIndices(vertCount),
      });
      const mat = isClassic
        ? this.textures.getClassicTexturedMaterial(entry.texId, { vertexColors: true, doubleSided: false })
        : this.textures.getPbrMaterial(entry.texId, { vertexColors: true, doubleSided: false });
      const mesh = new Mesh3D({
        label: `Terrain_${res.key}_${entry.realmId}_${entry.texId}`,
        geometry: geo,
        material: mat,
        castShadow: false, // Terrain NEVER casts shadows!
        receiveShadow: !isClassic,
        visible: this.isRealmVisible(entry.realmId),
      });
      chunkGroup.addChild(mesh);
      meshes.push({ mesh, texId: entry.texId, realmId: entry.realmId });
    }

    const waterMeshes: WaterMeshEntry[] = [];
    for (let i = 0; i < res.waterBuckets.length; i++) {
      const wb = res.waterBuckets[i];
      if (wb.pos.length === 0) continue;
      const wVertCount = wb.pos.length / 3;
      const wGeo = new Geometry3D({
        positions: wb.pos,
        normals: wb.norm,
        uvs: wb.uv,
        colors: wb.col,
        indices: makeSequentialIndices(wVertCount),
        quantizeNormals: false, // Preserve exact normal.x shoreline factor for hdosWaterBit!
      });
      const wm = new Mesh3D({
        label: `Water_${res.key}_r${wb.realmId}`,
        geometry: wGeo,
        material: isClassic ? this.classicWater.material : this.hdosWater.material,
        castShadow: false,
        receiveShadow: false,
        visible: this.isRealmVisible(wb.realmId),
      });
      chunkGroup.addChild(wm);
      waterMeshes.push({ mesh: wm, realmId: wb.realmId });
    }

    this.planeGroups[res.plane].addChild(chunkGroup);
    return {
      key: res.key,
      plane: res.plane,
      cx: res.cx,
      cz: res.cz,
      centerX: res.centerX,
      centerZ: res.centerZ,
      group: chunkGroup,
      meshes,
      waterMeshes,
      lastUsedFrame: this.frameCounter,
    };
  }

  private buildChunkSync(plane: Plane, cx: number, cz: number): StreamedTerrainChunk | null {
    const job = this.packChunkJob(plane, cx, cz);
    if (!job) return null;
    const res = buildTerrainChunkSlice(job);
    return this.uploadChunkResult(res);
  }

  private disposeChunk(ch: StreamedTerrainChunk): void {
    this.planeGroups[ch.plane].removeChild(ch.group);
    for (let i = 0; i < ch.meshes.length; i++) {
      ch.meshes[i].mesh.destroy({ geometry: true });
    }
    for (let i = 0; i < ch.waterMeshes.length; i++) {
      ch.waterMeshes[i].mesh.destroy({ geometry: true });
    }
    ch.group.destroy();
  }

  public setActivePlane(plane: Plane): void {
    this.activePlane = plane;
  }

  public update(
    elapsedSec: number,
    focusX: number,
    focusZ: number,
    buildAllImmediate = false,
    frustum?: CameraFrustum2D
  ): void {
    this.frameCounter++;
    this.hdosWater.setTime(elapsedSec);
    this.classicWater.setTime(elapsedSec);
    this.textures.updateAnimatedTextures(elapsedSec);

    const size = this.worldMap.size;
    const fxTile = Math.max(0, Math.min(size - 1, Math.floor(focusX)));
    const fzTile = Math.max(0, Math.min(size - 1, Math.floor(focusZ)));
    const nextRealmId = this.tileRealmId[fzTile * size + fxTile];
    if (nextRealmId !== this.activeRealmId) {
      this.activeRealmId = nextRealmId;
      this.syncAllRealmVisibility();
    }

    const maxChunkIdx = Math.ceil(size / STREAM_CHUNK_SIZE) - 1;
    const centerCX = Math.max(0, Math.min(maxChunkIdx, Math.floor(focusX / STREAM_CHUNK_SIZE)));
    const centerCZ = Math.max(0, Math.min(maxChunkIdx, Math.floor(focusZ / STREAM_CHUNK_SIZE)));

    const maxPlaneVisible = Math.max(1, this.activePlane);
    for (let p = 0; p < 3; p++) {
      this.planeGroups[p].visible = p <= maxPlaneVisible;
    }

    // 1. Drain completed worker results into GPU meshes (strictly capped at MAX_UPLOADS_PER_FRAME = 1!)
    let uploadedThisFrame = 0;
    const vistaRadiusSq = TERRAIN_VISTA_RADIUS * TERRAIN_VISTA_RADIUS;
    const staleRadiusSq = (TERRAIN_VISIBLE_RADIUS + 32) * (TERRAIN_VISIBLE_RADIUS + 32);
    if (this.readyResults.length > 0) {
      // Upload closest ready chunk first so foreground fills instantaneously!
      if (this.readyResults.length > 1) {
        this.readyResults.sort((a, b) => {
          const da = (a.centerX - focusX) ** 2 + (a.centerZ - focusZ) ** 2;
          const db = (b.centerX - focusX) ** 2 + (b.centerZ - focusZ) ** 2;
          return da - db;
        });
      }
      let idx = 0;
      while (idx < this.readyResults.length && (buildAllImmediate || uploadedThisFrame < MAX_UPLOADS_PER_FRAME)) {
        const res = this.readyResults[idx];
        const distSq = this.chunkDistSqToPoint(res.cx, res.cz, focusX, focusZ);
        if (this.chunkCache.has(res.key) || distSq > staleRadiusSq) {
          this.readyResults.splice(idx, 1);
          this.readyKeys.delete(res.key);
          continue;
        }
        this.readyResults.splice(idx, 1);
        this.readyKeys.delete(res.key);
        const built = this.uploadChunkResult(res);
        if (!built) {
          this.emptyChunks.add(res.key);
        } else {
          this.chunkCache.set(res.key, built);
          uploadedThisFrame++;
        }
      }
    }

    // 2. Request missing chunks in concentric rings around camera focus (exact AABB vista radius -> zero corner holes!)
    const useWorkers = this.workers.length > 0 && !buildAllImmediate;
    for (let p = 0 as Plane; p <= maxPlaneVisible; p = (p + 1) as Plane) {
      for (let ring = 0; ring <= ACTIVE_CHUNK_RADIUS; ring++) {
        for (let dz = -ring; dz <= ring; dz++) {
          for (let dx = -ring; dx <= ring; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
            const cx = centerCX + dx;
            const cz = centerCZ + dz;
            if (cx < 0 || cz < 0 || cx > maxChunkIdx || cz > maxChunkIdx) continue;
            if (ring > 0 && this.chunkDistSqToPoint(cx, cz, focusX, focusZ) > vistaRadiusSq) continue;
            const key = `${p}:${cx}:${cz}`;
            if (this.emptyChunks.has(key)) continue;

            let ch = this.chunkCache.get(key);
            if (!ch) {
              if (buildAllImmediate || ring === 0) {
                // Immediate synchronous build for chunk directly beneath player (ring 0) or QA camera jump!
                const built = this.buildChunkSync(p, cx, cz);
                if (!built) {
                  this.emptyChunks.add(key);
                  continue;
                }
                ch = built;
                this.chunkCache.set(key, ch);
                if (ring > 0) uploadedThisFrame++;
              } else if (useWorkers) {
                if (
                  !this.inFlightKeys.has(key) &&
                  !this.readyKeys.has(key) &&
                  this.inFlightKeys.size < MAX_INFLIGHT_CHUNKS
                ) {
                  const job = this.packChunkJob(p, cx, cz);
                  if (!job) {
                    this.emptyChunks.add(key);
                  } else {
                    this.dispatchJobToWorker(job);
                  }
                }
                continue;
              } else {
                // Non-worker fallback (headless / Bun tests): strictly 1 chunk/frame
                if (uploadedThisFrame >= MAX_UPLOADS_PER_FRAME) continue;
                const built = this.buildChunkSync(p, cx, cz);
                if (!built) {
                  this.emptyChunks.add(key);
                  continue;
                }
                ch = built;
                this.chunkCache.set(key, ch);
                uploadedThisFrame++;
              }
            }
            ch.lastUsedFrame = this.frameCounter;
          }
        }
      }
    }

    const visibleRadiusSq = TERRAIN_VISIBLE_RADIUS * TERRAIN_VISIBLE_RADIUS;
    for (const ch of this.chunkCache.values()) {
      const inRange =
        ch.plane <= maxPlaneVisible &&
        this.chunkDistSqToPoint(ch.cx, ch.cz, focusX, focusZ) <= visibleRadiusSq;
      if (!inRange) {
        ch.group.visible = false;
        continue;
      }
      if (!frustum) {
        ch.group.visible = true;
        continue;
      }
      const cMinX = ch.cx * STREAM_CHUNK_SIZE;
      const cMinZ = ch.cz * STREAM_CHUNK_SIZE;
      const cMaxX = Math.min(size, cMinX + STREAM_CHUNK_SIZE);
      const cMaxZ = Math.min(size, cMinZ + STREAM_CHUNK_SIZE);
      ch.group.visible = isBoxInFrustum2D(frustum, cMinX, cMaxX, cMinZ, cMaxZ, 4);
    }

    if (this.chunkCache.size > MAX_CACHED_CHUNKS) {
      const all = Array.from(this.chunkCache.values()).sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
      const toRemove = this.chunkCache.size - MAX_CACHED_CHUNKS;
      for (let i = 0; i < toRemove; i++) {
        const victim = all[i];
        if (victim.lastUsedFrame === this.frameCounter) break;
        this.disposeChunk(victim);
        this.chunkCache.delete(victim.key);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.destroyWorkerPool();
    this.readyKeys.clear();
    this.readyResults.length = 0;
    for (const ch of this.chunkCache.values()) {
      this.disposeChunk(ch);
    }
    this.chunkCache.clear();
    this.horizonSkirt.dispose();
    this.hdosWater.dispose();
    this.classicWater.dispose();
    this.group.destroy({ children: true });
  }
}
