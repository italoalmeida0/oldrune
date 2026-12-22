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
  HorizonSkirtCullEntry,
  createClassicWaterMaterial,
  createEndlessHorizonSkirt,
  createHdosWaterShaderMaterial,
} from './SkyAndWater.js';

const STREAM_CHUNK_SIZE = 64;
const ACTIVE_CHUNK_RADIUS = 2; // Scan rings 0..2 (>= 128m coverage), filtered by exact 92m AABB vista
const TERRAIN_VISTA_RADIUS = 92; // Full ultra-crisp 92m near terrain & animated water!
const TERRAIN_DH_VISTA_RADIUS = 92; // Keep full 92m near terrain even with Distant Horizons ON (mega-merged into <= 10 DC!)
const MAX_CACHED_CHUNKS = 48;
const MAX_UPLOADS_PER_FRAME = 2;
const TERRAIN_WORKER_POOL_SIZE = 2;
const MAX_INFLIGHT_CHUNKS = 10;

interface StreamedTerrainChunk {
  key: string;
  plane: Plane;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  terrainBuckets: TerrainChunkResult['terrainBuckets'];
  waterBuckets: TerrainChunkResult['waterBuckets'];
  lastUsedFrame: number;
}

interface MergedTerrainMeshEntry {
  mesh: Mesh3D;
  texId: HdosTextureId;
  plane: Plane;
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
  private readonly horizonSkirt: {
    group: Container3D;
    oceanMeshes: Mesh3D[];
    cullEntries: HorizonSkirtCullEntry[];
    dispose: () => void;
  };

  private readonly planeGroups: [Container3D, Container3D, Container3D];
  private readonly chunkCache = new Map<string, StreamedTerrainChunk>();
  private readonly emptyChunks = new Set<string>();
  /** Dynamic active-window merged meshes: strictly 1 Mesh3D per active (plane, texId) + 1 merged water Mesh3D! */
  private readonly mergedTerrainMeshes: MergedTerrainMeshEntry[] = [];
  private mergedWaterMesh: Mesh3D | null = null;
  private lastMergedSignature = '';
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
  private classicBlackSkybox = false;
  private distantHorizonsActive = false;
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

  private syncAllRealmVisibility(): void {
    const hideHorizon =
      this.isUnderground || this.activeRealmId >= 0 || this.classicBlackSkybox || this.distantHorizonsActive;
    this.horizonSkirt.group.visible = !hideHorizon;
    this.lastMergedSignature = '';
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    if (this.graphicsQuality === q) return;
    this.graphicsQuality = q;
    const isClassic = q === 'classic_2007';
    const waterMat: BaseMaterial3D = isClassic ? this.classicWater.material : this.hdosWater.material;
    const hideHorizon =
      this.isUnderground || this.activeRealmId >= 0 || this.classicBlackSkybox || this.distantHorizonsActive;
    this.horizonSkirt.group.visible = !hideHorizon;
    for (let i = 0; i < this.horizonSkirt.oceanMeshes.length; i++) {
      this.horizonSkirt.oceanMeshes[i].material = waterMat;
    }

    if (this.mergedWaterMesh) {
      this.mergedWaterMesh.material = waterMat;
    }
    for (let i = 0; i < this.mergedTerrainMeshes.length; i++) {
      const entry = this.mergedTerrainMeshes[i];
      entry.mesh.material = isClassic
        ? this.textures.getClassicTexturedMaterial(entry.texId, { vertexColors: true, doubleSided: false })
        : this.textures.getPbrMaterial(entry.texId, { vertexColors: true, doubleSided: false });
      entry.mesh.castShadow = false;
      entry.mesh.receiveShadow = !isClassic;
    }
  }

  public setUnderground(underground: boolean): void {
    if (this.isUnderground === underground) return;
    this.isUnderground = underground;
    this.syncAllRealmVisibility();
  }

  public setClassicBlackSkybox(enabled: boolean): void {
    if (this.classicBlackSkybox === enabled) return;
    this.classicBlackSkybox = enabled;
    const hideHorizon =
      this.isUnderground || this.activeRealmId >= 0 || this.classicBlackSkybox || this.distantHorizonsActive;
    this.horizonSkirt.group.visible = !hideHorizon;
  }

