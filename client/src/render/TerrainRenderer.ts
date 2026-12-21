// PixiJS 3D (@pixi/3d) HDOS Streamed 1024x1024x3 Multi-Plane Terrain & Dual WGSL+GLSL Reflective Water Renderer
// - Lazy 32x32 chunk streaming with LRU GeometryAtlas eviction (ZERO startup freeze on 1024x1024x3!)
// - 3x3 weighted smooth linear-RGB underlay blending + world-space HDOS turf & arctic snow_frost PBR maps
// - All 12 canonical OSRS overlay shapes x 4 rotations bucketed by HDOS tangent-space normal PBR textures
// - Custom dual-backend Fresnel Reflective Animated Water w/ 45° chamfered shorelines + Endless Horizon Skirt!

import { Container3D, Geometry3D, Mesh3D } from '@pixi/3d';
import type { BaseMaterial3D } from '@pixi/3d';
import {
  CollisionFlag,
  DEFAULT_WATER_SURFACE_Y,
  FLOOR_HEIGHT,
  FULL_WALK_BLOCK,
  OVERLAY_COLORS,
  OverlayShape,
  Plane,
  TileOverlay,
  TileOverlayId,
  TileUnderlay,
  TileUnderlayId,
  UNDERLAY_COLORS,
  WorldMapData,
  getTileIndex,
  getWaterSurfaceY as getSharedWaterSurfaceY,
  getZoneAt,
} from '../../../shared/index.js';
import { HdosTextureId, HdosTextureLibrary } from './hdosTextures.js';
import { GraphicsQuality, hexToLinearTuple } from './materials.js';
import {
  ClassicWaterMaterialHandle,
  HdosWaterShaderHandle,
  createClassicWaterMaterial,
  createEndlessHorizonSkirt,
  createHdosWaterShaderMaterial,
} from './SkyAndWater.js';

const STREAM_CHUNK_SIZE = 32;
const ACTIVE_CHUNK_RADIUS = 4; // Circular radius 4 (dx*dx+dz*dz<=16 -> ~128m vista covering full long-range HDOS fog!)
const MAX_CACHED_CHUNKS = 64;
const MAX_LAZY_BUILDS_PER_FRAME = 3;

type Vec2 = readonly [number, number];

interface TerrainBucketData {
  pos: number[];
  norm: number[];
  uv: number[];
  /** 4-float LINEAR RGBA per vertex for @pixi/3d Geometry3D */
  col: number[];
}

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

function tileJitter(x: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  h = h ^ (h >> 16);
  return (h & 0xffff) / 32768 - 1;
}

function rotateUV(u: number, v: number, rot: number): [number, number] {
  switch (rot & 3) {
    case 1:
      return [1 - v, u];
    case 2:
      return [1 - u, 1 - v];
    case 3:
      return [v, 1 - u];
    default:
      return [u, v];
  }
}

interface ShapeDecomposition {
  overlayTris: readonly [Vec2, Vec2, Vec2][];
  underlayTris: readonly [Vec2, Vec2, Vec2][];
}

const NW: Vec2 = [0, 0];
const N: Vec2 = [0.5, 0];
const NE: Vec2 = [1, 0];
const W: Vec2 = [0, 0.5];
const SW: Vec2 = [0, 1];
const S: Vec2 = [0.5, 1];
const SE: Vec2 = [1, 1];
const A1: Vec2 = [0.5, 0.866];
const A2: Vec2 = [0.866, 0.5];
const Q1: Vec2 = [0.25, 0.433];
const Q2: Vec2 = [0.433, 0.25];
const DS1: Vec2 = [0, 0.72];
const DS2: Vec2 = [0.28, 1];
const DS3: Vec2 = [0.72, 0];
const DS4: Vec2 = [1, 0.28];
const WD1: Vec2 = [0.75, 1];
const WD2: Vec2 = [1, 0.75];
const O0: Vec2 = [0.3, 0.1];
const O1: Vec2 = [0.7, 0.1];
const O2: Vec2 = [0.9, 0.3];
const O3: Vec2 = [0.9, 0.7];
const O4: Vec2 = [0.7, 0.9];
const O5: Vec2 = [0.3, 0.9];
const O6: Vec2 = [0.1, 0.7];
const O7: Vec2 = [0.1, 0.3];
const C: Vec2 = [0.5, 0.5];

const SHAPE_DEFS: Record<OverlayShape, ShapeDecomposition> = {
  0: { overlayTris: [], underlayTris: [[NW, SW, NE], [NE, SW, SE]] },
  1: { overlayTris: [[NW, SW, NE], [NE, SW, SE]], underlayTris: [] },
  2: { overlayTris: [[NW, SW, NE]], underlayTris: [[NE, SW, SE]] },
  3: { overlayTris: [[NW, SW, N], [N, SW, S]], underlayTris: [[N, S, NE], [NE, S, SE]] },
  4: { overlayTris: [[NW, W, N]], underlayTris: [[W, SW, N], [N, SW, NE], [NE, SW, SE]] },
  5: { overlayTris: [[W, SW, N], [N, SW, NE], [NE, SW, SE]], underlayTris: [[NW, W, N]] },
  6: { overlayTris: [[NW, SW, A1], [NW, A1, A2], [NW, A2, NE]], underlayTris: [[SE, A1, SW], [SE, A2, A1], [SE, NE, A2]] },
  7: { overlayTris: [[SE, A1, SW], [SE, A2, A1], [SE, NE, A2]], underlayTris: [[NW, SW, A1], [NW, A1, A2], [NW, A2, NE]] },
  8: { overlayTris: [[NW, W, Q1], [NW, Q1, Q2], [NW, Q2, N]], underlayTris: [[W, SW, Q1], [Q1, SW, SE], [Q1, SE, Q2], [Q2, SE, NE], [Q2, NE, N]] },
  9: { overlayTris: [[DS1, SW, DS3], [DS3, SW, DS2], [DS3, DS2, DS4], [DS3, DS4, NE]], underlayTris: [[NW, DS1, DS3], [DS2, SE, DS4]] },
  10: { overlayTris: [[NW, SW, WD1], [NW, WD1, WD2], [NW, WD2, NE]], underlayTris: [[WD1, SE, WD2]] },
  11: {
    overlayTris: [[C, O0, O7], [C, O1, O0], [C, O2, O1], [C, O3, O2], [C, O4, O3], [C, O5, O4], [C, O6, O5], [C, O7, O6]],
    underlayTris: [
      [NW, O7, O0], [NW, O0, NE], [NE, O0, O1], [NE, O1, O2], [NE, O2, SE], [SE, O2, O3],
      [SE, O3, O4], [SE, O4, SW], [SW, O4, O5], [SW, O5, O6], [SW, O6, NW], [NW, O6, O7],
    ],
  },
};