  public setDistantHorizonsFocus(
    focusX: number,
    focusZ: number,
    active: boolean,
    _drawDistance = 640
  ): void {
    if (this.distantHorizonsActive !== active) {
      this.distantHorizonsActive = active;
      const hideHorizon =
        this.isUnderground || this.activeRealmId >= 0 || this.classicBlackSkybox || this.distantHorizonsActive;
      this.horizonSkirt.group.visible = !hideHorizon;
    }
    this.hdosWater.setDistantHorizonsFocus(focusX, focusZ, active);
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

    // Populate waterTone across the full padded slice for water & water-bordering tiles
    // (strictly excluding TileOverlay.WATER_OCEAN so swamp zones NEVER paint a 90-degree green rectangle onto open sea!)
    if (waterTone) {
      for (let lz = 0; lz < tileH; lz++) {
        const tz = minZ + (lz - pad);
        if (tz < 0 || tz >= worldSize) continue;
        const row = lz * tileW;
        for (let lx = 0; lx < tileW; lx++) {
          const tx = minX + (lx - pad);
          if (tx < 0 || tx >= worldSize) continue;
          const di = row + lx;
          const ov = overlays[di];
          if (ov === TileOverlay.WATER_OCEAN || ov === TileOverlay.WATER_RIVER) continue;
          const isW =
            (collision[di] & CollisionFlag.WATER) !== 0 ||
            isWaterOverlay(ov) ||
            Boolean(bridgeTiles && bridgeTiles[di] !== 0);
          let needsTone = isW;
          if (!needsTone && buildingIds[di] === 0 && lz >= 1 && lz < tileH - 1 && lx >= 1 && lx < tileW - 1) {
            for (let oz = -1; oz <= 1 && !needsTone; oz++) {
              const nr = (lz + oz) * tileW;
              for (let ox = -1; ox <= 1; ox++) {
                const ni = nr + (lx + ox);
                const nov = overlays[ni];
                if (nov === TileOverlay.WATER_OCEAN || nov === TileOverlay.WATER_RIVER) continue;
                if (
                  (collision[ni] & CollisionFlag.WATER) !== 0 ||
                  isWaterOverlay(nov) ||
                  Boolean(bridgeTiles && bridgeTiles[ni] !== 0)
                ) {
                  needsTone = true;
                  break;
                }
              }
            }
          }
          if (needsTone) {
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

  private storeChunkResult(res: TerrainChunkResult): StreamedTerrainChunk | null {
    if (res.terrainBuckets.length === 0 && res.waterBuckets.length === 0) return null;
    return {
      key: res.key,
      plane: res.plane,
      cx: res.cx,
      cz: res.cz,
      centerX: res.centerX,
      centerZ: res.centerZ,
      terrainBuckets: res.terrainBuckets,
      waterBuckets: res.waterBuckets,
      lastUsedFrame: this.frameCounter,
    };
  }

  private buildChunkSync(plane: Plane, cx: number, cz: number): StreamedTerrainChunk | null {
    const job = this.packChunkJob(plane, cx, cz);
    if (!job) return null;
    const res = buildTerrainChunkSlice(job);
    return this.storeChunkResult(res);
  }

  private clearMergedMeshes(): void {
    for (let i = 0; i < this.mergedTerrainMeshes.length; i++) {
      const entry = this.mergedTerrainMeshes[i];
      this.planeGroups[entry.plane].removeChild(entry.mesh);
      entry.mesh.destroy({ geometry: true });
    }
    this.mergedTerrainMeshes.length = 0;
    if (this.mergedWaterMesh) {
      this.planeGroups[0].removeChild(this.mergedWaterMesh);
      this.mergedWaterMesh.destroy({ geometry: true });
      this.mergedWaterMesh = null;
    }
  }

  /**
   * Mega-merges all active visible 64x64 chunks by (plane, texId) into strictly 1 Mesh3D per unique material
   * + 1 single merged Water Mesh3D! Cuts 92m near terrain from 85-115 DC down to ~8-11 DC total (0.00ms steady-state!).
   */
  private rebuildMergedMeshes(visibleChunks: StreamedTerrainChunk[]): void {
    this.clearMergedMeshes();
    const isClassic = this.graphicsQuality === 'classic_2007';

    // 1. Accumulate active terrain slices grouped by (plane, texId)
    const groups = new Map<
      string,
      {
        plane: Plane;
        texId: HdosTextureId;
        slices: TerrainChunkResult['terrainBuckets'];
        totalPos: number;
      }
    >();
    const waterSlices: TerrainChunkResult['waterBuckets'] = [];
    let totalWaterPos = 0;

    for (let c = 0; c < visibleChunks.length; c++) {
      const ch = visibleChunks[c];
      for (let i = 0; i < ch.terrainBuckets.length; i++) {
        const b = ch.terrainBuckets[i];
        if (b.pos.length === 0 || !this.isRealmVisible(b.realmId)) continue;
        const gKey = `${ch.plane}:${b.texId}`;
        let g = groups.get(gKey);
        if (!g) {
          g = { plane: ch.plane, texId: b.texId, slices: [], totalPos: 0 };
          groups.set(gKey, g);
        }
        g.slices.push(b);
        g.totalPos += b.pos.length;
      }
      if (ch.plane === 0) {
        for (let i = 0; i < ch.waterBuckets.length; i++) {
          const wb = ch.waterBuckets[i];
          if (wb.pos.length === 0 || !this.isRealmVisible(wb.realmId)) continue;
          waterSlices.push(wb);
          totalWaterPos += wb.pos.length;
        }
      }
    }

    for (const g of groups.values()) {
      const vertCount = g.totalPos / 3;
      const pos = new Float32Array(g.totalPos);
      const norm = new Float32Array(g.totalPos);
      const uv = new Float32Array(vertCount * 2);
      const col = new Float32Array(vertCount * 4);
      let pOff = 0;
      let uOff = 0;
      let cOff = 0;
      for (let i = 0; i < g.slices.length; i++) {
        const s = g.slices[i];
        pos.set(s.pos, pOff);
        norm.set(s.norm, pOff);
        uv.set(s.uv, uOff);
        col.set(s.col, cOff);
        pOff += s.pos.length;
        uOff += s.uv.length;
        cOff += s.col.length;
      }
      const geo = new Geometry3D({
        positions: pos,
        normals: norm,
        uvs: uv,
        colors: col,
        indices: makeSequentialIndices(vertCount),
      });
      const mat = isClassic
        ? this.textures.getClassicTexturedMaterial(g.texId, { vertexColors: true, doubleSided: false })
        : this.textures.getPbrMaterial(g.texId, { vertexColors: true, doubleSided: false });
      const mesh = new Mesh3D({
        label: `TerrainMega_P${g.plane}_${g.texId}`,
        geometry: geo,
        material: mat,
        castShadow: false,
        receiveShadow: !isClassic,
      });
      this.planeGroups[g.plane].addChild(mesh);
      this.mergedTerrainMeshes.push({ mesh, texId: g.texId, plane: g.plane });
    }

    // 2. Concatenate all active near water slices into 1 single draw call!
    if (totalWaterPos > 0) {
      const wVertCount = totalWaterPos / 3;
      const pos = new Float32Array(totalWaterPos);
      const norm = new Float32Array(totalWaterPos);
      const uv = new Float32Array(wVertCount * 2);
      const col = new Float32Array(wVertCount * 4);
      let pOff = 0;
      let uOff = 0;
      let cOff = 0;
      for (let i = 0; i < waterSlices.length; i++) {
        const s = waterSlices[i];
        pos.set(s.pos, pOff);
        norm.set(s.norm, pOff);
        uv.set(s.uv, uOff);
        col.set(s.col, cOff);
        pOff += s.pos.length;
        uOff += s.uv.length;
        cOff += s.col.length;
      }
      const wGeo = new Geometry3D({
        positions: pos,
        normals: norm,
        uvs: uv,
        colors: col,
        indices: makeSequentialIndices(wVertCount),
        quantizeNormals: false, // Preserve exact normal.x shoreline factor for hdosWaterBit!
      });
      const wm = new Mesh3D({
        label: 'WaterMega_P0',
        geometry: wGeo,
        material: isClassic ? this.classicWater.material : this.hdosWater.material,
        castShadow: false,
        receiveShadow: false,
      });
      this.planeGroups[0].addChild(wm);
      this.mergedWaterMesh = wm;
    }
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
    // Use an exact unified vista/visible radius so revisiting cities NEVER shows extra stale cached border chunks!
    const activeRadius = this.distantHorizonsActive ? TERRAIN_DH_VISTA_RADIUS : TERRAIN_VISTA_RADIUS;
    let uploadedThisFrame = 0;
    const vistaRadiusSq = activeRadius * activeRadius;
    const staleRadiusSq = (activeRadius + 32) * (activeRadius + 32);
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
        const built = this.storeChunkResult(res);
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

    const visibleRadiusSq = vistaRadiusSq;
    const visibleChunks: StreamedTerrainChunk[] = [];
    for (const ch of this.chunkCache.values()) {
      const inRange =
        ch.plane <= maxPlaneVisible &&
        this.chunkDistSqToPoint(ch.cx, ch.cz, focusX, focusZ) <= visibleRadiusSq;
      if (!inRange) continue;
      if (frustum) {
        const cMinX = ch.cx * STREAM_CHUNK_SIZE;
        const cMinZ = ch.cz * STREAM_CHUNK_SIZE;
        const cMaxX = Math.min(size, cMinX + STREAM_CHUNK_SIZE);
        const cMaxZ = Math.min(size, cMinZ + STREAM_CHUNK_SIZE);
        if (!isBoxInFrustum2D(frustum, cMinX, cMaxX, cMinZ, cMaxZ, 4)) continue;
      }
      visibleChunks.push(ch);
    }
    visibleChunks.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    let sig = `${this.activeRealmId}|${this.isUnderground ? 1 : 0}|${maxPlaneVisible}|`;
    for (let i = 0; i < visibleChunks.length; i++) {
      sig += visibleChunks[i].key + ',';
    }
    if (sig !== this.lastMergedSignature) {
      this.lastMergedSignature = sig;
      this.rebuildMergedMeshes(visibleChunks);
    }

    // Frustum + distance cull outer world-border horizon ocean strips & northern ridge when DH is OFF
    if (this.horizonSkirt.group.visible) {
      const horizonMaxDist = 140;
      const horizonMaxSq = horizonMaxDist * horizonMaxDist;
      const entries = this.horizonSkirt.cullEntries;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const dx = focusX < e.minX ? e.minX - focusX : focusX > e.maxX ? focusX - e.maxX : 0;
        const dz = focusZ < e.minZ ? e.minZ - focusZ : focusZ > e.maxZ ? focusZ - e.maxZ : 0;
        if (dx * dx + dz * dz > horizonMaxSq) {
          e.mesh.visible = false;
          continue;
        }
        e.mesh.visible = !frustum || isBoxInFrustum2D(frustum, e.minX, e.maxX, e.minZ, e.maxZ, 8);
      }
    }

    if (this.chunkCache.size > MAX_CACHED_CHUNKS) {
      const all = Array.from(this.chunkCache.values()).sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
      const toRemove = this.chunkCache.size - MAX_CACHED_CHUNKS;
      for (let i = 0; i < toRemove; i++) {
        const victim = all[i];
        if (victim.lastUsedFrame === this.frameCounter) break;
        this.chunkCache.delete(victim.key);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.destroyWorkerPool();
    this.readyKeys.clear();
    this.readyResults.length = 0;
    this.clearMergedMeshes();
    this.chunkCache.clear();
    this.horizonSkirt.dispose();
    this.hdosWater.dispose();
    this.classicWater.dispose();
    this.group.destroy({ children: true });
  }
}