function overlayToHdosTex(ov: TileOverlayId): { texId: HdosTextureId; uvScale: number; whiteTint: boolean } {
  switch (ov) {
    case TileOverlay.COBBLESTONE:
      return { texId: 'road_cobble', uvScale: 0.45, whiteTint: true };
    case TileOverlay.DIRT_PATH:
      return { texId: 'road_gravel_dirt', uvScale: 0.42, whiteTint: true };
    case TileOverlay.CASTLE_FLAGSTONE:
    case TileOverlay.MARBLE_GE:
    case TileOverlay.ALTAR_TILE:
    case TileOverlay.CRYSTAL_FLOOR:
      return { texId: 'floor_flagstone', uvScale: 0.42, whiteTint: false };
    case TileOverlay.SNOW_PATH:
      return { texId: 'snow_frost', uvScale: 0.36, whiteTint: false };
    case TileOverlay.TIMBER_PLANK:
    case TileOverlay.DOCK_WOOD:
      return { texId: 'floor_plank', uvScale: 0.5, whiteTint: true };
    case TileOverlay.SANDSTONE_TILE:
      return { texId: 'stucco_desert', uvScale: 0.35, whiteTint: false };
    case TileOverlay.WHITE_LIMESTONE:
      return { texId: 'stone_white_falador', uvScale: 0.42, whiteTint: true };
    case TileOverlay.CHECKER_MARBLE:
      return { texId: 'floor_checker', uvScale: 0.5, whiteTint: true };
    case TileOverlay.RED_CARPET:
      return { texId: 'carpet_red', uvScale: 0.5, whiteTint: true };
    case TileOverlay.BLUE_CARPET:
      return { texId: 'carpet_blue', uvScale: 0.5, whiteTint: true };
    case TileOverlay.CAVE_FLOOR:
      return { texId: 'cavern_rock', uvScale: 0.38, whiteTint: true };
    case TileOverlay.LAVA:
      return { texId: 'lava_magma', uvScale: 0.28, whiteTint: true };
    default:
      return { texId: 'terrain_turf_detail', uvScale: 0.45, whiteTint: false };
  }
}

function makeSequentialIndices(vertCount: number): Uint16Array | Uint32Array {
  const out = vertCount > 65535 ? new Uint32Array(vertCount) : new Uint16Array(vertCount);
  for (let i = 0; i < vertCount; i++) out[i] = i;
  return out;
}

const DEFAULT_UNDERLAY_LIN: [number, number, number] = hexToLinearTuple('#688329');
const DEFAULT_WATER_LIN: [number, number, number] = hexToLinearTuple('#5E8EC2');
const SWAMP_WATER_LIN: [number, number, number] = hexToLinearTuple('#20483B');
const SEWER_WATER_LIN: [number, number, number] = hexToLinearTuple('#264A39');
const RIVERBED_LIN: [number, number, number] = hexToLinearTuple('#A49576');
const WATER_SURFACE_Y = DEFAULT_WATER_SURFACE_Y;

export class TerrainRenderer {
  public readonly group = new Container3D({ label: 'HDOS_Terrain' });
  private readonly worldMap: WorldMapData;
  private readonly textures: HdosTextureLibrary;
  private readonly hdosWater: HdosWaterShaderHandle;
  private readonly classicWater: ClassicWaterMaterialHandle;
  private readonly horizonSkirt: { group: Container3D; oceanMeshes: Mesh3D[]; dispose: () => void };

  private readonly underlayColorLinear = new Map<number, [number, number, number]>();
  private readonly overlayColorLinear = new Map<number, [number, number, number]>();
  private readonly planeGroups: [Container3D, Container3D, Container3D];

  private readonly chunkCache = new Map<string, StreamedTerrainChunk>();
  private readonly emptyChunks = new Set<string>();
  /** Per-tile realm membership: -1 = surface overworld, >= 0 = merged underground/pocket realm ID (#750) */
  private readonly tileRealmId: Int16Array;
  /** Per-vertex terrain-conforming water surface height (1025x1025) supporting ocean, sloping valley rivers & elevated basins! (#716) */
  private readonly waterVertexY: Float32Array;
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

    for (const [k, hex] of Object.entries(UNDERLAY_COLORS)) {
      const id = Number(k);
      // Authentic deep emerald-teal Lumbridge Swamp moss (#29694D, #377)
      const resolvedHex = id === TileUnderlay.SWAMP_MUD ? '#29694D' : hex;
      this.underlayColorLinear.set(id, hexToLinearTuple(resolvedHex));
    }
    for (const [k, hex] of Object.entries(OVERLAY_COLORS)) {
      this.overlayColorLinear.set(Number(k), hexToLinearTuple(hex));
    }

    // Precompute exact subterranean/pocket realm IDs once from all undergroundRects (merging overlapping sub-rects
    // like Edgeville/Varrock Dungeon via union-find while keeping adjacent pocket realms like Draynor Sewers vs
    // Slayer Tower strictly isolated so surface ocean & neighboring dungeons NEVER bleed across void gaps!) (#622/#750)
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

    this.waterVertexY = this.computeWaterSurfaceHeights();
  }

  /**
   * Computes smooth per-vertex water surface elevations across the entire 1024x1024 world (#716/#717):
   * - Reads canonical `worldMap.waterHeights` (1024x1024 per-tile elevations from `shared/worldBuilder.ts`)
   *   and derives shared 1025x1025 corner heights so adjacent water quads NEVER show stair-step seams.
   * - Propagates local basin elevation 1 ring outward onto dry shoreline corners so under-bank Z-buffer
   *   water quads and bank-edge fishing spots/reeds match elevated ponds & moats to the millimeter!
   */
  private computeWaterSurfaceHeights(): Float32Array {
    const size = this.worldMap.size;
    const stride = size + 1;
    const vertCount = stride * stride;
    const out = new Float32Array(vertCount);
    out.fill(WATER_SURFACE_Y);

    const tileWater = this.worldMap.waterHeights;
    const collision = this.worldMap.collision;
    const overlays = this.worldMap.overlays;
    const bridges = this.worldMap.bridgeTiles;

    const isWaterTile = (tx: number, tz: number): boolean => {
      if (tx < 0 || tz < 0 || tx >= size || tz >= size) return true;
      const i = tz * size + tx;
      if (bridges && bridges[i] !== 0) return true;
      return (collision[i] & CollisionFlag.WATER) !== 0 || isWaterOverlay(overlays[i]);
    };

    const resolveTileWaterY = (tx: number, tz: number): number => {
      const ti = tz * size + tx;
      const direct = getSharedWaterSurfaceY(this.worldMap, tx, tz);
      // Wide 3-5 tile bridges crossing an elevated plateau moat (e.g. White Knights' Castle!) clear CollisionFlag.WATER
      // on their center lane; inherit the adjacent elevated basin height so water flows dead-level under the bridge!
      if (bridges && bridges[ti] !== 0 && Math.abs(direct - WATER_SURFACE_Y) < 0.001) {
        for (let r = 1; r <= 3; r++) {
          for (let oz = -r; oz <= r; oz++) {
            const nz = tz + oz;
            if (nz < 0 || nz >= size) continue;
            for (let ox = -r; ox <= r; ox++) {
              if (Math.abs(ox) !== r && Math.abs(oz) !== r) continue;
              const nx = tx + ox;
              if (nx < 0 || nx >= size) continue;
              const ni = nz * size + nx;
              if ((collision[ni] & CollisionFlag.WATER) !== 0) {
                const wy = getSharedWaterSurfaceY(this.worldMap, nx, nz);
                if (Math.abs(wy - WATER_SURFACE_Y) > 0.001) return wy;
              }
            }
          }
        }
      }
      return direct;
    };

    const waterVertMask = new Uint8Array(vertCount);
    if (tileWater && tileWater.length === size * size) {
      // 1. Sample canonical per-tile waterHeights onto shared quad corners (ocean stays locked at -0.18m!)
      for (let vz = 0; vz <= size; vz++) {
        const vRow = vz * stride;
        for (let vx = 0; vx <= size; vx++) {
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
              if (!isWaterTile(tx, tz)) continue;
              const ti = tz * size + tx;
              if (overlays[ti] === TileOverlay.WATER_OCEAN) hasOcean = true;
              sum += resolveTileWaterY(tx, tz);
              cnt++;
            }
          }
          if (cnt === 0) continue;
          const vi = vRow + vx;
          waterVertMask[vi] = 1;
          out[vi] = hasOcean ? WATER_SURFACE_Y : sum / cnt;
        }
      }

      // 2. Propagate local basin water elevation 1 ring outward onto dry bank corners so under-bank Z-buffer
      //    shoreline water sheets & bank-edge fishing spots/reeds stay dead-level with elevated ponds/moats!
      const snapshot = new Float32Array(out);
      for (let vz = 0; vz <= size; vz++) {
        const vRow = vz * stride;
        for (let vx = 0; vx <= size; vx++) {
          const vi = vRow + vx;
          if (waterVertMask[vi]) continue;
          let sum = 0;
          let cnt = 0;
          for (let oz = -1; oz <= 1; oz++) {
            const nz = vz + oz;
            if (nz < 0 || nz > size) continue;
            const nRow = nz * stride;
            for (let ox = -1; ox <= 1; ox++) {
              const nx = vx + ox;
              if (nx < 0 || nx > size) continue;
              const ni = nRow + nx;
              if (waterVertMask[ni]) {
                sum += snapshot[ni];
                cnt++;
              }
            }
          }
          if (cnt > 0) {
            out[vi] = sum / cnt;
          }
        }
      }
      return out;
    }

    return out;
  }

  /** Bilinearly samples the exact local water surface elevation at world position (wx, wz). */
  public getWaterSurfaceY(wx: number, wz: number): number {
    const size = this.worldMap.size;
    const stride = size + 1;
    const x0 = Math.max(0, Math.min(size - 1, Math.floor(wx)));
    const z0 = Math.max(0, Math.min(size - 1, Math.floor(wz)));
    const fx = Math.max(0, Math.min(1, wx - x0));
    const fz = Math.max(0, Math.min(1, wz - z0));
    const w = this.waterVertexY;
    const y00 = w[z0 * stride + x0];
    const y10 = w[z0 * stride + x0 + 1];
    const y01 = w[(z0 + 1) * stride + x0];
    const y11 = w[(z0 + 1) * stride + x0 + 1];
    const top = y00 + (y10 - y00) * fx;
    const bot = y01 + (y11 - y01) * fx;
    return top + (bot - top) * fz;
  }

  private isRealmVisible(realmId: number): boolean {
    if (this.activeRealmId >= 0) {
      return realmId === this.activeRealmId;
    }
    if (this.isUnderground) {
      return realmId >= 0;
    }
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
    this.horizonSkirt.group.visible = !hideHorizon && this.graphicsQuality !== 'classic_2007';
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
    this.horizonSkirt.group.visible = !isClassic && !hideHorizon;

    for (const ch of this.chunkCache.values()) {
      for (let i = 0; i < ch.waterMeshes.length; i++) {
        ch.waterMeshes[i].mesh.material = waterMat;
      }
      for (let i = 0; i < ch.meshes.length; i++) {
        const entry = ch.meshes[i];
        entry.mesh.material = isClassic
          ? this.textures.getClassicMatteMaterial(false)
          : this.textures.getPbrMaterial(entry.texId, { vertexColors: true, doubleSided: false });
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

  private sampleHeight(plane: Plane, wx: number, wz: number): number {
    const size = this.worldMap.size;
    const stride = size + 1;
    const x0 = Math.max(0, Math.min(size - 1, Math.floor(wx)));
    const z0 = Math.max(0, Math.min(size - 1, Math.floor(wz)));
    const fx = Math.max(0, Math.min(1, wx - x0));
    const fz = Math.max(0, Math.min(1, wz - z0));
    const h = this.worldMap.heights;
    const h00 = h[z0 * stride + x0];
    const h10 = h[z0 * stride + x0 + 1];
    const h01 = h[(z0 + 1) * stride + x0];
    const h11 = h[(z0 + 1) * stride + x0 + 1];
    const top = h00 + (h10 - h00) * fx;
    const bot = h01 + (h11 - h01) * fx;
    return top + (bot - top) * fz + plane * FLOOR_HEIGHT;
  }

  private computeCornerRGB(vx: number, vz: number, out: [number, number, number]): void {
    const size = this.worldMap.size;
    const underlays = this.worldMap.underlays;
    const overlays = this.worldMap.overlays;
    const collision = this.worldMap.collision;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumW = 0;

    // Sample DRY neighboring tiles ONLY so blue water underlay NEVER bleeds 1.5-2 tiles onto dry riverbank grass!
    for (let dz = -2; dz <= 1; dz++) {
      const tz = Math.max(0, Math.min(size - 1, vz + dz));
      const wz = dz === -1 || dz === 0 ? 2 : 1;
      const rowOff = tz * size;
      for (let dx = -2; dx <= 1; dx++) {
        const tx = Math.max(0, Math.min(size - 1, vx + dx));
        const idx = rowOff + tx;
        if ((collision[idx] & CollisionFlag.WATER) !== 0 || isWaterOverlay(overlays[idx])) continue;
        const wx = dx === -1 || dx === 0 ? 2 : 1;
        const w = wx * wz;
        const col = this.underlayColorLinear.get(underlays[idx] as TileUnderlayId) ?? DEFAULT_UNDERLAY_LIN;
        sumR += col[0] * w;
        sumG += col[1] * w;
        sumB += col[2] * w;
        sumW += w;
      }
    }

    if (sumW <= 0) {
      out[0] = RIVERBED_LIN[0];
      out[1] = RIVERBED_LIN[1];
      out[2] = RIVERBED_LIN[2];
      return;
    }

    const jitter = 1 + tileJitter(vx, vz) * 0.036;
    out[0] = Math.min(1, (sumR / sumW) * jitter);
    out[1] = Math.min(1, (sumG / sumW) * jitter);
    out[2] = Math.min(1, (sumB / sumW) * jitter);
  }

  private buildStreamedChunk(plane: Plane, cx: number, cz: number): StreamedTerrainChunk | null {
    const size = this.worldMap.size;
    const minX = cx * STREAM_CHUNK_SIZE;
    const minZ = cz * STREAM_CHUNK_SIZE;
    const maxX = Math.min(size, minX + STREAM_CHUNK_SIZE);
    const maxZ = Math.min(size, minZ + STREAM_CHUNK_SIZE);
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    if (spanX <= 0 || spanZ <= 0) return null;

    const cornerStride = spanX + 1;
    const cornerRGB = new Float32Array((spanX + 1) * (spanZ + 1) * 3);
    const tmpRGB: [number, number, number] = [0, 0, 0];
    if (plane === 0) {
      for (let lz = 0; lz <= spanZ; lz++) {
        for (let lx = 0; lx <= spanX; lx++) {
          this.computeCornerRGB(minX + lx, minZ + lz, tmpRGB);
          const o = (lz * cornerStride + lx) * 3;
          cornerRGB[o] = tmpRGB[0];
          cornerRGB[o + 1] = tmpRGB[1];
          cornerRGB[o + 2] = tmpRGB[2];
        }
      }
    }

    const sampleLocalUnderlay = (wx: number, wz: number, out: [number, number, number]) => {
      if (plane > 0) {
        out[0] = 0.214;
        out[1] = 0.214;
        out[2] = 0.214;
        return;
      }
      const lx = Math.max(0, Math.min(spanX - 0.0001, wx - minX));
      const lz = Math.max(0, Math.min(spanZ - 0.0001, wz - minZ));
      const ix = Math.floor(lx);
      const iz = Math.floor(lz);
      const fx = lx - ix;
      const fz = lz - iz;
      const i00 = (iz * cornerStride + ix) * 3;
      const i10 = (iz * cornerStride + ix + 1) * 3;
      const i01 = ((iz + 1) * cornerStride + ix) * 3;
      const i11 = ((iz + 1) * cornerStride + ix + 1) * 3;
      for (let c = 0; c < 3; c++) {
        const top = cornerRGB[i00 + c] + (cornerRGB[i10 + c] - cornerRGB[i00 + c]) * fx;
        const bot = cornerRGB[i01 + c] + (cornerRGB[i11 + c] - cornerRGB[i01 + c]) * fx;
        out[c] = top + (bot - top) * fz;
      }
    };

    const buckets = new Map<string, { texId: HdosTextureId; realmId: number; data: TerrainBucketData }>();
    const getBucket = (texId: HdosTextureId, realmId: number): TerrainBucketData => {
      const k = `${realmId}:${texId}`;
      let entry = buckets.get(k);
      if (!entry) {
        entry = { texId, realmId, data: { pos: [], norm: [], uv: [], col: [] } };
        buckets.set(k, entry);
      }
      return entry.data;
    };

    const waterBuckets = new Map<number, TerrainBucketData>();
    const getWaterBucket = (realmId: number): TerrainBucketData => {
      let wb = waterBuckets.get(realmId);
      if (!wb) {
        wb = { pos: [], norm: [], uv: [], col: [] };
        waterBuckets.set(realmId, wb);
      }
      return wb;
    };

    const bridgeTiles = this.worldMap.bridgeTiles;

    const isWaterTileAt = (tx: number, tz: number): boolean => {
      if (tx < 0 || tz < 0 || tx >= size || tz >= size) return true;
      const i = tz * size + tx;
      if (bridgeTiles && bridgeTiles[i] !== 0) return true; // River flows seamlessly under 3D bridges!
      return (this.worldMap.collision[i] & CollisionFlag.WATER) !== 0 || isWaterOverlay(this.worldMap.overlays[i]);
    };

    const isDryCorner = (vx: number, vz: number): number => {
      let dryCount = 0;
      for (let oz = -1; oz <= 0; oz++) {
        for (let ox = -1; ox <= 0; ox++) {
          if (!isWaterTileAt(vx + ox, vz + oz)) dryCount++;
        }
      }
      if (dryCount === 0) return 0.0;
      if (dryCount === 1) return 0.28;
      if (dryCount === 2) return 0.58;
      if (dryCount === 3) return 0.84;
      return 0.98;
    };

    const hasRoadOrStructureAt = (tx: number, tz: number): boolean => {
      if (tx < 0 || tz < 0 || tx >= size || tz >= size) return false;
      const i = tz * size + tx;
      if (this.worldMap.buildingIds[i] !== 0) return true;
      if (bridgeTiles && bridgeTiles[i] !== 0) return true;
      const o = this.worldMap.overlays[i];
      return o !== TileOverlay.NONE && !isWaterOverlay(o);
    };

    const sampleBedHeight = (wx: number, wz: number): number => {
      const baseH = this.sampleHeight(0, wx, wz);
      const wy = this.getWaterSurfaceY(wx, wz);
      // Guarantee sunken riverbed stays cleanly BELOW local water surface even on elevated basins,
      // raised parabolic bridge decks, or Port Sarim wooden dock jetties (#572/#716)!
      const vx = Math.round(wx);
      const vz = Math.round(wz);
      const shore = isDryCorner(vx, vz);
      if (shore <= 0.01) {
        return Math.min(baseH, wy - 0.64);
      }
      if (shore < 0.5) {
        return Math.min(baseH, wy - 0.28);
      }
      // Keep watertight seam on natural shorelines; clamp raised bridge/dock corners safely beneath local water surface!
      return baseH > wy - 0.04 ? wy - 0.17 : baseH;
    };

    const pushTerrainTri = (
      tx: number,
      tz: number,
      p0: [number, number],
      p1: [number, number],
      p2: [number, number],
      texId: HdosTextureId,
      uvScale: number,
      isOverlay: boolean,
      ovColor: readonly [number, number, number] | null,
      whiteTint: boolean,
      tileMod: number,
      isRiverbed = false
    ) => {
      let a = p0;
      let b = p1;
      let c = p2;
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross > 0) {
        const tmp = b;
        b = c;
        c = tmp;
      }

      const ax = tx + a[0];
      const az = tz + a[1];
      const ay = isRiverbed ? sampleBedHeight(ax, az) : this.sampleHeight(plane, ax, az);
      const bx = tx + b[0];
      const bz = tz + b[1];
      const by = isRiverbed ? sampleBedHeight(bx, bz) : this.sampleHeight(plane, bx, bz);
      const cxp = tx + c[0];
      const czp = tz + c[1];
      const cyp = isRiverbed ? sampleBedHeight(cxp, czp) : this.sampleHeight(plane, cxp, czp);

      // Compute exact upward face normal (CCW right-handed Y-up)
      const ux = bx - ax;
      const uy = by - ay;
      const uz = bz - az;
      const vx = cxp - ax;
      const vy = cyp - ay;
      const vz = czp - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const tileRealm = this.tileRealmId[tz * size + tx];
      const bkt = getBucket(texId, tileRealm);
      bkt.pos.push(ax, ay, az, bx, by, bz, cxp, cyp, czp);
      bkt.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
      bkt.uv.push(ax * uvScale, az * uvScale, bx * uvScale, bz * uvScale, cxp * uvScale, czp * uvScale);

      const verts: [number, number][] = [
        [ax, az],
        [bx, bz],
        [cxp, czp],
      ];
      for (let k = 0; k < 3; k++) {
        if (isRiverbed) {
          const dMod = 0.84 + tileJitter(Math.round(verts[k][0]), Math.round(verts[k][1])) * 0.08;
          bkt.col.push(RIVERBED_LIN[0] * dMod, RIVERBED_LIN[1] * dMod, RIVERBED_LIN[2] * dMod, 1);
        } else if (isOverlay) {
          if (whiteTint || !ovColor) {
            const m = Math.min(1, tileMod);
            bkt.col.push(m, m, m, 1);
          } else {
            bkt.col.push(
              Math.min(1, ovColor[0] * tileMod),
              Math.min(1, ovColor[1] * tileMod),
              Math.min(1, ovColor[2] * tileMod),
              1
            );
          }
        } else {
          sampleLocalUnderlay(verts[k][0], verts[k][1], tmpRGB);
          bkt.col.push(tmpRGB[0], tmpRGB[1], tmpRGB[2], 1);
        }
      }
    };

    const pushWaterQuad = (tx: number, tz: number, ov: TileOverlayId) => {
      const zoneId = getZoneAt(tx, tz).id;
      const isSewer = zoneId.includes('sewer') || zoneId.includes('crypt') || zoneId.includes('dungeon');
      const isSwamp = ov === TileOverlay.SWAMP_WATER || zoneId.includes('swamp') || zoneId === 'draynor_manor';
      const murky = isSwamp || isSewer ? 1.0 : 0.0;
      const wCol = isSewer
        ? SEWER_WATER_LIN
        : isSwamp
          ? SWAMP_WATER_LIN
          : (this.overlayColorLinear.get(ov) ?? DEFAULT_WATER_LIN);
      // Animated Fresnel water conforms smoothly to local basin/river valley elevation using shared corner vertices
      // (ZERO stair steps on sloping rivers, ZERO floating slabs on elevated ponds, ZERO chamfer holes!) (#716)
      const stride = size + 1;
      const yNW = this.waterVertexY[tz * stride + tx];
      const yNE = this.waterVertexY[tz * stride + tx + 1];
      const ySW = this.waterVertexY[(tz + 1) * stride + tx];
      const ySE = this.waterVertexY[(tz + 1) * stride + tx + 1];
      const j = 1 + tileJitter(tx, tz) * 0.035;
      const r = Math.min(1, wCol[0] * j);
      const g = Math.min(1, wCol[1] * j);
      const b = Math.min(1, wCol[2] * j);

      const sNW = isDryCorner(tx, tz);
      const sNE = isDryCorner(tx + 1, tz);
      const sSW = isDryCorner(tx, tz + 1);
      const sSE = isDryCorner(tx + 1, tz + 1);

      const x0 = tx;
      const x1 = tx + 1;
      const z0 = tz;
      const z1 = tz + 1;

      // Pack shoreline factor into normal.x and murky bog/sewer reflection clamp into normal.z! (#685)
      // Surface ocean tiles ALWAYS stay in realmId = -1 so ocean NEVER leaks into any underground realm! (#750)
      const wRealm = ov === TileOverlay.WATER_OCEAN ? -1 : this.tileRealmId[tz * size + tx];
      const wb = getWaterBucket(wRealm);
      wb.pos.push(x0, yNW, z0, x0, ySW, z1, x1, yNE, z0);
      wb.norm.push(sNW, 1, murky, sSW, 1, murky, sNE, 1, murky);
      wb.uv.push(x0, z0, x0, z1, x1, z0);
      wb.pos.push(x1, yNE, z0, x0, ySW, z1, x1, ySE, z1);
      wb.norm.push(sNE, 1, murky, sSW, 1, murky, sSE, 1, murky);
      wb.uv.push(x1, z0, x0, z1, x1, z1);

      for (let i = 0; i < 6; i++) wb.col.push(r, g, b, 1);
    };

    for (let tz = minZ; tz < maxZ; tz++) {
      for (let tx = minX; tx < maxX; tx++) {
        const idx = getTileIndex(plane, tx, tz);
        const bId = this.worldMap.buildingIds[idx];
        const collision = this.worldMap.collision[idx];

        const ov = this.worldMap.overlays[idx] as TileOverlayId;

        if (plane > 0) {
          // Skip building interiors (rendered by ArchitectureRenderer), UNWALKABLE air,
          // AND any un-authored overlay=NONE air tile so Plane 1/2 air can NEVER paint a grey slab! (#429)
          if (bId !== 0 || (collision & FULL_WALK_BLOCK) !== 0 || ov === TileOverlay.NONE) continue;
        }

        const shapeRaw = this.worldMap.overlayShapes[idx];
        const shape = (shapeRaw <= 11 ? shapeRaw : 0) as OverlayShape;
        const rot = this.worldMap.overlayRotations[idx] & 3;

        const isBridgeTile = plane === 0 && Boolean(bridgeTiles && bridgeTiles[idx] !== 0);
        if (plane === 0 && (isBridgeTile || isWaterOverlay(ov) || (collision & CollisionFlag.WATER) !== 0)) {
          const waterOv = isWaterOverlay(ov) ? ov : TileOverlay.WATER_RIVER;
          pushWaterQuad(tx, tz, waterOv);
          // Render warm sandy-pebble riverbed sunken beneath the translucent animated Fresnel water!
          pushTerrainTri(tx, tz, [0, 0], [0, 1], [1, 0], 'road_gravel_dirt', 0.42, false, null, false, 1, true);
          pushTerrainTri(tx, tz, [1, 0], [0, 1], [1, 1], 'road_gravel_dirt', 0.42, false, null, false, 1, true);
          continue;
        }

        // Seamless GPU depth-clipped shoreline under-bank water sheet (#591 P0-1):
        // Dry shoreline tiles slope from +0.20m down to -0.24m (6cm below WATER_SURFACE_Y = -0.18m).
        // Emitting one disjoint water quad underneath sloping dry bank tiles lets the Z-buffer slice
        // a 100% organic, watertight grass-meets-water contour with ZERO black sawtooth gaps & ZERO overlap!
        const tileUnderlay = this.worldMap.underlays[idx];
        const tileRealm = this.tileRealmId[tz * size + tx];
        if (plane === 0 && bId === 0 && tileUnderlay !== TileUnderlay.VOID_BLACK) {
          const stride = size + 1;
          const hNW = this.sampleHeight(0, tx, tz);
          const hNE = this.sampleHeight(0, tx + 1, tz);
          const hSW = this.sampleHeight(0, tx, tz + 1);
          const hSE = this.sampleHeight(0, tx + 1, tz + 1);
          const wNW = this.waterVertexY[tz * stride + tx];
          const wNE = this.waterVertexY[tz * stride + tx + 1];
          const wSW = this.waterVertexY[(tz + 1) * stride + tx];
          const wSE = this.waterVertexY[(tz + 1) * stride + tx + 1];
          if (hNW < wNW + 0.02 || hNE < wNE + 0.02 || hSW < wSW + 0.02 || hSE < wSE + 0.02) {
            let nearWaterOv: TileOverlayId | null = null;
            for (let oz = -1; oz <= 1 && nearWaterOv === null; oz++) {
              for (let ox = -1; ox <= 1; ox++) {
                if (ox === 0 && oz === 0) continue;
                const nx = tx + ox;
                const nz = tz + oz;
                if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
                if (this.tileRealmId[nz * size + nx] !== tileRealm) continue;
                if (isWaterTileAt(nx, nz)) {
                  const nov = this.worldMap.overlays[nz * size + nx] as TileOverlayId;
                  nearWaterOv = isWaterOverlay(nov) ? nov : TileOverlay.WATER_RIVER;
                  break;
                }
              }
            }
            if (nearWaterOv !== null && !(tileRealm >= 0 && nearWaterOv === TileOverlay.WATER_OCEAN)) {
              pushWaterQuad(tx, tz, nearWaterOv);
            }
          }
        }

        let effectiveShape: OverlayShape = ov === TileOverlay.NONE ? 0 : shape;
        let effectiveRot = rot;
        // Organic OSRS road/path corner auto-chamfering: round outer 90° dirt/cobble corners against grass!
        if (
          plane === 0 &&
          bId === 0 &&
          effectiveShape === 1 &&
          (ov === TileOverlay.DIRT_PATH || ov === TileOverlay.COBBLESTONE)
        ) {
          const rN = hasRoadOrStructureAt(tx, tz - 1);
          const rS = hasRoadOrStructureAt(tx, tz + 1);
          const rW = hasRoadOrStructureAt(tx - 1, tz);
          const rE = hasRoadOrStructureAt(tx + 1, tz);
          if (rN && rW && !rS && !rE) {
            effectiveShape = 6;
            effectiveRot = 0;
          } else if (rN && rE && !rS && !rW) {
            effectiveShape = 6;
            effectiveRot = 1;
          } else if (rS && rE && !rN && !rW) {
            effectiveShape = 6;
            effectiveRot = 2;
          } else if (rS && rW && !rN && !rE) {
            effectiveShape = 6;
            effectiveRot = 3;
          }
        }

        const ovColor = ov !== TileOverlay.NONE ? (this.overlayColorLinear.get(ov) ?? null) : null;
        const tileMod = 1 + tileJitter(tx, tz) * 0.032;
        const def = SHAPE_DEFS[effectiveShape] ?? SHAPE_DEFS[0];

        const uId = this.worldMap.underlays[idx];
        const isSnowUnderlay = uId === TileUnderlay.SNOW || uId === TileUnderlay.ICE_GROUND;
        const isSwampUnderlay = uId === TileUnderlay.SWAMP_MUD || uId === TileUnderlay.SWAMP_MOSS;
        const isCanyonUnderlay = uId === TileUnderlay.CANYON_SANDSTONE;
        const underlayTex: HdosTextureId = isSnowUnderlay
          ? 'snow_frost'
          : isSwampUnderlay
            ? 'swamp_moss'
            : isCanyonUnderlay
              ? 'stucco_desert'
              : 'terrain_turf_detail';

        for (let i = 0; i < def.underlayTris.length; i++) {
          const t = def.underlayTris[i];
          const p0 = rotateUV(t[0][0], t[0][1], effectiveRot);
          const p1 = rotateUV(t[1][0], t[1][1], effectiveRot);
          const p2 = rotateUV(t[2][0], t[2][1], effectiveRot);
          pushTerrainTri(tx, tz, p0, p1, p2, underlayTex, isSnowUnderlay ? 0.36 : 0.45, false, null, false, 1);
        }

        if (def.overlayTris.length > 0) {
          const ovTex = overlayToHdosTex(ov);
          for (let i = 0; i < def.overlayTris.length; i++) {
            const t = def.overlayTris[i];
            const p0 = rotateUV(t[0][0], t[0][1], effectiveRot);
            const p1 = rotateUV(t[1][0], t[1][1], effectiveRot);
            const p2 = rotateUV(t[2][0], t[2][1], effectiveRot);
            pushTerrainTri(
              tx,
              tz,
              p0,
              p1,
              p2,
              ovTex.texId,
              ovTex.uvScale,
              true,
              ovColor,
              ovTex.whiteTint,
              tileMod
            );
          }
        }
      }
    }

    if (buckets.size === 0 && waterBuckets.size === 0) return null;

    const key = `${plane}:${cx}:${cz}`;
    const chunkGroup = new Container3D({ label: `TerrainChunk_${key}` });
    const meshes: TerrainMeshEntry[] = [];
    const isClassic = this.graphicsQuality === 'classic_2007';

    for (const entry of buckets.values()) {
      const { texId, realmId, data } = entry;
      if (data.pos.length === 0) continue;
      const vertCount = data.pos.length / 3;
      const geo = new Geometry3D({
        positions: new Float32Array(data.pos),
        normals: new Float32Array(data.norm),
        uvs: new Float32Array(data.uv),
        colors: new Float32Array(data.col),
        indices: makeSequentialIndices(vertCount),
      });

      const mat = isClassic
        ? this.textures.getClassicMatteMaterial(false)
        : this.textures.getPbrMaterial(texId, { vertexColors: true, doubleSided: false });
      const mesh = new Mesh3D({
        label: `Terrain_${key}_${realmId}_${texId}`,
        geometry: geo,
        material: mat,
        castShadow: false, // Terrain NEVER casts shadows!
        receiveShadow: !isClassic,
        visible: this.isRealmVisible(realmId),
      });
      chunkGroup.addChild(mesh);
      meshes.push({ mesh, texId, realmId });
    }

    const waterMeshes: WaterMeshEntry[] = [];
    for (const [realmId, wb] of waterBuckets) {
      if (wb.pos.length === 0) continue;
      const wVertCount = wb.pos.length / 3;
      const wGeo = new Geometry3D({
        positions: new Float32Array(wb.pos),
        normals: new Float32Array(wb.norm),
        uvs: new Float32Array(wb.uv),
        colors: new Float32Array(wb.col),
        indices: makeSequentialIndices(wVertCount),
        // Preserve exact normal.x shoreline factor for hdosWaterBit!
        quantizeNormals: false,
      });
      const wm = new Mesh3D({
        label: `Water_${key}_r${realmId}`,
        geometry: wGeo,
        material: isClassic ? this.classicWater.material : this.hdosWater.material,
        castShadow: false,
        receiveShadow: false,
        visible: this.isRealmVisible(realmId),
      });
      chunkGroup.addChild(wm);
      waterMeshes.push({ mesh: wm, realmId });
    }

    this.planeGroups[plane].addChild(chunkGroup);
    return {
      key,
      plane,
      cx,
      cz,
      centerX: minX + spanX * 0.5,
      centerZ: minZ + spanZ * 0.5,
      group: chunkGroup,
      meshes,
      waterMeshes,
      lastUsedFrame: this.frameCounter,
    };
  }

  private disposeChunk(ch: StreamedTerrainChunk): void {
    this.planeGroups[ch.plane].removeChild(ch.group);
    // Destroy geometries to free GeometryAtlas allocations while leaving shared PBR materials alive!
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

  public update(elapsedSec: number, focusX: number, focusZ: number, buildAllImmediate = false): void {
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

    const maxChunkIdx = Math.ceil(this.worldMap.size / STREAM_CHUNK_SIZE) - 1;
    const centerCX = Math.max(0, Math.min(maxChunkIdx, Math.floor(focusX / STREAM_CHUNK_SIZE)));
    const centerCZ = Math.max(0, Math.min(maxChunkIdx, Math.floor(focusZ / STREAM_CHUNK_SIZE)));

    const maxPlaneVisible = Math.max(1, this.activePlane);
    for (let p = 0; p < 3; p++) {
      this.planeGroups[p].visible = p <= maxPlaneVisible;
    }

    let lazyBuilds = 0;
    const visibleRadiusSq = 138 * 138;

    for (let p = 0 as Plane; p <= maxPlaneVisible; p = (p + 1) as Plane) {
      for (let ring = 0; ring <= ACTIVE_CHUNK_RADIUS; ring++) {
        for (let dz = -ring; dz <= ring; dz++) {
          for (let dx = -ring; dx <= ring; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
            if (dx * dx + dz * dz > ACTIVE_CHUNK_RADIUS * ACTIVE_CHUNK_RADIUS) continue;
            const cx = centerCX + dx;
            const cz = centerCZ + dz;
            if (cx < 0 || cz < 0 || cx > maxChunkIdx || cz > maxChunkIdx) continue;
            const key = `${p}:${cx}:${cz}`;
            if (this.emptyChunks.has(key)) continue;

            let ch = this.chunkCache.get(key);
            if (!ch) {
              if (!buildAllImmediate && ring > 0 && lazyBuilds >= MAX_LAZY_BUILDS_PER_FRAME) continue;
              const built = this.buildStreamedChunk(p, cx, cz);
              if (!built) {
                this.emptyChunks.add(key);
                continue;
              }
              ch = built;
              this.chunkCache.set(key, ch);
              if (ring > 0) lazyBuilds++;
            }
            ch.lastUsedFrame = this.frameCounter;
          }
        }
      }
    }

    for (const ch of this.chunkCache.values()) {
      const dcx = ch.cx - centerCX;
      const dcz = ch.cz - centerCZ;
      const dx = ch.centerX - focusX;
      const dz = ch.centerZ - focusZ;
      ch.group.visible =
        ch.plane <= maxPlaneVisible &&
        dcx * dcx + dcz * dcz <= ACTIVE_CHUNK_RADIUS * ACTIVE_CHUNK_RADIUS &&
        dx * dx + dz * dz <= visibleRadiusSq;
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
